// Capítulo 9 · Carmen forma el lote con la entrega de Gloria, registra fermentación y secado (balance de masa) y concilia el inventario.
// Datos ADITIVOS y FICTICIOS: 296 kg en baba → 254,6 kg fermentado (41,4 de pérdida) → 113,9 kg seco (140,7 de pérdida, humedad 7 %).
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { toma, cerrar, WEB, DIR_D, ENSAYO } from './comun-d.mjs';
const { org, ent } = JSON.parse(readFileSync(DIR_D + 'entrega-gloria.json', 'utf8'));
const codigo = execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select delivery_code from deliveries where id='${ent}'"`).toString().trim();
const t = await toma('d09-lote', 'admin.cooperativa'); const { p } = t;
await p.goto(`${WEB}/organizaciones/${org}/lotes`); await t.w(2000);
let lote = 'LOT-?';
await t.paso('c9-lote', async () => {
  const asg = p.getByLabel(`Asignar de ${codigo}`); await asg.waitFor({ timeout: 30000 });
  await t.explicar(asg, { titulo: 'Formar un lote', filas: [['Junta', 'Cacao de una o varias entregas'], ['Asignar', 'Cuántos kg de cada entrega'], ['Gloria', '296 kg recibidos']] }, { zoom: 1.35 });
  await t.teclear(asg, '296', 150); await t.normal();
  if (await t.confirmar(p.getByRole('button', { name: 'Formar lote' }))) { const hl = p.getByRole('heading', { name: /Lote LOT-/ }).first(); await hl.waitFor({ timeout: 20000 }); lote = (await hl.innerText()).replace('Lote ', '').trim(); }
});
await t.paso('c9-lote-creado', async () => {
  await t.arriba(); await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'El lote', filas: [['Muestra', 'De qué entregas y parcelas salió'], ['Es', 'El centro de la trazabilidad']] }, { zoom: 1.3 });
  await t.w(3000); await t.normal(); await t.desliza(500, 25); await t.w(2500);
});
async function proceso(tipo, etiqueta, de, entrada, salida, perdida, ids) {
  await p.goto(`${WEB}/organizaciones/${org}/procesos`); await p.getByLabel('Producto de salida').waitFor({ timeout: 30000 }); await t.w(1200);
  await t.paso(ids[0], async () => {
    const pt = p.getByLabel(/Tipo de proceso/);
    await t.explicar(pt, { titulo: 'Tipo de proceso (obligatorio)', filas: [['No viene elegido', 'Hay que escogerlo a propósito'], ['Ahora', tipo === 'FERMENTATION' ? 'Fermentación' : 'Secado']] }, { zoom: 1.4 });
    await pt.selectOption(tipo); await t.w(900); await p.getByLabel('Producto de salida').selectOption({ label: etiqueta }); await t.w(900); await t.normal();
    if (await t.confirmar(p.getByRole('button', { name: 'Preparar proceso' }))) { await p.getByRole('heading', { name: /PRC-/ }).first().waitFor({ timeout: 20000 }); await t.w(1500); }
  });
  await t.paso(ids[1], async () => {
    const r = p.getByLabel(`Reservar de ${de}`); if (await r.count()) { await t.explicar(r, { titulo: 'Entrada reservada', filas: [['Cuánto entra', `${entrada} kg`], ['Reservado', 'Nadie puede usarlo dos veces']] }, { zoom: 1.4 }); await t.teclear(r, entrada, 120); await t.normal();
      if (await t.confirmar(p.getByRole('button', { name: 'Iniciar proceso' }))) await p.getByText('En curso (entradas reservadas)').waitFor({ timeout: 20000 }); }
    await t.w(1500);
  });
  await t.paso(ids[2], async () => {
    const s = p.getByLabel('Salida (kg)'); if (await s.count()) {
      await t.explicar(s, { titulo: 'Balance de masa', filas: [['Salida + pérdida', '= lo que entró'], ['Si no cuadra', 'No se puede cerrar']] }, { zoom: 1.4 });
      await t.teclear(s, salida, 120); await t.teclear(p.getByLabel('Pérdida (kg)'), perdida, 120);
      const hum = p.getByLabel(/^Humedad/); if (tipo === 'DRYING' && await hum.count()) { await t.teclear(hum.first(), '7.0', 120); const u = p.getByLabel('Unidad de la humedad'); if (await u.count()) await t.teclear(u.first(), '%BH', 120); }
      await t.normal(); if (await t.confirmar(p.getByRole('button', { name: 'Cerrar proceso' }))) { await p.getByText('Cerrado', { exact: true }).waitFor({ timeout: 20000 }); await t.w(1500); }
      const l = p.getByRole('list', { name: 'Salidas del proceso' }); if (await l.count()) await t.explicar(l, null, { zoom: 1.35 });
    }
  });
  const l = p.getByRole('list', { name: 'Salidas del proceso' }).getByRole('link').first();
  if (await l.count()) { await l.click(); const hs = p.getByRole('heading', { name: /Lote LOT-/ }).first(); await hs.waitFor({ timeout: 20000 }); return (await hs.innerText()).replace('Lote ', '').trim(); }
  return de;
}
const ferm = await proceso('FERMENTATION', 'Cacao fermentado (CACAO_FERMENTADO)', lote, '296', '254.6', '41.4', ['c9-proceso', 'c9-reservar', 'c9-cerrar']);
// Secado: un solo paso del guion (los campos ya se explicaron).
await p.goto(`${WEB}/organizaciones/${org}/procesos`); await p.getByLabel('Producto de salida').waitFor({ timeout: 30000 });
let seco = ferm;
await t.paso('c9-secado', async () => {
  await p.getByLabel(/Tipo de proceso/).selectOption('DRYING'); await t.w(900); await p.getByLabel('Producto de salida').selectOption({ label: 'Cacao seco (CACAO_SECO)' }); await t.w(900);
  if (await t.confirmar(p.getByRole('button', { name: 'Preparar proceso' }))) {
    await p.getByRole('heading', { name: /PRC-/ }).first().waitFor({ timeout: 20000 }); await t.teclear(p.getByLabel(`Reservar de ${ferm}`), '254.6', 90);
    await p.getByRole('button', { name: 'Iniciar proceso' }).click(); await p.getByText('En curso (entradas reservadas)').waitFor({ timeout: 20000 }); await t.w(1200);
    await t.teclear(p.getByLabel('Salida (kg)'), '113.9', 90); await t.teclear(p.getByLabel('Pérdida (kg)'), '140.7', 90);
    const hum = p.getByLabel(/^Humedad/); if (await hum.count()) { await t.teclear(hum.first(), '7.0', 120); const u = p.getByLabel('Unidad de la humedad'); if (await u.count()) await t.teclear(u.first(), '%BH', 120); }
    await t.explicar(p.getByLabel('Salida (kg)'), { titulo: 'Secado', filas: [['Entra', '254,6 kg fermentado'], ['Sale', '113,9 kg de cacao seco'], ['Pérdida', '140,7 kg de agua'], ['Humedad final', '7 %']] }, { zoom: 1.3 });
    await t.w(2000); await t.normal(); await p.getByRole('button', { name: 'Cerrar proceso' }).click(); await p.getByText('Cerrado', { exact: true }).waitFor({ timeout: 20000 }); await t.w(1500);
    const l = p.getByRole('list', { name: 'Salidas del proceso' }); await t.explicar(l, null, { zoom: 1.35 });
    const a = l.getByRole('link').first(); seco = (await a.innerText()).match(/LOT-[\d-]+/)?.[0] ?? seco;
  }
});
if (!ENSAYO) writeFileSync(DIR_D + 'lote-gloria.json', JSON.stringify({ seco }));
await p.goto(`${WEB}/organizaciones/${org}/inventario`); await t.w(2000);
await t.paso('c9-inventario', async () => {
  const tb = p.getByRole('table', { name: 'Existencias por lote y centro' }); await tb.waitFor({ timeout: 30000 });
  const fila = tb.locator('tbody tr').filter({ hasText: seco }).first(); await t.explicar((await fila.count()) ? fila : tb, { titulo: 'Inventario', filas: [['Muestra', 'Existencias por lote y centro'], ['Conciliación', 'Movimientos y saldos coinciden'], ['Si no cuadra', 'Ajuste con motivo, auditado']] }, { zoom: 1.25 });
  await t.w(2500); await t.normal(); const c = p.getByRole('button', { name: 'Comprobar conciliación' }); await c.click(); await t.w(2500);
  const ok = p.getByText(/Conciliado:/).first(); if (await ok.count()) await t.explicar(ok, null, { zoom: 1.45 });
});
await t.normal(); await t.fin(); await cerrar(); 
