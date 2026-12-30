import { sql, type Kysely } from 'kysely';

// Documentos de exportación del embarque (propuesta docs/contexto/PROPUESTA_DOCUMENTOS_DE_EXPORTACION_2026-12-10.md, D-1 a D-5 aprobadas por el propietario).
//
// - Nuevo titular `shipment` para `documents` y `document_links`, con comprobación de mismo tenant. Aditivo: no reescribe la 0018 ni los datos existentes.
// - Nueve tipos de sistema, ORIENTATIVOS (no son requisitos uniformes: qué documentos exige cada operación lo define la regla aplicable y el exportador, no Terra Link).
//   Solo admiten titular `shipment`; ninguno es de datos personales. La factura comercial contiene precios y se comparte con un término propio.
// - Dos términos de concesión, explícitos, apagados por omisión y NO editables (se revoca y se concede otra): `include_export_documents` (solo SHIPMENT, con lectura) e
//   `include_commercial_documents` (la factura; exige el anterior). Las concesiones existentes conservan exactamente su alcance.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_owner_type_check`.execute(db);
  await sql`ALTER TABLE documents ADD CONSTRAINT documents_owner_type_check CHECK (owner_type IN ('producer','plot','delivery','shipment'))`.execute(db);
  await sql`ALTER TABLE document_links DROP CONSTRAINT IF EXISTS document_links_entity_type_check`.execute(db);
  await sql`ALTER TABLE document_links ADD CONSTRAINT document_links_entity_type_check CHECK (entity_type IN ('producer','plot','delivery','shipment'))`.execute(db);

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
    INSERT INTO document_types (code, label, allowed_owner_types, classification, source) VALUES
      ('COMMERCIAL_INVOICE', 'Factura comercial', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); orientativo, B05 «documentación de exportación»; contiene precios (término de concesión propio)'),
      ('PACKING_LIST', 'Lista de empaque', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); orientativo, B05'),
      ('TRANSPORT_DOCUMENT', 'Documento de transporte', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); orientativo, B05'),
      ('EXPORT_CUSTOMS_DECLARATION', 'Declaración aduanera de exportación', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); orientativo, B05'),
      ('PHYTOSANITARY_CERTIFICATE', 'Certificado fitosanitario', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); emitido por la autoridad, aquí solo se adjunta'),
      ('CERTIFICATE_OF_ORIGIN', 'Certificado de origen', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); orientativo, B05'),
      ('SHIPMENT_QUALITY_CERTIFICATE', 'Certificado de calidad del embarque', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); no sustituye la decisión de calidad del lote'),
      ('VOLUNTARY_CERTIFICATION', 'Certificación voluntaria', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); docs/13: aporta soporte cuando aplica y no sustituye la diligencia'),
      ('OTHER_EXPORT_SUPPORT', 'Otro soporte de exportación', ARRAY['shipment'], 'OPERATIONAL', 'Propuesta 2026-12-10 (D-1); válvula con título obligatorio')
    ON CONFLICT (code) DO NOTHING`.execute(db); // idempotente: el down no retira tipos de catálogo, así que revertir y reaplicar no debe duplicarlos

  await sql`ALTER TABLE access_grants ADD COLUMN include_export_documents boolean NOT NULL DEFAULT false`.execute(db);
  await sql`ALTER TABLE access_grants ADD COLUMN include_commercial_documents boolean NOT NULL DEFAULT false`.execute(db);
  await sql`
    ALTER TABLE access_grants ADD CONSTRAINT access_grants_docs_exportacion_solo_embarque
    CHECK (NOT include_export_documents OR (resource_type = 'SHIPMENT' AND can_read))`.execute(db);
  await sql`
    ALTER TABLE access_grants ADD CONSTRAINT access_grants_docs_comerciales_requieren_exportacion
    CHECK (NOT include_commercial_documents OR include_export_documents)`.execute(db);
  await sql`
    CREATE OR REPLACE FUNCTION access_grant_terminos_inmutables() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
         OR NEW.grantee_user_id IS DISTINCT FROM OLD.grantee_user_id
         OR NEW.resource_type IS DISTINCT FROM OLD.resource_type
         OR NEW.resource_id IS DISTINCT FROM OLD.resource_id
         OR NEW.can_read IS DISTINCT FROM OLD.can_read
         OR NEW.can_download IS DISTINCT FROM OLD.can_download
         OR NEW.include_documents IS DISTINCT FROM OLD.include_documents
         OR NEW.include_geometries IS DISTINCT FROM OLD.include_geometries
         OR NEW.include_export_documents IS DISTINCT FROM OLD.include_export_documents
         OR NEW.include_commercial_documents IS DISTINCT FROM OLD.include_commercial_documents
         OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
         OR NEW.granted_by IS DISTINCT FROM OLD.granted_by THEN
        RAISE EXCEPTION 'P0-003: los terminos de una concesion no se editan; revoca y concede otra';
      END IF;
      IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL THEN
        RAISE EXCEPTION 'P0-003: una concesion revocada no se reactiva';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const usados = await sql<{ n: string }>`SELECT count(*) AS n FROM documents WHERE owner_type = 'shipment'`.execute(db);
  if (Number(usados.rows[0].n) > 0) throw new Error('0081 no es reversible: hay documentos de embarque (los documentos no se borran).');
  await sql`
    CREATE OR REPLACE FUNCTION access_grant_terminos_inmutables() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
         OR NEW.grantee_user_id IS DISTINCT FROM OLD.grantee_user_id
         OR NEW.resource_type IS DISTINCT FROM OLD.resource_type
         OR NEW.resource_id IS DISTINCT FROM OLD.resource_id
         OR NEW.can_read IS DISTINCT FROM OLD.can_read
         OR NEW.can_download IS DISTINCT FROM OLD.can_download
         OR NEW.include_documents IS DISTINCT FROM OLD.include_documents
         OR NEW.include_geometries IS DISTINCT FROM OLD.include_geometries
         OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
         OR NEW.granted_by IS DISTINCT FROM OLD.granted_by THEN
        RAISE EXCEPTION 'P0-003: los terminos de una concesion no se editan; revoca y concede otra';
      END IF;
      IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL THEN
        RAISE EXCEPTION 'P0-003: una concesion revocada no se reactiva';
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`ALTER TABLE access_grants DROP CONSTRAINT access_grants_docs_comerciales_requieren_exportacion`.execute(db);
  await sql`ALTER TABLE access_grants DROP CONSTRAINT access_grants_docs_exportacion_solo_embarque`.execute(db);
  await sql`ALTER TABLE access_grants DROP COLUMN include_commercial_documents`.execute(db);
  await sql`ALTER TABLE access_grants DROP COLUMN include_export_documents`.execute(db);
  // Los tipos de catálogo no se retiran (el catálogo es de solo lectura y los tipos ya pudieron usarse): quedan sin uso.
  await sql`ALTER TABLE document_links DROP CONSTRAINT document_links_entity_type_check`.execute(db);
  await sql`ALTER TABLE document_links ADD CONSTRAINT document_links_entity_type_check CHECK (entity_type IN ('producer','plot','delivery'))`.execute(db);
  await sql`ALTER TABLE documents DROP CONSTRAINT documents_owner_type_check`.execute(db);
  await sql`ALTER TABLE documents ADD CONSTRAINT documents_owner_type_check CHECK (owner_type IN ('producer','plot','delivery'))`.execute(db);
}
