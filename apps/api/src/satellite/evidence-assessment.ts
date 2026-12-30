import { Body, Controller, Get, Inject, Injectable, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { DB } from '../db/database';
import type { Kysely } from 'kysely';
import type { Database } from '../db/schema';
import { AppError, conflict, forbidden, notFound } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authz/authorization.service';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { PlotsService } from '../plots/plots';
import { SATELLITE_READ } from './satellite';
import { computeForResult } from './coverage';

// SAT-07 F1: suficiencia de la evidencia satelital. Diseño: docs/decisiones/SAT-07-DISENO-SUFICIENCIA-EVIDENCIA-SATELITAL-2026-12-16.md.
// Cuatro conceptos separados: cobertura DECLARADA (la del proveedor, intacta), CALCULADA (NOT_COMPUTABLE hasta F4), SUFICIENCIA (decisión humana
// con motivo, aquí) y RIESGO (otro módulo). Esta decisión no convierte UNKNOWN en COVERED ni concluye regulatoriamente; no toca `satellite_results`.

export const SATELLITE_ASSESS_EVIDENCE = 'satellite:assess_evidence';
export const EVIDENCE_RULES_VERSION = 'SAT-07-F1/1';

export class AssessEvidenceDto {
  @ApiProperty({ description: 'Identificador de la operación (idempotencia).' })
  @IsUUID()
  operation_id!: string;

  @ApiProperty({ enum: ['SUFFICIENT', 'INSUFFICIENT'] })
  @IsIn(['SUFFICIENT', 'INSUFFICIENT'])
  sufficiency!: 'SUFFICIENT' | 'INSUFFICIENT';

  @ApiProperty({ description: 'Motivo de la decisión (3–500 caracteres).' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ description: 'Evaluación vigente que esta corrige. Obligatoria si el resultado ya tiene una.' })
  @IsOptional()
  @IsUUID()
  supersedes_id?: string;

  @ApiPropertyOptional({ description: 'Obligatorio (true) para declarar SUFFICIENT cuando el proveedor emitió una señal desfavorable (p. ej. risk_pcrop distinto de «low» o cobertura parcial): quien evalúa reconoce esa señal y la justifica (motivo ≥ 30 caracteres).' })
  @IsOptional()
  @IsBoolean()
  acknowledge_provider_signal?: boolean;
}

/**
 * Hallazgo 2026-12-30: se podía declarar «Suficiente» sin advertir que el propio proveedor pedía más información. Las señales se
 * LEEN tal como el proveedor las entregó (sin reinterpretarlas): columna de riesgo para cultivo perenne (cacao) distinta de «low»,
 * o cobertura declarada parcial / sin cobertura. No se bloquea la decisión humana; se exige reconocerla y justificarla.
 */
export function providerSignals(coverage: string, indicators: unknown): string[] {
  const out: string[] = [];
  const ind = indicators && typeof indicators === 'object' ? indicators as Record<string, unknown> : {};
  const pcrop = ind.risk_pcrop;
  if (typeof pcrop === 'string' && pcrop.trim() && pcrop.trim().toLowerCase() !== 'low') out.push(`El proveedor indica risk_pcrop = «${pcrop}» (no «low») para cultivo perenne.`);
  if (coverage === 'PARTIAL') out.push('El proveedor declara un análisis parcial (datasets no disponibles).');
  if (coverage === 'NOT_COVERED') out.push('El proveedor declara que el área no está cubierta.');
  return out;
}

@Injectable()
export class EvidenceAssessmentService {
  constructor(
    @Inject(DB) private readonly db: Kysely<Database>,
    private readonly authz: AuthorizationService,
    private readonly audit: AuditService,
    private readonly plots: PlotsService,
  ) {}

  private async ctxFor(user: AuthUser, orgId: string, perm: string) {
    const ctx = await this.authz.tenantContext(user, orgId);
    if (!ctx) throw notFound();
    if (!ctx.permissions.includes(perm as never)) throw forbidden();
    return ctx;
  }

  private view(r: { id: string; result_id: string; plot_version_id: string; geometry_hash: string; declared_coverage: string; computed_coverage: string; computed_basis: string | null; sufficiency: string; reason: string; rules_version: string; assessed_by: string; assessed_at: unknown; supersedes_id: string | null }, currentHash: string | null, superseded: boolean) {
    const stale = currentHash !== null && currentHash !== r.geometry_hash;
    return {
      id: r.id, result_id: r.result_id, plot_version_id: r.plot_version_id, geometry_hash: r.geometry_hash,
      declared_coverage: r.declared_coverage, computed_coverage: r.computed_coverage, computed_basis: r.computed_basis,
      sufficiency: r.sufficiency, reason: r.reason, rules_version: r.rules_version, assessed_by: r.assessed_by, assessed_at: r.assessed_at,
      supersedes_id: r.supersedes_id, superseded, stale,
      // Vigente = última de su cadena Y sobre la geometría actual. Una evaluación vencida se conserva y no cuenta.
      current: !superseded && !stale,
    };
  }

  async assess(user: AuthUser, orgId: string, resultId: string, dto: AssessEvidenceDto, requestId?: string) {
    const ctx = await this.ctxFor(user, orgId, SATELLITE_ASSESS_EVIDENCE);
    if (ctx.organizationStatus !== 'ACTIVE') throw forbidden('ORGANIZATION_SUSPENDED', 'La organización está suspendida; no admite nuevas operaciones.');

    const prior = await this.db.selectFrom('satellite_evidence_assessments').selectAll().where('organization_id', '=', orgId).where('operation_id', '=', dto.operation_id).executeTakeFirst();
    if (prior) {
      if (prior.result_id !== resultId) throw conflict('OPERATION_ID_REUSED', 'Ese identificador de operación ya se usó con otro resultado.');
      return { replayed: true, assessment: this.view(prior, null, false) };
    }

    const res = await this.db.selectFrom('satellite_results as r').innerJoin('satellite_jobs as j', (j) => j.onRef('j.organization_id', '=', 'r.organization_id').onRef('j.id', '=', 'r.job_id'))
      .select(['r.id', 'r.is_synthetic', 'r.coverage_status', 'r.indicators', 'j.plot_id', 'j.plot_version_id', 'j.geometry_hash', 'j.requested_by', 'j.scope'])
      .where('r.organization_id', '=', orgId).where('r.id', '=', resultId).executeTakeFirst();
    if (!res) throw notFound();
    // La parcela debe ser visible para quien evalúa (alcance); el UUID no concede acceso.
    await this.plots.load(this.db, ctx, res.plot_id, 'read');
    if (res.requested_by === user.id) throw new AppError(403, 'SEPARATION_OF_DUTIES', 'Quien encargó el análisis no puede declarar suficiente su evidencia: lo evalúa otra persona.');
    if (res.is_synthetic || res.scope === 'LOCAL_TRIAL') throw new AppError(422, 'EVIDENCE_NOT_ASSESSABLE', 'Un resultado sintético o de ensayo local no admite evaluación de suficiencia: no es evidencia operativa.');

    const latest = await this.latestFor(resultId, orgId);
    if (latest && dto.supersedes_id !== latest.id) throw conflict('ASSESSMENT_SUPERSEDES_REQUIRED', 'Este resultado ya tiene una evaluación vigente; indica cuál corriges con supersedes_id.');
    if (!latest && dto.supersedes_id) throw new AppError(422, 'ASSESSMENT_SUPERSEDES_INVALID', 'No hay evaluación previa que corregir.');

    const signals = providerSignals(res.coverage_status, res.indicators);
    if (dto.sufficiency === 'SUFFICIENT' && signals.length > 0 && (dto.acknowledge_provider_signal !== true || dto.reason.trim().length < 30)) {
      throw new AppError(422, 'PROVIDER_SIGNAL_NOT_ACKNOWLEDGED', 'El proveedor emitió una señal desfavorable: para declarar la evidencia suficiente debes reconocerla y justificar con al menos 30 caracteres por qué basta.',
        signals.map((m) => ({ field: 'acknowledge_provider_signal', reason: m })));
    }

    // F4: la cobertura CALCULADA se fija al evaluar, con las extensiones verificadas vigentes en ese momento (NOT_COMPUTABLE si no hay base). Informa; no decide.
    const calc = await computeForResult(this.db, orgId, resultId);
    const id = randomUUID();
    await this.db.transaction().execute(async (trx) => {
      await trx.insertInto('satellite_evidence_assessments').values({
        id, organization_id: orgId, result_id: resultId, plot_id: res.plot_id, plot_version_id: res.plot_version_id, geometry_hash: res.geometry_hash,
        declared_coverage: res.coverage_status, computed_coverage: calc.computed_coverage, computed_basis: calc.basis, sufficiency: dto.sufficiency, reason: dto.reason.trim(), rules_version: EVIDENCE_RULES_VERSION,
        assessed_by: user.id, supersedes_id: dto.supersedes_id ?? null, operation_id: dto.operation_id,
      }).execute();
      await this.audit.record(trx, {
        organizationId: orgId, actorUserId: user.id, action: 'satellite.evidence_assessed', entityType: 'satellite_evidence_assessment', entityId: id, requestId, result: 'SUCCESS',
        reason: dto.reason.trim(), after: { result_id: resultId, sufficiency: dto.sufficiency, declared_coverage: res.coverage_status, computed_coverage: calc.computed_coverage, supersedes_id: dto.supersedes_id ?? null, provider_signals: signals, provider_signal_acknowledged: signals.length > 0 && dto.acknowledge_provider_signal === true },
      });
    });
    const row = await this.db.selectFrom('satellite_evidence_assessments').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
    return { replayed: false, assessment: this.view(row, null, false) };
  }

  private async latestFor(resultId: string, orgId: string) {
    return this.db.selectFrom('satellite_evidence_assessments as a').select('a.id')
      .where('a.organization_id', '=', orgId).where('a.result_id', '=', resultId)
      .where((eb) => eb.not(eb.exists(eb.selectFrom('satellite_evidence_assessments as b').select('b.id').whereRef('b.supersedes_id', '=', 'a.id'))))
      .executeTakeFirst();
  }

  async forPlot(user: AuthUser, orgId: string, plotId: string) {
    const ctx = await this.ctxFor(user, orgId, SATELLITE_READ);
    const plot = await this.plots.load(this.db, ctx, plotId, 'read');
    const rows = await this.db.selectFrom('satellite_evidence_assessments').selectAll().where('organization_id', '=', orgId).where('plot_id', '=', plotId).orderBy('assessed_at', 'desc').execute();
    const currentHash = plot.current_version_id
      ? (await this.db.selectFrom('plot_versions').select('geometry_hash').where('organization_id', '=', orgId).where('id', '=', plot.current_version_id).executeTakeFirst())?.geometry_hash ?? null
      : null;
    const supers = new Set(rows.map((r) => r.supersedes_id).filter((x): x is string => !!x));
    return {
      plot_id: plotId,
      assessments: rows.map((r) => this.view(r, currentHash, supers.has(r.id))),
      can_assess: ctx.permissions.includes(SATELLITE_ASSESS_EVIDENCE as never),
      limits: ['La suficiencia es una decisión humana sobre la evidencia; no es cobertura del proveedor ni conclusión regulatoria.',
        'La cobertura calculada solo existe con un criterio vigente y extensiones de datasets verificadas por la plataforma; sin ellas figura como NOT_COMPUTABLE.',
        'Sin alertas no equivale a sin deforestación.'],
    };
  }
}

@ApiTags('satellite')
@ApiBearerAuth()
@Controller('api/v1/organizations/:orgId')
export class EvidenceAssessmentController {
  constructor(private readonly service: EvidenceAssessmentService) {}

  @Get('plots/:plotId/satellite/evidence-assessments')
  forPlot(@CurrentUser() user: AuthUser, @Param('orgId', ParseUUIDPipe) orgId: string, @Param('plotId', ParseUUIDPipe) plotId: string) {
    return this.service.forPlot(user, orgId, plotId);
  }

  @Post('satellite/results/:resultId/evidence-assessments')
  assess(@CurrentUser() user: AuthUser, @Param('orgId', ParseUUIDPipe) orgId: string, @Param('resultId', ParseUUIDPipe) resultId: string, @Body() dto: AssessEvidenceDto, @Req() req: AuthedRequest) {
    return this.service.assess(user, orgId, resultId, dto, req.requestId);
  }
}
