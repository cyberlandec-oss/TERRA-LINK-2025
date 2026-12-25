import { createHash } from 'crypto';
import { sql } from 'kysely';
import { describeDb, setupHarness } from './helpers';

// D-19 · VERIFICACIÓN DEL CORREO por enlace de un solo uso (2026-12-16), contra PostgreSQL real. Se demuestra: el enlace se crea y se consume una vez; solo se guarda su hash; un enlace
// nuevo invalida el anterior; vencido, repetido o inventado responden igual; no se pide otro de inmediato; una cuenta ya verificada no pide más; el modo `disabled` no entrega nada; la
// verificación NO bloquea ni cambia permisos; y el modo local queda marcado como que NO prueba el control del buzón. NO se demuestra el envío por un correo real (sin transporte conectado).
describeDb('verificación del correo: enlace de un solo uso', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const A = 'vc-a@test.local'; const B = 'vc-b@test.local'; const C = 'vc-c@test.local'; const E = 'vc-e@test.local';
  let primero = '';
  const tokenDe = (link: string) => link.split('#token=')[1];
  const pedir = (u: string) => http().post('/api/v1/auth/email-verification/request').set(as(u));
  const confirmar = (token: string) => http().post('/api/v1/auth/email-verification/confirm').send({ token });
  const reloj = () => sql`UPDATE email_verifications SET requested_at = requested_at - interval '2 minutes'`.execute(h.db); // evita el reenvío mínimo sin esperar

  beforeAll(async () => { h = await setupHarness(); await h.user(A); await h.user(B); await h.user(C); await h.user(E); }, 120_000);
  afterAll(async () => { await h?.close(); });

  it('estado inicial: sin verificar, sin bloquear nada; el enlace local se entrega una vez y NO prueba el buzón', async () => {
    const s0 = (await http().get('/api/v1/auth/email-verification').set(as(A)).expect(200)).body;
    expect(s0).toMatchObject({ email: A, verified: false, method: null, proves_mailbox_control: false, transport: 'local', pending_expires_at: null });
    await http().get('/api/v1/me').set(as(A)).expect(200); // sin verificar la cuenta opera igual
    const r = (await pedir(A).expect(200)).body;
    expect(r).toMatchObject({ delivery: 'LOCAL_DISPLAY', proves_mailbox_control: false });
    expect(r.verification_link).toMatch(/\/verificar-correo#token=/);
    primero = tokenDe(r.verification_link);
    expect(r.note).toMatch(/NO se envió por correo/);
    expect((await http().get('/api/v1/auth/email-verification').set(as(A)).expect(200)).body.pending_expires_at).not.toBeNull();
    // Solo se guarda el hash del token, nunca el token.
    const filas = (await sql<{ token_hash: string }>`SELECT token_hash FROM email_verifications WHERE user_id = (SELECT id FROM users WHERE email = ${A})`.execute(h.db)).rows;
    expect(filas).toHaveLength(1);
    expect(filas[0].token_hash).toBe(createHash('sha256').update(tokenDe(r.verification_link)).digest('hex'));
    expect(filas[0].token_hash).not.toContain(tokenDe(r.verification_link));
  });

  it('no se pide otro enlace de inmediato; uno nuevo invalida el anterior', async () => {
    expect((await pedir(A).expect(429)).body.error.code).toBe('VERIFICATION_RATE_LIMITED');
    await reloj();
    const nuevo = (await pedir(A).expect(200)).body;
    const sin = await sql<{ n: string }>`SELECT count(*) AS n FROM email_verifications WHERE user_id = (SELECT id FROM users WHERE email = ${A}) AND consumed_at IS NULL`.execute(h.db);
    expect(Number(sin.rows[0].n)).toBe(1); // solo el último sigue vigente
    expect(nuevo.verification_link).toBeTruthy();
    expect((await confirmar(primero).expect(404)).body.error.code).toBe('VERIFICATION_LINK_INVALID'); // el anterior ya no vale (control: el nuevo sí, abajo)
    await confirmar(tokenDe(nuevo.verification_link)).expect(200);
    expect((await http().get('/api/v1/auth/email-verification').set(as(A)).expect(200)).body.verified).toBe(true);
  });

  it('confirmar: marca el correo como verificado (LOCAL_LINK), se usa una sola vez y el repetido responde como uno inventado', async () => {
    await reloj();
    const r = (await pedir(B).expect(200)).body;
    const t = tokenDe(r.verification_link);
    expect((await confirmar('x'.repeat(43)).expect(404)).body.error.code).toBe('VERIFICATION_LINK_INVALID'); // inventado
    const ok = (await confirmar(t).expect(200)).body;
    expect(ok).toEqual({ verified: true, method: 'LOCAL_LINK', proves_mailbox_control: false });
    const s = (await http().get('/api/v1/auth/email-verification').set(as(B)).expect(200)).body;
    expect(s).toMatchObject({ verified: true, method: 'LOCAL_LINK', proves_mailbox_control: false, pending_expires_at: null });
    const repetido = await confirmar(t).expect(404);
    expect(repetido.body.error.code).toBe('VERIFICATION_LINK_INVALID');
    expect((await pedir(B).expect(409)).body.error.code).toBe('EMAIL_ALREADY_VERIFIED');
    // Auditoría de ambos hechos, sin el token.
    const acc = await sql<{ action: string }>`SELECT action FROM audit_logs WHERE actor_user_id = (SELECT id FROM users WHERE email = ${B}) AND action LIKE 'auth.email_%' ORDER BY action`.execute(h.db);
    expect(acc.rows.map((x) => x.action)).toEqual(['auth.email_verification_requested', 'auth.email_verified']);
    const aud = JSON.stringify((await sql`SELECT after FROM audit_logs WHERE action LIKE 'auth.email_%'`.execute(h.db)).rows);
    expect(aud).not.toContain(t);
  });

  it('un enlace vencido no verifica; el enlace de una cuenta no verifica a otra; sin sesión no se pide ni se consulta', async () => {
    await reloj();
    const r = (await pedir(C).expect(200)).body;
    const t = tokenDe(r.verification_link);
    await sql`UPDATE email_verifications SET expires_at = now() - interval '1 second', requested_at = now() - interval '2 days' WHERE token_hash = ${createHash('sha256').update(t).digest('hex')}`.execute(h.db);
    expect((await confirmar(t).expect(404)).body.error.code).toBe('VERIFICATION_LINK_INVALID');
    expect((await http().get('/api/v1/auth/email-verification').set(as(C)).expect(200)).body.verified).toBe(false);
    await http().post('/api/v1/auth/email-verification/request').expect(401);
    await http().get('/api/v1/auth/email-verification').expect(401);
    // Control: el enlace vigente de C verifica a C y no a E (que sigue sin verificar).
    const vigente = (await pedir(C).expect(200)).body;
    await confirmar(tokenDe(vigente.verification_link)).expect(200);
    expect((await http().get('/api/v1/auth/email-verification').set(as(C)).expect(200)).body.verified).toBe(true);
    expect((await http().get('/api/v1/auth/email-verification').set(as(E)).expect(200)).body.verified).toBe(false);
  });
});

describeDb('verificación del correo: transporte desactivado', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  beforeAll(async () => { h = await setupHarness({ mail: { transport: 'disabled', verificationTtlHours: 24 } }); await h.user('vc-d@test.local'); }, 120_000);
  afterAll(async () => { await h?.close(); });
  it('sin transporte no se entrega nada y se dice por qué; la cuenta sigue operando', async () => {
    const r = await h.http().post('/api/v1/auth/email-verification/request').set(h.as('vc-d@test.local')).expect(503);
    expect(r.body.error.code).toBe('MAIL_TRANSPORT_DISABLED');
    expect((await h.http().get('/api/v1/auth/email-verification').set(h.as('vc-d@test.local')).expect(200)).body).toMatchObject({ transport: 'disabled', verified: false });
    await h.http().get('/api/v1/me').set(h.as('vc-d@test.local')).expect(200);
  });
});
