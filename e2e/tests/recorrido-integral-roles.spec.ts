import { expect, test, type Browser, type Page } from '@playwright/test';
import { randomBytes, randomUUID } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// C5 (D-61, 2026-12-29) · Recorrido INTEGRAL de la cadena desde la WEB, transición por transición y con el ROL que corresponde según docs/14
// (matriz rol × acciones y workflows 1–7). Es la versión hermética (base terra_link_e2e, organización y cuentas SINTÉTICAS propias) del
// recorrido de revisión `e2e/review/cadena-integral-web.mjs`, que escribe en el DEMO. Cada paso comprueba también la frontera del rol:
// lo que el siguiente actor hace no lo puede hacer el anterior (caso permitido + caso prohibido).
// No simula aprobaciones: el paquete y el despacho se detienen en sus compuertas reales (READY/DD), que es lo que el producto promete.
test.describe.configure({ mode: 'serial' });

const pass = () => randomBytes(12).toString('base64url');
const ROLES = {
  admin: 'ORG_ADMIN', tecnico: 'FIELD_TECHNICIAN', recepcion: 'RECEPTION_OPERATOR', calidad: 'QUALITY_OPERATOR', gerente: 'MANAGER',
  trazabilidad: 'TRACEABILITY_MANAGER', eudr: 'EUDR_MANAGER', exportacion: 'EXPORT_MANAGER', auditor: 'AUDITOR',
} as const;
type Quien = keyof typeof ROLES | 'comprador' | 'adminImportadora';
const cuentas = Object.fromEntries([...Object.keys(ROLES), 'comprador', 'adminImportadora'].map((k) => [k, { email: `${k}-rec@e2e.local`, password: pass() }])) as Record<Quien, { email: string; password: string }>;
const tok = {} as Record<Quien, string>;
let org = ''; let orgCompradora = ''; let B = '';
const d: Record<string, string> = {};
const MARCA = `REC-${Date.now().toString(36).toUpperCase()}`;

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const body = await res.json().catch(() => null);
  return { s: res.status, b: body };
}
async function ok(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const r = await api(path, init);
  if (r.s >= 300) throw new Error(`${init.method ?? 'GET'} ${path} → ${r.s} ${JSON.stringify(r.b?.error?.code)}`);
  return r.b;
}
const lista = (b: unknown) => (Array.isArray(b) ? b : ((b as { items?: unknown[] })?.items ?? [])) as Array<Record<string, any>>;
async function como(browser: Browser, quien: Quien, ruta: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript(([t]) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, [tok[quien]] as const);
  const page = await ctx.newPage();
  await page.goto(ruta.startsWith('/') && !ruta.startsWith('/organizaciones') && !ruta.startsWith('/compartido') ? `/organizaciones/${org}${ruta}` : ruta);
  return page;
}

test('preparación: una organización con un usuario por rol de docs/14 y un destinatario externo', async () => {
  const sup = (await ok('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  org = (await ok('/api/v1/organizations', { method: 'POST', token: sup, body: { name: 'Cooperativa Recorrido Integral', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  orgCompradora = (await ok('/api/v1/organizations', { method: 'POST', token: sup, body: { name: 'Importadora Recorrido Integral', organization_type: 'IMPORTER', country: 'NL' } })).id;
  B = `/api/v1/organizations/${org}`;
  const alta = async (o: string, q: Quien, rol: string, por: string) => {
    const inv = await ok(`/api/v1/organizations/${o}/invitations`, { method: 'POST', token: por, body: { email: cuentas[q].email, role_code: rol } });
    await ok('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Prueba', last_name: q, password: cuentas[q].password } });
    tok[q] = (await ok('/api/v1/auth/login', { method: 'POST', body: cuentas[q] })).access_token;
  };
  await alta(org, 'admin', 'ORG_ADMIN', sup);
  for (const [q, rol] of Object.entries(ROLES)) if (q !== 'admin') await alta(org, q as Quien, rol, tok.admin);
  await alta(orgCompradora, 'adminImportadora', 'ORG_ADMIN', sup);
  await alta(orgCompradora, 'comprador', 'BUYER', tok.adminImportadora);
  // Datos maestros por la API (workflow 1 de docs/14 ya tiene sus propias pruebas de importación y alta).
  await ok(`${B}/products`, { method: 'POST', token: tok.admin, body: { code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA', unit: 'KG' } });
  await ok(`${B}/products`, { method: 'POST', token: tok.admin, body: { code: 'CACAO_FERMENTADO', name: 'Cacao fermentado', product_state: 'CACAO_FERMENTADO', unit: 'KG' } });
  d.centro = (await ok(`${B}/locations`, { method: 'POST', token: tok.admin, body: { code: 'CA-REC', name: 'Centro Recorrido', location_type: 'COLLECTION_CENTER' } })).id;
  const prod = await ok(`${B}/producers`, { method: 'POST', token: tok.admin, body: { producer_code: 'P-REC-1', legal_name: 'Finca Recorrido Integral (sintética)' } });
  d.productor = prod.id;
  const miembros = lista(await ok(`${B}/members`, { token: tok.admin }));
  const mt = miembros.find((m) => JSON.stringify(m).includes(cuentas.tecnico.email));
  expect(mt, 'membresía del técnico').toBeTruthy();
  const pv = await ok(`${B}/producers/${prod.id}`, { token: tok.admin });
  await ok(`${B}/producers/${prod.id}/assignment`, { method: 'PUT', token: tok.admin, body: { expected_version: pv.row_version ?? pv.producer?.row_version, membership_id: mt!.membership_id ?? mt!.id } });
});

test('W2 campo · el TÉCNICO asignado crea la parcela y registra su geometría; el destinatario externo no la ve', async ({ browser }) => {
  const page = await como(browser, 'tecnico', '/captura');
  await expect(page.getByRole('heading', { name: 'Captura de campo' })).toBeVisible();
  await page.getByLabel('Productor', { exact: true }).selectOption({ label: /P-REC-1/ as unknown as string }).catch(async () => page.getByLabel('Productor', { exact: true }).selectOption({ index: 1 }));
  await page.getByRole('button', { name: 'Registrar una parcela nueva' }).click();
  await page.getByLabel('Código de la parcela').fill(MARCA);
  await page.getByRole('button', { name: 'Crear parcela' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(MARCA) })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Escribir o dibujar' }).click();
  await page.getByRole('radio', { name: /Un polígono/ }).check();
  const pts = [[-80.17, -0.86], [-80.169, -0.86], [-80.169, -0.859]];
  for (let i = 0; i < 3; i++) { await page.getByLabel(new RegExp(`Longitud.*vértice ${i + 1}`)).fill(String(pts[i][0])); await page.getByLabel(new RegExp(`Latitud.*vértice ${i + 1}`)).fill(String(pts[i][1])); }
  await page.getByRole('button', { name: 'Revisar antes de guardar' }).click();
  await expect(page.getByText('todavía no se guardó nada')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar como nueva versión' }).click();
  await expect(page.getByText(/Ubicación guardada como versión 1/)).toBeVisible({ timeout: 15000 });
  d.parcela = lista(await ok(`${B}/plots?q=${MARCA}`, { token: tok.tecnico }))[0].id;
  expect(d.parcela).toBeTruthy();
  expect((await api(`${B}/plots/${d.parcela}`, { token: tok.comprador })).s).toBeGreaterThanOrEqual(403);
  await page.context().close();
});

test('W1 asociación · la ADMINISTRACIÓN evalúa la geometría (GIS técnico, no conformidad) y ve la procedencia', async ({ browser }) => {
  const page = await como(browser, 'admin', `/parcelas/${d.parcela}`);
  await page.locator('#gis-title').waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /Evaluar geometría|Volver a evaluar/ }).click();
  await expect(page.getByText(/VALID|WARNING|INVALID|REVIEW_REQUIRED/).first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('main')).toContainText(/no es conformidad EUDR|no incluye umbrales regulatorios/i);
  await expect(page.locator('main')).toContainText('Coordenadas ingresadas');
  await page.context().close();
});

test('W3 acopio · ADMINISTRACIÓN registra la entrega con origen; RECEPCIÓN pesa y confirma; CALIDAD muestrea y decide', async ({ browser }) => {
  // Entrega con la parcela de origen.
  const a = await como(browser, 'admin', '/entregas');
  await a.getByLabel('Productor', { exact: true }).selectOption({ index: 1 });
  await a.getByRole('checkbox', { name: MARCA }).check();
  await a.getByLabel('Producto', { exact: true }).selectOption({ label: 'Cacao en baba (CACAO_BABA)' });
  await a.getByLabel('Cantidad declarada').fill('500');
  await a.getByLabel('Centro de acopio (opcional)').selectOption({ index: 1 }).catch(() => {});
  await a.getByLabel('Mes inicial').fill(new Date().toISOString().slice(0, 7));
  await a.getByRole('button', { name: 'Registrar entrega' }).click();
  const h = a.getByRole('heading', { name: /Entrega ENT-/ }).first();
  await expect(h).toBeVisible({ timeout: 15000 });
  d.entrega = (await h.innerText()).replace('Entrega ', '').trim();
  await expect(a.locator('main')).toContainText('no es un expediente completo');
  await a.context().close();
  d.entregaId = lista(await ok(`${B}/deliveries?q=${d.entrega}`, { token: tok.recepcion })).find((x) => x.delivery_code === d.entrega)!.id;
  // Frontera: calidad no confirma recepciones (no tiene reception:confirm).
  const prohib = await api(`${B}/deliveries/${d.entregaId}/receptions`, { method: 'POST', token: tok.calidad, body: { operation_id: randomUUID(), location_id: d.centro, received_at: new Date().toISOString(), weighing: { method: 'Báscula', quantity: '1', unit: 'KG', weighed_on: new Date().toISOString().slice(0, 10) } } });
  expect(prohib.s).toBe(403);
  // Recepción: revisar → confirmar.
  const r = await como(browser, 'recepcion', `/entregas/${d.entregaId}`);
  await expect(r.getByRole('heading', { name: /Entrega ENT-/ })).toBeVisible();
  await r.getByLabel('Centro de recepción').selectOption({ index: 1 });
  await r.getByLabel('Peso recibido (kg)').fill('480');
  await r.getByLabel('Método de pesaje').fill('Báscula (recorrido integral)');
  await r.getByRole('button', { name: 'Revisar recepción' }).click();
  await expect(r.getByText('Revisa antes de confirmar')).toBeVisible();
  await r.getByRole('button', { name: 'Confirmar recepción' }).click();
  const rec = r.getByRole('article', { name: 'Recepción 1' });
  await expect(rec).toContainText('480 kg', { timeout: 15000 });
  await expect(rec).toContainText('Pendiente de evaluación');
  await r.context().close();
  // Calidad: muestra → resultado → liberar.
  const c = await como(browser, 'calidad', `/entregas/${d.entregaId}`);
  const rc = c.getByRole('article', { name: 'Recepción 1' });
  await rc.waitFor({ timeout: 15000 });
  await c.getByLabel('Referencia de muestra (después del pesaje)').fill(`${MARCA}-M1`);
  await c.getByRole('button', { name: 'Registrar muestra' }).click();
  await c.getByLabel('Método').first().waitFor({ timeout: 15000 });
  await c.getByLabel('Método').first().fill('Corte de granos');
  await c.getByLabel(/^Humedad/).first().fill('7.5');
  await c.getByLabel('Unidad de la humedad').first().fill('%BH');
  await c.getByLabel('Decisión').first().selectOption('RELEASED');
  await c.getByLabel('Referencia de límites declarada').first().fill('LIMITES-RECORRIDO-SIN-VERIFICAR');
  await c.getByRole('button', { name: 'Guardar resultado' }).first().click();
  await expect(rc).not.toContainText('Pendiente de evaluación', { timeout: 15000 });
  await c.context().close();
});

test('W4 proceso · GERENCIA forma el lote; TRAZABILIDAD fermenta (480 = 450 + 30) y ve el grafo; el inventario concilia', async ({ browser }) => {
  // Frontera: gerencia forma lotes pero no gestiona procesos.
  const ferm = lista(await ok(`${B}/products?limit=100`, { token: tok.admin })).find((p) => p.code === 'CACAO_FERMENTADO')!.id;
  expect((await api(`${B}/process-runs`, { method: 'POST', token: tok.gerente, body: { operation_id: randomUUID(), process_type: 'FERMENTATION', output_product_id: ferm } })).s).toBe(403);
  const g = await como(browser, 'gerente', '/lotes');
  await g.getByLabel(`Asignar de ${d.entrega}`).fill('480');
  await g.getByRole('button', { name: 'Formar lote' }).click();
  const hl = g.getByRole('heading', { name: /Lote LOT-/ }).first();
  await expect(hl).toBeVisible({ timeout: 15000 });
  d.lote = (await hl.innerText()).replace('Lote ', '').trim();
  await g.context().close();

  const t = await como(browser, 'trazabilidad', '/procesos');
  await t.getByLabel('Tipo de proceso').selectOption('FERMENTATION');
  await t.getByLabel('Producto de salida').selectOption({ label: 'Cacao fermentado (CACAO_FERMENTADO)' });
  await t.getByRole('button', { name: 'Preparar proceso' }).click();
  await expect(t.getByRole('heading', { name: /Fermentación PRC-/ })).toBeVisible({ timeout: 15000 });
  await t.getByLabel(`Reservar de ${d.lote}`).fill('480');
  await t.getByRole('button', { name: 'Iniciar proceso' }).click();
  await expect(t.getByText('En curso (entradas reservadas)')).toBeVisible();
  await t.getByLabel('Salida (kg)').fill('450');
  await t.getByLabel('Pérdida (kg)').fill('30');
  await t.getByRole('button', { name: 'Cerrar proceso' }).click();
  await expect(t.getByText('Cerrado', { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(t.locator('main')).toContainText(/rendimiento en masa 93[.,]75/);
  await t.getByRole('list', { name: 'Salidas del proceso' }).getByRole('link').first().click();
  const hs = t.getByRole('heading', { name: /Lote LOT-/ }).first();
  await expect(hs).toBeVisible();
  d.salida = (await hs.innerText()).replace('Lote ', '').trim();
  await expect(t.locator('main')).toContainText(d.lote);
  await t.context().close();
  d.salidaId = lista(await ok(`${B}/lots?limit=100`, { token: tok.admin })).find((l) => l.lot_code === d.salida)!.id;

  const a = await como(browser, 'admin', '/inventario');
  await expect(a.getByRole('table', { name: 'Existencias por lote y centro' }).locator('tbody tr').filter({ hasText: d.salida }).first()).toBeVisible({ timeout: 15000 });
  await a.getByRole('button', { name: 'Comprobar conciliación' }).click();
  await expect(a.getByText(/Conciliado:/)).toBeVisible({ timeout: 15000 });
  await a.context().close();
});

test('W5 EUDR · RESPONSABLE EUDR evalúa, mitiga desde una causa y prepara el expediente; el paquete se detiene en su compuerta', async ({ browser }) => {
  // Frontera: la gerencia no evalúa riesgo.
  expect((await api(`${B}/risk/lots/${d.salidaId}/evaluations`, { method: 'POST', token: tok.gerente, body: { operation_id: randomUUID() } })).s).toBe(403);
  const e = await como(browser, 'eudr', `/riesgo/${d.salidaId}`);
  await expect(e.getByRole('heading', { name: /Riesgo del lote LOT-/ })).toBeVisible();
  await e.getByRole('button', { name: 'Evaluar' }).click();
  await expect(e.getByRole('heading', { name: 'Evaluación 1' })).toBeVisible({ timeout: 15000 });
  await expect(e.locator('main')).toContainText(/no es conclusión regulatoria/i);
  const form = e.getByRole('form', { name: 'Crear mitigación' });
  await form.waitFor({ timeout: 15000 });
  expect(await form.getByLabel('Causa').locator('option').count()).toBeGreaterThan(1);
  await form.getByLabel('Causa').selectOption({ index: 1 });
  await form.getByLabel('Responsable').selectOption({ index: 1 });
  await form.getByLabel('Acción').fill(`Aportar soporte (${MARCA})`);
  await form.getByLabel('Plazo').fill('2027-12-31');
  await form.getByLabel('Criterio de aceptación').fill('Soporte vigente y disponible');
  await form.getByRole('button', { name: 'Crear mitigación' }).click();
  await expect(e.getByRole('list', { name: 'Mitigaciones del lote' }).getByRole('link', { name: new RegExp(MARCA) })).toBeVisible({ timeout: 15000 });

  await e.goto(`/organizaciones/${org}/diligencia`);
  const fd = e.getByRole('form', { name: 'Crear expediente' });
  await fd.waitFor({ timeout: 15000 });
  const val = await fd.getByLabel('Lote').locator('option', { hasText: d.salida }).first().getAttribute('value');
  await fd.getByLabel('Lote').selectOption(val!);
  await fd.getByLabel('Alcance').fill(`Expediente ${MARCA} (sintético)`);
  await fd.getByRole('button', { name: 'Crear expediente' }).click();
  await e.getByRole('table', { name: 'Expedientes' }).locator('tbody tr').filter({ hasText: d.salida }).getByRole('link').first().click();
  await expect(e.getByRole('heading', { name: /Expediente DD-/ })).toBeVisible();
  d.expediente = e.url();
  await e.getByRole('button', { name: 'Capturar instantánea' }).click();
  await expect(e.getByRole('heading', { name: /Preparación \(instantánea 1\)/ })).toBeVisible({ timeout: 15000 });
  await expect(e.getByRole('button', { name: 'Generar paquete de diligencia' })).toBeDisabled();
  await e.context().close();
});

test('W6 exportación · EXPORTACIÓN registra comprador, crea el embarque, reserva y el despacho queda bloqueado; quien no exporta no puede', async ({ browser }) => {
  expect((await api(`${B}/shipments`, { method: 'POST', token: tok.calidad, body: { operation_id: randomUUID(), buyer_id: randomUUID(), destination_country: 'NL', origin_location_id: d.centro } })).s).toBe(403);
  const x = await como(browser, 'exportacion', '/embarques');
  await expect(x.getByRole('heading', { name: 'Compradores' })).toBeVisible();
  await x.getByLabel('Código', { exact: true }).fill(MARCA);
  await x.getByLabel('Nombre', { exact: true }).fill('Comprador de ensayo (sintético)');
  await x.getByLabel('País (ISO, dos letras)').fill('NL');
  await x.getByRole('button', { name: 'Registrar comprador' }).click();
  await expect(x.getByText(MARCA).first()).toBeVisible({ timeout: 15000 });
  await x.reload();
  const opcionComprador = x.getByLabel('Comprador', { exact: true }).locator('option', { hasText: MARCA });
  await expect(opcionComprador).toHaveCount(1, { timeout: 15000 });
  await x.getByLabel('Comprador', { exact: true }).selectOption((await opcionComprador.getAttribute('value'))!);
  await x.getByLabel('País de destino (ISO, dos letras)').fill('NL');
  await x.getByLabel('Centro de salida').selectOption({ index: 1 });
  await x.getByRole('button', { name: 'Crear embarque' }).click();
  await expect(x.getByRole('heading', { name: /Embarque / })).toBeVisible({ timeout: 15000 });
  const opcion = await x.getByLabel(/^Lote \(disponible en/).locator('option', { hasText: d.salida }).first().getAttribute('value');
  await x.getByLabel(/^Lote \(disponible en/).selectOption(opcion!);
  await x.getByLabel('Cantidad (kg)').fill('450');
  await x.getByRole('button', { name: 'Agregar lote' }).click();
  await expect(x.getByRole('table', { name: 'Lotes del embarque' }).getByText(d.salida)).toBeVisible({ timeout: 15000 });
  await x.getByRole('button', { name: /^Reservar/ }).first().click();
  await expect(x.getByText(/Reservado 450/).first()).toBeVisible({ timeout: 15000 });
  await expect(x.getByRole('list', { name: 'Comprobaciones' })).toContainText('Bloquea');
  await expect(x.getByRole('button', { name: /Despachar/ }).first()).toBeDisabled();
  await x.context().close();
});

test('W7 auditoría · AUDITORÍA reconstruye hacia atrás en solo lectura; el DESTINATARIO externo ve solo lo concedido', async ({ browser }) => {
  const au = await como(browser, 'auditor', `/lotes/${d.salidaId}`);
  await expect(au.getByRole('heading', { name: /Lote LOT-/ }).first()).toBeVisible();
  await expect(au.locator('main')).toContainText(d.lote, { timeout: 15000 });
  await expect(au.locator('main')).toContainText(d.entrega);
  await expect(au.locator('main')).toContainText(MARCA);
  const botones = await au.getByRole('main').getByRole('button').allInnerTexts();
  expect(botones.filter((b) => /Evaluar|Formar|Cerrar|Reservar|Despachar|Registrar|Guardar|Crear/.test(b))).toEqual([]);
  expect((await api(`${B}/lots`, { method: 'POST', token: tok.auditor, body: { operation_id: randomUUID(), inputs: [{ reception_id: randomUUID(), quantity: '1' }] } })).s).toBe(403);
  await au.context().close();

  // Antes de conceder: nada. La administración concede el lote 24 h; el destinatario ve la proyección sin identidad ni geometría.
  expect((await api(`${B}/lots/${d.salidaId}`, { token: tok.comprador })).s).toBeGreaterThanOrEqual(403);
  const me = await ok('/api/v1/me', { token: tok.comprador });
  await ok(`${B}/access-grants`, { method: 'POST', token: tok.admin, body: { operation_id: randomUUID(), grantee_user_id: me.id, resource_type: 'LOT', resource_id: d.salidaId, can_read: true, can_download: false, expires_at: new Date(Date.now() + 86400000).toISOString(), reason: `Recorrido integral ${MARCA}` } });
  const c = await como(browser, 'comprador', '/compartido');
  const ver = c.getByRole('button', { name: 'Ver', exact: true });
  await expect(ver.first()).toBeVisible({ timeout: 15000 });
  await ver.first().click();
  await expect(c.locator('main')).toContainText(d.salida, { timeout: 15000 });
  const txt = await c.locator('main').innerText();
  expect(txt).not.toMatch(/Finca Recorrido Integral|P-REC-1/);
  expect(txt).not.toMatch(/coordinates|Polygon/);
  expect((await api(`${B}/lots/${d.salidaId}`, { token: tok.comprador })).s).toBeGreaterThanOrEqual(403);
  await c.context().close();
});
