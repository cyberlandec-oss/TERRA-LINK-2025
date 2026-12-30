// Fase 1 del EJEMPLO COMPLETO: todos los productores activos con parcela y geometría, y análisis satelital REAL (Whisp) de todas las parcelas.
//   node e2e/review/ejemplo-completo/1-parcelas-y-satelite.mjs
// Polígonos FICTICIOS en una zona agrícola de Manabí (no corresponden a fincas verificadas). Idempotente: lo ya hecho se detecta y no se repite.
import { aviso, esperar, exige, lista, organizacion, paso, q, uuid } from './comun.mjs';

const { org, B } = await organizacion();
console.log(`\n== Fase 1 · ${org.name}: parcelas y análisis satelital real ==\n`);

// Polígono rectangular de `ha` hectáreas aprox. alrededor de (lat, lon), lon/lat como GeoJSON.
const cuadro = (lat, lon, ha, rot = 0) => {
  const lado = Math.sqrt(ha * 10000) / 111320 / 2; const ancho = lado * (1 + rot * 0.3); const alto = lado / (1 + rot * 0.3);
  const r = (x) => Number(x.toFixed(6));
  return { type: 'Polygon', coordinates: [[[r(lon - ancho), r(lat - alto)], [r(lon + ancho), r(lat - alto)], [r(lon + ancho), r(lat + alto)], [r(lon - ancho * 0.9), r(lat + alto)], [r(lon - ancho), r(lat - alto)]]] };
};
// Ubicaciones ficticias separadas entre sí (~1–3 km), al sur de las parcelas DEMO existentes.
const NUEVAS = {
  'DEMO-PAR-003': { lat: -0.8742, lon: -80.1825, ha: 2.4 },
  'DEMO-PAR-004': { lat: -0.8815, lon: -80.1612, ha: 5.0 },
  'DEMO-PAR-006': { lat: -0.8668, lon: -80.1931, ha: 1.2 },
  'DEMO-PAR-008': { lat: -0.8903, lon: -80.1744, ha: 2.0, productor: 'DEMO-RV-008' },
  'DEMO-PAR-009': { lat: -0.8957, lon: -80.1528, ha: 1.6, productor: 'DEMO-RV-009' },
  'DEMO-PAR-010': { lat: -0.9021, lon: -80.1689, ha: 2.2, productor: 'DEMO-RV-006' },
};

const productores = lista(exige(await q('admin.cooperativa', 'GET', `${B}/producers?limit=100`), [200], 'productores'));
const miembros = lista(exige(await q('admin.cooperativa', 'GET', `${B}/members`), [200], 'miembros'));
const tecnico = miembros.find((m) => JSON.stringify(m).includes('tecnico1.cooperativa'));

// 1) Productor en borrador: la administración lo activa (completa el alta).
for (const p of productores.filter((x) => x.status === 'DRAFT')) {
  const det = exige(await q('admin.cooperativa', 'GET', `${B}/producers/${p.id}`), [200], 'productor');
  const r = await q('admin.cooperativa', 'POST', `${B}/producers/${p.id}/activate`, { expected_version: det.row_version, reason: 'Alta completada para el ejemplo de la cadena (datos ficticios).' });
  if (r.s < 300) paso('admin.cooperativa', `productor ${p.producer_code}: alta completada (ACTIVO)`); else aviso(`productor ${p.producer_code}: no se activó (HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? ''})`);
}

// 2) Asignación al técnico de campo de los productores que reciben parcelas nuevas.
const plots = lista(exige(await q('admin.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
for (const [codigo, d] of Object.entries(NUEVAS)) {
  const existente = plots.find((p) => p.plot_code === codigo);
  const prodCode = d.productor ?? existente?.producer?.producer_code ?? productores.find((x) => x.id === existente?.producer_id)?.producer_code;
  const prod = productores.find((x) => x.producer_code === prodCode);
  if (!prod) { aviso(`${codigo}: no encuentro su productor`); continue; }
  const pd = exige(await q('admin.cooperativa', 'GET', `${B}/producers/${prod.id}`), [200], 'productor');
  if (pd.assigned_membership_id !== tecnico.membership_id) {
    exige(await q('admin.cooperativa', 'PUT', `${B}/producers/${prod.id}/assignment`, { expected_version: pd.row_version, membership_id: tecnico.membership_id }), [200], 'asignación');
    paso('admin.cooperativa', `productor ${prod.producer_code}: asignado a técnico 1`);
  }
  // 3) El técnico crea la parcela si falta y levanta su polígono si no tiene geometría.
  let plotId = existente?.id;
  if (!plotId) {
    plotId = exige(await q('tecnico1.cooperativa', 'POST', `${B}/plots`, { producer_id: prod.id, plot_code: codigo, crop: 'Cacao' }), [201], 'parcela').id;
    paso('tecnico1.cooperativa', `parcela ${codigo} creada para ${prod.producer_code}`);
  }
  const pl = exige(await q('tecnico1.cooperativa', 'GET', `${B}/plots/${plotId}`), [200], 'parcela');
  if (!pl.current_version?.geometry_type) {
    const r = exige(await q('tecnico1.cooperativa', 'POST', `${B}/plots/${plotId}/geometry-versions`, { expected_version: pl.row_version, survey_method: 'MANUAL_COORDINATES',
      geometry: cuadro(d.lat, d.lon, d.ha, Object.keys(NUEVAS).indexOf(codigo) % 3), area_declared_ha: d.ha }), [201], 'geometría');
    paso('tecnico1.cooperativa', `parcela ${codigo}: polígono levantado (${d.ha} ha declaradas) · versión ${r.version_number ?? r.version?.version_number ?? 1}`);
  }
}

// 4) Análisis satelital REAL de todas las parcelas con geometría (Whisp, FOREST_COVER). El responsable EUDR lo encarga.
const todas = lista(exige(await q('eudr.cooperativa', 'GET', `${B}/plots?limit=100`), [200], 'parcelas'));
const resumen = [];
for (const p of todas) {
  const sat = exige(await q('eudr.cooperativa', 'GET', `${B}/plots/${p.id}/satellite`), [200], 'satélite');
  const jobs = sat.jobs ?? sat.analyses ?? sat.items ?? [];
  const vigente = jobs.find((j) => j.status === 'COMPLETED' && j.applies_to_current_version !== false && !j.is_local_trial && j.provider?.code === 'WHISP');
  let id = vigente?.id;
  if (!id) {
    const r = await q('eudr.cooperativa', 'POST', `${B}/plots/${p.id}/satellite/analyses`, { operation_id: uuid(), operation: 'FOREST_COVER' });
    if (r.s !== 201) { aviso(`${p.plot_code}: no se encargó (HTTP ${r.s} ${r.b?.error?.code ?? ''}: ${r.b?.error?.message ?? ''})`); resumen.push({ parcela: p.plot_code, estado: `NO ENCARGADO ${r.b?.error?.code ?? r.s}` }); continue; }
    id = r.b.job.id;
    paso('eudr.cooperativa', `parcela ${p.plot_code}: análisis Whisp encargado`);
  }
  let job;
  for (let i = 0; i < 60; i++) {
    job = exige(await q('eudr.cooperativa', 'GET', `${B}/satellite/analyses/${id}`), [200], 'análisis');
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status)) break;
    await esperar(5000);
  }
  const ind = job.result?.indicators ?? {};
  resumen.push({ parcela: p.plot_code, productor: p.producer?.producer_code ?? '', tipo: job.subject?.geometry_type, estado: `${job.status}/${job.outcome ?? job.error_code ?? ''}`, real: job.result ? !job.result.is_synthetic : null,
    indicadores: Object.keys(ind).length, area_ha: ind.Area ?? null, provincia: ind.Admin_Level_1 ?? null, riesgo_cacao: ind.risk_pcrop ?? null,
    perdida_post2020: ind.GFC_loss_after_2020 ?? null, radd_post2020: ind.RADD_after_2020 ?? null, perdida_pre2020: ind.GFC_loss_before_2020 ?? null, cobertura_arborea_2020: ind.GFC_TC_2020 ?? null });
}
console.log('\nRESUMEN_SATELITE ' + JSON.stringify(resumen));
