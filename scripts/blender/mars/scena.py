"""Generowanie modelu, podglądów Cycles i eksportów z katalogu repozytorium.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/mars/scena.py
Po -- można wskazać wybrane podglądy (np. -- test lub -- poklad rufa).
"""
import sys
from math import radians, sin, cos
from pathlib import Path
import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0,str(TU))
from stocznia import SRODEK, SKALA, kolekcja, paleta, model, mocowania
import artyleria, mostek, naped, kadlub, stepka, lod, klin
from profil import podnies_poklad

OUT = TU.parents[2] / '.tmp' / 'blender' / 'supercapital-mars-v4'
NAZWA = 'supercapital-mars'
OUT.mkdir(exist_ok=True, parents=True)
(OUT / 'out').mkdir(exist_ok=True)
(OUT / 'eksport').mkdir(exist_ok=True)
opcje = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Mars  /  Supercapital'
studio = kolekcja('Studio  •  Kamery i oświetlenie')
sc.render.engine = 'CYCLES'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.resolution_percentage = 100
sc.cycles.samples = 32
sc.cycles.max_bounces = 4
sc.cycles.diffuse_bounces = 2
sc.cycles.glossy_bounces = 2
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .025
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.film_transparent = False
sc.render.filepath = '//out/poklad.png'
bpy.context.preferences.filepaths.save_version = 0


def tworzywo(nazwa,kolor,metal=.38,szorstkosc=.49,moc=0):
    m = bpy.data.materials.new('Mars • '+nazwa)
    paleta[nazwa] = m
    m.diffuse_color = (*kolor,1)
    m.metallic = metal
    m.roughness = szorstkosc
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*kolor,1)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = szorstkosc
    if moc:
        bs.inputs['Emission Color'].default_value = (*kolor,1)
        bs.inputs['Emission Strength'].default_value = moc
        return
    if nazwa in ('szklo','szew','wnetrze'):
        return
    def node(typ,x,y):
        a = nt.nodes.new('ShaderNode'+typ)
        a.location = (x,y)
        return a
    link = nt.links.new
    uv = node('TexCoord',-1510,200)
    nalot = node('TexNoise',-1220,310)
    nalot.inputs['Scale'].default_value = .044
    nalot.inputs['Detail'].default_value = 7
    nalot.inputs['Roughness'].default_value = .65
    link(uv.outputs['Object'],nalot.inputs['Vector'])
    ton = node('ValToRGB',-975,320)
    ton.color_ramp.elements[0].position = .27
    ton.color_ramp.elements[0].color = (*(c*.66 for c in kolor),1)
    ton.color_ramp.elements[1].position = .7
    ton.color_ramp.elements[1].color = (*(c*1.28 for c in kolor),1)
    link(nalot.outputs['Fac'],ton.inputs[0])
    pył = node('TexNoise',-1220,-80)
    pył.inputs['Scale'].default_value = 1.65
    pył.inputs['Detail'].default_value = 3.5
    link(uv.outputs['Object'],pył.inputs['Vector'])
    wytarcie = node('MixRGB',-620,270)
    wytarcie.blend_type = 'OVERLAY'
    wytarcie.inputs[0].default_value = .43
    link(ton.outputs[0], wytarcie.inputs[1])
    link(pył.outputs['Fac'],wytarcie.inputs[2])
    # Drobne ślady na lakierze. Występują w skali pojedynczej blachy.
    skala = node('VectorMath',-1630,-510)
    skala.operation = 'MULTIPLY'
    skala.inputs[1].default_value = (.31,2.4,1.9)
    link(uv.outputs['Object'],skala.inputs[0])
    rysy = node('TexNoise',-1310,-510)
    rysy.inputs['Scale'].default_value = .66
    rysy.inputs['Detail'].default_value = 3
    link(skala.outputs[0],rysy.inputs['Vector'])
    odpryski = node('ValToRGB',-1010,-510)
    odpryski.color_ramp.elements[0].position = .678
    odpryski.color_ramp.elements[1].position = .753
    link(rysy.outputs['Fac'],odpryski.inputs[0])
    farba = node('MixRGB',-345,280)
    farba.inputs[2].default_value = (.42,.407,.38,1)
    link(odpryski.outputs[0],farba.inputs[0])
    link(wytarcie.outputs[0],farba.inputs[1])
    link(farba.outputs[0],bs.inputs['Base Color'])
    chrop = node('MapRange',-875,-70)
    chrop.inputs[3].default_value = max(.11,szorstkosc-.24)
    chrop.inputs[4].default_value = szorstkosc+.23
    link(nalot.outputs['Fac'],chrop.inputs[0])
    link(chrop.outputs[0],bs.inputs['Roughness'])
    b = node('Bump',-558,-150)
    b.inputs['Strength'].default_value = .32
    b.inputs['Distance'].default_value = .12
    link(pył.outputs['Fac'],b.inputs['Height'])
    link(b.outputs[0],bs.inputs['Normal'])


def materialy():
    for m,c in zip(['grafit','ciemny','pancerz','szary','jasny','srebro'],
                   [.058,.121,.212,.253,.3,.38]):
        tworzywo(m,(c*.98,c,c*1.023))
    tworzywo('szew',(.008,.011,.016),.32,.68)
    tworzywo('wnetrze',(.02,.026,.037),.56,.54)
    tworzywo('stal',(.069,.078,.091),.65,.43)
    tworzywo('tytan',(.169,.171,.172),.68,.42)
    tworzywo('nikiel',(.378,.36,.33),.7,.32)
    tworzywo('rdza',(.31,.115,.053),.6,.47)
    tworzywo('szklo',(.009,.025,.042),.58,.17)
    tworzywo('czerwien',(.234,.041,.032),.31,.51)
    tworzywo('led',(1,.012,.003),.1,.3,6)
    tworzywo('bialy',(1,.77,.50),.15,.42,5)
    tworzywo('lod',(.36,.65,1),.1,.35,4)
    tworzywo('dysza',(.36,.63,1),.1,.3,12)


def swiatlo():
    sc.world = bpy.data.worlds.new('Orbita • światło odbite')
    sc.world.use_nodes = True
    w = sc.world.node_tree
    sky = w.nodes.get('Background')
    sky.inputs[0].default_value = (.31,.375,.5,1)
    sky.inputs[1].default_value = .55
    tlo = w.nodes.new('ShaderNodeBackground')
    tlo.inputs[0].default_value = (.037,.058,.086,1)
    tlo.location = (-300,-200)
    ray = w.nodes.new('ShaderNodeLightPath')
    ray.location = (-360,360)
    mix = w.nodes.new('ShaderNodeMixShader')
    mix.location = (110,210)
    w.nodes.get('World Output').location = (410,160)
    w.links.new(ray.outputs[0],mix.inputs[0])
    w.links.new(sky.outputs[0],mix.inputs[1])
    w.links.new(tlo.outputs[0],mix.inputs[2])
    w.links.new(mix.outputs[0],w.nodes.get('World Output').inputs[0])
    for nazwa,poz,moc,barwa,kat in [
        ('Słońce',(.87,-.47,1.05),4.35,(1,.914,.824),.072),
        ('Kontur',(-.25,1.2,.22),1.5,(.63,.757,1),.39),
        ('Odblask',(-.58,-.38,-1.2),1.68,(.86,.89,1),.23)
    ]:
        dane = bpy.data.lights.new(nazwa,'SUN')
        dane.energy = moc
        dane.color = barwa
        dane.angle = kat
        ob = bpy.data.objects.new(nazwa,dane)
        ob.location = Vector(poz)*1150
        ob.rotation_euler = Vector(poz).to_track_quat('Z','Y').to_euler()
        studio.objects.link(ob)


def kamera(nazwa,kierunek,szerokosc,cel=(1408,0,-38),d=0):
    ob = bpy.data.objects.new(nazwa,bpy.data.cameras.new(nazwa))
    studio.objects.link(ob)
    kam = ob.data
    kam.clip_end = 20000
    kam.clip_start = 1
    v = Vector(kierunek).normalized()
    ob.location = SKALA*(Vector(cel)-SRODEK+(d or 4000)*v)
    ob.rotation_euler = v.to_track_quat('Z','Y').to_euler() if v.y or v.x else (0,0,0)
    if d:
        kam.lens = 36*d/szerokosc
    else:
        kam.type = 'ORTHO'
        kam.ortho_scale = SKALA*szerokosc
    return ob


def gpu():
    pref = bpy.context.preferences.addons['cycles'].preferences
    try:
        pref.compute_device_type = 'OPTIX'
        pref.refresh_devices()
        if any(d.type=='OPTIX' for d in pref.devices):
            for d in pref.devices:
                d.use = d.type == 'OPTIX'
            sc.cycles.device = 'GPU'
    except (RuntimeError, TypeError):
        sc.cycles.device = 'CPU'


def eksport():
    # glTF przechowuje kolory, metale i emisję. Ślady eksploatacji z węzłów
    # Cycles pozostają w źródłowej scenie zapisanej przed eksportem.
    for m in paleta.values():
        nt = m.node_tree
        bs = nt.nodes.get('Principled BSDF')
        for pole in ('Base Color', 'Roughness', 'Normal'):
            for link in list(bs.inputs[pole].links):
                nt.links.remove(link)
    folder = OUT / 'eksport'
    wynik = bpy.ops.export_scene.gltf(
        filepath=str(folder/(NAZWA+'.glb')), export_format='GLB', use_active_scene=True,
        export_apply=True, export_animations=False, export_lights=False, export_cameras=False)
    if 'FINISHED' not in wynik:
        raise RuntimeError('Eksport z pełnej geometrii nie powiódł się')
    lod.eksport(folder)


def rysuj(nazwa, szer, wys, n):
    sc.camera = kamery[nazwa]
    sc.render.resolution_x = szer
    sc.render.resolution_y = wys
    sc.cycles.samples = n
    sc.render.filepath = str(OUT / 'out' / (nazwa + '.png'))
    bpy.ops.render.render(write_still=True)


materialy()
kadlub.zbuduj()
mostek.zbuduj()
naped.zbuduj()
artyleria.zbuduj()
stepka.zbuduj()
klin.zbuduj()
mocowania()
podnies_poklad()
model()
swiatlo()
kamery = {
    'poklad': kamera('01 • Kadr konceptu',(-.012,-.79,.613),2760,(1435,0,23),7920),
    'dziob': kamera('02 • Dziób',(1.20,-1,.81),2550,(1530,0,-62),3260),
    'rufa': kamera('03 • Rufa',(-1.25,-1,.82),2510,(1260,0,-75),3260),
    'gora': kamera('04 • Plan',(0,0,1),2760,(1435,0,-38)),
    'spod': kamera('05 • Stępka',(.50,-.88,-1.14),2880,(1475,0,-78),5450),
    'mostek': kamera('06 • Detal mostka',(.42,-1,.72),1090,(810,0,134),1700),
    'burta': kamera('07 • Profil',(0,-1,.025),2790,(1430,0,42)),
    'naped': kamera('08 • Dysze',(-1,-.38,.29),1420,(560,0,70),1390),
    'baterie': kamera('09 • Baterie dziobowe',(1,-.55,.59),1460,(2010,0,8),1810),
    'od-przodu': kamera('10 • Od przodu',(1,0,0),790/SKALA,(1406,0,43)),
    'od-przodu-10-stopni': kamera('11 • Od przodu 10°',(cos(radians(10)),0,sin(radians(10))),
                                  830/SKALA,(1405.7,0,80)),
    'gondola': kamera('12 • Wlot i pancerz gondoli',(.87,-1,.56),1090,(708,-253,57),1950),
    'skos': kamera('13 • Od prawej burty',(.63,-1,.64),2690,(1420,0,-2),7400),
    'sluza': kamera('14 • Maszynownia i śluza',(.55,-1,-.82),1070,(1270,0,-173),1930),
    'klin': kamera('15 • Klin dziobowy',(.91,-1,.49),807,(2426,0,-55),1410)
}
sc.camera = kamery['poklad']
sc.camera.rotation_euler.rotate_axis('Z',.009)
sc.render.resolution_x,sc.render.resolution_y = 2720,1530
for ob in bpy.data.collections['Artyleria'].objects:
    if ob.name.startswith(('Bateria ', 'Mostek artyleryjski ', 'Obrona ')):
        ob.lock_rotation = (True,False,True) if 'burtowa' in ob.name else (True,True,False)
for obszar in bpy.context.screen.areas:
    if obszar.type != 'VIEW_3D':
        continue
    widok = obszar.spaces.active
    widok.clip_start = .5
    widok.clip_end = 22000
    widok.region_3d.view_distance = 1280
    widok.region_3d.view_rotation = kamery['skos'].rotation_euler.to_quaternion()
    widok.region_3d.view_perspective = 'ORTHO'
    widok.overlay.show_extras = False
    widok.overlay.show_floor = False
    widok.overlay.show_axis_x = False
    widok.overlay.show_axis_y = False
    widok.overlay.show_cursor = False
    widok.overlay.show_ortho_grid = False
    widok.shading.color_type = 'MATERIAL'
    widok.shading.light = 'STUDIO'
    widok.shading.studio_light = 'paint.sl'
    widok.shading.show_cavity = True
    widok.shading.cavity_type = 'WORLD'
    widok.shading.curvature_ridge_factor = .55
    widok.shading.curvature_valley_factor = 1
if not opcje or 'zapis' in opcje:
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(NAZWA+'.blend')),compress=True)
gpu()
if 'test' in opcje:
    rysuj('poklad',1904,1071,6)
elif 'proba' in opcje:
    for nazwa in opcje[1:]:
        rysuj(nazwa,1568,1138 if nazwa=='od-przodu-10-stopni' else 882,8)
elif 'proby' in opcje:
    for nazwa in kamery:
        rysuj(nazwa,1456,819,6)
else:
    for nazwa in kamery:
        if not opcje or nazwa in opcje:
            if nazwa=='poklad':
                rysuj(nazwa,2720,1530,42)
            elif nazwa=='burta':
                rysuj(nazwa,2680,880,24)
            elif nazwa.startswith('od-przodu'):
                rysuj(nazwa,2240,1660 if nazwa.endswith('stopni') else 1550,24)
            else:
                rysuj(nazwa,2304,1296,24)
if not opcje or 'glb' in opcje:
    eksport()
