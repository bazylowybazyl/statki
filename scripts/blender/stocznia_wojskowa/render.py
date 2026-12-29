# RENDERY STOCZNI WOJSKOWEJ (Cycles, wspólna blokada karty, jedna scena na proces):
#   blender -b -t 6 --factory-startup --python-exit-code 1 --python scripts/blender/stocznia_wojskowa/render.py -- kadr=1 [szer=960] [probki=48] [dopisek=_a] [oko=x,b,z cel=x,b,z fov=50] [czesci=pochylnia,pirs]
# Wcześniej: `node scripts/blender/stocznia_wojskowa/dekoduj.mjs` i `python scripts/blender/stocznia_wojskowa/wregi.py`. Wynik: <repo>/.tmp/stocznia-wojskowa/<kadr><dopisek>.png.
import json
import sys
import time
from pathlib import Path

T0 = time.time(); sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import bpy
from mathutils import Matrix
import warsztat
from warsztat import Blokada, MiejsceBudowy, GRA, WY
import niebo, obraz
import kadry
from miary import S0
from scena import Scena

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); SZER = int(arg.get('szer', 960)); WYS = round(SZER * 9 / 16); niebo.MAPY = GRA / 'public/assets/planety/solar/earth'
_kula = niebo._kula; niebo._kula = lambda nazwa, r, n, m: _kula(nazwa, r, n // 2, m // 2)      # cztery razy mniej trójkątów kuli: krawędź tarczy odbiega o 60 m, a scena jest o 1 GB lżejsza
def log(*a): print(f'[stocznia {time.time() - T0:6.1f} s]', *a, flush=True)


class Miejsce(MiejsceBudowy):
    """Ta sama kolejka co scena ringu, tylko scena stoczni jest mniejsza (zmierzone 2,5 GB w pamięci i 5,4 GB zadeklarowane), więc prosi o mniej (rezerwa na rosnącą grę zostaje)."""
    def _pamiec(self): super()._pamiec(fiz=2.8, razem=6.0)


def szczyt():
    """Największa pamięć tego procesu [GB]: fizyczna i zadeklarowana."""
    import ctypes
    class M(ctypes.Structure): _fields_ = [('cb', ctypes.c_ulong), ('bledy', ctypes.c_ulong)] + [(k, ctypes.c_size_t) for k in ('szczyt', 'teraz', 'a', 'b', 'c', 'd', 'strony', 'stronySzczyt')]
    m = M(); m.cb = ctypes.sizeof(M); k = ctypes.windll.kernel32; k.GetCurrentProcess.restype = ctypes.c_void_p; k.K32GetProcessMemoryInfo(ctypes.c_void_p(k.GetCurrentProcess()), ctypes.byref(m), m.cb); return round(m.szczyt / 2 ** 30, 1), round(m.stronySzczyt / 2 ** 30, 1)


def cycles(probki):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = probki; c.use_adaptive_sampling = True; c.adaptive_threshold = .012; c.adaptive_min_samples = 24; c.time_limit = float(arg.get('limit', 120)); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 3, 3, 4, 24; c.sample_clamp_indirect = 4.0; c.sample_clamp_direct = 0; c.caustics_reflective = c.caustics_refractive = False; c.use_light_tree = True; c.blur_glossy = .6; sc.view_settings.view_transform = 'Raw'


def kamera(s, K):
    oko, cel = s.p(K['oko']), s.p(K['cel']); c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); s.kol.objects.link(k); c.sensor_fit = 'VERTICAL'; c.clip_start, c.clip_end = K.get('blisko', .002), 90000; c.angle = np.radians(K['fov']); n = lambda v: v / np.linalg.norm(v); f = n(cel - oko); g0 = s.m.kier(S0 + K['oko'][0], *K.get('pion', (0, 0, 1))); p = n(np.cross(f, g0)); g = np.cross(p, f); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = p, g, -f, oko; k.matrix_world = Matrix(M.tolist()); bpy.context.scene.camera = k
    if 'orto' in K: c.type = 'ORTHO'; c.sensor_fit = 'HORIZONTAL'; c.ortho_scale = K['orto']


def swiatlo_planu(s):
    """Plan to rysunek: lampa z góry z ukosa i równe tło, żeby było widać kształty. W kadrach gry takiego światła nie ma."""
    from mathutils import Vector
    l = bpy.data.lights.new('plan', 'SUN'); l.energy = 3.0; l.angle = .02; o = bpy.data.objects.new('plan', l); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((-.45, .55, 1.0)).to_track_quat('Z', 'Y'); s.kol.objects.link(o); w = bpy.data.worlds.new('plan'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .060, .085, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 4.0


def main():
    nr = arg.get('kadr', '1'); K = kadry.kadr(nr)
    for p in ('oko', 'cel'):
        if p in arg: K[p] = tuple(float(x) for x in arg[p].split(','))
    if 'fov' in arg: K['fov'] = float(arg['fov'])
    if 'czesci' in arg: K['czesci'] = arg['czesci'].split(',')
    bpy.ops.wm.read_factory_settings(use_empty=True); cycles(int(arg.get('probki', 48))); s = Scena(K['oko']); kamera(s, K); glob = [] if 'orto' in K else (niebo.gwiazdy(), niebo.ziemia(s.kol, s.m, K.get('lon', 52)))[1]; log('niebo')
    kadry.zbuduj(s, K, log)
    if 'orto' in K: swiatlo_planu(s)
    stoi = [o for o in s.kol.objects if o.type == 'MESH' and o not in glob]; _ = glob and (niebo.slonce(s.kol, s.m, stoi, stoi + glob[:1]), niebo.slonce(s.kol, s.m, glob[:1], glob[:1])); log('scena', len(s.kol.objects), 'obiektów,', s.lampy, 'lamp')
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = SZER, WYS; naz = arg.get('nazwa', K.get('plik', nr)) + arg.get('dopisek', ''); exr = WY / f'{naz}.exr'; f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; sc.render.filepath = str(exr)
    with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); log('render', round(time.time() - t, 1), 's')
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im); w = obraz.gotowy(px.reshape(WYS, SZER, 4)[..., :3], K.get('eksp', 1.1) * float(arg.get('eksp', 1)), K.get('bloom', .12))
    out = bpy.data.images.new('w', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = w; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{naz}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out)
    if arg.get('exr') != '1': exr.unlink()
    if arg.get('raport') == '1': (WY / f'{naz}.json').write_text(json.dumps({'moduly': s.trojkaty, 'egzemplarze': {str(k): v for k, v in s.ile.items()}, 'lampy': s.lampy, 'obiekty': len(s.kol.objects)}, ensure_ascii=False, indent=0), encoding='utf-8')
    log('zapisano', WY / f'{naz}.png', 'pamięć [GB]', szczyt())


with Miejsce(ile=2, log=log): main()
