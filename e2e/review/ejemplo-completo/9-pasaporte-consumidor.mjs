// Fase 9 del EJEMPLO COMPLETO (D-64): PASAPORTE DE ORIGEN para el empaque del producto terminado, con el lote A (DD-2026-00003).
//   node e2e/review/ejemplo-completo/9-pasaporte-consumidor.mjs [http://localhost:3000]
// La exportadora (eudr.cooperativa) propone; la marca europea (comprador.importador) aprueba con su marca y producto; el consumidor
// abre la página pública SIN sesión desde un teléfono. Idempotente: si ya hay un pasaporte publicado de esa instantánea, lo reutiliza.
// Datos DEMO ficticios. No imprime contraseñas ni tokens. Resultado: validation-results/ejemplo-completo/fase9.json y capturas en
// docs/qa/capturas/pasaporte/.
import { chromium, devices } from '@playwright/test';
import jsQR from 'jsqr';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cuentaDemo } from '../consulta-api.mjs';
import { API, exige, lista, organizacion, paso, q, uuid } from './comun.mjs';

const WEB = process.argv[2] ?? 'http://localhost:3000';
const SAL = join('docs', 'qa', 'capturas', 'pasaporte'); mkdirSync(SAL, { recursive: true });
const DIR = join('validation-results', 'ejemplo-completo'); mkdirSync(DIR, { recursive: true });
const { org, B } = await organizacion();
const R = { comprobaciones: [] };
const ok = (cond, que) => { R.comprobaciones.push({ que, ok: !!cond }); console.log(`${cond ? 'OK  ' : 'FALLA'} ${que}`); if (!cond) process.exitCode = 1; };

// 1) Exportadora: candidatos (READY + aprobado + concesión vigente del comprador)
const cands = exige(await q('eudr.cooperativa', 'GET', `${B}/passports/candidates`), [200], 'candidatos').candidates;
const cand = cands.find((c) => c.case_number === 'DD-2026-00003');
ok(cand, `el expediente DD-2026-00003 es candidato (instantánea ${cand?.snapshot_number})`);
ok(!cands.some((c) => c.case_number === 'DD-2026-00004'), 'el expediente no apto DD-2026-00004 NO es candidato');
const compra = cand.buyers.find((b) => b.grantee_email.startsWith('comprador.importador'));
ok(compra, 'el comprador europeo tiene concesión vigente sobre esa instantánea');

const BLOQUES = ['REGION_CANTON', 'PRODUCERS', 'PLOTS_AREA', 'HARVEST', 'PROCESS', 'SATELLITE', 'RISK', 'SHIPMENT', 'EXPORTER'];
const MENSAJE = 'Cacao fino de aroma cultivado por familias de la Cooperativa Río Verde, fermentado y secado en nuestro centro de acopio.';
let pasaportes = exige(await q('eudr.cooperativa', 'GET', `${B}/passports`), [200], 'lista').passports;
let p = pasaportes.find((x) => x.dd_snapshot_id === cand.snapshot_id && x.status === 'PUBLISHED');
if (!p) {
  const prev = exige(await q('eudr.cooperativa', 'POST', `${B}/passports/preview`, { dd_snapshot_id: cand.snapshot_id, blocks: BLOQUES, origin_message: MENSAJE }), [200, 201], 'vista previa');
  paso('eudr.cooperativa', `vista previa ${prev.preview_hash.slice(0, 12)}…`);
  p = exige(await q('eudr.cooperativa', 'POST', `${B}/passports`, { operation_id: uuid(), dd_snapshot_id: cand.snapshot_id, grant_id: compra.grant_id, blocks: BLOQUES, origin_message: MENSAJE }), [201], 'propuesta').passport;
  paso('eudr.cooperativa', `propone ${p.passport_code} (${p.status})`);
  ok(p.status === 'PENDING_BUYER', 'la propuesta queda pendiente del comprador');
  ok((await q('eudr.cooperativa', 'GET', `${B}/passports/${p.id}/qr.svg`)).s === 409, 'sin aprobación de la marca no hay QR (409)');
  const delComprador = exige(await q('comprador.importador', 'GET', '/api/v1/buyer-passports'), [200], 'comprador lista').passports.find((x) => x.id === p.id);
  ok(delComprador && !JSON.stringify(delComprador).includes('@'), 'el comprador ve la propuesta, sin correos de personas de la exportadora');
  const ap = exige(await q('comprador.importador', 'POST', `/api/v1/buyer-passports/${p.id}/approve`, {
    expected_preview_hash: delComprador.preview_hash, brand_name: 'Chocolates Europa', product_name: 'Tableta 70 % cacao Ecuador · Manabí', product_kind: 'CHOCOLATE',
  }), [200, 201], 'aprobación').passport;
  paso('comprador.importador', `aprueba ${ap.passport_code} → ${ap.status}`);
  p = exige(await q('eudr.cooperativa', 'GET', `${B}/passports/${p.id}`), [200], 'detalle').passport;
}
ok(p.status === 'PUBLISHED' && p.public_url, `${p.passport_code} PUBLICADO en ${p.public_url}`);
R.pasaporte = { code: p.passport_code, status: p.status, public_url: p.public_url, blocks: p.blocks };

// 2) Consumidor: lectura pública SIN sesión
const token = p.public_url.split('/p/')[1];
const pub = await fetch(`${API}/api/v1/public/passports/${token}`);
const pj = await pub.json();
ok(pub.status === 200 && pj.status === 'PUBLISHED', 'la ruta pública responde sin sesión (200)');
ok(pj.content.brand?.brand_name === 'Chocolates Europa', 'el contenido publicado lleva la marca del comprador');
R.contenido_publicado = pj.content; R.huella = pj.content_hash;
// Lista blanca: ningún nombre de productor, código de parcela/entrega/lote ni coordenada.
const productores = lista(exige(await q('admin.cooperativa', 'GET', `${B}/producers?limit=100`), [200], 'productores'));
const parcelas = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
const texto = JSON.stringify(pj);
const fugas = [...productores.map((x) => x.legal_name), ...productores.map((x) => x.producer_code), ...parcelas.map((x) => x.plot_code), 'LOT-2026-00009', 'EMB-2026-', 'DEL-', '"coordinates"']
  .filter((x) => x && texto.includes(x));
ok(fugas.length === 0, `sin nombres de productores, códigos internos ni coordenadas (fugas: ${fugas.length})`);
ok(!/certificad|libre de deforestaci|conforme (a la )?EUDR/i.test(JSON.stringify(pj.content)), 'el contenido no afirma certificación ni conformidad');
ok((await fetch(`${API}/api/v1/public/passports/AAAAAAAAAAAAAAAA`)).status === 404, 'un token inventado responde 404');

// 3) QR del empaque: decodifica exactamente al enlace público (decodificador independiente)
const svg = (await q('comprador.importador', 'GET', `/api/v1/buyer-passports/${p.id}/qr.svg`)).b;
const lado = Number(/viewBox="0 0 (\d+)/.exec(svg)[1]); const esc = 4; const px = lado * esc;
const datos = new Uint8ClampedArray(px * px * 4).fill(255);
for (const m of svg.match(/M(\d+) (\d+)h1v1h-1z/g) ?? []) {
  const [, x, y] = /M(\d+) (\d+)/.exec(m).map(Number);
  for (let dy = 0; dy < esc; dy++) for (let dx = 0; dx < esc; dx++) { const i = ((y * esc + dy) * px + (x * esc + dx)) * 4; datos[i] = datos[i + 1] = datos[i + 2] = 0; }
}
const leido = jsQR(datos, px, px)?.data;
ok(leido === p.public_url, `el QR del empaque decodifica a ${leido}`);
writeFileSync(join(SAL, `${p.passport_code}-qr.svg`), svg);

// 4) Capturas: consumidor en teléfono (es/en/de), exportadora, comprador y etiqueta imprimible
const browser = await chromium.launch();
const capturas = [];
for (const [idioma, locale] of [['es', 'es-EC'], ['en', 'en-GB'], ['de', 'de-DE']]) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale });
  const page = await ctx.newPage();
  await page.goto(p.public_url); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1200);
  const h1 = await page.locator('h1').first().innerText();
  const archivo = `01-consumidor-telefono-${idioma}.jpg`;
  await page.screenshot({ path: join(SAL, archivo), fullPage: true, type: 'jpeg', quality: 75 });
  capturas.push({ archivo, rol: 'consumidor (sin sesión)', encabezado: h1 });
  ok(h1.includes('Tableta 70 %'), `página pública en ${idioma}: «${h1}»`);
  await ctx.close();
}
async function conSesion(cta, ruta, archivo, titulo, alto = 900) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: alto }, deviceScaleFactor: 2, locale: 'es-EC' });
  const page = await ctx.newPage();
  const c = cuentaDemo(cta);
  await page.goto(WEB);
  await page.getByLabel('Correo').fill(c.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(c.contrasena);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await page.goto(WEB + ruta); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1800);
  return { ctx, page, fin: async () => { await page.screenshot({ path: join(SAL, archivo), fullPage: true, type: 'jpeg', quality: 72 }); capturas.push({ archivo, rol: cta, titulo }); await ctx.close(); } };
}
{
  const s = await conSesion('eudr.cooperativa', `/organizaciones/${org.id}/pasaportes`, '02-exportadora-pasaportes.jpg', 'Exportadora: pasaportes, estado y lecturas');
  ok(await s.page.getByText(p.passport_code).count() > 0, 'la exportadora ve el pasaporte en su pantalla');
  await s.fin();
}
{
  const s = await conSesion('comprador.importador', '/compartido', '03-comprador-pasaportes.jpg', 'Comprador europeo: pasaportes en «Compartido contigo»');
  ok(await s.page.getByText('Pasaportes de origen para tus empaques (QR)').count() > 0, 'el comprador ve la sección de pasaportes');
  await s.page.getByRole('button', { name: 'Ver detalle' }).first().click(); await s.page.waitForTimeout(800);
  await s.fin();
}
{
  const s = await conSesion('comprador.importador', `/etiqueta/pasaporte/${p.id}`, '04-etiqueta-empaque.jpg', 'Comprador: QR vectorial y hoja de etiquetas del empaque');
  ok(await s.page.locator('.pas-etiqueta svg').count() >= 1, 'la hoja de etiquetas muestra el QR');
  await s.fin();
}
{
  // QR INTERNO (RF-33) en el detalle del embarque: plegado, se despliega y muestra el QR; exige sesión y permiso.
  const f6 = JSON.parse(readFileSync(join(DIR, 'fase6.json'), 'utf8'));
  const s = await conSesion('admin.cooperativa', `/organizaciones/${org.id}/embarques/${f6.embarque.id}`, '05-qr-interno-embarque.jpg', 'QR interno del embarque (uso interno: exige sesión y permiso)', 700);
  await s.page.getByText('Referencia pública y QR interno').click();
  await s.page.getByRole('button', { name: 'Ver código QR' }).click(); await s.page.waitForTimeout(1200);
  ok(await s.page.locator('#ref-qr svg').count() === 1, 'el embarque muestra su QR interno');
  await s.page.locator('details.card').scrollIntoViewIfNeeded();
  await s.fin();
}
await browser.close();
R.capturas = capturas;
R.fecha = new Date().toISOString();
writeFileSync(join(DIR, 'fase9.json'), JSON.stringify(R, null, 1));
writeFileSync(join(SAL, 'indice.json'), JSON.stringify(capturas, null, 1));
console.log(`\n${R.comprobaciones.filter((c) => c.ok).length}/${R.comprobaciones.length} comprobaciones correctas`);
