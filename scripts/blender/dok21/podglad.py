# PODGLĄD ZESTAWU DOKU: części złożone tak, jak pracują przy okręcie, na procesorze (kart nie rusza). Woła go `zestaw.py --podglad katalog`.
import bpy, math
from mathutils import Vector, Matrix
from pathlib import Path

def render(g, kat, obs):
    W = {o.name: o for o in obs}; kol = bpy.context.scene.collection; Path(kat).mkdir(parents=True, exist_ok=True)
    m = bpy.data.materials.new('dok'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']
    a = n.new('ShaderNodeVertexColor'); a.layer_name = 'Metal'; l.new(a.outputs['Color'], b.inputs['Base Color']); l.new(a.outputs['Color'], b.inputs['Emission Color'])
    k = n.new('ShaderNodeMath'); k.operation = 'GREATER_THAN'; k.inputs[1].default_value = .55; l.new(a.outputs['Alpha'], k.inputs[0]); e = n.new('ShaderNodeMath'); e.operation = 'MULTIPLY'; e.inputs[1].default_value = 3.2; l.new(k.outputs[0], e.inputs[0]); l.new(e.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Metallic'].default_value = .42; b.inputs['Roughness'].default_value = .42
    for o in obs: o.data.materials.clear(); o.data.materials.append(m); o.hide_render = True
    def daj(nazwa, M):
        o = bpy.data.objects.new(nazwa, W[nazwa].data); o.matrix_world = M; kol.objects.link(o); return o
    T, Ry, Rx, Rz = lambda x, y, z: Matrix.Translation((x, y, z)), lambda a: Matrix.Rotation(a, 4, 'Y'), lambda a: Matrix.Rotation(a, 4, 'X'), lambda a: Matrix.Rotation(a, 4, 'Z')
    def wysiegnik(y, dl):
        daj('wozek', T(0, y, 0)); s = (dl - 120) / 4; x = 120
        for i in range(4): daj(f'tuba{i}', T(x - 300 + s if i else x - 300 + s, y, 0)); x += s
        return x
    for i in range(3): daj('szyna', T(0, (i - 1) * 585, 0))
    x = wysiegnik(-330, 820); daj('glowica', T(x, -330, 0)); daj('lapa', T(x + 100, -330, 34)); daj('lapa', T(x + 100, -330, -34) @ Rx(math.pi))
    def robot(y, dl, yaw, p, q, w, tool):
        x = wysiegnik(y, dl); daj('bark', T(x, y, 0)); M = T(x + 62, y, 62) @ Rz(yaw) @ Ry(p); daj('ramie1', M); M = M @ T(250, 0, 0) @ Ry(q); daj('ramie2', M); M = M @ T(230, 0, 0) @ Ry(w); daj('nadgarstek', M); daj(tool, M @ T(51, 0, 0))
    robot(40, 560, -.25, -.9, 1.15, .5, 'palnik'); robot(380, 600, .2, -.7, 1.0, .1, 'zlacze')
    # zastępczy kadłub
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1200, 0, 0)); h = bpy.context.object; h.scale = (560, 1500, 60); q = bpy.data.materials.new('kadlub'); q.use_nodes = True; q.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.05, .055, .065, 1); q.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .6; h.data.materials.append(q)
    for i in range(5): daj('dron', T(560 + 70 * i, -120 + 50 * i, 190 + 12 * (i % 3)) @ Rz(.4 * i))
    daj('barka', T(760, 520, 150) @ Rz(math.pi / 2)); [daj('loze', T(760 + s * 30, 520 + 62 * (i - 1.5), 151) @ Matrix.Scale(17, 4)) for s in (-1, 1) for i in range(4)]
    daj('podajnik', T(-60, 640, 380)); daj('kaseta', T(790, 400, 200) @ Matrix.Diagonal((34, 14, 40, 1)))
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .05; so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(38), math.radians(-34), 0); kol.objects.link(so)
    for px, py, pz, c, en in ((250, -900, 500, (1, .62, .3), 4e6), (900, 900, 700, (.55, .75, 1), 3e6)): L = bpy.data.lights.new('a', 'AREA'); L.energy = en; L.size = 500; L.color = c; o = bpy.data.objects.new('a', L); o.location = (px, py, pz); o.rotation_euler = (Vector((600, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler(); kol.objects.link(o)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .05, .065, 1)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 28; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6; sc.view_settings.view_transform = 'AgX'
    sc.render.resolution_x, sc.render.resolution_y = 1500, 844
    for nazwa, oko, cel, f in (('calosc', (-250, -1150, 760), (520, 60, 20), 32), ('uchwyt', (560, -820, 260), (830, -300, 10), 38), ('ramie', (330, -360, 330), (660, 90, 90), 40), ('barka', (1180, 40, 470), (740, 480, 150), 34)):
        c = bpy.data.cameras.new(nazwa); c.lens = f; c.clip_end = 9000; o = bpy.data.objects.new(nazwa, c); o.location = oko; o.rotation_euler = (Vector(cel) - o.location).to_track_quat('-Z', 'Y').to_euler(); kol.objects.link(o); sc.camera = o; sc.render.filepath = str(Path(kat).resolve() / (nazwa + '.png')); bpy.ops.render.render(write_still=True)
