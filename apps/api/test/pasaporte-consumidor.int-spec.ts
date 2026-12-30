import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';
import jsQR from 'jsqr';
import { sha256 } from '../src/dd/requirements';

/** Decodifica el SVG del QR rasterizando su propia geometría (1 módulo = 1 unidad) con `jsqr`, un decodificador independiente. */
function decodificar(svg: string): string | null {
  const lado = Number(/viewBox="0 0 (\d+)/.exec(svg)![1]);
  const esc = 4; const px = lado * esc;
  const datos = new Uint8ClampedArray(px * px * 4).fill(255);
  for (const m of svg.match(/M(\d+) (\d+)h1v1h-1z/g) ?? []) {
    const [, x, y] = /M(\d+) (\d+)/.exec(m)!.map(Number);
    for (let dy = 0; dy < esc; dy++) for (let dx = 0; dx < esc; dx++) { const i = ((y * esc + dy) * px + (x * esc + dx)) * 4; datos[i] = datos[i + 1] = datos[i + 2] = 0; }
  }
  return jsQR(datos, px, px)?.data ?? null;
}
const svgDe = (r: { text?: string; body: unknown }) => r.text ?? Buffer.from(r.body as Buffer).toString('utf8');

// D-64 — Pasaporte de origen para el consumidor, contra PostgreSQL real. Contrato: docs/decisiones/D-64-PASAPORTE-ORIGEN-CONSUMIDOR.md.
//
// **FIXTURE SINTÉTICA** (como D-34.A): la instantánea READY y APROBADA se inserta copiando el contenido REAL capturado por la vía del producto,
// con el país de producción declarado y `synthetic_fixture: true`. Se prueba la MECÁNICA del pasaporte —doble autorización, lista blanca,
// congelación, ruta pública y retiro—, no que el expediente sea aprobable por la vía del producto.
describeDb('D-64 pasaporte de origen: doble autorización, lista blanca, contenido congelado y retiro', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = '';
  let orgB = '';
  let lot = '';
  let snapReady = '';
  let snapBloqueada = '';
  let grant = '';
  let grantOtro = '';
  let plot = '';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  const today = new Date().toISOString().slice(0, 10);
  const ADMIN = 'admin-a@test.local';
  const ADMIN_B = 'admin-b@test.local';
  const EUDR = 'eudr@test.local';
  const EXP = 'export@test.local';
  const AUD = 'auditor@test.local';
  const COMPRADOR = 'marca-ue@test.local';
  const OTRO = 'otra-marca@test.local';
  const futuro = () => new Date(Date.now() + 30 * 86400000).toISOString();
  const PRODUCTOR = 'Finca Secreta de Nombre Privado';

  async function join(o: string, email: string, role: string) {
    const inv = await http().post(`${base(o)}/invitations`).set(as(ADMIN)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: email.split('@')[0], password: PASSWORD }).expect(200);
    await h.login(email);
  }

  beforeAll(async () => {
    h = await setupHarness();
    await h.user('super@test.local', 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user(ADMIN_B);
    await h.user(COMPRADOR);
    await h.user(OTRO);
    const mk = async (n: string, admin: string) => (await http().post('/api/v1/organizations').set(as('super@test.local'))
      .send({ name: n, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id;
    orgA = await mk('Cooperativa Pasaporte A', ADMIN);
    orgB = await mk('Cooperativa Pasaporte B', ADMIN_B);
    for (const [e, r] of [[EUDR, 'EUDR_MANAGER'], [EXP, 'EXPORT_MANAGER'], [AUD, 'AUDITOR']]) await join(orgA, e, r);
    const producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'PAS-1', legal_name: PRODUCTOR }).expect(201)).body.id;
    const baba = (await http().post(`${base(orgA)}/products`).set(as(ADMIN)).send({ code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA', unit: 'KG' }).expect(201)).body.id;
    const center = (await http().post(`${base(orgA)}/locations`).set(as(ADMIN)).send({ code: 'CP', name: 'Centro P', location_type: 'COLLECTION_CENTER' }).expect(201)).body.id;
    plot = (await http().post(`${base(orgA)}/plots`).set(as(ADMIN)).send({ producer_id: producer, plot_code: 'PAS-1-P1', crop: 'Cacao', province: 'Manabí', canton: 'Chone' }).expect(201)).body.id;
    await http().post(`${base(orgA)}/plots/${plot}/geometry-versions`).set(as(ADMIN)).send({ expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Point', coordinates: [-80.1601, -0.8479] }, area_declared_ha: 2 }).expect(201);
    const d = (await http().post(`${base(orgA)}/deliveries`).set(as(ADMIN)).send({ operation_id: randomUUID(), producer_id: producer, product_id: baba, delivery_date: today, quantity_declared: '100', unit: 'KG', origins: [{ plot_id: plot }], register: true }).expect(201)).body.delivery;
    const rec = (await http().post(`${base(orgA)}/deliveries/${d.id}/receptions`).set(as(ADMIN)).send({ operation_id: randomUUID(), location_id: center, received_at: new Date().toISOString(), weighing: { method: 'Báscula sintética', quantity: '100', unit: 'KG', weighed_on: today },
      quality_sample: { sample_reference: 'M-PAS', result: { method: 'Prueba de corte (sintética)', measurements: [{ parameter: 'MOISTURE', value: '7.2', unit: '%' }] } } }).expect(201)).body.reception_id;
    const vista = (await http().get(`${base(orgA)}/deliveries/${d.id}`).set(as(ADMIN)).expect(200)).body;
    await http().post(`${base(orgA)}/deliveries/${d.id}/receptions/${rec}/quality-samples/${vista.receptions[0].quality.samples[0].id}/results`).set(as(ADMIN))
      .send({ operation_id: randomUUID(), method: 'Prueba', decision: 'RELEASED', limits_version: 'L-1' }).expect(201);
    lot = (await http().post(`${base(orgA)}/lots`).set(as(ADMIN)).send({ operation_id: randomUUID(), inputs: [{ reception_id: rec, quantity: '100' }] }).expect(201)).body.lot.id;
    const caso = (await http().post(`${base(orgA)}/dd-cases`).set(as(EUDR)).send({ operation_id: randomUUID(), lot_id: lot, scope_note: 'Expediente SINTÉTICO D-64' }).expect(201)).body.case.id;
    snapBloqueada = (await http().post(`${base(orgA)}/dd-cases/${caso}/snapshots`).set(as(EUDR)).send({ operation_id: randomUUID() }).expect(201)).body.snapshot.id;
    const real = (await sql<{ content: Record<string, unknown> & { plots: Array<Record<string, unknown>> }; content_hash: string; section_hashes: unknown; manifest: unknown; requirements: unknown; snapshot_number: number }>`
      SELECT content, content_hash, section_hashes, manifest, requirements, snapshot_number FROM dd_snapshots WHERE id = ${snapBloqueada}`.execute(h.db)).rows[0];
    const eudrId = (await sql<{ id: string }>`SELECT id FROM users WHERE email = ${EUDR}`.execute(h.db)).rows[0].id;
    const contenido = { ...real.content, synthetic_fixture: true, plots: real.content.plots.map((p) => ({ ...p, production_country: { declaration_number: 1, country: 'EC', declared_at: new Date().toISOString() } })) };
    snapReady = randomUUID();
    await sql`INSERT INTO dd_snapshots (id, organization_id, case_id, snapshot_number, content, content_hash, section_hashes, manifest, requirements, readiness, captured_by, operation_id)
      VALUES (${snapReady}, ${orgA}, ${caso}, ${real.snapshot_number + 1}, ${JSON.stringify(contenido)}::jsonb, ${real.content_hash}, ${JSON.stringify(real.section_hashes)}::jsonb,
              ${JSON.stringify(real.manifest)}::jsonb, ${JSON.stringify(real.requirements)}::jsonb, 'READY', ${eudrId}, ${randomUUID()})`.execute(h.db);
    await sql`INSERT INTO dd_reviews (id, organization_id, snapshot_id, action, reason, reviewer_id, operation_id)
      VALUES (${randomUUID()}, ${orgA}, ${snapReady}, 'APPROVE', 'Aprobación SINTÉTICA de prueba', ${eudrId}, ${randomUUID()})`.execute(h.db);
    const conceder = async (email: string, recurso: string) => (await http().post(`${base(orgA)}/access-grants`).set(as(ADMIN))
      .send({ operation_id: randomUUID(), grantee_email: email, resource_type: 'DD_SNAPSHOT', resource_id: recurso, expires_at: futuro(), reason: 'Revisión de la marca' }).expect(201)).body.grant.id as string;
    grant = await conceder(COMPRADOR, snapReady);
    grantOtro = await conceder(OTRO, snapBloqueada);
  });
  afterAll(async () => h?.close());

  const BLOQUES = ['REGION_CANTON', 'PRODUCERS', 'PLOTS_AREA', 'EXPORTER'];

  it('solo un expediente READY y APROBADO; los bloques sin datos se rechazan en vez de mostrarse vacíos', async () => {
    const r = await http().post(`${base(orgA)}/passports/preview`).set(as(EUDR)).send({ dd_snapshot_id: snapBloqueada, blocks: BLOQUES }).expect(422);
    expect(r.body.error.code).toBe('PASSPORT_SNAPSHOT_NOT_APPROVED');
    const s = await http().post(`${base(orgA)}/passports/preview`).set(as(EUDR)).send({ dd_snapshot_id: snapReady, blocks: ['RISK', 'SATELLITE'] }).expect(422);
    expect(s.body.error.code).toBe('PASSPORT_BLOCK_WITHOUT_DATA');
    expect(s.body.error.details.map((x: { reason: string }) => x.reason).sort()).toEqual(['RISK', 'SATELLITE']);
  });

  it('la vista previa es lista blanca: sin nombres de productores, códigos, coordenadas ni identificadores internos', async () => {
    const r = (await http().post(`${base(orgA)}/passports/preview`).set(as(EUDR)).send({ dd_snapshot_id: snapReady, blocks: BLOQUES, origin_message: 'Cacao fino de aroma de Manabí.' }).expect(201)).body;
    expect(r.preview).toMatchObject({ schema: 'terra-link/passport/1', product: { name: 'Cacao en baba' }, origin: { countries: ['EC'], regions: [{ province: 'Manabí', canton: 'Chone' }], producers: 1, plots: 1, area_ha: '2.0' },
      exporter: { name: 'Cooperativa Pasaporte A' }, origin_message: 'Cacao fino de aroma de Manabí.' });
    expect(r.preview_hash).toBe(sha256(r.preview));
    const texto = JSON.stringify(r.preview);
    for (const prohibido of [PRODUCTOR, 'PAS-1-P1', 'PAS-1', lot, plot, snapReady, '-80.16', '-0.84']) expect(texto).not.toContain(prohibido);
  });

  it('bloque PROCESS: fermentación y secado CERRADOS del lote, uno por proceso aunque tenga varias salidas, con humedad final del secado', async () => {
    // Sin procesos, el bloque se rechaza en vez de mostrarse vacío.
    expect((await http().post(`${base(orgA)}/passports/preview`).set(as(EUDR)).send({ dd_snapshot_id: snapReady, blocks: ['PROCESS'] }).expect(422)).body.error.details)
      .toEqual([{ field: 'blocks', reason: 'PROCESS' }]);
    // Fixture SINTÉTICA en PostgreSQL real: dos procesos cerrados que producen el lote del expediente, cada uno con DOS salidas
    // (la consulta debe deduplicar por proceso). Un tercer proceso, CANCELADO, no debe aparecer.
    const u = (await sql<{ id: string }>`SELECT id FROM users WHERE email = ${EUDR}`.execute(h.db)).rows[0].id;
    const prod = (await sql<{ product_id: string }>`SELECT product_id FROM lots WHERE id = ${lot}`.execute(h.db)).rows[0].product_id;
    const proceso = async (codigo: string, tipo: string, estado: string, ini: string, fin: string | null, humedad: string | null) => {
      const id = randomUUID();
      await sql`INSERT INTO process_runs (id, organization_id, run_code, process_type, status, output_product_id, started_at, closed_at, loss_quantity, moisture_value, moisture_unit, moisture_method, moisture_measured_by, cancel_reason, created_by, operation_id)
        VALUES (${id}, ${orgA}, ${codigo}, ${tipo}, ${estado}, ${prod}, ${ini}::timestamptz, ${fin}::timestamptz, ${estado === 'CLOSED' ? '1' : null}, ${humedad}, ${humedad ? '%BH' : null}, ${humedad ? 'Medidor de humedad (sintético)' : null}, ${humedad ? u : null},
                ${estado === 'CANCELLED' ? 'sintético' : null}, ${u}, ${randomUUID()})`.execute(h.db);
      for (const q of ['40', '60']) await sql`INSERT INTO process_outputs (id, organization_id, run_id, lot_id, quantity, unit) VALUES (${randomUUID()}, ${orgA}, ${id}, ${lot}, ${q}, 'KG')`.execute(h.db);
    };
    await proceso('PAS-FER-1', 'FERMENTATION', 'CLOSED', '2026-11-01T08:00:00Z', '2026-11-06T08:00:00Z', null);
    await proceso('PAS-SEC-1', 'DRYING', 'CLOSED', '2026-11-06T09:00:00Z', '2026-11-12T17:00:00Z', '7.2');
    await proceso('PAS-SEC-X', 'DRYING', 'CANCELLED', '2026-11-06T09:00:00Z', null, null);
    const r = (await http().post(`${base(orgA)}/passports/preview`).set(as(EUDR)).send({ dd_snapshot_id: snapReady, blocks: ['PROCESS'] }).expect(201)).body;
    expect(r.preview.process).toEqual([
      { step: 'FERMENTATION', started: '2026-11-01', finished: '2026-11-06' },
      { step: 'DRYING', started: '2026-11-06', finished: '2026-11-12', final_moisture: '7.2 %BH' },
    ]);
    // Ni códigos de proceso ni cantidades en lo que verá el consumidor.
    for (const prohibido of ['PAS-FER-1', 'PAS-SEC-1', '"40', '"60']) expect(JSON.stringify(r.preview)).not.toContain(prohibido);
  });

  it('autorización: solo passport:manage + dd:read propone; el auditor lee; otra organización no ve nada', async () => {
    const dto = { operation_id: randomUUID(), dd_snapshot_id: snapReady, grant_id: grant, blocks: BLOQUES };
    await http().post(`${base(orgA)}/passports`).set(as(AUD)).send(dto).expect(403);
    await http().post(`${base(orgA)}/passports`).set(as(EXP)).send(dto).expect(403);
    await http().post(`${base(orgA)}/passports`).set(as(ADMIN_B)).send(dto).expect(404);
    // La concesión debe ser sobre ESA instantánea.
    expect((await http().post(`${base(orgA)}/passports`).set(as(EUDR)).send({ ...dto, grant_id: grantOtro }).expect(422)).body.error.code).toBe('PASSPORT_GRANT_INVALID');
    await http().get(`${base(orgA)}/passports`).set(as(AUD)).expect(200);
    await http().get(`${base(orgB)}/passports`).set(as(ADMIN)).expect(404);
    const c = (await http().get(`${base(orgA)}/passports/candidates`).set(as(EUDR)).expect(200)).body.candidates;
    expect(c.map((x: { snapshot_id: string }) => x.snapshot_id)).toEqual([snapReady]);
  });

  it('flujo completo: propuesta → pendiente (no público) → aprobación de la marca → público congelado → retiro', async () => {
    const op = randomUUID();
    const dto = { operation_id: op, dd_snapshot_id: snapReady, grant_id: grant, blocks: BLOQUES, origin_message: 'Cacao fino de aroma de Manabí.' };
    const p = (await http().post(`${base(orgA)}/passports`).set(as(EUDR)).send(dto).expect(201)).body.passport;
    expect(p).toMatchObject({ status: 'PENDING_BUYER', public_url: null });
    expect(p.passport_code).toMatch(/^PAS-\d{4}-00001$/);
    // Idempotente por operación.
    expect((await http().post(`${base(orgA)}/passports`).set(as(EUDR)).send(dto).expect(201)).body.passport.id).toBe(p.id);
    // Pendiente: el público no lo ve y no hay QR de empaque.
    await http().get(`/api/v1/public/passports/${p.token}`).expect(404);
    expect((await http().get(`${base(orgA)}/passports/${p.id}/qr.svg`).set(as(EUDR)).expect(409)).body.error.code).toBe('PASSPORT_NOT_PUBLISHED');

    // Otra cuenta no lo ve; la marca destinataria sí, sin correos de personas de la exportadora.
    await http().get(`/api/v1/buyer-passports/${p.id}`).set(as(OTRO)).expect(404);
    const vistaMarca = (await http().get(`/api/v1/buyer-passports/${p.id}`).set(as(COMPRADOR)).expect(200)).body.passport;
    expect(vistaMarca.proposed_by_email).toBeUndefined();
    const aprobar = { brand_name: 'Chocolates Europa', product_name: 'Chocolate negro 70 % Manabí', product_kind: 'CHOCOLATE' };
    expect((await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(COMPRADOR)).send({ ...aprobar, expected_preview_hash: 'f'.repeat(64) }).expect(409)).body.error.code).toBe('PASSPORT_PREVIEW_CHANGED');
    await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(OTRO)).send({ ...aprobar, expected_preview_hash: p.preview_hash }).expect(404);
    const pub = (await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(COMPRADOR)).send({ ...aprobar, expected_preview_hash: p.preview_hash }).expect(201)).body.passport;
    expect(pub.status).toBe('PUBLISHED');
    expect(pub.content.brand).toEqual(aprobar);
    expect(pub.content_hash).toBe(sha256(pub.content));
    expect(pub.public_url).toMatch(new RegExp(`/p/${p.token}$`));

    // Público SIN credenciales: exactamente el contenido congelado, y cuenta la lectura.
    const lectura = (await http().get(`/api/v1/public/passports/${p.token}`).expect(200)).body;
    expect(lectura).toMatchObject({ status: 'PUBLISHED', content_hash: pub.content_hash, content: pub.content });
    expect(lectura.note).toMatch(/No es una certificación/);
    await http().get(`/api/v1/public/passports/${p.token}`).expect(200);
    expect((await http().get(`${base(orgA)}/passports/${p.id}`).set(as(AUD)).expect(200)).body.passport.views_total).toBe(2);
    await http().get('/api/v1/public/passports/AAAAAAAAAAAAAAAA').expect(404);
    await http().get('/api/v1/public/passports/corto').expect(404);
    // El QR del empaque (exportadora y marca) DECODIFICA exactamente al enlace público, sin identificadores internos.
    for (const [ruta, actor] of [[`${base(orgA)}/passports/${p.id}/qr.svg`, EUDR], [`/api/v1/buyer-passports/${p.id}/qr.svg`, COMPRADOR]]) {
      const r = await http().get(ruta).set(as(actor)).expect(200);
      expect(r.headers['content-type']).toMatch(/image\/svg\+xml/);
      const leido = decodificar(svgDe(r));
      expect(leido).toBe(pub.public_url);
      for (const prohibido of [p.id, orgA, snapReady, lot]) expect(leido).not.toContain(prohibido);
    }

    // El contenido publicado no se reescribe ni se borra, ni siquiera desde la base.
    await expect(sql`UPDATE consumer_passports SET content = '{"product":{"name":"otro"}}'::jsonb WHERE id = ${p.id}`.execute(h.db)).rejects.toThrow(/inmutable/);
    await expect(sql`DELETE FROM consumer_passports WHERE id = ${p.id}`.execute(h.db)).rejects.toThrow(/no se borra/);

    // La marca retira: la página pública deja de mostrar el contenido; retirar dos veces no falla; la auditoría lo registra.
    await http().post(`/api/v1/buyer-passports/${p.id}/withdraw`).set(as(COMPRADOR)).send({ reason: 'Cambio de proveedor en el empaque' }).expect(201);
    await http().post(`${base(orgA)}/passports/${p.id}/withdraw`).set(as(EUDR)).send({ reason: 'También lo retiramos' }).expect(201);
    const retirado = (await http().get(`/api/v1/public/passports/${p.token}`).expect(200)).body;
    expect(retirado.status).toBe('WITHDRAWN');
    expect(retirado.content).toBeUndefined();
    const acciones = (await sql<{ action: string }>`SELECT action FROM audit_logs WHERE entity_type = 'consumer_passport' AND entity_id = ${p.id} ORDER BY occurred_at, id`.execute(h.db)).rows.map((r) => r.action);
    expect(acciones).toEqual(['passport.propose', 'passport.publish', 'passport.withdraw']);
  });

  it('un rechazo de la marca no publica nada y queda cerrado', async () => {
    const p = (await http().post(`${base(orgA)}/passports`).set(as(ADMIN)).send({ operation_id: randomUUID(), dd_snapshot_id: snapReady, grant_id: grant, blocks: ['PRODUCERS'] }).expect(201)).body.passport;
    await http().post(`/api/v1/buyer-passports/${p.id}/reject`).set(as(COMPRADOR)).send({ reason: 'Preferimos no mostrar el número de productores' }).expect(201);
    await http().get(`/api/v1/public/passports/${p.token}`).expect(404);
    // Validación de entrada: la marca necesita al menos 2 caracteres.
    await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(COMPRADOR)).send({ brand_name: 'X', product_name: 'Y producto', product_kind: 'OTHER', expected_preview_hash: p.preview_hash }).expect(400);
    expect((await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(COMPRADOR)).send({ brand_name: 'Marca', product_name: 'Producto', product_kind: 'OTHER', expected_preview_hash: p.preview_hash }).expect(409)).body.error.code).toBe('PASSPORT_NOT_PENDING');
    expect((await http().post(`${base(orgA)}/passports/${p.id}/withdraw`).set(as(EUDR)).send({ reason: 'No aplica' }).expect(409)).body.error.code).toBe('PASSPORT_CLOSED');
  });

  it('con la concesión revocada, la marca ya no puede aprobar (pero sí retirar lo publicado)', async () => {
    const p = (await http().post(`${base(orgA)}/passports`).set(as(EUDR)).send({ operation_id: randomUUID(), dd_snapshot_id: snapReady, grant_id: grant, blocks: ['EXPORTER'] }).expect(201)).body.passport;
    await http().post(`${base(orgA)}/access-grants/${grant}/revoke`).set(as(ADMIN)).send({ operation_id: randomUUID(), reason: 'Fin de la relación' }).expect(201);
    expect((await http().post(`/api/v1/buyer-passports/${p.id}/approve`).set(as(COMPRADOR)).send({ brand_name: 'Marca', product_name: 'Producto', product_kind: 'OTHER', expected_preview_hash: p.preview_hash }).expect(422)).body.error.code).toBe('PASSPORT_GRANT_INVALID');
    await http().post(`/api/v1/buyer-passports/${p.id}/withdraw`).set(as(COMPRADOR)).send({ reason: 'Ya no trabajamos con este lote' }).expect(201);
  });
});
