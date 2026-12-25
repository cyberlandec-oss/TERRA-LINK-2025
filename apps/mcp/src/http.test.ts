import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigError } from './api-client.js';
import { crearServidorHttp, leerConfigHttp, rutaMetadatos, type HttpConfig } from './http.js';

// Modo HTTP (A-11 fase 2 / D-56) contra una API SIMULADA: prueba el protocolo de recurso protegido y el transporte.
// La prueba contra la API real (OAuth completo, alcance y revocación) está en e2e.
const VALIDA = `tlo_${'v'.repeat(43)}`;
const REVOCADA = `tlo_${'r'.repeat(43)}`;
const ORG = '11111111-1111-4111-8111-111111111111';

describe('servidor MCP remoto (HTTP)', () => {
  let server: Server;
  let base: string;
  const llamadas: Array<{ ruta: string; auth: string | null }> = [];
  let apiCaida = false;

  const api = (async (u: URL, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('authorization');
    llamadas.push({ ruta: u.pathname, auth });
    if (apiCaida) throw new TypeError('fetch failed');
    if (auth !== `Bearer ${VALIDA}`) return new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'x' } }), { status: 401 });
    if (u.pathname === '/api/v1/me') return new Response(JSON.stringify({ id: 'u1', email: 'persona@test.local' }));
    if (u.pathname === '/api/v1/organizations') return new Response(JSON.stringify([{ id: ORG, name: 'Asociación A' }]));
    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'No existe' } }), { status: 404 });
  }) as unknown as typeof fetch;

  beforeAll(async () => {
    const cfg: HttpConfig = {
      resourceUrl: new URL('http://localhost:1/mcp'), authServer: new URL('http://localhost:4000'), apiUrl: new URL('http://localhost:4000'),
      webUrl: new URL('http://localhost:3000'), host: '127.0.0.1', port: 0, timeoutMs: 5000, allowedOrigins: ['https://claude.ai'],
    };
    server = crearServidorHttp(cfg, api);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { await new Promise((r) => server.close(r)); });

  it('publica los metadatos de recurso protegido (RFC 9728) con el servidor de autorización', async () => {
    expect(rutaMetadatos(new URL('https://x.ec/mcp'))).toBe('/.well-known/oauth-protected-resource/mcp');
    for (const ruta of ['/.well-known/oauth-protected-resource/mcp', '/.well-known/oauth-protected-resource']) {
      const r = await fetch(`${base}${ruta}`);
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ resource: 'http://localhost:1/mcp', authorization_servers: ['http://localhost:4000'], scopes_supported: ['mcp:read'] });
    }
  });

  it('sin credencial, con una inválida o con un token personal responde 401 con WWW-Authenticate y no llama a la API salvo para validar', async () => {
    const init = (auth?: string): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(auth ? { Authorization: auth } : {}) }, body: '{}' });
    llamadas.length = 0;
    const sin = await fetch(`${base}/mcp`, init());
    expect(sin.status).toBe(401);
    expect(sin.headers.get('www-authenticate')).toBe('Bearer resource_metadata="http://localhost:1/.well-known/oauth-protected-resource/mcp", scope="mcp:read"');
    const pat = await fetch(`${base}/mcp`, init(`Bearer tlp_${'p'.repeat(43)}`));
    expect(pat.status).toBe(401);
    expect(pat.headers.get('www-authenticate')).toContain('error="invalid_token"');
    expect(llamadas).toEqual([]); // ni el token personal ni la ausencia llegan a la API
    const rev = await fetch(`${base}/mcp`, init(`Bearer ${REVOCADA}`));
    expect(rev.status).toBe(401);
    expect(llamadas).toEqual([{ ruta: '/api/v1/me', auth: `Bearer ${REVOCADA}` }]);
  });

  it('con credencial válida: el cliente MCP oficial lista herramientas y consulta, y la credencial viaja solo a la API configurada', async () => {
    llamadas.length = 0;
    const client = new Client({ name: 'prueba', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${VALIDA}` } } }));
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThan(10);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    const r = await client.callTool({ name: 'listar_organizaciones', arguments: {} });
    expect(r.isError).toBeFalsy();
    expect(JSON.stringify(r)).toContain(ORG);
    await client.close();
    expect(llamadas.every((l) => l.auth === `Bearer ${VALIDA}`)).toBe(true);
    expect(llamadas.map((l) => l.ruta)).toContain('/api/v1/organizations');
    // La validación se guarda poco tiempo: no se llama a /me en cada petición.
    expect(llamadas.filter((l) => l.ruta === '/api/v1/me').length).toBe(1);
  });

  it('rechaza Origin no permitido, métodos distintos de POST, rutas ajenas y cuerpos grandes; API caída → 503', async () => {
    const post = (extra: Record<string, string> = {}, body = '{}') => fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VALIDA}`, ...extra }, body });
    expect((await post({ Origin: 'https://evil.example' })).status).toBe(403);
    expect((await fetch(`${base}/mcp`, { headers: { Authorization: `Bearer ${VALIDA}` } })).status).toBe(405);
    expect((await fetch(`${base}/otra`, { method: 'POST' })).status).toBe(404);
    expect((await post({}, JSON.stringify({ x: 'a'.repeat(1_100_000) }))).status).toBe(413);
    // Origin permitido: CORS con ese origen exacto.
    const pre = await fetch(`${base}/mcp`, { method: 'OPTIONS', headers: { Origin: 'https://claude.ai' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('https://claude.ai');
    apiCaida = true;
    try {
      const otra = `tlo_${'n'.repeat(43)}`;
      const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otra}` }, body: '{}' });
      expect(r.status).toBe(503);
    } finally { apiCaida = false; }
  });

  it('configuración: exige recurso y servidor de autorización; https salvo localhost; escucha local por omisión', () => {
    expect(() => leerConfigHttp({})).toThrow(ConfigError);
    expect(() => leerConfigHttp({ MCP_RESOURCE_URL: 'http://mcp.ejemplo.ec/mcp', TERRA_LINK_AUTH_SERVER: 'https://api.ejemplo.ec' })).toThrow(/https/);
    const c = leerConfigHttp({ MCP_RESOURCE_URL: 'https://mcp.ejemplo.ec/mcp', TERRA_LINK_AUTH_SERVER: 'https://api.ejemplo.ec' });
    expect(c.host).toBe('127.0.0.1');
    expect(c.port).toBe(4300);
    expect(c.allowedOrigins).toEqual(['https://claude.ai', 'https://claude.com', 'https://chatgpt.com', 'https://mcp.ejemplo.ec']);
  });
});
