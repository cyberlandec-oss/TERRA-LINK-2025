import { expect, test } from '@playwright/test';
import { randomBytes, randomUUID } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// A4 · Tarjeta «Análisis satelital de las parcelas del lote». El lote y sus parcelas son REALES (base E2E, datos sintéticos); el estado
// satelital y el encargo se SIMULAN en el navegador (`page.route`), porque el entorno E2E no tiene proveedor: el encargo real por parcela
// (permisos, idempotencia, auditoría) se prueba en `apps/api/test/lote-satelital.int-spec.ts`. Esta prueba acredita cómo se muestra.
test.describe.configure({ mode: 'serial' });
const ADMIN = { email: 'admin-lote-sat@e2e.local', password: randomBytes(12).toString('base64url') };
let org = ''; let token = ''; let lot = ''; const plots: string[] = [];

async function api(path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}

test('preparación: lote real con dos parcelas de origen', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  token = superTok;
  org = (await api('/api/v1/organizations', { method: 'POST', body: { name: 'Cooperativa Lote Satelital', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${org}/invitations`, { method: 'POST', body: { email: ADMIN.email, role_code: 'ORG_ADMIN' } });
  token = '';
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Admin', last_name: 'LoteSat', password: ADMIN.password } });
  token = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  const b = `/api/v1/organizations/${org}`;
  const producer = (await api(`${b}/producers`, { method: 'POST', body: { producer_code: 'LSE-1', legal_name: 'Finca Lote Satelital (sintética)' } })).id;
  const baba = (await api(`${b}/products`, { method: 'POST', body: { code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA', unit: 'KG' } })).id;
  const center = (await api(`${b}/locations`, { method: 'POST', body: { code: 'LSE', name: 'Centro LSE', location_type: 'COLLECTION_CENTER' } })).id;
  for (const [code, x] of [['LSE-A', -79.5], ['LSE-B', -79.4]] as const) {
    const id = (await api(`${b}/plots`, { method: 'POST', body: { producer_id: producer, plot_code: code, crop: 'Cacao' } })).id;
    await api(`${b}/plots/${id}/geometry-versions`, { method: 'POST', body: { expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Point', coordinates: [x, -1] }, area_declared_ha: 2 } });
    plots.push(id);
  }
  const today = new Date().toISOString().slice(0, 10);
  const d = (await api(`${b}/deliveries`, { method: 'POST', body: { operation_id: randomUUID(), producer_id: producer, product_id: baba, delivery_date: today, quantity_declared: '30', unit: 'KG', origins: plots.map((p) => ({ plot_id: p })), register: true } })).delivery;
  const r = (await api(`${b}/deliveries/${d.id}/receptions`, { method: 'POST', body: { operation_id: randomUUID(), location_id: center, received_at: new Date().toISOString(), weighing: { method: 'B', quantity: '30', unit: 'KG', weighed_on: today } } })).reception_id;
  lot = (await api(`${b}/lots`, { method: 'POST', body: { operation_id: randomUUID(), inputs: [{ reception_id: r, quantity: '30' }] } })).lot.id;
});

const resultado = (risk: string) => ({ is_synthetic: false, synthetic_warning: null, provenance: { provider_code: 'WHISP', dataset: null, dataset_version: null, analysis_date: null, resolution_m: null, method: null },
  coverage: { status: 'COVERED', note: '' }, confidence: null, confidence_note: null, limitations: '', indicators: { risk_pcrop: risk }, raw_evidence: null, conclusion: 'NOT_EVALUATED', conclusion_note: '' });
const trabajo = (status: string, result: unknown) => ({ id: randomUUID(), subject: { plot_version_id: 'v', geometry_hash: 'h', geometry_type: 'POINT' }, applies_to_current_version: true, is_ensayo: false,
  provider: { code: 'WHISP', kind: 'EXTERNAL_HTTP', adapter_contract_version: '0.1.0' }, operation: 'FOREST_COVER', period: { start: null, end: null }, status, outcome: null, outcome_note: '', attempts: 1, error_code: null,
  requested_at: '2026-12-29T10:00:00Z', finished_at: null, result });

test('el lote muestra una lectura por parcela y analiza todas con un botón; 390 px sin desborde', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), token);
  const page = await ctx.newPage();
  let pedido = false;
  const estado = () => ({ lot_code: 'L', plots_restricted: false, truncated: false, can_request: true, request_blocked_reason: null, supported_operations: ['FOREST_COVER'], ensayo_mode: false,
    note: 'Cada parcela se analiza por separado con su versión geométrica vigente. Un resultado del proveedor no es una conclusión jurídica ni prueba por sí solo la ausencia de deforestación.',
    summary: pedido ? { total: 2, with_result: 1, in_progress: 1, not_evaluated: 0 } : { total: 2, with_result: 1, in_progress: 0, not_evaluated: 1 },
    plots: [
      { plot_id: plots[0], plot_code: 'LSE-A', analysis_status: 'RESULT_AVAILABLE', can_request: true, request_blocked_reason: null, latest: { ...trabajo('COMPLETED', resultado('low')) } },
      { plot_id: plots[1], plot_code: 'LSE-B', analysis_status: pedido ? 'IN_PROGRESS' : 'NOT_EVALUATED', can_request: true, request_blocked_reason: null, latest: pedido ? trabajo('REQUESTED', null) : null },
    ] });
  await page.route(/\/lots\/[^/]+\/satellite$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(estado()) }));
  await page.route(/\/lots\/[^/]+\/satellite\/analyses$/, (route) => { pedido = true; return route.fulfill({ status: 201, contentType: 'application/json',
    body: JSON.stringify({ results: [{ plot_code: 'LSE-A', outcome: 'REQUESTED' }, { plot_code: 'LSE-B', outcome: 'REQUESTED' }], requested: 2, skipped: 0 }) }); });
  await page.goto(`/organizaciones/${org}/lotes/${lot}`);
  const tarjeta = page.getByRole('region', { name: 'Análisis satelital de las parcelas del lote' });
  await expect(tarjeta).toContainText('Parcelas de origen: 2 · con resultado: 1 · en curso: 0 · sin evaluar: 1');
  const tabla = tarjeta.getByRole('table', { name: 'Análisis satelital de las parcelas del lote' });
  await expect(tabla.getByRole('row', { name: /LSE-A/ })).toContainText('El proveedor indica riesgo bajo');
  await expect(tabla.getByRole('row', { name: /LSE-A/ })).toContainText('no prueba por sí solo la ausencia de deforestación');
  await expect(tabla.getByRole('row', { name: /LSE-B/ })).toContainText('Sin analizar');
  await tarjeta.getByRole('button', { name: /Analizar todas las parcelas del lote/ }).click();
  await expect(tarjeta).toContainText('Encargados: 2. No se pudieron encargar: 0.');
  await expect(tabla.getByRole('row', { name: /LSE-B/ })).toContainText('Análisis en curso');
  await expect(tabla.getByRole('link', { name: 'LSE-A' })).toHaveAttribute('href', `/organizaciones/${org}/parcelas/${plots[0]}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await ctx.close();
});
