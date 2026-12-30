// Fase 6 del EJEMPLO COMPLETO: embarque definitivo solo con el lote APTO y despacho.
//   node e2e/review/ejemplo-completo/6-embarque-y-despacho.mjs
// Por qué: el embarque de la fase 4 llevaba los dos lotes. El lote B resultó NO APTO y su ítem no se puede quitar (la plataforma conserva el
// historial de reservas), y la compuerta de despacho exige un paquete aprobado para CADA lote del embarque. Además, la aprobación del lote A
// acredita el vínculo con SU reserva (D-34.A.1). Lo correcto: cancelar ese embarque con motivo, crear uno nuevo con el lote A, reservar,
// capturar una nueva instantánea que cubra ese vínculo, aprobarla y exportarla, adjuntar los documentos de exportación y despachar.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API, F, HOY, aviso, esperar, exige, lista, organizacion, paso, q, tok, uuid } from './comun.mjs';
import { cuentaDemo } from '../consulta-api.mjs';

const DIR = join('validation-results', 'ejemplo-completo');
const DOCS = join(DIR, 'documentos');
const f3 = JSON.parse(readFileSync(join(DIR, 'fase3.json'), 'utf8'));
const f4 = JSON.parse(readFileSync(join(DIR, 'fase4.json'), 'utf8'));
const f5 = JSON.parse(readFileSync(join(DIR, 'fase5.json'), 'utf8'));
const ESTADO = join(DIR, 'fase6.json');
const st = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : {};
const guardar = () => writeFileSync(ESTADO, JSON.stringify(st, null, 1));
const msg = (r) => `HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? JSON.stringify(r.b).slice(0, 300)}`;
const { org, B } = await organizacion();
console.log(`\n== Fase 6 · ${org.name}: embarque definitivo y despacho ==\n`);
const A = f3.loteA; const viejo = f4.embarque;

// 1) Cancelar el embarque mixto (libera la reserva del lote A)
if (!st.cancelado) {
  const sh = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${viejo.id}`), [200], 'embarque');
  if (sh.status !== 'CANCELLED') {
    exige(await q('admin.cooperativa', 'POST', `${B}/shipments/${viejo.id}/cancel`, { operation_id: uuid(), expected_version: Number(sh.row_version),
      reason: `Incluía el lote ${f3.loteB.code}, NO APTO (riesgo no despreciable). Se rehace el embarque solo con el lote ${A.code}.` }), [200], 'cancelar embarque');
  }
  paso('admin.cooperativa', `embarque ${viejo.code} CANCELADO con motivo (incluía el lote no apto); sus reservas quedan liberadas`);
  st.cancelado = true; guardar();
}

// 2) Embarque nuevo con el lote A y reserva
if (!st.embarque) {
  const buyer = lista(exige(await q('admin.cooperativa', 'GET', `${B}/buyers`), [200], 'compradores')).find((b) => b.code === 'CHOC-EUROPA-DE');
  const centro = lista(exige(await q('admin.cooperativa', 'GET', `${B}/locations`), [200], 'centros')).find((l) => l.location_type === 'COLLECTION_CENTER' && l.status === 'ACTIVE');
  const sh = exige(await q('admin.cooperativa', 'POST', `${B}/shipments`, { operation_id: uuid(), buyer_id: buyer.id, destination_country: 'DE', destination_place: 'Puerto de Hamburgo',
    origin_location_id: centro.id, notes: `Contenedor de 20' con el lote ${A.code}: ${A.kg} kg de cacao fino de aroma en sacos de yute de 69 kg. ${F}.` }), [201], 'embarque').shipment;
  const ver = Number(exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${sh.id}`), [200], 'embarque').row_version);
  const item = exige(await q('admin.cooperativa', 'POST', `${B}/shipments/${sh.id}/items`, { expected_version: ver, lot_id: A.id, quantity: String(A.kg) }), [201], 'ítem').shipment.items.find((i) => i.lot_id === A.id);
  exige(await q('admin.cooperativa', 'POST', `${B}/shipments/${sh.id}/reserve`, { operation_id: uuid(), item_id: item.id }), [201], 'reserva');
  st.embarque = { id: sh.id, code: sh.shipment_code ?? sh.code };
  paso('admin.cooperativa', `embarque ${st.embarque.code} creado para ${buyer.name}: lote ${A.code} (${A.kg} kg) RESERVADO`);
  guardar();
}
const E = st.embarque;

// 3) Documentos de exportación del embarque nuevo (los mismos PDF ficticios, con el código del embarque nuevo en el título)
if (!st.documentos) {
  const spec = JSON.parse(readFileSync(join(DOCS, 'especificacion-embarque.json'), 'utf8'));
  for (const d of spec) {
    const fd = new FormData(); fd.set('operation_id', uuid()); fd.set('document_type', d.tipo); fd.set('owner_type', 'shipment'); fd.set('owner_id', E.id);
    fd.set('title', `${d.title.replace(viejo.code, E.code)} (${F})`); fd.set('issuer', d.issuer); fd.set('issued_at', HOY);
    fd.set('file', new Blob([readFileSync(join(DOCS, d.file))], { type: 'application/pdf' }), d.file);
    const doc = exige(await q('admin.cooperativa', 'POST', `${B}/documents`, fd), [201], `documento ${d.tipo}`).document;
    for (let k = 0; k < 30; k++) { const v = (await q('eudr.cooperativa', 'GET', `${B}/documents/${doc.id}`)).b.versions?.[0]; if (v?.scan?.status && v.scan.status !== 'PENDING') break; await esperar(800); }
    const r = await q('eudr.cooperativa', 'POST', `${B}/documents/${doc.id}/versions/${doc.versions[0].id}/reviews`, { decision: 'ACCEPTED', reason: `${F}: documento de exportación coherente con el embarque (revisión de ejemplo).` });
    if (r.s > 201) aviso(`revisión ${d.tipo}: ${msg(r)}`);
  }
  paso('admin.cooperativa', `embarque ${E.code}: ${spec.length} documentos de exportación subidos y ACEPTADOS por eudr.cooperativa`);
  st.documentos = spec.length; guardar();
}

// 4) Nueva instantánea que cubre el vínculo con este embarque, revisión, aprobación y paquete
if (!st.riesgo) {
  // El embarque nuevo cambia el vínculo del lote: la evaluación anterior queda DESACTUALIZADA (la plataforma lo exige). Se reevalúa y se concluye de nuevo.
  const ev = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${A.id}/evaluations`, { operation_id: uuid() }), [201], 'evaluación de riesgo').evaluation;
  for (const action of ['START_REVIEW', 'RESOLVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/reviews`, { operation_id: uuid(), action, reason: 'Revisión humana del riesgo tras rehacer el embarque (ejemplo).' }), [201], `revisión ${action}`);
  const ctx = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}/conclusions`), [200], 'contexto');
  const gaps = ctx.options?.NEGLIGIBLE?.gaps_to_resolve ?? [];
  const docs = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/documents`), [200], 'documentos'));
  const ver = (t) => docs.find((x) => (x.title ?? '').startsWith(t)).current_version_id;
  const EV = { LEGALITY: ['Certificado de tenencia del predio · DEMO-PAR-001', 'Las 6 parcelas de origen tienen evaluación legal 9/9 con certificado de tenencia, registro ambiental y uso de suelo aceptados.'],
    HUMAN_RIGHTS: ['Declaración juramentada del productor DEMO-RV-001', 'Cada productor del lote firmó declaración juramentada (sin trabajo infantil ni forzoso) y cada parcela tiene constancia laboral aceptada.'],
    INDIGENOUS_RIGHTS: ['Certificado de no afectación a territorios de pueblos y nacionalidades · DEMO-PAR-001', 'Ninguna parcela de origen se superpone con territorios colectivos registrados (certificado aceptado por parcela).'],
    EVASION: ['RUC / RISE del productor DEMO-RV-001', 'Productores con RUC/RISE activo, liquidaciones de compra y guías de remisión vinculadas a cada entrega; la cooperativa está al día con el SRI.'],
    SATELLITE_COVERAGE_UNKNOWN: ['Fotografía de campo · DEMO-PAR-001', 'Los 6 polígonos tienen análisis real de Whisp valorado como SUFICIENTE por otra persona.'] };
  const supports = []; const idx = {};
  for (const g of gaps) { const t = (EV[g.code] ?? EV.LEGALITY)[0]; if (idx[t] === undefined) { idx[t] = supports.length; supports.push({ kind: 'DOCUMENT_VERSION', document_version_id: ver(t) }); } }
  if (!supports.length) supports.push({ kind: 'CITATION', citation: 'Expediente del lote: análisis Whisp, evaluaciones legales y soportes aceptados (ejemplo)' });
  exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/conclusions`, { operation_id: uuid(), result: 'NEGLIGIBLE', supports, expected_current_conclusion_id: ctx.current?.id ?? null,
    reason: 'Origen completo por parcela, polígonos verificados, análisis satelital real sin deforestación posterior a 2020 valorado como suficiente, legalidad acreditada y soportes aceptados: riesgo despreciable (ejemplo).',
    gap_resolutions: gaps.map((g) => { const [t, j] = EV[g.code] ?? EV.LEGALITY; return { scope: g.scope, code: g.code, kind: 'ASSESSED_BY_HUMAN', support_index: idx[t], justification: j }; }) }), [201], 'conclusión');
  paso('admin/eudr', `lote ${A.code}: riesgo reevaluado y concluido DESPRECIABLE de nuevo (${gaps.length} carencias evaluadas por persona con documento)`);
  st.riesgo = ev.id; guardar();
}
if (!st.paquete) {
  const snap = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases/${f4.A.caso}/snapshots`, { operation_id: uuid() }), [201], 'instantánea').snapshot;
  const req = snap.requirements;
  paso('eudr.cooperativa', `lote ${A.code}: instantánea ${snap.snapshot_number ?? ''} → ${snap.readiness?.captured ?? snap.readiness} · ${req.filter((x) => x.status === 'MET').length}/${req.length} requisitos cumplidos`);
  for (const x of req.filter((y) => y.status !== 'MET')) console.log(`      ${x.status.padEnd(14)} ${x.code.padEnd(28)} ${String(x.detail).slice(0, 190)}`);
  st.snapshot = { id: snap.id, numero: snap.snapshot_number, readiness: snap.readiness?.captured ?? snap.readiness, requisitos: req.map((x) => ({ code: x.code, label: x.label, status: x.status })) };
  for (const action of ['START_REVIEW', 'APPROVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${snap.id}/reviews`, { operation_id: uuid(), action, reason: 'Requisitos cumplidos con evidencia para el embarque a Hamburgo; se aprueba internamente (ejemplo).' }), [201], `revisión ${action}`);
  const pkg = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${snap.id}/exports`, { operation_id: uuid(), kind: 'DD_PACKAGE' }), [201], 'paquete').export;
  st.paquete = { id: pkg.id, hash: pkg.package_hash, submission: pkg.submission };
  paso('eudr.cooperativa', `instantánea APROBADA · paquete de diligencia exportado (presentación oficial: ${pkg.submission})`);
  const t = await tok('eudr.cooperativa');
  for (const [ruta, archivo] of [['download', `paquete-dd-${A.code}.json`], ['geojson', `geojson-ue-${A.code}.geojson`]]) {
    const r = await fetch(`${API}${B}/dd-exports/${pkg.id}/${ruta}`, { headers: { authorization: `Bearer ${t}` } });
    const buf = Buffer.from(await r.arrayBuffer()); if (r.ok) writeFileSync(join(DIR, archivo), buf);
    paso('eudr.cooperativa', `   ${ruta === 'geojson' ? 'GeoJSON para la DDS (TRACES)' : 'paquete de diligencia'}: HTTP ${r.status} · ${buf.length} bytes → ${archivo}`);
  }
  guardar();
}

// 5) Preflight y despacho
const pre = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}/preflight`), [200], 'preflight');
st.preflight = pre.checks.map((c) => ({ label: c.label, status: c.status, message: c.message }));
for (const c of pre.checks) console.log(`      ${String(c.status).padEnd(8)} ${String(c.label).padEnd(58)} ${String(c.message ?? '').slice(0, 120)}`);
if (!st.despacho) {
  const sh = exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${E.id}`), [200], 'embarque');
  const r = await q('admin.cooperativa', 'POST', `${B}/shipments/${E.id}/dispatch`, { operation_id: uuid(), expected_version: Number(sh.row_version) });
  st.despacho = r.s === 200 ? 'DESPACHADO' : msg(r);
  paso('admin.cooperativa', `embarque ${E.code}: ${st.despacho}`);
  guardar();
}

// 6) Concesiones al comprador europeo: se revocan las del embarque cancelado y de la instantánea anterior; se conceden las vigentes
const comprador = cuentaDemo('comprador.importador').email;
if (!st.concesiones) {
  const vigentes = (await q('admin.cooperativa', 'GET', `${B}/access-grants`)).b.grants ?? [];
  for (const g of vigentes.filter((x) => x.grantee_email === comprador && [viejo.id, f5.A.snapshot.id].includes(x.resource_id) && (x.estado ?? 'ACTIVA') === 'ACTIVA')) {
    const r = await q('admin.cooperativa', 'POST', `${B}/access-grants/${g.id}/revoke`, { operation_id: uuid(), reason: 'Sustituida: el embarque se rehízo solo con el lote apto y el expediente tiene una instantánea aprobada más reciente.' });
    paso('admin.cooperativa', `concesión anterior (${g.resource_type}) revocada: ${r.s < 300 ? 'sí' : msg(r)}`);
  }
  const vence = new Date(Date.now() + 90 * 86400000).toISOString();
  st.concesiones = {};
  const r1 = await q('admin.cooperativa', 'POST', `${B}/access-grants`, { operation_id: uuid(), grantee_email: comprador, resource_type: 'DD_SNAPSHOT', resource_id: st.snapshot.id, can_read: true, can_download: true, include_documents: true, include_geometries: true, expires_at: vence,
    reason: `Expediente de diligencia APROBADO del lote ${A.code}, embarque ${E.code}, para la DDS del importador.` });
  const r2 = await q('admin.cooperativa', 'POST', `${B}/access-grants`, { operation_id: uuid(), grantee_email: comprador, resource_type: 'SHIPMENT', resource_id: E.id, can_read: true, can_download: true, include_export_documents: true, expires_at: vence,
    reason: `Embarque ${E.code} con su documentación de exportación.` });
  st.concesiones = { dd: r1.s === 201 ? 'OTORGADA' : msg(r1), embarque: r2.s === 201 ? 'OTORGADA' : msg(r2) };
  paso('admin.cooperativa', `concesiones al comprador europeo: expediente ${st.concesiones.dd} · embarque ${st.concesiones.embarque}`);
  guardar();
}

// 7) Lo que ve el comprador
const g = (await q('comprador.importador', 'GET', '/api/v1/granted')).b.grants ?? [];
st.comprador = [];
for (const x of g) {
  const fila = { tipo: x.resource_type, descarga: x.can_download, documentos: x.include_documents, poligonos: x.include_geometries, vence: x.expires_at };
  if (x.include_geometries) { const r = await q('comprador.importador', 'GET', `/api/v1/granted/${x.id}/geometries`); fila.poligonos_vistos = r.s === 200 ? (r.b.features ?? r.b.geometries ?? r.b.items ?? []).length : r.s; }
  if (x.include_documents) { const r = await q('comprador.importador', 'GET', `/api/v1/granted/${x.id}/documents`); fila.soportes_vistos = r.s === 200 ? (r.b.documents ?? r.b.items ?? (Array.isArray(r.b) ? r.b : [])).length : r.s; }
  if (x.include_export_documents) { const r = await q('comprador.importador', 'GET', `/api/v1/granted/${x.id}/export-documents`); fila.docs_exportacion_vistos = r.s === 200 ? (r.b.documents ?? r.b.items ?? (Array.isArray(r.b) ? r.b : [])).length : r.s; }
  st.comprador.push(fila);
  paso('comprador.importador', `concesión ${x.resource_type}: ${JSON.stringify(fila)}`);
}
guardar();
console.log('\nRESUMEN_FASE6 ' + JSON.stringify({ embarque: E.code, readiness: st.snapshot?.readiness, despacho: st.despacho }));
