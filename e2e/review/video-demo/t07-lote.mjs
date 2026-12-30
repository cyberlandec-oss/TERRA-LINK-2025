// Lote desde la entrega, fermentación y secado con balance de masa, grafo de trazabilidad e inventario conciliado. Datos ficticios.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const S = '/tmp/claude-0/s/851102627085/scratchpad/video/';
const { codigo } = JSON.parse(readFileSync(S + 'entrega.json', 'utf8'));
const t = await toma('t07-lote', 'admin.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/lotes`); await w(3000); await t.marca('lotes');
const asg = p.getByLabel(`Asignar de ${codigo}`); await t.ver(asg, 1500); await t.escribir(asg, '342'); await w(800); await t.marca('formar');
await t.tocar(p.getByRole('button', { name: 'Formar lote' }));
const hl = p.getByRole('heading', { name: /Lote LOT-/ }).first(); await hl.waitFor({ timeout: 20000 }); const lote = (await hl.innerText()).replace('Lote ', '').trim();
await t.arriba(); await w(3500); await t.marca('lote-creado'); await t.desliza(500); await w(3000);
const procesar = async (tipo, entrada, de, salida, perdida, etiqueta) => {
  await p.goto(`${WEB}/organizaciones/${org}/procesos`); await w(3000);
  const ps = p.getByLabel('Producto de salida'); await t.ver(ps, 1000);
  if (tipo) { const pt = p.getByLabel(/Tipo de proceso/); if (await pt.count()) await t.elegir(pt, tipo); }
  await t.elegir(ps, { label: etiqueta }); await t.marca(`preparar-${tipo}`);
  await t.tocar(p.getByRole('button', { name: 'Preparar proceso' })); await p.getByRole('heading', { name: /PRC-/ }).first().waitFor({ timeout: 20000 }); await w(2000);
  await t.escribir(p.getByLabel(`Reservar de ${de}`), entrada); await t.tocar(p.getByRole('button', { name: 'Iniciar proceso' })); await p.getByText('En curso (entradas reservadas)').waitFor({ timeout: 20000 }); await w(2000);
  await t.marca(`cerrar-${tipo}`);
  await t.escribir(p.getByLabel('Salida (kg)'), salida); await t.escribir(p.getByLabel('Pérdida (kg)'), perdida);
  const hum = p.getByLabel(/^Humedad/); if (tipo === 'DRYING' && await hum.count()) { await t.escribir(hum.first(), '7.0'); const u = p.getByLabel('Unidad de la humedad'); if (await u.count()) await t.escribir(u.first(), '%BH'); }
  await t.tocar(p.getByRole('button', { name: 'Cerrar proceso' })); await p.getByText('Cerrado', { exact: true }).waitFor({ timeout: 20000 }); await w(1500);
  await t.ver(p.getByRole('list', { name: 'Salidas del proceso' }), 4500); await t.marca(`cerrado-${tipo}`);
  await t.tocar(p.getByRole('list', { name: 'Salidas del proceso' }).getByRole('link').first());
  const hs = p.getByRole('heading', { name: /Lote LOT-/ }).first(); await hs.waitFor({ timeout: 20000 }); return (await hs.innerText()).replace('Lote ', '').trim();
};
const ferm = await procesar('FERMENTATION', '342', lote, '294.1', '47.9', 'Cacao fermentado (CACAO_FERMENTADO)');
const seco = await procesar('DRYING', '294.1', ferm, '131.7', '162.4', 'Cacao seco (CACAO_SECO)');
await t.arriba(); await w(3000); await t.marca('lote-seco'); await t.desliza(700); await w(3500); await t.desliza(700); await w(3500); await t.marca('grafo'); await t.desliza(700); await w(3500);
writeFileSync(S + 'lotes.json', JSON.stringify({ lote, ferm, seco, url: p.url() }));
await p.goto(`${WEB}/organizaciones/${org}/inventario`); await w(3000); await t.marca('inventario');
await t.ver(p.getByRole('table', { name: 'Existencias por lote y centro' }).locator('tbody tr').filter({ hasText: seco }).first(), 3000);
await t.tocar(p.getByRole('button', { name: 'Comprobar conciliación' })); await t.ver(p.getByText(/Conciliado:/).first(), 5000); await t.marca('conciliado');
await t.fin(); await cerrar();
