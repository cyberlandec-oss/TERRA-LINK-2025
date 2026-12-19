// Cliente delgado de la API REST de Terra Link para el conector MCP (A-11 / D-55).
// No accede a la base: cada consulta pasa por la autenticación, la autorización y el alcance de la API.

export interface Config {
  apiUrl: URL;
  webUrl: URL;
  token: string;
  timeoutMs: number;
}

export class ConfigError extends Error {}

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function url(nombre: string, valor: string | undefined, porDefecto?: string): URL {
  const v = (valor ?? porDefecto ?? '').trim();
  let u: URL;
  try { u = new URL(v); } catch { throw new ConfigError(`${nombre} no es una dirección válida.`); }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) {
    // El token viaja en cada petición: fuera del propio equipo solo por HTTPS.
    throw new ConfigError(`${nombre} debe usar https (http solo se admite en localhost).`);
  }
  if (u.username || u.password) throw new ConfigError(`${nombre} no puede incluir credenciales.`);
  return u;
}

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const token = (env.TERRA_LINK_TOKEN ?? '').trim();
  if (!/^tlp_[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new ConfigError('Falta TERRA_LINK_TOKEN o no tiene el formato de un token personal (tlp_…). Créalo en Terra Link › Mi cuenta › Acceso para asistentes de IA.');
  }
  const timeout = Number(env.TERRA_LINK_TIMEOUT_MS ?? 20_000);
  return {
    apiUrl: url('TERRA_LINK_API_URL', env.TERRA_LINK_API_URL, 'http://localhost:4000'),
    webUrl: url('TERRA_LINK_WEB_URL', env.TERRA_LINK_WEB_URL, 'http://localhost:3000'),
    token,
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 && timeout <= 120_000 ? timeout : 20_000,
  };
}

/** Error de la API con su código estable; nunca incluye el token ni detalles internos. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

const MENSAJES: Record<number, string> = {
  401: 'El acceso no es válido, venció o fue revocado. Crea un token nuevo o vuelve a conectar la aplicación en Terra Link › Mi cuenta.',
  403: 'Tu cuenta o este acceso no alcanzan esta consulta.',
  404: 'No existe o no está disponible para tu cuenta.',
};

export type Fetch = typeof fetch;

export class TerraLinkApi {
  constructor(private readonly config: Config, private readonly fetchImpl: Fetch = fetch) {}

  get webUrl(): URL { return this.config.webUrl; }

  async get<T = unknown>(ruta: string, consulta: Record<string, string | number | undefined> = {}): Promise<T> {
    if (!ruta.startsWith('/api/v1/')) throw new Error('Ruta no permitida');
    const u = new URL(ruta, this.config.apiUrl);
    // La ruta no puede cambiar de servidor (p. ej. «//otro-host»): el token solo va a la API configurada.
    if (u.origin !== this.config.apiUrl.origin) throw new Error('Ruta no permitida');
    for (const [k, v] of Object.entries(consulta)) if (v !== undefined && v !== '') u.searchParams.set(k, String(v));
    let res: Response;
    try {
      res = await this.fetchImpl(u, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.config.token}`, Accept: 'application/json', 'User-Agent': 'terra-link-mcp' },
        // Una redirección podría llevar el token a otro destino: no se sigue.
        redirect: 'error',
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (e) {
      const porTiempo = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      throw new ApiError(0, porTiempo ? 'API_TIMEOUT' : 'API_UNREACHABLE',
        porTiempo ? 'Terra Link no respondió a tiempo. Reintenta en un momento.' : 'No se pudo conectar con Terra Link. Comprueba que la API esté en marcha y la dirección configurada.');
    }
    const cuerpo = await res.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
    if (!res.ok) {
      const code = typeof cuerpo?.error?.code === 'string' ? cuerpo.error.code : `HTTP_${res.status}`;
      const msg = res.status >= 500
        ? 'Terra Link tuvo un error interno. Reintenta más tarde.'
        : (typeof cuerpo?.error?.message === 'string' ? cuerpo.error.message : MENSAJES[res.status] ?? 'La consulta no se pudo completar.');
      throw new ApiError(res.status, code, msg);
    }
    return cuerpo as T;
  }
}
