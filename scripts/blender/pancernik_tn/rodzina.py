"""Rodzina Aquili na jednym ujęciu: Aquila, pancernik, niszczyciel i fregata Terra Novy, w jednej skali.

blender --background --factory-startup -P scripts/blender/pancernik_tn/rodzina.py -- [szer=2400] [probki=32] [widoki=lot,skala] [pre=]
Czyta zapisane sceny czterech okrętów (tylko do odczytu), wyniki: .tmp/blender/pancernik-tn-nowy/out/rodzina-*.png.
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
OUT = KAT / 'pancernik-tn-nowy'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'pancernik-tn-nowy.blend'), load_ui=False)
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


def uchwyt(ob):
    """Wspólny uchwyt okrętu ze środkiem obrysu w zerze."""
    n = bpy.data.objects.new('uchwyt', None)
    sc.collection.objects.link(n)
    p = [o.matrix_world @ Vector(r) for o in ob for r in o.bound_box]
    s = Vector([(min(q[i] for q in p) + max(q[i] for q in p)) / 2 for i in range(3)])
    zb = set(ob)
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    print([round(max(q[i] for q in p) - min(q[i] for q in p)) for i in range(3)])
    return n, Matrix.Translation(-s)


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)
panc = [o for o in sc.objects if o.type == 'MESH']
OKR = {'pancernik': panc, 'aquila': wczytaj(KAT / 'supercapital-tn/supercapital-tn.blend'),
       'niszczyciel': wczytaj(KAT / 'niszczyciel-tn-nowy/niszczyciel-tn-nowy.blend'), 'fregata': wczytaj(KAT / 'fregata-tn-nowa/fregata-tn-nowa.blend')}
bpy.context.view_layer.update()
UCH = {k: uchwyt(v) for k, v in OKR.items()}


def kamera(cel, az, el, szer, ogn, orto):
    d = bpy.data.cameras.new('Rodzina')
    o = bpy.data.objects.new('Rodzina', d)
    sc.collection.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    o.location = Vector(cel) + v * (6000 if orto else szer * ogn / 36)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = v.to_track_quat('Z', 'Y') if el < 90 else Matrix.Identity(3).to_quaternion()
    d.clip_start, d.clip_end, d.lens = 5, 60000, ogn
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    return o


def w_kadrze(kam, prop, miejsca):
    """Położenia okrętów z miejsca w kadrze: (x, y od lewego górnego rogu, 0..1; odległość od kamery)."""
    cel, az, el, szer, ogn, _ = kam
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    pr, gora = Vector((-sin(a), cos(a), 0)), Vector((-cos(a) * sin(e), -sin(a) * sin(e), cos(e)))
    w = {}
    for n, (x, y, odl) in miejsca.items():
        s = odl * 36 / ogn
        w[n] = tuple(Vector(cel) + v * (szer * ogn / 36 - odl) + pr * (x - .5) * s + gora * (.5 - y) * s * prop)
    return w


K_LOT = ((0, 0, 0), 34, 23, 1000, 50, False)
UKLADY = {
    # widok: położenia okrętów (x ku dziobowi, y na lewą burtę, z), kamera, proporcje
    'lot': (w_kadrze(K_LOT, .58, {'aquila': (.685, .275, 3500), 'pancernik': (.30, .575, 1980), 'niszczyciel': (.76, .70, 1330), 'fregata': (.485, .84, 930)}),
            K_LOT, .58),
    'skala': ({'aquila': (0, 225, 0), 'pancernik': (-522, -335, 0), 'niszczyciel': (165, -335, 0), 'fregata': (560, -335, 0)}, ((0, 0, 0), 0, 90, 2000, 60, True), .62),
}
sc.render.resolution_x = int(OPC.get('szer', 2400))
sc.cycles.samples = int(OPC.get('probki', 32))
for n in OPC.get('widoki', 'lot,skala').split(','):
    t = time.time()
    poz, kam, prop = UKLADY[n]
    for k, p in poz.items():
        u, s = UCH[k]
        u.matrix_world = Matrix.Translation(p) @ s
    sc.camera = kamera(*kam)
    sc.render.resolution_y = int(sc.render.resolution_x * prop) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / f'{OPC.get("pre", "")}rodzina-{n}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
