'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../../lib/api';
import { regionOf, useI18n } from '../../../lib/i18n';
import { useWorkspace } from '../../../lib/workspace';
import { Alert, EmptyState, ErrorPanel, Loading, PageHeader, StatusBadge, type Tone } from '../../../lib/ui';

// D-57 / ADR-0010 — Plataforma → Demos (solo SUPER_ADMIN, `demo_trial:manage`).
//
// Lo que esta pantalla no puede dejar de decir:
//   · cada demo es una organización NUEVA marcada como demo, con datos sintéticos y vencimiento; nunca toca una real;
//   · el prospecto entra como administrador de SU demo; Terra Link no envía correos: el enlace se muestra UNA vez;
//   · al vencer, la demo queda en solo lectura; al terminar la retención se cierra y se borran los datos de contacto;
//   · la mayoría llega del CRM tras el diagnóstico; aquí se ven todas y se pueden otorgar a mano.

interface Trial {
  id: string; trial_ref: string; source: 'CRM' | 'MANUAL'; profile: 'EXPORTER' | 'COOP' | 'BUYER'; profile_label: string;
  organization_id: string; organization_name: string; organization_status: string; company: string;
  contact_email: string | null; contact_name: string | null; status: 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'PURGED';
  sample_data_status: 'PENDING' | 'LOADED' | 'FAILED'; sample_data_error: string | null; grant_status: string;
  duration_days: number; expires_at: string; extensions: number; first_login_at: string | null; active_days: number; milestones: string[];
  created_at: string;
}
interface Listado { enabled: boolean; quota_per_day: number; max_extensions: number; retention_days: number; trials: Trial[] }

const ESTADO: Record<Trial['status'], { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Activa', tone: 'valid' },
  SUSPENDED: { label: 'Suspendida', tone: 'blocked' },
  EXPIRED: { label: 'Vencida (solo lectura)', tone: 'review' },
  PURGED: { label: 'Cerrada', tone: 'neutral' },
};
const PERFIL: Record<Trial['profile'], string> = { EXPORTER: 'Exportador / procesador', COOP: 'Acopiador / cooperativa', BUYER: 'Comprador / importador' };
const HITO: Record<string, string> = { PLOT: 'Parcela', DOCUMENT: 'Documento', LOT: 'Lote', DD_CASE: 'Expediente DD', AI_CONNECTED: 'Asistente IA', IMPORT: 'Importación' };

type Accion = 'extend' | 'suspend' | 'reactivate' | 'reissue-invitation';

export default function DemosPlataformaPage() {
  const ws = useWorkspace();
  const { t, locale } = useI18n();
  // Con DEMO_PROVISIONING_ENABLED=false todas las rutas de demos responden 404 (D-57): se explica, no es un error.
  const [deshabilitada, setDeshabilitada] = useState(false);
  const [data, setData] = useState<Listado | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [abierta, setAbierta] = useState<{ id: string; accion: Accion } | null>(null);
  const [motivo, setMotivo] = useState('');
  const [dias, setDias] = useState(2);
  const [errAccion, setErrAccion] = useState<ApiError | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enlace, setEnlace] = useState<{ empresa: string; link: string } | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!ws.isPlatformAdmin) return;
    setError(null);
    try { setData(await api<Listado>('/api/v1/platform/demo-trials')); setDeshabilitada(false); }
    catch (e) {
      if ((e as ApiError).status === 404) { setDeshabilitada(true); return; }
      setError(e as ApiError);
    }
  }, [ws.isPlatformAdmin]);
  useEffect(() => { void cargar(); }, [cargar]);

  async function ejecutar(e: FormEvent) {
    e.preventDefault();
    if (!abierta) return;
    setEnviando(true); setErrAccion(null); setOk(null); setEnlace(null);
    try {
      const body = abierta.accion === 'extend' ? { days: dias } : abierta.accion === 'reissue-invitation' ? undefined : { reason: motivo.trim() };
      const r = await api<Trial & { invitation_link?: string }>(`/api/v1/platform/demo-trials/${abierta.id}/${abierta.accion}`, { method: 'POST', body });
      if (r.invitation_link) setEnlace({ empresa: r.company, link: r.invitation_link });
      setOk({ extend: 'Demo extendida.', suspend: 'Demo suspendida.', reactivate: 'Demo reactivada.', 'reissue-invitation': 'Nuevo enlace emitido; el anterior ya no sirve.' }[abierta.accion]);
      setAbierta(null); setMotivo('');
      await cargar();
    } catch (er) { setErrAccion(er as ApiError); }
    finally { setEnviando(false); }
  }

  if (!ws.isPlatformAdmin) {
    return <ErrorPanel error={new ApiError(403, { code: 'PERMISSION_DENIED', message: 'Esta pantalla es de la administración de la plataforma.', request_id: null })} />;
  }

  const fecha = (s: string | null) => (s ? new Date(s).toLocaleDateString(regionOf(locale)) : '—');
  const necesitaMotivo = abierta?.accion === 'suspend' || abierta?.accion === 'reactivate';

  return (
    <>
      <PageHeader title={t('Demos de autoservicio')} meta={t('Demos de 3 a 5 días otorgadas por el CRM tras el diagnóstico, o a mano desde aquí')} />
      <Alert tone="info" title={t('Qué es y qué no es esto')}>
        <p>{t('Cada demo es una organización nueva marcada como demo, con datos de ejemplo sintéticos y fecha de vencimiento. Nunca toca una organización real. El prospecto entra como administrador de su demo. Al vencer queda en solo lectura; al terminar la retención se cierra y se borran sus datos de contacto. Desde una demo no se comparten datos con cuentas reales ni se usan webhooks o proveedores satelitales.')}</p>
      </Alert>
      {(deshabilitada || (data && !data.enabled)) && (
        <Alert tone="review" title={t('La provisión de demos está deshabilitada en esta instalación')}>
          <p>{t('Se activa solo en el entorno de demos, con DEMO_PROVISIONING_ENABLED y el secreto compartido con el CRM.')}</p>
        </Alert>
      )}
      {ok && <Alert tone="valid" title={t(ok)}><p>{t('El cambio quedó registrado en la auditoría.')}</p></Alert>}
      {enlace && <EnlaceUnaVez empresa={enlace.empresa} link={enlace.link} />}

      {deshabilitada ? null : error ? <ErrorPanel error={error} onRetry={cargar} /> : !data ? <Loading label={t('Cargando demos…')} /> : (
        <>
          <p className="muted">{t('Cupo diario')}: {data.quota_per_day} · {t('Extensiones máximas')}: {data.max_extensions} · {t('Retención tras vencer (días)')}: {data.retention_days}</p>
          {data.trials.length === 0 ? (
            <EmptyState title={t('Aún no hay demos.')}><p>{t('Aparecerán aquí cuando el CRM o la plataforma otorguen una.')}</p></EmptyState>
          ) : (
            <section className="card" aria-labelledby="demos-lista">
              <h2 id="demos-lista">{t('Demos')}</h2>
              <div className="table-wrap">
                <table>
                  <caption className="sr-only">{t('Demos')}</caption>
                  <thead><tr><th>{t('Empresa')}</th><th>{t('Perfil')}</th><th>{t('Estado')}</th><th>{t('Vence')}</th><th>{t('Uso')}</th><th>{t('Acción')}</th></tr></thead>
                  <tbody>
                    {data.trials.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <strong>{d.company}</strong>
                          <br /><small>{d.contact_name ?? '—'}{d.contact_email ? ` · ${d.contact_email}` : ''}</small>
                          <br /><small className="muted">{d.source === 'CRM' ? t('Desde el CRM') : t('Otorgada a mano')} · {d.trial_ref}</small>
                        </td>
                        <td>{t(PERFIL[d.profile])}</td>
                        <td>
                          <StatusBadge tone={ESTADO[d.status].tone}>{t(ESTADO[d.status].label)}</StatusBadge>
                          {d.sample_data_status !== 'LOADED' && <><br /><small>{t('Datos de ejemplo')}: {d.sample_data_status === 'FAILED' ? t('fallaron') : t('pendientes')}</small></>}
                          {d.sample_data_error && <><br /><small className="muted">{d.sample_data_error}</small></>}
                          {d.profile === 'BUYER' && d.status === 'ACTIVE' && <><br /><small>{d.grant_status === 'GRANTED' ? t('Lote del proveedor compartido') : t('Compartirá el lote cuando el prospecto acepte la invitación')}</small></>}
                        </td>
                        <td>{fecha(d.expires_at)}{d.extensions > 0 && <><br /><small>{t('Extendida')} ×{d.extensions}</small></>}</td>
                        <td>
                          {d.first_login_at ? <>{t('Primer ingreso')}: {fecha(d.first_login_at)}</> : <small>{t('Aún no ingresa')}</small>}
                          <br /><small>{t('Días activos')}: {d.active_days}{d.milestones.length ? ` · ${d.milestones.map((m) => t(HITO[m] ?? m)).join(', ')}` : ''}</small>
                        </td>
                        <td>
                          <div className="stack">
                            {d.status !== 'PURGED' && d.extensions < data.max_extensions && <button type="button" className="secondary inline" onClick={() => { setAbierta({ id: d.id, accion: 'extend' }); setErrAccion(null); }}>{t('Extender')}</button>}
                            {d.status === 'ACTIVE' && <button type="button" className="secondary inline" onClick={() => { setAbierta({ id: d.id, accion: 'suspend' }); setMotivo(''); setErrAccion(null); }}>{t('Suspender')}</button>}
                            {d.status === 'SUSPENDED' && <button type="button" className="secondary inline" onClick={() => { setAbierta({ id: d.id, accion: 'reactivate' }); setMotivo(''); setErrAccion(null); }}>{t('Reactivar')}</button>}
                            {d.status === 'ACTIVE' && !d.first_login_at && <button type="button" className="secondary inline" onClick={() => { setAbierta({ id: d.id, accion: 'reissue-invitation' }); setErrAccion(null); }}>{t('Nuevo enlace')}</button>}
                          </div>
                          {abierta?.id === d.id && (
                            <form onSubmit={ejecutar} className="stack">
                              {abierta.accion === 'extend' && (
                                <label>{t('Días adicionales')}
                                  <select value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                                </label>
                              )}
                              {necesitaMotivo && (
                                <label>{abierta.accion === 'suspend' ? t('Motivo de la suspensión') : t('Motivo de la reactivación')}
                                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} minLength={3} required />
                                </label>
                              )}
                              {abierta.accion === 'reissue-invitation' && <p className="field-help">{t('El enlace anterior dejará de servir. El nuevo se muestra una sola vez.')}</p>}
                              {errAccion && <ErrorPanel error={errAccion} />}
                              <button type="submit" disabled={enviando || (necesitaMotivo && motivo.trim().length < 3)}>{enviando ? t('Enviando…') : t('Confirmar')}</button>
                              <button type="button" className="secondary" onClick={() => setAbierta(null)}>{t('Cancelar')}</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {data.enabled && <OtorgarDemo onCreated={async (emp, link) => { setEnlace({ empresa: emp, link }); setOk(null); await cargar(); }} />}
        </>
      )}
    </>
  );
}

/** El enlace de invitación se muestra una sola vez: Terra Link no lo guarda ni lo envía por correo (ADR-0005). */
function EnlaceUnaVez({ empresa, link }: { empresa: string; link: string }) {
  const { t } = useI18n();
  const [copiado, setCopiado] = useState(false);
  return (
    <Alert tone="review" title={t('Enlace de acceso (se muestra una sola vez)')}>
      <p>{t('Envíalo a la persona de')} <strong>{empresa}</strong>. {t('Con él define su contraseña y entra como administradora de su demo. Vence en 72 horas.')}</p>
      <p><code style={{ wordBreak: 'break-all' }}>{link}</code></p>
      <button type="button" className="secondary inline" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopiado(true)); }}>{copiado ? t('Copiado') : t('Copiar enlace')}</button>
    </Alert>
  );
}

function OtorgarDemo({ onCreated }: { onCreated: (empresa: string, link: string) => Promise<void> }) {
  const { t } = useI18n();
  const vacio = { company: '', email: '', first_name: '', last_name: '', profile: 'EXPORTER', duration_days: '5' };
  const [form, setForm] = useState(vacio);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const ref = `man_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const r = await api<Trial & { invitation_link: string | null }>('/api/v1/platform/demo-trials', {
        method: 'POST',
        body: { trial_ref: ref, company: form.company, contact: { email: form.email, first_name: form.first_name, last_name: form.last_name }, profile: form.profile, duration_days: Number(form.duration_days) },
      });
      setForm(vacio);
      await onCreated(r.company, r.invitation_link ?? '');
    } catch (err) { setError(err as ApiError); }
    finally { setBusy(false); }
  }
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });

  return (
    <section className="card form" aria-labelledby="otorgar-demo">
      <h2 id="otorgar-demo">{t('Otorgar una demo a mano')}</h2>
      <p className="field-help">{t('Para casos fuera del flujo del CRM (feria, referido, cuenta estratégica). Productores: mejor una demo guiada.')}</p>
      <form onSubmit={submit}>
        <label htmlFor="d-company">{t('Empresa')}</label>
        <input id="d-company" required maxLength={160} {...field('company')} />
        <label htmlFor="d-email">{t('Correo de la persona')}</label>
        <input id="d-email" type="email" required {...field('email')} />
        <label htmlFor="d-first">{t('Nombre')}</label>
        <input id="d-first" required maxLength={80} {...field('first_name')} />
        <label htmlFor="d-last">{t('Apellido')}</label>
        <input id="d-last" required maxLength={80} {...field('last_name')} />
        <label htmlFor="d-profile">{t('Perfil')}</label>
        <select id="d-profile" {...field('profile')}>
          <option value="EXPORTER">{t('Exportador / procesador')}</option>
          <option value="COOP">{t('Acopiador / cooperativa')}</option>
          <option value="BUYER">{t('Comprador / importador')}</option>
        </select>
        <label htmlFor="d-days">{t('Duración')}</label>
        <select id="d-days" {...field('duration_days')}>
          <option value="3">{t('3 días')}</option>
          <option value="5">{t('5 días')}</option>
        </select>
        {error && <ErrorPanel error={error} />}
        <button type="submit" disabled={busy} aria-busy={busy}>{busy ? t('Creando…') : t('Otorgar demo')}</button>
      </form>
    </section>
  );
}
