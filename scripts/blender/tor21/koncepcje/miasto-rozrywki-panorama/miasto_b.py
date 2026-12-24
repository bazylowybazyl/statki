# MIASTO ROZRYWKI „WIELKA FALA”: stawia wodę, ląd, zieleń i budowle na tarasie zespołu 13 (miejsce „centrum”).
# Układ i kształty: uklad.py; rastry: mapa.py; sylwetki: bryly.py. Tu tylko rozmieszczenie i materiały.
import math
from pathlib import Path
import numpy as np
import bpy
import baza
import materialy as M
import przyroda as P
from wezly import Graf, W
import bryly as B
import uklad as U

REPO = baza.REPO
MAPA = REPO / '.tmp/miasto-rozrywki/panorama/mapa'
KOL = 'Miasto rozrywki'
los = np.random.default_rng(2113)


# ── Układ tarasu ──
def F(x, t, h=0.0):
    """(x, t, h) → punkt sceny; h prostopadle do pokładu, także na łuku i ścianie."""
    x, t, h = np.broadcast_arrays(*(np.asarray(q, float) for q in (x, t, h))); g, z = P.przekroj(U.zgiecie(x), t, h); return P.na_scene(x, g, z)


def rama(x, t, kat=0.0):
    """Osie X i Z instancji w (x, t): Z — normalna pokładu, X — kierunek ringu obrócony o `kat` ku planecie."""
    p = F(x, t, 0); n = F(x, t, 10) - p; n /= np.linalg.norm(n, axis=-1, keepdims=True); a = F(np.asarray(x, float) + 10, t, 0) - p; a -= n * (a * n).sum(-1, keepdims=True); a /= np.linalg.norm(a, axis=-1, keepdims=True); b = np.cross(a, n)          # b — ku planecie / w górę ściany
    kat = np.broadcast_to(np.asarray(kat, float), np.shape(x)); return a * np.cos(kat)[..., None] + b * np.sin(kat)[..., None], n


def okap(x):
    """Krawędź grzywy (`krawedzTarasu21`): → (y przodu, wysokość dachu nad osią ringu)."""
    f = U.zgiecie(x); g, z = P.przekroj(f, U.SZER); return -U.BRZEG - g - 190 + .95 * 3030 * np.maximum(0, (f - .43) / .57) ** 2, U.POZIOM + z + 844 * (.14 + .86 * f)


# ── Materiały ──
def mat_budowli():
    m = bpy.data.materials.get('TN Koncepcja · miasto')
    if m and m.get('tor21'): return m
    m = M.przesla(baza.WSPOLNE, lampy_miejscowe=False, nazwa='TN Koncepcja · miasto', lampy_kanalu=False); return P._zamglenie(m, Graf(m.node_tree))


def mat_ladu():
    m, g = M.material('Miasto rozrywki · ląd')
    if g is None: return m
    k, _ = g.barwa('Color'); p = g.swiat(); z = g.szum(p, 1 / 23, 4, .62); return P._zamglenie(M.zakoncz(m, g, k * (.72 + z * .56), None, .95, 0.0, .08), g)


def mat_wody():
    """Morze: barwa z mapy (płycizny, piana), odbicie z falą gasnącą z odległością, delikatna poświata lamp podwodnych."""
    m, g = M.material('Miasto rozrywki · woda')
    if g is None: return m
    uv = g.wezel('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; k, _ = g.tekstura(M.obraz('mapa wody', MAPA / 'woda.png', True), W(g, uv.outputs[0], 'v'), zawijanie='EXTEND'); p = g.swiat(); oko = P._odleglosc_oka(g)
    fala = g.szum(p, 1 / 52, 4, .6) * 2.2 * (1 - g.smooth(5000, 26000, oko)) + g.szum(p, 1 / 9, 3, .55) * .42 * (1 - g.smooth(700, 5200, oko)); N = P._bump(g, fala, .8); pas = g.szum(p, 1 / 900, 4, .6)
    return P._zamglenie(P._wyjscie(m, g, k * (.86 + pas * .30), .07 + g.smooth(1500, 24000, oko) * .20, .55, N, k * .045), g)


def mat_welonu():
    """Welon wody spadającej z grzywy: pionowe smugi, między nimi prześwit."""
    m, g = M.material('Miasto rozrywki · welon')
    if g is None: return m
    a = g.atrybut('welon'); s = g.szum(g.vec(a.x * 26, a.y * 5.0, a.z), 1.0, 5, .62); t = g.smooth(.40, .74, s) * g.smooth(0, .12, a.x) * g.smooth(1, .88, a.x) * (1 - a.y * .35)
    return M.zakoncz(m, g, (.86, .92, .95), (.10, .125, .14), .8, 0.0, .1, przezr=1 - t)


# ── Wstawianie ──
def _siatka(nazwa, q, c, mat):
    q = np.asarray(q).reshape(-1, 4, 3); n = len(q); idx = (np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(); return baza.siatka(nazwa, q.reshape(-1, 3), idx, [('Color', 'FLOAT_COLOR', np.repeat(c, 4, 0))], mat)


def postaw(nazwa, b, x, t, kat=0.0, h=U.WODA + 6, skala=1.0):
    """Jedna budowla wprost na tarasie: ugina się razem z nim. `kat` obraca wokół osi pionowej ku planecie."""
    q, c = b.tablice(); p = q.reshape(-1, 3) * skala; s, k = math.sin(kat), math.cos(kat); v = F(x + p[:, 0] * k - p[:, 1] * s, t + p[:, 0] * s + p[:, 1] * k, h + p[:, 2])
    o = bpy.data.objects.new(nazwa, _siatka(nazwa, v, c, mat_budowli())); baza._kolekcja(KOL).objects.link(o); return o


def swobodnie(nazwa, b, mapa, mat=None):
    q, c = b.tablice(); o = bpy.data.objects.new(nazwa, _siatka(nazwa, mapa(q.reshape(-1, 3)), c, mat or mat_budowli())); baza._kolekcja(KOL).objects.link(o); return o


def wzor(nazwa, b, mat=None):
    q, c = b.tablice(); q = q[:, ::-1] * (1, -1, 1); return baza._ukryty('Wzór · ' + nazwa, _siatka(nazwa, q, c, mat or mat_budowli()))


def rozstaw(nazwa, w, x, t, kat=0.0, h=U.WODA + 6, skala=1.0):
    """Instancje wzoru `w` w punktach (x, t)."""
    x, t = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(t, float))
    if not len(x): return None
    X, Z = rama(x, t, kat); s = np.broadcast_to(np.asarray(skala, float), len(x)); return baza.instancje(nazwa, w, F(x, t, h), baza._kwaterniony(X, Z), np.repeat(s[:, None], 3, 1), None, baza._kolekcja(KOL))


# ── Woda i ląd ──
class Mapa:
    def __init__(self):
        m = np.load(MAPA / 'mapa.npz'); self.sd, self.kod, self.kol = m['sd'].astype(np.float32), m['kod'], m['kol'].astype(np.float32) / 255

    def czytaj(self, tab, x, t):
        i = ((np.asarray(x, float) - U.X0) / U.D).astype(int).clip(0, tab.shape[1] - 1); j = (np.asarray(t, float) / U.D).astype(int).clip(0, tab.shape[0] - 1); return tab[j, i]


def woda():
    x = np.arange(U.X0 + 200, U.X1 - 100, 128.0); t = np.concatenate([np.arange(430, 8800, 215.0), np.arange(8800, 12600, 60.0), np.arange(12640, U.SZER + 1, 181.0), [U.SZER + 8]]); X, T = np.meshgrid(x, t); V = F(X, T, U.WODA); ny, nx = X.shape
    i = np.arange(nx * ny).reshape(ny, nx); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); s = (T < U.grzbiet(X) + 160).ravel(); q = q[s[q].any(1)]
    idx = q[:, [0, 1, 2, 0, 2, 3]].ravel(); me = baza.siatka('Morze', V.reshape(-1, 3), idx, [], mat_wody(), plaskie=False); uv = me.uv_layers.new(name='UVMap')
    # Obraz PNG ma pierwszy wiersz u góry, a wiersz 0 mapy to t = 0.
    U_ = np.stack([(X - U.X0) / (U.X1 - U.X0), 1 - T / U.T1], -1).reshape(-1, 2)[idx]; uv.uv.foreach_set('vector', U_.astype(np.float32).ravel()); me.shade_smooth(); o = bpy.data.objects.new('Morze', me); baza._kolekcja(KOL).objects.link(o)
    x = np.arange(U.X1 - 110, U.X_DALEKO + 1, 512.0); t = np.array([430., 700, 1000, 1500, 2600, 5200, 8800, 9600, 10500, 11500, 12600, 15500, U.SZER + 8]); X, T = np.meshgrid(x, t); V = F(X, T, U.WODA); ny, nx = X.shape; i = np.arange(nx * ny).reshape(ny, nx); idx = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)[:, [0, 1, 2, 0, 2, 3]].ravel()
    me = baza.siatka('Morze Otwarte', V.reshape(-1, 3), idx, [], mat_wody(), plaskie=False); uv = me.uv_layers.new(name='UVMap'); q = (61640 - U.X0) / (U.X1 - U.X0); uv.uv.foreach_set('vector', np.stack([q + 0 * X, 1 - T / U.T1], -1).reshape(-1, 2)[idx].astype(np.float32).ravel()); baza._kolekcja(KOL).objects.link(bpy.data.objects.new('Morze Otwarte', me))
    # Krawędź nad Ziemią: szklana listwa ze światłem, przez którą morze się kończy.
    b = B.Bufor(); xs = np.arange(30500, U.X_DALEKO, 150.0); b.rura(np.stack([xs, np.full(len(xs), U.SZER + 10), np.full(len(xs), 16.)], 1), 9, B.L_CYJAN, 5); swobodnie('Krawędź morza', b, lambda p: F(*p.T))


def lad(m):
    ny, nx = m.sd.shape; x = U.X0 + (np.arange(nx) + .5) * U.D; t = (np.arange(ny) + .5) * U.D; X, T = np.meshgrid(x, t); g = U.grzbiet(X)
    kon = np.where((X > U.LOZE[0]) & (X < U.LOZE[1] - 900), 8460, g + 430 + 500 * U.gl(15000, 18000, X) * (1 - U.gl(26500, 30500, X))); most = m.kod == 4
    z = np.clip(m.sd * .085, -5, 8.5); z = np.where(m.kod == 2, z + 2.2 * U.szum(X / 70, T / 70, 8) * np.clip(m.sd / 90, 0, 1), z); z = np.minimum(z, (kon - T) * .10 - U.WODA + 2); z = np.where(T < 380, np.minimum(z, (T - 325) * .3 - 10), z); z = np.where(most, 16.0, z)
    jest = ((m.sd > -40) | most) & (T > 320) & (T < kon) & (X > U.X0 + 300) & (X < U.X1 - 150)
    q = jest[:-1, :-1] & jest[:-1, 1:] & jest[1:, 1:] & jest[1:, :-1]; i = np.arange(nx * ny).reshape(ny, nx); K = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[q]; u, inv = np.unique(K, return_inverse=True); K = inv.reshape(-1, 4)
    V = F(X.ravel()[u], T.ravel()[u], U.WODA + z.ravel()[u]); C = np.concatenate([m.kol.reshape(-1, 3)[u], np.ones((len(u), 1), np.float32)], 1); w = C[:, :3].max(1) < .02; C[w, :3] = (.62, .60, .46)
    o = bpy.data.objects.new('Ląd', baza.siatka('Ląd', V, K[:, [0, 1, 2, 0, 2, 3]].ravel(), [('Color', 'FLOAT_COLOR', C)], mat_ladu(), plaskie=False)); o.data.shade_smooth(); baza._kolekcja(KOL).objects.link(o); P.log(f'ląd: {len(K) * 2 / 1e6:.2f} mln trójkątów')


def zielen(m):
    """Gaje na całej zieleni, palmy wzdłuż plaż i osi palmy."""
    n = 200000; x = los.uniform(U.X0 + 500, U.X1 - 300, n); t = los.uniform(345, U.SZER, n); g = U.grzbiet(x); kon = np.where((x > U.LOZE[0]) & (x < 14000), 8250, g + 330 + 450 * U.gl(15000, 18000, x) * (1 - U.gl(26500, 30500, x)))
    s = (m.czytaj(m.kod, x, t) == 2) & (t < kon) & (m.czytaj(m.sd, x, t) > 42); dol = U.szum(x / 520, t / 520, 11) + .35 * U.szum(x / 140, t / 140, 12); s &= los.random(n) < np.clip(dol * 1.7 - .55, .08, 1); x, t = x[s], t[s]; w = los.integers(0, 3, len(x))
    for sk, a in (('lisciasty', .0), ('rzadki', .72)):
        for v in range(3):
            i = (w == v) & ((U.szum(x / 900, t / 900, 14) + .25 * U.szum(x / 60, t / 60, 15) > a) if a else (U.szum(x / 900, t / 900, 14) + .25 * U.szum(x / 60, t / 60, 15) <= .72)); rozstaw(f'Gaje {sk} {v}', P.wzor_kepy(sk, 0, v, 27.0, 7.6, 2), x[i], t[i], los.uniform(0, 6.28, i.sum()), U.WODA + 7, los.uniform(.8, 1.25, i.sum()))
    P.log('gaje:', len(x)); pal = wzor('palma', B.palma_drzewo(), P.material_barwny('Miasto rozrywki · palmy')); X, T = [], []
    n = 420000; x = los.uniform(-9000, 46000, n); t = np.where(los.random(n) < .55, los.uniform(440, 2600, n), los.uniform(2600, 15200, n)); sd = m.czytaj(m.sd, x, t); s = (sd > 16) & (sd < 90) & (m.czytaj(m.kod, x, t) != 3) & ((t < 2600) | (np.abs(x - 21000) < 5200)); X.append(x[s]); T.append(t[s])
    for k in (-46, 46): tt = np.arange(1500, 12000, 26.0); X.append(np.full(len(tt), 21000.0 + k)); T.append(tt)
    for k in (450, 560): xx = np.arange(-9000, 47000, 34.0); X.append(xx); T.append(k + 26 * np.sin(xx / 700))
    X, T = np.concatenate(X), np.concatenate(T); rozstaw('Palmy', pal, X, T, los.uniform(0, 6.28, len(X)), U.WODA + 4, los.uniform(.9, 1.7, len(X))); P.log('palmy:', len(X))


# ── Budowle ──
def znaki():
    Z = U.ZNAKI; postaw('Kasyno Wachlarz', B.wachlarz(), *Z['wachlarz'][:2], math.radians(58)); postaw('Opera Perła', B.opera(), *Z['opera'][:2], math.radians(-64)); postaw('Terminal Żagle', B.terminal(), *Z['terminal'][:2], 0.0)
    postaw('Koło Oko Fali', B.kolo(), *Z['kolo'][:2], math.radians(-8), h=2); postaw('Hotel Półksiężyc', B.ksiezyc(), *Z['ksiezyc'][:2], math.radians(-14)); postaw('Aquapark Wulkan', B.wulkan(), *Z['wulkan'][:2], 0.0, h=8)
    postaw('Latarnia', B.latarnia(), *Z['latarnia'][:2]); postaw('Marina, pawilon', B.pawilon_mariny(), *Z['marina'][:2])
    for i, (x, t, r) in enumerate(U.ZETONY): postaw(f'Żeton {i + 1}', B.zeton(r), x, t)
    b = B.Bufor(); n = 80; u = np.linspace(-1, 1, n)                      # trybuny Wstęgi: długi łuk rzędów zwrócony ku wodzie
    for i in range(9): y = lambda s: -420 * u ** 2 * 1.0 - 55 * (i + s); h = 34 + 27 * i; b.plat(np.stack([np.stack([u * 1500, y(0), np.full(n, h - 27.)], 1), np.stack([u * 1500, y(0), np.full(n, h)], 1), np.stack([u * 1500, y(1), np.full(n, h)], 1)]), np.array([B.BIEL if i % 3 else B.L_CYJAN, B.KREM if i % 2 else B.KORAL], np.float32))
    b.plat(np.stack([np.stack([u * 1540, -420 * u ** 2 - 505, np.full(n, 0.)], 1), np.stack([u * 1540, -420 * u ** 2 - 505, np.full(n, 330.)], 1), np.stack([u * 1540, -420 * u ** 2 - 190, np.full(n, 392.)], 1), np.stack([u * 1540, -420 * u ** 2 - 186, np.full(n, 380.)], 1)]), np.array([B.OKNA, B.BIEL, B.L_CIEPLA], np.float32)); postaw('Trybuny Wstęgi', b, *Z['trybuny'][:2])


def hotele(m):
    W_ = {n: wzor('hotel ' + n, f()) for n, f in B.ZESTAW.items()}; zb = {n: [] for n in W_}; nazwy = list(W_)
    def daj(n, x, t, k=0.0, s=1.0): zb[n].append((x, t, k, s))
    # Pierzeja za wodą: czytelny rytm wysoki – niski – niski, żeby zatoka miała sylwetkę, a nie mur.
    cykl = ('zagiel', 'wydma', 'tarasy', 'iglica', 'wydma', 'koral', 'blizniaki', 'wydma', 'tarasy'); x = -10600.0; i = 0
    while x < 13200:
        n = cykl[i % len(cykl)]; daj(n, x, float(U.grzbiet(x)) + 330 + 60 * math.sin(i * 2.1), math.pi + .22 * math.sin(i * 1.7), .92 + .22 * ((i * 5) % 4) / 3); x += 1010 if n == 'wydma' else 560; i += 1
    for j in range(34): x = -10900 + 720 * j; daj(('tarasy', 'wydma', 'koral', 'tarasy')[j % 4], x + 120 * math.sin(j * 2.2), 7450 + 260 * math.sin(j * 1.9), math.pi + .4 * math.sin(j), .60 + .12 * (j % 3))
    # Sierp palmy i jej pień.
    for p, _ in U.sierp():
        d = np.gradient(p, axis=0); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); s = np.arange(420, L[-1] - 380, 760)
        for j, q in enumerate(s): x, t = np.interp(q, L, p[:, 0]), np.interp(q, L, p[:, 1]); k = math.atan2(np.interp(q, L, d[:, 1]), np.interp(q, L, d[:, 0])); daj(('zagiel', 'tarasy', 'iglica', 'tarasy')[j % 4], x, t, k, .62)
    for j, t in enumerate(np.arange(3250, 7400, 640)): daj(('iglica', 'zagiel', 'blizniaki')[j % 3], 21000 + (118 if j % 2 else -118), t, math.pi / 2, .42)
    # Grzywa piany: białe hotele na górnym brzegu fali.
    for j, x in enumerate(np.arange(14700, 31200, 610)): t = float(U.grzbiet(x)); daj(('tarasy', 'wydma', 'zagiel', 'wydma', 'iglica', 'tarasy')[j % 6], x, t + 420, math.pi + math.atan2(float(U.grzbiet(x + 200)) - t, 200), .95 + .25 * (j % 3) / 2)
    # Przylądki dalszego wybrzeża (odcinki powtarzalne) i większe wyspy.
    for x0, r in ((45500, ('zagiel', 'tarasy', 'koral')), (52500, ('blizniaki', 'wydma', 'iglica', 'tarasy')), (58500, ('koral', 'tarasy', 'zagiel'))):
        for j, n in enumerate(r): daj(n, x0 + (j - 1.2) * 470, 900 + 260 * ((j * 2) % 3), math.pi, .72)
    x, t = 38600., 9800.; daj('koral', x - 180, t, .3, .8); daj('tarasy', x + 260, t + 90, .6, .8)
    for n, w in zb.items():
        if w: a = np.array(w); s = a[:, 1] < U.SZER - 150; rozstaw('Hotele ' + n, W_[n], a[s, 0], a[s, 1], a[s, 2], U.WODA + 5, a[s, 3])
    P.log('hoteli z zestawu:', sum(map(len, zb.values())))


def wille(m):
    w = [wzor(f'willa {i}', B.willa(i)) for i in range(3)]; X, T, K, S = [], [], [], []
    for p, sz in U.liscie():
        d = np.gradient(p, axis=0); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); s = np.arange(150, L[-1] - 40, 62); x, t, k, z = np.interp(s, L, p[:, 0]), np.interp(s, L, p[:, 1]), np.arctan2(np.interp(s, L, d[:, 1]), np.interp(s, L, d[:, 0])), np.interp(s, L, sz)
        for q in (-1, 1): o = z * .50 * q; X.append(x - np.sin(k) * o); T.append(t + np.cos(k) * o); K.append(k + (0 if q < 0 else np.pi)); S.append(np.full(len(x), 1.35))
    for x0, t0, a, b, k in U.archipelag():
        for j in range(int(a / 38)): q = 2 * math.pi * j / int(a / 38); X.append([x0 + .62 * a * math.cos(q)]); T.append([t0 + .62 * b * math.sin(q)]); K.append([q + 1.57]); S.append([1.7])
    X, T, K, S = (np.concatenate(q) for q in (X, T, K, S)); v = los.integers(0, 3, len(X))
    for i in range(3): rozstaw(f'Wille {i}', w[i], X[v == i], T[v == i], K[v == i], U.WODA + 8, S[v == i])
    P.log('wille:', len(X)); b = B.Bufor()                                # linia lamp na brzegu liści, pnia i sierpa: palma czyta się nocą z kanału
    for p, sz in [*U.liscie(), *U.sierp(), U.pien()]:
        d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1)
        for q in (-1, 1): e = p + n * (np.asarray(sz) - 22)[:, None] * q; b.rura(np.column_stack([e, np.full(len(e), 24.)]), 4.2, B.L_ZLOTA, 4)
    swobodnie('Palma, linie lamp', b, lambda p: F(p[:, 0], p[:, 1], p[:, 2]))


def loze():
    """AMFITEATR „LOŻE”: osiemnaście kondygnacji tarasów na łuku, 26 km długości, poziome stropy jak w Klifie."""
    N = 18; x = np.arange(U.LOZE[0], U.LOZE[1] + 1, 24.0); f = U.zgiecie(x); k = f * np.pi / 2 / U.LUK; w = U.gl(-11800, -9600, x) * (1 - U.gl(12200, 14900, x)); zm = (1 - np.cos(f * np.pi / 2)) / k * (.06 + .94 * w); b = B.Bufor(); n = len(x)
    def g_luku(z): return U.ZALOM + np.sin(np.arccos(np.clip(1 - z * k, -1, 1))) / k
    def lico(i, z): fala = 74 * np.sin(x / 610 + i * .55) + 46 * np.sin(x / 233 + i * 1.3 + 1) + 90 * np.maximum(0, np.sin(x / 1270 + i * .23)) ** 3; return g_luku(z) - (235 + fala - 6 * i) * (.15 + .85 * w)
    def P_(g, z): return P.na_scene(x, g, z)
    wz = np.arange(n - 1); GATUNKI = np.array([B.ZIELEN, B.ZIELEN, B.KREM, B.BASEN, B.ZIELEN, B.PIASEK, B.KREM, B.ZIELEN], np.float32)
    def pola(i, r):                                                      # ogrody, baseny i place na tarasie: plamy nieregularne, każdy rząd inne
        a = U.szum(x[:-1] / 95, 0 * x[:-1] + i * 7.3 + r * .45, 31) + .35 * U.szum(x[:-1] / 41, 0 * x[:-1] + i * 3.1 + r, 32); return GATUNKI[np.clip(a / 1.35 * 8, 0, 7).astype(int)]
    for i in range(N):
        z0, z1 = zm * i / N, zm * (i + 1) / N; g = lico(i, z0); dz = z1 - z0; g2 = np.minimum(lico(i + 1, z1), g_luku(z1) + 0) if i < N - 1 else g_luku(z1); g2 = np.maximum(g2, g + 6)
        for j in range(4):
            a, c = z0 + dz * j / 4, z0 + dz * (j + 1) / 4; ekran = i in (4, 9, 14) and j in (1, 2)
            if ekran: h = (wz // 26 * 37 + i * 5) % 6; pal = np.array([B.L_KORAL, B.L_ZLOTA, B.L_CYJAN, B.L_ROZ, B.L_FIOLET, B.L_CIEPLA], np.float32); C = pal[h].copy(); C[:, 3] = .61; C[(wz % 26) == 0] = B.OKNA
            else: C = np.broadcast_to(np.float32(B.OKNA), (n - 1, 4))
            b.plat(np.stack([P_(g, a), P_(g, a + (c - a) * .74)]), C[None]); b.plat(np.stack([P_(g - 6, a + (c - a) * .74), P_(g - 6, c), P_(g, c)]), np.stack([np.where((U.szum(x[:-1] / 150, 0 * x[:-1] + i * 5.7 + j * 2.3, 33) > (.40 if j == 3 else .74))[:, None] & (i % 3 != 1), np.float32(B.ZIELEN), np.float32(B.L_CIEPLA if j == 3 and i % 3 == 1 else B.BIEL)), np.broadcast_to(np.float32(B.BIEL), (n - 1, 4))]))
        w4 = [g + 20 + (np.maximum(g2 - 3, g + 20) - g - 20) * q / 3 for q in range(4)]; b.plat(np.stack([P_(g - 6, z1), *(P_(e, z1) for e in w4), P_(np.maximum(g2, g + 20), z1)]), np.stack([np.broadcast_to(np.float32(B.KREM), (n - 1, 4)), *(pola(i, r) for r in range(3)), np.broadcast_to(np.float32(B.KREM), (n - 1, 4))]))
    swobodnie('Amfiteatr Loże', b, lambda p: p); b = B.Bufor()             # wielkie sale za szkłem, jak hale Klifu
    for x0, i, r in ((-7600, 5, 230), (-3900, 9, 190), (-600, 6, 260), (2900, 10, 200), (6100, 5, 240), (9000, 8, 210), (11300, 5, 180)):
        j = int((x0 - x[0]) / 24); z = zm[j] * i / N; g = lico(i, zm * i / N)[j]; c = P.na_scene(x0, g - 20, z); q = B.Bufor().kula((0, 0, 0), (r * 1.25, r * .75, r), [B.L_CIEPLA if a % 4 == 3 else B.OKNA if a % 2 else B.ZLOTO for a in range(12)], 13, 30, 0, 90); q.przeksztalc(lambda p, c=c: p + c); b.dolacz(q)
    swobodnie('Loże, sale', b, lambda p: p)


def piana():
    """GRZYWA PIANY: białe, postrzępione tarasy na górnym brzegu fali (x 14–31 km)."""
    x = np.arange(13800, 31400, 40.0); n = len(x); g = U.grzbiet(x); w = U.gl(13800, 15600, x) * (1 - U.gl(29500, 31400, x)); b = B.Bufor()
    for i in range(6):
        h0, h1 = 34 * i * w, 34 * (i + 1) * w; t = lambda i_: g + 55 + 96 * i_ + 52 * np.sin(x / 300 + i_ * 1.4) + 30 * np.sin(x / 118 + i_ * 2.3); a, c = t(i), t(i + 1); L = lambda t_, h_: F(x, t_, U.WODA + h_)
        C = np.array([B.ZIELEN, B.BASEN, B.KREM, B.ZIELEN, B.BIEL], np.float32)[(np.arange(n - 1) // (7 + i) + i * 2) % 5]; b.plat(np.stack([L(a, h0), L(a, h0 + (h1 - h0) * .7)]), B.OKNA); b.plat(np.stack([L(a - 5, h0 + (h1 - h0) * .7), L(a - 5, h1), L(a + 16, h1)]), np.array([B.L_CIEPLA if i == 2 else B.BIEL, B.BIEL], np.float32)); b.plat(np.stack([L(a + 16, h1), L(np.maximum(c, a + 20), h1)]), C[None])
    b.plat(np.stack([L(np.maximum(c, a + 20), h1), L(c + 60, 0 * h1 - 8)]), B.BIEL); swobodnie('Grzywa piany', b, lambda p: p)


def pod_grzywa():
    """Wieczna noc pod okapem: wstęgi ekranów na ścianie, kluby-kopuły, hotele-krople i welon wody."""
    b = B.Bufor(); pal = np.array([B.L_ROZ, B.L_FIOLET, B.L_CYJAN, B.L_ROZ, B.L_KORAL, B.L_FIOLET], np.float32)
    for r, (t0, sz, x0, x1) in enumerate(((13350, 92, -9300, 12600), (14650, 120, -8200, 11800), (15350, 60, -5200, 9900), (17250, 105, -9000, 12300))):
        x = np.arange(x0, x1, 42.0); t = t0 + 150 * np.sin(x / 1900 + r * 1.7) + 60 * np.sin(x / 640 + r); c = pal[((np.arange(len(x) - 1) // 15) * 5 + r) % 6].copy(); c[:, 3] = .81; przerwa = (np.arange(len(x) - 1) % 105) > 88; c[przerwa] = B.GRANAT; c[:, :3] *= (.45 + .55 * los.random((len(x) - 1) // 5 + 1)[np.arange(len(x) - 1) // 5])[:, None]
        G = lambda a, h: np.stack([x, t + a, np.full(len(x), h)], 1); b.plat(np.stack([G(-sz / 2, 214.), G(sz / 2, 214.)]), c[None]); b.plat(np.stack([G(-sz / 2 - 9, 60.), G(-sz / 2 - 9, 220.), G(-sz / 2, 220.)]), B.GRANAT); b.plat(np.stack([G(sz / 2, 220.), G(sz / 2 + 9, 220.), G(sz / 2 + 9, 60.)]), B.GRANAT)
    swobodnie('Pod Grzywą, ekrany', b, lambda p: F(p[:, 0], p[:, 1], p[:, 2])); k = B.Bufor().kula((0, 0, 0), (120, 120, 84), [B.L_ROZ, B.GRANAT, B.GRANAT, B.L_FIOLET, B.GRANAT, B.L_CYJAN, B.GRANAT, B.L_ROZ], 9, 24, 0, 90); kl = wzor('klub', k); n = 64
    x = los.uniform(-9200, 12200, n); t = los.choice([12950, 13900, 15000, 15750, 17000, 17700], n) + los.uniform(-160, 160, n); rozstaw('Kluby', kl, x, t, 0, 110, los.uniform(.5, 1.35, n)); b = B.Bufor()
    for i, x0 in enumerate(np.arange(-9000, 15200, 830)):
        y, z = okap(x0); s = float(U.zgiecie(x0)); q = B.kropla(420 + 330 * ((i * 7) % 5) / 4); q.skaluj((1.25, 1.25, -1)); q.przeksztalc(lambda p, x0=x0, y=y, z=z, s=s: np.stack([x0 + p[:, 0], y - 130 + p[:, 1] - U.R_RINGU * 0, z - 690 * s + p[:, 2]], 1)); b.dolacz(q)
    swobodnie('Hotele Krople', b, lambda p: P.na_scene(p[:, 0], -U.BRZEG - p[:, 1], p[:, 2] - U.POZIOM)); w, A = [], []
    for x0, sz in ((10050, 210), (10420, 130), (10680, 260)):              # welon: 8 km spadku z okapu do zatoki pod Lożami
        u = np.linspace(0, 1, 9); v = np.linspace(0, 1, 40); Ux, V = np.meshgrid(u, v); x = x0 + (Ux - .5) * sz * (1 + .8 * V); y, z = okap(x0); y = y + 60 + 210 * np.sqrt(V) + 14 * np.sin(Ux * 9); zz = (z - 300) + (U.POZIOM + 18 - z + 300) * V ** 1.0; p = P.na_scene(x, -U.BRZEG - y, zz - U.POZIOM); a = np.stack([Ux, V * 6, np.full_like(V, x0 / 500)], -1); a[..., 1] = V
        w.append(np.stack([p[:-1, :-1], p[:-1, 1:], p[1:, 1:], p[1:, :-1]], 2).reshape(-1, 4, 3)); A.append(np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1]], 2).reshape(-1, 4, 3))
    q, a = np.concatenate(w), np.concatenate(A); me = baza.siatka('Welon', q.reshape(-1, 3), (np.arange(len(q))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(), [('welon', 'FLOAT_VECTOR', a.reshape(-1, 3))], mat_welonu(), plaskie=False); baza._kolekcja(KOL).objects.link(bpy.data.objects.new('Welon', me))


def wstega_i_ruch(m):
    """Tor regat z pierścieni, jachty w marinie i na redzie, promy na szlaku, żaglówki."""
    import statki
    p = U.wstega(168); d = np.roll(p, -1, 0) - np.roll(p, 1, 0); a = np.arctan2(d[:, 1], d[:, 0]); rozstaw('Wstęga, pierścienie', wzor('pierścień', B.pierscien(110)), p[:, 0], p[:, 1], a, p[:, 2]); q = U.wstega(840); q = np.concatenate([q, q[:1]]); b = B.Bufor()
    for s in (-118, 118): e = np.gradient(q[:, :2], axis=0); e /= np.linalg.norm(e, axis=1, keepdims=True); b.rura(np.column_stack([q[:, 0] - e[:, 1] * s, q[:, 1] + e[:, 0] * s, q[:, 2]]), 4, B.L_CYJAN if s < 0 else B.L_KORAL, 4)
    swobodnie('Wstęga, tor', b, lambda v: F(v[:, 0], v[:, 1], v[:, 2]))
    def flota(nazwa, xs, ts, ks, h, s=1.0):
        w = statki.wczytaj(nazwa, True)
        if w.name not in baza._kolekcja('Wzory').objects: baza._kolekcja('Wzory').objects.link(w)
        rozstaw('Flota ' + nazwa, w, xs, ts, ks, h, s)
    lo, hi = statki.wymiary('jacht'); na_wodzie = U.WODA - lo[2] - 14; X, T, K = [], [], []
    for os_, sz in U.ramiona():
        d = np.gradient(os_, axis=0); L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(os_, axis=0).T))])
        for j, s in enumerate(np.arange(420, L[-1] - 60, 260)):
            x, t, k = np.interp(s, L, os_[:, 0]), np.interp(s, L, os_[:, 1]), math.atan2(np.interp(s, L, d[:, 1]), np.interp(s, L, d[:, 0])); z = np.interp(s, L, sz) + 236; q = 1 if j % 2 else -1; X.append(x - math.sin(k) * z * q); T.append(t + math.cos(k) * z * q); K.append(k + q * 1.45)
    for x, t, k in ((13500, 2300, .4), (17800, 3200, 2.2), (19300, 5600, 1.2), (23200, 5200, -1.0), (24100, 8900, .7), (28300, 5200, .2), (9600, 2700, -.5), (6900, 5300, 2.6), (35500, 4600, .3), (36500, 9800, 1.1), (40700, 9900, 2.0), (38300, 12500, .1)): X.append(x); T.append(t); K.append(k)
    flota('jacht', X, T, K, na_wodzie); lo, hi = statki.wymiary('liniowiec'); h = -lo[2]
    flota('liniowiec', [12210, 13210, 12500, 15000, 18600, 23900, 28400, 33900, 9900, 5200], [1500, 1520, 2750, 2500, 1500, 1250, 1700, 1500, 1500, 900], [1.57, 1.57, .3, .12, 0, 0, 0, 0, .25, .1], np.array([20, 20, 60, 260, 420, 430, 430, 430, 330, 430.]) + h)
    z = B.Bufor(); z.dodaj([[(-14, 0, 2), (12, 0, 2), (3, 0, 44), (3, 0, 44)], [(-16, -5, 0), (18, 0, 3), (18, 0, 3), (-16, 5, 0)]], B.BIEL); w = wzor('żaglówka', z); n = 5000; x, t = los.uniform(-7000, 46000, n), los.uniform(900, 15000, n); s = (m.czytaj(m.sd, x, t) < -70) & (los.random(n) < .45) & (m.czytaj(m.sd, x, t) > -900); rozstaw('Żaglówki', w, x[s], t[s], los.uniform(0, 6.28, s.sum()), U.WODA, los.uniform(.8, 1.6, s.sum()))


def dolne_nabrzeze():
    """DOLNE NABRZEŻE: 1,9 km otwartej burty kanału pod plażą. Tu cumują szybkie kuriery i jachty bez rozkładu: wejście do półświatka."""
    x0, x1, y0, y1, z0, z1 = 7250., 9150., -2700., -1120., -2290., -790.; baza.wytnij(x0, x1, y0, y1, z0, z1, 'Dolne Nabrzeże'); b = B.Bufor(); L = x1 - x0; pal = (B.L_ROZ, B.L_FIOLET, B.L_CYJAN, B.L_KORAL)
    b.pudlo(x0, x1, y0 - 30, y0, z0, z1, B.GRANAT); b.pudlo(x0, x1, y0, -1600, z1 - 4, z1 + 26, B.GRANAT); b.pudlo(x0 - 40, x0, y0, -1580, z0, z1, B.GRANAT); b.pudlo(x1, x1 + 40, y0, -1580, z0, z1, B.GRANAT)
    for d, r, c, yy in ((0, 46, B.BIEL, -1530), (62, 9, pal[0], -1500), (92, 6, pal[1], -1500)):          # rama otworu: biała obręcz i dwie linie neonu
        k = np.radians(np.linspace(0, 360, 61)); o = B.owal(.5 * L + 10 - d, .5 * (z1 - z0) + 10 - d, 60, 9); o = np.concatenate([o, o[:1]]); b.rura(np.stack([.5 * (x0 + x1) + o[:, 0], np.full(61, float(yy)), .5 * (z0 + z1) + o[:, 1]], 1), r, c, 8)
    for i, z in enumerate((z0, z0 + 380, z0 + 760, z0 + 1130)):
        y = -1330 - 210 * i; b.pudlo(x0, x1, y0, y, z, z + 34, (.10, .10, .12, 0.)); b.pudlo(x0, x1, y - 2, y + 4, z + 8, z + 26, pal[i]); n = 26
        for j in range(n): a = x0 + (j + .5) * L / n; g = 90 + 170 * ((j * 7 + i * 3) % 5) / 4; yy = y0 + 330 + .8 * g - 60 * i; hh = 120 + .9 * g; b.pudlo(a - 31, a + 31, y0, yy, z + 34, z + hh, B.OKNA, B.GRANAT); b.pudlo(a - 27, a + 27, yy + 2, yy + 8, z + hh * .52, z + hh * .86, pal[(j * 3 + i) % 4]); b.pudlo(a - 31, a + 31, yy + 2, yy + 5, z + 40, z + 52, B.L_CIEPLA)
        if i < 3:
            for j in range(4): a = x0 + 260 + 460 * j + 90 * i; b.pudlo(a - 24, a + 24, y, y + 210 - 40 * i, z + 14, z + 30, B.KREM); b.pudlo(a - 3, a + 3, y, y + 205 - 40 * i, z + 30, z + 33, pal[(i + 1) % 4])
    for a in np.linspace(x0, x1, 5)[1:-1]: b.rura([(a, -1700, z0), (a, -1700, z1)], 26, B.GRANAT, 8); b.rura([(a, -1670, z0 + 60), (a, -1670, z1 - 60)], 5, B.L_FIOLET, 4)
    swobodnie('Dolne Nabrzeże', b, lambda p: P.na_scene(p[:, 0], -U.BRZEG - p[:, 1], p[:, 2] - U.POZIOM))
    for x, y, z, r in ((x0 + 480, -1640, z0 + 560, (1., .16, .5)), (x1 - 480, -1640, z0 + 560, (.45, .2, 1.)), (.5 * (x0 + x1), -1640, z1 - 200, (.2, .7, 1.))): baza.swiatlo(x, y, z, 7.0, (800, 420), r, (0, -1, -.35), na_osi=False)
    import statki
    w = statki.wczytaj('jacht', True); lo, _ = statki.wymiary('jacht')
    for x, y, z in ((x0 + 520, -1290, z0 + 120), (x0 + 1430, -1420, z0 + 500)):
        o = bpy.data.objects.new('Jacht bez rozkładu', w.data); baza._kolekcja(KOL).objects.link(o); m = baza.rama('centrum', x, y, z - lo[2]); o.matrix_world = baza.Matrix([list(map(float, q)) for q in m])


def pasaze_pod_wode():
    """Dzisiejsze pasaże techniczne nad miastem kończą się dworcami i schodzą pod dno morza; w tym procesie wycina je z siatki nawierzchni."""
    if getattr(baza, '_miasto_b', False): return
    baza._miasto_b = True; wstaw = baza._wstaw_siatke
    def wstaw3(nazwa, a, plik):
        if nazwa == 'Nawierzchnia':
            V = plik.tab(a['poz'], 3).astype(float); s, t, h = P._plan(V); zle = np.zeros(len(V), bool)
            for t0, h0, pol, x0 in U.PASAZE: zle |= (np.abs(t - t0) < pol) & (h > 45) & (h < h0 + 260) & (s > x0) & (s < 60000)
            idx = plik.tab(a['idx']).reshape(-1, 3).astype(np.int64); zost = ~zle[idx].any(1); P.log('pasaże pod wodą: trójkątów', int((~zost).sum())); plik = P._Podmiana(plik, a['idx'], idx[zost].astype(np.uint32).ravel())
        return wstaw(nazwa, a, plik)
    baza._wstaw_siatke = wstaw3; k = 2 * np.pi / P.OBWOD * round(P.OBWOD / 36864)
    for i, (t0, h0, _, x0) in enumerate(U.PASAZE):
        y = k * (U.S_KORONY + x0); t, h = (t0 + 284 * math.sin(2 * y) + 99 * math.cos(5 * y + .82), h0 + 52 * math.sin(4 * y + .16) + 22 * math.cos(7 * y)) if i == 0 else (t0 + 312 * math.sin(y - .57) + 154 * math.sin(3 * y + 1.251), h0 + 91 * math.cos(3 * y + .07) + 37 * math.sin(8 * y))
        b = B.schodki(((420, 330, h * .45), (360, 290, h * .8), (330, 270, h * 1.0))); b.dolacz(B.Bufor().kula((0, 0, h), (330, 270, 210), [B.OKNA, B.BIEL, B.OKNA, B.L_CIEPLA, B.OKNA, B.BIEL, B.OKNA, B.ZLOTO], 9, 36, 0, 90)); postaw(f'Dworzec pod Falą {i + 1}', b, x0 + 160, t, h=0)


def plaza(m):
    """Życie na plaży: parasole, kluby z basenami, mola."""
    n = 90000; x = los.uniform(-9000, 47000, n); b = U.brzeg(x); t = b - los.uniform(14, 92, n); s = (m.czytaj(m.kod, x, t) == 1) & (U.szum(x / 130, t / 40, 41) > .52) & (t > 560); rozstaw('Parasole', wzor('parasol', B.parasol()), x[s], t[s], los.uniform(-.3, .3, s.sum()), U.WODA + 4.5, 1.25); P.log('parasole:', int(s.sum()))
    x = np.arange(-9000, 47000, 310.0); b = U.brzeg(x); t = b - 118; s = (m.czytaj(m.kod, x, t) == 1) & (t > 520)
    for i in (0, 1): q = s & (np.arange(len(x)) % 2 == i); rozstaw(f'Kluby plażowe {i}', wzor(f'klub plażowy {i}', B.klub_plazowy(i)), x[q], t[q], math.pi, U.WODA + 7, 1.3)
    for x0 in (2300., 9900., 14700., 18550., 24300., 28600., 34900., 41500., 48800., 55600.): postaw('Molo', B.molo(), x0, float(U.brzeg(x0)) - 40, h=U.WODA)


CZESCI = dict(woda=lambda m: woda(), lad=lad, zielen=zielen, plaza=plaza, znaki=lambda m: znaki(), hotele=hotele, wille=wille, loze=lambda m: loze(), piana=lambda m: piana(), noc=lambda m: pod_grzywa(), ruch=wstega_i_ruch, nabrzeze=lambda m: dolne_nabrzeze())


def zbuduj(tylko=None):
    U.R_RINGU = P.R_RINGU; P.usun_zabudowe(U.zajete); pasaze_pod_wode(); m = Mapa()
    for n, f in CZESCI.items():
        if tylko and n not in tylko: continue
        f(m); P.log('gotowe:', n)
