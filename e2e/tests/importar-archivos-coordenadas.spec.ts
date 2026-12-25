import { test, expect, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { API_URL, SUPER_EMAIL } from '../env';

interface Fixture {
  archivo: string; codigo_parcela: string; tipo: 'Polygon' | 'MultiPolygon'; capa: string; crs: string;
  opciones: { mode: string; columns: Record<string, string>; source_crs?: string; layer?: string };
}
const root = resolve(__dirname, '../../pruebas-importacion-parcelas');
const fixtures = JSON.parse(readFileSync(resolve(root, 'inventario.json'), 'utf8')) as Fixture[];
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
// Datos sintéticos ya presentes: no se generan ni registran parcelas en la base del despliegue.
function positions(value: unknown): number[][] {
  if (!Array.isArray(value)) return [];
  if (value.length >= 2 && typeof value[0] === 'number') return [[value[0], value[1]]];
  return value.flatMap(positions);
}
function expectedPositions(index: number): string[] {
  const x = -80.15 + Math.floor(index / 3) * .012, n = index % 3 + 1, y = -1.25 + n * .006;
  const square = (a: number, b: number, size = .001) => [[a,b],[a+size,b],[a+size,b+size],[a,b+size],[a,b]];
  return [...square(x,y), ...(n === 2 ? square(x+.002,y) : n === 3 ? square(x+.0003,y+.0003,.0004) : [])]
    .map(p => p.map(v => v.toFixed(7)).join(',')).sort();
}

for (const role of ['PRODUCER', 'ORG_ADMIN'] as const) {
  test.describe(`24 archivos originales · ${role}`, () => {
    let ctx: BrowserContext, token: string, adminToken: string, org: string, producerId: string;
    async function api(path: string, actor = token, method = 'GET', body?: unknown) {
      const response = await fetch(API_URL + path, { method,
        headers: { 'content-type': 'application/json', ...(actor ? { authorization: `Bearer ${actor}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      expect(response.status, `${method} ${path}`).toBeLessThan(300);
      return response.json();
    }
    test.beforeAll(async ({ browser }) => {
      const suffix = randomBytes(5).toString('hex');
      const superToken = (await api('/api/v1/auth/login', '', 'POST', { email: SUPER_EMAIL, password: process.env.E2E_SUPER_PASSWORD })).access_token;
      org = (await api('/api/v1/organizations', superToken, 'POST', { name: `24 formatos ${role} ${suffix}`, organization_type: 'COOPERATIVE', country: 'EC' })).id;
      async function account(code: string, by: string) {
        const email = `${code.toLowerCase()}-${suffix}@e2e.local`, password = randomBytes(18).toString('base64url');
        const invite = await api(`/api/v1/organizations/${org}/invitations`, by, 'POST', { email, role_code: code });
        await api('/api/v1/invitations/accept', '', 'POST', { token: invite.token, first_name: 'Prueba', last_name: 'Sintética', password });
        return { email, token: (await api('/api/v1/auth/login', '', 'POST', { email, password })).access_token as string };
      }
      const admin = await account('ORG_ADMIN', superToken); adminToken = admin.token;
      const producer = await account('PRODUCER', adminToken);
      const own = await api(`/api/v1/organizations/${org}/producers`, adminToken, 'POST', { producer_code: 'FORMAT-OWN', legal_name: 'Finca sintética de formatos' });
      producerId = own.id;
      const members = await api(`/api/v1/organizations/${org}/members`, adminToken);
      const membership = (Array.isArray(members) ? members : members.members).find((m: { email: string }) => m.email === producer.email);
      await api(`/api/v1/organizations/${org}/producers/${own.id}/self-membership`, adminToken, 'PUT', { expected_version: own.row_version, membership_id: membership.membership_id, reason: 'Validar archivos sintéticos con alcance propio' });
      token = role === 'PRODUCER' ? producer.token : adminToken;
      ctx = await browser.newContext({ viewport: { width: role === 'PRODUCER' ? 390 : 1280, height: 900 } });
      await ctx.addInitScript(value => sessionStorage.setItem('tl_token', value), token);
    });
    test.afterAll(async () => { await ctx?.close(); });

    fixtures.forEach((fixture, index) => {
      test(`${fixture.archivo}: revisar → guardar → reabrir → reimportar`, async ({}, info) => {
        test.setTimeout(60000);
        const base = `/api/v1/organizations/${org}`, page = await ctx.newPage();
        try {
          await page.goto(`/organizaciones/${org}/importar-parcelas`);
          const upload = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/plot-imports'));
          await page.getByLabel('Archivo de parcelas').setInputFiles(resolve(root, fixture.archivo));
          await page.getByRole('button', { name: 'Identificar archivo', exact: true }).click();
          const uploadResponse = await upload; expect(uploadResponse.status()).toBe(201);
          const batch = await uploadResponse.json();
          await expect(page.getByLabel('Capa o pestaña')).toBeEnabled();
          // Usar el nombre real devuelto por GDAL para este archivo, nunca adivinar capas.
          const layer = batch.metadata.layers.find((l: { name: string }) => l.name === fixture.capa) ?? batch.metadata.layers[0];
          await page.getByLabel('Capa o pestaña').selectOption(layer.name);
          await page.getByLabel('Estructura de los datos').selectOption(fixture.opciones.mode);
          await page.getByLabel('CRS de origen (código EPSG)').fill(fixture.opciones.source_crs ?? fixture.crs);
          for (const [key, column] of Object.entries(fixture.opciones.columns)) await page.locator(`#map-${key}`).selectOption(column);
          await page.getByLabel('Cultivo común si no hay columna').fill('Cacao');
          if (role === 'ORG_ADMIN') await page.getByLabel('Código de productor común si no hay columna').fill('FORMAT-OWN');
          else await expect(page.getByLabel('Código de productor común si no hay columna')).toHaveCount(0);
          const previewResponse = page.waitForResponse(r => r.url().endsWith(`/${batch.id}/preview`));
          await page.getByRole('button', { name: 'Convertir y revisar', exact: true }).click();
          const preview = await (await previewResponse).json();
          expect(preview, fixture.archivo).toMatchObject({ can_commit: true, summary: { create: 1, error: 0 } });
          expect(preview.rows[0].geometry.type).toBe(fixture.tipo);
          expect(positions(preview.rows[0].geometry.coordinates).map(p => p.map(v => v.toFixed(7)).join(',')).sort()).toEqual(expectedPositions(index));
          await expect(page.getByRole('table', { name: 'Parcelas de la importación' })).toContainText(fixture.codigo_parcela);
          await expect(page.getByLabel('Mapa de revisión de parcela')).toBeVisible();
          const before = await api(`${base}/plots?q=${fixture.codigo_parcela}`);
          expect(before.items).toHaveLength(0); // Revisar no persiste parcelas.
          await page.getByLabel('Motivo de la importación o corrección').fill('Verificación sintética de todos los formatos');
          await page.getByRole('button', { name: 'Confirmar importación', exact: true }).click();
          await expect(page.getByRole('heading', { name: 'Importación guardada', exact: true })).toBeVisible();
          await page.getByRole('link', { name: fixture.codigo_parcela, exact: true }).click();
          await expect(page.getByRole('heading', { name: fixture.codigo_parcela, exact: true })).toBeVisible();
          const plotId = new URL(page.url()).pathname.split('/').pop()!;
          await page.reload();
          await expect(page.getByRole('heading', { name: fixture.codigo_parcela, exact: true })).toBeVisible();
          const plot = await api(`${base}/plots/${plotId}`);
          expect(plot.producer.id).toBe(producerId);
          expect(plot.current_version.geometry.type).toBe(fixture.tipo);
          expect(Number(plot.current_version.area_calculated_ha)).toBeGreaterThan(0);
          const geometry = plot.current_version.geometry;
          expect(positions(geometry.coordinates).map(p => p.map(v => v.toFixed(7)).join(',')).sort()).toEqual(expectedPositions(index));
          if (index % 3 === 1) expect(geometry.coordinates).toHaveLength(2); // Dos partes.
          if (index % 3 === 2) expect(geometry.coordinates).toHaveLength(2); // Hueco interior.
          expect(await api(`${base}/plots/${plotId}/geometry-versions`)).toHaveLength(1);
          const original = await fetch(`${API_URL}${base}/plot-imports/${batch.id}/original`, { headers: { authorization: `Bearer ${token}` } });
          expect(original.status).toBe(200);
          expect(sha(Buffer.from(await original.arrayBuffer()))).toBe(sha(readFileSync(resolve(root, fixture.archivo))));
          // Reimportación por la API real: mismo archivo, ninguna parcela/versión adicional.
          const form = new FormData(); form.append('operation_id', randomUUID());
          form.append('file', new Blob([new Uint8Array(readFileSync(resolve(root, fixture.archivo)))]), fixture.archivo.split('/').pop()!);
          const reupload = await fetch(`${API_URL}${base}/plot-imports`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
          expect(reupload.status).toBe(201); const repeated = await reupload.json();
          const second = await api(`${base}/plot-imports/${repeated.id}/preview`, token, 'POST', { options: { ...fixture.opciones, layer: repeated.metadata.selected_layer ?? layer.name, source_crs: fixture.opciones.source_crs ?? fixture.crs }, default_crop: 'Cacao', ...(role === 'ORG_ADMIN' ? { default_producer_code: 'FORMAT-OWN' } : {}) });
          expect(second).toMatchObject({ can_commit: true, summary: { unchanged: 1, create: 0, update: 0 } });
          const operation = randomUUID(), confirmation = { operation_id: operation, plan_hash: second.plan_hash, reason: 'Reintento sintético sin duplicados' };
          await api(`${base}/plot-imports/${repeated.id}/confirm`, token, 'POST', confirmation);
          await api(`${base}/plot-imports/${repeated.id}/confirm`, token, 'POST', confirmation);
          expect((await api(`${base}/plots?q=${fixture.codigo_parcela}`)).items).toHaveLength(1);
          expect(await api(`${base}/plots/${plotId}/geometry-versions`)).toHaveLength(1);
          if (index % 3 === 2) await page.screenshot({ path: info.outputPath('parcela-con-hueco.png'), fullPage: true });
        } finally { await page.close(); }
      });
    });
  });
}
