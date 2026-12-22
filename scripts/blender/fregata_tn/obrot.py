"""Obrót fregaty o 360 stopni: klatki w .tmp/blender/fregata-tn-nowa/obrot/ i jedna strona obrot.html, na której obraca się ją myszą.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/fregata_tn/obrot.py -- [klatki=72] [szer=1280] [probki=20]
       [zakres=1-36] (tylko te klatki, bez strony: kilka procesów naraz)  [strona=1] (tylko złożenie strony z gotowych klatek)
Czyta zapisaną scenę (scena.py … zapis strugi). Odmiana `supercapital_tn/obrot.py` z kadrem dla 165 j.
"""
import base64
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU.parent / 'supercapital_tn'))
import karta

OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
OUT = TU.parents[2] / '.tmp' / 'blender' / 'fregata-tn-nowa'
n = int(OPC.get('klatki', 72))
szer = int(OPC.get('szer', 1280))
OGN, KADR = 85, 200          # ogniskowa i szerokość kadru w środku okrętu, j.
kl = OUT / 'obrot'
kl.mkdir(exist_ok=True)


def kier(az, el):
    return Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))


def w_uklad(v):
    return v.to_track_quat('Z', 'Y').to_matrix()


if 'strona' not in OPC:
    bpy.ops.wm.open_mainfile(filepath=str(OUT / 'fregata-tn-nowa.blend'), load_ui=False)
    sc = bpy.context.scene
    karta.wlacz(sc)
    kam = sc.camera.copy()
    kam.data = sc.camera.data.copy()
    sc.collection.objects.link(kam)
    kam.data.lens = OGN
    sc.camera = kam
    slo = bpy.data.objects['Słońce']
    # Obrys okrętu bez strugi: w każdej klatce ma leżeć pośrodku kadru, więc obiektyw przesuwa się razem z nim (perspektywa bez zmian).
    pkt = []
    for o in sc.objects:
        if o.type == 'MESH' and not o.name.startswith('Struga'):
            a = np.empty(len(o.data.vertices) * 3, np.float32)
            o.data.vertices.foreach_get('co', a)
            m = np.array(o.matrix_world)
            pkt.append(a.reshape(-1, 3)[::7] @ m[:3, :3].T + m[:3, 3])
    pkt, zapas = np.concatenate(pkt), 1.0
    for f in range(n):
        az = 28 + 360 * f / n
        el = 24 + 10 * sin(radians(360 * f / n - 40))
        v = kier(az, el)
        kam.location = Vector((1, 0, 2)) + v * (KADR * OGN / 36)
        for o, w in ((kam, v), (slo, kier(az + 44, 30))):
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = w.to_track_quat('Z', 'Y')
            o.keyframe_insert('rotation_quaternion', frame=f + 1)
        q = (pkt - np.array(kam.location)) @ np.array(w_uklad(v))
        x, y = q[:, 0] / -q[:, 2] * OGN / 36, q[:, 1] / -q[:, 2] * OGN / 36
        kam.data.shift_x, kam.data.shift_y = float(x.min() + x.max()) / 2, float(y.min() + y.max()) / 2
        zapas = min(zapas, .5 - float(np.ptp(x)) / 2, (.5625 - float(np.ptp(y))) / 2 / .5625)
        kam.data.keyframe_insert('shift_x', frame=f + 1)
        kam.data.keyframe_insert('shift_y', frame=f + 1)
        kam.keyframe_insert('location', frame=f + 1)
    print(f'obrót: najmniejszy margines okrętu od krawędzi kadru {zapas:.3f}')
    assert zapas > .03, 'okręt nie mieści się w kadrze obrotu'
    sc.frame_start, sc.frame_end = map(int, OPC.get('zakres', f'1-{n}').split('-'))
    sc.render.fps = 24
    sc.render.resolution_x, sc.render.resolution_y = szer, szer * 9 // 16
    sc.cycles.samples = int(OPC.get('probki', 20))
    sc.render.use_persistent_data = True
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 86
    sc.render.filepath = str(kl / 'k')
    t = time.time()
    bpy.ops.render.render(animation=True)
    print(f'obrót: klatki {sc.frame_start}-{sc.frame_end}, {time.time() - t:.1f} s')

STRONA = """<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fregata Terra Novy „Velox”: obrót</title>
<style>html,body{margin:0;height:100%;background:#02040a;overflow:hidden}
canvas{width:100%;height:100%;object-fit:contain;display:block;cursor:grab;touch-action:none}canvas.t{cursor:grabbing}
p{position:fixed;left:0;right:0;bottom:14px;margin:0;padding:0 12px;text-align:center;font:14px/1.4 system-ui,sans-serif;color:#c9c2b2;pointer-events:none}</style></head>
<body><canvas id="c" width="@W" height="@H"></canvas><p>Przeciągnij w lewo albo w prawo, żeby obrócić fregatę. Dwuklik włącza i zatrzymuje samoczynny obrót.</p>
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
if 'zakres' not in OPC:
    dane = ',\n'.join('"' + base64.b64encode((kl / f'k{f + 1:04d}.jpg').read_bytes()).decode() + '"' for f in range(n))
    html = STRONA.replace('@W', str(szer)).replace('@H', str(szer * 9 // 16)).replace('@D', dane)
    (OUT / 'obrot.html').write_text(html, encoding='utf-8')
    print(f'obrot.html: {n} klatek, {len(html) / 1e6:.1f} MB')
