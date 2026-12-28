"""Karty wezwań pod G. Dwanaście kursów co 30° w .tmp/sylwetki-wezwan/.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/sylwetki_wezwan.py
Po -- można podać klucze wybranych modeli lub numer kursu i modele, np. -- 1 fregata-tn bellator.
Źródła TN przygotowują z opcją „zapis” skrypty pancernik_tn/scena.py, niszczyciel_tn/ns_scena.py
i fregata_tn/scena.py. Modele Złomiarzy przygotowuje node scripts/zlomiarze-podglad.mjs.
"""
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '.tmp' / 'sylwetki-wezwan'
OUT.mkdir(parents=True, exist_ok=True)
ZLOMIARZE = ('bellator', 'hasta', 'custos')
TERRA_NOVA = {'pancernik-tn': 'pancernik-tn-nowy', 'niszczyciel-tn': 'niszczyciel-tn-nowy', 'fregata-tn': 'fregata-tn-nowa'}


def rysuj(klucz, kursy):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    if klucz in ZLOMIARZE:
        bpy.ops.import_scene.gltf(filepath=str(ROOT / '.tmp/zlomiarze' / (klucz + '.glb')))
    else:
        nazwa = TERRA_NOVA[klucz]
        with bpy.data.libraries.load(str(ROOT / '.tmp/blender' / nazwa / (nazwa + '.blend')), link=False) as (z, do):
            do.collections = [n for n in z.collections if not n.startswith('Studio')]
        for c in do.collections:
            if c:
                sc.collection.children.link(c)
    for o in sc.objects:
        if o.name.startswith('Struga'):
            o.hide_render = True
    bpy.context.view_layer.update()
    rog = [o.matrix_world @ Vector(c) for o in sc.objects if o.type == 'MESH' and not o.hide_render for c in o.bound_box]
    lo = Vector([min(p[i] for p in rog) for i in range(3)])
    hi = Vector([max(p[i] for p in rog) for i in range(3)])
    srodek = (lo + hi) / 2
    obrot = bpy.data.objects.new('Obrót okrętu', None)
    sc.collection.objects.link(obrot)
    for o in list(sc.objects):
        if o != obrot and o.parent is None:
            o.parent = obrot

    sc.world = bpy.data.worlds.new('Otoczenie')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.58, .69, .86, 1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = .82

    def slonce(energia, kierunek, barwa):
        d = bpy.data.lights.new('Słońce', 'SUN')
        d.energy = energia
        d.angle = radians(5)
        d.color = barwa
        o = bpy.data.objects.new('Słońce', d)
        o.rotation_euler = Vector(kierunek).to_track_quat('Z', 'Y').to_euler()
        sc.collection.objects.link(o)

    slonce(5.2, (.62, -.75, 1), (1, .95, .88))
    slonce(3, (-.7, .8, .26), (.61, .8, 1))
    cam = bpy.data.cameras.new('Kamera')
    sc.camera = bpy.data.objects.new('Kamera', cam)
    sc.collection.objects.link(sc.camera)
    cam.clip_end = 60000
    cam.type = 'ORTHO'
    cam.ortho_scale = round(1.12 * (hi.x - lo.x))
    print('KADR', klucz, cam.ortho_scale, flush=True)  # Szerokość kadru do src/gra/wezwania/sylwetki.js
    sc.camera.location = Vector((0, -0.7660444, .6427876)) * 12000
    sc.camera.rotation_euler = (radians(50), 0, 0)
    sc.render.resolution_x = 640
    sc.render.resolution_y = 480
    sc.render.resolution_percentage = 100
    sc.render.engine = 'CYCLES'
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 5
    sc.cycles.samples = 8
    sc.cycles.max_bounces = 3
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.render.use_persistent_data = True
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'WEBP'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.quality = 90
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    for i in kursy:
        obrot.matrix_world = Matrix.Rotation(radians(i * 30), 4, 'Z') @ Matrix.Translation(-srodek)
        sc.render.filepath = str(OUT / f'{klucz}-{i:02}.webp')
        bpy.ops.render.render(write_still=True)


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
kursy = [int(args.pop(0))] if args and args[0].isdigit() else range(12)
for klucz in args or [*TERRA_NOVA, *ZLOMIARZE]:
    rysuj(klucz, kursy)
