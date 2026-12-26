import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EN } from '../lib/i18n-en';
import { translate } from '../lib/i18n';
import { serverText } from '../lib/server-text';
import { evaluateRequirements, type DdContent } from '../../api/src/dd/requirements';
import { CODIGOS_CON_RESOLUCION, resolucionDe } from '../../api/src/dd/resolucion';
import { indicadoresDe, periodoDeProduccion, produccionDeContenido } from '../../api/src/sharing/indicadores';

// Se generan las variantes REALES del servidor y se exige que en inglés no quede español. Los datos usados son neutros.
const ES = /[áéíóúñ¿¡«»]|\b(el|la|los|las|del|de|sin|con|una|un|que|para|por|se|su|sus|ni|al|lo|pero|queda|sigue|parcela|lote|entrega|perfil|reglas)\b/i;

/* eslint-disable @typescript-eslint/no-explicit-any */
const base = (): any => ({
  subject: { type: 'LOT', id: 'l', code: 'L-1', product: 'P', unit: 'KG', origin_status: 'COMPLETE' },
  quantities: { physical: '10', reserved: '1', available: '9', unit: 'KG' }, origin: { lots: [{ id: 'l', lot_code: 'L-1', origin_status: 'COMPLETE' }], ledger_differences: [] },
  deliveries: [], plots: [], quality: [], documents: [], evidence: [], risk: null, mitigations: [], shipment_links: [],
  profiles: { legal_profile: null, geolocation_profile: null, satellite_provider: null },
});
const plot = (o: any = {}) => ({ plot_id: 'p1', plot_code: 'P-1', version_id: 'v1', version_number: 1, geometry_type: 'POLYGON', geometry_hash: 'h', gis_status: 'VALID', geometry: {}, ...o });
const delivery = (o: any = {}) => ({ id: 'd', code: 'D-1', row_version: '1', origin_plots: ['P-1'], ...o });
const subject = (o: any = {}) => ({ plot_id: 'p1', assessed_version: '9.9.9', unresolved: [], not_satisfied: [], stale_evidence: [], foreign_evidence: [], ...o });
const legal = (o: any = {}) => ({ version: '9.9.9', scope: 'COMPLETE', legal_review_status: 'REVIEWED', pending_matters: [], subjects: [subject()], ...o });
const geo = (o: any = {}) => ({ config_version: '1.0.0', technical_profile: { id: 'G', version: '1', current_version: '1' }, review: { decision: 'REVIEWED' }, applicable_to_organization: true,
  rules: [{ code: 'R', status: 'ACTIVE' }], plots: [{ plot_id: 'p1', status: 'MEETS', evaluated_profile_version: '1', evaluation_id: 'e' }], ...o });
const risk = (o: any = {}) => ({ evaluation_id: 'e', evaluation_number: 1, is_current: true, rule_set_version: '1.0.0', rule_set_approval: 'APPROVED', rule_set_adopted: true, rule_set_regulatory_profile: null,
  factors: [], review_process: 'RESOLVED', conclusion: 'UNDETERMINED', conclusion_record: null, technical_result: 'T', ...o });
const sat = (o: any = {}) => ({ plot_code: 'P-1', plot_version_id: 'v1', provider_code: 'X', is_synthetic: false, coverage_status: 'UNKNOWN', sufficiency: null, ...o });

function variantes(): DdContent[] {
  const out: DdContent[] = [];
  const con = (f: (c: any) => void) => { const c = base(); f(c); out.push(c); };
  con(() => {});
  con((c) => { c.quantities.physical = '0'; c.origin.ledger_differences = [{ id: 'x' }]; });
  con((c) => { c.quantities.physical = 'x'; c.deliveries = [delivery({ origin_plots: [] })]; c.plots = [plot({ gis_status: 'INVALID' })]; c.quality = [{ delivery_code: 'D-1', decision: 'REJECTED' }]; });
  con((c) => { c.deliveries = [delivery()]; c.plots = [plot({ gis_status: null })]; c.quality = [{ delivery_code: 'D-1', decision: 'NO_RESULT' }]; c.documents = [{ used_by: 'DELIVERY_SUPPORT', reference: 'D-1', expired: true, scan: 'CLEAN' }]; });
  con((c) => { c.deliveries = [delivery()]; c.plots = [plot()]; c.quality = [{ delivery_code: 'D-1', decision: 'RELEASED' }]; c.documents = [{ used_by: 'DELIVERY_SUPPORT', reference: 'D-1', expired: false, scan: 'CLEAN' }]; c.shipment_links = [{ shipment_code: 'S-1', item_id: 'i', quantity: '1', unit: 'KG' }]; });
  for (const g of [geo(), geo({ technical_profile: { id: 'G', version: '1', current_version: '2' } }), geo({ review: { decision: null } }), geo({ review: { decision: 'OBJECTED' } }), geo({ review: { decision: 'WITHDRAWN' } }),
    geo({ applicable_to_organization: false }), geo({ rules: [] }), geo({ plots: [] }), geo({ plots: [{ plot_id: 'p1', status: 'DOES_NOT_MEET' }] }), geo({ plots: [{ plot_id: 'p1', status: 'NOT_EVALUABLE', evaluated_profile_version: '1' }] }),
    geo({ plots: [{ plot_id: 'p1', status: null, evaluation_id: null }, { plot_id: 'p2', status: 'REVIEW_REQUIRED', evaluation_id: 'e', evaluated_profile_version: '1' }] }), geo({ rules: [{ code: 'R', status: 'ACTIVE' }, { code: 'C', status: 'CANDIDATE' }] })]) con((c) => { c.profiles.geolocation_profile = g; });
  for (const lp of [legal(), legal({ scope: 'PARTIAL', legal_review_status: 'PENDING' }), legal({ scope: 'PARTIAL', pending_matters: ['TAX'] }), legal({ subjects: [] }), legal({ subjects: [subject({ not_satisfied: ['A'] })] }),
    legal({ subjects: [subject({ assessed_version: null }), subject({ without_items: true }), subject({ assessed_version: '1.0.0', unresolved: ['A'], stale_evidence: ['B'], foreign_evidence: ['C'] })] })]) con((c) => { c.profiles.legal_profile = lp; });
  for (const r of [risk(), risk({ is_current: false, review_process: 'UNDER_REVIEW', rule_set_adopted: false, factors: [{ code: 'F', result: 'HIT', effect: 'BLOCKING' }] }),
    risk({ review_process: 'OPEN', factors: [{ code: 'F', result: 'HIT', effect: 'REVIEW' }], conclusion: 'NEGLIGIBLE' }), risk({ factors: [{ code: 'F', result: 'NOT_EVALUABLE' }], conclusion: 'NON_NEGLIGIBLE' }),
    risk({ conclusion_record: { result: 'NEGLIGIBLE', invalid_reasons: ['EVALUATION_STALE'] } })]) con((c) => { c.risk = r; });
  for (const [ref, lp] of [['label', null], ['9.9.9', null], ['8.8.8', legal()], ['9.9.9', legal({ scope: 'PARTIAL', legal_review_status: 'PENDING' })], ['9.9.9', legal({ scope: 'PARTIAL', pending_matters: ['TAX'] })], ['9.9.9', legal()]] as const)
    con((c) => { c.risk = risk({ rule_set_regulatory_profile: ref }); c.profiles.legal_profile = lp; });
  con((c) => { c.mitigations = [{ status: 'PENDING', factor_code: 'F' }]; });
  con((c) => { c.mitigations = [{ status: 'VERIFIED', factor_code: 'F' }]; c.evidence = [{ status: 'VERIFIED' }, { status: 'REVOKED' }, { status: 'PENDING' }]; });
  con((c) => { c.profiles.satellite_provider = 'Proveedor X: resultado con cobertura para todas las versiones de parcela de origen. Insumo con sus límites; no es conclusión regulatoria.'; c.plots = [plot()]; });
  con((c) => { c.profiles.satellite_provider = 'Proveedor X: resultado con cobertura para todas las versiones de parcela de origen. Insumo con sus límites; no es conclusión regulatoria.'; c.plots = [plot()]; c.profiles.satellite_analysis = { selected_provider: 'X', analyses: [sat({ sufficiency: { sufficiency: 'SUFFICIENT', reason: 'ok' } })] }; });
  con((c) => { c.plots = [plot()]; c.profiles.satellite_analysis = { selected_provider: null, analyses: [sat({ scope: 'LOCAL_TRIAL' }), sat({ is_synthetic: true }), sat()] }; });
  con((c) => { c.plots = [plot(), plot({ plot_code: 'P-2', version_id: null }), plot({ plot_code: 'P-3', version_id: 'v3' })]; c.profiles.satellite_analysis = { selected_provider: 'X', analyses: [sat(), sat({ plot_code: null }), sat({ sufficiency: { sufficiency: 'INSUFFICIENT', reason: 'weak' } }), sat({ plot_code: null, sufficiency: { sufficiency: 'INSUFFICIENT', reason: 'weak' } }), sat({ provider_code: 'Y' })] }; });
  return out;
}

const sinEspanol = (textos: string[]) => [...new Set(textos.map((t) => serverText('en', t)).filter((t) => ES.test(t)))];

describe('textos del servidor en inglés', () => {
  it('requisitos (etiqueta y detalle) e indicadores, en todas sus variantes', () => {
    const textos = variantes().flatMap((c) => {
      const reqs = evaluateRequirements(c);
      return [...reqs.flatMap((r) => [r.label, r.detail]), ...indicadoresDe(c, reqs).flatMap((i) => [i.label, i.note, i.basis?.version ?? ''])];
    }).filter(Boolean);
    expect(textos.length).toBeGreaterThan(200);
    expect(sinEspanol(textos)).toEqual([]);
  });
  it('guía de resolución', () => {
    const textos = CODIGOS_CON_RESOLUCION.flatMap((c) => { const g = resolucionDe(c)!; return [g.action, g.limit ?? '']; }).filter(Boolean);
    expect(sinEspanol(textos)).toEqual([]);
  });
  it('período y país de producción', () => {
    const f = (o: any) => ({ harvest_precision: null, harvest_start: null, harvest_end: null, harvest_derived_start: null, harvest_derived_end: null, ...o });
    const notas = [periodoDeProduccion([f({ harvest_precision: 'DAY', harvest_start: '2026-01-01' }), f({ harvest_derived_start: '2025-01-01' })]), periodoDeProduccion([f({ harvest_precision: 'MONTH', harvest_start: '2026-01-01' })]),
      periodoDeProduccion([f({ harvest_precision: 'UNKNOWN' })]), periodoDeProduccion([])].flatMap((p) => [p.note, p.inherited_range?.note ?? '']).filter(Boolean);
    expect(sinEspanol([...notas, produccionDeContenido(base()).country.note])).toEqual([]);
  });
  it('el rechazo 422 por pérdida satelital sin acuse tiene traducción', () => {
    const fuente = readFileSync('../api/src/risk/risk-conclusion.ts', 'utf8');
    const msg = fuente.match(/'(Hay pérdida satelital detectada[^']*)'/)?.[1];
    expect(msg).toBeTruthy();
    expect(EN[msg!]).toMatch(/^Satellite loss/);
  });
  it('el pie de soporte y el origen numerado del comprador no quedan en español', () => {
    expect(translate('en', 'Si persiste, comparte este código con soporte: abc-1')).toBe('If it persists, share this code with support: abc-1');
    expect(translate('en', 'Origen n.º')).toBe('Origin');
  });
  it('en español no se toca nada y los datos se conservan', () => {
    expect(serverText('es', 'Sin entregas en el grafo.')).toBe('Sin entregas en el grafo.');
    expect(serverText('en', '2 mitigación(es) sin verificar.')).toBe('2 unverified mitigation(s).');
  });
});
