# ŻYWY GRZBIET — tunel pod miastem jako podziemna aleja. Trzy nawy: środkiem pas główny nad wodą, po bokach pasy ruchu, za nimi
# za szkłem pasaże z drzewami i sklepami, z których ludzie patrzą na okręty. Strop to sklepienie na kolumnach-drzewach z ciągłym
# świetlikiem („sztuczne niebo”). Co kilka segmentów studnia: kilkanaście poziomów miasta wokół szybu ze światłem i wodospadem.
# Wnętrze mieści się w Z −735…+848 od osi pasów (dno kanału i spód kadłuba).
from narz import *
import tor
import grzbiet
from tor import X0, X1

Y_SZKLA = 1874.0                                     # tafla między pasem a pasażem
Z_SPACER, Z_GZYMS = 40.0, 486.0
DNO, STROP = -735.0, 846.0
niebo = w.nowy_kolor('Grzbiet • świetlik', (.36, .46, .56), .81)
noc = w.nowy_kolor('Grzbiet • nocne sklepienie', (.030, .085, .135))
gwiazda = w.nowy_kolor('Grzbiet • gwiazda', (1.0, .66, .30), .81)
niebo_cieple = w.nowy_kolor('Grzbiet • świetlik ciepły', (.52, .34, .17), .81)


def sklep(y):
    """Podniebienie sklepienia nad punktem y."""
    return 520 + 296 * math.sqrt(max(0.0, 1 - (y / 1872.0) ** 2))


def nawa_dno(a=X0, b=X1, glowny=True):
    """Dno: chodniki techniczne i dwa kanały wody w prześwitach, w których odbija się strop."""
    for s in (-1, 1):
        y0, y1 = (676, 1010) if s > 0 else (452, 1010)
        kwad((a, s * y0, -668), (b, s * y0, -668), (b, s * y1, -668), (a, s * y1, -668), woda); tafla((a, s * y0, -640), (b, s * y0, -640), (b, s * y1, -640), (a, s * y1, -640))
        for y in (y0, y1 - 14): pudlo(a, b, *sorted((s * y, s * (y + 14))), -668, -628, perla, 'dpt')
        pudlo(a, b, *sorted((s * (y1 - 16), s * (y1 - 13))), -650, -645, listwa, 'dpt')
        kwad((a, s * 1238, -650), (b, s * 1238, -650), (b, s * 1900, -650), (a, s * 1900, -650), woda); tafla((a, s * 1246, -622), (b, s * 1246, -622), (b, s * 1896, -622), (a, s * 1896, -622))
    if not glowny: kwad((a, -1010, DNO + 3), (b, -1010, DNO + 3), (b, 1010, DNO + 3), (a, 1010, DNO + 3), lupek)
    kwad((a, -2890, DNO), (b, -2890, DNO), (b, 2890, DNO), (a, 2890, DNO), grafit)


def sklepienie(a=X0, b=X1, od=0.0, zebra=12, do=1872.0, strony=(-1, 1)):
    """Strop: środkowy świetlik, dwa pasy boczne, granatowe kasetony z gwiazdozbiorami między żebrami. `od` > 0 — same połówki nad
    pasami bocznymi, `do` < 1872 — strona otwarta na studnię."""
    pasy = [(0, 250, niebo), (250, 300, mosiadz), (300, 640, noc), (640, 664, mosiadz), (664, 1080, noc), (1080, 1120, mosiadz), (1120, 1330, niebo_cieple), (1330, 1370, mosiadz), (1370, 1640, noc), (1640, 1660, mosiadz), (1660, 1872, porcelana)]
    for s in strony:
        for y0, y1, m in pasy:
            if y1 <= od or y0 >= do: continue
            y0 = max(y0, od); y1 = min(y1, do); g = 12 if m in (niebo, niebo_cieple) else 0
            kwad((a, s * y0, sklep(y0) + g), (b, s * y0, sklep(y0) + g), (b, s * y1, sklep(y1) + g), (a, s * y1, sklep(y1) + g), m)
        for y in (250, 300, 1120, 1330):
            if od < y < do + 1: pudlo(a, b, s * y - 7, s * y + 7, sklep(y) - 16, sklep(y) + 14, satyna, 'gpt')
        for y in (480, 880, 1500):
            if od < y < do: pudlo(a, b, s * y - 3, s * y + 3, sklep(y) - 5, sklep(y) + 2, polmrok if y != 880 else listwa, 'gpt')
        if do < 1872: ciag([(s * (do - 26), sklep(do) - 34), (s * (do - 26), sklep(do) + 60), (s * (do + 10), sklep(do) + 60), (s * (do + 10), sklep(do) - 34)], a, b, porcelana, True); pudlo(a, b, *sorted((s * (do + 10), s * (do + 13))), sklep(do) - 20, sklep(do) - 12, listwa, 'pt')
        # gwiazdozbiory: złote punkty i cienkie linie na granatowych kasetonach
        lo = random.Random(int(a) * 7 + s); popr = None
        for _ in range(int((b - a) / 13)):
            y, x, r = lo.uniform(318, 1630), lo.uniform(a + 20, b - 20), lo.choice((3.4, 3.4, 5, 8))
            if y < od + 20 or y > do - 60 or 1070 < y < 1390: continue
            z = sklep(y) - 1.2; kwad((x - r, s * y, z), (x, s * (y - r), z), (x + r, s * y, z), (x, s * (y + r), z), gwiazda)
            if popr and math.hypot(x - popr[0], y - popr[1]) < 190 and (popr[1] < 640) == (y < 640) and (popr[1] < 1080) == (y < 1080):
                l = math.hypot(x - popr[0], y - popr[1]); nx, ny = -(y - popr[1]) / l * 1.2, (x - popr[0]) / l * 1.2; z2 = sklep(popr[1]) - 1.2
                kwad((popr[0] - nx, s * (popr[1] - ny), z2), (popr[0] + nx, s * (popr[1] + ny), z2), (x + nx, s * (y + ny), z), (x - nx, s * (y - ny), z), polmrok)
            popr = (x, y)
    n = 14; ys = [do - (do - od) * i / n for i in range(n + 1)]
    for i in range(zebra):
        x = a + (i + .5) * (b - a) / zebra
        for s in (-1, 1): wreg([(s * y, sklep(y) + 4) for y in ys], x, 16, 26 * s, porcelana, True) if od else None
    if not od:
        ys = [-do + (do + 1872) * i / 22 for i in range(23)]
        ys = ys if do == 1872 else ys[::2]
        for i in range(zebra): x = a + (i + .5) * (b - a) / zebra; wreg([(y, sklep(y) + 4) for y in ys], x, 15, -26, porcelana)


def kolumna(x, y, los, od=0.0, do=1872.0):
    """Kolumna-drzewo: pień wyrasta z alei między pasami, konary niosą sklepienie."""
    pien = [(0, 0, -566), (0, 0, -330), (0, 0, 60), (0, 0, 330)]
    rura([(x, y, z) for _, _, z in pien], [58, 40, 31, 36], porcelana, 10)
    for i in range(5): a = i * 2 * pi / 5; rura([(x + 50 * cos(a), y + 50 * sin(a), -540), (x + 36 * cos(a), y + 36 * sin(a), -320), (x + 28 * cos(a), y + 28 * sin(a), 60), (x + 34 * cos(a), y + 34 * sin(a), 330)], 5, mosiadz, 4)
    for dx, dy in ((-300, -380), (300, -380), (-330, 330), (330, 330), (0, -600), (0, 520), (-190, 0), (190, 0)):
        if od and abs(y) + dy < od and dy < 0: dy = -(abs(y) - od - 10)
        dy = min(dy, do - abs(y) - 12); yk = y + (dy if y > 0 else -dy); zk = sklep(yk) - 4; p = [(x, y, 250), (x + dx * .16, y + (yk - y) * .16, 250 + (zk - 250) * .48), (x + dx * .52, y + (yk - y) * .52, 250 + (zk - 250) * .82), (x + dx, yk, zk)]
        if yk * (1 if y > 0 else -1) < 1000:                                                   # konar nad pas główny: najpierw w górę, potem ponad skrajnią
            g = 1 if y > 0 else -1; p = [(x, y, 250), (x + dx * .12, y - g * 34, 480), (x + dx * .34, g * 1048, 692), (x + dx * .50, g * 940, 754), (x + dx, yk, zk - 4)]
        rura(p, [27, 21, 15, 11] if len(p) == 4 else [27, 22, 17, 14, 11], porcelana, 6)
    obrotowa(x, y, [(-566, 74, satyna), (-548, 74, listwa), (-542, 74, satyna), (-534, 62, None)], 12, wieko=False)
    for i in range(7): a = i * 2 * pi / 7 + .3; drzewo(x + 92 * cos(a), y + 74 * sin(a) * .9, -548, 24, los.uniform(60, 104), odcien(x + 90 * i, y, los, .12))


def arkada(a, b, los, przesel):
    """Szklana ściana pasażu: porcelanowe łuki między filarami, tafle i mosiężny ślemię."""
    k = (b - a) / przesel; z0, z1 = Z_SPACER + 34, Z_GZYMS
    for i in range(przesel + 1):
        x = a + i * k
        if i in (0, przesel): x += 9 if i == 0 else -9
        ciag([(Y_SZKLA - 16, z0 - 30), (Y_SZKLA - 20, z1), (Y_SZKLA + 16, z1), (Y_SZKLA + 16, z0 - 30)], x - 8, x + 8, porcelana, True)
    for i in range(przesel):
        xa, xb = a + i * k + 8, a + (i + 1) * k - 8; c, r = (xa + xb) / 2, (xb - xa) / 2; zs = z1 - r * .86; n = 8
        luk = [(c - r * cos(pi * j / n), zs + r * .80 * sin(pi * j / n)) for j in range(n + 1)]
        for (x_, z_), (x2, z2) in zip(luk, luk[1:]):
            dodaj([(x_, Y_SZKLA - 14, z_), (x2, Y_SZKLA - 14, z2), (x2, Y_SZKLA - 14, z1), (x_, Y_SZKLA - 14, z1), (x_, Y_SZKLA + 10, z_), (x2, Y_SZKLA + 10, z2)], [(0, 1, 2, 3), (1, 0, 4, 5)], [perla, mosiadz])
        tafla((xa, Y_SZKLA, z0), (xb, Y_SZKLA, z0), (xb, Y_SZKLA, z1), (xa, Y_SZKLA, z1))
        for x in (c - r / 3, c + r / 3): pudlo(x - 1.6, x + 1.6, Y_SZKLA - 3, Y_SZKLA + 3, z0, zs + r * .70, mosiadz, 'dg')
    pudlo(a, b, Y_SZKLA - 4, Y_SZKLA + 4, 214, 219, mosiadz, 'pt')


def przyziemie(a, b, los):
    """Pod ścianą oporową: niska arkada warsztatów i schronów, światło odbija się w kanale."""
    kwad((a, 1898, DNO), (b, 1898, DNO), (b, 1898, -250), (a, 1898, -250), perla); n = max(1, round((b - a) / 78.8)); k = (b - a) / n
    pudlo(a, b, 1886, 1898, -622, -606, porcelana, 'dptk'); pudlo(a, b, 1880, 1898, -296, -276, porcelana, 'ptk'); pudlo(a, b, 1884, 1886, -300, -296, listwa, 'ptgk')
    for i in range(n):
        x0, x1 = a + i * k + 13, a + (i + 1) * k - 13; c, r = (x0 + x1) / 2, (x1 - x0) / 2; z = -390
        dodaj([(x0, 1897, -606), (x1, 1897, -606)] + [(c + r * cos(pi * j / 6), 1897, z + r * 1.2 * sin(pi * j / 6)) for j in range(7)], [tuple(range(9))], los.choice(OKNA[:3] + OKNA[:2] + [szyby]))
        pudlo(max(a + 1, a + i * k - 6), a + i * k + 6, 1882, 1898, -606, -296, porcelana, 'dgk')
        if i % 3 == 1: pudlo(c - r, c + r, 1870, 1897, -512, -506, satyna, 'ptk')


def kres():
    """Daleki koniec tunelu: poświata następnej dzielnicy zamiast czarnej dziury. Pasy ruchu przechodzą przez nią otworami."""
    for y0, y1, z0, z1 in ((-1245, 1245, DNO + 5, 800), (-1900, -1855, DNO + 5, 640), (1855, 1900, DNO + 5, 640), (-1855, -1245, 305, 700), (1245, 1855, 305, 700), (-1855, -1245, DNO + 5, -255), (1245, 1855, DNO + 5, -255)):
        kwad((0, y0, z0), (0, y1, z0), (0, y1, z1), (0, y0, z1), niebo_cieple)


def pasaz(a, b, los, rz=1.0):
    """Pasaż (strona +Y; od planety odbity): ściana oporowa pasa, promenada z drzewami, cztery piętra sklepów i domów z balkonami."""
    grzbiet.sciana_oporowa(a, b); przyziemie(a, b, los)
    kwad((a, 1866, Z_SPACER), (b, 1866, Z_SPACER), (b, 2420, Z_SPACER), (a, 2420, Z_SPACER), lupek)
    pudlo(a, b, Y_SZKLA - 14, Y_SZKLA + 14, Z_SPACER, Z_SPACER + 34, porcelana, 'dpt'); pudlo(a, b, Y_SZKLA + 14, Y_SZKLA + 17, Z_SPACER + 20, Z_SPACER + 25, cieple, 'dpt')
    arkada(a, b, los, max(1, round((b - a) / 157.7)))
    L = b - a; m = 8
    gaj(a + m, b - m, 1916, 1966, Z_SPACER, los, 25, (26, 66), pelne=True, kwiaty=.06); gaj(a + m, b - m, 2120, 2176, Z_SPACER, los, 27, (22, 60), kwiaty=.10)
    for y in (1984, 2106): pudlo(a, b, y - 1.6, y + 1.6, Z_SPACER, Z_SPACER + 3, listwa, 'dpt')
    kwad((a, 2030, Z_SPACER + 1), (b, 2030, Z_SPACER + 1), (b, 2060, Z_SPACER + 1), (a, 2060, Z_SPACER + 1), woda); tafla((a, 2030, Z_SPACER + 2), (b, 2030, Z_SPACER + 2), (b, 2060, Z_SPACER + 2), (a, 2060, Z_SPACER + 2))
    grzbiet.ludzie(a + 20, b - 20, 1986, 2104, Z_SPACER, los, int(L / 56))
    for i in range(4):                                                                          # piętra cofają się ku górze, na każdym balkon z zielenią
        y, z0, z1 = 2216 + i * 34, Z_SPACER + i * 108, Z_SPACER + (i + 1) * 108
        kwad((a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1), ciemne)
        okna((a, y), (b, y), z0 + 4, z1 - 12, los, (17 if i else 26) * rz, 30 if i else 84, 19 if i else 62, .60 if i else .74, .62 if i else .92, 1.2, (8, 3, 1, 4, 1), False)
        if i < 3:
            pudlo(a, b, y - 22, y + 34, z1 - 10, z1, porcelana, 'ptk'); pudlo(a, b, y - 22.8, y - 22, z1 - 8, z1 - 3, listwa, 'dgptk'); gaj(a + m, b - m, y - 18, y + 4, z1, los, 24, (9, 22), kwiaty=.10)
    # strop pasażu i gzyms, z którego wyrasta sklepienie
    kwad((a, 1880, Z_GZYMS + 4), (b, 1880, Z_GZYMS + 4), (b, 2420, Z_GZYMS + 4), (a, 2420, Z_GZYMS + 4), perla)
    for y in (1950, 2080, 2190): pudlo(a, b, y - 9, y + 9, Z_GZYMS - 4, Z_GZYMS + 4, listwa, 'gptok')
    ciag([(1852, 486), (1840, 498), (1840, 530), (1862, 552), (1910, 552), (1910, 486)], a, b, [porcelana, porcelana, porcelana, perla, perla, perla], False)
    pudlo(a, b, 1837, 1840, 508, 518, listwa, 'ptk')


def studnia(a, b, los, pieter=12):
    """Szyb przez miasto: balkony na planie muszli, mosty, windy, wodospad; z góry pada światło dzienne."""
    z0, z1 = DNO, STROP; H = (z1 - z0) / pieter; n = 10
    def obrys(cof, gl=0.0): return [(a + (b - a) * j / n, 1905 + (960 - cof) * (1 - abs(2 * j / n - 1) ** 3.2) ** .5 + gl) for j in range(n + 1)]
    grzbiet.sciana_oporowa(a, b, False); przyziemie(a, b, los); kwad((a, 1902, 40), (b, 1902, 40), (b, 2040, 40), (a, 2040, 40), lupek); gaj(a + 6, b - 6, 1908, 1950, 40, los, 30, (18, 40), kwiaty=.1)
    pudlo(a, b, 1950, 1953, 40, 43, listwa, 'dpt')
    for i in range(pieter):
        z, zg = z0 + i * H, z0 + (i + 1) * H; tyl = obrys(18); przod = obrys(150 + 26 * sin(i * 1.3) + (34 if i % 3 == 0 else 0))
        for (p, q) in zip(tyl, tyl[1:]):
            kwad((*p, z), (*q, z), (*q, zg), (*p, zg), ciemne); okna(p, q, z + 5, zg - 4, los, 30, 39, 21, .50, .60, 1.5, (8, 3, 1, 3, 1), False)
            for h in (.5,): zz = z + H * h; dodaj([(p[0], p[1] - 9, zz), (q[0], q[1] - 9, zz), (q[0], q[1] - 9, zz + 6), (p[0], p[1] - 9, zz + 6), (*q, zz + 6), (*p, zz + 6)], [(0, 1, 2, 3), (3, 2, 4, 5)], perla)
        if i:
            for j in range(n):
                p, q, r, t = przod[j], przod[j + 1], tyl[j + 1], tyl[j]
                if t[1] - p[1] < 12 and r[1] - q[1] < 12: continue
                p, q = (p[0], max(p[1], 1905)), (q[0], max(q[1], 1905))
                dodaj([(*p, z), (*q, z), (*r, z), (*t, z), (*p, z - 11), (*q, z - 11), (*r, z - 11), (*t, z - 11)], [(0, 1, 2, 3), (4, 5, 1, 0), (7, 6, 5, 4)], [lupek, porcelana, perla])
                dodaj([(p[0], p[1] - .8, z - 8), (q[0], q[1] - .8, z - 8), (q[0], q[1] - .8, z - 3), (p[0], p[1] - .8, z - 3)], [(0, 1, 2, 3)], listwa if i % 2 else cieple)
                zywoplot((p[0], p[1] + 3), (q[0], q[1] + 3), z, los, 4, 30, (18, 46))
    kwad((a, 1905, z0 + 2), (b, 1905, z0 + 2), (b, 2885, z0 + 2), (a, 2885, z0 + 2), ziemia); gaj(a + 160, b - 160, 2120, 2700, z0 + 4, los, 84, (40, 110), kwiaty=.08)
    # świetlik nad szybem i strugi światła na jego obrzeżu
    kwad((a, 1900, STROP - 3), (b, 1900, STROP - 3), (b, 2885, STROP - 3), (a, 2885, STROP - 3), niebo)
    for x in [a + (b - a) * i / 8 for i in range(1, 8)]: pudlo(x - 9, x + 9, 1900, 2885, STROP - 34, STROP - 4, porcelana, 'gok')
    for y in (2120, 2400, 2660): pudlo(a, b, y - 5, y + 5, STROP - 22, STROP - 4, satyna, 'gpt')
    for x, e in ((a, 1), (b, -1)):                                                              # policzki studni nad i pod dachem pasaży
        kwad((x + e * 2, 1850, Z_GZYMS), (x + e * 2, 2890, Z_GZYMS), (x + e * 2, 2890, STROP - 2), (x + e * 2, 1850, STROP - 2), perla); kwad((x + e * 2, 2250, z0), (x + e * 2, 2890, z0), (x + e * 2, 2890, Z_GZYMS), (x + e * 2, 2250, Z_GZYMS), perla)
        for k in range(3): z = Z_GZYMS + 60 + k * 96; pudlo(*sorted((x + e * 2, x + e * 22)), 1852, 2860, z, z + 9, porcelana, 'gt' if e > 0 else 'gp'); kwad((x + e * 3, 1900, z + 24), (x + e * 3, 2700, z + 24), (x + e * 3, 2700, z + 56), (x + e * 3, 1900, z + 56), cieple if k == 1 else ciemne)
        pudlo(*sorted((x + e * 1, x + e * 16)), 1852, 1878, 40, STROP - 4, porcelana, 'dg')
        ys = [1338 + 128.5 * j for j in range(5)]                                                # luneta nad sklepieniem sąsiedniego segmentu
        for p, q in zip(ys, ys[1:]): kwad((x + e * 2, p, sklep(p)), (x + e * 2, q, sklep(q)), (x + e * 2, q, STROP - 2), (x + e * 2, p, STROP - 2), noc)
    c = (a + b) / 2
    for x, y, r in ((c - 300, 2060, 30), (c - 220, 2060, 30), (c + 330, 2090, 34)):               # windy: szklane rury z kabinami
        walec(x, y, z0, STROP - 20, r * .34, mosiadz, 6)
        for k in range(8): p, q = (x + r * cos(k * pi / 4), y + r * sin(k * pi / 4)), (x + r * cos((k + 1) * pi / 4), y + r * sin((k + 1) * pi / 4)); tafla((*p, z0), (*q, z0), (*q, STROP - 20), (*p, STROP - 20))
        for z in range(int(z0) + 90, int(STROP) - 40, 284): walec(x, y, z, z + 5, r + 3, porcelana, 8)
        for _ in range(3): z = los.uniform(z0 + 60, STROP - 120); walec(x, y, z, z + 32, r * .8, OKNA[0], 8, gora=satyna)
    for z, y in ((-250 + 0, 2230), (118, 2330), (430, 2210)):                                    # mosty przez szyb, z drzewami
        p = [(a + 40 + (b - a - 80) * j / 10, y + 70 * sin(pi * j / 10), z + 40 * sin(pi * j / 10)) for j in range(11)]
        for q, r in zip(p, p[1:]):
            dodaj([(q[0], q[1] - 26, q[2]), (r[0], r[1] - 26, r[2]), (r[0], r[1] + 26, r[2]), (q[0], q[1] + 26, q[2]), (q[0], q[1], q[2] - 30), (r[0], r[1], r[2] - 30)], [(0, 1, 2, 3), (4, 5, 1, 0), (3, 2, 5, 4)], [lupek, porcelana, perla])
            dodaj([(q[0], q[1] - 26.6, q[2] - 6), (r[0], r[1] - 26.6, r[2] - 6), (r[0], r[1] - 26.6, r[2] - 1), (q[0], q[1] - 26.6, q[2] - 1)], [(0, 1, 2, 3)], listwa)
            drzewo((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, q[2] + 2, 17, los.uniform(26, 46))
    for x, sz in ((c + 60, 62), (c + 150, 24)):                                                   # wodospad z ogrodu na górze
        pia = w_piana; kwad((x - sz / 2, 2700, STROP - 60), (x + sz / 2, 2700, STROP - 60), (x + sz * .62, 2660, z0 + 60), (x - sz * .62, 2660, z0 + 60), pia)
    walec(c + 80, 2650, z0 + 3, z0 + 22, 150, perla, 16, gora=woda)


w_piana = w.nowy_kolor('Grzbiet • wodospad', (.30, .42, .50), .61)


def segment(rodz, los):
    """`T` — pasaże po obu stronach, `W` — studnia po obu stronach, `B` — odcinek pod rampą: same pasy boczne, środek otwarty,
    `P` — dalej, gdzie rampa jest już nad stropem: te same nawy, a w miejscu pasa głównego park."""
    glowny, od = rodz in 'TW', 1012 if rodz == 'B' else 0
    with zmien(lambda x, y, z: (x, y, max(z, DNO + 4))): tor.tor(tunel=True, glowny=glowny)
    nawa_dno(glowny=glowny)
    if rodz == 'W': sklepienie(X0, -650, zebra=2); sklepienie(650, X1, zebra=2); sklepienie(-650, 650, zebra=8, do=1352, strony=(-1,)); sklepienie(-650, 650, zebra=0, strony=(1,))
    else: sklepienie(od=od)
    if rodz == 'P':
        kwad((X0, -450, -600), (X1, -450, -600), (X1, 670, -600), (X0, 670, -600), trawa); gaj(-940, 940, -440, -60, -598, los, 62, (50, 100)); gaj(-940, 940, 240, 660, -598, los, 62, (50, 100))
        for y in (60, 120): pudlo(X0, X1, y - 2, y + 2, -600, -596, listwa, 'dpt')
    for s in (1, -1):
        def bok():
            if rodz == 'W' and s < 0: pasaz(X0, -650, los); pasaz(650, X1, los); studnia(-650, 650, los)
            else: pasaz(X0, X1, los, 1.4 if rodz == 'W' else 1.0)
        if s > 0: bok()
        else:
            with lustro_y(): bok()
        for x in (-473, 473): kolumna(x, s * 1125, los, od, 1352 if rodz == 'W' and s < 0 else 1872)


def brama_rampy():
    """Koniec nawy głównej: belka z drogowskazem nad miejscem, w którym tor zaczyna się wspinać do centrum."""
    ciag([(-1010, 730), (-1010, 846), (1010, 846), (1010, 730), (900, 716), (-900, 716)], -26, 26, porcelana)
    for y0, y1 in ((-860, -470), (470, 860)): pudlo(-29, -26, y0, y1, 742, 822, noc, 'p')
    pudlo(-30, -26, -960, 960, 724, 732, listwa, 'p'); pudlo(-30, -26, -960, 960, 836, 841, mosiadz, 'p')
    with zmien(lambda x, y, z: (-y - 28, x, z)): w.napis('CENTRUM', 0, 0, 784, 62, godlo)
    for s in (-1, 1):
        for i in range(4): y = s * (520 + i * 88); dodaj([(-31, y - 26, 760), (-31, y, 786), (-31, y + 26, 760), (-31, y + 26, 776), (-31, y, 802), (-31, y - 26, 776)], [(0, 1, 4, 5), (1, 2, 3, 4)], cyjan)


def lampy(baza, xs, rodzaj):
    """Prawdziwe światło: świetlik nad nawą, pasaże, studnia, blask od wody i pod stropem. Daleko jedna lampa na trzy segmenty."""
    for i, (x, n) in enumerate(xs):
        r = rodzaj(x); dl = 1800 + (n - 1) * 1892
        if r != 'B': _lampa(baza, x, 0, 690, 1.25, (dl, 520), (.80, .90, 1.0))
        else: _lampa(baza, x, 0, 640, 1.2, (dl, 1200), (.80, .90, 1.0), (0, 0, 1)); _lampa(baza, x, 0, 700, .5, (dl, 1200), (.80, .90, 1.0))
        for s in (-1, 1):
            _lampa(baza, x, s * 1225, 738, 1.9, (dl, 180), (1.0, .82, .60))
            if r == 'W' and s < 0: _lampa(baza, x, -2350, 800, 7.0, (1240, 860), (.90, .95, 1.0)); _lampa(baza, x, -1960, 60, 3.0, (1200, 60), (1.0, .80, .55), (0, -1, .35))
            else: _lampa(baza, x, s * 2040, 470, 5.0, (dl, 210), (1.0, .78, .52))
            _lampa(baza, x, s * 1000, -560, 2.2, (dl, 60), (1.0, .72, .42), (0, s * .35, 1))      # pod strop, wzdłuż alei


def _lampa(baza, x, y, z, moc, rozm, barwa, kier=(0, 0, -1)): baza.swiatlo(x, y, baza.Z_TUNELU + z, moc, rozm, barwa, kier, na_osi=False)
