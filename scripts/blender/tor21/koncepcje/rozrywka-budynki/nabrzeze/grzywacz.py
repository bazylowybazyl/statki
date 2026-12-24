# OPERA „GRZYWACZ”
# Jeden gest: załamująca się fala. Z kanału (+Y) widać jej przekrój: na obu końcach piętra foyer w zarysie grzywacza, obwiedzione linią światła.
# Fala załamuje się ku −X, więc gracz nadlatuje na jej wnętrze: podniebienie jest ekranem na całą szerokość, pod nim scena i widownia
# pod gołym niebem. Scena stoi w muszli orkiestry z reflektorami na łuku portalu. Warga fali kończy się grzywą: ażurowe języki piany
# i świetlne smugi na grzbiecie. Tył widowni to foyer z kolumnadą i portalem od bulwaru, na jego dachu taras z basenem przelewowym.
# Podgląd ekranu w studiu: plansza 'widowisko' z nab.plansze() (kurtyna i krąg reflektora); w grze treść daje moduł propagandy.
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab

OPIS = dict(nazwa='Opera „Grzywacz”', zespol='nabrzeze', rola='dominanta', teren='taras', przod=250.0, promien=390.0, budzet=60000)
pi = math.pi
SR = np.array((20.0, 0.0, 150.0))                    # punkt w zwinięciu fali: „wnętrze”
SCENA = (120.0, 0.0)                                 # środek sceny i wachlarza widowni
POL, R0, RZAD, STOPIEN, RZEDOW = 42.0, 60.0, 9.0, 2.55, 22
PIANA = E._k('grzywacz · piana', (1.0, .90, .76), .81)      # białe światło grzywy
PERLA = E._k('grzywacz · grzbiet', (.37, .355, .325))        # grzbiet leży prosto w Słońcu: jasna porcelana wypalała się tam na biel bez kształtu
PERLA_C = E._k('grzywacz · grzbiet, pasy', (.255, .28, .295))  # chłodniejsze pasy wzdłuż fali: rysują jej zwinięcie
SMUGA = E._k('grzywacz · smuga', (.46, .39, .30), .81)       # smugi na grzbiecie świecą słabiej niż warga


def fala(H, W, ns=40, nv=17):
    """→ (zewnętrzna, wewnętrzna) siatka [w poprzek, wzdłuż profilu, 3]: profil od stopy przez grzbiet do wargi, grubość 95 → 5 m."""
    pr = np.array([(258, 0), (276, 90), (262, 200), (206, 300), (110, 362), (0, 380), (-96, 352), (-158, 288), (-176, 232)], float) * (1, H / 380.0)
    q = R.krzywa(np.column_stack([pr, 0 * pr[:, 0]]), ns)[:, :2]; t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); s /= s[-1]
    w = q + np.stack([-t[:, 1], t[:, 0]], 1) * R.wart((0, .3, .6, .85, 1), (95, 70, 36, 16, 5), s)[:, None]; V = np.linspace(-1, 1, nv); So, Si = [], []
    for v in V:
        k = 1 - .10 * v * v - .05 * v; f = lambda p: np.stack([(p[:, 0] - 60) * k + 60 - 30 * v, np.full(len(p), W / 2 * v), p[:, 1] * k], 1); So.append(f(q)); Si.append(f(w))
    return np.array(So), np.array(Si)


def powloka(So, Si):
    nv, ns = So.shape[:2]; n = E.normalne_siatki(So); n = -n if ((So - SR) * n).sum() < 0 else n
    def lico(j, i):                                                          # grzbiet: arkusze porcelany, przy wardze biel
        return K(E.BIEL if i >= ns - 3 else PERLA_C if j % 5 == 2 else PERLA, 1 - .07 * ((i // 4 + j // 4) % 2))
    plat(So, lico, ('od', tuple(SR)), 40); E.zebra_platka(So, n, 13, (3.4, 3.0), E.MUSZLA, .03, .80, 0)                             # tył: smukłe żebra bez okien, jak żyłki fali
    i0, i1 = 5, ns - 3                                                       # podniebienie: ekran od wysokości 80 m (nad portalem sceny) do wargi
    plat(Si, lambda j, i: K(E.CIEMNE if 1 <= j < nv - 2 and i0 <= i < i1 else E.MACICA), ('do', tuple(SR)), 40)
    G = Si[::-1][1:nv - 1, i0:i1 + 1]; d = SR - G; G = G + d / np.linalg.norm(d, axis=2, keepdims=True) * .8; E.ekran_z_siatki('Grzywacz, podniebienie', G, 'widowisko', .62)
    for L in (G[0], G[-1], G[:, 0], G[:, -1]): R.rura(L + (SR - L) / np.linalg.norm(SR - L, axis=1, keepdims=True) * .6, 1.3, E.ZLOTO, 4, (False, False))
    for i in range(3, G.shape[1] - 1, 4): L = G[:, i]; R.rura(L + (SR - L) / np.linalg.norm(SR - L, axis=1, keepdims=True) * .3, .45, E.CIEMNE, 3, (False, False))      # spoiny paneli ekranu
    plat(np.stack([So[:, -1], Si[:, -1]], 1), PIANA, (-1, 0, -.3), 30)                                                           # warga
    g = E.los(87)                                                            # smugi piany na grzbiecie: świetlne pasma różnej długości, biegną od wargi w górę fali
    for _ in range(30):
        j = g.uniform(.3, nv - 1.3); a = int(j); f = j - a; L = int(g.integers(3, 12)); i = np.arange(ns - 1 - L, ns); R.rura(So[a, i] * (1 - f) + So[a + 1, i] * f + (n[a, i] * (1 - f) + n[a + 1, i] * f) * .7, np.linspace(.2, .95, len(i)), SMUGA, 3, (False, False))
    grzywa(So, Si)


def grzywa(So, Si, ile=92):
    """Piana na wardze: ażurowy, postrzępiony brzeg z białych języków różnej długości, które przedłużają zwinięcie fali. Końce świecą."""
    nv = So.shape[0]; g = E.los(88); v = np.linspace(0, nv - 1, ile); pr = lambda A, q: A[int(q)] * (1 - (q - int(q))) + A[min(int(q) + 1, nv - 1)] * (q - int(q))
    for k, q in enumerate(v[:-1]):
        if g.random() < .16: continue                                        # przerwy: przez grzywę widać niebo
        a, b = pr(So[:, -1], q), pr(So[:, -1], v[k + 1]); ai, bi = pr(Si[:, -1], q), pr(Si[:, -1], v[k + 1]); t = pr(So[:, -1], q) - pr(So[:, -3], q); t /= np.linalg.norm(t); w = (ai - a); w /= max(np.linalg.norm(w), 1e-6)
        L = 10 + 44 * g.random() ** 1.7 * (1 - .4 * abs(2 * k / ile - 1)); sr = (a + b + ai + bi) / 4; szer = (b - a) * .5; kr = t + w * .55; kr /= np.linalg.norm(kr)      # język zawija się do środka
        P = np.array([[sr - szer * .46 * f + kr * L * u + w * L * .35 * u * u, sr + szer * .46 * f + kr * L * u + w * L * .35 * u * u] for u, f in ((0, 1.0), (.45, .8), (.8, .45), (1.0, .06))])
        for ku in (1, -1): plat(P + w * .4 * ku, lambda i, j: K((E.BIEL, E.BIEL, PIANA)[i]), tuple(w * ku), 50)
        if g.random() < .45: c = sr + kr * (L + 3 + 8 * g.random()) + w * L * .5; E.lampion(c, .8 + g.random() * 1.1, PIANA, 4)                # krople przed grzywą


def konce(So, Si):
    """Oba końce fali: linia gestu na obwodzie, cofnięte lico i piętra foyer tam, gdzie fala jest gruba."""
    for j, sg in ((0, -1), (-1, 1)):
        Po, Pi = So[j], Si[j]; d = Pi - Po; d /= np.linalg.norm(d, axis=1, keepdims=True); A = Po + d * 4.6; c = np.array((0, sg * 4.0, 0)); ye = float(Po[0, 1])
        plat(np.stack([Po, A], 1), E.CIEPLA, (0, sg, 0), 30); plat(np.stack([A, A - c], 1), E.BIEL, d[:-1, None], 30); plat(np.stack([A - c, Pi - c], 1), E.MACICA, (0, sg, 0), 30)
        ko, ki = int(np.argmax(A[:, 2])), int(np.argmax(Pi[:, 2])); xo = lambda z: np.interp(z, A[:ko + 1, 2], A[:ko + 1, 0]); xi = lambda z: np.interp(z, Pi[:ki + 1, 2], Pi[:ki + 1, 0])
        for L in range(30):
            z0 = L * E.WARSTWA; z1 = z0 + E.WARSTWA
            if z1 > min(A[ko, 2], Pi[ki, 2]) - 6: break
            a, b = min(xo(z0), xo(z1)) - 1.5, max(xi(z0), xi(z1)) + 1.5
            if a - b < 24: break
            y = ye - sg * 3.6; plan = np.array([(a, y), (b, y)] if sg > 0 else [(b, y), (a, y)]); polka = L % 5 == 4
            E.warstwa(plan, z0, E.WARSTWA, zamk=False, wysun=3.6, swiatlo=E.CIEPLA if polka else E.CICHA, szklo=.5 if polka else .56, okna=E.SALA2 if polka or L == 0 else E.SZKLO_C)
            if not polka: E.przegrody(plan, z0 + .1, 7.4, 3.0, 9.0)


def widownia():
    """Wachlarz pod gołym niebem: 22 rzędy czerwonych foteli, na osi i co szósty rząd przejście; z tyłu cztery warstwy foyer."""
    cx, cy = SCENA; arc = lambda r, n=28, a0=180 - POL, a1=180 + POL: nab.luk(r, r, a0, a1, n, cx, cy); lista = []
    for i in range(RZEDOW): z = i * STOPIEN; lista += [(-RZAD * i, z, E.CICHA if i % 3 == 0 else E.SPOD), (-RZAD * i, z + STOPIEN, E.POSADZKA if i % 6 == 5 else E.TKANINA[1])]
    zt = RZEDOW * STOPIEN; rt = R0 + RZAD * RZEDOW; rz = rt + 24; lista += [(-RZAD * RZEDOW, zt, E.DREWNO), (R0 - rz, zt, None)]; E.profil(arc(R0)[::-1], lista, False, 20)      # plan odwrócony: lica stopni patrzą w górę i ku scenie
    for a in (180 - POL * .5, 180.0, 180 + POL * .5):                        # przejścia promieniste: jasny pas na stopniach
        q = math.radians(a); e = np.array((math.cos(q), math.sin(q))); b = np.array((-e[1], e[0])) * 1.6
        czworokaty([[(*(np.array(SCENA) + e * (R0 + RZAD * i) - b), i * STOPIEN + STOPIEN + .06), (*(np.array(SCENA) + e * (R0 + RZAD * i) + b), i * STOPIEN + STOPIEN + .06), (*(np.array(SCENA) + e * (R0 + RZAD * (i + 1)) + b), i * STOPIEN + STOPIEN + .06), (*(np.array(SCENA) + e * (R0 + RZAD * (i + 1)) - b), i * STOPIEN + STOPIEN + .06)] for i in range(RZEDOW)], E.POSADZKA, (0, 0, 1))
    g = E.los(71); n = 1100; rz_ = g.integers(0, RZEDOW, n); a = np.radians(g.uniform(180 - POL + 1, 180 + POL - 1, n)); r = R0 + RZAD * rz_ + g.choice((2.2, 4.6, 7.0), n); E.ludzie(np.column_stack([cx + r * np.cos(a), cy + r * np.sin(a), (rz_ + 1) * STOPIEN + .1]), 72, 1.35)
    # foyer: warstwy od tyłu i po bokach, boki schodzą stopniami razem z widownią
    kon = lambda a, r: np.array(SCENA) + r * np.array((math.cos(math.radians(a)), math.sin(math.radians(a))))
    for L, (z0, h, okna, sw, sz) in enumerate(((0, 14.0, E.SALA, E.CIEPLA, .72), (14.0, 28.0, E.SZKLO_C, E.CICHA, .80), (42.0, 14.0, E.SALA2, E.CIEPLA, .62))):      # foyer: jasny parter, wysoka szklana sala z kolumnadą, piętro baru
        ri = R0 + RZAD * (z0 + h) / STOPIEN; plan = np.concatenate([[kon(180 - POL, min(ri, rz - 6))], arc(rz - 4), [kon(180 + POL, min(ri, rz - 6))]])
        E.warstwa(plan, z0, h, zamk=False, wysun=4.0, swiatlo=sw, szklo=sz, okna=okna)
        if L == 1: N.pilastry(arc(rz - 4, 44), z0 + .1, z0 + h * sz, 5.6, .9, 2.6, E.BIEL); q = arc(rz - 3.6, 28); N.tasma(q, z0 + 9.6, q, z0 + 10.8, E.SALA2)          # kolumnada i galeria w połowie wysokości
    for a in (180 - POL, 180 + POL):                                         # ściana boczna pod stopniami
        p0, p1 = kon(a, R0), kon(a, rz - 4.5); s = 1 if a < 180 else -1; czworokaty([[(*p0, 0), (*p1, 0), (*p1, zt), (*p0, STOPIEN)]], E.MUSZLA, (0, s, 0)); q0, q1 = p0 - (0, s * .3), p1 - (0, s * .3); czworokaty([[(*q0, 0), (*q1, 0), (*q1, zt), (*q0, STOPIEN)]], E.MUSZLA, (0, -s, 0))      # także od środka: widać ją znad widowni
    E.wejscie(cx - rz - 4.5, 0, 0, 180, 44, 36, 44, jezyk=18)
    # taras na dachu foyer: basen przelewowy ku nadlatującym, palmy, leżaki
    T = np.concatenate([arc(rt + 1), arc(rz - 1.2)[::-1]]); bas = np.concatenate([arc(rz - 15, 14, 164, 196), arc(rz - 3.5, 14, 164, 196)[::-1]]); E.basen(bas, zt + .05, 1.0, przelew=(-1, 0))
    E.balustrada(arc(rz - .6, 28)[::-1], zt); q = np.radians(np.concatenate([np.arange(141, 163, 4.2), np.arange(198, 220, 4.2)])); E.palma_w_donicy(np.column_stack([cx + (rz - 6) * np.cos(q), cy + (rz - 6) * np.sin(q), np.full(len(q), zt)]), (7, 11), 5)
    nab.tlum(T, 150, zt + .1, 73, 1.2); q = np.radians(np.arange(166, 195, 2.6)); E.lezaki(np.column_stack([cx + (rt + 5) * np.cos(q), cy + (rt + 5) * np.sin(q), np.full(len(q), zt + .1)]), pi)


def scena(Si):
    """Scena u stopy fali: podest, portal sceny w ścianie podniebienia, kanał orkiestry, ogrody i baseny po bokach."""
    cx, cy = SCENA; E.pokrywa(E.elipsa(54, 54, 32, cx, cy), 2.4, E.DREWNO); E.profil(E.elipsa(54, 54, 32, cx, cy), [(0, 0, E.CICHA), (0, .7, E.BIEL), (0, 2.4, None)], True)
    E.pokrywa(nab.luk(R0 - 2, R0 - 2, 180 - POL, 180 + POL, 16, cx, cy).tolist() + nab.luk(47, 47, 180 + POL, 180 - POL, 16, cx, cy).tolist(), .3, E.CIEMNE)                 # kanał orkiestry
    j = Si.shape[0] // 2; x0 = float(Si[j, 0, 0]); xf = x0 - 34.0; t = np.linspace(0, pi, 25); v = np.linspace(0, 1, 7)
    # muszla orkiestry: ćwierć kopuły z perłowym wnętrzem i złotymi żebrami, otwarta ku widowni; jej czoło to portal sceny
    M = np.stack([np.stack([xf + 32 * np.sin(q * pi / 2) + 0 * t, 64 * (1 - .42 * q * q) * np.cos(t), 2.4 + 50 * (1 - .46 * q * q) * np.sin(t) ** .9], 1) for q in v], 1); sr = (xf - 20, 0, 20)
    plat(M, lambda i, j_: K(E.ZLOTO if i % 4 == 0 else E.MACICA, 1 - .06 * (j_ % 2)), ('do', sr), 40); plat(M * (1, 1.03, 1.03) + (.8, 0, 0), E.BIEL, ('od', sr), 40); N.denko(M[:, -1], E.SALA2, (-1, 0, 0))
    F = M[:, 0]; plat(np.stack([F * (1, 1.03, 1.03) + (.8, 0, 0), F * (1, 1.06, 1.06) - (1.6, 0, 0), F * (1, 1.0, 1.0) - (1.2, 0, 0), F], 0), lambda i, j_: K((E.BIEL, E.ZLOTO, E.CIEPLA)[i]), (-1, 0, 0), 30)      # czoło portalu
    for k in range(2, 23, 2): c = F[k] * (1, .93, .93) - (3.0, 0, 0); E.skrzynki([(*c[:2], c[2] - .8)], [(1.6, 1.6, 1.6)], E.CIEMNE); E.lampion(c - (1.4, 0, .0), .75, E.LAMPA, 4)      # reflektory na łuku portalu
    for q, hh in ((-.52, 30.0), (.52, 30.0)):                                # dwie wieże światła po bokach sceny
        y = 64 * q * 1.9; N.pudla([(xf - 20, xf - 17, y - 1.5, y + 1.5, 0, hh)], E.CIEMNE, 'd'); E.skrzynki([(xf - 20.6, y, zz) for zz in np.arange(8, hh, 4.5)], [(1.0, 2.6, 1.4)], E.LAMPA)
    for r_, n_ in ((14, 9), (21, 13), (28, 17)):                             # orkiestra: trzy łuki pulpitów i muzyków, dyrygent, fortepian
        q = np.radians(np.linspace(-64, 64, n_)); pkt = np.column_stack([cx + 2 + r_ * np.cos(q), cy + r_ * np.sin(q), np.full(n_, 2.5)])
        E.ludzie(pkt, 78 + n_, 1.3); E.skrzynki(pkt - (1.3, 0, 0), [(.5, .9, 1.1)], E.CIEMNE)
    E.ludzie([(cx + 2, cy, 2.9)], 79); N.pudla([(cx + 1, cx + 3.2, cy - 1.1, cy + 1.1, 2.4, 2.9)], E.DREWNO, 'd'); N.pudla([(cx + 8, cx + 12, cy + 16, cy + 19, 2.4, 3.6)], E.CIEMNE, 'd')
    E.lampa((xf + 6, 0, 30), (.2, 0, -1), 3.0, (30, 90), (1.0, .72, .46))
    g = E.los(74)
    for s in (1, -1):                                                        # boki pod falą: ogrody z lustrem wody
        P = np.array([(40, s * 78), (150, s * 78), (150, s * 172), (40, s * 172)])[::s]; E.ogrod(nab.prostokat(52, 140, min(s * 84, s * 110), max(s * 84, s * 110)), 0, 76 + s, 9.0, (8, 15)); E.basen(E.elipsa(40, 17, 24, 96, s * 142, 2.4), .1, 1.2)
        nab.tlum(P, 70, .1, 77 + s, 1.0); E.palma_w_donicy([(x, s * 168, 0) for x in (50, 80, 110, 140)], (8, 12), 6)
    E.lampa((cx - 30, 0, 120), (.45, 0, -1), 3.2, (60, 120), (1.0, .66, .40)); E.lampa((cx - 190, 0, 150), (0, 0, -1), 1.2, (160, 260), (1.0, .62, .36))


def nabrzeze():
    E.schody(-60, 60, 250, 268, E.Z_WODY - 2, 0, 7); E.pomost([(-90, 250), (-104, 300), (-90, 352)], 6.0); E.pomost([(100, 250), (100, 330)], 6.0); nab.jacht(-122, 318, 62, 1.4, 81); nab.jacht(120, 300, 44, pi / 2, 82, zagle=True); nab.jacht(82, 318, 36, pi / 2, 83)
    nab.tlum(nab.prostokat(-150, 250, 196, 246), 160, .1, 84); nab.latarnia(-90, 352, -1.4, 8); nab.latarnia(100, 330, -1.4, 8)


def zbuduj(teren='taras', wysokosc=380.0, szerokosc=370.0):
    So, Si = fala(float(wysokosc), float(szerokosc)); wyn = []; nab.plansze()
    nab.otoczenie([(150, 0, 215), (-30, 0, 215), (0, 300, 130)])
    powloka(So, Si); konce(So, Si); wyn.append(E.czesc('Grzywacz · fala'))
    widownia(); scena(Si); wyn.append(E.czesc('Grzywacz · widownia i scena'))
    if teren != 'dol': nabrzeze(); wyn.append(E.czesc('Grzywacz · nabrzeże'))
    E.lampa((330, 0, 30), (-.5, 0, 1), 1.0, (60, 200), (1.0, .70, .46))                                                             # grzbiet fali od tyłu
    return wyn + E.zamknij_ekrany()
