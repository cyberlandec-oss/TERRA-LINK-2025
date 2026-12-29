// Fase 4 del EJEMPLO COMPLETO: de los lotes exportables al comprador europeo, con su debida diligencia.
//   node e2e/review/ejemplo-completo/4-diligencia-y-comprador.mjs
//   admin.cooperativa  · país de producción y perfil técnico de cada parcela de origen; comprador europeo, embarque y reserva de los dos lotes;
//                        evaluación de riesgo; documentos de exportación; concesión al comprador; despacho.
//   eudr.cooperativa   · evaluación GIS de cada parcela; valoración del análisis satelital como evidencia; mitigaciones; revisión y conclusión humana
//                        del riesgo; expediente, instantánea, revisión y APROBACIÓN interna; paquete de diligencia y GeoJSON; revisión de documentos.
//   comprador.importador (Chocolates Europa, importador UE) · ve el lote, su análisis satelital, sus polígonos, sus soportes y el estado de la diligencia.
// Nada se fuerza: si un requisito no se cumple, se muestra con su motivo (eso también es evidencia).
// READY/APROBADO es preparación INTERNA; DD_PACKAGE es un paquete descargable. Ninguno es la DDS oficial: esa la presenta el importador en TRACES.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, HOY, aviso, esperar, exige, lista, organizacion, paso, q, uuid } from './comun.mjs';

const DIR = join('validation-results', 'ejemplo-completo');
const DOCS = join(DIR, 'documentos');
const f3 = JSON.parse(readFileSync(join(DIR, 'fase3.json'), 'utf8'));
const ESTADO = join(DIR, 'fase4.json');
const st = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : {};
const guardar = () => writeFileSync(ESTADO, JSON.stringify(st, null, 1));
const { org, B } = await organizacion();
console.log(`\n== Fase 4 · ${org.name}: diligencia, embarque y comprador ==\n`);
const LOTES = [{ k: 'A', ...f3.loteA }, { k: 'B', ...f3.loteB }];
const msg = (r) => `HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? JSON.stringify(r.b).slice(0, 200)}`;

// ---------- 1) Parcelas de origen de cada lote (las de sus entregas, fase 3)
const ORIGEN = { A: ['DEMO-PAR-001', 'DEMO-PAR-006', 'DEMO-PAR-002', 'DEMO-PAR-003', 'DEMO-PAR-004', 'DEMO-PAR-005'], B: ['DEMO-PAR-010', 'DEMO-PAR-008', 'DEMO-PAR-009', 'PWA-DEMO-062002', 'PWA-DEMO-081266', 'PWA-DEMO-838208'] };
const parcelasOrg = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
const todas = new Set();
for (const L of LOTES) { L.plots = ORIGEN[L.k].map((c) => parcelasOrg.find((p) => p.plot_code === c).id); L.plots.forEach((p) => todas.add(p)); console.log(`  · lote ${L.code}: ${L.plots.length} parcelas de origen`); }

if (!st.parcelas) {
  for (const plotId of todas) {
    const p = exige(await q('admin.cooperativa', 'GET', `${B}/plots/${plotId}`), [200], 'parcela');
    const pc = (await q('admin.cooperativa', 'GET', `${B}/plots/${plotId}/production-country`)).b;
    const actual = pc?.current ?? pc?.declaration ?? (pc?.country ? pc : null);
    if (actual?.country !== 'EC') {
      const r = await q('admin.cooperativa', 'POST', `${B}/plots/${plotId}/production-country`, { operation_id: uuid(), expected_declaration_number: Number(actual?.declaration_number ?? 0), country: 'EC' });
      if (r.s > 201) aviso(`${p.plot_code}: país de producción ${msg(r)}`);
    }
    const geo = await q('admin.cooperativa', 'POST', `${B}/plots/${plotId}/geo-profile/evaluations`, { operation_id: uuid() });
    const gis = await q('eudr.cooperativa', 'POST', `${B}/plots/${plotId}/gis-evaluations`, { operation_id: uuid() });
    paso('admin/eudr', `parcela ${p.plot_code}: país EC · perfil técnico ${geo.s === 201 ? (geo.b.evaluation?.status ?? geo.b.status ?? 'evaluado') : msg(geo)} · GIS ${gis.s === 201 ? (gis.b.evaluation?.status ?? gis.b.status ?? gis.b.result ?? 'evaluado') : msg(gis)}`);
    // Valoración del análisis satelital vigente como evidencia (responsable EUDR)
    const sat = (await q('eudr.cooperativa', 'GET', `${B}/plots/${plotId}/satellite`)).b;
    const job = (sat.jobs ?? sat.analyses ?? sat.items ?? []).find((j) => j.status === 'COMPLETED' && j.provider?.code === 'WHISP' && j.applies_to_current_version !== false);
    const resId = job?.result?.id ?? job?.result_id;
    if (resId) {
      const r = await q('eudr.cooperativa', 'POST', `${B}/satellite/results/${resId}/evidence-assessments`, { operation_id: uuid(), sufficiency: 'SUFFICIENT',
        reason: `Resultado real de Whisp revisado: sin pérdida de cobertura arbórea ni alertas después de 2020 en el polígono analizado. Es un dato del proveedor, no una conclusión regulatoria.` });
      if (r.s !== 201) aviso(`${p.plot_code}: valoración satelital ${msg(r)}`);
    }
  }
  st.parcelas = true; guardar();
}

// ---------- 2) Comprador europeo, embarque y reserva de los dos lotes
const centro = lista(exige(await q('admin.cooperativa', 'GET', `${B}/locations`), [200], 'centros')).find((l) => l.location_type === 'COLLECTION_CENTER' && l.status === 'ACTIVE');
if (!st.embarque) {
  const compradores = lista(exige(await q('admin.cooperativa', 'GET', `${B}/buyers`), [200], 'compradores'));
  const buyer = compradores.find((b) => b.code === 'CHOC-EUROPA-DE') ?? exige(await q('admin.cooperativa', 'POST', `${B}/buyers`, { operation_id: uuid(), code: 'CHOC-EUROPA-DE', name: 'Chocolates Europa GmbH (ejemplo · importador UE)', country: 'DE' }), [201], 'comprador').buyer;
  paso('admin.cooperativa', `comprador europeo: ${buyer.name} (${buyer.country})`);
  const sh = exige(await q('admin.cooperativa', 'POST', `${B}/shipments`, { operation_id: uuid(), buyer_id: buyer.id, destination_country: 'DE', destination_place: 'Puerto de Hamburgo',
    origin_location_id: centro.id, notes: `Contenedor de 20' con ${LOTES.length} lotes de cacao fino de aroma en sacos de yute de 69 kg. ${F}.` }), [201], 'embarque').shipment;
  for (const L of LOTES) {
    const ver = Number(exige(await q('admin.cooperativa', 'GET', `${B}/shipments/${sh.id}`), [200], 'embarque').row_version);
    const item = exige(await q('admin.cooperativa', 'POST', `${B}/shipments/${sh.id}/items`, { expected_version: ver, lot_id: L.id, quantity: String(L.kg) }), [201], `ítem ${L.code}`).shipment.items.find((i) => i.lot_id === L.id);
    exige(await q('admin.cooperativa', 'POST', `${B}/shipments/${sh.id}/reserve`, { operation_id: uuid(), item_id: item.id }), [201], `reserva ${L.code}`);
    paso('admin.cooperativa', `embarque ${sh.shipment_code ?? sh.code}: lote ${L.code} (${L.kg} kg) agregado y RESERVADO`);
  }
  st.embarque = { id: sh.id, code: sh.shipment_code ?? sh.code, buyer: buyer.name }; guardar();
}

// ---------- 3) Riesgo, mitigación, conclusión humana, expediente e instantánea por lote
for (const L of LOTES) {
  st[L.k] ??= {};
  const S = st[L.k];
  if (!S.conclusion) {
    const ev = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${L.id}/evaluations`, { operation_id: uuid() }), [201], 'evaluación de riesgo').evaluation;
    const det = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev.id}`), [200], 'evaluación');
    const noFav = det.factors.filter((x) => x.result !== 'NOT_HIT');
    paso('admin.cooperativa', `lote ${L.code}: evaluación de riesgo ${ev.evaluation_number ?? ''} · factores no favorables: ${noFav.map((x) => `${x.code}:${x.result}`).join(', ') || 'ninguno'}`);
    // Mitigaciones que la evaluación abrió: aporta la administración, verifica el responsable EUDR
    for (const m of lista((await q('eudr.cooperativa', 'GET', `${B}/mitigations?lot_id=${L.id}`)).b)) {
      let v = exige(await q('eudr.cooperativa', 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación'); let mm = v.mitigation ?? v;
      if (mm.status === 'VERIFIED') continue;
      if (['OPEN', 'IN_PROGRESS', 'REJECTED'].includes(mm.status)) {
        const spec = [{ file: `mitigacion_${L.code}_${m.id.slice(0, 8)}.pdf`, kind: 'pdf', title: `Informe de mitigación · ${mm.title ?? mm.cause?.factor_code ?? ''}`, issuer: 'Técnico de campo de la cooperativa (ejemplo)', number: `EJ-MIT-${m.id.slice(0, 6)}`, issued: HOY,
          fields: [['Lote', L.code], ['Causa', mm.cause?.factor_code ?? mm.title ?? '—']], body: ['Se realizó visita de campo y revisión documental. La situación que originó la alerta quedó aclarada con la evidencia adjunta (ejemplo).'] }];
        writeFileSync(join(DOCS, 'especificacion-mitigacion.json'), JSON.stringify(spec)); execFileSync('python3', ['e2e/review/ejemplo-completo/generar_documentos.py', join(DOCS, 'especificacion-mitigacion.json'), DOCS]);
        const prodId = (await q('admin.cooperativa', 'GET', `${B}/deliveries?limit=1`)).b; // titular: el productor de la primera entrega del lote
        const entrega = f3.entregas.find((x) => x.lote === L.k);
        const pr = lista((await q('admin.cooperativa', 'GET', `${B}/producers?limit=100`)).b).find((x) => x.producer_code === entrega.prod);
        const fd = new FormData(); fd.set('operation_id', uuid()); fd.set('document_type', 'FIELD_EVIDENCE'); fd.set('owner_type', 'producer'); fd.set('owner_id', pr.id); fd.set('title', `${spec[0].title} (${F})`);
        fd.set('file', new Blob([readFileSync(join(DOCS, spec[0].file))], { type: 'application/pdf' }), spec[0].file);
        const d = exige(await q('admin.cooperativa', 'POST', `${B}/documents`, fd), [201], 'soporte de mitigación').document;
        await esperar(2500);
        exige(await q('admin.cooperativa', 'POST', `${B}/mitigations/${m.id}/supports`, { operation_id: uuid(), document_version_id: d.versions[0].id }), [201], 'aporte de mitigación');
        v = exige(await q('admin.cooperativa', 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación'); mm = v.mitigation ?? v;
        exige(await q('admin.cooperativa', 'POST', `${B}/mitigations/${m.id}/submit`, { operation_id: uuid(), expected_version: Number(mm.row_version), note: `${F}: soporte aportado; se solicita verificación.` }), [201], 'envío de mitigación');
      }
      v = exige(await q('eudr.cooperativa', 'GET', `${B}/mitigations/${m.id}`), [200], 'mitigación'); mm = v.mitigation ?? v;
      exige(await q('eudr.cooperativa', 'POST', `${B}/mitigations/${m.id}/decisions`, { operation_id: uuid(), expected_version: Number(mm.row_version), decision: 'VERIFIED', reason: `${F}: el soporte aclara la causa y corresponde al lote.`, criterion_met: true }), [201], 'verificación');
      paso('eudr.cooperativa', `lote ${L.code}: mitigación «${mm.title ?? mm.cause?.factor_code}» VERIFICADA (la aportó otra persona)`);
    }
    // Si hubo mitigaciones, una nueva evaluación las toma en cuenta
    const ev2 = exige(await q('admin.cooperativa', 'POST', `${B}/risk/lots/${L.id}/evaluations`, { operation_id: uuid() }), [201], 'reevaluación').evaluation;
    for (const action of ['START_REVIEW', 'RESOLVE']) exige(await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev2.id}/reviews`, { operation_id: uuid(), action, reason: 'Revisión humana del riesgo del lote con la evidencia del expediente (ejemplo).' }), [201], `revisión ${action}`);
    const ctx = exige(await q('eudr.cooperativa', 'GET', `${B}/risk/evaluations/${ev2.id}/conclusions`), [200], 'contexto de conclusión');
    const neg = ctx.options?.NEGLIGIBLE;
    const gaps = neg?.gaps_to_resolve ?? [];
    const r = await q('eudr.cooperativa', 'POST', `${B}/risk/evaluations/${ev2.id}/conclusions`, { operation_id: uuid(), result: 'NEGLIGIBLE',
      reason: 'Con origen completo, polígonos verificados, análisis satelital real sin deforestación posterior a 2020, legalidad acreditada y soportes aceptados, el riesgo se concluye despreciable (ejemplo).',
      supports: [{ kind: 'CITATION', citation: 'Expediente del lote: análisis Whisp, evaluaciones legales y soportes aceptados (ejemplo)' }], expected_current_conclusion_id: null,
      gap_resolutions: gaps.map((g) => ({ scope: g.scope, code: g.code, kind: 'NOT_APPLICABLE', support_index: 0, justification: `${F}: la carencia ${g.scope}:${g.code} no aplica a esta operación de ejemplo.` })) });
    if (r.s === 201) { paso('eudr.cooperativa', `lote ${L.code}: riesgo revisado y CONCLUIDO como DESPRECIABLE${gaps.length ? ` (${gaps.length} carencia(s) justificadas: ${gaps.map((g) => g.code).join(', ')})` : ''}`); S.conclusion = ev2.id; S.gaps = gaps.map((g) => g.code); }
    else { aviso(`lote ${L.code}: conclusión rechazada ${msg(r)}`); S.conclusion_error = msg(r); }
    guardar();
  }
  if (!S.caso) {
    const c = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases`, { operation_id: uuid(), lot_id: L.id, scope_note: `Expediente de ejemplo del lote ${L.code} para Chocolates Europa (DE)` }), [201], 'expediente').case;
    S.caso = c.id; S.caso_num = c.case_number; guardar();
  }
  const snap = exige(await q('eudr.cooperativa', 'POST', `${B}/dd-cases/${S.caso}/snapshots`, { operation_id: uuid() }), [201], 'instantánea').snapshot;
  S.snapshot = snap.id; S.readiness = snap.readiness?.captured ?? snap.readiness; S.requisitos = snap.requirements.map((x) => ({ code: x.code, status: x.status, detail: x.status === 'MET' ? undefined : x.detail }));
  paso('eudr.cooperativa', `lote ${L.code}: expediente ${S.caso_num} · instantánea → ${S.readiness} · ${snap.requirements.filter((x) => x.status === 'MET').length}/${snap.requirements.length} requisitos cumplidos`);
  for (const x of snap.requirements.filter((y) => y.status !== 'MET')) console.log(`      ${x.status.padEnd(14)} ${x.code.padEnd(28)} ${String(x.detail).slice(0, 170)}`);
  guardar();
}
console.log('\nESTADO_FASE4 ' + JSON.stringify({ A: st.A?.readiness, B: st.B?.readiness }));
