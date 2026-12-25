"""Superkapitał Marsa obok dotychczasowego okrętu Marsa (klasa Capital), Aquili i Augusty w jednej skali.

blender --background --factory-startup -P scripts/blender/olimp_mars/porownanie.py -- [szer=2400] [probki=28] [widoki=lot,skala] [pre=]
Czyta zapisane sceny okrętów (tylko do odczytu), wyniki: .tmp/blender/olimp-mars/out/porownanie-*.png.
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'supercapital_tn'))
import karta

KAT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender'
OUT = KAT / 'olimp-mars'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'olimp-mars.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)


def wczytaj(plik):
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if not n.startswith('Studio')]
    kol = bpy.data.collections.new(plik.stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH' and not o.name.startswith('Struga')}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


NOWE = [o for o in sc.objects if o.type == 'MESH' and not o.name.startswith('Struga')]
for o in sc.objects:                                        # wszystkie okręty z wyłączonym napędem, żeby długości dały się porównać
    o.hide_render = o.name.startswith('Struga')
MARS = KAT.parents[1] / 'assets' / 'mars'
FLOTA = {'olimp': NOWE, 'mars': wczytaj(MARS / 'supercapital' / 'supercapital-mars.blend'), 'aquila': wczytaj(KAT / 'supercapital-tn' / 'supercapital-tn.blend'),
         'augusta': wczytaj(KAT / 'augusta-tn' / 'augusta-tn.blend')}
bpy.context.view_layer.update()                             # wczytane obiekty mają położenie dopiero po odświeżeniu sceny
BAZA = {o.name: o.matrix_world.copy() for ob in FLOTA.values() for o in ob}
for k, ob in FLOTA.items():
    P = [BAZA[o.name] @ Vector(c) for o in ob for c in o.bound_box]
    print(k, 'od', [round(min(p[i] for p in P)) for i in range(3)], 'do', [round(max(p[i] for p in P)) for i in range(3)])


def postaw(nazwa, M):
    for o in FLOTA[nazwa]:
        o.matrix_world = M @ BAZA[o.name]


def kamera(cel, az, el, szer, ogn, orto):
    d = bpy.data.cameras.new('Porównanie')
    o = bpy.data.objects.new('Porównanie', d)
    sc.collection.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    o.location = Vector(cel) + v * (9000 if orto else szer * ogn / 36)
    o.rotation_euler = (0, 0, 0) if el > 89 else v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end, d.lens = 4, 80000, ogn
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    return o


UKLAD = {
    'lot': ({'olimp': (0, 0, 0), 'mars': (1350, -1950, 60), 'aquila': (-950, -2000, 60), 'augusta': (-900, 2650, 0)}, ((150, 330, 150), -52, 32, 8300, 50, False), .5625),
    'skala': ({'olimp': (0, 0, 0), 'augusta': (0, 2280, 0), 'mars': (1400, -1500, 0), 'aquila': (-1100, -1500, 0)}, ((80, 800, 0), 0, 90, 5900, 60, True), .93),
}
szer = int(OPC.get('szer', 2400))
sc.cycles.samples = int(OPC.get('probki', 28))
for n in OPC.get('widoki', 'lot,skala').split(','):
    t = time.time()
    miejsca, kam, prop = UKLAD[n]
    for k, p in miejsca.items():
        postaw(k, Matrix.Translation(p))
    sc.camera = kamera(*kam)
    sc.render.resolution_x, sc.render.resolution_y = szer, int(szer * prop) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / (OPC.get('pre', '') + 'porownanie-' + n + '.png'))
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
