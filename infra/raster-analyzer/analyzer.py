"""SAT-08 F2 — analizador local de ráster abierto (TL_RASTER). Sin red, sin URL, sin SQL, sin rutas del servidor: solo lee teselas bajo RASTER_ROOT (solo lectura).
Devuelve conteos y áreas por píxel y por año con sus límites; NO concluye deforestación ni cumplimiento. Las reglas (borde del píxel, año base, línea base de bosque)
llegan SIEMPRE explícitas en la petición: este servicio no impone una definición de bosque."""
import json
import math
import os
import re
import signal
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import numpy as np
from osgeo import gdal, ogr, osr

gdal.UseExceptions()
ogr.UseExceptions()
osr.UseExceptions()

ROOT = Path(os.environ.get('RASTER_ROOT', '/data/rasters'))
MAX_BODY = 5 * 1024 * 1024
MAX_VERTICES = 100000
MAX_WINDOW_PIXELS = 4_000_000
MAX_FRACTION_PIXELS = 250_000
MAX_BASELINE_PIXELS = 36_000_000
MAX_TILES = 16
EDGE_RULES = ('center', 'all_touched', 'fraction')
AUTHALIC_RADIUS_M = 6371007.1809  # radio authálico de WGS84: el área por píxel se calcula por latitud, no con un huso UTM fijo
TILE_NAME = re.compile(r'^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*\.tif$')


class InputError(Exception):
    pass


def require(ok, code):
    if not ok:
        raise InputError(code)


def tile_path(ref):
    require(isinstance(ref, str) and len(ref) <= 200 and TILE_NAME.match(ref) and '..' not in ref.split('/'), 'TILE_REF_INVALID')
    path = (ROOT / ref)
    require(path.is_file() and not path.is_symlink() and ROOT.resolve() in path.resolve().parents, 'TILE_NOT_FOUND')
    return str(path.resolve())


def count_vertices(g):
    return sum(g.GetGeometryRef(i).GetPointCount() if g.GetGeometryRef(i).GetGeometryCount() == 0 else count_vertices(g.GetGeometryRef(i)) for i in range(g.GetGeometryCount()))


def parse_geometry(geojson):
    require(isinstance(geojson, dict) and geojson.get('type') in ('Polygon', 'MultiPolygon'), 'GEOMETRY_NOT_POLYGON')
    try:
        g = ogr.CreateGeometryFromJson(json.dumps(geojson))
    except Exception:
        raise InputError('GEOMETRY_INVALID')
    require(g is not None and g.IsValid() and not g.IsEmpty(), 'GEOMETRY_INVALID')
    require(count_vertices(g) <= MAX_VERTICES, 'GEOMETRY_TOO_LARGE')
    env = g.GetEnvelope()
    require(-180 <= env[0] and env[1] <= 180 and -90 <= env[2] and env[3] <= 90, 'GEOMETRY_OUT_OF_RANGE')
    return g


def open_mosaic(refs):
    require(isinstance(refs, list) and 1 <= len(refs) <= MAX_TILES, 'TILES_REQUIRED')
    paths = [tile_path(r) for r in refs]
    vrt = gdal.BuildVRT('/vsimem/mosaic_%d.vrt' % os.getpid(), paths)
    require(vrt is not None, 'MOSAIC_FAILED')
    return vrt, paths


def window_for(ds, env):
    gt = ds.GetGeoTransform()
    require(gt[2] == 0 and gt[4] == 0 and gt[5] < 0 and gt[1] > 0, 'RASTER_NOT_NORTH_UP')
    eps = 1e-7  # tolerancia de coma flotante: un borde del polígono sobre el borde del píxel no agrega un píxel vecino
    x0 = math.floor((env[0] - gt[0]) / gt[1] + eps); x1 = math.ceil((env[1] - gt[0]) / gt[1] - eps)
    y0 = math.floor((env[3] - gt[3]) / gt[5] + eps); y1 = math.ceil((env[2] - gt[3]) / gt[5] - eps)
    require(x0 >= 0 and y0 >= 0 and x1 <= ds.RasterXSize and y1 <= ds.RasterYSize, 'GEOMETRY_OUTSIDE_TILES')
    w, h = max(x1 - x0, 1), max(y1 - y0, 1)
    require(w * h <= MAX_WINDOW_PIXELS, 'WINDOW_TOO_LARGE')
    return gt, x0, y0, w, h


def pixel_area_ha(gt, y0, rows):
    """Área de cada fila de píxeles en hectáreas (esfera authálica): crece/decrece con la latitud, sin proyección fija."""
    out = np.empty(rows)
    for r in range(rows):
        lat_top = math.radians(gt[3] + (y0 + r) * gt[5]); lat_bot = math.radians(gt[3] + (y0 + r + 1) * gt[5])
        out[r] = abs(math.sin(lat_top) - math.sin(lat_bot)) * math.radians(gt[1]) * AUTHALIC_RADIUS_M ** 2 / 10000.0
    return out


def weights(geom, gt, x0, y0, w, h, rule):
    """Peso de cada píxel de la ventana (0..1) según la regla de borde DECLARADA."""
    if rule in ('center', 'all_touched'):
        mem = gdal.GetDriverByName('MEM').Create('', w, h, 1, gdal.GDT_Byte)
        mem.SetGeoTransform((gt[0] + x0 * gt[1], gt[1], 0, gt[3] + y0 * gt[5], 0, gt[5]))
        srs = osr.SpatialReference(); srs.ImportFromEPSG(4326); mem.SetProjection(srs.ExportToWkt())
        layer_ds = ogr.GetDriverByName('Memory').CreateDataSource('')
        layer = layer_ds.CreateLayer('g', srs, ogr.wkbUnknown)
        feat = ogr.Feature(layer.GetLayerDefn()); feat.SetGeometry(geom); layer.CreateFeature(feat)
        gdal.RasterizeLayer(mem, [1], layer, burn_values=[1], options=['ALL_TOUCHED=TRUE'] if rule == 'all_touched' else [])
        return mem.GetRasterBand(1).ReadAsArray().astype(float)
    require(w * h <= MAX_FRACTION_PIXELS, 'WINDOW_TOO_LARGE_FOR_FRACTION')
    out = np.zeros((h, w))
    for r in range(h):
        for c in range(w):
            ring = ogr.Geometry(ogr.wkbLinearRing)
            xa, xb = gt[0] + (x0 + c) * gt[1], gt[0] + (x0 + c + 1) * gt[1]
            ya, yb = gt[3] + (y0 + r) * gt[5], gt[3] + (y0 + r + 1) * gt[5]
            for p in ((xa, ya), (xb, ya), (xb, yb), (xa, yb), (xa, ya)):
                ring.AddPoint_2D(*p)
            cell = ogr.Geometry(ogr.wkbPolygon); cell.AddGeometry(ring)
            inter = cell.Intersection(geom)
            out[r, c] = 0.0 if inter is None or inter.IsEmpty() else min(inter.GetArea() / cell.GetArea(), 1.0)
    return out


def read_layer(refs, env, geom_window):
    vrt, paths = open_mosaic(refs)
    gt, x0, y0, w, h = geom_window if geom_window else window_for(vrt, env)
    band = vrt.GetRasterBand(1)
    return vrt, band, band.ReadAsArray(x0, y0, w, h), band.GetNoDataValue(), (gt, x0, y0, w, h), paths


def baseline_fraction(base, ds_l, win):
    """Fracción (0..1) de cada píxel de la capa de pérdida cubierta por los valores de bosque declarados de la línea base.
    La línea base puede ser n veces más fina que la capa de pérdida (p. ej. 10 m frente a 30 m): se promedia cada bloque n×n; no se remuestrea con otro método."""
    ds_b, paths = open_mosaic(base.get('tile_refs'))
    gt, x0, y0, w, h = win
    gb = ds_b.GetGeoTransform()
    require(gb[2] == 0 and gb[4] == 0 and gb[5] < 0, 'RASTER_NOT_NORTH_UP')
    n = round(gt[1] / gb[1])
    require(n >= 1 and abs(gt[1] / gb[1] - n) < 1e-6 and abs(gt[5] / gb[5] - n) < 1e-6, 'BASELINE_GRID_MISMATCH')
    require(abs(((gt[0] - gb[0]) / gb[1]) % n) < 1e-3 or abs(((gt[0] - gb[0]) / gb[1]) % n - n) < 1e-3, 'BASELINE_GRID_MISMATCH')
    require(abs(((gt[3] - gb[3]) / gb[5]) % n) < 1e-3 or abs(((gt[3] - gb[3]) / gb[5]) % n - n) < 1e-3, 'BASELINE_GRID_MISMATCH')
    bx0 = round((gt[0] + x0 * gt[1] - gb[0]) / gb[1]); by0 = round((gt[3] + y0 * gt[5] - gb[3]) / gb[5])
    require(bx0 >= 0 and by0 >= 0 and bx0 + w * n <= ds_b.RasterXSize and by0 + h * n <= ds_b.RasterYSize, 'GEOMETRY_OUTSIDE_TILES')
    require(w * h * n * n <= MAX_BASELINE_PIXELS, 'WINDOW_TOO_LARGE')
    band = ds_b.GetRasterBand(1)
    arr = band.ReadAsArray(bx0, by0, w * n, h * n)
    mask = np.isin(arr, base['forest_values'])
    if band.GetNoDataValue() is not None:
        mask &= arr != band.GetNoDataValue()
    return mask.reshape(h, n, w, n).mean(axis=(1, 3)), paths, n


def analyze(req):
    require(isinstance(req, dict), 'REQUEST_INVALID')
    geom = parse_geometry(req.get('geometry'))
    rule = req.get('edge_rule')
    require(rule in EDGE_RULES, 'EDGE_RULE_REQUIRED')
    loss = req.get('loss')
    require(isinstance(loss, dict), 'LOSS_LAYER_REQUIRED')
    year_base = loss.get('year_base'); from_year = loss.get('from_year')
    require(isinstance(year_base, int) and 1900 <= year_base <= 2100 and isinstance(from_year, int) and 1900 <= from_year <= 2100, 'LOSS_YEARS_REQUIRED')
    env = geom.GetEnvelope()
    ds_l, band_l, arr_l, nodata_l, win, loss_paths = read_layer(loss.get('tile_refs'), env, None)
    gt, x0, y0, w, h = win
    wt = weights(geom, gt, x0, y0, w, h, rule)
    area_row = pixel_area_ha(gt, y0, h)
    area = area_row[:, None] * np.ones((1, w))
    inside = wt > 0
    valid = inside & (arr_l != nodata_l) if nodata_l is not None else inside
    baseline_info = None
    forest = None
    base = req.get('baseline')
    if base is not None:
        require(isinstance(base, dict) and isinstance(base.get('forest_values'), list) and base['forest_values'] and all(isinstance(v, int) for v in base['forest_values']), 'BASELINE_VALUES_REQUIRED')
        forest, base_paths, base_n = baseline_fraction(base, ds_l, win)
        baseline_info = {'forest_values': base['forest_values'], 'tiles': [Path(p).name for p in base_paths], 'grid_ratio': base_n,
                         'forest_pixels_in_polygon': float((wt * forest).sum())}
    fmin = None
    if base is not None and base.get('fraction_min') is not None:
        fmin = base['fraction_min']
        require(isinstance(fmin, (int, float)) and not isinstance(fmin, bool) and 0 < fmin <= 1, 'FRACTION_MIN_INVALID')
        baseline_info['fraction_min'] = float(fmin)
    polygon_area_ha = float((wt * area).sum())
    out_years = {}
    for code in np.unique(arr_l[valid & (arr_l > 0)]):
        year = year_base + int(code)
        sel = valid & (arr_l == code)
        entry = {'pixels': float((wt * sel).sum()), 'ha': float((wt * sel * area).sum())}
        if forest is not None:
            entry['ha_on_baseline_forest'] = float((wt * sel * forest * area).sum())
            entry['pixels_on_baseline_forest'] = float((wt * sel * forest).sum())
            if fmin is not None:
                over = forest >= fmin
                entry['pixels_on_baseline_forest_min'] = float((wt * sel * over).sum())
                entry['ha_on_baseline_forest_min'] = float((wt * sel * over * area).sum())
        out_years[str(year)] = entry
    after = [v for k, v in out_years.items() if int(k) >= from_year]
    return {
        'schema': 'tl-raster-analysis/1', 'edge_rule': rule, 'tiles': [Path(p).name for p in loss_paths],
        'pixel_size_deg': [gt[1], abs(gt[5])], 'pixels_in_polygon': float((wt * inside).sum()), 'pixels_nodata': float((wt * (inside & ~valid)).sum()),
        'polygon_area_ha_from_pixels': polygon_area_ha, 'polygon_area_ha_exact': geodesic_area_ha(geom),
        'loss_by_year': out_years,
        'loss_from_year': from_year, 'loss_ha_from_year': float(sum(e['ha'] for e in after)),
        'loss_ha_on_baseline_forest_from_year': float(sum(e['ha_on_baseline_forest'] for e in after)) if forest is not None else None,
        'loss_ha_on_baseline_forest_min_from_year': float(sum(e['ha_on_baseline_forest_min'] for e in after)) if fmin is not None else None,
        'baseline': baseline_info,
        'method': 'Conteo de píxeles de la capa de pérdida bajo la regla de borde declarada; área por fila de píxeles con esfera authálica. Sin interpretar.',
        'limits': ['No es deforestación ni conclusión: la pérdida de cobertura arbórea incluye cosecha, fuego y agroforestería.',
                   'Con pocos píxeles la incertidumbre es alta; se reportan píxeles y hectáreas.',
                   'Sin línea base de bosque aplicada, la pérdida no se distingue de la de otros usos.' if forest is None else 'La línea base es la declarada en la petición; este servicio no define qué es bosque.',
                   'Un valor sin pérdida no prueba ausencia de deforestación.'],
    }


def geodesic_area_ha(geom):
    """Área exacta del polígono en EPSG:6933 (área igual, cilíndrica) en hectáreas, para contrastar con la suma de píxeles."""
    src = osr.SpatialReference(); src.ImportFromEPSG(4326); src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    dst = osr.SpatialReference(); dst.ImportFromEPSG(6933); dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    g = geom.Clone(); g.Transform(osr.CoordinateTransformation(src, dst))
    return g.GetArea() / 10000.0


class Handler(BaseHTTPRequestHandler):
    server_version = 'tl-raster-analyzer'

    def log_message(self, *_):
        pass

    def respond(self, status, body):
        data = json.dumps(body, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.respond(200 if self.path == '/health' else 404, {'status': 'ok'} if self.path == '/health' else {'error': 'NOT_FOUND'})

    def do_POST(self):
        if self.path != '/analyze':
            return self.respond(404, {'error': 'NOT_FOUND'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            require(0 < size <= MAX_BODY, 'REQUEST_SIZE_LIMIT')
            body = self.rfile.read(size)
            child = subprocess.run([sys.executable, __file__, '--worker'], input=body, capture_output=True, timeout=60, env={**os.environ, 'PROJ_NETWORK': 'OFF'})
            require(child.returncode == 0 and len(child.stdout) <= 8 * 1024 * 1024, 'ANALYZER_FAILED')
            result = json.loads(child.stdout)
            self.respond(422 if 'error' in result else 200, result)
        except subprocess.TimeoutExpired:
            self.respond(422, {'error': 'ANALYZER_TIMEOUT'})
        except InputError as e:
            self.respond(422, {'error': str(e)})
        except Exception:
            self.respond(422, {'error': 'ANALYZER_FAILED'})


if __name__ == '__main__':
    if '--worker' in sys.argv:
        signal.alarm(55)
        try:
            print(json.dumps(analyze(json.load(sys.stdin)), allow_nan=False))
        except InputError as e:
            print(json.dumps({'error': str(e)}))
        except Exception:
            print(json.dumps({'error': 'ANALYZER_FAILED'}))
    else:
        HTTPServer(('0.0.0.0', 8092), Handler).serve_forever()
