// Capítulo 10 · Diana Ponce: riesgo del lote seco de Gloria, mitigación, expediente e instantánea (queda detenido: datos reales);
// luego DD-2026-00003 (lote A), que completó el camino. Datos ADITIVOS y FICTICIOS.
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { toma, entrarOrg, cerrar, WEB, DIR_D } from './comun-d.mjs';
import { siHay, recorrer } from './_util.mjs';
const sql = (q) => execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "${q}"`).toString().trim();
// Lote seco de Gloria: el lote más reciente de cacao seco que desciende de su entrega (se busca por el código impreso en la toma 9).
let seco = null; try { seco = JSON.parse(readFileSync(DIR_D + 'lote-gloria.json', 'utf8')).seco; } catch {}
const LOT = process.env.LOT || sql(seco ? `select id from lots where lot_code='${seco}'` : `select l.id from lots l join products p on p.id=l.product_id where p.code='CACAO_SECO' order by l.created_at desc limit 1`);
const LCODE = sql(`select lot_code from lots where id='${LOT}'`);
const DDA = 'a5ad304d-907e-4c5e-b25c-16bfefea4704';
const t = await toma('d10-dd', 'eudr.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/riesgo/${LOT}`); await t.w(2500);
await t.paso('c10-riesgo', async () => {
  const b = p.getByRole('button', { name: 'Evaluar' }); await siHay(t, b, { titulo: 'Evaluar el riesgo', filas: [['Reúne', 'Parcelas, satélite, documentos y legalidad'], ['Resultado', 'Evaluación numerada que se conserva']] }, { zoom: 1.4 });
  await t.w(1500); await t.normal(); await b.click(); await p.getByRole('heading', { name: /Evaluación \d+/ }).first().waitFor({ timeout: 30000 }); await t.w(2000);
  await t.explicar(p.getByRole('heading', { name: /Evaluación \d+/ }).first(), null, { zoom: 1.4 });
});
await t.paso('c10-factores', async () => {
  await t.normal(); const tb = p.locator('table').first(); await siHay(t, tb, { titulo: 'Factores', filas: [['Cada uno', 'Qué encontró y de dónde sale'], ['Lo que no se sabe', 'Desconocido, nunca bueno'], ['Riesgo bajo', 'No prueba cumplimiento']] }, { zoom: 1.1 });
  await t.w(3000); await t.normal(); await recorrer(t, 2);
});
await t.paso('c10-mitigacion', async () => {
  const form = p.getByRole('form', { name: 'Crear mitigación' });
  if (await form.count()) {
    await form.scrollIntoViewIfNeeded(); await t.explicar(form, { titulo: 'Mitigación', filas: [['Causa', 'El factor que la origina'], ['Responsable · acción · plazo', 'Quién, qué y hasta cuándo'], ['Criterio de aceptación', 'Cómo se sabe que se resolvió']] }, { zoom: 1.1 });
    const causa = form.getByLabel('Causa'); const ops = await causa.locator('option').allTextContents(); const idx = Math.max(1, ops.findIndex((o) => /LEGAL|legal/.test(o)));
    await causa.selectOption({ index: idx }); await t.w(700);
    const r = form.getByLabel('Responsable'); const ro = await r.locator('option').allTextContents(); await r.selectOption({ index: Math.max(1, ro.findIndex((o) => /Rosa|tecnico1/i.test(o))) }); await t.w(700);
    await t.teclear(form.getByLabel('Acción'), 'Conseguir el certificado de uso del suelo del GAD de Bolívar para DEMO-PAR-012 (ejemplo)', 35);
    await form.getByLabel('Plazo').fill('2027-01-31'); await t.w(600);
    await t.teclear(form.getByLabel('Criterio de aceptación'), 'Certificado subido y aceptado por otra persona autorizada', 35);
    await t.normal(); await t.confirmar(form.getByRole('button', { name: 'Crear mitigación' })); await t.w(2500);
    await siHay(t, p.getByRole('list', { name: 'Mitigaciones del lote' }), null, { zoom: 1.3 });
  }
});
await p.goto(`${WEB}/organizaciones/${org}/diligencia`); await t.w(2000);
await t.paso('c10-expediente', async () => {
  const fd = p.getByRole('form', { name: 'Crear expediente' }); await fd.waitFor({ timeout: 30000 });
  await t.explicar(fd, { titulo: 'Crear expediente', filas: [['Lote', LCODE], ['Alcance', 'Qué cacao cubre y de qué parcela']] }, { zoom: 1.25 });
  const sel = fd.getByLabel('Lote'); const o = sel.locator('option', { hasText: LCODE }).first();
  if (await o.count()) await sel.selectOption(await o.getAttribute('value')); await t.w(800);
  await t.teclear(fd.getByLabel('Alcance'), 'Cacao seco de Gloria Bailón (DEMO-RV-012) · parcela DEMO-PAR-012 (ejemplo)', 35); await t.normal();
  if (await t.confirmar(fd.getByRole('button', { name: 'Crear expediente' }))) {
    await t.w(2500); await p.getByRole('table', { name: 'Expedientes' }).locator('tbody tr').filter({ hasText: LCODE }).getByRole('link').first().click();
    await p.getByRole('heading', { name: /Expediente DD-/ }).waitFor({ timeout: 20000 }); await t.w(1500);
  }
});
await t.paso('c10-instantanea', async () => {
  const b = p.getByRole('button', { name: 'Capturar instantánea' });
  if (await siHay(t, b, { titulo: 'Instantánea', filas: [['Congela', 'Lo que se sabe en ese momento'], ['Compuertas', 'Origen, ubicación, satélite, legalidad, documentos, riesgo'], ['Cada una', 'Cumplida, pendiente o bloqueada, y por qué']] }, { zoom: 1.4 })) {
    await t.w(1500); await t.normal(); await b.click(); await p.getByRole('heading', { name: /Preparación \(instantánea \d+\)/ }).first().waitFor({ timeout: 30000 }); await t.w(2000);
    await t.explicar(p.getByRole('heading', { name: /Preparación \(instantánea \d+\)/ }).first(), null, { zoom: 1.35 });
  }
});
await t.paso('c10-bloqueado', async () => { await t.normal(); await recorrer(t, 3, 600, 3500); await siHay(t, p.getByRole('button', { name: 'Generar paquete de diligencia' }), { titulo: 'Todavía no', filas: [['Faltan', 'Requisitos legales y la mitigación'], ['Después', 'Nueva instantánea']] }, { zoom: 1.4 }); });
await p.goto(`${WEB}/organizaciones/${org}/diligencia/${DDA}`); await t.w(2500);
await t.paso('c10-ejemplo', async () => {
  await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'DD-2026-00003', filas: [['Instantánea 4', 'Todas las compuertas cumplidas'], ['Listo (READY)', 'Preparado en Terra Link'], ['No es', 'La declaración oficial (DDS)']] }, { zoom: 1.3 });
  await t.w(3000); await t.normal(); await recorrer(t, 3, 600, 3500);
});
await t.paso('c10-paquete', async () => {
  await t.arriba(); await siHay(t, p.getByText(/despachado/i), { titulo: 'Paquete de diligencia', filas: [['Incluye', 'GeoJSON de parcelas, índice de evidencias, huella'], ['Lo usa', 'El importador, en TRACES'], ['Aviso', 'En qué embarque se despachó']] }, { zoom: 1.35 });
  await t.w(3000); await t.normal(); await recorrer(t, 2, 650, 3500);
});
await t.normal(); await t.fin(); await cerrar();
