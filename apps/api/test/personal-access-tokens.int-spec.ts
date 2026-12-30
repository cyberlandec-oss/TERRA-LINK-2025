import { randomUUID } from 'crypto';
import { buildOpenApi } from '../src/bootstrap';
import { hashPat } from '../src/auth/pat';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// A-11 / D-55: tokens personales de acceso de SOLO LECTURA para el conector MCP. PostgreSQL real (base *_test).
// Cada denegación va acompañada de su control autorizado (la misma operación con sesión, o la ruta permitida).

// Lista CERRADA de rutas que un token `mcp:read` alcanza. Si cambia, cambia a sabiendas aquí y en docs/decisiones/A-11.
const ALCANZABLES = new Set([
  'get /api/v1/me',
  'get /api/v1/me/permissions',
  'get /api/v1/organizations',
  'get /api/v1/organizations/{id}',
  'get /api/v1/organizations/{orgId}/my-work',
  'get /api/v1/organizations/{orgId}/lots',
  'get /api/v1/organizations/{orgId}/lots/{id}',
  'get /api/v1/organizations/{orgId}/dd-cases',
  'get /api/v1/organizations/{orgId}/dd-cases/{id}',
  'get /api/v1/organizations/{orgId}/simulations/lots/{lotId}',
  'get /api/v1/organizations/{orgId}/risk/lots',
  'get /api/v1/organizations/{orgId}/risk/lots/{lotId}',
  'get /api/v1/organizations/{orgId}/shipments',
  'get /api/v1/organizations/{orgId}/shipments/{id}',
  'get /api/v1/organizations/{orgId}/shipments/{id}/preflight',
  'get /api/v1/organizations/{orgId}/reports/indicators',
  'get /api/v1/organizations/{orgId}/producers/summary',
  'get /api/v1/organizations/{orgId}/plots',
]);

describeDb('A-11 tokens personales de acceso (solo lectura, PostgreSQL real)', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA: string;
  let orgB: string;
  const ADMIN = 'admin-a@test.local';
  const OTRO = 'admin-b@test.local';
  const api = (o: string) => `/api/v1/organizations/${o}`;
  const http = () => h.http();
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  const crear = async (email: string, body: Record<string, unknown> = { name: 'Claude Desktop' }) =>
    (await http().post('/api/v1/me/access-tokens').set(h.as(email)).send(body).expect(201)).body as { id: string; token: string; token_prefix: string; status: string; expires_at: string };

  beforeAll(async () => {
    h = await setupHarness();
    await h.user('super@test.local', 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user(OTRO);
    const mk = async (name: string, admin: string) =>
      (await http().post('/api/v1/organizations').set(h.as('super@test.local')).send({ name, organization_type: 'ASSOCIATION', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Asociación Tokens A', ADMIN);
    orgB = await mk('Asociación Tokens B', OTRO);
  }, 120_000);
  afterAll(async () => { await h?.close(); });

  it('crear: el secreto se muestra una vez; se guarda solo su huella; la bitácora no lo contiene; listar no lo devuelve', async () => {
    const t = await crear(ADMIN, { name: '  Claude Desktop – portátil ', expires_in_days: 7 });
    expect(t.token).toMatch(/^tlp_[A-Za-z0-9_-]{43}$/);
    expect(t.token.startsWith(t.token_prefix)).toBe(true);
    expect(t.status).toBe('ACTIVE');
    const dias = (new Date(t.expires_at).getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(6.9); expect(dias).toBeLessThanOrEqual(7);
    const fila = await h.db.selectFrom('personal_access_tokens').selectAll().where('id', '=', t.id).executeTakeFirstOrThrow();
    expect(fila.name).toBe('Claude Desktop – portátil');
    expect(fila.token_hash).toBe(hashPat(t.token));
    expect(JSON.stringify(fila)).not.toContain(t.token);
    const audit = await h.db.selectFrom('audit_logs').selectAll().where('entity_id', '=', t.id).execute();
    expect(audit.map((a) => a.action)).toEqual(['access_token.create']);
    expect(JSON.stringify(audit)).not.toContain(t.token);
    expect(JSON.stringify(audit)).not.toContain(fila.token_hash);
    const lista = await http().get('/api/v1/me/access-tokens').set(h.as(ADMIN)).expect(200);
    expect(lista.body.items.map((i: { id: string }) => i.id)).toContain(t.id);
    expect(JSON.stringify(lista.body)).not.toContain(t.token);
    expect(JSON.stringify(lista.body)).not.toContain('token_hash');
    // Cada cuenta ve solo los suyos.
    const ajena = await http().get('/api/v1/me/access-tokens').set(h.as(OTRO)).expect(200);
    expect(ajena.body.items.map((i: { id: string }) => i.id)).not.toContain(t.id);
  });

  it('validación de la creación: vigencia 1–90 días y nombre obligatorio', async () => {
    for (const body of [{ name: 'x', expires_in_days: 0 }, { name: 'x', expires_in_days: 91 }, { name: '' }, {}]) {
      await http().post('/api/v1/me/access-tokens').set(h.as(ADMIN)).send(body).expect(400);
    }
    await http().post('/api/v1/me/access-tokens').set(h.as(ADMIN)).send({ name: '   ' }).expect(409);
  });

  it('lectura permitida con el token = la misma respuesta que con sesión; organización ajena = misma negativa que con sesión', async () => {
    const t = await crear(ADMIN);
    for (const ruta of ['/api/v1/me', '/api/v1/organizations', `${api(orgA)}/my-work`, `${api(orgA)}/lots`, `${api(orgA)}/reports/indicators`, `${api(orgA)}/plots`]) {
      const conToken = await http().get(ruta).set(bearer(t.token));
      const conSesion = await http().get(ruta).set(h.as(ADMIN));
      expect([ruta, conToken.status]).toEqual([ruta, 200]);
      // Misma respuesta salvo el instante en que se generó.
      const sinInstante = (b: unknown) => JSON.parse(JSON.stringify(b, (k, v) => (['generated_at', 'as_of'].includes(k) ? undefined : v)));
      expect([ruta, sinInstante(conToken.body)]).toEqual([ruta, sinInstante(conSesion.body)]);
    }
    // El token no amplía el alcance: la organización B le es tan ajena como a la sesión de su titular.
    const ajenaToken = await http().get(`${api(orgB)}/my-work`).set(bearer(t.token));
    const ajenaSesion = await http().get(`${api(orgB)}/my-work`).set(h.as(ADMIN));
    expect([403, 404]).toContain(ajenaSesion.status);
    expect(ajenaToken.status).toBe(ajenaSesion.status);
    // Control: su titular legítimo sí la ve.
    await http().get(`${api(orgB)}/my-work`).set(h.as(OTRO)).expect(200);
  });

  it('escrituras, rutas no marcadas, plataforma y gestión de tokens: 403 TOKEN_SCOPE_NOT_ALLOWED (con sesión sí se puede)', async () => {
    const t = await crear(ADMIN);
    // Escritura: el token no crea; la sesión sí (control) y no queda rastro del intento con token.
    const intento = await http().post(`${api(orgA)}/producers`).set(bearer(t.token)).send({ producer_code: 'PAT-1', legal_name: 'Finca Token' });
    expect(intento.status).toBe(403);
    expect(intento.body.error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
    expect(await h.db.selectFrom('producers').select('id').where('producer_code', '=', 'PAT-1').executeTakeFirst()).toBeUndefined();
    await http().post(`${api(orgA)}/producers`).set(h.as(ADMIN)).send({ producer_code: 'PAT-2', legal_name: 'Finca Sesión' }).expect(201);
    // GET no marcado (listado de productores con identidad): fuera del alcance; con sesión, 200.
    const noMarcada = await http().get(`${api(orgA)}/producers`).set(bearer(t.token));
    expect([noMarcada.status, noMarcada.body.error?.code]).toEqual([403, 'TOKEN_SCOPE_NOT_ALLOWED']);
    await http().get(`${api(orgA)}/producers`).set(h.as(ADMIN)).expect(200);
    // Bitácora (auditoría) tampoco.
    expect((await http().get(`${api(orgA)}/audit-logs`).set(bearer(t.token))).status).toBe(403);
    // Gestión de tokens: un token no lista, crea ni revoca tokens.
    for (const r of [
      () => http().get('/api/v1/me/access-tokens').set(bearer(t.token)),
      () => http().post('/api/v1/me/access-tokens').set(bearer(t.token)).send({ name: 'hijo' }),
      () => http().post(`/api/v1/me/access-tokens/${t.id}/revoke`).set(bearer(t.token)),
    ]) {
      const res = await r();
      expect([res.status, res.body.error?.code]).toEqual([403, 'TOKEN_SCOPE_NOT_ALLOWED']);
    }
    // Sigue activo: nadie lo revocó con el propio token.
    await http().get('/api/v1/me').set(bearer(t.token)).expect(200);
  });

  it('un token de SUPER_ADMIN no hereda la plataforma ni puede elevarse', async () => {
    const t = await crear('super@test.local');
    await http().get('/api/v1/platform/satellite/coverage-criteria').set(h.as('super@test.local')).expect(200);
    const res = await http().get('/api/v1/platform/satellite/coverage-criteria').set(bearer(t.token));
    expect([res.status, res.body.error?.code]).toEqual([403, 'TOKEN_SCOPE_NOT_ALLOWED']);
    const elev = await http().post(`${api(orgA)}/platform-elevations`).set(bearer(t.token)).send({});
    expect([elev.status, elev.body.error?.code]).toEqual([403, 'TOKEN_SCOPE_NOT_ALLOWED']);
    // Permisos efectivos con el token: sin permisos de plataforma.
    const permisos = await http().get('/api/v1/me/permissions').set(bearer(t.token)).expect(200);
    expect(permisos.body.platform_permissions).toEqual([]);
  });

  it('revocar: corta el acceso al instante, es idempotente y el token de otra cuenta es 404', async () => {
    const t = await crear(ADMIN);
    await http().get('/api/v1/me').set(bearer(t.token)).expect(200);
    await http().post(`/api/v1/me/access-tokens/${t.id}/revoke`).set(h.as(OTRO)).expect(404);
    await http().get('/api/v1/me').set(bearer(t.token)).expect(200); // el intento ajeno no lo revocó
    const r1 = await http().post(`/api/v1/me/access-tokens/${t.id}/revoke`).set(h.as(ADMIN)).expect(200);
    expect(r1.body.status).toBe('REVOKED');
    const res = await http().get('/api/v1/me').set(bearer(t.token));
    expect([res.status, res.body.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    await http().post(`/api/v1/me/access-tokens/${t.id}/revoke`).set(h.as(ADMIN)).expect(200);
    const audit = await h.db.selectFrom('audit_logs').select('action').where('entity_id', '=', t.id).orderBy('occurred_at').execute();
    expect(audit.map((a) => a.action)).toEqual(['access_token.create', 'access_token.revoke']);
    await http().post(`/api/v1/me/access-tokens/${randomUUID()}/revoke`).set(h.as(ADMIN)).expect(404);
  });

  it('vencido, cuenta desactivada, sesiones invalidadas o token malformado: 401 uniforme', async () => {
    const vencido = await crear(ADMIN);
    await h.db.updateTable('personal_access_tokens').set({ created_at: new Date(Date.now() - 3 * 86_400_000), expires_at: new Date(Date.now() - 1000) }).where('id', '=', vencido.id).execute();
    expect((await http().get('/api/v1/me').set(bearer(vencido.token))).status).toBe(401);
    const lista = await http().get('/api/v1/me/access-tokens').set(h.as(ADMIN)).expect(200);
    expect(lista.body.items.find((i: { id: string }) => i.id === vencido.id).status).toBe('EXPIRED');

    await h.user('temporal@test.local');
    const tmp = await crear('temporal@test.local');
    await http().get('/api/v1/me').set(bearer(tmp.token)).expect(200);
    await h.db.updateTable('users').set({ status: 'INACTIVE' }).where('email', '=', 'temporal@test.local').execute();
    expect((await http().get('/api/v1/me').set(bearer(tmp.token))).status).toBe(401);

    const tv = await crear(OTRO);
    await http().get('/api/v1/me').set(bearer(tv.token)).expect(200);
    await h.db.updateTable('users').set((eb) => ({ token_version: eb('token_version', '+', 1) })).where('email', '=', OTRO).execute();
    expect((await http().get('/api/v1/me').set(bearer(tv.token))).status).toBe(401);
    await h.login(OTRO, PASSWORD);

    for (const malo of ['tlp_corto', `tlp_${'A'.repeat(43)}`, `${tv.token}x`]) {
      const res = await http().get('/api/v1/me').set(bearer(malo));
      expect([res.status, res.body.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
  });

  it('límite de tokens activos por cuenta, también con creaciones simultáneas', async () => {
    await h.user('limite@test.local');
    const res = await Promise.all(Array.from({ length: 13 }, (_, i) =>
      http().post('/api/v1/me/access-tokens').set(h.as('limite@test.local')).send({ name: `t${i}` })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(10);
    expect(res.filter((r) => r.status === 409).every((r) => r.body.error.code === 'TOKEN_LIMIT_REACHED')).toBe(true);
    expect(res.filter((r) => r.status === 409)).toHaveLength(3);
    // Revocar uno libera una plaza.
    const uno = res.find((r) => r.status === 201)!.body.id;
    await http().post(`/api/v1/me/access-tokens/${uno}/revoke`).set(h.as('limite@test.local')).expect(200);
    await crear('limite@test.local');
  });

  it('barrido de toda la superficie HTTP: el token alcanza EXACTAMENTE la lista cerrada (solo GET) y nada más', async () => {
    const t = await crear(ADMIN);
    const doc = buildOpenApi(h.app);
    const alcanzadas: string[] = [];
    const anomalas: string[] = [];
    for (const [plantilla, ops] of Object.entries(doc.paths)) {
      for (const metodo of ['get', 'post', 'put', 'patch', 'delete'] as const) {
        if (!(ops as Record<string, unknown>)[metodo]) continue;
        const url = plantilla.replace('{orgId}', orgA).replace('{id}', plantilla.startsWith('/api/v1/organizations/{id}') ? orgA : randomUUID()).replace(/\{[^}]+\}/g, () => randomUUID());
        const req = (http() as unknown as Record<string, (u: string) => import('supertest').Test>)[metodo](url).set(bearer(t.token));
        const res = metodo === 'get' || metodo === 'delete' ? await req : await req.send({});
        const clave = `${metodo} ${plantilla}`;
        if (res.status >= 500) anomalas.push(`${clave} → ${res.status}`);
        if (res.status === 403 && res.body?.error?.code === 'TOKEN_SCOPE_NOT_ALLOWED') continue;
        if (res.status === 401) anomalas.push(`${clave} → 401 con token válido`);
        alcanzadas.push(clave);
      }
    }
    // Las rutas públicas por diseño no dependen de la cuenta (el token no actúa en ellas como sesión).
    const publicas = alcanzadas.filter((c) => !ALCANZABLES.has(c));
    expect(anomalas).toEqual([]);
    expect([...ALCANZABLES].filter((c) => !alcanzadas.includes(c))).toEqual([]);
    // D-64: `get /api/v1/public/passports/{token}` es pública por diseño (página del consumidor; solo contenido publicado por las dos partes).
    expect(publicas.filter((c) => !/^(get|post) \/(health|version|operations\/alerts|api\/v1\/(auth|invitations|public-references|catalog|provisioning\/demo-trials|public\/passports\/\{token\}$)|\.well-known\/oauth-|oauth\/)/.test(c))).toEqual([]);
    expect(alcanzadas.filter((c) => !c.startsWith('get ') && ALCANZABLES.has(c))).toEqual([]);
  }, 300_000);
});
