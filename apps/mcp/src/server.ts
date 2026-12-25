import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { TerraLinkApi, type Config, type Fetch } from './api-client.js';
import { registrarHerramientas } from './tools.js';

export const VERSION = '0.2.0';

const INSTRUCCIONES = [
  'Conector de SOLO LECTURA a Terra Link, plataforma de trazabilidad y debida diligencia del cacao de Ecuador.',
  'Ves exactamente lo que la cuenta del token ve en la web; los datos personales llegan minimizados (códigos en lugar de nombres, sin geometrías).',
  'Empieza por panorama_organizacion o mi_trabajo. Para «qué falta» usa brechas_expediente, simular_preparacion_lote y embarques (preflight).',
  'Distingue siempre lo desconocido o no evaluado de lo cumplido. READY es preparación interna, no presentación de DDS; un riesgo bajo o un certificado no prueban cumplimiento legal.',
  'No puedes modificar datos: para resolver algo, indica a la persona el enlace abrir_en_terra_link y quién puede hacerlo.',
].join(' ');

export function crearServidor(config: Config, fetchImpl?: Fetch): McpServer {
  const server = new McpServer({ name: 'terra-link', title: 'Terra Link (solo lectura)', version: VERSION }, { instructions: INSTRUCCIONES });
  registrarHerramientas(server, new TerraLinkApi(config, fetchImpl));

  server.registerPrompt('diagnostico_brechas', {
    title: 'Diagnóstico: qué tenemos y qué falta',
    description: 'Organiza la información disponible y lo que falta en una organización, priorizado y con responsables.',
    argsSchema: { organizacion_id: z.string().optional().describe('UUID de la organización (opcional si solo hay una).') },
  }, ({ organizacion_id }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: `Usa las herramientas de Terra Link${organizacion_id ? ` sobre la organización ${organizacion_id}` : ''}: empieza por panorama_organizacion. `
          + 'Luego, para cada expediente que no esté listo, consulta brechas_expediente. Entrega: (1) un resumen de lo que ya tenemos, '
          + '(2) una tabla de lo que falta con requisito, causa, quién puede resolverlo y el enlace, ordenada por prioridad, '
          + '(3) un gráfico simple de avance si hay indicadores. No inventes datos: lo desconocido se informa como desconocido.',
      },
    }],
  }));

  server.registerPrompt('preparar_embarque', {
    title: 'Preparar un embarque',
    description: 'Revisa qué bloquea el despacho de un embarque y de sus lotes.',
    argsSchema: { embarque_id: z.string().describe('UUID del embarque.'), organizacion_id: z.string().optional() },
  }, ({ embarque_id, organizacion_id }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: `Con Terra Link, consulta embarques con embarque_id ${embarque_id}${organizacion_id ? ` en la organización ${organizacion_id}` : ''}. `
          + 'Para cada lote incluido usa simular_preparacion_lote y riesgo_lotes. Resume qué comprobaciones del preflight faltan, '
          + 'qué requisito las bloquea y quién debe actuar, con los enlaces. No afirmes que el embarque cumple la EUDR.',
      },
    }],
  }));

  return server;
}
