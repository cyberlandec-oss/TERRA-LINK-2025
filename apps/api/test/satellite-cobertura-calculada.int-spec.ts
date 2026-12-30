import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// SAT-07 F4 (PostgreSQL/PostGIS reales; ningún proveedor real): la cobertura calculada solo existe con criterio y extensiones verificadas por la plataforma, nada se siembra,
// las evaluaciones guardan el cálculo con el que se hicieron y las extensiones son append-only.
describeDb('SAT-07 F4 cobertura calculada', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA: string;
  let orgB: string;
  let plot: string;
  let versionId: string;
  const ADMIN = 'admin-a@test.local';
  const E1 = 'eudr1@test.local';
  const SUPER = 'super@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  const hoy = new Date().toISOString().slice(0, 10);
  const caja = (x0: number, y0: number, x1: number, y1: number) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
  const CUBRE = caja(-81, -2, -79, 0);
  const LEJOS = caja(10, 10, 11, 11);

  async function join(o: string, email: string, role: string) {
    const inv = await http().post(`${base(o)}/invitations`).set(as(ADMIN)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: email.split('@')[0], password: PASSWORD }).expect(200);
    await h.login(email);
  }
  async function resultado(indicators: Record<string, unknown>) {
    const uid = (await h.db.selectFrom('users').select('id').where('email', '=', ADMIN).executeTakeFirstOrThrow()).id;
    const v = await h.db.selectFrom('plot_versions').select(['geometry_hash', 'geometry_type']).where('id', '=', versionId).executeTakeFirstOrThrow();
    const job = randomUUID();
    await h.db.insertInto('satellite_jobs').values({
      id: job, organization_id: orgA, plot_id: plot, plot_version_id: versionId, geometry_hash: v.geometry_hash!, geometry_type: v.geometry_type as 'POINT',
      provider_code: 'WHISP', provider_kind: 'EXTERNAL_HTTP', adapter_contract_version: 'TL_SAT_ADAPTER 0.1.0', operation: 'FOREST_COVER',
      request_fingerprint: randomUUID().replace(/-/g, '').padEnd(64, '0'), status: 'COMPLETED', outcome: 'RESULT_AVAILABLE', finished_at: new Date(), requested_by: uid, operation_id: randomUUID(), scope: 'OPERATIONAL',
    } as never).execute();
    const res = randomUUID();
    await sql`INSERT INTO satellite_results (id, organization_id, job_id, provider_code, is_synthetic, method, coverage_status, coverage_note, limitations, indicators, analysis_date)
      VALUES (${res}, ${orgA}, ${job}, 'WHISP', false, 'metodo de prueba', 'UNKNOWN', 'El proveedor no declara cobertura.', 'Resultado de prueba SAT-07 F4.', ${JSON.stringify(indicators)}::jsonb, now())`.execute(h.db);
    return res;
  }
  const calc = async (res: string) => (await http().get(`${base(orgA)}/satellite/results/${res}/computed-coverage`).set(as(E1)).expect(200)).body;
  const extent = (key: string, geo: object, over: Record<string, unknown> = {}) => http().post('/api/v1/platform/satellite/dataset-extents').set(as(SUPER)).send({
    operation_id: randomUUID(), provider_code: 'WHISP', dataset_key: key, dataset_name: `Dataset ${key} de prueba`, extent_geojson: geo, period_start: '2000-01-01', period_end: '2099-12-31',
    source_url: 'https://example.org/fuente-de-prueba', source_note: 'Extensión de PRUEBA verificada contra una fuente sintética del ensayo.', ...over });
  const criterio = (over: Record<string, unknown> = {}) => http().post('/api/v1/platform/satellite/coverage-criteria').set(as(SUPER)).send({
    operation_id: randomUUID(), provider_code: 'WHISP', version: '1.0.0', required_datasets: ['GFC', 'TMF'], period_from: '2020-12-31', reason: 'Criterio de prueba SAT-07 F4.', ...over });
  const asses = (res: string, body: Record<string, unknown> = {}) => http().post(`${base(orgA)}/satellite/results/${res}/evidence-assessments`).set(as(E1)).send({ operation_id: randomUUID(), sufficiency: 'SUFFICIENT', reason: 'Evaluación de prueba SAT-07 F4.', ...body });
  const IND = { GFC_loss_year_2021: 0, TMF_def_2022: 0.1 };

  beforeAll(async () => {
    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user('admin-b@test.local');
    const mk = async (name: string, admin: string) =>
      (await http().post('/api/v1/organizations').set(as(SUPER)).send({ name, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id;
    orgA = await mk('Coop Cobertura A', ADMIN);
    orgB = await mk('Coop Cobertura B', 'admin-b@test.local');
    await join(orgA, E1, 'EUDR_MANAGER');
    const producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'CC-1', legal_name: 'Finca Cobertura' }).expect(201)).body.id;
    plot = (await http().post(`${base(orgA)}/plots`).set(as(ADMIN)).send({ producer_id: producer, plot_code: 'CC-1-P1', crop: 'Cacao' }).expect(201)).body.id;
    await http().post(`${base(orgA)}/plots/${plot}/geometry-versions`).set(as(ADMIN)).send({ expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Point', coordinates: [-80.1601, -0.8479] } }).expect(201);
    versionId = (await h.db.selectFrom('plots').select('current_version_id').where('id', '=', plot).executeTakeFirstOrThrow()).current_version_id!;
  });
  afterAll(async () => { await h?.close(); });

  it('nada está sembrado: sin criterio ni extensiones el cálculo es NOT_COMPUTABLE y la evaluación lo guarda así, sin base', async () => {
    expect((await sql<{ n: string }>`SELECT (SELECT count(*) FROM satellite_dataset_extents) + (SELECT count(*) FROM satellite_coverage_criteria) AS n`.execute(h.db)).rows[0].n).toBe('0');
    const res = await resultado(IND);
    expect(await calc(res)).toMatchObject({ computed_coverage: 'NOT_COMPUTABLE', basis: null, criterion_version: null });
    const a = (await asses(res).expect(201)).body.assessment;
    expect(a).toMatchObject({ computed_coverage: 'NOT_COMPUTABLE', computed_basis: null });
  });

  it('solo la plataforma verifica extensiones y define criterios (con control autorizado)', async () => {
    await extent('DENEGADO', CUBRE).set(as(ADMIN)).expect(403);
    await criterio({ version: '9.9.9' }).set(as(E1)).expect(403);
    await http().get('/api/v1/platform/satellite/dataset-extents').set(as(ADMIN)).expect(403);
    await http().get('/api/v1/platform/satellite/coverage-criteria').set(as(SUPER)).expect(200);
  });

  it('criterio sin extensiones, luego una extensión y luego la otra: NOT_COMPUTABLE hasta que todo lo exigido está verificado; entonces FULL con base trazable', async () => {
    const res = await resultado(IND);
    await criterio().expect(201);
    expect((await calc(res)).computed_coverage).toBe('NOT_COMPUTABLE');
    await extent('GFC', CUBRE).expect(201);
    const parcial = await calc(res);
    expect(parcial.computed_coverage).toBe('NOT_COMPUTABLE');                       // falta TMF: no se afirma cobertura ni su ausencia
    expect(parcial.datasets.find((d: { dataset_key: string }) => d.dataset_key === 'TMF').check).toBe('NO_EXTENT');
    const tmf = (await extent('TMF', CUBRE).expect(201)).body.extent.id;
    const full = await calc(res);
    expect(full).toMatchObject({ computed_coverage: 'FULL', criterion_version: '1.0.0' });
    expect(full.basis).toMatch(/^criterio 1\.0\.0; extensiones /);
    const a = (await asses(res).expect(201)).body.assessment;
    expect(a).toMatchObject({ computed_coverage: 'FULL', declared_coverage: 'UNKNOWN', sufficiency: 'SUFFICIENT' });   // calculada ≠ declarada
    expect((await h.db.selectFrom('satellite_results').select('coverage_status').where('id', '=', res).executeTakeFirstOrThrow()).coverage_status).toBe('UNKNOWN');

    // Una extensión corregida cambia el cálculo FUTURO; la evaluación ya hecha conserva el suyo.
    await extent('TMF', LEJOS, { supersedes_id: tmf }).expect(201);
    expect(await calc(res)).toMatchObject({ computed_coverage: 'PARTIAL' });
    const guardada = await h.db.selectFrom('satellite_evidence_assessments').select(['computed_coverage']).where('id', '=', a.id).executeTakeFirstOrThrow();
    expect(guardada.computed_coverage).toBe('FULL');
  });

  it('periodo insuficiente, dataset sin valores y retiro de un dataset', async () => {
    const res = await resultado(IND);
    const vigente = (await http().get('/api/v1/platform/satellite/dataset-extents?provider_code=WHISP').set(as(SUPER)).expect(200)).body.extents.find((e: { dataset_key: string; current: boolean }) => e.dataset_key === 'GFC' && e.current);
    await extent('GFC', CUBRE, { period_end: '2020-06-30', supersedes_id: vigente.id }).expect(201);
    expect((await calc(res)).datasets.find((d: { dataset_key: string }) => d.dataset_key === 'GFC').check).toBe('PERIOD_NOT_COVERED');
    const sinTmf = await resultado({ GFC_loss_year_2021: 0 });
    expect((await calc(sinTmf)).datasets.find((d: { dataset_key: string }) => d.dataset_key === 'TMF').check).toBeDefined();
    const g2 = (await http().get('/api/v1/platform/satellite/dataset-extents?provider_code=WHISP').set(as(SUPER)).expect(200)).body.extents.find((e: { dataset_key: string; current: boolean }) => e.dataset_key === 'GFC' && e.current);
    await extent('GFC', CUBRE, { retired: true, supersedes_id: g2.id }).expect(201);
    expect((await calc(res)).datasets.find((d: { dataset_key: string }) => d.dataset_key === 'GFC').check).toBe('NO_EXTENT');   // retirado: deja de contar
    expect((await calc(res)).computed_coverage).toBe('NOT_COMPUTABLE');
  });

  it('validaciones: sustitución obligatoria, geometría válida, fuente https, idempotencia y filas inmutables', async () => {
    await extent('GFC', CUBRE).expect(409);                                            // ya hay vigente: falta supersedes_id
    await extent('NUEVO', { type: 'Point', coordinates: [0, 0] }).expect(422);       // no es Polygon/MultiPolygon
    await extent('NUEVO', { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]] }).expect(422);   // autointersección
    await extent('NUEVO', CUBRE, { source_url: 'http://sin-https.example' }).expect(400);
    await extent('NUEVO', CUBRE, { period_start: '2030-01-01', period_end: '2020-01-01' }).expect(422);
    const op = randomUUID();
    const a = await extent('IDEM', CUBRE, { operation_id: op }).expect(201);
    const b = await extent('IDEM', CUBRE, { operation_id: op }).expect(201);
    expect(b.body.replayed).toBe(true);
    expect(b.body.extent.id).toBe(a.body.extent.id);
    await criterio().expect(409);                                                      // misma versión
    await criterio({ version: '1.0.1' }).expect(409);                                  // ya hay vigente: falta supersedes_id
    await expect(sql`UPDATE satellite_dataset_extents SET source_note = 'cambiada de otra manera' WHERE id = ${a.body.extent.id}`.execute(h.db)).rejects.toThrow(/append-only/);
    await expect(sql`DELETE FROM satellite_coverage_criteria`.execute(h.db)).rejects.toThrow(/append-only/);
  });

  it('el cálculo respeta el tenant: otra organización no lo consulta', async () => {
    const res = await resultado(IND);
    await http().get(`${base(orgB)}/satellite/results/${res}/computed-coverage`).set(as('admin-b@test.local')).expect(404);
    await http().get(`${base(orgA)}/satellite/results/${res}/computed-coverage`).set(as(E1)).expect(200);
    expect(hoy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
