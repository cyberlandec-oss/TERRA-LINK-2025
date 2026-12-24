# ADR-0010 — Demo de autoservicio de 3 a 5 días provisionada desde el CRM

- **Estado:** **ACEPTADA (2026-12-24)** por el propietario («Puedes empezar»: opción 2 y recomendaciones de las 8 decisiones de D-57). **E1 implementada en Terra Link** (API, migración 0096, pantalla Plataforma → Demos, pruebas); ver «Implementación E1». El entorno de demos en servidor sigue pendiente.
- **Origen:** pedido del propietario: entregar automáticamente una demo de 3 a 5 días, con usuario y clave, a quien la solicita en el sitio y completa el diagnóstico.
- **Especificación del proceso comercial:** repositorio del sitio y CRM, `docs/marketing/MKT-16-DEMO-AUTOSERVICIO.md`. Contiene recorrido, regla de otorgamiento por puntaje, correos, eventos y contrato.
- **Límites:** una demo no acredita implementación en un cliente, conformidad EUDR ni presentación oficial DDS. `READY` y `EXPORTED` mantienen su significado.

## Contexto

El sitio capta la solicitud y el diagnóstico. El CRM los puntúa y decide el siguiente paso. Hoy la demo es
siempre guiada por un comercial. El propietario quiere que, con el diagnóstico completado y según el
puntaje, el prospecto reciba **una demo propia con el rol de su tipo de empresa**, por 3 a 5 días.

**Lo que Terra Link ya tiene y se reutiliza:**

- organizaciones con tipo, suspensión y reactivación con motivo y auditoría (`organizations.ts`);
- invitaciones por correo en las que la persona **crea su contraseña** (`members.ts`);
- roles por organización (`authz/catalog.ts`);
- concesiones revocables entre organizaciones (`sharing`);
- transferencias de custodia;
- el generador DEMO que usa los flujos reales de la API (`db/seed-demo.ts`, solo local);
- worker del outbox;
- límites y consumo publicados (ADR-0009);
- el módulo de onboarding (P1-004).

**Lo que falta:**

1. un entorno de demo publicado;
2. una vía máquina a máquina para crear demos;
3. marca de demo y vencimiento en la organización;
4. datos de ejemplo por perfil cargados en cada demo;
5. suspensión y eliminación automáticas;
6. eventos de uso agregados hacia el CRM;
7. restricciones propias de una demo.

## Análisis del rol SUPER_ADMIN (2026-12-24)

El propietario pidió que el CRM se conecte al **súper administrador** para otorgar las demos. Revisé el rol en el código:
`authz/catalog.ts`, `organizations/organizations.ts`, `members/members.ts`, `authz/platform-elevation.ts`, `auth/*`, y las
pantallas `/organizaciones` y `/plataforma/*`. También revisé las ramas de este repositorio y de `cyberlandec-oss/TERRA-LINK-EUDR-2026`
(`main`, `fix/next-seguridad-16-4-2`, `claude/sharp-allen-plxbmq`). **En ninguna existe todavía un apartado de demos.**
Lo más cercano es **Organizaciones**: alta, estado e incorporación del administrador de cada organización.

**Qué puede hacer hoy el súper administrador** (`PLATFORM_PERMISSIONS.SUPER_ADMIN`). No hay bypass global:

| Permiso | Endpoint / pantalla | Sirve para demos |
|---|---|---|
| `organization:create` | `POST /api/v1/organizations` · Organizaciones → «Crear organización» | **Sí:** crea `DEMO · <Empresa>` con su tipo. `initial_admin_email` solo acepta un usuario **ya existente y activo**; para un prospecto nuevo hace falta la invitación |
| `organization:onboard_admin` | `POST /api/v1/organizations/:id/invitations` (solo `ORG_ADMIN`), listar y revocar invitaciones · Organización → Miembros | **Sí:** invita al prospecto como `ORG_ADMIN`. El token sale **una sola vez** en la respuesta y dura 72 h (`INVITATION_TTL_HOURS`). **Terra Link no envía el correo** (mecanismo provisional ADR-0005, `MAIL_TRANSPORT`) |
| `organization:suspend` | `POST /api/v1/organizations/:id/suspend` y `/reactivate`, con motivo obligatorio y auditoría | **Sí:** vencimiento y extensión |
| `organization:list_all` | `GET /api/v1/organizations?scope=all` | Seguimiento |
| `user:deactivate` | `GET /api/v1/users` (listado mínimo), `POST /api/v1/users/:id/deactivate` / `reactivate` (invalida sesiones) | Cerrar la cuenta del prospecto al eliminar la demo |
| `observability:read`, `satellite_coverage:manage`, `exchange:verify`, `risk_catalog:link_profile`, `legal_profile:record_review`, `geo_config:manage` | `/plataforma/*` | **No.** Sería privilegio de más para una credencial guardada en el CRM |

**Qué NO puede hacer** y la demo necesita:

1. **Cargar datos de ejemplo.** Sin membresía no lee ni escribe en una organización (D-04). La elevación supervisada solo permite `members:read`, durante 15 min y con la aprobación de un ORG_ADMIN distinto.
2. **Dar roles distintos de `ORG_ADMIN`.** Tampoco puede hacerlo el propio prospecto: `SELF_ROLE_CHANGE` impide cambiarse los roles a uno mismo.
3. **Marcar vencimiento.** No existe el campo; la suspensión es manual.
4. **Eliminar** una organización: no hay endpoint.
5. **Enviar el correo** de acceso.
6. **Autenticarse como máquina.** El rol de plataforma solo vale con **sesión por contraseña**: los tokens personales (`tlp_`) y OAuth (`tlo_`) fijan `platformRole: null`. El login tiene límite de intentos (fail-closed) y no encontré segundo factor.

**Consecuencias para el diseño:**

- **El rol del prospecto es `ORG_ADMIN`.** Cubre la operación completa de su organización, salvo `risk:conclude`, que exige `EUDR_MANAGER` en otra persona. El «rol» de la demo se expresa con el **tipo de organización, los datos de ejemplo y el recorrido guiado**, no con roles adicionales.
- **El comprador** recibe una **concesión externa** (`access-grants`) que el proveedor sintético emite a su **correo exacto**, con vencimiento igual al de la demo. La consulta por `/api/v1/granted/...` y el portal compartido. No se crean permisos para `BUYER`.
- **El enlace de acceso lo envía el CRM**, que ya tiene SMTP, en el correo T0, enmascarado en su bandeja como hace con vf1. Ninguna contraseña viaja: la crea la persona al aceptar.

**Tres maneras de «conectar el CRM al súper administrador»:**

| Opción | Cómo | A favor | En contra |
|---|---|---|---|
| **1 · Usuario súper administrador guardado en el CRM** | El CRM inicia sesión con correo y contraseña de un SUPER_ADMIN y llama a los endpoints de hoy | Casi sin cambios en Terra Link | Credencial humana con **todos** los permisos de plataforma guardada en otro sistema; sesiones que vencen y límite de login; **sin datos de ejemplo**; el vencimiento depende del cron del CRM; la auditoría no distingue al CRM de una persona |
| **2 · Cuenta de servicio de plataforma (recomendada)** | Principal de máquina `DEMO_PROVISIONER` con un **subconjunto** del súper administrador: crear, invitar ORG_ADMIN, suspender y reactivar, **solo en organizaciones `is_demo`**, más `demo:provision` (datos de ejemplo del lado del servidor). Firma HMAC; nunca contraseña. **Nuevo apartado «Demos» en `/plataforma`** para que el súper administrador vea, apruebe, extienda, suspenda u otorgue demos a mano, con el mismo servicio | Mínimo privilegio; la auditoría distingue «CRM» de una persona; Terra Link vence solo aunque el CRM caiga; el súper administrador gobierna todas las demos | Hay que construir el apartado y el principal de servicio (E1) |
| **3 · Elevación del súper administrador** | Usar `platform-elevation` para entrar a cada demo | — | Diseñada para soporte de solo lectura, con aprobación de un ORG_ADMIN distinto: **no aplica** |

## Decisión propuesta

1. **Entorno separado.** Una instancia propia de Terra Link solo para demos, con su base y su almacenamiento. No es producción ni la base local de desarrollo. La provisión solo existe con `DEMO_PROVISIONING_ENABLED=true`, que vale `false` por defecto. Si se activa con `NODE_ENV=production` sin la marca de entorno de demo, la API **no arranca**.
2. **Una organización por prospecto.** El nombre es `DEMO · <Empresa>`. Usa el aislamiento entre organizaciones que ya existe; una demo nunca ve otra. Para el perfil comprador se crea también un proveedor sintético propio que le comparte lotes con una **concesión real y revocable**. No hay atajo de permisos.
3. **Provisión firmada desde el CRM.** `POST /provisioning/demo-trials`, más `extend` y `suspend` (contrato en MKT-16 §9):
   - HMAC-SHA256 sobre la marca de tiempo y el cuerpo, con ventana de 5 minutos y comparación en tiempo constante;
   - `Idempotency-Key` = id del trial: repetir la petición devuelve la misma demo;
   - cupo diario y límite de peticiones;
   - el endpoint solo crea organizaciones **marcadas como demo**; no puede tocar otras.
   - Actúa una **cuenta de servicio de plataforma** (`DEMO_PROVISIONER`, opción 2 del análisis) con un subconjunto del súper administrador limitado a organizaciones `is_demo`, más `demo:provision`. No concede lectura de datos operativos (coherente con D-04).
   - **Apartado «Demos» en `/plataforma`** para el súper administrador: lista, estado, vencimiento, origen (CRM o manual), aprobar, extender, suspender y «Otorgar demo» a mano. Usa el mismo servicio.
4. **Acceso.** Se invita a la persona como **`ORG_ADMIN`** de su organización de demo. Es el único rol que la plataforma puede invitar, y ella no puede cambiarse sus roles. El perfil se expresa con el tipo de organización, los datos y el recorrido. El comprador recibe además la concesión externa del proveedor sintético.
   - La API devuelve el enlace de un solo uso (72 h) y **el CRM lo envía** en T0.
   - La contraseña la crea la persona al aceptar. Ninguna contraseña viaja por correo ni pasa por el CRM.
5. **Datos de ejemplo por perfil.** Se reutiliza la lógica de `seed-demo.ts`, extraída a un servicio que recibe la organización de destino y usa los flujos reales de la API. Todo queda auditado y rotulado «DEMO», y es sintético. La carga ocurre en la misma transacción lógica que la creación; si falla, la demo queda en `ERROR_PROVISION` y se reintenta.
6. **Vencimiento.** Columnas nuevas en `organizations`, con una migración aditiva: `is_demo boolean NOT NULL DEFAULT false`, `demo_expires_at`, `demo_trial_ref`. Un trabajo del worker:
   - **suspende** al vencer, con el flujo existente y el motivo «Demo vencida»;
   - a los 30 días **elimina** la organización de demo y sus datos, solo con `is_demo = true` y solo en el entorno de demo.

   Queda un registro de auditoría mínimo, sin datos personales.
7. **Restricciones de la demo:**
   - sin integraciones externas con efecto (envío a EUDR IS, proveedores con costo); en el satélite, solo datos abiertos y con cupo bajo;
   - cuota de almacenamiento reducida (ADR-0009);
   - sin concesiones hacia organizaciones que no sean de demo;
   - el conector MCP sí está disponible, porque es parte de lo que se muestra.
8. **Eventos de uso hacia el CRM.** Son solo agregados y sin datos personales ni operativos: inicio, día activo, hitos, vencimiento. Se envían por el outbox, firmados, con reintentos.

## Implementación E1 (2026-12-24) — diferencias con la propuesta

Lo implementado ajusta la propuesta en estos puntos (prevalece esta sección):

- **Actor.** No se creó un rol de plataforma nuevo. El CRM actúa con la cuenta de sistema «Servicio de demos (CRM)» (`servicio.demos@sistema.terralink.invalid`), **sin contraseña ni rol de plataforma**: no puede iniciar sesión y su único medio es la firma HMAC. El súper administrador usa el permiso nuevo **`demo_trial:manage`** (catálogo `2026-12-24.25`). Ninguno lee datos operativos de otras organizaciones.
- **Rutas.** CRM: `POST /api/v1/provisioning/demo-trials` y `…/:trial_ref/{status|extend|suspend|reissue-invitation}`, firma `X-TL-Timestamp` + `X-TL-Signature` = hex(HMAC-SHA256(secreto, `timestamp.cuerpo`)) sobre el cuerpo crudo, ventana 300 s. La idempotencia es por `trial_ref` (no hay cabecera aparte). Plataforma: `GET/POST /api/v1/platform/demo-trials` y `…/:id/{extend|suspend|reactivate|reissue-invitation}`. Deshabilitada → **404 antes de validar** nada.
- **Datos.** Migración aditiva `0096`: `organizations.is_demo` y `demo_expires_at` (restricción: solo una demo tiene vencimiento), tablas `demo_trials` y `demo_trial_notifications`. Un correo solo puede tener una demo viva.
- **Datos de ejemplo.** Los carga `demo/demo-sample-data.ts` llamando a la **propia API por HTTP**, como la cuenta de sistema «Datos de ejemplo (DEMO)», miembro ORG_ADMIN temporal (se desactiva al terminar; queda su autoría en la auditoría). 3 productos, 1 centro, 4 productores, 4 parcelas (una sin geometría, a propósito), 2 lotes. Si falla, la demo queda con `sample_data_status = FAILED` y se reintenta hasta 3 veces; una carga parcial **no** se repite a ciegas.
- **Comprador.** Proveedor sintético `is_demo` con los datos; la concesión real del lote (`access-grants`, lectura y descarga, vence con la demo) se emite cuando la persona acepta la invitación.
- **Tarea programada.** Dentro del proceso de la API (no del worker del outbox), con candado consultivo de PostgreSQL: vincula la cuenta, concede al comprador, registra uso desde la auditoría y `last_login_at`, vence, cierra y envía eventos al CRM (firmados, con reintentos y retroceso). Sin `DEMO_CRM_EVENTS_URL` los eventos quedan `SKIPPED`.
- **Vencimiento = solo lectura.** Se usa la suspensión existente: la plataforma **bloquea escrituras y conserva la lectura del historial** de una organización suspendida. El prospecto puede revisar lo que hizo hasta el cierre.
- **Cierre en lugar de eliminación.** A los `DEMO_RETENTION_DAYS` tras vencer: invitaciones pendientes revocadas, membresía desactivada, cuenta del prospecto desactivada si no pertenece a ninguna organización real, y datos de contacto borrados del registro de la demo (`PURGED`). La organización queda suspendida. **La eliminación física no se hace**: choca con los registros append-only (eventos, ledgers, evidencias, auditoría). Queda como decisión pendiente si el entorno de demo la necesita.
- **Restricciones de la demo** (`demo/demo-guard.ts`): sin destinos de webhook, sin solicitudes a proveedores satelitales ni credenciales de proveedor, y concesiones solo hacia cuentas que no pertenezcan a una organización real ni a la plataforma. El conector MCP sigue disponible. No se redujo la cuota de almacenamiento (pendiente si hace falta).
- **No se otorga** demo a una cuenta de plataforma ni a una cuenta de sistema. Cupo diario configurable (429).

## Alternativas descartadas

- **Una organización compartida por todos los prospectos:** cada uno vería lo que hacen los demás.
- **Una instancia completa por prospecto:** costo y operación altos para 3–5 días.
- **El CRM escribe directo en la base de Terra Link:** rompe la autorización y la auditoría.
- **Contraseña generada y enviada por correo:** riesgo de exposición; el flujo de invitación ya resuelve el acceso.
- **Crear demos en la instalación local del propietario:** está prohibido por los límites vigentes («sin nuevas cuentas DEMO/ENSAYO»), y no es accesible desde internet.

## Consecuencias

- Hace falta un servidor y el mantenimiento mínimo del entorno de demo: copias de la configuración y monitoreo. No es producción.
- La regla vigente «sin nuevas cuentas DEMO/ENSAYO» sigue igual para la instalación local. El entorno de demo necesita la **excepción explícita** del propietario (D-57, decisión 7).
- Pruebas requeridas en E1:
  - firma inválida, vencida o repetida;
  - idempotencia;
  - aislamiento entre dos demos;
  - el comprador solo ve lo compartido;
  - la revocación quita el acceso;
  - suspensión al vencer;
  - eliminación limitada a `is_demo`;
  - el endpoint deshabilitado por defecto responde 404;
  - la cuenta de servicio no puede leer datos operativos.
