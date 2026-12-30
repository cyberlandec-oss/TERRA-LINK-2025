import { Kysely, sql } from 'kysely';

// Catálogo de reglas de riesgo **1.0.1** (SAT-07 F2, 2026-12-16). Publicado globalmente; PUBLICAR NO ES ADOPTAR: ninguna organización lo usa hasta adoptarlo (D-07.1).
// Única diferencia con 1.0.0: SATELLITE_COVERAGE_UNKNOWN deja de depender de «D-09 parte B» y se evalúa con la cobertura declarada o la suficiencia evaluada.
// Sigue SIN severidad y con efecto NOT_ASSESSED: no bloquea ni clasifica; solo afecta a la completitud. GEOLOCATION_PROFILE conserva su dependencia (D-05.B).
// No es aprobación regulatoria (regulatory_profile NULL). 1.0.0 y sus evaluaciones no se tocan.
const VERSION = '1.0.1';
const NOTAS = 'Catálogo técnico 1.0.1 (SAT-07 F2): copia de 1.0.0 con SATELLITE_COVERAGE_UNKNOWN evaluable (cobertura declarada o suficiencia de evidencia evaluada por una persona). Sin severidad nueva y sin aprobación regulatoria. Publicar no es adoptar.';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO risk_rule_sets (version, approval_status, approved_by, source, notes, published_at, regulatory_profile)
    VALUES (${VERSION}, 'APPROVED', 'Responsable de producto (aprobación técnica local, SAT-07 F2, 2026-12-16)',
            'docs/decisiones/SAT-07-DISENO-SUFICIENCIA-EVIDENCIA-SATELITAL-2026-12-16.md', ${NOTAS}, now(), NULL)`.execute(db);
  // risk_rules es append-only: la regla satelital se inserta ya modificada (sin dependencia) en vez de actualizarse.
  const SAT = 'SATELLITE_COVERAGE_UNKNOWN';
  const LIMITE = 'SIN SEVERIDAD: la ausencia de alertas NO prueba ausencia de deforestación. Se evalúa con la cobertura declarada por el proveedor o con la suficiencia de la evidencia evaluada por una persona (SAT-07); afecta a la COMPLETITUD aunque no aporte severidad.';
  const EVIDENCIA = 'Análisis operativo de un proveedor seleccionado, con cobertura declarada completa o suficiencia de evidencia evaluada';
  const FUENTE = 'docs/13 (SATELLITE_COVERAGE_UNKNOWN); P0-028; SAT-07. Ausencia de severidad: DECISIÓN DE PRODUCTO (2026-10-15).';
  await sql`
    INSERT INTO risk_rules (rule_set_version, code, category, condition_kind, inputs, effect, explanation, limit_note, evidence_required, source, depends_on, severity)
    SELECT ${VERSION}, code, category, condition_kind, inputs, effect, explanation,
           CASE WHEN code = ${SAT} THEN ${LIMITE} ELSE limit_note END,
           CASE WHEN code = ${SAT} THEN ${EVIDENCIA} ELSE evidence_required END,
           CASE WHEN code = ${SAT} THEN ${FUENTE} ELSE source END,
           CASE WHEN code = ${SAT} THEN NULL ELSE depends_on END,
           severity
      FROM risk_rules WHERE rule_set_version = '1.0.0'`.execute(db);
  await sql`
    DO $$
    DECLARE n_old int; n_new int; sat_dep text; sat_sev text;
    BEGIN
      SELECT count(*) INTO n_old FROM risk_rules WHERE rule_set_version = '1.0.0';
      SELECT count(*) INTO n_new FROM risk_rules WHERE rule_set_version = '1.0.1';
      SELECT depends_on, severity INTO sat_dep, sat_sev FROM risk_rules WHERE rule_set_version = '1.0.1' AND code = 'SATELLITE_COVERAGE_UNKNOWN';
      IF n_old = 0 OR n_old <> n_new THEN RAISE EXCEPTION '1.0.1 debe copiar todas las reglas de 1.0.0 (% vs %).', n_old, n_new; END IF;
      IF sat_dep IS NOT NULL OR sat_sev IS NOT NULL THEN RAISE EXCEPTION 'SATELLITE_COVERAGE_UNKNOWN debe quedar evaluable y sin severidad.'; END IF;
    END $$`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Las tablas del catálogo son append-only; deshacer esta migración (solo en entornos de prueba/desarrollo) desactiva sus disparadores un momento.
  await sql`DELETE FROM risk_rule_set_adoptions WHERE rule_set_version = ${VERSION}`.execute(db);
  await sql`ALTER TABLE risk_rules DISABLE TRIGGER risk_rules_no_mutation`.execute(db);
  await sql`ALTER TABLE risk_rule_sets DISABLE TRIGGER risk_rule_sets_no_mutation`.execute(db);
  await sql`DELETE FROM risk_rules WHERE rule_set_version = ${VERSION}`.execute(db);
  await sql`DELETE FROM risk_rule_sets WHERE version = ${VERSION}`.execute(db);
  await sql`ALTER TABLE risk_rules ENABLE TRIGGER risk_rules_no_mutation`.execute(db);
  await sql`ALTER TABLE risk_rule_sets ENABLE TRIGGER risk_rule_sets_no_mutation`.execute(db);
}
