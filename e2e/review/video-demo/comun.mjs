// Grabación del video de la demostración guiada: sesión por rol con cuentas DEMO, toques visibles y marcas de escena.
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { cuentaDemo } from '../consulta-api.mjs';
export const WEB = 'http://localhost:3000';
export const OUT = '/tmp/claude-0/s/851102627085/scratchpad/video/tomas/';
export const DOCS = '/tmp/claude-0/s/851102627085/scratchpad/video/docs/';
export const EXPLORAR = process.env.EXPLORAR === '1';
mkdirSync(OUT, { recursive: true });
const TOQUE = () => { addEventListener('pointerdown', (e) => { const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(224,178,90,.45);border:3px solid #e0b25a;z-index:99999;pointer-events:none;transition:all .6s ease-out`;
  document.documentElement.appendChild(d); requestAnimationFrame(() => { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }); setTimeout(() => d.remove(), 700); }, true); };
let browser;
export async function toma(nombre, cta, { movil = false } = {}) {
  browser ??= await chromium.launch();
  const vp = movil ? { width: 390, height: 844 } : { width: 1440, height: 810 };
  const dir = OUT + 'raw-' + nombre;
  rmSync(dir, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: vp, locale: 'es-EC', ...(movil ? { isMobile: true, hasTouch: true } : {}),
    ...(EXPLORAR ? {} : { recordVideo: { dir, size: vp } }), acceptDownloads: true });
  await ctx.addInitScript(TOQUE);
  const p = await ctx.newPage(); const t0 = Date.now(); const marcas = [];
  const w = (ms) => p.waitForTimeout(EXPLORAR ? Math.min(ms, 300) : ms);
  let n = 0;
  const api = {
    p, ctx, w,
    marca: async (k) => { marcas.push([k, (Date.now() - t0) / 1000]); console.log(`  ${nombre}:${k} ${((Date.now() - t0) / 1000).toFixed(1)}`);
      if (EXPLORAR) await p.screenshot({ path: `${OUT}exp-${nombre}-${String(++n).padStart(2, '0')}-${k}.png`, fullPage: true }); },
    tocar: async (loc) => { await loc.scrollIntoViewIfNeeded(); await w(450); await loc.click(); await w(350); },
    escribir: async (loc, texto) => { await loc.scrollIntoViewIfNeeded(); await w(250); if (['month', 'date'].includes(await loc.getAttribute('type'))) { await loc.fill(String(texto)); await w(600); return; } await loc.click(); await loc.fill(''); await loc.pressSequentially(String(texto), { delay: EXPLORAR ? 0 : 28 }); await w(250); },
    elegir: async (loc, valor) => { await loc.scrollIntoViewIfNeeded(); await w(300); await loc.selectOption(valor); await w(500); },
    ver: async (loc, ms = 1800) => { await loc.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -120)); await w(ms); },
    desliza: async (px, pasos = 20) => { for (let i = 0; i < pasos; i++) { await p.mouse.wheel(0, px / pasos); await w(60); } },
    arriba: async () => { await p.evaluate(() => window.scrollTo({ top: 0 })); await w(600); },
    fin: async () => { await api.marca('fin'); writeFileSync(`${OUT}marcas-${nombre}.json`, JSON.stringify(marcas)); await ctx.close();
      if (!EXPLORAR) { const f = readdirSync(dir).find((x) => x.endsWith('.webm')); renameSync(`${dir}/${f}`, `${OUT}${nombre}.webm`); rmSync(dir, { recursive: true, force: true }); } },
  };
  if (movil) await p.mouse.move(0, 0); else await p.mouse.move(900, 450);
  if (cta) {
    const c = cuentaDemo(cta);
    await p.goto(WEB + '/'); await p.getByLabel('Correo').fill(c.email); await p.getByLabel('Contraseña', { exact: true }).fill(c.contrasena);
    await p.getByRole('button', { name: 'Iniciar sesión' }).click(); await p.waitForURL((u) => u.pathname !== '/', { timeout: 30000 }); await w(800);
  }
  return api;
}
export async function cerrar() { await browser?.close(); }
/** Entra a la organización por su nombre visible y devuelve su id. */
export async function entrarOrg(t, nombre) {
  const link = t.p.locator('main').getByRole('link', { name: nombre }).first();
  if (await link.count()) { await t.tocar(link); await t.p.waitForURL(/organizaciones\/[0-9a-f-]{36}/); }
  await t.w(1200);
  return t.p.url().match(/organizaciones\/([0-9a-f-]{36})/)[1];
}
