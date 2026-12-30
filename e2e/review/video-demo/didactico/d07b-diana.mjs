// Capítulo 7 (B) · Diana Ponce lee el resultado satelital de DEMO-PAR-012 y hace la revisión legal: tenencia satisfecha con el título; uso del suelo pendiente.
import { execSync } from 'node:child_process';
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const PLOT = execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select id from plots where plot_code='DEMO-PAR-012'"`).toString().trim();
const t = await toma('d07b-diana', 'eudr.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${PLOT}`); await p.locator('#sat-title').waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c7-resultado', async () => {
  const u = p.getByLabel('Último análisis'); await (await u.count() ? u : p.locator('#sat-title')).first().scrollIntoViewIfNeeded();
  await siHay(t, u, { titulo: 'Resultado del análisis', filas: [['Cada fila', 'Una fuente satelital'], ['Es', 'Información del proveedor, no un veredicto'], ['Sin cobertura', 'Sin dato, no «sin bosque»']] }, { zoom: 1.2 });
  await t.w(3000); await t.normal(); const tb = p.getByRole('table', { name: 'Valores devueltos por el proveedor' }); if (await tb.count()) { await tb.first().scrollIntoViewIfNeeded(); await t.w(3500); }
});
await p.goto(`${WEB}/organizaciones/${org}/perfil-juridico`); await p.locator('#lp-buscar').waitFor({ timeout: 30000 }); await t.w(1500);
await t.paso('c7-legal', async () => {
  await t.explicar(p.locator('#lp-buscar'), { titulo: 'Revisión legal de una parcela', filas: [['Buscar', 'Código de parcela o productor'], ['Lista', 'Requisitos configurados para Ecuador']] }, { zoom: 1.4 });
  await t.teclear(p.locator('#lp-buscar'), 'DEMO-PAR-012', 90); await t.w(1200);
  const sel = p.locator('#parcela'); const o = sel.locator('option').filter({ hasText: 'DEMO-PAR-012' }).first(); if (await o.count()) await sel.selectOption(await o.getAttribute('value')); await t.w(1000); await t.normal();
  const abrir = p.getByRole('button', { name: 'Abrir la evaluación vigente' }); const prep = p.getByRole('button', { name: 'Preparar la revisión' });
  if (await abrir.count()) await abrir.click(); else await t.confirmar(prep);
  await t.w(3000);
});
const item = (re) => p.getByRole('table', { name: 'Requisitos de la parcela' }).locator('tbody tr').filter({ hasText: re }).filter({ has: p.getByRole('button', { name: 'Revisar' }) }).first();
await t.paso('c7-legal-tenencia', async () => {
  const it = item(/TENURE|[Tt]enencia/); if (!(await it.count())) return;
  await it.scrollIntoViewIfNeeded(); await it.getByRole('button', { name: 'Revisar' }).click(); await t.w(1500);
  const ap = p.locator('[id^="ap-"]').first(); const id = (await ap.getAttribute('id')).slice(3);
  await t.explicar(ap, { titulo: 'Tenencia de la tierra', filas: [['¿Aplica?', 'Sí'], ['Documento', 'Título de propiedad aceptado'], ['Procedencia', 'Documento oficial'], ['Resultado', 'Satisfecho']] }, { zoom: 1.3 });
  await ap.selectOption('APPLICABLE'); await t.w(800);
  const ev = p.locator(`#ev-${id}`); const eo = ev.locator('option').filter({ hasText: /[Tt]ítulo/ }).first(); if (await eo.count()) await ev.selectOption(await eo.getAttribute('value')); await t.w(800);
  await p.locator(`#or-${id}`).selectOption('OFFICIAL_DOCUMENT').catch(() => {}); await t.w(600);
  await t.teclear(p.locator(`#ju-${id}`), 'Título inscrito en el Registro de la Propiedad a nombre de la productora (ejemplo)', 30);
  await p.locator(`#re-${id}`).selectOption('SATISFIED'); await t.w(600);
  await t.teclear(p.locator(`#mo-${id}`), 'Tenencia acreditada con el título revisado y aceptado', 30); await t.normal();
  await t.confirmar(p.getByRole('button', { name: 'Guardar la revisión' })); await t.w(2500);
});
await t.paso('c7-legal-pendiente', async () => {
  const it = item(/LAND-USE|[Uu]so del suelo/); if (!(await it.count())) return;
  await it.scrollIntoViewIfNeeded(); await it.getByRole('button', { name: 'Revisar' }).click(); await t.w(1500);
  const ap = p.locator('[id^="ap-"]').first(); const id = (await ap.getAttribute('id')).slice(3);
  await ap.selectOption('APPLICABLE'); await t.w(600);
  const re = p.locator(`#re-${id}`); await t.explicar(re, { titulo: 'Sin documento todavía', filas: [['Resultado', 'Pendiente'], ['Nunca', 'Inventar o suponer'], ['Efecto', 'Bloquea el paquete hasta resolverse']] }, { zoom: 1.4 });
  await re.selectOption('PENDING'); await t.w(600);
  await t.teclear(p.locator(`#mo-${id}`), 'Falta el certificado de uso del suelo del GAD municipal', 30); await t.normal();
  await t.confirmar(p.getByRole('button', { name: 'Guardar la revisión' })); await t.w(2500);
});
await t.normal(); await t.fin(); await cerrar();
