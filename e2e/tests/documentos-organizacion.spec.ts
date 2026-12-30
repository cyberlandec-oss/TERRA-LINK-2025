import { expect, test, type Browser } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// DOCUMENTOS DE LA ORGANIZACIÓN Y LISTA DE VERIFICACIÓN (2026-12-14), en navegador y con datos SINTÉTICOS:
// la administración aporta el RUC con el titular «la propia organización»; otra persona (Responsable EUDR) lo revisa, y la lista de verificación pasa de
// «Sin aportar» a «Pendiente de revisión» y a «Aceptado y vigente» sin bloquear nada; el Operador de recepción aporta un soporte desde la entrega con el
// catálogo acotado a ese tipo. NO se demuestra que los documentos sean exigibles ni auténticos.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-docorg@e2e.local', password: randomBytes(12).toString('base64url') };
const REVISOR = { email: 'revisor-docorg@e2e.local', password: randomBytes(12).toString('base64url') };
const RECEPCION = { email: 'recepcion-docorg@e2e.local', password: randomBytes(12).toString('base64url') };
let token: string; let orgUrl: string; let deliveryId = '';
const pdf = (m: string) => Buffer.from(`%PDF-1.4\n% documento sintético ${m} ${randomBytes(4).toString('hex')}\n%%EOF\n`);

async function open(browser: Browser, t: string, viewport?: { width: number; height: number }) {
  const ctx = await browser.newContext(viewport ? { viewport } : {});
  await ctx.addInitScript((tk) => sessionStorage.setItem('tl_token', tk), t);
  return { ctx, page: await ctx.newPage() };
}

test('preparación: organización, administración, revisora y operador de recepción', async ({ browser }) => {
  const sp = await (await browser.newContext()).newPage();
  await sp.goto('/');
  await sp.getByLabel('Correo').fill(SUPER_EMAIL);
  await sp.getByLabel('Contraseña', { exact: true }).fill(process.env.E2E_SUPER_PASSWORD!);
  await sp.getByRole('button', { name: 'Iniciar sesión' }).click();
  await sp.getByLabel('Nombre').fill('Cooperativa Documentos Organización');
  await sp.getByLabel('Tipo de organización (catálogo provisional, no concede permisos)').selectOption({ label: 'Cooperativa' });
  await sp.getByRole('button', { name: 'Crear organización' }).click();
  await sp.getByRole('link', { name: 'Cooperativa Documentos Organización' }).click();
  await sp.getByRole('link', { name: 'Incorporar administrador' }).click();
  await sp.getByLabel('Correo', { exact: true }).last().fill(ADMIN.email);
  await sp.getByLabel('Rol').selectOption({ label: 'Administrador de organización' });
  await sp.getByRole('button', { name: 'Generar enlace de invitación' }).click();
  const link = await sp.getByLabel('Enlace de invitación').inputValue();
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  await page.getByLabel('Nombre').fill('Ana');
  await page.getByLabel('Apellido').fill('Documentos');
  await page.getByLabel('Contraseña (mínimo 12 caracteres)').fill(ADMIN.password);
  await page.getByLabel('Repite la contraseña').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Aceptar invitación' }).click();
  await expect(page.getByRole('link', { name: 'Documentos', exact: true })).toBeVisible();
  orgUrl = page.url().split('/organizaciones/')[0] + '/organizaciones/' + page.url().split('/organizaciones/')[1].split('/')[0];
  token = (await page.evaluate(() => sessionStorage.getItem('tl_token')))!;
  const orgId = orgUrl.split('/organizaciones/')[1];
  for (const [u, rol, n] of [[REVISOR, 'EUDR_MANAGER', 'Rosa'], [RECEPCION, 'RECEPTION_OPERATOR', 'Raúl']] as const) {
    const inv = await page.request.post(`${API_URL}/api/v1/organizations/${orgId}/invitations`, { headers: { authorization: `Bearer ${token}` }, data: { email: u.email, role_code: rol } });
    expect(inv.status()).toBe(201);
    expect((await page.request.post(`${API_URL}/api/v1/invitations/accept`, { data: { token: (await inv.json()).token, first_name: n, last_name: 'Documentos', password: u.password } })).status()).toBe(200);
  }
});

const tokenDe = async (request: import('@playwright/test').APIRequestContext, u: { email: string; password: string }) => {
  const r = await request.post(`${API_URL}/api/v1/auth/login`, { data: { email: u.email, password: u.password } });
  expect(r.status()).toBe(200);
  return (await r.json()).access_token as string;
};

test('la administración aporta el RUC a la propia organización y la lista lo muestra pendiente de revisión; aceptar lo propio se rechaza', async ({ browser }) => {
  const { ctx, page } = await open(browser, token);
  await page.goto(`${orgUrl}/documentos`);
  const lista = page.getByRole('table', { name: 'De la organización' });
  await expect(lista).toContainText('RUC de la organización');
  await expect(lista.getByRole('row', { name: /RUC de la organización/ })).toContainText('Sin aportar');
  await expect(lista.getByRole('row', { name: /RUC de la organización/ })).toContainText('Responsable EUDR (otra persona)');
  await page.getByLabel('Tipo de documento').selectOption({ label: 'RUC de la organización' });
  await page.getByLabel('Titular').selectOption({ label: 'Organización' });
  await expect(page.getByLabel('Organización', { exact: true })).toContainText('La propia organización');
  await page.getByLabel('Organización', { exact: true }).selectOption({ label: 'La propia organización' });
  await page.getByLabel('Título').fill('RUC sintético de la cooperativa');
  await page.getByLabel('Archivo').setInputFiles({ name: 'ruc.pdf', mimeType: 'application/pdf', buffer: pdf('ruc') });
  await page.getByRole('button', { name: 'Subir documento' }).click();
  await expect(page.getByRole('list', { name: 'Etapas de la carga' })).toContainText('Análisis antimalware: limpio');
  await page.reload();
  await expect(page.getByRole('table', { name: 'De la organización' }).getByRole('row', { name: /RUC de la organización/ })).toContainText('Pendiente de revisión');
  await page.getByRole('link', { name: 'RUC sintético de la cooperativa' }).first().click();
  await page.getByLabel('Motivo de la revisión').fill('Intento de aceptar lo propio');
  await page.getByRole('button', { name: 'Aceptar versión' }).click();
  await expect(page.getByText(/SELF_REVIEW_NOT_ALLOWED|no puede revisar|otra persona/i).first()).toBeVisible(); // separación de funciones: lo propio lo revisa otra persona
  await ctx.close();
});

test('otra persona (Responsable EUDR) acepta el RUC y la lista pasa a «Aceptado y vigente» sin bloquear nada; 390 px sin desborde', async ({ browser }) => {
  const { ctx, page } = await open(browser, await tokenDe((await browser.newContext()).request, REVISOR), { width: 390, height: 844 });
  await page.goto(`${orgUrl}/documentos`);
  await page.getByRole('link', { name: 'RUC sintético de la cooperativa' }).first().click();
  await page.getByLabel('Motivo de la revisión').fill('Coincide con el RUC sintético');
  await page.getByRole('button', { name: 'Aceptar versión' }).click();
  await expect(page.getByText(/Revisión humana: aceptada por .+ Motivo: Coincide con el RUC sintético/)).toBeVisible();
  await page.goto(`${orgUrl}/documentos`);
  await expect(page.getByRole('table', { name: 'De la organización' }).getByRole('row', { name: /RUC de la organización/ })).toContainText('Aceptado y vigente');
  await expect(page.getByText(/No bloquea despachos ni acredita cumplimiento legal/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.goto(`${orgUrl}/diligencia`); // la misma lista, en debida diligencia
  await expect(page.getByRole('heading', { name: 'Documentos para exportar: lista de verificación' })).toBeVisible();
  await ctx.close();
});

test('el Operador de recepción aporta un soporte desde la entrega con el catálogo acotado; no ve la lista de documentos', async ({ browser }) => {
  const h = { authorization: `Bearer ${token}` };
  const orgId = orgUrl.split('/organizaciones/')[1];
  const o = `${API_URL}/api/v1/organizations/${orgId}`;
  const adm = await (await browser.newContext()).newPage();
  const producer = await (await adm.request.post(`${o}/producers`, { headers: h, data: { producer_code: 'DOCORG-1', legal_name: 'Finca Documentos Organización' } })).json();
  await adm.request.post(`${o}/products`, { headers: h, data: { code: 'CACAO_BABA_DOCORG', name: 'Cacao en baba DOCORG', product_state: 'CACAO_BABA', unit: 'KG' } });
  const prod = (await (await adm.request.get(`${o}/products?limit=100`, { headers: h })).json()).items.find((p: { code: string }) => p.code === 'CACAO_BABA_DOCORG').id as string;
  const hoy = new Date().toISOString().slice(0, 10);
  const d = (await (await adm.request.post(`${o}/deliveries`, { headers: h, data: { operation_id: crypto.randomUUID(), producer_id: producer.id, product_id: prod, delivery_date: hoy, quantity_declared: '100', unit: 'KG', register: true } })).json()).delivery;
  deliveryId = d.id;
  const { ctx, page } = await open(browser, await tokenDe(adm.request, RECEPCION));
  await page.goto(`${orgUrl}/entregas/${deliveryId}`);
  await expect(page.getByRole('heading', { name: 'Soportes documentales' })).toBeVisible();
  await expect(page.getByText(/Aporta aquí el soporte/)).toBeVisible();
  const tipos = await page.getByLabel('Tipo de documento').locator('option').allTextContents();
  expect(tipos.filter((x) => x && x !== 'Selecciona…')).toEqual(['Soporte de entrega']);
  await page.getByLabel('Tipo de documento').selectOption({ label: 'Soporte de entrega' });
  await page.getByLabel('Título').fill('Guía de remisión sintética');
  await page.getByLabel('Archivo').setInputFiles({ name: 'guia.pdf', mimeType: 'application/pdf', buffer: pdf('guia') });
  await page.getByRole('button', { name: 'Subir documento' }).click();
  await expect(page.getByRole('list', { name: 'Etapas de la carga' })).toContainText('Análisis antimalware: limpio');
  await expect(page.getByRole('status').filter({ hasText: 'Documento registrado' })).toContainText('Guía de remisión sintética');
  // Tras registrarlo, el formulario queda limpio: el siguiente documento no hereda título, fechas ni archivo.
  await expect(page.getByLabel('Título')).toHaveValue('');
  await expect(page.getByLabel(/Fecha de vencimiento/)).toHaveValue('');
  await expect(page.getByLabel('Tipo de documento')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Subir documento' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Guía de remisión sintética' })).toHaveCount(0); // sin lectura de documentos no hay enlace al detalle
  // No ve la lista de documentos: acceso directo denegado, con explicación.
  await page.goto(`${orgUrl}/documentos`);
  await expect(page.getByText('Tu rol no permite consultar documentos.')).toBeVisible();
  await ctx.close();
});
