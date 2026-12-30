import { Kysely, sql } from 'kysely';

// SAT-08 D6 (2026-12-18; criterio ESTRICTO aprobado por el propietario) — cobertura calculada del análisis propio sobre ráster abierto (TL_RASTER).
// Migración ADITIVA: un criterio de cobertura puede declarar el ROL de cada dataset exigido:
//   · CHANGE (por omisión): serie temporal de cambio; su periodo debe llegar hasta la fecha del análisis. Si el dato termina antes (p. ej. Hansen 2024-12-31), el periodo NO está cubierto: no se afirma cobertura de lo que no se observa.
//   · BASELINE: capa de línea base de una fecha concreta (p. ej. JRC GFC2020); basta que su periodo contenga la fecha de corte del criterio (`period_from`), no que llegue a hoy.
// Los criterios existentes (Whisp) quedan con `{}` = todos CHANGE: nada cambia para ellos. La tabla sigue siendo append-only: este es un ALTER, no una reescritura de filas.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE satellite_coverage_criteria ADD COLUMN dataset_roles jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(dataset_roles) = 'object')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE satellite_coverage_criteria DROP COLUMN dataset_roles`.execute(db);
}
