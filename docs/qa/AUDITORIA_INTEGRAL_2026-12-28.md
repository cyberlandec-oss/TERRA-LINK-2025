# Auditoría integral de la plataforma — 2026-12-28

Alcance pedido por el propietario: errores, tareas inconclusas, cosas rotas y callejones sin salida. Se usaron
todos los roles con las cuentas ficticias de `CREDENCIALES.csv`, se ejecutaron las aprobaciones que dependen de
otro rol, se auditó la app móvil y se resume el estado del desarrollo.

Las contraseñas no se copian aquí ni en ningún archivo versionado. Todas las acciones se hicieron sobre
**datos DEMO ficticios** en el entorno local. No hubo seed, reset, cuentas nuevas ni borrado de datos.

## 1. Cómo se hizo

| Paso | Qué se hizo | Resultado |
| --- | --- | --- |
| Validación completa | `npm run validate` sobre `7994583` (incluye A-11 y D-57) | **APROBADA**: API 1393/1393, web 27/27, mcp 20/20, E2E 258/258 (`validation-results/2026-12-28T03-32-52-944Z`) |
| Inicio de sesión | Las 19 cuentas (22 filas usuario×organización) por API y por la pantalla | 22/22 correctas |
| Revisión por rol existente | `node e2e/review/revision-por-rol.mjs` | 41 entradas, 1 con incidencias (ver H-09) → `docs/qa/revision-resultados.json` |
| Recorrido completo nuevo | `e2e/review/auditoria-recorrido.mjs`: rastrea cada enlace interno por cuenta, como mucho 2 instancias por ruta | **1001 páginas** en 22 contextos. Ninguna página rota (0 HTTP ≥ 500, 0 errores JS, 0 páginas «no encontrada»). Ver §3 → `docs/qa/auditoria-recorrido-resultados-2026-12-28.json` |
| Aprobaciones entre roles | En navegador real, con el usuario que corresponde a cada paso | §2 |
| App móvil | `npm run check -- --api` en `apps/mobile` + lectura del código de pantallas | §4 |

## 2. Aprobaciones entre roles (ejecutadas)

| Circuito | Quién actuó | Resultado |
| --- | --- | --- |
| Decisión de calidad de ENT-2026-00001 | calidad.acopio (Operador de calidad) | **Funciona**. Resultado registrado «Liberada por decisión humana», con su referencia de límites declarada (201). La cola «Mi trabajo» quedó vacía |
| Mitigación «Completar el origen de ENT-2026-00002» | admin.cooperativa aporta el soporte y la entrega; eudr.cooperativa la verifica | **Funciona**. Pasó de Rechazada → Entregada → **Verificada**. Sin marcar «confirmo que se cumple el criterio», el servidor rechaza (422) y la pantalla lo explica bien |
| Segregación de funciones en la mitigación | La ejecutora intenta decidir; también técnico, auditor y otras organizaciones | **Correcta**. Bloqueo en el servidor y en la base. Respuestas: técnico y auditor 403; exportadora e importador 404 (no ven el recurso) |
| Posible productor duplicado (misma cédula con distinto formato) | admin.cooperativa | **Funciona**. «Es duplicado (sin fusionar)» queda registrado (200) |
| Acceso supervisado de plataforma (D-04) | superadmin.revision solicita; admin.exportadora aprueba | La solicitud y la aprobación **funcionan** (201/201). **Callejón sin salida después**: ver H-02 |
| Borrador de entrega ENT-2026-00003 | recepcion.acopio, admin, supervisor, técnico | **No se puede completar desde la web**: ver H-01 |
| Concesiones, traspasos, análisis autorizados | admin de cada organización | No había nada pendiente. El traspaso muestra un aviso obsoleto: ver H-03 |

Tras las aprobaciones, las colas «Mi trabajo» de la Cooperativa quedaron en 0 para todos los roles.

## 3. Hallazgos, por gravedad

**Alta: impiden terminar una tarea**

| # | Hallazgo | Dónde | Evidencia |
| --- | --- | --- | --- |
| H-01 | **Un borrador de entrega no se puede registrar desde la web.** «Completar borrador» solo pide cantidad, fecha y observaciones. El registro exige **Producto**, y no hay campo para elegirlo, ni para origen o centro. La API sí los admite (`product_id`, `origins`, `location_id` en `DeliveryFieldsDto`). Los borradores creados en el móvil quedan atascados | `apps/web/app/organizaciones/[id]/entregas/[deliveryId]/page.tsx`, `DraftForm` | Probado con 4 roles: siempre «Bloqueado: Producto: falta» y ningún control para resolverlo |
| H-02 | **El acceso de plataforma aprobado no lleva a ninguna parte.** Tras la aprobación, la pantalla dice «podrás ver los miembros» y enlaza a Miembros. Esa página, para la administración de plataforma, no consulta la lista y sigue diciendo «requiere una elevación auditada que aún no está definida (D-04)». El contador de usos queda en 0 | `apps/web/app/organizaciones/[id]/_componentes/miembros.tsx` (rama `onboardingOnly`). El mensaje de la API `ELEVATION_REQUIRED` en `members.ts` también está obsoleto | Solicitud y aprobación 201; luego Miembros sin lista |

**Media: información engañosa o enlaces a lugares sin permiso**

| # | Hallazgo | Dónde |
| --- | --- | --- |
| H-03 | El aviso fijo **«La salida real está bloqueada (D-34 y D4)»** de Traspasos está obsoleto: la salida real opera con D4 (a) desde el 2026-12-18 (DONE_LOCAL sobre `a460ffb`, docs/23) | `traspasos/page.tsx` líneas 61-63 |
| H-04 | **Enlaces a pantallas que el rol no puede usar.** La guía de inicio (`/onboarding`) enlaza Centros, Productores y Parcelas a roles sin ese permiso (calidad, recepción, exportación, auditor). «Legalidad» enlaza Entregas, Riesgo y Captura al Productor y a Exportación. «Economía» de una entrega enlaza «Presupuesto» al Auditor. El servidor bloquea bien (403 con mensaje claro), pero la regla de UX dice que los enlaces derivan del permiso efectivo | `onboarding`, `legalidad`, `entregas/[id]/economia` |
| H-05 | El resumen de la organización muestra a la administración de plataforma «Pendiente de implementación: … la web aún no tiene la pantalla para solicitarla». **La pantalla ya existe** (`acceso-plataforma`) | `organizaciones/[id]/page.tsx` línea 15 (`PLATFORM_PENDING`) |
| H-06 | **«Demos de autoservicio»** aparece en el menú de plataforma aunque la función esté deshabilitada en el entorno (`DEMO_PROVISIONING_ENABLED`). Al abrirla, la API responde 404 y la pantalla muestra un genérico «El recurso no existe». Debería decir que la provisión de demos está deshabilitada en este entorno | `plataforma/demos/page.tsx`; `demo-trials.ts` |

**Baja: textos y presentación**

| # | Hallazgo | Dónde |
| --- | --- | --- |
| H-07 | Textos obsoletos en Entrega y Calidad: «Lotes, procesamiento e inventario (P0-016/P0-017) no existen» y «Ninguna operación posterior (lote, procesamiento, inventario) existe». Lotes e inventario ya existen y pasan su revisión | Catálogo de la migración `0021_deliveries.ts:418` y `deliveries.ts:1042` (se corrige con una migración aditiva, sin tocar la histórica) |
| H-08 | Las fechas de «Acceso de plataforma» salen en formato EE. UU. («12/28/2026, 5:04:08 AM») en una pantalla en español; el resto usa 28/12/2026 | `acceso-plataforma/page.tsx` |
| H-09 | En `revision-por-rol.mjs` falló la revisión de la mitigación tras reevaluar el riesgo. **No es un error del producto**: el worker del outbox no estaba corriendo. Con el worker levantado, la reevaluación se procesó (`risk-reevaluation` DONE). Lección: levantar el worker antes de esa revisión | entorno |

**Descartados (no son defectos)**
- 403 de `/plots/:id/satellite` en la ficha de parcela para técnicos y supervisor: la tarjeta se oculta a propósito cuando no hay permiso.
- Los textos que contienen «todo» o «TODO» son palabras en español («todo período», «TODO lo registrado»).
- Las rutas `/descargas/terra-link.mcpb*` son descargas, no páginas; el rastreador las contó como tales.

## 4. App móvil (`apps/mobile`, Expo SDK 57)

| Comprobación | Resultado |
| --- | --- |
| Typecheck | OK |
| Pruebas del núcleo offline | 64 aprobadas, 1 omitida |
| Recorrido contra la API real (`--api`) | OK (31,7 s) |
| Bundle Android | OK |
| `expo-doctor` | 19/21. Las 2 que fallan son por red: el entorno bloquea la API de Expo; no es un defecto de la app |
| Ojito de contraseña | Incorporado hoy (`PasswordField`) |
| **Teléfono físico** | **No ejecutado.** Sigue siendo el gate P8: APK `ARM64-soportes-70348c7.apk` preparado, no probado |

Hallazgos de la app móvil:
- **M-01 (baja, corregida en la revisión).** Las pestañas se mostraban a todos los roles. Al revisar el código para corregirlo se comprobó que «Captura» ya bloqueaba con un aviso claro («Tu rol en esta organización no permite capturar en parcelas»), así que no se podían preparar capturas: no era un callejón sino una pestaña innecesaria. Ahora la pestaña se oculta sin permiso de captura.
- **M-02 (baja).** El selector de organización muestra los códigos internos de rol (`FIELD_TECHNICIAN`, `ORG_ADMIN`) en vez del nombre en español.
- **M-03 (alta).** Es el móvil quien crea los borradores de entrega que luego no se pueden completar en la web (H-01).

## 5. Estado del desarrollo y cuánto falta

**Conteo aceptado** (docs/24, sin recalcular en esta auditoría):
- Requisitos: **42 de 60 (70 %)**.
- MVP: **30 de 44 (68,2 %)**.
- Estos números miden requisitos aceptados con evidencia, no líneas de código. Casi todo el código del MVP existe y pasa sus pruebas locales. Lo que falta para cerrar los requisitos es sobre todo **evidencia externa y decisiones**, no programación.

**Historias P0 que siguen abiertas**:

| Historia | Por qué sigue abierta |
| --- | --- |
| P0-022 Diligencia y paquete | Falta la revisión competente del perfil jurídico y del catálogo (P3) |
| P0-023 Captura offline y P0-024 Sync | Falta la prueba en teléfono físico (P8) |
| P0-028 Proveedor satelital | Whisp probado con geometría artificial; falta la autorización para parcelas reales (P1) |
| P0-029 Movimientos y embarque | Demostrado en local con registros de ensayo; falta la aceptación con datos reales |
| P0-031 Piloto | Sin iniciar: falta la organización piloto (P6) |

**P1 sin cerrar:** P1-005 (perfil Ecuador validado), P1-006 GUIA (parcial) y P1-007 EUDR-IS: dependen de canales externos (P4).

**Lo que depende del propietario o de terceros** (lista única, `docs/decisiones/CIERRE_E_PENDIENTES_2026-10-29.md`):

| # | Intervención |
| --- | --- |
| P1 | Whisp con parcelas reales |
| P2 | Dato real de CAD-1027213440 |
| P3 | Revisión jurídica competente |
| P4 | Canales GUIA y EUDR-IS |
| P5 | Objetivos RPO/RTO y p95 |
| P6 | Organización piloto |
| P7 | Navegador del propietario en `localhost` |
| P8 | Teléfono físico |

**Lo que depende del desarrollo** (esta auditoría):
- Una entrega pequeña de correcciones: H-01 a H-08 y M-01/M-02. Todas son cambios acotados de web, móvil y texto.
- Se cierra con una sola `npm run validate`.

**Promoción posible:** A-11 (conector MCP, fases 1 y 2) y D-57 (demos de autoservicio) figuran en docs/23 como «validación local PENDIENTE». La validación de hoy sobre `7994583` incluye ese código y fue APROBADA, así que pueden registrarse como DONE_LOCAL.

**Lectura honesta del avance.**
- El software del MVP está prácticamente construido y estable: 1001 páginas recorridas sin caídas, 1700+ pruebas en verde y aprobaciones entre roles funcionando.
- Lo que separa la plataforma de un piloto real es: (1) la entrega de correcciones de esta auditoría; (2) la prueba en teléfono físico; (3) las decisiones y autorizaciones externas P1–P6; (4) los gates de producción, que no se tocan en esta etapa: dominio, TLS, correo SMTP, respaldos y operación.
- Ninguno de estos estados acredita conformidad EUDR ni preparación para producción.

## 6. Datos que cambió esta auditoría (todos DEMO y ficticios)

| Registro | Cambio |
| --- | --- |
| ENT-2026-00001 | Nuevo resultado de calidad «Liberada», humedad 7,2 %, referencia declarada de prueba |
| Mitigación de ENT-2026-00002 | Soporte «Constancia de tenencia DEMO-RV-002» aportado, entrega 2 y verificación por eudr.cooperativa |
| Duplicado DEMO-RV-009 / DEMO-RV-003 | Resuelto como «Es duplicado (sin fusionar)» |
| Exportadora Pacífico | Una elevación de plataforma de 15 minutos, solicitada y aprobada, que vence sola |
| Revisión por rol | `revision-por-rol.mjs` hace su propio recorrido de mitigación (aporte y rechazo), como en ejecuciones anteriores |

## 7. Entrega de correcciones (2026-12-28)

**Validación completa:** `npm run validate` **APROBADA** sobre `c7e0940`.
- typecheck, lint, build y OpenAPI validado (sin cambios de contrato: 356 rutas).
- API 1394/1394, web 27/27, mcp 20/20, E2E 258/258 en navegador.
- Registro en `validation-results/2026-12-28T06-29-42-286Z` (ignorado por git).
- Candidatos anteriores, conservados:
  - `bde9042` FALLÓ (2/1393): el retroceso de la migración 0097 chocaba con el disparador append-only del catálogo KDE; se corrigió en `c355659`.
  - `c355659` se APROBÓ, pero al comprobarlo en el despliegue apareció H-10, así que su corrección es el candidato nuevo `c7e0940`.
- App móvil (`npm run check`): typecheck, pruebas de núcleo (incluida la nueva de roles) y paquete Android OK. `expo-doctor` no se pudo ejecutar por falta de red hacia expo.dev, no por un fallo del proyecto.

| # | Corrección | Comprobado en el despliegue local (datos DEMO) |
| --- | --- | --- |
| H-01 | «Completar borrador» pide Producto, Centro de acopio (opcional) y Parcela(s) de origen; la API ya los admitía | ENT-2026-00003 completada y **Registrada** por recepcion.acopio con Cacao clasificado, centro DEMO-CA-01 y parcela DEMO-PAR-002 |
| H-02 | Con una elevación aprobada y vigente en la sesión, Miembros lista las membresías **sin datos personales** (rol y estado); sin ella explica cómo solicitarla | Exportadora Pacífico: 6 membresías, roles en español, ningún correo |
| H-03 | El aviso de Traspasos pasa a «Qué exige registrar la salida» (D4 opción a) | Título nuevo presente; el antiguo, ausente |
| H-04 | Puesta en marcha, legalidad, perfil jurídico y economía solo enlazan a lo que el rol puede abrir | Nuevo recorrido de las 4 cuentas afectadas: las 4 fuentes de enlaces sin permiso desaparecieron |
| H-05 | Retirado el «Pendiente de implementación» obsoleto para la administración de plataforma | — |
| H-06 | Con la provisión deshabilitada, `/plataforma/demos` lo explica en vez de mostrar un error | Aviso visible y sin error genérico |
| H-07 | El catálogo **KDE 1.8.0** (migración aditiva 0097) publica la nota vigente de `DOWNSTREAM_READINESS`; la 1.1.0 no se modifica. Se actualiza la nota de habilitación posterior de la entrega | Migración aplicada en local; versión vigente 1.8.0 |
| H-08 | Las fechas usan la región del idioma activo (28/12/2026) | Acceso de plataforma muestra «28/12/2026, 6:53:02 a. m.» |
| M-01 | La pestaña Captura se oculta sin permiso de captura. Antes ya bloqueaba con aviso, así que no era un callejón sin salida | Pruebas del núcleo móvil |
| M-02 | El selector de organización muestra los roles en español | Prueba unitaria nueva |
| **H-10** (nuevo) | Una elevación aprobada **vencida** seguía ocupando el índice de «elevación viva» y **impedía para siempre solicitar otra** en esa organización. Ahora, al solicitar, las ya vencidas por hora del servidor se cierran como `EXPIRED` con auditoría `elevation.expire`, y una viva sigue bloqueando. El commit y la prueba lo llaman «H-09», porque ese número ya estaba usado en este informe | Exportadora Pacífico: la elevación vencida de las 05:04 pasó a EXPIRED y la nueva se solicitó, aprobó y usó |

**Observación menor para la próxima entrega (H-11).**
- El auditor ve el enlace «Extracción» de un documento con datos personales y, al abrirlo, la página explica que su rol no lo permite (403 con mensaje claro).
- No es un callejón sin salida, pero el enlace podría ocultarse según la clasificación del documento.

**Datos cambiados en esta comprobación (DEMO, ficticios).**
- ENT-2026-00003 pasó de borrador a registrada.
- Una elevación vencida se cerró como EXPIRED.
- Se solicitó y aprobó una elevación nueva de 15 minutos, que vence sola.
- La migración 0097 se aplicó (aditiva).
- No hubo seed, resets ni respaldos.

## 8. Diligencia debida de punta a punta con configuración ficticia (2026-12-28)

**Objetivo.** Llevar un lote real de la organización DEMO Río Verde desde la entrega hasta un expediente de diligencia debida aprobado y exportado, con cada aprobación hecha por el rol que corresponde y sin forzar nada en la base.

**Correcciones de esta entrega (commit `2e436a6`).**
- **H-11 corregido:** el enlace «Ver o extraer» de una versión ya no se ofrece cuando el contenido del documento está restringido (`content_access = RESTRICTED`) para ese rol.
- **T15 de `cadena-integral-web.mjs` actualizado:** decía «NO_DEFINIDO» porque se escribió antes de los traspasos de custodia. Ahora comprueba que la exportadora ve su pantalla de Traspasos y que **no** puede leer los lotes de Río Verde directamente.

**Validación y despliegue.**
- **`npm run validate` sobre `2e436a6`: APROBADA.** API 1394/1394, web 27/27, mcp 20/20, E2E 260 aprobadas. Registro `validation-results/2026-12-28T17-18-28-139Z`.
- Web recompilada y desplegada en local.
- H-11 comprobado: el auditor ve el aviso de contenido restringido y ningún enlace de extracción. La administración sí ve el enlace.

**Configuración regulatoria FICTICIA (solo en la base local, nunca como migración): `e2e/review/dd-configuracion-ficticia.mjs`.**
- Perfil legal **9.0.0** «FICTICIO · DEMO LOCAL» completo, con 9 materias y fuente `example.test`. La revisión legal la registró el superadministrador con un revisor ficticio.
- Catálogo de riesgo **9.1.0** derivado de 1.0.3, vinculado a ese perfil.
- Configuración de geolocalización **9.0.0**, aplicable a Río Verde.
- La administración de Río Verde adoptó las tres.
- Los perfiles reales (0.1.0 PARCIAL y 0.2.0 borrador) **no se tocaron**. La configuración ficticia no acredita nada sobre la normativa de Ecuador.

**Recorrido (lote LOT-2026-00005, expediente DD-2026-00002).**
- `cadena-integral-web.mjs`: T1–T14 aprobadas en la web. Cubren parcela, entrega, recepción, calidad, transformación, riesgo, mitigación, expediente, comprador, embarque, reserva y concesión.
- `dd-tramo-final.mjs`, por la API real y con cada rol:
  - **Administración:** país de producción; perfil técnico de la parcela (MEETS_PROFILE); nota de entrega ficticia analizada por el antivirus y vinculada; aporte y envío de la mitigación; nueva evaluación de riesgo. Sube además la escritura, porque el responsable EUDR **no** puede subir documentos con datos personales (comportamiento correcto).
  - **Responsable EUDR:**
    - evaluación legal de la parcela: 9 obligaciones satisfechas con evidencia propia del sujeto;
    - verificación de la mitigación (persona distinta de quien la ejecutó);
    - revisión del riesgo y conclusión humana DESPRECIABLE, con 5 carencias justificadas;
    - instantánea 2.

**Resultado de la instantánea 2.**
- **14 de 16 requisitos cumplidos.**
- Quedan dos requisitos, los dos por la misma causa, que es **el análisis satelital real de la parcela**:
  - `DEFORESTATION_ANALYSIS`: no evaluable.
  - `RISK_NO_BLOCKING_FINDINGS`: no evaluable, porque la regla `SATELLITE_COVERAGE_UNKNOWN` sigue sin evaluar.
- El sistema **no** presume favorable lo no evaluado, y por eso el expediente sigue BLOQUEADO. Es el comportamiento que exige la documentación raíz.

**Lo que falta para APROBAR y EXPORTAR.**
1. Registrar en la plataforma la selección de Whisp como proveedor principal (decisión D-09 parte B) y activar las llamadas reales en la instalación local. Esto lo debe autorizar el propietario en esta sesión.
2. Dar acceso de red a `whisp.openforis.org` y la clave de Whisp.
3. Analizar la parcela, nueva instantánea, revisión, aprobación y exportación del paquete interno.

El paquete exportado sería **interno**. No es una presentación DDS: la presentación en TRACES queda para después, por decisión del propietario.

**Avance posterior en el análisis satelital (2026-12-28).**
- Con la autorización del propietario, **WHISP** quedó como proveedor principal (`SELECTED`, referencia «D-09 parte B…»), solo en la base local.
- `SATELLITE_LIVE_CALLS=enabled` se activó en el `.env` local.
- Se creó el entorno de red «Terra Link», con acceso a `whisp.openforis.org` y `data-api.globalforestwatch.org`. Whisp responde: `GET /` da 200.
- **Bloqueo:** sin clave, Whisp devuelve `401 auth_missing_api_key`.
  - En esta instalación no hay clave de Whisp. El ensayo real del 2026-10-29 se hizo en el equipo del propietario.
  - Desde esta sesión no se puede guardar una credencial de red.
  - El `WHISP_API_KEY` del `.env` local es un marcador sin valor real.
- **Para terminar:**
  1. Guardar la clave real de Whisp, por una de estas dos vías: en el `.env` local (`WHISP_API_KEY`) o como secreto de red del entorno «Terra Link» (cabecera `x-api-key`, host `whisp.openforis.org`).
  2. Reiniciar la API y el worker.
  3. Autorizar la parcela CAD-1228171304 y analizarla.
  4. Sacar la instantánea 3, aprobar y exportar el paquete interno.

**Cierre: análisis satelital real, aprobación y exportación (2026-12-28, 19:48–19:50 UTC).**
- **Clave de plataforma de Whisp.** El propietario aportó la misma clave del ensayo del 2026-10-29. Se copió a `WHISP_API_KEY` del `.env` local sin mostrarla. El `.env` está excluido de git.
  - Es el mecanismo ya implementado el 2026-12-18 (`platformCredential`): una sola clave para todas las organizaciones y todos los análisis.
  - No hace falta guardar la clave en cada organización.
- **Reinicio.** El contenedor se había reiniciado. Se levantaron `dockerd`, `npm run infra:up`, la API, el worker y la web, sin seed ni resets. Los datos estaban intactos.
- **Análisis real.** Lo encargó la administración: `POST …/plots/CAD-1228171304/satellite/analyses` (FOREST_COVER).
  - El worker lo llevó a `COMPLETED / RESULT_AVAILABLE` en unos 8 s (`attempts: 1`), con alcance **OPERATIONAL**: no es un ensayo ni una fixture sintética.
  - Procedencia: Whisp API 2.3.1, openforis-whisp 3.0.0a25.
  - Resultado: 0,62 ha, Ecuador, pérdida TMF 2000–2024 en 0, `risk_pcrop: low`, `risk_acrop: low`, `risk_timber: more_info_needed`.
  - Cobertura declarada **UNKNOWN**: el proveedor no la declara y no se presume completa.
- **Suficiencia (SAT-07).** El responsable EUDR registró la decisión humana `SUFFICIENT`, con un motivo que explica sus límites. Esto no cambia la cobertura UNKNOWN ni es una conclusión regulatoria.
- **Riesgo.** Evaluación 3: «Sin hallazgos en las reglas evaluadas», sin factores desfavorables. Revisión resuelta y conclusión humana DESPRECIABLE, con 4 carencias justificadas.
- **Instantánea 3: 16/16 requisitos cumplidos, preparación READY.**
- **En la web, con el responsable EUDR:** «Iniciar revisión» → «Aprobar preparación» (estado **Aprobada (interna)**) → «Generar paquete» (**DD_PACKAGE**) → descarga de `DD-2026-00002.json` (20,8 kB, `readiness: READY`).
  - El paquete lleva el aviso «Paquete interno de Terra Link. Descargarlo no es presentar una DDS ni implica aceptación en TRACES/EUDR-IS».
  - Las capturas y el paquete están fuera del repositorio, en el directorio temporal de la sesión.

**Qué acredita y qué no.**
- **Acredita, en local:** el producto lleva un lote desde la entrega hasta un expediente aprobado y exportado, con aprobaciones separadas por rol, un análisis satelital real y bloqueos que no ceden ante lo no evaluado.
- **No acredita:**
  - la conformidad EUDR;
  - la validez de la configuración legal, que es **ficticia**;
  - la producción;
  - la presentación en TRACES, diferida por el propietario;
  - el gate del teléfono Android físico (P8).
- La revisión legal real del perfil de Ecuador (P3) sigue siendo externa.
