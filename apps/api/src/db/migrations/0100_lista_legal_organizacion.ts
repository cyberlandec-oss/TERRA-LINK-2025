import { sql, type Kysely } from 'kysely';
// D-58 §3 (A2): la legalidad pasa a ser una LISTA DE VERIFICACIÓN CONFIGURABLE que revisa el propio cliente.
// Aditiva: no cambia filas existentes ni el catálogo de plataforma, ni sus revisiones.
// - legal_checklist_drafts: borradores EDITABLES de la organización (lo único mutable).
// - Al publicar, la lista se escribe como una versión INMUTABLE en legal_profile_versions / legal_profile_rules (append-only), con
//   organization_id y código ORG-<organización>-<n>. Así la reutilizan la adopción, las evaluaciones por parcela y el expediente.
// - Las reglas de una lista propia pueden no citar una fuente del catálogo (source_code nulo): llevan una referencia orientativa en texto.
export async function up(db: Kysely<unknown>) {
  await sql`ALTER TABLE legal_profile_versions
    ADD COLUMN organization_id uuid REFERENCES organizations(id),
    ADD COLUMN title text,
    ADD COLUMN template_code text,
    ADD COLUMN orientative_template boolean NOT NULL DEFAULT false,
    ADD COLUMN published_by_user uuid REFERENCES users(id),
    ADD COLUMN org_sequence integer`.execute(db);
  await sql`ALTER TABLE legal_profile_versions DROP CONSTRAINT legal_profile_versions_version_check`.execute(db);
  await sql`ALTER TABLE legal_profile_versions ADD CONSTRAINT legal_profile_versions_version_check CHECK (
    (organization_id IS NULL AND version ~ '^[0-9]+\.[0-9]+\.[0-9]+$')
    OR (organization_id IS NOT NULL AND version ~ '^ORG-[0-9a-f]{32}-[0-9]+$'))`.execute(db);
  await sql`ALTER TABLE legal_profile_versions ADD CONSTRAINT legal_profile_versions_org_fields CHECK (
    organization_id IS NULL OR (title IS NOT NULL AND length(btrim(title)) BETWEEN 3 AND 200 AND published_by_user IS NOT NULL
      AND org_sequence IS NOT NULL AND org_sequence > 0 AND technical_status = 'PUBLISHED'))`.execute(db);
  await sql`CREATE UNIQUE INDEX legal_profile_versions_org_seq ON legal_profile_versions (organization_id, org_sequence) WHERE organization_id IS NOT NULL`.execute(db);

  await sql`ALTER TABLE legal_profile_rules ADD COLUMN reference text`.execute(db);
  await sql`ALTER TABLE legal_profile_rules ALTER COLUMN source_code DROP NOT NULL`.execute(db);
  await sql`ALTER TABLE legal_profile_rules ADD CONSTRAINT legal_profile_rules_source_or_org CHECK (source_code IS NOT NULL OR version LIKE 'ORG-%')`.execute(db);

  await sql`CREATE TABLE legal_checklist_drafts (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 200),
    scope_note text NOT NULL CHECK (length(btrim(scope_note)) BETWEEN 10 AND 2000),
    template_code text,
    based_on_version text REFERENCES legal_profile_versions(version),
    items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
    status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PUBLISHED','DISCARDED')),
    published_version text REFERENCES legal_profile_versions(version),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(),
    operation_id uuid NOT NULL UNIQUE,
    CHECK ((status = 'PUBLISHED') = (published_version IS NOT NULL))
  )`.execute(db);
  await sql`CREATE INDEX legal_checklist_drafts_org ON legal_checklist_drafts (organization_id, updated_at DESC)`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  await sql`DROP TABLE legal_checklist_drafts`.execute(db);
  await sql`ALTER TABLE legal_profile_rules DROP CONSTRAINT legal_profile_rules_source_or_org`.execute(db);
  await sql`ALTER TABLE legal_profile_rules ALTER COLUMN source_code SET NOT NULL`.execute(db);
  await sql`ALTER TABLE legal_profile_rules DROP COLUMN reference`.execute(db);
  await sql`DROP INDEX legal_profile_versions_org_seq`.execute(db);
  await sql`ALTER TABLE legal_profile_versions DROP CONSTRAINT legal_profile_versions_org_fields`.execute(db);
  await sql`ALTER TABLE legal_profile_versions DROP CONSTRAINT legal_profile_versions_version_check`.execute(db);
  await sql`ALTER TABLE legal_profile_versions ADD CONSTRAINT legal_profile_versions_version_check CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$')`.execute(db);
  await sql`ALTER TABLE legal_profile_versions DROP COLUMN organization_id, DROP COLUMN title, DROP COLUMN template_code,
    DROP COLUMN orientative_template, DROP COLUMN published_by_user, DROP COLUMN org_sequence`.execute(db);
}
