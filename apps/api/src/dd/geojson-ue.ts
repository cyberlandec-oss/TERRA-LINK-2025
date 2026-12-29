// D-58 §4: geolocalización del lote en GeoJSON para que el operador de la UE (normalmente el importador) la cargue en su DDS.
//
// Se construye SOLO desde la instantánea inmutable del paquete exportado (la misma de la que sale el DD_PACKAGE): nunca desde
// datos en curso. Sigue la convención ya adoptada en P0-009 / D-05.A para el destino:
// - FeatureCollection RFC 7946, [longitud, latitud] WGS84, una Feature por parcela de origen.
// - Coordenadas con 6 decimales: es formato de intercambio (el destino trunca a seis), no prueba de precisión de captura.
// - Propiedades del destino: `ProductionPlace` (código de parcela), `ProducerCountry` solo si la parcela tiene país de producción
//   DECLARADO, `Area` (ha, número) solo en puntos y solo si la versión la declara. `ProducerName` NO va: es dato personal.
// - Sin miembros propios de Terra Link en el archivo: debe poder cargarse tal cual. Lo que el archivo no dice (límites, hash) va en
//   la respuesta y en la pantalla.
// Si una parcela de origen no tiene geometría, no se genera nada: un archivo parcial parecería completo.
// Generar este archivo NO presenta una DDS ni acredita que el sistema de la UE lo acepte (no se ha probado contra él).

import { createHash } from 'crypto';
import type { DdContent } from './requirements';

export const GEOJSON_UE_DECIMALS = 6;

type Position = number[];
type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };

export class GeoJsonUeError extends Error {
  constructor(readonly code: 'GEOLOCATION_INCOMPLETE' | 'GEOMETRY_NOT_SUPPORTED', message: string, readonly plots: string[]) { super(message); }
}

const round = (n: number) => Number(n.toFixed(GEOJSON_UE_DECIMALS));
// Se conservan solo longitud y latitud: la altitud no forma parte del formato del destino.
const pos = (p: Position): Position => [round(p[0]), round(p[1])];
const ring = (r: Position[]) => r.map(pos);

function normalize(g: unknown): Geometry | null {
  const x = g as { type?: string; coordinates?: unknown } | null;
  if (!x || !Array.isArray(x.coordinates)) return null;
  if (x.type === 'Point') return { type: 'Point', coordinates: pos(x.coordinates as Position) };
  if (x.type === 'Polygon') return { type: 'Polygon', coordinates: (x.coordinates as Position[][]).map(ring) };
  if (x.type === 'MultiPolygon') return { type: 'MultiPolygon', coordinates: (x.coordinates as Position[][][]).map((p) => p.map(ring)) };
  return null;
}

/** `areas`: superficie declarada (ha) por versión de parcela; las versiones son inmutables, así que el resultado es repetible. */
export function lotGeoJson(content: DdContent, areas: Record<string, string | null>) {
  const sinGeometria = content.plots.filter((p) => p.geometry == null).map((p) => p.plot_code);
  if (sinGeometria.length) {
    throw new GeoJsonUeError('GEOLOCATION_INCOMPLETE', `No se genera el GeoJSON: ${sinGeometria.length} parcela(s) de origen no tienen geometría en la instantánea. Un archivo parcial parecería completo.`, sinGeometria);
  }
  const noAdmitidas = content.plots.filter((p) => normalize(p.geometry) == null).map((p) => p.plot_code);
  if (noAdmitidas.length) {
    throw new GeoJsonUeError('GEOMETRY_NOT_SUPPORTED', 'Hay geometrías que no son punto, polígono ni multipolígono: no se exportan transformadas.', noAdmitidas);
  }
  const features = content.plots.map((p) => {
    const geometry = normalize(p.geometry)!;
    const country = p.production_country?.country?.trim();
    const area = p.version_id ? areas[p.version_id] : null;
    const properties: Record<string, string | number> = { ProductionPlace: p.plot_code };
    if (country) properties.ProducerCountry = country.toUpperCase();
    if (geometry.type === 'Point' && area != null && Number.isFinite(Number(area))) properties.Area = Number(area);
    return { type: 'Feature', geometry, properties };
  });
  const body = JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
  const sinPais = content.plots.filter((p) => !p.production_country?.country?.trim()).map((p) => p.plot_code);
  const puntosSinArea = features.filter((f) => f.geometry.type === 'Point' && f.properties.Area === undefined).map((f) => f.properties.ProductionPlace as string);
  return {
    body,
    sha256: createHash('sha256').update(body, 'utf8').digest('hex'),
    features: features.length,
    without_country: sinPais,
    points_without_area: puntosSinArea,
  };
}
