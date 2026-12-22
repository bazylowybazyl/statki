"""Ciemne wnętrza na wierzchu: kanały między maską a błotnikami, tunele za przyporami i wloty z chłodnicami."""

import numpy as np

import linie as L
import warsztat as W
from plyty import poszyj
from powierzchnie import jedn, listwa, loft, podklad, rama_na
from powloki import lampa, rura_gladka
from przesla import Wneka
from warsztat import los, nowa, obie



# ------------------------------------------------------------------ kanał między maską a błotnikiem
def kanal():
    nowa('systemy', 'Kanał')
    podklad(L.S_KANAL, 'grafit', 0, 120, 3, (-80, 676), gr=3)
    podklad(L.S_BARK, 'wnetrze', -5.5, 220, 5, (-770, 680), gr=3)
    podklad(L.S_KANAL_ZEW, 'wnetrze', -5.0, 120, 5, (-80, 680), gr=3)
    # górne pasy ścian i wręgi
    poszyj(L.S_BARK, [-520, -340, -160, 20, 200, 380, 540, 676], (0, .20), 90, .4, 'popiel', brzegi=(.3, .3, 0, 0), pod=None, d=6)
    poszyj(L.S_KANAL_ZEW, [-78, 90, 250, 410, 560, 676], (.80, 1), 90, .4, 'popiel', brzegi=(.3, .3, 0, 0), pod=None, d=5.6)
    for x in np.arange(-66, 650, 26.0):
        for S, v0, v1 in ((L.S_BARK, .18, 1), (L.S_KANAL_ZEW, 0, .82)):
            if S is L.S_BARK and x < 470:
                continue
            v = np.linspace(v0, v1, 6)
            P, N, _, _ = S.ramka(np.full(6, x), v)
            if np.linalg.norm(P[0] - P[-1]) < 4:
                continue
            listwa(P - N * 5.6, 3.0, 5.2, 'tytan' if int(x) % 2 else 'grafit_j', N, .6)
        a, b = L.S_KANAL.p(np.array([x, x]), np.array([0., 1.]))
        if b[1] - a[1] > 5:
            W.pud(x, (a[1] + b[1]) / 2, a[2] - .5, a[2] + 2.2, 3.4, b[1] - a[1], 'grafit_j', .5)
    # rury wzdłuż opływu
    x = np.linspace(-74, 640, 60)
    a, b = L.STOPA(x), L.KANAL(x)
    for k, dz, r, m in ((.22, 6.5, 2.9, 'miedz'), (.52, 5.0, 2.2, 'miedz'), (.80, 7.0, 3.1, 'stal')):
        w = np.linalg.norm(b - a, axis=1)
        q = np.clip(w / 14, .25, 1)
        P = a + (b - a) * k + np.c_[0 * x, 0 * x, dz * q]
        rura_gladka(P, r * q, m)
        for i in range(3, 58, 5):
            W.obrot(P[i] - (1.3, 0, 0), (1, 0, 0), [(0, r * q[i] * 1.35), (2.6, r * q[i] * 1.35)], 'tytan', 12)


# ------------------------------------------------------------------ biodro: przekroje, warga wlotu, hangar
SKORY = (L.S_B_DOL, L.S_B_BOK, L.S_B_GORA, L.S_B_WEW)


def przekroj_u(u, n=16):
    """Punkty i normalne przekroju biodra dla stałego u, od krawędzi burty przez grzbiet do dna tunelu."""
    P, N, T = [], [], []
    for i, S in enumerate(SKORY):
        v = np.linspace(0, 1, n)[(1 if i else 0):]
        p, q, t, _ = S.ramka(np.full(len(v), float(u)), v)
        P.append(p)
        N.append(q)
        T.append(jedn(t))
    return map(np.concatenate, (P, N, T))


def przekroj_x(x, n=12):
    """Przekrój biodra płaszczyzną x = const."""
    P, N = [], []
    u = np.linspace(0, 1, 160)
    for i, S in enumerate(SKORY):
        for v in np.linspace(0, 1, n)[(1 if i else 0):]:
            q = S.p(u, np.full(160, v))[:, 0]
            if q[0] < x:
                continue
            k = float(np.interp(-x, -q, u))
            p, m, _, _ = S.ramka(np.array(k), np.array(v))
            P.append(p)
            N.append(m)
    return np.array(P), np.array(N)


def warga():
    """Warga wlotu: gruba, zaokrąglona krawędź natarcia i początek kanału."""
    nowa('kadłub', 'Warga wlotu')
    P, N, T = przekroj_u(.0)
    k = np.ones(7) / 7
    N = jedn(np.stack([np.convolve(np.pad(N[:, i], 3, 'edge'), k, 'valid') for i in range(3)], 1))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    g = np.interp(s, [0, 50, 110, 170, s[-1]], [2.6, 5.5, 9.5, 11, 9])[:, None]
    d = np.interp(s, [0, 50, 110, s[-1]], [20, 34, 60, 70])[:, None]
    Q = np.stack([P + T * 5 + N * 2.0, P + T * 1 + N * 2.0, P - T * g * .28 + N * .9, P - T * g * .52 - N * g * .22, P - T * g * .50 - N * g * .58,
                  P - T * g * .16 - N * g * .92, P + T * g * .5 - N * g * 1.06, P + T * d - N * g * 1.12, P + T * d - N * g * .7, P + T * 6 - N * g * .55], 1)
    loft(Q, 'kosc')
    # świetlna linia po wewnętrznej stronie wargi
    i = (s > 95) & (s < s[-1] - 30)
    M = (P + T * g * 1.3 - N * g * 1.12)[i]
    listwa(M, 1.5, 1.2, 'okno_c', -N[i], .2)


def wlot():
    """Wlot biodra: dno z kanału w głąb, wręgi z lampami i na końcu rdzeń chłodnicy z pionowymi piórami."""
    nowa('systemy', 'Wlot dno')
    # zewnętrzna szczelina między ogonem błotnika a ostrzem progu
    x = np.linspace(-84, 128, 24)
    a, b = L.KRAW_F(x), L.KRAW(x)
    g = b[:, 2] + .6            # tuż nad górną półką pasa burtowego, żeby nie zasłaniać jego wnętrza
    Q = np.stack([np.c_[x, a[:, 1] - 6, g - 3], np.c_[x, b[:, 1] - 2.4, g - 3], np.c_[x, b[:, 1] - 2.4, g], np.c_[x, a[:, 1] - 6, g]], 1)
    loft(Q, 'grafit', False)
    x = np.linspace(-300, -60, 24)
    y0 = np.where(x > -146, 126, L._bs(np.clip(x, -786, -146)) - 2)
    y1 = L.KRAW(x)[:, 1] - 13
    Q = np.stack([np.c_[x, y0, 0 * x - 42], np.c_[x, y1, 0 * x - 42], np.c_[x, y1, 0 * x - 35.6], np.c_[x, y0, 0 * x - 35.6]], 1)
    loft(Q, 'grafit', False)
    # wręgi z lampami roboczymi
    for x in (-112, -138, -164):
        P, N = przekroj_x(x)
        i = P[:, 2] > -8
        listwa((P - N * 12.5)[i], 4.4, 5, 'tytan', -N[i], .7)
        j = np.flatnonzero(i)
        for q in j[len(j) // 6::max(3, len(j) // 5)]:
            with W.uklad(rama_na(P[q] - N[q] * 15.2, (1, 0, 0), -N[q])):
                W.pud(4.2, 0, 0, 1.4, 2.0, 5.5, 'okno_c', .2)
    X = -196.0
    P, N = przekroj_x(X)
    q = P - N * 8
    q = q[(q[:, 2] > -30)]
    q[:, 0] = X
    c = q.mean(0)
    ram = lambda k, x: np.c_[np.full(len(q), x), c[1] + (q[:, 1] - c[1]) * k, c[2] + (q[:, 2] - c[2]) * k]
    nowa('systemy', 'Chłodnica rama')
    A, B = ram(1.03, X), ram(.86, X)
    zew = np.stack([A + (4, 0, 0), B + (6, 0, 0), B - (6, 0, 0), A - (6, 0, 0)], 1)
    loft(np.concatenate([zew, zew[:1]]), 'popiel', False, (False, False))
    nowa('systemy', 'Chłodnica rdzeń')
    C = ram(.90, X - 7)
    loft(np.stack([C + (1, 0, 0), C - (1, 0, 0)]), 'pole', False)
    # pióra pionowe i trzy poprzeczki przycięte do obrysu ramy
    B = ram(.875, X)

    def przeciecie(os, w):
        """Zakres drugiej współrzędnej obrysu ramy na linii os = w."""
        d = 3 - os
        z = [a[d] + (b[d] - a[d]) * (w - a[os]) / (b[os] - a[os]) for a, b in zip(B, np.roll(B, -1, 0)) if (a[os] - w) * (b[os] - w) < 0]
        return (min(z), max(z)) if len(z) >= 2 else None
    for y in np.arange(B[:, 1].min() + 3, B[:, 1].max() - 1, 5.0):
        k = przeciecie(1, y)
        if k and k[1] - k[0] > 3:
            W.belka((X - 1, y, k[0]), (X - 1, y, k[1]), 9.0, 1.5, 'stal', (0, 1, 0))
    for z in np.linspace(B[:, 2].min(), B[:, 2].max(), 5)[1:-1]:
        k = przeciecie(2, z)
        if k:
            W.belka((X + 3.5, k[0], z), (X + 3.5, k[1], z), 3.4, 3.4, 'tytan', (1, 0, 0))


# ------------------------------------------------------------------ tunel między kroplą a biodrem
def tunel():
    nowa('systemy', 'Tunel')
    podklad(L.S_TUNEL, 'wnetrze', -3, 90, 4, gr=5)
    poszyj(L.S_TUNEL, [-786, -700, -590, -480, -370, -260, -146], (0, .16, .5, .84, 1), 70, 1.0, 'grafit', brzegi=(.3, .3, .3, .3), pod=None, d=3, gr=2.0)
    # dno pod przyporą i przed nią
    x = np.linspace(-146, -80, 6)
    a = L.STOPA(x)
    Q = np.stack([np.c_[x, a[:, 1], 0 * x - 42], np.c_[x, 0 * x + 150, 0 * x - 42], np.c_[x, 0 * x + 150, 0 * x - 36], np.c_[x, a[:, 1], 0 * x - 36]], 1)
    loft(Q, 'grafit', False)
    # ściany: pas pancerza u góry, pod nim dwa piętra okien i maszyn
    podklad(L.S_B_WEW, 'wnetrze', -9, 90, 4, gr=3)
    poszyj(L.S_B_WEW, [0, .2, .4, .6, .8, 1], (0, .22), 100, .5, 'popiel', brzegi=(.3, .3, 0, 0), pod=None, d=9)
    lin = lambda S, v: (lambda u: S.p(np.asarray(u, float), np.full(np.shape(u), v)))
    for v0, v1, plan, m in ((.24, .60, ['poklady', 'maszyny', 'rurociag', 'poklady', 'maszyny', 'poklady', 'chlodnica'], lampa()),
                            (.63, .97, ['rurociag', 'chlodnica', 'maszyny', 'rurociag', 'poklady', 'maszyny', 'rurociag'], None)):
        G = Wneka(lin(L.S_B_WEW, v0), lin(L.S_B_WEW, v1), .01, .93, (0, -1, 0), 7.5, .3)
        sciana(G, plan, 7, m)
    nowa('systemy', 'Ściana kropli')
    for v0, v1, x0, x1, plan, n, m in ((.23, .56, -744, 330, ['poklady', 'rurociag', 'maszyny', 'poklady', 'chlodnica', 'poklady', 'maszyny', 'rurociag', 'poklady', 'maszyny'], 10, lampa()),
                                       (.59, .97, -744, 470, ['maszyny', 'poklady', 'rurociag', 'chlodnica', 'maszyny', 'rurociag', 'poklady', 'maszyny', 'rurociag', 'chlodnica', 'poklady'], 11, None)):
        G = Wneka(lin(L.S_BARK, v0), lin(L.S_BARK, v1), x0, x1, (0, 1, 0), 5.2, .2)
        sciana(G, plan, n, m)


def sciana(G, plan, n, lam):
    """Ściana maszynowni: tło, półki na krawędziach, odcinki rozdzielone wręgami."""
    G.tlo()
    G.krawedzie()
    s = np.linspace(0, G.L, n + 1)
    s[1:-1] += [los.uniform(-.18, .18) * G.L / n for _ in range(n - 1)]
    G.odcinki(plan, s, lam)
    for q in s:
        G.slup(q, 4.6, .9, 'tytan')


def przewody():
    """Zasilanie dysz: grube przewody od reaktora z niebieskimi pierścieniami i miedziane rury chłodzenia."""
    nowa('systemy', 'Przewody zasilania')
    x = np.linspace(-236, -700, 60)
    a = L.STOPA(x)
    b = np.interp(-x, [146, 786], [L._bs(np.array(-146.)), L._bs(np.array(-786.))])
    t = (x + 236) / -464
    y = a[:, 1] + 13 + (b - a[:, 1] - 30) * np.clip((t - .10) / .62, 0, 1) ** 1.4 * (2 - np.clip((t - .10) / .62, 0, 1)) / 1.0 * .55
    P = np.c_[x, y, -36 + 13 + 0 * x]
    rura_gladka(P, 8.2, 'grafit_j', 18)
    for i in range(3, 58, 4):
        d = P[i + 1] - P[i - 1]
        W.obrot(P[i] - jedn(d) * 2.2, d, [(0, 9.6), (.8, 10.4), (3.6, 10.4), (4.4, 9.6)], 'tytan', 20)
        if i % 8 == 3:
            q = .5 * (P[i + 1] + P[i + 2])
            W.obrot(q - jedn(d) * 1.4, d, [(0, 8.9), (2.8, 8.9)], 'rdzen', 20)
    for k, r, m, z in ((.80, 3.0, 'miedz', 5.2), (.88, 2.4, 'miedz', 4.4), (.70, 2.0, 'stal', 4.0)):
        y = a[:, 1] + (b - a[:, 1]) * k
        P = np.c_[x, y, -36 + z + 0 * x]
        rura_gladka(P, r, m)
        for i in range(2, 58, 5):
            W.obrot(P[i] - (1.2, 0, 0), (1, 0, 0), [(0, r * 1.35), (2.4, r * 1.35)], 'tytan', 12)


def kanaly():
    for f in (kanal, warga, wlot, przewody):
        obie(f)


def sciany():
    obie(tunel)
