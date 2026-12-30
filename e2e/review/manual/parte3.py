from motor import *

FORM_DOC = [
    ['Tipo de documento', 'Elija de la lista. Solo aparecen los tipos que corresponden al titular (productor, parcela, entrega, embarque u organización). Elegir bien el tipo es lo que permite que la evidencia cuente en la revisión legal y en el expediente.', 'Documento de identidad del productor (cédula o pasaporte)', 'Sí'],
    ['Título', 'Nombre que cualquiera entienda sin abrir el archivo: **qué es y de quién**.', 'Cédula de Gloria Bailón (ejemplo)', 'Sí'],
    ['Emisor', 'Institución que emitió el documento.', 'Registro Civil', 'No'],
    ['Fecha de emisión', 'La impresa en el documento.', '2022-03-15', 'No'],
    ['Fecha de vencimiento', 'Solo si el documento vence. La plataforma avisa antes de que caduque. **Déjela vacía** para títulos de propiedad, certificados de RUC u otros que no vencen.', '2032-03-15 (cédula)', 'No'],
    ['Archivo', 'PDF, JPEG o PNG, hasta 10 MB. Legible, completo, sin cortes; cédula por ambos lados. El tipo real del archivo se verifica y se analiza con antivirus.', 'cedula-gloria.pdf', 'Sí'],
]


def generar():
    parte('IV', 'Rol por rol en la cadena',
          'El recorrido completo de un lote de cacao, desde el registro de la productora hasta el consumidor que escanea el QR. '
          'Cada capítulo es un rol: qué ve, qué hace, qué llena, qué sube y qué errores evitar. Sigue el ejemplo real de la demo: la productora Gloria Bailón y su finca Los Almendros.')

    # 9 SUPERVISOR
    cap('9', 'Supervisor: registrar productores y sus documentos', 'Cuenta de la demo: Luis Mera · supervisor.cooperativa@demo.terralink.local', rol='Supervisor')
    sec('9.1', 'Registrar a una productora')
    img('supervisor.cooperativa-02-productores.png', 'Productores: lista con código, comunidad y estado, buscador y botón «Revisar posibles duplicados».', 0.5)
    pasos(['Menú **Productores**. Antes de registrar, **busque** por código, nombre o comunidad para no duplicar a la persona.',
           'Baje a **Registrar productor**. Tenga a mano la cédula: casi todos los datos salen de ahí.',
           'Llene los campos (tabla) y pulse **Registrar productor**. Se abre la ficha de la productora.'])
    img('c2-codigo.jpg', 'El código de productor es el único campo obligatorio. La tarjeta verde del video explica qué va, de dónde sale y quién lo llena.', 0.5625)
    campos([
        ['Código de productor', 'Código interno con que la organización identifica al socio (por ejemplo su número en el libro o padrón de socios). Único; no se repite.', 'DEMO-RV-012', 'Sí'],
        ['Nombre / Apellido', 'Tal como aparecen en la cédula, sin abreviaturas.', 'Gloria / Bailón', 'Recomendado'],
        ['Razón social', 'Solo si el productor es una empresa o asociación, con el nombre de su registro. Para una persona natural, vacío.', '—', 'No'],
        ['Tipo de documento', 'Cédula; Pasaporte si es extranjero.', 'Cédula', 'Recomendado'],
        ['Número de documento', 'Número de la cédula (10 dígitos), emitida por el Registro Civil.', 'EJ-1010000012 (ficticio)', 'Recomendado'],
        ['Teléfono', 'Número donde localizarla, con código de país.', '+593 99 000 1012', 'No'],
        ['Dirección', 'Cómo llegar a la casa o finca (recinto, vía). No hace falta exactitud: la ubicación precisa va en la parcela.', 'Recinto Severino, vía a Quiroga', 'No'],
        ['Comunidad, provincia, cantón, parroquia', 'Dónde vive. Ayudan a buscar y a organizar visitas.', 'Severino · Manabí · Bolívar · Calceta', 'No'],
        ['Guardar como borrador', 'Márquela si faltan datos y los completará luego. **Un borrador no puede recibir entregas.**', 'Sin marcar', '—'],
    ])
    sec('9.2', 'Asignar técnico y registrar parcelas')
    img('c2-responsable.jpg', 'Sección «Responsable»: qué técnico de campo atiende a la productora.', 0.5625)
    lista(['**Responsable:** elija el técnico (por ejemplo Rosa Cedeño) y pulse **Guardar responsable**. Desde ese momento el técnico la ve en su lista de trabajo. Queda en la auditoría.',
           '**Parcelas:** en la misma ficha, registre cada terreno donde cultiva cacao (una persona puede tener varias). La ubicación la dibuja después la técnica o la propia productora.'])
    campos([
        ['Código de parcela', 'Código único de la parcela.', 'DEMO-PAR-012', 'Sí'],
        ['Cultivo', 'Cacao.', 'Cacao', 'Sí'],
        ['Nombre', 'Como la familia llama al terreno.', 'Los Almendros', 'No'],
        ['Variedad', 'Variedad de cacao.', 'Nacional fino de aroma (o CCN-51)', 'No'],
    ], 'Campos de «Registrar parcela»')
    nota('alerta', 'No confundir', 'El campo **Motivo** que aparece más abajo en la ficha pertenece a **Dar de baja** (retirar al productor), no a la asignación del técnico. La etiqueta dice «Motivo de la baja (queda en el historial)».')
    sec('9.3', 'Subir los documentos de identidad de la productora')
    img('c3-tipo.jpg', 'Formulario «Subir documento» en la ficha del productor: formatos PDF, JPEG o PNG, hasta 10 MB.', 0.5625)
    docs([
        ['Cédula de ciudadanía o pasaporte', 'Registro Civil (agencias o servicios en línea). Escanear o fotografiar la original por ambos lados al registrar.', 'Supervisor o técnico, con la original a la vista', 'Responsable EUDR', 'Vence (fecha impresa)'],
        ['RUC en régimen RIMPE (si lo tiene)', 'SRI: certificado que se descarga en su portal en línea. El antiguo RISE ya no existe desde 2022: los pequeños productores están en RIMPE.', 'Supervisor', 'Responsable EUDR', 'No vence (vacío)'],
        ['Declaración juramentada del productor', 'Se firma ante notario (sobre su finca, su tenencia o su forma de trabajo).', 'Supervisor', 'Responsable EUDR', 'No vence (vacío)'],
    ], 'Documentos de la persona productora (orientativos)')
    campos(FORM_DOC, 'Campos de «Subir documento» (iguales en todas las fichas)')
    p('La sección **Documentos y soportes** de la ficha trae una **guía por temas** (identificación, tierra, ambiente, trabajo…) que explica qué conviene documentar y por qué. '
      'La pregunta «¿Cómo se trabaja la finca?» (trabajo familiar / con trabajadores contratados) cambia la orientación mostrada; no se guarda. Los documentos de identidad son datos personales: solo los ven los roles con permiso de identidad.')
    nota('ok', 'Después de subir', ['La plataforma analiza el archivo con antivirus y lo guarda con una huella digital (si alguien lo cambiara, se notaría). Las fotos pierden sus metadatos (ubicación, modelo del teléfono).',
         '**Subir no aprueba.** El documento queda **pendiente de revisión** hasta que la Responsable EUDR lo acepte (capítulo 12.2). El formulario se limpia después de cada subida.'])
    sec('9.4', 'Corregir un documento: versión nueva, nada se borra')
    img('c3-version-resultado.jpg', 'Ficha del documento con dos versiones: la v2 vigente (corregida) y la v1 conservada.', 0.5625)
    pasos(['Abra el documento desde la ficha o desde **Documentos**.', 'En **Subir nueva versión** elija el archivo correcto, complete emisor y fechas (deje vacío el vencimiento si no vence).',
           'Pulse **Subir versión**. La nueva versión queda vigente y pendiente de revisión; la anterior se conserva con su archivo y sus datos.'])
    nota('alerta', 'Error frecuente', 'Arrastrar la fecha de vencimiento de un documento al siguiente al subir varios seguidos. Revise siempre las fechas antes de pulsar «Subir documento».')
    sec('9.5', 'Posibles duplicados y otras pantallas del supervisor')
    lista(['**Posibles duplicados:** casos que la plataforma detecta (mismo documento, nombre parecido). La decisión es humana; los productores no se fusionan solos.',
           '**Lotes, procesos e inventario:** el supervisor puede formar lotes y consultarlos (capítulo 15).',
           '**Histórico y alertas:** cambios relevantes por parcela. **Simulación de preparación:** «qué le falta a este lote» sin cambiar nada. **Hitos (CTE):** catálogo de eventos de trazabilidad.'])
    img2('supervisor.cooperativa-05-lote.png', 'supervisor.cooperativa-08-inventario.png', 'Ficha de un lote con su origen hacia atrás, e inventario por lote y centro.', 0.75)

    # 10 TECNICA
    cap('10', 'Técnica de campo: la parcela, su ubicación y sus soportes', 'Cuenta de la demo: Rosa Cedeño · tecnico1.cooperativa@demo.terralink.local', rol='Técnico de campo')
    sec('10.1', 'Qué ve la técnica')
    p('Solo los productores y parcelas **asignados a ella** (9.2). En **Parcelas** busca la parcela; la etiqueta amarilla «geometría pendiente» indica que aún no se sabe dónde está: es lo primero que resuelve.')
    img('tecnico1.cooperativa-04-parcela.png', 'Ficha de la parcela DEMO-PAR-012: datos, ubicación y superficie, país de producción, documentos y análisis satelital.', 0.6)
    sec('10.2', 'Datos y superficie de la parcela')
    campos([
        ['Uso del suelo', 'Para qué se usa la tierra.', 'Cultivo de cacao', 'No'],
        ['Provincia, cantón, parroquia', 'Ubicación administrativa de la parcela (puede diferir de la casa de la productora).', 'Manabí · Bolívar · Calceta', 'No'],
        ['Superficie declarada (ha)', 'Hectáreas que declara la productora, normalmente las de su título o escritura. Se compara con el área calculada del contorno; si difieren mucho, se señala.', '1,4', 'No'],
    ], 'Campos de «Datos de la parcela» (botón «Guardar cambios»)')
    sec('10.3', 'Registrar la ubicación: cuatro formas')
    tabla(['Método', 'Cuándo usarlo', 'Procedencia que queda registrada'], [
        ['Ubicación del navegador (GPS del teléfono)', 'De pie en la finca. Muestra la precisión en metros: mientras menor, mejor. Espere al aire libre si es mala.', 'GPS del dispositivo, con precisión'],
        ['Polígono por vértices', 'Caminando cada esquina de la parcela y tocando «Añadir vértice» en cada una. Recomendado para parcelas de más de 4 ha, donde el EUDR exige el contorno.', 'Vértices capturados en campo'],
        ['Escribir o dibujar', 'Si ya hay coordenadas medidas con un equipo, o para dibujar sobre el mapa o el croquis.', 'Escrito o dibujado'],
        ['Importar GeoJSON', 'Si un equipo de medición entrega un archivo.', 'Archivo importado'],
    ], ['24%', '50%', '26%'])
    img('c6-coordenadas.jpg', 'Escribir coordenadas de un polígono: longitud y latitud en grados decimales, ambas negativas en esta zona del Ecuador.', 0.5625)
    campos([
        ['Qué vas a registrar', 'Un punto, o un polígono (al menos 3 vértices).', 'Un polígono', 'Sí'],
        ['Longitud (este-oeste)', 'Grados decimales WGS84. En el Ecuador continental, cerca de -75 a -81.', '-80.185', 'Sí'],
        ['Latitud (norte-sur)', 'Grados decimales. Negativa al sur de la línea equinoccial.', '-0.87', 'Sí'],
    ], 'Campos de «Escribir coordenadas»')
    pasos(['Escriba cada esquina: **primero longitud y después latitud**.', 'Pulse **Revisar antes de guardar**: verá el contorno y el área calculada. Todavía no se guardó nada.',
           'Si la forma tiene sentido, pulse **Guardar como nueva versión**. Queda como versión 1 con su procedencia; una corrección será la versión 2 y la 1 se conserva.'])
    nota('alerta', 'Error frecuente', 'Invertir longitud y latitud: la parcela aparece en otro lugar del mundo. La revisión lo detecta, pero conviene verificar antes de guardar.')
    sec('10.4', 'País de producción')
    p('Es una **declaración**: la plataforma no lo deduce del país de la cooperativa ni del comprador. Elija **Ecuador** y en **Aclaración** escriba cómo lo verificó (por ejemplo «verificado en la visita de campo»). Pulse **Guardar la declaración**.')
    sec('10.5', 'Documentos y evidencias de la parcela')
    docs([
        ['Tenencia de la tierra: título, escritura o certificado de posesión', 'Registro de la Propiedad del cantón; si solo hay posesión, certificado de la autoridad agraria', 'Técnica de campo', 'Responsable EUDR', 'No vence (vacío)'],
        ['Registro o permiso ambiental', 'Sistema SUIA del Ministerio del Ambiente (MAATE)', 'Técnica de campo', 'Responsable EUDR', 'Según el registro'],
        ['Uso del suelo / intersección (soporte ambiental)', 'Uso del suelo: GAD municipal. Intersección con áreas protegidas: MAATE', 'Técnica de campo', 'Responsable EUDR', 'Según el certificado'],
        ['Soporte laboral', 'Declaración de trabajo familiar; con trabajadores: contratos y afiliación al IESS', 'Técnica de campo', 'Responsable EUDR', 'Según el caso'],
        ['Derechos de terceros o comunidades', 'Certificado de no afectación a territorios de pueblos y nacionalidades, actas comunitarias', 'Técnica de campo', 'Responsable EUDR', 'Según el certificado'],
        ['Acta de visita y fotografías de campo', 'Las hace la técnica durante la visita (PDF del acta; fotos de la parcela)', 'Técnica de campo', 'Responsable EUDR', 'No vence'],
        ['Certificados BPA u orgánico (voluntarios)', 'Agrocalidad o certificadora', 'Técnica / supervisor', 'Responsable EUDR', 'Vence'],
    ], 'Documentos de la parcela (orientativos)')
    img('c6-tenencia.jpg', 'Subida del título de propiedad en la ficha de la parcela: tipo «Documento de tenencia de la tierra».', 0.5625)
    p('Se suben con el mismo formulario del capítulo 9.3. Ejemplo del título: tipo **Documento de tenencia de la tierra**, título «Título de propiedad de Los Almendros», emisor «Registro de la Propiedad del cantón Bolívar», '
      'fecha de emisión = fecha de inscripción, vencimiento vacío.')
    nota('ok', 'Fin del trabajo de la técnica', 'La parcela queda con ubicación, país, documentos y evidencias, todo pendiente de revisión. Empieza el trabajo de la Responsable EUDR.')

    # 11 PRODUCTORA
    cap('11', 'Productora: «Mi finca» en el teléfono', 'Cuenta de la demo: Ana Vélez · productor.cooperativa@demo.terralink.local', rol='Productor')
    img('productor.cooperativa-01-mi-finca.png', '«Mi finca» en el teléfono de Ana: su productor, sus parcelas, lo que falta por aportar y sus documentos.', movil=True)
    sec('11.1', 'Entrar y ver lo suyo')
    lista(['Entra desde el navegador del teléfono con su correo y contraseña. Desde el menú del navegador puede **añadir a la pantalla de inicio**: Terra Link queda como un ícono (aplicación web).',
           '**Mi productor:** su registro, vinculado por la administración (8.2).',
           '**Mis parcelas:** cada parcela con su estado de ubicación y el botón «Ver o corregir la ubicación».',
           '**Lo que falta por aportar:** ayuda, no calificación. Que no aparezca nada no significa que todo esté completo.',
           '**Todos mis documentos** y **Mis entregas** (fecha, producto, estado). El detalle de recepción y calidad lo maneja la organización.',
           'Solo ve lo suyo: nunca datos de otros socios ni decisiones internas.'])
    sec('11.2', 'Registrar la ubicación sin señal')
    img('c5-gps.jpg', 'Captura de campo en el teléfono: ubicación del navegador con precisión en metros.', 0.5625)
    pasos(['Abra **Captura de campo** y elija la parcela. Lo ideal es estar dentro de la finca.',
           'Sin señal no importa: la plataforma lo avisa y todo se guarda **cifrado en el teléfono** hasta que vuelva la conexión.',
           'Toque **Ubicación del navegador** → **Capturar ubicación**; revise la precisión y toque **Guardar como nueva versión**.',
           'Para el contorno: **Polígono por vértices**; en cada esquina toque **Añadir vértice** y **Guardar vértice en este teléfono**.',
           'Al volver la señal, se envía solo. El servidor lo valida; si alguien cambió la parcela mientras tanto, se muestra el **conflicto** para resolverlo: nunca se pisa sin avisar.'])
    venta('«Su productor registra su finca caminando, aunque no haya señal. Es la ventaja que más valoran las cooperativas de la Costa y la Amazonía.»')

    # 12 RESPONSABLE EUDR
    cap('12', 'Responsable EUDR: revisión, satélite, legalidad, riesgo y expediente', 'Cuenta de la demo: Diana Ponce · eudr.cooperativa@demo.terralink.local', rol='Responsable EUDR')
    sec('12.1', 'La bandeja de documentos')
    img('eudr.cooperativa-02-documentos.png', 'Documentos: lista de verificación para exportar y todos los documentos con titular, versión vigente, revisión y vigencia.', 0.55)
    p('Desde **Documentos** (o desde la ficha de cada productor o parcela) abre cada documento para revisarlo. El filtro **Tipo** acota la lista. Nunca revisa algo que subió ella misma: la plataforma no lo permite.')
    sec('12.2', 'Aceptar o rechazar un documento')
    img('c7-aceptar.jpg', 'Revisión de la cédula: motivo obligatorio y «Aceptar versión».', 0.5625)
    pasos(['Abra el documento: tipo, titular, quién lo subió y cuándo. Descargue el archivo para verlo completo.',
           'Compruebe: legible, completo, nombres y número coinciden con el registro, no vencido; en un título: titular, finca e inscripción.',
           'En **Motivo de la revisión** escriba por qué (obligatorio para aceptar y para rechazar).',
           'Pulse **Aceptar versión** o **Rechazar versión**. La decisión recae sobre esa versión exacta: una versión nueva empieza sin revisar.'])
    campos([['Motivo de la revisión', 'Aceptar: qué comprobó. Rechazar: qué falta o qué está mal, para que quien lo subió aporte una versión nueva.', 'Legible, completa y coincide con el registro de la productora', 'Sí']])
    sec('12.3', 'Análisis satelital (Whisp)')
    p('Un servicio externo compara el contorno de la parcela con mapas de cobertura forestal hechos con imágenes de satélite: ¿había bosque en 2020? ¿hubo pérdida después del 31/12/2020? '
      'Terra Link usa **Whisp** (iniciativa Open Foris, FAO) y guarda su respuesta original.')
    pasos(['Abra la parcela (necesita contorno dibujado). En **Análisis satelital** pulse **Analizar**.', 'El estado dice «en curso»; la respuesta tarda de segundos a minutos.',
           'Al terminar, cada fila es una fuente: cobertura en 2020 y pérdidas posteriores. Si una fuente no cubre la zona, dice **sin dato**, no «sin bosque».'])
    img('c7-resultado.jpg', 'Resultado del análisis por fuente satelital: información del proveedor, no veredicto de la plataforma.', 0.5625)
    sec('12.4', 'Suficiencia de la evidencia satelital (cuatro ojos)')
    img('c7-suficiencia.jpg', 'Evaluación de suficiencia registrada por Carmen, porque quien pidió el análisis (Diana) no puede evaluarlo.', 0.5625)
    p('**Quien encargó el análisis no puede evaluar su propia evidencia** (error «separación de funciones»). Lo evalúa otra persona con permiso: Administrador o Responsable EUDR distinto.')
    campos([
        ['¿La evidencia basta para el criterio?', 'Suficiente o Insuficiente.', 'Suficiente', 'Sí'],
        ['Motivo de la decisión', 'Explicación con sus palabras.', 'Las fuentes no muestran pérdida de bosque después de 2020; visita de campo con acta y fotos lo respalda', 'Sí'],
        ['Casilla de señal leída', 'Aparece si el proveedor dio señal desfavorable o cobertura parcial/desconocida: para marcar Suficiente hay que tener otra evidencia, explicarla (mínimo 30 caracteres) y marcar que leyó la señal.', 'Marcada', 'Condicional'],
    ])
    sec('12.5', 'Evidencias')
    img('eudr.cooperativa-03-evidencias.png', 'Evidencias: afirmaciones con sus soportes vinculados y su verificación.', 0.4)
    p('Una **evidencia** es una afirmación (por ejemplo «la parcela no se deforestó después de 2020») con sus documentos de soporte. La responsable las registra, vincula soportes y las verifica; verificar una afirmación no prueba conformidad legal.')
    sec('12.6', 'Revisión legal de la parcela')
    img('c7-legal-tenencia.jpg', 'Perfil jurídico: tabla «Requisitos de la parcela» por código de regla, con «Revisar» e historial.', 0.5625)
    pasos(['En **Perfil jurídico** (revisión por parcela) busque la parcela y pulse **Preparar la revisión**: aparece la tabla «Requisitos de la parcela» con la lista legal de la organización (8.5). **Legalidad y soportes** sirve para aportar y consultar soportes.',
           'En cada requisito pulse **Revisar** y llene los campos.', 'Pulse **Guardar la revisión**. Los pendientes se ven luego en el expediente y lo bloquean.'])
    campos([
        ['Aplica a esta parcela', 'Sí aplica / No aplica (con razón).', 'Sí aplica', 'Sí'],
        ['Documento que lo acredita', 'Elija un documento **ya aceptado**.', 'Título de propiedad de Los Almendros', 'Si aplica'],
        ['Procedencia', 'Documento oficial o Declaración del productor.', 'Documento oficial', 'Sí'],
        ['Por qué ese documento es admisible', 'Fundamento breve.', 'Título inscrito en el Registro de la Propiedad a nombre de la productora', 'Sí'],
        ['Resultado', 'Satisfecho, No satisfecho, Pendiente (falta evidencia) o No evaluable.', 'Satisfecho (tenencia) · Pendiente (uso del suelo)', 'Sí'],
        ['Motivo', 'Resumen de la decisión. Si falta algo, dígalo: no se inventa.', 'Falta el certificado de uso del suelo del GAD municipal', 'Sí'],
    ])
    sec('12.7', 'Riesgo del lote y mitigaciones')
    img('eudr.cooperativa-06-riesgo-lote.png', 'Riesgo del lote LOT-2026-00015: evaluación con su resultado técnico, factores y conclusión humana separada.', 0.55)
    p('En **Riesgo** elija el lote y pulse **Evaluar** (o **Reevaluar**). La plataforma reúne parcelas, geolocalización, satélite y su suficiencia, documentos y legalidad. Cada evaluación se guarda con versión; lo desconocido aparece como desconocido. '
      'La **conclusión humana** del riesgo es un acto aparte, de la Responsable EUDR.')
    img('c10-mitigacion.jpg', 'Crear mitigación: causa, responsable, acción, plazo y criterio de aceptación.', 0.5625)
    campos([
        ['Causa', 'El factor o hallazgo que la origina.', 'GEOLOCATION_PROFILE / requisito legal de uso del suelo', 'Sí'],
        ['Responsable', 'Quién la resuelve (recibe la tarea en «Mi trabajo»). Debe tener un rol con permiso de mitigación (Administrador, Responsable EUDR o de trazabilidad): el técnico de campo no lo tiene, así que si él consigue el documento, lo sube a la parcela y el responsable aporta el soporte.', 'Carmen Zambrano', 'Sí'],
        ['Acción', 'Qué hará, concreto.', 'Conseguir el certificado de uso del suelo del GAD de Bolívar para DEMO-PAR-012', 'Sí'],
        ['Plazo', 'Fecha límite.', '2027-01-31', 'Sí'],
        ['Criterio de aceptación', 'Cómo se sabrá que quedó resuelta.', 'Certificado vigente subido y aceptado por la Responsable EUDR', 'Sí'],
    ], 'Campos de «Crear mitigación»')
    p('El responsable aporta soportes y la envía a verificación; la verificación la hace otra persona. Mientras no se verifique, el factor sigue sin mitigar.')
    sec('12.8', 'Expediente de debida diligencia, instantánea y compuertas')
    img('eudr.cooperativa-08-expediente.png', 'Expediente DD-2026-00006: alcance, cantidad, evaluación geográfica actual y estado «Bloqueada».', 0.55)
    pasos(['En **Debida diligencia** elija el **Lote** y escriba el **Alcance** (qué cacao cubre y de qué parcelas). Pulse **Crear expediente**.',
           'Pulse **Capturar nueva instantánea**: congela todo lo que se sabe y lo revisa por compuertas.',
           'Cada requisito dice **cumplido, pendiente, inválido o no evaluable**, con detalle y «cómo se resuelve».',
           'Con todo cumplido la preparación queda **READY (lista)**; se aprueba el paquete (cuatro ojos) y se **exporta**.'])
    tabla(['Compuerta', 'Qué revisa'], [
        ['Origen', 'Que cada kilo del lote tenga entregas y parcelas de origen identificadas.'],
        ['Geolocalización', 'Que cada parcela tenga geometría vigente evaluada con el perfil técnico adoptado (punto o polígono según superficie).'],
        ['Satélite', 'Análisis completado y suficiencia evaluada por persona autorizada.'],
        ['Legalidad', 'Requisitos de la lista legal satisfechos con evidencia aceptada.'],
        ['Documentos', 'Documentos requeridos aceptados y vigentes.'],
        ['Riesgo', 'Evaluación vigente, mitigaciones verificadas y conclusión humana.'],
    ], ['22%', '78%'])
    img('c10-instantanea.jpg', 'Preparación (instantánea 1): 7 de 16 requisitos cumplidos, 6 pendientes; el paquete no avanza.', 0.5625)
    nota('limite', 'READY no es la DDS', ['**READY** = preparación interna completa. **EXPORTED** = paquete descargado. La DDS la presenta el operador europeo en **TRACES** con ese paquete y el GeoJSON.',
         'Si después cambian reglas o datos, el expediente aparece como **Desactualizado** (ejemplo: DD-2026-00003). No se borra lo que pasó: para un despacho nuevo se captura y aprueba otra instantánea.'])
    sec('12.9', 'El paquete de diligencia')
    p('Incluye las parcelas con su geolocalización en **GeoJSON**, el índice de evidencias y la huella de la instantánea. Se entrega al importador (por concesión, 8.6) para que presente su DDS. El expediente muestra en qué embarque se despachó ese cacao.')

    # 13 RECEPCIÓN
    cap('13', 'Entrega y recepción en el acopio', 'Cuentas: Carmen Zambrano (registra la entrega) · Kevin Macías, operador de recepción · recepcion.acopio@demo.terralink.local', rol='Recepción')
    sec('13.1', 'Registrar la entrega')
    img('c8-nueva.jpg', 'Nueva entrega: productor, producto, cantidad, fecha, centro y periodo de cosecha.', 0.5625)
    campos([
        ['Productor', 'Quién entrega (debe estar activo, no en borrador).', 'DEMO-RV-012 · Gloria Bailón', 'Sí'],
        ['Producto', 'Cacao en baba (fresco), seco, etc.', 'Cacao en baba (CACAO_BABA)', 'Sí'],
        ['Cantidad declarada / Unidad', 'Lo que el productor dice que trae. El peso real lo pone la báscula.', '300 kg', 'Sí'],
        ['Fecha de entrega', 'Día de la entrega.', '2026-12-30', 'Sí'],
        ['Centro de acopio', 'A dónde llega.', 'Centro de acopio Calceta (DEMO-CA-01)', 'Recomendado'],
        ['Mes inicial / Mes final', 'Periodo de cosecha: el EUDR pide fecha o periodo de producción.', 'Diciembre 2026', 'Recomendado'],
        ['Observaciones', 'Notas útiles.', 'Cosecha de diciembre de Los Almendros', 'No'],
        ['Parcelas de origen', 'En la ficha de la entrega: marque de qué parcela(s) salió. Si no se sabe cuál, marque todas las posibles; nunca adivine.', 'DEMO-PAR-012', 'Para registrar'],
    ])
    pasos(['Llene los campos y pulse **Guardar borrador**.', 'En la ficha, marque las **Parcelas de origen**.',
           'Revise **Pendientes y comprobaciones** y pulse **Registrar entrega**.'])
    sec('13.2', 'Soportes de la entrega')
    docs([
        ['Guía de remisión', 'Comprobante electrónico autorizado por el SRI; lo emite quien transporta', 'Productora o recepción', 'Administración la vincula; Responsable EUDR revisa', 'No vence'],
        ['Liquidación de compra', 'Comprobante electrónico del SRI que emite el comprador cuando el vendedor no puede emitir el suyo (p. ej. persona sin RUC). Confirme con su contador cuándo corresponde.', 'Administración', 'Administración vincula; Responsable EUDR revisa', 'No vence'],
        ['Nota de entrega', 'Documento interno del centro de acopio', 'Recepción', 'Administración vincula', 'No vence'],
    ], 'Documentos de una entrega (orientativos)')
    img('c8-vincular.jpg', 'Soportes documentales de la entrega: documento, tipo de soporte y «Vincular soporte».', 0.5625)
    pasos(['En **Soportes documentales** suba cada archivo (tipo **Soporte de entrega**, título que diga qué es y de qué entrega).',
           'Cuando termina el antivirus (recargue la página), el documento aparece para vincular: elija **Documento (versión)** y **Tipo de soporte** (Guía de remisión, Liquidación de compra, Nota de entrega u Otro) y pulse **Vincular soporte**.',
           'Vincular no aprueba: la revisión es aparte.'])
    sec('13.3', 'Recepción física y pesaje (operador de recepción)')
    img('c8-peso.jpg', 'Nueva recepción física: centro, momento, peso recibido y método de pesaje.', 0.5625)
    campos([
        ['Centro de recepción', 'Dónde se recibe.', 'Centro de acopio Calceta', 'Sí'],
        ['Momento de recepción', 'Se llena con la hora actual.', '30/12/2026 17:41', 'Sí'],
        ['Peso recibido (kg)', 'Lo que marca la báscula. Puede diferir de lo declarado.', '296', 'Sí'],
        ['Método de pesaje', 'Con qué se pesó. Guarde el certificado de calibración como documento de la organización.', 'Báscula calibrada del centro', 'Sí'],
        ['Fecha de pesaje', 'Día del pesaje.', '2026-12-30', 'Sí'],
        ['Observaciones', 'Novedades: sacos, humedad aparente…', 'Llegó en sacos de yute', 'No'],
    ])
    p('Pulse **Revisar recepción**, compruebe y **confirme**. Una recepción confirmada no se borra: un error se corrige con una corrección motivada. Cada recepción es la única entrada física de ese cacao al inventario.')
    nota('info', 'Cada rol ve lo suyo', 'El operador de recepción **no ve** la sección de muestras de calidad: es tarea del operador de calidad.')

    # 14 CALIDAD
    cap('14', 'Control de calidad', 'Cuenta: Diana Pinargote · calidad.acopio@demo.terralink.local', rol='Calidad')
    img('c8-decision.jpg', 'Registrar resultado de calidad: método, humedad, decisión y referencia de límites.', 0.5625)
    campos([
        ['Referencia de la muestra', 'Código de la muestra tomada después del pesaje.', 'M-GLORIA-1', 'Sí'],
        ['Método', 'Cómo se analizó.', 'Prueba de corte y humedad', 'Sí'],
        ['Humedad / Unidad de la humedad', 'Valor y unidad (%BH = base húmeda).', '52 %BH (en baba)', 'No'],
        ['Decisión', 'Liberar calidad, Rechazar calidad o Sin decisión (pendiente de evaluación).', 'Liberar calidad', 'Sí'],
        ['Referencia de límites declarada', 'Contra qué límites se comparó (no la verifica el sistema).', 'Límites internos de la cooperativa', 'Sí'],
    ])
    p('Pulse **Guardar resultado**. Solo el cacao **liberado por decisión humana** puede formar lotes y salir en traspasos o embarques.')

    # 15 LOTES
    cap('15', 'Lotes, procesos e inventario', 'Cuentas: Carmen Zambrano en la cooperativa · Gabriela Moreira (Responsable de trazabilidad) en la exportadora', rol='Trazabilidad')
    sec('15.1', 'Formar un lote')
    img('c9-lote.jpg', 'Lotes: entregas recibidas y liberadas con saldo; «Asignar» los kilos y «Formar lote».', 0.5625)
    p('En **Lotes** aparecen las entregas recibidas y liberadas con saldo. En **Asignar** escriba los kilos de cada entrega que pasan al lote y pulse **Formar lote**. '
      'El lote es el **centro de la trazabilidad**: desde él se ve de qué entregas y parcelas salió.')
    sec('15.2', 'Fermentación y secado (balance de masa)')
    img('c9-cerrar.jpg', 'Fermentación cerrada: 296 kg de entrada = 254,6 kg de salida + 41,4 kg de pérdida.', 0.5625)
    campos([
        ['Tipo de proceso', 'Fermentación, Secado… **No viene elegido**: hay que escogerlo a propósito.', 'Fermentación', 'Sí'],
        ['Producto de salida', 'Lo que produce.', 'Cacao fermentado', 'Sí'],
        ['Entrada (kg)', 'Cuánto entra del lote. Queda **reservado**: nadie lo usa dos veces.', '296', 'Sí'],
        ['Salida (kg) / Pérdida (kg)', 'Al cerrar. **Salida + pérdida = entrada**; si no cuadra, no cierra.', '254,6 / 41,4', 'Sí'],
        ['Humedad final (% en base húmeda)', 'En secado.', '7', 'Secado'],
        ['Método de medición', 'Con qué se midió la humedad. **Obligatorio en secado.**', 'Medidor de humedad calibrado', 'Secado'],
    ], 'Campos de «Procesos» (preparar, iniciar y cerrar)')
    p('Al cerrar nace un **lote nuevo** unido al anterior: LOT-2026-00013 (baba, 296 kg) → LOT-2026-00014 (fermentado, 254,6 kg) → LOT-2026-00015 (seco, 113,9 kg, 7 %).')
    sec('15.3', 'Inventario')
    p('Existencias por lote y por centro (existencia, reservado, disponible). **Comprobar conciliación** verifica que movimientos y saldos coincidan. Lo que no cuadra no se corrige a mano: se registra un **ajuste** con motivo, auditado.')

    # 16 EXPORTACIÓN
    cap('16', 'Exportación: embarque, documentos y despacho', 'Cuentas: Mónica Bravo (Responsable de exportación, Exportadora Pacífico) · en la demo de la cooperativa lo hace Carmen', rol='Exportación')
    img('eudr.cooperativa-13-embarque.png', 'Embarque EMB-2026-00003 despachado: comprador, destino, lotes y reservas, comprobaciones al despachar.', 0.6)
    sec('16.1', 'Crear el embarque')
    campos([
        ['Comprador (registrar)', 'Código, nombre y país (ISO de dos letras) del comprador.', 'CHOC-EUROPA-DE · Chocolates Europa · DE', 'Sí'],
        ['Código', 'Código del embarque (se propone automático).', 'EMB-2026-00003', 'Sí'],
        ['País de destino (ISO)', 'Dos letras.', 'DE', 'Sí'],
        ['Puerto o lugar de destino', 'Opcional.', 'Puerto de Hamburgo', 'No'],
        ['Centro de salida', 'Desde dónde sale (donde se reservan los kilos).', 'Centro de acopio Calceta', 'Sí'],
        ['Notas', 'Contenedor, sacos…', 'Contenedor de 20\', 786,1 kg', 'No'],
        ['Lotes y reservas', 'Añada cada lote con su cantidad: se reserva en el centro de salida.', 'LOT-2026-00009 · 786,1 kg', 'Sí'],
    ])
    sec('16.2', 'Documentos de exportación')
    docs([
        ['Certificado fitosanitario', 'Agrocalidad, tras la inspección del cacao', 'Exportación', 'Responsable EUDR / comprador', 'Por embarque'],
        ['Declaración aduanera de exportación (DAE)', 'SENAE, por el sistema ECUAPASS (normalmente el agente de aduana)', 'Exportación o su agente', 'Aduana', 'Por embarque'],
        ['Factura comercial', 'Comprobante electrónico autorizado por el SRI', 'Exportación', 'Comprador', 'Por embarque'],
        ['Lista de empaque', 'La prepara el exportador', 'Exportación', 'Comprador', 'Por embarque'],
        ['Documento de transporte', 'Conocimiento de embarque (naviera) o guía aérea (aerolínea)', 'Exportación', 'Comprador', 'Por embarque'],
        ['Certificado de origen / de calidad', 'Entidad autorizada; laboratorio', 'Exportación', 'Comprador', 'Por embarque'],
    ], 'Documentos de un embarque (orientativos)')
    sec('16.3', 'Comprobaciones al despachar y despacho')
    p('Antes de despachar, la plataforma verifica que cada lote tenga su **paquete de diligencia aprobado, vigente y exportado**, los kilos **reservados** en el centro de salida, la **calidad liberada** y el **origen completo**. '
      'Al despachar guarda esa revisión **congelada**: después se ve lo que se cumplió en ese momento.')
    nota('ok', 'Atómico', 'El despacho descuenta los kilos de una sola vez: no se despacha dos veces el mismo cacao ni queda saldo negativo. Si algo falla a la mitad, no se aplica nada.')
    sec('16.4', 'Traspasos entre organizaciones')
    img('admin.exportadora-02-traspasos.png', 'Traspasos: vínculos con otras organizaciones y traspasos de custodia física.', 0.5)
    p('Cuando el cacao pasa de una organización a otra (cooperativa → exportadora), se usa un **traspaso**: mueve la **custodia física** de una cantidad de un lote. Requiere un **vínculo** entre ambas: una lo propone y la otra lo confirma con un código de un solo uso (no da acceso a los datos de la otra).')
    lista(['Estados: Ofrecido → Aceptado → En tránsito → (Con diferencia pendiente) → Cerrado; o Rechazado / Cancelado.',
           'La salida exige traspaso aceptado y reservado, cantidad positiva y calidad liberada.',
           'La receptora **no hereda** el expediente ni la conclusión: su lote nace con origen incompleto y conserva una instantánea técnica del origen declarado.'])
    nota('limite', 'Un traspaso no es una venta', 'No es compraventa, ni exportación, ni una DDS.')

    # 17 COMPRADOR
    cap('17', 'Comprador europeo', 'Cuenta: Lukas Weber · comprador.importador@demo.terralink.local · Chocolates Europa', rol='Comprador')
    img('comprador.importador-02-compartido.png', '«Compartido conmigo»: pasaportes propuestos y recursos concedidos con su vencimiento.', 0.55)
    sec('17.1', 'Qué ve el comprador')
    p('No ve la organización proveedora por dentro: solo lo que le **concedieron** (8.6), mientras siga vigente. Ve códigos, estados y agregados; nunca identidad de productores, geometrías ni documentos personales (salvo que la concesión incluya expresamente los soportes o los documentos de exportación).')
    sec('17.2', 'El paquete para su DDS')
    p('En **Compartido conmigo** abre la instantánea o el embarque, lo revisa y, si la concesión lo permite, lo **descarga** para preparar su declaración en **TRACES**. La declaración la presenta él; Terra Link no presenta DDS.')
    sec('17.3', 'Pasaporte de origen con QR')
    img('c12-pasaporte.jpg', 'Propuesta de pasaporte: vista previa exacta, marca y producto del comprador.', 0.5625)
    pasos(['La exportadora propone qué se muestra (en **Pasaportes de origen**: expediente aprobado, comprador, qué ve el consumidor).',
           'El comprador revisa la vista previa, escribe **Tu marca** y **Nombre del producto en el empaque** y aprueba. Nada se publica sin su aprobación; puede retirarlo.',
           'Se genera el **QR** y la **hoja de etiquetas** para imprimir.'])
    nota('alerta', 'Antes de imprimir', 'En la demo el QR apunta a una dirección local. En producción debe apuntar al **dominio público definitivo** antes de imprimir etiquetas reales.')

    # 18 CONSUMIDOR
    cap('18', 'Consumidor: la página pública del QR')
    img('publico-pasaporte.png', 'Página pública del pasaporte en el teléfono del consumidor.', movil=True)
    lista(['Escanea el QR sin cuenta ni contraseña y ve país, región, tipo de cacao y el camino que recorrió.',
           'Disponible en **español, inglés y alemán**.',
           'Nunca muestra nombres de productores, coordenadas exactas ni códigos internos.',
           'Dice con claridad lo que **no es**: ni un certificado ni una declaración de cumplimiento.',
           'La organización ve cuántas lecturas tuvo (ejemplo: «Lecturas del consumidor: 14»).'])

    # 19 AUDITOR
    cap('19', 'Auditor: comprobar sin cambiar nada', 'Cuentas: Silvia Andrade (cooperativa) · Ricardo Solórzano (exportadora)', rol='Auditor')
    img('auditor.cooperativa-02-auditoria.png', 'Auditoría: cada acción con fecha, persona, entidad, acción, resultado y solicitud.', 0.55)
    lista(['**Auditoría:** quién hizo qué, cuándo, sobre qué registro y con qué motivo. Nada se puede editar ni borrar, ni siquiera por la administración.',
           '**Filtros:** desde/hasta, entidad, acción, persona, resultado e identificador de solicitud. Cada registro abre el antes y el después.',
           '**Recorrer un lote de punta a punta:** entregas, parcelas, procesos y embarque.',
           'Consulta expedientes, documentos, riesgo y reportes en solo lectura, y puede exportar la auditoría.'])

    # 20 MULTI
    cap('20', 'Una persona en varias organizaciones', 'Cuenta: Esteban Ponce · coordinador.multi@demo.terralink.local')
    img('coordinador.multi-01-organizaciones.png', 'Mis organizaciones: Esteban es Supervisor en la cooperativa y Responsable de trazabilidad en la exportadora.', 0.35)
    p('Con el **selector de organización** cambia de una a otra; en cada una tiene solo los permisos de su rol allí. Lo que hace en una organización nunca da acceso a datos de la otra: entre organizaciones solo se comparte por concesión o traspaso.')
