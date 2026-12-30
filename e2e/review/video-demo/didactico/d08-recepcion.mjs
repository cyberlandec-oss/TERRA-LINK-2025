// Capítulo 8 (B) · Kevin Macías (recepción) pesa la entrega de Gloria: 296 kg, humedad y referencia de muestra. Datos FICTICIOS.
import { readFileSync } from 'node:fs';
import { toma, cerrar, WEB, DIR_D, ENSAYO } from './comun-d.mjs';
const { org, ent } = JSON.parse(readFileSync(DIR_D + 'entrega-gloria.json', 'utf8'));
const t = await toma('d08-recepcion', 'recepcion.acopio'); const { p } = t;
await p.goto(`${WEB}/organizaciones/${org}/entregas/${ent}`); await p.getByRole('heading', { name: 'Recepciones físicas' }).waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c8-recepcion', async () => {
  await t.explicar(p.getByRole('heading', { level: 1 }), null, { zoom: 1.3 }); await t.w(2500); await t.normal();
  const c = p.locator('#nr-center'); await c.scrollIntoViewIfNeeded();
  await t.explicar(c, { titulo: 'Recepción física', filas: [['Centro', 'Dónde se recibe'], ['Momento', 'Se llena con la hora actual']] }, { zoom: 1.4 });
  if (await c.locator('option').count() > 1) await c.selectOption({ index: 1 }); await t.w(1000);
});
await t.paso('c8-peso', async () => {
  await t.explicar(p.locator('#nr-qty'), { titulo: 'Peso recibido (kg)', filas: [['Qué va', 'Lo que marca la báscula'], ['Puede diferir', 'De lo declarado'], ['Método', 'Báscula calibrada del centro']] }, { zoom: 1.4 });
  await t.teclear(p.locator('#nr-qty'), '296', 150); await t.teclear(p.locator('#nr-method'), 'Báscula calibrada del centro (ejemplo)', 45);
});
await t.paso('c8-humedad', async () => {
  const d = p.locator('#nr-day'); await t.explicar(d, { titulo: 'Fecha y observaciones', filas: [['Fecha de pesaje', 'El día en que se pesó'], ['Observaciones', 'Novedades: sacos, humedad visible'], ['Muestras', 'No las ve: son del rol de calidad']] }, { zoom: 1.4 });
  if (!(await d.inputValue())) await d.fill(new Date().toISOString().slice(0, 10)); await t.w(800);
  await t.teclear(p.locator('#nr-notes'), 'Seis sacos de yute, cacao en baba fresco (ejemplo)', 45);
});
await t.paso('c8-confirmar', async () => {
  await t.normal(); const r = p.getByRole('button', { name: 'Revisar recepción' }); await t.explicar(r, null, { zoom: 1.4 }); await t.w(900); await t.normal(); await r.click(); await t.w(1500);
  const rev = p.getByText('Revisa antes de confirmar').first(); if (await rev.count()) await t.explicar(rev.locator('xpath=ancestor::*[self::section or self::form or self::div][1]'), { titulo: 'Revisa antes de confirmar', filas: [['Si algo está mal', 'Volver a editar'], ['Confirmada', 'No se borra; se corrige con motivo']] }, { zoom: 1.15 });
  await t.w(2500); await t.normal();
  if (await t.confirmar(p.getByRole('button', { name: 'Confirmar recepción' }))) await p.getByRole('article', { name: 'Recepción 1' }).waitFor({ timeout: 20000 });
  const a = p.getByRole('article', { name: 'Recepción 1' }); if (await a.count()) await t.explicar(a, null, { zoom: 1.15 });
});
await t.normal(); await t.fin(); await cerrar(); void ENSAYO;
