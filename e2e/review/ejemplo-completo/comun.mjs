// Utilidades comunes del EJEMPLO COMPLETO de la cadena sobre la organización DEMO «Cooperativa Río Verde» (2026-12-29, pedido del propietario).
// Datos y documentos FICTICIOS, rotulados «EJEMPLO — DOCUMENTO FICTICIO». Cada paso lo hace la cuenta DEMO con el rol que corresponde, por la API
// real del producto. No imprime contraseñas ni tokens (usa la utilidad segura de consulta-api.mjs).
import { randomUUID } from 'node:crypto';
import { cuentaDemo } from '../consulta-api.mjs';

export const API = process.env.TL_API ?? 'http://localhost:4000';
export const F = 'EJEMPLO — DOCUMENTO FICTICIO';
export const HOY = new Date().toISOString().slice(0, 10);
const tokens = {};
export async function tok(cta) {
  if (tokens[cta]) return tokens[cta];
  const c = cuentaDemo(cta);
  const r = await fetch(API + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: c.email, password: c.contrasena }) });
  if (!r.ok) throw new Error(`login ${cta}: ${r.status}`);
  return (tokens[cta] = (await r.json()).access_token);
}
export async function q(cta, m, p, body) {
  const form = body instanceof FormData;
  const r = await fetch(API + p, { method: m, headers: { authorization: `Bearer ${await tok(cta)}`, ...(body && !form ? { 'content-type': 'application/json' } : {}) }, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t; }
  return { s: r.status, b };
}
export function exige(r, ok, que) { if (!ok.includes(r.s)) throw new Error(`${que}: HTTP ${r.s} ${JSON.stringify(r.b).slice(0, 600)}`); return r.b; }
export const paso = (cta, msg) => console.log(`✔ ${cta.padEnd(24)} ${msg}`);
export const aviso = (msg) => console.log(`  · ${msg}`);
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
export const lista = (b) => (Array.isArray(b) ? b : b?.items ?? b?.data ?? []);
export const uuid = randomUUID;

export async function organizacion(cta = 'admin.cooperativa', nombre = 'Río Verde') {
  const o = exige(await q(cta, 'GET', '/api/v1/organizations'), [200], 'organizaciones').find((x) => x.name.includes(nombre));
  return { org: o, B: `/api/v1/organizations/${o.id}` };
}

/** Sube un archivo y espera a que el antimalware lo deje CLEAN. Devuelve { id, vid }. */
export async function subir(B, cta, { tipo, ownerType, ownerId, titulo, archivo, nombre, mime, vence }) {
  const fd = new FormData();
  fd.set('operation_id', randomUUID()); fd.set('document_type', tipo); fd.set('owner_type', ownerType); fd.set('owner_id', ownerId);
  fd.set('title', `${titulo} (${F})`);
  if (vence) fd.set('expires_at', vence);
  fd.set('file', new Blob([archivo], { type: mime }), nombre);
  const doc = exige(await q(cta, 'POST', `${B}/documents`, fd), [201], `documento ${tipo}`).document;
  const vid = doc.versions[0].id;
  for (let i = 0; i < 40; i++) {
    const d = (await q(cta, 'GET', `${B}/documents/${doc.id}`)).b;
    const v0 = (d.versions ?? d.document?.versions ?? []).find((x) => x.id === vid) ?? {};
    const scan = v0.scan?.status ?? v0.scan_status ?? v0.scan?.result;
    if (scan === 'CLEAN') return { id: doc.id, vid };
    if (scan && !['PENDING', 'SCANNING', 'QUEUED'].includes(scan)) throw new Error(`documento ${tipo}: análisis ${scan}`);
    await esperar(1000);
  }
  return { id: doc.id, vid };
}
