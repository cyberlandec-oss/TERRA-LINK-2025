# SAT-07 — Propuesta de criterio de cobertura y extensiones para Whisp (2026-12-18)

**Actualización 2026-12-18: el propietario eligió la OPCIÓN A.** Registrado en local (ENSAYO): criterio WHISP 1.0.0 (`EUFO_2020` + `GFC_TC_2020`, `period_from` 2020-12-31) y UNA extensión, `GFC_TC_2020` (Hansen GFC 2000-2024 v1.12, 180W-180E y 60S-80N, 30 m; fuente: <https://storage.googleapis.com/earthenginepartners-hansen/GFC-2024-v1.12/download.html>). **No se registró `EUFO_2020`** (la ficha del JRC GFC2020 v4 dice «global» pero no figura su límite sur ni la resolución) **ni `TMF`** (no figura extensión). Resultado sobre el análisis real de CAD-1027213440: cobertura calculada `NOT_COMPUTABLE` (`EUFO_2020` sin extensión; `GFC_TC_2020` con `PERIOD_NOT_COVERED`: el periodo publicado termina el 2024-12-31 y no alcanza la fecha del análisis). La propiedad `GFC_TC_2020` se asume derivada de Hansen: pendiente de confirmar en la documentación de Whisp. Texto original de la propuesta (histórico):

**PROPUESTA REVISABLE.** Pedida por el propietario tras el primer análisis real con la clave de plataforma. No acredita cobertura ni cumplimiento; no cambia `UNKNOWN` ni resultados históricos.

## 1. Qué hace falta (mecanismo ya implementado, SAT-07 F4)
- Una **extensión verificada por dataset** (`POST /platform/satellite/dataset-extents`: polígono GeoJSON, periodo, resolución, fuente oficial https y qué se verificó) y un **criterio** (`POST /platform/satellite/coverage-criteria`: datasets exigidos y fecha `period_from`).
- `computed_coverage = FULL` solo si **todos** los datasets exigidos tienen extensión y periodo verificados que contienen la geometría; un faltante da `PARTIAL`/`NOT_COMPUTABLE`.
- La extensión debe salir de la fuente oficial de cada dataset y la verifica una persona con criterio GIS: este documento **no** la inventa.

## 2. Datasets que Whisp devolvió (análisis real de CAD-1027213440, claves del resultado)
Cobertura de árbol/bosque: `GFC_TC_2020`, `EUFO_2020`, `ESA_TC_2020`, `ESRI_2024_TC`, `GFT_primary`, `GLAD_Primary`, `IFL_2020`, `Forest_FDaP`. Bosque húmedo tropical: `TMF_def_2000…2024`, `TMF_undist`, `TMF_plant`. Cultivos: `Cocoa_ETH`, `Cocoa_FDaP`, `Coffee_FDaP`, `Rubber_FDaP`. Riesgo agregado: `risk_acrop`, `risk_pcrop`, `risk_timber`. Auxiliares: `In_waterbody`, `Area`, `Centroid_*`.

## 3. Hallazgo que condiciona el criterio
- **`Cocoa_ETH` solo cubre Costa de Marfil y Ghana** ([Kalischek et al., Nature Food 2023](https://www.nature.com/articles/s43016-023-00751-8.pdf)). Para Ecuador **nunca** puede dar cobertura: exigirlo haría la cobertura calculada imposible para todo el cacao ecuatoriano. Debe quedar **fuera** del criterio (no aplicable), y declararlo así, sin presentarlo como «cubierto».
- Los mapas de cobertura forestal 2020 (JRC GFC2020 y capas base) son globales a 10 m según su ficha ([JRC GFC](https://forobs.jrc.ec.europa.eu/GFC)); falta confirmar en la fuente oficial extensión, versión y periodo exactos antes de registrar nada. No se encontró en la búsqueda la tabla oficial de datasets de Whisp con sus extensiones.

## 4. Criterio propuesto (para decidir)
| Opción | Datasets exigidos | Efecto |
| --- | --- | --- |
| **A (recomendada)** | Base de bosque 2020 (`EUFO_2020`, `GFC_TC_2020`) + pérdida/degradación 2021→presente que Whisp aporte para el país (`TMF_def_*` solo si su extensión pantropical cubre la parcela) | Cobertura `FULL` posible para Ecuador solo con extensiones verificadas; sin ellas, `NOT_COMPUTABLE` |
| B | Solo `EUFO_2020` | Más permisivo; omite la ventana posterior a 2020 |
| C | Mantener sin criterio | Cobertura `UNKNOWN` indefinida (hoy) |
`period_from`: **2020-12-31** (corte del Reglamento) en cualquiera de las opciones; es la fecha a confirmar por la persona competente.

## 5. Qué necesito del propietario para cerrar
1. Elegir opción A/B/C. 2. Que una persona con criterio GIS aporte o verifique, **dataset por dataset**, extensión, periodo y fuente oficial (ficha del JRC, UMD/GLAD, ESA, etc.). Con eso se registran las extensiones y el criterio con los endpoints existentes y se reevalúa la parcela.
3. La suficiencia sigue siendo **decisión humana** informada por el cálculo; ni `COVERED` ni conclusión regulatoria se fabrican.
