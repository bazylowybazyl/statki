"""Superkapitał Marsa (nazwa robocza „Olimp”): budowa modelu, podglądy Cycles, zapis sceny.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/olimp_mars/scena.py -- [opcje]
opcje: widoki=gora,skos  probki=24  szer=1600  tylko=bryla (same masy)  tylko=blotnik,rufa  zapis  strugi (praca silników w ujęciach)
       prosto (materiały bez śladów zużycia)  gwiazdy (kosmos zamiast jednolitego tła)  bezpos (bez poświaty)  pre=przedrostek
       poziom=1 (siatka modelu do gry; 2 i 3: bryły na oddalenie)  kadr=x,y,z,azymut,elewacja,szerokość;… (własne ujęcia k1, k2…)
Wyniki: .tmp/blender/olimp-mars/. Warsztat kształtów pochodzi z `supercapital_tn` (Aquila), farby z floty Marsa.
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
OUT = TU.parents[2] / '.tmp' / 'blender' / 'olimp-mars'
(OUT / 'out').mkdir(parents=True, exist_ok=True)
ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OPC = dict(a.split('=', 1) if '=' in a else (a, '1') for a in ARG)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Mars  /  Superkapitał'
bpy.context.preferences.filepaths.save_version = 0

import karta
import warsztat as W
import materialy
import ol_farby
import ol_okret

t0 = time.time()
W.POZIOM = int(OPC.get('poziom', 0))
ol_farby.zbuduj(W.PALETA, prosto='prosto' in OPC)
ol_okret.zbuduj(OPC.get('tylko'))
ile = W.zapisz_obiekty()
print(f'model: {ile} trójkątów, {len(W.CZESCI)} obiektów, {time.time() - t0:.1f} s')
OBRYS = [(v.min(0), v.max(0)) for c in W.CZESCI for v in c.v if len(v)]
print('wymiary: %.0f x %.0f x %.0f j.' % tuple(max(b[k] for _, b in OBRYS) - min(a[k] for a, _ in OBRYS) for k in range(3)))



def eskorta():
    """W każdym doku stoi pełny model fregaty M-14 z floty Marsa. Kopie dzielą jedną siatkę i nie wchodzą do liczby trójkątów okrętu."""
    from ol_doki import DOKI, miejsce
    plik = OUT.parent / 'fregata-mars' / 'eksport' / 'fregata-mars.glb'
    if not plik.exists():
        return
    stare = {o.name for o in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=str(plik))
    nowe = [o for o in bpy.data.objects if o.name not in stare]
    puste = [o.name for o in nowe if o.type != 'MESH']
    siatki = [o for o in nowe if o.type == 'MESH']
    for o in siatki:
        for g in o.material_slots:
            n = g.material.name.split('•')[-1].split('.')[0].strip()
            g.material = W.PALETA.get(n, g.material)
    bpy.ops.object.select_all(action='DESELECT')
    for o in siatki:
        o.select_set(True)
    bpy.context.view_layer.objects.active = siatki[0]
    bpy.ops.object.join()
    f = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = f.data
    for n in puste:
        bpy.data.objects.remove(bpy.data.objects[n])
    bpy.data.objects.remove(f)
    kol = W.kolekcja('Eskorta')
    for i, (a, b) in enumerate(DOKI):
        x, y, z = miejsce(a, b)
        for s, burta in ((1, 'L'), (-1, 'P')):
            o = bpy.data.objects.new(f'Fregata M-14 {i + 1} {burta}', me)
            o.location = (x, s * y, z)
            kol.objects.link(o)


if W.POZIOM == 0 and 'doki' in (OPC.get('tylko') or 'doki') and 'bezfregat' not in OPC:
    eskorta()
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


swiat('gwiazdy' in OPC)
SLONCE = slonce('Słońce', (.30, .90, .46), 4.0, (1, .914, .824), 1.4)
slonce('Kontur', (-.55, -1.0, .30), 1.25, (.60, .74, 1), 16)
slonce('Odblask', (-.3, .35, -1.1), 1.0, (.80, .86, 1), 22)


SWIATLO = {            # widok: (azymut, elewacja) słońca; pozostałe jak ujęcie główne
    'gora': (62, 38), 'burta': (-40, 40), 'skos': (-118, 28), 'rufa': (84, 28), 'tyl': (130, 32), 'spod': (84, -14), 'gra': (-20, 32),
    'brzuch': (100, -16), 'silniki': (112, 30), 'przod': (38, 38), 'wprost': (40, 36), 'doki': (52, 34),
}


def oswietl(az, el):
    v = Vector((cos(radians(az)) * cos(radians(el)), sin(radians(az)) * cos(radians(el)), sin(radians(el))))
    SLONCE.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()


def struga(o, r, L, pion=1.0):
    """Struga silnika w trybie dopalania: szeroka poświata i jasny rdzeń z węzłami. Tylko do ujęć, nie należy do modelu."""
    import numpy as np
    for nazwa, prof, barwa, moc, wyk in (
            ('poświata', lambda t: r * (.78 + .10 * t - .75 * t ** 2.2), (.035, .20, 1.0), 1.5, 1.7),
            ('rdzeń', lambda t: r * (.42 - .40 * t) * (1 + .10 * np.cos(t * 30) * (1 - t)), (.30, .62, 1.0), 3.2, 1.5)):
        n, m = 60, 40
        t = np.linspace(0, 1, n)
        dl = L * (1 if nazwa == 'poświata' else .74)
        R = np.maximum(prof(t), .3)
        a = np.linspace(0, 6.283185, m, endpoint=False)
        V = np.stack([np.repeat(t * dl, m), np.outer(R, np.cos(a)).ravel(), np.outer(R, np.sin(a)).ravel() * pion], 1)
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
    from ol_linie import STRUGI
    for (x_, y_, z_), r_, pion, L_ in STRUGI:
        for zn in (1, -1):
            struga((x_, zn * y_, z_), r_, L_, pion)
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
    'gora': ((-130, 0, 0), 0, 90, 6250, 60, True, .40),
    'burta': ((-130, 0, 270), -90, 0, 6250, 60, True, .30),
    'skos': ((250, 0, 20), -52, 34, 5000, 60, False, .5625),
    'dziob': ((330, 30, 20), 28, 24, 5000, 50, False, .5625),
    'rufa': ((-500, 0, 60), 148, 26, 5700, 55, False, .5625),
    'przod': ((0, 0, 170), 0, 6, 2500, 90, False, .60),
    'tyl': ((-900, 0, 190), 180, 10, 2700, 70, False, .60),
    'spod': ((150, 0, 30), 40, -34, 5500, 55, False, .5625),
    'gra': ((-120, -40, 0), -90, 50, 6500, 90, False, .44),
    'nisko': ((350, 0, 40), 34, 8, 4300, 70, False, .45),
    'paszcza': ((2300, 0, 0), 22, 14, 1250, 60, False, .5625),
    'wprost': ((2300, 0, 60), 0, 4, 1150, 70, False, .60),
    'kanal': ((900, 0, 160), 18, 32, 1900, 55, False, .5625),
    'baterie': ((850, 180, 260), 48, 24, 1900, 55, False, .5625),
    'cytadela': ((-900, 0, 420), 52, 18, 1900, 60, False, .5625),
    'mostek': ((-1120, 0, 620), 44, 14, 720, 60, False, .5625),
    'gondola': ((-1100, 700, 60), 42, 22, 1500, 55, False, .5625),
    'doki': ((80, 740, 10), 74, 8, 1150, 60, False, .5625),
    'silniki': ((-2150, 0, 20), 154, 16, 2000, 50, False, .5625),
    'brzuch': ((0, 0, -200), 64, -40, 3300, 55, False, .5625),
    'styk': ((-760, 560, 190), 150, 38, 700, 60, False, .5625),
    'talia': ((-700, 620, 60), 60, 30, 900, 60, False, .5625),
    'dach': ((-1300, 420, 260), 120, 40, 1100, 60, False, .5625),
    'komora': ((0, 0, 230), -50, 48, 760, 60, False, .5625),
    'komora2': ((60, 0, 230), 24, 26, 700, 60, False, .5625),
    'pokl': ((-1000, 330, 280), 60, 35, 900, 60, False, .5625),
    'rufa_g': ((-2050, 330, 120), 130, 30, 900, 60, False, .5625),
    'dno_b': ((1300, 60, -230), 50, -30, 1000, 60, False, .5625),
    'czubek': ((2640, 150, -10), 38, 20, 520, 60, False, .5625),
    'policzek': ((2600, 190, 0), 78, 22, 560, 60, False, .5625),
    'torpedy': ((2420, 0, -120), 24, -16, 620, 60, False, .5625),
    'wieze': ((1180, 330, 330), 40, 20, 760, 60, False, .5625),
    'blachy': ((500, 520, 170), 62, 34, 620, 60, False, .5625),
}
for i, k in enumerate(q for q in OPC.get('kadr', '').split(';') if q):       # własne ujęcia do oglądania: k1, k2… (rzut równoległy)
    x, y, z, az, el, sz = map(float, k.split(','))
    KAM[f'k{i + 1}'] = ((x, y, z), az, el, sz, 60, True, .5625)
kamery = {n: kamera(n, *k[:6]) for n, k in KAM.items()}

sc.render.engine = 'CYCLES'
c = sc.cycles
c.use_denoising = True
c.use_adaptive_sampling = True
c.adaptive_threshold = .02
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 5, 3, 3
c.sample_clamp_indirect = 8
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = .0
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
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'olimp-mars.blend'), compress=True)
szer = int(OPC.get('szer', 1600))
c.samples = int(OPC.get('probki', 32))
for n in [x for x in OPC.get('widoki', '').split(',') if x] + [x for x in KAM if x[0] == 'k' and x[1:].isdigit()]:
    t = time.time()
    sc.camera = kamery[n]
    oswietl(*SWIATLO.get(n, (72, 30)))
    sc.render.resolution_x = szer
    sc.render.resolution_y = int(szer * KAM[n][6]) // 2 * 2
    sc.render.filepath = str(OUT / 'out' / (OPC.get('pre', '') + n + '.png'))
    bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
