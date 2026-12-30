# C1 · Conciliación formal de requisitos — 2026-12-29 (alcance D-61)

Se contrastaron uno por uno los 8 requisitos que tenían evidencia local sin aceptación formal. Cada uno se comparó con su criterio literal de `docs/03` y con la aceptación de su historia en `docs/18`.

| Requisito | Criterio literal | Resultado | Evidencia |
|---|---|---|---|
| RF-15 | Eventos persistentes e inmutables, correcciones enlazadas y causalidad | DEMOSTRADO | Criterios internos de `events` y `event-corrections`. Para terceros: caso nuevo «RF-15» (historial solo para miembros; ni la concesión del comprador ni la plataforma lo abren; catálogo D-04 cerrado), con control autorizado |
| RF-17 | Inventario, pérdidas, reservas y balance conservativo con protección concurrente | DEMOSTRADO | `inventory`, `d34a-despacho` (concurrencia, un solo consumo) |
| RF-22 | Expediente y paquete con bloqueos, readiness y snapshot | DEMOSTRADO | **Cambio de prueba:** `cadena-tecnica-completa` llega a READY **por su propio camino**, con el catálogo 1.0.3 vinculado. Antes se forzaba READY en la base. Después: aprobación humana, `DD_PACKAGE`, GeoJSON y concesión. READY sin aprobación → 409 `READINESS_NOT_MET` |
| RF-28 | Proveedor sustituible, con procedencia y fallo explícito | DEMOSTRADO | `satellite*` (adaptador, fallo explícito, procedencia), Whisp real en local, SAT-08, A4 |
| RF-29 | Movimientos y embarques con asignaciones y preflight | DEMOSTRADO | `shipments`, `d34a-despacho` |
| RF-36 | Perfil de legalidad (fuente, versión, vigencia y revisor) | DEMOSTRADO bajo D-58 | `lista-legal` (A2): versión inmutable, quién la publicó y cuándo, adopción y retiro, referencia por punto, plantillas orientativas. No acredita cumplimiento |
| RF-46 | Español primero y decisiones de coste | DEMOSTRADO | P1-015 DONE_LOCAL (2026-12-16) |
| RNF-02 | Confirmación, despacho y cierre repetidos y concurrentes no duplican efecto | DEMOSTRADO | `d34a-despacho`, `custody-transfers`, `events` |

**Prueba ejecutada:** `cadena-tecnica-completa.int-spec.ts` 8/8, con la base `*_test` y los interruptores reales vacíos.

**Conteo:** 50/57 = **87,7 %**. Quedan RF-07, RF-23, RF-24, RNF-04 y RNF-09 (C2), RNF-05 (C3) y RNF-06 (C4).
