// Consulta del conector MCP para el video: token temporal de solo lectura (no se imprime) que se revoca al terminar.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { writeFileSync } from 'node:fs';
import { q, exige } from '../ejemplo-completo/comun.mjs';
const C = 'eudr.cooperativa', ORG = process.argv[2], LOT = process.argv[3];
const cr = exige(await q(C, 'POST', '/api/v1/me/access-tokens', { name: 'Consulta del video (temporal)', expires_in_days: 1 }), [200, 201], 'token');
const id = cr.id ?? cr.token_id ?? cr.access_token?.id;
try {
  const tr = new StdioClientTransport({ command: 'node', args: ['apps/mcp/dist/main.js'], env: { ...process.env, TERRA_LINK_TOKEN: cr.token, TERRA_LINK_API_URL: 'http://localhost:4000' }, stderr: 'ignore' });
  const c = new Client({ name: 'video-demo', version: '1.0.0' }); await c.connect(tr);
  const pedir = async (name, a) => (await c.callTool({ name, arguments: a })).content.map((x) => x.text).join('\n');
  const out = { simular: await pedir('simular_preparacion_lote', { organizacion_id: ORG, lote_id: LOT }), riesgo: await pedir('riesgo_lotes', { organizacion_id: ORG }), mi_trabajo: await pedir('mi_trabajo', { organizacion_id: ORG }) };
  writeFileSync('/tmp/claude-0/s/851102627085/scratchpad/video/mcp-respuestas-2.json', JSON.stringify(out, null, 1)); await c.close();
} finally { const r = await q(C, 'POST', `/api/v1/me/access-tokens/${id}/revoke`); console.log('revocado', r.s); }
