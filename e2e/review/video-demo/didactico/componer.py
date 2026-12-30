# Compositor del video didáctico: cada paso es el tramo de su toma entre su marca y la siguiente, a velocidad 1×, con su voz;
# cada tarjeta es su fondo con su voz. Uso: python3 componer.py [id …]  (sin ids: todos, y concatena con la lista de capítulos)
import json, os, subprocess, sys
D = '/tmp/claude-0/s/851102627085/scratchpad/video/didactico/'; T = '/tmp/claude-0/s/851102627085/scratchpad/video/tomas/'
G = json.load(open(D + 'guion.json')); MOVIL = {'d05-ana', 'd12b-consumidor'}
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode().strip())
marcas = {}
def tramo(toma, pid):
    if toma not in marcas: marcas[toma] = json.load(open(f'{T}marcas-{toma}.json'))
    m = marcas[toma]; i = [k for k, _ in m].index(pid); return m[i][1], m[i + 1][1]
solo = sys.argv[1:]; lista = []; capitulos = []; t = 0.0
COD = ['-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2']
for e in G:
    out = f"{D}seg/{e['id']}.mp4"; lista.append(out)
    if e['tipo'] == 'tarjeta' and e['layout'] in ('capitulo', 'portada') and not e['id'].startswith('cierre'):
        capitulos.append((t, e['titulo'] if e['layout'] == 'capitulo' else 'Introducción'))
    hacer = (not solo and not os.path.exists(out)) or e['id'] in solo
    if hacer:
        voz = f"{D}voz/{e['id']}.wav"; V = dur(voz); fondo = f"{D}fondos/{e['id']}.png"
        if e['tipo'] == 'tarjeta':
            PRE = 0.5; Dd = V + PRE + (1.8 if e['layout'] in ('portada', 'capitulo') else 1.3)
            fc = f"[0:v]format=yuv420p,fade=in:st=0:d=0.5,fade=out:st={Dd-0.5:.2f}:d=0.5[v];[1:a]adelay={int(PRE*1000)}|{int(PRE*1000)},apad,atrim=0:{Dd:.2f}[a]"
            cmd = ['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-t', f'{Dd:.2f}', '-i', fondo, '-i', voz]
        else:
            a, b = tramo(e['toma'], e['id']); Dd = max(b - a, V + 0.4); PRE = 0.25
            if e['toma'] in MOVIL:
                vf = (f"[1:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,fps=30,scale=456:986,tpad=stop_mode=clone:stop_duration=3,trim=0:{Dd:.2f}[cl];"
                      f"[0:v][cl]overlay=1202:7+40[v0]")
            else:
                vf = (f"[1:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,fps=30,scale=1920:1080:flags=lanczos,tpad=stop_mode=clone:stop_duration=3,trim=0:{Dd:.2f}[cl];"
                      f"[cl][0:v]overlay=0:0[v0]")
            fc = vf + f";[v0]format=yuv420p,trim=0:{Dd:.2f},setpts=PTS-STARTPTS[v];[2:a]adelay={int(PRE*1000)}|{int(PRE*1000)},apad,atrim=0:{Dd:.2f}[a]"
            cmd = ['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-t', f'{Dd:.2f}', '-i', fondo, '-i', T + e['toma'] + '.webm', '-i', voz]
        cmd += ['-filter_complex', fc, '-map', '[v]', '-map', '[a]'] + COD + ['-t', f'{Dd:.2f}', out]
        subprocess.run(cmd, check=True); print(e['id'], round(Dd, 1), flush=True)
    t += dur(out) if os.path.exists(out) else 0
if not solo:
    open(D + 'lista.txt', 'w').write(''.join(f"file '{x}'\n" for x in lista))
    final = '/home/user/TERRA-LINK-2025/entregables/terra-link-video-didactico.mp4'; os.makedirs(os.path.dirname(final), exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', D + 'lista.txt', '-c', 'copy', '-movflags', '+faststart', final], check=True)
    hms = lambda s: f"{int(s//3600)}:{int(s%3600//60):02d}:{int(s%60):02d}" if s >= 3600 else f"{int(s//60):02d}:{int(s%60):02d}"
    open(D + 'capitulos.txt', 'w').write(''.join(f"{hms(s)} {c}\n" for s, c in capitulos))
    print('TOTAL', round(dur(final) / 60, 1), 'min'); print(open(D + 'capitulos.txt').read())
