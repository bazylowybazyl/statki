"""Osprzęt jachtu: nazwa, miedziana linia wzdłuż burt, światła pozycyjne, dysze manewrowe i sześć małych działek obrony punktowej."""

import numpy as np

import linie as L
import warsztat as W
from bron import obrona, podstawa_op
from mathutils import Matrix
from osprzet import BB, BLB, WB, na_x
from plyty import Miejsce, lampki, manewrowe, napis, panel, wlaz
from powierzchnie import listwa
from powloki import lampa, odsuniety
from warsztat import nowa, obie

NAZWA = 'STELLA NOVA'


def nazwa():
    nowa('detal', 'Nazwa')
    napis(na_x(BB, -440, .46), NAZWA, 25.0, 'miedz_p', -.4, .35, .20, 1.16)
    napis(Miejsce(BLB, 300, .46), NAZWA, 13.0, 'miedz_p', -.4, .30, .20, 1.16)


def linia_miedzi():
    """Cienka polerowana kreska podkreśla linię od nosa po dysze."""
    nowa('detal', 'Linia miedziana')
    for S, u0, u1, v in ((L.S_BL_BOK, -66, 800, .90), (L.S_B_BOK, .165, .985, .085)):
        u = np.linspace(u0, u1, 170)
        P, N, _, _ = S.ramka(u, np.full(170, v))
        k = np.clip(np.minimum(u - u0, u1 - u) / (u1 - u0) * 9, .15, 1)
        listwa(P, 1.9 * k, .5, 'miedz_p', N, .12, 1.8)


def swiatla():
    """Światła pozycyjne na burtach, białe na rufie i na dziobie."""
    nowa('detal', 'Światła pozycyjne')
    lam = lampa()
    for S, u, v, a, b in ((odsuniety(L.S_B_BOK, 2.1), .60, .150, 26, 4.2), (odsuniety(L.S_BL_BOK, 2.0), 700, .40, 18, 3.4)):
        m = Miejsce(S, u, v, 0, 1 if S.u[1] > 2 else -1)
        with W.uklad(m.macierz(0, 0, -.6)):
            W.pud(0, 0, 0, 1.6, a, b, 'grafit', .3, 1.2)
            W.pud(0, 0, 1.2, 2.0, a - 3, b - 1.8, lam, .1, .6)
    for u, v in ((.985, .30), (.985, .52), (.985, .74)):
        with W.uklad(Miejsce(odsuniety(L.S_B_BOK, 2.1), u, v, 0, -1).macierz(0, 0, -.3)):
            W.pud(0, 0, 0, 1.0, 5.0, 2.4, 'swiatlo', .1)


def drobne():
    """Kilka włazów i dysz manewrowych; reszta poszycia zostaje gładka."""
    nowa('detal', 'Osprzęt burt')
    manewrowe(Miejsce(BLB, 676, .52))
    manewrowe(na_x(BB, -716, .50))
    manewrowe(na_x(BB, -120, .55))
    wlaz(na_x(BB, -640, .70), 24, 17, skos=.15)
    wlaz(Miejsce(BLB, 60, .45), 20, 14, 'kosc', skos=.8)
    panel(na_x(BB, -262, .78), 34, 16, 'kosc_j', .2, zamki=1)
    lampki(na_x(BB, -606, .86), 4)
    lampki(Miejsce(BLB, 592, .50), 3)


def dzialka():
    """Po trzy małe działka na burtę: tyle, żeby statek z pasażerami nie był bezbronny. Dziobowe siedzą pod spodem, z dala od ogrodów i basenu."""
    for i, (S, u, v) in enumerate(((WB, 430.0, .42), (odsuniety(L.S_B_GORA, 1.6), .958, .24), (WB, -150.0, .55))):
        m = Miejsce(S, u, v, 0, 1 if S.u[1] > 2 else -1)
        M = m.macierz(0, 0, 2.4) @ Matrix.Scale(.82, 4)
        podstawa_op(f'Podstawa obrony {i + 1}', M)
        obrona(f'Obrona punktowa {i + 1}', M, .30)


def zbuduj():
    for f in (nazwa, linia_miedzi, swiatla, drobne, dzialka):
        obie(f)
