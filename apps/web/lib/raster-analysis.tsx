'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api';
import { useI18n } from './i18n';
import { useWorkspace } from './workspace';
import { Alert, EmptyState, ErrorPanel, StatusBadge, type Tone } from './ui';

// SAT-08 F4 · Verificación cruzada propia sobre ráster abierto (TL_RASTER). Es una SEÑAL PARA REVISIÓN: no es deforestación, no es una conclusión de cumplimiento y no sustituye
// ni zanja el análisis del proveedor principal. La geometría nunca sale de la plataforma. El servidor decide cada acción; aquí solo se muestra y se encarga.

interface Summary {
  from_year: number; loss_ha_from_year: number; loss_ha_on_baseline_forest_from_year: number | null; loss_ha_on_baseline_forest_min_from_year: number | null;
  forest_fraction_min: number; edge_rule_applied: string;
}
interface Analysis {
  id: string; status: 'COMPLETED' | 'OUT_OF_SCOPE' | 'NOT_ANALYZABLE'; reason_code: string | null; applies_to_current_version: boolean; requested_at: string;
  geometry_mode: 'POLYGON' | 'POINT_BUFFER' | 'NONE'; buffer_radius_m: number | null; buffer_basis: 'DECLARED_AREA' | 'MAX_4_HA' | null;
  edge_rule_applied: string | null; limits: string[]; result_hash: string | null;
  result: { summary: Summary; precautionary_upper_bound: { loss_ha_from_year: number } } | null;
  tiles: Array<{ role: string; tile_key: string; product_version: string; file_sha256: string }>;
  computed_coverage?: { computed_coverage: 'FULL' | 'PARTIAL' | 'NONE' | 'NOT_COMPUTABLE'; reason: string; criterion_version: string | null; datasets: Array<{ dataset_key: string; role: 'CHANGE' | 'BASELINE'; check: string }> };
  primary_comparison?: { status: 'CONSISTENT' | 'REVIEW' | 'NOT_COMPARABLE'; reason: string; primary_provider: string | null; basis: string };
}

const ESTADO: Record<Analysis['status'], { label: string; tone: Tone }> = {
  COMPLETED: { label: 'Analizado', tone: 'valid' },
  OUT_OF_SCOPE: { label: 'Fuera de alcance', tone: 'neutral' },
  NOT_ANALYZABLE: { label: 'No analizable', tone: 'review' },
};
const MOTIVO: Record<string, string> = {
  OUTSIDE_ECUADOR_CONTINENTAL: 'La parcela queda fuera de Ecuador continental, que es el alcance actual de este análisis.',
  GEOMETRY_MISSING: 'La versión de la parcela no tiene geometría: solo declara una superficie.',
  POINT_AREA_OVER_4HA: 'La parcela es un punto pero declara más de 4 ha: se necesita su polígono para analizarla.',
  NO_REGISTERED_TILES: 'No hay teselas de ráster registradas para esta ubicación.',
  GEOMETRY_OUTSIDE_TILES: 'La geometría no cabe en las teselas registradas.',
};
const REGLA: Record<string, string> = { fraction: 'Ponderación por área exacta', center: 'Centro del píxel', all_touched: 'Cualquier píxel que toca la parcela' };

const ha = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('es-EC', { maximumFractionDigits: 2 }));

const COBERTURA: Record<string, string> = { FULL: 'Completa', PARTIAL: 'Parcial', NONE: 'Ausente', NOT_COMPUTABLE: 'No calculable' };
const ROL_DATASET: Record<string, string> = { CHANGE: 'dato de cambio: debe llegar hasta la fecha del análisis', BASELINE: 'línea base: basta con que contenga el corte del criterio' };
const CHEQUEO: Record<string, string> = { OK: 'cubre', NO_EXTENT: 'sin extensión verificada', OUTSIDE_EXTENT: 'la parcela queda fuera de la extensión', PERIOD_NOT_COVERED: 'el periodo no alcanza', NOT_REPORTED: 'sin valores', NO_ANALYSIS_DATE: 'sin fecha de análisis' };

export function AnalisisRasterPanel({ orgId, plotId, hasVersion }: { orgId: string; plotId: string; hasVersion: boolean }) {
  const { t, dt } = useI18n();
  const ws = useWorkspace();
  const puedeLeer = ws.can('satellite:read');
  const puedeEncargar = ws.can('satellite:request');
  const base = `/api/v1/organizations/${orgId}/plots/${plotId}/raster-analyses`;
  const [items, setItems] = useState<Analysis[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    if (!puedeLeer) return;
    try { setItems((await api<{ items: Analysis[] }>(base)).items); setError(null); } catch (e) { setError(e as ApiError); }
  }, [base, puedeLeer]);
  useEffect(() => { void cargar(); }, [cargar]);
  if (!puedeLeer) return null;

  const analizar = async () => {
    setBusy(true); setError(null);
    try { await api(base, { method: 'POST', body: { operation_id: crypto.randomUUID() } }); await cargar(); } catch (e) { setError(e as ApiError); } finally { setBusy(false); }
  };
  const ultimo = items?.[0] ?? null;

  return (
    <section className="card" aria-labelledby="raster-title">
      <h2 id="raster-title">{t('Verificación propia sobre ráster abierto')}</h2>
      <p className="muted">{t('Contrasta la parcela con mapas abiertos de pérdida de cobertura arbórea (Hansen) y de bosque 2020 (JRC). Es una señal para revisión: no es una conclusión de deforestación ni de cumplimiento, y no sustituye al análisis del proveedor principal. La geometría no sale de Terra Link.')}</p>
      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {puedeEncargar && hasVersion && (
        <button type="button" className="btn" disabled={busy} onClick={() => void analizar()}>{busy ? t('Analizando…') : ultimo ? t('Volver a analizar') : t('Analizar con ráster abierto')}</button>
      )}
      {items && items.length === 0 && <EmptyState title={t('Sin análisis propio todavía')}>{t('Cuando se encargue, aquí aparecerán las cifras, los parámetros usados y sus límites.')}</EmptyState>}
      {ultimo && (
        <div className="stack">
          <p>
            <StatusBadge tone={ESTADO[ultimo.status].tone}>{t(ESTADO[ultimo.status].label)}</StatusBadge>{' '}
            <span className="muted">{dt(ultimo.requested_at)}</span>
            {!ultimo.applies_to_current_version && <> · <StatusBadge tone="review">{t('De una versión anterior de la parcela')}</StatusBadge></>}
          </p>
          {ultimo.reason_code && <Alert tone="review">{t(MOTIVO[ultimo.reason_code] ?? 'No se pudo analizar la parcela.')}</Alert>}
          {ultimo.geometry_mode === 'POINT_BUFFER' && (
            <Alert tone="review" title={t('Parcela de un solo punto')}>
              {t('Se analizó un círculo estimado alrededor del punto')} ({ha(ultimo.buffer_radius_m)} m, {ultimo.buffer_basis === 'DECLARED_AREA' ? t('según la superficie declarada') : t('tope de 4 ha porque no hay superficie declarada')}).
              {' '}{t('Un resultado sin pérdida significa «sin pérdida detectada alrededor del punto».')}
            </Alert>
          )}
          {ultimo.result && (
            <dl className="kv">
              <dt>{t('Pérdida de cobertura arbórea desde')} {ultimo.result.summary.from_year}</dt><dd>{ha(ultimo.result.summary.loss_ha_from_year)} ha</dd>
              <dt>{t('De ella, sobre bosque 2020 (ponderada por fracción)')}</dt><dd>{ha(ultimo.result.summary.loss_ha_on_baseline_forest_from_year)} ha</dd>
              <dt>{t('Sobre bosque 2020 con fracción mínima')} {ultimo.result.summary.forest_fraction_min}</dt><dd>{ha(ultimo.result.summary.loss_ha_on_baseline_forest_min_from_year)} ha</dd>
              <dt>{t('Cota precautoria (toda pérdida que toca la parcela)')}</dt><dd>{ha(ultimo.result.precautionary_upper_bound.loss_ha_from_year)} ha</dd>
              <dt>{t('Regla de borde del píxel')}</dt><dd>{t(REGLA[ultimo.result.summary.edge_rule_applied] ?? ultimo.result.summary.edge_rule_applied)}</dd>
              <dt>{t('Huella del resultado')}</dt><dd><code>{ultimo.result_hash?.slice(0, 12)}…</code></dd>
            </dl>
          )}
          {ultimo.computed_coverage && (
            <div>
              <h3>{t('Cobertura de los datos usados')}</h3>
              <p>
                <StatusBadge tone={ultimo.computed_coverage.computed_coverage === 'FULL' ? 'valid' : 'review'}>{t(COBERTURA[ultimo.computed_coverage.computed_coverage])}</StatusBadge>{' '}
                {ultimo.computed_coverage.criterion_version && <span className="muted">({t('criterio')} {ultimo.computed_coverage.criterion_version})</span>}
              </p>
              {ultimo.computed_coverage.datasets.length > 0 && (
                <ul>{ultimo.computed_coverage.datasets.map((d) => <li key={d.dataset_key}><code>{d.dataset_key}</code>: {t(CHEQUEO[d.check] ?? d.check)} <span className="muted">({t(ROL_DATASET[d.role])})</span></li>)}</ul>
              )}
              <p className="muted">{t('Es un cálculo con extensiones verificadas por la plataforma. «Parcial» significa que el dato no cubre todo el periodo hasta la fecha del análisis: no se afirma lo que no se observó. No equivale a cumplimiento ni a ausencia de deforestación.')}</p>
            </div>
          )}
          {ultimo.primary_comparison && ultimo.primary_comparison.status !== 'NOT_COMPARABLE' && (
            <Alert tone={ultimo.primary_comparison.status === 'REVIEW' ? 'review' : 'info'} title={ultimo.primary_comparison.status === 'REVIEW' ? t('Los dos análisis no coinciden: revisión humana') : t('Contraste con el proveedor principal')}>
              {t(ultimo.primary_comparison.reason)} <span className="muted">{t(ultimo.primary_comparison.basis)}</span>
            </Alert>
          )}
          {ultimo.primary_comparison?.status === 'NOT_COMPARABLE' && <p className="muted">{t('Sin contraste con el proveedor principal')}: {t(ultimo.primary_comparison.reason)}</p>}
          {ultimo.limits.length > 0 && (
            <>
              <h3>{t('Límites de este resultado')}</h3>
              <ul>{ultimo.limits.map((l) => <li key={l}>{t(l)}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
