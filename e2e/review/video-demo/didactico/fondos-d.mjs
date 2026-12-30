// Fondos 1920×1080 del video didáctico: tarjetas (portada, capítulo, lista, reparto, documentos, chat) y, para cada paso,
// la insignia del rol (PNG transparente sobre la grabación de escritorio) o el marco del teléfono con su panel.
// Uso: node fondos-d.mjs [id …]   (sin ids: todos)
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
const D = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/';
const G = JSON.parse(readFileSync(D + 'guion.json', 'utf8'));
const LOGO = 'data:image/svg+xml;base64,' + readFileSync('/tmp/claude-0/s/851102627085/scratchpad/video/largo/terra-link-lockup-oficial-blanco.svg').toString('base64');
const MOVIL = new Set(['d05-ana', 'd12b-consumidor']);
const mcpF = D + 'mcp-respuestas.json'; const mcp = existsSync(mcpF) ? JSON.parse(readFileSync(mcpF, 'utf8')) : null;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const CSS = `:root{--verde:#1f4d3b;--suave:#c9d8cf;--oro:#e0b25a;--tinta:#13261d}*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;font-family:Inter,'Segoe UI',sans-serif;background:transparent}
.fondo{position:absolute;inset:0;background:radial-gradient(1200px 800px at 80% 20%,#2f6b52 0%,#1f4d3b 55%,#16382b 100%)}
.marca{position:absolute;left:90px;bottom:46px;height:38px;opacity:.85}
.centro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;padding:0 160px}
.centro img{width:560px}.lema{font-size:66px;font-weight:800;margin-top:44px;line-height:1.1}.sub{font-size:34px;color:var(--suave);margin-top:22px}
.capnum{font-size:30px;color:var(--oro);font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin-top:40px}
.lista{position:absolute;left:180px;right:180px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;color:#fff}
.lista h1{font-size:60px;font-weight:800;letter-spacing:-.02em;margin-bottom:40px}
.lista li{list-style:none;font-size:34px;line-height:1.3;margin:14px 0;padding-left:56px;position:relative;color:#eef4f0}
.lista li:before{content:'';position:absolute;left:0;top:12px;width:24px;height:24px;border-radius:50%;background:var(--oro)}
.rep{display:grid;grid-template-columns:1fr 1fr;gap:22px 36px}.rep div{background:rgba(255,255,255,.08);border-radius:18px;padding:18px 24px}
.rep b{font-size:30px;display:block}.rep i{font-style:normal;color:var(--oro);font-weight:700;font-size:23px}.rep span{display:block;font-size:22px;color:#dfe9e3;margin-top:6px}
table{border-collapse:collapse;width:100%;font-size:24px;color:#fff}th{text-align:left;color:var(--oro);font-size:21px;text-transform:uppercase;letter-spacing:.08em;padding:0 16px 14px}
td{padding:16px;border-top:1px solid rgba(255,255,255,.18);vertical-align:top;line-height:1.3}td:first-child{font-weight:700;width:24%}
.chat{position:absolute;left:180px;right:180px;top:100px;color:#13261d}
.q{margin-left:auto;width:900px;background:var(--oro);border-radius:28px 28px 6px 28px;padding:26px 34px;font-size:32px;font-weight:600}
.a b{color:#1f4d3b}.a i{color:#5b6d63;font-size:21px}.a{margin-top:36px;width:1400px;background:#fff;border-radius:28px 28px 28px 6px;padding:30px 38px;font-size:23px;line-height:1.4;box-shadow:0 30px 70px rgba(0,0,0,.3);white-space:pre-wrap;max-height:640px;overflow:hidden}
.a .pie{margin-top:16px;font-size:20px;color:#5b6d63;white-space:normal}
.rol{position:absolute;left:36px;bottom:30px;background:rgba(19,38,29,.88);color:#fff;border-radius:40px;padding:12px 26px 12px 18px;font-size:26px;display:flex;align-items:center;gap:14px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
.rol:before{content:'';width:16px;height:16px;border-radius:50%;background:var(--oro)}.rol b{font-weight:800}.rol span{color:var(--suave)}
.izq{position:absolute;left:150px;top:0;width:820px;height:1080px;display:flex;flex-direction:column;justify-content:center;color:#fff}
.chip{display:inline-block;align-self:flex-start;background:var(--oro);color:var(--tinta);font-weight:700;font-size:26px;padding:10px 22px;border-radius:40px}
.titulo{font-size:58px;font-weight:800;line-height:1.1;margin-top:24px}.nota{font-size:30px;line-height:1.4;color:#e4ede7;margin-top:24px}
.tel{position:absolute;left:1180px;top:40px;width:500px;height:1000px;border-radius:62px;background:#0d1512;box-shadow:0 40px 90px rgba(0,0,0,.45)}`;
function resumenMcp(r) {
  const d = r.datos; const cuenta = (xs, k) => xs.reduce((m, x) => ((m[x[k]] = (m[x[k]] || 0) + 1), m), {});
  const cases = d.expedientes?.datos?.cases ?? []; const riesgo = d.riesgo?.datos ?? []; const tareas = d.mi_trabajo?.datos?.total ?? 0;
  const ec = cuenta(cases, 'readiness_label'); const rc = cuenta(riesgo, 'technical_label');
  const lst = (o) => Object.entries(o).map(([k, v]) => `   · ${v} ${k.split(':')[0].toLowerCase()}`).join('\n');
  return `<b>${esc(d.organizacion.name)}</b> — su rol: Responsable EUDR\n\n<b>Expedientes de debida diligencia: ${cases.length}</b>\n${esc(lst(ec))}\n\n<b>Lotes en la vista de riesgo: ${riesgo.length}</b>\n${esc(lst(rc))}\n\n<b>Tareas pendientes en su bandeja:</b> ${tareas}\n\n<i>${esc(r.aviso)}</i>`;
}
const tabla = (items) => `<table><tr><th>Documento</th><th>Quién lo emite y dónde se consigue</th><th>Quién lo sube</th><th>Quién lo revisa</th></tr>${items.map((i) => `<tr>${i.split('|').map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
function html(e) {
  const marca = `<img class="marca" src="${LOGO}">`;
  if (e.tipo === 'paso') {
    const [n, r, o] = (e.rol || '').split(' · ');
    if (MOVIL.has(e.toma)) return `<div class="fondo"></div><div class="izq"><span class="chip">${esc(r || 'Sin cuenta')}</span><div class="titulo">${esc(n || '')}</div><div class="nota">${esc(o || '')}</div></div><div class="tel"></div>${marca}`;
    return e.rol ? `<div class="rol"><b>${esc(n)}</b><span>${esc([r, o].filter(Boolean).join(' · '))}</span></div>` : '';
  }
  const L = e.layout;
  if (L === 'portada') return `<div class="fondo"></div><div class="centro"><img src="${LOGO}"><div class="lema">${esc(e.titulo)}</div><div class="sub">${esc(e.nota)}</div></div>`;
  if (L === 'capitulo') { const [n, t] = e.titulo.split(' · '); return `<div class="fondo"></div><div class="centro"><img src="${LOGO}" style="width:380px"><div class="capnum">${esc(n)}</div><div class="lema">${esc(t)}</div><div class="sub">${esc(e.nota)}</div></div>`; }
  if (L === 'lista') return `<div class="fondo"></div><div class="lista"><h1>${esc(e.titulo)}</h1><ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>${marca}`;
  if (L === 'reparto') return `<div class="fondo"></div><div class="lista"><h1>${esc(e.titulo)}</h1><div class="rep">${e.items.map((i) => { const [n, r, o, d] = i.split('|'); return `<div><b>${esc(n)}</b><i>${esc(r)} · ${esc(o)}</i><span>${esc(d)}</span></div>`; }).join('')}</div></div>`;
  if (L === 'docs') return `<div class="fondo"></div><div class="lista" style="left:120px;right:120px"><h1>${esc(e.titulo)}</h1>${tabla(e.items)}</div>${marca}`;
  if (L === 'chat') { const txt = mcp ? resumenMcp(JSON.parse(mcp.panorama)) : '(respuesta del conector)';
    return `<div class="fondo"></div><div class="chat"><div class="q">¿Cuál es el panorama de mi organización en Terra Link?</div><div class="a">${txt}<div class="pie">Respuesta real del conector MCP de Terra Link (panorama_organizacion) · solo lectura · datos de ejemplo</div></div></div>`; }
  return `<div class="fondo"></div>`;
}
const solo = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const e of G) { if (solo.length && !solo.includes(e.id)) continue;
  await p.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html(e)}</body></html>`); await p.waitForTimeout(80);
  await p.screenshot({ path: `${D}fondos/${e.id}.png`, omitBackground: true }); }
await b.close(); console.log('fondos', solo.length || G.length);
