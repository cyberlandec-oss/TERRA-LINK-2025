'use client';

import { API_URL, ApiError, api, session } from './api';

// Capturas del PRODUCTOR hechas sin señal dentro de sus pantallas de siempre (D-59 corregida, 2026-12-29).
// No hay un mecanismo propio: se guardan como operaciones de la sincronización existente P0-024 (la misma que usaba la app
// móvil) y se envían a `sync/push` cuando vuelve la conexión. El servidor revalida sesión, dispositivo, membresía, permisos y
// versión de la parcela en cada envío; es idempotente por operation_id. Mientras no las acepte, NO son versiones de la parcela.
//
// Se guardan en este navegador (IndexedDB), separadas por usuario y organización. Cerrar sesión no las borra: se envían cuando
// esa misma persona vuelve a entrar. Lo que el servidor rechaza o deja en conflicto queda a la vista con su motivo hasta que el
// productor lo descarte.
//
// D-62 (2026-12-29, decisión del propietario sobre H-C2-1): el contenido de cada captura (qué es, parcela, coordenadas, foto) se
// guarda CIFRADO con AES-GCM 256 y una clave NO EXPORTABLE generada en este navegador, una por usuario y organización, sin PIN.
// El identificador, el dueño, el estado y la fecha quedan en claro para poder listar y separar cuentas. El cifrado se ata a la
// operación, el usuario y la organización (datos adicionales autenticados): un registro movido a otra cuenta no se descifra.
// Protege contra la lectura de los archivos del navegador o de un respaldo; NO contra quien tenga el teléfono desbloqueado con la
// sesión abierta (eso lo cubre el bloqueo del propio teléfono). Si la clave falta, la captura se muestra como ilegible para descartarla.

export type OperationType = 'PLOT_CREATE' | 'PLOT_LOCATION_SAMPLE_CREATE' | 'PLOT_POLYGON_VERTEX_ADD' | 'PLOT_PHOTO_ATTACH';

export interface Operation {
  operation_id: string;
  operation_type: OperationType;
  entity_id: string;
  base_version: number | null;
  depends_on: string[];
  captured_at: string;
  payload: Record<string, unknown>;
}

export interface OutboxItem {
  operation_id: string;
  user_id: string;
  organization_id: string;
  plot_id: string;
  /** Texto para la persona: qué es y de qué parcela. */
  label: string;
  op: Operation;
  /** Foto: bytes ya sin metadatos, para subir cuando el servidor acepte el registro. */
  file?: Blob;
  state: 'PENDING' | 'UPLOAD_PENDING' | 'ATTENTION';
  error?: { code: string; message: string } | null;
  created_at: string;
}

const DB = 'terra-link-productor';
const STORE = 'outbox';
const KEYS = 'keys';
export const OUTBOX_EVENT = 'tl-outbox';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'operation_id' }).createIndex('owner', ['user_id', 'organization_id']);
      if (!db.objectStoreNames.contains(KEYS)) db.createObjectStore(KEYS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void, store = STORE): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); resolve(r ? r.result : undefined); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}
const notify = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_EVENT)); };

// ---------------------------------------------------------------- cifrado en reposo (D-62)
/** Lo que se guarda: dueño, estado y fechas en claro; el resto, cifrado. */
export interface StoredItem {
  operation_id: string; user_id: string; organization_id: string; state: OutboxItem['state']; error?: OutboxItem['error']; created_at: string;
  v: 1; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer; file_iv?: Uint8Array<ArrayBuffer>; file_data?: ArrayBuffer;
}
interface Secret { plot_id: string; label: string; op: Operation; file_type?: string }
const aad = (r: { operation_id: string; user_id: string; organization_id: string }, part: string) => new TextEncoder().encode(`${part}|${r.operation_id}|${r.user_id}|${r.organization_id}`);

/** Cifra una captura con la clave dada (exportado para las pruebas). */
export async function seal(item: OutboxItem, key: CryptoKey): Promise<StoredItem> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret: Secret = { plot_id: item.plot_id, label: item.label, op: item.op, file_type: item.file?.type };
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(item, 'meta') }, key, new TextEncoder().encode(JSON.stringify(secret)));
  const out: StoredItem = { operation_id: item.operation_id, user_id: item.user_id, organization_id: item.organization_id, state: item.state, error: item.error ?? null, created_at: item.created_at, v: 1, iv, data };
  if (item.file) {
    out.file_iv = crypto.getRandomValues(new Uint8Array(12));
    out.file_data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: out.file_iv, additionalData: aad(item, 'file') }, key, await item.file.arrayBuffer());
  }
  return out;
}
/** Descifra; lanza si la clave no corresponde o el registro se alteró o se movió de cuenta (exportado para las pruebas). */
export async function unseal(r: StoredItem, key: CryptoKey): Promise<OutboxItem> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv, additionalData: aad(r, 'meta') }, key, r.data);
  const s = JSON.parse(new TextDecoder().decode(plain)) as Secret;
  const item: OutboxItem = { operation_id: r.operation_id, user_id: r.user_id, organization_id: r.organization_id, plot_id: s.plot_id, label: s.label, op: s.op, state: r.state, error: r.error ?? null, created_at: r.created_at };
  if (r.file_data && r.file_iv) item.file = new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.file_iv, additionalData: aad(r, 'file') }, key, r.file_data)], { type: s.file_type ?? '' });
  return item;
}

const keys = new Map<string, Promise<CryptoKey>>();
/** Clave de este usuario y organización en este navegador: se crea una sola vez, no se puede exportar y nunca sale del navegador. */
function keyFor(userId: string, orgId: string): Promise<CryptoKey> {
  const id = `${userId}|${orgId}`;
  let k = keys.get(id);
  if (!k) {
    k = (async () => {
      const nueva = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const db = await open();
      return new Promise<CryptoKey>((resolve, reject) => {
        // Una sola transacción: si otra pestaña ya la creó, se usa esa (nunca se reemplaza una clave existente).
        const t = db.transaction(KEYS, 'readwrite');
        const s = t.objectStore(KEYS);
        let elegida = nueva;
        const g = s.get(id);
        g.onsuccess = () => { if (g.result) elegida = g.result as CryptoKey; else s.add(nueva, id); };
        t.oncomplete = () => { db.close(); resolve(elegida); };
        t.onerror = () => { db.close(); reject(t.error); };
      });
    })();
    k.catch(() => keys.delete(id));
    keys.set(id, k);
  }
  return k;
}
const ILEGIBLE = 'Esta captura no se puede leer en este teléfono (falta su clave de cifrado). Descártala y vuelve a capturarla.';
async function readItem(r: StoredItem | OutboxItem): Promise<OutboxItem> {
  if (!('v' in r)) { await put(r); return r; }                     // guardada antes del cifrado: se cifra ahora
  try { return await unseal(r, await keyFor(r.user_id, r.organization_id)); } catch {
    return { operation_id: r.operation_id, user_id: r.user_id, organization_id: r.organization_id, plot_id: '', label: 'Captura ilegible', state: 'ATTENTION', created_at: r.created_at,
      error: { code: 'LOCAL_DECRYPT_FAILED', message: ILEGIBLE }, op: { operation_id: r.operation_id, operation_type: 'PLOT_LOCATION_SAMPLE_CREATE', entity_id: '', base_version: null, depends_on: [], captured_at: r.created_at, payload: {} } };
  }
}

export async function list(userId: string, orgId: string): Promise<OutboxItem[]> {
  const raw = (await tx<StoredItem[]>('readonly', (s) => s.index('owner').getAll([userId, orgId]) as IDBRequest<StoredItem[]>)) ?? [];
  const all = await Promise.all(raw.map(readItem));
  return all.sort((a, b) => a.created_at.localeCompare(b.created_at));
}
async function put(item: OutboxItem) {
  const sealed = await seal(item, await keyFor(item.user_id, item.organization_id));
  await tx('readwrite', (s) => { s.put(sealed); });
}
/** Descarta una captura pendiente de este teléfono. Si era el alta de una parcela registrada sin señal, se descarta también lo
 *  capturado sobre ella (no tendría parcela). Lo que dependía de otra captura deja de esperarla. */
export async function discard(operationId: string) {
  const raw = await tx<StoredItem>('readonly', (s) => s.get(operationId) as IDBRequest<StoredItem>);
  const item = raw ? await readItem(raw) : undefined;
  await tx('readwrite', (s) => { s.delete(operationId); });
  if (item?.op.operation_type === 'PLOT_CREATE') {
    for (const i of await list(item.user_id, item.organization_id)) if (i.op.payload.plot_local_ref === item.op.entity_id) await tx('readwrite', (s) => { s.delete(i.operation_id); });
  } else if (item) await dropDependency(item.user_id, item.organization_id, operationId);
  notify();
}

// ---------------------------------------------------------------- hash canónico (mismo algoritmo que el servidor y la app móvil)
export const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);
export async function operationHash(o: Operation): Promise<string> {
  const text = canonical({ operation_type: o.operation_type, entity_id: o.entity_id, base_version: o.base_version, depends_on: [...o.depends_on].sort(), captured_at: o.captured_at, payload: o.payload });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Detalle del proveedor de ubicación, como lo pide el contrato de sincronización. */
export const PROVIDER_DETAIL = 'Geolocation API del navegador (aplicación instalada de Terra Link); puede provenir de GPS, Wi-Fi o red';

// ---------------------------------------------------------------- encolar desde las pantallas
export async function enqueue(item: Omit<OutboxItem, 'state' | 'error' | 'created_at'>) {
  await put({ ...item, state: 'PENDING', error: null, created_at: new Date().toISOString() });
  notify();
}

/** ¿Es un fallo de red (sin señal) y no una respuesta del servidor? Solo entonces se guarda para después. */
export const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;

// ---------------------------------------------------------------- parcelas registradas sin señal
// El alta sin señal es una operación PLOT_CREATE cuyo `entity_id` es una referencia LOCAL (UUID del teléfono). Lo que se capture
// sobre esa parcela antes de enviarla viaja con `plot_local_ref` y depende del alta: el servidor resuelve la referencia con su
// tabla de correspondencias (de este usuario y organización) y usa la versión que produjo el alta. Nunca se resuelve por nombre.

export interface LocalPlot { id: string; plot_code: string; crop: string; producer_id: string; operation_id: string; state: OutboxItem['state']; error?: OutboxItem['error'] }

export async function localPlots(userId: string, orgId: string, producerId?: string): Promise<LocalPlot[]> {
  return (await list(userId, orgId)).filter((i) => i.op.operation_type === 'PLOT_CREATE' && (!producerId || i.op.payload.producer_id === producerId))
    .map((i) => ({ id: i.op.entity_id, plot_code: String(i.op.payload.plot_code), crop: String(i.op.payload.crop), producer_id: String(i.op.payload.producer_id), operation_id: i.operation_id, state: i.state, error: i.error }));
}

/** Referencia a la parcela para el contenido de una operación: la del servidor, o la local si se registró sin señal y aún no se envió. */
export async function plotReference(userId: string, orgId: string, plotId: string): Promise<{ ref: Record<string, string>; local: boolean; dependsOn: string[] }> {
  const create = (await list(userId, orgId)).find((i) => i.op.operation_type === 'PLOT_CREATE' && i.op.entity_id === plotId);
  return create ? { ref: { plot_local_ref: plotId }, local: true, dependsOn: [create.operation_id] } : { ref: { plot_id: plotId }, local: false, dependsOn: [] };
}

const REF_KEY = (local: string) => `tl_parcela_enviada_${local}`;
function rememberServerPlot(local: string, server: string) { try { localStorage.setItem(REF_KEY(local), server); } catch { /* sin almacenamiento */ } }
/** Identificador del servidor de una parcela registrada sin señal que ya se envió (null si aún no). */
export function serverPlotFor(local: string): string | null { try { return localStorage.getItem(REF_KEY(local)); } catch { return null; } }

/** ¿La parcela es una registrada sin señal en este teléfono (todavía sin identificador del servidor)? */
export async function isLocalPlot(userId: string, orgId: string, plotId: string) {
  return (await plotReference(userId, orgId, plotId)).local;
}

/** Al descartar una captura pendiente, las que dependían de ella ya no la esperan (siguen pendientes, sin esa dependencia). */
export async function dropDependency(userId: string, orgId: string, operationId: string) {
  for (const i of await list(userId, orgId)) {
    if (i.state === 'PENDING' && i.op.depends_on.includes(operationId)) await put({ ...i, op: { ...i.op, depends_on: i.op.depends_on.filter((d) => d !== operationId) } });
  }
}

// ---------------------------------------------------------------- dispositivo de este navegador
async function deviceId(userId: string, orgId: string): Promise<string> {
  const key = `tl_device_${userId}_${orgId}`;
  const known = localStorage.getItem(key);
  if (known) return known;
  const clientKey = 'tl_client_device';
  let client = localStorage.getItem(clientKey);
  if (!client) { client = `web-${crypto.randomUUID()}`; localStorage.setItem(clientKey, client); }
  const r = await api<{ device: { id: string } }>(`/api/v1/organizations/${orgId}/devices`, { method: 'POST', body: { client_device_id: client, platform: 'OTHER', label: 'Navegador · aplicación instalada' } });
  localStorage.setItem(key, r.device.id);
  return r.device.id;
}

interface PushResult { operation_id: string; status: string; error: { code: string; message: string } | null; result: Record<string, unknown> | null }

let running: Promise<{ sent: number; attention: number }> | null = null;

/** Envía lo pendiente de este usuario y organización. Sin señal no hace nada (y no pierde nada). */
export function syncNow(userId: string, orgId: string) {
  running ??= doSync(userId, orgId).finally(() => { running = null; notify(); });
  return running;
}

async function doSync(userId: string, orgId: string) {
  let sent = 0;
  const items = (await list(userId, orgId)).filter((i) => i.state !== 'ATTENTION');
  if (!items.length || !session.get()) return { sent, attention: 0 };
  const device = await deviceId(userId, orgId);
  const toPush = items.filter((i) => i.state === 'PENDING');
  for (let i = 0; i < toPush.length; i += 50) {
    const batch = toPush.slice(i, i + 50);
    const operations = await Promise.all(batch.map(async (b) => ({ ...b.op, content_hash: await operationHash(b.op) })));
    const r = await api<{ results: PushResult[] }>(`/api/v1/organizations/${orgId}/sync/push`, { method: 'POST', body: { device_id: device, operations } });
    for (const res of r.results) {
      const item = batch.find((b) => b.operation_id === res.operation_id);
      if (!item) continue;
      if (res.status === 'ACCEPTED' || res.status === 'DUPLICATE') {
        if (item.op.operation_type === 'PLOT_CREATE' && typeof res.result?.server_id === 'string') rememberServerPlot(item.op.entity_id, res.result.server_id);
        if (item.op.operation_type === 'PLOT_PHOTO_ATTACH') await put({ ...item, state: 'UPLOAD_PENDING', error: null });
        else { await discard(item.operation_id); sent++; }
      } else if (res.status === 'DEPENDENCY_PENDING' || res.status === 'TRANSIENT_ERROR') {
        // se reintenta en el próximo envío
      } else {
        await put({ ...item, state: 'ATTENTION', error: res.error ?? { code: res.status, message: 'El servidor no aceptó esta captura.' } });
      }
    }
  }
  // Fotos aceptadas: se sube el archivo (el servidor comprueba tamaño, SHA-256 y que no tenga metadatos).
  for (const item of (await list(userId, orgId)).filter((x) => x.state === 'UPLOAD_PENDING' && x.file)) {
    const form = new FormData();
    form.append('device_id', device);
    form.append('file', item.file!, `foto.${item.op.payload.mime_type === 'image/png' ? 'png' : 'jpg'}`);
    let res: Response;
    try {
      res = await fetch(`${API_URL}/api/v1/organizations/${orgId}/sync/attachments/${item.operation_id}/content`, { method: 'POST', headers: { authorization: `Bearer ${session.get()}` }, body: form });
    } catch { break; } // sin señal otra vez: queda para después
    if (res.ok) { await discard(item.operation_id); sent++; continue; }
    const body = await res.json().catch(() => null) as { code?: string; message?: string } | null;
    if (res.status >= 500) continue;
    await put({ ...item, state: 'ATTENTION', error: { code: body?.code ?? String(res.status), message: body?.message ?? 'El servidor no aceptó el archivo de la foto.' } });
  }
  return { sent, attention: (await list(userId, orgId)).filter((x) => x.state === 'ATTENTION').length };
}
