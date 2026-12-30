// Capítulo 12 (A) · Lukas Weber (comprador) en su portal: paquete de diligencia compartido, propuesta de pasaporte y etiqueta. Solo lectura.
import { toma, cerrar, WEB } from './comun-d.mjs';
import { siHay, recorrer } from './_util.mjs';
const t = await toma('d12-comprador', 'comprador.importador'); const { p } = t;
await p.goto(`${WEB}/compartido`); await p.getByRole('heading', { level: 1 }).waitFor({ timeout: 30000 }); await t.w(2000);
await t.paso('c12-portal', async () => { await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Portal del comprador', filas: [['Ve', 'Solo lo que la cooperativa compartió'], ['Mientras', 'La concesión siga vigente']] }, { zoom: 1.3 }); await t.w(3000); await t.normal(); });
await t.paso('c12-paquete', async () => { await recorrer(t, 1); await siHay(t, p.getByText(/DD-2026-00003|Paquete de diligencia/).first(), { titulo: 'Paquete de diligencia', filas: [['Lo revisa y descarga', 'Para su declaración en TRACES'], ['La declaración', 'La presenta el comprador']] }, { zoom: 1.35 }); await t.w(2500); await t.normal(); });
await t.paso('c12-pasaporte', async () => {
  await siHay(t, p.getByText('PAS-2026-00001').first(), { titulo: 'Pasaporte de origen', filas: [['Dos autorizaciones', 'Exportadora propone, comprador aprueba'], ['Nunca muestra', 'Nombres, coordenadas exactas ni códigos internos']] }, { zoom: 1.35 });
  await t.w(2000); await t.normal(); const d = p.getByRole('button', { name: 'Ver detalle' }).first(); if (await d.count()) { await d.click(); await t.w(2500); await recorrer(t, 2); }
});
await t.paso('c12-etiqueta', async () => {
  const l = p.getByRole('link', { name: /QR y etiqueta del empaque/ }).first(); if (await l.count()) { await l.click(); await t.w(3500); }
  await siHay(t, p.locator('img, svg').filter({ hasNot: p.locator('xpath=ancestor::header') }).first(), { titulo: 'Código QR y etiquetas', filas: [['Para imprimir', 'En el empaque'], ['Antes de imprimir', 'Apuntar al dominio público definitivo']] }, { zoom: 1.3 });
  await t.w(3000); await t.normal(); await recorrer(t, 1);
});
await t.normal(); await t.fin(); await cerrar();
