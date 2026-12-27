'use client';

// Aviso de pérdida satelital detectada: se muestra en la conclusión humana y en el expediente. No es una conclusión ni bloquea por sí solo.
import { useI18n } from './i18n';
import { Alert } from './ui';

export interface LossSignal {
  plot_code: string; plot_version_id: string; level: string; primary_loss_present: boolean | null;
  raster: { loss_ha: number | null; upper_bound_ha: number | null; on_forest_ha: number | null; on_forest_upper_bound_ha: number | null } | null;
  comparison: string | null;
}

export const LOSS_LEVEL: Record<string, string> = {
  ON_BASELINE_FOREST: 'sobre bosque 2020',
  OUTSIDE_BASELINE_FOREST: 'fuera del bosque 2020 según el análisis propio',
  FOREST_OVERLAP_UNKNOWN: 'sin dato de si afecta bosque 2020',
};

export function LossNotice({ signals }: { signals: LossSignal[] }) {
  const { t, num } = useI18n();
  if (!signals.length) return null;
  const ha = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${num(v)} ha`);
  return (
    <Alert tone="review" title={t('Pérdida de cobertura arbórea detectada por satélite (desde 2021)')}>
      <ul>
        {signals.map((s) => (
          <li key={s.plot_version_id}>
            <strong>{s.plot_code}</strong>: {t(LOSS_LEVEL[s.level] ?? s.level)}.{' '}
            {s.raster ? `${t('Análisis propio')}: ${ha(s.raster.loss_ha)} (${t('cota precautoria')} ${ha(s.raster.upper_bound_ha)}); ${t('sobre bosque 2020')}: ${ha(s.raster.on_forest_ha)}. ` : ''}
            {s.primary_loss_present === true ? `${t('El proveedor principal también informa pérdida.')} ` : ''}
            {s.comparison === 'REVIEW' ? t('Los dos análisis discrepan: requiere revisión humana.') : ''}
          </li>
        ))}
      </ul>
      <p>{t('Es una señal para revisión humana: no prueba deforestación ni incumplimiento.')}</p>
    </Alert>
  );
}
