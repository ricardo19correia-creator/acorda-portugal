"""Generate verified Portuguese speech for original fictional contacts.
Model: rhasspy/piper-voices pt_PT-tugão-medium; dataset CC0.
https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_PT/tug%C3%A3o/medium/MODEL_CARD
One generic synthetic model, never a cloned real-life personality.
"""
from pathlib import Path
import hashlib, json, os, subprocess, sys, tempfile, urllib.request, wave

root = Path(__file__).resolve().parent.parent
out = root / "public" / "audio" / "luna"
contacts = json.loads((root / "lib" / "call-contacts.json").read_text())
clips = []
for contact in contacts:
    folder = out if contact["id"] == "AID_009" else out / "v2" / contact["id"]
    clips.append((folder / "hello.wav", contact["greeting"]))
    clips.append((folder / "bye.wav", contact["recordedGoodbye"]))
    for letter in "ABCD":
        line = f'{contact["lead"]} Eu escolheria a opção {letter}. Boa sorte!'
        clips.append((folder / f"{letter.lower()}.wav", line))
        clips.append((folder / f"unsure-{letter.lower()}.wav", f'{contact["uncertain"]} Eu escolheria a opção {letter}. Boa sorte!'))

def valid(p):
    try:
        with wave.open(str(p), "rb") as f:
            return f.getnframes() > f.getframerate() and f.getnchannels() == 1
    except (OSError, EOFError, wave.Error):
        return False

if all(valid(p) for p, _ in clips):
    print(f"Linha Nacional: all {len(clips)} voice clips verified")
    sys.exit(0)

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
            raise RuntimeError("Linha Nacional: model checksum mismatch")
    # Keep one ONNX model in memory, rather than starting 75 subprocesses.
    sys.path.insert(0,str(temp / "deps"))
    from piper import PiperVoice
    voice = PiperVoice.load(str(model))
    for dest, line in clips:
        if valid(dest): continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(dest), "wb") as wav:
            voice.synthesize_wav(line,wav)
        if not valid(dest): raise RuntimeError("Invalid voice clip " + str(dest))
    print(f"Linha Nacional: {len(clips)} validated speech clips · {sum(p.stat().st_size for p,_ in clips)} bytes")
