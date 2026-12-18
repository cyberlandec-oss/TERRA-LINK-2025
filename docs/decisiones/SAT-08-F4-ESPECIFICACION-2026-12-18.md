# SAT-08 F4 — Análisis de parcelas con ráster abierto propio (TL_RASTER): especificación para aprobación

Fecha: 2026-12-18 · Estado: **PROPUESTA — nada de esto está implementado ni aprobado** · Alcance: **Ecuador continental**.
Parte de `docs/decisiones/SAT-08-ANALISIS-RASTER-ABIERTO-LATAM-2026-12-18.md` (§6, decisiones abiertas) y de las apreciaciones del propietario del 2026-12-18.
F1 (esquema y proveedor), F2 (analizador aislado) y F3 (12 teselas Hansen y JRC registradas) están validadas en local. F4 conecta el analizador con las parcelas y con el expediente.

## 1. Resultado esperado
Un usuario autorizado de una organización pide el análisis de ráster de una parcela suya y obtiene un **resultado versionado, inmutable y reproducible**: píxeles y hectáreas de pérdida de cobertura arbórea por año, sobre la línea base de bosque 2020 declarada, con los parámetros usados, las teselas (con SHA-256) y los límites. Es una **señal para revisión**, no una conclusión de deforestación ni de cumplimiento. El productor sigue capturando parcelas **sin conexión**: el análisis ocurre en el servidor tras sincronizar; el dispositivo no descarga ráster ni calcula.

## 2. Decisiones propuestas (el propietario las aprueba o ajusta)

| # | Decisión | Propuesta | Motivo |
|---|---|---|---|
| D1 | Definición de bosque 2020 | Umbrales **FAO como parámetros declarados** (>0,5 ha, >5 m, >10 % de cobertura; el EUDR dice «más de»). Se reporta siempre la **fracción continua** de bosque por píxel de pérdida y, aparte, la cifra con un **umbral de fracción** explícito (valor inicial propuesto 0,5). Todos los parámetros se guardan en el resultado. | El ráster (JRC GFC2020 V4, binario, 10 m) **no verifica** 0,5 ha ni 5 m ni la exclusión de plantaciones agrícolas y sistemas agroforestales. Un cacaotal con sombra puede figurar como «bosque 2020». El resultado se rotula **aproximación para revisión**. |
| D2 | Regla de borde | **`fraction`** (ponderación por área exacta) por defecto; `all_touched` se reporta como **cota precautoria** («pérdida que toca la parcela»); `center` solo como respaldo declarado cuando la ventana supera el límite de `fraction` (250 000 píxeles). | En parcelas de 1–2 ha un píxel de diferencia con `center` es 5–9 % del área. `all_touched` infla. |
| D3 | Parcela de punto | **`point_buffer`** etiquetado: radio `r = √(A/π)` con el área declarada (1,5 ha → 69 m); sin área declarada, **113 m** (tope de 4 ha, único tamaño en que el EUDR admite un punto). El resultado lleva `geometry_mode`, `buffer_radius_m` y `buffer_basis` (`DECLARED_AREA` \| `MAX_4_HA`). El buffer **no se guarda como geometría de la parcela**. | Sin esto se deja sin análisis a los productores más pequeños. El punto puede no ser el centro de la parcela: un resultado limpio significa «sin pérdida detectada alrededor del punto», nunca «sin pérdida». Parcela >4 ha con solo un punto → no analizable. |
| D4 | Proveedores | **No** quitar el índice «un solo SELECTED». Añadir `role` (`PRIMARY` \| `CROSS_CHECK`) y exigir **un SELECTED por rol**. Whisp = `PRIMARY` (sin cambio de comportamiento); `TL_RASTER` = `CROSS_CHECK`. | Cinco consultas asumen un único SELECTED (`dd/dd.ts:182,194`; `satellite/satellite.ts:167,205,658`). Con `role` solo necesitan filtrar `PRIMARY`. El segundo proveedor sirve para contrastar, no para sustituir. |
| D5 | Alcance geográfico | **Ecuador continental.** Una parcela fuera de la envolvente continental devuelve `OUT_OF_SCOPE` (no un error técnico). Galápagos: teselas `100W`/`090W` ya registradas, **sin habilitar** hasta nueva decisión. | Decisión del propietario: solo continental por ahora. |
| D6 | Cobertura | `TL_RASTER` tiene su **propio criterio** (versión nueva, adopción por el propietario). Las extensiones se registran con la envolvente **leída de los archivos** (F3). No se reutiliza el criterio de Whisp 1.0.0 (distintas versiones de dataset: JRC V4 frente a `EUFO_2020`). | `COVERED` solo con evidencia verificable; `UNKNOWN` sigue siendo desconocido. |

## 3. Diseño
1. **Migración aditiva `0092`**: columna `satellite_providers.role` (por defecto `PRIMARY`; sin tocar Whisp); índice único parcial pasa a `(role) WHERE selection_status='SELECTED'`. Tabla **append-only** `satellite_raster_analyses` (tenant, parcela, versión de geometría, `geometry_mode`, buffer, regla de borde, parámetros de bosque, años, producto/teselas y SHA-256 usados, resultado JSON, límites, hash del resultado, `supersedes_id`, `operation_id`). Triggers append-only y RLS por tenant como el resto de tablas operativas.
2. **API**: `POST /organizations/:org/plots/:plot/raster-analyses` (idempotente por `operation_id`) y `GET` de lectura. Autorización en backend por usuario, organización, acción y recurso; la parcela se resuelve en el servidor (el UUID no concede acceso). Permiso nuevo o reutilizado del módulo satelital, a decidir al implementar.
3. **Cliente y analizador**: `analyzeRaster` ya existe. Se añade resolución de teselas (producto vigente + envolvente) desde `satellite_raster_*`, nunca desde la petición; el analizador recibe solo referencias relativas.
4. **Expediente de debida diligencia**: el resultado entra como evidencia `CROSS_CHECK`, con sus límites y sin texto de cumplimiento. Si hay resultado de Whisp, se muestran ambos y se **señalan discrepancias**, sin zanjarlas automáticamente.
5. **Web**: sección en el detalle de la parcela (español, error con recuperación): parámetros usados, cifras, etiqueta de punto/buffer, aviso de agroforestería y botón de re-análisis (genera registro nuevo relacionado al anterior).
6. **Offline/sincronización**: sin cambios en el móvil. El análisis se encola tras sincronizar la parcela.

## 4. Pruebas de aceptación
- Unitarias del analizador: modos de geometría, buffer por área declarada y por tope de 4 ha, `OUT_OF_SCOPE`, parámetros versionados.
- Integración: aislamiento entre organizaciones (otra org → 403/404), idempotencia, append-only, corrección por registro nuevo, `role` (Whisp sigue `PRIMARY`; `TL_RASTER` `CROSS_CHECK`), regresión de las cinco consultas.
- E2E: flujo web de análisis de una parcela con datos ficticios; comprobación con las teselas reales registradas.
- `npm run validate` una vez sobre el SHA congelado; reconstrucción única; verificación en despliegue.

## 5. Riesgos y límites
- Pérdida de cobertura arbórea ≠ deforestación (incluye cosecha, fuego, poda de sombra). Línea base ≠ bosque legal. Un resultado sin pérdida no prueba ausencia de deforestación ni cumplimiento.
- Precisión: píxel de 30 m con parcelas de 1–2 ha; el buffer de punto añade incertidumbre de ubicación.
- No sustituye la decisión regulatoria ni la presentación DDS. `READY` y `EXPORTED` conservan su significado.
- Hansen se descarga como `lossyear`; si se quisiera filtrar por densidad de copa (`treecover2000`) hay que descargar esa capa (no autorizado aún).

## 6. Pendiente de aprobación del propietario
D1–D6 tal como están redactadas (o con ajustes), el valor inicial del umbral de fracción (0,5) y si el permiso de análisis reutiliza el actual del módulo satelital. Hasta entonces no se implementa nada de F4.
