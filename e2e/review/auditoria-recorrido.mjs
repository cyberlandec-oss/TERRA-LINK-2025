// Auditoría de recorrido por rol (2026-12-28): contra la aplicación local levantada (web :3000, API :4000).
//   node e2e/review/auditoria-recorrido.mjs [http://localhost:3000] [salida.json]
// Lee CREDENCIALES.csv (nunca imprime contraseñas). Por cada fila (usuario + organización) inicia sesión, abre la
// organización y recorre en anchura los enlaces internos que la interfaz le ofrece (menú y contenido), sin enviar
// formularios ni pulsar botones: solo navegación. Registra por página: respuestas de la API ≥ 400, errores de
// JavaScript, avisos de error visibles, páginas «no encontrada» y textos de función pendiente.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = process.argv[2] ?? 'http://localhost:3000';
const OUT = process.argv[3] ?? join(root, 'docs', 'qa', 'auditoria-recorrido-resultados.json');
const MAX_PAGES = Number(process.env.MAX_PAGES ?? 90);

function parseCsv(text) {
  const rows = []; let row = []; let f = ''; let q = false; const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x)) rows.push(row); row = []; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const accounts = parseCsv(readFileSync(join(root, 'CREDENCIALES.csv'), 'utf8'));
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const PENDING = /Pendiente de implementación|Próximamente|En construcción|todavía no tiene pantallas|No implementado|TODO\b/i;
const ERRTEXT = /No se pudo|Ocurrió un error|Error inesperado|Algo salió mal|Something went wrong|Application error/i;
const norm = (u) => { const x = new URL(u); x.hash = ''; return x.pathname + x.search; };
// Patrón de ruta para agrupar páginas de detalle (ids → :id).
const pattern = (p) => p.split('?')[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id').replace(/\/\d+(?=\/|$)/g, '/:n');

const browser = await chromium.launch();
const results = [];
for (const a of accounts) {
  if (only && !only.test(a.email)) continue;
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const tag = `${a.email.split('@')[0]} @ ${a.organizacion}`;
  const rec = { cuenta: a.email.split('@')[0], rol: a.rol.split(' ')[0], organizacion: a.organizacion, paginas: [], login: null };
  let current = null;
  page.on('response', (r) => {
    const u = r.url();
    if (!current || !u.includes('/api/')) return;
    if (r.status() >= 400) current.api.push(`${r.status()} ${r.request().method()} ${new URL(u).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id')}`);
  });
  page.on('pageerror', (e) => current?.js.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && current && !/Failed to load resource/.test(m.text())) current.js.push(m.text().slice(0, 200)); });
  try {
    await page.goto(BASE + '/');
    await page.getByLabel('Correo').fill(a.email);
    await page.getByLabel('Contraseña').fill(a.contrasena);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.waitForURL((u) => !u.pathname.match(/^\/$/) || false, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    rec.login = page.url().replace(BASE, '');
    // Organización de la fila
    let start = rec.login;
    if (!a.organizacion.startsWith('(')) {
      await page.goto(BASE + '/organizaciones');
      await page.waitForTimeout(1200);
      const href = await page.locator('a[href^="/organizaciones/"]').filter({ hasText: a.organizacion.replace(/ \(.*\)$/, '') }).first().getAttribute('href').catch(() => null);
      start = href ?? rec.login;
      rec.org_url = href ? pattern(href) : 'NO_ENCONTRADA';
    }
    const queue = [start]; const desde = new Map(); const seen = new Set(); const seenPattern = new Map();
    while (queue.length && rec.paginas.length < MAX_PAGES) {
      const path = queue.shift();
      if (seen.has(path)) continue; seen.add(path);
      const pat = pattern(path);
      const n = seenPattern.get(pat) ?? 0;
      if (n >= 2) continue; // como mucho dos instancias de cada página de detalle
      seenPattern.set(pat, n + 1);
      current = { ruta: pat, desde: desde.get(path) ?? null, api: [], js: [] };
      const resp = await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }).catch((e) => ({ status: () => 0, e }));
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(300);
      current.http = resp?.status?.() ?? 0;
      const main = (await page.locator('main').first().innerText().catch(() => '')) || '';
      current.h1 = (await page.locator('h1').first().innerText().catch(() => '')).slice(0, 90);
      if (/no (se )?encontr|404|not found/i.test(current.h1) || current.http === 404) current.no_encontrada = true;
      const pend = main.match(PENDING); if (pend) current.pendiente = pend[0];
      const err = await page.locator('.error[role="alert"], [role="alert"].error').allInnerTexts().catch(() => []);
      if (err.length) current.aviso_error = err.map((t) => t.slice(0, 160));
      else { const et = main.match(ERRTEXT); if (et) current.texto_error = et[0]; }
      current.vacia = main.trim().length < 40;
      rec.paginas.push(current);
      const links = await page.$$eval('a[href]', (as) => as.map((x) => x.getAttribute('href')));
      for (const h of links) {
        if (!h || h.startsWith('http') && !h.startsWith(BASE) || h.startsWith('mailto:') || h.startsWith('tel:') || h.startsWith('#') || h.startsWith('blob:') || h.startsWith('data:')) continue;
        if (/\/api\/|descargar|download|export|\.(pdf|json|geojson|csv|zip|xlsx)(\?|$)/i.test(h)) continue;
        let p; try { p = norm(new URL(h, BASE + path).toString()); } catch { continue; }
        if (p === '/' || p.startsWith('/acceso') || p.startsWith('/autorizar') || p.startsWith('/invitacion')) continue;
        if (!seen.has(p)) { queue.push(p); if (!desde.has(p)) desde.set(p, pat); }
      }
    }
  } catch (e) { rec.fallo = String(e.message).slice(0, 300); }
  const prob = rec.paginas.filter((p) => p.api.length || p.js.length || p.no_encontrada || p.aviso_error || p.texto_error || p.pendiente || p.vacia || p.http >= 400);
  console.log(`${tag}: ${rec.paginas.length} páginas, ${prob.length} con observaciones${rec.fallo ? ' · FALLO ' + rec.fallo : ''}`);
  results.push(rec);
  await ctx.close();
}
await browser.close();
writeFileSync(OUT, JSON.stringify({ base: BASE, fecha: new Date().toISOString(), resultados: results }, null, 2));
console.log('Resultados en', OUT);
