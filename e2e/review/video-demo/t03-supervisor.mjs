import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const t = await toma('t03-supervisor', 'supervisor.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/productores`); await w(2500); await t.marca('lista');
await t.desliza(350); await w(2500);
const form = p.locator('form').filter({ has: p.getByRole('button', { name: 'Registrar productor' }) });
const existe = await p.getByRole('link', { name: /DEMO-RV-011/ }).count();
await t.ver(form.getByLabel('Código de productor'), 1200); await t.marca('alta');
const campos = [['Código de productor', 'DEMO-RV-011'], ['Nombre', 'Rosa'], ['Apellido', 'Cedeño (ejemplo)'], ['Tipo de documento', 'CEDULA'], ['Número de documento', 'EJ-1309999911'],
  ['Teléfono', '+593 00 000 1011'], ['Dirección', 'Recinto El Cardón, vía a Calceta (dirección ficticia)'], ['Comunidad', 'El Cardón'], ['Provincia', 'Manabí'], ['Cantón', 'Bolívar'], ['Parroquia', 'Calceta']];
for (const [l, v] of campos) await t.escribir(form.getByLabel(l, { exact: true }), existe && l === 'Código de productor' ? 'DEMO-RV-011' : v);
await w(1200); await t.marca('alta-lista');
if (!existe) { await t.tocar(form.getByRole('button', { name: 'Registrar productor' })); await w(3000); }
else { await p.goto(`${WEB}/organizaciones/${org}/productores`); await w(2000); }
await t.marca('registrado');
if (!/productores\/[0-9a-f-]{36}/.test(p.url())) { await t.tocar(p.getByRole('link', { name: /DEMO-RV-011/ }).first()); await w(2500); }
await t.arriba(); await w(2500); await t.marca('ficha');
await t.desliza(500); await w(2000);
const resp = p.getByLabel('Técnico o responsable asignado');
await t.ver(resp, 800); const op = await resp.locator('option').filter({ hasText: /tecnico1|Técnico|Luis|Carlos/ }).first().getAttribute('value').catch(() => null);
await t.marca('responsable');
if (op) { await t.elegir(resp, op); await t.tocar(p.getByRole('button', { name: 'Guardar responsable' })); await w(2000); }
const cod = p.getByLabel('Código de parcela');
await t.ver(cod, 1000); await t.marca('parcela');
if (!(await p.getByRole('link', { name: /DEMO-PAR-011/ }).count())) {
  await t.escribir(cod, 'DEMO-PAR-011'); await t.escribir(p.getByLabel(/^Nombre/).last(), 'La Esperanza (ejemplo)'); await t.escribir(p.getByLabel(/^Variedad/), 'Nacional fino de aroma');
  await w(800); await t.tocar(p.getByRole('button', { name: 'Registrar parcela' })); await w(3000);
}
await t.ver(p.getByRole('link', { name: /DEMO-PAR-011/ }).first(), 3000); await t.marca('parcela-creada');
await t.desliza(900); await w(2500); await t.marca('historial'); await w(2500);
await t.fin(); await cerrar();
