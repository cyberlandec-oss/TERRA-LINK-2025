import { Inject, Injectable } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { DB } from '../db/database';
import type { Database } from '../db/schema';
import { LotsService } from '../lots/lots';
import { scaled } from '../traceability/kde-validator';
import type { TransferDispatchGate, TransferGateInput, TransferGateResult } from './custody-transfers';

/**
 * Compuerta de salida del traspaso — D4 opción (a) (propuesta `docs/decisiones/A03-PROPUESTA-D4-SALIDA-Y-ORIGEN-RECEPTORA.md` §3), adoptada por el propietario del producto
 * (instrucción del 2026-12-17: «continúa con la salida real entre organizaciones»). Es la condición MÍNIMA propia del traspaso; NO hereda la de D-34 (un traspaso no es un embarque):
 *   · el lote es de la emisora y la cantidad es positiva;
 *   · la calidad del lote está LIBERADA por una decisión humana registrada (no pendiente, no rechazada, no «sin insumos»);
 *   · la reserva activa y el estado «aceptado» los verifica el propio preflight (RESERVATION / STATUS), sin duplicarlos aquí.
 * No exige diligencia debida aprobada, conclusión de riesgo ni origen COMPLETO: con origen incompleto la salida se permite y el traspaso lo conserva INCOMPLETE en ambas
 * organizaciones (el origen desconocido sigue siendo desconocido). No hay bandera de omisión: devuelve cada causa no cumplida.
 */
@Injectable()
export class QualityTransferDispatchGate implements TransferDispatchGate {
  constructor(@Inject(DB) private readonly db: Kysely<Database>, private readonly lots: LotsService) {}

  async evaluate(i: TransferGateInput): Promise<TransferGateResult> {
    const causas: string[] = [];
    const lot = await this.db.selectFrom('lots').select(['id', 'lot_code', 'organization_id']).where('id', '=', i.lotId).executeTakeFirst();
    if (!lot || lot.organization_id !== i.senderOrgId) causas.push('el lote no pertenece a la organización emisora');
    if (!(scaled(i.quantity) > 0n)) causas.push('la cantidad debe ser positiva');
    if (lot && lot.organization_id === i.senderOrgId) {
      const q = this.lots.qualitySummary(await this.lots.quality(this.db, lot.id));
      if (q.status !== 'RELEASED_BY_HUMAN_DECISION') causas.push(`la calidad no está liberada por una decisión humana (${q.label})`);
    }
    if (causas.length) return { allowed: false, code: 'TRANSFER_DISPATCH_GATE_BLOCKED', message: `Salida bloqueada (D4 a): ${causas.join('; ')}.` };
    return { allowed: true, code: 'TRANSFER_DISPATCH_D4A_OK', message: 'Condición mínima de salida (D4 a) cumplida: lote de la emisora con calidad liberada por decisión humana. No exige diligencia debida aprobada ni origen completo; no es una conclusión regulatoria.' };
  }
}
