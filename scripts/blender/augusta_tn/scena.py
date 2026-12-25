"""Superkapitał Terra Novy (nazwa robocza „Augusta”): budowa modelu, podglądy Cycles, zapis sceny.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/augusta_tn/scena.py -- [opcje]
opcje: widoki=gora,skos  probki=24  szer=1600  tylko=bryla (same masy)  tylko=burty,ostrza  zapis  strugi (dopalanie w ujęciach)
       prosto (materiały bez śladów zużycia)  jasno (jednolite tło)  bezpos (bez poświaty)  pre=przedrostek
       poziom=1 (siatka modelu do gry; 2 i 3: bryły na oddalenie)
Wyniki: .tmp/blender/augusta-tn/. Warsztat kształtów, materiały, kule laserowe i silniki pochodzą z `supercapital_tn` (Aquila).
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn')]
OUT = TU.parents[2] / '.tmp' / 'blender' / 'augusta-tn'
(OUT / 'out').mkdir(parents=True, exist_ok=True)
ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OPC = dict(a.split('=', 1) if '=' in a else (a, '1') for a in ARG)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Terra Nova  /  Superkapitał'
bpy.context.preferences.filepaths.save_version = 0

import karta
import warsztat as W
import materialy
import au_okret

t0 = time.time()
W.POZIOM = int(OPC.get('poziom', 0))
materialy.zbuduj(W.PALETA, prosto='prosto' in OPC)
au_okret.zbuduj(OPC.get('tylko'))
ile = W.zapisz_obiekty()
print(f'model: {ile} trójkątów, {len(W.CZESCI)} obiektów, {time.time() - t0:.1f} s')
OBRYS = [(v.min(0), v.max(0)) for c in W.CZESCI for v in c.v if len(v)]
print('wymiary: %.0f x %.0f x %.0f j.' % tuple(max(b[k] for _, b in OBRYS) - min(a[k] for a, _ in OBRYS) for k in range(3)))

studio = W.kolekcja('Studio')


def swiat(gwiazdy=True):
    w = sc.world = bpy.data.worlds.new('Kosmos')
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    nd = materialy.wezel
    tc = nd(nt, 'TexCoord')
    if gwiazdy:
        vo = nd(nt, 'TexVoronoi', {'Vector': tc.outputs['Generated'], 'Scale': 210.0})
        gw = nd(nt, 'MapRange', {0: vo.outputs['Distance'], 1: .05, 2: 0.0}).outputs[0]
        lo = nd(nt, 'TexWhiteNoise', {'Vector': vo.outputs['Position']}).outputs['Value']
        gw = materialy.mat(nt, 'MULTIPLY', materialy.mat(nt, 'POWER', gw, 2.4),
                           materialy.mat(nt, 'MULTIPLY', nd(nt, 'MapRange', {0: lo, 1: .62, 2: 1.0}).outputs[0], 16.0))
        n1 = nd(nt, 'TexNoise', {'Vector': tc.outputs['Generated'], 'Scale': 1.7, 'Detail': 6.0, 'Roughness': .62}).outputs[0]
        mg = materialy.mat(nt, 'MULTIPLY', nd(nt, 'MapRange', {0: n1, 1: .45, 2: .85}).outputs[0], .10)
        tlo = materialy.mieszaj(nt, mg, (.0042, .0072, .0155), (.07, .17, .44))
        e1 = nd(nt, 'Emission', {'Color': tlo, 'Strength': 1.0})
        e2 = nd(nt, 'Emission', {'Color': materialy.mieszaj(nt, lo, (1, .86, .72), (.72, .86, 1)), 'Strength': gw})
        tlo = nd(nt, 'AddShader', {0: e1.outputs[0], 1: e2.outputs[0]}).outputs[0]
    else:
        tlo = nd(nt, 'Emission', {'Color': (.037, .058, .086, 1), 'Strength': 1.0}).outputs[0]
    lp = nd(nt, 'LightPath')
    wyp = nd(nt, 'Emission', {'Color': (.36, .43, .60, 1), 'Strength': .085 if gwiazdy else .34})
    z = nd(nt, 'SeparateXYZ', {0: nd(nt, 'NewGeometry').outputs['Incoming']}).outputs['Z']
    gor = nd(nt, 'MapRange', {0: z, 1: .6, 2: -.9}).outputs[0]
    odb = nd(nt, 'Emission', {'Color': materialy.mieszaj(nt, gor, (.22, .28, .42), (1, .92, .82)),
                              'Strength': materialy.mat(nt, 'ADD', .14, materialy.mat(nt, 'MULTIPLY', gor, .8))})
    m1 = nd(nt, 'MixShader', {0: lp.outputs['Is Glossy Ray'], 1: wyp.outputs[0], 2: odb.outputs[0]})
    m2 = nd(nt, 'MixShader', {0: lp.outputs['Is Camera Ray'], 1: m1.outputs[0], 2: tlo})
    nt.links.new(m2.outputs[0], nd(nt, 'OutputWorld').inputs[0])


def slonce(nazwa, poz, moc, barwa, kat):
    d = bpy.data.lights.new(nazwa, 'SUN')
    d.energy, d.color, d.angle = moc, barwa, radians(kat)
    o = bpy.data.objects.new(nazwa, d)
    o.rotation_euler = Vector(poz).to_track_quat('Z', 'Y').to_euler()
    studio.objects.link(o)
    return o


swiat('jasno' not in OPC)
SLONCE = slonce('Słońce', (.30, .90, .46), 6.2, (1, .90, .77), 1.4)
slonce('Kontur', (-.55, -1.0, .30), 1.15, (.50, .68, 1), 16)
slonce('Odblask', (-.3, .35, -1.1), .85, (.70, .80, 1), 22)


SWIATLO = {            # widok: (azymut, elewacja) słońca; pozostałe jak ujęcie główne
    'gora': (62, 36), 'burta': (-38, 40), 'skos': (-122, 24), 'rufa': (80, 26), 'tyl': (128, 32), 'spod': (84, -14), 'gra': (-18, 30),
    'brzuch': (100, -16), 'silniki': (118, 30),
}


def oswietl(az, el):
    v = Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))
    SLONCE.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()


def struga(o, r, L):
    """Struga silnika w trybie dopalania: szeroka poświata i jasny rdzeń z węzłami. Tylko do ujęć, nie należy do modelu."""
    import numpy as np
    for nazwa, prof, barwa, moc, wyk in (
            ('poświata', lambda t: r * (.78 + .10 * t - .75 * t ** 2.2), (.035, .20, 1.0), 1.5, 1.7),
            ('rdzeń', lambda t: r * (.40 - .36 * t) * (1 + .30 * np.cos(t * 34) * (1 - t)), (.30, .62, 1.0), 5.0, 1.3)):
        n, m = 60, 40
        t = np.linspace(0, 1, n)
        dl = L * (1 if nazwa == 'poświata' else .74)
        R = np.maximum(prof(t), .3)
        a = np.linspace(0, 6.283185, m, endpoint=False)
        V = np.stack([np.repeat(t * dl, m), np.outer(R, np.cos(a)).ravel(), np.outer(R, np.sin(a)).ravel()], 1)
        F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]
        me = bpy.data.meshes.new('Struga')
        me.from_pydata(V.tolist(), [], F)
        me.polygons.foreach_set('use_smooth', [True] * len(F))
        ma = bpy.data.materials.new('Studio • struga ' + nazwa)
        ma.use_nodes = True
        nt = ma.node_tree
        nt.nodes.clear()
        nd, M = materialy.wezel, materialy.mat
        x = nd(nt, 'SeparateXYZ', {0: nd(nt, 'TexCoord').outputs['Object']}).outputs[0]
        zanik = M(nt, 'POWER', nd(nt, 'MapRange', {0: x, 1: 0.0, 2: dl, 3: 1.0, 4: 0.0}).outputs[0], wyk)
        srodek = M(nt, 'POWER', M(nt, 'SUBTRACT', 1.0, nd(nt, 'LayerWeight', {'Blend': .5}).outputs['Facing']), 1.8)
        em = nd(nt, 'Emission', {'Color': (*barwa, 1), 'Strength': M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', zanik, srodek), moc)})
        ad = nd(nt, 'AddShader', {0: em.outputs[0], 1: nd(nt, 'BsdfTransparent').outputs[0]})
        nt.links.new(ad.outputs[0], nd(nt, 'OutputMaterial').inputs[0])
        me.materials.append(ma)
        ob = bpy.data.objects.new('Struga ' + nazwa, me)
        ob.location, ob.rotation_euler = o, (0, 0, radians(180))
        ob.visible_shadow = False
        studio.objects.link(ob)


if 'strugi' in OPC:
    from au_linie import OSIOWE, SILNIKI
    for (x_, y_, z_), r_, L_ in SILNIKI + OSIOWE:
        for zn in (1, -1) if y_ else (1,):
            struga((x_ - L_ * .80, zn * y_, z_), r_, L_ * 3.1)
    sc.cycles.transparent_max_bounces = 24


def kamera(nazwa, cel, az, el, szer, ogn=60.0, orto=False):
    """az: kierunek od celu do kamery, stopnie od +X ku +Y; szer: szerokość kadru w celu."""
    d = bpy.data.cameras.new(nazwa)
    o = bpy.data.objects.new(nazwa, d)
    studio.objects.link(o)
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    odl = 9000 if orto else szer * ogn / 36
    o.location = Vector(cel) + v * odl
    if abs(el) > 89:
        o.rotation_euler = (0, 0, 0) if el > 0 else (radians(180), 0, 0)
    else:
        o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end = 4, 60000
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    else:
        d.lens = ogn
    return o


KAM = {
    # nazwa: (cel, azymut, elewacja, szerokość, ogniskowa, orto, proporcje)
    'gora': ((60, 0, 0), 0, 90, 5700, 60, True, .44),
    'burta': ((60, 0, 90), -90, 0, 5600, 60, True, .30),
    'skos': ((180, 0, -30), -52, 34, 5100, 60, False, .5625),
    'dziob': ((230, 30, -20), 28, 24, 5250, 50, False, .5625),
    'rufa': ((-700, 0, 0), 148, 26, 6000, 55, False, .5625),
    'przod': ((0, 0, 60), 0, 6, 2700, 90, False, .60),
    'tyl': ((-900, 0, 60), 180, 12, 2700, 70, False, .60),
    'spod': ((60, 0, 30), 40, -34, 5800, 55, False, .5625),
    'gra': ((60, 0, 0), -90, 50, 5900, 90, False, .50),
    'nisko': ((200, 0, 0), 34, 8, 4400, 70, False, .45),
    'dolina': ((40, 330, 90), 58, 40, 1500, 55, False, .5625),
    'dolina2': ((60, 330, 60), 20, 30, 1300, 55, False, .5625),
    'wlot': ((760, 326, 26), 3, 9, 700, 80, False, .5625),
    'doki': ((-1300, 345, 60), 118, 66, 1000, 55, False, .5625),
    'czub': ((2560, 0, -30), 30, 24, 420, 60, False, .5625),
    'uskok': ((380, 700, 130), 70, 20, 520, 60, False, .5625),
    'grot': ((2050, 0, 20), 34, 26, 1500, 55, False, .5625),
    'lanca': ((1300, 0, 120), 40, 26, 1700, 55, False, .5625),
    'wachlarz': ((1200, 620, 60), 60, 30, 2000, 55, False, .5625),
    'bark': ((150, 700, 60), 100, 28, 1500, 55, False, .5625),
    'cytadela': ((-1000, 0, 380), 58, 20, 1900, 60, False, .5625),
    'mostek': ((-1250, 0, 470), 44, 16, 700, 60, False, .5625),
    'silniki': ((-2200, 0, 0), 152, 20, 2100, 50, False, .5625),
    'brzuch': ((-200, 0, -200), 70, -42, 3400, 55, False, .5625),
    'hangar': ((-60, 900, 0), 112, 8, 900, 60, False, .5625),
}
kamery = {n: kamera(n, *k[:6]) for n, k in KAM.items()}

sc.render.engine = 'CYCLES'
c = sc.cycles
c.use_denoising = True
c.use_adaptive_sampling = True
c.adaptive_threshold = .02
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 5, 3, 3
c.sample_clamp_indirect = 8
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - High Contrast'
sc.view_settings.exposure = .22
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
karta.wlacz(sc)


def poswiata():
    """Delikatna poświata wokół świecących części."""
    try:
        g = bpy.data.node_groups.new('Poświata', 'CompositorNodeTree')
        sc.compositing_node_group = g
        g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = g.nodes.new('CompositorNodeRLayers')
        gl = g.nodes.new('CompositorNodeGlare')
        gl.inputs['Type'].default_value = 'Bloom'
        gl.inputs['Threshold'].default_value = 1.6
        gl.inputs['Strength'].default_value = .30
        gl.inputs['Size'].default_value = .42
        wy = g.nodes.new('NodeGroupOutput')
        g.links.new(rl.outputs['Image'], gl.inputs['Image'])
        g.links.new(gl.outputs['Image'], wy.inputs[0])
    except Exception as e:
        print('bez poświaty:', e)


if 'bezpos' not in OPC:
    poswiata()

if 'zapis' in OPC:
    sc.camera = kamery['dziob']
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'augusta-tn.blend'), compress=True)
szer = int(OPC.get('szer', 1600))
c.samples = int(OPC.get('probki', 32))
for n in [x for x in OPC.get('widoki', '').split(',') if x]:
    t = time.time()
    sc.camera = kamery[n]
    oswietl(*SWIATLO.get(n, (71.6, 25.9)))
    sc.render.resolution_x = szer
    sc.render.resolution_y = int(szer * KAM[n][6]) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / (OPC.get('pre', '') + n + '.png'))
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
