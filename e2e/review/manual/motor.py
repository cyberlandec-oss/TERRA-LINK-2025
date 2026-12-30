"""Motor del manual de usuario: HTML con estilo Terra Link → PDF con Chromium (Playwright).

Las capturas se toman con capturas.mjs (solo lectura) y los fotogramas salen del video didáctico.
Nada de esto contiene credenciales: las contraseñas viven solo en CREDENCIALES.csv (ignorado por git).
"""
import html, os, re, subprocess, json
from PIL import Image

SCR = '/tmp/claude-0/s/851102627085/scratchpad/manual/'
IMG, VID, BUILD = SCR + 'img/', SCR + 'vid/', SCR + 'build/'
os.makedirs(BUILD, exist_ok=True)
AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '../../..'))

partes, toc = [], []          # cuerpo HTML y entradas del índice (nivel, número, título, ancla)
_n_img = [0]


def esc(t):
    return html.escape(t, quote=False)


def md(t):
    """Marcado mínimo: **negrita**, «texto» queda tal cual, `codigo`."""
    t = esc(t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'`(.+?)`', r'<code>\1</code>', t)
    return t


def ancla(num):
    return 'sec-' + re.sub(r'[^0-9a-zA-Z]', '-', num)


def parte(num, titulo, bajada):
    toc.append((0, num, titulo, ancla(num)))
    partes.append(f'<section class="parte" id="{ancla(num)}"><div class="parte-n">Parte {esc(num)}</div>'
                  f'<span class="mk">§§{ancla(num)}§§</span><h1 class="parte-t">{esc(titulo)}</h1><p class="parte-b">{md(bajada)}</p></section>')


def cap(num, titulo, lead=None, rol=None):
    toc.append((1, num, titulo, ancla(num)))
    chip = f'<span class="chip">{esc(rol)}</span>' if rol else ''
    partes.append(f'<span class="mk">§§{ancla(num)}§§</span><h2 class="cap" id="{ancla(num)}"><span class="num">{esc(num)}</span>{esc(titulo)}{chip}</h2>')
    if lead:
        partes.append(f'<p class="lead">{md(lead)}</p>')


def sec(num, titulo):
    toc.append((2, num, titulo, ancla(num)))
    partes.append(f'<span class="mk">§§{ancla(num)}§§</span><h3 class="sec" id="{ancla(num)}"><span class="num">{esc(num)}</span>{esc(titulo)}</h3>')


def sub(titulo):
    partes.append(f'<h4>{esc(titulo)}</h4>')


def p(*textos):
    for t in textos:
        partes.append(f'<p>{md(t)}</p>')


def lista(items, ordenada=False):
    tag = 'ol' if ordenada else 'ul'
    partes.append(f'<{tag}>' + ''.join(f'<li>{md(i)}</li>' for i in items) + f'</{tag}>')


def pasos(items):
    """Pasos numerados con el estilo de procedimiento."""
    partes.append('<ol class="pasos">' + ''.join(f'<li>{md(i)}</li>' for i in items) + '</ol>')


def tabla(cab, filas, anchos=None, clase=''):
    col = ''.join(f'<col style="width:{a}">' for a in anchos) if anchos else ''
    th = ''.join(f'<th>{esc(c)}</th>' for c in cab)
    tr = ''.join('<tr>' + ''.join(f'<td>{md(str(c))}</td>' for c in f) + '</tr>' for f in filas)
    partes.append(f'<table class="t {clase}"><colgroup>{col}</colgroup><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>')


def campos(filas, titulo='Campos del formulario'):
    """filas: (campo, qué va y cómo llenarlo, ejemplo de la demo, obligatorio)."""
    partes.append(f'<div class="campos-t">{esc(titulo)}</div>')
    tabla(['Campo', 'Qué va y cómo llenarlo correctamente', 'Ejemplo en la demo', '¿Oblig.?'],
          filas, ['18%', '47%', '22%', '13%'], 'campos')


def docs(filas, titulo='Documentos que se suben'):
    """filas: (documento, quién lo emite / dónde se consigue, quién lo sube, quién lo revisa, vigencia)."""
    partes.append(f'<div class="campos-t">{esc(titulo)}</div>')
    tabla(['Documento', 'Quién lo emite · dónde se consigue', 'Quién lo sube', 'Quién lo revisa', 'Vigencia'],
          filas, ['22%', '33%', '16%', '16%', '13%'], 'docs')


def nota(tipo, titulo, texto):
    """tipo: info · alerta · venta · limite · ok"""
    cuerpo = ''.join(f'<p>{md(t)}</p>' for t in (texto if isinstance(texto, list) else [texto]))
    partes.append(f'<div class="nota {tipo}"><div class="nota-t">{esc(titulo)}</div>{cuerpo}</div>')


def venta(texto):
    nota('venta', 'Cómo contárselo al cliente', texto)


def _prep(origen, alto_max, y0=0):
    """Recorta una franja de la captura (desde y0 px, alto = ancho × alto_max) y la guarda como JPEG liviano."""
    im = Image.open(origen).convert('RGB')
    w, h = im.size
    if y0 == 'fin':
        y0 = max(0, h - int(w * alto_max))
    lim = int(w * alto_max)
    im = im.crop((0, y0, w, min(h, y0 + lim)))
    if w > 1600:
        im = im.resize((1600, int(im.height * 1600 / w)))
    _n_img[0] += 1
    dest = f'{BUILD}i{_n_img[0]:03d}.jpg'
    im.save(dest, quality=82, optimize=True)
    return dest


def img(nombre, pie, alto=0.62, ancho='100%', movil=False, y0=0):
    origen = (VID + nombre) if nombre.endswith('.jpg') else (IMG + nombre)
    if not os.path.exists(origen):
        raise FileNotFoundError(origen)
    dest = _prep(origen, 2.2 if movil else alto, y0)
    w = '46%' if movil else ancho
    partes.append(f'<figure style="width:{w}"><img src="file://{dest}"><figcaption>{md(pie)}</figcaption></figure>')


def img2(a, b, pie, alto=0.62):
    """Dos capturas lado a lado."""
    da, db = _prep(IMG + a if not a.endswith('.jpg') else VID + a, alto), _prep(IMG + b if not b.endswith('.jpg') else VID + b, alto)
    partes.append(f'<figure class="dos"><div><img src="file://{da}"><img src="file://{db}"></div><figcaption>{md(pie)}</figcaption></figure>')


def salto():
    partes.append('<div class="salto"></div>')


CSS = open(os.path.join(AQUI, 'manual.css'), encoding='utf-8').read()


def documento(cuerpo, clase=''):
    return f'<!doctype html><html lang="es"><head><meta charset="utf-8"><style>{CSS}</style></head><body class="{clase}">{cuerpo}</body></html>'


def indice_html(paginas):
    filas = []
    for nivel, num, tit, an in toc:
        pg = paginas.get(an, '')
        if nivel == 0:
            filas.append(f'<div class="ti p0"><span>Parte {esc(num)} · {esc(tit)}</span><span class="pg">{pg}</span></div>')
        elif nivel == 1:
            filas.append(f'<div class="ti p1"><span><b>{esc(num)}</b> {esc(tit)}</span><span class="dots"></span><span class="pg">{pg}</span></div>')
        else:
            filas.append(f'<div class="ti p2"><span>{esc(num)} {esc(tit)}</span><span class="dots"></span><span class="pg">{pg}</span></div>')
    return '<section class="indice"><h1 class="ind-t">Índice</h1>' + ''.join(filas) + '</section>'


def pdf(html_path, out, pie):
    subprocess.run(['node', os.path.join(AQUI, 'pdf.mjs'), html_path, out, '1' if pie else '0'], check=True, cwd=RAIZ)


def paginas_de(pdf_path):
    """Localiza en qué página del cuerpo cae cada ancla: busca el marcador invisible ⟦ancla⟧."""
    import pdfplumber
    res = {}
    with pdfplumber.open(pdf_path) as doc:
        for i, pg in enumerate(doc.pages, 1):
            txt = ''.join(c['text'] for c in pg.chars if c.get('size', 9) < 3)
            for m in re.findall(r'§§(sec-[0-9A-Za-z-]+)§§', txt):
                res.setdefault(m, i)
    return res
