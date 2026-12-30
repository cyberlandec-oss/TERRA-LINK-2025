import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
let t = await toma('t09c-pasaporte-exporta', 'eudr.cooperativa'); let { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/pasaportes`); await w(4000); await t.marca('pasaportes');
for (let i = 0; i < 6; i++) { await t.desliza(550); await w(3500); }
const et = p.getByRole('link', { name: /QR y etiqueta/ }).first();
if (await et.count()) { await t.tocar(et); await w(4500); await t.marca('etiqueta'); await t.desliza(500); await w(4000); await t.desliza(500); await w(3500); }
await t.fin();
t = await toma('t09d-pasaporte-comprador', 'comprador.importador'); ({ p, w } = t);
await p.goto(`${WEB}/compartido`); await w(3500);
await t.ver(p.getByText('PAS-2026-00001').first(), 2500); await t.marca('propuesta');
await t.tocar(p.getByRole('button', { name: 'Ver detalle' }).first()); await w(3000); await t.marca('detalle'); await t.desliza(500); await w(3800); await t.desliza(500); await w(3800);
await t.tocar(p.getByRole('link', { name: /QR y etiqueta del empaque/ }).first()); await w(4500); await t.marca('etiqueta'); await t.desliza(500); await w(4000);
await t.fin(); await cerrar();
