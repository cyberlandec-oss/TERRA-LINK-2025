import { sql, type Kysely } from 'kysely';

// Hallazgo 2026-12-30 (video de la demostración guiada) — Tipos documentales para la IDENTIFICACIÓN del productor.
//
// POR QUÉ HACE FALTA (comprobado antes de añadir nada)
// Para registrar a una productora, la organización pide su documento de identidad, su registro tributario y, a menudo,
// una declaración juramentada. El catálogo no tenía ningún tipo para ellos: solo ORG_RUC (de la organización, no del
// productor) y FIELD_EVIDENCE (acta o croquis del RECORRIDO DE CAMPO). Subirlos como «evidencia del recorrido» los
// etiquetaba mal y además los ocultaba de la ficha del productor. Se añaden SOLO estos tres; ninguna relación nueva.
//
// QUÉ NO HACEN
//   · No son obligatorios: ningún requisito, compuerta, READY, despacho ni riesgo los consulta. Un tipo solo CLASIFICA.
//   · No acreditan autenticidad: siguen el ciclo recibido → análisis → revisión humana por versión, aparte.
//   · Registro tributario: en Ecuador el RISE se sustituyó por el régimen RIMPE (2022); el tipo nombra RUC y RIMPE.
//
// PRIVACIDAD: los tres son PERSONAL_DATA. El contenido solo lo ve quien tiene `producer:read_identity`; el resto ve
// los metadatos (el mismo tratamiento que LAND_TENURE).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO document_types (code, label, allowed_owner_types, classification, source) VALUES
      ('PRODUCER_IDENTITY', 'Documento de identidad del productor (cédula o pasaporte)', ARRAY['producer'], 'PERSONAL_DATA',
        'Hallazgo 2026-12-30: identificación de la persona productora; la emite el Registro Civil'),
      ('PRODUCER_TAX_REGISTRY', 'Registro tributario del productor (RUC, régimen RIMPE)', ARRAY['producer'], 'PERSONAL_DATA',
        'Hallazgo 2026-12-30: registro en el SRI, si la persona lo tiene; no todo productor está obligado'),
      ('PRODUCER_SWORN_STATEMENT', 'Declaración juramentada del productor', ARRAY['producer'], 'PERSONAL_DATA',
        'Hallazgo 2026-12-30: declaración firmada (origen, uso de la tierra, ausencia de deforestación u otra); no sustituye a un documento oficial')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  const usados = await sql<{ n: string }>`SELECT count(*) AS n FROM documents WHERE document_type IN ('PRODUCER_IDENTITY','PRODUCER_TAX_REGISTRY','PRODUCER_SWORN_STATEMENT')`.execute(db);
  if (Number(usados.rows[0].n) > 0) throw new Error('0102 no es reversible: hay documentos de estos tipos.');
  await sql`ALTER TABLE document_types DISABLE TRIGGER document_types_no_mutation`.execute(db);
  await sql`DELETE FROM document_types WHERE code IN ('PRODUCER_IDENTITY','PRODUCER_TAX_REGISTRY','PRODUCER_SWORN_STATEMENT')`.execute(db);
  await sql`ALTER TABLE document_types ENABLE TRIGGER document_types_no_mutation`.execute(db);
}
