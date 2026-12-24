# MIASTO ROZRYWKI · budowle układu, których nie ma we wspólnym stylu: Koło Fortuny, Most Złudzeń, Przystań Zero, hotel „Wydma”, półki, bastiony, posesje.
# Budynki ze stylu (Perła, Wachlarz, Manta …) wstawia zycie.py z odlewów (wzory_styl.py).
import math
import numpy as np
import uklad as U
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def rad(a): return a * PI / 180


def kolo_punkt(fi, r, u=0.0):
    """Punkt Koła: fi od poziomu po stronie morza, r — promień, u — wzdłuż osi obrotu."""
    k = U.KOLO; v = r * np.cos(fi); return np.stack([k['s'][0] + v * U.V[0] + u * U.D[0], k['s'][1] + v * U.V[1] + u * U.D[1], k['h'] + r * np.sin(fi) + 0 * v], -1)


def kolo():
    """Obręcz bez piasty i szprych. Góra: porcelana, złota krawędź i jeden spokojny ekran dookoła. Dolny łuk, poniżej poziomu miasta: rdza, zgaszony ekran i pojedyncze neony."""
    b = Bryla(); R = U.KOLO['r']; n = 288; fi = np.linspace(0, 2 * PI, n + 1); sr = (fi[:-1] + fi[1:]) / 2; h = U.KOLO['h'] + R * np.sin(sr); dol = h < -50; los = _r(7).random(n)
    def pas(r0, u0, r1, u1, cg, cd): c = np.where(dol[:, None], cd, cg); A, B = kolo_punkt(fi, R + r0, u0), kolo_punkt(fi, R + r1, u1); b.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), c)
    lat = np.where((los > .72)[:, None], RDZA2, RDZA); t = sr / (2 * PI) * 9; ek = np.array([(.010, .060, .105), (.020, .155, .205), (.012, .085, .150), (.150, .165, .130), (.016, .110, .165)]); i = np.floor(t * 5 / 3).astype(int) % 5; f = (t * 5 / 3 % 1)[:, None]; f = np.clip((f - .7) / .3, 0, 1); ekr = np.column_stack([ek[i] * (1 - f) + ek[(i + 1) % 5] * f, np.full(n, .81)]); zgas = np.where((los > .90)[:, None], (.20, .012, .075, .81), np.where((los > .80)[:, None], (.16, .055, .010, .81), SMOLA))
    for z in (-1, 1):
        for (r0, u0), (r1, u1), cg, cd in (((112, 60), (112, 96), PORC, lat), ((112, 96), (92, 124), PORC, lat), ((92, 124), (72, 130), PORC, lat), ((72, 130), (66, 122), ZLOTO, RDZA2), ((66, 122), (-50, 122), ekr, zgas), ((-50, 122), (-56, 130), ZLOTO, RDZA2), ((-56, 130), (-84, 122), PORC, lat), ((-84, 122), (-102, 92), PORC, lat), ((-102, 92), (-102, 56), PORC, lat), ((-102, 56), (-86, 52), CIEPLE, barwa(POMAR, .6)), ((-86, 52), (-86, 0), GRAFIT, SMOLA)): pas(r0, z * u0, r1, z * u1, cg, cd)
        pas(113, z * 97, 95, z * 122, CIEPLE, barwa(ROZ, .6)) if False else None; b.rura(kolo_punkt(np.linspace(-.22, PI + .22, 160), R + 108, z * 108), 4.2, CIEPLE, 4)
    pas(112, -60, 112, 60, OKNA, SMOLA)
    for f in np.linspace(0, 2 * PI, 37)[:-1]:                                              # żebra tylko na zewnętrznym licu: rytm, który widać z 6 km
        c = MOSIADZ if U.KOLO['h'] + R * math.sin(f) > -50 else RDZA2
        for z in (-1, 1): Q = [kolo_punkt(np.array([f - .004, f + .004]), R + r, z * u_) for r, u_ in ((112, 40), (116, 98), (94, 128))]; [b.czworokaty([q[0], q[1], p[1], p[0]], c) for q, p in zip(Q, Q[1:])]
    b.obiekt('PN Koło Fortuny', plan=True); f = np.linspace(0, 2 * PI, 33)[:-1] + .05; p = kolo_punkt(f, R - 232.0); gora = p[:, 2] > -110                      # 32 gondole: na górze apartamenty, na dole kabiny towarowe
    for nazwa, m, w in (('gondola', gora, gondola()), ('gondola towarowa', ~gora, gondola(True))): instancje('PN ' + nazwa, w, p[m, 0], p[m, 1], p[m, 2] - 55, rad(U.OS + 90))
    lapy()


def gondola(towar=False):
    b = Bryla(); a = (RDZA, OKNA, barwa(CZERWONY, .6)) if towar else (PORC, OKNA, KABINA); k = 28
    b.toczona([(18, 0, a[0]), (62, 14, a[0]), (78, 34, a[2]), (80, 40, a[1]), (80, 84, a[0]), (70, 98, a[0]), (34, 112, a[0])], n=k, a=1.15, b=.86); b.pudlo(0, 0, 108, 26, 60, 34, a[0]); return b.wzor('gondola towarowa' if towar else 'gondola')


def lapy():
    """Dwa siodła, które trzymają stojan Koła tam, gdzie przecina poziom miasta: po obu stronach obręczy schodkowe tarasy z ogrodami."""
    b = Bryla(); H = U.KOLO['h']; R = math.sqrt(U.KOLO['r'] ** 2 - H ** 2)
    for zv in (-1, 1):
        for zu in (-1, 1):
            for k, (dv, du, sz, gl, h0, h1, c) in enumerate(((0, 238, 400, 190, -560, 40, OKNA), (-16, 230, 340, 170, 40, 130, OKNA), (-36, 222, 280, 150, 130, 230, OKNA), (-62, 212, 215, 128, 230, 330, OKNA), (-92, 200, 150, 104, 330, 430, PORC))):
                x, g = U.osiowo(zu * du, zv * (R + dv), U.KOLO['s']); b.pudlo(x, g, h0, gl, sz, h1 - h0, c, ZIELEN, rad(U.OS), .95); b.pudlo(x, g, h1, gl * 1.05, sz * 1.03, 11, PORC, ZIELEN, rad(U.OS)); b.pudlo(x, g, h1 - 4, gl * 1.0, sz * .99, 3, CIEPLE2, KREM, rad(U.OS))
    for zu in (-1, 1):                                                                      # kołyska dolnego łuku na dnie
        for v in (-480, 0, 480): p = U.osiowo(zu * 226, v, U.KOLO['s']); [b.pudlo(p[0], p[1], U.H_DNA + q * 190, 150 - q * 22, 300 - q * 44, 178, (RDZA2, OKNA, RDZA2, SMOLA)[q], RDZA, rad(U.OS), .9) for q in range(4 if v == 0 else 3)]
    b.obiekt('PN siodła Koła', plan=True)


def _os(u, v, h, s=None): x, g = U.osiowo(u, v, U.KOLO['s'] if s is None else s); return np.stack([x, g, np.broadcast_to(np.asarray(h, float), np.shape(x))], -1)


def most():
    """Pasażerowie jadą nad Zapadliskiem między ścianami ekranów: widzą reklamę morza, a nie to, co jest pod nimi."""
    b = Bryla(); u0, u1 = -2360.0, 2060.0; n = 48; u = np.linspace(u0, u1, n + 1); L = _r(11)
    for v0, v1, h, c in ((-64, 64, 52, KREM), (-20, 20, 54, CIEPLE2)): b.pasmo(_os(u, v0 + 0 * u, h), _os(u, v1 + 0 * u, h), c, False)
    b.pasmo(_os(u, -64 + 0 * u, 20), _os(u, 64 + 0 * u, 20), GRAFIT, False)
    kol_ = ciag(n, 11, 3, 7)
    for z in (-1, 1):
        b.pasmo(_os(u, z * 64 + 0 * u, 20), _os(u, z * 68 + 0 * u, 54), PORC, False); b.pasmo(_os(u, z * 69 + 0 * u, 58), _os(u, z * 84 + 0 * u, 152), kol_, False)              # ściana ekranów 4,3 km × 95 m
        b.pasmo(_os(u, z * 84 + 0 * u, 152), _os(u, z * 78 + 0 * u, 162), ZLOTO, False); b.pasmo(_os(u, z * 70 + 0 * u, 54), _os(u, z * 71 + 0 * u, 58), CIEPLE, False)
    for q in np.linspace(u0, u1, 33):                                                        # obręcze nad jezdnią
        f = np.linspace(0, PI, 13); S = np.stack([_os(np.full(13, q), 80 * np.cos(f), 0)[:, 0], _os(np.full(13, q), 80 * np.cos(f), 0)[:, 1], 158 + 56 * np.sin(f)], 1); b.rura(S, 3.2, PORC, 5)
    t = np.linspace(-1, 1, 41); d = 20 - 300 * (1 - t * t); w = (u0 + u1) / 2 + t * (u1 - u0) / 2                                                                      # soczewkowa kratownica pod pomostem
    for z in (-40, 40):
        b.rura(_os(w, z + 0 * w, d), 11, STAL, 6)
        for i in range(1, 40): b.rura(np.stack([_os(w[i], z, 20), _os(w[i], z, d[i])]), 4.0, STAL, 4); j = i + (1 if i % 2 else -1); b.rura(np.stack([_os(w[i], z, 20), _os(w[j], z, d[j])]), 3.0, STAL, 4)
    b.rura(_os(w, 0 * w, d - 14), 3.5, ROZ, 5); b.obiekt('PN Most Złudzeń', plan=True)


def przystan():
    b = Bryla(); x, g = U.PRZYSTAN
    b.toczona([(300, U.H_DNA, RDZA2), (190, -2010, RDZA), (110, -1700, RDZA2), (78, -1250, BETON), (74, -760, KREM), (96, -430, PORC), (190, -190, PORC), (330, -60, PORC), (418, -8, CIEPLE), (420, 4, PORC), (424, 30, ZLOTO), (416, 38, KREM)], (x, g, 0), 72)
    for r, h in ((82, -1010), (80, -1400), (118, -1720)): b.toczona([(r + 6, h, CYJAN), (r + 6, h + 9, CYJAN)], (x, g, 0), 36)
    b.toczona([(262, 38, OKNA), (262, 74, ZLOTO), (250, 82, KREM), (176, 82, KABINA), (170, 120, KABINA), (146, 162, KABINA), (100, 194, KABINA), (46, 212, ZLOTO), (8, 330, ZLOTO)], (x, g, 0), 56)
    for i in range(20): f = 2 * PI * i / 20; S = [(x + r * math.cos(f), g + r * math.sin(f), h) for r, h in ((180, 82), (173, 122), (149, 165), (102, 198), (46, 216))]; b.rura(np.array(S), 4, PORC, 5)
    for i in range(10):                                                                     # stanowiska promów: jasne płatki z obrysem
        f = 2 * PI * i / 10 + .3; k = np.array([math.cos(f), math.sin(f)]); b.pudlo(x + 344 * k[0], g + 344 * k[1], 38, 120, 74, 4, BETON, GRAFIT, f); b.pudlo(x + 344 * k[0], g + 344 * k[1], 42, 104, 6, 1.5, CYJAN, CYJAN, f)
    b.obiekt('PN Przystań Zero', plan=True)


def wydma():
    """Hotel „Wydma”: tarasowy grzbiet 260 × 74 × 104 m jak nawiana wydma, z najwyższym punktem z boku. Falujące białe okapy, za nimi szkło i ścianki balkonów, na tarasach zieleń, na szczycie basen."""
    b = Bryla(); drewno = (.40, .245, .12, 0.); n = 45; ile = 7
    def brzeg(i, dod=0.0):
        a, c = -130 + 6.5 * i ** 1.25, 130 - 13.5 * i ** 1.12; t = np.linspace(-1, 1, n); s = (a + c) / 2 + (c - a + 2 * dod) / 2 * np.sin(t * math.pi / 2) ** 1.0; k = np.sqrt(np.clip(1 - np.abs(t) ** 7, .0, 1)); y = 13 * np.sin(s / 41); fala = 2.6 * np.sin(s / 11.5 + i * 1.35) * k; prz = (38 - 4.6 * i) * k + fala + dod; tyl = -(33 - 1.4 * i) * k - dod; return s, y + prz, y + tyl
    for i in range(ile):
        h0 = i * 15.0; s, p, t = brzeg(i, -4.2); szklo = np.concatenate([np.stack([s, p], 1), np.stack([s, t], 1)[::-1]]); b.slup(szklo, h0, h0 + 11.2, OKNA, KREM); ob = [np.concatenate([np.stack([x, u], 1), np.stack([x, v], 1)[::-1]]) for x, u, v in (brzeg(i, d) for d in (-1.2, .9, 1.4, .4))]; H = (h0 + 10.8, h0 + 12.2, h0 + 13.4, h0 + 14.8); R = [np.column_stack([o, np.full(len(o), h)]) for o, h in zip(ob, H)]
        b.pasmo(np.column_stack([szklo, np.full(len(szklo), h0 + 10.8)]), R[0], CIEPLE2 if i % 2 else KREM)                              # podniebienie okapu, na co drugim piętrze podświetlone
        for A, B in zip(R, R[1:]): b.pasmo(A, B, PORC)
        b.denko(R[-1], KREM if i < ile - 1 else drewno); s, p, t = brzeg(i, -.8); s2, p2, t2 = brzeg(i, -5.4); h = h0 + 15.1; m = np.arange(n - 1) % 4 < 3
        b.czworokaty(np.stack([np.column_stack([q[:-1], w[:-1], 0 * q[1:] + h]) if e == 0 else np.column_stack([q[1:], w[1:], 0 * q[1:] + h]) for q, w, e in ((s, p, 0), (s, p, 1), (s2, p2, 1), (s2, p2, 0))], 1)[m], ZIELEN)                                         # pas ogrodu przy krawędzi, z przerwami na widok
        k = np.arange(3, n - 3); s, p, _ = brzeg(i, -.9); s2, p2, _ = brzeg(i, -4.4); b.pudla(np.column_stack([(s[k] + s2[k]) / 2, (p[k] + p2[k]) / 2, 0 * s[k] + h0]), np.column_stack([0 * s[k] + .5, 0 * s[k] + 3.6, 0 * s[k] + 10.8]), PORC)      # ścianki między balkonami
    s, p, t = brzeg(ile - 1, -7.0); o = np.concatenate([np.stack([s, p], 1), np.stack([s, t * .3], 1)[::-1]]); c = o.mean(0); o = c + (o - c) * (.72, .80); z = ile * 15.0; b.slup(o, z - .5, z + .9, PORC, BASEN); b.toczona([(13, z, OKNA), (13, z + 5, PORC), (16, z + 6.5, PORC), (3, z + 9, None)], (c[0] - 42, c[1] - 12, 0), 20, a=1.5)
    for x in (-34, -12, 10): b.toczona([(.3, z, PORC), (.3, z + 3.2, (.80, .74, .62, 0)), (4.2, z + 3.4, (.80, .74, .62, 0)), (.2, z + 5.0, None)], (c[0] + x, c[1] + 19, 0), 8, wiek=False)
    f = np.linspace(0, math.pi, 13); b.czworokaty(np.stack([np.stack([20 + 15 * np.cos(f[:-1]), 0 * f[1:] + 45.5, 13 * np.sin(f[:-1])], 1), np.stack([20 + 15 * np.cos(f[1:]), 0 * f[1:] + 45.5, 13 * np.sin(f[1:])], 1), np.stack([20 + 15 * np.cos(f[1:]), 0 * f[1:] + 45.5, 0 * f[1:]], 1), np.stack([20 + 15 * np.cos(f[:-1]), 0 * f[1:] + 45.5, 0 * f[1:]], 1)], 1), KABINA); b.rura(np.stack([20 + 15.6 * np.cos(f), 0 * f + 46, 13.6 * np.sin(f)], 1), .9, ZLOTO, 6)      # portal od bulwaru
    return b.wzor('wydma')


def polka(i):
    """Półka na ścianie: huba 1,1–1,5 km jak na Klifie, z ogrodem, basenem i wieżami. Tu mieszkają ci, którzy patrzą na wszystkich z góry."""
    b = Bryla(); L = _r(77, i); b.toczona([(60, -420, KREM), (240, -250, PORC), (430, -120, KREM), (560, -50, PORC), (606, -14, CIEPLE), (610, -4, PORC), (612, 14, ZLOTO), (600, 20, KREM), (560, 18, ZIELEN), (250, 20, BASEN), (150, 18, KREM)], n=72, a=1.25, b=.92)
    for h, r in ((-180, 350), (-85, 500)): b.toczona([(r, h, OKNA), (r + 34, h + 26, OKNA)], n=60, a=1.25, b=.92)
    for k in range(16): f, r = L.uniform(0, 6.28), L.uniform(300, 520); w = L.uniform(24, 44); h = L.uniform(70, 260); x, y = 1.25 * r * math.cos(f), .92 * r * math.sin(f); b.slup(okrag(w, 10) + (x, y), 14, h, OKNA, ZIELEN, .86, (x, y)); b.slup(okrag(w * .9, 10) + (x, y), h, h + 7, ZLOTO, BASEN)
    b.toczona([(120, 18, KABINA), (104, 90, KABINA), (60, 140, KABINA), (6, 160, ZLOTO), (2, 260, ZLOTO)], n=30); return b.wzor(f'półka {i}')


def bastion(i):
    """Głowica ujścia Zapadliska: domyka cięcie nabrzeża od dna kanału po promenadę. U dołu dok i rdza, wyżej piętra urzędów, na dachu ogrody i wieża."""
    b = Bryla(); h = U.H_DNA - 110; L = _r(15, i)
    for k in range(17):                                                                       # piętra po 132 m, każde trochę inne: wykusze, loggie, pasy światła
        g = h + 132 * (k + 1); q = k / 16; sx, sy = 470 + 34 * math.sin(k * 1.7), 690 + 40 * math.cos(k * 1.3); c = OKNA if k % 4 != 3 else (RDZA2 if q < .45 else (.40, .36, .29, 0)); b.pudlo(0, 0, h + 132 * k, sx, sy, 116, c, KREM); b.pudlo(0, 0, g - 16, sx + 26, sy + 26, 9, RDZA2 if q < .45 else PORC, KREM); b.pudlo(0, 0, g - 7, sx + 12, sy + 12, 5, barwa(POMAR, .8) if q < .3 else barwa(ROZ, .7) if q < .55 else CIEPLE2, KREM)
        for z in (-1, 1): b.pudlo(z * L.uniform(110, 170), 0, h + 132 * k + 20, 74, sy + 60, 70, (RDZA, MORSKA)[k % 2] if q < .45 else PORC, KREM)
    b.pudlo(0, 0, -45, 500, 700, 62, PORC, (.30, .27, .22, 0)); b.pudlo(0, -190, 17, 440, 260, 3, KREM, ZIELEN); b.pudlo(0, 250, 17, 400, 130, 3, KREM, ZIELEN)
    for q in range(4): b.pudlo(-150 + q * 100, 60, 17, 58, 74, 34 + 26 * (q % 2), OKNA, ZIELEN)
    for z in (-1, 1): b.slup(okrag(96, 24) + (z * 120, -190), 17, 40, OKNA, ZIELEN); b.slup(okrag(64, 24) + (z * 120, -190), 40, 66, OKNA, BASEN); b.toczona([(52, 17, GRAFIT), (52, 24, CYJAN), (51, 25, GRAFIT)], (z * 150, 240, 0), 24)
    if i == 0:                                                                                # Wieża Celna: chłodna, jedyna uczciwa w okolicy
        b.toczona([(74, 17, OKNA), (50, 210, PORC), (44, 380, OKNA), (50, 430, PORC), (112, 470, CYJAN), (114, 478, OKNA), (114, 506, PORC), (80, 530, PORC), (18, 548, STAL), (3, 720, CYJAN)], n=40); f = np.linspace(0, 2 * PI, 9)[:-1]
        for a in f: b.rura(np.array([(76 * math.cos(a), 76 * math.sin(a), 17), (53 * math.cos(a), 53 * math.sin(a), 210), (47 * math.cos(a), 47 * math.sin(a), 380), (112 * math.cos(a), 112 * math.sin(a), 468)]), 4, PORC, 5)
    else:                                                                                     # Latarnia Przemytnika: mruga legalnie i nielegalnie
        for k in range(9): a = k * .19; q = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]); b.slup(np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) @ q * (80 - k * 5.0), 17 + k * 56, 17 + k * 56 + 50, OKNA, KREM); b.slup(np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) @ q * (85 - k * 5.0), 67 + k * 56, 73 + k * 56, ZLOTO, KREM)
        b.toczona([(38, 520, PORC), (54, 545, KABINA), (54, 588, ZLOTO), (28, 624, ZLOTO), (3, 710, ZLOTO)], n=24)
    return b.wzor(f'bastion {i}')


def _dach_lisc(b, s, kat, dl, szer, h, luk=9.0, czub=12.0, barwa_g=PORC):
    """Dach jak wygięty liść: nerw z mosiądzu, spód świeci ciepło. s — środek nasady (x, y), kat — kierunek czubka."""
    u, v = np.linspace(0, 1, 15), np.linspace(-1, 1, 7); UU, VV = np.meshgrid(u, v, indexing='ij'); w = szer / 2 * np.sin(PI * np.clip(UU * .86 + .10, 0, 1)) ** .8; x, y, z = UU * dl, VV * w, h + luk * np.sin(PI * UU * .9) + czub * UU ** 3 - .16 * szer * VV ** 2 * (.4 + .6 * UU); c, q = math.cos(kat), math.sin(kat); S = np.stack([s[0] + x * c - y * q, s[1] + x * q + y * c, z], -1); k = lambda A: np.stack([A[:-1, :-1], A[1:, :-1], A[1:, 1:], A[:-1, 1:]], 2).reshape(-1, 4, 3)
    b.czworokaty(k(S), barwa_g); b.czworokaty(k(S - (0, 0, 1.6)), CIEPLE2)
    for j in (0, -1): b.pasmo(S[:, j], S[:, j] - (0, 0, 1.6), CIEPLE, False)
    b.rura(S[:, 3] + (0, 0, .5), np.linspace(1.3, .4, 15), ZLOTO, 6)


def willa_bossa(i):
    """Posesja na końcu liścia, w języku willi „Liść”: trzy wielkie dachy-liście nad szkłem, basen na całą szerokość, wieża z jednego płatka, lądowisko w ogrodzie, szyb windy do Drugiego Dna."""
    b = Bryla(); f = np.linspace(0, 2 * PI, 41)[:-1]; ob = np.stack([92 * np.sign(np.cos(f)) * np.abs(np.cos(f)) ** .7, 64 * np.sign(np.sin(f)) * np.abs(np.sin(f)) ** .7], 1); b.slup(ob, 0, 5, KREM, ZIELEN); b.pasmo(np.column_stack([ob * .995, np.full(40, 5.0)]), np.column_stack([ob * .995, np.full(40, 6.2)]), PORC); b.slup(ob * (.62, .56) + (-14, -6), 5, 7.5, PIASK, KREM)
    for (x, y, sx, sy, h) in ((-34, -8, 26, 17, 15), (4, -14, 24, 15, 13), (-12, -26, 20, 11, 24)): o = np.stack([x + sx * np.cos(f), y + sy * np.sin(f)], 1); b.slup(o, 7.5, 7.5 + h, OKNA, KREM); b.pasmo(np.column_stack([o * 1.0, np.full(40, 7.5 + h - 1.6)]), np.column_stack([o * 1.0, np.full(40, 7.5 + h - .4)]), CIEPLE)
    sk = (1, -1, 1)[i % 3]; _dach_lisc(b, (-66, -12), .10 * sk, 82, 50, 22 + 2 * i); _dach_lisc(b, (-22, -20), -.16 * sk, 66, 42, 20, 7, 10); _dach_lisc(b, (-40, -34), .22 * sk, 60, 32, 31, 6, 9)
    b.pudlo(-14, 30, 5, 108, 22, 1.4, PORC, BASEN); b.pudlo(-14, 42.5, 4, 108, 2, 1.4, CYJAN2, BASEN); z = np.linspace(0, 1, 13); sz = 9 * np.sin(PI * np.clip(z * .80 + .16, 0, 1)); A, C = (np.stack([-76 + e * sz, -36 + 10 * z ** 2, 5 + 62 * z], 1) for e in (-1, 1)); b.pasmo(A, C, PORC, False); b.pasmo(A - (0, 5, 0), C - (0, 5, 0), OKNA, False); b.pasmo(A, A - (0, 5, 0), CIEPLE, False); b.pasmo(C, C - (0, 5, 0), CIEPLE, False)      # wieża: jeden płatek, od tyłu okna
    b.toczona([(23, 5, KREM), (23, 9, CIEPLE), (22.6, 9.4, (.30, .28, .25, 0)), (16, 9.5, CYJAN2), (14.6, 9.6, (.30, .28, .25, 0))], (56, -16, 0), 32); b.toczona([(8, 5, OKNA), (8, 19, ZLOTO), (5, 24, CIEPLE2), (1, 27, ZLOTO)], (30, 6, 0), 18)
    for a in np.linspace(-1.1, 1.1, 6): b.toczona([(.5, 5, PORC), (.5, 9, ((.72, .30, .16, 0), PORC, (.80, .62, .30, 0))[i % 3]), (3.4, 8.6, ((.72, .30, .16, 0), PORC, (.80, .62, .30, 0))[i % 3]), (.2, 10.2, None)], (-14 + 44 * a, 50, 0), 8, wiek=False)
    return b.wzor(f'posesja {i}')
