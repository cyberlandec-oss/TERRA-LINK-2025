# ADR-0011 — Campo offline exclusivamente web

> **D-62 (2026-12-29).** En la PWA del productor (D-59), la cola se cifra con AES-GCM y una clave no exportable del navegador, **sin PIN**: el propietario prefirió no arriesgar capturas no enviadas por un PIN olvidado. Implementación: `apps/web/lib/field-outbox.ts`. El resto de este ADR se conserva como antecedente.

> **Estado: SUSTITUIDA (2026-12-29).** El propietario corrigió el alcance: la PWA no es una pantalla aparte. Es la **misma plataforma**, instalable **solo para el productor**. Se retiraron la ruta `/campo-offline`, su almacén cifrado, su sincronización propia (`field-offline`), las entregas del técnico (§4) y las zonas de la administración (§5). Ver «Corrección 2026-12-29» al final y D-59 en docs/22.

Estado: ACEPTADA e implementada; recorrido PRODUCER de parcelas/evidencias **DONE_LOCAL** sobre `742b0da`, validación integral y despliegue locales aprobados. Fecha: 2026-11-25. [Evidencia y límites](../qa/CAMPO_PWA_2026-11-25.md).

**Reintegración (2026-12-28, D-59).**
- El propietario suspendió la app nativa `apps/mobile` y eligió la PWA como canal de campo.
- El trabajo de la rama `feat/campo-offline-jornada` (`378d366`, `742b0da`, `e6671f0`), que nunca se había fusionado, se trajo a la línea actual (`claude/kind-galileo-jrmmqw`).
- La migración `0081_field_offline` pasa a **`0098_campo_offline_pwa`**, porque la 0081 ya existe con otro contenido. Este ADR pasa de 0010 a **0011**, porque el ADR-0010 vigente es el de las demos de autoservicio.
- El contrato OpenAPI se regenera sobre el código actual.
- Pruebas dirigidas tras integrar: API 4/4, web 31/31, service worker 3/3 y Chromium `campo-offline.spec.ts` 1/1.

## Autoridad y alcance

El propietario sustituye el cierre Android nativo y teléfono físico por un recorrido PWA web completo con PRODUCER. Se mantienen los antecedentes de ADR-0006, sin aplicarlos como gate a esta entrega. El importador multiformato permanece conectado y separado. No se afirma que todo el backoffice web funcione offline.

## Decisión

- Ruta autónoma `/campo-offline`, instalable bajo HTTPS o localhost, con shell público descargado por service worker de alcance limitado. Sin cachear APIs, tokens, respuestas de usuarios ni capturas en CacheStorage.
- Dataset mínimo propio, borradores, cola, evidencias e imágenes en IndexedDB cifrada con AES-GCM. Desbloqueo local por PIN, clave derivada con PBKDF2 y sal aleatoria; no persistir JWT en el almacén de campo.
- Autorización online previa, firmada por servidor, vinculada a usuario, organización, dispositivo y productor. Propuesta implementable de jornada: 24 horas; no equivale a una sesión HTTP ni autoriza sincronización. El JWT online conserva su vigencia anterior. Reloj atrasado y autorización caducada bloquean nuevas escrituras, nunca borran borradores.
- Sincronización con JWT vigente y permisos/organización/productor/dispositivo revalidados; operación estable por captura, resultado persistente y rechazo de un ID reutilizado con otro contenido. Punto y perímetro posteriores del mismo código operan sobre la misma parcela y conservan versiones. Conflictos y rechazos permanecen visibles y recuperables.
- Fondo satelital: datos abiertos descargados y preparados en el servidor. PNG georreferenciado por zona WGS84, fecha y resolución declaradas, hash y tamaño verificados antes de persistirlo. Imágenes independientes de la escritura de captura. Sin fondo se sigue capturando; no se declara preparación completa con una imagen ausente/incompleta.
- Fuente inicial de evaluación: Sentinel-2 L2A, Copernicus/Element 84 AWS Open Data. No Google Maps ni WhispMap incrustado; WHISP queda online y no se activa automáticamente.

## Ampliación 2026-12-28: entregas del técnico (D-59 §4)

- `/campo-offline?modo=entregas` reutiliza el shell y el service worker. La consulta no cambia la navegación cacheada.
- Su almacén cifrado tiene prefijo `entregas:`, en la misma base IndexedDB y con el mismo PBKDF2/AES-GCM, sin mezclarse con las jornadas del productor.
- Con conexión: `GET me`, `POST devices`, `GET sync/pull` (productores asignados, parcelas, productos y centros). Sin red: validación local contra esos datos y la operación `DELIVERY_CREATE` con su huella canónica (la misma que recalcula el servidor).
- Al reconectar: `sync/push` en lotes de 20.
- No hay permiso de jornada firmado: la sincronización P0-024 reautoriza en el servidor cada operación, y esa es la autoridad.
- Cantidades: decimal exacto en kg (texto, hasta 3 decimales), sin coma flotante.

## Ampliación 2026-12-28: zonas preparadas desde la web (D-59 §5)

- Tabla `field_imagery_zones` (migración 0099), aditiva y por organización.
- El corredor `FieldImageryRunner` corre en el worker y reclama con `FOR UPDATE SKIP LOCKED` y token de arrendamiento. La llamada al servicio va fuera de toda transacción.
- Solo acepta metadatos que describen exactamente `/offline/<id>.png`: SHA-256, tamaño ≤ 25 MB y fecha.
- Servicio `field-imagery` (`infra/field-imagery/imagery.py`): la misma lógica sirve como servicio interno y como comando.
  - Lista cerrada de orígenes (`earth-search.aws.element84.com`, `sentinel-cogs.s3…amazonaws.com/*.tif`).
  - Publicación atómica (archivo temporal y luego renombrado), sin sobrescribir.
  - No registra coordenadas en sus registros.
- La PWA combina las zonas de su organización (API autenticada) con el manifiesto público y verifica igual el tamaño, la huella y la firma PNG.

## Límites declarados

No hay login ni renovación de autorización sin red. Revocaciones solo pueden conocerse al reconectar. El navegador puede denegar persistencia, quedarse sin espacio o perder datos si el usuario borra el sitio: informar, no prometer almacenamiento infalible. El PIN no sustituye el cifrado del dispositivo ni protege frente a scripts maliciosos del mismo origen mientras el almacén esté desbloqueado. Sentinel-2 tiene resolución nativa de 10 m; ampliar no crea detalle ni prueba linderos, titularidad o conformidad EUDR. La fecha de preparación no es la fecha de adquisición.

## Gate de cierre

Contexto persistente de Chromium y origen seguro, servidor inaccesible, sesión online vencida/autorización vigente, mapa descargado, punto/perímetro/evidencia, cierre/reapertura, recuperación y envío único tras respuesta perdida. Repetir sin imagen, con descarga incompleta y cuota insuficiente. Incluir aislamiento entre cuentas/tenant y rechazos/conflictos que conservan datos. Pruebas específicas y `npm run validate` sobre SHA identificado, documentación posterior de resultados reales. No otorgar DONE_LOCAL por compilar ni por pruebas sintéticas de imágenes solamente.

## Corrección 2026-12-29 (pedido del propietario)

- **Qué pidió:** los roles de oficina (acopio, asociación, exportación, compra, administración…) trabajan con internet y no se tocan. Solo el productor, que está en la parcela, puede instalar Terra Link como aplicación desde el icono de la barra de dirección (como YouTube). La aplicación instalada es la misma plataforma, con sus mismas funciones, sin pantallas ni pestañas nuevas.
- **Qué se hizo:**
  - se quitó el manifiesto global;
  - `lib/producer-app.tsx` declara `/productor.webmanifest` y registra `/productor-sw.js` solo si el usuario tiene únicamente el rol PRODUCER;
  - con cualquier otro rol, y al cerrar sesión, se retiran el manifiesto, el service worker y su caché.
- **Qué hace el service worker:** guarda las páginas y los archivos de la web ya abiertos, para que la aplicación abra rápido y, sin señal, muestre la página de la plataforma con su aviso «Sin conexión con el servidor» en lugar del error del navegador. (Ampliado el mismo día: ver «Trabajo sin señal en las pantallas del productor».)
- **Trabajo sin señal en las pantallas del productor (2026-12-29, segundo pedido «SIGUE CON trabajo sin señal…»):** sin pantallas, pestañas ni permisos nuevos; solo cuando la aplicación del productor está activa.
  - **Sesión:** la del productor se recuerda en el equipo (`session.remember`, clave `tl_token_productor`) para reabrir la aplicación en la parcela. Los demás roles siguen con `sessionStorage`. Cerrar sesión la borra. El token dura lo mismo (1 h); sin señal se puede seguir viendo y capturando, y lo capturado se envía cuando la persona vuelve a entrar.
  - **Lectura sin señal:** `productor-sw.js` guarda las lecturas GET de la API que el productor abre con señal (primera la red; sin señal, la última respuesta, marcada `x-terra-link-guardado`). La pantalla muestra «Sin señal. Estás viendo datos guardados en este teléfono el …». Con señal guarda de antemano sus páginas, finca, parcelas, documentos y entregas, y las teselas satelitales Sentinel-2 (zooms 10–14) que cubren sus parcelas (máx. 200). No guarda sesión, sincronización ni borradores de polígono. Si entra otra persona en ese navegador, lo guardado se borra.
  - **Captura sin señal en «Captura de campo»**, encolada en IndexedDB (`lib/field-outbox.ts`) como operaciones de la sincronización **P0-024** que ya usaba la app nativa:
    - *Ubicación del navegador* → `PLOT_LOCATION_SAMPLE_CREATE` con la versión de la parcela sobre la que se capturó (una nueva reemplaza a la pendiente de la misma parcela);
    - *Polígono por vértices* → `PLOT_POLYGON_VERTEX_ADD` de una misma captura (`capture_id`, `vertex_seq`, cada vértice depende del anterior); al enviarse forma el borrador del servidor, que se revisa y confirma con señal como siempre;
    - *Evidencias*: fotos JPEG/PNG → `PLOT_PHOTO_ATTACH` con la copia ya sin metadatos; el archivo se sube cuando el servidor acepta el registro. Los PDF necesitan señal.
  - **Envío:** solo, al volver la conexión, al abrir y cada minuto; o con «Enviar ahora» en el aviso de pendientes. El servidor revalida sesión, dispositivo, membresía, permiso, versión e integridad (hash canónico igual al del servidor, comprobado en prueba). Lo rechazado o en conflicto queda a la vista con el motivo del servidor y se descarta a mano. Nada de esto es una versión de la parcela hasta que el servidor lo acepta.
  - **Límites trabajados (2026-12-29, pedido del propietario «DEBEMOS TRABAJAR EN LOS LÍMITES TAMBIÉN»):**
    - *Parcela nueva sin señal:* «Registrar una parcela nueva» encola `PLOT_CREATE` con una referencia local del teléfono (UUID). La parcela aparece en la lista como «registrada sin señal, pendiente de enviar» y admite ubicación, polígono por vértices y fotos, que viajan con `plot_local_ref` y dependen del alta. El servidor resuelve la referencia solo con su tabla de correspondencias de ese usuario y organización (nunca por nombre) y revalida permiso, productor y código; un código repetido vuelve como rechazo visible. Al enviarse, la pantalla pasa sola a la parcela del servidor. Los PDF y los métodos «Escribir o dibujar» e «Importar GeoJSON» esperan a que la parcela esté en el servidor.
    - *Ubicación + polígono de la misma parcela:* el primer vértice depende de la ubicación pendiente de esa parcela, y el servidor espera la versión que produce esa ubicación (regla ya existente de P0-024): ya no vuelve como conflicto. Descartar una captura quita esa dependencia de las demás; descartar el alta descarta lo capturado sobre ella.
    - *Borrador abierto con señal:* el teléfono guarda el borrador y su versión. Sin señal se continúa: los vértices llevan `draft_id` y `draft_row_version` (campos nuevos y opcionales de `PLOT_POLYGON_VERTEX_ADD`). El servidor solo los añade si ese borrador sigue abierto y exactamente en la versión esperada (cada vértice suma una). Si alguien lo cambió, devuelve `DRAFT_CHANGED_FROM_WEB`; si ya no está abierto, `DRAFT_NOT_OPEN_FOR_CAPTURE`. Nunca se mezclan vértices.
    - *Icono «Instalar»:* en Chromium **con ventana** (Xvfb, perfil persistente, `localhost`) el navegador dispara `beforeinstallprompt` y no reporta errores de instalabilidad para `productor.cooperativa`; para `admin.cooperativa` reporta `no-manifest` y no lo dispara. Falta la comprobación en el teléfono físico del propietario (guía en `docs/20`, «Aplicación del productor en un teléfono»).
    - *Corrección encontrada al desplegar:* a veces `/me`, los permisos y las organizaciones no quedaban guardados y el área de trabajo no abría sin señal. Ahora se guardan de antemano y el service worker termina cada guardado (`event.waitUntil`).
  - **Límites que quedan:** la sesión del navegador dura 1 h. Sin señal se sigue trabajando, pero el envío exige volver a entrar. Los demás roles no tienen trabajo sin señal (decisión del propietario).
  - **Pruebas:** web unitarias (hash idéntico al del servidor, rol, teselas) y Chromium `app-productor.spec.ts` 4/4: sin señal se ven los datos guardados; ubicación, foto y 3 vértices quedan pendientes; al volver la señal se envían solos (nueva versión con punto, foto de campo y borrador con 3 vértices) y el borrador aparece para confirmarlo.
- **Datos:** las tablas `field_offline_*` (0098) y `field_imagery_zones` (0099) quedan sin uso y se conservan con sus datos. Las entregas DEMO creadas en las pruebas (ENT-2026-00005 y 00006) son entregas normales en borrador.
