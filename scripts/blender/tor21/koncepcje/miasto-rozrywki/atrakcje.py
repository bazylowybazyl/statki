# MIASTO ROZRYWKI · wielka kolejka, park i światła jako obiekty sceny: część stała i część ruchoma w chwili t (składy, smugi, wieża, karuzela, hologramy).
import math
import numpy as np
import kolejka as F
import park as PK
import uklad as U

STALE, RUCH = 'PN atr ', 'PN atr ruch '


def obiekt(b, nazwa, zlacz=.02, kat=50.0):
    """Obiekt z gładkim cieniowaniem: wierzchołki o tym samym położeniu i barwie zespolone, krawędzie ostrzejsze niż `kat` zostają ostre."""
    if not (b.q or b.t): return None
    import bpy
    from siatki import kol
    o = bpy.data.objects.new(nazwa, _siatka(b, nazwa, zlacz, kat)); kol().objects.link(o); return o


def _siatka(b, nazwa, zlacz, kat, plan=True):
    """plan=False — bryła lokalna w metrach, y w prawo (w scenie w lewo, więc odbita)."""
    import baza, przyroda as P
    Q = np.concatenate(b.q) if b.q else np.zeros((0, 4, 3)); T = np.concatenate(b.t) if b.t else np.zeros((0, 3, 3)); c = np.concatenate([np.repeat(np.concatenate(b.c), 4, 0) if b.c else np.zeros((0, 4)), np.repeat(np.concatenate(b.d), 3, 0) if b.d else np.zeros((0, 4))]); v = np.concatenate([Q.reshape(-1, 3), T.reshape(-1, 3)]); n = len(Q); i = np.concatenate([(np.arange(n)[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3])).ravel(), 4 * n + np.arange(3 * len(T))]); k = np.zeros(len(v), np.uint64)
    for a, m in zip(np.concatenate([np.rint(v / zlacz), np.rint(c * 255)], 1).astype(np.int64).T, (0x9E3779B97F4A7C15, 0xC2B2AE3D27D4EB4F, 0x165667B19E3779F9, 0x27D4EB2F165667C5, 0x85EBCA77C2B2AE63, 0x2545F4914F6CDD1D, 0x9FB21C651E98DF25)): k = (k ^ a.astype(np.uint64)) * np.uint64(m); k ^= k >> np.uint64(29)
    _, ix, inv = np.unique(k, return_index=True, return_inverse=True); f = inv.reshape(-1)[i].reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; v = v[ix]; f = f if plan else f[:, ::-1]; me = baza.siatka(nazwa, P.na_scene(v[:, 0], v[:, 1], v[:, 2]) if plan else v * (1, -1, 1), f.ravel(), [('Color', 'FLOAT_COLOR', c[ix])], baza.material_kodow(), plaskie=False); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(kat)); return me


def wytnij():
    """Lej w lagunie parku: otwór w płycie tarasu pod morzem."""
    import baza
    (cx, cg), r = U.LEJ['s'], U.LEJ['r'] - 4; e = np.linspace(-1, 1, 8)
    for a, q in zip(e, e[1:]): w = math.sqrt(1 - min(abs(a), abs(q)) ** 2) if a * q > 0 else 1.0; baza.wytnij(cx + a * r, cx + q * r, -2160 - cg - r * w, -2160 - cg + r * w, -900, -396, 'lej w lagunie parku')


def kolejka_stala():
    import bryly_kolejki as BK, zapadlisko, przyroda as P
    for n, f in (('maszty', BK.maszty), ('dworzec', BK.dworzec), ('kołnierz', BK.kolnierz), ('lej', BK.krater), ('zaułek', BK.zaulek)): obiekt(f(), STALE + n)
    c = U.LEJ['s']; mg = [(P.na_scene(c[0] + 150 * math.cos(f), c[1] + 150 * math.sin(f), 6 - 40 * (i % 3)), 34 + 10 * (i % 2)) for i, f in enumerate(np.linspace(0, 6.1, 15))]; K0 = F.ramka(F.s_zn('kurtyna') - 60)[0]; mg += [(P.na_scene(*(K0 + (dx, dg, 30 + 22 * abs(dx) / 40))), 46) for dx, dg in ((-40, 40), (-10, 10), (30, -30), (0, 60))]
    Bz = PK.bystrze()['P'][-1]; mg += [(P.na_scene(Bz[0] + a, Bz[1] + q, 22 + z), r) for a, q, z, r in ((-30, 0, 0, 30), (26, 10, 4, 28), (0, -34, 10, 34), (8, 30, 2, 26), (-12, -70, 4, 26))]; zapadlisko.mgla(mg, .34)


def park_stale():
    import bryly_parku as BP, wzory
    from siatki import instancje
    for n, b in BP.nieruchome(): obiekt(b, STALE + 'park · ' + n)
    M_ = BP.miejsca_pawilonow(); instancje(STALE + 'park · pawilony', BP.pawilon().wzor('pawilon rafy'), M_[:, 0], M_[:, 1], U.wysokosc(M_[:, 0], M_[:, 1]), M_[:, 2]); L = np.random.default_rng(11)
    # Bulwar z miasta: te same odcinki promenady (donice, stragany, ludzie) po obu stronach alei i na moście wejściowym.
    kk = np.arange(-180, 180, 4.7); X, G, Q = [], [], []
    for r in (PK.R0 - 40, PK.R0 + 40): x, g = U.biegun_parku(r, kk); X.append(x); G.append(g); Q.append(np.radians(kk) + math.pi / 2 + (math.pi if r > PK.R0 else 0))
    X, G, Q = map(np.concatenate, (X, G, Q)); od = np.min([np.hypot(X - a, G - c) for a, c, _ in M_], 0); w = PK.LILIOWIEC; ok = (U.park_lad(X, G) > 44) & (od > 44) & (np.hypot(X - w['x'], G - w['g']) > 165) & (np.hypot(X - PK.MUSZLA_B[0], G - PK.MUSZLA_B[1]) > 205) & (np.hypot(X - PK.UKWIAL['x'], G - PK.UKWIAL['g']) > 95) & (np.hypot(X - PK.KOLYSKA['x'], G - PK.KOLYSKA['g']) > 80) & (np.min([np.hypot(X - a, G - c) - p for a, c, p in PK.PERLY], 0) > 36) & (np.hypot(X - PK.X_BRAMY, G - PK.G_BRAMY) > 130); X, G, Q = X[ok], G[ok], Q[ok]
    for i in range(2): m = np.arange(len(X)) % 2 == i; wzory.stawiaj(f'bulwar{i}', X[m], G[m], U.wysokosc(X[m], G[m]) + .3, Q[m], 1.0, nazwa=f'PN promenada parku {i}')
    n = 22000; r, k = PK.R0 + L.uniform(-220, 240, n), L.uniform(-180, 180, n); x, g = U.biegun_parku(r, k); l = U.park_lad(x, g); ok = (l > 25) & (U.szum(x / 60, g / 60, 3) < .70); x, g = x[ok], g[ok]; z = np.concatenate([PK.zajete(x[a:a + 3000], g[a:a + 3000], 6) for a in range(0, len(x), 3000)]); od = np.concatenate([np.min([np.hypot(x[a:a + 3000] - p, g[a:a + 3000] - q) for p, q, _ in M_], 0) for a in range(0, len(x), 3000)]); ok = ~z & (od > 34) & (np.abs(np.hypot(x - PK.S[0], g - PK.S[1]) - PK.R0) > 54); wzory.sadz(x[ok], g[ok], U.wysokosc(x[ok], g[ok]) - .3, 15, dict(palma=4, daktylowiec=2.5, pinia=1.2, kwitnace=1.8, krzew=2.2, bananowiec=.6), los=L)
    B = PK.bystrze(); q = np.nonzero(B['s'] < B['s'][-1] - B['zjazd'] - 60)[0][::5]; ro = B['P'][q, :2] - np.array(PK.MUSZLA_B); ro /= np.linalg.norm(ro, axis=1, keepdims=True); wzory.sadz(B['P'][q, 0] - ro[:, 0] * 21, B['P'][q, 1] - ro[:, 1] * 21, B['P'][q, 2] + 5, 10, dict(palma=3, krzew=2, kwitnace=.6), los=L)


def ruch(t, t_parku=12.0, t_swiatel=3.0, fotel=False, hologramy=None, tryby=None, okret=1e9):
    """Wszystko, co się rusza, w jednej chwili; poprzednie znika. fotel — pierwszy rząd składu 0 zostaje pusty dla kamery."""
    import bpy
    import bryly_kolejki as BK, bryly_parku as BP, bryly_swiatel as BS, zapadlisko, przyroda as P
    for o in [o for o in bpy.data.objects if o.name.startswith(RUCH)]: me = o.data; bpy.data.objects.remove(o); (bpy.data.meshes.remove(me) if me.users == 0 else None)
    s, S = BK.skladow_w_ruchu(t, 1, 0); obiekt(s, RUCH + 'składy'); pe = int(BK.F.peron(t, 0)); obiekt(BK.wnetrza_bliskie(float(S[0]), pe), RUCH + 'wnętrza', .003); obsadz(BK.wagony(float(S[0]), pe), 1 if fotel else 0); obiekt(BK.belka_kolejki(S), RUCH + 'belka'); obiekt(BK.tor_w_tunelu(S), RUCH + 'belka w tunelu')
    for n, b in BP.ruchome(t_parku, True): obiekt(b, RUCH + 'park · ' + n)
    L = F.tor().L; pl, st = F.s_zn('plusk'), F.s_zn('peron0') + L                                 # skład na wodzie ciągnie za sobą dwa pióropusze
    for q in S:
        if pl - 60 < q < pl + 1150:
            mg = []
            for i in range(9):
                p, T, R, _ = F.ramka(q - 60 - i * 34)
                for z in (-1, 1): e = p + R * z * (24 + 7 * i); mg.append((P.na_scene(e[0], e[1], 18 + 34 * math.sin(min(1, (i + 1) / 6) * math.pi * .7)), 20 + 5.5 * i))
            zapadlisko.mgla(mg, .55); o = max((o for o in bpy.data.objects if o.name.startswith('PN mgła')), key=lambda o: o.name); o.name = RUCH + 'pióropusz'
    z = [F.ramka(q - np.arange(900, -160, -40.0))[0][:, :2] for q in S]; z = [q for q in z if np.hypot(*(q[-1] - U.PARK['s'])) < 1300]; tr = dict(tryby or {}); zd = {}
    if z and 'park' not in tr: tr['park'], zd['park'] = 'kometa', z[0]
    BS.podlogi(t_swiatel, tr, zd); BS.hologramy(t_swiatel, hologramy, okret)


_LUDZIE = {}
def obsadz(wagony, bliskie=0):
    """Fotele i ludzie w składzie przy kamerze: wspólne siatki, osobne obiekty. `bliskie` — ile pierwszych wagonów dostaje dokładne sylwetki."""
    import bpy
    import pasazerowie as PS, przyroda as P
    from mathutils import Matrix
    from siatki import Bryla, kol
    def wzor(nr, dokl):
        k = (nr, dokl)
        if k not in _LUDZIE:
            if nr < 0: b = PS.fotel()
            else: Q, C = PS.pasazer(nr, dokl); b = Bryla(); b.czworokaty(Q, C)
            _LUDZIE[k] = _siatka(b, f'PN pasażer {nr}{"" if dokl else " daleki"}', .0004, 62.0 if nr >= 0 else 40.0, False); _LUDZIE[k].use_fake_user = True
        return _LUDZIE[k]
    for i, (C, t, r, u) in enumerate(wagony):
        s0 = P.na_scene(*C); E_ = [(P.na_scene(*(C + v * 40)) - s0) / 40 for v in (t, -r, u)]; M = np.stack(E_, 1); L = np.random.default_rng([6, i])
        for rz, m, x, y, nr in PS.obsada(F.SKLAD['wagon'], i):
            for n in (-1, nr) if nr >= 0 else (-1,): p = s0 + M @ np.array([x, -y, 0.0 if n < 0 else L.uniform(-.012, .012)]); o = bpy.data.objects.new(RUCH + 'pasażer', wzor(n, i < bliskie or n < 0)); o.matrix_world = Matrix([[*M[0], p[0]], [*M[1], p[1]], [*M[2], p[2]], [0, 0, 0, 1]]); kol().objects.link(o)


# ── Kamery przy kolejce ──
def czas_dla(s, nr=0):
    """Chwila, w której środek składu nr 0 jest w metrze s."""
    T = F.tor(); t = float(np.interp(s % T.L, T.s, T.t)); return t + (F.POSTOJ if s % T.L > F.s_zn('peron1') else 0)


def _kier(v): return np.array([v[0], -v[1], v[2]], float)
def fotel(s, pochyl=-4.0, obrot=0.0, fov=74.0, rzad=-3, wyzej=.92):
    """Oczy pasażera w przejściu trzeciego rzędu od dziobu; s — metr toru w środku składu. Przed nim dwa rzędy z rękami w górze, dziób i tor."""
    import pasazerowie as PS, przyroda as P
    K = F.SKLAD; q = s + (K['wagonow'] - 1) / 2 * (K['wagon'] + K['przerwa']); p, T, R, Up = F.ramka(q); a, e = math.radians(obrot), math.radians(pochyl); d = (T * math.cos(a) + R * math.sin(a)) * math.cos(e) + Up * math.sin(e); g = Up * math.cos(e) - (T * math.cos(a) + R * math.sin(a)) * math.sin(e); o = p + T * (PS.rzedy(K['wagon'])[rzad] - .25) + Up * wyzej; k = P.na_scene(*o); return dict(miejsce='centrum', oko=k, cel=k + _kier(d) * 1000, przod=_kier(d), gora=_kier(g), fov=fov, okret=None, blisko=.12)


def przy_skladzie(s, kat=195.0, odl=190.0, wyzej=36.0, cel=20.0, opad=8.0, fov=54.0):
    """Oko obok jadącego składu: `kat` — kierunek w planie od składu do oka [°], `cel` — ile metrów przed środkiem składu patrzy."""
    import przyroda as P
    p, _, _, _ = F.ramka(s + cel); k = math.radians(kat); return dict(P.kadr(tuple(p + np.array([math.cos(k) * odl, math.sin(k) * odl, wyzej])), tuple(p - (0, 0, opad)), fov), okret=None, blisko=1.0)
