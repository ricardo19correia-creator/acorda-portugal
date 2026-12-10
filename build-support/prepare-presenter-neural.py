"""Install reproducible lightweight European Portuguese M02 neural voice.
The runtime is private server-side; only sound clips are sent to the player.
Upstream tiny-voca and pronuncia-pt: Apache-2.0, Natura tables: MPL-1.1.
ONNX Runtime Web 1.31.1: MIT. Pinned upstream revisions/hashes.
"""
from pathlib import Path
import hashlib,json,os,shutil,socket,subprocess,tarfile,tempfile,time,urllib.request
root=Path(__file__).resolve().parent.parent
dest=root/'presenter-runtime'/'neural'
dest.mkdir(parents=True,exist_ok=True)
socket.setdefaulttimeout(70)
sources=[
 ('ort-web.tgz','https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz','bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c'),
 ('ort-common.tgz','https://registry.npmjs.org/onnxruntime-common/-/onnxruntime-common-1.31.1.tgz','967acac0c2a22122461e526aeda07305da7289d94f276920d8a6919483f07bfc'),
 ('tiny-voca-code.tgz','https://codeload.github.com/joseruimemory/tiny-voca-pt-pt/tar.gz/5595cba4ff79a5c3587bc225bb9356b48d509e30','e7f5b211811552edff21d4c56c146487b37f6a69d435be001706f5cc25c61a85'),
 ('model.onnx','https://huggingface.co/joserui/tiny-voca-pt-pt/resolve/a527d03ae2d31272b1518ce0c832929afc3708a7/onnx/tiny-voca-pt-pt-2.1.onnx','5e535a01cd7690cd7525e408257f6e304b9f0506705ba201f92c4331f584209a')]
def download(name,url,digest,directory):
    p=directory/name
    for attempt in range(3):
        try:
            if not p.exists() or hashlib.sha256(p.read_bytes()).hexdigest()!=digest:
                urllib.request.urlretrieve(url,p)
            if hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise RuntimeError('neural asset checksum: '+name)
            return p
        except Exception:
            if attempt==2:raise
            time.sleep(2**attempt)
def member(archive,name,directory,target):
    with tarfile.open(archive) as t:
        f=t.extractfile(name)
        if f is None:raise RuntimeError(name)
        p=directory/target;p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(f.read())
if not (dest/'.verified-v3').exists():
    with tempfile.TemporaryDirectory(prefix='ap-neural-') as tmp:
        tmp=Path(tmp)
        local=os.environ.get('PRESENTER_NEURAL_LOCAL_CACHE')
        if local:
            for name,_,_ in sources:
                if (Path(local)/name).is_file():shutil.copy2(Path(local)/name,tmp/name)
        files=[download(*s,tmp) for s in sources]
        for name in ['ort.node.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']:
            member(files[0],'package/dist/'+name,dest,name)
        common=dest/'node_modules'/'onnxruntime-common'
        with tarfile.open(files[1]) as tar:
            for item in tar.getmembers():
                rel=item.name.removeprefix('package/')
                if item.isfile() and (rel=='package.json' or rel.startswith('dist/esm/') or rel.startswith('dist/cjs/') or 'LICENSE' in rel):
                    member(files[1],item.name,common,rel)
        prefix='tiny-voca-pt-pt-5595cba4ff79a5c3587bc225bb9356b48d509e30/'
        for name in ['pronuncia','subida']:member(files[2],prefix+'docs/'+name+'.js',dest,name+'.cjs')
        for name in ['config.json','abertas.txt','pronunciadas.txt','br-pt.tsv','trema.tsv','ao90.tsv','ao90-acentos.tsv']:
            member(files[2],prefix+'docs/assets/'+name,dest,'assets/'+name)
        member(files[2],prefix+'LICENSE',dest,'LICENSE-tiny-voca.txt')
        member(files[2],prefix+'NOTICE',dest,'NOTICE-tiny-voca.txt')
        member(files[2],prefix+'pronuncia-pt-0.4/LICENCA-TABELAS.md',dest,'NOTICE-pronuncia-tables.md')
        shutil.copy2(files[3],dest/'model.onnx')
    (dest/'.verified-v3').write_text('verified\n')
shutil.copy2(root/'build-support/presenter-neural.mjs',dest/'runner.mjs')
shutil.copy2(root/'lib/call-voice-profiles.json',dest/'call-voice-profiles.json')
# Versioned, static opening/reactions ensure the first syllable does not wait
# for a server cold start. Exactly the same voice/engine as the live question.
manifest=json.loads((root/'lib/presenter-clips.json').read_text())
pairs=[]
version=hashlib.sha256((dest/'runner.mjs').read_bytes()+(root/'lib/presenter-clips.json').read_bytes()).hexdigest()
marker=dest/'host-voice-v4.verified'
changed=not marker.exists() or marker.read_text()!=version
for text,rel in manifest.items():
    p=root/'public'/rel.lstrip('/')
    p.parent.mkdir(parents=True,exist_ok=True)
    if changed or not p.exists() or p.stat().st_size<10000:pairs.append([text,str(p)])
if pairs:
    with tempfile.TemporaryDirectory(prefix='ap-clips-') as tmp:
        batch=Path(tmp)/'batch.json';batch.write_text(json.dumps(pairs,ensure_ascii=False))
        subprocess.run(['node',str(dest/'runner.mjs'),'--batch',str(batch)],check=True,timeout=420)
for _,rel in manifest.items():
    p=root/'public'/rel.lstrip('/')
    if p.read_bytes()[:4]!=b'RIFF' or p.stat().st_size<10000:raise RuntimeError('Invalid neural recording '+rel)
marker.write_text(version)
print('Dom Afonso neural M02: '+str(len(manifest))+' verified pt-PT studio clips')
