"""Blender 5.2 w tle. Poglądowe zdjęcie płyt z gotowego GLB, bez symulacji walki."""
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from uklad import CEL, PRACA, czytaj

bpy.ops.wm.read_factory_settings(use_empty=True)
d = czytaj(CEL/'plyty.json')
bpy.ops.import_scene.gltf(filepath=str(CEL/d['plik']))
scena = bpy.context.scene
obiekty = {o['nazwa']:o for o in d['obiekty']}
siatki = {o.name:o for o in scena.objects if o.type=='MESH'}
assert set(siatki) == set(obiekty)
# W grze konstrukcją są widoczne belki profilu rzadkiego, a nie stara siatka kratownicy.
sz = czytaj(CEL/'rzadki/szkielet-fizyka.json')
bm = bmesh.new()
for b in sz['belki'][:sz['liczbaBelekModelu']]:
    a, c = [Vector(sz['wezly'][b[k]]) for k in ('a','b')]
    kier = (c-a).normalized()
    u = kier.orthogonal().normalized()
    v = kier.cross(u)
    u *= b['przekroj']['w']*.5
    v *= b['przekroj']['h']*.5
    rogi = [bm.verts.new(p+u*i+v*j) for p in (a,c) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        bm.faces.new([rogi[i] for i in f])
me = bpy.data.meshes.new('Wręgi')
bm.to_mesh(me)
bm.free()
belki = bpy.data.objects.new('Wręgi',me)
scena.collection.objects.link(belki)
stal = bpy.data.materials.new('Stal wręg')
bsdf = stal.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (.085,.097,.12,1.)
bsdf.inputs['Metallic'].default_value = .54
bsdf.inputs['Roughness'].default_value = .48
me.materials.append(stal)
scena.render.engine = 'CYCLES'
scena.cycles.samples = 12
scena.cycles.max_bounces = 3
scena.cycles.use_denoising = True
scena.render.resolution_percentage = 100
scena.render.image_settings.file_format = 'PNG'
scena.world = bpy.data.worlds.new('Studio')
if scena.world.node_tree is None:
    scena.world.use_nodes = True
drzewo = scena.world.node_tree
tlo = drzewo.nodes.get('Background')
tlo.inputs[0].default_value = (.58,.7,.95,1)
miks = drzewo.nodes.new('ShaderNodeMixShader')
drzewo.links.new(drzewo.nodes.new('ShaderNodeLightPath').outputs[0], miks.inputs[0])
drzewo.links.new(tlo.outputs[0],miks.inputs[1])
ciemne = drzewo.nodes.new('ShaderNodeBackground')
ciemne.inputs[0].default_value = (.008,.013,.024,1)
drzewo.links.new(ciemne.outputs[0],miks.inputs[2])
drzewo.links.new(miks.outputs[0],drzewo.nodes.get('World Output').inputs[0])
scena.view_settings.look = 'AgX - Medium High Contrast'
bpy.ops.object.camera_add()
kamera = scena.camera = bpy.context.object
kamera.data.type = 'ORTHO'
kamera.data.clip_end = 3000


def swiatlo(kierunek, energia, kolor):
    bpy.ops.object.light_add(type='SUN')
    l = bpy.context.object
    l.data.energy = energia
    l.data.color = kolor
    l.data.angle = .13
    l.rotation_euler = (-Vector(kierunek)).to_track_quat('-Z','Y').to_euler()


swiatlo((.65,-.4,1),3.7,(1,.85,.66))
swiatlo((-.65,.4,.18),2.3,(.65,.8,1))
swiatlo((.16,.85,-.8),2.8,(1,.88,.71))
bpy.ops.object.light_add(type='AREA')
soft = bpy.context.object
soft.data.shape = 'DISK'


def render(nazwa, srodek, oko, szer, px, py, dziura=None, os=2, detal=None):
    if nazwa not in kadry:
        return
    scena.render.resolution_x = px
    scena.render.resolution_y = py
    kamera.data.ortho_scale = szer
    v = Vector(oko).normalized()
    kamera.location = Vector(srodek) + v*1150
    kamera.rotation_euler = (-v).to_track_quat('-Z','Y').to_euler()
    soft.location = Vector(srodek) + v*szer*.6
    soft.rotation_euler = kamera.rotation_euler
    soft.data.size = szer*.36
    soft.data.energy = szer**2 * 1.4
    belki.hide_render = detal is not None
    for n,ob in siatki.items():
        info = obiekty[n]
        c = info['srodek']
        if info['klasa']=='kratownica':
            ob.hide_render = True
        elif detal:
            ob.hide_render = n!=detal
        elif wnetrze and dziura:
            # Zdejmujemy całe płyty i grodzie na drodze do modułu.
            b = info['pudlo']
            blisko = all(b['min'][j] < srodek[j]+dziura[j] and b['max'][j] > srodek[j]-dziura[j] for j in (0,1))
            strona = (c[2]-srodek[2])*oko[2] > -2
            ob.hide_render = info['klasa']!='modul' and blisko and strona
        elif wnetrze:
            ob.hide_render = info['klasa'] not in ('modul','silnik')
        elif dziura:
            q = sum(((c[j]-srodek[j])/dziura[j])**2 for j in range(3))
            ob.hide_render = info['klasa']!='grodz' and q < 1 and (c[os]-srodek[os])*oko[os]>-.01
        else:
            ob.hide_render = info['klasa'] not in ('grodz','modul','silnik','rdzen','system','rury')
    scena.render.filepath = str(katalog/(nazwa+'.png'))
    bpy.ops.render.render(write_still=True)


kadry = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['bez-poszycia','wyrwa-dziob','wyrwa-burta','wyrwa-dno','przekroj']
wnetrze = 'moduly' in kadry
katalog = PRACA/'moduly' if wnetrze else PRACA
katalog.mkdir(exist_ok=True)
if wnetrze:
    ujecia = [
        ('reaktor',1,(.22,-.28,-1),105,(32,37)),
        ('kondensator',1,(.38,.26,1),104,(27,26)),
        ('paliwo',3,(.29,-.48,1),117,(28,28)),
        ('tempest',3,(.078,-.23,1),83,(23,22)),
        ('rakiety',1,(.24,-.21,1),80,(24,23)),
        ('tunel',3,(-.08,.32,-1),105,(32,19)),
    ]
    if len(kadry)==1:
        kadry += ['bez-poszycia','przekroj']+[p+u[0] for u in ujecia for p in ('wyrwa-','detal-')]
    for rodzaj,nr,kier,szer,otwor in ujecia:
        n = f'czesc__modul-{rodzaj}-{nr:03d}'
        c = obiekty[n]['srodek']
        render('wyrwa-'+rodzaj,c,kier,szer,1280,832,otwor)
        render('detal-'+rodzaj,c,(.62,-1,1.45 if rodzaj in ('rakiety','tempest') else .76),szer*.68,960,648,detal=n)
    render('bez-poszycia',(0,0,0),(.08,-.35,1),683,1920,1200)
else:
    render('bez-poszycia',(0,0,0),(.22,-.52,.93),802,1800,1110)
render('wyrwa-dziob',(147,87,14),(-.39,.36,.95),170,1350,880,(63,54,96))
render('wyrwa-burta',(-48,161,0),(-.06,1,.015),132,1350,830,(61,60,55),1)
render('wyrwa-dno',(-65,-50,-15),(.39,-.2,-1),172,1350,900,(72,57,104))
if 'przekroj' in kadry:
    # Skośny przekrój, od prawej burty do osi pokładu.
    belki.hide_render = False
    z,skos = (13,.026) if wnetrze else (28,.115)
    siatki['Wręgi'] = belki
    obiekty['Wręgi'] = dict(klasa='belki', pudlo=dict(min=[-400,-300,-150],max=[400,300,150]))
    for n,ob in siatki.items():
        box = obiekty[n]['pudlo']
        def strona(p):
            return z+skos*p[1]-p[2]
        dol = strona([0,box['min'][1],box['max'][2]])
        gora = strona([0,box['max'][1],box['min'][2]])
        if dol < 0 < gora:
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],
                plane_co=ob.matrix_world.inverted() @ Vector((0,0,z)),
                plane_no=ob.matrix_world.to_3x3().transposed() @ Vector((0,skos,-1)),clear_inner=True)
            bm.to_mesh(ob.data)
            bm.free()
        ob.hide_render = gora <= 0 or obiekty[n]['klasa']=='kratownica'
    scena.render.resolution_x,scena.render.resolution_y = 1920,1140
    v = Vector((-.14,-.6,.93)).normalized()
    kamera.location = Vector((0,0,4))+v*1200
    kamera.data.ortho_scale = 698
    kamera.rotation_euler = (-v).to_track_quat('-Z','Y').to_euler()
    soft.location = (0,-240,300)
    soft.rotation_euler = kamera.rotation_euler
    soft.data.size = 390
    soft.data.energy = 320000
    scena.render.filepath = str(katalog/'przekroj.png')
    bpy.ops.render.render(write_still=True)
