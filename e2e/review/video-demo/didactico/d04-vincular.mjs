// Capítulo 4 · Carmen Zambrano (administradora) muestra el vínculo real entre la cuenta de Ana Vélez y su registro DEMO-RV-010.
// No cambia nada: el botón «Desvincular» solo se resalta, nunca se pulsa.
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
const t = await toma('d04-vincular', 'admin.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/productores?q=DEMO-RV-010`); await t.w(1500);
await p.getByRole('link', { name: /DEMO-RV-010/ }).first().click(); await p.getByRole('heading', { name: 'Acceso propio del productor' }).waitFor({ timeout: 30000 }); await t.w(1500);
const seccion = p.getByRole('heading', { name: 'Acceso propio del productor' }).locator('xpath=ancestor::section[1]');
await t.paso('c4-por-que', async () => {
  await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Cuenta ≠ registro de productor', filas: [['La cuenta', 'Sirve para entrar (correo y contraseña)'], ['El registro', 'Los datos de la productora y su finca'], ['Vincular', 'Une las dos; solo la administración']] }, { zoom: 1.3 });
});
await t.paso('c4-ana', async () => {
  await t.normal(); await t.explicar(seccion, null, { zoom: 1.15 }); await t.w(2500);
  await t.explicar(seccion.getByText('Persona vinculada'), { titulo: 'Persona vinculada', filas: [['Ana ve', 'Sus parcelas, entregas y documentos'], ['Ana no ve', 'Los datos de otros socios']] }, { zoom: 1.45 });
});
await t.paso('c4-como', async () => {
  await t.normal(); await t.explicar(seccion, { titulo: 'Cómo se vincula', filas: [['1 · Miembros', 'Invitar con su correo y el rol Productor'], ['2 · Esta sección', 'Elegir a la persona en la lista'], ['La lista', 'Solo cuentas con rol Productor sin vincular'], ['3 · Motivo', 'Obligatorio: queda en el historial']] }, { zoom: 1.15 });
});
await t.paso('c4-motivo', async () => {
  await t.explicar(p.locator('#sl-reason'), { titulo: 'Un buen motivo', filas: [['Dice', 'Cómo se comprobó la identidad'], ['Ejemplo', 'Presentó su cédula y confirmó su correo'], ['Nunca', 'Vincular porque el nombre se parece']] }, { zoom: 1.45 });
});
await t.paso('c4-desvincular', async () => {
  await t.explicar(seccion.getByRole('button', { name: 'Desvincular' }), { titulo: 'Desvincular', filas: [['Cuándo', 'Si la persona deja la cooperativa'], ['Requiere', 'Motivo, igual que al vincular'], ['Queda', 'En el historial y la auditoría']] }, { zoom: 1.45 });
});
await t.normal(); await t.fin(); await cerrar();
