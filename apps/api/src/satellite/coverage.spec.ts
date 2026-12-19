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

  // SAT-08 D6 (criterio ESTRICTO): un dataset de CAMBIO debe llegar hasta la fecha del análisis; uno de LÍNEA BASE basta que contenga la fecha de corte.
  describe('roles de dataset (criterio estricto)', () => {
    const critRoles = { version: '1.0.0', required_datasets: ['HANSEN', 'JRC'], period_from: '2020-12-31', dataset_roles: { JRC: 'BASELINE' as const } };
    const hansen = (end: string) => ({ id: 'h', period_start: '2001-01-01', period_end: end, contains_geometry: true });
    const jrc = { id: 'j', period_start: '2020-01-01', period_end: '2020-12-31', contains_geometry: true };
    const run2 = (hEnd: string, date = '2026-12-18') => computeCoverage({ criterion: critRoles, extents: { HANSEN: hansen(hEnd), JRC: jrc }, indicatorKeys: ['HANSEN', 'JRC'], analysisDate: date });

    it('Hansen termina en 2024 y el análisis es de 2026 → PARCIAL: la línea base basta, el cambio no llega a la fecha', () => {
      const r = run2('2024-12-31');
      expect(r.computed_coverage).toBe('PARTIAL');
      expect(r.datasets).toEqual([{ dataset_key: 'HANSEN', role: 'CHANGE', check: 'PERIOD_NOT_COVERED', extent_id: 'h' }, { dataset_key: 'JRC', role: 'BASELINE', check: 'OK', extent_id: 'j' }]);
      expect(r.reason).toMatch(/HANSEN: PERIOD_NOT_COVERED/);
    });
    it('al registrar un dato de cambio que llega a la fecha del análisis → FULL (sin tocar el criterio)', () => {
      expect(run2('2026-12-31').computed_coverage).toBe('FULL');
    });
    it('la línea base que no contiene la fecha de corte no cuenta; sin rol declarado todos son CAMBIO (criterios anteriores intactos)', () => {
      const r = computeCoverage({ criterion: critRoles, extents: { HANSEN: hansen('2026-12-31'), JRC: { ...jrc, period_end: '2020-06-30' } }, indicatorKeys: ['HANSEN', 'JRC'], analysisDate: '2026-12-18' });
      expect(r.datasets.find((d) => d.dataset_key === 'JRC')?.check).toBe('PERIOD_NOT_COVERED');
      const sinRoles = computeCoverage({ criterion: { ...critRoles, dataset_roles: undefined }, extents: { HANSEN: hansen('2026-12-31'), JRC: jrc }, indicatorKeys: ['HANSEN', 'JRC'], analysisDate: '2026-12-18' });
      expect(sinRoles.datasets.every((d) => d.role === 'CHANGE')).toBe(true);
      expect(sinRoles.computed_coverage).toBe('PARTIAL');
    });
  });
});
