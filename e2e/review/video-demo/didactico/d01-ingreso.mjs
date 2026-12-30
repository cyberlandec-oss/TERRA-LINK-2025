// Capítulo 1 · Entrar a la plataforma (Luis Mera, supervisor). No cambia datos.
import { toma, cerrar, WEB } from './comun-d.mjs';
import { cuentaDemo } from '../../consulta-api.mjs';
const t = await toma('d01-ingreso', null); const { p } = t;
const c = cuentaDemo('supervisor.cooperativa');
await p.goto(WEB + '/'); await p.getByLabel('Correo').waitFor();
await t.paso('c1-pagina', async () => { await t.w(1500); await t.explicar(p.locator('main, body').first(), null, { zoom: 1 }); });
await t.paso('c1-correo', async () => {
  await t.explicar(p.getByLabel('Correo'), { titulo: 'Correo', filas: [['Qué va', 'El correo de su invitación'], ['Dónde se consigue', 'Su propio correo, el que dio a la organización'], ['Quién', 'Cada persona, con su cuenta propia']] });
  await t.teclear(p.getByLabel('Correo'), c.email, 55);
});
await t.paso('c1-clave', async () => {
  await t.explicar(p.getByLabel('Contraseña', { exact: true }), { titulo: 'Contraseña', filas: [['Qué va', 'La clave que creó al aceptar la invitación'], ['Si la olvidó', 'La administradora le envía una nueva invitación'], ['Nadie la ve', 'Ni la administración de la plataforma']] });
  await t.teclear(p.getByLabel('Contraseña', { exact: true }), c.contrasena, 80);
});
await t.paso('c1-entrar', async () => {
  const b = p.getByRole('button', { name: 'Iniciar sesión' });
  await t.explicar(b, null, { zoom: 1.4 }); await t.w(800); await t.normal(); await b.click();
  await p.waitForURL((u) => u.pathname !== '/', { timeout: 30000 });
});
// Si la persona tiene una sola organización entra directo; si no, se elige en la lista.
await p.waitForLoadState('networkidle').catch(() => {});
if (!/organizaciones\/[0-9a-f-]{36}/.test(p.url())) {
  const link = p.locator('main').getByRole('link', { name: /Río Verde/ }).first();
  await link.waitFor({ timeout: 30000 }); await link.click(); await p.waitForURL(/organizaciones\/[0-9a-f-]{36}/);
}
await t.w(1500);
await t.paso('c1-inicio', async () => {
  await t.explicar(p.locator('#org-switch'), { titulo: 'Organización activa', filas: [['Qué muestra', 'La organización donde está trabajando'], ['Varias organizaciones', 'Aquí cambia de una a otra'], ['A la derecha', 'Su correo y su rol']] }, { zoom: 1.5 });
  await t.w(2500);
  await t.normal(); await t.explicar(p.locator('header').first(), { titulo: 'Su cuenta', filas: [['A la derecha', 'Su correo y su rol'], ['Rol de Luis', 'Supervisor']] }, { zoom: 1.2 });
});
await t.paso('c1-menu', async () => {
  await t.normal();
  await t.explicar(p.locator('nav').first(), { titulo: 'Menú por etapas', filas: [['Origen', 'Productores, parcelas, captura de campo'], ['Operación', 'Entregas, lotes, inventario, procesos'], ['Trazabilidad y cumplimiento', 'Documentos, riesgo, debida diligencia'], ['Cada rol', 'Ve solo lo que le corresponde']] }, { zoom: 1.15 });
});
await t.paso('c1-resumen', async () => {
  await t.normal();
  await t.explicar(p.locator('main').first(), null, { zoom: 1 }); await t.desliza(500, 25); await t.w(1500); await t.arriba();
});
await t.normal();
await t.fin(); await cerrar();
