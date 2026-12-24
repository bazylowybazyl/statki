# AQUAPARK „MEDUZA”
# Jeden gest: przezroczysty dzwon na smukłym trzonie, spod jego brzegu zwisa sześć wiązek zjeżdżalni, jak macki: każda wiązka to dwie rury
# (turkusowa i koralowa), które najpierw wiszą razem przy trzonie, a niżej rozchodzą się do dwóch sąsiednich basenów.
# Pod dzwonem (prawdziwa szyba) plaża pod dachem: laguna z zatoczkami dookoła wyspy palm, piasek, kabany, leżaki. Rury są w połowie ze szkła,
# nocą świecą na nich odcinki w barwie rury, wnętrze dzwonu, ciepła linia jego brzegu i turkus pod talerzem.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab

OPIS = dict(nazwa='Aquapark „Meduza”', zespol='nabrzeze', rola='dominanta', teren='taras', przod=250.0, promien=330.0, budzet=60000)
pi = math.pi
ZT = 5.0                                             # pokład basenów nad bulwarem
RB, RT = 172.0, 236.0                                # promień wianka basenów i tarasu
RURA_T = E._k('meduza · rura turkusowa', (.035, .40, .46)); RURA_K = E._k('meduza · rura koralowa', (.78, .17, .10))
SWIECI_K = E._k('meduza · odcinek koralowy', (1.0, .26, .13), .81)
PIASEK = E._k('meduza · piasek', (.66, .52, .33)); PIASEK_M = E._k('meduza · mokry piasek', (.42, .33, .21))
gl = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def pierscien(r0, r1, z, m, n=48, a0=0.0, a1=2 * pi, ku=(0, 0, 1)):
    """Pierścień między promieniami r0 i r1 (liczby albo tablice po kącie, n + 1 wartości)."""
    a = np.linspace(a0, a1, n + 1); z = np.broadcast_to(np.asarray(z, float), (2,)); plat(np.stack([np.stack([np.broadcast_to(r, a.shape) * np.cos(a), np.broadcast_to(r, a.shape) * np.sin(a), np.full(n + 1, zz)], 1) for r, zz in ((r0, z[0]), (r1, z[1]))], 0), m, ku, 30)


def trzon(zp, n=32):
    """Trzon: gładka łodyga z szesnastoma białymi żebrami, między nimi ciemne szkło z jasnymi pasami pięter; kielich pod talerzem i stopa.
    To nie stos talerzy: piętra widać tylko jako światło w szczelinach."""
    r = lambda t: 17 + 27 * t ** 3.2 + 13 * (1 - t) ** 4; nt = 34; t = np.linspace(0, 1, nt); z = ZT + (zp - 6 - ZT) * t; a = np.arange(n + 1) * 2 * pi / n
    P = np.stack([np.stack([r(q) * np.cos(a), r(q) * np.sin(a), np.full(n + 1, zz)], 1) for q, zz in zip(t, z)], 1)                       # [kąt, wysokość]
    plat(P, lambda i, j: K(E.MUSZLA, 1 - .04 * (j % 2)) if i % 2 == 0 or j < 2 or j >= nt - 3 else K(E.SALA2 if j % 6 == 3 else E.SZKLO_C), ('od', (0, 0, zp / 2)), 1.0)
    for i in range(0, n, 2):                                                 # żebra: wypukłe listwy na białych polach
        A, B = P[i, 1:-1], P[i + 1, 1:-1]; sr = (A + B) / 2; e = sr * (1, 1, 0); e /= np.linalg.norm(e, axis=1, keepdims=True); plat(np.stack([A, sr + e * 2.4, B], 0), E.BIEL, ('od', (0, 0, zp / 2)), 20)
    for zz, m in ((z[8], E.CIEPLA), (z[17], E.CIEPLA), (z[26], E.CIEPLA)):   # trzy obrączki światła: skala i nocna sylwetka
        q = float(r((zz - ZT) / (zp - 6 - ZT))); N.obrotowa(0, 0, [(zz - 1.2, q + 1.0, E.SPOD), (zz - 1.0, q + 4.6, m), (zz - .3, q + 4.6, E.BIEL), (zz + .9, q + 4.2, E.BIEL), (zz + .9, q + 1.0, None)], n)
    for k in (-90, 90): E.wejscie(0, math.copysign(r(0) + 6.5, k), ZT, k, 20, 13.5, 12, jezyk=7)


def talerz(zp, rd):
    """Talerz plaży: od spodu misa z pierścieniami światła i turkusem w zagłębieniu, na brzegu ciepła linia gestu. Na wierzchu piasek w dwóch
    tonach, mokry pas przy wodzie, laguna z zatoczkami i grzywkami fal, wyspa wysokich palm, kabany, leżaki w grupach, bary."""
    N.obrotowa(0, 0, [(zp - 7, 42, E.SPOD), (zp - 5.2, 78, E.CICHA), (zp - 4.9, 82, E.SPOD), (zp - 3.6, 112, E.TURKUS), (zp - 3.2, 118, E.SPOD), (zp - 1.6, rd - 6, E.ZLOTO), (zp - .9, rd - 1.5, E.CIEPLA), (zp + 3.4, rd + 2.4, E.BIEL), (zp + 4.6, rd + 2.4, E.BIEL), (zp + 4.6, rd - .6, None)], 96)
    z = zp + 1.2; n = 96; a = np.linspace(0, 2 * pi, n + 1); brzeg = 98 + 7 * np.sin(a * 5 + .6) + 3.5 * np.sin(a * 11); wyspa = 43 + 4 * np.sin(a * 4 + 1.0) + 2 * np.sin(a * 9)
    pierscien(rd - .6, 122 + 5 * np.sin(a * 7), z, PIASEK, n); pierscien(122 + 5 * np.sin(a * 7), brzeg + 5, z, E.PIASKOWIEC, n); pierscien(brzeg + 5, brzeg, (z, z - .1), PIASEK_M, n)
    pierscien(brzeg, brzeg - 11, (z - .1, z - .5), E.PRZELEW, n); pierscien(brzeg - 11, wyspa + 14, z - .5, E.BASEN, n); pierscien(wyspa + 14, wyspa + 5, (z - .5, z - .3), E.PRZELEW, n)
    pierscien(wyspa + 5, wyspa, (z - .3, z + .1), PIASEK_M, n); pierscien(wyspa, wyspa - 5, (z + .1, z + .6), PIASEK, n)
    for k, (dr, a0) in enumerate(((-3.2, .2), (-6.5, 1.9), (-4.6, 3.6), (-7.5, 5.0))):                                         # grzywki fal przy brzegu
        m = (a >= a0) & (a <= a0 + 1.05); q = a[m]; rr = brzeg[m] + dr + .8 * np.sin(q * 20); plat(np.stack([np.stack([(rr + w) * np.cos(q), (rr + w) * np.sin(q), np.full(len(q), z - .2)], 1) for w in (0, .9)], 0), E.BIEL, (0, 0, 1), 30)
    E.ogrod(np.stack([(wyspa[:-1] - 5.5) * np.cos(a[:-1]), (wyspa[:-1] - 5.5) * np.sin(a[:-1])], 1)[::4], z + .6, 91, 6.5, (13, 27), podszyt=.9)
    g = E.los(92); q = g.uniform(0, 2 * pi, 330); r = g.uniform(104, rd - 6, 330); E.ludzie(np.column_stack([r * np.cos(q), r * np.sin(q), np.full(330, z + .05)]), 93)
    q = g.uniform(0, 2 * pi, 90); r = g.uniform(58, 88, 90); E.ludzie(np.column_stack([r * np.cos(q), r * np.sin(q), np.full(90, z - 1.3)]), 94)          # w wodzie widać głowy i ramiona
    for k in range(12):                                                      # grupy leżaków pod parasolem i kabany na przemian
        f = k * pi / 6 + .26; c = np.array(((rd - 20) * math.cos(f), (rd - 20) * math.sin(f), z + .05)); t = np.array((-math.sin(f), math.cos(f), 0)); e = np.array((math.cos(f), math.sin(f), 0))
        if k % 2:
            with N.obrot_z(c[0], c[1], c[2], f): N.pudla([(-3.4, 3.4, -4.2, 4.2, 0, .5)], E.BIEL, 'd'); N.pudla([(q1 - .14, q1 + .14, q2 - .14, q2 + .14, .5, 4.0) for q1 in (-3.2, 3.2) for q2 in (-4, 4)], E.BIEL, 'dg'); N.pudla([(-3.7, 3.7, -4.5, 4.5, 4.0, 4.3)], E.TKANINA[(0, 2, 3)[k // 2 % 3]], ''); N.pudla([(-2.2, 2.2, -3.0, 3.0, .5, 1.0)], E.TKANINA[0], 'd')
        else:
            E.lezaki([c + t * d - e * w for d in (-6.6, -4.4, -2.2, 2.2, 4.4, 6.6) for w in (0,)], f + pi); E.parasole([c + t * d + e * 1.2 for d in (-5.5, 0, 5.5)], 3.0, 2.8, (0, 2, 3), 95 + k)
    q = np.arange(pi / 12, 2 * pi, pi / 6); E.palmy(np.column_stack([(rd - 9) * np.cos(q), (rd - 9) * np.sin(q), np.full(12, z)]), (11, 17), 96, 0); q = g.uniform(0, 2 * pi, 14); E.palmy(np.column_stack([116 * np.cos(q), 116 * np.sin(q), np.full(14, z)]), (8, 13), 97, 0)
    for q in np.arange(0, 2 * pi, pi / 3): c = np.array(((rd - 36) * math.cos(q + .52), (rd - 36) * math.sin(q + .52))); N.obrotowa(*c, [(z, 5.5, E.CICHA), (z + .4, 5.5, E.SALA), (z + 3.2, 5.5, E.BIEL), (z + 3.9, 7.4, E.BIEL), (z + 4.3, 6.6, E.BIEL), (z + 4.4, 0, None)], 10)      # bary na piasku
    return z


def dzwon(zp, rd, H, n=96):
    """Dzwon: szyba w 96 polach na obwodzie i 15 pasach, dwanaście żeber głównych i dwanaście cienkich, brzeg karbowany jak płaszcz meduzy,
    na czubku mały zwornik. Lampa w środku jest przygaszona, żeby korona nie wypalała obrazu."""
    a = np.arange(n) * 2 * pi / n; h = H - zp; ts = np.array([0, .05, .10, .17, .24, .32, .40, .485, .57, .65, .73, .80, .87, .925, .965]); k = R.wart((0, .10, .24, .40, .57, .73, .87, .965), (1.0, 1.035, 1.045, 1.0, .885, .69, .43, .16), ts); f = R.wart((0, .10, .24, .40, .57), (.030, .024, .016, .008, 0), np.minimum(ts, .57))
    P = np.array([np.stack([rd * kk * (1 + ff * np.cos(a * 12)) * np.cos(a), rd * kk * (1 + ff * np.cos(a * 12)) * np.sin(a), np.full(n, zp + 4.6 + (h - 4.6) * t)], 1) for t, kk, ff in zip(ts, k, f)])
    R.siec(P, K(E.w.galeria), zv=True, kat=40.0, odwroc=True)
    for i in range(0, n, 4): gr = i % 8 == 0; R.rura(P[:, i] * (1.006, 1.006, 1), np.linspace(1.7, .7, len(ts)) * (1 if gr else .5), E.BIEL, 5 if gr else 3, (False, False))
    for j in (4, 8, 11): q = P[j] * (1.006, 1.006, 1); plat(np.stack([q - (0, 0, .7), q + (0, 0, .7)], 0), E.ZLOTO, ('od', (0, 0, zp)), 30, zv=True)
    N.obrotowa(0, 0, [(P[-1, 0, 2] - .6, rd * .168, E.CICHA), (P[-1, 0, 2] + 1.2, rd * .166, E.BIEL), (H - 1.5, rd * .07, E.BIEL), (H, 0, None)], 24)
    E.lampa((0, 0, H - 30), (0, 0, -1), 2.4, (150, 150), (1.0, .70, .44))


def rura_barw(P, r, barwa, n=8):
    """Rura po krzywej z barwą na odcinek: barwa(i) → materiał odcinka i."""
    P = np.asarray(P, float); T, U, V = R.osie(P, (0, 0, 1)); a = 2 * pi * (np.arange(n) + .5) / n; k = np.stack([np.cos(a), np.sin(a)], 1); R.loft(P, U, V, lambda i: k * r, lambda i, j: barwa(i), 60.0, (False, True))


def zjezdzalnie(zp, rd, wiazek=6, seg=56):
    """Macki: sześć wiązek po dwie rury. Start przy bramce na plaży pod dzwonem, potem rury wiszą razem i skręcają się wokół trzonu,
    w dolnej połowie rozchodzą się do dwóch sąsiednich basenów. Turkusowa jest grubsza (pontony), koralowa cieńsza i szybsza.
    Co drugi odcinek jest z szyby, co ósmy świeci w barwie rury (nocna sylwetka macek)."""
    s = np.linspace(0, 1, seg + 1); z = ZT + 1.6 + (zp + 2.6 - ZT) * (1 - s) ** 1.12; konce = []
    for b in range(wiazek):
        fb = b * 2 * pi / wiazek + pi / 12 + pi / wiazek                     # między basenami b i b + 1
        for zn, rr, m, sw in ((-1, 2.7, RURA_T, E.TURKUS), (1, 2.0, RURA_K, SWIECI_K)):
            f = fb + .85 * np.sin(pi * s) ** 1.3 * (1 - .35 * s) + zn * (pi / wiazek) * gl(.42, 1.0, s) + zn * .085 * np.sin(s * pi * 7) * (1 - gl(.35, .7, s)) * gl(0, .12, s)
            r = (rd - 9) + (RB + 3 - rd + 9) * s ** 2.4 - 66 * np.sin(pi * s ** .8) ** 1.4 * (1 - .3 * s) + zn * 2.6 * np.cos(s * pi * 7) * (1 - gl(.35, .7, s)) * gl(0, .12, s)
            P = np.stack([r * np.cos(f), r * np.sin(f), z], 1); rura_barw(P, rr, lambda i, m=m, sw=sw, zn=zn: sw if (i + (0 if zn > 0 else 5)) % 10 == 0 else E.w.galeria if (i + (0 if zn > 0 else 5)) % 10 in (4, 5, 6) else m); konce.append(P[-1])
            k = seg - 9; R.rura([(P[k, 0], P[k, 1], ZT), P[k] - (0, 0, rr * .9)], .5, E.BIEL, 4, (False, False))                 # jedna podpora przy basenie, wyżej rura wisi na cięgnach
            for k in (seg // 5, seg * 3 // 5): R.rura([P[k] + (0, 0, rr), (P[k, 0] * .93, P[k, 1] * .93, min(P[k, 2] + 26, zp - 4))], .22, E.BIEL, 3, (False, False))
            if zn < 0: j = seg * 2 // 5; q = P[j] * (1, 1, 0); q /= np.linalg.norm(q); R.rura([(*(q[:2] * 30), z[j] + 9), P[j] + (0, 0, 1.2)], .35, E.BIEL, 4, (False, False))      # cięgno od trzonu
        # bramka startu na plaży: dwa słupki, markiza w barwach rur, kolejka
        c = np.array(((rd - 11) * math.cos(fb), (rd - 11) * math.sin(fb), zp + 1.25))
        with N.obrot_z(c[0], c[1], c[2], fb): N.pudla([(-1.0, 1.0, -5.2, -4.6, 0, 5.4), (-1.0, 1.0, 4.6, 5.2, 0, 5.4)], E.BIEL, 'd'); N.pudla([(-1.6, 1.6, -5.6, 0, 5.4, 6.3)], RURA_T, ''); N.pudla([(-1.6, 1.6, 0, 5.6, 5.4, 6.3)], RURA_K, ''); N.pudla([(-9, -1.5, -4.4, 4.4, 0, .35)], E.DREWNO, 'd')
        g = E.los(140 + b); E.ludzie(np.column_stack([c[0] - math.cos(fb) * g.uniform(2, 16, 14) + g.uniform(-2, 2, 14), c[1] - math.sin(fb) * g.uniform(2, 16, 14) + g.uniform(-2, 2, 14), np.full(14, c[2] + .05)]), 150 + b)
    # obręcz w talii macek: kładka widokowa na sześciu cięgnach, trzyma wiązki i rysuje skalę
    j = seg * 2 // 5; zo = float(z[j]) - 4.0; ro = 96.0; N.obrotowa(0, 0, [(zo - 1.0, ro - 2.2, E.CICHA), (zo - 1.0, ro + 2.2, E.BIEL), (zo + .2, ro + 2.6, E.BIEL), (zo + 1.4, ro + 2.6, E.BIEL), (zo + 1.4, ro + 2.2, E.POSADZKA), (zo + .1, ro - 2.2, None)], 48)
    N.obrotowa(0, 0, [(zo + 1.4, ro - 2.2, E.BIEL), (zo + .1, ro - 2.2, E.BIEL), (zo - 1.0, ro - 2.2, None)], 48)
    for q in np.arange(wiazek) * 2 * pi / wiazek + .3: e = np.array((math.cos(q), math.sin(q), 0)); R.rura([e * 26 + (0, 0, zo - .2), e * (ro - 2) + (0, 0, zo - .2)], [1.6, 1.0], E.BIEL, 5, (False, False))
    g = E.los(160); q = g.uniform(0, 2 * pi, 70); E.ludzie(np.column_stack([ro * np.cos(q), ro * np.sin(q), np.full(70, zo + .15)]), 161)
    return np.array(konce)


def taras():
    """Pokład przy ziemi: sześć basenów-lądowisk, leniwa rzeka dookoła, plaże z leżakami, palmy i ludzie."""
    E.warstwa(E.elipsa(RT, RT - 10, 56), 0, ZT, .30, 3.0, swiatlo=E.CIEPLA); z = ZT + .05
    pierscien(RT - 26, RT - 16, z + .12, E.BASEN, 56); pierscien(RT - 27.2, RT - 26, (z + .5, z + .5), E.BIEL, 56); pierscien(RT - 16, RT - 14.8, (z + .5, z + .5), E.BIEL, 56)             # leniwa rzeka
    for i in range(6):
        f = i * pi / 3 + pi / 12; c = (RB * math.cos(f), RB * .97 * math.sin(f)); bas = E.faluj(E.elipsa(27, 46, 28, *c, 2.2, f), 3.5, 3, i * 1.3); E.basen(bas, z, 1.3); E.plaza_basenowa(bas, z + .1, 8.0, 2.8, 1, 100 + i, f)
        nab.tlum(E.odsun(bas, 9.0, True), 46, z + .05, 110 + i, .5); q = f + pi / 6; E.ogrod(E.elipsa(15, 26, 14, 150 * math.cos(q), 146 * math.sin(q), 2.0, q), z, 120 + i, 7.5, (7, 13), podszyt=.8)
    g = E.los(97); a = g.uniform(0, 2 * pi, 260); r = g.uniform(60, RT - 30, 260); E.ludzie(np.column_stack([r * np.cos(a), r * np.sin(a) * .96, np.full(260, z)]), 98)
    a = np.arange(0, 2 * pi, pi / 14); E.palmy(np.column_stack([(RT - 8) * np.cos(a), (RT - 18) * np.sin(a), np.full(len(a), z)]), (9, 14), 99, .3)
    for k, (x0, x1) in enumerate(((-34, 34),)): E.schody(x0, x1, RT - 9, RT + 3, 0, ZT, 4)                                          # ku wodzie
    for k in (1, -1): E.schody(k * 150 - 20, k * 150 + 20, RT - 78, RT - 66, 0, ZT, 4) if False else None
    E.schody(-46, 46, 250, 266, E.Z_WODY - 2, 0, 6); E.pomost([(70, 250), (78, 300), (64, 344)], 5.5); nab.jacht(96, 310, 46, 1.45, 131); nab.jacht(44, 322, 34, 1.7, 132, zagle=True); nab.latarnia(64, 344, -1.4, 8); nab.tlum(nab.prostokat(-120, 120, 232, 248), 60, .1, 133)


def zbuduj(teren='taras', wysokosc=345.0, promien_dzwonu=146.0, wiazek=6):
    H, rd = float(wysokosc), float(promien_dzwonu); zp = round(H * .62 / E.WARSTWA) * E.WARSTWA + 6; wyn = []
    nab.otoczenie([(0, 0, 246), (60, 300, 80)])
    dzwon(zp, rd, H); wyn.append(E.czesc('Meduza · dzwon'))
    trzon(zp); talerz(zp, rd); wyn.append(E.czesc('Meduza · trzon i plaża pod dachem'))
    zjezdzalnie(zp, rd, int(wiazek)); wyn.append(E.czesc('Meduza · zjeżdżalnie'))
    taras(); wyn.append(E.czesc('Meduza · baseny'))
    for q in np.arange(pi / 4, 2 * pi, pi / 2): E.lampa((250 * math.cos(q), 250 * math.sin(q), 14), (-math.cos(q) * .8, -math.sin(q) * .8, .75), 1.5, (80, 26), (1.0, .72, .50))
    E.lampa((0, 0, ZT + 4), (0, 0, 1), 1.3, (150, 150), (.55, .85, 1.0))                                                           # macki od dołu: chłodne światło basenów
    return wyn + E.zamknij_ekrany()
