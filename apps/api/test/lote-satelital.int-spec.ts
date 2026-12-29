import { randomUUID } from 'crypto';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// A4 · Análisis satelital desde el LOTE (fixture sintética de prueba; ninguna llamada real a un proveedor).
// Demuestra: estado por parcela de origen; encargo en bloque que pasa por el encargo de cada parcela (permisos, idempotencia, auditoría);
// una parcela sin geometría se informa sin detener las demás; repetir no duplica; quien no puede encargar no encarga; otra organización no ve el lote.
describeDb('A4 análisis satelital del lote', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = ''; let orgB = ''; let producer = ''; let baba = ''; let center = ''; let lot = '';
  let conGeo = ''; let conGeo2 = ''; let sinGeo = '';
  const SUPER = 'ls-super@test.local'; const ADMIN = 'ls-admin@test.local'; const ADMIN_B = 'ls-admin-b@test.local'; const AUD = 'ls-auditor@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  const today = new Date().toISOString().slice(0, 10);
  const square = (x: number) => ({ type: 'Polygon', coordinates: [[[x, -1], [x + 0.01, -1], [x + 0.01, -0.99], [x, -0.99], [x, -1]]] });

  beforeAll(async () => {
    process.env.SATELLITE_FIXTURE_ENABLED = 'true';
    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN'); await h.user(ADMIN); await h.user(ADMIN_B);
    const mk = async (n: string, admin: string) => (await http().post('/api/v1/organizations').set(as(SUPER)).send({ name: n, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Coop Lote Sat A', ADMIN); orgB = await mk('Coop Lote Sat B', ADMIN_B);
    const inv = await http().post(`${base(orgA)}/invitations`).set(as(ADMIN)).send({ email: AUD, role_code: 'AUDITOR' }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'P', last_name: 'Aud', password: PASSWORD }).expect(200);
    await h.login(AUD);
    producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'LS-1', legal_name: 'Finca Lote Sat' }).expect(201)).body.id;
    baba = (await http().post(`${base(orgA)}/products`).set(as(ADMIN)).send({ code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA', unit: 'KG' }).expect(201)).body.id;
    center = (await http().post(`${base(orgA)}/locations`).set(as(ADMIN)).send({ code: 'LSC', name: 'Centro LS', location_type: 'COLLECTION_CENTER' }).expect(201)).body.id;
    const mkPlot = async (code: string, geo: unknown) => {
      const id = (await http().post(`${base(orgA)}/plots`).set(as(ADMIN)).send({ producer_id: producer, plot_code: code, crop: 'Cacao' }).expect(201)).body.id as string;
      await http().post(`${base(orgA)}/plots/${id}/geometry-versions`).set(as(ADMIN)).send(geo ? { expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: geo } : { expected_version: 1, survey_method: 'DECLARED', area_declared_ha: 2 }).expect(201);
      return id;
    };
    conGeo = await mkPlot('LS-A', square(-79.5)); conGeo2 = await mkPlot('LS-B', square(-79.4)); sinGeo = await mkPlot('LS-SIN', null);
    const d = (await http().post(`${base(orgA)}/deliveries`).set(as(ADMIN)).send({ operation_id: randomUUID(), producer_id: producer, product_id: baba, delivery_date: today, quantity_declared: '30', unit: 'KG', origins: [conGeo, conGeo2, sinGeo].map((p) => ({ plot_id: p })), register: true }).expect(201)).body.delivery;
    const r = (await http().post(`${base(orgA)}/deliveries/${d.id}/receptions`).set(as(ADMIN)).send({ operation_id: randomUUID(), location_id: center, received_at: new Date().toISOString(), weighing: { method: 'B', quantity: '30', unit: 'KG', weighed_on: today } }).expect(201)).body.reception_id;
    lot = (await http().post(`${base(orgA)}/lots`).set(as(ADMIN)).send({ operation_id: randomUUID(), inputs: [{ reception_id: r, quantity: '30' }] }).expect(201)).body.lot.id;
  }, 240_000);
  afterAll(async () => { process.env.SATELLITE_FIXTURE_ENABLED = 'false'; await h?.close(); });

  it('estado: una fila por parcela de origen, todas sin evaluar', async () => {
    const e = (await http().get(`${base(orgA)}/lots/${lot}/satellite`).set(as(ADMIN)).expect(200)).body;
    expect(e.plots.map((p: { plot_code: string }) => p.plot_code)).toEqual(['LS-A', 'LS-B', 'LS-SIN']);
    expect(e.summary).toMatchObject({ total: 3, with_result: 0, not_evaluated: 3 });
    expect(e.can_request).toBe(true);
    expect(e.supported_operations.length).toBeGreaterThan(0);
  });

  it('analizar todo el lote: encarga las parcelas con geometría, informa la que no tiene y no duplica al repetir', async () => {
    const op = randomUUID();
    const a = (await http().post(`${base(orgA)}/lots/${lot}/satellite/analyses`).set(as(ADMIN)).send({ operation_id: op }).expect(201)).body;
    expect(a.requested).toBe(2);
    expect(a.skipped).toBe(1);
    expect(a.results.find((r: { plot_code: string }) => r.plot_code === 'LS-SIN')).toMatchObject({ outcome: 'SKIPPED', code: 'GEOMETRY_UNSUPPORTED' });
    // Repetir la misma operación no crea otros encargos; una nueva operación ve los que ya están en curso.
    const b = (await http().post(`${base(orgA)}/lots/${lot}/satellite/analyses`).set(as(ADMIN)).send({ operation_id: op }).expect(201)).body;
    expect(b.results.filter((r: { outcome: string }) => r.outcome === 'REQUESTED')).toHaveLength(0);
    const c = (await http().post(`${base(orgA)}/lots/${lot}/satellite/analyses`).set(as(ADMIN)).send({ operation_id: randomUUID() }).expect(201)).body;
    expect(c.results.filter((r: { outcome: string }) => r.outcome === 'ALREADY_IN_PROGRESS')).toHaveLength(2);
    const trabajos = await h.db.selectFrom('satellite_jobs').select(['plot_id']).where('organization_id', '=', orgA).execute();
    expect(trabajos).toHaveLength(2);
    const auditados = await h.db.selectFrom('audit_logs').select('id').where('organization_id', '=', orgA).where('action', '=', 'satellite.request').where('result', '=', 'SUCCESS').execute();
    expect(auditados).toHaveLength(2);
    const e = (await http().get(`${base(orgA)}/lots/${lot}/satellite`).set(as(ADMIN)).expect(200)).body;
    expect(e.summary).toMatchObject({ in_progress: 2, not_evaluated: 1 });
    expect(e.plots.find((p: { plot_code: string }) => p.plot_code === 'LS-A').latest.status).toBe('REQUESTED');
  });

  it('la auditoría ve el estado pero no puede encargar; otra organización no ve el lote', async () => {
    const e = (await http().get(`${base(orgA)}/lots/${lot}/satellite`).set(as(AUD)).expect(200)).body;
    expect(e.can_request).toBe(false);
    expect((await http().post(`${base(orgA)}/lots/${lot}/satellite/analyses`).set(as(AUD)).send({ operation_id: randomUUID() })).status).toBe(403);
    expect((await http().get(`${base(orgB)}/lots/${lot}/satellite`).set(as(ADMIN_B))).status).toBe(404);
    expect((await http().post(`${base(orgB)}/lots/${lot}/satellite/analyses`).set(as(ADMIN_B)).send({ operation_id: randomUUID() })).status).toBe(404);
  });
});
