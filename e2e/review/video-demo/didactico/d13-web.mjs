// Capítulo 13 (A) · Descarga del conector MCP desde la web oficial (sitio de marketing local en :3001). Sin sesión.
import { toma, cerrar } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const SITIO = process.env.SITIO || 'http://localhost:3001';
const t = await toma('d13-web', null); const { p } = t;
await p.goto(SITIO + '/'); await t.w(3000);
await t.paso('c13-web', async () => {
  const a = p.getByRole('link', { name: /Conecte Claude o ChatGPT/ }).first();
  await siHay(t, a, { titulo: 'Página web oficial', filas: [['Anuncio', 'Conecte Claude o ChatGPT a su trazabilidad'], ['Lleva a', 'La sección «Nuevo en Terra Link»']] }, { zoom: 1.5 });
  await t.w(2000); await t.normal(); if (await a.count()) await a.click(); await t.w(3000);
});
await t.paso('c13-descarga', async () => {
  const box = p.locator('#descargar-conector'); await box.scrollIntoViewIfNeeded();
  await t.explicar(box, { titulo: 'Conector para Claude Desktop', filas: [['Versión', '0.2.0 · 14 consultas de solo lectura'], ['Huella SHA-256', 'Comprueba que es el original'], ['Archivo', 'terra-link.mcpb']] }, { zoom: 1.25 });
  await t.w(4000); await t.normal();
  const b = box.getByRole('link', { name: /Descargar conector/ }).or(box.getByRole('button', { name: /Descargar conector/ })).first();
  await t.explicar(b, null, { zoom: 1.5 }); await t.w(1200); await t.normal();
  const dl = p.waitForEvent('download', { timeout: 15000 }).catch(() => null); await b.click(); const d = await dl;
  if (d) await p.evaluate((n) => { const x = document.createElement('div'); x.id = 'tl-descarga'; x.textContent = '⬇  ' + n + ' · descargado'; x.style.cssText = 'position:fixed;right:28px;bottom:28px;background:#1f3d2b;color:#fff;padding:16px 22px;border-radius:12px;font:600 20px system-ui;z-index:99999;box-shadow:0 6px 24px #0005'; document.body.appendChild(x); }, d.suggestedFilename());
  await t.w(4000);
});
await t.normal(); await t.fin(); await cerrar();
