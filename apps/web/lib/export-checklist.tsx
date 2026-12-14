'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError, api } from './api';
import { useI18n } from './i18n';
import { ErrorPanel, Loading, StatusBadge } from './ui';

// Lista de verificación «documentos para exportar» (decisión 2026-12-14). INFORMATIVA: orienta qué aportar y quién lo hace.
// No bloquea despachos ni acredita cumplimiento; los tipos son orientativos.
type Status = 'ACCEPTED' | 'PENDING_REVIEW' | 'REJECTED' | 'EXPIRED' | 'MISSING';
interface Item {
  key: string; group: 'ORGANIZATION' | 'ORIGIN' | 'DELIVERY' | 'SHIPMENT'; label: string; kind: 'DOCUMENT' | 'COVERAGE' | 'OPTIONAL'; status: Status;
  detail: { expires_in_days?: number | null; covered?: number; total?: number; count?: number; remission_guides?: number; purchase_settlements?: number };
  responsible: { uploads: string; reviews: string; views: string };
}
interface Checklist { items: Item[]; note: string }

const ESTADO: Record<Status, { label: string; tone: 'valid' | 'review' | 'blocked' | 'neutral' }> = {
  ACCEPTED: { label: 'Aceptado y vigente', tone: 'valid' },
  PENDING_REVIEW: { label: 'Pendiente de revisión', tone: 'review' },
  REJECTED: { label: 'Rechazado: aporta uno nuevo', tone: 'blocked' },
  EXPIRED: { label: 'Vencido', tone: 'blocked' },
  MISSING: { label: 'Sin aportar', tone: 'neutral' },
};
const GRUPO: Record<Item['group'], string> = { ORGANIZATION: 'De la organización', ORIGIN: 'De origen', DELIVERY: 'De las entregas', SHIPMENT: 'De los embarques' };

export function ExportChecklist({ orgId }: { orgId: string }) {
  const { t } = useI18n();
  const [d, setD] = useState<Checklist | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    api<Checklist>(`/api/v1/organizations/${orgId}/export-documents-checklist`).then((r) => { setD(r); setError(null); }).catch((e) => setError(e as ApiError));
  }, [orgId]);

  if (error) return <ErrorPanel error={error} />;
  if (!d) return <Loading label={t('Cargando la lista de verificación…')} />;
  const grupos = (Object.keys(GRUPO) as Item['group'][]).map((g) => ({ g, items: d.items.filter((i) => i.group === g) })).filter((x) => x.items.length);
  return (
    <section className="card" aria-labelledby="chk-h">
      <h2 id="chk-h">{t('Documentos para exportar: lista de verificación')}</h2>
      <p className="muted">{t(d.note)}</p>
      {grupos.map(({ g, items }) => (
        <div key={g}>
          <h3>{t(GRUPO[g])}</h3>
          <div className="table-wrap">
            <table aria-label={t(GRUPO[g])}>
              <thead><tr><th scope="col">{t('Documento')}</th><th scope="col">{t('Estado')}</th><th scope="col">{t('Quién aporta')}</th><th scope="col">{t('Quién verifica')}</th><th scope="col">{t('Quién lo ve')}</th></tr></thead>
              <tbody>
                {items.map((i) => {
                  const dt = i.detail;
                  const cobertura = i.kind === 'COVERAGE' && dt.total !== undefined ? `${dt.covered ?? 0}/${dt.total}` : null;
                  const extra = i.kind === 'OPTIONAL' ? `${dt.count ?? 0} ${t('documento(s)')}` : null;
                  const vence = i.kind === 'DOCUMENT' && dt.expires_in_days != null && dt.expires_in_days >= 0 && dt.expires_in_days <= 30 ? t('Vence en {n} días', { n: dt.expires_in_days }) : null;
                  return (
                    <tr key={i.key}>
                      <td>{t(i.label)}{i.kind === 'OPTIONAL' && <span className="muted"> ({t('voluntario')})</span>}
                        {i.key === 'DELIVERY_SUPPORTS' && <div className="muted">{t('Guías de remisión')}: {dt.remission_guides ?? 0} · {t('Liquidaciones de compra')}: {dt.purchase_settlements ?? 0}</div>}</td>
                      <td><StatusBadge tone={ESTADO[i.status].tone}>{t(ESTADO[i.status].label)}</StatusBadge>{cobertura && <span className="muted"> · {cobertura}</span>}{extra && <span className="muted"> · {extra}</span>}{vence && <div className="muted">{vence}</div>}</td>
                      <td>{t(i.responsible.uploads)}</td><td>{t(i.responsible.reviews)}</td><td>{t(i.responsible.views)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <p className="muted"><Link href={`/organizaciones/${orgId}/documentos`}>{t('Ir a Documentos')}</Link> · {t('Los soportes de entrega se vinculan desde cada entrega.')}</p>
    </section>
  );
}
