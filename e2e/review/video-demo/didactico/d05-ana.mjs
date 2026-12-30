// Capítulo 5 · Ana Vélez (productora) en su teléfono: Mi finca, y captura sin señal de un punto GPS y de un contorno por vértices.
// Las capturas quedan SOLO en el teléfono emulado y se descartan al cerrar (nunca se sincronizan): no cambia datos del servidor.
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
const t = await toma('d05-ana', 'productor.cooperativa', { movil: true }); const { p, ctx } = t;
await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation({ latitude: -0.88151, longitude: -80.16117, accuracy: 6 });
const Z = 1.12;
const org = await entrarOrg(t, /Río Verde/);
await t.paso('c5-entrar', async () => {
  await t.explicar(p.locator('header').first(), { titulo: 'Terra Link en el teléfono', filas: [['Cómo', 'En el navegador; no hay que instalar nada'], ['Ícono', 'Menú del navegador → Añadir a pantalla de inicio'], ['Cuenta', 'Personal: su correo y su contraseña']] }, { zoom: Z });
});
await p.goto(`${WEB}/organizaciones/${org}/mi-finca`); await p.getByRole('heading', { name: 'Mi finca' }).waitFor({ timeout: 30000 }); await t.w(1500);
const h = (n) => p.getByRole('heading', { name: n }).first();
await t.paso('c5-mifinca', async () => {
  await t.explicar(h('Mi productor'), { titulo: 'Mi finca', filas: [['Arriba', 'Su registro de productora'], ['Debajo', 'Sus parcelas y su estado'], ['Solo ve', 'Lo suyo']] }, { zoom: Z });
  await t.w(5000); await t.normal(); await t.explicar(h('Mis parcelas'), null, { zoom: Z });
});
await t.paso('c5-pendientes', async () => {
  await t.normal(); await t.explicar(h('Lo que falta por aportar'), { titulo: 'Lo que falta por aportar', filas: [['Ejemplos', 'Parcela sin ubicación, documento vencido'], ['Es', 'Una ayuda, no una calificación']] }, { zoom: Z });
});
await t.paso('c5-entregas', async () => {
  await t.normal(); await t.explicar(h('Mis entregas'), { titulo: 'Mis entregas', filas: [['Muestra', 'Fecha, producto y estado'], ['El detalle', 'Lo maneja la organización']] }, { zoom: Z });
});
await p.goto(`${WEB}/organizaciones/${org}/captura`); await p.locator('#cap-plotsel').waitFor({ timeout: 30000 }).catch(() => {}); await t.w(1500);
await t.paso('c5-captura', async () => {
  const sel = p.locator('#cap-plotsel');
  await t.explicar(sel, { titulo: 'Captura de campo', filas: [['Primero', 'Elegir la parcela'], ['Ideal', 'Estar dentro de la finca']] }, { zoom: Z });
  await sel.selectOption({ index: 1 }); await t.w(1500);
});
await t.paso('c5-sin-senal', async () => {
  await t.normal(); await ctx.setOffline(true); await t.w(2500);
  const aviso = p.getByText(/[Ss]in señal|[Ss]in conexión/).first();
  if (await aviso.count()) await t.explicar(aviso, { titulo: 'Sin señal', filas: [['Qué pasa', 'Todo se guarda en el teléfono, cifrado'], ['Cuándo se envía', 'Al volver la conexión']] }, { zoom: Z });
});
await t.paso('c5-gps', async () => {
  await t.normal(); const gps = p.getByRole('button', { name: 'Ubicación del navegador' });
  if (await gps.count()) { await t.explicar(gps, { titulo: 'Ubicación del teléfono', filas: [['Usa', 'El GPS del teléfono'], ['Precisión', 'En metros: mientras menos, mejor'], ['Consejo', 'Al aire libre, lejos de techos y árboles']] }, { zoom: Z }); await t.w(1500); await t.normal(); await gps.click(); await t.w(1200); }
  const cap = p.getByRole('button', { name: 'Capturar ubicación' }); await t.explicar(cap, null, { zoom: Z }); await t.w(900); await t.normal(); await cap.click(); await t.w(3500);
});
await t.paso('c5-gps-guardado', async () => {
  const g = p.getByRole('button', { name: 'Guardar como nueva versión' }); if (await g.count()) { await t.explicar(g, null, { zoom: Z }); await t.w(1200); await t.normal(); await g.click(); await t.w(2500); }
  const m = p.getByText(/Sin señal: la ubicación quedó guardada en este teléfono/).first();
  if (await m.count()) await t.explicar(m, { titulo: 'Guardado en el teléfono', filas: [['Se envía', 'Sola, cuando vuelva la señal']] }, { zoom: Z });
});
await t.paso('c5-vertices', async () => {
  await t.normal(); const b = p.getByRole('button', { name: 'Polígono por vértices' });
  await t.explicar(b, { titulo: 'Polígono por vértices', filas: [['Cómo', 'Caminar a cada esquina y añadir vértice'], ['Cuándo se exige', 'Parcelas de más de 4 hectáreas'], ['Resultado', 'El borde real de la parcela']] }, { zoom: Z });
  await t.w(1500); await t.normal(); await b.click(); await t.w(1500);
  const pts = [[-0.88140, -80.16240], [-0.88135, -80.16000]];
  for (const [la, lo] of pts) { await ctx.setGeolocation({ latitude: la, longitude: lo, accuracy: 5 }); await t.w(1200);
    const add = p.locator('button', { hasText: /^A.adir v.rtice$/ }).first(); await add.scrollIntoViewIfNeeded(); await add.click(); await t.w(1800);
    const gv = p.getByRole('button', { name: 'Guardar vértice en este teléfono' }); if (await gv.count()) { await gv.click(); await t.w(1800); } }
});
await t.paso('c5-vertices-fin', async () => {
  for (const [la, lo] of [[-0.88220, -80.15995], [-0.88225, -80.16245]]) { await ctx.setGeolocation({ latitude: la, longitude: lo, accuracy: 5 }); await t.w(1200);
    const add = p.locator('button', { hasText: /^A.adir v.rtice$/ }).first(); await add.scrollIntoViewIfNeeded(); await add.click(); await t.w(1800);
    const gv = p.getByRole('button', { name: 'Guardar vértice en este teléfono' }); if (await gv.count()) { await gv.click(); await t.w(1800); } }
  const m = p.getByText(/vértices? guardados? en este teléfono/).first();
  if (await m.count()) await t.explicar(m, { titulo: 'Contorno en el teléfono', filas: [['Al volver la señal', 'Se envía y el servidor lo revisa'], ['Si hay conflicto', 'Se muestra para resolverlo'], ['En este video', 'No se envía']] }, { zoom: Z });
});
await t.paso('c5-otras', async () => {
  await t.normal(); const b = p.getByRole('button', { name: 'Escribir o dibujar' });
  await t.explicar(b, { titulo: 'Otras formas', filas: [['Escribir', 'Coordenadas medidas con un equipo'], ['Dibujar', 'El contorno sobre el mapa'], ['Siempre', 'Queda su procedencia']] }, { zoom: Z });
  await t.w(2000); await t.normal(); await b.click(); await t.w(2500);
});
await t.normal(); await t.fin(); await cerrar();
