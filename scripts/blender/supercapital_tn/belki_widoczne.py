"""Ile pikseli belek szkieletu widać na modelu w ośmiu rzutach i które belki to są.

blender --background --factory-startup -P scripts/blender/supercapital_tn/belki_widoczne.py -- [katalog szkieletu] [plik płyt] [wynik]
Domyślnie profil rzadki „ptaka” z gry; wynik (ścieżka bez końcówki) — obrazy rzutów i lista belek w .json. 2 px na jednostkę.
Porównuj tylko okręty podobnej wielkości (kadr 1900 j.): Mars ma ok. 17 tys. pikseli.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

A = 'assets/statki-szkielet/supercapital-tn'
arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
szkielet, plyty, wynik = arg + [f'{A}/rzadki', f'{A}/supercapital-tn-plyty.glb', '.tmp/aquila/belki/rzut'][len(arg):]
KADR = 1900
RZUTY = dict(gora=(0, 90), przod=(0, 35), przod_skos=(35, 40), burta=(90, 25), rufa_skos=(145, 40), rufa=(180, 25), prawa_skos=(-35, 40), spod=(35, -40))
NAROZA = ((-1, -1), (1, -1), (1, 1), (-1, 1))
SCIANY = np.array([[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]])


def barwa(siatka, wartosci):
    for q in list(siatka.color_attributes):
        siatka.color_attributes.remove(q)
    c = siatka.color_attributes.new('nr', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.asarray(wartosci, np.float32).ravel())
    siatka.color_attributes.active_color = c


def siatka_belek(belki, a, b):
    """Prostopadłościany belek; barwa = numer belki + 1 (R + 256 G)."""
    g = np.array([math.sqrt(e['przekroj']['w'] * e['przekroj']['h']) for e in belki])[:, None] / 2
    d = (b - a) / np.linalg.norm(b - a, axis=1)[:, None]
    bok = np.cross(d, np.where(np.abs(d[:, 2:]) < .95, [[0, 0, 1.]], [[0, 1., 0]]))
    bok /= np.linalg.norm(bok, axis=1)[:, None]
    gora = np.cross(d, bok)
    V = np.stack([p + (i * bok + j * gora) * g for p in (a, b) for i, j in NAROZA], 1).reshape(-1, 3)
    F = (SCIANY[None] + 8 * np.arange(len(belki))[:, None, None]).reshape(-1, 4)
    s = bpy.data.meshes.new('belki')
    s.from_pydata(V.tolist(), [], F.tolist())
    nr = np.repeat(np.arange(len(belki)) + 1, 8)
    barwa(s, np.stack([nr & 255, nr >> 8, nr * 0, nr * 0 + 255], 1) / 255)
    bpy.context.collection.objects.link(bpy.data.objects.new('belki', s))


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(plyty))
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        barwa(o.data, np.ones(len(o.data.vertices) * 4))
with open(f'{szkielet}/szkielet-fizyka.json', encoding='utf8') as f:
    S = json.load(f)
W = np.array([w[:3] for w in S['wezly']])
B = [e for e in S['belki'] if e['klasa'] != 'stezenie']
a, b = W[[e['a'] for e in B]], W[[e['b'] for e in B]]
siatka_belek(B, a, b)

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.render_aa = 'OFF'
c = sc.display.shading
c.light, c.color_type = 'FLAT', 'VERTEX'
c.show_object_outline = c.show_cavity = c.show_shadows = False
sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format, sc.render.image_settings.color_depth = 'PNG', '16'
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y = 2 * KADR, 2600
kam = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera'))
kam.data.type, kam.data.ortho_scale, kam.data.clip_end = 'ORTHO', KADR, 9000
bpy.context.collection.objects.link(kam)
sc.camera = kam
os.makedirs(os.path.dirname(os.path.abspath(wynik)), exist_ok=True)
razem, rzuty = np.zeros(len(B), int), {}
for nazwa, (az, wys) in RZUTY.items():
    az, wys = math.radians(az), math.radians(wys)
    k = Vector((math.cos(az) * math.cos(wys), math.sin(az) * math.cos(wys), math.sin(wys)))
    kam.matrix_world = Matrix.Translation(k * 3000) @ k.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    sc.render.filepath = os.path.abspath(f'{wynik}-{nazwa}.png')
    bpy.ops.render.render(write_still=True)
    obraz = bpy.data.images.load(sc.render.filepath)
    obraz.colorspace_settings.name = 'Non-Color'
    P = np.empty(len(obraz.pixels), np.float32)
    obraz.pixels.foreach_get(P)
    bpy.data.images.remove(obraz)
    P = np.rint(P.reshape(-1, 4) * 255).astype(int)
    P = P[(P[:, 3] > 200) & (P[:, 2] < 5)]
    ile = np.bincount(P[:, 0] + 256 * P[:, 1], minlength=len(B) + 1)[1:]
    razem += ile
    rzuty[nazwa] = int(ile.sum())
kol = [int(i) for i in np.argsort(-razem) if razem[i]]
with open(f'{wynik}.json', 'w', encoding='utf8') as f:
    json.dump([dict(px=int(razem[i]), rola=B[i].get('rola'), a=a[i].tolist(), b=b[i].tolist()) for i in kol], f)
print('widoczne belki:', len(kol), 'z', len(B), '— pikseli', int(razem.sum()), json.dumps(rzuty))
for i in kol[:12]:
    print('  ', int(razem[i]), B[i].get('rola'), a[i].round().tolist(), b[i].round().tolist())
