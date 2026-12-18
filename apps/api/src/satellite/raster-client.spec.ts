import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import { analyzeRaster, type RasterAnalysisRequest } from './raster-client';

// SAT-08 F2: el cliente habla solo con el analizador interno fijo, traduce sus errores a códigos de Terra Link y rechaza respuestas con otra forma. Servidor de prueba local: sin ráster real.
describe('analyzeRaster', () => {
  let server: Server;
  let url: string;
  let answer: { status: number; body: unknown } = { status: 200, body: {} };
  let received: { path?: string; body?: string } = {};
  const req: RasterAnalysisRequest = { geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] }, edge_rule: 'center', loss: { tile_refs: ['hansen/00N_080W_lossyear.tif'], year_base: 2000, from_year: 2021 } };
  const ok = { schema: 'tl-raster-analysis/1', edge_rule: 'center', tiles: ['x.tif'], pixel_size_deg: [0.00025, 0.00025], pixels_in_polygon: 10, pixels_nodata: 0, polygon_area_ha_from_pixels: 1, polygon_area_ha_exact: 1, loss_by_year: { '2021': { pixels: 1, ha: 0.07 } },
    loss_from_year: 2021, loss_ha_from_year: 0.07, loss_ha_on_baseline_forest_from_year: null, baseline: null, method: 'm', limits: ['l'] };

  beforeAll(async () => {
    server = createServer((rq, rs) => {
      const chunks: Buffer[] = [];
      rq.on('data', (c) => chunks.push(c));
      rq.on('end', () => { received = { path: rq.url, body: Buffer.concat(chunks).toString() }; rs.writeHead(answer.status, { 'content-type': 'application/json' }); rs.end(JSON.stringify(answer.body)); });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('envía la petición completa a /analyze del servicio fijo y devuelve el resultado sin interpretarlo', async () => {
    answer = { status: 200, body: ok };
    const r = await analyzeRaster(req, { RASTER_ANALYZER_URL: url } as NodeJS.ProcessEnv);
    expect(received.path).toBe('/analyze');
    expect(JSON.parse(received.body!)).toMatchObject({ edge_rule: 'center', loss: { year_base: 2000, from_year: 2021 } });
    expect(r.loss_by_year['2021'].pixels).toBe(1);
    expect(r.baseline).toBeNull();
  });

  it('traduce el error del servicio a su código (422) y no deja pasar códigos con forma libre', async () => {
    answer = { status: 422, body: { error: 'GEOMETRY_OUTSIDE_TILES' } };
    await expect(analyzeRaster(req, { RASTER_ANALYZER_URL: url } as NodeJS.ProcessEnv)).rejects.toMatchObject({ status: 422, code: 'GEOMETRY_OUTSIDE_TILES' });
    answer = { status: 422, body: { error: 'texto libre con espacios' } };
    await expect(analyzeRaster(req, { RASTER_ANALYZER_URL: url } as NodeJS.ProcessEnv)).rejects.toMatchObject({ status: 422, code: 'ANALYZER_FAILED' });
  });

  it('rechaza una respuesta con otra forma y avisa si el servicio no responde', async () => {
    answer = { status: 200, body: { schema: 'otro/1', loss_by_year: {} } };
    await expect(analyzeRaster(req, { RASTER_ANALYZER_URL: url } as NodeJS.ProcessEnv)).rejects.toMatchObject({ status: 503, code: 'RASTER_ANALYZER_INVALID_RESPONSE' });
    await expect(analyzeRaster(req, { RASTER_ANALYZER_URL: 'http://127.0.0.1:1' } as NodeJS.ProcessEnv)).rejects.toMatchObject({ status: 503, code: 'RASTER_ANALYZER_UNAVAILABLE' });
  });
});
