// Capítulo 14 · Silvia Andrade (auditora): bitácora con filtros y lote A de punta a punta. Solo lectura.
import { execSync } from 'node:child_process';
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
import { siHay, recorrer } from './_util.mjs';
const LOTA = process.env.LOTA || execSync(`docker exec terra-link-postgres-1 psql -U terra_link -d terra_link -Atc "select subject_id from dd_cases where id='a5ad304d-907e-4c5e-b25c-16bfefea4704'"`).toString().trim();
const t = await toma('d14-silvia', 'auditor.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/auditoria`); await t.w(2500);
await t.paso('c14-auditoria', async () => { const tb = p.locator('table').first(); await tb.waitFor({ timeout: 30000 }); await t.explicar(tb, { titulo: 'Auditoría', filas: [['Cada acción', 'Quién, cuándo, sobre qué y con qué motivo'], ['Hoy', 'Alta de Gloria, asignación, subidas, revisiones, entrega']] }, { zoom: 1.1 }); await t.w(3000); await t.normal(); await recorrer(t, 1); });
await t.paso('c14-filtros', async () => {
  await t.arriba(); await siHay(t, p.locator('#au-actor'), { titulo: 'Filtros', filas: [['Por', 'Persona, operación, tipo de registro, fechas'], ['Nada', 'Se puede editar ni borrar']] }, { zoom: 1.4 });
  await t.w(2500); await t.normal(); const op = p.locator('#au-action'); if (await op.count() && (await op.evaluate((e) => e.tagName)) === 'SELECT') { await op.selectOption({ index: 1 }).catch(() => {}); await t.w(2500); }
});
await p.goto(`${WEB}/organizaciones/${org}/lotes/${LOTA}`); await t.w(2500);
await t.paso('c14-lote', async () => { await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Un lote de punta a punta', filas: [['Entregas · parcelas', 'De dónde salió'], ['Procesos · embarque', 'Qué le pasó y a dónde fue']] }, { zoom: 1.3 }); await t.w(2500); await t.normal(); await recorrer(t, 4, 600, 3300); });
await t.normal(); await t.fin(); await cerrar();
