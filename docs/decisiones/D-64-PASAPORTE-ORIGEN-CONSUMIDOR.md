# D-64 — Pasaporte de origen para el consumidor (QR en el empaque)

**Estado: ADOPTADA por el propietario (2026-12-30).** Historia: **P1-002** (QR/pasaporte), ampliada con la audiencia
`CONSUMER` que describe la fuente S3 §38 («GAP 12 — Digital Product Passport para cacao»).

## 1. Fuente e instrucción

S3 §38, literal: «Digital Product Passport para cacao. No como sustituto del DDS. Como una capa comercial. QR
“Conoce el origen de este cacao.” Y dependiendo del usuario: consumidor; comprador; auditor; exportador. Cada uno ve
diferente información.»

Instrucción del propietario (2026-12-30): el sistema de QR es una propuesta fuerte de Terra Link. Lo usan los fabricantes
de productos elaborados (chocolate, manteca de cacao, etc.) en sus empaques, para que el consumidor final en Europa vea
desde la percha la trazabilidad y el origen del cacao. Es una ventaja competitiva para la marca, el comprador europeo y la
exportadora. **Se muestra solo lo que se puede mostrar y solo lo que autoricen el comprador europeo y la exportadora.**

## 2. Qué cambia respecto de RF-47 / RF-33

La referencia pública de RF-47 y su QR **siguen igual**: son internos, exigen sesión y permiso y no revelan nada. El
pasaporte es **otra cosa**, con su propio identificador:

| | Referencia interna (RF-47/RF-33) | Pasaporte de origen (D-64) |
|---|---|---|
| Quién lo abre | Miembros con permiso y concesionarios | **Cualquiera, sin cuenta** |
| Qué muestra | El recurso vivo, según permisos | **Una proyección congelada** aprobada por dos partes |
| Identificador | `public_reference` (12 bytes) | `token` aparte (12 bytes aleatorios, base64url); conocer uno no da el otro |
| Cambia con el tiempo | Sí, es el recurso | **No**: contenido fijo con huella; para cambiarlo se publica uno nuevo |

## 3. Decisiones adoptadas

1. **Doble autorización.** Una persona de la exportadora con `passport:manage` (administración o responsable EUDR) propone
   el pasaporte y elige qué bloques mostrar. El comprador europeo lo aprueba desde su concesión vigente sobre esa instantánea y
   añade marca y producto. Sin las dos aprobaciones no se publica nada.
2. **Solo sobre un expediente aprobado.** La base es una instantánea `READY` con revisión `APPROVED`. Un expediente
   bloqueado o no apto **no puede** tener pasaporte.
3. **Contenido congelado.** Al publicar se fija el contenido en JSON canónico con su huella SHA-256. La página pública
   muestra exactamente eso. Una corrección posterior del expediente no lo reescribe: se retira y se publica otro.
4. **Retiro por cualquiera de las dos partes**, con motivo y auditoría. El QR impreso sigue llevando a la página, que dice
   «Este pasaporte fue retirado» y no muestra el contenido.
5. **Bloques que se pueden mostrar** (cada uno se elige uno por uno; por omisión, apagados salvo producto y país):
   - producto y país de origen (siempre);
   - región: provincia, o provincia y cantón;
   - número de productores y de parcelas, y superficie total redondeada;
   - período de cosecha declarado;
   - análisis satelital: proveedor, fecha y cuántas parcelas tienen análisis valorado como suficiente por una persona;
   - evaluación de riesgo: «riesgo concluido como despreciable con revisión humana», atribuido a la exportadora;
   - beneficio: fermentación y secado (fechas y humedad final);
   - exportación: mes de despacho y país de destino;
   - nombre de la exportadora;
   - mensaje de origen escrito por la exportadora (máx. 600 caracteres); el comprador lo ve antes de aprobar.
6. **Lo que nunca se muestra:** nombres, documentos o datos de contacto de productores; coordenadas o polígonos; documentos;
   precios, cantidades y facturas; identificadores internos; códigos de lote, de entrega o de expediente. Mostrar productores
   por nombre exigiría su consentimiento individual: queda fuera.
7. **Textos prohibidos.** La página no dice «libre de deforestación certificado», «conforme a la EUDR» ni «certificado».
   Cada afirmación va atribuida («según la exportadora», «dato del proveedor satelital») y la página dice siempre: *no es una
   certificación ni la declaración de diligencia debida (DDS) que el operador presenta ante la UE*. Esto es prudente frente a
   la normativa europea sobre alegaciones ambientales; la revisión jurídica de los textos sigue pendiente.
8. **Idiomas:** español, inglés y alemán para los textos fijos. Lo que escriben las partes se muestra tal cual.
9. **Lecturas:** se cuentan por día en un contador agregado, sin IP, sin navegador y sin cookies. Las dos partes ven las
   cifras.
10. **Abuso:** la ruta pública responde lo mismo para «no existe» y «borrador», y limita las peticiones por origen en memoria,
    sin guardar direcciones.

## 4. Lo que queda fuera de esta entrega

- Un pasaporte que combine varios lotes o varias exportadoras en un mismo producto. Hoy es un pasaporte por expediente.
- Mapa en la página pública. Se muestra la región en texto; un mapa aproximado necesita una decisión aparte sobre
  precisión.
- Revisión jurídica de los textos públicos en cada mercado de la UE.
- Dominio público definitivo: el enlace usa la URL web configurada (`WEB_ORIGIN`); antes de imprimir empaques reales debe ser el dominio de producción.
