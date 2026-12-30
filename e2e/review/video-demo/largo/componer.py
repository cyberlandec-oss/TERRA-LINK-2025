# Compone cada escena (fondo + grabación en su marco + voz) y luego concatena el video completo.
import json, os, subprocess, sys
from PIL import Image, ImageDraw
D = '/tmp/claude-0/s/851102627085/scratchpad/video/'; L = D + 'largo/'; T = D + 'tomas/'
os.makedirs(L + 'seg', exist_ok=True)
G = json.load(open(L + 'guion.json'))
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode().strip())
# máscara de pantalla del teléfono (esquinas redondeadas)
if not os.path.exists(L + 'mascara-tel.png'):
    m = Image.new('L', (434, 944), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 433, 943), radius=44, fill=255); m.save(L + 'mascara-tel.png')
    m = Image.new('L', (1240, 698), 0); ImageDraw.Draw(m).rounded_rectangle((0, -40, 1239, 697), radius=16, fill=255); m.save(L + 'mascara-nav.png')
solo = sys.argv[1:]
lista = []
for e in G:
    out = f"{L}seg/{e['id']}.mp4"; lista.append(out)
    if solo and e['id'] not in solo: continue
    if os.path.exists(out) and not solo: continue
    voz = f"{L}voz/{e['id']}.wav"; V = dur(voz); PRE = 0.6
    fondo = f"{L}fondos/{e['id']}.png"
    if not e['clip']:
        Dd = V + PRE + (2.2 if e['layout'] in ('portada', 'capitulo') else 1.6)
        fc = f"[0:v]format=yuv420p,fade=in:st=0:d=0.5,fade=out:st={Dd-0.5:.2f}:d=0.5[v];[1:a]adelay={int(PRE*1000)}|{int(PRE*1000)},apad,atrim=0:{Dd:.2f}[a]"
        cmd = ['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-t', f'{Dd:.2f}', '-i', fondo, '-i', voz]
    else:
        toma, a, b = e['clip']; C = b - a
        Tt = min(max(C, V + PRE + 1.2), V + PRE + 9)
        f = C / Tt  # >1 acelera, <1 ralentiza
        f = min(max(f, 0.8), 1.5)
        plano = C / f; congelar = max(0.0, Tt - plano)
        Dd = Tt
        if e['layout'] == 'tel': esc, pos, mask = 'scale=434:944:force_original_aspect_ratio=increase,crop=434:944:0:0', '1138:68', 'mascara-tel.png'
        else: esc, pos, mask = 'scale=1240:698', '600:196', 'mascara-nav.png'
        fc = (f"[1:v]trim={a}:{b},setpts=(PTS-STARTPTS)/{f:.4f},fps=30,{esc},tpad=stop_mode=clone:stop_duration={congelar+0.2:.2f},trim=0:{Dd:.2f},setpts=PTS-STARTPTS,format=yuva420p[cl];"
              f"[3:v]format=gray,scale={'434:944' if e['layout']=='tel' else '1240:698'}[mk];[cl][mk]alphamerge[clm];"
              f"[0:v][clm]overlay={pos}:shortest=0,format=yuv420p,trim=0:{Dd:.2f},fade=in:st=0:d=0.4,fade=out:st={Dd-0.4:.2f}:d=0.4[v];"
              f"[2:a]adelay={int(PRE*1000)}|{int(PRE*1000)},apad,atrim=0:{Dd:.2f}[a]")
        cmd = ['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-t', f'{Dd:.2f}', '-i', fondo, '-i', T + toma + '.webm', '-i', voz, '-loop', '1', '-i', L + mask]
    cmd += ['-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-t', f'{Dd:.2f}', out]
    subprocess.run(cmd, check=True); print(e['id'], round(Dd, 1), flush=True)
if not solo:
    open(L + 'lista.txt', 'w').write(''.join(f"file '{x}'\n" for x in lista))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', L + 'lista.txt', '-c', 'copy', '-movflags', '+faststart', L + 'terra-link-demostracion-guiada.mp4'], check=True)
    print('TOTAL', round(dur(L + 'terra-link-demostracion-guiada.mp4') / 60, 1), 'min')
