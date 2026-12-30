// Video DIDÁCTICO (2026-12-30): mismo grabador que la versión anterior, con tres cosas más para quien nunca vio la plataforma:
//  1. el ritmo lo marca la narración: cada paso dura lo que dura su voz (generada antes de grabar) y nunca se acelera;
//  2. acercamiento real de la pantalla sobre el campo que se explica, con el campo resaltado;
//  3. una tarjeta en pantalla con «Qué va aquí», «Dónde se consigue» y «Quién lo hace / quién lo revisa».
import { existsSync, readFileSync } from 'node:fs';
import { toma as tomaBase } from '../comun.mjs';

export const DIR_D = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/';
const DUR = existsSync(DIR_D + 'duraciones.json') ? JSON.parse(readFileSync(DIR_D + 'duraciones.json', 'utf8')) : {};
const MARGEN = 0.9;   // segundos de respiro después de cada frase
export const ENSAYO = process.env.ENSAYO === '1';   // ensayo: recorre todo sin pulsar lo que crea o cambia datos

// Estilos que se inyectan en la página (la tarjeta vive FUERA de <body> para no escalarse con el acercamiento).
const ESTILOS = `
  body.tl-zoom { transition: transform 1.1s cubic-bezier(.33,.0,.2,1); will-change: transform; }
  .tl-foco { outline: 4px solid #e0b25a !important; outline-offset: 4px !important; border-radius: 6px; box-shadow: 0 0 0 10px rgba(224,178,90,.22) !important; transition: outline-color .3s; }
  #tl-tarjeta { position: fixed; z-index: 2147483000; max-width: 470px; background: #12301f; color: #f3efe3; border-radius: 16px;
    border-left: 8px solid #e0b25a; padding: 18px 22px 16px; font: 16px/1.42 system-ui, -apple-system, 'Segoe UI', sans-serif;
    box-shadow: 0 18px 40px rgba(0,0,0,.35); opacity: 0; transform: translateY(14px); transition: opacity .45s, transform .45s; pointer-events: none; }
  #tl-tarjeta.ver { opacity: 1; transform: none; }
  #tl-tarjeta h5 { margin: 0 0 10px; font-size: 19px; color: #e0b25a; letter-spacing: .2px; }
  #tl-tarjeta dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; }
  #tl-tarjeta dt { font-weight: 700; color: #b9d4c0; white-space: nowrap; }
  #tl-tarjeta dd { margin: 0; }
  @media (max-width: 520px) {
    #tl-tarjeta { max-width: none; left: 10px !important; right: 10px !important; padding: 12px 14px 10px; font-size: 13.5px; border-left-width: 6px; }
    #tl-tarjeta h5 { font-size: 15.5px; margin-bottom: 6px; }
    #tl-tarjeta dt { white-space: normal; }
  }
`;

export async function toma(nombre, cuenta, opciones = {}) {
  const t = await tomaBase(nombre, cuenta, opciones);
  const { p } = t;
  const inyectar = async () => { await p.addStyleTag({ content: ESTILOS }).catch(() => {}); };
  p.on('load', () => { void inyectar(); });
  await inyectar();

  /** Acerca la pantalla al elemento (factor 1 = sin acercamiento), lo resalta y muestra la tarjeta. */
  t.explicar = async (loc, tarjeta = null, { zoom = 1.55 } = {}) => {
    await loc.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -140)); await t.w(350);
    const el = await loc.elementHandle();
    await p.evaluate(({ el, zoom, tarjeta }) => {
      document.querySelectorAll('.tl-foco').forEach((x) => x.classList.remove('tl-foco'));
      el.classList.add('tl-foco');
      const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2 + window.scrollX; const cy = r.top + r.height / 2 + window.scrollY;
      document.body.classList.add('tl-zoom');
      document.body.style.transformOrigin = `${cx}px ${cy}px`;
      document.body.style.transform = zoom > 1 ? `scale(${zoom})` : '';
      let c = document.getElementById('tl-tarjeta');
      if (!tarjeta) { if (c) c.classList.remove('ver'); return; }
      if (!c) { c = document.createElement('div'); c.id = 'tl-tarjeta'; document.documentElement.appendChild(c); }
      const esc = (s) => String(s).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
      c.innerHTML = `<h5>${esc(tarjeta.titulo)}</h5><dl>${tarjeta.filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
      // La tarjeta se pone del lado contrario al campo para no taparlo.
      const derecha = r.left + r.width / 2 < innerWidth / 2;
      c.style.left = derecha ? '' : '24px'; c.style.right = derecha ? '24px' : '';
      c.style.top = r.top + r.height / 2 < innerHeight / 2 ? '' : '24px'; c.style.bottom = r.top + r.height / 2 < innerHeight / 2 ? '24px' : '';
      requestAnimationFrame(() => c.classList.add('ver'));
    }, { el, zoom, tarjeta });
    await p.waitForTimeout(1150);   // la animación dura 1,1 s: se espera siempre, también en ensayo
  };
  /** Vuelve a la vista normal (sin acercamiento, sin resaltado, sin tarjeta). */
  t.normal = async () => {
    await p.evaluate(() => {
      document.querySelectorAll('.tl-foco').forEach((x) => x.classList.remove('tl-foco'));
      document.body.style.transform = ''; document.getElementById('tl-tarjeta')?.classList.remove('ver');
    }).catch(() => {});
    await p.waitForTimeout(1150);
  };
  /** Clic que CREA o CAMBIA datos: en ensayo (ENSAYO=1) solo se resalta, no se pulsa. Devuelve true si se pulsó. */
  t.confirmar = async (loc) => { await loc.scrollIntoViewIfNeeded(); await t.w(500); if (ENSAYO) { console.log('  (ensayo: no se pulsa)'); return false; } await loc.click(); await t.w(600); return true; };
  /** Escritura pausada, como la haría una persona. */
  t.teclear = async (loc, texto, retardo = 70) => { await loc.click(); await loc.fill(''); await loc.pressSequentially(String(texto), { delay: retardo }); await t.w(400); };
  /**
   * Un paso del guion: marca su inicio, ejecuta la acción mientras suena su narración y espera hasta que la voz termine
   * (más un respiro). Así el video nunca va más rápido que la explicación.
   */
  t.paso = async (id, accion = async () => {}) => {
    const d = DUR[id]; if (d === undefined && !process.env.EXPLORAR && !ENSAYO) throw new Error(`Falta la narración del paso ${id}`);
    await t.marca(id); const ini = Date.now();
    await accion();
    const resta = ((d ?? 1) + MARGEN) * 1000 - (Date.now() - ini);
    if (resta > 0) await t.w(resta);
  };
  return t;
}
export { cerrar, entrarOrg, WEB, DOCS, OUT } from '../comun.mjs';
