'use client';

import type { ReactNode } from 'react';

// D-64 — Vista del PASAPORTE DE ORIGEN. Un solo componente para las tres audiencias:
//   · el consumidor en la página pública (/p/<token>);
//   · la exportadora en la vista previa, antes de proponerlo;
//   · el comprador (la marca) antes de aprobarlo.
// Así lo que se aprueba es exactamente lo que se publica. Muestra SOLO lo que trae el contenido (lista blanca del servidor);
// no añade datos ni afirma nada que el contenido no diga. Textos fijos en español, inglés y alemán; lo que escribieron las partes, tal cual.

export interface VistaPasaporte {
  schema: string;
  product: { name: string };
  origin: { countries: string[]; regions?: Array<{ province: string | null; canton?: string | null }>; producers?: number; plots?: number; area_ha?: string };
  harvest?: { start: string | null; end: string | null; precision: string; declared_deliveries: number; total_deliveries: number };
  satellite?: { provider: string; analysed_plots: number; total_plots: number; last_analysis_date: string | null };
  risk?: { conclusion: 'NEGLIGIBLE' };
  process?: Array<{ step: 'FERMENTATION' | 'DRYING'; started: string | null; finished: string | null; final_moisture?: string | null }>;
  shipment?: { dispatch_month: string | null; destination_country: string };
  exporter?: { name: string };
  origin_message?: string;
  due_diligence: { approved_on: string; requirements_met: number; requirements_total: number };
  brand?: { brand_name: string; product_name: string; product_kind: string };
}

export type IdiomaPasaporte = 'es' | 'en' | 'de';
export const IDIOMAS_PASAPORTE: Array<{ code: IdiomaPasaporte; label: string }> = [
  { code: 'es', label: 'Español' }, { code: 'en', label: 'English' }, { code: 'de', label: 'Deutsch' },
];
const REGION: Record<IdiomaPasaporte, string> = { es: 'es-EC', en: 'en-GB', de: 'de-DE' };

/** Textos fijos de la página pública. Ninguno dice «certificado», «libre de deforestación certificado» ni «conforme a la EUDR» (D-64 §3.7). */
export const TXT: Record<string, Record<IdiomaPasaporte, string>> = {
  titulo: { es: 'Pasaporte de origen', en: 'Origin passport', de: 'Herkunftspass' },
  conoce: { es: 'Conoce el origen de este cacao', en: 'Discover where this cocoa comes from', de: 'Erfahren Sie, woher dieser Kakao stammt' },
  cacaoDe: { es: 'Cacao de', en: 'Cocoa from', de: 'Kakao aus' },
  origen: { es: 'Origen', en: 'Origin', de: 'Herkunft' },
  pais: { es: 'País', en: 'Country', de: 'Land' },
  region: { es: 'Región', en: 'Region', de: 'Region' },
  productores: { es: 'Familias productoras', en: 'Farming families', de: 'Erzeugerfamilien' },
  parcelas: { es: 'Parcelas de origen', en: 'Farm plots of origin', de: 'Herkunftsparzellen' },
  superficie: { es: 'Superficie total', en: 'Total area', de: 'Gesamtfläche' },
  cosecha: { es: 'Cosecha', en: 'Harvest', de: 'Ernte' },
  recorrido: { es: 'Del campo a tu producto', en: 'From farm to your product', de: 'Vom Feld zu Ihrem Produkt' },
  pasoCosecha: { es: 'Cosecha en las fincas', en: 'Harvest on the farms', de: 'Ernte auf den Höfen' },
  FERMENTATION: { es: 'Fermentación', en: 'Fermentation', de: 'Fermentation' },
  DRYING: { es: 'Secado', en: 'Drying', de: 'Trocknung' },
  humedadFinal: { es: 'Humedad final', en: 'Final moisture', de: 'Endfeuchte' },
  exportacion: { es: 'Exportación', en: 'Export', de: 'Export' },
  destino: { es: 'Destino', en: 'Destination', de: 'Ziel' },
  bosques: { es: 'Bosques y legalidad', en: 'Forests and legality', de: 'Wälder und Legalität' },
  satelite: { es: 'Análisis satelital', en: 'Satellite analysis', de: 'Satellitenanalyse' },
  sateliteTexto: {
    es: '{n} de {t} parcelas de origen cuentan con análisis satelital de {p}, revisado por una persona de la organización exportadora. Último análisis: {f}.',
    en: '{n} of {t} plots of origin have a satellite analysis by {p}, reviewed by a person at the exporting organisation. Latest analysis: {f}.',
    de: '{n} von {t} Herkunftsparzellen verfügen über eine Satellitenanalyse von {p}, die von einer Person der exportierenden Organisation geprüft wurde. Letzte Analyse: {f}.',
  },
  datoProveedor: { es: 'Dato del proveedor satelital.', en: 'Data from the satellite provider.', de: 'Daten des Satellitenanbieters.' },
  riesgo: { es: 'Evaluación de riesgo', en: 'Risk assessment', de: 'Risikobewertung' },
  riesgoTexto: {
    es: 'La organización exportadora evaluó el riesgo de deforestación y de ilegalidad de este cacao y lo concluyó como despreciable, con revisión humana.',
    en: 'The exporting organisation assessed the risk of deforestation and illegality for this cocoa and concluded it was negligible, with human review.',
    de: 'Die exportierende Organisation hat das Risiko von Entwaldung und Illegalität für diesen Kakao bewertet und es nach menschlicher Prüfung als vernachlässigbar eingestuft.',
  },
  diligencia: { es: 'Debida diligencia', en: 'Due diligence', de: 'Sorgfaltspflicht' },
  diligenciaTexto: {
    es: 'Expediente preparado y aprobado internamente por la organización exportadora el {f} ({m} de {t} requisitos cumplidos).',
    en: 'File prepared and internally approved by the exporting organisation on {f} ({m} of {t} requirements met).',
    de: 'Dossier von der exportierenden Organisation am {f} erstellt und intern genehmigt ({m} von {t} Anforderungen erfüllt).',
  },
  mensaje: { es: 'Desde el origen', en: 'From the origin', de: 'Vom Ursprung' },
  exportadora: { es: 'Organización exportadora', en: 'Exporting organisation', de: 'Exportierende Organisation' },
  aviso: {
    es: 'Información aportada por la organización exportadora y autorizada por la marca. Terra Link la conserva sin cambios desde su publicación. No es una certificación ni la declaración de diligencia debida (DDS) que el operador presenta ante la Unión Europea.',
    en: 'Information provided by the exporting organisation and authorised by the brand. Terra Link keeps it unchanged since publication. It is not a certification nor the due diligence statement (DDS) that the operator submits to the European Union.',
    de: 'Von der exportierenden Organisation bereitgestellte und von der Marke freigegebene Informationen. Terra Link bewahrt sie seit der Veröffentlichung unverändert auf. Es handelt sich weder um eine Zertifizierung noch um die Sorgfaltserklärung (DDS), die der Marktteilnehmer bei der Europäischen Union einreicht.',
  },
  publicado: { es: 'Publicado el', en: 'Published on', de: 'Veröffentlicht am' },
  huella: { es: 'Huella de integridad', en: 'Integrity fingerprint', de: 'Integritäts-Fingerabdruck' },
  tecnologia: { es: 'Trazabilidad con tecnología Terra Link · AGRODEVEC', en: 'Traceability powered by Terra Link · AGRODEVEC', de: 'Rückverfolgbarkeit mit Terra Link · AGRODEVEC' },
  retirado: { es: 'Este pasaporte fue retirado', en: 'This passport has been withdrawn', de: 'Dieser Pass wurde zurückgezogen' },
  retiradoTexto: {
    es: 'Una de las partes que lo autorizaron lo retiró. Su contenido ya no se muestra.',
    en: 'One of the parties that authorised it has withdrawn it. Its content is no longer shown.',
    de: 'Eine der Parteien, die ihn freigegeben haben, hat ihn zurückgezogen. Sein Inhalt wird nicht mehr angezeigt.',
  },
  noExiste: { es: 'No encontramos este pasaporte', en: 'We could not find this passport', de: 'Dieser Pass wurde nicht gefunden' },
  noExisteTexto: {
    es: 'Revisa que el código QR esté completo. Si lo escaneaste de un empaque, consulta a la marca.',
    en: 'Check that the QR code is complete. If you scanned it from a package, please contact the brand.',
    de: 'Prüfen Sie, ob der QR-Code vollständig ist. Wenn Sie ihn von einer Verpackung gescannt haben, wenden Sie sich bitte an die Marke.',
  },
  cargando: { es: 'Cargando…', en: 'Loading…', de: 'Wird geladen…' },
  idioma: { es: 'Idioma', en: 'Language', de: 'Sprache' },
  sinDeclarar: { es: 'no declarado', en: 'not declared', de: 'nicht angegeben' },
  CHOCOLATE: { es: 'Chocolate', en: 'Chocolate', de: 'Schokolade' },
  COCOA_BUTTER: { es: 'Manteca de cacao', en: 'Cocoa butter', de: 'Kakaobutter' },
  COCOA_POWDER: { es: 'Cacao en polvo', en: 'Cocoa powder', de: 'Kakaopulver' },
  COCOA_LIQUOR: { es: 'Licor / pasta de cacao', en: 'Cocoa liquor / mass', de: 'Kakaomasse' },
  COCOA_NIBS: { es: 'Nibs de cacao', en: 'Cocoa nibs', de: 'Kakaonibs' },
  COCOA_BEANS: { es: 'Cacao en grano', en: 'Cocoa beans', de: 'Kakaobohnen' },
  OTHER: { es: 'Producto con cacao', en: 'Cocoa product', de: 'Kakaoprodukt' },
};

export const tp = (l: IdiomaPasaporte, k: keyof typeof TXT | string, vars?: Record<string, string | number>) => {
  const base = TXT[k]?.[l] ?? TXT[k]?.es ?? k;
  return vars ? base.replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m)) : base;
};

/** Idioma inicial según el navegador del consumidor (alemán, inglés o español; inglés si no es ninguno de los tres). */
export function idiomaDelNavegador(): IdiomaPasaporte {
  if (typeof navigator === 'undefined') return 'es';
  for (const l of navigator.languages ?? [navigator.language]) {
    const c = l.slice(0, 2).toLowerCase();
    if (c === 'es' || c === 'en' || c === 'de') return c;
  }
  return 'en';
}

export const nombrePais = (l: IdiomaPasaporte, iso: string) => {
  try { return new Intl.DisplayNames([REGION[l]], { type: 'region' }).of(iso) ?? iso; } catch { return iso; }
};
const fecha = (l: IdiomaPasaporte, v: string | null | undefined) => (v ? new Date(`${v.slice(0, 10)}T12:00:00Z`).toLocaleDateString(REGION[l], { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const mes = (l: IdiomaPasaporte, v: string | null | undefined) => (v ? new Date(`${v.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString(REGION[l], { month: 'long', year: 'numeric' }) : '—');

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return <div className="pas-dato"><dt>{etiqueta}</dt><dd>{children}</dd></div>;
}

export function VistaPasaporteCuerpo({ v, idioma: l, pie }: { v: VistaPasaporte; idioma: IdiomaPasaporte; pie?: ReactNode }) {
  const paises = v.origin.countries.map((c) => nombrePais(l, c)).join(', ');
  const provincias = [...new Set((v.origin.regions ?? []).map((r) => r.province).filter(Boolean))].join(', ');
  const regiones = (v.origin.regions ?? []).map((r) => [r.canton, r.province].filter(Boolean).join(', ')).join(' · ');
  const cosecha = v.harvest ? (v.harvest.precision === 'DAY' ? `${fecha(l, v.harvest.start)} – ${fecha(l, v.harvest.end)}` : `${mes(l, v.harvest.start)} – ${mes(l, v.harvest.end)}`) : null;
  return (
    <article className="pas" lang={l}>
      <header className="pas-hero">
        <p className="pas-kicker">{tp(l, 'titulo')}</p>
        <h1>{v.brand?.product_name ?? v.product.name}</h1>
        {v.brand && <p className="pas-marca">{v.brand.brand_name} · {tp(l, v.brand.product_kind)}</p>}
        <p className="pas-origen-linea">{tp(l, 'cacaoDe')} {provincias ? `${provincias}, ` : ''}{paises}</p>
      </header>

      <section className="pas-card" aria-labelledby="pas-origen">
        <h2 id="pas-origen">{tp(l, 'origen')}</h2>
        <dl className="pas-datos">
          <Dato etiqueta={tp(l, 'pais')}>{paises}</Dato>
          {regiones && <Dato etiqueta={tp(l, 'region')}>{regiones}</Dato>}
          {v.origin.producers !== undefined && <Dato etiqueta={tp(l, 'productores')}>{v.origin.producers}</Dato>}
          {v.origin.plots !== undefined && <Dato etiqueta={tp(l, 'parcelas')}>{v.origin.plots}</Dato>}
          {v.origin.area_ha && <Dato etiqueta={tp(l, 'superficie')}>{Number(v.origin.area_ha).toLocaleString(REGION[l], { maximumFractionDigits: 1 })} ha</Dato>}
          {cosecha && <Dato etiqueta={tp(l, 'cosecha')}>{cosecha}</Dato>}
        </dl>
      </section>

      {(v.harvest || v.process?.length || v.shipment) && (
        <section className="pas-card" aria-labelledby="pas-recorrido">
          <h2 id="pas-recorrido">{tp(l, 'recorrido')}</h2>
          <ol className="pas-linea">
            {v.harvest && <li><strong>{tp(l, 'pasoCosecha')}</strong><span>{cosecha}</span></li>}
            {(v.process ?? []).map((p, i) => (
              <li key={i}><strong>{tp(l, p.step)}</strong>
                <span>{fecha(l, p.started)}{p.finished && p.finished !== p.started ? ` – ${fecha(l, p.finished)}` : ''}</span>
                {p.final_moisture && <span>{tp(l, 'humedadFinal')}: {p.final_moisture.replace('%BH', '%')}</span>}
              </li>
            ))}
            {v.shipment && <li><strong>{tp(l, 'exportacion')}</strong><span>{v.shipment.dispatch_month ? `${mes(l, v.shipment.dispatch_month)} · ` : ''}{tp(l, 'destino')}: {nombrePais(l, v.shipment.destination_country)}</span></li>}
          </ol>
        </section>
      )}

      {(v.satellite || v.risk) && (
        <section className="pas-card" aria-labelledby="pas-bosques">
          <h2 id="pas-bosques">{tp(l, 'bosques')}</h2>
          {v.satellite && (
            <div className="pas-bloque">
              <h3>{tp(l, 'satelite')}</h3>
              <p>{tp(l, 'sateliteTexto', { n: v.satellite.analysed_plots, t: v.satellite.total_plots, p: v.satellite.provider, f: fecha(l, v.satellite.last_analysis_date) })}</p>
              <p className="pas-nota">{tp(l, 'datoProveedor')}</p>
            </div>
          )}
          {v.risk && (
            <div className="pas-bloque">
              <h3>{tp(l, 'riesgo')}</h3>
              <p>{tp(l, 'riesgoTexto')}</p>
            </div>
          )}
        </section>
      )}

      <section className="pas-card" aria-labelledby="pas-dd">
        <h2 id="pas-dd">{tp(l, 'diligencia')}</h2>
        <p>{tp(l, 'diligenciaTexto', { f: fecha(l, v.due_diligence.approved_on), m: v.due_diligence.requirements_met, t: v.due_diligence.requirements_total })}</p>
      </section>

      {v.origin_message && (
        <section className="pas-card pas-mensaje" aria-labelledby="pas-msg">
          <h2 id="pas-msg">{tp(l, 'mensaje')}</h2>
          <blockquote>{v.origin_message}</blockquote>
          {v.exporter && <p className="pas-nota">— {v.exporter.name}</p>}
        </section>
      )}
      {v.exporter && !v.origin_message && (
        <section className="pas-card"><dl className="pas-datos"><Dato etiqueta={tp(l, 'exportadora')}>{v.exporter.name}</Dato></dl></section>
      )}

      <footer className="pas-pie">
        <p>{tp(l, 'aviso')}</p>
        {pie}
        <p className="pas-marca-tl">{tp(l, 'tecnologia')}</p>
      </footer>
    </article>
  );
}

export function SelectorIdioma({ idioma, onChange }: { idioma: IdiomaPasaporte; onChange: (l: IdiomaPasaporte) => void }) {
  return (
    <div className="pas-idiomas" role="group" aria-label={tp(idioma, 'idioma')}>
      {IDIOMAS_PASAPORTE.map((x) => (
        <button key={x.code} type="button" aria-pressed={idioma === x.code} onClick={() => onChange(x.code)}>{x.label}</button>
      ))}
    </div>
  );
}

/** Bloques que la exportadora puede elegir, con su explicación (la pantalla interna está en español; se traduce con t()). */
export const BLOQUES_PASAPORTE: Array<{ code: string; label: string; help: string }> = [
  { code: 'REGION', label: 'Provincia de origen', help: 'Solo la provincia; nunca coordenadas ni nombres de fincas.' },
  { code: 'REGION_CANTON', label: 'Provincia y cantón', help: 'Más preciso que la provincia; sigue sin coordenadas.' },
  { code: 'PRODUCERS', label: 'Número de familias productoras', help: 'Solo la cifra; nunca nombres.' },
  { code: 'PLOTS_AREA', label: 'Parcelas y superficie total', help: 'Número de parcelas y hectáreas redondeadas.' },
  { code: 'HARVEST', label: 'Período de cosecha', help: 'Lo declarado en las entregas.' },
  { code: 'PROCESS', label: 'Fermentación y secado', help: 'Fechas y humedad final del beneficio.' },
  { code: 'SATELLITE', label: 'Análisis satelital', help: 'Proveedor, fecha y parcelas con análisis valorado como suficiente.' },
  { code: 'RISK', label: 'Evaluación de riesgo', help: 'Solo si se concluyó despreciable con revisión humana.' },
  { code: 'SHIPMENT', label: 'Exportación', help: 'Mes de despacho y país de destino.' },
  { code: 'EXPORTER', label: 'Nombre de la exportadora', help: 'El nombre de tu organización.' },
];

export const TIPOS_PRODUCTO_PASAPORTE = ['CHOCOLATE', 'COCOA_BUTTER', 'COCOA_POWDER', 'COCOA_LIQUOR', 'COCOA_NIBS', 'COCOA_BEANS', 'OTHER'] as const;
