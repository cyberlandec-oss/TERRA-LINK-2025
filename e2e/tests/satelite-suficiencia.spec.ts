import { expect, test } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// SAT-07 F3: tarjeta «Suficiencia de la evidencia» de la parcela. La API se SIMULA en el navegador (`page.route`) con la forma del contrato: esta prueba acredita
// cómo se MUESTRA y qué ENVÍA la pantalla (cuatro conceptos separados, vigente/vencida/sustituida, sin conclusión regulatoria, rol sin permiso, denegación por
// separación de funciones). La lógica del servidor la acreditan `satellite-suficiencia.int-spec.ts` y `satelite-riesgo-expediente.int-spec.ts` contra PostgreSQL real.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-suf@e2e.local', password: randomBytes(12).toString('base64url') };
let orgId = ''; let plotId = ''; let token = '';
const RESULT_ID = '22222222-2222-4222-8222-222222222222';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status}`);
  return body;
}

const ficha = () => ({
  plot: { id: plotId, plot_code: 'SUF-1', current_version_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, can_request: false, request_blocked_reason: 'No se encarga en esta prueba.',
  provider_kind: 'EXTERNAL_HTTP', ensayo_mode: false, fixture_scenarios: [], provider_selection: { status: 'SELECTED', provider_code: 'WHISP' }, analysis_status: 'RESULT_AVAILABLE',
  jobs: [{
    id: '11111111-1111-4111-8111-111111111111', plot_id: plotId, subject: { plot_version_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', geometry_hash: 'f'.repeat(64), geometry_type: 'POLYGON' },
    applies_to_current_version: true, is_ensayo: false, provider: { code: 'WHISP', kind: 'EXTERNAL_HTTP', adapter_contract_version: 'TL_SAT_ADAPTER 0.1.0' }, operation: 'FOREST_COVER',
    period: { start: null, end: null }, status: 'COMPLETED', outcome: 'RESULT_AVAILABLE', outcome_note: 'Resultado disponible con su procedencia.', attempts: 1, error_code: null,
    requested_at: '2026-12-16T10:00:00Z', finished_at: '2026-12-16T10:01:00Z',
    result: {
      id: RESULT_ID, is_synthetic: false, synthetic_warning: null,
      provenance: { provider_code: 'WHISP', dataset: null, dataset_version: null, analysis_date: '2026-12-16T01:59:15.000Z', resolution_m: null, method: 'Whisp API 2.3.1' },
      coverage: { status: 'UNKNOWN', note: 'El proveedor no declara cobertura en su respuesta.' }, confidence: null, confidence_note: null,
      limitations: 'Resultado de un proveedor externo: no es conclusión regulatoria.', indicators: { Area: 0.997 },
      raw_evidence: { stored: true, sha256: 'd'.repeat(64), can_download: false }, conclusion: 'NOT_EVALUATED', conclusion_note: 'NOT_EVALUATED',
    },
  }],
  limits: ['El resultado de un proveedor externo no es una conclusión jurídica (S1 §41).'],
});
const evaluacion = (over: Record<string, unknown>) => ({
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', result_id: RESULT_ID, plot_version_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', geometry_hash: 'f'.repeat(64),
  declared_coverage: 'UNKNOWN', computed_coverage: 'NOT_COMPUTABLE', computed_basis: null, sufficiency: 'SUFFICIENT', reason: 'Revisada por la persona responsable.', rules_version: 'SAT-07-F1/1',
  assessed_by: 'u', assessed_at: '2026-12-16T12:00:00Z', supersedes_id: null, superseded: false, stale: false, current: true, ...over,
});

test('preparación: organización, administrador y una parcela', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Suficiencia', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${orgId}/invitations`, { method: 'POST', token: superTok, body: { email: ADMIN.email, role_code: 'ORG_ADMIN' } });
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Admin', last_name: 'Suficiencia', password: ADMIN.password } });
  token = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  const p = (await api(`/api/v1/organizations/${orgId}/producers`, { method: 'POST', token, body: { producer_code: 'SUF-P', legal_name: 'Finca Suficiencia (sintética)' } })).id;
  plotId = (await api(`/api/v1/organizations/${orgId}/plots`, { method: 'POST', token, body: { producer_id: p, plot_code: 'SUF-1', crop: 'Cacao' } })).id;
});

async function abrir(browser: import('@playwright/test').Browser, listado: { assessments: unknown[]; can_assess: boolean }, post?: (route: import('@playwright/test').Route, body: Record<string, unknown>) => Promise<void>, calculo?: unknown) {
  const ctx = await browser.newContext();
  await ctx.addInitScript(([t]) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [token] as const);
  const page = await ctx.newPage();
  await page.route(/\/plots\/[^/]+\/satellite$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ficha()) }));
  await page.route(/\/plots\/[^/]+\/satellite\/evidence-assessments$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ plot_id: plotId, limits: [], ...listado }) }));
  await page.route(/\/satellite\/results\/[^/]+\/computed-coverage$/, (route) => route.fulfill(calculo ? { status: 200, contentType: 'application/json', body: JSON.stringify(calculo) } : { status: 404, contentType: 'application/json', body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'No encontrado', request_id: null } }) }));
  if (post) await page.route(/\/satellite\/results\/[^/]+\/evidence-assessments$/, async (route) => { await post(route, route.request().postDataJSON() as Record<string, unknown>); });
  await page.goto(`/organizaciones/${orgId}/parcelas/${plotId}`);
  await expect(page.getByRole('heading', { name: 'Análisis satelital' })).toBeVisible();
  return { ctx, page };
}

test('sin evaluar: separa declarada, calculada y suficiencia; no inventa cobertura ni conclusión', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, { assessments: [], can_assess: true });
  const card = page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  await expect(card).toContainText('Cobertura declarada por el proveedor');
  await expect(card).toContainText('Cobertura desconocida');
  await expect(card).toContainText('No calculable');
  await expect(card).toContainText('Sin evaluar');
  await expect(card).toContainText('ni es una conclusión regulatoria');
  expect(await card.innerText()).not.toMatch(/deforestación confirmada|sin deforestación acreditada|cumple|conforme/i);
  await ctx.close();
});

test('evaluar: la pantalla envía suficiencia, motivo y nada de cobertura; sin motivo no se puede enviar', async ({ browser }) => {
  let enviado: Record<string, unknown> | null = null;
  const { ctx, page } = await abrir(browser, { assessments: [], can_assess: true }, async (route, body) => {
    enviado = body;
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ replayed: false, assessment: evaluacion({}) }) });
  });
  const card = page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  const boton = card.getByRole('button', { name: 'Registrar evaluación' });
  await expect(boton).toBeDisabled();
  await card.getByLabel('Suficiente', { exact: true }).check();
  await card.getByLabel('Motivo de la decisión').fill('Revisada por la persona responsable.');
  await expect(boton).toBeEnabled();
  await boton.click();
  await expect.poll(() => enviado).not.toBeNull();
  expect(enviado).toMatchObject({ sufficiency: 'SUFFICIENT', reason: 'Revisada por la persona responsable.' });
  expect(Object.keys(enviado!).sort()).toEqual(['operation_id', 'reason', 'sufficiency']);   // no envía cobertura ni sustituye nada si no hay evaluación previa
  await ctx.close();
});

test('vigente, vencida y sustituida: se ven como estados distintos y la corrección enlaza la anterior', async ({ browser }) => {
  const vigente = await abrir(browser, { assessments: [evaluacion({})], can_assess: true });
  await expect(vigente.page.getByRole('region', { name: 'Suficiencia de la evidencia' })).toContainText('Evidencia suficiente');
  await vigente.ctx.close();

  const vencida = await abrir(browser, { assessments: [evaluacion({ stale: true, current: false })], can_assess: true });
  await expect(vencida.page.getByRole('region', { name: 'Suficiencia de la evidencia' })).toContainText('Vencida: la geometría de la parcela cambió');
  await vencida.ctx.close();

  let enviado: Record<string, unknown> | null = null;
  const corr = await abrir(browser, { assessments: [evaluacion({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', sufficiency: 'INSUFFICIENT', supersedes_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }), evaluacion({ superseded: true, current: false })], can_assess: true },
    async (route, body) => { enviado = body; await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ replayed: false, assessment: evaluacion({}) }) }); });
  const card = corr.page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  await expect(card).toContainText('Evidencia insuficiente');
  await card.getByText('Historial de evaluaciones (2)').click();
  await expect(card).toContainText('Sustituida');
  await card.getByLabel('Motivo de la decisión').fill('Se corrige tras la revisión.');
  await card.getByRole('button', { name: 'Registrar una evaluación nueva' }).click();
  await expect.poll(() => enviado).not.toBeNull();
  expect(enviado).toMatchObject({ supersedes_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' });
  await corr.ctx.close();
});

test('separación de funciones y rol sin permiso: el servidor deniega y la pantalla lo dice sin perder el motivo escrito', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, { assessments: [], can_assess: true }, async (route) => {
    await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: { code: 'SEPARATION_OF_DUTIES', message: 'Quien encargó el análisis no puede declarar suficiente su evidencia: lo evalúa otra persona.', request_id: null } }) });
  });
  const card = page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  await card.getByLabel('Motivo de la decisión').fill('Intento del mismo solicitante.');
  await card.getByRole('button', { name: 'Registrar evaluación' }).click();
  await expect(card).toContainText('Quien encargó el análisis no puede declarar suficiente su evidencia');
  await expect(card.getByLabel('Motivo de la decisión')).toHaveValue('Intento del mismo solicitante.');
  await ctx.close();

  const lector = await abrir(browser, { assessments: [evaluacion({})], can_assess: false });
  const c2 = lector.page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  await expect(c2).toContainText('Evidencia suficiente');
  await expect(c2.getByRole('button', { name: /Registrar/ })).toHaveCount(0);
  await expect(c2).toContainText('Tu rol no evalúa la suficiencia de la evidencia.');
  await lector.ctx.close();
});

test('cobertura calculada: se muestra con su criterio y el detalle por dataset; si no se puede consultar, dice «No calculable» sin inventar', async ({ browser }) => {
  const completa = await abrir(browser, { assessments: [], can_assess: false }, undefined, {
    computed_coverage: 'PARTIAL', reason: 'Cobertura parcial', criterion_version: '1.0.0', result_id: RESULT_ID,
    datasets: [{ dataset_key: 'GFC', check: 'OK' }, { dataset_key: 'TMF', check: 'OUTSIDE_EXTENT' }],
  });
  const card = completa.page.getByRole('region', { name: 'Suficiencia de la evidencia' });
  await expect(card).toContainText('Parcial');
  await expect(card).toContainText('criterio 1.0.0');
  await card.getByText('Detalle por dataset').click();
  await expect(card).toContainText('TMF: la parcela queda fuera de la extensión');
  await expect(card).toContainText('Cobertura desconocida');   // la declarada sigue intacta
  await completa.ctx.close();

  const sin = await abrir(browser, { assessments: [], can_assess: false });
  await expect(sin.page.getByRole('region', { name: 'Suficiencia de la evidencia' })).toContainText('No calculable');
  await sin.ctx.close();
});
