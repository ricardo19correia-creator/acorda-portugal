from PIL import Image
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'public/assets/presenter'
images=[Image.open(p/(name+'.png')).convert('RGBA') for name in ('idle','open','round','smile','blink')]
atlas=Image.new('RGBA',(images[0].width*5,images[0].height))
for i,im in enumerate(images):atlas.paste(im,(i*im.width,0))
atlas.save(p/'vasco-studio-v1.webp',quality=90,method=6)
for file in p.glob('*.png'):file.unlink()
