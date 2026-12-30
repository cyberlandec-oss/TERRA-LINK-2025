# Guion del video completo de la demostración guiada (es). Cada escena: id, layout (card|tel|nav), textos en pantalla,
# clip (toma, desde, hasta) y la narración (texto pronunciable: siglas escritas como se leen).
import json
E = []
def esc(id, layout, chip='', paso='', titulo='', nota='', clip=None, voz='', extra=None):
    E.append(dict(id=id, layout=layout, chip=chip, paso=paso, titulo=titulo, nota=nota, clip=clip, voz=voz, extra=extra or {}))

# ---------- INTRODUCCIÓN
esc('intro', 'portada', titulo='Del cacao en la finca a una diligencia aprobada', nota='Demostración guiada completa · rol por rol',
    voz='Bienvenido a la demostración guiada de Terra Link, la plataforma de Agrodevec para la trazabilidad del cacao ecuatoriano. '
        'En este video vamos a recorrer, rol por rol, el camino completo que sigue un cacao desde la finca hasta una debida diligencia aprobada, '
        'lista para presentarse ante el comprador europeo. Todo lo que verá es la plataforma real, grabada en funcionamiento.')
esc('intro-camino', 'lista', titulo='El camino que vamos a recorrer', extra={'items': [
    'Productor: ubica su parcela, incluso sin señal', 'Organización: registra al productor y sus documentos', 'Técnico de campo: polígono, títulos y soportes',
    'Responsable EUDR: revisa, analiza por satélite y evalúa la legalidad', 'Acopio: entrega, pesaje y calidad', 'Trazabilidad: lote, proceso e inventario',
    'Riesgo y debida diligencia: compuertas que no se saltan', 'Exportación, comprador europeo, pasaporte QR y consumidor', 'Asistente de IA por MCP y auditoría']},
    voz='Empezaremos con el productor en su teléfono. Luego la organización registra al productor con sus documentos, el técnico de campo dibuja la parcela y sube el título de propiedad y los demás soportes, '
        'y la responsable del reglamento europeo revisa cada documento, encarga el análisis satelital y evalúa la legalidad. '
        'Después seguimos el cacao por el centro de acopio, la formación del lote, la fermentación y el inventario. '
        'Veremos cómo se evalúa el riesgo y cómo las compuertas de la debida diligencia detienen lo que no está completo. '
        'Y terminaremos con la exportación, el portal del comprador europeo, el pasaporte con código cu erre para el consumidor, el asistente de inteligencia artificial conectado por eme ce pe, y la auditoría.')
esc('intro-regla', 'lista', titulo='Una regla de oro', extra={'items': [
    'Sin datos completos y documentos aceptados, no hay debida diligencia aprobada', 'Lo desconocido sigue siendo desconocido: nunca se inventa',
    'Cada corrección crea un registro nuevo: nada se borra', 'Cada aprobación la hace una persona distinta de quien aportó']},
    voz='Antes de empezar, una regla de oro que verá en cada pantalla. Sin los datos completos y sin los documentos requeridos, aceptados por una persona autorizada, '
        'no puede existir una debida diligencia aprobada. El ruc, la cédula, el título de propiedad, el registro ambiental: cada uno cuenta. '
        'Lo que no se sabe se muestra como desconocido, nunca se rellena con supuestos. Las correcciones crean un registro nuevo y el original se conserva. '
        'Y quien aprueba es siempre una persona distinta de quien aportó la información.')
esc('intro-aviso', 'lista', titulo='Sobre esta demostración', extra={'items': [
    'Organización DEMO «Cooperativa Río Verde» con datos ficticios', 'Documentos rotulados «EJEMPLO — DOCUMENTO FICTICIO»', 'Análisis satelital real del proveedor Whisp',
    'READY es preparación interna: la DDS oficial se presenta en TRACES']},
    voz='Esta demostración usa la organización de ejemplo Cooperativa Río Verde. Las personas y los documentos son ficticios y están rotulados como ejemplo. '
        'El análisis satelital, en cambio, es real: se consulta al proveedor Wisp sobre el polígono dibujado. '
        'Y un aviso importante: cuando Terra Link marca un expediente como listo, significa preparación interna completa. La declaración oficial de debida diligencia se presenta en el sistema europeo TRACES.')

# ---------- CAPÍTULO 1 · PRODUCTOR
esc('c1', 'capitulo', titulo='Capítulo 1 · El productor', nota='La parcela empieza en el teléfono de quien la trabaja',
    voz='Capítulo uno. El productor.')
esc('c1-login', 'tel', 'Productor', 'Ingreso', 'Su espacio, en su teléfono', 'Aplicación web: no hay que instalar nada desde una tienda.', ('t01-productor', 0, 13.7),
    voz='La productora ingresa desde el navegador de su teléfono, con su correo y su contraseña. No necesita descargar nada desde una tienda de aplicaciones: '
        'Terra Link funciona como una aplicación web que se guarda en la pantalla de inicio. Al entrar ve solo lo suyo: su finca, sus parcelas y sus entregas.')
esc('c1-finca', 'tel', 'Productor', 'Mi finca', 'Sus parcelas y sus datos', 'Ve el estado de cada parcela y lo que todavía falta.', ('t01-productor', 13.7, 31.2),
    voz='En Mi finca encuentra sus parcelas con su estado. Cada parcela muestra si ya tiene ubicación, si fue revisada y qué documentos se han aportado. '
        'La productora no tiene que adivinar qué falta: la pantalla se lo dice con palabras sencillas.')
esc('c1-sinsenal', 'tel', 'Productor', 'Paso 1 · Sin señal', 'Funciona sin conexión', 'En el campo casi nunca hay internet. Lo capturado se guarda en el teléfono.', ('t01-productor', 31.2, 38.8),
    voz='En el campo casi nunca hay señal. Por eso la captura funciona sin conexión. Aquí cortamos el internet del teléfono y la productora sigue trabajando con normalidad. '
        'Todo lo que capture queda guardado en el propio teléfono y se envía al servidor cuando vuelva la señal, sin duplicados.')
esc('c1-gps', 'tel', 'Productor', 'Paso 2 · Botón GPS', 'Su ubicación, con un toque', 'Latitud, longitud y precisión en metros, con fecha y hora.', ('t01-productor', 38.8, 52.4),
    voz='El primer método es el más simple: el botón de ubicación. Con un toque, el teléfono toma la latitud, la longitud y la precisión en metros. '
        'Sin señal, el mensaje es claro: la ubicación quedó guardada en este teléfono. Nada se pierde y nada se inventa.')
esc('c1-vertices', 'tel', 'Productor', 'Paso 3 · Polígono', 'Recorre el borde, esquina por esquina', 'Cada vértice se guarda con su propia precisión y procedencia.', ('t01-productor', 52.4, 84.4),
    voz='Para una parcela de más de cuatro hectáreas el reglamento europeo pide el polígono, no solo un punto. La productora camina el borde de su finca '
        'y en cada esquina pulsa añadir vértice. Cada punto queda guardado en el teléfono con su precisión. Al terminar, el contador le confirma cuántos vértices lleva. '
        'Así se dibuja el contorno real de la parcela, caminándolo.')
esc('c1-escribir', 'tel', 'Productor', 'Paso 4 · Coordenadas', 'Escribir o dibujar', 'Coordenadas escritas en grados decimales, o un croquis sobre el mapa.', ('t01-productor', 84.4, 95.5),
    voz='Si ya tiene las coordenadas, por ejemplo de un levantamiento anterior, puede escribirlas, en grados decimales. Y si no las tiene, puede dibujar un croquis sobre el mapa. '
        'Cada método deja registrado cómo se obtuvo el dato: una coordenada escrita o dibujada nunca se presenta como una medición de ge pe ese.')

# ---------- CAPÍTULO 2 · ORGANIZACIÓN
esc('c2', 'capitulo', titulo='Capítulo 2 · La organización registra al productor', nota='Datos completos y documentos de identidad',
    voz='Capítulo dos. La organización registra al productor.')
esc('c2-lista', 'nav', 'Supervisor', 'Productores', 'Quién entrega cacao a la organización', 'Búsqueda por código, nombre, comunidad o número de documento.', ('t03-supervisor', 0, 11.0),
    voz='Ahora pasamos a la computadora de la cooperativa. El supervisor ve la lista de productores de la organización, con su comunidad y su estado. '
        'Puede buscar por código, por nombre, por comunidad o por el número exacto de documento, y revisar posibles duplicados antes de registrar a alguien nuevo.')
esc('c2-alta', 'nav', 'Supervisor', 'Alta de productora', 'Todos los campos que pide la plataforma', 'Código, nombres, documento, teléfono, dirección, comunidad, provincia, cantón y parroquia.', ('t03-supervisor', 11.0, 26.4),
    voz='Registramos a una productora nueva: Rosa Cedeño, de la comunidad El Cardón, en Calceta, cantón Bolívar, provincia de Manabí. '
        'El supervisor llena cada campo: código de productor, nombre y apellido, tipo y número de documento, teléfono, dirección, comunidad, provincia, cantón y parroquia. '
        'Estos datos no son decorativos: son los que después identifican al productor en el expediente de debida diligencia.')
esc('c2-ficha', 'nav', 'Supervisor', 'Ficha del productor', 'Responsable asignado y parcela', 'La parcela se registra desde la ficha; su ubicación, después.', ('t03-supervisor', 26.4, 51.1),
    voz='Al registrarla se abre su ficha. El supervisor le asigna un técnico responsable y registra su parcela, La Esperanza, de cacao nacional fino de aroma. '
        'Fíjese en el historial al final de la ficha: cada cambio queda como un evento inmutable, con quién lo hizo y cuándo.')
esc('c2-docs', 'nav', 'Supervisor', 'Documentos', 'Cédula, ruc o rise y declaración juramentada', 'Cada archivo se verifica por su tipo real y se analiza con antivirus.', ('t03b-docs-productor', 0, 24.0),
    voz='Ahora los documentos de la productora. En el apartado Documentos, el supervisor elige el tipo de documento y el titular, la productora, '
        'escribe el título y el emisor y adjunta el archivo. Sube la copia de la cédula, el ruc o rise, y la declaración juramentada, en la que la productora declara que no taló bosque después del treinta y uno de diciembre de dos mil veinte y que en su finca no trabajan menores. '
        'Cada archivo se verifica por su tipo real, se calcula su huella digital y se analiza con antivirus antes de quedar disponible.')
esc('c2-docs-lista', 'nav', 'Supervisor', 'Documentos aportados', 'Subir no es aprobar', 'Una persona autorizada revisa cada documento por separado.', ('t03c-lista-docs', 0, 17.3),
    voz='Los tres documentos quedan registrados, con análisis limpio. Pero atención: subir un documento no lo aprueba. Todavía no cuenta para la debida diligencia. '
        'Otra persona, con autorización para revisar, tendrá que aceptarlo. Lo veremos en el capítulo de la responsable del reglamento europeo.')

# ---------- CAPÍTULO 3 · TÉCNICO
esc('c3', 'capitulo', titulo='Capítulo 3 · El técnico de campo', nota='Polígono revisado, título de propiedad y soportes de la parcela',
    voz='Capítulo tres. El técnico de campo.')
esc('c3-captura', 'nav', 'Técnico de campo', 'Captura de campo', 'Elige productora y parcela', 'Cuatro métodos: ubicación, escribir o dibujar, vértices o archivo.', ('t04a-tecnico', 0, 17.2),
    voz='El técnico de campo abre la captura, elige a la productora y su parcela. Tiene los mismos cuatro métodos que vimos en el teléfono: la ubicación del dispositivo, escribir o dibujar, '
        'el polígono por vértices o importar un archivo.')
esc('c3-poligono', 'nav', 'Técnico de campo', 'Polígono', 'Cuatro vértices escritos', 'Longitud y latitud de cada esquina, en grados decimales.', ('t04a-tecnico', 17.2, 38.8),
    voz='Escribe el polígono de la parcela con sus cuatro vértices: la longitud y la latitud de cada esquina. Es la parcela La Esperanza, de tres coma cuarenta y ocho hectáreas.')
esc('c3-revisar', 'nav', 'Técnico de campo', 'Revisión antes de guardar', 'El servidor valida la geometría', 'Cierre, auto-intersecciones, rango de coordenadas y superficie.', ('t04a-tecnico', 38.8, 53.6),
    voz='Antes de guardar, el servidor revisa la geometría: que el polígono cierre, que no se cruce a sí mismo, que las coordenadas estén dentro de rango, y calcula la superficie. '
        'Todavía no se guardó nada. Solo cuando la revisión es correcta, el técnico la guarda como una nueva versión. Las versiones anteriores, si existen, se conservan.')
esc('c3-gis', 'nav', 'Técnico de campo', 'Evaluación técnica', 'Validez técnica de la geometría', 'Una geometría válida no es un análisis de deforestación.', ('t04a-tecnico', 53.6, 68.0),
    voz='En la ficha de la parcela se evalúa la geometría con las reglas técnicas: sistema de referencia, rango, cierre, superficie y solapamiento con otras parcelas. '
        'La plataforma aclara siempre que una geometría técnicamente válida no es un análisis de deforestación. Son dos cosas distintas.')
esc('c3-importar', 'nav', 'Técnico · oficina', 'Importación', 'En el formato que ya tiene', 'GeoJSON, GeoPackage, Shapefile, KML o KMZ, CSV y Excel. Sistemas EPSG 4326 o 32717.', ('t02-importar', 0, 42.0),
    voz='Si la organización ya tiene sus parcelas levantadas, no hay que dibujarlas una por una. Desde la oficina se importan en el formato que ya existe: '
        'geo yeison, geo package, shapefile comprimido, ca eme ele o ca eme zeta, ce ese uve o Excel. La plataforma reconoce el sistema de coordenadas, '
        'por ejemplo el cuatro tres dos seis o el U T M diecisiete sur que se usa en Ecuador, y muestra cada fila con sus observaciones antes de crear nada.')
esc('c3-docs', 'nav', 'Técnico de campo', 'Soportes de la parcela', 'Título de propiedad y documentos', 'Tenencia, registro ambiental, uso del suelo, laboral y no afectación a territorios.', ('t04b-tecnico', 0, 51.3),
    voz='Ahora lo más importante: los documentos de la parcela. Sin ellos no hay debida diligencia aprobada. En la ficha de la parcela, el técnico sube uno por uno: '
        'el título de propiedad con el certificado de tenencia, el registro ambiental de la actividad agrícola, el certificado de uso del suelo con la intersección con áreas protegidas, '
        'la constancia de cumplimiento laboral, y el certificado de no afectación a territorios de pueblos y nacionalidades. '
        'Para cada uno elige el tipo, escribe el título y el emisor, adjunta el archivo y lo sube.')
esc('c3-foto', 'nav', 'Técnico de campo', 'Evidencia del recorrido', 'Fotografía de campo', 'La foto se guarda con su fecha y su parcela.', ('t04b-tecnico', 51.3, 65.0),
    voz='Y cierra su visita con la evidencia del recorrido: la fotografía de campo de la parcela. La foto queda asociada a la parcela, con su fecha y quién la tomó. '
        'Un detalle: la plataforma elimina los metadatos de ubicación de la imagen antes de guardarla, para proteger la privacidad.')

# ---------- CAPÍTULO 4 · RESPONSABLE EUDR
esc('c4', 'capitulo', titulo='Capítulo 4 · La responsable EUDR', nota='Revisión de documentos, análisis satelital y legalidad',
    voz='Capítulo cuatro. La responsable del reglamento europeo, el E U D R.')
esc('c4-aceptar', 'nav', 'Responsable EUDR', 'Revisión documental', 'Aceptar con motivo', 'Quien revisa no puede ser quien subió el documento.', ('t05a-eudr', 0, 25.0),
    voz='Diana, la responsable del reglamento europeo, revisa los documentos. Abre el título de propiedad de la parcela, comprueba que es legible, que está a nombre de la productora y que corresponde al predio, '
        'escribe el motivo y acepta esa versión. La plataforma exige que quien revisa sea una persona distinta de quien subió el documento. Solo ahora el título cuenta como evidencia.')
esc('c4-rechazar', 'nav', 'Responsable EUDR', 'Revisión documental', 'Rechazar también deja huella', 'El documento se conserva con su rechazo y su motivo.', ('t05a-eudr', 25.0, 43.0),
    voz='Y si algo está mal, se rechaza con su motivo. En nuestro ejemplo, algunos documentos se subieron primero con el título mal escrito. '
        'La responsable los rechaza explicando por qué, y el técnico ya subió los correctos por separado. Nada se borra: el documento rechazado queda con su rechazo y su motivo, visible para cualquier auditoría.')
esc('c4-satelite', 'nav', 'Responsable EUDR', 'Análisis satelital', 'Consulta real al proveedor Whisp', 'Se analiza la versión vigente del polígono.', ('t05a-eudr', 43.0, 61.3),
    voz='Ahora el análisis satelital. Desde la ficha de la parcela, la responsable encarga el análisis de cobertura forestal. Terra Link envía la versión vigente del polígono '
        'al proveedor Wisp, que cruza la parcela con más de doscientos indicadores de bases de datos satelitales sobre bosque y pérdida de cobertura.')
esc('c4-resultado', 'nav', 'Responsable EUDR', 'Lectura del proveedor', 'El resultado, tal como llegó', 'Se guarda la respuesta original con su huella SHA-256.', ('t05b-eudr', 9.5, 25.5),
    voz='El resultado llega en segundos y se muestra tal como lo devolvió el proveedor: el método, la versión, la cobertura declarada y sus límites. '
        'Se guarda además la respuesta original completa, con su huella digital, para que cualquiera pueda comprobar después que no se alteró. '
        'Para esta parcela, el proveedor respondió que necesita más información: no tiene datos suficientes para concluir.')
esc('c4-insuficiente', 'nav', 'Responsable EUDR', 'Valoración humana', 'Más información requerida: insuficiente', 'Un resultado del proveedor nunca se convierte solo en conclusión.', ('t05c-suficiencia', 0, 39.4),
    voz='Y aquí está una de las fortalezas de Terra Link. Un resultado de un proveedor nunca se convierte por sí solo en una conclusión. Una persona lo valora. '
        'En este ejemplo, la responsable había marcado primero la evidencia como suficiente. Al leer que el proveedor pidió más información, registra una corrección: insuficiente, con su motivo. '
        'La valoración anterior no se borra; la nueva queda encima, con fecha y autora. Sin una evidencia satelital suficiente, este cacao no podrá avanzar.')
esc('c4-legal', 'nav', 'Responsable EUDR', 'Evaluación de legalidad', 'Nueve obligaciones legales por parcela', 'Cada requisito empieza como desconocido: es el estado honesto de partida.', ('t05b-eudr', 42.2, 60.0),
    voz='Luego, la evaluación de legalidad. Para cada parcela, la plataforma prepara la lista de obligaciones del perfil jurídico que adoptó la organización: '
        'tenencia de la tierra, ambiente, uso del suelo, trabajo, derechos de pueblos y comunidades, tributos, derechos humanos, anticorrupción y aduanas. '
        'Cada requisito empieza como desconocido. Es el estado honesto de partida: nada se da por cumplido.')
esc('c4-legal-ok', 'lista', titulo='Legalidad de DEMO-PAR-011: 9 de 9 con evidencia', extra={'items': [
    'Tenencia → título de propiedad y certificado de tenencia', 'Ambiente → registro ambiental', 'Uso del suelo → certificado de uso e intersección',
    'Trabajo → constancia laboral', 'Pueblos y comunidades → certificado de no afectación', 'Tributos → ruc o rise de la productora',
    'Derechos humanos, anticorrupción y aduanas → declaración juramentada']},
    voz='La responsable vincula cada obligación con el documento aceptado que la respalda: el título de propiedad para la tenencia, el registro ambiental para el ambiente, '
        'el certificado de uso del suelo, la constancia laboral, el certificado de no afectación a territorios, el ruc para los tributos, y la declaración juramentada para derechos humanos, anticorrupción y aduanas. '
        'Nueve de nueve, cada una con su evidencia. Por eso eran tan importantes los documentos que subieron la organización y el técnico.')

# ---------- CAPÍTULO 5 · ACOPIO
esc('c5', 'capitulo', titulo='Capítulo 5 · Entrega, recepción y calidad', nota='El cacao llega al centro de acopio con su origen',
    voz='Capítulo cinco. Entrega, recepción y calidad en el centro de acopio.')
esc('c5-entrega', 'nav', 'Administración', 'Entrega', 'Productora, parcela de origen y cantidad', 'Producto, cantidad declarada, centro y periodo de cosecha.', ('t06a-entrega', 0, 23.0),
    voz='Rosa entrega su cacao en baba. La administración registra la entrega: elige a la productora, marca la parcela de origen, el producto, cacao en baba, '
        'la cantidad declarada, trescientos cincuenta kilos, el centro de acopio de Calceta y el periodo de cosecha. Sin parcela de origen, la entrega queda con origen incompleto; nunca se supone.')
esc('c5-soportes', 'nav', 'Administración', 'Soportes de la entrega', 'Guía de remisión y liquidación de compra', 'Se aportan al productor y se vinculan a la entrega.', ('t06a-entrega', 23.0, 39.8),
    voz='La entrega necesita sus soportes. Desde la misma pantalla, la administración aporta la guía de remisión y la liquidación de compra, con su tipo, título y emisor.')
esc('c5-vincular', 'nav', 'Administración', 'Vinculación', 'Cada soporte, con su entrega', 'Queda la versión exacta del documento que respalda esa entrega.', ('t06a2-vincular', 0, 27.4),
    voz='Y los vincula a la entrega, indicando qué tipo de soporte es cada uno. Queda registrada la versión exacta del documento que respalda esta entrega, con su estado de análisis y de revisión.')
esc('c5-recepcion', 'nav', 'Recepción', 'Pesaje', 'Lo que realmente llegó', 'Centro, peso recibido y método de pesaje; revisar antes de confirmar.', ('t06b-recepcion', 0, 25.0),
    voz='En la báscula, el operador de recepción registra lo que realmente llegó: el centro, el peso recibido, trescientos cuarenta y dos kilos, y el método de pesaje. '
        'Revisa antes de confirmar y confirma. La diferencia con lo declarado queda a la vista: los pesos y las unidades siempre son explícitos.')
esc('c5-calidad', 'nav', 'Calidad', 'Muestra y decisión', 'Calidad liberada por una persona', 'Referencia de muestra, método, humedad con unidad y límites declarados.', ('t06c-calidad', 0, 32.4),
    voz='El operador de calidad toma la muestra después del pesaje, registra el método, la humedad, siete coma dos por ciento en base húmeda, con su unidad, '
        'y la referencia de límites que aplica. Decide liberar el cacao. Es una decisión humana, con límites declarados, y así se muestra.')

# ---------- CAPÍTULO 6 · TRAZABILIDAD
esc('c6', 'capitulo', titulo='Capítulo 6 · Lote, proceso e inventario', nota='El origen viaja con el cacao en cada transformación',
    voz='Capítulo seis. Lote, proceso e inventario.')
esc('c6-lote', 'nav', 'Trazabilidad', 'Formar lote', 'El lote es el centro de la navegación', 'Se asigna la cantidad recibida; no se puede asignar más de lo que hay.', ('t07-lote', 0, 24.0),
    voz='Con la entrega recibida y liberada, se forma el lote. Se asignan los trescientos cuarenta y dos kilos. La plataforma bloquea el doble consumo y el saldo negativo: no se puede asignar más de lo que existe.')
esc('c6-proceso', 'nav', 'Trazabilidad', 'Fermentación', 'Balance de masa: entrada = salida + pérdida', 'Reservar, iniciar y cerrar con la salida y la pérdida en kilos.', ('t07-lote', 24.0, 45.3),
    voz='Luego el proceso de fermentación. Se reserva la entrada del lote, se inicia, y al cerrarlo se registran la salida y la pérdida en kilos. '
        'Entrada igual a salida más pérdida: el balance de masa tiene que cuadrar. El lote que sale hereda el origen del que entró, hasta la parcela.')
esc('c6-inventario', 'nav', 'Trazabilidad', 'Inventario', 'Conciliación con el libro de inventario', 'Existencia, reserva y disponible salen de una sola fuente.', ('t07-lote', 82.5, 91.5),
    voz='Y en el inventario, un botón comprueba la conciliación: las existencias por lote y centro cuadran con el libro de movimientos. Una sola fuente de verdad para los kilos.')

# ---------- CAPÍTULO 7 · RIESGO Y DD
esc('c7', 'capitulo', titulo='Capítulo 7 · Riesgo y debida diligencia', nota='Compuertas que no se saltan',
    voz='Capítulo siete. Riesgo y debida diligencia.')
esc('c7-riesgo', 'nav', 'Responsable EUDR', 'Evaluación de riesgo', 'Reglas versionadas y explicables', 'Severidad de los hallazgos evaluados; no es una conclusión regulatoria.', ('t08-riesgo-dd', 0, 26.2),
    voz='El lote nuevo, el que acabamos de formar con el cacao de Rosa, se evalúa con reglas versionadas. La evaluación muestra qué reglas se aplicaron, qué hallazgos aparecieron y qué no se pudo evaluar. '
        'Aquí aparece la cobertura satelital desconocida de la parcela. La plataforma lo dice tal cual: un resultado técnico no es una conclusión regulatoria.')
esc('c7-mitigacion', 'nav', 'Responsable EUDR', 'Mitigación', 'Acción concreta desde la causa', 'Causa, responsable, acción, plazo y criterio de aceptación.', ('t08-riesgo-dd', 26.2, 49.5),
    voz='Desde esa causa se crea una mitigación concreta: la verificación de campo de la parcela con fotografías georreferenciadas e imágenes históricas, '
        'con un responsable, un plazo y un criterio de aceptación claro. La mitigación queda ligada al lote.')
esc('c7-expediente', 'nav', 'Responsable EUDR', 'Expediente de debida diligencia', 'Instantánea y dieciséis requisitos', 'Cantidad, origen, geometría, perfil, satélite, legalidad, riesgo, evidencias…', ('t08-riesgo-dd', 49.5, 89.0),
    voz='Ahora se crea el expediente de debida diligencia del lote y se captura una instantánea. La instantánea congela el estado de todo: cantidades, origen hasta la parcela, geometrías, '
        'perfil de geolocalización, análisis satelital, legalidad, riesgo, mitigaciones y evidencias. Son dieciséis requisitos, y cada uno dice si se cumple, qué falta, quién puede resolverlo y dónde.')
esc('c7-bloqueado', 'nav', 'Responsable EUDR', 'Compuerta', 'Bloqueado: no se genera el paquete', '8 de 16 cumplidos. Cualquier requisito no cumplido detiene la preparación.', ('t08-riesgo-dd', 89.0, 93.3),
    voz='Este lote está bloqueado. Ocho de dieciséis requisitos se cumplen; falta, entre otros, la evidencia satelital suficiente. El botón para generar el paquete de diligencia está deshabilitado. '
        'Ninguna persona, ni siquiera un administrador, puede saltarse la compuerta. Así se protege al exportador y al comprador europeo.')
esc('c7-aprobada', 'nav', 'Responsable EUDR', 'Lote A · DD-2026-00003', 'El camino completo: 16 de 16', 'Instantánea aprobada por otra persona y paquete exportado.', ('t08-riesgo-dd', 93.3, 130.2),
    voz='Ahora veamos un expediente que sí recorrió el camino completo: el del lote A, de seis parcelas de la misma cooperativa. Cada parcela con su polígono, sus documentos aceptados, '
        'su análisis satelital valorado como suficiente por una persona y su legalidad nueve de nueve. El expediente llegó a dieciséis de dieciséis requisitos cumplidos, '
        'su instantánea fue aprobada por una persona distinta de quien lo preparó y el paquete de diligencia se exportó, junto con el archivo geo yeison para la declaración oficial en TRACES.')
esc('c7-diferencia', 'lista', titulo='Listo no es presentado', extra={'items': [
    'READY: preparación interna completa', 'EXPORTED: paquete descargado para la DDS', 'La DDS oficial se presenta en TRACES, por el operador',
    'Un riesgo bajo o un certificado no prueban cumplimiento legal']},
    voz='Una precisión que Terra Link respeta siempre. Listo significa preparación interna completa. Exportado significa que el paquete se descargó. '
        'La declaración oficial de debida diligencia la presenta el operador en TRACES. Y un riesgo bajo o un certificado, por sí solos, no prueban cumplimiento legal. '
        'Esa honestidad es la que da confianza al comprador europeo.')

# ---------- CAPÍTULO 8 · EXPORTACIÓN
esc('c8', 'capitulo', titulo='Capítulo 8 · Exportación', nota='Embarque con lote reservado y sus documentos',
    voz='Capítulo ocho. La exportación.')
esc('c8-embarque', 'nav', 'Exportación', 'Embarque EMB-2026-00003', 'Lote reservado y documentos del embarque', 'Factura, lista de empaque, fitosanitario, origen, DAE, conocimiento de embarque y calidad.', ('t09a-embarque', 0, 38.0),
    voz='El lote A viaja en el embarque E M B dos mil veintiséis tres, hacia Hamburgo. El embarque reserva los setecientos ochenta y seis kilos del lote en el centro de salida '
        'y reúne sus documentos: la factura comercial, la lista de empaque, el certificado fitosanitario, el certificado de origen, la declaración aduanera de exportación, el conocimiento de embarque y el certificado de calidad. '
        'Cada uno subido, analizado y revisado.')
esc('c8-despacho', 'lista', titulo='Ocho comprobaciones antes de despachar', extra={'items': [
    'Embarque en preparación', 'Lotes y cantidades', 'Reserva completa en el centro de salida', 'Calidad liberada por decisión humana', 'Origen declarado completo',
    'Paquete de diligencia aprobado, vigente y exportado', 'Evidencias exigidas dentro del expediente', 'Datos mínimos del embarque completos']},
    voz='Antes de despachar, la plataforma hace ocho comprobaciones: el estado del embarque, los lotes y cantidades, la reserva completa, la calidad liberada, el origen completo, '
        'el paquete de diligencia aprobado, vigente y exportado, las evidencias exigidas y los datos mínimos del embarque. En el lote A las ocho estaban en verde, y solo entonces se despachó.')

# ---------- CAPÍTULO 9 · COMPRADOR
esc('c9', 'capitulo', titulo='Capítulo 9 · El comprador europeo', nota='Acceso por concesión explícita, con vencimiento y revocable',
    voz='Capítulo nueve. El comprador europeo.')
esc('c9-portal', 'nav', 'Comprador europeo', 'Información compartida', 'Ve lo que se le concedió, nada más', 'Concesiones por expediente y por embarque, con vencimiento.', ('t09b-comprador', 0, 57.0),
    voz='El comprador, Chocolates Europa, entra a su propio portal. Allí ve solo lo que la exportadora le concedió de forma explícita: la instantánea aprobada del expediente y el embarque, '
        'cada concesión con lo que puede consultar o descargar y su fecha de vencimiento. La exportadora puede revocarla en cualquier momento. '
        'El comprador consulta la debida diligencia directamente en la fuente, sin depender de correos ni de archivos sueltos.')

# ---------- CAPÍTULO 10 · PASAPORTE QR
esc('c10', 'capitulo', titulo='Capítulo 10 · Pasaporte de origen con QR', nota='Del expediente aprobado a la percha del supermercado',
    voz='Capítulo diez. El pasaporte de origen con código cu erre, nuestra propuesta más reciente.')
esc('c10-propone', 'nav', 'Exportadora', 'Pasaporte de origen', 'La exportadora elige qué verá el consumidor', 'Solo desde un expediente READY y aprobado; nunca nombres, fincas ni coordenadas.', ('t09c-pasaporte-exporta', 0, 42.0),
    voz='Desde un expediente aprobado, la exportadora propone un pasaporte de origen para el empaque del producto final. Elige qué bloques verá el consumidor: '
        'la provincia, el número de familias productoras, el periodo de cosecha, la fermentación y el secado, el análisis satelital y la evaluación de riesgo. '
        'Nunca se publican nombres de productores, fincas ni coordenadas. Y la plataforma advierte que no se escriban afirmaciones como certificado o libre de deforestación; la marca revisa el texto antes de aprobar.')
esc('c10-aprueba', 'nav', 'Comprador europeo', 'Aprobación de la marca', 'Doble autorización', 'La marca revisa la vista previa en tres idiomas y aprueba con su producto.', ('t09d-pasaporte-comprador', 0, 27.0),
    voz='El pasaporte necesita una doble autorización. El comprador europeo revisa la vista previa en español, inglés y alemán, y lo aprueba con su marca y su producto: '
        'una tableta setenta por ciento cacao de Manabí. Sin la aprobación de la marca, no existe código cu erre.')
esc('c10-etiqueta', 'nav', 'Comprador europeo', 'Etiqueta del empaque', 'QR listo para la imprenta', 'SVG vectorial, hoja de etiquetas por idioma, tamaño mínimo de 2 × 2 cm.', ('t09c-pasaporte-exporta', 42.0, 52.2),
    voz='Ya aprobado, tanto la exportadora como el comprador descargan el código cu erre en formato vectorial, o imprimen una hoja de etiquetas en el idioma del mercado. '
        'El mismo código sirve para el equipo que diseña el empaque, para el comprador que lo comparte con sus clientes dentro de Europa, y para el consumidor final.')
esc('c10-consumidor', 'tel', 'Consumidor final', 'En la percha', 'Escanea y conoce el origen', 'Sin registrarse, en español, inglés o alemán.', ('t10-consumidor', 0, 51.5),
    voz='Y este es el consumidor en la percha del supermercado. Escanea el código con su teléfono y, sin registrarse, ve de dónde viene su chocolate: Bolívar, Manabí, Ecuador; '
        'cuántas familias lo cultivaron, la superficie, la cosecha, la fermentación y el secado con su humedad final, y la exportación. Puede leerlo en inglés o en alemán. '
        'El contenido está congelado: lo que ve es exactamente lo que se aprobó.')
esc('c10-ventaja', 'lista', titulo='Un QR que conecta toda la cadena', extra={'items': [
    'Nace solo de una diligencia aprobada', 'Doble autorización: exportadora y marca europea', 'Contenido congelado y multilingüe',
    'Sin datos personales ni coordenadas', 'Si se retira, el QR muestra «retirado»']},
    voz='Este sistema de pasaporte con código cu erre es una ventaja competitiva propia de Terra Link. Nace solo de una debida diligencia aprobada, requiere la autorización de la exportadora y de la marca europea, '
        'su contenido queda congelado y en varios idiomas, no expone datos personales, y si alguna vez se retira, el mismo código lo indica con transparencia. '
        'Convierte el cumplimiento en una historia de origen que el consumidor puede ver.')

# ---------- CAPÍTULO 11 · MCP
esc('c11', 'capitulo', titulo='Capítulo 11 · Asistente de IA conectado por MCP', nota='Consultar Terra Link conversando, con datos minimizados',
    voz='Capítulo once. El asistente de inteligencia artificial conectado por eme ce pe.')
esc('c11-token', 'nav', 'Cualquier rol', 'Mi cuenta', 'Token personal de solo lectura', 'Se crea en un clic, se muestra una sola vez y se revoca cuando ya no se use.', ('t11-mcp', 0, 34.4),
    voz='Terra Link dispone de un conector eme ce pe, el protocolo abierto que permite a un asistente de inteligencia artificial, como Claude, consultar la plataforma. '
        'Cada persona lo activa desde su cuenta creando un token personal de solo lectura. El token se muestra una sola vez; en este video aparece difuminado. '
        'El asistente consulta exactamente lo que esa cuenta puede ver, sin modificar datos ni descargar archivos. Y cuando ya no se usa, se revoca con un clic.')
esc('c11-chat', 'chat', titulo='Pregunta al asistente',
    voz='Así se ve en la práctica. La responsable le pregunta al asistente: ¿qué le falta al lote dos mil veintiséis doce para estar listo? '
        'El asistente consulta Terra Link por el conector y responde con los datos reales: el lote está bloqueado, cumple ocho de dieciséis requisitos, '
        'y le faltan, entre otros, la evidencia satelital suficiente y la evaluación del perfil de geolocalización de su parcela. Además le dice qué rol puede resolver cada punto.')
esc('c11-ventaja', 'lista', titulo='Investigación asistida, sin perder el control', extra={'items': [
    'Respuestas con los datos reales de su cuenta', 'Solo lectura: no modifica nada', 'Datos minimizados: códigos, sin nombres ni geometrías exactas',
    'Lo desconocido sigue siendo desconocido', 'Ahorra horas de revisión en cada expediente']},
    voz='Esto cambia la forma de trabajar. En lugar de recorrer pantallas, cualquier usuario investiga conversando: qué lotes están bloqueados y por qué, qué documentos vencen, qué embarques están listos. '
        'Los datos llegan minimizados, con códigos en lugar de nombres, sin documentos de identidad ni geometrías exactas. '
        'Reduce costos y ahorra tiempo valioso a cada organización. Hasta donde conocemos, ninguna otra plataforma de trazabilidad del sector ofrece este conector: es una forma de trabajar propia de Terra Link.')

# ---------- CAPÍTULO 12 · AUDITORÍA
esc('c12', 'capitulo', titulo='Capítulo 12 · Auditoría', nota='Todo deja huella',
    voz='Capítulo doce. La auditoría.')
esc('c12-auditor', 'nav', 'Auditor', 'Registro inmutable', 'Quién hizo qué, cuándo y sobre qué', 'El auditor consulta; no puede modificar.', ('t12-auditor', 0, 33.4),
    voz='El auditor tiene acceso de solo lectura. En el registro de auditoría ve cada operación de este recorrido: quién creó el expediente, quién evaluó el riesgo, '
        'quién formó el lote y cerró el proceso, con fecha, hora y resultado. Más de mil registros en esta organización de ejemplo, ninguno se puede borrar ni editar.')
esc('c12-lote', 'nav', 'Auditor', 'Lote A', 'Del despacho a las parcelas', 'Proceso, entregas, parcelas, análisis satelital y expediente, enlazados.', ('t12-auditor', 33.4, 57.2),
    voz='Y desde el lote A puede recorrer toda la cadena hacia atrás: el proceso de secado, las entregas, las seis parcelas de origen, sus análisis satelitales y el expediente de debida diligencia. '
        'Después del despacho la existencia del lote es cero, por eso su estado actual ya no permite preparar un paquete nuevo, pero la instantánea aprobada se conserva intacta.')

# ---------- CIERRE
esc('dif', 'lista', titulo='Por qué Terra Link', extra={'items': [
    'Campo sin señal, en cualquier teléfono y sin instalar nada', 'Documentos verificados, revisados por otra persona y versionados',
    'Análisis satelital real con lectura honesta del proveedor', 'Compuertas de debida diligencia que nadie puede saltarse',
    'Portal del comprador europeo con concesiones revocables', 'Pasaporte de origen con QR, de la finca a la percha', 'Asistente de IA conectado por MCP']},
    voz='Recapitulemos lo que hace diferente a Terra Link. El campo trabaja sin señal desde cualquier teléfono. Cada documento se verifica, lo revisa otra persona y se conserva con sus versiones. '
        'El análisis satelital es real y su lectura es honesta. Las compuertas de la debida diligencia no se saltan. El comprador europeo consulta en la fuente, con acceso revocable. '
        'El pasaporte de origen con código cu erre lleva la historia hasta el consumidor. Y el asistente de inteligencia artificial por eme ce pe ahorra horas de trabajo a toda la cadena.')
esc('cierre', 'portada', titulo='Terra Link · Agrodevec', nota='Agende una sesión en vivo con su propio caso',
    voz='Así trabajamos en Terra Link: con datos completos, documentos aceptados, análisis reales y decisiones de personas responsables, para que cada lote llegue a Europa con una debida diligencia sólida. '
        'Si quiere ver su propio caso, agende una sesión en vivo con nuestro equipo. Gracias por acompañarnos.')

json.dump(E, open('guion.json', 'w'), ensure_ascii=False, indent=1)
print(len(E), 'escenas;', sum(len(e['voz']) for e in E), 'caracteres de narración')
