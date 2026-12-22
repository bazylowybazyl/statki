"""Obrót niszczyciela o 360 stopni: klatki w .tmp/blender/niszczyciel-tn-nowy/obrot/ i jedna strona obrot.html, na której obraca się go myszą.

blender --background --factory-startup -P scripts/blender/niszczyciel_tn/ns_obrot.py -- [klatki=72] [szer=1280] [probki=20] [od=0 do=36] [strona]
Czyta zapisaną scenę (ns_scena.py … zapis strugi). `od`, `do`: część klatek, żeby liczyć w dwóch procesach; `strona`: tylko złóż html z gotowych.
Ta sama strona co przy Aquili (`supercapital_tn/obrot.py`), kadr dla okrętu o długości 326 j.
"""
import base64
import re
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
WARSZTAT = Path(__file__).resolve().parent.parent / 'supercapital_tn'
sys.path.insert(0, str(WARSZTAT))
import karta

OPC = dict(a.split('=', 1) if '=' in a else (a, '1') for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'niszczyciel-tn-nowy'
kl = OUT / 'obrot'
kl.mkdir(exist_ok=True)
n = int(OPC.get('klatki', 72))
szer = int(OPC.get('szer', 1280))
KADR, CEL = 400, Vector((-4, 0, 2))


def kier(az, el):
    return Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))


if 'strona' not in OPC:
    bpy.ops.wm.open_mainfile(filepath=str(OUT / 'niszczyciel-tn-nowy.blend'), load_ui=False)
    sc = bpy.context.scene
    karta.wlacz(sc)
    kam = sc.camera.copy()
    kam.data = sc.camera.data.copy()
    sc.collection.objects.link(kam)
    kam.data.lens = 60
    sc.camera = kam
    slo = bpy.data.objects['Słońce']
    for f in range(n):
        az = 32 + 360 * f / n
        el = 24 + 9 * sin(radians(360 * f / n - 40))
        v = kier(az, el)
        kam.location = CEL + v * (KADR * 60 / 36)
        for o, w in ((kam, v), (slo, kier(az + 44, 32))):
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = w.to_track_quat('Z', 'Y')
            o.keyframe_insert('rotation_quaternion', frame=f + 1)
        kam.keyframe_insert('location', frame=f + 1)
    sc.frame_start, sc.frame_end = int(OPC.get('od', 0)) + 1, int(OPC.get('do', n))
    sc.render.resolution_x, sc.render.resolution_y = szer, szer * 9 // 16
    sc.cycles.samples = int(OPC.get('probki', 20))
    sc.render.use_persistent_data = True
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 86
    sc.render.filepath = str(kl / 'k')
    t = time.time()
    bpy.ops.render.render(animation=True)
    print(f'obrót: klatki {sc.frame_start}-{sc.frame_end}, {time.time() - t:.1f} s')

if 'od' not in OPC or 'strona' in OPC:
    wzor = re.search(r'STRONA = """(.*?)"""', (WARSZTAT / 'obrot.py').read_text(encoding='utf-8'), re.S).group(1)
    wzor = wzor.replace('Supercapital Terra Novy: obrót', 'Niszczyciel Terra Novy: obrót')
    dane = ',\n'.join('"' + base64.b64encode((kl / f'k{f + 1:04d}.jpg').read_bytes()).decode() + '"' for f in range(n))
    html = wzor.replace('@W', str(szer)).replace('@H', str(szer * 9 // 16)).replace('@D', dane)
    (OUT / 'obrot.html').write_text(html, encoding='utf-8')
    print(f'obrot.html: {len(html) / 1e6:.1f} MB')
