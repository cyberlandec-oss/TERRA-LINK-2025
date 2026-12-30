// HTML → PDF A4 con Chromium. Uso: node pdf.mjs entrada.html salida.pdf [1=pie con número de página]
import { chromium } from 'playwright';
const [, , entrada, salida, pie] = process.argv;
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + entrada, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
const footer = `<div style="width:100%;font:7.5pt Inter,sans-serif;color:#52615d;padding:0 16mm;display:flex;justify-content:space-between">
  <span>Terra Link · Manual de usuario para el equipo comercial · AGRODEVEC</span><span><span class="pageNumber"></span></span></div>`;
await p.pdf({ path: salida, format: 'A4', printBackground: true, preferCSSPageSize: false,
  displayHeaderFooter: pie === '1', headerTemplate: '<div></div>', footerTemplate: footer,
  margin: pie === '1' ? { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' } : { top: '0', bottom: '0', left: '0', right: '0' } });
await b.close();
