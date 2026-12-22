# WARSZTAT NOŚNIKÓW PROPAGANDY: pomocnicy Terra Novy (r01-warsztat.py, r01-terra-nova.py) bez czyszczenia sceny, wypiek
# okluzji i eksport GLB. Metry, przód nośnika = +Y, góra = +Z, środek u podstawy. Alfa koloru = kod powierzchni
# (umowa materiałów ringu 21): 0 metal i ceramika, .06 posadzka, .11 żółć, .17 mosiądz, .23 blacha perforowana,
# .35 szkło z oknami, .61 kabiny, .81 ciepłe światło, .85 oprawy, .89 godło, 1 cyjan.
import math, re
from pathlib import Path
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

KAT = Path(__file__).resolve().parents[1]
for _n in ('r01-warsztat.py', 'r01-terra-nova.py'):
    _p = KAT / _n
    _q = dict(globals()); _q['__file__'] = str(_p); _q['Path'] = Path
    exec(compile(_p.read_text(encoding='utf-8').replace('bpy.ops.wm.read_factory_settings(use_empty=True)', ''), str(_p), 'exec'), _q)
    globals().update({k: v for k, v in _q.items() if not k.startswith('__')})
KODY = {slab: .06, signal: .11, brass: .17, vent: .23, glazing: .35, szklo_ogrodu: .47, soft: .61, strip: .81, polar: .85, enamel: .89, scuk: .925, aqua: 1.0}
czerwone = mat('PROP • światła przeszkodowe', (1, .05, .02)); KODY[czerwone] = .81
grzbiet = mat('PROP • tył panelu', (.05, .062, .074), .5, .5)


def wygnij(od, R):
    """Wygięcie wszystkiego, co dodano od indeksu `od`, na walec o promieniu R: środek ekranu wysunięty ku widzowi."""
    for i in range(od, len(V)):
        x, y, z = V[i]; a = x / R; V[i] = ((R + y) * math.sin(a), (R + y) * math.cos(a) - R, z)


def loft(profil, warstwy, m):
    """Profil [(x, y)] przez warstwy [(z, skala x, skala y, przes. x, przes. y)]."""
    hull(profil, warstwy, m)


def owal(a, b, r, n=5):
    """Prostokąt zaokrąglony (pół-szerokości a, b, promień r) jako profil do `loft`."""
    p = []
    for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1):
            t = (j + i / n) * math.pi / 2
            p.append((sx * (a - r) + r * math.cos(t), sy * (b - r) + r * math.sin(t)))
    return p


def wypiek(siatka, kolory, zasieg, kier=40):
    """Okluzja otoczenia w kolorze wierzchołków (zasięg w metrach); powierzchnie świecące bez zmian."""
    bvh = BVHTree.FromPolygons([v.co for v in siatka.vertices], [p.vertices[:] for p in siatka.polygons])
    K = []
    for i in range(kier):
        a = i * 2.39996323; z = (i + .5) * 2 / kier - 1; r = math.sqrt(1 - z * z); K.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    norm = [Vector() for _ in siatka.vertices]
    for p in siatka.polygons:
        for i in p.vertices: norm[i] += p.normal * p.area
    for i, v in enumerate(siatka.vertices):
        r, g, b, t = kolory[i]
        if t > .55: continue
        n = norm[i].normalized() if norm[i].length else Vector((0, 0, 1)); s = v.co + n * .35; suma = wolne = 0
        for d in K:
            a = d.dot(n)
            if a < .1: continue
            suma += a; h = bvh.ray_cast(s, d, zasieg)[3]; wolne += a * (1 if h is None else (h / zasieg) ** .7)
        ao = .16 + .84 * (wolne / max(suma, .001)) ** 1.2; kolory[i] = (r * ao, g * ao, b * ao, t)


def model(nazwa, zasieg=120, kat=32):
    """Bufor warsztatu → jeden obiekt z kolorem, okluzją i gładkim cieniowaniem krzywizn (ostre krawędzie od `kat` stopni)."""
    # wspólne wierzchołki jednej ściany zostają; różne materiały mają osobne wierzchołki, bo bryły warsztatu się nie łączą
    kol = [None] * len(V)
    for f, m in zip(F, M):
        c = (*pal[m].diffuse_color[:3], KODY.get(m, 0.0))
        for i in f: kol[i] = c
    s = bpy.data.meshes.new(nazwa); s.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); s.update()
    wypiek(s, kol, zasieg)
    a = s.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
    a.data.foreach_set('color', [q for c in kol for q in (c or (0, 0, 0, 0))]); s.color_attributes.active_color = a
    s.shade_smooth(); s.set_sharp_from_angle(angle=math.radians(kat))
    o = bpy.data.objects.new(nazwa, s); bpy.context.scene.collection.objects.link(o)
    n = sum(len(f) - 2 for f in F); print(f'{nazwa}: {n} trójkątów, {len(V)} wierzchołków', flush=True)
    V.clear(); F.clear(); M.clear(); sad.clear()
    return o


def zapisz(obiekty, sciezka):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obiekty: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(sciezka), export_format='GLB', use_selection=True, export_yup=False, export_materials='NONE',
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False)
    print('zapis', sciezka, Path(sciezka).stat().st_size // 1024, 'kB', flush=True)
