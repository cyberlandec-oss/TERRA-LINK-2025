// Fase 3 del EJEMPLO COMPLETO: de la finca al lote exportable, con el rol que corresponde a cada paso.
//   node e2e/review/ejemplo-completo/3-cadena-fisica.mjs
//   recepcion.acopio  · registra cada entrega con su parcela de origen, la pesa a la llegada (peso real), anota si llega en baba (húmedo) o seco,
//                       toma la muestra con humedad, fermentación e impurezas, y sube la guía de remisión y la liquidación de compra (PDF ficticios).
//   calidad.acopio    · registra el resultado del análisis y LIBERA (o retiene) cada recepción.
//   recepcion.acopio  · forma los lotes de entrada.
//   admin.cooperativa · beneficio: FERMENTACIÓN (baba → fermentado, con escurrido) y SECADO (fermentado → seco, con merma y humedad final %BH).
//   eudr.cooperativa  · revisa y acepta los soportes de las entregas (otra persona).
// Resultado: LOTE A (cacao en baba beneficiado por la cooperativa) y LOTE B (cacao que los productores entregaron ya seco).
// Idempotente por marca: si los lotes ya existen (validation-results/ejemplo-completo/fase3.json) no se repite.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, HOY, aviso, exige, lista, organizacion, paso, q, uuid } from './comun.mjs';

const DIR = join('validation-results', 'ejemplo-completo');
const DOCS = join(DIR, 'documentos');
const ESTADO = join(DIR, 'fase3.json');
if (existsSync(ESTADO)) { console.log(`Ya ejecutada: ${readFileSync(ESTADO, 'utf8').slice(0, 300)}`); process.exit(0); }
const { org, B } = await organizacion();
console.log(`\n== Fase 3 · ${org.name}: entregas, recepción, calidad, lotes y beneficio ==\n`);

const productos = lista(exige(await q('admin.cooperativa', 'GET', `${B}/products`), [200], 'productos'));
const prod = (c) => productos.find((p) => p.code === c).id;
const centro = lista(exige(await q('admin.cooperativa', 'GET', `${B}/locations`), [200], 'centros')).find((l) => l.location_type === 'COLLECTION_CENTER' && l.status === 'ACTIVE');
const parcelas = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
const productores = lista(exige(await q('admin.cooperativa', 'GET', `${B}/producers?limit=100`), [200], 'productores'));
const pid = (c) => productores.find((p) => p.producer_code === c).id;
const plot = (c) => parcelas.find((p) => p.plot_code === c).id;
const hace = (d, h = 8) => { const x = new Date(Date.now() - d * 86400000); x.setUTCHours(h + 5, 30, 0, 0); return x; };

// Entregas de ejemplo. estado BABA = llega húmedo (en baba) · SECO = el productor ya fermentó y secó en su finca.
// Pesos en KG. declarado = lo que dice la guía; pesado = báscula del acopio a la llegada.
const ENTREGAS = [
  { lote: 'A', prod: 'DEMO-RV-001', parcelas: [['DEMO-PAR-001', 300], ['DEMO-PAR-006', 140]], estado: 'BABA', declarado: '440', pesado: '436.5', humedad: '58.4', dias: 9 },
  { lote: 'A', prod: 'DEMO-RV-002', parcelas: [['DEMO-PAR-002', 310]], estado: 'BABA', declarado: '310', pesado: '310', humedad: '57.1', dias: 9 },
  { lote: 'A', prod: 'DEMO-RV-003', parcelas: [['DEMO-PAR-003', 380]], estado: 'BABA', declarado: '380', pesado: '377.2', humedad: '59.0', dias: 8 },
  { lote: 'A', prod: 'DEMO-RV-004', parcelas: [['DEMO-PAR-004', 650]], estado: 'BABA', declarado: '650', pesado: '648', humedad: '56.8', dias: 8 },
  { lote: 'A', prod: 'DEMO-RV-005', parcelas: [['DEMO-PAR-005', 270]], estado: 'BABA', declarado: '270', pesado: '270', humedad: '58.0', dias: 8 },
  { lote: 'B', prod: 'DEMO-RV-006', parcelas: [['DEMO-PAR-010', 180]], estado: 'SECO', declarado: '180', pesado: '179.4', humedad: '7.4', ferm: '78', imp: '0.8', dias: 6 },
  { lote: 'B', prod: 'DEMO-RV-008', parcelas: [['DEMO-PAR-008', 160]], estado: 'SECO', declarado: '160', pesado: '160', humedad: '7.1', ferm: '81', imp: '0.6', dias: 6 },
  { lote: 'B', prod: 'DEMO-RV-009', parcelas: [['DEMO-PAR-009', 120]], estado: 'SECO', declarado: '120', pesado: '119.1', humedad: '7.8', ferm: '74', imp: '1.1', dias: 5 },
  { lote: 'B', prod: 'DEMO-RV-010', parcelas: [['PWA-DEMO-062002', 60], ['PWA-DEMO-081266', 50], ['PWA-DEMO-838208', 40]], estado: 'SECO', declarado: '150', pesado: '150', humedad: '7.0', ferm: '80', imp: '0.7', dias: 5 },
];

// Soportes de entrega (guía de remisión + liquidación de compra), generados como PDF ficticio
const PRECIO = { BABA: 1.45, SECO: 3.6 }; // USD/kg, ficticio
const spec = [];
for (const [i, e] of ENTREGAS.entries()) {
  const p = productores.find((x) => x.producer_code === e.prod);
  const nom = p.display_name ?? p.legal_name ?? `${p.first_name} ${p.last_name}`;
  const comunes = [['Productor', `${nom} (${e.prod})`], ['Producto', e.estado === 'BABA' ? 'Cacao en baba (húmedo)' : 'Cacao seco'], ['Parcelas de origen', e.parcelas.map(([c, k]) => `${c}: ${k} kg`).join(' · ')], ['Destino', centro.name]];
  spec.push({ file: `guia_remision_${e.prod}.pdf`, kind: 'pdf', title: `Guía de remisión de la entrega de ${e.prod}`, issuer: 'Cooperativa Río Verde (ejemplo) · transporte del productor', number: `EJ-GR-001-${String(i + 1).padStart(6, '0')}`,
    issued: hace(e.dias).toISOString().slice(0, 10), fields: [...comunes, ['Peso declarado', `${e.declarado} kg`], ['Transporte', 'Camioneta del productor (placa ficticia EJ-0000)']] });
  const total = (Number(e.pesado) * PRECIO[e.estado]).toFixed(2);
  spec.push({ file: `liquidacion_${e.prod}.pdf`, kind: 'pdf', title: `Liquidación de compra a ${e.prod}`, issuer: 'Cooperativa Río Verde (ejemplo)', number: `EJ-LC-001-${String(i + 1).padStart(6, '0')}`,
    issued: hace(e.dias).toISOString().slice(0, 10), fields: [...comunes, ['Peso recibido (báscula)', `${e.pesado} kg`], ['Humedad a la llegada', `${e.humedad} %`], ['Precio', `${PRECIO[e.estado]} USD/kg (ficticio)`], ['Total pagado', `${total} USD (ficticio)`]] });
}
writeFileSync(join(DOCS, 'especificacion-entregas.json'), JSON.stringify(spec, null, 1));
execFileSync('python3', ['e2e/review/ejemplo-completo/generar_documentos.py', join(DOCS, 'especificacion-entregas.json'), DOCS], { stdio: 'inherit' });

async function subirSoporte(e, archivo, titulo) {
  const fd = new FormData();
  fd.set('operation_id', uuid()); fd.set('document_type', 'DELIVERY_SUPPORT'); fd.set('owner_type', 'producer'); fd.set('owner_id', pid(e.prod)); fd.set('title', `${titulo} (${F})`);
  fd.set('issuer', 'Cooperativa Río Verde (ejemplo)'); fd.set('issued_at', hace(e.dias).toISOString().slice(0, 10));
  fd.set('file', new Blob([readFileSync(join(DOCS, archivo))], { type: 'application/pdf' }), archivo);
  const d = exige(await q('recepcion.acopio', 'POST', `${B}/documents`, fd), [201], `soporte ${archivo}`).document;
  for (let k = 0; k < 30; k++) {
    const v = (exige(await q('eudr.cooperativa', 'GET', `${B}/documents/${d.id}`), [200], 'documento').versions ?? [])[0];
    if (v?.scan?.status && v.scan.status !== 'PENDING') break;
    await new Promise((r) => setTimeout(r, 800));
  }
  exige(await q('eudr.cooperativa', 'POST', `${B}/documents/${d.id}/versions/${d.versions[0].id}/reviews`, { decision: 'ACCEPTED', reason: `${F}: soporte legible y coherente con la entrega (revisión de ejemplo).` }), [200, 201], 'revisión de soporte');
  return d.versions[0].id;
}

const recepciones = { A: [], B: [] };
const filas = [];
for (const e of ENTREGAS) {
  const llegada = hace(e.dias);
  const cosecha = new Date(llegada.getTime() - 3 * 86400000).toISOString().slice(0, 10);
  // 1) Entrega registrada por el operador de recepción, con su origen por parcela
  const previas = lista((await q('admin.cooperativa', 'GET', `${B}/deliveries?producer_id=${pid(e.prod)}`)).b);
  const previa = previas.find((d) => d.quantity_declared?.value === e.declarado && String(d.delivery_date).slice(0, 10) === llegada.toISOString().slice(0, 10));
  const ent = previa ?? exige(await q('recepcion.acopio', 'POST', `${B}/deliveries`, { operation_id: uuid(), producer_id: pid(e.prod), product_id: prod(e.estado === 'BABA' ? 'CACAO_BABA' : 'CACAO_SECO'),
    location_id: centro.id, delivery_date: llegada.toISOString().slice(0, 10), quantity_declared: e.declarado, unit: 'KG', harvest_period: { precision: 'DAY', start: cosecha, end: cosecha },
    origins: e.parcelas.map(([c, k]) => ({ plot_id: plot(c), quantity: String(k) })),
    notes: `${e.estado === 'BABA' ? 'Llega EN BABA (húmedo), en sacos de yute.' : 'Llega SECO, fermentado y secado en la finca del productor.'} ${F}.`, register: true }), [201], `entrega ${e.prod}`).delivery;
  paso('recepcion.acopio', `entrega ${ent.delivery_code ?? ent.code} de ${e.prod}: ${e.declarado} kg ${e.estado === 'BABA' ? 'en baba' : 'seco'} declarados · origen ${e.parcelas.map(([c]) => c).join(', ')}`);
  let actual = exige(await q('admin.cooperativa', 'GET', `${B}/deliveries/${ent.id}`), [200], 'entrega');
  // 2) Soportes: guía de remisión y liquidación de compra (sube recepción; vincula la administración, que puede consultar documentos)
  if ((actual.supports ?? []).length < 2) for (const [archivo, kind, titulo] of [[`guia_remision_${e.prod}.pdf`, 'REMISSION_GUIDE', `Guía de remisión de la entrega de ${e.prod}`], [`liquidacion_${e.prod}.pdf`, 'PURCHASE_SETTLEMENT', `Liquidación de compra a ${e.prod}`]]) {
    const vid = await subirSoporte(e, archivo, titulo);
    exige(await q('admin.cooperativa', 'POST', `${B}/deliveries/${ent.id}/supports`, { operation_id: uuid(), document_version_id: vid, support_kind: kind }), [201], 'vincular soporte');
  }
  paso('recepcion.acopio', `   guía de remisión y liquidación de compra subidas por recepción, aceptadas por eudr y vinculadas por la administración`);
  // 3) Recepción: pesaje a la llegada y muestra con sus mediciones
  const medidas = [{ parameter: 'MOISTURE', value: e.humedad, unit: '%' }];
  if (e.ferm) medidas.push({ parameter: 'FERMENTATION', value: e.ferm, unit: '% (corte)' });
  if (e.imp) medidas.push({ parameter: 'IMPURITIES', value: e.imp, unit: '%' });
  const rec = actual.receptions?.length ? { reception_id: actual.receptions[0].id } : exige(await q('recepcion.acopio', 'POST', `${B}/deliveries/${ent.id}/receptions`, { operation_id: uuid(), location_id: centro.id, received_at: llegada.toISOString(),
    weighing: { method: 'Báscula de plataforma 1 t del acopio Calceta', quantity: e.pesado, unit: 'KG', weighed_on: llegada.toISOString().slice(0, 10) },
    notes: `Estado a la llegada: ${e.estado === 'BABA' ? 'EN BABA (húmedo)' : 'SECO'}. Diferencia con lo declarado: ${(Number(e.declarado) - Number(e.pesado)).toFixed(1)} kg (escurrido/sacos).`,
    quality_sample: { sample_reference: `M-${e.prod}-${llegada.toISOString().slice(5, 10)}`, result: { method: e.estado === 'BABA' ? 'Medidor de humedad portátil para cacao en baba' : 'Medidor de humedad + prueba de corte de 100 granos', measurements: medidas } } }), [201], `recepción ${e.prod}`);
  const recId = rec.reception_id;
  paso('recepcion.acopio', `   recibido ${e.pesado} kg (báscula) · humedad ${e.humedad} %${e.ferm ? ` · fermentación ${e.ferm} % · impurezas ${e.imp} %` : ''}`);
  // 4) Calidad: resultado y decisión de liberación
  const vista = exige(await q('calidad.acopio', 'GET', `${B}/deliveries/${ent.id}`), [200], 'entrega');
  const recep = vista.receptions.find((r) => r.id === recId) ?? vista.receptions.at(-1);
  const muestra = recep.quality.samples[0].id;
  exige(await q('calidad.acopio', 'POST', `${B}/deliveries/${ent.id}/receptions/${recep.id}/quality-samples/${muestra}/results`, { operation_id: uuid(),
    method: e.estado === 'BABA' ? 'Inspección de cacao en baba: color, olor, ausencia de placenta y materias extrañas' : 'Análisis de grano seco: humedad, prueba de corte e impurezas',
    measurements: medidas, decision: 'RELEASED', limits_version: e.estado === 'BABA' ? 'LIMITES-EJEMPLO-BABA-2026' : 'LIMITES-EJEMPLO-SECO-2026 (humedad ≤ 8 %)',
    decision_reason: `${F}: cumple los límites de ejemplo para ${e.estado === 'BABA' ? 'cacao en baba' : 'cacao seco'}; se libera al lote.` }), [201], 'resultado de calidad');
  paso('calidad.acopio', `   calidad LIBERADA para ${e.prod}`);
  recepciones[e.lote].push({ reception_id: recep.id, quantity: e.pesado });
  filas.push({ ...e, entrega: ent.delivery_code ?? ent.code, delivery_id: ent.id, reception_id: recep.id });
}

// 5) Lotes de entrada
const crear = async (ins, nombre) => {
  const l = exige(await q('recepcion.acopio', 'POST', `${B}/lots`, { operation_id: uuid(), inputs: ins }), [201], `lote ${nombre}`).lot;
  paso('recepcion.acopio', `lote ${l.lot_code} formado (${nombre}) con ${ins.length} recepciones · ${ins.reduce((a, x) => a + Number(x.quantity), 0).toFixed(1)} kg`);
  return l;
};
const loteBaba = await crear(recepciones.A, 'cacao en baba de RV-001 a RV-005');
const loteB = await crear(recepciones.B, 'cacao seco entregado por RV-006, 008, 009 y 010');

// 6) Beneficio del lote en baba: fermentación y secado (merma y humedad final)
async function proceso(tipo, entrada, cantidad, salidaCodigo, salida, perdida, humedad) {
  const run = exige(await q('admin.cooperativa', 'POST', `${B}/process-runs`, { operation_id: uuid(), process_type: tipo, output_product_id: prod(salidaCodigo),
    notes: tipo === 'FERMENTATION' ? 'Fermentación en cajones de madera, 6 días, con volteos a las 48 h y 96 h.' : 'Secado al sol en tendales de caña, 5 días, con rastrillado periódico.' }), [201], `proceso ${tipo}`);
  const id = run.id ?? run.run?.id ?? run.process_run?.id;
  exige(await q('admin.cooperativa', 'POST', `${B}/process-runs/${id}/start`, { operation_id: uuid(), started_at: hace(tipo === 'FERMENTATION' ? 7 : 2).toISOString(), inputs: [{ lot_id: entrada, quantity: cantidad }] }), [200], `inicio ${tipo}`);
  const cierre = exige(await q('admin.cooperativa', 'POST', `${B}/process-runs/${id}/close`, { operation_id: uuid(), closed_at: hace(tipo === 'FERMENTATION' ? 2 : 0, 6).toISOString(), outputs: [{ quantity: salida }], loss_quantity: perdida,
    ...(humedad ? { moisture: { value: humedad, unit: '%BH', method: 'Medidor de humedad de granos calibrado (ejemplo)' } } : {}) }), [200], `cierre ${tipo}`);
  const out = (cierre.outputs ?? cierre.run?.outputs ?? cierre.output_lots ?? [])[0];
  const lotId = out?.lot_id ?? out?.lot?.id ?? out?.id;
  const lot = exige(await q('admin.cooperativa', 'GET', `${B}/lots/${lotId}`), [200], 'lote de salida');
  return lot.lot ?? lot;
}
const totalBaba = recepciones.A.reduce((a, x) => a + Number(x.quantity), 0);
const fermentado = (totalBaba * 0.86).toFixed(1);
const perdidaFerm = (totalBaba - Number(fermentado)).toFixed(1);
const loteFerm = await proceso('FERMENTATION', loteBaba.id, totalBaba.toFixed(1), 'CACAO_FERMENTADO', fermentado, perdidaFerm);
paso('admin.cooperativa', `fermentación: ${totalBaba.toFixed(1)} kg en baba → ${fermentado} kg fermentado (escurrido ${perdidaFerm} kg) · lote ${loteFerm.lot_code}`);
const seco = (totalBaba * 0.385).toFixed(1);
const perdidaSec = (Number(fermentado) - Number(seco)).toFixed(1);
const loteA = await proceso('DRYING', loteFerm.id, fermentado, 'CACAO_SECO', seco, perdidaSec, '7.0');
paso('admin.cooperativa', `secado: ${fermentado} kg fermentado → ${seco} kg seco (merma ${perdidaSec} kg; rendimiento ${(Number(seco) / totalBaba * 100).toFixed(1)} % sobre baba; humedad final 7.0 %BH) · lote ${loteA.lot_code}`);

const estado = { fecha: HOY, loteA: { id: loteA.id, code: loteA.lot_code, kg: seco }, loteB: { id: loteB.id, code: loteB.lot_code, kg: recepciones.B.reduce((a, x) => a + Number(x.quantity), 0).toFixed(1) },
  intermedios: { baba: loteBaba.lot_code, fermentado: loteFerm.lot_code }, entregas: filas.map(({ entrega, prod, estado: est, declarado, pesado, humedad, ferm, imp, lote }) => ({ entrega, prod, estado: est, declarado, pesado, humedad, ferm, imp, lote })) };
writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
console.log(`\nLOTE A ${loteA.lot_code} (${seco} kg seco) · LOTE B ${loteB.lot_code} (${estado.loteB.kg} kg seco)`);
