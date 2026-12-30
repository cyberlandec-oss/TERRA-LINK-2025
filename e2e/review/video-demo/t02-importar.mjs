import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const t = await toma('t02-importar', 'tecnico1.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/importar-parcelas`); await w(4000); await t.marca('importar');
for (let i = 0; i < 4; i++) { await t.desliza(450); await w(3500); }
await t.marca('crs'); await t.desliza(450); await w(3500); await t.arriba(); await w(1500);
await p.goto(`${WEB}/organizaciones/${org}/parcelas`); await w(3500); await t.marca('parcelas'); await t.desliza(500); await w(3500);
await t.fin(); await cerrar();
