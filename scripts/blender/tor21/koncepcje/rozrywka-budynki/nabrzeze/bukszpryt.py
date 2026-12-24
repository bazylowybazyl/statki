# MARINA Z KLUBEM „BUKSZPRYT”
# Jeden gest: wspornik wyniesiony nad wodę, 275 m bez podpory, na końcu okrągły taras z basenem o szklanym dnie (turkus widać z mariny).
# Na lądowej części trzy muszle dachu, każda wyższa od poprzedniej, skręcone i niesymetryczne, otwarte ku wodzie. Pod wspornikiem wejście klubu. To wspornik, nie statek: bez masztów i takielunku, pokład schodzi tarasami co 3,5 m.
# Bulwar przechodzi pod wspornikiem. Palce mariny (palec_mariny.py) są osobnymi częściami powtarzalnymi; basen osłaniają dwa falochrony.
import math
import numpy as np
from mathutils import Matrix
import elementy as E
from elementy import N, R, K, plat, czworokaty
import nab
import palec_mariny

OPIS = dict(nazwa='Klub mariny „Bukszpryt”', zespol='nabrzeze', rola='dominanta', teren='taras', przod=20.0, promien=380.0, budzet=60000)
pi = math.pi
Y0, Y1 = -210.0, 230.0                               # tył klubu i koniec wspornika
ZD, SKOK = 46.0, 3.5                                 # pokład przy muszlach i stopień tarasu
T_LAD = .375                                         # do tego miejsca bryła stoi na ziemi
gl = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


class Belka:
    def __init__(self, wznios=74.0):
        self.w = wznios; self.kmax = int((wznios - 7.5) // SKOK); self.zt = ZD + self.kmax * SKOK                           # najwyższy taras
    def y(self, t): return Y0 + (Y1 - Y0) * np.asarray(t, float)
    def t(self, y): return (np.asarray(y, float) - Y0) / (Y1 - Y0)
    def g(self, t): return np.minimum(ZD + self.w * np.asarray(t, float) ** 2.2, self.zt)                                 # linia pokładu
    def b(self, t): return 52 * (1 - np.asarray(t, float) ** 3) + 5 + 23 * gl(.86, 1.0, t)                                                       # pół szerokości
    def dol(self, t): t = np.asarray(t, float); tau = np.clip((t - T_LAD) / (1 - T_LAD), 0, 1); return np.where(t < T_LAD, 0.0, self.g(t) - (32 * (1 - tau) ** 1.3 + 7)), tau
    def yk(self, k): return float(self.y((SKOK * k / self.w) ** (1 / 2.2))) if k > 0 else Y0                               # początek tarasu k
    def taras(self, y): return ZD + SKOK * np.clip(np.floor((self.g(self.t(y)) - ZD) / SKOK + 1e-6), 0, self.kmax)


def bryla(B):
    """Boki i spód: pod krawędzią pokładu linia gestu, niżej dwa pasy okien restauracji, brzuch gładki."""
    nt = 45; t = np.linspace(0, 1, nt); y, g, b = B.y(t), B.g(t), B.b(t); d, tau = B.dol(t); D = g - d; kil = b * .80 * (1 - gl(0, .30, tau)); lad = tau <= 0
    z6 = g - 6.2 - .40 * (D - 6.2); x9 = np.where(lad, b * .88, kil + (b * .86 - kil) * .62); z9 = np.where(lad, d + .07 * D, d + .26 * D)
    W = [(b, g + 1.3), (b, g - .6), (b - .8, g - .6), (b - .8, g - 4.8), (b + .6, g - 4.8), (b + .6, g - 6.2), (b * .93, z6), (b * .93 + 1.4, z6), (b * .93 + 1.4, z6 - 1.4), (x9, z9), (kil, d)]
    P = np.stack([np.stack([x, y, z], 1) for x, z in W], 1)
    def barwa(i, j):
        if j == 8: return K((E.BIEL if i % 3 == 0 else E.SALA2 if i % 6 in (1, 2) else E.SZKLO_C) if lad[i] else E.SZKLO_C if tau[i] < .46 else E.MUSZLA, 1 - .05 * (i % 2))      # ląd: wysoka sala w białych ramach
        if j == 9: return K(E.KAMIEN if lad[i] else E.CICHA if i % 6 == 3 else E.MUSZLA)
        return K((E.BIEL, E.SPOD, E.CIEPLA, E.BIEL, E.BIEL, E.SALA2 if tau[i] < .55 else E.SZKLO_C, E.BIEL, E.BIEL)[j])                 # pas restauracji świeci ciągle, bez mozaiki
    for s in (1, -1): plat(P * (s, 1, 1), barwa, (s, 0, -.25), 34)
    m = (kil > .5) & (d > 0)
    if m.any(): m[max(int(np.argmax(m)) - 1, 0)] = True                     # spód zaczyna się już przy ziemi: bez szczeliny w miejscu oderwania
    if m.sum() > 1: plat(np.stack([P[m, 10] * (-1, 1, 1), P[m, 10]], 1), E.SPOD, (0, 0, -1), 30)
    N.denko(np.concatenate([P[0], (P[0] * (-1, 1, 1))[::-1]]), E.MUSZLA, (0, -1, 0)); N.denko(np.concatenate([P[-1], (P[-1] * (-1, 1, 1))[::-1]]), E.BIEL, (0, 1, 0))
    N.pilastry(np.array([(52, Y0 + 12), (56, B.yk(2) - 6)]), 2, ZD - 8, 15.0, 1.0, 2.4, E.BIEL); N.pilastry(np.array([(-56, B.yk(2) - 6), (-52, Y0 + 12)]), 2, ZD - 8, 15.0, 1.0, 2.4, E.BIEL)
    E.wejscie(0, Y0 - .5, 0, -90, 40, 30, 36, jezyk=14); E.lampa((0, 30, 4), (0, .25, 1), 1.6, (60, 120), (1.0, .66, .40))
    for s in (1, -1):                                                        # tarasy sali po bokach cokołu: płyta, balustrada, parasole, ludzie
        q = np.array([(s * 56, Y0 + 26), (s * 66, Y0 + 30), (s * 68, -92), (s * 57, -84)])[::s]; E.profil(q, [(0, 13.6, E.SPOD), (.6, 13.6, E.CIEPLA), (.9, 14.2, E.BIEL), (.9, 16.4, E.BIEL), (.4, 16.4, E.BIEL), (.4, 15.2, None)], True); E.pokrywa(q, 15.2, E.DREWNO); E.pokrywa(q, 13.6, E.SPOD, True)
        E.parasole([(s * 62, y, 15.2) for y in np.arange(Y0 + 38, -92, 13.0)], 2.6, 2.6, (0, 2), 206 + s); nab.tlum(q, 34, 15.3, 207 + s, 1.0); N.pudla([(s * 58 - 1, s * 58 + 1, y - 1, y + 1, 0, 13.6) for y in (Y0 + 40, -150, -100)], E.BIEL, 'dg')


def wejscie_klubu(B):
    """Pod wspornikiem: portal klubu w miejscu, gdzie brzuch odrywa się od ziemi, ciepło oświetlone schody, dwa pawilony baru i zejście do mariny."""
    y0 = float(B.y(T_LAD)) + 6; E.wejscie(0, y0, 0, 90, 38, 19, 24, akcent=E.CIEPLA, jezyk=0)
    for i in range(5): N.pudla([(-34 + i * 2.2, 34 - i * 2.2, y0 + 3, y0 + 16 - i * 2.4, 0, .5 + i * .45)], E.PIASKOWIEC, 'd'); czworokaty([[(-34 + i * 2.2, y0 + 16 - i * 2.4 + .02, i * .45), (34 - i * 2.2, y0 + 16 - i * 2.4 + .02, i * .45), (34 - i * 2.2, y0 + 16 - i * 2.4 + .02, i * .45 + .3), (-34 + i * 2.2, y0 + 16 - i * 2.4 + .02, i * .45 + .3)]], E.CIEPLA, (0, 1, 0))
    for s in (1, -1):
        N.obrotowa(s * 62, y0 + 26, [(0, 9.0, E.CICHA), (.4, 9.0, E.SALA), (4.6, 9.0, E.BIEL), (5.4, 13.0, E.BIEL), (6.0, 12.0, E.MUSZLA), (8.2, 3.0, E.ZLOTO), (8.6, 0, None)], 16); E.parasole([(s * 62 + 15 * math.cos(q), y0 + 26 + 15 * math.sin(q), 0) for q in np.arange(0, 6.2, 1.05)], 2.6, 2.6, (0, 1, 3), 262 + s)
        E.palma_w_donicy([(s * x, y0 + 46, 0) for x in (24, 44, 84)], (8, 12), 264 + s)
    nab.tlum(nab.prostokat(-90, 90, y0 + 4, y0 + 58), 150, .1, 266, 1.0); nab.lawki([(x, y0 + 52, .05) for x in (-70, -34, 34, 70)], 0.0, E.TKANINA[2], 6.0)
    ys = np.arange(y0 + 30, Y1 - 60, 22.0); tt = B.t(ys); d, _ = B.dol(tt); czworokaty([[(-1.4, y, zz + .05), (1.4, y, zz + .05), (1.4, y + 9, z2 + .05), (-1.4, y + 9, z2 + .05)] for y, zz, z2 in zip(ys, d - .3, B.dol(B.t(ys + 9))[0] - .3)], E.CIEPLA, (0, 0, -1))      # lampy na brzuchu


def lyzka(B):
    """Koniec wspornika: okrągły taras z basenem o szklanym dnie. Dno świeci turkusem ku wodzie i marinie, krawędź przelewa się dookoła,
    z tyłu bar pod muszlą, palmy i leżaki. To miejsce, po które wchodzi się na 112 m."""
    yc, z, r = Y1 - 14.0, B.zt, 31.0
    N.obrotowa(0, yc, [(z - 7.2, .02, E.BASEN), (z - 6.2, r - 14, E.BIEL), (z - 5.6, r - 8, E.BIEL), (z - 5.0, r - 5.5, E.TURKUS), (z - 4.2, r - 3.5, E.BIEL), (z - 3.4, r - 1.0, E.PRZELEW), (z + .55, r, E.BIEL), (z + .55, r - .9, None)], 40)
    E.pokrywa(E.elipsa(r - .9, r - .9, 40, 0, yc), z + .1, E.DREWNO); bas = nab.luk(r - 2.2, r - 2.2, -38, 218, 30, 0, yc); E.pokrywa(bas, z + .5, E.BASEN); q = E.elipsa(11, 8, 16, 0, yc + 6); E.pokrywa(q, z + .52, E.BASEN_C)
    N.tasma(nab.luk(r - .9, r - .9, -38, 218, 30, 0, yc)[::-1], z + .1, nab.luk(r - .9, r - .9, -38, 218, 30, 0, yc)[::-1], z + .55, E.BIEL)
    g = E.los(270); a = g.uniform(-.5, 3.6, 30); rr = g.uniform(4, r - 5, 30); E.ludzie(np.column_stack([rr * np.cos(a), yc + rr * np.sin(a), np.full(30, z - .75)]), 271)                  # w wodzie
    N.obrotowa(0, yc - r + 5, [(z + .1, 6.5, E.CICHA), (z + .5, 6.5, E.SALA), (z + 3.6, 6.5, E.BIEL), (z + 4.3, 10.5, E.BIEL), (z + 4.8, 9.6, E.MUSZLA), (z + 6.6, 2.2, E.ZLOTO), (z + 7.0, 0, None)], 14)      # bar
    E.palma_w_donicy([(s * x, yc - r + y, z + .1) for s in (1, -1) for x, y in ((11, 4), (19, 11), (25, 20))], (7, 10), 272, 1.3); E.lezaki([(s * x, yc - r + 13, z + .15) for s in (1, -1) for x in (5, 8, 11)], pi / 2)
    nab.tlum(nab.prostokat(-16, 16, yc - r + 1, yc - r + 16), 24, z + .15, 273, .6)
    E.lampa((0, yc, z - 9), (0, 0, -1), 1.5, (44, 44), (.25, .85, 1.0))                                                           # turkus z dna pada na wodę mariny



def poklad(B):
    """Tarasy co 3,5 m: drewno, leżaki i parasole, palmy w donicach, ludzie; na końcu basen przelewający się ku lagunie."""
    g = E.los(201)
    for k in range(B.kmax + 1):
        y0, y1 = B.yk(k), (B.yk(k + 1) if k < B.kmax else Y1 - 2.0); z = ZD + k * SKOK; ys = np.linspace(y0, y1, 5); b = B.b(B.t(ys)) - 1.0
        plan = np.concatenate([np.stack([b, ys], 1), np.stack([-b, ys], 1)[::-1]]); E.pokrywa(plan, z, E.DREWNO if k % 2 else E.POSADZKA)
        if k < B.kmax: bb = float(B.b(B.t(y1))) - 1.0; czworokaty([[(-bb, y1, z), (bb, y1, z), (bb, y1, z + SKOK * .82), (-bb, y1, z + SKOK * .82)], [(-bb, y1, z + SKOK * .82), (bb, y1, z + SKOK * .82), (bb, y1, z + SKOK), (-bb, y1, z + SKOK)]], np.array([K(E.BIEL), K(E.CICHA)]), (0, -1, 0))
        if k < 3: continue                                                   # niżej stoją muszle
        if k == B.kmax:
            nab.tlum(plan, 30, z + .1, 210, .8); E.lezaki([(x, y0 + 3.5, z + .1) for x in np.arange(-b[0] + 5, b[0] - 4, 3.2)], pi / 2); continue          # dalej okrągły taras z basenem (lyzka)
        n = max(2, int((b[0] * 2 - 8) / 6.5)); xs = np.linspace(-b[0] + 5, b[0] - 5, n); ym = (y0 + y1) / 2
        if y1 - y0 > 9: E.lezaki([(x, ym + 1, z + .1) for x in xs], pi / 2); E.parasole([(x + 1.6, ym - 1.2, z + .1) for x in xs[::2]], 2.4, 2.6, (0, 2, 3), 211 + k)
        nab.tlum(plan, int(10 + (y1 - y0) * .9), z + .1, 220 + k, .8)
        if k % 2: E.palma_w_donicy([(s * (b[0] - 3.2), y0 + 2.6, z) for s in (1, -1)], (6, 9), 230 + k, 1.2)


def muszle(B):
    """Trzy muszle dachu, od najmniejszej z przodu do największej z tyłu. W największej sala klubu za prawdziwą szybą."""
    for k, (ym, r, h, L) in enumerate(((-58.0, 31.0, 56.0, 62.0), (-100.0, 41.0, 92.0, 84.0), (-146.0, 50.0, 131.0, 58.0))):
        z0 = float(B.taras(ym)); psi, kx, ky, asym = ((.17, .10, .14, .24), (-.14, -.13, .08, -.27), (.09, .07, .20, .20))[k]; c_, s_ = math.cos(psi), math.sin(psi)
        def skret(P, ym=ym, z0=z0, kx=kx, ky=ky, c_=c_, s_=s_): x, y, dz = P[:, 0], P[:, 1] - ym, np.maximum(P[:, 2] - z0, 0); return np.column_stack([x * c_ - y * s_ + kx * dz, ym + x * s_ + y * c_ + ky * dz, P[:, 2]])
        N_zm = N.zmien(skret); N_zm.__enter__()
        U, V = np.meshgrid(np.linspace(0, 1, 15), np.linspace(0, 1, 10), indexing='ij'); f = (U - .5) * pi; q = (1 - V) ** .62; cz = np.cos(f).clip(0) ** .85
        S = np.stack([r * np.sin(f) * (q * .93 + .07), ym - L * V + .20 * h * cz * (1 - V) ** 2, z0 - 1 + h * cz * q * (1 + .22 * V * (1 - V) * 4) * (1 + asym * np.sin(f) * (1 - V))], 2)
        T, _ = E.platek(S, 3.2, srodek=(0, ym + 20, z0 + 4), zew=E.MUSZLA, wew=E.MACICA, zebra=6, zebro=(3.2, 2.4), od_v=.04, do_v=.82)
        plat(np.stack([S[:, 0] + (0, .25, 0), T[:, 0] + (0, .25, 0)], 1), E.CIEPLA, (0, 1, 0), 30)                                # linia na wardze muszli
        szprosy(T[:, 1 if k == 2 else 2], z0)
        if k == 2:
            N.denko(T[:, 1], E.w.galeria, (0, 1, 0)); N.denko(T[:, 5], E.SALA, (0, 1, 0)); nab.tlum(nab.prostokat(-r * .7, r * .7, ym - L * .5, ym - 8), 90, z0 + .1, 240, .5)
            for x in (-22, 0, 22): N.obrotowa(x, ym - 22, [(z0, 4.2, E.CICHA), (z0 + 1.1, 4.2, E.DREWNO), (z0 + 1.2, 0, None)], 10)
            E.lampa((0, ym - 16, z0 + 60), (0, 0, -1), 4.0, (50, 26), (1.0, .64, .36))
            for zz in (z0 + 22, z0 + 48): q2 = T[:, 5]; m = q2[:, 2] > zz; x1 = float(np.abs(q2[m, 0]).max()) if m.any() else 0; czworokaty([[(-x1, ym - L * .5 + 1.2, zz), (x1, ym - L * .5 + 1.2, zz), (x1, ym - L * .5 + 1.2, zz + 1.3), (-x1, ym - L * .5 + 1.2, zz + 1.3)]], E.BIEL, (0, 1, 0))      # galerie sali
        else:
            N.denko(T[:, 2], E.SALA if k else E.SALA2, (0, 1, 0)); q2 = T[:, 2]; m = q2[:, 2] > z0 + 16; x1 = float(np.abs(q2[m, 0]).max()); yy = float(q2[:, 1].max()) + .4
            czworokaty([[(-x1, yy, z0 + 15), (x1, yy, z0 + 15), (x1, yy, z0 + 16.4), (-x1, yy, z0 + 16.4)]], E.BIEL, (0, 1, 0)); nab.tlum(nab.prostokat(-r * .75, r * .75, ym - 12, ym + 6), 46, z0 + .1, 241 + k, .5)
        N_zm.__exit__(None, None, None)
    for s in (1, -1): E.ogrod(np.array([(s * 34, -206), (s * 50, -206), (s * 53, -150), (s * 38, -150)])[::s], ZD, 245 + s, 7.0, (6, 11))


def szprosy(q, z0, ile=9):
    """Białe szprosy witryny w otworze muszli: pionowe co kilka metrów i dwa poziome."""
    xs = np.linspace(q[:, 0].min() * .86, q[:, 0].max() * .86, ile); zt = np.interp(xs, q[:, 0], q[:, 2]); y = float(q[:, 1].max()) + .5; Q = [[(x - .45, y, z0), (x + .45, y, z0), (x + .45, y, z), (x - .45, y, z)] for x, z in zip(xs, zt)]
    for f in (.36, .68):
        zz = z0 + (zt.max() - z0) * f; m = q[:, 2] > zz
        if m.any(): x1 = float(np.abs(q[m, 0]).max()); Q.append([(-x1, y, zz), (x1, y, zz), (x1, y, zz + .9), (-x1, y, zz + .9)])
    czworokaty(Q, E.BIEL, (0, 1, 0))


def przystan(B, lodzie=True):
    """Basen mariny: dwa falochrony, pomost pod końcem wspornika i palce jako osobne części."""
    wyn = []
    for s in (1, -1):
        a = np.radians(np.linspace(0, 96, 22)); Q = np.stack([s * (400 - 230 * (1 - np.cos(a)) * .9), 20 + 340 * np.sin(a) ** .9], 1); Q = Q if s < 0 else Q[::-1]
        E.profil(Q, [(0, E.Z_WODY - 8, E.KAMIEN), (0, -1.7, E.TURKUS if False else E.CICHA), (0, -1.1, E.BIEL), (1.0, -.8, E.BIEL), (1.0, 1.6, E.BIEL), (-.4, 1.6, E.BIEL), (-.4, .6, E.POSADZKA), (-7, .6, E.BIEL), (-7, -1.1, E.KAMIEN), (-7, E.Z_WODY - 8, None)], False)
        k = Q[0] if s > 0 else Q[-1]; N.obrotowa(*k, [(0, 6.5, E.BIEL), (2.5, 4.2, E.BIEL), (17, 1.8, E.BIEL), (17, 0, None)], 10); E.lampion((*k, 19.5), 2.6, E.TURKUS, 8)
        g = E.los(250 + s); i = g.integers(1, len(Q) - 1, 24); E.ludzie(np.column_stack([E.odsun(Q, -3.5, False)[i] + g.uniform(-1.5, 1.5, (24, 2)), np.full(24, .7)]), 251 + s)
    E.schody(-58, 58, 20, 36, E.Z_WODY - 2, 0, 6); nab.tlum(nab.prostokat(-180, 180, -24, 16), 150, .1, 255)
    wyn.append(E.czesc('Bukszpryt · falochrony'))
    for i, (x, odm, lus) in enumerate(((-250, 1, True), (-105, 0, False), (105, 0, True), (250, 1, False))):
        cz = palec_mariny.zbuduj('woda', odm, lus, lodzie)[0]; cz.data.transform(Matrix.Translation((x, 20.0, 0.0))); cz.name = f'Marina · palec {i + 1} (odmiana {odm})'; wyn.append(cz)
    return wyn


def zbuduj(teren='taras', wznios=74.0, lodzie=True):
    B = Belka(float(wznios)); wyn = []
    nab.otoczenie([(0, -150, 75), (0, -70, 70), (0, 10, 60), (-215, 190, 240), (215, 190, 240), (0, 260, 170)])
    bryla(B); poklad(B); lyzka(B); wejscie_klubu(B); wyn.append(E.czesc('Bukszpryt · wspornik'))
    muszle(B); wyn.append(E.czesc('Bukszpryt · muszle dachu'))
    return wyn + przystan(B, lodzie not in (0, False, '0')) + E.zamknij_ekrany()
