// Señal de PÉRDIDA satelital detectada (hallazgo ENSAYO-E2E-TOTAL). Solo lectura, derivada de resultados ya guardados.
// No bloquea ni concluye: hace visible la pérdida y obliga a que quien registre una conclusión favorable la reconozca por escrito.
// No entra en el contenido de la instantánea (no cambia su hash).
import { sql, type Kysely } from 'kysely';
import type { Database } from '../db/schema';
import { comparisonForRow, primaryResultFor } from './raster-analysis';

const DESDE = 2021;

export interface LossSignal {
  plot_code: string;
  plot_version_id: string;
  /** ON_BASELINE_FOREST: el análisis propio ve pérdida sobre bosque 2020. OUTSIDE_BASELINE_FOREST: pérdida fuera de él. FOREST_OVERLAP_UNKNOWN: solo el principal (no distingue bosque). */
  level: 'ON_BASELINE_FOREST' | 'OUTSIDE_BASELINE_FOREST' | 'FOREST_OVERLAP_UNKNOWN';
  primary_loss_present: boolean | null;
  raster: { loss_ha: number | null; upper_bound_ha: number | null; on_forest_ha: number | null; on_forest_upper_bound_ha: number | null } | null;
  comparison: 'CONSISTENT' | 'REVIEW' | 'NOT_COMPARABLE' | null;
}

/** Función pura: null si ninguna fuente detecta pérdida desde 2021. */
export function decideLossSignal(plot: { plot_code: string; plot_version_id: string }, primary: Record<string, unknown> | null, raster: LossSignal['raster'], comparison: LossSignal['comparison']): LossSignal | null {
  const anios = primary ? Object.entries(primary).flatMap(([k, v]) => { const m = /^GFC_loss_year_(\d{4})$/.exec(k); return m && Number(m[1]) >= DESDE && v !== null && v !== undefined && Number.isFinite(Number(v)) ? [Number(v)] : []; }) : [];
  const primaryPresent = anios.length ? anios.some((v) => v > 0) : null;
  const rasterPresent = !!raster && ((raster.loss_ha ?? 0) > 0 || (raster.upper_bound_ha ?? 0) > 0);
  if (!primaryPresent && !rasterPresent) return null;
  const enBosque = !!raster && ((raster.on_forest_ha ?? 0) > 0 || (raster.on_forest_upper_bound_ha ?? 0) > 0);
  const level = enBosque ? 'ON_BASELINE_FOREST' : rasterPresent && raster!.on_forest_ha !== null ? 'OUTSIDE_BASELINE_FOREST' : 'FOREST_OVERLAP_UNKNOWN';
  return { ...plot, level, primary_loss_present: primaryPresent, raster, comparison };
}

export async function lossSignals(db: Kysely<Database>, orgId: string, plots: Array<{ plot_code: string; plot_version_id: string | null }>): Promise<LossSignal[]> {
  const out: LossSignal[] = [];
  const vistas = new Set<string>();
  for (const p of plots) {
    if (!p.plot_version_id || vistas.has(p.plot_version_id)) continue;
    vistas.add(p.plot_version_id);
    const r = (await sql<{ status: string; geometry_mode: string; parameters: unknown; summary: Record<string, unknown> | null; upper_bound: Record<string, unknown> | null }>`
      SELECT status, geometry_mode, parameters, result->'summary' AS summary, result->'precautionary_upper_bound' AS upper_bound
      FROM satellite_raster_analyses WHERE organization_id = ${orgId} AND plot_version_id = ${p.plot_version_id} AND status = 'COMPLETED' ORDER BY requested_at DESC LIMIT 1`.execute(db)).rows[0];
    const num = (v: unknown) => (typeof v === 'number' ? v : null);
    const raster = r ? { loss_ha: num(r.summary?.loss_ha_from_year), upper_bound_ha: num(r.upper_bound?.loss_ha_from_year), on_forest_ha: num(r.summary?.loss_ha_on_baseline_forest_from_year), on_forest_upper_bound_ha: num(r.upper_bound?.loss_ha_on_baseline_forest_from_year) } : null;
    const primary = await primaryResultFor(db, orgId, p.plot_version_id);
    const comparison = r ? (await comparisonForRow(db, orgId, { plot_version_id: p.plot_version_id, status: r.status, geometry_mode: r.geometry_mode, parameters: r.parameters, summary: r.summary, upper_bound: r.upper_bound })).status : null;
    const s = decideLossSignal({ plot_code: p.plot_code, plot_version_id: p.plot_version_id }, primary?.indicators ?? null, raster, comparison);
    if (s) out.push(s);
  }
  return out;
}
