# SAT-07 — Evaluación de suficiencia de evidencia satelital (diseño, 2026-12-16)

> **Actualización 2026-12-16 (F1-F3 implementadas, ver docs/23):** el catálogo publicado es **1.0.1** (no 1.1.0, nombre que usa la vinculación de perfiles) y la regla `SATELLITE_COVERAGE_UNKNOWN` da **`NOT_EVALUABLE`** (no `HIT`) cuando falta cobertura conocida y suficiente, para no cambiar el resultado técnico de quien no adoptó. Donde este texto diga 1.1.0 o HIT, rige esta nota.

**DISEÑO PROPUESTO. NO IMPLEMENTADO. NO ADOPTADO.** Parte de la auditoría SAT-06 (fase 1, solo lectura). No cambia datos ni código; no acredita
cumplimiento EUDR. Valida cada punto con el propietario antes de implementar.

## 1. Problema que resuelve (hallazgos de SAT-06)
1. `COVERED` no es alcanzable con Whisp: el adaptador solo produce `PARTIAL`/`UNKNOWN` (`whisp.ts:315`); solo la fixture sintética produce `COVERED` (`provider.ts:140`).
2. `DEFORESTATION_ANALYSIS` exige `COVERED` del proveedor `SELECTED`, no sintético y no de ensayo (`requirements.ts:435`, `inputs.ts:47`). Es una decisión interna (AJ-08), no una exigencia normativa.
3. La regla de riesgo `SATELLITE_COVERAGE_UNKNOWN` lleva `depends_on: 'D-09 parte B'` y `risk.ts:161` la fuerza a `NOT_EVALUABLE` sin mirar datos, aunque D-09.B se adoptó en local.
4. Los 254 campos de Whisp son áreas por dataset: un `0` no distingue «sin evento» de «sin dato». No hay máscara de validez, extensión, periodo ni resolución por dataset.
5. El adaptador busca `unavailable_datasets` y `risk_inputs_unavailable`, que el OpenAPI 2.3.1 no publica ni la respuesta real trae.

## 2. Principio rector: cuatro conceptos separados
| Concepto | Quién lo produce | Dónde vive | Puede cambiar |
|---|---|---|---|
| Cobertura **declarada** | El proveedor | `satellite_results.coverage_status` (sin tocar) | Nunca: `UNKNOWN` sigue siendo `UNKNOWN` |
| Cobertura **calculada** | Terra Link, solo con datos verificables y versionados | Nueva tabla (§3) | Con una evaluación nueva |
| **Suficiencia** de evidencia | Una persona autorizada, con motivo | Nueva tabla (§3) | Con un registro nuevo enlazado; el anterior se conserva |
| **Riesgo** de deforestación | Reglas del catálogo | `risk_evaluations` | Con una reevaluación |

No se convierte `UNKNOWN` en `COVERED`, no se toma un HTTP 200 como cobertura, la ausencia de alertas no es ausencia de deforestación y la superficie de la parcela no es superficie observada.

## 3. Modelo de datos (migración aditiva `0085`)
`satellite_evidence_assessments` — un registro por resultado y evaluación, inmutable:
- `id`, `organization_id`, `result_id` → `satellite_results`, `plot_version_id`, `geometry_hash` (resultado aplicable solo a esa versión).
- `declared_coverage` (copia del valor del proveedor al evaluar), `computed_coverage` (`FULL`/`PARTIAL`/`NONE`/`NOT_COMPUTABLE`) y `computed_basis` (referencia a la versión de la tabla de extensiones, §4).
- `sufficiency` (`SUFFICIENT`/`INSUFFICIENT`/`NOT_ASSESSED`), `reason` (obligatorio, 3–500), `assessed_by`, `assessed_at`, `rules_version`.
- `supersedes_id` (corrección = registro nuevo enlazado), `operation_id` (idempotencia).
- Restricciones: `SUFFICIENT` exige `reason` y `assessed_by`; trigger de inmutabilidad como en `access_grant_terminos_inmutables`; sin borrado.
- Vigencia: un resultado nuevo o una geometría nueva dejan la evaluación `STALE` (se calcula en lectura, no se sobrescribe).

## 4. Cobertura calculada: tabla versionada de extensiones
`satellite_dataset_extents` (catálogo de sistema versionado): por dataset de Whisp, **extensión espacial publicada, periodo cubierto, resolución y fuente documental**. Sin ninguna fila inventada: cada dato lleva su fuente y quién lo verificó. Mientras un dataset no tenga fila verificada, su aporte es `NOT_COMPUTABLE`.
- **Bloqueo explícito**: la tabla debe poblarla el especialista GIS con las fuentes oficiales de cada dataset; este diseño no la rellena.
- `computed_coverage = FULL` solo si **todos** los datasets que el criterio exige tienen extensión y periodo verificados que contienen la geometría. Ante un solo faltante: `PARTIAL` o `NOT_COMPUTABLE`.

## 5. Quién decide y con qué control
- Permiso nuevo `satellite:assess_evidence` (propuesta: Responsable EUDR y Administrador de organización; el auditor lee).
- Separación de funciones: quien **encarga** el análisis no es quien **declara suficiente** la evidencia (mismo patrón que subir ≠ revisar documentos).
- La suficiencia es una decisión humana con motivo; el cálculo del §4 la **informa**, no la sustituye. No es una conclusión regulatoria (D-07.6 sigue separado).

## 6. Cambios en el expediente y el riesgo
1. `DEFORESTATION_ANALYSIS` pasa a leer la suficiencia vigente: `MET` solo si **cada versión de parcela de origen** tiene resultado operativo del proveedor `SELECTED` (no sintético, no ensayo) **y** una evaluación `SUFFICIENT` vigente. El detalle muestra cobertura declarada, calculada y la razón. Ya no depende de `coverage_status = COVERED`.
2. Se mantiene todo lo que hoy impide `MET`: ensayo, sintético, otro proveedor, geometría sin versión.
3. Instantánea: nueva clave de contenido solo si hay evaluaciones (mismo mecanismo que `organization_documents`): las instantáneas históricas no cambian y su hash tampoco.
4. Catálogo de riesgo **1.1.0** (migración aparte): `SATELLITE_COVERAGE_UNKNOWN` deja de tener `depends_on` y se evalúa con cobertura declarada/calculada y suficiencia. **Sigue sin severidad** y sin efecto de bloqueo hasta que D-07 lo decida; la versión 1.0.0 se conserva y cada organización decide adoptar 1.1.0 (publicar ≠ adoptar).
5. `GEOLOCATION_PROFILE` (D-05.B) queda como está: depende de interpretación jurídica.

## 7. Adaptador y multiproveedor
- Whisp: dejar de buscar claves que el contrato no publica; registrar `process_status_messages` y los campos que el servicio sí declare. No se cambia `UNKNOWN` por nada.
- Mantener el puerto `SatelliteProvider` (S1 §40/§103). Siguiente adaptador propuesto: **GFW** (segundo, según `P0-028-SATELITE.md`); **JRC** como capa de referencia. Cada uno entra con su ficha (licencia, coste, límites, datos que salen del equipo, D-14) y **sin** llamadas reales hasta su propia decisión.
- Consolidación: varios resultados sobre la misma `plot_version_id` y `geometry_hash`; la evaluación de suficiencia puede citar más de uno. Ningún proveedor «gana» por defecto.

## 8. API y pantallas
- `GET /plots/{id}/satellite/evidence-assessments`, `POST /satellite/results/{resultId}/evidence-assessments` (idempotente), correcciones por registro nuevo.
- Parcela: bloque «Suficiencia de la evidencia» con las cuatro dimensiones separadas, advertencias («sin alertas ≠ sin deforestación»), historial y quién decidió.
- Expediente: el detalle del requisito explica qué falta y quién puede resolverlo.

## 9. Pruebas de aceptación (todas contra PostgreSQL real)
`UNKNOWN` se conserva tras evaluar; `COVERED` no se fabrica; suficiencia exige motivo y persona; mismo usuario que encargó no puede declararla; geometría nueva deja la evaluación `STALE`; ensayo y sintético no cuentan; instantáneas históricas con el mismo hash; adopción de 1.1.0 opcional por organización; tenant aislado; OpenAPI regenerada; E2E de navegador de punta a punta.

## 10. Decisiones que necesito del propietario
1. ¿Suficiencia **humana con cálculo informativo** (recomendado) o puramente calculada cuando haya extensiones verificadas?
2. ¿Quién es el responsable de poblar y verificar `satellite_dataset_extents` (especialista GIS)? Sin esto, `computed_coverage` queda `NOT_COMPUTABLE`.
3. ¿Se publica el catálogo 1.1.0 con la regla satelital evaluable y sin severidad?
4. ¿GFW como segundo adaptador ahora o después de SAT-07?

## 11. Fases
F1 migración `0085` + API + pruebas · F2 requisito del expediente y catálogo 1.1.0 · F3 pantallas + E2E · F4 tabla de extensiones y cálculo · F5 adaptador GFW. Cada fase es una entrega verificable; `npm run validate` una vez por candidato.

## 12. Qué no hace este diseño
No conforma EUDR, no concluye regulatoriamente, no aprueba expedientes, no habilita llamadas externas nuevas, no toca resultados históricos y no sustituye la revisión del especialista GIS.
