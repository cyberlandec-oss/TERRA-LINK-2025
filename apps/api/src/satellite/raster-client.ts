import { AppError } from '../common/errors';

// SAT-08 F2 · cliente del analizador local de ráster abierto (TL_RASTER). Servicio interno fijo: la petición NUNCA elige una URL ni una ruta del servidor; las teselas se nombran por
// referencia relativa al volumen de solo lectura. Las reglas (borde del píxel, año base, línea base) viajan SIEMPRE explícitas: ni el cliente ni el servicio imponen una definición de bosque.
export type RasterEdgeRule = 'center' | 'all_touched' | 'fraction';

export interface RasterAnalysisRequest {
  /** Polígono o multipolígono GeoJSON (EPSG:4326). Sale solo hacia el analizador interno, nunca a un tercero. */
  geometry: Record<string, unknown>;
  edge_rule: RasterEdgeRule;
  loss: { tile_refs: string[]; year_base: number; from_year: number };
  baseline?: { tile_refs: string[]; forest_values: number[]; /** Umbral explícito de fracción de bosque por píxel de pérdida (0–1) para la cifra «con umbral». */ fraction_min?: number } | null;
}

export interface RasterYearLoss { pixels: number; ha: number; pixels_on_baseline_forest?: number; ha_on_baseline_forest?: number; pixels_on_baseline_forest_min?: number; ha_on_baseline_forest_min?: number }
export interface RasterAnalysisResult {
  schema: 'tl-raster-analysis/1';
  edge_rule: RasterEdgeRule;
  tiles: string[];
  pixel_size_deg: [number, number];
  pixels_in_polygon: number;
  pixels_nodata: number;
  polygon_area_ha_from_pixels: number;
  polygon_area_ha_exact: number;
  loss_by_year: Record<string, RasterYearLoss>;
  loss_from_year: number;
  loss_ha_from_year: number;
  loss_ha_on_baseline_forest_from_year: number | null;
  loss_ha_on_baseline_forest_min_from_year: number | null;
  baseline: { forest_values: number[]; tiles: string[]; grid_ratio: number; forest_pixels_in_polygon: number; fraction_min?: number } | null;
  method: string;
  limits: string[];
}

export async function analyzeRaster(req: RasterAnalysisRequest, env: NodeJS.ProcessEnv = process.env): Promise<RasterAnalysisResult> {
  const base = env.RASTER_ANALYZER_URL ?? 'http://127.0.0.1:8092';
  let response: Response;
  try {
    response = await fetch(`${base.replace(/\/$/, '')}/analyze`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req), signal: AbortSignal.timeout(65_000) });
  } catch {
    throw new AppError(503, 'RASTER_ANALYZER_UNAVAILABLE', 'El analizador de ráster no está disponible. Comprueba el servicio local y vuelve a intentar.');
  }
  const data = (await response.json().catch(() => null)) as (RasterAnalysisResult & { error?: string }) | null;
  if (!response.ok || !data || data.error) {
    const code = data?.error && /^[A-Z0-9_]{1,100}$/.test(data.error) ? data.error : 'ANALYZER_FAILED';
    throw new AppError(422, code, 'No se pudo analizar la geometría contra el ráster. Revisa la geometría, las teselas y las reglas declaradas.', [{ field: 'raster', reason: code }]);
  }
  if (data.schema !== 'tl-raster-analysis/1' || typeof data.loss_by_year !== 'object') throw new AppError(503, 'RASTER_ANALYZER_INVALID_RESPONSE', 'El analizador no devolvió una respuesta válida.');
  return data;
}
