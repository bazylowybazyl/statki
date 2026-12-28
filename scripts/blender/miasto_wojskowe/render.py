# RENDERY MIASTA WOJSKOWEGO (Cycles na procesorze, jeden Blender naraz):
#   blender -b -t 6 --factory-startup --python-exit-code 1 --python scripts/blender/miasto_wojskowe/render.py -- kadr=lot|aleja|plac|doki|przeladunek [szer=960] [probki=32] [dopisek=-a] [oko=x,y,h cel=x,y,h fov=40] [bez=ruch,ring]
# Zapisuje surowy obraz z przebiegami do proby/<kadr>.exr; `odszum.py` robi z niego PNG w osobnym procesie, już bez sceny w pamięci.
# Wcześniej: `node scripts/miasto-wojskowe/uklad.mjs` i `modele.mjs`, `node scripts/ring-teren/obraz.mjs … okna=…/teren.bin`. Osie: warsztat_m.py. Wynik: .tmp/miasto-wojskowe/<kadr>.png
import json
import sys
import time
from pathlib import Path

T0 = time.time(); sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import bpy
from mathutils import Matrix
import warsztat_m as WM
from warsztat_m import MIEJSCE, WY, MiejsceBudowy, scena, baza
import niebo
import scena_m
from scena_m import Miasto, WLASNE, log

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); SZER = int(arg.get('szer', 960)); WYS = int(arg.get('wys', round(SZER * 9 / 16))); BEZ = arg.get('bez', '').split(',')
KADRY = {
    'lot': dict(plik='2-z-wysokosci', oko=(-88000, -3800, 12500), cel=(0, -700, 1800), fov=54, lon=170, progi=(0, 30000), blisko=0, szyk=[('aquila', -81800, -5900, 10700, 0.0), ('pancernik', -80500, -4900, 10550, 0.0), ('pancernik', -81100, -7500, 10650, 0.0), ('niszczyciel', -79200, -5800, 10500, 0.0), ('niszczyciel', -79600, -6900, 10450, 0.0)]),
    'aleja': dict(plik='3-aleja', oko=(2150, 23600, 640), cel=(300, 0, 1000), fov=48, lon=170, progi=(1100, 20000), okret=('aquila', 20600, 480)),
    'plac': dict(plik='4-plac', oko=(-1500, -2550, 1050), cel=(330, 900, 1230), fov=64, lon=170, progi=(1200, 20000)),
    'doki': dict(plik='5-doki', oko=(-15300, -81300, 3900), cel=(-9300, -61000, 950), fov=52, lon=52, szyk=[('aquila', -9900, -76300, 760, 1.60), ('niszczyciel', -9000, -78300, 900, 1.62), ('statek-220', -12000, -78900, 1100, 1.6)]),
    'przeladunek': dict(plik='5b-przeladunek', oko=(-30300, -80300, 2500), cel=(-23400, -63500, 250), fov=50, lon=52, progi=(1500, 24000), szyk=[('m03', -27300, -77600, 520, 1.57), ('m03', -24900, -78900, 900, 1.57), ('statek-220', -28400, -78000, 760, 1.6)]),
}


class Pamiec(MiejsceBudowy):
    def _pamiec(self): super()._pamiec(fiz=1.6, razem=5.0)


def szczyt():
    """Największa pamięć tego procesu [GB]: fizyczna i zadeklarowana."""
    import ctypes
    class M(ctypes.Structure): _fields_ = [('cb', ctypes.c_ulong), ('bledy', ctypes.c_ulong)] + [(k, ctypes.c_size_t) for k in ('szczyt', 'teraz', 'a', 'b', 'c', 'd', 'strony', 'stronySzczyt')]
    m = M(); m.cb = ctypes.sizeof(M); k = ctypes.windll.kernel32; k.GetCurrentProcess.restype = ctypes.c_void_p; k.K32GetProcessMemoryInfo(ctypes.c_void_p(k.GetCurrentProcess()), ctypes.byref(m), m.cb); return round(m.szczyt / 2 ** 30, 1), round(m.stronySzczyt / 2 ** 30, 1)


def cycles(probki):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = probki; c.use_adaptive_sampling = True; c.adaptive_threshold = float(arg.get('prog', .02)); c.adaptive_min_samples = 12; c.use_denoising = False; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = False; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'; c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 2, 2, 2, 8; c.sample_clamp_indirect = 2.0; c.caustics_reflective = c.caustics_refractive = False; c.use_light_tree = False; c.blur_glossy = 1.0; sc.view_settings.view_transform = 'Raw'; sc.render.use_persistent_data = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6


def main():
    K = dict(KADRY[arg.get('kadr', 'lot')]); [K.__setitem__(p, tuple(float(x) for x in arg[p].split(','))) for p in ('oko', 'cel') if p in arg]; K['fov'] = float(arg.get('fov', K['fov'])); K['lon'] = float(arg.get('lon', K['lon'])); bpy.ops.wm.read_factory_settings(use_empty=True); cycles(int(arg.get('probki', 32))); sc = bpy.context.scene; kol = sc.collection; sc.render.resolution_x, sc.render.resolution_y = SZER, WYS
    m = Miasto(K['oko'], K['cel'], K['fov'], SZER / WYS, kol, K.get('progi', (2600, 30000)), K.get('blisko', 5200)); m.wlasne = WLASNE; c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); kol.objects.link(k); c.sensor_fit = 'VERTICAL'; c.clip_start, c.clip_end = .01, 90000; c.angle = np.radians(K['fov']); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = m.r, m.g, -m.f, m.O; k.matrix_world = Matrix(M.tolist()); sc.camera = k
    import tworzywa_m as T
    T.niebo_miasta(kol); niebo.SLONCE = 1.48; niebo.MAPY = Path(__file__).resolve().parents[3] / 'public/assets/planety/solar/earth'; _kula = niebo._kula; niebo._kula = lambda n, r, a, b: _kula(n, r, a // 2, b // 2); glob = [] if 'ziemia' in BEZ else niebo.ziemia(kol, MIEJSCE, K['lon']); [im.scale(*((2048, 1024) if any(q in im.name for q in ('night', 'water')) else (4096, 2048))) for im in bpy.data.images if im.size[0] > 4096]
    for o in glob: o.visible_diffuse = False; o.visible_shadow = False
    log('niebo'); m.teren()
    for czesc in ('kwartaly', 'wieze', 'drogi', 'plac', 'doki', 'ruch'):
        if czesc not in BEZ: getattr(m, czesc)()
    if K.get('okret') and 'okret' not in BEZ: n, y, h = K['okret']; al = m.osie['glowna']; x = float(np.interp(-y, -al[:, 1], al[:, 0])); x2 = float(np.interp(-(y - 2000), -al[:, 1], al[:, 0])); m.wstaw(n, 0, [[x, y, h]], [np.arctan2(-2000, x2 - x)])
    for n, x, y, h, kat in K.get('szyk', ()): m.wstaw(n, 0, [[x, y, h]], [kat])
    if 'reda' in K: x, y, h, kat = K['reda']; m.wstaw('augusta!', 0, [[x, y, h]], [kat])      # superkapitał nie mieści się w alei, stoi na redzie
    m.rozstaw()
    if 'ring' not in BEZ: import otoczenie; otoczenie.ring(m, kol)
    g = {o.name for o in glob}; stoi = [o for o in kol.objects if o.type == 'MESH' and o.name not in g]; niebo.slonce(kol, MIEJSCE, stoi, stoi); glob and niebo.slonce(kol, MIEJSCE, glob[:1], glob[:1]); m.M = m._okna = None; import gc; gc.collect(); log('scena', len(kol.objects), 'obiektów, pamięć [GB]', szczyt())
    naz = arg.get('nazwa', K['plik']) + arg.get('dopisek', ''); exr = WY / 'proby' / f'{naz}.exr'; print('PLIK', naz, flush=True); exr.parent.mkdir(exist_ok=True); f = sc.render.image_settings; f.media_type = 'MULTI_LAYER_IMAGE'; f.file_format = 'OPEN_EXR_MULTILAYER'; f.color_depth = '16'; sc.render.filepath = str(exr); sc.view_layers[0].cycles.denoising_store_passes = True; t = time.time(); bpy.ops.render.render(write_still=True); log('render', round(time.time() - t, 1), 's, pamięć [GB]', szczyt())
    (WY / 'proby' / f'{naz}.json').write_text(json.dumps(dict(kadr=K, domy=getattr(m, 'domy_widac', 0), egzemplarze=m.ile), ensure_ascii=False, indent=0, default=list), encoding='utf-8')

with Pamiec(ile=2, log=log): main()
