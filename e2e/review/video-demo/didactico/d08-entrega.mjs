// Capítulo 8 (A) · Carmen Zambrano registra la entrega de Gloria Bailón (DEMO-RV-012) con origen DEMO-PAR-012 y vincula sus soportes.
// Datos ADITIVOS y FICTICIOS. Guarda el id de la entrega para las tomas de recepción y calidad.
import { writeFileSync } from 'node:fs';
import { toma, entrarOrg, cerrar, WEB, ENSAYO, DIR_D } from './comun-d.mjs';
const DOCS = DIR_D + 'docs/';
const t = await toma('d08-entrega', 'admin.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/entregas`); await p.locator('#nd-producer').waitFor({ timeout: 30000 }); await t.w(1200);
const hoy = new Date().toISOString().slice(0, 10); const mes = hoy.slice(0, 7);
await t.paso('c8-nueva', async () => {
  const pr = p.locator('#nd-producer'); await pr.scrollIntoViewIfNeeded();
  await t.explicar(pr, { titulo: 'Nueva entrega', filas: [['Productor', 'Quién entrega: DEMO-RV-012'], ['Producto', 'Cacao en baba (fresco)']] }, { zoom: 1.35 });
  await pr.selectOption(await pr.locator('option').filter({ hasText: ENSAYO ? /DEMO-RV-011/ : /DEMO-RV-012/ }).first().getAttribute('value')); await t.w(1200);
  const prod = p.locator('#nd-product'); await prod.selectOption(await prod.locator('option').filter({ hasText: /baba/i }).first().getAttribute('value')); await t.w(1200);
});
await t.paso('c8-cantidad', async () => {
  await t.explicar(p.locator('#nd-qty'), { titulo: 'Cantidad declarada', filas: [['Qué va', 'Lo que la productora dice que trae'], ['Unidad', 'kg'], ['El peso real', 'Lo pone la báscula después']] }, { zoom: 1.4 });
  await t.teclear(p.locator('#nd-qty'), '300', 150); await p.locator('#nd-date').fill(hoy); await t.w(900);
  const c = p.locator('#nd-center'); if (await c.locator('option').count() > 1) { await c.selectOption({ index: 1 }); await t.w(900); }
});
await t.paso('c8-cosecha', async () => {
  await t.explicar(p.locator('#nd-mstart'), { titulo: 'Periodo de cosecha', filas: [['Mes inicial y final', 'Cuándo se cosechó'], ['Lo pide', 'El reglamento europeo (fecha o periodo de producción)']] }, { zoom: 1.4 });
  await p.locator('#nd-mstart').fill(mes).catch(() => {}); await p.locator('#nd-mend').fill(mes).catch(() => {}); await t.w(900);
  await t.teclear(p.locator('#nd-notes'), 'Cosecha de diciembre de Los Almendros (ejemplo)', 50); await t.normal();
  const b = p.getByRole('button', { name: 'Guardar borrador' }); await t.explicar(b, null, { zoom: 1.4 }); await t.w(900); await t.normal();
  if (await t.confirmar(b)) await p.waitForURL(/entregas\/[0-9a-f-]{36}/, { timeout: 30000 });
  else { await p.goto(`${WEB}/organizaciones/${org}/entregas`); await t.w(1000); await p.locator('table a').first().click(); }
  await p.getByRole('heading', { name: 'Pendientes y comprobaciones' }).waitFor({ timeout: 30000 }); await t.w(1500);
});
const ent = p.url().match(/entregas\/([0-9a-f-]{36})/)[1];
if (!ENSAYO) writeFileSync(DIR_D + 'entrega-gloria.json', JSON.stringify({ org, ent }));
await t.paso('c8-origen', async () => {
  const fs = p.locator('fieldset').filter({ hasText: 'Parcela(s) de origen' }); await fs.scrollIntoViewIfNeeded();
  await t.explicar(fs, { titulo: 'Parcela(s) de origen', filas: [['Qué une', 'El cacao con la tierra donde se cultivó'], ['Si no se sabe', 'Todas las posibles, o queda faltante'], ['Nunca', 'Adivinar']] }, { zoom: 1.35 });
  const cb = fs.locator('label').filter({ hasText: ENSAYO ? /DEMO-PAR-011/ : /DEMO-PAR-012/ }).locator('input'); if (await cb.count()) await cb.first().check(); await t.w(1500);
  await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Guardar borrador' })); await t.w(2500);
});
await t.paso('c8-registrar', async () => {
  const g = p.getByRole('heading', { name: 'Pendientes y comprobaciones' }); await t.explicar(g.locator('xpath=ancestor::section[1]'), { titulo: 'Pendientes y comprobaciones', filas: [['Dice', 'Qué falta para registrar'], ['Cuando no falta nada', 'Se habilita «Registrar entrega»']] }, { zoom: 1.15 });
  await t.w(3000); await t.normal(); const r = p.getByRole('button', { name: 'Registrar entrega' }); await t.explicar(r, null, { zoom: 1.4 }); await t.w(900); await t.normal();
  await t.confirmar(r); await t.w(3000);
});
await t.paso('c8-soportes', async () => {
  const sec = p.locator('#dl-sup').locator('xpath=ancestor::section[1]'); await sec.scrollIntoViewIfNeeded();
  const form = sec.locator('form').filter({ has: p.getByRole('button', { name: 'Subir documento' }) }).last();
  await t.explicar(sec, { titulo: 'Soportes de la entrega', filas: [['Aportar', 'Tipo «Soporte de entrega», título y archivo'], ['Vincular', 'Elegir el documento y si es guía o liquidación']] }, { zoom: 1.05 });
  for (const [tit, f] of [['Guía de remisión de la entrega de Gloria Bailón (ejemplo)', 'guia_DEMO-RV-012.pdf'], ['Liquidación de compra de la entrega de Gloria Bailón (ejemplo)', 'liquidacion_DEMO-RV-012.pdf']]) {
    if (!(await form.count())) break;
    const s = form.getByLabel('Tipo de documento'); await s.selectOption({ index: 1 }); await t.w(600);
    await t.teclear(form.getByLabel('Título'), tit, 30); await form.getByLabel('Archivo').setInputFiles(DOCS + f); await t.w(700); await t.normal();
    if (await t.confirmar(form.getByRole('button', { name: 'Subir documento' }))) { await p.getByText(/Documento registrado/).first().waitFor({ timeout: 60000 }); await t.w(1500); }
  }
  const sel = p.locator('#sp-doc'); const k = p.locator('#sp-kind');
  for (const [re, kind] of [[/^Guía de remisión de la entrega de Gloria/, /[Gg]uía/], [/^Liquidación de compra de la entrega de Gloria/, /[Ll]iquidaci/]]) {
    if (!(await sel.count())) break; const o = sel.locator('option').filter({ hasText: re }).first(); if (!(await o.count())) continue;
    await sel.selectOption(await o.getAttribute('value')); await t.w(700); await k.selectOption(await k.locator('option').filter({ hasText: kind }).first().getAttribute('value')); await t.w(700);
    await t.confirmar(p.getByRole('button', { name: 'Vincular soporte' })); await t.w(2500);
  }
  const l = p.getByRole('list', { name: 'Soportes de la entrega' }); if (await l.count()) await t.explicar(l, null, { zoom: 1.3 });
});
await t.normal(); await t.fin(); await cerrar();
