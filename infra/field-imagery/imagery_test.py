"""Pruebas sin red ni GDAL: validación de la petición y lista cerrada de orígenes de imagen."""
import unittest
from imagery import InputError, allowed_asset, tile_bounds, valid_tile, validate


class ValidateTest(unittest.TestCase):
    def test_acepta_zona_pequena(self):
        self.assertEqual(validate([-80.265, -0.87, -80.245, -0.85], 'a1b2-zona', '2026-12-28'), [-80.265, -0.87, -80.245, -0.85])

    def test_rechaza_zona_grande_invertida_o_no_finita(self):
        for bbox in ([-81, -1, -80, 0], [-80.2, -0.8, -80.3, -0.7], [float('nan'), 0, 1, 1], [0, 0, 0.05], 'x'):
            with self.assertRaises(InputError):
                validate(bbox, 'zona', '2026-12-28')

    def test_rechaza_identificador_o_fecha_peligrosos(self):
        for pid, until in (('../etc', '2026-12-28'), ('zona/x', '2026-12-28'), ('zona', '28-12-2026'), ('zona', '2026-12-28T00')):
            with self.assertRaises(InputError):
                validate([-80.2, -0.8, -80.19, -0.79], pid, until)

    def test_solo_imagenes_sentinel_cogs(self):
        self.assertTrue(allowed_asset('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/17/M/NV/2025/9/S2C/TCI.tif'))
        for url in ('http://sentinel-cogs.s3.amazonaws.com/a.tif', 'https://evil.example/a.tif', 'https://sentinel-cogs.s3.amazonaws.com/a.tif?x=1', None):
            self.assertFalse(allowed_asset(url))


class TileTest(unittest.TestCase):
    def test_limites_de_tesela(self):
        w, s, e, n = tile_bounds(14, 4540, 8230)
        self.assertAlmostEqual(e - w, 360 / 2 ** 14)
        self.assertTrue(s < n)

    def test_solo_ecuador_y_zooms_de_zona(self):
        def tile(lon, lat, z):
            n = 2 ** z
            import math
            return z, int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
        self.assertTrue(valid_tile(*tile(-80.16, -0.85, 14)))   # Calceta, Manabí
        self.assertTrue(valid_tile(*tile(-90.3, -0.7, 12)))     # Galápagos
        self.assertFalse(valid_tile(*tile(-80.16, -0.85, 8)))   # demasiado lejos: no se genera
        self.assertFalse(valid_tile(*tile(-80.16, -0.85, 15)))  # más allá de 10 m no aporta
        self.assertFalse(valid_tile(*tile(-3.7, 40.4, 14)))     # Madrid: fuera de Ecuador
        self.assertFalse(valid_tile(14, 2 ** 14, 0))


if __name__ == '__main__':
    unittest.main()
