'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from '../../lib/brand';
import { ApiError, api, tokenFromHash } from '../../lib/api';
import { Alert, ErrorPanel, Loading } from '../../lib/ui';

// D-19: confirmar el correo con el enlace de un solo uso. El token llega en el fragmento (#token=…), solo viaja en el cuerpo del POST y se borra de la barra de direcciones.
interface Resultado { verified: boolean; method: 'LOCAL_LINK' | 'MAIL_LINK'; proves_mailbox_control: boolean }

export default function VerificarCorreoPage() {
  const [token, setToken] = useState<string | null>(null);
  const [res, setRes] = useState<Resultado | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = tokenFromHash(window.location.hash);
    history.replaceState(null, '', window.location.pathname);
    if (!t) setError(new ApiError(400, { code: 'VERIFICATION_LINK_INVALID', message: 'El enlace de verificación está incompleto o dañado. Pide uno nuevo desde tu cuenta.', request_id: null }));
    else setToken(t);
  }, []);

  async function confirmar() {
    if (!token) return;
    setBusy(true); setError(null);
    try { setRes(await api<Resultado>('/api/v1/auth/email-verification/confirm', { method: 'POST', body: { token } })); setToken(null); }
    catch (err) { setError(err as ApiError); }
    finally { setBusy(false); }
  }

  return (
    <main className="tl-access"><div className="tl-access-card">
      <Logo variant="lockup" tone="claro" className="tl-access-logo" alt="Terra Link" />
      <h1>Verificar tu correo</h1>
      {!token && !res && !error && <Loading label="Leyendo el enlace…" />}
      {error && <ErrorPanel error={error} />}
      {token && !res && (
        <>
          <p>Confirma que este enlace es tuyo para marcar el correo de tu cuenta como verificado. Verificarlo no cambia tus permisos.</p>
          <button type="button" onClick={() => void confirmar()} disabled={busy} aria-busy={busy}>{busy ? 'Verificando…' : 'Verificar mi correo'}</button>
        </>
      )}
      {res && (
        <Alert tone="info" title="Correo verificado">
          <p>{res.proves_mailbox_control ? 'El enlace llegó a tu buzón.' : 'Verificación en modo local: el enlace se mostró en pantalla y no llegó por correo, así que no prueba que controles el buzón.'}</p>
        </Alert>
      )}
      <p><Link href="/cuenta">Ir a mi cuenta</Link></p>
    </div></main>
  );
}
