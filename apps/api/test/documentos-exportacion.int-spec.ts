import { randomUUID, createHash } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// DOCUMENTOS DE EXPORTACIÓN DEL EMBARQUE (propuesta 2026-12-10, D-1 a D-5), contra PostgreSQL, S3 y ClamAV reales. Datos SINTÉTICOS.
// Se demuestra: el exportador aporta SOLO documentos de exportación a SUS embarques (no a productores ni parcelas); quien aporta no revisa lo suyo (otra persona sí);
// una versión nueva no hereda la revisión; el resumen del preflight es informativo y no bloquea; el operador externo ve solo lo concedido (términos explícitos, apagados
// por omisión, no editables), sin factura salvo su término propio, sin rechazados; revocar, vencer, otra cuenta y otro tenant no ven nada.
// NO se demuestra que estos documentos sean exigibles, completos ni auténticos, ni que sustituyan un READY o una DDS.
describeDb('documentos de exportación del embarque: aportar, revisar y compartir con el destinatario', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = ''; let orgB = '';
  let buyerId = ''; let centro = ''; let shipment = ''; let producer = '';
  let compradorId = '';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  const SUPER = 'dx-super@test.local'; const ADMIN = 'dx-admin@test.local'; const ADMIN_B = 'dx-admin-b@test.local';
  const EXP = 'dx-export@test.local'; const EUDR = 'dx-eudr@test.local'; const COMPRADOR = 'dx-comprador@test.local'; const OTRO = 'dx-otro@test.local';
  const futuro = (dias = 7) => new Date(Date.now() + dias * 86400000).toISOString();
  const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
  const pdf = (marca: string) => Buffer.from(`%PDF-1.4\n% documento de exportación SINTÉTICO ${marca} ${randomUUID()}\n%%EOF\n`);

  async function join(o: string, admin: string, email: string, role: string) {
    const inv = await http().post(`${base(o)}/invitations`).set(as(admin)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: email.split('@')[0], password: PASSWORD }).expect(200);
    await h.login(email);
  }
  const subir = (actor: string, tipo: string, titulo: string, bytes: Buffer, owner = shipment, ownerType = 'shipment', org = orgA) =>
    http().post(`${base(org)}/documents`).set(as(actor)).field('operation_id', randomUUID()).field('document_type', tipo).field('owner_type', ownerType).field('owner_id', owner)
      .field('title', titulo).attach('file', bytes, { filename: `${titulo.replace(/\W+/g, '_')}.pdf`, contentType: 'application/pdf' });
  const aportar = async (actor: string, tipo: string, titulo: string, bytes = pdf(titulo)) => {
    const d = (await subir(actor, tipo, titulo, bytes).expect(201)).body.document;
    return { id: d.id as string, versionId: d.versions[0].id as string, sha: sha(bytes), bytes, title: titulo };
  };
  const revisar = (actor: string, doc: { id: string; versionId: string }, decision = 'ACCEPTED') =>
    http().post(`${base(orgA)}/documents/${doc.id}/versions/${doc.versionId}/reviews`).set(as(actor)).send({ decision, reason: 'Revisión sintética de documento de exportación' });
  const conceder = (cuerpo: Record<string, unknown>) => http().post(`${base(orgA)}/access-grants`).set(as(ADMIN)).send({ operation_id: randomUUID(), grantee_user_id: compradorId, resource_type: 'SHIPMENT', resource_id: shipment, expires_at: futuro(), reason: 'Documentos de exportación (ensayo)', ...cuerpo });
  const listar = (g: string, actor = COMPRADOR) => http().get(`/api/v1/granted/${g}/export-documents`).set(as(actor));
  const bajar = (g: string, v: string, actor = COMPRADOR) => http().get(`/api/v1/granted/${g}/export-documents/${v}/content`).set(as(actor)).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); });
  const revocar = (id: string) => http().post(`${base(orgA)}/access-grants/${id}/revoke`).set(as(ADMIN)).send({ operation_id: randomUUID(), reason: 'Fin de la comprobación' });

  let factura: Awaited<ReturnType<typeof aportar>>; let lista: Awaited<ReturnType<typeof aportar>>; let fito: Awaited<ReturnType<typeof aportar>>;

  beforeAll(async () => {
    h = await setupHarness();
    await h.app.listen(0);
    await h.user(SUPER, 'SUPER_ADMIN'); await h.user(ADMIN); await h.user(ADMIN_B);
    const mk = async (n: string, admin: string) => (await http().post('/api/v1/organizations').set(as(SUPER)).send({ name: n, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Exportadora Documentos SINTÉTICA A', ADMIN); orgB = await mk('Importador Documentos SINTÉTICO B', ADMIN_B);
    await join(orgA, ADMIN, EXP, 'EXPORT_MANAGER'); await join(orgA, ADMIN, EUDR, 'EUDR_MANAGER');
    await join(orgB, ADMIN_B, COMPRADOR, 'BUYER'); await join(orgB, ADMIN_B, OTRO, 'BUYER');
    compradorId = (await sql<{ id: string }>`SELECT id FROM users WHERE email = ${COMPRADOR}`.execute(h.db)).rows[0].id;
    centro = (await http().post(`${base(orgA)}/locations`).set(as(ADMIN)).send({ code: 'DX-C', name: 'Centro DX', location_type: 'COLLECTION_CENTER' }).expect(201)).body.id;
    producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'DX-P', legal_name: 'Finca DX' }).expect(201)).body.id;
    buyerId = (await http().post(`${base(orgA)}/buyers`).set(as(EXP)).send({ operation_id: randomUUID(), code: 'IMP-DX', name: 'Importador Sintético', country: 'NL' }).expect(201)).body.buyer.id;
    shipment = (await http().post(`${base(orgA)}/shipments`).set(as(EXP)).send({ operation_id: randomUUID(), buyer_id: buyerId, destination_country: 'NL', origin_location_id: centro }).expect(201)).body.shipment.id;
  }, 180_000);
  afterAll(async () => { await h?.close(); });

  it('el exportador aporta documentos de exportación a SU embarque; quedan escaneados, con huella y sin revisión', async () => {
    factura = await aportar(EXP, 'COMMERCIAL_INVOICE', 'Factura comercial DX');
    lista = await aportar(EXP, 'PACKING_LIST', 'Lista de empaque DX');
    fito = await aportar(EXP, 'PHYTOSANITARY_CERTIFICATE', 'Certificado fitosanitario DX');
    const d = (await http().get(`${base(orgA)}/documents/${lista.id}`).set(as(EXP)).expect(200)).body;
    expect(d).toMatchObject({ owner_type: 'shipment', owner_id: shipment, document_type: 'PACKING_LIST', classification: 'OPERATIONAL' });
    expect(d.versions[0]).toMatchObject({ sha256: lista.sha, availability: 'AVAILABLE', review: null, downloadable: true });
    const bytes = await http().get(`${base(orgA)}/documents/${lista.id}/versions/${lista.versionId}/content`).set(as(EXP)).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (x: Buffer) => c.push(x)); res.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
    expect(sha(bytes.body as Buffer)).toBe(lista.sha);
    const listado = (await http().get(`${base(orgA)}/documents?owner_type=shipment&owner_id=${shipment}`).set(as(EXP)).expect(200)).body as Array<{ id: string }>;
    expect(listado.map((x) => x.id).sort()).toEqual([factura.id, lista.id, fito.id].sort());
  });

  it('el permiso es acotado: el exportador no aporta a productores ni parcelas, ni tipos de origen, ni a un embarque ajeno', async () => {
    // Tipo de exportación con titular productor → 403 (sin document:upload solo sirve un embarque).
    expect((await subir(EXP, 'PACKING_LIST', 'No debe', pdf('x'), producer, 'producer').expect(403)).body.error.code).toBe('PERMISSION_DENIED');
    // Tipo de origen sobre el embarque → el tipo no admite ese titular.
    expect((await subir(EXP, 'LAND_TENURE', 'No debe', pdf('x')).expect(422)).body.error.code).toBe('OWNER_TYPE_NOT_ALLOWED');
    // Embarque inexistente / ajeno → 404 sin revelar nada.
    await subir(EXP, 'PACKING_LIST', 'No debe', pdf('x'), randomUUID()).expect(404);
    // Control autorizado: la administración sí puede aportar a productores (su permiso general no cambió).
    await subir(ADMIN, 'LAND_TENURE', 'Tenencia control DX', pdf('t'), producer, 'producer').expect(201);
    // El exportador tampoco ve documentos de productores aunque ahora pueda leer documentos de embarque.
    const todos = (await http().get(`${base(orgA)}/documents`).set(as(EXP)).expect(200)).body as Array<{ owner_type: string }>;
    expect(todos.every((x) => x.owner_type === 'shipment')).toBe(true);
    // Otras organizaciones: el documento del embarque no existe para la administración de B.
    await http().get(`${base(orgB)}/documents/${lista.id}`).set(as(ADMIN_B)).expect(404);
    await http().get(`${base(orgA)}/documents/${lista.id}`).set(as(ADMIN_B)).expect(404);
  });

  it('quien aporta no revisa lo suyo; otra persona autorizada sí; una versión nueva no hereda la revisión', async () => {
    expect((await revisar(EXP, lista).expect(403)).body.error.code).toBe('PERMISSION_DENIED'); // el exportador no tiene document:review
    // La administración también aporta: no puede aceptar su propia versión (segunda persona).
    const propio = await aportar(ADMIN, 'OTHER_EXPORT_SUPPORT', 'Soporte aportado por la administración');
    expect((await revisar(ADMIN, propio).expect(403)).body.error.code).toBe('SELF_REVIEW_NOT_ALLOWED');
    // Control autorizado: la administración sí revisa lo que aportó el exportador; el responsable EUDR también.
    expect((await revisar(ADMIN, lista).expect(201)).body.versions[0].review).toMatchObject({ decision: 'ACCEPTED', reviewer_is_uploader: false });
    expect((await revisar(EUDR, propio).expect(201)).body.versions[0].review.decision).toBe('ACCEPTED');
    // Versión nueva del exportador: queda sin revisión (no hereda la aceptación de la anterior) y la anterior se conserva.
    const nueva = pdf('lista v2');
    const v2 = (await http().post(`${base(orgA)}/documents/${lista.id}/versions`).set(as(EXP)).field('operation_id', randomUUID()).attach('file', nueva, { filename: 'lista_v2.pdf', contentType: 'application/pdf' }).expect(201)).body.document;
    expect(v2.versions.map((v: { version_number: number }) => v.version_number)).toEqual([2, 1]);
    expect(v2.versions[0].review).toBeNull();
    expect(v2.versions[1].review.decision).toBe('ACCEPTED');
    lista = { ...lista, versionId: v2.versions[0].id, sha: sha(nueva), bytes: nueva };
  });

  it('el preflight muestra un resumen INFORMATIVO de documentos y no cambia las comprobaciones que bloquean', async () => {
    const p = (await http().get(`${base(orgA)}/shipments/${shipment}/preflight`).set(as(EXP)).expect(200)).body;
    expect(p.export_documents).toMatchObject({ informative: true, accepted: 1, rejected: 0, unavailable: 0 });
    expect(p.export_documents.total).toBe(4);
    expect(p.export_documents.pending_review).toBe(3); // factura, fitosanitario y la versión 2 de la lista
    expect(p.checks.every((c: { code: string }) => !/DOCUMENT|EXPORT_DOC/.test(c.code))).toBe(true); // ninguna comprobación nueva que bloquee
    expect(p.allowed).toBe(false); // sigue bloqueado por lo de siempre (sin lotes), no por documentos
  });

  it('la concesión de documentos de exportación es explícita, solo de embarques, no editable y la factura tiene su término propio', async () => {
    // Apagado por omisión: una concesión de embarque sin el término no entrega archivos.
    const simple = (await conceder({ can_download: true }).expect(201)).body.grant;
    expect((await listar(simple.id).expect(403)).body.error.code).toBe('GRANT_EXPORT_DOCUMENTS_NOT_INCLUDED');
    expect((await http().get(`/api/v1/granted/${simple.id}`).set(as(COMPRADOR)).expect(200)).body.export_documents).toEqual({ shared: false });
    await revocar(simple.id).expect(201);
    // Solo para embarques y con lectura; la factura exige el término de exportación.
    expect((await conceder({ resource_type: 'LOT', resource_id: randomUUID(), include_export_documents: true }).expect(422)).body.error.code).toBe('GRANT_EXPORT_DOCUMENTS_ONLY_FOR_SHIPMENT');
    expect((await conceder({ can_read: false, can_download: true, include_export_documents: true }).expect(422)).body.error.code).toBe('GRANT_EXPORT_DOCUMENTS_REQUIRE_READ');
    expect((await conceder({ include_commercial_documents: true }).expect(422)).body.error.code).toBe('GRANT_COMMERCIAL_REQUIRES_EXPORT_DOCUMENTS');
    // Un rol sin grant:manage no concede.
    await http().post(`${base(orgA)}/access-grants`).set(as(EXP)).send({ operation_id: randomUUID(), grantee_user_id: compradorId, resource_type: 'SHIPMENT', resource_id: shipment, include_export_documents: true, expires_at: futuro(), reason: 'No debe' }).expect(403);
    // Los términos no se editan (la base lo impone).
    const g = (await conceder({ can_download: true, include_export_documents: true }).expect(201)).body.grant;
    expect(g).toMatchObject({ include_export_documents: true, include_commercial_documents: false });
    await expect(sql`UPDATE access_grants SET include_commercial_documents = true WHERE id = ${g.id}`.execute(h.db)).rejects.toThrow(/no se editan/);
    await revocar(g.id).expect(201);
  });

  it('el destinatario ve y descarga solo lo concedido: sin factura salvo su término, sin rechazados; huella coincidente', async () => {
    const g = (await conceder({ can_download: true, include_export_documents: true }).expect(201)).body.grant;
    const l = (await listar(g.id).expect(200)).body;
    const tipos = l.documents.map((d: { document_type: string }) => d.document_type).sort();
    expect(tipos).toEqual(['OTHER_EXPORT_SUPPORT', 'PACKING_LIST', 'PHYTOSANITARY_CERTIFICATE']); // sin COMMERCIAL_INVOICE
    expect(l.commercial_included).toBe(false);
    const pk = l.documents.find((d: { document_type: string }) => d.document_type === 'PACKING_LIST');
    expect(pk).toMatchObject({ version_number: 2, sha256: lista.sha, review: 'PENDING_REVIEW', availability: 'AVAILABLE', downloadable: true });
    expect(l.documents.find((d: { document_type: string }) => d.document_type === 'OTHER_EXPORT_SUPPORT').review).toBe('ACCEPTED');
    const bytes = (await bajar(g.id, pk.version_id).expect(200)).body as Buffer;
    expect(sha(bytes)).toBe(lista.sha);
    // La factura NO se descarga con esta concesión aunque se conozca el identificador de su versión.
    await bajar(g.id, factura.versionId).expect(404);
    // La proyección de la concesión solo trae la cifra.
    expect((await http().get(`/api/v1/granted/${g.id}`).set(as(COMPRADOR)).expect(200)).body.export_documents).toMatchObject({ shared: true, count: 3, commercial_included: false });
    // Otra cuenta, aunque sea de la misma organización compradora, no entra.
    for (const ruta of ['', '/export-documents']) expect((await http().get(`/api/v1/granted/${g.id}${ruta}`).set(as(OTRO))).status).toBe(404);
    await bajar(g.id, pk.version_id, OTRO).expect(404);
    // El recurso en el espacio de la exportadora sigue sin existir para el destinatario.
    await http().get(`${base(orgA)}/documents/${lista.id}`).set(as(COMPRADOR)).expect(404); // sin membresía en la exportadora: no existe para él
    await revocar(g.id).expect(201);
    expect((await listar(g.id)).status).toBe(404); // revocada
    await bajar(g.id, pk.version_id).expect(404);
  });

  it('con el término comercial ve la factura; un documento rechazado o infectado no se entrega; sin descarga solo lista; vencida no entra', async () => {
    const g = (await conceder({ can_download: true, include_export_documents: true, include_commercial_documents: true }).expect(201)).body.grant;
    const l = (await listar(g.id).expect(200)).body;
    expect(l.documents.map((d: { document_type: string }) => d.document_type)).toContain('COMMERCIAL_INVOICE');
    expect(sha((await bajar(g.id, factura.versionId).expect(200)).body as Buffer)).toBe(factura.sha);
    // Un documento rechazado por una persona deja de compartirse.
    expect((await revisar(EUDR, fito, 'REJECTED').expect(201)).body.versions[0].review.decision).toBe('REJECTED');
    expect((await listar(g.id).expect(200)).body.documents.map((d: { document_type: string }) => d.document_type)).not.toContain('PHYTOSANITARY_CERTIFICATE');
    await bajar(g.id, fito.versionId).expect(404);
    // Un escaneo posterior no limpio (control: se simula en la base de pruebas) impide la descarga con 409.
    await sql`INSERT INTO document_version_scans (organization_id, version_id, result, engine) VALUES (${orgA}, ${factura.versionId}, 'INFECTED', 'prueba')`.execute(h.db);
    const rechazo = await bajar(g.id, factura.versionId).expect(409); // el parser de descargas entrega un búfer, también en los errores
    expect(JSON.parse((rechazo.body as Buffer).toString('utf8')).error.code).toBe('VERSION_NOT_AVAILABLE');
    expect((await listar(g.id).expect(200)).body.documents.find((d: { document_type: string }) => d.document_type === 'COMMERCIAL_INVOICE').availability).toBe('REJECTED');
    await revocar(g.id).expect(201);
    // Concesión solo de lectura: lista, pero no descarga.
    const lectura = (await conceder({ include_export_documents: true }).expect(201)).body.grant;
    const ll = (await listar(lectura.id).expect(200)).body;
    expect(ll.documents.every((d: { downloadable: boolean }) => d.downloadable === false)).toBe(true);
    await bajar(lectura.id, lista.versionId).expect(404);
    // Vencida (se adelanta el vencimiento en la base de pruebas): no entra.
    await sql`ALTER TABLE access_grants DISABLE TRIGGER USER`.execute(h.db);
    try { await sql`UPDATE access_grants SET created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' WHERE id = ${lectura.id}`.execute(h.db); } finally { await sql`ALTER TABLE access_grants ENABLE TRIGGER USER`.execute(h.db); }
    expect((await listar(lectura.id)).status).toBe(404);
  });

  it('el uso queda auditado en la organización que concede', async () => {
    const n = await sql<{ action: string }>`SELECT action FROM audit_logs WHERE organization_id = ${orgA} AND action IN ('grant.export_documents_list','grant.export_document_download') GROUP BY action`.execute(h.db);
    expect(n.rows.map((r) => r.action).sort()).toEqual(['grant.export_document_download', 'grant.export_documents_list']);
  });

  it('documentos de la organización en la concesión: término propio, solo ACEPTADOS por otra persona, nunca sin el de exportación ni editables', async () => {
    // La concesión vencida del caso anterior sigue sin revocar en la base: se revoca para poder conceder otra (una vigente por destinatario y recurso).
    await sql`UPDATE access_grants SET revoked_at = now(), revoked_by = granted_by, revoke_reason = 'Vencida: limpieza de la prueba' WHERE organization_id = ${orgA} AND revoked_at IS NULL`.execute(h.db);
    const ruc = await (async () => { const b = pdf('ruc'); const d = (await subir(ADMIN, 'ORG_RUC', 'RUC sintético', b, orgA, 'organization').expect(201)).body.document; return { id: d.id as string, versionId: d.versions[0].id as string, sha: sha(b) }; })();
    const suro = await (async () => { const b = pdf('suro'); const d = (await subir(ADMIN, 'ORG_SURO_REGISTRY', 'SURO sintético', b, orgA, 'organization').expect(201)).body.document; return { id: d.id as string, versionId: d.versions[0].id as string, sha: sha(b) }; })();
    expect((await revisar(EUDR, ruc).expect(201)).body.versions[0].review.decision).toBe('ACCEPTED'); // el SURO queda sin revisar
    // El término de la organización exige el de exportación.
    expect((await conceder({ include_organization_documents: true }).expect(422)).body.error.code).toBe('GRANT_ORGANIZATION_DOCUMENTS_REQUIRE_EXPORT_DOCUMENTS');
    // Sin el término propio, el destinatario no ve documentos de la organización (control: con el término sí).
    const sin = (await conceder({ can_download: true, include_export_documents: true }).expect(201)).body.grant;
    expect((await listar(sin.id).expect(200)).body.documents.map((d: { document_type: string }) => d.document_type)).not.toContain('ORG_RUC');
    await bajar(sin.id, ruc.versionId).expect(404);
    await revocar(sin.id).expect(201);
    const g = (await conceder({ can_download: true, include_export_documents: true, include_organization_documents: true }).expect(201)).body.grant;
    expect(g.include_organization_documents).toBe(true);
    const l = (await listar(g.id).expect(200)).body;
    expect(l.organization_documents_included).toBe(true);
    const tipos = l.documents.map((d: { document_type: string }) => d.document_type);
    expect(tipos).toContain('ORG_RUC');
    expect(tipos).not.toContain('ORG_SURO_REGISTRY'); // aún sin aceptar por una persona
    expect(l.documents.find((d: { document_type: string }) => d.document_type === 'ORG_RUC')).toMatchObject({ owner: 'ORGANIZATION', review: 'ACCEPTED', downloadable: true });
    expect(sha((await bajar(g.id, ruc.versionId).expect(200)).body as Buffer)).toBe(ruc.sha);
    await bajar(g.id, suro.versionId).expect(404);
    // Una vez aceptado por otra persona, entra; el documento de otra organización nunca.
    await revisar(EUDR, suro).expect(201);
    expect((await listar(g.id).expect(200)).body.documents.map((d: { document_type: string }) => d.document_type)).toContain('ORG_SURO_REGISTRY');
    await expect(sql`UPDATE access_grants SET include_organization_documents = false WHERE id = ${g.id}`.execute(h.db)).rejects.toThrow(/no se editan/);
    await bajar(g.id, ruc.versionId, OTRO).expect(404);
    await revocar(g.id).expect(201);
    await bajar(g.id, ruc.versionId).expect(404);
  });
});
