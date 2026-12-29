'use client';

import { useEffect } from 'react';

// Instalar Terra Link como aplicación SOLO para el productor (D-59, corregida 2026-12-29).
// La web declara el manifiesto y el service worker únicamente cuando quien entró tiene el rol de productor y ningún otro:
// así Chrome y Edge muestran el icono «Instalar» en la barra de dirección solo a ellos. Los roles de oficina (acopio,
// asociación, exportación, compra, administración…) no lo ven y su plataforma no cambia. La aplicación instalada es la
// misma web, con las mismas pantallas y permisos.
const MANIFEST = '/productor.webmanifest';
const WORKER = '/productor-sw.js';

/** Solo productor: en todas sus organizaciones su único rol es PRODUCER (y no administra la plataforma). */
export function isProducerOnly(memberships: Array<{ roles: string[] }>, platformAdmin: boolean): boolean {
  return !platformAdmin && memberships.length > 0 && memberships.every((m) => m.roles.length > 0 && m.roles.every((r) => r === 'PRODUCER'));
}

/** Quita lo instalable y lo guardado en este navegador (al cerrar sesión o si entra otro rol). */
export async function forgetProducerApp(): Promise<void> {
  document.querySelector(`link[rel="manifest"][href="${MANIFEST}"]`)?.remove();
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
    await Promise.all(regs.filter((r) => (r.active ?? r.waiting ?? r.installing)?.scriptURL.endsWith(WORKER)).map((r) => r.unregister()));
  }
  if (typeof caches !== 'undefined') {
    const keys = await caches.keys().catch(() => [] as string[]);
    await Promise.all(keys.filter((k) => k.startsWith('tl-productor-')).map((k) => caches.delete(k)));
  }
}

export function ProducerApp({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) { void forgetProducerApp(); return; }
    if (!document.querySelector(`link[rel="manifest"][href="${MANIFEST}"]`)) {
      const link = document.createElement('link');
      link.rel = 'manifest'; link.href = MANIFEST;
      document.head.appendChild(link);
    }
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register(WORKER, { scope: '/' }).catch(() => undefined);
  }, [enabled]);
  return null;
}
