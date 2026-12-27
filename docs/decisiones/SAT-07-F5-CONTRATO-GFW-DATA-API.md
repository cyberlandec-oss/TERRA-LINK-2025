# SAT-07 F5 — Contrato de la Data API de Global Forest Watch (leído 2026-12-16)

**ADAPTADOR DE DESARROLLO. NO SELECCIONADO. SIN LLAMADAS REALES.** GFW sigue `PROPOSED` en `satellite_providers`. Seleccionarlo, aceptar sus términos, obtener una clave y
activar `SATELLITE_LIVE_CALLS` son decisiones del propietario (D-09, D-14) que **no están tomadas**. Esto documenta qué se verificó para escribir `apps/api/src/satellite/gfw.ts`
y qué NO; no acredita cobertura, conformidad EUDR ni uso real.

## Fuente leída
`https://data-api.globalforestwatch.org/openapi.json` (leída completa el 2026-12-16) y los metadatos de `/dataset/umd_tree_cover_loss` y `/dataset/gfw_integrated_alerts`.
La guía para desarrolladores (`globalforestwatch.org/help/developers/guides`) redirige a `globalnaturewatch.org` y no devolvió texto útil: **no se leyeron los términos de uso**.

## Verificado y usado por el adaptador
| Tema | Contrato |
|---|---|
| Consulta | `POST /dataset/{dataset}/{version}/query/json`, cuerpo `QueryRequestIn` = `{ geometry: {type, coordinates}, sql }` (`sql` obligatorio, sin propiedades adicionales) |
| Versión | `latest` es válida; el 200 no informa qué versión resolvió |
| Autenticación | Cabecera `x-api-key`. Una clave con lista de dominios exige además una cabecera `origin` que coincida; sin lista, nivel de límite más bajo |
| Modo | Síncrono (200 directo). Existe `query/batch` asíncrono, no usado |
| Sobre | `{ data, status }`; el adaptador exige solo que `data` sea una lista y conserva cada fila **sin interpretar** |
| Dataset | `umd_tree_cover_loss`: 30 m, tierra global (excluida la Antártida y otras islas árticas), actualización anual, licencia CC BY 4.0, cita Hansen et al. 2013 (Science 342) |
| Errores | `422` con `HTTPValidationError` (`detail`) |

## NO verificado (el adaptador no lo supone)
- **Nombres de campo del SQL** (`umd_tree_cover_loss__year`, `area__ha`, `umd_tree_cover_density_2000__threshold`): provienen del conocimiento previo del equipo, no de este contrato. Deben confirmarse con `GET /dataset/umd_tree_cover_loss/latest/fields` antes del primer uso real; un 422 se trata como error del proveedor y no se interpreta.
- Forma de cada fila de `data`, límites numéricos de uso, forma de los errores `401`/`403`/`429`, términos de uso y condiciones comerciales.
- Inicio temporal del dataset y su vigencia por país: no figuran como campos de metadatos.

## Decisiones de diseño del adaptador
1. `coverageStatus` es **siempre `UNKNOWN`**: GFW no declara cobertura. Una lista vacía de filas no es «sin deforestación».
2. La fecha del análisis es la de la **consulta** (la respuesta no trae fecha) y así se rotula en `method`; `datasetVersion` queda nulo.
3. Solo polígonos (el contrato exige Polygon o MultiPolygon para el geostore); un punto no se envía. Solo `HISTORICAL_ANALYSIS`.
4. Consulta síncrona sin identificador reanudable: si se pierde la respuesta el envío es **incierto** y no se reenvía solo (mismo criterio que Whisp).
5. CC BY 4.0: la atribución viaja en `limitations` del resultado.
6. Hereda la defensa de salida, el interruptor `liveCalls` y la lista blanca de hosts de Whisp; la clave nunca va en la URL ni en los errores.

## Antes de un primer uso real (checklist del propietario)
1. Decidir la selección de GFW y leer/aceptar sus términos de uso y atribución (D-09, D-14).
2. Obtener una clave (`POST /auth/apikey`, vigencia por defecto de un año) y registrarla por la vía de credenciales; si lleva dominios, configurar `origin`.
3. Confirmar los campos del SQL con `/fields` y, si difieren, publicar una versión corregida del adaptador.
4. Definir en SAT-07 F4 las extensiones verificadas y el criterio de cobertura de `umd_tree_cover_loss` (`dataset_key` = prefijo de sus campos).
5. Activar `SATELLITE_LIVE_CALLS` solo con autorización expresa.
