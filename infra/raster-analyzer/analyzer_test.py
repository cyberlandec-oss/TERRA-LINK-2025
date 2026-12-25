"""Rásteres SINTÉTICOS generados con GDAL; sin datos reales, sin red. Verifican conteos, áreas, reglas de borde, línea base, mosaico y rechazos."""
import json
import os
import tempfile
import unittest
from pathlib import Path

_TMP = tempfile.mkdtemp(prefix='tl-raster-')
os.environ['RASTER_ROOT'] = _TMP

import numpy as np
from osgeo import gdal, osr
import analyzer
from analyzer import InputError, analyze

PX = 0.00025


def write_tif(name, array, x0=-80.0, y0=0.0, nodata=None, px=PX):
    path = Path(_TMP) / name
    path.parent.mkdir(parents=True, exist_ok=True)
    ds = gdal.GetDriverByName('GTiff').Create(str(path), array.shape[1], array.shape[0], 1, gdal.GDT_Byte)
    ds.SetGeoTransform((x0, px, 0, y0, 0, -px))
    srs = osr.SpatialReference(); srs.ImportFromEPSG(4326); ds.SetProjection(srs.ExportToWkt())
    if nodata is not None:
        ds.GetRasterBand(1).SetNoDataValue(nodata)
    ds.GetRasterBand(1).WriteArray(array)
    ds.FlushCache()


def box(c0, r0, c1, r1, x0=-80.0, y0=0.0):
    """Polígono alineado a la malla: columnas c0..c1 y filas r0..r1 (exclusivo) del ráster con origen (x0, y0)."""
    xa, xb, ya, yb = x0 + c0 * PX, x0 + c1 * PX, y0 - r0 * PX, y0 - r1 * PX
    return {'type': 'Polygon', 'coordinates': [[[xa, ya], [xb, ya], [xb, yb], [xa, yb], [xa, ya]]]}


def request(geometry, **over):
    base = {'geometry': geometry, 'edge_rule': 'center', 'loss': {'tile_refs': ['loss.tif'], 'year_base': 2000, 'from_year': 2021}}
    base.update(over)
    return base


def setUpModule():
    a = np.zeros((80, 80), dtype=np.uint8)
    a[10:20, 10:20] = 21   # 2021: 100 píxeles
    a[30:35, 30:40] = 22   # 2022: 50 píxeles
    a[60:70, 60:70] = 5    # 2005: fuera del polígono
    write_tif('loss.tif', a)
    f = np.zeros((80, 80), dtype=np.uint8)
    f[0:15, :] = 1         # bosque 2020 solo en las filas 0..14
    write_tif('forest.tif', f)
    n = a.copy(); n[5:45, 40:45] = 255
    write_tif('loss_nodata.tif', n, nodata=255)
    b = np.zeros((80, 80), dtype=np.uint8); b[10:20, 0:10] = 23   # segunda tesela a la derecha: 2023
    write_tif('mosaic/right.tif', b, x0=-80.0 + 80 * PX)
    write_tif('mosaic/left.tif', a)


class AnalyzerTest(unittest.TestCase):
    def test_counts_pixels_and_years_inside_polygon_only(self):
        r = analyze(request(box(5, 5, 45, 45)))
        self.assertEqual(r['loss_by_year']['2021']['pixels'], 100)
        self.assertEqual(r['loss_by_year']['2022']['pixels'], 50)
        self.assertNotIn('2005', r['loss_by_year'])           # el bloque de 2005 está fuera
        self.assertEqual(r['pixels_in_polygon'], 1600)
        self.assertEqual(r['loss_from_year'], 2021)
        per_px = r['loss_by_year']['2021']['ha'] / 100
        self.assertAlmostEqual(r['loss_ha_from_year'], 150 * per_px, delta=1e-6)   # el área varía levemente con la fila (latitud)
        self.assertIsNone(r['baseline'])
        self.assertIsNone(r['loss_ha_on_baseline_forest_from_year'])
        self.assertTrue(any('No es deforestación' in x for x in r['limits']))

    def test_pixel_area_comes_from_latitude_and_matches_exact_polygon_area(self):
        r = analyze(request(box(5, 5, 45, 45)))
        self.assertAlmostEqual(r['polygon_area_ha_from_pixels'] / r['polygon_area_ha_exact'], 1.0, delta=0.005)
        # A 0° de latitud un píxel de 0,00025° mide ~27,8 m: ~0,0775 ha.
        self.assertAlmostEqual(r['loss_by_year']['2021']['ha'] / 100, 0.0775, delta=0.0015)
        # Mismo ráster 30° al norte: el píxel es más pequeño (coseno de la latitud).
        a = np.zeros((40, 40), dtype=np.uint8); a[:, :] = 21
        write_tif('north30.tif', a, y0=30.0)
        n = analyze({'geometry': box(0, 0, 40, 40, y0=30.0), 'edge_rule': 'center', 'loss': {'tile_refs': ['north30.tif'], 'year_base': 2000, 'from_year': 2021}})
        self.assertAlmostEqual((n['loss_by_year']['2021']['ha'] / 1600) / (r['loss_by_year']['2021']['ha'] / 100), math.cos(math.radians(30)), delta=0.01)

    def test_edge_rules_are_explicit_and_ordered(self):
        half = {'type': 'Polygon', 'coordinates': [[[-80 + 5.5 * PX, -5.5 * PX], [-80 + 20.5 * PX, -5.5 * PX], [-80 + 20.5 * PX, -20.5 * PX], [-80 + 5.5 * PX, -20.5 * PX], [-80 + 5.5 * PX, -5.5 * PX]]]}
        c = analyze(request(half, edge_rule='center'))['pixels_in_polygon']
        t = analyze(request(half, edge_rule='all_touched'))['pixels_in_polygon']
        f = analyze(request(half, edge_rule='fraction'))
        self.assertGreater(t, c)
        self.assertAlmostEqual(f['pixels_in_polygon'], 15 * 15, delta=0.001)    # fracción: suma de coberturas = área en píxeles
        self.assertGreaterEqual(t, f['pixels_in_polygon'])
        with self.assertRaisesRegex(InputError, 'EDGE_RULE_REQUIRED'):
            analyze(request(half, edge_rule=None))

    def test_baseline_forest_is_applied_only_when_declared(self):
        r = analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest.tif'], 'forest_values': [1]}))
        y21 = r['loss_by_year']['2021']
        self.assertEqual(y21['pixels'], 100)
        self.assertEqual(y21['pixels_on_baseline_forest'], 50)             # solo las filas 10..14 eran bosque
        self.assertEqual(r['loss_by_year']['2022']['pixels_on_baseline_forest'], 0)
        self.assertAlmostEqual(r['loss_ha_on_baseline_forest_from_year'], y21['ha_on_baseline_forest'], places=9)
        self.assertEqual(r['baseline']['forest_values'], [1])
        with self.assertRaisesRegex(InputError, 'BASELINE_VALUES_REQUIRED'):
            analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest.tif']}))

    def test_finer_baseline_is_averaged_per_loss_pixel_and_misaligned_grid_is_rejected(self):
        fine = np.zeros((240, 240), dtype=np.uint8); fine[:, 0::3] = 1           # 10 m frente a 30 m: un tercio de cada píxel de pérdida es bosque
        write_tif('forest_fine.tif', fine, px=PX / 3)
        r = analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest_fine.tif'], 'forest_values': [1]}))
        self.assertEqual(r['baseline']['grid_ratio'], 3)
        self.assertAlmostEqual(r['loss_by_year']['2021']['pixels_on_baseline_forest'], 100 / 3, places=6)
        self.assertAlmostEqual(r['loss_by_year']['2021']['ha_on_baseline_forest'] / r['loss_by_year']['2021']['ha'], 1 / 3, places=6)
        # Umbral de fracción explícito: cada píxel de pérdida tiene 1/3 de bosque → con mínimo 0,5 no cuenta; con 0,3 sí.
        r5 = analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest_fine.tif'], 'forest_values': [1], 'fraction_min': 0.5}))
        self.assertEqual(r5['loss_by_year']['2021']['pixels_on_baseline_forest_min'], 0)
        self.assertEqual(r5['loss_ha_on_baseline_forest_min_from_year'], 0)
        r3 = analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest_fine.tif'], 'forest_values': [1], 'fraction_min': 0.3}))
        self.assertEqual(r3['loss_by_year']['2021']['pixels_on_baseline_forest_min'], 100)
        self.assertEqual(r3['baseline']['fraction_min'], 0.3)
        with self.assertRaisesRegex(InputError, 'FRACTION_MIN_INVALID'):
            analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest_fine.tif'], 'forest_values': [1], 'fraction_min': 0}))
        write_tif('forest_odd.tif', np.ones((100, 100), dtype=np.uint8), px=PX * 0.7)
        with self.assertRaisesRegex(InputError, 'BASELINE_GRID_MISMATCH'):
            analyze(request(box(5, 5, 45, 45), baseline={'tile_refs': ['forest_odd.tif'], 'forest_values': [1]}))

    def test_nodata_is_reported_apart_and_never_counted_as_loss(self):
        r = analyze(request(box(5, 5, 45, 45), loss={'tile_refs': ['loss_nodata.tif'], 'year_base': 2000, 'from_year': 2021}))
        self.assertEqual(r['pixels_nodata'], 5 * 40)
        self.assertNotIn('2255', r['loss_by_year'])
        self.assertEqual(r['loss_by_year']['2021']['pixels'], 100)

    def test_mosaic_reads_across_adjacent_tiles(self):
        g = box(60, 5, 100, 25)                                              # cruza el borde entre las dos teselas (col 80)
        r = analyze(request(g, loss={'tile_refs': ['mosaic/left.tif', 'mosaic/right.tif'], 'year_base': 2000, 'from_year': 2021}))
        self.assertEqual(r['loss_by_year']['2023']['pixels'], 100)           # bloque 10x10 de la tesela derecha
        self.assertEqual(r['pixels_in_polygon'], 40 * 20)

    def test_rejects_unsafe_or_incomplete_requests(self):
        g = box(5, 5, 45, 45)
        for ref, code in (('../loss.tif', 'TILE_REF_INVALID'), ('/etc/passwd', 'TILE_REF_INVALID'), ('http://x/y.tif', 'TILE_REF_INVALID'), ('/vsicurl/http://x/y.tif', 'TILE_REF_INVALID'), ('loss.tif.exe', 'TILE_REF_INVALID'), ('falta.tif', 'TILE_NOT_FOUND')):
            with self.assertRaisesRegex(InputError, code):
                analyze(request(g, loss={'tile_refs': [ref], 'year_base': 2000, 'from_year': 2021}))
        with self.assertRaisesRegex(InputError, 'GEOMETRY_NOT_POLYGON'):
            analyze(request({'type': 'Point', 'coordinates': [-79.99, -0.01]}))
        with self.assertRaisesRegex(InputError, 'GEOMETRY_OUTSIDE_TILES'):
            analyze(request(box(70, 70, 120, 120)))
        with self.assertRaisesRegex(InputError, 'LOSS_YEARS_REQUIRED'):
            analyze(request(g, loss={'tile_refs': ['loss.tif']}))
        with self.assertRaisesRegex(InputError, 'GEOMETRY_INVALID'):
            analyze(request({'type': 'Polygon', 'coordinates': [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]]}))
        link = Path(_TMP) / 'enlace.tif'
        try:
            link.symlink_to(Path(_TMP) / 'loss.tif')
            with self.assertRaisesRegex(InputError, 'TILE_NOT_FOUND'):
                analyze(request(g, loss={'tile_refs': ['enlace.tif'], 'year_base': 2000, 'from_year': 2021}))
        except OSError:
            pass


import math  # noqa: E402  (usado en las aserciones de latitud)

if __name__ == '__main__':
    unittest.main()
