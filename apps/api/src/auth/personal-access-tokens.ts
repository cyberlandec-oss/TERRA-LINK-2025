import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { randomUUID } from 'crypto';
import type { Kysely } from 'kysely';
import { AuditService } from '../audit/audit.service';
import { conflict, forbidden, notFound } from '../common/errors';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { CurrentUser, isDelegated, type AuthedRequest, type AuthUser } from './auth';
import { generatePat, PAT_DEFAULT_DAYS, PAT_MAX_ACTIVE_PER_USER, PAT_MAX_DAYS, PAT_SCOPE } from './pat';

// A-11 / D-55: gestión de los tokens personales de acceso (crear, listar, revocar) por su titular con sesión
// interactiva. Reglas de uso del token en `pat.ts`.

class CreateAccessTokenDto {
  @ApiProperty({ description: 'Nombre para reconocerlo, p. ej. «Claude Desktop – portátil».', maxLength: 80 })
  @IsString() @MinLength(1) @MaxLength(80) name!: string;

  @ApiPropertyOptional({ description: `Días de vigencia (1–${PAT_MAX_DAYS}). Por omisión ${PAT_DEFAULT_DAYS}.`, minimum: 1, maximum: PAT_MAX_DAYS })
  @IsOptional() @IsInt() @Min(1) @Max(PAT_MAX_DAYS) expires_in_days?: number;
}

type TokenRow = { id: string; name: string; token_prefix: string; scope: string; expires_at: Date | string; created_at: Date | string; last_used_at: Date | string | null; revoked_at: Date | string | null };

function view(t: TokenRow, now = Date.now()) {
  const status = t.revoked_at ? 'REVOKED' : new Date(t.expires_at).getTime() <= now ? 'EXPIRED' : 'ACTIVE';
  return {
    id: t.id, name: t.name, token_prefix: t.token_prefix, scope: t.scope, status,
    expires_at: t.expires_at, created_at: t.created_at, last_used_at: t.last_used_at, revoked_at: t.revoked_at,
  };
}

/** Gestionar tokens exige una sesión interactiva: un token no crea, lista ni revoca tokens. */
export function requireInteractive(user: AuthUser) {
  if (isDelegated(user)) throw forbidden('TOKEN_SCOPE_NOT_ALLOWED', 'Un token de acceso no puede gestionar tokens. Inicia sesión en Terra Link.');
}

@ApiTags('me')
@ApiBearerAuth()
@Controller('api/v1/me/access-tokens')
export class PersonalAccessTokensController {
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    requireInteractive(user);
    const rows = await this.db.selectFrom('personal_access_tokens')
      .select(['id', 'name', 'token_prefix', 'scope', 'expires_at', 'created_at', 'last_used_at', 'revoked_at'])
      .where('user_id', '=', user.id).orderBy('created_at', 'desc').execute();
    const now = Date.now();
    return {
      scope_description: 'Solo lectura para asistentes de IA (MCP): consulta lo mismo que tu cuenta ve en Terra Link; no modifica datos ni descarga archivos.',
      max_active: PAT_MAX_ACTIVE_PER_USER,
      items: rows.map((r) => view(r, now)),
    };
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateAccessTokenDto, @Req() req: AuthedRequest) {
    requireInteractive(user);
    const name = dto.name.trim();
    if (!name) throw conflict('TOKEN_NAME_REQUIRED', 'Indica un nombre para reconocer el token.');
    const days = dto.expires_in_days ?? PAT_DEFAULT_DAYS;
    const id = randomUUID();
    const pat = generatePat();
    const created = await this.db.transaction().execute(async (trx) => {
      // Serializa la creación por cuenta: el límite de tokens activos no se supera con peticiones simultáneas.
      const u = await trx.selectFrom('users').select(['token_version']).where('id', '=', user.id).forUpdate().executeTakeFirstOrThrow();
      const activos = await trx.selectFrom('personal_access_tokens').select((eb) => eb.fn.countAll<string>().as('n'))
        .where('user_id', '=', user.id).where('revoked_at', 'is', null).where('expires_at', '>', new Date())
        .executeTakeFirstOrThrow();
      if (Number(activos.n) >= PAT_MAX_ACTIVE_PER_USER) {
        throw conflict('TOKEN_LIMIT_REACHED', `Ya tienes ${PAT_MAX_ACTIVE_PER_USER} tokens activos. Revoca alguno antes de crear otro.`);
      }
      const expires = new Date(Date.now() + days * 86_400_000);
      const row = await trx.insertInto('personal_access_tokens').values({
        id, user_id: user.id, name, token_prefix: pat.prefix, token_hash: pat.hash, scope: PAT_SCOPE,
        user_token_version: u.token_version, expires_at: expires,
      }).returning(['id', 'name', 'token_prefix', 'scope', 'expires_at', 'created_at', 'last_used_at', 'revoked_at']).executeTakeFirstOrThrow();
      // Sin el secreto ni su huella en la bitácora.
      await this.audit.record(trx, {
        actorUserId: user.id, action: 'access_token.create', entityType: 'personal_access_token', entityId: id,
        requestId: req.requestId, result: 'SUCCESS', after: { name, scope: PAT_SCOPE, token_prefix: pat.prefix, expires_at: expires.toISOString() },
      });
      return row;
    });
    return {
      ...view(created),
      token: pat.raw,
      token_notice: 'Copia este token ahora: no se volverá a mostrar. Trátalo como una contraseña.',
    };
  }

  @Post(':id/revoke')
  @HttpCode(200)
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    requireInteractive(user);
    return this.db.transaction().execute(async (trx) => {
      const t = await trx.selectFrom('personal_access_tokens')
        .select(['id', 'name', 'token_prefix', 'scope', 'expires_at', 'created_at', 'last_used_at', 'revoked_at'])
        .where('id', '=', id).where('user_id', '=', user.id).forUpdate().executeTakeFirst();
      // El de otra cuenta es indistinguible de uno inexistente.
      if (!t) throw notFound();
      if (t.revoked_at) return view(t); // idempotente: revocar dos veces no cambia nada ni se audita de nuevo
      const revokedAt = new Date();
      const row = await trx.updateTable('personal_access_tokens').set({ revoked_at: revokedAt, revoked_by: user.id })
        .where('id', '=', id).returning(['id', 'name', 'token_prefix', 'scope', 'expires_at', 'created_at', 'last_used_at', 'revoked_at'])
        .executeTakeFirstOrThrow();
      await this.audit.record(trx, {
        actorUserId: user.id, action: 'access_token.revoke', entityType: 'personal_access_token', entityId: id,
        requestId: req.requestId, result: 'SUCCESS', before: { status: view(t).status }, after: { status: 'REVOKED', token_prefix: t.token_prefix },
      });
      return view(row);
    });
  }
}
