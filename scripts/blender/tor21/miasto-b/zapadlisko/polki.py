# ZAPADLISKO · posadzki trzech półek z ulicami, ogrodami i plamami lamp, gzymsy (linie światła, które rysują amfiteatr), ściany za modułami, rów pod Koło.
# Sześć wycinków po łuku; każdy niesie wszystkie trzy półki i cztery gzymsy. Układ planu (x, g, h).
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj

U = M.U
KRAWEDZIE = np.radians([-90., 30., 60., 90., 120., 150., 270.])
SZYBA0, SZYBA1 = U.SZYBA[0], U.SZYBA[1]
LINIA = [(1.0, .56, .20, .81), (1.0, .56, .20, .81), (1.0, .34, .05, .81), (1.0, .045, .38, .81)]                       # gzymsy: złoty, złoty, bursztynowy, różowy
GZYMS_GORA = [(.50, .45, .36, .06), (.44, .39, .305, .06), (.165, .092, .055, .06), (.155, .150, .142, .06)]
GZYMS_LICO = [BIEL, BIEL, RDZA, (.20, .195, .185, 0.)]
KOL_MURU = [(.36, .32, .25, 0.), (.30, .235, .165, 0.), (.115, .085, .066, 0.), (.060, .058, .060, 0.)]


def _szum(x, g, sk, z=0): return U.szum(x / sk, g / sk, z)


def barwa_posadzki(w, x, g, f, da, zielen=False):
    """Barwa (n, 4) w punktach półki w: f — ułamek głębokości, da — metry od osi najbliższej ulicy poprzecznej."""
    n = _szum(x, g, 130, 6); n2 = _szum(x, g, 31, 9); b = np.empty((len(x), 4)); b[:, 3] = .06
    def ust(m, c, t=1.0): b[m, :3] = np.asarray(c[:3]) * (t if np.ndim(t) == 0 else np.asarray(t)[m][:, None])
    zm = .88 + .24 * n2; ulica = np.abs(da) < 9.5
    if w == 0:
        ust(np.ones(len(x), bool), (.40, .355, .275), zm); ogr = ((f > .105) & (f < .16)) | ((f > .425) & (f < .525)) | ((f > .885) & (f < 1.08)); ust(ogr & ~ulica, (.43, .36, .25), zm)      # żwirowe alejki, trawniki leżą na nich osobno
        ust((f > .345) & (f < .365) | (f > .585) & (f < .60), (.27, .235, .18), zm); ust((f > 1.08) & (f < 1.12), (.31, .215, .11), zm)
        if zielen: m = ogr & ~ulica; b[m, :3] = b[m, :3] * .35 + np.array((.06, .115, .03)) * .65
    elif w == 1:
        ust(np.ones(len(x), bool), (.205, .140, .092), zm); ust((f > .31) & (f < .37) | (f > .49) & (f < .55) | (f < .09), (.120, .092, .072), zm); ust((f > .37) & (f < .49) & (n > .5) & ~ulica, (.27, .165, .085), zm); ust((f > .80) & (f < .88), (.115, .088, .068), zm); ust((f > .90) & (f < 1.09) & (n < .48) & ~ulica, (.155, .125, .095), zm); ust((f > .90) & (f < 1.09) & (n2 > .68) & ~ulica, (.235, .12, .06), zm)
    else:
        ust(np.ones(len(x), bool), (.092, .080, .074), zm); ust((f > .38) & (f < .58) | (f < .09), (.052, .049, .050), zm); ust(n > .60, (.040, .038, .043), zm); ust((f > .85) & (f < .95), (.060, .054, .054), zm); ust((n2 > .70) & (f > .95), (.13, .075, .045), zm)
    ust(ulica & (f < 1.10), ((.33, .29, .225), (.100, .078, .062), (.050, .047, .050))[w], zm); return b


def _kolory_lamp(w, P):
    if w == 0: return np.tile(np.array(M.ZLOTE) * .78, (len(P), 1))
    if w == 1: return np.array(M.BURSZTYN) * (1.10 + .35 * (_szum(P[:, 0], P[:, 1], 180, 4) > .5))[:, None]
    q = _szum(P[:, 0] + 40, P[:, 1], 210, 1); return np.where((q < .52)[:, None], np.array(M.MAGENTA) * 1.35, np.where((q < .82)[:, None], np.array(M.POMARANCZ) * 1.35, np.array(M.LAZUR) * 1.6))


_L = {}
def lampy_swiatla(w):
    """Lampy półki do wypalenia: x, g, h, r, g, b, promień."""
    if w not in _L: P = M.lampy(w); _L[w] = np.column_stack([P, np.full(len(P), M.WYSOKOSC[w] + 15.0), _kolory_lamp(w, P), np.full(len(P), 18.0)])
    return _L[w]


def _tlo(w):
    """Światło bez lamp: od okien muru, od linii gzymsu nad głową, na Sierpie turkus zapory."""
    c = [np.array(M.ZLOTE), np.array(M.BURSZTYN), np.array((1.0, .30, .22))][w]
    def f(P, N):
        q, a = M.qa(P[:, 0], P[:, 1]); d = np.maximum((M.PIETRA[w][0] - .018 - q) * 3500, 0); e = (.20, .24, .20)[w] * np.exp(-d / 70) + (.050, .055, .045)[w]; L = e[:, None] * c
        if w == 0: s = gladko(SZYBA0 - .05, SZYBA0 + .06, a) * (1 - gladko(SZYBA1 - .06, SZYBA1 + .05, a)); L = L * (1 - .45 * s[:, None]) + (s * (.42 * np.exp(-d / 170) + .08))[:, None] * np.array(M.TON)
        return L * np.clip(N[:, 2:] * .6 + .4, 0, 1)
    return f


def _linie_a(w, k, krok, ulice=True):
    """Kąty siatki wycinka k: co `krok` metrów i oba brzegi ulic poprzecznych. Skrajne wycinki kończą się poza ujściem i są docinane."""
    q = M.q_rzedu(w, .5) if w < 3 else M.PIETRA[3][0]; a0, a1 = max(KRAWEDZIE[k], -.24), min(KRAWEDZIE[k + 1], PI + .24); r = q * 3500; n = max(2, round((a1 - a0) * r / krok)); t = np.linspace(a0, a1, n + 1)
    if ulice and w < 3: u = np.array([v + z * 9.0 / r for v in M.ulice(w) for z in (-1, 1)]); u = u[(u > a0 + 4 / r) & (u < a1 - 4 / r)]; t = t[[np.abs(u - v).min(initial=9) > 5 / r or i in (0, n) for i, v in enumerate(t)]]; t = np.sort(np.concatenate([t, u]))
    return t


F0 = [(-.25, -.13, -.03, .015, .055, .105, .16, .25, .345, .365, .39, .425, .475, .525, .55, .585, .60, .69, .785, .82, .845, .885, .935, .985, 1.035, 1.08, 1.12, 1.165),
      (-.27, -.14, -.03, .01, .045, .09, .20, .31, .345, .37, .43, .49, .515, .55, .66, .77, .80, .84, .88, .92, .98, 1.04, 1.09, 1.12, 1.18),
      (-.26, -.14, -.03, .005, .04, .09, .24, .38, .42, .475, .53, .58, .70, .85, .885, .92, .95, 1.01, 1.06, 1.12, 1.17)]
F1 = [(-.25, .0, .11, .165, .345, .425, .525, .60, .785, .885, 1.08, 1.165), (-.27, .0, .09, .31, .37, .49, .55, .77, .88, 1.09, 1.18), (-.26, .0, .09, .38, .58, .85, .95, 1.17)]


def _probkuj(f, x, g, dx, n=14):
    """Średnia f(x, g) z n punktów wokół każdego miejsca: dalekie poziomy mają uśrednione lampy, a nie przypadkowe."""
    L = los(3, n); return sum(f(x + a * dx, g + b * dx) for a, b in L.uniform(-.5, .5, (n, 2))) / n


def posadzka(s, w, k, lod):
    a = _linie_a(w, k, (15.0, 52.0, 220.0)[lod], lod == 0); F = np.array([F0[w], F1[w], (-.25, .5, 1.165)][lod]); q = M.q_rzedu(w, F); x, g = M.pkt(q[:, None], a[None]); h = np.full(x.shape, float(M.WYSOKOSC[w])); P = np.stack([x, g, h], -1); ul = M.ulice(w)
    da = lambda X, G: (lambda q_, a_: ((a_[:, None] - ul[None]) * (q_ * 3500)[:, None])[np.arange(len(a_)), np.abs(a_[:, None] - ul[None]).argmin(1)])(*M.qa(X, G))
    K = lambda X, G: barwa_posadzki(w, X, G, M.f_rzedu(w, M.qa(X, G)[0]), da(X, G), lod == 2)
    if lod == 0:
        c = (P[:-1, :-1] + P[1:, 1:]) / 2; kol = K(c[..., 0].ravel(), c[..., 1].ravel()).reshape(*c.shape[:2], 4); s.plat(P, kol, False, odwroc=False)
    else: X, G = x.ravel(), g.ravel(); kol = _probkuj(K, X, G, 40.0 if lod == 1 else 160.0); kol[:, 3] = .06; s.plat(P, kol.reshape(*x.shape, 4), False)
    return s


def _profil_gzymsu(s, w, a, lod, ekran=None):
    """Gzyms w (0 korona … 3 krawędź Dołu) dla kątów a. Wierzch, balustrada, lico, linia światła, podniebienie."""
    q0 = M.PIETRA[w][0]; g0 = (M.GORA if w == 0 else M.WYSOKOSC[w - 1]) + 1.0; n = len(a); N = M.normalna(a); r = lambda d, z: np.stack([*M.pkt(q0, a), np.full(n, g0 + z)], -1) + np.column_stack([N * d, np.zeros(n)]); br = -.034 * 3500                       # d — metry na zewnątrz od muru
    li, go, li_ = GZYMS_LICO[w], GZYMS_GORA[w], LINIA[w]
    if w == 0: st = [r(22, 0), r(-10, 0), r(-45, 0), r(-75, 0), r(-100, 0), r(br, 0)]; kg = [go, (.30, .20, .115, .06), go, (.42, .37, .29, .06), go]
    else: st = [r(22, 0), r(-14, 0), r(-50, 0), r(-84, 0), r(br, 0)]; kg = [go, barwa(go, .72), go, barwa(go, 1.12)]
    if lod: st, kg = [r(22, 0), r(-50, 0), r(br, 0)] if lod == 1 else [r(22, 0), r(br, 0)], [mieszaj(go, barwa(go, .8), .5)] * 2
    for A_, B_, c in zip(st, st[1:], kg): s.plat(np.stack([A_, B_]), c, False)
    s.plat(np.stack([r(22, -1 if w else -26), r(22, 0)]), li, False) if lod == 0 or w == 0 else None      # korona: lico od strony laguny schodzi pod grunt, więc brzeg siatki gruntu nie odsłania muru
    P = lambda *pary: [s.plat(np.stack([A_, B_]), c, False) for A_, B_, c in pary]
    if lod == 2: P((r(br, 0), r(br, -15), li), (r(br, -15), r(br, -21), li_), (r(br, -21), r(-6, -21), barwa(SPOD, .7))); return s
    if lod == 1: P((r(br, 0), r(br, 2.2), li), (r(br, 2.2), r(br - 2.6, -7), li), (r(br - 2.6, -7), r(br, -15), li), (r(br, -15), r(br, -20.5), li_), (r(br, -20.5), r(-6, -22), SPOD)); return s
    P((r(br, 0), r(br, 1.6), li), (r(br, 1.6), r(br - 1.0, 1.6), ZLOTO if w < 2 else li), (r(br - 1.0, 1.6), r(br - 2.6, -3.5), li), (r(br - 2.6, -3.5), r(br - 3.2, -8.5), li), (r(br - 3.2, -8.5), r(br - 1.2, -14), barwa(li, .92)), (r(br - 1.2, -14), r(br + 1.5, -14.8), barwa(li, .5)), (r(br + 1.5, -14.8), r(br + 1.5, -20), li_), (r(br + 1.5, -20), r(br - .4, -20.6), barwa(li, .6)), (r(br - .4, -20.6), r(br + .4, -22.6), li), (r(br + .4, -22.6), r(br * .55, -24), SPOD), (r(br * .55, -24), r(-4, -24), barwa(SPOD, .7)))
    return s


def _detal_gzymsu(s, w, k):
    """Wsporniki pod nawisem, ławki z żywopłotem, zatoki widokowe na krawędzi."""
    q0 = M.PIETRA[w][0]; g0 = (M.GORA if w == 0 else M.WYSOKOSC[w - 1]) + 1.0; r = q0 * 3500; a = np.arange(max(KRAWEDZIE[k], -.2), min(KRAWEDZIE[k + 1], PI + .2), 59.0 / r) + 29.5 / r; N = M.normalna(a); x, g = M.pkt(q0, a); T = np.stack([N[:, 1], -N[:, 0]], 1); br = -.034 * 3500; L = los(w, k, 8)
    p = lambda d, t, z: np.column_stack([x + N[:, 0] * d + T[:, 0] * t, g + N[:, 1] * d + T[:, 1] * t, np.full(len(a), g0 + z)])
    kw = (BIEL, BIEL, RDZA2, SMOLA)[w]; Q = [(-6, -24), (br + 4, -23), (br + 4, -26), (-6, -62)]
    for t in (-1.7, 1.7): q = [p(d, t, z) for d, z in Q]; s.cz(np.stack(q[::-1 if t < 0 else 1], 1), kw)
    s.cz(np.stack([p(-6, -1.7, -62), p(br + 4, -1.7, -26), p(br + 4, 1.7, -26), p(-6, 1.7, -62)], 1)[:, ::-1], barwa(kw, .8)); s.cz(np.stack([p(br + 4, -1.7, -26), p(br + 4, -1.7, -23), p(br + 4, 1.7, -23), p(br + 4, 1.7, -26)], 1)[:, ::-1], kw)
    b = a + 14.0 / r; z = L.random(len(b)) < (.75, .8, .5, .35)[w]
    for q in b[z]:
        n = M.normalna(np.array([q]))[0]; X = np.array([v[0] for v in M.pkt(q0, np.array([q]))]); kat = math.radians(float(M.obrot_na(np.array([q]))[0])); c = X + n * (br + 9 + 5 * L.random()); dl = L.uniform(18, 30)
        if w < 2: s.pudlo(c[0], c[1], g0, dl, 3.6, .9, BIEL, KRZEW, kat=kat); s.pudlo(c[0], c[1], g0 + .9, dl - 1, 2.4, 1.5, KRZEW, KRZEW2, kat=kat)
        elif w == 2: s.pudlo(c[0], c[1], g0, dl * .5, 4.5, 4, KONTENERY[int(L.integers(0, 6))], TKANINY[int(L.integers(0, 5))], kat=kat); s.pudlo(c[0], c[1], g0 + 1, dl * .42, 4.8, 1.8, (.70, .36, .11, .61), kat=kat)
        else: s.pudlo(c[0], c[1], g0, dl * .4, 6, 5, KONTENERY[int(L.integers(0, 6))], SMOLA, kat=kat); s.pudlo(c[0], c[1], g0 + 1.5, dl * .34, 6.4, 1.6, (MAGENTA, POMARANCZ)[int(L.integers(0, 2))], kat=kat)
    return s


def sciana_tylna(s, w, k, lod):
    """Mur za modułami „Podszewka”: ciemne pola między pilastrami. Tam, gdzie stoi szkło, muru nie ma."""
    czysty, s = s, S(lod); a = _linie_a(3 if w == 3 else w, k, ((40.0, 120.0, 260.0) if w < 3 else (24.0, 70.0, 160.0))[lod], False); q0 = M.PIETRA[w][0]; gora = M.GORA if w == 0 else M.WYSOKOSC[w - 1]; dol = M.WYSOKOSC[w]; z = np.linspace(dol, gora - 2, (5, 3, 2)[lod] if w < 3 else (13, 7, 4)[lod]); x, g = M.pkt(q0 - .0015, a)
    czesci = [a]
    if w == 0:
        l, r = a[a < SZYBA0], a[a > SZYBA1]; czesci = [np.append(l, SZYBA0) if a[-1] > SZYBA0 and len(l) else l, np.insert(r, 0, SZYBA1) if a[0] < SZYBA1 and len(r) else r]
    if w == 3:
        import brama as B; caly, s = S(lod), S(lod)                         # otwór Bramy Drugiego Dna
    for t in czesci:
        if len(t) < 2: continue
        x, g = M.pkt(q0 - .0015, t); P = np.stack([np.stack([x, g, np.full(len(t), h)], -1) for h in z]); L = los(w, k, lod); kol = np.tile(np.array(KOL_MURU[w]), (len(z) - 1, len(t) - 1, 1)); kol[..., :3] *= L.uniform(.75, 1.2, kol.shape[:2])[..., None]; kol[L.random(kol.shape[:2]) < (.34, .34, .40, .46)[w]] = OKNA; s.plat(P, kol, False, odwroc=True)
        if lod == 0: n = M.normalna(t[1:-1]); r = np.degrees(np.arctan2(n[:, 1], n[:, 0])); X = np.column_stack([x[1:-1] - n[:, 0] * 4, g[1:-1] - n[:, 1] * 4, np.full(len(t) - 2, dol)]); s.pudla(X, [(8, 7, gora - dol - 2)], barwa(KOL_MURU[w], 1.35), False, np.radians(r))
    # światło galerii, które stoją przed murem: między modułami widać rozjaśnioną ścianę, a nie czarną dziurę
    def tlo(P, N):
        z = P[:, 2:]; c = np.array((M.ZLOTE, M.ZLOTE, M.BURSZTYN, M.MAGENTA)[w]); c = np.where(z > (gora + dol) / 2, c, M.MAGENTA) if w == 2 else c; return c * (.62, .62, .80, 1.05)[w] * (.8 + .35 * np.sin(z / 21.0 + P[:, :1] / 160))
    swiec(s, [], tlo=tlo)
    if w == 3: s = caly.dodaj(s.przytnij(lambda P: P[:, 2] - B.otwor(B.z_planu(P[:, 0], P[:, 1])[1], 22.0)))
    return czysty.dodaj(s)


# ── Rów pod Koło ──
def _cieciem_rowu(s):
    """Usuwa to, co wchodzi w rów pod dolny łuk Koła (380 m szerokości, dno na okręgu o promieniu 2040 m)."""
    uv = lambda P: M.od_kola(P[:, 0], P[:, 1]); blisko = lambda P: M.R_ROWU - np.abs(uv(P)[1])
    w = S(s.p); P = s.tab()[0]
    if not len(P): return s
    u, v = M.od_kola(P[..., 0], P[..., 1]); dal = ((np.abs(u).min(1) > M.ROW + 1) & (np.sign(u).min(1) == np.sign(u).max(1))) | (np.abs(v).min(1) > M.R_ROWU + 5); z = s.tab(); w._p, w._n, w._c, w._l = ([q[dal]] for q in z); r = S(s.p); r._p, r._n, r._c, r._l = ([q[~dal]] for q in z)
    if not r.ile: return w
    w.dodaj(r.przytnij(lambda P: uv(P)[0] - M.ROW)); w.dodaj(r.przytnij(lambda P: -uv(P)[0] - M.ROW)); q = r.przytnij(lambda P: M.ROW - uv(P)[0]).przytnij(lambda P: M.ROW + uv(P)[0]); return w.dodaj(q.przytnij(lambda P: M.dno_rowu(uv(P)[1]) - P[:, 2]))


def poziom_miasta(q, nawis=False):
    """Wysokość pełnej bryły w promieniu q: schodki półek (bez nawisów gzymsów)."""
    q = np.asarray(q, float); z = np.full(q.shape, M.GORA)
    for q0, h in M.PIETRA: z = np.where(q < q0, h, z)
    return z


def row_kola(lod=0):
    """Rów, w którym obraca się dolny łuk Koła: dno po okręgu, żebra, prowadnice obręczy, przekroje pięter na bokach."""
    s = S(lod); R = M.R_ROWU; v0, v1 = 468.0, 1762.0; n = (165, 44, 11)[lod]; osx = lambda u_, v_: np.stack(U.osiowo(u_, v_, U.KOLO['s']), -1); vp = [math.sqrt(R ** 2 - (U.KOLO['h'] - h) ** 2) for h in M.WYSOKOSC[:2]]      # tu dno rowu dochodzi do poziomu Sierpa i Środka
    P3 = lambda u_, v_, h: np.concatenate([osx(np.broadcast_to(u_, np.shape(v_)), v_), np.broadcast_to(h, np.shape(v_))[..., None]], -1); qw = lambda u_, v_: M.qa(*osx(np.broadcast_to(float(u_), np.shape(v_)), np.asarray(v_, float)).T)[0]
    barwy = lambda h: np.where((h > -900)[:, None], (.36, .32, .25, 0.), np.where((h > -1290)[:, None], (.165, .10, .062, 0.), (.075, .066, .066, 0.)))
    us = np.array([-M.ROW, -150, -128, -60, 60, 128, 150, M.ROW]) if lod == 0 else np.array([-M.ROW, 0, M.ROW]); sr = lambda a: (a[1:] + a[:-1]) / 2; f = S(lod); v = np.unique(np.concatenate([np.linspace(v0, v1, n), vp])); dno = M.dno_rowu(v)
    for u0, u1 in zip(us, us[1:]): s1 = barwy(sr(dno)) * (np.array([.55, .55, .6, 1]) if abs(u0 + u1) < 10 and lod == 0 else 1); f.plat(np.stack([P3(u0, v, dno), P3(u1, v, dno)]), s1[None], False, odwroc=True)
    q_ = lambda P: M.qa(P[:, 0], P[:, 1])[0]; vv_ = lambda P: M.od_kola(P[:, 0], P[:, 1])[1]                       # dno sięga dokładnie do muru, który je przecina
    s.dodaj(f.przytnij(lambda P: vp[1] - vv_(P)).przytnij(lambda P: q_(P) - .6680)); s.dodaj(f.przytnij(lambda P: vv_(P) - vp[1]).przytnij(lambda P: q_(P) - .8280))
    for z in (-1, 1):                                                                           # boki: przekrój miasta od dna rowu do półki
        u_ = z * M.ROW; t = np.linspace(v0, v1, 4000); qt = qw(u_, t); wst = [float(t[np.abs(qt - e).argmin()]) for e in (.6685, .8285)]; v = np.unique(np.concatenate([np.linspace(v0, v1, n), vp, wst])); n_ = len(v); dno = M.dno_rowu(v); tc = poziom_miasta(qw(u_, sr(v)) + .0015); w = 6 if lod == 0 else 2; zyje = tc > sr(dno) + 1; Pa = lambda uu, i, dz=0.0: np.stack([P3(uu, v[:-1], dno[:-1] + (tc - dno[:-1]) * i / w + dz), P3(uu, v[1:], dno[1:] + (tc - dno[1:]) * i / w + dz)], 1)
        tv = np.linspace(200, 2000, 8000); qv_ = qw(u_, tv)
        for nr, q0 in ((1, .83), (2, .67)):                                                      # przekrój gzymsu, który rów przecina
            a, b = (float(tv[np.abs(qv_ - e).argmin()]) for e in (q0 - .0338, q0 + .003)); g0 = M.WYSOKOSC[nr - 1]; e = np.array([a, b]); Q = np.concatenate([P3(u_, e, g0 - 23.5), P3(u_, e, g0 + 2.4)[::-1]]); s.cz([Q if z < 0 else Q[::-1]], barwa(GZYMS_LICO[nr], .8))
        for i in range(w):
            A_, B_ = Pa(u_, i), Pa(u_, i + 1); hs = sr(dno) + (tc - sr(dno)) * (i + .5) / w; k = barwy(hs).copy(); okna_ = (los(i, z + 2).random(n_ - 1) < .42) & (lod == 0) & ((tc - sr(dno)) / w > 12); k[okna_] = OKNA; Q = np.stack([A_[:, 0], A_[:, 1], B_[:, 1], B_[:, 0]], 1); s.cz((Q if z < 0 else Q[:, ::-1])[zyje], k[zyje])
        if lod == 0:
            for i in range(1, w):
                m = zyje & (tc > sr(dno) + 14); c = -z; A_, B_ = Pa(u_, i), Pa(u_ + c * 3, i); Q = np.stack([B_[:, 0], B_[:, 1], A_[:, 1], A_[:, 0]], 1); s.cz((Q if z < 0 else Q[:, ::-1])[m], BETON_J); D_ = Pa(u_ + c * 3, i, -1.6); Q = np.stack([D_[:, 0], D_[:, 1], B_[:, 1], B_[:, 0]], 1); s.cz((Q if z < 0 else Q[:, ::-1])[m], np.where((sr(dno) > -900)[:, None], CICHA, np.where((sr(dno) > -1290)[:, None], barwa(POMARANCZ, .5), barwa(MAGENTA, .5)))[m])
        m = zyje
        for uu, r_, c in ((z * 139, 6.0, BIEL), (z * 139, 2.0, (1.0, .56, .20, .81))): s.plat(np.stack([P3(uu - r_, v, dno + (9 if r_ > 5 else 9.4)), P3(uu + r_, v, dno + (9 if r_ > 5 else 9.4))]), np.where((sr(dno) > -900)[:, None], c, barwa(c, .9) if c[3] > .5 else RDZA)[None], False, odwroc=True, bierz=m[None])
        for a, b in ((z * 139 - 6, 0), (z * 139 + 6, 1)): s.plat(np.stack([P3(a, v, dno - 1), P3(a, v, dno + 9)]), RDZA2, False, odwroc=not b, bierz=m[None])
    if lod == 0:
        for vv in np.arange(v0 + 40, v1 - 20, 44.0):                                            # żebra w poprzek rowu z lampami na bokach
            h = float(M.dno_rowu(vv)); t = float(np.min(poziom_miasta(np.concatenate([qw(e, np.array([vv])) for e in (-M.ROW, 0, M.ROW)]))))
            if t < h + 30: continue
            c = (BIEL if h > -900 else RDZA if h > -1290 else BETON_J); x, g = U.osiowo(0, vv, U.KOLO['s']); s.pudlo(float(x), float(g), h - 2, 236, 7, 6, barwa(c, .8), c, kat=math.radians(U.OS))
            for z in (-1, 1): x, g = U.osiowo(z * 186, vv, U.KOLO['s']); s.pudlo(float(x), float(g), h, 9, 9, min(t - h - 4, 150), c, c, kat=math.radians(U.OS)); x, g = U.osiowo(z * 180, vv, U.KOLO['s']); l = (CIEPLA if h > -900 else POMARANCZ if h > -1290 else MAGENTA); s.pudlo(float(x), float(g), h + 14, 3, 4, 26, l, kat=math.radians(U.OS))
    def tlo(P, N): h = P[:, 2]; c = np.where((h > -900)[:, None], M.ZLOTE, np.where((h > -1290)[:, None], M.BURSZTYN, M.MAGENTA)); u_, v_ = M.od_kola(P[:, 0], P[:, 1]); d = np.maximum(h - M.dno_rowu(v_), 0); return (.16 + .45 * np.exp(-d / 45))[:, None] * c
    return swiec(s, [], tlo=tlo)


# ── Wycinek ──
def _bez_przelewu(e, pol=236.0):
    d = lambda P: M.od_kurtyny(P[:, 0], P[:, 1]); w = e.przytnij(lambda P: d(P) - pol); return w.dodaj(e.przytnij(lambda P: -d(P) - pol))
def do_ujscia(s): return s.przytnij(lambda P: P[:, 1] - M.G_CIECIA)
def wycinek(k, lod=0):
    s = S(lod)
    for w in range(3):
        f = posadzka(S(lod), w, k, lod); c = _tlo(w)
        if lod == 0: swiec(f, lampy_swiatla(w), 4.5, c)
        else:
            def tl(P, N, w=w, c=c): L = lampy_swiatla(w); dx = 46.0 if lod == 1 else 200.0; return sum(_punkty_lamp(P + np.array([a * dx, b * dx, 0]), L) for a, b in los(5).uniform(-.5, .5, (12, 2))) / 12 + c(P, N)
            swiec(f, [], tlo=tl)
        s.dodaj(f)
    for w in range(4):
        sciana_tylna(s, w, k, lod); a = _linie_a(min(w, 2), k, (20.0, 60.0, 200.0)[lod], False); e = S(lod); _profil_gzymsu(e, w, a, lod)
        if lod == 0: _detal_gzymsu(e, w, k)
        g0 = (M.GORA if w == 0 else M.WYSOKOSC[w - 1]) + 1.0; c = np.array([M.ZLOTE, M.ZLOTE, M.BURSZTYN, (1.0, .10, .34)][w]); c2 = np.array([M.ZLOTE, M.ZLOTE, M.BURSZTYN, (.9, .45, .35)][w]); L = lampy_swiatla(w - 1) if w else np.zeros((0, 7))
        def tlo(P, N, g0=g0, c=c, c2=c2, L=L, w=w):
            z = P[:, 2] - g0; e_ = np.where(N[:, 2] < -.3, .55, 0)[:, None] * c + np.where((z < -8) & (np.abs(N[:, 2]) < .6), .22, 0)[:, None] * c + np.where(N[:, 2] > .6, .12, .16)[:, None] * c2
            if lod and w: e_ += np.where(N[:, 2:] > .6, sum(_punkty_lamp(P + np.array([a * 46, b * 46, 0]), L) for a, b in los(5).uniform(-.5, .5, (8, 2))) / 8, 0)
            return e_
        swiec(e, L if lod == 0 else [], 4.0, tlo)
        if w == 0: e = _bez_przelewu(e)                                     # tu laguna przelewa się Kurtyną; nad przelewem stoi most (kurtyna.py)
        s.dodaj(e)
    s = _cieciem_rowu(do_ujscia(s))
    if lod: return s
    D = M.drzewa_sierpa(); a = M.qa(D[:, 0], D[:, 1])[1]; return s, D[(a >= KRAWEDZIE[k]) & (a < KRAWEDZIE[k + 1])]


def _punkty_lamp(P, L):
    """Natężenie lamp w punktach poziomej posadzki (n, 3), liczone przez kratkę 90 m."""
    W = np.zeros((len(P), 3)); kr = 90.0; kom = {}
    for i, (x, g) in enumerate(np.floor(L[:, :2] / kr).astype(int)): kom.setdefault((x, g), []).append(i)
    K = np.floor(P[:, :2] / kr).astype(int); u, inv = np.unique(K, axis=0, return_inverse=True); inv = inv.ravel()
    for j, (x, g) in enumerate(u):
        i = [q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in kom.get((x + a, g + b), ())]
        if not i: continue
        m = np.nonzero(inv == j)[0]; l = L[i]; d = l[None, :, :3] - P[m][:, None]; q = np.sqrt((d * d).sum(2)); W[m] = (np.clip(d[..., 2] / q * .85 + .15, 0, 1) / (1 + (q / l[None, :, 6]) ** 2) ** 1.6 * 2.2) @ l[:, 3:6]
    return W
