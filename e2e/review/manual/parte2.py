from motor import *


def generar():
    parte('III', 'El administrador de la organización',
          'La persona que configura su organización y la deja lista para operar: invita al equipo, asigna roles, vincula a los productores '
          'con su cuenta, define su lista legal, sube los documentos de la organización y decide qué compartir con terceros.')
    cap('8', 'Manual del administrador de organización', 'Cuenta de la demo: Carmen Zambrano · admin.cooperativa@demo.terralink.local · Cooperativa Río Verde. '
        'En el acopio: Patricia Intriago; en la exportadora: Fernando Alcívar; en el importador: Claire Dubois.', rol='Administrador')
    p('El administrador tiene todas las capacidades operativas de su organización (puede registrar entregas, formar lotes o preparar embarques, '
      'como hace Carmen en el video), pero su tarea propia es la **configuración y el gobierno**. Sigue sujeto a la regla de cuatro ojos: '
      'no puede aprobar lo que él mismo aportó.')

    sec('8.1', 'Miembros e invitaciones')
    img('admin.cooperativa-02-miembros.png', 'Miembros e invitaciones: cada persona con su correo, su rol, su estado y las acciones «Desactivar» y «Cambiar roles».', 0.62)
    sub('Invitar a una persona')
    campos([
        ['Correo', 'Correo personal de trabajo de la persona. La cuenta es individual: nunca se comparte entre dos personas.', 'tecnico3@cooperativa.ec', 'Sí'],
        ['Rol', 'Auditor, Comprador, Responsable EUDR, Responsable de exportación, Técnico de campo, Supervisor, Administrador de organización, Productor, Operador de calidad, Operador de recepción o Responsable de trazabilidad (capítulo 4). Elija el mínimo necesario para su trabajo.', 'Técnico de campo', 'Sí'],
    ])
    pasos(['Menú **Miembros** → sección **Invitar a una persona**.',
           'Escriba el correo, elija el rol y pulse **Generar enlace de invitación**.',
           'Envíe el enlace a la persona. Al abrirlo crea su contraseña y entra con ese rol.',
           'La lista **Invitaciones** muestra cada invitación como Pendiente o Aceptada.'])
    sub('Cambiar roles, desactivar y reactivar')
    lista(['**Cambiar roles:** marque los roles nuevos y escriba el **Motivo del cambio (queda en la auditoría)**. Una persona puede tener varios roles (por ejemplo, Supervisor y Responsable de trazabilidad).',
           '**Desactivar:** corta el acceso de la persona a esta organización. Pide **Motivo (queda en la auditoría)**. Su historia y lo que registró se conservan.',
           '**Reactivar:** devuelve el acceso, también con motivo.'])
    nota('alerta', 'Error frecuente', 'Dar «Administrador» a todos «para que no tengan problemas». Rompe la separación de funciones y la trazabilidad de quién hizo qué. '
         'Asigne el rol que corresponde al trabajo real de cada persona.')
    venta('«Cuando alguien deja la cooperativa, se desactiva en un clic y todo lo que registró sigue ahí, con su nombre.»')

    sec('8.2', 'Vincular a una productora con su cuenta')
    img('c4-ana.jpg', 'Ficha de Ana Vélez: «Acceso propio del productor» muestra en verde la persona vinculada.', 0.5625)
    p('Una **cuenta** (correo y contraseña) y un **registro de productor** (datos y finca) son cosas distintas. Para que una productora vea su finca desde el teléfono hay que unirlas: eso es **vincular**, y solo lo hace la administración.')
    pasos(['Invite a la productora desde **Miembros** con el rol **Productor** y espere a que acepte.',
           'Abra su ficha en **Productores** y baje a **Acceso propio del productor**.',
           'En **Persona con el rol productor** elija su cuenta (la lista muestra solo cuentas con ese rol aún no vinculadas).',
           'Escriba el **Motivo** (obligatorio) y confirme. Desde ese momento la productora ve «Mi finca» (capítulo 11).'])
    campos([['Motivo', 'Cómo se comprobó que la cuenta es de esa persona. Nunca vincule solo porque el nombre o el correo se parecen.', 'Presentó su cédula en la oficina el 30/12 y confirmó su correo', 'Sí']])
    p('El mismo formulario permite **desvincular** (por ejemplo, si la persona deja la cooperativa), también con motivo. Todo queda en el historial y en la auditoría.')

    sec('8.3', 'Centros de acopio')
    img('admin.cooperativa-05-centros.png', 'Centros de acopio: lugares donde se reciben entregas.', 0.32)
    campos([
        ['Código', 'Código corto y único del centro.', 'DEMO-CA-01', 'Sí'],
        ['Nombre', 'Nombre con el que lo reconoce el equipo.', 'Centro de acopio Calceta', 'Sí'],
        ['Tipo', 'Centro de acopio, Bodega u Otro.', 'Centro de acopio', 'Sí'],
    ])
    p('Pulse **Registrar centro**. **Desactivar** un centro conserva su historia; se puede reactivar. Los centros aparecen después en las entregas, las recepciones, el inventario y el centro de salida de los embarques.')

    sec('8.4', 'Productos')
    img('admin.cooperativa-06-productos.png', 'Productos: cacao en baba, fermentado, seco y clasificado, en kilogramos.', 0.45)
    campos([
        ['Código', 'Mayúsculas, números, guion o guion bajo. Único en la organización. **No se cambia después.**', 'CACAO_SECO', 'Sí'],
        ['Nombre', 'Nombre legible.', 'Cacao seco', 'Sí'],
        ['Estado o presentación', 'Cacao en baba, fermentado, seco o clasificado. **No se cambia después.**', 'Cacao seco', 'Sí'],
        ['Unidad de medida', 'Kilogramo (kg, masa). **No se cambia después.**', 'Kilogramo', 'Sí'],
        ['Nombre científico / Variedad', 'Opcionales.', 'Theobroma cacao · Nacional fino de aroma', 'No'],
    ])
    nota('info', 'Por qué no se edita', 'El código, la presentación y la unidad definen el significado de todas las operaciones que usan el producto. '
         'Cambiar la mercancía física (de baba a seco) es un **proceso** con sus cantidades (capítulo 15). No se convierten quintales ni libras mientras no haya factores adoptados.')

    sec('8.5', 'Lista de verificación legal (perfil jurídico)')
    img('admin.cooperativa-04-perfil-juridico.png', 'Perfil jurídico: la lista legal propia de la organización, con plantillas orientativas para Ecuador.', 0.6)
    p('La organización define y publica **qué aspectos legales revisa en cada parcela** y qué evidencia pide. Es la base de la revisión legal que hace la responsable EUDR (capítulo 12.6).')
    pasos(['Elija una plantilla: **Cacao en Ecuador: parcela y productor (orientativa)**, con 7 puntos (tenencia, uso del suelo, ambiente, trabajo, trabajo infantil, derechos de terceros y tributación); **Lista mínima de partida**, con 3 puntos (tenencia, uso del suelo y trabajo); o **Empezar con una lista vacía**.',
           'Escriba el **Título de la lista** y pulse **Crear borrador**.',
           'Revise cada punto: a quién se dirige, cuándo aplica y qué evidencia se pide. Adáptelo a su realidad.',
           'Publíquela. Publicar es la revisión de su organización.'])
    nota('limite', 'Orientativa', 'Las plantillas se basan en las familias documentales de las guías EUDR del cacao en Ecuador. No son una lista obligatoria ni verifican la vigencia o aplicabilidad de cada documento. '
         'Ni la lista ni su revisión acreditan cumplimiento legal. Mientras no haya lista propia adoptada, la legalidad usa el perfil de plataforma.')

    sec('8.6', 'Concesiones: compartir con un comprador u otra cuenta externa')
    img('admin.cooperativa-08-concesiones.png', 'Concesiones: asistente de cuatro pasos para compartir un recurso concreto, con vencimiento y revocable.', 0.62)
    p('Una concesión permite **leer** (y opcionalmente descargar) una vista autorizada de **un** recurso, durante un tiempo limitado. No crea membresía, no da capacidad de modificar y no muestra identidad de productores, geometrías, documentos personales ni datos económicos.')
    campos([
        ['1. Tipo de recurso', 'Lote, Embarque o Instantánea de diligencia.', 'Instantánea de diligencia', 'Sí'],
        ['Recurso a compartir', 'El recurso concreto de la lista.', 'DD-2026-00003 · instantánea 4', 'Sí'],
        ['2. Correo exacto de la cuenta destinataria', 'Correo de una cuenta activa que ya existe (por ejemplo, el comprador). No hay buscador ni lista: si no se identifica, el mensaje es el mismo y los intentos fallidos se limitan y auditan.', 'comprador.importador@demo.terralink.local', 'Sí'],
        ['3. Alcance', 'Lectura (siempre) y, si se marca, **descargar** esa misma vista (archivo interno, no es un paquete de diligencia).', 'Lectura + descarga', 'Sí'],
        ['Vence el', 'Fin de ese día: 1, 7, 30 o 90 días, o una fecha.', '90 días', 'Sí'],
        ['Motivo', 'Para qué se comparte (queda en la auditoría).', 'Contrato 2027-01 con Chocolates Europa', 'Sí'],
        ['4. Revisar antes de otorgar', 'Resumen final; confirme para otorgar.', '—', '—'],
    ])
    p('La lista **Concesiones de tu organización** filtra por Activa, Vencida y Revocada. **Revocar** corta el acceso al instante.')

    sec('8.7', 'Documentos de la organización y lista de verificación para exportar')
    img('admin.cooperativa-07-documentos.png', 'Documentos: lista de verificación para exportar (de la organización, de origen, de las entregas y de los embarques) y todos los documentos con su versión vigente.', 0.62)
    p('La pantalla **Documentos** reúne todos los archivos de la organización, privados y con versiones. Arriba muestra una **lista de verificación orientativa** para preparar el paquete del comprador: qué hay, quién aporta, quién verifica y quién lo ve.')
    docs([
        ['RUC de la organización', 'SRI: certificado del Registro Único de Contribuyentes, descargable en su portal en línea', 'Administrador', 'Responsable EUDR (otra persona)', 'Se actualiza si cambian datos'],
        ['Registro SURO (MAG)', 'Ministerio de Agricultura y Ganadería', 'Administrador', 'Responsable EUDR', 'Según el registro'],
        ['Registro de operador en Agrocalidad', 'Agrocalidad (registro de operadores)', 'Administrador', 'Responsable EUDR', 'Según el registro'],
        ['Cumplimiento de obligaciones patronales (IESS)', 'IESS: certificado de cumplimiento en línea', 'Administrador', 'Responsable EUDR', 'Corta: renovar con frecuencia'],
        ['Cumplimiento tributario', 'SRI: certificado de cumplimiento tributario', 'Administrador', 'Responsable EUDR', 'Corta: renovar con frecuencia'],
    ], 'Documentos de la organización (orientativos)')
    p('Se suben con el mismo formulario que cualquier documento: tipo, título, emisor, fechas de emisión y vencimiento, y archivo (capítulo 9.2). '
      'Subir un documento no lo convierte en evidencia aprobada: queda pendiente hasta que otra persona lo revise. Límite: 10 MB por archivo.')

    sec('8.8', 'Intercambio con GUIA / Agrocalidad')
    img('admin.cooperativa-09-intercambio.png', 'Intercambio por archivo con GUIA/Agrocalidad: requiere un acuerdo verificado por la plataforma.', 0.5)
    p('Terra Link **no se conecta** con GUIA: se intercambian archivos. El intercambio solo se abre con un **acuerdo verificado y vigente**, y lo verifica la administración de plataforma (nunca la propia organización).')
    campos([
        ['Referencia del acuerdo', 'Número u oficio del acuerdo con la autoridad.', 'Oficio AGR-2027-001', 'Sí'],
        ['Alcance', 'Qué se intercambia.', 'Registro de predios y productores', 'Sí'],
        ['Vigente desde / hasta', 'Vigencia del acuerdo (la fecha final es opcional).', '2027-01-01', 'Sí / No'],
    ])
    sec('8.9', 'Importar parcelas por archivo')
    img('admin.cooperativa-11-importar-parcelas.png', 'Importar parcelas: cargar, identificar y revisar antes de confirmar.', 0.3)
    p('Para cooperativas que ya tienen sus parcelas medidas. Formatos: **GeoJSON, GeoPackage, Shapefile ZIP, KML/KMZ, CSV o Excel (.xlsx)**, hasta 20 MB y 5.000 filas por capa. Para QGIS se recomienda GeoPackage (exportar la capa, no el proyecto).')
    pasos(['**Seleccionar archivo** y pulsar **Identificar archivo**.', 'Revise la correspondencia de columnas (código de productor, código de parcela, etc.) y los errores por fila.',
           'Confirme. Las parcelas se guardan **únicamente al confirmar**; las que tienen errores se informan y no se inventan datos.'])
    sec('8.10', 'Integración por webhooks (ERP)')
    img('admin.cooperativa-10-integracion.png', 'Integración: enviar eventos de Terra Link al sistema propio del cliente.', 0.5)
    p('Terra Link envía al sistema del cliente lo que ocurre (productor registrado, parcela evaluada, expediente preparado, paquete exportado…). Es información interna: un evento no acredita conformidad.')
    campos([
        ['Nombre del destino', 'Nombre estable, por ejemplo «erp». Cambiarlo crea otra versión.', 'erp', 'Sí'],
        ['Dirección del receptor', 'URL **https** pública del sistema del cliente; no puede resolver a direcciones internas.', 'https://erp.cliente.com/terralink', 'Sí'],
        ['Eventos a los que se suscribe', 'Marque los tipos (DdCaseCreated, DdPackageExported, PlotRegistered, ProducerRegistered, RiskEvaluationRecorded, StockMovementRecorded…). Lo que no se marca no se envía.', 'PlotRegistered, DdPackageExported', 'Sí'],
    ])
    sec('8.11', 'Límites y consumo, presupuesto y coste')
    img('admin.cooperativa-12-limites.png', 'Límites y consumo: almacenamiento, documentos, parcelas, entregas y eventos; límites vigentes y qué pasa al superarlos.', 0.5)
    lista(['**Límites y consumo** (solo lectura): almacenamiento usado frente a la cuota (1 GB en la demo), documentos, parcelas, entregas y eventos. Superar un límite se rechaza con explicación; nunca genera un cobro automático.',
           '**Presupuesto de preparación:** importes en USD que **declara** la organización para georreferenciación, validación, documentación, análisis satelital y administración. Corregir un importe registra una versión nueva. No son precios oficiales.',
           '**Coste de la plataforma:** estimación por organización y mes con una tarifa declarada (sintética o acordada). Es una estimación, no una factura; un mes sin tarifa queda «sin precio».'])
    nota('limite', 'Precios', 'Este manual no contiene precios comerciales de Terra Link. Las cifras de estas pantallas son declaradas por cada organización. Consulte la lista de precios vigente con la dirección comercial.')
    sec('8.12', 'Puesta en marcha y madurez')
    img('admin.cooperativa-03-onboarding.png', 'Puesta en marcha: nivel de madurez operativa con sus señales y evidencia.', 0.55)
    p('Diagnóstico de **siete niveles** calculado sobre el dato vigente (la demo está en «Nivel 4 — Trazabilidad + riesgo»). Cada nivel dice qué señales se observan y cuáles faltan. '
      'Es una excelente herramienta comercial para mostrar al cliente dónde está y qué le falta.')
    nota('limite', 'Mide operación, no cumplimiento', 'La madurez no acredita conformidad jurídica ni EUDR, no sustituye la revisión del perfil jurídico y no levanta ninguna compuerta.')
    sec('8.13', 'Reportes, indicadores, análisis autorizados y pasaportes')
    img2('admin.cooperativa-15-reportes.png', 'admin.cooperativa-18-pasaportes.png', 'Izquierda: reportes e indicadores por período. Derecha: pasaportes de origen (propuesta al comprador).', 0.9)
    lista(['**Reportes:** indicadores (§60), productores, parcelas, lotes, riesgo, trazabilidad y debida diligencia, con período y comparación. Cada reporte exige el permiso de cada dominio que muestra; no contienen datos personales ni coordenadas en los indicadores.',
           '**Indicadores comerciales:** precio medio ponderado, primas, etc., cuando la organización registra economía de las entregas.',
           '**Análisis autorizados:** parcelas de otras organizaciones que autorizaron análisis satelital a esta.',
           '**Pasaportes de origen:** la exportadora propone al comprador una página pública para el consumidor (capítulo 17.3).'])
