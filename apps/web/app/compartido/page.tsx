'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, apiDownload, session } from '../../lib/api';
import { LanguageSwitcher, useI18n } from '../../lib/i18n';
import { serverText } from '../../lib/server-text';
import { Alert, EmptyState, ErrorPanel, Loading, PageHeader, StatusBadge, type Tone } from '../../lib/ui';

// P1-001 / P1-002 — Acceso del destinatario de una concesión: **su** lista, **su** vista y **su** descarga.
//
// QUIÉN ES LA AUDIENCIA EXTERNA
// El **destinatario autenticado de una concesión vigente**, no un rol. `BUYER` por sí solo no concede nada:
// lo que habilita es la concesión, sobre **recursos concretos**, con **vencimiento** y **revocación**.
//
// POR QUÉ VIVE FUERA DEL ESPACIO DE TRABAJO
// Quien entra aquí **no es miembro** de la organización dueña. No tiene organización activa, ni menú de
// operación, ni permisos de tenant: solo lo que se le concedió. Montarlo dentro de `/organizaciones` daría a
// entender una pertenencia que no existe.
//
// QUÉ SE VE, Y QUÉ NO
// La **proyección autorizada** que ya define P0-003: códigos, estados y agregados. **Sin identidad de
// productores, sin geometrías y sin documentos personales** — la concesión no levanta la clasificación. Y la
// descarga es una **vista compartida interna**: **no** es un paquete DD ni una declaración oficial.

interface Concesion { id: string; organization: string; resource_type: string; can_read: boolean; can_download: boolean; include_documents?: boolean; include_geometries?: boolean; include_export_documents?: boolean; include_commercial_documents?: boolean; expires_at: string }
interface Soporte { version_id: string; title: string; document_type: string; version_number: number; file_name: string; mime_type: string; size_bytes: number; sha256: string; matches_stored_sha256: boolean; used_by: string[]; expires_at: string | null; expired: boolean; availability: 'AVAILABLE' | 'PENDING' | 'REJECTED' | 'SCAN_FAILED'; downloadable: boolean }
interface Produccion {
  period: { precision: string; start: string | null; end: string | null; note: string; deliveries: { total: number; declared: number; declared_unknown: number; not_declared: number; corrected: number };
    by_origin_delivery: Array<{ state: string; precision: string | null; start: string | null; end: string | null; corrections: number }> };
  country: { parcels: { total: number; declared: number; declared_unknown: number; not_declared: number }; declared_countries: Array<{ country: string; parcels: number }>; note: string };
}
interface Geometrias { case_number: string; snapshot_number: number; snapshot_content_hash: string; without_geometry_count: number; geojson: { type: 'FeatureCollection'; features: Array<{ type: 'Feature'; geometry: unknown; properties: { production_country?: { state: string; country: string | null; declaration_number: number }; plot_code: string; version_number: number | null; geometry_type: string | null; geometry_hash: string | null; validation_status: string | null } }> }; limits: string[] }
interface Soportes { case_number: string; snapshot_number: number; snapshot_content_hash: string; documents: Soporte[]; restricted_count: number; can_download: boolean; limits: string[] }
const DISPONIBILIDAD: Record<Soporte['availability'], { tono: Tone; texto: string }> = {
  AVAILABLE: { tono: 'valid', texto: 'Disponible' }, PENDING: { tono: 'review', texto: 'Análisis pendiente' },
  REJECTED: { tono: 'blocked', texto: 'Rechazado por el análisis antimalware' }, SCAN_FAILED: { tono: 'review', texto: 'El análisis falló' },
};
interface Indicador { code: string; label: string; state: string; note: string; basis?: { version?: string | null; evaluated_at?: string | null } }
interface Periodo { precision: string; start: string | null; end: string | null; note: string; inherited_range?: { start: string; end: string; note: string } | null }

interface Proyeccion {
  resource_type: string; nota: string; public_reference?: string | null;
  indicators?: Indicador[]; production_period?: Periodo;
  lot_code?: string; status?: string; product?: string; origin_status?: string; productores?: number; parcelas?: number;
  shipment_code?: string; destination_country?: string; dispatch_at?: string | null; items?: number;
  case_number?: string; snapshot_number?: number; readiness?: string; content_hash?: string;
  currency?: { current: boolean; changed_since_snapshot: boolean; newer_snapshot_exists: boolean; shipment_dispatched: boolean; checked_at: string; note: string };
  requirements?: Array<{ code: string; status: string }>;
  documents?: { shared: boolean; shareable_count?: number; restricted_count?: number };
  geometries?: { shared: boolean; count?: number };
  export_documents?: { shared: boolean; count?: number; commercial_included?: boolean };
  production?: Produccion;
}
interface DocEnvio { owner?: 'ORGANIZATION' | 'SHIPMENT'; version_id: string; title: string; document_type: string; type_label: string; version_number: number; file_name: string; mime_type: string; size_bytes: number; sha256: string; issuer: string | null; expires_at: string | null; expired: boolean; review: 'ACCEPTED' | 'PENDING_REVIEW'; availability: Soporte['availability']; downloadable: boolean }
interface DocsEnvio { shipment_code: string; shipment_status: string; can_download: boolean; commercial_included: boolean; organization_documents_included?: boolean; documents: DocEnvio[]; limits: string[] }

const TIPO: Record<string, string> = { LOT: 'Lote', SHIPMENT: 'Embarque', DD_SNAPSHOT: 'Instantánea de diligencia' };

// Seis estados, seis tonos. Nada se pinta de «conforme» salvo lo que de verdad es favorable, y el texto
// acompaña al color: UX-D exige no depender solo del color.
const ESTADO: Record<string, { tono: Tone; texto: string }> = {
  FAVORABLE: { tono: 'valid', texto: 'Favorable' },
  DESFAVORABLE: { tono: 'blocked', texto: 'Desfavorable' },
  PENDIENTE: { tono: 'review', texto: 'Pendiente' },
  DESACTUALIZADO: { tono: 'review', texto: 'Desactualizado' },
  NO_EVALUABLE: { tono: 'neutral', texto: 'No evaluable' },
  SIN_EVALUAR: { tono: 'neutral', texto: 'Sin evaluar' },
};

const PRECISION: Record<string, string> = {
  DAY: 'precisión de día', MONTH: 'precisión de mes',
  UNKNOWN: 'declarado desconocido', NONE: 'sin declarar',
};

export default function CompartidoPage() {
  const { t, dt, locale } = useI18n();
  const st = (es: string) => serverText(locale, es);
  const [grants, setGrants] = useState<Concesion[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [abierta, setAbierta] = useState<{ id: string; datos: Proyeccion } | null>(null);
  const [soportes, setSoportes] = useState<Soportes | null>(null);
  const [geometrias, setGeometrias] = useState<Geometrias | null>(null);
  const [docsEnvio, setDocsEnvio] = useState<DocsEnvio | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [haySesion, setHaySesion] = useState<boolean | null>(null);

  const cargar = useCallback(async () => {
    if (!session.get()) { setHaySesion(false); return; }
    setHaySesion(true);
    try { setGrants((await api<{ grants: Concesion[] }>('/api/v1/granted')).grants); setError(null); }
    catch (e) { setError(e as ApiError); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  const abrir = async (g: Concesion) => {
    try {
      setSoportes(null); setGeometrias(null); setDocsEnvio(null);
      const datos = await api<Proyeccion>(`/api/v1/granted/${g.id}`);
      setAbierta({ id: g.id, datos });
      if (datos.export_documents?.shared) setDocsEnvio(await api<DocsEnvio>(`/api/v1/granted/${g.id}/export-documents`));
      // Los soportes tienen su propia ruta y solo existen si la concesión los incluye; la API revalida cada acceso.
      if (g.include_documents) setSoportes(await api<Soportes>(`/api/v1/granted/${g.id}/documents`));
      if (g.include_geometries) setGeometrias(await api<Geometrias>(`/api/v1/granted/${g.id}/geometries`));
      setError(null);
    } catch (e) { setError(e as ApiError); setAbierta(null); setSoportes(null); setGeometrias(null); setDocsEnvio(null); }
  };

  const descargar = async (g: Concesion) => {
    try {
      const r = await apiDownload(`/api/v1/granted/${g.id}/download`, `vista-compartida-${g.id}.json`);
      setAviso(t('Descargado {archivo} ({bytes} bytes). Es una vista compartida interna, no un paquete DD.', { archivo: r.filename, bytes: r.bytes }));
      setError(null);
    } catch (e) { setError(e as ApiError); }
  };

  const guardarGeojson = (g: Geometrias) => {
    const blob = new Blob([JSON.stringify(g.geojson)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `parcelas-${g.case_number}-instantanea-${g.snapshot_number}.geojson`; a.click();
    URL.revokeObjectURL(url);
    setAviso(t('Guardado {archivo}: {n} geometría(s) de la instantánea {snapshot}. No es una presentación oficial.', { archivo: a.download, n: g.geojson.features.length, snapshot: g.snapshot_number }));
  };

  const descargarDocEnvio = async (grantId: string, d: DocEnvio) => {
    try {
      const r = await apiDownload(`/api/v1/granted/${grantId}/export-documents/${d.version_id}/content`, d.file_name);
      setAviso(t('Descargado {archivo} ({bytes} bytes), versión {version}. Huella SHA-256 {sha}. Un documento aportado no queda certificado por Terra Link.', { archivo: r.filename, bytes: r.bytes, version: d.version_number, sha: d.sha256 }));
      setError(null);
    } catch (e) { setError(e as ApiError); }
  };

  const descargarSoporte = async (grantId: string, s: Soporte) => {
    try {
      const r = await apiDownload(`/api/v1/granted/${grantId}/documents/${s.version_id}/content`, s.file_name);
      setAviso(t('Descargado {archivo} ({bytes} bytes), versión {version}. Huella SHA-256 {sha}. Un documento aportado no queda certificado por Terra Link.', { archivo: r.filename, bytes: r.bytes, version: s.version_number, sha: s.sha256 }));
      setError(null);
    } catch (e) { setError(e as ApiError); }
  };

  if (haySesion === false) {
    return (
      <main className="tl-portal"><div className="tl-portal-card">
        <PageHeader title={t('Recursos compartidos contigo')} />
        <Alert tone="info" title={t('Inicia sesión')}>
          <p>{t('Lo compartido contigo se abre con tu cuenta.')} <Link href="/">{t('Inicia sesión para verlo')}</Link>.</p>
        </Alert>
      </div></main>
    );
  }

  return (
    <main className="tl-portal"><div className="tl-portal-card">
      <div className="lang-row"><LanguageSwitcher /></div>
      <PageHeader
        title={t('Recursos compartidos contigo')}
        meta={t('Lo que otras organizaciones te han concedido: recursos concretos, con vencimiento y revocables en cualquier momento.')}
      />

      <Alert tone="info" title={t('Qué es y qué no es esto')}>
        <p>
          {t('Ves una')} <strong>{t('proyección autorizada')}</strong>{t(': códigos, estados y agregados.')}
          <strong> {t('No incluye identidad de productores, ni geometrías, ni documentos personales')}</strong>{t(', porque una concesión no levanta la clasificación de los datos. Solo una concesión que lo indique expresamente añade los soportes de una instantánea o los documentos de exportación de un embarque.')}
          {' '}{t('Lo que descargues es una vista compartida interna:')} <strong>{t('no es un paquete DD ni una declaración oficial')}</strong>.
        </p>
      </Alert>

      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {aviso && <Alert tone="valid" title={t('Descarga completada')}><span style={{ overflowWrap: 'anywhere' }}>{aviso}</span></Alert>}
      {!grants && !error && <Loading label={t('Cargando lo compartido contigo…')} />}
      {grants && grants.length === 0 && (
        <EmptyState title={t('Todavía no hay nada compartido contigo.')}>
          <p className="muted">{t('Cuando una organización te conceda acceso a un recurso, aparecerá aquí.')}</p>
        </EmptyState>
      )}

      {grants && grants.length > 0 && (
        <div className="table-wrap"><table aria-label={t('Recursos compartidos contigo')}>
          <thead><tr>
            <th scope="col">{t('Organización')}</th><th scope="col">{t('Recurso')}</th><th scope="col">{t('Puedes')}</th>
            <th scope="col">{t('Vence')}</th><th scope="col">{t('Acciones')}</th>
          </tr></thead>
          <tbody>{grants.map((g) => (
            <tr key={g.id}>
              <td>{g.organization}</td>
              <td>{t(TIPO[g.resource_type] ?? g.resource_type)}</td>
              <td>
                {g.can_read && <StatusBadge tone="neutral">{t('Consultar')}</StatusBadge>}{' '}
                {g.can_download && <StatusBadge tone="neutral">{t('Descargar')}</StatusBadge>}
              </td>
              <td>{dt(g.expires_at)}</td>
              <td>
                {g.can_read && <button type="button" onClick={() => void abrir(g)}>{t('Ver')}</button>}
                {/* El botón de descarga solo existe si esa acción está concedida: la API lo revalida igual. */}
                {g.can_download && <button type="button" onClick={() => void descargar(g)}>{t('Descargar')}</button>}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}

      {abierta && (
        <section aria-labelledby="vista-titulo">
          <h2 id="vista-titulo">{t(TIPO[abierta.datos.resource_type] ?? abierta.datos.resource_type)}</h2>
          <dl className="kv">
            {abierta.datos.lot_code && (<><dt className="muted">{t('Lote')}</dt><dd>{abierta.datos.lot_code}</dd>
              <dt className="muted">{t('Producto')}</dt><dd>{abierta.datos.product}</dd>
              <dt className="muted">{t('Estado')}</dt><dd>{abierta.datos.status}</dd>
              <dt className="muted">{t('Origen')}</dt><dd>{abierta.datos.origin_status}</dd>
              <dt className="muted">{t('Productores')}</dt><dd>{abierta.datos.productores}</dd>
              <dt className="muted">{t('Parcelas')}</dt><dd>{abierta.datos.parcelas}</dd></>)}
            {abierta.datos.shipment_code && (<><dt className="muted">{t('Embarque')}</dt><dd>{abierta.datos.shipment_code}</dd>
              <dt className="muted">{t('Estado')}</dt><dd>{abierta.datos.status}</dd>
              <dt className="muted">{t('Destino declarado')}</dt><dd>{abierta.datos.destination_country}</dd>
              <dt className="muted">{t('Ítems')}</dt><dd>{abierta.datos.items}</dd></>)}
            {abierta.datos.case_number && (<><dt className="muted">{t('Expediente')}</dt><dd>{abierta.datos.case_number}</dd>
              <dt className="muted">{t('Instantánea')}</dt><dd>{abierta.datos.snapshot_number}</dd>
              <dt className="muted">{t('Preparación (al capturar)')}</dt><dd>{abierta.datos.readiness}</dd>
              {abierta.datos.currency && <><dt className="muted">{t('Vigencia')}</dt><dd>{abierta.datos.currency.current ? t('Sin cambios detectados') : t('Desactualizada')}</dd></>}
              <dt className="muted">{t('Huella')}</dt><dd><code>{abierta.datos.content_hash?.slice(0, 16)}…</code></dd></>)}
            {abierta.datos.public_reference && (<><dt className="muted">{t('Referencia pública')}</dt><dd><code>{abierta.datos.public_reference}</code></dd></>)}
          </dl>
          {abierta.datos.currency && (!abierta.datos.currency.current || abierta.datos.currency.shipment_dispatched) && (
            <Alert tone="review" title={abierta.datos.currency.current ? t('El embarque vinculado ya fue despachado') : t('Esta instantánea ya no refleja el estado actual')}>
              <p>{st(abierta.datos.currency.note)}</p>
              {abierta.datos.currency.newer_snapshot_exists && <p>{t('Existe una instantánea posterior que esta concesión no incluye.')}</p>}
              {abierta.datos.currency.shipment_dispatched && <p>{t('El embarque vinculado está despachado.')}</p>}
            </Alert>
          )}
          {abierta.datos.production_period && (
            <p className="muted">
              <strong>{t('Período de producción:')}</strong>{' '}
              {abierta.datos.production_period.start
                ? <>{abierta.datos.production_period.start} – {abierta.datos.production_period.end} ({t(PRECISION[abierta.datos.production_period.precision])})</>
                : <strong>{t('desconocido')}</strong>}
              <br />{st(abierta.datos.production_period.note)}
            </p>
          )}
          {/* Procedencia histórica: SEPARADA del período, nunca presentada como cosecha declarada. */}
          {abierta.datos.production_period?.inherited_range && (
            <p className="muted">
              <strong>{t('Límites heredados (no es el período de producción):')}</strong>{' '}
              {abierta.datos.production_period.inherited_range.start} – {abierta.datos.production_period.inherited_range.end}
              <br />{st(abierta.datos.production_period.inherited_range.note)}
            </p>
          )}

          {abierta.datos.indicators && abierta.datos.indicators.length > 0 && (
            <>
              <h3>{t('Estado del lote')}</h3>
              <p className="muted">
                {t('Cada indicador es un estado, no un dato del recurso.')}
                <strong> {t('«No evaluable» y «sin evaluar» no significan conforme.')}</strong>
              </p>
              <div className="table-wrap"><table aria-label={t('Indicadores del lote')}>
                <thead><tr><th scope="col">{t('Indicador')}</th><th scope="col">{t('Estado')}</th><th scope="col">{t('Qué significa')}</th></tr></thead>
                <tbody>{abierta.datos.indicators.map((i) => (
                  <tr key={i.code}>
                    <td>{st(i.label)}{i.basis?.version && <div className="muted">{st(i.basis.version)}</div>}</td>
                    <td><StatusBadge tone={ESTADO[i.state]?.tono ?? 'neutral'}>{t(ESTADO[i.state]?.texto ?? i.state)}</StatusBadge></td>
                    <td className="muted">{st(i.note)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            </>
          )}

          {abierta.datos.requirements && abierta.datos.requirements.length > 0 && (
            <div className="table-wrap"><table aria-label={t('Requisitos de la instantánea')}>
              <thead><tr><th scope="col">{t('Requisito')}</th><th scope="col">{t('Estado')}</th></tr></thead>
              <tbody>{abierta.datos.requirements.map((r) => (
                <tr key={r.code}><td>{r.code}</td><td>{r.status}</td></tr>
              ))}</tbody>
            </table></div>
          )}
          {abierta.datos.production && (
            <section aria-labelledby="produccion-titulo">
              <h3 id="produccion-titulo">{t('Período y país de producción')}</h3>
              <Alert tone="review" title={t('Lo que la organización declaró, tal como lo fijó la instantánea')}>
                <p>
                  {t('Se distingue lo declarado, lo declarado como desconocido y lo sin declarar. Lo desconocido no se asigna a ningún país ni se cubre con la fecha de entrega. Terra Link no verifica estos datos.')}
                </p>
              </Alert>
              <div className="table-wrap"><table aria-label={t('Período de producción por origen')}>
                <thead><tr><th scope="col">{t('Origen (entrega)')}</th><th scope="col">{t('Estado')}</th><th scope="col">{t('Cosecha')}</th></tr></thead>
                <tbody>{abierta.datos.production.period.by_origin_delivery.map((d, i) => (
                  <tr key={i}><td>{t('Origen n.º')} {i + 1}</td>
                    <td>{d.state === 'DECLARED' ? t('Declarada') : d.state === 'DECLARED_UNKNOWN' ? t('Declarada como desconocida') : t('Sin declarar')}</td>
                    <td>{d.state === 'DECLARED' ? `${d.start}${d.end && d.end !== d.start ? ` ${t('a')} ${d.end}` : ''} (${d.precision === 'MONTH' ? t('mes') : t('día')})${d.corrections > 0 ? ` · ${t('corregida {n} vez/veces', { n: d.corrections })}` : ''}` : '—'}</td></tr>
                ))}</tbody>
              </table></div>
              <p className="field-help">{st(abierta.datos.production.period.note)}</p>
              <p>
                {t('País de producción: {declaradas} de {total} parcela(s) con país declarado', { declaradas: abierta.datos.production.country.parcels.declared, total: abierta.datos.production.country.parcels.total })}
                {abierta.datos.production.country.declared_countries.length > 0 ? ` (${abierta.datos.production.country.declared_countries.map((c) => `${c.country}: ${c.parcels}`).join(', ')})` : ''};
                {' '}{t('{desconocidas} declarada(s) como desconocida(s); {sin} sin declarar.', { desconocidas: abierta.datos.production.country.parcels.declared_unknown, sin: abierta.datos.production.country.parcels.not_declared })}
              </p>
              <p className="field-help">{st(abierta.datos.production.country.note)}</p>
            </section>
          )}
          {docsEnvio && (
            <section aria-labelledby="docs-envio-titulo">
              <h3 id="docs-envio-titulo">{t('Documentos de exportación del embarque')}</h3>
              <Alert tone="review" title={t('Documentos aportados por la organización exportadora')}>
                <p>
                  {t('Se entrega la versión vigente de cada documento; si la organización aporta una nueva, esa reemplaza a la anterior. Los tipos son orientativos: no son un conjunto exigible ni completo. «Pendiente de revisión» significa que una persona de la organización aún no lo revisó; un documento aportado no prueba cumplimiento.')}
                  {' '}{docsEnvio.commercial_included ? t('Esta concesión incluye la factura comercial.') : t('Esta concesión no incluye la factura comercial.')}
                  {docsEnvio.organization_documents_included ? ` ${t('Incluye documentos de la organización exportadora ya aceptados por una persona de ella.')}` : ''}
                </p>
              </Alert>
              {docsEnvio.documents.length === 0 ? <p className="muted">{t('Todavía no hay documentos de exportación compartidos.')}</p> : (
                <div className="table-wrap"><table aria-label={t('Documentos de exportación')}>
                  <thead><tr><th scope="col">{t('Documento')}</th><th scope="col">{t('Versión')}</th><th scope="col">{t('Revisión')}</th><th scope="col">{t('Estado del archivo')}</th><th scope="col">{t('Acción')}</th></tr></thead>
                  <tbody>{docsEnvio.documents.map((d) => (
                    <tr key={d.version_id}>
                      <td>{d.title}{d.owner === 'ORGANIZATION' && <span className="muted"> · {t('de la organización exportadora')}</span>}<div className="muted">{d.type_label} · {d.file_name} · {d.issuer ?? t('emisor no indicado')}{d.expired ? ` · ${t('vencido')}` : ''}</div><code className="hash">{d.sha256}</code></td>
                      <td>v{d.version_number}</td>
                      <td>{d.review === 'ACCEPTED' ? t('Aceptado por una persona de la organización') : t('Pendiente de revisión')}</td>
                      <td><StatusBadge tone={DISPONIBILIDAD[d.availability].tono}>{t(DISPONIBILIDAD[d.availability].texto)}</StatusBadge></td>
                      <td>{d.downloadable ? <button type="button" onClick={() => void descargarDocEnvio(abierta.id, d)}>{t('Descargar')}</button> : <span className="muted">{t('No descargable')}</span>}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
              <ul className="plain">{docsEnvio.limits.map((l) => <li key={l} className="field-help">{st(l)}</li>)}</ul>
            </section>
          )}
          {soportes && (
            <section aria-labelledby="soportes-titulo">
              <h3 id="soportes-titulo">{t('Soportes de la instantánea')}</h3>
              <Alert tone="review" title={t('Vista limitada, no el expediente completo')}>
                <p>
                  {t('Recibes solo los soportes que esta instantánea referencia, en su versión exacta y con su huella; lo que la organización suba después no se añade.')}
                  {' '}<strong>{abierta.datos.geometries?.shared ? t('No incluye documentos con datos personales') : t('No incluye documentos con datos personales ni geometrías')}</strong>
                  {soportes.restricted_count > 0 ? ` (${t('{n} excluido(s); su contenido y sus datos no se muestran', { n: soportes.restricted_count })})` : ''}.
                  {' '}{t('Si te faltan documentos o geometrías para tu debida diligencia, pídelos a la organización por un canal que ella autorice. Terra Link conserva y permite consultar estos archivos; no certifica su autenticidad, y compartirlos no es presentar una DDS.')}
                </p>
              </Alert>
              {soportes.documents.length === 0 ? (
                <EmptyState title={t('Esta instantánea no tiene soportes compartibles.')}><p className="muted">{t('No hay documentos referenciados que esta concesión pueda mostrarte.')}</p></EmptyState>
              ) : (
                <div className="table-wrap"><table aria-label={t('Soportes de la instantánea')}>
                  <thead><tr><th scope="col">{t('Documento')}</th><th scope="col">{t('Versión y archivo')}</th><th scope="col">{t('Huella SHA-256')}</th><th scope="col">{t('Estado')}</th><th scope="col">{t('Acción')}</th></tr></thead>
                  <tbody>{soportes.documents.map((s) => (
                    <tr key={s.version_id}>
                      <td>{s.title}<div className="muted">{s.document_type}{s.expired ? ` · ${t('vencido')}` : ''}</div></td>
                      <td>v{s.version_number} · {s.file_name}<div className="muted">{s.mime_type} · {s.size_bytes} bytes</div></td>
                      <td><code title={s.sha256}>{s.sha256.slice(0, 16)}…</code>{!s.matches_stored_sha256 && <div className="muted">{t('La huella guardada no coincide: no se puede entregar.')}</div>}</td>
                      <td><StatusBadge tone={DISPONIBILIDAD[s.availability].tono}>{t(DISPONIBILIDAD[s.availability].texto)}</StatusBadge></td>
                      <td>{s.downloadable
                        ? <button type="button" onClick={() => void descargarSoporte(abierta.id, s)}>{t('Descargar esta versión')}</button>
                        : <span className="muted">{soportes.can_download ? t('No disponible para descargar') : t('Tu concesión no incluye descargar')}</span>}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
            </section>
          )}
          {geometrias && (
            <section aria-labelledby="geometrias-titulo">
              <h3 id="geometrias-titulo">{t('Polígonos de las parcelas de origen')}</h3>
              <Alert tone="review" title={t('Geometrías fijadas en esta instantánea')}>
                <p>
                  {t('Son las geometrías que la instantánea {snapshot} fijó, cada una con su versión y su huella; una corrección posterior de la parcela no las cambia. No incluyen al productor.', { snapshot: geometrias.snapshot_number })}
                  {' '}{t('Que una geometría sea técnicamente válida no es una conclusión de cumplimiento ni de legalidad, y compartirla no es presentar una DDS.')}
                </p>
              </Alert>
              {geometrias.geojson.features.length === 0 ? (
                <EmptyState title={t('La instantánea no fijó geometrías.')}><p className="muted">{t('Las parcelas de origen no tenían una geometría registrada al capturarla')}{geometrias.without_geometry_count > 0 ? ` (${t('{n} sin geometría', { n: geometrias.without_geometry_count })})` : ''}.</p></EmptyState>
              ) : (
                <>
                  <div className="table-wrap"><table aria-label={t('Polígonos de las parcelas de origen')}>
                    <thead><tr><th scope="col">{t('Parcela')}</th><th scope="col">{t('Versión')}</th><th scope="col">{t('Tipo')}</th><th scope="col">{t('Huella SHA-256')}</th><th scope="col">{t('Validación técnica')}</th><th scope="col">{t('País de producción')}</th></tr></thead>
                    <tbody>{geometrias.geojson.features.map((f) => (
                      <tr key={`${f.properties.plot_code}-${f.properties.version_number}`}>
                        <td>{f.properties.plot_code}</td><td>{f.properties.version_number ?? '—'}</td><td>{f.properties.geometry_type ?? '—'}</td>
                        <td><code title={f.properties.geometry_hash ?? ''}>{(f.properties.geometry_hash ?? '—').slice(0, 16)}…</code></td><td>{f.properties.validation_status ?? '—'}</td>
                        <td>{f.properties.production_country?.state === 'DECLARED' ? `${f.properties.production_country.country} (${t('declarado')})` : f.properties.production_country?.state === 'DECLARED_UNKNOWN' ? t('Declarado como desconocido') : t('Sin declarar')}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                  <button type="button" onClick={() => guardarGeojson(geometrias)}>{t('Guardar como GeoJSON')}</button>
                </>
              )}
            </section>
          )}
          <Alert tone="review" title={t('Límite de esta vista')}>{st(abierta.datos.nota)}</Alert>
        </section>
      )}
    </div></main>
  );
}
