# PÓŁKA REZYDENCJI na ścianie miasta, h 2100–4600 (6 sztuk, 2 odmiany). Rodzina hub Klifu: szeroka taca w kształcie muszli wyrasta ze ściany,
# brzeg z porcelany, mosiądzu i linii światła, od spodu żebra i pasy okien. Na wierzchu prywatna laguna z wyspą, ogrody, dwanaście rezydencji
# z warstw i pałac pod żebrową kopułą. Woda z laguny przelewa się przez brzeg. +Y — ku kanałowi (otwarty brzeg), −Y — w ścianie.
import math
import numpy as np
import elementy as E
import hotele_wspolne as H
from elementy import N, R, K, plat

OPIS = dict(nazwa='Półka rezydencji', zespol='hotele', rola='dominanta', teren='taras', przod=560.0, promien=760.0, odmiany=2, budzet=30000)
pi = math.pi
SCIEZKA = E._k('półka · ścieżka', (.44, .38, .30))
PIASEK = E._k('półka · piasek', (.58, .49, .35))
LAKA = tuple(E._k(f'półka · łąka {i}', c) for i, c in enumerate(((.085, .165, .036), (.045, .100, .024), (.125, .165, .050))))


def brzeg(k, n=96, faza=0.0):
    """Zarys tacy: muszla o jedenastu płytkich fałdach od strony kanału, z tyłu spokojna."""
    a = np.arange(n) * 2 * pi / n; przod = np.clip(np.sin(a), 0, 1) ** .6; r = 1 + .028 * np.cos(11 * a + faza) * przod; return np.column_stack([760 * k * r * np.cos(a), 560 * k * r * np.sin(a)])


def taca(odm):
    P = brzeg(1.0, faza=odm * 1.6); T = lambda k: brzeg(k, faza=odm * 1.6); prof = [(.10, -430, E.KAMIEN), (.34, -300, E.SZKLO), (.40, -262, E.MUSZLA), (.62, -165, E.SZKLO), (.68, -132, E.MUSZLA), (.86, -66, E.SALA2), (.89, -52, E.MUSZLA), (.985, -16, E.CIEPLA), (.992, -8, E.BIEL), (1.0, 4, E.BIEL), (1.0, 14, E.ZLOTO), (.994, 18, E.BIEL), (.985, 18, E.BIEL), (.985, 14, None)]
    for (k0, z0, m), (k1, z1, _) in zip(prof, prof[1:]):
        if m is not None: N.tasma(T(k0), z0, T(k1), z1, m, True, 1.0 if m in (E.SZKLO, E.SALA2) else 25)
    E.pokrywa(T(.10), -430, E.KAMIEN, True); E.pokrywa(T(.985), 14, E.TRAWA); a = np.arange(0, 96, 4)
    for i in a:                                                                # żebra spodu: od trzonu po brzeg, jak żyłki muszli
        q = np.array([(*T(k)[i], z) for k, z in ((.12, -434), (.37, -290), (.65, -156), (.875, -66), (.985, -20))]); R.rura(R.krzywa(q, 6), np.linspace(11, 4, 7), E.BIEL, 4, (False, False))
    for k, z in ((.52, -214), (.78, -100)): N.tasma(T(k), z, T(k + .008), z + 5, E.CIEPLA, True)


WYLEWKI = ((70, 96, 121), (58, 84, 108))
def przy_wylewce(x, y, odm):
    """Pas przed wodospadem zostaje pusty: bez drzew i latarń na lustrze niecki."""
    a = math.degrees(math.atan2(y / 560, x / 760)); return math.hypot(x / 760, y / 560) > .86 and any(abs(a - q) < 9.5 for q in WYLEWKI[odm])


def laguna(odm):
    """Własna laguna: plaża, wyspa z palmami, krawędź przelewowa i trzy wodospady przez brzeg tacy."""
    c = np.array(((-120, 210), (150, 230))[odm], float); B = E.faluj(E.elipsa(330, 170, 44, *c, 2.2), 20, 5, odm * 2.0); Z_ = E.odsun(B, 22, True); R.siec(np.stack([E.pion(Z_, 14.6), E.pion(B, 16.0)], 1), K(PIASEK), zu=True, kat=20); E.basen(B, 16.0, 4.0); W = E.faluj(E.elipsa(74, 42, 20, c[0] + 60, c[1] - 10, 2.2), 6, 3, 1); E.profil(E.odsun(W, 10, True), [(0, 16.2, PIASEK), (-9, 18.0, None)], True, 40); E.pokrywa(E.odsun(W, 1, True), 18.0, PIASEK); E.ogrod(W, 18.2, 5 + odm, 17, (11, 18))
    q = N._wzdluz(E.odsun(B, 13, True), 26, True); E.parasole(np.column_stack([q[:, :2], np.full(len(q), 15.2)]), 4.0, 3.4, (0, 1, 3), odm); g = E.los(640, odm)
    for a in WYLEWKI[odm]:                              # wylewki: niecka w brzegu i struga wzdłuż czaszy
        i = int(a / 360 * 96); P = brzeg(1.0, faza=odm * 1.6)[i - 1:i + 3]; P = H.luk(P, 6); K_ = E.odsun(P, -36, False); E.czworokaty([[(*K_[j], 18.6), (*K_[j + 1], 18.6), (*P[j + 1], 18.6), (*P[j], 18.6)] for j in range(6)], E.BASEN, (0, 0, 1)); H.kurtyna_luk(E.odsun(P, 1.5, False), 19, -57, g, 6.0, 15.0, .9, True); niecka(P)


def niecka(P):
    """Misa pod wylewką: muszla na żebrze wyrastającym spod brzegu tacy, w niej woda i ogród na krawędzi."""
    c = P.mean(0); n = c / np.hypot(*c); c = c + n * 13; N.obrotowa(*c, [(-116, 5, E.KAMIEN), (-96, 20, E.MUSZLA), (-74, 42, E.CIEPLA), (-71, 44, E.BIEL), (-66, 46, E.BIEL), (-56, 47, E.ZLOTO), (-54.5, 46, E.BIEL), (-54.5, 43.5, E.BIEL), (-58, 43, None)], 26); E.pokrywa(E.elipsa(43, 43, 26, *c), -57.5, E.BASEN); a = c - n * 60
    R.rura(R.krzywa(np.array([(*c, -104), (*(c - n * 60), -126), (*(c * .74), -128)]), 8), np.linspace(9, 20, 9), E.BIEL, 6, (False, False))


def rezydencja(x, y, r, pieter, ziarno, kat):
    """Dom z falujących tarasów: 4–14 warstw, na dachu basen i ogród, co trzecia warstwa ma jaśniejszą linię."""
    z = 14.0; g = E.los(650, ziarno); f = g.uniform(0, 6)
    for i in range(pieter):
        k = 1 - .42 * (i / max(pieter, 3)) ** 1.4; P = E.faluj(E.elipsa(r * k, r * .74 * k, 13, x + 7 * math.sin(i * .5 + f), y + 5 * math.cos(i * .5 + f), 2.4, kat + i * .05), 2.2, 3, i * .8 + f); w = 5.5 + 2.6 * np.sin(np.linspace(0, 4 * pi, 13) + i * 1.9); _, z = H.warstwa(P, z, 14, wysun=w, swiatlo=E.CIEPLA if i % 3 == 2 else E.CICHA, szklo=.56, cof=r * .07 + 1, lekka=True)
    E.pokrywa(E.odsun(P, 2, True), z + .02, E.DREWNO); c = P.mean(0); a = r * k; E.basen(E.elipsa(a * .46, a * .24, 12, c[0] + a * .16, c[1] + a * .26, 2.4, kat), z + .02, 1.4); E.palma_w_donicy([(c[0] - a * .5, c[1], z), (c[0] - a * .3, c[1] - a * .36, z)], (8, 12), ziarno, 1.6); return z


def palac(x, y, odm):
    """Pałac właściciela półki: kopuła z żeber na arkadowym cokole, latarnia i złota iglica; druga odmiana ma dwa płatki muszli zamiast kopuły."""
    P = E.elipsa(120, 92, 40, x, y, 2.4); z = 14
    for i, k in enumerate((1.0, .90)): _, z = H.warstwa(E.elipsa(120 * k, 92 * k, 40, x, y, 2.4), z, 16, wysun=6, swiatlo=E.CIEPLA, szklo=.6, cof=12, okna=E.SALA2 if i == 0 else E.SZKLO)
    E.pokrywa(E.elipsa(108, 82, 36, x, y, 2.4), z, E.POSADZKA); og = E.elipsa(100, 74, 26, x, y, 2.4); q = N._wzdluz(og, 22, True); E.palma_w_donicy(np.column_stack([q[:, :2], np.full(len(q), z)]), (9, 13), 5, 2.0)
    if odm == 0:
        N.obrotowa(x, y, [(z, 60, E.SALA), (z + 13, 60, E.BIEL), (z + 15, 66, E.CIEPLA), (z + 16.5, 67, E.BIEL), (z + 18, 64, E.MUSZLA), (z + 46, 53, E.MUSZLA), (z + 70, 33, E.MUSZLA), (z + 84, 13, E.CIEPLA), (z + 91, 11, E.ZLOTO), (z + 96, 13, E.ZLOTO), (z + 112, 4, E.ZLOTO), (z + 172, .6, None)], 40)
        for i in range(20): a = i * pi / 10; e = np.array((math.cos(a), math.sin(a))); R.rura(np.array([(x + e[0] * r, y + e[1] * r, z + h) for r, h in ((66, 18), (55, 46), (35, 70.5), (14, 85))]), 1.3, E.ZLOTO if i % 2 else E.BIEL, 4, (False, False))
    else:
        for s, H_, k in ((1, 170, 1.0), (-1, 128, .84)):
            u, v = np.linspace(-1, 1, 11), np.linspace(0, 1, 13); S = np.zeros((11, 13, 3)); sz = 78 * k * np.sin(pi * np.clip(v * .82 + .13, 0, 1)) ** .85
            for i, a in enumerate(u): S[i] = np.column_stack([x + s * (16 + 34 * (1 - a * a) * (1 - v * .5) + 10 * v ** 2), y - 14 + a * sz, z + H_ * v])
            E.platek(S, 7, zebra=8, zebro=(3.5, 3.0), okna=2, srodek=(x, y, z + H_ * .4))
        N.obrotowa(x, y - 14, [(z, 22, E.SALA), (z + 16, 24, E.ZLOTO), (z + 18, 26, E.SALA2), (z + 40, 32, E.SALA2), (z + 62, 24, E.SALA), (z + 74, 8, E.ZLOTO), (z + 78, 0, None)], 24)      # świecąca perła w środku


def zbuduj(teren='taras', odmiana=0):
    odm = int(odmiana) % 2; g = E.los(630, odm); taca(odm); laguna(odm); xp, yp = ((190, -150), (-210, -130))[odm]; palac(xp, yp, odm); zaj = [(xp, yp, 150), (((-120, 210), (150, 230))[odm][0], ((-120, 210), (150, 230))[odm][1], 0)]; L = ((-120, 210), (150, 230))[odm]; ile = 0
    for t in range(900):                                                       # rezydencje na wolnych miejscach, od tyłu wyższe
        if ile >= (12, 10)[odm]: break
        a, q = g.uniform(0, 2 * pi), math.sqrt(g.uniform(.06, .80)); x, y = 760 * q * math.cos(a) * .97, 560 * q * math.sin(a) * .97; r = g.uniform(34, 52); lag = ((x - L[0]) / 330) ** 2 + ((y - L[1]) / 170) ** 2
        if lag < 1.55 + r / 170 or any(math.hypot(x - p, y - s) < d + r + 34 for p, s, d in zaj): continue
        zaj.append((x, y, r)); rezydencja(x, y, r, int(3 + 10 * np.clip((180 - y) / 560, 0, 1) * g.uniform(.55, 1.1)), ile + odm * 20, g.uniform(0, 3)); ile += 1
    wolne = lambda x, y, d=8: ((x - L[0]) / 330) ** 2 + ((y - L[1]) / 170) ** 2 > 1.32 and all(math.hypot(x - p, y - s) > r + d for p, s, r in zaj[:1] + zaj[2:])
    for p, s, r in zaj[2:]:                                                    # podjazdy: jasne ścieżki od domów do pałacu
        A = R.krzywa(np.array([(p, s, 0), ((p + xp) / 2 + 40 * math.sin(p), (s + yp) / 2 + 30 * math.cos(s), 0), (xp, yp, 0)], float), 10)[:, :2]; a, b = E.odsun(A, 5, False), E.odsun(A, -5, False); ok = [((q[0] - L[0]) / 330) ** 2 + ((q[1] - L[1]) / 170) ** 2 > 1.22 for q in A]
        Q = [[(*a[i], 15.8), (*a[i + 1], 15.8), (*b[i + 1], 15.8), (*b[i], 15.8)] for i in range(len(A) - 1) if ok[i] and ok[i + 1]]
        if Q: E.czworokaty(Q, SCIEZKA, (0, 0, 1))
    for i, (x, y) in enumerate(E.punkty_w(brzeg(.90), 70, 91 + odm, 30)):         # łąki, klomby i polany: plamy parku widać z drugiej strony kanału
        r = g.uniform(24, 58)
        if wolne(x, y, r + 8) and ((x - L[0]) / 330) ** 2 + ((y - L[1]) / 170) ** 2 > 1.4 + r / 130: E.pokrywa(E.faluj(E.elipsa(r, r * g.uniform(.5, .8), 12, x, y, 2.2, g.uniform(0, 3)), r * .10, 3, i), 14.9 + .25 * (i % 3), LAKA[i % 3])
    D = np.array([(x, y) for x, y in E.punkty_w(brzeg(.95), 900, 71 + odm, 6) if wolne(x, y) and not przy_wylewce(x, y, odm)]); hh = g.uniform(9, 19, len(D)); N.drzewa(D[:, 0], D[:, 1], np.full(len(D), 14.0), hh * .44, hh, g, 'gesta', None, .10, 'oranzeria', .6)
    q = np.array([w for w in N._wzdluz(brzeg(.965)[4:45], 19, False) if not przy_wylewce(w[0], w[1], odm)]); E.palmy(np.column_stack([q[:, :2], np.full(len(q), 14.0)]), (11, 16), 9, .4); q = N._wzdluz(brzeg(.978, faza=odm * 1.6), 62, True); [E.lampion((x, y, 19.5), 1.6, n=5) for x, y, *_ in q if not przy_wylewce(x, y, odm)]
    return [E.czesc(f'Półka rezydencji · odmiana {odm + 1}')]
