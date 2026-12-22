"""Powieki: pancerne kadłuby po obu stronach oka. Pokład z płyt, granatowa kreska wzdłuż ostrza, skrzela chłodzenia,
obręb i ściany oka, galeria w krawędzi, spód i zadziory przy silnikach."""
import math

import numpy as np

import warsztat as W
from galerie import galeria, hangar
from oko_linie import (DZIOB, E, EL, GROT, I, KACIK_D, KACIK_R, RUFA, X_GROT, Y_GROT, ZADZIOR, Z_POKLAD, dno, powieka, szer, tyl, v_z_y,
                       y_zadzioru)
from powierzchnie import Krzywa, jedn, lamana, liczba, listwa, loft, pas, plyta, podklad, poszycie

TYL_G, TYL_D = tyl(powieka), tyl(dno)
KRESKA = lamana([(-800, .80), (-600, .78), (-420, .80), (-100, .815), (300, .80), (560, .74), (720, .62), (800, .50), (900, .40)])   # granica granatu (v)
OBREB = lambda x: np.clip(9.5 / szer(x), .035, .30)                 # szerokość obrębu przy szczelinie (v)
CZUB = 836.0                                                       # tu zaczyna się lite ostrze dziobu
SKRZELA = (-232.0, 36.0)                                            # odcinek chłodnic w barku
V_SK = (.545, .775)


def listwa_na(S, x, v, w, h, mat, dh=0.0, faza=.3):
    """Listwa na powierzchni S wzdłuż linii v(x)."""
    vv = v(x) if callable(v) else np.full(len(x), float(v))
    p, n, _, _ = S.ramka(x, vv)
    listwa(p + n * dh, w, h, mat, n, faza)


def poklad():
    """Kość słoniowa między obrębem a granatową kreską, trzy długie rzędy blach."""
    W.nowa('Kadłub', 'Powieka')
    r1 = lambda x: OBREB(x) + (KRESKA(x) - OBREB(x)) * .36
    r2 = lambda x: OBREB(x) + (KRESKA(x) - OBREB(x)) * .70
    w = dict(skos=.62, h=(1.6, 2.6), krok=16, gr=6)
    # rufa: poszycie kończy się skośną krawędzią grota
    x0 = X_GROT + 78
    for a, b in ((OBREB, r1), (r1, r2), (r2, KRESKA)):
        ukosna(powieka, TYL_G, x0, a, b, w, szewrony=True)
    podklad(powieka, 'szew', -1.2, 40, 10, (x0 - 1, 600))
    poszycie(powieka, [OBREB, r1, r2], u=(x0, 600), dl=(58, 124), detal=.80, podklad_mat=None, brzeg_u=(0, 0), brzeg_v=(0, 0), **w)
    for u in ((x0, SKRZELA[0]), (SKRZELA[1], 600)):
        poszycie(powieka, [r2, KRESKA], u=u, dl=(58, 124), detal=.65, podklad_mat=None, brzeg_u=(0, 0), brzeg_v=(0, 0), **w)
    # dziób: im węższe ostrze, tym mniej rzędów
    podklad(powieka, 'szew', -1.2, 24, 8, (598, DZIOB - 3))
    sr = lambda x: OBREB(x) + (KRESKA(x) - OBREB(x)) * .52
    poszycie(powieka, [OBREB, sr, KRESKA], u=(600, 716), dl=(70, 110), detal=.3, podklad_mat=None, brzeg_u=(0, 0), brzeg_v=(0, 0), **w)
    poszycie(powieka, [OBREB, KRESKA], u=(716, DZIOB - 6), dl=(80, 120), detal=0, podklad_mat=None, brzeg_u=(0, 1), brzeg_v=(0, 0), **w)


def ukosna(S, tylna, x0, va, vb, w, mat='kosc', szewrony=False):
    """Płyty między skośną krawędzią grota a prostym przekrojem x0; szewrony: dwa granatowe pasy równoległe do grota."""
    fa, fb = (q if callable(q) else (lambda x, q=q: np.full(np.shape(x), float(q))) for q in (va, vb))
    a, b = float(fa(np.array(x0))), float(fb(np.array(x0)))
    v = lambda t: a + (b - a) * np.asarray(t, float)
    dl = float(x0 - tylna(np.array(.5 * (a + b))))
    # odległości od grota [j.]; w płycie, która schodzi się w klin, pasy kończą się na przekroju x0
    g = [(0, 20, mat), (20, 40, 'pas'), (40, 47, mat), (47, 54, 'pas')] if szewrony else []
    r = g[-1][1] if g else 0
    n = max(1, round((dl - r) / 80))
    for d0, d1, m in g + [(r, None, None)]:
        for i in range(1 if m else n):
            f = lambda t, k, d0=d0, d1=d1, m=m: (np.minimum(tylna(v(t)) + (d1 if k else d0), x0) if m else
                                                 np.minimum(tylna(v(t)) + r, x0) + (x0 - np.minimum(tylna(v(t)) + r, x0)) * (i + k) / n)
            plyta(S, lambda t, f=f: f(t, 0), lambda t, f=f: f(t, 1), fa, fb, W.los.uniform(*w['h']), .45, 2.2, m if m == 'pas' else W.odcien(mat), 1.2, 15,
                  (1 if d0 == 0 and i == 0 else 0, 0, 0, 0))
    q = np.linspace(a, b, 9)
    u = tylna(q)[None] + (x0 - tylna(q))[None] * np.linspace(0, 1, 13)[:, None]
    from powierzchnie import _siatka, emituj_np
    P, N, _, _ = S.ramka(u, np.broadcast_to(q, u.shape))
    emituj_np(P - N * 1.2, _siatka(13, 9, S.znak), 'szew')


def kreska():
    """Granatowe ostrze: wklęsły bok od barku do krawędzi, od dziobu po zadzior, z cienką złotą linią u góry."""
    W.nowa('Kadłub', 'Ostrze')
    v0 = lambda x: KRESKA(x) + 3.4 / szer(x)
    w = dict(skos=.75, h=(1.5, 2.0), krok=16, mat='pas', odcienie=False, detal=0, podklad_mat=None)
    poszycie(powieka, [v0, 1], u=(X_GROT + 8, DZIOB - 6), dl=(120, 210), brzeg_u=(0, 1), brzeg_v=(0, 1), **w)
    podklad(powieka, 'szew', -1.2, 90, 3, (X_GROT, DZIOB - 3), (.36, 1))
    W.nowa('Kadłub', 'Złota kreska')
    x = np.linspace(X_GROT + 16, CZUB - 6, 150)
    listwa_na(powieka, x, lambda q: KRESKA(q) + 1.7 / szer(q), np.interp(x, [-560, 600, 880], [2.0, 2.0, 1.0]), 2.6, 'zloto', .2)
    x = np.linspace(-776, CZUB - 14, 170)
    listwa(E(x) + (0, -.6, -.6), np.interp(x, [-776, -640, 700, 895], [1.6, 3.6, 3.6, 1.4]), 2.6, 'zloto', (0, .55, .83), .4)
    listwa(EL(x) + (0, -.6, .8), np.interp(x, [-776, -640, 700, 895], [1.4, 3.0, 3.0, 1.2]), 2.2, 'popiel', (0, .55, -.83), .4)


def zwezona(S, va, vb, x0, x1, h, mat='szew', n=40):
    """Podkład między liniami va(x) i vb(x)."""
    from powierzchnie import _siatka, emituj_np
    x = np.linspace(x0, x1, n + 1)
    a, b = va(x)[:, None], vb(x)[:, None]
    P, N, _, _ = S.ramka(np.broadcast_to(x[:, None], (n + 1, 3)), a + (b - a) * np.linspace(0, 1, 3))
    emituj_np(P + N * h, _siatka(n + 1, 3, S.znak), mat)


def zadzior():
    """Ostrze burty przedłużone za silnik: chroni skrajną dyszę i zamyka sylwetkę jak kącik oka."""
    W.nowa('Kadłub', 'Zadzior')
    vg = v_z_y(powieka, y_zadzioru)
    vd = v_z_y(dno, y_zadzioru, False)
    x0, x1 = ZADZIOR, X_GROT + 9
    zwezona(powieka, vg, lambda x: 0 * x + 1, x0, x1, -.8)
    zwezona(dno, lambda x: 0 * x, vd, x0, x1, -.8)
    poszycie(powieka, [vg, 1], u=(x0, x1), dl=(80, 130), skos=.8, h=(1.6, 1.9), mat='pas', odcienie=False, detal=0, podklad_mat=None, brzeg_u=(1, 0))
    poszycie(dno, [0, vd], u=(x0, x1), dl=(80, 130), skos=.8, h=(1.6, 1.9), mat='pas', odcienie=False, detal=0, podklad_mat=None, brzeg_u=(1, 0))
    x = np.linspace(x0, x1, 40)
    g, d = Krzywa(powieka.p(x, vg(x)), x), Krzywa(dno.p(x, vd(x)), x)
    podklad(pas(g, d, 0, -1, (x0, x1)), 'grafit', 0, 40, 2)
    listwa(g(x) + (0, .8, .2), np.interp(x, [x0, x0 + 60], [1.2, 2.6]), 2.4, 'zloto', (0, 0, 1))
    podklad(pas(Krzywa(E(x), x), Krzywa(EL(x), x), 0, 1, (x0, x1)), 'grafit', -.6, 40, 1)
    P = [np.array([powieka.p(np.array(q), vg(np.array(q))), E(np.array(q)), EL(np.array(q)), dno.p(np.array(q), vd(np.array(q)))]) for q in (x0 + 22, x0)]
    c = P[1].mean(0)
    P.append(c + (P[1] - c) * .06 + (-30, 4.6, .6))
    loft([c_ + (c_ - c_.mean(0)) * .16 for c_ in P], 'zloto', False)


def skrzela():
    """Chłodnice reaktora w barku: skośne pióra blach, między nimi żar tęczówki."""
    W.nowa('Systemy', 'Skrzela')
    a, b = SKRZELA
    podklad(powieka, 'wnetrze', -5.5, 40, 5, (a - 3, b + 3), (V_SK[0] - .01, V_SK[1] + .02))
    n = 11
    d = (b - a) / n
    sk = 26.0                                               # pochylenie: dolny koniec cofnięty ku rufie
    v0, v1 = (lambda x: OBREB(x) + (KRESKA(x) - OBREB(x)) * .715), (lambda x: KRESKA(x) - .012)
    for i in range(n):
        x0 = a + i * d
        L = lambda t, x0=x0: x0 + sk * (.5 - np.asarray(t))
        plyta(powieka, lambda t: L(t) + d * .36, lambda t: L(t) + d * 1.02, v0, v1, 3.6, .8, 8, 'kosc', 0, 9, (1, 1, 1, 1))
        plyta(powieka, lambda t: L(t) + d * .96, lambda t: L(t) + d * 1.07, v0, v1, 4.6, .3, 8, 'zloto', 0, 9, (1, 1, 1, 1))
        plyta(powieka, lambda t: L(t) + d * .12, lambda t: L(t) + d * .30, lambda x: v0(x) + .02, lambda x: v1(x) - .02, -3.6, .1, 1, 'plazma', 0, 9, (1, 1, 1, 1))
        plyta(powieka, lambda t: L(t) + d * .185, lambda t: L(t) + d * .235, lambda x: v0(x) + .03, lambda x: v1(x) - .03, -3.2, .1, 1, 'plazma_j', 0, 9, (1, 1, 1, 1))
    for x0, k in ((a, -1), (b, 1)):
        L = lambda t: x0 + sk * (.5 - np.asarray(t))
        plyta(powieka, lambda t: L(t) + (-9 if k < 0 else -1), lambda t: L(t) + (7 if k < 0 else 9), v0, v1, 2.6, .5, 6, 'kosc_c', 0, 9, (1, 1, 1, 1))


def obreb():
    """Podniesiony obręb wzdłuż całej szczeliny i świetlna linia, która rysuje oko w nocy."""
    W.nowa('Kadłub', 'Obręb oka')
    g = lambda x: OBREB(x) - 2.4 / szer(x)
    a, b = float(TYL_G(np.array(.02))), CZUB + 17
    poszycie(powieka, [0, g], u=(a, b), dl=(90, 170), skos=.4, h=(5.4, 5.9), mat='kosc_j', detal=0, krok=9, d=7, brzeg_u=(1, 1), brzeg_v=(1, 1),
             podklad_mat=None)
    podklad(powieka, 'szew', -1.2, 120, 1, (a, b), (0, .12))
    x = np.r_[np.linspace(a + 1, KACIK_R, 40), np.linspace(KACIK_R + 6, KACIK_D, 130), np.linspace(KACIK_D + 6, b, 40)]
    listwa(I(x) + (0, .7, 5.0), 1.8, 2.0, 'zloto', (0, 0, 1))
    listwa(I(x) + (0, 1.6, -4.4), 2.2, 2.4, 'linia', (0, -1, 0), .2)


def linia(dy, z=None, dz=0.0, k=1.0):
    """Linia oka przesunięta w głąb burty o dy: na stałej wysokości z albo dz pod brzegiem."""
    x = np.linspace(-800, 896, 500)
    p = I(x).copy()
    n = jedn(np.cross(I.d(x) * (1, 1, 0), np.array([0, 0, 1.0])))            # poziomo w stronę osi
    p = p - n * dy
    p[:, 2] = z if z is not None else p[:, 2] * k + dz
    return Krzywa(p, x)


def sciany():
    """Ściany oka: dwa piętra galerii, półki, a przy pokładzie startowym hangary."""
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    x0, x1 = KACIK_R + 6, KACIK_D - 4
    G = linia(3, None, -7)
    zg = lambda x: I(x)[..., 2]
    x = np.linspace(-800, 896, 500)
    pol = Krzywa(np.c_[linia(5)(x)[:, :2], np.maximum(zg(x) - 40, 4)], x)
    dol = linia(8, Z_POKLAD - 1)
    W.nowa('Systemy', 'Ściana oka górna')
    galeria(G, pol, x0 + 26, x1 - 40, zewn=(0, -1, 0), dl=27, gl=8, lampa=lam, typy=['okna', 'okna', 'rury', 'okna', 'zebra', 'sprzet', 'okna', 'rury'])
    W.nowa('Kadłub', 'Półka oka')
    q = np.linspace(x0, x1, 160)
    listwa(pol(q) + (0, 3, -2.4), 11, 5, 'kosc_c', (0, 0, 1), .8)
    listwa(pol(q) + (0, -1.4, -4.2), 1.2, 1.4, 'okno_c', (0, 0, 1), .1)
    W.nowa('Systemy', 'Ściana oka dolna')
    P2 = Krzywa(pol(x) - (0, -1.5, 5), x)
    galeria(P2, dol, x0 + 26, 214, zewn=(0, -1, 0), dl=31, gl=8, typy=['sprzet', 'rury', 'zebra', 'rury'])
    galeria(P2, dol, 396, x1 - 60, zewn=(0, -1, 0), dl=29, gl=8, typy=['sprzet', 'okna', 'zebra'])
    W.nowa('Nadbudówka', 'Hangar')
    hangar(P2, dol, 214, 396, zewn=(0, -1, 0), gl=36, dl=45)
    W.nowa('Systemy', 'Ściana szczeliny')
    for a, b, z in ((KACIK_D - 60, DZIOB - 8, None), (float(TYL_G(np.array(.02))) + 6, KACIK_R + 74, 26)):
        q = np.linspace(a, b, 60)
        d = Krzywa(I(q) * (1, 1, 0) + np.c_[0 * q, 0 * q + 1, np.interp(q, [560, 700, 896], [Z_POKLAD, -29, -24]) if z is None else 0 * q + z], q)
        podklad(pas(Krzywa(I(q) + (0, 1, 0), q), d, 0, -1, (a, b)), 'grafit', 0, 60, 2)
        if W.POZIOM < 2:
            s = np.linspace(a + 4, b - 10, 60)
            g0, d0 = I(s) + (0, 1, 0), d(s)
            for t, w_, m in ((.30, 3.4, 'popiel_c'), (.62, 3.4, 'popiel_c')):
                listwa(g0 + (d0 - g0) * t, 2.6, w_, m, (0, 0, 1))
            for i in range(int((b - a) / 13)):
                x_ = a + 8 + i * 13
                g1, d1 = I(np.array(x_)) + (0, 1, 0), d(np.array(x_))
                W.belka(g1 + (d1 - g1) * .12, g1 + (d1 - g1) * .94, 2.4, 2.2, 'stal' if i % 3 else 'miedz', (1, 0, 0))


def czub():
    """Granatowe ostrze na końcu dziobu, osobne na każdej burcie; tylna krawędź ścięta skośnie jak szwy poszycia.

    Nie złote: złoty czub od przodu wyglądał jak dziób ptaka."""
    W.nowa('Kadłub', 'Czub ostrza')
    vv = (0, .2, .45, .72, 1)
    sk = np.array([16, 8, 0, -10, -22, -22, -10, 4])                     # skos tylnej krawędzi wokół przekroju
    P = []
    for t in (0, .5, 1):
        g = []
        for k, v in enumerate(vv):
            q = np.array(CZUB + sk[k] * (1 - t) + (DZIOB - 2 - CZUB) * t)
            g.append(powieka.p(q, np.array(v)))
        for k, f in enumerate((lambda q: EL(q), lambda q: dno.p(q, np.array(.40)), lambda q: dno.p(q, np.array(.95)) * (1, 0, 1) + (0, float(I(q)[1]), 0))):
            g.append(f(np.array(CZUB + sk[5 + k] * (1 - t) + (DZIOB - 2 - CZUB) * t)))
        c = np.mean(g, 0)
        r = [a - c for a in g]
        P.append([a + d * (0, 1, 1) / max(np.linalg.norm(d[1:]), 1e-3) * 3.0 + (0, 0, (5.4, 3.6, 1.0, 0, 0, 0, 0, 0)[k] * (1 - t)) for k, (a, d) in enumerate(zip(g, r))])
    c = np.mean(P[-1], 0)
    P.append([c + (a - c) * .06 + (30, -.8, -1.6) for a in P[-1]])
    loft(np.array(P), 'pas', False)
    listwa(np.array([q[4] + (0, .5, 0) for q in P]), np.array([1.6, 1.6, 1.4, .5]), 1.4, 'zloto', (0, 1, .2), .2)


def krawedz():
    """Galeria w ostrzu burty: okna, rury i lampy między górnym a dolnym pancerzem."""
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    W.nowa('Systemy', 'Galeria ostrza')
    x = np.linspace(X_GROT, DZIOB, 300)
    g, d = Krzywa(E(x) + (0, 0, -.4), x), Krzywa(EL(x) + (0, 0, .6), x)
    galeria(g, d, X_GROT + 4, 640, zewn=(0, 1, 0), dl=29, gl=8, lampa=lam, typy=['okna', 'okna', 'rury', 'okna', 'zebra', 'sprzet', 'okna', 'okna', 'zebra', 'rury'])
    podklad(pas(g, d, 0, 1, (636, DZIOB)), 'grafit', -2.2, 60, 1)
    q = np.linspace(646, 880, 60)
    listwa(.5 * (E(q) + EL(q)) + (0, -1.6, 0), np.interp(q, [646, 880], [2.4, .8]), 1.0, 'okno_c', (0, 1, 0), .1)


def spod():
    """Dno: granat przy krawędzi, dalej kość słoniowa. Kończy się tym samym skosem co góra."""
    W.nowa('Kadłub', 'Spód ostrza')
    podklad(dno, 'szew', -1.2, 110, 14, (X_GROT + 20, DZIOB - 4))
    g = lambda x: .245 + .10 * np.clip((x - 520) / 300, 0, 1)
    w = dict(skos=-.6, h=(1.4, 2.0), krok=18, podklad_mat=None, detal=0)
    poszycie(dno, [0, g], u=(X_GROT + 8, DZIOB - 8), dl=(120, 210), mat='pas', odcienie=False, brzeg_v=(1, 0), brzeg_u=(0, 1), **w)
    W.nowa('Kadłub', 'Dno')
    x0 = X_GROT + 34
    w = dict(skos=-.5, h=(1.4, 2.4), krok=18, podklad_mat=None)
    g2 = lambda x: g(x) + 2.6 / 300
    for a, b in ((g2, .46), (.46, .72), (.72, 1)):
        ukosna(dno, TYL_D, x0, a, b, w)
    poszycie(dno, [g2, .46, .72, 1], u=(x0, 640), dl=(84, 170), detal=.5, brzeg_v=(0, 0), brzeg_u=(0, 0), **w)
    poszycie(dno, [g2, .66, 1], u=(640, DZIOB - 8), dl=(90, 130), detal=.1, brzeg_v=(0, 0), brzeg_u=(0, 1), **w)
    W.nowa('Kadłub', 'Złota linia dna')
    x = np.linspace(X_GROT + 14, CZUB - 10, 130)
    listwa_na(dno, x, lambda q: g(q) + 1.3 / 300, 1.8, 2.4, 'zloto', .2)


def przeslona():
    """Zamknięta przesłona pod reaktorem: dwanaście zachodzących na siebie ostrzy, tędy wyrzuca się rdzeń w razie awarii."""
    W.nowa('Kadłub', 'Przesłona dna')
    from oko_linie import K
    z0 = float(K(np.array(0.0))[2]) - 6.0                                    # tuż pod najniższymi blachami dna
    W.obrot((0, 0, z0 + 16), (0, 0, -1), [(-8, 123), (11, 123), (16.6, 118), (18.4, 112), (18.4, 104), (13, 102)], 'popiel', 96, zamknij=False)
    W.obrot((0, 0, z0 + 16), (0, 0, -1), [(18.0, 109), (19.6, 108.6), (19.6, 105.4), (18.0, 105)], 'zloto', 96, zamknij=False)
    W.obrot((0, 0, z0 + 6), (0, 0, -1), [(0, 104), (.4, 0)], 'szew', 72, zamknij=False)
    n = 12
    for i in range(n):
        a = math.tau * i / n
        t = np.linspace(0, 1, 15)
        # ostrze: od obręczy łukiem do środka, każde przykrywa następne
        zew = np.c_[103 * np.cos(a + t * math.tau / n * 1.25), 103 * np.sin(a + t * math.tau / n * 1.25)]
        r = 103 * (1 - t) + 12 * t
        we = np.c_[r * np.cos(a + math.tau / n * 1.25 + t ** .8 * 1.15), r * np.sin(a + math.tau / n * 1.25 + t ** .8 * 1.15)]
        wl = np.c_[r * np.cos(a + t ** .8 * 1.15), r * np.sin(a + t ** .8 * 1.15)]
        p = np.concatenate([zew, we[1:], wl[::-1][:-1]])
        if W.POZIOM and i:
            break
        L = np.stack([wl, we], 1)
        zz = np.stack([0 * t + z0 + 1.2 - 2.6, 0 * t + z0 + 1.2 + .6], 1)
        V = np.concatenate([L, zz[..., None]], -1)
        from powierzchnie import _siatka, emituj_np
        G = np.concatenate([V, V + (0, 0, 2.0)], 1)[:, [0, 1, 3, 2]]
        loft(G, 'kosc' if i % 2 else 'kosc_j', False)
        listwa(V[:, 0] + (0, 0, .4), 1.5, 1.4, 'zloto', (0, 0, -1), .2)
    W.obrot((0, 0, z0 + 3), (0, 0, -1), [(0, 15), (5.4, 15), (6.8, 13), (6.8, 0)], 'grafit_j', 40, zamknij=False)
    W.obrot((0, 0, z0 - 3.4), (0, 0, -1), [(0, 8), (.8, 7.6), (.9, 0)], 'plazma_j', 32, zamknij=False)


def grodz():
    """Ciemna gródź pod krawędzią grota, z której wychodzą beczki silników; na krawędzi złota listwa."""
    W.nowa('Systemy', 'Gródź rufowa')
    y = np.linspace(10.5, Y_GROT - 1, 60)
    g = v_z_y(powieka, lambda x: 0 * x)
    x = RUFA + y * GROT
    vg = np.array([np.interp(q, powieka.f(np.full(120, a), np.linspace(0, 1, 120))[:, 1], np.linspace(0, 1, 120)) for q, a in zip(y, x)])
    vd = np.array([np.interp(q, dno.f(np.full(120, a), np.linspace(0, 1, 120))[::-1, 1], np.linspace(1, 0, 120)) for q, a in zip(y, x)])
    T, nt, _, _ = powieka.ramka(x, vg)
    D, nd, _, _ = dno.ramka(x, vd)
    s = (y - y[0]) / (y[-1] - y[0])
    A, B = Krzywa(T + (24, 0, -1.5), s), Krzywa(D + (24, 0, 1.5), s)
    podklad(pas(A, B, 0, 1), 'grafit', 0, 60, 4)
    for dz, m, w, h in ((-13, 'popiel_c', 4, 5), (-24, 'okno_c', 1.2, 1.2)):
        listwa(A(s) + (-3, 0, dz), w, h, m, (0, 0, 1))
    W.nowa('Kadłub', 'Krawędź grota')
    listwa(T + nt * .4 + (-1.2, 0, 0), 4.2, 3.4, 'zloto', nt, .6)
    listwa(D + nd * .4 + (-1.2, 0, 0), 4.2, 3.0, 'popiel', nd, .6)
    # dolna strona górnej blachy i górna strona dolnej, widoczne od tyłu
    for P, n in ((T, nt), (D, nd)):
        K1, K2 = Krzywa(P - n * 2.2 + (-1, 0, 0), s), Krzywa(P - n * 2.2 + (26, 0, 0), s)
        podklad(pas(K1, K2, 0, 1), 'popiel_c', 0, 60, 1, gr=1.2)


def zbuduj():
    def burta():
        poklad()
        kreska()
        obreb()
        skrzela()
        sciany()
        krawedz()
        spod()
        zadzior()
        czub()
        grodz()
    W.obie(burta)
    with W.srodek():
        przeslona()
