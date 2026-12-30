import { lotGeoJson, GeoJsonUeError } from './geojson-ue';
import type { DdContent } from './requirements';

// Contenido mínimo SINTÉTICO: solo los campos que lee el generador.
const plot = (code: string, geometry: unknown, extra: Record<string, unknown> = {}) => ({
  plot_id: `id-${code}`, plot_code: code, version_id: `v-${code}`, version_number: 1, geometry_type: null, geometry_hash: 'h', validation_status: 'VALID', gis_status: 'VALID', geometry, ...extra,
});
const content = (plots: unknown[]) => ({ plots } as unknown as DdContent);

describe('GeoJSON del lote para el importador (D-58 §4)', () => {
  it('una Feature por parcela, 6 decimales, sin altitud ni datos personales ni miembros propios', () => {
    const g = lotGeoJson(content([
      plot('P-1', { type: 'Polygon', coordinates: [[[-80.12345678, -0.98765432, 12], [-80.1, -0.98], [-80.11, -0.97], [-80.12345678, -0.98765432, 12]]] }, { production_country: { declaration_number: 1, country: 'ec', declared_at: 'x' } }),
      plot('P-2', { type: 'Point', coordinates: [-79.5000001, -1.2] }),
    ]), { 'v-P-2': '2.50' });
    const fc = JSON.parse(g.body);
    expect(Object.keys(fc)).toEqual(['type', 'features']);
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0].geometry.coordinates[0][0]).toEqual([-80.123457, -0.987654]);
    expect(fc.features[0].properties).toEqual({ ProductionPlace: 'P-1', ProducerCountry: 'EC' });
    expect(fc.features[1].properties).toEqual({ ProductionPlace: 'P-2', Area: 2.5 });
    expect(g.body).not.toMatch(/ProducerName|terra_link/);
    expect(g.without_country).toEqual(['P-2']);
    expect(g.points_without_area).toEqual([]);
    expect(g.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('el área solo va en puntos y el resultado es repetible (mismo hash)', () => {
    const c = content([plot('P-3', { type: 'MultiPolygon', coordinates: [[[[0, 0], [0, 1], [1, 1], [0, 0]]]] })]);
    const a = lotGeoJson(c, { 'v-P-3': '9' });
    expect(JSON.parse(a.body).features[0].properties).toEqual({ ProductionPlace: 'P-3' });
    expect(lotGeoJson(c, { 'v-P-3': '9' }).sha256).toBe(a.sha256);
    expect(lotGeoJson(content([plot('P-4', { type: 'Point', coordinates: [1, 2] })]), {}).points_without_area).toEqual(['P-4']);
  });

  it('una parcela sin geometría o con un tipo no admitido impide generar el archivo', () => {
    expect(() => lotGeoJson(content([plot('P-5', { type: 'Point', coordinates: [1, 2] }), plot('P-6', null)]), {})).toThrow(GeoJsonUeError);
    try { lotGeoJson(content([plot('P-6', null)]), {}); } catch (e) { expect((e as GeoJsonUeError).code).toBe('GEOLOCATION_INCOMPLETE'); expect((e as GeoJsonUeError).plots).toEqual(['P-6']); }
    try { lotGeoJson(content([plot('P-7', { type: 'LineString', coordinates: [[0, 0], [1, 1]] })]), {}); } catch (e) { expect((e as GeoJsonUeError).code).toBe('GEOMETRY_NOT_SUPPORTED'); }
  });
});
