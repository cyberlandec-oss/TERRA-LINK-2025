import { parsePiiConfig, type PiiKeyConfig } from './crypto/pii';
import type { ObjectStoreConfig } from './storage/object-store';

// Configuración validada al arrancar. Nunca se registran los valores, solo los nombres faltantes.
export interface LoginRateLimitConfig {
  /** Ventana de conteo y duración máxima del bloqueo temporal, en segundos. */
  windowSeconds: number;
  /** Fallos permitidos por cuenta desde un mismo origen (IP). */
  maxPerAccountAndIp: number;
  /** Fallos permitidos por cuenta desde cualquier origen (frena ataques distribuidos). */
  maxPerAccount: number;
  /** Fallos permitidos por origen contra cualquier cuenta (frena barridos de cuentas). */
  maxPerIp: number;
}

/**
 * Acceso federado OIDC (P1-015 / D-54). Desactivado por defecto: sin `SSO_ENABLED=true` no existe ningún inicio
 * de sesión federado. Los destinos de retorno son una lista cerrada: solo coincidencia exacta.
 */
export interface SsoConfig {
  enabled: boolean;
  /** Emisor tal como lo declara el proveedor (`iss` de los tokens). */
  issuer: string;
  /** Dirección del descubrimiento si difiere del emisor (p. ej. nombre de servicio dentro de Docker). */
  discoveryUrl: string;
  clientId: string;
  /** Vacío = cliente público (solo PKCE). */
  clientSecret: string;
  redirectUris: string[];
  scope: string;
  /** Vigencia de un inicio de sesión en curso. */
  flowTtlSeconds: number;
  /** Etiqueta mostrada al usuario. */
  label: string;
  /** Reloj tolerado entre este servidor y el proveedor, en segundos. */
  clockToleranceSeconds: number;
}

/**
 * A-11 fase 2 / D-56: servidor de autorización OAuth 2.1 para el conector MCP remoto (Claude.ai, ChatGPT).
 * Desactivado por defecto: sin `OAUTH_ENABLED=true` todas sus rutas responden 404.
 */
export interface OAuthConfig {
  enabled: boolean;
  /** Emisor público (URL de esta API, sin ruta). Aparece en los metadatos RFC 8414. */
  issuer: string;
  /** URL pública del servidor MCP remoto: única audiencia (`resource`, RFC 8707) admitida. */
  mcpResourceUrl: string;
  /** Orígenes cuyos destinos de retorno se aceptan en el registro dinámico de clientes (coincidencia exacta de origen). */
  allowedRedirectOrigins: string[];
  /** Página de consentimiento de la web (la API redirige allí con `?solicitud=`). */
  consentUrl: string;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  /** Vigencia de una solicitud de autorización pendiente de decisión y de su código, en segundos. */
  requestTtlSeconds: number;
  codeTtlSeconds: number;
  /** Registros de clientes permitidos por origen (IP) y hora. */
  registrationsPerHourPerIp: number;
}

export interface AppConfig {
  port: number;
  databaseUrl: string;
  redisUrl: string;
  /** Prefijo de claves Redis; permite aislar entornos y corridas de prueba. */
  redisKeyPrefix: string;
  jwtSecret: string;
  jwtTtlSeconds: number;
  webOrigin: string;
  /** Express `trust proxy`: solo activar detrás de un proxy conocido; si no, X-Forwarded-For es falsificable. */
  trustProxy: boolean;
  loginRateLimit: LoginRateLimitConfig;
  /** Vigencia de las invitaciones (P0-002), en horas. */
  invitationTtlHours: number;
  /** D-19: verificación del correo por enlace. `local` entrega el enlace en pantalla (NO prueba el control del buzón); `disabled` no entrega nada (producción hasta tener un canal de correo). */
  mail: { transport: 'local' | 'disabled'; verificationTtlHours: number };
  /** Claves de cifrado de datos personales (obligatorias). */
  pii: PiiKeyConfig;
  /** Almacenamiento privado S3 compatible (originales importados). */
  objectStore: ObjectStoreConfig;
  /** Perfil de importación GeoJSON (P0-009): límites configurables. */
  geojson: GeoJsonLimits;
  /** P0-018: escáner antimalware (clamd) y límites de documentos. */
  scanner: { host: string; port: number; timeoutMs: number };
  documents: { maxBytes: number; orgQuotaBytes: number };
  sso: SsoConfig;
  oauth: OAuthConfig;
  demo: DemoConfig;
}

/**
 * D-57 / ADR-0010: demo de autoservicio. Deshabilitada por omisión: sin `DEMO_PROVISIONING_ENABLED=true` las rutas de
 * provisión responden 404 y la tarea programada no corre. En producción solo se admite con `DEMO_ENVIRONMENT=demo`
 * (instancia propia de demos): una instalación real no puede crear demos por descuido.
 */
export interface DemoConfig {
  enabled: boolean;
  /** Secreto HMAC compartido con el CRM (≥ 32 caracteres). */
  secret: string | null;
  /** Destino de los eventos de uso agregados (`/api/ingest/trial` del CRM); sin él, los eventos se marcan SKIPPED. */
  crmEventsUrl: string | null;
  dailyQuota: number;
  retentionDays: number;
  maxExtensions: number;
  /** Ventana de validez de la firma, en segundos. */
  signatureWindowSeconds: number;
  /** Intervalo de la tarea programada (vencimientos, eventos, concesión del comprador), en milisegundos. */
  jobIntervalMs: number;
}

export function loadDemoConfig(env: NodeJS.ProcessEnv): DemoConfig {
  const enabled = env.DEMO_PROVISIONING_ENABLED === 'true';
  const secret = env.DEMO_PROVISIONING_SECRET ?? null;
  if (enabled) {
    if (!secret || secret.length < 32) throw new Error('DEMO_PROVISIONING_SECRET debe tener al menos 32 caracteres cuando DEMO_PROVISIONING_ENABLED=true');
    if (env.NODE_ENV === 'production' && env.DEMO_ENVIRONMENT !== 'demo') {
      throw new Error('DEMO_PROVISIONING_ENABLED solo se admite en producción con DEMO_ENVIRONMENT=demo (instancia propia de demos)');
    }
  }
  return {
    enabled,
    secret: enabled ? secret : null,
    crmEventsUrl: env.DEMO_CRM_EVENTS_URL ?? null,
    dailyQuota: positiveInt('DEMO_DAILY_QUOTA', env, 20),
    retentionDays: positiveInt('DEMO_RETENTION_DAYS', env, 30),
    maxExtensions: positiveInt('DEMO_MAX_EXTENSIONS', env, 1),
    signatureWindowSeconds: positiveInt('DEMO_SIGNATURE_WINDOW_SECONDS', env, 300),
    jobIntervalMs: positiveInt('DEMO_JOB_INTERVAL_MS', env, 60_000),
  };
}

export interface GeoJsonLimits {
  maxBytes: number;
  maxPositions: number;
  maxDepth: number;
  maxComponents: number;
  maxRingsPerPolygon: number;
}

function required(name: string, env: NodeJS.ProcessEnv): string {
  const value = env[name];
  if (!value) throw new Error(`Variable de entorno requerida no definida: ${name}`);
  return value;
}

function positiveInt(name: string, env: NodeJS.ProcessEnv, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} debe ser un entero positivo`);
  return n;
}

export function loadSsoConfig(env: NodeJS.ProcessEnv): SsoConfig {
  const enabled = env.SSO_ENABLED === 'true';
  const redirectUris = (env.SSO_REDIRECT_URIS ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  const sso: SsoConfig = {
    enabled,
    issuer: env.SSO_OIDC_ISSUER ?? '',
    discoveryUrl: env.SSO_OIDC_DISCOVERY_URL ?? env.SSO_OIDC_ISSUER ?? '',
    clientId: env.SSO_OIDC_CLIENT_ID ?? '',
    clientSecret: env.SSO_OIDC_CLIENT_SECRET ?? '',
    redirectUris,
    scope: env.SSO_OIDC_SCOPE ?? 'openid email profile',
    flowTtlSeconds: positiveInt('SSO_FLOW_TTL_SECONDS', env, 600),
    label: env.SSO_LABEL ?? 'Acceso corporativo',
    clockToleranceSeconds: positiveInt('SSO_CLOCK_TOLERANCE_SECONDS', env, 30),
  };
  if (enabled) {
    const faltan = [['SSO_OIDC_ISSUER', sso.issuer], ['SSO_OIDC_CLIENT_ID', sso.clientId]].filter(([, v]) => !v).map(([k]) => k);
    if (faltan.length || redirectUris.length === 0) {
      throw new Error(`SSO_ENABLED=true exige: ${[...faltan, ...(redirectUris.length === 0 ? ['SSO_REDIRECT_URIS'] : [])].join(', ')}`);
    }
    // Un destino de retorno comodín o con fragmento abriría la redirección a terceros.
    for (const u of redirectUris) {
      let p: URL;
      try { p = new URL(u); } catch { throw new Error(`SSO_REDIRECT_URIS contiene una URL inválida: ${u}`); }
      if (p.hash || u.includes('*')) throw new Error('SSO_REDIRECT_URIS no admite comodines ni fragmentos');
    }
  }
  return sso;
}

export const OAUTH_DEFAULT_REDIRECT_ORIGINS = ['https://claude.ai', 'https://claude.com', 'https://chatgpt.com'];

function origenEstricto(nombre: string, valor: string, permitirHttpLocal: boolean): string {
  let u: URL;
  try { u = new URL(valor); } catch { throw new Error(`${nombre} contiene una URL inválida: ${valor}`); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(permitirHttpLocal && local && u.protocol === 'http:')) throw new Error(`${nombre} exige https (http solo en localhost): ${valor}`);
  if (u.username || u.password || u.hash || u.search || valor.includes('*')) throw new Error(`${nombre} no admite credenciales, comodines, consultas ni fragmentos: ${valor}`);
  return u.origin;
}

export function loadOAuthConfig(env: NodeJS.ProcessEnv, webOrigin: string): OAuthConfig {
  const enabled = env.OAUTH_ENABLED === 'true';
  const lista = (env.OAUTH_ALLOWED_REDIRECT_ORIGINS ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  const cfg: OAuthConfig = {
    enabled,
    issuer: (env.OAUTH_ISSUER ?? '').replace(/\/+$/, ''),
    mcpResourceUrl: env.MCP_RESOURCE_URL ?? '',
    allowedRedirectOrigins: lista.length ? lista : OAUTH_DEFAULT_REDIRECT_ORIGINS,
    consentUrl: env.OAUTH_CONSENT_URL ?? `${webOrigin.split(',')[0].trim().replace(/\/+$/, '')}/autorizar`,
    accessTtlSeconds: positiveInt('OAUTH_ACCESS_TTL_SECONDS', env, 3600),
    refreshTtlDays: positiveInt('OAUTH_REFRESH_TTL_DAYS', env, 30),
    requestTtlSeconds: positiveInt('OAUTH_REQUEST_TTL_SECONDS', env, 600),
    codeTtlSeconds: positiveInt('OAUTH_CODE_TTL_SECONDS', env, 60),
    registrationsPerHourPerIp: positiveInt('OAUTH_REGISTRATIONS_PER_HOUR_PER_IP', env, 20),
  };
  if (enabled) {
    const faltan = [['OAUTH_ISSUER', cfg.issuer], ['MCP_RESOURCE_URL', cfg.mcpResourceUrl]].filter(([, v]) => !v).map(([k]) => k);
    if (faltan.length) throw new Error(`OAUTH_ENABLED=true exige: ${faltan.join(', ')}`);
    if (origenEstricto('OAUTH_ISSUER', cfg.issuer, true) !== cfg.issuer) throw new Error('OAUTH_ISSUER debe ser solo un origen (sin ruta)');
    const r = new URL(cfg.mcpResourceUrl);
    origenEstricto('MCP_RESOURCE_URL', r.origin, true);
    if (r.hash || r.search) throw new Error('MCP_RESOURCE_URL no admite consultas ni fragmentos');
    cfg.allowedRedirectOrigins = cfg.allowedRedirectOrigins.map((o) => origenEstricto('OAUTH_ALLOWED_REDIRECT_ORIGINS', o, true));
    if (cfg.accessTtlSeconds > 86_400) throw new Error('OAUTH_ACCESS_TTL_SECONDS no puede superar 86400');
    if (cfg.refreshTtlDays > 90) throw new Error('OAUTH_REFRESH_TTL_DAYS no puede superar 90');
  }
  return cfg;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const jwtSecret = required('JWT_SECRET', env);
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  return {
    port: positiveInt('API_PORT', env, 4000),
    databaseUrl: required('DATABASE_URL', env),
    redisUrl: required('REDIS_URL', env),
    redisKeyPrefix: env.REDIS_KEY_PREFIX ?? 'tl:',
    jwtSecret,
    jwtTtlSeconds: positiveInt('JWT_TTL_SECONDS', env, 3600),
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:3000',
    trustProxy: env.TRUST_PROXY === 'true',
    loginRateLimit: {
      windowSeconds: positiveInt('LOGIN_RL_WINDOW_SECONDS', env, 900),
      maxPerAccountAndIp: positiveInt('LOGIN_RL_MAX_PER_ACCOUNT_IP', env, 5),
      maxPerAccount: positiveInt('LOGIN_RL_MAX_PER_ACCOUNT', env, 20),
      maxPerIp: positiveInt('LOGIN_RL_MAX_PER_IP', env, 50),
    },
    invitationTtlHours: positiveInt('INVITATION_TTL_HOURS', env, 72),
    mail: { transport: (env.MAIL_TRANSPORT ?? (env.NODE_ENV === 'production' ? 'disabled' : 'local')) === 'local' ? 'local' : 'disabled', verificationTtlHours: positiveInt('EMAIL_VERIFICATION_TTL_HOURS', env, 24) },
    objectStore: {
      endpoint: env.S3_ENDPOINT ?? `http://localhost:${env.S3_PORT ?? '9000'}`,
      region: env.S3_REGION ?? 'us-east-1',
      accessKey: required('S3_ACCESS_KEY', env),
      secretKey: required('S3_SECRET_KEY', env),
      bucket: env.S3_BUCKET ?? 'terra-link-private',
    },
    geojson: {
      maxBytes: positiveInt('GEOJSON_MAX_BYTES', env, 1_048_576),
      maxPositions: positiveInt('GEOJSON_MAX_POSITIONS', env, 5000),
      maxDepth: positiveInt('GEOJSON_MAX_DEPTH', env, 10),
      maxComponents: positiveInt('GEOJSON_MAX_COMPONENTS', env, 50),
      maxRingsPerPolygon: positiveInt('GEOJSON_MAX_RINGS', env, 50),
    },
    scanner: { host: env.SCANNER_HOST ?? 'localhost', port: positiveInt('SCANNER_PORT', env, 3310), timeoutMs: positiveInt('SCANNER_TIMEOUT_MS', env, 30_000) },
    documents: { maxBytes: positiveInt('DOCUMENT_MAX_BYTES', env, 10 * 1024 * 1024), orgQuotaBytes: positiveInt('DOCUMENT_ORG_QUOTA_BYTES', env, 1024 * 1024 * 1024) },
    sso: loadSsoConfig(env),
    oauth: loadOAuthConfig(env, env.WEB_ORIGIN ?? 'http://localhost:3000'),
    demo: loadDemoConfig(env),
    pii: (() => {
      const pii = parsePiiConfig(env);
      if (!pii) throw new Error('Variables requeridas no definidas: PII_KEYS, PII_ACTIVE_KEY_ID, PII_INDEX_KEY');
      return pii;
    })(),
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
