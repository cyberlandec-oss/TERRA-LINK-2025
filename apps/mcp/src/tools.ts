import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { ApiError, type TerraLinkApi } from './api-client.js';
import { minimizar } from './minimize.js';

// Herramientas de la fase 1 (A-11 / D-55): SOLO LECTURA. Cada una llama a una ruta GET que el token `mcp:read`
// alcanza, minimiza los datos personales y añade el enlace a la pantalla de Terra Link donde se resuelve.
// Ninguna aprueba, concluye, adopta, marca READY ni despacha: eso exige revisión autorizada en la aplicación.

const MAX_ELEMENTOS = 50;

const AVISO = 'Datos de Terra Link minimizados (sin nombres, documentos, contactos ni geometrías exactas). '
  + 'Lo desconocido o no evaluado sigue siéndolo: no lo interpretes como cumplimiento. '
  + 'READY es preparación interna, no presentación oficial de DDS; un riesgo bajo no prueba conformidad legal.';

type Org = { id: string; name: string; organization_type?: string; status?: string; roles?: string[] };

/** Recorta listas largas para no saturar el contexto del modelo; deja constancia de cada recorte. */
export function recortar(valor: unknown, recortes: string[], ruta = '$', limite = MAX_ELEMENTOS): unknown {
  if (Array.isArray(valor)) {
    const lista = valor.length > limite ? valor.slice(0, limite) : valor;
    if (valor.length > limite) recortes.push(`${ruta}: se muestran ${limite} de ${valor.length}`);
    return lista.map((v, i) => recortar(v, recortes, `${ruta}[${i}]`, limite));
  }
  if (valor && typeof valor === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor)) out[k] = recortar(v, recortes, `${ruta}.${k}`, limite);
    return out;
  }
  return valor;
}

export function respuesta(datos: unknown, enlace: string | null, extra: Record<string, unknown> = {}): CallToolResult {
  const recortes: string[] = [];
  const cuerpo = {
    aviso: AVISO,
    ...(enlace ? { abrir_en_terra_link: enlace } : {}),
    ...extra,
    datos: recortar(minimizar(datos), recortes),
    ...(recortes.length ? { recortes } : {}),
  };
  return { content: [{ type: 'text', text: JSON.stringify(cuerpo, null, 2) }], structuredContent: cuerpo };
}

export function errorHerramienta(e: unknown): CallToolResult {
  const cuerpo = e instanceof ApiError
    ? { error: { estado_http: e.status, codigo: e.code, mensaje: e.message } }
    : { error: { codigo: 'MCP_INTERNAL', mensaje: 'Error inesperado del conector. Reintenta.' } };
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(cuerpo, null, 2) }] };
}

const uuid = z.string().uuid();
const orgArg = {
  organizacion_id: uuid.optional().describe('UUID de la organización. Si tu cuenta pertenece a una sola, puede omitirse. Usa listar_organizaciones para verlas.'),
};
const LECTURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

export function registrarHerramientas(server: McpServer, api: TerraLinkApi): void {
  const web = (ruta: string) => new URL(ruta, api.webUrl).toString();
  const org = (id: string) => `/api/v1/organizations/${id}`;
  const webOrg = (id: string, sub = '') => web(`/organizaciones/${id}${sub}`);

  async function organizacion(id?: string): Promise<string> {
    if (id) return id;
    const orgs = await api.get<Org[]>('/api/v1/organizations');
    if (orgs.length === 1) return orgs[0].id;
    throw new ApiError(400, 'ORGANIZATION_REQUIRED', orgs.length === 0
      ? 'Tu cuenta no pertenece a ninguna organización activa.'
      : `Tu cuenta pertenece a ${orgs.length} organizaciones: indica organizacion_id (usa listar_organizaciones).`);
  }

  const ejecutar = async (fn: () => Promise<CallToolResult>): Promise<CallToolResult> => {
    try { return await fn(); } catch (e) { return errorHerramienta(e); }
  };

  server.registerTool('quien_soy', {
    title: 'Quién soy en Terra Link',
    description: 'Cuenta conectada, sus organizaciones, roles y permisos efectivos. Útil para saber qué puede consultar el asistente.',
    annotations: LECTURA,
  }, () => ejecutar(async () => {
    const [yo, permisos] = await Promise.all([api.get('/api/v1/me'), api.get('/api/v1/me/permissions')]);
    return respuesta({ cuenta: yo, permisos }, web('/cuenta'));
  }));

  server.registerTool('listar_organizaciones', {
    title: 'Mis organizaciones',
    description: 'Organizaciones a las que pertenece la cuenta (id, nombre, tipo, estado y roles).',
    annotations: LECTURA,
  }, () => ejecutar(async () => respuesta(await api.get('/api/v1/organizations'), web('/organizaciones'))));

  server.registerTool('panorama_organizacion', {
    title: 'Panorama: qué tenemos y qué falta',
    description: 'Vista de conjunto de una organización en una sola consulta: pendientes de «Mi trabajo», indicadores, '
      + 'expedientes de debida diligencia y riesgo por lote. Punto de partida para organizar qué información hay y qué falta. '
      + 'Cada bloque que la cuenta no puede consultar se informa como no disponible, sin inventarlo.',
    inputSchema: orgArg,
    annotations: LECTURA,
  }, ({ organizacion_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    const bloque = async (ruta: string) => {
      try { return { disponible: true, datos: await api.get(ruta) }; } catch (e) {
        if (e instanceof ApiError && [403, 404].includes(e.status)) return { disponible: false, motivo: e.message, codigo: e.code };
        throw e;
      }
    };
    const [organizacionDatos, mi_trabajo, indicadores, expedientes, riesgo] = await Promise.all([
      api.get(org(id)),
      bloque(`${org(id)}/my-work`), bloque(`${org(id)}/reports/indicators`),
      bloque(`${org(id)}/dd-cases`), bloque(`${org(id)}/risk/lots`),
    ]);
    return respuesta({ organizacion: organizacionDatos, mi_trabajo, indicadores, expedientes, riesgo }, webOrg(id));
  }));

  server.registerTool('mi_trabajo', {
    title: 'Mi trabajo pendiente',
    description: 'Tareas reales pendientes de la cuenta en la organización (por rol y alcance), con prioridad, causa, '
      + 'acción y enlaces. Cada tarea desaparece cuando el dominio la resuelve.',
    inputSchema: orgArg,
    annotations: LECTURA,
  }, ({ organizacion_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    const datos = await api.get<{ tasks?: Array<{ items?: Array<{ href?: string }>; list_href?: string }> }>(`${org(id)}/my-work`);
    // Los enlaces de la API son relativos a la web: se vuelven absolutos para abrirlos desde el asistente.
    for (const t of datos.tasks ?? []) {
      if (t.list_href?.startsWith('/')) t.list_href = web(t.list_href);
      for (const i of t.items ?? []) if (i.href?.startsWith('/')) i.href = web(i.href);
    }
    return respuesta(datos, webOrg(id));
  }));

  server.registerTool('listar_lotes', {
    title: 'Lotes',
    description: 'Lotes de la organización con su estado, producto y cantidades (peso con unidad explícita).',
    inputSchema: orgArg,
    annotations: LECTURA,
  }, ({ organizacion_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/lots`), webOrg(id, '/lotes'));
  }));

  server.registerTool('ficha_lote', {
    title: 'Ficha de un lote',
    description: 'Detalle de un lote: origen (entregas, parcelas y productores por código), procesos, saldo, evidencias, '
      + 'riesgo y expediente según los permisos de la cuenta.',
    inputSchema: { ...orgArg, lote_id: uuid.describe('UUID del lote (de listar_lotes).') },
    annotations: LECTURA,
  }, ({ organizacion_id, lote_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/lots/${lote_id}`), webOrg(id, `/lotes/${lote_id}`));
  }));

  server.registerTool('listar_expedientes', {
    title: 'Expedientes de debida diligencia',
    description: 'Expedientes de debida diligencia (DD) de la organización con su estado de preparación.',
    inputSchema: orgArg,
    annotations: LECTURA,
  }, ({ organizacion_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/dd-cases`), webOrg(id, '/diligencia'));
  }));

  server.registerTool('brechas_expediente', {
    title: 'Qué falta en un expediente',
    description: 'Detalle de un expediente de debida diligencia con cada requisito, su estado y la guía de resolución '
      + '(qué falta, quién puede resolverlo y en qué pantalla). Orienta; no resuelve ni simula requisitos.',
    inputSchema: { ...orgArg, expediente_id: uuid.describe('UUID del expediente (de listar_expedientes).') },
    annotations: LECTURA,
  }, ({ organizacion_id, expediente_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/dd-cases/${expediente_id}`), webOrg(id, `/diligencia/${expediente_id}`));
  }));

  server.registerTool('simular_preparacion_lote', {
    title: 'Simular la preparación de un lote',
    description: 'Simulación de solo lectura: estado real del lote, qué lo bloquea y qué seguiría bloqueado si se '
      + 'resolvieran los requisitos indicados. No guarda nada ni cambia el estado.',
    inputSchema: {
      ...orgArg,
      lote_id: uuid.describe('UUID del lote.'),
      suponer_resueltos: z.array(z.string().regex(/^[A-Z0-9_]{1,64}$/)).max(30).optional()
        .describe('Códigos de requisito que se suponen resueltos en el escenario hipotético.'),
    },
    annotations: LECTURA,
  }, ({ organizacion_id, lote_id, suponer_resueltos }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/simulations/lots/${lote_id}`, { assume: (suponer_resueltos ?? []).join(',') }), webOrg(id, '/simulacion'));
  }));

  server.registerTool('riesgo_lotes', {
    title: 'Riesgo por lote',
    description: 'Evaluaciones de riesgo vigentes por lote, o el detalle explicable (factores y causas) de un lote si se indica lote_id. '
      + 'Un riesgo bajo no prueba conformidad legal; los datos faltantes no son riesgo cero.',
    inputSchema: { ...orgArg, lote_id: uuid.optional().describe('UUID del lote para ver el detalle.') },
    annotations: LECTURA,
  }, ({ organizacion_id, lote_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return lote_id
      ? respuesta(await api.get(`${org(id)}/risk/lots/${lote_id}`), webOrg(id, `/riesgo/${lote_id}`))
      : respuesta(await api.get(`${org(id)}/risk/lots`), webOrg(id, '/riesgo'));
  }));

  server.registerTool('embarques', {
    title: 'Embarques',
    description: 'Embarques de la organización, o el detalle de uno con su preflight (comprobaciones que faltan antes de despachar) si se indica embarque_id.',
    inputSchema: { ...orgArg, embarque_id: uuid.optional().describe('UUID del embarque para ver detalle y preflight.') },
    annotations: LECTURA,
  }, ({ organizacion_id, embarque_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    if (!embarque_id) return respuesta(await api.get(`${org(id)}/shipments`), webOrg(id, '/embarques'));
    const [detalle, preflight] = await Promise.all([
      api.get(`${org(id)}/shipments/${embarque_id}`), api.get(`${org(id)}/shipments/${embarque_id}/preflight`),
    ]);
    return respuesta({ detalle, preflight }, webOrg(id, `/embarques/${embarque_id}`));
  }));

  server.registerTool('indicadores', {
    title: 'Indicadores',
    description: 'Indicadores de la organización con denominador explícito y cobertura (p. ej. % de kg con origen identificado). '
      + 'Opcionalmente para un período de fechas civiles (inclusivo).',
    inputSchema: {
      ...orgArg,
      desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Fecha inicial AAAA-MM-DD.'),
      hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Fecha final AAAA-MM-DD.'),
    },
    annotations: LECTURA,
  }, ({ organizacion_id, desde, hasta }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/reports/indicators`, { from: desde, to: hasta }), webOrg(id, '/indicadores'));
  }));

  server.registerTool('parcelas', {
    title: 'Parcelas',
    description: 'Parcelas por código con estado, cultivo, superficie declarada/calculada y si tienen ubicación registrada '
      + '(sin coordenadas). Filtra con sin_ubicacion=true para ver las que aún no tienen punto ni polígono.',
    inputSchema: {
      ...orgArg,
      sin_ubicacion: z.boolean().optional().describe('true: solo parcelas sin geometría; false: solo con geometría.'),
      buscar: z.string().max(100).optional().describe('Texto a buscar (código o nombre de la parcela).'),
      limite: z.number().int().min(1).max(100).optional(),
    },
    annotations: LECTURA,
  }, ({ organizacion_id, sin_ubicacion, buscar, limite }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    const geometry = sin_ubicacion === undefined ? undefined : sin_ubicacion ? 'WITHOUT' : 'WITH';
    return respuesta(await api.get(`${org(id)}/plots`, { geometry, q: buscar, limit: limite }), webOrg(id, '/parcelas'));
  }));

  server.registerTool('resumen_productores', {
    title: 'Resumen de productores',
    description: 'Totales agregados de productores de la organización (sin identidad de personas).',
    inputSchema: orgArg,
    annotations: LECTURA,
  }, ({ organizacion_id }) => ejecutar(async () => {
    const id = await organizacion(organizacion_id);
    return respuesta(await api.get(`${org(id)}/producers/summary`), webOrg(id, '/productores'));
  }));
}

export const NOMBRES_HERRAMIENTAS = [
  'quien_soy', 'listar_organizaciones', 'panorama_organizacion', 'mi_trabajo', 'listar_lotes', 'ficha_lote',
  'listar_expedientes', 'brechas_expediente', 'simular_preparacion_lote', 'riesgo_lotes', 'embarques', 'indicadores',
  'parcelas', 'resumen_productores',
] as const;
