#!/usr/bin/env node
// C4 / RNF-06 (D-61): ensayo de respaldo y restauración con el volumen del piloto, CRONOMETRADO por fases, sobre el entorno
// desechable de `scripts/carga-entorno-piloto.mjs` (base `terra_link_carga_test`, bucket `terra-link-carga`, API :4200).
// NUNCA toca la base de desarrollo, el DEMO ni sus volúmenes: el origen debe ser `terra_link_carga_test` y el destino
// `terra_link_carga_restaurada_test` (mismo servidor PostgreSQL, base distinta) con el bucket `terra-link-carga-restaurada`.
//
// Fases: (1) pausar escrituras (detener la API de carga), (2) volcar base (pg_dump -Fc) y objetos (copia por S3 con sha256),
// (3) estado capturado (conteos por tabla, migraciones, inventario de objetos), (4) reanudar y escribir DESPUÉS del respaldo
// (trabajo que un fallo perdería: mide el RPO), (5) «fallo» simulado, (6) restaurar base y objetos en destino aislado,
// (7) levantar la API contra la copia (:4210), (8) verificar coherencia (conteos, restricciones, identidad descifrable por la API,
// documentos con la misma huella) y operación (leer y ESCRIBIR sobre la copia). Resultado en `validation-results/recuperacion-<fecha>/`.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENT = join(ROOT, 'validation-results', 'carga-entorno');
const ORIGEN = { db: 'terra_link_carga_test', bucket: 'terra-link-carga', port: 4200 };
const DESTINO = { db: 'terra_link_carga_restaurada_test', bucket: 'terra-link-carga-restaurada', port: 4210 };
const PG = 'terra-link-postgres-1';
const OUT = join(ROOT, 'validation-results', `recuperacion-${new Date().toISOString().replace(/[:.]/g, '-')}`);
mkdirSync(OUT, { recursive: true });

const env = { ...process.env };
for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/)) { const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()); if (m && env[m[1]] === undefined) env[m[1]] = m[2]; }
const conBase = (url, name) => { const u = new URL(url); u.pathname = `/${name}`; return u.toString(); };
for (const n of [ORIGEN.db, DESTINO.db]) if (!n.endsWith('_test')) throw new Error('Solo bases *_test.');
const req = createRequire(join(ROOT, 'apps', 'api', 'package.json'));
const { Client } = req('pg');
const { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, CreateBucketCommand, HeadBucketCommand } = req('@aws-sdk/client-s3');
const s3 = new S3Client({ endpoint: env.S3_ENDPOINT ?? `http://localhost:${env.S3_PORT ?? '9000'}`, region: env.S3_REGION ?? 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY } });

const fases = [];
async function fase(nombre, fn) { const t = Date.now(); const r = await fn(); fases.push({ fase: nombre, ms: Date.now() - t }); console.log(`· ${nombre}: ${Date.now() - t} ms`); return r; }
const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
async function psql(db, q) { const c = new Client({ connectionString: conBase(env.DATABASE_URL, db) }); await c.connect(); try { const r = await c.query(q); return r.rows.length ? String(Object.values(r.rows[0])[0]) : ''; } finally { await c.end(); } }
const espera = async (port, ok = true) => { for (let i = 0; i < 90; i++) { try { const r = await fetch(`http://localhost:${port}/health/live`); if (r.ok === ok) return; } catch { if (!ok) return; } await new Promise((r) => setTimeout(r, 500)); } throw new Error(`API :${port} no respondió`); };
const api = (port, tok) => async (path, { method = 'GET', body } = {}) => {
  const r = await fetch(`http://localhost:${port}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const b = await r.json().catch(() => null); if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${b?.error?.code ?? ''}`); return b;
};
function arrancar(dest) {
  const c = spawn(process.execPath, ['--env-file-if-exists=../../.env', 'dist/main.js'], { cwd: join(ROOT, 'apps', 'api'), detached: true, stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: conBase(env.DATABASE_URL, dest.db), API_PORT: String(dest.port), S3_BUCKET: dest.bucket, REDIS_KEY_PREFIX: `tl-rec:${Date.now()}:`, SSO_ENABLED: 'false', SATELLITE_LIVE_CALLS: '', SATELLITE_TRIAL_PLOT_IDS: '', EUDR_IS_LIVE_CALLS: '' } });
  c.unref(); return c.pid;
}
async function conteos(db) {
  const c = new Client({ connectionString: conBase(env.DATABASE_URL, db) }); await c.connect();
  try {
    const ts = (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name")).rows.map((r) => r.table_name);
    const out = {}; for (const t of ts) out[t] = Number((await c.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n); return out;
  } finally { await c.end(); }
}
async function listar(bucket) { const keys = []; let tok; do { const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: tok })); for (const o of r.Contents ?? []) keys.push({ key: o.Key, size: o.Size }); tok = r.IsTruncated ? r.NextContinuationToken : undefined; } while (tok); return keys; }
const bytes = async (bucket, key) => Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))).Body.transformToByteArray());

const vars = JSON.parse(readFileSync(join(ENT, 'variables.json'), 'utf8'));
const tok = readFileSync(join(ENT, '.token'), 'utf8').trim();
const B = `/api/v1/organizations/${vars.variables.orgId}`;

// 1) pausar escrituras
await fase('1 pausar escrituras (detener API de origen)', async () => { try { process.kill(Number(readFileSync(join(ENT, 'api.pid'), 'utf8')), 'SIGTERM'); } catch { /* ya detenida */ } await espera(ORIGEN.port, false); });
// 2) volcar base y objetos
const dump = join(OUT, 'base.dump');
await fase('2a volcar base (pg_dump -Fc)', async () => { sh('docker', ['exec', PG, 'sh', '-c', `pg_dump -U "$POSTGRES_USER" -d ${ORIGEN.db} -Fc -f /tmp/rec.dump`]); sh('docker', ['cp', `${PG}:/tmp/rec.dump`, dump]); sh('docker', ['exec', PG, 'rm', '-f', '/tmp/rec.dump']); });
const objetos = await fase('2b volcar objetos (S3 → disco, sha256)', async () => {
  const lista = await listar(ORIGEN.bucket); mkdirSync(join(OUT, 'objetos'), { recursive: true });
  const inv = [];
  for (const o of lista) { const b = await bytes(ORIGEN.bucket, o.key); const f = join(OUT, 'objetos', createHash('sha256').update(o.key).digest('hex')); writeFileSync(f, b); inv.push({ key: o.key, size: b.length, sha256: createHash('sha256').update(b).digest('hex'), file: f }); }
  return inv;
});
// 3) estado capturado
const estado = await fase('3 estado capturado (conteos, migraciones, inventario)', async () => ({ conteos: await conteos(ORIGEN.db), migraciones: Number(await psql(ORIGEN.db, 'SELECT count(*) FROM kysely_migration')), objetos: objetos.length }));
writeFileSync(join(OUT, 'estado-capturado.json'), JSON.stringify({ ...estado, objetos: objetos.map(({ file, ...o }) => o) }, null, 2));
const instanteRespaldo = Date.now();
// 4) reanudar y escribir DESPUÉS del respaldo (lo que un fallo perdería)
const posteriores = await fase('4 reanudar origen y escribir después del respaldo', async () => {
  const pid = arrancar(ORIGEN); writeFileSync(join(ENT, 'api.pid'), String(pid)); await espera(ORIGEN.port);
  const call = api(ORIGEN.port, tok); const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await call(`${B}/producers`, { method: 'POST', body: { producer_code: `POST-RESP-${i}-${Date.now()}`, legal_name: `Productor posterior al respaldo ${i} (sintético)` } })).id);
  return ids;
});
// 5) «fallo»: se detiene el origen; desde aquí solo cuenta la copia.
const tFallo = Date.now();
await fase('5 fallo simulado (detener origen)', async () => { try { process.kill(Number(readFileSync(join(ENT, 'api.pid'), 'utf8')), 'SIGTERM'); } catch { /* */ } await espera(ORIGEN.port, false); });
// 6) restaurar base y objetos en destino aislado
await fase('6a restaurar base (pg_restore en base nueva)', async () => {
  const adm = new Client({ connectionString: conBase(env.DATABASE_URL, 'postgres') }); await adm.connect();
  await adm.query(`DROP DATABASE IF EXISTS "${DESTINO.db}" WITH (FORCE)`); await adm.query(`CREATE DATABASE "${DESTINO.db}"`); await adm.end();
  sh('docker', ['cp', dump, `${PG}:/tmp/rec.dump`]);
  sh('docker', ['exec', PG, 'sh', '-c', `pg_restore -U "$POSTGRES_USER" -d ${DESTINO.db} --no-owner --no-privileges /tmp/rec.dump`]);
  sh('docker', ['exec', PG, 'rm', '-f', '/tmp/rec.dump']);
});
await fase('6b restaurar objetos (disco → bucket nuevo)', async () => {
  try { await s3.send(new HeadBucketCommand({ Bucket: DESTINO.bucket })); } catch { await s3.send(new CreateBucketCommand({ Bucket: DESTINO.bucket })); }
  for (const o of objetos) await s3.send(new PutObjectCommand({ Bucket: DESTINO.bucket, Key: o.key, Body: readFileSync(o.file) }));
});
// 7) API contra la copia
let pidDestino = 0;
await fase('7 levantar la API contra la copia', async () => { pidDestino = arrancar(DESTINO); await espera(DESTINO.port); });
const rto = Date.now() - tFallo;
// 8) verificación de coherencia y operación (fuera del RTO de servicio, se mide aparte)
const verif = await fase('8 verificar coherencia y operación', async () => {
  const r = {};
  const c2 = await conteos(DESTINO.db);
  r.tablas_distintas = Object.keys(estado.conteos).filter((t) => estado.conteos[t] !== c2[t]).map((t) => `${t}: ${estado.conteos[t]} → ${c2[t]}`);
  r.migraciones = Number(await psql(DESTINO.db, 'SELECT count(*) FROM kysely_migration'));
  r.restricciones_no_validadas = Number(await psql(DESTINO.db, 'SELECT count(*) FROM pg_constraint WHERE NOT convalidated'));
  const call = api(DESTINO.port, tok);
  r.productores_en_copia = Number(await psql(DESTINO.db, 'SELECT count(*) FROM producers'));
  r.productores_en_origen_tras_escrituras = estado.conteos.producers + posteriores.length;
  r.posteriores_al_respaldo_presentes = Number(await psql(DESTINO.db, `SELECT count(*) FROM producers WHERE id IN (${posteriores.map((id) => `'${id}'`).join(',')})`));
  const lista = [{ id: await psql(DESTINO.db, 'SELECT id FROM producers ORDER BY created_at LIMIT 1') }];
  const det = await call(`${B}/producers/${lista[0].id}`);
  r.identidad_descifrable = typeof det.legal_name === 'string' && det.legal_name.length > 0;
  const docResp = await fetch(`http://localhost:${DESTINO.port}${B}/documents/${vars.variables.documentId}/versions/${vars.variables.documentVersionId}/content`, { headers: { authorization: `Bearer ${tok}` } });
  const docBytes = Buffer.from(await docResp.arrayBuffer());
  const origenDoc = objetos.map((o) => o.sha256);
  r.documento_descargado = docResp.status;
  r.documento_misma_huella = origenDoc.includes(createHash('sha256').update(docBytes).digest('hex'));
  r.objetos_restaurados = (await listar(DESTINO.bucket)).length;
  r.objetos_con_misma_huella = 0;
  for (const o of objetos) if (createHash('sha256').update(await bytes(DESTINO.bucket, o.key)).digest('hex') === o.sha256) r.objetos_con_misma_huella++;
  r.dd_abre = (await call(`${B}/dd-cases/${vars.variables.ddCaseId}`)).id === vars.variables.ddCaseId;
  r.escritura_sobre_copia = !!(await call(`${B}/producers`, { method: 'POST', body: { producer_code: `TRAS-RESTAURAR-${Date.now()}`, legal_name: 'Productor creado sobre la copia (sintético)' } })).id;
  return r;
});
const resultado = { generado: new Date().toISOString(), entorno: 'Equipo de desarrollo (contenedor); misma instancia PostgreSQL y almacén S3 local; NO representativo de un alojamiento de operación',
  volumen: { ...vars.volumen, tablas: Object.keys(estado.conteos).length, filas: Object.values(estado.conteos).reduce((a, b) => a + b, 0), objetos: objetos.length, dump_bytes: readFileSync(dump).length },
  fases, rto_servicio_ms: rto, rpo: { modelo: 'respaldo puntual: se pierde lo escrito entre el último respaldo y el fallo', antiguedad_del_respaldo_al_fallo_ms: tFallo - instanteRespaldo, escrituras_posteriores: posteriores.length, perdidas_en_copia: posteriores.length - verif.posteriores_al_respaldo_presentes }, verificacion: verif };
writeFileSync(join(OUT, 'resultado.json'), JSON.stringify(resultado, null, 2));
try { process.kill(pidDestino, 'SIGTERM'); } catch { /* */ }
const pid = arrancar(ORIGEN); writeFileSync(join(ENT, 'api.pid'), String(pid)); await espera(ORIGEN.port);
console.log(JSON.stringify({ rto_servicio_ms: resultado.rto_servicio_ms, rpo: resultado.rpo, verificacion: verif, volumen: resultado.volumen }, null, 2));
console.log(`Resultado en ${OUT}`);
if (existsSync(dump)) { /* el volcado queda en validation-results (ignorado por git) */ }
