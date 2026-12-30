# Evidencia D-57 — demo de autoservicio (E1 Terra Link + E2 CRM), 2026-12-24

**Entorno:** contenedor de nube aislado (no es el equipo del propietario). Base de desarrollo desechable; cuentas DEMO recreadas solo aquí para revisar. **No acredita DONE_LOCAL**: falta `npm run validate` completa en el equipo local.

## Candidato
- Terra Link, rama `claude/kind-galileo-jrmmqw`: candidato `b9b0c9e` (E1). Corrección posterior solo en pruebas: dos barridos de superficie HTTP reconocen las 5 rutas de provisión como públicas por diseño (firma HMAC; 404 con la función apagada).
- CRM, `main` `0029735` (E2).

## `npm run validate` sobre `b9b0c9e`
**Bloqueada en el paso «servicios» por el entorno.** `docker compose up --build` no construye `plot-import-reader`, `plot-import-gateway` ni `raster-analyzer`: el espejo `deb.debian.org` no está permitido en la red del contenedor. No es un fallo del código. Registros en `validation-results/2026-12-24T21-37-50-307Z` (ignorado por git).

Los demás pasos se ejecutaron uno por uno sobre el mismo SHA:

| Paso | Resultado |
|---|---|
| typecheck | aprobado |
| lint | aprobado |
| build | aprobado |
| API unitarias + integración | 1379/1393. Fallan 14, en 4 archivos |
| web y mcp | 27/27 · 20/20 |
| E2E Playwright | 206 aprobadas · 51 fallidas · 9 omitidas |

**Diagnóstico de las fallas:**
- **`plot-file-imports` (11), y en E2E las 51 de `importar-*`:** el lector GDAL responde 503 porque su imagen no se puede construir aquí. Es la misma causa registrada en A-11.
- **`barrido-rutas` (1) y `personal-access-tokens` (1):** causadas por D-57. Las 5 rutas `POST /api/v1/provisioning/demo-trials…` no llevan sesión por diseño: las protege la firma HMAC y responden 404 si la función está apagada. Se añadieron a la lista de públicas de ambos barridos: 32/32 al volver a ejecutar.
- **`mitigations` (1): ajena a D-57.** La prueba fija `due_date: '2026-12-31'` y espera `SCHEDULED`; desde el 2026-12-24 cae dentro de la ventana de 7 días y el sistema responde `DUE_SOON`, como corresponde. **Pendiente:** usar una fecha relativa en esa prueba.

## Prueba de punta a punta CRM → Terra Link → CRM (local)
API en `:4000` con `DEMO_PROVISIONING_ENABLED=true` y un secreto local aleatorio; CRM en `:3002` con base propia y modo prueba de correo; recorrido sitio → CRM firmado con verificación de correo.

| Caso | Regla | Resultado en Terra Link | Vuelta al CRM |
|---|---|---|---|
| Exportadora, correo corporativo, score 76 | A, 5 días | `DEMO · …` EXPORTER con datos de ejemplo; T0 con el enlace; la persona crea su contraseña y entra como ORG_ADMIN solo de su demo | STARTED, ACTIVE_DAY y MILESTONE AI_CONNECTED, todos SENT; Lead Score 76 → 86 |
| Cooperativa | A, 5 días | COOPERATIVE | — |
| Productor | C (demo guiada) | no se crea organización | marcado «Demo guiada» desde la cola |
| Importador con correo gratuito | C (bloqueo) → aprobado a mano 3 días | IMPORTER + proveedor de ejemplo; al aceptar: concesión LOT con lectura y descarga (`grant_status` GRANTED) | — |

- **WF-04T con el reloj adelantado:** T1, T3, T4 y aviso «sin ingreso a 48 h» salen una sola vez. T2 se omitió por falta de consentimiento de marketing, como corresponde.
- **Revisión por rol, con las 22 filas de `CREDENCIALES.csv`:** solo `superadmin.revision` tiene `demo_trial:manage` y obtiene 200 en `/api/v1/platform/demo-trials`. Los demás roles reciben 403: ORG_ADMIN, MANAGER, FIELD_TECHNICIAN, PRODUCER, AUDITOR, EUDR_MANAGER, RECEPTION_OPERATOR, QUALITY_OPERATOR, TRACEABILITY_MANAGER, EXPORT_MANAGER, BUYER y multi-organización.
- **Pantallas comprobadas:** Plataforma → Demos de autoservicio (súper administrador); vista del prospecto; cola del CRM `/demos/autoservicio`.

## Pendiente
- `npm run validate` completa en el equipo local del propietario (o en un entorno con acceso a `deb.debian.org`).
- **E3 en el sitio:** botón, `/diagnostico?objetivo=demo` y `/condiciones-demo`, con revisión legal.
- **E4:** VPS de demos, SMTP real y prueba con un prospecto.
