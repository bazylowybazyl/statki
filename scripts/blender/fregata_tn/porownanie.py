"""Zestawienie w jednej skali: Velox, Custos (obecna fregata TN), M-14 (fregata Marsa), nowy niszczyciel i pancernik TN oraz Aquila.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/fregata_tn/porownanie.py -- [szer=1800] [probki=20]
        [widoki=zestaw,skala,szyk,obok,mini]
        [bez=aquila,pancernik,niszczyciel] (pomija duże okręty)
Czyta zapisaną scenę (scena.py … zapis) i cudze modele tylko do odczytu. Wszystkie są w jednostkach gry.
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU.parent / 'supercapital_tn'))
import karta

KAT = TU.parents[2]
OUT = KAT / '.tmp' / 'blender' / 'fregata-tn-nowa'
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
WIDOKI = OPC.get('widoki', 'zestaw,skala,szyk,obok,mini').split(',')
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'fregata-tn-nowa.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)


def wczytaj(plik, bez):
    """Dołącza kolekcje modelu do nowej kolekcji."""
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if n not in bez]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH' and not o.name.startswith('Struga')}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


def ustaw(ob):
    n = bpy.data.objects.new('uchwyt', None)
    sc.collection.objects.link(n)
    zb = set(ob)
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    return n


for o in [o for o in sc.objects if o.name.startswith('Struga')]:
    bpy.data.objects.remove(o)          # dopalanie należy do ujęć okrętu, w zestawieniu silniki wszystkich są zgaszone
grupy = {'velox': [o for o in sc.objects if o.type == 'MESH']}
grupy['custos'] = wczytaj(KAT / '.tmp/blender/fregata-tn/fregata-tn.blend', {'scena', 'strugi', 'tlo', 'gniazda', 'Collection', 'eksport', 'blokout', 'wieza'})
grupy['m14'] = wczytaj(KAT / 'assets/mars/fregata/fregata-mars.blend', {'Studio  •  Kamery i oświetlenie', 'Studio • Kamery i oświetlenie'})
BEZ = OPC.get('bez', '').split(',')
if 'aquila' not in BEZ and {'zestaw', 'skala'} & set(WIDOKI):
    grupy['aquila'] = wczytaj(KAT / '.tmp/blender/supercapital-tn/supercapital-tn.blend', {'Studio'})
for n in ('pancernik', 'niszczyciel'):                  # modele sesji obok: bierze stan z dysku, brakujący pomija
    p = KAT / f'.tmp/blender/{n}-tn-nowy/{n}-tn-nowy.blend'
    if n not in BEZ and p.exists() and {'szyk', 'skala'} & set(WIDOKI):
        grupy[n] = wczytaj(p, {'Studio'})
bpy.context.view_layer.update()


def obrys(ob):
    """Skrajne punkty siatek w układzie okrętu (dziób +X)."""
    P = []
    for o in ob:
        if len(o.data.vertices):
            a = np.empty(len(o.data.vertices) * 3, np.float32)
            o.data.vertices.foreach_get('co', a)
            m = np.array(o.matrix_world)
            P.append(a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
    P = np.concatenate(P)
    return P.min(0), P.max(0)


OBR = {n: obrys(o) for n, o in grupy.items()}
for n, (a, b) in OBR.items():
    print(f'{n}: ' + ' x '.join(f'{v:.0f}' for v in b - a) + ' j.')
UCH = {n: ustaw(o) for n, o in grupy.items()}


def kamera(cel, az, el, szer, ogn, orto):
    d = bpy.data.cameras.new('Zestaw')
    o = bpy.data.objects.new('Zestaw', d)
    sc.collection.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    o.location = Vector(cel) + v * (2500 if orto else szer * ogn / 36)
    o.rotation_euler = (0, 0, 0) if el == 90 else v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end, d.lens = 1, 60000, ogn
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    return o


def rzad(nazwy, y, x0, odst):
    """Okręty jeden za drugim wzdłuż X, środkami na linii y, z równymi odstępami."""
    w, x = {}, x0
    for n in nazwy:
        if n in OBR:
            a, b = OBR[n]
            w[n] = (x - a[0], y - (a[1] + b[1]) / 2, 0, 0)
            x += b[0] - a[0] + odst
    return w


def w_kadrze(kam, prop, miejsca):
    """Pozycje z miejsca w kadrze: okręt → (x, y kadru 0..1 od lewego górnego rogu, odległość od kamery)."""
    cel, az, el, szer, ogn, _ = kam
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    pr, gora = Vector((-sin(a), cos(a), 0)), Vector((-cos(a) * sin(e), -sin(a) * sin(e), cos(e)))
    w = {}
    for n, (x, y, odl) in miejsca.items():
        if n in OBR:
            s = odl * 36 / ogn
            p = Vector(cel) + v * (szer * ogn / 36 - odl) + pr * (x - .5) * s + gora * (.5 - y) * s * prop
            sr = (OBR[n][0] + OBR[n][1]) / 2
            w[n] = (*(p - Vector(sr.tolist())), 0)
    return w


K_SZYK, K_OBOK = ((0, 0, 0), 38, 22, 300, 50, False), ((0, 0, 0), 38, 26, 300, 60, False)
UKLADY = {
    # widok: {okręt: (x, y, z, obrót)}, kamera, proporcje, słońce (azymut, elewacja)
    'zestaw': ({'custos': (-150, -4, 0, 90), 'velox': (-48, 0, 0, 90), 'm14': (60, 4, 0, 90), 'aquila': (404, -470, -700, 90)},
               ((20, 0, 0), 0, 90, 500, 60, True), .42, (150, 38)),
    'skala': ({'aquila': (0, 0, 0, 0), **rzad(('velox', 'custos', 'm14', 'niszczyciel', 'pancernik'), -545, -912, 60)},
              ((-35, -176, 0), 0, 90, 1980, 60, True), .56, (62, 36)),
    'szyk': (w_kadrze(K_SZYK, .46, {'velox': (.77, .69, 450), 'niszczyciel': (.46, .49, 1000), 'pancernik': (.235, .27, 2200)}), K_SZYK, .46, (74, 30)),
    'obok': (w_kadrze(K_OBOK, .5625, {'velox': (.29, .56, 520), 'm14': (.73, .50, 520)}), K_OBOK, .5625, (74, 30)),
    'mini': ({'velox': (0, 0, 0, 0), 'custos': (0, 100, 0, 0), 'm14': (0, -100, 0, 0)}, ((0, 0, 0), -90, 50, 440, 90, True), .56, (-18, 30)),
}
SLONCE = sc.objects['Słońce']
for n in WIDOKI:
    t = time.time()
    poz, kam, prop, (sa, se) = UKLADY[n]
    for u, w in UCH.items():
        x, y, z, k = poz.get(u, (0, 0, -90000, 0))
        w.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(radians(k), 4, 'Z')
    v = Vector((cos(radians(sa)) * cos(radians(se)), sin(radians(sa)) * cos(radians(se)), sin(radians(se))))
    SLONCE.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    sc.camera = kamera(*kam)
    sc.render.resolution_x = int(OPC.get('szer', 1800))
    sc.cycles.samples = int(OPC.get('probki', 20))
    if n == 'mini':                     # dokładnie tyle pikseli, ile okręt ma w grze z daleka: 120 px na 165 j.
        sc.render.resolution_x, sc.cycles.samples = round(440 * 120 / 165), 48
    sc.render.resolution_y = int(sc.render.resolution_x * prop) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / f'{n}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
