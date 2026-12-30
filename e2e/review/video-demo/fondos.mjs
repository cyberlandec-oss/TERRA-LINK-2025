// Fondos 1920×1080 de cada escena del video largo, con el diseño aprobado del video corto.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const D = '/tmp/claude-0/s/851102627085/scratchpad/video/largo/';
const G = JSON.parse(readFileSync(D + 'guion.json', 'utf8'));
const LOGO = 'data:image/svg+xml;base64,' + readFileSync(D + 'terra-link-lockup-oficial-blanco.svg').toString('base64');
const mcp = JSON.parse(JSON.parse(readFileSync('/tmp/claude-0/s/851102627085/scratchpad/video/mcp-respuestas-2.json', 'utf8')).simular).datos.real;
const CSS = `:root{--verde:#1f4d3b;--suave:#c9d8cf;--oro:#e0b25a;--tinta:#13261d}*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;font-family:Inter,'Segoe UI',sans-serif}
.fondo{position:absolute;inset:0;background:radial-gradient(1200px 800px at 80% 20%,#2f6b52 0%,#1f4d3b 55%,#16382b 100%)}
.izq{position:absolute;left:150px;top:0;width:700px;height:1080px;display:flex;flex-direction:column;justify-content:center;color:#fff}
.izq.angosta{left:90px;width:460px}
.chip{display:inline-block;align-self:flex-start;background:var(--oro);color:var(--tinta);font-weight:700;font-size:26px;padding:10px 22px;border-radius:40px}
.paso{font-size:24px;color:var(--suave);margin-top:34px;letter-spacing:.12em;text-transform:uppercase}
.titulo{font-size:62px;font-weight:800;line-height:1.08;margin-top:14px;letter-spacing:-.02em}
.izq.angosta .titulo{font-size:48px}
.nota{font-size:30px;line-height:1.4;color:#e4ede7;margin-top:26px}.izq.angosta .nota{font-size:26px}
.tel{position:absolute;left:1120px;top:50px;width:470px;height:980px;border-radius:60px;background:#0d1512;padding:18px;box-shadow:0 40px 90px rgba(0,0,0,.45)}
.tel .pant{width:100%;height:100%;border-radius:44px;background:#fff}
.nav{position:absolute;left:600px;top:150px;width:1240px;height:744px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 40px 90px rgba(0,0,0,.35)}
.barra{height:46px;background:#edf1ec;display:flex;align-items:center;gap:9px;padding:0 18px}.barra i{width:13px;height:13px;border-radius:50%;background:#c9d8cf;display:block}
.barra span{margin-left:16px;font-size:17px;color:#52675c}
.marca{position:absolute;left:90px;bottom:46px;height:38px;opacity:.85}
.centro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;padding:0 160px}
.centro img{width:560px}.lema{font-size:66px;font-weight:800;margin-top:44px;line-height:1.1}.sub{font-size:34px;color:var(--suave);margin-top:22px}
.capnum{font-size:30px;color:var(--oro);font-weight:700;letter-spacing:.14em;text-transform:uppercase;margin-top:40px}
.lista{position:absolute;left:180px;right:180px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;color:#fff}
.lista h1{font-size:64px;font-weight:800;letter-spacing:-.02em;margin-bottom:46px}
.lista li{list-style:none;font-size:34px;line-height:1.3;margin:14px 0;padding-left:56px;position:relative;color:#eef4f0}
.lista li:before{content:'';position:absolute;left:0;top:12px;width:24px;height:24px;border-radius:50%;background:var(--oro)}
.chat{position:absolute;left:180px;right:180px;top:110px;color:#13261d}
.q{margin-left:auto;width:900px;background:var(--oro);border-radius:28px 28px 6px 28px;padding:26px 34px;font-size:32px;font-weight:600}
.a{margin-top:36px;width:1300px;background:#fff;border-radius:28px 28px 28px 6px;padding:30px 38px;font-size:25px;line-height:1.4;box-shadow:0 30px 70px rgba(0,0,0,.3)}
.a b{color:#1f4d3b}.a .tag{display:inline-block;background:#fbe3e3;color:#8a1f1f;border-radius:20px;padding:3px 14px;font-weight:700;font-size:22px}
.a ul{margin:14px 0 0 0}.a li{list-style:none;margin:6px 0;padding-left:26px;position:relative}.a li:before{content:'•';position:absolute;left:4px;color:#c0392b}
.a .pie{margin-top:16px;font-size:20px;color:#5b6d63}.via{color:#c9d8cf;font-size:22px;margin-top:22px}`;
const corta = (t, n = 95) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[,:;]$/, '') + '…');
const html = (e) => {
  const marca = `<img class="marca" src="${LOGO}">`;
  if (e.layout === 'portada') return `<div class="fondo"></div><div class="centro"><img src="${LOGO}"><div class="lema">${e.titulo}</div><div class="sub">${e.nota}</div></div>`;
  if (e.layout === 'capitulo') { const [n, t] = e.titulo.split(' · '); return `<div class="fondo"></div><div class="centro"><img src="${LOGO}" style="width:380px"><div class="capnum">${n}</div><div class="lema">${t}</div><div class="sub">${e.nota}</div></div>`; }
  if (e.layout === 'lista') return `<div class="fondo"></div><div class="lista"><h1>${e.titulo}</h1><ul>${e.extra.items.map((i) => `<li>${i}</li>`).join('')}</ul></div>${marca}`;
  if (e.layout === 'chat') { const pend = mcp.requirements.filter((r) => r.status !== 'MET');
    return `<div class="fondo"></div><div class="chat"><div class="q">¿Qué le falta al lote LOT-2026-00012 para estar listo?</div>
    <div class="a"><span class="tag">BLOCKED</span> &nbsp;<b>LOT-2026-00012</b> cumple <b>${mcp.summary.met} de ${mcp.summary.total}</b> requisitos. Pendientes:
    <ul>${pend.map((r) => `<li><b>${r.label}</b> — ${corta(r.detail.replace(/\s*\(.*?\)/g, ''))}</li>`).join('')}</ul>
    <div class="pie">Respuesta real del conector MCP de Terra Link (simular_preparacion_lote) · datos minimizados · solo lectura</div></div>
    <div class="via">Asistente de IA ⟷ conector MCP ⟷ Terra Link</div></div>`; }
  const izq = `<div class="izq${e.layout === 'nav' ? ' angosta' : ''}"><span class="chip">${e.chip}</span><div class="paso">${e.paso}</div><div class="titulo">${e.titulo}</div><div class="nota">${e.nota}</div></div>`;
  if (e.layout === 'tel') return `<div class="fondo"></div>${izq}<div class="tel"><div class="pant"></div></div>${marca}`;
  return `<div class="fondo"></div>${izq}<div class="nav"><div class="barra"><i></i><i></i><i></i><span>Terra Link · DEMO Cooperativa Río Verde</span></div></div>`;
};
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
for (const e of G) { await p.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html(e)}</body></html>`); await p.waitForTimeout(120);
  await p.screenshot({ path: `${D}fondos/${e.id}.png` }); }
await b.close(); console.log('fondos', G.length);
