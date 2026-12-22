"""Plansza w jednej skali: fregata, niszczyciel, jacht „Stella Nova” i Bellator — z góry, z boku i w szyku.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/plansza.py -- [px=2.0] [probki=64] [widoki=gora,burta,szyk]
Czyta zapisaną scenę jacht-tn.blend (scena.py … zapis); cudze modele dołącza tylko do odczytu, do własnej sceny.
Rendery idą do koncowe/plansza-*.png razem z wymiary.json, podpisy dokłada plansza_podpisy.py (zwykły Python z PIL).
"""
import json
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import karta

KAT = Path(__file__).resolve().parents[4]
BL = KAT / '.tmp' / 'blender'
OUT = BL / 'supercapital-tn-sport' / 'jacht'
(OUT / 'koncowe').mkdir(exist_ok=True)
OPC = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else {}
PX = float(OPC.get('px', 2.0))          # piksele na jednostkę gry w rzutach
bpy.ops.wm.open_mainfile(filepath=str(OUT / 'jacht-tn.blend'), load_ui=False)
sc = bpy.context.scene
karta.wlacz(sc)
# spokojne tło zamiast gwiazd, bez poświaty
for n in sc.world.node_tree.nodes:
    if n.type == 'MIX_SHADER' and n.inputs[0].is_linked and n.inputs[0].links[0].from_socket.name == 'Is Camera Ray':
        e = sc.world.node_tree.nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (.037, .058, .086, 1)
        sc.world.node_tree.links.new(e.outputs[0], n.inputs[2])
    if n.type == 'EMISSION' and abs(n.inputs[1].default_value - .14) < 1e-4 and not n.inputs[1].is_linked:
        n.inputs[1].default_value = .34
sc.compositing_node_group = None
sc.view_settings.exposure = .25


def wczytaj(plik, bez):
    """Siatki obcego modelu w nowej kolekcji tej sceny."""
    with bpy.data.libraries.load(str(plik), link=False) as (z, do):
        do.collections = [n for n in z.collections if n not in bez]
    kol = bpy.data.collections.new(Path(plik).stem)
    sc.collection.children.link(kol)
    ob = {o for c in do.collections if c for o in c.all_objects if o.type == 'MESH'}
    for o in ob:
        kol.objects.link(o)
    return list(ob)


def uchwyt(nazwa, ob):
    """Wspólny rodzic w środku długości modelu i jego wymiary."""
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in ob:
        if len(o.data.vertices):
            v = np.empty(len(o.data.vertices) * 3)
            o.data.vertices.foreach_get('co', v)
            m = np.array(o.matrix_world)
            w = v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
            lo, hi = np.minimum(lo, w.min(0)), np.maximum(hi, w.max(0))
    n = bpy.data.objects.new('uchwyt ' + nazwa, None)
    sc.collection.objects.link(n)
    n.location = (.5 * (lo[0] + hi[0]), 0, 0)
    bpy.context.view_layer.update()
    zb = set(ob)
    for o in ob:
        if o.parent not in zb:
            m = o.matrix_world.copy()
            o.parent = n
            o.matrix_world = m
    return n, (hi - lo).tolist(), lo.tolist(), hi.tolist()


BEZ = {'scena', 'strugi', 'tlo', 'gniazda', 'Collection'}
MOD = {'jacht': [o for o in sc.objects if o.type == 'MESH' and not o.name.startswith('Panel')],
       'fregata': wczytaj(BL / 'fregata-tn/fregata-tn.blend', BEZ),
       'niszczyciel': wczytaj(BL / 'niszczyciel-tn/niszczyciel-tn.blend', BEZ),
       'bellator': wczytaj(BL / 'pancernik-tn/pancernik-tn.blend', BEZ)}
KOL = ('fregata', 'niszczyciel', 'jacht', 'bellator')
DL = 620
bpy.context.view_layer.update()
U = {n: uchwyt(n, o) for n, o in MOD.items()}
WYM = {n: {'wymiary': u[1], 'lo': u[2], 'hi': u[3]} for n, u in U.items()}
for n, w in WYM.items():
    print(n, [round(q, 1) for q in w['wymiary']])
kd = bpy.data.cameras.new('Plansza')
kam = bpy.data.objects.new('Plansza', kd)
sc.collection.objects.link(kam)
sc.camera = kam
SWIATLA = {o.name: o for o in sc.objects if o.type == 'LIGHT'}
for o in sc.objects:                    # panele w odbiciach były ustawione pod jeden okręt
    if o.name.startswith('Panel'):
        o.hide_render = True


def kierunek(az, el):
    a, e = radians(az), radians(el)
    return Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))


def swiatlo(klucz, kontur, odblask):
    for n, k in (('Słońce', klucz), ('Kontur', kontur), ('Odblask', odblask)):
        SWIATLA[n].rotation_euler = kierunek(*k).to_track_quat('Z', 'Y').to_euler()


def ujecie(nazwa, cel, az, el, szer, wys, ogn=None):
    t = time.time()
    v = kierunek(az, el)
    kam.location = Vector(cel) + v * (6000 if ogn is None else szer * ogn / 36)
    kam.rotation_euler = (0, 0, 0) if el == 90 else v.to_track_quat('Z', 'Y').to_euler()
    kd.clip_start, kd.clip_end = 5, 30000
    if ogn is None:
        kd.type, kd.ortho_scale = 'ORTHO', max(szer, wys)
        sc.render.resolution_x, sc.render.resolution_y = int(szer * PX) // 2 * 2, int(wys * PX) // 2 * 2
    else:
        kd.type, kd.lens = 'PERSP', ogn
        sc.render.resolution_x = 2400
        sc.render.resolution_y = int(2400 * wys / szer) // 2 * 2
    sc.cycles.samples = int(OPC.get('probki', 64))
    sc.render.filepath = str(OUT / 'koncowe' / f'plansza-{nazwa}.png')
    bpy.ops.render.render(write_still=True)
    print(f'{nazwa}: {time.time() - t:.1f} s, {sc.render.resolution_x} x {sc.render.resolution_y}')


WID = OPC.get('widoki', 'gora,burta,szyk').split(',')
UKL = {'px': PX}
ODST = 62
if 'gora' in WID:                       # dziobami w górę, środki długości na jednej linii
    x = ODST
    poz = {}
    for n in KOL:
        s = WYM[n]['wymiary'][1]
        sr = -.5 * (WYM[n]['lo'][1] + WYM[n]['hi'][1])
        poz[n] = x + s / 2
        U[n][0].matrix_world = Matrix.Translation((x + s / 2 - sr, 0, 0)) @ Matrix.Rotation(radians(90), 4, 'Z')
        x += s + ODST
    swiatlo((128, 40), (-60, 24), (20, -50))
    ujecie('gora', (x / 2, 0, 0), 0, 90, x, DL + 2 * 36)
    UKL['gora'] = {'szer': x, 'wys': DL + 72, 'srodki': poz}
if 'burta' in WID:                      # profile jeden pod drugim, dziobem w prawo, rufy na jednej linii
    y = 0
    poz = {}
    for n in KOL:
        lo, hi = WYM[n]['lo'], WYM[n]['hi']
        y -= hi[2] + 26
        poz[n] = y
        U[n][0].matrix_world = Matrix.Translation((40 + WYM[n]['wymiary'][0] / 2, 0, y))
        y += lo[2] - 22
    swiatlo((-150, 42), (75, 24), (-60, -40))
    ujecie('burta', (DL / 2 + 40, 0, y / 2), -90, 0, DL + 80, -y)
    UKL['burta'] = {'szer': DL + 80, 'wys': -y, 'osie': poz}
if 'szyk' in WID:
    for n, (x, y, z) in {'jacht': (0, 0, 0), 'niszczyciel': (60, 215, -14), 'fregata': (120, 352, -20), 'bellator': (-40, -340, 10)}.items():
        U[n][0].matrix_world = Matrix.Translation((x, y, z))
    swiatlo((-57, 40), (203, 24), (98, -50))
    ujecie('szyk', (20, -30, 0), 38, 30, 1000, 1000 * .5625, 120)     # długa ogniskowa: bez przekłamań skali
json.dump({'wymiary': WYM, **UKL}, open(OUT / 'koncowe' / 'wymiary.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
