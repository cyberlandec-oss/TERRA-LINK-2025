import { Body, Controller, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Min, ValidateNested } from 'class-validator';
import { randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { AuthorizationService, type TenantContext } from '../authz/authorization.service';
import { AuditService } from '../audit/audit.service';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { listaLegalDeOrganizacion } from './legal-profile';

// D-58 §3 (A2) — LISTA DE VERIFICACIÓN LEGAL CONFIGURABLE por la organización.
//
// La organización arma su propia lista (desde una plantilla ORIENTATIVA para Ecuador o desde una versión suya anterior), la edita como
// borrador y la PUBLICA. Publicar escribe una versión INMUTABLE en el catálogo de perfiles (código ORG-…), que luego se adopta y se usa
// en las evaluaciones por parcela y en el expediente (`LEGAL_PROFILE`). Publicarla es la revisión del PROPIO cliente: no es una revisión
// jurídica externa y la lista no acredita cumplimiento legal.
//
// Permisos reutilizados: `traceability:read_catalog` para leer; `risk:approve_rules` (ORG_ADMIN) para crear, editar, publicar y adoptar,
// la misma facultad que ya adopta perfiles y catálogos de riesgo.

export const MATERIAS = ['TENURE', 'LAND_USE', 'ENVIRONMENT', 'LABOUR', 'HUMAN_RIGHTS', 'FPIC', 'TAX', 'CUSTOMS', 'ANTICORRUPTION'] as const;
type Materia = typeof MATERIAS[number];

export interface ItemLista {
  code: string; matter: Materia; subject: string; applicability_condition: string; evidence_required: string; reference: string | null;
}

const AVISO_PLANTILLA = 'Plantilla ORIENTATIVA basada en las familias documentales de las guías EUDR del cacao en Ecuador (docs/contexto, §5.3). '
  + 'No es una lista obligatoria ni verifica la vigencia o la aplicabilidad de cada documento: la organización la revisa, la adapta y decide.';

/** Plantillas orientativas para Ecuador. Texto de partida: no son derecho aprobado ni requisitos uniformes. */
export const PLANTILLAS: Array<{ code: string; title: string; description: string; items: ItemLista[] }> = [
  {
    code: 'EC-CACAO-PARCELA', title: 'Cacao en Ecuador: parcela y productor (orientativa)',
    description: 'Siete aspectos que suelen documentarse para el origen del cacao: tenencia, uso del suelo, ambiente, trabajo, trabajo infantil, derechos de terceros y tributación.',
    items: [
      { code: 'TENENCIA-USO', matter: 'TENURE', subject: 'Productor o persona que usa la parcela', applicability_condition: 'Siempre que la parcela sea origen de cacao del lote.', evidence_required: 'Título, contrato, autorización, adjudicación u otro soporte del derecho de uso de la parcela. No exigir ser propietario como única posibilidad.', reference: null },
      { code: 'USO-SUELO', matter: 'LAND_USE', subject: 'Parcela', applicability_condition: 'Siempre: la ubicación de la parcela puede coincidir con áreas protegidas, bosques protectores u otras restricciones.', evidence_required: 'Consulta oficial de la ubicación (por ejemplo, un certificado de intersección con áreas protegidas) o la autorización que corresponda.', reference: null },
      { code: 'AMBIENTE', matter: 'ENVIRONMENT', subject: 'Productor u operador de la actividad', applicability_condition: 'Si la actividad, su tamaño o la localización exigen un permiso, registro o gestión ambiental.', evidence_required: 'Permiso, registro o gestión ambiental pertinente al caso. No universalizar un permiso para todas las parcelas.', reference: null },
      { code: 'TRABAJO', matter: 'LABOUR', subject: 'Productor como empleador', applicability_condition: 'Si en la parcela trabajan personas distintas del núcleo familiar.', evidence_required: 'Soportes laborales que correspondan al tipo de trabajo (contratos, afiliación). No equiparar trabajo familiar, socio, autónomo y dependiente.', reference: null },
      { code: 'TRABAJO-INFANTIL', matter: 'HUMAN_RIGHTS', subject: 'Productor', applicability_condition: 'Siempre.', evidence_required: 'Declaración del productor y observación de campo sobre la ausencia de trabajo infantil peligroso.', reference: null },
      { code: 'DERECHOS-TERCEROS', matter: 'FPIC', subject: 'Productor u organización', applicability_condition: 'Si hay comunidades, pueblos o titulares de derechos colectivos sobre la zona, o un conflicto declarado.', evidence_required: 'Acuerdos, actas o comunicaciones relacionadas con la situación declarada, con sus titulares y alcance.', reference: null },
      { code: 'TRIBUTARIO', matter: 'TAX', subject: 'Productor', applicability_condition: 'Si el productor vende como actor con obligación tributaria.', evidence_required: 'Registro tributario (por ejemplo, RUC) y comprobantes de venta que correspondan.', reference: null },
    ],
  },
  {
    code: 'EC-MINIMA', title: 'Lista mínima de partida (orientativa)',
    description: 'Tres aspectos para empezar: tenencia, uso del suelo y trabajo. Pensada para ampliarse.',
    items: [
      { code: 'TENENCIA-USO', matter: 'TENURE', subject: 'Productor o persona que usa la parcela', applicability_condition: 'Siempre que la parcela sea origen de cacao del lote.', evidence_required: 'Soporte del derecho de uso de la parcela (título, contrato, autorización u otro).', reference: null },
      { code: 'USO-SUELO', matter: 'LAND_USE', subject: 'Parcela', applicability_condition: 'Siempre.', evidence_required: 'Consulta oficial de la ubicación frente a áreas protegidas o la autorización que corresponda.', reference: null },
      { code: 'TRABAJO', matter: 'LABOUR', subject: 'Productor como empleador', applicability_condition: 'Si trabajan personas distintas del núcleo familiar.', evidence_required: 'Soportes laborales que correspondan al tipo de trabajo.', reference: null },
    ],
  },
];

class ItemDto implements ItemLista {
  @ApiProperty({ description: 'Código del punto (MAYÚSCULAS, números y guiones)' }) @IsString() @Matches(/^[A-Z][A-Z0-9_-]{2,59}$/) code!: string;
  @ApiProperty({ enum: MATERIAS }) @IsIn(MATERIAS as unknown as string[]) matter!: Materia;
  @ApiProperty({ description: 'A quién se dirige' }) @IsString() @Length(3, 300) subject!: string;
  @ApiProperty({ description: 'Cuándo aplica' }) @IsString() @Length(3, 1000) applicability_condition!: string;
  @ApiProperty({ description: 'Qué evidencia se pide' }) @IsString() @Length(3, 1000) evidence_required!: string;
  @ApiPropertyOptional({ nullable: true, description: 'Referencia normativa orientativa (texto libre)' }) @IsOptional() @IsString() @Length(0, 300) reference!: string | null;
}
class CrearDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty() @IsString() @Length(3, 200) title!: string;
  @ApiPropertyOptional({ description: 'Plantilla orientativa de partida' }) @IsOptional() @IsString() template_code?: string;
  @ApiPropertyOptional({ description: 'Versión propia publicada de la que parte (para una versión nueva)' }) @IsOptional() @IsString() from_version?: string;
}
class EditarDto {
  @ApiProperty() @IsInt() @Min(1) expected_revision!: number;
  @ApiProperty() @IsString() @Length(3, 200) title!: string;
  @ApiProperty({ description: 'Qué cubre y qué no cubre la lista' }) @IsString() @Length(10, 2000) scope_note!: string;
  @ApiProperty({ type: [ItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => ItemDto) items!: ItemDto[];
}
class PublicarDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty() @IsInt() @Min(1) expected_revision!: number;
  @ApiProperty({ enum: ['COMPLETE', 'PARTIAL'], description: 'COMPLETE: la organización declara que la lista cubre lo que exige. PARTIAL: faltan materias' }) @IsIn(['COMPLETE', 'PARTIAL']) scope!: 'COMPLETE' | 'PARTIAL';
  @ApiPropertyOptional({ enum: MATERIAS, isArray: true, description: 'Materias pendientes (solo con PARTIAL)' }) @IsOptional() @IsArray() @IsIn(MATERIAS as unknown as string[], { each: true }) pending_matters?: Materia[];
  @ApiProperty({ description: 'Motivo de la publicación' }) @IsString() @Length(3, 500) reason!: string;
  @ApiProperty({ description: 'Adoptarla en la misma operación' }) @IsBoolean() adopt!: boolean;
}
class DescartarDto { @ApiProperty() @IsInt() @Min(1) expected_revision!: number }

type Db = Kysely<Database>;

@Injectable()
export class LegalChecklistsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly authz: AuthorizationService, private readonly audit: AuditService) {}

  private async ctx(user: AuthUser, orgId: string, permiso: string, mutation: boolean): Promise<TenantContext> {
    const ctx = await this.authz.tenantContext(user, orgId);
    if (!ctx) throw notFound();
    if (!(ctx.permissions as string[]).includes(permiso)) throw forbidden();
    if (mutation && ctx.organizationStatus !== 'ACTIVE') throw forbidden('ORGANIZATION_SUSPENDED', 'La organización está suspendida; no admite nuevas operaciones.');
    return ctx;
  }

  plantillas(user: AuthUser, orgId: string) {
    return this.ctx(user, orgId, 'traceability:read_catalog', false).then(() => ({ notice: AVISO_PLANTILLA, templates: PLANTILLAS }));
  }

  async listar(user: AuthUser, orgId: string) {
    const ctx = await this.ctx(user, orgId, 'traceability:read_catalog', false);
    const borradores = await this.db.selectFrom('legal_checklist_drafts').selectAll()
      .where('organization_id', '=', orgId).where('status', '=', 'OPEN').orderBy('updated_at', 'desc').execute();
    const versiones = await this.db.selectFrom('legal_profile_versions').selectAll()
      .where('organization_id', '=', orgId).orderBy('org_sequence', 'desc').execute();
    const reglas = versiones.length ? await this.db.selectFrom('legal_profile_rules').selectAll().where('version', 'in', versiones.map((v) => v.version)).orderBy('code').execute() : [];
    const vigente = await listaLegalDeOrganizacion(this.db, orgId);
    return {
      notice: 'Lista de verificación propia de la organización: la organización la revisa y la publica. No es una revisión jurídica externa y no acredita cumplimiento legal.',
      can_manage: (ctx.permissions as string[]).includes('risk:approve_rules'),
      adopted: vigente?.owner === 'ORGANIZATION' ? { version: vigente.version, title: vigente.title, scope: vigente.scope } : null,
      drafts: borradores.map((d) => this.vistaBorrador(d)),
      published: versiones.map((v) => ({
        version: v.version, number: v.org_sequence, title: v.title, scope: v.scope, scope_note: v.scope_note, pending_matters: v.pending_matters,
        covered_matters: v.covered_matters, template_code: v.template_code, orientative_template: v.orientative_template,
        published_by: v.published_by, published_at: v.published_at, reason: v.reason, adopted: vigente?.version === v.version,
        items: reglas.filter((r) => r.version === v.version).map((r) => ({ code: r.code, matter: r.matter, subject: r.subject, applicability_condition: r.applicability_condition, evidence_required: r.evidence_required, reference: r.reference })),
      })),
    };
  }

  private vistaBorrador(d: { id: string; title: string; scope_note: string; template_code: string | null; based_on_version: string | null; items: unknown; revision: number; updated_at: unknown }) {
    return { id: d.id, title: d.title, scope_note: d.scope_note, template_code: d.template_code, based_on_version: d.based_on_version, items: d.items as ItemLista[], revision: d.revision, updated_at: d.updated_at,
      orientative_template: !!d.template_code };
  }

  async crear(user: AuthUser, orgId: string, dto: CrearDto, requestId?: string) {
    await this.ctx(user, orgId, 'risk:approve_rules', true);
    const previo = await this.db.selectFrom('legal_checklist_drafts').selectAll().where('operation_id', '=', dto.operation_id).executeTakeFirst();
    if (previo) {
      if (previo.organization_id !== orgId) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó.');
      return { replayed: true, draft: this.vistaBorrador(previo) };
    }
    let items: ItemLista[] = []; let template: string | null = null; let base: string | null = null;
    let scopeNote = 'Lista de verificación legal propia de la organización. Describe aquí qué cubre y qué no cubre.';
    if (dto.template_code && dto.from_version) throw new AppError(422, 'CHECKLIST_SOURCE_AMBIGUOUS', 'Elige una plantilla o una versión anterior, no las dos.');
    if (dto.template_code) {
      const p = PLANTILLAS.find((x) => x.code === dto.template_code);
      if (!p) throw new AppError(422, 'CHECKLIST_TEMPLATE_UNKNOWN', 'Esa plantilla no existe.', [{ field: 'template_code', reason: 'UNKNOWN' }]);
      items = p.items.map((i) => ({ ...i })); template = p.code;
      scopeNote = `Partió de la plantilla orientativa «${p.title}». ${AVISO_PLANTILLA}`;
    } else if (dto.from_version) {
      const v = await this.db.selectFrom('legal_profile_versions').selectAll().where('version', '=', dto.from_version).where('organization_id', '=', orgId).executeTakeFirst();
      if (!v) throw new AppError(422, 'CHECKLIST_VERSION_UNKNOWN', 'Esa versión no es una lista publicada de esta organización.', [{ field: 'from_version', reason: 'UNKNOWN' }]);
      const reglas = await this.db.selectFrom('legal_profile_rules').selectAll().where('version', '=', v.version).orderBy('code').execute();
      items = reglas.map((r) => ({ code: r.code, matter: r.matter as Materia, subject: r.subject, applicability_condition: r.applicability_condition, evidence_required: r.evidence_required, reference: r.reference }));
      base = v.version; template = v.template_code; scopeNote = v.scope_note;
    }
    if (!items.length) items = [{ code: 'PUNTO-1', matter: 'TENURE', subject: 'Productor', applicability_condition: 'Siempre.', evidence_required: 'Describe la evidencia que se pide.', reference: null }];
    const id = randomUUID();
    await this.db.transaction().execute(async (trx) => {
      await trx.insertInto('legal_checklist_drafts').values({ id, organization_id: orgId, title: dto.title, scope_note: scopeNote, template_code: template, based_on_version: base,
        items: JSON.stringify(items), created_by: user.id, updated_by: user.id, operation_id: dto.operation_id }).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'legal_checklist.create_draft', entityType: 'legal_checklist_draft', entityId: id, requestId, result: 'SUCCESS',
        after: { title: dto.title, template_code: template, based_on_version: base, items: items.length } });
    });
    return { replayed: false, draft: await this.ver(user, orgId, id) };
  }

  async ver(user: AuthUser, orgId: string, id: string) {
    await this.ctx(user, orgId, 'traceability:read_catalog', false);
    const d = await this.db.selectFrom('legal_checklist_drafts').selectAll().where('organization_id', '=', orgId).where('id', '=', id).executeTakeFirst();
    if (!d) throw notFound();
    return { ...this.vistaBorrador(d), status: d.status, published_version: d.published_version };
  }

  private async abierto(trx: Db, orgId: string, id: string, expected: number) {
    const d = await trx.selectFrom('legal_checklist_drafts').selectAll().where('organization_id', '=', orgId).where('id', '=', id).forUpdate().executeTakeFirst();
    if (!d) throw notFound();
    if (d.status !== 'OPEN') throw conflict('CHECKLIST_NOT_OPEN', d.status === 'PUBLISHED' ? 'Este borrador ya se publicó: una lista publicada no se modifica; crea una versión nueva.' : 'Este borrador se descartó.');
    if (d.revision !== expected) throw new AppError(409, 'VERSION_CONFLICT', 'Otra persona cambió este borrador mientras lo editabas. Vuelve a cargarlo.', [{ field: 'expected_revision', reason: 'STALE' }]);
    return d;
  }

  async editar(user: AuthUser, orgId: string, id: string, dto: EditarDto, requestId?: string) {
    await this.ctx(user, orgId, 'risk:approve_rules', true);
    const codigos = dto.items.map((i) => i.code);
    const repetidos = codigos.filter((c, i) => codigos.indexOf(c) !== i);
    if (repetidos.length) throw new AppError(422, 'CHECKLIST_DUPLICATE_CODE', `Hay códigos repetidos: ${[...new Set(repetidos)].join(', ')}.`, [...new Set(repetidos)].map((c) => ({ field: `items:${c}`, reason: 'DUPLICATE' })));
    const items: ItemLista[] = dto.items.map((i) => ({ code: i.code, matter: i.matter, subject: i.subject.trim(), applicability_condition: i.applicability_condition.trim(), evidence_required: i.evidence_required.trim(), reference: i.reference?.trim() || null }));
    await this.db.transaction().execute(async (trx) => {
      const d = await this.abierto(trx as unknown as Db, orgId, id, dto.expected_revision);
      await trx.updateTable('legal_checklist_drafts').set({ title: dto.title.trim(), scope_note: dto.scope_note.trim(), items: JSON.stringify(items), revision: d.revision + 1, updated_by: user.id, updated_at: sql`now()` })
        .where('organization_id', '=', orgId).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'legal_checklist.edit_draft', entityType: 'legal_checklist_draft', entityId: id, requestId, result: 'SUCCESS',
        after: { revision: d.revision + 1, items: items.length } });
    });
    return this.ver(user, orgId, id);
  }

  async descartar(user: AuthUser, orgId: string, id: string, dto: DescartarDto, requestId?: string) {
    await this.ctx(user, orgId, 'risk:approve_rules', true);
    await this.db.transaction().execute(async (trx) => {
      const d = await this.abierto(trx as unknown as Db, orgId, id, dto.expected_revision);
      await trx.updateTable('legal_checklist_drafts').set({ status: 'DISCARDED', revision: d.revision + 1, updated_by: user.id, updated_at: sql`now()` }).where('organization_id', '=', orgId).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'legal_checklist.discard_draft', entityType: 'legal_checklist_draft', entityId: id, requestId, result: 'SUCCESS' });
    });
    return { id, status: 'DISCARDED' };
  }

  /** Publica el borrador como versión INMUTABLE (y, si se pide, la adopta) en una sola transacción. Idempotente por operation_id. */
  async publicar(user: AuthUser, orgId: string, id: string, dto: PublicarDto, requestId?: string) {
    await this.ctx(user, orgId, 'risk:approve_rules', true);
    const pendientes = dto.scope === 'PARTIAL' ? [...new Set(dto.pending_matters ?? [])] : [];
    if (dto.scope === 'COMPLETE' && dto.pending_matters?.length) throw new AppError(422, 'CHECKLIST_SCOPE_INCOHERENT', 'Una lista con alcance completo no puede dejar materias pendientes.', [{ field: 'pending_matters', reason: 'NOT_ALLOWED' }]);
    const previa = await this.db.selectFrom('audit_logs').select(['entity_id']).where('organization_id', '=', orgId).where('action', '=', 'legal_checklist.publish')
      .where(sql<boolean>`after->>'operation_id' = ${dto.operation_id}`).executeTakeFirst();
    if (previa) return { replayed: true, ...(await this.ver(user, orgId, id)) };
    const nombre = await this.db.selectFrom('users').select(['first_name', 'last_name']).where('id', '=', user.id).executeTakeFirst();
    const autor = [nombre?.first_name, nombre?.last_name].filter(Boolean).join(' ') || 'Administración de la organización';
    let version = '';
    await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${'legal-checklist:' + orgId}))`.execute(trx);
      const d = await this.abierto(trx as unknown as Db, orgId, id, dto.expected_revision);
      const items = d.items as ItemLista[];
      if (!items.length) throw new AppError(422, 'CHECKLIST_EMPTY', 'La lista no tiene puntos.');
      const n = Number((await sql<{ n: number }>`SELECT coalesce(max(org_sequence), 0) + 1 AS n FROM legal_profile_versions WHERE organization_id = ${orgId}`.execute(trx)).rows[0].n);
      version = `ORG-${orgId.replace(/-/g, '')}-${n}`;
      const cubiertas = [...new Set(items.map((i) => i.matter))];
      await trx.insertInto('legal_profile_versions').values({
        version, jurisdiction: 'EC', scope: dto.scope, scope_note: d.scope_note, covered_matters: cubiertas, pending_matters: pendientes, technical_status: 'PUBLISHED',
        published_by: autor, reason: dto.reason, organization_id: orgId, title: d.title, template_code: d.template_code, orientative_template: !!d.template_code,
        published_by_user: user.id, org_sequence: n,
      }).execute();
      for (const i of items) {
        await trx.insertInto('legal_profile_rules').values({
          version, code: i.code, matter: i.matter, source_code: null, article: i.reference ?? 'Sin referencia normativa (lista propia)', reference: i.reference,
          subject: i.subject, applicability_condition: i.applicability_condition, evidence_required: i.evidence_required,
          product_can_check: 'Terra Link registra la evidencia y la decisión de quien revisa; no verifica la validez jurídica del documento.',
          needs_legal_review: false, review_status: 'REVIEWED',
          gaps: d.template_code ? 'Partió de una plantilla orientativa; la organización decidió su contenido al publicarla.' : 'Lista propia de la organización.',
        }).execute();
      }
      if (dto.adopt) {
        await trx.insertInto('legal_profile_adoptions').values({ id: randomUUID(), organization_id: orgId, version, decision: 'ADOPT', reason: dto.reason, decided_by: user.id, operation_id: randomUUID() }).execute();
      }
      await trx.updateTable('legal_checklist_drafts').set({ status: 'PUBLISHED', published_version: version, revision: d.revision + 1, updated_by: user.id, updated_at: sql`now()` })
        .where('organization_id', '=', orgId).where('id', '=', id).execute();
      await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'legal_checklist.publish', entityType: 'legal_checklist_draft', entityId: id, requestId, result: 'SUCCESS', reason: dto.reason,
        after: { operation_id: dto.operation_id, version, number: n, scope: dto.scope, items: items.length, adopted: dto.adopt, note: 'Revisión del propio cliente; no acredita cumplimiento legal' } });
    });
    return { replayed: false, ...(await this.ver(user, orgId, id)), version, adopted: dto.adopt };
  }
}

@ApiTags('Lista de verificación legal (D-58)')
@ApiBearerAuth()
@Controller('api/v1/organizations/:orgId/legal-checklists')
export class LegalChecklistsController {
  constructor(private readonly service: LegalChecklistsService) {}

  @Get('templates') @ApiOperation({ summary: 'Plantillas orientativas para Ecuador', description: 'Texto de partida: no son una lista obligatoria ni verifican vigencia o aplicabilidad.' })
  plantillas(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string) { return this.service.plantillas(u, o); }

  @Get() @ApiOperation({ summary: 'Listas propias: borradores y versiones publicadas' })
  listar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string) { return this.service.listar(u, o); }

  @Post() @ApiOperation({ summary: 'Crear un borrador (desde plantilla, desde una versión propia o vacío)', description: 'Requiere `risk:approve_rules`. Idempotente por operation_id.' })
  crear(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Body() dto: CrearDto, @Req() req: AuthedRequest) { return this.service.crear(u, o, dto, req.requestId); }

  @Get(':id') ver(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string) { return this.service.ver(u, o, id); }

  @Put(':id') @ApiOperation({ summary: 'Editar el borrador', description: 'Concurrencia por expected_revision. Una lista publicada no se edita.' })
  editar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EditarDto, @Req() req: AuthedRequest) { return this.service.editar(u, o, id, dto, req.requestId); }

  @Post(':id/discard') descartar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DescartarDto, @Req() req: AuthedRequest) { return this.service.descartar(u, o, id, dto, req.requestId); }

  @Post(':id/publish') @ApiOperation({ summary: 'Publicar (y opcionalmente adoptar)', description: 'Escribe una versión inmutable ORG-…. Publicar es la revisión del propio cliente; no acredita cumplimiento legal.' })
  publicar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublicarDto, @Req() req: AuthedRequest) { return this.service.publicar(u, o, id, dto, req.requestId); }
}
