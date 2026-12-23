# Atlas z gry w jednej siatce (raz): blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/atlas.py
# 2148 części z assets/statki-szkielet/atlas/atlas-plyty.glb łączy z zachowaniem materiałów pliku; wymiary i osie sprawdza.
import sys
from pathlib import Path
import numpy as np
import bpy
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import baza
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(baza.REPO / 'assets/statki-szkielet/atlas/atlas-plyty.glb'))
ob = [o for o in bpy.data.objects if o.type == 'MESH']
print('czesci', len(ob), 'atrybuty', [a.name + ':' + a.data_type for a in ob[0].data.attributes])
for o in ob: o.select_set(True)
bpy.context.view_layer.objects.active = ob[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active; o.name = o.data.name = 'Atlas'
for m in o.data.materials:
    m.cycles.emission_sampling = 'NONE'
v = np.empty(3 * len(o.data.vertices), np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
lo, hi = v.min(0), v.max(0); print('wymiary', hi - lo, lo, hi, 'trojkaty', sum(len(p.vertices) - 2 for p in o.data.polygons))
assert abs(hi - lo - np.array([1698, 594, 376])).max() < 2, 'Atlas ma złe wymiary'
for m in o.data.materials:
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    print(m.name, [round(x, 3) for x in b.inputs['Base Color'].default_value], 'met', round(b.inputs['Metallic'].default_value, 2), 'szorst', round(b.inputs['Roughness'].default_value, 2),
          'em', [round(x, 2) for x in b.inputs['Emission Color'].default_value], b.inputs['Emission Strength'].default_value, [l.from_node.type for l in m.node_tree.links][:6])
bpy.data.libraries.write(str(baza.DANE / 'atlas.blend'), {o}, fake_user=True, compress=True)
