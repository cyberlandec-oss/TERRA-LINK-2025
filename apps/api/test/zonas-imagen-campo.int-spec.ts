import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { describeDb, setupHarness, PASSWORD } from './helpers';
import { FieldImageryRunner, zoneBounds } from '../src/field-imagery/field-imagery';

// D-59 §5: zonas de imagen para la PWA de campo preparadas desde la web.
describeDb('Zonas de imagen de campo: permisos, aislamiento, cálculo y corredor', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>; let org: string; let other: string; let plot: string;
  const SUPER = 'super-zonas@test.local'; const ADMIN = 'admin-zonas@test.local'; const TECH = 'tecnico-zonas@test.local'; const AUD = 'auditor-zonas@test.local'; const OTHER = 'admin-otra-zonas@test.local';
  const base = (o = org) => `/api/v1/organizations/${o}/field-imagery/zones`;
  async function join(o: string, by: string, email: string, role: string) {
    const inv = (await h.http().post(`/api/v1/organizations/${o}/invitations`).set(h.as(by)).send({ email, role_code: role }).expect(201)).body;
    await h.http().post('/api/v1/invitations/accept').send({ token: inv.token, first_name: 'Zona', last_name: 'Prueba', password: PASSWORD }).expect(200); await h.login(email);
  }
  const square = (lon: number, lat: number, d: number) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });
  beforeAll(async () => {
    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN'); await h.login(SUPER);
    org = (await h.http().post('/api/v1/organizations').set(h.as(SUPER)).send({ name: 'Zonas sintéticas', organization_type: 'COOPERATIVE', country: 'EC' }).expect(201)).body.id;
    other = (await h.http().post('/api/v1/organizations').set(h.as(SUPER)).send({ name: 'Otra organización zonas', organization_type: 'COOPERATIVE', country: 'EC' }).expect(201)).body.id;
    await join(org, SUPER, ADMIN, 'ORG_ADMIN'); await join(org, ADMIN, TECH, 'FIELD_TECHNICIAN'); await join(org, ADMIN, AUD, 'AUDITOR'); await join(other, SUPER, OTHER, 'ORG_ADMIN');
    const producer = (await h.http().post(`/api/v1/organizations/${org}/producers`).set(h.as(ADMIN)).send({ producer_code: 'ZN-1', legal_name: 'Finca zonas' }).expect(201)).body.id;
    plot = (await h.http().post(`/api/v1/organizations/${org}/plots`).set(h.as(ADMIN)).send({ producer_id: producer, plot_code: 'ZN-PAR', crop: 'Cacao' }).expect(201)).body.id;
    await h.http().post(`/api/v1/organizations/${org}/plots/${plot}/geometry-versions`).set(h.as(ADMIN)).send({ expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: square(-80.26, -0.87, 0.004), area_declared_ha: 1 }).expect(201);
  });
  afterAll(async () => h?.close());

  it('rectángulo con margen y tamaño mínimo; rechaza lo que supera 0,1°', () => {
    expect(zoneBounds([-80.26, -0.87, -80.256, -0.866])).toEqual([-80.265, -0.875, -80.251, -0.861]);
    expect(zoneBounds([-80.26, -0.87, -80.26, -0.87])).toEqual([-80.265, -0.875, -80.255, -0.865]);
    expect(zoneBounds([-80.3, -0.9, -80.2, -0.85])).toBeNull();
  });

  it('solo ORG_ADMIN prepara; campo ve solo las listas; otra organización no ve nada', async () => {
    const z = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Zona finca', plot_ids: [plot] }).expect(201)).body;
    expect(z).toMatchObject({ status: 'QUEUED', source_plot_count: 1, bounds: [-80.265, -0.875, -80.251, -0.861] });
    await h.http().post(base()).set(h.as(TECH)).send({ name: 'No', plot_ids: [plot] }).expect(403);
    await h.http().get(base()).set(h.as(AUD)).expect(403);
    expect((await h.http().get(base()).set(h.as(TECH)).expect(200)).body.items).toEqual([]); // aún en cola: no se ofrece al campo
    await h.http().get(`${base()}/${z.id}`).set(h.as(OTHER)).expect(404);
    await h.http().post(base(other)).set(h.as(OTHER)).send({ name: 'Ajena', plot_ids: [plot] }).expect(422); // la parcela de otra organización no existe allí
    const audit = await sql<{ n: string }>`SELECT count(*) n FROM audit_logs WHERE organization_id = ${org} AND action = 'field_imagery.zone.request'`.execute(h.db);
    expect(Number(audit.rows[0].n)).toBeGreaterThanOrEqual(1);
  });

  it('valida origen, tamaño y fecha', async () => {
    await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Ambos', plot_ids: [plot], bbox: [-80.26, -0.87, -80.25, -0.86] }).expect(422);
    expect((await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Grande', bbox: [-80.4, -0.9, -80.2, -0.8] }).expect(422)).body.error.code).toBe('ZONE_TOO_LARGE');
    await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Futuro', bbox: [-80.26, -0.87, -80.25, -0.86], until: '2999-01-01' }).expect(422);
    await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Inexistente', plot_ids: [randomUUID()] }).expect(422);
    const manual = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Manual', bbox: [-80.27, -0.88, -80.24, -0.85] }).expect(201)).body;
    expect(manual.bounds).toEqual([-80.27, -0.88, -80.24, -0.85]);
  });

  it('corredor: lista para descargar, error definitivo y reintento cuando el servicio no responde', async () => {
    await sql`UPDATE field_imagery_zones SET status = 'WITHDRAWN' WHERE organization_id = ${org} AND status = 'QUEUED'`.execute(h.db);
    const ok = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Lista', plot_ids: [plot] }).expect(201)).body;
    const sha = 'a'.repeat(64);
    const fake = (async (_url: string, init: { body: string }) => {
      const req = JSON.parse(init.body) as { id: string; bbox: number[]; until: string };
      expect(Object.keys(req).sort()).toEqual(['bbox', 'id', 'until']); // solo rectángulo, fecha e identificador: ninguna identidad
      return new Response(JSON.stringify({ id: req.id, bounds: req.bbox, acquired_at: '2025-09-25T15:53:39Z', source: 'Sentinel-2 (prueba)', license: 'Prueba', resolution_m: 10, sha256: sha, image_url: `/offline/${req.id}.png`, bytes: 1234, synthetic: false }));
    }) as unknown as typeof fetch;
    expect(await new FieldImageryRunner(h.db, { fetch: fake }).runOnce()).toMatchObject({ claimed: 1, ready: 1 });
    const field = (await h.http().get(base()).set(h.as(TECH)).expect(200)).body.items;
    expect(field).toHaveLength(1); expect(field[0]).toMatchObject({ id: ok.id, status: 'READY', package: { sha256: sha, image_url: `/offline/${ok.id}.png` } });
    expect(field[0].error_code).toBeUndefined(); // el campo no ve datos internos

    const cloudy = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Nublada', plot_ids: [plot] }).expect(201)).body;
    await new FieldImageryRunner(h.db, { fetch: (async () => new Response(JSON.stringify({ error: 'NO_CLEAR_SCENE' }), { status: 422 })) as unknown as typeof fetch }).runOnce();
    expect((await h.http().get(`${base()}/${cloudy.id}`).set(h.as(ADMIN)).expect(200)).body).toMatchObject({ status: 'FAILED', error_code: 'NO_CLEAR_SCENE' });

    const down = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Sin servicio', plot_ids: [plot] }).expect(201)).body;
    const broken = new FieldImageryRunner(h.db, { fetch: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch, backoffMs: 0 });
    await broken.runOnce();
    expect((await h.http().get(`${base()}/${down.id}`).set(h.as(ADMIN)).expect(200)).body).toMatchObject({ status: 'QUEUED', attempts: 1, error_code: 'SERVICE_UNAVAILABLE' });
    await broken.runOnce(); await broken.runOnce();
    expect((await h.http().get(`${base()}/${down.id}`).set(h.as(ADMIN)).expect(200)).body).toMatchObject({ status: 'FAILED', attempts: 3 });

    const bad = (await h.http().post(base()).set(h.as(ADMIN)).send({ name: 'Metadatos falsos', plot_ids: [plot] }).expect(201)).body;
    await new FieldImageryRunner(h.db, { fetch: (async () => new Response(JSON.stringify({ id: bad.id, image_url: '/offline/otra.png', sha256: sha, bytes: 1, acquired_at: 'x', bounds: [] }))) as unknown as typeof fetch }).runOnce();
    expect((await h.http().get(`${base()}/${bad.id}`).set(h.as(ADMIN)).expect(200)).body).toMatchObject({ status: 'FAILED', error_code: 'PACKAGE_INVALID' });
  });

  it('retirar deja de ofrecerla al campo y conserva el registro', async () => {
    const ready = (await h.http().get(base()).set(h.as(TECH)).expect(200)).body.items[0];
    await h.http().post(`${base()}/${ready.id}/withdraw`).set(h.as(TECH)).send({ reason: 'No autorizado' }).expect(403);
    expect((await h.http().post(`${base()}/${ready.id}/withdraw`).set(h.as(ADMIN)).send({ reason: 'Zona reemplazada' }).expect(200)).body).toMatchObject({ status: 'WITHDRAWN', withdraw_reason: 'Zona reemplazada' });
    expect((await h.http().get(base()).set(h.as(TECH)).expect(200)).body.items).toEqual([]);
    await h.http().post(`${base()}/${ready.id}/withdraw`).set(h.as(ADMIN)).send({ reason: 'Otra vez' }).expect(409);
  });
});
