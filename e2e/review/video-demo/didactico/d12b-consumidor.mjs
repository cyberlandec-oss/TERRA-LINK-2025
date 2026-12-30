// Capítulo 12 (B) · El consumidor abre el pasaporte desde el QR en su teléfono, sin sesión, y cambia de idioma.
import { toma, cerrar } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const URL_P = 'http://localhost:3000/p/dp9bgXVK6bw42koB';
const t = await toma('d12b-consumidor', null, { movil: true }); const { p } = t;
await p.goto(URL_P); await t.w(2500);
await t.paso('c12-consumidor', async () => {
  await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Sin cuenta', filas: [['Escanea', 'El QR del chocolate'], ['Ve', 'País, región, tipo de cacao y camino']] }, { zoom: 1.15 });
  await t.w(2500); await t.normal(); for (let i = 0; i < 6; i++) { await p.evaluate(() => window.scrollBy({ top: 420, behavior: 'smooth' })); await t.w(2600); }
});
await t.paso('c12-idiomas', async () => {
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await t.w(1500);
  for (const l of ['English', 'Deutsch']) { const b = p.getByRole('button', { name: l }).or(p.getByRole('link', { name: l })).first(); if (await b.count()) { await b.click(); await t.w(3000); } }
  const n = p.getByText(/not a certificate|kein Zertifikat|no es un certificado/i).first(); if (await n.count()) { await n.scrollIntoViewIfNeeded(); await siHay(t, n, null, { zoom: 1.2 }); await t.w(3000); }
});
await t.normal(); await t.fin(); await cerrar();
