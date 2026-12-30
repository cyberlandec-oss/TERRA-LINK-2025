// Capítulo 2 · Luis Mera registra a la productora nueva Gloria Bailón (DEMO-RV-012), le asigna técnica y registra su parcela DEMO-PAR-012.
// Datos ADITIVOS y FICTICIOS. En ensayo (ENSAYO=1) no se pulsa nada que cree datos; la ficha se muestra con DEMO-RV-011.
import { toma, entrarOrg, cerrar, WEB, ENSAYO } from './comun-d.mjs';
const t = await toma('d02-alta', 'supervisor.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/productores`); await p.getByRole('heading', { name: 'Registrar productor' }).waitFor({ timeout: 30000 });
if (!ENSAYO && await p.getByRole('link', { name: /DEMO-RV-012/ }).count()) throw new Error('DEMO-RV-012 ya existe: esta toma debe grabarse una sola vez');
const form = p.locator('form').filter({ has: p.getByRole('button', { name: 'Registrar productor' }) });
const campo = (l) => form.getByLabel(l, { exact: true });
await t.paso('c2-lista', async () => {
  await t.explicar(p.getByLabel('Buscar por código, nombre o comunidad'), { titulo: 'Buscar antes de registrar', filas: [['Para qué', 'Evitar registrar dos veces a la misma persona'], ['Busca por', 'Código, nombre o comunidad']] }, { zoom: 1.4 });
  await t.teclear(p.getByLabel('Buscar por código, nombre o comunidad'), 'Bailón', 90); await p.keyboard.press('Enter'); await t.w(1800);
  await p.getByLabel('Buscar por código, nombre o comunidad').fill(''); await p.keyboard.press('Enter');
});
await t.paso('c2-form', async () => { await t.normal(); await t.explicar(p.getByRole('heading', { name: 'Registrar productor' }), null, { zoom: 1.2 }); });
await t.paso('c2-codigo', async () => {
  await t.explicar(campo('Código de productor'), { titulo: 'Código de productor (obligatorio)', filas: [['Qué va', 'El código interno del socio'], ['Dónde se consigue', 'Libro o padrón de socios de la cooperativa'], ['Quién', 'Supervisor']] });
  await t.teclear(campo('Código de productor'), 'DEMO-RV-012', 110);
});
await t.paso('c2-nombre', async () => {
  await t.explicar(campo('Nombre'), { titulo: 'Nombre y apellido', filas: [['Qué va', 'Tal como aparecen en la cédula'], ['Dónde se consigue', 'Cédula de ciudadanía'], ['Evite', 'Abreviaturas y apodos']] });
  await t.teclear(campo('Nombre'), 'Gloria', 110); await t.teclear(campo('Apellido'), 'Bailón (ejemplo)', 90);
});
await t.paso('c2-razon', async () => { await t.explicar(campo('Razón social'), { titulo: 'Razón social', filas: [['Cuándo', 'Solo si el productor es empresa o asociación'], ['Gloria', 'Persona natural: se deja vacío']] }); });
await t.paso('c2-documento', async () => {
  await t.explicar(campo('Tipo de documento'), { titulo: 'Documento de identidad', filas: [['Tipo', 'Cédula (o pasaporte si es extranjera)'], ['Número', '10 dígitos de la cédula'], ['Lo emite', 'Registro Civil'], ['En este video', 'Número ficticio EJ-…']] });
  await t.teclear(campo('Tipo de documento'), 'Cédula', 110); await t.teclear(campo('Número de documento'), 'EJ-1310000012', 100);
});
await t.paso('c2-contacto', async () => {
  await t.explicar(campo('Teléfono'), { titulo: 'Contacto', filas: [['Teléfono', 'Con código de país (+593)'], ['Dirección', 'Cómo llegar: recinto y vía'], ['Ubicación exacta', 'Se registra después, en la parcela']] });
  await t.teclear(campo('Teléfono'), '+593 00 000 1012', 90); await t.teclear(campo('Dirección'), 'Recinto Severino, vía a Quiroga (dirección ficticia)', 60);
});
await t.paso('c2-lugar', async () => {
  await t.explicar(campo('Comunidad'), { titulo: 'Dónde vive', filas: [['Comunidad', 'Severino'], ['Provincia · cantón · parroquia', 'Manabí · Bolívar · Calceta'], ['Sirve para', 'Buscarla y organizar visitas']] }, { zoom: 1.3 });
  for (const [l, v] of [['Comunidad', 'Severino'], ['Provincia', 'Manabí'], ['Cantón', 'Bolívar'], ['Parroquia', 'Calceta']]) await t.teclear(campo(l), v, 100);
});
await t.paso('c2-borrador', async () => {
  await t.explicar(form.getByLabel('Guardar como borrador'), { titulo: 'Guardar como borrador', filas: [['Cuándo', 'Si faltan datos y se completan después'], ['Ojo', 'Un borrador no recibe entregas'], ['Ahora', 'Sin marcar: los datos están completos']] }, { zoom: 1.5 });
  await t.w(1500); await t.normal();
  await t.explicar(form.getByRole('button', { name: 'Registrar productor' }), null, { zoom: 1.4 }); await t.w(800); await t.normal();
  if (await t.confirmar(form.getByRole('button', { name: 'Registrar productor' }))) await p.waitForURL(/productores\/[0-9a-f-]{36}/, { timeout: 30000 }).catch(async () => {
    await t.tocar(p.getByRole('link', { name: /DEMO-RV-012/ }).first()); await p.waitForURL(/productores\/[0-9a-f-]{36}/);
  });
  else { await p.goto(`${WEB}/organizaciones/${org}/productores?q=DEMO-RV-011`); await t.tocar(p.getByRole('link', { name: /DEMO-RV-011/ }).first()); }
  await p.getByRole('heading', { name: 'Datos del productor' }).waitFor({ timeout: 30000 });
});
await t.paso('c2-ficha', async () => { await t.arriba(); await t.explicar(p.getByRole('heading', { level: 1 }), null, { zoom: 1.3 }); await t.w(1500); await t.normal(); await t.desliza(350, 20); });
const resp = p.getByLabel('Técnico o responsable asignado');
await t.paso('c2-responsable', async () => {
  await t.explicar(resp, { titulo: 'Técnico o responsable asignado', filas: [['Qué va', 'La técnica que atiende a esta productora'], ['Efecto', 'Rosa verá a Gloria en su lista de trabajo'], ['Motivo', 'Obligatorio: queda en el historial']] }, { zoom: 1.35 });
  const v = await resp.locator('option').filter({ hasText: /tecnico1\.cooperativa/ }).first().getAttribute('value'); await resp.selectOption(v); await t.w(900);
  const mot = p.getByLabel('Motivo (queda en el historial)'); await t.teclear(mot, 'Asignación de la técnica de la zona de Calceta', 60);
  await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Guardar responsable' })); await t.w(1500);
});
const cod = p.getByLabel('Código de parcela');
await t.paso('c2-parcela', async () => {
  await t.explicar(cod, { titulo: 'Registrar parcela', filas: [['Código', 'DEMO-PAR-012 (código interno, no se repite)'], ['Cultivo', 'Cacao'], ['Nombre', 'Como la familia llama al terreno'], ['Variedad', 'Nacional fino de aroma']] }, { zoom: 1.3 });
  await t.teclear(cod, 'DEMO-PAR-012', 110); await t.teclear(p.getByLabel('Cultivo'), 'Cacao', 110);
  await t.teclear(p.getByLabel('Nombre (opcional)'), 'Los Almendros (ejemplo)', 80); await t.teclear(p.getByLabel('Variedad (opcional)'), 'Nacional fino de aroma', 70);
});
await t.paso('c2-parcela-creada', async () => {
  await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Registrar parcela' })); await t.w(2500);
  const l = p.getByRole('link', { name: /DEMO-PAR-012/ }).first(); if (await l.count()) await t.explicar(l, null, { zoom: 1.4 });
});
await t.normal(); await t.fin(); await cerrar();
