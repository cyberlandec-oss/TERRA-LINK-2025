import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import type Redis from 'ioredis';
import type { Kysely, Transaction } from 'kysely';
import { AuditService } from '../audit/audit.service';
import { conflict, notFound } from '../common/errors';
import { APP_CONFIG, type AppConfig } from '../config';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { CurrentUser, Public, type AuthedRequest, type AuthUser } from './auth';
import { REDIS } from './login-rate-limit';
import {
  newClientId, newSecret, normalizarRecurso, OAUTH_ACCESS_PREFIX, OAUTH_REFRESH_PREFIX, OAUTH_SCOPE, OAUTH_SCOPE_DESCRIPTION,
  sha256B64url, sha256Hex,
} from './oauth-core';
import { requireInteractive } from './personal-access-tokens';

// A-11 fase 2 / D-56 (2026-12-19) — servidor de autorización OAuth 2.1 de Terra Link para el conector MCP remoto.
//
// Perfil MÍNIMO de la especificación de autorización de MCP:
//   · Metadatos del servidor de autorización (RFC 8414) en /.well-known/oauth-authorization-server.
//   · Registro dinámico de clientes (RFC 7591) solo para clientes PÚBLICOS y solo con destinos de retorno cuyo origen
//     esté en OAUTH_ALLOWED_REDIRECT_ORIGINS (por omisión claude.ai, claude.com y chatgpt.com); limitado por IP.
//   · Código de autorización con PKCE S256 obligatorio, de un solo uso y vida corta; indicador de recurso (RFC 8707)
//     fijo: la audiencia es siempre el MCP_RESOURCE_URL configurado; `iss` en la respuesta (RFC 9207).
//   · El consentimiento lo da la PERSONA en la web de Terra Link con su sesión (/autorizar), nunca la aplicación.
//   · Renovación rotatoria con detección de reutilización; revocación (RFC 7009).
// Nada de esto amplía lo que la cuenta puede ver: la credencial emitida tiene el alcance cerrado de solo lectura.
// Con OAUTH_ENABLED=false todas estas rutas responden 404.

type OAuthErrorCode =
  | 'invalid_request' | 'invalid_client' | 'invalid_grant' | 'unauthorized_client' | 'unsupported_grant_type'
  | 'invalid_scope' | 'invalid_target' | 'invalid_redirect_uri' | 'invalid_client_metadata' | 'access_denied'
  | 'unsupported_response_type' | 'temporarily_unavailable';

/** Error con el formato de OAuth (`{ error, error_description }`), que es el que esperan los clientes. */
class OAuthError extends Error {
  constructor(readonly status: number, readonly error: OAuthErrorCode, readonly description: string) { super(description); }
}

const noStore = (res: Response) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache'); };
function enviarError(res: Response, e: unknown) {
  noStore(res);
  if (e instanceof OAuthError) {
    res.status(e.status).json({ error: e.error, error_description: e.description });
    return;
  }
  throw e;
}

const texto = (v: unknown, max: number): string | undefined => {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'string' || v.length > max) throw new OAuthError(400, 'invalid_request', 'Parámetro inválido.');
  return v;
};
/** Un parámetro repetido (`?resource=a&resource=b`) es ambiguo: se rechaza. */
const unico = (q: Record<string, unknown>, k: string, max = 2000) => {
  if (Array.isArray(q[k])) throw new OAuthError(400, 'invalid_request', `Parámetro repetido: ${k}.`);
  return texto(q[k], max);
};

class OAuthDecisionDto {
  @ApiProperty({ description: 'true = autorizar; false = rechazar.' })
  @IsBoolean() approve!: boolean;
}

@ApiTags('oauth')
@Controller()
export class OAuthServerController {
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
  ) {}

  private get cfg() {
    if (!this.config.oauth.enabled) throw notFound();
    return this.config.oauth;
  }

  @Public()
  @Get('.well-known/oauth-authorization-server')
  metadata(@Res() res: Response) {
    const c = this.cfg;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      issuer: c.issuer,
      authorization_endpoint: `${c.issuer}/oauth/authorize`,
      token_endpoint: `${c.issuer}/oauth/token`,
      registration_endpoint: `${c.issuer}/oauth/register`,
      revocation_endpoint: `${c.issuer}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [OAUTH_SCOPE],
      authorization_response_iss_parameter_supported: true,
      service_documentation: `${c.consentUrl.replace(/\/autorizar$/, '')}/cuenta`,
    });
  }

  @Public()
  @Post('oauth/register')
  async register(@Body() body: unknown, @Req() req: AuthedRequest, @Res() res: Response) {
    const c = this.cfg;
    try {
      // Límite por origen (IP): el registro es abierto por diseño del protocolo, pero no ilimitado.
      const clave = `${this.config.redisKeyPrefix}oauth-reg:${sha256Hex(req.ip ?? 'desconocido')}`;
      const n = await this.redis.multi().incr(clave).expire(clave, 3600, 'NX').exec();
      if (Number(n?.[0]?.[1] ?? 0) > c.registrationsPerHourPerIp) {
        noStore(res);
        res.status(429).json({ error: 'temporarily_unavailable', error_description: 'Demasiados registros desde este origen. Intenta más tarde.' });
        return;
      }
      const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
      const uris = b.redirect_uris;
      if (!Array.isArray(uris) || uris.length < 1 || uris.length > 5 || uris.some((u) => typeof u !== 'string' || u.length > 2000)) {
        throw new OAuthError(400, 'invalid_redirect_uri', 'Indica entre 1 y 5 destinos de retorno.');
      }
      for (const u of uris as string[]) {
        let p: URL;
        try { p = new URL(u); } catch { throw new OAuthError(400, 'invalid_redirect_uri', 'Destino de retorno inválido.'); }
        if (p.hash || p.username || p.password || !c.allowedRedirectOrigins.includes(p.origin)) {
          throw new OAuthError(400, 'invalid_redirect_uri', 'Este destino de retorno no está permitido en este Terra Link.');
        }
      }
      const permitidos = (v: unknown, ok: string[], def: string[]) => {
        if (v === undefined) return def;
        if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !ok.includes(x))) {
          throw new OAuthError(400, 'invalid_client_metadata', 'Solo se admiten el flujo con código y la renovación.');
        }
        return v as string[];
      };
      const grantTypes = permitidos(b.grant_types, ['authorization_code', 'refresh_token'], ['authorization_code', 'refresh_token']);
      const responseTypes = permitidos(b.response_types, ['code'], ['code']);
      const nombre = typeof b.client_name === 'string' && b.client_name.trim() ? b.client_name.trim().slice(0, 120) : 'Aplicación sin nombre';
      const clientId = newClientId();
      const row = await this.db.insertInto('oauth_clients').values({ id: randomUUID(), client_id: clientId, client_name: nombre, redirect_uris: uris as string[] })
        .returning(['created_at']).executeTakeFirstOrThrow();
      noStore(res);
      // Cliente PÚBLICO siempre (sin secreto): aunque pida otro método de autenticación, se registra `none` + PKCE.
      res.status(201).json({
        client_id: clientId, client_id_issued_at: Math.floor(new Date(row.created_at).getTime() / 1000), client_name: nombre,
        redirect_uris: uris, grant_types: grantTypes, response_types: responseTypes, token_endpoint_auth_method: 'none',
      });
    } catch (e) { enviarError(res, e); }
  }

  @Public()
  @Get('oauth/authorize')
  async authorize(@Query() q: Record<string, unknown>, @Res() res: Response) {
    const c = this.cfg;
    let redirectUri: string;
    let state: string | undefined;
    let clientPk: string;
    // 1) Cliente y destino de retorno: si fallan NO se redirige (evita un redirector abierto).
    try {
      const clientId = unico(q, 'client_id', 64);
      const client = clientId ? await this.db.selectFrom('oauth_clients').select(['id', 'redirect_uris']).where('client_id', '=', clientId).executeTakeFirst() : undefined;
      if (!client) throw new OAuthError(400, 'invalid_client', 'Aplicación no registrada.');
      const pedido = unico(q, 'redirect_uri');
      const destino = pedido ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : undefined);
      if (!destino || !client.redirect_uris.includes(destino)) throw new OAuthError(400, 'invalid_request', 'Destino de retorno no registrado para esta aplicación.');
      redirectUri = destino;
      clientPk = client.id;
      state = unico(q, 'state', 500);
    } catch (e) { enviarError(res, e); return; }
    // 2) Lo demás se informa a la aplicación por su destino de retorno, como manda OAuth.
    const volver = (params: Record<string, string>) => {
      const u = new URL(redirectUri);
      for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
      if (state) u.searchParams.set('state', state);
      u.searchParams.set('iss', c.issuer);
      res.redirect(302, u.toString());
    };
    try {
      if (unico(q, 'response_type', 20) !== 'code') throw new OAuthError(400, 'unsupported_response_type', 'Solo se admite response_type=code.');
      const challenge = unico(q, 'code_challenge', 128);
      if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || unico(q, 'code_challenge_method', 10) !== 'S256') {
        throw new OAuthError(400, 'invalid_request', 'PKCE con S256 es obligatorio.');
      }
      const resource = unico(q, 'resource');
      if (resource !== undefined && normalizarRecurso(resource) !== normalizarRecurso(c.mcpResourceUrl)) {
        throw new OAuthError(400, 'invalid_target', 'Este servidor solo emite acceso para el conector MCP de Terra Link.');
      }
      // El único alcance existente es `mcp:read`; se ignoran los desconocidos (RFC 6749 §3.3) y se informa el concedido.
      unico(q, 'scope', 500);
      const id = randomUUID();
      await this.db.insertInto('oauth_authorization_requests').values({
        id, client_id: clientPk, redirect_uri: redirectUri, state: state ?? null, code_challenge: challenge, scope: OAUTH_SCOPE,
        resource: c.mcpResourceUrl, expires_at: new Date(Date.now() + c.requestTtlSeconds * 1000),
      }).execute();
      noStore(res);
      res.redirect(302, `${c.consentUrl}?solicitud=${id}`);
    } catch (e) {
      if (e instanceof OAuthError) { volver({ error: e.error, error_description: e.description }); return; }
      throw e;
    }
  }

  @Public()
  @Post('oauth/token')
  @HttpCode(200)
  async token(@Body() body: unknown, @Res() res: Response) {
    const c = this.cfg;
    try {
      const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
      const grantType = unico(b, 'grant_type', 40);
      const clientId = unico(b, 'client_id', 64);
      if (!clientId) throw new OAuthError(401, 'invalid_client', 'Falta client_id.');
      const client = await this.db.selectFrom('oauth_clients').select(['id']).where('client_id', '=', clientId).executeTakeFirst();
      if (!client) throw new OAuthError(401, 'invalid_client', 'Aplicación no registrada.');
      const resource = unico(b, 'resource');
      if (resource !== undefined && normalizarRecurso(resource) !== normalizarRecurso(c.mcpResourceUrl)) {
        throw new OAuthError(400, 'invalid_target', 'Recurso no admitido.');
      }
      let out: Record<string, unknown>;
      if (grantType === 'authorization_code') out = await this.canjearCodigo(b, client.id);
      else if (grantType === 'refresh_token') out = await this.renovar(b, client.id);
      else throw new OAuthError(400, 'unsupported_grant_type', 'Solo authorization_code y refresh_token.');
      noStore(res);
      res.status(200).json(out);
    } catch (e) { enviarError(res, e); }
  }

  private async emitir(trx: Transaction<Database>, grantId: string) {
    const c = this.config.oauth;
    const acceso = newSecret(OAUTH_ACCESS_PREFIX);
    const renov = newSecret(OAUTH_REFRESH_PREFIX);
    const now = Date.now();
    await trx.insertInto('oauth_grant_credentials').values([
      { id: randomUUID(), grant_id: grantId, kind: 'ACCESS', secret_hash: acceso.hash, expires_at: new Date(now + c.accessTtlSeconds * 1000) },
      { id: randomUUID(), grant_id: grantId, kind: 'REFRESH', secret_hash: renov.hash, expires_at: new Date(now + c.refreshTtlDays * 86_400_000) },
    ]).execute();
    return { access_token: acceso.raw, token_type: 'Bearer', expires_in: c.accessTtlSeconds, refresh_token: renov.raw, scope: OAUTH_SCOPE };
  }

  /** Revoca la autorización entera y todas sus credenciales (reutilización detectada, revocación por la persona o la app). */
  private async revocarGrant(trx: Kysely<Database> | Transaction<Database>, grantId: string, reason: 'USER' | 'CLIENT' | 'REUSE_DETECTED', by: string | null = null) {
    const now = new Date();
    const r = await trx.updateTable('oauth_grants').set({ revoked_at: now, revoked_reason: reason, revoked_by: by })
      .where('id', '=', grantId).where('revoked_at', 'is', null).executeTakeFirst();
    await trx.updateTable('oauth_grant_credentials').set({ revoked_at: now }).where('grant_id', '=', grantId).where('revoked_at', 'is', null).execute();
    return Number(r.numUpdatedRows) > 0;
  }

  private async canjearCodigo(b: Record<string, unknown>, clientPk: string) {
    const code = unico(b, 'code', 100);
    const verifier = unico(b, 'code_verifier', 128);
    const redirectUri = unico(b, 'redirect_uri');
    if (!code || !verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw new OAuthError(400, 'invalid_request', 'Faltan code o code_verifier válidos.');
    const reuso = await this.db.transaction().execute(async (trx) => {
      const r = await trx.selectFrom('oauth_authorization_requests').selectAll().where('code_hash', '=', sha256Hex(code)).forUpdate().executeTakeFirst();
      if (!r || r.client_id !== clientPk) throw new OAuthError(400, 'invalid_grant', 'Código inválido.');
      // Un código ya canjeado que vuelve a presentarse indica robo: se revoca lo que se emitió con él.
      if (r.code_used_at) {
        if (r.grant_id) await this.revocarGrant(trx, r.grant_id, 'REUSE_DETECTED');
        return { reuso: true as const, grantId: r.grant_id, userId: r.decided_by };
      }
      if (!r.code_expires_at || new Date(r.code_expires_at).getTime() <= Date.now()) throw new OAuthError(400, 'invalid_grant', 'El código venció.');
      if (redirectUri !== undefined ? redirectUri !== r.redirect_uri : false) throw new OAuthError(400, 'invalid_grant', 'Destino de retorno distinto.');
      if (sha256B64url(verifier) !== r.code_challenge) throw new OAuthError(400, 'invalid_grant', 'Verificador PKCE incorrecto.');
      const u = await trx.selectFrom('users').select(['status', 'token_version']).where('id', '=', r.decided_by!).executeTakeFirstOrThrow();
      if (u.status !== 'ACTIVE') throw new OAuthError(400, 'invalid_grant', 'La cuenta no está activa.');
      const grantId = randomUUID();
      await trx.insertInto('oauth_grants').values({
        id: grantId, client_id: clientPk, user_id: r.decided_by!, scope: r.scope, resource: r.resource, user_token_version: u.token_version,
      }).execute();
      await trx.updateTable('oauth_authorization_requests').set({ code_used_at: new Date(), grant_id: grantId }).where('id', '=', r.id).execute();
      await this.audit.record(trx, {
        actorUserId: r.decided_by, action: 'connected_app.authorize', entityType: 'oauth_grant', entityId: grantId, result: 'SUCCESS',
        after: { scope: r.scope, resource: r.resource, redirect_origin: new URL(r.redirect_uri).origin },
      });
      return { reuso: false as const, tokens: await this.emitir(trx, grantId) };
    });
    if (reuso.reuso) {
      if (reuso.grantId) {
        await this.audit.record(this.db, {
          actorUserId: null, action: 'connected_app.revoke', entityType: 'oauth_grant', entityId: reuso.grantId, result: 'SUCCESS',
          after: { reason: 'REUSE_DETECTED', detail: 'código de autorización presentado dos veces' },
        });
      }
      throw new OAuthError(400, 'invalid_grant', 'Código ya utilizado.');
    }
    return reuso.tokens;
  }

  private async renovar(b: Record<string, unknown>, clientPk: string) {
    const raw = unico(b, 'refresh_token', 100);
    if (!raw || !/^tlr_[A-Za-z0-9_-]{43}$/.test(raw)) throw new OAuthError(400, 'invalid_grant', 'Credencial de renovación inválida.');
    const r = await this.db.transaction().execute(async (trx) => {
      const cred = await trx.selectFrom('oauth_grant_credentials as c').innerJoin('oauth_grants as g', 'g.id', 'c.grant_id')
        .innerJoin('users as u', 'u.id', 'g.user_id')
        .select(['c.id', 'c.kind', 'c.expires_at', 'c.rotated_at', 'c.revoked_at', 'g.id as grant_id', 'g.client_id', 'g.revoked_at as grant_revoked_at',
          'g.user_token_version', 'g.resource', 'u.status', 'u.token_version'])
        .where('c.secret_hash', '=', sha256Hex(raw)).forUpdate().executeTakeFirst();
      if (!cred || cred.kind !== 'REFRESH' || cred.client_id !== clientPk) throw new OAuthError(400, 'invalid_grant', 'Credencial de renovación inválida.');
      // Renovación ya rotada que vuelve a usarse: alguien más la tiene. Se corta toda la autorización.
      if (cred.rotated_at) {
        const revocada = await this.revocarGrant(trx, cred.grant_id, 'REUSE_DETECTED');
        return { reuso: true as const, grantId: cred.grant_id, revocada };
      }
      if (cred.revoked_at || cred.grant_revoked_at || new Date(cred.expires_at).getTime() <= Date.now() ||
        cred.status !== 'ACTIVE' || cred.token_version !== cred.user_token_version ||
        normalizarRecurso(cred.resource) !== normalizarRecurso(this.config.oauth.mcpResourceUrl)) {
        throw new OAuthError(400, 'invalid_grant', 'La autorización ya no es válida. Conecta la aplicación de nuevo.');
      }
      await trx.updateTable('oauth_grant_credentials').set({ rotated_at: new Date() }).where('id', '=', cred.id).execute();
      return { reuso: false as const, tokens: await this.emitir(trx, cred.grant_id) };
    });
    if (r.reuso) {
      if (r.revocada) {
        await this.audit.record(this.db, {
          actorUserId: null, action: 'connected_app.revoke', entityType: 'oauth_grant', entityId: r.grantId, result: 'SUCCESS',
          after: { reason: 'REUSE_DETECTED', detail: 'credencial de renovación reutilizada' },
        });
      }
      throw new OAuthError(400, 'invalid_grant', 'Credencial de renovación ya utilizada; la autorización fue revocada.');
    }
    return r.tokens;
  }

  /** RFC 7009: responde 200 exista o no la credencial (no revela nada). Revocar la renovación corta toda la autorización. */
  @Public()
  @Post('oauth/revoke')
  @HttpCode(200)
  async revoke(@Body() body: unknown, @Res() res: Response) {
    void this.cfg;
    try {
      const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
      const raw = unico(b, 'token', 100);
      const clientId = unico(b, 'client_id', 64);
      if (raw) {
        const cred = await this.db.selectFrom('oauth_grant_credentials as c').innerJoin('oauth_grants as g', 'g.id', 'c.grant_id')
          .innerJoin('oauth_clients as k', 'k.id', 'g.client_id')
          .select(['c.id', 'c.kind', 'g.id as grant_id', 'g.user_id', 'k.client_id'])
          .where('c.secret_hash', '=', sha256Hex(raw)).executeTakeFirst();
        if (cred && (!clientId || clientId === cred.client_id)) {
          if (cred.kind === 'REFRESH') {
            if (await this.revocarGrant(this.db, cred.grant_id, 'CLIENT')) {
              await this.audit.record(this.db, {
                actorUserId: null, action: 'connected_app.revoke', entityType: 'oauth_grant', entityId: cred.grant_id, result: 'SUCCESS',
                after: { reason: 'CLIENT' },
              });
            }
          } else {
            await this.db.updateTable('oauth_grant_credentials').set({ revoked_at: new Date() }).where('id', '=', cred.id).where('revoked_at', 'is', null).execute();
          }
        }
      }
      noStore(res);
      res.status(200).json({});
    } catch (e) { enviarError(res, e); }
  }
}

/** Página de consentimiento: la persona, con su sesión de Terra Link, ve qué aplicación pide acceso y decide. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('api/v1/oauth/requests')
export class OAuthConsentController {
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly audit: AuditService,
  ) {}

  private async cargar(db: Kysely<Database> | Transaction<Database>, id: string, bloquear = false) {
    if (!this.config.oauth.enabled) throw notFound();
    let q = db.selectFrom('oauth_authorization_requests as r').innerJoin('oauth_clients as c', 'c.id', 'r.client_id')
      .select(['r.id', 'r.redirect_uri', 'r.state', 'r.scope', 'r.resource', 'r.expires_at', 'r.decision', 'c.client_name'])
      .where('r.id', '=', id);
    if (bloquear) q = q.forUpdate();
    const r = await q.executeTakeFirst();
    if (!r) throw notFound('La solicitud de conexión no existe. Vuelve a iniciarla desde la aplicación.');
    if (r.decision) throw conflict('OAUTH_REQUEST_DECIDED', 'Esta solicitud de conexión ya fue respondida. Vuelve a iniciarla desde la aplicación.');
    if (new Date(r.expires_at).getTime() <= Date.now()) throw conflict('OAUTH_REQUEST_EXPIRED', 'La solicitud de conexión venció. Vuelve a iniciarla desde la aplicación.');
    return r;
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    requireInteractive(user);
    const r = await this.cargar(this.db, id);
    return {
      id: r.id, client_name: r.client_name, redirect_origin: new URL(r.redirect_uri).origin, scope: r.scope,
      scope_description: OAUTH_SCOPE_DESCRIPTION, resource: r.resource, expires_at: r.expires_at, account_email: user.email,
      notice: 'El nombre lo declara la propia aplicación; confía en el destino (dominio) al que volverás.',
    };
  }

  @Post(':id/decision')
  @HttpCode(200)
  async decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OAuthDecisionDto, @Req() req: AuthedRequest) {
    requireInteractive(user);
    const c = this.config.oauth;
    return this.db.transaction().execute(async (trx) => {
      const r = await this.cargar(trx, id, true);
      const u = new URL(r.redirect_uri);
      const now = new Date();
      if (dto.approve) {
        const code = newSecret('');
        await trx.updateTable('oauth_authorization_requests').set({
          decision: 'APPROVED', decided_at: now, decided_by: user.id, code_hash: code.hash,
          code_expires_at: new Date(now.getTime() + c.codeTtlSeconds * 1000),
        }).where('id', '=', id).execute();
        u.searchParams.set('code', code.raw);
      } else {
        await trx.updateTable('oauth_authorization_requests').set({ decision: 'DENIED', decided_at: now, decided_by: user.id }).where('id', '=', id).execute();
        await this.audit.record(trx, {
          actorUserId: user.id, action: 'connected_app.deny', entityType: 'oauth_authorization_request', entityId: id, requestId: req.requestId,
          result: 'SUCCESS', after: { client_name: r.client_name, redirect_origin: u.origin },
        });
        u.searchParams.set('error', 'access_denied');
      }
      if (r.state) u.searchParams.set('state', r.state);
      u.searchParams.set('iss', c.issuer);
      return { redirect_to: u.toString() };
    });
  }
}

/** «Aplicaciones conectadas» en Mi cuenta: ver y revocar lo autorizado. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('api/v1/me/connected-apps')
export class ConnectedAppsController {
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly audit: AuditService,
  ) {}

  private consulta(db: Kysely<Database> | Transaction<Database> = this.db) {
    return db.selectFrom('oauth_grants as g').innerJoin('oauth_clients as c', 'c.id', 'g.client_id')
      .select(['g.id', 'c.client_name', 'c.redirect_uris', 'g.scope', 'g.created_at', 'g.last_used_at', 'g.revoked_at', 'g.revoked_reason']);
  }

  private view(g: { id: string; client_name: string; redirect_uris: string[]; scope: string; created_at: Date | string; last_used_at: Date | string | null; revoked_at: Date | string | null; revoked_reason: string | null }) {
    return {
      id: g.id, client_name: g.client_name, redirect_origin: new URL(g.redirect_uris[0]).origin, scope: g.scope,
      status: g.revoked_at ? 'REVOKED' : 'ACTIVE', created_at: g.created_at, last_used_at: g.last_used_at,
      revoked_at: g.revoked_at, revoked_reason: g.revoked_reason,
    };
  }

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    requireInteractive(user);
    const rows = await this.consulta().where('g.user_id', '=', user.id).orderBy('g.created_at', 'desc').limit(100).execute();
    return { enabled: this.config.oauth.enabled, scope_description: OAUTH_SCOPE_DESCRIPTION, items: rows.map((r) => this.view(r)) };
  }

  @Post(':id/revoke')
  @HttpCode(200)
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    requireInteractive(user);
    return this.db.transaction().execute(async (trx) => {
      const g = await trx.selectFrom('oauth_grants').select(['id', 'revoked_at']).where('id', '=', id).where('user_id', '=', user.id).forUpdate().executeTakeFirst();
      if (!g) throw notFound();
      if (!g.revoked_at) {
        const now = new Date();
        await trx.updateTable('oauth_grants').set({ revoked_at: now, revoked_reason: 'USER', revoked_by: user.id }).where('id', '=', id).execute();
        await trx.updateTable('oauth_grant_credentials').set({ revoked_at: now }).where('grant_id', '=', id).where('revoked_at', 'is', null).execute();
        await this.audit.record(trx, {
          actorUserId: user.id, action: 'connected_app.revoke', entityType: 'oauth_grant', entityId: id, requestId: req.requestId,
          result: 'SUCCESS', after: { reason: 'USER' },
        });
      }
      const row = await this.consulta(trx).where('g.id', '=', id).executeTakeFirstOrThrow();
      return this.view(row);
    });
  }
}
