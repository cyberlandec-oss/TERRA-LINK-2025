import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { spawn, type ChildProcess } from 'child_process';
import { createHash, randomBytes } from 'crypto';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { API_URL, MCP_HTTP_PORT, MCP_RESOURCE_URL, OAUTH_CLIENT_ORIGIN, SUPER_EMAIL, WEB_URL } from '../env';

// A-11 fase 2 / D-56 — conector MCP REMOTO con OAuth 2.1 de extremo a extremo, con datos SINTÉTICOS propios:
// un cliente OAuth simulado (como Claude.ai o ChatGPT) descubre el servidor de autorización desde el conector, se registra,
// envía a la persona a Terra Link, donde inicia sesión en un navegador real y autoriza; canjea el código con PKCE y usa el
// conector HTTP compilado. Se comprueba: descubrimiento (RFC 9728 → RFC 8414), consentimiento y rechazo, minimización,
// alcance igual al de la cuenta (ajena negada; propia permitida), y que revocar en «Aplicaciones conectadas» corta el acceso.
test.describe.configure({ mode: 'serial' });

const CONECTOR = resolve(__dirname, '..', '..', 'apps', 'mcp', 'dist', 'http-main.js');
const RETORNO = `${OAUTH_CLIENT_ORIGIN}/callback`;
const ADMIN = { email: 'admin-ia-remoto@e2e.local', password: randomBytes(12).toString('base64url') };
const NOMBRE = 'Remotolandia';           // apellido sintético del productor: no debe llegar al asistente
const DOCUMENTO = '1712345678';          // documento sintético
let adminTok = ''; let orgId = ''; let orgAjena = '';
let clientId = ''; let access = ''; let refresh = '';
let proceso: ChildProcess | undefined;
let ctxSesion: BrowserContext | undefined;
let mcp: Client | undefined;

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}
const form = (path: string, datos: Record<string, string>) => fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(datos).toString() });
type Resultado = { isError?: boolean; content?: Array<{ type: string; text?: string }> };
const cuerpo = (r: unknown) => JSON.parse((r as Resultado).content![0].text!);

/** Lleva a la persona por authorize → /autorizar y devuelve la URL a la que el navegador volvió (interceptada). */
async function pasarPorTerraLink(page: Page, decidir: (p: Page) => Promise<void>, challenge: string, state: string) {
  let retorno = '';
  await page.route(`${OAUTH_CLIENT_ORIGIN}/**`, async (route) => { retorno = route.request().url(); await route.fulfill({ status: 200, body: 'cliente simulado' }); });
  const q = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: RETORNO, code_challenge: challenge, code_challenge_method: 'S256', state, scope: 'mcp:read', resource: MCP_RESOURCE_URL });
  await page.goto(`${API_URL}/oauth/authorize?${q}`);
  await expect(page).toHaveURL(new RegExp(`^${WEB_URL}/autorizar\\?solicitud=`));
  await decidir(page);
  await expect.poll(() => retorno).not.toBe('');
  return new URL(retorno);
}

test.afterAll(async () => {
  await mcp?.close().catch(() => undefined);
  await ctxSesion?.close();
  proceso?.kill('SIGTERM');
});

test('preparación: organización con un productor identificado; otra ajena; conector HTTP en marcha', async () => {
  expect(existsSync(CONECTOR), 'compilar antes el conector: npm run build -w apps/mcp').toBe(true);
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  orgId = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Asociación MCP Remoto', organization_type: 'ASSOCIATION', country: 'EC' } })).id;
  orgAjena = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Asociación Ajena MCP Remoto', organization_type: 'ASSOCIATION', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${orgId}/invitations`, { method: 'POST', token: superTok, body: { email: ADMIN.email, role_code: 'ORG_ADMIN' } });
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Admin', last_name: 'Remoto', password: ADMIN.password } });
  adminTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })).access_token;
  await api(`/api/v1/organizations/${orgId}/producers`, { method: 'POST', token: adminTok, body: {
    producer_code: 'RM-PR1', first_name: 'Elena', last_name: NOMBRE, document_type: 'CEDULA', document_number: DOCUMENTO,
  } });

  proceso = spawn(process.execPath, [CONECTOR], {
    env: { ...process.env, MCP_RESOURCE_URL, MCP_HTTP_PORT: String(MCP_HTTP_PORT), TERRA_LINK_AUTH_SERVER: API_URL, TERRA_LINK_API_URL: API_URL, TERRA_LINK_WEB_URL: WEB_URL },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  await expect.poll(async () => (await fetch(`http://localhost:${MCP_HTTP_PORT}/healthz`).catch(() => null))?.status ?? 0, { timeout: 15_000 }).toBe(200);
});

test('descubrimiento: el conector responde 401 y señala sus metadatos, que llevan al servidor de autorización de Terra Link', async () => {
  const r = await fetch(MCP_RESOURCE_URL, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{}' });
  expect(r.status).toBe(401);
  const meta = /resource_metadata="([^"]+)"/.exec(r.headers.get('www-authenticate') ?? '')?.[1];
  expect(meta).toBe(`http://localhost:${MCP_HTTP_PORT}/.well-known/oauth-protected-resource/mcp`);
  const prm = await (await fetch(meta!)).json();
  expect(prm).toMatchObject({ resource: MCP_RESOURCE_URL, authorization_servers: [API_URL] });
  const as = await (await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  expect(as).toMatchObject({ issuer: API_URL, code_challenge_methods_supported: ['S256'] });
  const reg = await fetch(as.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Asistente E2E', redirect_uris: [RETORNO] }) });
  expect(reg.status).toBe(201);
  clientId = (await reg.json()).client_id;
  // Un destino fuera de los orígenes permitidos no se registra.
  const ajeno = await fetch(as.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['https://evil.example/cb'] }) });
  expect(ajeno.status).toBe(400);
});

test('rechazar en Terra Link devuelve access_denied a la aplicación y no emite código', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${WEB_URL}/`);
  await page.evaluate((t) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, adminTok);
  const vuelta = await pasarPorTerraLink(page, async (p) => {
    await expect(p.getByText('Asistente E2E')).toBeVisible();
    await p.getByRole('button', { name: 'Rechazar' }).click();
  }, createHash('sha256').update(randomBytes(32).toString('base64url')).digest('base64url'), 'st-rechazo');
  expect(vuelta.searchParams.get('error')).toBe('access_denied');
  expect(vuelta.searchParams.get('state')).toBe('st-rechazo');
  expect(vuelta.searchParams.get('code')).toBeNull();
  await ctx.close();
});

test('autorizar: inicio de sesión en la pestaña nueva, consentimiento con destino visible y canje con PKCE', async ({ browser }) => {
  const ctx = await browser.newContext(); // pestaña SIN sesión, como la que abre un asistente en la web
  await ctx.addInitScript(() => localStorage.setItem('tl_lang', 'es'));
  const page = await ctx.newPage();
  const verificador = randomBytes(32).toString('base64url');
  const vuelta = await pasarPorTerraLink(page, async (p) => {
    await p.getByLabel('Correo').fill(ADMIN.email);
    await p.getByLabel('Contraseña').fill(ADMIN.password);
    await p.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(p.getByText(/Asistente E2E.*quiere acceder a Terra Link/)).toBeVisible();
    await expect(p.getByTestId('destino-retorno')).toHaveText(OAUTH_CLIENT_ORIGIN);
    await expect(p.getByText(/Solo lectura para asistentes de IA/)).toBeVisible();
    await p.getByRole('button', { name: 'Autorizar acceso de solo lectura' }).click();
  }, createHash('sha256').update(verificador).digest('base64url'), 'st-ok');
  expect(vuelta.searchParams.get('state')).toBe('st-ok');
  expect(vuelta.searchParams.get('iss')).toBe(API_URL);
  const code = vuelta.searchParams.get('code')!;
  expect(code).toBeTruthy();
  // Sin el verificador correcto no hay canje; con él sí.
  expect((await form('/oauth/token', { grant_type: 'authorization_code', client_id: clientId, code, code_verifier: randomBytes(32).toString('base64url'), redirect_uri: RETORNO })).status).toBe(400);
  const t = await form('/oauth/token', { grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verificador, redirect_uri: RETORNO, resource: MCP_RESOURCE_URL });
  expect(t.status).toBe(200);
  const tokens = await t.json();
  access = tokens.access_token; refresh = tokens.refresh_token;
  expect(access).toMatch(/^tlo_/);
  await ctx.close();
});

test('el conector remoto consulta la API real con datos minimizados y el mismo alcance que la cuenta; no escribe', async () => {
  mcp = new Client({ name: 'e2e-remoto', version: '1' });
  await mcp.connect(new StreamableHTTPClientTransport(new URL(MCP_RESOURCE_URL), { requestInit: { headers: { Authorization: `Bearer ${access}` } } }));
  const { tools } = await mcp.listTools();
  expect(tools.every((x) => x.annotations?.readOnlyHint === true)).toBe(true);
  const orgs = cuerpo(await mcp.callTool({ name: 'listar_organizaciones', arguments: {} }));
  expect(JSON.stringify(orgs)).toContain(orgId);
  expect(JSON.stringify(orgs)).not.toContain(orgAjena);
  const prod = await mcp.callTool({ name: 'resumen_productores', arguments: { organizacion_id: orgId } });
  expect(prod.isError).toBeFalsy();
  for (const dato of [NOMBRE, DOCUMENTO]) expect(JSON.stringify(prod)).not.toContain(dato);
  const ajena = await mcp.callTool({ name: 'listar_lotes', arguments: { organizacion_id: orgAjena } });
  expect(ajena.isError).toBe(true);
  expect([403, 404]).toContain(cuerpo(ajena).error.estado_http);
  expect((await mcp.callTool({ name: 'listar_lotes', arguments: { organizacion_id: orgId } })).isError).toBeFalsy();
  const escritura = await fetch(`${API_URL}/api/v1/organizations/${orgId}/producers`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${access}` }, body: JSON.stringify({ producer_code: 'RM-PR2' }) });
  expect(escritura.status).toBe(403);
  expect((await escritura.json()).error.code).toBe('TOKEN_SCOPE_NOT_ALLOWED');
});

test('revocar en «Aplicaciones conectadas» corta consultas y renovación al instante', async ({ browser }) => {
  ctxSesion = await browser.newContext();
  await ctxSesion.addInitScript((t) => { sessionStorage.setItem('tl_token', t); localStorage.setItem('tl_lang', 'es'); }, adminTok);
  const page = await ctxSesion.newPage();
  await page.goto('/cuenta');
  const seccion = page.locator('section', { has: page.getByRole('heading', { name: 'Aplicaciones conectadas' }) });
  const fila = seccion.getByRole('row', { name: /Asistente E2E/ });
  await expect(fila.getByText('Activa')).toBeVisible();
  await expect(fila.getByText(OAUTH_CLIENT_ORIGIN)).toBeVisible();
  await seccion.getByRole('button', { name: 'Revocar Asistente E2E' }).click();
  await expect(fila.getByText('Revocada', { exact: true })).toBeVisible();
  const r = await mcp!.callTool({ name: 'quien_soy', arguments: {} });
  expect(r.isError).toBe(true);
  expect(cuerpo(r).error).toMatchObject({ estado_http: 401, codigo: 'UNAUTHENTICATED' });
  const ren = await form('/oauth/token', { grant_type: 'refresh_token', client_id: clientId, refresh_token: refresh });
  expect(ren.status).toBe(400);
  expect((await ren.json()).error).toBe('invalid_grant');
});
