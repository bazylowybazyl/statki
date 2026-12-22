"""Mostek i pokrywa reaktora w jednej łzie: pasy szyb zbiegające się ku rufie, żaluzje nad reaktorem, płetwa masztu."""
import math

import numpy as np

import linie as L
import warsztat as W
from plyty import plat, poszyj, rysuj
from kadlub import koniec_klina
from powierzchnie import _obwod, _siatka, emituj_np, jedn, liczba, listwa, loft, podklad, rama_na
from powloki import KON, R0, odsuniety, rura_gladka
from warsztat import los, nowa, obie, obrot, srodek

S = L.KABINA


def v_na(zf):
    """v(x), w którym powierzchnia kabiny ma wysokość zf(x); 1, gdy szczyt leży niżej."""
    k = np.linspace(0, 1, 121)

    def f(x):
        x = np.asarray(x, float)
        p = S.p(x[..., None], np.broadcast_to(k, x.shape + (121,)))[..., 2]
        c = np.broadcast_to(np.asarray(zf(x), float), x.shape)
        q = np.array([np.interp(zz, r, k) for zz, r in zip(c.ravel(), p.reshape(-1, 121))])
        return q.reshape(x.shape)
    return f


def czub(zf):
    """x, w którym linia zf dochodzi do osi."""
    x = np.linspace(R0, 261, 900)
    d = L.K_SZCZYT(x) - zf(x)
    i = np.where(d > 0)[0]
    return float(x[i[-1]])


# pasy szyb: (dół, góra); na rufie zbiegają się jak szyba boczna w coupé
PASY = [(lambda x: 81.5 + (150 - x) * .016, lambda x: 87.0 + (150 - x) * .016),
        (lambda x: 99.5 + (110 - x) * .021, lambda x: 105.0 + (110 - x) * .021),
        (lambda x: 118.5 + (70 - x) * .034, lambda x: 136.5 - np.maximum(0, 20 - x) * .012)]
KONIEC = (-184.0, -178.0, -170.0)


def szyby(i):
    zd, zg = PASY[i]
    a, b = v_na(zd), v_na(zg)
    x1, x2 = czub(zd), czub(zg)
    G = odsuniety(S, -2.6)
    # szkło (zamknięta skorupa), gzyms dolny i górny
    n, m = 110, (4 if i < 2 else 10)
    u = R0 + (x1 - R0) * np.linspace(0, 1, n + 1) ** .8
    t = np.linspace(0, 1, m + 1)
    A, B = a(u), b(u)
    U, V = np.repeat(u[:, None], m + 1, 1), A[:, None] + (B - A)[:, None] * t
    P, N, _, _ = G.ramka(U, V)
    F = _siatka(n + 1, m + 1, S.znak)
    k = (n + 1) * (m + 1)
    o = _obwod(n + 1, m + 1)
    nowa('nadbudówka', f'Szyby {i + 1}')
    emituj_np(np.concatenate([P.reshape(-1, 3), (P - N * 3).reshape(-1, 3)]),
              F + [tuple(k + q for q in reversed(s)) for s in F] + [(p, q, k + q, k + p) for p, q in zip(o, o[1:] + o[:1])], 'szklo')
    # słupki dzielą pas na równe pola licząc od czubka; w polach okna, przednia szyba zostaje ciemna z jednym rzędem świateł u dołu
    x = np.linspace(R0, x1, 700)
    y = S.p(x, .5 * (a(x) + b(x)))
    dl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(y, axis=0), axis=1))]
    odst, ile = (26.4, 6) if i < 2 else (16.8, 3)
    slupki = [float(np.interp(dl[-1] - (j + .5) * odst, dl, x)) for j in range(int(dl[-1] / odst))]
    slupki = [q for q in slupki if q > KONIEC[i] + 4]
    rz = 1 if i < 2 else 3
    nowa('nadbudówka', f'Okna {i + 1}')
    for r in range(rz):
        q0, q1 = (r + .22) / rz, (r + .80) / rz
        vm = lambda x, q=.5 * (q0 + q1): a(x) + (b(x) - a(x)) * q
        ciag = 0
        for xb, xa in zip(slupki, slupki[1:] + [KONIEC[i] + 3]):
            przod = float(b(np.array(xb))) >= .9999
            if przod and (r or i < 2):
                continue
            xs = np.linspace(xa, xb, 60)
            y = S.p(xs, vm(xs))
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(y, axis=0), axis=1))]
            n = max(1, round(ile * s[-1] / odst)) if xa > KONIEC[i] + 4 else int(ile * s[-1] / odst)
            for j in range(n):
                ciag = ciag - 1 if ciag > 0 else (los.randint(3, 9) if los.random() < .30 else 0)
                if not (przod or ciag or los.random() < .12):
                    continue
                q = float(np.interp((j + .5) / n * (s[-1] - 1.6) + .8, s, xs))
                p, nn, su, _ = G.ramka(np.array(q), np.array(float(vm(np.array(q)))))
                with W.uklad(rama_na(p, su, nn)):
                    W.pud(0, 0, -.4, .35, (s[-1] - 1.6) / n * .66, 1.9 if i < 2 else 2.2, 'okno' if los.random() < .86 else 'okno_c', 0)
    # słupki i poziome szprosy
    nowa('nadbudówka', f'Słupki {i + 1}')
    for xs in slupki:
        v0, v1 = float(a(np.array(xs))), float(b(np.array(xs)))
        if v1 - v0 < .004:
            continue
        P, N, _, _ = G.ramka(np.full(7, xs), np.linspace(v0, v1, 7))
        listwa(P, 1.5 if i < 2 else 1.1, 2.4, 'grafit_j' if i < 2 else 'grafit', N, .2)
    if i == 2:
        for q in (1 / 3, 2 / 3):            # szprosy kończą się na pierwszym słupku za czubkiem szyby
            u = np.linspace(R0, slupki[0], 110)
            P, N, _, _ = G.ramka(u, a(u) + (b(u) - a(u)) * q)
            listwa(P, .9, 1.7, 'grafit', N, .2)


def linie_ciec(zd, zg, xs, k):
    """Linie podziału piętra: pochylone jak przedni słupek (k: przesunięcie x na całej wysokości piętra)."""
    return [(x + k, x - k) for x in xs]


def pietra():
    nowa('nadbudówka', 'Mostek pancerz')
    podklad(S, 'szew', -3.6, 150, 24, (R0, 261), gr=3)
    gr_ = [lambda x: 0 * np.asarray(x, float)] + [v_na(f) for p in PASY for f in p] + [lambda x: 0 * np.asarray(x, float) + 1.0]
    zf = [None] + [f for p in PASY for f in p] + [None]
    for i in range(4):
        a, b = gr_[2 * i], gr_[2 * i + 1]
        x1 = koniec_klina() + .6 if i == 0 else czub(zf[2 * i])      # piętro 0 kończy się listwą na pokładzie
        xs = {0: (-92, 26, 128), 1: (-104, -6, 84), 2: (-118, -30, 50), 3: (-128, -44)}[i]
        k = (9, 6, 6, 9)[i]
        c = [R0] + [((x + k, x - k)) for x in xs] + [x1]
        poszyj(S, c, (a, b), 200 if i else 120, 2.0 if i else 1.8, brzegi=(.4, 0, .25, .25 if i < 3 else 0), pod=None, d=3.8, gr=1.6, rysy=1 if i in (0, 3) else 0, bez_rys=(3,) if i == 0 else (), krok=6.0)
    # tylne słupki: pancerz domyka pasy szyb za KONIEC
    for i, (zd, zg) in enumerate(PASY):
        a, b = v_na(zd), v_na(zg)
        plat(S, R0, lambda v, i=i: KONIEC[i] - 3.4 * (np.asarray(v, float) - .5), lambda x: a(x) - .002, lambda x: b(x) + .002, 1.9, 'kosc', (.4, 0, 0, 0), .4, 5.4)
        # gzyms nad pasem: cienka listwa rzuca cień na szybę
        x = np.linspace(czub(zg) - 1, czub(zg) + 2, 600)
        x = float(np.interp(0, -(L.K_SZCZYT(x) - zg(x)), x))
        u = x - (x - R0) * np.linspace(0, 1, 130) ** 2      # gęsto przy czubku, pierwszy punkt na osi
        P, N, _, _ = S.ramka(u, np.r_[1.0, b(u[1:]) + .001])
        P[0, 1] = 0
        listwa(P - N * .6, 1.5, 3.6, 'kosc_j', N, .5)
    rysuj('Linie mostka')


# ------------------------------------------------------------------ reaktor pod żaluzją
def os_reaktora(x):
    t = (np.asarray(x, float) + 212) / -268
    return np.stack([np.asarray(x, float), 0 * t, 93 - 36 * t], -1)


R_REAKTORA = liczba([(-500, 22), (-440, 31), (-340, 39), (-250, 45), (-200, 46)])


def reaktor():
    nowa('systemy', 'Reaktor')
    A, B = os_reaktora(np.array(-206.)), os_reaktora(np.array(-486.))
    d = jedn(B - A)
    Lr = float(np.linalg.norm(B - A))
    r_ = lambda s: float(R_REAKTORA(np.array(A[0] + d[0] * s)))
    o = lambda s, prof, mat, n=48: obrot(A + d * s, d, prof, mat, n)
    # rdzeń świeci na całej długości
    obrot(A, d, [(0, r_(0) * .70)] + [(s, r_(s) * .70) for s in np.linspace(8, Lr - 8, 14)] + [(Lr, r_(Lr) * .60)], 'rdzen', 48)
    n = 9
    w = Lr / n
    for i in range(n):
        s = i * w
        r = r_(s + w / 2)
        q0, q1 = r_(s + w * .1) / r, r_(s + w * .7) / r
        # pierścień główny ze stopniowanym profilem
        o(s + w * .06, [(0, r * .66), (0, r * q0 * .93), (1.4, r * q0 * .99), (w * .30, r * .985), (w * .33, r * .92), (w * .33, r * .66), (0, r * .66)], 'grafit_j')
        o(s + w * .13, [(0, r * .96), (0, r * 1.02), (w * .12, r * 1.02), (w * .12, r * .96), (0, r * .96)], 'tytan')
        # uzwojenia
        for k in (.44, .535, .63):
            o(s + w * k, [(0, r * .68), (0, r * .82), (.8, r * .85), (w * .05, r * .85), (w * .065, r * .82), (w * .065, r * .68), (0, r * .68)], 'miedz')
        # jasna szczelina
        o(s + w * .76, [(0, r * .69), (0, r * .725), (w * .10, r * .725), (w * .10, r * .69), (0, r * .69)], 'rdzen_j')
        for k in range(10):
            a = math.tau * (k + .5) / 10
            u = np.cross(d, (0, 1, 0))
            e = np.array([0, 1, 0]) * math.cos(a) + u * math.sin(a)
            W.belka(tuple(A + d * (s + w * .30) + e * r * .90), tuple(A + d * (s + w * 1.10) + e * r * .90), 3.0, 4.0, 'stal', tuple(e))
    # czoło i dno
    obrot(A + d * -6, d, [(0, 40), (2, 48), (10, 49.5), (13, 48), (13, 40)], 'popiel', 56)
    obrot(A + d * (Lr - 4), d, [(0, 16), (0, 27), (4, 28.5), (16, 25), (24, 12)], 'popiel', 40)


def skrzela_boczne():
    """Boki łzy za mostkiem i ich wewnętrzne ściany."""
    zg = v_na(lambda x: L.K_SZCZYT(x) - np.interp(x, [KON, -470, -380, R0], [10, 14, 19, 22]))
    gora = lambda x: np.maximum(zg(x), .30)
    nowa('nadbudówka', 'Osłona reaktora')
    # rdzeń osłony
    n, m = 90, 8
    u = np.linspace(KON, R0, n + 1)
    t = np.linspace(0, 1, m + 1)
    U = np.repeat(u[:, None], m + 1, 1)
    V = gora(u)[:, None] * t
    P, N, _, _ = S.ramka(U, V)
    F = _siatka(n + 1, m + 1, S.znak)
    k = (n + 1) * (m + 1)
    o = _obwod(n + 1, m + 1)
    emituj_np(np.concatenate([(P - N * .6).reshape(-1, 3), (P - N * 8.5).reshape(-1, 3)]),
              F + [tuple(k + q for q in reversed(s)) for s in F] + [(p, q, k + q, k + p) for p, q in zip(o, o[1:] + o[:1])], 'popiel_c')
    s = lambda c, q: (c + q, c - q)
    poszyj(S, [KON, s(-438, 12), s(-318, 14), R0], (0, lambda x: gora(x) * .52, lambda x: gora(x) - .012), 120, 1.9, brzegi=(.3, .3, 0, 0), pod=None, d=2.4, rysy=1)
    # listwa górnej krawędzi i światła pod nią
    P, N, _, _ = S.ramka(u, gora(u))
    listwa(P - N * 7.4 + (0, 0, -1.2), 4.4, 10.4, 'kosc', N, .9)
    rysuj('Linie osłony')
    return gora


def zaluzje(gora):
    """Dziewięć piór pokrywy: łuki od osłony do osłony, pochylone jak żaluzja tylnej szyby."""
    nowa('nadbudówka', 'Żaluzje')
    for i, x in enumerate(np.linspace(R0 - 24, KON + 44, 9)):
        v0 = float(gora(np.array(x))) - .02
        t = np.linspace(0, 1, 25)
        v = np.r_[v0 + (1 - v0) * t, (v0 + (1 - v0) * t)[-2::-1]]
        zn = np.r_[np.ones(25), -np.ones(24)]
        ch = np.interp(i, [0, 8], [13.5, 10])
        g = 2.4

        def linia(dx, dh):
            P, N, _, _ = S.ramka(np.full(49, x + dx), v)
            Q = P + N * dh
            Q[:, 1] *= zn
            return Q
        Q = np.stack([linia(ch / 2, -3.6), linia(ch / 2 - 1, -1.6), linia(-ch / 2 + 2, 1.6), linia(-ch / 2, 1.0), linia(-ch / 2 + .4, -1.0), linia(ch / 2 - 1.2, -5.0)], 1)
        loft(Q, 'grafit_j')


def przedzial():
    """Przedział reaktora: gródź mostka z oknami, łoża, rury po bokach."""
    nowa('systemy', 'Gródź mostka')
    v = np.linspace(.0, 1, 24)
    P = odsuniety(S, -3.4).p(np.full(24, R0), v)
    Q = np.concatenate([P, P[-2::-1] * (1, -1, 1)])
    loft(np.stack([Q + (3, 0, 0), Q - (4.5, 0, 0)]), 'grafit', False)
    for y, z, w, h in ((0, 150, 40, 5), (-44, 128, 20, 5), (44, 128, 20, 5), (-50, 112, 26, 5), (50, 112, 26, 5), (-55, 96, 26, 5), (55, 96, 26, 5)):
        with W.uklad(rama_na((R0 - 4.4, y, z), (0, 1, 0), (-1, 0, 0))):
            W.pud(0, 0, -.5, 1.0, w, h, 'szklo', .2, .6)
            k = int(w / 3.6)
            for j in range(k):
                if los.random() < .66:
                    W.pud((j + .5) * (w - 1.5) / k - w / 2 + .75, 0, .8, 1.35, 2.2, 2.2, 'okno', 0)
    nowa('systemy', 'Łoża reaktora')
    for x in np.linspace(R0 - 24, KON + 44, 9)[::2]:
        c = os_reaktora(np.array(x))
        r = float(R_REAKTORA(np.array(x)))
        a = np.linspace(math.radians(200), math.radians(340), 17)
        P = np.c_[np.full(17, x), np.cos(a) * (r + 4), c[2] + np.sin(a) * (r + 4)]
        listwa(P, 7, 7, 'tytan', np.c_[0 * a, np.cos(a), np.sin(a)], .7)
        for s in (-1, 1):
            W.belka((x, s * (r + 1), c[2] - 5), (x, s * (float(L.K_SZER(np.array(x))) - 9), c[2] + 3), 6, 5, 'grafit_j')


def koniec_reaktora():
    """Za kopułą reaktora: zrębnica domykająca otwór, ruszt chłodzenia i przewody w głąb ogona."""
    na = lambda x, y: L.S_MASKA.p(np.asarray(x, float), np.abs(y) / L.BARK(np.asarray(x, float))[..., 1]) * np.stack([1 + 0 * y, np.where(y < 0, -1, 1), 1 + 0 * y], -1)
    nowa('systemy', 'Zrębnica reaktora')
    w = float(L.K_SZER(np.array(-513.))) + 1
    y = np.linspace(-w, w, 31)
    x = -516 + 9 * (np.abs(y) / w) ** 2.2
    listwa(na(x, y) + (0, 0, 1.4), 7.5, 7.0, 'kosc_c', (0, 0, 1), 1.1)
    listwa(na(x + 5.4, y * .93) + (0, 0, .4), 2.2, 4.4, 'grafit_j', (0, 0, 1), .4)
    nowa('systemy', 'Ruszt reaktora')
    for q in np.arange(-440, -511, -5.6):
        c = os_reaktora(np.array(q))[2]
        r = float(R_REAKTORA(np.array(q))) if q > -486 else 28.5 * math.sqrt(max(0, 1 - ((-q - 486) / 23) ** 2))
        zf = float(na(np.array(q), np.array(0.0))[2]) - 1.5
        hw = math.sqrt(max(0, r * r - max(0, zf - c) ** 2)) + 2.5 if r > abs(zf - c) else 0
        y1 = float(L.K_SZER(np.array(q))) - 9
        for a, b in (((hw, y1), (-y1, -hw)) if hw else ((-y1, y1),)):
            if b - a > 3:
                W.belka((q, a, zf), (q, b, zf), 1.7, 4.2, 'stal', (0, 0, 1))
    for s in (-1, 1):
        for d, g, m in ((8.5, 3.0, 'miedz'), (17.5, 2.3, 'miedz')):
            rura_gladka(np.array([(x, s * d, 74.0 - .02 * (x + 500) ** 2 * (x < -500) - .10 * (x + 500) * (x > -500)) for x in np.linspace(-489, -517, 12)]), g, m)
            obrot((-504, s * d, 73.7), (-1, 0, 0), [(0, g * 1.4), (2.6, g * 1.4)], 'tytan', 14)


def rury_boczne():
    nowa('systemy', 'Rury reaktora')
    x = np.linspace(R0 - 2, KON + 60, 40)
    r = R_REAKTORA(x)
    c = os_reaktora(x)[:, 2]
    k = L.K_SZER(x) - 9
    for q, dz, g, m in ((.30, -10, 3.2, 'miedz'), (.62, -12, 2.4, 'miedz'), (.45, 2, 2.0, 'stal')):
        y = r + 4 + (k - r - 4) * q
        rura_gladka(np.c_[x, y, c + dz], g, m)
        for i in range(2, 39, 6):
            obrot((x[i] - 1.3, y[i], c[i] + dz), (1, 0, 0), [(0, g * 1.35), (2.6, g * 1.35)], 'tytan', 12)


# ------------------------------------------------------------------ płetwa masztu
def pletwa():
    nowa('nadbudówka', 'Płetwa masztu')
    t = np.linspace(0, 1, 22)
    zb = 152 + 78 * t
    nx = -34 - 152 * (.40 * t + .60 * t ** 1.9)
    tx = -196 - 30 * np.cos(np.clip(t * 1.5, 0, 1.5)) ** 1.5 * (1 - .1 * t) + 2 * t
    g = 9.5 * (1 - t) ** .8 + 3.0
    kr = np.array([0, .10, .30, .60, .86, 1.0])
    gr = np.array([.12, .62, 1.0, .92, .50, .16])
    Q = []
    for a, b, z, h in zip(nx, tx, zb, g):
        l = [(a + (b - a) * k, -h * .5 * q, z) for k, q in zip(kr, gr)]
        Q.append(l + [(x, -y, z) for x, y, z in l[::-1]])
    loft(np.array(Q), 'kosc')
    # ciemna krawędź natarcia, pas czujników, anteny
    P = np.c_[nx, 0 * t, zb]
    listwa(P[1:] + (1.0, 0, 0), g[1:] * .34 + 1.2, 2.0, 'grafit_j', np.c_[np.ones(21) * .8, 0 * t[1:], np.ones(21) * .5], .3)
    for s in (-1, 1):
        for z, a, b in ((181, .30, .78), (199, .30, .80)):
            k = (z - 152) / 78
            x0 = np.interp(k, t, nx)
            x1 = np.interp(k, t, tx)
            h = float(np.interp(k, t, g))
            p0, p1 = x0 + (x1 - x0) * a, x0 + (x1 - x0) * b
            with W.uklad(rama_na(((p0 + p1) / 2, s * h * .47, z), (-1, 0, 0), (0, s, .06))):
                W.pud(0, 0, -.6, 1.0, abs(p1 - p0), 4.6, 'grafit', .3, 1.4)
                for j in range(int(abs(p1 - p0) / 5)):
                    W.pud((j + .5) * 5 - abs(p1 - p0) / 2, 0, .8, 1.3, 2.6, 1.6, 'okno' if j % 3 else 'okno_c', 0)
    z1 = 230
    W.pud(-192, 0, z1 - 1, z1 + 3, 22, 5.4, 'popiel_c', .6, 1.6)
    W.walec((-186, 0, z1 + 2), (-186, 0, z1 + 34), .9, 'stal', 8, .35)
    W.walec((-196, 0, z1 + 2), (-196, 0, z1 + 20), .7, 'stal', 8, .3)
    W.pud(-186, 0, z1 + 33.6, z1 + 35.6, 1.8, 1.8, 'lampa_c', .2)
    # poprzeczka radarów
    for s in (-1, 1):
        W.belka((-172, 0, 214), (-180, s * 27, 216), 5.5, 2.4, 'popiel_c')
        W.pud(-181, s * 29, 212.5, 219.5, 11, 5, 'kosc_c', .7, 1.4)
        W.pud(-175.2, s * 29, 214, 218, 1.2, 3.6, 'szklo', .1)
        W.walec((-184, s * 29, 219), (-184, s * 29, 232), .5, 'stal', 6, .25)


def pancerz():
    obie(pietra)
    for i in range(3):
        obie(szyby, i)


def reaktor_():
    for s in (1, -1):
        with W.strona(s):
            g = skrzela_boczne()
            rury_boczne()
    with srodek():
        zaluzje(g)
        reaktor()
        koniec_reaktora()
        przedzial()
        pletwa()
