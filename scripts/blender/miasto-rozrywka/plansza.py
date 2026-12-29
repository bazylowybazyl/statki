# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: rendery do planszy sylwetek (wszystkie budowle w jednej skali obok domu, wieżowca i cytadeli).

  blender -t 2 -b --factory-startup --python scripts/blender/miasto-rozrywka/plansza.py -- <katalog wyjścia>
Potem skład z podpisami: python scripts/blender/miasto-rozrywka/plansza_sklad.py <katalog wyjścia> <plansza.png>
"""
import bpy, sys, os, json, math
import numpy as np
TU = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, TU)
import podglad as V, bryly_wstepne as B
from siatka import Siatka
from mathutils import Matrix, Vector
REPO = os.path.abspath(os.path.join(TU, '..', '..', '..')); WY = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); os.makedirs(WY, exist_ok=True)
SK = bpy.context.scene.collection
ROLE = ['okladzina', 'beton', 'rama', 'zloto', 'okno', 'okno', 'dach', 'nawierzchnia', 'metal', 'okladzina-2', 'solar', 'lampa', 'szklo', 'drzwi', 'szklo-hali', 'murawa-1', 'ekran', 'ekran-plakat', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna', 'okno', 'zar', 'para', 'lampa', 'metal', 'szklo-hali', 'nawierzchnia', 'pasy']


def z_gry(nazwa):
    """Budynek z gry (umowa tn-1): barwy z numeru roli wierzchołka."""
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'dema/budynki-miasta/tn2', nazwa + '.glb')); ob = [o for o in bpy.context.selected_objects]; o = next(q for q in ob if q.name.startswith('lod0'))
    for q in ob:
        if q is not o: bpy.data.objects.remove(q, do_unlink=True)
    me = o.data; a = me.attributes['_ROLA'] if '_ROLA' in me.attributes else me.attributes['_rola']; r = np.empty(len(me.vertices) * 2, np.float32); a.data.foreach_get('vector', r); r = np.round(r[::2]).astype(int) % 32
    pv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', pv); ps = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', ps); rp = r[pv[ps]]; me.materials.clear(); nr = {}
    for k in np.unique(rp): nr[k] = len(me.materials); me.materials.append(V.material(ROLE[k]))
    me.polygons.foreach_set('material_index', np.array([nr[k] for k in rp], np.int32)); o.parent = None; o.matrix_world = Matrix.Identity(4); o.name = nazwa; V.losy(o); return o


def cytadela():
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'dema/budynki-miasta/cytadela/cytadela-iglica-lod1.glb')); g = bpy.data.objects.new('cytadela', None); SK.objects.link(g)
    for o in list(bpy.context.selected_objects):
        if o.parent is None and o is not g: o.parent = g
    return g


def ustaw(o, x, y, wid=True):
    o.location = (x, y, 0)
    for q in [o, *o.children_recursive]: q.hide_render = not wid


V.czysto(); V.scena(False, grunt=(.13, .155, .105)); SK = bpy.context.scene.collection
OB = {}
for r, f in B.BRYLY.items():
    S = Siatka(); f(S); o = S.obiekt(r, V.material); SK.objects.link(o); V.losy(o); OB[r] = o
OB['cytadela'] = cytadela(); OB['wiezowiec'] = z_gry('tn-wp-52x52-h-z2'); OB['dom'] = z_gry('tn-sz-24-d-z1')
SZER = {**{r: v[1] for r, v in B.SPIS.items()}, 'cytadela': (280, 280), 'wiezowiec': (52, 52), 'dom': (24, 16)}
wys = {}
for r, o in OB.items():
    bpy.context.view_layer.update(); z = [(q.matrix_world @ Vector(c)).z for q in [o, *o.children_recursive] if q.type == 'MESH' for c in q.bound_box]; wys[r] = max(z)
print('WYSOKOSCI', {k: round(v, 1) for k, v in wys.items()})

# 1. makieta: wszystko na jednym gruncie, kamera gry
MAK = {'cytadela': (-385, 430), 'stadion-galaktyczny': (10, 430), 'stadion-duzy': (378, 405), 'dom': (-512, 0), 'wiezowiec': (-428, 0), 'hotel-tani': (-334, 0), 'hotel-miejski': (-232, 8), 'hotel-luksusowy': (-110, 16), 'kasyno-duze': (28, 16), 'kasyno-male': (152, -8), 'stadion-maly': (302, 22)}
for r, (x, y) in MAK.items(): ustaw(OB[r], x, y)
V.kamera((-10, 334, 40), 41, -90, 3200, orto=1130, rx=2600, ry=1400, plik=os.path.join(WY, 'makieta.png'))
# 2 i 3. rząd: z ulicy i z góry, ta sama skala i te same kolumny
g = bpy.data.objects['grunt']; g.hide_render = True; KOL = ['dom', 'wiezowiec', 'hotel-tani', 'hotel-miejski', 'hotel-luksusowy', 'kasyno-male', 'kasyno-duze', 'stadion-maly', 'stadion-duzy', 'stadion-galaktyczny', 'cytadela']; x = 0.0; ODS = 40.0; poz = {}
for r in KOL: w = SZER[r][0]; poz[r] = x + w / 2; ustaw(OB[r], x + w / 2, 0); x += w + (ODS if r not in ('dom',) else 46)
L = x - ODS + 60; sr = L / 2 - 30; px = 2600 / L
V.kamera((sr, 0, 150), 0, -90, 1500, orto=L, rx=2600, ry=int(330 * px), plik=os.path.join(WY, 'ulica.png'), przezr=True)
V.kamera((sr, 0, 0), 90, -90, 1500, orto=L, rx=2600, ry=int(385 * px), plik=os.path.join(WY, 'gora.png'), przezr=True)
json.dump(dict(L=L, px=px, x0=-30, kol=KOL, poz=poz, szer=SZER, wys=wys, makieta=MAK, orto=1130, cel=(-10, 334, 40), el=41, spis={r: list(v) for r, v in B.SPIS.items()}), open(os.path.join(WY, 'plansza.json'), 'w', encoding='utf-8'), ensure_ascii=False)

# 4. każda budowla z bliska, kamera gry od narożnika frontu
g.hide_render = False
for r in B.BRYLY:
    for q in OB.values(): ustaw(q, 0, 0, False)
    ustaw(OB[r], 0, 0); dl, gl = SZER[r]; m = max(dl * .92, gl * .92, wys[r] * 1.02); V.kamera((0, 0, wys[r] * .40), 36, -116, m * 3.4, fov=30 if wys[r] < 90 or dl > 200 else 27, rx=1280, ry=960, plik=os.path.join(WY, 'z-' + r + '.png'))
