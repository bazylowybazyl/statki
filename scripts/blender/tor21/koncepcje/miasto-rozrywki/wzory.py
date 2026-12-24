# MIASTO ROZRYWKI · wstawianie odlewów budynków ze wspólnego stylu (wzory_styl.py) i drzew-obrazków tych samych co w grze.
import json
import math
from pathlib import Path
import numpy as np
import baza
import materialy as M
import przyroda as P
from siatki import Bryla, instancje, kol
from wezly import W

KAT = baza.REPO / '.tmp/miasto-rozrywki/projekt/wzory' if hasattr(baza, 'REPO') else Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt/wzory'
KAT_DRZEW = Path(__file__).resolve().parents[5] / 'assets/terra-nova/tor21-drzewa'
_W, _D, DRZEWA, LUDZIE = {}, {}, [], []                          # DRZEWA: tablice (x, g, h, wysokość, promień, obrót, gatunek, odcień × 3)
GATUNKI = {q['nazwa']: i for i, q in enumerate(json.loads((KAT_DRZEW / 'drzewa.json').read_text(encoding='utf-8'))['gatunki'])} if 'nazwa' in json.loads((KAT_DRZEW / 'drzewa.json').read_text(encoding='utf-8'))['gatunki'][0] else dict(platan=0, lipa=1, brzoza=2, topola=3, cyprys=4, swierk=5, pinia=6, wisnia=7, kwitnace=8, palma=9, daktylowiec=10, bananowiec=11, krzew=12, zwis=13, dab=14, paproc=15)


def wzor(id_, cieple=False):
    """Obiekt-wzór budynku. `cieple` — neony przemalowane na ciepłe światło (górne ściany Zapadliska)."""
    k = (id_, cieple)
    if k not in _W:
        z = np.load(KAT / f'{id_}.npz'); c = z['c'].copy()
        if cieple: m = (c[:, 3] > .78) & ((c[:, 2] > c[:, 1] * 1.15) | (c[:, 1] > c[:, 0] * 1.3)); c[m] = (.80, .46, .18, .81); b = c[:, 3] < .3; c[b, :3] = c[b, :3] * .4 + np.array((.36, .31, .235)) * .75
        if id_ == 'siec': m = c[:, 3] < .3; sz = c[m, :3].mean(1, keepdims=True); c[m, :3] = (c[m, :3] * .55 + sz * .45) * (.62, .50, .42)                    # targ na dnie: spłowiałe płachty, nie cukierki
        v = z['v']; me = baza.siatka(id_, v, np.arange(len(v)), [('Color', 'FLOAT_COLOR', c)], baza.material_kodow(), plaskie=False); me.shade_smooth(); me.normals_split_custom_set(z['n'].tolist()); _W[k] = baza._ukryty(f'PN · {id_}' + (' ciepłe' if cieple else ''), me); _D[k] = z['drzewa']
    return _W[k]


def stawiaj(id_, x, g, h, kat=0.0, skala=1.0, cieple=False, drzewa=True, nazwa=None):
    """Egzemplarze odlewu w planie; drzewa z odlewu idą do wspólnej listy obrazków."""
    x, g, h, kat, sk = (np.broadcast_to(np.atleast_1d(np.asarray(q, float)), np.broadcast_shapes(*(np.shape(np.atleast_1d(w)) for w in (x, g, h, kat, skala)))) for q in (x, g, h, kat, skala)); o = instancje('PN ' + (nazwa or id_), wzor(id_, cieple), x, g, h, kat, sk); D = _D[(id_, cieple)]
    if id_[:-1] in ('plaza', 'bulwar'):                    # miejsca ludzi na module; same sylwetki stawia `tlum` przy oku
        pl = id_[0] == 'p'; n = 46 if pl else 96; L = np.random.default_rng([71, pl, int(id_[-1])]); X, Y, q = L.uniform(-30, 30, n), L.uniform(-17, 20, n) if pl else L.uniform(-9.2, 5.0, n), L.uniform(0, 2 * math.pi, n)
        if not pl: q = np.where(L.random(n) < .75, np.round(L.random(n)) * math.pi + L.normal(0, .25, n), q)                # na promenadzie idą wzdłuż
        a, b, c, k = (np.repeat(np.asarray(e, float), n) for e in (x, g, h, kat)); X, Y, q = (np.tile(e, len(x)) for e in (X, Y, q)); LUDZIE.append(np.column_stack([a + X * np.cos(k) + Y * np.sin(k), b + X * np.sin(k) - Y * np.cos(k), c, q + k, 0 * a + pl]))
    if drzewa and len(D):
        for a, b, c, k, s in zip(x, g, h, kat, sk): X, Y = D[:, 0] * s, D[:, 1] * s; DRZEWA.append(np.column_stack([a + X * math.cos(k) + Y * math.sin(k), b + X * math.sin(k) - Y * math.cos(k), c + D[:, 2] * s, D[:, 3] * s, D[:, 4] * s, D[:, 5] - k, D[:, 6:10]]))
    return o


def sadz(x, g, h, wys, gatunek, ton=None, los=None):
    """Drzewa pojedyncze: gatunek — nazwa albo lista nazw z wagami."""
    x, g, h = (np.atleast_1d(np.asarray(q, float)) for q in np.broadcast_arrays(x, g, h)); n = len(x); L = los or np.random.default_rng(n)
    if not n: return
    if isinstance(gatunek, str): gatunek = {gatunek: 1}
    p = np.array(list(gatunek.values()), float); i = L.choice([GATUNKI[k] for k in gatunek], n, p=p / p.sum()); G = json.loads((KAT_DRZEW / 'drzewa.json').read_text(encoding='utf-8'))['gatunki']; pr = np.array([q['promien'] for q in G])[i]; wys = np.broadcast_to(np.asarray(wys, float), (n,)) * L.uniform(.8, 1.25, n)
    t = np.repeat(L.uniform(.8, 1.25, n)[:, None], 3, 1) * np.stack([L.uniform(.92, 1.15, n), np.ones(n), L.uniform(.82, 1.0, n)], 1) if ton is None else np.broadcast_to(ton, (n, 3)); DRZEWA.append(np.column_stack([x, g, h, wys, wys * pr, L.uniform(0, 6.28, n), i, t]))


def palma_z_bliska(i):
    """Palma 15–22 m tuż przy oku: 22 pierzaste liście, każdy z ogonkiem i dwoma rzędami wąskich listków, pod koroną suche liście."""
    b = Bryla(); L = np.random.default_rng([61, i]); H = (18.0, 22.0, 15.0)[i]; k = (.17, .125, .08, 0.0); t = np.linspace(0, 1, 7); S = np.stack([.9 * i * .5 * t ** 1.6, .4 * t ** 2, H * t], 1); b.rura(S, .40 - .16 * t + .03 * (np.arange(7) % 2), k, 7); w = S[-1]; T, C = [], []
    for j in range(22):
        f, zw = 2.39996 * j + L.uniform(-.12, .12), .10 + .95 * (j / 21) ** 1.1 + L.uniform(-.06, .06); d = np.array([math.cos(f), math.sin(f), 0]); s = np.array([-d[1], d[0], 0]); n = 17; r = np.linspace(.04, 1, n); dl = L.uniform(4.6, 6.0) * (1 - .12 * zw); q = w + np.outer(r * dl * (1 - .16 * zw * r), d); q[:, 2] += dl * ((.62 - .55 * zw) * r - (.30 + .62 * zw) * r ** 2); c = np.array((.052, .118, .026)) * L.uniform(.75, 1.35) * (1.0, 1.0, .9) if j < 20 else np.array((.19, .125, .055)); b.rura(q[::2], .055 * (1.1 - r[::2]), tuple(c * 1.5) + (1.0,), 3)
        szer = 1.05 * np.sin(np.pi * np.clip(r * .93 + .05, 0, 1)) ** .7 * dl / 5; przod = (q[min(n - 1, 1)] - q[0]) / np.linalg.norm(q[1] - q[0])
        for z in (-1, 1): cz = q + z * s * szer[:, None] + d * (szer * .55)[:, None]; cz[:, 2] -= szer * (.20 + .45 * zw); A = q[:-1]; B_ = q[1:] * .72 + q[:-1] * .28; T.append(np.stack([A, B_, cz[:-1]], 1)); C.append(np.column_stack([c[None] * L.uniform(.78, 1.25, n - 1)[:, None], np.ones(n - 1)])); m = (q[1:] + q[:-1]) / 2; T.append(np.stack([m, m + (q[1:] - q[:-1]) * .42, (cz[1:] + cz[:-1]) / 2], 1)); C.append(np.column_stack([c[None] * L.uniform(.70, 1.15, n - 1)[:, None], np.ones(n - 1)]))
    b.trojkaty(np.concatenate(T), np.concatenate(C)); return b.wzor(f'palma {i}', P.material_roslin())


def mat_drzew():
    m, g = M.material('PN · drzewa')
    if g is None: return m
    import bpy
    def im(n): i = bpy.data.images.load(str(KAT_DRZEW / n), check_existing=True); i.colorspace_settings.name = 'Non-Color'; return i
    uv = W(g, g.wezel('ShaderNodeUVMap').outputs[0], 'v'); ks = lambda i: g.tekstura(im('ksztalt.webp'), g.vec((uv.x + i) * (1 / 3), uv.y))[0].x; ton = g.atrybut('ton'); pr, go, d = g.atrybut('prawo'), g.atrybut('gora'), g.atrybut('oko'); b = g.tekstura(im('barwa.webp'), uv)[0]; barwa = g.pow(b, (2.2, 2.2, 2.2)) * ton * 1.75; nx, ny = ks(0) * 2 - 1, ks(1) * 2 - 1
    N_ = g.norm(pr * nx + go * ny + d * g.sqrt(g.max(1 - nx * nx - ny * ny, .02))); al = g.step(.42, ks(2)); M.zakoncz(m, g, barwa, barwa * (.030, .032, .026), .8, 0.0, .1, przezr=1 - al); g.wloz(next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED').inputs['Normal'], N_); return m


def tlum(oko, zasieg=1500.0):
    """Ludzie na promenadach i plażach w zasięgu oka: po dwanaście sylwetek w ubraniu i w stroju kąpielowym (pasazerowie.stojacy)."""
    import bpy
    import pasazerowie as PS
    for o in [o for o in bpy.data.objects if o.name.startswith('PN ludzie')]: bpy.data.objects.remove(o)
    if not LUDZIE: return
    D = np.concatenate(LUDZIE); D = D[np.linalg.norm(P.na_scene(D[:, 0], D[:, 1], D[:, 2]) - oko, axis=1) < zasieg]; nr = np.arange(len(D)) * 7 % PS.PRZECHODNIOW
    for pl in (0, 1):
        for i in range(PS.PRZECHODNIOW):
            m = (D[:, 4] == pl) & (nr == i)
            if not m.any(): continue
            if ('człowiek', pl, i) not in _W: Q, C = PS.stojacy(i, bool(pl), .042); b = Bryla(); b.czworokaty(Q, C); _W[('człowiek', pl, i)] = b.wzor(f'człowiek {pl} {i}')
            instancje(f'PN ludzie {pl} {i}', _W[('człowiek', pl, i)], D[m, 0], D[m, 1], D[m, 2], D[m, 3], 1.0)
    print(f'  ludzie przy oku: {len(D)}', flush=True)


def obrazki(oko, zasieg=11000.0, gesto=2600.0):
    """Jedna siatka obrazków zwróconych do oka, dla bieżącej kamery: do `gesto` metrów każde drzewo, dalej co drugie albo co czwarte, większe."""
    import bpy
    tlum(np.asarray(oko, float)); st = bpy.data.objects.get('PN drzewa')
    if st: me = st.data; bpy.data.objects.remove(st); bpy.data.meshes.remove(me)
    for o in [o for o in bpy.data.objects if o.name.startswith('PN palmy z bliska')]: bpy.data.objects.remove(o)
    D = np.concatenate(DRZEWA); D = D.copy(); P0 = P.na_scene(D[:, 0], D[:, 1], D[:, 2]); od = np.linalg.norm(P0 - oko, axis=1); bl = (od < 1100) & np.isin(D[:, 6].astype(int), (GATUNKI['palma'], GATUNKI['daktylowiec']))                 # tuż przy oku obrazek zdradza płaskość: palmy z pierzastych liści
    if bl.any():
        q = D[bl]; v = np.arange(len(q)) % 3; H = np.array((18.0, 22.0, 15.0))
        for i in range(3):
            m = v == i
            if m.any(): instancje(f'PN palmy z bliska {i}', palma_z_bliska(i) if ('bliska', i) not in _W else _W[('bliska', i)], q[m, 0], q[m, 1], q[m, 2], q[m, 5], q[m, 3] * 1.12 / H[i], np.stack([q[m, 5] / 6.3, .5 + 0 * q[m, 5], 0 * q[m, 5]], 1)); _W[('bliska', i)] = baza._kolekcja('Wzory').objects[f'PN · palma {i}']
        D, P0, od = D[~bl], P0[~bl], od[~bl]
    nr = np.arange(len(D)); m = (od < zasieg) & ((od < gesto) | ((od < 2 * gesto) & (nr % 2 == 0)) | (nr % 4 == 0)); sk = np.where(od > 2 * gesto, 1.7, np.where(od > gesto, 1.3, 1.0)); D[:, 3] *= sk; D[:, 4] *= sk; D, P0 = D[m], P0[m]
    O = json.loads((KAT_DRZEW / 'drzewa.json').read_text(encoding='utf-8')); G = O['gatunki']; K, Z = O['komorka'], O['zapas'] - 1; wiersze = math.ceil(len(G) / O['kolumny']) * len(O['wysokosci']); kolumn = O['kolumny'] * O['strony']; zap = (K - 2 * Z) / (K - 2 * O['zapas'])
    h = D[:, 3]; g = D[:, 6].astype(int); prom = np.array([q['promien'] for q in G])[g]; sz = D[:, 4] / prom; ku = np.asarray(oko, float) - P0 - np.column_stack([0 * h, 0 * h, h * .5]); od = np.linalg.norm(ku, axis=1); d = ku / od[:, None]; pr = np.column_stack([-d[:, 1], d[:, 0], 0 * h]); pr /= np.maximum(np.linalg.norm(pr, axis=1, keepdims=True), 1e-6); go = np.cross(d, pr)
    el = np.degrees(np.arcsin(np.clip(d[:, 2], 0, 1))); ie = np.clip(np.floor(np.where(el < 30, el / 30, (el - 30) / 35 + 1) + .5), 0, 2).astype(int); s = np.floor(((np.arctan2(d[:, 1], d[:, 0]) - D[:, 5]) / (2 * math.pi) + 2) % 1 * O['strony'] + .5).astype(int) % O['strony']
    a = np.array([q['a'] for q in G])[g] * zap; kad = np.array([q['kadry'] for q in G])[g, ie]; pion = h * (1 - np.sin(np.radians(np.array(O['wysokosci'])[ie]))) + sz * np.sin(np.radians(np.array(O['wysokosci'])[ie])); V, U = [], []; kol_, wie = (g % O['kolumny']) * O['strony'] + s, g // O['kolumny'] * len(O['wysokosci']) + ie
    for cx, cy in ((-1, -1), (1, -1), (1, 1), (-1, 1)): V.append(P0 + d * (np.minimum(h, sz) * .16)[:, None] + pr * (cx * a * sz)[:, None] + go * ((kad[:, 0] + cy * kad[:, 1] * zap) * pion)[:, None]); U.append(np.column_stack([(kol_ + (Z / K if cx < 0 else 1 - Z / K)) / kolumn, 1 - (wie + (1 - Z / K if cy < 0 else Z / K)) / wiersze]))
    n = len(D); V, U = np.stack(V, 1).reshape(-1, 3), np.stack(U, 1).reshape(-1, 2); f = (np.array([0, 1, 2, 0, 2, 3])[None] + 4 * np.arange(n)[:, None]).ravel(); r4 = lambda q: np.repeat(q, 4, 0); me = baza.siatka('PN drzewa', V, f, [('ton', 'FLOAT_VECTOR', r4(D[:, 7:10])), ('prawo', 'FLOAT_VECTOR', r4(pr)), ('gora', 'FLOAT_VECTOR', r4(go)), ('oko', 'FLOAT_VECTOR', r4(d))], mat_drzew())
    me.uv_layers.new(name='UVMap').uv.foreach_set('vector', U[f].astype(np.float32).ravel()); kol().objects.link(bpy.data.objects.new('PN drzewa', me)); print(f'  drzewa w kadrze: {n} z {len(nr)}', flush=True)
