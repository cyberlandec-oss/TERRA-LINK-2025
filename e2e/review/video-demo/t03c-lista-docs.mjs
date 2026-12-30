import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const t = await toma('t03c-lista-docs', 'supervisor.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/documentos`); await p.getByRole('heading', { name: 'Subir documento' }).waitFor({ timeout: 30000 }); await w(1500);
await t.elegir(p.getByLabel('Tipo', { exact: true }), { label: 'Evidencia del recorrido de campo (foto, croquis o acta)' }); await w(2500);
await t.marca('lista'); await t.ver(p.getByText(/Declaración juramentada de la productora DEMO-RV-011/).first(), 6000);
await t.fin(); await cerrar();
