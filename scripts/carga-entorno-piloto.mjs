#!/usr/bin/env node
// C3 / C4 (D-61): entorno DESECHABLE con el volumen del piloto (S1 §98: tope de 50 productores, 100 parcelas, 1 centro y 3 lotes)
// para medir rendimiento (RNF-05) y recuperación (RNF-06) sin tocar la base de desarrollo ni el DEMO.
//
//   node scripts/carga-entorno-piloto.mjs preparar   → crea/recrea la base `terra_link_carga_test`, migra, siembra un SUPER_ADMIN con
//                                                       contraseña aleatoria (solo en memoria), levanta la API en el puerto 4200 con el
//                                                       bucket `terra-link-carga`, genera el conjunto de datos POR LA API REAL y escribe
//                                                       `validation-results/carga-entorno/variables.json` (ids, sin secretos) y deja
//                                                       el token de la administración en `validation-results/carga-entorno/.token` (0600,
//                                                       ignorado por git). La API queda corriendo; su PID va en `api.pid`.
//   node scripts/carga-entorno-piloto.mjs detener    → detiene esa API.
//
// Todo es SINTÉTICO y está rotulado. No es un dato del piloto ni de ninguna organización real. La base debe terminar en `_test`.
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'validation-results', 'carga-entorno');
const PORT = 4200;
const API = `http://localhost:${PORT}`;
const DB_NAME = 'terra_link_carga_test';
const BUCKET = 'terra-link-carga';
const VOLUMEN = { productores: 50, parcelas: 100, entregas: 150, lotes: 3 };

function env() {
  const vars = { ...process.env };
  const file = join(ROOT, '.env');
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && vars[m[1]] === undefined) vars[m[1]] = m[2];
  }
  if (!vars.DATABASE_URL) throw new Error('Falta DATABASE_URL (.env).');
  return vars;
}
const conBase = (url, name) => { const u = new URL(url); u.pathname = `/${name}`; return u.toString(); };

async function preparar() {
  const e = env();
  const url = conBase(e.DATABASE_URL, DB_NAME);
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('La base de carga debe terminar en _test.');
  const req = createRequire(join(ROOT, 'apps', 'api', 'package.json'));
  const { Client } = req('pg');
  const admin = new Client({ connectionString: conBase(e.DATABASE_URL, 'postgres') });
  await admin.connect();
  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME])).rowCount === 0) await admin.query(`CREATE DATABASE "${DB_NAME}"`);
  await admin.end();
  const c = new Client({ connectionString: url });
  await c.connect(); await c.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;'); await c.end();
  const { createDb, migrateToLatest } = req('./dist/db/database');
  const { hashPassword } = req('./dist/auth/passwords');
  const kdb = createDb(url);
  await migrateToLatest(kdb);
  const SUPER = { email: 'super-carga@carga.local', password: randomBytes(18).toString('base64url') };
  await kdb.insertInto('users').values({ email: SUPER.email, first_name: 'Super', last_name: 'Carga', password_hash: await hashPassword(SUPER.password), status: 'ACTIVE', platform_role: 'SUPER_ADMIN' }).execute();
  await kdb.destroy();

  mkdirSync(OUT, { recursive: true });
  const child = spawn(process.execPath, ['--env-file-if-exists=../../.env', 'dist/main.js'], {
    cwd: join(ROOT, 'apps', 'api'), detached: true, stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: url, API_PORT: String(PORT), S3_BUCKET: BUCKET, REDIS_KEY_PREFIX: `tl-carga:${Date.now()}:`, SSO_ENABLED: 'false',
      SATELLITE_LIVE_CALLS: '', SATELLITE_TRIAL_PLOT_IDS: '', EUDR_IS_LIVE_CALLS: '', WEB_ORIGIN: 'http://localhost:4201' },
  });
  child.unref();
  writeFileSync(join(OUT, 'api.pid'), String(child.pid));
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${API}/health/live`)).ok) break; } catch { /* arrancando */ } await new Promise((r) => setTimeout(r, 1000)); }

  const call = async (path, { method = 'GET', body, token, form } = {}) => {
    const r = await fetch(`${API}${path}`, { method, headers: { ...(form ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) });
    const b = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${b?.error?.code ?? ''}`);
    return b;
  };
  const login = async (u) => (await call('/api/v1/auth/login', { method: 'POST', body: u })).access_token;
  const sup = await login(SUPER);
  const ADMIN = { email: 'admin-carga@carga.local', password: randomBytes(18).toString('base64url') };
  const TEC = { email: 'tecnico-carga@carga.local', password: randomBytes(18).toString('base64url') };
  const orgId = (await call('/api/v1/organizations', { method: 'POST', token: sup, body: { name: 'Asociación SINTÉTICA de carga (volumen piloto)', organization_type: 'COOPERATIVE', country: 'EC' } })).id;
  const B = `/api/v1/organizations/${orgId}`;
  const alta = async (u, rol, por) => { const inv = await call(`${B}/invitations`, { method: 'POST', token: por, body: { email: u.email, role_code: rol } }); await call('/api/v1/invitations/accept', { method: 'POST', body: { token: inv.token, first_name: 'Carga', last_name: rol, password: u.password } }); };
  await alta(ADMIN, 'ORG_ADMIN', sup);
  const tok = await login(ADMIN);
  await alta(TEC, 'FIELD_TECHNICIAN', tok);
  const t0 = Date.now();
  const producto = (await call(`${B}/products`, { method: 'POST', token: tok, body: { code: 'CACAO_BABA', name: 'Cacao en baba', product_state: 'CACAO_BABA', unit: 'KG' } })).id;
  const centro = (await call(`${B}/locations`, { method: 'POST', token: tok, body: { code: 'CARGA-C1', name: 'Centro de acopio sintético', location_type: 'COLLECTION_CENTER' } })).id;
  const productores = [];
  for (let i = 1; i <= VOLUMEN.productores; i++) productores.push((await call(`${B}/producers`, { method: 'POST', token: tok, body: { producer_code: `CARGA-P${String(i).padStart(3, '0')}`, legal_name: `Productor sintético ${i}` } })).id);
  const parcelas = [];
  for (let i = 0; i < VOLUMEN.parcelas; i++) {
    const p = productores[i % productores.length];
    const id = (await call(`${B}/plots`, { method: 'POST', token: tok, body: { producer_id: p, plot_code: `CARGA-PAR${String(i + 1).padStart(3, '0')}`, crop: 'Cacao' } })).id;
    const lon = -79.40 - (i % 10) * 0.01; const lat = -1.00 - Math.floor(i / 10) * 0.01; const d = 0.002;
    const geometry = i % 2 === 0
      ? { type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat - d], [lon, lat - d], [lon, lat]]] }
      : { type: 'Point', coordinates: [lon, lat] };
    await call(`${B}/plots/${id}/geometry-versions`, { method: 'POST', token: tok, body: { expected_version: 1, survey_method: 'MANUAL_COORDINATES', geometry, ...(geometry.type === 'Point' ? { area_declared_ha: 2 } : {}) } });
    parcelas.push({ id, productor: p });
  }
  for (const p of parcelas.slice(0, 20)) await call(`${B}/plots/${p.id}/gis-evaluations`, { method: 'POST', token: tok, body: { operation_id: randomUUID() } });
  const hoy = new Date().toISOString().slice(0, 10);
  const recepciones = [];
  for (let i = 0; i < VOLUMEN.entregas; i++) {
    const p = parcelas[i % parcelas.length];
    const del = (await call(`${B}/deliveries`, { method: 'POST', token: tok, body: { operation_id: randomUUID(), producer_id: p.productor, product_id: producto, delivery_date: hoy, quantity_declared: '100', unit: 'KG', origins: [{ plot_id: p.id }], register: true } })).delivery.id;
    const rec = (await call(`${B}/deliveries/${del}/receptions`, { method: 'POST', token: tok, body: { operation_id: randomUUID(), location_id: centro, received_at: new Date().toISOString(), weighing: { method: 'Báscula sintética', quantity: '100', unit: 'KG', weighed_on: hoy } } })).reception_id;
    recepciones.push(rec);
  }
  const lotes = [];
  const porLote = Math.floor(recepciones.length / VOLUMEN.lotes);
  for (let l = 0; l < VOLUMEN.lotes; l++) {
    const inputs = recepciones.slice(l * porLote, (l + 1) * porLote).map((r) => ({ reception_id: r, quantity: '100' }));
    lotes.push((await call(`${B}/lots`, { method: 'POST', token: tok, body: { operation_id: randomUUID(), inputs } })).lot.id);
  }
  const ddCaseId = (await call(`${B}/dd-cases`, { method: 'POST', token: tok, body: { operation_id: randomUUID(), lot_id: lotes[0], scope_note: 'Expediente SINTÉTICO de carga' } })).case.id;
  await call(`${B}/dd-cases/${ddCaseId}/snapshots`, { method: 'POST', token: tok, body: { operation_id: randomUUID() } }).catch(() => undefined);
  const form = new FormData();
  form.append('operation_id', randomUUID()); form.append('document_type', 'DELIVERY_SUPPORT'); form.append('owner_type', 'producer'); form.append('owner_id', productores[0]);
  form.append('title', 'Soporte SINTÉTICO de carga');
  form.append('file', new Blob([`%PDF-1.4\n% soporte SINTÉTICO de carga ${randomUUID()}\n%%EOF\n`], { type: 'application/pdf' }), 'soporte.pdf');
  const doc = (await call(`${B}/documents`, { method: 'POST', token: tok, form })).document;
  const tecTok = await login(TEC);
  const device = await call(`${B}/devices`, { method: 'POST', token: tecTok, body: { client_device_id: `carga-${randomUUID()}`, platform: 'OTHER', label: 'Dispositivo sintético de carga' } });
  const primera = parcelas[0];
  const versiones = await call(`${B}/plots/${primera.id}/geometry-versions`, { token: tok });
  const variables = {
    orgId, plotId: primera.id, versionId: (Array.isArray(versiones) ? versiones : versiones.items)[0].id, deviceId: device.id ?? device.device?.id,
    ddCaseId, documentId: doc.id, documentVersionId: doc.versions[0].id, lotId: lotes[0],
  };
  writeFileSync(join(OUT, 'variables.json'), JSON.stringify({ volumen: { ...VOLUMEN, centros: 1, documentos: 1, evaluaciones_gis: 20, expedientes: 1 }, generado_en_ms: Date.now() - t0, base: DB_NAME, bucket: BUCKET, api: API, variables }, null, 2));
  writeFileSync(join(OUT, '.token'), tok); chmodSync(join(OUT, '.token'), 0o600);
  writeFileSync(join(OUT, '.token-tecnico'), tecTok); chmodSync(join(OUT, '.token-tecnico'), 0o600);
  console.log(`Entorno de carga listo en ${API} (base ${DB_NAME}). Datos generados en ${Math.round((Date.now() - t0) / 1000)} s. Variables en ${join(OUT, 'variables.json')}.`);
}

function detener() {
  const f = join(OUT, 'api.pid');
  if (!existsSync(f)) return console.log('No hay API de carga registrada.');
  try { process.kill(Number(readFileSync(f, 'utf8')), 'SIGTERM'); console.log('API de carga detenida.'); } catch { console.log('La API de carga ya no estaba corriendo.'); }
}

const accion = process.argv[2];
if (accion === 'preparar') await preparar();
else if (accion === 'detener') detener();
else { console.error('Uso: node scripts/carga-entorno-piloto.mjs preparar|detener'); process.exit(2); }
