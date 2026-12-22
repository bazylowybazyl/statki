"""Zestawienie w jednej skali: nowy niszczyciel, Aquila, nowy pancernik, Hasta i M-07 z Marsa.

blender --background --factory-startup -P scripts/blender/niszczyciel_tn/ns_porownanie.py -- [szer=2400] [probki=32] [widoki=skala,trojka]
Czyta zapisane sceny (ns_scena.py … zapis) i cudze modele tylko do odczytu. Położenia podpisów zapisuje w out/<widok>.json (piksele).
"""
import json
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'supercapital_tn'))
import karta

KAT = Path(__file__).resolve().parents[3]
OUT = KAT / '.tmp' / 'blender' / 'niszczyciel-tn-nowy'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'niszczyciel-tn-nowy.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)


def wczytaj(plik, bez):
    """Dołącza kolekcje modelu do nowej kolekcji pod jednym obiektem nadrzędnym."""
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if not n.startswith(bez)]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH' and not o.name.startswith('Struga')}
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


def zakres(ob):
    P = [o.matrix_world @ Vector(b) for o in ob for b in o.bound_box]
    return [(min(p[i] for p in P), max(p[i] for p in P)) for i in range(3)]


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)          # w zestawieniu silniki wszystkich są zgaszone
WID = OPC.get('widoki', 'skala,trojka').split(',')
okrety = {'Niszczyciel': [o for o in sc.objects if o.type == 'MESH'],
          'Hasta': wczytaj(KAT / '.tmp/blender/niszczyciel-tn/niszczyciel-tn.blend', ('scena', 'strugi', 'tlo', 'gniazda', 'Collection')),
          'M-07': wczytaj(KAT / 'assets/mars/niszczyciel/niszczyciel-mars.blend', ('Studio',))}
if 'skala' in WID:
    okrety['Aquila'] = wczytaj(KAT / '.tmp/blender/supercapital-tn/supercapital-tn.blend', ('Studio',))
    okrety['Pancernik'] = wczytaj(KAT / '.tmp/blender/pancernik-tn-nowy/pancernik-tn-nowy.blend', ('Studio',))
bpy.context.view_layer.update()
WYM = {n: zakres(o) for n, o in okrety.items()}
for n, ((a, b), (c, d), (e, f)) in WYM.items():
    print(f'{n}: {b - a:.0f} x {d - c:.0f} x {f - e:.0f} j.')
uch = {n: ustaw(o, Matrix()) for n, o in okrety.items()}


def kamera(cel, az, el, szer, ogn, orto):
    d = bpy.data.cameras.new('Zestaw')
    o = bpy.data.objects.new('Zestaw', d)
    sc.collection.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    o.location = Vector(cel) + v * (4000 if orto else szer * ogn / 36)
    o.rotation_euler = (0, 0, 0) if el == 90 else v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end, d.lens = 2, 40000, ogn
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    return o


sr = lambda n, i: .5 * (WYM[n][i][0] + WYM[n][i][1])
UKLADY = {
    # widok: {okręt: (x, y, z, obrót) środka}, kamera, proporcje, słońce (azymut, elewacja)
    'skala': ({'Aquila': (-430, 0, 0, 0), 'Pancernik': (830, 270, 0, 0), 'Niszczyciel': (650, -10, 0, 0), 'Hasta': (1020, -10, 0, 0), 'M-07': (650, -235, 0, 0)},
              ((-48, 0, 0), 0, 90, 2600, 60, True), .33, (62, 44)),
    'trojka': ({'Niszczyciel': (30, 0, 0, 0), 'Hasta': (-120, 178, -14, 0), 'M-07': (-70, -190, -14, 0)},
               ((-44, 6, -12), 40, 34, 640, 60, False), .5625, (78, 32)),
}
sc.render.resolution_x = int(OPC.get('szer', 2400))
sc.cycles.samples = int(OPC.get('probki', 32))
for n in WID:
    t = time.time()
    poz, kam, prop, (az, el) = UKLADY[n]
    for k, u in uch.items():
        if k in poz:
            x, y, z, o = poz[k]
            u.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(radians(o), 4, 'Z') @ Matrix.Translation((-sr(k, 0), -sr(k, 1), 0))
        for ob in okrety[k]:
            ob.hide_render = k not in poz
    v = Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))
    slo = bpy.data.objects['Słońce']
    slo.rotation_mode = 'XYZ'
    slo.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    sc.camera = kamera(*kam)
    sc.render.resolution_y = int(sc.render.resolution_x * prop) // 2 * 2
    bpy.context.view_layer.update()
    podpisy = {}
    for k in poz:                                   # punkt pod środkiem okrętu, dla podpisu na planszy
        x, y, z, _ = poz[k]
        dol = WYM[k][1][0] - sr(k, 1)
        q = world_to_camera_view(sc, sc.camera, Vector((x, y + dol, z) if n == 'skala' else (x + .5 * (WYM[k][0][1] - WYM[k][0][0]), y, z)))
        podpisy[k] = dict(x=q.x, y=1 - q.y, dl=WYM[k][0][1] - WYM[k][0][0], szer=WYM[k][1][1] - WYM[k][1][0])
    (OUT / 'out' / f'{n}.json').write_text(json.dumps(podpisy, ensure_ascii=False, indent=1), encoding='utf-8')
    sc.render.filepath = str(OUT / 'out' / f'{n}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
