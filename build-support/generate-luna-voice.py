"""Build original Portuguese call-character voices with the pinned neural studio.
Two licensed base speakers; 27 independent synthetic profiles, not voice clones.
Keep the legacy URL layout for installed Android clients.
"""
from pathlib import Path
import hashlib, json, os, subprocess, tempfile, wave
root=Path(__file__).resolve().parent.parent
out=root/'public'/'audio'/'luna'
runtime=root/'presenter-runtime'/'neural'
contacts=json.loads((root/'lib'/'call-contacts.json').read_text())
profiles=json.loads((root/'lib'/'call-voice-profiles.json').read_text())
assert set(profiles)=={c['id'] for c in contacts}
pairs=[]
for c in contacts:
    folder=out if c['id']=='AID_009' else out/'v2'/c['id']
    folder.mkdir(parents=True,exist_ok=True)
    pairs.extend([[c['greeting'],str(folder/'hello.wav'),c['id']],[c['recordedGoodbye'],str(folder/'bye.wav'),c['id']]])
    for letter in 'ABCD':
        pairs.append([f"{c['lead']} Eu escolheria a opção {letter}. Boa sorte!",str(folder/(letter.lower()+'.wav')),c['id']])
        pairs.append([f"{c['uncertain']} Eu escolheria a opção {letter}. Boa sorte!",str(folder/('unsure-'+letter.lower()+'.wav')),c['id']])
def valid(p):
    try:
        with wave.open(str(p),'rb') as f: return f.getnframes()>f.getframerate() and f.getnchannels()==1 and f.getframerate()==24000 and f.getsampwidth()==2
    except (OSError, EOFError, wave.Error): return False
fingerprint=hashlib.sha256((root/'lib'/'call-contacts.json').read_bytes()+(root/'lib'/'call-voice-profiles.json').read_bytes()+(runtime/'runner.mjs').read_bytes()).hexdigest()
marker=runtime/'call-voice-v3.verified'
if not marker.exists() or marker.read_text()!=fingerprint or not all(valid(p) for _,p,_ in pairs):
    # Split across two model sessions only on 2+ CPUs, no 270 process startups.
    workers=min(2,os.cpu_count() or 1)
    with tempfile.TemporaryDirectory(prefix='call-neural-') as tmp:
        jobs=[]
        for i in range(workers):
            batch=Path(tmp)/f'batch{i}.json';batch.write_text(json.dumps(pairs[i::workers],ensure_ascii=False))
            jobs.append(subprocess.Popen(['node',str(runtime/'runner.mjs'),'--batch',str(batch)]))
        try:
            for job in jobs:
                if job.wait(timeout=900)!=0: raise RuntimeError('Neural call voice generation failed')
        finally:
            for job in jobs:
                if job.poll() is None: job.kill()
    if not all(valid(p) for _,p,_ in pairs): raise RuntimeError('Invalid neural call recordings')
    marker.write_text(fingerprint)
print(f'Linha Nacional: {len(pairs)} verified neural clips · {len(profiles)} independent profiles · European Portuguese')
