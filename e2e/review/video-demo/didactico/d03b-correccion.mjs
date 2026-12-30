// Capítulo 3 (corrección): el RUC y la declaración de Gloria Bailón quedaron con el vencimiento de la cédula (2032-03-15).
// Luis sube una versión nueva de cada uno, sin vencimiento. La versión 1 se conserva. Datos FICTICIOS.
import { toma, entrarOrg, cerrar, WEB, ENSAYO } from './comun-d.mjs';
const DOCS = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/docs/';
const t = await toma('d03b-correccion', 'supervisor.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/productores?q=DEMO-RV-012`); await t.w(1500);
await p.getByRole('link', { name: /DEMO-RV-012/ }).first().click(); await p.getByRole('heading', { name: 'Documentos y soportes' }).waitFor({ timeout: 30000 }); await t.w(1200);
const tabla = p.locator('table').filter({ hasText: /Cédula de Gloria/ }).first();
await t.paso('c3-error', async () => {
  await tabla.scrollIntoViewIfNeeded();
  await t.explicar(tabla, { titulo: 'Revise la vigencia', filas: [['RUC y declaración', 'Vencen en 2032: es la fecha de la cédula'], ['Causa', 'Quedó escrita al subir seguido'], ['Se corrige', 'Con una versión nueva; nada se borra']] }, { zoom: 1.2 });
});
async function corregir(titulo, archivo, emisor, emision, idAbrir, idSubir, idResultado) {
  const abrir = async () => { await t.normal(); const l = tabla.getByRole('link', { name: titulo }); await t.explicar(l, null, { zoom: 1.4 }); await t.w(900); await t.normal(); await l.click(); await p.getByRole('heading', { name: 'Subir nueva versión' }).waitFor({ timeout: 30000 }); await t.w(1200);
    await t.explicar(p.getByRole('heading', { name: 'Versiones' }).locator('xpath=ancestor::section[1]'), { titulo: 'Versiones del documento', filas: [['Hoy', 'Solo la versión 1'], ['Vencimiento', '2032-03-15 (equivocado)']] }, { zoom: 1.15 }); };
  const subir = async () => { await t.normal(); const sec = p.getByRole('heading', { name: 'Subir nueva versión' }).locator('xpath=ancestor::section[1]');
    await t.explicar(sec, { titulo: 'Subir nueva versión', filas: [['Archivo', 'El mismo certificado'], ['Emisor y emisión', 'Los del documento'], ['Vencimiento', 'Vacío: no vence'], ['La versión 1', 'Se conserva']] }, { zoom: 1.15 });
    await p.locator('#nv-file').setInputFiles(DOCS + archivo); await t.w(800);
    await t.teclear(p.locator('#nv-issuer'), emisor, 60); await p.locator('#nv-issued').fill(emision); await t.w(1200);
    await t.explicar(p.locator('#nv-expires'), null, { zoom: 1.5 }); await t.w(1500); await t.normal();
    if (await t.confirmar(sec.getByRole('button', { name: 'Subir versión' }))) await p.waitForFunction(() => /Versión 2|v2|versión 2/i.test(document.body.innerText), null, { timeout: 60000 }).catch(() => {});
    await t.w(2500); };
  const resultado = async () => { await t.normal(); await t.explicar(p.getByRole('heading', { name: 'Versiones' }).locator('xpath=ancestor::section[1]'), { titulo: 'Dos versiones', filas: [['Versión 2', 'Vigente, sin vencimiento, pendiente de revisión'], ['Versión 1', 'Se conserva con su archivo y sus datos']] }, { zoom: 1.15 }); };
  if (idAbrir) { await t.paso(idAbrir, abrir); await t.paso(idSubir, subir); await t.paso(idResultado, resultado); }
  else await t.paso(idSubir, async () => { await abrir(); await subir(); await resultado(); });
  await t.normal(); await p.goBack(); await p.getByRole('heading', { name: 'Documentos y soportes' }).waitFor({ timeout: 30000 }); await t.w(800);
}
await corregir(/Certificado de RUC de Gloria/, 'ruc_DEMO-RV-012.pdf', 'SRI (emisor ficticio)', '2025-06-18', 'c3-version-abrir', 'c3-version-subir', 'c3-version-resultado');
await corregir(/Declaración juramentada de Gloria/, 'declaracion_DEMO-RV-012.pdf', 'Notaría (emisor ficticio)', '2026-12-30', null, 'c3-version-declaracion', null);
await t.normal(); await t.fin(); await cerrar();
void ENSAYO;
