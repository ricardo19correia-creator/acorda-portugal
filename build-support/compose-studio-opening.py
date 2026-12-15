"""Generate the three approved INVIKTUS compositions from the verified square master."""
import sys, subprocess
from pathlib import Path
import cv2
import numpy as np

source, output, ffmpeg = sys.argv[1:]
out = Path(output)
cv2.setNumThreads(2)

def extension(frame, n, axis, start):
    if axis == 1:
        frame = frame.transpose(1, 0, 2)
    strip = (frame[:96] if start else frame[-96:][::-1]).copy()
    ext = cv2.resize(strip, (frame.shape[1], n), interpolation=cv2.INTER_LINEAR).astype(np.float32)
    smooth = cv2.GaussianBlur(ext, (0, 0), sigmaX=12, sigmaY=10)
    t = np.linspace(0, 1, n, dtype=np.float32)[:, None, None]
    a = np.minimum(t * 9, 1)
    ext = ext * (1-a) + smooth * a
    fade = (t ** 1.15) * .85
    ext = np.clip(ext * (1-fade) + np.array([9, 7, 6], dtype=np.float32)[None,None,:] * fade, 0, 255).astype(np.uint8)
    if start:
        ext = ext[::-1]
    return ext.transpose(1,0,2) if axis == 1 else ext

def run(args):
    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', *args], check=True)

# The 9:16 composition is the same approved 20:9 composition with only
# 160 pixels of extended scenery removed from each end at source resolution.
for name, w, h, ow, oh in [('portrait',720,1600,1080,2400), ('landscape',1280,720,1920,1080)]:
    dest = out / ('inviktus-' + name + '-v7.mp4')
    cmd = [ffmpeg,'-hide_banner','-loglevel','error','-y','-threads','2','-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r','24','-i','-','-i',source,'-map','0:v:0','-map','1:a:0','-vf',f'scale={ow}:{oh}:flags=lanczos,setsar=1','-c:v','libx264','-threads','3','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart','-shortest',str(dest)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    cap = cv2.VideoCapture(source)
    count = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame.shape != (720,720,3):
                raise ValueError('Unexpected master dimensions')
            axis, n = (0,440) if name == 'portrait' else (1,280)
            composed = np.concatenate([extension(frame,n,axis,True),frame,extension(frame,n,axis,False)],axis=axis)
            proc.stdin.write(composed.tobytes())
            count += 1
    finally:
        cap.release()
        proc.stdin.close()
        status = proc.wait()
    if status != 0 or count != 192:
        raise RuntimeError(f'Incomplete film {name}: {count} frames, {status}')
    run(['-i',str(dest),'-f','null','-'])

run(['-i',str(out/'inviktus-portrait-v7.mp4'),'-vf','crop=1080:1920:0:240,setsar=1','-c:v','libx264','-threads','3','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart',str(out/'inviktus-tablet-v7.mp4')])
# Native variants use the identical composition at a decoder-friendly resolution.
for name, w, h in [('portrait',720,1600),('tablet',720,1280),('landscape',1280,720)]:
    web = out / ('inviktus-' + name + '-v7.mp4')
    native = out / ('inviktus-' + name + '-native-v7.mp4')
    run(['-i',str(web),'-vf',f'scale={w}:{h}:flags=lanczos,setsar=1','-c:v','libx264','-threads','3','-profile:v','baseline','-level','4.0','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart',str(native)])
    run(['-i',str(native),'-f','null','-'])
print('INVIKTUS: 20:9, 9:16 and 16:9 films generated and validated')
