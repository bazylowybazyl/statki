# WYRZUTNIA W KANALE MIASTA A (przęsła 158–159, x −3784…0, oś lotu Z = 0): szyna Struny zaczyna się dziobem, a trzymają ją cztery jarzma,
# otwarte od góry pierścienie cewek o promieniu 1290 m. Ich ramiona wyrastają ze ścian kanału, dół przechodzi pod szyną i stoi na dnie.
# Wewnątrz jarzma mieści się skrajnia okrętu (|Y| ≤ 1000, Z −450…+700), nad nim jest niebo. Wylot kanału zamyka portal w tym samym łuku.
#   jarzmo()        pierścień w x = 0 swojego układu        loze()    widełki pod klingą, nogi na dnie, wiązary między jarzmami
#   swiatla()       tor świateł startowych na przęsło       portal()  obramienie wylotu, zasłania surowe końce ścian i dna
# Układ: X kierunek lotu, Y od planety, Z od osi lotu. Rodzaj „rampa” (kontrakt: „Rampa i wylot”), bo wyrzutnia nie powtarza się na torze.
import math
import bpy
import szyny
from o_grzbiet_narz import *

kosc_w = w.nowy_kolor('Wyrzutnia • kość', (.56, .545, .50))
zar = w.nowy_kolor('Wyrzutnia • żar uzwojeń', (1.0, .56, .20), .81)
zar_c = w.nowy_kolor('Wyrzutnia • żar cichy', (.55, .27, .08), .81)
cyjan = w.nowy_kolor('Wyrzutnia • prąd', (.016, .13, .175), 1.0)               # jałowy: jasność daje dopiero fala przy okręcie
cyjan_j = w.nowy_kolor('Wyrzutnia • prąd jasny', (.13, .64, .82), 1.0)

RW, RZ = 1290.0, 1512.0                               # promień wewnętrzny i zewnętrzny jarzma: 1512 nie sięga w ścianę kanału za licem 1540
A0, A1 = math.radians(-222.0), math.radians(42.0)     # łuk od czubka po stronie planety, dołem, do czubka po stronie kosmosu
JARZMA = (-3311.0, -2365.0, -1419.0, -473.0)          # przy pylonach ścian kanału
DNO = -2700.0


def na_luku(r, a, x): r, a, x = np.broadcast_arrays(np.asarray(r, float), np.asarray(a, float), np.asarray(x, float)); return np.stack([x, r * np.cos(a), r * np.sin(a)], -1)


def obwod(profil, m, a0=A0, a1=A1, n=66, kat=30.0, konce=True):
    """Zamknięty przekrój (promień, x) prowadzony po łuku; `m` — materiał albo lista na krawędzie."""
    pr = np.asarray(profil, float); mm = m if isinstance(m, list) else [m] * len(pr)
    if (pr[:, 0] * np.roll(pr[:, 1], -1) - np.roll(pr[:, 0], -1) * pr[:, 1]).sum() < 0: pr = pr[::-1]; mm = [mm[(len(mm) - 2 - i) % len(mm)] for i in range(len(mm))]
    a = np.linspace(a0, a1, n + 1); Q = na_luku(pr[None, :, 0], a[:, None], pr[None, :, 1]); kol = [K(q) for q in mm]; R.siec(Q, lambda i, j: kol[j], zv=True, kat=kat)
    if konce: R.zaslepka(Q[0], mm[0], False); R.zaslepka(Q[-1], mm[0], True)


def czw_ku(Q, m, ku):
    """Czworokąty zwrócone licem w stronę punktu albo kierunku `ku` (kierunek: krotka z jedynką długości ≤ 1)."""
    Q = np.asarray(Q, float).reshape(-1, 4, 3); n = np.cross(Q[:, 1] - Q[:, 0], Q[:, 3] - Q[:, 0]); k = np.asarray(ku, float); d = np.broadcast_to(k, (len(Q), 3)) if np.abs(k).max() <= 1 and np.linalg.norm(k) > .5 else k - Q.mean(1); z = (n * d).sum(1) < 0; Q = Q.copy(); Q[z] = Q[z][:, ::-1]; czw(Q, m)


def jarzmo():
    """Pierścień cewek otwarty od góry: porcelanowe łupiny na ciemnym rdzeniu, od środka miedziane uzwojenia w żarze, na czołach trzy piętra okien."""
    obwod([(1318, -74), (1440, -86), (1462, -50), (1462, 50), (1440, 86), (1318, 74)], grafit); obwod([(1296, -54), (1304, -66), (1324, -74), (1324, 74), (1304, 66), (1296, 54)], mosiadz)
    obwod([(1291.5, -30), (1297, -34), (1297, 34), (1291.5, 30)], zar); obwod([(1289.5, -5), (1294, -5), (1294, 5), (1289.5, 5)], perla)
    for s in (-1, 1): obwod([(1340, s * 84), (1347, s * 84), (1347, s * 97), (1340, s * 97)], cyjan)
    N = 176                                                                  # uzwojenia: miedź i ciemne jarzma na przemian
    for i in range(N):
        a = A0 + (i + .5) * (A1 - A0) / N; m = miedz if i % 4 else perla
        for q in ([(1288, -50), (1300, -56), (1300, -36), (1290, -34)], [(1290, 34), (1300, 36), (1300, 56), (1288, 50)]): obwod(q, m, a - .0065, a + .0065, 1)
    P = 22; d = (A1 - A0) / P                                                # łupiny co 12 stopni, między nimi szczelina z rdzeniem
    for i in range(P):
        a, b = A0 + (i + .025) * d, A0 + (i + .975) * d; m = porcelana if i % 5 else perla
        obwod([(1350, -96), (1355, -100), (1386, -104), (1386, -96), (1424, -99), (1424, -108), (1440, -110), (1470, -98), (1500, -72), (1510, 0), (1500, 72), (1470, 98), (1440, 110), (1424, 108), (1424, 99), (1386, 96), (1386, 104), (1355, 100), (1350, 96), (1350, 0)],
              [m, m, perla, szyby, perla, m, m, m, m, m, m, m, m, perla, szyby, perla, m, m, grafit, grafit], a, b, 4, 26)
        for q in a + (b - a) * (np.arange(9) + .5) / 9:
            for s in (-1, 1): obwod([(1385, s * 97), (1425, s * 100), (1425, s * 107), (1385, s * 103)], m, q - .0011, q + .0011, 1)
        for s in (-1, 1): obwod([(1403, s * 97.6), (1406, s * 97.8), (1406, s * 104), (1403, s * 104)], m, a, b, 4); obwod([(1428, s * 107.6), (1433, s * 108.4), (1433, s * 110), (1428, s * 109.6)], mosiadz, a, b, 4)
        if i % 2 == 0 and i not in (10,):                                    # obejmy ze światłem prądu i chłodnicą na grzbiecie
            q = (a + b) / 2; obwod([(1342, -110), (1436, -119), (1474, -108), (1512, -76), (1512, 76), (1474, 108), (1436, 119), (1342, 110), (1342, 92), (1342, -92)], satyna, q - .013, q + .013, 1)
            for s in (-1, 1): obwod([(1352, s * 112), (1428, s * 118), (1428, s * 123), (1352, s * 117)], cyjan_j, q - .005, q + .005, 1)
    # czubki: ostrze z latarnią, pięć światełek odliczania po wewnętrznej stronie
    for a, zn in ((A0, -1), (A1, 1)):
        o = na_luku(1400, a, 0); t = V3(0, -math.sin(a), math.cos(a)) * zn; r = V3(0, math.cos(a), math.sin(a)); k = np.array((0, .06, .09, .2, .34, .5, .52, .68, .84, 1)); C = np.array([o + t * (-18 + 290 * q) + r * (-46 * q * q) for q in k]); w_ = (np.arange(14) + .5) * 2 * pi / 14; pr = np.stack([np.sign(np.cos(w_)) * np.abs(np.cos(w_)) ** .62, np.sign(np.sin(w_)) * np.abs(np.sin(w_)) ** .62], 1) * .5
        gr, sz = R.wart((0, .09, .34, .68, 1), (202, 190, 140, 66, 9), k), R.wart((0, .09, .34, .68, 1), (220, 206, 150, 70, 8), k); R.loft(C, np.tile(r, (10, 1)), np.tile((1.0, 0, 0), (10, 1)), lambda i: pr * (gr[i], sz[i]), lambda i, j: K(mosiadz) if i in (1, 5) else K(cyjan_j) if i == 0 else K(porcelana, 1 - .04 * (j % 3)), 36)
        rura([C[-1] - t * 6, C[-1] + t * 46], [4, .8], perla, 6); c = C[-1] + t * 44; pudla([(c[0] - 4, c[0] + 4, c[1] - 4, c[1] + 4, c[2] - 4, c[2] + 5)], czerwone)
        for i in range(5):
            q = o + t * (34 + i * 27) - r * (gr[3] * .5 + 4 - i * 9); czw([[q + V3(-30 + i * 4, 0, 0) - t * 7, q + V3(30 - i * 4, 0, 0) - t * 7, q + V3(30 - i * 4, 0, 0) + t * 7, q + V3(-30 + i * 4, 0, 0) + t * 7][::1 if zn > 0 else -1]], zar if i < 2 else cyjan_j)


def kosc3(C, gr, sz, barwa, kat=22, os=(1, 0, 0)):
    """Belka o przekroju ośmiokąta wzdłuż dowolnej krzywej; gr — wysokość w płaszczyźnie łuku, sz — szerokość w osi `os`."""
    C = np.asarray(C, float); T, U, N = R.osie(C, os); n = len(C); gr, sz = np.broadcast_to(gr, n), np.broadcast_to(sz, n); k = np.array(((-.5, -.3), (-.5, .3), (-.3, .5), (.3, .5), (.5, .3), (.5, -.3), (.3, -.5), (-.3, -.5)))
    R.loft(C, U, N, lambda i: k * (sz[i], gr[i]), barwa if callable(barwa) else lambda i, j: K(barwa), kat)


def loze():
    """Co niesie klingę w jarzmie: rozwidlony słup od pierścienia do brzucha, dwie nogi na dno kanału, zaczepy na ścianach."""
    b = lambda y: szyny.brzeg('glowna', y)[0]; kol = lambda i, j: K(kosc_w, 1.05) if j in (1, 2, 3) else K(kosc_w, .78) if j in (0, 4) else K(tytan)
    for y0, y1, g0, g1 in ((250, 400, 120, 190), (70, 40, 96, 170)):
        z0 = -math.sqrt(RW ** 2 - y0 ** 2) - 60; z1 = b(y1) + 11; C = R.krzywa([(0, y0, z0), (0, y0 + (y1 - y0) * .1, z0 + (z1 - z0) * .4), (0, y0 + (y1 - y0) * .8, z0 + (z1 - z0) * .8), (0, y1, z1)], 9); t = np.linspace(0, 1, 10); kosc3(C, R.wart((0, .45, 1), (g0 * 1.4, g0 * .7, g1), t), R.wart((0, .45, 1), (120, 74, 104), t), kol)
    kt = np.array([(y, b(y) + 9) for y in np.linspace(-96, 500, 15)]); tarcza([*kt, (500, b(500) - 40), (330, b(330) - 34), (120, b(120) - 40), (-96, b(-96) - 14)], [], -34, 34, kosc_w, porcelana); tarcza([*kt[1:-1], (440, b(440) - 58), (120, b(120) - 58), (-50, b(-50) - 30)], [], -44, 44, mosiadz, mosiadz)
    for s in (-1, 1):                                                        # nogi: od pierścienia do dna, rozstawione, ze stopą i pasem okien
        y0 = s * 520.0; z0 = -math.sqrt(1440 ** 2 - y0 ** 2); C = R.krzywa([(0, y0 - s * 30, z0 + 30), (0, y0 + s * 40, z0 - 330), (0, y0 + s * 180, DNO + 330), (0, y0 + s * 260, DNO - 6)], 12); t = np.linspace(0, 1, 13); kosc3(C, R.wart((0, .4, .8, 1), (230, 128, 150, 260), t), R.wart((0, .4, .8, 1), (170, 92, 104, 190), t), kol)
        p = V3(*C[-1]); pudla([(-130, 130, p[1] - 170, p[1] + 170, DNO - 4, DNO + 26)], perla, 'd'); pudla([(-138, 138, p[1] - 178, p[1] + 178, DNO + 26, DNO + 32)], mosiadz, 'd'); pudla([(-126, 126, p[1] + e * 172 - 1, p[1] + e * 172 + 1, DNO + 8, DNO + 18) for e in (-1, 1)], zar_c)
        for i in range(3, 11):                                               # piętra obsługi w nodze
            c = C[i]
            for e in (-1, 1): x = e * (float(R.wart((0, .4, .8, 1), (170, 92, 104, 190), i / 12)) / 2 + 1.0); q = [(x, c[1] - 30, c[2] - 14), (x, c[1] + 30, c[2] - 14), (x, c[1] + 30, c[2] + 14), (x, c[1] - 30, c[2] + 14)]; czw([q if e > 0 else q[::-1]], szyby)
        # zaczep: kły jarzma wchodzą w lico ściany kanału między pylonami
        for a, dz in ((-31.5, 0), (-44, 0)):
            c, si = math.cos(math.radians(a)), math.sin(math.radians(a)); pudla([(-150, 150, min(s * 1500 * c, s * 1532), max(s * 1500 * c, s * 1532), 1470 * si - 46, 1470 * si + 46)], kosc_w); pudla([(-156, 156, min(s * 1500 * c, s * 1534), max(s * 1500 * c, s * 1534), 1470 * si - 8, 1470 * si + 8)], mosiadz)


def swiatla():
    """Między jarzmami, na przęsło: po każdej stronie belka z torem świateł startowych, a pod klingą wiązar z pomostem obsługi."""
    for s in (-1, 1):
        y = s * 1340.0; A = lambda m, n, z: arkusze(m, n, z); L = [(-46, -40), (-40, 24), (-28, 34), (28, 34), (46, 18), (46, -28), (22, -52), (-24, -52)]; m = [A(porcelana, 14, 3), porcelana, A(perla, 14, 5), porcelana, tytan, tytan, tytan, satyna]
        ciag([(y + s * a, -560 + b) for a, b in L], m, konce=porcelana)
        pudla([(X0, X1, min(y - s * 48, y - s * 45), max(y - s * 48, y - s * 45), -580, -574)], cyjan_j, 'pt')
        x = X0 + 47.3 * (np.arange(40) + .5); pudla([(q - 13, q + 13, min(y - s * 48.6, y - s * 45), max(y - s * 48.6, y - s * 45), -561, -546) for q in x], zar)
        pudla([(q - 3, q + 3, y - 3, y + 3, -526, -514) for q in x[::2]], perla, 'd'); pudla([(q - 4.4, q + 4.4, y - 4.4, y + 4.4, -514, -508) for q in x[::2]], cyjan_j, 'd')
        # strzałki ku wylotowi: na grzbiecie belki, czytelne z kamery gry
        for q in X0 + 236.5 * (np.arange(8) + .5): czw([[(q - 14, y - 22, -525.4), (q + 26, y, -525.4), (q + 6, y, -525.4), (q - 34, y - 22, -525.4)], [(q + 26, y, -525.4), (q - 14, y + 22, -525.4), (q - 34, y + 22, -525.4), (q + 6, y, -525.4)]], zolty)


# ── Portal wylotu ──
X_PORTALU = 74.0                                      # ostatnie jarzmo stoi tuż za krawędzią miasta, a mury portalu między nim i ścianami kanału
def _kolo(r, a, b, n): t = np.radians(np.linspace(a, b, n)); return [(r * math.cos(q), r * math.sin(q)) for q in t]


def _mur(gr=0.0):
    """Obrys muru portalu po stronie kosmosu (y, z), `gr` — o ile cofnięty do środka: kolejne, coraz węższe płyty."""
    g = gr; return [*_kolo(1500 + g, -33.5, 8, 9), (1560 + g * .3, 330 - g), (1640, 372 - g * 1.5), (1722 - g * .5, 330 - g * 1.5), (1790 - g, -250 - g), (1900, -470 - g), (2168 - g, -548 - g), (2168 - g, -2280 + g * .3), (1880 - g * .7, -2800 + g), (1560, -2985 + g), (0, -3040 + g), (0, -2712 - g), (1106 + g * .4, -2712 - g), (1190 + g, -2560), (1250 + g, -2080), (1250 + g, -900)]


def portal():
    """Obramienie wylotu: mur z trzech cofniętych płyt zasłania surowe końce ścian i dna kanału, od środka biegnie linia światła."""
    for s in (-1, 1):
        lu = lambda o: [(s * y, z) for y, z in o]
        for g, a, b, m, br in ((0, 2, 96, porcelana, porcelana), (26, 96, 112, kosc_w, mosiadz), (58, 112, 124, porcelana, perla)): tarcza(lu(_mur(g)), [], a, b, m, br)
        q = [(1190, -2560), (1250, -2080), (1250, -900), *_kolo(1500, -36, 6, 9)]; q = np.array(lu(q)); wstega(q if s > 0 else q[::-1], -46, 104, 9, kosc_w); q = q - np.sign(q[:, :1]) * (10, 0); czw_ku([[(x, *u), (x, *v), (x + 9, *v), (x + 9, *u)] for u, v in zip(q, q[1:]) for x in (-36, 84)], cyjan_j, (30.0, 0, -900))
        # okna w murze: piony między pilastrami, co osiem pięter gzyms; od kosmosu i od kanału ten sam rysunek
        for y0, y1, z0, z1 in ((1356, 1560, -2060, -930), (1610, 1814, -2380, -700), (1864, 2068, -2160, -700)):
            z1 = z0 + 31.5 * int((z1 - z0) / 31.5); a, b = sorted((s * y0, s * y1)); r = 40.0; ram = [(a, z0), (b, z0), (b, z1 - r), (b - r, z1), (a + r, z1), (a, z1 - r)]; tarcza(ram, [], 118, 125, grafit, grafit); czw([[(125.6, a, z0), (125.6, b, z0), (125.6, b, z1 - r), (125.6, a, z1 - r)], [(125.6, a, z1 - r), (125.6, b, z1 - r), (125.6, b - r, z1), (125.6, a + r, z1)]], szyby)
            wstega(np.array(ram)[::-1], 120, 142, 16, porcelana, True, 20); wstega(np.array(ram)[::-1] + 0, 138, 143, 3, mosiadz, True, 20); n = 4; pudla([(124, 136, a + (b - a) * k / n - 6, a + (b - a) * k / n + 6, z0, z1 - 4) for k in range(1, n)], porcelana, 't'); pudla([(124, 131 if i % 4 else 139, a, b, z - 5, z + (7 if i % 4 else 13)) for i, z in enumerate(np.arange(z1 - r - 31.5, z0 + 8, -31.5))], perla, 't'); pudla([(124, 140, a - 14, b + 14, z0 - 30, z0 - 18)], zar, 'tdg')
        for z in (-640, -1000, -1360, -1720, -2080, -2440): a, b = sorted((s * 1262, s * 2140)); pudla([(123, 125.2, a, b, z, z + 3)], grafit, 't')      # spoiny płyt
        for z0, z1 in ((-2300, -640),): a, b = sorted((s * 2112, s * 2124)); pudla([(122, 130, a, b, z0, z1)], cyjan_j, 't')
        # skrzydła: trzy lotki, z pierścieniem układają się w znak Terra Novy; od planety niższe, żeby nie zasłaniały globu
        for i, (zr, dl, wz, h) in enumerate(((250, 1180, 210, 168), (52, 900, 128, 150), (-134, 640, 52, 126))):
            k = 1.0 if s > 0 else .62; dl, wz, h = dl * (k if s < 0 else 1), wz * k, h * (k * .5 + .5); y0 = math.sqrt(1506 ** 2 - zr ** 2) - 26; C = np.linspace(0, 1, 9)
            gora = [(y0 + dl * q, zr + h / 2 + wz * q ** 1.5) for q in C]; dol = [(y0 + dl * q, zr - h / 2 + (wz + h * .94) * q ** 1.25) for q in C[:-1]][::-1]; o = gora + dol; x = 58 - 16 * i; tarcza(lu(o), [], x - 24, x + 24, porcelana, mosiadz)
            for e in (-1, 1):                                                # pióra: ukośne szczeliny okien, wzdłuż grzbietu listwa
                f = x + e * 24.8; pt = lambda q, v: (f, s * (y0 + dl * q), (zr + h / 2 + wz * q ** 1.5) * (1 - v) + (zr - h / 2 + (wz + h * .94) * q ** 1.25) * v)
                Q = [[pt(q, .34), pt(q + .032, .34), pt(q + .032, .60), pt(q, .60)] for q in np.arange(.10, .66, .04)]; czw_ku(Q, szyby, (e, 0, 0)); q = np.linspace(.03, .93, 9); Q = [[pt(u, .12), pt(v, .12), pt(v, .17), pt(u, .17)] for u, v in zip(q, q[1:])]; czw_ku(Q, zar, (e, 0, 0))
        for y in (1610, 2010): walec(60, s * y, -560 if y > 1900 else 300, -430 if y > 1900 else 420, 11, perla, 8, 3); walec(60, s * y, -430 if y > 1900 else 420, -418 if y > 1900 else 432, 6, czerwone, 6)
    pudla([(-60, 128, -1130, 1130, -2712, -2700)], perla); pudla([(120, 127, -1100, 1100, -2738, -2726)], cyjan_j, 't'); pudla([(124, 131, -1500, 1500, z, z + 9) for z in (-2790, -2960)], mosiadz, 't')
    with zmien(lambda Q: np.stack([124 + Q[:, 1], -Q[:, 0], Q[:, 2]], 1)): w.napis('TERRA NOVA', 0, 0, -2872, 112, godlo)


def promy():
    """Obsługa startu: promy przy jarzmach i nad torem świateł, poza skrajnią okrętu."""
    from o_grzbiet_przystan import prom
    for q in ((-4350, 1120, -300, .12, 1.3), (-3900, -1105, -380, -.10, 1.1), (-2830, 1085, 260, .05, 1.2), (-1960, -1100, 120, 3.10, 1.2), (-1880, 1130, -330, .02, 1.0), (-930, 1100, 420, -.06, 1.3), (-900, -1120, -360, 3.05, 1.1), (430, -1180, 90, 2.9, 1.2)): prom(*q)


def fala_jarzm(baza, x_okretu):
    """Fala światła na jarzmach: ten sam wzór co na cewkach szyny (fala.jasnosc), jedna jasność na całe jarzmo od jego odległości od platformy.
    W grze to jeden mnożnik na egzemplarz jarzma w shaderze."""
    import fala
    for i, x in enumerate((*JARZMA, X_PORTALU)):
        f = float(fala.jasnosc(x - x_okretu, 850.0, 'atlas'))
        if f < .12: continue
        kol = (*(float(q) * f * .72 for q in fala.KOLOR), 1.0)               # sama barwa wody, bez bieli z platformy: jarzmo jest wielkie i białe prześwietlałoby kadr
        for s in (-1, 1): obwod([(1338.5, s * 85), (1348.5, s * 85), (1348.5, s * 98.6), (1338.5, s * 98.6)], kol)
        baza.postaw(R.czesc(f'Wyrzutnia · fala na jarzmie {i + 1}'), [(x, 0, 0)], kolekcja=baza.kolekcja_ruchu())


def zbuduj(baza):
    import zejscie_estakada as E
    E.wregi_dolne(); o = R.czesc('Wyrzutnia · wręgi pasów bocznych w kadłubie', 'przeslo'); baza.postaw(o, [(-baza.KROK / 2, 0, 0)], z_pasa=baza.Z_TUNELU)      # pasy boczne nie wiszą w ciemności za krawędzią
    d = baza.KROK; j = jarzmo(); o = R.czesc('Wyrzutnia · jarzmo', 'rampa'); baza.postaw(o, [(x, 0, 0) for x in JARZMA])
    loze(); o = R.czesc('Wyrzutnia · łoże', 'rampa'); baza.postaw(o, [(x, 0, 0) for x in JARZMA])
    swiatla(); o = R.czesc('Wyrzutnia · tor świateł', 'rampa'); baza.postaw(o, [(-d * 1.5, 0, 0), (-d * .5, 0, 0)])
    promy(); o = R.czesc('Wyrzutnia · promy obsługi', 'rampa'); baza.postaw(o, [(0, 0, 0)], na_osi=False)
    portal(); o = R.czesc('Wyrzutnia · portal wylotu', 'rampa'); baza.postaw(o, [(0, 0, 0)], na_osi=False)
    baza.postaw(bpy.data.objects['Wyrzutnia · jarzmo'], [(X_PORTALU, 0, 0)])
