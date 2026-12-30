import { randomUUID } from 'crypto';

// D-57 / ADR-0010 — datos de ejemplo de una demo de autoservicio.
//
// Se cargan por la **API real** (los mismos endpoints que usan `seed-demo.ts` y las pruebas de integración): validación,
// historial, eventos, auditoría y cifrado son los de siempre. No hay atajo de base de datos ni permisos especiales: actúa
// la cuenta de sistema «Datos de ejemplo (DEMO)» como ORG_ADMIN de la organización de demo, y su autoría queda en la
// auditoría. Todos los datos son SINTÉTICOS y rotulados «(demo)»; las coordenadas son ficticias (zona de Calceta).
//
// El conjunto muestra a propósito lo que falta: un lote con origen completo y otro cuyo origen incluye una parcela sin
// geometría. Un faltante sigue siendo faltante: la demo no lo rellena.

export type HttpCall = <T = unknown>(method: 'GET' | 'POST', path: string, body?: unknown) => Promise<T>;

export interface SampleDataResult {
  products: number;
  producers: number;
  plots: number;
  lots: string[];
  /** Lote con origen completo (el que se comparte al comprador en su demo). */
  completeLotId: string | null;
}

const sq = (lon: number, lat: number, d: number) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });

const PRODUCTS = [
  { code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA' },
  { code: 'CACAO_FERMENTADO', name: 'Cacao fermentado', product_state: 'CACAO_FERMENTADO' },
  { code: 'CACAO_SECO', name: 'Cacao seco', product_state: 'CACAO_SECO' },
];

const PRODUCERS = [
  { producer_code: 'DEMO-P-001', first_name: 'María', last_name: 'Quijije (demo)', community: 'La Unión', parish: 'Calceta' },
  { producer_code: 'DEMO-P-002', first_name: 'Pedro', last_name: 'Menéndez (demo)', community: 'La Unión', parish: 'Calceta' },
  { producer_code: 'DEMO-P-003', legal_name: 'Finca Los Almendros (demo)', community: 'El Carmen', parish: 'Quiroga' },
  { producer_code: 'DEMO-P-004', first_name: 'Lucía', last_name: 'Palma (demo)', community: 'Río Chico', parish: 'Membrillo' },
];

// Parcela → productor, y su geometría (null = sin geometría: el faltante se muestra, no se inventa).
const PLOTS: Array<{ plot_code: string; producer: string; name: string; geometry: Record<string, unknown> | null; area: number }> = [
  { plot_code: 'DEMO-PAR-001', producer: 'DEMO-P-001', name: 'Lote del río (demo)', geometry: sq(-80.1621, -0.8512, 0.0012), area: 2.5 },
  { plot_code: 'DEMO-PAR-002', producer: 'DEMO-P-002', name: 'Loma alta (demo)', geometry: { type: 'Point', coordinates: [-80.1588, -0.8475] }, area: 1.2 },
  { plot_code: 'DEMO-PAR-003', producer: 'DEMO-P-003', name: 'Los Almendros norte (demo)', geometry: sq(-80.1702, -0.8601, 0.0015), area: 4 },
  { plot_code: 'DEMO-PAR-004', producer: 'DEMO-P-004', name: 'Membrillo (demo)', geometry: null, area: 1.8 },
];

/** Carga el conjunto en una organización. Lanza ante cualquier rechazo de la API (el llamador registra el fallo). */
export async function loadSampleData(call: HttpCall, orgId: string): Promise<SampleDataResult> {
  const base = `/api/v1/organizations/${orgId}`;
  const today = new Date().toISOString().slice(0, 10);

  const productIds = new Map<string, string>();
  for (const p of PRODUCTS) {
    const r = await call<{ id: string }>('POST', `${base}/products`, { ...p, unit: 'KG', scientific_name: 'Theobroma cacao' });
    productIds.set(p.code, r.id);
  }
  const centro = (await call<{ id: string }>('POST', `${base}/locations`, { code: 'DEMO-CA-01', name: 'Centro de acopio (demo)', location_type: 'COLLECTION_CENTER' })).id;

  const producerIds = new Map<string, string>();
  for (const p of PRODUCERS) producerIds.set(p.producer_code, (await call<{ id: string }>('POST', `${base}/producers`, p)).id);

  const plotIds = new Map<string, string>();
  for (const pl of PLOTS) {
    const id = (await call<{ id: string }>('POST', `${base}/plots`, { producer_id: producerIds.get(pl.producer), plot_code: pl.plot_code, name: pl.name, crop: 'Cacao' })).id;
    if (pl.geometry) {
      await call('POST', `${base}/plots/${id}/geometry-versions`, {
        expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry: pl.geometry, area_declared_ha: pl.area, notes: 'Geometría sintética de demostración',
      });
    }
    plotIds.set(pl.plot_code, id);
  }

  const entrega = async (producer: string, plot: string, kg: string) => {
    const d = (await call<{ delivery: { id: string } }>('POST', `${base}/deliveries`, {
      operation_id: randomUUID(), producer_id: producerIds.get(producer), product_id: productIds.get('CACAO_BABA'),
      delivery_date: today, quantity_declared: kg, unit: 'KG', origins: [{ plot_id: plotIds.get(plot) }], register: true,
    })).delivery;
    const rec = (await call<{ reception_id: string }>('POST', `${base}/deliveries/${d.id}/receptions`, {
      operation_id: randomUUID(), location_id: centro, received_at: new Date().toISOString(),
      weighing: { method: 'Báscula sintética (demo)', quantity: kg, unit: 'KG', weighed_on: today },
    })).reception_id;
    return { rec, kg };
  };
  const lote = async (inputs: Array<{ rec: string; kg: string }>) =>
    (await call<{ lot: { id: string } }>('POST', `${base}/lots`, { operation_id: randomUUID(), inputs: inputs.map((i) => ({ reception_id: i.rec, quantity: i.kg })) })).lot.id;

  // Lote A: origen completo (dos parcelas con geometría). Lote B: incluye la parcela sin geometría.
  const completo = await lote([await entrega('DEMO-P-001', 'DEMO-PAR-001', '420'), await entrega('DEMO-P-003', 'DEMO-PAR-003', '380')]);
  const incompleto = await lote([await entrega('DEMO-P-002', 'DEMO-PAR-002', '250'), await entrega('DEMO-P-004', 'DEMO-PAR-004', '310')]);

  return { products: PRODUCTS.length, producers: PRODUCERS.length, plots: PLOTS.length, lots: [completo, incompleto], completeLotId: completo };
}
