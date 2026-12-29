import { sql, type Kysely } from 'kysely';
// RETIRADA (2026-12-29, corrección pedida por el propietario): ya no hay zonas preparadas por la administración. La tabla queda
// sin uso y se conserva con sus datos (zona DEMO de prueba); la migración ya está aplicada y no se borra.
// D-59 §5 (original): zonas de imagen satelital para la PWA de campo, preparadas desde la web por la administración.
// Aditiva. El trabajo lo hace el worker (no bloquea la petición HTTP) con arrendamiento, igual que el corredor satelital.
export async function up(db: Kysely<unknown>) {
  await sql`CREATE TABLE field_imagery_zones (
    id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES organizations(id), name text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
    west numeric(10,6) NOT NULL, south numeric(10,6) NOT NULL, east numeric(10,6) NOT NULL, north numeric(10,6) NOT NULL,
    until_date date NOT NULL, source_plot_count integer,
    status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','READY','FAILED','WITHDRAWN')),
    attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(), lease_token uuid, lease_until timestamptz,
    package jsonb, error_code text, error_message text,
    requested_by uuid NOT NULL REFERENCES users(id), requested_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
    withdrawn_by uuid REFERENCES users(id), withdrawn_at timestamptz, withdraw_reason text, row_version integer NOT NULL DEFAULT 1,
    UNIQUE (organization_id, id),
    CHECK (west < east AND south < north AND east - west <= 0.1 AND north - south <= 0.1)
  )`.execute(db);
  await sql`CREATE INDEX field_imagery_zones_queue ON field_imagery_zones (next_attempt_at) WHERE status IN ('QUEUED','RUNNING')`.execute(db);
  await sql`CREATE INDEX field_imagery_zones_org ON field_imagery_zones (organization_id, requested_at DESC)`.execute(db);
}
export async function down(db: Kysely<unknown>) {
  await sql`DROP TABLE field_imagery_zones`.execute(db);
}
