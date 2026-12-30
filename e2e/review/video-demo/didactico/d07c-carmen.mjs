// Capítulo 7 (C) · Carmen (otra persona, por separación de funciones) evalúa la suficiencia de DEMO-PAR-012 y muestra la advertencia
// de señal desfavorable en DEMO-PAR-011 SIN guardar.
import { execSync } from 'node:child_process';
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const id = (c) => execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select id from plots where plot_code='${c}'"`).toString().trim();
const t = await toma('d07c-carmen', 'admin.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${id('DEMO-PAR-012')}`); await p.locator('#sat-title').waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c7-suficiencia', async () => {
  const f = p.getByRole('form', { name: 'Evaluar la suficiencia de la evidencia' }).first(); if (!(await f.count())) return;
  await f.scrollIntoViewIfNeeded(); await t.explicar(f, { titulo: 'Suficiencia de la evidencia', filas: [['Quién', 'Otra persona, no quien encargó el análisis'], ['Decide', 'Suficiente o insuficiente, con motivo'], ['Queda', 'Con su nombre']] }, { zoom: 1.2 });
  await f.getByLabel('Suficiente', { exact: true }).check(); await t.w(800);
  await t.teclear(f.getByLabel('Motivo de la decisión'), 'Las fuentes del proveedor no muestran pérdida de bosque después de 2020; la visita de campo de Rosa con acta y fotografía lo respalda (ejemplo)', 30);
  const chk = f.locator('input[type=checkbox]'); if (await chk.count()) { await t.explicar(chk.first(), { titulo: 'El proveedor no cubre toda la zona', filas: [['Confirmar', 'Que se leyó la señal'], ['Motivo', 'Explica la otra evidencia']] }, { zoom: 1.3 }); await chk.first().check(); await t.w(2000); }
  await t.normal(); await t.confirmar(f.getByRole('button', { name: /Registrar (una )?evaluación/ })); await t.w(2500);
});
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${id('DEMO-PAR-011')}`); await p.locator('#sat-title').waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c7-senal', async () => {
  const f = p.getByRole('form', { name: 'Evaluar la suficiencia de la evidencia' }).first(); if (!(await f.count())) return;
  await f.scrollIntoViewIfNeeded(); await f.getByLabel('Suficiente', { exact: true }).check(); await t.w(1200);
  const a = f.getByText('El proveedor emitió una señal desfavorable'); 
  await siHay(t, a.locator('xpath=ancestor::*[@role="alert" or contains(@class,"alert")][1]'), { titulo: 'Señal desfavorable', filas: [['Solo suficiente si', 'Hay otra evidencia (visita de campo)'], ['Exige', 'Motivo de 30+ caracteres y confirmar la lectura'], ['Aquí', 'No se guarda nada']] }, { zoom: 1.2 });
  await t.w(5000); await t.normal();
});
await t.normal(); await t.fin(); await cerrar();
