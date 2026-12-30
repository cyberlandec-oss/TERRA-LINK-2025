# Evidencia — Pasaporte de origen con QR para el empaque (D-64) y QR internos en la cadena

Fecha: 2026-12-30 · Rama `claude/kind-galileo-jrmmqw` · Entorno: equipo local (DEMO «Cooperativa Río Verde»).
Decisión: `docs/decisiones/D-64-PASAPORTE-ORIGEN-CONSUMIDOR.md`. Pedido del propietario: ofrecer a los fabricantes de productos
elaborados (chocolate, manteca de cacao…) un QR en sus empaques para que el consumidor europeo vea el origen del cacao, mostrando
solo lo que autorizan la exportadora y el comprador europeo.

> **Alcance honesto.** Es **DONE_LOCAL** (demostración local). **No** es producción: el enlace del QR usa `WEB_ORIGIN` local
> (`http://localhost:3000`) y debe apuntar a un dominio público antes de imprimir empaques reales. El pasaporte **no** es una
> certificación, ni la DDS, ni acredita conformidad EUDR; lo dice en sus tres idiomas. Los textos para consumidor no tuvieron
> revisión jurídica ni de declaraciones comerciales en la UE (pendiente externo, D-64 §5).

## 1. Qué se construyó

| Pieza | Dónde | Qué hace |
|---|---|---|
| Datos | migración `0101_d64_pasaporte_consumidor` (aditiva) | `consumer_passports` con contenido **congelado** (SHA-256), sin borrado, inmutable tras publicar; correspondencia de organización, instantánea, concesión y comprador por disparador; `consumer_passport_views` (lecturas por día, sin IP). |
| API exportadora | `api/v1/organizations/:orgId/passports` | candidatos (solo expedientes **READY + aprobados** con concesión vigente del comprador), vista previa, proponer (idempotente), listar, ver, QR, retirar. Permisos `passport:read` / `passport:manage` + `dd:read`. |
| API comprador | `api/v1/buyer-passports` | ver propuestas, **aprobar con marca y producto** (exige concesión vigente y huella de la vista previa sin cambios), rechazar, retirar, QR. |
| API pública | `GET api/v1/public/passports/:token` | sin sesión; solo publicado; borrador/rechazado/inexistente → mismo 404; retirado → aviso sin contenido; límite de frecuencia. |
| Web pública | `/p/<token>` | página para el teléfono del consumidor en **español, inglés y alemán** (según el navegador, con selector). |
| Web exportadora | `/organizaciones/<id>/pasaportes` | elegir bloques (lista blanca), mensaje de origen, vista previa exacta, enviar al comprador, estado, lecturas y retiro. |
| Web comprador | «Compartido contigo» | revisar la vista previa, escribir marca y producto, aprobar/rechazar/retirar. |
| Etiqueta del empaque | `/etiqueta/pasaporte/<id>` | descarga del **QR vectorial (SVG)** para la imprenta y hoja de etiquetas imprimible (es/en/de). |
| QR internos (RF-33) | entrega, parcela, embarque, productor, instantánea DD | panel plegable con referencia, QR y **etiqueta interna imprimible** (`/etiqueta/referencia/<ref>`); nueva ruta `GET …/public-references/{tipo}/{id}` con la misma autorización que resolver. |
| Enlace directo del comprador | `/r/<ref>` → `/compartido?grant=<id>` | quien escanea el QR de un recurso que le concedieron llega a **esa** concesión, no a la lista. |

Lo que **nunca** sale en el pasaporte: nombres de productores, coordenadas o polígonos, documentos, cantidades, precios, códigos de
parcela/entrega/lote/embarque ni identificadores internos.

## 2. Pruebas

| Prueba | Resultado |
|---|---|
| `test/pasaporte-consumidor.int-spec.ts` (PostgreSQL real, 7 casos) | aprobada: expediente no apto rechazado; bloques sin datos rechazados; **lista blanca**; autorización (permitido y prohibido, otra organización, concesión ajena); flujo completo; idempotencia; aprobación con huella; **QR decodificado con `jsqr`** igual al enlace público; inmutabilidad en base; retiro por ambas partes; rechazo; concesión revocada; **bloque de procesos** (deduplicado, cancelados fuera). |
| `test/public-references.int-spec.ts` (+1 caso Q4) | aprobada: referencia por entidad con control autorizado y respuestas opacas (otra organización, tipo desconocido, identificadores mal formados, sin permiso, sin sesión). |
| Barridos de rutas y de tokens personales | aprobados; la ruta pública se registró **explícitamente** en ambos inventarios cerrados. |
| `lib/i18n.test.ts` | aprobada: textos de la exportadora en inglés; los fijos de la página pública existen en es/en/de y **no afirman certificación ni conformidad**. |

### Validación completa (una por candidato)

| Candidato | Resultado | Motivo |
|---|---|---|
| `65f47bd` | **FALLIDA** (1418/1419) | el barrido de tokens personales (A-11) no tenía la ruta pública nueva en su lista cerrada. Corregido en el siguiente candidato. |
| `3bb5b91` | **APROBADA** (1419 unitarias+integración, 283 E2E) | — |
| `fd9a217` | **APROBADA** (API 1420, web 39, mcp 20, E2E 283; registros `validation-results/2026-12-30T02-53-20-227Z`; el único archivo sin commit era este documento) | la demostración con datos DEMO reveló un 500 en el bloque «Fermentación y secado» (SQLSTATE 42P10) que la fixture no cubría; corregido y cubierto con prueba nueva que falla con la consulta anterior. |

## 3. Demostración en despliegue local (lote A, DD-2026-00003)

Script: `node e2e/review/ejemplo-completo/9-pasaporte-consumidor.mjs` → **17/17 comprobaciones correctas**
(resultado detallado en `validation-results/ejemplo-completo/fase9.json`, ignorado por git).

1. La exportadora (`eudr.cooperativa`) ve como candidato **DD-2026-00003 instantánea 4** (READY, aprobada); el expediente no apto
   **DD-2026-00004 no aparece**.
2. Propone **PAS-2026-00001** al comprador europeo (`comprador.importador`) con los bloques provincia y cantón, familias,
   parcelas y superficie, cosecha, fermentación y secado, satélite, riesgo, exportación y exportadora. Queda **pendiente**: no hay QR
   (409) ni página pública.
3. El comprador lo aprueba con la marca **«Chocolates Europa»** y el producto **«Tableta 70 % cacao Ecuador · Manabí»** (chocolate).
   Queda **publicado** y congelado con huella `2bee049e05763c5f604f1a04dab817978291b0176fcd29a9008d243736b10ed0`.
4. El consumidor abre la página **sin sesión** (200). Contenido publicado: Ecuador · Bolívar, Manabí · 5 familias · 6 parcelas ·
   12,1 ha · cosecha 17–18 dic 2026 · fermentación 22–27 dic · secado 27–29 dic con humedad final 7,0 % · exportación dic 2026 a
   Alemania · análisis satelital de Whisp en 6/6 parcelas (dato del proveedor, revisado por una persona) · riesgo concluido
   despreciable con revisión humana · expediente aprobado internamente (16/16 requisitos).
5. **Cero fugas**: ningún nombre ni código de productor, código de parcela, lote, entrega o embarque, ni coordenadas.
6. Un token inventado → 404. El QR del empaque **decodifica exactamente** al enlace público.
7. El embarque muestra su **QR interno** (uso interno: exige sesión y permiso).

Datos existentes conservados: la migración solo añade tablas (tras aplicarla: 27 usuarios y 28 organizaciones, ninguna creada por esta entrega); sin seed, sin
reinicios, sin cuentas nuevas.

## 4. Capturas (`docs/qa/capturas/pasaporte/`)

| Archivo | Quién | Qué |
|---|---|---|
| `01-consumidor-telefono-es.jpg` / `-en` / `-de` | consumidor, sin sesión (iPhone 13 emulado) | página pública en los tres idiomas |
| `02-exportadora-pasaportes.jpg` | Responsable EUDR | propuesta de bloques y lista con estado y lecturas |
| `03-comprador-pasaportes.jpg` | comprador europeo | contenido publicado (congelado) y retiro |
| `04-etiqueta-empaque.jpg` | comprador europeo | QR vectorial y hoja de etiquetas |
| `05-qr-interno-embarque.jpg` | administración | QR interno del embarque |
| `PAS-2026-00001-qr.svg` | — | QR vectorial del empaque |

## 5. Pendientes y límites

- **Dominio público** para `WEB_ORIGIN` antes de imprimir empaques (el QR codifica el enlace; cambiarlo después invalida lo impreso).
- Revisión jurídica de los textos para consumidor y de las declaraciones comerciales en la UE (externo).
- Productos con **varios lotes** (mezclas) y mapa para consumidor: fuera de alcance de D-64.
- La PWA del productor no cambia (sigue solo para productores).
- Teléfono físico: la página se probó con emulación de dispositivo, no en un teléfono real.
