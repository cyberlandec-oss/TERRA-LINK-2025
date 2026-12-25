import { Kysely, sql } from 'kysely';

// SAT-07 F5: el registro documenta lo que el adaptador de GFW ofrece y lo que NO está verificado. El proveedor sigue `PROPOSED`: no se selecciona, no se activa, no recibe
// ninguna geometría. Solo se precisa su ficha (operaciones que el adaptador declara, cobertura real del dataset usado y límites del contrato leído el 2026-12-16).
const ANTES = {
  coverage: 'Datos y alertas de pérdida de cobertura (GLAD, RADD) por área de interés',
  limits: 'Cupo por clave; la clave caduca al año',
  source: 'S1 §40; docs/15 (POR_VERIFICAR); términos oficiales consultados 2026-10-14',
};
const DESPUES = {
  coverage: 'Dataset usado por el adaptador: umd_tree_cover_loss (pérdida anual de cobertura arbórea, 30 m, cobertura global de tierra excluida la Antártida, actualización anual). No declara cobertura por consulta: siempre UNKNOWN.',
  limits: 'Adaptador de DESARROLLO sin llamadas reales. Sin verificar: nombres de campo del SQL (confirmar con /fields), forma de las filas, límites numéricos, errores 401/403/429 y términos de uso (no leídos). Clave anual; con lista de dominios exige la cabecera Origin. Datos CC BY 4.0: atribución obligatoria.',
  source: 'S1 §40; docs/15 (POR_VERIFICAR); términos oficiales consultados 2026-10-14; contrato Data API leído 2026-12-16 (docs/decisiones/SAT-07-F5-CONTRATO-GFW-DATA-API.md)',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`UPDATE satellite_providers SET supported_operations = ARRAY['HISTORICAL_ANALYSIS']::text[], coverage_note = ${DESPUES.coverage}, limits_note = ${DESPUES.limits}, source = ${DESPUES.source}
            WHERE code = 'GFW' AND selection_status = 'PROPOSED'`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`UPDATE satellite_providers SET supported_operations = ARRAY[]::text[], coverage_note = ${ANTES.coverage}, limits_note = ${ANTES.limits}, source = ${ANTES.source} WHERE code = 'GFW' AND selection_status = 'PROPOSED'`.execute(db);
}
