'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { API_URL } from '../../../lib/api';
import { SelectorIdioma, VistaPasaporteCuerpo, idiomaDelNavegador, tp, type IdiomaPasaporte, type VistaPasaporte } from '../../../lib/pasaporte';

// D-64 — Página PÚBLICA del pasaporte de origen: destino del QR impreso en el empaque.
// Sin sesión, sin cookies propias y sin seguimiento: pide a la API el contenido congelado por su token y lo muestra.
// Vive fuera del espacio de trabajo (como /r) y no usa la sesión de la plataforma. Estados separados: cargando, publicado,
// retirado y no encontrado (borrador, rechazado o inexistente responden igual).

type Respuesta =
  | { status: 'PUBLISHED'; passport_code: string; published_at: string; content: VistaPasaporte; content_hash: string }
  | { status: 'WITHDRAWN'; passport_code: string; withdrawn_at: string };

export default function PasaportePublicoPage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token ?? '');
  const [idioma, setIdioma] = useState<IdiomaPasaporte>('es');
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'no-existe' | 'error'>('cargando');

  useEffect(() => { setIdioma(idiomaDelNavegador()); }, []);
  useEffect(() => { document.documentElement.lang = idioma; }, [idioma]);
  useEffect(() => {
    if (!token) return;
    let vivo = true;
    fetch(`${API_URL}/api/v1/public/passports/${encodeURIComponent(token)}`, { credentials: 'omit', cache: 'no-store' })
      .then(async (r) => {
        if (!vivo) return;
        if (r.status === 404) { setEstado('no-existe'); return; }
        if (!r.ok) { setEstado('error'); return; }
        setDatos(await r.json()); setEstado('listo');
      })
      .catch(() => vivo && setEstado('error'));
    return () => { vivo = false; };
  }, [token]);

  const titulo = datos?.status === 'PUBLISHED' ? (datos.content.brand?.product_name ?? datos.content.product.name) : tp(idioma, 'titulo');
  useEffect(() => { document.title = `${titulo} · ${tp(idioma, 'titulo')}`; }, [titulo, idioma]);

  return (
    <div className="pas-pagina">
      <div className="pas-barra">
        <span className="pas-barra-marca">Terra Link · {tp(idioma, 'titulo')}</span>
        <SelectorIdioma idioma={idioma} onChange={setIdioma} />
      </div>
      <main className="pas-contenido">
        {estado === 'cargando' && <p className="pas-estado" role="status">{tp(idioma, 'cargando')}</p>}
        {(estado === 'no-existe' || estado === 'error') && (
          <section className="pas-card pas-estado">
            <h1>{tp(idioma, 'noExiste')}</h1>
            <p>{tp(idioma, 'noExisteTexto')}</p>
          </section>
        )}
        {estado === 'listo' && datos?.status === 'WITHDRAWN' && (
          <section className="pas-card pas-estado">
            <h1>{tp(idioma, 'retirado')}</h1>
            <p>{tp(idioma, 'retiradoTexto')}</p>
            <p className="pas-nota">{datos.passport_code}</p>
          </section>
        )}
        {estado === 'listo' && datos?.status === 'PUBLISHED' && (
          <VistaPasaporteCuerpo v={datos.content} idioma={idioma} pie={(
            <>
              <p>{tp(idioma, 'publicado')} {new Date(datos.published_at).toLocaleDateString(idioma === 'de' ? 'de-DE' : idioma === 'en' ? 'en-GB' : 'es-EC')} · {datos.passport_code}</p>
              <p>{tp(idioma, 'huella')}: <code className="hash">{datos.content_hash}</code></p>
            </>
          )} />
        )}
      </main>
    </div>
  );
}
