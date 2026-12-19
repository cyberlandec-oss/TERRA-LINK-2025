import { SetMetadata } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import type { Kysely } from 'kysely';
import { unauthenticated } from '../common/errors';
import type { Database } from '../db/schema';
import type { AuthUser } from './auth';

// A-11 / D-55 (2026-12-19) — tokens personales de acceso para el conector MCP de asistentes de IA (fase 1).
//
// Un token NO es una sesión más: es una credencial de SOLO LECTURA con alcance cerrado.
//   · Solo alcanza rutas GET marcadas con `@TokenScope('mcp:read')` (lista cerrada; el AuthGuard lo exige). Cualquier
//     otra ruta —escrituras, descargas, exportaciones, geometrías, plataforma, gestión de tokens— responde 403.
//   · No hereda el rol de plataforma ni tiene sesión identificada (no puede elevarse).
//   · La autorización por organización/acción/recurso/alcance es la de siempre: el token no concede acceso extra.
//   · Vale mientras la cuenta esté ACTIVA, con la misma `token_version` que al crearlo, sin revocar y sin vencer.

export const PAT_PREFIX = 'tlp_';
export const PAT_SCOPE = 'mcp:read' as const;
export type PatScope = typeof PAT_SCOPE;
export const PAT_MAX_ACTIVE_PER_USER = 10;
export const PAT_MAX_DAYS = 90;
export const PAT_DEFAULT_DAYS = 30;
/** Granularidad del registro de último uso: evita una escritura por petición. */
const LAST_USED_GRANULARITY_MS = 60_000;

export const TOKEN_SCOPE_KEY = 'tokenScope';
/** Marca una ruta (o un controlador) como alcanzable con un token personal del alcance indicado. Solo para GET. */
export const TokenScope = (scope: PatScope) => SetMetadata(TOKEN_SCOPE_KEY, scope);

export const hashPat = (raw: string) => createHash('sha256').update(raw, 'utf8').digest('hex');
export const isPatLike = (raw: string) => raw.startsWith(PAT_PREFIX);

export function generatePat(): { raw: string; prefix: string; hash: string } {
  const raw = `${PAT_PREFIX}${randomBytes(32).toString('base64url')}`;
  return { raw, prefix: raw.slice(0, PAT_PREFIX.length + 8), hash: hashPat(raw) };
}

/** Autentica un token personal. Cualquier fallo es el mismo 401 uniforme (no revela si existió, venció o se revocó). */
export async function authenticatePat(raw: string, db: Kysely<Database>): Promise<AuthUser> {
  if (!/^tlp_[A-Za-z0-9_-]{43}$/.test(raw)) throw unauthenticated();
  const row = await db
    .selectFrom('personal_access_tokens as t')
    .innerJoin('users as u', 'u.id', 't.user_id')
    .select(['t.id', 't.scope', 't.expires_at', 't.revoked_at', 't.last_used_at', 't.user_token_version', 'u.id as user_id', 'u.email', 'u.status', 'u.token_version'])
    .where('t.token_hash', '=', hashPat(raw))
    .executeTakeFirst();
  const now = Date.now();
  if (
    !row || row.revoked_at || new Date(row.expires_at).getTime() <= now ||
    row.status !== 'ACTIVE' || row.token_version !== row.user_token_version
  ) throw unauthenticated();
  if (!row.last_used_at || now - new Date(row.last_used_at).getTime() > LAST_USED_GRANULARITY_MS) {
    await db.updateTable('personal_access_tokens').set({ last_used_at: new Date(now) }).where('id', '=', row.id).execute();
  }
  return { id: row.user_id, email: row.email, platformRole: null, sessionId: null, method: 'pat', tokenId: row.id, tokenScope: row.scope };
}

