import { expect, test } from '@playwright/test';
import { randomBytes } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

// D-58 §3 (A2) · Lista de verificación legal PROPIA, en navegador, con datos SINTÉTICOS. La administración parte de una plantilla
// orientativa para Ecuador, edita el borrador (quita y agrega un punto), lo guarda, lo publica adoptándolo y ve la versión adoptada;
// la auditoría la consulta sin poder crear ni publicar. Publicarla es la revisión del propio cliente, no acredita cumplimiento legal.
test.describe.configure({ mode: 'serial' });
const ADMIN = { email: 'admin-lista-legal@e2e.local', password: randomBytes(12).toString('base64url') };
const AUD = { email: 'auditor-lista-legal@e2e.local', password: randomBytes(12).toString('base64url') };
const tok: Record<string, string> = {}; let org = '';

async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status} ${JSON.stringify(body?.error?.code)}`);
  return body;
}

test('preparación: organización con administración y auditoría', async () => {
  const superTok = (await api('/api/v1/auth/login', { method: 'POST', body: { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD } })).access_token;
  org = (await api('/api/v1/organizations', { method: 'POST', token: superTok, body: { name: 'Cooperativa Lista Legal', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  for (const [u, rol, k] of [[ADMIN, 'ORG_ADMIN', 'admin'], [AUD, 'AUDITOR', 'aud']] as const) {
    const inv = await api(`/api/v1/organizations/${org}/invitations`, { method: 'POST', token: k === 'admin' ? superTok : tok.admin, body: { email: u.email, role_code: rol } });
    await api('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Prueba', last_name: 'Lista', password: u.password } });
    tok[k] = (await api('/api/v1/auth/login', { method: 'POST', body: { email: u.email, password: u.password } })).access_token;
  }
});

test('desde la plantilla orientativa: editar, guardar, publicar y adoptar; 390 px sin desborde', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), tok.admin);
  const page = await ctx.newPage();
  await page.goto(`/organizaciones/${org}/perfil-juridico`);
  const tarjeta = page.getByRole('region', { name: 'Lista de verificación legal de tu organización' });
  await expect(tarjeta).toContainText('No hay una lista propia adoptada');
  await expect(tarjeta.getByText('Las plantillas son orientativas')).toBeVisible();
  await expect(tarjeta).toContainText('No es una lista obligatoria');
  await tarjeta.getByLabel(/Cacao en Ecuador: parcela y productor/).check();
  await tarjeta.getByLabel('Título de la lista').fill('Lista de la Cooperativa (ensayo)');
  await tarjeta.getByRole('button', { name: 'Crear borrador' }).click();
  await expect(tarjeta.getByText('Este borrador partió de una plantilla orientativa')).toBeVisible();
  const puntos = tarjeta.getByRole('list', { name: 'Puntos del borrador' }).locator(':scope > li');
  await expect(puntos).toHaveCount(7);
  await tarjeta.getByRole('button', { name: 'Quitar el punto TRIBUTARIO' }).click();
  await tarjeta.getByRole('button', { name: 'Agregar un punto' }).click();
  await expect(puntos).toHaveCount(7);
  await tarjeta.locator('#it-6-code').fill('REGISTRO-ORG');
  await tarjeta.locator('#it-6-matter').selectOption('CUSTOMS');
  await tarjeta.locator('#it-6-subject').fill('Organización exportadora');
  await tarjeta.locator('#it-6-cond').fill('Siempre que la organización exporte.');
  await tarjeta.locator('#it-6-ev').fill('Registro de exportador vigente.');
  await tarjeta.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(tarjeta.getByText('Borrador guardado.')).toBeVisible();
  const publicar = tarjeta.getByRole('button', { name: 'Publicar la lista' });
  await expect(publicar).toBeDisabled(); // sin motivo no se publica
  await tarjeta.getByLabel(/Motivo de la publicación/).fill('Revisada por la gerencia (ensayo)');
  await publicar.click();
  await expect(tarjeta.getByText(/Lista publicada y adoptada/)).toBeVisible();
  await expect(tarjeta).toContainText('Lista adoptada: Lista de la Cooperativa (ensayo)');
  const versiones = tarjeta.getByRole('list', { name: 'Versiones publicadas de la lista' });
  await expect(versiones).toContainText('versión 1');
  await expect(versiones).toContainText('Adoptada');
  await expect(versiones).toContainText('partió de una plantilla orientativa');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // La API confirma la versión inmutable y adoptada.
  const l = await api(`/api/v1/organizations/${org}/legal-checklists`, { token: tok.admin });
  expect(l.adopted.title).toBe('Lista de la Cooperativa (ensayo)');
  expect(l.published[0].items.map((i: { code: string }) => i.code)).toContain('REGISTRO-ORG');
  expect(l.published[0].items.map((i: { code: string }) => i.code)).not.toContain('TRIBUTARIO');
  await ctx.close();
});

test('la auditoría ve la lista adoptada pero no puede crear, publicar ni adoptar', async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.addInitScript((t) => sessionStorage.setItem('tl_token', t), tok.aud);
  const page = await ctx.newPage();
  await page.goto(`/organizaciones/${org}/perfil-juridico`);
  const tarjeta = page.getByRole('region', { name: 'Lista de verificación legal de tu organización' });
  await expect(tarjeta).toContainText('Lista adoptada: Lista de la Cooperativa (ensayo)');
  await expect(tarjeta).toContainText('Tu rol puede consultar la lista');
  await expect(tarjeta.getByRole('button', { name: 'Crear borrador' })).toHaveCount(0);
  await expect(tarjeta.getByRole('button', { name: 'Retirar esta lista' })).toHaveCount(0);
  // La API también lo niega (control autorizado arriba: la administración sí creó y publicó).
  const res = await fetch(`${API_URL}/api/v1/organizations/${org}/legal-checklists`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok.aud}` }, body: JSON.stringify({ operation_id: crypto.randomUUID(), title: 'No permitida', template_code: 'EC-MINIMA' }) });
  expect(res.status).toBe(403);
  await ctx.close();
});
