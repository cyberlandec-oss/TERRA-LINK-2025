import { afterEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { canonical, fetchDeliveryReference, normalizeKg, operationHash } from './deliveries';

afterEach(() => vi.unstubAllGlobals());
describe('entregas sin conexión del técnico', () => {
  it('acepta kg decimales exactos (coma o punto) y rechaza cero, negativos y excesos', () => {
    expect(normalizeKg('125,5')).toBe('125.5');
    expect(normalizeKg(' 40 ')).toBe('40');
    for (const bad of ['0', '0,000', '-3', '1.2345', 'abc', '']) expect(() => normalizeKg(bad)).toThrow('cantidad en kg');
  });
  it('la huella usa el contenido canónico del servidor: claves ordenadas, sin indefinidos y depends_on ordenado', async () => {
    vi.stubGlobal('crypto', webcrypto);
    expect(canonical({ b: 1, a: [2, { d: undefined, c: 'x' }] })).toBe('{"a":[2,{"c":"x"}],"b":1}');
    const op = { operation_id: 'o', operation_type: 'DELIVERY_CREATE' as const, entity_id: 'e', base_version: null, depends_on: ['b', 'a'], captured_at: '2026-12-28T00:00:00.000Z', payload: { unit: 'KG', quantity_declared: '10' } };
    const h = await operationHash(op);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await operationHash({ ...op, depends_on: ['a', 'b'], payload: { quantity_declared: '10', unit: 'KG' } })).toBe(h);
    expect(await operationHash({ ...op, payload: { ...op.payload, quantity_declared: '11' } })).not.toBe(h);
  });
  it('sin productores asignados no prepara la jornada y lo explica', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'dispositivo-prueba', setItem: () => undefined });
    const f = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'u1' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ device: { id: 'd1' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ changes: [], reference: { producers: [], products: [], locations: [] } })));
    await expect(fetchDeliveryReference('http://api', 't', 'org', f)).rejects.toThrow('No tienes productores asignados');
    expect(f.mock.calls[2][0]).toContain('/sync/pull?device_id=d1');
  });
});
