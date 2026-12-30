import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import { readFileSync } from 'node:fs';
import { satelliteOnly } from './map-style';

const estilo = JSON.parse(readFileSync(new URL('../../../infra/maps/estilo.json', import.meta.url), 'utf8')) as StyleSpecification;

describe('mapa base satelital (D-60)', () => {
  it('desde zoom 10 solo se ve la capa Sentinel-2: ninguna capa de OpenStreetMap llega a ese zoom', () => {
    const sat = estilo.layers.find((l) => l.id === 'satelite');
    expect(sat).toMatchObject({ type: 'raster', source: 'sentinel', minzoom: 10 });
    for (const l of estilo.layers.filter((x) => 'source' in x && x.source === 'osm')) expect(l.maxzoom).toBeLessThanOrEqual(10);
    expect((estilo.sources.sentinel as { tiles: string[] }).tiles[0]).toBe('__MAPS__/satelite/{z}/{x}/{y}.png');
  });
  it('sin datos de OpenStreetMap queda un estilo válido solo con fondo y satélite', () => {
    const s = satelliteOnly(estilo);
    expect(Object.keys(s.sources)).toEqual(['sentinel']);
    expect(s.layers.map((l) => l.id)).toEqual(['fondo', 'satelite']);
    expect(s.glyphs).toBeUndefined();
  });
});
