import type { ServerResponse } from 'http';
import { TlsFixture, json, loopbackLookup, tlsAvailable, type Controlled, type Recorded } from '../../test/tls-fixture';
import type { AnalysisRequest, ProviderOutcome } from './provider';
import { GFW_ATTRIBUTION, GfwSatelliteProvider, TREE_COVER_LOSS_SQL } from './gfw';

// SAT-07 F5 · adaptador GFW contra **servidores controlados del propio equipo**. Ninguna prueba toca el servicio real; toda la evidencia es SINTÉTICA.
// Lo que se acredita es el contrato que el adaptador DECLARA usar (ruta, cabecera, cuerpo, sobre) y que lo no verificado no se interpreta ni se inventa.
const describeTls = tlsAvailable ? describe : describe.skip;
const KEY = 'clave-sintetica-gfw-0001';
const GEOM = { type: 'Polygon', coordinates: [[[-79.5, -1], [-79.49, -1], [-79.49, -0.99], [-79.5, -0.99], [-79.5, -1]]] };
const resultOf = (o: ProviderOutcome) => { if (o.kind !== 'RESULT') throw new Error(`Se esperaba RESULT y llegó ${o.kind} (${o.errorCode})`); return o.result; };

describeTls('SAT-07 F5 · adaptador GFW (servidor controlado; evidencia SINTÉTICA)', () => {
  let tls: TlsFixture;
  let srv: Controlled;
  let ajeno: Controlled;
  let ruta: (req: Recorded, res: ServerResponse) => void;
  const req = (over: Partial<AnalysisRequest> = {}): AnalysisRequest => ({
    operation: 'HISTORICAL_ANALYSIS', geometry: GEOM, geometryType: 'POLYGON', geometryHash: 'a'.repeat(64), periodStart: null, periodEnd: null, credential: KEY,
    allowedHosts: [`destino.prueba.local:${srv.port}`], ...over,
  });
  const adapter = (over: Record<string, unknown> = {}) => new GfwSatelliteProvider({ liveCalls: true, baseUrl: `https://destino.prueba.local:${srv.port}`, ca: tls.ca, lookup: loopbackLookup, timeoutMs: 4000, ...over } as never);

  beforeAll(async () => {
    tls = new TlsFixture();
    ajeno = await tls.listen((_r, res) => json(res, 200, { robado: true }));
    srv = await tls.listen((r, res) => ruta(r, res));
  });
  afterAll(async () => tls?.close());
  beforeEach(() => {
    srv.recibidas.length = 0; ajeno.recibidas.length = 0;
    ruta = (_r, res) => json(res, 200, { data: [{ fila: 'sin interpretar', valor: 1.5 }], status: 'success' });
  });

  it('sin el interruptor de llamadas reales no abre NINGUNA conexión', async () => {
    const o = await new GfwSatelliteProvider({ baseUrl: `https://destino.prueba.local:${srv.port}` }).analyze(req());
    expect(o).toMatchObject({ kind: 'LIVE_CALLS_DISABLED' });
    expect(srv.recibidas).toHaveLength(0);
  });

  it('usa el contrato declarado: POST query/json de latest, x-api-key y cuerpo { geometry, sql }; conserva las filas SIN interpretar y declara cobertura desconocida', async () => {
    const r = resultOf(await adapter().analyze(req()));
    expect(srv.recibidas).toHaveLength(1);
    const c = srv.recibidas[0];
    expect(c.method).toBe('POST');
    expect(c.url).toBe('/dataset/umd_tree_cover_loss/latest/query/json');
    expect(c.headers['x-api-key']).toBe(KEY);
    expect(c.headers.origin).toBeUndefined();                       // sin lista de dominios no se envía Origin
    expect(JSON.parse(c.body)).toEqual({ geometry: GEOM, sql: TREE_COVER_LOSS_SQL });
    expect(r.coverageStatus).toBe('UNKNOWN');                       // GFW no declara cobertura
    expect(r.coverageNote).toMatch(/NO equivale a cobertura completa/);
    expect(r.indicators).toMatchObject({ rows: [{ fila: 'sin interpretar', valor: 1.5 }], row_count: 1, requested_version: 'latest' });
    expect(r).toMatchObject({ dataset: 'umd_tree_cover_loss', datasetVersion: null, resolutionM: '30', confidence: null });
    expect(r.method).toMatch(/fecha del análisis = fecha de la consulta/);
    expect(r.limitations).toContain(GFW_ATTRIBUTION);               // CC BY 4.0: atribución
    expect(r.raw?.toString('utf8')).toContain('sin interpretar');
  });

  it('la cabecera Origin solo viaja si se configuró (clave con lista de dominios)', async () => {
    await adapter({ origin: 'terralink.example' }).analyze(req());
    expect(srv.recibidas[0].headers.origin).toBe('terralink.example');
  });

  it('puntos y operaciones no ofrecidas no salen del equipo; sin credencial no se envía nada', async () => {
    expect(await adapter().analyze(req({ geometryType: 'POINT', geometry: { type: 'Point', coordinates: [0, 0] } }))).toMatchObject({ kind: 'GEOMETRY_UNSUPPORTED', errorCode: 'GEOMETRY_POINT_NOT_SUPPORTED' });
    expect(await adapter().analyze(req({ operation: 'FOREST_COVER' }))).toMatchObject({ kind: 'GEOMETRY_UNSUPPORTED', errorCode: 'OPERATION_NOT_SUPPORTED' });
    expect(await adapter().analyze(req({ credential: null }))).toMatchObject({ kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_CREDENTIAL_MISSING' });
    expect(srv.recibidas).toHaveLength(0);
  });

  it('un destino fuera de la lista blanca se bloquea ANTES de enviar la clave o la geometría', async () => {
    const o = await adapter({ baseUrl: `https://destino.prueba.local:${ajeno.port}` }).analyze(req());
    expect(o.kind).toBe('EGRESS_BLOCKED');
    expect(ajeno.recibidas).toHaveLength(0);
  });

  it('errores del proveedor: 429 cupo, 401/403 credencial, 422 validación y respuesta fuera de contrato; ninguno produce resultado ni filtra la clave', async () => {
    ruta = (_r, res) => json(res, 429, { detail: 'x' });
    expect(await adapter().analyze(req())).toMatchObject({ kind: 'RATE_LIMITED' });
    ruta = (_r, res) => json(res, 403, { detail: 'x' });
    expect(await adapter().analyze(req())).toMatchObject({ kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_HTTP_403' });
    ruta = (_r, res) => json(res, 422, { detail: [{ loc: ['body', 'sql'], msg: 'campo desconocido', type: 'value_error' }] });
    const v = await adapter().analyze(req());
    expect(v).toMatchObject({ kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_HTTP_422' });
    expect(JSON.stringify(v)).not.toContain(KEY);
    expect(JSON.stringify(v)).not.toContain('campo desconocido');   // el texto del proveedor no se interpreta ni se copia
    ruta = (_r, res) => json(res, 200, { algo: 'distinto' });
    expect(await adapter().analyze(req())).toMatchObject({ kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_RESPONSE_OUT_OF_CONTRACT' });
    ruta = (_r, res) => { res.statusCode = 200; res.end('no es json'); };
    expect(await adapter().analyze(req())).toMatchObject({ kind: 'PROVIDER_ERROR', errorCode: 'PROVIDER_RESPONSE_OUT_OF_CONTRACT' });
  });

  it('una lista vacía de filas no se lee como «sin deforestación»: sigue UNKNOWN y lo dice', async () => {
    ruta = (_r, res) => json(res, 200, { data: [], status: 'success' });
    const r = resultOf(await adapter().analyze(req()));
    expect(r.coverageStatus).toBe('UNKNOWN');
    expect(r.indicators).toMatchObject({ rows: [], row_count: 0 });
    expect(r.coverageNote).toMatch(/ausencia de filas NO equivale/);
  });
});
