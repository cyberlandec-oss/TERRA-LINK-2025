// Conector MCP REMOTO de Terra Link por HTTP (A-11 fase 2 / D-56): para conectores personalizados de Claude.ai y ChatGPT.
//
// Capa delgada y SIN estado delante de la API de Terra Link, en el mismo dominio de confianza:
//   · Recurso protegido OAuth (RFC 9728): publica sus metadatos y responde 401 con `WWW-Authenticate: Bearer
//     resource_metadata=…` cuando falta o no vale la credencial; así el cliente descubre el servidor de autorización.
//   · Solo acepta credenciales de aplicación conectada (`tlo_…`). La validez, la audiencia (MCP_RESOURCE_URL) y el
//     alcance cerrado de solo lectura los comprueba LA API en cada consulta; aquí no se decide ningún permiso.
//   · No acepta tokens personales (`tlp_…`): esos no tienen audiencia y son para el conector local por stdio.
//   · Rechaza cabeceras Origin no permitidas (protección contra «DNS rebinding»), cuerpos mayores de 1 MiB y todo lo
//     que no sea POST /mcp. Reutiliza las mismas herramientas y la misma minimización de datos personales que la fase 1.
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ApiError, ConfigError, TerraLinkApi, type Fetch } from './api-client.js';
import { crearServidor, VERSION } from './server.js';

export interface HttpConfig {
  /** URL pública del punto MCP (p. ej. https://mcp.ejemplo.ec/mcp): audiencia de las credenciales. */
  resourceUrl: URL;
  /** Emisor del servidor de autorización (la API de Terra Link, origen público). */
  authServer: URL;
  apiUrl: URL;
  webUrl: URL;
  host: string;
  port: number;
  timeoutMs: number;
  allowedOrigins: string[];
}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_BODY = 1024 * 1024;
const CACHE_MS = 30_000;
const CREDENCIAL = /^tlo_[A-Za-z0-9_-]{43}$/;

function url(nombre: string, valor: string | undefined, porDefecto?: string): URL {
  const v = (valor ?? porDefecto ?? '').trim();
  if (!v) throw new ConfigError(`Falta ${nombre}.`);
  let u: URL;
  try { u = new URL(v); } catch { throw new ConfigError(`${nombre} no es una dirección válida.`); }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) throw new ConfigError(`${nombre} debe usar https (http solo en localhost).`);
  if (u.username || u.password || u.hash) throw new ConfigError(`${nombre} no puede incluir credenciales ni fragmentos.`);
  return u;
}

export function leerConfigHttp(env: NodeJS.ProcessEnv = process.env): HttpConfig {
  const resourceUrl = url('MCP_RESOURCE_URL', env.MCP_RESOURCE_URL);
  if (resourceUrl.search) throw new ConfigError('MCP_RESOURCE_URL no admite consultas.');
  const port = Number(env.MCP_HTTP_PORT ?? 4300);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError('MCP_HTTP_PORT inválido.');
  const timeout = Number(env.TERRA_LINK_TIMEOUT_MS ?? 20_000);
  const origenes = (env.MCP_ALLOWED_ORIGINS ?? 'https://claude.ai,https://claude.com,https://chatgpt.com').split(',').map((o) => o.trim()).filter(Boolean);
  return {
    resourceUrl,
    authServer: url('TERRA_LINK_AUTH_SERVER', env.TERRA_LINK_AUTH_SERVER),
    apiUrl: url('TERRA_LINK_API_URL', env.TERRA_LINK_API_URL, 'http://localhost:4000'),
    webUrl: url('TERRA_LINK_WEB_URL', env.TERRA_LINK_WEB_URL, 'http://localhost:3000'),
    // Por omisión solo escucha en el propio equipo: la exposición pública va detrás de un proxy con TLS.
    host: env.MCP_HTTP_HOST ?? '127.0.0.1',
    port,
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 && timeout <= 120_000 ? timeout : 20_000,
    allowedOrigins: [...new Set([...origenes, resourceUrl.origin])],
  };
}

/** Ruta de los metadatos según RFC 9728 §3.1: /.well-known/oauth-protected-resource + ruta del recurso. */
export const rutaMetadatos = (resource: URL) => `/.well-known/oauth-protected-resource${resource.pathname === '/' ? '' : resource.pathname.replace(/\/+$/, '')}`;

export function crearServidorHttp(cfg: HttpConfig, fetchImpl: Fetch = fetch): Server {
  const metadatosUrl = new URL(rutaMetadatos(cfg.resourceUrl), cfg.resourceUrl.origin).toString();
  const rutaMcp = cfg.resourceUrl.pathname.replace(/\/+$/, '') || '/';
  // Credenciales ya comprobadas contra la API (solo su huella, nunca el secreto), por poco tiempo.
  const validas = new Map<string, number>();

  const json = (res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(JSON.stringify(body));
  };
  const noAutorizado = (res: ServerResponse, invalida: boolean) => json(res, 401,
    { error: invalida ? 'invalid_token' : 'unauthorized', error_description: 'Conecta Terra Link desde tu asistente e inicia sesión para autorizar el acceso.' },
    { 'WWW-Authenticate': `Bearer resource_metadata="${metadatosUrl}"${invalida ? ', error="invalid_token"' : ''}, scope="mcp:read"` });

  async function credencialValida(token: string): Promise<'ok' | 'invalida' | 'caida'> {
    const huella = createHash('sha256').update(token).digest('hex');
    const hasta = validas.get(huella);
    if (hasta && hasta > Date.now()) return 'ok';
    try {
      await new TerraLinkApi({ apiUrl: cfg.apiUrl, webUrl: cfg.webUrl, token, timeoutMs: cfg.timeoutMs }, fetchImpl).get('/api/v1/me');
    } catch (e) {
      validas.delete(huella);
      return e instanceof ApiError && e.status === 401 ? 'invalida' : 'caida';
    }
    if (validas.size > 5000) validas.clear();
    validas.set(huella, Date.now() + CACHE_MS);
    return 'ok';
  }

  async function leerCuerpo(req: IncomingMessage): Promise<unknown> {
    const partes: Buffer[] = [];
    let total = 0;
    for await (const p of req) {
      total += (p as Buffer).length;
      if (total > MAX_BODY) throw new RangeError('cuerpo');
      partes.push(p as Buffer);
    }
    return JSON.parse(Buffer.concat(partes).toString('utf8'));
  }

  return createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://local');
      const origin = req.headers.origin;
      if (origin && !cfg.allowedOrigins.includes(origin)) return json(res, 403, { error: 'forbidden_origin' });
      const cors: Record<string, string> = origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id' } : {};
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Mcp-Protocol-Version, Accept', 'Access-Control-Max-Age': '600' });
        return res.end();
      }
      if (req.method === 'GET' && (u.pathname === rutaMetadatos(cfg.resourceUrl) || u.pathname === '/.well-known/oauth-protected-resource')) {
        return json(res, 200, {
          resource: cfg.resourceUrl.toString(),
          authorization_servers: [cfg.authServer.origin],
          scopes_supported: ['mcp:read'],
          bearer_methods_supported: ['header'],
          resource_name: 'Terra Link (solo lectura)',
          resource_documentation: new URL('/cuenta', cfg.webUrl).toString(),
        }, { ...cors, 'Cache-Control': 'public, max-age=300' });
      }
      if (req.method === 'GET' && u.pathname === '/healthz') return json(res, 200, { status: 'ok', version: VERSION });
      if (u.pathname.replace(/\/+$/, '') !== rutaMcp.replace(/\/+$/, '') && !(rutaMcp === '/' && u.pathname === '/')) return json(res, 404, { error: 'not_found' });
      // Servidor sin estado: no hay flujo de eventos por GET ni sesiones que cerrar.
      if (req.method !== 'POST') return json(res, 405, { error: 'method_not_allowed' }, { ...cors, Allow: 'POST' });
      for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
      const auth = req.headers.authorization ?? '';
      if (!auth.startsWith('Bearer ')) return noAutorizado(res, false);
      const token = auth.slice(7).trim();
      if (!CREDENCIAL.test(token)) return noAutorizado(res, true);
      const estado = await credencialValida(token);
      if (estado === 'invalida') return noAutorizado(res, true);
      if (estado === 'caida') return json(res, 503, { error: 'temporarily_unavailable', error_description: 'Terra Link no responde. Reintenta en un momento.' });
      let cuerpo: unknown;
      try { cuerpo = await leerCuerpo(req); } catch (e) {
        return json(res, e instanceof RangeError ? 413 : 400, { jsonrpc: '2.0', error: { code: -32700, message: e instanceof RangeError ? 'Petición demasiado grande.' : 'JSON inválido.' }, id: null });
      }
      const server = crearServidor({ apiUrl: cfg.apiUrl, webUrl: cfg.webUrl, token, timeoutMs: cfg.timeoutMs }, fetchImpl);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { void transport.close(); void server.close(); });
      await server.connect(transport);
      await transport.handleRequest(req, res, cuerpo);
    } catch {
      if (!res.headersSent) json(res, 500, { error: 'server_error' });
      else res.end();
    }
  });
}
