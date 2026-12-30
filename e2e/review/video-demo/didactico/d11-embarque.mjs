// Capítulo 11 · Carmen muestra el embarque EMB-2026-00003 ya despachado: lotes, documentos y «Comprobaciones al despachar». Solo lectura.
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
import { siHay, recorrer } from './_util.mjs';
const EMB = 'cc863a05-ea61-4d78-9b8c-5e119630e5d6';
const t = await toma('d11-embarque', 'admin.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/embarques/${EMB}`); await p.getByRole('heading', { level: 1 }).waitFor({ timeout: 30000 }); await t.w(2000);
await t.paso('c11-embarque', async () => { await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'EMB-2026-00003', filas: [['Estado', 'Despachado'], ['Lleva', 'Lotes con su expediente y sus kilos']] }, { zoom: 1.3 }); await t.w(3000); await t.normal(); await recorrer(t, 1); });
await t.paso('c11-docs', async () => { await siHay(t, p.getByRole('heading', { name: /Documentos de exportación/ }).locator('xpath=ancestor::section[1]'), { titulo: 'Documentos de exportación', filas: [['Cada uno', 'Tipo, versión y revisión'], ['Se suben', 'Igual que los de la productora']] }, { zoom: 1.1 }); await t.w(3000); await t.normal(); await recorrer(t, 1); });
await t.paso('c11-comprobaciones', async () => { await siHay(t, p.getByRole('heading', { name: 'Comprobaciones al despachar' }).locator('xpath=ancestor::section[1]'), { titulo: 'Comprobaciones al despachar', filas: [['Paquete DD', 'Aprobado, vigente y exportado'], ['Reserva · calidad · origen', 'Completos'], ['Se guardan', 'Tal como estaban al despachar']] }, { zoom: 1.1 }); });
await t.paso('c11-despacho', async () => { await t.normal(); await siHay(t, p.getByText(/Despachado con todas las comprobaciones cumplidas/), { titulo: 'Despacho', filas: [['Descuenta', 'Los kilos de una sola vez'], ['Imposible', 'Despachar dos veces o saldo negativo'], ['Si falla', 'No se aplica nada']] }, { zoom: 1.35 }); });
await t.normal(); await t.fin(); await cerrar();
