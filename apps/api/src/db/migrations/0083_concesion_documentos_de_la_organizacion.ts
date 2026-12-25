import { Kysely, sql } from 'kysely';

// Decisión 2026-12-14: la concesión de un EMBARQUE puede incluir, además, los documentos de la propia organización exportadora
// (RUC, SURO, Agrocalidad, IESS, cumplimiento tributario) que una persona distinta de quien los aportó ya aceptó.
// Término propio, explícito, apagado por omisión y no editable (se revoca y se concede otra); exige `include_export_documents`
// (que ya exige SHIPMENT y lectura). Aditiva: las concesiones existentes conservan exactamente su alcance.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE access_grants ADD COLUMN include_organization_documents boolean NOT NULL DEFAULT false`.execute(db);
  await sql`
    ALTER TABLE access_grants ADD CONSTRAINT access_grants_docs_organizacion_requieren_exportacion
    CHECK (NOT include_organization_documents OR include_export_documents)`.execute(db);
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
         OR NEW.include_organization_documents IS DISTINCT FROM OLD.include_organization_documents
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
  await sql`ALTER TABLE access_grants DROP CONSTRAINT access_grants_docs_organizacion_requieren_exportacion`.execute(db);
  await sql`ALTER TABLE access_grants DROP COLUMN include_organization_documents`.execute(db);
}
