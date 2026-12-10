import { test, expect } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// Hoja de campo exportada por Excel en español (Windows-1252, «;», X = latitud, Y = longitud con
// puntos de miles y celdas #¡VALOR!). Datos sintéticos: no son fincas reales.
const rows = ['Nro.;X;Y;Z', '1;0.0500;-79.123.456;1200', '2;-1.2345;-7.912.345.678;S/D', '3;0.0600;-79.200.000;'];
const excel = (extra: string[] = []) => Buffer.from([...rows, ...extra].join('\r\n') + '\r\n', 'latin1');

test('PRODUCER importa puntos ≤ 4 ha desde un CSV de Excel sin modificar el archivo', async ({ browser }) => {
  test.setTimeout(90000);
  const suffix = randomBytes(5).toString('hex');
  async function api(path: string, token = '', method = 'GET', body?: unknown) {
    const r = await fetch(API_URL + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    expect(r.status, `${method} ${path}`).toBeLessThan(300);
    return r.json();
  }
  const superToken = (await api('/api/v1/auth/login', '', 'POST', { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD })).access_token;
  const org = (await api('/api/v1/organizations', superToken, 'POST', { name: `Puntos Excel ${suffix}`, organization_type: 'COOPERATIVE', country: 'EC' })).id;
  async function account(code: string, by: string) {
    const email = `${code.toLowerCase()}-xl-${suffix}@e2e.local`, password = randomBytes(18).toString('base64url');
    const invite = await api(`/api/v1/organizations/${org}/invitations`, by, 'POST', { email, role_code: code });
    await api('/api/v1/invitations/accept', '', 'POST', { token: invite.token, first_name: 'Prueba', last_name: 'Sintética', password });
    return { email, token: (await api('/api/v1/auth/login', '', 'POST', { email, password })).access_token as string };
  }
  const admin = await account('ORG_ADMIN', superToken);
  const producer = await account('PRODUCER', admin.token);
  const own = await api(`/api/v1/organizations/${org}/producers`, admin.token, 'POST', { producer_code: 'XL-OWN', legal_name: 'Finca sintética de puntos' });
  const members = await api(`/api/v1/organizations/${org}/members`, admin.token);
  const membership = (Array.isArray(members) ? members : members.members).find((m: { email: string }) => m.email === producer.email);
  await api(`/api/v1/organizations/${org}/producers/${own.id}/self-membership`, admin.token, 'PUT', { expected_version: own.row_version, membership_id: membership.membership_id, reason: 'Validar puntos desde Excel' });

  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await ctx.addInitScript(value => sessionStorage.setItem('tl_token', value), producer.token);
  const page = await ctx.newPage();
  try {
    await page.goto(`/organizaciones/${org}/importar-parcelas`);
    // 1) Con una celda #¡VALOR! el lote completo queda bloqueado y se explica la causa.
    await page.getByLabel('Archivo de parcelas').setInputFiles({ name: 'Datos prueba.csv', mimeType: 'text/csv', buffer: excel(['4;#¡VALOR!;#¡VALOR!;S/D']) });
    await page.getByRole('button', { name: 'Identificar archivo', exact: true }).click();
    await expect(page.getByText('Codificación: Windows-1252 (CSV guardado por Excel)')).toBeVisible();
    await expect(page.getByText('Detectado: punto y coma')).toBeVisible();
    // Columnas sugeridas por nombre habitual; modalidad de punto por fila.
    await expect(page.getByLabel('Estructura de los datos')).toHaveValue('POINT');
    await expect(page.locator('#map-plot_code')).toHaveValue('Nro.');
    await expect(page.locator('#map-x')).toHaveValue('X');
    await page.getByLabel('CRS de origen (código EPSG)').fill('EPSG:4326');
    await page.getByLabel('Cultivo común si no hay columna').fill('Cacao');
    await page.getByRole('button', { name: 'Convertir y revisar', exact: true }).click();
    await expect(page.getByText('3 filas con X e Y invertidas')).toBeVisible();
    const swapped = page.waitForResponse(r => r.url().endsWith('/preview'));
    await page.getByRole('button', { name: 'Intercambiar X e Y y revisar', exact: true }).click();
    const blocked = await (await swapped).json();
    expect(blocked).toMatchObject({ can_commit: false, summary: { create: 3, error: 1 } });
    await expect(page.locator('#map-x')).toHaveValue('Y');
    await page.getByRole('button', { name: 'Revisar fila 5', exact: true }).click();
    await expect(page.getByText(/error de la hoja de cálculo/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar importación', exact: true })).toBeDisabled();

    // 2) El mismo patrón sin celdas de error: puntos visibles en mapa y guardados.
    await page.getByLabel('Archivo de parcelas').setInputFiles({ name: 'Datos prueba.csv', mimeType: 'text/csv', buffer: excel() });
    await page.getByRole('button', { name: 'Identificar archivo', exact: true }).click();
    await expect(page.locator('#map-plot_code')).toHaveValue('Nro.');
    await page.getByLabel('CRS de origen (código EPSG)').fill('EPSG:4326');
    await page.getByLabel('Cultivo común si no hay columna').fill('Cacao');
    await page.locator('#map-x').selectOption('Y');
    await page.locator('#map-y').selectOption('X');
    const ok = page.waitForResponse(r => r.url().endsWith('/preview'));
    await page.getByRole('button', { name: 'Convertir y revisar', exact: true }).click();
    const preview = await (await ok).json();
    expect(preview).toMatchObject({ can_commit: true, summary: { create: 3, error: 0 } });
    expect(preview.rows.map((r: { geometry: { coordinates: number[] } }) => r.geometry.coordinates)).toEqual([[-79.123456, 0.05], [-79.12345678, -1.2345], [-79.2, 0.06]]);
    await expect(page.getByText('3 filas con decimal reinterpretado')).toBeVisible();
    await expect(page.getByText(/Basta como geolocalización si la parcela mide 4 ha o menos/)).toBeVisible();
    await expect(page.getByLabel('Mapa de revisión de parcela')).toBeVisible();
    await page.getByLabel('Motivo de la importación o corrección').fill('Puntos sintéticos desde Excel');
    await page.getByRole('button', { name: 'Confirmar importación', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Importación guardada', exact: true })).toBeVisible();
    await page.getByRole('link', { name: '2', exact: true }).click();
    await expect(page.getByRole('heading', { name: '2', exact: true })).toBeVisible();
    const plotId = new URL(page.url()).pathname.split('/').pop()!;
    const plot = await api(`/api/v1/organizations/${org}/plots/${plotId}`, producer.token);
    expect(plot.producer.id).toBe(own.id);
    expect(plot.current_version.geometry).toEqual({ type: 'Point', coordinates: [-79.12345678, -1.2345] });
  } finally { await ctx.close(); }
});
