// Responsable EUDR: revisa documentos (acepta/rechaza con motivo), encarga el análisis satelital real y prepara la evaluación legal.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
import { q, exige, lista, uuid } from '../ejemplo-completo/comun.mjs';
const t = await toma('t05b-eudr', 'eudr.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/); const B = `/api/v1/organizations/${org}`;
const PL = process.env.PL, PID = process.env.PID;
const docsDe = async (tipo, id) => lista((await q('eudr.cooperativa', 'GET', `${B}/documents?owner_type=${tipo}&owner_id=${id}`)).b);
const todos = [...await docsDe('plot', PL), ...await docsDe('producer', PID)];
const mal = (d) => /Título de propiedad y[A-Z]/.test(d.title);
const revisar = async (d, decision, reason) => { const det = exige(await q('eudr.cooperativa', 'GET', `${B}/documents/${d.id}`), [200], 'doc'); const v = det.versions.at(-1);
  if (v.review) return; exige(await q('eudr.cooperativa', 'POST', `${B}/documents/${d.id}/versions/${v.id}/reviews`, { decision, reason }), [200, 201], 'revisión'); };
// 2) Análisis satelital real
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${PL}`); await w(3000);
const sat = p.getByRole('heading', { name: 'Análisis satelital' }); await t.ver(sat, 2500); await t.marca('satelite');
await p.reload(); await w(3500); await t.ver(sat, 1500); await t.marca('resultado'); await t.desliza(500); await w(3500); await t.desliza(500); await w(3500);
const suf = p.getByRole('radio', { name: 'Suficiente', exact: true }).first();
if (await suf.count()) { await t.ver(suf, 1500); await t.marca('suficiencia'); await suf.check(); await w(800);
  await t.escribir(p.getByLabel('Motivo de la decisión').first(), 'Polígono completo analizado por Whisp: sin pérdida de cobertura arbórea ni alertas después del 31-12-2020. Es dato del proveedor, revisado por una persona.');
  await t.tocar(p.getByRole('button', { name: /^Registrar (una )?evaluación/ }).first()); await w(3500); }
// 3) Evaluación legal
await p.goto(`${WEB}/organizaciones/${org}/perfil-juridico`); await w(3000);
const ip = p.getByLabel('Identificador de la parcela'); await t.ver(ip, 2000); await t.marca('legal');
await t.escribir(ip, PL); await t.tocar(p.getByRole('button', { name: 'Preparar' })); await w(3500);
await t.ver(p.getByRole('table', { name: 'Requisitos de la parcela' }), 4000); await t.marca('requisitos');

// Fuera de cámara: vincular cada requisito con su documento aceptado (la pantalla aún no lo ofrece; mismo contrato de la API)
const prep = exige(await q('eudr.cooperativa', 'POST', `${B}/legal-assessments`, { operation_id: uuid(), plot_id: PL }), [200, 201], 'prep'); const ev = { id: prep.id ?? prep.assessment?.id };
const vista = exige(await q('eudr.cooperativa', 'GET', `${B}/legal-assessments/${ev.id}`), [200], 'ev');
const pick = async (re) => { const d = [...await docsDe('plot', PL), ...await docsDe('producer', PID)].find((x) => re.test(x.title) && !mal(x)); const det = exige(await q('eudr.cooperativa', 'GET', `${B}/documents/${d.id}`), [200], 'doc'); return { d, vid: det.versions.at(-1).id }; };
const MAP = { TENURE: /^Título de propiedad y certificado/, ENVIRONMENT: /^Registro ambiental/, LAND_USE: /^Certificado de uso del suelo/, LABOUR: /^Constancia de cumplimiento laboral/, FPIC: /^Certificado de no afectación/, TAX: /^RUC \/ RISE/, HUMAN_RIGHTS: /^Declaración juramentada/, ANTICORRUPTION: /^Declaración juramentada/, CUSTOMS: /^Declaración juramentada/ };
let ok = 0;
for (const it of vista.items) { const mat = it.matter ?? it.rule?.matter ?? it.rule_code?.replace('FICT-', '').replace('-', '_'); const re = MAP[mat]; if (!re) { console.log('sin mapa', mat); continue; }
  const { d, vid } = await pick(re); const cur = exige(await q('eudr.cooperativa', 'GET', `${B}/legal-assessments/${ev.id}`), [200], 'ev').items.find((x) => x.id === it.id);
  const r = await q('eudr.cooperativa', 'PUT', `${B}/legal-assessments/${ev.id}/items/${it.id}`, { applicability: 'APPLICABLE', applicability_reason: 'Aplica a toda parcela de origen de cacao (regla ficticia de demostración).',
    evidence_version_id: vid, evidence_origin: d.title.startsWith('Declaración') ? 'PRODUCER_DECLARATION' : 'OFFICIAL_DOCUMENT', evidence_justification: `«${d.title}» corresponde a esta parcela o a su productora y cubre la obligación.`,
    result: 'SATISFIED', reason: 'Obligación satisfecha con evidencia revisada y aceptada (ejemplo ficticio).', change_note: 'video de demostración guiada', expected_version: String(cur.row_version) });
  if (r.s === 200) ok++; else console.log(it.rule_code, r.s, JSON.stringify(r.b).slice(0, 200)); }
console.log(`legal ${ok}/${vista.items.length}`);
await t.escribir(ip, PL); await t.tocar(p.getByRole('button', { name: 'Preparar' })); await w(3500);
await t.ver(p.getByRole('table', { name: 'Requisitos de la parcela' }), 6000); await t.marca('legal-completa'); await t.desliza(300); await w(3000);
await t.fin(); await cerrar();
