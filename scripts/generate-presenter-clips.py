"""Generate original generic pt-PT voice samples (not an imitation).
Piper voice: rhasspy/piper-voices pt_PT-tugão-medium (CC0 dataset).
Run with piper-tts==1.8.0 and ffmpeg installed; pass verified .onnx path.
Only demonstration prompts and fixed reactions are rendered; quiz bank falls back to live/device speech.
"""
import json, sys, re, subprocess, tempfile, hashlib, wave
from pathlib import Path
from piper import PiperVoice
root=Path(__file__).resolve().parents[1]
src=(root/'lib/presenter.ts').read_text()
lines=[]
for match in re.finditer(r"^\s*(locked|correct|wrong|timeout|win|loss|draw|finished): \[(.*)\],$",src,re.M):
    lines.extend(re.findall(r"'([^']+)'",match.group(2)))
training=(root/'app/jogar/treino/page.tsx').read_text()
lines+=re.findall(r"\{question:'([^']+)'",training)
model=Path(sys.argv[1])
assert hashlib.md5(model.read_bytes()).hexdigest()=='7d21dbef0251852d72940bd95967c76c'
voice=PiperVoice.load(str(model))
out=root/'public/assets/presenter';out.mkdir(exist_ok=True,parents=True)
manifest={}
with tempfile.TemporaryDirectory() as d:
    for i,line in enumerate(dict.fromkeys(lines)):
        path=Path(d)/'voice.wav'
        with wave.open(str(path),'wb') as w:voice.synthesize_wav(line,w)
        name='vasco-v1-%02d.mp3'%i
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(path),'-af','loudnorm=I=-17:TP=-2:LRA=8','-ar','24000','-c:a','libmp3lame','-b:a','48k',str(out/name)],check=True)
        manifest[line]='/assets/presenter/'+name
(root/'lib/presenter-clips.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(f'Generated {len(manifest)} pt-PT clips')
