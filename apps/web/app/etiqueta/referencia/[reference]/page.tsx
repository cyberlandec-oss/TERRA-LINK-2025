'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, api, apiSvg, session } from '../../../../lib/api';
import { Alert, ErrorPanel, Loading } from '../../../../lib/ui';

// Q4 — Etiqueta IMPRIMIBLE del QR interno de un recurso (lote, entrega, parcela, embarque…): sacos, carpetas y bodega.
// Usa las mismas rutas autorizadas que la pantalla del recurso: quien no puede leerlo recibe la respuesta opaca, no una etiqueta.
// Lleva el código operativo y la referencia opaca; escanearla pide sesión y permiso. No es el pasaporte del consumidor (D-64).

const TIPO: Record<string, string> = { PRODUCER: 'Productor', PLOT: 'Parcela', DELIVERY: 'Entrega', LOT: 'Lote', SHIPMENT: 'Embarque', DD_SNAPSHOT: 'Instantánea DD' };

export default function EtiquetaReferenciaPage() {
  const reference = String(useParams<{ reference: string }>()?.reference ?? '');
  const [enlace, setEnlace] = useState<{ reference: string; entity_type: string; code: string } | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [copias, setCopias] = useState(4);

  useEffect(() => {
    if (!reference || !session.get()) return;
    (async () => {
      try {
        setEnlace(await api(`/api/v1/public-references/${encodeURIComponent(reference)}/link`));
        setSvg(await apiSvg(`/api/v1/public-references/${encodeURIComponent(reference)}/qr.svg`));
      } catch (e) { setError(e as ApiError); }
    })();
  }, [reference]);

  if (!session.get()) return <main className="tl-portal"><div className="tl-portal-card"><Alert tone="info" title="Inicia sesión"><p><Link href="/">Inicia sesión</Link> para imprimir la etiqueta.</p></Alert></div></main>;
  return (
    <main>
      <div className="tl-portal no-imprimir"><div className="tl-portal-card">
        <h1>Etiqueta interna con QR</h1>
        {error && <ErrorPanel error={error} />}
        {!enlace && !error && <Loading label="Cargando…" />}
        {enlace && (
          <>
            <p>{TIPO[enlace.entity_type] ?? enlace.entity_type} <strong>{enlace.code}</strong></p>
            <p className="muted">Uso interno: al escanearla se pide sesión y permiso sobre el recurso. No es el pasaporte de origen para el consumidor ni sustituye un DDS.</p>
            <div className="actions">
              <label htmlFor="et-copias">Copias</label>
              <input id="et-copias" type="number" min={1} max={24} value={copias} onChange={(e) => setCopias(Math.min(24, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 80 }} />
              <button type="button" onClick={() => window.print()} disabled={!svg}>Imprimir</button>
            </div>
          </>
        )}
      </div></div>
      {enlace && svg && (
        <div className="pas-etiqueta-hoja">
          {Array.from({ length: copias }, (_, i) => (
            <div key={i} className="pas-etiqueta">
              <p className="pas-etiqueta-titulo">{TIPO[enlace.entity_type] ?? enlace.entity_type} {enlace.code}</p>
              <div dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="pas-etiqueta-texto">{enlace.reference}</p>
              <p className="pas-etiqueta-pie">Terra Link · uso interno</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
