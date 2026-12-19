import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { PASSWORD, describeDb, setupHarness } from './helpers';

// SAT-08 F4 (PostgreSQL/PostGIS reales; el analizador se SUSTITUYE por un servidor local que registra lo que recibe): análisis propio de una versión de parcela contra ráster abierto.
// Se comprueba lo decidido: regla de borde `fraction` por defecto, buffer ETIQUETADO para puntos, alcance Ecuador continental, rol CROSS_CHECK sin tocar a Whisp, aislamiento por organización,
// idempotencia, registros append-only que se sustituyen y ninguna geometría en la vista.
type AnalyzerReq = { edge_rule: string; loss: { from_year: number }; baseline: { fraction_min: number } };

describeDb('SAT-08 F4 análisis propio sobre ráster', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = '';
  let plotPoly = ''; let plotPt = ''; let plotPtNoArea = ''; let plotPtBig = ''; let plotOut = ''; let plotNoGeo = ''; let plotNoVersion = '';
  const ADMIN = 'admin-f4@test.local';
  const OTHER = 'admin-f4b@test.local';
  const SUPER = 'super-f4@test.local';
  const AUD = 'auditor-f4@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const org = () => `/api/v1/organizations/${orgA}`;
  const caja = (x0: number, y0: number, x1: number, y1: number) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });

  // Analizador de prueba: responde con un resultado fijo y guarda cada petición.
  let server: Server; let received: Array<Record<string, unknown>> = []; let answer: (req: AnalyzerReq) => { status: number; body: unknown };
  const result = (req: AnalyzerReq, over: Record<string, unknown> = {}) => ({ status: 200, body: { schema: 'tl-raster-analysis/1', edge_rule: req.edge_rule, tiles: ['t.tif'], pixel_size_deg: [0.00025, 0.00025], pixels_in_polygon: 1600, pixels_nodata: 0,
    polygon_area_ha_from_pixels: 123.6, polygon_area_ha_exact: 123.1, loss_by_year: { '2021': { pixels: 10, ha: 0.8, pixels_on_baseline_forest: 4, ha_on_baseline_forest: 0.3, pixels_on_baseline_forest_min: 2, ha_on_baseline_forest_min: 0.15 } },
    loss_from_year: req.loss.from_year, loss_ha_from_year: req.edge_rule === 'all_touched' ? 1.1 : 0.8, loss_ha_on_baseline_forest_from_year: 0.3, loss_ha_on_baseline_forest_min_from_year: 0.15,
    baseline: { forest_values: [1], tiles: ['b.tif'], grid_ratio: 3, forest_pixels_in_polygon: 50, fraction_min: req.baseline.fraction_min }, method: 'm', limits: ['l'], ...over } });
  const ask = (plot: string, body: Record<string, unknown> = {}, actor = ADMIN) => http().post(`${org()}/plots/${plot}/raster-analyses`).set(as(actor)).send({ operation_id: randomUUID(), ...body });

  async function join(o: string, email: string, role: string) {
    const inv = await http().post(`/api/v1/organizations/${o}/invitations`).set(as(ADMIN)).send({ email, role_code: role }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'P', last_name: email, password: PASSWORD }).expect(200);
    await h.login(email);
  }

  beforeAll(async () => {
    server = createServer((rq, rs) => {
      const chunks: Buffer[] = [];
      rq.on('data', (c) => chunks.push(c));
      rq.on('end', () => { const req = JSON.parse(Buffer.concat(chunks).toString()); received.push(req); const a = answer(req); rs.writeHead(a.status, { 'content-type': 'application/json' }); rs.end(JSON.stringify(a.body)); });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.RASTER_ANALYZER_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    answer = (req) => result(req);

    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN');
    await h.user(ADMIN);
    await h.user(OTHER);
    const mk = async (name: string, admin: string) => (await http().post('/api/v1/organizations').set(as(SUPER)).send({ name, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id;
    orgA = await mk('Coop F4 A', ADMIN);
    await mk('Coop F4 B', OTHER);
    await join(orgA, AUD, 'AUDITOR');
    const producer = (await http().post(`${org()}/producers`).set(as(ADMIN)).send({ producer_code: 'P-F4', legal_name: 'Finca F4' }).expect(201)).body.id;
    const mkPlot = async (code: string, version: Record<string, unknown> | null) => {
      const id = (await http().post(`${org()}/plots`).set(as(ADMIN)).send({ producer_id: producer, plot_code: code, crop: 'Cacao' }).expect(201)).body.id;
      if (version) await http().post(`${org()}/plots/${id}/geometry-versions`).set(as(ADMIN)).send({ expected_version: 1, survey_method: 'MANUAL_COORDINATES', ...version }).expect(201);
      return id as string;
    };
    plotPoly = await mkPlot('POLI', { geometry: caja(-79.5, -1, -79.49, -0.99) });
    plotPt = await mkPlot('PUNTO', { geometry: { type: 'Point', coordinates: [-79.5, -0.9] }, area_declared_ha: 1.5 });
    plotPtNoArea = await mkPlot('PUNTO-SIN-AREA', { geometry: { type: 'Point', coordinates: [-79.51, -0.9] } });
    plotPtBig = await mkPlot('PUNTO-GRANDE', { geometry: { type: 'Point', coordinates: [-79.52, -0.9] }, area_declared_ha: 5 });
    plotOut = await mkPlot('GALAPAGOS', { geometry: caja(-90.4, -0.6, -90.39, -0.59) });
    plotNoGeo = await mkPlot('SIN-GEO', { area_declared_ha: 2.5, survey_method: 'DECLARED' });
    plotNoVersion = await mkPlot('SIN-VERSION', null);
    // Productos y teselas de PRUEBA (el registro real se hizo en F3); cubren Ecuador continental.
    const prod = async (dataset_key: string, layer: string, resolution_m: number) => (await http().post('/api/v1/platform/satellite/raster-products').set(as(SUPER)).send({
      operation_id: randomUUID(), dataset_key, dataset_name: `${dataset_key} (PRUEBA)`, product_version: 'TEST-v1', layer, value_encoding: { '1': 'valor de prueba' }, period_start: '2000-01-01', period_end: '2024-12-31',
      resolution_m, source_url: 'https://example.org/ficha-de-prueba', license: 'Licencia de prueba', attribution: 'Atribución de prueba', source_note: 'Producto de PRUEBA para el análisis F4.' }).expect(201)).body.product.id as string;
    for (const [k, l, r, dir] of [['HANSEN_GFC', 'lossyear', 30, 'hansen'], ['JRC_GFC2020', 'forest2020', 10, 'jrc']] as const) {
      const id = await prod(k, l, r);
      await http().post('/api/v1/platform/satellite/raster-tiles').set(as(SUPER)).send({ operation_id: randomUUID(), product_id: id, tile_key: '00N_080W', bounds_geojson: caja(-80, -10, -70, 0), crs: 'EPSG:4326',
        file_sha256: (dir === 'hansen' ? 'a' : 'b').repeat(64), size_bytes: 1000, storage_ref: `${dir}/prueba.tif` }).expect(201);
    }
  });
  afterAll(async () => { delete process.env.RASTER_ANALYZER_URL; await new Promise<void>((r) => server.close(() => r())); await h?.close(); });
  beforeEach(() => { received = []; answer = (req) => result(req); });

  it('sin seleccionar TL_RASTER (verificación cruzada) no se encarga nada: 409 y el analizador no se llama', async () => {
    expect((await ask(plotPoly).expect(409)).body.error.code).toBe('SATELLITE_PROVIDER_NOT_SELECTED');
    expect(received).toHaveLength(0);
  });

  it('un SELECTED por rol: TL_RASTER se selecciona como CROSS_CHECK sin tocar a Whisp, y un segundo SELECTED del mismo rol lo impide la base', async () => {
    const superId = (await sql<{ id: string }>`SELECT id FROM users WHERE email = ${SUPER}`.execute(h.db)).rows[0]?.id ?? (await sql<{ id: string }>`SELECT id FROM users ORDER BY created_at LIMIT 1`.execute(h.db)).rows[0].id;
    await sql`UPDATE satellite_providers SET selection_status = 'SELECTED', selected_by = ${superId}, decision_reference = 'SAT-08 F4 D4 (PRUEBA)' WHERE code = 'TL_RASTER'`.execute(h.db);
    expect((await sql<{ role: string }>`SELECT role FROM satellite_providers WHERE code = 'TL_RASTER'`.execute(h.db)).rows[0].role).toBe('CROSS_CHECK');
    // La vista de proveedores sigue informando el estado de Whisp (PRIMARY), no el de TL_RASTER.
    const prov = (await http().get(`${org()}/satellite/providers`).set(as(ADMIN)).expect(200)).body;
    expect(prov.selection.provider_code).toBe('WHISP');
    expect(prov.providers.find((p: { code: string }) => p.code === 'TL_RASTER')).toMatchObject({ role: 'CROSS_CHECK', selection_status: 'SELECTED' });
    // Otro proveedor CROSS_CHECK seleccionado choca con el índice por rol.
    await expect(sql`UPDATE satellite_providers SET role = 'CROSS_CHECK', selection_status = 'SELECTED', selected_by = ${superId}, decision_reference = 'x' WHERE code = 'GFW'`.execute(h.db)).rejects.toThrow();
    // Un proveedor local no puede ser PRIMARY.
    await expect(sql`UPDATE satellite_providers SET role = 'PRIMARY' WHERE code = 'TL_RASTER'`.execute(h.db)).rejects.toThrow();
  });

  it('polígono: `fraction` por defecto, cota precautoria con all_touched, parámetros, teselas con SHA-256 y límites; la vista no trae geometría', async () => {
    const r = (await ask(plotPoly).expect(201)).body;
    expect(r.replayed).toBe(false);
    const a = r.analysis;
    expect(a).toMatchObject({ status: 'COMPLETED', geometry_mode: 'POLYGON', edge_rule_requested: 'fraction', edge_rule_applied: 'fraction', role: 'CROSS_CHECK', applies_to_current_version: true, supersedes_id: null });
    expect(a.parameters).toMatchObject({ from_year: 2021, forest_fraction_min: 0.5, rule_set: 'tl-raster-f4/1' });
    expect(a.parameters.forest_definition).toMatch(/NO verificables/);
    expect(a.result.summary).toMatchObject({ loss_ha_from_year: 0.8, loss_ha_on_baseline_forest_min_from_year: 0.15, edge_rule_applied: 'fraction' });
    expect(a.result.precautionary_upper_bound).toMatchObject({ edge_rule: 'all_touched', loss_ha_from_year: 1.1 });
    expect(a.tiles.map((t: { role: string; file_sha256: string }) => [t.role, t.file_sha256[0]])).toEqual([['loss', 'a'], ['baseline', 'b']]);
    expect(a.result_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.limits.join(' ')).toMatch(/no una conclusión/);
    expect(a.limits.join(' ')).toMatch(/cacaotal con sombra/);
    expect(JSON.stringify(a)).not.toMatch(/"coordinates"/);
    // Dos llamadas: la regla pedida y la cota con all_touched; año y umbral explícitos hacia el analizador.
    expect(received.map((q) => q.edge_rule)).toEqual(['fraction', 'all_touched']);
    expect(received[0]).toMatchObject({ loss: { year_base: 2000, from_year: 2021, tile_refs: ['hansen/prueba.tif'] }, baseline: { forest_values: [1], fraction_min: 0.5, tile_refs: ['jrc/prueba.tif'] } });
  });

  it('idempotencia: repetir la operación devuelve el mismo registro; reutilizarla en otra parcela es 409; un nuevo análisis sustituye al anterior', async () => {
    const op = randomUUID();
    const first = (await ask(plotPoly, { operation_id: op, from_year: 2022, forest_fraction_min: 0.3 }).expect(201)).body.analysis;
    expect(first.parameters).toMatchObject({ from_year: 2022, forest_fraction_min: 0.3 });
    const before = received.length;
    const again = (await ask(plotPoly, { operation_id: op }).expect(201)).body;
    expect(again).toMatchObject({ replayed: true, analysis: { id: first.id } });
    expect(received).toHaveLength(before);
    expect((await ask(plotPt, { operation_id: op }).expect(409)).body.error.code).toBe('OPERATION_ID_REUSED');
    const next = (await ask(plotPoly).expect(201)).body.analysis;
    expect(next.supersedes_id).toBe(first.id);
    const lista = (await http().get(`${org()}/plots/${plotPoly}/raster-analyses`).set(as(ADMIN)).expect(200)).body;
    expect(lista.items[0].id).toBe(next.id);
    expect(lista.items.length).toBeGreaterThanOrEqual(3);
  });

  it('punto con área declarada: buffer ETIQUETADO con r=√(A/π) (1,5 ha → 69,1 m); el analizador recibe un polígono y la parcela conserva su punto', async () => {
    const a = (await ask(plotPt).expect(201)).body.analysis;
    expect(a).toMatchObject({ status: 'COMPLETED', geometry_mode: 'POINT_BUFFER', buffer_basis: 'DECLARED_AREA' });
    expect(a.buffer_radius_m).toBeCloseTo(69.1, 1);
    expect(a.limits.join(' ')).toMatch(/buffer ESTIMADO/);
    expect((received[0].geometry as { type: string }).type).toBe('Polygon');
    expect((await sql<{ t: string }>`SELECT geometry_type AS t FROM plot_versions WHERE plot_id = ${plotPt} ORDER BY version_number DESC LIMIT 1`.execute(h.db)).rows[0].t).toBe('POINT');
  });

  it('punto sin área: buffer del tope de 4 ha (112,84 m); punto con más de 4 ha no es analizable y no llama al analizador', async () => {
    const a = (await ask(plotPtNoArea).expect(201)).body.analysis;
    expect(a).toMatchObject({ geometry_mode: 'POINT_BUFFER', buffer_basis: 'MAX_4_HA' });
    expect(a.buffer_radius_m).toBeCloseTo(112.84, 2);
    received = [];
    const big = (await ask(plotPtBig).expect(201)).body.analysis;
    expect(big).toMatchObject({ status: 'NOT_ANALYZABLE', reason_code: 'POINT_AREA_OVER_4HA', result: null });
    expect(received).toHaveLength(0);
  });

  it('fuera de Ecuador continental (Galápagos) → OUT_OF_SCOPE; sin geometría → NOT_ANALYZABLE; ninguno llama al analizador', async () => {
    expect((await ask(plotOut).expect(201)).body.analysis).toMatchObject({ status: 'OUT_OF_SCOPE', reason_code: 'OUTSIDE_ECUADOR_CONTINENTAL', result: null });
    expect((await ask(plotNoGeo).expect(201)).body.analysis).toMatchObject({ status: 'NOT_ANALYZABLE', reason_code: 'GEOMETRY_MISSING' });
    expect((await ask(plotNoVersion).expect(422)).body.error.code).toBe('PLOT_HAS_NO_VERSION');
    expect(received).toHaveLength(0);
  });

  it('errores del analizador: ventana grande → respaldo DECLARADO a center; geometría fuera de teselas → NOT_ANALYZABLE; otro fallo → error sin registro', async () => {
    answer = (req) => req.edge_rule === 'fraction' ? { status: 422, body: { error: 'WINDOW_TOO_LARGE_FOR_FRACTION' } } : result(req);
    const a = (await ask(plotPoly).expect(201)).body.analysis;
    expect(a).toMatchObject({ status: 'COMPLETED', edge_rule_requested: 'fraction', edge_rule_applied: 'center' });
    expect(a.limits.join(' ')).toMatch(/se aplicó center/);
    answer = () => ({ status: 422, body: { error: 'GEOMETRY_OUTSIDE_TILES' } });
    expect((await ask(plotPoly).expect(201)).body.analysis).toMatchObject({ status: 'NOT_ANALYZABLE', reason_code: 'GEOMETRY_OUTSIDE_TILES' });
    answer = () => ({ status: 422, body: { error: 'ANALYZER_FAILED' } });
    const op = randomUUID();
    await ask(plotPoly, { operation_id: op }).expect(422);
    expect((await sql<{ n: string }>`SELECT count(*) AS n FROM satellite_raster_analyses WHERE operation_id = ${op}`.execute(h.db)).rows[0].n).toBe('0');
  });

  it('autorización: otra organización no ve la parcela (404), un auditor lee pero no encarga (403), parámetros inválidos 400', async () => {
    await http().post(`${org()}/plots/${plotPoly}/raster-analyses`).set(as(OTHER)).send({ operation_id: randomUUID() }).expect(404);
    await http().get(`${org()}/plots/${plotPoly}/raster-analyses`).set(as(OTHER)).expect(404);
    await ask(plotPoly, {}, AUD).expect(403);
    await http().get(`${org()}/plots/${plotPoly}/raster-analyses`).set(as(AUD)).expect(200);
    await ask(plotPoly, { edge_rule: 'cualquiera' }).expect(400);
    await ask(plotPoly, { forest_fraction_min: 2 }).expect(400);
    await ask(plotPoly, { from_year: 1999 }).expect(400);
  });

  it('contraste con el proveedor principal: sin resultado real no es comparable; con uno que no ve pérdida es REVIEW; con uno que la ve, CONSISTENT; con buffer de punto, no comparable', async () => {
    const lista = async (plot: string) => (await http().get(`${org()}/plots/${plot}/raster-analyses`).set(as(ADMIN)).expect(200)).body.items[0];
    await ask(plotPoly).expect(201);
    expect((await lista(plotPoly)).primary_comparison).toMatchObject({ status: 'NOT_COMPARABLE', primary_provider: null });
    const version = await h.db.selectFrom('plot_versions').select(['id', 'geometry_hash', 'geometry_type']).where('plot_id', '=', plotPoly).orderBy('version_number', 'desc').executeTakeFirstOrThrow();
    const uid = (await h.db.selectFrom('users').select('id').where('email', '=', ADMIN).executeTakeFirstOrThrow()).id;
    const whisp = async (indicators: Record<string, unknown>, analysisDate: string) => {
      const job = randomUUID(); const res = randomUUID();
      await h.db.insertInto('satellite_jobs').values({ id: job, organization_id: orgA, plot_id: plotPoly, plot_version_id: version.id, geometry_hash: version.geometry_hash!, geometry_type: version.geometry_type as 'POLYGON',
        provider_code: 'WHISP', provider_kind: 'EXTERNAL_HTTP', adapter_contract_version: 'TL_SAT_ADAPTER 0.1.0', operation: 'FOREST_COVER', request_fingerprint: randomUUID().replace(/-/g, '').padEnd(64, '0'),
        status: 'COMPLETED', outcome: 'RESULT_AVAILABLE', finished_at: new Date(), requested_by: uid, operation_id: randomUUID() } as never).execute();
      await sql`INSERT INTO satellite_results (id, organization_id, job_id, provider_code, is_synthetic, method, coverage_status, coverage_note, limitations, indicators, analysis_date, raw_object_key, raw_sha256)
        VALUES (${res}, ${orgA}, ${job}, 'WHISP', false, 'metodo de prueba', 'UNKNOWN', 'nota', 'Resultado de prueba F4.', ${JSON.stringify(indicators)}::jsonb, ${analysisDate}::timestamptz, ${`f4/${res}.json`}, ${'a'.repeat(64)})`.execute(h.db);
    };
    await whisp({ GFC_loss_year_2021: 0, GFC_loss_year_2022: 0, GFC_loss_year_2023: 0, GFC_loss_year_2024: 0 }, '2026-06-01T00:00:00Z');
    expect((await lista(plotPoly)).primary_comparison).toMatchObject({ status: 'REVIEW', primary_provider: 'WHISP', primary_loss_present: false, raster_loss_present: true, primary_years: [{ year: 2021, loss_present: false }, { year: 2022, loss_present: false }, { year: 2023, loss_present: false }, { year: 2024, loss_present: false }] });
    // El resultado más reciente del principal manda.
    await whisp({ GFC_loss_year_2022: 0.6 }, '2026-07-01T00:00:00Z');
    expect((await lista(plotPoly)).primary_comparison).toMatchObject({ status: 'CONSISTENT', primary_loss_present: true });
    // Un punto analizado con buffer no es la misma superficie que la que recibió el principal.
    await ask(plotPt).expect(201);
    expect((await lista(plotPt)).primary_comparison.status).toBe('NOT_COMPARABLE');
  });

  it('cobertura calculada (criterio estricto): sin criterio no se calcula; con extensiones verificadas el dato que termina en 2024 da PARCIAL; con uno que llega a la fecha, FULL', async () => {
    const lista = async (plot: string) => (await http().get(`${org()}/plots/${plot}/raster-analyses`).set(as(ADMIN)).expect(200)).body.items[0].computed_coverage;
    await ask(plotPoly).expect(201);
    expect(await lista(plotPoly)).toMatchObject({ computed_coverage: 'NOT_COMPUTABLE', criterion_version: null });
    const ext = (dataset_key: string, over: Record<string, unknown> = {}) => http().post('/api/v1/platform/satellite/dataset-extents').set(as(SUPER)).send({
      operation_id: randomUUID(), provider_code: 'TL_RASTER', dataset_key, dataset_name: `${dataset_key} (PRUEBA)`, extent_geojson: caja(-100, -10, -70, 10), period_start: '2001-01-01', period_end: '2024-12-31',
      source_url: 'https://example.org/ficha-de-prueba', source_note: 'Envolvente de las teselas registradas, leída de los archivos (PRUEBA).', ...over });
    const hansen = (await ext('HANSEN_GFC').expect(201)).body.extent.id;
    await ext('JRC_GFC2020', { period_start: '2020-01-01', period_end: '2020-12-31' }).expect(201);
    expect((await http().post('/api/v1/platform/satellite/coverage-criteria').set(as(SUPER)).send({ operation_id: randomUUID(), provider_code: 'TL_RASTER', version: '1.0.0', required_datasets: ['HANSEN_GFC', 'JRC_GFC2020'],
      dataset_roles: { OTRO: 'BASELINE' }, period_from: '2020-12-31', reason: 'Rol sobre un dataset que el criterio no exige (PRUEBA).' }).expect(422)).body.error.code).toBe('CRITERION_ROLES_INVALID');
    await http().post('/api/v1/platform/satellite/coverage-criteria').set(as(SUPER)).send({ operation_id: randomUUID(), provider_code: 'TL_RASTER', version: '1.0.0', required_datasets: ['HANSEN_GFC', 'JRC_GFC2020'],
      dataset_roles: { JRC_GFC2020: 'BASELINE' }, period_from: '2020-12-31', reason: 'Criterio estricto D6 (PRUEBA): el cambio debe llegar a la fecha del análisis.' }).expect(201);
    await ask(plotPoly).expect(201);
    const parcial = await lista(plotPoly);
    expect(parcial).toMatchObject({ computed_coverage: 'PARTIAL', criterion_version: '1.0.0' });
    expect(parcial.datasets).toEqual(expect.arrayContaining([expect.objectContaining({ dataset_key: 'HANSEN_GFC', role: 'CHANGE', check: 'PERIOD_NOT_COVERED' }), expect.objectContaining({ dataset_key: 'JRC_GFC2020', role: 'BASELINE', check: 'OK' })]));
    // Un dato de cambio posterior (verificado y registrado como corrección) completa la cobertura sin tocar el criterio.
    await ext('HANSEN_GFC', { period_end: '2099-12-31', supersedes_id: hansen, source_note: 'Versión posterior del dato (PRUEBA).' }).expect(201);
    expect(await lista(plotPoly)).toMatchObject({ computed_coverage: 'FULL' });
    // Un análisis sin completar no es calculable.
    expect((await ask(plotNoGeo).expect(201)).body.analysis.computed_coverage).toMatchObject({ computed_coverage: 'NOT_COMPUTABLE' });
  });

  it('los registros son append-only', async () => {
    await expect(sql`UPDATE satellite_raster_analyses SET status = 'COMPLETED'`.execute(h.db)).rejects.toThrow(/append-only/);
    await expect(sql`DELETE FROM satellite_raster_analyses`.execute(h.db)).rejects.toThrow(/append-only/);
  });
});
