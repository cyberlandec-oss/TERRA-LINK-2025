// Fase 5 del EJEMPLO COMPLETO: cierre de la diligencia tras los bloqueos que la fase 4 mostró, embarque, despacho y vista del comprador europeo.
//   node e2e/review/ejemplo-completo/5-cierre-diligencia.mjs
// La fase 4 dejó ambos expedientes BLOQUEADOS por motivos correctos de la plataforma: (1) la suficiencia del análisis satelital la decide OTRA persona
// que quien lo encargó; (2) las carencias del riesgo no pueden despacharse como «no aplica» cuando hay evidencia; (3) el lote B incluye 3 parcelas
// registradas SOLO COMO PUNTO, sin superficie, desde la app del productor: no son verificables.
//   admin.cooperativa  · valora la suficiencia del análisis satelital (SUFFICIENT en polígonos; INSUFFICIENT en los 3 puntos sin superficie);
//                        evalúa el riesgo; sube los documentos de exportación; libera el lote B del embarque; concede acceso al comprador; despacha.
//   eudr.cooperativa   · revisa y concluye el riesgo (A: DESPRECIABLE con carencias evaluadas por persona y documento; B: NO DESPRECIABLE);
//                        captura la instantánea, la revisa y APRUEBA (A), exporta el paquete DD y el GeoJSON; revisa los documentos de exportación.
//   comprador.importador · ve lo concedido: expediente A aprobado con análisis, polígonos y soportes; expediente B no apto, con su motivo.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API, F, HOY, aviso, esperar, exige, lista, organizacion, paso, q, tok, uuid } from './comun.mjs';

const DIR = join('validation-results', 'ejemplo-completo');
const DOCS = join(DIR, 'documentos');
const f3 = JSON.parse(readFileSync(join(DIR, 'fase3.json'), 'utf8'));
const f4 = JSON.parse(readFileSync(join(DIR, 'fase4.json'), 'utf8'));
const ESTADO = join(DIR, 'fase5.json');
const st = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : {};
const guardar = () => writeFileSync(ESTADO, JSON.stringify(st, null, 1));
const msg = (r) => `HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? JSON.stringify(r.b).slice(0, 300)}`;
const { org, B } = await organizacion();
console.log(`\n== Fase 5 · ${org.name}: cierre de la diligencia, despacho y comprador ==\n`);
const A = { k: 'A', ...f3.loteA, caso: f4.A.caso }; const Bl = { k: 'B', ...f3.loteB, caso: f4.B.caso };
const ORIGEN = { A: ['DEMO-PAR-001', 'DEMO-PAR-006', 'DEMO-PAR-002', 'DEMO-PAR-003', 'DEMO-PAR-004', 'DEMO-PAR-005'], B: ['DEMO-PAR-010', 'DEMO-PAR-008', 'DEMO-PAR-009', 'PWA-DEMO-062002', 'PWA-DEMO-081266', 'PWA-DEMO-838208'] };
const parcelas = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
const docs = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/documents`), [200], 'documentos'));
const docVer = (prefijo) => { const d = docs.find((x) => (x.title ?? '').startsWith(prefijo)); if (!d) throw new Error(`sin documento «${prefijo}»`); return d.current_version_id; };

// ---------- 1) Suficiencia de la evidencia satelital: la decide otra persona (administración), no quien encargó el análisis
if (!st.suficiencia) {
  st.suficiencia = {};
  for (const codigo of [...ORIGEN.A, ...ORIGEN.B]) {
    const p = parcelas.find((x) => x.plot_code === codigo);
    const sat = exige(await q('admin.cooperativa', 'GET', `${B}/plots/${p.id}/satellite`), [200], 'satélite');
    const job = (sat.jobs ?? sat.analyses ?? sat.items ?? []).find((j) => j.status === 'COMPLETED' && j.provider?.code === 'WHISP' && j.applies_to_current_version !== false);
    const resId = job?.result?.id ?? job?.result_id;
    const punto = codigo.startsWith('PWA-');
    const r = await q('admin.cooperativa', 'POST', `${B}/satellite/results/${resId}/evidence-assessments`, { operation_id: uuid(), sufficiency: punto ? 'INSUFFICIENT' : 'SUFFICIENT',
      reason: punto ? 'La parcela está registrada solo como un punto, sin superficie: el análisis de Whisp sobre un punto no permite verificar el área productiva. Se requiere el polígono.'
        : 'Polígono completo analizado por Whisp (254 indicadores): sin pérdida de cobertura arbórea ni alertas de deforestación después del 31-12-2020. Dato del proveedor, revisado por una persona.' });
    st.suficiencia[codigo] = r.s === 201 ? (punto ? 'INSUFICIENTE' : 'SUFICIENTE') : msg(r);
    paso('admin.cooperativa', `parcela ${codigo}: evidencia satelital ${st.suficiencia[codigo]}`);
  }
  guardar();
}

// ---------- 2) Riesgo y conclusión humana de cada lote
async function riesgo(L, resultado) {
  const ev = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${L.id}/evaluations`, { operation_id: uuid() }), [201], 'evaluación de riesgo').evaluation;
  const det = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}`), [200], 'evaluación');
  const noFav = det.factors.filter((x) => x.result !== 'NOT_HIT').map((x) => `${x.code}:${x.result}`);
  paso('admin.cooperativa', `lote ${L.code}: nueva evaluación de riesgo · factores no favorables: ${noFav.join(', ') || 'ninguno'}`);
  for (const action of ['START_REVIEW', 'RESOLVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/reviews`, { operation_id: uuid(), action, reason: 'Revisión humana del riesgo del lote con la evidencia del expediente (ejemplo).' }), [201], `revisión ${action}`);
  const ctx = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}/conclusions`), [200], 'contexto de conclusión');
  let cuerpo;
  if (resultado === 'NEGLIGIBLE') {
    const gaps = ctx.options?.NEGLIGIBLE?.gaps_to_resolve ?? [];
    const prod = 'DEMO-RV-001'; const par = 'DEMO-PAR-001';
    const evidencia = {
      LEGALITY: [`Certificado de tenencia del predio · ${par}`, 'Las 6 parcelas de origen tienen evaluación legal 9/9 con certificado de tenencia, registro ambiental y uso de suelo aceptados.'],
      HUMAN_RIGHTS: [`Declaración juramentada del productor ${prod}`, 'Cada productor del lote firmó declaración juramentada (sin trabajo infantil ni forzoso) y cada parcela tiene constancia laboral aceptada.'],
      INDIGENOUS_RIGHTS: [`Certificado de no afectación a territorios de pueblos y nacionalidades · ${par}`, 'Ninguna parcela de origen se superpone con territorios colectivos registrados (certificado aceptado por parcela).'],
      EVASION: [`RUC / RISE del productor ${prod}`, 'Productores con RUC/RISE activo, liquidaciones de compra y guías de remisión vinculadas a cada entrega; la cooperativa está al día con el SRI.'],
      SATELLITE_COVERAGE_UNKNOWN: [`Fotografía de campo · ${par}`, 'Los 6 polígonos tienen análisis real de Whisp valorado como SUFICIENTE por otra persona; cobertura del proveedor declarada UNKNOWN, revisada en campo.'],
    };
    const supports = []; const idx = {};
    for (const g of gaps) {
      const [titulo] = evidencia[g.code] ?? [`Certificado de tenencia del predio · ${par}`];
      if (idx[titulo] === undefined) { idx[titulo] = supports.length; supports.push({ kind: 'DOCUMENT_VERSION', document_version_id: docVer(titulo) }); }
    }
    if (!supports.length) supports.push({ kind: 'CITATION', citation: 'Expediente del lote: análisis Whisp, evaluaciones legales y soportes aceptados (ejemplo)' });
    cuerpo = { result: 'NEGLIGIBLE', supports, expected_current_conclusion_id: ctx.current?.id ?? null,
      reason: 'Origen completo por parcela, polígonos verificados, análisis satelital real sin deforestación posterior a 2020 valorado como suficiente, legalidad acreditada y soportes aceptados: riesgo despreciable (ejemplo).',
      gap_resolutions: gaps.map((g) => { const [titulo, just] = evidencia[g.code] ?? [`Certificado de tenencia del predio · ${par}`, 'Evaluado por una persona con la evidencia aceptada del expediente.'];
        return { scope: g.scope, code: g.code, kind: 'ASSESSED_BY_HUMAN', support_index: idx[titulo], justification: just }; }) };
  } else {
    cuerpo = { result: 'NON_NEGLIGIBLE', expected_current_conclusion_id: ctx.current?.id ?? null,
      reason: 'Tres parcelas de origen (PWA-DEMO-062002, PWA-DEMO-081266, PWA-DEMO-838208) están registradas solo como un punto, sin superficie; su análisis satelital no es suficiente para verificar el área productiva. El riesgo NO es despreciable: el lote no puede exportarse a la UE hasta levantar sus polígonos.',
      supports: [{ kind: 'CITATION', citation: 'Valoración de suficiencia satelital INSUFICIENTE de las 3 parcelas registradas como punto (ejemplo)' }] };
  }
  const r = await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/conclusions`, { operation_id: uuid(), ...cuerpo });
  if (r.s === 201) paso('eudr.cooperativa', `lote ${L.code}: riesgo concluido ${resultado === 'NEGLIGIBLE' ? 'DESPRECIABLE' : 'NO DESPRECIABLE'}${cuerpo.gap_resolutions?.length ? ` · ${cuerpo.gap_resolutions.length} carencias evaluadas por persona con documento` : ''}`);
  else aviso(`lote ${L.code}: conclusión rechazada ${msg(r)}`);
  return { evaluacion: ev.id, factores: noFav, conclusion: r.s === 201 ? resultado : msg(r) };
}
async function instantanea(L) {
  const snap = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases/${L.caso}/snapshots`, { operation_id: uuid() }), [201], 'instantánea').snapshot;
  const req = snap.requirements.map((x) => ({ code: x.code, status: x.status, detail: x.status === 'MET' ? undefined : x.detail }));
  paso('eudr.cooperativa', `lote ${L.code}: instantánea ${snap.snapshot_number ?? ''} → ${snap.readiness?.captured ?? snap.readiness} · ${req.filter((x) => x.status === 'MET').length}/${req.length} requisitos cumplidos`);
  for (const x of req.filter((y) => y.status !== 'MET')) console.log(`      ${x.status.padEnd(14)} ${x.code.padEnd(28)} ${String(x.detail).slice(0, 190)}`);
  return { id: snap.id, readiness: snap.readiness?.captured ?? snap.readiness, requisitos: req };
}
if (!st.A) { st.A = await riesgo(A, 'NEGLIGIBLE'); st.A.snapshot = await instantanea(A); guardar(); }
if (!st.B) { st.B = await riesgo(Bl, 'NON_NEGLIGIBLE'); st.B.snapshot = await instantanea(Bl); guardar(); }

// ---------- 3) Lote A: revisión y aprobación interna, paquete de diligencia y GeoJSON
if (st.A.snapshot.readiness === 'READY' && !st.A.paquete) {
  const sid = st.A.snapshot.id;
  for (const action of ['START_REVIEW', 'APPROVE']) {
    const r = await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${sid}/reviews`, { operation_id: uuid(), action, reason: 'Revisión del expediente: requisitos cumplidos con evidencia; se aprueba internamente el paquete (ejemplo).' });
    if (r.s !== 201) { aviso(`revisión ${action}: ${msg(r)}`); break; }
  }
  const pkg = await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${sid}/exports`, { operation_id: uuid(), kind: 'DD_PACKAGE' });
  if (pkg.s === 201) {
    st.A.paquete = { id: pkg.b.export.id, hash: pkg.b.export.package_hash, submission: pkg.b.export.submission };
    paso('eudr.cooperativa', `lote ${A.code}: expediente APROBADO internamente · paquete DD exportado (${pkg.b.export.label}; presentación oficial: ${pkg.b.export.submission})`);
    const t = await tok('eudr.cooperativa');
    for (const [ruta, archivo] of [['download', `paquete-dd-${A.code}.json`], ['geojson', `geojson-ue-${A.code}.geojson`]]) {
      const r = await fetch(`${API}${B}/dd-exports/${pkg.b.export.id}/${ruta}`, { headers: { authorization: `Bearer ${t}` } });
      const buf = Buffer.from(await r.arrayBuffer());
      if (r.ok) writeFileSync(join(DIR, archivo), buf);
      paso('eudr.cooperativa', `   ${ruta === 'geojson' ? 'GeoJSON para la DDS (TRACES)' : 'paquete de diligencia'}: HTTP ${r.status} · ${buf.length} bytes → ${archivo}`);
    }
  } else aviso(`paquete DD: ${msg(pkg)}`);
  guardar();
}

// ---------- 4) Embarque: el lote B (no apto) sale; documentos de exportación; preflight y despacho
const E = f4.embarque;
if (!st.embarque) {
  let sh = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}`), [200], 'embarque');
  const itemB = sh.items.find((i) => i.lot_id === Bl.id);
  if (itemB) {
    for (const res of itemB.reservations ?? (itemB.reservation ? [itemB.reservation] : [])) {
      if (res.status && res.status !== 'ACTIVE') continue;
      const r = await q('admin.cooperativa', 'POST', `${B}/shipments/${E.id}/reservations/${res.id}/release`, { operation_id: uuid(), reason: `Lote ${Bl.code} NO APTO: riesgo no despreciable (3 parcelas sin polígono). Se libera la reserva.` });
      if (r.s > 201) aviso(`liberar reserva: ${msg(r)}`);
    }
    sh = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}`), [200], 'embarque');
    const r = await q('admin.cooperativa', 'POST', `${B}/shipments/${E.id}/items/${itemB.id}/remove`, { expected_version: Number(sh.row_version) });
    if (r.s > 201) aviso(`quitar lote B: ${msg(r)}`); else paso('admin.cooperativa', `embarque ${E.code}: lote ${Bl.code} NO APTO retirado y su reserva liberada`);
  }
  const kg = A.kg;
  const spec = [
    ['COMMERCIAL_INVOICE', 'Factura comercial de exportación', [['Vendedor', 'Cooperativa Río Verde (ejemplo)'], ['Comprador', 'Chocolates Europa GmbH (ejemplo), Hamburgo'], ['Mercancía', `Cacao en grano fino de aroma, ${kg} kg`], ['Partida', '1801.00'], ['Incoterm', 'FOB Guayaquil'], ['Valor', `${(kg * 4.1).toFixed(2)} USD (ficticio)`]]],
    ['PACKING_LIST', 'Lista de empaque', [['Lote', A.code], ['Bultos', `${Math.ceil(kg / 69)} sacos de yute de 69 kg`], ['Peso neto', `${kg} kg`], ['Contenedor', 'EJMU0000000 (ficticio)']]],
    ['PHYTOSANITARY_CERTIFICATE', 'Certificado fitosanitario de exportación', [['Producto', 'Cacao en grano seco'], ['Destino', 'Alemania'], ['Tratamiento', 'Fumigación con fosfina (ficticia)'], ['Inspección', 'Libre de plagas cuarentenarias']]],
    ['CERTIFICATE_OF_ORIGIN', 'Certificado de origen', [['País de origen', 'Ecuador'], ['Productor/exportador', 'Cooperativa Río Verde (ejemplo)'], ['Lote', A.code]]],
    ['EXPORT_CUSTOMS_DECLARATION', 'Declaración aduanera de exportación (DAE)', [['DAE', 'EJ-028-2026-40-00000000'], ['Aduana', 'Guayaquil marítimo (ficticio)'], ['Peso', `${kg} kg`]]],
    ['TRANSPORT_DOCUMENT', 'Conocimiento de embarque (B/L)', [['Naviera', 'Naviera de ejemplo'], ['Buque', 'MV EJEMPLO'], ['Puerto de carga', 'Guayaquil'], ['Puerto de descarga', 'Hamburgo']]],
    ['SHIPMENT_QUALITY_CERTIFICATE', 'Certificado de calidad del embarque', [['Humedad', '7.0 %'], ['Granos bien fermentados', '79 %'], ['Impurezas', '0.8 %'], ['Calidad', 'ASE (ficticia)']]],
  ].map(([tipo, titulo, fields], i) => ({ tipo, file: `embarque_${tipo.toLowerCase()}.pdf`, kind: 'pdf', title: `${titulo} · ${E.code}`, issuer: 'Emisor ficticio de ejemplo', number: `EJ-EXP-${String(i + 1).padStart(4, '0')}`, issued: HOY, fields }));
  writeFileSync(join(DOCS, 'especificacion-embarque.json'), JSON.stringify(spec));
  execFileSync('python3', ['e2e/review/ejemplo-completo/generar_documentos.py', join(DOCS, 'especificacion-embarque.json'), DOCS]);
  for (const d of spec) {
    const fd = new FormData(); fd.set('operation_id', uuid()); fd.set('document_type', d.tipo); fd.set('owner_type', 'shipment'); fd.set('owner_id', E.id); fd.set('title', `${d.title} (${F})`);
    fd.set('issuer', d.issuer); fd.set('issued_at', HOY); fd.set('file', new Blob([readFileSync(join(DOCS, d.file))], { type: 'application/pdf' }), d.file);
    const doc = exige(await q('admin.cooperativa', 'POST', `${B}/documents`, fd), [201], `documento ${d.tipo}`).document;
    for (let k = 0; k < 30; k++) { const v = (await q('eudr.cooperativa', 'GET', `${B}/documents/${doc.id}`)).b.versions?.[0]; if (v?.scan?.status && v.scan.status !== 'PENDING') break; await esperar(800); }
    const r = await q('eudr.cooperativa', 'POST', `${B}/documents/${doc.id}/versions/${doc.versions[0].id}/reviews`, { decision: 'ACCEPTED', reason: `${F}: documento de exportación coherente con el embarque (revisión de ejemplo).` });
    paso('admin.cooperativa', `documento de exportación subido: ${d.title}${r.s < 300 ? ' · ACEPTADO por eudr.cooperativa' : ` · revisión ${msg(r)}`}`);
  }
  st.embarque = { documentos: spec.length }; guardar();
}
const pre = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}/preflight`), [200], 'preflight');
const checks = pre.checks ?? pre.items ?? [];
console.log(`  · preflight del despacho: ${pre.can_dispatch ?? pre.ready ?? pre.ok ?? ''}`);
for (const c of checks) console.log(`      ${String(c.status ?? c.result).padEnd(10)} ${String(c.label ?? c.code).padEnd(60)} ${String(c.detail ?? c.message ?? '').slice(0, 140)}`);
if (!st.despacho) {
  const sh = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}`), [200], 'embarque');
  const r = await q('admin.cooperativa', 'POST', `${B}/shipments/${E.id}/dispatch`, { operation_id: uuid(), expected_version: Number(sh.row_version) });
  st.despacho = r.s === 200 ? 'DESPACHADO' : msg(r);
  paso('admin.cooperativa', `embarque ${E.code}: ${st.despacho}`);
  guardar();
}

// ---------- 5) Concesiones al comprador europeo y lo que ve
const comprador = (await import('../consulta-api.mjs')).cuentaDemo('comprador.importador').email;
if (!st.concesiones) {
  const vence = new Date(Date.now() + 90 * 86400000).toISOString();
  st.concesiones = {};
  for (const [L, extra, motivo] of [[A, { can_download: true, include_documents: true, include_geometries: true }, `Expediente de diligencia APROBADO del lote ${A.code}, embarque ${E.code}, para la DDS del importador.`],
    [Bl, { can_download: false }, `Informativo: expediente del lote ${Bl.code} NO APTO (riesgo no despreciable); no forma parte del embarque.`]]) {
    const sid = st[L.k].snapshot.id;
    const r = await q('admin.cooperativa', 'POST', `${B}/access-grants`, { operation_id: uuid(), grantee_email: comprador, resource_type: 'DD_SNAPSHOT', resource_id: sid, can_read: true, ...extra, expires_at: vence, reason: motivo });
    st.concesiones[L.k] = r.s === 201 ? r.b.grant?.id ?? r.b.id : msg(r);
    paso('admin.cooperativa', `concesión al comprador europeo · expediente del lote ${L.code}: ${r.s === 201 ? 'OTORGADA' : msg(r)}`);
  }
  const r = await q('admin.cooperativa', 'POST', `${B}/access-grants`, { operation_id: uuid(), grantee_email: comprador, resource_type: 'SHIPMENT', resource_id: E.id, can_read: true, can_download: true, expires_at: vence, reason: `Embarque ${E.code} con su documentación de exportación.` });
  st.concesiones.embarque = r.s === 201 ? 'OTORGADA' : msg(r);
  paso('admin.cooperativa', `concesión al comprador europeo · embarque ${E.code}: ${st.concesiones.embarque}`);
  guardar();
}
const vistas = lista(exige(await q('comprador.importador', 'GET', '/api/v1/granted'), [200], 'concesiones recibidas'));
st.comprador = [];
for (const g of vistas.filter((x) => Object.values(st.concesiones).includes(x.id ?? x.grant_id) || [st.A.snapshot.id, st.B.snapshot.id, E.id].includes(x.resource_id))) {
  const id = g.id ?? g.grant_id;
  const geo = await q('comprador.importador', 'GET', `/api/v1/granted/${id}/geometries`);
  const dd = await q('comprador.importador', 'GET', `/api/v1/granted/${id}/documents`);
  const ex = await q('comprador.importador', 'GET', `/api/v1/granted/${id}/export-documents`);
  const fila = { recurso: g.resource_type, etiqueta: g.resource_label ?? g.label, estado: g.estado ?? g.status, poligonos: geo.s === 200 ? (geo.b.features ?? geo.b.items ?? []).length : geo.s, soportes: dd.s === 200 ? lista(dd.b).length || (dd.b.documents ?? []).length : dd.s, docs_exportacion: ex.s === 200 ? lista(ex.b).length || (ex.b.documents ?? []).length : ex.s };
  st.comprador.push(fila);
  paso('comprador.importador', `ve ${fila.recurso} ${fila.etiqueta ?? ''}: polígonos ${fila.poligonos} · soportes ${fila.soportes} · documentos de exportación ${fila.docs_exportacion}`);
}
guardar();
console.log('\nRESUMEN_FASE5 ' + JSON.stringify({ A: st.A.snapshot.readiness, paqueteA: !!st.A.paquete, B: st.B.snapshot.readiness, despacho: st.despacho }));
