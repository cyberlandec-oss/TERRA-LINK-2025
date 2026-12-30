// Capítulo 6 · Rosa Cedeño (técnica) en DEMO-PAR-012 «Los Almendros» de Gloria Bailón: datos, superficie, contorno por coordenadas
// escritas (versión 1), país de producción, documentos de la tierra y evidencias del recorrido. Datos ADITIVOS y FICTICIOS.
import { toma, entrarOrg, cerrar, WEB, ENSAYO } from './comun-d.mjs';
const DOCS = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/docs/';
const t = await toma('d06-rosa', 'tecnico1.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
const COD = ENSAYO ? 'DEMO-PAR-011' : 'DEMO-PAR-012';
// Contorno ficticio de ~1,4 ha al oeste de las parcelas DEMO (longitud, latitud).
const PTS = [[-80.185, -0.87], [-80.18393, -0.87], [-80.18393, -0.87107], [-80.185, -0.87107]];
await p.goto(`${WEB}/organizaciones/${org}/parcelas?q=${COD}`); await t.w(1500);
await t.paso('c6-trabajo', async () => {
  const l = p.getByRole('link', { name: new RegExp(COD) }).first(); await l.waitFor({ timeout: 30000 });
  await t.explicar(l, { titulo: 'La parcela de Gloria', filas: [['Código', 'DEMO-PAR-012'], ['Estado', 'Geometría pendiente: aún no se sabe dónde está']] }, { zoom: 1.4 });
  await t.w(3000); await t.normal(); await l.click(); await p.getByRole('heading', { name: 'Datos de la parcela' }).first().waitFor({ timeout: 30000 }); await t.w(1500);
  const est = p.getByText('Geometría pendiente').first(); if (await est.count()) await t.explicar(est, null, { zoom: 1.6 });
});
const datos = p.locator('form, section').filter({ has: p.getByRole('heading', { name: 'Datos de la parcela' }) }).first();
await t.paso('c6-datos', async () => {
  await t.normal(); const uso = datos.getByLabel(/^Uso del suelo/);
  await t.explicar(uso, { titulo: 'Datos de la parcela', filas: [['Uso del suelo', 'Para qué se usa la tierra'], ['Provincia · cantón · parroquia', 'Dónde está la PARCELA'], ['Puede diferir', 'De la casa de la productora']] }, { zoom: 1.35 });
  await t.teclear(uso, 'Cultivo de cacao', 70);
  for (const [l, v] of [[/^Provincia/, 'Manabí'], [/^Cantón/, 'Bolívar'], [/^Parroquia/, 'Calceta']]) await t.teclear(datos.getByLabel(l), v, 90);
  await t.normal(); await t.confirmar(datos.getByRole('button', { name: 'Guardar cambios' })); await t.w(1500);
});
await t.paso('c6-superficie', async () => {
  const a = p.getByLabel('Superficie declarada (ha)');
  await t.explicar(a, { titulo: 'Superficie declarada (ha)', filas: [['Qué va', 'El área que declara la productora'], ['Dónde se consigue', 'Título de propiedad o escritura'], ['Gloria', '1,4 ha'], ['Después', 'Se compara con el área del contorno']] }, { zoom: 1.4 });
  await t.teclear(a, '1.4', 150); await t.normal();
  await t.confirmar(a.locator('xpath=ancestor::form[1]').getByRole('button').first()); await t.w(1500);
});
await t.paso('c6-metodos', async () => {
  const geo = p.locator('#geo-title').locator('xpath=ancestor::section[1]'); await geo.scrollIntoViewIfNeeded();
  await t.explicar(geo, { titulo: 'Cuatro formas de ubicar la parcela', filas: [['Ubicación del navegador', 'El GPS, en el sitio'], ['Polígono por vértices', 'Caminar las esquinas'], ['Escribir o dibujar', 'Coordenadas o mapa'], ['Importar GeoJSON', 'Archivo de un equipo de medición']] }, { zoom: 1.1 });
  await t.w(4000); await t.normal(); const b = p.getByRole('button', { name: 'Escribir o dibujar' }); await t.explicar(b, null, { zoom: 1.5 }); await t.w(1200); await t.normal(); await b.click(); await t.w(1200);
});
await t.paso('c6-coordenadas', async () => {
  await p.getByRole('radio', { name: /Un polígono/ }).check(); await t.w(800);
  const lon1 = p.getByLabel(/Longitud.*vértice 1/);
  await t.explicar(lon1, { titulo: 'Coordenadas de cada esquina', filas: [['Orden', 'Longitud y después latitud'], ['Formato', 'Grados decimales'], ['En Manabí', 'Ambas negativas: −80,… y −0,8…'], ['Error común', 'Invertirlas']] }, { zoom: 1.35 });
  for (let i = 0; i < PTS.length; i++) {
    let lon = p.getByLabel(new RegExp(`Longitud.*vértice ${i + 1}`));
    if (!(await lon.count())) { const add = p.getByRole('button', { name: /Añadir (otro )?vértice|Agregar vértice/ }).first(); if (await add.count()) { await add.click(); await t.w(600); } lon = p.getByLabel(new RegExp(`Longitud.*vértice ${i + 1}`)); }
    if (!(await lon.count())) break;
    await t.teclear(lon, String(PTS[i][0]), 60); await t.teclear(p.getByLabel(new RegExp(`Latitud.*vértice ${i + 1}`)), String(PTS[i][1]), 60);
  }
});
await t.paso('c6-revisar', async () => {
  await t.normal(); const r = p.getByRole('button', { name: 'Revisar antes de guardar' }); await t.explicar(r, null, { zoom: 1.4 }); await t.w(1000); await t.normal(); await r.click();
  const aviso = p.getByText('todavía no se guardó nada').first(); await aviso.waitFor({ timeout: 20000 }).catch(() => {}); await t.w(1000);
  if (await aviso.count()) await t.explicar(aviso.locator('xpath=ancestor::*[self::section or self::div][1]'), { titulo: 'Revisar antes de guardar', filas: [['Muestra', 'El contorno y el área calculada'], ['Aviso', 'Todavía no se guardó nada'], ['Compruebe', 'Que la forma tenga sentido']] }, { zoom: 1.1 });
});
await t.paso('c6-guardar', async () => {
  await t.normal(); const g = p.getByRole('button', { name: 'Guardar como nueva versión' }); await t.explicar(g, null, { zoom: 1.4 }); await t.w(900); await t.normal();
  if (await t.confirmar(g)) await p.getByText(/Ubicación guardada como versión/).first().waitFor({ timeout: 30000 });
  const ok = p.getByText(/Ubicación guardada como versión/).first(); if (await ok.count()) await t.explicar(ok, { titulo: 'Versión 1', filas: [['Procedencia', 'Coordenadas escritas a mano'], ['Si se corrige', 'Será la versión 2; la 1 se conserva']] }, { zoom: 1.4 });
});
await t.paso('c6-pais', async () => {
  await t.normal(); const s = p.locator('#pais-valor'); await s.scrollIntoViewIfNeeded();
  await t.explicar(s, { titulo: 'País de producción', filas: [['Es', 'Una declaración'], ['No se deduce', 'Del país de la cooperativa ni del comprador'], ['Gloria', 'Ecuador']] }, { zoom: 1.4 });
  await s.selectOption('EC'); await t.w(900); await t.teclear(p.locator('#pais-nota'), 'Verificado en la visita de campo', 60);
  await t.normal(); await t.confirmar(p.getByRole('button', { name: 'Guardar declaración' })); await t.w(1500);
});
const form = p.locator('form').filter({ has: p.getByRole('button', { name: 'Subir documento' }) }).last();
async function subir(tipo, titulo, emisor, emision, archivo, tarjeta) {
  const s = form.getByLabel('Tipo de documento'); await s.scrollIntoViewIfNeeded();
  await t.explicar(s, tarjeta, { zoom: 1.3 });
  const v = await s.locator('option').filter({ hasText: tipo }).first().getAttribute('value'); await s.selectOption(v); await t.w(900);
  await t.teclear(form.getByLabel('Título'), titulo, 45); await t.teclear(form.getByLabel(/^Emisor/), emisor, 45);
  await form.getByLabel(/^Fecha de emisión/).fill(emision); await t.w(700);
  await t.explicar(form.getByLabel(/^Fecha de vencimiento/), null, { zoom: 1.5 }); await t.w(1500);
  await form.getByLabel('Archivo').setInputFiles(DOCS + archivo); await t.w(900); await t.normal();
  if (await t.confirmar(form.getByRole('button', { name: 'Subir documento' }))) { await p.getByText(/Documento registrado/).first().waitFor({ timeout: 60000 }); await t.w(1500); }
}
await t.paso('c6-tenencia', () => subir(/tenencia/i, 'Título de propiedad de Los Almendros (ejemplo)', 'Registro de la Propiedad del cantón Bolívar (emisor ficticio)', '2015-08-20', 'tenencia_DEMO-PAR-012.pdf',
  { titulo: 'Tenencia de la tierra', filas: [['Qué es', 'Título, escritura o certificado de posesión'], ['Dónde', 'Registro de la Propiedad del cantón'], ['Vencimiento', 'No vence: vacío']] }));
await t.paso('c6-ambiental', async () => {
  await t.normal(); const tt = form.getByLabel('Título'); await tt.scrollIntoViewIfNeeded();
  await t.explicar(tt, { titulo: 'Formulario limpio', filas: [['Tras cada subida', 'Se vacía'], ['Así', 'Ningún dato se arrastra por error']] }, { zoom: 1.4 }); await t.w(2500); await t.normal();
  await subir(/ambiental/i, 'Registro ambiental de la actividad agrícola (ejemplo)', 'MAATE, sistema SUIA (emisor ficticio)', '2024-02-12', 'ambiental_DEMO-PAR-012.pdf',
    { titulo: 'Registro ambiental', filas: [['Qué es', 'Registro de la actividad agrícola'], ['Dónde', 'Sistema SUIA del MAATE'], ['Lo sube', 'Técnica de campo']] });
});
await t.paso('c6-laboral', () => subir(/laboral/i, 'Declaración de trabajo familiar en Los Almendros (ejemplo)', 'Firmada por la productora y la técnica (ficticio)', '2026-12-30', 'laboral_DEMO-PAR-012.pdf',
  { titulo: 'Soporte laboral', filas: [['Finca familiar', 'Declaración de trabajo familiar'], ['Con trabajadores', 'Contratos y afiliación al IESS'], ['Lo sube', 'Técnica de campo']] }));
await t.paso('c6-evidencias', async () => {
  await t.normal(); const box = p.locator('#fe-title').locator('xpath=ancestor::section[1]'); await box.scrollIntoViewIfNeeded();
  await t.explicar(box, { titulo: 'Evidencias del recorrido', filas: [['Acta', 'PDF con lo observado en la visita'], ['Foto', 'Se le quitan los metadatos (ubicación, teléfono)'], ['Revisión', 'La hace otra persona']] }, { zoom: 1.1 });
  const btn = box.getByRole('button', { name: /Subir evidencia|Adjuntar una evidencia/ }).last();
  for (const [f, tit] of [['acta_DEMO-PAR-012.pdf', 'Acta de visita de campo a Los Almendros (ejemplo)'], ['foto_DEMO-PAR-012.jpg', 'Fotografía de la parcela Los Almendros (ejemplo)']]) {
    await box.locator('#fe-file').setInputFiles(DOCS + f); await t.w(900); await t.teclear(box.locator('#fe-title-in'), tit, 45); await t.normal();
    if (await t.confirmar(btn)) await t.w(5000);
  }
});
await t.paso('c6-listo', async () => {
  await t.normal(); await t.arriba(); await t.explicar(p.getByRole('heading', { level: 1 }), { titulo: 'Trabajo de campo completo', filas: [['Ubicación', 'Versión 1'], ['País', 'Ecuador (declarado)'], ['Documentos y evidencias', 'Pendientes de revisión']] }, { zoom: 1.3 });
});
await t.normal(); await t.fin(); await cerrar();
