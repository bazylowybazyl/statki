# PRÓBA RUCHU (nie koncepcja): prosty tor z pasami bocznymi i dwie platformy, na których widać, czy zestaw `wspolne/statki.py`
# działa: statki leżą na podporach, uchwyty dochodzą do kadłuba, pas pod prąd smuży. Wzór wywołań dla koncepcji.
import math
import warsztat as w
import statki

UCHWYT_Z = -150.0                                    # najniższy punkt statku nad osią pasa
LUZ = .5                                             # odstęp poduszek od poszycia [m]


def przeslo():
    """1892 m: prowadnice trzech pasów, cewki, ciągłe linie światła i ściana oporowa po stronie kosmosu."""
    for y, z, r, gr in ((0, -560, 330, 78), (-1550, -280, 118, 46), (1550, -280, 118, 46)):
        for s in (-1, 1):
            w.block(0, y + s * r, z - gr, 1892, gr * 1.5, gr, w.graphite)
            w.block(0, y + s * r, z, 1892, gr * .8, 14, w.steel)
            w.block(0, y + s * (r + gr * .62), z + 1, 1892, 9, 9, w.strip)
            for i in range(12): w.block(-867.2 + i * 157.67, y + s * r, z + 14, 64, gr * .62, 12, w.brass, 4)
        w.block(0, y, z - gr * .9, 1892, r * 1.1, gr * .4, w.vent)
        w.block(0, y, z - gr * .5, 1892, 16, 8, w.aqua)
    for s in (-1, 1): w.block(0, s * 1130, -695, 1892, 90, 110, w.bone)
    for x in (-709.5, -236.5, 236.5, 709.5):
        w.block(x, 0, -690, 120, 4100, 92, w.porcelain, 24, 10)
        for s in (-1, 1):
            w.beam((x, s * 1130, -640), (x, s * 1550, -340), 62, w.titan)
            w.block(x, s * 1550, -360, 150, 420, 42, w.bone, 20, 8)
    # strona kosmosu: siła odśrodkowa ok. 15 g, więc ciężka ściana oporowa z zastrzałami
    w.block(0, 2030, -520, 1892, 120, 520, w.bone, 0, 0)
    w.block(0, 1962, -330, 1892, 16, 60, w.graphite); w.block(0, 1950, -190, 1892, 12, 10, w.strip)
    for x in (-709.5, -236.5, 236.5, 709.5):
        w.block(x, 2110, -690, 150, 190, 750, w.porcelain, 28, 12)
        w.beam((x, 2150, -640), (x, 1350, -648), 74, w.titan)
    w.beam((-946, -2030, -560), (946, -2030, -560), 34, w.steel)
    o = w.czesc('Próba ruchu · przęsło'); o['rodzaj'] = 'przeslo'
    return o


class obrot:
    """Wszystko, co warsztat doda w bloku `with`, obrócone w poziomie wokół (x, y): szczęka leży wtedy płasko na skośnej burcie."""
    def __init__(self, x, y, nachylenie): self.p = x, y, math.atan(nachylenie)
    def __enter__(self): self.od = len(w.V)
    def __exit__(self, *_):
        x0, y0, a = self.p; c, s = math.cos(a), math.sin(a)
        w.V[self.od:] = [(x0 + (x - x0) * c - (y - y0) * s, y0 + (x - x0) * s + (y - y0) * c, z) for x, y, z in w.V[self.od:]]


def podpora(x, y, z0, z1, r):
    """Siłownik z poduszką pod kadłubem; poduszka ma 3 r × 2 r."""
    w.drum(x, y, z0, r, (z1 - z0) * .55, w.titan, 16); w.drum(x, y, z0 + (z1 - z0) * .5, r * .66, (z1 - z0) * .5 - r * .3, w.steel, 16)
    w.block(x, y, z1 - r * .34, r * 3.0, r * 2.0, r * .34, w.graphite, r * .3, r * .08)


# Szczęka: połowa długości i wysokości w jednostkach `gr`. Te same liczby idą do `kadlub.szczeka` i do brył.
SZCZEKA_DX, SZCZEKA_DZ = 1.45, .55


def uchwyt(k, x, zk, y0, z0, gr, strona, szukaj):
    """Ramię z podłużnicy (y0, z0) do burty kadłuba `k` na wysokości zk: rozkrok, przegub i szczęka przyłożona do poszycia."""
    q = k.szczeka(x, zk, strona, gr * SZCZEKA_DX, gr * SZCZEKA_DZ, szukaj)
    if q is None: return
    x, yk, nach, _ = q; yk += strona * LUZ
    # przegub stoi poza największą szerokością kadłuba nad ramieniem, więc ramię nie zahacza o wystające części
    najd = max(abs(k.burta(x, z, strona, gr * .5, gr * .6) or 0) for z in (zk - gr * i for i in range(4)))
    yl, zl = strona * max(abs(y0) + gr * .5, najd + gr * 1.1), z0 + (zk - z0) * .62
    for d in (-1, 1): w.beam((x + d * gr * 1.5, y0, z0 - gr * .3), (x + d * gr * .3, yl, zl), gr * .46, w.porcelain)
    w.beam((x, y0 - strona * gr * .5, z0), (x, yl - strona * gr * .3, zl), gr * .22, w.steel)
    w.beam((x, yl, zl - gr * .1), (x, yk + strona * gr * .85, zk), gr * .5, w.titan)
    w.block(x, yl, zl - gr * .42, gr * 1.2, gr * .84, gr * .84, w.graphite, gr * .25, gr * .08)
    with obrot(x, yk, nach):
        w.block(x, yk + strona * gr * .15, zk - gr * .5, gr * 2.7, gr * .3, gr, w.graphite, gr * .1, gr * .04)
        w.block(x, yk + strona * gr * .5, zk - gr * .42, gr * 2.9, gr * .44, gr * .84, w.porcelain, gr * .14, gr * .05)
        w.block(x, yk + strona * gr * .74, zk - gr * .06, gr * 2.2, gr * .06, gr * .12, w.strip)


def platforma(k, cx, dl, yp, z_dna, gr, xs, ys, zk, szukaj):
    """Rama dopasowana do kadłuba `k` (statki.kadlub): podpory pod spodem w punktach xs × ys, uchwyty na burtach na wysokości zk.
    Mały statek (kołyska): uchwyty stoją na wewnętrznej ramie tuż przy burcie, nie na podłużnicach nad szynami."""
    for s in (-1, 1):
        g = gr * (1.5 if s > 0 else 1.0)
        w.block(cx, s * yp, z_dna + gr * .5, dl, g * 1.5, gr, w.porcelain, gr * .7, gr * .2)
        w.block(cx, s * (yp + g * .78), z_dna + gr * .9, dl * .94, gr * .12, gr * .16, w.polar)
        w.block(cx, s * yp, z_dna, dl * .9, g * .9, gr * .5, w.graphite); w.block(cx, s * yp, z_dna - gr * .12, dl * .86, g * .5, gr * .14, w.aqua)
        w.block(cx + dl / 2 - gr * .2, s * yp, z_dna + gr * .8, gr * .6, g * .8, gr * .36, w.polar)
    szer = max(-k.lo[1], k.hi[1]); kolyska = yp > szer * 3; r = gr * .42
    if kolyska: y0, zp = szer + gr * 1.4, z_dna + gr * 1.25 + (k.lo[2] - z_dna) * .35
    else: y0, zp = yp, z_dna + gr * 1.4
    for x in xs:
        w.block(x, 0, z_dna + gr * .55, gr * 1.9, 2 * yp, gr * .7, w.titan, gr * .3, gr * .1)
        if kolyska:
            for s in (-1, 1): w.beam((x, s * yp * .8, z_dna + gr * 1.1), (x, s * y0, zp - gr * .5), gr * .5, w.steel); w.block(x, s * y0, z_dna + gr * 1.2, gr * 1.1, gr * .8, zp - z_dna - gr * 1.7, w.titan)
        for y in ys:
            z = k.spod(x, y, r * 1.5, r)
            if z is not None: podpora(x, y, z_dna + gr * 1.2, z - LUZ, r)
        for s in (-1, 1): uchwyt(k, x, zk, s * y0, zp, gr * (1.15 if s > 0 else .8), s, szukaj)
    if kolyska:
        for s in (-1, 1): w.block(cx, s * y0, zp - gr * .6, k.hi[0] - k.lo[0] + gr, gr * .9, gr * .6, w.porcelain, gr * .3, gr * .1)
    w.block(cx, 0, z_dna + gr * .7, dl * .8, yp * .7, gr * .25, w.vent, gr)


def platforma_mala(nazwa, kierunek):
    k = statki.kadlub(nazwa, UCHWYT_Z, kierunek)
    dl = k.hi[0] - k.lo[0]; cx = (k.lo[0] + k.hi[0]) / 2; b = max(-k.lo[1], k.hi[1]); h = k.hi[2] - k.lo[2]
    duzy, maly = dl > 200, dl < 100
    xs = [cx + dl * q for q in ((-.36, -.12, .12, .30) if duzy else (-.25, .25))]
    platforma(k, cx, min(620, max(110, dl * .94)), max(118, b * 1.12), -205, 22 if duzy else 7 if maly else 13, xs, (-b * .42, b * .42), k.lo[2] + h * (.42 if duzy else .5), dl * .05)
    return w.czesc(f"Próba ruchu · platforma {nazwa}{'' if kierunek > 0 else ' pod prąd'}")


def platforma_duza():
    platforma(statki.kadlub('atlas'), -20, 1560, 330, -430, 62, (-560, -180, 200, 560), (-150, 150), 0, 70)
    return w.czesc('Próba ruchu · platforma Atlasa')


def zbuduj(miejsce, baza):
    odcinki = {'koniec_a': (62000, 100000), 'odkryty': (-60000, 160000), 'czolo_b': (-160000, -1500), 'centrum': (-26000, -14200)}
    baza.postaw(przeslo(), [(x, 0, 0) for x in baza.przesla_od_do(*odcinki[miejsce])])
    statki.ruch(miejsce, platforma_mala, UCHWYT_Z)
    statki.platforma_okretu(miejsce, platforma_duza())
    if miejsce == 'centrum':
        baza.wytnij_rampe()
        for x in range(-24000, -9000, 2500):
            for y in (-1000, 1000): baza.swiatlo(x, y, 640, 2.8, (1500, 60), (.78, .88, 1.0))
        for x in range(-21000, 6000, 3000):                                  # wnętrze kadłuba po bokach i pod dnem kanału, przy pasach bocznych
            for y in (-2600, 2600): baza.swiatlo(x, y, -2960, 5.0, (2400, 160), (.86, .92, 1.0), na_osi=False)
