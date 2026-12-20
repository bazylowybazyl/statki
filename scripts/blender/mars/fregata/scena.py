"""Mars • fregata. Uruchom w tle przez Blendera 5.2 z opcjami po --."""
import sys
from pathlib import Path
from math import radians
import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent)]
import stocznia
SKALA = stocznia.SKALA = 160 / 1200
SRODEK = stocznia.SRODEK = Vector((600,0,0))

import kadlub_ff, burty_ff, wnetrze_ff, bron_ff, naped_ff, kabina_ff, kil_ff, wyrzutnie_ff
from stocznia import kolekcja, paleta, model, mocowania
ROOT = TU.parents[3]
OUT = ROOT / '.tmp/blender/fregata-mars'
WZOR = ROOT / 'assets/mars/supercapital/supercapital-mars.blend'
NAZWA = 'fregata-mars'
for folder in ('out','eksport'):
    (OUT/folder).mkdir(exist_ok=True,parents=True)
opcje = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Mars  /  Fregata'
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
    for modul in (kadlub_ff, burty_ff, kil_ff, naped_ff, kabina_ff, wyrzutnie_ff, bron_ff, wnetrze_ff):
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
    import lod_ff
    lod_ff.eksport(folder)


def porownanie(proba):
    # Większe okręty zachowują własną skalę. Do sceny trafiają dopiero po zapisie.
    duze = []
    mars = ROOT / 'assets/mars'
    for nazwa,y in (('niszczyciel',147),('pancernik',438),('supercapital',1006)):
        plik = mars / nazwa / (nazwa+'-mars.blend')
        with bpy.data.libraries.load(str(plik),link=False) as (src,dst):
            dst.objects = [n for n in src.objects if not n[:2].isdigit()]
        for ob in dst.objects:
            if ob.type=='MESH':
                duze.append(ob)
                sc.collection.objects.link(ob)
                ob.location.y += y
                if nazwa=='niszczyciel':
                    ob.location.x -= 133
        if nazwa=='niszczyciel':
            if not opcje or 'eskorta' in opcje:
                kamery['eskorta'] = kamera('Eskorta',(.45,-.81,.74),424/SKALA,
                                            (600-90/SKALA,85/SKALA,35),1330/SKALA)
                rysuj('eskorta',*((1260,840,6) if proba else (2832,1888,28)))
            for ob in duze:
                ob.location.x += 133
            if opcje and 'skala' not in opcje:
                break
    if not opcje or 'skala' in opcje:
        kamery['skala'] = kamera('Porównanie',(0,-.52,1),1790/SKALA,(600,657/SKALA,0))
        rysuj('skala',*((1240,996,5) if proba else (2800,2250,24)))
    for ob in duze:
        sc.collection.objects.unlink(ob)


def main():
    barwy()
    budowa()
    model()
    kamery.update({
        'poklad': kamera('01 • Mars | Fregata',(.454,-.826,.661),1345,(581,0,19),4240),
        'rufa': kamera('02 • Rufa',(-1,-.95,.57),1190,(438,19,-28),1940),
        'dziob': kamera('03 • Dziób',(1.07,-.71,.56),1190,(674,-15,28),2110),
        'burta': kamera('04 • Profil',(0,-1,.008),1390,(600,0,51)),
        'przod': kamera('05 • Od dziobu',(1,0,.098),882,(600,0,61)),
        'plan': kamera('06 • Z góry',(0,0,1),1335,(600,0,0)),
        'spod': kamera('07 • Stępka',(.46,-.82,-.68),1380,(566,0,1),3450),
        'mostek': kamera('08 • Sterówka',(.53,-.85,.56),594,(463,0,115),1550),
        'dziala': kamera('09 • Bateria',(.56,-.92,.67),713,(762,0,60),1970),
        'kaseta': kamera('10 • Wyrzutnia',(.81,-.98,.63),816,(656,-136,12),1490),
        'dysze': kamera('11 • Napęd',(-1,-.21,.19),815,(132,-29,67),1400)
    })
    sc.camera = kamery['poklad']
    sc.render.resolution_x,sc.render.resolution_y = 2720,1530
    for ob in sc.objects:
        if ob.name in bron_ff.OSIE:
            r = bron_ff.OSIE[ob.name]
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
        widok.region_3d.view_distance = 125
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
    if not opcje or 'skala' in opcje or 'eskorta' in opcje:
        porownanie(proba)
    if not opcje or 'glb' in opcje:
        eksport()


kamery = {}
if __name__ == '__main__':
    main()
