// Capítulo 7 (A) · Diana Ponce (EUDR) acepta la cédula y el título de propiedad de Gloria, explica el rechazo sin usarlo,
// y encarga el análisis satelital REAL (Whisp) de DEMO-PAR-012. Las revisiones son decisiones de ejemplo sobre documentos ficticios.
import { toma, entrarOrg, cerrar, WEB, ENSAYO } from './comun-d.mjs';
const t = await toma('d07-diana', 'eudr.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/documentos`); await p.locator('#doc-filter').waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c7-bandeja', async () => {
  await t.explicar(p.locator('table').first(), { titulo: 'Documentos de la organización', filas: [['Cada fila', 'Titular, versión vigente y vigencia'], ['Filtro', 'Por tipo'], ['Regla', 'Nadie revisa lo que subió']] }, { zoom: 1.1 });
  await t.w(3000); await t.normal(); await t.explicar(p.locator('#doc-filter'), null, { zoom: 1.5 });
});
async function abrir(re) {
  await p.goto(`${WEB}/organizaciones/${org}/documentos`); await p.locator('#doc-filter').waitFor(); await t.w(800);
  const l = p.getByRole('link', { name: re }).first(); await l.scrollIntoViewIfNeeded(); await t.explicar(l, null, { zoom: 1.4 }); await t.w(900); await t.normal();
  await l.click(); await p.getByRole('heading', { name: 'Versiones' }).waitFor({ timeout: 30000 }); await t.w(1200);
}
const motivo = () => p.getByLabel('Motivo de la revisión').first();
await t.paso('c7-cedula', async () => {
  await abrir(/Cédula de Gloria Bailón/);
  await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Qué comprobar', filas: [['Legible y completa', 'Ambos lados, sin cortes'], ['Coincide', 'Nombre y número con el registro'], ['Vigente', 'No vencida']] }, { zoom: 1.3 });
  await t.w(4000); await t.normal(); const d = p.getByRole('button', { name: /^Descargar v/ }).first(); if (await d.count()) await t.explicar(d, null, { zoom: 1.5 });
});
await t.paso('c7-aceptar', async () => {
  await t.normal(); await t.explicar(motivo(), { titulo: 'Motivo de la revisión', filas: [['Obligatorio', 'Para aceptar y para rechazar'], ['Ejemplo', 'Legible, completa y coincide con el registro'], ['Queda sobre', 'Esa versión exacta']] }, { zoom: 1.4 });
  await t.teclear(motivo(), 'Legible, completa y coincide con el registro de la productora (ejemplo)', 45); await t.normal();
  await t.confirmar(p.getByRole('button', { name: 'Aceptar versión' }).first()); await t.w(2500);
  await t.explicar(p.getByRole('heading', { name: 'Versiones' }).locator('xpath=ancestor::section[1]'), null, { zoom: 1.15 });
});
await t.paso('c7-rechazar', async () => {
  await t.normal(); const r = p.getByRole('button', { name: 'Rechazar versión' }).first();
  const obj = (await r.count()) ? r : p.getByRole('heading', { name: 'Versiones' });
  await t.explicar(obj, { titulo: 'Rechazar versión', filas: [['Cuándo', 'Borrosa, de otra persona o vencida'], ['Motivo', 'Qué falta o qué corregir'], ['Después', 'Se aporta una versión nueva'], ['Nada se borra', 'Queda en el historial']] }, { zoom: 1.35 });
});
await t.paso('c7-titulo', async () => {
  await t.normal(); await abrir(/Título de propiedad de Los Almendros/);
  await t.explicar(motivo(), { titulo: 'Título de propiedad', filas: [['Titular', 'Gloria Bailón'], ['Finca', 'Los Almendros'], ['Inscripción', 'Registro de la Propiedad']] }, { zoom: 1.4 });
  await t.teclear(motivo(), 'Titular y finca coinciden; consta la inscripción en el Registro de la Propiedad (ejemplo)', 40); await t.normal();
  await t.confirmar(p.getByRole('button', { name: 'Aceptar versión' }).first()); await t.w(2000);
});
await t.paso('c7-analizar', async () => {
  await p.goto(`${WEB}/organizaciones/${org}/parcelas?q=${ENSAYO ? 'DEMO-PAR-011' : 'DEMO-PAR-012'}`); await t.w(1200);
  await p.getByRole('link', { name: /DEMO-PAR-01[12]/ }).first().click(); await p.locator('#sat-title').waitFor({ timeout: 30000 }); await t.w(1200);
  const sec = p.locator('#sat-title').locator('xpath=ancestor::section[1]'); await sec.scrollIntoViewIfNeeded();
  const b = sec.getByRole('button', { name: /^Analizar/ }).first();
  await t.explicar(b.or(p.locator('#sat-title')).first(), { titulo: 'Análisis satelital', filas: [['Qué hace', 'Envía el contorno exacto al proveedor'], ['Proveedor', 'Whisp (FAO, Open Foris)'], ['Tarda', 'Segundos o minutos'], ['Es', 'Dato del proveedor']] }, { zoom: 1.35 });
  await t.w(1500); await t.normal(); if (await b.count()) await t.confirmar(b); await t.w(4000);
  await t.explicar(sec, null, { zoom: 1.05 });
});
await t.normal(); await t.fin(); await cerrar();
