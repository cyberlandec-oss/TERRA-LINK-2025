// Capítulo 13 (B) · Diana Ponce crea un token personal de SOLO LECTURA (difuminado), consulta real por el conector y revoca el token.
// El token no se imprime ni se guarda; las respuestas se guardan FUERA del repositorio para la tarjeta del chat.
import { writeFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { toma, cerrar, WEB, DIR_D, ENSAYO } from './comun-d.mjs';
import { siHay } from './_util.mjs';
const t = await toma('d13-token', 'eudr.cooperativa'); const { p, ctx } = t;
await ctx.addInitScript(() => { const s = document.createElement('style'); s.textContent = '#cta-ia-token,#cta-ia-config{filter:blur(8px)!important}'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s)); });
await p.goto(`${WEB}/cuenta`); await t.w(2500);
const NOMBRE = 'Asistente de la oficina (video)';
await t.paso('c13-token', async () => {
  const n = p.getByLabel('Nombre del token'); await t.explicar(n, { titulo: 'Token personal', filas: [['Nombre', 'Para qué lo usará'], ['Solo lectura', 'No puede cambiar nada'], ['Se muestra una vez', 'Cópielo y no lo comparta']] }, { zoom: 1.4 });
  await t.teclear(n, NOMBRE, 45); await t.normal();
  if (!ENSAYO) {
    await p.getByRole('button', { name: 'Crear token de solo lectura' }).click(); await p.locator('#cta-ia-token').waitFor({ timeout: 20000 }); await t.w(1200);
    const token = await p.locator('#cta-ia-token').inputValue();
    await t.explicar(p.getByText('Token creado: cópialo ahora'), null, { zoom: 1.35 });
    const tr = new StdioClientTransport({ command: 'node', args: ['/home/user/TERRA-LINK-2025/apps/mcp/dist/main.js'], env: { ...process.env, TERRA_LINK_TOKEN: token, TERRA_LINK_API_URL: 'http://localhost:4000' }, stderr: 'ignore' });
    const c = new Client({ name: 'video-didactico', version: '1.0.0' }); await c.connect(tr);
    const pedir = async (name, args = {}) => { try { const r = await c.callTool({ name, arguments: args }); return r.content.map((x) => x.text).join('\n'); } catch (e) { return 'ERROR ' + e.message; } };
    const orgs = await pedir('listar_organizaciones'); const orgId = (orgs.match(/[0-9a-f-]{36}/) ?? [])[0];
    writeFileSync(DIR_D + 'mcp-respuestas.json', JSON.stringify({ orgs, panorama: await pedir('panorama_organizacion', { organizacion_id: orgId, organization_id: orgId }) }, null, 1)); await c.close();
  }
  await t.w(2500);
});
await t.paso('c13-revocar', async () => {
  await t.normal(); const rev = p.getByRole('button', { name: new RegExp('^Revocar ' + NOMBRE.replace(/[()]/g, '\\$&')) }).first();
  if (await siHay(t, rev, { titulo: 'Revocar', filas: [['Cuándo', 'Si ya no lo usa o alguien lo vio'], ['Efecto', 'El conector deja de funcionar']] }, { zoom: 1.4 })) {
    await t.w(1500); await t.normal(); await rev.click(); await t.w(1200); if (await p.getByRole('dialog').count()) await p.getByRole('button', { name: /^(Revocar|Confirmar)/ }).last().click(); await t.w(2500);
  }
});
await t.normal(); await t.fin(); await cerrar();
