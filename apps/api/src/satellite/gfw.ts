import { EgressBlocked, requestExternal } from './egress';
import { outcomeFromError, outcomeFromStatus, type AnalysisRequest, type ProviderOutcome, type SatelliteProviderPort } from './provider';

// SAT-07 F5 · adaptador de **Global Forest Watch (Data API)**, segundo proveedor tras Whisp (sustituibilidad, RF-28).
//
// ALCANCE: adaptador de DESARROLLO, igual que Whisp en D-09 parte A. El registro lo mantiene `PROPOSED`: seleccionarlo, aceptar sus términos y contratar su clave son
// decisiones propias del propietario (D-09, D-14) y NO están tomadas. Las llamadas reales están apagadas por el mismo interruptor que Whisp (`liveCalls`); sin él `analyze` devuelve
// `LIVE_CALLS_DISABLED` sin resolver DNS ni abrir un socket.
//
// CONTRATO: `docs/decisiones/SAT-07-F5-CONTRATO-GFW-DATA-API.md` — OpenAPI de https://data-api.globalforestwatch.org/openapi.json, leído el 2026-12-16.
// Lo que SÍ está verificado y este adaptador usa: `POST /dataset/{dataset}/{version}/query/json`, cabecera `x-api-key`, cuerpo `{ geometry: {type, coordinates}, sql }`
// (esquema QueryRequestIn), versión `latest`, respuesta síncrona con sobre `{ data, status }`.
// Lo que NO está verificado y por eso NO se interpreta: la forma de cada fila de `data` (se conserva tal cual), los NOMBRES DE CAMPO del SQL (ver `TREE_COVER_LOSS_SQL`: deben
// confirmarse con `GET /dataset/umd_tree_cover_loss/latest/fields` antes del primer uso real), los límites numéricos de uso, la forma de los errores 401/403/429 y los términos.
// GFW no declara cobertura: `coverageStatus` es siempre UNKNOWN. Una respuesta 200 no prueba cobertura ni ausencia de deforestación.

export const GFW_CONTRACT = {
  consulted_at: '2026-12-16',
  source: 'https://data-api.globalforestwatch.org/openapi.json',
  default_base_url: 'https://data-api.globalforestwatch.org',
  default_host: 'data-api.globalforestwatch.org',
  dataset: 'umd_tree_cover_loss',
  version: 'latest',
  /** Metadatos del dataset (leídos 2026-12-16): resolución de 30 m, cobertura global de tierra, actualización anual, licencia CC BY 4.0. */
  resolution_m: '30',
} as const;

/**
 * SQL de pérdida anual de cobertura arbórea sobre la geometría enviada. LOS NOMBRES DE CAMPO NO ESTÁN VERIFICADOS contra `/fields` de la versión vigente: si el proveedor los
 * rechaza (422), el desenlace es PROVIDER_ERROR y no se interpreta. Antes del primer uso real, confirmarlos y, si cambian, publicar otra versión del adaptador.
 */
export const TREE_COVER_LOSS_SQL =
  'SELECT umd_tree_cover_loss__year, SUM(area__ha) AS area__ha FROM data WHERE umd_tree_cover_density_2000__threshold >= 30 GROUP BY umd_tree_cover_loss__year ORDER BY umd_tree_cover_loss__year';

export const GFW_ATTRIBUTION = 'Datos de Global Forest Watch (umd_tree_cover_loss; Hansen et al. 2013, Science 342, doi:10.1126/science.1244693), licencia CC BY 4.0: la atribución es obligatoria al usarlos o mostrarlos.';

export interface GfwOptions {
  /** Interruptor explícito: sin él no se abre ninguna conexión. Por omisión, **false**. */
  liveCalls?: boolean;
  baseUrl?: string;
  timeoutMs?: number;
  maxBytes?: number;
  /** Cabecera `Origin`: solo para una clave con lista de dominios (el contrato exige que coincida). No se envía si no se indica. */
  origin?: string;
  ca?: string | Buffer;
  lookup?: Parameters<typeof requestExternal>[0]['lookup'];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

export class GfwSatelliteProvider implements SatelliteProviderPort {
  readonly code = 'GFW';
  readonly kind = 'EXTERNAL_HTTP' as const;
  private readonly o: Required<Pick<GfwOptions, 'liveCalls' | 'baseUrl' | 'timeoutMs' | 'maxBytes'>> & GfwOptions;

  constructor(options: GfwOptions = {}) {
    this.o = { liveCalls: options.liveCalls === true, baseUrl: options.baseUrl ?? GFW_CONTRACT.default_base_url, timeoutMs: options.timeoutMs ?? 60_000, maxBytes: options.maxBytes ?? 8 * 1024 * 1024, ...options };
  }

  async analyze(req: AnalysisRequest): Promise<ProviderOutcome> {
    if (!this.o.liveCalls) {
      return { kind: 'LIVE_CALLS_DISABLED', errorCode: 'LIVE_CALLS_DISABLED', note: 'Las llamadas reales al proveedor están deshabilitadas por configuración. No se envió ninguna geometría.' };
    }
    if (req.operation !== 'HISTORICAL_ANALYSIS') {
      return { kind: 'GEOMETRY_UNSUPPORTED', errorCode: 'OPERATION_NOT_SUPPORTED', note: 'Este adaptador solo ofrece el análisis histórico de pérdida de cobertura arbórea.' };
    }
    // El contrato exige que el geostore sea Polygon o MultiPolygon; un punto no se envía.
    if (req.geometryType === 'POINT') {
      return { kind: 'GEOMETRY_UNSUPPORTED', errorCode: 'GEOMETRY_POINT_NOT_SUPPORTED', note: 'El proveedor analiza polígonos: un punto no se envía.' };
    }
    if (!req.credential) {
      return { kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_CREDENTIAL_MISSING', note: 'La organización no tiene credencial registrada para este proveedor: no se envía nada.' };
    }
    const secrets = [req.credential];
    try {
      const body = JSON.stringify({ geometry: req.geometry, sql: TREE_COVER_LOSS_SQL });
      // Consulta SÍNCRONA: no hay identificador reanudable. Si se pierde la respuesta no se sabe si el proveedor la procesó; se declara incierto y no se reenvía solo.
      await req.hooks?.onSubmitting();
      let res: Awaited<ReturnType<typeof requestExternal>>;
      try {
        res = await requestExternal({
          url: `${this.o.baseUrl}/dataset/${GFW_CONTRACT.dataset}/${GFW_CONTRACT.version}/query/json`,
          allowedHosts: req.allowedHosts, method: 'POST',
          headers: { accept: 'application/json', 'content-type': 'application/json', 'x-api-key': req.credential, ...(this.o.origin ? { origin: this.o.origin } : {}) },
          body, timeoutMs: this.o.timeoutMs, maxBytes: this.o.maxBytes, ca: this.o.ca, lookup: this.o.lookup,
        });
      } catch (err) {
        if (err instanceof EgressBlocked) throw err;
        return { kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_SUBMIT_UNCERTAIN', note: 'Se perdió la respuesta del proveedor: no se sabe si procesó la consulta. No se reenvía automáticamente; encarga una nueva si la necesitas.' };
      }
      await req.hooks?.onSubmitAnswered();
      const byStatus = outcomeFromStatus(res.status);
      if (byStatus) {
        if (res.status === 422) return { kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_HTTP_422', note: 'El proveedor rechazó la consulta por validación (esquema HTTPValidationError). No se interpreta; puede deberse a nombres de campo del SQL no verificados.' };
        return byStatus;
      }
      let parsed: unknown;
      try { parsed = JSON.parse(res.body.toString('utf8')); } catch { parsed = null; }
      // Único supuesto estructural: el sobre `{ data, status }` con `data` en forma de lista. Las filas se conservan SIN interpretar.
      if (!isObj(parsed) || !Array.isArray(parsed.data)) {
        return { kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_RESPONSE_OUT_OF_CONTRACT', note: 'La respuesta del proveedor no tiene el sobre { data: [...] } esperado: no se interpreta.' };
      }
      return {
        kind: 'RESULT',
        result: {
          dataset: GFW_CONTRACT.dataset,
          // La respuesta no informa la versión resuelta: se pidió `latest` y se deja nulo lo que el proveedor no declara.
          datasetVersion: null,
          // El proveedor no entrega fecha de procesamiento: la fecha del análisis es la de la CONSULTA, y así se rotula en `method`.
          analysisDate: new Date(),
          resolutionM: GFW_CONTRACT.resolution_m,
          method: `GFW Data API query/json (${GFW_CONTRACT.dataset}, versión pedida: ${GFW_CONTRACT.version}); fecha del análisis = fecha de la consulta; resolución según los metadatos del dataset`,
          coverageStatus: 'UNKNOWN',
          coverageNote: 'El proveedor no declara cobertura en su respuesta. La ausencia de filas NO equivale a cobertura completa ni a ausencia de deforestación: se conserva como desconocida.',
          confidence: null,
          limitations: `${GFW_ATTRIBUTION} Resultado de un proveedor externo: no es conclusión regulatoria. Las filas se conservan tal cual; el SQL usado figura en los indicadores.`,
          indicators: { rows: parsed.data, row_count: parsed.data.length, sql: TREE_COVER_LOSS_SQL, dataset: GFW_CONTRACT.dataset, requested_version: GFW_CONTRACT.version, status: parsed.status ?? null },
          raw: res.body,
        },
      };
    } catch (err) {
      return outcomeFromError(err, secrets);
    }
  }
}
