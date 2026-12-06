"""Pack Blender's cinematic color/Z output for fast Android GPU rendering.
The panorama has an authored atmospheric depth profile; real foreground Z
pixels are preserved. Assets are versioned so older APK caches cannot mask them.
Usage: python scripts/pack_merit_cinematic.py /tmp/merit-cinematic [/tmp/refinements]
"""
import sys
from pathlib import Path
from PIL import Image,ImageEnhance,ImageFilter
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/images/merit-v2';OUT.mkdir(parents=True,exist_ok=True)
profiles={
 'portugal':(.58,.69,.32), 'futebol-portugues':(.58,.53,.45), 'historia':(.58,.61,.43),
 'gastronomia':(.50,.54,.49), 'geografia':(.45,.58,.48), 'atualidade':(.50,.62,.34),
 'cultura':(.50,.49,.42), 'portugal-politico':(.50,.57,.45),
 'empresas-portuguesas':(.50,.63,.36),'ciencia-tecnologia':(.50,.44,.28),
 'personalidades':(.61,.55,.37),'mundo':(.50,.57,.37),'desporto':(.50,.68,.45),
 'humor':(.50,.60,.36),'musica':(.50,.58,.39),'cinema-tv':(.50,.59,.42),
 'desafio-visual':(.50,.61,.48),'modo-maluco':(.50,.48,.25),'trono':(.50,.55,.43)
}
directories=[Path(x) for x in sys.argv[1:]]
for slug,(cx,cy,strength) in profiles.items():
 sources=[d for d in directories if (d/(slug+'.png')).exists() and (d/(slug+'-depth.png')).exists()]
 if not sources:continue
 src=sources[-1]
 art=Image.open(src/(slug+'.png')).convert('RGB')
 # Mild filmic detail, preserve the original panoramic art rather than
 # replacing it with a synthetic toy sculpture.
 art=ImageEnhance.Contrast(art).enhance(1.045)
 art=ImageEnhance.Color(art).enhance(1.045)
 art=art.filter(ImageFilter.UnsharpMask(radius=1,percent=30,threshold=3))
 art.save(OUT/(slug+'.webp'),format='WEBP',quality=84,method=6)
 d=Image.open(src/(slug+'-depth.png')).convert('L')
 depth=np.array(d,dtype=np.float32)/255
 h,w=depth.shape;y,x=np.mgrid[0:h,0:w].astype(np.float32);x/=w;y/=h
 # Background matte is naturally farther away; use gentle authored spatial
 # hints only on pixels for which the real Z is beyond the set.
 horiz=np.exp(-(((x-cx)/.36)**2+((y-cy)/.27)**2))
 z=28-(5.0+4.0*strength)*np.clip(y,0,1)**1.55-3.0*strength*horiz
 plate=np.clip((z-7)/21,0,1)**(1/2.2)
 near=depth<.94
 depth=np.where(near,depth,plate)
 # Smooth, high precision normalized depth; 640 pixels is enough for the
 # intentionally small reprojected motion while keeping bandwidth tiny.
 Image.fromarray(np.uint8(np.clip(depth,0,1)*255),'L').resize((640,360),Image.Resampling.BILINEAR).save(OUT/(slug+'-depth.webp'),format='WEBP',lossless=True,method=6)
 print(slug,art.size,(OUT/(slug+'.webp')).stat().st_size,(OUT/(slug+'-depth.webp')).stat().st_size)
