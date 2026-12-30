// Tramo final de la diligencia sobre un lote ya recorrido por `cadena-integral-web.mjs` (demostración LOCAL, 2026-12-28).
//
//   node --env-file=.env e2e/review/dd-tramo-final.mjs --lote LOT-2026-00005 [--base http://localhost:4000] [--org "Río Verde"]
//
// Requiere la configuración ficticia de `dd-configuracion-ficticia.mjs` (perfil 9.0.0, catálogo 9.1.0, geolocalización 9.0.0).
// Cada paso lo hace la cuenta con el rol que corresponde, por la API real del producto; ningún requisito se fuerza en la base:
//   admin.cooperativa  · país de producción y evaluación del perfil técnico de la parcela; soporte de la entrega (PDF FICTICIO);
//                        aporte y envío de la mitigación asignada; nueva evaluación de riesgo.
//   eudr.cooperativa   · evaluación legal de la parcela con evidencia FICTICIA propia del sujeto (la sube la administración: la escritura tiene datos personales); verificación de la mitigación (otra
//                        persona que quien la ejecutó); revisión y conclusión humana del riesgo; nueva instantánea del expediente.
// Los documentos son PDF mínimos rotulados «FICTICIO · DEMO LOCAL». No imprime contraseñas ni tokens.
// El análisis satelital (DEFORESTATION_ANALYSIS) NO se hace aquí: necesita el proveedor real (Whisp) con red y clave.
import { randomUUID } from 'node:crypto';
import { cuentaDemo } from './consulta-api.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const API = arg('--base', 'http://localhost:4000');
const LOTE = arg('--lote', null);
const ORG = arg('--org', 'Río Verde');
if (!LOTE) throw new Error('Indica --lote LOT-AAAA-NNNNN');
const F = 'FICTICIO · DEMO LOCAL';
const HOY = new Date().toISOString().slice(0, 10);

const tokens = {};
const tok = async (cta) => {
  if (tokens[cta]) return tokens[cta];
  const c = cuentaDemo(cta);
  const r = await fetch(API + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: c.email, password: c.contrasena }) });
  if (!r.ok) throw new Error(`login ${cta}: ${r.status}`);
  return (tokens[cta] = (await r.json()).access_token);
};
const q = async (cta, m, p, body) => {
  const form = body instanceof FormData;
  const r = await fetch(API + p, { method: m, headers: { authorization: `Bearer ${await tok(cta)}`, ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t; }
  return { s: r.status, b };
};
const exige = (r, ok, que) => { if (!ok.includes(r.s)) throw new Error(`${que}: HTTP ${r.s} ${JSON.stringify(r.b).slice(0, 500)}`); return r.b; };
const paso = (cta, msg) => console.log(`✔ ${cta.padEnd(18)} ${msg}`);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const pdf = (titulo) => new Blob([`%PDF-1.4\n% ${F}: ${titulo} (${randomUUID()})\n%%EOF\n`], { type: 'application/pdf' });

const orgs = exige(await q('admin.cooperativa', 'GET', '/api/v1/organizations'), [200], 'organizaciones');
const org = orgs.find((o) => o.name.includes(ORG));
const B = `/api/v1/organizations/${org.id}`;

// --- Sujeto: expediente del lote y su contenido (parcelas, entregas)
const casos = exige(await q('eudr.cooperativa', 'GET', `${B}/dd-cases`), [200], 'expedientes');
const caso = (Array.isArray(casos) ? casos : casos.items ?? casos.cases).find((c) => (c.lot_code ?? c.subject?.code ?? c.subject_code) === LOTE);
if (!caso) throw new Error(`El lote ${LOTE} no tiene expediente: créalo antes (T11 de cadena-integral-web.mjs).`);
const det = exige(await q('eudr.cooperativa', 'GET', `${B}/dd-cases/${caso.id}`), [200], 'expediente');
const cont = det.latest.content;
const lotId = cont.subject.id;
const plotIds = cont.plots.map((p) => p.plot_id);
console.log(`\n== Tramo final · ${org.name} · ${LOTE} · expediente ${caso.case_number} · ${plotIds.length} parcela(s) · ${cont.deliveries.length} entrega(s) ==\n`);

// --- 1) Parcela: país de producción y evaluación vigente del perfil técnico (GEOLOCATION_PROFILE)
for (const plotId of plotIds) {
  const p = exige(await q('admin.cooperativa', 'GET', `${B}/plots/${plotId}`), [200], 'parcela');
  // El detalle de la parcela no trae el país: se toma de la instantánea (declaración vigente y su número).
  const pc = (await q('admin.cooperativa', 'GET', `${B}/plots/${plotId}/production-country`)).b;
  const pais = pc?.current ?? pc?.declaration ?? (pc?.country ? pc : null);
  if (pais?.country !== 'EC') {
    const n = Number(pais?.declaration_number ?? 0);
    exige(await q('admin.cooperativa', 'POST', `${B}/plots/${plotId}/production-country`, { operation_id: randomUUID(), expected_declaration_number: n, country: 'EC' }), [200, 201], 'país de producción');
    paso('admin.cooperativa', `parcela ${p.plot_code}: país de producción declarado (EC)`);
  }
  const ev = exige(await q('admin.cooperativa', 'POST', `${B}/plots/${plotId}/geo-profile/evaluations`, { operation_id: randomUUID() }), [201], 'perfil técnico');
  paso('admin.cooperativa', `parcela ${p.plot_code}: evaluación del perfil técnico = ${ev.evaluation?.status ?? ev.status ?? 'registrada'}`);
}

// --- Subir un documento FICTICIO y esperar el análisis antimalware
async function subir(cta, tipo, ownerType, ownerId, titulo) {
  const fd = new FormData();
  fd.set('operation_id', randomUUID()); fd.set('document_type', tipo); fd.set('owner_type', ownerType); fd.set('owner_id', ownerId);
  fd.set('title', `${titulo} (${F})`); fd.set('file', pdf(titulo), `${tipo.toLowerCase()}_ficticio.pdf`);
  const doc = exige(await q(cta, 'POST', `${B}/documents`, fd), [201], `documento ${tipo}`).document;
  const vid = doc.versions[0].id;
  for (let i = 0; i < 30; i++) {
    const d = (await q(cta, 'GET', `${B}/documents/${doc.id}`)).b;
    const v0 = (d.versions ?? d.document?.versions ?? []).find((x) => x.id === vid) ?? {};
    const scan = v0.scan?.status ?? v0.scan_status;
    if (scan === 'CLEAN') return { id: doc.id, vid };
    if (scan && !['PENDING', 'SCANNING', 'QUEUED'].includes(scan)) throw new Error(`documento ${tipo}: análisis ${scan}`);
    await esperar(1000);
  }
  return { id: doc.id, vid };
}

// --- 2) Soporte de cada entrega (DELIVERY_SUPPORTS)
for (const d of cont.deliveries) {
  const ent = exige(await q('admin.cooperativa', 'GET', `${B}/deliveries/${d.id}`), [200], 'entrega');
  if ((ent.supports ?? []).length) { paso('admin.cooperativa', `${d.code}: ya tiene soporte`); continue; }
  const doc = await subir('admin.cooperativa', 'DELIVERY_SUPPORT', 'producer', ent.producer.id, `Nota de entrega ${d.code}`);
  exige(await q('admin.cooperativa', 'POST', `${B}/deliveries/${d.id}/supports`, { operation_id: randomUUID(), document_version_id: doc.vid, support_kind: 'DELIVERY_NOTE' }), [201], 'vincular soporte');
  paso('admin.cooperativa', `${d.code}: nota de entrega ficticia subida, analizada y vinculada`);
}

// --- 3) Evaluación legal de cada parcela con evidencia propia del sujeto (LEGAL_PROFILE)
for (const plotId of process.argv.includes('--saltar-legal') ? [] : plotIds) {  // --saltar-legal: ya evaluada en una ejecución anterior
  const p = exige(await q('eudr.cooperativa', 'GET', `${B}/plots/${plotId}`), [200], 'parcela');
  const tenencia = await subir('admin.cooperativa', 'LAND_TENURE', 'plot', plotId, `Escritura de la parcela ${p.plot_code}`);
  const declaracion = await subir('admin.cooperativa', 'FIELD_EVIDENCE', 'producer', p.producer?.id ?? p.producer_id, `Declaración del productor para ${p.plot_code}`);
  const prep = exige(await q('eudr.cooperativa', 'POST', `${B}/legal-assessments`, { operation_id: randomUUID(), plot_id: plotId }), [201], 'evaluación legal');
  const evId = prep.id ?? prep.assessment?.id ?? prep.evaluation?.id;
  const vista = exige(await q('eudr.cooperativa', 'GET', `${B}/legal-assessments/${evId}`), [200], 'evaluación legal');
  for (const it of vista.items) {
    const tenure = it.rule_code === 'FICT-TENURE';
    exige(await q('eudr.cooperativa', 'PUT', `${B}/legal-assessments/${evId}/items/${it.id}`, {
      applicability: 'APPLICABLE', applicability_reason: 'Aplica a la parcela de origen (regla ficticia de demostración).',
      evidence_version_id: tenure ? tenencia.vid : declaracion.vid, evidence_origin: tenure ? 'OFFICIAL_DOCUMENT' : 'PRODUCER_DECLARATION',
      evidence_justification: `${F}: el documento corresponde a este sujeto y cubre la obligación ficticia.`,
      result: 'SATISFIED', reason: `${F}: obligación satisfecha con evidencia del propio sujeto.`, change_note: 'tramo final de la demostración local',
      expected_version: String(it.row_version) }), [200], `ítem ${it.rule_code}`);
  }
  paso('eudr.cooperativa', `parcela ${p.plot_code}: evaluación legal con ${vista.items.length} obligación(es) satisfechas con evidencia propia (escritura y declaración ficticias)`);
}

// --- 4) Mitigaciones del lote: aporte y envío por quien la tiene asignada; verificación por el responsable EUDR
const mits = exige(await q('eudr.cooperativa', 'GET', `${B}/mitigations?lot_id=${lotId}`), [200], 'mitigaciones');
for (const m of mits) {
  let v = exige(await q('eudr.cooperativa', 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación');
  const mm = v.mitigation ?? v;
  if (mm.status === 'VERIFIED') { paso('eudr.cooperativa', `mitigación «${mm.title ?? mm.cause?.factor_code ?? mm.id}»: ya verificada`); continue; }
  const ejecutor = 'admin.cooperativa';
  if (mm.status === 'OPEN' || mm.status === 'IN_PROGRESS' || mm.status === 'REJECTED') {
    const soporte = await subir(ejecutor, 'DELIVERY_SUPPORT', 'producer', (await q(ejecutor, 'GET', `${B}/deliveries/${cont.deliveries[0].id}`)).b.producer.id, `Soporte vigente para la mitigación «${mm.title ?? mm.cause?.factor_code ?? mm.id}»`);
    exige(await q(ejecutor, 'POST', `${B}/mitigations/${m.id}/supports`, { operation_id: randomUUID(), document_version_id: soporte.vid }), [201], 'aporte de mitigación');
    v = exige(await q(ejecutor, 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación');
    exige(await q(ejecutor, 'POST', `${B}/mitigations/${m.id}/submit`, { operation_id: randomUUID(), expected_version: Number((v.mitigation ?? v).row_version), note: `${F}: soporte vigente aportado; se solicita verificación.` }), [201], 'envío de mitigación');
    paso(ejecutor, `mitigación «${mm.title ?? mm.cause?.factor_code ?? mm.id}»: soporte ficticio aportado y enviada a verificación`);
  }
  v = exige(await q('eudr.cooperativa', 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación');
  exige(await q('eudr.cooperativa', 'POST', `${B}/mitigations/${m.id}/decisions`, { operation_id: randomUUID(), expected_version: Number((v.mitigation ?? v).row_version), decision: 'VERIFIED',
    reason: `${F}: el soporte aportado es vigente y corresponde al lote.`, criterion_met: true }), [201], 'verificación de mitigación');
  paso('eudr.cooperativa', `mitigación «${mm.title ?? mm.cause?.factor_code ?? mm.id}»: VERIFICADA por otra persona que quien la ejecutó`);
}

// --- 5) Riesgo: nueva evaluación (administración), revisión y conclusión humana (responsable EUDR)
const ev = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${lotId}/evaluations`, { operation_id: randomUUID() }), [201], 'evaluación de riesgo').evaluation;
paso('admin.cooperativa', `riesgo: evaluación ${ev.evaluation_number ?? ev.number} con catálogo ${ev.rule_set_version ?? ev.rule_set?.version ?? '(adoptado)'} · resultado técnico ${typeof ev.technical_result === 'object' ? (ev.technical_result?.code ?? ev.technical_result?.label ?? JSON.stringify(ev.technical_result).slice(0, 60)) : ev.technical_result}`);
const factores = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}`), [200], 'evaluación').factors;
const pendientes = factores.filter((f) => f.result !== 'NOT_HIT').map((f) => `${f.code}:${f.result}`);
console.log(`    factores no favorables: ${pendientes.join(', ') || 'ninguno'}`);
for (const action of ['START_REVIEW', 'RESOLVE']) {
  exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/reviews`, { operation_id: randomUUID(), action, reason: `${F}: revisión humana del riesgo` }), [201], `revisión ${action}`);
}
paso('eudr.cooperativa', 'riesgo: revisión iniciada y resuelta con motivo');
const ctx = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}/conclusions`), [200], 'contexto de conclusión');
const neg = ctx.options?.NEGLIGIBLE;
if (neg?.allowed === false || neg?.blocked) {
  console.log(`    conclusión NEGLIGIBLE no admitida todavía: ${JSON.stringify(neg.blockers ?? neg.reasons ?? neg).slice(0, 400)}`);
} else {
  const gaps = neg?.gaps_to_resolve ?? [];
  const r = await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev.id}/conclusions`, { operation_id: randomUUID(), result: 'NEGLIGIBLE',
    reason: `${F}: con la evidencia ficticia registrada, el riesgo se concluye despreciable para la demostración.`,
    supports: [{ kind: 'CITATION', citation: 'Expediente de demostración local (ficticio)' }], expected_current_conclusion_id: null,
    gap_resolutions: gaps.map((g) => ({ scope: g.scope, code: g.code, kind: 'NOT_APPLICABLE', support_index: 0, justification: `${F}: la carencia ${g.scope}:${g.code} no aplica a esta operación de demostración.` })) });
  if (r.s === 201) paso('eudr.cooperativa', `riesgo: conclusión humana NEGLIGIBLE registrada${gaps.length ? ` (${gaps.length} carencia(s) justificadas)` : ''}`);
  else console.log(`    conclusión rechazada por el servidor: HTTP ${r.s} ${JSON.stringify(r.b).slice(0, 500)}`);
}

// --- 6) Nueva instantánea del expediente y requisitos
const snap = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases/${caso.id}/snapshots`, { operation_id: randomUUID() }), [201], 'instantánea').snapshot;
const fin = exige(await q('eudr.cooperativa', 'GET', `${B}/dd-cases/${caso.id}`), [200], 'expediente').latest;
paso('eudr.cooperativa', `instantánea ${fin.snapshot_number} capturada · preparación: ${fin.readiness?.captured ?? fin.readiness}`);
for (const r of fin.requirements) console.log(`    ${r.status.padEnd(14)} ${r.code.padEnd(26)} ${r.status === 'MET' ? '' : r.detail.slice(0, 160)}`);
console.log(`\nsnapshot_id=${snap?.id ?? fin.id}`);
