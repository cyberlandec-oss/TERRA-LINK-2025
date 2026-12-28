import { Kysely, sql } from 'kysely';
import { publishKdeGates, publishKdeRelease } from '../../traceability/kde-release';

// Auditoría integral 2026-12-28 (H-07). La compuerta DOWNSTREAM_READINESS (catálogo KDE 1.1.0) decía que lotes,
// procesamiento e inventario «no existen», lo que dejó de ser cierto con P0-016/P0-017. La versión publicada NO se
// modifica: se publica la 1.8.0 con la misma compuerta, el mismo modo (NOT_EVALUATED) y una nota vigente. Ninguna
// definición KDE cambia y ninguna otra compuerta se toca (cada transición usa su versión más reciente).
export async function up(db: Kysely<unknown>): Promise<void> {
  await publishKdeRelease(db, {
    version: '1.8.0',
    source: 'docs/qa/AUDITORIA_INTEGRAL_2026-12-28.md (H-07); docs/08',
    notes: 'Nota de DOWNSTREAM_READINESS actualizada: lotes, procesamiento e inventario existen; la compuerta sigue sin evaluarlos. Sin cambios en definiciones.',
    publish: [],
  });
  await publishKdeGates(db, '1.8.0', [
    { transition: 'DOWNSTREAM_READINESS', kde: null, mode: 'NOT_EVALUATED' as const,
      note: 'Lotes, procesamiento e inventario (P0-016/P0-017) tienen sus propias compuertas; esta comprobación de la entrega no los evalúa ni afirma preparación para ellos.' },
  ]);
}

// Las dos tablas son append-only por disparador. El retroceso (solo en pruebas que reconstruyen el esquema) los
// desactiva únicamente mientras retira lo que esta migración publicó, y los vuelve a activar.
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE kde_transition_gates DISABLE TRIGGER kde_transition_gates_no_mutation`.execute(db);
  await sql`ALTER TABLE kde_catalog_releases DISABLE TRIGGER kde_catalog_releases_no_mutation`.execute(db);
  await sql`DELETE FROM kde_transition_gates WHERE release_version = '1.8.0'`.execute(db);
  await sql`DELETE FROM kde_catalog_releases WHERE version = '1.8.0'`.execute(db);
  await sql`ALTER TABLE kde_catalog_releases ENABLE TRIGGER kde_catalog_releases_no_mutation`.execute(db);
  await sql`ALTER TABLE kde_transition_gates ENABLE TRIGGER kde_transition_gates_no_mutation`.execute(db);
}
