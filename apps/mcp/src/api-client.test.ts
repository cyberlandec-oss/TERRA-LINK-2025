import { describe, expect, it, vi } from 'vitest';
import { ApiError, ConfigError, TerraLinkApi, leerConfig, type Config } from './api-client.js';

const TOKEN = `tlp_${'a'.repeat(43)}`;
const config: Config = { apiUrl: new URL('http://localhost:4000'), webUrl: new URL('http://localhost:3000'), token: TOKEN, timeoutMs: 5000 };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('configuración', () => {
  it('exige un token con formato tlp_ y https fuera de localhost', () => {
    expect(() => leerConfig({})).toThrow(ConfigError);
    expect(() => leerConfig({ TERRA_LINK_TOKEN: 'eyJhbGciOi' })).toThrow(ConfigError);
    expect(leerConfig({ TERRA_LINK_TOKEN: TOKEN }).apiUrl.toString()).toBe('http://localhost:4000/');
    expect(() => leerConfig({ TERRA_LINK_TOKEN: TOKEN, TERRA_LINK_API_URL: 'http://terra.example.com' })).toThrow(/https/);
    expect(leerConfig({ TERRA_LINK_TOKEN: TOKEN, TERRA_LINK_API_URL: 'https://terra.example.com' }).apiUrl.host).toBe('terra.example.com');
    expect(() => leerConfig({ TERRA_LINK_TOKEN: TOKEN, TERRA_LINK_API_URL: 'https://u:p@terra.example.com' })).toThrow(/credenciales/);
  });
});

describe('cliente de la API', () => {
  it('envía el token solo a la API configurada, sin seguir redirecciones', async () => {
    const f = vi.fn(async () => json(200, { ok: true }));
    const api = new TerraLinkApi(config, f as unknown as typeof fetch);
    await expect(api.get('/api/v1/me', { a: 'x', b: undefined })).resolves.toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).toBe('http://localhost:4000/api/v1/me?a=x');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(init.redirect).toBe('error');
    expect(init.method).toBe('GET');
    // Rutas que intenten salir de la API no se llaman.
    await expect(api.get('//evil.example.com/api/v1/me')).rejects.toThrow('Ruta no permitida');
    await expect(api.get('/health/live')).rejects.toThrow('Ruta no permitida');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('traduce errores a ApiError con código estable y sin detalles internos en 5xx', async () => {
    const respuestas = [
      json(403, { error: { code: 'TOKEN_SCOPE_NOT_ALLOWED', message: 'solo lectura' } }),
      json(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión' } }),
      json(500, { error: { code: 'INTERNAL_ERROR', message: 'stack secreto' } }),
    ];
    const api = new TerraLinkApi(config, (async () => respuestas.shift()!) as unknown as typeof fetch);
    await expect(api.get('/api/v1/x')).rejects.toMatchObject({ status: 403, code: 'TOKEN_SCOPE_NOT_ALLOWED' });
    await expect(api.get('/api/v1/x')).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    const e = await api.get('/api/v1/x').catch((x) => x) as ApiError;
    expect(e.status).toBe(500);
    expect(e.message).not.toContain('secreto');
  });

  it('red caída o sin respuesta: error recuperable que no revela el token', async () => {
    const api = new TerraLinkApi(config, (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    const e = await api.get('/api/v1/me').catch((x) => x) as ApiError;
    expect(e.code).toBe('API_UNREACHABLE');
    expect(e.message).not.toContain(TOKEN);
  });
});
