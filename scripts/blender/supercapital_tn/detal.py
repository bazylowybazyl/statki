"""Znaki i światła: wypukłe napisy TERRA NOVA, orzeł Terra Novy, lampy pozycyjne, anteny."""
import math

import bpy
import numpy as np

import warsztat as W
from linie import BARK, GRZBIET, P2, XK, biodro
from powierzchnie import Pow, emituj_np, jedn, pas, plyta, rama_na


def litery(tekst, wys, gr=1.0, szer=1.22):
    """Siatka napisu wyśrodkowana w (0, 0), wysokość wersalików = wys, grubość od 0 do 2 gr."""
    c = bpy.data.curves.new('napis', 'FONT')
    c.body, c.size, c.extrude, c.offset = tekst, wys * 1.42, gr, wys * .012
    c.align_x, c.align_y, c.resolution_u, c.space_character = 'CENTER', 'CENTER', 3, 1.14
    o = bpy.data.objects.new('napis', c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V = np.array([v.co for v in me.vertices]) * (szer, 1, 1) + (0, 0, gr)
    V[:, 1] -= .5 * (V[:, 1].min() + V[:, 1].max())
    V[:, 0] -= .5 * (V[:, 0].min() + V[:, 0].max())
    F = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(c)
    bpy.data.meshes.remove(me)
    return V, F


def _bryla(p, gr):
    """Wielokąt (przeciwnie do zegara) wyciągnięty od 0 do gr."""
    n = len(p)
    V = [(x, y, 0) for x, y in p] + [(x, y, gr) for x, y in p]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return V, F


def orzel(wys, gr=2.0):
    """Godło Terra Novy: sześć par piór, trzon, romb głowy i ogon. Jednostki rysunku jak w teksturze Bellatora (700 px)."""
    W_ = []
    dodaj = lambda *p: W_.append([(x, y) for x, y in p])
    # pióra prawe: (nasada góra, nasada dół, koniec dół, koniec skos, koniec góra); lewe z odbicia
    for g, d, e1, e2, e3, ciecie in (
            ((390, 216), (390, 250), (636, 137), (655, 126), (646, 104), 501), ((390, 264), (390, 297), (607, 219), (625, 209), (616, 187), 506),
            ((390, 311), (390, 343), (577, 295), (592, 285), (584, 263), 511), ((390, 357), (390, 389), (541, 368), (555, 354), (547, 333), 515),
            ((390, 403), (390, 435), (505, 427), (517, 415), (509, 395), None), ((390, 450), (390, 482), (461, 483), (476, 471), (469, 451), None)):
        p = [g, d, e1, e2, e3]
        if ciecie:
            k = lambda a, b, x: (x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
            dodaj(g, d, k(d, e1, ciecie - 3), k(g, e3, ciecie - 5))
            dodaj(k(g, e3, ciecie + 4), k(d, e1, ciecie + 6), e1, e2, e3)
        else:
            dodaj(*p)
    dodaj((399, 517), (378, 517), (374, 595), (393, 595), (398, 612), (421, 612), (427, 624), (455, 624))
    n = len(W_)
    for q in W_[:n]:
        W_.append([(700 - x, y) for x, y in q])
    for x0, x1, y0, y1 in ((327, 373, 111, 280), (327, 373, 297, 462), (327, 373, 479, 588)):
        dodaj((x0, y0), (x0, y1), (x1, y1), (x1, y0))
    dodaj((350, 35), (318, 74), (350, 102), (382, 74))
    dodaj((327, 598), (350, 665), (373, 598))
    s = wys / 630.0
    V, F = [], []
    for q in W_:
        q = [((x - 350) * s, (350 - y) * s) for x, y in q]
        if W.pole(q) < 0:
            q = q[::-1]
        v, f = _bryla(q, gr)
        F += [tuple(len(V) + i for i in t) for t in f]
        V += v
    return np.array(V, float), F


def naloz_wzdluz(S, V, F, u0, v0, ku, kv, h, mat):
    """Kładzie napis wzdłuż linii v = v0: x rysunku to droga po tej linii (znak ku), y w poprzek (znak kv)."""
    u = np.linspace(u0 - .3, u0 + .3, 400)
    P = S.p(u, np.full(400, v0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s -= np.interp(u0, u, s)
    uu = np.interp(V[:, 0] * ku, s, u)
    _, _, _, dv = S.ramka(uu, np.full(len(uu), v0))
    vv = v0 + kv * V[:, 1] / np.linalg.norm(dv, axis=1)
    p, n, a, b = S.ramka(uu, vv)
    zgodnie = np.einsum('ij,ij->i', np.cross(a * ku, b * kv), n).mean() > 0
    emituj_np(p + n * (h + V[:, 2])[:, None], F if zgodnie else [tuple(reversed(f)) for f in F], mat, False)


def odbij(S):
    return Pow(lambda u, v: S.f(u, v) * np.array([1.0, -1.0, 1.0]), -S.znak, S.u, S.v)


NAPIS = (.525, .845)                      # (u, v) środka napisu na biodrze
for _t in (-70, 0, 70):
    _p = biodro.p(np.array(NAPIS[0]), np.array(NAPIS[1]))
    W.ZAJETE.append((float(_p[0]) + _t, float(_p[1]), 44))
ORZEL = -199.0                          # x środka godła na masce przed reaktorem


def naloz_na_poklad(V, F, x0, h, mat):
    """Kładzie rysunek na osi okrętu: góra rysunku ku dziobowi, wysokość z linii pokładu."""
    x, y = x0 + V[:, 1], -V[:, 0]
    S = pas(GRZBIET, BARK, 5, 1, XK)
    p = S.p(x, np.abs(y) / BARK(x)[:, 1])
    emituj_np(np.c_[x, y, p[:, 2] + h + V[:, 2]], F, mat, False)


def tablica(S, u, v, dl, wys, h):
    """Gładka płyta pod napis: żaden szew poszycia nie przecina liter. Końce ukośne jak pióra, wokół ciemna szczelina."""
    _, _, du, dv = S.ramka(np.array(u), np.array(v))
    lu, lv = float(np.linalg.norm(du)), float(np.linalg.norm(dv))
    for z, hh, m in ((1.3, h - .7, 'szew'), (0, h, 'kosc_j')):
        a, b, k = (dl / 2 + z) / lu, (wys / 2 + z) / lv, .55 * wys / lu
        plyta(S, lambda t: u - a - k * (t - .5), lambda t: u + a - k * (t - .5), v - b, v + b, hh, .4, 3, m, 0, 9, (1, 1, 1, 1))


def zbuduj():
    if W.POZIOM > 1:                                # napisy, godło i lampy są z daleka mniejsze od piksela
        return
    from nadbudowka import pietra, pletwa
    from skrzydla import ostrza
    import biodra
    T = litery('TERRA NOVA', 15.5)
    for s in (1, -1):
        dop = ' L' if s > 0 else ' P'
        S = biodro if s > 0 else odbij(biodro)
        with W.srodek():
            W.nowa('Detal', 'Napis TERRA NOVA' + dop)
            tablica(S, *NAPIS, float(np.ptp(T[0][:, 0])) + 22, 25, 3.3)
            naloz_wzdluz(S, *T, *NAPIS, s, -1, 2.9, 'pas')          # czytelny z własnej burty

    def lampa(p, t, n, mat, a=6.0):
        with W.uklad(rama_na(p, t, n)):
            W.pud(0, 0, -1.2, 1.3, a + 2.2, 3.6, 'grafit', .3, .8)
            W.pud(0, 0, 1.2, 2.4, a, 2.0, mat, .3, .4)

    def strona():
        W.nowa('Detal', 'Lampy pozycyjne')
        for b, tt in ((ostrza()[-1], (.62, .88)), (ostrza()[0], (.90,)), (biodra.ogon()[1][1], (.70,))):
            for t in tt:
                q = np.array(t)
                lampa(b.zew(q, 0 * q), b.os.d(q), b.B(q), 'lampa_c')
        for t in (.25, .55, .80):
            q = np.array(t)
            lampa(P2(q) + (0, 1.5, 1.2), P2.d(q), (0, 0, 1), 'swiatlo', 4)
    W.obie(strona)
    with W.srodek():
        W.nowa('Detal', 'Orzeł Terra Novy')
        naloz_na_poklad(*orzel(58, 1.6), ORZEL, 2.6, 'pas')
        W.nowa('Detal', 'Światła i anteny')
        W.pud(-783, 0, 219, 223.5, 6, 2.6, 'lampa_c', .4)
        p1, p2, p3 = pietra()
        for x, y, h, r in ((-520, 7, 30, .8), (-520, -7, 24, .8), (-538, 0, 17, 1.0)):
            z = float(p3.z_dachu(x)) - 1
            W.walec((x, y, z), (x - h * .35, y * 1.25, z + h), r, 'stal', 8, r * .35)
            W.obrot((x, y, z), (0, 0, 1), [(0, 2.2), (1.6, 1.6)], 'grafit', 10)
