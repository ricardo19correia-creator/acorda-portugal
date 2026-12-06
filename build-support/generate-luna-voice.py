"""Generate Luna's Portuguese audio fallback at build time (no runtime fees).
Model: rhasspy/piper-voices pt_PT-tugão-medium; dataset CC0. 
https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_PT/tug%C3%A3o/medium/MODEL_CARD
Only generated WAV files are published, not the model or engine.
"""
from pathlib import Path
import hashlib, os, subprocess, sys, tempfile, urllib.request, wave

root = Path(__file__).resolve().parent.parent
out = root / "public" / "audio" / "luna"
clips = {
    "hello": "Estou? Olá! É a Luna. Diz-me, qual é a pergunta?",
    "a": "Ora, deixa-me pensar... Eu escolheria a opção A. Boa sorte!",
    "b": "Ora, deixa-me pensar... Eu escolheria a opção B. Boa sorte!",
    "c": "Ora, deixa-me pensar... Eu escolheria a opção C. Boa sorte!",
    "d": "Ora, deixa-me pensar... Eu escolheria a opção D. Boa sorte!",
}
def valid(p):
    try:
        with wave.open(str(p), "rb") as f:
            return f.getnframes() > f.getframerate() and f.getnchannels() == 1
    except (OSError, EOFError, wave.Error):
        return False

if all(valid(out / (name + ".wav")) for name in clips):
    print("Luna: all five voice clips verified")
    sys.exit(0)

out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix="luna-voice-") as tmp:
    temp = Path(tmp)
    env = dict(os.environ, PYTHONPATH=str(temp / "deps"))
    subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--quiet", "--target", str(temp / "deps"), "piper-tts==1.8.0"], check=True, timeout=180)
    base = "https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx"
    model = temp / "voice.onnx"
    for suffix, dest, digest in [
        ("", model, "7d21dbef0251852d72940bd95967c76c"),
        (".json", Path(str(model) + ".json"), "4b09a0a27ff46c75e6a9c59add84e56a"),
    ]:
        urllib.request.urlretrieve(base + suffix, dest)
        if hashlib.md5(dest.read_bytes()).hexdigest() != digest:
            raise RuntimeError("Luna: model checksum mismatch")
    for name, line in clips.items():
        dest = out / (name + ".wav")
        subprocess.run([sys.executable, "-m", "piper", "--model", str(model), "--output-file", str(dest)], input=line, text=True, env=env, check=True, timeout=60)
        if not valid(dest):
            raise RuntimeError("Luna: invalid voice clip " + name)
        print("Luna: generated", name, dest.stat().st_size, "bytes")
