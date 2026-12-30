"""Genera el manual de usuario en PDF. Uso: python3 e2e/review/manual/manual.py [salida.pdf]
Requisitos: capturas en SCR/img (capturas.mjs), fotogramas en SCR/vid, roles.json (catálogo de permisos)."""
import sys, datetime
from pypdf import PdfReader, PdfWriter
import motor
from motor import *
import parte1
MODULOS = [parte1]
for extra in ('parte2', 'parte3', 'parte4'):
    try:
        MODULOS.append(__import__(extra))
    except ModuleNotFoundError:
        pass

SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'entregables/terra-link-manual-de-usuario.pdf')
for m in MODULOS:
    m.generar()
cuerpo = documento(''.join(motor.partes))
open(BUILD + 'cuerpo.html', 'w').write(cuerpo)
pdf(BUILD + 'cuerpo.html', BUILD + 'cuerpo.pdf', True)
paginas = paginas_de(BUILD + 'cuerpo.pdf')
faltan = [a for _, _, _, a in toc if a not in paginas]
if faltan:
    print('Sin página localizada:', faltan[:10])
hoy = datetime.date.today().strftime('%d/%m/%Y')
logo = os.path.join(RAIZ, 'apps/web/public/brand/terra-link-lockup-oficial-blanco.svg')
portada = f'''<section class="portada"><div class="anillo"></div><img class="logo" src="file://{logo}">
<div class="k">Manual de usuario · Equipo comercial</div><h1>Terra Link,<br>rol por rol y paso a paso</h1>
<p class="b">Todo lo que se hace, lo que se llena y los documentos que se suben en cada eslabón de la cadena del cacao, incluida la administración de la plataforma. Para asesorar a cada cliente con respuestas precisas.</p>
<div class="meta"><span>AGRODEVEC · Uso interno</span><span>Edición del {hoy} · capturas de la demostración local</span></div></section>'''
como = '''<section class="pagfront"><h1>Cómo usar este manual</h1>
<p>Este manual está pensado para el equipo de ventas y de asesoría. Explica, pantalla por pantalla, qué hace cada persona en Terra Link, qué se escribe en cada campo, qué documento se sube, quién lo emite, dónde se consigue y quién lo revisa.</p>
<ul><li><b>Parte I · Conocer Terra Link:</b> propuesta de valor, la cadena, las personas de la demo, los roles y las reglas comunes.</li>
<li><b>Parte II · El superusuario:</b> la administración de la plataforma, que no aparece en el video.</li>
<li><b>Parte III · El administrador de la organización:</b> configuración, miembros, documentos de la organización, concesiones, integraciones.</li>
<li><b>Parte IV · Rol por rol en la cadena:</b> supervisor, técnica de campo, productora, responsable EUDR, recepción, calidad, lotes y procesos, exportación, comprador, consumidor y auditoría.</li>
<li><b>Parte V · El conector MCP:</b> descargarlo desde la web oficial, crear el token, instalarlo y consultar.</li>
<li><b>Parte VI · Guía comercial:</b> preguntas frecuentes, objeciones, catálogo maestro de documentos, guion de demostración y glosario.</li></ul>
<div class="nota venta"><div class="nota-t">Recuadros dorados</div><p>«Cómo contárselo al cliente»: frases y argumentos listos para la conversación comercial.</p></div>
<div class="nota alerta"><div class="nota-t">Recuadros rojos</div><p>Errores frecuentes o acciones que no se pueden deshacer.</p></div>
<div class="nota limite"><div class="nota-t">Recuadros azules</div><p>Límites: lo que Terra Link no hace o no promete. Respételos siempre en la venta.</p></div>
<div class="nota limite"><div class="nota-t">Aviso importante</div><p>Las capturas son de la instalación de demostración, con organizaciones, personas y documentos ficticios. Las instituciones ecuatorianas mencionadas (Registro Civil, SRI, Registro de la Propiedad, MAATE/SUIA, GAD municipal, IESS, Agrocalidad, SENAE/ECUAPASS, MAG) son una orientación: confirme siempre los requisitos vigentes con cada entidad. Terra Link no certifica conformidad con el EUDR ni presenta la DDS.</p></div>
<p>Terra Link evoluciona: si una pantalla de un cliente no coincide exactamente con este manual, prevalece lo que muestra la plataforma.</p></section>'''
front = documento(portada + como + indice_html(paginas), 'front')
open(BUILD + 'front.html', 'w').write(front)
pdf(BUILD + 'front.html', BUILD + 'front.pdf', False)
w = PdfWriter()
for f in ('front.pdf', 'cuerpo.pdf'):
    for pg in PdfReader(BUILD + f).pages:
        w.add_page(pg)
w.add_metadata({'/Title': 'Terra Link · Manual de usuario para el equipo comercial', '/Author': 'AGRODEVEC', '/Subject': 'Manual rol por rol'})
os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
with open(SALIDA, 'wb') as fh:
    w.write(fh)
print('PDF', SALIDA, len(PdfReader(SALIDA).pages), 'páginas', os.path.getsize(SALIDA) // 1024, 'KB')
