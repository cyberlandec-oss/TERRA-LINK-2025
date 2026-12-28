import { test, expect } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, WEB_URL, SUPER_EMAIL } from '../env';

// D-59 §5: la administración prepara una zona de imagen de campo desde la web, a partir de parcelas; el técnico no tiene la pantalla.
test('Zonas satelitales de campo: ORG_ADMIN la pide desde parcelas y queda en cola; el técnico no la ve; 390 px', async ({ browser }) => {
  const suffix = randomBytes(5).toString('hex');
  async function api(path: string, token = '', method = 'GET', body?: unknown) {
    const r = await fetch(API_URL + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    expect(r.status, `${method} ${path}`).toBeLessThan(300); return r.json();
  }
  const superToken = (await api('/api/v1/auth/login', '', 'POST', { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD })).access_token;
  const org = (await api('/api/v1/organizations', superToken, 'POST', { name: `Zonas ${suffix}`, organization_type: 'COOPERATIVE', country: 'EC' })).id;
  const base = `/api/v1/organizations/${org}`;
  async function actor(role: string, by: string) { const email = `${role}-z-${suffix}@e2e.local`; const password = randomBytes(18).toString('base64url'); const inv = await api(base + '/invitations', by, 'POST', { email, role_code: role }); await api('/api/v1/invitations/accept', '', 'POST', { token: inv.token, first_name: 'Zona', last_name: 'Sintética', password }); return (await api('/api/v1/auth/login', '', 'POST', { email, password })).access_token as string; }
  const admin = await actor('ORG_ADMIN', superToken); const tech = await actor('FIELD_TECHNICIAN', admin);
  const producer = (await api(base + '/producers', admin, 'POST', { producer_code: 'Z-PROD', legal_name: 'Finca zona sintética' })).id;
  const plot = (await api(base + '/plots', admin, 'POST', { producer_id: producer, plot_code: 'Z-PAR-1', crop: 'Cacao' })).id;
  await api(`${base}/plots/${plot}/geometry-versions`, admin, 'POST', { expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Polygon', coordinates: [[[-80.26, -0.87], [-80.256, -0.87], [-80.256, -0.866], [-80.26, -0.866], [-80.26, -0.87]]] }, area_declared_ha: 1 });
  const open = async (token: string) => { const ctx = await browser.newContext({ baseURL: WEB_URL, viewport: { width: 390, height: 844 } }); await ctx.addInitScript(([t]) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [token]); return { ctx, page: await ctx.newPage() }; };
  const a = await open(admin);
  await a.page.goto(`/organizaciones/${org}/zonas-campo`);
  await expect(a.page.getByRole('heading', { name: 'Zonas satelitales de campo' })).toBeVisible();
  await expect(a.page.getByText('Solo el rectángulo de la zona y la fecha viajan')).toBeVisible();
  await a.page.getByLabel('Nombre de la zona').fill('Fincas sintéticas');
  await expect(a.page.getByRole('button', { name: 'Preparar zona' })).toBeDisabled();
  await a.page.getByRole('checkbox', { name: /Z-PAR-1/ }).check();
  await a.page.getByRole('button', { name: 'Preparar zona' }).click();
  await expect(a.page.getByText(/Zona «Fincas sintéticas» en cola \(1\.6 × 1\.5 km\)/)).toBeVisible();
  await expect(a.page.getByRole('table', { name: 'Zonas de imagen' }).getByText('1 parcela(s)', { exact: false })).toBeVisible();
  const zones = (await api(`${base}/field-imagery/zones`, admin)).items as Array<{ name: string; bounds: number[]; source_plot_count: number }>;
  expect(zones).toHaveLength(1); expect(zones[0]).toMatchObject({ name: 'Fincas sintéticas', source_plot_count: 1, bounds: [-80.265, -0.875, -80.251, -0.861] });
  await a.ctx.close();
  const t = await open(tech);
  await t.page.goto(`/organizaciones/${org}/zonas-campo`);
  await expect(t.page.getByText('Solo la administración de la organización prepara zonas')).toBeVisible();
  await t.ctx.close();
});
