# ŹRÓDŁO WELONU · render projektu w Blenderze: bryła na tle prawdziwych modeli Palma Nova, w świetle jak w grze (Cycles, wspólna blokada karty).
#   node scripts/blender/tor21/miasto-b/welon/kontekst.mjs
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/miasto-b/welon/podglad.py -- [model=zestaw | plik.py:funkcja] [kadr=kanal,laguna] [szer=960] [probki=48] [wy=katalog] [dopisek=_1] [noc=1]
# Własny kadr: moj=nazwa:x,g,h:x,g,h:kąt. Osie planu (x, g, h) → sceny (x, −g, h), jednostka 100 m.
import importlib.util
import json
import sys
import time
from pathlib import Path
import numpy as np

T0 = time.time(); TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU)]; sys.path.append(str(TU.parents[1] / 'wspolne')); sys.path.append(str(TU.parents[2] / 'ring_tn'))
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402
from blokada import Blokada, MiejsceBudowy  # noqa: E402
import obraz  # noqa: E402

REPO = TU.parents[4]; arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); DANE = Path(arg.get('dane', REPO / '.tmp/welon/dane')); WY = Path(arg.get('wy', REPO / '.tmp/welon/blender')); WY.mkdir(parents=True, exist_ok=True)
SZER = int(arg.get('szer', 960)); WYS = round(SZER * 9 / 16); NOC = arg.get('noc') == '1'; X0, SK = 18780.0, .01
KADRY = dict(kanal=((9000, -2400, 1400), (18780, 10400, 3000), 50), laguna=((11500, 2600, 500), (18780, 10400, 2500), 50), rampa=((1500, -5200, 2300), (13000, 3500, 700), 50), bok=((27500, 10600, 2600), (18780, 10900, 2600), 40), tyl=((23500, 19500, 5200), (18780, 11000, 2600), 45), zrodlo=((16900, 7300, 5400), (18780, 10800, 4000), 45), pompy=((17000, 9000, 2900), (18100, 11700, 2300), 45), daleko=((-9000, -9000, 6000), (15000, 7000, 1500), 40))
if 'moj' in arg:
    for q in arg['moj'].split(';'): n, o, c, f = q.split(':'); KADRY[n] = (tuple(map(float, o.split(','))), tuple(map(float, c.split(','))), float(f))
def log(*a): print(f'[welon {time.time() - T0:6.1f} s]', *a, flush=True)
def sc(P): P = np.asarray(P, float); return np.stack([(P[..., 0] - X0) * SK, -P[..., 1] * SK, P[..., 2] * SK], -1)


def siatka(nazwa, V, F, mat, C=None, gladko=True, N=None):
    me = bpy.data.meshes.new(nazwa); V = np.asarray(V, np.float32); F = np.asarray(F, np.int32).reshape(-1, 3); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32)); me.update()
    if C is not None: a = me.attributes.new('kol', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.asarray(C, np.float32).ravel())
    if N is not None: me.normals_split_custom_set(np.asarray(N, float)[F.ravel()].tolist())
    me.materials.append(mat); o = bpy.data.objects.new(nazwa, me); bpy.context.scene.collection.objects.link(o); return o


def wezly(nazwa): m = bpy.data.materials.new(nazwa); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return m, t
def dodaj(t, typ, wej=(), **w):
    n = t.nodes.new(typ)
    for k, v in w.items(): setattr(n, k, v)
    for k, v in (wej.items() if isinstance(wej, dict) else enumerate(wej)):
        if v is None: continue
        if isinstance(v, bpy.types.NodeSocket): t.links.new(v, n.inputs[k])
        else: n.inputs[k].default_value = v
    return n
def mat_(t, op, a, b=None, c=None): return dodaj(t, 'ShaderNodeMath', (a, b, c), operation=op).outputs[0]


def material_miasta():
    """Kody wspólnego materiału miasta: 0,17 mosiądz, 0,35 okna, 0,52 lustro, 0,81 i więcej — źródła światła."""
    m, t = wezly('miasto'); a = dodaj(t, 'ShaderNodeAttribute', attribute_name='kol'); k = a.outputs['Alpha']; pas = lambda s, r: mat_(t, 'LESS_THAN', mat_(t, 'ABSOLUTE', mat_(t, 'SUBTRACT', k, s)), r); met, okna, woda, swieci = pas(.17, .03), pas(.35, .03), pas(.52, .012), mat_(t, 'GREATER_THAN', k, .55)
    fas = mat_(t, 'MULTIPLY', mat_(t, 'GREATER_THAN', k, .286), mat_(t, 'LESS_THAN', k, .318)); geo = dodaj(t, 'ShaderNodeNewGeometry'); sz = dodaj(t, 'ShaderNodeSeparateXYZ', (geo.outputs['Position'],)); pasy = mat_(t, 'GREATER_THAN', mat_(t, 'FRACT', mat_(t, 'DIVIDE', sz.outputs[2], .14)), .45)
    szor = mat_(t, 'SUBTRACT', .46, mat_(t, 'MULTIPLY', mat_(t, 'ADD', met, mat_(t, 'ADD', woda, okna)), .24)); sila = mat_(t, 'ADD', mat_(t, 'MULTIPLY', swieci, mat_(t, 'MULTIPLY_ADD', mat_(t, 'GREATER_THAN', k, .98), 4.0, 1.9)), mat_(t, 'MULTIPLY', mat_(t, 'ADD', okna, mat_(t, 'MULTIPLY', fas, pasy)), .35))
    barwa_e = dodaj(t, 'ShaderNodeMix', data_type='RGBA'); t.links.new(swieci, barwa_e.inputs[0]); barwa_e.inputs[6].default_value = (1, .55, .24, 1); t.links.new(a.outputs['Color'], barwa_e.inputs[7])
    b = dodaj(t, 'ShaderNodeBsdfPrincipled', {'Base Color': a.outputs['Color'], 'Roughness': szor, 'Metallic': met, 'Specular IOR Level': .4, 'Emission Color': barwa_e.outputs[2], 'Emission Strength': sila}); dodaj(t, 'ShaderNodeOutputMaterial', (b.outputs[0],)); return m


def prosty(nazwa, barwa, szor=.6, szum=None, odb=.3):
    m, t = wezly(nazwa); b = dodaj(t, 'ShaderNodeBsdfPrincipled', {'Base Color': (*barwa, 1), 'Roughness': szor, 'Specular IOR Level': odb})
    if szum: g = dodaj(t, 'ShaderNodeNewGeometry'); n = dodaj(t, 'ShaderNodeTexNoise', {'Vector': g.outputs['Position'], 'Scale': szum[0], 'Detail': 6}); r = dodaj(t, 'ShaderNodeMix', data_type='RGBA'); t.links.new(n.outputs[0], r.inputs[0]); r.inputs[6].default_value = (*(v * szum[1] for v in barwa), 1); r.inputs[7].default_value = (*(v * szum[2] for v in barwa), 1); t.links.new(r.outputs[2], b.inputs['Base Color'])
    dodaj(t, 'ShaderNodeOutputMaterial', (b.outputs[0],)); return m


def material_wody():
    """Woda spadająca: kol = (w poprzek −1…1 → 0…1, droga [km], siła, ziarno)."""
    m, t = wezly('spadek'); a = dodaj(t, 'ShaderNodeAttribute', attribute_name='kol'); s = dodaj(t, 'ShaderNodeSeparateColor', (a.outputs['Color'],)); u, dr, sila = s.outputs; z = a.outputs['Alpha']
    v = dodaj(t, 'ShaderNodeCombineXYZ', (mat_(t, 'MULTIPLY', u, 34), mat_(t, 'MULTIPLY', dr, 2.2), mat_(t, 'MULTIPLY', z, 50))); n = dodaj(t, 'ShaderNodeTexNoise', {'Vector': v.outputs[0], 'Scale': 1.0, 'Detail': 6, 'Roughness': .62}); kr = mat_(t, 'ABSOLUTE', mat_(t, 'MULTIPLY_ADD', u, 2, -1)); w = mat_(t, 'MULTIPLY_ADD', n.outputs[0], 2.6, -.75)
    al = dodaj(t, 'ShaderNodeClamp', (mat_(t, 'MULTIPLY', mat_(t, 'MULTIPLY', mat_(t, 'ADD', w, sila), mat_(t, 'SUBTRACT', 1, mat_(t, 'POWER', kr, 7))), .8),)).outputs[0]; ko = dodaj(t, 'ShaderNodeMix', data_type='RGBA'); t.links.new(n.outputs[0], ko.inputs[0]); ko.inputs[6].default_value = (.42, .62, .70, 1); ko.inputs[7].default_value = (.93, .97, 1, 1)
    b = dodaj(t, 'ShaderNodeBsdfPrincipled', {'Base Color': ko.outputs[2], 'Roughness': .7, 'Alpha': al, 'Emission Color': (.6, .8, .9, 1), 'Emission Strength': .10}); dodaj(t, 'ShaderNodeOutputMaterial', (b.outputs[0],)); return m


def otoczenie():
    O = json.loads((DANE / 'miasto.json').read_text()); B = (DANE / 'miasto.bin').read_bytes(); n, i, g = O['wierzcholki'], O['indeksy'], O['grunt']; o = 0
    P = np.frombuffer(B, np.float32, n * 3, o).reshape(-1, 3); o += n * 12; C = np.frombuffer(B, np.uint8, n * 4, o).reshape(-1, 4) / 255; o += n * 4; I = np.frombuffer(B, np.uint32, i, o); o += i * 4; G = np.frombuffer(B, np.float32, g['nx'] * g['ng'] * 2, o).reshape(g['ng'], g['nx'], 2)
    siatka('miasto', sc(P), I, material_miasta(), np.column_stack([C[:, :3] ** 2, C[:, 3]])); x, y = np.meshgrid(g['x0'] + np.arange(g['nx']) * g['krok'], g['g0'] + np.arange(g['ng']) * g['krok']); k = np.arange(g['nx'] * g['ng']).reshape(g['ng'], g['nx']); F = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)
    lad = np.where(G[..., 1] > -9000, G[..., 1] - 30, G[..., 0]); siatka('wzgórza', sc(np.stack([x, y, lad], -1).reshape(-1, 3)), F, prosty('las', (.030, .075, .018), .95, (3.5, .45, 1.6), .1)); lustro = np.where(G[..., 1] > -9000, G[..., 1], -200); siatka('laguna', sc(np.stack([x, y, lustro], -1).reshape(-1, 3)), F, prosty('woda', (.012, .15, .22), .12, (.02, .5, 1.7), .5))
    w = [(-60000, 0), (60000, 0), (60000, 22100), (-60000, 22100)]; siatka('płyta', sc([(a, b, -160) for a, b in w]), [(0, 1, 2), (0, 2, 3)], prosty('płyta', (.20, .19, .17), .7, (.5, .7, 1.3)))
    w = [(-60000, -440), (60000, -440), (60000, -9000), (-60000, -9000)]; siatka('port', sc([(a, b, -300) for a, b in w]), [(0, 1, 2), (0, 2, 3)], prosty('port', (.10, .095, .09), .6)); log('otoczenie', n)


def planeta(noc):
    r = 6.78e6; bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=6.371e6 * SK, location=(0, -(r - 2160) * SK, -419 * SK)); o = bpy.context.object; bpy.ops.object.shade_smooth(); m, t = wezly('Ziemia'); g = dodaj(t, 'ShaderNodeTexCoord'); n = dodaj(t, 'ShaderNodeTexNoise', {'Vector': g.outputs['Object'], 'Scale': 9 / (6.371e6 * SK), 'Detail': 9, 'Roughness': .62, 'Distortion': .7}); c = dodaj(t, 'ShaderNodeMix', data_type='RGBA'); t.links.new(dodaj(t, 'ShaderNodeClamp', (mat_(t, 'MULTIPLY_ADD', n.outputs[0], 5, -2.4),)).outputs[0], c.inputs[0]); c.inputs[6].default_value = (.018, .055, .16, 1); c.inputs[7].default_value = (.55, .60, .66, 1)
    e = dodaj(t, 'ShaderNodeEmission', (c.outputs[2], .03 if noc else .62)); dodaj(t, 'ShaderNodeOutputMaterial', (e.outputs[0],)); o.data.materials.append(m); o.visible_shadow = False


def welon(lip, pol, kat=0.0, rzut=100.0):
    """Spadająca woda od wargi do dzisiejszej stopy: trzy tafle i pył, jak w grze."""
    M = material_wody(); x0, g0, h0 = lip; dol = 1375.0; n = 90; s = np.linspace(0, 1, n); h = h0 + 8 - (h0 - dol) * s; y = -rzut * np.sqrt(s); ck, sk = np.cos(np.radians(kat)), np.sin(np.radians(kat)); g = g0 + y * ck; u = np.linspace(-1, 1, 25)
    for i, (m, k, og, sila) in enumerate(((1.0, 60, 22, .62), (.86, 46, 4, .5), (.64, 40, -14, .4), (1.12, 210, 8, -.12))):
        w = pol * m + k * s; a, b_ = w[:, None] * u, (y + og)[:, None] - 26 * (1 - u ** 2); P = np.stack([X0 + x0 + a * ck - b_ * sk, g0 + a * sk + b_ * ck, np.broadcast_to(h[:, None], (n, 25))], -1); C = np.stack([np.broadcast_to((u + 1) / 2, (n, 25)) * pol * m / 290, np.broadcast_to((s * (h0 - dol) / 1000)[:, None], (n, 25)), np.full((n, 25), sila) * (1 - .5 * s[:, None]), np.full((n, 25), .1 + i * .2)], -1); k_ = np.arange(n * 25).reshape(n, 25); F = np.stack([k_[:-1, :-1], k_[:-1, 1:], k_[1:, 1:], k_[:-1, :-1], k_[1:, 1:], k_[1:, :-1]], -1).reshape(-1, 3)
        siatka(f'welon {i}', sc(P.reshape(-1, 3)), F, M, C.reshape(-1, 4))
    m, t = wezly('mgła'); v = dodaj(t, 'ShaderNodeVolumePrincipled', {'Color': (.95, .98, 1, 1), 'Density': .0}); g_ = dodaj(t, 'ShaderNodeTexCoord'); d = dodaj(t, 'ShaderNodeVectorMath', (g_.outputs['Object'],), operation='LENGTH'); nz = dodaj(t, 'ShaderNodeTexNoise', {'Vector': g_.outputs['Object'], 'Scale': 3.2, 'Detail': 5}); t.links.new(dodaj(t, 'ShaderNodeClamp', (mat_(t, 'MULTIPLY', mat_(t, 'SUBTRACT', mat_(t, 'ADD', nz.outputs[0], .25), d.outputs['Value']), 1.1), 0, 5)).outputs[0], v.inputs['Density']); out = dodaj(t, 'ShaderNodeOutputMaterial'); t.links.new(v.outputs[0], out.inputs['Volume'])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=tuple(sc((X0 + x0 + rzut * sk, g[-1], dol + 60)))); o = bpy.context.object; o.scale = (6.2, 4.4, 4.2); o.data.materials.append(m)


def scena():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = int(arg.get('probki', 48)); c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces, c.volume_bounces = 5, 2, 2, 24, 1; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False; s.view_settings.view_transform = 'Raw'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .42, .62, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .012 if NOC else .16; w.cycles_visibility.camera = False
    if not NOC: l = bpy.data.lights.new('Słońce', 'SUN'); l.energy = 3.3; l.color = (1, .955, .88); l.angle = .01; o = bpy.data.objects.new('Słońce', l); s.collection.objects.link(o); d = np.array([-.42, .50, .756]); z = d / np.linalg.norm(d); x = np.cross((0, 0, 1), z); x /= np.linalg.norm(x); y = np.cross(z, x); o.matrix_world = Matrix([[*r, 0] for r in np.stack([x, y, z], 1)] + [[0, 0, 0, 1]])
    planeta(NOC); otoczenie(); return s


def bryla(opis):
    """„zestaw” — model gry; „plik.py:funkcja” — szybka bryła (Siatka, dict(lip, pol))."""
    if opis == 'zestaw': import zestaw; b, o = zestaw.podglad()
    else: plik, f = opis.rsplit(':', 1); q = importlib.util.spec_from_file_location('warianty', plik); m = importlib.util.module_from_spec(q); q.loader.exec_module(m); b, o = getattr(m, f)()
    P, N, C = (np.concatenate(q).reshape(-1, k) for q, k in ((b.P, 3), (b.N, 3), (b.C, 4))); V = P.copy(); V[:, 0] += X0; F = np.arange(len(V)).reshape(-1, 3)[:, ::-1]; Ns = N * (1, -1, 1); wo = np.abs(C[:, 3] - .88) < .004; f = wo.reshape(-1, 3)[:, 0]; M = material_miasta()
    siatka('źródło', sc(V), F[~f], M, C, N=Ns); log(opis, 'trójkątów', len(F))
    if f.any(): siatka('woda w szybach', sc(V), F[f], prosty('woda w górę', (.55, .78, .85), .35, (4, .8, 1.25)), C, N=Ns)
    welon(**o)


def renderuj(s, nazwa, kadr):
    o, c, fov = kadr; cam = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', cam); s.collection.objects.link(k); s.camera = k; cam.sensor_fit = 'VERTICAL'; cam.angle = np.radians(fov); cam.clip_start, cam.clip_end = .2, 3e6; a, b = sc(o), sc(c); z = a - b; z /= np.linalg.norm(z); x = np.cross((0, 0, 1), z); x /= np.linalg.norm(x); y = np.cross(z, x); k.matrix_world = Matrix([[*r, t] for r, t in zip(np.stack([x, y, z], 1), a)] + [[0, 0, 0, 1]])
    s.render.resolution_x, s.render.resolution_y = SZER, WYS; f = s.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; exr = WY / f'{nazwa}.exr'; s.render.filepath = str(exr)
    with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); log(nazwa, round(time.time() - t, 1), 's')
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im); w = obraz.gotowy(px.reshape(WYS, SZER, 4)[..., :3], float(arg.get('ekspozycja', 1))); out = bpy.data.images.new('w', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = w; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{nazwa}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); exr.unlink()


with MiejsceBudowy(ile=2, log=log):
    for m in arg.get('model', 'zestaw').split(','):
        s = scena(); bryla(m); n = m.rsplit(':', 1)[-1] if ':' in m else 'welon'
        for q in arg.get('kadr', 'kanal,laguna').split(','): renderuj(s, f'{n}-{q}{"-noc" if NOC else ""}{arg.get("dopisek", "")}', KADRY[q])
log('koniec')
