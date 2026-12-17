import { Kysely, sql } from 'kysely';

// SAT-07 F4: cobertura CALCULADA a partir de extensiones de datasets VERIFICADAS por una persona de plataforma, con su fuente oficial.
// Ninguna fila se siembra: sin extensión verificada, la cobertura calculada sigue NOT_COMPUTABLE. Todo es append-only (corregir = fila nueva que sustituye).
// `dataset_key` es el prefijo con el que el proveedor nombra las propiedades de ese dataset en su respuesta (p. ej. el de Whisp para una familia de campos).

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE satellite_dataset_extents (
      id              uuid PRIMARY KEY,
      provider_code   text NOT NULL REFERENCES satellite_providers(code),
      dataset_key     text NOT NULL CHECK (dataset_key ~ '^[A-Za-z0-9_.-]{2,60}$'),
      dataset_name    text NOT NULL CHECK (length(btrim(dataset_name)) BETWEEN 2 AND 200),
      dataset_version text CHECK (dataset_version IS NULL OR length(btrim(dataset_version)) BETWEEN 1 AND 100),
      extent          geometry(MultiPolygon, 4326) NOT NULL CHECK (ST_IsValid(extent) AND NOT ST_IsEmpty(extent)),
      period_start    date NOT NULL,
      period_end      date NOT NULL,
      resolution_m    numeric(10,2) CHECK (resolution_m IS NULL OR resolution_m > 0),
      source_url      text NOT NULL CHECK (source_url ~ '^https://[^ ]+$'),
      source_note     text NOT NULL CHECK (length(btrim(source_note)) BETWEEN 10 AND 1000),
      retired         boolean NOT NULL DEFAULT false,
      verified_by     uuid NOT NULL REFERENCES users(id),
      verified_at     timestamptz NOT NULL DEFAULT now(),
      supersedes_id   uuid REFERENCES satellite_dataset_extents(id),
      operation_id    uuid NOT NULL UNIQUE,
      CONSTRAINT sat_extent_period CHECK (period_start <= period_end)
    )`.execute(db);
  await sql`CREATE UNIQUE INDEX sat_extent_one_successor ON satellite_dataset_extents (supersedes_id) WHERE supersedes_id IS NOT NULL`.execute(db);
  await sql`CREATE INDEX sat_extent_key_idx ON satellite_dataset_extents (provider_code, dataset_key, verified_at DESC)`.execute(db);
  await sql`CREATE INDEX sat_extent_geom_idx ON satellite_dataset_extents USING gist (extent)`.execute(db);

  await sql`
    CREATE TABLE satellite_coverage_criteria (
      id                uuid PRIMARY KEY,
      provider_code     text NOT NULL REFERENCES satellite_providers(code),
      version           text NOT NULL CHECK (version ~ '^[0-9]+\\.[0-9]+\\.[0-9]+$'),
      required_datasets text[] NOT NULL CHECK (cardinality(required_datasets) BETWEEN 1 AND 40),
      period_from       date NOT NULL,
      reason            text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
      decided_by        uuid NOT NULL REFERENCES users(id),
      decided_at        timestamptz NOT NULL DEFAULT now(),
      supersedes_id     uuid REFERENCES satellite_coverage_criteria(id),
      operation_id      uuid NOT NULL UNIQUE,
      CONSTRAINT sat_criteria_version_uq UNIQUE (provider_code, version)
    )`.execute(db);
  await sql`CREATE UNIQUE INDEX sat_criteria_one_successor ON satellite_coverage_criteria (supersedes_id) WHERE supersedes_id IS NOT NULL`.execute(db);

  for (const t of ['satellite_dataset_extents', 'satellite_coverage_criteria']) {
    await sql.raw(`CREATE FUNCTION ${t}_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${t} es append-only: una corrección crea un registro nuevo que sustituye al anterior'; END $$`).execute(db);
    await sql.raw(`CREATE TRIGGER ${t}_no_mutation BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION ${t}_append_only()`).execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE satellite_coverage_criteria`.execute(db);
  await sql`DROP TABLE satellite_dataset_extents`.execute(db);
  await sql`DROP FUNCTION satellite_coverage_criteria_append_only()`.execute(db);
  await sql`DROP FUNCTION satellite_dataset_extents_append_only()`.execute(db);
}
