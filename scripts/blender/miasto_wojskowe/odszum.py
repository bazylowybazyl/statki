# ODSZUMIANIE I TON: surowy obraz z render.py (kolor, albedo, normalne) → PNG z poświatą i krzywą barw gry. Osobny proces, żeby nie trzymać sceny w pamięci.
#   blender -b -t 6 --factory-startup --python scripts/blender/miasto_wojskowe/odszum.py -- <plik.exr> <plik.png> [ekspozycja=1.0] [poświata=0.15]
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import bpy
import warsztat_m                                                  # noqa: F401
import obraz

we, wy, *r = sys.argv[sys.argv.index('--') + 1:]; eksp, posw = (float(x) for x in (r + ['1.0', '0.15'][len(r):]))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; im = bpy.data.images.load(we); nag = open(we, 'rb').read(8192); i = nag.index(b'dataWindow\0box2i\0') + 21; x0, y0, x1, y1 = np.frombuffer(nag[i:i + 16], '<i4'); w, h = int(x1 - x0 + 1), int(y1 - y0 + 1)      # obraz z warstwami nie podaje swojej wielkości
g = bpy.data.node_groups.new('odszum', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); n = g.nodes.new('CompositorNodeImage'); n.image = im; d = g.nodes.new('CompositorNodeDenoise'); o = g.nodes.new('NodeGroupOutput'); wyj = {q.name: q for q in n.outputs}
wez = lambda *k: next((q for a, q in wyj.items() if all(x.lower() in a.lower() for x in k)), None)
g.links.new(wez('noisy') or wez('combined') or wez('image'), d.inputs['Image']); g.links.new(wez('denoising', 'albedo'), d.inputs['Albedo']); g.links.new(wez('denoising', 'normal'), d.inputs['Normal']); g.links.new(d.outputs[0], o.inputs[0])
sc.compositing_node_group = g; sc.render.use_compositing = True; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Raw'; c = bpy.data.objects.new('k', bpy.data.cameras.new('k')); sc.collection.objects.link(c); sc.camera = c; sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.device = 'CPU'
f = sc.render.image_settings; f.media_type = 'IMAGE'; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; tmp = str(Path(we).with_suffix('')) + '-czysty.exr'; sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
q = bpy.data.images.load(tmp); q.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * w * h, np.float32); q.pixels.foreach_get(px); b = obraz.gotowy(px.reshape(h, w, 4)[..., :3], eksp, posw); out = bpy.data.images.new('w', w, h, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(h, w, 4)[..., :3] = b; out.pixels.foreach_set(px); out.filepath_raw = wy; out.file_format = 'PNG'; out.save(); Path(tmp).unlink(); print('ODSZUM', wy, w, h, flush=True)
