import { sql, type Kysely } from 'kysely';

// Documentos de la organización exportadora y tipos de origen para la lista de verificación de exportación
// (docs/contexto/ANALISIS_DOCUMENTOS_EXPORTACION_EUDR_ECUADOR_2026-12-14.md, adoptado por el propietario el 2026-12-14).
//
// - Nuevo titular `organization` para `documents` y `document_links`: el titular es la propia organización (owner_id = organization_id).
//   Aditivo: no reescribe la 0018 ni la 0081 ni los datos existentes.
// - Siete tipos de sistema, ORIENTATIVOS (no son requisitos uniformes; el artículo de origen es una fuente secundaria):
//   cinco de la organización (RUC, SURO, registro de operador en Agrocalidad, IESS, impuestos) y dos de origen (BPA/orgánico, permiso ambiental).
//   Liquidación de compra y guía de remisión YA existen: son `support_kind` de los soportes de entrega (tipo DELIVERY_SUPPORT); no se duplican.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_owner_type_check`.execute(db);
  await sql`ALTER TABLE documents ADD CONSTRAINT documents_owner_type_check CHECK (owner_type IN ('producer','plot','delivery','shipment','organization'))`.execute(db);
  await sql`ALTER TABLE document_links DROP CONSTRAINT IF EXISTS document_links_entity_type_check`.execute(db);
  await sql`ALTER TABLE document_links ADD CONSTRAINT document_links_entity_type_check CHECK (entity_type IN ('producer','plot','delivery','shipment','organization'))`.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION documents_owner_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.owner_type = 'producer' AND NOT EXISTS (SELECT 1 FROM producers WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: el productor titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'plot' AND NOT EXISTS (SELECT 1 FROM plots WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: la parcela titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'shipment' AND NOT EXISTS (SELECT 1 FROM shipments WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: el embarque titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'organization' AND NEW.owner_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'documents: el titular de un documento de la organización es la propia organización';
      ELSIF NEW.owner_type = 'delivery' THEN
        RAISE EXCEPTION 'documents: las entregas aún no existen (P0-012)';
      END IF;
      IF TG_OP = 'UPDATE' AND (NEW.owner_type IS DISTINCT FROM OLD.owner_type OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
         OR NEW.document_type IS DISTINCT FROM OLD.document_type OR NEW.organization_id IS DISTINCT FROM OLD.organization_id) THEN
        RAISE EXCEPTION 'documents: tipo y titular son inmutables';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`
    CREATE OR REPLACE FUNCTION document_links_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type = 'producer' AND NOT EXISTS (SELECT 1 FROM producers WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: productor ajeno';
      ELSIF NEW.entity_type = 'plot' AND NOT EXISTS (SELECT 1 FROM plots WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: parcela ajena';
      ELSIF NEW.entity_type = 'shipment' AND NOT EXISTS (SELECT 1 FROM shipments WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: embarque ajeno';
      ELSIF NEW.entity_type = 'organization' AND NEW.entity_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'document_links: organización ajena';
      ELSIF NEW.entity_type = 'delivery' THEN
        RAISE EXCEPTION 'document_links: las entregas aún no existen (P0-012)';
      END IF;
      RETURN NEW;
    END $$`.execute(db);

  await sql`
    INSERT INTO document_types (code, label, allowed_owner_types, classification, source) VALUES
      ('ORG_RUC', 'RUC de la organización', ARRAY['organization'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo (artículo aportado, fuente secundaria): RUC activo del exportador'),
      ('ORG_SURO_REGISTRY', 'Registro SURO (MAG)', ARRAY['organization'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo: inscripción en el sistema de registro de operadores del MAG; nombre a confirmar con la fuente oficial'),
      ('ORG_AGROCALIDAD_REGISTRY', 'Registro de operador en Agrocalidad', ARRAY['organization'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo: habilitación sanitaria y fitosanitaria vigente'),
      ('ORG_IESS_COMPLIANCE', 'Cumplimiento de obligaciones patronales (IESS)', ARRAY['organization'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo: apoyo laboral; no prueba por sí solo la ausencia de trabajo forzoso o infantil'),
      ('ORG_TAX_COMPLIANCE', 'Cumplimiento tributario', ARRAY['organization'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo: comprobantes de obligaciones tributarias'),
      ('GOOD_PRACTICES_CERT', 'Certificado BPA u orgánico', ARRAY['producer','plot'], 'OPERATIONAL', 'Análisis 2026-12-14; voluntario; respaldo de gestión ambiental, no sustituye la diligencia'),
      ('ENVIRONMENTAL_PERMIT', 'Permiso o registro ambiental (MAATE)', ARRAY['plot','producer'], 'OPERATIONAL', 'Análisis 2026-12-14; orientativo; no prueba por sí solo que la finca no invade áreas protegidas')
    ON CONFLICT (code) DO NOTHING`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const usados = await sql<{ n: string }>`SELECT count(*) AS n FROM documents WHERE owner_type = 'organization'`.execute(db);
  if (Number(usados.rows[0].n) > 0) throw new Error('0082 no es reversible: hay documentos de la organización (los documentos no se borran).');
  await sql`
    CREATE OR REPLACE FUNCTION document_links_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type = 'producer' AND NOT EXISTS (SELECT 1 FROM producers WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: productor ajeno';
      ELSIF NEW.entity_type = 'plot' AND NOT EXISTS (SELECT 1 FROM plots WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: parcela ajena';
      ELSIF NEW.entity_type = 'shipment' AND NOT EXISTS (SELECT 1 FROM shipments WHERE id = NEW.entity_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'document_links: embarque ajeno';
      ELSIF NEW.entity_type = 'delivery' THEN
        RAISE EXCEPTION 'document_links: las entregas aún no existen (P0-012)';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`
    CREATE OR REPLACE FUNCTION documents_owner_same_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.owner_type = 'producer' AND NOT EXISTS (SELECT 1 FROM producers WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: el productor titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'plot' AND NOT EXISTS (SELECT 1 FROM plots WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: la parcela titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'shipment' AND NOT EXISTS (SELECT 1 FROM shipments WHERE id = NEW.owner_id AND organization_id = NEW.organization_id) THEN
        RAISE EXCEPTION 'documents: el embarque titular no pertenece a la organización';
      ELSIF NEW.owner_type = 'delivery' THEN
        RAISE EXCEPTION 'documents: las entregas aún no existen (P0-012)';
      END IF;
      IF TG_OP = 'UPDATE' AND (NEW.owner_type IS DISTINCT FROM OLD.owner_type OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
         OR NEW.document_type IS DISTINCT FROM OLD.document_type OR NEW.organization_id IS DISTINCT FROM OLD.organization_id) THEN
        RAISE EXCEPTION 'documents: tipo y titular son inmutables';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  // Los tipos de catálogo no se retiran (catálogo de solo lectura): quedan sin uso.
  await sql`ALTER TABLE document_links DROP CONSTRAINT document_links_entity_type_check`.execute(db);
  await sql`ALTER TABLE document_links ADD CONSTRAINT document_links_entity_type_check CHECK (entity_type IN ('producer','plot','delivery','shipment'))`.execute(db);
  await sql`ALTER TABLE documents DROP CONSTRAINT documents_owner_type_check`.execute(db);
  await sql`ALTER TABLE documents ADD CONSTRAINT documents_owner_type_check CHECK (owner_type IN ('producer','plot','delivery','shipment'))`.execute(db);
}
