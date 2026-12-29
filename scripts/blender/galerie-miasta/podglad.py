# -*- coding: utf-8 -*-
# PODGLĄD galerii z wyeksportowanych siatek (`eksport.py … podglad=<plik.blend>`): te same dane wierzchołków, które czyta materiał
# miasta, z uproszczonym rysunkiem ról. Służy do oceny układu i barw przed grą, nie zastępuje zrzutu z gry.
# Zamiast jednego modelu: `<scena.json>` = { obiekty: [[plik .blend albo .glb, x, y, obrót °], …], kadry: { nazwa: [cel, odległość, wysokość kątowa, kurs] }, droga }.
#   blender --factory-startup -b -t 2 --python scripts/blender/galerie-miasta/podglad.py -- <plik.blend> <katalog> [lod=0] [ujecia=gora,skos,wejscie] [pory=dzien,noc] [szer=1280] [probki=48] [szklo=1]
import json, math, os, sys
import bpy
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:]; P = dict(a.split('=', 1) for a in A[2:]); OUT = os.path.abspath(A[1]); os.makedirs(OUT, exist_ok=True)
LOD = P.get('lod', '0'); SZER = int(P.get('szer', 1280)); SZKLO = int(P.get('szklo', 1)); PROBKI = int(P.get('probki', 48))
UJECIA = {          # kamera miasta: kąt widzenia 40°; cel, odległość [m], wysokość kątowa, kurs [°] (0 — patrzy na +Y, od frontu)
    'gora': ((0, 0, 6), 95, 66, 26), 'skos': ((0, -1, 7), 92, 42, -32), 'miasto': ((0, 0, 8), 260, 45, 30), 'wejscie': ((0, -6, 8.5), 58, 13, 8), 'srodek': ((0, 0, 6.5), 44, 34, -20), 'przod': ((1.5, -13, 3), 34, 47, 24), 'tyl': ((-3, 13, 3), 34, 47, 150), 'pietro': ((9, -9, 7), 26, 30, 60)
}
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
def wczytaj(plik):
    """Węzeł `lod0` / `lod1` z pliku podglądu albo z modelu gry, z tymi samymi nazwami danych."""
    if plik.endswith('.blend'):
        with bpy.data.libraries.load(os.path.abspath(plik)) as (z, do): do.objects = ['lod' + LOD]
        o = do.objects[0]
    else:
        przed = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.abspath(plik)); nowe = [o for o in bpy.data.objects if o not in przed]; o = next(o for o in nowe if o.name.startswith('lod' + LOD))
        for x in nowe:
            if x is not o: bpy.data.objects.remove(x, do_unlink=True)
        for at in list(o.data.attributes):
            if at.name.upper() in ('_ROLA', '_PAR'): at.name = at.name.lower()
        if o.data.color_attributes and 'kolor' not in o.data.attributes: o.data.color_attributes[0].name = 'kolor'
        o.parent = None; o.matrix_world.identity()
    if not o.users_collection: sc.collection.objects.link(o)
    o.hide_render = o.hide_viewport = False; return o
if A[0].endswith('.json'):
    SC = json.load(open(A[0], encoding='utf-8')); OB = []
    def wygnij(o, kappa):          # gięcie po łuku drogi jak w grze (`giecieBudynkow.js`): front leży na okręgu o krzywiźnie kappa
        import numpy as np
        me = o.data = o.data.copy(); n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); yF = V[:, 1].min(); r = 1 / kappa - (V[:, 1] - yF); a = V[:, 0] * kappa; W = V.copy(); W[:, 0] = np.sin(a) * r; W[:, 1] = yF + 1 / kappa - np.cos(a) * r; me.vertices.foreach_set('co', W.ravel()); me.update()
    for plik, x, y, kat, *gie in SC['obiekty']:
        o = wczytaj(plik)
        if gie: wygnij(o, 1 / gie[0])
        o.location = (x, y, 0); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, math.radians(kat)); OB.append(o)
    ob = OB[0]; UJECIA = {k: tuple(tuple(v) if isinstance(v, list) else v for v in q) for k, q in SC['kadry'].items()}
else: SC = {}; ob = wczytaj(A[0]); OB = [ob]
if P.get('zestaw') == 'biuro':          # kadry w skali budynku: cel, odległość, wysokość kątowa, kurs
    N = [v.co for v in ob.data.vertices]; W = max(max(v.x for v in N) - min(v.x for v in N), max(v.y for v in N) - min(v.y for v in N)); G = max(v.y for v in N); H = max(v.z for v in N); W0 = W; W = max(W, H * 1.35)
    UJECIA = {'gora': ((0, 0, H * .3), W * 1.0 + 8, 55, 24), 'skos': ((0, 0, H * .35), W * .92 + 8, 33, -34), 'front': ((0, -G * .5, H * .45), W * .85 + 8, 10, 6), 'tyl': ((0, 0, H * .3), W * 1.2 + 10, 44, 152), 'gra': ((0, 0, H * .3), W * 2.4 + 30, 42, 30),
              'blisko': ((-W0 * .2, -G * .7, min(H * .35, 9)), 23, 26, 20), 'blisko2': ((W0 * .22, -G * .7, min(H * .35, 9)), 21, 20, -22), 'dach': ((W0 * .02, 0, H * .92), W0 * .62 + 12, 46, -14), 'polowa': ((0, -G * .8, H * .5), 34, 14, 18), 'srodek': ((0, 0, 2), W * .5 + 8, 50, 10), 'karta': ((0, 0, H * .44), max(W0 * 1.22, H * 1.75) + 12, 33, -33), 'cala': ((0, 0, H * .47), max(W0 * 1.5, H * 1.55 + max(0, W0 - 60) * .55) + 10, 20, -30), 'szczyt': ((0, 0, H * .93), W0 * 1.05 + 14, 38, -32), 'cokol': ((0, -G * .3, 12), W0 * 1.05 + 16, 34, -24)}
sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences
try: pr.compute_device_type = 'OPTIX'; pr.refresh_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in pr.devices]; sc.cycles.device = 'GPU'
except Exception as e: print('gpu niedostepne', e)
sc.cycles.samples = PROBKI; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 24; sc.render.resolution_x = SZER; sc.render.resolution_y = int(P.get('wys', SZER * 9 // 16)); sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'

m = bpy.data.materials.new('podglad'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new
def w(typ, **kw):
    n = nt.nodes.new(typ)
    for k, v in kw.items(): setattr(n, k, v)
    return n
def mat(op, a, b=None, c=None):
    n = w('ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: L(v, n.inputs[i])
    return n.outputs[0]
def kol(a, b, f):
    n = w('ShaderNodeMix', data_type='RGBA'); L(f, n.inputs[0]) if not isinstance(f, (int, float)) else setattr(n.inputs[0], 'default_value', f)
    for i, v in ((6, a), (7, b)):
        if isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
        else: L(v, n.inputs[i])
    return n.outputs[2]
def razy(a, k): n = w('ShaderNodeVectorMath', operation='SCALE'); L(a, n.inputs[0]); (L(k, n.inputs[3]) if not isinstance(k, (int, float)) else setattr(n.inputs[3], 'default_value', k)); return n.outputs[0]
def plus(a, b): n = w('ShaderNodeVectorMath', operation='ADD'); L(a, n.inputs[0]); L(b, n.inputs[1]); return n.outputs[0]
aK, aP, aR = (w('ShaderNodeAttribute', attribute_name=n) for n in ('kolor', '_par', '_rola')); xyzR = w('ShaderNodeSeparateXYZ'); L(aR.outputs['Vector'], xyzR.inputs[0]); xyzP = w('ShaderNodeSeparateXYZ'); L(aP.outputs['Vector'], xyzP.inputs[0])
rola = mat('MODULO', mat('ROUND', xyzR.outputs[0]), 32); idl = xyzR.outputs[1]; jest = lambda n: mat('COMPARE', rola, n, .5); px, py, pz = xyzP.outputs; baza = razy(aK.outputs['Color'], 2.0)
NOC = w('ShaderNodeValue'); NOC.name = 'NOC'; noc = NOC.outputs[0]; dz = mat('SUBTRACT', 1, noc)
los = w('ShaderNodeTexWhiteNoise', noise_dimensions='1D'); L(idl, los.inputs['W']); lh = los.outputs['Value']; lk = los.outputs['Color']
em = razy(baza, mat('MULTIPLY', mat('MULTIPLY', jest(11), mat('MULTIPLY', px, 5)), mat('ADD', noc, mat('MULTIPLY', dz, py))))
def swieci(r, barwa, moc, dzien):
    global em
    s = w('ShaderNodeCombineXYZ') if isinstance(barwa, tuple) else None
    if s:
        for i in range(3): s.inputs[i].default_value = barwa[i]
        b = s.outputs[0]
    else: b = barwa
    em = plus(em, razy(b, mat('MULTIPLY', jest(r), mat('MULTIPLY', moc, mat('ADD', noc, mat('MULTIPLY', dz, dzien))))))
swieci(22, (1, .62, .34), .62, .8); swieci(16, (.55, .25, .6), 1.2, .6); swieci(17, lk, .9, .45); swieci(4, (1, .73, .47), mat('MULTIPLY', mat('GREATER_THAN', lh, .45), .55), .08); swieci(23, (1, .74, .46), .8, .08); swieci(13, (1, .8, .52), .5, .1); swieci(3, (1, .66, .26), .8, 0.0)
for r, b in ((18, (0, .62, 1)), (19, (1, .02, .45)), (20, (1, .16, .06)), (21, (1, .42, .04))): swieci(r, b, 2.4, .16)
ciemne = mat('MINIMUM', 1, mat('ADD', mat('ADD', jest(4), jest(5)), mat('ADD', jest(23), mat('ADD', jest(22), jest(16))))); bz = kol(baza, (.03, .09, .10), ciemne); bz = kol(bz, (.70, .44, .11), jest(3)); bz = kol(bz, (.03, .045, .10), jest(10))
bs = w('ShaderNodeBsdfPrincipled'); L(bz, bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .5; L(em, bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 1.0
duza = mat('MAXIMUM', jest(31), mat('MULTIPLY', jest(14), mat('GREATER_THAN', mat('MULTIPLY', px, py), 16))); tr = w('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (.70, .80, .81, 1); gl = w('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .04; gl.inputs['Color'].default_value = (.8, .95, 1, 1); fr = w('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.45
sz = w('ShaderNodeMixShader'); L(mat('MINIMUM', mat('MULTIPLY', fr.outputs[0], 1.3), .5), sz.inputs[0]); L(tr.outputs[0], sz.inputs[1]); L(gl.outputs[0], sz.inputs[2]); lp = w('ShaderNodeLightPath'); cz = w('ShaderNodeBsdfTransparent'); sz2 = w('ShaderNodeMixShader'); L(lp.outputs['Is Shadow Ray'], sz2.inputs[0]); L(sz.outputs[0], sz2.inputs[1]); L(cz.outputs[0], sz2.inputs[2])
if SZKLO == 2:          # zasłona szkła jak w grze: przygasza wnętrze i dokłada błękit nieba (z kadrów `.tmp/szklo-miasta/zrzuty`)
    tr.inputs[0].default_value = (.58, .62, .62, 1); mg = w('ShaderNodeEmission'); mg.name = 'MGLA'; mg.inputs[0].default_value = (.045, .10, .125, 1); su = w('ShaderNodeAddShader'); L(tr.outputs[0], su.inputs[0]); L(mg.outputs[0], su.inputs[1]); L(su.outputs[0], sz.inputs[1])
# strona rysuje jedną stronę ściany: tył w podglądzie jest przezroczysty, więc dziury widać tak jak w grze
geo = w('ShaderNodeNewGeometry'); tyl = w('ShaderNodeBsdfTransparent'); jed = w('ShaderNodeMixShader'); L(geo.outputs['Backfacing'], jed.inputs[0]); L(bs.outputs[0], jed.inputs[1]); L(tyl.outputs[0], jed.inputs[2])
wy = w('ShaderNodeMixShader'); L(duza, wy.inputs[0]); L(jed.outputs[0], wy.inputs[1]); L((sz2 if SZKLO else tyl).outputs[0], wy.inputs[2]); ko = w('ShaderNodeOutputMaterial'); L(wy.outputs[0], ko.inputs[0]); [(o.data.materials.clear(), o.data.materials.append(m)) for o in OB]

for x0, x1, y0, y1, k in SC.get('plyty', []):          # ulica i chodniki sceny
    pm = bpy.data.materials.new('plyta'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*k, 1); bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, .02 + .004 * len(bpy.data.materials))); q = bpy.context.object; q.scale = (x1 - x0, y1 - y0, 1); q.data.materials.append(pm)
gm = bpy.data.materials.new('grunt'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .17, .14, 1); bpy.ops.mesh.primitive_plane_add(size=4000); bpy.context.object.data.materials.append(gm)
if 'stok' in P:          # grunt opada ku ulicy (−Y) od tylnej krawędzi działki, jak pod rezydencją na zboczu
    q = bpy.context.object; q.location = (0, max(v.co.y for v in ob.data.vertices) + .3, -.02); q.rotation_euler = (math.atan(float(P['stok'])), 0, 0); gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.09, .13, .05, 1)
sl = bpy.data.lights.new('slonce', 'SUN'); sl.angle = math.radians(.6); so = bpy.data.objects.new('slonce', sl); sc.collection.objects.link(so); so.rotation_euler = (math.radians(40), 0, math.radians(-38)); sw = bpy.data.worlds.new('niebo'); sc.world = sw; sw.use_nodes = True; tlo = sw.node_tree.nodes['Background']
ka = bpy.data.cameras.new('k'); ko_ = bpy.data.objects.new('k', ka); sc.collection.objects.link(ko_); sc.camera = ko_; ka.lens_unit = 'FOV'; ka.sensor_fit = 'VERTICAL'; ka.clip_end = 5000
for pora in P.get('pory', 'dzien,noc').split(','):
    n = pora == 'noc'; NOC.outputs[0].default_value = float(n); sl.energy = .05 if n else 3.4; sl.color = (.6, .75, 1) if n else (1, .93, .82); tlo.inputs[0].default_value = (.010, .016, .032, 1) if n else (.40, .56, .82, 1); tlo.inputs[1].default_value = .5 if n else .75; sc.view_settings.exposure = .2 if n else -.35
    if SZKLO == 2: nt.nodes['MGLA'].inputs[1].default_value = .08 if n else 1.0
    for u in P.get('ujecia', 'gora,skos,wejscie').split(','):
        cel, d, el, kurs = UJECIA[u]; e, k = math.radians(el), math.radians(kurs); f = Vector((math.sin(k) * math.cos(e), math.cos(k) * math.cos(e), -math.sin(e))); ko_.location = Vector(cel) - f * d; ko_.rotation_euler = f.to_track_quat('-Z', 'Y').to_euler(); ka.angle = math.radians(40)
        sc.render.filepath = os.path.join(OUT, '%s-%s%s.png' % (u, pora, '' if LOD == '0' else '-lod' + LOD)); bpy.ops.render.render(write_still=True); print('KADR', sc.render.filepath, flush=True)
print('KONIEC', flush=True)
