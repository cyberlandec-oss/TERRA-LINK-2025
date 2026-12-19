import { Body, Controller, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { createHash, randomUUID } from 'crypto';
import { sql, type Kysely } from 'kysely';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authz/authorization.service';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { PlotsService } from '../plots/plots';
import { analyzeRaster, type RasterAnalysisResult, type RasterEdgeRule } from './raster-client';
import { RASTER_PROVIDER_CODE } from './raster';
import { computeForRasterAnalysis } from './coverage';
import { SATELLITE_READ, SATELLITE_REQUEST } from './satellite';

// SAT-08 F4 · análisis propio (TL_RASTER, rol CROSS_CHECK) de una versión de parcela contra ráster abierto. Especificación y decisiones D1–D6 (aprobadas 2026-12-18):
// docs/decisiones/SAT-08-F4-ESPECIFICACION-2026-12-18.md. NO es deforestación ni conclusión de cumplimiento: es una señal para revisión, con sus parámetros, teselas (SHA-256) y límites.
// La geometría NUNCA sale de la plataforma (el analizador es interno y sin red), por eso basta `satellite:request` y el alcance de la parcela; no se exige `plot:read_geometry` porque el resultado no contiene geometría.

/** Envolvente APROXIMADA de Ecuador continental (lon, lat). No es un límite político: excluye Galápagos y deja fuera lo evidentemente ajeno; no sustituye la validación geográfica de la parcela. */
export const ECUADOR_CONTINENTAL_ENVELOPE = { xmin: -81.1, ymin: -5.05, xmax: -75.1, ymax: 1.5 } as const;
/** Hansen codifica `lossyear` como años desde 2000 (1 = 2001), según su ficha (producto registrado en F3). */
const HANSEN_YEAR_BASE = 2000;
/** El EUDR admite un punto solo para parcelas de hasta 4 ha: radio de un círculo de 4 ha. */
const MAX_4_HA_RADIUS_M = Math.sqrt(40000 / Math.PI);
const FOREST_VALUES = [1];

export class RequestRasterAnalysisDto {
  @ApiProperty({ description: 'Identificador de la operación (idempotencia).' }) @IsUUID() operation_id!: string;
  @ApiPropertyOptional({ description: 'Versión de parcela; por omisión, la vigente.' }) @IsOptional() @IsUUID() plot_version_id?: string;
  @ApiPropertyOptional({ description: 'Primer año de pérdida que se cuenta (por omisión 2021: posterior al corte del 31/12/2020).' }) @IsOptional() @IsInt() @Min(2001) @Max(2100) from_year?: number;
  @ApiPropertyOptional({ enum: ['fraction', 'center', 'all_touched'], description: 'Regla de borde del píxel. Por omisión `fraction` (ponderación por área exacta).' }) @IsOptional() @IsIn(['fraction', 'center', 'all_touched']) edge_rule?: RasterEdgeRule;
  @ApiPropertyOptional({ description: 'Umbral explícito de fracción de bosque por píxel de pérdida (0–1) para la cifra «con umbral». Por omisión 0,5.' }) @IsOptional() @IsNumber() @Min(0.01) @Max(1) forest_fraction_min?: number;
}

type Row = Record<string, unknown>;

/** Último año de pérdida que comparten Hansen v1.12 (registrado en F3) y el análisis del proveedor principal en el periodo comparado. */
const COMPARISON_LAST_YEAR = 2024;

export interface PrimaryComparison {
  status: 'CONSISTENT' | 'REVIEW' | 'NOT_COMPARABLE';
  reason: string;
  primary_provider: string | null;
  primary_loss_present: boolean | null;
  raster_loss_present: boolean | null;
  /** Lo que informó el proveedor principal, año por año, solo como presencia (la unidad de sus cifras no está verificada). Se muestra aunque la comparación no proceda. */
  primary_years: Array<{ year: number; loss_present: boolean | null }>;
  primary_analysis_date: string | null;
  basis: string;
}
const COMPARISON_BASIS = 'Solo presencia o ausencia de pérdida en el mismo periodo (desde el año de corte hasta 2024): no se comparan magnitudes porque la unidad que devuelve el proveedor principal no está verificada. Es una alerta para revisión humana, no un veredicto.';

/** Función pura. `indicators` son los indicadores del último resultado REAL del proveedor principal para la misma versión (o null si no hay). */
export function decideComparison(a: { status: string; geometry_mode: string; from_year: number | null; loss_ha_from_year: number | null; upper_bound_ha: number | null }, primary: { provider: string; indicators: Record<string, unknown>; analysis_date?: string | null } | null): PrimaryComparison {
  const side = (): Pick<PrimaryComparison, 'primary_years' | 'primary_analysis_date'> => {
    const out: Array<{ year: number; loss_present: boolean | null }> = [];
    if (primary && a.from_year !== null) for (let y = a.from_year; y <= COMPARISON_LAST_YEAR; y++) { const v = primary.indicators[`GFC_loss_year_${y}`]; const n = v === null || v === undefined ? NaN : Number(v); out.push({ year: y, loss_present: Number.isFinite(n) ? n > 0 : null }); }
    return { primary_years: out, primary_analysis_date: primary?.analysis_date ?? null };
  };
  const na = (reason: string, provider: string | null = null): PrimaryComparison => ({ status: 'NOT_COMPARABLE', reason, primary_provider: provider, primary_loss_present: null, raster_loss_present: null, ...side(), basis: COMPARISON_BASIS });
  if (a.status !== 'COMPLETED' || a.from_year === null) return na('El análisis propio no se completó: no hay cifras que contrastar.');
  if (a.geometry_mode === 'POINT_BUFFER') return na('El análisis propio usó un círculo estimado alrededor del punto y el proveedor principal analiza la geometría que recibió: no son la misma superficie.', primary?.provider ?? null);
  if (!primary) return na('No hay un resultado real del proveedor principal para esta versión de la parcela.');
  const years: number[] = [];
  for (let y = a.from_year; y <= COMPARISON_LAST_YEAR; y++) years.push(y);
  const values = years.map((y) => primary.indicators[`GFC_loss_year_${y}`]).filter((v) => v !== null && v !== undefined).map(Number);
  if (!values.length || values.some((v) => !Number.isFinite(v))) return na('El proveedor principal no informó pérdida por año para este periodo.', primary.provider);
  const primaryPresent = values.some((v) => v > 0);
  const rasterPresent = (a.loss_ha_from_year ?? 0) > 0 || (a.upper_bound_ha ?? 0) > 0;
  const agree = primaryPresent === rasterPresent;
  return { status: agree ? 'CONSISTENT' : 'REVIEW', primary_provider: primary.provider, primary_loss_present: primaryPresent, raster_loss_present: rasterPresent, ...side(), basis: COMPARISON_BASIS,
    reason: agree
      ? (primaryPresent ? 'Ambos análisis detectan pérdida de cobertura arbórea en el periodo (no se comparan magnitudes).' : 'Ninguno de los dos análisis detecta pérdida en el periodo (no prueba ausencia de deforestación).')
      : 'Un análisis detecta pérdida de cobertura arbórea en el periodo y el otro no: requiere revisión humana (puede deberse a la geometría, a la regla de borde del píxel o a la versión del dato).' };
}

/** Último resultado REAL (no sintético) del proveedor principal para la versión de parcela, solo de la misma organización. */
export async function primaryResultFor(db: Kysely<Database>, orgId: string, versionId: string): Promise<{ provider: string; indicators: Record<string, unknown>; analysis_date: string | null } | null> {
  const r = (await sql<{ provider_code: string; indicators: Record<string, unknown> | null; analysis_date: string | null }>`
    SELECT r.provider_code, r.indicators, r.analysis_date::date::text AS analysis_date FROM satellite_results r JOIN satellite_jobs j ON j.organization_id = r.organization_id AND j.id = r.job_id
      JOIN satellite_providers p ON p.code = r.provider_code AND p.role = 'PRIMARY'
     WHERE r.organization_id = ${orgId} AND j.plot_version_id = ${versionId} AND NOT r.is_synthetic
     ORDER BY r.analysis_date DESC NULLS LAST, r.recorded_at DESC LIMIT 1`.execute(db)).rows[0];
  return r ? { provider: r.provider_code, indicators: r.indicators ?? {}, analysis_date: r.analysis_date } : null;
}

/** Contraste para una fila de análisis propio (la vista y el expediente usan la misma regla). */
export async function comparisonForRow(db: Kysely<Database>, orgId: string, r: { plot_version_id: string; status: string; geometry_mode: string; parameters: unknown; summary: unknown; upper_bound: unknown }): Promise<PrimaryComparison> {
  const sum = (r.summary ?? {}) as { from_year?: number; loss_ha_from_year?: number };
  const ub = (r.upper_bound ?? {}) as { loss_ha_from_year?: number };
  const primary = r.status === 'COMPLETED' ? await primaryResultFor(db, orgId, r.plot_version_id) : null;
  return decideComparison({ status: r.status, geometry_mode: r.geometry_mode, from_year: typeof sum.from_year === 'number' ? sum.from_year : null, loss_ha_from_year: sum.loss_ha_from_year ?? null, upper_bound_ha: ub.loss_ha_from_year ?? null }, primary);
}
const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

@Injectable()
export class RasterAnalysisService {
  constructor(@Inject(DB) private readonly db: Kysely<Database>, private readonly authz: AuthorizationService, private readonly audit: AuditService, private readonly plots: PlotsService) {}

  private async ctxFor(user: AuthUser, orgId: string, perm: string) {
    const ctx = await this.authz.tenantContext(user, orgId);
    if (!ctx) throw notFound();
    if (!ctx.permissions.includes(perm as never)) throw forbidden();
    return ctx;
  }

  async analyze(user: AuthUser, orgId: string, plotId: string, dto: RequestRasterAnalysisDto, requestId?: string) {
    const ctx = await this.ctxFor(user, orgId, SATELLITE_REQUEST);
    if (ctx.organizationStatus !== 'ACTIVE') throw forbidden('ORGANIZATION_SUSPENDED', 'La organización está suspendida; no admite nuevas operaciones.');
    const plot = await this.plots.load(this.db, ctx, plotId, 'read');

    const prior = (await sql<Row>`SELECT * FROM satellite_raster_analyses WHERE organization_id = ${orgId} AND operation_id = ${dto.operation_id}`.execute(this.db)).rows[0];
    if (prior) {
      if (prior.plot_id !== plotId) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó para otra parcela.');
      return { replayed: true, analysis: await this.viewWithComparison(prior, plot.current_version_id, orgId) };
    }

    const provider = (await sql<{ selection_status: string; role: string }>`SELECT selection_status, role FROM satellite_providers WHERE code = ${RASTER_PROVIDER_CODE}`.execute(this.db)).rows[0];
    if (!provider || provider.selection_status !== 'SELECTED' || provider.role !== 'CROSS_CHECK') {
      await this.audit.record(this.db, { organizationId: orgId, actorUserId: user.id, action: 'satellite.raster_analysis', entityType: 'plot', entityId: plotId, requestId, result: 'FAILED', reason: 'SATELLITE_PROVIDER_NOT_SELECTED' });
      throw conflict('SATELLITE_PROVIDER_NOT_SELECTED', 'El análisis propio sobre ráster (TL_RASTER, verificación cruzada) no está seleccionado: no se encarga ningún análisis.');
    }

    const versionId = dto.plot_version_id ?? plot.current_version_id;
    if (!versionId) throw new AppError(422, 'PLOT_HAS_NO_VERSION', 'La parcela aún no tiene ninguna versión de geometría: no hay nada que analizar.');
    const version = (await sql<{ geometry_type: string | null; geometry_hash: string | null; area_declared_ha: string | null; has_geometry: boolean }>`
      SELECT geometry_type, geometry_hash, area_declared_ha, geometry IS NOT NULL AS has_geometry FROM plot_versions WHERE organization_id = ${orgId} AND plot_id = ${plotId} AND id = ${versionId}`.execute(this.db)).rows[0];
    if (!version) throw notFound();

    const fromYear = dto.from_year ?? 2021;
    const edgeRequested: RasterEdgeRule = dto.edge_rule ?? 'fraction';
    const fractionMin = dto.forest_fraction_min ?? 0.5;
    const parameters: Record<string, unknown> = {
      rule_set: 'tl-raster-f4/1', from_year: fromYear, hansen_year_base: HANSEN_YEAR_BASE, baseline_forest_values: FOREST_VALUES, forest_fraction_min: fractionMin, edge_rule_requested: edgeRequested,
      forest_definition: 'Parámetros FAO declarados (>0,5 ha, >5 m, >10 % de cobertura) NO verificables con este ráster; la línea base es la capa binaria JRC GFC2020 como aproximación.',
      scope: 'Ecuador continental (envolvente aproximada)', scope_envelope: ECUADOR_CONTINENTAL_ENVELOPE,
    };
    const base = { id: randomUUID(), plotVersionId: versionId, geometryHash: version.geometry_hash ?? '0'.repeat(64), edgeRequested, parameters };
    const record = async (status: 'OUT_OF_SCOPE' | 'NOT_ANALYZABLE', reason: string, mode: 'NONE' | 'POLYGON' | 'POINT_BUFFER' = 'NONE', buffer?: { radius: number; basis: string }) =>
      this.persist(user, orgId, plotId, dto.operation_id, requestId, plot.current_version_id, { ...base, status, reason, mode, buffer, applied: null, tiles: [], result: null, products: null, limits: [LIMIT_SIGNAL] });

    if (!version.has_geometry || !version.geometry_type || !version.geometry_hash) return record('NOT_ANALYZABLE', 'GEOMETRY_MISSING');

    // Geometría efectiva: el polígono tal cual, o un buffer ETIQUETADO alrededor del punto (nunca se guarda como geometría de la parcela).
    let geojson: Record<string, unknown>;
    let mode: 'POLYGON' | 'POINT_BUFFER' = 'POLYGON';
    let buffer: { radius: number; basis: 'DECLARED_AREA' | 'MAX_4_HA' } | undefined;
    if (version.geometry_type === 'POINT') {
      const declared = version.area_declared_ha === null ? null : Number(version.area_declared_ha);
      if (declared !== null && declared > 4) return record('NOT_ANALYZABLE', 'POINT_AREA_OVER_4HA');
      const radius = declared !== null && declared > 0 ? Math.sqrt((declared * 10000) / Math.PI) : MAX_4_HA_RADIUS_M;
      buffer = { radius: Math.round(radius * 100) / 100, basis: declared !== null && declared > 0 ? 'DECLARED_AREA' : 'MAX_4_HA' };
      mode = 'POINT_BUFFER';
      const r = (await sql<{ gj: string }>`SELECT ST_AsGeoJSON(ST_Buffer(geometry::geography, ${buffer.radius})::geometry) AS gj FROM plot_versions WHERE organization_id = ${orgId} AND id = ${versionId}`.execute(this.db)).rows[0];
      geojson = JSON.parse(r.gj);
    } else {
      const r = (await sql<{ gj: string }>`SELECT ST_AsGeoJSON(geometry) AS gj FROM plot_versions WHERE organization_id = ${orgId} AND id = ${versionId}`.execute(this.db)).rows[0];
      geojson = JSON.parse(r.gj);
    }
    const e = ECUADOR_CONTINENTAL_ENVELOPE;
    const inside = (await sql<{ ok: boolean }>`SELECT ST_Within(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geojson)}), 4326), ST_MakeEnvelope(${e.xmin}, ${e.ymin}, ${e.xmax}, ${e.ymax}, 4326)) AS ok`.execute(this.db)).rows[0]?.ok;
    if (!inside) return record('OUT_OF_SCOPE', 'OUTSIDE_ECUADOR_CONTINENTAL', mode, buffer && { radius: buffer.radius, basis: buffer.basis });

    // Productos vigentes (no retirados ni sustituidos) y sus teselas que tocan la geometría.
    const pick = async (datasetKey: string, layer: string) => {
      const prod = (await sql<{ id: string; product_version: string }>`
        SELECT p.id, p.product_version FROM satellite_raster_products p WHERE p.provider_code = ${RASTER_PROVIDER_CODE} AND p.dataset_key = ${datasetKey} AND p.layer = ${layer} AND NOT p.retired
          AND NOT EXISTS (SELECT 1 FROM satellite_raster_products s WHERE s.supersedes_id = p.id) ORDER BY p.registered_at DESC LIMIT 1`.execute(this.db)).rows[0];
      if (!prod) return null;
      const tiles = (await sql<{ tile_key: string; storage_ref: string; file_sha256: string }>`
        SELECT tile_key, storage_ref, file_sha256 FROM satellite_raster_tiles WHERE product_id = ${prod.id}
          AND ST_Intersects(bounds, ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geojson)}), 4326)) ORDER BY tile_key`.execute(this.db)).rows;
      return { prod, tiles };
    };
    const loss = await pick('HANSEN_GFC', 'lossyear');
    const baseline = await pick('JRC_GFC2020', 'forest2020');
    if (!loss || !baseline) throw conflict('RASTER_PRODUCTS_NOT_REGISTERED', 'Faltan productos de ráster registrados (Hansen lossyear y JRC GFC2020): no hay análisis posible.');
    if (!loss.tiles.length || !baseline.tiles.length) return record('NOT_ANALYZABLE', 'NO_REGISTERED_TILES', mode, buffer && { radius: buffer.radius, basis: buffer.basis });

    const req = (rule: RasterEdgeRule) => ({ geometry: geojson, edge_rule: rule, loss: { tile_refs: loss.tiles.map((t) => t.storage_ref), year_base: HANSEN_YEAR_BASE, from_year: fromYear },
      baseline: { tile_refs: baseline.tiles.map((t) => t.storage_ref), forest_values: FOREST_VALUES, fraction_min: fractionMin } });
    let applied: RasterEdgeRule = edgeRequested;
    let main: RasterAnalysisResult;
    let touching: RasterAnalysisResult;
    try {
      try { main = await analyzeRaster(req(applied)); } catch (err) {
        // Ventana demasiado grande para la ponderación exacta: respaldo DECLARADO a `center` (se guarda la regla aplicada).
        if (err instanceof AppError && applied === 'fraction' && err.code === 'WINDOW_TOO_LARGE_FOR_FRACTION') { applied = 'center'; main = await analyzeRaster(req(applied)); } else throw err;
      }
      touching = applied === 'all_touched' ? main : await analyzeRaster(req('all_touched'));
    } catch (err) {
      if (err instanceof AppError && err.code === 'GEOMETRY_OUTSIDE_TILES') return record('NOT_ANALYZABLE', 'GEOMETRY_OUTSIDE_TILES', mode, buffer && { radius: buffer.radius, basis: buffer.basis });
      throw err;
    }

    const limits = [LIMIT_SIGNAL, LIMIT_BASELINE, 'Resolución de 30 m: en parcelas pequeñas la incertidumbre es alta; se reportan píxeles y hectáreas.', LIMIT_NO_LOSS,
      ...(mode === 'POINT_BUFFER' ? ['La geometría analizada es un buffer ESTIMADO alrededor del punto (no la parcela): un resultado sin pérdida significa «sin pérdida detectada alrededor del punto».'] : []),
      ...(applied !== edgeRequested ? [`La regla de borde pedida (${edgeRequested}) no cabía en la ventana: se aplicó ${applied}, declarado en el resultado.`] : [])];
    const result = {
      schema: 'tl-raster-analysis-record/1', analysis: main,
      precautionary_upper_bound: { edge_rule: 'all_touched', loss_ha_from_year: touching.loss_ha_from_year, loss_ha_on_baseline_forest_from_year: touching.loss_ha_on_baseline_forest_from_year,
        loss_ha_on_baseline_forest_min_from_year: touching.loss_ha_on_baseline_forest_min_from_year, note: 'Cota precautoria: toda pérdida que toca la parcela.' },
      summary: { from_year: fromYear, loss_ha_from_year: main.loss_ha_from_year, loss_ha_on_baseline_forest_from_year: main.loss_ha_on_baseline_forest_from_year,
        loss_ha_on_baseline_forest_min_from_year: main.loss_ha_on_baseline_forest_min_from_year, forest_fraction_min: fractionMin, edge_rule_applied: applied },
    };
    const tiles = [
      ...loss.tiles.map((t) => ({ role: 'loss', product_id: loss.prod.id, product_version: loss.prod.product_version, ...t })),
      ...baseline.tiles.map((t) => ({ role: 'baseline', product_id: baseline.prod.id, product_version: baseline.prod.product_version, ...t })),
    ];
    return this.persist(user, orgId, plotId, dto.operation_id, requestId, plot.current_version_id, { ...base, status: 'COMPLETED', reason: null, mode, buffer, applied, tiles, result,
      products: { loss: loss.prod.id, baseline: baseline.prod.id }, limits });
  }

  private async persist(user: AuthUser, orgId: string, plotId: string, operationId: string, requestId: string | undefined, currentVersionId: string | null, a: {
    id: string; plotVersionId: string; geometryHash: string; edgeRequested: RasterEdgeRule; parameters: Record<string, unknown>; status: string; reason: string | null; mode: string;
    buffer?: { radius: number; basis: string }; applied: RasterEdgeRule | null; tiles: unknown[]; result: unknown; products: { loss: string; baseline: string } | null; limits: string[];
  }) {
    try {
      return await this.db.transaction().execute(async (trx) => {
        const previous = (await sql<{ id: string }>`SELECT id FROM satellite_raster_analyses a WHERE organization_id = ${orgId} AND plot_id = ${plotId}
          AND NOT EXISTS (SELECT 1 FROM satellite_raster_analyses s WHERE s.supersedes_id = a.id) ORDER BY requested_at DESC LIMIT 1`.execute(trx)).rows[0];
        const resultJson = a.result === null ? null : JSON.stringify(a.result);
        const row = (await sql<Row>`
          INSERT INTO satellite_raster_analyses (id, organization_id, plot_id, plot_version_id, geometry_hash, provider_code, status, reason_code, geometry_mode, buffer_radius_m, buffer_basis,
            edge_rule_requested, edge_rule_applied, parameters, loss_product_id, baseline_product_id, tiles, result, result_hash, limits, supersedes_id, requested_by, operation_id)
          VALUES (${a.id}, ${orgId}, ${plotId}, ${a.plotVersionId}, ${a.geometryHash}, ${RASTER_PROVIDER_CODE}, ${a.status}, ${a.reason}, ${a.mode}, ${a.buffer?.radius ?? null}, ${a.buffer?.basis ?? null},
            ${a.edgeRequested}, ${a.applied}, ${JSON.stringify(a.parameters)}::jsonb, ${a.products?.loss ?? null}, ${a.products?.baseline ?? null}, ${JSON.stringify(a.tiles)}::jsonb,
            ${resultJson}::jsonb, ${a.result === null ? null : sha(a.result)}, ${a.limits}, ${previous?.id ?? null}, ${user.id}, ${operationId}) RETURNING *`.execute(trx)).rows[0];
        await this.audit.record(trx, { organizationId: orgId, actorUserId: user.id, action: 'satellite.raster_analysis', entityType: 'plot', entityId: plotId, requestId, result: 'SUCCESS',
          reason: `${a.status}${a.reason ? ` ${a.reason}` : ''} · ${a.mode} · ${a.applied ?? a.edgeRequested}` });
        return { replayed: false, analysis: await this.viewWithComparison(row, currentVersionId, orgId, trx) };
      });
    } catch (err) {
      if (typeof err === 'object' && err && 'constraint' in err && (err as { constraint?: string }).constraint === 'sat_raster_analysis_one_successor') throw conflict('RASTER_ANALYSIS_CONCURRENT', 'Otro análisis de esta parcela se registró al mismo tiempo; vuelve a consultar.');
      throw err;
    }
  }

  async list(user: AuthUser, orgId: string, plotId: string) {
    const ctx = await this.ctxFor(user, orgId, SATELLITE_READ);
    const plot = await this.plots.load(this.db, ctx, plotId, 'read');
    const rows = (await sql<Row>`SELECT * FROM satellite_raster_analyses WHERE organization_id = ${orgId} AND plot_id = ${plotId} ORDER BY requested_at DESC`.execute(this.db)).rows;
    return { items: await Promise.all(rows.map((r) => this.viewWithComparison(r, plot.current_version_id, orgId))), note: 'Señal para revisión de un análisis propio sobre ráster abierto; no es deforestación ni conclusión de cumplimiento.' };
  }

  private async viewWithComparison(r: Row, currentVersionId: string | null, orgId: string, db: Kysely<Database> = this.db) {
    const result = r.result as { summary?: unknown; precautionary_upper_bound?: unknown } | null;
    const primary_comparison = await comparisonForRow(db, orgId, { plot_version_id: String(r.plot_version_id), status: String(r.status), geometry_mode: String(r.geometry_mode), parameters: r.parameters, summary: result?.summary, upper_bound: result?.precautionary_upper_bound });
    const computed_coverage = await computeForRasterAnalysis(db, orgId, { plot_version_id: String(r.plot_version_id), status: String(r.status), requested_at: r.requested_at as string | Date, tiles: r.tiles });
    return { ...this.view(r, currentVersionId), primary_comparison, computed_coverage };
  }

  /** Vista del registro: sin geometría. `applies_to_current_version` evita presentar como vigente un análisis de una versión anterior. */
  private view(r: Row, currentVersionId: string | null) {
    return {
      id: r.id, plot_id: r.plot_id, plot_version_id: r.plot_version_id, applies_to_current_version: r.plot_version_id === currentVersionId, provider_code: r.provider_code, role: 'CROSS_CHECK',
      status: r.status, reason_code: r.reason_code, geometry_mode: r.geometry_mode, buffer_radius_m: r.buffer_radius_m === null ? null : Number(r.buffer_radius_m), buffer_basis: r.buffer_basis,
      edge_rule_requested: r.edge_rule_requested, edge_rule_applied: r.edge_rule_applied, parameters: r.parameters, tiles: r.tiles, result: r.result, result_hash: r.result_hash, limits: r.limits,
      supersedes_id: r.supersedes_id, requested_at: r.requested_at,
    };
  }
}

const LIMIT_SIGNAL = 'Es una señal para revisión, no una conclusión: la pérdida de cobertura arbórea (cosecha, fuego, poda de sombra) no equivale a deforestación ni a incumplimiento.';
const LIMIT_BASELINE = 'La línea base JRC GFC2020 es una aproximación: no verifica 0,5 ha, 5 m ni la exclusión de plantaciones agrícolas; un cacaotal con sombra puede figurar como bosque 2020.';
const LIMIT_NO_LOSS = 'Un resultado sin pérdida no prueba ausencia de deforestación ni cumplimiento.';

@ApiTags('satellite')
@ApiBearerAuth()
@Controller('api/v1/organizations/:orgId')
export class RasterAnalysisController {
  constructor(private readonly service: RasterAnalysisService) {}

  @Post('plots/:plotId/raster-analyses') analyze(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) orgId: string, @Param('plotId', ParseUUIDPipe) plotId: string, @Body() dto: RequestRasterAnalysisDto, @Req() req: AuthedRequest) {
    return this.service.analyze(u, orgId, plotId, dto, req.requestId);
  }
  @Get('plots/:plotId/raster-analyses') list(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) orgId: string, @Param('plotId', ParseUUIDPipe) plotId: string) { return this.service.list(u, orgId, plotId); }
}
