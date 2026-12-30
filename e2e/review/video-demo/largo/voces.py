import json, os, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("modelos/kokoro-v1.0.onnx", "modelos/voices-v1.0.bin")
os.makedirs("largo/voz", exist_ok=True)
for e in json.load(open("largo/guion.json")):
    out = f"largo/voz/{e['id']}.wav"
    if os.path.exists(out): continue
    audio, sr = k.create(e["voz"], voice="ef_dora", speed=0.97, lang="es")
    sf.write(out, audio, sr); print(e["id"], round(len(audio)/sr, 1), flush=True)
