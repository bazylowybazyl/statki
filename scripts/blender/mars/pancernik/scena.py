"""Mars • pancernik. Uruchom w tle przez Blendera 5.2 z opcjami po --."""
import sys
from pathlib import Path
from math import radians
import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent)]
import stocznia
SKALA = stocznia.SKALA = 700 / 2400
SRODEK = stocznia.SRODEK = Vector((1200,0,0))

import pancerz, silniki, ostrogi, pomost, cytadela, brzuch, oddalenie, baterie, burty
from stocznia import kolekcja, paleta, model, mocowania
ROOT = TU.parents[3]
OUT = ROOT / '.tmp/blender/pancernik-mars'
WZOR = ROOT / 'assets/mars/supercapital/supercapital-mars.blend'
NAZWA = 'pancernik-mars'
for folder in ('out','eksport'):
    (OUT/folder).mkdir(exist_ok=True,parents=True)
opcje = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Mars  /  Pancernik'
studio = kolekcja('Studio • Kamery i oświetlenie')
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
sc.render.filepath = '//out/poklad.png'
bpy.context.preferences.filepaths.save_version = 0


def barwy():
    # Wczytaj lokalne kopie materiałów floty, bez zależności w gotowym BLEND.
    with bpy.data.libraries.load(str(WZOR),link=False) as (src,dst):
        dst.materials = [n for n in src.materials if n.startswith('Mars • ')]
        dst.worlds = [n for n in src.worlds if n.startswith('Orbita')]
        dst.objects = ['Słońce','Kontur','Odblask']
    sc.world = dst.worlds[0].copy()
    bpy.data.worlds.remove(dst.worlds[0])
    sc.world.name = 'Orbita • światło odbite'
    for ob in dst.objects:
        zrodlo = ob.data
        ob.data = zrodlo.copy()
        bpy.data.lights.remove(zrodlo)
        ob.data.name = ob.name
        studio.objects.link(ob)
        if ob.name=='Słońce':
            ob.rotation_euler = Vector((.64,.27,1.22)).to_track_quat('Z','Y').to_euler()
            ob.data.energy = 3.85
            ob.data.angle = radians(6)
    for zrodlo in dst.materials:
        nazwa = zrodlo.name
        m = zrodlo.copy()
        bpy.data.materials.remove(zrodlo)
        m.name = nazwa
        paleta[nazwa.removeprefix('Mars • ')] = m
    okno = paleta['bialy'].copy()
    okno.name = 'Mars • okno'
    okno.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value = 1.65
    paleta['okno'] = okno


def budowa():
    for s,k in pancerz.BURTY:
        pancerz.okrycie(s,k)
    for modul in (cytadela,pomost,brzuch,silniki,ostrogi,burty,baterie):
        modul.zbuduj()
    mocowania()


def kamera(nazwa,kierunek,szerokosc,cel,d=0):
    ob = bpy.data.objects.new(nazwa,bpy.data.cameras.new(nazwa))
    studio.objects.link(ob)
    kam = ob.data
    kam.clip_end = 20000
    kam.clip_start = .2
    v = Vector(kierunek).normalized()
    ob.location = SKALA*(Vector(cel)-SRODEK+(d or 5000)*v)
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


def rysuj(nazwa, szer, wys, n):
    sc.camera = kamery[nazwa]
    sc.render.resolution_x = szer
    sc.render.resolution_y = wys
    sc.cycles.samples = n
    sc.render.filepath = str(OUT / 'out' / (nazwa + '.png'))
    bpy.ops.render.render(write_still=True)


def eksport():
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
    oddalenie.eksport(folder)


def porownanie(proba):
    # Tymczasowa scena porównawcza po zapisie pancernika. Bez zmiany skali.
    with bpy.data.libraries.load(str(WZOR),link=False) as (src,dst):
        dst.objects = [n for n in src.objects if n not in ('Słońce','Kontur','Odblask')
                       and not n[:2].isdigit()]
    porownywane = [ob for ob in dst.objects if ob.type=='MESH']
    for ob in porownywane:
        sc.collection.objects.link(ob)
        ob.location.y += 595
    kamery['skala'] = kamera('Porównanie',(0,-.55,1),1800/SKALA,(1200,348/SKALA,15))
    rysuj('skala',*((1260,774,6) if proba else (2520,1548,24)))
    for ob in porownywane:
        sc.collection.objects.unlink(ob)


def main():
    barwy()
    budowa()
    model()
    kamery.update({
        'poklad': kamera('01 • Kadr konceptu',(.439,-.715,.546),2750,(1190,0,-1),14000),
        'rufa': kamera('02 • Rufa',(-1,-.98,.65),2730,(1020,0,-12),3650),
        'dziob': kamera('03 • Dziób',(1.26,-.77,.57),2380,(1380,0,-35),3610),
        'burta': kamera('04 • Profil',(0,-1,.012),2810,(1250,0,88)),
        'przod': kamera('05 • Od dziobu',(1,0,.148),1585,(1250,0,109)),
        'plan': kamera('06 • Z góry',(0,0,1),2740,(1240,0,0)),
        'spod': kamera('07 • Stępka',(.55,-.84,-.9),2820,(1197,0,-26),6500),
        'mostek': kamera('08 • Mostek',(.65,-1,.61),993,(786,0,199),2280),
        'dziala': kamera('09 • Rów artyleryjski',(.5,-1,1.05),1410,(1512,0,66),3180),
        'gondola': kamera('10 • Gondola',(.96,-1,.64),1125,(471,-383,38),1970),
        'dysze': kamera('11 • Napęd',(-1,-.12,.17),1580,(242,0,78),1730)
    })
    sc.camera = kamery['poklad']
    sc.render.resolution_x,sc.render.resolution_y = 2720,1530
    for ob in sc.objects:
        if ob.name in baterie.OSIE:
            r = baterie.OSIE[ob.name]
            ob.data.transform(r.transposed().to_4x4())
            ob.rotation_mode = 'ZXY'
            ob.rotation_euler = r.to_euler('ZXY')
        if ob.name.startswith(('Bateria ','Obrona ')):
            ob.lock_rotation = (True,True,False)
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        widok = area.spaces.active
        widok.clip_start = .1
        widok.clip_end = 11000
        widok.region_3d.view_distance = 566
        widok.region_3d.view_rotation = sc.camera.rotation_euler.to_quaternion()
        widok.region_3d.view_perspective = 'ORTHO'
        for nazwa in ('show_extras','show_floor','show_axis_x','show_axis_y','show_cursor','show_ortho_grid'):
            setattr(widok.overlay,nazwa,False)
        widok.shading.color_type = 'MATERIAL'
        widok.shading.light = 'STUDIO'
        widok.shading.studio_light = 'paint.sl'
        widok.shading.show_cavity = True
        widok.shading.cavity_type = 'WORLD'
    if not opcje or 'zapis' in opcje:
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(NAZWA+'.blend')),compress=True)
    gpu()
    proba = 'proba' in opcje
    for nazwa in kamery:
        if not opcje or nazwa in opcje:
            if proba:
                rysuj(nazwa,1632,918 if nazwa!='burta' else 540,7)
            elif nazwa=='poklad':
                rysuj(nazwa,2720,1530,42)
            elif nazwa=='burta':
                rysuj(nazwa,2810,912,24)
            else:
                rysuj(nazwa,2304,1296,24)
    if not opcje or 'skala' in opcje:
        porownanie(proba)
    if not opcje or 'glb' in opcje:
        eksport()


kamery = {}
if __name__ == '__main__':
    main()
