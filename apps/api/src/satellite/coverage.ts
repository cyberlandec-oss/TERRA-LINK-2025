import { Body, Controller, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsISO8601, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import { randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authz/authorization.service';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { PlotsService } from '../plots/plots';

// SAT-07 F4 · cobertura CALCULADA por Terra Link. Se calcula SOLO con (a) un criterio versionado que dice qué datasets exige y desde qué fecha, y (b) extensiones de
// datasets VERIFICADAS por una persona de plataforma con su fuente oficial. Nada se infiere de la respuesta del proveedor: un `0` no es «sin evento» ni «con dato».
// Sin criterio o sin extensión verificada de algún dataset exigido, el resultado es NOT_COMPUTABLE. El cálculo INFORMA la evaluación humana; no la sustituye.

export type ComputedCoverage = 'FULL' | 'PARTIAL' | 'NONE' | 'NOT_COMPUTABLE';
export type DatasetCheck = 'OK' | 'NO_EXTENT' | 'OUTSIDE_EXTENT' | 'PERIOD_NOT_COVERED' | 'NOT_REPORTED' | 'NO_ANALYSIS_DATE';

export type DatasetRole = 'CHANGE' | 'BASELINE';
export interface CriterionInput { version: string; required_datasets: string[]; period_from: string; dataset_roles?: Record<string, DatasetRole> }
export interface ExtentInput { id: string; period_start: string; period_end: string; contains_geometry: boolean }
export interface CoverageComputation {
  computed_coverage: ComputedCoverage;
  basis: string | null;
  reason: string;
  criterion_version: string | null;
  datasets: Array<{ dataset_key: string; role: DatasetRole; check: DatasetCheck; extent_id: string | null }>;
}

/** Función pura: sin acceso a datos. `indicatorKeys` son las propiedades NO nulas que devolvió el proveedor. */
export function computeCoverage(input: { criterion: CriterionInput | null; extents: Record<string, ExtentInput | undefined>; indicatorKeys: string[]; analysisDate: string | null }): CoverageComputation {
  const { criterion, extents, indicatorKeys, analysisDate } = input;
  if (!criterion) return { computed_coverage: 'NOT_COMPUTABLE', basis: null, reason: 'No hay un criterio de cobertura vigente para este proveedor: no se calcula.', criterion_version: null, datasets: [] };
  const datasets = criterion.required_datasets.map((key) => {
    const e = extents[key];
    const role: DatasetRole = criterion.dataset_roles?.[key] === 'BASELINE' ? 'BASELINE' : 'CHANGE';
    let check: DatasetCheck;
    if (!e) check = 'NO_EXTENT';
    else if (!analysisDate) check = 'NO_ANALYSIS_DATE';
    else if (!e.contains_geometry) check = 'OUTSIDE_EXTENT';
    // CHANGE: el periodo debe llegar hasta la fecha del análisis (criterio estricto). BASELINE: basta que contenga la fecha de corte.
    else if (e.period_start > criterion.period_from || e.period_end < (role === 'BASELINE' ? criterion.period_from : analysisDate.slice(0, 10))) check = 'PERIOD_NOT_COVERED';
    else if (!indicatorKeys.some((k) => k.startsWith(key))) check = 'NOT_REPORTED';
    else check = 'OK';
    return { dataset_key: key, role, check, extent_id: e?.id ?? null };
  });
  // Si de algún dataset exigido no se sabe nada verificable, no se juzga: ni cubierto ni descubierto.
  const sinBase = datasets.filter((d) => d.check === 'NO_EXTENT' || d.check === 'NO_ANALYSIS_DATE').map((d) => d.dataset_key);
  if (sinBase.length) {
    return { computed_coverage: 'NOT_COMPUTABLE', basis: null, criterion_version: criterion.version, datasets,
      reason: `No se calcula: falta la extensión verificada (o la fecha del análisis) de ${sinBase.join(', ')}. Sin ella no se afirma cobertura ni su ausencia.` };
  }
  const ok = datasets.filter((d) => d.check === 'OK').length;
  const cov: ComputedCoverage = ok === datasets.length ? 'FULL' : ok === 0 ? 'NONE' : 'PARTIAL';
  const basis = `criterio ${criterion.version}; extensiones ${datasets.map((d) => d.extent_id).join(',')}`;
  const fallos = datasets.filter((d) => d.check !== 'OK').map((d) => `${d.dataset_key}: ${d.check}`);
  return { computed_coverage: cov, basis, criterion_version: criterion.version, datasets,
    reason: cov === 'FULL' ? 'Todos los datasets exigidos cubren la parcela y el periodo, y el proveedor informó valores para ellos. No prueba ausencia de deforestación.' : `Cobertura ${cov === 'NONE' ? 'ausente' : 'parcial'}: ${fallos.join('; ')}.` };
}

/** Criterio vigente del proveedor y sus extensiones vigentes (no retiradas), con la contención de la geometría de la versión de parcela. Solo lectura. */
export async function criterionAndExtents(db: Kysely<Database>, orgId: string, providerCode: string, plotVersionId: string) {
  const criterion = (await sql<{ version: string; required_datasets: string[]; period_from: string; dataset_roles: Record<string, DatasetRole> }>`
    SELECT c.version, c.required_datasets, c.period_from::text AS period_from, c.dataset_roles FROM satellite_coverage_criteria c
     WHERE c.provider_code = ${providerCode} AND NOT EXISTS (SELECT 1 FROM satellite_coverage_criteria n WHERE n.supersedes_id = c.id)`.execute(db)).rows[0] ?? null;
  const extents: Record<string, ExtentInput> = {};
  if (criterion) {
    const rows = await sql<{ id: string; dataset_key: string; period_start: string; period_end: string; contains_geometry: boolean }>`
      SELECT e.id, e.dataset_key, e.period_start::text AS period_start, e.period_end::text AS period_end,
             COALESCE((SELECT ST_Covers(e.extent, v.geometry) FROM plot_versions v WHERE v.organization_id = ${orgId} AND v.id = ${plotVersionId}), false) AS contains_geometry
        FROM satellite_dataset_extents e
       WHERE e.provider_code = ${providerCode} AND e.dataset_key = ANY(${criterion.required_datasets}::text[]) AND NOT e.retired
         AND NOT EXISTS (SELECT 1 FROM satellite_dataset_extents n WHERE n.supersedes_id = e.id)`.execute(db);
    for (const e of rows.rows) extents[e.dataset_key] = e;
  }
  return { criterion, extents };
}

/** Cobertura calculada de un análisis PROPIO sobre ráster (TL_RASTER). Los datasets «reportados» son los de los productos cuyas teselas usó el análisis; solo un análisis completo es calculable. */
export async function computeForRasterAnalysis(db: Kysely<Database>, orgId: string, a: { plot_version_id: string; status: string; requested_at: string | Date; tiles: unknown }): Promise<CoverageComputation> {
  if (a.status !== 'COMPLETED') return { computed_coverage: 'NOT_COMPUTABLE', basis: null, reason: 'El análisis propio no se completó: no se calcula cobertura.', criterion_version: null, datasets: [] };
  const productIds = [...new Set((Array.isArray(a.tiles) ? a.tiles : []).map((t) => (t as { product_id?: string }).product_id).filter((x): x is string => !!x))];
  const used = productIds.length ? (await sql<{ dataset_key: string }>`SELECT DISTINCT dataset_key FROM satellite_raster_products WHERE id = ANY(${productIds}::uuid[])`.execute(db)).rows.map((r) => r.dataset_key) : [];
  const { criterion, extents } = await criterionAndExtents(db, orgId, 'TL_RASTER', a.plot_version_id);
  const date = a.requested_at instanceof Date ? a.requested_at.toISOString() : String(a.requested_at);
  return computeCoverage({ criterion, extents, indicatorKeys: used, analysisDate: date });
}

/** Carga criterio, extensiones vigentes y contención geométrica para un resultado, y calcula. Solo lectura. */
export async function computeForResult(db: Kysely<Database>, orgId: string, resultId: string): Promise<CoverageComputation & { result_id: string; plot_id: string }> {
  const r = (await sql<{ plot_id: string; plot_version_id: string; provider_code: string; analysis_date: string | null; indicators: Record<string, unknown> }>`
    SELECT j.plot_id, j.plot_version_id, r.provider_code, r.analysis_date::text AS analysis_date, r.indicators
      FROM satellite_results r JOIN satellite_jobs j ON j.organization_id = r.organization_id AND j.id = r.job_id
     WHERE r.organization_id = ${orgId} AND r.id = ${resultId}`.execute(db)).rows[0];
  if (!r) throw notFound();
  const { criterion, extents } = await criterionAndExtents(db, orgId, r.provider_code, r.plot_version_id);
  const indicatorKeys = Object.entries(r.indicators ?? {}).filter(([, v]) => v !== null && v !== undefined).map(([k]) => k);
  return { ...computeCoverage({ criterion, extents, indicatorKeys, analysisDate: r.analysis_date }), result_id: resultId, plot_id: r.plot_id };
}

export const SATELLITE_COVERAGE_MANAGE = 'satellite_coverage:manage';

export class RegisterExtentDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty({ description: 'Código del proveedor del registro (p. ej. WHISP).' }) @IsString() @Length(2, 60) provider_code!: string;
  @ApiProperty({ description: 'Prefijo con el que el proveedor nombra las propiedades de este dataset.' }) @IsString() @Matches(/^[A-Za-z0-9_.-]{2,60}$/) dataset_key!: string;
  @ApiProperty() @IsString() @Length(2, 200) dataset_name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) dataset_version?: string;
  @ApiProperty({ description: 'GeoJSON Polygon o MultiPolygon (WGS84) de la extensión publicada del dataset.' }) @IsObject() extent_geojson!: Record<string, unknown>;
  @ApiProperty({ description: 'Inicio del periodo cubierto (AAAA-MM-DD).' }) @IsISO8601() period_start!: string;
  @ApiProperty({ description: 'Fin del periodo cubierto (AAAA-MM-DD).' }) @IsISO8601() period_end!: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) resolution_m?: number;
  @ApiProperty({ description: 'Fuente oficial (https) donde se publica la extensión y el periodo.' }) @IsString() @Matches(/^https:\/\/\S+$/) source_url!: string;
  @ApiProperty({ description: 'Qué se verificó en esa fuente (10–1000 caracteres).' }) @IsString() @Length(10, 1000) source_note!: string;
  @ApiPropertyOptional({ description: 'true retira el dataset: deja de contar sin borrarlo.' }) @IsOptional() @IsBoolean() retired?: boolean;
  @ApiPropertyOptional({ description: 'Extensión vigente que corrige. Obligatoria si ya existe una para ese dataset.' }) @IsOptional() @IsUUID() supersedes_id?: string;
}

export class DefineCriterionDto {
  @ApiProperty() @IsUUID() operation_id!: string;
  @ApiProperty() @IsString() @Length(2, 60) provider_code!: string;
  @ApiProperty({ description: 'Versión del criterio (x.y.z).' }) @IsString() @Matches(/^[0-9]+\.[0-9]+\.[0-9]+$/) version!: string;
  @ApiProperty({ type: [String], description: 'Datasets (dataset_key) cuya cobertura exige el criterio.' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @IsString({ each: true }) @Matches(/^[A-Za-z0-9_.-]{2,60}$/, { each: true }) required_datasets!: string[];
  @ApiProperty({ description: 'Fecha desde la que debe haber cobertura (AAAA-MM-DD), p. ej. el corte del Reglamento.' }) @IsISO8601() period_from!: string;
  @ApiPropertyOptional({ description: 'Rol de cada dataset exigido: CHANGE (por omisión; su periodo debe llegar hasta la fecha del análisis) o BASELINE (basta que contenga la fecha de corte).' }) @IsOptional() @IsObject() dataset_roles?: Record<string, 'CHANGE' | 'BASELINE'>;
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
  @ApiPropertyOptional({ description: 'Criterio vigente que sustituye.' }) @IsOptional() @IsUUID() supersedes_id?: string;
}

@Injectable()
export class CoverageService {
  constructor(@Inject(DB) private readonly db: Kysely<Database>, private readonly authz: AuthorizationService, private readonly audit: AuditService, private readonly plots: PlotsService) {}

  async registerExtent(user: AuthUser, dto: RegisterExtentDto, requestId?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const prior = (await sql<{ id: string; provider_code: string; dataset_key: string }>`SELECT id, provider_code, dataset_key FROM satellite_dataset_extents WHERE operation_id = ${dto.operation_id}`.execute(this.db)).rows[0];
    if (prior) {
      if (prior.provider_code !== dto.provider_code || prior.dataset_key !== dto.dataset_key) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó con otro dataset.');
      return { replayed: true, extent: { id: prior.id } };
    }
    if (dto.period_start > dto.period_end) throw new AppError(422, 'EXTENT_PERIOD_INVALID', 'El inicio del periodo no puede ser posterior a su fin.');
    if (!(await sql`SELECT 1 FROM satellite_providers WHERE code = ${dto.provider_code}`.execute(this.db)).rows[0]) throw new AppError(422, 'PROVIDER_UNKNOWN', 'El proveedor no figura en el registro.', [{ field: 'provider_code', reason: 'UNKNOWN' }]);
    const gt = (dto.extent_geojson as { type?: string }).type;
    if (gt !== 'Polygon' && gt !== 'MultiPolygon') throw new AppError(422, 'EXTENT_GEOMETRY_INVALID', 'La extensión debe ser un Polygon o MultiPolygon GeoJSON.', [{ field: 'extent_geojson', reason: 'TYPE' }]);
    const latest = (await sql<{ id: string }>`
      SELECT e.id FROM satellite_dataset_extents e WHERE e.provider_code = ${dto.provider_code} AND e.dataset_key = ${dto.dataset_key}
         AND NOT EXISTS (SELECT 1 FROM satellite_dataset_extents n WHERE n.supersedes_id = e.id)`.execute(this.db)).rows[0];
    if (latest && dto.supersedes_id !== latest.id) throw conflict('EXTENT_SUPERSEDES_REQUIRED', 'Ese dataset ya tiene una extensión vigente; indica cuál corriges con supersedes_id.');
    if (!latest && dto.supersedes_id) throw new AppError(422, 'EXTENT_SUPERSEDES_INVALID', 'No hay extensión previa que corregir.');
    const id = randomUUID();
    try {
      await this.db.transaction().execute(async (trx) => {
        await sql`
          INSERT INTO satellite_dataset_extents (id, provider_code, dataset_key, dataset_name, dataset_version, extent, period_start, period_end, resolution_m, source_url, source_note, retired, verified_by, supersedes_id, operation_id)
          VALUES (${id}, ${dto.provider_code}, ${dto.dataset_key}, ${dto.dataset_name.trim()}, ${dto.dataset_version ?? null},
                  ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(dto.extent_geojson)}), 4326)), ${dto.period_start}::date, ${dto.period_end}::date, ${dto.resolution_m ?? null},
                  ${dto.source_url}, ${dto.source_note.trim()}, ${dto.retired ?? false}, ${user.id}, ${dto.supersedes_id ?? null}, ${dto.operation_id})`.execute(trx);
        await this.audit.record(trx, { organizationId: null, actorUserId: user.id, action: 'satellite.dataset_extent_verified', entityType: 'satellite_dataset_extent', entityId: id, requestId, result: 'SUCCESS',
          reason: dto.source_note.trim(), after: { provider_code: dto.provider_code, dataset_key: dto.dataset_key, period_start: dto.period_start, period_end: dto.period_end, retired: dto.retired ?? false, source_url: dto.source_url, supersedes_id: dto.supersedes_id ?? null } });
      });
    } catch (e) {
      const m = String((e as { message?: string }).message ?? '');
      if (/ST_GeomFromGeoJSON|geometry|parse error|Invalid GeoJSON|satellite_dataset_extents_extent_check|chk/i.test(m)) throw new AppError(422, 'EXTENT_GEOMETRY_INVALID', 'La extensión no es una geometría GeoJSON válida (WGS84, sin autointersecciones).', [{ field: 'extent_geojson', reason: 'INVALID' }]);
      throw e;
    }
    return { replayed: false, extent: { id }, note: 'Queda vigente para calcular la cobertura de los análisis NUEVOS y de los que se evalúen desde ahora; las evaluaciones ya hechas conservan el cálculo con el que se hicieron.' };
  }

  async listExtents(user: AuthUser, provider?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const rows = await sql<{ id: string; provider_code: string; dataset_key: string; dataset_name: string; dataset_version: string | null; period_start: string; period_end: string; resolution_m: string | null; source_url: string; source_note: string; retired: boolean; verified_at: Date; supersedes_id: string | null; bbox: unknown; current: boolean }>`
      SELECT e.id, e.provider_code, e.dataset_key, e.dataset_name, e.dataset_version, e.period_start::text, e.period_end::text, e.resolution_m::text, e.source_url, e.source_note, e.retired, e.verified_at, e.supersedes_id,
             ST_AsGeoJSON(ST_Envelope(e.extent))::json AS bbox, NOT EXISTS (SELECT 1 FROM satellite_dataset_extents n WHERE n.supersedes_id = e.id) AS current
        FROM satellite_dataset_extents e WHERE (${provider ?? null}::text IS NULL OR e.provider_code = ${provider ?? null}) ORDER BY e.provider_code, e.dataset_key, e.verified_at DESC`.execute(this.db);
    return { extents: rows.rows, note: 'Solo cuentan las vigentes y no retiradas. La extensión completa no se devuelve (solo su envolvente).' };
  }

  async defineCriterion(user: AuthUser, dto: DefineCriterionDto, requestId?: string) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const prior = (await sql<{ id: string; provider_code: string; version: string }>`SELECT id, provider_code, version FROM satellite_coverage_criteria WHERE operation_id = ${dto.operation_id}`.execute(this.db)).rows[0];
    if (prior) {
      if (prior.provider_code !== dto.provider_code || prior.version !== dto.version) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó con otro criterio.');
      return { replayed: true, criterion: { id: prior.id } };
    }
    if (!(await sql`SELECT 1 FROM satellite_providers WHERE code = ${dto.provider_code}`.execute(this.db)).rows[0]) throw new AppError(422, 'PROVIDER_UNKNOWN', 'El proveedor no figura en el registro.', [{ field: 'provider_code', reason: 'UNKNOWN' }]);
    if (new Set(dto.required_datasets).size !== dto.required_datasets.length) throw new AppError(422, 'CRITERION_DATASETS_DUPLICATED', 'Hay datasets repetidos en el criterio.');
    const roles = dto.dataset_roles ?? {};
    if (Object.entries(roles).some(([k, v]) => !dto.required_datasets.includes(k) || (v !== 'CHANGE' && v !== 'BASELINE'))) throw new AppError(422, 'CRITERION_ROLES_INVALID', 'Cada rol debe ser CHANGE o BASELINE y referirse a un dataset exigido por el criterio.', [{ field: 'dataset_roles', reason: 'INVALID' }]);
    if ((await sql`SELECT 1 FROM satellite_coverage_criteria WHERE provider_code = ${dto.provider_code} AND version = ${dto.version}`.execute(this.db)).rows[0]) throw conflict('CRITERION_VERSION_EXISTS', 'Esa versión del criterio ya existe: no se edita, se publica otra.');
    const latest = (await sql<{ id: string }>`SELECT c.id FROM satellite_coverage_criteria c WHERE c.provider_code = ${dto.provider_code} AND NOT EXISTS (SELECT 1 FROM satellite_coverage_criteria n WHERE n.supersedes_id = c.id)`.execute(this.db)).rows[0];
    if (latest && dto.supersedes_id !== latest.id) throw conflict('CRITERION_SUPERSEDES_REQUIRED', 'Ya hay un criterio vigente para ese proveedor; indica cuál sustituyes con supersedes_id.');
    if (!latest && dto.supersedes_id) throw new AppError(422, 'CRITERION_SUPERSEDES_INVALID', 'No hay criterio previo que sustituir.');
    const id = randomUUID();
    await this.db.transaction().execute(async (trx) => {
      await sql`
        INSERT INTO satellite_coverage_criteria (id, provider_code, version, required_datasets, dataset_roles, period_from, reason, decided_by, supersedes_id, operation_id)
        VALUES (${id}, ${dto.provider_code}, ${dto.version}, ${dto.required_datasets}::text[], ${JSON.stringify(roles)}::jsonb, ${dto.period_from}::date, ${dto.reason.trim()}, ${user.id}, ${dto.supersedes_id ?? null}, ${dto.operation_id})`.execute(trx);
      await this.audit.record(trx, { organizationId: null, actorUserId: user.id, action: 'satellite.coverage_criterion_defined', entityType: 'satellite_coverage_criterion', entityId: id, requestId, result: 'SUCCESS',
        reason: dto.reason.trim(), after: { provider_code: dto.provider_code, version: dto.version, required_datasets: dto.required_datasets, dataset_roles: roles, period_from: dto.period_from, supersedes_id: dto.supersedes_id ?? null } });
    });
    return { replayed: false, criterion: { id, version: dto.version }, note: 'El criterio define qué datasets exige el cálculo; no declara ninguna cobertura por sí solo.' };
  }

  async listCriteria(user: AuthUser) {
    this.authz.requirePlatform(user, SATELLITE_COVERAGE_MANAGE as never);
    const rows = await sql`SELECT c.id, c.provider_code, c.version, c.required_datasets, c.dataset_roles, c.period_from::text, c.reason, c.decided_at, c.supersedes_id,
        NOT EXISTS (SELECT 1 FROM satellite_coverage_criteria n WHERE n.supersedes_id = c.id) AS current FROM satellite_coverage_criteria c ORDER BY c.provider_code, c.decided_at DESC`.execute(this.db);
    return { criteria: rows.rows };
  }

  /** Cálculo informativo para un resultado: lectura, con el alcance de la parcela. */
  async forResult(user: AuthUser, orgId: string, resultId: string) {
    const ctx = await this.authz.tenantContext(user, orgId);
    if (!ctx) throw notFound();
    if (!ctx.permissions.includes('satellite:read' as never)) throw forbidden();
    const c = await computeForResult(this.db, orgId, resultId);
    await this.plots.load(this.db, ctx, c.plot_id, 'read');
    const { plot_id, ...resto } = c; void plot_id;
    return { ...resto, limits: ['Es un cálculo informativo con extensiones verificadas por la plataforma; no declara cobertura del proveedor ni concluye.', 'Sin alertas no equivale a sin deforestación.'] };
  }
}

@ApiTags('satellite')
@ApiBearerAuth()
@Controller('api/v1')
export class CoverageController {
  constructor(private readonly service: CoverageService) {}

  @Post('platform/satellite/dataset-extents') registerExtent(@CurrentUser() u: AuthUser, @Body() dto: RegisterExtentDto, @Req() req: AuthedRequest) { return this.service.registerExtent(u, dto, req.requestId); }
  @Get('platform/satellite/dataset-extents') listExtents(@CurrentUser() u: AuthUser, @Query('provider_code') provider?: string) { return this.service.listExtents(u, provider); }
  @Post('platform/satellite/coverage-criteria') defineCriterion(@CurrentUser() u: AuthUser, @Body() dto: DefineCriterionDto, @Req() req: AuthedRequest) { return this.service.defineCriterion(u, dto, req.requestId); }
  @Get('platform/satellite/coverage-criteria') listCriteria(@CurrentUser() u: AuthUser) { return this.service.listCriteria(u); }
  @Get('organizations/:orgId/satellite/results/:resultId/computed-coverage')
  forResult(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) orgId: string, @Param('resultId', ParseUUIDPipe) resultId: string) { return this.service.forResult(u, orgId, resultId); }
}
