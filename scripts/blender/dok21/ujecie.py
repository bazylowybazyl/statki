# UJĘCIE DOKU: stan maszyn z prawdziwego przebiegu rdzenia (`scripts/dok-ujecia.mjs`) w porcie R01, na procesorze.
#   blender -b --factory-startup --threads 6 --python-exit-code 1 --python scripts/blender/dok21/ujecie.py -- plik.json katalog [kadr,kadr]
import bpy, sys, json, math
from pathlib import Path
from mathutils import Vector, Matrix
KAT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(KAT / 'tor21/wspolne'))
from blokada import LekkaPraca
arg = sys.argv[sys.argv.index('--') + 1:]; REPO = KAT.parents[1]
KADRY = { # oko i cel względem środka postoju w D01, ogniskowa
  'z-gory': ((760, 1750, 1500), (0, 0, 0), 30), 'gracz': ((-905, 1342, 1050), (0, 0, 90), 38), 'burta': ((1010, 900, 330), (420, 60, 20), 28), 'ramie': ((760, 330, 330), (330, -40, 60), 30), 'szczeki': ((640, 780, 150), (330, 560, -30), 34), 'daleko': ((-300, 4300, 2600), (0, -600, 0), 28), 'barka': ((980, 560, 520), (430, 0, 160), 30)}
def siatka(n, v, f, kol=None, M=None):
    me = bpy.data.meshes.new(n); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o); return o
def material(n, barwa, metal=.4, rough=.45, atrybut=None, ao=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; N = m.node_tree.nodes; l = m.node_tree.links; b = N['Principled BSDF']; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if atrybut:
        a = N.new('ShaderNodeVertexColor'); a.layer_name = atrybut; l.new(a.outputs['Color'], b.inputs['Base Color']); l.new(a.outputs['Color'], b.inputs['Emission Color']); k = N.new('ShaderNodeMath'); k.operation = 'GREATER_THAN'; k.inputs[1].default_value = .55; l.new(a.outputs['Alpha'], k.inputs[0]); e = N.new('ShaderNodeMath'); e.operation = 'MULTIPLY'; e.inputs[1].default_value = 2.6; l.new(k.outputs[0], e.inputs[0]); l.new(e.outputs[0], b.inputs['Emission Strength'])
    else: b.inputs['Base Color'].default_value = (*barwa, 1)
    return m
def main():
    D = json.loads(Path(arg[0]).read_text(encoding='utf-8')); kol = bpy.context.scene.collection
    def wczytaj(p):
        przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(p)); return {o.name.split('.')[0]: o for o in bpy.data.objects if o not in przed and o.type == 'MESH'}
    C = wczytaj(REPO / 'assets/terra-nova/dok21/dok21.glb'); P = wczytaj(REPO / 'assets/porty-c.glb')
    nm = lambda o: o.data.color_attributes[0].name
    md = material('dok', None, .45, .42, nm(next(iter(C.values())))); r01 = P['R01']; mp = material('port', None, .3, .5, nm(r01)); obrot = Matrix.Rotation(-math.pi / 2, 4, 'X')
    # importer zakłada Y w górę, a oba pliki mają Z w górę: cofnij jego obrót
    for o in list(C.values()): o.data.transform(obrot @ Matrix.Rotation(0, 4, 'X')); o.data.materials.clear(); o.data.materials.append(md); o.hide_render = True
    for n, o in P.items():
        o.hide_render = n not in ('R01',)
    r01.data.materials.clear(); r01.data.materials.append(mp); r01.matrix_world = Matrix.Scale(1000, 4) @ obrot
    for n, z in D['zespoly'].items():
        k = len(z['czesci']); M = z['M']
        for i in range(z['ile']):
            for j, c in enumerate(z['czesci']):
                o = (i * k + j) * 12; m = M[o:o + 12]
                if not any(m): continue
                q = bpy.data.objects.new(n, C[c].data); q.matrix_world = Matrix((m[0:4], m[4:8], m[8:12], (0, 0, 0, 1))); kol.objects.link(q)
    V = D['kadlub']; v = [tuple(V[i:i + 3]) for i in range(0, len(V), 3)]; h = siatka('kadlub', v, [(i, i + 1, i + 2) for i in range(0, len(v), 3)]); h.data.materials.append(material('kadlub', (.16, .175, .20), .75, .38))
    for w in D['wieze']:
        r = 26 * w['skala']; bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=r, location=Vector(w['p']) + Vector((0, 0, r / 2))); a = bpy.context.object; a.data.materials.append(material('wieza', (.5, .42, .3))); R = w['R']; ma = Matrix(((R[0], R[1], R[2]), (R[3], R[4], R[5]), (R[6], R[7], R[8]))) @ Matrix.Rotation(w['yaw'], 3, 'Z'); s = Vector(w['p']); e = s + ma @ Vector((r * 2.6, 0, r * .6)); b = bpy.data.curves.new('l', 'CURVE'); b.dimensions = '3D'; b.bevel_depth = r * .16; sp = b.splines.new('POLY'); sp.points.add(1); sp.points[0].co = (*(s + ma @ Vector((0, 0, r * .6))), 1); sp.points[1].co = (*e, 1); q = bpy.data.objects.new('l', b); kol.objects.link(q); q.data.materials.append(a.data.materials[0])
    for w in D['weze']:
        b = bpy.data.curves.new('w', 'CURVE'); b.dimensions = '3D'; b.bevel_depth = w['r']; sp = b.splines.new('BEZIER'); sp.bezier_points.add(1); p0, p1 = sp.bezier_points; p0.co = w['a']; p0.handle_right = w['b']; p0.handle_left = w['a']; p1.co = w['d']; p1.handle_left = w['c']; p1.handle_right = w['d']; q = bpy.data.objects.new('w', b); kol.objects.link(q); b.materials.append(material('waz', (.03, .035, .04), .1, .6))
    for l in D['luki']: a = bpy.data.lights.new('luk', 'POINT'); a.energy = 9e6 * l['moc']; a.color = (.6, .8, 1); a.shadow_soft_size = 4; q = bpy.data.objects.new('luk', a); q.location = Vector(l['p']) + Vector((0, 0, 9)); kol.objects.link(q)
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.4; s.angle = .01; so = bpy.data.objects.new('s', s); so.rotation_euler = Vector((-.45, .55, .75)).to_track_quat('Z', 'Y').to_euler(); kol.objects.link(so)
    for y in range(4500, 7700, 780):
        for b in (-1180, 1180): a = bpy.data.lights.new('l', 'POINT'); a.energy = 6e7; a.color = (1, .55, .25); a.shadow_soft_size = 40; q = bpy.data.objects.new('l', a); q.location = (3110 + b * .97, y, 330); kol.objects.link(q)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.035, .042, .06, 1)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 2; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    kat = Path(arg[1]); kat.mkdir(parents=True, exist_ok=True); ys = sorted(q[1] for q in v); ile = max(.3, (ys[int(len(ys) * .95)] - ys[int(len(ys) * .05)]) / 1180)
    for n in (arg[2].split(',') if len(arg) > 2 else ['z-gory', 'burta', 'ramie']):
        oko, cel, f = KADRY[n]; S = Vector((3110, 6000, 0)); c = bpy.data.cameras.new(n); c.lens = f; c.clip_end = 60000; c.clip_start = 5; o = bpy.data.objects.new(n, c); k = ile if n in ('z-gory', 'gracz') else 1; o.location = S + Vector(oko) * k; o.rotation_euler = (S + Vector(cel) * k - o.location).to_track_quat('-Z', 'Y').to_euler(); kol.objects.link(o); sc.camera = o; sc.render.filepath = str((kat / f'{Path(arg[0]).stem}-{n}.png').resolve()); bpy.ops.render.render(write_still=True)
with LekkaPraca(): main()
