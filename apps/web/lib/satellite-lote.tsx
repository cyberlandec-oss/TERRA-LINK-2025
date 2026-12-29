'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api';
import { useI18n } from './i18n';
import { ErrorPanel, StatusBadge } from './ui';
import { lecturaClara } from './satellite-lectura';
import { SAT_OPERATION, type Job } from './satellite';

// A4 · Análisis satelital desde el LOTE: una fila por parcela de origen visible, con la lectura clara de su último análisis, y un botón
// para analizar todas. Cada encargo lo autoriza y registra la API por parcela; una que no se puede analizar se informa sin detener las demás.

interface Fila { plot_id: string; plot_code: string; analysis_status: string; can_request: boolean; request_blocked_reason: string | null; latest: Job | null }
interface Estado {
  lot_code: string; plots: Fila[]; plots_restricted: boolean; truncated: boolean; can_request: boolean; request_blocked_reason: string | null;
  supported_operations: string[]; summary: { total: number; with_result: number; in_progress: number; not_evaluated: number }; note: string;
}
interface Encargo { results: Array<{ plot_code: string; outcome: string; code?: string; message?: string }>; requested: number; skipped: number }

export function SatelliteLot({ orgId, lotId }: { orgId: string; lotId: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<Estado | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [encargo, setEncargo] = useState<Encargo | null>(null);
  const base = `/api/v1/organizations/${orgId}/lots/${lotId}/satellite`;

  const load = useCallback(async () => {
    try { setData(await api<Estado>(base)); setError(null); } catch (err) {
      if ((err as ApiError).status === 403) { setDenied(true); return; }
      setError(err as ApiError);
    }
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  const enCurso = !!data && data.summary.in_progress > 0;
  useEffect(() => {
    if (!enCurso) return;
    const id = setInterval(() => { void load(); }, 3000);
    return () => clearInterval(id);
  }, [enCurso, load]);

  if (denied) return null;

  const analizar = async () => {
    setBusy(true); setError(null);
    try { setEncargo(await api<Encargo>(`${base}/analyses`, { method: 'POST', body: { operation_id: crypto.randomUUID() } })); await load(); } catch (err) { setError(err as ApiError); } finally { setBusy(false); }
  };

  const op = data?.supported_operations[0];
  return (
    <section className="card" aria-labelledby="lt-sat">
      <h2 id="lt-sat">{t('Análisis satelital de las parcelas del lote')}</h2>
      {error && <ErrorPanel error={error} onRetry={load} />}
      {data && (
        <>
          <p>{t('Parcelas de origen: {n} · con resultado: {r} · en curso: {c} · sin evaluar: {s}', { n: data.summary.total, r: data.summary.with_result, c: data.summary.in_progress, s: data.summary.not_evaluated })}</p>
          {data.plots_restricted && <p className="muted">{t('Hay parcelas de origen que tu rol no puede ver: no se incluyen.')}</p>}
          {data.can_request
            ? <div className="actions"><button type="button" disabled={busy} onClick={() => void analizar()}>{t('Analizar todas las parcelas del lote')}{op ? ` (${t(SAT_OPERATION[op] ?? op)})` : ''}</button></div>
            : data.request_blocked_reason && <p className="muted">{t('No se puede analizar')}: {t(data.request_blocked_reason)}</p>}
          {encargo && (
            <div role="status">
              <p>{t('Encargados: {n}. No se pudieron encargar: {s}.', { n: encargo.requested, s: encargo.skipped })}</p>
              {encargo.results.filter((r) => r.outcome === 'SKIPPED').map((r) => <p key={r.plot_code} className="muted">{r.plot_code}: {r.message}</p>)}
            </div>
          )}
          {data.plots.length === 0 ? <p className="muted">{t('El lote no tiene parcelas de origen visibles.')}</p> : (
            <table aria-label={t('Análisis satelital de las parcelas del lote')}>
              <thead><tr><th scope="col">{t('Parcela')}</th><th scope="col">{t('Lectura')}</th></tr></thead>
              <tbody>
                {data.plots.map((f) => {
                  const lc = lecturaClara(f.latest);
                  return (
                    <tr key={f.plot_id}>
                      <td><Link href={`/organizaciones/${orgId}/parcelas/${f.plot_id}`}>{f.plot_code}</Link></td>
                      <td><StatusBadge tone={lc.tone}>{t(lc.title)}</StatusBadge> <span className="muted">{t(lc.text, lc.vars)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="muted">{t(data.note)}</p>
        </>
      )}
    </section>
  );
}
