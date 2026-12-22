"""Jacht pasażerski Terra Novy: budowa modelu, podglądy Cycles, zapis sceny.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/scena.py -- [opcje]
opcje: widoki=gora,skos  probki=24  szer=1600  zapis  prosto (materiały bez śladów zużycia)  tylko=pancerz,dach
       jasno (płaskie tło)  bezpos (bez poświaty)  pre=przedrostek
       kadr=x0:x1:y0:y1 (wycinek obrazu w ułamkach, y od dołu)  strugi (płomienie silników; tylko do ujęć, poza modelem)
       kat=koncowe (podkatalog na rendery, zwykle out)  pusto (bez planet w tle)
       kam=nazwa:x:y:z:az:el:szer,… (dowolne ujęcie z zewnątrz)  oko=nazwa:x:y:z:az:el:ogn,… (oczy pasażera: miejsce i kierunek patrzenia)
       plan=nazwa:saturn|jowisz|ziemia:prawo:gora:promien:dl:szer:obrot,… (planeta w podanym ujęciu, stopnie)
       poziom=gra (lekka wersja do gry: jacht-gra.blend, ludzie jako osobne figurki i lista ludzie.json)  bezludzi  figurki=1 (dalszy poziom figurek)
       ludzie=modele (postacie Rocketbox z `ludzie_modele.py` zamiast prostych figurek)
       wyrwa=x:y:z:promień (z poziom=plyty ludzie=modele: ujęcie próbne rozerwanej burty, `wyrwa.py`)
       poziom=lod1 | lod2 (gotowy model na oddalenie z `oddalenie.py`)  poziom=plyty (plik płyt z próbnego eksportu `eksport_j.py`)
Kamery i światła podaje się w jednostkach roboczych (4 na jednostkę gry); skalę nakłada scena.
Wyniki: .tmp/blender/supercapital-tn-sport/jacht/
"""
import sys
import time
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent)]
OUT = TU.parents[3] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht'
(OUT / 'out').mkdir(parents=True, exist_ok=True)
ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OPC = dict(a.split('=', 1) if '=' in a else (a, '1') for a in ARG)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Terra Nova  /  Jacht pasażerski'
bpy.context.preferences.filepaths.save_version = 0

import warsztat as W
import materialy
import planeta
import sklad
from wspolne import SKALA as SK

t0 = time.time()
materialy.zbuduj(W.PALETA, prosto='prosto' in OPC)
sklad.POZIOM[0] = OPC.get('poziom', 'pelny')
PELNY = sklad.POZIOM[0] == 'pelny'
DALEKO = sklad.POZIOM[0].startswith('lod') or sklad.POZIOM[0] == 'plyty'
if sklad.POZIOM[0] == 'plyty':
    from eksport_j import MATERIALY
    zrodlo = {nowa: stara for stara, nowa in MATERIALY.items()}
    bpy.ops.import_scene.gltf(filepath=str(OUT / 'gra/jacht-tn/eksport/jacht-tn-plyty.glb'))
    for ob in list(bpy.context.scene.objects):
        for gn in ob.material_slots:
            n = gn.material.name.split(' • ')[-1].split('.')[0]
            gn.material = W.PALETA[zrodlo.get(n, n)]
        for k in list(ob.users_collection):
            k.objects.unlink(ob)
        W.kolekcja('Płyty').objects.link(ob)
    print('model:', sum(len(ob.data.polygons) for ob in W.kolekcja('Płyty').objects), 'trójkątów,', len(W.kolekcja('Płyty').objects), 'obiektów')
    if OPC.get('ludzie') == 'modele':
        import json
        import ludzie_modele
        osoby = [{**q, 'p': [a / SK for a in q['p']]} for q in json.loads((OUT / 'ludzie.json').read_text(encoding='utf-8'))['ludzie']]
        if 'wyrwa' in OPC:
            import wyrwa
            *srodek, promien = map(float, OPC['wyrwa'].split(':'))
            zostali, lecacy = wyrwa.rozerwij(W.kolekcja('Płyty').objects, osoby, srodek, promien, SK, W.PALETA, W.kolekcja('Odłamki'))
            osoby = zostali + lecacy
        print('ludzie z modeli (osoby, siatki, trójkąty siatek):', ludzie_modele.ustaw(osoby, SK, W.kolekcja('Ludzie'), W.PALETA, int(OPC.get('figurki', 0))))
elif DALEKO:
    with bpy.data.libraries.load(str(OUT / 'lod' / f'jacht-{sklad.POZIOM[0]}.blend')) as (skad, dokad):
        dokad.objects = skad.objects
    for ob in dokad.objects:
        W.kolekcja('Oddalenie').objects.link(ob)
        for gn in ob.material_slots:
            gn.material = W.PALETA[gn.material.name.split(' • ')[1].split('.')[0]]
        print('model:', len(ob.data.polygons), 'trójkątów')
else:
    sklad.zbuduj(OPC.get('tylko'))
    ile = sklad.zapisz(SK, 24 if PELNY else 40)
    print(f'model: {ile} trójkątów, {len(W.CZESCI)} obiektów, {time.time() - t0:.1f} s')
if not PELNY and not DALEKO:
    import ludzie
    if 'tylko' not in OPC:
        ludzie.zapisz(OUT / 'ludzie.json', sklad.LUDZIE, SK)
    if OPC.get('ludzie') == 'modele':
        import ludzie_modele
        print('ludzie z modeli (osoby, siatki, trójkąty siatek):', ludzie_modele.ustaw(sklad.LUDZIE, SK, W.kolekcja('Ludzie'), W.PALETA, int(OPC.get('figurki', 0))))
    elif 'bezludzi' not in OPC:
        print('ludzie:', ludzie.ustaw(sklad.LUDZIE, SK, W.kolekcja('Ludzie'), W.PALETA, int(OPC.get('figurki', 0))))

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
    wyp = nd(nt, 'Emission', {'Color': (.36, .43, .60, 1), 'Strength': .14 if gwiazdy else .34})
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
KLUCZ = slonce('Słońce', (.62, .80, .78), 7.0, (1, .935, .845), 1.6)
KONTUR = slonce('Kontur', (-.55, -1.0, .30), 2.0, (.56, .72, 1), 12)
ODBLASK = slonce('Odblask', (-.3, .35, -1.1), .80, (.70, .80, 1), 25)


def panel_swiatla(nazwa, moc, barwa):
    """Długi miękki panel widoczny tylko w odbiciach lakieru."""
    me = bpy.data.meshes.new(nazwa)
    me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('Studio • ' + nazwa)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = materialy.wezel(nt, 'Emission', {'Color': (*barwa, 1), 'Strength': moc})
    nt.links.new(e.outputs[0], materialy.wezel(nt, 'OutputMaterial').inputs[0])
    me.materials.append(m)
    o = bpy.data.objects.new(nazwa, me)
    for k in ('visible_camera', 'visible_diffuse', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'):
        setattr(o, k, False)
    studio.objects.link(o)
    return o


PANEL_A = panel_swiatla('Panel A', 2.6, (1, .96, .90))
PANEL_B = panel_swiatla('Panel B', 1.5, (.70, .84, 1))


def struga(o, r, dl, i=0):
    """Struga silnika: szeroka poświata i jasny rdzeń z węzłami. Tylko do ujęć, nie należy do modelu."""
    import numpy as np
    kol = bpy.data.collections.get('Strugi')
    if not kol:
        kol = bpy.data.collections.new('Strugi')
        studio.children.link(kol)
    for nazwa, prof, barwa, moc, wyk, k in (
            ('poświata', lambda t: r * (.80 + .16 * np.sin(np.minimum(t * 5, 1) * np.pi / 2) - .90 * t ** 1.7), (.018, .13, 1.0), 1.25, 1.9, 1.0),
            ('rdzeń', lambda t: r * (.52 - .48 * t) * (1 + .045 * np.cos(t * 34) * (1 - t) ** 1.5), (.16, .50, 1.0), 4.2, 1.35, .62)):
        n, m = 72, 48
        t = np.linspace(0, 1, n)
        R = np.maximum(prof(t), r * .012)
        a = np.linspace(0, 2 * np.pi, m, endpoint=False)
        V = np.stack([np.repeat(-t * dl * k, m), np.outer(R, np.cos(a)).ravel(), np.outer(R, np.sin(a)).ravel()], 1)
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
        zanik = M(nt, 'POWER', nd(nt, 'MapRange', {0: x, 1: 0.0, 2: -dl * k, 3: 1.0, 4: 0.0}).outputs[0], wyk)
        srodek = M(nt, 'POWER', M(nt, 'SUBTRACT', 1.0, nd(nt, 'LayerWeight', {'Blend': .5}).outputs['Facing']), 1.9)
        tt = M(nt, 'DIVIDE', x, -dl * k)
        wezly = M(nt, 'ADD', 1.0, M(nt, 'MULTIPLY', M(nt, 'COSINE', M(nt, 'MULTIPLY', tt, 34.0)), M(nt, 'MULTIPLY', M(nt, 'SUBTRACT', 1.0, tt), .30)))
        wejscie = nd(nt, 'MapRange', {0: tt, 1: 0.0, 2: .085, 3: 0.0, 4: 1.0}).outputs[0]          # bez twardej tarczy na początku strugi
        sila = M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', zanik, srodek), M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', wezly, wejscie), moc))
        em = nd(nt, 'Emission', {'Color': (*barwa, 1), 'Strength': sila})
        ad = nd(nt, 'AddShader', {0: em.outputs[0], 1: nd(nt, 'BsdfTransparent').outputs[0]})
        nt.links.new(ad.outputs[0], nd(nt, 'OutputMaterial').inputs[0])
        me.materials.append(ma)
        ob = bpy.data.objects.new('Struga ' + nazwa, me)
        ob.location = Vector(o) * SK
        ob.scale = (SK, SK, SK)
        ob.visible_shadow = False
        kol.objects.link(ob)


if 'strugi' in OPC:
    import linie
    for tab, k in ((linie.SILNIKI, 6.4), (linie.POMOCNICZE, 5.6)):
        for x, y, z, r, xw in tab:
            for zn in ((1, -1) if y else (1,)):
                struga((xw + r * .30, zn * y, z), r * .78, r * k)


KLUCZE = {}          # widok: (odchylenie klucza od kamery, wysokość klucza)


def ustaw_swiatlo(az, el, spod=False, dk=-95, ek=40):
    """Światło podąża za kamerą: klucz z boku i z góry, kontur zza okrętu, panele wzdłuż burt."""
    kier = lambda a, e: Vector((cos(radians(a)) * cos(radians(e)), sin(radians(a)) * cos(radians(e)), sin(radians(e))))
    for o, a, e in ((KLUCZ, az + dk, -34 if spod else ek), (KONTUR, az + 165, 24), (ODBLASK, az + 60, 30 if spod else -50)):
        o.rotation_euler = kier(a, e).to_track_quat('Z', 'Y').to_euler()
    s = 1 if sin(radians(az)) >= 0 else -1
    z = -1 if spod else 1
    for o, p, w in ((PANEL_A, Vector((150, s * 1250, 1250 * z)), 170), (PANEL_B, Vector((-100, s * 1500, 330 * z)), 110)):
        o.location = p * SK
        o.rotation_euler = (-p + Vector((p.x, 0, 0))).to_track_quat('Z', 'X').to_euler()
        o.scale = (1500 * SK, w * SK, 1)
    return kier(az + dk, -34 if spod else ek)


def kamera(nazwa, cel, az, el, szer, ogn=60.0, orto=False):
    """az: kierunek od celu do kamery, stopnie od +X ku +Y; szer: szerokość kadru w celu."""
    d = bpy.data.cameras.new(nazwa)
    o = bpy.data.objects.new(nazwa, d)
    studio.objects.link(o)
    cel, szer = Vector(cel) * SK, szer * SK
    a, e = radians(az), radians(el)
    v = Vector((cos(a) * cos(e), sin(a) * cos(e), sin(e)))
    odl = 5000 * SK if orto else szer * ogn / 36
    o.location = cel + v * odl
    if abs(el) > 89:
        o.rotation_euler = (0, 0, 0) if el > 0 else (radians(180), 0, 0)
    else:
        o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    d.clip_start, d.clip_end = .2, 8000
    if orto:
        d.type, d.ortho_scale = 'ORTHO', szer
    else:
        d.lens = ogn
    return o


KAM = {
    # nazwa: (cel, azymut, elewacja, szerokość, ogniskowa, orto, proporcje)
    'gora': ((10, 0, 0), 0, 90, 1840, 60, True, .44),
    'burta': ((10, 0, 30), -90, 0, 1840, 60, True, .30),
    'gra': ((10, 0, 0), -90, 50, 1860, 90, False, .50),
    'gra-lot': ((-160, 0, 0), -90, 50, 2320, 90, False, .5),
    'gra2': ((-90, -50, -20), -128, 50, 2160, 90, False, .5625),
    'skos': ((25, 0, 0), -52, 34, 1700, 60, False, .5625),
    'dziob': ((85, 0, 0), 28, 24, 1640, 50, False, .5625),
    'rufa': ((-290, 0, -40), 148, 26, 1880, 55, False, .5625),
    'przod': ((0, 0, 30), 0, 6, 900, 90, False, .60),
    'przodg': ((100, 0, 10), 0, 30, 1000, 70, False, .60),
    'tyl': ((-300, 0, 10), 180, 12, 960, 70, False, .60),
    'spod': ((10, 0, -10), 40, -34, 1800, 55, False, .5625),
    'spod2': ((0, 0, 0), 0, -90, 1840, 60, True, .44),
    'nisko': ((60, 0, 10), 34, 8, 1500, 70, False, .45),
    'burta2': ((60, 120, 10), 78, 14, 1000, 60, False, .5),
    'pocztowka': ((60, 0, 10), 30, 17, 1500, 50, False, .5625),
    'rejs': ((-150, 0, 10), 156, 13, 1900, 40, False, .5625),
    # zbliżenia
    'z-dach': ((440, 0, 40), -62, 42, 620, 60, False, .5625),
    'z-dach2': ((470, 0, 30), 24, 30, 560, 60, False, .5625),
    'z-basen': ((560, 0, 10), -60, 46, 230, 60, False, .5625),
    'z-hotel': ((10, 0, 100), 38, 26, 460, 60, False, .5625),
    'z-hotel2': ((-40, 30, 100), 96, 20, 470, 60, False, .5625),
    'z-galeria': ((330, 140, 40), 60, 38, 420, 60, False, .5625),
    'z-biodro': ((-430, 250, 40), 70, 36, 560, 60, False, .5625),
    'z-burta': ((-330, 310, -20), 86, 8, 300, 60, False, .5),
    'z-burta2': ((330, 190, -20), 96, 8, 300, 60, False, .5),
    'z-teatr': ((-600, 0, 80), 150, 40, 320, 60, False, .5625),
    'z-spod': ((230, 0, -100), 50, -30, 460, 60, False, .5625),
    'z-silniki': ((-740, 0, 0), 156, 22, 700, 60, False, .5625),
    'z-rufa': ((-745, 105, -5), 168, 34, 300, 60, False, .5625),
}


def oko(x, y, z, az, el, ogn=22.0, prop=.5625):
    """Kamera w oczach pasażera: stoi w punkcie i patrzy w kierunku az, el."""
    a, e = radians(az), radians(el)
    return ((x + 30 * cos(a) * cos(e), y + 30 * sin(a) * cos(e), z + 30 * sin(e)), az + 180, -el, 30 * 36 / ogn, ogn, False, prop)


KAM.update({          # oczami pasażera
    'w-salon': oko(-24, 21, 128.6, -14, -2, 18),
    'w-basen': oko(543, 15, 23.2, -7, 7, 18),
    'w-ogrod': oko(417, -4, 36.3, -4, 8, 18),
    'w-rufa': oko(-699.5, 107, -9.4, 180, 1.5, 17),
})
OCZY = {n for n in KAM if n.startswith('w-')}         # szyby prawie nie odbijają jasnego wnętrza, jak przy filtrze polaryzacyjnym
KLUCZE.update({n: (-60, 35) for n in OCZY})
KLUCZE.update({'pocztowka': (-45, 30), 'rejs': (-74, 38), 'skos': (-140, 50)})
PLANETY = {          # widok: (ciało, w prawo, w górę, promień w stopniach, długość i szerokość geograficzna pod kamerą, przechył)
    'pocztowka': ('saturn', -10, 5, 5.2, 40, 14, -24),
    'rejs': ('saturn', 7, 6, 6.5, 40, 12, -22),
    'w-salon': ('saturn', 3, 9, 12, 40, 16, -20),
    'w-basen': ('saturn', 9, 14, 10.5, 60, 18, -24),
    'w-ogrod': ('saturn', 11, 15, 10.5, 14, 18, 22),
    'w-rufa': ('saturn', 2, 5.5, 9.5, 40, 16, -20),
}
for q in [x for x in OPC.get('oko', '').split(',') if x]:
    n, *w = q.split(':')
    KAM[n] = oko(*map(float, w))
    KLUCZE.setdefault(n, (-60, 35))
    OCZY.add(n)
for q in [x for x in OPC.get('plan', '').split(',') if x]:
    n, c, *w = q.split(':')
    PLANETY[n] = (c, *map(float, w))
for q in [x for x in OPC.get('kam', '').split(',') if x]:                  # dowolne ujęcie: kam=nazwa:x:y:z:az:el:szer
    n, *w = q.split(':')
    w = [float(a) for a in w]
    KAM[n] = (tuple(w[:3]), *w[3:6], 60, False, .5625)
kamery = {n: kamera(n, *k[:6]) for n, k in KAM.items()}

sc.render.engine = 'CYCLES'
c = sc.cycles
c.use_denoising = True
c.use_adaptive_sampling = True
c.adaptive_threshold = float(OPC.get('szum', .02))
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 6, 3, 3
sc.render.use_persistent_data = True       # kolejne ujęcia bez ponownego wysyłania modelu do karty
c.transparent_max_bounces = int(OPC.get('szyby', 28))             # każda szyba to dwie ściany; światło ma dojść przez dach i ściany boczne
c.sample_clamp_indirect = 8
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = .25
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
pref = bpy.context.preferences.addons['cycles'].preferences
try:
    pref.compute_device_type = 'OPTIX'
    pref.refresh_devices()
    for d in pref.devices:
        d.use = d.type == 'OPTIX'
    c.device = 'GPU'
    c.denoiser = 'OPTIX'
except (RuntimeError, TypeError) as e:
    print('bez OptiX:', e)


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
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / ('jacht-tn.blend' if PELNY else f'jacht-{sklad.POZIOM[0]}.blend')), compress=True)
szer = int(OPC.get('szer', 1600))
c.samples = int(OPC.get('probki', 32))
ODBICIA = [(q.inputs[1], q.inputs[1].default_value) for k in ('szyba', 'szyba_b', 'szyba_c') for q in W.PALETA[k].node_tree.nodes
           if q.type == 'MATH' and q.operation == 'MINIMUM']
SW = [tuple(map(float, q.split(':'))) for q in OPC.get('swiatla', '').split(',') if q] or [None]
for q in [x for x in OPC.get('klucz', '').split(',') if x]:                # światło podanego ujęcia: klucz=nazwa:odchylenie:wysokość
    n, *w = q.split(':')
    KLUCZE[n] = tuple(map(float, w))
if 'kadr' in OPC:
    r = sc.render
    r.use_border = r.use_crop_to_border = True
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, OPC['kadr'].split(':'))
for n in [x for x in OPC.get('widoki', '').split(',') if x]:
    t = time.time()
    sc.camera = kamery[n]
    az, el = KAM[n][1:3]
    for w, v in ODBICIA:
        w.default_value = v * (.04 if n in OCZY else 1)
    sc.render.resolution_x = szer
    sc.render.resolution_y = int(szer * KAM[n][6]) // 2 * 2
    for i, q in enumerate(SW):
        sl = ustaw_swiatlo(az if abs(el) < 89 else -60, el, el < -5 and n not in KLUCZE, *(q or KLUCZE.get(n, (-95, 40))))
        planeta.ukryj()
        if n in PLANETY and 'pusto' not in OPC:
            planeta.ustaw(studio, kamery[n], sl, *PLANETY[n])
        sc.render.filepath = str(OUT / OPC.get('kat', 'out') / (OPC.get('pre', '') + n + (f'@{i}' if q else '') + '.png'))
        bpy.ops.render.render(write_still=True)
    print(f'{n}: {time.time() - t:.1f} s')
