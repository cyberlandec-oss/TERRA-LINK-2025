# Estado compartido de desarrollo

## Hallazgo H7: el formulario de subida conservaba los datos del documento anterior — DONE_LOCAL (validado sobre `1e96d25`, 2026-12-30)
- **Origen.** Al grabar el video didáctico, el RUC y la declaración juramentada de la productora de ejemplo heredaron la fecha de vencimiento de la cédula: tras registrar un documento, el formulario conservaba tipo, título, emisor y fechas.
- **Corrección.** `lib/document-upload.tsx` vacía tipo, título, emisor, fechas y archivo tras un registro exitoso (el titular fijo de la ficha se conserva). En la ficha del productor, el motivo de la baja o reactivación tiene etiqueta propia («Motivo de la baja (queda en el historial)»), distinta del responsable asignado.
- **Pruebas dirigidas.** `documentos-organizacion.spec.ts` comprueba el formulario vacío y el botón deshabilitado tras subir; `productores.spec.ts` actualizado; 27/27 con legalidad-soportes y mi-finca.
- **Validación.** `1e96d25` **APROBADA** (`validation-results/2026-12-30T16-39-38-347Z`; API 1423, web 39, mcp 20, E2E completo).
- **Despliegue local comprobado.** Web reconstruida con `.env` y reiniciada. En el navegador, tras subir un documento ficticio de la organización («Verificación H7: formulario se limpia (ejemplo)»), título, vencimiento y tipo quedaron vacíos y el botón deshabilitado; la etiqueta del motivo de la baja se muestra correctamente.
- **Datos de ejemplo.** Los dos documentos afectados se corrigen con versiones nuevas, sin vencimiento heredado (toma `d03b-correccion` del video); las versiones anteriores se conservan.

## Hallazgos H1–H5 del recorrido por roles (video de la demostración) — DONE_LOCAL (validado sobre `fa1b3e0`, 2026-12-30)
- **Origen.** Al grabar el recorrido completo por roles aparecieron cinco fallos de uso; se corrigen antes de grabar el video didáctico.
- **H1 Identidad del productor.** Migración aditiva `0102`: tipos `PRODUCER_IDENTITY` (cédula o pasaporte), `PRODUCER_TAX_REGISTRY` (RUC, régimen RIMPE; el RISE no existe desde 2022) y `PRODUCER_SWORN_STATEMENT`, solo para productor y como datos personales. Guía documental «Identificación del productor» (orientativa). La ficha del productor ahora muestra la evidencia de campo (`FIELD_EVIDENCE`).
- **H2 Legalidad por parcela.** «Preparar» es idempotente (bloqueo consultivo; reutiliza la evaluación abierta) y `GET /legal-assessments?plot_id=` lista las evaluaciones; la pantalla del perfil jurídico permite elegir la parcela y revisar cada requisito con procedencia, admisibilidad y resultado. `fa1b3e0`: el selector usa el productor anidado de la lista de parcelas y conserva la evidencia ya registrada en una versión anterior.
- **H3 Proceso.** El tipo de proceso ya no tiene valor por defecto: es obligatorio elegirlo.
- **H4 Despacho.** Un embarque despachado muestra «Comprobaciones al despachar» con la evaluación registrada en la transacción (`mode AT_DISPATCH`), no una reevaluación en vivo; el expediente DD indica en qué embarque e instantánea se despachó.
- **H5 Suficiencia satelital.** Marcar SUFFICIENT con una señal desfavorable del proveedor (riesgo distinto de bajo, cobertura parcial o no cubierta) exige reconocerla y justificar con al menos 30 caracteres; si no, 422 `PROVIDER_SIGNAL_NOT_ACKNOWLEDGED`. La auditoría guarda las señales y el reconocimiento. Los datos siguen siendo del proveedor.
- **Validación.** `11d9e07` APROBADA (`validation-results/2026-12-30T14-40-50-166Z`, E2E 292) → la comprobación en el despliegue reveló tres defectos visuales (selector sin nombre del productor, evidencia previa no preseleccionada, botones de opción estirados) → candidato `fa1b3e0` **APROBADA** (`validation-results/2026-12-30T15-25-44-282Z`: integración 136 archivos, E2E 292/292).
- **Despliegue local comprobado.** Migración `0102` aplicada; API, worker y web reconstruidos. Comprobado en el navegador: tipos de identidad en el formulario de la ficha, guía, evidencia de campo visible; EMB-2026-00003 con «Comprobaciones al despachar»; DD-2026-00003 con el aviso de despacho (instantánea 4); en DEMO-PAR-011 la suficiencia exige el reconocimiento; el perfil jurídico elige «DEMO-PAR-011 · Rosa Cedeño (ejemplo)», reutiliza la evaluación vigente y preselecciona la evidencia existente.
- **Pendientes.** Las instituciones citadas en la guía son orientativas (confirmación del propietario). No acredita producción ni conformidad EUDR.

## D-64: pasaporte de origen con QR para el empaque y QR internos en la cadena — DONE_LOCAL (validado sobre `fd9a217`, 2026-12-30)
- **Pedido del propietario.** Ofrecer a fabricantes de chocolate, manteca de cacao y otros elaborados un QR en el empaque para que el consumidor europeo vea el origen del cacao, mostrando solo lo que autorizan la exportadora y el comprador. Decisión `docs/decisiones/D-64-PASAPORTE-ORIGEN-CONSUMIDOR.md`; evidencia `docs/qa/EVIDENCIA_PASAPORTE_ORIGEN_QR_2026-12-30.md`.
- **Qué hay.** Doble autorización (exportadora propone, marca aprueba con su marca y producto); solo expedientes READY y aprobados; lista blanca de bloques; contenido congelado con SHA-256; retiro por cualquiera de las partes; página pública `/p/<token>` en español, inglés y alemán; QR vectorial y hoja de etiquetas. QR internos en entrega, parcela, embarque, productor e instantánea DD, con etiqueta imprimible; el comprador que escanea llega a su concesión.
- **Validación.** `65f47bd` FALLIDA (inventario A-11 sin la ruta pública) → `3bb5b91` APROBADA → `fd9a217` **APROBADA** (API 1420, web 39, mcp 20, E2E 283), tras corregir un 500 del bloque de procesos que reveló la demostración.
- **Demostración local.** PAS-2026-00001 del lote A (DD-2026-00003, instantánea 4) aprobado por el comprador como «Chocolates Europa · Tableta 70 % cacao Ecuador · Manabí»; página pública sin sesión, cero fugas de nombres, códigos o coordenadas; el QR decodifica al enlace público. 17/17 comprobaciones. Migración `0101` aditiva aplicada a la base local.
- **Pendientes.** Dominio público para `WEB_ORIGIN` antes de imprimir empaques; revisión jurídica de los textos al consumidor (externo); mezclas de varios lotes y mapa, fuera de alcance. No es certificación, ni DDS, ni conformidad EUDR.

## Ejemplo completo de la cadena con debida diligencia en el DEMO (2026-12-29) — demostración local, sin cambios de código
- **Pedido del propietario.** Analizar todas las parcelas de ejemplo, llenar datos y documentos ficticios por rol y recorrer la cadena hasta el comprador europeo. Evidencia: `docs/qa/EVIDENCIA_EJEMPLO_COMPLETO_CADENA_DD_2026-12-29.md`; scripts `e2e/review/ejemplo-completo/`; capturas `docs/qa/capturas/ejemplo-completo/`.
- **Análisis satelital real.** 13 parcelas de 9 productores con Whisp, 254 indicadores cada una; ninguna muestra pérdida ni alertas después de 2020.
- **Documentos.** 144 documentos ficticios, cada uno con la marca «EJEMPLO — DOCUMENTO FICTICIO» y aceptado por otra persona. Las 13 parcelas tienen su evaluación legal 9/9.
- **Cadena física.**
  - 9 entregas: 5 en baba y 4 secas, con peso de báscula, humedad, fermentación e impurezas.
  - Beneficio del cacao en baba: 2.041,7 kg → 786,1 kg seco, rendimiento 38,5 %, humedad final 7 %BH.
- **Resultado de la diligencia.**
  - **Lote A (LOT-2026-00009):** READY 16/16 → aprobado → paquete DD y GeoJSON → **EMB-2026-00003 despachado** a Hamburgo.
  - **Lote B (LOT-2026-00007):** **no apto**, con riesgo no despreciable por 3 parcelas registradas solo como punto sin superficie.
  - El comprador europeo ve ambos expedientes con su estado.
- **Nueve controles de la plataforma se activaron y se respetaron.** Incluyen la separación de funciones en la suficiencia satelital, la desactualización del riesgo al cambiar el embarque y que no se reaprueba lo ya despachado.
- **Observaciones de producto pendientes:**
  - O-1: estado de la cabecera del expediente después del despacho;
  - O-2: códigos en inglés en la vista del comprador;
  - O-3: GPS_POLYGON no disponible por API.
- **Límites.** Perfil jurídico, catálogo y documentos ficticios. Ninguna DDS presentada (`NOT_SUBMITTED`). No acredita conformidad EUDR. Sin `npm run validate`, porque no hubo cambios de código del producto.

## D-62: cola del productor cifrada y objetivos adoptados — DONE_LOCAL (validado sobre `d123e74`, 2026-12-29). **Etapa D-61: 57/57**
- **`npm run validate` APROBADA** una sola vez sobre `d123e74`, sin cambios locales: API 1412, web 38, mcp 20 y E2E 292.
- **Cifrado de la cola (H-C2-1).** La cola de la PWA va cifrada con AES-GCM 256, con una clave no exportable por usuario y organización y sin PIN.
  - Pruebas: unitarias (otra clave, otra cuenta u otra organización no la descifran) y en navegador (el almacenamiento no tiene texto legible; las capturas antiguas en claro se cifran al abrir).
  - Demostración en vivo con el productor DEMO: captura sin señal cifrada en el navegador; se borró antes de recuperar la señal, y el DEMO no cambió (1 versión antes y después).
- **Objetivos adoptados.** p95 por operación, y RPO de 24 h con RTO de 4 h para el piloto. Lo medido en C3 y C4 los cumple, así que RNF-05 y RNF-06 quedan DEMOSTRADOS para el piloto y en local.
- **Conteo de esta etapa: 57/57.** No acredita producción, dispositivo real, piloto ni conformidad EUDR.
- **Recomendado antes de producción:**
  - RPO de 1 h con respaldo continuo;
  - volver a medir en el alojamiento real.
- **Siguiente etapa (D-61):**
  - teléfono físico;
  - cooperativa piloto;
  - importador;
  - GUIA y EUDR-IS.

## C1–C6: cierre del desarrollo de esta etapa (D-61) — DONE_LOCAL (validado sobre `5c430e9`, 2026-12-29)
- **`npm run validate` APROBADA** una sola vez sobre `5c430e9`, sin cambios locales: API 1412, web 37, mcp 20 y E2E 291, más los servicios auxiliares.
- API, worker y web reconstruidos y en pie. Comprobación en vivo, en solo lectura, sobre el DEMO:
  - `/health/ready` responde 200;
  - el historial causal de eventos responde 200 a un miembro y 404 a un comprador externo;
  - 100 migraciones.
- **C1:** conciliación de 8 requisitos. La cadena **orgánica llega a READY** sin forzar nada; el historial es solo de miembros (`qa/C1_...`).
- **C2:** campo sin señal en navegador: 7 días de capturas, cierre real del navegador, sesión vencida, corte a mitad del envío y separación de cuentas (`qa/C2_...`).
- **C3 y C4:** rendimiento y recuperación **medidos** con el volumen del piloto. p95 máximo de 250 ms con 10 usuarios; RTO técnico de 3,3 s; la copia es coherente y operativa (`qa/C3_C4_...`).
- **C5:** recorrido integral por rol desde la web, con el caso prohibido de cada frontera: 8/8 (`qa/C5_...`).
- **Conteo: 55/57 (96,5 %).** RNF-05 y RNF-06 están medidos y llegan a 57/57 cuando el propietario adopte los objetivos propuestos.
- **Decisiones del propietario pendientes:**
  - H-C2-1: la cola de la PWA se guarda sin cifrar, contra lo que pide ADR-0011;
  - objetivos de p95;
  - RPO/RTO (propuesta: 24 h y 4 h).
- **Siguiente etapa (D-61):**
  - teléfono físico;
  - cooperativa piloto;
  - importador que valide el paquete y el GeoJSON;
  - GUIA y EUDR-IS.

## A5: cierre de A2, A3 y A4 — DONE_LOCAL (validado sobre `faba293`, 2026-12-29)
- **`npm run validate` APROBADA:** API 1411, web 37, mcp 20, E2E 279.
- Migración 0100 aplicada en local; API, worker y web desplegados.
- Demostración en vivo con Río Verde DEMO (sin publicar ni encargar nada en DEMO):
  - lista legal con plantillas orientativas;
  - textos D-58 en el expediente y en el menú;
  - lectura «El proveedor indica riesgo bajo» del resultado real de Whisp en el lote y en la parcela.
- Detalle en `qa/CIERRE_A2_A4_2026-12-29.md`.
- **D-61 (2026-12-29):** el teléfono físico, la cooperativa piloto y el importador salen de esta etapa y van después.
- **Siguiente:** C1–C6 de `sesiones/PLAN_CIERRE_DESARROLLO_2026-12-29.md`. Avance estimado: 50/57 (≈ 88 %); oficial: 42/57.


## A4: análisis satelital en el día a día — DONE_LOCAL (validado en A5 sobre `faba293`)
- La parcela tiene «Analizar» y una lectura clara de su último análisis. El lote tiene «Analizar todas las parcelas del lote» y una fila por parcela con su lectura.
- El encargo en bloque reutiliza el encargo por parcela, con sus permisos, idempotencia y auditoría.
- Detalle en `qa/SATELITE_DIA_A_DIA_2026-12-29.md`.

## D-58 (A3): textos alineados — DONE_LOCAL (validado en A5 sobre `faba293`)
- La plataforma, el sitio comercial y el CRM (`f8d5888` en el repositorio del sitio) ya no prometen el envío a TRACES: la DDS la presenta el importador con el paquete y el GeoJSON.
- El menú cambia de «Perfil jurídico» a «Lista de verificación legal», y «Conexión EUDR-IS» sale del menú, aunque se conserva por URL.
- Detalle en `qa/TEXTOS_D58_2026-12-29.md`.

## D-58 §3 (A2): lista de verificación legal propia — DONE_LOCAL (validado en A5 sobre `faba293`)
- En «Perfil jurídico» la administración crea la lista de su organización desde una plantilla **orientativa** para Ecuador, desde una versión suya o vacía. La edita, la publica como versión inmutable y la adopta.
- La lista adoptada rige la legalidad por parcela y `LEGAL_PROFILE`, con el estado «revisada por la propia organización», que no acredita cumplimiento. El perfil de plataforma sigue siendo la referencia del catálogo de riesgo.
- Pruebas: integración 5/5 nueva, 39/39 legal y 49/49 expediente y riesgo; unitarias 58/58; E2E 8/8.
- La validación completa, el despliegue y la demostración quedan para el cierre A5. Detalle en `qa/LISTA_LEGAL_PROPIA_2026-12-29.md`.

## D-58 §4: GeoJSON del lote para el importador — DONE_LOCAL (validado sobre f678cbe, 2026-12-29)
- Cada paquete de diligencia final ofrece «Descargar GeoJSON para el importador». Es una FeatureCollection RFC 7946 con una parcela por elemento, 6 decimales y `ProductionPlace`; lleva `ProducerCountry` solo si está declarado y `Area` solo en puntos. No incluye nombres.
- Sale de la misma instantánea del paquete, con sus permisos y auditoría. Si falta una geometría no se genera.
- **`npm run validate` APROBADA:** API 1399, web 33, mcp 20, E2E 274. Desplegado y demostrado con el paquete DEMO DD-2026-00002.
- No se probó contra el sistema de la UE: lo confirma un importador (B3). Detalle en `qa/GEOJSON_IMPORTADOR_2026-12-29.md`.
- La prueba en un teléfono físico queda para otra etapa: este entorno en la nube no permite el emulador de Android (sin virtualización).
- **Siguiente:** A2, perfil legal configurable con plantillas orientativas para Ecuador.

## D-59: campo sin conexión solo por web (PWA) y app nativa en suspenso (2026-12-28)
- La app nativa `apps/mobile` queda **SUSPENDIDA** (se conserva y no se borra).
- Se **reintegra la PWA `/campo-offline`** de la rama `feat/campo-offline-jornada`. La migración pasa a `0098_campo_offline_pwa` y el ADR a 0011.
- **`npm run validate` APROBADA** sobre `8cc6a03` (reintegración) y sobre `717a992` (errores de red en español): API 1398/1398, web 32/32, mcp 20/20 y E2E 261.
- Desplegada en local y comprobada con la cuenta DEMO del productor, vinculada a su ficha propia DEMO-RV-010: captura sin red, reapertura sin red y sincronización sin pendientes.
- Detalle en `qa/CAMPO_PWA_2026-11-25.md`.
- **Fondo satelital funcionando:** zona `rio-verde-demo` (Sentinel-2 del 25/09/2025, 0 % de nubes en la zona), publicada en `maps`. La PWA la descarga, verifica y muestra sin red con la captura encima.
- **Entregas sin conexión del técnico de campo** (D-59 §4): `65fca72`, validación APROBADA (API 1398, web 35, mcp 20, E2E 262). Desplegada y comprobada con `tecnico1.cooperativa`: entrega registrada sin red, reapertura sin red y sincronización con código `ENT-2026-00006`. También corrige el `delivery_code` vacío en la sincronización.
- **Zonas satelitales preparadas desde la web** (D-59 §5): `4c8195e`, validación APROBADA (API 1403, web 36, mcp 20, E2E 263). Desplegada y comprobada con Sentinel-2 real: la administración DEMO pide la zona desde dos parcelas, el worker la deja lista y el productor la descarga en la PWA.
- **Mapa base satelital Sentinel-2 en toda la plataforma** (D-60): `31408fe`, validación APROBADA (API 1403, web 38, E2E 272). Desplegado y comprobado en la captura del productor.
- **Corrección D-59** (`692f7de`, validación APROBADA): la PWA es la misma plataforma, instalable solo para el productor. Se retiraron la pantalla aparte, las funciones del técnico y de la administración y las pestañas nuevas. Comprobado con las cuentas DEMO.
- **Trabajo sin señal en las pantallas del productor** (`912afed`, `38ef037`) y **límites resueltos** (`66d2894`): parcela nueva sin señal, ubicación y polígono de la misma parcela sin conflicto, y continuación sin señal de un borrador abierto con señal.
- Correcciones halladas al comprobar en vivo: `0f65c7c`, `b96268f`, y `5c493e2` (prueba). **`npm run validate` APROBADA sobre `b96268f`** (API 1395, web 33, mcp 20, E2E 274). Desplegada y comprobada con `productor.cooperativa` (3/3 corridas sin señal, datos DEMO sin cambios).
- Icono «Instalar» comprobado en Chromium con ventana: aparece para el productor y no para la administración.
- Pendiente de la PWA: probarla instalada en un teléfono real (sin APK). Guía en `docs/20`.

## Decisión D-58 y resumen de estado (2026-12-28)
- Análisis de Koltiva, Satelligence y Sylva: `contexto/ANALISIS_COMPETIDORES_EUDR_2026-12-28.md`.
- **D-58 adoptada:**
  - sin «DDS aprobada» ni presentación en TRACES en la hoja de ruta actual (conector EUDR-IS guardado y desactivado);
  - el entregable es el paquete descargable para el importador;
  - la legalidad pasa a lista configurable que revisa el cliente.
- Estado y próximos pasos: `sesiones/RESUMEN_ESTADO_Y_PROXIMOS_PASOS_2026-12-28.md`. Siguiente entrega recomendada: exportación GeoJSON del lote y perfil legal configurable.

## Diligencia debida de punta a punta con configuración ficticia (2026-12-28)
- Detalle: `qa/AUDITORIA_INTEGRAL_2026-12-28.md` §8. H-11 corregido y T15 actualizado (commit `2e436a6`, **`npm run validate` APROBADA**, registro `validation-results/2026-12-28T17-18-28-139Z`; H-11 comprobado en el despliegue local).
- Expediente DD-2026-00002 (LOT-2026-00005, DEMO Río Verde): 14/16 requisitos cumplidos con cada rol y la configuración regulatoria FICTICIA (solo base local).
- **Cerrado el mismo día:**
  - Whisp quedó seleccionado (D-09 B, base local) con la clave de plataforma del propietario en `.env`.
  - Análisis satelital REAL y operativo de la parcela, con suficiencia SAT-07 decidida por el responsable EUDR.
  - Instantánea 3 con **16/16 y READY**; **aprobada** y **exportada (DD_PACKAGE)** en la web por el responsable EUDR.
  - Es un paquete interno: no es una DDS. La configuración legal es ficticia.
- La presentación oficial en TRACES queda diferida por decisión del propietario.

## Auditoría integral por roles, aprobaciones y app móvil (2026-12-28)
- Informe: `qa/AUDITORIA_INTEGRAL_2026-12-28.md`.
- **Alcance:** 22 contextos usuario×organización, 1001 páginas recorridas sin caídas, circuitos de aprobación entre roles ejecutados con datos DEMO, y comprobación móvil (`npm run check -- --api`).
- **Entrega de correcciones H-01 a H-08, M-01, M-02 y H-10 (nuevo): HECHA.**
  - `npm run validate` **APROBADA** sobre `c7e0940`: API 1394/1394, web 27/27, mcp 20/20, E2E 258/258.
  - Comprobada en el despliegue local con datos DEMO (detalle en §7 del informe).
  - Migración aditiva 0097: catálogo KDE 1.8.0.
  - Pendiente menor: H-11 (enlace a la extracción de un documento con datos personales para el auditor; la página ya lo explica).
- **A-11 y D-57:** su código está incluido en la validación APROBADA de `7994583`, así que pueden registrarse como DONE_LOCAL.
- **Sin cambios:** porcentajes 42/60 (70 %) y 30/44 (68,2 %); intervenciones externas P1–P8.

## UX — «ojito» para mostrar u ocultar la contraseña en web y móvil — DONE_LOCAL (validado sobre 7994583, 2026-12-28)
- **Hecho:** componente web `apps/web/lib/password-input.tsx` en el inicio de sesión (sustituye el botón de texto «Mostrar»), aceptar invitación (2), autorizar acceso, solicitud de acceso a la plataforma y clave de EUDR IS. Móvil: `PasswordField` en `apps/mobile/src/ui/kit.tsx` (ojo dibujado con vistas, sin dependencias nuevas) en el inicio de sesión. Cumple UX_UI §Acceso («mostrar/ocultar contraseña»; permite pegar y gestor de contraseñas).
- **Accesibilidad:** botón `type="button"` con `aria-pressed`, alcanzable con teclado; nombre «Mostrar clave» / «Ocultar clave» (inglés: Show/Hide password), distinto de la etiqueta «Contraseña» para que los selectores por etiqueta sigan siendo únicos.
- **Pruebas:** E2E nueva en `organizaciones-usuarios.spec.ts`; móvil typecheck y 64/64 pruebas; vista web móvil comprobada (oculta → visible → oculta, valor conservado).
- **`npm run validate` sobre `7994583`: APROBADA** — servicios, analizador ráster, typecheck, lint, build, OpenAPI, API 1393/1393, web 27/27, mcp 20/20, E2E 258/258. Registro `validation-results/2026-12-28T03-32-52-944Z/` (ignorado por git).
- El mismo cambio se hizo en el CRM del repositorio del sitio (`main` `fa6daae`). El APK registrado no se recompiló: el cambio móvil entra en el próximo build nativo.

## D-57 E1 + E2 — Demo de autoservicio implementada en Terra Link y el CRM (local, 2026-12-24)
- **Hecho:** migración aditiva `0096`; servicio y rutas `apps/api/src/demo/` (provisión firmada para el CRM, gestión del súper administrador con `demo_trial:manage`, datos de ejemplo por la API real, tarea de vencimiento, cierre y eventos); límites de demo (webhooks, satélite, concesiones); pantalla **Plataforma → Demos de autoservicio**; OpenAPI regenerado; docs 06/07/09, ADR-0010 aceptada.
- **Pruebas dirigidas:** `test/demo-trials.int-spec.ts` 13/13; regresiones `access-grants`, `webhooks`, `organizations`, `members`, `satellite`, `authz` en verde; web `lib/` 27/27.
- **`npm run validate` sobre `b9b0c9e`: bloqueada en «servicios» por el entorno** (el contenedor no alcanza `deb.debian.org` para construir las imágenes GDAL). Pasos sueltos: typecheck, lint y build aprobados; API 1379/1393, web 27/27, mcp 20/20, E2E 206/257. Fallas: importación de parcelas sin lector GDAL; dos barridos que debían reconocer las rutas de provisión firmadas (corregidos, 32/32); y `mitigations`, que vence por calendario (fecha fija 2026-12-31, ajena a D-57). [Evidencia](qa/EVIDENCIA_D57_DEMO_AUTOSERVICIO_2026-12-24.md). **No es DONE_LOCAL** hasta ejecutar `npm run validate` en el equipo local.
- **Comprobado en la app local (contenedor):** el súper administrador otorgó una demo desde la pantalla, la persona aceptó el enlace, entró como administradora de `DEMO · <Empresa>` con 4 productores y 2 lotes de ejemplo, y la tarea registró primer ingreso y día activo.
- **E2 en el CRM hecho** (`main` `0029735` del repositorio del sitio): regla A/B/ABM/C, cola de revisión, provisión firmada, T0–T4 e ingreso de eventos. **Punta a punta en local:** exportadora A → demo → ingreso → eventos → Lead Score 76 → 86; cooperativa A; productor → demo guiada; importador con correo gratuito → revisión → aprobado 3 días → recibe el lote del proveedor de ejemplo. Revisión por rol: solo el súper administrador gestiona demos (los demás roles reciben 403).
- **E3 y correo verificado hechos** (`main` `2fa6ecc` del repositorio del sitio, 2026-12-25):
  - Los cuatro formularios (diagnóstico, demo, contacto y recursos) exigen confirmar el correo desde el enlace que envía el CRM.
  - Tras confirmar sale la bienvenida `w0` (o `dg1`, si viene del diagnóstico) y el contacto entra al embudo según MKT-00 §7.
  - En el sitio: botón «Probar Terra Link 5 días», `/diagnostico?objetivo=demo` y `/condiciones-demo` (borrador), con aceptación obligatoria.
  - Extensión pedida por el prospecto desde T3/T4.
  - **Punta a punta en local, con los formularios reales:** recurso, contacto, demo A provisionada en Terra Link y extensión de 2 días reflejada en `demo_trials`. Detalle: MKT-16 §13.
- **Prueba `mitigations`:** usa ahora un vencimiento relativo (+120 días) y ya no depende del calendario; 6/6 en local. El resto de la validación de `b9b0c9e` sigue igual.
- **`npm run validate` APROBADA sobre `f4982b3`** (2026-12-26), en el contenedor de nube autorizado por el propietario: API 1393/1393, web 27/27, mcp 20/20, E2E 257.
  - El intento anterior, sobre `a736cb4`, falló por una prueba de concurrencia de lotes que dependía del orden de una carrera; se corrigió como candidato nuevo.
  - Las imágenes GDAL se construyeron con paquetes de Ubuntu porque la red no alcanza `deb.debian.org`.
  - [Evidencia](qa/EVIDENCIA_D57_VALIDACION_Y_QA_CORREOS_2026-12-26.md).
- **QA local de todos los correos del CRM** (`main` `2b2f493` del repositorio del sitio), con Mailpit: 58/58 flujos, 64/64 correos y 47/47 plantillas, incluido el enlace de acceso de T0 en la web de Terra Link.
- **Decisiones del propietario (2026-12-26):**
  - SMTP real al final;
  - firma «Equipo Terra Link» y pie legal AGRODEVEC;
  - plan maestro recorrido a finales de enero de 2027 (inicio 2027-01-21);
  - condiciones de la demo como borrador;
  - plantillas aprobadas para la etapa local.
- **Prueba completa de una demo (2026-12-26): APROBADA, 16/16** (repositorio del sitio, `main` `ff8bef6`). Pasos: solicitud en el sitio → confirmación desde el correo → registro y decisión A en el CRM → provisión en Terra Link → T0 con usuario y enlace → el lead crea su contraseña, entra a «DEMO · empresa» y vuelve a entrar con usuario y contraseña → `TRIAL_STARTED` en el CRM → el súper administrador ve la demo (origen CRM, primer ingreso) en *Plataforma → Demos* y la extiende → el CRM registra y cuenta la extensión.
  - El súper administrador tiene todas las acciones que pide el CRM: otorgar, extender, suspender y nuevo enlace, además de reactivar.
  - El código de Terra Link no cambió en esta prueba; las correcciones fueron en el CRM.
  - Detalle: MKT-16 §15 y `docs/marketing/evidencia/demo-completa-2026-12-26/` del repositorio del sitio.
- **2026-12-27 (repositorio del sitio, `main` `a50c4b3`):**
  - El logo oficial de Terra Link, el mismo de esta plataforma (`apps/web/public/brand`), se incorporó al sitio, al CRM y a los correos.
  - El blog tiene una guía para solicitar la demo y cinco artículos de capacidades. La página Plataforma se actualizó.
  - Prueba de Lead Scoring desde la evaluación de la Home y el formulario de demo: APROBADA, 30/30 (MKT-16 §16).
  - Sin cambios de código en Terra Link.
- **Siguiente:**
  - seguir afinando el flujo de demo en local;
  - después, E4 (VPS de demos) y el servidor de correo.

## D-57 — Demo de autoservicio (3–5 días) desde el CRM — diseño (2026-12-24)
- Diseño del flujo: solicitud → diagnóstico obligatorio → puntaje del CRM → regla A (5 días) / B (3 días) / ABM (un clic) / C (revisión) → organización `DEMO · <Empresa>` con el rol del perfil → correos WF-04T → vencimiento y suspensión → eliminación a los 30 días. Documentos: `docs/adr/0010-demo-autoservicio.md` y, en el repositorio del sitio y CRM, `docs/marketing/MKT-16-DEMO-AUTOSERVICIO.md`.
- **Pendiente:** las 8 decisiones del propietario (D-57); entregas E1 (plataforma) y E2 (CRM) pueden avanzar en local cuando se aprueben; E4 necesita el servidor del entorno de demo.
- Sitio (`main` del repositorio del sitio, `c69747a`): franja «Nuevo» tras la portada con descarga directa del conector `.mcpb`; artefacto público regenerado (versión `1797698509-6979`; el visor no sirve `.mcpb`, la descarga funciona en el sitio desplegado).

## Marca AGRODEVEC y publicación en el sitio comercial (2026-12-19)
- **Decisión del propietario:** la empresa se llama **AGRODEVEC**; «AG TECH EC» ya no se usa. Sustituido en CLAUDE.md/AGENTS.md, `package.json`, el autor de la extensión `.mcpb` y las copias S2/S4 de `docs/sources` (nota y hashes nuevos en `docs/sources/README.md`). Se conserva el identificador Android `agtech.terralink.campo` (cambiarlo rompe la actualización de la app instalada).
- **Sitio y CRM (`cyberlandec-oss/CRM-INTERNO-TERRA-LINK`, `main` en `3a664df`):** marca AGRODEVEC en sitio, CRM, correos, documentos y PDF de recursos; cookies con prefijo `agrodevec` que respetan las anteriores. Se publicaron, con texto que no promete conformidad, los asistentes de IA por MCP (Claude Desktop; Claude.ai/ChatGPT web «en piloto»), la doble lectura satelital, los traspasos con origen consentido y la importación de archivos de mapas. El dominio `agtech.ec` y sus correos se mantienen hasta comprar el dominio nuevo.
- **Vista pública:** artefacto del sitio regenerado desde el código (versión `1797659602-bee7`).
- **Pendiente:** dominio definitivo; capturas PNG y manuales PDF del CRM con la marca anterior (requieren regenerarse desde la aplicación); `npm run validate` de A-11 sigue pendiente.

## A-11 — extensión de Claude Desktop (`.mcpb`) para distribuir el conector (2026-12-19)
- `npm run pack:mcpb -w apps/mcp [-- --web]` genera `terra-link-0.2.0.mcpb` (275 KiB) y su SHA-256; Mi cuenta ofrece la descarga si el despliegue la publicó. Comprobado: esquema oficial (`mcpb validate`), servidor empaquetado contra la API real (E2E `asistente-ia-mcp.spec.ts` 4/4) y la tarjeta con y sin archivo publicado; typecheck, lint, build, OpenAPI, mcp 20/20 y web 27/27. `fast-uri` 3.1.8 → 3.1.9 (avisos de seguridad; va dentro del paquete). Suite completa de la API no repetida (solo cambió el lockfile en `fast-uri`; OpenAPI, que lo usa, validado).
- **Pendiente del propietario:** direcciones públicas por omisión, firma del archivo y página donde publicarlo; `npm run validate` local (A-11 sigue sin DONE_LOCAL).

## A-11 fase 2 — conector MCP remoto con OAuth 2.1 para Claude.ai y ChatGPT (D-56) — IMPLEMENTADO Y PROBADO; validación local PENDIENTE (2026-12-19)
- **Pedido del propietario:** «Continúa con la fase 2». Decisiones de diseño D-56 propuestas e implementadas, **desactivadas por defecto** (`OAUTH_ENABLED=false`). `docs/decisiones/A-11-MCP-ASISTENTES-IA.md` § Fase 2.
- **Implementación** (rama `claude/kind-galileo-jrmmqw`, candidato `34cbeca`): migración aditiva `0095` (4 tablas OAuth, solo huellas); la API como servidor de autorización (metadatos, registro dinámico con orígenes permitidos, PKCE S256, audiencia, rotación con detección de reutilización, revocación); credencial `tlo_` con el **mismo alcance cerrado de solo lectura** que el token personal; web `/autorizar` y «Aplicaciones conectadas»; `apps/mcp` modo HTTP (`npm run start:http -w apps/mcp`).
- **Pruebas en un entorno de nube aislado:** typecheck, lint, build y OpenAPI aprobados; API 1369/1380, web 27/27, mcp 20/20, E2E 206/257 (las 62 fallas: importación de parcelas sin lector GDAL, iguales a la fase 1). Propias: 14 de integración, 5 unitarias, 6 E2E, todas aprobadas. [Evidencia](qa/EVIDENCIA_A11_FASE2_MCP_REMOTO_OAUTH_2026-12-19.md).
- **Pendiente del propietario:** `npm run validate` local; publicar API/web/conector por HTTPS para usarlo con Claude.ai/ChatGPT; confirmar orígenes de retorno; SSO en `/autorizar`. No es DONE_LOCAL ni acredita uso real con esos proveedores.


## A-11 — conector MCP de solo lectura para asistentes de IA (D-55) — IMPLEMENTADO Y PROBADO; validación local completa PENDIENTE (2026-12-19)
- **Decisión del propietario (2026-12-19):** D-55, cinco puntos adoptados (local por stdio, token personal, solo lectura, datos minimizados, rama base `feat/archivos-prueba-parcelas`). `docs/decisiones/A-11-MCP-ASISTENTES-IA.md`.
- **Implementación** (rama `claude/kind-galileo-jrmmqw`, candidato `f7ee520`): migración aditiva `0094` (`personal_access_tokens`); tokens `tlp_` de solo lectura limitados a 18 rutas GET (`@TokenScope('mcp:read')`); `apps/mcp` (SDK oficial, stdio, 14 herramientas, 2 prompts, minimización); «Acceso para asistentes de IA» en Mi cuenta.
- **Pruebas en un entorno de nube aislado:** typecheck, lint, build y OpenAPI aprobados; API 1355/1366, web 27/27, mcp 15/15, E2E 200/251. Las 62 fallas son de importación de parcelas por el lector GDAL no disponible en ese entorno (sin acceso a `deb.debian.org`), ajenas al diff. Pruebas propias de A-11: 9 de integración (incluye barrido de la superficie HTTP), 15 unitarias y 4 E2E, todas aprobadas. [Evidencia](qa/EVIDENCIA_A11_MCP_ASISTENTES_IA_2026-12-19.md).
- **No es DONE_LOCAL:** falta `npm run validate` aprobada una vez en el equipo local. No acredita producción, uso real con Claude Desktop/Code ni conformidad EUDR. Fase 2 (Claude.ai/ChatGPT con OAuth) y fase 3 (escrituras con confirmación) no incluidas.

## SAT-08 D6 — cobertura calculada del análisis propio (TL_RASTER) con criterio ESTRICTO — DONE_LOCAL (validado sobre 28d2913, 2026-12-19)
- **Decisión del propietario (2026-12-18):** criterio estricto. Un dataset de **cambio** (Hansen) debe llegar hasta la fecha del análisis; si el dato termina antes, el periodo NO está cubierto. La **línea base** (JRC GFC2020) basta con que su periodo contenga el corte 2020-12-31.
- **Implementación:** migración aditiva `0093` (`satellite_coverage_criteria.dataset_roles`; `{}` = todo CHANGE, así el criterio de Whisp no cambia); `computeCoverage` aplica el rol; `computeForRasterAnalysis` calcula la cobertura de cada análisis propio con los datasets de los productos que usó; `computed_coverage` en la vista de análisis y en `profiles.raster_cross_check` del expediente. Un análisis no completado es `NOT_COMPUTABLE`.
- **Registrado en la base real (verificado en los archivos, no inventado):** extensiones de `HANSEN_GFC` (2001-01-01..2024-12-31, 30 m) y `JRC_GFC2020` (2020, 10 m) = envolvente de las 6 teselas (lon -100..-70, lat -10..10) y criterio `TL_RASTER 1.0.0` con JRC como BASELINE y corte 2020-12-31.
- **Resultado comprobado en despliegue:** CAD-1027213440 → `PARTIAL` (`HANSEN_GFC: PERIOD_NOT_COVERED`, `JRC_GFC2020: OK`). **No hay `COVERED` fabricado**: pasará a `FULL` solo al registrar un dato de cambio posterior que llegue a la fecha del análisis (nueva versión de Hansen con su extensión verificada).
- **Validación:** `npm run validate` APROBADA sobre `28d2913` (`validation-results/2026-12-19T00-41-04-657Z`; unitarias+integración 1154 s, e2e 491 s). Servicios reconstruidos; migración 0093 aplicada.
- **Límites:** la cobertura calculada no declara cobertura del proveedor ni conformidad; no se muestra aún en el panel web.

## SAT-08 F4 (continuación) — alerta de discrepancia con el proveedor principal y prueba e2e del panel — DONE_LOCAL (validado sobre a347257, 2026-12-18)
- **Push:** los 6 commits de F3 y F4 (`2c2069f`..`034608d`) se subieron a `feat/archivos-prueba-parcelas` a petición del propietario (remoto en `034608d`).
- **Alerta de discrepancia:** cada análisis propio (vista y expediente, `primary_comparison`) se contrasta con el último resultado REAL del proveedor principal de la misma versión de parcela. **Solo presencia o ausencia** de pérdida 2021–2024 (años `GFC_loss_year_*` de Whisp frente a la pérdida propia y su cota precautoria): `CONSISTENT`, `REVIEW` (uno ve pérdida y el otro no) o `NOT_COMPARABLE`. **No se comparan magnitudes**: la unidad que devuelve Whisp no está verificada en el contrato. No es comparable cuando el análisis propio usó un buffer de punto (Whisp analiza el punto que recibió, no el mismo círculo: en el DEMO su `Area` es 0), cuando no hay resultado real del principal o cuando no informó pérdida por año. Es una alerta para revisión humana, no un veredicto.
- **Prueba e2e del panel** (`e2e/tests/analisis-raster.spec.ts`, 6 pruebas con la API de análisis simulada en el navegador): resultado completo con alerta de revisión, parcela de punto con su buffer, fuera de alcance, versión anterior, encargo (envía solo `operation_id`, sin geometría) e inglés. Acredita la presentación; no el cálculo.
- **Validación:** `npm run validate` APROBADA sobre `a347257` (`validation-results/2026-12-18T23-56-49-073Z`; unitarias+integración 1507 s, e2e 636,6 s). API, web, worker y analizador reconstruidos; comprobado en despliegue: el análisis de CAD-1027213440 (punto) responde `primary_comparison: NOT_COMPARABLE` por buffer.
- **Pendiente D6 (cobertura propia de `TL_RASTER`):** requiere decisión del propietario sobre qué significa `COVERED` con datos que terminan el 2024-12-31 (Hansen) y una línea base estática de 2020 (JRC). Con la semántica actual (el dataset debe cubrir hasta la fecha del análisis) el resultado sería PARCIAL hasta registrar una versión posterior de Hansen; hace falta además distinguir datasets de línea base de los de cambio. No se registró criterio ni extensiones.

## SAT-08 F4 — análisis propio de parcelas sobre ráster abierto (TL_RASTER) — DONE_LOCAL (validado sobre 69debad, 2026-12-18)
- **Aprobación:** el propietario aprobó D1–D6 de `docs/decisiones/SAT-08-F4-ESPECIFICACION-2026-12-18.md` (2026-12-18). Alcance: Ecuador continental.
- **Qué cambió:** migración aditiva `0092` — `satellite_providers.role` (PRIMARY/CROSS_CHECK) con un SELECTED por rol (Whisp sigue PRIMARY y sin cambios; las cinco consultas de selección filtran `PRIMARY`) y tabla append-only `satellite_raster_analyses`. Endpoints `POST|GET /organizations/:orgId/plots/:plotId/raster-analyses` (permisos `satellite:request`/`satellite:read`; alcance de la parcela; idempotente; un análisis nuevo sustituye al anterior). Regla de borde `fraction` por defecto con respaldo declarado a `center` y cota precautoria `all_touched`; fracción de bosque continua más cifra con umbral explícito (0,5 por defecto); punto → `point_buffer` etiquetado (radio √(A/π) con el área declarada o 112,84 m = tope de 4 ha; más de 4 ha → `NOT_ANALYZABLE`); fuera de la envolvente de Ecuador continental → `OUT_OF_SCOPE`. El analizador acepta `fraction_min`. El expediente de debida diligencia añade `profiles.raster_cross_check` solo si existe (sin análisis el contenido y su hash no cambian) y nunca satisface por sí solo el requisito de deforestación. Pantalla «Verificación propia sobre ráster abierto» en la parcela (es/en).
- **Validación:** `npm run validate` APROBADA sobre `69debad` (`validation-results/2026-12-18T22-28-25-008Z`; unitarias+integración 1905,4 s, e2e 662,3 s). El primer intento sobre el candidato anterior falló en lint (dos `any` en la prueba nueva; registros en `validation-results/2026-12-18T22-25-34-861Z`); la corrección fue un candidato nuevo.
- **Despliegue local:** API, worker, web, migrate y analizador reconstruidos; migración 0092 aplicada. **TL_RASTER seleccionado como CROSS_CHECK** en la base real (responsable: el mismo usuario que seleccionó Whisp; referencia: aprobación D4 en chat 2026-12-18); Whisp PRIMARY/SELECTED intacto.
- **Comprobado en despliegue:** análisis de CAD-1027213440 (punto ficticio, 1,5 ha declaradas): `COMPLETED`, `POINT_BUFFER` de 69,1 m (`DECLARED_AREA`), regla `fraction`, teselas `00N_090W` y `N0_W90`, pérdida desde 2021 0 ha (cota precautoria 0 ha). Es un dato ficticio del DEMO; no es resultado real de una finca.
- **Límites:** señal para revisión, no deforestación ni cumplimiento; la línea base JRC no verifica 0,5 ha, 5 m ni la exclusión de agroforestería (un cacaotal con sombra puede figurar como bosque 2020); resolución de 30 m; el buffer es estimado. La detección automática de discrepancias con Whisp no se implementó: el contraste es humano. Cobertura propia de `TL_RASTER` (D6, criterio y extensiones verificables) **pendiente**: no se registró criterio ni se calculó `COVERED`. Sin Galápagos, sin `treecover2000`, sin prueba e2e de navegador del panel nuevo.

## SAT-08 F4 — especificación redactada, pendiente de aprobación (2026-12-18)
- Documento: `docs/decisiones/SAT-08-F4-ESPECIFICACION-2026-12-18.md`. Alcance **Ecuador continental**. Propone D1 bosque FAO como parámetros declarados con fracción continua (el ráster no verifica 0,5 ha, 5 m ni la exclusión de agroforestería); D2 regla de borde `fraction` con `all_touched` como cota precautoria; D3 punto con `point_buffer` etiquetado (área declarada o tope de 4 ha = 113 m); D4 `role` PRIMARY/CROSS_CHECK con un SELECTED por rol, sin quitar el índice (cinco consultas asumen un único SELECTED); D5 `OUT_OF_SCOPE` fuera del continente; D6 criterio de cobertura propio de `TL_RASTER`.
- Solo documental: sin código, sin validación nueva. No se implementa F4 hasta que el propietario apruebe D1–D6.

## SAT-08 F3 — teselas de ráster abierto descargadas y registradas — DONE_LOCAL (validado sobre 2c2069f, 2026-12-18)
- **Autorización:** descarga de ráster abierto autorizada por el propietario (2026-12-18). Solo de fuentes oficiales; ninguna geometría salió.
- **Registrado (base real, append-only):** Hansen GFC-2024-v1.12 `lossyear` (30 m, CC BY 4.0; producto `321fb033-14c7-4c85-b9d6-b10e7f91a547`, 6 teselas `00N/10N × 080W/090W/100W`) y JRC GFC2020 V4 `forest2020` (10 m, libre con cita; producto `60e5bf9d-d1bf-4517-9d39-d9a00290ea8f`, 6 teselas `N0/N10 × W80/W90/W100`). Cada tesela con SHA-256, tamaño y envolvente leída del archivo. 12 archivos (1,3 GB) en el volumen `raster-data`, montado de solo lectura en el analizador. Script: `e2e/review/sat08-f3-registrar-teselas.mjs`. Se omitió la tesela de Perú (`10S_080W`).
- **Analizador:** la línea base puede ser n veces más fina que la pérdida (JRC 10 m frente a Hansen 30 m, n=3): se promedia cada bloque n×n; una rejilla desalineada se rechaza (`BASELINE_GRID_MISMATCH`). 8/8 pruebas sintéticas.
- **Validación:** `npm run validate` APROBADA sobre `2c2069f` (`validation-results/2026-12-18T19-36-46-374Z`; unitarias+integración 1703,9 s, e2e 675,8 s). Analizador recreado; en la base: 2 productos y 12 teselas.
- **Comprobado con datos reales** (polígonos ficticios de 0,01°, ~123 ha, ~200 ms): sur de Manabí, pérdida desde 2021 0,39 ha (0 ha sobre bosque 2020); Amazonía, 16,07 ha (7,07 ha sobre bosque 2020). Área por píxeles frente a exacta: diferencia <0,5 %.
- **Límites:** no es deforestación ni conclusión; `TL_RASTER` sigue PROPOSED y sin operaciones; no hay análisis de parcelas reales (CAD-1027213440 es un punto). Abiertas para F4: definición de bosque, regla de borde por defecto, geometría punto, levantar el índice «un solo SELECTED».

## SAT-08 F2 — analizador aislado de ráster abierto — DONE_LOCAL (validado sobre 22405a0, 2026-12-18)
- **Qué cambió:** servicio `raster-analyzer` (`infra/raster-analyzer`; GDAL+NumPy; red interna, sistema de archivos de solo lectura, `cap_drop: ALL`, teselas en volumen `raster-data` de solo lectura; sin salida a red externa comprobada) con `POST /analyze` y `GET /health`; cliente `satellite/raster-client.ts`. Calcula píxeles y hectáreas por año de pérdida dentro del polígono con **reglas explícitas** (borde `center`/`all_touched`/`fraction`, año base, año desde, línea base de bosque declarada), nodata aparte, área por latitud (esfera authálica) contrastada con el área exacta en EPSG:6933, mosaico de teselas; rechaza `..`, rutas absolutas, URL, `/vsicurl/` y enlaces simbólicos. No impone definición de bosque ni concluye.
- **Validación:** `npm run validate` APROBADA sobre `22405a0` (`validation-results/2026-12-18T18-10-00-900Z`; unitarias+integración 1090.7 s, e2e 486 s). Nuevo paso `analizador-raster` (7/7 pruebas con rásteres sintéticos en contenedor sin red) y 3 pruebas del cliente.
- **Comprobado en despliegue:** `api → raster-analyzer` responde `/health` y devuelve `422 TILE_NOT_FOUND` sin teselas; el servicio no alcanza la red externa.
- **Límites:** no descarga ráster ni enlaza el análisis con parcelas (F3 y F4). Decisiones SAT-08 §6 aún abiertas: definición de bosque 2020, regla de borde por defecto, datasets del primer alcance, geometría punto, autorización de descarga y levantar el índice «un solo SELECTED».

## SAT-08 F1 — vía propia sobre ráster abierto: contrato y esquema — DONE_LOCAL (validado sobre 1de9cc2, 2026-12-18)
- **Decisión del propietario:** adoptar la vía propia (`decisiones/SAT-08-ANALISIS-RASTER-ABIERTO-LATAM-2026-12-18.md`) como complemento de Whisp y empezar F1. El modo offline del productor no cambia (el análisis corre en el servidor tras sincronizar).
- **Qué cambió (F1, solo contrato y esquema):** migración aditiva `0091` (proveedor local `LOCAL_RASTER`; `TL_RASTER` registrado `PROPOSED`, sin operaciones, sin hosts; tablas append-only `satellite_raster_products` y `satellite_raster_tiles` con licencia, atribución, periodo, resolución, codificación de valores, envolvente y SHA-256) y API de plataforma `POST/GET platform/satellite/raster-products`, `POST platform/satellite/raster-tiles` (idempotente; corrección = registro nuevo que sustituye). No analiza ni descarga nada todavía.
- **Validación:** `npm run validate` APROBADA sobre `1de9cc2` (`validation-results/2026-12-18T17-27-36-538Z`; unitarias+integración 1160 s, e2e 487.8 s). Pruebas nuevas en `satellite-raster-registro.int-spec.ts`.
- **Comprobado en despliegue:** API/worker reconstruidos; migración 0091 aplicada; `TL_RASTER` = `LOCAL_RASTER` / `PROPOSED` / 0 operaciones; Whisp sigue siendo el único `SELECTED`; 0 productos y 0 teselas (nada sembrado).
- **Pendiente (decisiones de SAT-08 §6 aún abiertas):** definición de bosque 2020, regla de borde de píxel, datasets del primer alcance y geometría punto; descarga de teselas (F3, con autorización); servicio Python aislado (F2); levantar el índice «un solo proveedor SELECTED» para poder seleccionar `TL_RASTER` (F4, decisión del propietario).

## Criterio de cobertura de Whisp, opción A — registrado en local (2026-12-18)
- **Decisión del propietario:** opción A de `decisiones/SAT-07-PROPUESTA-CRITERIO-COBERTURA-2026-12-18.md`. Registrado con la cuenta de plataforma: criterio WHISP 1.0.0 (`EUFO_2020` + `GFC_TC_2020`, desde 2020-12-31) y la extensión `GFC_TC_2020` (Hansen GFC 2000-2024 v1.12, ficha oficial citada; rotulada «ENSAYO LOCAL», pendiente de verificación GIS humana). No se registró `EUFO_2020` (límite sur y resolución no figuran en la ficha del JRC) ni TMF (extensión no figura): no se inventan.
- **Comprobado:** cobertura calculada del análisis real de CAD-1027213440 = `NOT_COMPUTABLE` (`EUFO_2020` sin extensión; `GFC_TC_2020` con `PERIOD_NOT_COVERED` porque el periodo publicado termina el 2024-12-31). La cobertura declarada sigue `UNKNOWN`; no se fabricó `COVERED`. Sin cambios de código: no se repitió `npm run validate`.
- **Pendiente:** verificación GIS de `EUFO_2020` (JRC GFC2020 v4: extensión y resolución) y de la correspondencia `GFC_TC_2020`↔Hansen; un periodo que llegue a la fecha del análisis (nueva versión de Hansen o criterio con corte propio).

## Whisp con clave de plataforma — uso real permanente en local (validado sobre a4139cc, 2026-12-18)
- **Decisión del propietario (2026-12-18):** una sola clave de Whisp para toda la plataforma, usada por todas las organizaciones para sus análisis; activación permanente en el despliegue local; datos ficticios del DEMO. `SATELLITE_LIVE_CALLS=enabled` en `.env` (ignorado por git).
- **Qué cambió:** `WHISP_API_KEY` (entorno) llega a API y worker (`docker-compose.yml`); `platformCredential()` en `satellite/runner.ts` la usa cuando la organización solicitante no tiene credencial propia (la propia tiene prioridad). Solo Whisp y solo con llamadas reales activas; ningún otro proveedor la hereda; nunca se devuelve, registra ni audita. Prueba unitaria `platform-credential.spec.ts`.
- **Validación:** `npm run validate` APROBADA sobre `a4139cc` en la repetición única (`validation-results/2026-12-18T15-36-46-526Z`; unitarias+integración 1523.2 s, e2e 531 s). La primera corrida (`…T04-48-55-690Z`) fue FALLIDA solo por `webhooks.int-spec` (timeout de hook tras ~10,7 h con el equipo suspendido; aislada pasa 18/18); se repitió una vez con autorización del propietario.
- **Comprobado en despliegue:** API y worker con `SATELLITE_LIVE_CALLS=enabled` y clave presente. Análisis `FOREST_COVER` de CAD-1027213440 (Cooperativa Río Verde, sin credencial propia, geometría POINT) → trabajo `OPERATIONAL`, `COMPLETED`, `RESULT_AVAILABLE` contra Whisp real.
- **Límites:** la cobertura sigue `UNKNOWN` (sin criterio de cobertura aprobado; Whisp da evidencia, no cobertura calculable); el resultado no es conclusión regulatoria; GFW sigue `PROPOSED`; geometría de la parcela ficticia (punto). Sin cambiar `UNKNOWN` ni resultados históricos.

## Pantalla de consentimiento y reconocimiento del origen (D3 c) y documentación A03 — DONE_LOCAL (validado sobre e4ebdbc, 2026-12-18)
- **Qué cambió:** sección «Origen autorizado» en el detalle del traspaso (`traspasos/[transferId]`): estado del consentimiento y del reconocimiento, huella y la acción del lado que corresponde (emisora: consentir/revocar; receptora: reconocer/retirar, con motivo). Etiqueta de la compuerta actualizada a D4 (a); traducción al inglés. `e2e/review/a03-demostracion.mjs` y docs A03/09/22/evidencia A03 actualizados con nota fechada (el texto histórico se conserva).
- **Validación:** `npm run validate` APROBADA sobre `e4ebdbc` (`validation-results/2026-12-18T03-46-28-412Z`; unitarias+integración 1081.7 s, e2e 656.7 s). Web reconstruida una vez (200).
- **Comprobado en despliegue (TRP-2026-00002):** la emisora ve «Consentido/Reconocido» y el botón «Revocar el consentimiento»; la receptora ve lo mismo y «Retirar el reconocimiento».
- **Límite:** no se ejecutó de nuevo `a03-demostracion.mjs` contra el despliegue ni se probó el clic de revocar/retirar en pantalla (cubierto por la prueba de integración de la API). D2 sigue pendiente.

## Reconocimiento del origen en la receptora — D3 (c) — DONE_LOCAL (validado sobre 33d058a, 2026-12-18)
- **Qué cambió:** migración 0090 (tablas append-only `custody_origin_consents` y `custody_origin_recognitions`; disparador que solo permite origen COMPLETO en un lote de custodia con consentimiento y reconocimiento vigentes sobre la huella del traspaso y origen COMPLETO en la emisora). API: `POST /organizations/:orgId/custody-transfers/:id/origin-consent` (emisora: GRANT/REVOKE) y `/origin-recognition` (receptora: RECOGNIZE/WITHDRAW), idempotentes, con huella obligatoria. Revocar el consentimiento retira el reconocimiento y devuelve el lote a INCOMPLETO. No hereda expediente, riesgo, conclusión ni calidad; D2 sigue pendiente de revisión competente.
- **Decisión:** adoptada por instrucción del propietario («Continúa con D3 (c)»); el origen incompleto de la emisora nunca se vuelve completo.
- **Validación:** `npm run validate` APROBADA sobre `33d058a` (`validation-results/2026-12-18T03-03-41-214Z`; unitarias+integración 1129.8 s, e2e 472 s). Prueba nueva en `custody-transfers.int-spec`.
- **Comprobado en despliegue (TRP-2026-00002):** reconocer sin consentimiento → 409 `ORIGIN_NOT_CONSENTED`; consentimiento de la emisora 200; reconocimiento de la receptora 200; LOT-2026-00002 pasó de INCOMPLETE a COMPLETE (registros rotulados «ENSAYO LOCAL»).
- **Pendiente:** pantalla web del consentimiento/reconocimiento y actualizar `e2e/review/a03-demostracion.mjs` y docs A03/09/22. Un traspaso no es compraventa, exportación ni DDS.

## Salida real de traspasos entre organizaciones — D4 (a) — DONE_LOCAL (validado sobre a460ffb, 2026-12-18)
- **Decisión adoptada por el propietario (instrucción «continúa con la salida real entre organizaciones»):** D4 opción (a) de `decisiones/A03-PROPUESTA-D4-SALIDA-Y-ORIGEN-RECEPTORA.md` §3. La compuerta `TRANSFER_DISPATCH_GATE` (`custody/transfer-gate.ts`) exige lote de la emisora, cantidad positiva y calidad **liberada por decisión humana**; reserva y estado «aceptado» los verifica el preflight. No exige DD aprobada, conclusión de riesgo ni origen COMPLETO (el origen incompleto se conserva INCOMPLETE en ambas organizaciones); no hereda D-34. Sin bypass; cada causa se informa.
- **Validación:** `npm run validate` APROBADA sobre `a460ffb` (`validation-results/2026-12-18T01-54-07-730Z`). Prueba nueva en `custody-transfers.int-spec` (bloquea con calidad rechazada/pendiente; con calidad liberada deja salir sin sustituir la compuerta; el ledger cuadra).
- **Comprobado en despliegue (API real, cuentas demo):** TRP-2026-00002 de LOT-2026-00009 (60 kg) de Cooperativa Río Verde a Exportadora Pacífico: oferta → aceptación → preflight (`TRANSFER_DISPATCH_D4A_OK`) → salida (`IN_TRANSIT`) → recepción de 60 kg → `CLOSED`/`COMPLETE`. El lote receptor LOT-2026-00002 nace `INCOMPLETE` (D3 c sin adoptar: no hereda origen, expediente ni conclusión).
- **Pendiente:** D3 (c) reconocimiento del origen en la receptora y D2 (obligaciones que pasan al receptor); la demostración `e2e/review/a03-demostracion.mjs` conserva el texto de «salida bloqueada» y debe actualizarse. Un traspaso no es compraventa, exportación ni presentación de DDS.

## Recorrido de despacho de EMB-2026-00001 con datos ficticios (2026-12-17, ENSAYO LOCAL)
- **Resultado:** `EMB-2026-00001` quedó **Despachado** en local (Administrador de la cooperativa) tras cumplir TODAS las comprobaciones de `preflightChecks`, sin rebajar ninguna: reservas, calidad liberada, origen, paquete DD aprobado/vigente/exportado (DD-2026-00002, instantánea 6 READY con todos los requisitos MET), evidencias y compuerta `SHIPMENT_DISPATCH`.
- **Pasos con separación de funciones:** soporte aportado a la mitigación y entregado por el Administrador, verificado por el Responsable EUDR; soporte ficticio subido y vinculado a ENT-2026-00004 (Administrador); evaluación 7/8 de riesgo con 8 de 8 reglas evaluadas y sin hallazgos (catálogo 1.0.4); revisión humana resuelta y conclusión humana de ensayo (4 carencias resueltas «no aplica» rotuladas) por el Responsable EUDR; expediente aprobado y paquete interno generado.
- **Límites:** todos los registros son de ENSAYO LOCAL con datos ficticios; no acreditan conformidad EUDR, revisión real, cobertura satelital ni presentación de DDS. La cobertura declarada de Whisp sigue `UNKNOWN`. El catálogo 1.0.4 sigue sin aprobación técnica global.
- **Observación:** quien sube el soporte de entrega necesita permiso de entregas (el Responsable EUDR no lo tiene); y la evaluación se duplicó al pulsar dos veces «Reevaluar» (evaluaciones 5/6 y 7/8), sin efecto en datos.

## Catálogo de riesgo 1.0.3 y 1.0.4 — GEOLOCATION_PROFILE evaluable — DONE_LOCAL (validado sobre 21a5473, 2026-12-17)
- **Cambio:** migración 0089 publica el catálogo 1.0.3 (copia de 1.0.1); la regla `GEOLOCATION_PROFILE` pasa a `geolocation_requirement` y se evalúa con la configuración de geolocalización adoptada (mismo criterio que el requisito del expediente). `NOT_HIT` solo con configuración revisada, aplicable y parcelas conformes; en otro caso `NOT_EVALUABLE`; nunca hallazgo ni conclusión regulatoria. Sin severidad. 1.0.1/1.0.2 no se tocan.
- **Validación:** primer intento sobre `613a87b` FALLIDA (2 pruebas que usaban `GEOLOCATION_PROFILE` como causa no mitigable: `mitigations`, `recorrido-integral`); corregidas en el candidato nuevo `21a5473` (sin cambios de producto). `npm run validate` APROBADA sobre `21a5473` (`validation-results/2026-12-17T22-06-50-692Z`).
- **Despliegue local:** api/web/worker/migrate reconstruidos; 1.0.3 `APPROVED` técnico, regla evaluable; web y Swagger 200.
- **Registros de ENSAYO LOCAL (datos ficticios):** plataforma vincula 1.0.3 al perfil 0.1.1 → catálogo 1.0.4; cooperativa retira 1.0.2 y adopta 1.0.4; evaluación de suficiencia de ensayo del análisis Whisp (Responsable EUDR, distinta de quien lo encargó; cobertura declarada sigue `UNKNOWN`).
- **Comprobado:** Evaluación 4 de LOT-2026-00005 con reglas 1.0.4: 7 de 8 reglas evaluadas; sin evaluar solo `DOCUMENT_EXPIRED`; hallazgo `MITIGATION_UNVERIFIED`.
- **Pendiente para despachar EMB-2026-00001 (sin rebajar requisitos):** verificación de la mitigación por otra persona, soporte de ENT-2026-00004, revisión y conclusión humana del riesgo (Responsable EUDR), `RISK_CATALOG_APPROVED` (1.0.4 sin aprobación técnica global), nueva instantánea aprobada y dato D-34 de la compuerta `SHIPMENT_DISPATCH`.

## 2026-12-17 · Registros de ENSAYO LOCAL para recorrer DD-2026-00002 (NO son datos ni revisiones reales)
Ordenados por el propietario en el chat, solo en la base local `terra_link_importacion_20261130`, con datos ficticios. **Nada de esto es migración, ni debe existir fuera de esta base.**
- **Parcela CAD-1027213440:** superficie declarada FICTICIA de 1,5 ha (versión nueva; geometría de punto conservada); perfil `EUDR_GEO_V1` pasó a «Cumple».
- **Perfil jurídico `0.1.1`:** FICTICIO, declarado de alcance completo, insertado a mano en `legal_profile_versions`/`legal_profile_sources` (sin migración; fuente inexistente). Primero se insertó como `0.0.1` y se borró (con disparadores desactivados y reactivados en una transacción) porque la pantalla ofrece la versión más alta. Revisión de ensayo registrada por plataforma: «ENSAYO LOCAL (sin revisor real)». Adoptado por Cooperativa Río Verde (retirado el `0.1.0`).
- **Revisión de ensayo del perfil `0.1.0`** (parcial) y de la **configuración de geolocalización `0.1.1`** (solo regla técnica activa, aplicable solo a Cooperativa Río Verde, adoptada).
- **Catálogo de riesgo `1.0.2`:** vinculado al perfil `0.1.1` por plataforma; adoptado por Cooperativa Río Verde (retirado el `1.0.0`). Sigue «sin aprobar» globalmente.
- **Whisp:** con autorización expresa del propietario se activó `SATELLITE_LIVE_CALLS=enabled`, se encargó UN análisis `FOREST_COVER` de la parcela ficticia (job `c744a760`, `COMPLETED/RESULT_AVAILABLE`, cobertura `UNKNOWN`) y se **restauró `disabled`** en API y worker (verificado con `printenv`).
- **Estado del expediente:** instantánea 5 con 8 de 16 requisitos cumplidos (`LEGAL_PROFILE` y `GEOLOCATION_PROFILE` cumplidos solo bajo estos perfiles de ensayo). Siguen: análisis satelital (cobertura desconocida; requiere evaluación humana de suficiencia por una persona distinta de quien lo encargó, NO registrada), mitigación sin verificar, soporte de entrega, conclusión humana (Responsable EUDR) y dato de la compuerta `SHIPMENT_DISPATCH`. El despacho de `EMB-2026-00001` sigue bloqueado.

## 2026-12-16 · SAT-07 F4 y F5 — DONE_LOCAL (validado sobre `90eff16`)
- **F4 (`4b6377e`)**: cobertura calculada con criterio versionado y extensiones de datasets verificadas por la plataforma (migración 0087, solo inserción, **sin filas sembradas**), API de plataforma (`SUPER_ADMIN`), cálculo puro FULL/PARTIAL/NONE/NOT_COMPUTABLE, guardado en cada evaluación y tarjeta de la parcela. Sin extensión o criterio → `NOT_COMPUTABLE`.
- **F5 (`90eff16`)**: adaptador GFW de desarrollo (`gfw.ts`), llamadas reales apagadas, GFW sigue `PROPOSED`; migración 0088 solo precisa la ficha (`HISTORICAL_ANALYSIS`). Cobertura siempre UNKNOWN, filas sin interpretar, atribución CC BY 4.0. Contrato y lo NO verificado (campos del SQL, forma de filas, límites, 401/403/429, términos): `docs/decisiones/SAT-07-F5-CONTRATO-GFW-DATA-API.md`.
- **Validación**: `npm run validate` APROBADA sobre `90eff16` (`validation-results/2026-12-17T03-54-51-452Z`): typecheck, lint, build, OpenAPI, unitarias+integración (1391 s) y e2e (561 s).
- **Despliegue local**: api/web/worker/migrate reconstruidos; migraciones 0087 y 0088 aplicadas aditivamente; extensiones 0, criterios 0; GFW `PROPOSED`.
- **Pendiente humano**: poblar extensiones y criterio con fuentes oficiales (GIS/plataforma); leer términos y decidir selección de GFW (D-09, D-14); confirmar campos del SQL; evaluación de suficiencia por otra persona con permiso. `SATELLITE_LIVE_CALLS` sigue deshabilitado.

## SAT-07 F1-F3: suficiencia de la evidencia satelital (2026-12-16, DONE_LOCAL de F1-F3; F4 y F5 pendientes)
Diseño: `docs/decisiones/SAT-07-DISENO-SUFICIENCIA-EVIDENCIA-SATELITAL-2026-12-16.md`. Auditoría previa SAT-06 (dictamen B: Whisp da evidencia útil, no cobertura calculable; `COVERED` era inalcanzable para Whisp).
- **F1 `4b0eccf`** (validate APROBADA): migración `0085` `satellite_evidence_assessments` (append-only, cadena lineal por `supersedes_id`, idempotente), permiso `satellite:assess_evidence` (ORG_ADMIN, EUDR_MANAGER), `POST /satellite/results/{id}/evidence-assessments` y `GET /plots/{id}/satellite/evidence-assessments`. Separación de funciones (quien encargó no evalúa), sintético/ensayo no se evalúa, geometría nueva deja la evaluación vencida sin reescribirla. La cobertura declarada no se toca; la calculada es `NOT_COMPUTABLE` hasta F4.
- **F2 `1b5fc28` + corrección `4e7d090`**: `DEFORESTATION_ANALYSIS` lee la suficiencia vigente (`SUFFICIENT` la satisface aunque se declare `UNKNOWN`; `INSUFFICIENT` manda sobre un `COVERED` ajeno; sin evaluación, solo `COVERED`). Catálogo de riesgo **1.0.1** (migración `0086`, publicado, NO adoptado): copia de 1.0.0 con `SATELLITE_COVERAGE_UNKNOWN` evaluable, sin severidad; da `NOT_HIT` o **`NOT_EVALUABLE`** (no `HIT`, para no cambiar el resultado de quien no adoptó). **Correcciones al diseño:** la versión es 1.0.1 (1.1.0 la usa el flujo de vinculación de perfiles) y la regla da `NOT_EVALUABLE`. La validación de `1b5fc28` FALLÓ en 1 de 1302 (`recorrido-integral` usaba esa causa como no accionable; registros en `validation-results/2026-12-17T01-29-57-009Z`); corregida en `4e7d090`.
- **F3 `6a9e4f5`**: tarjeta «Suficiencia de la evidencia» en la parcela (`apps/web/lib/satellite-suficiencia.tsx`), cuatro conceptos separados, vigente/vencida/sustituida, formulario con motivo, EN, `result.id` en la ficha satelital, 5 pruebas de navegador (API simulada).
- **Validación completa sobre `6a9e4f5`: APROBADA** (`validation-results/2026-12-17T02-03-53-041Z`; incluye `4e7d090`).
- **Despliegue local**: reconstruidos api, web, worker y migrate; `0085` y `0086` aplicadas de forma aditiva sobre `terra_link_importacion_20261130`; catálogo adoptado por la Exportadora sigue en 1.0.0.
- **Comprobado en la parcela real `ENSAYO-WHISP-ART-A`**: la tarjeta aparece bajo los resultados operativos (ninguno de ensayo la lleva), cobertura declarada «desconocida», calculada «no calculable», suficiencia «sin evaluar»; evaluar con quien encargó el análisis devuelve `SEPARATION_OF_DUTIES` (403) y no escribe nada (0 evaluaciones).
- **No hecho / pendiente**: ninguna evaluación de suficiencia registrada (decisión humana de otra persona con permiso); F4 (tabla de extensiones verificadas por el especialista GIS) y F5 (adaptador GFW); sin llamadas externas (`SATELLITE_LIVE_CALLS=disabled`); sin push (los commits siguen locales). DONE_LOCAL no acredita conformidad EUDR ni producción.
## Verificación del correo (D-19), adopción del catálogo de riesgo (D-07.1 en pantalla) y P1-015 — 2026-12-16 — DONE_LOCAL

- **Qué cambió**: (1) migración aditiva `0084` y verificación del correo por enlace de un solo uso (`/cuenta`, `/verificar-correo`): hash SHA-256, caducidad 24 h, reenvío mínimo 60 s, auditoría; `MAIL_TRANSPORT=local` (por defecto fuera de producción) muestra el enlace y marca `LOCAL_LINK`, que **no prueba el control del buzón**; `disabled` (por defecto en producción) no entrega nada; no bloquea el acceso ni cambia permisos; la ruta de confirmación es pública por diseño (el token es la credencial). (2) Tarjeta «Catálogo de reglas de riesgo de esta organización» en `/riesgo`: adoptar o retirar con motivo y confirmación, con el permiso `risk:approve_rules`. Adoptar **no** cumple el requisito «catálogo aprobado bajo perfil jurídico» (exige además un perfil jurídico revisado, D-07.5), no concluye y no recalcula. (3) P1-015 cerrada como DONE_LOCAL por decisión del propietario (no acredita producción ni un piloto real; el conteo 42/60 no se recalcula aquí).
- **SHA validado**: `4b6d105`, `npm run validate` APROBADA (`validation-results/2026-12-16T22-42-48-451Z`). La validación sobre `d5949dc` falló por una sola prueba (el barrido de rutas exigía declarar la ruta pública de confirmación); se conserva y la corrección fue este candidato.
- **Despliegue local**: api, worker y web reconstruidos; migración 0084 aplicada sin tocar datos. Cuentas existentes: sin cambios, siguen entrando igual.
- **Pendiente**: adopción del catálogo en la organización DEMO (la hace el propietario en pantalla); transporte de correo real (SMTP/API con credenciales del propietario) para que la verificación sea `MAIL_LINK`; D-05.B, D-07.5/7.6, P1-005, D-09.B y GUIA/EUDR-IS siguen dependiendo de revisión competente o terceros; teléfono Android físico.
## Pruebas de navegador de la concesión con documentos de la organización — 2026-12-15 — DONE_LOCAL (solo pruebas)

- **Qué cambió**: `e2e/tests/concesion-documentos-organizacion.spec.ts` (3 pruebas): la casilla «documentos de la organización» solo aparece con la de documentos de exportación y la revisión previa y la fila de la concesión la nombran; el destinatario externo ve el RUC aceptado marcado «de la organización exportadora» junto a la lista de empaque, y no el SURO sin aceptar (control: el RUC sí aparece); 390 px sin desborde. Sin cambios de producto.
- **Resultado**: suite de navegador completa sobre `9672d75`: 239 pasadas (8.9 min). No se repitió `npm run validate` completa (no cambió código de producto; la última completa, sobre `c21cacd`, fue APROBADA).
- **No cubierto en navegador**: la sección del expediente con documentos de la organización (solo API con PostgreSQL real).
## Pruebas de navegador de los documentos de la organización — 2026-12-15 — DONE_LOCAL (solo pruebas)

- **Qué cambió**: `e2e/tests/documentos-organizacion.spec.ts` (4 pruebas): la administración aporta el RUC con titular «la propia organización» y no puede aceptarlo ella misma; el Responsable EUDR lo acepta y la lista de verificación pasa de «Pendiente de revisión» a «Aceptado y vigente» (también en `/diligencia`, 390 px sin desborde); el Operador de recepción aporta un soporte desde la entrega con el catálogo acotado a «Soporte de entrega» y no accede a `/documentos`. Sin cambios de producto.
- **Resultado**: suite de navegador completa sobre `cef6e66`: 236 pasadas (8.8 min). No se repitió `npm run validate` completa porque no cambió código de producto (la última completa, sobre `c21cacd`, fue APROBADA).
- **No cubierto en navegador**: casilla de la concesión (documentos de la organización) y sección del expediente con documentos de la organización; solo por pruebas de API con PostgreSQL real.
## Debida diligencia: documentos de la organización en el expediente — 2026-12-15 — DONE_LOCAL

- **Qué cambió**: el contenido de cada instantánea incluye `organization_documents` (versión vigente, SHA-256, estado de revisión, vigencia) solo si la organización tiene documentos propios; el manifiesto los lista como `organization_document_version`, el borrador/paquete interno los referencia con un aviso y la pantalla del expediente los muestra como «informativos». **No son requisitos, no cambian los requisitos ni `READY`** (probado: requisitos y estado idénticos con y sin ellos). Sin documentos de la organización el contenido y su hash quedan como antes. Un cambio en ellos deja la instantánea desactualizada, como cualquier otra sección. Sin migración.
- **SHA validado**: `c21cacd`, `npm run validate` APROBADA (`validation-results/2026-12-15T03-16-32-857Z`), a la primera. Prueba nueva en `dd.int-spec` + 19 suites de expediente/concesiones/riesgo (235 pruebas) en verde.
- **Despliegue local**: api, worker y web reconstruidos, sanos; la lista de verificación sigue visible en `/diligencia`. La sección nueva del expediente aparece al capturar una instantánea de una organización con documentos propios; la organización DEMO no tiene ninguno y no se crearon datos para comprobarlo en pantalla (solo por pruebas con PostgreSQL real).
- **Pendiente**: los mismos pendientes externos de P0-022 (perfil jurídico, catálogo de riesgo, proveedor satelital); confirmar nombres SURO/Agrocalidad/SRI con la autoridad.
## Pendientes de documentos de la organización — 2026-12-15 — DONE_LOCAL

- **Qué cambió**: migración aditiva `0083` (término de concesión `include_organization_documents`: en una concesión de EMBARQUE con documentos de exportación, comparte además los documentos de la organización ya ACEPTADOS por otra persona; explícito, apagado por omisión, no editable); casilla en Concesiones y marca «de la organización exportadora» en la vista del destinatario; tarjeta «aportar soporte» en el detalle de la entrega para el Operador de recepción (el catálogo de tipos le devuelve solo `DELIVERY_SUPPORT`); `e2e/review/revision-por-rol.mjs` cierra el menú con Escape; contraste de nombres con fuentes públicas en `docs/contexto/ANALISIS_…2026-12-14.md`.
- **SHA validado**: `c8d239c`, `npm run validate` APROBADA (`validation-results/2026-12-15T00-57-06-824Z`), a la primera. Pruebas dirigidas nuevas: concesión con documentos de la organización (aceptado/no aceptado, sin el término, sin exportación, no editable, otra cuenta, revocada) y catálogo acotado de recepción.
- **Despliegue local**: api, worker, web reconstruidos; migración 0083 aplicada sin tocar datos. Comprobado: la API y las pruebas de navegador; la casilla nueva de Concesiones no se recorrió a mano para no crear una concesión real.
- **Pendiente**: SURO/Agrocalidad (requisitos), SRI y guía de remisión sin confirmar con la autoridad; `e2e/review/revision-por-rol.mjs` ajustado pero sin ejecutar; el soporte subido por recepción lo vincula otra persona con `document:read`.
## Documentos de la organización exportadora y lista de verificación de exportación — 2026-12-14 — DONE_LOCAL

- **Qué cambió**: migración aditiva `0082` (titular `organization`; 7 tipos nuevos: RUC, SURO, Agrocalidad, IESS, cumplimiento tributario, BPA/orgánico, permiso ambiental); permiso `document:upload_delivery_support` (Operador de recepción, solo soportes de entrega; sin `document:read`); separación de funciones en **todos** los documentos (quien aporta no revisa); `GET export-documents-checklist` y lista de verificación informativa en Documentos y Debida diligencia (no bloquea ni acredita cumplimiento). Análisis: `docs/contexto/ANALISIS_DOCUMENTOS_EXPORTACION_EUDR_ECUADOR_2026-12-14.md`.
- **SHA validado**: `2d13d7f`, `npm run validate` APROBADA (`validation-results/2026-12-14T22-57-17-548Z`): 1284 pruebas API + web + 217 E2E. Cuatro candidatos previos fallaron (variable sin uso en lint; regresión del rol de recepción; traducciones EN; E2E que se autorrevisaba) y se corrigieron como candidatos nuevos.
- **Despliegue local**: api, worker, web reconstruidos; migración 0082 aplicada sin tocar datos; sin respaldos ni seeds. Comprobado en pantalla (sesión del propietario): lista de verificación con responsables por rol en `/documentos` y `/diligencia`; formulario con los tipos nuevos.
- **Pendiente**: pantalla web para que el Operador de recepción suba soportes (hoy solo API); compartir documentos de la organización con el comprador por concesión; fuente del análisis es secundaria (confirmar SURO/Guía/IESS con autoridad); `e2e/review` y `e2e/movil` buscan «Cerrar sesión»/«Cerrar menú» y no se ajustaron. No acredita producción ni conformidad EUDR.

## Menú lateral fijo en escritorio — 2026-12-12 — ajuste de interfaz (solo CSS)

- **Problema:** el menú lateral era una celda de la cuadrícula del layout y se desplazaba junto con el contenido. **Corrección:** en ≥768 px `.tl-sidebar` es `sticky`, a la altura de la ventana (`100dvh`), con scroll propio si el menú es más largo; en móvil sigue el panel fijo existente. Cambio en `apps/web/app/globals.css` (fuente única de estilos).
- **Revisión de toda la plataforma (2026-12-13, cuenta DEMO de administración, 1280×720):** se navegó a las 40 pantallas del menú de la organización más `/organizaciones` y `/cuenta` y se midió tras bajar al final: menú en `top=0`, alto 720 px, `sticky`, cabecera en `top=0`. Las que caben en una pantalla no hacen scroll. `/compartido` usa el diseño de portal sin menú (por diseño). Hallazgo: `/indicadores` desbordaba en horizontal (2243 px) porque envolvía cada par dt/dd en un `<div>` dentro de la cuadrícula `dl.props`, lo que ocultaba 15 px del menú; corregido con `dl.props > div { display: contents }` en `globals.css` y verificado (ancho 1265 px, menú a `top=0`). No se revisaron páginas de detalle con parámetros ni otros roles/idiomas.
- **Comprobado** en la web reconstruida (cuenta DEMO, sin cambios de datos): tras bajar 1544 px la página, el menú queda en `top: 0` con 720 px de alto; la cabecera sigue fija; el menú largo hace scroll interno; el modo plegado conserva la posición; en móvil el panel es `fixed` y se abre en `left: 0`. **No se ejecutó `npm run validate`** (cambio solo de CSS; lint de la web en verde).

## Documentos de exportación del embarque — 2026-12-10 — DONE_LOCAL (decisiones D-1 a D-5 aprobadas por el propietario)

- **Qué cambió:** migración aditiva `0081` (titular `shipment`, 9 tipos orientativos, términos de concesión `include_export_documents` e `include_commercial_documents` no editables), permiso acotado `shipment:attach_document` (EXPORT_MANAGER y ORG_ADMIN), revisión por segunda persona (`SELF_REVIEW_NOT_ALLOWED`), resumen **informativo** en el preflight (no bloquea), rutas del destinatario `…/granted/:id/export-documents`, pantallas (embarque, concesiones, compartido, EN) y OpenAPI (321 rutas). Diseño: `docs/contexto/PROPUESTA_DOCUMENTOS_DE_EXPORTACION_2026-12-10.md`; contrato: `docs/12`.
- **Validación:** `npm run validate` **APROBADA sobre `664f19c`** (118 suites, 1278 pruebas, 232 E2E). Un primer intento sobre `817a5c3` falló en 2 pruebas de satélite que revierten y reaplican migraciones (el `up` de 0081 duplicaba tipos de catálogo); se corrigió con inserción idempotente y se validó de nuevo. Registros: `validation-results/2026-12-10T15-36-35-515Z/`.
- **Comportamiento comprobado tras reconstruir** (`docker compose --profile app up -d --build --wait`, sin respaldos ni cambios de datos salvo la migración aditiva): `node e2e/review/documentos-exportacion-demostracion.mjs` con cuentas DEMO existentes, 15/15 (marcador `ENSAYO-DOCEXP`): el exportador aporta, no sube a productores, no revisa lo suyo, otra persona revisa, el preflight lo informa sin bloquear, el comprador ve solo lo concedido, la factura exige su término, la huella coincide, y revocar corta el acceso.
- **Revisión visual en el navegador (2026-12-11, cuentas DEMO exportador, administración y comprador):** sección del embarque, formulario de concesiones y «Compartido conmigo» se ven y funcionan. Hallazgos corregidos solo en textos de UI (el resumen «Revisa antes de otorgar» no declaraba los documentos ni la factura; el texto introductorio de «Compartido» solo citaba soportes de instantánea) y web reconstruida; **no se repitió `npm run validate`** por ser un cambio de textos, con typecheck y lint de la web en verde. Queda una concesión de ensayo vigente (motivo `ENSAYO-DOCEXP revisión visual`, vence 18/12/2026).
- **No demostrado:** E2E Playwright propios del flujo; que estos documentos sean exigibles, completos o auténticos (los tipos son orientativos y no equivalen a READY ni a una DDS).
- **Siguiente recomendado:** revisión visual de la sección del embarque y de «Compartido» con las cuentas DEMO; luego la siguiente historia del backlog.

## Revisión por rol y cadena de trazabilidad de extremo a extremo — 2026-12-10 — demostración local (no es validación integral)

Commit `d7330b9` en `feat/archivos-prueba-parcelas`, push `d07ede3..d7330b9` sin force: solo alinea el arnés de `e2e/review/` (10 archivos); **sin cambios en `apps/` ni en datos conservados**, por lo que no se repitió `npm run validate`.

- **Matriz por cuenta** (`qa-cuentas-matriz.mjs`): 19 cuentas / 22 contextos en PASS (permisos, menú, lecturas permitidas, accesos prohibidos). Se añadieron al oráculo las rutas `/importar-parcelas` y `/eudr-is`, que ya existían en `apps/web/lib/workspace.tsx`.
- **Revisión visual por rol** (`revision-por-rol.mjs`, Chromium, escritorio y 390 px): 41 entradas, **0 incidencias** tras cinco corridas. Las 20 incidencias iniciales se contrastaron una a una con pantalla y documentos: **ningún defecto de producto**; eran expectativas ligadas a la semilla de octubre o a textos superados (D-32 resuelta el 2026-10-15; Productor con documentos; `SHIPMENT_LINK` «Pendiente»; más productores y parcelas; botón de polígono que aparece al cargar el borrador). Dos casos de mitigaciones se declaran **NO APLICABLE** (exigen la secuencia de corrección de octubre, que ya no está en los datos y no se reprodujo para no alterarlos). Las corridas reescriben `docs/qa/`; se restauró con `git checkout -- docs/qa` tras cada una.
- **Cadena web** (`cadena-integral-web.mjs --marca ENSAYO-CADENA-1210`, cuentas existentes, datos ficticios en el DEMO: ENT-2026-00009, LOT-2026-00012/13): **T1–T8, T10, T13, T14 OK; T9, T11, T12 BLOQUEO ESPERADO; T15 NO DEFINIDO**. Recorre técnico → administración → recepción → calidad → supervisión → fermentación (450 + 30 kg) → inventario conciliado → riesgo → mitigación → expediente (instantánea 1, paquete bloqueado) → embarque con 450 kg reservados (despacho bloqueado) → auditoría → comprador (sin identidad ni geometrías; recurso ajeno 404). T14 usa una concesión otorgada por API (no hay pantalla del propietario).
- **Tramo posterior a `READY`, en base desechable `*_test`** (`npx jest --runInBand cadena-tecnica-completa d34a-despacho`, desde `apps/api`, OpenSSL de Git en el PATH): **2 suites, 15 pruebas aprobadas**. Por las rutas del producto, con perfil jurídico, catálogo, geolocalización, soportes y resultado satelital **sintéticos**, todo se cumple salvo `RISK_NO_BLOCKING_FINDINGS` (depende de D-09.B y D-05.B); solo ese requisito y el `READY` se fuerzan en la base de pruebas, y la suite lo declara. Con ese `READY` pasan aprobación humana, paquete interno con huella, concesiones, presentación de ensayo a EUDR-IS con transporte controlado, desactualización y despacho (acreditación por ítem, reversión total, idempotencia y concurrencia).

Límites: no es `npm run validate`; lo regulatorio de la base desechable es sintético y no acredita conformidad EUDR, presentación oficial de DDS, producción ni Android real; el `READY` por la vía normal sigue sin alcanzarse (decisiones D-05.B, D-07.5/D-37, D-09.B). El traspaso a la Exportadora (T15) mantiene la salida bloqueada (A-03/D4). Los datos ficticios del DEMO no se limpiaron.

## Validación integral sobre `2f34fcf` — 2026-12-10 — DONE_LOCAL

Rama `feat/archivos-prueba-parcelas` en `origin` (`cyberlandec-oss/TERRA-LINK-2025`), push `a99013f..2f34fcf` sin force; HEAD local y remoto coinciden. Commits: `d892f8d` (aviso satelital: una parcela de ensayo autorizada muestra «Ensayo local autorizado con WHISP» en lugar de «Nuevos análisis… deshabilitados», usando `trial_scope`; resto de casos sin cambio) y `2f34fcf` (importación de archivos de coordenadas y puntos desde Excel, es decir, el trabajo descrito en los dos bloques siguientes). **`npm run validate` APROBADA** sobre `2f34fcf` con 0 archivos sin commit, registros en `validation-results/2026-12-10T02-55-09-883Z`: servicios, typecheck, lint, build, OpenAPI validado, unitarias + integración (**115 de 117 suites; 1215 aprobadas, 55 omitidas, 1270 en total**; la web 27/27) y E2E en Chromium (**232 aprobadas**, 8,6 min) con código 0. Esto sustituye la frase «Sin commit ni validación integral» de los dos bloques siguientes para ese trabajo y lo cierra como DONE_LOCAL.

**Segunda validación, con OpenSSL en el PATH (2026-12-10): APROBADA y sin omitidas.** `npm run validate` sobre `aa920c6` (`2f34fcf` más los dos commits solo documentales `d17c421` y `aa920c6`; mismo código funcional), 0 archivos sin commit, con `C:\Program Files\Git\usr\bin` añadido al PATH solo en la sesión; registros en `validation-results/2026-12-10T03-39-08-874Z`. Siete pasos con código 0: unitarias + integración **117 de 117 suites; 1270 aprobadas, 0 omitidas** (la web 27/27; las 55 pruebas TLS ahora se ejecutan y pasan) y E2E en Chromium **232 aprobadas** (8,7 min). Cierra el hueco de cobertura del límite (1) para este código. Para repetirlo, `npm run validate` necesita `openssl` en el PATH; sin él, esas 55 pruebas vuelven a omitirse y el resumen sigue diciendo «APROBADA». No se cambió el script.

Límites: (1) *[Corrida con `2f34fcf`, previa a la segunda validación]* las **55 pruebas omitidas son todas pruebas TLS**, omitidas porque `openssl` no está en el PATH del equipo (`tlsAvailable` en `apps/api/test/tls-fixture.ts` es `false` y usan `describe.skip`): 41 en las suites completas `egress-transporte.spec.ts` y `whisp.spec.ts` (las 2 suites omitidas) y 14 en el bloque «Whisp 2.3.1 · servidor controlado» de `satellite.int-spec.ts`. Comprobado el 2026-12-10 con el OpenSSL de Git (`C:\Program Files\Git\usr\bin`) solo en el PATH de la sesión: las 2 suites unitarias pasan 41/41 (sin OpenSSL, 41 omitidas) y `satellite.int-spec` pasa 42 de 43 con las 14 TLS incluidas (sin OpenSSL, 14 omitidas). La prueba restante falla fuera de `validate` porque el `.env` tiene `SATELLITE_LIVE_CALLS=enabled` y `validate` hace el entorno hermético; las 14 TLS no se aislaron una a una. En esa primera corrida **esas 55 pruebas no se ejecutaron**: eran un hueco de cobertura de la validación integral, no un fallo, y la segunda validación, con OpenSSL en el PATH, lo cerró. (2) Lo anterior es aceptación **local**: no acredita producción, despliegue, Android real ni conformidad EUDR. (3) El aviso satelital se comprobó en el panel del navegador y con lint, typecheck y pruebas web; no se añadió una prueba específica. (4) El análisis WHISP de `ENSAYO-LOCAL-DD-1101` (trabajo `89431aa6-44c5-476e-85ea-2de4eb3d1065`, 2026-12-09) es un ensayo con geometría artificial: alcance `LOCAL_TRIAL`, cobertura `UNKNOWN`, conclusión `NOT_EVALUATED`; no cuenta para D-09 parte B ni para el expediente. Para ejecutarlo se registró la credencial cifrada de WHISP en la organización Río Verde y se autorizó esa parcela en `SATELLITE_TRIAL_PLOT_IDS` (`.env`, no versionado). La activación permanente sigue sin decidirse. El despliegue local en ejecución se reconstruyó antes de los commits (web desde el árbol sucio con el aviso ya corregido); no se reconstruyó tras la validación.

## Puntos X/Y desde CSV de Excel — 2026-11-30

Misma rama. El importador acepta sin modificar una hoja de Excel en Windows-1252 con separador `;` o `,` detectado, punto por fila (≤ 4 ha), decimal perdido leído solo si es inequívoco dentro de Ecuador (aviso por fila), columnas X/Y invertidas señaladas con botón de intercambio y celdas `#¡VALOR!` explicadas. Lector 17/17, ejemplos 24/24, integración 11/11, Chromium 49/51 → 3/3 tras actualizar el texto del aviso de punto. Desplegado `a99013f+sucio`, comprobado con la réplica del archivo del propietario. Sin commit ni validación integral: no DONE_LOCAL. Pendientes: exclusión explícita de filas con error y columna de superficie declarada. [Evidencia](qa/IMPORTACION_PUNTOS_EXCEL_2026-11-30.md).

## Retorno solicitado a archivos de prueba — 2026-11-30

Rama activa `feat/archivos-prueba-parcelas`, base `a99013f10593f184a9eb09af8c914c861a046a8f`. El propietario solicita retirar del recorrido actual las incorporaciones PWA posteriores. Cambios locales anteriores conservados en stash `a400071483bc88e8aa0a0e8c657aea171521f44c`; no se aplican a esta rama. Código API/web sin modificaciones respecto a la base; se añade comprobación de los 24 archivos reales de ejemplo con dos roles. Lector 24/24, integración 10/10, Chromium 50/50, typecheck/lint y builds aprobados. Despliegue local `a99013f+sucio`, esquema público 0080, ready ok, ruta PWA retirada 404 y sin endpoints field-offline en OpenAPI. Base original 0081 conservada; ejecución en copia local verificada de 165 tablas, con registros posteriores resguardados. [Evidencia, configuración local y límites](qa/RETORNO_IMPORTACION_2026-11-30.md). Sin commit/push ni nueva validación integral sobre SHA limpio: no se asigna un nuevo DONE_LOCAL a esta comprobación. Los bloques siguientes son antecedentes.

## Integración y despliegue local vigentes (2026-11-25)

Rama `feat/integracion-importacion-local`, merge de `a56f020` con la versión local preservada en `e82411f`. Código combinado **`00c1c1b84e3f626fdd20a877802b4e6acdfdfe69` VALIDADO Y DESPLEGADO LOCALMENTE**; menú/estilos/idioma conservados byte por byte. Validación integral limpia aprobada: API 1.269, web 27, navegador 180, lector 11; **55 TLS ejecutadas/aprobadas y 0 omitidas** usando OpenSSL de Git solo en PATH de sesión. `/version = 00c1c1b`, ready ok, web 200. [Evidencia, TLS y recorrido PRODUCER a 390 px](qa/INTEGRACION_IMPORTACION_2026-11-25.md). El commit posterior solo documenta; no es la revisión que corre. Sin push, producción ni conformidad EUDR acreditadas. El cierre aislado siguiente se conserva como histórico.

## Cierre local de importación multiformato (2026-11-24)

**DONE_LOCAL** para la ampliación P0-026/P0-009 y el recorrido PRODUCER sobre `e4c3a93b13308e0eddbde65f801f10f82961ea1c`, rama aislada `feat/importacion-done-local`. `npm.cmd run validate` íntegro, árbol limpio: 115 suites/1.214 pruebas API aprobadas, 27 web y 180 Chromium; lector 11/11 adicional. **55 casos TLS omitidos** por falta de OpenSSL, no acreditados. [Evidencia reproducible](qa/CIERRE_IMPORTACION_WORKTREE_2026-11-24.md). No cambia los porcentajes históricos ni acredita producción, Android o conformidad EUDR. No se fusionó ni desplegó este SHA; el árbol original y sus cambios visuales se conservan intactos.

## Estado vigente (2026-10-29)

**Actualización (2026-10-30):** SHA validado y desplegado **`fc8afbd`** (esquema `0073`). Se añadieron el análisis satelital entre organizaciones con autorización por parcela (A-06), la entrega de los soportes de una instantánea al destinatario (A-07), las correcciones del recorrido del Productor y una matriz de **19 cuentas / 22 contextos** (22/22 PASS) con una cadena distribuida (11/11). Un despliegue anterior (`bde5934`) falló en la migración 0072 y se recuperó sin pérdida de datos. Evidencia: `qa/EVIDENCIA_QA_INTEGRAL_CUENTAS_Y_CADENA_2026-10-30.md` y `qa/EVIDENCIA_PRODUCTOR_INCIDENCIA_2026-10-30.md`. Porcentajes aceptados sin cambio (70 % y 68,2 % del MVP).

Este bloque es la entrada al estado actual. Los cortes y resultados fechados que siguen se conservan como **histórico**; no sustituyen esta síntesis. No se vuelven a ejecutar pruebas para conciliar estos documentos.

| Elemento | Estado acreditado o reportado en la evidencia publicada |
| --- | --- |
| Repositorio y rama | `cyberlandec-oss/TERRA-LINK-EUDR-2026` · `fix/next-seguridad-16-4-2`. `main` no contiene esta línea de trabajo. |
| API | Código `70348c7`, validación completa APROBADA (`validation-results/2026-10-29T22-07-43-825Z`), desplegado; esquema `0071`. |
| Web | Código `ac1fdec`, validación completa APROBADA (`validation-results/2026-10-30T02-20-42-906Z`), reconstruida; el panel satelital separa el resultado guardado de la autorización de nuevos encargos. |
| Móvil | Código `70348c7`: altas de productor/parcela, entrega declarada, ubicación, vértices, fotos y soportes PDF/imagen con persistencia, dependencias y sincronización. Pruebas móviles separadas: 63 aprobadas, 1 omitida (`session.api.test.ts`, habilitada con `TL_API_SMOKE=1`). La validación raíz no incluye `apps/mobile`. |
| APK de emulador | `EMULADOR-soportes-70348c7.apk` (x86_64), SHA-256 `e576a82e7b07862cfd4b8b93ca0434a934440f5f21f35b16e28b83126ac27e4e`. Recorridos en emulador y límites en `qa/EVIDENCIA_MOVIL_ALTAS_MAPA_2026-10-28.md`. |
| APK de teléfono | `ARM64-soportes-70348c7.apk` (arm64-v8a), SHA-256 `6be2a0fddea778d6b8f94b052f94788f3db2448647a9b39bf2dfbc2e6d3dcd81`. Compilado y preparado; **no probado en teléfono físico**, que queda al final. |
| Whisp | Ensayo real con **geometría artificial** demostrado una vez: resultado guardado y descargado con huella coincidente. Cobertura `UNKNOWN`, conclusión `NOT_EVALUATED`; se restauraron las llamadas a `disabled` y la selección a desarrollo. No autoriza parcelas reales ni activación permanente. |
| Roles y acceso | Se conservan los 12 roles, las cuentas y las claves vigentes; menú y operaciones según permisos y alcance propio/asignado/organización/concesión. No se ejecuta seed ni se restablecen claves para revisar el entorno. |
| Aceptación | 42/60 requisitos (70 %) y MVP 30/44 (68,2 %), sin nueva aceptación acreditada. Son medidas de requisitos aceptados, **no** de código construido; no hay porcentaje técnico global acreditado. |
| Continuidad y pendientes | `sesiones/REANUDAR_2026-10-20.md` y la lista única `decisiones/CIERRE_E_PENDIENTES_2026-10-29.md`. |

Referencias del cierre: `6c9e2be` (soportes y APK), `063d5e3` (recuperación), `f176e00` (Whisp real artificial), `45e38e1` (consulta web sin nuevos encargos) y `db462c2` (límites y métricas). Los SHA del código desplegado y los de documentación son distintos y no se intercambian. El resultado local de validación se acredita por su registro; GitHub no lo ejecutó.

El panel geográfico actual usa el mecanismo de configuración; las instantáneas históricas no se reescriben. CAD-1027213440 sigue sin superficie declarada o polígono suficiente. No se inventan datos, revisiones ni aprobaciones para obtener `READY`.

La demostración de almacenamiento lleno acredita una ejecución real con conservación y recuperación; que no se produzca de forma determinista es un límite del ensayo, no una función adicional pendiente. La revisión en teléfono, el piloto y las aceptaciones externas siguen separados.

## Cortes históricos conservados

Corte histórico del **2026-10-20** (continuidad de esa fecha; ver «Próxima acción (2026-10-20)»). Repositorio de referencia `cyberlandec-oss/TERRA-LINK-EUDR-2026` (`TERRA-LINK-2025` queda como histórico), rama de trabajo `fix/next-seguridad-16-4-2` (`main` en `03bb2f6`, atrasada). Esta indicación pertenece al corte histórico; el estado vigente está al inicio de este documento.

**Seguimiento por historias (cifras al 2026-10-19, ver `sesiones/REANUDAR_2026-10-19.md`)** (cuenta **historias del MVP**, no esfuerzo):

| Estado | Historias |
| --- | ---: |
| **DONE_LOCAL**, con sus límites de evidencia | **25 de 32** (78,1 %; P0-003 cerrada el 2026-10-17) |
| Abiertas, con implementación parcial | **6** — P0-017, P0-022, P0-023, P0-024, P0-028, P0-029 |
| Piloto **sin ejecutar** | **1** — P0-031 |

**Qué mide y qué no ese 75 %.** Es el **cierre de historias del MVP** con evidencia local, y nada más. **No** es
un porcentaje de cumplimiento de la documentación raíz, que incluye además requisitos de producción, seguridad,
operación, conformidad EUDR y fases posteriores al MVP. Tampoco mide esfuerzo restante: las siete no cerradas no son
intercambiables entre sí ni con las cerradas. Y **DONE_LOCAL** sigue significando lo de siempre: criterios de la
historia cumplidos con pruebas locales, sin acreditar producción, Android real ni conformidad.

**Segunda medida, distinta y necesaria**: la **cobertura demostrada de requisitos** de `03_REQUISITOS.md` es
**25 de 58 — 43 %** (y **25 de 43 — 58 %** si se cuenta solo lo que el MVP se propuso). La diferencia con el 75 %
es exactamente lo que el cierre de historias **no** mide: los 12 requisitos **transversales** —operación,
seguridad, offline, rendimiento, recuperación— que ninguna historia cierra por sí sola, y los 15 de **evolución**,
que nunca estuvieron en el alcance del MVP. Contraste por requisito, con método y denominador:
`docs/decisiones/CONTRASTE_DOCUMENTACION_RAIZ_2026-10-16.md`.

De D-05 solo sigue abierta la parte **B** (aplicabilidad jurídica). De D-07, las partes **5 y 6** (perfil jurídico
y quién concluye).

**D-07 — mecanismos adoptados el 2026-10-15** (migración `0042`): aprobación con permiso propio y **adopción por
organización** separada de la publicación global; **severidad por regla agregada por máximo**, siempre con su
**cobertura**, y `NOT_ASSESSED` cuando no hay hallazgos; desactualización por cambio de datos o de reglas.
**D-07.3 no aplica** (sin pesos).

**Catálogo técnico `1.0.0` PUBLICADO el 2026-10-15** (migración `0043`), con ocho reglas: **cinco con severidad
declarada** (`MATERIAL_OF_UNKNOWN_ORIGIN` y `MASS_BALANCE_INCONSISTENT` CRITICAL; `DATA_MISSING_ORIGIN` y
`GEOMETRY_INVALID` HIGH; `DOCUMENT_EXPIRED` MEDIUM) y **tres sin ella**. Las cinco graduaciones son **decisiones
de producto**, no exigencias de la norma, y así se declara en cada regla. La versión es **inmutable**: cambiar una
severidad es publicar otra. `0.1.0` y `0.2.0` siguen `NOT_APPROVED`, sin severidades: no se migró nada.

**Publicar no es adoptar ni aprobar jurídicamente.** Ninguna organización ha adoptado `1.0.0`, de modo que ninguna
clasifica nada todavía; y `risk_rule_sets.regulatory_profile` es `NULL` en todas las versiones, porque **D-07.5**
(perfil jurídico) y **D-07.6** (quién concluye) siguen pendientes. Por eso el requisito `RISK_CATALOG_APPROVED` del
expediente sigue `NOT_EVALUABLE` incluso adoptando el catálogo, la conclusión regulatoria sigue `UNDETERMINED` por
`CHECK` y el expediente **no** se acerca a `READY`.

> Resultados ajenos a este proyecto: la auditoría inicial del repo `cacao` no aplica a Terra Link 2025.

## Criterio vigente: validación local

GitHub Actions no es requisito en esta etapa (workflow inactivo en `infra/ci/github-actions-ci.yml`). La facturación de GitHub **no es un bloqueo**. **DONE_LOCAL** = criterios de la historia cumplidos con evidencia local (`npm run validate` aprobado + suites de la historia). DONE_LOCAL no acredita producción, Android real ni conformidad EUDR.

Última validación: `npm run validate` **APROBADA** el 2026-10-15, corrida
`validation-results/2026-10-15T20-04-51-326Z` (no versionada): 7 pasos — servicios, typecheck, lint, build, OpenAPI
validado (**193 rutas**), **62 suites y 563 pruebas** de unitarias + integración y **62 pruebas** E2E de navegador.
Acredita los **mecanismos D-07** (migración `0042`) y la presentación de la severidad con su cobertura.
Su resumen anota `commit: 2430053` + 24 archivos sin confirmar: la corrida es **anterior** al commit, como siempre.

Anteriores del mismo día: `2026-10-15T19-47-14-688Z` (62/563 + 62 E2E, antes de corregir la pantalla de riesgo) y
`2026-10-15T18-33-43-757Z` (61 suites, 545 pruebas, 62 E2E, 192 rutas), que acreditó **D-05.A** (perfil
`EUDR_GEO_V1`, migración `0041`) y el cierre de **P0-009** y **P0-010**.

Su resumen anota `commit: b9b94cf` + 18 archivos sin confirmar, que es el contenido de esta entrega: la corrida es
**anterior** al commit, como siempre. Durante la corrida se editó por error un comentario de
`apps/api/src/plots/geo-profile.ts` y **se revirtió de inmediato**, de modo que el árbol probado es el que se
confirma. El método para comprobar esa correspondencia es el de
`docs/qa/EVIDENCIA_D32_D33_2026-10-15.md` §«Correspondencia entre la corrida y el commit».

**Corrida anterior** (`2026-10-15T04-25-29-508Z`, 60 suites / 519 pruebas + 61 E2E): se ejecutó **antes** del
commit final; su resumen anota `commit: 7e62c74` y 31 entradas sin confirmar. El código probado es el que después se guardó como **`2c1ab60`**, y esa correspondencia se
comprobó —padre del commit, 31 segundos de diferencia, y los registros de la corrida mostrando las suites y los
títulos de prueba que solo existen en ese commit— con su límite declarado, en
`docs/qa/EVIDENCIA_D32_D33_2026-10-15.md` §«Correspondencia entre la corrida y el commit». **A la corrida no se le
atribuye un SHA que aún no existía.**

El 2026-10-15, después de esa validación, se ejecutaron además —sin repetir `validate` completa, por tratarse de
código de prueba y documentación— el recorrido integral (**10/10**) y `e2e/tests/productos.spec.ts` completo
**dos veces, en dos ordenaciones distintas** (**24/24** cada una).

La anterior aprobada fue `a779ab3` (`2026-10-15T01-45-25-586Z`, 59 suites / 504 pruebas + 58 E2E). La corrida
intermedia `2026-10-15T03-42-23-936Z` se **conserva FALLIDA**: una expectativa de prueba desactualizada por la
publicación del catálogo `1.6.0`, no un defecto del producto.

**Pendiente de entorno, abierto**: entre el 2026-10-12 y el 2026-10-14 cinco corridas seguidas fallaron, cada una con una
suite distinta superando el timeout de 60 s. La causa no está confirmada; la hipótesis principal es la latencia del disco
USB donde se trasladó el almacenamiento de Docker. Una corrida aprobada **no** la confirma ni la descarta. Diagnóstico y
mediciones en `docs/qa/DIAGNOSTICO_VALIDACION_INESTABLE_2026-10-13.md`.

## Estado por historia

| Historia | Estado | Motivo |
| --- | --- | --- |
| TECH-001 | **DONE_LOCAL (fundamentos)** | Ver tabla; lo funcional pendiente pasa a sus historias |
| P0-001 Organización | **DONE_LOCAL** | Criterios cumplidos; D-18 provisional no afecta el criterio |
| P0-002 Usuarios | **DONE_LOCAL** | Criterios cumplidos con la autenticación vigente; entrega de invitaciones provisional (D-19) registrada |
| P0-003 RBAC y aislamiento | **DONE_LOCAL** (2026-10-17) | Los seis criterios demostrados: catálogo efectivo, permisos por acción/recurso, A→A y A→B, **checks de FK/jobs/objects** (matriz QA-02), **buyer/grants** (concesiones externas con descarga) y **superadmin/elevación** (D-04 supervisada, ligada a la sesión). Validación APROBADA sobre `de7f996`. **D-04 adoptada como política provisional local**: la elevación habilita **una** acción de lectura redactada |
| P0-004 Productor | **DONE_LOCAL** | Brecha de cifrado de identidad resuelta (migración 0006) |
| P0-005 Código y deduplicación | **DONE_LOCAL** | Unicidad concurrente, coincidencia de identidad y revisión sin fusión |
| P0-006 Parcela | **DONE_LOCAL** (brecha corregida el 2026-10-10) | Clasificación de geometría exacta (doc 06) faltaba: detectada al iniciar P0-007, corregida con `plot:read_geometry` y probada antes de volver a declararla cumplida |
| P0-007 Punto GPS | **DONE_LOCAL** con evidencia **simulada**; captura real pendiente de comprobación humana | Ver criterios abajo |
| P1-015 Idiomas/SSO/consumo | **PARCIAL** (actualizada 2026-10-20): **D-54 adoptada** (coste por organización y período en USD con tarifas declaradas, Keycloak local con OIDC+PKCE, inglés con español fuente, rechazo por límites) e **implementada y demostrada** sobre `4f7e635` (validación aprobada: 88 suites, 953 pruebas, 78 E2E; demostración con Keycloak real 21/21; respaldo 0056 verificado). **Pendiente (único elemento original)**: la dependencia «piloto» (P0-031). Tarifa acordada e IdP de un cliente real **no son criterios originales**: configuración comercial a registrar como gates del piloto. SSO **deshabilitado por defecto**; Keycloak detenido | Ver `docs/qa/EVIDENCIA_P1015_COSTE_SSO_IDIOMAS_2026-10-20.md` |
| P0-031 Piloto y operación reproducible | **NO INICIADA** como piloto. Preparación hecha: **recorrido integral** de la cadena en base aislada (10 casos: **once transiciones encadenadas** —incluido el **cierre de entrega con diferencia**, desde el 2026-10-15— y **cinco bloqueos** con su decisión: D-05, D-07, D-09 parte B, expediente y despacho); **QA-16 COMPLETA en sus dos mitades**: respaldo y restauración verificados sobre las 39 migraciones de entonces (hoy el despliegue lleva **40**) (cotejo de 25 tablas, 265 FK, descifrado 18+21 campos sin fallos, objetos 2/2 por clave, tamaño y hash) **y la aplicación operando sobre la copia** en instancia aislada con API y web propias (9 comprobaciones correctas, 3 bloqueos esperados, 0 fallas); **manual de operación y guion de capacitación escritos**. **Sin ejecutar**: volumen de piloto (20–50 productores), Android real, **RPO/RTO con volumen real** y **capacitación impartida** | Ver `docs/qa/MATRIZ_RECORRIDO_INTEGRAL.md`, `docs/qa/EVIDENCIA_QA16_RESTAURACION_2026-10-15.md`, `docs/MANUAL_OPERACION.md`, `docs/qa/CONTRASTE_SEGURIDAD_2026-10-15.md` y `docs/decisiones/DECISIONES-MINIMAS-PARA-CERRAR.md` |
| P0-028 Primer proveedor satelital | **ABIERTA** (2026-10-14): contrato, persistencia, trabajo asíncrono, desenlaces, defensa de salida, permisos y ficha de parcela implementados y probados **sin proveedor seleccionado**. Ningún resultado puede guardarse con conclusión (`CHECK conclusion = 'NOT_EVALUATED'`) y los resultados de fixture quedan marcados `is_synthetic` y no satisfacen ningún requisito. **D-09 parte A adoptada (2026-10-15)**: adaptador Whisp de desarrollo, probado contra servidores controlados, con llamadas reales cerradas por configuración. Bloqueado por **D-09 parte B** (uso real), **D-07** (regla de riesgo evaluable) y **D-42** (contrato de resultado→evidencia; **no** es D-37, que decide la autoverificación). Validación vigente: `e9ffb9f` (57 suites, 472 pruebas, 58 E2E) | Ver `docs/decisiones/P0-028-SATELITE.md` y `docs/qa/EVIDENCIA_P0-028_2026-10-14.md` |
| P0-030 Reportes e indicadores | **DONE_LOCAL** (revisión 5, 2026-10-16). Cerrada tras contrastar el **criterio literal** de cada fuente: el «perfil de destino regulatorio del GeoJSON» que figuraba como bloqueo **no lo exige ninguna fuente** (S1 §97 dice «GeoJSON export»; S1 §16 pide dos rutas y un formato), se había añadido por interpretación y se retira como condición de cierre; la aplicabilidad jurídica sigue siendo **D-05.B** y se registra en `docs/22`. Cerrarla no acredita producción, volumen de piloto ni conformidad EUDR, y nada se probó contra el servicio real del destino. Antes (revisión 4, 2026-10-15). **`plots_valid` ya se calcula**: cuenta el dictamen del perfil `EUDR_GEO_V1` de la versión **vigente**, declara **perfil y versión contados** (y avisa si hay mezcla de versiones) y separa **cumple / no cumple / en revisión / no evaluable / sin evaluar**; las no evaluadas **no entran en el denominador**. Salió de `CRITERION_UNDEFINED` —el criterio ya existe— y pasa a `UNKNOWN` mientras no se ejecute. **Revisión 5 (2026-10-15): la distribución de riesgo ya se calcula.** Con el catálogo `1.0.0` publicado y **adoptado** por una organización, los indicadores clasifican sobre la base de los lotes con severidad y el **lote CRÍTICO se publica en su propio indicador** (`risk_critical`, **extensión declarada de Terra Link**, marcada como tal en pantalla y en la respuesta: no está en la lista de S1 §60). Sin adopción siguen en `UNKNOWN` **citando el motivo real** —publicar no es adoptar—, no una lista de historias pendientes. El perfil **técnico** ya existe (D-05.A) y la exportación declara `regulatory_profile: PENDING / depends_on D-05.B`, de modo que nadie la lea como acreditación. Antes (2026-10-14, revisión 3; `validate` APROBADA sobre `ebb8368`). Demostrado: 11 KPI de §60 con **cinco estados** y conteos `observed`; **seis reportes por entidad de §97** con permiso de **cada dominio del que publican datos**, probado en memoria con permisos arbitrarios; paginación por cursor (520 filas, sin duplicados ni omisiones) y exportación del conjunto completo hasta 20 000 filas, con el tope declarado; **GeoJSON técnico**; **comparación de actividad** por fecha operativa; cobertura histórica corregida; consistencia por instantánea declarada con su alcance exacto. Sin bloqueos propios: `plots_valid` y la distribución por severidad salieron de bloqueo el 2026-10-15, y el «perfil de destino regulatorio» no era un criterio de la historia | Ver `docs/decisiones/P0-030-CRITERIOS.md`, `docs/decisiones/P0-030-REPORTES.md`, `docs/qa/EVIDENCIA_P0-030_2026-10-14.md` y `docs/qa/EVIDENCIA_D07_CATALOGO_1_0_0_2026-10-15.md` |
| P0-029 Movimientos y embarque | **ABIERTA**: reserva/liberación/cancelación en el ledger, preflight y destino en el Lot Hub demostrados; **despacho no demostrado** (bloqueado por D-34, DD READY inalcanzable y calidad pendiente; mecánica probada solo con preflight sintético). `npm run validate` **APROBADA** el 2026-10-14 sobre `ad03b80` (`2026-10-14T02-21-43-641Z`): es la primera completa que incluye esta historia, y no cierra el pendiente funcional. CTE `SHIPMENT` figura INTEGRATED en su sentido de contrato —la operación y su evento existen—, no como despacho acreditado | Ver `docs/decisiones/P0-029-EMBARQUES.md` y `docs/qa/EVIDENCIA_P0-029_2026-10-12.md` |
| P0-027 Web por rol y Lot Hub | **DONE_LOCAL** (2026-10-12): reabierta por la condición de «Parcelas sin ubicación» y el aviso de parcelas restringidas; corregida y `npm run validate` aprobada (`2026-10-12T17-51-31-124Z`) | Ver `docs/decisiones/P0-027-WEB-POR-ROL-Y-LOT-HUB.md` |
| P0-026 Importación Excel | **DONE_LOCAL** (2026-10-12): cinco plantillas (productores, productos, parcelas, entregas, lotes) con criterios originales contrastados; `npm run validate` aprobada sobre el commit. No acredita uso con un Excel real de una asociación | Ver `docs/decisiones/P0-026-IMPORTACION-EXCEL.md` |
| Superficie declarada (P0-006) | **Adopción para desarrollo local** (2026-10-12): actualizarla conserva la geometría vigente; no hereda evaluaciones GIS | Ver `docs/decisiones/SUPERFICIE-DECLARADA-CONSERVA-GEOMETRIA.md` |
| P0-024 Sync | **ABIERTA**: servidor y motor móvil para ubicación y foto; probado en integración y con cliente Node contra la API; sin dispositivo Android (el inventario no es operación móvil: ver `docs/18` P0-024) | Ver criterios abajo |
| P0-023 Captura offline | **ABIERTA**: sesión sin ventana extra, cifrado obligatorio en build nativo y fotos en la base probados en Node; sin ensayo Android real ni SQLCipher en dispositivo | Ver criterios abajo |
| P0-022 Diligencia y paquete | **ABIERTA**: capacidades independientes DONE_LOCAL; aprobación READY y `DD_PACKAGE` con datos reales no demostrables (requisitos dependientes de decisiones y capacidades inexistentes, sin rebajar) | Ver criterios abajo |
| P0-021 Mitigación | **DONE_LOCAL** (criterios originales demostrados); causas que dependen de D-05 o del proveedor satelital no se mitigan (no se simula su resolución) | Ver criterios abajo |
| P0-020 Riesgo | **DONE_LOCAL** para sus criterios originales. Desde el 2026-10-15 el **mecanismo** de severidad existe (D-07.2: por regla, por máximo, con cobertura), pero **ningún catálogo la declara ni está adoptado**, así que toda evaluación sigue saliendo `NOT_ASSESSED` **con su motivo**. La conclusión sigue `UNDETERMINED` por `CHECK` (D-07.5/D-07.6). Reglas dependientes de D-05.B y P0-028 siguen no evaluables | Ver criterios abajo y `docs/decisiones/D-07-PROPUESTA.md` |
| P0-017 Inventario y balance de masa | **Criterios demostrados localmente excepto despacho**; STORAGE integrada (CTE 1.3.0); reserva para embarques demostrada con P0-029 (2026-10-12). **Historia abierta**: el despacho sigue bloqueado (P0-029, D-34) | Ver criterios abajo |
| P0-016 Lotes y procesos | **DONE_LOCAL (2026-10-15)**: criterios originales demostrados localmente; FERMENTATION integrada (CTE 1.2.0) y **DRYING integrada** (CTE 1.6.0) tras adoptar D-32 (humedad en %BH con método y responsable). Siguen pendientes, fuera de los criterios de la historia, los **límites de aceptación** de la humedad y las unidades adicionales de peso (D-32) | Ver criterios abajo y «2026-10-15» |
| P0-012 Entregas y recepción | **DONE_LOCAL (2026-10-15)**: el criterio «diferencias con causa» queda demostrado con el cierre de entregas (D-33 adoptada). Antes: **Capacidades demostradas: verificadas localmente** (entrega, peso recibido, parciales, vínculos, calidad básica como decisión humana, no duplicación). **Historia completa: ABIERTA**, pendiente del criterio «diferencias con causa» (cierre y tolerancias sin política, D-33). Evidencia por criterio abajo (entrega, recepción física parcial, pesaje, soportes, calidad separada, correcciones, compuertas por transición) con decisiones de diseño MVP D-33/34/35 no validadas en campo; cierre por debajo de lo declarado, tolerancias, catálogo de límites, centros asignados e inventario (P0-017) pendientes | Ver criterios abajo |
| P0-025 Auditoría | **DONE_LOCAL** (criterios de la historia sobre los módulos existentes); auditoría de riesgo, entregas, procesamiento, expediente y concesiones pendiente de sus historias; formato de exportación provisional (D-38) | Ver criterios abajo |
| P0-019 Evidencias | **DONE_LOCAL** (criterios de la historia); afirmaciones de lote, análisis ambiental y mitigación esperan sus entidades; uso en riesgo/expediente es P0-020/P0-022 | Ver criterios abajo |
| P0-018 Documentos | **DONE_LOCAL** (criterios de la historia); usa auditoría ya verificada; P0-025 y P0-019 ya cerradas en local | Ver criterios abajo |
| P0-015 Eventos | **DONE_LOCAL** para los criterios internos de la organización (correction_of con efecto real en productor, historial autorizado, reproceso DEAD, fencing); concesiones externas y elevación siguen en P0-003 | Ver criterios abajo |
| P0-014 KDE | **DONE_LOCAL** para catálogo y servicio de validación; 0 compuertas integradas (cada operación lo demuestra en su historia); D-33, D-34 y configuración jurídica pendientes | Ver criterios abajo |
| P0-013 CTE | **DONE_LOCAL** (catálogo versionado y mapeo de lo existente; la integración de cada operación es criterio de su propia historia) | Ver criterios abajo |
| P0-011 Productos | **DONE_LOCAL** (2026-10-10): el criterio pendiente «transformación cambia estado con evento/rendimiento» quedó demostrado con la fermentación de P0-016 (`lots.int-spec.ts`, E2E) | Ver criterios abajo |
| P0-010 Validación GIS | **DONE_LOCAL (2026-10-15)**: la parte técnica ya estaba verificada (`TL_GIS_TECH 1.0.1`) y el criterio pendiente —«umbral debajo/igual/encima probado tras aprobar perfil»— queda demostrado con **D-05.A adoptado** e implementado como `EUDR_GEO_V1` (regla y tabla propias). **Separado y pendiente**: la **aplicabilidad jurídica (D-05.B)** y la **aceptación por el servicio real del destino**, que nunca se ha probado | Ver criterios abajo y `docs/decisiones/D-05-PROPUESTA.md` |
| P0-009 GeoJSON | **DONE_LOCAL (2026-10-15)**: el alcance independiente ya estaba verificado y el criterio «perfil destino» queda demostrado con la **exportación con perfil por productor** (`EUDR_GEO_V1`), que convive con la exportación técnica sin sustituirla. **Separado y pendiente**: **D-05.B** y la **aceptación por el servicio real**; cumplir el perfil técnico no es conformidad | Ver criterios abajo |
| P0-008 Polígono | **DONE_LOCAL** con evidencia de integración (PostGIS real) y navegador **[SIMULADA]**; captura real de campo pendiente | Ver criterios abajo |

### TECH-001 — criterio por criterio

| Criterio (doc 18) | Estado | Evidencia o destino |
| --- | --- | --- |
| Inventario, stack y estructura (ADR-0001), rules mapeadas | Cumplido | ADR-0001, `.claude/rules` |
| Comandos reproducibles | Cumplido | docs/20, `npm run validate` |
| Validación automatizada («CI») | **Cumplido en local**: `npm run validate` sustituye a Actions en esta etapa | docs/20 |
| Migraciones versionadas | Cumplido (0001–0007) | `apps/api/src/db/migrations` |
| OpenAPI ejecutable **validada** | Cumplido: generada y validada en cada `validate` | `npm run openapi -w apps/api` |
| ERD/diccionario contrastados | Cumplido para lo implementado | doc 06 «Esquema implementado» |
| Matriz RBAC real | Cumplido | doc 07 |
| Envolvente de eventos + outbox | Cumplido | doc 08 «Implementación vigente», `events.int-spec.ts` |
| Contenedores (API, web, worker) | Cumplido | docs/20 |
| Catálogos CTE/KDE | **Trasladado** a P0-013 (CTE) y P0-014 (KDE): son funcionalidad de dominio | backlog |
| Framework de reglas / riesgo | **Trasladado** a P0-020 (risk engine) | backlog |
| Ledger de inventario | **Trasladado** a P0-016/P0-017 (ADR-0003) | backlog |
| Reproceso manual de entregas DEAD | Pendiente técnico menor; se hará con el primer consumidor crítico (P0-015/P0-028) | doc 08 |

### P0-003 — criterios

Verificados: catálogo efectivo, permisos por acción y recurso, organización y membresía activas, referencias del mismo tenant, anti-escalamiento, efecto inmediato de revocaciones, ausencia de datos de otra organización, varios roles y organizaciones (`rbac.int-spec.ts`, `members.int-spec.ts`, E2E). **Bloqueados**: concesiones a BUYER/AUDITOR externos (falta contrato de grants) y elevación de SUPER_ADMIN (falta D-04; decisión mínima en docs/22). Jobs y objetos se verificarán cuando existan esos recursos.

### P0-004 — protección de identidad (revisión)

Doc 06 exige «identidad **cifrada**/restringida». Antes solo estaba restringida (brecha registrada). Ahora:
- Documento, teléfono y dirección se guardan con AES-256-GCM por campo. El AAD liga cada valor a su organización, registro y campo; las claves son versionadas, viven solo en `.env` (`PII_*`) y nunca en el repositorio.
- El número de documento tiene un índice ciego (HMAC con clave aparte) para la búsqueda exacta.
- No queda texto plano en la tabla ni en el historial (`producer_versions` cifra por versión).
- La migración 0006 cifra los datos existentes y se detiene sin cambios si faltan claves.
- Se mantiene la restricción por permiso (`producer:read_identity`): cifrado **y** permisos, no uno en lugar del otro.
- Pruebas: `pii.spec.ts`, `producer-identity-encryption.int-spec.ts` (sin texto plano en tablas, eventos ni auditoría; texto cifrado trasladado entre registros rechazado; migración con y sin claves).
- Pendiente operativo: custodia y respaldo de claves fuera del equipo y rotación con re-cifrado (antes de producción).

### P0-005 — criterios

| Criterio | Resultado | Evidencia (`producer-matching.int-spec.ts`) |
| --- | --- | --- |
| Código único por organización bajo concurrencia | 8 altas simultáneas → 1 × 201 y 7 × 409 `PRODUCER_CODE_TAKEN` | «unicidad del código bajo concurrencia» |
| Mismo código en otra organización | Permitido | «normalización del código…» |
| Normalización según contrato | Recorte de espacios; mayúsculas no unificadas (D-21, no bloquea) | ídem |
| Coincidencia de identidad | Mismo tipo y número normalizados → caso PENDING, sin cambios en productores | «coincidencia de identidad…»; mutante de la comparación de tipo detectado |
| Falsos positivos | Otro tipo, otro documento con el mismo nombre, otra organización → sin caso | «falsos positivos…» |
| Revisión asistida sin fusión | Resolver solo cambia el caso; productores intactos; par resuelto no se reabre; auditado | «resolver no fusiona…» |
| Permisos y aislamiento | `producer:review_duplicates` (ORG_ADMIN, MANAGER); técnico y auditor 403; otra org 404; quien registra solo ve el conteo | «permisos y aislamiento…» |
| UI en español | Aviso al registrar; página de revisión con identidad según permiso | E2E «posible duplicado…» |
| Fuera de alcance | Fusión de registros (sin contrato) y reglas no documentadas (D-22) | docs/22 |

### P0-006 — criterios

| Criterio (doc 18 / pedido) | Resultado | Evidencia (`plots.int-spec.ts` salvo indicación) |
| --- | --- | --- |
| FK productor mismo tenant | 422 `PRODUCER_NOT_AVAILABLE` (misma respuesta que fuera de alcance); FK compuesta en BD | «productor de otra organización…» |
| Código único por organización bajo concurrencia | 8 altas simultáneas → 1×201, 7×409 `PLOT_CODE_TAKEN`; mismo código en otra org permitido | «código concurrente…», «mismo código…» |
| Campos del contrato | Productor, código, cultivo obligatorios; nombre, variedad, uso del suelo y ubicación administrativa opcionales (doc 06, S1 §13) | «alta autorizada…» |
| Alta, búsqueda, listado paginado, detalle, edición | Cursor estable; filtros por texto, estado, situación geométrica y productor | API + E2E `parcelas.spec.ts` |
| Control de versión | Dos ediciones simultáneas → 200 + 409; versión geométrica con versión obsoleta → 409 | «conflicto de edición…»; E2E con borrador conservado |
| Geometría histórica y versión actual | `plot_versions` inmutable (trigger), `current_version_id` con FK compuesta; declarada → punto → polígono; la anterior intacta | «versiones geométricas…» |
| Superficie declarada y calculada separadas | Calculada solo para polígonos válidos con geodesia (~1,23 ha para 0,001°); punto sin superficie calculada (CHECK) | ídem |
| Comprobaciones estructurales ≠ validación GIS | 422 por anillo abierto o rango; autointersección guardada NOT_VALIDATED sin área; GPS/importación → 422 | «comprobaciones estructurales…», `geometry.spec.ts` |
| Técnico dentro de sus asignaciones | Solo productores asignados; parcela ajena por id → 404; la reasignación cambia el alcance | «técnico…»; mutante detectado; revisión visual (técnico no asignado) |
| Listados sin parcelas ajenas | ✔ | «listados sin parcelas ajenas…» |
| Historial y baja lógica | `plot_history` append-only; baja conserva versiones; productor de baja no admite parcelas | «baja lógica…» |
| Atomicidad y rollback | Fallos no dejan evento, historial ni auditoría; eventos sin coordenadas | «rollback…» |
| Interfaz (UI-06) | Menú por permiso, listado, alta contextual desde el productor, ficha con situación geométrica, esquema y tabla de coordenadas, navegación productor ↔ parcela; sin botones de GPS/importación | E2E + revisión visual |
| Fuera de alcance | Captura GPS (P0-007), polígono de campo (P0-008), GeoJSON (P0-009), validación GIS y umbral (P0-010, D-05) | — |

### P0-007 — criterios

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| Coordenadas originales, fuente, adquisición, recepción, precisión, actor/organización/parcela/versión | `location_samples` + versión POINT `BROWSER_GEOLOCATION`, en una transacción con historial, evento y auditoría | `location-capture.int-spec.ts` «captura válida…» |
| La fuente no se presenta como GPS | Fuente `BROWSER_GEOLOCATION`; la UI explica que puede ser GPS, Wi-Fi o red | ídem; E2E |
| Fecha de adquisición preservada; recepción del servidor | `captured_at` = `position.timestamp`; `received_at` = `now()`; adquisición en el futuro → 422 | «captura válida…», «coordenadas, fecha y fuente inválidas…» |
| Precisión null explícita, 0 reportado, inválidas | null se conserva; 0 se conserva sin presentarse como perfecta; negativa, texto u omitida → 400 | «precisión…»; vitest `accuracyLabel` |
| Orden longitud/latitud | `ST_MakePoint(lon, lat)`; `ST_X` = longitud, `ST_Y` = latitud | «captura válida…» |
| Punto sin superficie | `area_calculated_ha` NULL; la declarada vigente se arrastra | «captura válida…», «versiones inmutables…» |
| Alcance del técnico y reasignación antes de guardar | No asignado 404; tras reasignar, el anterior 404 y el nuevo 201 | «alcance del técnico…» |
| Acceso entre organizaciones | 404 (ruta e id ajenos) | «acceso entre organizaciones…» |
| Conflicto y doble envío | 409 con muestra conservada; mismo `operation_id` → un efecto (201 + 200 réplica); reutilizado con otros datos → 409 | «doble envío…», «conflicto concurrente…»; E2E |
| Rollback y datos sensibles | Rechazos sin versión ni evento; eventos y auditoría sin coordenadas | «coordenadas, fecha…», «versiones inmutables…» |
| Captura web (UI-07) | Solicitar → revisar → confirmar → resultado; denegado, no disponible, timeout, sin soporte, cancelar; sin guardado automático | E2E `ubicacion.spec.ts` **[SIMULADA]** 8/8 |
| Captura real en este equipo | **No obtenida**: Chromium de Playwright sin proveedor de ubicación (timeout, código 3), con y sin ventana | Pendiente de comprobación humana en Edge/Chrome |

### P0-008 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T16-01-06-176Z`): API 131/131, web 4/4, E2E 30/30, OpenAPI 45 rutas. Revisión visual 23 entradas, 0 incidencias.

| Criterio | Resultado | Evidencia (`polygon-drafts.int-spec.ts` salvo indicación) |
| --- | --- | --- |
| Borrador en servidor, reapertura tras recargar, orden explícito, versión del borrador | `polygon_drafts` + `draft_vertices` (0010); `acquisition_seq`; `row_version` | «recuperación tras recargar»; E2E |
| Muestra por vértice (coordenadas originales, fuente, adquisición, recepción, precisión o null, operation_id) | Append-only | ídem |
| Doble envío idempotente; id reutilizado con otros datos | 201 + 200 réplica; 409 `OPERATION_ID_REUSED` | «doble envío idempotente» |
| Deshacer sin falsear la muestra | Fila en `draft_vertex_exclusions`; UPDATE/DELETE de vértices rechazados por trigger | «deshacer…» |
| Dos pestañas | 409 `VERSION_CONFLICT`, muestra conservada, recarga visible | «dos pestañas»; E2E |
| <3 vértices distintos / repetidos | 422, borrador conservado; repetidos advertidos | «menos de 3…» |
| Cierre sin muestra extra | Anillo cerrado con el primer vértice; 4 muestras → 5 posiciones; `accuracy_m` de la versión null | «cierre sin muestra adicional…» |
| Confirmación atómica e inmutable; cambio posterior = otra versión | Versión POLYGON + borrador CONFIRMED + historial + evento + auditoría en una transacción | ídem |
| Estructura / validez técnica / GIS P0-010 separadas | `storable`, `technically_valid` (ST_IsValid), `NOT_VALIDATED` | ídem; E2E |
| Autointersección | Rechazada (422 `POLYGON_NOT_VALID`, borrador conservado) salvo `keep_invalid_for_review`: sin superficie, motivo en notas, sin reparar (D-26 provisional) | «autointersección» |
| Resumen de precisión completo/mixto/ausente; 0 conservado | `summarizeAccuracy` | unitarias `accuracy-summary.spec.ts`; integración |
| Acceso: `plot:read_geometry`, revalidación por escritura, otra organización | Auditor 403 y sin coordenadas; reasignado 404; membresía desactivada rechazada; org suspendida 403; org ajena 404 | «reasignación y revocación…», «entre organizaciones…» |
| Sin coordenadas en eventos/auditoría | Verificado sobre el payload y `audit_logs` | «cierre…» |
| Rollback sin efectos parciales | Conflicto de versión y fallo forzado en la transacción: sin versión, evento ni cierre | «rollback…» |
| UI (añadir, lista, vista previa, deshacer, revisar, confirmar, estados, teclado, 390 px) | `lib/polygon-capture.tsx` | E2E `poligono.spec.ts` **[SIMULADA]** 4/4; revisión por rol |
| Captura real en campo | **No obtenida** (mismo límite que P0-007) | Pendiente humano en Edge/Chrome |

Límite: la emulación de Chromium siempre informa precisión; «precisión no informada» se prueba solo en integración.

### P0-009 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T17-00-24-210Z`): API 153/153, web 4/4, E2E 36/36, OpenAPI 53 rutas. Revisión visual 24 entradas, 0 incidencias. Perfil documentado en docs/10 §«Perfil de importación GeoJSON».

| Criterio | Resultado | Evidencia (`geometry-imports.int-spec.ts`, `geojson-profile.spec.ts`, E2E `geojson.spec.ts`) |
| --- | --- | --- |
| Import/export autorizado | Escritura: update en alcance + `plot:read_geometry` + org activa; lectura de original/exportación: read + `plot:read_geometry`. Auditor 403; técnico no asignado 404; otra organización 404 | «descarga del original…», «acceso entre organizaciones…», revisión por rol |
| `[lon, lat]` | Perfil RFC 7946; `ST_X` = longitud con ejemplo inequívoco; ejes nunca intercambiados (advertencia `POSSIBLE_AXIS_SWAP`) | integración «Polygon en Feature…», unitaria «orden de ejes» |
| Límites y errores | Bytes, profundidad, componentes, anillos y posiciones configurables; JSON mal formado, tipo, CRS, dimensiones, anillo abierto → 422 comprensible, sin eco ni almacenamiento | unitarias; «archivos fuera del perfil…»; E2E |
| Reintento sin duplicar | `operation_id` en análisis y confirmación; concurrente → una versión (201 + 200) | «doble confirmación…» |
| Revisión previa y versión única | Análisis → revisión (hash, tipo, componentes, huecos, posiciones, validez, advertencias, vista previa) → confirmación atómica con historia, evento y auditoría | «Polygon en Feature…», E2E |
| Original privado e intacto | S3 privado sin URL; SHA-256 del servidor; descarga revalida permisos y verifica el hash | «descarga del original…», E2E (bytes idénticos) |
| Staging y compensación (sin transacción S3+BD) | Fallo de subida → sin fila; fallo de BD → objeto borrado; original ausente → sin versión; descarte con fallo de borrado → barrido | «fallos de almacenamiento…» |
| Validez técnica vs P0-010 | Autointersección sin superficie, solo «conservar para revisión» (D-26), `NOT_VALIDATED`, sin reparar | «autointersección…» |
| Exportación actual/anterior; reimportación | Feature RFC 7946 sin identidad personal y con aviso «no es paquete EUDR»; serialización de 17 dígitos; reimportar conserva `geometry_hash` | «exportación…», E2E |
| Revocación/reasignación tras el análisis | Reasignado 404; membresía desactivada rechazada; org suspendida 403; la importación queda ANALYZED | «revocación o reasignación…» |
| MultiPolygon con huecos y compatibilidad | Versiones previas sin cambios (`source_import_id` NULL) | «MultiPolygon con hueco…», suites P0-006/007/008 en verde |
| **Perfil destino** | **DEMOSTRADO (2026-10-15)** con **D-05.A** adoptado: exportación con perfil **por productor** (variante de nivel de productor del destino), coordenadas con **6 decimales como números**, `Area` solo en puntos y como número, **sin `ProducerName`** (dato personal) ni **`ProducerCountry`** (no se registra país de producción: deducirlo sería inventarlo), y **lista de no exportables con su motivo**, con código propio para «no evaluada» | `geo-profile.int-spec.ts` §exportación (6 casos) |
| Perfil destino — **lo que NO acredita** | **Pendiente, separado**: la **aplicabilidad jurídica** (D-05.B) y la **aceptación por el servicio real del destino**, que no se ha probado nunca. El **período de producción** del Art. 9(1)(d) **no** viaja en el archivo: no hay contrato que diga cómo, y no se inventa la propiedad | — |
| Evidencia visual de precisión null (P0-008) | **[FIXTURE]**: muestras sintéticas enviadas a la API real con `accuracy_m` null; «Precisión no informada» y «(resumen incompleto)» en pantalla | E2E `poligono.spec.ts` |

Correcciones laterales: (1) el motivo de `ST_IsValidReason` incluía una coordenada y P0-008 lo guardaba en `notes` (visible sin `plot:read_geometry`); ahora se elimina en notas, eventos, auditoría y errores. (2) Las vistas de versiones usaban `ST_AsGeoJSON` con 9 decimales; ahora 17 (ida y vuelta exacta).

### P0-010 — criterios (parte técnica)

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T17-37-17-103Z`): API 168/168, web 4/4, E2E 37/37, OpenAPI 54 rutas. Revisión visual 25 entradas, 0 incidencias. Perfil documentado en docs/10 §«Evaluación GIS técnica».

| Criterio | Resultado | Evidencia (`gis-evaluation.int-spec.ts`, `storage-sweeper.int-spec.ts`) |
| --- | --- | --- |
| Geometría, CRS, coordenadas, vacía/degenerada, validez con motivos seguros | Comprobaciones con códigos controlados; ubicación del error solo con `plot:read_geometry` | «inválida…», «vacía y degenerada…» |
| Área solo cuando corresponde | Polígono válido → ha geodésicas; punto → no aplica; inválida → no ejecutada; huecos descontados | «punto sin área; huecos y MultiPolygon…» |
| Duplicados | Igualdad topológica (`ST_Equals`) distinta de igualdad de hash; distinto orden de vértices detectado | «igualdad topológica…» |
| Solapamiento vs contacto | Superficie compartida (DE-9IM) → REVIEW_REQUIRED; solo borde → VALID; sin intersección → VALID | «igualdad topológica…», «solo contacto…» |
| Cobertura de precisión | Completa, mixta, ausente, no disponible (importada) y no aplica | «punto sin área…», «vacía…» |
| Estados y versión de regla | VALID/WARNING/INVALID/REVIEW_REQUIRED con alcance técnico; regla y parámetros guardados | todos |
| Inmutable, versionado y desactualización | Append-only; reevaluar crea otro registro; GEOMETRY_CHANGED, COMPARED_PLOTS_CHANGED, RULES_CHANGED; sin compararse con su propio historial | «resultados inmutables…» |
| Acceso y privacidad | Auditor consulta sin evaluar ni coordenadas; técnico fuera de alcance 404; relaciones fuera de alcance sin identidad; otra organización 404; suspendida 403 | «acceso…», «igualdad topológica…» |
| Reintentos y rollback | `operation_id` concurrente → un registro; fallo forzado → sin evaluación, evento ni auditoría | «reintentos idempotentes…» |
| Errores, logs y NOTICE | NOTICE de PostGIS bloqueado (`client_min_messages=warning`, `ST_IsValidDetail`); errores de base registrados solo con SQLSTATE | «NOTICE de PostGIS…», «reintentos…» |
| Sin reparación destructiva | La evaluación no modifica versiones (plot_versions append-only) | — |
| **Umbral debajo/igual/encima** | **DEMOSTRADO (2026-10-15)** con **D-05.A** adoptado: operador **estricto** (`> 4` exige polígono), **exactamente 4 ha se admite** con aviso de igualdad y **sin banda de tolerancia**; mínimo de 0,0001 ha; comparación sobre el **valor almacenado**, sin reducirlo antes; punto sin superficie **no exportable**; discrepancia declarada/calculada que cruza el umbral → **revisión humana** | `geo-profile.int-spec.ts` (20 casos) |
| Perfil de destino como **dictamen aparte** | **DEMOSTRADO**: regla `EUDR_GEO_V1` con tabla propia y append-only; las evaluaciones `TL_GIS_TECH` **no se migran, ni se recalculan, ni se invalidan** (prueba que compara filas antes y después); los **dos dictámenes se muestran juntos** y pueden discrepar (polígono con hueco: técnico `VALID`, perfil `DOES_NOT_MEET`) | `geo-profile.int-spec.ts`, E2E `geojson.spec.ts` |
| Truncamiento del destino | **DEMOSTRADO**: simulación **hacia cero** en decimal exacto, con coordenadas **negativas**; se valida la geometría **resultante**; **el original no se modifica ni se repara**; el **cierre del anillo** se distingue de los vértices que **colapsan** | `geo-profile.int-spec.ts` (5 casos) |
| Barrido programado (P0-009/D-29) | Worker: huérfanos con gracia y descartados; protección de referenciados bajo bloqueo; tareas reintentables; varios workers sin duplicar | `storage-sweeper.int-spec.ts` 6/6 |

### P0-011 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T18-06-40-557Z`): API 178/178, web 4/4, E2E 42/42, OpenAPI 60 rutas. Revisión visual 26 entradas, 0 incidencias. Contrato en docs/06 y D-31/D-32.

| Criterio | Resultado | Evidencia (`products.int-spec.ts`, E2E `productos.spec.ts`) |
| --- | --- | --- |
| Catálogo de cacao y unidades | Estados de sistema de las fuentes (4) y KG (masa); opciones servidas por la API; sin variedades, calidades, códigos regulatorios ni unidades inventadas | «opciones desde la API…» |
| Códigos por ámbito | Único por organización (mismo código válido en otra); unicidad bajo concurrencia (201 + 409 + 409) | «validaciones…», «consulta y administración…» |
| Unidades explícitas, sin conversión implícita | Respuestas con código, etiqueta, símbolo y dimensión; `conversions: []`; unidad desconocida 422 | «opciones…», «validaciones…» |
| Consulta/administración por rol; entre organizaciones | Recepción consulta, MANAGER no administra, BUYER 403, otra organización 404, suspendida 403 | «consulta y administración…», «organización suspendida…» |
| Edición concurrente e inmutables | `expected_version` (200 + 409); código/estado/unidad → 422 y trigger en BD | «edición concurrente…» |
| Inactivos, historia y referencias protegidas | Desactivar/activar con motivo; inactivo no se edita; sin borrado; historial append-only con instantáneas | «desactivar y activar…» |
| Rollback | Fallo forzado → sin producto, evento ni auditoría | «rollback…» |
| UI-09 | Listado, búsqueda, filtros, alta, edición con conflicto y borrador conservado, confirmación de desactivación, 403 sin enlace, 390 px y teclado | E2E 5/5; revisión por rol |
| **Transformación con evento/rendimiento** | **Pendiente de P0-016/017**: el catálogo impide cambiar estado o unidad por edición; el proceso con evento y rendimiento llega con procesamiento | — |

Corrección de privacidad P0-010 (misma entrega): las evaluaciones ya no devuelven tipo ni cantidad de relaciones fuera del alcance; prueba negativa «privacidad: el técnico no puede inferir…» (vistas indistinguibles con y sin coincidencias ocultas).

### P0-013 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T18-26-11-088Z`): API 183/183, web 4/4, E2E 43/43, OpenAPI 63 rutas. Revisión visual 27 entradas, 0 incidencias.

| Criterio | Resultado | Evidencia (`cte.int-spec.ts`, E2E en `productos.spec.ts`) |
| --- | --- | --- |
| Catálogo versionado de los hitos de las fuentes | 10 hitos de S1 §19 + CLASSIFICATION (docs/08), versión de catálogo 1.0.0, códigos únicos por versión | «catálogo 1.0.0…» |
| Ámbito, consulta y administración | Sistema; consulta con `traceability:read_catalog`; productor 403; no miembro 404; sin rutas de administración (no hay facultad definida) | «permisos y aislamiento…» |
| Referencias estables, vigencia y retirada | `CODE@n` e id; nueva versión retira la anterior sin cambiarla; retirada con motivo; referencias antiguas resolubles | «nueva versión del catálogo…» |
| Auditoría de cambios | Cada publicación queda en `cte_catalog_releases` (inmutable); tablas append-only | «permisos…», «nueva versión…» |
| Rollback | Publicación fallida sin versión, definiciones ni retiradas parciales | «rollback…» |
| Hechos operativos mapeados a eventos existentes | Ningún evento existente es un hito (datos maestros); las 11 operaciones quedan PENDING con evento e historia previstos; el modelo distingue INTEGRATED | «catálogo 1.0.0…», «operación integrada frente a vínculo pendiente…» |
| UI | Consulta de solo lectura con código, descripción, versión, vigencia e integración; sin botones operativos; 390 px y teclado | E2E; revisión por rol |

Justificación de DONE_LOCAL: la aceptación pide el catálogo y el mapeo de los hechos **existentes**; ambos están verificados. La integración de cada operación futura queda como criterio explícito de P0-012/016/017/029 (backlog) y HARVEST/PACKAGING/SALE sin historia se registran en D-33. Mantener P0-013 abierta por operaciones futuras recrearía el ciclo con P0-012, que necesita la capacidad «catálogo de hitos».

GIS: `TL_GIS_TECH 1.0.1` publicada como versión de corrección (el alcance por evaluador cambia el conjunto comparado); registros 1.0.0 inmutables y marcados desactualizados.

### P0-014 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T18-57-26-508Z`): API 195/195, web 4/4, E2E 44/44, OpenAPI 66 rutas. Revisión visual 27 entradas, 0 incidencias.
Fallo intermitente previo (`validation-results/2026-10-10T18-49-29-397Z`): `producers.int-spec.ts` superó 60 s en «búsqueda y paginación…» (la suite tardó 291 s; aislada tarda 12 s). Causa no determinada: sin conexiones pendientes en la base al revisar; hipótesis de contención del equipo durante la corrida. Se conserva la evidencia; no se declara resuelto.

| Criterio | Resultado | Evidencia (`kde-validator.spec.ts` [fixtures], `kde.int-spec.ts`) |
| --- | --- | --- |
| Definición | 62 KDE con código, versión, hito exacto, entidad/campo, tipo, unidad/dimensión, obligatoriedad y condición, regla tipada, responsable, fuente y diferencias | «catálogo 1.0.0…» |
| Validación | Válido, inválido, requerido/opcional ausente, no aplica, condición no evaluable y referencia no verificable; 0/false/""/null distinguidos; sin conversión | unitarias 6/6; «validación con referencias…», «condición entre hitos…» |
| Condición | Verdadera, falsa, desconocida (no equivale a falsa) y no definida en el contrato | unitarias; «condición entre hitos…» |
| Faltantes como faltantes e impedir la transición | `gate.transition_allowed=false` ante bloqueantes; nada se completa | unitarias; «validación…» |
| Versión y responsable | Referencia `CODE@n` a la versión exacta del hito; nueva versión preserva la anterior; hito retirado → 409 para operaciones nuevas | «versionado…» |
| Publicación atómica y esquema cerrado | Publicación fallida sin efectos; reglas fuera del esquema rechazadas | «publicación fallida…»; unitaria de esquema |
| Autorización y privacidad | Productor 403, no miembro 404, referencias fuera de alcance/organización/inexistentes con el mismo código, respuestas sin valores ni datos sensibles | «validación…», «respuestas sin valores…» |
| UI | Consulta por hito (tipo, unidad, obligatoriedad, condición, regla, responsable, fuente, integración) sin formularios; 390 px y teclado | E2E; revisión por rol |
| **Integración en operaciones** | **0 integradas**; cada historia (P0-012, P0-016, P0-017, P0-029) debe demostrar el bloqueo | — |

### P0-015 — criterios (alcance interno)

Validación: `npm run validate` APROBADA a la primera (`validation-results/2026-10-10T19-28-15-559Z`): API 203/203, web 4/4, E2E 45/45, OpenAPI 70 rutas. Revisión visual 28 entradas, 0 incidencias.

| Criterio | Resultado | Evidencia (`event-corrections.int-spec.ts`, `events.int-spec.ts`, E2E) |
| --- | --- | --- |
| Envolvente/versión/tenant/actor/tiempos, append-only | Existentes (TECH-001); actor de la sesión | `events.int-spec.ts` |
| correction_of | Misma organización y agregado, motivo, cadena, sin autorreferencia ni referencias ajenas (también en BD); original inmutable; efecto de dominio real en el productor | «corrección real…», «rechazos…» |
| Idempotencia y concurrencia | Reintento idéntico → réplica (con autorización revalidada); mismo id con otro contenido → 409; 3 correcciones simultáneas → 1; cambio posterior → obsoleta | «idempotencia y concurrencia…» |
| Rollback | Fallo forzado → sin cambio, evento ni auditoría | «rollback…» |
| Historial causal | Por recurso con alcance efectivo, orden y paginación estables, corrección y vínculo al original, campos permitidos, sin identidad ni secretos; tipo desconocido sin campos; reasignación y membresía desactivada retiran acceso | «historial por recurso…» |
| Outbox atómico y consumo idempotente | Fallo de confirmación tras efectos → efectos revertidos; reintento aplica una vez; entrega repetida sin efectos; recibos no se borran | «el consumidor completa sus efectos…» |
| Reproceso DEAD | Autorizado (ORG_ADMIN) con motivo y auditoría; auditor/técnico/otra organización denegados; solicitudes simultáneas → una; historial de intentos y recibos conservados | «DEAD → reproceso…» |
| Fencing de arrendamientos | Un worker con arrendamiento vencido no confirma la entrega reclamada después (LEASE_LOST); efectos una vez | «fencing…» |
| UI | Historial en fichas de productor y parcela; corrección solo con permiso y contrato; original visible y marcado; página de entregas DEAD; 390 px y teclado | E2E; revisión por rol |
| **Concesiones externas y elevación** | **Pendientes en P0-003** | — |

Diagnóstico del timeout de P0-004: `validate` guarda ahora `api-test-timings/` (duración por suite y prueba, fases del arnés —reinicio del esquema, migraciones, arranque, cierre— y consultas ≥ 1 s solo con texto SQL). En esta corrida no reapareció (suite más lenta 11,3 s; 0 consultas lentas). La causa original sigue sin determinar; evidencia en `validation-results/2026-10-10T18-49-29-397Z`. No se aumentó ningún timeout.

### Revisión 2026-10-11 (4) — intento 5 en emulador, vista previa web y prueba negativa

| Punto | Estado | Evidencia |
| --- | --- | --- |
| Recorrido en emulador, intento 5 (APK `184cbfa8`) | Todos los pasos OK salvo almacenamiento lleno | `docs/qa/EVIDENCIA_EMULADOR_INTENTO5_2026-10-11.md` |
| Almacenamiento lleno: error técnico de SQLite al crear borrador | **DEFECTO DE LA APP**, corregido en código; pendiente de APK nuevo | `storageFullMessage` + prueba unitaria |
| APK `184cbfa8` | **NO APTO** (renombrado `NO-APTO-mensaje-almacenamiento-lleno-184cbfa8.apk`) | README móvil |
| Vista previa web móvil (3001) | Funciona; 32/32 pasos en 390 px y escritorio; 3 defectos visuales corregidos | `docs/qa/REVISION_WEB_MOVIL_2026-10-11.md` |
| Prueba negativa sin SQLCipher | OK en emulador: bloqueo antes del login, sin base/token/fotos (etiqueta de variante incorrecta, documentada) | `docs/qa/EVIDENCIA_APK_9996a9b4_Y_NEGATIVA_2026-10-11.md` |
| APK `9996a9b4` (commit `0ba960a`) | **APTO para el ensayo físico**: autoprueba 9/9 y recorrido completo en emulador (intento 6) | idem |
| Teléfono físico | NO EJECUTADO | — |

P0-023 y P0-024 siguen ABIERTAS.

### Revisión 2026-10-11 (3) — recorrido en emulador, prueba negativa y orientación

Móvil (separado de `npm run validate`): `validation-results/2026-10-11T17-08-34-732Z-movil` (typecheck, 25 pruebas de núcleo, recorrido contra la API, bundle Android, expo-doctor). API: solo cambió una prueba (`sync.int-spec.ts` 7/7, lint OK); la última `npm run validate` sigue siendo `validation-results/2026-10-11T07-46-54-839Z`. Evidencia: `docs/qa/EVIDENCIA_EMULADOR_Y_NEGATIVA_2026-10-11.md`.

| Punto | Estado | Evidencia |
| --- | --- | --- |
| Recorrido integrado en emulador | **INTERRUMPIDO** | Login por la interfaz OK; apertura del almacén cifrado falló (defecto real) |
| Defecto SQLCipher + transacción (conexión sin clave) | CORREGIDO EN CÓDIGO, **APK SIN RECOMPILAR** | `apps/mobile/src/adapters/expo.ts`; guardia de disco detuvo Gradle |
| Prueba negativa sin SQLCipher | PREPARADA, **NO COMPILADA** | Variante aislada en `app.config.js`; 2,73 GB libres |
| Sonda de cifrado antes del login | IMPLEMENTADA (sin ejecutar en emulador) | Bloquea sin token/dataset/fotos |
| Orientación visual y aceptación del servidor | DEMOSTRADO | Chromium + `sync.int-spec.ts` |
| APK para el ensayo físico | **NO APTO** (`43f26c95…` contiene el defecto) | Recompilar tras recuperar espacio |
| Teléfono físico | NO EJECUTADO | — |

### Revisión 2026-10-11 (2) — limpieza, build nativo y autoprueba en emulador

Validación web/API: `npm run validate` APROBADA (`validation-results/2026-10-11T07-46-54-839Z`): 290/290 unitarias + integración, 55/55 E2E, OpenAPI 146 rutas. Móvil (separado): `validation-results/2026-10-11T07-58-10-356Z-movil` (typecheck, 24 pruebas de núcleo, recorrido contra la API en contenedor, bundle Android, expo-doctor).

| Punto | Estado | Evidencia |
| --- | --- | --- |
| Limpieza autorizada | HECHA | +5,70 GB en C: (npm); caché Docker 11,25 GB → 0 dentro del disco virtual (sin compactar) |
| Build nativo Android (release, clave de depuración) | GENERADO | APK `e484cf4a…`; SQLCipher en `libexpo-sqlite.so` |
| SQLCipher real | DEMOSTRADO EN EMULADOR | Autoprueba 8/8 (API 30 x86_64) |
| Fallo cerrado sin SQLCipher | PARCIAL | Lógica en el runtime real; sin build nativo sin SQLCipher |
| Copia temporal de subida | DEMOSTRADO EN EMULADOR | Limpieza tras fallo y tras interrupción |
| Salud con escáner caído | DEMOSTRADO | `degraded`, scanner `unavailable` (contenedor e integración) |
| Orientación tras quitar metadatos | DEMOSTRADO (fixtures) | Orientación EXIF conservada; resto eliminado |
| Teléfono físico (captura real, cierre, reinicio, vencimiento, cuentas, almacenamiento, conflictos) | **NO EJECUTADO** | Pasos en `apps/mobile/README.md` § B |

### Revisión 2026-10-11 — escáner, D-41, Expo Go y entorno Android

Validación web/API: `npm run validate` APROBADA (`validation-results/2026-10-11T05-58-21-233Z`): unitarias + integración (API y web) 289/289, E2E 55/55, OpenAPI 146 rutas. Móvil (separado): `validation-results/2026-10-11T05-56-44-934Z-movil (typecheck, 17 pruebas de núcleo, recorrido contra la API en contenedor, bundle Android, expo-doctor)`.

| Punto | Estado | Evidencia |
| --- | --- | --- |
| SCANNER_HOST en docker-compose | CONFIRMADO (commit `761d07f`) | Servicio `api` recreado conservando volúmenes; `printenv SCANNER_HOST` = scanner |
| Foto sintética pendiente → disponible por la API en contenedor | DEMOSTRADO | `docs/qa/evidencia-escaner-contenedor.json` (fase disponible) |
| Escáner inaccesible nunca da limpio | DEMOSTRADO | Fase caído: `FAILED`/`PENDING_SCAN`; fase reintento: `AVAILABLE` tras volver el escáner |
| D-41 adoptada; metadatos sin eludir clasificación | DEMOSTRADO (servidor y Node) | EXIF eliminado en el móvil; `PHOTO_METADATA_PRESENT` en el servidor; título/nombre neutros; eventos y auditoría sin leyenda, nombre ni coordenadas |
| Expo Go solo con fixtures | IMPLEMENTADO (no ejecutado en teléfono) | La app reemplaza cámara y ubicación por fixtures en Expo Go |
| SDK/JDK, build nativo, SQLCipher real, emulador, dispositivo | **NO EJECUTADO** | Bloqueado: 6,3 GB libres en el único disco |

### P0-024 — criterios

Validación web/API: `npm run validate` APROBADA (`validation-results/2026-10-11T05-28-58-923Z`): unitarias + integración (API y web) 289/289, E2E 55/55, OpenAPI 146 rutas; revisión por rol 40 entradas, 0 incidencias (corrida previa FALLIDA por lint en 2026-10-11T05-27-10-806Z, corregida). Móvil (separado): `validation-results/2026-10-11T05-25-49-416Z-movil`. Recorrido cliente-API: foto sincronizada con archivo verificado y escaneado (`AVAILABLE`), conflicto sin efecto, idempotencia y separación de cuentas. **No es validación en dispositivo.**

| Criterio original | Estado | Evidencia |
| --- | --- | --- |
| operation_id estable | DEMOSTRADO | Reintento tras timeout y desde otro dispositivo con el mismo id y hash (`sync.int-spec.ts`, `sync.test.ts`) |
| Dedup por hash | DEMOSTRADO | Mismo id+hash → `DUPLICATE` sin efecto doble; otro hash → `CONFLICT`; hash alterado → `HASH_MISMATCH` |
| Dependencias | DEMOSTRADO | `DEPENDENCY_PENDING` sin bloquear independientes; dependiente de conflicto → `DEPENDENCY_FAILED` |
| Cursor y tombstones | DEMOSTRADO (parcelas) | Cursor de servidor por org/usuario/dispositivo; tombstone al reasignar; cursor ajeno o caducado; bootstrap sin tocar pendientes |
| Conflictos visibles | PARCIAL | Servidor y motor: conflicto con versiones y resolución por nueva operación; **interfaz del dispositivo no ejercitada** |
| Adjuntos | DEMOSTRADO | Registro y archivo separados; integridad SHA-256/tamaño; Documentos (escaneo, permisos); subida incompleta rechazada |
| Revalidación tenant/permisos | DEMOSTRADO | Dispositivo ajeno/otra org/revocado; permisos retirados → `FORBIDDEN` también al reenviar |
| Timeout/retry no duplica inventario | PARCIAL (acotado, 2026-10-28) | Demostrado para versiones de geometría y para altas/declaraciones (`operation_id` estable; la entrega declarada es idempotente por `operation_id`; reintento tras respuesta perdida → DUPLICATE). **Ninguna operación móvil genera ni consume stock** (la entrega es declaración); recepciones, calidad, lotes e inventario no son operaciones móviles y ninguna fuente (RF-23/24, S1 §§45–48, S4 §§5–7) lo exige; si se añadiera una, deberá citarse la fuente y probarse con PostgreSQL real. Pendiente real: comprobación en Android |
| Recorrido integrado | PARCIAL | Cliente móvil en Node contra la API local; **sin dispositivo** |

Defecto de entorno encontrado: la API en contenedor no tenía `SCANNER_HOST` (documentos quedaban sin analizar). Corregido localmente en `docker-compose.yml`, no confirmado en git (archivo raíz).

### P0-023 — criterios

Validación web/API: `npm run validate` APROBADA (`validation-results/2026-10-11T04-45-29-062Z`): unitarias + integración (API y web) 283/283, E2E 55/55, OpenAPI 141 rutas; revisión por rol 40 entradas, 0 incidencias. **No es validación del móvil.** Móvil: typecheck OK; `npm test` 9/9 (Node + SQLite real); `TL_API_SMOKE=1` 1/1 (cliente en Node contra la API local: tecnico1 recibió 5 parcelas, tecnico2 1, ninguna común); bundle Android exportado; expo-doctor 21/21.

| Criterio original | Estado | Tipo de evidencia |
| --- | --- | --- |
| Entidad/cola en transacción local | DEMOSTRADO EN NODE | Unitaria con SQLite real: todo o nada; operation_id estable; dependencias |
| Borradores/fotos/GPS sobreviven cierre y reboot | PARCIAL | Reapertura simulada en Node (nueva instancia, mismos archivos) y caché borrada; **sin cierre forzado ni reinicio en Android** |
| Dataset limitado y separación por cuenta | DEMOSTRADO EN NODE + API | Base y adjuntos por cuenta+organización; dataset según asignación del servidor; otra cuenta no ve capturas |
| Sesión offline definida | **DECIDIDA (2026-10-30, opción A: 1 h)**; ADR-0006 sigue PROPUESTO por el ensayo Android real | D-40 resuelta sin credencial local (propuesta de 7 días no adoptada redactada en `docs/11`, 2026-10-30; la antigua de 72 h se retiró); token no se renueva; revocaciones no detectables offline. Conservar 7 días y sincronizar tras reconectar: probados; capturar de nuevo tras 1 h: no soportado |
| Ensayo Android real (docs/11) | NO EJECUTADO | Este equipo no tiene Android SDK, JDK ni adb; instrucciones en `apps/mobile/README.md` |
| Cifrado local probado en la plataforma | NO EJECUTADO | SQLCipher requiere build de desarrollo; Expo Go queda sin cifrar (lo muestra «Diagnóstico») |

### P0-022 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-11T03-57-59-556Z`): unitarias + integración (API y web) 281/281, E2E 55/55, OpenAPI 140 rutas; revisión por rol 40 entradas, 0 incidencias. Corrida previa FALLIDA conservada (`validation-results/2026-10-11T03-45-52-370Z`): la prueba E2E de P0-022 mostró que, sin evaluación de riesgo, los requisitos de catálogo y conclusión no se listaban; se corrigió el guard (ahora aparecen como pendiente/no evaluable) y se añadió una prueba unitaria. El fallo anterior de arranque E2E (`2026-10-11T02-05-01-152Z`) sigue con **causa no determinada**; no se aumentaron tiempos de espera.

| Criterio original (backlog) | Estado | Evidencia (`dd.int-spec.ts`, `requirements.spec.ts`, E2E, revisión) |
| --- | --- | --- |
| Guards por requisito | DEMOSTRADO | 16 requisitos: MET / PENDING / INVALID / NOT_EVALUABLE; desconocido = no evaluable; porcentaje alto no elimina bloqueos; calidad pendiente, origen incompleto y mitigaciones verificadas no equivalen a aprobación |
| Revisión autorizada | PARCIAL | Iniciar y devolver con motivo, permisos, transiciones inválidas, una aprobación por instantánea (índice único). Aprobar se rechaza con `READINESS_NOT_MET` y la lista de requisitos; la aprobación positiva no puede demostrarse con datos reales |
| Snapshot/manifest | DEMOSTRADO | Captura en REPEATABLE READ; contenido, hash total y por sección, manifest de versiones (lote, entregas, versiones de parcela con hash de geometría, versiones de documento con SHA-256, evidencias, evaluación de riesgo, catálogo, mitigaciones), fecha y autor; append-only |
| Export auditado | PARCIAL | Borrador interno: permiso, auditoría (SUCCESS/DENIED), evento, idempotencia, descarga regenerada desde la instantánea con verificación de hash, redacción de geometrías y documentos PERSONAL_DATA. `DD_PACKAGE`: rechazado sin preparación (probado); éxito solo con fixture sintética en el generador |
| Cambio relevante invalida readiness | DEMOSTRADO | Nueva evaluación de riesgo → instantánea STALE con secciones cambiadas; la instantánea y su paquete no cambian; aprobar/exportar sobre STALE se rechaza |
| Export no marca DDS aceptada | DEMOSTRADO | `submission: NOT_SUBMITTED` en paquete, vista y evento; textos «descargar no es presentar» |

Pendientes reales de P0-022: perfil jurídico (P1-005), D-05, proveedor satelital (P0-028), catálogo de riesgo aprobado, reserva/despacho y embarques (P0-017/P0-029); adjuntos incrustados en el paquete (hoy referencia por versión y SHA-256); política de identidad de productores en el paquete (hoy nunca se copia); un expediente por lote.

### P0-021 — criterios

Validación: `npm run validate` APROBADA en la primera corrida (`validation-results/2026-10-11T02-54-04-972Z`): API 269/269, web 4/4, E2E 54/54, OpenAPI 133 rutas. Revisión por rol: 36 entradas, 0 incidencias. **Fallo anterior de arranque E2E** (`2026-10-11T02-05-01-152Z`: el servidor web de E2E no arrancó en 240 s): **causa no determinada**; puertos libres y sin procesos residuales al revisarlo; no se aumentaron tiempos de espera. No se repitió en las corridas posteriores.

| Criterio original (backlog) | Estado | Evidencia (`mitigations.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Acción ligada a causa | DEMOSTRADO | Evaluación + factor + lote conservados; factores dependientes de D-05/P0-028 rechazados (`CAUSE_NOT_ACTIONABLE`); sin identidad ni coordenadas |
| Assignee / plazo / soporte / criterio | DEMOSTRADO | Responsable activo de la organización con facultad de aportar; plazo; evidencia requerida de la regla; criterio de aceptación documentado por quien crea |
| Aportar soporte | DEMOSTRADO | Versión exacta de documento (disponible, vigente) o evidencia con su versión; adjuntar no verifica; solo el responsable; versión nueva no sustituye ni hereda aprobación (pide revisión) |
| Verificar / rechazar con motivo y permisos | DEMOSTRADO | Ejecutor bloqueado (servicio y trigger de base); rechazo conserva soporte y motivo y abre nueva entrega; decisiones concurrentes: una gana |
| Resolver dispara reevaluación | DEMOSTRADO | Evento `MitigationVerified` → consumidor del outbox → nueva evaluación con disparador; idempotente; un trabajo atrasado no sustituye una evaluación posterior |
| Actualiza pendientes reales | DEMOSTRADO | `MITIGATION_UNVERIFIED` bloquea el cierre de la revisión de riesgo; verificar no elimina otros bloqueos (DATA_MISSING_ORIGIN sigue) ni da por resuelta la causa |

### P0-020 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-11T02-28-47-248Z`): API 265/265, web 4/4, E2E 53/53, OpenAPI 127 rutas; revisión por rol 35 entradas, 0 incidencias. Otra corrida fallida conservada: 2026-10-11T02-23-01-580Z (segundo localizador ambiguo en la E2E de riesgo). Corridas previas fallidas conservadas: `2026-10-11T01-58-59-343Z` (localizador ambiguo en la prueba E2E) y `2026-10-11T02-05-01-152Z` (el servidor web de E2E no arrancó en 240 s por lentitud del equipo; puertos libres; sin pruebas ejecutadas).

| Criterio original (backlog) | Estado | Evidencia (`risk.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Categorías / factores / reglas / snapshot | DEMOSTRADO | 10 categorías de docs/13 (las que no tienen reglas: «sin reglas»); 8 reglas versionadas (0.1.0, NO aprobadas) con fuente, límite y evidencia requerida; instantánea con versiones de datos y evidencias y hash SHA-256 |
| Separar severidad / proceso / conclusión | DEMOSTRADO | Hallazgos técnicos · calidad de datos · resultado de riesgo (severidad NOT_ASSESSED, conclusión UNDETERMINED: CHECK en base) · revisión humana (OPEN → UNDER_REVIEW → RESOLVED) sin cambiar el resultado |
| Faltantes no son score cero | DEMOSTRADO | Sin puntuación; no evaluables → INCOMPLETE como máximo, nunca favorable |
| Reevaluación crea versión | DEMOSTRADO | Número de evaluación creciente; la anterior queda STALE sin modificarse (append-only); un trabajo basado en una evaluación vieja se rechaza (`STALE_BASE`) |
| Factor crítico no se diluye | DEMOSTRADO | Resultado por precedencia: un bloqueante da BLOCKED aunque el resto no tenga hallazgos |
| Autorización | DEMOSTRADO | Requiere alcance de organización completo; otra organización 404; roles sin permiso 403; sin referencias de recursos ocultos |
| Límites declarados | — | TL_GIS_TECH = validez técnica, no deforestación; D-05, satélite (P0-028) y mitigaciones (P0-021) no evaluables; no hay perfil jurídico |

### P0-017 — revisión enfocada (2026-10-10)

Brechas corregidas: (1) ajuste positivo en lote de origen declarado ahora rechazado y cantidad añadida identificada sin trazabilidad; (2) conciliación/incorporación con alcance de organización completo; (3) compuerta STOCK_MOVEMENT guardada por línea y bloqueo real probado. Totales y movimientos ya respetaban el alcance (prueba añadida). P0-017 sigue **abierta** por reserva/despacho (P0-029).

### P0-017 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-11T01-20-07-037Z`): API 259/259, web 4/4, E2E 52/52, OpenAPI 122 rutas. Corrida previa fallida conservada: `2026-10-11T01-15-41-630Z` (expectativas de catálogo CTE/KDE/RBAC desactualizadas; código correcto). Revisión por rol: 34 entradas, 0 incidencias. DEMO incorporado al ledger por la migración 0024 (2 entradas por recepción, 2 asignaciones, 2 reservas, 1 cierre) y conciliado sin diferencias.

| Criterio original (backlog) | Estado | Evidencia (`inventory.int-spec.ts`; `lots.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Ledger | DEMOSTRADO | Única fuente de existencia/reserva/disponible para recepciones, asignaciones, procesos y movimientos; append-only; trigger diferido de saldos; referencias exactas, actor y `operation_id` |
| Merma | DEMOSTRADO | Con motivo; nunca sobre lo reservado; pérdida de proceso registrada una sola vez |
| Traslado | DEMOSTRADO | Conserva el total de la organización; centro de otra organización 404; lo reservado no se traslada; asignación de ubicación pendiente |
| Reserva/despacho | Reserva **DEMOSTRADA** (P0-029, 2026-10-12); despacho **NO DEMOSTRADO** | Reservas de proceso y de embarque reducen disponible, no existencia. El despacho está bloqueado por D-34 y por DD READY (P0-029) |
| Ajuste con motivo | DEMOSTRADO | Solo `stock:adjust`; nunca por debajo de lo reservado; no opera sobre recepciones; historia intocable |
| 800 → 750 + 50 válido, exceso rechazado | DEMOSTRADO | Existencia total −50 una sola vez; 3 líneas en el cierre; excesos rechazados (P0-016) |
| Concurrencia: sin doble consumo ni saldo negativo | DEMOSTRADO | Traslados y mermas simultáneos (201/409); reservas y cierres concurrentes; red de seguridad en base |
| Datos existentes | DEMOSTRADO | Incorporación idempotente (repetida no crea nada); conciliación informa diferencias sin ajustes |

### P0-016 — criterios

Validación: `npm run validate` APROBADA (`validation-results/2026-10-11T00-46-10-001Z`): API 254/254, web 4/4, E2E 51/51, OpenAPI 115 rutas. Corridas previas fallidas conservadas: `2026-10-11T00-36-27-453Z` (prueba unitaria usaba «lot» como entidad aún no verificable) y `2026-10-11T00-40-31-876Z` (E2E de hitos esperaba CTE 1.1.0): expectativas desactualizadas, código correcto. Revisión por rol: 33 entradas, 0 incidencias.

| Criterio original (backlog) | Estado | Evidencia (`lots.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Lote con inputs/outputs/run | DEMOSTRADO | Asignaciones parciales con referencias exactas (pesaje vigente, versión de recepción); proceso con reserva, consumo, salidas y pérdida |
| DAG sin ciclos | DEMOSTRADO | Trigger en todo enlace (incluido uno posterior insertado por fuera); lotes de salida cerrados a entradas; aristas append-only |
| Origen conservado en salida | DEMOSTRADO | Upstream hasta entrega, productor y parcela; «Origen incompleto» separado y propagado; sin mezcla (D-39.1) |
| Cierre atómico | DEMOSTRADO | Rollback completo; doble cierre concurrente y reintento → una salida; balance 800 → 750 + 50 y rechazo de 760+50, 750+60, 900+0, 750+49,999999 |
| Consulta upstream/downstream con cantidades y permisos | DEMOSTRADO | Solo nodos legibles; sin `delivery:read` no aparecen recepciones ni productores, sin conteos ni marcadores |
| Sin doble uso | DEMOSTRADO | Asignaciones y reservas concurrentes (201/409); corrección compitiendo con asignación; triggers de red de seguridad |
| Integración FERMENTATION/DRYING (nota del backlog) | FERMENTATION **sí** (2026-10-10); DRYING **sí** (2026-10-15) | Hasta el 2026-10-14: secado se iniciaba y el cierre quedaba bloqueado (`DECISION_PENDING`) aunque se enviara humedad. Con D-32 adoptada, el cierre se ejecuta con humedad en `%BH`, método y responsable, publica `ProcessingRunClosed` y DRYING pasa a INTEGRATED (CTE 1.6.0) |

### P0-012 — revisión enfocada por criterio original (2026-10-10)

Criterio de aceptación del backlog: «entrega declarada, peso recibido, recepción parcial/completa, diferencias con causa, vínculos válidos y quality básica; confirmar repetido no crea doble stock». No se eliminó ningún requisito.

| Criterio original | Estado | Evidencia | Pendiente real |
| --- | --- | --- | --- |
| Entrega declarada | DEMOSTRADO | `deliveries.int-spec.ts` «compuertas KDE reales…», «periodo de cosecha…»; E2E P0-012 | — |
| Peso recibido | DEMOSTRADO | «entrega y recepción sin documento…» (pesaje con método, KG, fecha y responsable de la sesión) | — |
| Recepción parcial / completa | DEMOSTRADO (parcial, «recibida por lo declarado», exceso señalado) | «recepciones parciales…», «total recibido… correcciones» | **Resuelto el 2026-10-15**: el cierre explícito existe (`POST deliveries/:id/close`), con motivo obligatorio ante cualquier diferencia |
| Diferencias con causa | **DEMOSTRADO (2026-10-15)** | `d32-d33.int-spec.ts`: cierre sin diferencia, por debajo y por encima; motivo obligatorio en ambos signos; permisos, aislamiento, concurrencia, rollback; recepción posterior rechazada; justificación desactualizada con historial conservado. En navegador: `productos.spec.ts` (D-33 en pantalla) | Límites de aceptación de calidad (D-33, siguen pendientes) y comprobación con operadores reales |
| Vínculos válidos | DEMOSTRADO | Ajenos/inexistentes 404; parcela de otro productor; centro de otra organización; documento de otro titular o tipo | — |
| Quality básica | DEMOSTRADO como **decisión humana registrada** | «calidad…»: muestra durante/después, pendiente, liberar/rechazar con responsable | Catálogo publicado de parámetros/límites: no existe; la referencia de límites es **declarada, no verificada** (KDE 1.2.0) |
| Confirmar repetido no crea doble stock | DEMOSTRADO como «no duplica recepción ni cantidad» | «reintentos…», «total recibido…» (correcciones concurrentes 201/409, rollback) | No hay stock ni ledger (P0-017): ninguna cantidad es inventario disponible |

Comprobaciones de esta revisión (pruebas añadidas):
- **Contrato de calidad**: la respuesta expone `limits_reference.status = DECLARED_UNVERIFIED`, `limits_verification = NOT_AVAILABLE` y `downstream_enablement = NOT_EVALUATED`; el evento lleva `limits_reference_status` y `limits_catalog = NOT_AVAILABLE`. Tres estados distintos: recepción física, decisión de calidad, habilitación posterior (no evaluada).
- **Perfiles por transición**: periodo desconocido + sin soporte + calidad pendiente → recepción permitida y pendientes visibles; la completitud enumera exactamente lo que falta (`DELIVERY_PLOTS:REQUIRED_MISSING`, `DELIVERY_PRODUCTION_PERIOD:DECLARED_UNKNOWN`, `DELIVERY_SUPPORT:REQUIRED_MISSING`) y solo es completa con todos los datos de entrega, recepción y pesaje.
- **Cantidades**: total = suma de la cantidad vigente de cada recepción (última corrección o la original); ejemplo probado 100→90/91→95 + 50 = 145, con originales y pesajes conservados; lista y detalle coinciden (defecto corregido: la lista devolvía `145.000000`). Exceso: se registra como «Recibido supera lo declarado», sin tolerancia ni ajuste de la declaración.

Validación de esta revisión: ver sesión `docs/sesiones/2026-10-10-p0-012-revision.md`.

### P0-012 — criterios

Validación: `npm run validate` APROBADA sobre el commit 58ee6fe (`validation-results/2026-10-10T23-29-45-285Z`): API 246/246, web 4/4, E2E 50/50, OpenAPI 104 rutas. Corridas previas fallidas conservadas: `2026-10-10T22-50-19-671Z` (E2E de hitos esperaba el catálogo 1.0.0: expectativa desactualizada; además la pantalla KDE decía «Ninguna operación usa todavía estos datos» para hitos ya integrados → **texto corregido**) y `2026-10-10T22-57-07-369Z` (la sección «Nueva entrega» se nombraba a sí misma con `aria-labelledby` → **defecto de accesibilidad corregido**). Revisión por rol: 32 entradas, 0 incidencias (tras corregir dos supuestos del script: membresías leídas del CSV bloqueado por Excel y conteo de integraciones CTE).

| Criterio (backlog / orden) | Resultado | Evidencia (`deliveries.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Entrega declarada | Borrador → registrada con compuerta DELIVERY_REGISTER (producto, fecha, peso KG bloquean; parcelas, soporte y periodo quedan pendientes); registrada inmutable (trigger) | «compuertas KDE reales…» |
| Periodo de cosecha (D-34) | Día, mes, intervalo de meses y desconocido; precisión conservada, sin días ficticios; derivados marcados; no se deriva de la fecha de entrega | «periodo de cosecha…», E2E |
| Peso recibido / pesaje | Recepción exige pesaje válido (método, valor KG, fecha, responsable = sesión); declarado y recibido separados | «entrega y recepción sin documento…» |
| Recepción parcial/completa | Parciales con historia propia; sin cierre automático ni ajuste de la declaración; exceso señalado | «recepciones parciales…» |
| Diferencias con causa | **Desde el 2026-10-15 (D-33)**: al recibir sigue siendo NO EVALUADO —una parcial no es todavía una diferencia— y al **cerrar** se exige motivo para cualquier diferencia, en ambos signos. La nota de la compuerta de recepción se republicó (KDE 1.6.0) porque decía que el cierre no estaba definido | `d32-d33.int-spec.ts` |
| Vínculos válidos | Productor, parcela (mismo productor), producto activo, centro, documento: mismo tenant y alcance; ajeno = inexistente (404) | varios casos |
| Soportes (D-35) | Varios por versión exacta; disponibilidad, vigencia y revisión visibles; sin aprobación automática; ausencia no impide la recepción | «varios soportes…» |
| Calidad básica (D-33) | Muestra durante o después del pesaje; «Pendiente de evaluación»; liberar exige versión de límites (declarada); decisión con `quality:decide`; estado separado | «calidad…» |
| Confirmar repetido no crea doble stock | Reintento y doble envío concurrente → una sola recepción y cantidad; operación reutilizada con otro contenido → 409; rollback completo si falla la auditoría. (No hay stock: P0-017) | «reintentos…» |
| Correcciones | DeliveryCorrected / ReceptionCorrected con correction_of; originales y pesajes conservados; fecha posterior a una recepción rechazada; conflicto de versión | «correcciones…» |
| Aislamiento y roles | Otra organización 404; técnico solo asignados; recepción sin identidad ni soportes; calidad/auditor sin recibir | «aislamiento…», revisión |
| UI §14, teclado y 390 px | Registro, revisión previa, recepción, soportes, pendientes, calidad, correcciones, historia | E2E P0-012, revisión `entregas.mjs` |

### P0-025 — criterios (y contenido incrustado del escáner)

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T21-52-03-657Z`): API 237/237 (30 suites), web 4/4, E2E 49/49, OpenAPI 90 rutas. Corridas previas fallidas conservadas: `2026-10-10T21-39-05-402Z` (los filtros se perdían al volver del detalle y la exportación salía sin filtrar → **defecto real**, corregido conservando los filtros en la URL) y `2026-10-10T21-46-27-217Z` (localizador ambiguo en la prueba). Revisión por rol: 31 entradas, 0 incidencias.

Escáner: políglota PDF+ZIP con objeto interno > MaxFileSize respondía `OK` (omitido sin aviso) → **brecha corregida** con rechazo `EMBEDDED_ARCHIVE_NOT_ALLOWED` antes de analizar; PDF con flujo inflado > MaxFileSize ya se detectaba como incompleto (prueba añadida). Detalle en docs/12 y `docs/sesiones/2026-10-10-p0-025-auditoria.md`.

| Criterio | Resultado | Evidencia (`audit.int-spec.ts`; E2E; revisión) |
| --- | --- | --- |
| Alcance de la auditoría | Misma tabla `audit_logs`; cubre alta/edición, corrección, revisiones, descargas, exportaciones (incluida `audit.export`) y permisos; worker en sus tablas propias | sesión §2 |
| Consulta con filtros y paginación estable | Período, tipo, id, operación, actor, resultado, correlación; cursor en SQL sin duplicados ni saltos | «filtros… y paginación estable» |
| Alcance por recurso aun con `audit:read` | Filtro SQL; totales, facetas, detalle y cursor sin fugas; reasignación y revocación inmediatas (técnico con contexto simulado: ningún rol de técnico tiene `audit:read`) | «alcance por recurso…» |
| Redacción | Lista blanca por tipo; sin secretos, enlaces, coordenadas, contenido ni identidad; original intacto y append-only | «redacción de presentación…» |
| Correcciones y versiones | Corrección enlaza evento original y de corrección; historia del registro conserva ambos | «historia inmutable…» |
| Exportación | Mismos filtros/alcance/redacción; metadatos; SHA-256 verificable; límite 5000; auditada; sin enlaces; fórmulas neutralizadas solo en el archivo | «exportación autorizada…», «celdas CSV…», E2E |
| UI §20.1 | Filtros, resultados, detalle, exportación; carga/vacío/error/denegado distintos; teclado y 390 px | E2E P0-025 ×2; revisión |
| Pendiente | Formato definitivo, retención, auditor externo por encargo, auditar consultas (D-38); dominios futuros | — |

### P0-019 — criterios (y comprobación del escáner)

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T21-04-53-544Z`): API 228/228, web 4/4, E2E 47/47, OpenAPI 85 rutas. La 1.ª corrida falló por un localizador ambiguo en la prueba E2E nueva (corregido). Revisión visual 30 entradas, 0 incidencias.

Escáner (brechas corregidas): `AlertExceedsMax` estaba desactivado (análisis incompleto podía responder «limpio») y `MaxScanTime` sin límite; el puerto se publicaba en todas las interfaces; multer aceptaba hasta 64 MiB antes de rechazar. Ahora: configuración versionada, límites alertados como FAILED, puerto en 127.0.0.1, límite de recepción = configuración. Limitación residual documentada en docs/12 (objeto interno > MaxFileSize → OK). Pruebas: `scanner-limits.int-spec.ts` (4) y casos nuevos en `documents.int-spec.ts` (cuota concurrente, análisis incompleto).

| Criterio | Resultado | Evidencia (`evidence.int-spec.ts`; E2E) |
| --- | --- | --- |
| Claim, fuentes/versiones, enlaces tipados | Afirmación sobre entidad existente; soporte = versión exacta con SUPPORTS/CONTRADICTS/BASED_ON; adjuntar no valida | «flujo autorizado…» |
| Revisión/verificación | Envío, verificación (facultad separada), rechazo, revocación y reapertura con motivo y responsable; historia completa | «flujo…», «nueva versión…» |
| Nueva versión no hereda | Enlace a v1 conservado; «requiere revisión»; reverificación tras vincular v2 y retirar v1 | «nueva versión del documento…» |
| Expiración y estados de soporte | Vencido, rechazado y no disponible bloquean la verificación con motivos distintos | «soportes vencidos…» |
| Contradicción | Preservada; verificar exige reconocimiento expreso; no se sobrescribe (append-only) | «contradicción preservada…» |
| Autorización y privacidad del grafo | Entidad/documento fuera de asignación o de otra organización → 404; soportes no visibles omitidos (sin conteos ni tipos), también en consulta inversa; auditor ve metadatos, no contenido personal | «autorización…», «privacidad del grafo…» |
| Revocación de acceso | Reasignar el productor retira el acceso a sus afirmaciones | «acceso revocado…» |
| Reintentos, concurrencia, rollback | `operation_id` en alta y vínculo; verificar/rechazar simultáneos → una decisión; fallo forzado sin efectos | «reintentos…» |

### P0-018 — criterios

Dependencias: P0-003 aporta la autorización dentro del tenant (verificada); de P0-025 se usa el registro de auditoría existente (`audit_logs`, verificado desde P0-002). La lectura/exportación de auditoría por alcance y la redacción (P0-025) no son necesarias para P0-018 y siguen pendientes. Concesiones externas y elevación: P0-003.

Validación: `npm run validate` APROBADA (`validation-results/2026-10-10T20-08-20-583Z`): API 215/215, web 4/4, E2E 46/46, OpenAPI 78 rutas. Revisión visual 29 entradas, 0 incidencias.

| Criterio | Resultado | Evidencia (`documents.int-spec.ts` con ClamAV/S3/PostgreSQL reales; E2E) |
| --- | --- | --- |
| Carga y descarga autorizadas, privadas | Objeto privado, SHA-256 del servidor, bytes idénticos, descarga con permiso, alcance del titular y hash verificado; auditada | «carga autorizada…» |
| Cuotas, tamaño, formato, MIME engañoso | Límite por archivo y cuota por organización serializada; tipo real por firma; declarado distinto → rechazo | «formatos…», «cuota…» |
| Cuarentena y escaneo | EICAR rechazada por el escáner real sin almacenar; escáner caído → pendiente, sin descarga, revisión ni compuerta; reintento real → disponible; reintento con malware → rechazada | «muestra EICAR…», «escáner indisponible…» |
| Vigencia y nueva versión | Versión vencida visible como «vencida» (no inaccesible); nueva versión conserva la anterior y no hereda revisión; conflicto de versión | «versiones y revisiones…» |
| Acceso y referencias | Otra organización, titular ajeno o inexistente, técnico sin asignación → 404; datos personales sin `producer:read_identity` → metadatos sí, contenido no; entregas → 422 | «clasificación y alcance…», «referencias ajenas…» |
| Idempotencia, almacenamiento y rollback | Reintento idéntico → réplica; mismo id con otro archivo → 409; S3 caído → nada; fallo de BD → objeto compensado; bytes alterados → no se entregan | «reintento…», «fallos de almacenamiento…» |
| Revocación | Membresía desactivada durante la carga → rechazo y compensación; reasignación → sin acceso residual | «revocación…» |
| Sin filtraciones | Errores y eventos sin contenido, nombres de archivo ni identidad | «sin filtraciones…» |

### Preparación de P0-012 Entregas (revisión, sin implementar)

| Aspecto | Situación |
| --- | --- |
| Productos | Capacidad disponible (catálogo por organización, KG) |
| CTE/KDE que usará | DELIVERY@1 (7 KDE), RECEPTION@1 (6), WEIGHING@1 (5), CLASSIFICATION@1 (5) |
| Condiciones indefinidas (D-34) | `DELIVERY_PRODUCTION_PERIOD` → CONDITION_NOT_EVALUABLE en **toda** entrega: la compuerta bloquearía cualquier registro |
| Referencias sin entidad | `DELIVERY_SUPPORT`: **verificable desde P0-018** (referencia y disponibilidad técnica); falta decidir cuándo se exige (D-35); `RECEPTION_LOCATION` (centros: docs/06 `locations`), `WEIGHING_SUBJECT` (modelo de pesaje), `CLASSIFICATION_SAMPLE` (muestras) deben modelarse en P0-012 |
| Diferencias de modelo | `deliveries` sin parcela en docs/06 (arreglo tipado en docs/09); proveedor no productor sin entidad; sin entidad de pesaje |
| Eventos y correcciones | DeliveryRegistered, ReceptionConfirmed, WeightRecorded, QualityDecisionRecorded; `ReceptionCorrected` definido en docs/08 (referencia al original, motivo, ajuste; bloquear si hay descendientes) — usar el mecanismo `correction_of` de P0-015 |
| Decisiones que **bloquean** | **D-34** (condición de production_period), **D-35** (exigencia del soporte documental o P0-018), **D-33** en lo que afecta a P0-012 (si pesaje y clasificación son obligatorios antes de confirmar la recepción) |
| Decisiones que no bloquean | D-32 (KG es suficiente), D-31 (catálogo provisional ya usable), proveedor no productor (P0 puede limitarse a productores si se registra la limitación) |

No se convierte ninguna condición desconocida en opcional para desbloquear Entregas.

## Interfaz según docs/UX_UI.md (2026-10-10)

Aplicado a las pantallas existentes y conectadas a operaciones reales: tokens M1/UX-V1 únicos en `apps/web/app/globals.css`; shell adaptable (organización activa con selector, usuario y rol efectivo, navegación por permisos, migas, «Saltar al contenido», menú móvil); login (UI-01) con mostrar/ocultar y mensajes distintos para 401/429/503/red; organizaciones (UI-02); miembros, invitaciones y roles (UI-03) en página propia; auditoría (UI-18) en página propia; productores y revisión de duplicados (UI-05) con tabla, filtros y estados diferenciados (carga, vacío, filtro sin resultados, error, 403, 404, conflicto 409 con recarga). Sin menús de módulos futuros; las capacidades pendientes por rol aparecen rotuladas en una tarjeta aparte. Revisión por rol: `docs/qa/REVISION_VISUAL_POR_ROL.md` (0 incidencias abiertas; 4 corregidas).

## Brechas reales

- P0-003: grants y elevación (decisiones/contratos ausentes).
- Custodia de claves PII fuera del equipo y procedimiento de rotación con re-cifrado.
- Invitaciones: entrega por canal verificado y verificación de correo (D-19) antes de operación real.
- Fallo intermitente E2E del 2026-10-10 (reload sin respuesta): causa no determinada, evidencia perdida; `validate` conserva trazas desde ahora.
- Android/offline, integraciones, despliegue: no iniciados.
- Logotipo oficial y verificación de licencia de Inter (UX-D01/UX-D02). Evaluación de accesibilidad completa (lector de pantalla, zoom 200 %) no realizada: solo foco por teclado y móvil comprobados.

## Próxima acción (2026-10-20)

**Paquetes de revisión preparados (2026-10-21):** P1-005 (`decisiones/P1-005-MATRIZ-OBLIGACIONES.md` §6), D-07.5/D-07.6 (`decisiones/D-07-PROPUESTA.md` §11) y D-09.B (`decisiones/P0-028-SATELITE.md`, «Revisión de fuentes oficiales», con copias en `sources/satelite-2026-10-21/`); quién decide cada punto: `22_DECISIONES_Y_PENDIENTES.md`. **Es preparación documental**: no aprueba nada, no cambia porcentajes, requisitos ni compuertas, y no se contrató, registró ni envió nada a ningún proveedor.

**Corte del 2026-10-21: «desarrollo técnico autorizado completado; aceptación y activaciones pendientes».** SHA validado y desplegado `1de15c0`; cobertura sin cambio (42/60 = 70,0 %, MVP 30/44 = 68,2 %). No hay implementación independiente pendiente identificada: el bloqueo principal es la **revisión regulatoria** (ficha de D-05.B), seguida del perfil legal de Ecuador (P1-005), las decisiones de riesgo (D-07.5/7.6), el proveedor satelital real (D-09.B), las integraciones externas (GUIA/EUDR-IS), el piloto (P0-031) y, al final, el ensayo físico en teléfono Android. **Esto NO declara la plataforma terminada ni apta para producción, ni acredita conformidad EUDR**; el entorno queda disponible para revisión web.


**GEOLOCATION_PROFILE I1–I4 (2026-10-21)**: panel de consulta «Evaluación geográfica técnica actual», separado de la instantánea, con guarda y pendientes; validado y desplegado en `ea495a6`; el requisito sigue `NOT_EVALUABLE` y D-05.B pendiente. **Corrección de alcance de A-01**: el Gerente deja de vincular cuentas a productores; validada y desplegada en `1de15c0` (91 suites/1000 pruebas, demostración 6/6). Evidencia: `qa/EVIDENCIA_GEOLOCATION_PROFILE_I1I4_2026-10-21.md`. No cambia 42/60, 30/44 ni 25/32.

**A-03 DONE_LOCAL (2026-10-21)** sobre `d99f40a` (esquema 0058): traspaso de custodia entre organizaciones, desarrollo técnico demostrado. **No está habilitado para operaciones reales**: la salida permanece bloqueada (D4 no adoptada, D-34) y D2 espera revisión competente. Validación APROBADA `2026-10-21T15-35-07-183Z` (90 suites, 990 pruebas, E2E 104) tras una 1.ª ejecución FALLIDA conservada; demostración 7/7; respaldo `…-a03-traspaso-0058` verificado. Detalle: `qa/EVIDENCIA_A03_TRASPASO_2026-10-21.md`. Fuera del conteo: 42/60, 30/44 y 25/32 no cambian.

**A-02 DONE_LOCAL (2026-10-21)** sobre `0211a30`: administración web de concesiones, demostrada 7/7 y con respaldo `…-a02-concesiones-0057`. **A-03** sigue como propuesta con D1–D9 abiertas. Pendiente propio: diagnosticar la causa de los commits lentos del entorno de pruebas (dos validaciones de `acac9b5` fallaron por ello). Detalle: `qa/EVIDENCIA_A02_CONCESIONES_2026-10-21.md`. No cambia 42/60, 30/44 ni 25/32.

**Recorrido integral desde la web (2026-10-21)**: 15 transiciones por rol sobre los datos DEMO, **sin defectos del producto** y con los bloqueos esperados (D-05.B, D-07.5/7.6, D-34); dos puntos **no definidos** para decisión del producto (traspaso de lotes entre organizaciones; pantalla del propietario para concesiones). Detalle: `qa/RECORRIDO_INTEGRAL_WEB_2026-10-21.md`. Prepara P0-031; **no** la inicia como piloto.

**A-01 cerrada DONE_LOCAL (2026-10-20, noche)**: captura de campo web con alcance propio, mapa base local y fotografías propias; validada y desplegada en `4913dd3` (esquema 0057), demostrada por roles, con respaldo `…-a01-mapa-fotos-0057` verificado. Es una ampliación distinta del catálogo original: no cambia 42/60, 30/44 ni 25/32. Ver `sesiones/REANUDAR_2026-10-20.md` §0 y `qa/EVIDENCIA_A01_CAPTURA_CAMPO_2026-10-20.md`. El resto de esta sección sigue vigente: las prioridades 1–8 (decisiones regulatorias, adopción del catálogo, proveedor satelital real, **teléfono Android**) no cambian.

**Actualización posterior (2026-10-20, tarde)**: D-54 y el catálogo `1.0.0` (opción B) **adoptados** para desarrollo y demostración local; funcional validado y desplegado en **`4f7e635`**, esquema **0056**, respaldo `_respaldos/2026-10-20-p1015-migracion-0056` verificado. **P1-015 sigue PARCIAL** por un único elemento original: la dependencia «piloto» (tarifa acordada e IdP de cliente no son criterios originales). Cobertura **sin cambio (42/60 = 70 %)**. La fila 8 de la tabla siguiente queda reducida a esas tres condiciones.

**Estado verificado.** P1-008 cerrada sobre `fb46321` (913 pruebas, demostración 26/26, cobertura **42/60 = 70 %**, MVP 30/44 = 68,2 %), sin cambios. Cambio de herramientas `5845414` (limpieza del bucket de pruebas con guarda exacta): `validate` **APROBADA** (`validation-results/2026-10-19T23-31-51-458Z`); sin despliegue de producción. Commits posteriores son documentales y no repiten la validación funcional. Contrato móvil contra la API actual: OK (`docs/20`).

**No hay historia con implementación independiente pendiente.** Cada criterio que falta depende de una persona o un tercero:

| Prioridad | Qué aportas | Quién más | Desbloquea (criterio exacto) |
| --- | --- | --- | --- |
| 1 | **D-05.B**: qué actor es cada usuario (Art. 2(15)), Art. 2(15a), Anexo III | Responsable regulatorio | `GEOLOCATION_PROFILE` de P0-022 → P0-029/P0-017 (despacho) |
| 2 | **D-07.5** (perfil jurídico; recomendado: mínimo versionado) y **D-07.6** (conclusión por persona autorizada) | Responsable regulatorio; producto fija los permisos | `LEGAL_PROFILE` y `REGULATORY_CONCLUSION` de P0-022; la categoría LEGALITY de P0-020 |
| 3 | **Adopción del catálogo 1.0.0** por la organización | Producto | `RISK_CATALOG_APPROVED` (P0-022); severidades visibles |
| 4 | **P1-005**: contenido, versión y aprobación del perfil legal de Ecuador | Responsable jurídico competente | RF-36; dependencia de P0-022 y P1-006 |
| 5 | **D-09.B**: autorizar salida de geometrías (D-14), términos, titular de la clave, significado de indicadores (D-07), proveedor `SELECTED` con responsable | Producto/comercial + jurídico | P0-028 («contrato real y coste»); `DEFORESTATION_ANALYSIS` |
| 6 | **Teléfono Android físico** y ejecutar el ensayo de `apps/mobile/README.md` | Tú | P0-023, P0-024 (gate «Android real») |
| 7 | **Canal/acuerdo con GUIA** y rol/canal EUDR-IS verificados; acceso ACCEPTANCE | Organización operadora, autoridad | P1-006 (RF-37 «Solo canal/acuerdo comprobados»), P1-007 («recibos auténticos») |
| 8 | ~~**D-54**~~ **adoptada 2026-10-20**; para cerrar P1-015 solo queda su dependencia original «**piloto**» (o que el propietario decida si la evidencia local la satisface). Tarifa acordada e IdP de cliente: configuración comercial, no criterio | Producto, cliente piloto | P1-015; P0-031 |

Separación: 3 y 8 son decisiones de **producto**; 1, 2, 4 y 5 (parte jurídica) requieren **revisión competente** y su fuente, versión y estado de revisión deben conservarse (`docs/decisiones/D-05-PROPUESTA.md`, `D-07-PROPUESTA.md` §7.2). Un perfil mínimo no acredita suficiencia regulatoria. Se mantienen `UNDETERMINED`, satélite deshabilitado, destinos de ensayo inactivos y las compuertas de READY y despacho.

Inventario de volúmenes Docker (2026-10-20, solo lectura): 19 volúmenes anónimos de PostgreSQL de procedencia no confirmada (probables restauraciones aisladas del 18-oct), sin borrar; pendiente de autorización.

## Próxima acción (2026-10-15) — histórico

**D-05**, ahora partida en dos (`docs/decisiones/D-05-PROPUESTA.md`, **revisión 3**, NO aprobada):

- **D-05.A · perfil técnico de intercambio**: **decidible por el equipo**, con 20 reglas concretas y cada una
  marcada según la exija el receptor o la proponga Terra Link. Falta ratificarlas, fijar la banda
  `NEAR_THRESHOLD`, decidir `ProducerName` y preguntar cuatro incertidumbres al contacto técnico del destino.
- **D-05.B · aplicabilidad jurídica**: **no decidible por el equipo**. Necesita un responsable regulatorio.

La **norma ya no está pendiente de lectura**: el consolidado `02023R1115 — EN — 26.12.2025 — 002.001` y el
Reglamento (UE) 2025/2650 están guardados con su sha256 en `docs/sources/eudr-norma-2026-10-15/`, con los
artículos citados verbatim. Lo que **nadie ha hecho** es probar contra el servicio real de TRACES.

Después, **D-07** (severidad de riesgo), que sigue siendo independiente. Lista completa y ordenada en
`docs/decisiones/DECISIONES-MINIMAS-PARA-CERRAR.md`.

Histórico: la acción anterior era «decisiones D-33/D-34/D-35 para P0-012». D-33 quedó **adoptada como regla
provisional del MVP local** el 2026-10-15 (no validada en campo ni para producción); D-34 y D-35 siguen abiertas.

## Anterior: P0-006 Parcela

Dependencias: P0-004 (DONE_LOCAL). Leer docs/10 (GIS), 05/06 (`plots`, `plot_versions`, `gps_samples`) y 18 §P0-006–P0-010. Alcance de P0-006: parcela vinculada a un productor de la misma organización, con código único por tenant, versión geométrica (PostGIS, SRID 4326), permisos `plot:*` y eventos. La validación GIS y el umbral de 4 ha son P0-010 y dependen de D-05.

**Guarda de `RISK_CATALOG_APPROVED` y perfil `0.2.0` borrador (2026-10-21, `f40b9f4`, validación APROBADA, desplegado, esquema `0060`).** `regulatory_profile` es ahora una referencia a un perfil adoptado, completo y con revisión vigente (trigger `0059`); `0.2.0` existe como borrador no adoptable (`0060`). Evidencia y separación de dimensiones: `qa/EVIDENCIA_GUARDA_CATALOGO_PERFIL_0_2_0_2026-10-21.md`. D-07.5(b) b-1/b-2/b-3 siguen sin decidir (`decisiones/D-07-PROPUESTA.md` §12). No cambia porcentajes, requisitos de expedientes ni compuertas; `UNDETERMINED` se conserva.

**D-07.5(b), opción b-1 adoptada e implementada (2026-10-21; `390b5ce` validado y desplegado, esquema `0061`).** Acto de plataforma que crea una versión nueva del catálogo con referencia a un perfil revisado; hoy no hay ninguna versión vinculada (no existe un perfil completo y revisado) y el caso positivo es solo sintético aislado. Distingue crear la versión, la aprobación técnica, la adopción por organización y la conclusión: ninguna implica a las otras. Evidencia: `qa/EVIDENCIA_VINCULO_CATALOGO_B1_2026-10-21.md`. Respaldo: `_respaldos/2026-10-21-vinculo-catalogo-0061/` (restauración aislada verificada). Sin cambios de porcentajes ni compuertas; `UNDETERMINED` se conserva.

**Entrega al revisor preparada (2026-10-21):** `decisiones/INDICE-REVISION-REGULATORIA.md` es el índice único de P1-005 (R1–R8), D-05.B (Q1–Q8) y D-07.5(a)/D-07.6. Solo documentación: no registra aprobaciones, no publica `0.2.0`, no repite validación, demostración ni respaldo (cierre de b-1 sobre `390b5ce`, evidencia en `0ee87c0`). Cuando lleguen respuestas, se contrastan con los criterios originales y se implementa lo que habiliten (índice §5). Cobertura sin cambio: 42/60 = 70 %; MVP 30/44 = 68,2 %.

**Acto de revisión del perfil jurídico (2026-10-22; `95b6e87` validado y desplegado, esquema `0062`).** **Implementación demostrada**: API y pantalla de plataforma para registrar `REVIEWED`/`OBJECTED`/`WITHDRAWN` con persona revisora declarada, usuario que registra y soportes, con las consecuencias técnicas ya definidas (elegibilidad, vigencia de la vinculación, obsolescencia). **Aceptación regulatoria pendiente**: no hay ninguna revisión real registrada y los perfiles `0.1.0`/`0.2.0` siguen sin revisión. La cobertura aceptada (42/60 = 70 %; MVP 30/44 = 68,2 %) mide requisitos aceptados, **no** código construido. Evidencia: `qa/EVIDENCIA_REVISION_PERFIL_2026-10-22.md`; respaldo `_respaldos/2026-10-22-revision-perfil-0062/`; demostración `node e2e/review/revision-perfil-demostracion.mjs` (10/10).

**GEOLOCATION_PROFILE: mecanismo funcional terminado (2026-10-22; `f0dd2f0` validado, desplegado, esquema `0063`).** Configuración versionada de reglas (activas/candidatas), revisión propia con alcance de aplicabilidad, adopción por organización y aplicación al expediente con trazabilidad. **Implementación demostrada**; **configuración y aceptación reales pendientes**: la `0.1.0` sembrada es candidata, sin revisión ni adopción, y los expedientes siguen en `NOT_EVALUABLE`. Validaciones: `576aa53` FALLIDA (latencia de disco, ajena) y `967e1b9` FALLIDA (defecto propio del arnés), conservadas; `f0dd2f0` APROBADA. Evidencia: `qa/EVIDENCIA_GEOLOCATION_PROFILE_CONFIG_2026-10-22.md`; respaldo `_respaldos/2026-10-22-geo-config-0063/`; demostración `node e2e/review/geo-config-demostracion.mjs` (14/14). La cobertura aceptada no cambia (42/60 = 70 %; MVP 30/44 = 68,2 %): mide requisitos aceptados, **no** código construido.

## D-07.6 conclusión humana — DONE_LOCAL del mecanismo (2026-10-22)

Candidato `747ac41`: `npm run validate` **APROBADA** (`validation-results/2026-10-22T17-36-04-543Z`); desplegado (esquema
`0065_d076_carencias_conclusion_favorable`); demostración 11/11 sin conclusiones reales; respaldo `_respaldos/2026-10-22-conclusion-humana-0064-0065/`
con restauración aislada verificada. Incluye Next.js 16.4.2 (avisos GHSA-2464-fhr4-w9xw y GHSA-p3m5-59mp-jv5r ya no figuran).
Validaciones previas fallidas conservadas (`0864fc4`, `5176d70`, `6ea3d10`); causas en la evidencia. **No acredita** aceptación
regulatoria, conformidad EUDR, Android ni producción; la cobertura 42/60 (MVP 30/44 = 68,2 %) no cambia. Detalle: `qa/EVIDENCIA_D076_CONCLUSION_HUMANA_2026-10-22.md`.

## QA integral local y revisión de seguridad (2026-10-22)
Candidato `29ab9bf`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T00-37-00-488Z`); desplegado. Barrido de las 288 rutas (sin credenciales, otra organización, plataforma, rol de solo lectura): sin fugas. Dos hallazgos corregidos (puertos de datos en loopback; cabeceras de seguridad). Validación previa `3335cd1` FALLIDA por una carrera del test de parcelas, conservada. No es una auditoría independiente. Detalle: `qa/EVIDENCIA_QA_SEGURIDAD_LOCAL_2026-10-22.md`.

## A-04 «Mi ubicación» (2026-10-23)
`5f77b72`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T03-00-54-744Z`); web desplegada y demostrada (8/8, posición EMULADA, sin cambios en datos operativos); móvil con pruebas del núcleo y verificación en emulador (ver evidencia). Validaciones previas fallidas conservadas: `353d23e` (carrera del test de productos). **No acredita** GPS real, Android físico, producción ni conformidad EUDR; la cobertura 42/60 (MVP 30/44) no cambia. Detalle: `qa/EVIDENCIA_A04_MI_UBICACION_2026-10-23.md`.

## «Mi finca» y documentos en contexto — entrega 1 (2026-10-23)
`42f7433`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T05-44-49-396Z`); desplegado y demostrado (7/7, sin cambios en datos). Reutiliza el servicio de documentos; sin migración ni permisos nuevos. Pendiente de la entrega 2: entregas propias (permiso acotado), documentos con titular entrega y textos desactualizados. **No acredita** certificación ni conformidad; 42/60 y 30/44 sin cambio. Detalle: `qa/EVIDENCIA_A05_MI_FINCA_DOCUMENTOS_2026-10-23.md`.

## Ajuste mínimo, entrega 2 (2026-10-23)
`53f6e81`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T07-56-18-883Z`); desplegado y demostrado (8/8, sin cambios en datos). `delivery:read_own` (solo listado), Mis entregas, textos corregidos, revisión humana con su responsable, y guarda contra respuestas viejas en listados. `1cc6eff` falló en E2E (carrera de respuestas en Productores y un test desactualizado), conservada. Sin migración. **No acredita** certificación ni conformidad; 42/60 y 30/44 sin cambio. Detalle: `qa/EVIDENCIA_AJ_ENTREGA2_2026-10-23.md`.

## AJ-03 tipos documentales (2026-10-23)
`b83026d`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T13-16-46-803Z`); migración `0066` desplegada y respaldada con restauración aislada verificada; demostración 9/9. Tipos ambiental, laboral y de derechos de terceros: solo clasifican. **No acredita** certificación ni conformidad; 42/60 y 30/44 sin cambio. Detalle: `qa/EVIDENCIA_AJ03_TIPOS_DOCUMENTALES_2026-10-23.md`.

## AJ-04 Legalidad y soportes (2026-10-23)
`75b0592`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T14-29-27-735Z`); desplegado, demostración 5/5 solo lectura. Sin migración. No certifica; 42/60 y 30/44 sin cambio. Detalle: `qa/EVIDENCIA_AJ04_LEGALIDAD_Y_SOPORTES_2026-10-23.md`.

## AJ-05 Análisis de deforestación Whisp 2.3.1 (2026-10-23)
`90205a8`: `npm run validate` **APROBADA** (`validation-results/2026-10-23T15-41-03-942Z`); desplegado; demostración 4/4 solo lectura. Adaptador corregido contra el contrato oficial 2.3.1; mecanismo demostrado con servidor controlado. **Integración real con Whisp NO EJECUTADA**: falta clave de API y autorización del propietario. Llamadas reales siguen deshabilitadas; 42/60 y 30/44 sin cambio. Detalle: `qa/EVIDENCIA_AJ05_ANALISIS_DEFORESTACION_WHISP_2026-10-23.md`.

## AJ-06 Trabajo satelital asíncrono y credencial por organización (2026-10-24)
`6239de1`: `npm run validate` **APROBADA**; migración `0067` desplegada y respaldada con restauración aislada; demostración 6/6 solo lectura. Avance, reanudación y cancelación en el proveedor probados con servidor controlado; registro cifrado de la credencial por organización. **Whisp real NO EJECUTADO.** Detalle: `qa/EVIDENCIA_AJ06_TRABAJO_ASINCRONO_Y_CREDENCIAL_2026-10-24.md`.

## AJ-07 Whisp: envío incierto, original y descarga (2026-10-25)
`210d8f5`: `npm run validate` **APROBADA** desde copia limpia en SSD con base de pruebas en memoria (cuatro ejecuciones previas FALLIDAS por la latencia del disco USB del proyecto y de Docker; conservadas en `validation-results/`). Migración `0068` desplegada y respaldada con restauración aislada; demostración 7/7 solo lectura. **Whisp real NO EJECUTADO.** Pendiente: entrega 2 (riesgo/expediente). Detalle: `qa/EVIDENCIA_AJ07_ENVIO_INCIERTO_ORIGINAL_Y_DESCARGA_2026-10-25.md`.

## AJ-07b y AJ-08: comprobación dirigida (2026-10-27)
Sobre `acec2cc` (AJ-07b `e4b5db9`/`7b48c1f`; AJ-08 `bd60914`/`ff0df37`; ya subidos). **Pruebas dirigidas, no `npm run validate`**: unitarias `src/satellite`, `src/dd`, `src/risk` e integración `test/satellite.int-spec.ts`, `test/satelite-riesgo-expediente.int-spec.ts`, `test/dd.int-spec.ts` contra PostgreSQL/PostGIS real (`terra_link_test`): **7 suites aprobadas, 111 pruebas OK, 55 omitidas** (ensayos que requieren el servicio real; **ensayo Whisp real NO EJECUTADO**). Typecheck y lint de la API sin errores.
Hallazgo: la prueba de integración AJ-08 (`bd60914`) no había llegado a ejecutarse con éxito y fallaba por dos defectos del fixture, no del producto: insertaba `raw_sha256` sin `raw_object_key` (viola `satellite_results_raw`) y usaba la columna inexistente `satellite_providers.selected_at`. Corregidos solo en la prueba; tras ello H7 (instantánea de riesgo con frescura; sintético rotulado) y H8 (expediente: «recibido» frente a «criterio satisfecho») pasan.
Estado: **implementado y comprobado localmente de forma dirigida**. Falta la validación integral del candidato (`npm run validate`) y la aceptación con servicio real. Entorno: faltaba el runtime de Visual C++ (Jest no cargaba `unrs-resolver`; instalado `Microsoft.VCRedist.2015+.x64`) y la base `terra_link_test` (al recrear el volumen, el script de inicio no se montó por la ruta con espacios y se aplicó a mano).

## AJ-08 corrección de B y C (parcial): acceso de plataforma, observabilidad y avisos (2026-10-27)
Sobre `44c8b8f`. **Pruebas dirigidas, no `npm run validate`.**
- **B**: el requisito `DEFORESTATION_ANALYSIS` (en `dd.ts`) evaluaba cualquier resultado histórico `COVERED`, mientras la instantánea mostraba el más reciente. Ahora ambos usan `satelliteInputs` (el resultado más reciente del proveedor seleccionado, real, por versión de parcela). Regresión «COVERED anterior → UNKNOWN vigente» en `test/satelite-riesgo-expediente.int-spec.ts`: falla (`MET`) con el código anterior y pasa con el nuevo. API: 7 suites, 111 pruebas OK, 55 omitidas; typecheck y lint sin errores.
- **C**: pantallas nuevas «Acceso de plataforma» (`/organizaciones/{id}/acceso-plataforma`: solicitud con contraseña y aprobación, rechazo o revocación por quien administra la organización; solo lectura de miembros, máximo 15 min) y «Observabilidad» (`/plataforma/observabilidad`: dependencias, código desplegado, trazas en memoria), ambas con inglés. Se retiran el aviso de despacho «hasta definir D-34» (el preflight lista los bloqueos reales) y el mensaje de recuperación obsoleto de `ELEVATION_REQUIRED`. Web: typecheck, lint y 27 pruebas OK. El flujo solicitud → aprobación se comprobó en navegador con las cuentas DEMO antes de reconstruir esta copia.
- **Pendiente de C**: gestión global de usuarios (la API solo desactiva/reactiva por identificador; no hay listado global, y exponerlo requiere una decisión de privacidad), revisión en navegador de Calidad y de las demás cuentas, 390 px, y un texto obsoleto en el detalle de la entrega («lotes, procesamiento e inventario no existen», origen sin localizar).
- Entorno: este trabajo se rehízo en `C:\Users\mario\PROYECTOS DEV\TERRA LINK 2025` (la unidad D: dejó de estar disponible).

## C: gestión global de usuarios (2026-10-27, sin validar con `npm run validate`)
- Decisión del propietario: listado global **mínimo** para SUPER_ADMIN (`user:deactivate`): nombre, estado, marca de plataforma y organizaciones con membresía activa; sin correo, roles ni datos operativos.
- API: `GET /api/v1/users` (`MembersService.listUsers`), tope 500 filas; desactivar/reactivar siguen en `POST /api/v1/users/:id/deactivate|reactivate` (motivo, sesiones revocadas, auditoría). OpenAPI regenerado (292 rutas).
- Web: `/plataforma/usuarios` («Usuarios de la plataforma»), en la navegación solo para plataforma; sin acciones sobre la propia cuenta; EN cubierto.
- Pruebas dirigidas: `members.int-spec` 15/15 (permitido SUPER_ADMIN, prohibido ORG_ADMIN con 403, claves exactas sin correo); web typecheck, lint y 27 pruebas OK; api typecheck y lint OK. No revisada en navegador.

## Cierre local de C sobre a7f6bf0 (2026-10-27)
- **Validación local:** `npm run validate` APROBADA sobre `a7f6bf0` (unitarias+integración 18 min; E2E OK). El candidato anterior `121a03e` falló solo por (a) Chromium de Playwright no instalado (entorno) y (b) un selector E2E ambiguo de «Mi finca» tras cambiar la página de la organización (defecto de prueba, corregido en `a7f6bf0`). Registros: `validation-results/2026-10-27T20-40-13-512Z` (fallida) y `…T21-08-19-380Z` (aprobada).
- **Despliegue:** `node scripts/desplegar.mjs` → `/version` commit `a7f6bf0` (BUILD_ARG), esquema 0068. La web no lleva marca de commit; su imagen es la de 121a03e porque el único cambio entre ambos es una prueba E2E.
- **Recorridos de C** (cuentas de `CREDENCIALES.pendiente.csv`, datos DEMO): `web-por-rol` APROBADO, 22 combinaciones/19 cuentas (menú, Mi trabajo, Lot Hub, denegación en la misma y en otra organización, 390 px). `a02` concesiones y `a03` traspaso APROBADOS (7/7 cada uno; escribieron datos DEMO: concesión creada y revocada, traspaso ofertado y cancelado). `mi-finca-demostracion` APROBADO. `cadena-integral-web`: T1–T8, T10, T13, T14 OK (Recepción pesa y confirma; Calidad registra muestra y decide); T9, T11, T12 BLOQUEO_ESPERADO por compuertas reales.
- **Correcciones de comprobación (no de producto):** la expectativa de `web-por-rol` ignoraba los permisos `*_read_own` que A-05 ya refleja en el menú; el selector de `mi-finca-demostracion` se acotó al menú.
- **Credenciales:** `CREDENCIALES.pendiente.csv` es la fuente vigente (el CSV principal sigue bloqueado). Al restablecer, las cuentas con dos filas recibieron dos claves distintas en el archivo; se corrigió el archivo (la clave vigente es la de la última fila). La base no se tocó otra vez.
- **Sin comprobar aún:** revisión visual manual de Calidad/Recepción en el navegador integrado, texto obsoleto del detalle de entrega (la búsqueda en `apps/web` solo halla comentarios), cuenta Acopio sin entregas. No es aceptación externa ni preparación para producción.

## D (móvil) y E: estado real tras el cierre de C (2026-10-27)
- **Línea base móvil:** `apps/mobile` typecheck OK y `npm test` 34 pruebas OK (1 omitida). Es código sin cambios respecto de 121a03e.
- **D NO se ha implementado.** Brechas comprobadas en código: la app no tiene mapa ni captura de polígono (`src/core/ubicacion.ts`: «La app NO incluye mapa»; solo punto con precisión); la sincronización del Productor con alcance propio, el aviso del límite de sesión y la corrección de la guía del APK no están hechos. Cada una exige compilar un APK y recorrerla en emulador/teléfono, que no se ha hecho; implementarlas sin esa verificación sería afirmar más de lo ejecutado. El APK APTO sigue siendo `9996a9b4` (docs/qa); no corresponde a este código.
- **E (demostración integral y conciliación de docs 03/18/24 y UX_UI):** solo se actualizó este documento. Pendiente conciliar 03, 18, 24, 07, 11–14 con el estado de AJ-07b/AJ-08 y C. Las demostraciones de C son DEMO local, no aceptación externa.

## D (móvil): implementada y probada SIN Android (2026-10-27, sin validar con `npm run validate`)
- **Servidor:** operación `PLOT_POLYGON_VERTEX_ADD` (cada vértice entra al borrador de polígono de la parcela; **no confirma** ni crea versión de geometría; confirmar sigue siendo decisión humana en la web); `sync:use` para PRODUCER y autorización `plot:update_own` en sincronización (sus parcelas; la ajena responde `RESOURCE_NOT_AVAILABLE`). OpenAPI sin cambios (el tipo de operación no está en el esquema).
- **App (`apps/mobile`):** tabla `polygon_vertices` (migración 3, aditiva), `addVertex`/`undoVertex`, encolado de un vértice por operación encadenadas, tarjeta «Polígono de la parcela (vértices)», `plot:update_own` habilita captura, aviso de sesión por vencer (≤10 min), texto de «parcelas de tu alcance». README del APK corregido: el APK APTO `9996a9b4` **no contiene** lo nuevo.
- **Pruebas ejecutadas:** API `sync-productor.int-spec` 3/3 (PostgreSQL real), `sync`, `rbac`, `delivery-own` y `catalog.spec` OK; lint y typecheck API OK. Móvil: typecheck OK, 39 pruebas OK (poligono.test.ts: vértices con precisión NULL conservada, cadena de operaciones, aviso de sesión, gate del Productor).
- **No ejecutado / pendiente:** compilar un APK nuevo; recorrido en emulador; ensayo en teléfono físico (último); no hay mapa en la app (decisión vigente: coordenadas y precisión). DONE_LOCAL de D exige además `npm run validate` sobre el commit.

## D (móvil), PARCIAL: resultado de b76093b y correcciones (2026-10-28, sin validar)
- **`b76093b`:** `npm run validate` APROBADA (registros `validation-results/2026-10-28T03-12-48-956Z`). No se desplegó: tenía los dos defectos siguientes. La instalación de revisión sigue siendo `a7f6bf0`.
- **Corregido (pruebas dirigidas, API real):**
  - *Procedencia:* el vértice conserva `DEVICE_LOCATION_SERVICE`, `provider_detail`, `mocked` y `device_id` (migración 0069; antes se rotulaba `BROWSER_GEOLOCATION` y se perdía el detalle). El polígono confirmado declara su `survey_method` (`DEVICE_LOCATION_SERVICE`, `BROWSER_GEOLOCATION` o `MIXED_ACQUISITION` si se mezclan orígenes).
  - *Asociación y conflictos:* cada vértice lleva `capture_id` (borrador local) y `vertex_seq`; el primero lleva la versión de la parcela conocida. El servidor guarda `origin_capture_id` en el borrador y responde CONFLICT explícito (`DRAFT_OPEN_FROM_OTHER_SOURCE`, `VERSION_CONFLICT`, `DRAFT_NOT_OPEN_FOR_CAPTURE`) si otra captura o la web ya tiene un borrador abierto, si la parcela cambió en la web durante el offline, o si el borrador se canceló entre vértices. La app permite reenviar un vértice en conflicto sobre la versión actual (operación nueva enlazada).
  - Pruebas: `sync-productor.int-spec` 5/5, `sync`, `polygon-drafts`, `geometry-imports` OK; móvil typecheck y 40 pruebas OK; lint y typecheck API/web OK. Un primer intento de una prueba falló por no levantar el servidor HTTP en el arnés (`TypeError … address`); se corrigió el arnés y el resultado se conserva aquí.
- **D SIGUE PARCIAL.** Pendiente del alcance original, sin reducirlo: offline de productores, parcelas nuevas, entregas y evidencias (`docs/11` las declara no soportadas); recorrido cartográfico móvil (la app no tiene mapa y no consta una decisión aprobada que lo excluya); preparar Android (SDK/emulador no instalados en este equipo), APK nuevo y recorrido en emulador; teléfono físico al final.

## D (móvil), PARCIAL: recuperación de la cadena y versión del borrador (2026-10-28, sin validar)
- **`fcc78cf`:** `npm run validate` APROBADA (`validation-results/2026-10-28T03-47-20-856Z`). No se desplegó por los dos defectos siguientes; la instalación de revisión sigue siendo `a7f6bf0`.
- **Recuperación de la cadena (móvil):** `resolveConflict` conserva la original y crea sustitutas, con identificador, dependencia y hash nuevos, para toda operación posterior de la captura que el servidor ya conoce como rechazada o en conflicto (vértices y fotos). Una operación aún desconocida para el servidor solo cambia dependencia y hash. Lo SYNCED no se toca. Con una respuesta perdida (enviada sin resultado) no se sustituye nada: se pide sincronizar primero para reintentar con el identificador original. Las sustituidas ya no cuentan como fallos vigentes.
- **Versión del borrador (servidor):** `addVertex` comprueba, bajo el bloqueo del borrador, que sea de la captura y contenga exactamente los vértices aportados antes por ella: una edición web (añadir, deshacer, retirar) entre dos envíos da `DRAFT_CHANGED_FROM_WEB` y la captura local se conserva. La versión esperada de la parcela del primer vértice tiene en cuenta la que produjo el punto de ubicación de la misma captura: la propia sincronización no genera conflicto.
- **Pruebas:** servidor `sync-productor.int-spec` 8/8 (PostgreSQL real: punto+vértices, edición web con añadir y deshacer, conflicto → resolución → aceptación → reintento sin duplicados, hash viejo rechazado). Móvil: recorrido completo punto + 3 vértices + foto con servidor simulado (cada vértice llega una vez; originales y resoluciones conservan historial) y caso de respuesta perdida; 41 pruebas OK; typecheck y lint OK.
- **D sigue PARCIAL:** faltan offline de productores, parcelas nuevas (requiere referencia por captura resuelta por el servidor), entregas y evidencias; mapa y recorrido cartográfico móvil; Android (SDK/emulador), APK nuevo y recorrido; teléfono físico al final.

## Despliegue local de 8672aaa (2026-10-28)
- `npm run validate` APROBADA sobre `8672aaa` (`validation-results/2026-10-28T04-16-02-657Z`).
- `node scripts/desplegar.mjs`: el primer intento falló en `npm ci` del contenedor de migración (descarga; sin cambio de código); el segundo construyó y levantó. `/version`: commit `8672aaa` (BUILD_ARG), esquema `0069_poligono_vertices_procedencia_y_captura` aplicado. La imagen web se reconstruyó con la misma revisión.
- Comprobado en el despliegue: la cuenta DEMO `productor.cooperativa` inicia sesión y su organización le da `sync:use` y `plot:update_own`; las columnas de procedencia de `draft_vertices` existen. Migración aditiva en la base de desarrollo; no se hizo respaldo (decisión del revisor: sin respaldos rutinarios).
- La instalación de revisión pasa de `a7f6bf0` a `8672aaa`. D sigue PARCIAL (ver arriba); el APK no se reconstruyó.

## D (móvil), PARCIAL: conflictos consecutivos (2026-10-28, sin validar)
- `resolveConflict` recorre el GRAFO de dependencias de la captura (punto fijo), no `seq > op.seq`: una sustituta tiene `seq` mayor que las operaciones aún pendientes que re-apuntan a ella, y un segundo conflicto consecutivo se perdía. Las operaciones re-apuntadas pasan además al final de la cola (con sus dependientes), porque el servidor procesa el lote en orden y una operación no puede ir antes de aquella de la que depende (en la prueba quedaba 1 pendiente sin esto).
- Prueba nueva (SQLite real + servidor simulado): v1 en conflicto → resolución → la sustituta vuelve a chocar → segunda resolución → v2/v3 (nunca enviadas) siguen la cadena → llegan una sola vez y en orden; el historial de las originales se conserva. Móvil: 42 pruebas OK, typecheck OK.
- **Credenciales (aviso):** `CREDENCIALES.csv` estaba obsoleto (2026-10-14; ninguna cuenta iniciaba sesión). Era el archivo bloqueado al restablecer. Se copió a `CREDENCIALES.anterior-obsoleta.csv` y `CREDENCIALES.csv` ahora es igual a `CREDENCIALES.pendiente.csv` (19/19 cuentas inician sesión). Las claves de la base no cambiaron. Ambos ignorados por git.
- D sigue PARCIAL: offline de productores, parcelas nuevas, entregas y evidencias; mapa móvil; Android/APK/emulador; teléfono físico.

## D (móvil), PARCIAL: offline de productor, parcela, evidencia y entrega (2026-10-28, sin validar con `npm run validate`)
- **Hecho (servidor):** operaciones `PRODUCER_CREATE`, `PLOT_CREATE`, `DELIVERY_CREATE` y referencias locales (`sync_entity_refs`, migraciones 0070 y 0071; por organización + usuario, solo por correspondencia, nunca por nombre o cercanía); pull con catálogo de referencia (`reference`: productos y centros) para roles que declaran entregas. Pruebas de integración (PostgreSQL real) `sync-altas.int-spec` 7/7: cadena productor → parcela → punto/vértices en un lote, dependiente que espera, código repetido rechazado y corrección con la misma referencia, referencias que no cruzan usuarios ni se resuelven por nombre, permisos (el Productor no crea productores; sí parcelas suyas; no declara entregas), evidencia sobre parcela creada offline (registro → archivo con integridad → vínculo a la parcela definitiva) y entrega declarada (borrador, una sola vez, no recepción).
- **Hecho (móvil `apps/mobile`):** migraciones 4 y 5 (tablas `local_producers`, `local_plots`, `local_deliveries`, catálogo; `outbox.draft_id` opcional), cola en dependencia, enlace del identificador definitivo al recibir el resultado, corrección de altas rechazadas (sustituta con la misma referencia, historial conservado), capturas sobre parcelas locales, pantalla «Altas». Pruebas (SQLite real + servidor simulado): 49 OK; typecheck OK.
- **Pendiente DENTRO de D (no cerrado):** mapa móvil y recorrido cartográfico (sin mapa en la app; sin decisión que lo excluya); recorrido en emulador/teléfono de TODO lo anterior (SDK Android y emulador no instalados en este equipo; APK nuevo sin generar); pantalla «Altas» solo comprobada por typecheck (sin revisión visual); soportes documentales de una entrega desde el móvil (solo fotos de parcela); resolución de duplicados de productor más allá de `duplicate_reviews_pending`. Los APK anteriores NO contienen nada de esto.

## Cierre de la entrega «offline: altas, evidencias y entregas» — SHA b3e9ca8 (2026-10-28)
- **Validación:** `npm run validate` APROBADA sobre `b3e9ca8` (`validation-results/2026-10-28T14-44-13-038Z`); incorpora también el ajuste móvil de `73f3cc1` (conflictos consecutivos), comprobado con pruebas dirigidas de `apps/mobile` (la validación raíz no incluye `apps/mobile`: typecheck y 49 pruebas ejecutados aparte).
- **Despliegue local:** `node scripts/desplegar.mjs` → `/version` commit `b3e9ca8`, esquema `0071` aplicado (migraciones 0070 y 0071 aditivas; sin respaldo, por decisión vigente).
- **Comprobado en el despliegue (con la cuenta DEMO `tecnico1.cooperativa`):** el pull devuelve las 6 parcelas visibles y el catálogo de referencia (4 productos, 1 centro) que antes no existía. Se registró un dispositivo y se revocó al terminar; no se enviaron operaciones ni se tocaron datos DEMO.
- **No demostrado en despliegue:** las altas y entregas sin conexión de extremo a extremo desde el teléfono (requiere APK/emulador). Evidencia vigente = pruebas de integración y de móvil descritas arriba. D sigue PARCIAL (mapa, Android/APK/emulador, teléfono físico).

## Entrega «Altas completas, mapa móvil y APK» — SHA b995aa3 (APK 0f68196), 2026-10-28
- **Qué cambió:** el pull entrega los productores del alcance (id, código, nombre visible) aunque no tengan parcelas; «Altas» los ofrece sin depender de una parcela previa; corrección de productores y entregas rechazados reutilizando `correctRejectedCreate` (referencia local, rechazo, sustituta y dependientes conservados) con guía de qué se corrige y qué requiere intervención externa (`apps/mobile/src/core/rejections.ts`); formularios por permisos efectivos (sin permiso no se pide descargar un catálogo); «Descargar datos asignados» ahora también aplica la referencia (defecto hallado en la revisión visual). Mapa móvil: WebView + MapLibre embebido con cartografía preparada en la base de la cuenta (ver `docs/11`, «Mapa móvil»).
- **Validación:** `npm run validate` APROBADA sobre `b995aa3` (`validation-results/2026-10-28T19-23-40-309Z`). Pruebas móviles aparte: 60 pasaron. Desplegado (`/version` = `b995aa3`, esquema 0071, sin migración).
- **APK:** `CANDIDATO-mapa-altas-0f68196.apk`, SHA-256 `bb9cea2f…8095` (detalle y límites en `docs/qa/EVIDENCIA_MOVIL_ALTAS_MAPA_2026-10-28.md`). Emulador demostró la cadena de Altas, el mapa con y sin red, adjunto interrumpido, conflicto, separación de cuentas, SQLCipher; **seis comprobaciones clásicas no se repitieron con este APK** y el teléfono físico sigue pendiente. P0-023/P0-024 siguen **ABIERTAS**.
- **Backlog:** P0-024 precisado frente a RF-23/24 y S1 §§45–48 (no exigen recepciones/calidad/lotes/inventario en móvil; idempotencia sigue exigida donde haya stock; pregunta abierta: ¿documentos de soporte desde móvil?).

## Panel geográfico del expediente y recorrido de DD-2026-00002 — `4ff7cb2` (2026-10-29)
- **Corrección:** `apps/api/src/dd/geo-panel.ts` ya no afirma de forma fija que `GEOLOCATION_PROFILE` «sigue pendiente de D-05.B». Separa (1) la evaluación técnica actual de cada parcela, (2) el estado ACTUAL del requisito con su motivo concreto —calculado con el mismo mecanismo que la instantánea: configuración adoptada → revisión → aplicabilidad → reglas → evaluaciones vigentes (`geoConfigContent` + `geolocationRequirement`)— y (3) lo guardado en la última instantánea, con `differs_from_latest_snapshot`. Sigue siendo solo lectura («Volver a consultar»): no modifica instantáneas. «Satisfecho» no equivale a READY ni a conclusión regulatoria (mensaje explícito).
- **Pruebas (PostgreSQL real):** `geo-config.int-spec` y `dd-geo-panel.int-spec` (16 pasan) cubren los estados no evaluable (sin configuración / sin revisión / no aplicable), pendiente (sin evaluación vigente / reglas candidatas), inválido, no evaluable por datos y satisfecho, y que el panel coincide con la instantánea. Web: `apps/web/lib/geo-eval-panel.tsx` y traducciones.
- **Evaluación técnica de CAD-1027213440** (cuenta `eudr.cooperativa`, `plot:evaluate_gis`; `auditor.cooperativa` recibe 403; `tecnico1.cooperativa` pudo porque la parcela le está asignada y su rol evalúa en alcance asignado): versión geométrica vigente 5 (POINT) → **NO EVALUABLE**; faltan la superficie declarada (`AREA_UNKNOWN_FOR_POINT`, `REQUIRES_KNOWN_AREA`, `NO_DECLARED_AREA`) o un polígono. No se inventó ningún dato. Efecto de una ejecución repetida por error: quedan 4 evaluaciones NO EVALUABLE (registro de solo anexión).
- **Nueva instantánea 2 de DD-2026-00002** (`eudr.cooperativa`, acción existente): **BLOQUEADA**; la instantánea 1 se conserva. Cambios: `GEOMETRY_TECHNICAL` MET→PENDING (la evaluación vigente es NO EVALUABLE) y `SHIPMENT_LINK` PENDING→MET (existe embarque). Siguen pendientes `GEOLOCATION_PROFILE` (sin configuración adoptada), `DEFORESTATION_ANALYSIS`, `LEGAL_PROFILE`, riesgo/catálogo/conclusión, soportes de entrega y mitigaciones. READY no se alcanza ni se omiten bloqueos.
- **Whisp (qué falta exactamente):** proveedor `WHISP` = `SELECTED_FOR_DEVELOPMENT` (no `SELECTED`); `SATELLITE_LIVE_CALLS=disabled` en API **y** worker; **sin clave** (ni `WHISP_API_KEY` en el entorno ni credencial de organización: 0 filas); **no hay autorización registrada** en el repositorio, la base ni el entorno (el ensayo de `e2e/review/whisp-ensayo-real.mjs` exige además `WHISP_ENSAYO_AUTORIZADO`). Una autorización para geometría artificial no autoriza parcelas reales. Elemento que bloquea con seguridad: la clave de API del propietario.
- **Incidencia de acceso web (localhost):** causa demostrada para orígenes `127.0.0.1`/`[::1]` (CORS fijo); corregida en `233b548`. Desde `localhost:3000` no se reprodujo: queda abierta la incidencia específica del navegador del propietario (falta el error de su petición).


## Actualización 2026-10-29 — Whisp
Ensayo real con **geometría artificial** completado desde la plataforma (propietario: clave y términos confirmados). Resultado, límites y restauración en `docs/qa/EVIDENCIA_WHISP_ENSAYO_REAL_2026-10-29.md`. Sustituye lo que decía «sin clave / sin autorización» en este documento. Parcelas reales siguen sin autorización.

**Actualización (2026-10-30, tarde):** SHA validado y desplegado **`ab7752b`** (esquema `0074`): concesión de las geometrías de una instantánea al destinatario (A-08), decisión aparte de los soportes. Demostración 7/7 con las cuentas vigentes. Evidencia: `qa/EVIDENCIA_GEOMETRIAS_CONCESION_2026-10-30.md`. Siguiente entrega: país y periodo de producción en la instantánea. Porcentajes aceptados sin cambio (70 % y 68,2 % del MVP).

**Actualización (2026-10-30, noche):** SHA validado y desplegado **`0f2bdf5`** (esquema `0075`): período y país de producción en la instantánea (A-09). Cosecha efectiva por entrega (corrige también la vista del lote, que ignoraba las correcciones) y país como declaración por parcela de origen. Demostración 7/7 con las cuentas vigentes. 4 de 10 instantáneas del DEMO quedan desactualizadas hasta capturar una nueva. Evidencia: `qa/EVIDENCIA_PRODUCCION_PAIS_Y_PERIODO_2026-10-30.md`. Porcentajes aceptados sin cambio (70 % y 68,2 % del MVP).

**Actualización (2026-10-31):** SHA validado y desplegado **`161b7f5`**: el expediente muestra, para cada requisito no cumplido, qué falta, quién puede aportarlo (roles del catálogo vigente), desde qué pantalla y de qué naturaleza es (A-10). Revisión de solo lectura de DD-2026-00001, 00002 y 00003 con las intervenciones humanas identificadas: `qa/REVISION_REQUISITOS_PENDIENTES_DD_2026-10-30.md`. Ningún requisito se simuló para obtener READY. Porcentajes aceptados sin cambio (70 % y 68,2 % del MVP).

**Actualización (2026-10-30, noche):** el propietario decidió **mantener D-39**: una entrega ya registrada no admite añadir parcelas ni completar su origen; si se conoce el origen real, se registra una entrega nueva con su parcela. No se construye una corrección de origen. Sin cambio de código. Porcentajes aceptados sin cambio.

**Actualización (2026-10-30, noche):** SHA validado y desplegado **`3b12839`** (esquema `0076`): correcciones F02–F08 de la orden consolidada (ficha del documento con sus entregas, cobertura histórica declarada por organización, reportes con alcance y hora legible, productos, perfil jurídico, descarga de geometrías, estado de Whisp) y la prueba técnica de la cadena completa (`8129662`). Revisión por rol APROBADA en 22 contextos. Traspasos: propuesta preparada, salida real sigue bloqueada. Evidencia: `docs/qa/EVIDENCIA_CORRECCIONES_F01_F11_2026-10-30.md`. Porcentajes aceptados sin cambio.

**Actualización (2026-10-30, noche):** P1-007 tramo 1 en candidato: credenciales de EUDR-IS cifradas por organización y entorno (migración `0077`, cargador local `npm run eudr-is:cargar`, pantalla «Conexión EUDR-IS») y comprobación Echo en ACCEPTANCE con interruptor `EUDR_IS_LIVE_CALLS` apagado por defecto. No hay presentación de DDS; el expediente sigue `NOT_SUBMITTED`. Contratos: producción solo ofrece DDS V3, ACCEPTANCE ofrece V3 y V4. Pendientes concretos: organización y entorno de las credenciales reales (los indica el propietario), contraste de XSD V3/V4, presentación de ensayo y conciliación.

**Actualización (2026-10-31):** SHA validado y desplegado **`74d0f39`** (esquema `0077`, `/version` sin `+sucio`): P1-007 tramo 1 (credenciales de EUDR-IS cifradas por organización y entorno, cargador local, pantalla «Conexión EUDR-IS» y Echo en ACCEPTANCE; llamadas reales apagadas) más la corrección del reloj del reintento satelital que causó un fallo intermitente en `b3c2f0b`. Cargar credenciales reales queda pendiente de que el propietario indique organización y entorno. Presentación de DDS, recibos y conciliación: siguiente tramo. Evidencia: `docs/qa/EVIDENCIA_P1-007_TRAMO1_2026-10-31.md`. Porcentajes aceptados sin cambio.

**Actualización (2026-11-01):** P1-007 tramo 2 en candidato: presentación de DDS con transporte controlado (mensaje V3/V4 por entorno, preparación, envío, conciliación sin reenvío automático y consulta; permiso `dd:submit`; migración `0078`). No hay llamadas reales ni PRODUCTION. Paquete de decisiones para las siete compuertas de `READY`: `docs/decisiones/DESBLOQUEO_READY_PAQUETE_DE_DECISIONES_2026-11-01.md`. Porcentajes aceptados sin cambio.

**Actualización (2026-11-01, ensayo satelital):** análisis satelital local acotado a una geometría artificial listada con su huella (migración `0079`, `SATELLITE_TRIAL_PLOT_IDS` en Compose para API y worker, alcance `LOCAL_TRIAL` persistente y excluido del expediente aunque Whisp pase a `SELECTED`). No registra D-09 parte B ni autoriza parcelas reales. Guía: `docs/operacion/ANALISIS_SATELITAL_ENSAYO_LOCAL.md`.
