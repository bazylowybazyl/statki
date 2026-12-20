"""Mars • eskadra. Uruchom w tle przez Blendera 5.2 z opcjami po --."""
import sys
from pathlib import Path
from math import radians
import bpy
from mathutils import Vector

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent)]
import stocznia
BOMBA = 'bombowiec' in sys.argv
SKALA = stocznia.SKALA = .04
SRODEK = stocznia.SRODEK = Vector((525 if BOMBA else 300,0,0))
from stocznia import kolekcja, paleta, model
import komora, silniki, skrzydla
ROOT = TU.parents[3]
OUT = ROOT / '.tmp/blender/eskadra-mars'
WZOR = ROOT / 'assets/mars/supercapital/supercapital-mars.blend'
TYP = 'bombowiec' if BOMBA else 'mysliwiec'
NAZWA = TYP+'-mars'
for folder in ('out','eksport'):
    (OUT/folder).mkdir(exist_ok=True,parents=True)
opcje = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
opcje = [TYP if x=='widok' else x for x in opcje if x not in ('mysliwiec','bombowiec')]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Mars  /  '+('B-06  /  Bombowiec' if BOMBA else 'F-21  /  Myśliwiec')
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
sc.render.filepath = '//out/'+TYP+'.png'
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


    for mat in paleta.values():
        for node in mat.node_tree.nodes:
            if node.type == 'BUMP':
                node.inputs['Strength'].default_value *= .33
    szyba = paleta['szklo'].node_tree.nodes.get('Principled BSDF')
    szyba.inputs['Base Color'].default_value = (.006,.024,.044,1)
    szyba.inputs['Metallic'].default_value = .46
    szyba.inputs['Roughness'].default_value = .145
    szyba.inputs['Coat Weight'].default_value = .51


def budowa():
    if BOMBA:
        import bombowiec, dzialko
        for modul in (bombowiec, silniki, skrzydla, komora, dzialko):
            modul.bombowiec()
    else:
        import mysliwiec
        mysliwiec.mysliwiec()
        silniki.mysliwiec()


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


def eksport(pelny=True):
    """GLB pełnego modelu (pelny) i trzy poziomy gry z brył (oddalenie.py)."""
    for m in paleta.values():
        nt = m.node_tree
        bs = nt.nodes.get('Principled BSDF')
        for pole in ('Base Color', 'Roughness', 'Normal'):
            for link in list(bs.inputs[pole].links):
                nt.links.remove(link)
    folder = OUT / 'eksport'
    if not pelny:
        import oddalenie
        oddalenie.eksport(folder,NAZWA)
        return
    wynik = bpy.ops.export_scene.gltf(
        filepath=str(folder/(NAZWA+'.glb')), export_format='GLB', use_active_scene=True,
        export_apply=True, export_animations=False, export_lights=False, export_cameras=False)
    if 'FINISHED' not in wynik:
        raise RuntimeError('Eksport z pełnej geometrii nie powiódł się')
    import oddalenie
    oddalenie.eksport(folder,NAZWA)


def przeguby():
    if not BOMBA:
        return
    sc.frame_end = 40
    sc.objects['Wieża grzbietowa'].lock_rotation = (True,True,False)
    for nazwa,kat in komora.OTWARCIE.items():
        ob = sc.objects[nazwa]
        ob.lock_rotation = (False,True,True)
        for t,k in ((1,0),(40,kat)):
            ob.rotation_euler.x = k
            ob.keyframe_insert(data_path='rotation_euler',index=0,frame=t)
    sc.timeline_markers.new('Komora zamknięta',frame=1)
    sc.timeline_markers.new('Komora otwarta',frame=40)
    sc.frame_set(1)


def main():
    barwy()
    budowa()
    if opcje == ['lod']:
        # Same poziomy gry (scripts/mysliwce-mars-gry.mjs): bez scen, ujęć i pełnego GLB.
        eksport(pelny=False)
        return
    model()
    przeguby()
    x = SRODEK.x
    kamery.update({
        TYP: kamera('01 • '+sc.name,(.58,-.88,.68),1300 if BOMBA else 729,
                    (455,0,48) if BOMBA else (263,-5,51),x*6.2),
        TYP+'-rufa': kamera('02 • Napęd',(-1,-.77,.5),x*2.17,
                            (327,79,-19) if BOMBA else (174,52,-9),x*4.8),
        TYP+'-przod': kamera('03 • Nos',(1,-.012,.186),x*1.98,(x,0,8 if BOMBA else 24),x*4.4),
        TYP+'-plan': kamera('04 • Rzut',(0,0,1),x*2.36,(x,0,0)),
        TYP+'-spod': kamera('05 • Spód',(.61,-.95,-.74),x*(2.8 if BOMBA else 2.44),
                            (x*.92,0,-12) if BOMBA else (262,-4,-27),x*6),
    })
    if BOMBA:
        kamery['komora'] = kamera('06 • Komora / klatka 40',(.046,-.205,-1),604,(471,0,-75),1900)
    sc.camera = kamery[TYP]
    sc.render.resolution_x,sc.render.resolution_y = 2304,1536
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        widok = area.spaces.active
        widok.clip_start = .02
        widok.clip_end = 11000
        widok.region_3d.view_distance = 34 if BOMBA else 19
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
        if not opcje or nazwa in opcje or ('proba' in opcje and len(opcje)==1):
            if nazwa == 'komora':
                sc.frame_set(40)
            if nazwa.endswith('plan'):
                wymiar = (1216,1080,6) if proba else (2160,1920,24)
            elif nazwa.endswith('przod'):
                wymiar = (1260,630,6) if proba else (2160,1080,24)
            else:
                wymiar = (1260,840,6) if proba else (2400,1600,32)
            rysuj(nazwa,*wymiar)
            sc.frame_set(1)
    if not opcje or 'glb' in opcje:
        eksport()


kamery = {}
if __name__ == '__main__':
    main()
