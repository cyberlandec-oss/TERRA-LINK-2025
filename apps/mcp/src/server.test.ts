import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { Config } from './api-client.js';
import { crearServidor } from './server.js';
import { NOMBRES_HERRAMIENTAS } from './tools.js';

const TOKEN = `tlp_${'b'.repeat(43)}`;
const ORG = '11111111-1111-4111-8111-111111111111';
const LOTE = '22222222-2222-4222-8222-222222222222';
const config: Config = { apiUrl: new URL('http://localhost:4000'), webUrl: new URL('http://localhost:3000'), token: TOKEN, timeoutMs: 5000 };

// API simulada: solo para probar el protocolo y la forma de las respuestas. La prueba contra la API real está en e2e.
function apiSimulada(rutas: Record<string, { status?: number; body: unknown }>) {
  const llamadas: string[] = [];
  const f = async (u: URL) => {
    llamadas.push(`${u.pathname}${u.search}`);
    const r = rutas[u.pathname] ?? { status: 404, body: { error: { code: 'NOT_FOUND', message: 'No existe' } } };
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  };
  return { f: f as unknown as typeof fetch, llamadas };
}

async function conectar(rutas: Record<string, { status?: number; body: unknown }>) {
  const api = apiSimulada(rutas);
  const server = crearServidor(config, api.f);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'prueba', version: '1' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, llamadas: api.llamadas };
}

const texto = (r: unknown) => JSON.parse((r as { content: Array<{ text: string }> }).content[0].text);

describe('servidor MCP (protocolo)', () => {
  it('expone exactamente las herramientas de lectura, todas anotadas como solo lectura', async () => {
    const { client } = await conectar({});
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...NOMBRES_HERRAMIENTAS].sort());
    for (const t of tools) {
      expect([t.name, t.annotations?.readOnlyHint, t.annotations?.destructiveHint]).toEqual([t.name, true, false]);
    }
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual(['diagnostico_brechas', 'preparar_embarque']);
  });

  it('organización única por omisión, datos minimizados y enlace absoluto a la web', async () => {
    const { client, llamadas } = await conectar({
      '/api/v1/organizations': { body: [{ id: ORG, name: 'Asociación A' }] },
      [`/api/v1/organizations/${ORG}/my-work`]: { body: { tasks: [{ code: 'PLOT_WITHOUT_LOCATION', count: 1, list_href: `/organizaciones/${ORG}/parcelas`, items: [{ id: 'x', label: 'P-1', href: `/organizaciones/${ORG}/parcelas/x`, producer_name: 'María Quispe' }] }] } },
    });
    const r = await client.callTool({ name: 'mi_trabajo', arguments: {} });
    expect(r.isError).toBeFalsy();
    const cuerpo = texto(r);
    expect(cuerpo.abrir_en_terra_link).toBe(`http://localhost:3000/organizaciones/${ORG}`);
    expect(cuerpo.datos.tasks[0].items[0].href).toBe(`http://localhost:3000/organizaciones/${ORG}/parcelas/x`);
    expect(cuerpo.datos.tasks[0].list_href).toBe(`http://localhost:3000/organizaciones/${ORG}/parcelas`);
    expect(JSON.stringify(cuerpo)).not.toContain('María');
    expect(cuerpo.aviso).toMatch(/no presentación oficial de DDS/);
    expect(llamadas).toEqual(['/api/v1/organizations', `/api/v1/organizations/${ORG}/my-work`]);
  });

  it('varias organizaciones sin indicar cuál: error claro, sin elegir por la persona', async () => {
    const { client } = await conectar({ '/api/v1/organizations': { body: [{ id: ORG, name: 'A' }, { id: LOTE, name: 'B' }] } });
    const r = await client.callTool({ name: 'listar_lotes', arguments: {} });
    expect(r.isError).toBe(true);
    expect(texto(r).error.codigo).toBe('ORGANIZATION_REQUIRED');
  });

  it('valida argumentos (UUID, códigos de requisito) antes de llamar a la API', async () => {
    const { client, llamadas } = await conectar({});
    const r = await client.callTool({ name: 'ficha_lote', arguments: { organizacion_id: ORG, lote_id: '../../admin' } });
    expect(r.isError).toBe(true);
    const r2 = await client.callTool({ name: 'simular_preparacion_lote', arguments: { organizacion_id: ORG, lote_id: LOTE, suponer_resueltos: ['x;DROP'] } });
    expect(r2.isError).toBe(true);
    expect(llamadas).toEqual([]);
  });

  it('una negativa de la API llega como error de herramienta con su código', async () => {
    const { client } = await conectar({ [`/api/v1/organizations/${ORG}/lots/${LOTE}`]: { status: 404, body: { error: { code: 'NOT_FOUND', message: 'El recurso no existe o no está disponible para ti.' } } } });
    const r = await client.callTool({ name: 'ficha_lote', arguments: { organizacion_id: ORG, lote_id: LOTE } });
    expect(r.isError).toBe(true);
    expect(texto(r).error).toMatchObject({ estado_http: 404, codigo: 'NOT_FOUND' });
  });

  it('panorama: un bloque sin permiso se informa como no disponible y el resto se entrega', async () => {
    const { client } = await conectar({
      [`/api/v1/organizations/${ORG}`]: { body: { id: ORG, name: 'A' } },
      [`/api/v1/organizations/${ORG}/my-work`]: { body: { tasks: [] } },
      [`/api/v1/organizations/${ORG}/reports/indicators`]: { status: 403, body: { error: { code: 'PERMISSION_DENIED', message: 'No tienes permiso' } } },
      [`/api/v1/organizations/${ORG}/dd-cases`]: { body: [] },
      [`/api/v1/organizations/${ORG}/risk/lots`]: { body: [] },
    });
    const r = await client.callTool({ name: 'panorama_organizacion', arguments: { organizacion_id: ORG } });
    expect(r.isError).toBeFalsy();
    const d = texto(r).datos;
    expect(d.indicadores).toMatchObject({ disponible: false, codigo: 'PERMISSION_DENIED' });
    expect(d.mi_trabajo).toEqual({ disponible: true, datos: { tasks: [] } });
  });

  it('recorta listas largas y lo declara', async () => {
    const lotes = Array.from({ length: 120 }, (_, i) => ({ id: `${i}`, code: `L-${i}` }));
    const { client } = await conectar({ [`/api/v1/organizations/${ORG}/lots`]: { body: lotes } });
    const cuerpo = texto(await client.callTool({ name: 'listar_lotes', arguments: { organizacion_id: ORG } }));
    expect(cuerpo.datos).toHaveLength(50);
    expect(cuerpo.recortes).toEqual(['$: se muestran 50 de 120']);
  });
});
