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
let adminTok = ''; let prodTok = ''; let orgId = ''; let plotA = ''; let plotB = ''; let plotC = ''; let plotD = '';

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
  plotA = (await api(`${base}/plots`, { method: 'POST', token: adminTok, body: { producer_id: p, plot_code: 'APP-A', crop: 'Cacao' } })).id;
  plotB = (await api(`${base}/plots`, { method: 'POST', token: adminTok, body: { producer_id: p, plot_code: 'APP-B', crop: 'Cacao' } })).id;
  plotC = (await api(`${base}/plots`, { method: 'POST', token: adminTok, body: { producer_id: p, plot_code: 'APP-C', crop: 'Cacao' } })).id;
  plotD = (await api(`${base}/plots`, { method: 'POST', token: adminTok, body: { producer_id: p, plot_code: 'APP-D', crop: 'Cacao' } })).id;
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
  // La página de la plataforma (no el dinosaurio del navegador) abre desde el equipo, con los datos guardados y su fecha.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText(/Estás viendo datos guardados en este teléfono el/)).toBeVisible();
  await ctx.setOffline(false);
  await ctx.close();
});

// 1×1 PNG sin metadatos (solo IHDR, IDAT, IEND).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');

test('productor sin señal: ubicación, vértices y foto quedan en el teléfono y se envían solos al volver la señal', async ({ browser }) => {
  const ctx = await browser.newContext({ geolocation: { latitude: -1.0461, longitude: -79.4672, accuracy: 8 }, permissions: ['geolocation'] });
  await ctx.addInitScript(([t]) => { if (!localStorage.getItem('tl_token_productor')) sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [prodTok] as const);
  const page = await ctx.newPage();
  const captura = `/organizaciones/${orgId}/captura`;
  await page.goto(captura);
  await page.waitForFunction(async () => !!navigator.serviceWorker.controller || (await navigator.serviceWorker.getRegistrations()).some((r) => r.active?.scriptURL.includes('/productor-sw.js')));
  // Con señal: abrir las dos parcelas (así quedan guardadas sus lecturas en el equipo).
  await page.reload();
  for (const [code, id] of [['APP-A', plotA], ['APP-B', plotB]]) {
    await page.locator('#cap-plotsel').selectOption(id);
    await expect(page.getByRole('heading', { name: new RegExp(`Ubicación y revisión: ${code}`) })).toBeVisible();
  }
  await page.waitForTimeout(1500);

  await ctx.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Estás viendo datos guardados en este teléfono el/)).toBeVisible();
  // 1) Ubicación de APP-A
  await page.locator('#cap-plotsel').selectOption(plotA);
  await page.getByRole('button', { name: /Ubicación del navegador/ }).click();
  await page.getByRole('button', { name: 'Capturar ubicación' }).click();
  await page.getByRole('button', { name: 'Guardar como nueva versión' }).click();
  await expect(page.getByText('Sin señal: la ubicación quedó guardada en este teléfono.')).toBeVisible();
  // 2) Foto de APP-A
  await page.locator('#fe-file').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await page.locator('#fe-title-in').fill('Foto del lindero');
  await page.getByRole('button', { name: 'Subir evidencia' }).click();
  await expect(page.getByText(/Sin señal: la foto quedó guardada en este teléfono/)).toBeVisible();
  // 3) Tres vértices de APP-B
  await page.locator('#cap-plotsel').selectOption(plotB);
  await page.getByRole('button', { name: /Polígono por vértices/ }).click();
  await expect(page.getByText('Sin señal: los vértices se guardan en este teléfono.')).toBeVisible();
  for (const [lat, lon] of [[-1.0461, -79.4672], [-1.0461, -79.4662], [-1.0471, -79.4662]]) {
    await ctx.setGeolocation({ latitude: lat, longitude: lon, accuracy: 6 });
    await page.getByRole('button', { name: 'Añadir vértice' }).click();
    await page.getByRole('button', { name: 'Guardar vértice en este teléfono' }).click();
    await expect(page.getByRole('button', { name: 'Añadir vértice' })).toBeVisible();
  }
  await expect(page.getByText('5 capturas guardadas en este teléfono, pendientes de enviar.')).toBeVisible();

  // Vuelve la señal: se envían solas.
  await ctx.setOffline(false);
  await expect(page.getByText(/capturas? guardadas? en este teléfono, pendientes? de enviar/)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText('El servidor no aceptó estas capturas hechas sin señal:')).toHaveCount(0);
  const base = `/api/v1/organizations/${orgId}`;
  const a = await api(`${base}/plots/${plotA}`, { token: adminTok });
  expect(a.current_version?.geometry?.type).toBe('Point');
  const docs = await api(`${base}/documents?owner_type=plot&owner_id=${plotA}`, { token: adminTok });
  expect((docs as Array<{ document_type: string }>).some((d) => d.document_type === 'FIELD_PHOTO')).toBe(true);
  const draft = await api(`${base}/plots/${plotB}/polygon-drafts/current`, { token: adminTok });
  expect(draft.draft?.vertices?.filter((v: { excluded: boolean }) => !v.excluded).length).toBe(3);
  // Con señal, el borrador aparece en la pantalla de siempre para revisarlo y confirmarlo.
  await page.getByRole('button', { name: 'Reintentar con señal' }).click();
  await expect(page.getByText('Borrador abierto')).toBeVisible();
  await ctx.close();
});

test('límites resueltos: parcela nueva sin señal, ubicación + polígono de la misma parcela y borrador abierto con señal continuado sin señal', async ({ browser }) => {
  const ctx = await browser.newContext({ geolocation: { latitude: -1.05, longitude: -79.47, accuracy: 7 }, permissions: ['geolocation'] });
  await ctx.addInitScript(([t]) => { if (!localStorage.getItem('tl_token_productor')) sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [prodTok] as const);
  const page = await ctx.newPage();
  await page.goto(`/organizaciones/${orgId}/captura`);
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).some((r) => r.active?.scriptURL.includes('/productor-sw.js')));
  await page.reload();
  const vertex = async (lat: number, lon: number, save: string) => {
    await ctx.setGeolocation({ latitude: lat, longitude: lon, accuracy: 6 });
    await page.getByRole('button', { name: 'Añadir vértice' }).click();
    await page.getByRole('button', { name: save }).click();
    await expect(page.getByRole('button', { name: 'Añadir vértice' })).toBeVisible();
  };
  // Con señal: en APP-D se abre un borrador y se guarda un vértice (queda guardado en el teléfono con su versión). APP-C se abre.
  await page.locator('#cap-plotsel').selectOption(plotD);
  await page.getByRole('button', { name: /Polígono por vértices/ }).click();
  await page.getByRole('button', { name: 'Iniciar captura de polígono' }).click();
  await vertex(-1.05, -79.47, 'Guardar vértice');
  await page.locator('#cap-plotsel').selectOption(plotC);
  await expect(page.getByRole('heading', { name: /Ubicación y revisión: APP-C/ })).toBeVisible();
  await page.waitForTimeout(1500);

  await ctx.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Estás viendo datos guardados en este teléfono el/)).toBeVisible();
  // 1) Parcela nueva sin señal, con ubicación, 3 vértices y una foto (con otra parcela ya elegida: no debe quedar a la vista)
  await page.locator('#cap-plotsel').selectOption(plotC);
  await expect(page.getByRole('heading', { name: /Ubicación y revisión: APP-C/ })).toBeVisible();
  await page.getByRole('button', { name: 'Registrar una parcela nueva' }).click();
  await page.locator('#np-code').fill('APP-N');
  await page.getByRole('button', { name: 'Crear parcela' }).click();
  await expect(page.getByText('Parcela registrada sin señal en este teléfono.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Ubicación y revisión: APP-N/ })).toBeVisible();
  await page.getByRole('button', { name: 'Capturar ubicación' }).click();
  await page.getByRole('button', { name: 'Guardar como nueva versión' }).click();
  await expect(page.getByText('Sin señal: la ubicación quedó guardada en este teléfono.')).toBeVisible();
  await page.getByRole('button', { name: /Polígono por vértices/ }).click();
  for (const [la, lo] of [[-1.05, -79.47], [-1.05, -79.469], [-1.051, -79.469]]) await vertex(la, lo, 'Guardar vértice en este teléfono');
  await page.locator('#fe-file').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await page.locator('#fe-title-in').fill('Foto de la parcela nueva');
  await page.getByRole('button', { name: 'Subir evidencia' }).click();
  await expect(page.getByText(/Sin señal: la foto quedó guardada en este teléfono/)).toBeVisible();
  // 2) APP-C: primero la ubicación y después el polígono, los dos sin señal
  await page.locator('#cap-plotsel').selectOption(plotC);
  await page.getByRole('button', { name: /Ubicación del navegador/ }).click();
  await page.getByRole('button', { name: 'Capturar ubicación' }).click();
  await page.getByRole('button', { name: 'Guardar como nueva versión' }).click();
  await page.getByRole('button', { name: /Polígono por vértices/ }).click();
  for (const [la, lo] of [[-1.06, -79.47], [-1.06, -79.469], [-1.061, -79.469]]) await vertex(la, lo, 'Guardar vértice en este teléfono');
  // 3) APP-D: se continúa el borrador abierto con señal
  await page.locator('#cap-plotsel').selectOption(plotD);
  await page.getByRole('button', { name: /Polígono por vértices/ }).click();
  await expect(page.getByText(/Continúas el borrador abierto con señal \(1 vértices\)/)).toBeVisible();
  for (const [la, lo] of [[-1.05, -79.469], [-1.051, -79.469]]) await vertex(la, lo, 'Guardar vértice en este teléfono');
  await expect(page.getByText('12 capturas guardadas en este teléfono, pendientes de enviar.')).toBeVisible();

  await ctx.setOffline(false);
  await expect(page.getByText(/capturas? guardadas? en este teléfono, pendientes? de enviar/)).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText('El servidor no aceptó estas capturas hechas sin señal:')).toHaveCount(0);
  const base = `/api/v1/organizations/${orgId}`;
  const all = await api(`${base}/plots?limit=100`, { token: adminTok });
  const nueva = (all.items as Array<{ id: string; plot_code: string }>).find((x) => x.plot_code === 'APP-N');
  expect(nueva).toBeTruthy();
  expect((await api(`${base}/plots/${nueva!.id}`, { token: adminTok })).current_version?.geometry?.type).toBe('Point');
  const active = (d: { draft: { vertices: Array<{ excluded: boolean }> } | null }) => d.draft?.vertices.filter((v) => !v.excluded).length;
  expect(active(await api(`${base}/plots/${nueva!.id}/polygon-drafts/current`, { token: adminTok }))).toBe(3);
  const docs = await api(`${base}/documents?owner_type=plot&owner_id=${nueva!.id}`, { token: adminTok });
  expect((docs as Array<{ document_type: string }>).some((d) => d.document_type === 'FIELD_PHOTO')).toBe(true);
  expect((await api(`${base}/plots/${plotC}`, { token: adminTok })).current_version?.geometry?.type).toBe('Point');
  expect(active(await api(`${base}/plots/${plotC}/polygon-drafts/current`, { token: adminTok }))).toBe(3);
  expect(active(await api(`${base}/plots/${plotD}/polygon-drafts/current`, { token: adminTok }))).toBe(3);
  // Con señal, la parcela nueva aparece en la lista de siempre con su identificador del servidor.
  await page.reload();
  await page.locator('#cap-plotsel').selectOption(nueva!.id);
  await expect(page.getByRole('link', { name: 'Abrir la ficha completa de la parcela' })).toBeVisible();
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
