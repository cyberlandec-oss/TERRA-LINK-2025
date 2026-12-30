// Entrega con origen (administración + soportes), recepción con pesaje y calidad con muestra y decisión. Datos ficticios.
import { toma, entrarOrg, cerrar, WEB, DOCS } from './comun.mjs';
import { writeFileSync } from 'node:fs';
const S = '/tmp/claude-0/s/851102627085/scratchpad/video/';
// A) Administración registra la entrega con su parcela de origen y adjunta guía de remisión y liquidación
import { readFileSync } from 'node:fs';
const { codigo, entId } = JSON.parse(readFileSync(S + 'entrega.json', 'utf8'));
let t = await toma('t06a2-vincular', 'admin.cooperativa'); let { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/entregas/${entId}`); await w(3000);
const sel = p.locator('#sp-doc'); await t.ver(sel, 2000); await t.marca('vincular');
for (const [re, kind] of [[/^Guía de remisión de la entrega de DEMO-RV-011/, /[Gg]uía/], [/^Liquidación de compra de la entrega de DEMO-RV-011/, /[Ll]iquidaci/]]) {
  await t.elegir(sel, await sel.locator('option').filter({ hasText: re }).first().getAttribute('value'));
  const k = p.locator('#sp-kind'); await t.elegir(k, await k.locator('option').filter({ hasText: kind }).first().getAttribute('value'));
  await t.tocar(p.getByRole('button', { name: 'Vincular soporte' })); await w(3000);
}
await t.ver(p.getByRole('list', { name: 'Soportes de la entrega' }), 5000); await t.marca('vinculados');
await t.fin();
// B) Recepción pesa y confirma
t = await toma('t06b-recepcion', 'recepcion.acopio'); ({ p, w } = t);
await entrarOrg(t, /Río Verde/); await p.goto(`${WEB}/organizaciones/${org}/entregas/${entId}`); await w(3000); await t.marca('recepcion');
const centro = p.getByLabel('Centro de recepción'); await t.ver(centro, 1500);
await t.elegir(centro, { index: 1 }); await t.escribir(p.getByLabel('Peso recibido (kg)'), '342'); await t.escribir(p.getByLabel('Método de pesaje'), 'Báscula calibrada del centro (ejemplo)');
await w(1000); await t.marca('pesaje');
await t.tocar(p.getByRole('button', { name: 'Revisar recepción' })); await w(2000); await t.ver(p.getByText('Revisa antes de confirmar'), 3500); await t.marca('confirmar');
await t.tocar(p.getByRole('button', { name: 'Confirmar recepción' })); const rec = p.getByRole('article', { name: 'Recepción 1' }); await rec.waitFor({ timeout: 20000 });
await t.ver(rec, 5000); await t.marca('recibido');
await t.fin();
// C) Calidad toma la muestra y decide
t = await toma('t06c-calidad', 'calidad.acopio'); ({ p, w } = t);
await entrarOrg(t, /Río Verde/); await p.goto(`${WEB}/organizaciones/${org}/entregas/${entId}`); await w(3000);
const rc = p.getByRole('article', { name: 'Recepción 1' }); await t.ver(rc, 2000); await t.marca('calidad');
await t.escribir(p.getByLabel('Referencia de muestra (después del pesaje)'), `M-${codigo}-1`); await t.tocar(p.getByRole('button', { name: 'Registrar muestra' }));
await p.getByLabel('Método').first().waitFor({ timeout: 15000 }); await w(1500); await t.marca('muestra');
await t.escribir(p.getByLabel('Método').first(), 'Prueba de corte y humedad (ejemplo)'); await t.escribir(p.getByLabel(/^Humedad/).first(), '7.2'); await t.escribir(p.getByLabel('Unidad de la humedad').first(), '%BH');
await t.elegir(p.getByLabel('Decisión').first(), 'RELEASED'); await t.escribir(p.getByLabel('Referencia de límites declarada').first(), 'Límites internos de la cooperativa (ejemplo, sin verificar)');
await w(1000); await t.marca('resultado');
await t.tocar(p.getByRole('button', { name: 'Guardar resultado' }).first()); await w(3500);
await t.ver(rc, 5000); await t.marca('liberado');
await t.fin(); await cerrar();
