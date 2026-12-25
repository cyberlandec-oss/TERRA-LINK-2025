import { createHash, randomBytes, randomUUID } from 'crypto';
import { sha256Hex } from '../src/auth/oauth-core';
import { describeDb, setupHarness } from './helpers';

// A-11 fase 2 / D-56: servidor de autorización OAuth 2.1 para el conector MCP remoto. PostgreSQL real (base *_test).
// Cada denegación va con su control autorizado.

const ISSUER = 'http://localhost:4000';
const RECURSO = 'https://mcp.terra-link.test/mcp';
const RETORNO = 'https://claude.ai/api/mcp/auth_callback';
const CONSENT = 'http://localhost:3000/autorizar';

const verificador = () => randomBytes(32).toString('base64url');
const reto = (v: string) => createHash('sha256').update(v).digest('base64url');

describeDb('A-11 fase 2: aplicaciones conectadas por OAuth (PostgreSQL real)', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA: string;
  let orgB: string;
  const ADMIN = 'admin-a@test.local';
  const OTRO = 'admin-b@test.local';
  const http = () => h.http();
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

  const registrar = async (extra: Record<string, unknown> = {}) =>
    (await http().post('/oauth/register').send({ client_name: 'Claude', redirect_uris: [RETORNO], ...extra }).expect(201)).body as { client_id: string };

  const autorizar = (q: Record<string, string>) => http().get('/oauth/authorize').query(q);

  /** Flujo completo hasta el código: registro → authorize → consentimiento de `email`. */
  async function codigo(email = ADMIN, clientId?: string) {
    const cid = clientId ?? (await registrar()).client_id;
    const v = verificador();
    const r = await autorizar({ response_type: 'code', client_id: cid, redirect_uri: RETORNO, code_challenge: reto(v), code_challenge_method: 'S256', state: 'st-1', resource: RECURSO, scope: 'mcp:read' }).expect(302);
    const solicitud = new URL(r.headers.location).searchParams.get('solicitud')!;
    const d = await http().post(`/api/v1/oauth/requests/${solicitud}/decision`).set(h.as(email)).send({ approve: true }).expect(200);
    const destino = new URL(d.body.redirect_to);
    return { cid, v, code: destino.searchParams.get('code')!, destino, solicitud };
  }
  const canjear = (cid: string, code: string, v: string) =>
    http().post('/oauth/token').type('form').send({ grant_type: 'authorization_code', client_id: cid, code, code_verifier: v, redirect_uri: RETORNO, resource: RECURSO });
  async function conectar(email = ADMIN) {
    const c = await codigo(email);
    const t = await canjear(c.cid, c.code, c.v).expect(200);
    return { ...c, access: t.body.access_token as string, refresh: t.body.refresh_token as string };
  }

  beforeAll(async () => {
    h = await setupHarness({
      oauth: {
        enabled: true, issuer: ISSUER, mcpResourceUrl: RECURSO, allowedRedirectOrigins: ['https://claude.ai', 'https://chatgpt.com'], consentUrl: CONSENT,
        accessTtlSeconds: 3600, refreshTtlDays: 30, requestTtlSeconds: 600, codeTtlSeconds: 60, registrationsPerHourPerIp: 40,
      },
    });
    await h.user('super@test.local', 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user(OTRO);
    const mk = async (name: string, admin: string) =>
      (await http().post('/api/v1/organizations').set(h.as('super@test.local')).send({ name, organization_type: 'ASSOCIATION', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Asociación OAuth A', ADMIN);
    orgB = await mk('Asociación OAuth B', OTRO);
  }, 120_000);
  afterAll(async () => { await h?.close(); });

  it('desactivado (OAUTH_ENABLED=false): metadatos, registro, authorize y token responden 404 y una credencial emitida deja de valer', async () => {
    const { access } = await conectar();
    await http().get('/api/v1/me').set(bearer(access)).expect(200); // control: con el servidor activo vale
    h.config.oauth.enabled = false;
    try {
      await http().get('/.well-known/oauth-authorization-server').expect(404);
      await http().post('/oauth/register').send({ redirect_uris: [RETORNO] }).expect(404);
      await http().get('/oauth/authorize').query({ client_id: 'x' }).expect(404);
      await http().post('/oauth/token').type('form').send({ grant_type: 'refresh_token' }).expect(404);
      const r = await http().get('/api/v1/me').set(bearer(access)).expect(401);
      expect(r.body.error.code).toBe('UNAUTHENTICATED');
    } finally { h.config.oauth.enabled = true; }
    await http().get('/api/v1/me').set(bearer(access)).expect(200);
  });

  it('metadatos RFC 8414: emisor, PKCE S256, cliente público y alcance único', async () => {
    const r = await http().get('/.well-known/oauth-authorization-server').expect(200);
    expect(r.body).toMatchObject({
      issuer: ISSUER, authorization_endpoint: `${ISSUER}/oauth/authorize`, token_endpoint: `${ISSUER}/oauth/token`,
      registration_endpoint: `${ISSUER}/oauth/register`, code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['mcp:read'], authorization_response_iss_parameter_supported: true,
    });
  });

  it('registro dinámico: solo destinos de orígenes permitidos; siempre cliente público sin secreto', async () => {
    for (const uris of [['https://evil.example/cb'], ['http://claude.ai/cb'], ['https://claude.ai.evil.example/cb'], ['https://claude.ai/cb#x'], [], 'https://claude.ai/cb']) {
      const r = await http().post('/oauth/register').send({ client_name: 'x', redirect_uris: uris }).expect(400);
      expect(r.body.error).toBe('invalid_redirect_uri');
    }
    const r = await http().post('/oauth/register').send({ client_name: 'ChatGPT', redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'], token_endpoint_auth_method: 'client_secret_basic', logo_uri: 'https://x/l.png' }).expect(201);
    expect(r.body.client_id).toMatch(/^tlc_[A-Za-z0-9_-]{22}$/);
    expect(r.body.token_endpoint_auth_method).toBe('none');
    expect(r.body).not.toHaveProperty('client_secret');
    expect(r.headers['cache-control']).toBe('no-store');
    const bad = await http().post('/oauth/register').send({ redirect_uris: [RETORNO], grant_types: ['client_credentials'] }).expect(400);
    expect(bad.body.error).toBe('invalid_client_metadata');
  });

  it('authorize: cliente o destino inválidos NO redirigen; el resto vuelve con error; lo válido va a la página de consentimiento', async () => {
    const { client_id: cid } = await registrar();
    const v = verificador();
    const base = { response_type: 'code', client_id: cid, redirect_uri: RETORNO, code_challenge: reto(v), code_challenge_method: 'S256', state: 'abc' };
    expect((await autorizar({ ...base, client_id: 'tlc_inexistente' }).expect(400)).body.error).toBe('invalid_client');
    expect((await autorizar({ ...base, redirect_uri: 'https://claude.ai/otro' }).expect(400)).body.error).toBe('invalid_request');
    const errorPorRetorno = async (q: Record<string, string>, esperado: string) => {
      const r = await autorizar(q).expect(302);
      const u = new URL(r.headers.location);
      expect(`${u.origin}${u.pathname}`).toBe(RETORNO);
      expect(u.searchParams.get('error')).toBe(esperado);
      expect(u.searchParams.get('state')).toBe('abc');
      expect(u.searchParams.get('iss')).toBe(ISSUER);
    };
    const sinMetodo: Record<string, string> = { ...base };
    delete sinMetodo.code_challenge_method;
    await errorPorRetorno(sinMetodo, 'invalid_request');
    await errorPorRetorno({ ...base, code_challenge_method: 'plain' }, 'invalid_request');
    await errorPorRetorno({ ...base, response_type: 'token' }, 'unsupported_response_type');
    await errorPorRetorno({ ...base, resource: 'https://otra-api.example/mcp' }, 'invalid_target');
    // Control: válido (con o sin barra final en el recurso) → consentimiento en la web, sin código todavía.
    for (const resource of [RECURSO, `${RECURSO}/`]) {
      const ok = await autorizar({ ...base, resource }).expect(302);
      const u = new URL(ok.headers.location);
      expect(`${u.origin}${u.pathname}`).toBe(CONSENT);
      expect(u.searchParams.get('solicitud')).toMatch(/^[0-9a-f-]{36}$/);
      expect(u.searchParams.get('code')).toBeNull();
    }
  });

  it('consentimiento: exige sesión interactiva; muestra aplicación y destino; se responde una sola vez; rechazar vuelve con access_denied', async () => {
    const { client_id: cid } = await registrar({ client_name: 'Claude' });
    const pedir = async () => new URL((await autorizar({ response_type: 'code', client_id: cid, redirect_uri: RETORNO, code_challenge: reto(verificador()), code_challenge_method: 'S256', state: 's9' }).expect(302)).headers.location).searchParams.get('solicitud')!;
    const s1 = await pedir();
    await http().get(`/api/v1/oauth/requests/${s1}`).expect(401);
    const pat = (await http().post('/api/v1/me/access-tokens').set(h.as(ADMIN)).send({ name: 'pat' }).expect(201)).body.token as string;
    expect((await http().get(`/api/v1/oauth/requests/${s1}`).set(bearer(pat)).expect(403)).body.error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
    const { access } = await conectar();
    expect((await http().get(`/api/v1/oauth/requests/${s1}`).set(bearer(access)).expect(403)).body.error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
    const v = await http().get(`/api/v1/oauth/requests/${s1}`).set(h.as(ADMIN)).expect(200);
    expect(v.body).toMatchObject({ client_name: 'Claude', redirect_origin: 'https://claude.ai', scope: 'mcp:read', resource: RECURSO, account_email: ADMIN });
    const no = await http().post(`/api/v1/oauth/requests/${s1}/decision`).set(h.as(ADMIN)).send({ approve: false }).expect(200);
    const u = new URL(no.body.redirect_to);
    expect(u.searchParams.get('error')).toBe('access_denied');
    expect(u.searchParams.get('state')).toBe('s9');
    expect(u.searchParams.get('code')).toBeNull();
    const otra = await http().post(`/api/v1/oauth/requests/${s1}/decision`).set(h.as(ADMIN)).send({ approve: true }).expect(409);
    expect(otra.body.error.code).toBe('OAUTH_REQUEST_DECIDED');
    // Vencida: no se puede aprobar.
    const s2 = await pedir();
    await h.db.updateTable('oauth_authorization_requests').set({ expires_at: new Date(Date.now() - 1000) }).where('id', '=', s2).execute();
    expect((await http().post(`/api/v1/oauth/requests/${s2}/decision`).set(h.as(ADMIN)).send({ approve: true }).expect(409)).body.error.code).toBe('OAUTH_REQUEST_EXPIRED');
    expect((await http().get(`/api/v1/oauth/requests/${randomUUID()}`).set(h.as(ADMIN)).expect(404)).body.error.code).toBe('NOT_FOUND');
  });

  it('canje del código: PKCE obligatorio, un solo uso (reutilizarlo revoca lo emitido), cliente y destino ligados; solo huellas guardadas', async () => {
    const c = await codigo();
    expect(c.destino.searchParams.get('state')).toBe('st-1');
    expect(c.destino.searchParams.get('iss')).toBe(ISSUER);
    expect((await canjear(c.cid, c.code, verificador()).expect(400)).body.error).toBe('invalid_grant');
    const otro = await registrar();
    expect((await canjear(otro.client_id, c.code, c.v).expect(400)).body.error).toBe('invalid_grant');
    const dest = await http().post('/oauth/token').type('form').send({ grant_type: 'authorization_code', client_id: c.cid, code: c.code, code_verifier: c.v, redirect_uri: 'https://claude.ai/otro' }).expect(400);
    expect(dest.body.error).toBe('invalid_grant');
    // Control: el canje correcto funciona (los intentos fallidos no consumieron el código).
    const t = await canjear(c.cid, c.code, c.v).expect(200);
    expect(t.headers['cache-control']).toBe('no-store');
    expect(t.body).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'mcp:read' });
    expect(t.body.access_token).toMatch(/^tlo_[A-Za-z0-9_-]{43}$/);
    expect(t.body.refresh_token).toMatch(/^tlr_[A-Za-z0-9_-]{43}$/);
    await http().get('/api/v1/me').set(bearer(t.body.access_token)).expect(200);
    const filas = await h.db.selectFrom('oauth_grant_credentials').selectAll().execute();
    expect(JSON.stringify(filas)).not.toContain(t.body.access_token);
    expect(filas.some((f) => f.secret_hash === sha256Hex(t.body.access_token))).toBe(true);
    const sol = await h.db.selectFrom('oauth_authorization_requests').selectAll().where('id', '=', c.solicitud).executeTakeFirstOrThrow();
    expect(JSON.stringify(sol)).not.toContain(c.code);
    // Reutilizar el código: error y la autorización emitida con él queda revocada.
    expect((await canjear(c.cid, c.code, c.v).expect(400)).body.error).toBe('invalid_grant');
    await http().get('/api/v1/me').set(bearer(t.body.access_token)).expect(401);
    const g = await h.db.selectFrom('oauth_grants').selectAll().where('id', '=', sol.grant_id!).executeTakeFirstOrThrow();
    expect(g.revoked_reason).toBe('REUSE_DETECTED');
    // Código vencido.
    const c2 = await codigo();
    await h.db.updateTable('oauth_authorization_requests').set({ code_expires_at: new Date(Date.now() - 1000) }).where('id', '=', c2.solicitud).execute();
    expect((await canjear(c2.cid, c2.code, c2.v).expect(400)).body.error).toBe('invalid_grant');
  });

  it('la credencial emitida tiene el MISMO alcance cerrado que un token personal: lectura propia sí; ajena, escrituras y rutas fuera de lista no', async () => {
    const { access } = await conectar();
    const conSesion = await http().get('/api/v1/me').set(h.as(ADMIN)).expect(200);
    const conApp = await http().get('/api/v1/me').set(bearer(access)).expect(200);
    expect(conApp.body.email).toBe(conSesion.body.email);
    expect(conApp.body.platform_role ?? null).toBeNull();
    await http().get(`/api/v1/organizations/${orgA}/lots`).set(bearer(access)).expect(200);
    expect([403, 404]).toContain((await http().get(`/api/v1/organizations/${orgB}/lots`).set(bearer(access))).status);
    await http().get(`/api/v1/organizations/${orgB}/lots`).set(h.as(OTRO)).expect(200); // control: la ruta existe y responde a su dueño
    const w = await http().post(`/api/v1/organizations/${orgA}/invitations`).set(bearer(access)).send({ email: 'z@test.local', role_code: 'AUDITOR' }).expect(403);
    expect(w.body.error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
    await http().post(`/api/v1/organizations/${orgA}/invitations`).set(h.as(ADMIN)).send({ email: 'z@test.local', role_code: 'AUDITOR' }).expect(201);
    for (const ruta of ['/api/v1/me/access-tokens', '/api/v1/me/connected-apps', `/api/v1/organizations/${orgA}/audit-logs`]) {
      expect((await http().get(ruta).set(bearer(access)).expect(403)).body.error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
    }
    await http().get('/api/v1/me/connected-apps').set(h.as(ADMIN)).expect(200);
  });

  it('audiencia (RFC 8707): una credencial emitida para otro recurso no vale', async () => {
    const { access } = await conectar();
    const fila = await h.db.selectFrom('oauth_grant_credentials').select(['grant_id']).where('secret_hash', '=', sha256Hex(access)).executeTakeFirstOrThrow();
    await h.db.updateTable('oauth_grants').set({ resource: 'https://otro-recurso.example/mcp' }).where('id', '=', fila.grant_id).execute();
    await http().get('/api/v1/me').set(bearer(access)).expect(401);
    await h.db.updateTable('oauth_grants').set({ resource: RECURSO }).where('id', '=', fila.grant_id).execute();
    await http().get('/api/v1/me').set(bearer(access)).expect(200);
  });

  it('renovación rotatoria: la nueva vale; reutilizar la anterior revoca toda la autorización', async () => {
    const c = await conectar();
    const renovar = (refresh: string, cid = c.cid) => http().post('/oauth/token').type('form').send({ grant_type: 'refresh_token', client_id: cid, refresh_token: refresh });
    const otro = await registrar();
    expect((await renovar(c.refresh, otro.client_id).expect(400)).body.error).toBe('invalid_grant');
    const r1 = await renovar(c.refresh).expect(200);
    expect(r1.body.refresh_token).not.toBe(c.refresh);
    await http().get('/api/v1/me').set(bearer(r1.body.access_token)).expect(200);
    expect((await renovar(c.refresh).expect(400)).body.error).toBe('invalid_grant');
    await http().get('/api/v1/me').set(bearer(r1.body.access_token)).expect(401);
    expect((await renovar(r1.body.refresh_token).expect(400)).body.error).toBe('invalid_grant');
    const audit = await h.db.selectFrom('audit_logs').select(['action', 'after']).where('action', '=', 'connected_app.revoke').execute();
    expect(audit.some((a) => JSON.stringify(a.after).includes('REUSE_DETECTED'))).toBe(true);
    expect(JSON.stringify(audit)).not.toContain(c.refresh);
  });

  it('revocación por la aplicación (RFC 7009): responde 200 siempre; revocar la renovación corta la autorización', async () => {
    const c = await conectar();
    await http().post('/oauth/revoke').type('form').send({ token: 'tlr_no-existe', client_id: c.cid }).expect(200);
    await http().get('/api/v1/me').set(bearer(c.access)).expect(200);
    await http().post('/oauth/revoke').type('form').send({ token: c.refresh, client_id: c.cid }).expect(200);
    await http().get('/api/v1/me').set(bearer(c.access)).expect(401);
  });

  it('cuenta: invalidar las sesiones o desactivar la cuenta corta la aplicación', async () => {
    const c = await conectar(OTRO);
    await http().get('/api/v1/me').set(bearer(c.access)).expect(200);
    await h.db.updateTable('users').set((eb) => ({ token_version: eb('token_version', '+', 1) })).where('email', '=', OTRO).execute();
    await http().get('/api/v1/me').set(bearer(c.access)).expect(401);
    const r = await http().post('/oauth/token').type('form').send({ grant_type: 'refresh_token', client_id: c.cid, refresh_token: c.refresh }).expect(400);
    expect(r.body.error).toBe('invalid_grant');
    await h.login(OTRO);
  });

  it('«Aplicaciones conectadas»: cada cuenta ve y revoca solo las suyas; revocar corta acceso y renovación y queda en la bitácora', async () => {
    const c = await conectar();
    const lista = await http().get('/api/v1/me/connected-apps').set(h.as(ADMIN)).expect(200);
    expect(lista.body.enabled).toBe(true);
    const fila = await h.db.selectFrom('oauth_grant_credentials').select(['grant_id']).where('secret_hash', '=', sha256Hex(c.access)).executeTakeFirstOrThrow();
    const item = lista.body.items.find((i: { id: string }) => i.id === fila.grant_id);
    expect(item).toMatchObject({ client_name: 'Claude', redirect_origin: 'https://claude.ai', status: 'ACTIVE', scope: 'mcp:read' });
    expect(JSON.stringify(lista.body)).not.toMatch(/tl[ocr]_|secret_hash/);
    const ajena = await http().get('/api/v1/me/connected-apps').set(h.as(OTRO)).expect(200);
    expect(ajena.body.items.map((i: { id: string }) => i.id)).not.toContain(fila.grant_id);
    await http().post(`/api/v1/me/connected-apps/${fila.grant_id}/revoke`).set(h.as(OTRO)).expect(404);
    await http().get('/api/v1/me').set(bearer(c.access)).expect(200); // control: la de otra cuenta no la tocó
    const rev = await http().post(`/api/v1/me/connected-apps/${fila.grant_id}/revoke`).set(h.as(ADMIN)).expect(200);
    expect(rev.body).toMatchObject({ status: 'REVOKED', revoked_reason: 'USER' });
    await http().post(`/api/v1/me/connected-apps/${fila.grant_id}/revoke`).set(h.as(ADMIN)).expect(200); // idempotente
    await http().get('/api/v1/me').set(bearer(c.access)).expect(401);
    expect((await http().post('/oauth/token').type('form').send({ grant_type: 'refresh_token', client_id: c.cid, refresh_token: c.refresh }).expect(400)).body.error).toBe('invalid_grant');
    const audit = await h.db.selectFrom('audit_logs').select(['action', 'actor_user_id']).where('entity_id', '=', fila.grant_id).orderBy('occurred_at').execute();
    expect(audit.map((a) => a.action)).toEqual(['connected_app.authorize', 'connected_app.revoke']);
  });

  it('CORS: las rutas OAuth públicas aceptan los orígenes de retorno permitidos; el resto de la API no', async () => {
    const pre = (ruta: string, origin: string) => http().options(ruta).set('Origin', origin).set('Access-Control-Request-Method', 'POST');
    expect((await pre('/oauth/token', 'https://claude.ai')).headers['access-control-allow-origin']).toBe('https://claude.ai');
    expect((await pre('/oauth/token', 'https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
    expect((await pre('/api/v1/me', 'https://claude.ai')).headers['access-control-allow-origin']).toBeUndefined();
    expect((await pre('/api/v1/me', 'http://localhost:3000')).headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('registro limitado por origen (IP): al superar el límite responde 429', async () => {
    let estado = 0;
    for (let i = 0; i < 45 && estado !== 429; i++) estado = (await http().post('/oauth/register').send({ redirect_uris: [RETORNO] })).status;
    expect(estado).toBe(429);
  });
});
