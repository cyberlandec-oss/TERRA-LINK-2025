# Propuesta: documentos de exportación del embarque (opción 2)

Estado: **ADOPTADA el 2026-12-10 (el propietario aprobó D-1 a D-5) e IMPLEMENTADA localmente** (migración 0081, API, pantallas y prueba de integración `documentos-exportacion.int-spec.ts`). La validación completa y el despliegue local se registran en `docs/23_ESTADO_DESARROLLO.md`. Los tipos siguen siendo **orientativos**: no hay norma redactada que fije un conjunto exigible. Fecha: 2026-12-10.
Origen: revisión por rol del 2026-12-10 (qué documentos sube y revisa cada rol). Complementa `docs/12`, `docs/13` y `docs/22`; no modifica ninguna decisión adoptada.

## 1. Hallazgo

El catálogo de sistema tiene 7 tipos documentales (`LAND_TENURE`, `DELIVERY_SUPPORT`, `FIELD_PHOTO`, `FIELD_EVIDENCE`, `ENVIRONMENTAL_SUPPORT`, `LABOR_SUPPORT`, `THIRD_PARTY_RIGHTS_SUPPORT`). Todos describen el origen y la entrega. Hoy:

| Dato verificado en el código | Consecuencia |
| --- | --- |
| `documents.owner_type` y `document_links.entity_type` admiten solo `producer`, `plot` y `delivery` (migración 0018) | Un documento no puede colgarse de un **embarque** |
| `EXPORT_MANAGER` no tiene `document:upload` (`apps/api/src/authz/catalog.ts`) | El exportador no puede aportar documentos; los suben la administración o el responsable EUDR |
| `BUYER` no tiene permisos propios (`[]`): solo ve lo que una concesión le otorga | El operador europeo no puede ver nada de un embarque salvo por concesión de instantánea (soportes y geometrías) |
| `docs/13` §«Seis cosas…» punto 5: la vista limitada «no es el expediente completo que un operador europeo necesita» | La brecha ya está reconocida; falta el mecanismo |

Esta propuesta cubre **solo** la documentación comercial y de transporte del embarque. No toca la presentación de la DDS (P1-007), ni el traspaso entre organizaciones (A-03/D4), ni el perfil jurídico.

## 2. Principios (heredados de la documentación raíz)

1. Subir un documento **no** lo aprueba ni prueba cumplimiento: huella y antivirus son controles técnicos, no autenticidad (`docs/12`).
2. Quien sube **no** verifica su propio documento (separación de funciones, ya vigente en mitigaciones y documentos).
3. Los tipos son **orientativos, no requisitos uniformes**: qué documentos exige cada operación lo define la regla aplicable y el exportador, no Terra Link (`docs/contexto`, §5.3). No se inventa una lista legal.
4. Versiones inmutables; una versión nueva no hereda la aprobación; todo uso queda en auditoría.
5. Datos personales y precios se tratan como sensibles; el comprador solo ve lo concedido de forma explícita y apagada por omisión.
6. Un documento de embarque no sustituye ni completa un `READY`, un riesgo o una DDS.

## 3. Tipos documentales propuestos

Todos con titular `shipment` (nuevo) y clasificación `OPERATIONAL`, salvo indicación. **Ejemplos orientativos tomados de la práctica de exportación citada como «documentación de exportación» en B05 (pp. 19–25 y 35–36); el propietario confirma cuáles se adoptan.**

| Código | Documento | Notas |
| --- | --- | --- |
| `COMMERCIAL_INVOICE` | Factura comercial | Contiene precios: sensibilidad comercial (ver D-4) |
| `PACKING_LIST` | Lista de empaque | |
| `TRANSPORT_DOCUMENT` | Documento de transporte (conocimiento de embarque, guía aérea u otro) | |
| `EXPORT_CUSTOMS_DECLARATION` | Declaración aduanera de exportación | |
| `PHYTOSANITARY_CERTIFICATE` | Certificado fitosanitario | Emitido por la autoridad; aquí solo se adjunta |
| `CERTIFICATE_OF_ORIGIN` | Certificado de origen | |
| `SHIPMENT_QUALITY_CERTIFICATE` | Certificado de calidad del embarque | No sustituye la decisión de calidad del lote |
| `VOLUNTARY_CERTIFICATION` | Certificación voluntaria (orgánico u otra) | `docs/13`: aporta soporte cuando aplica y no sustituye la diligencia |
| `OTHER_EXPORT_SUPPORT` | Otro soporte de exportación | Con título obligatorio |

No se propone validar el contenido (partida arancelaria, importes, fechas de la autoridad): solo se registra, versiona, escanea y revisa.

## 4. Quién sube, revisa y ve

| Rol | Sube | Revisa | Ve |
| --- | --- | --- | --- |
| `EXPORT_MANAGER` | **Sí**, solo tipos de exportación y solo sobre embarques que gestiona (permiso nuevo y acotado, p. ej. `shipment:attach_document`) | No | Los de sus embarques |
| `ORG_ADMIN` | Sí (ya tiene `document:upload`) | **Sí**, como segunda persona respecto de quien subió | Todos |
| `EUDR_MANAGER` | Sí | **Sí** (segunda persona) | Todos |
| `MANAGER` | Sí | No | Los de su organización |
| `AUDITOR` | No | No | Lectura dentro de su encargo |
| `BUYER` (operador en Europa) | No | No | **Solo** lo que una concesión explícita incluya (ver D-3) |
| Resto de roles | Sin cambio | Sin cambio | Sin cambio |

## 5. Cambios técnicos previstos (sin escribirlos todavía)

1. **Migración aditiva** (no reescribe 0018): ampliar los `CHECK` de `documents.owner_type` y `document_links.entity_type` con `shipment`; actualizar los triggers de mismo tenant para validar el embarque; insertar los tipos de la sección 3 (el catálogo se cambia solo por migración).
2. **Autorización:** permiso acotado para `EXPORT_MANAGER`; el servidor comprueba usuario, organización, embarque y tipo (la UI no da seguridad).
3. **API:** subida y vínculo sobre `/shipments/{id}/documents`; lectura incluida en la ficha del embarque; reutiliza escaneo, huella, versiones y revisión actuales.
4. **Web:** sección «Documentos del embarque» en la ficha del embarque, con estados separados (subida, escaneo, revisión, vigencia) y mensajes de recuperación.
5. **Concesión:** nueva opción explícita y apagada por omisión para que el destinatario vea los documentos del embarque (no editable; se revoca y se concede otra, como `include_documents` e `include_geometries`).
6. **Despacho (D-34):** una comprobación **informativa** «Documentos de exportación aportados / sin revisar» en las comprobaciones del embarque; no bloquea salvo decisión del propietario (D-2).
7. **Pruebas:** integración con PostgreSQL real (permitido y prohibido por rol, otro tenant 404, versión nueva sin aprobación heredada, archivo infectado no disponible, destinatario sin concesión 403/404, concesión vigente y revocada); e2e Playwright del flujo exportador → revisión → destinatario; OpenAPI actualizada.
8. **Auditoría:** subida, revisión y lectura del destinatario registradas.

## 6. Decisiones que necesito del propietario (en bloque)

| # | Decisión | Opciones | Recomendación | Consecuencia |
| --- | --- | --- | --- | --- |
| D-1 | Lista de tipos de la sección 3 | (a) adoptarla completa; (b) recortarla/ampliarla | **(a)** como orientativa, con `OTHER_EXPORT_SUPPORT` como válvula | Cambiar la lista después exige otra migración |
| D-2 | ¿Los documentos de exportación bloquean el despacho? | (a) informativos; (b) bloquean si falta alguno | **(a)**: no hay norma redactada que defina cuáles son exigibles; bloquear sería inventar un requisito | Con (b) hay que fijar la lista exigible por destino |
| D-3 | ¿Los ve el operador europeo? | (a) concesión explícita y apagada por omisión; (b) nunca | **(a)** | Con (a) se añade una opción a la concesión; con (b) la brecha del comprador sigue |
| D-4 | Tratamiento de la factura (precios) | (a) igual que el resto de soportes; (b) opción de concesión separada para documentos con precios | **(b)** si el destinatario no es el comprador final; **(a)** si lo es | (b) añade una segunda opción de concesión |
| D-5 | ¿Quién sube? | (a) `EXPORT_MANAGER` con permiso acotado; (b) solo administración y EUDR | **(a)** | (b) deja al exportador sin poder aportar lo propio |

Mientras no se decida, el trabajo independiente continúa sin esto. No hay decisiones bloqueantes para la web actual: esta propuesta amplía, no corrige un fallo.

## 7. Alcance fuera de esta propuesta

- Presentación de la DDS y sus campos del destino (EUDR-IS/TRACES): P1-007, sin cambio.
- Traspaso de lotes a la Exportadora: A-03/D4, sin cambio.
- Validación del contenido de los documentos o integración aduanera.
- Lo que el operador europeo debe verificar en su propia diligencia: es suyo; Terra Link solo entrega lo que la organización concede.

## 8. Criterios de aceptación propuestos (para DONE_LOCAL tras decidir)

1. El exportador sube, versiona y consulta documentos de **sus** embarques; no puede subir tipos de origen ni a embarques ajenos.
2. Quien sube no puede aceptar su propio documento; la administración o el responsable EUDR sí.
3. Un archivo infectado, pendiente de escaneo o con huella distinta no se descarga ni se concede.
4. El destinatario sin concesión recibe 403/404; con una vigente ve solo las versiones exactas concedidas; revocada, no ve nada.
5. Ninguna pantalla afirma que estos documentos prueben cumplimiento, `READY` ni presentación de DDS.
6. `npm run validate` aprobado sobre el commit, más las pruebas dirigidas de la sección 5.7.
