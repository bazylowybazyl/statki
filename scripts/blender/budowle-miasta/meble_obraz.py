# -*- coding: utf-8 -*-
"""Kadry mebli ulicy z gotowego pliku gry (`tn-bo-ulica.glb`): odcinek ulicy z chodnikiem, krawężnikiem i jezdnią, oko na wysokości 1,7 m.

  blender -b --factory-startup --python scripts/blender/budowle-miasta/meble_obraz.py -- <katalog z tn-bo-ulica> <katalog kadrów> [noc=1] [kadry=2m,10m] [lod=0]

Nawierzchnia jest tylko tłem (płyty 60 × 60 cm, krawężnik 12 cm, asfalt), w grze rysuje ją `src/3d/miasto/ulica.tsl.js`.
"""
import math
import os
import sys
import bpy
from mathutils import Vector
TU = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TU)
from tn_obraz import Scena  # noqa: E402

ARG = sys.argv[sys.argv.index('--') + 1:]
WE, WY = os.path.abspath(ARG[0]), os.path.abspath(ARG[1])
OPC = dict(a.split('=', 1) for a in ARG[2:])
NOC, LOD = OPC.get('noc') == '1', int(OPC.get('lod', 0))
PLIK = os.path.join(WE, 'tn-bo-ulica')
KRAW = 0.0                                                   # lico krawężnika na y = 0, jezdnia po stronie −Y


def material(nazwa, barwa, sz, spec=0.3, plyty=None, szum=0.0):
    m = bpy.data.materials.new(nazwa)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = sz, spec
    kol = None
    if plyty:
        t = nt.nodes.new('ShaderNodeTexBrick')
        t.offset, t.squash = 0.5, 1.0
        t.inputs['Scale'].default_value = 1.0
        t.inputs['Brick Width'].default_value, t.inputs['Row Height'].default_value, t.inputs['Mortar Size'].default_value = plyty[0], plyty[1], 0.004
        t.inputs['Color1'].default_value = (*[c * 1.05 for c in barwa], 1)
        t.inputs['Color2'].default_value = (*[c * 0.90 for c in barwa], 1)
        t.inputs['Mortar'].default_value = (*[c * 0.30 for c in barwa], 1)
        g = nt.nodes.new('ShaderNodeNewGeometry')
        nt.links.new(g.outputs['Position'], t.inputs['Vector'])
        kol = t.outputs['Color']
    if szum:
        n, mx = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeMix')
        g = nt.nodes.new('ShaderNodeNewGeometry')
        nt.links.new(g.outputs['Position'], n.inputs['Vector'])
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 60.0, 4
        mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
        mx.inputs[0].default_value = szum
        if kol:
            nt.links.new(kol, mx.inputs[6])
        else:
            mx.inputs[6].default_value = (*barwa, 1)
        nt.links.new(n.outputs['Color'], mx.inputs[7])
        kol = mx.outputs[2]
    if kol:
        nt.links.new(kol, b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*barwa, 1)
    return m


def plaszczyzna(x0, x1, y0, y1, z, mat):
    me = bpy.data.meshes.new('grunt')
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    o = bpy.data.objects.new('grunt', me)
    bpy.context.scene.collection.objects.link(o)


def pudlo(x0, x1, y0, y1, z0, z1, mat, b=0.0):
    me = bpy.data.meshes.new('bryla')
    P = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    me.from_pydata(P, [], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(mat)
    o = bpy.data.objects.new('bryla', me)
    bpy.context.scene.collection.objects.link(o)
    if b:
        md = o.modifiers.new('b', 'BEVEL')
        md.width, md.segments = b, 2
    return o


def ulica(s, dl=60):
    """Chodnik od krawężnika w +Y, za nim trawnik i jasna ściana w tle, jezdnia w −Y."""
    ch = material('chodnik', (0.50, 0.46, 0.40), 0.75, 0.25, (0.6, 0.6), 0.25)
    kr = material('kraweznik', (0.60, 0.57, 0.52), 0.7, 0.3, (1.0, 10.0), 0.2)
    jz = material('jezdnia', (0.115, 0.115, 0.12), 0.85, 0.25, None, 0.6)
    tr = material('trawa', (0.10, 0.17, 0.045), 0.95, 0.1, None, 0.7)
    sc = material('sciana', (0.74, 0.68, 0.58), 0.6, 0.3, (2.4, 1.2))
    plaszczyzna(-dl, dl, -12, 0.0, -0.12, jz)
    pudlo(-dl, dl, 0.0, 0.18, -0.2, 0.0, kr, 0.012)
    plaszczyzna(-dl, dl, 0.18, 3.6, 0.0, ch)
    pudlo(-dl, dl, 3.6, 3.7, -0.2, 0.03, kr, 0.008)
    plaszczyzna(-dl, dl, 3.7, 7.5, 0.0, tr)
    pudlo(-dl, dl, 7.5, 8.0, 0.0, 14.0, sc)
    pudlo(-dl, dl, -12.18, -12.0, -0.2, 0.0, kr, 0.012)
    plaszczyzna(-dl, dl, -15.6, -12.18, 0.0, ch)
    pudlo(-dl, dl, -24, -19, 0.0, 12.0, sc)
    plaszczyzna(-dl, dl, -19, -15.6, 0.0, tr)


def oko(s, plik, p, cel, fov=55, rozm=(1920, 1080)):
    """Kadr z punktu `p` na `cel` (metry świata)."""
    sc = s.sc
    sc.render.resolution_x, sc.render.resolution_y = rozm
    c = bpy.data.cameras.new('oko')
    o = bpy.data.objects.new('oko', c)
    sc.collection.objects.link(o)
    c.sensor_fit, c.angle, c.clip_start, c.clip_end = 'HORIZONTAL', math.radians(fov), 0.05, 500
    o.location = p
    o.rotation_euler = (Vector(cel) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o
    os.makedirs(WY, exist_ok=True)
    sc.render.filepath = os.path.join(WY, plik + ('-noc' if NOC else '') + ('' if LOD == 0 else '-lod%d' % LOD) + '.png')
    bpy.ops.render.render(write_still=True)
    print('KADR', sc.render.filepath, flush=True)


def lampy_nocne(MEBLE):
    """Światło z klosza (gra liczy je w gruncie): reflektor w punkcie `swiatla` z JSON-a."""
    import json
    J = {m['nazwa']: m for m in json.load(open(PLIK + '.json', encoding='utf-8'))['modele']}
    for nazwa, x, y, kat, *_ in MEBLE:
        for w in J[nazwa].get('swiatla', []):
            a = math.radians(kat)
            px, py, pz = w['p']
            L = bpy.data.lights.new('klosz', 'SPOT' if w['kat'] < 120 else 'POINT')
            L.energy, L.color, L.shadow_soft_size = 1500 * w['moc'], w['barwa'], 0.12
            if w['kat'] < 120:
                L.spot_size, L.spot_blend = math.radians(2 * w['kat']), 0.6
            o = bpy.data.objects.new('klosz', L)
            o.location = (x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), pz)
            bpy.context.scene.collection.objects.link(o)


MEBLE = [('latarnia-1', 0.0, 0.55, 0), ('latarnia-1', 27.0, 0.55, 0), ('latarnia-1', -27.0, 0.55, 0), ('latarnia-2', 13.5, -12.6, 180), ('lawka', 2.6, 3.0, 0), ('lampa-niska', 4.3, 3.1, 0),
         ('lampa-niska', 0.6, 3.2, 0), ('lawka', 12.0, 3.0, 0)] + [('slupek', 1.4 + 1.5 * k, 0.42, 0) for k in range(5)]
# druga scena: przystanek, stojak, szafka, donice, kosz, sygnalizator; właz i kratka leżą na jezdni 12 cm niżej
MEBLE2 = [('latarnia-1', 0.0, 0.55, 0), ('latarnia-1', 27.0, 0.55, 0), ('lawka', 2.6, 3.0, 0), ('kosz', 4.15, 3.02, 0), ('donica-1', -1.6, 3.02, 0), ('donica-2', -4.6, 3.02, 0), ('stojak', 8.2, 2.7, 0),
          ('szafka', 12.0, 3.30, 0), ('wiata', 17.6, 2.55, 0), ('sygnalizator-%s' % OPC.get('stan', '1'), -7.6, 0.60, 0), ('wlaz', 2.2, -1.9, 0, -0.12), ('kratka', 5.2, -0.19, 0, -0.12), ('kosz', 21.0, 2.95, 0)]
KADRY2 = {
    'przystanek': ((13.6, -5.2, 1.7), (18.2, 2.2, 1.35), 60),
    'wiata-bok': ((14.0, 0.75, 1.62), (18.2, 2.75, 1.35), 62),
    'wiata-gora': ((12.0, -7.5, 7.5), (17.9, 2.2, 1.2), 46),
    'kosz': ((3.55, 1.55, 1.45), (4.25, 3.0, 0.52), 46),
    'donica': ((-3.7, 0.9, 1.55), (-1.7, 3.0, 0.62), 50),
    'donica-2': ((-7.4, 0.2, 1.65), (-4.4, 3.0, 1.45), 56),
    'stojak': ((5.9, 0.9, 1.6), (8.4, 2.8, 0.40), 54),
    'szafka': ((10.9, 1.7, 1.55), (12.1, 3.2, 0.66), 50),
    'sygnal': ((-4.3, -1.2, 1.7), (-7.5, 0.55, 2.55), 46),
    'sygnal-blisko': ((-6.0, -0.55, 2.85), (-7.5, 0.55, 2.80), 40),
    'przycisk': ((-8.75, 0.95, 1.42), (-7.65, 0.55, 0.98), 36),
    'wlaz': ((1.2, -3.1, 1.0), (2.3, -1.85, -0.12), 46),
    'kratka': ((4.6, -1.25, 0.75), (5.25, -0.15, -0.10), 46),
    'ulica2': ((-11.5, 2.2, 1.7), (6.0, 1.0, 1.7), 60),
    'ulica2-10m': ((-3.5, -7.5, 1.7), (7.0, 2.5, 1.9), 62),
    'gra2': ((-6.0, -26.0, 30.0), (9.0, -2.0, 0.0), 40),
}
KADRY = {
    'ulica': ((-4.2, 2.1, 1.7), (9.0, 1.0, 1.9), 62),
    '2m': ((1.35, 1.05, 1.62), (3.0, 3.1, 0.45), 58),
    '10m': ((-7.0, -3.2, 1.7), (3.0, 1.6, 2.4), 58),
    'stopa': ((-1.05, 1.75, 1.15), (0.0, 0.55, 0.55), 46),
    'stopa-dol': ((-0.62, 1.12, 0.50), (0.02, 0.50, 0.12), 40),
    'glowica': ((-0.75, -0.15, 7.35), (0.0, -0.98, 7.92), 46),
    'glowica-gora': ((-1.0, -0.2, 8.75), (0.0, -1.0, 7.95), 46),
    'podwojna': ((20.5, -9.0, 5.4), (13.5, -12.6, 6.6), 50),
    'lawka': ((1.15, 1.55, 1.35), (2.7, 3.0, 0.42), 48),
    'lawka-bok': ((4.35, 2.05, 0.95), (3.2, 3.05, 0.45), 48),
    'lampa': ((3.45, 2.10, 1.30), (4.3, 3.1, 0.60), 46),
    'slupek': ((0.55, -0.75, 1.20), (1.75, 0.55, 0.60), 50),
    'gra': ((-14.0, -26.0, 30.0), (3.0, -4.0, 0.0), 40),
}


if OPC.get('scena') == '2':
    MEBLE, KADRY = MEBLE2, KADRY2
s = Scena(noc=NOC, slonce=(40, 235), rozm=(1920, 1080), probki=48)
s.sc.view_settings.exposure = 0.9 if NOC else 0.15
ulica(s)
for nazwa, x, y, kat, *wys in MEBLE:
    s.model(PLIK, x, y, kat, lod=LOD, z=(wys or [0.0])[0], wezel=nazwa)
if NOC:
    for o in [o for o in bpy.data.objects if o.name.startswith('lampa')]:
        bpy.data.objects.remove(o, do_unlink=True)
    lampy_nocne(MEBLE)
for k in (OPC.get('kadry') or ','.join(KADRY)).split(','):
    oko(s, k, *KADRY[k])
