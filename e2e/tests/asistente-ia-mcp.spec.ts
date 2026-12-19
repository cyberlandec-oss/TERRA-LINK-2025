import { expect, test, type BrowserContext } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { randomBytes } from 'crypto';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { API_URL, SUPER_EMAIL, WEB_URL } from '../env';

// A-11 / D-55 — conector MCP de SOLO LECTURA de extremo a extremo, con datos SINTÉTICOS propios de este spec:
// la persona crea su token en «Mi cuenta» (navegador real), arranca el conector compilado por stdio (como haría Claude
// Desktop) y consulta la API real. Se comprueba: minimización (nombres, documento y teléfono no salen), alcance igual
// al de la cuenta (otra organización: negada; la propia: permitida), y que revocar en la web corta el acceso al instante.
test.describe.configure({ mode: 'serial' });

// E2E_MCP_CONECTOR permite repetir el recorrido con el servidor de la extensión empaquetada (.mcpb) ya descomprimida.
const CONECTOR = process.env.E2E_MCP_CONECTOR ?? resolve(__dirname, '..', '..', 'apps', 'mcp', 'dist', 'main.js');
const ADMIN = { email: 'admin-ia@e2e.local', password: randomBytes(12).toString('base64url') };
const NOMBRE = 'Quispelandia';           // apellido sintético del productor: no debe llegar al asistente
const DOCUMENTO = '0912345674';          // documento sintético
const TELEFONO = '0998765432';           // teléfono sintético
let adminTok = ''; let orgId = ''; let orgAjena = ''; let tokenIa = '';
let ctx: BrowserContext;
let mcp: Client;

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}
type Resultado = { isError?: boolean; content?: Array<{ type: string; text?: string }> };
const cuerpo = (r: unknown) => JSON.parse((r as Resultado).content![0].text!);
const llamar = (name: string, args: Record<string, unknown> = {}) => mcp.callTool({ name, arguments: args });

test.afterAll(async () => { await mcp?.close().catch(() => undefined); await ctx?.close(); });

test('preparación: organización con un productor identificado y una parcela sin ubicación; otra organización ajena', async () => {
  expect(existsSync(CONECTOR), 'compilar antes el conector: npm run build -w apps/mcp').toBe(true);
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Asociación Asistente IA', organization_type: 'ASSOCIATION', country: 'EC' } })).id;
  orgAjena = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Asociación Ajena IA', organization_type: 'ASSOCIATION', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${orgId}/invitations`, { method: 'POST', token: superTok, body: { email: ADMIN.email, role_code: 'ORG_ADMIN' } });
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Admin', last_name: 'IA', password: ADMIN.password } });
  adminTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  const base = `/api/v1/organizations/${orgId}`;
  const productor = (await api(`${base}/producers`, { method: 'POST', token: adminTok, body: {
    producer_code: 'IA-PR1', first_name: 'Rosa', last_name: NOMBRE, document_type: 'CEDULA', document_number: DOCUMENTO, phone: TELEFONO,
  } })).id;
  await api(`${base}/plots`, { method: 'POST', token: adminTok, body: { producer_id: productor, plot_code: 'IA-P1', crop: 'Cacao' } });
});

test('Mi cuenta: crea un token de solo lectura que se muestra una vez, con la configuración para Claude Desktop', async ({ browser }) => {
  ctx = await browser.newContext();
  await ctx.addInitScript((t) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, adminTok);
  const page = await ctx.newPage();
  await page.goto('/cuenta');
  const seccion = page.locator('section', { has: page.getByRole('heading', { name: 'Acceso para asistentes de IA' }) });
  await expect(seccion.getByText('Es de solo lectura')).toBeVisible();
  await expect(seccion.getByText('No tienes tokens de acceso.')).toBeVisible();
  // Extensión de Claude Desktop: se ofrece SI Y SOLO SI este despliegue la publicó (npm run pack:mcpb -w apps/mcp -- --web).
  const publicada = await fetch(`${WEB_URL}/descargas/terra-link.mcpb`, { method: 'HEAD' });
  await expect(seccion.getByTestId('descargar-extension')).toHaveCount(publicada.ok ? 1 : 0);
  if (publicada.ok) {
    const archivo = Buffer.from(await (await fetch(`${WEB_URL}/descargas/terra-link.mcpb`)).arrayBuffer());
    expect(archivo.subarray(0, 2).toString('latin1')).toBe('PK'); // ZIP
    expect(archivo.includes(Buffer.from('manifest.json'))).toBe(true);
  }
  const crear = seccion.getByRole('button', { name: 'Crear token de solo lectura' });
  await expect(crear).toBeDisabled(); // sin nombre no se puede crear
  await seccion.getByLabel('Nombre del token').fill('Claude Desktop – E2E');
  await seccion.getByLabel('Vigencia').selectOption('7');
  await crear.click();
  tokenIa = await seccion.getByTestId('token-ia').inputValue();
  expect(tokenIa).toMatch(/^tlp_[A-Za-z0-9_-]{43}$/);
  const config = await seccion.getByLabel('Configuración para Claude Desktop').inputValue();
  expect(JSON.parse(config).mcpServers['terra-link'].env).toMatchObject({ TERRA_LINK_TOKEN: tokenIa, TERRA_LINK_API_URL: API_URL });
  const fila = seccion.getByRole('row', { name: /Claude Desktop – E2E/ });
  await expect(fila.getByText('Activo')).toBeVisible();
  // Tras «Ya lo copié» el secreto deja de estar en pantalla y no se puede recuperar.
  await seccion.getByRole('button', { name: 'Ya lo copié' }).click();
  await expect(seccion.getByTestId('token-ia')).toHaveCount(0);
  await page.reload();
  await expect(seccion.getByRole('row', { name: /Claude Desktop – E2E/ })).toBeVisible();
  expect(await page.content()).not.toContain(tokenIa);
});

test('el conector MCP por stdio consulta la API real con datos minimizados y el mismo alcance que la cuenta', async () => {
  mcp = new Client({ name: 'e2e-asistente', version: '1' });
  await mcp.connect(new StdioClientTransport({
    command: process.execPath, args: [CONECTOR],
    env: { PATH: process.env.PATH ?? '', TERRA_LINK_API_URL: API_URL, TERRA_LINK_WEB_URL: WEB_URL, TERRA_LINK_TOKEN: tokenIa },
    stderr: 'pipe',
  }));
  const { tools } = await mcp.listTools();
  expect(tools.length).toBe(14);
  expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);

  // Organización única de la cuenta: se usa por omisión.
  const parcelas = await llamar('parcelas', { sin_ubicacion: true });
  expect(parcelas.isError).toBeFalsy();
  const p = cuerpo(parcelas);
  expect(p.abrir_en_terra_link).toBe(`${WEB_URL}/organizaciones/${orgId}/parcelas`);
  const texto = JSON.stringify(p);
  expect(texto).toContain('IA-P1');
  expect(texto).toContain('IA-PR1');
  for (const secreto of [NOMBRE, 'Rosa', DOCUMENTO, TELEFONO]) expect(texto).not.toContain(secreto);

  const trabajo = cuerpo(await llamar('mi_trabajo'));
  const sinUbicacion = trabajo.datos.tasks.find((t: { code: string }) => t.code === 'PLOTS_WITHOUT_LOCATION');
  expect(sinUbicacion.count).toBeGreaterThanOrEqual(1);
  expect(sinUbicacion.items.map((i: { label: string }) => i.label)).toContain('IA-P1');
  expect(sinUbicacion.items[0].href.startsWith(`${WEB_URL}/organizaciones/${orgId}/`)).toBe(true);

  const panorama = await llamar('panorama_organizacion');
  expect(panorama.isError).toBeFalsy();
  const pan = cuerpo(panorama);
  expect(pan.datos.organizacion.name).toBe('Asociación Asistente IA');
  expect(pan.datos.mi_trabajo.disponible).toBe(true);
  expect(JSON.stringify(pan)).not.toContain(NOMBRE);

  // Alcance: la organización ajena se niega como a la cuenta; la propia se consulta (control).
  const ajena = await llamar('listar_lotes', { organizacion_id: orgAjena });
  expect(ajena.isError).toBe(true);
  expect([403, 404]).toContain(cuerpo(ajena).error.estado_http);
  const propia = await llamar('listar_lotes', { organizacion_id: orgId });
  expect(propia.isError).toBeFalsy();

  // El token no escribe aunque se use fuera del conector: la API lo rechaza.
  const escritura = await fetch(`${API_URL}/api/v1/organizations/${orgId}/producers`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenIa}` }, body: JSON.stringify({ producer_code: 'IA-PR2' }) });
  expect(escritura.status).toBe(403);
  expect((await escritura.json()).error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
});

test('revocar en Mi cuenta corta el acceso del asistente al instante', async () => {
  const page = await ctx.newPage();
  await page.goto('/cuenta');
  const seccion = page.locator('section', { has: page.getByRole('heading', { name: 'Acceso para asistentes de IA' }) });
  await seccion.getByRole('button', { name: 'Revocar Claude Desktop – E2E' }).click();
  await expect(seccion.getByRole('row', { name: /Claude Desktop – E2E/ }).getByText('Revocado')).toBeVisible();
  const r = await llamar('quien_soy');
  expect(r.isError).toBe(true);
  expect(cuerpo(r).error).toMatchObject({ estado_http: 401, codigo: 'UNAUTHENTICATED' });
});
