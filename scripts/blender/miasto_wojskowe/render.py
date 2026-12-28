# RENDERY MIASTA WOJSKOWEGO (Cycles na procesorze, jeden Blender naraz):
#   blender -b -t 6 --factory-startup --python-exit-code 1 --python scripts/blender/miasto_wojskowe/render.py -- kadr=lot [szer=960] [probki=32] [dopisek=-a] [oko=x,y,h cel=x,y,h fov=40] [bez=ruch,ring]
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
import niebo, obraz
import scena_m
from scena_m import Miasto, WLASNE, log

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); SZER = int(arg.get('szer', 960)); WYS = int(arg.get('wys', round(SZER * 9 / 16))); BEZ = arg.get('bez', '').split(',')
KADRY = {
    'lot': dict(plik='2-z-wysokosci', oko=(-96000, -6000, 34000), cel=(-4000, -2500, 0), fov=40, lon=52, progi=(0, 30000), blisko=0),
    'aleja': dict(plik='3-aleja', oko=(1500, 24500, 1020), cel=(300, 0, 1150), fov=46, lon=52, okret=('aquila', 21800, 830)),
    'plac': dict(plik='4-plac', oko=(-1750, -2500, 1250), cel=(420, 700, 620), fov=56, lon=52),
    'doki': dict(plik='5-doki', oko=(-19000, -83500, 3400), cel=(-3500, -60000, 900), fov=46, lon=52),
}


class Pamiec(MiejsceBudowy):
    def _pamiec(self): super()._pamiec(fiz=4.0, razem=9.0)


def cycles(probki):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = probki; c.use_adaptive_sampling = True; c.adaptive_threshold = float(arg.get('prog', .02)); c.adaptive_min_samples = 12; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = False; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'; c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 2, 2, 2, 8; c.sample_clamp_indirect = 2.0; c.caustics_reflective = c.caustics_refractive = False; c.use_light_tree = False; c.blur_glossy = 1.0; sc.view_settings.view_transform = 'Raw'; sc.render.use_persistent_data = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6


def main():
    K = dict(KADRY[arg.get('kadr', 'lot')]); [K.__setitem__(p, tuple(float(x) for x in arg[p].split(','))) for p in ('oko', 'cel') if p in arg]; K['fov'] = float(arg.get('fov', K['fov'])); bpy.ops.wm.read_factory_settings(use_empty=True); cycles(int(arg.get('probki', 32))); sc = bpy.context.scene; kol = sc.collection; sc.render.resolution_x, sc.render.resolution_y = SZER, WYS
    m = Miasto(K['oko'], K['cel'], K['fov'], SZER / WYS, kol, K.get('progi', (2600, 30000)), K.get('blisko', 5200)); m.wlasne = WLASNE; c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); kol.objects.link(k); c.sensor_fit = 'VERTICAL'; c.clip_start, c.clip_end = .01, 90000; c.angle = np.radians(K['fov']); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = m.r, m.g, -m.f, m.O; k.matrix_world = Matrix(M.tolist()); sc.camera = k
    import tworzywa_m as T
    T.niebo_miasta(kol); niebo.SLONCE = 1.48; niebo.MAPY = Path(__file__).resolve().parents[3] / 'public/assets/planety/solar/earth'; _kula = niebo._kula; niebo._kula = lambda n, r, a, b: _kula(n, r, a // 2, b // 2); glob = niebo.ziemia(kol, MIEJSCE, K['lon'])
    for o in glob: o.visible_diffuse = False; o.visible_shadow = False
    log('niebo'); m.teren()
    for czesc in ('kwartaly', 'wieze', 'drogi', 'plac', 'doki', 'ruch'):
        if czesc not in BEZ: getattr(m, czesc)()
    if K.get('okret') and 'okret' not in BEZ: n, y, h = K['okret']; al = m.osie['glowna']; x = float(np.interp(-y, -al[:, 1], al[:, 0])); x2 = float(np.interp(-(y - 2000), -al[:, 1], al[:, 0])); m.wstaw(n, 0, [[x, y, h]], [np.arctan2(-2000, x2 - x)])
    m.rozstaw()
    if 'ring' not in BEZ: import otoczenie; otoczenie.ring(m, kol)
    g = {o.name for o in glob}; stoi = [o for o in kol.objects if o.type == 'MESH' and o.name not in g]; niebo.slonce(kol, MIEJSCE, stoi, stoi); niebo.slonce(kol, MIEJSCE, glob[:1], glob[:1]); log('scena', len(kol.objects), 'obiektów')
    naz = arg.get('nazwa', K['plik']) + arg.get('dopisek', ''); exr = WY / 'proby' / f'{naz}.exr'; exr.parent.mkdir(exist_ok=True); f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; sc.render.filepath = str(exr); t = time.time(); bpy.ops.render.render(write_still=True); log('render', round(time.time() - t, 1), 's')
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); w = obraz.gotowy(px.reshape(WYS, SZER, 4)[..., :3], float(arg.get('eksp', K.get('eksp', 1.0))), K.get('bloom', .15)); out = bpy.data.images.new('w', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = w; out.pixels.foreach_set(px); cel = (WY if 'dopisek' not in arg else WY / 'proby') / f'{naz}.png'; out.filepath_raw = str(cel); out.file_format = 'PNG'; out.save()
    cel.with_suffix('.json').write_text(json.dumps(dict(kadr=K, domy=getattr(m, 'domy_widac', 0), egzemplarze=m.ile), ensure_ascii=False, indent=0, default=list), encoding='utf-8'); log('zapisano', cel)


with Pamiec(ile=2, log=log): main()
