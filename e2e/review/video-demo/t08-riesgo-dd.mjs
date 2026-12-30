// Riesgo y debida diligencia: el lote nuevo queda detenido por evidencia insuficiente (real); el lote A muestra el expediente completo.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const LOT = '3bd8664d-681a-4502-959a-ed344044b9be', DDA = 'a5ad304d-907e-4c5e-b25c-16bfefea4704';
const t = await toma('t08-riesgo-dd', 'eudr.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/riesgo/${LOT}`); await w(3500); await t.marca('riesgo');
await t.tocar(p.getByRole('button', { name: 'Evaluar' })); await p.getByRole('heading', { name: /Evaluación \d+/ }).first().waitFor({ timeout: 30000 }); await w(2000);
await t.ver(p.getByRole('heading', { name: /Evaluación \d+/ }).first(), 4000); await t.marca('evaluado'); await t.desliza(500); await w(4000); await t.desliza(500); await w(4000);
const form = p.getByRole('form', { name: 'Crear mitigación' });
if (await form.count()) {
  await t.ver(form, 1500); await t.marca('mitigacion');
  const causa = form.getByLabel('Causa'); const ops = await causa.locator('option').allTextContents();
  const idx = Math.max(1, ops.findIndex((o) => /sat|cobertura|SATELLITE/i.test(o)));
  await t.elegir(causa, { index: idx }); await t.elegir(form.getByLabel('Responsable'), { index: 1 });
  await t.escribir(form.getByLabel('Acción'), 'Verificación de campo de DEMO-PAR-011 con fotografías georreferenciadas e imágenes históricas 2020–2026');
  await t.escribir(form.getByLabel('Plazo'), '2027-02-28');
  await t.escribir(form.getByLabel('Criterio de aceptación'), 'Evidencia revisada por otra persona que demuestre la cobertura después del 31-12-2020');
  await t.tocar(form.getByRole('button', { name: 'Crear mitigación' })); await w(3500);
  await t.ver(p.getByRole('list', { name: 'Mitigaciones del lote' }), 4000); await t.marca('mitigada');
}
await p.goto(`${WEB}/organizaciones/${org}/diligencia`); await w(3000);
const fd = p.getByRole('form', { name: 'Crear expediente' }); await t.ver(fd, 1500); await t.marca('expediente');
await t.elegir(fd.getByLabel('Lote'), await fd.getByLabel('Lote').locator('option', { hasText: 'LOT-2026-00012' }).first().getAttribute('value'));
await t.escribir(fd.getByLabel('Alcance'), 'Cacao seco de DEMO-RV-011 · parcela DEMO-PAR-011 (ejemplo)');
await t.tocar(fd.getByRole('button', { name: 'Crear expediente' })); await w(3000);
await t.tocar(p.getByRole('table', { name: 'Expedientes' }).locator('tbody tr').filter({ hasText: 'LOT-2026-00012' }).getByRole('link').first());
await p.getByRole('heading', { name: /Expediente DD-/ }).waitFor({ timeout: 20000 }); await w(2500);
await t.tocar(p.getByRole('button', { name: 'Capturar instantánea' })); await p.getByRole('heading', { name: /Preparación \(instantánea 1\)/ }).waitFor({ timeout: 30000 }); await w(2500);
await t.ver(p.getByRole('heading', { name: /Preparación \(instantánea 1\)/ }), 4500); await t.marca('compuertas');
await t.desliza(600); await w(4500); await t.desliza(600); await w(4500); await t.desliza(600); await w(4000);
await t.ver(p.getByRole('button', { name: 'Generar paquete de diligencia' }), 4000); await t.marca('bloqueado');
// Lote A: el expediente que sí completó el camino
await p.goto(`${WEB}/organizaciones/${org}/diligencia/${DDA}`); await w(4000); await t.marca('dd-aprobada');
for (let i = 0; i < 7; i++) { await t.desliza(650); await w(4000); }
await t.marca('dd-fin'); await t.fin(); await cerrar();
