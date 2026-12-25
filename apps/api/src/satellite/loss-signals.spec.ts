import { decideLossSignal } from './loss-signals';

const P = { plot_code: 'P', plot_version_id: 'v' };
const raster = (loss: number, onForest: number | null, bound = loss, onForestBound = onForest) => ({ loss_ha: loss, upper_bound_ha: bound, on_forest_ha: onForest, on_forest_upper_bound_ha: onForestBound });

describe('señal de pérdida satelital', () => {
  it('sin pérdida en ninguna fuente no hay señal (tampoco con pérdida anterior a 2021)', () => {
    expect(decideLossSignal(P, { GFC_loss_year_2020: 1, GFC_loss_year_2022: 0 }, raster(0, 0), 'CONSISTENT')).toBeNull();
    expect(decideLossSignal(P, null, null, null)).toBeNull();
  });
  it('distingue bosque 2020, fuera de bosque y sin dato de bosque', () => {
    expect(decideLossSignal(P, null, raster(1, 0.5), null)!.level).toBe('ON_BASELINE_FOREST');
    expect(decideLossSignal(P, { GFC_loss_year_2022: '0.83' }, raster(0.86, 0), 'CONSISTENT')).toMatchObject({ level: 'OUTSIDE_BASELINE_FOREST', primary_loss_present: true });
    expect(decideLossSignal(P, { GFC_loss_year_2022: 0.83 }, null, null)!.level).toBe('FOREST_OVERLAP_UNKNOWN');
  });
  it('la cota precautoria sola también cuenta', () => expect(decideLossSignal(P, null, raster(0, 0, 0.3, 0.2), null)!.level).toBe('ON_BASELINE_FOREST'));
});
