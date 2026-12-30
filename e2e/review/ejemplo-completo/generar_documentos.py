"""Genera los documentos FICTICIOS del ejemplo completo (PDF y JPG) a partir de una especificación JSON.

    python3 generar_documentos.py especificacion.json carpeta_salida

Cada documento lleva, de forma visible e imposible de recortar sin notarse, la marca «EJEMPLO — DOCUMENTO FICTICIO»:
marca de agua diagonal repetida, encabezado y pie. No reproduce escudos, sellos, firmas ni formatos oficiales reales;
los emisores y números son inventados. Sirve solo para demostrar el funcionamiento de Terra Link.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

MARCA = 'EJEMPLO — DOCUMENTO FICTICIO'
AVISO = ('Documento generado para demostrar Terra Link. No tiene validez legal, no fue emitido por ninguna autoridad '
         'y sus datos son inventados.')
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FUENTE_B = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def _envolver(c, texto, fuente, tam, ancho):
    lineas, actual = [], ''
    for palabra in str(texto).split():
        prueba = (actual + ' ' + palabra).strip()
        if c.stringWidth(prueba, fuente, tam) > ancho:
            lineas.append(actual)
            actual = palabra
        else:
            actual = prueba
    if actual:
        lineas.append(actual)
    return lineas


def pdf(doc, salida):
    c = canvas.Canvas(str(salida), pagesize=A4)
    c.setTitle(f"{doc['title']} ({MARCA})")
    c.setAuthor('Terra Link · ejemplo')
    ancho, alto = A4
    # Marca de agua diagonal repetida
    c.saveState()
    c.setFillColor(colors.Color(0.85, 0.1, 0.1, alpha=0.13))
    c.setFont('Helvetica-Bold', 30)
    c.translate(ancho / 2, alto / 2)
    c.rotate(35)
    for y in range(-500, 520, 120):
        c.drawCentredString(0, y, MARCA)
    c.restoreState()
    # Franja superior
    c.setFillColor(colors.HexColor('#B3261E'))
    c.rect(0, alto - 16 * mm, ancho, 16 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont('Helvetica-Bold', 13)
    c.drawCentredString(ancho / 2, alto - 10 * mm, MARCA)
    # Emisor y título
    y = alto - 30 * mm
    c.setFillColor(colors.HexColor('#444444'))
    c.setFont('Helvetica', 10)
    c.drawString(20 * mm, y, doc.get('issuer', 'Emisor ficticio'))
    y -= 10 * mm
    c.setFillColor(colors.black)
    c.setFont('Helvetica-Bold', 16)
    for linea in _envolver(c, doc['title'], 'Helvetica-Bold', 16, ancho - 40 * mm):
        c.drawString(20 * mm, y, linea)
        y -= 7 * mm
    c.setFont('Helvetica', 9)
    c.setFillColor(colors.HexColor('#666666'))
    c.drawString(20 * mm, y, f"N.º {doc.get('number', 'EJ-0000')} · emitido {doc.get('issued', '')}"
                 + (f" · vence {doc['expires']}" if doc.get('expires') else ''))
    y -= 10 * mm
    # Tabla de datos
    c.setFillColor(colors.black)
    for clave, valor in doc.get('fields', []):
        c.setFont('Helvetica-Bold', 10)
        c.drawString(20 * mm, y, f'{clave}:')
        c.setFont('Helvetica', 10)
        for i, linea in enumerate(_envolver(c, valor, 'Helvetica', 10, ancho - 95 * mm)):
            c.drawString(75 * mm, y - i * 5 * mm, linea)
            n = i
        y -= (n + 1) * 5 * mm + 2 * mm
    # Cuerpo
    if doc.get('body'):
        y -= 4 * mm
        c.setFont('Helvetica', 10)
        for parrafo in doc['body']:
            for linea in _envolver(c, parrafo, 'Helvetica', 10, ancho - 40 * mm):
                c.drawString(20 * mm, y, linea)
                y -= 5 * mm
            y -= 3 * mm
    # Firma ficticia (texto, no una firma real)
    y = max(y - 12 * mm, 45 * mm)
    c.line(20 * mm, y, 80 * mm, y)
    c.setFont('Helvetica', 8)
    c.drawString(20 * mm, y - 4 * mm, doc.get('signer', 'Firma ficticia de ejemplo'))
    # Pie
    c.setFillColor(colors.HexColor('#B3261E'))
    c.rect(0, 0, ancho, 20 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont('Helvetica-Bold', 9)
    c.drawCentredString(ancho / 2, 13 * mm, MARCA)
    c.setFont('Helvetica', 7)
    for i, linea in enumerate(_envolver(c, AVISO, 'Helvetica', 7, ancho - 30 * mm)):
        c.drawCentredString(ancho / 2, 8 * mm - i * 3.2 * mm, linea)
    c.showPage()
    c.save()


def _marca_imagen(img):
    capa = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    f = ImageFont.truetype(FUENTE_B, max(18, img.width // 22))
    for y in range(-img.height, img.height * 2, img.height // 4):
        d.text((-40, y), (MARCA + '   ') * 3, font=f, fill=(200, 20, 20, 70))
    capa = capa.rotate(25, expand=False)
    img = Image.alpha_composite(img.convert('RGBA'), capa)
    d = ImageDraw.Draw(img)
    banda = max(30, img.height // 12)
    d.rectangle([0, 0, img.width, banda], fill=(179, 38, 30, 255))
    d.rectangle([0, img.height - banda, img.width, img.height], fill=(179, 38, 30, 255))
    fb = ImageFont.truetype(FUENTE_B, int(banda * 0.55))
    for yy in (int(banda * 0.2), img.height - banda + int(banda * 0.2)):
        w = d.textlength(MARCA, font=fb)
        d.text(((img.width - w) / 2, yy), MARCA, font=fb, fill='white')
    return img.convert('RGB')


def cedula(doc, salida):
    img = Image.new('RGB', (1012, 638), (232, 240, 236))
    d = ImageDraw.Draw(img)
    fb, f, fs = ImageFont.truetype(FUENTE_B, 28), ImageFont.truetype(FUENTE, 24), ImageFont.truetype(FUENTE, 18)
    d.rounded_rectangle([10, 10, 1002, 628], radius=30, outline=(90, 120, 100), width=4)
    d.text((60, 70), 'DOCUMENTO DE IDENTIDAD DE EJEMPLO', font=fb, fill=(40, 60, 50))
    d.text((60, 108), 'Emisor ficticio · no es un documento oficial', font=fs, fill=(90, 90, 90))
    # Silueta genérica (no es una foto de una persona)
    d.rounded_rectangle([60, 160, 300, 470], radius=12, fill=(200, 210, 205), outline=(120, 130, 125), width=2)
    d.ellipse([125, 190, 235, 300], fill=(150, 160, 155))
    d.rounded_rectangle([95, 310, 265, 460], radius=60, fill=(150, 160, 155))
    y = 170
    for clave, valor in doc.get('fields', []):
        d.text((340, y), clave.upper(), font=fs, fill=(90, 90, 90))
        d.text((340, y + 22), str(valor), font=f, fill=(20, 20, 20))
        y += 62
    final = _marca_imagen(img.convert('RGBA'))
    if str(salida).endswith('.pdf'):  # copia escaneada: la imagen dentro de un PDF (las evidencias del productor son PDF)
        jpg = Path(str(salida)[:-4] + '.jpg')
        final.save(jpg, 'JPEG', quality=88)
        c = canvas.Canvas(str(salida), pagesize=A4)
        c.setTitle(f"{doc['title']} ({MARCA})")
        ancho, alto = A4
        c.setFont('Helvetica-Bold', 12)
        c.drawCentredString(ancho / 2, alto - 25 * mm, f"Copia simple — {MARCA}")
        c.drawImage(str(jpg), 25 * mm, alto - 25 * mm - 100 * mm, width=160 * mm, height=100 * mm)
        c.setFont('Helvetica', 8)
        c.drawCentredString(ancho / 2, alto - 135 * mm, AVISO[:110])
        c.showPage()
        c.save()
    else:
        final.save(salida, 'JPEG', quality=88)


def foto(doc, salida):
    ancho, alto = 1280, 853
    img = Image.new('RGB', (ancho, alto))
    d = ImageDraw.Draw(img)
    for y in range(alto):  # cielo a suelo
        t = y / alto
        col = (int(150 - 90 * t), int(200 - 60 * t), int(235 - 190 * t)) if t < 0.42 else (int(70 - 30 * t), int(120 - 40 * t), int(45 - 10 * t))
        d.line([(0, y), (ancho, y)], fill=col)
    semilla = sum(map(ord, doc['title']))
    for i in range(14):  # árboles de cacao esquemáticos con sombra
        x = (semilla * (i + 3) * 37) % ancho
        base = int(alto * 0.62) + (i * 23) % 120
        d.rectangle([x - 8, base - 110, x + 8, base], fill=(92, 64, 40))
        d.ellipse([x - 75, base - 230, x + 75, base - 80], fill=(34 + i * 3, 100 + i * 4, 40))
        for k in range(3):
            d.ellipse([x - 12 + k * 9, base - 95 + k * 14, x + 2 + k * 9, base - 70 + k * 14], fill=(200, 140, 40))
    f = ImageFont.truetype(FUENTE_B, 26)
    fs = ImageFont.truetype(FUENTE, 20)
    d.rectangle([0, alto - 150, ancho, alto - 60], fill=(0, 0, 0))
    d.text((24, alto - 140), doc['title'], font=f, fill='white')
    d.text((24, alto - 100), ' · '.join(f'{k}: {v}' for k, v in doc.get('fields', [])), font=fs, fill=(220, 220, 220))
    _marca_imagen(img.convert('RGBA')).save(salida, 'JPEG', quality=85)


def main():
    especificacion, carpeta = Path(sys.argv[1]), Path(sys.argv[2])
    carpeta.mkdir(parents=True, exist_ok=True)
    for doc in json.loads(especificacion.read_text(encoding='utf-8')):
        destino = carpeta / doc['file']
        {'pdf': pdf, 'cedula': cedula, 'foto': foto}[doc.get('kind', 'pdf')](doc, destino)
    print(f'generados en {carpeta}')


if __name__ == '__main__':
    main()
