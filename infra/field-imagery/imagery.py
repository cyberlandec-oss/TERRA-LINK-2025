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
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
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


# ---------------------------------------------------------------- Teselas Sentinel-2 para los mapas de la plataforma
# Mapa base satelital de TODA la plataforma (pedido del propietario, 2026-12-28): teselas XYZ 256 px en Web Mercator,
# hechas al vuelo desde Sentinel-2 L2A (color verdadero, 10 m) y guardadas en disco. Solo en Ecuador y en zooms de zona,
# para que nadie use el servicio como generador arbitrario. Cada tesela es un mosaico por píxel de las escenas recientes
# (ver render_tile): la observación despejada más reciente de cada punto.
TILE_MIN_ZOOM = 10
TILE_MAX_ZOOM = 14  # 14 ≈ 9,5 m por píxel: la resolución de Sentinel-2. Más cerca, el navegador amplía esta tesela.
ECUADOR_BOUNDS = (-92.2, -5.1, -75.1, 1.7)  # continente y Galápagos
TILE_ROOT = Path(os.environ.get('TILE_DIR', '/data/satelite'))
SCENE_CELL_ZOOM = 12
_scene_cache = {}
_render_slots = threading.BoundedSemaphore(int(os.environ.get('TILE_WORKERS', '6')))


def tile_bounds(z, x, y):
    """Límites WGS84 (oeste, sur, este, norte) de la tesela XYZ."""
    n = 2 ** z
    def lon(i): return i / n * 360.0 - 180.0
    def lat(j): return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * j / n))))
    return [lon(x), lat(y + 1), lon(x + 1), lat(y)]


def tile_mercator(z, x, y):
    size = 2 * math.pi * 6378137.0 / 2 ** z
    west = -math.pi * 6378137.0 + x * size
    north = math.pi * 6378137.0 - y * size
    return [west, north - size, west + size, north]


def valid_tile(z, x, y):
    if not (TILE_MIN_ZOOM <= z <= TILE_MAX_ZOOM and 0 <= x < 2 ** z and 0 <= y < 2 ** z):
        return False
    w, s, e, n = tile_bounds(z, x, y)
    W, S, E, N = ECUADOR_BOUNDS
    return e > W and w < E and n > S and s < N


def _search(bounds):
    query = {'collections': ['sentinel-2-l2a'], 'bbox': bounds, 'limit': 50,
             'datetime': '2024-01-01T00:00:00Z/..', 'query': {'eo:cloud_cover': {'lt': 85}},
             'sortby': [{'field': 'properties.datetime', 'direction': 'desc'}]}
    request = urllib.request.Request(CATALOG, data=json.dumps(query).encode(), headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = response.read(8 * 1024 * 1024 + 1)
    except Exception:
        raise InputError('CATALOG_UNAVAILABLE')
    if len(payload) > 8 * 1024 * 1024:
        raise InputError('CATALOG_TOO_LARGE')
    return [i for i in json.loads(payload).get('features', [])
            if {'visual', 'scl'} <= set(i.get('assets', {})) and all(allowed_asset(i['assets'][k]['href']) for k in ('visual', 'scl'))]


def scenes_for_cell(z, x, y):
    """Escenas candidatas de la celda de zoom 12 que contiene la tesela, de la más reciente a la más antigua (en caché)."""
    shift = max(0, z - SCENE_CELL_ZOOM)
    key = (min(z, SCENE_CELL_ZOOM), x >> shift, y >> shift)
    if key not in _scene_cache:
        if len(_scene_cache) > 5000:
            _scene_cache.clear()
        _scene_cache[key] = _search(tile_bounds(*key))[:MOSAIC_SCENES]
    return _scene_cache[key]


def _epoch(item):
    from datetime import datetime
    return datetime.fromisoformat(item['properties']['datetime'].replace('Z', '+00:00')).timestamp()


MOSAIC_SCENES = 30
CLOUDY_SCL = (0, 1, 3, 7, 8, 9, 10, 11)  # sin dato, saturado, sombra de nube, sin clasificar (nube probable), nube, cirro, nieve


def _safe(function, item):
    try:
        return function(item)
    except Exception:
        return 'FAILED'


def _grow(mask, radius):
    """Amplía una máscara booleana `radius` píxeles (dilatación cuadrada) sin depender de scipy."""
    import numpy
    out = mask.copy()
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if dx or dy:
                out |= numpy.roll(numpy.roll(mask, dy, 0), dx, 1)
    return out


def render_tile(z, x, y):
    """PNG de la tesela (bytes), guardado en TILE_ROOT/z/x/y.png. None si no hay imagen para esa zona.

    Compuesto por píxel de las escenas recientes (de la más nueva a la más antigua, hasta tener 3 observaciones despejadas
    por píxel): mediana de las observaciones DESPEJADAS según la clasificación de escena (SCL) de Sentinel-2 L2A, con la
    máscara de nubes ampliada. Donde ninguna está despejada, el cuartil más oscuro. Así la costa, casi siempre nublada,
    se ve limpia y sin parches de fechas distintas."""
    import numpy
    from osgeo import gdal
    target = TILE_ROOT / str(z) / str(x) / (str(y) + '.png')
    if target.exists():
        return target.read_bytes()
    with _render_slots:
        if target.exists():
            return target.read_bytes()
        gdal.UseExceptions()
        gdal.SetConfigOption('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
        gdal.SetConfigOption('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif')
        gdal.SetConfigOption('GDAL_HTTP_TIMEOUT', '60')
        gdal.SetConfigOption('GDAL_HTTP_MAX_RETRY', '1')
        gdal.SetConfigOption('GDAL_CACHEMAX', '128')
        scenes = scenes_for_cell(z, x, y)
        if not scenes:
            return None
        bounds = tile_mercator(z, x, y)
        def warp(href, alg, bands):
            ds = gdal.Warp('', '/vsicurl/' + href, format='MEM', outputBounds=bounds, outputBoundsSRS='EPSG:3857', dstSRS='EPSG:3857',
                           width=256, height=256, resampleAlg=alg, srcNodata=0)
            return numpy.stack([ds.GetRasterBand(b + 1).ReadAsArray() for b in range(bands)])
        w, so, e, n = tile_bounds(z, x, y)
        scenes = [i for i in scenes if not i.get('bbox') or (i['bbox'][0] < e and i['bbox'][2] > w and i['bbox'][1] < n and i['bbox'][3] > so)]

        def read(item):
            scl = warp(item['assets']['scl']['href'], 'near', 1)[0]
            has = scl > 0
            if not has.any():
                return None
            visual = warp(item['assets']['visual']['href'], 'bilinear', 3).astype(numpy.float32)
            # La SCL suele quedarse corta en los bordes de las nubes: se amplía su máscara y se descarta además lo casi blanco
            # (nube fina o bruma no clasificada).
            cloudy = _grow(numpy.isin(scl, CLOUDY_SCL) | (visual.min(axis=0) > 165), max(2, 2 ** (z - 12)))
            visual[:, ~has] = numpy.nan
            return visual, has & ~cloudy

        observations, usable, failures = [], [], 0
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(6) as pool:
            for start in range(0, len(scenes), 6):  # de 6 en 6, de la más reciente a la más antigua
                for result in pool.map(lambda it: _safe(read, it), scenes[start:start + 6]):
                    if result == 'FAILED':
                        failures += 1
                    elif result is not None:
                        observations.append(result[0]); usable.append(result[1])
                if len(observations) >= 6 and numpy.sum(usable, axis=0).min() >= 3:
                    break  # cada píxel ya tiene al menos 3 observaciones despejadas
        if not observations:
            if failures:
                raise InputError('IMAGERY_UNAVAILABLE')
            return None
        stack = numpy.stack(observations)                 # escena × banda × fila × columna
        clean = numpy.where(numpy.stack(usable)[:, None], stack, numpy.nan)
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', RuntimeWarning)
            # Mediana de las observaciones despejadas: sin parches de fechas distintas ni restos de nubes.
            rgb = numpy.nanmedian(clean, axis=0)
            # Donde ninguna está despejada: la observación más oscura del cuartil bajo (las nubes son lo más brillante).
            rgb = numpy.where(numpy.isnan(rgb), numpy.nanpercentile(stack, 25, axis=0), rgb)
        any_data = ~numpy.isnan(rgb).all(axis=0)
        rgb = numpy.nan_to_num(rgb).clip(0, 255).astype(numpy.uint8)
        alpha = numpy.where(any_data, 255, 0).astype(numpy.uint8)
        out = gdal.GetDriverByName('MEM').Create('', 256, 256, 4, gdal.GDT_Byte)
        for b in range(3):
            out.GetRasterBand(b + 1).WriteArray(rgb[b])
        out.GetRasterBand(4).WriteArray(alpha)
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name('.' + target.name + '.' + str(threading.get_ident()) + '.tmp')
        gdal.Translate(str(temporary), out, format='PNG', creationOptions=['ZLEVEL=6'])
        for extra in temporary.parent.glob(temporary.name + '.aux.xml'):
            extra.unlink()
        temporary.rename(target)  # atómico: nunca se sirve una tesela a medias
        return target.read_bytes()


TILE_PATH = re.compile(r'^/tiles/(\d{1,2})/(\d{1,6})/(\d{1,6})\.png$')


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
        match = TILE_PATH.match(self.path)
        if match:
            z, x, y = (int(v) for v in match.groups())
            if not valid_tile(z, x, y):
                self.send_response(204)  # fuera de Ecuador o de los zooms de zona: sin imagen, sin error
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                return
            try:
                data = render_tile(z, x, y)
            except InputError:
                data = None
                self.send_response(503); self.send_header('Retry-After', '30')
                self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers()
                return
            if data is None:
                self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers()
                return
            self.send_response(200)
            self.send_header('Content-Type', 'image/png')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'public, max-age=2592000')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(data)
            return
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
    ThreadingHTTPServer(('0.0.0.0', 8093), Handler).serve_forever()


if __name__ == '__main__':
    main()
