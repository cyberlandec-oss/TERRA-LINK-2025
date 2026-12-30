import { describe, expect, it } from 'vitest';
import { isProducerOnly } from './producer-app';

describe('instalar como aplicación: solo el productor', () => {
  it('productor en una o varias organizaciones: sí', () => {
    expect(isProducerOnly([{ roles: ['PRODUCER'] }], false)).toBe(true);
    expect(isProducerOnly([{ roles: ['PRODUCER'] }, { roles: ['PRODUCER'] }], false)).toBe(true);
  });
  it('roles de oficina, roles mezclados, sin membresías o administración de plataforma: no', () => {
    for (const roles of [['ORG_ADMIN'], ['FIELD_TECHNICIAN'], ['COLLECTION_OPERATOR'], ['EXPORTER_COMPLIANCE'], ['PRODUCER', 'ORG_ADMIN'], []]) {
      expect(isProducerOnly([{ roles }], false)).toBe(false);
    }
    expect(isProducerOnly([{ roles: ['PRODUCER'] }, { roles: ['BUYER_VIEWER'] }], false)).toBe(false);
    expect(isProducerOnly([], false)).toBe(false);
    expect(isProducerOnly([{ roles: ['PRODUCER'] }], true)).toBe(false);
  });
});
