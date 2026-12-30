'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api';
import { useI18n } from './i18n';
import { Alert, ErrorPanel, StatusBadge } from './ui';

// SAT-07 · Suficiencia de la evidencia satelital. Cuatro cosas distintas y separadas: cobertura DECLARADA por el proveedor (no se toca), cobertura CALCULADA
// (no disponible hasta tener extensiones de datasets verificadas), SUFICIENCIA (decisión humana con motivo, aquí) y RIESGO (otro módulo).
// Esta tarjeta no interpreta indicadores ni concluye: la decisión no cambia la cobertura declarada ni es una conclusión regulatoria.

interface Assessment {
  id: string; result_id: string; declared_coverage: 'COVERED' | 'PARTIAL' | 'NOT_COVERED' | 'UNKNOWN'; computed_coverage: string;
  sufficiency: 'SUFFICIENT' | 'INSUFFICIENT'; reason: string; assessed_at: string; supersedes_id: string | null; superseded: boolean; stale: boolean; current: boolean;
}
interface Computed { computed_coverage: 'FULL' | 'PARTIAL' | 'NONE' | 'NOT_COMPUTABLE'; reason: string; criterion_version: string | null; datasets: Array<{ dataset_key: string; check: string }> }
const CALCULADA: Record<Computed['computed_coverage'], string> = { FULL: 'Completa', PARTIAL: 'Parcial', NONE: 'Ausente', NOT_COMPUTABLE: 'No calculable' };
const CHECK: Record<string, string> = { OK: 'cubre', NO_EXTENT: 'sin extensión verificada', OUTSIDE_EXTENT: 'la parcela queda fuera de la extensión', PERIOD_NOT_COVERED: 'el periodo no alcanza', NOT_REPORTED: 'el proveedor no informó valores', NO_ANALYSIS_DATE: 'sin fecha de análisis' };
interface Listing { assessments: Assessment[]; can_assess: boolean; limits: string[] }

const COBERTURA: Record<Assessment['declared_coverage'], string> = { COVERED: 'Cubierta', PARTIAL: 'Cobertura parcial', NOT_COVERED: 'Sin cobertura', UNKNOWN: 'Cobertura desconocida' };

// Misma regla que el servidor (providerSignals), solo para AVISAR; el servidor es quien la exige (hallazgo 2026-12-30).
export function senalesDelProveedor(declared: string, indicators: Record<string, unknown> | null | undefined): Array<{ texto: string; valor?: string }> {
  const out: Array<{ texto: string; valor?: string }> = [];
  const p = indicators?.risk_pcrop;
  if (typeof p === 'string' && p.trim() && p.trim().toLowerCase() !== 'low') out.push({ texto: 'El proveedor indica para cultivo perenne (cacao) un riesgo «{v}», no «low».', valor: p });
  if (declared === 'PARTIAL') out.push({ texto: 'El proveedor declara un análisis parcial: hubo datasets no disponibles.' });
  if (declared === 'NOT_COVERED') out.push({ texto: 'El proveedor declara que el área no está cubierta.' });
  return out;
}

export function SuficienciaEvidencia({ orgId, plotId, resultId, declared, indicators }: { orgId: string; plotId: string; resultId: string; declared: Assessment['declared_coverage']; indicators?: Record<string, unknown> | null }) {
  const { t, dt } = useI18n();
  const [data, setData] = useState<Listing | null>(null);
  const [calc, setCalc] = useState<Computed | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sufficiency, setSufficiency] = useState<'SUFFICIENT' | 'INSUFFICIENT'>('INSUFFICIENT');
  const [reason, setReason] = useState('');
  const [reconoce, setReconoce] = useState(false);
  const [formError, setFormError] = useState<ApiError | null>(null);

  const load = useCallback(async () => {
    try { setData(await api<Listing>(`/api/v1/organizations/${orgId}/plots/${plotId}/satellite/evidence-assessments`)); setError(null); }
    catch (err) { if ((err as ApiError).status === 403) { setDenied(true); return; } setError(err as ApiError); }
  }, [orgId, plotId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    // El cálculo es informativo: si no se puede consultar, se dice «no calculable» y no se inventa nada.
    api<Computed>(`/api/v1/organizations/${orgId}/satellite/results/${resultId}/computed-coverage`).then(setCalc).catch(() => setCalc(null));
  }, [orgId, resultId]);

  if (denied) return null;
  const mine = (data?.assessments ?? []).filter((a) => a.result_id === resultId);
  const last = mine.find((a) => !a.superseded) ?? null;   // la última de su cadena, vigente o vencida
  const senales = senalesDelProveedor(declared, indicators);
  const exigeReconocer = sufficiency === 'SUFFICIENT' && senales.length > 0;
  const faltaJustificar = exigeReconocer && (!reconoce || reason.trim().length < 30);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setFormError(null);
    try {
      await api(`/api/v1/organizations/${orgId}/satellite/results/${resultId}/evidence-assessments`, {
        method: 'POST', body: { operation_id: crypto.randomUUID(), sufficiency, reason: reason.trim(), ...(last ? { supersedes_id: last.id } : {}), ...(exigeReconocer ? { acknowledge_provider_signal: reconoce } : {}) },
      });
      setReason(''); setReconoce(false);
      await load();
    } catch (err) { setFormError(err as ApiError); } finally { setBusy(false); }
  }

  const estado = !last ? <StatusBadge tone="neutral">{t('Sin evaluar')}</StatusBadge>
    : last.stale ? <StatusBadge tone="review">{t('Vencida: la geometría de la parcela cambió')}</StatusBadge>
      : last.sufficiency === 'SUFFICIENT' ? <StatusBadge tone="valid">{t('Evidencia suficiente')}</StatusBadge>
        : <StatusBadge tone="blocked">{t('Evidencia insuficiente')}</StatusBadge>;

  return (
    <section aria-label={t('Suficiencia de la evidencia')} className="card">
      <h4>{t('Suficiencia de la evidencia')}</h4>
      {error && <ErrorPanel error={error} onRetry={load} />}
      <dl>
        <dt>{t('Cobertura declarada por el proveedor')}</dt><dd>{t(COBERTURA[declared])} <span className="muted">({t('no se modifica')})</span></dd>
        <dt>{t('Cobertura calculada por Terra Link')}</dt><dd>
          {calc && calc.computed_coverage !== 'NOT_COMPUTABLE'
            ? <><strong>{t(CALCULADA[calc.computed_coverage])}</strong> <span className="muted">({t('criterio')} {calc.criterion_version})</span></>
            : t('No calculable: faltan las extensiones verificadas de los datasets.')}
          {calc && calc.datasets.length > 0 && (
            <details>
              <summary>{t('Detalle por dataset')}</summary>
              <ul className="plain">{calc.datasets.map((d) => <li key={d.dataset_key}><code>{d.dataset_key}</code>: {t(CHECK[d.check] ?? d.check)}</li>)}</ul>
            </details>
          )}
        </dd>
        <dt>{t('Suficiencia evaluada por una persona')}</dt><dd>{estado}</dd>
      </dl>
      {last && (
        <p>{t('Motivo')}: {last.reason} <span className="muted">· {dt(last.assessed_at)}</span></p>
      )}
      {mine.length > 1 && (
        <details>
          <summary>{t('Historial de evaluaciones ({n})', { n: mine.length })}</summary>
          <ul className="plain">
            {mine.map((a) => (
              <li key={a.id}>
                {a.sufficiency === 'SUFFICIENT' ? t('Suficiente') : t('Insuficiente')} · {dt(a.assessed_at)} · {a.reason}
                {a.superseded && <> · <span className="muted">{t('Sustituida')}</span></>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Alert tone="info" title={t('Qué significa esta evaluación')}>
        <p>{t('Es una decisión sobre la evidencia recibida; no cambia la cobertura declarada por el proveedor ni es una conclusión regulatoria. La ausencia de alertas no equivale a ausencia de deforestación.')}</p>
      </Alert>
      {data?.can_assess ? (
        <form onSubmit={submit} aria-label={t('Evaluar la suficiencia de la evidencia')}>
          <fieldset>
            <legend>{t('¿La evidencia basta para el criterio?')}</legend>
            <label className="checkbox-row"><input type="radio" name={`suf-${resultId}`} checked={sufficiency === 'SUFFICIENT'} onChange={() => setSufficiency('SUFFICIENT')} /> {t('Suficiente')}</label>{' '}
            <label className="checkbox-row"><input type="radio" name={`suf-${resultId}`} checked={sufficiency === 'INSUFFICIENT'} onChange={() => setSufficiency('INSUFFICIENT')} /> {t('Insuficiente')}</label>
          </fieldset>
          <label htmlFor={`suf-motivo-${resultId}`}>{t('Motivo de la decisión')}</label>
          <textarea id={`suf-motivo-${resultId}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} minLength={3} maxLength={500} required />
          {exigeReconocer && (
            <Alert tone="review" title={t('El proveedor emitió una señal desfavorable')}>
              <ul>{senales.map((x) => <li key={x.texto}>{t(x.texto, { v: x.valor ?? '' })}</li>)}</ul>
              <p>{t('Puedes declarar la evidencia suficiente solo si tienes otra evidencia que lo respalde (por ejemplo, una visita de campo con fotos georreferenciadas). Explica cuál en el motivo, con al menos 30 caracteres.')}</p>
              <label className="checkbox-row"><input type="checkbox" checked={reconoce} onChange={(e) => setReconoce(e.target.checked)} /> {t('He leído la señal del proveedor y justifico en el motivo por qué la evidencia basta.')}</label>
            </Alert>
          )}
          <p className="muted">{t('Quien encargó el análisis no puede evaluar su propia evidencia: lo hace otra persona con permiso.')}</p>
          {formError && <ErrorPanel error={formError} />}
          <button type="submit" disabled={busy || reason.trim().length < 3 || faltaJustificar}>{last ? t('Registrar una evaluación nueva') : t('Registrar evaluación')}</button>
        </form>
      ) : data && <p className="muted">{t('Tu rol no evalúa la suficiencia de la evidencia.')}</p>}
    </section>
  );
}
