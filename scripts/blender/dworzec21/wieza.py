# WIEŻA ZEGAROWA na styku pól ściany (co 1892 m): uskoki razem ze ścianą, przejazdy torów na trzech poziomach, dwie tarcze pod kątem 45°
# do kanału (czyta się je z obu kierunków lotu) i schodkowa korona z latarnią. Początek x = 0 na styku.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import gwiazda, kolumna, konsole, tyl
from wymiary import PER, W

K = W.kondygnacje; T = W.tyl
BLOKI = ((100.0, 1112.0, W.dno + 2, K[1].z + 14, 24.0), (91.0, 1192.0, K[1].z + 14, K[2].z + 14, 21.0), (84.0, 1268.0, K[2].z + 14, -986.0, 19.0))
ZEGAR = dict(z=W.wieza.zegarZ, r=74.0, d=0.0)
STO = dict(hw=112.0, g0=1262.0, c=86.0, z0=-986.0, z1=-738.0)       # piętro zegarów: ścięte naroża niosą tarcze

# tarcze wieży: środek tafli, promień i obrót lica wokół pionu (0 = lico ku kanałowi)
ZEGARY = [dict(x=s * (STO['hw'] - STO['c'] / 2) + np.sin(s * PI / 4) * 39.1, g=STO['g0'] + STO['c'] / 2 - np.cos(PI / 4) * 39.1, z=ZEGAR['z'], r=ZEGAR['r'], kat=s * PI / 4) for s in (-1, 1)]


def obrys(hw, g0, g1, c): return [(-hw + c, g0), (hw - c, g0), (hw, g0 + c), (hw, g1), (-hw, g1), (-hw, g0 + c)]


def obrecz(b, hw, g0, c, z, h, d, m, t=T):
    """Gzyms wokół trzech stron bloku."""
    o = obrys(hw, g0, t, c); e = obrys(hw + d, g0 - d, t, c + d * .42); P = [np.array([(*p, q) for p in s]) for s, q in ((o, z), (e, z + h * .35), (e, z + h), (o, z + h))]
    idx = [5, 0, 1, 2, 3]; idx = [4, 5, 0, 1, 2, 3]
    b.siec(np.stack([p[idx] for p in P], 1), m)


def bok(b, s, hw, g0, g1, z0, z1, otwory, m, detal):
    """Ściana boczna (normalna s·x) z przejazdami; otwory: (g, połowa, dół, wezgłowie, strzałka, świeci)."""
    q = Bufor(); n = 10 if detal > 1 else 6; poz = {}
    for o in otwory: poz.setdefault(o[2], []).append(o)
    gr = sorted(poz); gr_z = [z0] + [min(z1, max(o[3] + o[4] for o in poz[k]) + 12) for k in gr]; zn = -s
    X = lambda g: s * g
    for j, k in enumerate(gr):
        lo = [(X(o[0]), o[1], o[3], o[4]) for o in poz[k]]; a, c = sorted((X(g0), X(g1))); q.sciana_z_lukami(a, c, k, gr_z[j + 1], -hw, -hw + 46, lo, m, KAMIEN_J, n=n)
        q.kw([[(a, -hw, gr_z[j]), (c, -hw, gr_z[j]), (c, -hw, k), (a, -hw, k)]], m) if k > gr_z[j] + .1 else None
        for x, w, zs, h in lo:
            q.kw([[(x - w, -hw + 46, k), (x + w, -hw + 46, k), (x + w, -hw + 46, zs + h), (x - w, -hw + 46, zs + h)]], GRAFIT)
            q.archiwolta(x, w, zs, h, -hw, KAMIEN_J, 3.2, 2.6, n, dol=k); q.archiwolta(x, w - .8, zs, h - .8, -hw + 3, LAMPA, .9, .6, n, dol=k)
    a, c = sorted((X(g0), X(g1))); q.kw([[(a, -hw, gr_z[-1]), (c, -hw, gr_z[-1]), (c, -hw, z1), (a, -hw, z1)]], m)
    b.wstaw(q, [(0, 0, 0, s * PI / 2)])


def przejazdy(i):
    """Otwory na poziomie i: tory (wyższe) i przejścia peronów."""
    g, z = K[i].lico, K[i].z; r = [(g + 21, 13.5, z, z + 24, 13.5), (g + 62, 17, z, z + 26, 17), (g + 108, 13.5, z, z + 24, 13.5)]
    return r + ([(g + 141, 15, z, z + 25, 15), (g + 174, 13.5, z, z + 24, 13.5)] if tyl(i) - g > 230 else [])


def plycina(b, x0, x1, g, z0, z1, zebra, lampy=True):
    """Granatowa płycina z mosiężnymi żebrami na licu g."""
    b.kw([[(x0, g - .3, z0), (x1, g - .3, z0), (x1, g - .3, z1), (x0, g - .3, z1)]], GRANAT); x = np.linspace(x0, x1, zebra + 2)[1:-1]; b.skrzynie(np.column_stack([x, 0 * x + g - 2.2, 0 * x + z0]), (3.0, 4.4, z1 - z0), MOSIADZ, 'z- g+')
    b.pudlo(x0 - 4, x1 + 4, g - 5, g, z0 - 6, z0, KAMIEN_J, 'g+'); b.pudlo(x0 - 4, x1 + 4, g - 5, g, z1, z1 + 6, KAMIEN_J, 'g+')
    for u in (x0 - 2.6, x1 + 2.6): b.pudlo(u - 1.6, u + 1.6, g - 4, g, z0, z1, KAMIEN_J, 'g+ z- z+')
    if lampy:
        for u in (x0 - 9, x1 + 9): b.pudlo(u - 1.3, u + 1.3, g - 2.4, g, z0 + 6, z1 - 6, LAMPA, 'g+')


def wieza(detal=2, tarcze=True):
    b = Bufor()
    for i, (hw, g0, z0, z1, c) in enumerate(BLOKI):
        o = obrys(hw, g0, T, c); lic = [(-hw + c, g0), (hw - c, g0)]
        b.kw([[(lic[0][0], g0, z0), (lic[1][0], g0, z0), (lic[1][0], g0, z1), (lic[0][0], g0, z1)]], KAMIEN)
        for s in (-1, 1):
            p, q = (s * (hw - c), g0), (s * hw, g0 + c); f = [(*p, z0), (*q, z0), (*q, z1), (*p, z1)]; b.kw([f if s > 0 else f[::-1]], KAMIEN)
            otw = [t for t in przejazdy(i) if t[0] - t[1] > g0 + c + 2]; bok(b, s, hw, g0 + c, T, z0 if i else K[0].z - 30, z1, otw, KAMIEN, detal)
            if i == 0: q2 = [(*q, z0), (s * hw, T, z0), (s * hw, T, K[0].z - 30), (*q, K[0].z - 30)]; b.kw([q2 if s > 0 else q2[::-1]], COKOL)
        b.wielokat([(*p, z1) for p in o], POSADZKA)
        # lico: cokół, płycina, listwy świetlne na ściętych narożach
        if i == 0:
            b.pudlo(-hw + 6, hw - 6, g0 - 10, g0 + 4, z0, z0 + 90, COKOL, 'z- g+', faza=5); b.pudlo(-hw + 14, hw - 14, g0 - 5, g0 + 4, z0 + 90, z0 + 110, KAMIEN_J, 'g+')
            portal(b, g0, z0 + 112, 34, 74); plycina(b, -46, 46, g0, z0 + 300, z1 - 74, 7)
        else: plycina(b, -hw * .46, hw * .46, g0, z0 + 58, z1 - 62, 5)
        for s in (-1, 1):
            m = A(s * (hw - c / 2), g0 + c / 2, 0); n = A(s, -1, 0) / np.sqrt(2); b.prety(m + n * .8 + A(0, 0, z0 + 120 if i == 0 else z0 + 40), m + n * .8 + A(0, 0, z1 - 46), 3.0, 2.0, LAMPA, gora=tuple(n))
        for zz, h, d, mm in ((z1 - 34, 8, 4, KAMIEN_J), (z1 - 12, 14, 9, KAMIEN_J)): obrecz(b, hw, g0, c, zz, h, d, mm)
        obrecz(b, hw, g0, c, z1 - 22, 2.4, 2.0, LAMPA)
        if detal > 1:                                                          # taras na uskoku: balustrada i drzewa
            e = obrys(hw + 6, g0 - 6, T, c + 3); P = np.array([(*p, z1 + 2 + 1.0) for p in e]); b.lamana(P[[4, 5, 0, 1, 2, 3]], .7, 2.0, KAMIEN_J)
            if i < 2:
                for x in np.linspace(-hw * .62, hw * .62, 7): b.wstaw(donica(3.4, 13, int(abs(x)) % 3), [(x, g0 + 20, z1)])
    pietro_zegarow(b, detal, tarcze); korona(b, detal); return b


def portal(b, g, z, w, h):
    """Niska brama w cokole wieży: wejście od pomostu technicznego, nad nią gwiazda."""
    b.sciana_z_lukami(-w - 12, w + 12, z, z + h + w + 18, g - 6, g + 10, [(0, w, z + h - 10, w)], KAMIEN_J, KAMIEN_C, n=14)
    b.kw([[(-w, g + 9.5, z), (w, g + 9.5, z), (w, g + 9.5, z + h + w), (-w, g + 9.5, z + h + w)]], GRAFIT); b.witraz(0, w - 1, z + h - 10, w - 1, z, g + 5, CIEPLE, MOSIADZ_C, piony=5, poziomy=(z + 24,), gr=1.4, gl=2, wachlarz=7, pierscienie=(.6,), n=14)
    b.archiwolta(0, w, z + h - 10, w, g - 6, MOSIADZ, 3, 3, 14, dol=z); b.pudlo(-w - 16, w + 16, g - 11, g, z + h + w + 18, z + h + w + 28, KAMIEN_J, 'g+')
    for s in (-1, 1): b.kw([[(s * (w + 12), g - 6, z), (s * (w + 12), g, z), (s * (w + 12), g, z + h + w + 18), (s * (w + 12), g - 6, z + h + w + 18)][:: s]], KAMIEN_J)


def tarcza_w_ramie(b, r, detal, tarcze):
    """Tarcza z oprawą w układzie lica: środek w (0, 0, 0), widz od −g. Kwadratowa płyta, kasetony w rogach, wahadło z mosiądzu niżej."""
    b.toczenie((0, 0, 0), [(r * 1.34, 0), (r * 1.34, 3.5), (r * 1.26, 6), (r * 1.20, 3), (r * 1.13, 3)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, GRANAT], 48 if detal > 1 else 24, 'g'); q = Bufor()
    tarcza_zegara(q, 0, -3, 0, r, wskazowki=tarcze, obwod=48 if detal > 1 else 24); b.wstaw(q, [(0, 0, 0)])
    if detal > 1:
        k = np.arange(24) * PI / 12; b.wstaw(_nit(), [(r * 1.165 * np.cos(a), -3, r * 1.165 * np.sin(a)) for a in k])


@bufor
def _nit(b): b.toczenie((0, 0, 0), [(1.5, 0), (1.5, 1.0), (0, 2.0)], MOSIADZ, 6, 'g')


def pietro_zegarow(b, detal, tarcze):
    S = STO; hw, g0, c, z0, z1 = S['hw'], S['g0'], S['c'], S['z0'], S['z1']; o = obrys(hw, g0, T, c); r = ZEGAR['r']; zc = ZEGAR['z']
    b.slup([(obrys(hw - 14, g0 + 10, T, c - 4), z0 - 26), (o, z0), (o, z1)], [KAMIEN_J, KAMIEN], dol=False); b.wielokat([(*p, z1) for p in o], KAMIEN_J)
    for s in (-1, 1):
        m = A(s * (hw - c / 2), g0 + c / 2); kat = s * PI / 4; q = Bufor(); tarcza_w_ramie(q, r, detal, tarcze)
        # ścięte naroże ma szerokość c·√2 = 122 m, a oprawa tarczy prawie 200 m: tarcza stoi na własnym cylindrze wysuniętym przed naroże
        q.toczenie((0, 40, 0), [(r * 1.34, -60), (r * 1.34, 34.5)], KAMIEN, 48 if detal > 1 else 24, 'g'); q.toczenie((0, 40, 0), [(r * 1.36, 14), (r * 1.40, 16), (r * 1.40, 24), (r * 1.36, 26)], MOSIADZ, 48 if detal > 1 else 24, 'g')
        n = A(np.sin(kat), -np.cos(kat)); p = m + n * 34; b.wstaw(q, [(p[0], p[1], zc, kat)])
        w = Bufor(); w.pudlo(-17, 17, -8, 16, -r * 1.34 - 96, -r * 1.22, KAMIEN_J, 'g+', faza=3)           # wahadło pod tarczą
        for u in (-9, 0, 9): w.pudlo(u - 2.2, u + 2.2, -11.5, -8, -r * 1.34 - 118, -r * 1.25, MOSIADZ, 'g+')
        w.pudlo(-14, 14, -13, -8, -r * 1.34 - 60, -r * 1.34 - 52, MOSIADZ, 'g+'); b.wstaw(w, [(p[0] - n[0] * 14, p[1] - n[1] * 14, zc, kat)])
    if detal: plycina(b, -20, 20, g0, z0 + 30, z1 - 54, 3, lampy=False); gwiazda(b, 0, g0 - 2, z1 - 28, 15)
    obrecz(b, hw, g0, c, z1 - 14, 16, 12, KAMIEN_J); obrecz(b, hw, g0, c, z1 - 20, 3, 3, LAMPA)


def korona(b, detal):
    """Schodkowe zwieńczenie: granat i mosiądz, na szczycie latarnia."""
    z = STO['z1'] + 2; gs = 1398.0
    for hw, h, m, zebra in ((92, 40, KAMIEN, 0), (72, 62, GRANAT, 9), (53, 48, GRANAT, 7), (35, 42, GRANAT, 5)):
        c = hw * .28; o = [(-hw + c, gs - hw), (hw - c, gs - hw), (hw, gs - hw + c), (hw, gs + hw - c), (hw - c, gs + hw), (-hw + c, gs + hw), (-hw, gs + hw - c), (-hw, gs - hw + c)]; k = 1 + 5 / hw; e = [((x) * k, gs + (g - gs) * k) for x, g in o]
        b.slup([(o, z), (o, z + h - 8)], m, dol=False, gora=False); b.slup([(o, z + h - 8), (e, z + h - 5), (e, z + h), (o, z + h + .5)], [KAMIEN_J, KAMIEN_J, MOSIADZ], dol=False)
        if zebra and detal:
            for s in range(4):
                q = Bufor(); x = np.linspace(-hw + c, hw - c, zebra); q.skrzynie(np.column_stack([x, 0 * x - hw - 1.5, 0 * x + z]), (3, 3.4, h - 8), MOSIADZ, 'z- z+ g+'); b.wstaw(q, [(0, gs, 0, s * PI / 2)])
        z += h
    n = 16 if detal > 1 else 8; b.toczenie((0, gs, z), [(24, 0), (24, 5), (20, 6)], KAMIEN_J, n, gladko=False); b.toczenie((0, gs, z), [(17, 6), (17, 34)], LAMPA, n)
    k = np.arange(8) * PI / 4; b.skrzynie(np.column_stack([20 * np.cos(k), gs + 20 * np.sin(k), 0 * k + z + 6]), (3, 3, 28), KAMIEN_J, 'z- z+')
    b.toczenie((0, gs, z), [(25, 34), (25, 38), (21, 40), (17, 50), (9, 58), (2.4, 62), (1.6, 78), (3.4, 82), (1, 86), (.6, 118), (0, 119)], [KAMIEN_J, KAMIEN_J, GRANAT, GRANAT, GRANAT, MOSIADZ, MOSIADZ, MOSIADZ, MOSIADZ, MOSIADZ], n)


if __name__ == '__main__':
    for d in (2, 1, 0): print('wieża', d, wieza(d).trojkaty())
