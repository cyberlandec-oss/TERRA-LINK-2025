import { Kysely, sql } from 'kysely';

// SAT-08 F1 (2026-12-18; propuesta adoptada por el propietario) — vía PROPIA de análisis sobre ráster abierto (Hansen GFC, JRC GFC2020, TMF), complementaria a Whisp.
// Propuesta y límites: docs/decisiones/SAT-08-ANALISIS-RASTER-ABIERTO-LATAM-2026-12-18.md. Esta fase es SOLO contrato y esquema (aditivo):
//   · nuevo tipo de proveedor LOCAL_RASTER (sin red, sin hosts, sin credencial) y el proveedor TL_RASTER registrado como PROPOSED y sin operaciones: NO analiza nada todavía (F2–F4);
//   · registro append-only de PRODUCTOS ráster (dataset, versión, ficha oficial, licencia, periodo, resolución, codificación) y de sus TESELAS (envolvente, SHA-256, tamaño, CRS, nodata),
//     de donde saldrán extensiones verificables. Ninguna fila se siembra: sin teselas registradas no hay cobertura ni análisis.
// No se toca ningún dato existente; Whisp sigue siendo el único proveedor SELECTED.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE satellite_providers DROP CONSTRAINT satellite_providers_kind_check`.execute(db);
  await sql`ALTER TABLE satellite_providers ADD CONSTRAINT satellite_providers_kind_check CHECK (kind IN ('EXTERNAL_HTTP','SYNTHETIC_FIXTURE','LOCAL_RASTER'))`.execute(db);
  await sql`ALTER TABLE satellite_providers DROP CONSTRAINT satellite_providers_hosts`.execute(db);
  await sql`ALTER TABLE satellite_providers ADD CONSTRAINT satellite_providers_hosts CHECK (
    CASE WHEN kind = 'EXTERNAL_HTTP' THEN coalesce(array_length(allowed_hosts, 1), 0) >= 1 ELSE coalesce(array_length(allowed_hosts, 1), 0) = 0 END)`.execute(db);
  await sql`ALTER TABLE satellite_jobs DROP CONSTRAINT satellite_jobs_provider_kind_check`.execute(db);
  await sql`ALTER TABLE satellite_jobs ADD CONSTRAINT satellite_jobs_provider_kind_check CHECK (provider_kind IN ('EXTERNAL_HTTP','SYNTHETIC_FIXTURE','LOCAL_RASTER'))`.execute(db);

  await sql`INSERT INTO satellite_providers (code, name, kind, selection_status, allowed_hosts, supported_operations, docs_url, license, cost_note, coverage_note, limits_note, data_sent_note, source)
    VALUES ('TL_RASTER', 'Análisis propio de Terra Link sobre ráster abierto (Hansen GFC, JRC GFC2020, TMF)', 'LOCAL_RASTER', 'PROPOSED', ARRAY[]::text[], ARRAY[]::text[],
      'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2024-v1.12/download.html',
      'Datos abiertos con atribución; la licencia de CADA producto se registra y verifica en su ficha al darlo de alta (no se presume).',
      'Sin coste por consulta; costes de almacenamiento y de descarga de las teselas.',
      'Productos globales o pantropicales por teselas de 10°×10°; la cobertura de una geometría se calcula contra las teselas REGISTRADAS y verificadas. Sin teselas registradas no hay análisis ni cobertura.',
      'No es deforestación ni conclusión: la pérdida de cobertura arbórea incluye cosecha, fuego y agroforestería; exige línea base de bosque 2020 y definición de bosque decidida. Resolución ~30 m: una finca pequeña tiene pocos píxeles.',
      'Ninguno: el análisis ocurre dentro de Terra Link; ninguna geometría sale de la plataforma.',
      'docs/decisiones/SAT-08-ANALISIS-RASTER-ABIERTO-LATAM-2026-12-18.md')`.execute(db);

  await sql`
    CREATE TABLE satellite_raster_products (
      id uuid PRIMARY KEY,
      provider_code text NOT NULL REFERENCES satellite_providers(code),
      dataset_key text NOT NULL CHECK (dataset_key ~ '^[A-Za-z0-9_.-]{2,60}$'),
      dataset_name text NOT NULL CHECK (length(btrim(dataset_name)) BETWEEN 2 AND 200),
      product_version text NOT NULL CHECK (length(btrim(product_version)) BETWEEN 1 AND 100),
      layer text NOT NULL CHECK (layer ~ '^[A-Za-z0-9_.-]{2,60}$'),
      value_encoding jsonb NOT NULL CHECK (jsonb_typeof(value_encoding) = 'object'),
      period_start date NOT NULL,
      period_end date NOT NULL,
      resolution_m numeric(10,2) NOT NULL CHECK (resolution_m > 0),
      source_url text NOT NULL CHECK (source_url ~ '^https://[^ ]+$'),
      license text NOT NULL CHECK (length(btrim(license)) BETWEEN 3 AND 300),
      attribution text NOT NULL CHECK (length(btrim(attribution)) BETWEEN 3 AND 500),
      source_note text NOT NULL CHECK (length(btrim(source_note)) BETWEEN 10 AND 1000),
      retired boolean NOT NULL DEFAULT false,
      registered_by uuid NOT NULL REFERENCES users(id),
      registered_at timestamptz NOT NULL DEFAULT now(),
      supersedes_id uuid REFERENCES satellite_raster_products(id),
      operation_id uuid NOT NULL UNIQUE,
      CONSTRAINT sat_raster_product_period CHECK (period_start <= period_end)
    )`.execute(db);
  // La llave (proveedor, dataset, versión, capa) puede repetirse SOLO como corrección que sustituye al registro anterior; el servicio exige supersedes_id y solo hay un sucesor por registro.
  await sql`CREATE INDEX sat_raster_product_key_idx ON satellite_raster_products (provider_code, dataset_key, product_version, layer, registered_at DESC)`.execute(db);
  await sql`CREATE UNIQUE INDEX sat_raster_product_one_successor ON satellite_raster_products (supersedes_id) WHERE supersedes_id IS NOT NULL`.execute(db);
  await sql`
    CREATE TABLE satellite_raster_tiles (
      id uuid PRIMARY KEY,
      product_id uuid NOT NULL REFERENCES satellite_raster_products(id),
      tile_key text NOT NULL CHECK (tile_key ~ '^[A-Za-z0-9_.-]{2,80}$'),
      bounds geometry(Polygon, 4326) NOT NULL CHECK (ST_IsValid(bounds) AND NOT ST_IsEmpty(bounds)),
      crs text NOT NULL CHECK (length(btrim(crs)) BETWEEN 3 AND 60),
      nodata numeric,
      file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
      size_bytes bigint NOT NULL CHECK (size_bytes > 0),
      storage_ref text NOT NULL CHECK (length(btrim(storage_ref)) BETWEEN 3 AND 300),
      registered_by uuid NOT NULL REFERENCES users(id),
      registered_at timestamptz NOT NULL DEFAULT now(),
      operation_id uuid NOT NULL UNIQUE,
      CONSTRAINT sat_raster_tile_uq UNIQUE (product_id, tile_key)
    )`.execute(db);
  await sql`CREATE INDEX sat_raster_tile_geom_idx ON satellite_raster_tiles USING gist (bounds)`.execute(db);
  for (const t of ['satellite_raster_products', 'satellite_raster_tiles']) {
    await sql.raw(`CREATE FUNCTION ${t}_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${t} es append-only: una corrección crea un registro nuevo que sustituye al anterior'; END $$`).execute(db);
    await sql.raw(`CREATE TRIGGER ${t}_no_mutation BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION ${t}_append_only()`).execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE satellite_raster_tiles`.execute(db);
  await sql`DROP TABLE satellite_raster_products`.execute(db);
  await sql`DROP FUNCTION satellite_raster_tiles_append_only()`.execute(db);
  await sql`DROP FUNCTION satellite_raster_products_append_only()`.execute(db);
  await sql`DELETE FROM satellite_providers WHERE code = 'TL_RASTER'`.execute(db);
  await sql`ALTER TABLE satellite_jobs DROP CONSTRAINT satellite_jobs_provider_kind_check`.execute(db);
  await sql`ALTER TABLE satellite_jobs ADD CONSTRAINT satellite_jobs_provider_kind_check CHECK (provider_kind IN ('EXTERNAL_HTTP','SYNTHETIC_FIXTURE'))`.execute(db);
  await sql`ALTER TABLE satellite_providers DROP CONSTRAINT satellite_providers_hosts`.execute(db);
  await sql`ALTER TABLE satellite_providers ADD CONSTRAINT satellite_providers_hosts CHECK (
    CASE WHEN kind = 'EXTERNAL_HTTP' THEN coalesce(array_length(allowed_hosts, 1), 0) >= 1 ELSE coalesce(array_length(allowed_hosts, 1), 0) = 0 END)`.execute(db);
  await sql`ALTER TABLE satellite_providers DROP CONSTRAINT satellite_providers_kind_check`.execute(db);
  await sql`ALTER TABLE satellite_providers ADD CONSTRAINT satellite_providers_kind_check CHECK (kind IN ('EXTERNAL_HTTP','SYNTHETIC_FIXTURE'))`.execute(db);
}
