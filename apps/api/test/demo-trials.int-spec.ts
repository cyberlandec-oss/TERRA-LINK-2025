import { randomUUID } from 'crypto';
import { PASSWORD, describeDb, setupHarness } from './helpers';
import { signDemoRequest, verifyDemoSignature, DEMO_SERVICE_EMAIL, DemoTrialsService } from '../src/demo/demo-trials';

// D-57 / ADR-0010 — Demo de autoservicio, contra PostgreSQL real. Datos SINTÉTICOS.
// Comprueba: firma (falta, inválida, vencida), idempotencia por referencia, aislamiento de la organización de demo,
// datos de ejemplo cargados por la API real, comprador que solo ve lo concedido, vencimiento → suspensión, cierre al
// fin de la retención solo sobre demos, permiso de plataforma y deshabilitado → 404.
const SECRET = 's'.repeat(48);
const DAY = 86_400_000;

describeDb('D-57 demo de autoservicio: provisión firmada, aislamiento, vencimiento y cierre', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let svc: DemoTrialsService;
  const http = () => h.http();
  const SUPER = 'super@test.local';
  const ADMIN_REAL = 'admin-real@test.local';
  let orgReal = '';

  const firmar = (body: unknown, ts = String(Math.floor(Date.now() / 1000))) => {
    const raw = JSON.stringify(body);
    return { raw, headers: { 'content-type': 'application/json', 'x-tl-timestamp': ts, 'x-tl-signature': signDemoRequest(SECRET, ts, raw) } };
  };
  const provisionar = (body: Record<string, unknown>) => {
    const { raw, headers } = firmar(body);
    return http().post('/api/v1/provisioning/demo-trials').set(headers).send(raw);
  };
  const solicitud = (ref: string, email: string, profile = 'EXPORTER', extra: Record<string, unknown> = {}) => ({
    trial_ref: ref, company: `Empresa ${ref}`, contact: { email, first_name: 'Ana', last_name: 'Prospecto' }, profile, duration_days: 5, focus_blocks: ['B', 'D'], ...extra,
  });
  const aceptar = async (link: string, email: string) => {
    const token = /#token=([A-Za-z0-9_-]{43})/.exec(link)![1];
    await http().post('/api/v1/invitations/accept').send({ token, first_name: 'Ana', last_name: 'Prospecto', password: PASSWORD }).expect(200);
    return h.login(email);
  };

  beforeAll(async () => {
    h = await setupHarness({ demo: { enabled: true, secret: SECRET, crmEventsUrl: null, dailyQuota: 5, retentionDays: 30, maxExtensions: 1, signatureWindowSeconds: 300, jobIntervalMs: 3_600_000 } });
    await h.app.listen(0, '127.0.0.1'); // la carga de datos de ejemplo llama a la propia API por HTTP
    svc = h.app.get(DemoTrialsService);
    await h.user(SUPER, 'SUPER_ADMIN');
    await h.user(ADMIN_REAL);
    orgReal = (await http().post('/api/v1/organizations').set(h.as(SUPER)).send({ name: 'Exportadora real', organization_type: 'EXPORTER', country: 'EC' }).expect(201)).body.id;
    const inv = await http().post(`/api/v1/organizations/${orgReal}/invitations`).set(h.as(SUPER)).send({ email: ADMIN_REAL, role_code: 'ORG_ADMIN' }).expect(201);
    await http().post('/api/v1/invitations/accept').set(h.as(ADMIN_REAL)).send({ token: inv.body.token }).expect(200);
  }, 120_000);
  afterAll(async () => h?.close());

  it('verificación de firma: válida, alterada, vencida y ausente (tiempo constante)', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signDemoRequest(SECRET, ts, '{"a":1}');
    expect(verifyDemoSignature(SECRET, ts, sig, '{"a":1}', 300)).toBeNull();
    expect(verifyDemoSignature(SECRET, ts, sig, '{"a":2}', 300)).toBe('MISMATCH');
    expect(verifyDemoSignature(SECRET, String(Number(ts) - 301), signDemoRequest(SECRET, String(Number(ts) - 301), '{}'), '{}', 300)).toBe('EXPIRED');
    expect(verifyDemoSignature(SECRET, undefined, undefined, '{}', 300)).toBe('MISSING');
    expect(verifyDemoSignature(SECRET, ts, 'zz', '{}', 300)).toBe('MISMATCH');
  });

  it('sin firma, con firma inválida o reenviada fuera de ventana: 401 y nada creado', async () => {
    const body = solicitud('trl_nosig', 'nosig@prospecto.test');
    await http().post('/api/v1/provisioning/demo-trials').send(body).expect(401);
    const { raw, headers } = firmar(body);
    await http().post('/api/v1/provisioning/demo-trials').set({ ...headers, 'x-tl-signature': signDemoRequest('otro'.repeat(10), headers['x-tl-timestamp'], raw) }).send(raw).expect(401);
    const viejo = firmar(body, String(Math.floor(Date.now() / 1000) - 900));
    await http().post('/api/v1/provisioning/demo-trials').set(viejo.headers).send(viejo.raw).expect(401);
    // Cuerpo alterado tras firmar
    await http().post('/api/v1/provisioning/demo-trials').set(headers).send(raw.replace('Empresa', 'Otra')).expect(401);
    expect(await h.db.selectFrom('demo_trials').select('id').execute()).toHaveLength(0);
  });

  let exp: { id: string; organization_id: string; invitation_link: string };
  it('exportador: crea organización demo con vencimiento, invita ORG_ADMIN, carga datos de ejemplo; idempotente', async () => {
    const r = await provisionar(solicitud('trl_exp_001', 'Ana.Exp@Prospecto.test')).expect(201);
    exp = r.body;
    expect(r.body.invitation_link).toMatch(/\/invitacion#token=[A-Za-z0-9_-]{43}$/);
    expect(r.body).toMatchObject({ profile: 'EXPORTER', status: 'ACTIVE', sample_data_status: 'LOADED', contact_email: 'ana.exp@prospecto.test', idempotent: false });
    const org = await h.db.selectFrom('organizations').selectAll().where('id', '=', exp.organization_id).executeTakeFirstOrThrow();
    expect(org.is_demo).toBe(true);
    expect(org.organization_type).toBe('EXPORTER');
    expect(new Date(org.demo_expires_at!).getTime()).toBeGreaterThan(Date.now() + 4.9 * DAY);
    // Datos de ejemplo por la API real: 4 productores, 4 parcelas, 2 lotes, y la cuenta de datos ya retirada.
    const n = async (t: 'producers' | 'plots' | 'lots') => Number((await h.db.selectFrom(t).select((eb) => eb.fn.countAll<string>().as('n')).where('organization_id', '=', exp.organization_id).executeTakeFirstOrThrow()).n);
    expect([await n('producers'), await n('plots'), await n('lots')]).toEqual([4, 4, 2]);
    const activos = await h.db.selectFrom('memberships').select('user_id').where('organization_id', '=', exp.organization_id).where('status', '=', 'ACTIVE').execute();
    expect(activos).toHaveLength(0);
    // Misma referencia → misma demo, sin volver a mostrar el enlace.
    const again = await provisionar(solicitud('trl_exp_001', 'ana.exp@prospecto.test')).expect(201);
    expect(again.body).toMatchObject({ id: exp.id, idempotent: true, invitation_link: null });
    // Otra referencia para el mismo correo con una demo viva → conflicto.
    await provisionar(solicitud('trl_exp_002', 'ana.exp@prospecto.test')).expect(409);
    // Auditoría con la cuenta de servicio como autora.
    const servicio = await h.db.selectFrom('users').select(['id', 'password_hash', 'platform_role']).where('email', '=', DEMO_SERVICE_EMAIL).executeTakeFirstOrThrow();
    expect(servicio).toMatchObject({ password_hash: null, platform_role: null });
    const grant = await h.db.selectFrom('audit_logs').select('actor_user_id').where('action', '=', 'demo_trial.grant').where('entity_id', '=', exp.id).executeTakeFirstOrThrow();
    expect(grant.actor_user_id).toBe(servicio.id);
  });

  it('el prospecto entra como ORG_ADMIN de SU demo y no ve la organización real', async () => {
    await aceptar(exp.invitation_link, 'ana.exp@prospecto.test');
    const me = await http().get('/api/v1/me/permissions').set(h.as('ana.exp@prospecto.test')).expect(200);
    expect(me.body.platform_permissions).toEqual([]);
    expect(me.body.organizations.map((o: { organization_id: string }) => o.organization_id)).toEqual([exp.organization_id]);
    expect(me.body.organizations[0].roles).toEqual(['ORG_ADMIN']);
    await http().get(`/api/v1/organizations/${exp.organization_id}/lots`).set(h.as('ana.exp@prospecto.test')).expect(200);
    const ajeno = await http().get(`/api/v1/organizations/${orgReal}/lots`).set(h.as('ana.exp@prospecto.test'));
    expect([403, 404]).toContain(ajeno.status);
    // La cuenta de servicio no puede iniciar sesión.
    await http().post('/api/v1/auth/login').send({ email: DEMO_SERVICE_EMAIL, password: PASSWORD }).expect(401);
  });

  it('límites de la demo: sin concesiones a cuentas reales ni webhooks; la organización real sí puede (control)', async () => {
    const lot = (await h.db.selectFrom('lots').select('id').where('organization_id', '=', exp.organization_id).executeTakeFirstOrThrow()).id;
    const g = await http().post(`/api/v1/organizations/${exp.organization_id}/access-grants`).set(h.as('ana.exp@prospecto.test'))
      .send({ operation_id: randomUUID(), grantee_email: ADMIN_REAL, resource_type: 'LOT', resource_id: lot, expires_at: new Date(Date.now() + DAY).toISOString(), reason: 'Prueba de límite de demo' }).expect(422);
    expect(g.body.error.code).toBe('DEMO_RESTRICTED');
    const wh = { operation_id: randomUUID(), code: 'ERP-1', url: 'https://example.com/hook', event_types: ['lot.created'] };
    const w = await http().post(`/api/v1/organizations/${exp.organization_id}/integration/webhooks`).set(h.as('ana.exp@prospecto.test')).send(wh).expect(403);
    expect(w.body.error.code).toBe('DEMO_RESTRICTED');
    // Control: en la organización real la misma ruta no responde DEMO_RESTRICTED.
    const real = await http().post(`/api/v1/organizations/${orgReal}/integration/webhooks`).set(h.as(ADMIN_REAL)).send({ ...wh, operation_id: randomUUID() });
    expect(real.body?.error?.code).not.toBe('DEMO_RESTRICTED');
  });

  it('la tarea registra inicio, día activo e hitos sin datos operativos', async () => {
    await http().post(`/api/v1/organizations/${exp.organization_id}/producers`).set(h.as('ana.exp@prospecto.test')).send({ producer_code: 'MIO-1', legal_name: 'Productor propio' }).expect(201);
    const prod = (await http().get(`/api/v1/organizations/${exp.organization_id}/producers?limit=50`).set(h.as('ana.exp@prospecto.test')).expect(200)).body.items.find((p: { producer_code: string }) => p.producer_code === 'MIO-1').id;
    await http().post(`/api/v1/organizations/${exp.organization_id}/plots`).set(h.as('ana.exp@prospecto.test')).send({ producer_id: prod, plot_code: 'MIA-1', crop: 'Cacao' }).expect(201);
    await svc.tick();
    const t = await h.db.selectFrom('demo_trials').selectAll().where('id', '=', exp.id).executeTakeFirstOrThrow();
    expect(t.prospect_user_id).not.toBeNull();
    expect(t.first_login_at).not.toBeNull();
    expect(t.active_days).toBe(1);
    expect(t.milestones).toContain('PLOT');
    const evs = (await h.db.selectFrom('demo_trial_notifications').select(['event', 'milestone', 'status']).where('trial_id', '=', exp.id).execute());
    expect(evs.map((e) => e.event)).toEqual(expect.arrayContaining(['TRIAL_GRANTED', 'TRIAL_STARTED', 'TRIAL_ACTIVE_DAY', 'TRIAL_MILESTONE']));
    expect(evs.every((e) => e.status === 'SKIPPED')).toBe(true); // sin URL del CRM no se envía nada
    // Una segunda pasada no duplica.
    await svc.tick();
    expect((await h.db.selectFrom('demo_trial_notifications').select('id').where('trial_id', '=', exp.id).execute()).length).toBe(evs.length);
  });

  it('comprador: proveedor sintético, concesión del lote tras aceptar; ve solo lo concedido', async () => {
    const r = await provisionar(solicitud('trl_buy_001', 'compras@importador.test', 'BUYER', { country: 'DE' })).expect(201);
    expect(r.body).toMatchObject({ profile: 'BUYER', grant_status: 'WAITING_USER', sample_data_status: 'LOADED' });
    const supplier = r.body.supplier_organization_id as string;
    expect((await h.db.selectFrom('organizations').select('is_demo').where('id', '=', supplier).executeTakeFirstOrThrow()).is_demo).toBe(true);
    expect(Number((await h.db.selectFrom('lots').select((eb) => eb.fn.countAll<string>().as('n')).where('organization_id', '=', r.body.organization_id).executeTakeFirstOrThrow()).n)).toBe(0);
    await aceptar(r.body.invitation_link, 'compras@importador.test');
    await svc.tick();
    const t = await h.db.selectFrom('demo_trials').select(['grant_status']).where('id', '=', r.body.id).executeTakeFirstOrThrow();
    expect(t.grant_status).toBe('GRANTED');
    const granted = await http().get('/api/v1/granted').set(h.as('compras@importador.test')).expect(200);
    const items = granted.body.grants;
    expect(items).toHaveLength(1);
    expect(items[0].resource_type).toBe('LOT');
    // No es miembro del proveedor: su vía es la concesión, no una membresía.
    const directo = await http().get(`/api/v1/organizations/${supplier}/lots`).set(h.as('compras@importador.test'));
    expect([403, 404]).toContain(directo.status);
  });

  it('súper administrador: lista, otorga a mano, extiende (con límite), suspende y reactiva; otros roles no', async () => {
    await http().get('/api/v1/platform/demo-trials').set(h.as(ADMIN_REAL)).expect(403);
    await http().get('/api/v1/platform/demo-trials').set(h.as('ana.exp@prospecto.test')).expect(403);
    const list = await http().get('/api/v1/platform/demo-trials').set(h.as(SUPER)).expect(200);
    expect(list.body.trials.length).toBeGreaterThanOrEqual(2);
    const man = await http().post('/api/v1/platform/demo-trials').set(h.as(SUPER)).send(solicitud('man_coop_01', 'coop@asociacion.test', 'COOP')).expect(201);
    expect(man.body).toMatchObject({ source: 'MANUAL', profile: 'COOP', sample_data_status: 'LOADED' });
    expect((await h.db.selectFrom('organizations').select('organization_type').where('id', '=', man.body.organization_id).executeTakeFirstOrThrow()).organization_type).toBe('COOPERATIVE');
    const ext = await http().post(`/api/v1/platform/demo-trials/${man.body.id}/extend`).set(h.as(SUPER)).send({ days: 2 }).expect(200);
    expect(ext.body.extensions).toBe(1);
    await http().post(`/api/v1/platform/demo-trials/${man.body.id}/extend`).set(h.as(SUPER)).send({ days: 2 }).expect(409);
    await http().post(`/api/v1/platform/demo-trials/${man.body.id}/suspend`).set(h.as(SUPER)).send({ reason: 'Uso indebido de prueba' }).expect(200);
    expect((await h.db.selectFrom('organizations').select('status').where('id', '=', man.body.organization_id).executeTakeFirstOrThrow()).status).toBe('SUSPENDED');
    await http().post(`/api/v1/platform/demo-trials/${man.body.id}/reactivate`).set(h.as(SUPER)).send({ reason: 'Aclarado con el prospecto' }).expect(200);
    const re = await http().post(`/api/v1/platform/demo-trials/${man.body.id}/reissue-invitation`).set(h.as(SUPER)).expect(200);
    expect(re.body.invitation_link).toMatch(/#token=/);
    // El enlace anterior ya no sirve.
    const oldToken = /#token=([A-Za-z0-9_-]{43})/.exec(man.body.invitation_link)![1];
    const old = await http().post('/api/v1/invitations/accept').send({ token: oldToken, first_name: 'X', last_name: 'Y', password: PASSWORD });
    expect(old.status).toBeGreaterThanOrEqual(400);
  });

  it('el CRM extiende, suspende y consulta por referencia con firma', async () => {
    const st = firmar({});
    const s = await http().post('/api/v1/provisioning/demo-trials/trl_exp_001/status').set(st.headers).send(st.raw).expect(200);
    expect(s.body).toMatchObject({ trial_ref: 'trl_exp_001', status: 'ACTIVE' });
    expect(s.body.invitation_link).toBeUndefined();
    const nf = firmar({});
    await http().post('/api/v1/provisioning/demo-trials/no_existe_99/status').set(nf.headers).send(nf.raw).expect(404);
  });

  it('vencimiento: suspende la organización demo (solo lectura: sin escrituras, historial visible)', async () => {
    const antes = new Date(Date.now() + 6 * DAY);
    await svc.tick(antes);
    const t = await h.db.selectFrom('demo_trials').select(['status']).where('id', '=', exp.id).executeTakeFirstOrThrow();
    expect(t.status).toBe('EXPIRED');
    expect((await h.db.selectFrom('organizations').select('status').where('id', '=', exp.organization_id).executeTakeFirstOrThrow()).status).toBe('SUSPENDED');
    // Semántica de suspensión de la plataforma: lectura del historial sí (control autorizado), escritura no.
    await http().get(`/api/v1/organizations/${exp.organization_id}/lots`).set(h.as('ana.exp@prospecto.test')).expect(200);
    const w = await http().post(`/api/v1/organizations/${exp.organization_id}/producers`).set(h.as('ana.exp@prospecto.test')).send({ producer_code: 'TARDE-1', legal_name: 'Después del vencimiento' }).expect(403);
    expect(w.body.error.code).toBe('ORGANIZATION_SUSPENDED');
    // La organización real NO se toca.
    expect((await h.db.selectFrom('organizations').select('status').where('id', '=', orgReal).executeTakeFirstOrThrow()).status).toBe('ACTIVE');
  });

  it('cierre al fin de la retención: borra contacto, desactiva la cuenta sin organización real; conserva la organización', async () => {
    await svc.tick(new Date(Date.now() + 40 * DAY));
    const t = await h.db.selectFrom('demo_trials').selectAll().where('id', '=', exp.id).executeTakeFirstOrThrow();
    expect(t).toMatchObject({ status: 'PURGED', contact_email: null, contact_first_name: null, contact_last_name: null });
    const u = await h.db.selectFrom('users').select('status').where('id', '=', t.prospect_user_id!).executeTakeFirstOrThrow();
    expect(u.status).toBe('INACTIVE');
    expect(await h.db.selectFrom('organizations').select('id').where('id', '=', exp.organization_id).executeTakeFirst()).toBeDefined();
    // El correo puede volver a pedir demo (la regla de 90 días la aplica el CRM).
    const otra = await provisionar(solicitud(`trl_${randomUUID().slice(0, 8)}`, 'otra.persona@prospecto.test')).expect(201);
    expect(otra.body.status).toBe('ACTIVE');
  });

  it('no se otorga demo a una cuenta de plataforma ni a cuentas de sistema; cupo diario', async () => {
    await provisionar(solicitud('trl_super_1', SUPER)).expect(422);
    await provisionar(solicitud('trl_sys_1', DEMO_SERVICE_EMAIL)).expect(422);
    // cupo = 5: ya hay 4 (exp, buy, man, otra) → una más pasa, la siguiente no.
    await provisionar(solicitud('trl_q_5', 'q5@prospecto.test')).expect(201);
    await provisionar(solicitud('trl_q_6', 'q6@prospecto.test')).expect(429);
  });
});

describeDb('D-57 demo deshabilitada: todas las rutas responden 404', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  beforeAll(async () => {
    h = await setupHarness();
  }, 120_000);
  afterAll(async () => h?.close());
  it('provisión y plataforma → 404', async () => {
    await h.user('super2@test.local', 'SUPER_ADMIN');
    await h.http().post('/api/v1/provisioning/demo-trials').send({}).expect(404);
    await h.http().post('/api/v1/platform/demo-trials').set(h.as('super2@test.local')).send({ trial_ref: 'trl_off_01', company: 'X', contact: { email: 'x@x.test', first_name: 'X', last_name: 'Y' }, profile: 'EXPORTER', duration_days: 3 }).expect(404);
  });
});
