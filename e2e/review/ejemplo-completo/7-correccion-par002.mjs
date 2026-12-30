// Fase 7 del EJEMPLO COMPLETO: corrección auditada de una valoración satelital y su efecto en la diligencia.
//   node e2e/review/ejemplo-completo/7-correccion-par002.mjs
// En la fase 5 la valoración de suficiencia de DEMO-PAR-002 se registró con el texto «polígono completo», pero esa parcela está geolocalizada con
// UN PUNTO (1,2 ha declaradas: menos de 4 ha, lo que la EUDR admite). La valoración sigue siendo SUFICIENTE; el motivo era inexacto.
// Se corrige con una NUEVA valoración que sustituye a la anterior (la anterior queda en el historial). La plataforma desactualiza lo que dependía
// de ella: se reevalúa el riesgo, se concluye, se captura y aprueba una nueva instantánea y se renueva la concesión del comprador.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { API, exige, lista, organizacion, paso, q, tok, uuid } from './comun.mjs';
import { cuentaDemo } from '../consulta-api.mjs';

const DIR = join('validation-results', 'ejemplo-completo');
const f3 = JSON.parse(readFileSync(join(DIR, 'fase3.json'), 'utf8'));
const f4 = JSON.parse(readFileSync(join(DIR, 'fase4.json'), 'utf8'));
const f6 = JSON.parse(readFileSync(join(DIR, 'fase6.json'), 'utf8'));
const ESTADO = join(DIR, 'fase7.json');
const st = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : {};
const guardar = () => writeFileSync(ESTADO, JSON.stringify(st, null, 1));
const { org, B } = await organizacion();
const A = f3.loteA;
console.log(`\n== Fase 7 · ${org.name}: corrección auditada de DEMO-PAR-002 ==\n`);

if (!st.correccion) {
  const p = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas')).find((x) => x.plot_code === 'DEMO-PAR-002');
  const ea = exige(await q('admin.cooperativa', 'GET', `${B}/plots/${p.id}/satellite/evidence-assessments`), [200], 'valoraciones');
  const vigente = ea.assessments.find((x) => x.is_current ?? !x.superseded_by) ?? ea.assessments.at(-1);
  const r = exige(await q('admin.cooperativa', 'POST', `${B}/satellite/results/${vigente.result_id}/evidence-assessments`, { operation_id: uuid(), sufficiency: 'SUFFICIENT', supersedes_id: vigente.id,
    reason: 'Corrección del motivo: parcela de 1,2 ha geolocalizada con UN PUNTO (menos de 4 ha, admitido por la EUDR). Análisis Whisp sobre ese punto sin pérdida ni alertas posteriores a 2020. Dato del proveedor, revisado por una persona.' }), [201], 'corrección');
  st.correccion = { anterior: vigente.id, nueva: r.assessment?.id ?? r.id };
  paso('admin.cooperativa', 'DEMO-PAR-002: valoración satelital CORREGIDA (nuevo registro que sustituye al anterior; el anterior queda en el historial)');
  guardar();
}
const antes = exige(await q('eudr.cooperativa', 'GET', `${B}/dd-cases/${f4.A.caso}`), [200], 'expediente');
st.efecto = antes.latest?.freshness ?? antes.freshness ?? antes.latest?.status ?? null;
console.log(`  · efecto en el expediente aprobado: ${JSON.stringify(st.efecto ?? 'ver instantánea nueva').slice(0, 200)}`);

if (!st.snapshot) {
  const ev = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${A.id}/evaluations`, { operation_id: uuid() }), [201], 'evaluación').evaluation;
  for (const action of ['START_REVIEW', 'RESOLVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/reviews`, { operation_id: uuid(), action, reason: 'Revisión humana tras la corrección de la valoración satelital de DEMO-PAR-002 (ejemplo).' }), [201], action);
  const ctx = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}/conclusions`), [200], 'contexto');
  const gaps = ctx.options?.NEGLIGIBLE?.gaps_to_resolve ?? [];
  const docs = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/documents`), [200], 'documentos'));
  const ver = (t) => docs.find((x) => (x.title ?? '').startsWith(t)).current_version_id;
  const EV = { LEGALITY: ['Certificado de tenencia del predio · DEMO-PAR-001', 'Las 6 parcelas de origen tienen evaluación legal 9/9 con certificado de tenencia, registro ambiental y uso de suelo aceptados.'],
    HUMAN_RIGHTS: ['Declaración juramentada del productor DEMO-RV-001', 'Cada productor del lote firmó declaración juramentada (sin trabajo infantil ni forzoso) y cada parcela tiene constancia laboral aceptada.'],
    INDIGENOUS_RIGHTS: ['Certificado de no afectación a territorios de pueblos y nacionalidades · DEMO-PAR-001', 'Ninguna parcela de origen se superpone con territorios colectivos registrados (certificado aceptado por parcela).'],
    EVASION: ['RUC / RISE del productor DEMO-RV-001', 'Productores con RUC/RISE activo, liquidaciones de compra y guías de remisión vinculadas a cada entrega; la cooperativa está al día con el SRI.'],
    SATELLITE_COVERAGE_UNKNOWN: ['Fotografía de campo · DEMO-PAR-001', 'Las 6 parcelas tienen análisis real de Whisp (5 polígonos y 1 punto de menos de 4 ha) valorado como SUFICIENTE por otra persona.'] };
  const supports = []; const idx = {};
  for (const g of gaps) { const t = (EV[g.code] ?? EV.LEGALITY)[0]; if (idx[t] === undefined) { idx[t] = supports.length; supports.push({ kind: 'DOCUMENT_VERSION', document_version_id: ver(t) }); } }
  if (!supports.length) supports.push({ kind: 'CITATION', citation: 'Expediente del lote: análisis Whisp, evaluaciones legales y soportes aceptados (ejemplo)' });
  exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/conclusions`, { operation_id: uuid(), result: 'NEGLIGIBLE', supports, expected_current_conclusion_id: ctx.current?.id ?? null,
    reason: 'Origen completo por parcela; 5 polígonos y 1 punto (parcela de menos de 4 ha) verificados; análisis satelital real sin deforestación posterior a 2020 valorado como suficiente; legalidad acreditada y soportes aceptados: riesgo despreciable (ejemplo).',
    gap_resolutions: gaps.map((g) => { const [t, j] = EV[g.code] ?? EV.LEGALITY; return { scope: g.scope, code: g.code, kind: 'ASSESSED_BY_HUMAN', support_index: idx[t], justification: j }; }) }), [201], 'conclusión');
  paso('admin/eudr', `lote ${A.code}: riesgo reevaluado y concluido DESPRECIABLE (${gaps.length} carencias evaluadas por persona con documento)`);
  const snap = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases/${f4.A.caso}/snapshots`, { operation_id: uuid() }), [201], 'instantánea').snapshot;
  const req = snap.requirements;
  paso('eudr.cooperativa', `instantánea ${snap.snapshot_number} → ${snap.readiness?.captured ?? snap.readiness} · ${req.filter((x) => x.status === 'MET').length}/${req.length} requisitos cumplidos`);
  for (const x of req.filter((y) => y.status !== 'MET')) console.log(`      ${x.status.padEnd(14)} ${x.code.padEnd(28)} ${String(x.detail).slice(0, 190)}`);
  for (const action of ['START_REVIEW', 'APPROVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${snap.id}/reviews`, { operation_id: uuid(), action, reason: 'Requisitos cumplidos tras la corrección; se aprueba internamente (ejemplo).' }), [201], action);
  const pkg = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-snapshots/${snap.id}/exports`, { operation_id: uuid(), kind: 'DD_PACKAGE' }), [201], 'paquete').export;
  st.snapshot = { id: snap.id, numero: snap.snapshot_number, readiness: snap.readiness?.captured ?? snap.readiness, requisitos: req.map((x) => ({ code: x.code, label: x.label, status: x.status })) };
  st.paquete = { id: pkg.id, hash: pkg.package_hash, submission: pkg.submission };
  paso('eudr.cooperativa', `instantánea ${snap.snapshot_number} APROBADA · paquete exportado (presentación oficial: ${pkg.submission})`);
  const t = await tok('eudr.cooperativa');
  for (const [ruta, archivo] of [['download', `paquete-dd-${A.code}.json`], ['geojson', `geojson-ue-${A.code}.geojson`]]) {
    const r = await fetch(`${API}${B}/dd-exports/${pkg.id}/${ruta}`, { headers: { authorization: `Bearer ${t}` } });
    const buf = Buffer.from(await r.arrayBuffer()); if (r.ok) writeFileSync(join(DIR, archivo), buf);
    paso('eudr.cooperativa', `   ${ruta}: HTTP ${r.status} · ${buf.length} bytes → ${archivo}`);
  }
  guardar();
}
if (!st.concesion) {
  const comprador = cuentaDemo('comprador.importador').email;
  const gr = (await q('admin.cooperativa', 'GET', `${B}/access-grants`)).b.grants ?? [];
  for (const g of gr.filter((x) => x.grantee_email === comprador && x.resource_id === f6.snapshot.id && (x.estado ?? 'ACTIVA') === 'ACTIVA'))
    await q('admin.cooperativa', 'POST', `${B}/access-grants/${g.id}/revoke`, { operation_id: uuid(), reason: 'Sustituida por la instantánea aprobada tras la corrección de DEMO-PAR-002.' });
  const r = exige(await q('admin.cooperativa', 'POST', `${B}/access-grants`, { operation_id: uuid(), grantee_email: comprador, resource_type: 'DD_SNAPSHOT', resource_id: st.snapshot.id, can_read: true, can_download: true,
    include_documents: true, include_geometries: true, expires_at: new Date(Date.now() + 90 * 86400000).toISOString(), reason: `Expediente de diligencia APROBADO del lote ${A.code} (instantánea vigente tras corrección), embarque ${f6.embarque.code}.` }), [201], 'concesión');
  st.concesion = r.grant?.id ?? r.id;
  paso('admin.cooperativa', 'concesión del comprador renovada a la instantánea vigente (la anterior, revocada con motivo)');
  guardar();
}
const g = ((await q('comprador.importador', 'GET', '/api/v1/granted')).b.grants ?? []).find((x) => x.resource_type === 'DD_SNAPSHOT' && x.include_geometries);
const geo = exige(await q('comprador.importador', 'GET', `/api/v1/granted/${g.id}/geometries`), [200], 'geometrías');
const sop = exige(await q('comprador.importador', 'GET', `/api/v1/granted/${g.id}/documents`), [200], 'soportes');
st.comprador = { expediente: geo.case_number, instantanea: geo.snapshot_number, parcelas: geo.geojson.features.map((f) => `${f.properties.plot_code}:${f.geometry.type}`), soportes: (sop.documents ?? sop.items ?? (Array.isArray(sop) ? sop : [])).length };
paso('comprador.importador', `ve ${geo.case_number} instantánea ${geo.snapshot_number}: ${geo.geojson.features.length} parcelas (${st.comprador.parcelas.join(', ')}) · ${st.comprador.soportes} soportes`);
guardar();
