# DALEKI PLAN POKŁADU (od ok. 12 km od oka): sylwetka, plamy barw i linie światła, kilkadziesiąt do kilkuset trójkątów na moduł. Świecące pasy węższe niż 14 m
# eksport oddaje do siatki `linie2`, która nie schodzi poniżej piksela, więc parkingi i hala świecą także z orbity.
import numpy as np
import parking as PK
import stacja_hala as SH
import stacja_znak as SZ
from klocki import *

G = SH.G


KALENICA = .413                               # gdzie na łuku (ułamek kąta) zaczyna się pełny grzbiet dachu hali
def _luk(n, e=0.0, a=SH.A_, h=SH.H_, zs=SH.ZS, wyk=SH.WYK, noga=Z0, t=None):
    p, q = SH.luk(np.linspace(0, PI, n + 1) if t is None else np.asarray(t) * PI, a, h, zs, wyk); p = p + q * e; return np.r_[[[p[0, 0], noga]], p, [[p[-1, 0], noga]]]


def hala():
    """Dach z pasem światła w kalenicy i okiem nad portalem, cztery żebra, turkusowa linia peronu, ciemne bramy i jasny portal w środku."""
    b = Bufor(); p = _luk(8, 6, t=(0, .15, .30, KALENICA, .5, 1 - KALENICA, .70, .85, 1)); m = [KAMIEN_J, SZKLO_D, SZKLO_D, SZKLO_D, GRANAT, GRANAT, SZKLO_D, SZKLO_D, SZKLO_D, KAMIEN_J]; lico(b, p, -POL, POL, m, (G, -700))
    for x in SH.ZG: q = _luk(7, 24); w = _luk(7, 0); P = [np.column_stack([np.full(len(q), x + d), v]) for d, v in ((-17, w), (0, q), (17, w))]; plaszcz(b, np.stack(P, 1), KAMIEN_J, A(x, G, -700), False)
    for x in SH.ZG:                                                            # turkus żeber widać przez szkło, więc z daleka biegnie po dachu obok żebra
        q = _luk(6, 9)[1:-1]; plaszcz(b, np.stack([np.column_stack([np.full(len(q), x + d), q]) for d in (22, 24.5)], 1), TURKUS_L, A(x, G, -700), False)
    z = -223.0; O = SH.OKO_W
    for a, c in ((-POL, -O[0]), (O[0], POL)): pas(b, a, c, G - 7, G + 7, z, LAMPA)
    k = np.arange(8) * PI / 4; plaska(b, np.column_stack([O[0] * .92 * np.cos(k), G + O[1] * .92 * np.sin(k)]), z + .5, OKO)
    for s, g in ((-1, SH.TA - 14), (1, 2 * G - SH.TA + 14)):
        F = lambda x0, x1, d, z0, z1: [(x0, g + s * d, z0), (x1, g + s * d, z0), (x1, g + s * d, z1), (x0, g + s * d, z1)][:: 1 if s < 0 else -1]
        b.kw([F(-POL, POL, 0, -608, -596)], TURKUS_L); b.kw([F(-POL, POL, -2, Z0 + 10, Z0 + 150)], BRAMY_D); b.kw([F(-88, 88, -1, Z0, -596)], KAMIEN_J); b.kw([F(-46, 46, 0, Z0 + 14, Z0 + 130)], CIEPLO_D); b.kw([F(v - 28, v + 28, 0, Z0 + 14, Z0 + 110) for v in (SH.os_bramy(1), SH.os_bramy(6))], CIEPLO_D)
    return b


def hala_czolo():
    b = Bufor(); w, z = _luk(9, -20), _luk(9, 20, 596, 500, -640, 2.1); X = lambda x, p: np.column_stack([np.full(len(p), x), p]); S = A(-300, G, -500); wl = _luk(9, 6); wt = _luk(9, 26)
    plaszcz(b, np.stack([X(24, wl), X(40, z)], 1), GRANAT, S, False); plaszcz(b, np.stack([X(-30, w), X(-20, z)], 1), KAMIEN_J, A(300, G, -500), False); plaszcz(b, np.stack([X(-20, z), X(50, z)], 1), KAMIEN_J, A(0, G, -700), False); b.siec(na_zewnatrz(np.stack([X(-30, w), X(24, w)], 1), A(0, G, -700))[::-1], KAMIEN_J); plaszcz(b, np.stack([X(26, w), X(26, wt)], 1), TURKUS_L, S, False)
    lz = _luk(9, 28, 596, 500, -640, 2.1)[1:-1]; plaszcz(b, np.stack([X(7, lz), X(11, lz)], 1), TURKUS_L, A(0, G, -700), False); l0, l1 = _luk(9, -3, 596, 500, -640, 2.1)[1:-1], _luk(9, 5, 596, 500, -640, 2.1)[1:-1]; plaszcz(b, np.stack([X(51, l0), X(51, l1)], 1), TURKUS_L, S, False)      # linia w grzbiecie i na krawędzi okapu
    for s in (-1, 1): g = G + s * 596; b.pudlo(-40, 60, g - 54, g + 54, Z0, Z0 + 92, MOSIADZ, 'z-')
    b.wielokat(X(-8, w)[::-1], CIEPLO_D); b.pudlo(-10, 50, G - 5, G + 5, -140, -104, MOSIADZ, 'z-'); return b      # w wylocie widać światło hali


def znak():
    b = Bufor(); p = SZ.ramie(5); V = A(1, 0, 0)
    for s in (-1, 1):
        C = np.column_stack([0 * p[:, 0], SZ.G + s * p[:, 0], p[:, 1]]); t = np.linspace(1, .32, len(p))[:, None]; powloka(b, C, A(0, 1, 0), V, np.stack([np.hstack([v * t, u * t]) for v, u in ((-80, -34), (-80, 34), (80, 34), (80, -34))], 1), KAMIEN_J, czapki=False)
        plaszcz(b, np.stack([np.column_stack([0 * p[:, 0] + d, C[:, 1] + s * (34 * t[:, 0] + 1.5), C[:, 2]]) for d in (-5, 5)], 1), TURKUS_L, C - A(0, s * 200, 0), False)      # i na zewnętrznej krawędzi: tę widać z miejsca startu gry
        for e in (-1, 1): x = e * (t[:, 0] * 80 + 1.5); a, c = np.column_stack([x, C[:, 1] - 5, C[:, 2]]), np.column_stack([x, C[:, 1] + 5, C[:, 2]]); plaszcz(b, np.stack([a, c], 1), TURKUS_L, A(-e * 500, SZ.G, 0), False)
    b.pudlo(-15, 15, SZ.G - 230, SZ.G + 230, SZ.LITERY_Z - 30, SZ.LITERY_Z + 156, GRANAT, 'z-'); E = SZ.EKRAN; b.pudlo(-13, 13, E['g0'] - 14, E['g1'] + 14, E['z0'] - 12, E['z1'] + 12, KAMIEN_J)
    for e in (-1, 1): napis(b, 'PORT', e * 15.4, SZ.G, SZ.LITERY_Z, SZ.WYS_LITER, e, .1, LITERY, LITERY, n=3, lico=True); spoczynek(b, e * 13.4, E['g0'], E['g1'], E['z0'], E['z1'], e, 1, 1)
    o = lambda x, g: np.array([(-x, SZ.G - g), (x, SZ.G - g), (x, SZ.G + g), (-x, SZ.G + g)]); b.slup([(o(52, 76), Z0), (o(52, 76), Z0 + 134), (o(36, 56), Z0 + 170)], KAMIEN_J, dol=False); return b


def keja(rodzaj):
    """Lico, gzyms z turkusową linią, taras i zejście; z sprzętu zostają bryły zespołów, ze strzałek świecące kreski."""
    b = Bufor(); p = [(1332, -690, KAMIEN_J), (1326, -684, KAMIEN_J), (1326, -600, KAMIEN_J), (1340, -562, KAMIEN_J), (1366, -562, KAMIEN_J), (1368, -606, POSADZKA), (1418, -606, KAMIEN_J), (1422, -640, PLYTA), (1628, -640, LAMPA), (1630, -633, PLYTA_S), (1657, -690, PLYTA_S), (1661, -702, PLYTA_S), (1838, -702, KAMIEN_J), (1949, -839, None)]; lico(b, [(g, z) for g, z, _ in p], -POL, POL, [m for _, _, m in p[:-1]], (1560, -1100))
    for x, s in ((-POL, -1), (POL, 1)):
        for F in ([(x, 1326, -690), (x, 1420, -690), (x, 1366, -562), (x, 1330, -562)], [(x, 1390, -690), (x, 1650, -690), (x, 1640, -638), (x, 1390, -638)]): b.kw([F if s > 0 else F[::-1]], KAMIEN_J)
    pas(b, -POL, POL, 1408, 1416, -605, LAMPA); pas(b, -POL, POL, 1346, 1358, -561, TURKUS_L); b.kw([[(-POL, 1325.6, -654), (POL, 1325.6, -654), (POL, 1325.6, -642), (-POL, 1325.6, -642)]], TURKUS_L)
    if rodzaj == 'rozdzielnia': [b.pudlo(c - 118, c + 132, 1450, 1560, -640, -575, CEWKA, 'z-') for c in (-236.5, 236.5)]
    if rodzaj == 'wezwanie': x = (np.arange(4) - 1.5) * 236.5; pas(b, x - 5, x + 5, 1440, 1580, -637, TURKUS_W)
    return b


def wstega(b, x, g, szer, z, m):
    """Pas o końcach prostopadłych do ringu, więc sąsiednie moduły stykają się bez zakładki."""
    x = np.asarray(x, float); g = np.asarray(g, float); pas_ = np.stack([np.column_stack([x, g - szer / 2, 0 * x + z]), np.column_stack([x, g + szer / 2, 0 * x + z])], 1); b.siec(pas_, m)


def pawilon(ktory):
    import pawilony as PW
    b = Bufor()
    for M in ([PW.Muszla(-209, 209, 3905, 4128, 104, .66, -1, 34, 76, 26)] if ktory == 'a' else [PW.Muszla(-206, 96, 3915, 4130, 102, .40, 1, 30, 72, 26), PW.Muszla(-6, 208, 3960, 4120, 66, .60, -1, 22, 50, 20)]):
        U, V = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1, 1, 4), indexing='ij'); sr = A((M.x0 + M.x1) / 2, (M.g0 + M.g1) / 2, -1300); plaszcz(b, M.pkt(U, V), KAMIEN_J, sr); u = np.linspace(.08, .95, 5); plaszcz(b, np.stack([M.pkt(u, -.03, -2), M.pkt(u, .03, -2)], 1), KLOSZ, sr, False); plaszcz(b, np.stack([M.pkt(u, -.99, -2), M.pkt(u, -.93, -2)], 1), KLOSZ, sr, False)
        for v, s in ((-.9, 300), (.9, -300)): q = M.pkt(u, v, 4); plaszcz(b, np.stack([np.column_stack([q[:, :2], 0 * u + Z0 + 1]), q], 1), CIEPLO_P if v < 0 else KAMIEN_J, np.column_stack([q[:, 0], q[:, 1] + s, q[:, 2]]), False)
    os = 52 if ktory == 'a' else -78; pas(b, os - 34, os + 34, 3502, 3925, Z0 + 1, PLYTA_S); [pas(b, os + s * 36 - 3, os + s * 36 + 3, 3502, 3925, Z0 + 1.4, LAMPA) for s in (-1, 1)]; x = -128 if ktory == 'a' else 118; b.pudlo(x - 30, x + 30, 3622, 3705, Z0, Z0 + 26, KAMIEN_J, 'z-'); pas(b, -208, 208, 3502, 3509, Z0 + 1.2, TURKUS_L); return b


def parking(ktore):
    """Łoża jako jasne płyty z ciemniejszym korytem i jedną linią światła na łoże, drogi kołowania, rabaty i szklarnia. Linie są tak szerokie, żeby oddawały tyle
    światła, co lampy osi z bliska."""
    b = Bufor(); b.kregi = []; z = Z0 + 1.5; W = 5 if ktore in 'lm' else 4
    for x, g, k, dl, sz, nr in PK.loza(ktore):
        c, s = np.cos(k), np.sin(k); R = lambda q: [(x + u * c - v * s, g + u * s + v * c) for u, v in q]; rog = lambda a, w: R([(-a, -w), (a, -w), (a, w), (-a, w)])
        if ktore == 'l': plaska(b, rog(dl / 2 - 6, sz / 2 - 6), z, PLYTA); plaska(b, rog(dl * .40, sz * .25), z + .6, KORYTO)
        else: plaska(b, rog(dl * .40, sz * .26), z, KORYTO)
        d = sz / 2 - (12 if ktore == 'l' else 6); kr = lambda y, w, a: (b.kw([[(u, v, z + 1) for u, v in R([(-a, y - w), (a, y - w), (a, y + w), (-a, y + w)])]], KREG_Z), b.kregi.append((len(b.p) - 1, nr)))
        if ktore in 'lm': kr(-d, 2.2, dl * .42)
        else: kr(0, 1.8, dl * .4)
        if ktore == 'l': kr(d, 2.2, dl * .42)
    def droga(g, fala, szer): x = np.linspace(-POL, POL, W); wstega(b, x, g + fala * np.cos(FALA_ * x), szer, z - .8, JEZDNIA); wstega(b, x, g + fala * np.cos(FALA_ * x), .8, z, BURSZTYN)
    if ktore in 'lm': droga(*PK.droga_przy(ktore))
    if ktore == 'm':
        x = np.linspace(-POL, POL, 5); S = np.column_stack([x, PK.os_szklarni(x)]); wstega(b, x, S[:, 1], 146, z - .6, TRAWNIK_D)
        P = np.stack([np.column_stack([x, S[:, 1] + d, 0 * x + h]) for d, h in ((-32, Z0 + 2), (0, Z0 + 38), (32, Z0 + 2))], 1); plaszcz(b, P, OGROD_S, A(0, 7125, Z0 - 300), False)
    if ktore not in 'lm': [droga(d, 60, 92) for d in ((7645, 7975, 8305) if ktore == 's' else (8190,))]
    return b


FALA_ = 2 * PI / L


def parking_koniec():
    b = Bufor(); b.kregi = []; z = Z0 + 1.5; pas(b, 6, 62, 5420, 8450, z, JEZDNIA); pas(b, 33.6, 34.4, 5420, 8450, z + .6, BURSZTYN); [b.pudlo(70, 78, a, c, Z0, Z0 + 11, KAMIEN_J, 'z-') for a, c in ((5440, 6060), (6140, 6420), (6600, 7560))]
    b.toczenie((-30, 7091, Z0), [(55, 0), (48, 15), (30, 50), (0, 62)], [KAMIEN_J, OGROD_S, OGROD_S], 7, gladko=False); b.toczenie((-36, 6230, Z0), [(26, 0), (24, 45), (0, 54)], [KAMIEN_J, MOSIADZ], 5, gladko=False, sg=2.0); b.pudlo(-65, -7, 6315, 6365, Z0, Z0 + 26, TECH, 'z-'); b.toczenie((-36, 5500, Z0), [(30, 0), (30, 22), (36, 24), (0, 35)], [CIEPLO_D, KAMIEN_J, KAMIEN_J], 6, gladko=False, sg=1.5)
    t = np.arange(8) * PI / 4; tasma(b, np.column_stack([58 * np.cos(t), 8300 + 58 * np.sin(t)]), 5, z + .6, BURSZTYN, zamknij=True); return b


def wieza():
    b = Bufor(); b.toczenie((0, 8300, 0), [(43, Z0), (38, Z0 + 32), (17, Z0 + 110), (15, Z0 + 176), (41, Z0 + 190), (39, Z0 + 198), (40, Z0 + 203), (41, Z0 + 206), (20, Z0 + 218), (4, Z0 + 228), (3, Z0 + 250)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, STEROWNIA, KAMIEN_J, KAMIEN_J, GRANAT, MOSIADZ], 6, gladko=False); b.pudlo(-4, 4, 8296, 8304, Z0 + 250, Z0 + 260, BURSZTYN, 'z-'); return b
