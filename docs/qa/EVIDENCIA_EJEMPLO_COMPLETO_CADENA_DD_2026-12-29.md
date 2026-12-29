# Ejemplo completo de la cadena con debida diligencia — DEMO «Cooperativa Río Verde» (2026-12-29)

**Pedido del propietario:** analizar todas las parcelas de ejemplo; llenar todos los datos y documentos que pide el sistema (ficticios), cada rol con los
suyos; recorrer la cadena completa —acopio con peso de llegada, estado húmedo o seco, humedad y secado— hasta el comprador europeo, y mostrar
con evidencia el expediente de diligencia aprobado o no.

**Qué es y qué no es.** Es una demostración LOCAL sobre datos DEMO. **Los documentos, el perfil jurídico 9.0.0 y las personas son ficticios**; todo
documento lleva la marca «EJEMPLO — DOCUMENTO FICTICIO». **El análisis satelital es REAL** (Whisp, 254 indicadores por parcela). READY y
«aprobado» son preparación INTERNA; el paquete DD y el GeoJSON son lo que el importador usa para **su** DDS en TRACES: **Terra Link no presentó
ninguna DDS** (`submission: NOT_SUBMITTED`). Nada de esto acredita conformidad EUDR real.

Scripts reproducibles: `e2e/review/ejemplo-completo/` (fases 1–8, por la API real con la cuenta DEMO de cada rol; idempotentes por fase).
Capturas: `docs/qa/capturas/ejemplo-completo/`. Registros completos: `validation-results/ejemplo-completo/` (no versionado).

## Resultado

| Lote | Contenido | Expediente | Resultado |
|---|---|---|---|
| **A · LOT-2026-00009** | 786,1 kg de cacao seco: 2.041,7 kg en baba de 5 productores, fermentado y secado por la cooperativa | DD-2026-00003 | **READY 16/16 → APROBADO → paquete DD + GeoJSON → embarque EMB-2026-00003 DESPACHADO a Hamburgo**; el comprador lo ve |
| **B · LOT-2026-00007** | 608,5 kg de cacao entregado ya seco por 4 productores | DD-2026-00004 | **BLOQUEADO — NO APTO** (riesgo NO despreciable: 3 parcelas registradas solo como punto, sin superficie); retirado del embarque; el comprador lo ve como no apto |

## Recorrido por rol (todo por la API real; ningún requisito forzado)

| # | Rol (cuenta DEMO) | Qué hizo |
|---|---|---|
| 1 | Administración (`admin.cooperativa`) | Completó el alta de DEMO-RV-006; asignó productores al técnico; subió RUC, SURO, Agrocalidad, IESS y cumplimiento tributario de la organización |
| 2 | Técnico de campo (`tecnico1.cooperativa`) | Creó DEMO-PAR-008, -009 y -010 y levantó el polígono de DEMO-PAR-003, -004, -006, -008, -009 y -010; subió tenencia, registro ambiental, uso de suelo, constancia laboral, no afectación a territorios, BPA y foto de campo de sus parcelas |
| 3 | Supervisor (`supervisor.cooperativa`) | Completó datos de productores (documento, teléfono, dirección: ficticios); subió cédula (copia escaneada en PDF), RUC/RISE y declaración juramentada de cada productor, y los documentos de parcela sin técnico asignado |
| 4 | Responsable EUDR (`eudr.cooperativa`) | Encargó los 13 análisis satelitales REALES; aceptó los 112 documentos (otra persona que quien los subió); evaluó la legalidad de las 13 parcelas (9/9 obligaciones con su evidencia) |
| 5 | Operador de recepción (`recepcion.acopio`) | Registró 9 entregas con su parcela de origen; pesó a la llegada; anotó estado (en baba/seco), humedad, fermentación e impurezas; subió guía de remisión y liquidación de compra; formó los lotes |
| 6 | Calidad (`calidad.acopio`) | Registró el resultado y LIBERÓ cada recepción con sus límites declarados |
| 7 | Administración | Fermentación (2.041,7 → 1.755,9 kg; escurrido 285,8 kg) y secado (1.755,9 → 786,1 kg; merma 969,8 kg; **rendimiento 38,5 % sobre baba; humedad final 7,0 %BH**); valoró la suficiencia satelital; comprador, embarque, documentos de exportación, despacho y concesiones |
| 8 | Responsable EUDR | Revisión y conclusión humana del riesgo; expediente, instantánea, revisión y aprobación; paquete DD y GeoJSON |
| 9 | Auditor (`auditor.cooperativa`) | Consulta de solo lectura del expediente |
| 10 | Comprador europeo (`comprador.importador`, Chocolates Europa) | Ve el expediente aprobado (instantánea 4, READY, 16/16, huella), los 6 polígonos/puntos, 10 soportes, el embarque con 6 documentos de exportación (la factura, con precios, exige un término propio) y el expediente del lote B como no apto |

## Análisis satelital REAL (Whisp, FOREST_COVER) — 13 parcelas de 9 productores

| Parcela | Productor | Geometría | Área Whisp (ha) | Indicadores | Riesgo cacao (Whisp) | Pérdida >2020 | Alertas RADD >2020 | Pérdida ≤2020 (ha) | Cobertura arbórea 2020 (ha) |
|---|---|---|---|---|---|---|---|---|---|
| CAD-1228171304 | DEMO-RV-001 | Polígono | 0.62 | 254 | low | 0 | 0 | 0.000 | 0.005 |
| DEMO-PAR-001 | DEMO-RV-001 | Polígono | 1.77 | 254 | low | 0 | 0 | 0.000 | 1.110 |
| DEMO-PAR-002 | DEMO-RV-002 | Punto (1,2 ha declaradas) | — | 254 | low | 0 | 0 | 0.000 | 0.000 |
| DEMO-PAR-003 | DEMO-RV-003 | Polígono | 2.33 | 254 | low | 0 | 0 | 0.000 | 2.326 |
| DEMO-PAR-004 | DEMO-RV-004 | Polígono | 4.82 | 254 | low | 0 | 0 | 0.000 | 4.731 |
| DEMO-PAR-005 | DEMO-RV-005 | Polígono | 0.79 | 254 | low | 0 | 0 | 0.244 | 0.195 |
| DEMO-PAR-006 | DEMO-RV-001 | Polígono | 1.17 | 254 | low | 0 | 0 | 0.000 | 0.234 |
| DEMO-PAR-008 | DEMO-RV-008 | Polígono | 1.93 | 254 | low | 0 | 0 | 0.000 | 1.576 |
| DEMO-PAR-009 | DEMO-RV-009 | Polígono | 1.55 | 254 | **more_info_needed** | 0 | 0 | 0.000 | 0.929 |
| DEMO-PAR-010 | DEMO-RV-006 | Polígono | 2.13 | 254 | low | 0 | 0 | 0.000 | 0.589 |
| PWA-DEMO-062002 | DEMO-RV-010 | Punto (sin superficie) | — | 254 | low | 0 | 0 | 0.000 | 0.000 |
| PWA-DEMO-081266 | DEMO-RV-010 | Punto (sin superficie) | — | 254 | low | 0 | 0 | 0.000 | 0.000 |
| PWA-DEMO-838208 | DEMO-RV-010 | Punto (sin superficie) | — | 254 | low | 0 | 0 | 0.000 | 0.000 |

Todas en Manabí. Los indicadores son **datos del proveedor**; la suficiencia de esa evidencia la decidió **otra persona** (administración) que quien
encargó el análisis: SUFICIENTE en polígonos y en DEMO-PAR-002 (punto de menos de 4 ha), INSUFICIENTE en los 3 puntos sin superficie.
Los polígonos nuevos son ficticios, dibujados en zona agrícola; no corresponden a fincas verificadas. DEMO-RV-007 (inactivo) se conservó sin cambios.

## Cadena física (fase 3)

| Entrega | Productor | Estado a la llegada | Declarado (kg) | Báscula (kg) | Humedad | Fermentación | Impurezas | Lote |
|---|---|---|---|---|---|---|---|---|
| ENT-2026-00007 | DEMO-RV-001 | En baba (húmedo) | 440 | 436,5 | 58,4 % | — | — | A |
| ENT-2026-00008 | DEMO-RV-002 | En baba | 310 | 310 | 57,1 % | — | — | A |
| ENT-2026-00009 | DEMO-RV-003 | En baba | 380 | 377,2 | 59,0 % | — | — | A |
| ENT-2026-00010 | DEMO-RV-004 | En baba | 650 | 648 | 56,8 % | — | — | A |
| ENT-2026-00011 | DEMO-RV-005 | En baba | 270 | 270 | 58,0 % | — | — | A |
| ENT-2026-00012 | DEMO-RV-006 | Seco | 180 | 179,4 | 7,4 % | 78 % | 0,8 % | B |
| ENT-2026-00013 | DEMO-RV-008 | Seco | 160 | 160 | 7,1 % | 81 % | 0,6 % | B |
| ENT-2026-00014 | DEMO-RV-009 | Seco | 120 | 119,1 | 7,8 % | 74 % | 1,1 % | B |
| ENT-2026-00015 | DEMO-RV-010 | Seco | 150 | 150 | 7,0 % | 80 % | 0,7 % | B |

Cada entrega: origen por parcela con su cantidad, período de cosecha, guía de remisión y liquidación de compra (PDF ficticios, aceptados), y
liberación de calidad. Lotes intermedios: LOT-2026-00006 (baba) → LOT-2026-00008 (fermentado) → LOT-2026-00009 (seco).

## Documentos (144 ficticios, cada uno con la marca visible)

Organización (5) · por productor: cédula, RUC/RISE y declaración juramentada · por parcela (13): tenencia, registro ambiental, uso de suelo e
intersección, constancia laboral, no afectación a territorios, foto de campo, y BPA en 3 parcelas · por entrega (9): guía de remisión y
liquidación · embarque: factura, lista de empaque, fitosanitario, certificado de origen, DAE, B/L y certificado de calidad (7 en el embarque
cancelado y 7 en el definitivo). Todos pasaron el antimalware y fueron **aceptados por otra persona** que quien los subió.

## Correspondencia con la debida diligencia EUDR (Reglamento UE 2023/1115)

| Obligación | Dónde lo cumple la plataforma en este ejemplo | Requisito del expediente |
|---|---|---|
| Art. 9.1 a, b, f y g: producto, cantidad, proveedores y clientes | Lote con producto y kg por ledger; entregas por productor; comprador Chocolates Europa (DE) | SUBJECT_QUANTITY, QUANTITIES_CONSISTENT, SHIPMENT_LINK |
| Art. 9.1 d: geolocalización de todas las parcelas | 6 parcelas del lote A con geometría vigente (5 polígonos y 1 punto de menos de 4 ha); GeoJSON para TRACES | ORIGIN_DECLARED, GEOMETRY_TECHNICAL, GEOLOCATION_PROFILE |
| Art. 9.1 c y e: país y fecha o período de producción | Período de cosecha por entrega; país EC declarado por parcela | ORIGIN_DECLARED (período y país en la instantánea) |
| Art. 9.1 h: libre de deforestación | Análisis REAL de Whisp por parcela, valorado como suficiente por otra persona | DEFORESTATION_ANALYSIS |
| Art. 9.1 i: producción legal | Evaluación legal 9/9 por parcela con evidencia propia (perfil jurídico **ficticio** 9.0.0) | LEGAL_PROFILE |
| Art. 10: evaluación del riesgo | Evaluación por reglas (catálogo vinculado al perfil) y revisión y conclusión **humanas**; carencias resueltas por persona con documento | RISK_* , REGULATORY_CONCLUSION |
| Art. 11: mitigación | Mitigaciones verificadas por otra persona (no hubo abiertas en este ejemplo) | MITIGATIONS_VERIFIED |
| Art. 12: registro y conservación | Instantáneas inmutables con huella; correcciones como registros nuevos; historial de reservas, concesiones y valoraciones | huella `91bba310…` (instantánea 4) |
| Art. 4 y 33: la DDS | **La presenta el operador de la UE** con el paquete y el GeoJSON; Terra Link no presenta | `submission: NOT_SUBMITTED` |

## Controles de la plataforma que se activaron (y que son parte de la evidencia)

1. Las evidencias del productor deben ser PDF; una imagen solo se admite como «Fotografía de campo» → la cédula se subió como copia escaneada en PDF.
2. El operador de recepción puede subir soportes, pero vincularlos exige consultar documentos → los vinculó la administración.
3. Quien encargó el análisis satelital no puede declarar suficiente su evidencia (separación de funciones).
4. Recibir el análisis no basta: falta la valoración humana de suficiencia; con cobertura del proveedor UNKNOWN el riesgo queda «no evaluable».
5. Puntos sin superficie: perfil de geolocalización no evaluable → lote B bloqueado.
6. Un ítem con historial de reservas no se borra: hubo que cancelar el embarque mixto con motivo y rehacerlo.
7. La compuerta de despacho exige un paquete aprobado para cada lote del embarque.
8. Cambiar el embarque desactualiza la evaluación de riesgo: hubo que reevaluar y concluir de nuevo antes de aprobar.
9. Tras el despacho (existencia 0 kg) no se puede aprobar una nueva instantánea: el paquete despachado (instantánea 4) queda como evidencia de lo enviado.

## Correcciones hechas durante el ejemplo (con su historial)

- La primera conclusión de riesgo de la fase 4 resolvió carencias como «no aplica» de forma genérica; se sustituyó por conclusiones con carencias
  **evaluadas por persona y documento** (las anteriores quedan en el historial).
- La valoración satelital de DEMO-PAR-002 decía «polígono completo» siendo un punto; se corrigió con un registro nuevo que sustituye al anterior (fase 7).
- La evaluación legal de las 13 parcelas se registró dos veces por un reintento del script; vale la vigente y la anterior queda en el historial.

## Observaciones de producto (pendientes, no corregidas en este trabajo)

- **O-1** Tras el despacho, la cabecera del expediente muestra el estado de la última instantánea («Bloqueada») aunque el lote salió con la
  instantánea 4 aprobada; convendría distinguir «despachado con instantánea N aprobada».
- **O-2** En la vista del comprador, los requisitos aparecen con su código y estado en inglés (`SUBJECT_QUANTITY`, `MET`); deberían mostrarse en
  español con su etiqueta (`Cantidad del sujeto con unidad`, «Cumple»).
- **O-3** Los polígonos no pueden registrarse por API con el método «GPS_POLYGON» (aún no disponible, P0-008); se usaron coordenadas manuales.

## Límites

Datos DEMO y documentos ficticios; perfil jurídico, catálogo y configuración de geolocalización **ficticios** (`dd-configuracion-ficticia.mjs`);
polígonos dibujados, no levantados en campo. El resultado satelital es real pero es dato del proveedor. Sin presentación de DDS, sin Android
real, sin producción. No se ejecutó `npm run validate`: no hubo cambios de código del producto (solo scripts de demostración y documentación).
