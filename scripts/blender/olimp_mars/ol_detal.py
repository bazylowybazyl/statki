"""Lakier i znaki: czerwone podwójne pasy w poprzek ramion, gondol i cytadeli, numer okrętu, galerie okien na burtach, światła pozycyjne."""
from pathlib import Path

import bpy
import numpy as np

import warsztat as W
from ol_blotnik import TAFLA_D, WR, WREGI, bark, gora
from ol_dno import dol
from ol_gondole import OBRECZE, S as GON
from ol_warsztat import DOL, jedn, lampki, maluj, na, okna, plyta, rama_na

NUMER = 'M-01'
OKNA_BURT = [(bark, 171, .80, 150), (bark, 393, .80, 150), (bark, 615, .80, 150), (bark, 1054, .80, 130), (bark, 1860, .80, 130), (bark, 2220, .80, 120), (dol, 1240 - 420, .20, 150),
             (dol, 320, .20, 150), (dol, 1240 - 60 - 60, .20, 90), (GON[2], .600, .26, 116), (GON[4], .456, .24, 150), (GON[4], .840, .24, 150)]
LAMPY = [(bark, 2480, .5), (GON[2], .56, .9), (GON[2], .95, .5)]
NUMER_BURTA = (GON[2], .245, .50)
NUMER_POKLADU = (gora, 196.0, .20)                           # wielki numer na gładkiej tafli obok kanału, widać go z góry


def _zajmij(S, u, v, r):
    """Pod galeriami, lampami i numerem nie ma klap ani krat."""
    p = S.p(np.array(float(u)), np.array(float(v)))
    (DOL if S in (dol, GON[4]) else W.ZAJETE).append((float(p[0]), abs(float(p[1])), r))


for _S, _u, _v, _dl in OKNA_BURT:
    for _k in (-.4, 0, .4):
        _zajmij(_S, _u + _k * _dl / float(np.linalg.norm(_S.ramka(np.array(float(_u)), np.array(_v))[2])), _v, 34)
for _q in LAMPY:
    _zajmij(*_q, 30)
_zajmij(*NUMER_BURTA, 110)
_zajmij(*NUMER_POKLADU, 200)
W.ZAJETE.append((-1250.0, 190.0, 95))                        # numer na boku cytadeli


def litery(tekst, wys, gr=1.2):
    """Siatka napisu wyśrodkowana w (0, 0), wersaliki wysokie na `wys`, grubość 2 gr."""
    c = bpy.data.curves.new('napis', 'FONT')
    f = Path('C:/Windows/Fonts/bahnschrift.ttf')
    if f.exists():
        c.font = bpy.data.fonts.load(str(f), check_existing=True)
    c.body, c.size, c.extrude = tekst, wys * 1.4, gr
    c.align_x, c.align_y, c.resolution_u, c.space_character = 'CENTER', 'CENTER', 2, 1.12
    o = bpy.data.objects.new('napis', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V = np.array([v.co for v in me.vertices])
    V[:, :2] -= .5 * (V[:, :2].min(0) + V[:, :2].max(0))
    F = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(c)
    bpy.data.meshes.remove(me)
    return V, F


def napis(M, wys):
    """Numer okrętu z dwiema czerwonymi kreskami. Układ M: x w prawo czytającego, y w górę, z na zewnątrz."""
    V, F = litery(NUMER, wys)
    sz = float(np.ptp(V[:, 0]))
    k = wys * .30                                            # pochylenie kresek
    with W.uklad(M):
        W.emituj(V + (-wys * .42, 0, 0), F, 'grafit')
        for i in range(2):
            x = sz / 2 + wys * (.02 + .34 * i)
            W.gran([(x - k / 2, -wys / 2), (x - k / 2 + wys * .20, -wys / 2), (x + k / 2 + wys * .20, wys / 2), (x + k / 2, wys / 2)], -1.2, 1.2, 'czerwien', 0)


def numer(nr, S, u, v, wys, h):
    """Numer na gładkiej tablicy, czytelny z własnej burty: na lewej biegnie ku rufie, na prawej ku dziobowi."""
    def tablica():
        _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
        a, b = wys * 2.1 / float(np.linalg.norm(du)), wys * .78 / float(np.linalg.norm(dv))
        W.nowa('Kadłub', f'Tablica numeru {nr}')
        plyta(S, u - a, u + a, v - b, v + b, h - 2, 1.4, 6, 'szary_j', 0, 40, (1, 1, 1, 1))
    W.obie(tablica)
    for s in (1, -1):
        W.nowa('Detal', f'Numer okrętu {nr}' + (' L' if s > 0 else ' P'))
        p, n, _, dv = S.ramka(np.array(float(u)), np.array(float(v)))
        n, g = n * (1, s, 1), jedn(-dv if dv[2] < 0 else dv) * (1, s, 1)
        x = np.cross(g, n)
        napis(rama_na(p * (1, s, 1) + n * h, x, n), wys)


def galeria_okien(S, u, v, dl):
    """Wypukła galeria mieszkalna na pancerzu: dwa rzędy okien zwykłej wielkości w ciemnym pasie."""
    _, _, du, dv = S.ramka(np.array(float(u)), np.array(float(v)))
    a, b = dl / 2 / float(np.linalg.norm(du)), 1 / float(np.linalg.norm(dv))
    if any(abs(u - w) < a + r for w, r in ([(w, WR) for w in WREGI] if S in (bark, dol) else [(w, .026) for w in OBRECZE])):
        raise ValueError(f'galeria okien {u} wchodzi na wręgę')
    plyta(S, u - a, u + a, v - 15 * b, v + 15 * b, 12.5, 1.6, 6, 'pancerz', 0, 40, (1, 1, 1, 1))
    if W.POZIOM > 2:
        return
    e = 6 / float(np.linalg.norm(du))
    plyta(S, u - a + e, u + a - e, v - 9.5 * b, v + 9.5 * b, 13, .1, 0, 'szklo', 0, 40, (1, 1, 1, 1))
    okna(S, (u - a + 2 * e, u + a - 2 * e), (v - 4.4 * b, v + 4.4 * b), 6.4, 3.1, 2.5, .74, 13.4)


def lampa(M, mat, a=20.0):
    with W.uklad(M):
        W.pud(0, 0, -3, 4, a + 8, 13, 'grafit', 1, 3)
        W.pud(0, 0, 3.6, 7.6, a, 7, mat, .8, 1.4)


def zbuduj():
    def strona():
        for i, q in enumerate(OKNA_BURT):
            W.nowa('Kadłub', f'Galeria okien {i + 1}')
            galeria_okien(*q)
        if W.POZIOM > 1:
            return
        W.nowa('Detal', 'Światła pozycyjne')
        for S, u, v in LAMPY:
            lampa(na(S, u, v, 8), 'led')
        for x in (2330, 1750, 1170, -40, -640, -1700):
            lampki(na(gora, x, .93, 5), 3, 'bialy')
    W.obie(strona)
    if W.POZIOM < 2:
        from ol_cytadela import PLASZCZ_D, PLASZCZ_G, Z2, Z3, pole
        with W.srodek():
            numer(1, *NUMER_BURTA, 58, 17)
            numer(3, *NUMER_POKLADU, 104, TAFLA_D + 5)
            A, B, C, D = (*PLASZCZ_D[2], Z2 + 13), (*PLASZCZ_D[3], Z2 + 13), (*PLASZCZ_G[3], Z3), (*PLASZCZ_G[2], Z3)
            numer(2, pole(A, B, C, D, (0, 1, .5)), .56, .50, 46, 12)
    # przez ramiona dziobu: szeroki i wąski, dalej od osi cofnięte ku rufie
    maluj(((2290, 2470), (2510, 2560)), .42, ('Kadłub',), lambda p: p[:, 0] > 1700)
    maluj(((-1240, -1110), (-1075, -1035)), .42, ('Kadłub',), lambda p: (np.abs(p[:, 1]) > 440) & (p[:, 0] < -1000))
    maluj(((-840, -790), (-774, -756)), .30, ('Nadbudówka',), lambda p: (p[:, 2] > 390) & (p[:, 2] < 512))
