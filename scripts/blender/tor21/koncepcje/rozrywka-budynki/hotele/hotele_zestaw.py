# ZESTAW HOTELI I WILLI: wszystkie budynki zespołu w jednej scenie studia (kadr grupy z 6 km) i arkusze odmian budynków powtarzalnych.
# To nie jest budynek do gry, tylko scena do obrazów. Parametr `co`: grupa | arkusze (| fale | wille | krople osobno).
#   grupa:  budynek=hotele_zestaw sasiedzi=brak "moj=grupa-6km:-1760,5750,1900:-60,200,330:36;grupa-2km:-1300,3100,800:-100,250,280:55"
#   arkusze: budynek=hotele_zestaw p.co=arkusze przod=170 "moj=fale:-520,1250,430:0,0,300:36;krople:-300,640,210:0,270,0:50;wille:-150,935,105:0,718,2:50"
#            potem: python hotele/arkusz_odmian.py dzien   (składa arkusz 1920 × 1080)
import math
import sys
import numpy as np
import elementy as E
import hotele_wspolne as H
import fala, willa_lisc, krople, hotel_kaskada, hotel_zagiel, hotel_perla
from elementy import N, R, K

OPIS = dict(nazwa='Hotele i wille · zestaw', zespol='hotele', rola='dominanta', teren='taras', przod=260.0, promien=1960.0, odmiany=1, budzet=400000)
PRZOD = 260.0


def postaw(fn, x, y, kat=0.0, z=0.0):
    """Budynek w miejscu (x, y), obrócony o `kat`; lampy idą razem z nim."""
    n0 = len(E.LAMPY); c, s = math.cos(kat), math.sin(kat)
    with N.obrot_z(x, y, z, kat): fn()
    for i in range(n0, len(E.LAMPY)): p, k, *r = E.LAMPY[i]; E.LAMPY[i] = ((x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + p[2]), (k[0] * c - k[1] * s, k[0] * s + k[1] * c, k[2]), *r)


def perla():
    P = hotel_perla; B = P.Bryla(560.0)
    for s, n in ((1, 11), (-1, 9)): E.platek(B.platek(s), 11.0, srodek=(0, 20, B.z_sali), zebra=n, zebro=(6.0, 5.0), okna=1, od_v=.12, do_v=.88)
    P.tarasy(B); P.sala(B); P.cokol(B, False); P.nabrzeze(); z = B.z_sali + 6
    for x, y, k in ((62, -34, (-.55, -.25, 1)), (-60, -34, (.55, -.25, 1)), (0, -62, (0, .15, 1))): E.lampa((x, y, z), k, 6.0, (46, 18), (1.0, .60, .34))


def lisc_palmy(P, szer=34.0, ziarno=3):
    """Liść palmy laguny: wał piasku z aleją i palmami, po obu stronach wille licem do wody. P — oś (x, y)."""
    P = np.asarray(P, float); A, B_ = E.odsun(P, szer, False), E.odsun(P, -szer, False); W = N._ccw(np.concatenate([A, B_[::-1]])); E.profil(W, [(22, -13, E.PIASKOWIEC), (7, E.Z_WODY - .3, E.PIASKOWIEC), (0, .4, None)], True); E.pokrywa(W, .4, E.PIASKOWIEC)
    E.pokrywa(H.pas(E.odsun(P, 4.5, False), E.odsun(P, -4.5, False)), .5, E.POSADZKA); q = N._wzdluz(P, 17.0, False); g = E.los(ziarno)
    for zn in (1, -1): E.palmy(np.column_stack([q[:, 0] + zn * q[:, 3] * 7, q[:, 1] - zn * q[:, 2] * 7, np.full(len(q), .5)]), (9, 14), ziarno + zn, .3)
    W_ = N._wzdluz(P, 62.0, False)
    for i, (x, y, ux, uy) in enumerate(W_[1:-1] if len(W_) > 3 else W_):
        for zn in (1, -1):
            nx, ny = zn * uy, -zn * ux; j = i * 2 + (zn > 0); postaw(lambda: willa_lisc.geometria('brzeg', j % 3, (j // 3) % 2 == 1, ziarno=j), x + nx * (szer - 19.5) + ux * zn * 14, y + ny * (szer - 19.5) + uy * zn * 14, math.atan2(-nx, ny))
    E.ludzie(np.column_stack([q[::2, :2] + g.uniform(-3, 3, (len(q[::2]), 2)), np.full(len(q[::2]), .5)]), ziarno)


def tlo(zajete):
    """Zabudowa, parki i jachty studia z wycięciami na budynki zestawu."""
    S = sys.modules['__main__']; t = S.Teren('taras', PRZOD); S.sasiedzi_proste(t, 0.0, 3, zajete); g = E.los(15); zaj = np.asarray(zajete, float)
    x, v = g.uniform(-2300, 2300, 6500), g.uniform(100, 800, 6500); y = t.linia(x) - v; ok = (np.sin(x / 97 + 2 * np.sin(v / 71)) * np.sin(v / 53) > -.05) & ~(np.hypot(x[:, None] - zaj[:, 0], y[:, None] - zaj[:, 1]) < zaj[:, 2] + 8).any(1)
    h = g.uniform(9, 19, len(x)); N.drzewa(x[ok], y[ok], t.z(x, y)[ok], h[ok] * .42, h[ok], g, 'gesta', None, .08, 'oranzeria', .5)
    x = g.uniform(-2400, 2400, 90); y = t.linia(x) + g.uniform(70, 2200, 90); wolne = [(-80, 950, 520), (-240, 335, 230), (-1290, 220, 230), (700, 560, 380)]
    for i, (a, b) in enumerate(zip(x, y)):
        if all(math.hypot(a - p, b - q) > r for p, q, r in wolne): E.jacht(a, b, float(g.choice((24, 36, 52, 85, 130))), float(g.uniform(0, 6.28)), i, zagle=i % 3 == 0)
    return [S._dodaj(E.czesc('Zestaw · parki i jachty'))] and []


def grupa():
    fale = ((-1010, -240, 0), (-1185, -335, 3), (-1360, -225, 1), (-1535, -320, 2)); zaj = [(x, y, 150) for x, y, _ in fale] + [(-600, -10, 300), (1120, -40, 260), (930, -20, 250), (1310, -20, 250), (1120, -200, 300)]
    tlo(zaj); wyn = []
    for x, y, o in fale: postaw(lambda: fala.geometria('taras', o), x, y)
    wyn.append(E.czesc('Zestaw · Fale')); postaw(perla, -600, -10); wyn.append(E.czesc('Zestaw · Perła')); postaw(lambda: hotel_kaskada.geometria('taras'), 1120, -40); wyn.append(E.czesc('Zestaw · Kaskada'))
    postaw(lambda: hotel_zagiel.geometria('woda'), -80, 950); wyn.append(E.czesc('Zestaw · Grot i Fok'))
    lisc_palmy(R.krzywa([(470, 262), (505, 420), (590, 590), (730, 740), (920, 830)], 24)[:, :2]); postaw(lambda: krople.geometria('woda', 0, 62), -240, 334); postaw(lambda: krople.geometria('woda', 1, 70), -1290, 144); wyn.append(E.czesc('Zestaw · wille i domki'))
    return wyn


def zbuduj(teren='taras', co='grupa'):
    if co == 'grupa': return grupa() + E.zamknij_ekrany()
    if co == 'arkusze':                                                          # wszystkie odmiany w jednej scenie: wieże na lądzie, domki przy brzegu, wille na liściu
        OPIS['promien'] = 420.0; wyn = []
        for i, x in enumerate((-290, -97, 97, 290)): postaw(lambda: fala.geometria('taras', i), x, 0)
        wyn.append(E.czesc('Arkusz · Fale')); postaw(lambda: krople.geometria('woda', 0, 62), -165, 242); postaw(lambda: krople.geometria('woda', 1, 62), 172, 222); wyn.append(E.czesc('Arkusz · Krople'))
        P = np.array([(x, 700.0 + 8 * math.sin(x / 90)) for x in np.linspace(-232, 232, 17)]); A, B_ = E.odsun(P, 30, False), E.odsun(P, -30, False); W = N._ccw(np.concatenate([A, B_[::-1]])); E.profil(W, [(22, -13, E.PIASKOWIEC), (7, E.Z_WODY - .3, E.PIASKOWIEC), (0, .4, None)], True); E.pokrywa(W, .4, E.PIASKOWIEC)
        E.pokrywa(H.pas(E.odsun(P, -14, False), E.odsun(P, -22, False)), .5, E.POSADZKA); q = N._wzdluz(P, 15.0, False); E.palmy(np.column_stack([q[:, 0], q[:, 1] - 26, np.full(len(q), .5)]), (9, 14), 5, .3)
        for i, x in enumerate((-180, -108, -36, 36, 108, 180)): postaw(lambda: willa_lisc.geometria('brzeg', i % 3, i >= 3, ziarno=i), x, 711.5 + 8 * math.sin(x / 90))
        wyn.append(E.czesc('Arkusz · Liście')); return wyn + E.zamknij_ekrany()
    if co == 'fale':
        OPIS['promien'] = 420.0
        for i, x in enumerate((-290, -97, 97, 290)): postaw(lambda: fala.geometria('taras', i), x, 0)
    elif co == 'wille':
        OPIS['promien'] = 235.0
        for i, x in enumerate((-172, -103, -34, 34, 103, 172)): postaw(lambda: willa_lisc.geometria('brzeg', i % 3, i >= 3), x, 0)
    elif co == 'krople':
        OPIS['promien'] = 330.0; postaw(lambda: krople.geometria('woda', 0, 62), -160, 20); postaw(lambda: krople.geometria('woda', 1, 62), 165, 30)
    return [E.czesc('Zestaw · ' + co)] + E.zamknij_ekrany()
