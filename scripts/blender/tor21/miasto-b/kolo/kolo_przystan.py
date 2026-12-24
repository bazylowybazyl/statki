# MIASTO B · Przystań Zero: tarcza Ø 840 m na trzonie 2,2 km z dna Zapadliska, pod żebrową kopułą, z dziesięcioma stanowiskami promów. Zero na osi, z = h.
from kolo_narzedzia import *
import uklad as U

DNO = U.H_DNA
STANOWISKA = np.array([TAU * i / 10 + .3 for i in range(10)])


def _pierscien(S, r0, r1, z0, z1, c, g=None, n=None):
    """Płaski pierścień o przekroju prostokąta."""
    n = n or S.p(72, 36, 16); f = np.arange(n) * TAU / n; S.bryla(np.stack([np.column_stack([r * np.cos(f), r * np.sin(f), 0 * f + z]) for r, z in ((r1, z0), (r1, z1), (r0, z1), (r0, z0))]), np.array([c, g or c, c, c], float), petla=True)


def _lacznik(S):
    """Kryte przejście z hali na Most Złudzeń, po osi miasta."""
    k = math.radians(U.OS); d, p = np.array([math.cos(k), math.sin(k), 0]), np.array([-math.sin(k), math.cos(k), 0]); f = np.linspace(-.06, PI + .06, S.p(13, 7)); m = len(f); W = [np.outer(np.full(m, r), d) + np.outer(34 * np.cos(f), p) + np.outer(38 + 30 * np.sin(f), [0, 0, 1.]) for r in np.linspace(255, 396, S.p(8, 3))]; w = S.p(np.array([PORC, OKNA, OKNA, PORC2, OKNA, OKNA, OKNA, OKNA, PORC2, OKNA, OKNA, PORC, PORC]), np.array([PORC, OKNA, OKNA, OKNA, OKNA, PORC, PORC])); S.bryla(np.stack(W), np.broadcast_to(w, (len(W) - 1, m, 4)), (None, KABINA))
    for q in W: S.rura(q * 1.0 + np.outer(np.sin(f) * 1.2, [0, 0, 1]), 1.5, ZLOTO, 4, konce=False)


def przystan(S):
    n = S.p(120, 48, 20); L = los(13)
    if S.q == 0: pr = [(312, DNO - 20, RDZA2), (300, DNO + 22, POMAR), (297, DNO + 28, RDZA2), (250, DNO + 70, RDZA), (190, -2010, RDZA2), (180, -1990, RDZA), (140, -1840, RDZA2), (112, -1700, RDZA), (104, -1690, SMOLA), (100, -1620, RDZA2), (94, -1560, RDZA), (84, -1400, SMOLA), (82, -1392, BETON), (78, -1250, BETON), (76, -1100, BETON), (75, -1010, BETON), (74, -900, KREM), (74, -760, KREM), (76, -650, KREM), (82, -540, PORC), (96, -430, PORC), (116, -352, PORC), (146, -272, PORC), (190, -190, PORC), (252, -122, PORC), (322, -66, PORC), (352, -45, OKNA), (374, -31, PORC), (404, -14, PORC), (414, -8, CIEPLE), (419, -1, CIEPLE), (420, 5, PORC), (422, 12, PORC), (425, 28, ZLOTO), (425, 33, ZLOTO), (423, 41, PORC), (420.5, 41, PORC), (420, 38.2, POSADZKA), (268, 38, None)]
    elif S.q == 1: pr = [(312, DNO - 20, RDZA2), (298, DNO + 26, RDZA), (190, -2010, RDZA2), (110, -1700, RDZA), (84, -1400, BETON), (75, -1010, KREM), (74, -760, KREM), (96, -430, PORC), (146, -272, PORC), (190, -190, PORC), (322, -66, PORC), (352, -45, OKNA), (374, -31, PORC), (414, -8, CIEPLE), (420, 5, PORC), (425, 28, ZLOTO), (423, 41, PORC), (420, 38.2, POSADZKA), (268, 38, None)]
    else: pr = [(305, DNO - 10, RDZA), (190, -2010, RDZA2), (110, -1700, BETON), (75, -1000, KREM), (96, -430, PORC), (190, -190, PORC), (412, -9, CIEPLE), (422, 6, PORC), (424, 40, POSADZKA), (262, 38, None)]
    # Dworzec pod kopułą: hala z okapem, świecąca kopuła, iglica.
    if S.q == 0: hala = [(264, 38, OKNA), (264, 49, CIEPLE2), (269, 49.6, PORC), (270.5, 52, PORC), (269, 55, PORC), (262, 55.2, OKNA), (262, 66, CIEPLE), (269, 67, PORC), (272, 70, ZLOTO), (271, 74, PORC), (252, 80, ZIELEN), (214, 82, PORC), (208, 86, KREM), (190, 87, KREM), (180, 84, KABINA)]; f = np.linspace(.02, 1.0, 13); kop = [(178 * math.cos(a * 1.31), 86 + 130 * math.sin(a * 1.31) / math.sin(1.31), KABINA) for a in f]
    elif S.q == 1: hala = [(264, 38, OKNA), (263, 60, PORC), (272, 70, ZLOTO), (252, 80, ZIELEN), (212, 83, KREM), (180, 84, KABINA)]; kop = [(178 * math.cos(a * 1.31), 86 + 130 * math.sin(a * 1.31) / math.sin(1.31), KABINA) for a in np.linspace(.05, 1, 6)]
    else: hala = [(264, 38, OKNA), (268, 72, KREM), (178, 86, KABINA)]; kop = [(178 * math.cos(a * 1.31), 86 + 130 * math.sin(a * 1.31) / math.sin(1.31), KABINA) for a in (.45, 1.0)]
    igl = [(40, 219, ZLOTO), (30, 224, ZLOTO), (22, 236, PORC), (24, 241, CIEPLE), (22, 246, ZLOTO), (12, 276, ZLOTO), (5, 312, ZLOTO), (.8, 344, None)] if S.q == 0 else [(40, 220, ZLOTO), (22, 240, ZLOTO), (.8, 344, None)]
    S.toczona(pr[:-1] + hala + kop + igl, n=n, wiek=False)
    # Pierścienie światła na trzonie.
    for r, h in ((82, -1010), (87, -1400), (121, -1722)): _pierscien(S, r - 9, r + S.p(7, 7, 9), h, h + S.p(9, 9, 14), CYJAN, n=S.p(48, 24, 10))
    if S.q == 2: return
    ka = lambda a, r, z: np.stack([r * np.cos(a), r * np.sin(a), 0 * a + z], -1)
    # Żebra kopuły.
    f = np.linspace(.02, 1.0, S.p(9, 5))
    for i in range(S.p(20, 20)): a = TAU * i / 20; S.rura(np.array([((181 * math.cos(q * 1.31)) * math.cos(a), (181 * math.cos(q * 1.31)) * math.sin(a), 88 + 131 * math.sin(q * 1.31) / math.sin(1.31)) for q in f]), np.linspace(4.4, 2.6, len(f)), PORC, S.p(6, 3), konce=False)
    # Stanowiska: dziesięć płatków z obrysem światła, rękawem do hali i numerem.
    for i, a in enumerate(STANOWISKA):
        k, p = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)]); O = lambda r, s, z: np.column_stack([np.outer(r, k) + np.outer(s, p), np.broadcast_to(np.asarray(z, float), (len(r),))])
        m = S.p(24, 10); f = np.arange(m) * TAU / m; e = np.stack([62 * np.sign(np.cos(f)) * np.abs(np.cos(f)) ** .62, 38 * np.sign(np.sin(f)) * np.abs(np.sin(f)) ** .62 * (1 + .16 * np.cos(f))], 1)
        S.bryla(np.stack([O(344 + e[:, 0] * s, e[:, 1] * s, z) for s, z in ((1.0, 37.9), (1.0, 41.2), (.97, 42.2), (.93, 42.3))]), np.array([PORC, PORC, CYJAN], float), (None, GRAFIT), pokaz=(False, True))
        if S.q: continue
        S.pudla([(*(344 * k), 42.2)], (104, 4.5, .5), CYJAN, kat=a)
        for z in (-1, 1): S.pudla([(*(344 * k + p * 22 * z), 42.2)], (78, 1.4, .4), BIALE, kat=a); S.pudla([(*(344 * k + p * 27 * z), 41)], (9, 5, 6.5), PORC2, GRAFIT, kat=a)
        for d in (-34, 0, 34): S.pudla([(*((344 + d) * k), 42.2)], (2, 42, .4), BIALE, kat=a)
        r0 = O(np.array([262., 274, 286]), np.zeros(3), [46, 46, 46.]); g = np.arange(10) * TAU / 10; S.bryla(np.stack([q + np.outer(6.2 * np.cos(g), [*p, 0]) + np.outer(5.4 * np.sin(g), [0, 0, 1]) for q in r0]), np.where((np.arange(10) % 5 < 1)[None, :, None], np.array(OKNA), np.array(PORC)) * np.ones((2, 1, 1)), (None, KABINA))
        S.prety([(*(405 * k + p * 30), 41), (*(405 * k - p * 30), 41)], [(*(405 * k + p * 30), 55), (*(405 * k - p * 30), 55)], .7, PORC, 4); S.pudla([(*(405 * k + p * 30), 55), (*(405 * k - p * 30), 55)], (2.4, 2.4, 2.4), BIALE, spod=True)
        # Ogród między stanowiskami.
        a2 = a + TAU / 20
        if i == 0: _lacznik(S); continue
        c = np.array([400 * math.cos(a2), 400 * math.sin(a2)]); S.pudla([(*c, 38)], (16, 52, 2.0), PORC, ZIELEN, kat=a2); S.kepy(np.column_stack([c + np.outer(np.linspace(-20, 20, 6), [-math.sin(a2), math.cos(a2)]), np.full(6, 40.)]), 5.0, ZIELEN, 1.0, i); q = np.array([285 * math.cos(a2), 285 * math.sin(a2)]); S.pudla([(*q, 38)], (12, 44, 1.6), PORC, (.045, .52, .58, .52), kat=a2)
    if S.q: return
    # Kopuła z bliska: cienkie szprosy między żebrami i trzy mosiężne obręcze; na dachu dworca ogród ze świetlikami.
    g = np.linspace(.02, .93, 6); r_, z_ = 179.4 * np.cos(g * 1.31), 87 + 130.6 * np.sin(g * 1.31) / math.sin(1.31); a = np.concatenate([TAU * (np.arange(20) + k) / 20 for k in (.25, .5, .75)]); [S.prety(ka(a, r_[j], z_[j]), ka(a, r_[j + 1], z_[j + 1]), .75, PORC2, 4) for j in range(5)]
    for q in (.24, .47, .70): R1, Z1 = 180.4 * math.cos(q * 1.31), 87.5 + 130.8 * math.sin(q * 1.31) / math.sin(1.31); f = np.arange(80) * TAU / 80; S.rura(ka(f, R1, Z1), 1.5, ZLOTO, 4, petla=True)
    a = np.arange(60) * TAU / 60; S.kepy(ka(a + L.uniform(-.03, .03, 60), L.uniform(221, 246, 60), 80.4), L.uniform(4, 7.5, 60), ZIELEN, .9, 17); a = np.arange(20) * TAU / 20 + .16; S.pudla(ka(a, 233, 80.5), (17, 9, 3.4), PORC, KABINA, kat=a)
    # Spód kielicha: żebra schodzące po krzywej na trzon, między nimi lampy galerii.
    for i in range(24):
        a = TAU * i / 24; S.rura(np.array([(r * math.cos(a), r * math.sin(a), z) for r, z in ((401, -19), (356, -46), (322, -69), (252, -125), (190, -193), (146, -275), (116, -355), (96, -433), (81, -545))]), np.linspace(4.2, 1.6, 9), PORC2, 5, konce=False)
    a = np.arange(48) * TAU / 48 + TAU / 96; S.pudla(ka(a, 386, -27.5), (9, 5, 4), CIEPLE, kat=a, spod=True)
    # Trzon: cztery szklane szyby wind, obejmy, rury i dobudówki w dolnej części, nabrzeże u stóp.
    for i in range(4):
        a = i * PI / 2 + .55; w = np.array([math.cos(a), math.sin(a)]); S.bryla(np.stack([np.column_stack([np.array([(r - 6, -8), (r + 5, -7), (r + 5, 7), (r - 6, 8)]) @ np.array([w, [-w[1], w[0]]]), np.full(4, z)]) for r, z in ((104, -1610), (84, -1380), (78, -1200), (75.5, -1000), (74.5, -760), (77, -640), (83, -535))]), np.array([RDZA, STAL, STAL, OKNA, OKNA, OKNA], float)); s = np.array([(1.0 * (r + 6) * w[0], (r + 6) * w[1], z) for r, z in ((78, -1200), (75.5, -1000), (74.5, -760), (77, -640), (83, -535))]); S.rura(s, .9, CIEPLE, 4)
    for r, h in ((75, -760), (75, -890), (77.5, -1130), (80, -1270), (92, -1505)): _pierscien(S, r - 4, r + 5, h, h + 7, PORC2 if h > -1000 else GRAFIT, n=48)
    for i in range(16): a = L.uniform(0, TAU); d = L.uniform(-.25, .25); S.rura(np.array([((r + 4) * math.cos(a + d * t), (r + 4) * math.sin(a + d * t), z) for t, r, z in ((0, 252, -2106), (.2, 190, -2010), (.5, 142, -1840), (.8, 113, -1700), (1, 97, -1580))]), L.uniform(2, 4.6), (RDZA, MORSKA, STAL, RDZA2)[i % 4], 6)
    a = L.uniform(0, TAU, 40); z = L.uniform(-2000, -1580, 40); r = np.interp(z, [-2010, -1840, -1700, -1560], [190, 140, 112, 94]); w = L.uniform((14, 16, 9), (24, 30, 20), (40, 3)); S.pudla(ka(a, r + 4, z), w, [(RDZA, MORSKA, BETON, (.12, .135, .14, .23))[i % 4] for i in range(40)], kat=a, spod=True); S.pudla(ka(a, r + 4 + w[:, 0] / 2, z + w[:, 2] * .35), np.column_stack([0 * a + 1.2, w[:, 1] * .7, 0 * a + 3.4]), [(KABINA, KABINA, ROZ, CYJAN)[i % 4] for i in range(40)], kat=a, spod=True)
    a = np.arange(8) * TAU / 8
    for q in a: c, s = math.cos(q), math.sin(q); S.pudla([(300 * c, 300 * s, DNO - 8)], (150, 34, 26), BETON, (.12, .11, .10, .06), kat=q); S.pudla([(372 * c, 372 * s, DNO + 18)], (3, 30, 1.6), barwa(POMAR, .9), kat=q); S.prety([(350 * c, 350 * s, DNO + 18)], [(350 * c, 350 * s, DNO + 62)], 2.2, (.62, .42, .05, .11), 4); S.prety([(330 * c, 330 * s, DNO + 58)], [(392 * c, 392 * s, DNO + 66)], 1.8, (.62, .42, .05, .11), 4)


def rozstaw(): return dict(przystan=[(float(U.PRZYSTAN[0]), float(U.PRZYSTAN[1]), 0.0, 0.0, 1, 0)])
def czesci(): return dict(przystan=czesc(przystan, dict(nazwa='Przystań Zero', budzet=60000, jedyny=True, progi=(3000, 10700, 90000))))
