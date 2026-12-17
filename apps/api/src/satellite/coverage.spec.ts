import { computeCoverage, type ExtentInput } from './coverage';

// SAT-07 F4: el cálculo es una función pura. Lo que se prueba es la honestidad del resultado: sin base verificable NO se afirma nada.
describe('computeCoverage', () => {
  const crit = { version: '1.0.0', required_datasets: ['GFC', 'TMF'], period_from: '2020-12-31' };
  const ext = (id: string, over: Partial<ExtentInput> = {}): ExtentInput => ({ id, period_start: '2000-01-01', period_end: '2026-12-31', contains_geometry: true, ...over });
  const run = (extents: Record<string, ExtentInput | undefined>, keys = ['GFC_loss_year_2021', 'TMF_def_2022'], date: string | null = '2026-12-17') => computeCoverage({ criterion: crit, extents, indicatorKeys: keys, analysisDate: date });

  it('sin criterio: NOT_COMPUTABLE y sin base', () => {
    const r = computeCoverage({ criterion: null, extents: {}, indicatorKeys: ['GFC_x'], analysisDate: '2026-12-17' });
    expect(r).toMatchObject({ computed_coverage: 'NOT_COMPUTABLE', basis: null });
  });
  it('un dataset exigido sin extensión verificada: NOT_COMPUTABLE aunque el otro esté bien (no se afirma cobertura ni su ausencia)', () => {
    const r = run({ GFC: ext('e1') });
    expect(r.computed_coverage).toBe('NOT_COMPUTABLE');
    expect(r.basis).toBeNull();
    expect(r.datasets.find((d) => d.dataset_key === 'TMF')?.check).toBe('NO_EXTENT');
  });
  it('sin fecha de análisis: NOT_COMPUTABLE', () => {
    expect(run({ GFC: ext('e1'), TMF: ext('e2') }, undefined, null).computed_coverage).toBe('NOT_COMPUTABLE');
  });
  it('todo verificado y reportado: FULL con base trazable', () => {
    const r = run({ GFC: ext('e1'), TMF: ext('e2') });
    expect(r).toMatchObject({ computed_coverage: 'FULL' });
    expect(r.basis).toBe('criterio 1.0.0; extensiones e1,e2');
  });
  it('parcela fuera de una extensión: PARTIAL; fuera de todas: NONE', () => {
    expect(run({ GFC: ext('e1'), TMF: ext('e2', { contains_geometry: false }) }).computed_coverage).toBe('PARTIAL');
    expect(run({ GFC: ext('e1', { contains_geometry: false }), TMF: ext('e2', { contains_geometry: false }) }).computed_coverage).toBe('NONE');
  });
  it('periodo que no llega hasta el análisis o no empieza en el corte: no cuenta', () => {
    expect(run({ GFC: ext('e1', { period_end: '2025-12-31' }), TMF: ext('e2') }).datasets[0].check).toBe('PERIOD_NOT_COVERED');
    expect(run({ GFC: ext('e1', { period_start: '2021-06-01' }), TMF: ext('e2') }).datasets[0].check).toBe('PERIOD_NOT_COVERED');
  });
  it('dataset sin valores en la respuesta (o solo nulos): NOT_REPORTED, no cuenta como cubierto', () => {
    const r = run({ GFC: ext('e1'), TMF: ext('e2') }, ['GFC_loss_year_2021']);
    expect(r.computed_coverage).toBe('PARTIAL');
    expect(r.datasets.find((d) => d.dataset_key === 'TMF')?.check).toBe('NOT_REPORTED');
  });
});
