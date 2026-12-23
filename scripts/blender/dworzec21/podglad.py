# PODGLĄD SAMYCH MODUŁÓW dworca (bez miasta, lekka scena):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/dworzec21/podglad.py -- co=sciana kadr=lico szer=1280 probki=24
# Kadry i zestawy są w `ZESTAWY` / `KADRY` na dole. Wynik: .tmp/dworzec21/podglad/<nazwa>.png
import sys
import time
from pathlib import Path
import numpy as np
T0 = time.time()
sys.path.insert(0, str(Path(__file__).resolve().parent))
import scena
import bpy
from mathutils import Matrix, Vector
import baza
import materialy
from blokada import Blokada, LekkaPraca, wspolne_repo
import importlib

arg = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
WY = scena.TU.parents[2] / '.tmp/dworzec21/podglad'


def swiat():
    w = bpy.data.worlds.new('Świat'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .15, .24, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
    l = bpy.data.lights.new('Słońce', 'SUN'); l.energy = 3.4; l.angle = .02; l.color = (1, .95, .87); o = bpy.data.objects.new('Słońce', l); bpy.context.scene.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-Vector((-.62, -.52, .60))).to_track_quat('-Z', 'Y')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); swiat()
    kadry = importlib.import_module('kadry'); lista = kadry.ZESTAWY[arg.get('co', 'sciana')](arg); kol = bpy.context.scene.collection; wz = {}
    for nazwa, buf, strona, miejsca in lista:
        o = scena.obiekt(nazwa, buf, strona)
        for x, y, z, *k in miejsca: q = o.copy(); q.location = (x, y, z); q.rotation_euler = (0, 0, k[0] if k else 0); kol.objects.link(q)
        print(f'{nazwa}: {buf.trojkaty()} trójkątów × {len(miejsca)}', flush=True)
    oko, cel, fov = kadry.KADRY[arg.get('kadr', 'lico')]
    c = bpy.data.cameras.new('K'); o = bpy.data.objects.new('K', c); kol.objects.link(o); c.sensor_fit = 'VERTICAL'; c.angle = np.radians(fov); c.clip_start, c.clip_end = .3, 1e6
    o.location = oko; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(cel) - Vector(oko)).to_track_quat('-Z', 'Y'); sc = bpy.context.scene; sc.camera = o
    szer = int(arg.get('szer', 1280)); sc.render.resolution_x, sc.render.resolution_y = szer, round(szer * float(arg.get('prop', .5625))); sc.render.engine = 'CYCLES'; cy = sc.cycles
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    cy.device = 'GPU'; cy.samples = int(arg.get('probki', 32)); cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.time_limit = float(arg.get('limit', 25)); cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transparent_max_bounces = 5, 3, 2, 64; cy.sample_clamp_indirect = 3
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; WY.mkdir(parents=True, exist_ok=True); plik = WY / (arg.get('nazwa', f"{arg.get('co', 'sciana')}-{arg.get('kadr', 'lico')}") + '.png'); sc.render.filepath = str(plik)
    if arg.get('swiatla') != '0':
        for a in getattr(kadry, 'LAMPY', {}).get(arg.get('co', 'sciana'), lambda: [])(): pass
    with Blokada(): bpy.ops.render.render(write_still=True)
    print(f'zapisano {plik} po {time.time() - T0:.1f} s', flush=True)


with LekkaPraca(): main()
