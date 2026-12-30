import { sql, type Kysely } from 'kysely';
// D-64 — Pasaporte de origen para el consumidor (QR en el empaque). Contrato: docs/decisiones/D-64-PASAPORTE-ORIGEN-CONSUMIDOR.md.
// Aditiva: dos tablas nuevas; no cambia filas ni columnas existentes.
// - consumer_passports: propuesta de la exportadora sobre una instantánea APROBADA, aprobación del comprador por su concesión,
//   contenido CONGELADO al publicar (con huella) y retiro por cualquiera de las dos partes. El contenido publicado no se reescribe.
// - consumer_passport_views: lecturas por día, solo la cifra (sin IP, navegador ni cookies).
export async function up(db: Kysely<unknown>) {
  await sql`CREATE TABLE consumer_passports (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations(id),
    passport_code text NOT NULL CHECK (passport_code ~ '^PAS-[0-9]{4}-[0-9]{5}$'),
    token text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{16}$'),
    dd_snapshot_id uuid NOT NULL REFERENCES dd_snapshots(id),
    grant_id uuid NOT NULL REFERENCES access_grants(id),
    buyer_user_id uuid NOT NULL REFERENCES users(id),
    status text NOT NULL CHECK (status IN ('PENDING_BUYER','PUBLISHED','REJECTED','WITHDRAWN')),
    blocks jsonb NOT NULL CHECK (jsonb_typeof(blocks) = 'array'),
    origin_message text CHECK (origin_message IS NULL OR length(btrim(origin_message)) BETWEEN 3 AND 600),
    preview jsonb NOT NULL,
    preview_hash text NOT NULL CHECK (preview_hash ~ '^[0-9a-f]{64}$'),
    brand_name text CHECK (brand_name IS NULL OR length(btrim(brand_name)) BETWEEN 2 AND 120),
    product_name text CHECK (product_name IS NULL OR length(btrim(product_name)) BETWEEN 2 AND 160),
    product_kind text CHECK (product_kind IS NULL OR product_kind IN ('CHOCOLATE','COCOA_BUTTER','COCOA_POWDER','COCOA_LIQUOR','COCOA_NIBS','COCOA_BEANS','OTHER')),
    content jsonb,
    content_hash text CHECK (content_hash IS NULL OR content_hash ~ '^[0-9a-f]{64}$'),
    proposed_by uuid NOT NULL REFERENCES users(id),
    proposed_at timestamptz NOT NULL DEFAULT now(),
    buyer_decided_at timestamptz,
    buyer_reason text,
    published_at timestamptz,
    withdrawn_by uuid REFERENCES users(id),
    withdrawn_side text CHECK (withdrawn_side IS NULL OR withdrawn_side IN ('EXPORTER','BUYER')),
    withdrawn_at timestamptz,
    withdrawn_reason text,
    operation_id uuid NOT NULL UNIQUE,
    CONSTRAINT consumer_passports_code_uq UNIQUE (organization_id, passport_code),
    CHECK ((status IN ('PUBLISHED','WITHDRAWN')) = (content IS NOT NULL OR status = 'WITHDRAWN')),
    CHECK ((content IS NULL) = (content_hash IS NULL)),
    CHECK ((content IS NULL) = (published_at IS NULL)),
    CHECK (content IS NULL OR (brand_name IS NOT NULL AND product_name IS NOT NULL AND product_kind IS NOT NULL)),
    CHECK ((status = 'WITHDRAWN') = (withdrawn_at IS NOT NULL AND withdrawn_by IS NOT NULL AND withdrawn_side IS NOT NULL AND withdrawn_reason IS NOT NULL)),
    CHECK (status <> 'REJECTED' OR (buyer_decided_at IS NOT NULL AND buyer_reason IS NOT NULL))
  )`.execute(db);
  await sql`CREATE INDEX consumer_passports_org ON consumer_passports (organization_id, proposed_at DESC)`.execute(db);
  await sql`CREATE INDEX consumer_passports_buyer ON consumer_passports (buyer_user_id, proposed_at DESC)`.execute(db);

  // El contenido publicado es inmutable: una vez fijado no cambia ni su huella; tampoco se borra la fila.
  await sql`CREATE FUNCTION consumer_passports_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'consumer_passports: un pasaporte no se borra; se retira'; END IF;
      IF OLD.content IS NOT NULL AND (NEW.content IS DISTINCT FROM OLD.content OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
          OR NEW.published_at IS DISTINCT FROM OLD.published_at OR NEW.token IS DISTINCT FROM OLD.token) THEN
        RAISE EXCEPTION 'consumer_passports: el contenido publicado es inmutable';
      END IF;
      IF NEW.preview IS DISTINCT FROM OLD.preview OR NEW.preview_hash IS DISTINCT FROM OLD.preview_hash OR NEW.dd_snapshot_id IS DISTINCT FROM OLD.dd_snapshot_id
          OR NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.buyer_user_id IS DISTINCT FROM OLD.buyer_user_id THEN
        RAISE EXCEPTION 'consumer_passports: la propuesta no se reescribe; se retira y se propone otra';
      END IF;
      IF OLD.status IN ('REJECTED','WITHDRAWN') THEN RAISE EXCEPTION 'consumer_passports: un pasaporte cerrado no cambia'; END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`CREATE TRIGGER consumer_passports_inmutable BEFORE UPDATE OR DELETE ON consumer_passports
    FOR EACH ROW EXECUTE FUNCTION consumer_passports_inmutable()`.execute(db);

  // La instantánea y la concesión deben ser de la MISMA organización que el pasaporte.
  await sql`CREATE FUNCTION consumer_passports_correspondencia() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM dd_snapshots s WHERE s.id = NEW.dd_snapshot_id AND s.organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'consumer_passports: la instantanea no pertenece a la organizacion';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM access_grants g WHERE g.id = NEW.grant_id AND g.organization_id = NEW.organization_id
                     AND g.resource_type = 'DD_SNAPSHOT' AND g.resource_id = NEW.dd_snapshot_id AND g.grantee_user_id = NEW.buyer_user_id) THEN
        RAISE EXCEPTION 'consumer_passports: la concesion no corresponde a la instantanea ni al comprador';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`CREATE TRIGGER consumer_passports_correspondencia BEFORE INSERT ON consumer_passports
    FOR EACH ROW EXECUTE FUNCTION consumer_passports_correspondencia()`.execute(db);

  await sql`CREATE TABLE consumer_passport_views (
    passport_id uuid NOT NULL REFERENCES consumer_passports(id),
    day date NOT NULL,
    views integer NOT NULL CHECK (views > 0),
    PRIMARY KEY (passport_id, day)
  )`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`DROP TABLE consumer_passport_views`.execute(db);
  await sql`DROP TABLE consumer_passports`.execute(db);
  await sql`DROP FUNCTION consumer_passports_correspondencia()`.execute(db);
  await sql`DROP FUNCTION consumer_passports_inmutable()`.execute(db);
}
