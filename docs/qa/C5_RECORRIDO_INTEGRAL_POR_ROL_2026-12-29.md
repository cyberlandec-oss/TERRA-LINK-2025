# C5 · Recorrido integral de los flujos por rol, contrastado con docs/14 — 2026-12-29 (alcance D-61)

## Qué se hizo
- Nueva prueba de navegador **hermética**: `e2e/tests/recorrido-integral-roles.spec.ts`.
  - Usa la base `terra_link_e2e` y una organización sintética propia.
  - Tiene **un usuario por rol** de la matriz de docs/14 y un destinatario externo en otra organización.
- Es la versión automatizada del recorrido de revisión `e2e/review/cadena-integral-web.mjs`, que escribe en el DEMO.
- Así el DEMO **no** se modifica.
- Cada paso hace la acción con el rol que le asigna docs/14 y comprueba también la **frontera** del rol: el caso prohibido devuelve 403, junto al caso permitido.

## Resultado

**8/8 aprobadas** (`npx playwright test recorrido-integral-roles`, 21 s).

| Workflow de docs/14 | Rol que actúa (UI) | Caso prohibido comprobado |
|---|---|---|
| 2 Campo | TÉCNICO asignado: crea la parcela y su polígono (revisión antes de guardar, versión 1) | El destinatario externo no lee la parcela |
| 1 Asociación (validar) | ADMINISTRACIÓN: evaluación GIS técnica, con la salvedad «no es conformidad EUDR», y la procedencia visible | — |
| 3 Acopio | ADMINISTRACIÓN: entrega con parcela de origen y aviso de alcance | CALIDAD no confirma recepciones (403) |
| 3 Acopio | RECEPCIÓN: centro, peso, revisar y luego confirmar; la calidad queda «Pendiente de evaluación» | — |
| 3 Acopio | CALIDAD: muestra, resultado y liberación, con límites declarados | — |
| 4 Proceso | GERENCIA: forma el lote | GERENCIA no gestiona procesos (403) |
| 4 Proceso | TRAZABILIDAD: fermentación 480 = 450 + 30 (93,75 %); la salida enlaza a la entrada; el inventario concilia | — |
| 5 EUDR | RESPONSABLE EUDR: evaluación sin conclusión regulatoria, mitigación desde una causa, expediente e instantánea; el **paquete queda bloqueado** por su compuerta | GERENCIA no evalúa riesgo (403) |
| 6 Exportación | EXPORTACIÓN: comprador, embarque, lote y reserva de 450 kg; **despacho bloqueado** con comprobaciones que bloquean | CALIDAD no crea embarques (403) |
| 7 Auditoría | AUDITORÍA: reconstruye salida, entrada, entrega y parcela sin botones operativos | AUDITORÍA no forma lotes (403) |
| Portal del comprador | DESTINATARIO externo: sin concesión no ve nada; con concesión LOT de 24 h ve la proyección sin identidad ni geometría | El acceso directo al lote sigue en 403 |

## Cómo quedan cubiertos los tramos que este recorrido no repite

Ya tenían su propia prueba E2E o de integración, aprobada en A5 y que vuelve a ejecutarse en la validación única de C6:

| Tramo | Prueba |
|---|---|
| Productor y PWA, incluido sin señal | `app-productor`, `mi-finca`, `mi-ubicacion`, `campo-ensayo-sin-senal` (C2) |
| Importaciones (workflow 1) | `importar-*` |
| Satélite | `lote-satelital`, `riesgo-satelital`, `satelite-*`, `analisis-raster` |
| Lista legal | `lista-legal`, `legalidad-soportes` |
| Conclusión humana | `conclusion-humana` |
| Concesiones y documentos | `concesiones`, `concesion-documentos-organizacion` |
| Traspasos entre organizaciones | `traspasos` |
| GeoJSON | `geojson` |
| Cadena **orgánica hasta READY**, paquete DD e historial causal | `apps/api/test/cadena-tecnica-completa.int-spec.ts` (C1, 8/8) |

## Límites
- Despacho real y paquete en este recorrido: se detienen en su compuerta, a propósito.
- El tramo READY → paquete está demostrado en la prueba de integración de C1, no en navegador.
- Todo es sintético y local. No acredita producción ni conformidad EUDR.
