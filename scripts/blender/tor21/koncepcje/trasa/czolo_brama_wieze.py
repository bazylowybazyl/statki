# CZOŁO „BRAMA” · wieże: dwie masywne po bokach wielkiego łuku, korona wież wyrastająca zza jego grzbietu, przypory i łuki oporowe, które od wież
# bramy schodzą po obu stronach dwoma skokami: od kosmosu do wieży narożnej, od planety do stóp zagiętego tarasu.
import math
import numpy as np
from czolo_brama_bryly import *
from czolo_brama_wymiary import *

SPAD = R.wart


def sterczyna(x, y, z, r, h, m=None, hel=None, n=4):
    """Pinakiel: trzon na cokole, wieniec i smukły hełm z mosiężnym czubkiem."""
    m = m or MARMUR; a = kolo(x, y, r * 1.2, n); b = kolo(x, y, r, n); t = z + h * .36
    slup([(a, z), (a, z + r * .5), (b, z + r * .7), (b, t)], lambda i, j: KOSC if i == 0 else m)
    slup([(kolo(x, y, r * 1.35, n), t), (kolo(x, y, r * 1.35, n), t + r * .35), (kolo(x, y, r * .9, n), t + r * .6), (kolo(x, y, r * .34, n), z + h * .74), (kolo(x, y, r * .06, n), z + h)], lambda i, j: MOS if i == 0 else PORC if i == 1 else (hel or PORC), dol=KOSC, kat=26)


def helm(x, y, z, r, h, n=8, m=None, latarnia=True):
    """Hełm wieży: miedziany stożek o wklęsłej linii, żebra z mosiądzu, w dwóch trzecich oszklona latarnia."""
    m = m or MIEDZ; q = lambda k: kolo(x, y, r * k, n)
    slup([(q(1.10), z - r * .10), (q(1.10), z), (q(.98), z + r * .05), (q(.66), z + h * .30), (q(.42), z + h * .56)], lambda i, j: MOS if i == 0 else PORC if i == 1 else m, dol=KOSC, kat=20)
    # łuska dachu: co druga połać ciemniejsza u okapu, w każdej lukarna ze światłem, wyżej mosiężna obręcz
    for i in range(n):
        t = 2 * math.pi * (i + 1) / n; c, s = math.cos(t), math.sin(t); ap = math.cos(math.pi / n); r0, r1 = r * .98 * ap, r * .66 * ap; z0, z1 = z + r * .05, z + h * .30; v = np.array((c * (r1 - r0), s * (r1 - r0), z1 - z0)); L = Lico((x + c * r0, y + s * r0, z0), (-s, c, 0), v / np.linalg.norm(v)); g = float(np.linalg.norm(v)); b = r * math.sin(math.pi / n)
        L.prostokat(-b * .92, b * .92, g * .02, g * .16, 1.2, MIEDZ2); L.kostka(-b * .20, b * .20, g * .24, g * .50, 0, r * .10, PORC, r * .02); L.prostokat(-b * .13, b * .13, g * .27, g * .47, r * .104, WNETRZE); L.prostokat(-b * .64, b * .64, g * .90, g * .95, 1.5, MOS)
    a = z + h * .56
    if latarnia: slup([(q(.46), a), (q(.46), a + h * .012), (q(.34), a + h * .014), (q(.34), a + h * .09), (q(.48), a + h * .095), (q(.48), a + h * .11)], lambda i, j: MOS if i in (0, 4) else WNETRZE if i == 2 else PORC, dol=MOS); a += h * .11
    slup([(q(.40), a), (q(.20), z + h * .78), (q(.03), z + h)], m if latarnia else m, kat=20)
    for i in range(n):
        t = 2 * math.pi * (i + .5) / n; c, s = math.cos(t), math.sin(t); p = [(x + c * r * k * 1.01, y + s * r * k * 1.01, z + h * g) for k, g in ((.98, .02), (.66, .30), (.42, .56))]; R.rura(p, [r * .055, r * .045, r * .035], MOS, 3, (False, False))
    slup([(kolo(x, y, r * .10, 6), z + h * .965), (kolo(x, y, r * .10, 6), z + h * .985)], POZYCYJNE, POZYCYJNE, POZYCYJNE)


def sciana_wiezy(L, u0, u1, h, pola, zebro, wyst, m, co=110.0, m2=None, luk_g=True):
    """Lico wieży: pionowe żebra od dołu do góry, między nimi okna pięter zamknięte łukiem. `pola` — liczba pasów okien."""
    d = (u1 - u0 - zebro) / pola; r = d - zebro
    for i in range(pola + 1): a = u0 + i * d; gr = 1.25 if i in (0, pola) else 1.0; L.kostka(a, a + zebro, 0, h - 40, 0, wyst * gr, m, zebro * .22); L.kostka(a + zebro * .5 - 5, a + zebro * .5 + 5, h * .04, h - 70, wyst * gr, wyst * gr + 5, MOS if gr > 1 else m)
    for i in range(pola):
        a, b = u0 + i * d + zebro, u0 + (i + 1) * d; zs = h - 60 - r * .62 if luk_g else h - 60
        L.okna(a, b, 30, h - 50, 1.0)
        n = int((zs - 60) // co)
        for k in range(1, n + 1): v = 30 + k * (zs - 30) / (n + 1); L.polka(a, b, v - 8, v + 8, 1, wyst * .45, m2 or KAMIEN)
        L.slupek((a + b) / 2 - 7, (a + b) / 2 + 7, 30, zs, 1, wyst * .5, m2 or KAMIEN)
        if luk_g:
            t = np.linspace(0, math.pi, 9); p = np.stack([(a + b) / 2 + r / 2 * np.cos(t), zs + r * .55 * np.sin(t)], 1); L.plyta(np.concatenate([[(b, h - 44)], [(b, zs)], p[1:-1], [(a, zs)], [(a, h - 44)]])[::-1], wyst * .55, m); L.pas(p, [(-16, wyst * .55, PORC), (-16, wyst * .75, PORC), (0, wyst * .75, ZAR2), (0, 1, m)], False, 30)


def ogrody_wiszace(L, u0, u1, h, los, krok=250.0, wyst=190.0, od=.16, do=.86):
    """Szereg balkonów w środkowym polu wieży: płyta na kroksztynach, linia światła pod nią, drzewa i pnącza przelewające się przez krawędź."""
    n = max(1, int(h * (do - od) // krok))
    for i in range(n):
        v = h * od + (i + .5) * h * (do - od) / n; L.kostka(u0, u1, v - 26, v, 0, wyst, PORC, 9); L.kostka(u0 + 10, u1 - 10, v - 36, v - 26, 0, wyst - 26, ZAR); L.kostka(u0 - 5, u1 + 5, v - 2, v + 11, wyst - 9, wyst + 4, MOS)
        for u in (u0 + 26, u1 - 26): L.kostka(u - 12, u + 12, v - 120, v - 26, 0, wyst * .55, KAMIEN, 10)
        bluszcz(L, u0 + 4, u1 - 4, v + 6, 92, wyst + 5, los)
        for u in np.arange(u0 + 34, u1 - 20, 58): q = L.p(np.array([u + los.uniform(-12, 12), v]), wyst * los.uniform(.45, .72)); gaj(q[0], q[0] + .1, q[1], q[1] + .1, q[2], 1, 40, los)


def wieza_bramy():
    """Wieża przy łuku (strona kosmosu; od planety odbicie): pięć kondygnacji, każda cofnięta, na uskokach ogrody i sterczyny."""
    L = licznik('wieża'); los = np.random.default_rng(61); yc, s = Y_WIEZY, S_WIEZY; x0, x1 = -2520.0, -40.0
    p0 = plan(x0, x1, yc - s, yc + s, 150); slup([(plan(-1500, -900, yc - 90, yc + 90, 30), -6760), (plan(x0 + 420, x1 - 120, yc - s + 330, yc + s - 330, 90), -6480), (p0, -6100)], lambda i, j: TRAWERTYN if i else KAMIEN, dol=ZAR); slup([(odsun(p0, -30), -6130), (odsun(p0, -30), -6084)], PORC, PORC, MOS)
    st = ((-6100.0, GZ0, 0, 4), (GZ0, GZ1, 30, 4), (GZ1, GZ3, 60, 4), (GZ3, 950.0, 110, 4), (950.0, 2350.0, 150, 4), (2350.0, 3650.0, 270, 3), (3650.0, 4500.0, 400, 3))
    for nr, (z0, z1, d, pola) in enumerate(st):
        p = plan(x0 + d * 1.25, x1 - d * .3, yc - s + d * .75, yc + s - d * .75, 150 - nr * 8)
        def f(L_, u0, u1, h, i, nr=nr, pola=pola):
            if i % 2: L_.kostka(-14, 14, 30, h - 60, 0, 12, MOS if nr > 2 else KOSC, 4); return L_.kostka(-5, 5, 60, h - 90, 12, 16, ZAR)
            if i == 6:                                                       # lico ku graczowi: w środku ogrody, po bokach okna
                sr = (u1 + u0) / 2; g = 215 if pola == 4 else 170; sciana_wiezy(L_, u0, sr - g, h, 1 if pola == 3 else 2, 74, 56, KAMIEN if nr < 1 else PORC if nr % 2 else MARMUR); sciana_wiezy(L_, sr + g, u1, h, 1 if pola == 3 else 2, 74, 56, KAMIEN if nr < 1 else PORC if nr % 2 else MARMUR)
                L_.pietra(sr - g, sr + g, 30, h - 60, 1, 62, 8, 14, TYT, 2); return ogrody_wiszace(L_, sr - g + 8, sr + g - 8, h, los)
            if i == 4 or (i == 0 and nr > 3): return sciana_wiezy(L_, u0 + 40, u1 - 40, h, 5, 110, 44, PORC if nr % 2 else MARMUR, 150)
            if i == 2 and nr > 2: return sciana_wiezy(L_, u0, u1, h, 3, 110, 36, MARMUR, 220)
        trzon(p, z0, p, z1, MARMUR if nr % 2 else KAMIEN if nr else TRAWERTYN, f, POSADZKA); gzyms(p, z1 - 36, 52, 44 if nr != 4 else 70, PORC, MOS, ZAR)
        if nr in (3, 4, 5):                                                  # tarasy na uskokach: gaje i sterczyny na narożach
            q = st[nr + 1][2] - d; a, b, c, e = p[:, 0].min(), p[:, 0].max(), p[:, 1].min(), p[:, 1].max(); gaj(a + 12, a + q * 1.1, c + 60, e - 60, z1 + 10, 10, 34, los)
            for x, y in ((a + 60, c + 60), (a + 60, e - 60), ((a + b) / 2, e - 45), (b - 60, e - 60)): sterczyna(x, y, z1 + 12, 42, 560 + 90 * (nr == 4), MARMUR)
        L(f'st. {nr}')
    # dzwonnica: osiem filarów, między nimi świecące wnętrze, wyżej hełm
    xc = (x0 + x1) / 2 - 20; zd, zg = 4510.0, 5120.0; r = 400
    slup([(kolo(xc, yc, r * .74, 8), zd), (kolo(xc, yc, r * .74, 8), zd + 70), (kolo(xc, yc, r * .70, 8), zd + 74), (kolo(xc, yc, r * .70, 8), zg - 90), (kolo(xc, yc, r * .74, 8), zg - 86), (kolo(xc, yc, r * .74, 8), zg)], lambda i, j: PORC if i in (0, 4) else SZKLO if i == 2 else ZAR); [slup([(kolo(xc, yc, r * .73, 8), q), (kolo(xc, yc, r * .73, 8), q + 14)], PORC, PORC, ZAR2) for q in (zd + 210, zd + 345)]
    for i in range(8): t = 2 * math.pi * (i + .5) / 8; sl = kolo(xc + r * .92 * math.cos(t), yc + r * .92 * math.sin(t), 58, 6); slup([(sl, zd), (sl, zg)], PORC, kat=70)
    slup([(kolo(xc, yc, r * 1.04, 8), zd), (kolo(xc, yc, r * 1.04, 8), zd + 34)], KOSC, POSADZKA); slup([(kolo(xc, yc, r * 1.02, 8), zg - 40), (kolo(xc, yc, r * 1.12, 8), zg)], PORC, KOSC, ZAR2)
    helm(xc, yc, zg + 20, r * .98, 1610, 8)
    for i in range(4): t = math.pi / 4 + i * math.pi / 2; sterczyna(xc + 560 * math.cos(t), yc + 420 * math.sin(t), 4510, 64, 950, PORC)
    L('dzwonnica'); L.koniec()


# ── Korona ──
KORONA = ((0.0, -1000.0, 265.0, 7080.0), (690.0, -1250.0, 200.0, 6650.0), (1340.0, -950.0, 235.0, 6820.0), (2010.0, -1250.0, 185.0, 5980.0), (2640.0, -950.0, 205.0, 5950.0), (3220.0, -1250.0, 165.0, 4900.0))


def korona():
    """Jedenaście wież za grzbietem łuku. Wysokość opada od klucza ku wieżom bramy, środkowa niesie najwyższy hełm."""
    L = licznik('korona'); r0 = PROMIENIE[-1] + 40
    for y, x, r, zt in KORONA:
        for s in (1, -1) if y else (1,):
            z0 = ZS + math.sqrt(max(0, r0 ** 2 - (y + r) ** 2)) - 90; h = zt - z0; zk = z0 + h * .52; ry = s * y; p = kolo(x, ry, r * 1.16, 8); q = kolo(x, ry, r, 8)
            trzon(p, z0, p, z0 + h * .20, KAMIEN, None, POSADZKA); gzyms(p, z0 + h * .20 - 10, 26, 22, PORC, MOS, ZAR2)
            def f(L_, u0, u1, hh, i):
                L_.okna(u0 + 10, u1 - 10, 20, hh - 20, .8); L_.kostka(u0 - 8, u0 + 13, 0, hh, 0, 16, PORC, 4)
                for k in range(1, 6): v = k * hh / 6; L_.polka(u0 + 10, u1 - 8, v - 7, v + 7, .8, 9, KOSC)
            trzon(q, z0 + h * .20, q, zk, MARMUR, f); gzyms(q, zk - 24, 40, 30, PORC, MOS, ZAR); helm(x, ry, zk + 16, r * .96, zt - zk - 16, 8)
            for i in range(4) if y < 600 else (): t = math.pi / 4 + i * math.pi / 2; sterczyna(x + r * 1.28 * math.cos(t), ry + r * 1.28 * math.sin(t), z0 + h * .2, r * .17, h * .30, KOSC)
    L('wieże'); L.koniec()


# ── Przypory ──
def filar_przypory(yc, zt, zd):
    """Filar oporowy przed ścianą boczną: od kila po sterczynę, ku górze coraz węższy i cofnięty, w licu wysokie okna."""
    s = S_PRZYPORY; st = ((zd - 60, GZ0, -2050.0, 0), (GZ0, GZ1, -1990.0, 18), (GZ1, GZ3, -1920.0, 36), (GZ3, zt - 260, -1850.0, 56))
    slup([(plan(-1500, -500, yc - 60, yc + 60, 20), zd - 420), (plan(-2050, -60, yc - s, yc + s, 60), zd - 60)], TRAWERTYN, dol=ZAR)
    for nr, (z0, z1, x0, d) in enumerate(st):
        if z1 - z0 < 100: continue
        p = plan(x0, -60, yc - s + d, yc + s - d, 60 - nr * 6)
        def f(L_, u0, u1, h, i, nr=nr):
            if i == 6: sciana_wiezy(L_, u0, u1, h, 1, 62, 40, PORC if nr % 2 else MARMUR, 90)
            elif i in (0, 4): sciana_wiezy(L_, u0 + 60, u1 - 60, h, 3, 150, 34, MARMUR, 170)
            else: L_.kostka(-5, 5, 40, h - 60, 0, 6, ZAR2)
        trzon(p, z0, p, z1, TRAWERTYN if nr == 0 else KAMIEN if nr == 2 else MARMUR, f, POSADZKA); gzyms(p, z1 - 30, 44, 36, PORC, MOS, ZAR)
    p = plan(-1790, -90, yc - s + 80, yc + s - 80, 30); trzon(p, zt - 260, p, zt, MARMUR, None, POSADZKA); gzyms(p, zt - 30, 44, 34, PORC, MOS, ZAR2)
    for x in X_LUKOW: sterczyna(x, yc, zt + 12, 92, 900 if x == X_LUKOW[0] else 760, PORC, MIEDZ)


def luk_oporowy(ya, za, yb, zb, x, gr=80.0, wys=96.0):
    """Łęk oporowy w płaszczyźnie YZ, forma z Akweduktu w skali miasta: z filaru (yb, zb) wychodzi pionowo, na wieżę (ya, za) wchodzi poziomo. W bocznej
    wnęce płynie prąd ringu, na grzbiecie rośnie ogród; niżej drugi, lżejszy łęk, a między nimi kolumny."""
    W, H = yb - ya, za - zb; G = bezier((yb, zb - 260), (yb - .02 * W, zb + .62 * H), (yb - .40 * W, za), (ya, za), 22); D = bezier((yb - .035 * W, zb - 620), (yb - .05 * W, zb + .30 * H - 160), (yb - .42 * W, za - 520), (ya, za - 520), 18)
    def lek(C, h, g, prad, gora):
        t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], 1); n *= np.sign((n * (1, 1)).sum(1))[:, None]; n = np.where(n[:, 1:] < 0, -n, n)      # na zewnątrz łuku: w górę i od wieży
        q = [(h, -g, PORC), (h, -g * .45, gora), (h, g * .45, PORC), (h, g, (PORC, MARMUR2)), (h * .42, g, MOS), (h * .36, g - 26, GRA), (9, g - 26, prad), (-9, g - 26, GRA), (-h * .36, g - 26, MOS), (-h * .42, g, (PORC, MARMUR2)), (-h, g, KAMIEN), (-h, 12, ZAR2), (-h, -12, KAMIEN), (-h, -g, (PORC, MARMUR2)),
             (-h * .42, -g, MOS), (-h * .36, -g + 26, GRA), (-9, -g + 26, prad), (9, -g + 26, GRA), (h * .36, -g + 26, MOS), (h * .42, -g, (PORC, MARMUR2))]
        siec_zamk([[(x + v, c[0] + e[0] * u, c[1] + e[1] * u) for u, v, _ in q] for c, e in zip(C, n)], lambda i, j: q[j][2][i % 2] if isinstance(q[j][2], tuple) else q[j][2])
    lek(G, wys, gr, PRAD, TRAWA); lek(D, 46.0, gr * .62, GRA, MARMUR)
    for k in range(3, 17, 2):                                                # kolumny między łękami
        y, z = D[k]; zg = float(np.interp(y, G[::-1, 0], G[::-1, 1])) if W > 0 else z
        if zg - z > 230: slup([(kolo(x, y, 30, 6), z + 30), (kolo(x, y, 30, 6), z + 46), (kolo(x, y, 20, 6), z + 56), (kolo(x, y, 18, 6), zg - wys - 26), (kolo(x, y, 34, 6), zg - wys + 14)], lambda i, j: MOS if i in (0, 3) else PORC, kat=40)


def siec_zamk(P, barwa, kat=22):
    """Bryła z przekrojów zamkniętych, ze zwrotem na zewnątrz (znak objętości) i denkami na obu końcach."""
    P = np.asarray(P, float); sr = P.mean(1, keepdims=True); a = P[1:] - P[:-1]; b = np.roll(P, -1, 1) - P; n = np.cross(a, b[:-1]); R.siec(P, lambda i, j: K(barwa(i, j)), zv=True, kat=kat, odwroc=float((n * (P - sr)[:-1]).sum()) < 0)
    for q, k in ((P[0], P[0].mean(0) - P[1].mean(0)), (P[-1], P[-1].mean(0) - P[-2].mean(0))): wielokat(q, KAMIEN, k)


def przypory(s):
    """Komplet po jednej stronie osi (strona kosmosu, od planety odbicie): dwa filary i dwa skoki łuków w trzech rzędach."""
    L = licznik('przypory ' + ('od kosmosu' if s > 0 else 'od planety'))
    with odbicie(s):
        (y1, z1), (y2, z2) = PRZYPORY; filar_przypory(y1, z1, kil(s * y1)); L('filar')
        filar_przypory(y2, z2 + 250, kil(-y2) if s < 0 else GZ0 + 60); L('drugi filar')      # od kosmosu wrasta w wieżę narożną: bez niego dwa przednie rzędy łuków kończyły się w powietrzu
        for x in X_LUKOW: luk_oporowy(Y_WIEZY + S_WIEZY - 170, 2900, y1 - S_PRZYPORY + 110, z1 - 60, x)
        L('łuki 1')
        for x in X_LUKOW: luk_oporowy(y1 + S_PRZYPORY - 90, z1 - 190, y2 - S_PRZYPORY + 90, z2 - 40, x, 66, 78)
        L('łuki 2')
    L.koniec()
