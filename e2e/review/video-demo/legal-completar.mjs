// Completa la evaluación legal MÁS RECIENTE de una parcela con sus documentos aceptados (misma API que la pantalla; ejemplo ficticio).
import { q, exige, lista } from '../ejemplo-completo/comun.mjs';
const [ORG, PL, PID, EV] = process.argv.slice(2); const B = `/api/v1/organizations/${ORG}`; const C = 'eudr.cooperativa';
const docs = [...lista((await q(C, 'GET', `${B}/documents?owner_type=plot&owner_id=${PL}`)).b), ...lista((await q(C, 'GET', `${B}/documents?owner_type=producer&owner_id=${PID}`)).b)].filter((d) => !/Título de propiedad y[A-Z]/.test(d.title));
const MAP = { TENURE: /^Título de propiedad y certificado/, ENVIRONMENT: /^Registro ambiental/, LAND_USE: /^Certificado de uso del suelo/, LABOUR: /^Constancia de cumplimiento laboral/, FPIC: /^Certificado de no afectación/, TAX: /^RUC \/ RISE/, HUMAN_RIGHTS: /^Declaración juramentada/, ANTICORRUPTION: /^Declaración juramentada/, CUSTOMS: /^Declaración juramentada/ };
const vista = exige(await q(C, 'GET', `${B}/legal-assessments/${EV}`), [200], 'ev'); let ok = 0;
for (const it of vista.items) { const mat = it.rule_code.replace('FICT-', '').replace('-', '_'); const d = docs.find((x) => MAP[mat]?.test(x.title));
  const det = exige(await q(C, 'GET', `${B}/documents/${d.id}`), [200], 'doc'); const vid = det.versions.at(-1).id;
  const r = await q(C, 'PUT', `${B}/legal-assessments/${EV}/items/${it.id}`, { applicability: 'APPLICABLE', applicability_reason: 'Aplica a toda parcela de origen de cacao (regla ficticia de demostración).',
    evidence_version_id: vid, evidence_origin: d.title.startsWith('Declaración') ? 'PRODUCER_DECLARATION' : 'OFFICIAL_DOCUMENT', evidence_justification: `«${d.title}» corresponde a esta parcela o a su productora y cubre la obligación.`,
    result: 'SATISFIED', reason: 'Obligación satisfecha con evidencia revisada y aceptada (ejemplo ficticio).', change_note: 'video de demostración guiada', expected_version: String(it.row_version) });
  if (r.s === 200) ok++; else console.log(it.rule_code, r.s, JSON.stringify(r.b).slice(0, 200)); }
console.log(`evaluación ${EV}: ${ok}/${vista.items.length}`);
