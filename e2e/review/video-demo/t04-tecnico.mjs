import { toma, entrarOrg, cerrar, WEB, DOCS } from './comun.mjs';
const t = await toma('t04b-tecnico', 'tecnico1.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
const vpl = (await (await import('node:child_process')).execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select id from plots where plot_code='DEMO-PAR-011'"`)).toString().trim();
const plotId = vpl;
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${plotId}`); await w(3000); await t.marca('ficha-parcela');
const docs = [
  ['Documento de tenencia de la tierra', 'Título de propiedad y certificado de tenencia', 'Registro de la propiedad (emisor ficticio)', 'tenencia_DEMO-PAR-011.pdf'],
  ['Permiso o registro ambiental', 'Registro ambiental de la actividad agrícola', 'Autoridad ambiental (emisor ficticio)', 'ambiental_DEMO-PAR-011.pdf'],
  ['Soporte ambiental', 'Certificado de uso del suelo e intersección', 'Gobierno municipal (emisor ficticio)', 'usosuelo_DEMO-PAR-011.pdf'],
  ['Soporte laboral', 'Constancia de cumplimiento laboral', 'Inspección de trabajo (emisor ficticio)', 'laboral_DEMO-PAR-011.pdf'],
  ['Soporte de derechos de terceros', 'Certificado de no afectación a territorios', 'Secretaría de pueblos (emisor ficticio)', 'territorios_DEMO-PAR-011.pdf'],
];
const sec = p.locator('section, div.card').filter({ has: p.getByRole('heading', { name: 'Subir documento' }) }).last();
await t.ver(p.getByRole('heading', { name: 'Documentos y soportes' }), 2500); await t.marca('documentos');
let k = 0;
for (const [tipo, titulo, emisor, f] of docs) {
  const ya = await p.getByRole('link', { name: new RegExp('^' + titulo + ' · DEMO-PAR-011') }).count();
  if (ya) continue;
  const sel = p.getByLabel('Tipo de documento').last();
  const v = await sel.locator('option').filter({ hasText: new RegExp(tipo) }).first().getAttribute('value');
  await t.elegir(sel, v); await t.escribir(p.getByLabel('Título').last(), `${titulo} · DEMO-PAR-011`); await t.escribir(p.getByLabel(/^Emisor/).last(), emisor);
  await p.getByLabel('Archivo').last().setInputFiles(DOCS + f); await w(900);
  await t.tocar(p.getByRole('button', { name: 'Subir documento' }).last()); await p.getByText(/Documento registrado:/).first().waitFor({ timeout: 60000 }); await w(2200);
  if (++k === 1) await t.marca('doc-subido');
}
await t.ver(p.getByRole('heading', { name: 'Documentos y soportes' }), 4000); await t.marca('documentos-listos'); await t.desliza(400); await w(3500);
const ev = p.getByRole('heading', { name: 'Evidencias del recorrido de campo' });
await t.ver(ev, 1500); await t.marca('foto');
if (!(await p.getByRole('link', { name: /Fotografía de campo · DEMO-PAR-011/ }).count())) {
  const box = p.locator('section, div.card').filter({ has: ev }).last();
  await box.getByLabel(/Archivo/).setInputFiles(DOCS + 'foto_DEMO-PAR-011.jpg'); await w(800);
  await t.escribir(box.getByLabel('Título'), 'Fotografía de campo · DEMO-PAR-011');
  await t.tocar(box.getByRole('button', { name: 'Subir evidencia' })); await w(5000);
}
await t.ver(ev, 4000);
await t.fin(); await cerrar();
