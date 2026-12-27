import { decideComparison } from './raster-analysis';

// SAT-08 F4: el contraste con el proveedor principal es una ALERTA por presencia/ausencia en el mismo periodo, nunca un veredicto ni una comparación de magnitudes.
describe('decideComparison', () => {
  const ok = { status: 'COMPLETED', geometry_mode: 'POLYGON', from_year: 2021, loss_ha_from_year: 0.8, upper_bound_ha: 1.1 };
  const whisp = (ind: Record<string, unknown>) => ({ provider: 'WHISP', indicators: ind });

  it('discrepancia: uno detecta pérdida 2021–2024 y el otro no → REVIEW (en los dos sentidos)', () => {
    expect(decideComparison(ok, whisp({ GFC_loss_year_2021: 0, GFC_loss_year_2022: 0, GFC_loss_year_2023: 0, GFC_loss_year_2024: 0 }))).toMatchObject({ status: 'REVIEW', primary_loss_present: false, raster_loss_present: true });
    expect(decideComparison({ ...ok, loss_ha_from_year: 0, upper_bound_ha: 0 }, whisp({ GFC_loss_year_2022: 0.4 }))).toMatchObject({ status: 'REVIEW', primary_loss_present: true, raster_loss_present: false });
  });

  it('coinciden en presencia o en ausencia → CONSISTENT, sin afirmar que no hay deforestación', () => {
    expect(decideComparison(ok, whisp({ GFC_loss_year_2023: 2 })).status).toBe('CONSISTENT');
    const none = decideComparison({ ...ok, loss_ha_from_year: 0, upper_bound_ha: 0 }, whisp({ GFC_loss_year_2021: 0 }));
    expect(none.status).toBe('CONSISTENT');
    expect(none.reason).toMatch(/no prueba ausencia/);
  });

  it('la cota precautoria cuenta como señal propia: pérdida solo en all_touched y el principal la ve → CONSISTENT', () => {
    expect(decideComparison({ ...ok, loss_ha_from_year: 0, upper_bound_ha: 0.3 }, whisp({ GFC_loss_year_2021: 0.2 })).status).toBe('CONSISTENT');
  });

  it('solo se comparan los años del periodo: una pérdida anterior al corte del principal no cuenta', () => {
    expect(decideComparison({ ...ok, from_year: 2022 }, whisp({ GFC_loss_year_2021: 5, GFC_loss_year_2022: 0, GFC_loss_year_2023: 0 }))).toMatchObject({ status: 'REVIEW', primary_loss_present: false });
  });

  it('no comparable: sin análisis completo, con buffer de punto, sin resultado real del principal o sin pérdida por año', () => {
    expect(decideComparison({ ...ok, status: 'NOT_ANALYZABLE', from_year: null }, whisp({}))).toMatchObject({ status: 'NOT_COMPARABLE' });
    expect(decideComparison({ ...ok, geometry_mode: 'POINT_BUFFER' }, whisp({ GFC_loss_year_2021: 1 }))).toMatchObject({ status: 'NOT_COMPARABLE', reason: expect.stringMatching(/no son la misma superficie/) });
    expect(decideComparison(ok, null)).toMatchObject({ status: 'NOT_COMPARABLE', reason: expect.stringMatching(/proveedor principal/) });
    expect(decideComparison(ok, whisp({ GFC_loss_year_2021: null }))).toMatchObject({ status: 'NOT_COMPARABLE' });
    expect(decideComparison(ok, whisp({ GFC_loss_year_2021: 'no numérico' }))).toMatchObject({ status: 'NOT_COMPARABLE' });
  });

  it('declara su base: presencia/ausencia, magnitudes no comparadas', () => {
    expect(decideComparison(ok, null).basis).toMatch(/no se comparan magnitudes/);
  });

  it('muestra lo que informó el principal año por año (solo presencia), también cuando la comparación no procede', () => {
    const r = decideComparison(ok, { provider: 'WHISP', indicators: { GFC_loss_year_2021: 0, GFC_loss_year_2022: 0.4, GFC_loss_year_2023: null }, analysis_date: '2026-12-19' });
    expect(r.primary_years).toEqual([{ year: 2021, loss_present: false }, { year: 2022, loss_present: true }, { year: 2023, loss_present: null }, { year: 2024, loss_present: null }]);
    expect(r.primary_analysis_date).toBe('2026-12-19');
    const punto = decideComparison({ ...ok, geometry_mode: 'POINT_BUFFER' }, { provider: 'WHISP', indicators: { GFC_loss_year_2021: 1 }, analysis_date: '2026-12-19' });
    expect(punto.status).toBe('NOT_COMPARABLE');
    expect(punto.primary_years[0]).toEqual({ year: 2021, loss_present: true });
    expect(decideComparison(ok, null).primary_years).toEqual([]);
  });
});
