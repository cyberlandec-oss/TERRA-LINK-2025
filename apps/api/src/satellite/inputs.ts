import { sql, type Kysely } from 'kysely';
import type { Database } from '../db/schema';

// AJ-08 · análisis satelitales como ENTRADA del riesgo y del expediente (H7/H8 del plan de revisión).
//
// Qué devuelve: para cada versión de parcela indicada, el ÚLTIMO resultado guardado por (proveedor, sintético o real), con la referencia que permite
// reconstruir qué se usó: resultado, trabajo, huella de la geometría analizada, cobertura DECLARADA, fecha DECLARADA, método y huella de la respuesta original.
// Qué NO hace: no interpreta indicadores, no asigna pesos ni umbrales y no convierte un resultado en conclusión. Un resultado de fixture sintética se
// devuelve rotulado como tal para que nadie lo cuente como análisis real.
export interface SatelliteInput {
  plot_version_id: string;
  provider_code: string;
  is_synthetic: boolean;
  result_id: string;
  job_id: string;
  geometry_hash: string;
  operation: string;
  coverage_status: 'COVERED' | 'PARTIAL' | 'NOT_COVERED' | 'UNKNOWN';
  coverage_note: string | null;
  limitations: string | null;
  analysis_date: string | null;
  method: string | null;
  raw_sha256: string | null;
  recorded_at: string;
  /** Solo presente (y siempre 'LOCAL_TRIAL') para un ensayo local acotado: así los contenidos y huellas anteriores no cambian. */
  scope?: 'LOCAL_TRIAL';
}

export async function satelliteInputs(db: Kysely<Database> | { executeQuery: never } | never, orgId: string, plotVersionIds: string[]): Promise<SatelliteInput[]> {
  if (!plotVersionIds.length) return [];
  const rows = await sql<SatelliteInput>`
    SELECT DISTINCT ON (j.plot_version_id, r.provider_code, r.is_synthetic, j.scope)
           j.plot_version_id, r.provider_code, r.is_synthetic, r.id AS result_id, j.id AS job_id, j.geometry_hash,
           j.operation, r.coverage_status, r.coverage_note, r.limitations, r.analysis_date::text AS analysis_date, r.method, r.raw_sha256, r.recorded_at::text AS recorded_at, j.scope AS job_scope
      FROM satellite_results r
      JOIN satellite_jobs j ON j.id = r.job_id AND j.organization_id = r.organization_id
     WHERE r.organization_id = ${orgId} AND j.plot_version_id = ANY(${plotVersionIds}::uuid[]) AND j.outcome = 'RESULT_AVAILABLE'
     ORDER BY j.plot_version_id, r.provider_code, r.is_synthetic, j.scope, r.recorded_at DESC, r.id DESC`.execute(db as Kysely<Database>);
  return rows.rows.map((r) => {
    const { job_scope, ...resto } = r as SatelliteInput & { job_scope: string };
    return job_scope === 'LOCAL_TRIAL' ? { ...resto, scope: 'LOCAL_TRIAL' as const } : resto;
  });
}

/** Versiones de parcela con un análisis REAL, de uso OPERATIVO y con cobertura declarada completa del proveedor indicado. Un ensayo local (LOCAL_TRIAL) nunca cuenta, aunque el proveedor sea el seleccionado. */
export const coveredByOperationalProvider = (inputs: Array<SatelliteInput & { sufficiency?: { sufficiency: string } }>, providerCode: string): string[] =>
  inputs.filter((a) => a.provider_code === providerCode && !a.is_synthetic && a.scope !== 'LOCAL_TRIAL' && evidenceSufficient(a)).map((a) => a.plot_version_id);

/**
 * SAT-07 F2 · evaluación de suficiencia VIGENTE (la última de su cadena) por resultado. Es una decisión humana sobre la evidencia, aparte de la cobertura
 * declarada por el proveedor, que no se modifica. Solo devuelve los resultados que TIENEN evaluación: sin ellas, el contenido y los hashes quedan como antes.
 */
export interface SatelliteSufficiency {
  assessment_id: string;
  sufficiency: 'SUFFICIENT' | 'INSUFFICIENT';
  declared_coverage: 'COVERED' | 'PARTIAL' | 'NOT_COVERED' | 'UNKNOWN';
  computed_coverage: string;
  reason: string;
  assessed_at: string;
  rules_version: string;
}
export async function sufficiencyByResult(db: Kysely<Database> | { executeQuery: never } | never, orgId: string, resultIds: string[]): Promise<Map<string, SatelliteSufficiency>> {
  if (!resultIds.length) return new Map();
  const rows = await sql<SatelliteSufficiency & { result_id: string }>`
    SELECT a.result_id, a.id AS assessment_id, a.sufficiency, a.declared_coverage, a.computed_coverage, a.reason, a.assessed_at::text AS assessed_at, a.rules_version
      FROM satellite_evidence_assessments a
     WHERE a.organization_id = ${orgId} AND a.result_id = ANY(${resultIds}::uuid[])
       AND NOT EXISTS (SELECT 1 FROM satellite_evidence_assessments b WHERE b.supersedes_id = a.id)`.execute(db as Kysely<Database>);
  return new Map(rows.rows.map(({ result_id, ...s }) => [result_id, s]));
}

/** Agrega la suficiencia vigente a cada entrada que la tenga (clave `sufficiency`, solo si existe). */
export async function withSufficiency<T extends { result_id: string }>(db: Kysely<Database> | { executeQuery: never } | never, orgId: string, inputs: T[]): Promise<Array<T & { sufficiency?: SatelliteSufficiency }>> {
  const m = await sufficiencyByResult(db, orgId, inputs.map((i) => i.result_id));
  return inputs.map((i) => (m.has(i.result_id) ? { ...i, sufficiency: m.get(i.result_id)! } : i));
}

/**
 * ¿La evidencia de esta entrada basta para el criterio? Una evaluación humana vigente MANDA (SUFFICIENT sí, INSUFFICIENT no); sin evaluación, solo cuenta la
 * cobertura COVERED que declare el proveedor. UNKNOWN o PARTIAL sin evaluación nunca bastan. No es conclusión regulatoria.
 */
export const evidenceSufficient = (a: { coverage_status: string; sufficiency?: { sufficiency: string } }): boolean =>
  a.sufficiency ? a.sufficiency.sufficiency === 'SUFFICIENT' : a.coverage_status === 'COVERED';
