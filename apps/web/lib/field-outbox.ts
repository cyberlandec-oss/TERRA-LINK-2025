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

export type OperationType = 'PLOT_LOCATION_SAMPLE_CREATE' | 'PLOT_POLYGON_VERTEX_ADD' | 'PLOT_PHOTO_ATTACH';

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
export const OUTBOX_EVENT = 'tl-outbox';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: 'operation_id' });
      s.createIndex('owner', ['user_id', 'organization_id']);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(r ? r.result : undefined); };
    t.onerror = () => { db.close(); reject(t.error); };
  });
}
const notify = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OUTBOX_EVENT)); };

export async function list(userId: string, orgId: string): Promise<OutboxItem[]> {
  const all = (await tx<OutboxItem[]>('readonly', (s) => s.index('owner').getAll([userId, orgId]) as IDBRequest<OutboxItem[]>)) ?? [];
  return all.sort((a, b) => a.created_at.localeCompare(b.created_at));
}
async function put(item: OutboxItem) { await tx('readwrite', (s) => { s.put(item); }); }
export async function discard(operationId: string) { await tx('readwrite', (s) => { s.delete(operationId); }); notify(); }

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
