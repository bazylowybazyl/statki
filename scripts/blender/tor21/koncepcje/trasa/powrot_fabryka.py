# PASY OD PLANETY · PAS FABRYCZNY (przęsła 398–508): przestrzenna kratownica pod wszystkimi pasami, po niej miedziane szyny prądowe na
# izolatorach. Na przęsłach parzystych (tam, gdzie po drugiej stronie stoi jarzmo C) wielką szynę z naprzeciwka obejmuje od dołu
# jarzmo z miedzianymi uzwojeniami; na nieparzystych trzymają ją dwa słupy z przepustami. Pas dolny wisi na kratowym maszcie.
# Barwy z `o_akcelerator_bryly.py` (tylko paleta), bryły z `siatki.py`.
import math
import numpy as np
import warsztat as w
import siatki as R
import szyny
import o_akcelerator_bryly as B
import powrot as P
import powrot_narz as N
from siatki import K, V3

STAL = w.nowy_kolor('AF • kratownica od planety', (.105, .122, .138))
LICO = w.nowy_kolor('AF • lico kratownicy', (.20, .222, .238))
POLE = w.nowy_kolor('AF • pole jarzma', (.10, .72, .95), 1.0)
GORA = np.array(((-60, -772), (-800, -905), (-1600, -962), (-2400, -968), (-3200, -968), (-3900, -940), (-4420, -830), (-4790, -640)), float)
DOL = np.array(((-60, -806), (-800, -1030), (-1600, -1180), (-2400, -1246), (-3200, -1246), (-3900, -1170), (-4420, -990), (-4790, -720)), float)
HX = 74.0                                            # połowa szerokości kratownicy wzdłuż toru


def krata():
    """Dwie płaszczyzny pasów (górny prosty, dolny w łuku) z krzyżulcami, spięte poprzeczkami; na górnym pasie pomost i szyny prądowe."""
    n = 14; g = R.krzywa(GORA, n); d = R.krzywa(DOL, n)
    for x in (-HX, HX):
        N.listwa(np.column_stack([np.full(n + 1, x), g]), 40, 34, LICO, B.TYTAN); N.listwa(np.column_stack([np.full(n + 1, x), d]), 46, 40, STAL, B.TYTAN)
        for i in range(1, n):
            R.rura([V3(x, *d[i]), V3(x, *g[i])], 9, STAL, 5, (False, False)); a, b = (g[i], d[i + 1]) if i % 2 else (d[i], g[i + 1]); R.rura([V3(x, *a), V3(x, *b)], 11, STAL, 5, (False, False))
    for i in range(0, n + 1):
        for q in (g, d): R.rura([V3(-HX, *q[i]), V3(HX, *q[i])], 8, STAL, 5, (False, False))
        if 0 < i < n: R.rura([V3(-HX, *g[i]), V3(HX, *d[i])], 6, STAL, 4, (False, False))
    for y in (-65.0,): z, nn = szyny.brzeg('glowna', y); N.kolnierz(0, y, z, nn, 260, 120, B.MOSIADZ)
    # szyny prądowe: dwie miedziane taśmy nad górnym pasem, na ceramicznych izolatorach; pod nimi pomost z poręczą
    for x, m in ((-30, B.MIEDZ), (30, B.MIEDZ_J)):
        Pk = np.column_stack([np.full(n + 1, x), g[:, 0], g[:, 1] + 46]); T, U, Nn = R.osie(Pk); R.loft(Pk, U, Nn, lambda i: np.array(((-9, -3), (9, -3), (9, 3), (-9, 3)), float), m, 30)
        for i in range(1, n, 1): R.toczenie(V3(x, g[i][0], g[i][1] + 14), (0, 0, 1), [(0, 0, B.BIEL), (0, 7, B.BIEL), (6, 10, B.BIEL), (9, 6, B.BIEL), (15, 10, B.BIEL), (18, 6, B.BIEL), (24, 9, B.BIEL), (27, 5, B.MOSIADZ), (30, 5, B.MOSIADZ), (30, 0, B.MOSIADZ)], B.BIEL, 8)
    Pk = np.column_stack([np.zeros(n + 1), g[:, 0], g[:, 1] + 18]); R.siec(np.stack([Pk - V3(22, 0, 0), Pk + V3(22, 0, 0)], 1), K(B.POPIEL), kat=10, odwroc=True)
    return g, d


def slup(y, pas, g, szer=70.0, gr=40.0):
    """Słup od górnego pasa kratownicy do brzucha klingi z przepustem wysokiego napięcia i miedzianą opaską."""
    z, nn = P.spod(pas, y); z0 = float(np.interp(-y, -g[:, 0], g[:, 1])); R.pudlo(0, y, z0 - 6, szer * 2.4, gr * 2.2, 30, B.GRAFIT, 6)
    N.listwa([V3(0, y, z0 + 20), V3(0, y, z - 70)], (szer, szer * .7), (gr, gr * .8), B.BIEL, B.TYTAN); N.kolnierz(0, y, z, nn, szer * 1.6, gr * 2.2, B.MIEDZ)
    R.toczenie(V3(0, y, z - 74), (0, 0, 1), [(0, gr * .9, B.TYTAN), (8, gr * 1.1, B.MIEDZ), (20, gr * 1.1, B.MIEDZ_C), (32, gr * 1.1, B.MIEDZ), (44, gr * 1.1, B.MIEDZ_C), (56, gr * 1.1, B.MIEDZ), (64, gr * .9, B.TYTAN)], B.MIEDZ, 12)
    for x in (-szer * .52, szer * .52): R.pudlo(x, y, z0 + 60, 1.2, 8, z - z0 - 160, B.BIALE, 0)


def maszt(g):
    """Kratowy maszt pasa dolnego: schodzi obok skrajni, ramię podchodzi pod klingę od dołu; po maszcie biegnie miedziana szyna."""
    y = -4790.0; z1 = -700.0; z0 = -1985.0
    for x in (-HX, HX):
        for dy in (-26, 26): R.rura([V3(x, y + dy, z1), V3(x, y + dy, z0)], 9, STAL, 5)
        for k in range(12): a, b = z1 + (z0 - z1) * k / 12, z1 + (z0 - z1) * (k + 1) / 12; s = 1 if k % 2 else -1; R.rura([V3(x, y + 26 * s, a), V3(x, y - 26 * s, b)], 5, STAL, 4, (False, False))
    for k in range(0, 13, 2): zz = z1 + (z0 - z1) * k / 12; R.rura([V3(-HX, y, zz), V3(HX, y, zz)], 6, STAL, 4, (False, False))
    R.pudlo(0, y + 34, z0 + 40, 14, 5, z1 - z0 - 80, B.MIEDZ, 0)
    ys = np.linspace(P.Y_DOLNY - 112, P.Y_DOLNY + 118, 6); zb = np.array([P.spod('dolny', q)[0] for q in ys])       # ramię i kołyska
    yy = np.concatenate([ys, [y + 30]]); zg = np.concatenate([zb + 8, [z0 + 120]]); zd = np.interp(yy, (ys[0], y + 30), (-1888, z0))
    R.wyciag(np.concatenate([np.stack([yy, zd], 1), np.stack([yy, zg], 1)[::-1]]), [STAL] * 6 + [LICO] + [B.TYTAN] * 6 + [LICO], -HX - 10, HX + 10, konce=LICO)
    R.wyciag(np.concatenate([np.stack([ys, zb - 12], 1), np.stack([ys, zb + 2], 1)[::-1]]), [B.MIEDZ] * 12, -HX - 60, HX + 60, konce=B.MIEDZ)
    N.kula_swiatla(V3(0, y, z0 - 18), 7, B.BURSZTYN, (0, 0, -1))


def jarzmo_c():
    """Jarzmo wielkiej szyny: półpierścień pod klingą z białymi osłonami, miedzianymi uzwojeniami i świecącą szczeliną pola od środka."""
    c = V3(0, P.Y_DUZY + 36, -640); r0, r1, hx = 566.0, 700.0, 118.0; luk = lambda a, b: (math.radians(a), math.radians(b))
    pr = [(-hx, r0 + 10, B.BIEL), (-hx, r1 - 16, B.BIEL), (-hx + 18, r1, B.BIEL), (hx - 18, r1, B.BIEL), (hx, r1 - 16, B.BIEL), (hx, r0 + 10, B.TYTAN), (hx - 14, r0, B.GRAFIT), (26, r0, B.GRAFIT), (22, r0 + 8, POLE), (-22, r0 + 8, B.GRAFIT), (-26, r0, B.GRAFIT), (-hx + 14, r0, B.TYTAN), (-hx, r0 + 10, B.BIEL)]
    R.toczenie(c, (1, 0, 0), pr, B.BIEL, 56, 24, luk(94, 266))
    for a in (94, 266):                                                      # czoła rogów jarzma
        q = math.radians(a); d = V3(0, -math.sin(q), math.cos(q)); pts = np.array([c + V3(x, 0, 0) + d * r for x, r, _ in pr[:-1]]); R.zaslepka(pts, B.TYTAN, (np.cross(pts[1] - pts[0], pts[2] - pts[1]) @ np.cross(d, V3(1, 0, 0))) * (1 if a == 94 else -1) > 0)
    for a0, a1, k in ((104, 122, 7), (134, 150, 6), (164, 196, 12), (210, 226, 6), (238, 256, 7)):                               # uzwojenia: miedziane zwoje na przemian jasne i ciemne
        for i in range(k):
            b0 = a0 + (a1 - a0) * i / k; b1 = a0 + (a1 - a0) * (i + .82) / k; m = (B.MIEDZ, B.MIEDZ_C, B.MIEDZ_J)[i % 3]
            R.toczenie(c, (1, 0, 0), [(-hx - 7, r0 + 16, m), (-hx - 7, r1 - 12, m), (-hx + 16, r1 + 8, m), (hx - 16, r1 + 8, m), (hx + 7, r1 - 12, m), (hx + 7, r0 + 16, m)], m, 3, 40, luk(b0, b1))
    for a in (128, 157, 203, 232):                                           # opaski i skrzynki sterowania między uzwojeniami
        q = math.radians(a); d = V3(0, -math.sin(q), math.cos(q)); p = c + d * (r1 + 4); R.toczenie(p - d * 6, d, [(0, 0, B.TYTAN), (0, 30, B.TYTAN), (16, 30, B.POPIEL), (20, 24, B.BURSZTYN), (26, 24, B.POPIEL), (30, 18, B.POPIEL), (30, 0, B.POPIEL)], B.POPIEL, 10)
    for zn, a in ((1, 266), (-1, 94)):                                       # rogi jarzma: czerwone światła pozycyjne poniżej skrajni
        q = math.radians(a); d = V3(0, -math.sin(q), math.cos(q)); N.kula_swiatla(c + d * (r0 + r1) / 2 + V3(0, 0, 16), 6, B.CZERWONE)


def przeslo():
    g, d = krata(); slup(P.Y_MALY - 4, 'maly', g, 50, 28); slup(P.Y_DUZY + 190, 'duzy', g); slup(P.Y_DUZY - 80, 'duzy', g); maszt(g)
    return R.czesc('Powrót · kratownica fabryczna', 'przeslo')


def jarzmo():
    g, d = krata(); slup(P.Y_MALY - 4, 'maly', g, 50, 28); jarzmo_c(); maszt(g)
    return R.czesc('Powrót · jarzmo fabryczne', 'przeslo')


def odmiana(n): return 'af_jarzmo' if n % 2 == 0 else 'af'
ODMIANY = {'af': przeslo, 'af_jarzmo': jarzmo}
