// Capítulo 9 (B) · Carmen cierra el secado en curso (balance de masa y humedad final con su método) y concilia el inventario.
// Datos FICTICIOS: 254,6 kg fermentado → 113,9 kg seco + 140,7 kg de pérdida; humedad final 7 %.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { toma, cerrar, WEB, DIR_D, ENSAYO } from './comun-d.mjs';
const { org } = JSON.parse(readFileSync(DIR_D + 'entrega-gloria.json', 'utf8'));
const RUN = execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select id from process_runs where organization_id='${org}' and process_type='DRYING' and status='RUNNING' order by created_at desc limit 1"`).toString().trim();
const t = await toma('d09b-secado', 'admin.cooperativa'); const { p } = t;
await p.goto(`${WEB}/organizaciones/${org}/procesos/${RUN}`); await p.locator('#cl-out').waitFor({ timeout: 30000 }); await t.w(1500);
let seco = null;
await t.paso('c9-secado', async () => {
  await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Secado en curso', filas: [['Entró', '254,6 kg de cacao fermentado'], ['Producto de salida', 'Cacao seco']] }, { zoom: 1.3 }); await t.w(1500); await t.normal();
  await t.explicar(p.locator('#cl-out'), { titulo: 'Cierre del secado', filas: [['Salida', '113,9 kg de cacao seco'], ['Pérdida', '140,7 kg (agua)'], ['Humedad final', '7 %, con su método de medición']] }, { zoom: 1.35 });
  await t.teclear(p.locator('#cl-out'), '113.9', 120); await t.teclear(p.locator('#cl-loss'), '140.7', 120);
  await t.teclear(p.locator('#cl-moist'), '7.0', 150); await t.teclear(p.locator('#cl-mm'), 'Medidor de humedad para grano (ejemplo)', 40); await t.normal();
  if (await t.confirmar(p.getByRole('button', { name: 'Cerrar proceso' }))) { await p.getByText('Cerrado', { exact: true }).waitFor({ timeout: 20000 }); await t.w(1500); }
  const l = p.getByRole('list', { name: 'Salidas del proceso' }); if (await l.count()) { await t.explicar(l, null, { zoom: 1.35 }); seco = (await l.innerText()).match(/LOT-[\d-]+/)?.[0] ?? null; }
});
if (!ENSAYO && seco) writeFileSync(DIR_D + 'lote-gloria.json', JSON.stringify({ seco }));
await p.goto(`${WEB}/organizaciones/${org}/inventario`); await t.w(2000);
await t.paso('c9-inventario', async () => {
  const tb = p.getByRole('table', { name: 'Existencias por lote y centro' }); await tb.waitFor({ timeout: 30000 });
  const fila = seco ? tb.locator('tbody tr').filter({ hasText: seco }).first() : tb;
  await t.explicar((await fila.count()) ? fila : tb, { titulo: 'Inventario', filas: [['Muestra', 'Existencias por lote y centro'], ['Conciliación', 'Movimientos y saldos coinciden'], ['Si no cuadra', 'Ajuste con motivo, auditado']] }, { zoom: 1.25 });
  await t.w(2500); await t.normal(); await p.getByRole('button', { name: 'Comprobar conciliación' }).click(); await t.w(2500);
  const ok = p.getByText(/Conciliado:/).first(); if (await ok.count()) await t.explicar(ok, null, { zoom: 1.45 });
});
await t.normal(); await t.fin(); await cerrar();
