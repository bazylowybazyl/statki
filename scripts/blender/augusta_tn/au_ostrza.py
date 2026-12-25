"""Geometria wachlarza dziobu: ostrza główne, krótsze pokrywy nad nimi i dolny wachlarz. Kształt wyrasta spod barku jak u Aquili, ale ostrza są
szersze i jest ich mniej: na tej skali mają się czytać jak pancerne dzioby, nie jak pióra."""
import math
from functools import lru_cache

import numpy as np

import warsztat as W
from au_linie import bark, bark_d
from au_warsztat import BL, okna
from galerie import galeria
from osadzenie import chmura, osadz, wierzch
from powierzchnie import Krzywa, Ostrze, listwa, loft, plyta, poszycie, rama_na, rowno
from warsztat import los

N = 5


def kurs(S, v, u=.8):
    a = S.p(np.array(u + .02), np.array(v)) - S.p(np.array(u - .02), np.array(v))
    return math.degrees(math.atan2(a[1], a[0]))


@lru_cache
def gorne():
    """Ostrza główne od wewnętrznego (0) do zewnętrznego (N - 1)."""
    dl = np.interp(np.arange(N) / (N - 1), [0, .25, .5, .75, 1], [1840, 1660, 1400, 1090, 800])
    w = []
    for i in range(N):
        s = i / (N - 1)
        v = .10 + .76 * s
        o = bark.p(np.array(.78), np.array(v))
        k = kurs(bark, v)
        g = 1 - .30 * s - .18 * s * s
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.20, k * .66 + 1), (.50, 2 + 6 * s), (.80, 2 + 9 * s), (1, 4 + 12 * s)],
                   L=dl[i], szer=286 - 34 * s, wys=(42 * g, 27 * g, 40 * g), udzial=.38, czub=.46, ostrosc=1.6, nos=.40, wejscie=.80 if i < N - 1 else .42)
        b, _ = osadz(bark, par, 36 - 14 * s, 1.06, lambda te, z: [(max(.52, te + .22), 122 - 220 * s), (1, 4 - 104 * s)],
                     [(.55, 8 + 5 * s), (1, 3 + 6 * s)], 1 - .36 * s if i < N - 1 else .36)
        w.append(b)
    return w


@lru_cache
def pokrywy():
    w, P_, M = [], chmura(gorne()), N - 1
    for i in range(M):
        s = i / (M - 1)
        v = .14 + .68 * s
        o = bark.p(np.array(.80), np.array(v))
        k = kurs(bark, v)
        g = 1 - .25 * s
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.4, k * .70 + 1), (1, 4 + 10 * s)], L=np.interp(s, [0, .5, 1], [850, 700, 520]), szer=262 - 26 * s,
                   wys=(32 * g, 16, 18), udzial=.42, czub=.36, ostrosc=1.7, nos=.3)
        szkic = Ostrze(**par, z=[(0, 0), (1, 0)], prz=[(0, 0), (1, 0)])

        def dalej(te, z, szkic=szkic):
            q = []
            for t in (max(.72, te + .2), 1.0):
                p = szkic.os(np.array(t))
                q.append((t, wierzch(P_, p[0], p[1], 26) + float(szkic.ho(np.array(t))) - 3.0))
            return q
        b, _ = osadz(bark, par, 11, 1.07, dalej, [(.75, 13 + 9 * s), (1, 9 + 9 * s)], 1 - .12 * s)
        w.append(b)
    return w


@lru_cache
def dolne():
    w, P_, M = [], chmura(gorne(), ('dw', 'dz')), 4
    for i in range(M):
        s = i / (M - 1)
        v = .14 + .74 * s
        o = bark_d.p(np.array(.78), np.array(v))
        k = kurs(bark_d, v)
        g = 1 - .35 * s - .15 * s * s
        par = dict(o=(o[0], o[1]), kurs=[(0, k), (.25, k * .66 + 2), (.6, 3 + 8 * s), (1, 5 + 11 * s)], L=np.interp(s, [0, .5, 1], [1400, 1090, 740]),
                   szer=300 - 34 * s, wys=(26 * g, 24 * g, 44 * g), udzial=.38, czub=.46, ostrosc=1.6, nos=.40, wejscie=.80 if i < M - 1 else .34)
        szkic = Ostrze(**par, z=[(0, 0), (1, 0)], prz=[(0, 0), (1, 0)])

        def dalej(te, z, szkic=szkic, s=s):
            q = []
            for t, z0 in ((max(.45, te + .18), -150 + 6 * s), (max(.65, te + .36), -146 + 6 * s), (1, -84 - 34 * s)):
                p, h = szkic.os(np.array(t)), float(szkic.ho(np.array(t)) + szkic.hg(np.array(t)))
                q.append((t, min(z0, wierzch(P_, p[0], p[1], 80, True) - h - 9)))
            return q
        b, _ = osadz(bark_d, par, 15 - 9 * s, 1.02, dalej, [(.45, -9 + 19 * s), (1, -3 + 10 * s)], 1 - .85 * s, -170 + 22 * s if i > 1 else 0)
        w.append(b)
    return w


# ---------------------------------------------------------------- budowa
LOTKA = ((0, .50, 'piora_c'), (.50, .74, 'piora'), (.74, 1, 'kosc_c'))
POKRYWA = ((0, .52, 'piora'), (.52, 1, 'kosc_c'))


def zbuduj_ostrze(b, nr, rodzaj, t_nakl=.94, mat='piora', ost=(.34, .52), spod=False, okucie=True, pasy=(), detal=1.0):
    """Ostrze dużego okrętu: cztery połacie z płyt, mosiężna krawędź natarcia, grzbiet i czub, w ciemnym obrzeżu kilka pięter okien."""
    W.nowa('Kadłub', f'{rodzaj} {nr + 1}')
    kraw = lambda u: 1 - .12 * np.clip((np.asarray(u, float) - ost[0]) / (ost[1] - ost[0]), 0, 1)
    widok = 'd' if spod else 'g'
    b.rdzen(0, t_nakl + .01, 9)
    for k in ('gw', 'gz', 'dw', 'dz'):
        S = b.polac(k)
        glowna = k[0] == widok
        wsp = {**BL, 'dl': (120, 240) if glowna else (200, 360), 'skos': .8, 'mat': mat, 'h': (2.6, 4.4), 'brzeg_v': (0, 1), 'pasy': pasy}
        zl = okucie and k == widok + 'z'
        rz = (0, .5, kraw if zl else 1) if glowna else (0, 1)
        poszycie(S, rz, u=(0, t_nakl), detal=.30 * detal if glowna else 0, podklad_n=(50, 3), **wsp)
        if zl:
            W.nowa('Kadłub', f'Krawędź {rodzaj.lower()} {nr + 1}')
            u = np.linspace(ost[0] + .02, t_nakl, 7)
            for a, c in zip(u, u[1:]):
                plyta(S, a, c, kraw, 1, 4.2, 1.0, 3, 'zloto', 1.4, 34, (0, 0, 0, 1))
            W.nowa('Kadłub', f'{rodzaj} {nr + 1} odwrót')
    W.nowa('Kadłub', f'Czub {rodzaj.lower()} {nr + 1}')
    b.czub(t_nakl, 'zloto', 4)
    t = np.linspace(.0, t_nakl + .01, 80)
    if spod:
        listwa(b.dol(t) + b.G(t), 5.6, 7, 'zloto', -b.G(t), .8)
    else:
        listwa(b.grz(t, -1), 5.6, 7, 'zloto', b.G(t), .8)


def obrzeze(b, nr, rodzaj, t0, t1, gest=.62):
    """Boki ostrza: wręgi co kilkanaście metrów i piętra okien, tyle ile się mieści."""
    if W.POZIOM > 1:
        return
    W.nowa('Systemy', f'Obrzeże {rodzaj.lower()} {nr + 1}')
    for zewn in (True, False):
        S = b.bok(zewn)
        k = Krzywa(S.p(np.linspace(t0, t1, 40), np.full(40, .5)), np.linspace(t0, t1, 40))
        uu, pp, tt, krok = rowno(k, 34, t0, t1)
        for u, p, t in zip(uu, pp, tt):
            h = float(b.ho(np.array(u)))
            with W.uklad(rama_na(p, t, b.B(np.array(u)) * (1 if zewn else -1))):
                W.pud(0, 0, -6, 2.4, 3.4, 2 * h - 3, 'tytan', .5)
        for a, c in zip(np.linspace(t0, t1, 9), np.linspace(t0, t1, 9)[1:]):
            h = float(b.ho(np.array(.5 * (a + c))))
            n = int((2 * h - 6) / 8)
            if n > 0:
                okna(S, (a, c), np.linspace(.5 - (n - 1) * 4 / (2 * h), .5 + (n - 1) * 4 / (2 * h), n), 9, 3, 2.4, gest, .5)


def pokladowka(b, nr, rodzaj, t0=.16, t1=.80):
    """Drobna zabudowa wzdłuż grzbietu ostrza: nadbudówki czujników i światła krawędziowe."""
    if W.POZIOM > 1:
        return
    W.nowa('Kadłub', f'Zabudowa {rodzaj.lower()} {nr + 1}')
    S = b.polac('gz')
    for u in np.arange(t0, t1, .055):
        if los.random() < .45:
            continue
        with W.uklad(S.macierz(float(u), .30, 4)):
            a, c, h = los.uniform(22, 46), los.uniform(12, 20), los.uniform(5, 10)
            W.pud(0, 0, -1, h, a, c, los.choice(('piora', 'popiel', 'kosc_c')), 1, 4, 0, 1.5)
            W.pud(a * .1, 0, h - .5, h + 2.4, a * .5, c * .5, 'tytan', .5, 1.4)
    okna(S, (t0, t1), (.90,), 46, 5, 3, .9, 5, 0, False)


def rdzen():
    """Ciemny rdzeń między górnym a dolnym wachlarzem, zwężany ku przodowi."""
    W.nowa('Systemy', 'Rdzeń wachlarza')
    v = np.linspace(.06, .90, 9)

    def przekroj(u):
        a, b = bark.p(np.full(9, u), v), bark_d.p(np.full(9, u), v)
        d = b - a
        g = np.linalg.norm(d, axis=-1, keepdims=True)
        d = d / g
        return np.concatenate([a + d * np.minimum(112, .45 * g), (b - d * np.minimum(70, .40 * g))[::-1]])
    Q_ = [przekroj(u) for u in np.linspace(.74, .97, 5)]
    baza = Q_[-1]
    c = baza.mean(0)
    k = np.array([math.cos(math.radians(6)), math.sin(math.radians(6)), 0])
    for d in np.linspace(100, 860, 8):
        w = d / 860
        Q_.append(c + (baza - c) * np.array([1 - .3 * w, 1 - .55 * w, 1 - .78 * w]) + k * d + np.array([0, 0, -26 * w]))
    loft(np.array(Q_), 'grafit', False)


def sciana_kanalu(g, d):
    """Bok wachlarza od strony lancy: maszynownia między górnym a dolnym ostrzem."""
    t = np.linspace(.10, .62, 50)
    a = g.wew(t, -g.ho(t) - 3, 18.0)
    td = np.linspace(0, .95, 160)
    b = d.wew(td, d.ho(td) + 3, 18.0)
    b = np.stack([np.interp(a[:, 0], b[:, 0], b[:, j]) for j in range(3)], axis=1)
    W.nowa('Systemy', 'Ściana kanału')
    galeria(Krzywa(a, t), Krzywa(b, t), .12, .60, zewn=(0, -1, 0), dl=58, gl=22, typy=['rury', 'okna', 'sprzet', 'okna', 'zebra'])


def zbuduj():
    G, C, D = gorne(), pokrywy(), dolne()

    def strona():
        for i, b in enumerate(G):
            zbuduj_ostrze(b, i, 'Ostrze', pasy=LOTKA)
            obrzeze(b, i, 'Ostrze', .16, .93)
            pokladowka(b, i, 'Ostrze')
        for i, b in enumerate(C):
            zbuduj_ostrze(b, i, 'Pokrywa', .92, 'piora', (.3, .5), pasy=POKRYWA)
            obrzeze(b, i, 'Pokrywa', .25, .88, .5)
        for i, b in enumerate(D):
            zbuduj_ostrze(b, i, 'Ostrze dolne', .94, 'piora', (.34, .52), True, pasy=LOTKA)
            obrzeze(b, i, 'Ostrze dolne', .26, .93)
        rdzen()
        sciana_kanalu(G[0], D[0])
    W.obie(strona)
