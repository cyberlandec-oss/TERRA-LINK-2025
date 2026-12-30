// Productor en su teléfono: Mi finca, captura sin señal (GPS, vértices, coordenadas escritas y croquis). Las capturas quedan solo en el
// teléfono emulado y se descartan al cerrar (nunca se sincronizan): no cambia datos del servidor.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const t = await toma('t01-productor', 'productor.cooperativa', { movil: true }); const { p, w, ctx } = t;
await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation({ latitude: -0.88151, longitude: -80.16117, accuracy: 6 });
await t.marca('login'); await w(1500);
const org = await entrarOrg(t, /Río Verde/); await w(2500); await t.marca('espacio'); await p.evaluate(() => window.scrollBy({ top: 500, behavior: 'smooth' })); await w(2500);
await p.goto(`${WEB}/organizaciones/${org}/mi-finca`); await w(3500); await t.marca('mi-finca');
for (let i = 0; i < 5; i++) { await p.evaluate(() => window.scrollBy({ top: 450, behavior: 'smooth' })); await w(2300); }
await p.goto(`${WEB}/organizaciones/${org}/captura`); await w(4000); await t.marca('captura');
await ctx.setOffline(true); await w(1500); await t.marca('sin-senal');
const sel = p.locator('#cap-plotsel'); if (await sel.count()) { await t.elegir(sel, { index: 1 }); await w(1500); }
await p.evaluate(() => window.scrollBy({ top: 300, behavior: 'smooth' })); await w(2500); await t.marca('metodos');
const gps = p.getByRole('button', { name: 'Ubicación del navegador' }); if (await gps.count()) await t.tocar(gps);
await t.marca('gps'); await t.tocar(p.getByRole('button', { name: 'Capturar ubicación' })); await w(3000);
const g = p.getByRole('button', { name: 'Guardar como nueva versión' }); if (await g.count()) { await t.tocar(g); await w(3000); }
await t.ver(p.getByText(/Sin señal: la ubicación quedó guardada en este teléfono/).first(), 3500); await t.marca('gps-guardado');
await t.tocar(p.getByRole('button', { name: 'Polígono por vértices' })); await w(1500); await t.marca('vertices');
const pts = [[-0.88140, -80.16240], [-0.88135, -80.16000], [-0.88220, -80.15995], [-0.88225, -80.16245]];
for (const [la, lo] of pts) { await ctx.setGeolocation({ latitude: la, longitude: lo, accuracy: 5 }); await w(1200);
  await t.tocar(p.locator('button', { hasText: /^A.adir v.rtice$/ }).first()); await w(1800);
  const gv = p.getByRole('button', { name: 'Guardar vértice en este teléfono' }); if (await gv.count()) { await t.tocar(gv); await w(1800); } }
await t.ver(p.getByText(/vértices? guardados? en este teléfono/).first(), 3500); await t.marca('vertices-fin');
await t.tocar(p.getByRole('button', { name: 'Escribir o dibujar' })); await w(1500); await t.marca('escribir');
const lon = p.locator('[id*="-lon-"]'), lat = p.locator('[id*="-lat-"]');
for (let i = 0; i < Math.min(3, await lon.count()); i++) { await t.escribir(lon.nth(i), [-80.1612, -80.1605, -80.1608][i]); await t.escribir(lat.nth(i), [-0.8812, -0.8814, -0.8819][i]); }
await w(2000);
const cro = p.getByRole('button', { name: /Dibujar en el (croquis|mapa)/ }).first(); if (await cro.count()) { await t.tocar(cro); await w(3500); await t.marca('croquis'); await p.evaluate(() => window.scrollBy({ top: 300, behavior: 'smooth' })); await w(3000); }
await t.fin(); await cerrar();
