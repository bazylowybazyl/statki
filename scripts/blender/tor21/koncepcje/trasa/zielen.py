# ZIELEŃ TORU I MIAST: wspólne sadzenie drzew. Moduł wstawia do bufora `siatki` dwie rzeczy naraz:
#   bryłę zastępczą (kod KOD_BRYLY): widać ją w podglądzie Blendera, a w grze tylko z daleka, w uproszczonych poziomach,
#   znacznik drzewa (kod od KOD_DRZEWA): trójkąt podstawa, czubek, promień w kierunku obrotu; barwa to odcień liści.
# Eksport (`eksport_gry.py`) zamienia znaczniki na listę miejsc, a gra stawia tam obrazki z `assets/terra-nova/tor21-drzewa/`
# (gatunki: scripts/blender/tor21/drzewa/). Znacznik jest zwykłym trójkątem, więc lustra i przekształcenia bufora działają na nim same.
#
#   import zielen as Z
#   with Z.bryly(): …dowolne korony z brył…            # oznacza bryły dodane w środku; bez tego zostałyby w grze razem z drzewami
#   Z.drzewa(x, y, z, r, h, 'aleja')                   # z — podstawa, r — promień korony, h — wysokość [m], ostatnie to mieszanka albo gatunek
#   Z.zwisy(P, z, dl)                                  # pnącza wzdłuż łamanej P (x, y), od wysokości z w dół
import math
from contextlib import contextmanager
import numpy as np
import siatki as R

KOD_PODGLADU, KOD_BRYLY, KOD_DRZEWA, SKOK_KODU = .006, .008, .0100, .0002      # KOD_PODGLADU: tylko Blender, eksport to pomija
BARWA_ZNACZNIKA = np.array((.19, .34, .094))           # znaczniki, które wystają z koron, są w podglądzie zielone; eksport dzieli przez nią odcień
# numer gatunku = miejsce na liście, ta sama kolejność co w drzewa/gatunki.py; druga liczba to promień korony drzewa o wysokości 1
GATUNKI = dict(platan=.40, lipa=.30, brzoza=.205, topola=.108, cyprys=.079, swierk=.16, pinia=.42, wisnia=.457, kwitnace=.378, palma=.27, daktylowiec=.41, bananowiec=.63, krzew=.68, zwis=.66, dab=.445, paproc=.49)
NUMER = {n: i for i, n in enumerate(GATUNKI)}
KWITNACE = ('wisnia', 'kwitnace')
MIESZANKI = {                                          # wagi; gatunek o proporcjach dalekich od r / h miejsca wypada częściej
    'park': dict(platan=3, lipa=3, dab=3, brzoza=1.8, pinia=1.3, topola=1.2, cyprys=1.2, kwitnace=.6, wisnia=.4),
    'taras': dict(platan=2, lipa=2.4, dab=2, brzoza=1.6, pinia=1.6, cyprys=3, topola=2, wisnia=.5, kwitnace=.5, palma=.7),
    'aleja': dict(lipa=3, platan=2.6, wisnia=.7, kwitnace=.5, topola=2, brzoza=1.6, pinia=.8),
    'palmiarnia': dict(palma=3, daktylowiec=2.8, paproc=2, bananowiec=1.4, platan=.8, kwitnace=.5),
    'oranzeria': dict(palma=2.6, daktylowiec=2.4, paproc=1.6, platan=1.8, dab=1.4, pinia=.8, kwitnace=.7, wisnia=.5, cyprys=.8),
    'dach': dict(pinia=2, brzoza=1.6, cyprys=1.4, lipa=1.4, kwitnace=1.2, wisnia=1, krzew=1.4),
    'iglaste': dict(swierk=4, cyprys=1), 'krzewy': dict(krzew=1),
}
ZIELEN_SR = np.array((.095, .172, .047))               # średnia palety `LISCIE`: odcień 1 nie zmienia barwy gatunku
KWIATY = np.array(((1.0, .56, .66), (1.0, .42, .52), (1.0, .96, .90), (1.0, .93, .88), (.78, .60, 1.0), (1.0, .74, .32), (1.0, .72, .78)))


def _los(x, y, z, k):
    """Liczba 0…1 z miejsca drzewa: dodanie drzew gdzie indziej nie zmienia tych, które już stoją."""
    v = np.sin(np.round(x, 2) * 12.9898 + np.round(y, 2) * 78.233 + np.round(z, 1) * 37.719 + k * 11.135) * 43758.5453; return v - np.floor(v)


@contextmanager
def bryly():
    """Korony z brył dodane w środku stają się zastępcze: w grze widać je dopiero tam, gdzie kończą się prawdziwe drzewa."""
    n = len(R.B.c); yield
    for i in range(n, len(R.B.c)): R.B.c[i] = R.B.c[i].copy(); R.B.c[i][..., 3] = KOD_BRYLY


def posadz(x, y, z, r, h, gatunek, barwa=(1.0, 1.0, 1.0), obrot=None):
    """Same znaczniki: gatunek z `GATUNKI` (nazwa albo numery), barwa = mnożnik barwy liści do 2."""
    x, y, z, r, h = (np.atleast_1d(np.asarray(q, float)) for q in np.broadcast_arrays(x, y, z, r, h)); N = len(x)
    if not N: return
    g = np.broadcast_to(NUMER[gatunek] if isinstance(gatunek, str) else np.asarray(gatunek, int), N); a = _los(x, y, z, 5) * 2 * math.pi if obrot is None else np.broadcast_to(np.asarray(obrot, float), N)
    v = np.stack([np.stack([x, y, z], 1), np.stack([x, y, z + h], 1), np.stack([x + r * np.cos(a), y + r * np.sin(a), z], 1)], 1).reshape(-1, 3); f = np.column_stack([np.arange(3 * N).reshape(-1, 3), np.full(N, -1)])
    c = np.column_stack([np.clip(np.broadcast_to(np.asarray(barwa, float), (N, 3)), 0, 2) / 2 * BARWA_ZNACZNIKA, KOD_DRZEWA + g * SKOK_KODU]); n = np.zeros((N, 4, 3)); n[..., 2] = 1; R.dodaj(v, f, c, n)


def drzewa(x, y, z, r, h, mix='park', barwy=None, podszyt=.6):
    """Gatunki z mieszanki. `barwy` — odcień korony z palety (`odcienie`): zieleń rozjaśnia i ściemnia liście, a barwa kwiatu wybiera drzewo
    kwitnące. `podszyt` — jaka część drzew ma u stóp krzew."""
    x, y, z, r, h = (np.atleast_1d(np.asarray(q, float)) for q in np.broadcast_arrays(x, y, z, r, h)); N = len(x)
    if not N: return
    wagi = MIESZANKI[mix] if mix in MIESZANKI else {mix: 1}; nazwy = list(wagi); ro = np.array([GATUNKI[n] for n in nazwy]); W = np.array([wagi[n] for n in nazwy], float) * np.exp(-np.minimum((np.log((r / h)[:, None] / ro) / .95) ** 2, 1.6))
    L = lambda k: _los(x, y, z, k)
    if barwy is None: ton = np.repeat((.72 + .62 * L(2))[:, None], 3, 1) * np.stack([.88 + .30 * L(3), np.ones(N), .85 + .3 * L(4)], 1)
    else:
        b = np.broadcast_to(np.asarray(barwy, float), (N, 3)); ton = np.clip((b / ZIELEN_SR) ** .62 * (.74 + .56 * L(2))[:, None], .5, 1.95); kw = b[:, 0] > b[:, 1] * 1.02
        for i, n in enumerate(nazwy):
            if n in KWITNACE: W[kw, i] += 1e3
        if kw.any() and not any(n in KWITNACE for n in nazwy): nazwy += list(KWITNACE); ro = np.append(ro, [GATUNKI[n] for n in KWITNACE]); W = np.column_stack([W, kw * 1e3, kw * 1e3])
    s = np.cumsum(W, 1); i = np.minimum((s < (L(1) * s[:, -1])[:, None]).sum(1), len(nazwy) - 1); g = np.array([NUMER[n] for n in nazwy])[i]; q = ro[i]
    kwiat = np.isin(g, [NUMER[n] for n in KWITNACE]); ton = np.where(kwiat[:, None], KWIATY[(L(6) * len(KWIATY)).astype(int)] * (.85 + .3 * L(7))[:, None], ton)
    h2 = np.clip(r / (1.12 * q), h, h * 1.25); posadz(x, y, z, np.clip(r, .72 * q * h2, 1.1 * q * h2), h2, g, ton)
    m = (L(8) < podszyt) & (r > 5) & (g != NUMER['krzew'])
    if m.any():                                            # krzewy i wielkie liście zasłaniają gołą ziemię między pniami
        a = np.where(L(9) < .5, .35, math.pi - .35) + L(10) * .8 - .4; d = r * (.55 + .35 * L(11)); rk = np.clip(r * (.30 + .22 * L(12)), 2.5, 7); tropik = mix in ('palmiarnia', 'oranzeria'); gk = np.where(tropik & (L(13) < .5), NUMER['bananowiec'], NUMER['krzew'])
        posadz((x + d * np.cos(a))[m], (y + d * np.sin(a) * .5)[m], z[m], rk[m], (rk * (1.15 + .5 * L(14)))[m], gk[m], (np.stack([.85 + .4 * L(15), .85 + .4 * L(15), .8 + .4 * L(16)], 1))[m])


def zwisy(P, z, dl=(9, 18), krok=17.0, udzial=.92, barwa=1.2):
    """Pnącza przewieszone przez krawędź: P — łamana (x, y) o metr przed licem, z — górna krawędź, dl — zakres długości."""
    P = np.asarray(P, float)[:, :2]; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(1, round(d[-1] / krok)); s = (np.arange(n) + .5) * d[-1] / n; x, y = np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1]); i = np.clip(np.searchsorted(d, s) - 1, 0, len(P) - 2); k = P[i + 1] - P[i]
    zz = np.full(n, float(z)); u = k / np.maximum(np.linalg.norm(k, axis=1, keepdims=True), 1e-6) * d[-1] / n * .5; L = lambda q: _los(x, y, zz, q); h = dl[0] + (dl[1] - dl[0]) * L(21) ** 1.4; m = L(22) < udzial; t = barwa * (.75 + .6 * L(23)); posadz(x[m], y[m], (zz - .93 * h)[m], np.full(n, d[-1] / n * .60)[m], h[m], 'zwis', np.stack([t * (.9 + .25 * L(24)), t, t], 1)[m], np.arctan2(k[:, 1], k[:, 0])[m])
    if m.any():                                            # w podglądzie zwężające się pasmo
        W = lambda q, zq: np.column_stack([x + u[:, 0] * q, y + u[:, 1] * q, zq])[m]; v = np.stack([W(-1, zz), W(1, zz), W(.35, zz - .9 * h), W(-.2, zz - .8 * h)], 1); c = np.column_stack([BARWA_ZNACZNIKA * .5 * t[m][:, None], np.full(int(m.sum()), KOD_PODGLADU)])
        R.dodaj(v.reshape(-1, 3), np.arange(4 * len(v)).reshape(-1, 4), c)
