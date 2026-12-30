// Fase 8 del EJEMPLO COMPLETO: capturas de la web, SOLO LECTURA, con la cuenta de cada rol que intervino.
//   node e2e/review/ejemplo-completo/8-capturas-por-rol.mjs [http://localhost:3000]
// No cambia datos. Credenciales: CREDENCIALES.csv por la utilidad segura (no se imprimen). Salida: docs/qa/capturas/ejemplo-completo/.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cuentaDemo } from '../consulta-api.mjs';
import { lista, organizacion, q } from './comun.mjs';

const WEB = process.argv[2] ?? 'http://localhost:3000';
const SAL = join('docs', 'qa', 'capturas', 'ejemplo-completo'); mkdirSync(SAL, { recursive: true });
const DIR = join('validation-results', 'ejemplo-completo');
const f3 = JSON.parse(readFileSync(join(DIR, 'fase3.json'), 'utf8'));
const f4 = JSON.parse(readFileSync(join(DIR, 'fase4.json'), 'utf8'));
const f6 = JSON.parse(readFileSync(join(DIR, 'fase6.json'), 'utf8'));
const { org, B } = await organizacion();
const O = `/organizaciones/${org.id}`;
const plot = async () => lista((await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`)).b);
const parcelas = await plot();
const pid = (c) => parcelas.find((p) => p.plot_code === c).id;
const ent = async (code) => lista((await q('admin.cooperativa', 'GET', `${B}/deliveries?q=${code}`)).b)[0].id;

const PASOS = [
  ['01-parcela-satelite-DEMO-PAR-004', 'eudr.cooperativa', `${O}/parcelas/${pid('DEMO-PAR-004')}`, 'Parcela con polígono y análisis satelital real de Whisp'],
  ['02-parcela-punto-PWA-DEMO-062002', 'eudr.cooperativa', `${O}/parcelas/${pid('PWA-DEMO-062002')}`, 'Parcela registrada solo como punto, sin superficie (motivo del lote no apto)'],
  ['03-entrega-en-baba-recepcion', 'recepcion.acopio', `${O}/entregas/${await ent(f3.entregas[0].entrega)}`, 'Entrega en baba: peso de llegada, humedad y soportes'],
  ['04-entrega-seca-calidad', 'calidad.acopio', `${O}/entregas/${await ent(f3.entregas[5].entrega)}`, 'Entrega seca: humedad, fermentación, impurezas y liberación de calidad'],
  ['05-lote-A-beneficio', 'admin.cooperativa', `${O}/lotes/${f3.loteA.id}`, 'Lote A: origen y beneficio (fermentación y secado)'],
  ['06-riesgo-lote-A', 'eudr.cooperativa', `${O}/riesgo/${f3.loteA.id}`, 'Evaluación de riesgo y conclusión humana del lote A'],
  ['07-diligencia-lote-A-aprobada', 'eudr.cooperativa', `${O}/diligencia/${f4.A.caso}`, 'Expediente del lote A: READY, aprobado y paquete exportado'],
  ['08-diligencia-lote-B-no-apto', 'eudr.cooperativa', `${O}/diligencia/${f4.B.caso}`, 'Expediente del lote B: BLOQUEADO (no apto) con sus motivos'],
  ['09-documentos-organizacion', 'admin.cooperativa', `${O}/documentos`, 'Documentos de la organización, productores y parcelas'],
  ['10-embarque-despachado', 'admin.cooperativa', `${O}/embarques/${f6.embarque.id}`, 'Embarque a Hamburgo: preflight en verde y despachado'],
  ['11-concesiones', 'admin.cooperativa', `${O}/concesiones`, 'Concesiones de acceso al comprador europeo'],
  ['12-auditor-diligencia', 'auditor.cooperativa', `${O}/diligencia/${f4.A.caso}`, 'Auditor: consulta del expediente (solo lectura)'],
  ['13-comprador-europeo', 'comprador.importador', '/compartido', 'Comprador europeo: lo que recibió (expediente, polígonos, soportes, embarque)'],
];

const browser = await chromium.launch();
const indice = [];
let actual = null; let ctx; let page;
for (const [nombre, cta, ruta, titulo] of PASOS) {
  if (cta !== actual) {
    if (ctx) await ctx.close();
    ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2, locale: 'es-EC' });
    page = await ctx.newPage();
    const c = cuentaDemo(cta);
    await page.goto(WEB);
    await page.getByLabel('Correo').fill(c.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(c.contrasena);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.waitForURL((u) => !u.pathname.endsWith('/') || u.pathname === '/', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
    actual = cta;
  }
  await page.goto(WEB + ruta);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  const h1 = await page.locator('h1').first().innerText().catch(() => '');
  const error = await page.getByText(/no tienes acceso|no existe|error inesperado/i).count();
  await page.screenshot({ path: join(SAL, `${nombre}.jpg`), fullPage: true, type: 'jpeg', quality: 72 });
  indice.push({ archivo: `${nombre}.jpg`, rol: cta, titulo, encabezado: h1, aviso_de_error: error > 0 });
  console.log(`${error ? 'REVISAR' : 'OK     '} ${nombre.padEnd(36)} ${cta.padEnd(22)} «${h1.slice(0, 60)}»`);
  if (nombre.startsWith('13-')) {
    // Detalle de cada concesión vigente (expediente aprobado, expediente no apto y embarque)
    const n = await page.getByRole('button', { name: 'Ver' }).or(page.getByRole('link', { name: 'Ver' })).count();
    for (let i = 1; i < n; i++) {
      await page.goto(WEB + ruta); await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Ver' }).or(page.getByRole('link', { name: 'Ver' })).nth(i).click();
      await page.waitForLoadState('networkidle'); await page.waitForTimeout(2000);
      const archivo = `13${String.fromCharCode(97 + i)}-comprador-detalle-${i}.jpg`;
      const t = await page.locator('h1, h2').first().innerText().catch(() => '');
      await page.screenshot({ path: join(SAL, archivo), fullPage: true, type: 'jpeg', quality: 72 });
      indice.push({ archivo, rol: cta, titulo: `Comprador europeo: detalle de la concesión ${i + 1}`, encabezado: t });
      console.log(`OK      ${archivo.padEnd(36)} ${cta.padEnd(22)} «${t.slice(0, 60)}»`);
    }
  }
}
await browser.close();
writeFileSync(join(SAL, 'indice.json'), JSON.stringify(indice, null, 1));
