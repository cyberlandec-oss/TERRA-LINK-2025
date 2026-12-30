import type { StyleSpecification } from 'maplibre-gl';

// Estilo del mapa base de la plataforma (servicio local `maps`). Desde zoom 10 es la imagen Copernicus Sentinel-2 de 10 m;
// más lejos, la referencia de OpenStreetMap si este despliegue la preparó. Sin esos datos el mapa sigue funcionando solo con
// el satélite: no se reemplaza por ninguna fuente externa.
export interface BaseStyle { style: StyleSpecification; osm: boolean; meta: Record<string, string> }

export async function loadBaseStyle(base: string): Promise<BaseStyle> {
  const res = await fetch(`${base}/estilo.json`);
  if (!res.ok) throw new Error('SERVICE');
  const style = JSON.parse((await res.text()).split('__MAPS__').join(base)) as StyleSpecification;
  const head = await fetch(`${base}/tiles/ecuador.pmtiles`, { headers: { Range: 'bytes=0-0' } }).catch(() => null);
  const osm = !!head && (head.status === 200 || head.status === 206);
  if (osm) {
    const meta = await fetch(`${base}/metadata.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    return { style, osm, meta };
  }
  return { style: satelliteOnly(style), osm, meta: {} };
}

/** Quita la referencia OpenStreetMap del estilo: queda el fondo y la capa satelital. */
export function satelliteOnly(style: StyleSpecification): StyleSpecification {
  const sources = Object.fromEntries(Object.entries(style.sources).filter(([id]) => id !== 'osm'));
  const layers = style.layers.filter((l) => !('source' in l) || l.source !== 'osm');
  const rest: StyleSpecification = { ...style, sources, layers };
  delete rest.glyphs;
  return rest;
}
