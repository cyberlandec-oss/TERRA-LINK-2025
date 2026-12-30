import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const LOTA = process.env.LOTA;
const t = await toma('t12-auditor', 'auditor.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/); await w(2500); await t.marca('inicio'); await t.desliza(500); await w(3500);
await p.goto(`${WEB}/organizaciones/${org}/auditoria`); await w(4000); await t.marca('auditoria');
for (let i = 0; i < 3; i++) { await t.desliza(550); await w(3500); }
await p.goto(`${WEB}/organizaciones/${org}/lotes/${LOTA}`); await w(4000); await t.marca('lote-a');
for (let i = 0; i < 5; i++) { await t.desliza(600); await w(3500); if (i === 2) await t.marca('grafo-a'); }
await t.fin(); await cerrar();
