import { describe, expect, it } from 'vitest';
import { canonical, operationHash } from './field-outbox';
import { isProducerOnly, tilesAround } from './producer-app';

describe('cola de capturas sin señal del productor (P0-024)', () => {
  it('el hash canónico coincide con el del servidor (apps/api/src/sync/sync.ts operationHash)', async () => {
    const op = {
      operation_id: 'x', operation_type: 'PLOT_POLYGON_VERTEX_ADD' as const, entity_id: '11111111-1111-4111-8111-111111111111', base_version: 3,
      depends_on: ['b', 'a'], captured_at: '2026-12-29T10:00:00.000Z',
      payload: { plot_id: '11111111-1111-4111-8111-111111111111', latitude: -1.5, longitude: -79.25, accuracy_m: null, mocked: null, provider_detail: 'x é ñ', vertex_seq: 2, extra: undefined },
    };
    // Valor calculado con la función del servidor para este mismo contenido.
    expect(await operationHash(op)).toBe('7b08955ee7855ff6095cf02a089dbca846efd210b9288b8df653c5d01b1fdeb7');
    expect(canonical({ b: 1, a: [2, { d: undefined, c: null }] })).toBe('{"a":[2,{"c":null}],"b":1}');
  });

  it('solo el rol productor activa la aplicación instalable; se guardan las teselas de los zooms 10–14 que cubren cada parcela', () => {
    expect(isProducerOnly([{ roles: ['PRODUCER'] }], false)).toBe(true);
    expect(isProducerOnly([{ roles: ['PRODUCER', 'TECHNICIAN'] }], false)).toBe(false);
    expect(isProducerOnly([{ roles: ['PRODUCER'] }], true)).toBe(false);
    const tiles = tilesAround([{ lon: -79.4672, lat: -1.0461 }]);
    expect(tiles.length).toBeGreaterThanOrEqual(5);
    expect(tiles.length).toBeLessThanOrEqual(200);
    expect(new Set(tiles.map((t) => t[0]))).toEqual(new Set([10, 11, 12, 13, 14]));
  });
});
