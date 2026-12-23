# ŻYWY GRZBIET — miasto liniowe po stronie kosmosu. Podstawa (kręgosłup, ściana oporowa, przeszklona aleja) jest wspólna i ciągła,
# nad nią stoi jedna z odmian: oranżerie, tarasy, przystań, wieże albo pierścień mocy. Wszystkie kończą się na X = ±930, więc
# przekrój na styku jest zawsze ten sam.
from narz import *
from tor import X0, X1

POKLAD = 60.0                                        # poziom ulicy nad ścianą oporową
Y_PRZOD, Y_TYL = 2112.0, 2858.0


def sciana_oporowa(a, b, gorny=True):
    """Ściana oporowa pasa zewnętrznego: dwa pancerze, a między nimi uzwojenia i szyna prądowa."""
    ciag([(1852, -236), (1866, -250), (1902, -250), (1902, -150), (1866, -150), (1852, -164)], a, b, perla, False)
    ciag([(1852, -26), (1866, -40), (1902, -40), (1902, 74 if gorny else 40), (1872, 74 if gorny else 40), (1852, 40)], a, b, [perla, grafit, grafit, perla, perla, perla], False)
    kwad((a, 1902, -150), (b, 1902, -150), (b, 1902, -40), (a, 1902, -40), grafit)
    n = max(1, round((b - a) / 94.6)); k = (b - a) / n
    for i in range(n):
        x = a + (i + .5) * k; pudlo(x - 26, x + 26, 1880, 1902, -146, -44, miedz, 'k'); pudlo(x - 30, x + 30, 1874, 1886, -112, -78, grafit, 'k')
    rura([(a, 1870, -132), (b, 1870, -132)], 7, mosiadz, 6)
    pudlo(a, b, 1868, 1874, -47, -42, listwa, 'ptgk'); lo = random.Random(5)
    for i in range(int((b - a) / 23.65)):                                                         # galeria obsługi w górnym pancerzu
        x = a + 11.8 + i * 23.65
        if lo.random() < .62: pudlo(x - 6.5, x + 6.5, 1851.2, 1852.4, 4, 13, lo.choice(OKNA[:2]), 'dgkpt')
    zl = max(1, round((b - a) / 118.25)); k = (b - a) / zl
    for i in range(zl): x = a + (i + .5) * k; kwad((x - 1.6, 1851.6, -24), (x + 1.6, 1851.6, -24), (x + 1.6, 1851.6, 39), (x - 1.6, 1851.6, 39), grafit); kwad((x - 1.6, 1851.6, -234), (x + 1.6, 1851.6, -234), (x + 1.6, 1851.6, -166), (x - 1.6, 1851.6, -166), grafit)


def podstawa(los):
    # Kręgosłup: skrzynia przenosząca nacisk platform na cały ring.
    ciag([(1900, -440), (1900, 58), (2866, 58), (2866, -330), (2800, -560), (2560, -760), (2240, -860), (1960, -790)], X0, X1,
         [grafit, lupek, tytan, tytan, stal, tytan, grafit, tytan], False)
    sciana_oporowa(X0, X1)
    # Aleja pod szkłem: dwa szpalery, chodnik pośrodku, żebra i płatwie. Ciągła na całym ringu.
    kwad((X0, 1884, 62), (X1, 1884, 62), (X1, 2100, 62), (X0, 2100, 62), lupek)
    for y in (1962, 2006): pudlo(X0, X1, y - 1.6, y + 1.6, 62, 65, polmrok, 'dpt')
    gaj(-938, 938, 1898, 1958, 63, los, 19, (16, 36)); gaj(-938, 938, 2010, 2074, 63, los, 19, (20, 44))
    cy, r, z0, h = 1986, 98, 74, 104; p = ostroluk(cy, z0, r, h, 8)
    for i in range(20):
        if (i * 2 + 1) % 5: wreg(p, X0 + 47.3 + i * 94.6, 4.2, 4, mosiadz, True)
    for i in range(8): wreg(p, X0 + 118.25 + i * 236.5, 15, 9, perla, True)
    for k in (2, 4, 6): y, z = p[k]; pudlo(X0, X1, y - 2, y + 2, z, z + 5, mosiadz, 'dpt')
    for a, b in ((X0, 0), (0, X1)):
        for q, s in zip(p, p[1:]): tafla((a, *q), (b, *q), (b, *s), (a, *s))
    pudlo(X0, X1, 2084, 2104, 58, 84, perla, 'dpt'); pudlo(X0, X1, 2081, 2084, 70, 73, listwa, 'dptk')
    # Ściana od kosmosu: loggie pracowników toru, gzymsy, żebra schodzące pod spód.
    for z0, z1 in ((-52, 40), (-168, -76), (-284, -192)):
        kwad((X1, 2868, z0), (X0, 2868, z0), (X0, 2868, z1), (X1, 2868, z1), ciemne)
        okna((X1, 2868), (X0, 2868), z0, z1, los, 15.0, 22.0, 9, .7, .34, 1.0)
        pudlo(X0, X1, 2860, 2888, z1, z1 + 14, perla, 'pto'); pudlo(X0, X1, 2884, 2887, z1 - 4, z1, cieple, 'ptgo')
    for i in range(8):
        x = X0 + 118.25 + i * 236.5
        wreg([(1956, -800), (2240, -872), (2566, -770), (2812, -566), (2874, -330), (2874, 70)], x, 30, -24, porcelana, True, True)
    rura([(X0, 2700, -690), (X1, 2700, -690)], 20, mosiadz, 8); rura([(X0, 2640, -738), (X1, 2640, -738)], 14, stal, 6)


def dachy(x0, x1, y0, y1, z, los, ile):
    """Urządzenia na dachu: centrale, wentylatory, świetliki. Każde inne, żadne w rastrze."""
    for _ in range(ile):
        x, y, a, b, h = los.uniform(x0, x1), los.uniform(y0, y1), los.uniform(9, 26), los.uniform(8, 18), los.uniform(4, 13)
        if los.random() < .35: walec(x, y, z, z + h, b * .55, los.choice((stal, satyna)), 8, gora=blacha)
        else: pudlo(x - a / 2, x + a / 2, y - b / 2, y + b / 2, z, z + h, los.choice((perla, stal, blacha, satyna)), 'd')


def ludzie(x0, x1, y0, y1, z, los, ile):
    """Światła i pawilony na skali człowieka: kioski, latarnie."""
    for _ in range(ile):
        x, y = los.uniform(x0, x1), los.uniform(y0, y1); pudlo(x - 3, x + 3, y - 2.5, y + 2.5, z, z + 3.4, los.choice(OKNA[:4]), 'd')


# ══ A. Oranżerie: dwie długie nawy i palmiarnia między nimi ══
def _nawa(a, b, los, cy=2486.0, r=312.0, h=338.0, z0=96.0, woda_=True):
    n = 12; p = ostroluk(cy, z0, r, h, n, wykl=1.12)
    pudlo(a, b, cy - r - 22, cy + r + 22, POKLAD, z0, perla, 'd')
    for s in (-1, 1): pudlo(a + 8, b - 8, cy + s * (r + 24) - 1.5, cy + s * (r + 24) + 1.5, 70, 90, cieple, 'dpt')
    # wnętrze: wzgórza lasu po bokach, w środku polana z wodą i pawilonami
    wzg = lambda x, y: 26 + 46 * (abs(y - cy) / r) ** 2 + 14 * sin(x * .0111 + y * .009)
    dolina = lambda x, y: abs(y - cy - 60 * sin(x * .0085)) > 44
    kwad((a + 6, cy - r + 6, z0 + 2), (b - 6, cy - r + 6, z0 + 2), (b - 6, cy + r - 6, z0 + 2), (a + 6, cy + r - 6, z0 + 2), ziemia)
    gaj(a + 10, b - 10, cy - r + 12, cy + r - 12, z0 + 2, los, 20, (22, 60), wzg, dolina, .04, 8, True)
    k = 14
    for i in range(k):                                                                          # strumień i ścieżka przez całą nawę
        xa, xb = a + 14 + (b - a - 28) * i / k, a + 14 + (b - a - 28) * (i + 1) / k; ya, yb = cy + 60 * sin(xa * .0085), cy + 60 * sin(xb * .0085)
        kwad((xa, ya - 34, z0 + 30), (xb, yb - 34, z0 + 30), (xb, yb + 40, z0 + 30), (xa, ya + 40, z0 + 30), trawa)
        kwad((xa, ya - 12, z0 + 31.5), (xb, yb - 12, z0 + 31.5), (xb, yb + 12, z0 + 31.5), (xa, ya + 12, z0 + 31.5), woda)
        kwad((xa, ya + 20, z0 + 32), (xb, yb + 20, z0 + 32), (xb, yb + 25, z0 + 32), (xa, ya + 25, z0 + 32), polmrok)
    for _ in range(9): x = los.uniform(a + 60, b - 60); y = cy + 60 * sin(x * .0085) + los.choice((-30, 34)); walec(x, y, z0 + 30, z0 + 41, 11, los.choice(OKNA[:2]), 7, 9, gora=satyna)
    # konstrukcja: co 78 m mosiężny łuk, co trzeci porcelanowy z przyporą; płatwie i kalenica
    m = round((b - a) / 104)
    for i in range(m + 1):
        x = a + 5 + (b - a - 10) * i / m
        if i % 2 == 0:
            wreg(p, x, 19, 14, porcelana)
            wreg([(cy + r + 84, POKLAD), (cy + r + 66, 170), (cy + r + 12, 290)], x, 11, 15, perla, True)
        else: wreg(p, x, 5, 6, mosiadz, True)
    for j in (3, 9): y, z = p[j]; pudlo(a, b, y - 2.2, y + 2.2, z, z + 5, mosiadz, 'd')
    y, z = p[6]; pudlo(a - 6, b + 6, y - 20, y + 20, z + 3, z + 18, perla, 'd'); pudlo(a, b, y - 5, y + 5, z + 18, z + 24, blacha, 'd')
    pudlo(a + 4, b - 4, y - 22.5, y - 20, z + 5, z + 10, listwa, 'dptk')
    for c0, c1 in zip([a + 5 + (b - a - 10) * i / 4 for i in range(4)], [a + 5 + (b - a - 10) * i / 4 for i in range(1, 5)]):
        for q, s in zip(p, p[1:]): tafla((c0, *q), (c1, *q), (c1, *s), (c0, *s))
    for x, zn in ((a + 4, -1), (b - 4, 1)):                                                    # szczyty: szkło z promienistym szprosem
        for q, s in zip(p, p[1:]): tafla((x, cy, z0), (x, *q), (x, *s))
        for j in (3, 6, 9): rura([(x, p[j][0], z0), (x, *p[j])], 4, porcelana if j == 6 else mosiadz, 4)
        pudlo(x - 2, x + 2, p[2][0], p[10][0], p[2][1] - 2, p[2][1] + 3, mosiadz, 'd')
        pudlo(x - 7, x + 7, cy - 36, cy + 36, z0, z0 + 44, satyna, 'd'); pudlo(x + zn * 7, x + zn * 7.6, cy - 28, cy + 28, z0 + 4, z0 + 36, cieple, 'd')


def _kopula(x, y, z0, r, h, los, zeber=16, wys=(30, 74), krok=24):
    warstwy = [(z0 + h * sin(a), r * cos(a)) for a in (i * pi / 2 / 6 for i in range(7))]
    obrotowa(x, y, [(POKLAD, r + 26, perla), (z0 - 14, r + 26, perla), (z0 - 14, r + 14, satyna), (z0, r + 10, satyna)], 24)
    obrotowa(x, y, [(z0 - 28, r + 27.5, cieple), (z0 - 18, r + 27.5, None)], 24, wieko=False)
    obrotowa(x, y, [(z0 + 1, r - 2, ziemia), (z0 + 12, r * .7, ziemia), (z0 + 34, r * .3, trawa)], 14)
    gaj(x - r, x + r, y - r, y + r, z0 + 1, los, krok, wys, lambda a, b: 40 * max(0, 1 - ((a - x) ** 2 + (b - y) ** 2) / r ** 2), lambda a, b: r * .30 < math.hypot(a - x, b - y) < r * .90, .08, 6, True)
    walec(x, y, z0 + 30, z0 + 74, 26, cieple, 10, 22, gora=satyna); drzewo(x, y, z0 + 70, 34, h - 105, None, 7)
    for i in range(zeber):
        a = i * 2 * pi / zeber; pt = [(rr, zz) for zz, rr in warstwy[:-1]] + [(r * .12, z0 + h)]
        with zmien(lambda px, py, pz, a=a: (x + py * cos(a) - px * sin(a), y + py * sin(a) + px * cos(a), pz)): wreg(list(reversed(pt)), 0, 9 if i % 3 == 0 else 4, 9 if i % 3 == 0 else 4.5, porcelana if i % 3 == 0 else mosiadz, True)
    for zz, rr in warstwy[2:-1:2]:
        obrotowa(x, y, [(zz, rr + 1, mosiadz), (zz + 5, rr + 1, mosiadz), (zz + 5, rr - 3, None)], 24, wieko=False)
    walec(x, y, z0 + h - 6, z0 + h + 12, r * .16, perla, 12); walec(x, y, z0 + h + 12, z0 + h + 30, r * .08, listwa, 10, gora=mosiadz)
    k = 24
    for (za, ra), (zb, rb) in zip(warstwy, warstwy[1:]):
        for i in range(k):
            a, b = i * 2 * pi / k, (i + 1) * 2 * pi / k; q = [(x + ra * cos(a), y + ra * sin(a), za), (x + ra * cos(b), y + ra * sin(b), za), (x + rb * cos(b), y + rb * sin(b), zb), (x + rb * cos(a), y + rb * sin(a), zb)]
            tafla(*(q if rb > 1 else q[:3]))


def oranzerie(los):
    kwad((-930, Y_PRZOD, POKLAD + 1), (930, Y_PRZOD, POKLAD + 1), (930, Y_TYL, POKLAD + 1), (-930, Y_TYL, POKLAD + 1), lupek)
    _nawa(-905, -245, los); _nawa(255, 905, los)
    _kopula(5, 2486, 118, 236, 330, los, 12)
    for s in (-1, 1): pudlo(5 + s * 232 - 24, 5 + s * 232 + 24, 2430, 2542, 96, 158, szyby, 'd'); pudlo(5 + s * 232 - 28, 5 + s * 232 + 28, 2424, 2548, 158, 168, perla, 'd')
    dachy(-900, 900, 2836, 2856, POKLAD, los, 16); ludzie(-900, 900, 2114, 2140, 61, los, 40)


# ══ B. Tarasy: osiedle schodzące ku torowi, każdy próg pod własnym szkłem ══
def tarasy(los, progi=7, wys=104.0, glab=94.0, wybr=74.0, jary=((-352, 84), (418, 70)), kopuly=True):
    kwad((-930, Y_PRZOD, POKLAD + 1), (930, Y_PRZOD, POKLAD + 1), (930, Y_TYL, POKLAD + 1), (-930, Y_TYL, POKLAD + 1), lupek)
    ludzie(-900, 900, 2114, 2126, 61, los, 24)
    n = 14
    def front(i): return Y_PRZOD + 18 + i * glab
    def konce(i): return -905 + i * 46 + (26 if i % 2 else 0), 905 - i * 71 + (22 if i % 3 == 1 else 0)
    def y_(x, i): return front(i) + wybr * (x / 900.0) ** 2 * (1 - i / (progi + 1))
    for i in range(progi):
        a, b = konce(i); z0, z1 = POKLAD + i * wys, POKLAD + (i + 1) * wys
        xs = [a + 58] + [a + 58 + (b - a - 116) * j / n for j in range(1, n)] + [b - 58]
        plan = [(a, y_(a, i) + 62), *((x, y_(x, i)) for x in xs), (b, y_(b, i) + 62)]
        pelny = [(a, Y_TYL)] + plan + [(b, Y_TYL)]
        # od kosmosu: ściana z loggiami i pionami wind, żeby grzbiet miał twarz z obu stron
        kwad((b, Y_TYL, z0), (a, Y_TYL, z0), (a, Y_TYL, z1), (b, Y_TYL, z1), ciemne); okna((b, Y_TYL), (a, Y_TYL), z0 + 2, z1 - 6, los, 17, 16.3, 8, .66, .42, 1.0)
        for k in (1, 2, 3): z = z0 + wys * k / 3 - 7; pudlo(a - 6, b + 6, Y_TYL, Y_TYL + (16 if k == 3 else 8), z, z + (10 if k == 3 else 6), porcelana if k == 3 else perla, 'o')
        for x in range(-826, 900, 236):
            if a + 20 < x < b - 20: pudlo(x - 9, x + 9, Y_TYL, Y_TYL + 13, z0, z1, porcelana if (x // 236) % 2 else satyna, 'od')
        for p, q in zip(pelny, pelny[1:]):                                                       # ściany z oknami i gzymsy
            kwad((*p, z0), (*q, z0), (*q, z1), (*p, z1), ciemne)
            okna(p, q, z0 + 2, z1 - 6, los, 15.5, 16.3, 8.2, .66, .46, 1.0)
            L = math.hypot(q[0] - p[0], q[1] - p[1]); ux, uy = (q[0] - p[0]) / L, (q[1] - p[1]) / L                      # pilastry
            for j in range(1, int(L / 62) + 1):
                cx, cy = p[0] + ux * (j - .5) * L / int(L / 62), p[1] + uy * (j - .5) * L / int(L / 62); e, g = 3.2, 8
                dodaj([(cx - ux * e, cy - uy * e, z0), (cx - ux * e + uy * g, cy - uy * e - ux * g, z0), (cx + ux * e + uy * g, cy + uy * e - ux * g, z0), (cx + ux * e, cy + uy * e, z0),
                       (cx - ux * e, cy - uy * e, z1), (cx - ux * e + uy * g, cy - uy * e - ux * g, z1), (cx + ux * e + uy * g, cy + uy * e - ux * g, z1), (cx + ux * e, cy + uy * e, z1)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], perla)
        for k in (1, 2, 3):
            z = z0 + wys * k / 3 - 7; gr = 6 if k < 3 else 11; wy = 7 if k < 3 else 11
            for p, q in zip(pelny, pelny[1:]):
                dx, dy = q[0] - p[0], q[1] - p[1]; l = math.hypot(dx, dy); nx, ny = dy / l * wy, -dx / l * wy
                pz, qz = (p[0] + nx, p[1] + ny), (q[0] + nx, q[1] + ny)
                dodaj([(*pz, z), (*qz, z), (*qz, z + gr), (*pz, z + gr), (*q, z + gr), (*p, z + gr)], [(0, 1, 2, 3), (3, 2, 4, 5)], porcelana if k == 3 else perla)
                if k == 3: dodaj([(p[0] + nx * .9, p[1] + ny * .9, z - 4), (q[0] + nx * .9, q[1] + ny * .9, z - 4), (q[0] + nx * .9, q[1] + ny * .9, z), (p[0] + nx * .9, p[1] + ny * .9, z)], [(0, 1, 2, 3)], cieple if i % 2 else polmrok)
        # taras: posadzka, zieleń pod szkłem opartym o następny próg
        if i == progi - 1: break
        plaska(pelny, z1, lupek); a2, b2 = konce(i + 1)
        with zmien(lambda x, y, z, i=i: (x, y + y_(x, i) - front(i), z)):
            f = front(i)
            gaj(a2 + 12, b2 - 12, f + 8, f + 48, z1 + 1, los, 21, (9, 25), kwiaty=.07)
            szpaler(a2 + 30, b2 - 30, f + 74, z1, los, 34, (7, 11), (15, 24), .7, n=5)
            pudlo(a2 + 12, b2 - 12, f + 56, f + 59, z1, z1 + 3, listwa if i % 3 == 0 else polmrok, 'dpt')
        for x0_, x1_ in ((a + 10, a2 - 6), (b2 + 6, b - 10)):
            if x1_ - x0_ > 30: szpaler(x0_ + 6, x1_, y_(x0_, i) + 90, z1, los, 24, (8, 12), (15, 26), .9); szpaler(x0_ + 6, x1_, y_(x0_, i) + 180, z1, los, 24, (8, 12), (15, 26), .7)
        kr = round((b2 - a2) / 86); xk = [a2 + 8 + (b2 - a2 - 16) * j / kr for j in range(kr + 1)]
        g1, g2, g3 = (1, z1 + 5), (50, z1 + 52), (glab * 1.0, z1 + 64)
        for j, x in enumerate(xk):
            if any(abs(x - jx) < js * .5 for jx, js in jary): continue
            wreg([(y_(x, i) + g1[0], g1[1]), (y_(x, i) + g2[0], g2[1]), (y_(x, i + 1) + 2, g3[1])], x, 5 if j % 3 else 12, 5 if j % 3 else 9, mosiadz if j % 3 else porcelana, True)
        for p, q in zip(xk, xk[1:]):
            yp, yq = y_(p, i), y_(q, i)
            tafla((p, yp + g1[0], g1[1]), (q, yq + g1[0], g1[1]), (q, yq + g2[0], g2[1]), (p, yp + g2[0], g2[1]))
            tafla((p, yp + g2[0], g2[1]), (q, yq + g2[0], g2[1]), (q, y_(q, i + 1) + 2, g3[1]), (p, y_(p, i + 1) + 2, g3[1]))
            dodaj([(p, yp + g2[0] - 2, g2[1]), (q, yq + g2[0] - 2, g2[1]), (q, yq + g2[0] + 3, g2[1] + 5), (p, yp + g2[0] + 3, g2[1] + 5)], [(0, 1, 2, 3)], mosiadz)
    # szczyt: ogród na dachu, kopułki, maszty
    a, b = konce(progi - 1); z = POKLAD + progi * wys; f = front(progi - 1)
    plaska([(a, Y_TYL), (a, f + 62), (a + 58, f), (b - 58, f), (b, f + 62), (b, Y_TYL)], z, lupek)
    gaj(a + 40, b - 60, f + 14, f + 60, z, los, 23, (10, 26)); dachy(a + 30, b - 40, f + 80, Y_TYL - 10, z, los, 26)
    for x, h in ((a + 150, 150), (a + 182, 96), (b - 210, 120)): walec(x, f + 96, z, z + h, 5, perla, 6, 2); walec(x, f + 96, z + h, z + h + 7, 3.4, czerwone, 6)
    # jary: szklane wąwozy z ogrodem i kolejką, przecinają tarasy z góry na dół
    for jx, js in jary:
        ya, za, yb, zb = front(0) - 6 + wybr * (jx / 900.0) ** 2, POKLAD + 20, front(progi - 1) + 40, POKLAD + progi * wys + 34
        nach = (zb - za) / (yb - ya); L = yb - ya
        for s in (-1, 1):
            x = jx + s * js / 2
            ciag([(ya - 16, POKLAD), (ya - 16, za + 26), (yb, zb + 26), (yb + 46, zb + 26), (yb + 46, zb - 60), (ya + 40, POKLAD)], x - 6, x + 6, porcelana)
            dodaj([(x - s * 7, ya + 6, za + 12), (x - s * 7, yb, zb + 12), (x - s * 7, yb, zb + 17), (x - s * 7, ya + 6, za + 17)], [(0, 1, 2, 3)], listwa)
        kwad((jx - js / 2, ya, za - 34), (jx + js / 2, ya, za - 34), (jx + js / 2, yb, zb - 34), (jx - js / 2, yb, zb - 34), ziemia)
        for s, m_ in ((-1, None), (1, None)):
            with zmien(lambda x, y, z: (x, ya + (y - 0), z + za - 34 + (y - 0) * nach)):
                gaj(jx + (s * js / 2 if s < 0 else 12), jx + (-12 if s < 0 else s * js / 2), 10, L - 10, 0, los, 19, (10, 26), kwiaty=.10)
        dodaj([(jx - 5, ya, za - 30), (jx + 5, ya, za - 30), (jx + 5, yb, zb - 30), (jx - 5, yb, zb - 30)], [(0, 1, 2, 3)], cieple)
        for j in range(12):
            t = j / 11; y, z = ya + L * t, za + (zb - za) * t; pudlo(jx - js / 2, jx + js / 2, y - 3, y + 3, z + 14, z + 20, mosiadz, 'kod')
        for j in range(4):
            t0, t1 = j / 4, (j + 1) / 4; tafla((jx - js / 2, ya + L * t0, za + 16 + (zb - za) * t0), (jx + js / 2, ya + L * t0, za + 16 + (zb - za) * t0), (jx + js / 2, ya + L * t1, za + 16 + (zb - za) * t1), (jx - js / 2, ya + L * t1, za + 16 + (zb - za) * t1))
        pudlo(jx - js / 2 - 14, jx + js / 2 + 14, yb + 2, yb + 60, zb - 40, zb + 44, satyna, 'd'); pudlo(jx - js / 2, jx + js / 2, yb, yb + 2, zb - 24, zb + 26, cieple, 'dk')


# ══ C. Przystań małych statków: nisko i otwarcie, z przerwą na gwiazdy ══
def _ladowisko(x, y, r, z, los, m=perla):
    obrotowa(x, y, [(POKLAD, r * .55, tytan), (z - 22, r * .62, tytan), (z - 10, r + 6, m), (z, r + 6, m), (z, r - 4, lupek)], 20)
    obrotowa(x, y, [(z + .8, r - 9, listwa), (z + .8, r - 12, None)], 20, wieko=False)
    for i in range(4):
        a = i * pi / 2 + pi / 4; c, s = cos(a), sin(a)
        dodaj([(x + c * r * .34 - s * 4, y + s * r * .34 + c * 4, z + 1), (x + c * r * .34 + s * 4, y + s * r * .34 - c * 4, z + 1), (x + c * r * .74 + s * 4, y + s * r * .74 - c * 4, z + 1), (x + c * r * .74 - s * 4, y + s * r * .74 + c * 4, z + 1)], [(0, 1, 2, 3)], zolty)




def przystan(los):
    kwad((-930, Y_PRZOD, POKLAD + 1), (930, Y_PRZOD, POKLAD + 1), (930, Y_TYL, POKLAD + 1), (-930, Y_TYL, POKLAD + 1), lupek)
    # płyta: krawędzie prowadzenia i drogi kołowania
    for y in (2200, 2560): pudlo(-900, 900, y - 1.6, y + 1.6, 61, 62, polmrok, 'dpt')
    for x in range(-860, 900, 86): pudlo(x, x + 34, 2378, 2381, 61, 62, zolty, 'dptko')
    for i in range(9): kwad((-930 + i * 206, 2114, 61.4), (-926.5 + i * 206, 2114, 61.4), (-926.5 + i * 206, 2856, 61.4), (-930 + i * 206, 2856, 61.4), grafit) if i else None
    for y in (2290, 2470, 2660): kwad((-928, y, 61.4), (928, y, 61.4), (928, y + 3, 61.4), (-928, y + 3, 61.4), grafit)
    for i in range(44): x = -906 + i * 42; pudlo(x, x + 3, 2842, 2845, 61, 66, listwa if i % 4 else cyjan, 'd'); pudlo(x, x + 3, 2126, 2129, 61, 66, cieple, 'd')
    for n_, x, y in (('1', -520, 2250), ('2', -300, 2250), ('3', -340, 2600), ('4', 330, 2420), ('5', 690, 2560)): w.napis(n_, x, y, 62, 40, zolty, True)
    for x, y, r, z in ((-628, 2330, 74, 112), (-388, 2300, 60, 88), (-250, 2540, 74, 112), (430, 2300, 60, 88), (604, 2470, 74, 112)): _ladowisko(x, y, r, z, los)
    # kołyska fregaty: dwa ramiona, które otwierają się nad skrajem
    pudlo(-640, -400, 2610, 2670, POKLAD, 84, tytan, 'd')
    for x in (-590, -520, -450): wreg([(2590, POKLAD), (2584, 118), (2606, 150)], x, 13, 8, porcelana, True); wreg([(2676, 150), (2698, 118), (2692, POKLAD)], x, 13, 8, porcelana, True)
    # hangary: trzy muszle otwarte ku torowi, w środku ciepłe światło
    for x, r in ((-60, 92), (118, 74), (262, 62)):
        for k, (dr, y0, y1, m) in enumerate(((0, 2590, 2850, porcelana), (-9, 2584, 2592, mosiadz))):
            p = [(x + (r + dr) * cos(a), 62 + (r + dr) * 1.12 * sin(a)) for a in (pi * i / 10 for i in range(11))]; g = 14 if k == 0 else 5
            q = [(x + (r + dr - g) * cos(a), 62 + (r + dr - g) * 1.12 * sin(a)) for a in (pi * i / 10 for i in range(11))]
            for (a, b), (c, d) in zip(zip(p, p[1:]), zip(q, q[1:])):
                dodaj([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), (c[0], y0, c[1]), (d[0], y0, d[1]), (d[0], y1, d[1]), (c[0], y1, c[1])],
                      [(0, 1, 2, 3), (5, 4, 7, 6), (1, 0, 4, 5)], [m, grafit, perla if k == 0 else mosiadz])
        dodaj([(x + (r - 14) * cos(pi * i / 10), 2800, 62 + (r - 14) * 1.12 * sin(pi * i / 10)) for i in range(11)], [tuple(range(11))], cieple)
        for y in (2630, 2690, 2750): pudlo(x - r * .5, x + r * .5, y, y + 5, 62 + r * .84, 62 + r * .87, listwa, 'gkp')
        pudlo(x - r * .35, x + r * .35, 2640, 2740, 62, 76, satyna, 'd'); pudlo(x - 3, x + 3, 2560, 2790, 62, 63, zolty, 'dptko')
    # wieża kontroli: smukły trzon, dysk z przeszklonym pierścieniem, taras pod kopułką
    x, y = 742, 2360
    obrotowa(x, y, [(POKLAD, 74, perla), (90, 70, perla), (90, 44, satyna), (150, 25, porcelana), (430, 17, porcelana), (520, 21, mosiadz), (536, 72, porcelana), (556, 86, szyby), (590, 92, porcelana), (602, 94, porcelana), (606, 70, lupek), (606, 34, None)], 20)
    obrotowa(x, y, [(552, 85.5, listwa), (556, 87, None)], 20, wieko=False); okna_w = 20
    for i in range(okna_w):
        a = (i + .5) * 2 * pi / okna_w; c, s = cos(a), sin(a); r = 90.3
        dodaj([(x + c * r - s * 9, y + s * r + c * 9, 563), (x + c * r + s * 9, y + s * r - c * 9, 563), (x + c * (r + 2) + s * 9, y + s * (r + 2) - c * 9, 585), (x + c * (r + 2) - s * 9, y + s * (r + 2) + c * 9, 585)], [(0, 1, 2, 3)], OKNA[0 if i % 3 else 3])
    for i in range(9): a = i * 2 * pi / 9; drzewo(x + 50 * cos(a), y + 50 * sin(a), 606, 12, 24)
    walec(x, y, 606, 650, 30, szyby, 12, 24, gora=perla); walec(x, y, 650, 760, 4, perla, 6, 1.4); walec(x, y, 760, 768, 4.4, czerwone, 6)
    for a in (.5, 2.6, 4.7): rura([(x + 24 * cos(a), y + 24 * sin(a), 90), (x + 18 * cos(a), y + 18 * sin(a), 520)], 3, mosiadz, 5)
    # zbiorniki paliwa i rurociąg do ściany oporowej
    for i, (tx, ty, r) in enumerate(((-838, 2560, 44), (-838, 2664, 44), (-838, 2768, 44), (-742, 2768, 36))):
        obrotowa(tx, ty, [(POKLAD, r * .5, tytan), (76, r * .55, tytan)] + [(76 + r - r * cos(k * pi / 6), max(.1, r * sin(k * pi / 6)), (perla, perla, mosiadz, perla, perla, perla)[k - 1]) for k in range(1, 7)], 12)
        rura([(tx, ty, 72), (tx, 2500, 72)], 6, mosiadz, 5)
    rura([(-838, 2500, 72), (-838, 2150, 72), (-838, 2112, 66)], 8, mosiadz, 6)
    # promy: na lądowiskach, w kolejce i na windach towarowych
    def prom(x, y, z, kat, sk=1.0):
        c, d = cos(kat), sin(kat)
        with zmien(lambda a, b, h: (x + (a * c - b * d) * sk, y + (a * d + b * c) * sk, z + h * sk)):
            loft([[(a, u * b, 5 + g * h) for u, g in ((-1, .15), (-.6, 0), (.6, 0), (1, .15), (.9, .62), (.45, 1), (-.45, 1), (-.9, .62))] for a, b, h in ((-30, 9, 13), (-24, 11, 15), (6, 11, 15), (20, 8.5, 12), (30, 3, 5))],
                 [stal, tytan, stal, perla, porcelana, porcelana, porcelana, perla])
            for u in (-1, 1): walec_x(-37, -20, u * 13, 11, 4.6, stal, 7); walec_x(-38, -37, u * 13, 11, 3.6, FALA[1], 7); pudlo(-14, 8, *sorted((u * 11, u * 20)), 9, 10.6, satyna, 'd')
            dodaj([(21, -7, 13.5), (21, 7, 13.5), (28.4, 3, 8.6), (28.4, -3, 8.6)], [(0, 3, 2, 1)], cieple); pudlo(-20, 2, -11.4, 11.4, 11, 13, OKNA[0], 'dgpt')
            for a in (-18, 10): pudlo(a - 1.5, a + 1.5, -8, 8, 0, 5.4, tytan, 'd')
    for x, y, z, kat, sk in ((-628, 2330, 113, .5, 1.5), (-388, 2300, 89, -1.1, 1.25), (-250, 2540, 113, 2.4, 1.5), (604, 2470, 113, -.4, 1.5), (-60, 2620, 62, -1.57, 1.3), (118, 2625, 62, -1.57, 1.0), (262, 2625, 62, -1.57, .85),
                             (-150, 2380, 61, .1, 1.1), (30, 2392, 61, -.05, 1.1), (190, 2376, 61, .1, 1.1), (-820, 2300, 61, .9, 1.2)): prom(x, y, z, kat, sk)
    for i in range(3): x = -590 + i * 70; loft([[(x + a, 2640 + u * b, 92 + g * h) for u, g in ((-1, .3), (0, 0), (1, .3), (.8, 1), (-.8, 1))] for a, b, h in ((-34, 17, 26), (0, 20, 34), (34, 15 - i * 3, 24 - i * 4))], [tytan, tytan, stal, perla, stal])      # kadłub kutra w kołysce
    # suwnica nad pirsem i stosy skrzyń
    for x in (420, 560): ciag([(2560, POKLAD), (2566, 236), (2826, 236), (2832, POKLAD), (2818, POKLAD), (2812, 216), (2580, 216), (2574, POKLAD)], x - 7, x + 7, porcelana)
    for y in (2590, 2800): pudlo(396, 660, y - 6, y + 6, 236, 250, satyna, 'd')
    pudlo(470, 520, 2584, 2806, 250, 262, tytan, 'd'); pudlo(478, 512, 2680, 2716, 238, 252, cieple, 'g'); rura([(495, 2698, 238), (495, 2698, 150)], 2, stal, 4); pudlo(470, 520, 2688, 2708, 130, 150, zolty, 'g')
    for i in range(46):
        x, y, h = 390 + los.randrange(9) * 27, 2600 + los.randrange(7) * 28, los.choice((1, 1, 2, 3))
        for k in range(h): pudlo(x, x + 24, y, y + 10, 61 + k * 10.4, 71 + k * 10.4, los.choice((satyna, stal, perla, miedz, zolty, tytan)), 'd')
    # pierzeja portowa z dachem-ogrodem i podniesiona promenada wzdłuż toru
    for i in range(7):
        x0 = -900 + i * 62; h = 34 + (i * 37 % 5) * 14; pudlo(x0, x0 + 56, 2440, 2486, POKLAD, POKLAD + h, ciemne, 'd'); pudlo(x0 - 2, x0 + 58, 2437, 2489, POKLAD + h, POKLAD + h + 5, porcelana, 'd')
        okna((x0, 2440), (x0 + 56, 2440), POKLAD + 2, POKLAD + h, los, 11, 11.4, 6.6, .7, .7); gaj(x0 + 2, x0 + 54, 2444, 2484, POKLAD + h + 5, los, 14, (7, 16))
    # magazyny i oranżeria załogi
    pudlo(-20, 330, 2150, 2216, POKLAD, 112, ciemne, 'd'); pudlo(-26, 336, 2144, 2222, 112, 122, porcelana, 'd'); gaj(-16, 326, 2154, 2212, 122, los, 22, (8, 18)); okna((-20, 2150), (330, 2150), 64, 110, los, 12, 11, 6, .7, .5)
    for i in range(18): x = los.uniform(-930 + 60, 340); pudlo(x, x + 24, 2430 + (i % 3) * 14, 2440 + (i % 3) * 14, POKLAD, POKLAD + 10 * los.choice((1, 1, 2)), los.choice((satyna, stal, zolty, perla, miedz)), 'd')
    ludzie(-900, 900, 2120, 2190, 61, los, 40)


# ══ D. Wieże: trzy smukłe domy z ogrodami w przerwach ══
def _wieza(x, y, a, b, z1, los, skret=0.0, przerwy=(.30, .64), zwez=.74):
    """Dom-żagiel: soczewka w planie, porcelanowe ostrza na obu krawędziach, piętra ze szkła, a w przerwach wiszące ogrody."""
    n = 20; H = z1 - POKLAD; z0 = POKLAD
    plan = []
    for i in range(n):                                                                          # soczewka z zaokrąglonymi ostrzami
        t = i * 2 * pi / n; c, s = cos(t), sin(t); plan.append((abs(c) ** .92 * (1 if c > 0 else -1), abs(s) ** 1.28 * (1 if s > 0 else -1)))
    def pkt(i, z, r=1.0):
        t = (z - z0) / H; s = (1 - (1 - zwez) * t ** 1.6) * r; f = skret * t; px, py = plan[i % n]; px, py = px * a * s, py * b * s
        return x + px * cos(f) - py * sin(f), y + px * sin(f) + py * cos(f)
    def pasek(za, zb, ra, rb, m, wierzch=None):
        v = [(*pkt(i, za, ra), za) for i in range(n)] + [(*pkt(i, zb, rb), zb) for i in range(n)]
        dodaj(v, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + ([tuple(range(n, 2 * n))] if wierzch else []), [m] * n + ([wierzch] if wierzch else []))
    ho = 124.0; ciecia = [0.0, *(q for p in przerwy for q in (p, p + ho / H)), 1.0]
    for k in range(len(ciecia) - 1):
        za, zb = z0 + ciecia[k] * H, z0 + ciecia[k + 1] * H; ogrod = k % 2 == 1
        if ogrod:
            pasek(za, zb, .50, .50, szyby); pasek(za - 10, za, .98, 1.08, porcelana); pasek(za, za + 7, 1.08, 1.08, porcelana, lupek); pasek(za - 4, za + 1, 1.085, 1.085, listwa)
            pasek(zb - 9, zb, 1.0, 1.03, porcelana); pasek(zb - 13, zb - 9, .94, .94, cieple, cieple)
            for i in range(n):
                p, q = pkt(i, za, .50), pkt(i + 1, za, .50); okna(p, q, za + 8, zb - 6, los, 11, 11, 7, .7, .75, 1.0)
                for r, h in ((.72, 74), (.93, 48)): px, py = pkt(i, za, r); drzewo(px + los.uniform(-5, 5), py + los.uniform(-5, 5), za + 6, los.uniform(13, 19), los.uniform(h * .6, h), odcien(px, py, los, .10))
                p, q, p2, q2 = pkt(i, za, 1.05), pkt(i + 1, za, 1.05), pkt(i, zb, 1.02), pkt(i + 1, zb, 1.02); tafla((*p, za + 7), (*q, za + 7), (*q2, zb), (*p2, zb))
                if i % 2 == 0: rura([(*p, za + 7), (*p2, zb)], 2.6, mosiadz, 4)
            continue
        ile = max(1, round((zb - za) / 38))
        for j in range(ile):
            z, zz = za + (zb - za) * j / ile, za + (zb - za) * (j + 1) / ile; pasek(z, zz, .965, .965, ciemne)
            for i in range(n):
                p, q = pkt(i, z, .965), pkt(i + 1, z, .965); okna(p, q, z + 2, zz - 5, los, 12.5, 15.5, 8.0, .66, .42, 1.0)
            pasek(zz - 4.5, zz, 1.0, 1.0, perla, perla) if j % 3 != 2 else pasek(zz - 9, zz, 1.02, 1.05, porcelana, porcelana)
    for i, m, gr in ((0, porcelana, 15), (n // 2, porcelana, 15), (n // 4, satyna, 6), (3 * n // 4, satyna, 6), (3 * n // 4 - 2, satyna, 5), (3 * n // 4 + 2, satyna, 5)):
        r = [(*pkt(i, z0 + H * j / 8, 1.04), z0 + H * j / 8) for j in range(9)]
        if gr > 10: r += [(*pkt(i, z1, .80), z1 + 62), (*pkt(i, z1, .30), z1 + 118)]
        rura(r, [gr * 1.25] * 3 + [gr] * (len(r) - 4) + [gr * .5], m, 5)
    # korona: ogród pod szkłem między ostrzami, iglica
    pasek(z1, z1 + 3, .98, .98, porcelana, trawa)
    for i in range(n):
        px, py = pkt(i, z1, .62); drzewo(px, py, z1 + 2, 15, los.uniform(26, 44)); p, q, r_, s_ = pkt(i, z1, .92), pkt(i + 1, z1, .92), pkt(i, z1, .40), pkt(i + 1, z1, .40)
        tafla((*p, z1), (*q, z1), (*s_, z1 + 72), (*r_, z1 + 72))
        if i % 4 == 2: rura([(*p, z1), (*r_, z1 + 72)], 3, mosiadz, 4)
    walec(x, y, z1 + 2, z1 + 74, a * .16, cieple, 8, gora=perla); walec(x, y, z1 + 72, z1 + 250, 6, perla, 6, 1.0); walec(x, y, z1 + 246, z1 + 254, 4, czerwone, 6)


def wieze(los):
    kwad((-930, Y_PRZOD, POKLAD + 1), (930, Y_PRZOD, POKLAD + 1), (930, Y_TYL, POKLAD + 1), (-930, Y_TYL, POKLAD + 1), lupek)
    # cokół: dwa niskie tarasy z ogrodem, z których wyrastają wieże
    for a, b, y0, z0, z1 in ((-900, 330, 2210, POKLAD, 146), (-820, 200, 2330, 146, 232)):
        plan = [(a, Y_TYL), (a, y0 + 60), (a + 60, y0), (b - 60, y0), (b, y0 + 60), (b, Y_TYL)]; bryla(plan, z0, z1 - 10, ciemne); bryla([(x + (9 if x > 0 else -9), y - (9 if y < 2800 else 0)) for x, y in plan], z1 - 10, z1, porcelana, lupek)
        for p, q in zip(plan, plan[1:]): okna(p, q, z0 + 4, z1 - 12, los, 15, 17, 8.4, .66, .5)
        pudlo(a + 60, b - 60, y0 - 7, y0 - 5, z1 - 15, z1 - 11, listwa, 'dkg')
        gaj(a + 24, b - 24, y0 + 10, y0 + 58, z1, los, 22, (10, 26)); szpaler(a + 40, b - 40, y0 + 86, z1, los, 30)
        kr = round((b - a) / 84)
        for j in range(kr + 1): x = a + 20 + (b - a - 40) * j / kr; wreg([(y0 + 2, z1 + 2), (y0 + 20, z1 + 40), (y0 + 66, z1 + 52), (y0 + 104, z1 + 40), (y0 + 116, z1 + 2)], x, 5 if j % 3 else 12, 5 if j % 3 else 9, mosiadz if j % 3 else porcelana, True)
        q = [(y0 + 2, z1 + 2), (y0 + 20, z1 + 40), (y0 + 66, z1 + 52), (y0 + 104, z1 + 40), (y0 + 116, z1 + 2)]
        for s, t in zip(q, q[1:]): tafla((a + 20, *s), (b - 20, *s), (b - 20, *t), (a + 20, *t))
    _wieza(-560, 2550, 138, 80, 980, los, .30, (.50,)); _wieza(-235, 2640, 158, 88, 1640, los, -.42); _wieza(85, 2560, 124, 74, 1240, los, .40, (.44,))
    for (xa, ya), (xb, yb), z in (((-450, 2570), (-375, 2615), 560), ((-110, 2620), (-20, 2585), 760)):       # mosty z ogrodem
        rura([(xa, ya, z), (xb, yb, z)], 24, perla, 8); rura([(xa, ya, z + 6), (xb, yb, z + 6)], 25, szyby, 8)
    _kopula(610, 2470, 96, 232, 250, los, 16, (26, 60), 26)
    szpaler(-880, 900, 2150, POKLAD, los, 42, (9, 14), (18, 30), .8); ludzie(-900, 900, 2120, 2190, 61, los, 40); dachy(340, 900, 2780, 2850, POKLAD, los, 14)


# ══ S. Pierścień mocy: przęsło wyróżnione, zasobnik energii przyspieszacza ══
def pierscien(los):
    kwad((-930, Y_PRZOD, POKLAD + 1), (930, Y_PRZOD, POKLAD + 1), (930, Y_TYL, POKLAD + 1), (-930, Y_TYL, POKLAD + 1), lupek)
    cy, cz, N = 2384.0, 676.0, 48
    def tor_(r, a): return cy + r * cos(a), cz + r * sin(a)
    def pas(profil, m, a0=0.0, a1=2 * pi, n=N):
        """Przekrój (promień, x) obrócony wokół osi pierścienia."""
        pel = abs(a1 - a0 - 2 * pi) < 1e-6; ile = n if pel else n + 1; k = len(profil)
        s = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(profil, profil[1:] + profil[:1])); pr = profil if s > 0 else profil[::-1]
        v = [(x, *tor_(r, a0 + (a1 - a0) * i / n)) for i in range(ile) for r, x in pr]
        f = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % ile) * k + (j + 1) % k, ((i + 1) % ile) * k + j) for i in range(n) for j in range(k)]
        if not pel: f += [tuple(range(k - 1, -1, -1)), tuple(range(len(v) - k, len(v)))]
        dodaj(v, f, m)
    # rdzeń, wewnętrzna muszla z żarem uzwojeń, mosiężny próg, płyty powłoki ze szczelinami
    pas([(372, -78), (486, -88), (500, -50), (500, 50), (486, 88), (372, 78)], grafit)
    pas([(352, -58), (374, -70), (374, 70), (352, 58)], mosiadz); pas([(349, -30), (353, -30), (353, 30), (349, 30)], listwa)
    pas([(362, -92), (384, -98), (384, -70), (362, -70)], mosiadz); pas([(362, 70), (384, 70), (384, 98), (362, 92)], mosiadz)
    pas([(388, -91), (396, -91), (396, -84), (388, -84)], listwa); pas([(388, 84), (396, 84), (396, 91), (388, 91)], listwa)
    for i in range(24):
        a0, a1 = (i + .035) * pi / 12, (i + .965) * pi / 12; m = porcelana if i % 6 else perla
        pas([(400, -100), (478, -108), (512, -72), (512, 72), (478, 108), (400, 100), (400, 80), (400, -80)], m, a0, a1, 2)
    for sg in (-1, 1):                                                                          # wnęka z pasem okien na czole i mosiężna intarsja
        pas([(441, sg * 104.5), (463, sg * 106.6), (463, sg * 107.4), (441, sg * 105.4)][::sg], grafit)
        pas([(468, sg * 107), (471, sg * 107.3), (471, sg * 108.6), (468, sg * 108.4)][::sg], mosiadz)
        for i in range(168):
            if los.random() < .74 and i % 7:
                q0, q1 = i * 2 * pi / 168, (i + .62) * 2 * pi / 168; xx = sg * 108.0
                v = [(xx, *tor_(r, q)) for r, q in ((447, q0), (447, q1), (456, q1), (456, q0))]; dodaj(v, [(0, 1, 2, 3)], los.choices(OKNA, (7, 2, 1, 3, 1))[0])
        for i in range(24):                                                                     # wymienniki i lampy na płytach
            y, z = tor_(420, (i + .5) * pi / 12)
            if i % 3: walec_x(sg * 101, sg * 107, y, z, 8, grafit, 8); walec_x(sg * 107, sg * 108, y, z, 5, mosiadz, 6)
            else: walec_x(sg * 101, sg * 108, y, z, 12, satyna, 10); walec_x(sg * 108, sg * 110, y, z, 7, listwa, 8)
    for i in range(8):                                                                          # obejmy: ściągają płyty z rdzeniem, na grzbiecie chłodnice
        a = i * pi / 4 + pi / 8; da = .040
        pas([(392, -112), (486, -118), (522, -80), (522, 80), (486, 118), (392, 112), (392, 96), (392, -96)], satyna, a - da, a + da, 2)
        pas([(400, -121), (474, -121), (474, -114), (400, -114)], tytan, a - da * .5, a + da * .5, 1); pas([(400, 114), (474, 114), (474, 121), (400, 121)], tytan, a - da * .5, a + da * .5, 1)
    for i in range(72):                                                                         # żebra uzwojeń na złotym progu
        a = i * 2 * pi / 72; pas([(343, -52), (354, -56), (354, -36), (343, -36)], grafit, a, a + .022, 1); pas([(343, 36), (354, 36), (354, 56), (343, 52)], grafit, a, a + .022, 1)
    for i in range(46):                                                                         # radiatory na obwodzie od strony kosmosu i spodu
        a = -1.15 + i * .050
        if a < 1.0 and abs(a) > .27: pas([(511, -52), (530, -46), (530, 46), (511, 52)], perla if i % 2 else stal, a, a + .014, 1)
    # korona pierścienia: sad pod szkłem z widokiem na planetę
    a0, a1, k_ = 1.10, 2.35, 13
    for i in range(k_):
        q, r = a0 + (a1 - a0) * i / k_, a0 + (a1 - a0) * (i + 1) / k_
        for j in range(3):
            for xx in (-40, -8, 26): y, z = tor_(512, q + (r - q) * (j + los.random() * .6) / 3); drzewo(xx + los.uniform(-8, 8), y, z - 2, los.uniform(11, 16), los.uniform(20, 36), odcien(y * 2, xx, los, .12))
        for (ra, xa), (rb, xb) in (((514, -66), (548, -40)), ((548, -40), (548, 40)), ((548, 40), (514, 66))): tafla((xa, *tor_(ra, q)), (xa, *tor_(ra, r)), (xb, *tor_(rb, r)), (xb, *tor_(rb, q)))
        for (ra, xa), (rb, xb) in (((514, -66), (548, -40)), ((548, -40), (548, 40)), ((548, 40), (514, 66))): rura([(xa, *tor_(ra, q)), (xb, *tor_(rb, q))], 2.6 if i % 3 else 5, mosiadz if i % 3 else porcelana, 4)
    pas([(510, -72), (520, -72), (520, -64), (510, -64)], porcelana, a0 - .03, a1 + .03, 20); pas([(510, 64), (520, 64), (520, 72), (510, 72)], porcelana, a0 - .03, a1 + .03, 20)
    pas([(512, -73.5), (515, -73.5), (515, -72), (512, -72)], listwa, a0, a1, 20)
    # stopy: dwa filary obejmują pierścień, między nimi hala transformatorów
    for s in (-1, 1):
        ciag([(cy - 440, POKLAD), (cy - 440, 150), (cy - 300, 330), (cy - 210, 330), (cy - 150, 230), (cy + 150, 230), (cy + 210, 330), (cy + 300, 330), (cy + 440, 150), (cy + 440, POKLAD)], s * 118 - 14, s * 118 + 14, porcelana)
        ciag([(cy - 380, POKLAD), (cy - 380, 132), (cy - 286, 268), (cy - 236, 268), (cy - 166, 192), (cy + 166, 192), (cy + 236, 268), (cy + 286, 268), (cy + 380, 132), (cy + 380, POKLAD)], s * 133 - 1.5, s * 133 + 1.5, satyna)
        pudlo(s * 136 - 1, s * 136 + 1, cy - 150, cy + 150, 148, 176, cieple, 'd')
    for s in (-1, 1): pudlo(s * 300 - 164, s * 300 + 164, 2190, 2600, POKLAD, 196, ciemne, 'd'); pudlo(s * 300 - 172, s * 300 + 172, 2182, 2608, 196, 210, perla, 'd')
    for s in (-1, 1):
        a, b = s * 300 - 164, s * 300 + 164
        okna((a, 2190), (b, 2190), 66, 194, los, 15, 16, 8.2, .66, .5); okna((a, 2600), (a, 2190), 66, 194, los, 15, 16, 8.2, .66, .5); okna((b, 2600), (a, 2600), 66, 194, los, 15, 16, 8.2, .66, .4)
        gaj(a + 6, b - 6, 2196, 2300, 210, los, 24, (10, 26)); dachy(a + 10, b - 10, 2330, 2590, 210, los, 16)
        for i in range(7): x = a + 20 + i * 48; wreg([(2188, 212), (2204, 252), (2250, 266), (2296, 252), (2308, 212)], x, 5 if i % 3 else 11, 5 if i % 3 else 8, mosiadz if i % 3 else porcelana, True)
        q = [(2188, 212), (2204, 252), (2250, 266), (2296, 252), (2308, 212)]
        for g, t in zip(q, q[1:]): tafla((a + 20, *g), (b - 20, *g), (b - 20, *t), (a + 20, *t))
    # baterie kondensatorów: szeregi walców z miedzianymi głowicami
    for s in (-1, 1):
        for i in range(4):
            for j in range(4):
                x, y = s * (540 + i * 98), 2196 + j * 104; r = 34
                obrotowa(x, y, [(POKLAD, r + 6, grafit), (74, r + 6, grafit), (74, r, perla), (208, r, perla), (208, r - 5, miedz), (226, r - 5, miedz), (226, r + 2, perla), (240, r - 8, perla)], 10)
                obrotowa(x, y, [(132, r + .8, oprawa if (i + j) % 5 == 0 else mosiadz), (139, r + .8, None)], 10, wieko=False)
            rura([(s * (540 + i * 98), 2196, 244), (s * (540 + i * 98), 2540, 244)], 4, miedz, 5)
        rura([(s * 470, 2300, 236), (s * 520, 2300, 256), (s * 850, 2300, 256)], 6, perla, 6)
        # radiatory zwrócone krawędzią do Słońca, od strony kosmosu
        for i in range(9): x = s * (190 + i * 82); pudlo(x - 3, x + 3, 2640, 2884, 78, 330 - i * 16, perla if i % 2 else satyna, 'd'); pudlo(x - 5, x + 5, 2640, 2884, 330 - i * 16, 336 - i * 16, tytan, 'd')
        rura([(s * 180, 2700, 92), (s * 860, 2700, 92)], 13, mosiadz, 6)
    # żyły zasilające: z pierścienia przez ścianę oporową w pień energetyczny toru
    for i in range(6):
        x = -62.5 + i * 25; rura([(x, cy - 330, 250), (x, 2120, 188), (x, 2060, 190), (x, 1930, 188), (x, 1872, 96), (x, 1858, 60)], 8.5, miedz if i % 2 else mosiadz, 7)
    pudlo(-84, 84, 1853, 1880, -20, 84, satyna); pudlo(-80, 80, 1852, 1853.5, 34, 40, listwa, 'dk')
    for s in (-1, 1): pudlo(s * 92 - 7, s * 92 + 7, 1868, 2104, 60, 214, porcelana, 'd')
    # napis na pierścieniu od strony nadlatujących
    with zmien(lambda x, y, z: (-y - 136, x + cy, z)): w.napis('TERRA NOVA', 0, 0, 176, 44, godlo)
    with zmien(lambda x, y, z: (-y - 114, x + cy, z)): w.znak(0, 0, cz + 438, 62, godlo)
    szpaler(-900, -480, 2142, POKLAD, los, 40, (9, 13), (18, 28)); szpaler(480, 900, 2142, POKLAD, los, 40, (9, 13), (18, 28)); ludzie(-900, 900, 2114, 2180, 61, los, 40)


def walec_x(x0, x1, y, z, r, m, n=8):
    if x1 < x0: x0, x1 = x1, x0
    v = [(x, y + r * cos((i + .5) * 2 * pi / n), z + r * sin((i + .5) * 2 * pi / n)) for x in (x0, x1) for i in range(n)]
    dodaj(v, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], m)


# ══ Dzielnice wiszące pod torem ══
def wiszace(x0, x1, y0, y1, z, los, pieter=3, wys=92.0):
    """Odwrócony ziggurat: na wierzchu ogród pod szkłem, widoczny przez prześwit toru, niżej piętra z widokiem na planetę."""
    for i in range(pieter):
        a, b, c, d = x0 + i * 70, x1 - i * 90, y0 + i * 34, y1 - i * 26; zg, zd = z - i * wys, z - (i + 1) * wys
        plan = [(a, c + 30), (a + 40, c), (b - 40, c), (b, c + 30), (b, d - 30), (b - 40, d), (a + 40, d), (a, d - 30)]
        bryla(plan, zd, zg - 9, ciemne, None, tytan); bryla([(px + (8 if px > (a + b) / 2 else -8), py + (8 if py > (c + d) / 2 else -8)) for px, py in plan], zg - 9, zg, porcelana, lupek, perla)
        for p, q in zip(plan, plan[1:] + plan[:1]): okna(p, q, zd + 3, zg - 11, los, 15, 19, 8.6, .66, .5)
    a, b, c, d = x0 + 14, x1 - 14, y0 + 12, y1 - 12
    gaj(a, b, c, (c + d) / 2 - 14, z, los, 23, (10, 28)); gaj(a, b, (c + d) / 2 + 14, d, z, los, 23, (10, 28)); pudlo(a, b, (c + d) / 2 - 3, (c + d) / 2 + 3, z, z + 2, listwa, 'dpt')
    p = ostroluk((c + d) / 2, z + 4, (d - c) / 2 + 6, 62, 8); m = round((b - a) / 78)
    for i in range(m + 1): wreg(p, a + (b - a) * i / m, 5 if i % 3 else 11, 5 if i % 3 else 8, mosiadz if i % 3 else porcelana, True)
    for q, s in zip(p, p[1:]): tafla((a, *q), (b, *q), (b, *s), (a, *s))
    for x in (x0 + 90, x1 - 90):
        for y in (y0 + 30, y1 - 30): rura([(x, y, z), (x, y, -640)], 9, perla, 6)


def belweder(x, los):
    """Od planety: mały taras widokowy pod szkłem, zawsze poniżej osi pasa, żeby nie zasłonić globu."""
    y, z, r = -2010.0, -292.0, 104.0
    obrotowa(x, y, [(z - 120, 18, tytan), (z - 34, 60, perla), (z - 12, r + 8, porcelana), (z, r + 8, porcelana), (z, r, lupek)], 20)
    obrotowa(x, y, [(z - 24, 84, cieple), (z - 17, 98, None)], 20, wieko=False)
    for i in range(14): a = i * 2 * pi / 14; drzewo(x + 76 * cos(a), y + 76 * sin(a), z, 14, los.uniform(20, 34), odcien(x + 60 * i, y, los, .05))
    for i in range(7): a = i * 2 * pi / 7; drzewo(x + 42 * cos(a), y + 42 * sin(a), z, 13, los.uniform(26, 38))
    walec(x, y, z, z + 26, 17, cieple, 10, gora=satyna)
    w_ = [(z + 74 * sin(k * pi / 8), r * cos(k * pi / 8)) for k in range(5)]
    for i in range(12):
        a, b = i * pi / 6, (i + 1) * pi / 6
        rura([(x + rr * cos(a), y + rr * sin(a), zz) for zz, rr in w_[:4]] + [(x, y, z + 76)], 3, mosiadz if i % 3 else porcelana, 4)
        for (za, ra), (zb, rb) in zip(w_, w_[1:]):
            q = [(x + ra * cos(a), y + ra * sin(a), za), (x + ra * cos(b), y + ra * sin(b), za), (x + rb * cos(b), y + rb * sin(b), zb), (x + rb * cos(a), y + rb * sin(a), zb)]; tafla(*(q if rb > 1 else q[:3]))
    ciag([(-1908, -340), (-1908, -296), (-1780, -296), (-1780, -340), (-1700, -470), (-1740, -500)], x - 22, x + 22, [perla, lupek, tytan, perla, tytan, perla])
    for s in (-1, 1): pudlo(x + s * 20 - 1, x + s * 20 + 1, -1908, -1784, -296, -291, polmrok, 'd')


ODMIANY = {
    'A': ('Przęsło A oranżerie', lambda l: (oranzerie(l), wiszace(-330, 360, 700, 1190, -905, l)), 'przeslo'),
    'B': ('Przęsło B tarasy', lambda l: (tarasy(l), belweder(560, l), wiszace(-660, 60, 700, 1190, -905, l)), 'przeslo'),
    'C': ('Przęsło C przystań', lambda l: (przystan(l), wiszace(140, 820, 690, 1130, -905, l, 2)), 'przeslo'),
    'D': ('Przęsło D wieże', lambda l: (wieze(l), belweder(-300, l)), 'przeslo'),
    'S': ('Przęsło S pierścień mocy', lambda l: pierscien(l), 'wyroznione'),
}
