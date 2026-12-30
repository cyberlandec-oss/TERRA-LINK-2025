from motor import *

HERR = [
    ['quien_soy', 'Cuenta conectada, sus organizaciones, roles y permisos efectivos.', '«¿Con qué cuenta estás conectado y qué puedes ver?»'],
    ['listar_organizaciones', 'Organizaciones de la cuenta (nombre, tipo, estado, roles).', '«¿A qué organizaciones tengo acceso?»'],
    ['panorama_organizacion', 'Vista de conjunto: pendientes, indicadores, expedientes y riesgo por lote.', '«¿Cuál es el panorama de mi organización?»'],
    ['mi_trabajo', 'Tareas pendientes reales de la cuenta, con prioridad y acción.', '«¿Qué tengo pendiente hoy?»'],
    ['listar_lotes', 'Lotes con estado, producto y cantidades.', '«¿Qué lotes de cacao seco tenemos?»'],
    ['ficha_lote', 'Detalle de un lote: origen, procesos, saldo, evidencias, riesgo y expediente.', '«Cuéntame el origen del LOT-2026-00015»'],
    ['listar_expedientes', 'Expedientes de debida diligencia y su preparación.', '«¿Qué expedientes están bloqueados?»'],
    ['brechas_expediente', 'Requisitos de un expediente con estado y guía de resolución.', '«¿Qué le falta al DD-2026-00006 y quién lo resuelve?»'],
    ['simular_preparacion_lote', 'Simulación: qué bloquea al lote y qué seguiría bloqueado si se resolviera algo.', '«Si sube el certificado de uso del suelo, ¿queda listo?»'],
    ['riesgo_lotes', 'Evaluaciones de riesgo vigentes o el detalle de un lote.', '«¿Qué lotes tienen riesgo incompleto?»'],
    ['embarques', 'Embarques y su preflight antes de despachar.', '«¿Qué falta para despachar el EMB-2026-00001?»'],
    ['indicadores', 'Indicadores con denominador y cobertura.', '«¿Qué % de kilos tiene origen identificado este mes?»'],
    ['parcelas', 'Parcelas por código, superficie y si tienen ubicación (sin coordenadas).', '«¿Qué parcelas no tienen ubicación?»'],
    ['resumen_productores', 'Totales agregados de productores (sin identidad).', '«¿Cuántos productores activos tenemos?»'],
]


def generar():
    parte('V', 'El conector MCP: Terra Link en un asistente de IA',
          'Cómo descargar el conector desde la página web oficial de AGRODEVEC, crear el token, instalarlo en Claude Desktop, consultar y revocar.')
    cap('21', 'Conector MCP para Claude Desktop', 'Cuenta del ejemplo: Diana Ponce (Responsable EUDR). Cualquier rol puede usarlo: ve solo lo que su rol ve.', rol='Todos los roles')
    sec('21.1', 'Qué es y qué no es')
    lista(['Un archivo (**terra-link.mcpb**, versión 0.2.0, unos 275 KB) que se instala en **Claude Desktop** y le permite consultar Terra Link conversando. MCP (Model Context Protocol) es un estándar abierto para conectar asistentes de IA con aplicaciones.',
           '**Solo lectura:** no puede crear, cambiar ni borrar nada, ni descargar archivos.',
           'Usa un **token personal** de la cuenta: ve exactamente lo que ese rol ve, y se revoca cuando se quiera.',
           '**Datos minimizados:** códigos en lugar de nombres, sin documentos de identidad, contactos ni geometrías exactas, porque lo consultado sale hacia el proveedor de IA.',
           'El asistente ayuda a encontrar y resumir; **no decide**: revisiones y aprobaciones siguen siendo de personas.'])
    sec('21.2', 'Paso 1 · Descargar el conector desde la web oficial')
    img('c13-web.jpg', 'Página de inicio del sitio de AGRODEVEC: el anuncio «Conecte Claude o ChatGPT a su trazabilidad · descargue el conector» lleva a «Nuevo en Terra Link».', 0.5625)
    img('c13-descarga.jpg', 'Recuadro «Conector de Terra Link para Claude Desktop»: versión, tamaño, 14 consultas de solo lectura, huella SHA-256 y botón «Descargar conector (.mcpb)».', 0.5625)
    pasos(['Abra la página web oficial de Terra Link (AGRODEVEC).', 'Pulse el anuncio superior **«Conecte Claude o ChatGPT a su trazabilidad · descargue el conector»**, o baje hasta **Nuevo en Terra Link**.',
           'En el recuadro del conector pulse **Descargar conector (.mcpb)**. Se descarga **terra-link.mcpb**.',
           'Opcional (equipo técnico): compare la **huella SHA-256** mostrada con la del archivo para confirmar que es el original.'])
    nota('info', 'También desde la plataforma', 'En **Mi cuenta → Acceso para asistentes de IA → Descargar extensión (.mcpb)** está el mismo archivo, con su huella.')
    sec('21.3', 'Paso 2 · Crear el token de solo lectura')
    img('c13-token.jpg', 'Mi cuenta → Acceso para asistentes de IA: nombre del token, vigencia y «Crear token de solo lectura». El token se muestra una sola vez.', 0.5625)
    campos([
        ['Nombre del token', 'Para qué y dónde se usará, para reconocerlo después.', 'Asistente de la oficina', 'Sí'],
        ['Vigencia', '7, 30 o 90 días. Elija la menor que sirva.', '30 días', 'Sí'],
    ])
    nota('alerta', 'El token es como una contraseña', 'Se muestra **una sola vez**: cópielo en ese momento. Nunca lo envíe por correo ni lo pegue en un chat. Si cree que alguien lo vio, revóquelo.')
    sec('21.4', 'Paso 3 · Instalar en Claude Desktop')
    pasos(['Haga doble clic en **terra-link.mcpb** (o arrástrelo a Claude Desktop → Configuración → Extensiones).', 'Pulse **Instalar**.',
           'Pegue el **token** cuando lo pida y revise que la **dirección de Terra Link** sea la de su organización.', 'Abra una conversación nueva: Claude ya puede consultar Terra Link.'])
    sec('21.5', 'Paso 4 · Consultar')
    img('mcp-chat.png', 'Respuesta real del conector (panorama_organizacion) con los datos de la Cooperativa Río Verde y el aviso de minimización.', 0.5625)
    tabla(['Consulta (herramienta)', 'Qué devuelve', 'Pregunta de ejemplo'], HERR, ['24%', '42%', '34%'])
    sec('21.6', 'Revocar')
    img('c13-revocar.jpg', 'Lista de tokens con prefijo, estado, vencimiento y último uso; «Revocar» corta el acceso.', 0.5625)
    p('En **Mi cuenta** pulse **Revocar** junto al token. Desde ese momento el conector deja de funcionar con ese token. La lista muestra prefijo, estado, vencimiento y último uso de cada uno.')
    venta('«Su gerente puede preguntarle al asistente "¿qué lotes no están listos y por qué?" y obtener la respuesta con los datos reales, sin poder tocar nada y sin exponer datos personales.»')

    # ── PARTE VI
    parte('VI', 'Guía comercial', 'Preguntas frecuentes, objeciones, catálogo maestro de documentos, guion de demostración y glosario.')
    cap('22', 'Preguntas frecuentes de los clientes')
    faq = [
        ('¿Terra Link certifica que mi cacao cumple el EUDR?', 'No. Terra Link prepara y ordena la evidencia (origen, geolocalización, satélite, legalidad, documentos, riesgo) en un expediente con compuertas. La conformidad la decide el operador con revisión humana; ninguna plataforma puede «certificar EUDR».'),
        ('¿Terra Link presenta la declaración (DDS) en TRACES?', 'No. La DDS la presenta el operador europeo (normalmente el importador). Terra Link le entrega el paquete y el GeoJSON que necesita (capítulos 12.9 y 17.2).'),
        ('¿Qué significa «Lista» (READY)?', 'Que la preparación interna pasó todas las compuertas. No es una DDS ni una aprobación oficial.'),
        ('¿Mis productores necesitan internet en la finca?', 'No. Registran ubicación, contorno y documentos sin señal; se guarda cifrado en el teléfono y se envía al volver la conexión (capítulo 11).'),
        ('¿Hay que instalar una aplicación?', 'No. Se usa desde el navegador; en el teléfono se puede añadir a la pantalla de inicio como una aplicación web.'),
        ('¿Basta con un punto GPS por parcela?', 'El EUDR exige polígono para parcelas de más de 4 ha; para menores admite un punto. Terra Link permite ambos y el perfil técnico de geolocalización lo evalúa (capítulo 10.3).'),
        ('¿Puedo cargar las parcelas que ya tengo medidas?', 'Sí: GeoJSON, GeoPackage, Shapefile ZIP, KML/KMZ, CSV o Excel, hasta 20 MB y 5.000 filas por capa (capítulo 8.9).'),
        ('¿Qué satélite usan?', 'Whisp, de la iniciativa Open Foris de la FAO, que combina varios mapas de cobertura forestal. Se guarda la respuesta original y la cobertura se muestra tal cual («sin dato» si no cubre).'),
        ('¿El satélite decide si mi parcela está bien?', 'No. Es un dato del proveedor; una persona distinta de quien lo pidió evalúa si la evidencia es suficiente (capítulo 12.4).'),
        ('¿Qué pasa si un productor no tiene título de propiedad?', 'Se aporta lo que exista (escritura, certificado de posesión de la autoridad agraria, declaración juramentada) y la revisión legal lo registra. Si falta, queda «pendiente»: no se inventa.'),
        ('¿Qué documentos necesito?', 'Vea el catálogo maestro (capítulo 24). La lista exacta la define la lista legal de la organización y lo que pide su comprador.'),
        ('¿Puedo corregir un error?', 'Sí, siempre con un registro nuevo: versión nueva del documento, nueva versión de geometría, corrección de recepción con motivo. Lo anterior se conserva.'),
        ('¿Mi comprador verá mis datos internos?', 'No. Solo ve lo que usted le concede: un lote, un embarque o una instantánea, con vencimiento y revocable, sin identidad de productores ni geometrías (capítulo 8.6).'),
        ('¿AGRODEVEC puede ver mis datos?', 'No por defecto. La administración solo ve datos básicos de la organización; para ver incluso los miembros necesita su aprobación por máximo 15 minutos, auditada (capítulo 7.5).'),
        ('¿Qué pasa si alguien deja la cooperativa?', 'El administrador lo desactiva en Miembros; su historial se conserva.'),
        ('¿Cómo evito que el mismo cacao se venda dos veces?', 'Reservas y despachos son atómicos y el inventario bloquea saldos negativos y doble consumo (capítulos 15 y 16).'),
        ('¿Cómo se controla la merma en fermentación y secado?', 'Cada proceso exige salida + pérdida = entrada y, en secado, humedad final con método de medición (capítulo 15.2).'),
        ('¿Puedo conectar Terra Link a mi ERP?', 'Sí, por webhooks https a los eventos que elija (capítulo 8.10).'),
        ('¿Se conecta con GUIA/Agrocalidad?', 'No hay conexión directa: se intercambian archivos bajo un acuerdo verificado por la plataforma (capítulo 8.8).'),
        ('¿Funciona en inglés?', 'La interfaz está en español e inglés; la página del consumidor en español, inglés y alemán.'),
        ('¿Mis documentos están seguros?', 'Son privados, se analizan con antivirus, se guardan con huella digital y versiones; los datos personales solo los ven roles autorizados; las fotos pierden sus metadatos.'),
        ('¿Puedo probarlo con mis datos?', 'Sí: una demo de autoservicio de 3 a 5 días con su propia organización, otorgada tras el diagnóstico en la web (capítulo 7.7).'),
        ('¿Qué es el QR del empaque?', 'Un pasaporte de origen público, aprobado por la exportadora y el comprador, sin datos personales (capítulo 17.3).'),
        ('¿El asistente de IA puede cambiar mis datos?', 'No. El conector MCP es de solo lectura y con datos minimizados (capítulo 21).'),
        ('¿Qué pasa con mis datos si dejo de usar Terra Link?', 'Consulte las condiciones contractuales vigentes con la dirección comercial; en las demos, al terminar la retención se borran los datos de contacto.'),
        ('¿Cuánto cuesta?', 'Este manual no incluye precios. Use la lista de precios vigente de la dirección comercial.'),
    ]
    tabla(['Pregunta', 'Respuesta sugerida'], [[q, a] for q, a in faq], ['32%', '68%'])

    cap('23', 'Objeciones frecuentes y cómo responder')
    tabla(['Objeción', 'Respuesta'], [
        ['«Ya tengo todo en Excel.»', 'El Excel no prueba quién cambió qué ni cuándo, no une el kilo con la parcela ni bloquea el doble consumo. Terra Link importa sus parcelas desde Excel y desde ahí conserva el historial completo.'],
        ['«Mis productores no saben usar tecnología.»', 'La productora solo ve su finca y unos pocos botones; la técnica puede hacer el registro por ella. Funciona sin señal y desde el navegador.'],
        ['«El EUDR se va a postergar otra vez.»', 'Aunque cambien las fechas, los compradores europeos ya piden origen y polígonos. Ordenar la evidencia hoy protege el precio y el acceso al mercado.'],
        ['«Mi comprador ya me da su propia plataforma.»', 'Terra Link es suya, no del comprador: comparte con cada comprador solo lo necesario, por concesión revocable, y no depende de uno solo.'],
        ['«¿Y si el satélite marca deforestación por error?»', 'El resultado es del proveedor y una persona evalúa su suficiencia; si hay señal desfavorable, puede respaldarse con visita de campo, acta y fotos, todo documentado.'],
        ['«Es caro georreferenciar todas las parcelas.»', 'El teléfono de la técnica o de la propia productora basta para el punto o el contorno caminado; el presupuesto de preparación ayuda a planificarlo.'],
        ['«No quiero que vean mis datos.»', 'Ni AGRODEVEC ni sus compradores ven sus datos sin su autorización explícita, acotada y auditada.'],
    ], ['30%', '70%'])

    cap('24', 'Catálogo maestro de documentos')
    p('Todos los tipos de documento que maneja la plataforma, quién los emite, quién los sube y quién los revisa. **Orientativo**: confirme los requisitos vigentes con cada entidad y con el comprador.')
    docs([
        ['Cédula o pasaporte del productor', 'Registro Civil', 'Supervisor / técnico', 'Responsable EUDR', 'Vence'],
        ['RUC del productor (RIMPE)', 'SRI (portal en línea)', 'Supervisor', 'Responsable EUDR', 'No vence'],
        ['Declaración juramentada del productor', 'Notaría', 'Supervisor', 'Responsable EUDR', 'No vence'],
        ['Tenencia de la tierra', 'Registro de la Propiedad del cantón; posesión: autoridad agraria', 'Técnica de campo', 'Responsable EUDR', 'No vence'],
        ['Permiso o registro ambiental (MAATE)', 'SUIA del Ministerio del Ambiente', 'Técnica de campo', 'Responsable EUDR', 'Según registro'],
        ['Soporte ambiental (uso del suelo, intersección)', 'GAD municipal; MAATE', 'Técnica de campo', 'Responsable EUDR', 'Según certificado'],
        ['Soporte laboral', 'Declaración de trabajo familiar; contratos e IESS', 'Técnica de campo', 'Responsable EUDR', 'Según caso'],
        ['Derechos de terceros o comunidades', 'Certificado de no afectación, actas comunitarias', 'Técnica de campo', 'Responsable EUDR', 'Según certificado'],
        ['Evidencia del recorrido de campo / fotografía', 'La técnica en la visita', 'Técnica / productora', 'Responsable EUDR', 'No vence'],
        ['Certificado BPA u orgánico / certificación voluntaria', 'Agrocalidad o certificadora', 'Supervisor / técnica', 'Responsable EUDR', 'Vence'],
        ['Soporte de entrega (guía de remisión, liquidación de compra, nota)', 'SRI (comprobantes electrónicos); acopio', 'Recepción / administración', 'Responsable EUDR', 'No vence'],
        ['RUC de la organización', 'SRI', 'Administrador', 'Responsable EUDR', 'Actualizar'],
        ['Registro SURO', 'MAG', 'Administrador', 'Responsable EUDR', 'Según registro'],
        ['Registro de operador en Agrocalidad', 'Agrocalidad', 'Administrador', 'Responsable EUDR', 'Según registro'],
        ['Cumplimiento de obligaciones patronales', 'IESS', 'Administrador', 'Responsable EUDR', 'Corta'],
        ['Cumplimiento tributario', 'SRI', 'Administrador', 'Responsable EUDR', 'Corta'],
        ['Certificado fitosanitario', 'Agrocalidad', 'Exportación', 'Responsable EUDR / comprador', 'Por embarque'],
        ['Declaración aduanera de exportación (DAE)', 'SENAE / ECUAPASS', 'Exportación o agente', 'Aduana', 'Por embarque'],
        ['Factura comercial', 'SRI (comprobante electrónico)', 'Exportación', 'Comprador', 'Por embarque'],
        ['Lista de empaque', 'Exportador', 'Exportación', 'Comprador', 'Por embarque'],
        ['Documento de transporte', 'Naviera o aerolínea', 'Exportación', 'Comprador', 'Por embarque'],
        ['Certificado de origen', 'Entidad autorizada', 'Exportación', 'Comprador', 'Por embarque'],
        ['Certificado de calidad del embarque', 'Laboratorio', 'Exportación', 'Comprador', 'Por embarque'],
        ['Otro soporte de exportación', 'Según el caso', 'Exportación', 'Comprador', 'Según caso'],
    ], 'Tipos de documento de Terra Link')

    cap('25', 'Guion de una demostración en vivo (30 minutos)')
    tabla(['Min.', 'Qué mostrar', 'Con qué cuenta', 'Mensaje clave'], [
        ['0–3', 'El problema: qué pide el comprador europeo; la cadena y los roles (capítulo 2).', '—', 'Cada eslabón deja su parte con evidencia.'],
        ['3–7', 'Productora DEMO-RV-012: ficha, documentos con versiones, técnico asignado.', 'Luis Mera', 'Nada se borra; cada corrección queda.'],
        ['7–11', 'Parcela DEMO-PAR-012: polígono, país, documentos de la tierra. «Mi finca» de Ana en el teléfono, sin señal.', 'Rosa Cedeño · Ana Vélez', 'Funciona en la finca, sin internet.'],
        ['11–16', 'Revisión de documentos, análisis satelital, suficiencia por otra persona, revisión legal con pendiente.', 'Diana Ponce · Carmen', 'Cuatro ojos; lo desconocido no se inventa.'],
        ['16–20', 'Entrega ENT-2026-00017 con soportes, recepción, calidad; lote → fermentación → secado.', 'Carmen · Kevin · Diana P.', 'Cada kilo cuadra (balance de masa).'],
        ['20–24', 'Expediente DD-2026-00006 bloqueado y DD-2026-00003 que completó el camino; embarque despachado.', 'Diana Ponce', 'Compuertas que no se saltan; READY ≠ DDS.'],
        ['24–27', 'Comprador: compartido, paquete, pasaporte QR y página del consumidor.', 'Lukas Weber', 'Acceso acotado y revocable; valor para la marca.'],
        ['27–30', 'Conector MCP (pregunta en vivo), auditoría, próximos pasos (demo propia).', 'Diana · Silvia', 'Todo deja huella; pruébelo con su organización.'],
    ], ['8%', '44%', '20%', '28%'])
    nota('venta', 'Consejo', 'Tenga abiertas las cuentas en ventanas privadas distintas antes de empezar. Si el cliente es una exportadora, empiece por el embarque y vaya hacia atrás; si es una cooperativa, empiece por la productora. El video didáctico de 48 minutos cubre el mismo recorrido y puede enviarse después de la reunión.')

    cap('26', 'Glosario')
    tabla(['Término', 'Significado'], [
        ['EUDR', 'Reglamento (UE) 2023/1115 sobre productos libres de deforestación.'],
        ['DDS', 'Declaración de diligencia debida que presenta el operador en el sistema de la UE (TRACES).'],
        ['TRACES', 'Sistema de información de la Unión Europea donde se presenta la DDS.'],
        ['Debida diligencia (DD)', 'Proceso de recopilar información, evaluar y mitigar el riesgo antes de comercializar.'],
        ['Expediente', 'Caso de debida diligencia de un lote en Terra Link.'],
        ['Instantánea', 'Fotografía congelada del expediente en un momento, evaluada por compuertas.'],
        ['Compuerta', 'Requisito que debe cumplirse para que el expediente quede listo (origen, geolocalización, satélite, legalidad, documentos, riesgo).'],
        ['READY / Lista', 'Preparación interna completa. No es una DDS.'],
        ['EXPORTED / Exportada', 'El paquete se descargó. No es una presentación oficial.'],
        ['Desactualizada (STALE)', 'Expediente cuyas reglas o datos cambiaron después de la instantánea.'],
        ['Paquete de diligencia', 'Archivo con GeoJSON de parcelas, índice de evidencias y huella de la instantánea.'],
        ['GeoJSON', 'Formato estándar de geometrías (puntos y polígonos) que pide TRACES.'],
        ['Polígono', 'Contorno de la parcela con sus vértices; exigido en parcelas de más de 4 ha.'],
        ['Perfil técnico de geolocalización', 'Reglas con que se evalúa la geometría (por ejemplo EUDR_GEO_V1).'],
        ['Whisp', 'Herramienta de análisis de riesgo de deforestación de Open Foris (FAO).'],
        ['Suficiencia', 'Decisión humana de si la evidencia satelital basta para el criterio.'],
        ['Perfil jurídico / lista legal', 'Requisitos legales que se revisan en cada parcela.'],
        ['Mitigación', 'Acción con responsable, plazo y criterio para resolver un hallazgo de riesgo.'],
        ['Concesión', 'Permiso de lectura de un recurso para una cuenta externa, con vencimiento y revocable.'],
        ['Traspaso', 'Movimiento de custodia física de un lote entre organizaciones vinculadas.'],
        ['Lote', 'Cantidad de cacao agrupada, centro de la trazabilidad.'],
        ['Balance de masa', 'Salida + pérdida = entrada en cada proceso.'],
        ['Pasaporte de origen', 'Página pública con QR para el consumidor.'],
        ['MCP', 'Model Context Protocol: estándar para conectar asistentes de IA con aplicaciones.'],
        ['Token personal', 'Credencial de solo lectura para el conector MCP; revocable.'],
        ['RIMPE', 'Régimen simplificado del SRI para emprendedores y negocios populares (reemplazó al RISE).'],
        ['SUIA', 'Sistema Único de Información Ambiental del MAATE.'],
        ['GAD', 'Gobierno Autónomo Descentralizado (municipio).'],
        ['DAE', 'Declaración aduanera de exportación (SENAE/ECUAPASS).'],
        ['Superusuario', 'Administración de la plataforma; no opera dentro de las organizaciones.'],
    ], ['26%', '74%'])

    cap('27', 'Lo que Terra Link no hace (resumen para no prometer de más)')
    lista(['No presenta la DDS ante la Unión Europea: la presenta el operador en TRACES.',
           'No certifica cumplimiento del EUDR ni de la legislación ecuatoriana: prepara y ordena la evidencia.',
           'No decide con el satélite ni con la IA: decide una persona autorizada, con evidencia.',
           'No inventa datos faltantes: los muestra como desconocidos.',
           'No se conecta directamente con GUIA/Agrocalidad, SRI ni otras entidades: los documentos se aportan como archivos.',
           'No convierte unidades (quintales, libras) sin factores adoptados.',
           'Las instituciones y documentos citados son orientativos: confirme los requisitos vigentes con cada entidad.'])
