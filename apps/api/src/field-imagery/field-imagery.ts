// D-59 §5 · Zonas de imagen satelital para la PWA de campo, preparadas desde la web.
// - La administración (field_imagery:manage) pide una zona: un rectángulo WGS84 calculado a partir de parcelas de la organización
//   (con margen) o escrito a mano. Máximo 0,1° por eje, como el servicio de imágenes.
// - El worker (FieldImageryRunner) la prepara FUERA de la petición HTTP llamando al servicio interno `field-imagery`, que descarga
//   Sentinel-2 L2A público y publica `/offline/<id>.png` en el servicio de mapas. Al servicio solo viajan el rectángulo y la fecha.
// - Quien trabaja en campo (sync:use) ve las zonas LISTAS de SU organización: el catálogo no es público (el manifiesto público queda
//   para paquetes publicados a mano). La imagen se sirve por un identificador no adivinable.
// Una zona preparada no prueba titularidad, deforestación ni cumplimiento: es un fondo visual de 10 m.
import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNumber, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AuthorizationService } from '../authz/authorization.service';
import { CurrentUser, type AuthUser } from '../auth/auth';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { AuditService } from '../audit/audit.service';

export const MAX_SPAN = 0.1;
export const MARGIN = 0.005; // ~550 m alrededor de las parcelas: contexto visual y no revela el contorno exacto
export const MIN_SPAN = 0.01; // ~1,1 km: una zona nunca es más pequeña que esto
export const MAX_ATTEMPTS = 3;

class CreateZoneDto {
  @ApiProperty() @IsString() @Length(2, 120) name!: string;
  @ApiPropertyOptional({ description: 'Parcelas de la organización a cubrir (se calcula el rectángulo con margen). Exclusivo con bbox.', type: [String] })
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID('all', { each: true }) plot_ids?: string[];
  @ApiPropertyOptional({ description: 'Rectángulo [oeste, sur, este, norte] en grados WGS84. Exclusivo con plot_ids.', type: [Number] })
  @IsOptional() @IsArray() @ArrayMinSize(4) @ArrayMaxSize(4) @IsNumber({ allowNaN: false, allowInfinity: false }, { each: true }) bbox?: number[];
  @ApiPropertyOptional({ description: 'Fecha máxima de la imagen (AAAA-MM-DD). Por omisión, hoy.' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) until?: string;
}
class WithdrawZoneDto { @ApiProperty() @IsString() @Length(3, 500) reason!: string }

type ZoneRow = { id: string; organization_id: string; name: string; west: string; south: string; east: string; north: string; until_date: string | Date;
  source_plot_count: number | null; status: string; attempts: number; package: Record<string, unknown> | null; error_code: string | null; error_message: string | null;
  requested_at: Date; completed_at: Date | null; withdrawn_at: Date | null; withdraw_reason: string | null; row_version: number };

/** Mensajes en español por código estable del servicio de imágenes. */
export const ZONE_ERRORS: Record<string, { message: string; retry: boolean }> = {
  NO_CLEAR_SCENE: { message: 'No hay una imagen Sentinel-2 reciente con la zona despejada (menos del 15 % de nubes). Prueba con otra fecha o una zona más pequeña.', retry: false },
  INVALID_BBOX: { message: 'La zona no es válida para el servicio de imágenes.', retry: false },
  INVALID_ID: { message: 'Identificador de zona no válido.', retry: false },
  INVALID_DATE: { message: 'Fecha no válida.', retry: false },
  ALREADY_EXISTS: { message: 'Ya existe una imagen con este identificador; no se sobrescribe.', retry: false },
  IMAGE_INVALID: { message: 'La imagen obtenida está vacía o no es válida.', retry: false },
  CATALOG_UNAVAILABLE: { message: 'El catálogo público de Sentinel-2 no respondió.', retry: true },
  IMAGERY_UNAVAILABLE: { message: 'No se pudo descargar la imagen Sentinel-2.', retry: true },
  TIMEOUT: { message: 'La preparación tardó demasiado.', retry: true },
  SERVICE_UNAVAILABLE: { message: 'El servicio interno de imágenes no está disponible.', retry: true },
  FAILED: { message: 'El servicio de imágenes no pudo preparar la zona.', retry: true },
  PACKAGE_INVALID: { message: 'El servicio de imágenes devolvió metadatos no válidos.', retry: false },
};

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;
/** Rectángulo con margen y tamaño mínimo alrededor de una extensión; null si supera el máximo. */
export function zoneBounds(extent: [number, number, number, number]): [number, number, number, number] | null {
  let [w, s, e, n] = extent;
  w -= MARGIN; s -= MARGIN; e += MARGIN; n += MARGIN;
  if (e - w < MIN_SPAN) { const c = (w + e) / 2; w = c - MIN_SPAN / 2; e = c + MIN_SPAN / 2; }
  if (n - s < MIN_SPAN) { const c = (s + n) / 2; s = c - MIN_SPAN / 2; n = c + MIN_SPAN / 2; }
  const out = [round6(w), round6(s), round6(e), round6(n)] as [number, number, number, number];
  return out[2] - out[0] <= MAX_SPAN + 1e-9 && out[3] - out[1] <= MAX_SPAN + 1e-9 ? out : null;
}
const isoDate = (d: string | Date) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
const today = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class FieldImageryService {
  constructor(@Inject(DB) private readonly db: Kysely<Database>, private readonly authz: AuthorizationService, private readonly audit: AuditService) {}

  private view(z: ZoneRow, full: boolean) {
    const base = { id: z.id, name: z.name, bounds: [Number(z.west), Number(z.south), Number(z.east), Number(z.north)], until: isoDate(z.until_date), status: z.status,
      requested_at: z.requested_at, completed_at: z.completed_at, package: z.status === 'READY' ? z.package : null };
    return full ? { ...base, source_plot_count: z.source_plot_count, attempts: z.attempts, error_code: z.error_code, error_message: z.error_message,
      withdrawn_at: z.withdrawn_at, withdraw_reason: z.withdraw_reason, row_version: z.row_version } : base;
  }

  async create(user: AuthUser, org: string, dto: CreateZoneDto) {
    const ctx = await this.authz.require(user, org, 'field_imagery:manage', { mutation: true });
    if ((dto.plot_ids ? 1 : 0) + (dto.bbox ? 1 : 0) !== 1) throw new AppError(422, 'ZONE_SOURCE_INVALID', 'Elige parcelas o escribe un rectángulo, no ambos.');
    const until = dto.until ?? today();
    if (until > today() || until < '2024-01-01') throw new AppError(422, 'ZONE_DATE_INVALID', 'La fecha máxima debe estar entre 2024-01-01 y hoy.');
    let bounds: [number, number, number, number] | null;
    let plotCount: number | null = null;
    if (dto.plot_ids) {
      if (!ctx.permissions.includes('plot:read') || !ctx.permissions.includes('plot:read_geometry')) throw forbidden();
      const ids = [...new Set(dto.plot_ids)];
      const r = await sql<{ n: string; w: number | null; s: number | null; e: number | null; nn: number | null }>`
        SELECT count(*) AS n, ST_XMin(ST_Extent(v.geometry)) AS w, ST_YMin(ST_Extent(v.geometry)) AS s, ST_XMax(ST_Extent(v.geometry)) AS e, ST_YMax(ST_Extent(v.geometry)) AS nn
        FROM plots p JOIN plot_versions v ON v.id = p.current_version_id AND v.organization_id = p.organization_id
        WHERE p.organization_id = ${org} AND p.id = ANY(${ids}::uuid[]) AND v.geometry IS NOT NULL`.execute(this.db);
      const row = r.rows[0];
      if (Number(row.n) !== ids.length || row.w === null) throw new AppError(422, 'ZONE_PLOTS_INVALID', 'Alguna parcela no existe en la organización o no tiene geometría vigente.');
      bounds = zoneBounds([Number(row.w), Number(row.s), Number(row.e), Number(row.nn)]);
      plotCount = ids.length;
    } else {
      const [w, s, e, n] = dto.bbox!;
      if (!(w >= -180 && e <= 180 && s >= -85 && n <= 85 && w < e && s < n)) throw new AppError(422, 'ZONE_BBOX_INVALID', 'El rectángulo debe ir de oeste a este y de sur a norte, en grados WGS84.');
      bounds = e - w > MAX_SPAN || n - s > MAX_SPAN ? null : zoneBounds([w + MARGIN, s + MARGIN, e - MARGIN, n - MARGIN]);
    }
    if (!bounds) throw new AppError(422, 'ZONE_TOO_LARGE', 'La zona supera 0,1° por lado (unos 11 km). Divide las parcelas en varias zonas más pequeñas.');
    const id = randomUUID();
    const [w, s, e, n] = bounds;
    await this.db.transaction().execute(async (trx) => {
      await sql`INSERT INTO field_imagery_zones (id, organization_id, name, west, south, east, north, until_date, source_plot_count, requested_by)
        VALUES (${id}, ${org}, ${dto.name.trim()}, ${w}, ${s}, ${e}, ${n}, ${until}::date, ${plotCount}, ${user.id})`.execute(trx);
      await this.audit.record(trx, { organizationId: org, actorUserId: user.id, action: 'field_imagery.zone.request', entityType: 'field_imagery_zone', entityId: id, result: 'SUCCESS',
        after: { name: dto.name.trim(), bounds, until, source_plot_count: plotCount } });
    });
    return this.get(user, org, id);
  }

  async get(user: AuthUser, org: string, id: string) {
    await this.authz.require(user, org, 'field_imagery:manage', { mutation: false });
    const r = await sql<ZoneRow>`SELECT * FROM field_imagery_zones WHERE organization_id = ${org} AND id = ${id}`.execute(this.db);
    if (!r.rows.length) throw notFound();
    return this.view(r.rows[0], true);
  }

  /** Administración: todas con su estado. Campo (sync:use): solo las listas para descargar, sin datos internos. */
  async list(user: AuthUser, org: string) {
    const ctx = await this.authz.tenantContext(user, org);
    if (!ctx) throw notFound();
    const manage = ctx.permissions.includes('field_imagery:manage');
    if (!manage && !ctx.permissions.includes('sync:use')) throw forbidden();
    const r = manage
      ? await sql<ZoneRow>`SELECT * FROM field_imagery_zones WHERE organization_id = ${org} ORDER BY requested_at DESC LIMIT 200`.execute(this.db)
      : await sql<ZoneRow>`SELECT * FROM field_imagery_zones WHERE organization_id = ${org} AND status = 'READY' ORDER BY completed_at DESC LIMIT 200`.execute(this.db);
    return { items: r.rows.map((z) => this.view(z, manage)) };
  }

  /** Retirar deja de ofrecerla a la PWA. No borra la imagen ya descargada en teléfonos ni el registro. */
  async withdraw(user: AuthUser, org: string, id: string, dto: WithdrawZoneDto) {
    await this.authz.require(user, org, 'field_imagery:manage', { mutation: true });
    await this.db.transaction().execute(async (trx) => {
      const r = await sql<{ status: string }>`SELECT status FROM field_imagery_zones WHERE organization_id = ${org} AND id = ${id} FOR UPDATE`.execute(trx);
      if (!r.rows.length) throw notFound();
      if (r.rows[0].status === 'WITHDRAWN') throw conflict('ZONE_ALREADY_WITHDRAWN', 'La zona ya está retirada.');
      if (r.rows[0].status === 'RUNNING') throw conflict('ZONE_RUNNING', 'La zona se está preparando; espera a que termine para retirarla.');
      await sql`UPDATE field_imagery_zones SET status = 'WITHDRAWN', withdrawn_by = ${user.id}, withdrawn_at = now(), withdraw_reason = ${dto.reason.trim()}, row_version = row_version + 1
        WHERE organization_id = ${org} AND id = ${id}`.execute(trx);
      await this.audit.record(trx, { organizationId: org, actorUserId: user.id, action: 'field_imagery.zone.withdraw', entityType: 'field_imagery_zone', entityId: id, result: 'SUCCESS',
        before: { status: r.rows[0].status }, after: { status: 'WITHDRAWN', reason: dto.reason.trim() } });
    });
    return this.get(user, org, id);
  }
}

@ApiTags('field-imagery') @ApiBearerAuth()
@Controller('api/v1/organizations/:orgId/field-imagery/zones')
export class FieldImageryController {
  constructor(private readonly service: FieldImageryService) {}
  @Post() create(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Body() dto: CreateZoneDto) { return this.service.create(u, o, dto); }
  @Get() list(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string) { return this.service.list(u, o); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string) { return this.service.get(u, o, id); }
  @Post(':id/withdraw') @HttpCode(200) withdraw(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WithdrawZoneDto) {
    return this.service.withdraw(u, o, id, dto);
  }
}

type Fetch = typeof fetch;
/** Metadatos devueltos por el servicio: se aceptan solo si describen exactamente la imagen pedida. */
export function validPackage(id: string, p: unknown): p is Record<string, unknown> {
  if (!p || typeof p !== 'object') return false;
  const x = p as Record<string, unknown>;
  return x.id === id && x.image_url === `/offline/${id}.png` && typeof x.sha256 === 'string' && /^[0-9a-f]{64}$/.test(x.sha256)
    && Number.isSafeInteger(x.bytes) && (x.bytes as number) > 0 && (x.bytes as number) <= 25 * 1024 * 1024 && typeof x.acquired_at === 'string' && Array.isArray(x.bounds);
}

/** Corredor del worker: reclama con SKIP LOCKED y arrendamiento; la llamada al servicio va fuera de toda transacción. */
export class FieldImageryRunner {
  readonly runnerId = randomUUID();
  private timer: NodeJS.Timeout | null = null;
  constructor(private readonly db: Kysely<Database>, private readonly opts: { url?: string; fetch?: Fetch; leaseSeconds?: number; timeoutMs?: number; backoffMs?: number } = {}) {}

  async runOnce(): Promise<{ claimed: number; ready: number; failed: number; retried: number }> {
    const token = randomUUID();
    const lease = this.opts.leaseSeconds ?? 300;
    const claimed = await sql<{ id: string; organization_id: string; west: string; south: string; east: string; north: string; until_date: string | Date; attempts: number }>`
      UPDATE field_imagery_zones z SET status = 'RUNNING', attempts = z.attempts + 1, lease_token = ${token}, lease_until = now() + make_interval(secs => ${lease})
      WHERE z.id = (SELECT id FROM field_imagery_zones WHERE (status = 'QUEUED' OR (status = 'RUNNING' AND lease_until < now())) AND next_attempt_at <= now()
                    ORDER BY next_attempt_at FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING z.id, z.organization_id, z.west, z.south, z.east, z.north, z.until_date, z.attempts`.execute(this.db);
    if (!claimed.rows.length) return { claimed: 0, ready: 0, failed: 0, retried: 0 };
    const z = claimed.rows[0];
    let code: string; let pkg: Record<string, unknown> | null = null;
    try {
      const f = this.opts.fetch ?? fetch;
      const base = (this.opts.url ?? process.env.FIELD_IMAGERY_URL ?? 'http://127.0.0.1:8093').replace(/\/$/, '');
      const res = await f(`${base}/prepare`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(this.opts.timeoutMs ?? 180_000),
        body: JSON.stringify({ id: z.id, bbox: [Number(z.west), Number(z.south), Number(z.east), Number(z.north)], until: isoDate(z.until_date) }) });
      const body = await res.json().catch(() => ({})) as Record<string, unknown>;
      if (res.ok) { if (validPackage(z.id, body)) { code = 'READY'; pkg = body; } else code = 'PACKAGE_INVALID'; }
      else code = typeof body.error === 'string' && body.error in ZONE_ERRORS ? body.error : 'FAILED';
    } catch (error) {
      code = (error as Error)?.name === 'TimeoutError' ? 'TIMEOUT' : 'SERVICE_UNAVAILABLE';
    }
    const retry = code !== 'READY' && ZONE_ERRORS[code].retry && z.attempts < MAX_ATTEMPTS;
    const backoff = (this.opts.backoffMs ?? 60_000) * z.attempts;
    // Cierre con el token: si otro corredor recuperó la zona por arrendamiento vencido, este no escribe.
    await sql`UPDATE field_imagery_zones SET
        status = ${code === 'READY' ? 'READY' : retry ? 'QUEUED' : 'FAILED'},
        package = ${pkg ? JSON.stringify(pkg) : null}::jsonb,
        error_code = ${code === 'READY' ? null : code}, error_message = ${code === 'READY' ? null : ZONE_ERRORS[code].message + (retry ? ' Se reintentará automáticamente.' : '')},
        completed_at = ${code === 'READY' || !retry ? new Date() : null}, next_attempt_at = now() + make_interval(secs => ${retry ? backoff / 1000 : 0}),
        lease_token = NULL, lease_until = NULL, row_version = row_version + 1
      WHERE id = ${z.id} AND lease_token = ${token} AND status = 'RUNNING'`.execute(this.db);
    return { claimed: 1, ready: code === 'READY' ? 1 : 0, failed: code !== 'READY' && !retry ? 1 : 0, retried: retry ? 1 : 0 };
  }

  start(pollMs: number, onError: (e: unknown) => void) {
    let running = false;
    this.timer = setInterval(() => {
      if (running) return; running = true;
      void this.runOnce().catch(onError).finally(() => { running = false; });
    }, pollMs);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
