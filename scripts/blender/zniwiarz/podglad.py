# Podgląd siatek ze zniwiarze.bin (sprawdza też sam format). Rendery: .tmp/blender/zniwiarz/out/.
# blender --background --factory-startup --python-exit-code 1 -P scripts/blender/zniwiarz/podglad.py -- ujecie[,ujecie] [lod=0] [szer=1280] [probki=24] [eevee]
import gzip
import json
import math
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
BIN = os.path.join(REPO, 'public', 'assets', 'planety', 'solar', 'earth', 'zniwiarze.bin')
OUT = os.path.join(REPO, '.tmp', 'blender', 'zniwiarz', 'out')
arg = sys.argv[sys.argv.index('--')+1:]
opc = dict(a.split('=') for a in arg if '=' in a)
UJ = arg[0].split(',')
LOD, SZER, PROB = int(opc.get('lod', 0)), int(opc.get('szer', 1280)), int(opc.get('probki', 24))
RUCH = float(opc.get('ruch', 0))   # stopnie obrotu ogniw ramion, sprawdza shaderowy łańcuch

raw = gzip.open(BIN).read()
nj, = struct.unpack_from('<I', raw)
J = json.loads(raw[4:4+nj])
B = memoryview(raw)[4+nj:]
CZ = {c['id']: c for c in J['czesci']}

# barwa liniowo, metaliczność, chropowatość, emisja
MAT = [('GRAFIT', (.07, .071, .075), .25, .62, 0), ('ZOLTY', (.62, .36, .03), .0, .55, 0), ('STAL', (.35, .34, .32), .85, .38, 0),
       ('CIEMNY', (.018, .018, .02), .0, .8, 0), ('PASY', (.62, .36, .03), .0, .55, 0), ('GASIENICA', (.085, .078, .07), .55, .55, 0),
       ('TASMA', (.16, .145, .13), .0, .95, 0), ('STOP', (1, .42, .08), .0, .5, 14), ('ZAR', (1, .2, .03), .0, .6, 5),
       ('LAMPA', (.9, .95, 1), .0, .5, 18), ('WLEWEK', (.42, .42, .43), .8, .42, 0), ('BETON', (.36, .345, .32), .0, .9, 0),
       ('POMOST', (.11, .108, .1), .5, .6, 0), ('CZUJNIK', (1, .5, .08), .0, .5, 9)]


def material(i):
    naz, kol, met, chr_, emi = MAT[i]
    m = bpy.data.materials.new(naz)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links
    b = N['Principled BSDF']

    def w(typ, **kw):
        n = N.new(typ)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def mat(op, a, c, d=None):
        n = w('ShaderNodeMath', operation=op)
        for k, v in enumerate((a, c, d)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            else:
                L.new(v, n.inputs[k])
        return n.outputs[0]

    def mix(f, a, c):
        n = w('ShaderNodeMix', data_type='RGBA')
        for k, v in ((0, f), (6, a), (7, c)):
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            elif isinstance(v, tuple):
                n.inputs[k].default_value = (*v, 1)
            else:
                L.new(v, n.inputs[k])
        return n.outputs[2]
    if emi:
        b.inputs['Base Color'].default_value = (*kol, 1)
        b.inputs['Emission Color'].default_value = (*kol, 1)
        b.inputs['Emission Strength'].default_value = emi
        return m
    ao = w('ShaderNodeAttribute', attribute_name='ao').outputs['Fac']
    st = w('ShaderNodeAttribute', attribute_name='starcie').outputs['Fac']
    uv = w('ShaderNodeAttribute', attribute_name='uvm').outputs['Vector']
    geo = w('ShaderNodeTexCoord').outputs['Object']

    def szum(sk, det=6):
        n = w('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = sk
        n.inputs['Detail'].default_value = det
        L.new(geo, n.inputs['Vector'])
        return n.outputs['Fac']
    s1, s2 = szum(.16), szum(.9, 8)
    baza = kol
    if naz == 'PASY':
        x = w('ShaderNodeSeparateXYZ')
        L.new(geo, x.inputs[0])
        f = mat('FRACT', mat('MULTIPLY', mat('ADD', mat('ADD', x.outputs[0], x.outputs[1]), x.outputs[2]), .22), 0)
        baza = mix(mat('GREATER_THAN', f, .5), kol, (.02, .02, .022))
    if naz in ('GASIENICA', 'TASMA'):
        x = w('ShaderNodeSeparateXYZ')
        L.new(uv, x.inputs[0])
        if naz == 'GASIENICA':
            f = mat('FRACT', mat('DIVIDE', x.outputs[0], 3.2), 0)
            h = mat('MULTIPLY', mat('SMOOTH_MIN', mat('MULTIPLY', f, 5.), mat('MULTIPLY', mat('SUBTRACT', 1., f), 5.), .2), 1.)
            h = mat('MINIMUM', h, 1.)
            baza = mix(h, (.02, .018, .016), kol)
        else:
            v = w('ShaderNodeTexVoronoi')
            v.inputs['Scale'].default_value = .45
            L.new(uv, v.inputs['Vector'])
            baza = mix(v.outputs['Distance'], (.3, .285, .26), (.05, .045, .04))
            h = mat('SUBTRACT', 1., v.outputs['Distance'])
        bu = w('ShaderNodeBump')
        bu.inputs['Distance'].default_value = .8
        L.new(h, bu.inputs['Height'])
        L.new(bu.outputs[0], b.inputs['Normal'])
    # plamy tonu, pył, starcie krawędzi do metalu
    k = mix(mat('MULTIPLY', mat('SUBTRACT', s1, .3), .5), baza, (.17, .145, .115))
    zd = mat('GREATER_THAN', mat('ADD', mat('MULTIPLY', st, .75), s2), 1.02)
    if naz in ('ZOLTY', 'PASY', 'GRAFIT'):
        k = mix(mat('MULTIPLY', zd, .75), k, (.3, .28, .25) if naz != 'GRAFIT' else (.2, .195, .185))
        ryt = mat('GREATER_THAN', s2, .67)
        k = mix(mat('MULTIPLY', ryt, .5), k, (.09, .075, .06))
    k = mix(mat('MULTIPLY', mat('SUBTRACT', 1., ao), .75), k, (.012, .011, .01))
    L.new(k, b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = met
    b.inputs['Roughness'].default_value = chr_
    return m


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
MM = [material(i) for i in range(len(MAT))]
SIATKI = {}


def obrot(c, os, a):
    c = Vector(c)
    return Matrix.Translation(c) @ Matrix.Rotation(a, 4, Vector(os)) @ Matrix.Translation(-c)


def siatka(nazwa, lod):
    if (nazwa, lod) in SIATKI:
        return SIATKI[nazwa, lod]
    wp = [s for s in J['siatki'] if s['nazwa'] == nazwa]
    s = next((s for s in wp if s['lod'] == lod), None) or min(wp, key=lambda s: abs(s['lod']-lod))
    n, k = s['wierzcholki'], s['indeksy']
    P = np.frombuffer(B, '<f4', n*3, s['poz']).reshape(-1, 3).copy()
    NR = np.frombuffer(B, 'i1', n*4, s['norm']).reshape(-1, 4)
    D = np.frombuffer(B, 'u1', n*4, s['dane']).reshape(-1, 4)
    U = np.frombuffer(B, '<f4', n*2, s['uv']).reshape(-1, 2)
    I = np.frombuffer(B, '<u4', k, s['idx']).reshape(-1, 3)
    nn = NR[:, :3]/127.
    if RUCH:
        for cid in np.unique(D[:, 2]):
            if not cid:
                continue
            c = CZ[int(cid)]
            for og in range(1, len(c['ogniwa'])+1):
                M = Matrix()
                for q in range(og):
                    z = c['ogniwa'][q]
                    M = M @ obrot(z['srodek'], z['os'], math.radians(RUCH*(1 if (q+int(cid)) % 2 else -1)))
                M = np.array(M)
                w = (D[:, 2] == cid) & (D[:, 3] == og)
                P[w] = P[w] @ M[:3, :3].T+M[:3, 3]
                nn[w] = nn[w] @ M[:3, :3].T
    me = bpy.data.meshes.new(f'{nazwa}_{lod}')
    me.vertices.add(n)
    me.vertices.foreach_set('co', P.ravel())
    me.loops.add(k)
    me.loops.foreach_set('vertex_index', I.ravel().astype(np.int32))
    me.polygons.add(k//3)
    me.polygons.foreach_set('loop_start', np.arange(0, k, 3, dtype=np.int32))
    for m in MM:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', D[I[:, 0], 0].astype(np.int32))
    for naz, v in (('ao', D[:, 1]/255.), ('starcie', NR[:, 3]/127.)):
        me.attributes.new(naz, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(np.float32))
    u3 = np.zeros((n, 3), np.float32)
    u3[:, :2] = U
    u3[D[:, 0] == 5] *= 3.2/s.get('skokOgniwa', 3.2)   # podgląd rysuje ogniwa ze skokiem 3,2
    me.attributes.new('uvm', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', u3.ravel())
    me.update()
    me.polygons.foreach_set('use_smooth', np.ones(k//3, bool))
    me.normals_split_custom_set_from_vertices(nn.tolist())
    SIATKI[nazwa, lod] = me
    return me


def postaw(nazwa, x=0, y=0, z=0, kurs=0, lod=None):
    if not any(s['nazwa'] == nazwa for s in J['siatki']):
        return
    o = bpy.data.objects.new(nazwa, siatka(nazwa, LOD if lod is None else lod))
    o.location = (x, y, z)
    o.rotation_euler[2] = math.radians(kurs)
    bpy.context.scene.collection.objects.link(o)
    return o


def zniwiarz(lod=None, y=0):
    for n, x in J['uklad'].items():
        postaw(n, x, y, 0, 0, lod)


def prosty(naz, kol, chr_=.95):
    m = bpy.data.materials.new(naz)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    s = N.new('ShaderNodeTexNoise')
    s.inputs['Scale'].default_value = .02 if naz == 'ziemia' else .1
    s.inputs['Detail'].default_value = 9
    g = N.new('ShaderNodeTexCoord')
    L.new(g.outputs['Object'], s.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .3, .7
    r.color_ramp.elements[0].color = (*[c*.6 for c in kol], 1)
    r.color_ramp.elements[1].color = (*[c*1.25 for c in kol], 1)
    L.new(s.outputs['Fac'], r.inputs['Fac'])
    L.new(r.outputs[0], N['Principled BSDF'].inputs['Base Color'])
    N['Principled BSDF'].inputs['Roughness'].default_value = chr_
    return m


def pudlo(x, y, dx, dy, h, m):
    me = bpy.data.meshes.new('p')
    v = [(x+a*dx/2, y+b*dy/2, c) for c in (0, h) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    me.from_pydata(v, [], [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    me.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('p', me))


def otoczenie(domy=True):
    zi, be = prosty('ziemia', (.24, .2, .165)), prosty('beton', (.3, .285, .265))
    me = bpy.data.meshes.new('ziemia')
    R = 9000
    me.from_pydata([(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(zi)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('ziemia', me))
    if domy:
        import random
        r = random.Random(4)
        for i in range(-9, 14):
            for j in range(-9, 10):
                x, y = 560+i*130+r.uniform(-20, 20), j*130+r.uniform(-20, 20)
                if x < 520 and abs(y) < 330 or x < 470 and abs(y) < 460 or r.random() < .3:
                    continue
                pudlo(x, y, r.uniform(30, 70), r.uniform(30, 70), r.choice((40, 50, 60, 80, 100, 150)), be)


sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE' if 'eevee' in arg else 'CYCLES'
if sc.render.engine == 'CYCLES':
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'OPTIX'
        pr.get_devices()
        for d in pr.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('Cycles na CPU:', e)
    sc.cycles.samples = PROB
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = float(opc.get('exp', .35))
wo = bpy.data.worlds.new('niebo')
sc.world = wo
wo.use_nodes = True
wo.node_tree.nodes['Background'].inputs[0].default_value = (.5, .56, .64, 1)
wo.node_tree.nodes['Background'].inputs[1].default_value = .75
sl = bpy.data.lights.new('slonce', 'SUN')
sl.energy, sl.angle, sl.color = 4.2, .01, (1, .9, .77)
so = bpy.data.objects.new('slonce', sl)
so.rotation_euler = Vector((-.45, -.62, -.55)).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(so)
ka = bpy.data.cameras.new('k')
ko = bpy.data.objects.new('k', ka)
ka.clip_start, ka.clip_end = .5, 30000
sc.collection.objects.link(ko)
sc.camera = ko
sc.render.image_settings.file_format = 'JPEG' if opc.get('jpg') else 'PNG'


def kamera(cel, az, el, odl, fov=40):
    a, e = math.radians(az), math.radians(el)
    c = Vector(cel)
    ko.location = c+odl*Vector((math.cos(e)*math.cos(a), math.cos(e)*math.sin(a), math.sin(e)))
    ko.rotation_euler = (c-ko.location).to_track_quat('-Z', 'Y').to_euler()
    ka.angle = math.radians(fov)


# ujęcie: (scena, (cel, azymut, wysokość, odległość, kąt), proporcja)
def _sekcja(n): return lambda: (otoczenie(False), postaw(n))


def za_rampa():
    otoczenie()
    zniwiarz()
    for i in range(5):
        for j in range(3):
            postaw('stosy', -430-62*i, -58+58*j)
    for n, x, y, k in (('woznica', -372, 78, 160), ('woznica', -455, 92, 185), ('koparka', -398, -96, 60), ('sortownik', -404, 110, -30), ('koparka', -520, 104, -70), ('woznica', -350, -120, 200)):
        postaw(n, x, y, 0, k)
    for x, y, z, k in ((-390, 20, 70, 200), (-560, -70, 105, 170), (-250, 130, 95, 30)):
        postaw('dron', x, y, z, k)


def zaklad():
    otoczenie(False)
    for i, n in enumerate(('z_piec', 'z_silosy', 'z_kruszarnia', 'z_sklad', 'z_chlodnie')):
        postaw(n, 200*(i % 3)-200, 150*(i//3)-75, 0, 0)
    for i in range(3):
        postaw('stosy', 150+60*i, 60)
    for n, x, y, k in (('woznica', 130, 0, 20), ('koparka', 180, 100, -120), ('sortownik', 250, 20, 200)):
        postaw(n, x, y, 0, k)
    postaw('dron', 170, 40, 60, 40)


U = {
    'za_rampa': (za_rampa, ((-400, 0, 25), 148, 20, 210, 58), .6),
    'zaklad': (zaklad, ((-10, 0, 25), 58, 34, 560, 48), .56),
    'atlas': (lambda: (otoczenie(), zniwiarz()), ((20, 0, 40), -50, 40, 2000, 28), .5),
    'atlas2': (lambda: (otoczenie(), zniwiarz()), ((20, 0, 40), 125, 40, 2000, 28), .5),
    'bok': (lambda: (otoczenie(), zniwiarz()), ((20, 0, 45), 55, 14, 760, 48), .5),
    'gora': (lambda: (otoczenie(False), zniwiarz()), ((10, 0, 0), -90, 89.9, 1100, 42), .4),
    'przod200': (lambda: (otoczenie(), zniwiarz()), ((320, 0, 60), 32, 22, 330, 55), .6),
    'huta200': (lambda: (otoczenie(), zniwiarz()), ((10, 0, 50), 60, 32, 300, 55), .6),
    'tyl200': (lambda: (otoczenie(), zniwiarz()), ((-290, 0, 35), 150, 26, 300, 55), .6),
    'ziemia': (lambda: (otoczenie(), zniwiarz()), ((330, 40, 55), 50, 2, 190, 62), .62),
}
for n in {s['nazwa'] for s in J['siatki']}:
    s = next(s for s in J['siatki'] if s['nazwa'] == n)
    r = max(b-a for a, b in zip(s['min'], s['max']))
    c = [(a+b)/2 for a, b in zip(s['min'], s['max'])]
    U[n] = (_sekcja(n), (c, 42, 28, r*1.55, 42), .62)
    U[n+'_g'] = (_sekcja(n), (c, 60, 60, r*1.45, 42), .62)
    U[n+'_t'] = (_sekcja(n), (c, 215, 25, r*1.5, 42), .62)
dod = os.path.join(REPO, '.tmp', 'blender', 'zniwiarz', 'ujecia.json')
if os.path.exists(dod):    # doraźne zbliżenia: {"nazwa": ["siatka" albo "zniwiarz", [cel], az, el, odl, fov, prop]}
    for n, (si, cel, az, el, od, fv, prop) in json.load(open(dod, encoding='utf8')).items():
        U[n] = ((lambda: (otoczenie(), zniwiarz())) if si == 'zniwiarz' else _sekcja(si), (cel, az, el, od, fv), prop)
os.makedirs(OUT, exist_ok=True)
osta = None
for u in UJ:
    f, k, prop = U[u]
    if osta != f.__code__ or f.__closure__:
        for o in list(sc.collection.objects):
            if o.type == 'MESH':
                bpy.data.objects.remove(o)
        f()
    osta = f.__code__
    kamera(*k)
    sc.render.resolution_x, sc.render.resolution_y = SZER, int(SZER*prop)
    sc.render.filepath = os.path.join(OUT, f'{u}{"" if LOD == 0 else f"_lod{LOD}"}{opc.get("dopisek", "")}')
    bpy.ops.render.render(write_still=True)
    print('RENDER', sc.render.filepath, flush=True)
