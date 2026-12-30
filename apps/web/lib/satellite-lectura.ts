import type { Tone } from './ui';
import type { Job } from './satellite';

// A4 · Lectura CLARA del último análisis satelital de una parcela, en una frase. No interpreta más de lo que el proveedor dice:
// muestra su propio indicador (para cacao, `risk_pcrop` de Whisp) y recuerda que no es una conclusión. Un error, un ensayo o un
// resultado de otra versión geométrica nunca se presentan como favorables.

export interface Lectura { tone: Tone; title: string; text: string; vars?: Record<string, string | number> }

/** Textos fuente (español). Cada uno tiene su traducción en `i18n-en-satelite.ts`. */
export const LECTURA = {
  SIN: ['Sin analizar', 'Esta parcela todavía no tiene análisis satelital. Pulsa «Analizar» para encargarlo.'],
  CURSO: ['Análisis en curso', 'El proveedor está procesando la parcela. La pantalla se actualiza sola.'],
  FALLO: ['El análisis no se completó', 'No hay resultado: la parcela sigue sin evaluar. Puedes volver a analizarla.'],
  CANCELADO: ['Análisis cancelado', 'No hay resultado: la parcela sigue sin evaluar.'],
  ENSAYO: ['Resultado de ensayo', 'Es un resultado inventado para probar el recorrido: no observa la parcela y no cuenta para nada.'],
  VERSION: ['Resultado de un polígono anterior', 'La parcela cambió de polígono después del análisis: vuelve a analizarla.'],
  BAJO: ['El proveedor indica riesgo bajo', '{p} indica riesgo bajo para cacao (risk_pcrop = low). Es un dato del proveedor: no prueba por sí solo la ausencia de deforestación ni es una conclusión.'],
  ALTO: ['El proveedor indica riesgo alto: revisar', '{p} indica riesgo alto para cacao (risk_pcrop = high). Requiere revisión humana y evidencia de campo; no es una conclusión automática.'],
  INFO: ['El proveedor no tiene información suficiente', '{p} devolvió «more_info_needed»: falta evidencia. No es un resultado favorable.'],
  OTRO: ['Resultado disponible', 'Hay un resultado de {p}. Revisa los valores del proveedor en el detalle; no es una conclusión.'],
} as const;

const l = (k: keyof typeof LECTURA, tone: Tone, vars?: Record<string, string | number>): Lectura => ({ tone, title: LECTURA[k][0], text: LECTURA[k][1], vars });

export function lecturaClara(j: Job | null | undefined): Lectura {
  if (!j) return l('SIN', 'neutral');
  if (j.status === 'REQUESTED' || j.status === 'RUNNING') return l('CURSO', 'process');
  if (j.status === 'FAILED') return l('FALLO', 'blocked');
  if (j.status === 'CANCELLED' || !j.result) return l('CANCELADO', 'neutral');
  if (j.is_ensayo || j.result.is_synthetic) return l('ENSAYO', 'review');
  if (!j.applies_to_current_version) return l('VERSION', 'review');
  const p = j.result.provenance.provider_code;
  const riesgo = String(j.result.indicators?.risk_pcrop ?? '').toLowerCase();
  if (riesgo === 'low') return l('BAJO', 'valid', { p });
  if (riesgo === 'high') return l('ALTO', 'blocked', { p });
  if (riesgo === 'more_info_needed') return l('INFO', 'review', { p });
  return l('OTRO', 'neutral', { p });
}
