"""Zestawienie w jednej skali: okręt-oko, Aquila, supercapital Marsa i Bellator.

blender --background --factory-startup -P scripts/blender/supercapital_tn_oko/porownanie.py -- [szer=1800] [probki=24] [widoki=zestaw,szyk]
Czyta zapisane sceny (scena.py … zapis) i cudze modele tylko do odczytu.
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'supercapital_tn'))
import karta

KAT = Path(__file__).resolve().parents[3]
OUT = KAT / '.tmp' / 'blender' / 'supercapital-tn-oko'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'supercapital-tn-oko.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)


def wczytaj(plik, bez):
    """Dołącza kolekcje modelu do nowej kolekcji pod jednym obiektem nadrzędnym."""
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if n not in bez]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH'}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


def ustaw(ob, M):
    n = bpy.data.objects.new('uchwyt', None)
    sc.collection.objects.link(n)
    zb = set(ob)
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    n.matrix_world = M
    return n


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)          # dopalanie należy do ujęć okrętu, w zestawieniu silniki wszystkich są zgaszone
tn = [o for o in sc.objects if o.type == 'MESH']
mars = wczytaj(KAT / 'assets/mars/supercapital/supercapital-mars.blend', {'Studio  •  Kamery i oświetlenie'})
bel = wczytaj(KAT / '.tmp/blender/pancernik-tn/pancernik-tn.blend', {'scena', 'strugi', 'tlo', 'gniazda', 'Collection'})
aq = [o for o in wczytaj(KAT / '.tmp/blender/supercapital-tn/supercapital-tn.blend', {'Studio'}) if not o.name.startswith('Struga')]
bpy.context.view_layer.update()
uch = [ustaw(o, Matrix()) for o in (tn, aq, mars, bel)]


def kamera(cel, az, el, szer, ogn, orto):
    d = bpy.data.cameras.new('Zestaw')
    o = bpy.data.objects.new('Zestaw', d)
    sc.collection.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    o.location = Vector(cel) + v * (6000 if orto else szer * ogn / 36)
    o.rotation_euler = (0, 0, 0) if el == 90 else v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end, d.lens = 5, 60000, ogn
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    return o


UKLADY = {
    # widok: ((x, y, z, obrót) dla oka, Aquili, Marsa, Bellatora), kamera, proporcje
    'zestaw': (((0, 0, 0, 90), (-790, 0, 0, 90), (780, 20, 0, 90), (-1330, -560, 0, 90)), ((-250, 0, 0), 0, 90, 2900, 60, True), .66),
    'szyk': (((0, 0, 0, 0), (-420, 1050, -40, 0), (-420, -1000, -60, 0), (250, -640, -90, 0)), ((-120, 60, -40), 34, 30, 3300, 60, False), .5625),
}
sc.render.resolution_x = int(OPC.get('szer', 1800))
sc.cycles.samples = int(OPC.get('probki', 24))
for n in OPC.get('widoki', 'zestaw,szyk').split(','):
    t = time.time()
    poz, kam, prop = UKLADY[n]
    for u, (x, y, z, k) in zip(uch, poz):
        u.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(radians(k), 4, 'Z')
    sc.camera = kamera(*kam)
    sc.render.resolution_y = int(sc.render.resolution_x * prop) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / f'{n}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
