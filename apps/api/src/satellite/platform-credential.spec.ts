import { platformCredential } from './runner';

// Clave de PLATAFORMA de Whisp (2026-12-18): una sola clave de entorno para todas las organizaciones, solo con llamadas reales activas y solo para Whisp.
describe('platformCredential', () => {
  const on = { SATELLITE_LIVE_CALLS: 'enabled', WHISP_API_KEY: ' clave-de-prueba ' } as NodeJS.ProcessEnv;
  it('con llamadas reales activas devuelve la clave de plataforma de Whisp (recortada)', () => {
    expect(platformCredential('WHISP', on)).toBe('clave-de-prueba');
  });
  it('sin el interruptor, sin clave o con clave vacía no hay credencial', () => {
    expect(platformCredential('WHISP', { ...on, SATELLITE_LIVE_CALLS: 'disabled' })).toBeNull();
    expect(platformCredential('WHISP', { SATELLITE_LIVE_CALLS: 'enabled' } as NodeJS.ProcessEnv)).toBeNull();
    expect(platformCredential('WHISP', { ...on, WHISP_API_KEY: '   ' })).toBeNull();
  });
  it('solo aplica a Whisp: ningún otro proveedor hereda la clave', () => {
    expect(platformCredential('GFW', on)).toBeNull();
    expect(platformCredential('EU_FOREST_OBSERVATORY', on)).toBeNull();
  });
});
