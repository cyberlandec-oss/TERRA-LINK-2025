// Capítulo 3 · Luis Mera sube la cédula, el RUC (RIMPE) y la declaración juramentada de Gloria Bailón. Documentos FICTICIOS.
import { toma, entrarOrg, cerrar, WEB, ENSAYO } from './comun-d.mjs';
const DOCS = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/docs/';
const t = await toma('d03-identidad', 'supervisor.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
const cod = ENSAYO ? 'DEMO-RV-011' : 'DEMO-RV-012';
await p.goto(`${WEB}/organizaciones/${org}/productores?q=${cod}`); await t.w(1500);
await p.getByRole('link', { name: new RegExp(cod) }).first().click(); await p.getByRole('heading', { name: 'Documentos y soportes' }).waitFor({ timeout: 30000 }); await t.w(1200);
const form = p.locator('form').filter({ has: p.getByRole('button', { name: 'Subir documento' }) });
const guia = (nombre) => p.getByRole('heading', { name: nombre, exact: true }).locator('xpath=ancestor::article[1]');
await t.paso('c3-seccion', async () => {
  await t.explicar(p.getByRole('heading', { name: 'Documentos y soportes' }), null, { zoom: 1.25 }); await t.w(1500); await t.normal();
  const resumen = p.getByText('Qué puedes documentar y por qué (guía orientativa)').first();
  await t.explicar(resumen, null, { zoom: 1.4 }); await resumen.click(); await t.w(900); await t.normal();
  await t.explicar(guia('Identificación del productor'), { titulo: 'Guía: identificación del productor', filas: [['Cédula o pasaporte', 'Registro Civil'], ['RUC, régimen RIMPE', 'SRI (si lo tiene)'], ['Declaración juramentada', 'Ante notario'], ['Es orientativa', 'No es una lista obligatoria']] }, { zoom: 1.2 });
});
await t.paso('c3-privacidad', async () => {
  await t.explicar(guia('Identificación del productor').locator('.alert').first(), { titulo: 'Datos personales', filas: [['Quién los abre', 'Solo quien tiene permiso de identidad'], ['Suba', 'Copias legibles y completas'], ['No suba', 'Nada que no se haya pedido']] }, { zoom: 1.4 });
});
await t.paso('c3-trabajo', async () => {
  await t.normal(); const s = guia('Trabajo y aspectos sociales').getByLabel('¿Cómo se trabaja la finca?');
  await t.explicar(s, { titulo: '¿Cómo se trabaja la finca?', filas: [['Qué es', 'Una ayuda: no se guarda'], ['Gloria', 'Trabajo familiar'], ['Con contratados', 'Contratos y afiliación al IESS']] }, { zoom: 1.4 });
  await s.selectOption({ label: 'Trabajo familiar' }); await t.w(1500);
  await t.explicar(guia('Trabajo y aspectos sociales').getByRole('status'), null, { zoom: 1.4 });
});
async function llenar({ tipo, titulo, emisor, emision, vence, archivo }, pasos) {
  await pasos.tipo(async () => {
    await t.normal(); const s = form.locator('select').first();
    await t.explicar(s, pasos.tarjetaTipo, { zoom: 1.4 }); await s.selectOption({ label: tipo }); await t.w(1200);
  });
  await pasos.titulo(async () => { await t.explicar(form.getByLabel('Título'), pasos.tarjetaTitulo, { zoom: 1.4 }); await t.teclear(form.getByLabel('Título'), titulo, 60); });
  await pasos.emisor(async () => { await t.explicar(form.getByLabel('Emisor (opcional)'), pasos.tarjetaEmisor, { zoom: 1.4 }); await t.teclear(form.getByLabel('Emisor (opcional)'), emisor, 60); });
  await pasos.fechas(async () => {
    await t.explicar(form.getByLabel('Fecha de emisión (opcional)'), pasos.tarjetaFechas, { zoom: 1.4 });
    await form.getByLabel('Fecha de emisión (opcional)').fill(emision); await t.w(900);
    if (vence) { await form.getByLabel('Fecha de vencimiento (opcional)').fill(vence); await t.w(900); }
  });
  await pasos.archivo(async () => {
    await t.explicar(form.getByLabel('Archivo'), pasos.tarjetaArchivo, { zoom: 1.4 }); await form.getByLabel('Archivo').setInputFiles(DOCS + archivo); await t.w(1200);
  });
  await pasos.subir(async () => {
    await t.normal(); const b = form.getByRole('button', { name: 'Subir documento' });
    await t.explicar(b, pasos.tarjetaSubir, { zoom: 1.4 }); await t.w(1200); await t.normal();
    if (await t.confirmar(b)) { await p.getByText(/Documento registrado/).first().waitFor({ timeout: 60000 }); await t.w(1500); }
  });
}
// Cédula: un paso del guion por campo.
await llenar({ tipo: 'Documento de identidad del productor (cédula o pasaporte) (datos personales)', titulo: 'Cédula de Gloria Bailón (ejemplo)', emisor: 'Registro Civil (emisor ficticio)', emision: '2022-03-15', vence: '2032-03-15', archivo: 'cedula_DEMO-RV-012.pdf' }, {
  tipo: (f) => t.paso('c3-tipo', f), titulo: (f) => t.paso('c3-titulo', f), emisor: (f) => t.paso('c3-emisor', f), fechas: (f) => t.paso('c3-fechas', f), archivo: (f) => t.paso('c3-archivo', f), subir: (f) => t.paso('c3-subir', f),
  tarjetaTipo: { titulo: 'Tipo de documento', filas: [['Elija', 'Documento de identidad del productor'], ['La lista', 'Solo tipos que corresponden a un productor']] },
  tarjetaTitulo: { titulo: 'Título', filas: [['Qué va', 'Qué es y de quién es'], ['Ejemplo', 'Cédula de Gloria Bailón']] },
  tarjetaEmisor: { titulo: 'Emisor', filas: [['Qué va', 'La institución que lo emitió'], ['Cédula', 'Registro Civil']] },
  tarjetaFechas: { titulo: 'Fechas', filas: [['Emisión y vencimiento', 'Impresas en la cédula'], ['Para qué', 'Aviso antes de que venza']] },
  tarjetaArchivo: { titulo: 'Archivo', filas: [['Formato', 'PDF o foto'], ['Revise', 'Legible, sin cortes, ambos lados'], ['En este video', 'Marcado «documento ficticio»']] },
  tarjetaSubir: { titulo: 'Subir no es aprobar', filas: [['Al subir', 'Revisión de virus y huella digital'], ['Estado', 'Pendiente de revisión'], ['Lo revisa', 'La responsable EUDR (otra persona)']] },
});
// RUC y declaración: un solo paso del guion cada uno (los campos ya se explicaron).
const plano = async (fn) => fn();
await t.paso('c3-ruc', async () => {
  await llenar({ tipo: 'Registro tributario del productor (RUC, régimen RIMPE) (datos personales)', titulo: 'Certificado de RUC de Gloria Bailón — régimen RIMPE (ejemplo)', emisor: 'SRI (emisor ficticio)', emision: '2025-06-18', archivo: 'ruc_DEMO-RV-012.pdf' }, {
    tipo: plano, titulo: plano, emisor: plano, fechas: plano, archivo: plano, subir: plano,
    tarjetaTipo: { titulo: 'Registro tributario (RUC, RIMPE)', filas: [['Dónde se consigue', 'Portal en línea del SRI, gratis'], ['RISE', 'Ya no existe desde 2022: ahora es RIMPE'], ['Sin RUC', 'No impide registrar al productor']] },
    tarjetaTitulo: null, tarjetaEmisor: null, tarjetaFechas: null, tarjetaArchivo: null, tarjetaSubir: null });
});
await t.paso('c3-declaracion', async () => {
  await llenar({ tipo: 'Declaración juramentada del productor (datos personales)', titulo: 'Declaración juramentada de Gloria Bailón sobre su finca (ejemplo)', emisor: 'Notaría (emisor ficticio)', emision: '2026-12-30', archivo: 'declaracion_DEMO-RV-012.pdf' }, {
    tipo: plano, titulo: plano, emisor: plano, fechas: plano, archivo: plano, subir: plano,
    tarjetaTipo: { titulo: 'Declaración juramentada', filas: [['Qué declara', 'Origen único, sin tala después de 2020, sin trabajo infantil'], ['Dónde se firma', 'Ante notario'], ['Lo sube', 'Supervisor']] },
    tarjetaTitulo: null, tarjetaEmisor: null, tarjetaFechas: null, tarjetaArchivo: null, tarjetaSubir: null });
});
await t.paso('c3-lista', async () => {
  await t.normal(); const l = p.getByRole('heading', { name: 'Documentos y soportes' }); await l.scrollIntoViewIfNeeded();
  const tabla = p.locator('table').filter({ hasText: /Cédula de Gloria|Copia de cédula/ }).first();
  if (await tabla.count()) await t.explicar(tabla, { titulo: 'Documentos de Gloria', filas: [['Cada uno', 'Tipo, fecha y estado'], ['Estado', 'Pendiente de revisión'], ['Siguiente', 'Los revisa la responsable EUDR']] }, { zoom: 1.2 });
  await t.w(1500);
});
await t.normal(); await t.fin(); await cerrar();
