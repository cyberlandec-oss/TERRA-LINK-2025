import { toma, entrarOrg, cerrar, WEB, DOCS } from './comun.mjs';
const t = await toma('t03b-docs-productor', 'supervisor.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/documentos`); await p.getByRole('heading', { name: 'Subir documento' }).waitFor({ timeout: 30000 }); await w(2500); await t.marca('documentos');
const f = p.locator('main');
const docs = [['Copia de cédula de Rosa Cedeño (ejemplo)', 'Registro Civil (emisor ficticio)', 'cedula_DEMO-RV-011.pdf'],
  ['RUC / RISE de la productora DEMO-RV-011', 'Servicio de Rentas (emisor ficticio)', 'ruc_DEMO-RV-011.pdf'],
  ['Declaración juramentada de la productora DEMO-RV-011', 'Declaración ante la cooperativa (ficticia)', 'declaracion_DEMO-RV-011.pdf']];
let k = 0;
for (const [titulo, emisor, file] of docs) {
  await t.ver(p.getByRole('heading', { name: 'Subir documento' }), 800);
  const tipo = f.getByLabel('Tipo de documento');
  await t.elegir(tipo, { label: 'Evidencia del recorrido de campo (foto, croquis o acta)' });
  const tit = f.getByLabel('Titular'); const ov = await tit.locator('option').filter({ hasText: /Productor/i }).first().getAttribute('value'); await t.elegir(tit, ov); await w(1500);
  const pr = f.getByLabel('Productor', { exact: true }); const pv = await pr.locator('option').filter({ hasText: /DEMO-RV-011/ }).first().getAttribute('value'); await t.elegir(pr, pv);
  await t.escribir(f.getByLabel('Título'), titulo); await t.escribir(f.getByLabel(/^Emisor/), emisor);
  await f.getByLabel('Archivo').setInputFiles(DOCS + file); await w(900);
  if (k === 0) await t.marca('formulario-lleno');
  await t.tocar(f.getByRole('button', { name: 'Subir documento' })); await p.getByText(/Documento registrado:/).first().waitFor({ timeout: 60000 }); await w(2500);
  if (k++ === 0) await t.marca('cedula-subida');
}
const PID = process.env.PID;
await p.goto(`${WEB}/organizaciones/${org}/productores/${PID}`); await w(3000);
await t.ver(p.getByRole('heading', { name: 'Documentos y soportes' }), 4500); await t.marca('ficha-documentos'); await w(3000);
await t.fin(); await cerrar();
