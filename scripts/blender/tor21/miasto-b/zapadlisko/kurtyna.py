# ZAPADLISKO · Kurtyna: most promenady nad przelewem laguny, próg z zębami, wieże zamykające cięcie korony, koryta i niecki na trzech półkach,
# porcelanowy kołnierz wielkiej kolejki. Spadającą wodę rysuje „Morze”; `woda` to zapas (kod 0,88) wyłączony w zestaw.py.
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, bezier, gladko, jedn, los, mieszaj, okrag, odsun, prostokat

U = M.U
A0 = M.A_KURTYNY; POL = 236.0; KANAL = 112.0         # kąt osi, pół przelewu na koronie, pół koryta na półkach
_x, _g = (float(q) for q in U.punkt_zapadu(1.0, A0)); _T = np.array([-U.ZAPAD['a'] * math.sin(A0), U.ZAPAD['b'] * math.cos(A0)]); _T /= np.linalg.norm(_T); _N = M.normalna(A0)
def lok(P):
    """Układ lokalny: X wzdłuż korony (ku rosnącemu kątowi), Y na zewnątrz przepaści (0 = krawędź q 1,0), Z = h. X × Y wychodzi w dół, więc odbicie X trzyma zwroty."""
    return np.column_stack([_x - _T[0] * P[:, 0] + _N[0] * P[:, 1], _g - _T[1] * P[:, 0] + _N[1] * P[:, 1], P[:, 2]])
def _skos():
    """O ile metrów w bok schodzi promień elipsy na metr drogi ku osi Zapadliska. Mosty, domy i kaskada stoją na tym promieniu, nie na normalnej do krawędzi."""
    d = np.array(U.punkt_zapadu(.5, A0)) - (_x, _g); return float(-(d @ _T) / (d @ _N))
SKOS = _skos(); LUSTRO = 1.6                         # pochylenie osi koryta; woda w korycie nad półką (posadzka przy gzymsie leży na 1,0)
def koryto(P): return lok(np.column_stack([P[:, 0] + SKOS * P[:, 1], P[:, 1], P[:, 2]]))
def y_q(q): return (q - 1) * math.hypot(U.ZAPAD['a'] * math.cos(A0) * _N[0] / 1, U.ZAPAD['b'] * math.sin(A0) * _N[1] / 1) if False else float(np.dot(np.array(U.punkt_zapadu(q, A0)) - (_x, _g), _N))


def most(lod=0):
    s = S(lod); W = U.H_WODY; n = (41, 13, 5)[lod]; x = np.linspace(-270, 270, n); ym = y_q(1.05); L = los(4)
    luk = lambda x: U.H_BULWARU + 5 + 17 * (1 - (x / 270) ** 2)
    P = lambda y, dz: np.column_stack([x, np.full(n, ym + y), luk(x) + dz]); pas = lambda a, b, k, g=False: s.plat(np.stack([P(*a), P(*b)]), k, g)
    # Pomost 34 m: posadzka z ciepłym środkiem, okapy, podniebienie ze światłem
    pas((-17, 0), (-5, 0), POSADZKA); pas((-5, 0), (5, 0), (.55, .36, .17, .06)); pas((5, 0), (17, 0), POSADZKA); pas((-18.5, -3.2), (-17, 0), BIEL); pas((-17.2, -4.6), (-18.5, -3.2), BIEL); pas((17, 0), (18.5, -3.2), BIEL); pas((18.5, -3.2), (17.2, -4.6), BIEL); pas((17.2, -4.6), (-17.2, -4.6), barwa(CIEPLA, .30))
    for y in (-1, 1):
        s.rura(P(y * 17.4, 1.3), .9, CIEPLA if lod < 2 else barwa(CIEPLA, .8), (5, 3, 3)[lod]); s.rura(P(y * 15.5, -7), 2.6, BIEL, (7, 4, 3)[lod])
        if lod == 0: q = np.linspace(-250, 250, 21); s.pudla(np.column_stack([q, 0 * q + ym + y * 13.5, luk(q)]), [(.6, .6, 7)], BIEL); s.pudla(np.column_stack([q, 0 * q + ym + y * 13.5, luk(q) + 7]), [(2.2, 2.2, 1.8)], LAMPA, dol=LAMPA)
        for j in range(5 if lod < 2 else 0):                                                    # pięć łuków nośnych nad wodą
            a, b = -270 + j * 108, -270 + (j + 1) * 108; m = (13, 6)[lod]; q = np.linspace(a, b, m); z = W - 7 + (luk(q) - 8 - W + 7) * np.sin(np.linspace(0, PI, m)) ** .55; s.rura(np.column_stack([q, np.full(m, ym + y * 14), z]), 3.4, BIEL, (7, 4)[lod])
    for j in range(1, 5):                                                                       # filary w wodzie: izbice w kształcie liścia
        a = -270 + j * 108; m = (18, 8, 4)[lod]; f = np.arange(m) * 2 * PI / m; o = np.column_stack([a + 7 * np.cos(f), ym + 27 * np.sin(f) * np.abs(np.sin(f)) ** .25]); s.slup(o, W - 9, W + 3.5, KAMIEN, BIEL, zwez=.86, kat=40); s.pasmo(np.column_stack([odsun(o, .4), np.full(m, W + .3)]), np.column_stack([odsun(o, .3), np.full(m, W + 1.2)]), (.05, .68, .78, .85)) if lod < 2 else None
    # Próg: gładki nos z porcelany, dziewięć strug między zębami, światło pod wodą
    prof = [(y_q(1.022), W - 6.0), (y_q(1.016), W - 2.0), (y_q(1.0), W - 1.3), (y_q(.990), W - 2.2), (y_q(.9845), W - 7.0), (y_q(.9835), W - 16), (y_q(.985), U.SZYBA[2] - 4)]; prof = prof if lod < 2 else prof[1::2]; k = (15, 5, 2)[lod]; X = np.linspace(-POL, POL, k); Q = np.stack([np.column_stack([X, np.full(k, y), np.full(k, z)]) for y, z in prof]); s.plat(Q, MUSZLA, True, odwroc=True)
    if lod == 0:
        for j in range(10): a = (j - 4.5) * 47.2; a = float(np.clip(a, -POL + 3, POL - 3)); s.pudlo(a, y_q(1.004), W - 3, 4.2, 66, 7.2, BIEL, BIEL, faza=1.6); s.pudlo(a, y_q(.990), W + 4.2, 2.6, 4, 1.2, (.35, .95, 1.0, .85))
    s.pudlo(0, y_q(.9835) - 1.2, W - 13, 2 * POL, 1.6, 2.6, (.06, .66, .85, .85), dol=(.06, .66, .85, .85))
    # Wieże wody: zamykają cięcie korony i belki po obu stronach przelewu
    for z in (-1, 1):
        x0 = z * (POL + 15); y0, y1 = y_q(.9625), y_q(1.0105); yc, gl = (y0 + y1) / 2, y1 - y0
        s.pudlo(x0, yc, -46, 34, gl, 78, BIEL, POSADZKA, SPOD, faza=5 if lod == 0 else 0); s.pudlo(x0, yc, -50, 26, gl - 12, 4, (.06, .66, .85, .85), dol=(.06, .66, .85, .85))
        if lod < 2: s.pudlo(x0, yc, 6, 35.4, gl + 1.6, 3.0, CIEPLA)
        yb = y0 + 34; s.toczona([(15, 32, BIEL), (12.5, 46, OKNA), (11.5, 74, BIEL), (19, 84, BIEL), (20, 86, (.10, .75, .90, .85)), (20, 88.6, BIEL), (18, 90, BASEN), (15, 90.2, OKNA), (13, 98, MUSZLA), (6, 106, ZLOTO), (.5, 128, None)], (x0, yb, 0), (24, 12, 6)[lod])
        if lod == 0:
            s.toczona([(9, 32, BIEL), (9, 33.4, BIEL), (7.6, 33.5, BASEN), (.1, 33.5, None)], (x0, yb + 48, 0), 18); [zywoplot(s, np.array([(x0 + e * 13, yc - 40), (x0 + e * 13, yc + 60)]), 32, 2.4, 2.0, KRZEW, 3 + e) for e in (-1, 1)]; pasek(s, [(x0 - 16, y0 + 1, 33.2)], [(x0 + 16, y0 + 1, 33.2)], .5, BIEL)
            for h in (-34, -18, -2): s.pudlo(x0, y0 - .2, h, 22, 1.2, 9, OKNA, BIEL)
    def tlo(P, N): h = P[:, 2]; tk = np.exp(-np.abs(h - W + 4) / 14) * (np.abs(P[:, 0]) < POL + 4); return (.30 * np.where(N[:, 2] > .5, 1.2, .8) + np.where(N[:, 2] < -.4, .5, 0))[:, None] * ZLOTY * .9 + (tk * .55)[:, None] * np.array(M.TON)
    return swiec(s, [], tlo=tlo).odksztalc(lok)


def niecki(lod=0):
    """Na każdej półce: basen, w który uderza woda, i koryto do krawędzi wzdłuż promienia (`koryto`, ten sam wzór ma kaskada w `morze/wypiek.py`); burty z linią światła, schodki dla ludzi, mosiężne albo stalowe dysze."""
    w_ = S(lod)
    for w in range(3):
        s = S(lod); q0, q1 = M.PIETRA[w][0], M.PIETRA[w + 1][0]; h = M.WYSOKOSC[w]; ya, yb = y_q(q0 - .012), y_q(q1 - M.GZYMS + .001); B, li = ((BIEL, (.10, .72, .85, .85)), (RDZA, (1.0, .42, .10, .81)), (BETON_J, (1.0, .045, .38, .81)))[w]; pol0 = 262.0 if w == 0 else 128.0; n = (17, 7, 3)[lod]
        t = np.linspace(0, 1, n); y = ya + (yb - ya) * t; p = KANAL + (pol0 - KANAL) * (1 - gladko(.10, .30, t)); X = np.stack([-p, -p * .5, 0 * p, p * .5, p], 1) if lod < 2 else np.stack([-p, p], 1); s.plat(np.stack([X, np.broadcast_to(y[:, None], X.shape), np.full(X.shape, h + LUSTRO)], -1), WODA if w < 2 else (.008, .035, .045, .52), False, odwroc=True)
        for z in (-1, 1):                                                                       # burty: 7 m, wierzch 5 m szerokości
            E = lambda o, hh: np.column_stack([z * (p + o), y, np.full(n, hh)]); f = lambda a, b, k, g=False: s.plat(np.stack([a, b]), k, g, odwroc=z < 0)
            f(E(0, h), E(0, h + 7), barwa(B, .8)); f(E(0, h + 7), E(5, h + 7), B); f(E(5, h + 7), E(6.5, h), B)
            if lod < 2: f(E(1.2, h + 7.1), E(2.6, h + 7.1), li)
            if lod == 0:
                q = np.arange(ya - 40, yb + 40, -52.0); xx = z * (np.interp(-q, -y, p) + 2.5); s.pudla(np.column_stack([xx, q, np.full(len(q), h + 7)]), [(4.4, 6.5, 3.4)], B, barwa(B, .9)); s.pudla(np.column_stack([xx, q, np.full(len(q), h + 10.4)]), [(2.2, 2.2, 2.0)], LAMPA if w == 0 else li, dol=li)
                for j in range(4): s.pudla(np.column_stack([xx + z * (6.5 + j * 2.0), q + 26, np.full(len(q), h)]), [(2.0, 15, 5.6 - j * 1.4)], barwa(KAMIEN if w == 0 else BETON_J, 1.0))
        if lod < 2:                                                                             # grzebień rozbijający wodę u stóp ściany i przed krawędzią
            for yy, m in ((ya - 78, 9), (yb + 44, 7)): pp = float(np.interp(-yy, -y, p)); q = np.linspace(-pp + 16, pp - 16, m); s.pudla(np.column_stack([q, np.full(m, yy), np.full(m, h)]), [(7, 15, 8.4)], B, barwa(B, .9))
        c = (ZLOTY, AMBER, np.array((1.0, .16, .34)))[w]; swiec(s, [], tlo=lambda P, N, c=c, h=h: (.34 * np.exp(-np.maximum(P[:, 2] - h - 6, 0) / 20) * np.where(N[:, 2] > .5, 1.3, 1))[:, None] * c + np.array(M.TON) * (.22 if w == 0 else .05)); w_.dodaj(s)
    return w_.odksztalc(koryto)


def _kolejka():
    import kolejka
    return kolejka
def kolnierz(lod=0):
    """Wlot tunelu za ścianą wody: porcelanowa rura z daszkiem, na którym wodospad dzieli się na dwoje, mosiężna warga, w głębi pierścienie światła."""
    F = _kolejka(); s = S(lod); s0 = F.s_zn('kurtyna'); n = (40, 16, 8)[lod]; f = np.arange(n) * 2 * PI / n
    def krag(a, r, dach=0.0):
        P, T, R, G = F.ramka(s0 + a); r = np.broadcast_to(r, (n,)) + dach * np.clip(np.sin(f), 0, 1) ** 3; return P + G * -8 + np.outer(np.cos(f) * r, R) + np.outer(np.sin(f) * r, G)
    P, T, R, G = F.ramka(s0); odw = np.cross(R, G) @ T < 0                                       # zwrot przekroju względem jazdy
    rur = lambda pary, k, wew, g=True: [s.plat(np.stack([krag(*a), krag(*b)]), c, g, odwroc=wew ^ odw, zamk_v=True) for a, b, c in zip(pary, pary[1:], k)]
    rur([(-96, 60, 26), (-92, 67, 27), (-60, 70, 14), (-10, 73, 4), (62, 76, 0)], [ZLOTO, BIEL, BIEL, MUSZLA], False)
    rur([(-96, 60, 26), (-93, 58.6, 0), (-40, 58.4, 0)], [CIEPLA, MUSZLA], True)
    m = (9, 4, 2)[lod]; a = np.linspace(-40, 66, m); rur([(q, 58.4, 0) for q in a], [barwa((1.0, .045, .38, .81), .8) if i % 3 == 1 else (.060, .070, .085, 0.) for i in range(m - 1)], True, False)
    if lod < 2:
        for q in np.arange(4) * PI / 2 + PI / 4: S_ = np.array([(F.ramka(s0 + a_)[0] + F.ramka(s0 + a_)[3] * -8 + (F.ramka(s0 + a_)[2] * math.cos(q) + F.ramka(s0 + a_)[3] * math.sin(q)) * r) for a_, r in ((-70, 70), (-20, 80), (30, 92), (64, 104))]); s.rura(S_, 4.5, BIEL, (7, 4)[lod])      # kotwy do zapory
        s.rura(np.vstack([krag(-80, 64, 26), krag(-80, 64, 26)[:1]]), 1.6, (.10, .75, .90, .85), (5, 3)[lod])
    def tlo(P_, N): d = (P_ - P) @ T; return (.10 + .5 * np.exp(-np.abs(d + 80) / 40))[:, None] * np.array(M.TON) + .30 * ZLOTY
    return swiec(s, [], tlo=tlo)


def woda(lod=0):
    """Zapas: dziewięć strug przelewu i trzy ciągi kaskady po torach z projektu, kod 0,88 (strugi płyną w dół)."""
    s = S(lod); W = U.H_WODY; H = M.WYSOKOSC; L = los(3)
    def wst(sc, dx, pol, j):
        sc = np.array([(y_q(q), h) for q, h in sc]); d = np.concatenate([[0], np.linalg.norm(np.diff(sc, axis=0), axis=1).cumsum()]); n = (24, 10, 5)[lod]; t = np.linspace(0, d[-1], n); y, z = (np.interp(t, d, sc[:, i]) for i in (0, 1)); u = np.linspace(-1, 1, (4, 3, 2)[lod]); P = np.stack([np.column_stack([dx + u * pol, np.full(len(u), a), np.full(len(u), b)]) for a, b in zip(y, z)]); k = np.empty((*P.shape[:2], 4)); k[...] = (.72, .86, .90, .88); k[..., :3] *= L.uniform(.75, 1.1, P.shape[:2])[..., None]; s.plat(P, k, True, odwroc=False)
    for j in range(9): wst([(1.012, W + 1), (.997, W + 1.5), (.982, W - 18), (.974 - .003 * (j % 3), W - 90), (.968 - .003 * (j % 3), H[0] + 4)], (j - 4) * 47, 33, j)
    for z, dx in enumerate((-60, 0, 58)):
        sc = [(.965, H[0] + 5)]
        for w in range(1, 4): sc += [(M.PIETRA[w][0] + .004 - M.GZYMS, H[w - 1] + 5), (M.PIETRA[w][0] - .008 - M.GZYMS, H[w - 1] - 20), (M.PIETRA[w][0] - .012 - M.GZYMS, H[w] + 6)]
        wst(sc, dx, 46, z)
    return s.odksztalc(lok)
