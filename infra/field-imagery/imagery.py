"""Paquete PNG georreferenciado Sentinel-2 para una zona pequeña de campo (PWA, D-59).

Dos modos con la MISMA lógica:
- servicio interno (sin argumentos): POST /prepare {id, bbox, until}; lo llama el worker de la API cuando un
  administrador prepara una zona desde la web. Escribe solo /data/offline/<id>.png y devuelve los metadatos.
- comando (--bbox --id --until): preparación manual en /salida con su manifest.json (receta de infra/maps/README.md).

Solo sale hacia el catálogo STAC público (Earth Search) y las imágenes COG de Sentinel-2 en S3: recibe un rectángulo
WGS84 y una fecha, nunca identidades, parcelas ni datos de productores. No llama WHISP. No sobrescribe archivos.
"""
import argparse
import hashlib
import json
import math
import os
import re
import signal
import subprocess
import sys
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

CATALOG = 'https://earth-search.aws.element84.com/v1/search'
ID_RE = re.compile(r'^[a-zA-Z0-9_-]{1,80}$')
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
ASSET_RE = re.compile(r'https://sentinel-cogs\.s3\.(?:us-west-2\.)?amazonaws\.com/[^\s?#]+\.tif')
MAX_SPAN = 0.1
MAX_BODY = 4096


class InputError(Exception):
    """Error con código estable: el worker de la API decide si reintenta."""


def validate(bounds, package_id, until):
    if not isinstance(bounds, list) or len(bounds) != 4 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in bounds):
        raise InputError('INVALID_BBOX')
    w, s, e, n = [float(v) for v in bounds]
    if not (-180 <= w < e <= 180 and -85 <= s < n <= 85 and e - w <= MAX_SPAN and n - s <= MAX_SPAN):
        raise InputError('INVALID_BBOX')
    if not isinstance(package_id, str) or not ID_RE.fullmatch(package_id):
        raise InputError('INVALID_ID')
    if not isinstance(until, str) or not DATE_RE.fullmatch(until):
        raise InputError('INVALID_DATE')
    return [w, s, e, n]


def allowed_asset(url):
    return isinstance(url, str) and bool(ASSET_RE.fullmatch(url))


def prepare(bounds, package_id, until, out_dir):
    """Busca la escena más reciente con la zona despejada y escribe <id>.png en out_dir. Devuelve los metadatos del paquete."""
    from osgeo import gdal, ogr  # importación diferida: las pruebas de validación no necesitan GDAL
    bounds = validate(bounds, package_id, until)
    w, s, e, n = bounds
    image = Path(out_dir) / (package_id + '.png')
    if image.exists():
        raise InputError('ALREADY_EXISTS')
    query = {'collections': ['sentinel-2-l2a'], 'bbox': bounds, 'limit': 40,
             'datetime': '2024-01-01T00:00:00Z/' + until + 'T23:59:59Z',
             'query': {'eo:cloud_cover': {'lt': 30}},
             'sortby': [{'field': 'properties.datetime', 'direction': 'desc'}]}
    request = urllib.request.Request(CATALOG, data=json.dumps(query).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read(8 * 1024 * 1024 + 1)
    except Exception:
        raise InputError('CATALOG_UNAVAILABLE')
    if len(payload) > 8 * 1024 * 1024:
        raise InputError('CATALOG_TOO_LARGE')
    items = json.loads(payload).get('features', [])
    box = ogr.CreateGeometryFromJson(json.dumps({'type': 'Polygon', 'coordinates': [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}))
    gdal.UseExceptions()
    gdal.SetConfigOption('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    gdal.SetConfigOption('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif')
    gdal.SetConfigOption('GDAL_HTTP_TIMEOUT', '60')
    gdal.SetConfigOption('GDAL_HTTP_MAX_RETRY', '1')
    gdal.SetConfigOption('GDAL_CACHEMAX', '64')
    # Nubes de escena no equivalen a nubes de la zona: se verifica la máscara SCL local antes de aceptar la escena.
    selected = None
    local_cloud = None
    try:
        for item in sorted(items, key=lambda i: i['properties'].get('eo:cloud_cover', 100))[:20]:
            if not {'visual', 'scl'} <= set(item.get('assets', {})) or not ogr.CreateGeometryFromJson(json.dumps(item['geometry'])).Contains(box):
                continue
            if not all(allowed_asset(item['assets'][key]['href']) for key in ('visual', 'scl')):
                continue
            mask = gdal.Warp('', '/vsicurl/' + item['assets']['scl']['href'], format='MEM', outputBounds=bounds,
                             outputBoundsSRS='EPSG:4326', dstSRS='EPSG:4326', width=128, height=128, resampleAlg='near')
            values = mask.GetRasterBand(1).ReadRaster(buf_type=gdal.GDT_Byte)
            invalid = sum(value in (0, 1, 3, 8, 9, 10, 11) for value in values)
            if invalid / len(values) <= .15:
                selected = item
                local_cloud = round(100 * invalid / len(values), 2)
                break
    except InputError:
        raise
    except Exception:
        raise InputError('IMAGERY_UNAVAILABLE')
    if not selected:
        raise InputError('NO_CLEAR_SCENE')
    try:
        raster = gdal.Warp('', '/vsicurl/' + selected['assets']['visual']['href'], format='MEM', outputBounds=bounds, outputBoundsSRS='EPSG:4326',
                           dstSRS='EPSG:4326', width=1024, height=1024, resampleAlg='bilinear', dstAlpha=True)
    except Exception:
        raise InputError('IMAGERY_UNAVAILABLE')
    if raster is None or raster.RasterCount < 3 or raster.GetRasterBand(1).ComputeRasterMinMax()[1] == 0:
        raise InputError('IMAGE_INVALID')
    temporary = Path(out_dir) / ('.' + package_id + '.tmp.png')
    gdal.Translate(str(temporary), raster, format='PNG', creationOptions=['ZLEVEL=6'])
    for extra in Path(out_dir).glob('.' + package_id + '.tmp.png.aux.xml'):
        extra.unlink()
    temporary.rename(image)  # publicación atómica: nginx nunca sirve una imagen a medias
    data = image.read_bytes()
    return {'id': package_id, 'bounds': bounds, 'acquired_at': selected['properties']['datetime'],
            'source': 'Copernicus Sentinel-2 L2A / Element 84 Earth Search; ' + selected['id'],
            'license': 'Contains modified Copernicus Sentinel data; free, full and open access. Source: Copernicus / Element 84 AWS Open Data.',
            'resolution_m': 10, 'sha256': hashlib.sha256(data).hexdigest(), 'image_url': '/offline/' + image.name,
            'bytes': len(data), 'synthetic': False,
            'scene_cloud_percent': selected['properties'].get('eo:cloud_cover'),
            'local_obscured_percent': local_cloud,
            'limitations': 'Referencia visual de 10 m; el porcentaje de nubes es de la escena, no garantiza ausencia de nubes sobre la parcela. No prueba titularidad ni deforestación.'}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # sin coordenadas en los registros
        pass

    def respond(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.respond(200 if self.path == '/health' else 404, {'status': 'ok'} if self.path == '/health' else {'error': 'NOT_FOUND'})

    def do_POST(self):
        if self.path != '/prepare':
            return self.respond(404, {'error': 'NOT_FOUND'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= MAX_BODY:
                raise InputError('REQUEST_SIZE_LIMIT')
            body = json.loads(self.rfile.read(size))
            validate(body.get('bbox'), body.get('id'), body.get('until'))
            child = subprocess.run([sys.executable, __file__, '--worker'], input=json.dumps(body).encode(), capture_output=True, timeout=170)
            result = json.loads(child.stdout or b'{"error":"FAILED"}')
            self.respond(422 if 'error' in result else 200, result)
        except subprocess.TimeoutExpired:
            self.respond(422, {'error': 'TIMEOUT'})
        except InputError as error:
            self.respond(422, {'error': str(error)})
        except Exception:
            self.respond(422, {'error': 'FAILED'})


def main():
    if '--worker' in sys.argv:
        signal.alarm(165)
        try:
            body = json.load(sys.stdin)
            print(json.dumps(prepare(body.get('bbox'), body.get('id'), body.get('until'), os.environ.get('OUT_DIR', '/data/offline'))))
        except InputError as error:
            print(json.dumps({'error': str(error)}))
        except Exception:
            print(json.dumps({'error': 'FAILED'}))
        return
    if '--bbox' in ' '.join(sys.argv):
        parser = argparse.ArgumentParser()
        parser.add_argument('--bbox', required=True, help='west,south,east,north EPSG:4326')
        parser.add_argument('--id', required=True)
        parser.add_argument('--until', required=True, help='Fecha máxima YYYY-MM-DD; nunca se inventa fecha de imagen')
        args = parser.parse_args()
        out = Path('/salida')
        if (out / 'manifest.json').exists():
            raise SystemExit('La salida ya existe; se conserva sin sobrescribir')
        try:
            package = prepare([float(v) for v in args.bbox.split(',')], args.id, args.until, out)
        except (InputError, ValueError) as error:
            raise SystemExit(f'No se genera paquete: {error}')
        (out / 'manifest.json').write_text(json.dumps({'packages': [package]}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(json.dumps({k: package[k] for k in ('id', 'acquired_at', 'bytes', 'sha256')}))
        return
    out_dir = Path(os.environ.get('OUT_DIR', '/data/offline'))
    out_dir.mkdir(parents=True, exist_ok=True)
    HTTPServer(('0.0.0.0', 8093), Handler).serve_forever()


if __name__ == '__main__':
    main()
