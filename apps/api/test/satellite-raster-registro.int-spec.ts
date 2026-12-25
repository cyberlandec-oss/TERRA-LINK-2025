import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { describeDb, setupHarness } from './helpers';

// SAT-08 F1 (PostgreSQL/PostGIS reales; ningún proveedor real): el proveedor propio TL_RASTER nace PROPOSED, sin operaciones y sin red; el registro de productos y teselas ráster
// es solo de la plataforma, idempotente y append-only; nada se siembra y Whisp sigue siendo el único proveedor seleccionado.
describeDb('SAT-08 F1 registro de ráster propio', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  const ADMIN = 'admin-r@test.local';
  const SUPER = 'super-r@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const SHA = 'a'.repeat(64);
  const caja = (x0: number, y0: number, x1: number, y1: number) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
  const producto = (over: Record<string, unknown> = {}) => http().post('/api/v1/platform/satellite/raster-products').set(as(SUPER)).send({
    operation_id: randomUUID(), dataset_key: 'HANSEN_GFC', dataset_name: 'Hansen Global Forest Change (producto de PRUEBA)', product_version: 'GFC-TEST-v1', layer: 'lossyear',
    value_encoding: { '0': 'sin pérdida', '1..24': 'año 2001..2024' }, period_start: '2000-01-01', period_end: '2024-12-31', resolution_m: 30, source_url: 'https://example.org/ficha-de-prueba',
    license: 'CC BY 4.0 (de prueba)', attribution: 'Atribución de prueba', source_note: 'Producto de PRUEBA registrado contra una ficha sintética del ensayo.', ...over });
  const tesela = (productId: string, over: Record<string, unknown> = {}) => http().post('/api/v1/platform/satellite/raster-tiles').set(as(SUPER)).send({
    operation_id: randomUUID(), product_id: productId, tile_key: '00N_080W', bounds_geojson: caja(-80, -10, -70, 0), crs: 'EPSG:4326', nodata: 0, file_sha256: SHA, size_bytes: 50_000_000, storage_ref: 'rasters/prueba/00N_080W.tif', ...over });

  beforeAll(async () => {
    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN');
    await h.user(ADMIN);
  });
  afterAll(async () => { await h?.close(); });

  it('el proveedor TL_RASTER nace PROPOSED, local, sin hosts ni operaciones; Whisp sigue siendo el único seleccionado; nada se siembra', async () => {
    const p = (await sql<{ kind: string; selection_status: string; allowed_hosts: string[]; supported_operations: string[]; data_sent_note: string }>`SELECT kind, selection_status, allowed_hosts, supported_operations, data_sent_note FROM satellite_providers WHERE code = 'TL_RASTER'`.execute(h.db)).rows[0];
    expect(p).toMatchObject({ kind: 'LOCAL_RASTER', selection_status: 'PROPOSED', allowed_hosts: [], supported_operations: [] });
    expect(p.data_sent_note).toMatch(/ninguna geometría sale/i);
    expect((await sql<{ code: string }>`SELECT code FROM satellite_providers WHERE selection_status = 'SELECTED'`.execute(h.db)).rows.map((r) => r.code)).not.toContain('TL_RASTER');
    expect((await sql<{ n: string }>`SELECT (SELECT count(*) FROM satellite_raster_products) + (SELECT count(*) FROM satellite_raster_tiles) AS n`.execute(h.db)).rows[0].n).toBe('0');
    // La base impide un proveedor local con hosts o una fixture/externo con el tipo equivocado.
    await expect(sql`UPDATE satellite_providers SET allowed_hosts = ARRAY['example.org']::text[] WHERE code = 'TL_RASTER'`.execute(h.db)).rejects.toThrow();
  });

  it('solo la plataforma registra y lista; un administrador de organización recibe 403', async () => {
    await producto().set(as(ADMIN)).expect(403);
    await http().get('/api/v1/platform/satellite/raster-products').set(as(ADMIN)).expect(403);
    await tesela(randomUUID()).set(as(ADMIN)).expect(403);
    await http().get('/api/v1/platform/satellite/raster-products').set(as(SUPER)).expect(200);
  });

  it('producto: registro idempotente, sin duplicar llave y corrección solo por sustitución; exige codificación de valores y periodo válido', async () => {
    const op = randomUUID();
    const a = (await producto({ operation_id: op }).expect(201)).body;
    expect(a.replayed).toBe(false);
    expect((await producto({ operation_id: op }).expect(201)).body).toMatchObject({ replayed: true, product: { id: a.product.id } });
    expect((await producto({ operation_id: op, layer: 'treecover2000' }).expect(409)).body.error.code).toBe('OPERATION_ID_REUSED');
    expect((await producto().expect(409)).body.error.code).toBe('RASTER_PRODUCT_EXISTS');
    expect((await producto({ layer: 'treecover2000', value_encoding: {} }).expect(422)).body.error.code).toBe('RASTER_ENCODING_REQUIRED');
    expect((await producto({ layer: 'treecover2000', period_start: '2025-01-01', period_end: '2000-01-01' }).expect(422)).body.error.code).toBe('RASTER_PERIOD_INVALID');
    expect((await producto({ layer: 'datamask', supersedes_id: randomUUID() }).expect(422)).body.error.code).toBe('RASTER_SUPERSEDES_INVALID');
    const b = (await producto({ supersedes_id: a.product.id, source_note: 'Corrección de PRUEBA: ficha revisada de nuevo.' }).expect(201)).body;
    expect(b.product.id).not.toBe(a.product.id);
    const lista = (await http().get('/api/v1/platform/satellite/raster-products?dataset_key=HANSEN_GFC').set(as(SUPER)).expect(200)).body.products as Array<{ id: string; current: boolean }>;
    expect(lista.find((x) => x.id === a.product.id)?.current).toBe(false);
    expect(lista.find((x) => x.id === b.product.id)?.current).toBe(true);
  });

  it('tesela: SHA-256 y envolvente válidos, una por producto y llave, solo en el producto vigente; el registro es append-only', async () => {
    const prod = (await producto({ dataset_key: 'JRC_GFC2020', layer: 'forest2020', product_version: 'v4-TEST' }).expect(201)).body.product.id;
    const op = randomUUID();
    const t = (await tesela(prod, { operation_id: op }).expect(201)).body;
    expect(t.replayed).toBe(false);
    expect((await tesela(prod, { operation_id: op }).expect(201)).body).toMatchObject({ replayed: true, tile: { id: t.tile.id } });
    expect((await tesela(prod, { operation_id: op, tile_key: '10N_080W' }).expect(409)).body.error.code).toBe('OPERATION_ID_REUSED');
    expect((await tesela(prod).expect(409)).body.error.code).toBe('RASTER_TILE_EXISTS');
    await tesela(prod, { tile_key: 'MAL-SHA', file_sha256: 'XYZ' }).expect(400);
    await tesela(prod, { tile_key: 'MAL-TAM', size_bytes: 0 }).expect(400);
    expect((await tesela(prod, { tile_key: 'MAL-CAJA', bounds_geojson: { type: 'Point', coordinates: [0, 0] } }).expect(422)).body.error.code).toBe('RASTER_BOUNDS_INVALID');
    expect((await tesela(prod, { tile_key: 'MAL-GEO', bounds_geojson: { type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]] } }).expect(422)).body.error.code).toBe('RASTER_BOUNDS_INVALID');
    expect((await tesela(randomUUID(), { tile_key: 'SIN-PROD' }).expect(422)).body.error.code).toBe('RASTER_PRODUCT_UNKNOWN');
    // Sustituir el producto cierra el anterior para nuevas teselas.
    const nuevo = (await producto({ dataset_key: 'JRC_GFC2020', layer: 'forest2020', product_version: 'v4-TEST', supersedes_id: prod, source_note: 'Corrección de PRUEBA del producto JRC.' }).expect(201)).body.product.id;
    expect((await tesela(prod, { tile_key: 'TARDE' }).expect(409)).body.error.code).toBe('RASTER_PRODUCT_NOT_CURRENT');
    await tesela(nuevo, { tile_key: 'TEMPRANO' }).expect(201);
    await expect(sql`UPDATE satellite_raster_tiles SET size_bytes = 1 WHERE id = ${t.tile.id}`.execute(h.db)).rejects.toThrow(/append-only/);
    await expect(sql`DELETE FROM satellite_raster_products WHERE id = ${prod}`.execute(h.db)).rejects.toThrow(/append-only/);
    const aud = (await sql<{ n: string }>`SELECT count(*) AS n FROM audit_logs WHERE action IN ('satellite.raster_product_registered','satellite.raster_tile_registered')`.execute(h.db)).rows[0].n;
    expect(Number(aud)).toBeGreaterThanOrEqual(4);
  });
});
