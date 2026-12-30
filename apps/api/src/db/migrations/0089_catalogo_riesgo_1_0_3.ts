import { Kysely, sql } from 'kysely';

// Catálogo de reglas de riesgo **1.0.3** (2026-12-17). Publicado globalmente; PUBLICAR NO ES ADOPTAR (D-07.1).
// Base: 1.0.1. Única diferencia: GEOLOCATION_PROFILE deja de depender de «D-05.B» fijo y se evalúa con el estado de la CONFIGURACIÓN de geolocalización que la organización adoptó
// (mismo criterio que el requisito del expediente). Sin configuración adoptada, sin revisión favorable aplicable o con parcelas sin evaluación vigente sigue siendo NO EVALUABLE.
// Sigue SIN severidad: no es un hallazgo sobre el cacao. No es aprobación regulatoria (regulatory_profile NULL). Ninguna versión anterior se toca.
const VERSION = '1.0.3';
const BASE = '1.0.1';
const COD = 'GEOLOCATION_PROFILE';
const NOTAS = 'Catálogo técnico 1.0.3: copia de 1.0.1 con GEOLOCATION_PROFILE evaluable según la configuración de geolocalización adoptada, su revisión y las evaluaciones vigentes de las parcelas de origen. Sin severidad nueva y sin aprobación regulatoria.';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO risk_rule_sets (version, approval_status, approved_by, source, notes, published_at, regulatory_profile)
    VALUES (${VERSION}, 'APPROVED', 'Responsable de producto (aprobación técnica local, 2026-12-17)',
            'docs/decisiones/SAT-07-DISENO-SUFICIENCIA-EVIDENCIA-SATELITAL-2026-12-16.md; docs/22 D-05.B', ${NOTAS}, now(), NULL)`.execute(db);
  const LIMITE = 'SIN SEVERIDAD: cumplir la configuración adoptada y revisada NO es una conclusión regulatoria ni prueba que la geolocalización satisfaga el requisito legal (D-05.B). Sin configuración adoptada, sin revisión favorable aplicable a la organización o con parcelas sin evaluación vigente, no se evalúa. Afecta a la COMPLETITUD.';
  const EVIDENCIA = 'Configuración de geolocalización adoptada por la organización, con revisión favorable aplicable y evaluación vigente del perfil técnico de cada parcela de origen';
  const FUENTE = 'docs/13; docs/22 D-05.B (Q4); catálogo 1.0.3. Ausencia de severidad: DECISIÓN DE PRODUCTO (2026-10-15).';
  await sql`
    INSERT INTO risk_rules (rule_set_version, code, category, condition_kind, inputs, effect, explanation, limit_note, evidence_required, source, depends_on, severity)
    SELECT ${VERSION}, code,  category,
           CASE WHEN code = ${COD} THEN 'geolocation_requirement' ELSE condition_kind END,
           CASE WHEN code = ${COD} THEN ARRAY['configuración de geolocalización adoptada y su revisión', 'evaluación vigente EUDR_GEO_V1 por parcela de origen']::text[] ELSE inputs END,
           effect, explanation,
           CASE WHEN code = ${COD} THEN ${LIMITE} ELSE limit_note END,
           CASE WHEN code = ${COD} THEN ${EVIDENCIA} ELSE evidence_required END,
           CASE WHEN code = ${COD} THEN ${FUENTE} ELSE source END,
           CASE WHEN code = ${COD} THEN NULL ELSE depends_on END,
           severity
      FROM risk_rules WHERE rule_set_version = ${BASE}`.execute(db);
  await sql`
    DO $$
    DECLARE n_old int; n_new int; g_dep text; g_sev text; g_kind text;
    BEGIN
      SELECT count(*) INTO n_old FROM risk_rules WHERE rule_set_version = '1.0.1';
      SELECT count(*) INTO n_new FROM risk_rules WHERE rule_set_version = '1.0.3';
      SELECT depends_on, severity, condition_kind INTO g_dep, g_sev, g_kind FROM risk_rules WHERE rule_set_version = '1.0.3' AND code = 'GEOLOCATION_PROFILE';
      IF n_old = 0 OR n_old <> n_new THEN RAISE EXCEPTION '1.0.3 debe copiar todas las reglas de 1.0.1 (% vs %).', n_old, n_new; END IF;
      IF g_dep IS NOT NULL OR g_sev IS NOT NULL OR g_kind <> 'geolocation_requirement' THEN RAISE EXCEPTION 'GEOLOCATION_PROFILE debe quedar evaluable y sin severidad.'; END IF;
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
