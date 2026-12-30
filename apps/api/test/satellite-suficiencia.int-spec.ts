import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// SAT-07 F1: suficiencia de la evidencia satelital (PostgreSQL real, resultados insertados como los deja el corredor; ninguno es de un proveedor real).
// Se acredita: la cobertura declarada no se toca, la decisión exige motivo y persona distinta de quien encargó, es inmutable y encadenada,
// el ensayo/sintético no se evalúa, el tenant está aislado y una geometría nueva deja la evaluación vencida sin reescribirla.
describeDb('SAT-07 F1 suficiencia de evidencia satelital', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA: string;
  let orgB: string;
  let plot: string;
  let versionId: string;
  const ADMIN = 'admin-a@test.local';
  const E1 = 'eudr1@test.local';
  const AUD = 'auditor@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;

  async function join(o: string, email: string, role: string, admin = ADMIN) {
    const inv = await http().post(`${base(o)}/invitations`).set(as(admin)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: email.split('@')[0], password: PASSWORD }).expect(200);
    await h.login(email);
  }
  async function resultado(over: { synthetic?: boolean; scope?: 'OPERATIONAL' | 'LOCAL_TRIAL'; coverage?: string; indicators?: Record<string, unknown> } = {}) {
    const uid = (await h.db.selectFrom('users').select('id').where('email', '=', ADMIN).executeTakeFirstOrThrow()).id;
    const v = await h.db.selectFrom('plot_versions').select(['geometry_hash', 'geometry_type']).where('id', '=', versionId).executeTakeFirstOrThrow();
    const synthetic = over.synthetic ?? false;
    const job = randomUUID();
    await h.db.insertInto('satellite_jobs').values({
      id: job, organization_id: orgA, plot_id: plot, plot_version_id: versionId, geometry_hash: v.geometry_hash!, geometry_type: v.geometry_type as 'POINT',
      provider_code: synthetic ? 'FIXTURE_SYNTHETIC' : 'WHISP', provider_kind: synthetic ? 'SYNTHETIC_FIXTURE' : 'EXTERNAL_HTTP', adapter_contract_version: 'TL_SAT_ADAPTER 0.1.0',
      operation: 'FOREST_COVER', request_fingerprint: randomUUID().replace(/-/g, '').padEnd(64, '0'), status: 'COMPLETED', outcome: 'RESULT_AVAILABLE',
      finished_at: new Date(), requested_by: uid, operation_id: randomUUID(), scope: over.scope ?? 'OPERATIONAL',
    } as never).execute();
    const res = randomUUID();
    await sql`INSERT INTO satellite_results (id, organization_id, job_id, provider_code, is_synthetic, method, coverage_status, coverage_note, limitations, indicators)
      VALUES (${res}, ${orgA}, ${job}, ${synthetic ? 'FIXTURE_SYNTHETIC' : 'WHISP'}, ${synthetic}, 'metodo de prueba', ${over.coverage ?? 'UNKNOWN'}, 'El proveedor no declara cobertura.', 'Resultado de prueba SAT-07.', ${JSON.stringify(over.indicators ?? {})}::jsonb)`.execute(h.db);
    return res;
  }
  const assess = (res: string, who: string, body: Record<string, unknown> = {}, org = orgA) =>
    http().post(`${base(org)}/satellite/results/${res}/evidence-assessments`).set(as(who)).send({ operation_id: randomUUID(), sufficiency: 'SUFFICIENT', reason: 'Revisado por la persona responsable de EUDR.', ...body });
  const list = async (who = E1) => (await http().get(`${base(orgA)}/plots/${plot}/satellite/evidence-assessments`).set(as(who)).expect(200)).body;

  beforeAll(async () => {
    h = await setupHarness();
    await h.user('super@test.local', 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user('admin-b@test.local');
    const mk = async (name: string, admin: string) =>
      (await http().post('/api/v1/organizations').set(as('super@test.local')).send({ name, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id;
    orgA = await mk('Coop Suficiencia A', ADMIN);
    orgB = await mk('Coop Suficiencia B', 'admin-b@test.local');
    await join(orgA, E1, 'EUDR_MANAGER');
    await join(orgA, AUD, 'AUDITOR');
    const producer = (await http().post(`${base(orgA)}/producers`).set(as(ADMIN)).send({ producer_code: 'SU-1', legal_name: 'Finca Suficiencia' }).expect(201)).body.id;
    plot = (await http().post(`${base(orgA)}/plots`).set(as(ADMIN)).send({ producer_id: producer, plot_code: 'SU-1-P1', crop: 'Cacao' }).expect(201)).body.id;
    await http().post(`${base(orgA)}/plots/${plot}/geometry-versions`).set(as(ADMIN)).send({ expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Point', coordinates: [-80.1601, -0.8479] } }).expect(201);
    versionId = (await h.db.selectFrom('plots').select('current_version_id').where('id', '=', plot).executeTakeFirstOrThrow()).current_version_id!;
  });
  afterAll(async () => { await h?.close(); });

  it('registra la suficiencia sin tocar la cobertura declarada y deja la calculada como no computable', async () => {
    const res = await resultado();
    const r = await assess(res, E1).expect(201);
    expect(r.body.replayed).toBe(false);
    expect(r.body.assessment).toMatchObject({ sufficiency: 'SUFFICIENT', declared_coverage: 'UNKNOWN', computed_coverage: 'NOT_COMPUTABLE', computed_basis: null, current: true });
    const row = await h.db.selectFrom('satellite_results').select(['coverage_status', 'conclusion']).where('id', '=', res).executeTakeFirstOrThrow();
    expect(row).toEqual({ coverage_status: 'UNKNOWN', conclusion: 'NOT_EVALUATED' });
    const l = await list();
    expect(l.assessments.find((a: { id: string }) => a.id === r.body.assessment.id)).toMatchObject({ current: true, stale: false, superseded: false });
    expect(l.can_assess).toBe(true);
  });

  it('una señal desfavorable del proveedor exige reconocerla y justificarla para declarar «Suficiente» (hallazgo 2026-12-30)', async () => {
    const res = await resultado({ indicators: { risk_pcrop: 'more_info_needed', risk_acrop: 'low' } });
    // Sin reconocer la señal: rechazado, con la señal leída tal cual del proveedor.
    const r1 = await assess(res, E1).expect(422);
    expect(r1.body.error.code).toBe('PROVIDER_SIGNAL_NOT_ACKNOWLEDGED');
    expect(JSON.stringify(r1.body.error.details)).toMatch(/more_info_needed/);
    // Reconocida pero con un motivo demasiado corto: rechazado.
    expect((await assess(res, E1, { acknowledge_provider_signal: true, reason: 'Vale así.' }).expect(422)).body.error.code).toBe('PROVIDER_SIGNAL_NOT_ACKNOWLEDGED');
    // «Insuficiente» nunca necesita reconocimiento.
    const res2 = await resultado({ coverage: 'PARTIAL', indicators: { risk_pcrop: 'low' } });
    await assess(res2, E1, { sufficiency: 'INSUFFICIENT', reason: 'Faltan datasets.' }).expect(201);
    // Reconocida y justificada: se registra y queda auditada la señal reconocida.
    const ok = await assess(res, E1, { acknowledge_provider_signal: true, reason: 'Visita de campo del 12/12 con fotos georreferenciadas: cacao bajo sombra, sin tala.' }).expect(201);
    const audit = await h.db.selectFrom('audit_logs').select('after').where('entity_id', '=', ok.body.assessment.id).executeTakeFirstOrThrow();
    expect(audit.after).toMatchObject({ provider_signal_acknowledged: true });
    // Sin señal (risk_pcrop «low», cobertura desconocida) no cambia nada respecto de antes.
    await assess(await resultado({ indicators: { risk_pcrop: 'low' } }), E1).expect(201);
  });

  it('la ficha satelital de la parcela expone el identificador del resultado que se evalúa', async () => {
    const res = await resultado();
    const ficha = (await http().get(`${base(orgA)}/plots/${plot}/satellite`).set(as(ADMIN)).expect(200)).body;
    expect(ficha.jobs.some((j: { result: { id?: string } | null }) => j.result?.id === res)).toBe(true);
  });

  it('exige permiso, motivo y una persona distinta de quien encargó el análisis (con control autorizado)', async () => {
    const res = await resultado();
    await assess(res, AUD).expect(403);
    await assess(res, ADMIN).expect(403).then((r) => expect(r.body.code ?? r.body.error?.code).toBe('SEPARATION_OF_DUTIES'));
    await assess(res, E1, { reason: 'ok' }).expect(400);
    expect((await list(AUD)).can_assess).toBe(false);
    await assess(res, E1).expect(201);
  });

  it('es idempotente por operación y no reutiliza el identificador con otro resultado', async () => {
    const res = await resultado();
    const op = randomUUID();
    const a = await assess(res, E1, { operation_id: op }).expect(201);
    const b = await assess(res, E1, { operation_id: op }).expect(201);
    expect(b.body.replayed).toBe(true);
    expect(b.body.assessment.id).toBe(a.body.assessment.id);
    await assess(await resultado(), E1, { operation_id: op }).expect(409);
  });

  it('corrige con un registro nuevo enlazado y conserva el anterior', async () => {
    const res = await resultado();
    const a = (await assess(res, E1).expect(201)).body.assessment;
    await assess(res, E1).expect(409);
    await assess(res, E1, { supersedes_id: randomUUID() }).expect(409);
    const b = (await assess(res, E1, { sufficiency: 'INSUFFICIENT', reason: 'Falta extensión verificada de los datasets.', supersedes_id: a.id }).expect(201)).body.assessment;
    expect(b.supersedes_id).toBe(a.id);
    const l = (await list()).assessments;
    expect(l.find((x: { id: string }) => x.id === a.id)).toMatchObject({ superseded: true, current: false });
    expect(l.find((x: { id: string }) => x.id === b.id)).toMatchObject({ superseded: false, current: true, sufficiency: 'INSUFFICIENT' });
    // La cadena es lineal: la evaluación sustituida no admite otra sucesora.
    await assess(res, E1, { supersedes_id: a.id }).expect(409);
  });

  it('no evalúa resultados sintéticos ni de ensayo, y las filas son inmutables', async () => {
    await assess(await resultado({ synthetic: true }), E1).expect(422);
    await assess(await resultado({ scope: 'LOCAL_TRIAL' }), E1).expect(422);
    const res = await resultado();
    const a = (await assess(res, E1).expect(201)).body.assessment;
    await expect(sql`UPDATE satellite_evidence_assessments SET reason = 'cambiada' WHERE id = ${a.id}`.execute(h.db)).rejects.toThrow(/append-only/);
    await expect(sql`DELETE FROM satellite_evidence_assessments WHERE id = ${a.id}`.execute(h.db)).rejects.toThrow(/append-only/);
  });

  it('aísla el tenant: otra organización no ve ni evalúa el resultado', async () => {
    const res = await resultado();
    await assess(res, 'admin-b@test.local', {}, orgB).expect(404);
    await assess(res, 'admin-b@test.local').expect(404);
  });

  it('una geometría nueva deja la evaluación vencida sin reescribirla', async () => {
    const res = await resultado();
    const a = (await assess(res, E1).expect(201)).body.assessment;
    await http().post(`${base(orgA)}/plots/${plot}/geometry-versions`).set(as(ADMIN)).send({ expected_version: 2, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Point', coordinates: [-80.1701, -0.8579] } }).expect(201);
    const row = (await list()).assessments.find((x: { id: string }) => x.id === a.id);
    expect(row).toMatchObject({ stale: true, current: false, sufficiency: 'SUFFICIENT' });
  });
});
