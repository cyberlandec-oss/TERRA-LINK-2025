// Capítulo 8 (A2) · Carmen vincula la guía de remisión y la liquidación de compra ya subidas a la entrega de Gloria.
import { readFileSync } from 'node:fs';
import { toma, cerrar, WEB, DIR_D } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const { org, ent } = JSON.parse(readFileSync(DIR_D + 'entrega-gloria.json', 'utf8'));
const t = await toma('d08b-vincular', 'admin.cooperativa'); const { p } = t;
await p.goto(`${WEB}/organizaciones/${org}/entregas/${ent}`); const sel = p.locator('#sp-doc'); await sel.waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c8-vincular', async () => {
  await t.explicar(sel, { titulo: 'Vincular soporte', filas: [['Documento', 'La guía o la liquidación ya subidas'], ['Tipo de soporte', 'Guía de remisión o liquidación de compra'], ['Vincular', 'No aprueba: la revisión es aparte']] }, { zoom: 1.35 });
  const k = p.locator('#sp-kind');
  for (const [re, kind] of [[/^Guía de remisión de la entrega de Gloria/, /[Gg]uía/], [/^Liquidación de compra de la entrega de Gloria/, /[Ll]iquidaci/]]) {
    const o = sel.locator('option').filter({ hasText: re }).first(); if (!(await o.count())) { console.log('sin opción', re); continue; }
    await sel.selectOption(await o.getAttribute('value')); await t.w(900); await k.selectOption(await k.locator('option').filter({ hasText: kind }).first().getAttribute('value')); await t.w(900);
    await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Vincular soporte' })); await t.w(2500);
  }
  await siHay(t, p.getByRole('list', { name: 'Soportes de la entrega' }), null, { zoom: 1.3 });
});
await t.normal(); await t.fin(); await cerrar();
