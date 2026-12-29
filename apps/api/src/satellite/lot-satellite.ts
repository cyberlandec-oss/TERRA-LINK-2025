import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { createHash } from 'crypto';
import { CurrentUser, type AuthUser, type AuthedRequest } from '../auth/auth';
import { AppError, forbidden, notFound } from '../common/errors';
import { AuthorizationService } from '../authz/authorization.service';
import { LotsService } from '../lots/lots';
import { OPERATIONS } from './provider';
import { SATELLITE_REQUEST, SatelliteService } from './satellite';

// A4 · Análisis satelital en el día a día, desde el LOTE: estado de sus parcelas de origen y encargo en bloque.
//
// No hay un camino nuevo de autorización: las parcelas salen del detalle del lote (solo las que el usuario puede leer) y cada encargo pasa por
// `SatelliteService.request`, con sus permisos (`satellite:request`, `plot:read_geometry`), su proveedor, su idempotencia y su auditoría. El
// encargo en bloque es la suma de encargos por parcela: cada uno se registra por separado y una parcela que no se puede analizar se informa,
// sin detener las demás. Un análisis encargado o terminado NO es una conclusión: la lectura de la pantalla lo dice.

const MAX_PARCELAS = 200;

class AnalizarLoteDto {
  @ApiProperty({ description: 'Identificador de la operación (idempotencia). Cada parcela deriva el suyo.' }) @IsUUID() operation_id!: string;
  @ApiPropertyOptional({ enum: OPERATIONS as unknown as string[], description: 'Por omisión, la primera operación que declara el proveedor' })
  @IsOptional() @IsIn(OPERATIONS as unknown as string[]) operation?: string;
}

/** operation_id determinista por parcela: repetir el encargo del lote no duplica ningún análisis. */
function operacionDeParcela(base: string, plotId: string): string {
  const h = createHash('sha256').update(`lote-satelital:${base}:${plotId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

type Vista = Awaited<ReturnType<SatelliteService['forPlot']>>;
type Trabajo = Vista['jobs'][number];

@Injectable()
export class LotSatelliteService {
  constructor(private readonly lots: LotsService, private readonly satellite: SatelliteService, private readonly authz: AuthorizationService) {}

  /** Parcelas de origen visibles para quien consulta (el detalle del lote ya aplica permiso y alcance). */
  private async parcelas(user: AuthUser, orgId: string, lotId: string) {
    const lote = await this.lots.lotDetail(user, orgId, lotId) as { lot_code: string; upstream: { receptions: Array<{ plot_links: Array<{ id: string; code: string }>; plots_restricted: boolean }> } };
    const mapa = new Map<string, string>();
    for (const r of lote.upstream.receptions) for (const p of r.plot_links) mapa.set(p.id, p.code);
    const restringidas = lote.upstream.receptions.some((r) => r.plots_restricted);
    return { lot_code: lote.lot_code, parcelas: [...mapa].map(([id, code]) => ({ id, code })).sort((a, b) => a.code.localeCompare(b.code)), restringidas };
  }

  async estado(user: AuthUser, orgId: string, lotId: string) {
    const { lot_code, parcelas, restringidas } = await this.parcelas(user, orgId, lotId);
    const filas = [];
    let operaciones: string[] = [];
    let puede = false; let motivo: string | null = null; let ensayo = false;
    for (const p of parcelas.slice(0, MAX_PARCELAS)) {
      const v = await this.satellite.forPlot(user, orgId, p.id);
      if (v.can_request) { puede = true; if (!operaciones.length) operaciones = [...v.supported_operations]; } else motivo ??= v.request_blocked_reason;
      ensayo ||= v.ensayo_mode;
      filas.push({ plot_id: p.id, plot_code: p.code, analysis_status: v.analysis_status, can_request: v.can_request, request_blocked_reason: v.request_blocked_reason, latest: ultimo(v.jobs) });
    }
    return {
      lot_id: lotId, lot_code, plots: filas, truncated: parcelas.length > MAX_PARCELAS, plots_restricted: restringidas,
      can_request: puede, request_blocked_reason: puede ? null : (motivo ?? (parcelas.length ? null : 'El lote no tiene parcelas de origen visibles.')),
      supported_operations: operaciones, ensayo_mode: ensayo,
      summary: {
        total: filas.length,
        with_result: filas.filter((f) => f.analysis_status === 'RESULT_AVAILABLE').length,
        in_progress: filas.filter((f) => f.analysis_status === 'IN_PROGRESS').length,
        not_evaluated: filas.filter((f) => f.analysis_status === 'NOT_EVALUATED').length,
      },
      note: 'Cada parcela se analiza por separado con su versión geométrica vigente. Un resultado del proveedor no es una conclusión jurídica ni prueba por sí solo la ausencia de deforestación.',
    };
  }

  async analizar(user: AuthUser, orgId: string, lotId: string, dto: AnalizarLoteDto, requestId?: string) {
    const ctx = await this.authz.tenantContext(user, orgId);
    if (!ctx) throw notFound();
    if (!(ctx.permissions as string[]).includes(SATELLITE_REQUEST)) throw forbidden('PERMISSION_DENIED', 'Tu rol no encarga análisis satelitales.');
    const { parcelas } = await this.parcelas(user, orgId, lotId);
    if (!parcelas.length) throw new AppError(422, 'LOT_WITHOUT_VISIBLE_PLOTS', 'El lote no tiene parcelas de origen visibles que analizar.');
    if (parcelas.length > MAX_PARCELAS) throw new AppError(422, 'LOT_TOO_MANY_PLOTS', `El lote tiene más de ${MAX_PARCELAS} parcelas: analízalas por grupos desde cada parcela.`);
    const resultados = [];
    for (const p of parcelas) {
      const v = await this.satellite.forPlot(user, orgId, p.id);
      const operacion = dto.operation ?? v.supported_operations[0];
      if (!v.can_request || !operacion) { resultados.push({ plot_id: p.id, plot_code: p.code, outcome: 'SKIPPED', code: 'CANNOT_REQUEST', message: v.request_blocked_reason ?? 'No se puede encargar un análisis.' }); continue; }
      const enCurso = v.jobs.find((j) => (j.status === 'REQUESTED' || j.status === 'RUNNING') && j.operation === operacion);
      if (enCurso) { resultados.push({ plot_id: p.id, plot_code: p.code, outcome: 'ALREADY_IN_PROGRESS', job_id: enCurso.id }); continue; }
      try {
        const r = await this.satellite.request(user, orgId, p.id, { operation_id: operacionDeParcela(dto.operation_id, p.id), operation: operacion as never }, requestId);
        resultados.push({ plot_id: p.id, plot_code: p.code, outcome: r.replayed ? 'REPLAYED' : 'REQUESTED', job_id: r.job.id });
      } catch (err) {
        // Una parcela que no se puede analizar (sin geometría, sin permiso sobre ella, operación no soportada) no detiene las demás.
        if (!(err instanceof AppError)) throw err;
        resultados.push({ plot_id: p.id, plot_code: p.code, outcome: 'SKIPPED', code: err.code, message: err.message });
      }
    }
    return {
      lot_id: lotId, results: resultados,
      requested: resultados.filter((r) => r.outcome === 'REQUESTED').length,
      skipped: resultados.filter((r) => r.outcome === 'SKIPPED').length,
      note: 'Se encargó un análisis por parcela. Corren fuera de la petición: el estado se actualiza al consultar el lote o cada parcela.',
    };
  }
}

function ultimo(jobs: Trabajo[]) {
  const j = jobs.find((x) => !x.is_ensayo) ?? jobs[0];
  return j ?? null;
}

@ApiTags('Satélite')
@ApiBearerAuth()
@Controller('api/v1/organizations/:orgId/lots/:lotId/satellite')
export class LotSatelliteController {
  constructor(private readonly service: LotSatelliteService) {}

  @Get() @ApiOperation({ summary: 'Estado satelital de las parcelas de origen del lote', description: 'Solo las parcelas que el usuario puede leer. Requiere satellite:read.' })
  estado(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('lotId', ParseUUIDPipe) l: string) { return this.service.estado(u, o, l); }

  @Post('analyses') @ApiOperation({ summary: 'Analizar todas las parcelas de origen del lote', description: 'Un encargo por parcela, con los mismos permisos, proveedor, idempotencia y auditoría que el encargo de una parcela. Las que no se pueden analizar se informan sin detener las demás.' })
  analizar(@CurrentUser() u: AuthUser, @Param('orgId', ParseUUIDPipe) o: string, @Param('lotId', ParseUUIDPipe) l: string, @Body() dto: AnalizarLoteDto, @Req() req: AuthedRequest) { return this.service.analizar(u, o, l, dto, req.requestId); }
}
