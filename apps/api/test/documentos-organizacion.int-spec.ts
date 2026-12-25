import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// DOCUMENTOS DE LA ORGANIZACIÓN EXPORTADORA, SEPARACIÓN DE FUNCIONES Y LISTA DE VERIFICACIÓN (decisión 2026-12-14), contra PostgreSQL, S3 y ClamAV reales.
// Datos SINTÉTICOS. Se demuestra: titular «organización» (solo la propia, solo quien administra la organización aporta, ven EUDR/exportación/auditoría/administración);
// quien aporta una versión no la revisa en NINGÚN titular; el operador de recepción aporta solo soportes de entrega; la lista de verificación es informativa y no
// abre accesos. NO se demuestra que estos documentos sean exigibles, completos ni auténticos.
describeDb('documentos de la organización, separación de funciones y lista de verificación de exportación', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = ''; let orgB = ''; let producer = '';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  const SUPER = 'do-super@test.local'; const ADMIN = 'do-admin@test.local'; const ADMIN_B = 'do-admin-b@test.local';
  const EUDR = 'do-eudr@test.local'; const EXP = 'do-export@test.local'; const AUD = 'do-auditor@test.local'; const REC = 'do-recepcion@test.local'; const TRAZ = 'do-traza@test.local';
  const pdf = (marca: string) => Buffer.from(`%PDF-1.4\n% documento SINTÉTICO ${marca} ${randomUUID()}\n%%EOF\n`);

  async function join(o: string, admin: string, email: string, role: string) {
    const inv = await http().post(`${base(o)}/invitations`).set(as(admin)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: email.split('@')[0], password: PASSWORD }).expect(200);
    await h.login(email);
  }
  const subir = (actor: string, tipo: string, titulo: string, ownerType: string, ownerId: string, extra: Record<string, string> = {}, org = orgA) => {
    let r = http().post(`${base(org)}/documents`).set(as(actor)).field('operation_id', randomUUID()).field('document_type', tipo).field('owner_type', ownerType).field('owner_id', ownerId).field('title', titulo);
    for (const [k, v] of Object.entries(extra)) r = r.field(k, v);
    return r.attach('file', pdf(titulo), { filename: `${titulo.replace(/\W+/g, '_')}.pdf`, contentType: 'application/pdf' });
  };
  const revisar = (actor: string, doc: { id: string; versionId: string }, decision = 'ACCEPTED') =>
    http().post(`${base(orgA)}/documents/${doc.id}/versions/${doc.versionId}/reviews`).set(as(actor)).send({ decision, reason: 'Revisión sintética' });
  const lista = (actor: string) => http().get(`${base(orgA)}/export-documents-checklist`).set(as(actor));
  const item = (body: { items: Array<{ key: string; status: string; detail: Record<string, unknown> }> }, key: string) => body.items.find((i) => i.key === key)!;

  let ruc: { id: string; versionId: string };

  beforeAll(async () => {
    h = await setupHarness();
    await h.app.listen(0);
    await h.user(SUPER, 'SUPER_ADMIN'); await h.user(ADMIN); await h.user(ADMIN_B);
    const mk = async (n: string, admin: string) => (await http().post('/api/v1/organizations').set(as(SUPER)).send({ name: n, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Exportadora Org-Docs SINTÉTICA A', ADMIN); orgB = await mk('Otra Org-Docs SINTÉTICA B', ADMIN_B);
    await join(orgA, ADMIN, EUDR, 'EUDR_MANAGER'); await join(orgA, ADMIN, EXP, 'EXPORT_MANAGER'); await join(orgA, ADMIN, AUD, 'AUDITOR');
    await join(orgA, ADMIN, REC, 'RECEPTION_OPERATOR'); await join(orgA, ADMIN, TRAZ, 'TRACEABILITY_MANAGER');
    producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'DO-P', legal_name: 'Finca DO' }).expect(201)).body.id;
  }, 180_000);
  afterAll(async () => { await h?.close(); });

  it('solo quien administra la organización aporta sus documentos; el titular es la propia organización', async () => {
    const r = await subir(ADMIN, 'ORG_RUC', 'RUC sintético', 'organization', orgA).expect(201);
    expect(r.body.document).toMatchObject({ owner_type: 'organization', owner_id: orgA, document_type: 'ORG_RUC', classification: 'OPERATIONAL' });
    ruc = { id: r.body.document.id, versionId: r.body.document.versions[0].id };
    // Responsable EUDR y exportación NO aportan documentos de la organización (no administran la organización).
    await subir(EUDR, 'ORG_SURO_REGISTRY', 'No debe', 'organization', orgA).expect(403);
    await subir(EXP, 'ORG_SURO_REGISTRY', 'No debe', 'organization', orgA).expect(403);
    await subir(REC, 'ORG_SURO_REGISTRY', 'No debe', 'organization', orgA).expect(403);
    // Titular ajeno (otra organización) → 404; tipo de origen sobre la organización → 422.
    await subir(ADMIN, 'ORG_SURO_REGISTRY', 'Ajena', 'organization', orgB).expect(404);
    expect((await subir(ADMIN, 'LAND_TENURE', 'Tipo equivocado', 'organization', orgA).expect(422)).body.error.code).toBe('OWNER_TYPE_NOT_ALLOWED');
    // Un tipo de la organización no admite productor.
    expect((await subir(ADMIN, 'ORG_RUC', 'Tipo equivocado', 'producer', producer).expect(422)).body.error.code).toBe('OWNER_TYPE_NOT_ALLOWED');
  });

  it('ven los documentos de la organización: administración, EUDR, exportación y auditoría; no recepción ni trazabilidad; otra organización no existe', async () => {
    for (const quien of [ADMIN, EUDR, EXP, AUD]) {
      const ver = (await http().get(`${base(orgA)}/documents?owner_type=organization`).set(as(quien)).expect(200)).body as Array<{ id: string }>;
      expect(ver.map((x) => x.id)).toContain(ruc.id);
      await http().get(`${base(orgA)}/documents/${ruc.id}`).set(as(quien)).expect(200);
    }
    for (const quien of [REC, TRAZ]) {
      const ver = quien === TRAZ ? (await http().get(`${base(orgA)}/documents?owner_type=organization`).set(as(quien)).expect(200)).body as Array<{ id: string }> : [];
      expect(ver.map((x) => x.id)).not.toContain(ruc.id);
      await http().get(`${base(orgA)}/documents/${ruc.id}`).set(as(quien)).expect(403);
    }
    await http().get(`${base(orgA)}/documents/${ruc.id}`).set(as(ADMIN_B)).expect(404);
  });

  it('separación de funciones en TODOS los titulares: quien aporta no revisa; otra persona autorizada sí', async () => {
    expect((await revisar(ADMIN, ruc).expect(403)).body.error.code).toBe('SELF_REVIEW_NOT_ALLOWED');
    const tenencia = (await subir(ADMIN, 'LAND_TENURE', 'Tenencia propia', 'producer', producer).expect(201)).body.document;
    expect((await revisar(ADMIN, { id: tenencia.id, versionId: tenencia.versions[0].id }).expect(403)).body.error.code).toBe('SELF_REVIEW_NOT_ALLOWED');
    expect((await revisar(EUDR, ruc).expect(201)).body.versions[0].review).toMatchObject({ decision: 'ACCEPTED', reviewer_is_uploader: false });
    expect((await revisar(EUDR, { id: tenencia.id, versionId: tenencia.versions[0].id }).expect(201)).body.versions[0].review.decision).toBe('ACCEPTED');
    // Quien no tiene document:review tampoco (control).
    await revisar(EXP, ruc).expect(403);
  });

  it('el operador de recepción aporta SOLO soportes de entrega al productor; nada más', async () => {
    const ok = await subir(REC, 'DELIVERY_SUPPORT', 'Guía de remisión sintética', 'producer', producer).expect(201);
    expect(ok.body.document).toMatchObject({ owner_type: 'producer', document_type: 'DELIVERY_SUPPORT' });
    // Versión nueva de su propio soporte: permitida; de un documento de otro tipo: no.
    await http().post(`${base(orgA)}/documents/${ok.body.document.id}/versions`).set(as(REC)).field('operation_id', randomUUID())
      .attach('file', pdf('guía v2'), { filename: 'guia_v2.pdf', contentType: 'application/pdf' }).expect(201);
    expect((await subir(REC, 'LAND_TENURE', 'No debe', 'producer', producer).expect(403)).body.error.code).toBe('PERMISSION_DENIED');
    await subir(REC, 'ORG_RUC', 'No debe', 'organization', orgA).expect(403);
    await subir(REC, 'DELIVERY_SUPPORT', 'No debe', 'producer', randomUUID()).expect(404);
    // No revisa ni abre la lista de verificación.
    await revisar(REC, { id: ok.body.document.id, versionId: ok.body.document.versions[0].id }).expect(403);
    await lista(REC).expect(403);
    // Para poder subir desde la pantalla de la entrega, recibe el catálogo ACOTADO a ese tipo y los límites; con control de la administración.
    const cat = (await http().get(`${base(orgA)}/document-types`).set(as(REC)).expect(200)).body;
    expect(cat.types.map((x: { code: string }) => x.code)).toEqual(['DELIVERY_SUPPORT']);
    expect(cat.limits.max_bytes).toBeGreaterThan(0);
    expect((await http().get(`${base(orgA)}/document-types`).set(as(ADMIN)).expect(200)).body.types.length).toBeGreaterThan(5); // control: la administración ve el catálogo completo
  });

  it('la lista de verificación es informativa: estados por documento, cobertura y roles; vencidos y rechazados no cuentan como aceptados', async () => {
    const cuerpo = (await lista(ADMIN).expect(200)).body;
    expect(cuerpo.note).toMatch(/no bloquea/i);
    expect(item(cuerpo, 'ORG_RUC').status).toBe('ACCEPTED');
    expect(item(cuerpo, 'ORG_SURO_REGISTRY').status).toBe('MISSING');
    expect(item(cuerpo, 'ORG_RUC')).toMatchObject({ group: 'ORGANIZATION', responsible: { uploads: expect.stringContaining('Administrador') } });
    // Vencido: aceptado pero con vencimiento pasado → EXPIRED. Rechazado → REJECTED. Sin revisar → PENDING_REVIEW.
    const vencido = (await subir(ADMIN, 'ORG_TAX_COMPLIANCE', 'Tributario vencido', 'organization', orgA, { issued_at: '2020-01-01', expires_at: '2020-12-31' }).expect(201)).body.document;
    await revisar(EUDR, { id: vencido.id, versionId: vencido.versions[0].id }).expect(201);
    const rech = (await subir(ADMIN, 'ORG_IESS_COMPLIANCE', 'IESS rechazado', 'organization', orgA).expect(201)).body.document;
    await revisar(EUDR, { id: rech.id, versionId: rech.versions[0].id }, 'REJECTED').expect(201);
    await subir(ADMIN, 'ORG_AGROCALIDAD_REGISTRY', 'Agrocalidad sin revisar', 'organization', orgA).expect(201);
    const despues = (await lista(EUDR).expect(200)).body;
    expect(item(despues, 'ORG_TAX_COMPLIANCE').status).toBe('EXPIRED');
    expect(item(despues, 'ORG_IESS_COMPLIANCE').status).toBe('REJECTED');
    expect(item(despues, 'ORG_AGROCALIDAD_REGISTRY').status).toBe('PENDING_REVIEW');
    // Cobertura de tenencia: no hay parcelas activas → sin cobertura (no se afirma nada).
    expect(item(despues, 'LAND_TENURE')).toMatchObject({ status: 'MISSING', detail: { covered: 0, total: 0 } });
    // Lo ven EUDR, exportación y auditoría; trazabilidad (sin dd:read ni shipment:read) no.
    await lista(EXP).expect(200); await lista(AUD).expect(200); await lista(TRAZ).expect(403);
    await http().get(`${base(orgA)}/export-documents-checklist`).set(as(ADMIN_B)).expect(404);
  });

  it('la base de datos impide un documento de «organización» con titular distinto de la propia organización', async () => {
    await expect(sql`INSERT INTO documents (id, organization_id, document_type, owner_type, owner_id, title, created_by)
      SELECT ${randomUUID()}, ${orgA}, 'ORG_RUC', 'organization', ${orgB}, 'ajena', id FROM users WHERE email = ${ADMIN}`.execute(h.db)).rejects.toThrow(/propia organización/);
  });
});
