# Plan de cierre del desarrollo (D-61) — 2026-12-29

## Alcance de esta etapa
Desarrollo y validación local de todas las funcionalidades y flujos de la documentación raíz y de sus actualizaciones.
Quedan fuera, para después de terminar y validar todo el sistema:
- teléfono físico;
- cooperativa piloto (RF-31);
- validación por un importador europeo;
- canales oficiales de terceros: GUIA (RF-37) y EUDR-IS (RF-38, retirado por D-58).

## Avance
| Medida | Valor | Nota |
|---|---|---|
| Conteo oficial histórico | 42/60 (70 %) | Cerrado el 2026-10-19; no se recalculó desde entonces. |
| Conteo oficial en el alcance D-61 | 42/57 (73,7 %) | Solo requisitos ya aceptados formalmente. |
| **Estimación en el alcance D-61** | **50/57 (≈ 88 %)** | Suma 8 requisitos cuya evidencia local ya existe y falta su contraste formal (C1). |

Requisitos con evidencia ya existente, a conciliar en C1:
| Requisito | Evidencia |
|---|---|
| RF-15 | P0-003 cerrada el 2026-10-17 |
| RF-17, RF-29 | despacho de EMB-2026-00001 el 2026-12-17; D4 (a) |
| RNF-02 | `d34a-despacho.int-spec.ts` |
| RF-22 | paquete DD exportado el 2026-12-28 |
| RF-28 | Whisp real el 2026-12-28; A4 |
| RF-36 | lista legal propia, A2/D-58 |
| RF-46 | P1-015 DONE_LOCAL el 2026-12-16 |

Requisitos que aún necesitan desarrollo o validación local (7): RF-07, RF-23, RF-24, RNF-04, RNF-09, RNF-05 y RNF-06.

## Próximas entregas, en orden
- **C1. Conciliación formal de requisitos.**
  - Contrastar uno a uno los 8 requisitos con evidencia contra sus criterios literales.
  - Cerrar lo que cumpla; lo que no, abrirlo como tarea concreta.
  - Actualizar `docs/24`, el backlog y el conteo oficial.
- **C2. Campo sin conexión en el navegador.** Cubre RF-07, RF-23, RF-24, RNF-04 y RNF-09.
  - Ensayo automatizado de la PWA del productor: 7 días simulados sin red, interrupción real en mitad de la sincronización, conflictos visibles, ubicación emulada, 390 px y zoom 200 %.
  - Cerrar P0-023 y P0-024 en el alcance D-61.
- **C3. Rendimiento (RNF-05).**
  - Proponer presupuestos p95 por operación.
  - Generar un conjunto sintético de volumen piloto en una base aparte (`*_test`).
  - Ejecutar una prueba de carga local y registrar sus resultados.
- **C4. Recuperación (RNF-06).**
  - Proponer RPO/RTO.
  - Medir el respaldo y la restauración con el volumen sintético de C3, en una base aparte.
  - No se toca la base de desarrollo.
- **C5. Recorrido integral de todos los flujos por rol.** Prueba E2E de regresión:
  - productor, entrega, recepción, calidad, lote y proceso;
  - riesgo, mitigación, satélite y lista legal;
  - expediente DD, paquete y GeoJSON;
  - embarque, despacho, traspaso y portal del comprador.

  Contrastar cada paso con `docs/14` (workflows por rol). Lo que falle se corrige en esta misma entrega.
- **C6. Cierre del desarrollo.**
  - Una sola `npm run validate`, despliegue local y demostración.
  - Conteo final y documento de estado listo para la etapa de pruebas externas.

## Resultado (2026-12-29)

C1–C6 están **completados**. La validación única sobre `5c430e9` quedó APROBADA, con despliegue local y comprobación en vivo.

**Conteo: 55/57 (96,5 %).** Para llegar a 57/57 faltan tres decisiones del propietario:
- adoptar los objetivos de p95;
- adoptar el RPO/RTO;
- resolver H-C2-1 (cifrado de la cola de la PWA).

El detalle está en el bloque C1–C6 de `docs/23`.

**D-62 (2026-12-29):** el propietario adoptó las tres decisiones y se implementó el cifrado. Validación aprobada sobre `d123e74`. **57/57.**
