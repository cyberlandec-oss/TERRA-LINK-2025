import { createHash, randomBytes } from 'crypto';
import type { Kysely } from 'kysely';
import { unauthenticated } from '../common/errors';
import type { OAuthConfig } from '../config';
import type { Database } from '../db/schema';
import type { AuthUser } from './auth';
import { PAT_SCOPE } from './pat';

// A-11 fase 2 / D-56 (2026-12-19) — núcleo del servidor de autorización OAuth 2.1 para el conector MCP remoto.
//
// Una aplicación conectada (Claude.ai, ChatGPT) obtiene, con el consentimiento explícito de la persona, una credencial
// de acceso (`tlo_…`) con EXACTAMENTE las mismas reglas que un token personal de fase 1: solo lectura, lista cerrada
// de rutas GET marcadas con `@TokenScope('mcp:read')`, sin rol de plataforma y con la autorización de siempre por
// organización/acción/recurso. Además:
//   · Audiencia (RFC 8707): solo vale si su autorización se emitió para el MCP_RESOURCE_URL configurado.
//   · Vida corta (1 h por omisión); la renovación (`tlr_…`) rota en cada uso y su reutilización revoca la autorización.
//   · Deja de valer si se revoca la aplicación, si la cuenta se desactiva o si se invalidan sus sesiones.
//   · Con OAUTH_ENABLED=false ninguna credencial `tlo_` es válida.
// Se guardan solo huellas SHA-256 de secretos de 256 bits aleatorios.

export const OAUTH_ACCESS_PREFIX = 'tlo_';
export const OAUTH_REFRESH_PREFIX = 'tlr_';
export const OAUTH_CLIENT_PREFIX = 'tlc_';
export const OAUTH_SCOPE = PAT_SCOPE;
export const OAUTH_SCOPE_DESCRIPTION =
  'Solo lectura para asistentes de IA (MCP): consultar lo mismo que tu cuenta ve en Terra Link —organizaciones, lotes, expedientes, ' +
  'riesgo, embarques, indicadores y pendientes—. No modifica datos, no descarga archivos ni geometrías y no decide nada regulatorio.';
const LAST_USED_GRANULARITY_MS = 60_000;

export const sha256Hex = (raw: string) => createHash('sha256').update(raw, 'utf8').digest('hex');
export const sha256B64url = (raw: string) => createHash('sha256').update(raw, 'ascii').digest('base64url');

export function newSecret(prefix: string): { raw: string; hash: string } {
  const raw = `${prefix}${randomBytes(32).toString('base64url')}`;
  return { raw, hash: sha256Hex(raw) };
}

export const newClientId = () => `${OAUTH_CLIENT_PREFIX}${randomBytes(16).toString('base64url')}`;

/** Compara direcciones de recurso sin depender de la barra final (`https://x/mcp` ≡ `https://x/mcp/`). */
export const normalizarRecurso = (u: string) => u.trim().replace(/\/+$/, '');

export const isOAuthAccessLike = (raw: string) => raw.startsWith(OAUTH_ACCESS_PREFIX);

/** Autentica una credencial de acceso de aplicación conectada. Cualquier fallo es el mismo 401 uniforme. */
export async function authenticateOAuthAccess(raw: string, db: Kysely<Database>, cfg: OAuthConfig): Promise<AuthUser> {
  if (!cfg.enabled || !/^tlo_[A-Za-z0-9_-]{43}$/.test(raw)) throw unauthenticated();
  const row = await db
    .selectFrom('oauth_grant_credentials as c')
    .innerJoin('oauth_grants as g', 'g.id', 'c.grant_id')
    .innerJoin('users as u', 'u.id', 'g.user_id')
    .select([
      'c.kind', 'c.expires_at', 'c.revoked_at as cred_revoked_at', 'g.id as grant_id', 'g.scope', 'g.resource', 'g.revoked_at',
      'g.last_used_at', 'g.user_token_version', 'u.id as user_id', 'u.email', 'u.status', 'u.token_version',
    ])
    .where('c.secret_hash', '=', sha256Hex(raw))
    .executeTakeFirst();
  const now = Date.now();
  if (
    !row || row.kind !== 'ACCESS' || row.cred_revoked_at || row.revoked_at || new Date(row.expires_at).getTime() <= now ||
    normalizarRecurso(row.resource) !== normalizarRecurso(cfg.mcpResourceUrl) ||
    row.status !== 'ACTIVE' || row.token_version !== row.user_token_version || row.scope !== OAUTH_SCOPE
  ) throw unauthenticated();
  if (!row.last_used_at || now - new Date(row.last_used_at).getTime() > LAST_USED_GRANULARITY_MS) {
    await db.updateTable('oauth_grants').set({ last_used_at: new Date(now) }).where('id', '=', row.grant_id).execute();
  }
  return { id: row.user_id, email: row.email, platformRole: null, sessionId: null, method: 'oauth', tokenId: row.grant_id, tokenScope: OAUTH_SCOPE };
}
