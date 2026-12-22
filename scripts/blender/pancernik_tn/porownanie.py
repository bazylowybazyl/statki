"""Zestawienie w jednej skali z góry: Aquila, a pod nią trzy pancerniki (nowy Terra Novy, Marsa i Bellator).

blender --background --factory-startup -P scripts/blender/pancernik_tn/porownanie.py -- [szer=2000] [probki=24]
Czyta zapisane sceny (scena.py … zapis) i cudze modele tylko do odczytu.
"""
import sys
import time
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'supercapital_tn'))
import karta

KAT = Path(__file__).resolve().parents[3]
OUT = KAT / '.tmp' / 'blender' / 'pancernik-tn-nowy'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'pancernik-tn-nowy.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)


def wczytaj(plik, bez):
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if n not in bez]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH' and not o.name.startswith('Struga')}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


def ustaw(ob, x, y, kat=0):
    """Środek obrysu okrętu w (x, y); dziób w prawo."""
    n = bpy.data.objects.new('uchwyt', None)
    sc.collection.objects.link(n)
    zb = set(ob)
    p = [o.matrix_world @ Vector(r) for o in ob for r in o.bound_box]
    s = Vector([(min(q[i] for q in p) + max(q[i] for q in p)) / 2 for i in range(3)])
    print([round(max(q[i] for q in p) - min(q[i] for q in p)) for i in range(3)])
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    n.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(radians(kat), 4, 'Z') @ Matrix.Translation(-s)


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)
nowy = [o for o in sc.objects if o.type == 'MESH']
aq = wczytaj(KAT / '.tmp/blender/supercapital-tn/supercapital-tn.blend', {'Studio'})
mars = wczytaj(KAT / 'assets/mars/pancernik/pancernik-mars.blend', {'Studio  •  Kamery i oświetlenie', 'Studio'})
bel = wczytaj(KAT / '.tmp/blender/pancernik-tn/pancernik-tn.blend', {'scena', 'strugi', 'tlo', 'gniazda', 'Collection'})
bpy.context.view_layer.update()
for ob, x, y in ((aq, 0, 250), (nowy, -790, -330), (mars, 20, -330), (bel, 780, -330)):
    ustaw(ob, x, y)
d = bpy.data.cameras.new('Zestaw')
k = bpy.data.objects.new('Zestaw', d)
sc.collection.objects.link(k)
k.location, d.type, d.ortho_scale, d.clip_end = (0, 0, 5000), 'ORTHO', 2420, 20000
sc.camera = k
sc.render.resolution_x = int(OPC.get('szer', 2000))
sc.render.resolution_y = int(sc.render.resolution_x * .50) // 2 * 2
sc.cycles.samples = int(OPC.get('probki', 24))
sc.render.filepath = str(OUT / 'out' / 'skala.png')
t = time.time()
bpy.ops.render.render(write_still=True)
print(f'skala: {time.time() - t:.1f} s')
