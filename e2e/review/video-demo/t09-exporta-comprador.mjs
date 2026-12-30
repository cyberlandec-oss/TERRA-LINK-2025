// Exportación (embarque EMB-2026-00003), portal del comprador europeo, pasaporte con QR y etiqueta. Solo lectura sobre datos DEMO existentes.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const EMB = 'cc863a05-ea61-4d78-9b8c-5e119630e5d6', PAS = '2ce94f82-c0f9-4eff-85c2-2d89fd17f6c6';
let t = await toma('t09a-embarque', 'admin.cooperativa'); let { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/embarques/${EMB}`); await w(4000); await t.marca('embarque');
for (let i = 0; i < 8; i++) { await t.desliza(600); await w(3800); if (i === 2) await t.marca('documentos-embarque'); if (i === 5) await t.marca('comprobaciones'); }
await p.goto(`${WEB}/organizaciones/${org}/pasaportes`); await w(4000); await t.marca('pasaportes');
for (let i = 0; i < 4; i++) { await t.desliza(550); await w(3800); }
await p.goto(`${WEB}/etiqueta/pasaporte/${PAS}`); await w(4500); await t.marca('etiqueta'); await t.desliza(500); await w(4000);
await t.fin();
t = await toma('t09b-comprador', 'comprador.importador'); ({ p, w } = t);
await p.goto(`${WEB}/compartido`); await w(4500); await t.marca('portal');
for (let i = 0; i < 10; i++) { await t.desliza(600); await w(3800); if (i === 4) await t.marca('pasaporte-comprador'); }
await t.fin(); await cerrar();
