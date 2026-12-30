from motor import *
import json

ROLES = json.load(open(SCR + 'roles.json'))['r']


def generar():
    # ───────────────────────── PARTE I ─────────────────────────
    parte('I', 'Conocer Terra Link', 'Qué es, para quién es, cómo está organizada la cadena, quién es quién en la demostración '
          'y las reglas que se repiten en cada pantalla. Léala primero: es la base para responder cualquier pregunta.')

    cap('1', 'Qué es Terra Link y qué problema resuelve',
        'Terra Link es la plataforma de AGRODEVEC para la trazabilidad del cacao del Ecuador y la preparación de la debida '
        'diligencia que exige el Reglamento europeo contra la deforestación (EUDR, Reglamento UE 2023/1115).')
    p('Desde el 30 de diciembre de 2025 (grandes y medianas empresas) y el 30 de junio de 2026 (micro y pequeñas), '
      'el cacao que entra a la Unión Europea debe venir acompañado de una **declaración de diligencia debida (DDS)** que '
      'presenta el operador europeo. Para poder presentarla, el importador necesita saber de qué parcelas exactas salió '
      'el cacao, que esas parcelas no se deforestaron después del 31 de diciembre de 2020 y que se produjeron conforme a la '
      'legislación del país. Esa información nace en el Ecuador, en manos de productores, cooperativas, acopiadores y '
      'exportadores. Terra Link es el lugar donde cada uno deja registrada su parte, con su evidencia.')
    nota('limite', 'Fechas regulatorias', 'Las fechas de aplicación del EUDR han sido modificadas por la Unión Europea más de una vez. '
         'Antes de citarlas a un cliente, confirme las vigentes en la fuente oficial de la Comisión Europea.')
    sec('1.1', 'Lo que hace la plataforma, en cuatro frases')
    lista(['**Registra el origen:** quién es el productor, cuál es su finca y dónde está exactamente su parcela, dibujada en el mapa con su contorno.',
           '**Guarda la evidencia:** cédula, RUC, título de propiedad, registro ambiental, soportes laborales, guías de remisión, documentos de exportación… cada uno con su versión, su vigencia y quién lo revisó.',
           '**Sigue el cacao paso a paso:** entrega, recepción y pesaje, calidad, lote, fermentación, secado, inventario y embarque, sin perder el vínculo con la parcela.',
           '**Prepara la debida diligencia:** análisis satelital, revisión legal, evaluación de riesgo, mitigaciones y un expediente con compuertas que no se saltan, del que sale el paquete para el importador.'])
    sec('1.2', 'Para quién es')
    tabla(['Tipo de cliente', 'Qué gana con Terra Link'], [
        ['Cooperativa o asociación de productores', 'Ordena a sus socios, sus fincas y sus documentos; demuestra a sus compradores que su cacao tiene origen verificable y conserva el valor de su producto en el mercado europeo.'],
        ['Centro de acopio', 'Registra cada entrega con su origen, su peso real y su calidad; evita mezclar cacao con y sin origen y deja trazado cada kilo.'],
        ['Exportadora', 'Arma lotes con origen completo, controla el balance de masa en fermentación y secado, reserva y despacha sin doble consumo y entrega al importador un paquete de diligencia ordenado.'],
        ['Importador / comprador europeo', 'Recibe, con acceso controlado y revocable, el paquete y el GeoJSON que necesita para presentar su DDS en TRACES, y puede publicar un pasaporte de origen con QR para el consumidor.'],
        ['Procesador, industria o retail', 'Los mismos módulos según su lugar en la cadena: recepción, transformación, inventario y concesiones.'],
    ], ['30%', '70%'])
    sec('1.3', 'Ventajas diferenciadoras (argumentario)')
    tabla(['Ventaja', 'Qué la hace distinta', 'Dónde se ve en la demo'], [
        ['Trabajo sin señal en el campo', 'La productora o la técnica registran ubicación, contorno, documentos y entregas sin conexión; queda cifrado en el teléfono y se envía solo cuando vuelve la señal, con resolución visible de conflictos.', 'Capítulo 11 (productora en su teléfono)'],
        ['Polígono real, no solo un punto', 'GPS del teléfono, caminar las esquinas (vértices), escribir coordenadas, dibujar en el mapa o importar GeoJSON, KML, Shapefile, GeoPackage, CSV o Excel. Cada geometría queda versionada con su procedencia.', 'Capítulos 10, 11 y 8.9'],
        ['Satélite con dos fuentes y sin «cubierto» inventado', 'Análisis real con Whisp (iniciativa Open Foris, FAO); si una fuente no cubre la zona se muestra «sin dato», no «sin bosque». La suficiencia la decide una persona distinta de quien pidió el análisis.', 'Capítulo 12.3–12.4'],
        ['Nada se borra', 'Cada corrección crea una versión nueva y la anterior se conserva: documentos, geometrías, recepciones, evaluaciones y expedientes.', 'Capítulo 9.3'],
        ['Cuatro ojos en cada aprobación', 'Quien sube un documento o pide un análisis no puede aprobarlo. La plataforma lo impide.', 'Capítulos 12.2 y 12.4'],
        ['Compuertas que no se saltan', 'El expediente se evalúa por compuertas (origen, geolocalización, satélite, legalidad, documentos, riesgo); con un hueco, el paquete no se genera.', 'Capítulo 12.8'],
        ['Balance de masa y sin doble consumo', 'Fermentación y secado exigen que salida + pérdida = entrada; reservas y despachos son atómicos: no hay saldo negativo ni cacao vendido dos veces.', 'Capítulos 15 y 16'],
        ['Comprador con acceso acotado', 'Concesiones por recurso, con vencimiento y revocables; el comprador nunca ve la cooperativa por dentro ni datos personales.', 'Capítulo 17'],
        ['Pasaporte de origen con QR', 'Página pública multilingüe (ES/EN/DE) para el consumidor, con doble autorización exportadora-comprador y sin datos personales.', 'Capítulo 17.3'],
        ['Asistente de IA conectado (MCP)', 'Consultas en lenguaje natural desde Claude Desktop, de solo lectura y con datos minimizados.', 'Parte V'],
        ['Honestidad regulatoria', 'La plataforma nunca dice «cumple EUDR»: distingue preparación interna, paquete exportado y DDS presentada por el operador.', 'Toda la plataforma'],
    ], ['22%', '50%', '28%'])
    venta(['Empiece por el dolor del cliente: «su comprador europeo le va a pedir parcelas, polígonos y documentos de cada lote». '
           'Luego muestre que Terra Link no le pide cambiar su forma de trabajar: cada persona hace su parte, desde su rol, y el expediente se arma solo con lo que ya registraron.',
           'Nunca prometa «cumplimiento EUDR garantizado». Diga: «Terra Link prepara y ordena la evidencia para que su equipo y su comprador decidan con fundamento».'])

    cap('2', 'La cadena del cacao, eslabón por eslabón')
    p('Toda la plataforma sigue el camino físico del cacao. Cada organización es un eslabón y cada persona tiene un rol dentro de su organización. '
      'Una misma persona puede pertenecer a dos organizaciones (por ejemplo, un operador de recepción que trabaja para la cooperativa y para el acopio).')
    tabla(['#', 'Eslabón', 'Qué hace', 'Organización en la demo', 'Roles típicos'], [
        ['1', 'Productor', 'Cultiva el cacao en su parcela y lo entrega.', 'Socios de DEMO · Cooperativa Río Verde (Ana Vélez, Gloria Bailón)', 'Productor'],
        ['2', 'Cooperativa / asociación', 'Registra a sus socios, sus fincas, sus documentos; revisa la evidencia; en la demo también exporta.', 'DEMO · Cooperativa Río Verde', 'Administrador, Supervisor, Técnico de campo, Responsable EUDR, Auditor'],
        ['3', 'Centro de acopio', 'Recibe, pesa, mide humedad y controla la calidad.', 'DEMO · Acopio San Isidro', 'Administrador, Operador de recepción, Operador de calidad'],
        ['4', 'Exportadora', 'Arma lotes, fermenta, seca, prepara el expediente y embarca.', 'DEMO · Exportadora Pacífico', 'Administrador, Responsable de trazabilidad, Responsable EUDR, Responsable de exportación, Auditor'],
        ['5', 'Importador europeo', 'Compra, recibe el paquete de diligencia y presenta la DDS en TRACES.', 'DEMO · Chocolates Europa (importador UE)', 'Administrador, Comprador'],
        ['6', 'Consumidor', 'Escanea el QR del empaque y ve el origen.', '— (página pública, sin cuenta)', '—'],
    ], ['4%', '15%', '31%', '27%', '23%'])
    nota('info', 'Y por encima de todos: la administración de la plataforma', 'El **superusuario** (cuenta «Revisión Plataforma») no pertenece a ningún eslabón. '
         'Crea las organizaciones, incorpora a su primer administrador, mantiene los catálogos comunes y vigila el servicio. '
         'Por diseño **no ve la operación** de ninguna organización. Se explica en detalle en la Parte II.')

    cap('3', 'Organizaciones y personas de la demostración',
        'Estas son las cuentas de demostración que existen hoy. Todas las personas y los datos son ficticios. Use esta tabla para elegir con quién entrar según lo que quiera mostrar.')
    nota('alerta', 'Contraseñas', 'Las contraseñas de estas cuentas **no** están en este manual. Están en el archivo interno de credenciales, '
         'que custodia el responsable técnico. Nunca las comparta con un cliente ni las escriba en un correo: para una prueba del cliente se crea una demo propia (capítulo 7.7).')
    tabla(['Persona', 'Rol', 'Organización · eslabón', 'Correo de acceso', 'Úsela para mostrar'], [
        ['Revisión Plataforma', 'Superusuario (SUPER_ADMIN)', 'Plataforma (ninguna)', 'superadmin.revision@demo.terralink.local', 'Alta de organizaciones, usuarios, catálogos y observabilidad'],
        ['Carmen Zambrano', 'Administradora de organización', 'Cooperativa Río Verde · cooperativa', 'admin.cooperativa@demo.terralink.local', 'Miembros y roles, configuración, lotes, procesos, embarques, concesiones'],
        ['Luis Mera', 'Supervisor', 'Cooperativa Río Verde · cooperativa', 'supervisor.cooperativa@demo.terralink.local', 'Registro de productores y sus documentos'],
        ['Rosa Cedeño', 'Técnica de campo', 'Cooperativa Río Verde · cooperativa', 'tecnico1.cooperativa@demo.terralink.local', 'Parcelas: ubicación, superficie, documentos de la tierra'],
        ['Jorge Loor', 'Técnico de campo', 'Cooperativa Río Verde · cooperativa', 'tecnico2.cooperativa@demo.terralink.local', 'Segundo técnico (cartera distinta)'],
        ['Ana Vélez', 'Productora', 'Cooperativa Río Verde · productor', 'productor.cooperativa@demo.terralink.local', '«Mi finca» en el teléfono, captura sin señal'],
        ['Diana Ponce', 'Responsable EUDR', 'Cooperativa Río Verde · cooperativa', 'eudr.cooperativa@demo.terralink.local', 'Revisión de documentos, satélite, legalidad, riesgo y expediente'],
        ['Silvia Andrade', 'Auditora', 'Cooperativa Río Verde · cooperativa', 'auditor.cooperativa@demo.terralink.local', 'Auditoría en solo lectura'],
        ['Patricia Intriago', 'Administradora de organización', 'Acopio San Isidro · acopio', 'admin.acopio@demo.terralink.local', 'Configuración del acopio, centros, miembros'],
        ['Kevin Macías', 'Operador de recepción', 'Acopio San Isidro y Cooperativa Río Verde', 'recepcion.acopio@demo.terralink.local', 'Recepción física y pesaje'],
        ['Diana Pinargote', 'Operadora de calidad', 'Acopio San Isidro y Cooperativa Río Verde', 'calidad.acopio@demo.terralink.local', 'Muestras, análisis y decisión de calidad'],
        ['Fernando Alcívar', 'Administrador de organización', 'Exportadora Pacífico · exportador', 'admin.exportadora@demo.terralink.local', 'Traspasos y concesiones de una exportadora'],
        ['Gabriela Moreira', 'Responsable de trazabilidad', 'Exportadora Pacífico · exportador', 'trazabilidad.exportadora@demo.terralink.local', 'Lotes, procesos, traspasos'],
        ['Andrés Vera', 'Responsable EUDR', 'Exportadora Pacífico · exportador', 'eudr.exportadora@demo.terralink.local', 'Diligencia del lado exportador'],
        ['Mónica Bravo', 'Responsable de exportación', 'Exportadora Pacífico · exportador', 'exportacion.exportadora@demo.terralink.local', 'Embarques, documentos de exportación, despacho'],
        ['Ricardo Solórzano', 'Auditor', 'Exportadora Pacífico · exportador', 'auditor.exportadora@demo.terralink.local', 'Auditoría de la exportadora'],
        ['Claire Dubois', 'Administradora de organización', 'Chocolates Europa · importador UE', 'admin.importador@demo.terralink.local', 'Administración del lado europeo'],
        ['Lukas Weber', 'Comprador', 'Chocolates Europa · importador UE', 'comprador.importador@demo.terralink.local', 'Recursos compartidos, paquete y pasaporte QR'],
        ['Esteban Ponce', 'Supervisor / Resp. de trazabilidad', 'Cooperativa Río Verde y Exportadora Pacífico', 'coordinador.multi@demo.terralink.local', 'Una persona en dos organizaciones (selector)'],
    ], ['15%', '17%', '20%', '27%', '21%'])
    sec('3.1', 'Los ejemplos listos para mostrar')
    p('En la Cooperativa Río Verde hay un recorrido completo ya registrado, que coincide con el video didáctico. Úselo como guion:')
    tabla(['Qué', 'Código', 'Dónde se abre'], [
        ['Productora nueva con sus tres documentos (cédula, RUC v2, declaración v2)', 'DEMO-RV-012 · Gloria Bailón (ejemplo)', 'Productores → DEMO-RV-012'],
        ['Parcela con polígono, país, título, registro ambiental, soporte laboral, acta y foto', 'DEMO-PAR-012 · Los Almendros', 'Parcelas → DEMO-PAR-012'],
        ['Entrega con origen, guía de remisión y liquidación de compra vinculadas, recepción de 296 kg y calidad liberada', 'ENT-2026-00017', 'Entregas → ENT-2026-00017'],
        ['Lote en baba → fermentación → secado (balance de masa)', 'LOT-2026-00013 → PRC-2026-00008 → LOT-2026-00015 (113,9 kg, 7 % humedad)', 'Lotes / Procesos'],
        ['Expediente bloqueado por un pendiente legal real (uso del suelo)', 'DD-2026-00006', 'Debida diligencia'],
        ['Expediente que completó el camino (listo, aprobado, despachado; hoy desactualizado)', 'DD-2026-00003', 'Debida diligencia'],
        ['Embarque despachado con comprobaciones congeladas', 'EMB-2026-00003', 'Embarques'],
        ['Pasaporte de origen publicado con QR', 'PAS-2026-00001', 'Pasaportes · /compartido del comprador'],
        ['Mitigación abierta (certificado de uso del suelo), asignada a la administradora', 'LOT-2026-00015', 'Mitigaciones'],
    ], ['46%', '32%', '22%'])

    cap('4', 'Roles y permisos',
        'Cada persona tiene uno o más roles dentro de su organización. El rol decide qué opciones ve en el menú y qué puede hacer. '
        'La autorización se comprueba siempre en el servidor: ocultar un botón no da seguridad, por eso aunque alguien conozca una dirección, no puede hacer lo que su rol no permite.')
    sec('4.1', 'Qué hace cada rol, en una línea')
    tabla(['Rol', 'Para qué sirve', 'Eslabón habitual'], [
        ['Administrador de organización', 'Configura la organización, invita miembros y asigna roles, vincula productores con su cuenta; tiene todas las capacidades operativas de su organización.', 'Todos'],
        ['Supervisor', 'Registra y mantiene productores y parcelas, sube documentos, registra entregas y lotes; ve la identidad de los productores.', 'Cooperativa'],
        ['Técnico de campo', 'Trabaja solo con los productores asignados a él: parcelas, ubicación, documentos y evidencias de campo.', 'Cooperativa'],
        ['Productor', 'Ve «Mi finca»: su registro, sus parcelas, sus documentos y sus entregas; registra la ubicación de su parcela, también sin señal.', 'Productor'],
        ['Operador de recepción', 'Recibe el cacao: confirma la recepción física, pesa, aporta soportes de entrega.', 'Acopio'],
        ['Operador de calidad', 'Registra muestras y resultados y decide liberar o rechazar.', 'Acopio'],
        ['Responsable de trazabilidad', 'Lotes, procesos (fermentación, secado), inventario y traspasos entre organizaciones.', 'Exportadora'],
        ['Responsable EUDR', 'Revisa documentos y evidencias, pide análisis satelital, evalúa riesgo, gestiona mitigaciones y el expediente de debida diligencia.', 'Cooperativa / exportadora'],
        ['Responsable de exportación', 'Embarques, documentos de exportación, reservas y despacho.', 'Exportadora'],
        ['Auditor', 'Consulta todo lo de su organización y la auditoría, sin poder cambiar nada.', 'Todos'],
        ['Comprador', 'No ve la organización por dentro: solo lo que otra organización le concede (paquete, embarque, pasaporte).', 'Importador'],
        ['Superusuario (plataforma)', 'Administra la plataforma; no tiene rol en ninguna organización.', '—'],
    ], ['24%', '58%', '18%'])
    sec('4.2', 'Matriz de capacidades por rol')
    p('Generada directamente del catálogo de permisos de la plataforma (versión vigente). «●» = puede; «○» = solo sobre lo asignado a él o lo propio; vacío = no puede.')
    caps = [
        ('Invitar miembros y asignar roles', ['membership:assign']),
        ('Registrar productores', ['producer:create']),
        ('Ver identidad de productores', ['producer:read_identity']),
        ('Registrar y editar parcelas', ['plot:create', '~plot:create_assigned', '~plot:create_own']),
        ('Subir documentos', ['document:upload']),
        ('Aceptar o rechazar documentos', ['document:review']),
        ('Registrar entregas', ['delivery:create', '~delivery:create_assigned']),
        ('Confirmar recepción física', ['reception:confirm']),
        ('Registrar muestra y resultado de calidad', ['quality:record']),
        ('Decidir calidad (liberar/rechazar)', ['quality:decide']),
        ('Formar lotes', ['lot:create']),
        ('Procesos (fermentación, secado)', ['process:manage']),
        ('Ajustar inventario', ['stock:adjust']),
        ('Solicitar análisis satelital', ['satellite:request']),
        ('Evaluar suficiencia satelital', ['satellite:assess_evidence']),
        ('Evaluar riesgo del lote', ['risk:evaluate']),
        ('Conclusión humana del riesgo', ['risk:conclude']),
        ('Gestionar mitigaciones', ['mitigation:manage']),
        ('Expediente DD y paquete', ['dd:manage']),
        ('Aprobar paquete DD', ['dd:approve_package']),
        ('Embarques y despacho', ['shipment:dispatch']),
        ('Traspasos entre organizaciones', ['transfer:offer']),
        ('Concesiones a cuentas externas', ['grant:manage']),
        ('Pasaportes de origen (QR)', ['passport:manage']),
        ('Consultar auditoría', ['audit:read']),
        ('Reportes', ['report:read']),
    ]
    orden = [('ORG_ADMIN', 'Admin'), ('MANAGER', 'Superv.'), ('FIELD_TECHNICIAN', 'Técnico'), ('PRODUCER', 'Product.'),
             ('RECEPTION_OPERATOR', 'Recep.'), ('QUALITY_OPERATOR', 'Calidad'), ('TRACEABILITY_MANAGER', 'Trazab.'),
             ('EUDR_MANAGER', 'EUDR'), ('EXPORT_MANAGER', 'Export.'), ('AUDITOR', 'Auditor'), ('BUYER', 'Compr.')]
    filas = []
    for nombre, perms in caps:
        f = [nombre]
        for code, _ in orden:
            rp = set(ROLES.get(code, []))
            v = ''
            for x in perms:
                if x.startswith('~'):
                    if x[1:] in rp and not v:
                        v = '○'
                elif x in rp:
                    v = '●'
            f.append(v)
        filas.append(f)
    tabla(['Capacidad'] + [o[1] for o in orden], filas, ['23%'] + ['7%'] * 11, 'matriz')
    nota('info', 'El comprador no tiene permisos internos', 'El rol Comprador no tiene ninguna capacidad dentro de su organización: todo lo que ve llega por **concesión** de otra organización '
         '(capítulo 8.6), por un tiempo limitado y revocable.')
    nota('info', 'Dos reglas que el rol no salta', ['**Separación de funciones:** quien solicitó un análisis satelital no puede evaluar su suficiencia, y quien subió un documento no puede aprobarlo, aunque su rol lo permita.',
         '**Alcance del técnico:** un técnico de campo solo ve los productores y parcelas que le asignaron (capítulo 10.1).'])

    cap('5', 'Las reglas que se repiten en toda la plataforma')
    tabla(['Regla', 'Qué significa en la práctica', 'Cómo explicarlo'], [
        ['Lo desconocido sigue siendo desconocido', 'Si falta un dato, la pantalla dice «falta», «sin dato» o «sin evaluar». Nunca se rellena con supuestos ni se muestra como bueno.', '«La plataforma prefiere mostrarle un hueco antes que un dato inventado: así su comprador confía en lo que sí aparece.»'],
        ['Nada se borra', 'Las correcciones crean una versión nueva relacionada con la original (documentos, geometrías, recepciones, evaluaciones, instantáneas).', '«Si mañana alguien pregunta qué cambió, la historia completa está ahí.»'],
        ['Cuatro ojos', 'Quien aporta no aprueba. La plataforma lo impide con un error claro.', '«Ningún documento se aprueba a sí mismo.»'],
        ['Motivo obligatorio', 'Aceptar, rechazar, desactivar, suspender, vincular, corregir: todo pide un motivo que queda en la auditoría.', '«Cada decisión deja su porqué.»'],
        ['READY y EXPORTED no son una DDS', '«Lista» (READY) es preparación interna; «Exportada» es que el paquete se descargó. La DDS la presenta el operador europeo en TRACES.', '«Terra Link le deja el expediente listo; su importador lo presenta.»'],
        ['Riesgo bajo ≠ cumplimiento', 'Un score, un certificado o un nivel de madurez son ayudas; la conformidad legal la decide una persona con evidencia.', '«Es una brújula, no un sello.»'],
        ['Satélite e IA apoyan, no deciden', 'Los resultados del proveedor satelital y las respuestas del asistente de IA son insumos para una revisión humana.', '«La tecnología acelera; la responsabilidad sigue siendo de su equipo.»'],
        ['Peso y dinero con unidades explícitas', 'Kilogramos con decimales, monedas declaradas; no se convierten quintales ni libras sin factores adoptados.', '«Cada kilo cuadra.»'],
    ], ['20%', '45%', '35%'])

    cap('6', 'Entrar a la plataforma y moverse por ella', 'Lo que ve cualquier persona, sea del rol que sea.')
    sec('6.1', 'Iniciar sesión')
    img('publico-login.png', 'Página de inicio de sesión. Terra Link se usa desde el navegador (computadora o teléfono); no hay que instalar nada.', 0.56)
    pasos(['Abra la dirección de Terra Link que le entregó su organización junto con la invitación.',
           'En **Correo** escriba el correo con el que le invitaron (debe ser exactamente el mismo).',
           'En **Contraseña** escriba la clave que usted creó al aceptar la invitación. Se muestra con puntos; el ícono del ojo la deja ver.',
           'Pulse **Iniciar sesión**.'])
    nota('info', 'Si olvidó la contraseña', 'Nadie en la plataforma puede ver su contraseña. Pida a la administración de su organización una nueva invitación.')
    sec('6.2', 'La primera pantalla: «Mis organizaciones»')
    img('supervisor.cooperativa-00-llegada.png', 'Al entrar, cada persona ve las organizaciones a las que pertenece y su rol en cada una.', 0.4)
    p('Si pertenece a una sola organización, entre a ella con un clic. Si pertenece a varias (como Esteban Ponce o Kevin Macías), '
      'el **selector de organización** de la parte superior izquierda permite cambiar de una a otra en cualquier momento. '
      'Arriba a la derecha aparecen su correo y su rol en la organización activa.')
    sec('6.3', 'El menú lateral')
    p('Está ordenado por etapas del trabajo y **cada persona ve solo las opciones de su rol**:')
    tabla(['Grupo del menú', 'Opciones que puede contener'], [
        ['Inicio', 'Resumen de la organización, Puesta en marcha'],
        ['Origen', 'Productores, Parcelas, Importar parcelas, Captura de campo, Posibles duplicados'],
        ['Operación', 'Entregas, Lotes, Inventario, Embarques, Traspasos, Procesos, Productos, Análisis autorizados'],
        ['Trazabilidad', 'Hitos (CTE), Legalidad y soportes, Documentos, Evidencias, Geolocalización (reglas), Histórico'],
        ['Cumplimiento', 'Riesgo, Mitigaciones, Debida diligencia, Pasaportes de origen, Simulación de preparación'],
        ['Administración', 'Miembros, Perfil jurídico, Centros, Concesiones, Intercambio, Integración, Límites y consumo, Presupuesto, Coste, Reportes, Indicadores, Auditoría'],
        ['General', 'Mis organizaciones, Compartido conmigo, Mi cuenta'],
    ], ['24%', '76%'])
    nota('info', '«Me falta una opción»', 'No es un error de la persona: su rol no la incluye. La administradora de su organización revisa sus roles en Miembros (capítulo 8.1).')
    sec('6.4', '«Mi trabajo»: la bandeja de cada persona')
    img('admin.cooperativa-01-inicio.png', 'Resumen de la organización con «Mi trabajo»: solo tareas que su rol puede completar, con prioridad, plazo y botón de acción.', 0.62)
    p('En el resumen de la organización aparece **Mi trabajo**. Muestra solo las tareas que su rol puede completar, separadas en **cola personal** '
      '(asignadas a usted) y **supervisión** (de su equipo). Cada fila dice la prioridad, la entidad (por ejemplo un lote o una entrega), el responsable, '
      'el plazo y un botón para ir directo a resolverla. La fila desaparece sola cuando el trabajo se completa: aquí no se marca nada «a mano».')
    sec('6.5', 'Mi cuenta')
    img('admin.cooperativa-19-cuenta.png', 'Mi cuenta: idioma, verificación del correo y acceso para asistentes de IA.', 0.62)
    lista(['**Idioma de la interfaz:** español o inglés. El español es la lengua fuente; los documentos originales se conservan tal como se aportaron.',
           '**Verificación del correo:** «Obtener enlace de verificación». Verificar no cambia permisos.',
           '**Acceso para asistentes de IA:** tokens personales de solo lectura para el conector MCP (Parte V).',
           '**Aplicaciones conectadas** e **Identidad corporativa (acceso federado)**: cuando el despliegue los habilita.'])

    # ───────────────────────── PARTE II ─────────────────────────
    parte('II', 'El superusuario: administración de la plataforma',
          'La cuenta que no aparece en el video. Crea las organizaciones de los clientes, incorpora a su primer administrador, '
          'controla las cuentas, mantiene los catálogos comunes (riesgo, perfil jurídico, geolocalización) y vigila el servicio. '
          'Por diseño, no ve la operación de ninguna organización.')
    cap('7', 'Manual del superusuario', 'Cuenta de la demo: «Revisión Plataforma» · superadmin.revision@demo.terralink.local', rol='Superusuario')
    sec('7.1', 'Qué puede y qué no puede hacer')
    img('superadmin.revision-00-llegada.png', 'Al entrar, el superusuario ve el menú «Plataforma». El selector arriba dice «Plataforma (sin organización)».', 0.5)
    tabla(['Puede (permisos de plataforma)', 'No puede (por diseño)'], [
        ['Crear organizaciones y ver la lista completa', 'Ver productores, parcelas, entregas, lotes, documentos o expedientes de una organización'],
        ['Incorporar (invitar) al primer administrador de cada organización', 'Invitar a otros roles: eso lo hace el administrador de la organización'],
        ['Suspender una organización (con motivo)', 'Borrar organizaciones o su historial'],
        ['Desactivar cuentas de usuario (con motivo)', 'Ver correos, roles o datos operativos de los usuarios en la lista'],
        ['Solicitar un acceso acotado y temporal a una organización (lo aprueba su administrador)', 'Entrar a una organización por su cuenta, sin aprobación'],
        ['Gestionar las demos de autoservicio', 'Compartir datos de una demo con cuentas reales'],
        ['Vincular el catálogo de riesgo con un perfil jurídico', 'Adoptar un catálogo en una organización (cada organización decide)'],
        ['Registrar revisiones de perfiles jurídicos', 'Aprobar el contenido jurídico o emitir una conclusión regulatoria'],
        ['Configurar y revisar las reglas de geolocalización', 'Concluir riesgo de un lote'],
        ['Verificar acuerdos de intercambio GUIA/Agrocalidad', 'Verificar su propio canal (lo verifica la plataforma, no la organización)'],
        ['Ver la observabilidad del servicio', 'Ver datos de organizaciones en la observabilidad'],
    ], ['50%', '50%'])
    venta('«La administración de Terra Link no puede mirar sus datos.» Es un argumento fuerte de confianza: para ver incluso la lista de miembros, la plataforma necesita que el administrador del cliente apruebe un acceso de 15 minutos como máximo, y queda registrado.')

    sec('7.2', 'Organizaciones de la plataforma: crear una organización')
    img('superadmin.revision-01-organizaciones.png', 'Organizaciones de la plataforma: nombre, tipo y estado de cada una.', 0.56)
    p('Es la pantalla de inicio del superusuario. La tabla muestra todas las organizaciones con su **tipo** y su **estado** (Activa o Suspendida). '
      'Pulsar el nombre abre la ficha de la organización (7.4). Al final de la página está el formulario **Nueva organización**.')
    img('superadmin.revision-01-organizaciones.png', 'Formulario «Nueva organización», al final de la misma página.', 0.42, y0='fin')
    campos([
        ['Nombre', 'Nombre comercial con el que la organización se reconoce. Aparece en el selector y en todas las pantallas. Use el nombre real del cliente (sin «DEMO»).', 'Cooperativa Río Verde', 'Sí'],
        ['Tipo de organización', 'Su eslabón: Asociación de productores, Cooperativa, Acopiador / centro de acopio, Procesador / industria, Exportador, Importador, Fabricante / retail u Otro. Es un catálogo descriptivo: **no concede permisos** (los permisos vienen de los roles).', 'Cooperativa', 'Sí'],
        ['País (código ISO de 2 letras)', 'Código del país donde opera: EC para Ecuador, DE Alemania, NL Países Bajos, BE Bélgica, etc.', 'EC', 'Sí'],
        ['Correo del administrador inicial', 'Correo de la persona que administrará la organización, **solo si ya tiene cuenta** en Terra Link. Si aún no la tiene, deje el campo vacío, cree la organización y luego invítela desde «Incorporar administrador» (7.3).', 'admin@cliente.com', 'No'],
    ])
    pasos(['Entre como superusuario y abra **Organizaciones (plataforma)**.',
           'Baje hasta **Nueva organización** y llene nombre, tipo y país.',
           'Si el administrador ya tiene cuenta, escriba su correo; si no, déjelo vacío.',
           'Pulse **Crear organización**. La organización aparece en la tabla como **Activa**.',
           'Si no indicó administrador, abra la organización e incorpórelo (7.3).'])
    nota('alerta', 'Errores frecuentes', ['Elegir mal el tipo: no cambia permisos, pero confunde reportes y la lectura de la cadena. Corríjalo antes de que el cliente empiece a operar.',
         'Usar un código de país de 3 letras (ECU): el campo exige 2 letras (EC).'])

    sec('7.3', 'Incorporar al administrador de la organización')
    img('superadmin.revision-10-incorporar-admin.png', 'Incorporar administrador: desde la plataforma solo se puede invitar al rol Administrador de organización.', 0.45)
    p('Desde la ficha de la organización, el menú muestra **Incorporar administrador**. Es la única invitación que puede hacer el superusuario.')
    campos([
        ['Correo', 'Correo personal y de trabajo de quien administrará la organización en el cliente. La invitación es personal: no use correos compartidos tipo info@.', 'patricia@acopio.ec', 'Sí'],
        ['Rol', 'Solo aparece **Administrador de organización**.', 'Administrador de organización', 'Sí'],
    ])
    pasos(['Abra la organización desde Organizaciones (plataforma) → menú **Incorporar administrador**.',
           'Escriba el correo, elija el rol y pulse **Generar enlace de invitación**.',
           'Envíe el enlace a la persona por un canal seguro. Al abrirlo, crea su contraseña y queda como administradora.',
           'En **Invitaciones** verá el estado: Pendiente o **Aceptada**.',
           'A partir de ahí, ese administrador invita a todo su equipo con los roles que correspondan (capítulo 8.1).'])

    sec('7.4', 'La ficha de una organización y su suspensión')
    img('superadmin.revision-08-org-rv.png', 'Vista del superusuario sobre una organización: datos básicos y «Suspender organización». No ve su operación.', 0.5)
    p('El superusuario ve el nombre, el estado, el tipo, el país y la versión de la organización, y sus datos fiscales si el administrador los registró '
      '(la edición corresponde al administrador). Abajo está **Suspender organización**.')
    campos([['Motivo (queda en la auditoría)', 'Explique por qué se suspende: fin de contrato, impago, solicitud del cliente, incidente de seguridad. Sea concreto y verificable.', 'Solicitud escrita del cliente del 15/01, ref. ticket 1234', 'Sí']])
    nota('info', 'Qué hace la suspensión', 'Bloquea nuevas operaciones de **todos** los miembros de la organización. **No borra** información ni historial. '
         'Se puede reactivar desde la misma ficha.')

    sec('7.5', 'Acceso de plataforma: ver los miembros con aprobación del cliente')
    img('superadmin.revision-09-acceso-plataforma.png', 'Solicitud de acceso acotado: motivo, alcance, duración máxima 15 minutos y nueva comprobación de contraseña.', 0.6)
    p('Si soporte necesita revisar los miembros de una organización (por ejemplo, porque el cliente no puede entrar), el superusuario pide un **acceso de plataforma**. '
      'Lo aprueba quien administra la organización, **nunca quien lo solicita**, y queda registrado. Hoy el acceso es solo de lectura de miembros.')
    campos([
        ['Para qué lo necesitas', 'El objetivo en una frase.', 'Revisar por qué la técnica no ve a sus productores', 'Sí'],
        ['Motivo', 'Contexto y referencia del pedido del cliente.', 'Ticket de soporte 1234 abierto por Carmen Zambrano', 'Sí'],
        ['Recursos o ámbito concreto', 'Qué se va a mirar exactamente.', 'Lista de miembros y sus roles', 'Sí'],
        ['Qué podrás hacer', 'Casilla «Ver los miembros de la organización (solo lectura)».', 'Marcada', 'Sí'],
        ['Duración', '5, 10 o 15 minutos. Pida lo mínimo.', '10 minutos', 'Sí'],
        ['Tu contraseña', 'Se vuelve a comprobar para confirmar que es usted.', '—', 'Sí'],
    ])

    sec('7.6', 'Usuarios de la plataforma: desactivar una cuenta')
    img('superadmin.revision-02-usuarios.png', 'Usuarios de la plataforma: nombre, estado y organizaciones. Sin correos ni roles, a propósito.', 0.5)
    p('La lista es mínima a propósito: nombre, estado y organizaciones. **Desactivar** una cuenta cierra sus sesiones al instante, exige un motivo y queda en la auditoría. '
      'Úselo ante una baja de personal que el cliente no pudo procesar, un correo comprometido o una cuenta duplicada. '
      'Para quitar a alguien de una sola organización, lo correcto es que el administrador de esa organización lo desactive en Miembros.')

    sec('7.7', 'Demos de autoservicio')
    img('superadmin.revision-03-demos.png', 'Demos de autoservicio: organizaciones de prueba de 3 a 5 días con datos sintéticos.', 0.42)
    p('Cada demo es una **organización nueva** marcada como demo, con datos de ejemplo sintéticos y fecha de vencimiento. El prospecto entra como administrador de su propia demo. '
      'Las otorga automáticamente el CRM después del diagnóstico del sitio web (de 3 a 5 días) o se crean a mano desde esta pantalla.')
    lista(['Nunca toca una organización real ni comparte datos con cuentas reales; no usa webhooks ni proveedores satelitales.',
           'Al vencer queda en solo lectura; al terminar la retención se cierra y se borran sus datos de contacto.',
           'Se habilita solo en el entorno de demos (en la instalación local de esta captura aparece deshabilitada).'])
    venta('Cuando un prospecto quiera «probar», no le preste una cuenta de la demo interna: pídale que complete el diagnóstico en la web o cree su demo desde aquí. Así prueba con su propia organización, sin ver datos de otros.')

    sec('7.8', 'Catálogo de riesgo y perfil jurídico')
    img('superadmin.revision-04-catalogo-riesgo.png', 'Vinculación del catálogo de riesgo con un perfil jurídico elegible.', 0.6)
    p('El **catálogo de riesgo** es el conjunto de reglas con que se evalúan los lotes. El **perfil jurídico** es la lista de requisitos legales del país. '
      'Este acto crea una **versión nueva** del catálogo que declara una referencia exacta a un perfil jurídico con revisión vigente.')
    lista(['Copia las reglas de una versión base sin cambiarlas; no edita ninguna versión publicada.',
           'No adopta la versión nueva en ninguna organización: cada organización decide adoptarla en su pantalla de Riesgo.',
           'No aprueba el contenido jurídico ni registra una conclusión regulatoria.',
           'Un perfil es **elegible** solo si está publicado, tiene alcance completo y su última revisión es «revisado». Elegible no significa aprobado.'])
    campos([
        ['Perfil jurídico que se referencia', 'Versión exacta del perfil (solo las elegibles).', '9.0.0', 'Sí'],
        ['Versión base del catálogo', 'Versión cuyas reglas se copian.', '1.0.3', 'Sí'],
        ['Versión nueva del catálogo', 'Formato x.y.z; no puede existir ya.', '1.1.0', 'Sí'],
        ['Motivo del acto', 'Por qué se vincula.', 'Actualización del perfil Ecuador tras revisión jurídica', 'Sí'],
        ['Confirmación', 'Casilla «Confirmo que la referencia y la revisión indicadas son las que quiero registrar». Luego **Registrar la vinculación**.', '—', 'Sí'],
    ])
    sec('7.9', 'Revisión de perfiles jurídicos')
    img('superadmin.revision-07-perfil-juridico.png', 'Revisión de perfiles jurídicos: versión exacta, historial y formulario de revisión efectiva.', 0.6)
    p('Registra **quién revisó** una versión exacta del perfil jurídico de plataforma, con qué fundamento y soporte, y el resultado. Conserva lo que declara la persona revisora: '
      'no es una conclusión jurídica del sistema. Lo que escribe se guarda solo en su navegador hasta que registra (borrador local).')
    campos([
        ['Versión', 'Versión exacta del perfil a revisar.', '9.0.0 · Publicado', 'Sí'],
        ['Resultado', 'Revisado (favorable), Objetado o Retirado.', 'Revisado (favorable)', 'Sí'],
        ['Persona revisora', 'Nombre de quien hizo la revisión (por ejemplo, el abogado externo).', 'Ab. María Pérez', 'Sí'],
        ['Cargo o capacidad declarada', 'En qué calidad revisa.', 'Asesora jurídica ambiental', 'Sí'],
        ['Fecha de la revisión', 'Fecha en que se hizo la revisión (no la de hoy si fue antes).', '2026-12-28', 'Sí'],
        ['Fundamento de la decisión', 'Razonamiento resumido.', 'El perfil recoge las normas vigentes de tenencia, ambiente y trabajo', 'Sí'],
        ['Fuentes y soporte', 'Marque las fuentes del perfil o **Añadir una cita**. Una revisión favorable exige al menos una.', 'Fuente normativa del perfil', 'Sí'],
        ['Confirmación', '«Entiendo que se registra una revisión efectiva e inmutable, no un borrador» → **Registrar revisión efectiva**.', '—', 'Sí'],
    ])
    nota('alerta', 'Inmutable', 'Una revisión registrada no se edita: una posterior la sustituye pero no la reescribe. Tiene consecuencias técnicas: elegibilidad del perfil, vigencia de las vinculaciones y obsolescencia de instantáneas de expedientes.')
    sec('7.10', 'Reglas de geolocalización')
    img('superadmin.revision-05-geolocalizacion.png', 'Reglas de geolocalización: versión de la configuración, perfil técnico, reglas activas e historial de revisiones.', 0.6)
    p('Define con qué **perfil técnico** se evalúa la geometría de las parcelas (por ejemplo, EUDR_GEO_V1) y registra la revisión de cada versión de la configuración, '
      'con las organizaciones a las que se declara aplicable. Las reglas candidatas no se aplican; nada se registra hasta confirmar.')
    campos([
        ['Resultado', 'Revisada (favorable), Objetada o Retirada.', 'Revisada (favorable)', 'Sí'],
        ['Persona revisora / Cargo', 'Quién revisa y en qué calidad.', 'Ing. geomático externo', 'Sí'],
        ['Fecha de la revisión', 'Fecha real de la revisión.', '2026-12-28', 'Sí'],
        ['Fundamento de la decisión', 'Por qué la configuración es adecuada.', 'Tolerancias acordes a GPS de teléfono en finca', 'Sí'],
        ['Operación y condiciones', 'A qué operación se refiere la aplicabilidad.', 'Cacao en Manabí y Esmeraldas', 'Sí'],
        ['Organizaciones a las que se declara aplicable', 'Marque una por una. **Ninguna marcada = no aplicable a ninguna**; no hay «todas» por defecto.', 'Cooperativa Río Verde', 'Sí'],
    ])
    sec('7.11', 'Observabilidad')
    img('superadmin.revision-06-observabilidad.png', 'Observabilidad: dependencias, código desplegado y trazas recientes del servicio.', 0.6)
    p('Muestra el estado del **servicio**, no los datos de ninguna organización: dependencias (base de datos, esquema, redis, escáner antivirus), '
      'versión desplegada, última migración y trazas recientes de la API. «ok» describe este momento; no es un compromiso de disponibilidad. '
      'Úsela para responder «¿está caída la plataforma?» antes de escalar a soporte técnico.')
    sec('7.12', 'Lista de verificación: dar de alta a un cliente nuevo')
    pasos(['**Superusuario:** crear la organización (7.2) con nombre, tipo y país correctos.',
           '**Superusuario:** incorporar al administrador (7.3) y confirmar que la invitación quedó «Aceptada».',
           '**Superusuario (si aplica):** declarar a la organización como aplicable en la revisión de reglas de geolocalización (7.10).',
           '**Administrador del cliente:** completar los datos de la organización (razón social, RUC, provincia, cantón, parroquia) en su resumen.',
           '**Administrador:** registrar centros de acopio (8.3) y revisar productos (8.4).',
           '**Administrador:** invitar al equipo con sus roles (8.1).',
           '**Administrador / Responsable EUDR:** crear o adoptar la lista de verificación legal (8.5) y adoptar el catálogo de riesgo.',
           '**Administrador:** subir los documentos de la organización (RUC, SURO, Agrocalidad, IESS, cumplimiento tributario) (8.2).',
           '**Supervisor / técnicos:** registrar productores y parcelas, o importarlos por archivo (8.9).',
           '**Todos:** revisar la «Puesta en marcha» (8.12) para ver el nivel de madurez alcanzado.'])
