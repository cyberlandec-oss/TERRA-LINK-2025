import { Body, Controller, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Public, type AuthUser, type AuthedRequest } from '../auth/auth';
import { AuthorizationService } from '../authz/authorization.service';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { APP_CONFIG } from '../config';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { sha256, type DdContent } from '../dd/requirements';
import { qrSvg } from '../traceability/reference-qr';

// D-64 — Pasaporte de origen para el consumidor. Contrato: docs/decisiones/D-64-PASAPORTE-ORIGEN-CONSUMIDOR.md.
//
// TRES LADOS, TRES VÍAS
//   · Exportadora (miembros con `passport:manage` + `dd:read`): propone sobre una instantánea READY y APROBADA, elige bloques y puede retirar.
//   · Comprador europeo (cuenta externa con concesión vigente sobre ESA instantánea): ve la vista previa EXACTA, añade marca y producto y
//     aprueba (o rechaza). Sin su aprobación no se publica nada. Puede retirar en cualquier momento, aunque su concesión haya vencido.
//   · Consumidor (sin cuenta): lee SOLO el contenido congelado de un pasaporte PUBLICADO por su token. Nada más.
//
// LO QUE NUNCA SALE: identidad o documentos de productores, coordenadas, documentos, cantidades, precios, identificadores internos ni
// códigos de lote, entrega o expediente. La vista se construye por LISTA BLANCA de bloques, no recortando un objeto más amplio.

export const BLOQUES = ['REGION', 'REGION_CANTON', 'PRODUCERS', 'PLOTS_AREA', 'HARVEST', 'SATELLITE', 'RISK', 'PROCESS', 'SHIPMENT', 'EXPORTER'] as const;
export type Bloque = (typeof BLOQUES)[number];
export const TIPOS_PRODUCTO = ['CHOCOLATE', 'COCOA_BUTTER', 'COCOA_POWDER', 'COCOA_LIQUOR', 'COCOA_NIBS', 'COCOA_BEANS', 'OTHER'] as const;

/** Vista pública del pasaporte. Es lo único que el consumidor ve; todo lo que no está aquí no existe para él. */
export interface VistaPasaporte {
  schema: 'terra-link/passport/1';
  product: { name: string };
  origin: { countries: string[]; regions?: Array<{ province: string | null; canton?: string | null }>; producers?: number; plots?: number; area_ha?: string };
  harvest?: { start: string | null; end: string | null; precision: string; declared_deliveries: number; total_deliveries: number };
  satellite?: { provider: string; analysed_plots: number; total_plots: number; last_analysis_date: string | null; reviewed_by_person: true };
  risk?: { conclusion: 'NEGLIGIBLE'; human_review: true };
  process?: Array<{ step: 'FERMENTATION' | 'DRYING'; started: string | null; finished: string | null; final_moisture?: string | null }>;
  shipment?: { dispatch_month: string | null; destination_country: string };
  exporter?: { name: string };
  origin_message?: string;
  due_diligence: { approved_on: string; requirements_met: number; requirements_total: number };
  brand?: { brand_name: string; product_name: string; product_kind: string };
}

class ProponerDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty({ description: 'Instantánea READY y APROBADA del expediente.' }) @IsUUID() dd_snapshot_id!: string;
  @ApiProperty({ description: 'Concesión vigente del comprador sobre ESA instantánea: el comprador aprueba desde ella.' }) @IsUUID() grant_id!: string;
  @ApiProperty({ enum: BLOQUES, isArray: true, description: 'Bloques visibles. Producto, país y expediente aprobado se muestran siempre.' })
  @IsArray() @ArrayMaxSize(BLOQUES.length) @IsIn(BLOQUES as unknown as string[], { each: true }) blocks!: Bloque[];
  @ApiPropertyOptional({ description: 'Mensaje de origen de la exportadora (3–600). El comprador lo ve antes de aprobar.' })
  @IsOptional() @IsString() @Length(3, 600) origin_message?: string;
}

class VistaPreviaDto {
  @ApiProperty() @IsUUID() dd_snapshot_id!: string;
  @ApiProperty({ enum: BLOQUES, isArray: true }) @IsArray() @ArrayMaxSize(BLOQUES.length) @IsIn(BLOQUES as unknown as string[], { each: true }) blocks!: Bloque[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 600) origin_message?: string;
}

class AprobarDto {
  @ApiProperty({ description: 'Huella de la vista previa que el comprador revisó: si cambió, no se publica.' }) @Matches(/^[0-9a-f]{64}$/) expected_preview_hash!: string;
  @ApiProperty() @IsString() @Length(2, 120) brand_name!: string;
  @ApiProperty() @IsString() @Length(2, 160) product_name!: string;
  @ApiProperty({ enum: TIPOS_PRODUCTO }) @IsIn(TIPOS_PRODUCTO as unknown as string[]) product_kind!: string;
}

class MotivoDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

/** El comprador no ve correos de personas de la exportadora (ni el suyo, que ya conoce). */
const sinCorreos = <T extends Record<string, unknown>>(f: T) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'buyer_email' && k !== 'proposed_by_email'));

const dia = (v: unknown): string | null => (v ? new Date(v as string).toISOString().slice(0, 10) : null);

/** Límite de lecturas públicas por origen, EN MEMORIA y con la dirección resumida con sal efímera: no se guarda ni se registra ninguna IP. */
class LimitePublico {
  private readonly sal = randomBytes(16);
  private readonly ventanas = new Map<string, { inicio: number; n: number }>();
  constructor(private readonly max = 120, private readonly ms = 60_000) {}
  permitir(origen: string): boolean {
    const k = createHash('sha256').update(this.sal).update(origen).digest('base64url');
    const ahora = Date.now();
    if (this.ventanas.size > 20_000) for (const [c, v] of this.ventanas) if (ahora - v.inicio > this.ms) this.ventanas.delete(c);
    const v = this.ventanas.get(k);
    if (!v || ahora - v.inicio > this.ms) { this.ventanas.set(k, { inicio: ahora, n: 1 }); return true; }
    v.n += 1;
    return v.n <= this.max;
  }
}

@Injectable()
export class PassportsService {
  private readonly limite = new LimitePublico();
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: { webOrigin: string },
  ) {}

  enlace(token: string) { return `${this.config.webOrigin.replace(/\/+$/, '')}/p/${token}`; }

  // ------------------------------------------------------------------ construcción de la vista (lista blanca)
  private async instantaneaAprobada(org: string, snapshotId: string) {
    const sn = (await sql<{ id: string; readiness: string; content: DdContent; requirements: Array<{ status: string }>; case_number: string; snapshot_number: number; lot_code: string; aprobada: string | null; ultima: string | null }>`
      SELECT sn.id, sn.readiness, sn.content, sn.requirements, c.case_number, sn.snapshot_number, sn.content->'subject'->>'code' AS lot_code,
             (SELECT r.reviewed_at::text FROM dd_reviews r WHERE r.snapshot_id = sn.id AND r.action = 'APPROVE' ORDER BY r.reviewed_at DESC LIMIT 1) AS aprobada,
             (SELECT r.action FROM dd_reviews r WHERE r.snapshot_id = sn.id ORDER BY r.reviewed_at DESC, r.id DESC LIMIT 1) AS ultima
      FROM dd_snapshots sn JOIN dd_cases c ON c.id = sn.case_id
      WHERE sn.id = ${snapshotId} AND sn.organization_id = ${org}`.execute(this.db)).rows[0];
    if (!sn) throw notFound('La instantánea no existe en tu organización.');
    if (sn.readiness !== 'READY' || sn.ultima !== 'APPROVE' || !sn.aprobada) {
      throw new AppError(422, 'PASSPORT_SNAPSHOT_NOT_APPROVED', 'Solo un expediente preparado (READY) y APROBADO puede tener pasaporte de origen. Un expediente bloqueado o no apto no se publica.',
        [{ field: 'dd_snapshot_id', reason: `${sn.readiness} · ${sn.ultima ?? 'sin revisión'}` }]);
    }
    return sn;
  }

  async construir(org: string, snapshotId: string, blocks: Bloque[], mensaje?: string | null): Promise<{ vista: VistaPasaporte; caso: string; lote: string }> {
    const sn = await this.instantaneaAprobada(org, snapshotId);
    const c = sn.content;
    const b = new Set(blocks);
    const sinDatos: string[] = [];
    const plotIds = (c.plots ?? []).map((p) => p.plot_id);
    const versionIds = (c.plots ?? []).map((p) => p.version_id).filter((v): v is string => !!v);
    const paises = [...new Set((c.plots ?? []).map((p) => p.production_country?.country).filter((x): x is string => !!x))].sort();
    const vista: VistaPasaporte = {
      schema: 'terra-link/passport/1',
      product: { name: c.subject.product },
      origin: { countries: paises },
      due_diligence: { approved_on: dia(sn.aprobada)!, requirements_met: (sn.requirements ?? []).filter((r) => r.status === 'MET').length, requirements_total: (sn.requirements ?? []).length },
    };
    if (!paises.length) throw new AppError(422, 'PASSPORT_COUNTRY_UNKNOWN', 'El país de producción no está declarado en las parcelas de la instantánea.', []);

    if (b.has('REGION') || b.has('REGION_CANTON') || b.has('PRODUCERS')) {
      const filas = plotIds.length ? (await sql<{ province: string | null; canton: string | null; producer_id: string }>`
        SELECT COALESCE(p.province, pr.province) AS province, COALESCE(p.canton, pr.canton) AS canton, p.producer_id
        FROM plots p JOIN producers pr ON pr.id = p.producer_id AND pr.organization_id = p.organization_id
        WHERE p.organization_id = ${org} AND p.id = ANY(${plotIds}::uuid[])`.execute(this.db)).rows : [];
      if (b.has('REGION') || b.has('REGION_CANTON')) {
        const conCanton = b.has('REGION_CANTON');
        const claves = new Map<string, { province: string | null; canton?: string | null }>();
        for (const f of filas) {
          if (!f.province) continue;
          const r = conCanton ? { province: f.province, canton: f.canton } : { province: f.province };
          claves.set(JSON.stringify(r), r);
        }
        if (!claves.size) sinDatos.push('REGION');
        else vista.origin.regions = [...claves.values()].sort((x, y) => `${x.province}${x.canton ?? ''}`.localeCompare(`${y.province}${y.canton ?? ''}`));
      }
      if (b.has('PRODUCERS')) vista.origin.producers = new Set(filas.map((f) => f.producer_id)).size;
    }
    if (b.has('PLOTS_AREA')) {
      const area = versionIds.length ? (await sql<{ ha: string | null }>`
        SELECT round(sum(COALESCE(v.area_calculated_ha, v.area_declared_ha))::numeric, 1)::text AS ha
        FROM plot_versions v WHERE v.organization_id = ${org} AND v.id = ANY(${versionIds}::uuid[])`.execute(this.db)).rows[0]?.ha : null;
      vista.origin.plots = plotIds.length;
      if (area) vista.origin.area_ha = area;
    }
    if (b.has('HARVEST')) {
      const declaradas = (c.deliveries ?? []).filter((d) => d.harvest && d.harvest.precision !== 'UNKNOWN' && d.harvest.start);
      if (!declaradas.length) sinDatos.push('HARVEST');
      else {
        const inicios = declaradas.map((d) => d.harvest!.start!).sort();
        const fines = declaradas.map((d) => d.harvest!.end ?? d.harvest!.start!).sort();
        const precision = declaradas.every((d) => d.harvest!.precision === 'DAY') ? 'DAY' : 'MONTH';
        vista.harvest = { start: inicios[0], end: fines[fines.length - 1], precision, declared_deliveries: declaradas.length, total_deliveries: (c.deliveries ?? []).length };
      }
    }
    if (b.has('SATELLITE')) {
      const sat = c.profiles?.satellite_analysis;
      const suficientes = (sat?.analyses ?? []).filter((a) => !a.is_synthetic && a.sufficiency?.sufficiency === 'SUFFICIENT');
      const parcelas = new Set(suficientes.map((a) => a.plot_version_id));
      if (!parcelas.size) sinDatos.push('SATELLITE');
      else {
        const prov = suficientes[0].provider_code;
        const nombre = (await this.db.selectFrom('satellite_providers').select('name').where('code', '=', prov).executeTakeFirst())?.name ?? prov;
        const fechas = suficientes.map((a) => a.analysis_date).filter((x): x is string => !!x).sort();
        vista.satellite = { provider: nombre, analysed_plots: parcelas.size, total_plots: plotIds.length, last_analysis_date: dia(fechas[fechas.length - 1]), reviewed_by_person: true };
      }
    }
    if (b.has('RISK')) {
      const rc = c.risk?.conclusion_record;
      if (rc?.result === 'NEGLIGIBLE' && rc.valid) vista.risk = { conclusion: 'NEGLIGIBLE', human_review: true };
      else sinDatos.push('RISK');
    }
    if (b.has('PROCESS')) {
      // Procesos que produjeron el lote o cualquiera de sus antecesores (genealogía por aristas), solo cerrados.
      const pasos = (await sql<{ process_type: 'FERMENTATION' | 'DRYING'; started_at: string | null; closed_at: string | null; moisture_value: string | null; moisture_unit: string | null }>`
        WITH RECURSIVE ant(id) AS (
          SELECT ${c.subject.id}::uuid
          UNION SELECT e.parent_lot_id FROM lot_edges e JOIN ant a ON e.child_lot_id = a.id WHERE e.organization_id = ${org})
        SELECT DISTINCT r.id, r.closed_at AS orden, r.process_type, r.started_at::text AS started_at, r.closed_at::text AS closed_at,
               r.moisture_value::text AS moisture_value, r.moisture_unit
        FROM process_runs r JOIN process_outputs o ON o.run_id = r.id AND o.organization_id = r.organization_id
        WHERE r.organization_id = ${org} AND r.status = 'CLOSED' AND o.lot_id IN (SELECT id FROM ant)
        ORDER BY orden`.execute(this.db)).rows;
      if (!pasos.length) sinDatos.push('PROCESS');
      else vista.process = pasos.map((p) => ({ step: p.process_type, started: dia(p.started_at), finished: dia(p.closed_at),
        ...(p.process_type === 'DRYING' ? { final_moisture: p.moisture_value ? `${Number(p.moisture_value).toFixed(1)} ${p.moisture_unit ?? '%'}` : null } : {}) }));
    }
    if (b.has('SHIPMENT')) {
      const link = (c.shipment_links ?? [])[0];
      const s = link ? await this.db.selectFrom('shipments').select(['destination_country', 'dispatch_at', 'status']).where('id', '=', link.shipment_id).where('organization_id', '=', org).executeTakeFirst() : undefined;
      if (!s) sinDatos.push('SHIPMENT');
      else vista.shipment = { destination_country: s.destination_country, dispatch_month: s.status === 'DISPATCHED' && s.dispatch_at ? new Date(s.dispatch_at as unknown as string).toISOString().slice(0, 7) : null };
    }
    if (b.has('EXPORTER')) {
      const o = await this.db.selectFrom('organizations').select('name').where('id', '=', org).executeTakeFirstOrThrow();
      vista.exporter = { name: o.name };
    }
    if (mensaje && mensaje.trim()) vista.origin_message = mensaje.trim();
    if (sinDatos.length) {
      throw new AppError(422, 'PASSPORT_BLOCK_WITHOUT_DATA', 'Algunos bloques elegidos no tienen datos en este expediente. Quítalos: el pasaporte no muestra secciones vacías ni inventa datos.',
        sinDatos.map((x) => ({ field: 'blocks', reason: x })));
    }
    return { vista, caso: sn.case_number, lote: sn.lot_code };
  }

  // ------------------------------------------------------------------ lado de la EXPORTADORA
  async vistaPrevia(user: AuthUser, orgId: string, dto: VistaPreviaDto) {
    await this.requireGestion(user, orgId, false);
    const { vista } = await this.construir(orgId, dto.dd_snapshot_id, dto.blocks, dto.origin_message);
    return { preview: vista, preview_hash: sha256(vista),
      note: 'Vista previa de lo que verá el consumidor, sin marca ni producto (los añade el comprador al aprobar). No es una certificación ni una DDS.' };
  }

  private async requireGestion(user: AuthUser, orgId: string, mutation: boolean) {
    const ctx = await this.authz.require(user, orgId, 'passport:manage', { mutation });
    if (!ctx.permissions.includes('dd:read')) throw forbidden('PASSPORT_REQUIRES_DD_READ', 'Proponer un pasaporte exige poder leer el expediente de diligencia.');
    return ctx;
  }

  async candidatos(user: AuthUser, orgId: string) {
    await this.requireGestion(user, orgId, false);
    const filas = (await sql<{ snapshot_id: string; case_number: string; snapshot_number: number; lot_code: string; product: string; grant_id: string; grantee_email: string; expires_at: string }>`
      SELECT sn.id AS snapshot_id, c.case_number, sn.snapshot_number, sn.content->'subject'->>'code' AS lot_code, sn.content->'subject'->>'product' AS product,
             g.id AS grant_id, u.email AS grantee_email, g.expires_at::text
      FROM dd_snapshots sn JOIN dd_cases c ON c.id = sn.case_id
      JOIN access_grants g ON g.organization_id = sn.organization_id AND g.resource_type = 'DD_SNAPSHOT' AND g.resource_id = sn.id
           AND g.revoked_at IS NULL AND g.expires_at > now() AND g.can_read
      JOIN users u ON u.id = g.grantee_user_id AND u.status = 'ACTIVE'
      WHERE sn.organization_id = ${orgId} AND sn.readiness = 'READY'
        AND (SELECT r.action FROM dd_reviews r WHERE r.snapshot_id = sn.id ORDER BY r.reviewed_at DESC, r.id DESC LIMIT 1) = 'APPROVE'
      ORDER BY sn.captured_at DESC`.execute(this.db)).rows;
    const porInstantanea = new Map<string, { snapshot_id: string; case_number: string; snapshot_number: number; lot_code: string; product: string; buyers: Array<{ grant_id: string; grantee_email: string; expires_at: string }> }>();
    for (const f of filas) {
      const e = porInstantanea.get(f.snapshot_id) ?? { snapshot_id: f.snapshot_id, case_number: f.case_number, snapshot_number: f.snapshot_number, lot_code: f.lot_code, product: f.product, buyers: [] };
      e.buyers.push({ grant_id: f.grant_id, grantee_email: f.grantee_email, expires_at: f.expires_at });
      porInstantanea.set(f.snapshot_id, e);
    }
    return { candidates: [...porInstantanea.values()], blocks: BLOQUES,
      note: 'Solo expedientes READY y APROBADOS con un comprador que tenga concesión vigente sobre esa instantánea: es quien aprueba la publicación.' };
  }

  async proponer(user: AuthUser, orgId: string, dto: ProponerDto, requestId?: string) {
    const ctx = await this.requireGestion(user, orgId, true);
    const previa = await this.db.selectFrom('consumer_passports').select(['id', 'organization_id']).where('operation_id', '=', dto.operation_id).executeTakeFirst();
    if (previa) {
      if (previa.organization_id !== ctx.organizationId) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó.');
      return { passport: await this.detalleOrg(orgId, previa.id) };
    }
    const g = await this.db.selectFrom('access_grants').selectAll().where('id', '=', dto.grant_id).where('organization_id', '=', orgId).executeTakeFirst();
    if (!g || g.resource_type !== 'DD_SNAPSHOT' || g.resource_id !== dto.dd_snapshot_id || g.revoked_at || !g.can_read
        || new Date(g.expires_at as unknown as string).getTime() <= Date.now()) {
      throw new AppError(422, 'PASSPORT_GRANT_INVALID', 'El comprador necesita una concesión VIGENTE de lectura sobre esa misma instantánea: es desde ella donde revisa y aprueba la publicación.',
        [{ field: 'grant_id', reason: 'no vigente o de otro recurso' }]);
    }
    const { vista } = await this.construir(orgId, dto.dd_snapshot_id, dto.blocks, dto.origin_message);
    const id = randomUUID();
    const token = randomBytes(12).toString('base64url');
    await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`passport-code:${orgId}`}))`.execute(trx);
      const anio = new Date().getUTCFullYear();
      const n = Number((await sql<{ n: string }>`SELECT count(*) AS n FROM consumer_passports WHERE organization_id = ${orgId} AND passport_code LIKE ${`PAS-${anio}-%`}`.execute(trx)).rows[0].n) + 1;
      await trx.insertInto('consumer_passports').values({
        id, organization_id: orgId, passport_code: `PAS-${anio}-${String(n).padStart(5, '0')}`, token, dd_snapshot_id: dto.dd_snapshot_id, grant_id: g.id,
        buyer_user_id: g.grantee_user_id, status: 'PENDING_BUYER', blocks: JSON.stringify([...new Set(dto.blocks)].sort()), origin_message: dto.origin_message?.trim() || null,
        preview: JSON.stringify(vista), preview_hash: sha256(vista), proposed_by: user.id, operation_id: dto.operation_id,
      } as never).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'passport.propose', entityType: 'consumer_passport', entityId: id, requestId, result: 'SUCCESS',
        after: { dd_snapshot_id: dto.dd_snapshot_id, grant_id: g.id, blocks: dto.blocks, preview_hash: sha256(vista) } });
    });
    return { passport: await this.detalleOrg(orgId, id) };
  }

  private async filas(where: { org?: string; buyer?: string; id?: string }) {
    return (await sql<Record<string, unknown> & { id: string; token: string; status: string; content: VistaPasaporte | null; preview: VistaPasaporte }>`
      SELECT p.id, p.organization_id, o.name AS organization, p.passport_code, p.token, p.status, p.blocks, p.origin_message, p.preview, p.preview_hash,
             p.brand_name, p.product_name, p.product_kind, p.content, p.content_hash, p.proposed_at, p.buyer_decided_at, p.buyer_reason, p.published_at,
             p.withdrawn_side, p.withdrawn_at, p.withdrawn_reason, p.dd_snapshot_id, c.case_number, sn.snapshot_number, sn.content->'subject'->>'code' AS lot_code,
             bu.email AS buyer_email, pu.email AS proposed_by_email,
             (SELECT COALESCE(sum(v.views), 0)::int FROM consumer_passport_views v WHERE v.passport_id = p.id) AS views_total,
             (SELECT COALESCE(json_agg(json_build_object('day', v.day, 'views', v.views) ORDER BY v.day DESC), '[]'::json)
                FROM (SELECT * FROM consumer_passport_views v WHERE v.passport_id = p.id ORDER BY v.day DESC LIMIT 30) v) AS views_by_day
      FROM consumer_passports p JOIN organizations o ON o.id = p.organization_id
      JOIN dd_snapshots sn ON sn.id = p.dd_snapshot_id JOIN dd_cases c ON c.id = sn.case_id
      JOIN users bu ON bu.id = p.buyer_user_id JOIN users pu ON pu.id = p.proposed_by
      WHERE ${where.org ? sql`p.organization_id = ${where.org}` : sql`true`} AND ${where.buyer ? sql`p.buyer_user_id = ${where.buyer}` : sql`true`}
        AND ${where.id ? sql`p.id = ${where.id}` : sql`true`}
      ORDER BY p.proposed_at DESC`.execute(this.db)).rows;
  }

  private publico(f: { token: string; status: string; content: unknown }) {
    return f.status === 'PUBLISHED' || (f.status === 'WITHDRAWN' && f.content) ? { public_url: this.enlace(f.token) } : { public_url: null };
  }

  private async detalleOrg(orgId: string, id: string) {
    const f = (await this.filas({ org: orgId, id }))[0];
    if (!f) throw notFound('El pasaporte no existe en tu organización.');
    return { ...f, ...this.publico(f) };
  }

  async listarOrg(user: AuthUser, orgId: string) {
    await this.authz.require(user, orgId, 'passport:read', { mutation: false });
    return { passports: (await this.filas({ org: orgId })).map((f) => ({ ...f, ...this.publico(f) })) };
  }

  async verOrg(user: AuthUser, orgId: string, id: string) {
    await this.authz.require(user, orgId, 'passport:read', { mutation: false });
    return { passport: await this.detalleOrg(orgId, id) };
  }

  async retirarOrg(user: AuthUser, orgId: string, id: string, dto: MotivoDto, requestId?: string) {
    await this.requireGestion(user, orgId, true);
    await this.retirar(id, user, 'EXPORTER', dto.reason, requestId, orgId);
    return { passport: await this.detalleOrg(orgId, id) };
  }

  async qrOrg(user: AuthUser, orgId: string, id: string) {
    await this.authz.require(user, orgId, 'passport:read', { mutation: false });
    const f = await this.db.selectFrom('consumer_passports').select(['token', 'status']).where('organization_id', '=', orgId).where('id', '=', id).executeTakeFirst();
    if (!f) throw notFound('El pasaporte no existe en tu organización.');
    return this.qrDe(f);
  }

  private qrDe(f: { token: string; status: string }) {
    if (f.status !== 'PUBLISHED') throw new AppError(409, 'PASSPORT_NOT_PUBLISHED', 'El QR del empaque solo se emite para un pasaporte PUBLICADO (aprobado por la exportadora y por el comprador).', []);
    return qrSvg(this.enlace(f.token));
  }

  private async retirar(id: string, user: AuthUser, lado: 'EXPORTER' | 'BUYER', motivo: string, requestId: string | undefined, orgId?: string) {
    await this.db.transaction().execute(async (trx) => {
      let q = trx.selectFrom('consumer_passports').select(['id', 'organization_id', 'status', 'buyer_user_id']).where('id', '=', id);
      q = lado === 'EXPORTER' ? q.where('organization_id', '=', orgId!) : q.where('buyer_user_id', '=', user.id);
      const p = await q.forUpdate().executeTakeFirst();
      if (!p) throw notFound('No hay ningún pasaporte con ese identificador a tu alcance.');
      if (p.status === 'WITHDRAWN') return; // retirar dos veces no es un error
      if (p.status === 'REJECTED') throw conflict('PASSPORT_CLOSED', 'Ese pasaporte fue rechazado; no hay nada que retirar.');
      await trx.updateTable('consumer_passports').set({ status: 'WITHDRAWN', withdrawn_by: user.id, withdrawn_side: lado, withdrawn_at: new Date(), withdrawn_reason: motivo.trim() } as never)
        .where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: p.organization_id, actorUserId: user.id, action: 'passport.withdraw', entityType: 'consumer_passport', entityId: id, requestId, result: 'SUCCESS',
        after: { side: lado, previous_status: p.status, reason: motivo.trim() } });
    });
  }

  // ------------------------------------------------------------------ lado del COMPRADOR (cuenta externa)
  private async delComprador(user: AuthUser, id: string) {
    const cuenta = await this.db.selectFrom('users').select('status').where('id', '=', user.id).executeTakeFirst();
    if (!cuenta || cuenta.status !== 'ACTIVE') throw notFound('No hay ningún pasaporte con ese identificador a tu alcance.');
    const f = (await this.filas({ buyer: user.id, id }))[0];
    if (!f) throw notFound('No hay ningún pasaporte con ese identificador a tu alcance.');
    return f;
  }

  async listarComprador(user: AuthUser) {
    return { passports: (await this.filas({ buyer: user.id })).map((f) => ({ ...sinCorreos(f), ...this.publico(f) })), note: 'Pasaportes que una organización exportadora te propuso. Nada se publica sin tu aprobación, y puedes retirar uno publicado en cualquier momento.' };
  }

  async verComprador(user: AuthUser, id: string) {
    const f = await this.delComprador(user, id);
    return { passport: { ...sinCorreos(f), ...this.publico(f) } };
  }

  async aprobar(user: AuthUser, id: string, dto: AprobarDto, requestId?: string) {
    await this.delComprador(user, id);
    await this.db.transaction().execute(async (trx) => {
      const p = await trx.selectFrom('consumer_passports').selectAll().where('id', '=', id).where('buyer_user_id', '=', user.id).forUpdate().executeTakeFirst();
      if (!p) throw notFound('No hay ningún pasaporte con ese identificador a tu alcance.');
      if (p.status !== 'PENDING_BUYER') throw conflict('PASSPORT_NOT_PENDING', 'Ese pasaporte ya no espera tu aprobación.');
      // La concesión desde la que se revisa debe seguir vigente al aprobar: sin ella, el comprador ya no puede ver el expediente.
      const g = await trx.selectFrom('access_grants').select(['revoked_at', 'expires_at', 'can_read']).where('id', '=', p.grant_id).where('grantee_user_id', '=', user.id).executeTakeFirst();
      if (!g || g.revoked_at || !g.can_read || new Date(g.expires_at as unknown as string).getTime() <= Date.now()) {
        throw new AppError(422, 'PASSPORT_GRANT_INVALID', 'Tu concesión sobre ese expediente ya no está vigente. Pide a la exportadora que la renueve antes de aprobar.', []);
      }
      if (p.preview_hash !== dto.expected_preview_hash) throw conflict('PASSPORT_PREVIEW_CHANGED', 'La vista previa no coincide con la que revisaste. Vuelve a abrirla antes de aprobar.');
      const contenido: VistaPasaporte = { ...(p.preview as VistaPasaporte), brand: { brand_name: dto.brand_name.trim(), product_name: dto.product_name.trim(), product_kind: dto.product_kind } };
      const huella = sha256(contenido);
      await trx.updateTable('consumer_passports').set({
        status: 'PUBLISHED', brand_name: dto.brand_name.trim(), product_name: dto.product_name.trim(), product_kind: dto.product_kind,
        content: JSON.stringify(contenido), content_hash: huella, buyer_decided_at: new Date(), published_at: new Date(),
      } as never).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: p.organization_id, actorUserId: user.id, action: 'passport.publish', entityType: 'consumer_passport', entityId: id, requestId, result: 'SUCCESS',
        after: { content_hash: huella, brand_name: dto.brand_name.trim(), product_name: dto.product_name.trim(), product_kind: dto.product_kind } });
    });
    return this.verComprador(user, id);
  }

  async rechazar(user: AuthUser, id: string, dto: MotivoDto, requestId?: string) {
    await this.delComprador(user, id);
    await this.db.transaction().execute(async (trx) => {
      const p = await trx.selectFrom('consumer_passports').select(['organization_id', 'status']).where('id', '=', id).where('buyer_user_id', '=', user.id).forUpdate().executeTakeFirst();
      if (!p) throw notFound('No hay ningún pasaporte con ese identificador a tu alcance.');
      if (p.status !== 'PENDING_BUYER') throw conflict('PASSPORT_NOT_PENDING', 'Ese pasaporte ya no espera tu aprobación.');
      await trx.updateTable('consumer_passports').set({ status: 'REJECTED', buyer_decided_at: new Date(), buyer_reason: dto.reason.trim() } as never).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: p.organization_id, actorUserId: user.id, action: 'passport.reject', entityType: 'consumer_passport', entityId: id, requestId, result: 'SUCCESS', after: { reason: dto.reason.trim() } });
    });
    return this.verComprador(user, id);
  }

  async retirarComprador(user: AuthUser, id: string, dto: MotivoDto, requestId?: string) {
    await this.delComprador(user, id);
    await this.retirar(id, user, 'BUYER', dto.reason, requestId);
    return this.verComprador(user, id);
  }

  async qrComprador(user: AuthUser, id: string) {
    const f = await this.delComprador(user, id);
    return this.qrDe(f);
  }

  // ------------------------------------------------------------------ lado PÚBLICO (consumidor, sin cuenta)
  async leerPublico(token: string, origen: string) {
    if (!this.limite.permitir(origen)) throw new AppError(429, 'RATE_LIMITED', 'Demasiadas consultas seguidas. Inténtalo de nuevo en un minuto.', []);
    const opaca = notFound('No hay ningún pasaporte publicado con ese código.');
    if (!/^[A-Za-z0-9_-]{16}$/.test(token)) throw opaca;
    const p = (await sql<{ id: string; passport_code: string; status: string; content: VistaPasaporte | null; content_hash: string | null; published_at: string | null; withdrawn_at: string | null; withdrawn_side: string | null }>`
      SELECT id, passport_code, status, content, content_hash, published_at::text, withdrawn_at::text, withdrawn_side FROM consumer_passports WHERE token = ${token}`.execute(this.db)).rows[0];
    // Un borrador, uno rechazado o uno retirado antes de publicarse NO existen para el público: misma respuesta que uno inventado.
    if (!p || !p.content) throw opaca;
    if (p.status === 'WITHDRAWN') {
      return { status: 'WITHDRAWN' as const, passport_code: p.passport_code, withdrawn_at: p.withdrawn_at,
        note: 'Este pasaporte de origen fue retirado por una de las partes que lo autorizaron. Su contenido ya no se muestra.' };
    }
    await sql`INSERT INTO consumer_passport_views (passport_id, day, views) VALUES (${p.id}, current_date, 1)
      ON CONFLICT (passport_id, day) DO UPDATE SET views = consumer_passport_views.views + 1`.execute(this.db);
    return { status: 'PUBLISHED' as const, passport_code: p.passport_code, published_at: p.published_at, content: p.content, content_hash: p.content_hash,
      note: 'Información aportada por la organización exportadora y autorizada por la marca. Terra Link la conserva sin cambios desde su publicación. No es una certificación ni la declaración de diligencia debida (DDS) que el operador presenta ante la UE.' };
  }
}

const svg = (res: Response, cuerpo: string, nombre: string) => {
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  return cuerpo;
};

@ApiTags('Pasaporte de origen')
@Controller('api/v1/organizations/:orgId/passports')
export class PassportsController {
  constructor(private readonly service: PassportsService) {}

  @Get()
  @ApiOperation({ summary: 'Pasaportes de origen de la organización (D-64)' })
  listar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string) { return this.service.listarOrg(u, o); }

  @Get('candidates')
  @ApiOperation({ summary: 'Expedientes que pueden tener pasaporte (READY + APROBADO + comprador con concesión vigente)' })
  candidatos(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string) { return this.service.candidatos(u, o); }

  @Post('preview')
  @ApiOperation({ summary: 'Vista previa EXACTA de lo que verá el consumidor, sin guardar nada', description: 'Lista blanca de bloques. Nunca incluye productores por nombre, coordenadas, documentos, cantidades ni precios.' })
  vistaPrevia(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Body() dto: VistaPreviaDto) { return this.service.vistaPrevia(u, o, dto); }

  @Post()
  @ApiOperation({ summary: 'Proponer un pasaporte al comprador (queda pendiente de su aprobación)' })
  proponer(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Body() dto: ProponerDto, @Req() req: AuthedRequest) { return this.service.proponer(u, o, dto, req.requestId); }

  @Get(':id')
  ver(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string) { return this.service.verOrg(u, o, id); }

  @Get(':id/qr.svg')
  @ApiOperation({ summary: 'QR del empaque (solo pasaportes publicados)' })
  async qr(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return svg(res, await this.service.qrOrg(u, o, id), 'pasaporte-qr.svg');
  }

  @Post(':id/withdraw')
  @ApiOperation({ summary: 'Retirar el pasaporte (la página pública deja de mostrar el contenido)' })
  retirar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @Req() req: AuthedRequest) {
    return this.service.retirarOrg(u, o, id, dto, req.requestId);
  }
}

@ApiTags('Pasaporte de origen')
@Controller('api/v1/buyer-passports')
export class BuyerPassportsController {
  constructor(private readonly service: PassportsService) {}

  @Get()
  @ApiOperation({ summary: 'Pasaportes que una exportadora me propuso (comprador)' })
  listar(@CurrentUser() u: AuthUser) { return this.service.listarComprador(u); }

  @Get(':id')
  ver(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.verComprador(u, id); }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Aprobar y publicar, con marca y producto', description: 'Exige la huella de la vista previa revisada y la concesión vigente. Congela el contenido con su huella.' })
  aprobar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AprobarDto, @Req() req: AuthedRequest) { return this.service.aprobar(u, id, dto, req.requestId); }

  @Post(':id/reject')
  rechazar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @Req() req: AuthedRequest) { return this.service.rechazar(u, id, dto, req.requestId); }

  @Post(':id/withdraw')
  @ApiOperation({ summary: 'Retirar un pasaporte publicado (el comprador puede hacerlo siempre)' })
  retirar(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MotivoDto, @Req() req: AuthedRequest) { return this.service.retirarComprador(u, id, dto, req.requestId); }

  @Get(':id/qr.svg')
  @ApiOperation({ summary: 'QR del empaque para la marca (solo pasaportes publicados)' })
  async qr(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    return svg(res, await this.service.qrComprador(u, id), 'pasaporte-qr.svg');
  }
}

@ApiTags('Pasaporte de origen')
@Controller('api/v1/public/passports')
export class PublicPassportsController {
  constructor(private readonly service: PassportsService) {}

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'Pasaporte de origen PUBLICADO, para el consumidor (sin cuenta)',
    description: 'Devuelve solo el contenido congelado que aprobaron la exportadora y la marca. Uno inexistente, en borrador o rechazado responde 404. Cuenta la lectura por día, sin IP ni cookies.' })
  leer(@Param('token') token: string, @Req() req: Request) {
    return this.service.leerPublico(token, req.ip ?? 'desconocido');
  }
}
