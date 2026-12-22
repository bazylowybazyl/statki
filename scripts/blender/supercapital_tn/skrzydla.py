"""Skrzydła dziobu: wypukły bark, pokrywy i wachlarz ostrzy skierowanych do przodu.

Linie opływu biegną bez przerwy: talia -> bark -> ostrze -> czub. Każde ostrze jest osobnym opancerzonym
klinem z ciemnym obrzeżem (okna, lampy), wewnętrzne leżą wyżej i zachodzą na zewnętrzne jak pióra.
Od spodu jest drugi, krótszy wachlarz, a między nimi ciemny rdzeń skrzydła.
"""
import math
from functools import lru_cache

import numpy as np

import warsztat as W
from galerie import galeria, hangar
from linie import P, PD, Q, QD, bark, bark_d
from osadzenie import chmura, osadz, wierzch
from powierzchnie import Krzywa, Ostrze, listwa, loft, luski, plat, plyta, podklad, poszycie, rama_na, rowno

N = 6                                   # ostrza główne w skrzydle
LOTKA = ((0, .50, 'piora_c'), (.50, .72, 'piora'), (.72, 1, 'kosc_c'))
POKRYWA = ((0, .52, 'piora'), (.52, 1, 'kosc_c'))


def kurs(S, v, u=.8):
    a = S.p(np.array(u + .02), np.array(v)) - S.p(np.array(u - .02), np.array(v))
    return math.degrees(math.atan2(a[1], a[0]))


@lru_cache
def ostrza():
    """Lista ostrzy głównych od wewnętrznego (0) do zewnętrznego (N - 1)."""
    dl = np.interp(np.arange(N) / (N - 1), [0, .2, .4, .6, .8, 1], [805, 742, 660, 566, 464, 356])
    wynik = []
    for i in range(N):
        s = i / (N - 1)
        v = .10 + .76 * s
        o = bark.p(np.array(.78), np.array(v))
        k = kurs(bark, v)
        g = 1 - .30 * s - .20 * s * s                       # skrajne pióra cieńsze: skrzydło ma tam mało miejsca
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.22, k * .72 + 1), (.55, 3 + 7 * s), (.82, 5 + 10 * s), (1, 9 + 15 * s)],
                   L=dl[i], szer=80 - 8 * s, wys=(13 * g, 9.5 * g, 13 * g), udzial=.38, czub=.46, ostrosc=1.55, nos=.42,
                   wejscie=.80 if i < N - 1 else .38)            # skrajne pióro wyrasta wąską nasadą spod krawędzi barku
        b, _ = osadz(bark, par, 13 - 5 * s, 1.06,
                     lambda te, z: [(max(.52, te + .22), 43 - 78 * s), (1, 4 - 34 * s)],
                     [(.55, 8 + 5 * s), (1, 3 + 6 * s)], 1 - .36 * s if i < N - 1 else .36)
        wynik.append(b)
    return wynik


def pokrywy(G):
    """Krótsze, szersze pióra przykrywające nasady ostrzy; leżą nad szczelinami między nimi."""
    wynik = []
    P_ = chmura(G)
    M = N - 1
    for i in range(M):
        s = i / (M - 1)
        v = .13 + .70 * s
        o = bark.p(np.array(.80), np.array(v))
        k = kurs(bark, v)
        g = 1 - .25 * s
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.4, k * .74 + 1), (1, 6 + 11 * s)],
                   L=np.interp(s, [0, .5, 1], [352, 296, 220]), szer=76 - 6 * s, wys=(10 * g, 5.5, 6), udzial=.42, czub=.36,
                   ostrosc=1.7, nos=.3)
        szkic = Ostrze(**par, z=[(0, 0), (1, 0)], prz=[(0, 0), (1, 0)])

        def dalej(te, z, szkic=szkic):
            w = []
            for t in (max(.72, te + .2), 1.0):
                p = szkic.os(np.array(t))
                w.append((t, wierzch(P_, p[0], p[1]) + float(szkic.ho(np.array(t))) - 1.0))
            return w
        b, _ = osadz(bark, par, 3.5, 1.07, dalej, [(.75, 13 + 9 * s), (1, 9 + 9 * s)], 1 - .12 * s)
        wynik.append(b)
    return wynik


def spodnie(G):
    """Dolny wachlarz: szersze i krótsze ostrza pod skrzydłem. Każde trzyma odstęp od spodu ostrzy górnych."""
    wynik = []
    M = 4
    P_ = chmura(G, ('dw', 'dz'))
    for i in range(M):
        s = i / (M - 1)
        v = .14 + .74 * s
        o = bark_d.p(np.array(.78), np.array(v))
        k = kurs(bark_d, v)
        g = 1 - .35 * s - .15 * s * s
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.25, k * .7 + 2), (.6, 4 + 8 * s), (1, 9 + 13 * s)],
                   L=np.interp(s, [0, .5, 1], [600, 470, 318]), szer=92 - 8 * s, wys=(8 * g, 8 * g, 14 * g), udzial=.38, czub=.46,
                   ostrosc=1.55, nos=.40, wejscie=.80 if i < M - 1 else .30)
        szkic = Ostrze(**par, z=[(0, 0), (1, 0)], prz=[(0, 0), (1, 0)])

        def dalej(te, z, szkic=szkic, s=s):
            w = []
            for t, z0 in ((max(.45, te + .18), -52 + 2 * s), (max(.65, te + .36), -50 + 2 * s), (1, -26 - 12 * s)):
                p, h = szkic.os(np.array(t)), float(szkic.ho(np.array(t)) + szkic.hg(np.array(t)))
                w.append((t, min(z0, wierzch(P_, p[0], p[1], 26, True) - h - 3)))
            return w
        b, _ = osadz(bark_d, par, 5 - 3 * s, 1.02, dalej, [(.45, -9 + 19 * s), (1, -3 + 10 * s)], 1 - .85 * s,
                     -59 + 8 * s if i > 1 else 0)
        wynik.append(b)
    return wynik


def zbuduj_ostrze(b, nr, rodzaj, t_nakl=.93, mat='kosc', ost=(.34, .52), spod=False, okucie=True, pasy=(), detal=1.0):
    W.nowa('Kadłub', f'{rodzaj} {nr + 1}')
    kraw = lambda u: 1 - .15 * np.clip((np.asarray(u, float) - ost[0]) / (ost[1] - ost[0]), 0, 1)
    widok = 'd' if spod else 'g'
    if W.POZIOM > 1:                                # z daleka: cztery połacie, ciemne boki, złota krawędź i czub
        for k in ('gw', 'gz', 'dw', 'dz'):
            S = b.polac(k)
            zl = okucie and k == widok + 'z'
            poszycie(S, (0, kraw if zl else 1), u=(0, t_nakl), mat=mat, pasy=pasy if k[0] == widok or W.POZIOM == 2 else ())
            if zl:
                plat(S, (ost[0] + .02, t_nakl), (kraw, 1), 'zloto', 2)
        for zewn in (True, False):
            plat(b.bok(zewn), (0, t_nakl), (0, 1), 'grafit', 0)
        b.czub(t_nakl, 'zloto', 1.6)
        return
    b.rdzen(0, t_nakl + .01, 3.6)
    for k in ('gw', 'gz', 'dw', 'dz'):
        S = b.polac(k)
        glowna = k[0] == widok
        wsp = dict(dl=(54, 104) if glowna else (80, 150), skos=.8, mat=mat, krok=15, h=(1.3, 2.2), brzeg_v=(0, 1),
                   szew=1.0, f=.35, pasy=pasy)
        if okucie and k == widok + 'z':
            poszycie(S, (0, kraw), u=(0, t_nakl), detal=.18 * detal, podklad_n=(40, 2), **wsp)
            # ostrzona krawędź: wąski mosiężny pas, który wychodzi z pancerza i biegnie do czuba
            W.nowa('Kadłub', f'Krawędź {rodzaj.lower()} {nr + 1}')
            u = np.linspace(ost[0] + .02, t_nakl, 6)
            for a, c in zip(u, u[1:]):
                plyta(S, a, c, kraw, 1, 1.9, .5, 1.2, 'zloto', .7, 14, (0, 0, 0, 1))
            W.nowa('Kadłub', f'{rodzaj} {nr + 1} odwrót')
        else:
            poszycie(S, (0, 1), u=(0, t_nakl), detal=.16 * detal if glowna else 0, podklad_n=(40, 2), **wsp)
    W.nowa('Kadłub', f'Czub {rodzaj.lower()} {nr + 1}')
    b.czub(t_nakl, 'zloto', 1.6)
    t = np.linspace(.0, t_nakl + .01, 60)
    if spod:
        listwa(b.dol(t) + b.G(t) * .4, 2.2, 2.9, 'zloto', -b.G(t))
    else:
        listwa(b.grz(t, -.4), 2.2, 2.9, 'zloto', b.G(t))


def obrzeze(b, nr, rodzaj, t0, t1, okna=True):
    """Ciemne obrzeże ostrza: żebra i okna wzdłuż krawędzi zewnętrznej i wewnętrznej."""
    if W.POZIOM > 1:
        return
    W.nowa('Systemy', f'Obrzeże {rodzaj.lower()} {nr + 1}')
    for zewn in (True, False):
        kr = lambda t: (b.zew(t, 0 * np.asarray(t), 3.6) if zewn else b.wew(t, 0 * np.asarray(t), 3.6))
        k = Krzywa(kr(np.linspace(t0, t1, 30)), np.linspace(t0, t1, 30))
        uu, pp, tt, krok = rowno(k, 11, t0, t1)
        for j, (u, p, t) in enumerate(zip(uu, pp, tt)):
            h = float(b.ho(np.array(u)))
            n = b.B(np.array(u)) * (1 if zewn else -1)
            with W.uklad(rama_na(p, t, n)):
                W.pud(0, 0, -1, 1.9, 1.6, 2 * h - 1.4, 'tytan', .2)
                if okna and h > 3.2 and W.los.random() < .62:
                    W.pud(krok / 2, 0, -1, .8, 4.6, min(2.6, h * .7), W.los.choice(('okno', 'okno', 'okno_c')), 0)


def zbuduj_bark():
    W.nowa('Kadłub', 'Bark')
    M = N - 1
    rz = [0] + [.13 + .70 * (i + .5) / (M - 1) for i in range(M - 1)] + [1]
    poszycie(bark, rz, dl=(64, 128), skos=.45, mat='kosc', detal=.60, h=(1.6, 2.6), gr=7, brzeg_u=(1, 0))
    # przednia krawędź barku: każdy rząd kończy się własnym grotem nad pokrywami
    luski(bark, rz, .115)
    W.nowa('Kadłub', 'Bark spód')
    rd = [0, .30, .58, .82, 1]
    poszycie(bark_d, rd, dl=(70, 140), skos=.45, mat='kosc', detal=.55, gr=6, brzeg_u=(1, 0))
    luski(bark_d, rd, [.12, .115, .10, .08])
    # krawędź spływu: maszynownia, hangar, okna
    W.nowa('Systemy', 'Krawędź spływu')
    lam = 'lampa_z' if W._strona[-1] < 0 else 'lampa_c'
    galeria(Q, QD, .05, .33, dl=27, gl=9, lampa=lam)
    galeria(Q, QD, .72, .99, dl=24, gl=8, lampa=lam)
    W.nowa('Systemy', 'Hangar')
    hangar(Q, QD, .345, .705)
    W.nowa('Kadłub', 'Listwa barku')
    t = np.linspace(.02, .99, 60)
    _, n, _, _ = bark.ramka(t, np.full(60, .985))
    listwa(bark.p(t, np.full(60, .985)) + n * 1.6, 4, 2.4, 'zloto', n)


def rdzen_skrzydla():
    """Ciemny rdzeń między górnym a dolnym wachlarzem, zwężany ku przodowi."""
    W.nowa('Systemy', 'Rdzeń skrzydła')
    m = 4 if W.POZIOM > 1 else 9
    v = np.linspace(.06, .90, m)

    def przekroj(u):
        a, b = bark.p(np.full(m, u), v), bark_d.p(np.full(m, u), v)
        d = b - a
        g = np.linalg.norm(d, axis=-1, keepdims=True)
        d = d / g
        return np.concatenate([a + d * np.minimum(38, .45 * g), (b - d * np.minimum(24, .40 * g))[::-1]])
    Q_ = [przekroj(u) for u in np.linspace(.74, .97, 5)]
    baza = Q_[-1]
    c = baza.mean(0)
    k = np.array([math.cos(math.radians(9)), math.sin(math.radians(9)), 0])
    for d in np.linspace(40, 330, 8):
        w = d / 330
        s = np.array([1 - .3 * w, 1 - .55 * w, 1 - .78 * w])
        Q_.append(c + (baza - c) * s + k * d + np.array([0, 0, -10 * w]))
    loft(np.array(Q_), 'grafit', False)


def sciana_kanalu(G, D):
    """Wewnętrzny bok skrzydła od strony głowy: maszynownia między górnym a dolnym ostrzem."""
    g, d = G[0], D[0]
    t = np.linspace(.12, .60, 40)
    a = g.wew(t, -g.ho(t) - 1, 6.0)
    x = a[:, 0]
    td = np.linspace(0, .95, 120)
    b = d.wew(td, d.ho(td) + 1, 6.0)
    b = np.stack([np.interp(x, b[:, 0], b[:, j]) for j in range(3)], axis=1)
    W.nowa('Systemy', 'Ściana kanału')
    galeria(Krzywa(a, t), Krzywa(b, t), .14, .585, zewn=(0, -1, 0), dl=30, gl=8, typy=['rury', 'okna', 'sprzet', 'okna', 'zebra'])


def zbuduj():
    G = ostrza()
    C, D = pokrywy(G), spodnie(G)

    def strona():
        for i, b in enumerate(G):
            zbuduj_ostrze(b, i, 'Ostrze', mat='piora', pasy=LOTKA)
            obrzeze(b, i, 'Ostrze', .20, .93)
        for i, b in enumerate(C):
            zbuduj_ostrze(b, i, 'Pokrywa', .90, 'piora', (.3, .5), pasy=POKRYWA, detal=1.0 if i < 3 else 0)
            obrzeze(b, i, 'Pokrywa', .25, .86, False)
        for i, b in enumerate(D):
            zbuduj_ostrze(b, i, 'Ostrze dolne', .93, 'piora', (.34, .52), True, pasy=LOTKA)
            obrzeze(b, i, 'Ostrze dolne', .30, .93)
        zbuduj_bark()
        rdzen_skrzydla()
        sciana_kanalu(G, D)
    W.obie(strona)
