"""Obrót okrętu o 360 stopni: klatki w .tmp/blender/supercapital-tn/obrot/ i jedna strona obrot.html, na której obraca się go myszą.

blender --background --factory-startup -P scripts/blender/supercapital_tn/obrot.py -- [klatki=96] [szer=1280] [probki=24]
       [model=supercapital-tn-oko] (inna propozycja: katalog w .tmp/blender i plik .blend o tej nazwie) [kadr=2020] (szerokość kadru w j.)
Czyta zapisaną scenę (scena.py … zapis strugi).
"""
import base64
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import karta

OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
MODEL = OPC.get('model', 'supercapital-tn')
OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / MODEL
bpy.ops.wm.open_mainfile(filepath=str(OUT / f'{MODEL}.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)
n = int(OPC.get('klatki', 96))
kam = sc.camera.copy()
kam.data = sc.camera.data.copy()
sc.collection.objects.link(kam)
kam.data.lens = 60
sc.camera = kam
slo = bpy.data.objects['Słońce']


def kier(az, el):
    return Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))


for f in range(n):
    az = 28 + 360 * f / n
    el = 22 + 8 * sin(radians(360 * f / n - 40))
    v = kier(az, el)
    kam.location = Vector((-20, 0, 10)) + v * (float(OPC.get('kadr', 2020)) * 60 / 36)
    for o, w in ((kam, v), (slo, kier(az + 44, 30))):
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = w.to_track_quat('Z', 'Y')
        o.keyframe_insert('rotation_quaternion', frame=f + 1)
    kam.keyframe_insert('location', frame=f + 1)
sc.frame_start, sc.frame_end = 1, n
sc.render.fps = 24
sc.render.resolution_x = int(OPC.get('szer', 1280))
sc.render.resolution_y = sc.render.resolution_x * 9 // 16
sc.cycles.samples = int(OPC.get('probki', 24))
sc.render.use_persistent_data = True
kl = OUT / 'obrot'
kl.mkdir(exist_ok=True)
sc.render.image_settings.file_format = 'JPEG'
sc.render.image_settings.quality = 86
sc.render.filepath = str(kl / 'k')
t = time.time()
bpy.ops.render.render(animation=True)
print(f'obrót: {n} klatek, {time.time() - t:.1f} s')

STRONA = """<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Supercapital Terra Novy: obrót</title>
<style>html,body{margin:0;height:100%;background:#02040a;overflow:hidden}
canvas{width:100%;height:100%;object-fit:contain;display:block;cursor:grab;touch-action:none}canvas.t{cursor:grabbing}
p{position:fixed;left:0;right:0;bottom:14px;margin:0;padding:0 12px;text-align:center;font:14px/1.4 system-ui,sans-serif;color:#c9c2b2;pointer-events:none}</style></head>
<body><canvas id="c" width="@W" height="@H"></canvas><p>Przeciągnij w lewo albo w prawo, żeby obrócić okręt. Dwuklik włącza i zatrzymuje samoczynny obrót.</p>
<script>
const D=[@D];
const c=document.getElementById('c'),g=c.getContext('2d'),I=D.map(d=>{const i=new Image();i.src='data:image/jpeg;base64,'+d;return i});
const n=I.length;let f=0,sam=true,x0=null,f0=0,ost=-1,t0=performance.now();
function rys(){const k=((Math.round(f)%n)+n)%n;if(k!==ost&&I[k].complete&&I[k].naturalWidth){g.drawImage(I[k],0,0,c.width,c.height);ost=k}}
function p(t){const d=Math.min(100,t-t0);t0=t;if(sam&&x0===null)f+=d*n/14000;rys();requestAnimationFrame(p)}
c.onpointerdown=e=>{x0=e.clientX;f0=f;sam=false;c.setPointerCapture(e.pointerId);c.className='t'};
c.onpointermove=e=>{if(x0!==null)f=f0-(e.clientX-x0)/c.clientWidth*n};
c.onpointerup=c.onpointercancel=()=>{x0=null;c.className=''};
c.ondblclick=()=>{sam=!sam};
onkeydown=e=>{if(e.key==='ArrowLeft')f+=1;if(e.key==='ArrowRight')f-=1;if(e.key===' ')sam=!sam};
requestAnimationFrame(p);
</script></body></html>"""
dane = ',\n'.join('"' + base64.b64encode((kl / f'k{f + 1:04d}.jpg').read_bytes()).decode() + '"' for f in range(n))
html = STRONA.replace('@W', str(sc.render.resolution_x)).replace('@H', str(sc.render.resolution_y)).replace('@D', dane)
(OUT / 'obrot.html').write_text(html, encoding='utf-8')
print(f'obrot.html: {len(html) / 1e6:.1f} MB')
