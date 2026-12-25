import { Kysely, sql } from 'kysely';

// SAT-08 F4 (2026-12-18; D1–D6 aprobadas por el propietario) — ver docs/decisiones/SAT-08-F4-ESPECIFICACION-2026-12-18.md. Migración ADITIVA:
//   · `satellite_providers.role` (PRIMARY | CROSS_CHECK): un SELECTED por rol, en vez de uno solo (D4). Whisp sigue PRIMARY y sin cambios; TL_RASTER es CROSS_CHECK.
//     Seleccionar TL_RASTER NO se hace aquí: exige responsable y referencia de decisión (constraint existente) y se registra como operación sobre la base real.
//   · `satellite_raster_analyses`: resultado APPEND-ONLY de un análisis propio de una versión de parcela (parámetros, teselas con SHA-256, cifras y límites). Una corrección o un nuevo análisis
//     crea un registro nuevo que sustituye al anterior (supersedes_id). Es una señal para revisión: no concluye deforestación ni cumplimiento.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE satellite_providers ADD COLUMN role text NOT NULL DEFAULT 'PRIMARY' CHECK (role IN ('PRIMARY','CROSS_CHECK'))`.execute(db);
  await sql`UPDATE satellite_providers SET role = 'CROSS_CHECK' WHERE code = 'TL_RASTER'`.execute(db);
  await sql`ALTER TABLE satellite_providers ADD CONSTRAINT satellite_providers_local_is_cross_check CHECK (kind <> 'LOCAL_RASTER' OR role = 'CROSS_CHECK')`.execute(db);
  await sql`DROP INDEX satellite_providers_one_selected`.execute(db);
  await sql`CREATE UNIQUE INDEX satellite_providers_one_selected_per_role ON satellite_providers (role) WHERE selection_status = 'SELECTED'`.execute(db);

  await sql`
    CREATE TABLE satellite_raster_analyses (
      id uuid PRIMARY KEY,
      organization_id uuid NOT NULL REFERENCES organizations(id),
      plot_id uuid NOT NULL,
      plot_version_id uuid NOT NULL,
      geometry_hash char(64) NOT NULL CHECK (geometry_hash ~ '^[0-9a-f]{64}$'),
      provider_code text NOT NULL REFERENCES satellite_providers(code),
      status text NOT NULL CHECK (status IN ('COMPLETED','OUT_OF_SCOPE','NOT_ANALYZABLE')),
      reason_code text CHECK (reason_code IS NULL OR reason_code ~ '^[A-Z][A-Z0-9_]{2,59}$'),
      geometry_mode text NOT NULL CHECK (geometry_mode IN ('POLYGON','POINT_BUFFER','NONE')),
      buffer_radius_m numeric(10,2) CHECK (buffer_radius_m IS NULL OR buffer_radius_m > 0),
      buffer_basis text CHECK (buffer_basis IS NULL OR buffer_basis IN ('DECLARED_AREA','MAX_4_HA')),
      edge_rule_requested text CHECK (edge_rule_requested IS NULL OR edge_rule_requested IN ('fraction','center','all_touched')),
      edge_rule_applied text CHECK (edge_rule_applied IS NULL OR edge_rule_applied IN ('fraction','center','all_touched')),
      parameters jsonb NOT NULL CHECK (jsonb_typeof(parameters) = 'object'),
      loss_product_id uuid REFERENCES satellite_raster_products(id),
      baseline_product_id uuid REFERENCES satellite_raster_products(id),
      tiles jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tiles) = 'array'),
      result jsonb CHECK (result IS NULL OR jsonb_typeof(result) = 'object'),
      result_hash char(64) CHECK (result_hash IS NULL OR result_hash ~ '^[0-9a-f]{64}$'),
      limits text[] NOT NULL DEFAULT ARRAY[]::text[],
      supersedes_id uuid REFERENCES satellite_raster_analyses(id),
      requested_by uuid NOT NULL REFERENCES users(id),
      requested_at timestamptz NOT NULL DEFAULT now(),
      operation_id uuid NOT NULL,
      CONSTRAINT sat_raster_analysis_org_id_uq UNIQUE (organization_id, id),
      CONSTRAINT sat_raster_analysis_operation_uq UNIQUE (organization_id, operation_id),
      CONSTRAINT sat_raster_analysis_plot_fk FOREIGN KEY (organization_id, plot_id) REFERENCES plots(organization_id, id),
      CONSTRAINT sat_raster_analysis_version_fk FOREIGN KEY (organization_id, plot_version_id) REFERENCES plot_versions(organization_id, id),
      CONSTRAINT sat_raster_analysis_completed CHECK ((status = 'COMPLETED') = (result IS NOT NULL AND result_hash IS NOT NULL AND reason_code IS NULL)),
      CONSTRAINT sat_raster_analysis_buffer CHECK ((geometry_mode = 'POINT_BUFFER') = (buffer_radius_m IS NOT NULL AND buffer_basis IS NOT NULL))
    )`.execute(db);
  await sql`CREATE INDEX sat_raster_analysis_plot_idx ON satellite_raster_analyses (organization_id, plot_id, requested_at DESC)`.execute(db);
  await sql`CREATE UNIQUE INDEX sat_raster_analysis_one_successor ON satellite_raster_analyses (supersedes_id) WHERE supersedes_id IS NOT NULL`.execute(db);
  await sql.raw(`CREATE FUNCTION satellite_raster_analyses_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'satellite_raster_analyses es append-only: un nuevo análisis crea un registro nuevo que sustituye al anterior'; END $$`).execute(db);
  await sql`CREATE TRIGGER satellite_raster_analyses_no_mutation BEFORE UPDATE OR DELETE ON satellite_raster_analyses FOR EACH ROW EXECUTE FUNCTION satellite_raster_analyses_append_only()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE satellite_raster_analyses`.execute(db);
  await sql`DROP FUNCTION satellite_raster_analyses_append_only()`.execute(db);
  await sql`DROP INDEX satellite_providers_one_selected_per_role`.execute(db);
  await sql`CREATE UNIQUE INDEX satellite_providers_one_selected ON satellite_providers ((selection_status)) WHERE selection_status = 'SELECTED'`.execute(db);
  await sql`ALTER TABLE satellite_providers DROP CONSTRAINT satellite_providers_local_is_cross_check`.execute(db);
  await sql`ALTER TABLE satellite_providers DROP COLUMN role`.execute(db);
}
