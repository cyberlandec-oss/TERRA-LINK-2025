'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_URL, OFFLINE_DATA_EVENT, api, offlineData, session } from './api';
import { OUTBOX_EVENT, discard, list, syncNow, type OutboxItem } from './field-outbox';
import { useI18n } from './i18n';
import { MAPS_URL } from './map-capture-config';
import { positions, type Plot } from './plots';

// Instalar Terra Link como aplicación SOLO para el productor y trabajar sin señal en sus pantallas de siempre
// (D-59, corregida 2026-12-29).
// · La web declara el manifiesto y el service worker solo si quien entró tiene el rol de productor y ningún otro: Chrome y Edge
//   muestran «Instalar» en la barra de dirección solo a ellos. Los roles de oficina no lo ven y su plataforma no cambia.
// · Para el productor: la sesión se recuerda en este equipo (reabrir la aplicación en la parcela), se guardan de antemano sus
//   páginas, sus datos y el mapa satelital alrededor de sus parcelas, y sus capturas sin señal se envían solas al volver la
//   conexión (cola P0-024, lib/field-outbox.ts). Con otro rol, o al cerrar sesión, se borra lo guardado (no la cola de envíos).
const MANIFEST = '/productor.webmanifest';
const WORKER = '/productor-sw.js';
const USER_KEY = 'tl_productor_usuario';

let enabledNow = false;
/** ¿Está activa la aplicación del productor en esta sesión? Las pantallas de captura lo usan para ofrecer guardar sin señal. */
export const producerAppEnabled = () => enabledNow;

/** Solo productor: en todas sus organizaciones su único rol es PRODUCER (y no administra la plataforma). */
export function isProducerOnly(memberships: Array<{ roles: string[] }>, platformAdmin: boolean): boolean {
  return !platformAdmin && memberships.length > 0 && memberships.every((m) => m.roles.length > 0 && m.roles.every((r) => r === 'PRODUCER'));
}

async function clearCaches() {
  if (typeof caches === 'undefined') return;
  const keys = await caches.keys().catch(() => [] as string[]);
  await Promise.all(keys.filter((k) => k.startsWith('tl-productor-')).map((k) => caches.delete(k)));
}

/** Quita lo instalable y lo guardado en este navegador (al cerrar sesión o si entra otro rol). La cola de envíos se conserva. */
export async function forgetProducerApp(): Promise<void> {
  enabledNow = false;
  session.forget();
  document.querySelector(`link[rel="manifest"][href="${MANIFEST}"]`)?.remove();
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
    await Promise.all(regs.filter((r) => (r.active ?? r.waiting ?? r.installing)?.scriptURL.includes(WORKER)).map((r) => r.unregister()));
  }
  await clearCaches();
  try { localStorage.removeItem(USER_KEY); } catch { /* sin almacenamiento */ }
}

/** Teselas XYZ (zooms 10–14) que cubren las parcelas con un margen de ~500 m. Máximo 200. */
export function tilesAround(points: Array<{ lon: number; lat: number }>, maxTiles = 200): Array<[number, number, number]> {
  const out = new Map<string, [number, number, number]>();
  const tx = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
  const ty = (lat: number, z: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
  for (let z = 14; z >= 10; z--) {
    for (const p of points) {
      const m = 0.005;
      for (let x = tx(p.lon - m, z); x <= tx(p.lon + m, z); x++) {
        for (let y = ty(p.lat + m, z); y <= ty(p.lat - m, z); y++) out.set(`${z}/${x}/${y}`, [z, x, y]);
      }
    }
  }
  return [...out.values()].sort((a, b) => a[0] - b[0]).slice(0, maxTiles);
}

/** Guarda de antemano (con señal) las páginas, lecturas y teselas que el productor usa en campo. */
async function warmUp(orgIds: string[]) {
  const reg = await navigator.serviceWorker.ready;
  const worker = reg.active;
  const pages = ['/', '/organizaciones', ...orgIds.flatMap((o) => [`/organizaciones/${o}`, `/organizaciones/${o}/mi-finca`, `/organizaciones/${o}/captura`, `/organizaciones/${o}/parcelas`])];
  worker?.postMessage({ type: 'precache-pages', paths: pages });
  const points: Array<{ lon: number; lat: number }> = [];
  const quiet = <T,>(p: Promise<T>) => p.catch(() => null);
  // Además de leerlas aquí, se piden al service worker para que las guarde él mismo con la sesión: así quedan aunque el navegador
  // no haya pasado por él alguna petición de la página. Incluye lo que el área de trabajo pide al abrir cualquier página.
  const toCache = ['/api/v1/me', '/api/v1/me/permissions', '/api/v1/organizations'];
  const read = <T,>(path: string) => { toCache.push(path); return quiet(api<T>(path)); };
  for (const o of orgIds) {
    const b = `/api/v1/organizations/${o}`;
    const [producers, plots] = await Promise.all([
      read<{ items: Array<{ id: string }> }>(`${b}/producers?limit=100`),
      read<{ items: Plot[] }>(`${b}/plots?limit=100`),
      read(`${b}/documents`), read(`${b}/deliveries`),
    ]);
    for (const p of producers?.items ?? []) await read(`${b}/plots?producer_id=${p.id}&limit=100`);
    for (const plot of plots?.items ?? []) {
      await read(`${b}/plots/${plot.id}`);
      await read(`${b}/documents?owner_type=plot&owner_id=${plot.id}`);
      await read(`${b}/plots/${plot.id}/polygon-drafts/current`);
      points.push(...positions(plot.current_version?.geometry ?? null));
    }
  }
  const token = session.get();
  if (token) worker?.postMessage({ type: 'cache-api', urls: toCache.map((p) => `${API_URL}${p}`), token });
  if (points.length) worker?.postMessage({ type: 'precache-tiles', urls: tilesAround(points).map(([z, x, y]) => `${MAPS_URL}/satelite/${z}/${x}/${y}.png`) });
}

export function ProducerApp({ enabled, userId, orgIds }: { enabled: boolean; userId: string; orgIds: string[] }) {
  const orgKey = orgIds.join(',');
  useEffect(() => {
    if (!enabled) { if (enabledNow || session.remembered()) void forgetProducerApp(); else void clearCaches(); return; }
    enabledNow = true;
    session.remember();
    (async () => {
      // Otra persona usó antes este navegador como productor: lo guardado de ella no se muestra a esta.
      if (localStorage.getItem(USER_KEY) !== userId) { await clearCaches(); localStorage.setItem(USER_KEY, userId); }
      if (!document.querySelector(`link[rel="manifest"][href="${MANIFEST}"]`)) {
        const link = document.createElement('link');
        link.rel = 'manifest'; link.href = MANIFEST;
        document.head.appendChild(link);
      }
      if (!('serviceWorker' in navigator)) return;
      const qs = new URLSearchParams({ api: new URL(API_URL).origin, maps: new URL(MAPS_URL).origin });
      await navigator.serviceWorker.register(`${WORKER}?${qs}`, { scope: '/' }).catch(() => undefined);
      if (navigator.onLine) void warmUp(orgKey.split(',').filter(Boolean)).catch(() => undefined);
    })();
    // Envío automático de lo capturado sin señal: al volver la conexión y cada minuto mientras haya pendientes.
    const send = () => { if (navigator.onLine) for (const o of orgKey.split(',').filter(Boolean)) void syncNow(userId, o).catch(() => undefined); };
    send();
    window.addEventListener('online', send);
    const timer = window.setInterval(send, 60_000);
    return () => { window.removeEventListener('online', send); window.clearInterval(timer); };
  }, [enabled, userId, orgKey]);
  return null;
}

/** Aviso dentro de la pantalla (no es una pestaña): datos guardados sin señal y capturas pendientes de enviar. */
export function FieldSyncStatus({ userId, orgId }: { userId: string; orgId: string }) {
  const { t, dt } = useI18n();
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [since, setSince] = useState<string | null>(offlineData());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const refresh = useCallback(async () => { setItems(await list(userId, orgId).catch(() => [])); setSince(offlineData()); }, [userId, orgId]);
  useEffect(() => {
    void refresh();
    window.addEventListener(OUTBOX_EVENT, refresh); window.addEventListener(OFFLINE_DATA_EVENT, refresh);
    window.addEventListener('online', refresh); window.addEventListener('offline', refresh);
    return () => { window.removeEventListener(OUTBOX_EVENT, refresh); window.removeEventListener(OFFLINE_DATA_EVENT, refresh); window.removeEventListener('online', refresh); window.removeEventListener('offline', refresh); };
  }, [refresh]);
  const pending = items.filter((i) => i.state !== 'ATTENTION');
  const attention = items.filter((i) => i.state === 'ATTENTION');
  if (!since && !items.length) return null;

  async function sendNow() {
    setBusy(true); setNote(null);
    try {
      const r = await syncNow(userId, orgId);
      setNote(r.sent ? t('Enviadas: {n}. Recarga la parcela para ver la versión nueva.', { n: r.sent }) : t('Nada enviado todavía.'));
    } catch { setNote(t('Sigue sin señal: se enviarán solas cuando vuelva la conexión.')); }
    finally { setBusy(false); await refresh(); }
  }

  return (
    <section className="field-sync" aria-label={t('Trabajo sin señal')} aria-live="polite">
      {since && (
        <p className="alert review" role="status">
          <strong>{t('Sin señal.')}</strong> {t('Estás viendo datos guardados en este teléfono el {fecha}. Pueden no estar al día.', { fecha: dt(since) })}
        </p>
      )}
      {pending.length > 0 && (
        <div className="alert info" role="status">
          <p><strong>{pending.length === 1 ? t('1 captura guardada en este teléfono, pendiente de enviar.') : t('{n} capturas guardadas en este teléfono, pendientes de enviar.', { n: pending.length })}</strong>{' '}
            {t('Se envían solas cuando vuelve la señal. Hasta que el servidor las acepte no son versiones de la parcela.')}</p>
          <ul>{pending.map((i) => <li key={i.operation_id}>{i.label} · {dt(i.created_at)}</li>)}</ul>
          <button type="button" className="secondary" onClick={() => void sendNow()} disabled={busy} aria-busy={busy}>{t('Enviar ahora')}</button>
          {note && <p className="muted">{note}</p>}
        </div>
      )}
      {attention.length > 0 && (
        <div className="alert blocked" role="alert">
          <p><strong>{t('El servidor no aceptó estas capturas hechas sin señal:')}</strong></p>
          <ul>
            {attention.map((i) => (
              <li key={i.operation_id}>
                {i.label} · {dt(i.created_at)} — {i.error?.message ?? t('Sin motivo informado.')}{' '}
                <button type="button" className="secondary inline" onClick={() => { if (window.confirm(t('¿Descartar esta captura? Se borra de este teléfono y no se envía.'))) void discard(i.operation_id); }}>{t('Descartar')}</button>
              </li>
            ))}
          </ul>
          <p className="muted">{t('Revisa la parcela con señal y vuelve a capturar si hace falta.')}</p>
        </div>
      )}
    </section>
  );
}
