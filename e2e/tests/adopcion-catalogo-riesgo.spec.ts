import { expect, test } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// D-07.1 · Adopción del catálogo de reglas de riesgo por la ORGANIZACIÓN, en navegador (2026-12-16), datos SINTÉTICOS: quien tiene el permiso adopta con motivo y confirmación, se ve el estado y el
// historial, y puede retirarla; quien no lo tiene ve el estado pero no el formulario. Adoptar NO aprueba nada regulatorio ni concluye.
test.describe.configure({ mode: 'serial' });
const ADMIN = { email: 'admin-adopcion@e2e.local', password: randomBytes(12).toString('base64url') };
const AUD = { email: 'auditor-adopcion@e2e.local', password: randomBytes(12).toString('base64url') };
const tok: Record<string, string> = {}; let org = '';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}

test('preparación: organización con administración y auditoría', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  org = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Adopción Catálogo', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  for (const [u, rol, k] of [[ADMIN, 'ORG_ADMIN', 'admin'], [AUD, 'AUDITOR', 'aud']] as const) {
    const inv = await api(`/api/v1/organizations/${org}/invitations`, { method: 'POST', token: k === 'admin' ? superTok : tok.admin, body: { email: u.email, role_code: rol } });
    await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Prueba', last_name: 'Adopcion', password: u.password } });
    tok[k] = (await api('/api/v1/auth/login', { method: 'POST', body: { email: u.email, password: u.password } })).access_token;
  }
});

test('adoptar con motivo y confirmación, ver el estado y el historial, y retirar; 390 px sin desborde', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), tok.admin);
  const page = await ctx.newPage();
  await page.goto(`/organizaciones/${org}/riesgo`);
  const tarjeta = page.getByRole('region', { name: 'Catálogo de reglas de riesgo de esta organización' });
  await expect(tarjeta).toContainText('No adoptada');
  await expect(tarjeta).toContainText('El requisito «catálogo aprobado bajo perfil jurídico» sigue pendiente');
  const boton = tarjeta.getByRole('button', { name: 'Adoptar catálogo' });
  await expect(boton).toBeDisabled(); // sin motivo ni confirmación no se puede
  await tarjeta.getByLabel(/^Motivo/).fill('Adopción para desarrollo y demostración local (ensayo)');
  await expect(boton).toBeDisabled();
  await tarjeta.getByRole('checkbox', { name: /Confirmo que esta organización adopta/ }).check();
  await boton.click();
  await expect(tarjeta).toContainText('Adoptada por la organización');
  await expect(page.getByText(/Reevalúa los lotes para que la adopción surta efecto/)).toBeVisible();
  await expect(tarjeta.getByRole('list', { name: 'Historia de adopciones' })).toContainText('Adoptada · versión');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // Retirar: otra decisión con su motivo; la historia conserva ambas.
  await tarjeta.getByLabel(/^Motivo/).fill('Retiro de la adopción (ensayo)');
  await tarjeta.getByRole('checkbox', { name: /Confirmo que esta organización retira/ }).check();
  await tarjeta.getByRole('button', { name: 'Retirar adopción' }).click();
  await expect(tarjeta).toContainText('No adoptada');
  await expect(tarjeta.getByRole('list', { name: 'Historia de adopciones' }).getByRole('listitem')).toHaveCount(2);
  await ctx.close();
});

test('quien no puede aprobar reglas ve el estado y la historia, pero no el formulario', async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), tok.aud);
  const page = await ctx.newPage();
  await page.goto(`/organizaciones/${org}/riesgo`);
  const tarjeta = page.getByRole('region', { name: 'Catálogo de reglas de riesgo de esta organización' });
  await expect(tarjeta).toContainText('No adoptada');
  await expect(tarjeta).toContainText('Solo quien tiene permiso para aprobar reglas de riesgo');
  await expect(tarjeta.getByRole('button', { name: /Adoptar catálogo|Retirar adopción/ })).toHaveCount(0);
  // Control: la API también lo niega.
  await expect(api(`/api/v1/organizations/${org}/risk/rule-sets/adoptions`, { method: 'POST', token: tok.aud, body: { operation_id: crypto.randomUUID(), rule_set_version: '1.0.0', decision: 'ADOPT', reason: 'No debe' } })).rejects.toThrow(/403/);
  await ctx.close();
});
