// Asistente de IA por MCP: el responsable crea un token personal de SOLO LECTURA (en el video se difumina), el conector consulta Terra Link
// y al final el token se revoca. Las respuestas reales del conector se guardan FUERA del repositorio para el video; el token no se imprime.
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { writeFileSync } from 'node:fs';
const t = await toma('t11-mcp', 'eudr.cooperativa'); const { p, w, ctx } = t;
await ctx.addInitScript(() => { const s = document.createElement('style'); s.textContent = '#cta-ia-token,#cta-ia-config{filter:blur(7px)!important}'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s)); });
await p.goto(`${WEB}/cuenta`); await w(3500); await t.marca('cuenta');
const nombre = p.getByLabel('Nombre del token'); await t.ver(nombre, 2500); await t.marca('crear');
await t.escribir(nombre, 'Asistente de IA · demostración guiada');
await t.tocar(p.getByRole('button', { name: 'Crear token de solo lectura' })); await p.locator('#cta-ia-token').waitFor({ timeout: 20000 }); await w(1500);
const token = await p.locator('#cta-ia-token').inputValue();
await t.ver(p.getByText('Token creado: cópialo ahora'), 5000); await t.marca('token');
// Consulta real del conector MCP (stdio) con ese token
const tr = new StdioClientTransport({ command: 'node', args: ['apps/mcp/dist/main.js'], env: { ...process.env, TERRA_LINK_TOKEN: token, TERRA_LINK_API_URL: 'http://localhost:4000' }, stderr: 'ignore' });
const c = new Client({ name: 'video-demo', version: '1.0.0' }); await c.connect(tr);
const herramientas = (await c.listTools()).tools.map((x) => x.name);
const pedir = async (name, args = {}) => { try { const r = await c.callTool({ name, arguments: args }); return r.content.map((x) => x.text).join('\n'); } catch (e) { return 'ERROR ' + e.message; } };
const orgs = await pedir('listar_organizaciones'); const orgId = (orgs.match(/[0-9a-f-]{36}/) ?? [])[0];
const out = { herramientas, orgs, panorama: await pedir('panorama_organizacion', { organizacion_id: orgId, organization_id: orgId }),
  lotes: await pedir('listar_lotes', { organizacion_id: orgId, organization_id: orgId }) };
writeFileSync('/tmp/claude-0/s/851102627085/scratchpad/video/mcp-respuestas.json', JSON.stringify(out, null, 1)); await c.close();
await t.desliza(500); await w(3500); await t.marca('lista-tokens');
const rev = p.getByRole('button', { name: /^Revocar Asistente de IA · demostración guiada/ }).first();
await t.ver(rev, 1500); await t.marca('revocar'); await t.tocar(rev); await w(1500);
const conf = p.getByRole('button', { name: /^(Revocar|Confirmar)/ }).last(); if (await p.getByRole('dialog').count()) { await t.tocar(conf); }
await w(3500); await t.marca('revocado'); await t.desliza(300); await w(3000);
await t.fin(); await cerrar();
