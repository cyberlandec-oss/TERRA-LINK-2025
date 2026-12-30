import { expect, test, type Browser } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// CONCESIÓN DE EMBARQUE CON DOCUMENTOS DE LA ORGANIZACIÓN (migración 0083), en navegador y con datos SINTÉTICOS: la administración marca la casilla propia (que exige la de
// documentos de exportación), el destinatario externo ve el RUC ya aceptado marcado «de la organización exportadora» y no ve el SURO sin aceptar. NO se demuestra que los
// documentos sean exigibles ni auténticos.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-cdo@e2e.local', password: randomBytes(12).toString('base64url') };
const REVISOR = { email: 'revisor-cdo@e2e.local', password: randomBytes(12).toString('base64url') };
const EXPORTA = { email: 'exporta-cdo@e2e.local', password: randomBytes(12).toString('base64url') };
const ADMIN_B = { email: 'admin-cdo-b@e2e.local', password: randomBytes(12).toString('base64url') };
const EXTERNO = { email: 'externo-cdo@e2e.local', password: randomBytes(12).toString('base64url') };
const tok: Record<string, string> = {};
let orgA = ''; let orgB = ''; let embarque = '';

async function api(path: string, init: { method?: string; body?: unknown; form?: FormData; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { ...(init.form ? {} : { 'content-type': 'application/json' }), ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}
async function abrir(browser: Browser, quien: string, ruta: string, viewport?: { width: number; height: number }) {
  const ctx = await browser.newContext(viewport ? { viewport } : {});
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), tok[quien]);
  const page = await ctx.newPage();
  await page.goto(ruta);
  return { ctx, page };
}
const subirOrg = async (tipo: string, titulo: string) => {
  const f = new FormData();
  f.append('operation_id', crypto.randomUUID()); f.append('document_type', tipo); f.append('owner_type', 'organization'); f.append('owner_id', orgA); f.append('title', titulo);
  f.append('file', new Blob([`%PDF-1.4\n% ${titulo} ${randomBytes(4).toString('hex')}\n%%EOF\n`], { type: 'application/pdf' }), `${tipo}.pdf`);
  const d = (await api(`/api/v1/organizations/${orgA}/documents`, { method: 'POST', form: f, token: tok.admin })).document;
  return { id: d.id as string, version: d.versions[0].id as string };
};

test('preparación: organización exportadora con RUC aceptado, SURO sin aceptar y un embarque; destinatario externo de otra organización', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgA = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Exportadora Concesión Docs A', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  orgB = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Importador Concesión Docs B', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const alta = async (org: string, u: { email: string; password: string }, rol: string, por: string) => {
    const inv = await api(`/api/v1/organizations/${org}/invitations`, { method: 'POST', token: por, body: { email: u.email, role_code: rol } });
    await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Prueba', last_name: 'ConcesionDocs', password: u.password } });
    return (await api('/api/v1/auth/login', { method: 'POST', body: { email: u.email, password: u.password } })).access_token as string;
  };
  tok.admin = await alta(orgA, ADMIN, 'ORG_ADMIN', superTok);
  tok.revisor = await alta(orgA, REVISOR, 'EUDR_MANAGER', tok.admin);
  tok.exporta = await alta(orgA, EXPORTA, 'EXPORT_MANAGER', tok.admin);
  tok.adminB = await alta(orgB, ADMIN_B, 'ORG_ADMIN', superTok);
  tok.externo = await alta(orgB, EXTERNO, 'BUYER', tok.adminB);
  const ruc = await subirOrg('ORG_RUC', 'RUC sintético CDO');
  await subirOrg('ORG_SURO_REGISTRY', 'SURO sintético CDO'); // queda sin aceptar
  await api(`/api/v1/organizations/${orgA}/documents/${ruc.id}/versions/${ruc.version}/reviews`, { method: 'POST', token: tok.revisor, body: { decision: 'ACCEPTED', reason: 'Coincide con el RUC sintético' } });
  const b = `/api/v1/organizations/${orgA}`;
  const centro = (await api(`${b}/locations`, { method: 'POST', token: tok.admin, body: { code: 'CDO-C', name: 'Centro CDO', location_type: 'COLLECTION_CENTER' } })).id;
  const comprador = (await api(`${b}/buyers`, { method: 'POST', token: tok.exporta, body: { operation_id: crypto.randomUUID(), code: 'IMP-CDO', name: 'Importador sintético', country: 'NL' } })).buyer.id;
  embarque = (await api(`${b}/shipments`, { method: 'POST', token: tok.exporta, body: { operation_id: crypto.randomUUID(), buyer_id: comprador, destination_country: 'NL', origin_location_id: centro } })).shipment.id;
  const f = new FormData();
  f.append('operation_id', crypto.randomUUID()); f.append('document_type', 'PACKING_LIST'); f.append('owner_type', 'shipment'); f.append('owner_id', embarque); f.append('title', 'Lista de empaque CDO');
  f.append('file', new Blob([`%PDF-1.4\n% lista ${randomBytes(4).toString('hex')}\n%%EOF\n`], { type: 'application/pdf' }), 'lista.pdf');
  await api(`${b}/documents`, { method: 'POST', form: f, token: tok.exporta });
});

test('administración: la casilla de documentos de la organización solo aparece con la de exportación y la revisión previa la nombra', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 'admin', `/organizaciones/${orgA}/concesiones`);
  await page.getByLabel('Tipo de recurso').selectOption({ label: 'Embarque' });
  const casilla = page.getByRole('checkbox', { name: /documentos de la organización ya aceptados/ });
  await expect(casilla).toHaveCount(0); // sin documentos de exportación no se ofrece
  await page.getByLabel('Recurso a compartir').selectOption({ index: 1 });
  await page.getByRole('checkbox', { name: /Compartir los documentos de exportación del embarque/ }).check();
  await expect(casilla).toBeVisible();
  await casilla.check();
  await page.getByRole('checkbox', { name: /Permitir también descargar/ }).check();
  await page.getByLabel('Correo exacto de la cuenta destinataria').fill(EXTERNO.email);
  await page.getByLabel(/^Motivo \(queda en la auditoría\)/).fill('Documentos del exportador (ensayo)');
  await page.getByRole('button', { name: 'Revisar antes de otorgar' }).click();
  await expect(page.getByRole('region', { name: /Revisa antes de otorgar/ })).toContainText('documentos de la organización aceptados');
  await page.getByRole('button', { name: 'Confirmar y otorgar' }).click();
  await expect(page.getByText(/Concesión otorgada/)).toBeVisible();
  await expect(page.getByRole('table', { name: 'Concesiones' }).locator('tbody tr').first()).toContainText('documentos de la organización aceptados');
  await ctx.close();
});

test('destinatario externo: ve el RUC aceptado marcado como de la organización exportadora, y no el SURO sin aceptar; 390 px sin desborde', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, 'externo', '/compartido', { width: 390, height: 844 });
  await page.getByRole('button', { name: 'Ver' }).first().click();
  const tabla = page.getByRole('table', { name: 'Documentos de exportación' });
  await expect(tabla).toContainText('RUC sintético CDO');
  await expect(tabla).toContainText('de la organización exportadora');
  await expect(tabla).toContainText('Lista de empaque CDO');
  await expect(tabla).not.toContainText('SURO sintético CDO');
  await expect(page.getByText(/Incluye documentos de la organización exportadora ya aceptados/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await ctx.close();
});
