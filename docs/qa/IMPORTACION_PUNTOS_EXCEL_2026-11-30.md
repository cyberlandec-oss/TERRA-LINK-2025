# Importación de puntos desde CSV de Excel (≤ 4 ha) — 2026-11-30

## Solicitud

El propietario cargó una hoja de campo exportada por Excel («Datos prueba.csv»: `Nro.;X;Y;Z`, 144 filas) y la plataforma respondió «No se pudo leer el archivo de parcelas». Requisito: aceptar el archivo **sin modificarlo**, registrar un punto X/Y por parcela (parcelas de hasta 4 ha; más de 4 ha exige polígono) y detectar el separador `;` o `,`.

## Diagnóstico del archivo (sin modificarlo)

| Hallazgo | Efecto previo |
| --- | --- |
| Codificación Windows-1252 (CSV de Excel en español); `#¡VALOR!` contiene el byte `0xA1` | El lector exigía UTF-8 estricto → `FILE_NOT_READABLE` al identificar |
| X contiene latitud (≈ 0,08) e Y longitud (≈ -78,7) | Con la asociación por nombre, puntos fuera de Ecuador |
| Longitudes con puntos de miles y decimal perdido (`-78.774.396`, `-7.877.373.219`, `-788.296.104`) | `COORDINATE_NOT_NUMERIC` |
| Filas 29 y 44 con `#¡VALOR!`; Z = altitud en m (`S/D` = sin dato), no código postal; sin columna de superficie | Sin coordenada que importar; umbral de 4 ha no comprobable |

## Cambios

- **Lector** (`infra/plot-imports/reader.py`): CSV en UTF-8 o, si no lo es, Windows-1252, informado en la capa (`encoding`). Separador `;`, tabulador, `|` o `,` detectado por consistencia de columnas en todas las filas (`delimiter`, `delimiter_detected`), en lugar del detector heurístico anterior. Coordenadas: decimal con punto o coma; agrupación de miles estándar; **decimal perdido** solo si hay ámbito geográfico y **una única** posición decimal lo sitúa dentro de él (aviso `COORDINATE_DECIMAL_REINTERPRETED`); varias → `COORDINATE_DECIMAL_AMBIGUOUS`; ninguna → `COORDINATE_FORMAT_UNRECOGNIZED`. Celda `#…` → `SPREADSHEET_ERROR_VALUE`; vacía → `COORDINATE_MISSING`. Columnas X/Y invertidas → error `XY_SWAPPED` (no se corrige solo). Sin ámbito, no se adivina.
- **API**: el ámbito (`region: 'EC'`) lo fija el servidor según el país de la organización; se descarta el valor enviado por el cliente. Sin aviso genérico `GEOMETRY_REQUIRED` cuando el lector ya indicó la causa concreta. Sin cambios de esquema ni OpenAPI (319 rutas, sin diferencias).
- **Web**: sugerencia de columnas por nombres habituales sin tildes/mayúsculas/signos (`Nro.`, `lat`, `lon`, `este`, `norte`…); modalidad de punto cuando hay X/Y; codificación y separador detectados visibles; botón «Intercambiar X e Y y revisar»; aviso del número de filas con decimal reinterpretado; textos de error en español; regla visible «hasta 4 ha basta un punto; más de 4 ha se exige el perímetro».
- Se mantiene: original exacto conservado con SHA-256, vista previa sin persistencia, confirmación atómica (una fila con error bloquea el lote), idempotencia y autorización.

## Pruebas ejecutadas

| Comprobación | Resultado |
| --- | --- |
| Réplica local del archivo del propietario (cp1252, en carpeta temporal, no versionada) con lector nuevo | Lectura correcta; `;` detectado; X/Y directas: 142 `XY_SWAPPED` + 2 `SPREADSHEET_ERROR_VALUE`; intercambiadas: 142 puntos (todos con decimal reinterpretado, longitudes -78,83 a -78,33) + 2 errores |
| `reader_test.py` en imagen reconstruida (red deshabilitada, solo lectura) | **17/17** (11 previas + 6 nuevas) |
| `pruebas-importacion-parcelas/generar.py` (carpeta montada solo lectura) | **24/24** |
| `npm.cmd test -w apps/api -- --runInBand test/plot-file-imports.int-spec.ts` | **11/11** (10 previas + 1 nueva) |
| Typecheck API/web, ESLint de archivos cambiados, `npm run openapi -w apps/api` | Aprobados; OpenAPI sin diferencias |
| Chromium: `importar-puntos-excel`, `importar-archivos-coordenadas`, `importar-parcelas`, `importar-parcelas-productor` | Primera corrida: **49/51**; 2 fallos por el texto anterior del aviso de punto, que se cambió a propósito (`importar-parcelas`, `importar-parcelas-productor`). Se actualizaron esas expectativas y docs/UX_UI.md; repetición de los 3 archivos afectados: **3/3** |

Datos de las pruebas versionadas: sintéticos. Las coordenadas del archivo del propietario no se incorporan al repositorio.

## Despliegue local comprobado

`node scripts/desplegar.mjs` aprobado (ejecutado dos veces; la segunda, involuntaria, reconstruyó el mismo árbol sin migraciones nuevas y todos los servicios quedaron sanos): `/version` = **`a99013f+sucio`** (cambios sin commit), esquema 0080, `/health/ready` ok, web 200. El bundle web servido contiene «Intercambiar X e Y». Desde el contenedor de la API, el lector desplegado procesó la réplica del archivo del propietario: Windows-1252, `;` detectado, **142 puntos** y 2 filas `SPREADSHEET_ERROR_VALUE`. Misma base de copia local; sin borrados ni cuentas nuevas.

## Límites y decisiones pendientes

- Las filas `#¡VALOR!` siguen bloqueando el lote completo (confirmación atómica vigente). Importar solo las filas válidas con exclusión explícita y auditada es una decisión de producto pendiente.
- El umbral de 4 ha requiere superficie declarada: el importador aún no asocia una columna de superficie. Un punto sin superficie queda como «superficie desconocida» en el perfil geográfico; no se presume ≤ 4 ha.
- Detección de X/Y invertidas solo en modalidad de punto y CRS geográfico, con ámbito Ecuador. Sin `npm run validate` sobre commit limpio: no se asigna DONE_LOCAL.
