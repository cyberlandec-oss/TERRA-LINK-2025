'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ApiError, api, apiSvg, session } from '../../../../lib/api';
import { IDIOMAS_PASAPORTE, tp, type IdiomaPasaporte } from '../../../../lib/pasaporte';
import { Alert, ErrorPanel, Loading } from '../../../../lib/ui';

// D-64 — QR y ETIQUETA IMPRIMIBLE del pasaporte de origen para el empaque. La abren la exportadora (`?org=`) o el comprador.
// El QR solo existe si el pasaporte está PUBLICADO (la API responde 409 si no). Descarga del SVG vectorial para la imprenta,
// y una hoja de etiquetas de 62 mm para pruebas de impresión. El texto de la etiqueta no afirma certificación alguna.

interface Pas { passport_code: string; status: string; public_url: string | null; product_name: string | null; brand_name: string | null }

function Etiqueta() {
  const id = String(useParams<{ id: string }>()?.id ?? '');
  const org = useSearchParams()?.get('org');
  const base = org ? `/api/v1/organizations/${org}/passports/${id}` : `/api/v1/buyer-passports/${id}`;
  const [p, setP] = useState<Pas | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [idioma, setIdioma] = useState<IdiomaPasaporte>('en');
  const [copias, setCopias] = useState(6);

  useEffect(() => {
    if (!id || !session.get()) return;
    (async () => {
      try {
        setP((await api<{ passport: Pas }>(base)).passport);
        setSvg(await apiSvg(`${base}/qr.svg`));
      } catch (e) { setError(e as ApiError); }
    })();
  }, [base, id]);

  const descargar = () => {
    if (!svg || !p) return;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const a = document.createElement('a'); a.href = url; a.download = `${p.passport_code}-qr.svg`; a.click(); URL.revokeObjectURL(url);
  };

  if (!session.get()) return <main className="tl-portal"><div className="tl-portal-card"><Alert tone="info" title="Inicia sesión"><p><Link href="/">Inicia sesión</Link> para obtener el QR.</p></Alert></div></main>;
  return (
    <main>
      <div className="tl-portal no-imprimir"><div className="tl-portal-card">
        <h1>QR y etiqueta del empaque</h1>
        {error && <ErrorPanel error={error} />}
        {!p && !error && <Loading label="Cargando…" />}
        {p && (
          <>
            <p><strong>{p.passport_code}</strong> · {p.product_name} — {p.brand_name}</p>
            <p>Destino del QR: <a href={p.public_url ?? '#'} target="_blank" rel="noreferrer">{p.public_url}</a></p>
            <Alert tone="info" title="Para la imprenta">
              <p>Usa el SVG (vectorial) con un tamaño mínimo de 2 × 2 cm y un margen blanco alrededor. Prueba la lectura con varios teléfonos antes de imprimir el lote de empaques.</p>
              <p>Si el pasaporte se retira, el QR seguirá abriendo la página, que mostrará «retirado» sin contenido.</p>
            </Alert>
            <div className="actions">
              <button type="button" onClick={descargar} disabled={!svg}>Descargar QR (SVG)</button>
              <label htmlFor="et-idioma">Idioma de la etiqueta</label>
              <select id="et-idioma" value={idioma} onChange={(e) => setIdioma(e.target.value as IdiomaPasaporte)}>{IDIOMAS_PASAPORTE.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}</select>
              <label htmlFor="et-copias">Copias</label>
              <input id="et-copias" type="number" min={1} max={24} value={copias} onChange={(e) => setCopias(Math.min(24, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 80 }} />
              <button type="button" onClick={() => window.print()} disabled={!svg}>Imprimir hoja de etiquetas</button>
            </div>
          </>
        )}
      </div></div>
      {p && svg && (
        <div className="pas-etiqueta-hoja">
          {Array.from({ length: copias }, (_, i) => (
            <div key={i} className="pas-etiqueta">
              <p className="pas-etiqueta-titulo">{tp(idioma, 'conoce')}</p>
              <div dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="pas-etiqueta-texto">{tp(idioma, 'titulo')} · {p.passport_code}</p>
              <p className="pas-etiqueta-pie">{tp(idioma, 'tecnologia')}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default function EtiquetaPasaportePage() {
  return <Suspense fallback={<Loading label="Cargando…" />}><Etiqueta /></Suspense>;
}
