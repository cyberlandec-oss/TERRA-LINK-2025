import { Kysely, sql } from 'kysely';

// A-03 D3 (c) — reconocimiento del ORIGEN AUTORIZADO en la receptora (2026-12-18). Propuesta: docs/decisiones/A03-PROPUESTA-D4-SALIDA-Y-ORIGEN-RECEPTORA.md §4.
// Principio: transferir antecedentes trazables, NO conclusiones. El lote de la receptora puede pasar a origen COMPLETO solo si:
//   1) la emisora CONSINTIÓ expresamente (custody_origin_consents, GRANT vigente) sobre la huella de la proyección de origen de ESE traspaso;
//   2) la receptora la RECONOCIÓ citando esa misma huella (custody_origin_recognitions, RECOGNIZE vigente);
//   3) el origen del lote de la emisora, en la proyección, era COMPLETO (lo desconocido sigue desconocido).
// Revocar el consentimiento o retirar el reconocimiento devuelve el lote a INCOMPLETO; no se borra nada (ambas tablas son append-only).
// No se hereda expediente, severidad, conclusión, calidad liberada ni aprobación de la emisora (D2 sigue pendiente de revisión competente).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE custody_origin_consents (
      id uuid PRIMARY KEY,
      transfer_id uuid NOT NULL REFERENCES custody_transfers(id),
      sender_org_id uuid NOT NULL REFERENCES organizations(id),
      receiver_org_id uuid NOT NULL REFERENCES organizations(id),
      projection_hash text NOT NULL CHECK (projection_hash ~ '^[0-9a-f]{64}$'),
      decision text NOT NULL CHECK (decision IN ('GRANT','REVOKE')),
      reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
      decided_by uuid NOT NULL REFERENCES users(id),
      decided_at timestamptz NOT NULL DEFAULT now(),
      operation_id uuid NOT NULL,
      CONSTRAINT custody_origin_consents_operation_uq UNIQUE (sender_org_id, operation_id)
    )`.execute(db);
  await sql`CREATE INDEX custody_origin_consents_transfer_idx ON custody_origin_consents (transfer_id, decided_at DESC, id DESC)`.execute(db);
  await sql`
    CREATE TABLE custody_origin_recognitions (
      id uuid PRIMARY KEY,
      transfer_id uuid NOT NULL REFERENCES custody_transfers(id),
      receiver_org_id uuid NOT NULL REFERENCES organizations(id),
      receiver_lot_id uuid NOT NULL REFERENCES lots(id),
      projection_hash text NOT NULL CHECK (projection_hash ~ '^[0-9a-f]{64}$'),
      decision text NOT NULL CHECK (decision IN ('RECOGNIZE','WITHDRAW')),
      reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
      decided_by uuid NOT NULL REFERENCES users(id),
      decided_at timestamptz NOT NULL DEFAULT now(),
      operation_id uuid NOT NULL,
      CONSTRAINT custody_origin_recognitions_operation_uq UNIQUE (receiver_org_id, operation_id)
    )`.execute(db);
  await sql`CREATE INDEX custody_origin_recognitions_transfer_idx ON custody_origin_recognitions (transfer_id, decided_at DESC, id DESC)`.execute(db);
  for (const t of ['custody_origin_consents', 'custody_origin_recognitions']) {
    await sql.raw(`CREATE FUNCTION ${t}_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${t} es append-only: el consentimiento y el reconocimiento no se borran ni se reescriben'; END $$`).execute(db);
    await sql.raw(`CREATE TRIGGER ${t}_no_mutation BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION ${t}_append_only()`).execute(db);
  }

  // El lote de custodia ya no está FORZADO a INCOMPLETO por CHECK: la guarda pasa a un disparador que exige consentimiento + reconocimiento vigentes y origen completo en la emisora.
  await sql`ALTER TABLE lots DROP CONSTRAINT lots_source_shape`.execute(db);
  await sql`ALTER TABLE lots ADD CONSTRAINT lots_source_shape CHECK ((source = 'RECEPTIONS' AND process_run_id IS NULL AND output_quantity IS NULL)
    OR (source = 'PROCESS_OUTPUT' AND process_run_id IS NOT NULL AND output_quantity IS NOT NULL AND status = 'CLOSED_FOR_INPUT')
    OR (source = 'CUSTODY_TRANSFER' AND process_run_id IS NULL AND output_quantity IS NULL AND status = 'CLOSED_FOR_INPUT'))`.execute(db);
  // lots es inmutable salvo estado y versión (0023): se permite además origin_status SOLO en lotes de custodia, y únicamente a través de lots_custody_origin_guard().
  await sql`
    CREATE OR REPLACE FUNCTION lots_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'lots: no se borra un lote'; END IF;
      IF OLD.source = 'CUSTODY_TRANSFER' THEN
        IF (to_jsonb(NEW) - 'row_version' - 'status' - 'origin_status') IS DISTINCT FROM (to_jsonb(OLD) - 'row_version' - 'status' - 'origin_status') THEN RAISE EXCEPTION 'lots: solo cambian estado, versión y, en custodia, el origen reconocido'; END IF;
      ELSIF (to_jsonb(NEW) - 'row_version' - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'row_version' - 'status') THEN RAISE EXCEPTION 'lots: solo cambian estado y versión'; END IF;
      IF OLD.status = 'CLOSED_FOR_INPUT' AND NEW.status = 'OPEN' THEN RAISE EXCEPTION 'lots: un lote cerrado a entradas no se reabre'; END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`
    CREATE FUNCTION lots_custody_origin_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE tr custody_transfers%ROWTYPE; c record; r record; proj_status text;
    BEGIN
      IF NEW.source = 'CUSTODY_TRANSFER' AND NEW.origin_status = 'COMPLETE' THEN
        SELECT * INTO tr FROM custody_transfers WHERE receiver_lot_id = NEW.id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Un lote de custodia solo puede declarar origen COMPLETO con un traspaso y un reconocimiento vigentes'; END IF;
        SELECT decision, projection_hash INTO c FROM custody_origin_consents WHERE transfer_id = tr.id ORDER BY decided_at DESC, id DESC LIMIT 1;
        SELECT decision, projection_hash INTO r FROM custody_origin_recognitions WHERE transfer_id = tr.id ORDER BY decided_at DESC, id DESC LIMIT 1;
        proj_status := tr.origin_projection->>'origin_status';
        IF c.decision IS DISTINCT FROM 'GRANT' OR r.decision IS DISTINCT FROM 'RECOGNIZE' OR c.projection_hash <> tr.origin_projection_hash OR r.projection_hash <> tr.origin_projection_hash OR proj_status IS DISTINCT FROM 'COMPLETE' THEN
          RAISE EXCEPTION 'Origen COMPLETO en un lote de custodia exige consentimiento y reconocimiento vigentes sobre la huella del traspaso y origen completo en la emisora';
        END IF;
      END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`CREATE TRIGGER lots_custody_origin_guard_trg BEFORE INSERT OR UPDATE OF origin_status ON lots FOR EACH ROW EXECUTE FUNCTION lots_custody_origin_guard()`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS lots_custody_origin_guard_trg ON lots`.execute(db);
  await sql`
    CREATE OR REPLACE FUNCTION lots_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'lots: no se borra un lote'; END IF;
      IF (to_jsonb(NEW) - 'row_version' - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'row_version' - 'status') THEN RAISE EXCEPTION 'lots: solo cambian estado y versión'; END IF;
      IF OLD.status = 'CLOSED_FOR_INPUT' AND NEW.status = 'OPEN' THEN RAISE EXCEPTION 'lots: un lote cerrado a entradas no se reabre'; END IF;
      RETURN NEW;
    END $$`.execute(db);
  await sql`DROP FUNCTION IF EXISTS lots_custody_origin_guard()`.execute(db);
  await sql`UPDATE lots SET origin_status = 'INCOMPLETE' WHERE source = 'CUSTODY_TRANSFER'`.execute(db);
  await sql`ALTER TABLE lots DROP CONSTRAINT lots_source_shape`.execute(db);
  await sql`ALTER TABLE lots ADD CONSTRAINT lots_source_shape CHECK ((source = 'RECEPTIONS' AND process_run_id IS NULL AND output_quantity IS NULL)
    OR (source = 'PROCESS_OUTPUT' AND process_run_id IS NOT NULL AND output_quantity IS NOT NULL AND status = 'CLOSED_FOR_INPUT')
    OR (source = 'CUSTODY_TRANSFER' AND process_run_id IS NULL AND output_quantity IS NULL AND status = 'CLOSED_FOR_INPUT' AND origin_status = 'INCOMPLETE'))`.execute(db);
  await sql`DROP TABLE custody_origin_recognitions`.execute(db);
  await sql`DROP TABLE custody_origin_consents`.execute(db);
  await sql`DROP FUNCTION custody_origin_recognitions_append_only()`.execute(db);
  await sql`DROP FUNCTION custody_origin_consents_append_only()`.execute(db);
}
