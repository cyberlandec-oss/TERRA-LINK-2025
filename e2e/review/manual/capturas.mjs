// Manual de usuario: capturas de solo lectura por rol (no pulsa nada que cree o cambie datos).
// Uso: node e2e/review/manual/capturas.mjs [cuenta…]   Salida: SALIDA (fuera del repositorio).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cuentaDemo } from '../consulta-api.mjs';
const WEB = 'http://localhost:3000';
const SALIDA = process.env.SALIDA ?? '/tmp/claude-0/s/851102627085/scratchpad/manual/img/';
mkdirSync(SALIDA, { recursive: true });
const RV = '/organizaciones/ac16fc5c-6d8f-4278-8b15-e8bbc6f3874a', AC = '/organizaciones/9fdb2949-31a7-4975-9b76-9f00e49612bf',
  EX = '/organizaciones/d188e93d-14e1-471d-bca7-f366f8740e06', IM = '/organizaciones/333ae0ea-e7af-43b2-9e11-03ab243eafbb';
const PLAN = {
  'superadmin.revision': [['organizaciones', '/organizaciones'], ['usuarios', '/plataforma/usuarios'], ['demos', '/plataforma/demos'],
    ['catalogo-riesgo', '/plataforma/catalogo-riesgo'], ['geolocalizacion', '/plataforma/geolocalizacion'], ['observabilidad', '/plataforma/observabilidad'],
    ['perfil-juridico', '/plataforma/perfil-juridico'], ['org-rv', RV], ['acceso-plataforma', RV + '/acceso-plataforma'], ['incorporar-admin', AC + '/miembros'], ['cuenta', '/cuenta']],
  'admin.cooperativa': [['inicio', RV], ['miembros', RV + '/miembros'], ['onboarding', RV + '/onboarding'], ['perfil-juridico', RV + '/perfil-juridico'],
    ['centros', RV + '/centros'], ['productos', RV + '/productos'], ['documentos', RV + '/documentos'], ['concesiones', RV + '/concesiones'],
    ['intercambio', RV + '/intercambio'], ['integracion', RV + '/integracion'], ['importar-parcelas', RV + '/importar-parcelas'], ['limites', RV + '/limites'],
    ['presupuesto', RV + '/presupuesto'], ['coste', RV + '/coste'], ['reportes', RV + '/reportes'], ['indicadores', RV + '/indicadores'],
    ['analisis-autorizados', RV + '/analisis-autorizados'], ['pasaportes', RV + '/pasaportes'], ['cuenta', '/cuenta']],
  'supervisor.cooperativa': [['inicio', RV], ['productores', RV + '/productores'], ['coincidencias', RV + '/productores/coincidencias'],
    ['lotes', RV + '/lotes'], ['lote', RV + '/lotes/e8087101-aa93-487f-8f8e-7b067c718875'], ['procesos', RV + '/procesos'],
    ['proceso', RV + '/procesos/8cb23598-59c5-4ec3-b909-dec5ecbb3aa6'], ['inventario', RV + '/inventario'], ['historico', RV + '/historico'],
    ['simulacion', RV + '/simulacion'], ['hitos', RV + '/trazabilidad/hitos']],
  'tecnico1.cooperativa': [['inicio', RV], ['productor', RV + '/productores/a7f3d8f4-757e-442b-87af-fe1fc9c2dd18'], ['parcelas', RV + '/parcelas'],
    ['parcela', RV + '/parcelas/58a30d4d-c5b4-4bf4-93a7-35967e1d2ed2'], ['geolocalizacion', RV + '/geolocalizacion'], ['captura', RV + '/captura'],
    ['mitigaciones', RV + '/mitigaciones']],
  'eudr.cooperativa': [['inicio', RV], ['documentos', RV + '/documentos'], ['evidencias', RV + '/evidencias'], ['legalidad', RV + '/legalidad'],
    ['riesgo', RV + '/riesgo'], ['riesgo-lote', RV + '/riesgo/e8087101-aa93-487f-8f8e-7b067c718875'], ['diligencia', RV + '/diligencia'],
    ['expediente', RV + '/diligencia/4251e79d-5762-4f31-aae3-b7918b4795a5'], ['mitigaciones', RV + '/mitigaciones'], ['eudr-is', RV + '/eudr-is'],
    ['pasaportes', RV + '/pasaportes'], ['embarques', RV + '/embarques'], ['embarque', RV + '/embarques/cc863a05-ea61-4d78-9b8c-5e119630e5d6']],
  'auditor.cooperativa': [['inicio', RV], ['auditoria', RV + '/auditoria'], ['expediente', RV + '/diligencia/a5ad304d-907e-4c5e-b25c-16bfefea4704']],
  'recepcion.acopio': [['inicio', RV], ['entregas', RV + '/entregas'], ['entrega', RV + '/entregas/9f01a880-b97a-459a-bfd2-d6d48218bc82']],
  'calidad.acopio': [['inicio', RV], ['entrega', RV + '/entregas/9f01a880-b97a-459a-bfd2-d6d48218bc82']],
  'admin.acopio': [['inicio', AC], ['centros', AC + '/centros'], ['miembros', AC + '/miembros']],
  'admin.exportadora': [['inicio', EX], ['traspasos', EX + '/traspasos'], ['concesiones', EX + '/concesiones']],
  'trazabilidad.exportadora': [['inicio', EX], ['lotes', EX + '/lotes']],
  'eudr.exportadora': [['inicio', EX], ['diligencia', EX + '/diligencia']],
  'exportacion.exportadora': [['inicio', EX], ['embarques', EX + '/embarques']],
  'auditor.exportadora': [['inicio', EX]],
  'admin.importador': [['inicio', IM], ['compartido', '/compartido']],
  'comprador.importador': [['inicio', '/organizaciones'], ['compartido', '/compartido']],
  'coordinador.multi': [['organizaciones', '/organizaciones']],
  'productor.cooperativa': [['mi-finca', RV + '/mi-finca']],
};
const browser = await chromium.launch();
const publico = async () => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-EC' }); const p = await ctx.newPage();
  await p.goto(WEB + '/'); await p.waitForTimeout(1500); await p.screenshot({ path: SALIDA + 'publico-login.png' });
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'es-EC' }); const q = await m.newPage();
  await q.goto(WEB + '/p/dp9bgXVK6bw42koB'); await q.waitForTimeout(2500); await q.screenshot({ path: SALIDA + 'publico-pasaporte.png', fullPage: true });
  await ctx.close(); await m.close(); };
const cuentas = process.argv.slice(2).length ? process.argv.slice(2) : ['publico', ...Object.keys(PLAN)];
for (const cta of cuentas) {
  if (cta === 'publico') { await publico(); console.log('publico ok'); continue; }
  const movil = cta === 'productor.cooperativa';
  const ctx = await browser.newContext({ viewport: movil ? { width: 390, height: 844 } : { width: 1440, height: 900 }, locale: 'es-EC', ...(movil ? { isMobile: true, hasTouch: true } : {}) });
  const p = await ctx.newPage(); const c = cuentaDemo(cta);
  await p.goto(WEB + '/'); await p.getByLabel('Correo').fill(c.email); await p.getByLabel('Contraseña', { exact: true }).fill(c.contrasena);
  await p.getByRole('button', { name: 'Iniciar sesión' }).click(); await p.waitForURL((u) => u.pathname !== '/', { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(1500); await p.screenshot({ path: `${SALIDA}${cta}-00-llegada.png` });
  let i = 0;
  for (const [k, ruta] of PLAN[cta]) {
    i++; try {
      await p.goto(WEB + ruta, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {}); await p.waitForTimeout(1800);
      const h = await p.evaluate(() => document.documentElement.scrollHeight);
      await p.screenshot({ path: `${SALIDA}${cta}-${String(i).padStart(2, '0')}-${k}.png`, fullPage: true, clip: { x: 0, y: 0, width: movil ? 390 : 1440, height: Math.min(h, movil ? 2600 : 2400) } });
      writeFileSync(`${SALIDA}${cta}-${String(i).padStart(2, '0')}-${k}.txt`, await p.locator('main').first().innerText().catch(() => ''));
      console.log(cta, k, 'ok', h);
    } catch (e) { console.log(cta, k, 'ERROR', e.message.split('\n')[0]); }
  }
  await ctx.close();
}
await browser.close();
