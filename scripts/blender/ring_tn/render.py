# RENDERY PROJEKTU RINGU (Cycles, wspólna blokada karty):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/ring_tn/render.py -- kadr=a,c [szer=960] [probki=64] [dopisek=_1] [oko=s,b,z cel=s,b,z fov=50 nazwa=proba]
# Dane modeli: najpierw `node scripts/blender/ring_tn/dekoduj.mjs`. Wynik: <repo>/.tmp/ring-wyglad/blender/<kadr><dopisek>.png i raport trójkątów w .json.
import json
import sys
import time
from pathlib import Path
import numpy as np

T0 = time.time(); TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU)]; sys.path.append(str(TU.parent / 'tor21/wspolne'))
import bpy
from mathutils import Matrix, Vector
from blokada import Blokada, MiejsceBudowy, wspolne_repo
import bryly as B, kadry, klamra, lad, modele, niebo, obraz, plecy, port, scena, tarcza
from miara import *
from tworzywa import *

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); WY = Path(arg.get('wy', wspolne_repo() / '.tmp/ring-wyglad/blender')); modele.DANE[0] = WY / 'dane'
SZER = int(arg.get('szer', 960)); WYS = round(SZER * 9 / 16); PROBKI = int(arg.get('probki', 48))
def log(*a): print(f'[ring {time.time() - T0:6.1f} s]', *a, flush=True)


def szczyt():
    """Największa pamięć tego procesu [GB]: fizyczna i zadeklarowana."""
    import ctypes
    class M(ctypes.Structure): _fields_ = [('cb', ctypes.c_ulong), ('bledy', ctypes.c_ulong)] + [(k, ctypes.c_size_t) for k in ('szczyt', 'teraz', 'a', 'b', 'c', 'd', 'strony', 'stronySzczyt')]
    m = M(); m.cb = ctypes.sizeof(M); k = ctypes.windll.kernel32; k.GetCurrentProcess.restype = ctypes.c_void_p; k.K32GetProcessMemoryInfo(ctypes.c_void_p(k.GetCurrentProcess()), ctypes.byref(m), m.cb); return round(m.szczyt / 2 ** 30, 1), round(m.stronySzczyt / 2 ** 30, 1)


def ustaw_cycles():
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = PROBKI; c.use_adaptive_sampling = True; c.adaptive_threshold = .012; c.adaptive_min_samples = 24; c.time_limit = float(arg.get('limit', 90)); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; c.denoising_prefilter = 'ACCURATE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 3, 3, 4, 24; c.sample_clamp_indirect = 4.0; c.caustics_reflective = c.caustics_refractive = False; c.use_light_tree = True; c.blur_glossy = .6
    sc.view_settings.view_transform = 'Raw'; sc.render.use_persistent_data = False


# ── Szyna i okręty ──
def pozy(m, rodzaj, s):
    """u [km] od miejsca okrętu → (punkt, przód, lewo, góra) w osiach sceny."""
    def prosta(b, z, gora):
        def f(u): q = s + np.asarray(u) * R / (R + b); a = (q - m.s0) / R; c, n = np.cos(a), np.sin(a); T = np.stack([c, -n, 0 * c], -1); G = np.stack([n, c, 0 * c], -1) * gora; return m(q, b, z), T, np.cross(G, T), G
        return f
    if rodzaj == 'glowny': return prosta(TOR_B, TOR_Z, -1)
    if rodzaj == 'plecy': return prosta(ODNOGA_PLECY, TOR_Z, 1)
    def petla(u):
        # ćwiartka ronda (promień 20 km) → prosto ku krawędzi → przewrót → plecy → ćwiartka w kierunku jazdy
        u = np.asarray(u, float) + s * ODNOGA_R; L = np.pi * ODNOGA_R; pion = -95.0 - ODNOGA_Z; a = np.clip(u / ODNOGA_R, 0, np.pi); C = np.stack([0 * a, -np.cos(a), -np.sin(a)], -1); P = np.array([S_BRAMY, ODNOGA_LAD + ODNOGA_R, ODNOGA_Z]) + C * ODNOGA_R; T = np.stack([0 * a, np.sin(a), -np.cos(a)], -1)
        P = P + T * (np.clip(u, -pion, 0) + np.clip(u - L, 0, pion))[..., None]; t0, t1 = np.minimum(u + pion, 0) / 20, np.clip((u - L - pion) / 20, 0, np.pi / 2); dalej = np.maximum(u - L - pion - 10 * np.pi, 0)
        P = P + np.stack([20 * (np.cos(t0) - 1) + 20 * (1 - np.cos(t1)) + dalej, 0 * u, -20 * np.sin(t0) + 20 * np.sin(t1)], -1); K = np.where((t0 < 0)[..., None], np.stack([-np.sin(t0), 0 * u, -np.cos(t0)], -1), np.where((t1 > 0)[..., None], np.stack([np.sin(t1), 0 * u, np.cos(t1)], -1), T)); return m.p(P), K, np.cross(C, K), C
    return petla


def tor(r, m, rodzaj, s):
    f = pozy(m, rodzaj, s); dl = 1.892
    zak = dict(petla=(-88 - s * ODNOGA_R, 136), glowny=(-9, 130), plecy=(-9, 100))[rodzaj]
    for n in ('szyna', 'kil'): r.kol.objects.link(bpy.data.objects.new(n, modele.zgieta(n, r.tn, f, zak[0], dl, zak[1])))
    if rodzaj != 'petla':                                                                                 # dalej ciągła wstęga: porcelana, dwie turkusowe koleiny i złota linia
        u = np.linspace(zak[0] + zak[1] * dl, 1500, 700); P, T, Bk, G = f(u); b = B.Bufor()
        for y0, y1, g, k in ((-.52, -.30, -.50, PORC), (-.30, -.16, -.47, TURKUS), (-.16, -.02, -.55, GRAFIT), (-.02, .02, -.53, CIEPLA), (.02, .16, -.55, GRAFIT), (.16, .30, -.47, TURKUS), (.30, .52, -.50, PORC)): b.siec(np.stack([P + Bk * y0 + G * g, P + Bk * y1 + G * g], 1), k)
        r.kol.objects.link(B.obiekt('szyna dalej', b, r.mat))


def ustaw_okret(r, m, okret, model='atlas', dalej=()):
    """Okręt na platformie; `dalej`: następne składy na tej samej szynie, o tyle kilometrów dalej."""
    rodzaj, gdzie = okret
    if rodzaj == 'tarcza':
        s, b, z = gdzie; T = n3(m.kier(s, .42, .42, .80)); g = m.kier(s, 0, -1, 0); L = n3(np.cross(g, T)); G = np.cross(T, L); P = m(s, b, z); me = modele.okret('aquila'); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = T, L, G, P; o = bpy.data.objects.new('Aquila', me); o.matrix_world = Matrix(M.tolist()); r.kol.objects.link(o); return
    f = pozy(m, rodzaj, gdzie)
    for u in (0.0, *dalej): _sklad(r, *(q[0] for q in f(np.array([u]))), model)


def _sklad(r, P, T, L, G, model):
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = T, L, G, P
    for me in (modele.czesc('platforma-' + model, r.tn), modele.okret(model, jasniej=.62 if model == 'atlas' else 1.0, silniki=.02)): o = bpy.data.objects.new(me.name, me); o.matrix_world = Matrix(M.tolist()); r.kol.objects.link(o)


n3 = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def buduj(K):
    bpy.ops.wm.read_factory_settings(use_empty=True); modele._gotowe.clear(); ustaw_cycles(); kol = bpy.context.scene.collection; m = Miejsce(K['s0'], K['oko'][1], K['oko'][2]); oko = m.p(K['oko'])
    if K.get('srodek'): kier = m.ziemia - oko
    elif 'cel' in K: kier = m.p(K['cel']) - oko
    else: kier = m.kier(K['oko'][0], *K['kier'])
    c = bpy.data.cameras.new('K'); k = bpy.data.objects.new('K', c); kol.objects.link(k); c.sensor_fit = 'VERTICAL'; c.clip_start, c.clip_end = .02, 90000; c.angle = np.radians(K['fov']); f = n3(kier); p = n3(np.cross(f, m.kier(K['oko'][0], *K['pion']))); g = np.cross(p, f); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = p, g, -f, oko; k.matrix_world = Matrix(M.tolist()); bpy.context.scene.camera = k
    niebo.gwiazdy(); glob = niebo.ziemia(kol, m, K.get('lon', -30)); log('niebo')
    r = scena.Ring(m, oko, kol); r.zloz(K['zasieg'], K['progi'], port_szczegol=K['port']); log('ring', len(kol.objects))
    if K.get('miasto'): r.miasto(wspolne_repo() / '.tmp/blender/tor21/baza', K.get('wyspy', False)); log('miasto')
    l = K.get('lad', (60, .5, .4)); L = lad.zbuduj(m, K['s0'], *l)
    for o in L: kol.objects.link(o)
    r.dalekie += L[1:]; log('ląd', sum(len(o.data.vertices) for o in L))
    if K.get('tor'): tor(r, m, K['tor'], K['okret'][1])
    if K.get('okret'): ustaw_okret(r, m, K['okret'], K.get('model', 'atlas'), K.get('dalej', ()))
    if K.get('tarcza'):
        fala = None; s0 = K['s0']; X = np.concatenate([np.linspace(s0 - 900, s0 - 60, 60, endpoint=False), np.linspace(s0 - 60, s0 + 60, 120, endpoint=False), np.linspace(s0 + 60, s0 + 1500, 120)])
        if K['okret'][0] == 'tarcza': fala = (m.p(np.array(K['okret'][1])), .46, .56, 1.6, 2.3)
        glob.append(tarcza.zbuduj(kol, m, X, 160, fala, K['tarcza']))
    if K.get('tarcza'): glob = [glob[0], glob[1], glob[2]]
    dal = {o.name for o in r.dalekie}; g = {o.name for o in glob}; stoi = [o for o in kol.objects if o.type == 'MESH' and o.name not in g]; blisko = [o for o in stoi if o.name not in dal]
    niebo.slonce(kol, m, stoi, blisko + glob[:1]); niebo.slonce(kol, m, glob[:1], glob[:1]); return r


def renderuj(nazwa, K):
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = SZER, WYS; exr = WY / f'{nazwa}.exr'; f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_mode = 'RGB'; f.color_depth = '16'; sc.render.filepath = str(exr)
    with Blokada(log=log): t = time.time(); bpy.ops.render.render(write_still=True); log('render', round(time.time() - t, 1), 's')
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * SZER * WYS, np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im); w = obraz.gotowy(px.reshape(WYS, SZER, 4)[..., :3], K['eksp'] * float(arg.get('eksp', 1)))
    out = bpy.data.images.new('w', SZER, WYS, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(WYS, SZER, 4)[..., :3] = w; out.pixels.foreach_set(px); out.filepath_raw = str(WY / f'{nazwa}.png'); out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out)
    if arg.get('exr') != '1': exr.unlink()
    log('zapisano', WY / f'{nazwa}.png', 'pamięć', szczyt())


WY.mkdir(parents=True, exist_ok=True)
with MiejsceBudowy(ile=2, log=log):                          # scena deklaruje ok. 8 GB, więc czeka na miejsce jak miasto, nie jak podgląd wież
    for q in arg.get('kadr', 'a').split(','):
        K = kadry.kadr(q)
        for p in ('oko', 'cel', 'pion'):
            if p in arg: K[p] = tuple(float(x) for x in arg[p].split(',')); K.pop('kier', None) if p == 'cel' else None
        if 'fov' in arg: K['fov'] = float(arg['fov'])
        r = buduj(K); naz = arg.get('nazwa', q) + arg.get('dopisek', ''); renderuj(naz, K); (WY / f'{naz}.json').write_text(json.dumps(r.raport(), indent=0), encoding='utf-8')
