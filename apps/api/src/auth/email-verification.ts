import { Body, Controller, Get, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { createHash, randomBytes } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../config';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AppError, conflict } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Public, type AuthUser, type AuthedRequest } from './auth';

// D-19 · VERIFICACIÓN DEL CORREO (decisión del propietario, 2026-12-16). Enlace de un solo uso, caducidad configurable, solo se guarda el SHA-256 del token.
// Tres cosas que NO implica: (1) no bloquea el acceso (las cuentas existentes siguen entrando); (2) el modo `local` entrega el enlace en pantalla a quien ya inició sesión, así que NO prueba
// que controle el buzón y queda marcado `LOCAL_LINK`; (3) enviar correos reales exige un transporte (SMTP/API) que aún no está conectado: con `MAIL_TRANSPORT=disabled` no se entrega nada.
const REENVIO_SEGUNDOS = 60;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

class ConfirmDto { @ApiProperty() @IsString() @Length(20, 200) token!: string; }

@ApiTags('auth')
@Controller('api/v1/auth/email-verification')
export class EmailVerificationController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(DB) private readonly db: Kysely<Database>,
    private readonly audit: AuditService,
  ) {}

  /** Estado de la verificación de la cuenta que consulta. */
  @ApiBearerAuth()
  @Get()
  async state(@CurrentUser() user: AuthUser) {
    const u = await this.db.selectFrom('users').select(['email', 'email_verified_at', 'email_verified_method']).where('id', '=', user.id).executeTakeFirstOrThrow();
    const pend = await this.db.selectFrom('email_verifications').select('expires_at').where('user_id', '=', user.id).where('consumed_at', 'is', null).where('expires_at', '>', new Date()).orderBy('requested_at', 'desc').executeTakeFirst();
    return {
      email: u.email, verified: u.email_verified_at != null, verified_at: u.email_verified_at, method: u.email_verified_method,
      proves_mailbox_control: u.email_verified_method === 'MAIL_LINK',
      transport: this.config.mail.transport, pending_expires_at: pend?.expires_at ?? null,
      limits: ['Verificar el correo no cambia tus permisos ni bloquea el acceso.', 'El modo local no prueba que controles el buzón: solo un enlace recibido por correo lo prueba.'],
    };
  }

  /** Crea un enlace nuevo (invalida el anterior sin usar). */
  @ApiBearerAuth()
  @Post('request')
  @HttpCode(200)
  async request(@CurrentUser() user: AuthUser, @Req() req: AuthedRequest) {
    if (this.config.mail.transport === 'disabled') throw new AppError(503, 'MAIL_TRANSPORT_DISABLED', 'El envío de correo no está configurado en este entorno: no se puede enviar el enlace de verificación.');
    const u = await this.db.selectFrom('users').select(['email_verified_at']).where('id', '=', user.id).executeTakeFirstOrThrow();
    if (u.email_verified_at) throw conflict('EMAIL_ALREADY_VERIFIED', 'Tu correo ya está verificado.');
    const last = await this.db.selectFrom('email_verifications').select('requested_at').where('user_id', '=', user.id).orderBy('requested_at', 'desc').executeTakeFirst();
    if (last && Date.now() - new Date(last.requested_at as unknown as string).getTime() < REENVIO_SEGUNDOS * 1000) {
      throw new AppError(429, 'VERIFICATION_RATE_LIMITED', `Espera ${REENVIO_SEGUNDOS} segundos antes de pedir otro enlace.`);
    }
    const token = randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + this.config.mail.verificationTtlHours * 3600_000);
    await this.db.transaction().execute(async (trx) => {
      await sql`UPDATE email_verifications SET consumed_at = now() WHERE user_id = ${user.id} AND consumed_at IS NULL`.execute(trx); // el enlace anterior deja de valer
      await trx.insertInto('email_verifications').values({ user_id: user.id, token_hash: sha256(token), delivery: 'LOCAL_DISPLAY', expires_at: expires }).execute();
      await this.audit.record(trx, { actorUserId: user.id, action: 'auth.email_verification_requested', entityType: 'user', entityId: user.id, requestId: req.requestId, result: 'SUCCESS', after: { delivery: 'LOCAL_DISPLAY' } });
    });
    return {
      delivery: 'LOCAL_DISPLAY', expires_at: expires.toISOString(), proves_mailbox_control: false,
      verification_link: `${this.config.webOrigin}/verificar-correo#token=${token}`,
      note: 'Modo local: el enlace se muestra aquí y NO se envió por correo, así que verificarlo no prueba que controles el buzón. Se muestra una sola vez.',
    };
  }

  /** Consume el enlace. Pública: quien posee el token verifica la cuenta a la que pertenece. Un enlace inválido, vencido o ya usado responde igual. */
  @Public()
  @Post('confirm')
  @HttpCode(200)
  async confirm(@Body() body: ConfirmDto, @Req() req: AuthedRequest) {
    const invalido = () => new AppError(404, 'VERIFICATION_LINK_INVALID', 'El enlace de verificación no es válido, venció o ya se usó. Pide uno nuevo desde tu cuenta.');
    const hash = sha256(body.token);
    const out = await this.db.transaction().execute(async (trx) => {
      const v = await sql<{ id: string; user_id: string; delivery: 'LOCAL_DISPLAY' | 'MAIL' }>`
        SELECT id, user_id, delivery FROM email_verifications WHERE token_hash = ${hash} AND consumed_at IS NULL AND expires_at > now() FOR UPDATE`.execute(trx);
      const row = v.rows[0];
      if (!row) return null;
      await trx.updateTable('email_verifications').set({ consumed_at: new Date() }).where('id', '=', row.id).execute();
      const method = row.delivery === 'MAIL' ? 'MAIL_LINK' : 'LOCAL_LINK';
      await sql`UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()), email_verified_method = COALESCE(email_verified_method, ${method}), updated_at = now() WHERE id = ${row.user_id}`.execute(trx);
      await this.audit.record(trx, { actorUserId: row.user_id, action: 'auth.email_verified', entityType: 'user', entityId: row.user_id, requestId: req.requestId, result: 'SUCCESS', after: { method } });
      return { method };
    });
    if (!out) throw invalido();
    return { verified: true, method: out.method, proves_mailbox_control: out.method === 'MAIL_LINK' };
  }
}
