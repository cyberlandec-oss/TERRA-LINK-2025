'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Logo } from '../../lib/brand';
import { ApiError, api, session } from '../../lib/api';
import { Alert, ErrorPanel, Loading } from '../../lib/ui';
import { PasswordInput } from '../../lib/password-input';

// A-11 fase 2 / D-56 — Consentimiento para conectar un asistente de IA (Claude.ai, ChatGPT) por OAuth.
// La API llega aquí con `?solicitud=<id>`. La PERSONA, con su sesión de Terra Link, ve qué aplicación pide acceso, a qué
// dominio volverá y qué podrá hacer, y decide. La API valida todo (sesión interactiva, vigencia, una sola respuesta) y
// devuelve el destino de retorno; esta pantalla no construye redirecciones propias.
// La sesión de la web vive en la pestaña: si la aplicación abrió una pestaña nueva, se pide iniciar sesión aquí mismo.
interface Solicitud {
  id: string; client_name: string; redirect_origin: string; scope: string; scope_description: string;
  resource: string; expires_at: string; account_email: string; notice: string;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AutorizarPage() {
  const [id, setId] = useState<string | null>(null);
  const [sol, setSol] = useState<Solicitud | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [sinSesion, setSinSesion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [volviendo, setVolviendo] = useState<string | null>(null);

  const cargar = useCallback(async (sid: string) => {
    setError(null);
    if (!session.get()) { setSinSesion(true); return; }
    try { setSol(await api<Solicitud>(`/api/v1/oauth/requests/${sid}`)); setSinSesion(false); }
    catch (err) {
      const e = err as ApiError;
      if (e.status === 401) { session.clear(); setSinSesion(true); } else setError(e);
    }
  }, []);

  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get('solicitud');
    if (!sid || !UUID.test(sid)) {
      setError(new ApiError(400, { code: 'OAUTH_REQUEST_INVALID', message: 'El enlace de conexión está incompleto. Vuelve a iniciarlo desde tu asistente de IA.', request_id: null }));
      return;
    }
    setId(sid);
    void cargar(sid);
  }, [cargar]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ access_token: string }>('/api/v1/auth/login', { method: 'POST', body: { email, password } });
      session.set(r.access_token);
      setPassword('');
      await cargar(id);
    } catch (err) { setPassword(''); setError(err as ApiError); }
    finally { setBusy(false); }
  }

  async function decidir(approve: boolean) {
    if (!id) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ redirect_to: string }>(`/api/v1/oauth/requests/${id}/decision`, { method: 'POST', body: { approve } });
      setVolviendo(approve ? 'Acceso autorizado. Volviendo a la aplicación…' : 'Conexión rechazada. Volviendo a la aplicación…');
      window.location.assign(r.redirect_to);
    } catch (err) { setError(err as ApiError); setBusy(false); }
  }

  return (
    <main className="tl-access"><div className="tl-access-card">
      <Logo variant="lockup" tone="claro" className="tl-access-logo" alt="Terra Link" />
      <h1>Conectar un asistente de IA</h1>
      {error && <ErrorPanel error={error} />}
      {volviendo && <p role="status">{volviendo}</p>}
      {!error && !sol && !sinSesion && id && <Loading label="Cargando la solicitud…" />}

      {sinSesion && !volviendo && (
        <form className="form" onSubmit={entrar} aria-label="Iniciar sesión para autorizar">
          <p>Inicia sesión con tu cuenta de Terra Link para revisar la solicitud de conexión.</p>
          <div>
            <label htmlFor="az-email">Correo</label>
            <input id="az-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="az-pass">Contraseña</label>
            <PasswordInput id="az-pass" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="actions"><button type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Entrando…' : 'Iniciar sesión'}</button></div>
        </form>
      )}

      {sol && !volviendo && (
        <>
          <p><strong>{sol.client_name}</strong> quiere acceder a Terra Link con tu cuenta <strong>{sol.account_email}</strong>.</p>
          <dl>
            <dt>Volverás a</dt><dd><code data-testid="destino-retorno">{sol.redirect_origin}</code></dd>
            <dt>Podrá</dt><dd>{sol.scope_description}</dd>
            <dt>Vence la solicitud</dt><dd>{new Date(sol.expires_at).toLocaleString('es-EC')}</dd>
          </dl>
          <Alert tone="info" title="Antes de autorizar">
            <p>{sol.notice}</p>
            <p>Lo que el asistente consulte sale hacia su proveedor de IA, con los datos personales minimizados. Puedes revocar el acceso cuando quieras en Mi cuenta › Aplicaciones conectadas.</p>
          </Alert>
          <div className="actions">
            <button type="button" onClick={() => void decidir(true)} disabled={busy}>Autorizar acceso de solo lectura</button>
            <button type="button" className="secondary" onClick={() => void decidir(false)} disabled={busy}>Rechazar</button>
          </div>
        </>
      )}
      <p><Link href="/cuenta">Ir a mi cuenta</Link></p>
    </div></main>
  );
}
