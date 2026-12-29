# C3 y C4 · Rendimiento (RNF-05) y recuperación (RNF-06) medidos con el volumen del piloto — 2026-12-29 (alcance D-61)

## Entorno (declarado, no representativo de operación)
- Equipo de desarrollo (contenedor), con cliente y servidor en la misma máquina.
- Base aparte `terra_link_carga_test` y bucket `terra-link-carga`. La API compilada corre en el puerto 4200.
- **No se tocó** la base de desarrollo, el DEMO ni sus volúmenes.
- Conjunto **SINTÉTICO** generado por la API real con el **tope** de escala de S1 §98 (`scripts/carga-entorno-piloto.mjs preparar`, 24 s):
  - 50 productores y 100 parcelas (50 polígonos y 50 puntos);
  - 150 entregas recibidas, 3 lotes y 1 centro;
  - 20 evaluaciones GIS, 1 expediente DD y 1 documento;
  - en total 183 tablas y ~43 700 filas.

## C3 · RNF-05 rendimiento
Herramienta: `scripts/carga-piloto.mjs` (ya comprobada, 15/15). 60 s por corrida, 5 s de calentamiento y timeout de 10 s. Se corrió con 1 y con 10 usuarios simultáneos. La administración ejecutó las operaciones de lectura y el técnico la descarga del dataset de campo.

| Operación | p95 con 1 usuario (ms) | p95 con 10 usuarios (ms) | Fallos | Objetivo **propuesto** p95 (ms) |
|---|---:|---:|---:|---:|
| Listar productores | 8 | 18 | 0 | 800 |
| Listar parcelas | 8 | 19 | 0 | 800 |
| Listar lotes | 27 | 69 | 0 | 800 |
| Exportar GeoJSON de una versión | 10 | 25 | 0 | 1 500 |
| Consultar evaluaciones GIS | 12 | 32 | 0 | 1 000 |
| Abrir expediente DD | 99 | 250 | 0 | 1 500 |
| Descargar documento | 16 | 41 | 0 | 2 000 |
| Descarga del dataset de campo (`sync/pull`) | 20 | 43 | 0 | 3 000 |

- **Total:** 50 958 peticiones, todas satisfactorias.
- La herramienta solo compara con los objetivos que recibe como entrada. **No es una aceptación.**
- **No medido:**
  - inicio de sesión (tiene límite de frecuencia a propósito);
  - escrituras: `sync/push`, importación y generación de paquetes. Están cubiertas en funcionamiento por las pruebas, pero no con carga.

## C4 · RNF-06 recuperación
Script: `scripts/recuperacion-ensayo.mjs`. Hace dos corridas. La primera expuso un error del propio script de verificación (contaba solo la primera página del listado); se corrigió y se repitió.

| Fase | ms |
|---|---:|
| 1 Pausar escrituras | 21 |
| 2a Volcar la base (`pg_dump -Fc`, 2,4 MB) | 574 |
| 2b Volcar objetos (S3 a disco, con sha256) | 36 |
| 3 Estado capturado (conteos, migraciones, inventario) | 170 |
| 5 Fallo simulado | 3 |
| 6a Restaurar la base (`pg_restore` en una base nueva) | 2 268 |
| 6b Restaurar objetos | 10 |
| 7 Levantar la API contra la copia | 1 016 |
| **RTO técnico (del fallo al servicio en pie)** | **3 297** |

**RPO observado.**
- Después del respaldo se escribieron 5 productores. La copia no los tiene: hay 55 en lugar de 60.
- Coincide con el modelo de respaldo puntual: se pierde lo escrito entre el último respaldo y el fallo.
- Las capturas de campo aún no enviadas **no** se pierden, porque siguen en el teléfono (C2).

**Coherencia y operación de la copia.**
- Las 183 tablas tienen las mismas filas que el estado capturado.
- Están las 100 migraciones y 0 restricciones sin validar.
- La identidad del productor se descifra en la API.
- El documento se descarga (200) con la misma huella y los objetos coinciden 1/1.
- El expediente DD abre y la copia **acepta escrituras**.

## Objetivos propuestos, para adopción del propietario
| Objetivo | Propuesta | Medido aquí |
|---|---|---|
| p95 por operación con 10 usuarios simultáneos | Tabla de C3, con tasa de error ≤ 1 % | Cumple con margen amplio |
| RPO | ≤ 24 h, con respaldo diario programado. Lo no sincronizado queda en el teléfono | Modelo comprobado |
| RTO | ≤ 4 h. Incluye detectar el fallo y disponer del servidor; la restauración técnica es una parte menor | 3,3 s técnicos |

## Estado
- RNF-05 y RNF-06 quedan **MEDIDOS con el volumen del piloto**.
- Su **aceptación** requiere que el propietario adopte los objetivos (docs/17 §2–3). Con eso pasan a DEMOSTRADO y el conteo llega a 57/57.
- La medición en el alojamiento real de operación pertenece a la etapa posterior (D-61).
