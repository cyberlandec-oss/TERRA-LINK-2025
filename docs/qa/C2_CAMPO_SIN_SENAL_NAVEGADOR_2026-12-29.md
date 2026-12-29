# C2 · Campo sin conexión probado en el navegador — 2026-12-29 (alcance D-61)

Prueba nueva: `e2e/tests/campo-ensayo-sin-senal.spec.ts`. Usa la aplicación instalable del productor (D-59) en Chromium. La ubicación, la red y el reloj están **emulados**; no hay teléfono.

| Caso | Requisitos | Qué se comprueba |
|---|---|---|
| Siete días simulados sin señal y cierre real | RNF-04, RF-23, RF-07 | **Cierre:** Una captura de ubicación por día durante 7 días (reloj del navegador fijado día a día) y 7 fechas distintas en la cola. Se cierra el navegador entero y se reabre con el mismo perfil, todavía sin señal: las 7 siguen ahí y el servidor no recibió nada. **Sesión vencida:** El servidor rechaza la sesión (401) y la aplicación pide entrar; la cola no se borra. **Envío:** Al entrar con señal se envían las 7: cada parcela tiene un punto, una sola versión y la precisión capturada (± 9 m). |
| Corte en mitad del envío | RF-24, RNF-09 | **Captura solo con teclado:** a 390 px, sin desborde, con el estado en texto dentro de una región `aria-live`. **Corte de red:** El primer `sync/push` llega al servidor y la respuesta se pierde. La versión ya existe en el servidor, pero el teléfono la sigue viendo pendiente. «Enviar ahora» (con teclado) la reconoce por su `operation_id` y no crea otra versión. |
| Separación por cuenta | RF-24 | Otro productor entra en el mismo navegador: no ve ni envía la cola ajena (el servidor no recibe nada). Cuando vuelve la dueña, la cola se envía. |

**Ejecutado:** `npm run test:e2e -- campo-ensayo-sin-senal app-productor ubicacion --trace off` → 26/26.
- Primera corrida: 1 fallo de la **prueba**, no del producto. Comprobaba «ya no hay pendientes» antes de que la lista cargara. Se corrigió esperando la condición real (cola vacía y versión en el servidor).

## Hallazgo para decisión del propietario (H-C2-1) — RESUELTO por D-62

La cola ahora va cifrada (AES-GCM, clave no exportable, sin PIN). La prueba comprueba que el almacenamiento no contiene texto legible y que las capturas antiguas se cifran al abrir la aplicación.

- ADR-0011 establecía IndexedDB **cifrado** (AES-GCM + PIN) para la pantalla aparte `/campo-offline`.
- La corrección de D-59 (2026-12-29) volvió a las pantallas de siempre. La cola de capturas sin señal (`lib/field-outbox.ts`) y los datos guardados quedan **sin cifrar** en el navegador del productor. Son su ubicación, sus vértices y sus fotos.
- No se cambió nada. Se presentan las opciones en el informe al propietario.

## Límites
- El dispositivo físico, el GPS real y la batería quedan para la etapa de pruebas externas (D-61).
