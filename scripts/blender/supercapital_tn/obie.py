"""Dwie propozycje flagowca Terra Novy w tym samym świetle, z tych samych kamer i w jednej skali.

blender --background --factory-startup -P scripts/blender/supercapital_tn/obie.py -- [widoki=dziob,gra,burta,rufa,zestaw4] [szer=1200] [probki=32] [ktore=ptak,sport]
Czyta zapisane sceny obu propozycji oraz modele Marsa i Bellatora (tylko odczyt). Wynik: .tmp/blender/supercapital-tn/out/obie-*.png,
planszę z podpisami składa obie_plansza.py (zwykły Python z PIL).
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import karta

KAT = Path(__file__).resolve().parents[3]
OUT = KAT / '.tmp' / 'blender' / 'supercapital-tn'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'supercapital-tn.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)
SLONCE = next(o for o in sc.objects if o.type == 'LIGHT' and o.data.type == 'SUN')
GLOWNE = SLONCE.rotation_euler.copy()

KAM = {     # widok: cel względem środka okrętu, azymut, elewacja, szerokość, ogniskowa, orto, proporcje, słońce (azymut, elewacja)
    'dziob': ((0, 0, 0), 28, 24, 1800, 50, False, .5625, None),
    'gra': ((0, 0, 0), -90, 50, 2100, 90, False, .46, (-18, 30)),
    'gora': ((0, 0, 0), 0, 90, 1840, 60, True, .42, (62, 36)),
    'burta': ((0, 0, 20), -90, 0, 1840, 60, True, .27, (-38, 40)),
    'rufa': ((0, 0, -10), 148, 26, 1960, 55, False, .5625, (80, 26)),
    'przod': ((0, 0, 0), 0, 6, 900, 90, False, .60, None),
}


def wczytaj(plik, bez):
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if n not in bez]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH' and not o.name.lower().startswith(('strug', 'gwiazd', 'niebo'))}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


def uchwyt(ob):
    """Wspólny rodzic z początkiem w środku bryły (bez anten): model daje się postawić w dowolnym miejscu."""
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in ob:
        if not o.data.vertices:
            continue
        v = np.empty(len(o.data.vertices) * 3)
        o.data.vertices.foreach_get('co', v)
        m = np.array(o.matrix_world)
        w = v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
        lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
    n = bpy.data.objects.new('uchwyt', None)
    sc.collection.objects.link(n)
    n.location = (.5 * (lo[0] + hi[0]), 0, 0)
    bpy.context.view_layer.update()
    zb = set(ob)
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    print('wymiary', (hi - lo).round(0).tolist())
    return n


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)
WID = OPC.get('widoki', 'dziob,gra,burta,rufa').split(',')
MOD = {'ptak': [o for o in sc.objects if o.type == 'MESH'],
       'sport': wczytaj(KAT / '.tmp/blender/supercapital-tn-sport/supercapital-tn-sport.blend', {'Studio'})}
if 'zestaw4' in WID:
    MOD['mars'] = wczytaj(KAT / 'assets/mars/supercapital/supercapital-mars.blend', {'Studio  •  Kamery i oświetlenie'})
    MOD['bellator'] = wczytaj(KAT / '.tmp/blender/pancernik-tn/pancernik-tn.blend', {'scena', 'strugi', 'tlo', 'gniazda', 'Collection'})
bpy.context.view_layer.update()
UCH = {n: uchwyt(o) for n, o in MOD.items()}
kam_d = bpy.data.cameras.new('Obie')
kam = bpy.data.objects.new('Obie', kam_d)
sc.collection.objects.link(kam)
sc.camera = kam


def ujecie(cel, az, el, szer, ogn, orto, slonce):
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    kam.location = Vector(cel) + v * (6000 if orto else szer * ogn / 36)
    kam.rotation_euler = (0, 0, 0) if el == 90 else v.to_track_quat('Z', 'Y').to_euler()
    kam_d.clip_start, kam_d.clip_end, kam_d.lens = 5, 60000, ogn
    kam_d.type = 'ORTHO' if orto else 'PERSP'
    if orto:
        kam_d.ortho_scale = szer
    if slonce:
        a, e = radians(slonce[0]), radians(slonce[1])
        SLONCE.rotation_euler = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e))).to_track_quat('Z', 'Y').to_euler()
    else:
        SLONCE.rotation_euler = GLOWNE


def pokaz(nazwy):
    for n, ob in MOD.items():
        for o in ob:
            o.hide_render = n not in nazwy


def render(nazwa, prop):
    t = time.time()
    sc.render.resolution_y = int(sc.render.resolution_x * prop) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / f'obie-{nazwa}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{nazwa}: {time.time() - t:.1f} s')


sc.render.resolution_x = int(OPC.get('szer', 1200))
sc.cycles.samples = int(OPC.get('probki', 32))
for w in WID:
    if w == 'zestaw4':
        pokaz(MOD)
        for n, (x, y) in {'bellator': (-1210, -440), 'ptak': (-690, 0), 'sport': (70, 0), 'mars': (830, 0)}.items():
            UCH[n].matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(radians(90), 4, 'Z')
        ujecie((-85, 0, 0), 0, 90, 2700, 60, True, None)
        render('zestaw4', .72)
        continue
    cel, az, el, szer, ogn, orto, prop, sl = KAM[w]
    for n in OPC.get('ktore', 'ptak,sport').split(','):
        pokaz((n,))
        UCH[n].matrix_world = Matrix()
        ujecie(cel, az, el, szer, ogn, orto, sl)
        render(f'{n}-{w}', prop)
