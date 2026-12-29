import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL, WEB_URL } from '../env';

// C2 (D-61, 2026-12-29): ensayo del campo sin señal en el NAVEGADOR, con la aplicación instalable del productor (D-59), sin teléfono.
// Cubre RF-07 (punto con precisión), RF-23 (capturas persistentes que sobreviven al cierre real del navegador), RF-24 (sincronización
// idempotente ante un corte en mitad del envío, separación por cuenta), RNF-04 (siete días simulados sin señal y cierre real; la
// jornada y la sesión son las de ADR-0011 y JWT_TTL_SECONDS) y RNF-09 (390 px y teclado). Ubicación, red y reloj están EMULADOS.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-ensayo-campo@e2e.local', password: randomBytes(12).toString('base64url') };
const PROD = { email: 'productor-ensayo-campo@e2e.local', password: randomBytes(12).toString('base64url') };
const PROD2 = { email: 'productor2-ensayo-campo@e2e.local', password: randomBytes(12).toString('base64url') };
let adminTok = ''; let prodTok = ''; let orgId = '';
const dias: string[] = []; let plotCorte = ''; let plotCuenta = '';
const base = () => `/api/v1/organizations/${orgId}`;
const DIA = 86_400_000;

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}
const login = async (u: { email: string; password: string }) => (await api('/api/v1/auth/login', { method: 'POST', body: u })).access_token as string;
const sinVersiones = async (plot: string) => ((await api(`${base()}/plots/${plot}/geometry-versions`, { token: adminTok })) as unknown[]).length;
/** Capturas de la cola de este navegador, por cuenta (IndexedDB `terra-link-productor`). */
const cola = (page: Page) => page.evaluate(() => new Promise<Array<{ user_id: string; created_at: string; state: string }>>((ok, ko) => {
  const r = indexedDB.open('terra-link-productor');
  r.onerror = () => ko(r.error);
  r.onsuccess = () => { const q = r.result.transaction('outbox', 'readonly').objectStore('outbox').getAll(); q.onsuccess = () => { ok(q.result); r.result.close(); }; q.onerror = () => ko(q.error); };
}));
/** D-62: lo guardado en el navegador NO contiene el texto buscado ni campos legibles de la captura (solo dueño, estado y fecha). */
const enClaro = (page: Page, textos: string[]) => page.evaluate((buscar) => new Promise<{ campos: string[]; hallados: string[] }>((ok, ko) => {
  const r = indexedDB.open('terra-link-productor');
  r.onerror = () => ko(r.error);
  r.onsuccess = () => {
    const q = r.result.transaction('outbox', 'readonly').objectStore('outbox').getAll();
    q.onsuccess = () => {
      const campos = new Set<string>(); let todo = '';
      for (const x of q.result as Array<Record<string, unknown>>) {
        Object.keys(x).forEach((k) => campos.add(k));
        todo += JSON.stringify(x) + new TextDecoder().decode(x.data as ArrayBuffer);
      }
      r.result.close();
      ok({ campos: [...campos].sort(), hallados: buscar.filter((t) => todo.includes(t)) });
    };
    q.onerror = () => ko(q.error);
  };
}), textos);
async function prepararCaptura(page: Page, plots: string[]) {
  await page.goto(`/organizaciones/${orgId}/captura`);
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).some((r) => r.active?.scriptURL.includes('/productor-sw.js')));
  await page.reload();
  for (const id of plots) { await page.locator('#cap-plotsel').selectOption(id); await expect(page.getByRole('heading', { name: /Ubicación y revisión:/ })).toBeVisible(); }
  await page.waitForTimeout(1500);
}
async function capturarUbicacion(page: Page, plot: string) {
  await page.locator('#cap-plotsel').selectOption(plot);
  await page.getByRole('button', { name: /Ubicación del navegador/ }).click();
  await page.getByRole('button', { name: 'Capturar ubicación' }).click();
  await page.getByRole('button', { name: 'Guardar como nueva versión' }).click();
  await expect(page.getByText('Sin señal: la ubicación quedó guardada en este teléfono.')).toBeVisible();
}
async function entrar(page: Page, u: { email: string; password: string }) {
  await page.goto('/');
  await page.getByLabel('Correo').fill(u.email);
  await page.getByLabel('Contraseña').fill(u.password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).not.toHaveURL(/\/$/);
}

test('preparación: organización, administración, dos productores y sus parcelas', async () => {
  const superTok = await login({ email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD! });
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Ensayo Sin Señal', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const alta = async (u: { email: string; password: string }, rol: string, por: string) => {
    const inv = await api(`${base()}/invitations`, { method: 'POST', token: por, body: { email: u.email, role_code: rol } });
    await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Ensayo', last_name: 'Campo', password: u.password } });
  };
  await alta(ADMIN, 'ORG_ADMIN', superTok);
  adminTok = await login(ADMIN);
  await alta(PROD, 'PRODUCER', adminTok); await alta(PROD2, 'PRODUCER', adminTok);
  prodTok = await login(PROD);
  const members = await api(`${base()}/members`, { token: adminTok });
  const lista = (Array.isArray(members) ? members : members.members) as Array<{ email: string; membership_id: string }>;
  const vincular = async (email: string, code: string) => {
    const p = (await api(`${base()}/producers`, { method: 'POST', token: adminTok, body: { producer_code: code, legal_name: `Finca ${code} (sintética)` } })).id as string;
    const det = await api(`${base()}/producers/${p}`, { token: adminTok });
    await api(`${base()}/producers/${p}/self-membership`, { method: 'PUT', token: adminTok, body: { expected_version: det.row_version, membership_id: lista.find((m) => m.email === email)!.membership_id, reason: 'Alta del productor' } });
    return p;
  };
  const p = await vincular(PROD.email, 'ENS-P'); await vincular(PROD2.email, 'ENS-P2');
  const parcela = async (code: string) => (await api(`${base()}/plots`, { method: 'POST', token: adminTok, body: { producer_id: p, plot_code: code, crop: 'Cacao' } })).id as string;
  for (let d = 1; d <= 7; d++) dias.push(await parcela(`ENS-D${d}`));
  plotCorte = await parcela('ENS-CORTE'); plotCuenta = await parcela('ENS-CUENTA');
});

test('RNF-04 / RF-23 / RF-07: siete días simulados sin señal y cierre REAL del navegador; la sesión vence y nada se pierde', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tl-ensayo-campo-'));
  const abrir = () => chromium.launchPersistentContext(dir, { baseURL: WEB_URL, locale: 'es-EC', geolocation: { latitude: -1.0461, longitude: -79.4672, accuracy: 9 }, permissions: ['geolocation'] });
  let ctx: BrowserContext = await abrir();
  try {
    await ctx.addInitScript(([t]) => { if (!localStorage.getItem('tl_token_productor')) sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [prodTok] as const);
    let page = ctx.pages()[0] ?? await ctx.newPage();
    await prepararCaptura(page, dias);
    await ctx.setOffline(true);
    await page.reload();
    await expect(page.getByText(/Estás viendo datos guardados en este teléfono el/)).toBeVisible();
    // Un día por captura, siete días seguidos sin señal (reloj del navegador emulado; los temporizadores siguen reales).
    const inicio = Date.now();
    for (let d = 0; d < 7; d++) {
      await page.clock.setFixedTime(new Date(inicio + d * DIA));
      await capturarUbicacion(page, dias[d]);
    }
    await expect(page.getByText('7 capturas guardadas en este teléfono, pendientes de enviar.')).toBeVisible();
    const guardadas = await cola(page);
    expect(guardadas).toHaveLength(7);
    expect(new Set(guardadas.map((g) => g.created_at.slice(0, 10))).size).toBe(7);
    const crudo = await enClaro(page, ['ENS-D1', 'latitude', 'accuracy_m', 'PLOT_LOCATION_SAMPLE_CREATE', ...dias]);
    expect(crudo.hallados).toEqual([]);                                        // D-62: nada legible en el almacenamiento
    expect(crudo.campos).toEqual(['created_at', 'data', 'error', 'iv', 'operation_id', 'organization_id', 'state', 'user_id', 'v']);

    // Cierre REAL: se cierra el navegador entero y se vuelve a abrir con el mismo perfil, todavía sin señal.
    await ctx.close();
    ctx = await abrir();
    await ctx.setOffline(true);
    page = ctx.pages()[0] ?? await ctx.newPage();
    await page.goto(`/organizaciones/${orgId}/captura`);
    await expect(page.getByText('7 capturas guardadas en este teléfono, pendientes de enviar.')).toBeVisible();
    expect(await cola(page)).toHaveLength(7);
    for (const id of dias) expect(await sinVersiones(id)).toBe(0); // sin señal nada llegó al servidor

    // Al séptimo día la sesión ya no es válida: el servidor la rechaza (401) y la aplicación pide entrar de nuevo. La cola NO se borra.
    await page.evaluate(() => { localStorage.setItem('tl_token_productor', 'sesion.vencida.ensayo'); sessionStorage.removeItem('tl_token'); });
    await ctx.setOffline(false);
    await page.goto(`/organizaciones/${orgId}/captura`);
    await expect(page.getByLabel('Contraseña')).toBeVisible();
    expect(await cola(page)).toHaveLength(7);
    for (const id of dias) expect(await sinVersiones(id)).toBe(0);
    await entrar(page, PROD);
    await page.goto(`/organizaciones/${orgId}/captura`);
    // Se envían solas al entrar con señal (esperar la condición real: la cola vacía en el teléfono).
    await expect.poll(async () => (await cola(page)).length, { timeout: 60_000 }).toBe(0);
    await expect(page.getByText('El servidor no aceptó estas capturas hechas sin señal:')).toHaveCount(0);
    // Las siete parcelas tienen su punto, una sola versión cada una, con la precisión capturada (RF-07).
    for (const id of dias) {
      expect(await sinVersiones(id)).toBe(1);
      const p = await api(`${base()}/plots/${id}`, { token: adminTok });
      expect(p.current_version?.geometry?.type).toBe('Point');
      expect(Number(p.current_version?.accuracy_m)).toBe(9);   // la precisión informada por el navegador se conserva (RF-07)
    }
    expect(await cola(page)).toHaveLength(0);
  } finally {
    await ctx.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('RF-24: corte de la red EN MITAD del envío (el servidor ya lo recibió): el reintento no duplica la versión — 390 px y teclado (RNF-09)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: -1.05, longitude: -79.47, accuracy: 6 }, permissions: ['geolocation'] });
  await ctx.addInitScript(([t]) => { if (!localStorage.getItem('tl_token_productor')) sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [prodTok] as const);
  const page = await ctx.newPage();
  await prepararCaptura(page, [plotCorte]);
  await ctx.setOffline(true);
  await page.reload();
  // Solo teclado: elegir la parcela, abrir la captura, capturar y guardar.
  await page.locator('#cap-plotsel').focus();
  await page.locator('#cap-plotsel').selectOption(plotCorte);
  for (const nombre of [/Ubicación del navegador/, /^Capturar ubicación$/, /^Guardar como nueva versión$/]) {
    const b = page.getByRole('button', { name: nombre });
    await b.focus(); await expect(b).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText('Sin señal: la ubicación quedó guardada en este teléfono.')).toBeVisible();
  await expect(page.getByText('1 captura guardada en este teléfono, pendiente de enviar.')).toBeVisible();
  // El estado se dice con texto y en una región anunciada, no solo con color.
  await expect(page.getByRole('region', { name: 'Trabajo sin señal' })).toHaveAttribute('aria-live', 'polite');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  // El primer envío LLEGA al servidor, pero la respuesta se pierde (corte de la red).
  let cortes = 0;
  await page.route('**/sync/push', async (route) => {
    if (cortes++ === 0) { await route.fetch(); await route.abort('connectionreset'); return; }
    await route.continue();
  });
  await ctx.setOffline(false);
  await expect.poll(() => cortes, { timeout: 30_000 }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => sinVersiones(plotCorte)).toBe(1);   // el servidor ya lo aplicó
  expect((await cola(page)).filter((i) => i.state === 'PENDING')).toHaveLength(1);   // el teléfono no lo sabe: sigue pendiente
  // Reintento: el servidor lo reconoce por su operation_id y no crea otra versión.
  const enviar = page.getByRole('button', { name: 'Enviar ahora' });
  await enviar.focus(); await page.keyboard.press('Enter');
  await expect.poll(async () => (await cola(page)).length, { timeout: 60_000 }).toBe(0);
  expect(cortes).toBeGreaterThanOrEqual(2);
  expect(await sinVersiones(plotCorte)).toBe(1);
  expect(await cola(page)).toHaveLength(0);
  await ctx.close();
});

test('RF-24: separación por cuenta — otro productor en el mismo navegador no ve ni envía la cola ajena; la dueña la envía al volver', async ({ browser }) => {
  const ctx = await browser.newContext({ geolocation: { latitude: -1.051, longitude: -79.471, accuracy: 7 }, permissions: ['geolocation'] });
  await ctx.addInitScript(([t]) => { if (!localStorage.getItem('tl_token_productor') && !sessionStorage.getItem('tl_salio')) sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [prodTok] as const);
  const page = await ctx.newPage();
  await prepararCaptura(page, [plotCuenta]);
  await ctx.setOffline(true);
  await page.reload();
  await capturarUbicacion(page, plotCuenta);
  // Sin enviar, entra OTRA persona en este navegador.
  await page.evaluate(() => { sessionStorage.setItem('tl_salio', '1'); sessionStorage.removeItem('tl_token'); localStorage.removeItem('tl_token_productor'); });
  await ctx.setOffline(false);
  await entrar(page, PROD2);
  await page.goto(`/organizaciones/${orgId}/captura`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/pendientes? de enviar/)).toHaveCount(0);
  await page.waitForTimeout(3000);   // margen para un envío que NO debe ocurrir
  expect(await sinVersiones(plotCuenta)).toBe(0);      // la sesión de otra persona no envía capturas ajenas
  const guardadas = await cola(page);
  expect(guardadas).toHaveLength(1);                     // siguen en el teléfono, de su dueña
  // Vuelve la dueña: su captura se envía.
  await page.evaluate(() => { sessionStorage.removeItem('tl_token'); localStorage.removeItem('tl_token_productor'); });
  await entrar(page, PROD);
  await page.goto(`/organizaciones/${orgId}/captura`);
  await expect.poll(async () => (await cola(page)).length, { timeout: 60_000 }).toBe(0);
  await expect.poll(() => sinVersiones(plotCuenta)).toBe(1);
  await ctx.close();
});

test('D-62: una captura guardada SIN cifrar antes de este cambio se sigue mostrando y queda cifrada al abrir la aplicación', async ({ browser }) => {
  const me = await api('/api/v1/me', { token: prodTok });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto('/');
  // Cola de la versión anterior (base v1, registro en claro), sembrada en un perfil de navegador limpio.
  await page.evaluate(([userId, org]) => new Promise<void>((ok, ko) => {
    const r = indexedDB.open('terra-link-productor', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('outbox', { keyPath: 'operation_id' }).createIndex('owner', ['user_id', 'organization_id']);
    r.onerror = () => ko(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('outbox', 'readwrite');
      t.objectStore('outbox').put({ operation_id: crypto.randomUUID(), user_id: userId, organization_id: org, plot_id: 'x', label: 'Captura heredada LEGADO-EN-CLARO', state: 'ATTENTION', created_at: new Date().toISOString(),
        error: { code: 'CONFLICT', message: 'Motivo de ensayo' }, op: { operation_id: 'x', operation_type: 'PLOT_LOCATION_SAMPLE_CREATE', entity_id: 'x', base_version: 1, depends_on: [], captured_at: new Date().toISOString(), payload: { latitude: -1.111111 } } });
      t.oncomplete = () => { r.result.close(); ok(); };
      t.onerror = () => ko(t.error);
    };
  }), [me.id as string, orgId] as const);
  expect((await enClaro(page, ['LEGADO-EN-CLARO'])).hallados).toEqual(['LEGADO-EN-CLARO']);   // control: antes estaba en claro
  await entrar(page, PROD);
  await page.goto(`/organizaciones/${orgId}/captura`);
  await expect(page.getByText('Captura heredada LEGADO-EN-CLARO')).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await enClaro(page, ['LEGADO-EN-CLARO', '1.111111'])).hallados, { timeout: 15_000 }).toEqual([]);
  await page.reload();
  await expect(page.getByText('Captura heredada LEGADO-EN-CLARO')).toBeVisible({ timeout: 30_000 });     // sigue legible para su dueña
  await ctx.close();
});
