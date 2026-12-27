import { Kysely, sql } from 'kysely';

// SAT-07 F1 (diseño aprobado 2026-12-16, docs/decisiones/SAT-07-DISENO-SUFICIENCIA-EVIDENCIA-SATELITAL-2026-12-16.md).
// Aditiva: no toca `satellite_results` ni su cobertura declarada. Cada evaluación es inmutable; corregir = registro nuevo que sustituye al anterior.
// `computed_coverage` queda NOT_COMPUTABLE hasta que exista la tabla de extensiones verificadas (F4): no se infiere cobertura de la respuesta.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE satellite_evidence_assessments (
      id                uuid PRIMARY KEY,
      organization_id   uuid NOT NULL REFERENCES organizations(id),
      result_id         uuid NOT NULL,
      plot_id           uuid NOT NULL,
      plot_version_id   uuid NOT NULL,
      geometry_hash     char(64) NOT NULL CHECK (geometry_hash ~ '^[0-9a-f]{64}$'),
      declared_coverage text NOT NULL CHECK (declared_coverage IN ('COVERED','PARTIAL','NOT_COVERED','UNKNOWN')),
      computed_coverage text NOT NULL DEFAULT 'NOT_COMPUTABLE' CHECK (computed_coverage IN ('FULL','PARTIAL','NONE','NOT_COMPUTABLE')),
      computed_basis    text,
      sufficiency       text NOT NULL CHECK (sufficiency IN ('SUFFICIENT','INSUFFICIENT')),
      reason            text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
      rules_version     text NOT NULL,
      assessed_by       uuid NOT NULL REFERENCES users(id),
      assessed_at       timestamptz NOT NULL DEFAULT now(),
      supersedes_id     uuid,
      operation_id      uuid NOT NULL,
      CONSTRAINT sat_evid_org_id_uq UNIQUE (organization_id, id),
      CONSTRAINT sat_evid_operation_uq UNIQUE (organization_id, operation_id),
      CONSTRAINT sat_evid_result_fk FOREIGN KEY (organization_id, result_id) REFERENCES satellite_results(organization_id, id),
      CONSTRAINT sat_evid_plot_fk FOREIGN KEY (organization_id, plot_id) REFERENCES plots(organization_id, id),
      CONSTRAINT sat_evid_version_fk FOREIGN KEY (organization_id, plot_version_id) REFERENCES plot_versions(organization_id, id),
      CONSTRAINT sat_evid_supersedes_fk FOREIGN KEY (organization_id, supersedes_id) REFERENCES satellite_evidence_assessments(organization_id, id),
      CONSTRAINT sat_evid_basis CHECK ((computed_coverage = 'NOT_COMPUTABLE') = (computed_basis IS NULL))
    )`.execute(db);
  // Una evaluación solo puede ser sustituida una vez: la cadena es lineal y la vigente es la última.
  await sql`CREATE UNIQUE INDEX sat_evid_one_successor ON satellite_evidence_assessments (supersedes_id) WHERE supersedes_id IS NOT NULL`.execute(db);
  await sql`CREATE INDEX sat_evid_result_idx ON satellite_evidence_assessments (organization_id, result_id, assessed_at DESC)`.execute(db);
  await sql`CREATE INDEX sat_evid_plot_idx ON satellite_evidence_assessments (organization_id, plot_id, assessed_at DESC)`.execute(db);
  await sql`CREATE FUNCTION satellite_evidence_assessments_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'satellite_evidence_assessments es append-only: una corrección crea una evaluación nueva que sustituye a la anterior'; END $$`.execute(db);
  await sql`CREATE TRIGGER satellite_evidence_assessments_no_mutation BEFORE UPDATE OR DELETE ON satellite_evidence_assessments FOR EACH ROW EXECUTE FUNCTION satellite_evidence_assessments_append_only()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE satellite_evidence_assessments`.execute(db);
  await sql`DROP FUNCTION satellite_evidence_assessments_append_only()`.execute(db);
}
