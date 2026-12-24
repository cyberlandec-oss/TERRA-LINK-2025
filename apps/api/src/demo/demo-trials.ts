import { Body, CanActivate, Controller, ExecutionContext, Get, HttpCode, Inject, Injectable, UseGuards, Logger, OnApplicationShutdown, OnApplicationBootstrap, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import type { AddressInfo } from 'net';
import { sql, type Kysely, type Transaction } from 'kysely';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Public, issueAccessToken, type AuthUser, type AuthedRequest } from '../auth/auth';
import { AuthorizationService } from '../authz/authorization.service';
import { AppError, conflict, notFound } from '../common/errors';
import { APP_CONFIG, type AppConfig } from '../config';
import { DB } from '../db/database';
import type { Database, DemoProfile } from '../db/schema';
import { hashInvitationToken, newInvitationToken } from '../members/members';
import { loadSampleData, type HttpCall } from './demo-sample-data';

// D-57 / ADR-0010 — Demo de autoservicio de 3 a 5 días.
//
// QUIÉN PUEDE CREAR UNA DEMO
//  · El CRM, por `POST /api/v1/provisioning/demo-trials`, con firma HMAC-SHA256 de `timestamp.cuerpo` y el secreto
//    compartido (`DEMO_PROVISIONING_SECRET`). No usa contraseña ni token de una persona: actúa la cuenta de sistema
//    «Servicio de demos (CRM)», sin rol de plataforma y sin contraseña (no puede iniciar sesión).
//  · El SUPER_ADMIN, con `demo_trial:manage`, desde Plataforma → Demos (mismo servicio, origen MANUAL).
//  Con `DEMO_PROVISIONING_ENABLED` distinto de `true` todas las rutas responden 404 y la tarea programada no corre.
//
// QUÉ HACE Y QUÉ NO
//  · Crea una organización NUEVA marcada `is_demo` con vencimiento, e invita al prospecto como ORG_ADMIN (el único rol
//    que la plataforma invita; él no puede cambiarse sus propios roles). El perfil se expresa con el tipo de
//    organización, los datos de ejemplo y el recorrido guiado.
//  · Comprador: además un proveedor sintético (también `is_demo`) que le CONCEDE un lote con la concesión externa real
//    (`access-grants`), con vencimiento igual al de la demo, en cuanto la cuenta del prospecto existe.
//  · Terra Link no envía correos (ADR-0005): el enlace de invitación sale UNA vez en la respuesta y lo envía el CRM.
//  · Solo toca organizaciones `is_demo`: suspender, reactivar o extender una organización real es imposible por aquí.
//  · Al vencer, suspende. Al terminar la retención, CIERRA: la organización sigue suspendida, la cuenta del prospecto se
//    desactiva si no pertenece a ninguna organización real y sus datos de contacto se borran del registro de la demo.
//    La eliminación física de la organización NO se hace: el modelo conserva eventos, ledgers y evidencias (pendiente
//    de decisión explícita).
//  · Los eventos hacia el CRM son agregados (inicio, días activos, hitos, vencimiento): nunca datos de la operación
//    del prospecto ni datos personales.

export const DEMO_SERVICE_EMAIL = 'servicio.demos@sistema.terralink.invalid';
export const DEMO_DATA_EMAIL = 'datos.demo@sistema.terralink.invalid';
const ORG_TYPE: Record<DemoProfile, string> = { EXPORTER: 'EXPORTER', COOP: 'COOPERATIVE', BUYER: 'IMPORTER' };
const PROFILE_LABEL: Record<DemoProfile, string> = { EXPORTER: 'Exportador / procesador', COOP: 'Acopiador / cooperativa', BUYER: 'Comprador / importador' };
const DAY = 86_400_000;

// Hitos que cuentan como uso significativo (acción de la auditoría → hito agregado).
const MILESTONE_BY_ACTION: Record<string, string> = {
  'plot.create': 'PLOT', 'plot.geometry_version': 'PLOT', 'plot.geometry_import_confirm': 'PLOT', 'plot_import.confirmed': 'PLOT',
  'document.upload': 'DOCUMENT', 'lot.create': 'LOT', 'dd.create_case': 'DD_CASE', 'import.commit': 'IMPORT',
  'access_token.create': 'AI_CONNECTED',
};

// ------------------------------------------------------------------ firma
/** Firma esperada: hex(HMAC-SHA256(secret, `${timestamp}.${body}`)). */
export function signDemoRequest(secret: string, timestamp: string, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`, 'utf8').digest('hex');
}

/** Comprueba la firma en tiempo constante y la ventana temporal. Devuelve un motivo o null si es válida. */
export function verifyDemoSignature(secret: string, timestamp: string | undefined, signature: string | undefined, rawBody: string, windowSeconds: number, now = Date.now()): string | null {
  if (!timestamp || !signature) return 'MISSING';
  if (!/^\d{10}$/.test(timestamp)) return 'BAD_TIMESTAMP';
  if (Math.abs(now / 1000 - Number(timestamp)) > windowSeconds) return 'EXPIRED';
  const expected = Buffer.from(signDemoRequest(secret, timestamp, rawBody), 'hex');
  const given = /^[0-9a-f]{64}$/.test(signature) ? Buffer.from(signature, 'hex') : Buffer.alloc(0);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'MISMATCH';
  return null;
}

// ------------------------------------------------------------------ DTO
class DemoContactDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @Length(1, 80) first_name!: string;
  @ApiProperty() @IsString() @Length(1, 80) last_name!: string;
}

export class ProvisionDemoDto {
  @ApiProperty({ description: 'Referencia del CRM; clave de idempotencia.', example: 'trl_8f2c1a' }) @Matches(/^[A-Za-z0-9_-]{6,80}$/) trial_ref!: string;
  @ApiProperty() @IsString() @Length(1, 160) company!: string;
  @ApiProperty({ type: DemoContactDto }) @IsObject() @ValidateNested() @Type(() => DemoContactDto) contact!: DemoContactDto;
  @ApiProperty({ enum: ['EXPORTER', 'COOP', 'BUYER'] }) @IsIn(['EXPORTER', 'COOP', 'BUYER']) profile!: DemoProfile;
  @ApiProperty({ enum: [3, 5] }) @IsInt() @IsIn([3, 5]) duration_days!: number;
  @ApiPropertyOptional({ description: 'Bloques más débiles del diagnóstico (B–E): orientan el recorrido guiado.' })
  @IsOptional() @IsArray() @ArrayMaxSize(4) @IsIn(['B', 'C', 'D', 'E'], { each: true }) focus_blocks?: string[];
  @ApiPropertyOptional({ example: 'EC' }) @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
}

class DemoExtendDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) days!: number;
}

class DemoReasonDto {
  @ApiProperty() @IsString() @Length(3, 300) reason!: string;
}

type TrialRow = Awaited<ReturnType<DemoTrialsService['row']>>;

@Injectable()
export class DemoTrialsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('DemoTrials');
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly audit: AuditService,
    private readonly authz: AuthorizationService,
    private readonly adapterHost: HttpAdapterHost,
  ) {}

  get enabled(): boolean {
    return this.config.demo.enabled;
  }

  requireEnabled(): void {
    if (!this.enabled) throw notFound();
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.tick().catch((e) => this.log.error(`tarea de demos: ${e instanceof Error ? e.message : e}`)), this.config.demo.jobIntervalMs);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // ---------------------------------------------------------------- cuentas de sistema
  /** Cuenta de sistema sin contraseña ni rol de plataforma (no puede iniciar sesión). Idempotente. */
  private async systemUser(db: Kysely<Database> | Transaction<Database>, email: string, first: string, last: string): Promise<{ id: string; token_version: number }> {
    const found = await db.selectFrom('users').select(['id', 'token_version']).where('email', '=', email).executeTakeFirst();
    if (found) return found;
    await db.insertInto('users').values({ email, first_name: first, last_name: last, password_hash: null, status: 'ACTIVE', platform_role: null, created_at: new Date(), updated_at: new Date() } as never)
      .onConflict((oc) => oc.column('email').doNothing()).execute();
    return db.selectFrom('users').select(['id', 'token_version']).where('email', '=', email).executeTakeFirstOrThrow();
  }

  serviceUser(db: Kysely<Database> | Transaction<Database> = this.db) {
    return this.systemUser(db, DEMO_SERVICE_EMAIL, 'Servicio de demos', '(CRM)');
  }

  private dataUser(db: Kysely<Database> | Transaction<Database> = this.db) {
    return this.systemUser(db, DEMO_DATA_EMAIL, 'Datos de ejemplo', '(DEMO)');
  }

  // ---------------------------------------------------------------- lectura
  async row(id: string) {
    return this.db.selectFrom('demo_trials as t').innerJoin('organizations as o', 'o.id', 't.organization_id')
      .selectAll('t').select(['o.name as organization_name', 'o.status as organization_status'])
      .where('t.id', '=', id).executeTakeFirst();
  }

  private view(t: NonNullable<TrialRow>, extra: Record<string, unknown> = {}) {
    return {
      id: t.id, trial_ref: t.trial_ref, source: t.source, profile: t.profile, profile_label: PROFILE_LABEL[t.profile],
      organization_id: t.organization_id, organization_name: t.organization_name, organization_status: t.organization_status,
      supplier_organization_id: t.supplier_organization_id, company: t.company,
      contact_email: t.contact_email, contact_name: t.contact_first_name ? `${t.contact_first_name} ${t.contact_last_name ?? ''}`.trim() : null,
      status: t.status, sample_data_status: t.sample_data_status, sample_data_error: t.sample_data_error, grant_status: t.grant_status,
      duration_days: t.duration_days, expires_at: t.expires_at, extensions: t.extensions, focus_blocks: t.focus_blocks,
      first_login_at: t.first_login_at, active_days: t.active_days, milestones: t.milestones,
      created_at: t.created_at, expired_at: t.expired_at, purged_at: t.purged_at,
      ...extra,
    };
  }

  async list(user: AuthUser) {
    this.authz.requirePlatform(user, 'demo_trial:manage');
    const rows = await this.db.selectFrom('demo_trials as t').innerJoin('organizations as o', 'o.id', 't.organization_id')
      .selectAll('t').select(['o.name as organization_name', 'o.status as organization_status'])
      .orderBy('t.created_at', 'desc').limit(300).execute();
    return { enabled: this.enabled, quota_per_day: this.config.demo.dailyQuota, max_extensions: this.config.demo.maxExtensions, retention_days: this.config.demo.retentionDays, trials: rows.map((r) => this.view(r)) };
  }

  async getByRef(ref: string) {
    const t = await this.db.selectFrom('demo_trials').select('id').where('trial_ref', '=', ref).executeTakeFirst();
    if (!t) throw notFound('No existe una demo con esa referencia.');
    return this.view((await this.row(t.id))!);
  }

  // ---------------------------------------------------------------- otorgar
  async provision(dto: ProvisionDemoDto, source: 'CRM' | 'MANUAL', actor: AuthUser | null, requestId?: string) {
    this.requireEnabled();
    const email = dto.contact.email.trim().toLowerCase();
    const previous = await this.db.selectFrom('demo_trials').select('id').where('trial_ref', '=', dto.trial_ref).executeTakeFirst();
    if (previous) {
      // Idempotencia: la misma referencia devuelve la misma demo, sin volver a mostrar el enlace (se reemite aparte).
      return { ...this.view((await this.row(previous.id))!), idempotent: true, invitation_link: null };
    }
    const token = newInvitationToken();
    const expiresAt = new Date(Date.now() + dto.duration_days * DAY);
    const trialId = randomUUID();

    await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext('demo_trials.provision'))`.execute(trx);
      const creadas = await trx.selectFrom('demo_trials').select((eb) => eb.fn.countAll<string>().as('n')).where('created_at', '>', new Date(Date.now() - DAY)).executeTakeFirstOrThrow();
      if (Number(creadas.n) >= this.config.demo.dailyQuota) {
        throw new AppError(429, 'DEMO_QUOTA_EXCEEDED', 'Se alcanzó el cupo diario de demos. Intente más tarde o pida una demo guiada.');
      }
      const viva = await trx.selectFrom('demo_trials').select('id').where('contact_email', '=', email).where('status', 'in', ['ACTIVE', 'SUSPENDED']).executeTakeFirst();
      if (viva) throw conflict('DEMO_ALREADY_ACTIVE', 'Ya existe una demo vigente para ese correo.');
      const cuenta = await trx.selectFrom('users').select(['platform_role']).where('email', '=', email).executeTakeFirst();
      if (cuenta?.platform_role || email.endsWith('@sistema.terralink.invalid')) {
        throw new AppError(422, 'DEMO_CONTACT_NOT_ALLOWED', 'Ese correo no puede recibir una demo.', [{ field: 'contact.email', reason: 'NOT_ALLOWED' }]);
      }
      const servicio = await this.serviceUser(trx);
      const actorId = actor?.id ?? servicio.id;
      const crearOrg = async (name: string, type: string, country: string) => {
        const org = await trx.insertInto('organizations').values({
          name, legal_name: null, organization_type: type, tax_id: null, country, province: null, canton: null, parish: null,
          status: 'ACTIVE', status_reason: null, is_demo: true, demo_expires_at: expiresAt, created_by: actorId, updated_by: actorId,
        } as never).returning(['id', 'name', 'organization_type', 'country']).executeTakeFirstOrThrow();
        await this.audit.record(trx, {
          organizationId: org.id, actorUserId: actorId, action: 'organization.create', entityType: 'organization', entityId: org.id, requestId, result: 'SUCCESS',
          after: { ...org, is_demo: true, demo_expires_at: expiresAt.toISOString(), demo_trial_ref: dto.trial_ref, origin: source },
        });
        return org.id;
      };
      const company = dto.company.trim();
      const orgId = await crearOrg(`DEMO · ${company}`.slice(0, 200), ORG_TYPE[dto.profile], dto.country ?? (dto.profile === 'BUYER' ? 'DE' : 'EC'));
      const supplierId = dto.profile === 'BUYER' ? await crearOrg(`DEMO · Exportadora proveedora (de ${company})`.slice(0, 200), 'EXPORTER', 'EC') : null;

      const inv = await trx.insertInto('invitations').values({
        organization_id: orgId, email, role_code: 'ORG_ADMIN', token_hash: hashInvitationToken(token), status: 'PENDING',
        expires_at: new Date(Date.now() + this.config.invitationTtlHours * 3_600_000), created_by: actorId,
      } as never).returning(['id', 'expires_at']).executeTakeFirstOrThrow();
      await this.audit.record(trx, {
        organizationId: orgId, actorUserId: actorId, action: 'invitation.create', entityType: 'invitation', entityId: inv.id, requestId, result: 'SUCCESS',
        after: { email, role_code: 'ORG_ADMIN', expires_at: new Date(inv.expires_at).toISOString(), demo_trial_ref: dto.trial_ref },
      });
      await trx.insertInto('demo_trials').values({
        id: trialId, trial_ref: dto.trial_ref, source, profile: dto.profile, organization_id: orgId, supplier_organization_id: supplierId, company,
        contact_email: email, contact_first_name: dto.contact.first_name.trim(), contact_last_name: dto.contact.last_name.trim(),
        focus_blocks: dto.focus_blocks ?? [], duration_days: dto.duration_days, status: 'ACTIVE', invitation_id: inv.id, expires_at: expiresAt,
        grant_status: dto.profile === 'BUYER' ? 'WAITING_USER' : 'NOT_APPLICABLE', created_by: actorId,
      }).execute();
      await this.audit.record(trx, {
        organizationId: orgId, actorUserId: actorId, action: 'demo_trial.grant', entityType: 'demo_trial', entityId: trialId, requestId, result: 'SUCCESS',
        after: { trial_ref: dto.trial_ref, source, profile: dto.profile, duration_days: dto.duration_days, expires_at: expiresAt.toISOString(), supplier_organization_id: supplierId },
      });
      await this.notify(trx, trialId, 'TRIAL_GRANTED');
    });

    await this.loadSample(trialId).catch(() => undefined); // el fallo queda registrado en la demo y se reintenta
    const t = (await this.row(trialId))!;
    return { ...this.view(t), idempotent: false, invitation_link: this.invitationLink(token), invitation_expires_at: new Date(Date.now() + this.config.invitationTtlHours * 3_600_000).toISOString() };
  }

  private invitationLink(token: string): string {
    const origin = this.config.webOrigin.split(',')[0].trim().replace(/\/+$/, '');
    return `${origin}/invitacion#token=${encodeURIComponent(token)}`;
  }

  /** Revoca la invitación pendiente y emite otra (el enlace anterior deja de servir). Solo antes del primer ingreso. */
  async reissueInvitation(id: string, actor: AuthUser | null, requestId?: string) {
    this.requireEnabled();
    const token = newInvitationToken();
    await this.db.transaction().execute(async (trx) => {
      const t = await trx.selectFrom('demo_trials').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
      if (!t) throw notFound();
      if (t.status !== 'ACTIVE' || !t.contact_email) throw conflict('DEMO_NOT_ACTIVE', 'La demo no está activa.');
      if (t.prospect_user_id) throw conflict('DEMO_ALREADY_ACCEPTED', 'La persona ya aceptó la invitación: no hace falta otra.');
      const actorId = actor?.id ?? (await this.serviceUser(trx)).id;
      await trx.updateTable('invitations').set({ status: 'REVOKED', revoked_at: new Date(), revoked_by: actorId } as never)
        .where('organization_id', '=', t.organization_id).where('status', '=', 'PENDING').execute();
      const inv = await trx.insertInto('invitations').values({
        organization_id: t.organization_id, email: t.contact_email, role_code: 'ORG_ADMIN', token_hash: hashInvitationToken(token), status: 'PENDING',
        expires_at: new Date(Date.now() + this.config.invitationTtlHours * 3_600_000), created_by: actorId,
      } as never).returning('id').executeTakeFirstOrThrow();
      await trx.updateTable('demo_trials').set({ invitation_id: inv.id, updated_at: new Date() }).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: t.organization_id, actorUserId: actorId, action: 'invitation.create', entityType: 'invitation', entityId: inv.id, requestId, result: 'SUCCESS', after: { email: t.contact_email, role_code: 'ORG_ADMIN', reissued: true, demo_trial_ref: t.trial_ref } });
    });
    return { ...this.view((await this.row(id))!), invitation_link: this.invitationLink(token) };
  }

  // ---------------------------------------------------------------- ciclo de vida
  private async idByRef(ref: string): Promise<string> {
    const t = await this.db.selectFrom('demo_trials').select('id').where('trial_ref', '=', ref).executeTakeFirst();
    if (!t) throw notFound('No existe una demo con esa referencia.');
    return t.id;
  }

  async extendByRef(ref: string, days: number, requestId?: string) { return this.extend(await this.idByRef(ref), days, null, requestId); }
  async suspendByRef(ref: string, reason: string, requestId?: string) { return this.setSuspended(await this.idByRef(ref), true, reason, null, requestId); }
  async reissueByRef(ref: string, requestId?: string) { return this.reissueInvitation(await this.idByRef(ref), null, requestId); }

  /** Extiende el vencimiento; si estaba vencida, la reactiva. Respeta el máximo de extensiones. */
  async extend(id: string, days: number, actor: AuthUser | null, requestId?: string) {
    this.requireEnabled();
    await this.db.transaction().execute(async (trx) => {
      const t = await trx.selectFrom('demo_trials').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
      if (!t) throw notFound();
      if (t.status === 'PURGED') throw conflict('DEMO_PURGED', 'La demo ya se cerró: no se puede extender.');
      if (t.extensions >= this.config.demo.maxExtensions) throw conflict('DEMO_EXTENSION_LIMIT', `La demo ya usó ${t.extensions} extensión(es); el máximo es ${this.config.demo.maxExtensions}.`);
      const actorId = actor?.id ?? (await this.serviceUser(trx)).id;
      const desde = Math.max(Date.now(), new Date(t.expires_at).getTime());
      const nuevo = new Date(desde + days * DAY);
      await trx.updateTable('demo_trials').set({ expires_at: nuevo, extensions: t.extensions + 1, status: t.status === 'EXPIRED' ? 'ACTIVE' : t.status, expired_at: null, updated_at: new Date() }).where('id', '=', id).execute();
      for (const orgId of [t.organization_id, t.supplier_organization_id].filter((x): x is string => !!x)) {
        await this.setOrgStatus(trx, orgId, t.status === 'EXPIRED' ? 'ACTIVE' : null, nuevo, actorId, `Demo extendida ${days} día(s)`, requestId);
      }
      await this.audit.record(trx, { organizationId: t.organization_id, actorUserId: actorId, action: 'demo_trial.extend', entityType: 'demo_trial', entityId: id, requestId, result: 'SUCCESS', before: { expires_at: new Date(t.expires_at).toISOString(), status: t.status }, after: { expires_at: nuevo.toISOString(), days } });
      await this.notify(trx, id, 'TRIAL_EXTENDED');
    });
    return this.view((await this.row(id))!);
  }

  async setSuspended(id: string, suspend: boolean, reason: string, actor: AuthUser | null, requestId?: string) {
    this.requireEnabled();
    await this.db.transaction().execute(async (trx) => {
      const t = await trx.selectFrom('demo_trials').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
      if (!t) throw notFound();
      if (suspend ? t.status !== 'ACTIVE' : t.status !== 'SUSPENDED') throw conflict('INVALID_TRANSITION', suspend ? 'Solo se suspende una demo activa.' : 'Solo se reactiva una demo suspendida.');
      if (!suspend && new Date(t.expires_at).getTime() <= Date.now()) throw conflict('DEMO_EXPIRED', 'La demo ya venció: extiéndala para reactivarla.');
      const actorId = actor?.id ?? (await this.serviceUser(trx)).id;
      await trx.updateTable('demo_trials').set({ status: suspend ? 'SUSPENDED' : 'ACTIVE', updated_at: new Date() }).where('id', '=', id).execute();
      for (const orgId of [t.organization_id, t.supplier_organization_id].filter((x): x is string => !!x)) {
        await this.setOrgStatus(trx, orgId, suspend ? 'SUSPENDED' : 'ACTIVE', null, actorId, reason, requestId);
      }
      await this.audit.record(trx, { organizationId: t.organization_id, actorUserId: actorId, action: suspend ? 'demo_trial.suspend' : 'demo_trial.reactivate', entityType: 'demo_trial', entityId: id, requestId, result: 'SUCCESS', reason });
      await this.notify(trx, id, suspend ? 'TRIAL_SUSPENDED' : 'TRIAL_REACTIVATED');
    });
    return this.view((await this.row(id))!);
  }

  /** Cambia estado y/o vencimiento de una organización DE DEMO (nunca de una real), con auditoría del mismo cambio. */
  private async setOrgStatus(trx: Transaction<Database>, orgId: string, status: 'ACTIVE' | 'SUSPENDED' | null, expiresAt: Date | null, actorId: string, reason: string, requestId?: string) {
    const before = await trx.selectFrom('organizations').select(['status', 'is_demo', 'demo_expires_at']).where('id', '=', orgId).forUpdate().executeTakeFirstOrThrow();
    if (!before.is_demo) throw new AppError(500, 'DEMO_INVARIANT', 'La organización no es de demo.');
    const patch: Record<string, unknown> = { updated_by: actorId, updated_at: new Date(), row_version: sql`row_version + 1` };
    if (status && status !== before.status) { patch.status = status; patch.status_reason = status === 'SUSPENDED' ? reason : null; }
    if (expiresAt) patch.demo_expires_at = expiresAt;
    if (Object.keys(patch).length === 3) return;
    await trx.updateTable('organizations').set(patch as never).where('id', '=', orgId).where('is_demo', '=', true).execute();
    if (patch.status) {
      await this.audit.record(trx, { organizationId: orgId, actorUserId: actorId, action: status === 'SUSPENDED' ? 'organization.suspend' : 'organization.reactivate', entityType: 'organization', entityId: orgId, requestId, result: 'SUCCESS', reason, before: { status: before.status }, after: { status } });
    }
  }

  // ---------------------------------------------------------------- datos de ejemplo
  private async selfCall(token: string): Promise<HttpCall> {
    const addr = this.adapterHost.httpAdapter?.getHttpServer()?.address() as AddressInfo | string | null;
    if (!addr || typeof addr === 'string') throw new Error('El servidor HTTP aún no escucha: la carga se reintentará.');
    const base = `http://127.0.0.1:${addr.port}`;
    return async <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
      const res = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const text = await res.text();
      if (!res.ok) {
        let code = `HTTP_${res.status}`;
        try { code = (JSON.parse(text) as { error?: { code?: string } }).error?.code ?? code; } catch { /* sin cuerpo JSON */ }
        throw new Error(`${method} ${path.replace(/[0-9a-f-]{36}/g, ':id')} → ${code}`);
      }
      return (text ? JSON.parse(text) : {}) as T;
    };
  }

  /** Hace miembro ORG_ADMIN a la cuenta de datos en una organización de demo (con auditoría) y devuelve una llamada autenticada. */
  private async asDataUser(orgId: string, trialRef: string): Promise<HttpCall> {
    const datos = await this.dataUser();
    const servicio = await this.serviceUser();
    await this.db.transaction().execute(async (trx) => {
      const org = await trx.selectFrom('organizations').select(['is_demo']).where('id', '=', orgId).executeTakeFirstOrThrow();
      if (!org.is_demo) throw new Error('Solo se cargan datos de ejemplo en organizaciones de demo.');
      const m = await trx.selectFrom('memberships').select(['id', 'status']).where('organization_id', '=', orgId).where('user_id', '=', datos.id).executeTakeFirst();
      if (m?.status === 'ACTIVE') return;
      const membershipId = m?.id ?? (await trx.insertInto('memberships').values({ organization_id: orgId, user_id: datos.id, status: 'ACTIVE', created_by: servicio.id, updated_by: servicio.id } as never).returning('id').executeTakeFirstOrThrow()).id;
      if (m) await trx.updateTable('memberships').set({ status: 'ACTIVE', updated_by: servicio.id, updated_at: new Date() } as never).where('id', '=', m.id).execute();
      const tiene = await trx.selectFrom('role_assignments').select('role_code').where('membership_id', '=', membershipId).where('role_code', '=', 'ORG_ADMIN').executeTakeFirst();
      if (!tiene) await trx.insertInto('role_assignments').values({ organization_id: orgId, membership_id: membershipId, role_code: 'ORG_ADMIN', created_by: servicio.id } as never).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: servicio.id, action: 'membership.create', entityType: 'membership', entityId: membershipId, result: 'SUCCESS', reason: 'Carga de datos de ejemplo de la demo', after: { user_id: datos.id, roles: ['ORG_ADMIN'], demo_trial_ref: trialRef } });
    });
    return this.selfCall(issueAccessToken(this.config, datos.id, datos.token_version).access_token);
  }

  /** Retira la membresía de la cuenta de datos (queda su autoría en la auditoría; ya no puede actuar en la organización). */
  private async retireDataUser(orgId: string) {
    const datos = await this.dataUser();
    const servicio = await this.serviceUser();
    await this.db.transaction().execute(async (trx) => {
      const m = await trx.selectFrom('memberships').select(['id', 'status']).where('organization_id', '=', orgId).where('user_id', '=', datos.id).executeTakeFirst();
      if (!m || m.status !== 'ACTIVE') return;
      await trx.updateTable('memberships').set({ status: 'INACTIVE', updated_by: servicio.id, updated_at: new Date() } as never).where('id', '=', m.id).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: servicio.id, action: 'membership.deactivate', entityType: 'membership', entityId: m.id, result: 'SUCCESS', reason: 'Datos de ejemplo cargados' });
    });
  }

  async loadSample(trialId: string): Promise<void> {
    const t = await this.db.selectFrom('demo_trials').selectAll().where('id', '=', trialId).executeTakeFirstOrThrow();
    if (t.sample_data_status === 'LOADED' || t.status === 'PURGED') return;
    // Reintento seguro: solo si la organización aún no tiene productores (la carga parcial no se repite a ciegas).
    for (const orgId of [t.organization_id, t.supplier_organization_id].filter((x): x is string => !!x)) {
      const n = await this.db.selectFrom('producers').select((eb) => eb.fn.countAll<string>().as('n')).where('organization_id', '=', orgId).executeTakeFirstOrThrow();
      if (t.sample_data_attempts > 0 && Number(n.n) > 0) {
        await this.db.updateTable('demo_trials').set({ sample_data_status: 'FAILED', sample_data_error: 'Carga parcial previa: revisar a mano (no se repite a ciegas).', updated_at: new Date() }).where('id', '=', trialId).execute();
        return;
      }
    }
    await this.db.updateTable('demo_trials').set({ sample_data_attempts: t.sample_data_attempts + 1, updated_at: new Date() }).where('id', '=', trialId).execute();
    try {
      if (t.profile === 'BUYER') {
        // El comprador ve lo que su proveedor le comparte: los datos viven en el proveedor sintético.
        const call = await this.asDataUser(t.supplier_organization_id!, t.trial_ref);
        await loadSampleData(call, t.supplier_organization_id!);
        // La cuenta de datos sigue en el proveedor sintético: emitirá la concesión cuando exista la cuenta del prospecto.
      } else {
        const call = await this.asDataUser(t.organization_id, t.trial_ref);
        await loadSampleData(call, t.organization_id);
        await this.retireDataUser(t.organization_id);
      }
      await this.db.updateTable('demo_trials').set({ sample_data_status: 'LOADED', sample_data_error: null, updated_at: new Date() }).where('id', '=', trialId).execute();
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      this.log.warn(`datos de ejemplo de ${t.trial_ref}: ${msg}`);
      await this.db.updateTable('demo_trials').set({ sample_data_status: 'FAILED', sample_data_error: msg, updated_at: new Date() }).where('id', '=', trialId).execute();
      throw e;
    }
  }

  /** Comprador: concede el lote de origen completo del proveedor sintético a la cuenta del prospecto, hasta el vencimiento. */
  private async grantBuyer(t: { id: string; trial_ref: string; supplier_organization_id: string | null; prospect_user_id: string | null; expires_at: Date | string }) {
    if (!t.supplier_organization_id || !t.prospect_user_id) return;
    const lot = await this.db.selectFrom('lots').select('id').where('organization_id', '=', t.supplier_organization_id).orderBy('created_at').executeTakeFirst();
    if (!lot) return;
    const call = await this.asDataUser(t.supplier_organization_id, t.trial_ref);
    await call('POST', `/api/v1/organizations/${t.supplier_organization_id}/access-grants`, {
      operation_id: randomUUID(), grantee_user_id: t.prospect_user_id, resource_type: 'LOT', resource_id: lot.id, can_read: true, can_download: true,
      expires_at: new Date(t.expires_at).toISOString(), reason: 'Demo de autoservicio: lote de ejemplo compartido por su proveedor (datos sintéticos)',
    });
    await this.db.updateTable('demo_trials').set({ grant_status: 'GRANTED', updated_at: new Date() }).where('id', '=', t.id).execute();
  }

  // ---------------------------------------------------------------- notificaciones al CRM
  private async notify(db: Kysely<Database> | Transaction<Database>, trialId: string, event: string, milestone: string | null = null) {
    await db.insertInto('demo_trial_notifications').values({ id: randomUUID(), trial_id: trialId, event, milestone, last_error: null, sent_at: null })
      .onConflict((oc) => oc.doNothing()).execute();
  }

  private async flushNotifications() {
    const pend = await this.db.selectFrom('demo_trial_notifications as n').innerJoin('demo_trials as t', 't.id', 'n.trial_id')
      .select(['n.id', 'n.event', 'n.milestone', 'n.occurred_at', 'n.attempts', 't.trial_ref', 't.expires_at', 't.active_days', 't.status'])
      .where('n.status', '=', 'PENDING').where('n.next_attempt_at', '<=', new Date()).orderBy('n.occurred_at').limit(50).execute();
    for (const n of pend) {
      if (!this.config.demo.crmEventsUrl) {
        await this.db.updateTable('demo_trial_notifications').set({ status: 'SKIPPED', last_error: 'Sin DEMO_CRM_EVENTS_URL' }).where('id', '=', n.id).execute();
        continue;
      }
      const body = JSON.stringify({ trial_ref: n.trial_ref, event: n.event, milestone: n.milestone, at: new Date(n.occurred_at).toISOString(), expires_at: new Date(n.expires_at).toISOString(), active_days: n.active_days, status: n.status });
      const ts = String(Math.floor(Date.now() / 1000));
      try {
        const res = await fetch(this.config.demo.crmEventsUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tl-timestamp': ts, 'x-tl-signature': signDemoRequest(this.config.demo.secret!, ts, body) }, body, signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await this.db.updateTable('demo_trial_notifications').set({ status: 'SENT', sent_at: new Date(), attempts: n.attempts + 1, last_error: null }).where('id', '=', n.id).execute();
      } catch (e) {
        const attempts = n.attempts + 1;
        await this.db.updateTable('demo_trial_notifications').set({
          attempts, last_error: (e instanceof Error ? e.message : String(e)).slice(0, 200),
          status: attempts >= 8 ? 'FAILED' : 'PENDING', next_attempt_at: new Date(Date.now() + Math.min(3_600_000, 30_000 * 2 ** attempts)),
        }).where('id', '=', n.id).execute();
      }
    }
  }

  // ---------------------------------------------------------------- tarea programada
  /** Una pasada: vincula cuentas, concede al comprador, registra uso, vence, cierra y envía eventos. Idempotente. */
  async tick(now = new Date()): Promise<void> {
    if (!this.enabled || this.running) return;
    this.running = true;
    try {
      const lock = await sql<{ ok: boolean }>`SELECT pg_try_advisory_lock(hashtext('demo_trials.tick')) AS ok`.execute(this.db);
      if (!lock.rows[0]?.ok) return;
      try {
        await this.tickBody(now);
      } finally {
        await sql`SELECT pg_advisory_unlock(hashtext('demo_trials.tick'))`.execute(this.db);
      }
    } finally {
      this.running = false;
    }
  }

  private async tickBody(now: Date) {
    // 1) Reintentar datos de ejemplo pendientes o fallidos (máx. 3 intentos).
    const sinDatos = await this.db.selectFrom('demo_trials').select('id').where('status', '=', 'ACTIVE').where('sample_data_status', 'in', ['PENDING', 'FAILED']).where('sample_data_attempts', '<', 3).execute();
    for (const t of sinDatos) await this.loadSample(t.id).catch(() => undefined);

    // 2) Vincular la cuenta del prospecto cuando aceptó la invitación; inicio y concesión del comprador.
    // `date` llega como Date desde pg: se lee como texto ISO (AAAA-MM-DD) para no depender de la zona horaria.
    const vivas = await this.db.selectFrom('demo_trials').selectAll().select(sql<string | null>`last_active_day::text`.as('last_day')).where('status', 'in', ['ACTIVE', 'SUSPENDED']).execute();
    for (const t of vivas) {
      let userId = t.prospect_user_id;
      if (!userId && t.contact_email) {
        const m = await this.db.selectFrom('memberships as m').innerJoin('users as u', 'u.id', 'm.user_id').select('u.id')
          .where('m.organization_id', '=', t.organization_id).where('u.email', '=', t.contact_email).where('m.status', '=', 'ACTIVE').executeTakeFirst();
        if (m) {
          userId = m.id;
          await this.db.updateTable('demo_trials').set({ prospect_user_id: userId, updated_at: new Date() }).where('id', '=', t.id).execute();
        }
      }
      if (!userId) continue;
      if (t.profile === 'BUYER' && t.grant_status === 'WAITING_USER' && t.sample_data_status === 'LOADED' && t.status === 'ACTIVE') {
        await this.grantBuyer({ ...t, prospect_user_id: userId }).catch((e) => this.log.warn(`concesión del comprador ${t.trial_ref}: ${e instanceof Error ? e.message : e}`));
      }
      // Uso: inicio de sesión y acciones del prospecto en SU organización de demo (solo conteos e hitos).
      const user = await this.db.selectFrom('users').select(['last_login_at']).where('id', '=', userId).executeTakeFirst();
      if (!t.first_login_at && user?.last_login_at) {
        await this.db.updateTable('demo_trials').set({ first_login_at: user.last_login_at, updated_at: new Date() }).where('id', '=', t.id).execute();
        await this.notify(this.db, t.id, 'TRIAL_STARTED');
      }
      const desde = t.last_day ? new Date(`${t.last_day}T00:00:00Z`) : new Date(t.created_at);
      const acciones = await this.db.selectFrom('audit_logs').select(['action', 'occurred_at']).where('actor_user_id', '=', userId)
        .where((eb) => eb.or([eb('organization_id', '=', t.organization_id), eb('action', 'in', ['auth.login', 'access_token.create'])]))
        .where('occurred_at', '>=', desde).where('result', '=', 'SUCCESS').orderBy('occurred_at').limit(2000).execute();
      const hoy = now.toISOString().slice(0, 10);
      const dias = new Set(acciones.map((a) => new Date(a.occurred_at).toISOString().slice(0, 10)).filter((d) => !t.last_day || d > t.last_day));
      let activeDays = t.active_days;
      let lastDay = t.last_day;
      for (const d of [...dias].sort()) {
        activeDays += 1; lastDay = d;
        await this.db.insertInto('demo_trial_notifications').values({ id: randomUUID(), trial_id: t.id, event: 'TRIAL_ACTIVE_DAY', milestone: null, occurred_at: new Date(`${d}T12:00:00Z`), last_error: null, sent_at: null }).execute();
      }
      const hitos = new Set(t.milestones);
      for (const a of acciones) {
        const h = MILESTONE_BY_ACTION[a.action];
        if (h && !hitos.has(h)) { hitos.add(h); await this.notify(this.db, t.id, 'TRIAL_MILESTONE', h); }
      }
      if (activeDays !== t.active_days || hitos.size !== t.milestones.length) {
        await this.db.updateTable('demo_trials').set({ active_days: activeDays, last_active_day: lastDay && lastDay <= hoy ? lastDay : t.last_day, milestones: [...hitos], updated_at: new Date() }).where('id', '=', t.id).execute();
      }
    }

    // 3) Vencer: suspender organización (y proveedor) al pasar `expires_at`.
    const vencidas = await this.db.selectFrom('demo_trials').select('id').where('status', 'in', ['ACTIVE', 'SUSPENDED']).where('expires_at', '<=', now).execute();
    for (const { id } of vencidas) {
      await this.db.transaction().execute(async (trx) => {
        const t = await trx.selectFrom('demo_trials').selectAll().where('id', '=', id).forUpdate().executeTakeFirstOrThrow();
        if (!['ACTIVE', 'SUSPENDED'].includes(t.status)) return;
        const servicio = await this.serviceUser(trx);
        await trx.updateTable('demo_trials').set({ status: 'EXPIRED', expired_at: now, updated_at: new Date() }).where('id', '=', id).execute();
        for (const orgId of [t.organization_id, t.supplier_organization_id].filter((x): x is string => !!x)) {
          await this.setOrgStatus(trx, orgId, 'SUSPENDED', null, servicio.id, 'Demo vencida');
        }
        await this.audit.record(trx, { organizationId: t.organization_id, actorUserId: servicio.id, action: 'demo_trial.expire', entityType: 'demo_trial', entityId: id, result: 'SUCCESS' });
        await this.notify(trx, id, 'TRIAL_EXPIRED');
      });
    }

    // 4) Cerrar al terminar la retención: cuenta del prospecto (si no es de una organización real) y datos de contacto.
    const limite = new Date(now.getTime() - this.config.demo.retentionDays * DAY);
    const cerrar = await this.db.selectFrom('demo_trials').select('id').where('status', '=', 'EXPIRED').where('expired_at', '<=', limite).execute();
    for (const { id } of cerrar) await this.purge(id, now);

    await this.flushNotifications();
  }

  private async purge(id: string, now: Date) {
    await this.db.transaction().execute(async (trx) => {
      const t = await trx.selectFrom('demo_trials').selectAll().where('id', '=', id).forUpdate().executeTakeFirstOrThrow();
      if (t.status !== 'EXPIRED') return;
      const servicio = await this.serviceUser(trx);
      let cuenta: 'DEACTIVATED' | 'KEPT_REAL_MEMBERSHIP' | 'NONE' = 'NONE';
      if (t.prospect_user_id) {
        const real = await trx.selectFrom('memberships as m').innerJoin('organizations as o', 'o.id', 'm.organization_id').select('m.id')
          .where('m.user_id', '=', t.prospect_user_id).where('m.status', '=', 'ACTIVE').where('o.is_demo', '=', false).executeTakeFirst();
        await trx.updateTable('memberships').set({ status: 'INACTIVE', updated_by: servicio.id, updated_at: new Date() } as never)
          .where('user_id', '=', t.prospect_user_id).where('organization_id', '=', t.organization_id).execute();
        if (real) cuenta = 'KEPT_REAL_MEMBERSHIP';
        else {
          await trx.updateTable('users').set({ status: 'INACTIVE', token_version: sql`token_version + 1`, updated_at: new Date() } as never).where('id', '=', t.prospect_user_id).where('platform_role', 'is', null).execute();
          cuenta = 'DEACTIVATED';
        }
      }
      await trx.updateTable('invitations').set({ status: 'REVOKED', revoked_at: new Date(), revoked_by: servicio.id } as never).where('organization_id', '=', t.organization_id).where('status', '=', 'PENDING').execute();
      await trx.updateTable('demo_trials').set({ status: 'PURGED', purged_at: now, contact_email: null, contact_first_name: null, contact_last_name: null, updated_at: new Date() }).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: t.organization_id, actorUserId: servicio.id, action: 'demo_trial.purge', entityType: 'demo_trial', entityId: id, result: 'SUCCESS', after: { prospect_account: cuenta, contact_data_removed: true, organization_kept_suspended: true } });
      await this.notify(trx, id, 'TRIAL_PURGED');
    });
  }
}

// ------------------------------------------------------------------ CRM (firma HMAC)
/** Deshabilitada → 404 antes de validar nada (no revela la forma del contrato). */
@Injectable()
export class DemoEnabledGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}
  canActivate(): boolean {
    if (!this.config.demo.enabled) throw notFound();
    return true;
  }
}

/** Firma HMAC sobre el cuerpo crudo tal como llegó, antes de la validación del DTO. La ruta la fija el endpoint. */
@Injectable()
export class DemoSignatureGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}
  canActivate(ctx: ExecutionContext): boolean {
    if (!this.config.demo.enabled) throw notFound();
    const req = ctx.switchToHttp().getRequest<AuthedRequest & { rawBody?: Buffer }>();
    const raw = req.rawBody?.toString('utf8') ?? '';
    const ts = req.headers['x-tl-timestamp'];
    const sig = req.headers['x-tl-signature'];
    const motivo = verifyDemoSignature(this.config.demo.secret!, typeof ts === 'string' ? ts : undefined, typeof sig === 'string' ? sig : undefined, raw, this.config.demo.signatureWindowSeconds);
    if (motivo) throw new AppError(401, 'DEMO_SIGNATURE_INVALID', 'Firma de la solicitud inválida o vencida.');
    return true;
  }
}

@ApiTags('demo-provisioning')
@Controller('api/v1/provisioning/demo-trials')
@Public()
@UseGuards(DemoSignatureGuard)
export class DemoProvisioningController {
  constructor(private readonly service: DemoTrialsService) {}

  @Post()
  @ApiOperation({ summary: 'D-57: crea una demo (organización is_demo, invitación ORG_ADMIN, datos de ejemplo). Idempotente por trial_ref. Firma HMAC en X-TL-Timestamp / X-TL-Signature.' })
  create(@Body() dto: ProvisionDemoDto, @Req() req: AuthedRequest) {
    return this.service.provision(dto, 'CRM', null, req.requestId);
  }

  @Post(':ref/status')
  @HttpCode(200)
  status(@Param('ref') ref: string) {
    return this.service.getByRef(ref);
  }

  @Post(':ref/extend')
  @HttpCode(200)
  extend(@Param('ref') ref: string, @Body() dto: DemoExtendDto, @Req() req: AuthedRequest) {
    return this.service.extendByRef(ref, dto.days, req.requestId);
  }

  @Post(':ref/suspend')
  @HttpCode(200)
  suspend(@Param('ref') ref: string, @Body() dto: DemoReasonDto, @Req() req: AuthedRequest) {
    return this.service.suspendByRef(ref, dto.reason, req.requestId);
  }

  @Post(':ref/reissue-invitation')
  @HttpCode(200)
  reissue(@Param('ref') ref: string, @Req() req: AuthedRequest) {
    return this.service.reissueByRef(ref, req.requestId);
  }
}

// ------------------------------------------------------------------ SUPER_ADMIN (Plataforma → Demos)
class ManualDemoTrialDto extends ProvisionDemoDto {}

@ApiTags('demo-trials')
@Controller('api/v1/platform/demo-trials')
@UseGuards(DemoEnabledGuard)
export class DemoTrialsPlatformController {
  constructor(private readonly service: DemoTrialsService, private readonly authz: AuthorizationService) {}

  private gate(user: AuthUser) {
    this.authz.requirePlatform(user, 'demo_trial:manage');
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Post()
  @ApiOperation({ summary: 'D-57: el súper administrador otorga una demo a mano (mismo servicio que el CRM, origen MANUAL).' })
  create(@CurrentUser() user: AuthUser, @Body() dto: ManualDemoTrialDto, @Req() req: AuthedRequest) {
    this.gate(user);
    return this.service.provision(dto, 'MANUAL', user, req.requestId);
  }

  @Post(':id/extend')
  @HttpCode(200)
  extend(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DemoExtendDto, @Req() req: AuthedRequest) {
    this.gate(user);
    return this.service.extend(id, dto.days, user, req.requestId);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  suspend(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DemoReasonDto, @Req() req: AuthedRequest) {
    this.gate(user);
    return this.service.setSuspended(id, true, dto.reason, user, req.requestId);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  reactivate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DemoReasonDto, @Req() req: AuthedRequest) {
    this.gate(user);
    return this.service.setSuspended(id, false, dto.reason, user, req.requestId);
  }

  @Post(':id/reissue-invitation')
  @HttpCode(200)
  reissue(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    this.gate(user);
    return this.service.reissueInvitation(id, user, req.requestId);
  }
}
