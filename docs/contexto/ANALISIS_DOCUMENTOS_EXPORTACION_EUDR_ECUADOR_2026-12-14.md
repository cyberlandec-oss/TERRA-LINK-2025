# Análisis: documentos para exportar cacao a la UE (EUDR) frente a Terra Link — 2026-12-14

**Estado: adoptado por el propietario (2026-12-14) e implementado como una sola entrega (ver `docs/23`).** Orienta; no certifica ni sustituye la norma.

## Fuente y límites
Texto aportado por el propietario (respuesta de asistente con enlaces a MAG/Agrocalidad, Comisión Europea, SENAE y portales privados). Es una **fuente secundaria**: se trata como guía orientativa, igual que las guías de `CONTEXTO_FUNCIONAL_EUDR_ECUADOR_2026-10-22.md`. A confirmar con la fuente oficial antes de volverlo regla: nombres de registros (SURO, GUIA/VUE), exigencias del IESS, plazos de aplicación de la EUDR. El exportador entrega un paquete verificable; la DDS la presenta el importador/operador europeo (coincide con «paquete DD interno ≠ presentación oficial», `.claude/rules/00-domain.md`).

## Tres categorías del artículo y su cobertura
| Documento | Cobertura previa | Titular |
|---|---|---|
| Geolocalización (punto o polígono; >4 ha polígono; 6 decimales) | Cubierto | Parcela (GeoJSON) |
| Mapeo de la cadena de suministro | Cubierto | Productores, entregas, lotes |
| Tenencia, ambiental, laboral, terceros | Cubierto, genérico | Productor o parcela |
| DAE, factura, packing list, BL, fitosanitario, origen | Cubierto (2026-12-12) | Embarque |
| BPA / orgánico | Parcial (solo embarque) | **Nuevo:** productor o parcela |
| Liquidación de compra, guía de remisión (SRI) | **Cubierto** (corrección al implementar): son `support_kind` de los soportes de entrega (`REMISSION_GUIDE`, `PURCHASE_SETTLEMENT`) sobre documentos `DELIVERY_SUPPORT` | Productor/parcela de origen, vinculado a la entrega |
| RUC, SURO, registro Agrocalidad, IESS, impuestos | **No existía** | **Nuevo:** titular `organization` |
| Permiso ambiental MAATE | Genérico | **Nuevo:** tipo específico (parcela/productor) |

## Roles (decisión adoptada)
| Documento | Sube | Verifica | Ve |
|---|---|---|---|
| Tenencia, ambiental, laboral, terceros, BPA/orgánico, permiso MAATE | Productor (propios), Supervisor, Responsable EUDR, Administrador | Responsable EUDR o Administrador (otra persona) | Trazabilidad, Auditor, Comprador con concesión |
| Soportes de entrega (liquidación de compra / guía de remisión) | Operador de recepción (permiso acotado `document:upload_delivery_support`) y los anteriores | Responsable EUDR o Administrador (otra persona) | EUDR, Exportación, Auditor |
| RUC, SURO, Agrocalidad, IESS, impuestos (organización) | Administrador | Responsable EUDR (otra persona) | Exportación, Auditor, Comprador con concesión (futuro) |
| Embarque | Responsable de exportación y Administrador | EUDR o Administrador (otra persona) | Comprador con concesión, Auditor |

Separación de funciones: **quien sube una versión no la revisa**, en todos los documentos (antes solo embarque).

## Decisiones tomadas
1. Titular `organization` para documentos de la exportadora (sube Administrador; revisa otra persona).
2. Permiso acotado `document:upload_delivery_support` al Operador de recepción, solo para liquidaciones y guías.
3. Separación de funciones en todos los documentos.
4. Lista de verificación «documentos para exportar» en la debida diligencia, **informativa** (no bloquea ni acredita cumplimiento).
5. Siete tipos nuevos (cinco de la organización: `ORG_RUC`, `ORG_SURO_REGISTRY`, `ORG_AGROCALIDAD_REGISTRY`, `ORG_IESS_COMPLIANCE`, `ORG_TAX_COMPLIANCE`; dos de origen: `GOOD_PRACTICES_CERT`, `ENVIRONMENTAL_PERMIT`) + vencimiento opcional por versión (`expires_at` ya existía). Liquidación y guía no necesitan tipo nuevo.

## Cómo quedó (migración 0082)
- Titular `organization` (`owner_id` = la propia organización, verificado por trigger). Ver: Administrador, Responsable EUDR, Auditor (`dd:read`) y Responsable de exportación (`shipment:manage`); no recepción, trazabilidad ni productor. Aportar: `organization:update` (Administrador).
- Separación de funciones en todos los titulares (antes solo embarque). Consecuencia: una organización con una sola persona con `document:review` no puede revisar lo que ella misma aporta.
- Operador de recepción: `document:upload_delivery_support` (sin `document:read`: no lista ni vincula; vincular a la entrega lo hace quien tenga `document:read` y alcance sobre el productor), solo tipo `DELIVERY_SUPPORT` sobre productor/parcela existentes de su organización.
- `GET /api/v1/organizations/:orgId/export-documents-checklist` (informativo; `dd:read` o `shipment:manage`); se muestra en Documentos y en Debida diligencia.
- Pendiente: compartir documentos de la organización con el comprador mediante concesión (hoy no se comparten).

## Contraste de nombres con fuentes públicas (2026-12-14)

Búsqueda pública, no consulta a la autoridad; **no sustituye** confirmar con MAG, Agrocalidad, IESS y SRI antes de usar los nombres en texto oficial.

| Documento | Lo que se encontró | Estado |
| --- | --- | --- |
| SURO | «Sistema Único de Registro de Operadores» del MAG, presentado en 2025 para exportar cacao bajo el EUDR; la prensa lo vincula a la georreferenciación y al sistema GUIA, con respaldo de Agrocalidad. No se halló página oficial ni lista de requisitos. | Nombre coherente con el catálogo; requisitos sin confirmar. |
| Agrocalidad | La Agencia de Regulación y Control Fito y Zoosanitario tiene el trámite «Solicitud de registro de operadores de exportación de plantas, productos vegetales y artículos reglamentados» (gob.ec); exige además registro en GUIA y en ECUAPASS/VUE (SENAE). | Nombre coherente («Registro de operador en Agrocalidad»); documentos exigidos y vigencia sin confirmar. |
| IESS | Nombre oficial del trámite: «Certificado de cumplimiento de obligaciones patronales» (código IESS-028-04-01 en gob.ec); se obtiene en el portal, sección Empleadores. | Coincide con el catálogo. |
| SRI | No se contrastó en esta búsqueda («cumplimiento tributario» queda orientativo). | Pendiente. |
| Guía de remisión / liquidación de compra | No se contrastaron; se tratan como soportes de entrega (`DELIVERY_SUPPORT`). | Pendiente. |

Fuentes: [El Diario (SURO)](https://www.eldiario.ec/manabi/ministerio-de-agricultura-presento-el-sistema-de-registro-para-exportacion-bajo-normativa-europea-11042025/) · [gob.ec Agrocalidad](https://www.gob.ec/arcfz/tramites/solicitud-registro-operadores-exportacion-plantas-productos-vegetales-articulos-reglamentados) · [gob.ec IESS](https://www.gob.ec/iess/tramites/emision-certificado-cumplimiento-obligaciones-patronales).
