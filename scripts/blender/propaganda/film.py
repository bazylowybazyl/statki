# FILM PROPAGANDOWY „FLOTA”: trzy ujęcia z naszych modeli (flagowiec, niszczyciel i fregaty TN, planeta z ringiem), 1280 × 720, 24 kl./s.
#   blender -b --factory-startup --python scripts/blender/propaganda/film.py -- <katalog klatek> [klatki "0,36,80" | "0-215"] [próbki 48]
# Napisów w filmie nie ma — hasło, godło i barwy kładzie gra na żywo. Karta przez wspólną blokadę.
import bpy, sys, math, random
from pathlib import Path
from mathutils import Vector, Matrix
R = Path(__file__).resolve().parents[3]; sys.path[:0] = ['C:/Users/Szymon/Documents/GitHub/statki/scripts/blender/tor21/wspolne']
from blokada import Blokada
a = sys.argv[sys.argv.index('--') + 1:]; kat = Path(a[0]).resolve(); kat.mkdir(parents=True, exist_ok=True)
zak = a[1] if len(a) > 1 else '0-215'; lista = [int(x) for x in zak.split(',')] if '-' not in zak else list(range(int(zak.split('-')[0]), int(zak.split('-')[1]) + 1)); prob = int(a[2]) if len(a) > 2 else 48
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); sc = bpy.context.scene; S = .01      # 1 = 100 m

def material(n, barwa, metal=.3, chrop=.4, swiatlo=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*barwa, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = chrop
    if swiatlo: b.inputs['Emission Color'].default_value = (*barwa, 1); b.inputs['Emission Strength'].default_value = swiatlo
    return m
SW = {'okno': (1, .62, .28, 7), 'lampabiala': (.85, .93, 1, 16), 'lampaczerwona': (1, .06, .03, 14), 'lampazielona': (.1, 1, .35, 12), 'zar': (.35, .78, 1, 26), 'rdzenniebieski': (.2, .7, 1, 20), 'polesilowe': (.15, .6, 1, 5), 'atlaszar': (.35, .78, 1, 26)}

def wspolczynnik(w, f):
    """Barwa materiału z pliku: importer mnoży ją przez kolor wierzchołków osobnym węzłem."""
    for q in w.from_node.inputs:
        if q.type == 'RGBA' and not q.is_linked: return tuple(q.default_value)
    return f

def okret(plik, dl):
    przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(R / 'assets/ships3d' / plik)); nowe = [o for o in bpy.data.objects if o not in przed]
    s = [o for o in nowe if o.type == 'MESH'][0]; s.data.transform(s.matrix_world); s.parent = None; s.matrix_world = Matrix.Identity(4)
    for m in s.data.materials:
        k = m.name.lower().split('.')[0]; b = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        if not b: continue
        if k in SW: b.inputs['Emission Color'].default_value = (*SW[k][:3], 1); b.inputs['Emission Strength'].default_value = SW[k][3]
        else:
            # COLOR_0 plików gry: R = ton panelu (0,5 = bez zmian), G = okluzja — nie barwa
            n = m.node_tree; f = tuple(b.inputs['Base Color'].default_value)
            for w in [w for w in n.links if w.to_node == b and w.to_socket.name == 'Base Color']: f = wspolczynnik(w, f); n.links.remove(w)
            va = n.nodes.new('ShaderNodeVertexColor'); va.layer_name = s.data.color_attributes[0].name if s.data.color_attributes else ''; sp = n.nodes.new('ShaderNodeSeparateColor'); mr = n.nodes.new('ShaderNodeMath'); mr.operation = 'MULTIPLY_ADD'; mr.inputs[1].default_value = .5; mr.inputs[2].default_value = .72
            mu = n.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; vm = n.nodes.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; vm.inputs[0].default_value = [min(1, q * 1.12) for q in f[:3]]
            n.links.new(va.outputs[0], sp.inputs[0]); n.links.new(sp.outputs[0], mr.inputs[0]); n.links.new(mr.outputs[0], mu.inputs[0]); n.links.new(sp.outputs[1], mu.inputs[1]); n.links.new(mu.outputs[0], vm.inputs['Scale']); n.links.new(vm.outputs[0], b.inputs['Base Color'])
            b.inputs['Metallic'].default_value = min(.55, b.inputs['Metallic'].default_value); b.inputs['Roughness'].default_value = max(.3, min(.55, b.inputs['Roughness'].default_value))
    v = s.data.vertices; lo = min(q.co.x for q in v); hi = max(q.co.x for q in v); k = dl * S / (hi - lo); zc = sum(q.co.z for q in v) / len(v)
    s.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo + hi) / 2, 0, -zc))); s.data.shade_smooth(); s.data.set_sharp_from_angle(angle=.6)
    for o in nowe:
        if o is not s: bpy.data.objects.remove(o)
    return s

def kopia(o): q = o.copy(); sc.collection.objects.link(q); return q

def smuga(o, x, y, z, r, dl):
    """Strumień z dyszy: stożek z emisją gasnącą wzdłuż osi, tylko do kamery."""
    bpy.ops.mesh.primitive_cone_add(vertices=64, end_fill_type='NOTHING', radius1=r, radius2=r * .25, depth=dl, location=(0, 0, 0)); q = bpy.context.object; q.data.shade_smooth()
    q.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'Y')); q.data.transform(Matrix.Translation((-dl / 2, 0, 0))); q.parent = o; q.location = (x, y, z)
    m = bpy.data.materials.get('struga')
    if not m:
        m = bpy.data.materials.new('struga'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); out = n.nodes.new('ShaderNodeOutputMaterial'); mix = n.nodes.new('ShaderNodeAddShader'); t = n.nodes.new('ShaderNodeBsdfTransparent'); e = n.nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (.22, .62, 1, 1); g = n.nodes.new('ShaderNodeTexCoord'); x_ = n.nodes.new('ShaderNodeSeparateXYZ'); l = n.nodes.new('ShaderNodeLayerWeight'); l.inputs[0].default_value = .35
        inv = n.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; p = n.nodes.new('ShaderNodeMath'); p.operation = 'MULTIPLY'; w = n.nodes.new('ShaderNodeMath'); w.operation = 'POWER'; w.inputs[1].default_value = 3; w2 = n.nodes.new('ShaderNodeMath'); w2.operation = 'MULTIPLY'; w2.inputs[1].default_value = 5.5
        n.links.new(g.outputs['Generated'], x_.inputs[0]); n.links.new(x_.outputs[0], w.inputs[0]); n.links.new(l.outputs['Facing'], inv.inputs[1]); n.links.new(inv.outputs[0], p.inputs[0]); n.links.new(w.outputs[0], p.inputs[1]); n.links.new(p.outputs[0], w2.inputs[0]); n.links.new(w2.outputs[0], e.inputs[1])
        n.links.new(t.outputs[0], mix.inputs[0]); n.links.new(e.outputs[0], mix.inputs[1]); n.links.new(mix.outputs[0], out.inputs[0]); m.surface_render_method = 'BLENDED'
    q.data.materials.append(m); q.visible_shadow = False
    return q

flag = okret('flagowiec-tn_pelny.glb', 1544); nisz = okret('niszczyciel-tn_pelny.glb', 420); freg = okret('fregata-tn_pelny.glb', 300); atl = okret('atlas_pelny.glb', 1698)
def tyl(o): return min(v.co.x for v in o.data.vertices)
for o, dysze in ((flag, [(-1.05, 0), (0, 0), (1.05, 0)]), (nisz, [(-.2, 0), (.2, 0)]), (freg, [(0, 0)]), (atl, [(-1.1, 0), (0, 0), (1.1, 0)])):
    r = .42 if o in (flag, atl) else .13
    for y, z in dysze: smuga(o, tyl(o) + .25, y, z, r, r * 17)
klony = {}
def grupa(o):
    q = kopia(o)
    for c in o.children: k = kopia(c); k.parent = q
    return q
nisz2 = grupa(nisz); fr = [freg] + [grupa(freg) for _ in range(5)]

# planeta z ringiem: kula 60 jednostek (umowna skala), chmury i lądy z szumu, atmosfera jako druga kula
def planeta():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=192, ring_count=96, radius=1); p = bpy.context.object; p.data.shade_smooth()
    m = bpy.data.materials.new('planeta'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; L = n.links.new
    g = n.nodes.new('ShaderNodeTexCoord')
    def szum(sk, det, chr_, zn=0):
        q = n.nodes.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = sk; q.inputs['Detail'].default_value = det; q.inputs['Roughness'].default_value = chr_; q.inputs['Distortion'].default_value = zn; L(g.outputs['Object'], q.inputs['Vector']); return q
    def rampa(we, a_, b_, ca, cb):
        q = n.nodes.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = a_; q.color_ramp.elements[1].position = b_; q.color_ramp.elements[0].color = ca; q.color_ramp.elements[1].color = cb; L(we, q.inputs[0]); return q
    lad = rampa(szum(2.1, 14, .62).outputs[0], .515, .535, (0, 0, 0, 1), (1, 1, 1, 1)); zie = rampa(szum(9, 12, .7).outputs[0], .35, .68, (.035, .10, .035, 1), (.24, .20, .10, 1))
    mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L(lad.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (.006, .035, .085, 1); L(zie.outputs[0], mx.inputs[7])
    ch = rampa(szum(3.2, 15, .66, 1.1).outputs[0], .49, .70, (0, 0, 0, 1), (1, 1, 1, 1)); m2 = n.nodes.new('ShaderNodeMix'); m2.data_type = 'RGBA'; L(ch.outputs[0], m2.inputs[0]); L(mx.outputs[2], m2.inputs[6]); m2.inputs[7].default_value = (.60, .64, .69, 1)
    L(m2.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .62; b.inputs['Specular IOR Level'].default_value = .25; p.data.materials.append(m)
    # światła miast po nocnej stronie
    mi = rampa(szum(46, 6, .8).outputs[0], .60, .72, (0, 0, 0, 1), (1, .55, .2, 1)); mnoz = n.nodes.new('ShaderNodeMix'); mnoz.data_type = 'RGBA'; mnoz.blend_type = 'MULTIPLY'; mnoz.inputs[0].default_value = 1; L(mi.outputs[0], mnoz.inputs[6]); L(lad.outputs[0], mnoz.inputs[7]); L(mnoz.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .5
    bpy.ops.mesh.primitive_uv_sphere_add(segments=192, ring_count=96, radius=1.017); at = bpy.context.object; at.data.shade_smooth(); at.parent = p; at.visible_shadow = False
    m = bpy.data.materials.new('atmosfera'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); o = n.nodes.new('ShaderNodeOutputMaterial'); ad = n.nodes.new('ShaderNodeAddShader'); t = n.nodes.new('ShaderNodeBsdfTransparent'); d = n.nodes.new('ShaderNodeEmission'); lw = n.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
    r_ = n.nodes.new('ShaderNodeValToRGB'); e = r_.color_ramp.elements; e[0].position = .60; e[0].color = (0, 0, 0, 1); e[1].position = 1; e[1].color = (0, 0, 0, 1); q = e.new(.90); q.color = (.10, .34, 1, 1); q = e.new(.80); q.color = (.03, .10, .34, 1)
    geo = n.nodes.new('ShaderNodeNewGeometry'); dt = n.nodes.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; dt.name = 'slonce'; mp = n.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -.18; mp.inputs[2].default_value = .45; mp.inputs[4].default_value = 3.0
    n.links.new(geo.outputs['Normal'], dt.inputs[0]); n.links.new(dt.outputs['Value'], mp.inputs[0]); n.links.new(mp.outputs[0], d.inputs[1]); n.links.new(lw.outputs['Facing'], r_.inputs[0]); n.links.new(r_.outputs[0], d.inputs[0]); n.links.new(t.outputs[0], ad.inputs[0]); n.links.new(d.outputs[0], ad.inputs[1]); n.links.new(ad.outputs[0], o.inputs[0]); m.surface_render_method = 'BLENDED'; m.use_backface_culling = True; at.data.materials.append(m)
    # ring: wąska wstęga z zabudową i światłami
    V, F = [], []; N = 720
    for i in range(N):
        t_ = i * 2 * math.pi / N
        for rr, z in ((1.052, -.011), (1.052, .011), (1.070, .013), (1.070, -.013)): V.append((rr * math.cos(t_), rr * math.sin(t_), z))
    for i in range(N):
        for k in range(4): F.append((i * 4 + k, i * 4 + (k + 1) % 4, ((i + 1) % N) * 4 + (k + 1) % 4, ((i + 1) % N) * 4 + k))
    s = bpy.data.meshes.new('ring'); s.from_pydata(V, [], F); s.update(); ro = bpy.data.objects.new('ring', s); sc.collection.objects.link(ro); ro.parent = p
    m = bpy.data.materials.new('ring'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; g = n.nodes.new('ShaderNodeTexCoord'); v = n.nodes.new('ShaderNodeTexVoronoi'); v.feature = 'F1'; v.inputs['Scale'].default_value = 190; n.links.new(g.outputs['Object'], v.inputs['Vector'])
    q = n.nodes.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].color = (.56, .51, .43, 1); q.color_ramp.elements[1].color = (.36, .34, .31, 1); n.links.new(v.outputs['Color'], q.inputs[0]); n.links.new(q.outputs[0], b.inputs['Base Color']); b.inputs['Metallic'].default_value = .4
    q = n.nodes.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = .06; q.color_ramp.elements[0].color = (1, .6, .26, 1); q.color_ramp.elements[1].position = .22; q.color_ramp.elements[1].color = (0, 0, 0, 1); n.links.new(v.outputs['Distance'], q.inputs[0]); n.links.new(q.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.1; s.materials.append(m)
    # zabudowa ringu: wieże i hale na obu tarasach
    random.seed(4); V, F, = [], []
    for i in range(26000):
        t_ = random.uniform(0, 2 * math.pi); g_ = random.choice((-1, 1)); rr = random.uniform(1.0535, 1.0685); wx = random.uniform(.0004, .0016); wy = random.uniform(.0004, .0013); h = .0006 + .0042 * random.random() ** 4; z0 = g_ * .0118; j = len(V); ca, sa = math.cos(t_), math.sin(t_)
        for zz in (z0, z0 + g_ * h):
            for dx, dy in ((-wx, -wy), (wx, -wy), (wx, wy), (-wx, wy)): V.append(((rr + dy) * ca - dx * sa, (rr + dy) * sa + dx * ca, zz))
        F += [(j + 4, j + 5, j + 6, j + 7)] + [(j + k, j + (k + 1) % 4, j + 4 + (k + 1) % 4, j + 4 + k) for k in range(4)]
    q = bpy.data.meshes.new('miasto'); q.from_pydata(V, [], F); q.update(); mo = bpy.data.objects.new('miasto', q); sc.collection.objects.link(mo); mo.parent = p; q.materials.append(material('miasto', (.66, .59, .48), .2, .45))
    return p, at.data.materials[0]
pl, atm = planeta()
random.seed(21); gw = []
for _ in range(1500):
    z = random.uniform(-1, 1); t = random.uniform(0, 6.283); r = math.sqrt(1 - z * z); gw.append((Vector((r * math.cos(t), r * math.sin(t), z)) * 9000, 2.2 + 7 * random.random() ** 9))
V, F = [], []
for c, r in gw:
    u = c.cross(Vector((0, 0, 1))).normalized() * r; w = c.cross(u).normalized() * r; i = len(V); V += [tuple(c + u), tuple(c + w), tuple(c - u), tuple(c - w)]; F.append((i, i + 1, i + 2, i + 3))
s = bpy.data.meshes.new('gwiazdy'); s.from_pydata(V, [], F); q = bpy.data.objects.new('gwiazdy', s); sc.collection.objects.link(q); s.materials.append(material('gwiazda', (.9, .95, 1), 0, 1, 2.6)); q.visible_shadow = False
sl = bpy.data.lights.new('slonce', 'SUN'); sl.energy = 4.6; sl.angle = .008; sl.color = (1, .91, .78); so = bpy.data.objects.new('slonce', sl); sc.collection.objects.link(so)
od = bpy.data.lights.new('odblask', 'SUN'); od.energy = .95; od.color = (.45, .66, 1); od.use_shadow = False; oo = bpy.data.objects.new('odblask', od); sc.collection.objects.link(oo)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.0022, .0040, .0085, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
c = bpy.data.cameras.new('kam'); ko = bpy.data.objects.new('kam', c); sc.collection.objects.link(ko); sc.camera = ko; c.clip_start = .05; c.clip_end = 20000

def patrz(poz, cel, ogn, przechyl=0):
    ko.location = poz; d = Vector(cel) - Vector(poz); ko.rotation_euler = (d.to_track_quat('-Z', 'Y') @ Matrix.Rotation(przechyl, 4, 'Z').to_quaternion()).to_euler(); c.lens = ogn
def slonce(k, odb):
    k = Vector(k).normalized(); so.rotation_euler = k.to_track_quat('Z', 'Y').to_euler(); oo.rotation_euler = Vector(odb).normalized().to_track_quat('Z', 'Y').to_euler(); atm.node_tree.nodes['slonce'].inputs[1].default_value = k
def ustaw(o, x, y, z, przechyl=0, kurs=0): o.location = (x, y, z); o.rotation_euler = (przechyl, 0, kurs); o.hide_render = False; [setattr(q, 'hide_render', False) for q in o.children]
def schowaj(*l):
    for o in l: o.hide_render = True; [setattr(q, 'hide_render', True) for q in o.children]
wszystkie = [flag, atl, nisz, nisz2, *fr]

def klatka(f):
    t = f / 24; schowaj(*wszystkie)
    if t < 3.2:                                       # 1. FLOTA W SZYKU nad brzegiem planety, wschód słońca zza rufy
        pl.location = (25 - .73 * 560, -19 + .68 * 560, -700); pl.scale = (700,) * 3; pl.rotation_euler = (.62, .10, 1.9 + t * .004); slonce((-.60, -.34, .52), (.35, .5, -.6))
        x = t * 1.5
        ustaw(flag, x, 0, 0); ustaw(nisz, x + 13.4, -4.6, -2.3, .02 * math.sin(t)); ustaw(nisz2, x + 5.2, 8.6, .9); ustaw(fr[0], x + 3.0, -8.6, -2.5); ustaw(fr[1], x + 14.2, 4.8, .5); ustaw(fr[2], x - 6.5, -11, -1.8); ustaw(fr[3], x - 5, 13, 1.6)
        patrz((25.5 + t * .55, -19 + t * .7, -2.9 + t * .32), (x + 4.6, .4, .3), 35)
    elif t < 6.1:                                     # 2. PRZELOT TUŻ PRZY BURCIE flagowca, okna i lampy
        t -= 3.2; pl.location = (-500, 2050, -160); pl.scale = (1000,) * 3; pl.rotation_euler = (.2, .1, 2.1); slonce((.55, -.62, .5), (0, .9, -.3))
        ustaw(flag, -4 + t * 2.7, 0, 0); ustaw(fr[0], 10 + t * 2.7, 9, 2.6); ustaw(fr[1], 2 + t * 2.7, 13, 4.1)
        patrz((9.6 + t * .3, -5.6, 1.5 + t * .1), (2.2 + t * 2.15, .4, .5), 31, -.05)
    else:                                             # 3. RING NAD PLANETĄ i odlatująca flota
        t -= 6.1; R_ = 620; pl.location = (0, 0, 0); pl.scale = (R_,) * 3; pl.rotation_euler = (0, 0, 2.6 + t * .006); slonce((-.42, -.76, .44), (.6, .5, -.4))
        kam = Vector((t * 1.6, -1.150 * R_, .088 * R_)); przod = Vector((math.cos(.40), math.sin(.40), -.085)).normalized(); prawo = przod.cross(Vector((0, 0, 1))).normalized(); gora = prawo.cross(przod)
        kurs = math.atan2(przod.y, przod.x); d0 = 24 + t * 6.5
        for o, d, b, h in ((flag, 0, 1.5, -2.2), (nisz, 9, -7, -.6), (nisz2, 7, 10.5, -.4), (fr[0], 17, -2.2, .7), (fr[1], 19, 6, 1.3), (fr[2], 4, -11.5, -3.2), (fr[3], 2, 15.5, -2.6), (fr[4], 26, -7, 2.2), (fr[5], 27, 2.5, 2.7)):
            q = kam + przod * (d0 + d) + prawo * b + gora * h; ustaw(o, *q, 0, kurs); o.rotation_euler = (0, -math.asin(przod.z), kurs)
        patrz(kam + gora * t * .25, kam + przod * 60 + gora * 1.2 - prawo * 3, 27, .20)

sc.render.engine = 'BLENDER_EEVEE'; e = sc.eevee; e.taa_render_samples = prob; e.use_raytracing = True; e.shadow_pool_size = '1024'
sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.render.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55
# blask jasnych punktów w kompozytorze
try:
    g = bpy.data.node_groups.new('blask', 'CompositorNodeTree'); sc.compositing_node_group = g; g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); rl = g.nodes.new('CompositorNodeRLayers'); gl = g.nodes.new('CompositorNodeGlare'); o = g.nodes.new('NodeGroupOutput')
    for n, v in (('Type', 'Bloom'), ('Threshold', 1.1), ('Strength', .55), ('Size', .55)):
        if n in gl.inputs: gl.inputs[n].default_value = v
    g.links.new(rl.outputs['Image'], gl.inputs['Image']); g.links.new(gl.outputs['Image'], o.inputs[0])
except Exception as ex: print('kompozytor:', ex)
import time
with Blokada():
    for f in lista:
        t0 = time.time(); klatka(f); sc.render.filepath = str(kat / f'{f:04d}.png'); bpy.ops.render.render(write_still=True); print(f'klatka {f}: {time.time() - t0:.1f} s', flush=True)
