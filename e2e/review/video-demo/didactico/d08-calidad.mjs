// Capítulo 8 (C) · Diana Pinargote (calidad) registra la muestra y el resultado, y libera el cacao de Gloria. Datos FICTICIOS.
import { readFileSync } from 'node:fs';
import { toma, cerrar, WEB, DIR_D } from './comun-d.mjs';
const { org, ent } = JSON.parse(readFileSync(DIR_D + 'entrega-gloria.json', 'utf8'));
const t = await toma('d08-calidad', 'calidad.acopio'); const { p } = t;
await p.goto(`${WEB}/organizaciones/${org}/entregas/${ent}`); const rc = p.getByRole('article', { name: 'Recepción 1' }); await rc.waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c8-calidad', async () => {
  const ref = p.getByLabel('Referencia de muestra (después del pesaje)'); 
  if (await ref.count()) { await t.explicar(ref, { titulo: 'Muestra', filas: [['Referencia', 'La del saco muestreado'], ['Después', 'Método y resultado']] }, { zoom: 1.4 });
    await t.teclear(ref, 'M-GLORIA-1 (ejemplo)', 60); await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Registrar muestra' })); await t.w(2000); }
  const met = p.getByLabel('Método').first(); await met.waitFor({ timeout: 15000 }).catch(() => {});
  await t.explicar(met, { titulo: 'Resultado del análisis', filas: [['Método', 'Prueba de corte y humedad'], ['Humedad', 'Valor y unidad']] }, { zoom: 1.4 });
  await t.teclear(met, 'Prueba de corte y humedad (ejemplo)', 45); await t.teclear(p.getByLabel(/^Humedad/).first(), '52', 150); await t.teclear(p.getByLabel('Unidad de la humedad').first(), '%BH', 120);
});
await t.paso('c8-decision', async () => {
  const d = p.getByLabel('Decisión').first(); await t.explicar(d, { titulo: 'Decisión', filas: [['Opciones', 'Liberar, retener o rechazar'], ['Límites', 'Contra qué se comparó'], ['Resultado', 'Liberado: listo para el lote']] }, { zoom: 1.4 });
  await d.selectOption('RELEASED'); await t.w(900); await t.teclear(p.getByLabel('Referencia de límites declarada').first(), 'Límites internos de la cooperativa (ejemplo)', 45);
  await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Guardar resultado' }).first()); await t.w(2500); await t.explicar(rc, null, { zoom: 1.15 });
});
await t.normal(); await t.fin(); await cerrar();
