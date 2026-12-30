'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from '../../../../lib/api';
import { Alert, ErrorPanel, Loading, StatusBadge } from '../../../../lib/ui';

// D-58 §3 (A2): lista de verificación legal PROPIA de la organización. La organización la arma (desde una plantilla orientativa para
// Ecuador, desde una versión suya o vacía), la edita como borrador y la publica. Publicarla es su revisión; no acredita cumplimiento legal.
// Si se publica sin adoptarla, no cambia nada todavía. Los botones que el rol no puede usar no se pintan; la API aplica el permiso.

const MATERIAS: Array<[string, string]> = [
  ['TENURE', 'Tenencia de la tierra'], ['LAND_USE', 'Uso del suelo'], ['ENVIRONMENT', 'Protección ambiental'], ['LABOUR', 'Derechos laborales'],
  ['HUMAN_RIGHTS', 'Derechos humanos'], ['FPIC', 'Derechos de terceros y consulta'], ['TAX', 'Tributario'], ['CUSTOMS', 'Aduanero y comercial'], ['ANTICORRUPTION', 'Anticorrupción'],
];
const materia = (c: string) => MATERIAS.find(([k]) => k === c)?.[1] ?? c;

interface ItemLista { code: string; matter: string; subject: string; applicability_condition: string; evidence_required: string; reference: string | null }
interface Plantilla { code: string; title: string; description: string; items: ItemLista[] }
interface Borrador { id: string; title: string; scope_note: string; template_code: string | null; based_on_version: string | null; items: ItemLista[]; revision: number; orientative_template: boolean }
interface Publicada {
  version: string; number: number; title: string; scope: string; scope_note: string; pending_matters: string[]; covered_matters: string[];
  orientative_template: boolean; published_by: string; published_at: string; reason: string; adopted: boolean; items: ItemLista[];
}
interface Listas { notice: string; can_manage: boolean; adopted: { version: string; title: string; scope: string } | null; drafts: Borrador[]; published: Publicada[] }

export function ListaPropia({ orgId, platformVersion }: { orgId: string; platformVersion: string | null }) {
  const base = `/api/v1/organizations/${orgId}/legal-checklists`;
  const [listas, setListas] = useState<Listas | null>(null);
  const [plantillas, setPlantillas] = useState<{ notice: string; templates: Plantilla[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [plantilla, setPlantilla] = useState('EC-CACAO-PARCELA');
  const [titulo, setTitulo] = useState('Lista de verificación legal de la organización');
  const [edit, setEdit] = useState<Borrador | null>(null);
  const [alcance, setAlcance] = useState<'COMPLETE' | 'PARTIAL'>('COMPLETE');
  const [pendientes, setPendientes] = useState<string[]>([]);
  const [motivo, setMotivo] = useState('');
  const [adoptar, setAdoptar] = useState(true);

  const cargar = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([api<Listas>(base), api<{ notice: string; templates: Plantilla[] }>(`${base}/templates`)]);
      setListas(l); setPlantillas(p); setError(null);
      setEdit((e) => (e ? l.drafts.find((d) => d.id === e.id) ?? null : l.drafts[0] ?? null));
    } catch (err) { setError(err as ApiError); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);

  const hacer = async (fn: () => Promise<void>, ok: string) => {
    setOcupado(true); setAviso(null);
    try { await fn(); setError(null); setAviso(ok); } catch (err) { setError(err as ApiError); } finally { setOcupado(false); }
  };

  const crear = (desde: { template_code?: string; from_version?: string }, t: string) => hacer(async () => {
    const r = await api<{ draft: Borrador }>(base, { method: 'POST', body: { operation_id: crypto.randomUUID(), title: t, ...desde } });
    setEdit(r.draft); await cargar();
  }, 'Borrador creado. Revísalo y adáptalo antes de publicarlo.');

  const guardar = () => edit && hacer(async () => {
    const r = await api<Borrador>(`${base}/${edit.id}`, { method: 'PUT', body: { expected_revision: edit.revision, title: edit.title, scope_note: edit.scope_note, items: edit.items } });
    setEdit(r); await cargar();
  }, 'Borrador guardado.');

  const publicar = () => edit && hacer(async () => {
    await api(`${base}/${edit.id}/publish`, { method: 'POST', body: { operation_id: crypto.randomUUID(), expected_revision: edit.revision, scope: alcance, pending_matters: alcance === 'PARTIAL' ? pendientes : [], reason: motivo, adopt: adoptar } });
    setEdit(null); setMotivo(''); await cargar();
  }, adoptar ? 'Lista publicada y adoptada: rige las evaluaciones legales nuevas de las parcelas.' : 'Lista publicada. Todavía no está adoptada.');

  const descartar = () => edit && hacer(async () => {
    await api(`${base}/${edit.id}/discard`, { method: 'POST', body: { expected_revision: edit.revision } });
    setEdit(null); await cargar();
  }, 'Borrador descartado.');

  const adopcion = (version: string, decision: 'ADOPT' | 'WITHDRAW') => hacer(async () => {
    await api(`/api/v1/organizations/${orgId}/legal-profile/adoptions`, { method: 'POST', body: { operation_id: crypto.randomUUID(), version, decision, reason: decision === 'ADOPT' ? 'Adopción de la lista propia' : 'Retirada de la lista propia' } });
    await cargar();
  }, decision === 'ADOPT' ? 'Lista adoptada.' : 'Lista retirada: la legalidad vuelve al perfil de plataforma adoptado.');

  const cambiarItem = (i: number, campo: keyof ItemLista, valor: string) => setEdit((e) => e && ({ ...e, items: e.items.map((it, k) => (k === i ? { ...it, [campo]: valor } : it)) }));
  const quitarItem = (i: number) => setEdit((e) => e && ({ ...e, items: e.items.filter((_, k) => k !== i) }));
  const agregarItem = () => setEdit((e) => e && ({ ...e, items: [...e.items, { code: `PUNTO-${e.items.length + 1}`, matter: 'TENURE', subject: '', applicability_condition: '', evidence_required: '', reference: '' }] }));

  return (
    <section className="card" aria-labelledby="lista-propia">
      <h2 id="lista-propia">Lista de verificación legal de tu organización</h2>
      <p className="field-help">Aquí tu organización arma y publica su propia lista: qué aspectos legales revisa en cada parcela, cuándo aplican y qué evidencia pide. Publicarla es la revisión de tu organización; no es una revisión jurídica externa y no acredita cumplimiento legal.</p>
      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {aviso && <Alert tone="info" title={aviso} />}
      {!listas && !error && <Loading label="Cargando listas…" />}
      {listas && (
        <>
          <p>
            {listas.adopted
              ? <>Lista adoptada: <strong>{listas.adopted.title}</strong> (alcance {listas.adopted.scope === 'COMPLETE' ? 'completo' : 'parcial'}). Rige las evaluaciones legales nuevas de las parcelas y el requisito legal del expediente.</>
              : <>No hay una lista propia adoptada. La legalidad usa {platformVersion ? `el perfil de plataforma ${platformVersion}` : 'el perfil de plataforma, si se adopta'}.</>}
          </p>

          {listas.published.length > 0 && (
            <>
              <h3>Versiones publicadas</h3>
              <ul className="plain" aria-label="Versiones publicadas de la lista">
                {listas.published.map((v) => (
                  <li key={v.version}>
                    <strong>{v.title}</strong> · versión {v.number} · alcance {v.scope === 'COMPLETE' ? 'completo' : `parcial (faltan: ${v.pending_matters.map(materia).join(', ')})`} · {v.items.length} punto(s) · publicada por {v.published_by} el {new Date(v.published_at).toLocaleDateString('es-EC')}
                    {' '}{v.adopted ? <StatusBadge tone="valid">Adoptada</StatusBadge> : <StatusBadge tone="neutral">No adoptada</StatusBadge>}
                    {v.orientative_template && <span className="muted"> · partió de una plantilla orientativa</span>}
                    <details><summary>Ver los puntos</summary>
                      <ol>{v.items.map((it) => <li key={it.code}><strong>{it.code}</strong> ({materia(it.matter)}) · {it.subject}. Aplica: {it.applicability_condition} Evidencia: {it.evidence_required}{it.reference ? ` Referencia: ${it.reference}.` : ''}</li>)}</ol>
                    </details>
                    {listas.can_manage && (
                      <div className="actions">
                        {v.adopted
                          ? <button type="button" className="secondary" disabled={ocupado} onClick={() => void adopcion(v.version, 'WITHDRAW')}>Retirar esta lista</button>
                          : <button type="button" className="secondary" disabled={ocupado} onClick={() => void adopcion(v.version, 'ADOPT')}>Adoptar esta versión</button>}
                        <button type="button" className="secondary" disabled={ocupado} onClick={() => void crear({ from_version: v.version }, v.title)}>Crear una versión nueva a partir de esta</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {listas.can_manage && !edit && plantillas && (
            <fieldset>
              <legend>Crear un borrador</legend>
              <Alert tone="review" title="Las plantillas son orientativas">
                <p>{plantillas.notice}</p>
              </Alert>
              {plantillas.templates.map((p) => (
                <div key={p.code}>
                  <input type="radio" id={`pl-${p.code}`} name="plantilla" value={p.code} checked={plantilla === p.code} onChange={() => setPlantilla(p.code)} />
                  <label htmlFor={`pl-${p.code}`}> <strong>{p.title}</strong>: {p.description} ({p.items.length} puntos)</label>
                </div>
              ))}
              <div>
                <input type="radio" id="pl-vacia" name="plantilla" value="" checked={plantilla === ''} onChange={() => setPlantilla('')} />
                <label htmlFor="pl-vacia"> Empezar con una lista vacía</label>
              </div>
              <label htmlFor="lp-titulo">Título de la lista</label>
              <input id="lp-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
              <div className="actions"><button type="button" disabled={ocupado || titulo.trim().length < 3} onClick={() => void crear(plantilla ? { template_code: plantilla } : {}, titulo)}>Crear borrador</button></div>
            </fieldset>
          )}

          {listas.can_manage && edit && (
            <fieldset aria-label="Borrador de la lista">
              <legend>Borrador: {edit.title}</legend>
              {edit.orientative_template && <Alert tone="review" title="Este borrador partió de una plantilla orientativa"><p>Revisa cada punto y adáptalo a lo que tu organización exige. Nada se aplica hasta que lo publicas.</p></Alert>}
              <label htmlFor="lp-edit-titulo">Título</label>
              <input id="lp-edit-titulo" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
              <label htmlFor="lp-alcance-nota">Qué cubre y qué no cubre</label>
              <textarea id="lp-alcance-nota" rows={3} value={edit.scope_note} onChange={(e) => setEdit({ ...edit, scope_note: e.target.value })} />
              <h3>Puntos ({edit.items.length})</h3>
              <ol aria-label="Puntos del borrador">
                {edit.items.map((it, i) => (
                  <li key={i} className="card">
                    <label htmlFor={`it-${i}-code`}>Código</label>
                    <input id={`it-${i}-code`} value={it.code} onChange={(e) => cambiarItem(i, 'code', e.target.value.toUpperCase())} />
                    <label htmlFor={`it-${i}-matter`}>Materia</label>
                    <select id={`it-${i}-matter`} value={it.matter} onChange={(e) => cambiarItem(i, 'matter', e.target.value)}>
                      {MATERIAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                    <label htmlFor={`it-${i}-subject`}>A quién se dirige</label>
                    <input id={`it-${i}-subject`} value={it.subject} onChange={(e) => cambiarItem(i, 'subject', e.target.value)} />
                    <label htmlFor={`it-${i}-cond`}>Cuándo aplica</label>
                    <textarea id={`it-${i}-cond`} rows={2} value={it.applicability_condition} onChange={(e) => cambiarItem(i, 'applicability_condition', e.target.value)} />
                    <label htmlFor={`it-${i}-ev`}>Evidencia que se pide</label>
                    <textarea id={`it-${i}-ev`} rows={2} value={it.evidence_required} onChange={(e) => cambiarItem(i, 'evidence_required', e.target.value)} />
                    <label htmlFor={`it-${i}-ref`}>Referencia normativa (opcional)</label>
                    <input id={`it-${i}-ref`} value={it.reference ?? ''} onChange={(e) => cambiarItem(i, 'reference', e.target.value)} />
                    <div className="actions"><button type="button" className="secondary inline" onClick={() => quitarItem(i)}>Quitar el punto {it.code}</button></div>
                  </li>
                ))}
              </ol>
              <div className="actions">
                <button type="button" className="secondary" onClick={agregarItem}>Agregar un punto</button>
                <button type="button" disabled={ocupado} onClick={() => void guardar()}>Guardar borrador</button>
                <button type="button" className="secondary" disabled={ocupado} onClick={() => void descartar()}>Descartar borrador</button>
              </div>

              <h3>Publicar</h3>
              <p className="field-help">Guarda el borrador antes de publicar. Una lista publicada no se modifica: para cambiarla se crea una versión nueva.</p>
              <div>
                <input type="radio" id="lp-completa" name="alcance" checked={alcance === 'COMPLETE'} onChange={() => setAlcance('COMPLETE')} />
                <label htmlFor="lp-completa"> Alcance completo: la lista cubre lo que mi organización exige</label>
              </div>
              <div>
                <input type="radio" id="lp-parcial" name="alcance" checked={alcance === 'PARTIAL'} onChange={() => setAlcance('PARTIAL')} />
                <label htmlFor="lp-parcial"> Alcance parcial: faltan materias (el requisito legal del expediente queda pendiente)</label>
              </div>
              {alcance === 'PARTIAL' && (
                <fieldset><legend>Materias que faltan</legend>
                  {MATERIAS.map(([k, l]) => (
                    <div key={k}><input type="checkbox" id={`pend-${k}`} checked={pendientes.includes(k)} onChange={(e) => setPendientes((p) => (e.target.checked ? [...p, k] : p.filter((x) => x !== k)))} /><label htmlFor={`pend-${k}`}> {l}</label></div>
                  ))}
                </fieldset>
              )}
              <label htmlFor="lp-motivo">Motivo de la publicación (quién la revisó y por qué)</label>
              <input id="lp-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
              <div><input type="checkbox" id="lp-adoptar" checked={adoptar} onChange={(e) => setAdoptar(e.target.checked)} /><label htmlFor="lp-adoptar"> Adoptarla al publicar</label></div>
              <div className="actions"><button type="button" disabled={ocupado || motivo.trim().length < 3} onClick={() => void publicar()}>Publicar la lista</button></div>
            </fieldset>
          )}
          {!listas.can_manage && <p className="muted">Tu rol puede consultar la lista; crearla, publicarla y adoptarla corresponde a la administración de la organización.</p>}
        </>
      )}
    </section>
  );
}
