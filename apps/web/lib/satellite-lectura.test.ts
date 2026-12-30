import { describe, expect, it } from 'vitest';
import { LECTURA, lecturaClara } from './satellite-lectura';
import { EN } from './i18n-en';
import type { Job } from './satellite';

const base = (over: Partial<Job> = {}, indicators: Record<string, unknown> | null = null, synthetic = false): Job => ({
  id: 'j', subject: { plot_version_id: 'v', geometry_hash: 'h', geometry_type: 'POLYGON' }, applies_to_current_version: true, is_ensayo: false,
  provider: { code: 'WHISP', kind: 'REAL', adapter_contract_version: '1' }, operation: 'FOREST_COVER', period: { start: null, end: null },
  status: 'COMPLETED', outcome: 'RESULT_AVAILABLE', outcome_note: '', attempts: 1, error_code: null, requested_at: '', finished_at: '',
  result: { is_synthetic: synthetic, synthetic_warning: null, provenance: { provider_code: 'WHISP', dataset: null, dataset_version: null, analysis_date: null, resolution_m: null, method: null },
    coverage: { status: 'COVERED', note: '' }, confidence: null, confidence_note: null, limitations: '', indicators, raw_evidence: null, conclusion: 'NOT_EVALUATED', conclusion_note: '' },
  ...over,
});

describe('A4 lectura clara del análisis satelital', () => {
  it('sin análisis, en curso, fallido: nunca favorable', () => {
    expect(lecturaClara(null).title).toBe('Sin analizar');
    expect(lecturaClara(base({ status: 'RUNNING', result: null })).tone).toBe('process');
    expect(lecturaClara(base({ status: 'FAILED', result: null })).tone).toBe('blocked');
  });
  it('el indicador del proveedor se muestra como dato del proveedor', () => {
    const bajo = lecturaClara(base({}, { risk_pcrop: 'low' }));
    expect(bajo.tone).toBe('valid');
    expect(bajo.text).toMatch(/no prueba por sí solo la ausencia de deforestación/);
    expect(lecturaClara(base({}, { risk_pcrop: 'high' })).tone).toBe('blocked');
    expect(lecturaClara(base({}, { risk_pcrop: 'more_info_needed' })).text).toMatch(/No es un resultado favorable/);
    expect(lecturaClara(base({}, {})).title).toBe('Resultado disponible');
  });
  it('un ensayo o un resultado de otro polígono nunca se leen como bajo', () => {
    expect(lecturaClara(base({ is_ensayo: true }, { risk_pcrop: 'low' })).title).toBe('Resultado de ensayo');
    expect(lecturaClara(base({}, { risk_pcrop: 'low' }, true)).title).toBe('Resultado de ensayo');
    expect(lecturaClara(base({ applies_to_current_version: false }, { risk_pcrop: 'low' })).title).toBe('Resultado de un polígono anterior');
  });
  it('cada texto tiene su traducción al inglés', () => {
    expect(Object.values(LECTURA).flat().filter((x) => !(x in EN))).toEqual([]);
  });
});
