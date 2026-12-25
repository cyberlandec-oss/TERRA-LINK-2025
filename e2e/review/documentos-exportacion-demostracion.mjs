// Demostración en el despliegue local: documentos de exportación del embarque (propuesta 2026-12-10, D-1 a D-5).
//   node e2e/review/documentos-exportacion-demostracion.mjs [--base http://localhost:4000]
// Cuentas DEMO existentes (las contraseñas se leen de CREDENCIALES.csv y nunca se imprimen). Datos SINTÉTICOS con marcador ENSAYO-DOCEXP.
// Recorre: el exportador aporta → quien aportó no revisa lo suyo → la administración revisa → concesión sin y con factura → el comprador ve y descarga solo lo concedido.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:4000';
const filas = readFileSync(join(root, 'CREDENCIALES.csv'), 'utf8').replace(/^﻿/, '').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(','));
const clave = (email) => { const f = filas.find((x) => x[1] === email); if (!f) throw new Error(`sin cuenta ${email}`); return f[2]; };
const MARCA = 'ENSAYO-DOCEXP';
let fallos = 0;
const ok = (c, msg) => { console.log(`${c ? 'OK   ' : 'FALLA'} ${msg}`); if (!c) fallos++; };

async function entrar(email) {
  const r = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: clave(email) }) });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return (await r.json()).access_token;
}
const llamar = async (tok, m, ruta, cuerpo) => {
  const r = await fetch(`${base}${ruta}`, { method: m, headers: { authorization: `Bearer ${tok}`, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'content-type': 'application/json' } : {}) }, body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  const t = await r.arrayBuffer(); const b = Buffer.from(t);
  let j = null; try { j = JSON.parse(b.toString('utf8')); } catch { /* binario */ }
  return { status: r.status, json: j, bytes: b };
};
const pdf = (m) => Buffer.from(`%PDF-1.4\n% ${MARCA} ${m} ${randomUUID()}\n%%EOF\n`);
const subir = (tok, org, shipment, tipo, titulo, bytes) => {
  const f = new FormData();
  f.append('operation_id', randomUUID()); f.append('document_type', tipo); f.append('owner_type', 'shipment'); f.append('owner_id', shipment); f.append('title', `${MARCA} ${titulo}`);
  f.append('file', new Blob([bytes], { type: 'application/pdf' }), `${MARCA}-${tipo}.pdf`);
  return llamar(tok, 'POST', `/api/v1/organizations/${org}/documents`, f);
};

const exp = await entrar('exportacion.exportadora@demo.terralink.local');
const adm = await entrar('admin.exportadora@demo.terralink.local');
const eudr = await entrar('eudr.exportadora@demo.terralink.local');
const comp = await entrar('comprador.importador@demo.terralink.local');

const orgs = (await llamar(exp, 'GET', '/api/v1/organizations')).json;
const org = orgs.find((o) => /Exportadora/.test(o.name))?.id;
ok(!!org, 'el exportador tiene organización');
const lista = (await llamar(exp, 'GET', `/api/v1/organizations/${org}/shipments`)).json;
const embarques = Array.isArray(lista) ? lista : (lista.shipments ?? []);
let shipment = embarques.find((s) => s.status === 'DRAFT')?.id;
if (!shipment) {
  let op = (await llamar(exp, 'GET', `/api/v1/organizations/${org}/shipments/options`)).json;
  let buyer = op.buyers?.[0]?.id;
  if (!buyer) buyer = (await llamar(exp, 'POST', `/api/v1/organizations/${org}/buyers`, { operation_id: randomUUID(), code: 'IMP-DOCEXP', name: `${MARCA} Importador`, country: 'NL' })).json?.buyer?.id;
  const r = await llamar(exp, 'POST', `/api/v1/organizations/${org}/shipments`, { operation_id: randomUUID(), buyer_id: buyer, destination_country: 'NL', origin_location_id: op.locations[0].id });
  shipment = r.json?.shipment?.id;
}
ok(!!shipment, 'hay un embarque donde probar');

const A = pdf('lista'); const B = pdf('factura');
const lis = await subir(exp, org, shipment, 'PACKING_LIST', 'Lista de empaque', A);
const fac = await subir(exp, org, shipment, 'COMMERCIAL_INVOICE', 'Factura comercial', B);
ok(lis.status === 201 && fac.status === 201, `el exportador aporta lista de empaque y factura (${lis.status}/${fac.status})`);
const dl = lis.json.document; const df = fac.json.document;
ok((await subir(exp, org, shipment, 'LAND_TENURE', 'No debe', pdf('x'))).status === 422, 'un tipo de origen no se admite en un embarque');
const prod = (await llamar(adm, 'GET', `/api/v1/organizations/${org}/producers`)).json;
const f0 = new FormData(); f0.append('operation_id', randomUUID()); f0.append('document_type', 'PACKING_LIST'); f0.append('owner_type', 'producer'); f0.append('owner_id', (prod.producers ?? prod)[0]?.id ?? randomUUID()); f0.append('title', 'x'); f0.append('file', new Blob([pdf('p')], { type: 'application/pdf' }), 'x.pdf');
ok((await llamar(exp, 'POST', `/api/v1/organizations/${org}/documents`, f0)).status === 403, 'el exportador no aporta a productores (permiso acotado)');

const rev = (tok, d, decision = 'ACCEPTED') => llamar(tok, 'POST', `/api/v1/organizations/${org}/documents/${d.id}/versions/${d.versions[0].id}/reviews`, { decision, reason: `Revisión ${MARCA}` });
ok((await rev(exp, dl)).status === 403, 'quien aportó no revisa (el exportador no tiene la acción de revisar)');
ok((await rev(eudr, dl)).status === 201, 'el responsable EUDR (otra persona) revisa y acepta la lista');

const pf = (await llamar(exp, 'GET', `/api/v1/organizations/${org}/shipments/${shipment}/preflight`)).json;
ok(pf.export_documents?.informative === true && pf.export_documents.total >= 2, `el preflight informa ${pf.export_documents?.total} documento(s), de forma informativa`);
ok(pf.checks.every((c) => !/DOCUMENT/.test(c.code)), 'el resumen no añade ninguna comprobación que bloquee el despacho');

const vence = new Date(Date.now() + 2 * 86400000).toISOString();
const conceder = (extra) => llamar(adm, 'POST', `/api/v1/organizations/${org}/access-grants`, { operation_id: randomUUID(), grantee_email: 'comprador.importador@demo.terralink.local', resource_type: 'SHIPMENT', resource_id: shipment, can_read: true, can_download: true, expires_at: vence, reason: `${MARCA} comprobación`, ...extra });
const g1 = await conceder({ include_export_documents: true });
ok(g1.status === 201, `concesión con documentos de exportación, sin factura (${g1.status})`);
const id1 = g1.json.grant.id;
const l1 = await llamar(comp, 'GET', `/api/v1/granted/${id1}/export-documents`);
const mios = l1.json.documents.filter((d) => d.title.startsWith(MARCA));
ok(mios.some((d) => d.document_type === 'PACKING_LIST') && !mios.some((d) => d.document_type === 'COMMERCIAL_INVOICE'), 'el comprador ve la lista y NO la factura');
const dsc = await llamar(comp, 'GET', `/api/v1/granted/${id1}/export-documents/${mios.find((d) => d.document_type === 'PACKING_LIST').version_id}/content`);
ok(dsc.status === 200 && createHash('sha256').update(dsc.bytes).digest('hex') === mios.find((d) => d.document_type === 'PACKING_LIST').sha256, 'la descarga coincide con la huella registrada');
ok((await llamar(comp, 'GET', `/api/v1/granted/${id1}/export-documents/${df.versions[0].id}/content`)).status === 404, 'la factura no se descarga sin su término propio');
await llamar(adm, 'POST', `/api/v1/organizations/${org}/access-grants/${id1}/revoke`, { operation_id: randomUUID(), reason: `${MARCA} fin` });
const g2 = await conceder({ include_export_documents: true, include_commercial_documents: true });
const l2 = await llamar(comp, 'GET', `/api/v1/granted/${g2.json.grant.id}/export-documents`);
ok(l2.json.documents.some((d) => d.title.startsWith(MARCA) && d.document_type === 'COMMERCIAL_INVOICE'), 'con el término comercial el comprador ve la factura');
await llamar(adm, 'POST', `/api/v1/organizations/${org}/access-grants/${g2.json.grant.id}/revoke`, { operation_id: randomUUID(), reason: `${MARCA} fin` });
ok((await llamar(comp, 'GET', `/api/v1/granted/${g2.json.grant.id}/export-documents`)).status === 404, 'revocada la concesión, el comprador ya no ve nada');

console.log(fallos ? `\n${fallos} comprobación(es) fallida(s).` : '\nTodas las comprobaciones pasan. Marcador de datos: ' + MARCA + '.');
process.exit(fallos ? 1 : 0);
