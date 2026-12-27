import { expect, test, type Browser } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// SAT-08 F4 · panel «Verificación propia sobre ráster abierto» de la ficha de la parcela. La API de análisis se SIMULA en el navegador (`page.route`) con la forma del contrato de Terra Link:
// esta prueba acredita cómo se MUESTRA lo que el servidor devuelve (estados, cifras, punto con buffer, alerta de contraste, límites) y qué se envía al encargar. NO acredita el cálculo
// ni la lectura de ráster real: eso lo prueban el analizador (rásteres sintéticos), la integración y la comprobación en despliegue.
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'admin-raster@e2e.local', password: randomBytes(12).toString('base64url') };
let orgId = ''; let plotId = ''; let token = '';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status}`);
  return body;
}

const LIMITS = [
  'Es una señal para revisión, no una conclusión: la pérdida de cobertura arbórea (cosecha, fuego, poda de sombra) no equivale a deforestación ni a incumplimiento.',
  'La línea base JRC GFC2020 es una aproximación: no verifica 0,5 ha, 5 m ni la exclusión de plantaciones agrícolas; un cacaotal con sombra puede figurar como bosque 2020.',
];
const analysis = (over: Record<string, unknown> = {}) => ({
  id: '22222222-2222-4222-8222-222222222222', plot_id: plotId, plot_version_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', applies_to_current_version: true, provider_code: 'TL_RASTER', role: 'CROSS_CHECK',
  status: 'COMPLETED', reason_code: null, geometry_mode: 'POLYGON', buffer_radius_m: null, buffer_basis: null, edge_rule_requested: 'fraction', edge_rule_applied: 'fraction',
  parameters: {}, tiles: [], result_hash: 'abcdef012345'.repeat(5).slice(0, 64), limits: LIMITS, supersedes_id: null, requested_at: '2026-12-18T20:00:00Z',
  result: { summary: { from_year: 2021, loss_ha_from_year: 0.8, loss_ha_on_baseline_forest_from_year: 0.3, loss_ha_on_baseline_forest_min_from_year: 0.15, forest_fraction_min: 0.5, edge_rule_applied: 'fraction' }, precautionary_upper_bound: { loss_ha_from_year: 1.1 } },
  computed_coverage: { computed_coverage: 'PARTIAL', reason: 'Cobertura parcial: HANSEN_GFC: PERIOD_NOT_COVERED.', criterion_version: '1.0.0', datasets: [{ dataset_key: 'HANSEN_GFC', role: 'CHANGE', check: 'PERIOD_NOT_COVERED' }, { dataset_key: 'JRC_GFC2020', role: 'BASELINE', check: 'OK' }] },
  primary_comparison: { status: 'NOT_COMPARABLE', reason: 'No hay un resultado real del proveedor principal para esta versión de la parcela.', primary_provider: null, primary_loss_present: null, raster_loss_present: null, primary_years: [], primary_analysis_date: null, basis: 'Solo presencia o ausencia de pérdida en el mismo periodo (desde el año de corte hasta 2024): no se comparan magnitudes porque la unidad que devuelve el proveedor principal no está verificada. Es una alerta para revisión humana, no un veredicto.' },
  ...over,
});

test('preparación: organización, administrador y una parcela con geometría', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Ráster', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${orgId}/invitations`, { method: 'POST', token: superTok, body: { email: ADMIN.email, role_code: 'ORG_ADMIN' } });
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Admin', last_name: 'Raster', password: ADMIN.password } });
  token = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  const p = (await api(`/api/v1/organizations/${orgId}/producers`, { method: 'POST', token, body: { producer_code: 'RAS-P', legal_name: 'Finca Ráster (sintética)' } })).id;
  plotId = (await api(`/api/v1/organizations/${orgId}/plots`, { method: 'POST', token, body: { producer_id: p, plot_code: 'RAS-1', crop: 'Cacao' } })).id;
  await api(`/api/v1/organizations/${orgId}/plots/${plotId}/geometry-versions`, { method: 'POST', token, body: { expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: { type: 'Polygon', coordinates: [[[-79.5, -1], [-79.49, -1], [-79.49, -0.99], [-79.5, -0.99], [-79.5, -1]]] } } });
});

async function abrir(browser: Browser, items: unknown[], lang: 'es' | 'en' = 'es') {
  const ctx = await browser.newContext();
  await ctx.addInitScript(([t, l]) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', l); }, [token, lang] as const);
  const page = await ctx.newPage();
  const posts: unknown[] = [];
  const state = { items: [...items] };
  await page.route(/\/plots\/[^/]+\/raster-analyses$/, async (route) => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postDataJSON());
      state.items = [analysis({ id: '33333333-3333-4333-8333-333333333333' }), ...state.items];
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ replayed: false, analysis: state.items[0] }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: state.items, note: 'Señal para revisión.' }) });
  });
  await page.goto(`/organizaciones/${orgId}/parcelas/${plotId}`);
  return { ctx, page, posts };
}

test('resultado completo: cifras, regla de borde, huella, alerta de revisión por discrepancia y límites visibles', async ({ browser }) => {
  const review = analysis({ primary_comparison: { status: 'REVIEW', reason: 'Un análisis detecta pérdida de cobertura arbórea en el periodo y el otro no: requiere revisión humana (puede deberse a la geometría, a la regla de borde del píxel o a la versión del dato).', primary_provider: 'WHISP', primary_loss_present: false, raster_loss_present: true, primary_years: [{ year: 2021, loss_present: false }, { year: 2022, loss_present: false }, { year: 2023, loss_present: false }, { year: 2024, loss_present: false }], primary_analysis_date: '2026-12-19', basis: 'Solo presencia o ausencia de pérdida en el mismo periodo (desde el año de corte hasta 2024): no se comparan magnitudes porque la unidad que devuelve el proveedor principal no está verificada. Es una alerta para revisión humana, no un veredicto.' } });
  const { ctx, page } = await abrir(browser, [review]);
  const card = page.locator('section[aria-labelledby="raster-title"]');
  await expect(card.getByRole('heading', { name: 'Verificación propia sobre ráster abierto' })).toBeVisible();
  await expect(card).toContainText('Analizado');
  await expect(card).toContainText('Pérdida de cobertura arbórea desde 2021');
  await expect(card).toContainText(/0,8 ha/);
  await expect(card).toContainText(/1,1 ha/);
  await expect(card).toContainText('Ponderación por área exacta');
  await expect(card).toContainText('Los dos análisis no coinciden: revisión humana');
  await expect(card).toContainText('no se comparan magnitudes');
  await expect(card).toContainText('Contraste con el proveedor principal (WHISP)');
  await expect(card.getByRole('row', { name: /2022.*sin pérdida/ })).toBeVisible();
  await expect(card.getByRole('row', { name: /Análisis propio.*hay pérdida/ })).toBeVisible();
  await expect(card).toContainText('Resultado del proveedor principal del 2026-12-19');
  await expect(card).toContainText('Cobertura de los datos usados');
  await expect(card).toContainText('Parcial');
  await expect(card).toContainText('criterio 1.0.0');
  await expect(card).toContainText('HANSEN_GFC: el periodo no alcanza');
  await expect(card).toContainText('JRC_GFC2020: cubre');
  await expect(card).toContainText('no se afirma lo que no se observó');
  await expect(card).toContainText('no equivale a deforestación ni a incumplimiento');
  await expect(card).toContainText('un cacaotal con sombra puede figurar como bosque 2020');
  await expect(card.getByRole('button', { name: 'Volver a analizar' })).toBeVisible();
  // Nunca presenta una conclusión de cumplimiento.
  await expect(card).not.toContainText(/CUMPLE|cumple con|libre de deforestación/i);
  await ctx.close();
});

test('parcela de un punto: se dice que el círculo es una estimación y su base; sin contraste con el principal', async ({ browser }) => {
  const punto = analysis({ geometry_mode: 'POINT_BUFFER', buffer_radius_m: 69.1, buffer_basis: 'DECLARED_AREA' });
  const { ctx, page } = await abrir(browser, [punto]);
  const card = page.locator('section[aria-labelledby="raster-title"]');
  await expect(card).toContainText('Parcela de un solo punto');
  await expect(card).toContainText('círculo estimado alrededor del punto');
  await expect(card).toContainText(/69,1 m/);
  await expect(card).toContainText('según la superficie declarada');
  await expect(card).toContainText('Sin contraste');
  await expect(card).toContainText('Contraste con el proveedor principal');
  await ctx.close();
});

test('fuera de alcance y análisis de una versión anterior: se explican y no muestran cifras', async ({ browser }) => {
  const fuera = analysis({ status: 'OUT_OF_SCOPE', reason_code: 'OUTSIDE_ECUADOR_CONTINENTAL', result: null, result_hash: null, applies_to_current_version: false });
  const { ctx, page } = await abrir(browser, [fuera]);
  const card = page.locator('section[aria-labelledby="raster-title"]');
  await expect(card).toContainText('Fuera de alcance');
  await expect(card).toContainText('fuera de Ecuador continental');
  await expect(card).toContainText('De una versión anterior de la parcela');
  await expect(card).not.toContainText('Pérdida de cobertura arbórea desde');
  await ctx.close();
});

test('encargar un análisis: envía solo la operación (sin geometría), muestra el resultado y pasa a «Volver a analizar»', async ({ browser }) => {
  const { ctx, page, posts } = await abrir(browser, []);
  const card = page.locator('section[aria-labelledby="raster-title"]');
  await expect(card).toContainText('Sin análisis propio todavía');
  await card.getByRole('button', { name: 'Analizar con ráster abierto' }).click();
  await expect(card).toContainText('Analizado');
  await expect(card.getByRole('button', { name: 'Volver a analizar' })).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(Object.keys(posts[0] as object)).toEqual(['operation_id']);
  await ctx.close();
});

test('inglés: título, estado y límites traducidos', async ({ browser }) => {
  const { ctx, page } = await abrir(browser, [analysis()], 'en');
  const card = page.locator('section[aria-labelledby="raster-title"]');
  await expect(card.getByRole('heading', { name: 'Own check against open raster data' })).toBeVisible();
  await expect(card).toContainText('Analyzed');
  await expect(card).toContainText('Tree cover loss since 2021');
  await expect(card).toContainText('a shaded cocoa plantation may appear as forest 2020');
  await expect(card).toContainText('Coverage of the data used');
  await expect(card).toContainText('the period is not covered');
  await ctx.close();
});
