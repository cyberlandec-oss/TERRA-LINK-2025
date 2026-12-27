'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api } from './api';
import { Alert, ErrorPanel, Loading, StatusBadge } from './ui';
import { useWorkspace } from './workspace';

// D-07.1: la ORGANIZACIÓN adopta o retira el catálogo de reglas de riesgo publicado. Adoptar NO aprueba nada en términos regulatorios, NO concluye y NO hace cumplido el requisito
// «catálogo aprobado bajo perfil jurídico» (exige además un perfil jurídico revisado, D-07.5). Para que surta efecto hay que reevaluar los lotes: lo anterior queda intacto.
interface Adopcion { id: string; rule_set_version: string; decision: 'ADOPT' | 'WITHDRAW'; reason: string; decided_at: string }
interface Estado { current_rule_set: { version: string; global_publication: string }; adopted: boolean; adoption: Adopcion | null; history: Adopcion[]; note: string }

export function RiskAdoption({ orgId }: { orgId: string }) {
  const ws = useWorkspace();
  const puede = ws.can('risk:approve_rules');
  const [st, setSt] = useState<Estado | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [motivo, setMotivo] = useState('');
  const [confirma, setConfirma] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const op = useRef<string | null>(null);

  const cargar = useCallback(async () => {
    try { setSt(await api<Estado>(`/api/v1/organizations/${orgId}/risk/rule-sets/adoptions`)); setError(null); } catch (e) { setError(e as ApiError); }
  }, [orgId]);
  useEffect(() => { void cargar(); }, [cargar]);

  async function decidir(e: FormEvent) {
    e.preventDefault();
    if (!st || !confirma) return;
    op.current ??= crypto.randomUUID(); // un reintento tras un fallo de red no duplica la decisión
    setBusy(true); setError(null); setAviso(null);
    const decision = st.adopted ? 'WITHDRAW' : 'ADOPT';
    try {
      await api(`/api/v1/organizations/${orgId}/risk/rule-sets/adoptions`, { method: 'POST', body: { operation_id: op.current, rule_set_version: st.current_rule_set.version, decision, reason: motivo.trim() } });
      op.current = null; setMotivo(''); setConfirma(false);
      setAviso(decision === 'ADOPT' ? 'Catálogo adoptado. Reevalúa los lotes para que la adopción surta efecto; lo anterior no cambia.' : 'Adopción retirada. Las evaluaciones anteriores se conservan.');
      await cargar();
    } catch (err) { const ae = err as ApiError; if (!(ae.status === 0 || ae.status >= 500)) op.current = null; setError(ae); }
    finally { setBusy(false); }
  }

  return (
    <section className="card" aria-labelledby="ra-h">
      <h2 id="ra-h">Catálogo de reglas de riesgo de esta organización</h2>
      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {!st && !error && <Loading label="Cargando catálogo…" />}
      {st && (
        <>
          <p>Versión publicada: <strong>{st.current_rule_set.version}</strong> (publicación global: {st.current_rule_set.global_publication === 'APPROVED' ? 'aprobada' : 'sin aprobar'}) · {st.adopted ? <StatusBadge tone="valid">Adoptada por la organización</StatusBadge> : <StatusBadge tone="review">No adoptada</StatusBadge>}</p>
          <Alert tone="info" title="Qué hace y qué no hace adoptar">
            <ul className="plain">
              <li>Decide que esta organización use esa versión de reglas para sus evaluaciones y haga visibles las severidades.</li>
              <li>No aprueba nada en términos regulatorios, no concluye y no vuelve «preparado» el expediente.</li>
              <li>El requisito «catálogo aprobado bajo perfil jurídico» sigue pendiente hasta que exista un perfil jurídico adoptado, completo y revisado.</li>
              <li>No recalcula: hay que reevaluar los lotes. Las evaluaciones anteriores quedan intactas.</li>
            </ul>
          </Alert>
          {aviso && <p className="alert valid" role="status">{aviso}</p>}
          {puede ? (
            <form className="form" onSubmit={decidir} aria-label={st.adopted ? 'Retirar adopción' : 'Adoptar catálogo'}>
              <label htmlFor="ra-motivo">Motivo (queda en la auditoría)</label>
              <textarea id="ra-motivo" required minLength={3} maxLength={500} rows={2} value={motivo} onChange={(e) => { setMotivo(e.target.value); op.current = null; }} />
              <label><input type="checkbox" checked={confirma} onChange={(e) => setConfirma(e.target.checked)} /> {st.adopted ? `Confirmo que esta organización retira la adopción de la versión ${st.current_rule_set.version}.` : `Confirmo que esta organización adopta la versión ${st.current_rule_set.version}.`}</label>
              <div className="actions"><button type="submit" disabled={busy || !confirma || motivo.trim().length < 3} aria-busy={busy}>{busy ? 'Guardando…' : st.adopted ? 'Retirar adopción' : 'Adoptar catálogo'}</button></div>
            </form>
          ) : <p className="muted">Solo quien tiene permiso para aprobar reglas de riesgo en esta organización puede adoptar o retirar el catálogo.</p>}
          {st.history.length > 0 && (
            <ol className="plain" aria-label="Historia de adopciones">{st.history.map((h) => <li key={h.id}>{h.decision === 'ADOPT' ? 'Adoptada' : 'Retirada'} · versión {h.rule_set_version} · {new Date(h.decided_at).toLocaleString('es-EC')} · {h.reason}</li>)}</ol>
          )}
        </>
      )}
    </section>
  );
}
