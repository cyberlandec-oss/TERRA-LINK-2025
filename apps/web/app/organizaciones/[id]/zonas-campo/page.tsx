'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../../../../lib/api';
import { useWorkspace } from '../../../../lib/workspace';
import { Alert, Breadcrumb, EmptyState, ErrorPanel, Loading, PageHeader, StatusBadge, type Tone } from '../../../../lib/ui';

interface Pkg { acquired_at: string; bytes: number; scene_cloud_percent?: number | null; local_obscured_percent?: number | null; source: string }
interface Zone { id: string; name: string; bounds: [number, number, number, number]; until: string; status: 'QUEUED' | 'RUNNING' | 'READY' | 'FAILED' | 'WITHDRAWN';
  requested_at: string; completed_at: string | null; package: Pkg | null; source_plot_count: number | null; attempts: number; error_message: string | null; withdraw_reason: string | null }
interface Plot { id: string; plot_code: string; name: string | null; geometry_status: string; producer: { producer_code: string | null; display_name: string | null } }
const STATUS: Record<Zone['status'], [string, Tone]> = { QUEUED: ['En cola', 'process'], RUNNING: ['Preparando', 'process'], READY: ['Lista para descargar', 'valid'], FAILED: ['No se pudo preparar', 'blocked'], WITHDRAWN: ['Retirada', 'neutral'] };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const km = (b: Zone['bounds']) => `${((b[2] - b[0]) * 111.3 * Math.cos(((b[1] + b[3]) / 2) * Math.PI / 180)).toFixed(1)} × ${((b[3] - b[1]) * 110.6).toFixed(1)} km`;

// D-59 §5: la administración prepara las zonas de imagen satelital que el campo descarga en la PWA, sin comandos.
export default function FieldZonesPage() {
  const ws = useWorkspace();
  const orgId = ws.activeOrg?.id ?? '';
  const can = ws.can('field_imagery:manage');
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [saved, setSaved] = useState('');
  const [mode, setMode] = useState<'plots' | 'bbox'>('plots');
  const [name, setName] = useState(''); const [until, setUntil] = useState(today()); const [selected, setSelected] = useState<string[]>([]); const [filter, setFilter] = useState('');
  const [bbox, setBbox] = useState({ w: '', s: '', e: '', n: '' });
  const load = useCallback(async () => {
    if (!orgId || !can) return;
    try { setZones((await api<{ items: Zone[] }>(`/api/v1/organizations/${orgId}/field-imagery/zones`)).items); setError(null); } catch (err) { setError(err as ApiError); }
  }, [orgId, can]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!orgId || !can) return;
    void api<{ items: Plot[] }>(`/api/v1/organizations/${orgId}/plots?status=ACTIVE&limit=100`).then((r) => setPlots(r.items.filter((p) => p.geometry_status === 'GEOMETRY_RECORDED'))).catch(() => setPlots([]));
  }, [orgId, can]);
  const busy = zones?.some((z) => z.status === 'QUEUED' || z.status === 'RUNNING');
  useEffect(() => { if (!busy) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [busy, load]);
  if (!ws.activeOrg) return null;
  if (!can) return <ErrorPanel error={new ApiError(403, { code: 'PERMISSION_DENIED', message: 'Solo la administración de la organización prepara zonas de imagen de campo.', request_id: null })} />;
  async function create(e: FormEvent) {
    e.preventDefault(); setFormError(null); setSaved('');
    const body = mode === 'plots' ? { name: name.trim(), until, plot_ids: selected } : { name: name.trim(), until, bbox: [bbox.w, bbox.s, bbox.e, bbox.n].map((v) => Number(v.replace(',', '.'))) };
    try {
      const z = await api<Zone>(`/api/v1/organizations/${orgId}/field-imagery/zones`, { method: 'POST', body });
      setSaved(`Zona «${z.name}» en cola (${km(z.bounds)}). Se prepara en segundo plano; esta lista se actualiza sola.`);
      setName(''); setSelected([]); await load();
    } catch (err) { setFormError(err as ApiError); }
  }
  async function withdraw(z: Zone) {
    const reason = window.prompt(`Motivo para retirar la zona «${z.name}». Los teléfonos que ya la descargaron la conservan.`);
    if (!reason || reason.trim().length < 3) return;
    try { await api(`/api/v1/organizations/${orgId}/field-imagery/zones/${z.id}/withdraw`, { method: 'POST', body: { reason: reason.trim() } }); await load(); } catch (err) { setError(err as ApiError); }
  }
  const visible = plots.filter((p) => !filter || `${p.plot_code} ${p.name ?? ''} ${p.producer.producer_code ?? ''} ${p.producer.display_name ?? ''}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <>
      <Breadcrumb items={[{ label: ws.activeOrg.name, href: `/organizaciones/${orgId}` }, { label: 'Zonas satelitales de campo' }]} />
      <PageHeader title="Zonas satelitales de campo" meta="Imagen Sentinel-2 de 10 m que el personal de campo descarga en la PWA antes de salir, para ver la zona sin señal." />
      <Alert tone="info" title="Qué sale de Terra Link">Solo el rectángulo de la zona y la fecha viajan al catálogo público de Sentinel-2 (Copernicus / Element 84). No se envían parcelas, nombres ni productores. La imagen es una referencia visual: no prueba titularidad ni ausencia de deforestación.</Alert>
      {error && <ErrorPanel error={error} onRetry={load} />}
      {!zones && !error && <Loading label="Cargando zonas…" />}
      {zones && zones.length === 0 && <EmptyState title="Aún no hay zonas preparadas." />}
      {zones && zones.length > 0 && (
        <div className="table-wrap"><table aria-label="Zonas de imagen">
          <thead><tr><th scope="col">Zona</th><th scope="col">Estado</th><th scope="col">Imagen</th><th scope="col">Tamaño</th><th scope="col">Acción</th></tr></thead>
          <tbody>{zones.map((z) => (
            <tr key={z.id}>
              <td>{z.name}<br /><small>{z.source_plot_count ? `${z.source_plot_count} parcela(s)` : 'Rectángulo manual'} · hasta {z.until}</small></td>
              <td><StatusBadge tone={STATUS[z.status][1]}>{STATUS[z.status][0]}</StatusBadge>{z.error_message && <><br /><small>{z.error_message}</small></>}{z.withdraw_reason && <><br /><small>Motivo: {z.withdraw_reason}</small></>}</td>
              <td>{z.package ? <>{z.package.acquired_at.slice(0, 10)} · nubes en la zona {z.package.local_obscured_percent ?? '—'} %<br /><small>{(z.package.bytes / 1048576).toFixed(1)} MB</small></> : '—'}</td>
              <td>{km(z.bounds)}</td>
              <td>{z.status !== 'WITHDRAWN' && z.status !== 'RUNNING' && <button type="button" className="secondary inline" onClick={() => void withdraw(z)}>Retirar</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <section className="card form" aria-labelledby="zc-new">
        <h2 id="zc-new">Preparar zona</h2>
        {saved && <Alert tone="valid">{saved}</Alert>}
        {formError && <ErrorPanel error={formError} />}
        <form onSubmit={create}>
          <div className="grid-3">
            <div><label htmlFor="zc-name">Nombre de la zona</label><input id="zc-name" required minLength={2} maxLength={120} value={name} placeholder="Ej. Fincas de Calceta norte" onChange={(e) => setName(e.target.value)} /></div>
            <div><label htmlFor="zc-until">Imagen más reciente hasta</label><input id="zc-until" type="date" min="2024-01-01" max={today()} value={until} onChange={(e) => setUntil(e.target.value)} /></div>
            <div><label htmlFor="zc-mode">Cómo definir la zona</label><select id="zc-mode" value={mode} onChange={(e) => setMode(e.target.value as 'plots' | 'bbox')}><option value="plots">A partir de parcelas</option><option value="bbox">Coordenadas del rectángulo</option></select></div>
          </div>
          {mode === 'plots' ? (
            <fieldset>
              <legend>Parcelas con geometría ({selected.length} elegidas). La zona las cubre con unos 500 m de margen; máximo unos 11 × 11 km.</legend>
              <label htmlFor="zc-filter">Buscar</label><input id="zc-filter" value={filter} placeholder="Código de parcela o productor" onChange={(e) => setFilter(e.target.value)} />
              {plots.length === 0 ? <p>No hay parcelas activas con geometría registrada. Usa coordenadas del rectángulo.</p> :
                <div style={{ maxHeight: 260, overflowY: 'auto' }}>{visible.map((p) => (
                  <label key={p.id} style={{ display: 'block' }}><input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} /> {p.plot_code}{p.name ? ` · ${p.name}` : ''} — {p.producer.producer_code} {p.producer.display_name ?? ''}</label>
                ))}</div>}
            </fieldset>
          ) : (
            <div className="grid-3">
              {(['w', 's', 'e', 'n'] as const).map((k) => <div key={k}><label htmlFor={`zc-${k}`}>{{ w: 'Oeste (longitud)', s: 'Sur (latitud)', e: 'Este (longitud)', n: 'Norte (latitud)' }[k]}</label>
                <input id={`zc-${k}`} required inputMode="decimal" value={bbox[k]} placeholder={{ w: '-80.265', s: '-0.870', e: '-80.245', n: '-0.850' }[k]} onChange={(e) => setBbox({ ...bbox, [k]: e.target.value })} /></div>)}
            </div>
          )}
          <button type="submit" disabled={mode === 'plots' && selected.length === 0}>Preparar zona</button>
        </form>
      </section>
    </>
  );
}
