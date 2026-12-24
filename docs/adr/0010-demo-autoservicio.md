# ADR-0010 — Demo de autoservicio de 3 a 5 días provisionada desde el CRM

- **Estado:** **PROPUESTA (2026-12-24)**, pendiente de las decisiones del propietario (D-57). **No implementada.**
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

## Decisión propuesta

1. **Entorno separado.** Una instancia propia de Terra Link solo para demos, con su base y su almacenamiento. No es producción ni la base local de desarrollo. La provisión solo existe con `DEMO_PROVISIONING_ENABLED=true`, que vale `false` por defecto. Si se activa con `NODE_ENV=production` sin la marca de entorno de demo, la API **no arranca**.
2. **Una organización por prospecto.** El nombre es `DEMO · <Empresa>`. Usa el aislamiento entre organizaciones que ya existe; una demo nunca ve otra. Para el perfil comprador se crea también un proveedor sintético propio que le comparte lotes con una **concesión real y revocable**. No hay atajo de permisos.
3. **Provisión firmada desde el CRM.** `POST /provisioning/demo-trials`, más `extend` y `suspend` (contrato en MKT-16 §9):
   - HMAC-SHA256 sobre la marca de tiempo y el cuerpo, con ventana de 5 minutos y comparación en tiempo constante;
   - `Idempotency-Key` = id del trial: repetir la petición devuelve la misma demo;
   - cupo diario y límite de peticiones;
   - el endpoint solo crea organizaciones **marcadas como demo**; no puede tocar otras.
   - Actúa una **cuenta de servicio de plataforma** con un permiso nuevo y único, `platform:provision_demo`, que no concede lectura de datos operativos (coherente con D-04).
4. **Acceso.** Se invita a la persona como `ORG_ADMIN` más los roles de su perfil:
   - exportador o procesador: `EXPORT_MANAGER` y `EUDR_MANAGER`;
   - acopiador o cooperativa: `TRACEABILITY_MANAGER` y `MANAGER`;
   - comprador: `BUYER`.

   La contraseña la crea ella con el enlace de la invitación, que vence en 72 h. Ninguna contraseña viaja por correo ni pasa por el CRM.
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
