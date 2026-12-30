'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../../../lib/api';
import { useI18n } from '../../../../lib/i18n';
import { useWorkspace } from '../../../../lib/workspace';
import { BLOQUES_PASAPORTE, SelectorIdioma, VistaPasaporteCuerpo, type IdiomaPasaporte, type VistaPasaporte } from '../../../../lib/pasaporte';
import { Alert, Breadcrumb, EmptyState, ErrorPanel, Loading, PageHeader, StatusBadge } from '../../../../lib/ui';

// D-64 — Pasaportes de origen (lado de la EXPORTADORA). La exportadora elige QUÉ se muestra (lista blanca de bloques), ve la vista
// previa EXACTA y la envía al comprador, que la aprueba con su marca y producto. Nada se publica sin las dos aprobaciones.
// Ver la lista exige `passport:read`; proponer y retirar, `passport:manage` (y el servidor exige además leer el expediente).

interface Pasaporte {
  id: string; passport_code: string; status: 'PENDING_BUYER' | 'PUBLISHED' | 'REJECTED' | 'WITHDRAWN'; buyer_email: string; case_number: string; snapshot_number: number; lot_code: string;
  brand_name: string | null; product_name: string | null; proposed_at: string; published_at: string | null; buyer_reason: string | null; withdrawn_side: string | null; withdrawn_reason: string | null;
  views_total: number; public_url: string | null; blocks: string[]; content: VistaPasaporte | null; preview: VistaPasaporte;
}
interface Candidato { snapshot_id: string; case_number: string; snapshot_number: number; lot_code: string; product: string; buyers: Array<{ grant_id: string; grantee_email: string; expires_at: string }> }

const TONO = { PENDING_BUYER: 'review', PUBLISHED: 'valid', REJECTED: 'blocked', WITHDRAWN: 'neutral' } as const;
const ESTADO = { PENDING_BUYER: 'Esperando aprobación del comprador', PUBLISHED: 'Publicado', REJECTED: 'Rechazado por el comprador', WITHDRAWN: 'Retirado' } as const;

export default function PasaportesPage() {
  const ws = useWorkspace();
  const { t, dt } = useI18n();
  const orgId = ws.activeOrg?.id ?? '';
  const base = `/api/v1/organizations/${orgId}/passports`;
  const [rows, setRows] = useState<Pasaporte[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [retirando, setRetirando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');

  const cargar = useCallback(async () => {
    if (!orgId) return;
    try { setRows((await api<{ passports: Pasaporte[] }>(base)).passports); setError(null); } catch (e) { setError(e as ApiError); }
  }, [base, orgId]);
  useEffect(() => { void cargar(); }, [cargar]);

  if (!ws.activeOrg) return null;
  const migas = <Breadcrumb items={[{ label: ws.activeOrg.name, href: `/organizaciones/${orgId}` }, { label: t('Pasaportes de origen') }]} />;
  if (!ws.can('passport:read')) {
    return (<>{migas}<PageHeader title={t('Pasaportes de origen')} />
      <Alert tone="review" title={t('No tienes permiso para ver los pasaportes de origen.')}><p>{t('Pide a la administración de tu organización que te conceda el permiso.')}</p></Alert></>);
  }

  const retirar = async (e: FormEvent, id: string) => {
    e.preventDefault();
    try {
      await api(`${base}/${id}/withdraw`, { method: 'POST', body: { reason: motivo } });
      setAviso(t('Pasaporte retirado. La página pública ya no muestra su contenido.')); setRetirando(null); setMotivo(''); await cargar();
    } catch (err) { setError(err as ApiError); }
  };

  return (
    <>
      {migas}
      <PageHeader title={t('Pasaportes de origen')} meta={<span>{t('QR para el empaque del producto terminado: el consumidor ve el origen del cacao, solo lo que autorizan tu organización y el comprador')}</span>} />
      <Alert tone="info" title={t('Qué es y qué no es')}>
        <p>{t('Es una página pública con el contenido que tu organización elige y el comprador aprueba. Nunca muestra nombres de productores, coordenadas, documentos, cantidades ni precios.')}</p>
        <p>{t('No es una certificación ni la DDS: la DDS la presenta el operador de la UE.')}</p>
      </Alert>
      {aviso && <Alert tone="valid" title={aviso} />}
      {error && <ErrorPanel error={error} onRetry={() => void cargar()} />}
      {ws.can('passport:manage') && <NuevoPasaporte base={base} onCreado={async () => { setAviso(t('Propuesta enviada. El comprador la verá en «Compartido contigo» y decidirá si la publica.')); await cargar(); }} />}

      <section className="card" aria-labelledby="pas-lista">
        <h2 id="pas-lista">{t('Pasaportes')}</h2>
        {!rows && !error && <Loading label={t('Cargando pasaportes…')} />}
        {rows && rows.length === 0 && <EmptyState title={t('Todavía no hay pasaportes de origen.')}><p>{t('Propón uno a partir de un expediente aprobado.')}</p></EmptyState>}
        {rows && rows.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{t('Pasaporte')}</th><th>{t('Producto y marca')}</th><th>{t('Expediente')}</th><th>{t('Comprador')}</th><th>{t('Estado')}</th><th>{t('Lecturas')}</th><th>{t('Acciones')}</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.passport_code}</strong><br /><span className="muted">{dt(p.proposed_at)}</span></td>
                    <td>{p.product_name ? <>{p.product_name}<br /><span className="muted">{p.brand_name}</span></> : <span className="muted">{t('La marca lo indica al aprobar')}</span>}</td>
                    <td>{p.case_number} · {t('instantánea')} {p.snapshot_number}<br /><span className="muted">{p.lot_code}</span></td>
                    <td>{p.buyer_email}</td>
                    <td><StatusBadge tone={TONO[p.status]}>{t(ESTADO[p.status])}</StatusBadge>
                      {p.status === 'REJECTED' && p.buyer_reason && <p className="muted">{p.buyer_reason}</p>}
                      {p.status === 'WITHDRAWN' && <p className="muted">{p.withdrawn_side === 'BUYER' ? t('Retirado por el comprador') : t('Retirado por la exportadora')}: {p.withdrawn_reason}</p>}
                    </td>
                    <td>{p.views_total}</td>
                    <td>
                      <div className="actions">
                        {p.public_url && p.status === 'PUBLISHED' && <a href={p.public_url} target="_blank" rel="noreferrer">{t('Ver página pública')}</a>}
                        {p.status === 'PUBLISHED' && <Link href={`/etiqueta/pasaporte/${p.id}?org=${orgId}`}>{t('QR y etiqueta del empaque')}</Link>}
                        {ws.can('passport:manage') && (p.status === 'PUBLISHED' || p.status === 'PENDING_BUYER') && retirando !== p.id && (
                          <button type="button" onClick={() => { setRetirando(p.id); setMotivo(''); }}>{t('Retirar')}</button>
                        )}
                      </div>
                      {retirando === p.id && (
                        <form className="inline-form" onSubmit={(e) => void retirar(e, p.id)}>
                          <label htmlFor={`motivo-${p.id}`}>{t('Motivo del retiro')}</label>
                          <input id={`motivo-${p.id}`} required minLength={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                          <button type="submit">{t('Confirmar retiro')}</button>
                          <button type="button" onClick={() => setRetirando(null)}>{t('Cancelar')}</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function NuevoPasaporte({ base, onCreado }: { base: string; onCreado: () => Promise<void> }) {
  const { t } = useI18n();
  const [cands, setCands] = useState<Candidato[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [snap, setSnap] = useState('');
  const [grant, setGrant] = useState('');
  const [bloques, setBloques] = useState<string[]>(['REGION', 'PRODUCERS', 'HARVEST', 'PROCESS', 'SATELLITE', 'RISK', 'EXPORTER']);
  const [mensaje, setMensaje] = useState('');
  const [previa, setPrevia] = useState<{ preview: VistaPasaporte; preview_hash: string } | null>(null);
  const [idioma, setIdioma] = useState<IdiomaPasaporte>('es');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api<{ candidates: Candidato[] }>(`${base}/candidates`).then((r) => {
      setCands(r.candidates);
      if (r.candidates[0]) { setSnap(r.candidates[0].snapshot_id); setGrant(r.candidates[0].buyers[0]?.grant_id ?? ''); }
    }).catch((e) => setError(e as ApiError));
  }, [base]);

  const elegido = cands?.find((c) => c.snapshot_id === snap);
  const cuerpo = () => ({ dd_snapshot_id: snap, blocks: bloques.filter((b) => !(b === 'REGION' && bloques.includes('REGION_CANTON'))), ...(mensaje.trim() ? { origin_message: mensaje.trim() } : {}) });
  const verPrevia = async (e: FormEvent) => {
    e.preventDefault();
    try { setPrevia(await api(`${base}/preview`, { method: 'POST', body: cuerpo() })); setError(null); } catch (err) { setPrevia(null); setError(err as ApiError); }
  };
  const enviar = async () => {
    setEnviando(true);
    try {
      await api(base, { method: 'POST', body: { operation_id: crypto.randomUUID(), grant_id: grant, ...cuerpo() } });
      setPrevia(null); setMensaje(''); await onCreado();
    } catch (err) { setError(err as ApiError); } finally { setEnviando(false); }
  };

  return (
    <section className="card" aria-labelledby="pas-nuevo">
      <h2 id="pas-nuevo">{t('Proponer un pasaporte de origen')}</h2>
      {!cands && !error && <Loading label={t('Buscando expedientes aprobados…')} />}
      {error && <Alert tone="blocked" title={t('No se pudo completar')}><p>{error.message}</p>{error.body.details?.map((d, i) => <p key={i} className="muted">{d.field}: {d.reason}</p>)}</Alert>}
      {cands && cands.length === 0 && (
        <EmptyState title={t('No hay expedientes listos para pasaporte.')}>
          <p>{t('Hace falta un expediente preparado (READY) y aprobado, y una concesión vigente del comprador sobre esa instantánea. Un expediente bloqueado o no apto no se publica.')}</p>
        </EmptyState>
      )}
      {cands && cands.length > 0 && (
        <form className="form" onSubmit={(e) => void verPrevia(e)}>
          <label htmlFor="pas-snap">{t('Expediente aprobado')}</label>
          <select id="pas-snap" value={snap} onChange={(e) => { setSnap(e.target.value); setGrant(cands.find((c) => c.snapshot_id === e.target.value)?.buyers[0]?.grant_id ?? ''); setPrevia(null); }}>
            {cands.map((c) => <option key={c.snapshot_id} value={c.snapshot_id}>{c.case_number} · {t('instantánea')} {c.snapshot_number} · {c.lot_code} · {c.product}</option>)}
          </select>
          <label htmlFor="pas-grant">{t('Comprador que aprueba')}</label>
          <select id="pas-grant" value={grant} onChange={(e) => setGrant(e.target.value)}>
            {elegido?.buyers.map((b) => <option key={b.grant_id} value={b.grant_id}>{b.grantee_email}</option>)}
          </select>
          <p className="field-help">{t('Es la cuenta con concesión vigente sobre esa instantánea. Desde «Compartido contigo» verá la vista previa exacta, añadirá su marca y producto y decidirá.')}</p>
          <fieldset>
            <legend>{t('Qué verá el consumidor')}</legend>
            <p className="field-help">{t('El producto, el país de origen y el expediente aprobado se muestran siempre.')}</p>
            {BLOQUES_PASAPORTE.map((b) => (
              <label key={b.code} className="checkbox-row">
                <input type="checkbox" checked={bloques.includes(b.code)} onChange={(e) => { setPrevia(null); setBloques(e.target.checked ? [...bloques, b.code] : bloques.filter((x) => x !== b.code)); }} />
                <span><strong>{t(b.label)}</strong> — <span className="muted">{t(b.help)}</span></span>
              </label>
            ))}
          </fieldset>
          <label htmlFor="pas-msg">{t('Mensaje de origen (opcional)')}</label>
          <textarea id="pas-msg" maxLength={600} rows={3} value={mensaje} onChange={(e) => { setMensaje(e.target.value); setPrevia(null); }} />
          <p className="field-help">{t('Máximo 600 caracteres. No escribas afirmaciones como «certificado» o «libre de deforestación»: el comprador lo revisa antes de aprobar.')}</p>
          <div className="actions"><button type="submit">{t('Ver vista previa')}</button></div>
        </form>
      )}
      {previa && (
        <div className="pas-previa">
          <div className="actions"><strong>{t('Vista previa (sin marca: la añade el comprador)')}</strong><SelectorIdioma idioma={idioma} onChange={setIdioma} /></div>
          <VistaPasaporteCuerpo v={previa.preview} idioma={idioma} />
          <div className="actions">
            <button type="button" disabled={enviando || !grant} onClick={() => void enviar()}>{t('Enviar al comprador para su aprobación')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
