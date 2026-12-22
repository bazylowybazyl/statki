# Podgląd nośnika z GLB: blender -b --factory-startup --python scripts/blender/propaganda/podglad.py -- <plik.glb> <obiekt> <katalog> "az,el,odległość,wysokość celu[,x]" …
import bpy, sys, math
from pathlib import Path
sys.path[:0] = ['C:/Users/Szymon/Documents/GitHub/statki/scripts/blender/tor21/wspolne']
from blokada import Blokada
a = sys.argv[sys.argv.index('--') + 1:]; plik, nazwa, kat, ujecia = a[0], a[1], Path(a[2]).resolve(), a[3:]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=str(Path(plik).resolve()))
for o in list(bpy.data.objects):
    if o.name != nazwa: bpy.data.objects.remove(o)
o = bpy.data.objects[nazwa]; o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, 0); o.scale = (.01,) * 3
# importer zakłada oś Y w górę, a plik gry ma Z w górę: siatka wraca do osi pliku
from mathutils import Matrix
o.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X')); o.matrix_world = Matrix.Scale(.01, 4)
m = bpy.data.materials.new('kod'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; k = n.nodes.new('ShaderNodeVertexColor'); k.layer_name = o.data.color_attributes[0].name
n.links.new(k.outputs[0], b.inputs['Base Color']); n.links.new(k.outputs[0], b.inputs['Emission Color']); g = n.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .55
s = n.nodes.new('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = 2.2; n.links.new(k.outputs[1], g.inputs[0]); n.links.new(g.outputs[0], s.inputs[0]); n.links.new(s.outputs[0], b.inputs['Emission Strength'])
b.inputs['Metallic'].default_value = .25; b.inputs['Roughness'].default_value = .38; o.data.materials.clear(); o.data.materials.append(m)
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.render.resolution_x, sc.render.resolution_y = 1000, 1000
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .2, .27, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.4; l.angle = .02; so = bpy.data.objects.new('s', l); so.rotation_euler = (.9, .15, .75); sc.collection.objects.link(so)
c = bpy.data.cameras.new('c'); c.lens = 50; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co; c.clip_end = 1000
from mathutils import Vector
with Blokada():
    for i, u in enumerate(ujecia):
        q = [float(x) for x in u.split(',')]; az, el, d, h = q[:4]; x = q[4] if len(q) > 4 else 0
        cel = Vector((x, 0, h)) * .01; k = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))
        co.location = cel + k * d * .01; co.rotation_euler = (cel - co.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = str(kat / f'{nazwa}-{i}.png'); bpy.ops.render.render(write_still=True)
