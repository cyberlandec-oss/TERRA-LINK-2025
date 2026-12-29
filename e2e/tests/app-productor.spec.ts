import { expect, test, type Browser } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// D-59 corregida (2026-12-29): la plataforma se puede INSTALAR como aplicación solo cuando entra el productor.
// Comprueba que al productor se le declaran el manifiesto y el service worker (lo que hace aparecer «Instalar» en Chrome/Edge),
// que a la administración no, que la aplicación instalada abre la misma web (start_url de la plataforma) y que, sin señal,
// una página ya abierta vuelve a abrirse desde el equipo. No hay pantallas ni pestañas nuevas.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-app@e2e.local', password: randomBytes(12).toString('base64url') };
const PROD = { email: 'productor-app@e2e.local', password: randomBytes(12).toString('base64url') };
let adminTok = ''; let prodTok = ''; let orgId = '';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}
async function abrir(browser: Browser, token: string, path: string) {
  const ctx = await browser.newContext();
  await ctx.addInitScript(([t]) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [token] as const);
  const page = await ctx.newPage();
  await page.goto(path);
  return { ctx, page };
}

test('preparación: organización, administración y productor vinculado', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa App Productor', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const alta = async (u: { email: string; password: string }, rol: string, por: string) => {
    const inv = await api(`/api/v1/organizations/${orgId}/invitations`, { method: 'POST', token: por, body: { email: u.email, role_code: rol } });
    await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'App', last_name: 'Productor', password: u.password } });
  };
  await alta(ADMIN, 'ORG_ADMIN', superTok);
  adminTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  await alta(PROD, 'PRODUCER', adminTok);
  prodTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: PROD.email, password: PROD.password } })).access_token;
  const base = `/api/v1/organizations/${orgId}`;
  const members = await api(`${base}/members`, { token: adminTok });
  const mem = ((Array.isArray(members) ? members : members.members) as Array<{ email: string; membership_id: string }>).find((m) => m.email === PROD.email)!.membership_id;
  const p = (await api(`${base}/producers`, { method: 'POST', token: adminTok, body: { producer_code: 'APP-P', legal_name: 'Finca App (sintética)' } })).id;
  const det = await api(`${base}/producers/${p}`, { token: adminTok });
  await api(`${base}/producers/${p}/self-membership`, { method: 'PUT', token: adminTok, body: { expected_version: det.row_version, membership_id: mem, reason: 'Alta del productor en la plataforma' } });
});

test('productor: la web se declara instalable (manifiesto + service worker) y abre sin señal la página ya vista', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, prodTok, `/organizaciones/${orgId}/mi-finca`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/productor.webmanifest');
  const manifest = await (await page.request.get('/productor.webmanifest')).json();
  expect(manifest).toMatchObject({ display: 'standalone', start_url: '/?app=productor', scope: '/' });
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).some((r) => r.active?.scriptURL.endsWith('/productor-sw.js')));
  // El menú es el de siempre: ninguna pestaña de «sin conexión».
  await expect(page.getByRole('link', { name: /sin conexión/i })).toHaveCount(0);
  await page.reload(); // ya controlada por el service worker: guarda la página
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await ctx.setOffline(true);
  await page.reload();
  // La página de la plataforma (no el dinosaurio del navegador) abre desde el equipo; los datos que pida a la API dirán que no hay conexión.
  await expect(page.getByText('Sin conexión con el servidor.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Reintentar/ })).toBeVisible();
  await ctx.setOffline(false);
  await ctx.close();
});

test('administración: no se declara instalable y se retira lo que hubiera de un productor en este navegador', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, adminTok, `/organizaciones/${orgId}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  for (const href of ['/campo-offline', `/organizaciones/${orgId}/zonas-campo`]) {
    const r = await page.request.get(href); expect(r.status()).toBe(404); // pantallas apartes retiradas
  }
  await ctx.close();
});
