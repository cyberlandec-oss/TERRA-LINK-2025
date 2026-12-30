# Narración del video didáctico (voz aprobada ef_dora) y duración de cada paso: la grabación espera exactamente ese tiempo.
# Uso: python3 voces.py <carpeta>  (lee <carpeta>/guion.json; escribe <carpeta>/voz/*.wav y <carpeta>/duraciones.json)
import json, os, sys, soundfile as sf
from kokoro_onnx import Kokoro
D = sys.argv[1]; M = '/tmp/claude-0/s/851102627085/scratchpad/video/modelos/'
k = Kokoro(M + 'kokoro-v1.0.onnx', M + 'voices-v1.0.bin')
os.makedirs(D + 'voz', exist_ok=True)
F = D + 'duraciones.json'; dur = json.load(open(F)) if os.path.exists(F) else {}
textos = D + 'voz/textos.json'; prev = json.load(open(textos)) if os.path.exists(textos) else {}
for e in json.load(open(D + 'guion.json')):
    out = f"{D}voz/{e['id']}.wav"
    if os.path.exists(out) and prev.get(e['id']) == e['voz']: continue   # solo se regenera lo que cambió
    audio, sr = k.create(e['voz'], voice='ef_dora', speed=0.95, lang='es')
    sf.write(out, audio, sr); dur[e['id']] = round(len(audio) / sr, 2); prev[e['id']] = e['voz']
    json.dump(dur, open(F, 'w'), indent=0); json.dump(prev, open(textos, 'w'), ensure_ascii=False)
    print(e['id'], dur[e['id']], flush=True)
print('TOTAL voz', round(sum(dur.values()) / 60, 1), 'min')
