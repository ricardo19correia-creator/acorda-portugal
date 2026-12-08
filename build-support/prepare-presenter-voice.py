"""Install a pinned, entirely local pt-PT Piper runtime for the Linux voice function.
Piper: https://github.com/rhasspy/piper (MIT); eSpeak NG: GPL-3.
Voice: https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_PT/tug%C3%A3o/medium (CC0 dataset).
No paid API, credentials, or player information is needed.
"""
from pathlib import Path
import hashlib, json, os, platform, shutil, socket, subprocess, sys, tarfile, tempfile, time, urllib.request

root = Path(__file__).resolve().parent.parent
dest = root / "presenter-runtime"
socket.setdefaulttimeout(60)
if platform.system() != "Linux" or platform.machine() not in ("x86_64", "AMD64"):
    if os.environ.get("VERCEL") == "1":
        raise RuntimeError("Presenter engine requires Linux x86_64")
    print("Presenter: local engine is available on Linux x86_64; recorded clips remain playable.")
    sys.exit(0)

def fetch(url, path, digest, algorithm="sha256"):
    if path.exists() and hashlib.new(algorithm,path.read_bytes()).hexdigest() == digest:
        return
    for attempt in range(3):
        try:
            urllib.request.urlretrieve(url,path)
            if hashlib.new(algorithm,path.read_bytes()).hexdigest() != digest:
                raise RuntimeError("Presenter download checksum mismatch: " + path.name)
            return
        except Exception:
            if attempt==2: raise
            time.sleep(2**attempt)

if not (dest / ".verified-v2").exists():
    dest.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="presenter-") as tmp:
        archive = Path(tmp) / "piper.tar.gz"
        fetch("https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz", archive,
              "a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992")
        # Trusted, checksum-pinned release. Copy actual ELF libraries rather than
        # symlinks so serverless file tracing preserves the runtime dependencies.
        extract = Path(tmp) / "extract"
        with tarfile.open(archive) as tar:
            tar.extractall(extract)
        source = extract / "piper"
        for name in ("piper", "libespeak-ng.so.1", "libpiper_phonemize.so.1", "libonnxruntime.so.1.14.1"):
            if (dest/name).is_symlink(): (dest/name).unlink()
            shutil.copy2(source/name, dest/name, follow_symlinks=True)
        shutil.copytree(source/"espeak-ng-data",dest/"espeak-ng-data",dirs_exist_ok=True)
    base = "https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx"
    fetch(base,dest/"voice.onnx","7d21dbef0251852d72940bd95967c76c","md5")
    fetch(base+".json",dest/"voice.onnx.json","4b09a0a27ff46c75e6a9c59add84e56a","md5")
    # The 2023 C++ runtime accepts one codepoint per phoneme. The five
    # multi-codepoint English diphthong entries were added for later engines;
    # all individual Portuguese phoneme IDs remain unchanged.
    config = json.loads((dest/"voice.onnx.json").read_text())
    config["phoneme_id_map"] = {k:v for k,v in config["phoneme_id_map"].items() if len(k)==1}
    (dest/"voice-legacy.json").write_text(json.dumps(config,ensure_ascii=False))
    for item in dest.iterdir():
        if item.name not in {"piper","libespeak-ng.so.1","libpiper_phonemize.so.1","libonnxruntime.so.1.14.1","espeak-ng-data","voice.onnx","voice.onnx.json","voice-legacy.json","neural"}:
            if item.is_dir() and not item.is_symlink(): shutil.rmtree(item)
            else: item.unlink()
    (dest/"piper").chmod(0o755)
    test = subprocess.run([str(dest/"piper"),"--model",str(dest/"voice.onnx"),"--config",str(dest/"voice-legacy.json"),"--espeak_data",str(dest/"espeak-ng-data"),"--output_file","-","--quiet"], input="Bem-vindos ao desafio nacional!\n".encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=dest, env=dict(os.environ,LD_LIBRARY_PATH=str(dest),OMP_NUM_THREADS="1"),check=True,timeout=30)
    if test.stdout[:4] != b"RIFF" or len(test.stdout)<22050:
        raise RuntimeError("Presenter voice smoke test failed")
    (dest/".verified-v2").write_text("verified\n")
print("Presenter: pinned Portuguese speech runtime verified")
