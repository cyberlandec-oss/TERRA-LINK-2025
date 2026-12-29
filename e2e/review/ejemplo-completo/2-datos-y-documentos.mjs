// Fase 2 del EJEMPLO COMPLETO: datos de productores, documentos FICTICIOS por rol, su revisión por otra persona y la evaluación legal de cada parcela.
//   node e2e/review/ejemplo-completo/2-datos-y-documentos.mjs
// Quién hace qué (por la API real y con su rol):
//   admin.cooperativa       · documentos de la organización (RUC, SURO, Agrocalidad, IESS, SRI).
//   supervisor.cooperativa  · completa datos de los productores; sube cédula, RUC/RISE y declaración juramentada de cada productor.
//   tecnico1/2.cooperativa  · suben, de sus productores asignados, tenencia, registro ambiental, uso de suelo, laboral, consulta previa, BPA y foto de campo.
//                             (las parcelas sin técnico asignado las sube el supervisor).
//   eudr.cooperativa        · revisa y ACEPTA cada documento (otra persona que quien lo subió) y evalúa la legalidad de cada parcela con esa evidencia.
// Idempotente: un documento ya subido (mismo titular, tipo y título) no se repite; una parcela ya evaluada se salta.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, HOY, aviso, exige, lista, organizacion, paso, q, subir, uuid } from './comun.mjs';

const SALIDA = join('validation-results', 'ejemplo-completo', 'documentos');
mkdirSync(SALIDA, { recursive: true });
const { org, B } = await organizacion();
console.log(`\n== Fase 2 · ${org.name}: datos, documentos y legalidad ==\n`);
const vence = (anios) => { const d = new Date(); d.setFullYear(d.getFullYear() + anios); return d.toISOString().slice(0, 10); };
const emitido = (dias) => new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);

const productores = lista(exige(await q('supervisor.cooperativa', 'GET', `${B}/producers?limit=100`), [200], 'productores')).filter((p) => p.status === 'ACTIVE');
const parcelas = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas')).filter((p) => p.status === 'ACTIVE');
const miembros = lista(exige(await q('admin.cooperativa', 'GET', `${B}/members`), [200], 'miembros'));
const cuentaDe = (membershipId) => { const m = miembros.find((x) => x.membership_id === membershipId); return m ? m.email?.split('@')[0] : null; };

// ---------- 1) Datos de los productores (solo lo que falta; lo existente no se cambia)
const det = {};
for (const [i, p] of productores.entries()) {
  let d = exige(await q('supervisor.cooperativa', 'GET', `${B}/producers/${p.id}`), [200], 'productor');
  const empresa = !!d.legal_name;
  const falta = {};
  if (!d.document_type) falta.document_type = empresa ? 'RUC' : 'CEDULA';
  if (!d.document_number) falta.document_number = `EJ-${empresa ? '13900000' : '13000000'}${String(i + 1).padStart(2, '0')}`;
  if (!d.phone) falta.phone = `+593 00 000 ${String(1000 + i)}`;
  if (!d.address) falta.address = `Recinto ${d.community || 'La Unión'}, vía a la finca s/n (dirección ficticia)`;
  if (!d.community) falta.community = 'San Pablo';
  if (!d.canton) falta.canton = 'Bolívar';
  if (!d.parish) falta.parish = 'Calceta';
  if (Object.keys(falta).length) {
    d = exige(await q('supervisor.cooperativa', 'PATCH', `${B}/producers/${p.id}`, { expected_version: d.row_version, ...falta }), [200], 'datos del productor');
    paso('supervisor.cooperativa', `productor ${p.producer_code}: completados ${Object.keys(falta).join(', ')}`);
  }
  det[p.id] = d;
}

// ---------- 2) Especificación de documentos
const existentes = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/documents`), [200], 'documentos'));
const ya = (ownerId, tipo, titulo) => existentes.find((x) => x.owner_id === ownerId && x.document_type === tipo && (x.title ?? '').startsWith(titulo));
const docs = []; // { cta, tipo, ownerType, ownerId, titulo, file, kind, issuer, number, issued, expires, fields, body, materia, plotId }
const n = (pref) => `${pref}-${String(docs.length + 1).padStart(4, '0')}`;

const ORGDOCS = [
  ['ORG_RUC', 'Registro Único de Contribuyentes de la organización', 'Servicio de Rentas (emisor ficticio)', [['Razón social', 'Cooperativa Río Verde (ejemplo)'], ['RUC', 'EJ-1391000000001'], ['Actividad', 'Acopio y comercialización de cacao en grano'], ['Estado', 'ACTIVO']], null],
  ['ORG_SURO_REGISTRY', 'Registro de organización en el SURO', 'Registro de organizaciones agrícolas (emisor ficticio)', [['Organización', 'Cooperativa Río Verde (ejemplo)'], ['Registro', 'EJ-SURO-2026-0458'], ['Socios activos', '9']], 3],
  ['ORG_AGROCALIDAD_REGISTRY', 'Registro de operador de acopio y exportación de cacao', 'Agencia fitosanitaria (emisor ficticio)', [['Operador', 'Cooperativa Río Verde (ejemplo)'], ['Código de operador', 'EJ-OP-13-00912'], ['Alcance', 'Acopio, beneficio y exportación de cacao en grano']], 2],
  ['ORG_IESS_COMPLIANCE', 'Certificado de cumplimiento de obligaciones patronales', 'Seguridad social (emisor ficticio)', [['Empleador', 'Cooperativa Río Verde (ejemplo)'], ['Situación', 'Sin obligaciones pendientes'], ['Trabajadores afiliados', '6']], 1],
  ['ORG_TAX_COMPLIANCE', 'Certificado de cumplimiento tributario', 'Servicio de Rentas (emisor ficticio)', [['Contribuyente', 'Cooperativa Río Verde (ejemplo)'], ['Situación', 'Al día en sus obligaciones'], ['Periodo', '2026']], 1],
];
for (const [tipo, titulo, issuer, fields, anios] of ORGDOCS) {
  docs.push({ cta: 'admin.cooperativa', tipo, ownerType: 'organization', ownerId: org.id, titulo, kind: 'pdf', issuer, number: n('EJ-ORG'), issued: emitido(60), expires: anios ? vence(anios) : null, fields });
}

const nombre = (d) => d.legal_name || `${d.first_name} ${d.last_name}`;
for (const p of productores) {
  const d = det[p.id];
  const base = [['Productor', nombre(d)], ['Código', d.producer_code], ['Documento', `${d.document_type} ${d.document_number ?? ''}`.trim()], ['Comunidad', `${d.community ?? ''}, ${d.parish ?? ''}, ${d.canton ?? ''}, ${d.province ?? 'Manabí'}`]];
  if (!d.legal_name) docs.push({ cta: 'supervisor.cooperativa', tipo: 'FIELD_EVIDENCE', ownerType: 'producer', ownerId: p.id, titulo: `Copia de cédula de ${nombre(d)}`, kind: 'cedula', file: `cedula_${d.producer_code}.pdf`,
    fields: [['Apellidos', d.last_name], ['Nombres', d.first_name], ['N.º', d.document_number ?? 'EJ-0000000000'], ['Lugar', `${d.canton ?? 'Bolívar'}, Manabí`]] });
  docs.push({ cta: 'supervisor.cooperativa', tipo: 'FIELD_EVIDENCE', ownerType: 'producer', ownerId: p.id, titulo: `RUC / RISE del productor ${d.producer_code}`, kind: 'pdf', issuer: 'Servicio de Rentas (emisor ficticio)', number: n('EJ-RUC'),
    issued: emitido(400), fields: [...base, ['Actividad', 'Cultivo de cacao'], ['Régimen', 'RIMPE negocio popular (ficticio)'], ['Estado', 'ACTIVO']], materia: ['TAX'] });
  docs.push({ cta: 'supervisor.cooperativa', tipo: 'FIELD_EVIDENCE', ownerType: 'producer', ownerId: p.id, titulo: `Declaración juramentada del productor ${d.producer_code}`, kind: 'pdf', issuer: 'Declaración del productor ante la cooperativa',
    number: n('EJ-DJ'), issued: emitido(30), fields: base, materia: ['HUMAN_RIGHTS', 'ANTICORRUPTION', 'CUSTOMS'],
    body: ['Declaro bajo juramento que en mi finca no trabajan niñas, niños ni adolescentes; que no hay trabajo forzoso; que respeto los derechos de las personas que trabajan conmigo y de las comunidades vecinas.',
      'Declaro que no he ofrecido ni recibido pagos indebidos por la venta de mi cacao y que el cacao entregado a la cooperativa proviene únicamente de las parcelas registradas a mi nombre.',
      'Declaro que el cacao no ingresó por pasos no autorizados ni proviene de otro país, y que acepto que la cooperativa verifique esta información.'] });
}

for (const pl of parcelas) {
  const pd = exige(await q('eudr.cooperativa', 'GET', `${B}/plots/${pl.id}`), [200], 'parcela');
  const prod = det[pd.producer.id];
  const tecnico = cuentaDe(prod?.assigned_membership_id);
  const cta = tecnico?.startsWith('tecnico') ? tecnico : 'supervisor.cooperativa';
  const v = pd.current_version;
  const base = [['Parcela', `${pd.plot_code}${pd.name ? ` · ${pd.name}` : ''}`], ['Propietario/a', prod ? nombre(prod) : pd.producer.display_name], ['Ubicación', `${pd.canton ?? prod?.canton ?? 'Bolívar'}, ${pd.province ?? 'Manabí'}`],
    ['Superficie', `${v?.area_calculated_ha ?? v?.area_declared_ha ?? '—'} ha`], ['Cultivo', `${pd.crop}${pd.variety ? ` (${pd.variety})` : ''}`]];
  const add = (tipo, titulo, kind, extra) => docs.push({ cta, tipo, ownerType: 'plot', ownerId: pl.id, plotId: pl.id, titulo: `${titulo} · ${pd.plot_code}`, kind, ...extra });
  add('LAND_TENURE', 'Certificado de tenencia del predio', 'pdf', { issuer: 'Registro de la propiedad (emisor ficticio)', number: n('EJ-TEN'), issued: emitido(200), materia: ['TENURE'],
    fields: [...base, ['Tipo de tenencia', 'Propiedad con escritura inscrita'], ['Inscripción', `EJ-RP-2019-${String(docs.length).padStart(4, '0')}`]],
    body: ['Se certifica que el predio descrito se encuentra inscrito a nombre de la persona indicada, sin gravámenes ni litigios registrados a la fecha de emisión.'] });
  add('ENVIRONMENTAL_PERMIT', 'Registro ambiental de la actividad agrícola', 'pdf', { issuer: 'Autoridad ambiental (emisor ficticio)', number: n('EJ-AMB'), issued: emitido(150), expires: vence(3), materia: ['ENVIRONMENT'],
    fields: [...base, ['Categoría', 'Registro ambiental — bajo impacto'], ['Actividad', 'Cultivo de cacao bajo sombra']] });
  add('ENVIRONMENTAL_SUPPORT', 'Certificado de uso del suelo e intersección', 'pdf', { issuer: 'Gobierno municipal (emisor ficticio)', number: n('EJ-USO'), issued: emitido(120), materia: ['LAND_USE'],
    fields: [...base, ['Uso permitido', 'Agrícola'], ['Intersección con áreas protegidas', 'NO INTERSECTA'], ['Intersección con bosque protector', 'NO INTERSECTA']] });
  add('LABOR_SUPPORT', 'Constancia de cumplimiento laboral de la finca', 'pdf', { issuer: 'Inspección de trabajo (emisor ficticio)', number: n('EJ-LAB'), issued: emitido(90), materia: ['LABOUR'],
    fields: [...base, ['Trabajadores', 'Familiares y 1 jornalero temporal'], ['Afiliación', 'Seguro social campesino (ficticio)'], ['Trabajo infantil', 'No se registra']] });
  add('THIRD_PARTY_RIGHTS_SUPPORT', 'Certificado de no afectación a territorios de pueblos y nacionalidades', 'pdf', { issuer: 'Secretaría de pueblos (emisor ficticio)', number: n('EJ-FPIC'), issued: emitido(100), materia: ['FPIC'],
    fields: [...base, ['Territorios colectivos', 'El predio no se superpone con territorios registrados'], ['Consulta previa', 'No requerida']] });
  if (['DEMO-PAR-001', 'DEMO-PAR-003', 'DEMO-PAR-005'].includes(pd.plot_code)) add('GOOD_PRACTICES_CERT', 'Certificado de Buenas Prácticas Agrícolas', 'pdf', { issuer: 'Certificadora (emisor ficticio)', number: n('EJ-BPA'), issued: emitido(180), expires: vence(2),
    fields: [...base, ['Norma', 'Buenas Prácticas Agrícolas para cacao (ficticia)'], ['Resultado', 'CONFORME']] });
  add('FIELD_PHOTO', 'Fotografía de campo', 'foto', { file: `foto_${pd.plot_code}.jpg`, fields: [['Parcela', pd.plot_code], ['Fecha', HOY], ['Técnico', cta]] });
}
for (const d of docs) d.file ??= `${d.tipo.toLowerCase()}_${d.number ?? uuid().slice(0, 8)}.pdf`.replace(/[^a-z0-9_.-]/gi, '_');

const nuevos = docs.filter((d) => !ya(d.ownerId, d.tipo, `${d.titulo} (`));
writeFileSync(join(SALIDA, 'especificacion.json'), JSON.stringify(nuevos.map((d) => ({ ...d, title: d.titulo })), null, 1));
if (nuevos.length) execFileSync('python3', ['e2e/review/ejemplo-completo/generar_documentos.py', join(SALIDA, 'especificacion.json'), SALIDA], { stdio: 'inherit' });
console.log(`  · ${docs.length} documentos previstos; ${docs.length - nuevos.length} ya estaban; ${nuevos.length} por subir`);

// ---------- 3) Subida por el rol que corresponde y revisión por el responsable EUDR (otra persona)
const subidos = {};
for (const d of docs) {
  const previo = ya(d.ownerId, d.tipo, `${d.titulo} (`);
  if (previo) { subidos[d.titulo] = { id: previo.id, vid: previo.current_version_id ?? previo.current_version?.id, cta: d.cta, d }; continue; }
  const mime = d.file.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf';
  const fd = new FormData();
  fd.set('operation_id', uuid()); fd.set('document_type', d.tipo); fd.set('owner_type', d.ownerType); fd.set('owner_id', d.ownerId); fd.set('title', `${d.titulo} (${F})`);
  if (d.issuer) fd.set('issuer', d.issuer.slice(0, 160));
  if (d.issued) fd.set('issued_at', d.issued);
  if (d.expires) fd.set('expires_at', d.expires);
  fd.set('file', new Blob([readFileSync(join(SALIDA, d.file))], { type: mime }), d.file);
  const r = await q(d.cta, 'POST', `${B}/documents`, fd);
  if (r.s !== 201) { aviso(`${d.titulo}: no se subió con ${d.cta} (HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? ''})`); continue; }
  subidos[d.titulo] = { id: r.b.document.id, vid: r.b.document.versions[0].id, cta: d.cta, d };
  paso(d.cta, `subido: ${d.titulo}`);
}
// esperar antimalware y revisar
let aceptados = 0;
for (const [titulo, s] of Object.entries(subidos)) {
  let v0 = {};
  for (let i = 0; i < 40; i++) {
    const doc = exige(await q('eudr.cooperativa', 'GET', `${B}/documents/${s.id}`), [200], 'documento');
    v0 = (doc.versions ?? []).find((x) => x.id === s.vid) ?? {};
    if (v0.scan?.status && v0.scan.status !== 'PENDING') break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const ultima = v0.review?.decision;
  if (ultima === 'ACCEPTED') { aceptados++; continue; }
  const revisor = s.cta === 'eudr.cooperativa' ? 'admin.cooperativa' : 'eudr.cooperativa';
  const r = await q(revisor, 'POST', `${B}/documents/${s.id}/versions/${s.vid}/reviews`, { decision: 'ACCEPTED', reason: `${F}: documento legible, corresponde al titular y está vigente (revisión de ejemplo).` });
  if (r.s === 201 || r.s === 200) aceptados++; else aviso(`${titulo}: revisión no registrada (HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? ''}; antimalware ${v0.scan?.status})`);
}
paso('eudr.cooperativa', `${aceptados}/${Object.keys(subidos).length} documentos revisados y ACEPTADOS por otra persona que quien los subió`);

// ---------- 4) Evaluación legal de cada parcela con la evidencia que corresponde a cada materia
const evidencia = (plotId, prodId, materia) => Object.values(subidos).find((s) => s.d.materia?.includes(materia) && (s.d.plotId === plotId || (!s.d.plotId && s.d.ownerId === prodId)));
const previas = lista((await q('eudr.cooperativa', 'GET', `${B}/legal-assessments`)).b);
for (const pl of parcelas) {
  const pd = exige(await q('eudr.cooperativa', 'GET', `${B}/plots/${pl.id}`), [200], 'parcela');
  const vigente = previas.find((a) => a.plot_id === pl.id && a.plot_version_id === pd.current_version?.id && ['COMPLETE', 'SATISFIED', 'COMPLETED'].includes(a.status ?? a.result));
  if (vigente) { paso('eudr.cooperativa', `parcela ${pd.plot_code}: evaluación legal vigente ya registrada`); continue; }
  const prep = exige(await q('eudr.cooperativa', 'POST', `${B}/legal-assessments`, { operation_id: uuid(), plot_id: pl.id }), [201], 'evaluación legal');
  const evId = prep.id ?? prep.assessment?.id ?? prep.evaluation?.id;
  const vista = exige(await q('eudr.cooperativa', 'GET', `${B}/legal-assessments/${evId}`), [200], 'evaluación legal');
  let ok = 0;
  for (const it of vista.items) {
    const materia = it.matter ?? it.rule?.matter ?? it.rule_code?.replace('FICT-', '').replace('-', '_');
    const ev = evidencia(pl.id, pd.producer.id, materia);
    if (!ev) { aviso(`${pd.plot_code}: sin evidencia para ${materia}`); continue; }
    const oficial = !ev.d.titulo.startsWith('Declaración');
    const r = await q('eudr.cooperativa', 'PUT', `${B}/legal-assessments/${evId}/items/${it.id}`, {
      applicability: 'APPLICABLE', applicability_reason: 'Aplica a toda parcela de origen de cacao (regla ficticia de demostración).',
      evidence_version_id: ev.vid, evidence_origin: oficial ? 'OFFICIAL_DOCUMENT' : 'PRODUCER_DECLARATION',
      evidence_justification: `${F}: «${ev.d.titulo}» corresponde a esta parcela o a su productor y cubre la obligación.`,
      result: 'SATISFIED', reason: `${F}: obligación satisfecha con evidencia del propio sujeto, revisada y aceptada.`, change_note: 'ejemplo completo de la cadena', expected_version: String(it.row_version) });
    if (r.s === 200) ok++; else aviso(`${pd.plot_code} ${it.rule_code}: HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? ''}`);
  }
  paso('eudr.cooperativa', `parcela ${pd.plot_code}: evaluación legal ${ok}/${vista.items.length} obligaciones satisfechas con su evidencia`);
}
writeFileSync(join('validation-results', 'ejemplo-completo', 'fase2.json'), JSON.stringify(Object.entries(subidos).map(([t, s]) => ({ titulo: t, tipo: s.d.tipo, subio: s.cta, archivo: s.d.file, id: s.id })), null, 1));
