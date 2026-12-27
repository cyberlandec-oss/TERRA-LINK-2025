// Traducción al inglés de los textos que COMPONE EL SERVIDOR (requisitos del expediente, su guía, indicadores y vista compartida).
// Se traduce al mostrar: el contenido guardado, las huellas y las instantáneas siguen en español y no cambian.
// Los textos compuestos se traducen por fragmentos; los datos (códigos, cifras, motivos escritos por personas) se conservan.
// No es una traducción jurídica certificada. Las referencias «Fuente: docs/…» no se traducen.
import { EN } from './i18n-en';
import type { Locale } from './i18n';
import { SERVER_EXACT, SERVER_FRAGMENTS } from './i18n-en-servidor';

export function serverText(locale: Locale, es: string | null | undefined): string {
  if (!es) return es ?? '';
  if (locale !== 'en') return es;
  const exacto = SERVER_EXACT[es] ?? EN[es];
  if (exacto) return exacto;
  return SERVER_FRAGMENTS.reduce((t, [re, en]) => t.replace(re, en), es);
}
