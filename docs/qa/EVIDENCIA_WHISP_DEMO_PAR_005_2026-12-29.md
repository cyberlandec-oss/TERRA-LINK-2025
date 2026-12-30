# Análisis satelital REAL (Whisp) de una parcela ya registrada — DEMO-PAR-005 — 2026-12-29

## Qué se hizo
- El propietario pidió comprobar que el análisis satelital es real con cualquier parcela ya ingresada, sin crear otro recorrido.
- Se eligió **DEMO-PAR-005**:
  - productor DEMO-RV-005, organización DEMO Río Verde;
  - polígono de 0,787 ha en Manabí;
  - nunca se había analizado.
- El responsable EUDR encargó el análisis por la vía normal del producto: `POST /plots/:id/satellite/analyses`, operación `FOREST_COVER`, la única que declara Whisp.
- La API y el worker se encendieron con `SATELLITE_LIVE_CALLS=enabled` **solo durante este análisis** y se apagaron después; quedó comprobado que ningún proceso conserva el interruptor.
- Whisp es el proveedor seleccionado (D-09).

## Resultado

| Dato | Valor |
|---|---|
| Trabajo | `6aaeffbe-…`, encargado 15:45:19, terminado 15:45:28 |
| Estado | COMPLETED · RESULT_AVAILABLE |
| Tipo de consulta | Consulta real (`is_synthetic=false`), alcance OPERATIONAL (no es ensayo) |
| Método | Whisp API 2.3.1, openforis-whisp 3.0.0a25 |
| Indicadores recibidos | 254 |

Lectura de los indicadores principales:
- **Riesgo para cacao:** `risk_pcrop = low`. También `risk_acrop = low` y `risk_timber = low`.
- **Después de 2020:** pérdida de bosque, alertas RADD, GLAD-S2 y DIST, todas en 0.
- **Indicadores Ind_04, Ind_09 e Ind_10** (perturbación, cobertura arbórea y agricultura después de 2020): «no».
- **Antecedente anterior a 2020:** pérdida GFC en 2009 de 0,244 (`GFC_loss_before_2020`). Cobertura arbórea GFC 2020 de 0,195 y «otro uso del suelo» 2020 de 0,566 (`Ind_12` = sí).
- **Cobertura:** el proveedor no la declara, así que se conserva como desconocida. Tampoco declara confianza.

La pantalla de la parcela muestra «Resultado disponible · El proveedor indica riesgo bajo», con fuente, método, fechas, versión geométrica, huella y límites. La conclusión queda NOT_EVALUATED: es un dato del proveedor, no una conclusión.

## Límites
- DEMO-PAR-005 es una parcela **sintética** del DEMO. Las coordenadas son reales sobre el terreno, pero no corresponden a una finca verificada.
- El resultado describe ese polígono según los conjuntos de datos de Whisp. No prueba la ausencia de deforestación ni la conformidad EUDR.
