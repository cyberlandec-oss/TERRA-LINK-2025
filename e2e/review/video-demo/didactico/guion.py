# Guion del video DIDÁCTICO de la demostración guiada (2026-12-30), para personas que nunca vieron la plataforma.
# Cada entrada es una TARJETA (pantalla de explicación) o un PASO de una toma grabada. El ritmo lo pone la voz: cada paso
# dura lo que dura su narración. Texto pronunciable: siglas escritas como se leen.
# Personas, organizaciones y documentos son FICTICIOS (cuentas DEMO); las instituciones se nombran como orientación.
import json, os, sys
E = []
def tarjeta(id, layout, titulo='', nota='', items=None, voz='', chip=''):
    E.append(dict(id=id, tipo='tarjeta', layout=layout, titulo=titulo, nota=nota, items=items or [], chip=chip, voz=voz))
def paso(id, toma, voz, rol=''):
    E.append(dict(id=id, tipo='paso', toma=toma, rol=rol, voz=voz))

LUIS = 'Luis Mera · Supervisor · Cooperativa Río Verde'
CARMEN = 'Carmen Zambrano · Administradora · Cooperativa Río Verde'

# =====================================================================================================================
# INTRODUCCIÓN
tarjeta('intro', 'portada', 'Terra Link, paso a paso', 'Guía didáctica para quien la usa por primera vez',
    voz='Bienvenida, bienvenido. Este video es una guía paso a paso de Terra Link, la plataforma de Agrodevec para la trazabilidad del cacao del Ecuador. '
        'Está pensado para personas que nunca han visto la plataforma. Por eso vamos a ir despacio: en cada pantalla le diremos qué está viendo, '
        'qué se escribe en cada campo, qué documento se sube, dónde se consigue ese documento y quién es la persona responsable de hacerlo.')
tarjeta('intro-que', 'lista', 'Qué es Terra Link', items=[
    'Registra de dónde viene el cacao: productor, finca y parcela dibujada en el mapa',
    'Guarda los documentos que lo respaldan y quién los revisó',
    'Sigue el cacao en cada paso: entrega, acopio, lote, proceso y embarque',
    'Prepara la debida diligencia que pide el reglamento europeo contra la deforestación'],
    voz='¿Qué es Terra Link? Es el lugar donde todas las personas que trabajan con un mismo cacao dejan registrada su parte del trabajo. '
        'Primero, de dónde viene: quién es el productor, cuál es su finca y dónde está exactamente su parcela, dibujada en el mapa. '
        'Segundo, los documentos que lo respaldan, como la cédula, el título de propiedad o el registro ambiental, y quién los revisó. '
        'Tercero, el recorrido del cacao: la entrega, el acopio, el lote, la fermentación, el secado y el embarque. '
        'Y con todo eso, la plataforma ayuda a preparar la debida diligencia que exige el reglamento europeo contra la deforestación, conocido como e u de erre.')
tarjeta('intro-cadena', 'lista', 'La cadena del cacao, eslabón por eslabón', items=[
    '1 · Productor: cultiva y entrega su cacao', '2 · Cooperativa: registra a sus socios, sus fincas y sus documentos',
    '3 · Centro de acopio: recibe, pesa y controla la calidad', '4 · Exportadora: arma lotes, procesa y embarca',
    '5 · Importador europeo: compra y presenta la declaración ante la Unión Europea', '6 · Consumidor: escanea el código del empaque'],
    voz='Pensemos en la cadena como una fila de eslabones. El primero es el productor, que cultiva el cacao y lo entrega. '
        'El segundo es la cooperativa, que registra a sus socios, sus fincas y sus documentos. El tercero es el centro de acopio, que recibe el cacao, lo pesa y controla su calidad. '
        'El cuarto es la exportadora, que arma los lotes, los fermenta, los seca y los embarca. El quinto es el importador europeo, que compra el cacao y presenta la declaración oficial ante la Unión Europea. '
        'Y el último es el consumidor, que puede escanear un código en el empaque y ver el origen de su chocolate. Cada eslabón tiene personas con tareas distintas, y Terra Link le muestra a cada una solo lo que le corresponde.')
tarjeta('intro-reparto-1', 'reparto', 'Las personas de este video (1 de 2)', items=[
    'Ana Vélez|Productora|Cooperativa Río Verde|Socia con cuenta propia: ve su finca desde el teléfono',
    'Gloria Bailón|Productora nueva|Cooperativa Río Verde|Se registra en este video, con su finca Los Almendros',
    'Carmen Zambrano|Administradora|Cooperativa Río Verde|Da accesos, vincula cuentas y prepara lotes y embarques',
    'Luis Mera|Supervisor|Cooperativa Río Verde|Registra a los productores y sus documentos',
    'Rosa Cedeño|Técnica de campo|Cooperativa Río Verde|Visita la finca, dibuja la parcela y sube sus soportes',
    'Diana Ponce|Responsable EUDR|Cooperativa Río Verde|Revisa documentos, satélite, legalidad y la debida diligencia',
    'Silvia Andrade|Auditora|Cooperativa Río Verde|Consulta todo sin poder cambiar nada'],
    voz='Ahora conozcamos a las personas que va a ver trabajar. Todas son ficticias, creadas para esta demostración. '
        'Ana Vélez es productora y socia de la Cooperativa Río Verde: tiene su propia cuenta y ve su finca desde el teléfono. '
        'Gloria Bailón es una productora nueva: en este video la registramos desde cero, con su finca Los Almendros. '
        'En la cooperativa trabaja Carmen Zambrano, la administradora: da los accesos, vincula cuentas y, en este ejemplo, prepara los lotes y los embarques. '
        'Luis Mera es el supervisor: registra a los productores y sus documentos de identidad. '
        'Rosa Cedeño es la técnica de campo: visita la finca, dibuja la parcela y sube los soportes de la tierra. '
        'Diana Ponce es la responsable del reglamento europeo: revisa cada documento, el análisis satelital y la legalidad, y prepara la debida diligencia. '
        'Y Silvia Andrade es la auditora: puede consultar todo, pero no puede cambiar nada.')
tarjeta('intro-reparto-2', 'reparto', 'Las personas de este video (2 de 2)', items=[
    'Kevin Macías|Operador de recepción|Acopio San Isidro|Recibe y pesa el cacao, toma la humedad y la muestra',
    'Diana Pinargote|Operadora de calidad|Acopio San Isidro|Registra los análisis y decide si el cacao se acepta',
    'Mónica Bravo · Gabriela Moreira · Andrés Vera|Exportación, trazabilidad y EUDR|Exportadora Pacífico|Los mismos pasos cuando exporta una empresa distinta',
    'Lukas Weber|Comprador|Chocolates Europa (importador)|Recibe el paquete y aprueba el pasaporte de origen',
    'Revisión Plataforma|Administración de la plataforma|Terra Link|Crea las organizaciones; no ve su operación'],
    voz='En el centro de acopio San Isidro trabajan Kevin Macías, que recibe el cacao, lo pesa, mide la humedad y toma la muestra, '
        'y Diana Pinargote, que registra los análisis de calidad y decide si el cacao se acepta. '
        'En este ejemplo la propia cooperativa exporta. La Exportadora Pacífico, con Mónica Bravo, Gabriela Moreira y Andrés Vera, muestra los mismos roles cuando la exportación la hace una empresa distinta. '
        'Del lado europeo está Lukas Weber, comprador de la empresa Chocolates Europa, que recibe el paquete de debida diligencia y aprueba el pasaporte de origen para el consumidor. '
        'Y por encima de todos está la administración de la plataforma, que crea las organizaciones pero no puede ver la operación de ninguna empresa.')
tarjeta('intro-regla', 'lista', 'Tres reglas que verá en cada pantalla', items=[
    'Lo que no se sabe se muestra como desconocido: nunca se inventa',
    'Nada se borra: cada corrección crea un registro nuevo y el original se conserva',
    'Quien aprueba es otra persona distinta de quien aportó la información'],
    voz='Antes de empezar, tres reglas que se repiten en toda la plataforma. Primera: lo que no se sabe se muestra como desconocido; nunca se rellena con supuestos. '
        'Segunda: nada se borra. Si algo estaba mal, se corrige con un registro nuevo, y el original queda guardado para que cualquiera pueda ver qué cambió, cuándo y por qué. '
        'Tercera: quien aprueba algo es siempre una persona distinta de quien lo aportó. Así, ningún documento se aprueba a sí mismo.')
tarjeta('intro-como', 'lista', 'Cómo seguir este video', items=[
    'La pantalla se acerca al campo que estamos llenando', 'Un recuadro dorado marca dónde escribir o hacer clic',
    'La tarjeta verde explica qué va, dónde se consigue y quién lo hace', 'Puede pausar en cualquier momento y repetir el capítulo'],
    voz='Una indicación para seguir el video. Cada vez que llenemos un campo, la pantalla se va a acercar y el campo aparecerá rodeado por un recuadro dorado. '
        'Al lado verá una tarjeta verde con tres datos: qué va en ese campo, dónde se consigue la información o el documento, y qué persona lo hace. '
        'Puede pausar el video cuando quiera, y si algo no quedó claro, vuelva al inicio del capítulo. Los datos son de ejemplo y los documentos están marcados como ficticios.')

# =====================================================================================================================
# CAPÍTULO 1 · ENTRAR A LA PLATAFORMA
tarjeta('c1', 'capitulo', 'Capítulo 1 · Entrar a la plataforma', 'Correo, contraseña y su organización', voz='Capítulo uno. Cómo entrar a la plataforma.')
paso('c1-pagina', 'd01-ingreso', rol=LUIS,
    voz='Terra Link se usa desde el navegador, en la computadora o en el teléfono; no hay que instalar nada. '
        'Esta es la página de inicio de sesión. Vamos a entrar como Luis Mera, el supervisor de la cooperativa. '
        'La dirección exacta de la página se la entrega su organización junto con su invitación.')
paso('c1-correo', 'd01-ingreso', rol=LUIS,
    voz='En el campo correo se escribe el correo electrónico con el que la organización le invitó. '
        'Debe ser el mismo correo de la invitación: la cuenta es personal y no se comparte con otras personas.')
paso('c1-clave', 'd01-ingreso', rol=LUIS,
    voz='En contraseña se escribe la clave que usted mismo creó al aceptar la invitación. Por seguridad, se muestra con puntos. '
        'Si la olvidó, pídale a la administradora de su organización que le envíe una nueva invitación; nadie en la plataforma puede ver su contraseña.')
paso('c1-entrar', 'd01-ingreso', rol=LUIS,
    voz='Ahora hacemos clic en el botón iniciar sesión.')
paso('c1-inicio', 'd01-ingreso', rol=LUIS,
    voz='Esta es la pantalla de inicio. Arriba, a la izquierda, está el selector de organización: muestra la organización en la que está trabajando. '
        'Si una persona pertenece a dos organizaciones, aquí cambia de una a otra. A la derecha aparece su correo y su rol, en este caso, supervisor.')
paso('c1-menu', 'd01-ingreso', rol=LUIS,
    voz='A la izquierda está el menú, ordenado por etapas: origen, operación, trazabilidad y cumplimiento. '
        'Cada persona ve solo las opciones de su rol. Luis, como supervisor, ve productores, parcelas y documentos; la técnica de campo o el comprador verán otras opciones. '
        'Si a usted le falta una opción que necesita, no es un error suyo: la administradora debe revisar su rol.')
paso('c1-resumen', 'd01-ingreso', rol=LUIS,
    voz='En el centro está el resumen de la organización: cuántos productores, parcelas y documentos hay, y qué está pendiente de revisión. '
        'Es un buen punto de partida cada mañana, para saber qué tiene por hacer.')

# =====================================================================================================================
# CAPÍTULO 2 · REGISTRAR A LA PRODUCTORA
tarjeta('c2', 'capitulo', 'Capítulo 2 · Registrar a la productora', 'Luis Mera, supervisor de la cooperativa', voz='Capítulo dos. Registrar a la productora. Lo hace Luis Mera, el supervisor de la cooperativa.')
paso('c2-lista', 'd02-alta', rol=LUIS,
    voz='Desde el menú entramos a productores. Aquí está la lista de todas las personas productoras de la cooperativa, con su código y su estado. '
        'El buscador permite encontrar a alguien por su código, su nombre o su comunidad. Antes de registrar a alguien, conviene buscarlo, para no registrarlo dos veces. Buscamos Bailón: no aparece nadie, así que podemos registrarla.')
paso('c2-form', 'd02-alta', rol=LUIS,
    voz='Debajo está el formulario registrar productor. Vamos a registrar a Gloria Bailón, que acaba de unirse a la cooperativa. '
        'Tenga a mano su cédula: casi todos los datos de este formulario salen de ahí.')
paso('c2-codigo', 'd02-alta', rol=LUIS,
    voz='El primer campo es el código de productor, y es el único obligatorio. Es el código interno que la cooperativa usa para identificar a cada socio, '
        'por ejemplo el número de socio de su libro de registro. No puede repetirse. Para Gloria escribimos de e eme o, guion, erre ve, guion, cero uno dos.')
paso('c2-nombre', 'd02-alta', rol=LUIS,
    voz='En nombre y apellido se escriben tal como aparecen en la cédula, sin abreviaturas. Escribimos Gloria, y en apellido, Bailón. '
        'Aquí añadimos la palabra ejemplo entre paréntesis, porque es una persona ficticia.')
paso('c2-razon', 'd02-alta', rol=LUIS,
    voz='El campo razón social se usa solo cuando el productor es una empresa o una asociación, con el nombre que figura en su registro. '
        'Gloria es una persona natural, así que lo dejamos vacío.')
paso('c2-documento', 'd02-alta', rol=LUIS,
    voz='Tipo de documento: escribimos cédula. Si la persona es extranjera, se escribe pasaporte. '
        'En número de documento va el número de la cédula, de diez dígitos, que la emite el Registro Civil. En este ejemplo usamos un número ficticio que empieza con las letras e jota.')
paso('c2-contacto', 'd02-alta', rol=LUIS,
    voz='En teléfono va un número donde se pueda localizar a la productora, con el código del país. '
        'En dirección se describe cómo llegar a su casa o a su finca, por ejemplo el recinto y la vía. No hace falta que sea exacta: la ubicación precisa se registra después, en la parcela.')
paso('c2-lugar', 'd02-alta', rol=LUIS,
    voz='Comunidad, provincia, cantón y parroquia indican dónde vive. Gloria vive en la comunidad Severino, provincia de Manabí, cantón Bolívar, parroquia Calceta. '
        'Estos datos ayudan a buscarla y a organizar las visitas de campo.')
paso('c2-borrador', 'd02-alta', rol=LUIS,
    voz='La casilla guardar como borrador sirve cuando todavía faltan datos y prefiere completarlos después. Un borrador no se puede usar para recibir entregas. '
        'Como tenemos todos los datos, la dejamos sin marcar y hacemos clic en registrar productor.')
paso('c2-ficha', 'd02-alta', rol=LUIS,
    voz='Listo. La plataforma abre la ficha de Gloria. Arriba están sus datos, que se pueden corregir más tarde; cada corrección queda guardada en el historial con la fecha y la persona que la hizo.')
paso('c2-responsable', 'd02b-responsable', rol=LUIS,
    voz='En la sección responsable se elige qué técnico de campo atiende a esta productora. Elegimos a Rosa Cedeño y pulsamos guardar responsable. '
        'Desde ese momento, Rosa verá a Gloria en su lista de trabajo y podrá visitar su finca. La asignación queda registrada en la auditoría, con la fecha y la persona que la hizo. '
        'Ojo: el campo motivo que aparece más abajo no es de esta sección; pertenece a dar de baja, que sirve para retirar a un productor, y aquí no lo tocamos.')
paso('c2-parcela', 'd02-alta', rol=LUIS,
    voz='Más abajo está la sección parcelas. Una parcela es cada terreno donde la productora cultiva cacao; una misma persona puede tener varias. '
        'En código de parcela escribimos de e eme o, guion, pe a erre, guion, cero uno dos. En cultivo, cacao. El nombre es como la familia llama a ese terreno: Los Almendros. '
        'Y en variedad, nacional fino de aroma.')
paso('c2-parcela-creada', 'd02-alta', rol=LUIS,
    voz='Hacemos clic en registrar parcela, y la parcela queda creada, todavía sin ubicación. Su ubicación la dibujará la técnica de campo cuando visite la finca, o la propia productora desde su teléfono, como veremos más adelante.')

# =====================================================================================================================
# CAPÍTULO 3 · DOCUMENTOS DE IDENTIDAD
tarjeta('c3', 'capitulo', 'Capítulo 3 · Los documentos de la productora', 'Cédula, RUC y declaración juramentada', voz='Capítulo tres. Los documentos de identidad de la productora.')
tarjeta('c3-tabla', 'docs', 'Documentos de la persona productora', items=[
    'Cédula de ciudadanía o pasaporte|Registro Civil (agencias o servicios en línea)|Supervisor o técnico, con la cédula original a la vista|Responsable EUDR',
    'RUC en régimen RIMPE (si lo tiene)|SRI: certificado que se descarga en su portal en línea|Supervisor|Responsable EUDR',
    'Declaración juramentada|Se firma ante notario|Supervisor|Responsable EUDR'],
    voz='Antes de subir nada, veamos qué documentos se piden de la persona productora y dónde se consiguen. '
        'El primero es la cédula de ciudadanía, o el pasaporte si es extranjera. La emite el Registro Civil. Lo normal es escanear o fotografiar la cédula original, por ambos lados, en el momento del registro. '
        'El segundo es el registro tributario, el ruc. Desde el año dos mil veintidós el antiguo régimen rise ya no existe: los pequeños productores están ahora en el régimen rimpe. '
        'El certificado de ruc se descarga gratis desde el portal en línea del ese erre i. Ojo: no todo productor tiene ruc, y no tenerlo no impide registrarlo. '
        'El tercero es la declaración juramentada, donde la productora declara, bajo juramento y ante notario, que su cacao viene solo de su finca, que no taló bosque después de dos mil veinte y que no trabajan menores de edad. '
        'Estos tres documentos los sube el supervisor, y los revisa después la responsable del reglamento europeo. Las instituciones que mencionamos son una orientación: confirme siempre los requisitos vigentes.')
paso('c3-seccion', 'd03-identidad', rol=LUIS,
    voz='Volvemos a la ficha de Gloria y bajamos hasta documentos y soportes. Esta sección tiene una guía que explica, por temas, qué se puede documentar y por qué. '
        'El primer tema es identificación del productor, con los tres documentos que acabamos de ver. La guía es orientativa: no dice que un documento sea obligatorio para todos.')
paso('c3-privacidad', 'd03-identidad', rol=LUIS,
    voz='Fíjese en esta nota: estos documentos son datos personales. Solo las personas con permiso para ver la identidad del productor pueden abrirlos. '
        'Por eso conviene subir copias legibles, completas, y nada que no se haya pedido.')
paso('c3-trabajo', 'd03-identidad', rol=LUIS,
    voz='Más abajo, en el tema trabajo y aspectos sociales, hay una pregunta: cómo se trabaja la finca. Es solo una ayuda: no se guarda, pero cambia la orientación que se muestra. '
        'Gloria trabaja con su familia, así que elegimos trabajo familiar, y la guía explica qué conviene documentar en ese caso. Si hubiera trabajadores contratados, se sugieren sus contratos y su afiliación al seguro social.')
paso('c3-tipo', 'd03-identidad', rol=LUIS,
    voz='Ahora el formulario subir documento. En tipo de documento elegimos documento de identidad del productor, cédula o pasaporte. '
        'La lista muestra solo los tipos que corresponden a un productor; los de la parcela o del embarque se suben en sus propias fichas.')
paso('c3-titulo', 'd03-identidad', rol=LUIS,
    voz='En título se escribe un nombre que cualquiera entienda sin abrir el archivo: qué es y de quién es. Escribimos: cédula de Gloria Bailón, ejemplo.')
paso('c3-emisor', 'd03-identidad', rol=LUIS,
    voz='En emisor va la institución que emitió el documento; para la cédula, el Registro Civil. En este video escribimos que es un emisor ficticio.')
paso('c3-fechas', 'd03-identidad', rol=LUIS,
    voz='Las fechas de emisión y de vencimiento están impresas en la cédula. Es importante poner la de vencimiento: la plataforma avisará cuando un documento esté por vencer, para pedir uno nuevo a tiempo.')
paso('c3-archivo', 'd03-identidad', rol=LUIS,
    voz='En archivo se elige el documento escaneado, en pe de efe o como foto. Revise antes que se lea bien, que no esté cortado y que se vean ambos lados. '
        'El archivo que usamos tiene escrito, en rojo, documento ficticio.')
paso('c3-subir', 'd03-identidad', rol=LUIS,
    voz='Hacemos clic en subir documento. La plataforma revisa el archivo en busca de virus y lo guarda con una huella digital: si alguien lo cambiara, se notaría. '
        'Importante: subir un documento no lo aprueba. Queda pendiente de revisión hasta que otra persona autorizada lo revise.')
paso('c3-ruc', 'd03-identidad', rol=LUIS,
    voz='Ahora el ruc. Tipo: registro tributario del productor, ruc, régimen rimpe. Título: certificado de ruc de Gloria Bailón. Emisor: el ese erre i. '
        'La fecha de emisión es la que aparece en el certificado descargado. Elegimos el archivo y lo subimos.')
paso('c3-declaracion', 'd03-identidad', rol=LUIS,
    voz='Y por último la declaración juramentada. Tipo: declaración juramentada del productor. Título: declaración juramentada de Gloria Bailón sobre su finca. '
        'Emisor: la notaría donde se firmó. Elegimos el archivo y lo subimos.')
paso('c3-lista', 'd03-identidad', rol=LUIS,
    voz='Aquí están los tres documentos de Gloria, cada uno con su tipo, su fecha y su estado: pendiente de revisión. '
        'En el capítulo de la responsable del reglamento europeo veremos cómo se revisan, se aceptan o se devuelven con observaciones.')

# =====================================================================================================================
paso('c3-error', 'd03b-correccion', rol=LUIS,
    voz='Ahora fíjese en la columna vigencia. El ruc y la declaración muestran vencimiento en dos mil treinta y dos, que es la fecha de la cédula: se quedó escrita en el formulario al subir varios documentos seguidos. '
        'Es un error frecuente. La plataforma ya limpia el formulario después de cada subida, pero revise siempre las fechas antes de pulsar subir. Y si se equivoca, no se borra nada: se corrige.')
paso('c3-version-abrir', 'd03b-correccion', rol=LUIS,
    voz='Para corregir, Luis abre el certificado de ruc. Aquí está la ficha del documento: arriba sus datos, y más abajo sus versiones. Hoy tiene una sola, la versión uno, con el vencimiento equivocado.')
paso('c3-version-subir', 'd03b-correccion', rol=LUIS,
    voz='En subir nueva versión elegimos el mismo archivo del certificado, escribimos el emisor, el ese erre i, y la fecha de emisión. El vencimiento lo dejamos vacío, porque el certificado de ruc no vence. '
        'Y pulsamos subir versión.')
paso('c3-version-resultado', 'd03b-correccion', rol=LUIS,
    voz='Ahora el documento tiene dos versiones. La versión dos es la vigente, sin vencimiento, y queda pendiente de revisión. La versión uno no desaparece: se conserva con su archivo y sus datos, para que cualquiera pueda ver qué se corrigió y cuándo.')
paso('c3-version-declaracion', 'd03b-correccion', rol=LUIS,
    voz='Hacemos lo mismo con la declaración juramentada: nueva versión, mismo archivo, sin vencimiento. Con eso, los tres documentos de Gloria quedan correctos y listos para que la responsable los revise.')

# CAPÍTULO 4 · LA CUENTA DE LA PRODUCTORA (se muestra el vínculo real de Ana Vélez; no se cambia nada)
tarjeta('c4', 'capitulo', 'Capítulo 4 · La cuenta de la productora', 'Carmen Zambrano, administradora de la cooperativa', voz='Capítulo cuatro. La cuenta propia de la productora. Lo explica Carmen Zambrano, la administradora.')
paso('c4-por-que', 'd04-vincular', rol=CARMEN,
    voz='Una cuenta y un registro de productor son cosas distintas. La cuenta sirve para entrar a la plataforma con un correo y una contraseña. El registro guarda los datos de la productora y de su finca. '
        'Para que una productora vea su propia finca desde su teléfono, hay que unir las dos cosas. Eso se llama vincular, y solo lo puede hacer la administración. Veámoslo con Ana Vélez, que ya tiene su cuenta vinculada.')
paso('c4-ana', 'd04-vincular', rol=CARMEN,
    voz='Carmen abre la ficha de Ana, el productor de e eme o, guion, erre ve, guion, cero uno cero. En la sección acceso propio del productor aparece en verde: persona vinculada, con su nombre y su correo. '
        'Por eso Ana, cuando entra desde su teléfono, ve sus parcelas y sus entregas, y nada de los demás socios.')
paso('c4-como', 'd04-vincular', rol=CARMEN,
    voz='¿Cómo se hizo? Primero, Carmen invitó a Ana desde miembros, con su correo y el rol productor. Cuando Ana aceptó la invitación, Carmen vino a esta sección. '
        'En el campo persona con el rol productor, la lista muestra solo las cuentas con ese rol que todavía no están vinculadas. Eligió a Ana y escribió el motivo, que es obligatorio, porque vincular da acceso a datos.')
paso('c4-motivo', 'd04-vincular', rol=CARMEN,
    voz='Un buen motivo dice cómo se comprobó que la cuenta es de esa persona, por ejemplo: presentó su cédula en la oficina y confirmó su correo. '
        'Nunca se vincula a alguien solo porque su nombre o su correo se parecen. Con Gloria, la productora nueva, se hará igual cuando reciba su invitación.')
paso('c4-desvincular', 'd04-vincular', rol=CARMEN,
    voz='Si alguna vez hiciera falta, por ejemplo si la persona deja la cooperativa, el mismo formulario permite desvincular, también con un motivo. '
        'Todo queda en el historial y en la auditoría: quién lo hizo, cuándo y por qué.')

# =====================================================================================================================
# CAPÍTULO 5 · ANA EN SU TELÉFONO (las capturas quedan en el teléfono emulado y se descartan: no cambian su parcela real)
ANA = 'Ana Vélez · Productora · Cooperativa Río Verde'
tarjeta('c5', 'capitulo', 'Capítulo 5 · La productora en su teléfono', 'Ana Vélez, en su finca y sin señal', voz='Capítulo cinco. La productora en su teléfono. Vamos con Ana Vélez a su finca.')
paso('c5-entrar', 'd05-ana', rol=ANA,
    voz='Ana usa la plataforma desde el navegador de su teléfono. Entra con su correo y su contraseña, igual que en la computadora. '
        'Si quiere, desde el menú del navegador puede elegir añadir a la pantalla de inicio, y Terra Link queda como un ícono más, como cualquier aplicación.')
paso('c5-mifinca', 'd05-ana', rol=ANA,
    voz='Lo primero que ve es mi finca. Arriba, su registro de productora, el que vinculó Carmen. Debajo, sus parcelas, con su código y su estado. '
        'Ana solo ve lo suyo: ni los datos de otros socios ni las decisiones internas de la cooperativa.')
paso('c5-pendientes', 'd05-ana', rol=ANA,
    voz='Más abajo está lo que falta por aportar: por ejemplo, una parcela sin ubicación o un documento vencido. '
        'Es una lista de ayuda, no una calificación: que no aparezca nada no significa que todo esté completo.')
paso('c5-entregas', 'd05-ana', rol=ANA,
    voz='Y en mis entregas, Ana ve cada vez que entregó cacao en el centro de acopio: la fecha, el producto y si ya fue recibido. '
        'El detalle de la recepción y de la calidad lo maneja la organización; Ana ve el estado.')
paso('c5-captura', 'd05-ana', rol=ANA,
    voz='Ahora la parte más importante: registrar dónde está su parcela. Ana abre captura de campo y elige la parcela en la lista. '
        'Lo ideal es hacerlo de pie, dentro de la finca.')
paso('c5-sin-senal', 'd05-ana', rol=ANA,
    voz='En el campo muchas veces no hay señal. No importa: la plataforma lo avisa, y todo lo que Ana registre se guarda en su teléfono, cifrado, hasta que vuelva la conexión. '
        'No tiene que esperar a tener señal para trabajar.')
paso('c5-gps', 'd05-ana', rol=ANA,
    voz='La forma más sencilla es la ubicación del teléfono. Ana toca ubicación del navegador y luego capturar ubicación. '
        'El teléfono usa su gps y muestra la precisión en metros: mientras más pequeño el número, mejor. Si la precisión es mala, conviene esperar un momento al aire libre, lejos de árboles altos y techos.')
paso('c5-gps-guardado', 'd05-ana', rol=ANA,
    voz='Ana toca guardar como nueva versión. Como no hay señal, el mensaje lo dice claramente: la ubicación quedó guardada en este teléfono y se enviará cuando vuelva la conexión.')
paso('c5-vertices', 'd05-ana', rol=ANA,
    voz='Un punto dice dónde está la finca, pero el reglamento europeo pide el contorno completo cuando la parcela tiene más de cuatro hectáreas. Para eso está polígono por vértices. '
        'Ana camina hasta cada esquina de su parcela, y en cada una toca añadir vértice y guardar vértice en este teléfono. Así, esquina por esquina, se dibuja el borde real.')
paso('c5-vertices-fin', 'd05-ana', rol=ANA,
    voz='Con cuatro esquinas, el contorno queda cerrado y guardado en el teléfono. Cuando vuelva la señal, el teléfono lo envía solo, y el servidor lo revisa: '
        'si alguien cambió la parcela mientras tanto, se muestra el conflicto para resolverlo, nunca se pisa sin avisar. En este video no lo enviamos, para no cambiar la parcela real de Ana.')
paso('c5-otras', 'd05-ana', rol=ANA,
    voz='Hay otras dos formas, por si hacen falta: escribir las coordenadas, si alguien ya las midió con un equipo, o dibujar el contorno sobre el mapa. '
        'Cualquiera de ellas queda guardada con su procedencia, es decir, con cómo se obtuvo, para que quien revise sepa cuánto confiar en ella.')

# =====================================================================================================================
# CAPÍTULO 6 · ROSA EN LA PARCELA DE GLORIA (DEMO-PAR-012): ubicación, país, documentos de la tierra y evidencias
ROSA = 'Rosa Cedeño · Técnica de campo · Cooperativa Río Verde'
tarjeta('c6', 'capitulo', 'Capítulo 6 · La técnica en la parcela', 'Rosa Cedeño visita Los Almendros, la finca de Gloria', voz='Capítulo seis. La técnica de campo en la parcela. Rosa Cedeño visita Los Almendros, la finca de Gloria.')
paso('c6-trabajo', 'd06-rosa', rol=ROSA,
    voz='Rosa entra con su cuenta de técnica. En parcelas busca de e eme o, guion, pe a erre, guion, cero uno dos, la parcela que Luis registró. '
        'Fíjese en la etiqueta amarilla: geometría pendiente. Eso significa que todavía no se sabe dónde está, y eso es lo primero que Rosa va a resolver.')
paso('c6-datos', 'd06-rosa', rol=ROSA,
    voz='En datos de la parcela completa lo que falta. En uso del suelo escribe para qué se usa la tierra: cultivo de cacao. '
        'En provincia, cantón y parroquia va la ubicación administrativa de la parcela, que puede ser distinta de la casa de la productora: Manabí, Bolívar, Calceta. Y pulsa guardar cambios.')
paso('c6-superficie', 'd06-rosa', rol=ROSA,
    voz='En superficie declarada va el área en hectáreas que declara la productora, normalmente la que figura en su título de propiedad o en su escritura. Gloria declara una coma cuatro hectáreas. '
        'Luego la plataforma la compara con el área que resulte del contorno dibujado; si son muy distintas, lo señala para revisar.')
paso('c6-metodos', 'd06-rosa', rol=ROSA,
    voz='Ahora la ubicación. Hay cuatro formas: la ubicación del teléfono en el sitio; caminar las esquinas con polígono por vértices, como hizo Ana; escribir o dibujar; o importar un archivo yeison que entregue un equipo de medición. '
        'Rosa trae las coordenadas que midió con su equipo en la visita, así que elige escribir o dibujar.')
paso('c6-coordenadas', 'd06-rosa', rol=ROSA,
    voz='Elige un polígono y escribe cada esquina: primero la longitud y después la latitud, en grados decimales. En Ecuador, en esta zona, ambas son negativas: la longitud cerca de menos ochenta y la latitud cerca de menos cero coma ocho. '
        'Un error común es invertirlas; si eso pasa, la parcela aparece en otro lugar del mundo, y la revisión lo detecta.')
paso('c6-revisar', 'd06-rosa', rol=ROSA,
    voz='Antes de guardar, pulsa revisar antes de guardar. La plataforma muestra el contorno, el área calculada y avisa: todavía no se guardó nada. Es el momento de comprobar que la forma tiene sentido.')
paso('c6-guardar', 'd06-rosa', rol=ROSA,
    voz='Todo está bien, así que pulsa guardar como nueva versión. La ubicación queda como versión uno, con su procedencia: coordenadas escritas a mano. '
        'Si mañana se corrige, será la versión dos, y la uno se conserva.')
paso('c6-pais', 'd06-rosa', rol=ROSA,
    voz='Debajo está el país de producción. Es una declaración: la plataforma no la deduce del país de la cooperativa ni del comprador. Rosa elige Ecuador, y en aclaración escribe: verificado en la visita de campo. Guarda la declaración.')
tarjeta('c6-tabla', 'docs', 'Documentos de la parcela', items=[
    'Tenencia de la tierra: título, escritura o certificado de posesión|Registro de la Propiedad del cantón; posesión: autoridad agraria|Técnica de campo|Responsable EUDR',
    'Registro o permiso ambiental|Sistema SUIA del Ministerio del Ambiente (MAATE)|Técnica de campo|Responsable EUDR',
    'Uso del suelo o intersección (soporte ambiental)|GAD municipal; intersección: MAATE|Técnica de campo|Responsable EUDR',
    'Soporte laboral|Declaración del trabajo familiar; con trabajadores: contratos e IESS|Técnica de campo|Responsable EUDR',
    'Acta de visita y fotografías|Las hace la técnica en la visita|Técnica de campo|Responsable EUDR'],
    voz='Veamos los documentos de la parcela. El primero prueba quién tiene derecho sobre la tierra: el título de propiedad o la escritura, inscritos en el Registro de la Propiedad del cantón; si la familia solo tiene la posesión, un certificado de la autoridad agraria. '
        'El segundo es el registro ambiental de la actividad, que se tramita en el sistema suia del Ministerio del Ambiente. '
        'El tercero, el uso del suelo, lo emite el gobierno municipal; y el certificado de intersección con áreas protegidas, el Ministerio del Ambiente. '
        'El cuarto es el soporte laboral: si la finca es familiar, una declaración que lo explique; si hay trabajadores contratados, sus contratos y su afiliación al seguro social. '
        'Y por último, el acta de la visita y las fotos, que hace la propia técnica. Todos los sube la técnica de campo, y los revisa la responsable del reglamento europeo.')
paso('c6-tenencia', 'd06-rosa', rol=ROSA,
    voz='En documentos y soportes de la parcela, Rosa elige el tipo documento de tenencia de la tierra. En título escribe qué es: título de propiedad de Los Almendros. En emisor, el Registro de la Propiedad del cantón Bolívar. '
        'La fecha de emisión es la de inscripción. El título de propiedad no vence, así que deja el vencimiento vacío. Elige el archivo y lo sube.')
paso('c6-ambiental', 'd06-rosa', rol=ROSA,
    voz='Ahora el registro ambiental. Tipo: permiso o registro ambiental. Título: registro ambiental de la actividad agrícola. Emisor: el Ministerio del Ambiente, mediante el suia. '
        'Fíjese en que el formulario quedó limpio después de la subida anterior: hay que escribir todo de nuevo, y así ningún dato se arrastra por error.')
paso('c6-laboral', 'd06-rosa', rol=ROSA,
    voz='Y el soporte laboral. Gloria trabaja con su familia, así que el soporte es una declaración de trabajo familiar, firmada por ella y por la técnica. '
        'Tipo: soporte laboral. Título: declaración de trabajo familiar en Los Almendros.')
paso('c6-evidencias', 'd06-rosa', rol=ROSA,
    voz='Por último, las evidencias del recorrido. Primero el acta de la visita, en pe de efe, con lo que Rosa observó. Después una foto de la parcela. '
        'Al subir una foto, la plataforma le quita los metadatos, como la ubicación y el modelo del teléfono, porque son datos personales. La ubicación de la parcela se registra aparte, como ya vimos.')
paso('c6-listo', 'd06-rosa', rol=ROSA,
    voz='La parcela de Gloria ya tiene ubicación, país de producción, sus documentos y sus evidencias. Todo queda pendiente de revisión: el trabajo de Rosa termina aquí, y empieza el de la responsable del reglamento europeo.')

# =====================================================================================================================
# CAPÍTULO 7 (A) · DIANA PONCE REVISA DOCUMENTOS Y ENCARGA EL ANÁLISIS SATELITAL REAL DE DEMO-PAR-012
DIANA = 'Diana Ponce · Responsable EUDR · Cooperativa Río Verde'
tarjeta('c7', 'capitulo', 'Capítulo 7 · La revisión', 'Diana Ponce, responsable del reglamento europeo', voz='Capítulo siete. La revisión. Ahora trabaja Diana Ponce, la responsable del reglamento europeo en la cooperativa.')
paso('c7-bandeja', 'd07-diana', rol=DIANA,
    voz='Diana entra a documentos. Aquí ve todos los documentos de la organización, con su titular, su versión vigente y su vigencia, y puede filtrarlos por tipo. Desde esta lista, o desde la ficha de la productora, abre cada uno para revisarlo. '
        'Su trabajo es mirar cada uno con atención y decidir si se acepta o se rechaza. Nunca revisa algo que subió ella misma: la plataforma no lo permite.')
paso('c7-cedula', 'd07-diana', rol=DIANA,
    voz='Abre la cédula de Gloria. Arriba ve el tipo, el titular, quién la subió y cuándo. Puede descargar el archivo para verlo completo. '
        'Lo que comprueba: que se lea bien, que esté completa, que los nombres y el número coincidan con el registro de la productora, y que no esté vencida.')
paso('c7-aceptar', 'd07-diana', rol=DIANA,
    voz='En motivo de la revisión escribe por qué la acepta: legible, completa y coincide con el registro de la productora. El motivo es obligatorio, tanto para aceptar como para rechazar. '
        'Pulsa aceptar versión. La aceptación queda sobre esa versión exacta: si mañana se sube otra, la nueva empieza sin revisar.')
paso('c7-rechazar', 'd07-diana', rol=DIANA,
    voz='¿Y si algo está mal? Por ejemplo, una foto borrosa, un documento de otra persona o una fecha vencida. Entonces Diana escribe qué falta y pulsa rechazar versión. '
        'Quien lo subió ve el motivo y puede aportar una versión nueva. El rechazo no borra nada: queda en el historial.')
paso('c7-titulo', 'd07-diana', rol=DIANA,
    voz='Hace lo mismo con el título de propiedad de Los Almendros. Comprueba que el titular sea Gloria, que la finca coincida y que figure la inscripción en el Registro de la Propiedad. Lo acepta, con su motivo.')
tarjeta('c7-sat', 'lista', 'El análisis satelital, en palabras sencillas', items=[
    'Un servicio externo compara el contorno de la parcela con mapas de bosque hechos con imágenes de satélite',
    'Responde si había bosque en 2020 y si hubo pérdida después del 31 de diciembre de 2020',
    'Terra Link usa Whisp, de la iniciativa Open Foris de la FAO, y guarda su respuesta original',
    'Es un dato del proveedor: ayuda, pero no prueba por sí solo el cumplimiento'],
    voz='Antes de seguir, ¿qué es el análisis satelital? Un servicio externo toma el contorno de la parcela y lo compara con mapas de cobertura de bosque hechos con imágenes de satélite. '
        'Responde dos preguntas: si en esa tierra había bosque en el año dos mil veinte, y si hubo pérdida de bosque después del treinta y uno de diciembre de dos mil veinte, la fecha que fija el reglamento europeo. '
        'Terra Link usa Wisp, una herramienta de la iniciativa Open Foris de la FAO, y guarda su respuesta original. Pero es un dato del proveedor: ayuda mucho, y aun así una persona debe decidir si basta.')
paso('c7-analizar', 'd07-diana', rol=DIANA,
    voz='Diana abre la parcela de Gloria. Como Rosa ya dibujó el contorno, en la sección análisis satelital aparece el botón analizar. Lo pulsa. '
        'Es una consulta real: el contorno exacto se envía al servicio, y la respuesta tarda unos segundos o unos minutos. Mientras tanto, el estado dice en curso.')

paso('c7-resultado', 'd07b-diana', rol=DIANA,
    voz='Cuando el análisis termina, aparece el resultado. Cada fila es una fuente satelital: qué dice sobre la cobertura forestal en dos mil veinte y sobre pérdidas de bosque después. '
        'Esto es información del proveedor, no un veredicto de la plataforma. Si una fuente no cubre la zona, se ve como sin dato, no como bosque ausente.')
paso('c7-suficiencia', 'd07c-carmen', rol=CARMEN,
    voz='Ahora hay que decidir si esa evidencia es suficiente. Y aquí hay una regla importante: quien encargó el análisis no puede evaluar su propia evidencia. Como lo pidió Diana, lo evalúa otra persona con permiso: Carmen. '
        'Carmen abre la parcela, lee el resultado, y en suficiencia de la evidencia elige suficiente o insuficiente. En motivo de la decisión explica por qué, con sus palabras: por ejemplo, las fuentes coinciden en que no hubo pérdida de bosque después de dos mil veinte. '
        'Si el proveedor no cubrió toda la zona, la plataforma pide además confirmar que leyó esa señal y explicar qué otra evidencia respalda la decisión, como la visita de campo de Rosa. Pulsa registrar evaluación. Es una decisión humana, y queda con su nombre.')
paso('c7-senal', 'd07c-carmen', rol=CARMEN,
    voz='Mire este otro caso, de otra parcela. Cuando el proveedor emitió una señal desfavorable y Carmen marca suficiente, la plataforma muestra una advertencia: solo puede declararla suficiente si tiene otra evidencia que lo respalde, como una visita de campo con fotos georreferenciadas, '
        'debe explicarla en el motivo y marcar que leyó la señal. No lo prohíbe, pero obliga a mirarlo y a justificarlo. En este ejemplo no guardamos nada.')
paso('c7-legal', 'd07b-diana', rol=DIANA,
    voz='Ahora la revisión legal de la parcela. En perfil jurídico, Diana busca Los Almendros y pulsa preparar la revisión. Aparece la lista de requisitos legales que su organización configuró para Ecuador: tierra, ambiente, trabajo y otros.')
paso('c7-legal-tenencia', 'd07b-diana', rol=DIANA,
    voz='En tenencia de la tierra pulsa revisar. En aplica a esta parcela, elige sí aplica. En documento que lo acredita, elige el título de propiedad que ya aceptó. En procedencia, documento oficial. '
        'En por qué ese documento es admisible, explica: título inscrito en el Registro de la Propiedad, a nombre de la productora. En resultado, satisfecho. Y en motivo, un resumen de su decisión.')
paso('c7-legal-pendiente', 'd07b-diana', rol=DIANA,
    voz='En uso del suelo todavía no hay certificado del municipio. Diana no inventa nada: marca resultado pendiente y escribe el motivo, falta el certificado del gobierno municipal. Pulsa guardar la revisión. '
        'Este pendiente se verá después en el expediente, y bloqueará el paquete hasta que se resuelva.')

# =====================================================================================================================
# CAPÍTULO 8 · LA ENTREGA DE GLORIA EN EL ACOPIO: registro con origen, soportes, pesaje y calidad
KEVIN = 'Kevin Macías · Operador de recepción · Acopio San Isidro'
DPIN = 'Diana Pinargote · Operadora de calidad · Acopio San Isidro'
tarjeta('c8', 'capitulo', 'Capítulo 8 · La entrega y el acopio', 'Gloria lleva su cacao: registro, pesaje y calidad', voz='Capítulo ocho. La entrega y el acopio. Gloria cosechó y lleva su cacao en baba al centro de acopio.')
tarjeta('c8-tabla', 'docs', 'Documentos de una entrega', items=[
    'Guía de remisión|Comprobante electrónico autorizado por el SRI; lo emite quien transporta|Productora o recepción la aporta|Administración la vincula',
    'Liquidación de compra|Comprobante electrónico del SRI; lo emite el comprador|Administración de la cooperativa|Administración la vincula',
    'Nota de entrega|Documento interno del centro de acopio|Recepción|Administración la vincula'],
    voz='Una entrega también tiene sus documentos. La guía de remisión acompaña al cacao en el transporte: es un comprobante electrónico autorizado por el ese erre i. '
        'La liquidación de compra la emite el comprador cuando el vendedor no puede emitir su propio comprobante, por ejemplo una persona sin ruc; también es un comprobante del ese erre i, y conviene confirmar con su contador cuándo corresponde. Y la nota de entrega es un documento interno del acopio. '
        'Cualquiera de ellos puede aportarse en la ficha de la entrega; después, la administración los vincula a esa entrega concreta.')
paso('c8-nueva', 'd08-entrega', rol=CARMEN,
    voz='Carmen abre entregas y baja hasta nueva entrega. En productor elige a Gloria, de e eme o, guion, erre ve, guion, cero uno dos. En producto, cacao en baba: el cacao fresco, recién sacado de la mazorca.')
paso('c8-cantidad', 'd08-entrega', rol=CARMEN,
    voz='En cantidad declarada va lo que Gloria dice que trae, en kilos: trescientos. Es una declaración: el peso real lo pone la báscula después, y si hay diferencia, se explica. '
        'La fecha de entrega es la de hoy. En centro de acopio se indica a dónde llega el cacao.')
paso('c8-cosecha', 'd08-entrega', rol=CARMEN,
    voz='Mes inicial y mes final indican el periodo de cosecha de ese cacao. Es un dato que pide el reglamento europeo: la fecha o el periodo de producción. '
        'Y en observaciones, cualquier nota útil. Como todavía falta indicar la parcela de origen, Carmen pulsa guardar borrador.')
paso('c8-origen', 'd08-entrega', rol=CARMEN,
    voz='En la ficha de la entrega aparece parcelas de origen, con las parcelas de Gloria. Carmen marca Los Almendros. Esto es lo que une el cacao con el pedazo de tierra donde se cultivó. '
        'Si una productora tiene varias parcelas y no se sabe de cuál salió, no se adivina: se marcan todas las posibles, o el origen queda como faltante.')
paso('c8-registrar', 'd08-entrega', rol=CARMEN,
    voz='Abajo, la sección pendientes y comprobaciones dice qué falta. Con productor, producto, cantidad y origen completos, Carmen pulsa registrar entrega. La entrega queda registrada y lista para recibirse.')
paso('c8-soportes', 'd08-entrega', rol=CARMEN,
    voz='En soportes documentales, Carmen aporta la guía de remisión y la liquidación de compra de esta entrega. En tipo de documento elige soporte de entrega, escribe un título que diga qué es y de qué entrega, y elige el archivo, en pe de efe o en foto. Pulsa subir documento, una vez por cada archivo. '
        'Cada archivo se revisa con antivirus antes de quedar disponible.')
paso('c8-vincular', 'd08b-vincular', rol=CARMEN,
    voz='Cuando el análisis termina, los documentos aparecen en la lista para vincular. En documento, Carmen elige la guía; en tipo de soporte indica que es una guía de remisión, y pulsa vincular soporte. Luego lo mismo con la liquidación de compra. '
        'Ahora la entrega dice qué papeles la respaldan, con su versión y su estado de revisión. Vincular no aprueba el documento: la revisión es un paso aparte.')
paso('c8-recepcion', 'd08-recepcion', rol=KEVIN,
    voz='Ahora Kevin, en el centro de acopio, recibe el cacao. Abre la entrega de Gloria y va a recepciones físicas. En centro de recepción elige dónde está. El momento de recepción se llena con la hora actual.')
paso('c8-peso', 'd08-recepcion', rol=KEVIN,
    voz='En peso recibido escribe lo que marca la báscula: doscientos noventa y seis kilos. Es normal que no coincida exacto con lo declarado. '
        'En método de pesaje indica con qué pesó: báscula calibrada del centro. Si la báscula tiene certificado de calibración, conviene guardarlo como documento de la organización.')
paso('c8-humedad', 'd08-recepcion', rol=KEVIN,
    voz='En fecha de pesaje va el día en que se pesó. Y en observaciones, cualquier novedad útil: por ejemplo, que el cacao llegó en sacos de yute o que estaba muy húmedo. '
        'Fíjese en algo: Kevin no ve la sección de muestras de calidad. Esa tarea es de otra persona, la de calidad, y por eso no aparece en su pantalla. Cada rol ve solo lo que le toca hacer.')
paso('c8-confirmar', 'd08-recepcion', rol=KEVIN,
    voz='Kevin pulsa revisar recepción. La plataforma le muestra todo antes de guardar, para que lo compruebe. Si algo está mal, vuelve a editar. Si está bien, confirma. '
        'Una recepción confirmada no se borra: si después aparece un error, se registra una corrección con su motivo.')
paso('c8-calidad', 'd08-calidad', rol=DPIN,
    voz='Ahora Diana Pinargote, de calidad. En la recepción de la entrega registra la muestra, con su referencia. Luego el resultado: el método de análisis, por ejemplo prueba de corte y humedad, y el valor de humedad con su unidad.')
paso('c8-decision', 'd08-calidad', rol=DPIN,
    voz='En decisión elige si el cacao se libera, se retiene o se rechaza. En referencia de límites escribe contra qué límites lo comparó, por ejemplo los límites internos de la cooperativa. '
        'Pulsa guardar resultado. El cacao de Gloria queda liberado y listo para formar un lote.')

# =====================================================================================================================
# CAPÍTULO 9 · LOTE, FERMENTACIÓN, SECADO E INVENTARIO (Carmen)
tarjeta('c9', 'capitulo', 'Capítulo 9 · Del cacao en baba al cacao seco', 'Lote, fermentación, secado e inventario', voz='Capítulo nueve. Del cacao en baba al cacao seco. Carmen arma el lote y registra los procesos.')
paso('c9-lote', 'd09-lote', rol=CARMEN,
    voz='En lotes, Carmen ve las entregas recibidas y liberadas que todavía tienen saldo. Un lote junta cacao de una o varias entregas. '
        'En asignar de la entrega de Gloria escribe cuántos kilos pasan al lote: los doscientos noventa y seis recibidos. Pulsa formar lote.')
paso('c9-lote-creado', 'd09-lote', rol=CARMEN,
    voz='El lote queda creado con su código. Desde aquí se ve de qué entregas salió, y de qué parcelas. El lote es el centro de la trazabilidad: todo lo que pase después se cuelga de él.')
paso('c9-proceso', 'd09-lote', rol=CARMEN,
    voz='Ahora la fermentación. En procesos, Carmen elige el tipo de proceso. Este campo es obligatorio y no viene elegido: hay que escoger fermentación a propósito. '
        'En producto de salida elige cacao fermentado y pulsa preparar proceso.')
paso('c9-reservar', 'd09-lote', rol=CARMEN,
    voz='Indica cuánto entra del lote, doscientos noventa y seis kilos, y pulsa iniciar proceso. Ese cacao queda reservado: nadie puede usarlo dos veces, ni sacarlo en otro proceso mientras tanto.')
paso('c9-cerrar', 'd09-lote', rol=CARMEN,
    voz='Al terminar la fermentación, registra la salida y la pérdida, en kilos. Salida más pérdida debe sumar lo que entró: es el balance de masa. La plataforma no deja cerrar si no cuadra. '
        'Pulsa cerrar proceso, y nace un lote nuevo de cacao fermentado, unido al anterior.')
paso('c9-secado', 'd09b-secado', rol=CARMEN,
    voz='Lo mismo con el secado: tipo de proceso secado, producto de salida cacao seco, entrada el cacao fermentado, y al cerrar, la salida, la pérdida de agua y la humedad final, por ejemplo siete por ciento. '
        'El resultado es el cacao seco listo para vender, con todo su camino registrado.')
paso('c9-inventario', 'd09b-secado', rol=CARMEN,
    voz='En inventario se ven las existencias por lote y por centro. El botón comprobar conciliación verifica que los movimientos y los saldos coincidan. '
        'Si algo no cuadra, no se corrige a mano: se registra un ajuste con su motivo, y queda auditado.')

# =====================================================================================================================
# CAPÍTULO 10 · RIESGO Y DEBIDA DILIGENCIA (Diana Ponce): el lote de Gloria todavía no pasa; DD-2026-00003 muestra el final del camino
tarjeta('c10', 'capitulo', 'Capítulo 10 · Riesgo y debida diligencia', 'Diana Ponce evalúa el lote y prepara el expediente', voz='Capítulo diez. Riesgo y debida diligencia. Diana Ponce evalúa el lote de cacao seco de Gloria.')
paso('c10-riesgo', 'd10-dd', rol=DIANA,
    voz='Diana abre el riesgo del lote de cacao seco y pulsa evaluar. La plataforma reúne todo lo que se sabe del origen: las parcelas y su ubicación, el análisis satelital y su suficiencia, los documentos revisados y la revisión legal. '
        'El resultado es una evaluación con número, que se guarda: si mañana cambia algo, se evalúa de nuevo y la anterior se conserva.')
paso('c10-factores', 'd10-dd', rol=DIANA,
    voz='Cada factor dice qué encontró y de dónde sale. Lo que no se sabe aparece como desconocido, nunca como bueno. '
        'Y una advertencia importante: un riesgo bajo no prueba que se cumpla la ley. Es una ayuda para decidir; la decisión la toma una persona, con evidencia.')
paso('c10-mitigacion', 'd10-dd', rol=DIANA,
    voz='Cuando la evaluación encuentra un hallazgo o un dato faltante, se registra una mitigación. En causa se elige el factor que lo originó; en responsable, quién lo resuelve; en acción, qué hará; en plazo, hasta cuándo; y en criterio de aceptación, cómo se sabrá que quedó resuelto. '
        'Por ejemplo, Diana le encarga a Rosa conseguir el certificado de uso del suelo del municipio, que todavía no está.')
paso('c10-expediente', 'd10-dd', rol=DIANA,
    voz='Ahora el expediente de debida diligencia. En la sección diligencia, elige el lote y escribe el alcance: qué cacao cubre y de qué parcela. Pulsa crear expediente.')
paso('c10-instantanea', 'd10-dd', rol=DIANA,
    voz='En el expediente pulsa capturar instantánea. Una instantánea congela todo lo que se sabe en ese momento y lo revisa por compuertas: origen, geolocalización, satélite, legalidad, documentos y riesgo. '
        'Cada compuerta dice si está cumplida, pendiente o bloqueada, y por qué.')
paso('c10-bloqueado', 'd10-dd', rol=DIANA,
    voz='El lote de Gloria todavía no pasa: faltan requisitos legales por acreditar, como el uso del suelo, y la mitigación sigue abierta. Por eso el botón para generar el paquete no avanza. '
        'Es exactamente lo que debe pasar: la plataforma no deja preparar un expediente con huecos. Cuando Rosa suba el certificado y Diana lo revise, se captura una nueva instantánea.')
paso('c10-ejemplo', 'd10-dd', rol=DIANA,
    voz='Para ver cómo termina el camino, abrimos otro expediente que ya lo completó: de de, guion, dos mil veintiséis, guion, cero cero cero cero tres. Su instantánea cuatro tuvo todas las compuertas cumplidas, quedó lista, se aprobó y se despachó. '
        'Hoy la lista lo muestra como desactualizado: después cambiaron reglas y datos de la organización. La plataforma no borra lo que pasó; avisa que, para un despacho nuevo, habría que capturar y aprobar otra instantánea. '
        'Y ojo con la palabra listo: significa preparado dentro de Terra Link. No es la declaración oficial ante la Unión Europea.')
paso('c10-paquete', 'd10-dd', rol=DIANA,
    voz='Con el expediente listo se genera el paquete de diligencia: incluye las parcelas con su geolocalización en formato yeison, el índice de evidencias y la huella de la instantánea. '
        'Ese paquete se entrega al importador europeo, que es quien presenta la declaración de diligencia debida en el sistema oficial de la Unión Europea, llamado TRACES. Y arriba, este aviso indica en qué embarque se despachó ese cacao.')

# =====================================================================================================================
# CAPÍTULO 11 · EMBARQUE Y DESPACHO (Carmen)
tarjeta('c11', 'capitulo', 'Capítulo 11 · El embarque', 'Carmen Zambrano prepara y despacha la exportación', voz='Capítulo once. El embarque. En este ejemplo, la propia cooperativa exporta, y lo hace Carmen.')
tarjeta('c11-tabla', 'docs', 'Documentos de exportación', items=[
    'Certificado fitosanitario|Agrocalidad, tras la inspección del cacao|Exportación|Responsable EUDR / comprador',
    'Declaración aduanera de exportación (DAE)|SENAE, por el sistema ECUAPASS|Exportación (o su agente)|Aduana',
    'Factura comercial|Comprobante electrónico autorizado por el SRI|Exportación|Comprador',
    'Lista de empaque|La prepara el exportador|Exportación|Comprador',
    'Documento de transporte (conocimiento de embarque)|La naviera o la aerolínea|Exportación|Comprador',
    'Certificado de origen y de calidad|Entidad autorizada; laboratorio|Exportación|Comprador'],
    voz='Primero, los documentos de un embarque y de dónde salen. El certificado fitosanitario lo emite Agrocalidad, después de inspeccionar el cacao. '
        'La declaración aduanera de exportación, la de a e, se presenta en la Aduana, el senae, a través del sistema ecuapass, normalmente por el agente de aduana. '
        'La factura comercial es un comprobante electrónico autorizado por el ese erre i. La lista de empaque la prepara el exportador. El conocimiento de embarque lo emite la naviera, o la guía aérea, la aerolínea. '
        'Y el certificado de origen y el de calidad, una entidad autorizada y un laboratorio. Todos los sube quien gestiona la exportación.')
paso('c11-embarque', 'd11-embarque', rol=CARMEN,
    voz='Este es el embarque e eme be, guion, dos mil veintiséis, guion, cero cero cero cero tres. Arriba, su estado: despachado. Debajo, qué lotes lleva, con su expediente aprobado, y cuántos kilos de cada uno.')
paso('c11-docs', 'd11-embarque', rol=CARMEN,
    voz='En documentos de exportación están los papeles que acabamos de ver, cada uno con su tipo, su versión y su revisión. Se suben igual que los de la productora: tipo, título, emisor, fechas y archivo.')
paso('c11-comprobaciones', 'd11-embarque', rol=CARMEN,
    voz='Y aquí, comprobaciones al despachar. Antes de despachar, la plataforma revisa que cada lote tenga su paquete de diligencia aprobado, vigente y exportado, que los kilos estén reservados en el centro de salida, que la calidad esté liberada y que el origen esté completo. '
        'Al despachar, guarda esa revisión tal como estaba en ese momento. Por eso, después, se ve lo que se cumplió al despachar, aunque luego cambie algo en otro lugar.')
paso('c11-despacho', 'd11-embarque', rol=CARMEN,
    voz='El despacho descuenta los kilos del inventario de una sola vez: no se puede despachar dos veces el mismo cacao, ni dejar un saldo negativo. Si algo falla a la mitad, no se aplica nada.')

# =====================================================================================================================
# CAPÍTULO 12 · EL COMPRADOR EUROPEO Y EL CONSUMIDOR
LUKAS = 'Lukas Weber · Comprador · Chocolates Europa'
CONSUMIDOR = 'Consumidor · sin cuenta'
tarjeta('c12', 'capitulo', 'Capítulo 12 · El comprador y el consumidor', 'Lukas Weber, en Europa, y quien compra el chocolate', voz='Capítulo doce. El comprador europeo y el consumidor.')
paso('c12-portal', 'd12-comprador', rol=LUKAS,
    voz='Lukas Weber trabaja en Chocolates Europa, el importador. Entra a su portal en Terra Link. No ve la cooperativa por dentro: solo lo que la cooperativa decidió compartir con él, y solo mientras esa concesión siga vigente.')
paso('c12-paquete', 'd12-comprador', rol=LUKAS,
    voz='Aquí recibe el paquete de diligencia del lote: puede revisarlo y descargarlo para preparar su declaración en TRACES. La declaración la presenta él, no la plataforma.')
paso('c12-pasaporte', 'd12-comprador', rol=LUKAS,
    voz='También recibe una propuesta de pasaporte de origen: una página pública para el consumidor. Necesita dos autorizaciones: la exportadora propone qué se muestra, y el comprador lo aprueba con su marca y su producto. '
        'Solo se muestra lo autorizado: nunca nombres de productores, coordenadas exactas ni códigos internos.')
paso('c12-etiqueta', 'd12-comprador', rol=LUKAS,
    voz='Con el pasaporte aprobado se genera el código cu erre y la hoja de etiquetas para imprimir en el empaque. Importante: en esta demostración la dirección es local; antes de imprimir de verdad, debe apuntar al dominio público definitivo.')
paso('c12-consumidor', 'd12b-consumidor', rol=CONSUMIDOR,
    voz='Y este es el consumidor, en una tienda en Europa. Escanea el código del chocolate con su teléfono, sin cuenta ni contraseña, y ve de dónde viene el cacao: el país, la región, el tipo de cacao y el camino que recorrió.')
paso('c12-idiomas', 'd12b-consumidor', rol=CONSUMIDOR,
    voz='La página está en español, inglés y alemán. Y dice con claridad lo que no es: no es un certificado ni una declaración de cumplimiento del reglamento.')

# =====================================================================================================================
# CAPÍTULO 13 · ASISTENTE DE IA CON EL CONECTOR MCP (descarga desde la web oficial)
tarjeta('c13', 'capitulo', 'Capítulo 13 · Consultar Terra Link desde un asistente de IA', 'El conector se descarga de la web oficial', voz='Capítulo trece. Consultar Terra Link desde un asistente de inteligencia artificial.')
tarjeta('c13-que', 'lista', 'Qué es el conector', items=[
    'Un archivo que se instala en Claude Desktop y le permite consultar Terra Link',
    'Solo lectura: no puede crear, cambiar ni borrar nada',
    'Ve únicamente lo que su rol puede ver, con un token personal que usted puede revocar',
    'Sirve para preguntar en lenguaje natural: «¿qué lotes tienen brechas?»'],
    voz='¿Qué es el conector? Es un archivo que se instala en Claude Desktop, el asistente de inteligencia artificial, y le permite consultar Terra Link. Técnicamente se llama eme ce pe. '
        'Es de solo lectura: no puede crear, cambiar ni borrar nada. Y ve únicamente lo que su rol puede ver, usando un token personal que usted puede revocar cuando quiera. '
        'Sirve para hacer preguntas en lenguaje normal, como: ¿qué lotes tienen brechas en su expediente?')
paso('c13-web', 'd13-web',
    voz='El conector se descarga de la página web oficial de Agrodevec. Arriba, en la página de inicio, este anuncio dice: conecte Claude o ChatGPT a su trazabilidad, descargue el conector. Al pulsarlo, la página baja a la sección nuevo en Terra Link.')
paso('c13-descarga', 'd13-web',
    voz='Aquí está el recuadro del conector de Terra Link para Claude Desktop. Indica la versión, el tamaño y que trae catorce consultas de solo lectura. También muestra una huella, llamada ese ache a doscientos cincuenta y seis, que sirve a su equipo técnico para comprobar que el archivo es el original. '
        'Pulse descargar conector. Se descarga un archivo llamado terra guion link punto eme ce pe be. Guárdelo en su computadora.')
paso('c13-token', 'd13-token', rol=DIANA,
    voz='Segundo paso: el token. Diana entra a mi cuenta, en Terra Link, y busca acceso para asistentes de inteligencia artificial. En nombre del token escribe para qué lo usará, por ejemplo, asistente de la oficina, y pulsa crear token de solo lectura. '
        'El token se muestra una sola vez: hay que copiarlo en ese momento. En este video aparece difuminado, porque es como una contraseña: nunca se comparte.')
tarjeta('c13-instalar', 'lista', 'Instalar el conector en Claude Desktop', items=[
    '1 · Doble clic al archivo terra-link.mcpb (o arrastrarlo a Claude Desktop › Configuración › Extensiones)',
    '2 · Pulsar «Instalar»',
    '3 · Pegar el token y revisar la dirección de Terra Link que propone',
    '4 · Listo: en una conversación nueva, Claude ya puede consultar Terra Link'],
    voz='Tercer paso: instalar. Haga doble clic en el archivo descargado, o arrástrelo a Claude Desktop, en configuración, extensiones. Pulse instalar. '
        'El instalador le pide el token: péguelo, y revise que la dirección de Terra Link sea la de su organización. Con eso termina. En una conversación nueva, Claude ya puede consultar la plataforma.')
tarjeta('c13-chat', 'chat', 'Una consulta real', items=[],
    voz='Así se ve una consulta. Diana pregunta por el panorama de su organización, y el asistente responde con los datos reales de Terra Link: cuántos expedientes hay y en qué estado, cómo van las evaluaciones de riesgo de los lotes y cuántas tareas tiene pendientes. Fíjese en el aviso final: los datos llegan minimizados, sin nombres ni coordenadas, y lo desconocido sigue siendo desconocido. '
        'El asistente ayuda a encontrar y resumir información, pero no decide: las revisiones y las aprobaciones siguen siendo de las personas autorizadas, dentro de la plataforma.')
paso('c13-revocar', 'd13-token', rol=DIANA,
    voz='Si un día deja de usarlo, o cree que alguien vio su token, vuelva a mi cuenta y pulse revocar. Desde ese momento, el conector deja de funcionar con ese token.')

# =====================================================================================================================
# CAPÍTULO 14 · LA AUDITORÍA (Silvia)
SILVIA = 'Silvia Andrade · Auditora · Cooperativa Río Verde'
tarjeta('c14', 'capitulo', 'Capítulo 14 · La auditoría', 'Silvia Andrade revisa sin cambiar nada', voz='Capítulo catorce. La auditoría. Silvia Andrade, la auditora, revisa sin poder cambiar nada.')
paso('c14-auditoria', 'd14-silvia', rol=SILVIA,
    voz='En auditoría, Silvia ve cada acción importante: quién la hizo, cuándo, sobre qué registro y con qué motivo. Aquí aparece todo lo que vimos hoy: el registro de Gloria, la asignación de Rosa, las subidas, las revisiones de Diana y la entrega.')
paso('c14-filtros', 'd14-silvia', rol=SILVIA,
    voz='Puede filtrar por persona, por tipo de acción o por fechas, y abrir cada registro para ver el antes y el después. Nada de esto se puede editar ni borrar, ni siquiera por la administración.')
paso('c14-lote', 'd14-silvia', rol=SILVIA,
    voz='Y puede recorrer un lote de punta a punta: de qué entregas salió, de qué parcelas, qué procesos tuvo y a qué embarque fue. Es la prueba de que la información se sostiene sola.')

# =====================================================================================================================
# CIERRE
tarjeta('cierre-resumen', 'lista', 'Lo que vimos', items=[
    'La cooperativa registra a la productora y sus documentos', 'La técnica ubica la parcela y sube los soportes de la tierra',
    'La responsable EUDR revisa, analiza el satélite y la legalidad', 'El acopio pesa y controla la calidad; el lote sigue cada proceso',
    'El expediente reúne todo; el comprador presenta la declaración', 'El consumidor ve el origen; la auditoría lo comprueba'],
    voz='Recapitulemos. La cooperativa registra a la productora y sus documentos. La técnica ubica la parcela y sube los soportes de la tierra. La responsable del reglamento europeo revisa, analiza el satélite y la legalidad. '
        'El acopio pesa y controla la calidad, y el lote sigue cada proceso. El expediente reúne todo, y el comprador presenta la declaración oficial. El consumidor ve el origen, y la auditoría lo comprueba.')
tarjeta('cierre-limites', 'lista', 'Lo que Terra Link no hace', items=[
    'No presenta la declaración oficial ante la Unión Europea: eso lo hace el operador en TRACES',
    'No certifica el cumplimiento del reglamento: prepara y ordena la evidencia',
    'No decide con el satélite ni con la IA: decide una persona autorizada, con evidencia',
    'Las instituciones mencionadas son orientativas: confirme siempre los requisitos vigentes'],
    voz='Y para ser claros, lo que Terra Link no hace. No presenta la declaración oficial ante la Unión Europea: eso lo hace el operador en TRACES. No certifica el cumplimiento del reglamento: prepara y ordena la evidencia para que una persona decida. '
        'No decide con el satélite ni con la inteligencia artificial. Y las instituciones que mencionamos son una orientación: confirme siempre los requisitos vigentes con cada entidad.')
tarjeta('cierre', 'portada', 'Gracias por acompañarnos', 'Terra Link · iniciativa AGRODEVEC',
    voz='Gracias por acompañarnos en este recorrido. Si quiere probar Terra Link con su propia organización, solicite su demostración en nuestra página web. Hasta pronto.')

if __name__ == '__main__':
    destino = sys.argv[1]
    os.makedirs(destino, exist_ok=True)
    json.dump(E, open(os.path.join(destino, 'guion.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(E), 'entradas ·', sum(len(e['voz'].split()) for e in E), 'palabras')
