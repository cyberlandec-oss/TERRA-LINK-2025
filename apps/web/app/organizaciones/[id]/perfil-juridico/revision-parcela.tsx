'use client';

import { useEffect, useState } from 'react';
import { ApiError, api } from '../../../../lib/api';
import { ErrorPanel } from '../../../../lib/ui';

// Hallazgo 2026-12-30: la revisión legal se podía preparar solo escribiendo el UUID de la parcela, y cada «Preparar»
// creaba una evaluación vacía nueva. Ahora se elige la parcela por su código, se ve la evaluación que cuenta y
// «Preparar» la reutiliza (la API lo garantiza). El registro de evidencia y resultado se hace aquí mismo, por requisito.

export interface PlotOpt { id: string; plot_code: string; producer_id: string; producer_code: string; first_name: string | null; last_name: string | null; legal_name: string | null }
interface EvalResumen { id: string; version: string; status: string; created_at: string; items: number; resolved: number; current: boolean }

const nombre = (p: PlotOpt) => p.legal_name || [p.first_name, p.last_name].filter(Boolean).join(' ') || p.producer_code;

/** Elegir parcela (sin escribir identificadores), ver sus evaluaciones y preparar o abrir la vigente. */
export function ElegirParcela({ orgId, inicial, ocupado, puedePreparar, onPreparar, onAbrir }: {
  orgId: string; inicial?: string; ocupado: boolean; puedePreparar: boolean;
  onPreparar: (plot: PlotOpt) => void; onAbrir: (evaluacionId: string, plot: PlotOpt) => void;
}) {
  const [q, setQ] = useState('');
  const [plots, setPlots] = useState<PlotOpt[]>([]);
  const [sel, setSel] = useState(inicial ?? '');
  const [evals, setEvals] = useState<EvalResumen[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(() => {
      // La lista de parcelas trae el productor ANIDADO (producer: { id, producer_code, display_name }).
      api<{ items: Array<{ id: string; plot_code: string; producer: { id: string; producer_code: string; display_name: string } }> }>(`/api/v1/organizations/${orgId}/plots?limit=50${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`)
        .then((r) => { if (vivo) { setPlots(r.items.map((x) => ({ id: x.id, plot_code: x.plot_code, producer_id: x.producer.id, producer_code: x.producer.producer_code, first_name: null, last_name: null, legal_name: x.producer.display_name || null }))); setError(null); } })
        .catch((e) => { if (vivo) setError(e as ApiError); });
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [orgId, q]);

  useEffect(() => {
    if (!sel) { setEvals(null); return; }
    let vivo = true;
    api<{ items: EvalResumen[] }>(`/api/v1/organizations/${orgId}/legal-assessments?plot_id=${sel}`)
      .then((r) => { if (vivo) setEvals(r.items); })
      .catch((e) => { if (vivo) setError(e as ApiError); });
    return () => { vivo = false; };
  }, [orgId, sel]);

  const plot = plots.find((p) => p.id === sel);
  const vigente = evals?.[0];
  return (
    <section className="card form" aria-labelledby="lp-prep">
      <h2 id="lp-prep">Revisión legal de una parcela</h2>
      <p className="muted">Elige la parcela por su código o por el nombre de su productor. Para el expediente cuenta la evaluación más reciente de cada parcela.</p>
      <div className="grid-3">
        <div><label htmlFor="lp-buscar">Buscar parcela</label><input id="lp-buscar" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código de parcela o productor" /></div>
        <div>
          <label htmlFor="parcela">Parcela</label>
          <select id="parcela" value={sel} onChange={(e) => setSel(e.target.value)}>
            <option value="">Selecciona…</option>
            {plots.map((p) => <option key={p.id} value={p.id}>{p.plot_code} · {nombre(p)}</option>)}
          </select>
        </div>
      </div>
      {error && <ErrorPanel error={error} />}
      {plot && evals && (
        vigente ? (
          <div className="alert info">
            <p>
              Evaluación vigente: perfil {vigente.version}, {vigente.status === 'OPEN' ? 'abierta' : 'cerrada'}, {vigente.resolved} de {vigente.items} requisitos resueltos
              {' '}(creada el {new Date(vigente.created_at).toLocaleDateString('es-EC')}).
              {evals.length > 1 && <> Hay {evals.length - 1} evaluación(es) anterior(es) que ya no cuentan.</>}
            </p>
            <div className="actions"><button type="button" disabled={ocupado} onClick={() => onAbrir(vigente.id, plot)}>Abrir la evaluación vigente</button></div>
          </div>
        ) : !puedePreparar ? (
          <p className="muted">Esta parcela aún no tiene revisión legal. Tu rol puede consultarla, no prepararla.</p>
        ) : (
          <div className="actions">
            <button type="button" disabled={ocupado} onClick={() => onPreparar(plot)}>Preparar la revisión</button>
            <p className="muted">Se crea un requisito por regla, con la aplicabilidad <strong>desconocida</strong>: es el estado honesto de partida. Si ya existiera una abierta, se reutiliza.</p>
          </div>
        )
      )}
    </section>
  );
}

export interface ItemEditable {
  id: string; applicability: string; applicability_reason: string | null; evidence_version_id: string | null;
  evidence_origin: string | null; evidence_justification: string | null; result: string; reason: string | null;
  evidence_required: string; article: string; rule_code: string;
}
interface Doc { id: string; document_type: string; type_label: string; title: string; owner_type: string; current_version_id: string | null }

/** Registrar aplicabilidad, evidencia (documento de la parcela o de su productor) y resultado de UN requisito. */
export function RegistrarRequisito({ orgId, item, plotId, producerId, ocupado, onGuardar, onCancelar }: {
  orgId: string; item: ItemEditable; plotId: string; producerId: string | null; ocupado: boolean;
  onGuardar: (cambios: Partial<ItemEditable> & { change_note: string }) => void; onCancelar: () => void;
}) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [f, setF] = useState({
    applicability: item.applicability === 'UNKNOWN' ? 'APPLICABLE' : item.applicability,
    applicability_reason: item.applicability_reason ?? '',
    evidence_version_id: item.evidence_version_id ?? '',
    evidence_origin: item.evidence_origin ?? 'OFFICIAL_DOCUMENT',
    evidence_justification: item.evidence_justification ?? '',
    result: item.result === 'NOT_EVALUABLE' ? 'SATISFIED' : item.result,
    reason: item.reason ?? '',
  });

  useEffect(() => {
    let vivo = true;
    const pedir = (t: string, id: string) => api<Doc[]>(`/api/v1/organizations/${orgId}/documents?owner_type=${t}&owner_id=${id}`);
    Promise.all([pedir('plot', plotId), producerId ? pedir('producer', producerId) : Promise.resolve([] as Doc[])])
      .then(([a, b]) => { if (vivo) setDocs([...a, ...b].filter((d) => d.current_version_id)); })
      .catch((e) => { if (vivo) setError(e as ApiError); });
    return () => { vivo = false; };
  }, [orgId, plotId, producerId]);

  const noAplica = f.applicability === 'NOT_APPLICABLE';
  const conclusion = f.result === 'SATISFIED' || f.result === 'NOT_SATISFIED';
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    onGuardar({
      applicability: f.applicability,
      applicability_reason: f.applicability_reason.trim() || null,
      evidence_version_id: noAplica ? null : f.evidence_version_id || null,
      evidence_origin: noAplica || !f.evidence_version_id ? null : f.evidence_origin,
      evidence_justification: noAplica ? null : f.evidence_justification.trim() || null,
      result: noAplica ? 'NOT_APPLICABLE' : f.result,
      reason: f.reason.trim() || null,
      change_note: noAplica ? 'No aplica a esta parcela' : conclusion ? 'Evidencia revisada y resultado registrado' : 'Revisión actualizada',
    });
  };

  return (
    <form className="form" onSubmit={enviar} aria-label={`Registrar el requisito ${item.rule_code}`}>
      <p className="muted"><strong>Qué se pide:</strong> {item.evidence_required}</p>
      <div className="grid-3">
        <div>
          <label htmlFor={`ap-${item.id}`}>¿Aplica a esta parcela?</label>
          <select id={`ap-${item.id}`} value={f.applicability} onChange={set('applicability')}>
            <option value="APPLICABLE">Sí, aplica</option><option value="NOT_APPLICABLE">No aplica</option><option value="UNKNOWN">Aún no se sabe</option>
          </select>
        </div>
        {noAplica ? (
          <div className="span-2"><label htmlFor={`apr-${item.id}`}>Por qué no aplica</label><input id={`apr-${item.id}`} required minLength={3} maxLength={1000} value={f.applicability_reason} onChange={set('applicability_reason')} placeholder="Ej.: la parcela no está en área protegida ni en territorio de una comunidad" /></div>
        ) : (
          <>
            <div>
              <label htmlFor={`ev-${item.id}`}>Documento que lo acredita</label>
              <select id={`ev-${item.id}`} value={f.evidence_version_id} onChange={set('evidence_version_id')}>
                <option value="">Sin documento todavía</option>
                {docs?.map((d) => <option key={d.id} value={d.current_version_id!}>{d.type_label}: {d.title} ({d.owner_type === 'plot' ? 'parcela' : 'productor'})</option>)}
                {item.evidence_version_id && docs && !docs.some((d) => d.current_version_id === item.evidence_version_id) && (
                  // La evidencia ya registrada puede ser una versión anterior o de otro titular: se conserva visible y seleccionable.
                  <option value={item.evidence_version_id}>Documento ya registrado en este requisito (versión anterior)</option>
                )}
              </select>
              {docs && docs.length === 0 && <p className="field-help">La parcela y su productor aún no tienen documentos: súbelos en la ficha de la parcela o del productor.</p>}
            </div>
            <div>
              <label htmlFor={`or-${item.id}`}>Procedencia</label>
              <select id={`or-${item.id}`} value={f.evidence_origin} onChange={set('evidence_origin')} disabled={!f.evidence_version_id}>
                <option value="OFFICIAL_DOCUMENT">Documento oficial</option><option value="PRODUCER_DECLARATION">Declaración del productor</option>
              </select>
            </div>
            <div className="span-3">
              <label htmlFor={`ju-${item.id}`}>Por qué ese documento es admisible <span className="muted">(obligatorio para declararlo satisfecho)</span></label>
              <input id={`ju-${item.id}`} maxLength={1000} value={f.evidence_justification} onChange={set('evidence_justification')} placeholder="Ej.: título inscrito en el Registro de la Propiedad a nombre de la productora, vigente" disabled={!f.evidence_version_id} />
            </div>
            <div>
              <label htmlFor={`re-${item.id}`}>Resultado</label>
              <select id={`re-${item.id}`} value={f.result} onChange={set('result')}>
                <option value="SATISFIED">Satisfecho</option><option value="NOT_SATISFIED">No satisfecho</option><option value="PENDING">Pendiente (falta evidencia)</option><option value="NOT_EVALUABLE">No evaluable</option>
              </select>
            </div>
            <div className="span-2">
              <label htmlFor={`mo-${item.id}`}>Motivo de tu decisión {conclusion ? '' : <span className="muted">(opcional)</span>}</label>
              <input id={`mo-${item.id}`} required={conclusion} minLength={3} maxLength={1000} value={f.reason} onChange={set('reason')} placeholder="Ej.: revisé el título y coincide con la parcela y su titular" />
            </div>
          </>
        )}
      </div>
      {conclusion && !noAplica && (!f.evidence_version_id || !f.evidence_justification.trim()) && (
        <p className="alert review">Para declararlo satisfecho o no satisfecho hace falta un documento, su justificación y el motivo: la base de datos rechaza una conclusión sin evidencia.</p>
      )}
      {error && <ErrorPanel error={error} />}
      <div className="actions">
        <button type="submit" disabled={ocupado}>Guardar la revisión</button>
        <button type="button" className="secondary" onClick={onCancelar}>Cancelar</button>
      </div>
      <p className="muted">Tu nombre queda como revisor y el cambio se guarda en el historial; no acredita cumplimiento legal por sí solo.</p>
    </form>
  );
}
