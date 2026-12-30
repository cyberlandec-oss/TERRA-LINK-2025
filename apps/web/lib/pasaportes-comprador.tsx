'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from './api';
import { IDIOMAS_PASAPORTE, SelectorIdioma, TIPOS_PRODUCTO_PASAPORTE, VistaPasaporteCuerpo, tp, type IdiomaPasaporte, type VistaPasaporte } from './pasaporte';
import { Alert, ErrorPanel, StatusBadge } from './ui';

// D-64 — Lado del COMPRADOR (la marca europea) en «Compartido contigo». La exportadora propone; el comprador revisa la vista previa
// EXACTA, añade su marca y producto y decide. Solo con su aprobación se publica. Cualquiera de las dos partes puede retirarlo.
// La API exige que la concesión sobre la instantánea siga vigente para aprobar; para retirar, no.

interface PasaporteComprador {
  id: string; organization: string; passport_code: string; status: 'PENDING_BUYER' | 'PUBLISHED' | 'REJECTED' | 'WITHDRAWN';
  case_number: string; snapshot_number: number; lot_code: string; preview: VistaPasaporte; preview_hash: string; content: VistaPasaporte | null;
  brand_name: string | null; product_name: string | null; proposed_at: string; published_at: string | null; public_url: string | null; views_total: number;
  withdrawn_side: string | null; withdrawn_reason: string | null; buyer_reason: string | null;
}

const ESTADO = { PENDING_BUYER: ['review', 'Pendiente de tu aprobación'], PUBLISHED: ['valid', 'Publicado'], REJECTED: ['blocked', 'Rechazado'], WITHDRAWN: ['neutral', 'Retirado'] } as const;

export function PasaportesComprador() {
  const [rows, setRows] = useState<PasaporteComprador[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try { setRows((await api<{ passports: PasaporteComprador[] }>('/api/v1/buyer-passports')).passports); setError(null); } catch (e) { setError(e as ApiError); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  if (rows && rows.length === 0 && !error) return null; // sin propuestas no se añade ruido a la vista compartida
  const hecho = async (msg: string) => { setAviso(msg); setAbierto(null); await cargar(); };

  return (
    <section className="card" aria-labelledby="pas-comprador" id="pasaportes">
      <h2 id="pas-comprador">Pasaportes de origen para tus empaques (QR)</h2>
      <p className="muted">Una organización exportadora te propone publicar el origen del cacao de tu producto para el consumidor final. Revisa la vista previa exacta, añade tu marca y producto y decide. Nada se publica sin tu aprobación, y puedes retirarlo cuando quieras.</p>
      {aviso && <Alert tone="valid" title={aviso} />}
      {error && <ErrorPanel error={error} onRetry={() => void cargar()} />}
      {rows?.map((p) => {
        const [tono, texto] = ESTADO[p.status];
        return (
          <article key={p.id} className="subcard">
            <div className="actions">
              <strong>{p.passport_code}</strong>
              <StatusBadge tone={tono}>{texto}</StatusBadge>
              <span className="muted">{p.organization} · {p.case_number} · instantánea {p.snapshot_number} · {p.lot_code}</span>
            </div>
            {p.product_name && <p>{p.product_name} — {p.brand_name}</p>}
            {p.status === 'PUBLISHED' && <p className="muted">Lecturas del consumidor: {p.views_total}</p>}
            {p.status === 'WITHDRAWN' && <p className="muted">{p.withdrawn_side === 'BUYER' ? 'Lo retiraste' : 'Lo retiró la exportadora'}: {p.withdrawn_reason}</p>}
            {p.status === 'REJECTED' && p.buyer_reason && <p className="muted">Motivo: {p.buyer_reason}</p>}
            <div className="actions">
              <button type="button" onClick={() => setAbierto(abierto === p.id ? null : p.id)}>{abierto === p.id ? 'Cerrar' : p.status === 'PENDING_BUYER' ? 'Revisar y decidir' : 'Ver detalle'}</button>
              {p.status === 'PUBLISHED' && p.public_url && <a href={p.public_url} target="_blank" rel="noreferrer">Ver página pública</a>}
              {p.status === 'PUBLISHED' && <Link href={`/etiqueta/pasaporte/${p.id}`}>QR y etiqueta del empaque</Link>}
            </div>
            {abierto === p.id && <Detalle p={p} onHecho={hecho} onError={setError} />}
          </article>
        );
      })}
    </section>
  );
}

function Detalle({ p, onHecho, onError }: { p: PasaporteComprador; onHecho: (m: string) => Promise<void>; onError: (e: ApiError) => void }) {
  const [idioma, setIdioma] = useState<IdiomaPasaporte>('en');
  const [marca, setMarca] = useState('');
  const [producto, setProducto] = useState('');
  const [tipo, setTipo] = useState<string>('CHOCOLATE');
  const [motivo, setMotivo] = useState('');
  const [modo, setModo] = useState<'aprobar' | 'rechazar' | 'retirar' | null>(p.status === 'PENDING_BUYER' ? 'aprobar' : null);
  const base = `/api/v1/buyer-passports/${p.id}`;
  // Lo que se verá publicado: la vista previa más la marca escrita (el servidor compone exactamente esto al aprobar).
  const vista: VistaPasaporte = p.content ?? { ...p.preview, ...(marca && producto ? { brand: { brand_name: marca, product_name: producto, product_kind: tipo } } : {}) };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (modo === 'aprobar') {
        await api(`${base}/approve`, { method: 'POST', body: { expected_preview_hash: p.preview_hash, brand_name: marca, product_name: producto, product_kind: tipo } });
        await onHecho('Pasaporte publicado. Ya puedes descargar el QR para tu empaque.');
      } else if (modo === 'rechazar') {
        await api(`${base}/reject`, { method: 'POST', body: { reason: motivo } }); await onHecho('Propuesta rechazada. La exportadora verá tu motivo.');
      } else if (modo === 'retirar') {
        await api(`${base}/withdraw`, { method: 'POST', body: { reason: motivo } }); await onHecho('Pasaporte retirado. La página pública ya no muestra su contenido.');
      }
    } catch (err) { onError(err as ApiError); }
  };

  return (
    <div className="pas-previa">
      <div className="actions"><strong>{p.content ? 'Contenido publicado (congelado)' : 'Vista previa de lo que verá el consumidor'}</strong><SelectorIdioma idioma={idioma} onChange={setIdioma} /></div>
      <VistaPasaporteCuerpo v={vista} idioma={idioma} />
      {(p.status === 'PENDING_BUYER' || p.status === 'PUBLISHED') && (
        <form className="form" onSubmit={(e) => void enviar(e)}>
          <div className="actions" role="group" aria-label="Decisión">
            {p.status === 'PENDING_BUYER' && <button type="button" aria-pressed={modo === 'aprobar'} onClick={() => setModo('aprobar')}>Aprobar y publicar</button>}
            {p.status === 'PENDING_BUYER' && <button type="button" aria-pressed={modo === 'rechazar'} onClick={() => setModo('rechazar')}>Rechazar</button>}
            {p.status === 'PUBLISHED' && <button type="button" aria-pressed={modo === 'retirar'} onClick={() => setModo('retirar')}>Retirar</button>}
          </div>
          {modo === 'aprobar' && (
            <>
              <label htmlFor={`marca-${p.id}`}>Tu marca</label>
              <input id={`marca-${p.id}`} required minLength={2} maxLength={120} value={marca} onChange={(e) => setMarca(e.target.value)} />
              <label htmlFor={`prod-${p.id}`}>Nombre del producto en el empaque</label>
              <input id={`prod-${p.id}`} required minLength={2} maxLength={160} value={producto} onChange={(e) => setProducto(e.target.value)} />
              <label htmlFor={`tipo-${p.id}`}>Tipo de producto</label>
              <select id={`tipo-${p.id}`} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {TIPOS_PRODUCTO_PASAPORTE.map((k) => <option key={k} value={k}>{tp('es', k)} / {tp('en', k)}</option>)}
              </select>
              <p className="field-help">Al aprobar, el contenido queda congelado con su huella SHA-256: ni la exportadora ni Terra Link pueden cambiarlo. Idiomas de la página: {IDIOMAS_PASAPORTE.map((x) => x.label).join(', ')}.</p>
              <button type="submit">Aprobar y publicar</button>
            </>
          )}
          {(modo === 'rechazar' || modo === 'retirar') && (
            <>
              <label htmlFor={`motivo-${p.id}`}>Motivo</label>
              <input id={`motivo-${p.id}`} required minLength={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              <button type="submit">{modo === 'rechazar' ? 'Confirmar rechazo' : 'Confirmar retiro'}</button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
