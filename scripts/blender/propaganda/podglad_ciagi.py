# Podgląd ciągów na prawdziwych bryłach ringu (EEVEE, sekundy): blender -b --factory-startup --python scripts/blender/propaganda/podglad_ciagi.py -- <katalog> [port,kanal,okno,korona,Helios,Forum,Selene] [dodatkowy plik modułów]
# Kratka na licu = metry (jasna kreska co 100 m) i kierunek czytania (barwa od granatu z lewej do złota z prawej), sprawdza UV z ciagi.py.
import bpy, sys, math
from pathlib import Path
from mathutils import Matrix, Vector
sys.path[:0] = ['C:/Users/Szymon/Documents/GitHub/statki/scripts/blender/tor21/wspolne']
from blokada import Blokada
R = Path(__file__).resolve().parents[3]; a = sys.argv[sys.argv.index('--') + 1:]; kat = Path(a[0]).resolve(); kat.mkdir(parents=True, exist_ok=True); co = (a[1] if len(a) > 1 else 'kanal,okno,korona,Helios,Forum,Selene').split(',')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); sc = bpy.context.scene; K = .01


def wczytaj(plik, skala):
    przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=str(R / plik)); d = {}
    for o in [o for o in bpy.data.objects if o not in przed]:
        if o.type == 'MESH': o.data.transform(Matrix.Scale(skala * K, 4) @ Matrix.Rotation(-math.pi / 2, 4, 'X')); d[o.name] = o.data
        bpy.data.objects.remove(o)
    return d


ring, moje = wczytaj('assets/terra-nova/orbita-21.glb', 1000), wczytaj('assets/propaganda/ciagi.glb', 1)
if len(a) > 2: moje |= wczytaj(a[2], 1)                                           # moduły w pracy z osobnego pliku
m = bpy.data.materials.new('kod'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; k = n.nodes.new('ShaderNodeVertexColor'); k.layer_name = 'Color'
n.links.new(k.outputs[0], b.inputs['Base Color']); n.links.new(k.outputs[0], b.inputs['Emission Color']); g = n.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .55; s = n.nodes.new('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = 2
n.links.new(k.outputs[1], g.inputs[0]); n.links.new(g.outputs[0], s.inputs[0]); n.links.new(s.outputs[0], b.inputs['Emission Strength']); b.inputs['Metallic'].default_value = .2; b.inputs['Roughness'].default_value = .5
e = bpy.data.materials.new('lico'); e.use_nodes = True; n = e.node_tree; b = n.nodes['Principled BSDF']; uv = n.nodes.new('ShaderNodeUVMap'); sp = n.nodes.new('ShaderNodeSeparateXYZ'); n.links.new(uv.outputs[0], sp.inputs[0])
ma = lambda op, x, y: (lambda q: (q.__setattr__('operation', op), n.links.new(x, q.inputs[0]) if not isinstance(x, float) else q.inputs[0].__setattr__('default_value', x), q.inputs[1].__setattr__('default_value', y), q)[-1])(n.nodes.new('ShaderNodeMath'))
u01 = ma('MULTIPLY_ADD', sp.outputs[0], 1 / 900); u01.inputs[2].default_value = .5; ra = n.nodes.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color = (.02, .08, .25, 1); ra.color_ramp.elements[1].color = (1, .6, .15, 1); n.links.new(u01.outputs[0], ra.inputs[0])
fr = ma('FRACT', ma('MULTIPLY', sp.outputs[0], .01).outputs[0], 0); kr = ma('LESS_THAN', fr.outputs[0], .05); mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; n.links.new(kr.outputs[0], mx.inputs[0]); n.links.new(ra.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (1, 1, 1, 1)
b.inputs['Base Color'].default_value = (0, 0, 0, 1); n.links.new(mx.outputs[2], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .8
for d in (ring, moje):
    for nz, q in d.items(): q.materials.clear(); q.materials.append(e if nz.startswith('Lico') else m); [setattr(c, 'name', 'Color') for c in q.color_attributes]


def port_prosty(s0, s1, modele=('R01-Arc', 'R01-Tunel')):
    """Odcinek portu R01 z assets/porty-c.glb wyprostowany do układu modułów: x — metry wzdłuż ringu, y — od osi kanału, z. Odwrotność gięcia z r01-kanal.py."""
    import json, struct
    import numpy as np
    b = (R / 'assets/porty-c.glb').read_bytes(); dl = struct.unpack_from('<I', b, 12)[0]; J = json.loads(b[20:20 + dl]); bin0 = 28 + dl; pr = math.hypot(43752 + 5300, (8 * 1698 + 620) / 2)
    TYP = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; IL = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def czyt(i):
        A = J['accessors'][i]; w = J['bufferViews'][A['bufferView']]; t = np.dtype(TYP[A['componentType']]); n = IL[A['type']]; od = bin0 + w.get('byteOffset', 0) + A.get('byteOffset', 0); kr = w.get('byteStride') or t.itemsize * n
        q = np.lib.stride_tricks.as_strided(np.frombuffer(b, t, offset=od, count=(kr * (A['count'] - 1)) // t.itemsize + n), (A['count'], n), (kr, t.itemsize)); return q / (np.iinfo(t).max if A.get('normalized') else 1)
    for w in J['nodes']:
        if w.get('name') not in modele: continue
        q = J['meshes'][w['mesh']]['primitives'][0]; P = czyt(q['attributes']['POSITION']).astype(np.float64) * 1000; C = czyt(q['attributes']['COLOR_0']); T = czyt(q['indices']).astype(np.int64).reshape(-1, 3)
        y = P[:, 1] + pr + 2060; X = np.stack([np.arctan2(P[:, 0], y) * pr, np.hypot(P[:, 0], y) - pr, P[:, 2]], 1); sr = X[T].mean(1)[:, 0]; T = T[(sr > s0) & (sr < s1)]; uz, nr = np.unique(T, return_inverse=True); T = nr.reshape(-1, 3)
        m = bpy.data.meshes.new(w['name']); m.from_pydata((X[uz] * K).tolist(), [], T.tolist()); c = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); k = np.ones((len(uz), 4), np.float32); k[:, :C.shape[1]] = C[uz]; c.data.foreach_set('color', k.ravel()); m.update(); ring[w['name']] = m; print('port', w['name'], len(T), flush=True)


def daj(zb, nz, x=0, y=0, z=0, obrot=0): o = bpy.data.objects.new(nz, zb[nz]); o.location = (x * K, y * K, z * K); o.rotation_euler = (0, 0, obrot); sc.collection.objects.link(o); return o


def czysc():
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o)


def kanal(okna):
    for i in range(-4, 9):
        for ob, zn in ((0, 1), (math.pi, -1)):
            daj(ring, 'Pylon' if abs(i) < 6 else 'Pylon-M', i * 946, obrot=ob); daj(moje, 'Rama-Gzyms-0', i * 946, obrot=ob); daj(moje, 'Lico-Gzyms', i * 946, obrot=ob)
            if okna and 0 <= i < 7: daj(moje, 'Rama-Okno-0', i * 946 + 473, obrot=ob); daj(moje, 'Lico-Okno', i * 946 + 473, obrot=ob)
        if i % 2 == 0: daj(ring, 'Pasaz', i * 946 + 473)
    for zn in (-1, 1):
        w = bpy.data.meshes.new('sciana'); p = [(1540, -790), (1540, -1050), (1674, -1170), (1674, -1490), (1540, -1620), (1540, -2110), (1180, -2600), (0, -2600)]; v = [(x * K, zn * y * K, z * K) for x in (-6000, 9000) for y, z in p]
        w.from_pydata(v, [], [(i, i + 1, len(p) + i + 1, len(p) + i) for i in range(len(p) - 1)]); q = bpy.data.materials.get('beton') or bpy.data.materials.new('beton'); q.diffuse_color = (.2, .2, .2, 1); w.materials.append(q); sc.collection.objects.link(bpy.data.objects.new('sciana', w))


def nawis():
    for i in range(-5, 8):
        daj(moje, 'Rama-Korona-0', i * 946); daj(moje, 'Lico-Korona', i * 946); daj(ring, f'Bulwar-{i % 3}', i * 946); daj(ring, f'Loggia-{i % 3}', i * 946); daj(moje, 'Rama-Niebo-0', i * 946); daj(moje, 'Lico-Niebo', i * 946)
        if i % 2 == 0: daj(ring, 'Konsola', i * 946 + 473, 190 - 2878, -844)
    p = [(190 - 2878, -844), (190 - 2878, -656), (190 - 2424, -472), (130, -472), (145, -454), (346, -404), (346, -41), (290, -3), (0, 0), (-900, 0)]; w = bpy.data.meshes.new('okap'); v = [(x * K, y * K, z * K) for x in (-6000, 9000) for y, z in p]
    w.from_pydata(v, [], [(i, i + 1, len(p) + i + 1, len(p) + i) for i in range(len(p) - 1)]); sc.collection.objects.link(bpy.data.objects.new('okap', w))


def brama(): daj(ring, 'Portal'); daj(ring, 'Przelot', 1892); daj(ring, 'Odprawa', -1892); daj(moje, 'Rama-Brama-0'); daj(moje, 'Lico-Brama')


def port(s0=5200, s1=14700):
    port_prosty(s0, s1); [q.materials.append(m) for n, q in ring.items() if n.startswith('R01')]; [daj(ring, n) for n in ('R01-Arc', 'R01-Tunel')]
    for i in range(math.ceil(s0 / 946) + 1, math.floor(s1 / 946)):
        for ob in (0, math.pi):
            daj(moje, 'Rama-Gzyms-0', i * 946, obrot=ob); daj(moje, 'Lico-Gzyms', i * 946, obrot=ob)
            if i < 10 and i % 5 < 4: daj(moje, 'Rama-Witraz-0', i * 946, obrot=ob); daj(moje, 'Lico-Witraz', i * 946, obrot=ob)
    for nz, ust in (('Portal', ((9700, 0), (14200, math.pi))), ('Sklepienie', [(9970 + (i + .5) * 440, ob) for i in range(9) for ob in (0, math.pi)])):
        if f'Lico-{nz}' in moje: [(daj(moje, f'Rama-{nz}-0', x, obrot=ob), daj(moje, f'Lico-{nz}', x, obrot=ob)) for x, ob in ust]


UJ = {'port': (port, [((6100, 500, -250), (8000, -1300, -900)), ((6900, -300, -700), (7600, -1260, -1150)), ((6900, 500, 400), (9700, 0, 520)), ((9150, -300, 1050), (9700, -1250, 1330)), ((9000, -900, -150), (9700, -1720, -300)), ((10050, 300, -100), (12200, -900, 950)), ((10600, -300, 700), (11180, -1500, 1250))]),
      'brama': (brama, [((-1500, 21000, 1500), (0, 12900, 700)), ((1900, 15200, 900), (1500, 12900, 1500)), ((700, -1500, 900), (0, 2000, 1100))]), 'niebo': (nawis, [((-2600, 2600, -3000), (900, -900, -500)), ((-500, 200, -900), (700, -900, -480))]),
      'kanal': (lambda: kanal(False), [((-900, 500, 700), (1800, -1300, -900)), ((250, -500, -500), (900, -1250, -800))]),
      'okno': (lambda: kanal(True), [((-900, 700, 700), (2300, -1300, -1400)), ((1500, 300, -1100), (2400, -1260, -1450))]),
      'korona': (nawis, [((-2500, 5200, -4200), (900, 380, -240)), ((-900, 1300, -900), (300, 400, -230)), ((-700, 900, 300), (400, 330, -100))]),
      **{nz: ((lambda i, nz: lambda: (daj(ring, f'Arkadia-{i}'), daj(moje, f'Rama-{nz}-0'), daj(moje, f'Lico-{nz}')))(i, nz), [((-900, 1900, 900), (0, 0, 150)), ((250, 620, 260), (-60, 100, 190))]) for i, nz in enumerate(('Helios', 'Forum', 'Selene'))}}
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; sc.render.resolution_x, sc.render.resolution_y = 1400, 788; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .2, .27, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
l = bpy.data.lights.new('s', 'SUN'); l.energy = 3; so = bpy.data.objects.new('s', l); so.rotation_euler = (-.7, .2, .3); sc.collection.objects.link(so); c = bpy.data.cameras.new('c'); c.lens = 32; c.clip_end = 2000; c.clip_start = .05; ko = bpy.data.objects.new('c', c); sc.collection.objects.link(ko); sc.camera = ko
with Blokada():
    for nz in co:
        czysc(); f, uj = UJ[nz]; f()
        for i, (o, t) in enumerate(uj): ko.location = Vector(o) * K; ko.rotation_euler = (Vector(t) - Vector(o)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = str(kat / f'{nz}-{i}.png'); bpy.ops.render.render(write_still=True); print('render', nz, i, flush=True)
