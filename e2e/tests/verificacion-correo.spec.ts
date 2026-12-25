import { expect, test } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// D-19 · Verificación del correo en navegador (2026-12-16), datos SINTÉTICOS: la persona obtiene su enlace en «Mi cuenta» (modo local, que NO prueba el buzón), lo abre, confirma, y la cuenta
// pasa a «Correo verificado»; el enlace repetido falla con explicación. Verificar no cambia permisos ni bloquea nada.
test.describe.configure({ mode: 'serial' });
const USER = { email: 'verifica-correo@e2e.local', password: randomBytes(12).toString('base64url') };
let token = ''; let enlace = '';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}

test('preparación: organización y administradora sin verificar', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  const org = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Verificación Correo', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const inv = await api(`/api/v1/organizations/${org}/invitations`, { method: 'POST', token: superTok, body: { email: USER.email, role_code: 'ORG_ADMIN' } });
  await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Vera', last_name: 'Correo', password: USER.password } });
  token = (await api('/api/v1/auth/login', { method: 'POST', body: { email: USER.email, password: USER.password } })).access_token;
});

test('Mi cuenta: obtener el enlace (modo local), abrirlo, confirmar y ver «Correo verificado»; el enlace repetido falla; 390 px', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), token);
  const page = await ctx.newPage();
  await page.goto('/cuenta');
  await expect(page.getByText('Correo sin verificar')).toBeVisible();
  await page.getByRole('button', { name: 'Obtener enlace de verificación' }).click();
  enlace = await page.getByLabel('Enlace de verificación (se muestra una sola vez)').inputValue();
  expect(enlace).toContain('/verificar-correo#token=');
  await expect(page.getByText(/NO se envió por correo/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // Abre el enlace en una pestaña sin sesión (el token viaja solo en el fragmento y se borra de la barra).
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(enlace);
  await expect(anon.getByRole('heading', { name: 'Verificar tu correo' })).toBeVisible();
  expect(anon.url()).not.toContain('token=');
  await anon.getByRole('button', { name: 'Verificar mi correo' }).click();
  await expect(anon.getByText('Correo verificado')).toBeVisible();
  await expect(anon.getByText(/no prueba que controles el buzón/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('Correo verificado').first()).toBeVisible();
  await expect(page.getByText('Verificación en modo local: no prueba que controles el buzón.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Obtener enlace de verificación' })).toHaveCount(0);
  // El mismo enlace no vuelve a servir.
  const otra = await (await browser.newContext()).newPage();
  await otra.goto(enlace);
  await otra.getByRole('button', { name: 'Verificar mi correo' }).click();
  await expect(otra.getByText(/no es válido, venció o ya se usó/)).toBeVisible();
  await ctx.close();
});
