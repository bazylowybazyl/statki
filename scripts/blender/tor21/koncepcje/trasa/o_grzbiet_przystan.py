# GRZBIET — odmiana „przystań”: port małych statków. Nisko i otwarcie, żeby między tarasami a wieżami było widać gwiazdy.
# Lądowiska na trzonach, hangary muszlowe, wieża kontroli, kołyska z kutrem, zbiorniki, suwnica z placem skrzyń i pierzeja portowa.
from o_grzbiet_narz import *
from o_grzbiet_podstawa import POKLAD, Y_PRZOD, Y_TYL
from o_grzbiet_miasto import plac

G = POKLAD + .5                                      # płyta portu


def ladowisko(x, y, r, z, rng):
    """Taca na trzonie: pod nią hala z oknami, na wierzchu krąg światła i znak osi."""
    obrotowa(x, y, [(POKLAD, r * .56, szyby), (z - 24, r * .56, tytan), (z - 10, r + 5, porcelana), (z - 1, r + 7, porcelana), (z, r + 5, porcelana), (z, r - 2, lupek), (z, 0, None)], 28); obrotowa(x, y, [(z - 12.6, r + 1.2, cieple), (z - 10.4, r + 5.2, None)], 28)
    obrotowa(x, y, [(z + .5, r - 7, listwa), (z + .51, r - 9, None)], 28); obrotowa(x, y, [(z + .5, r * .52, zolty), (z + .51, r * .49, None)], 24)
    for i in range(4):
        a = i * pi / 2 + pi / 4; c, s = cos(a), sin(a); czw([[(x + c * r * q - s * 2.2 * u, y + s * r * q + c * 2.2 * u, z + .5) for q, u in ((.56, 1), (.56, -1), (.84, -1), (.84, 1))]], zolty)
    a = np.arange(12) * pi / 6 + .1; pudla([(x + (r + 1) * cos(q) - 1.1, x + (r + 1) * cos(q) + 1.1, y + (r + 1) * sin(q) - 1.1, y + (r + 1) * sin(q) + 1.1, z, z + 2.4) for q in a], listwa, 'd')
    for q in (.4, 2.5, 4.6): rura([(x + r * .5 * cos(q), y + r * .5 * sin(q), POKLAD), (x + r * .9 * cos(q), y + r * .9 * sin(q), z - 11)], 2.6, perla, 6)


def prom(x, y, z, kat, sk=1.0):
    """Prom kosmiczny, ok. 66 m: obły kadłub, płaty, dwie gondole silników, okna kabiny."""
    with obrot_z(x, y, z, kat, sk):
        W = [(-31, 7.5, 5.0, 14.5), (-28, 9.6, 4.6, 16.4), (-14, 11.4, 4.4, 17.6), (4, 11.6, 4.4, 17.6), (15, 9.8, 4.8, 16.2), (24, 6.2, 5.8, 12.6), (31, 2.4, 7.4, 9.6)]; a = (np.arange(12) + .5) * pi / 6; U = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .72; V = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .85
        C = np.array([(q[0], 0, (q[2] + q[3]) / 2) for q in W]); R.loft(C, np.tile((0, 1.0, 0), (7, 1)), np.tile((0, 0, 1.0), (7, 1)), lambda i: np.stack([U * W[i][1], V * (W[i][3] - W[i][2]) / 2], 1), lambda i, j: K(tytan) if 6 <= j <= 10 else K(perla) if j in (5, 11) else K(porcelana), 40, (False, False))
        for i, m in ((0, tytan), (6, porcelana)): denko(np.stack([np.full(12, W[i][0]), U * W[i][1], C[i][2] + V * (W[i][3] - W[i][2]) / 2], 1), m, (i - 3, 0, 0))
        for s in (-1, 1):
            toczenie((-38, s * 13.4, 10.6), (1, 0, 0), [(0, 2.6, listwa), (.5, 3.6, grafit), (1, 4.4, tytan), (4, 4.7, perla), (14, 4.7, perla), (20, 2.6, perla), (22, 0, None)], perla, 9); pudla([(-20, 8, min(s * 10, s * 12.4), max(s * 10, s * 12.4), 9.6, 12)], perla)
            P = [(-22, s * 11), (4, s * 11), (-9, s * 25), (-20, s * 25)]; v = [(*p, h) for h in (9.2, 10.6) for p in (P if s > 0 else P[::-1])]; dodaj(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], satyna)
            czw([[(17, s * 9.4, 12.2), (25, s * 5.8, 11.0), (25, s * 5.4, 12.0), (17, s * 8.6, 14.4)][::-s]], cieple); pudla([(q - .8, q + .8, min(s * 5, s * 7), max(s * 5, s * 7), 0, 6) for q in (-20, 12)], tytan, 'dg')
        pudla([(-22 + k * 5.2, -19.4 + k * 5.2, -11.9, 11.9, 12.2, 13.6) for k in range(7)], cieple, 'd'); pudla([(-24, 2, -1.2, 1.2, 17, 19.4)], mosiadz, 'd')


def hangar(x, r, y0=2622.0, y1=2856.0):
    """Muszla otwarta ku torowi: porcelanowy płaszcz z żebrami, w środku jasna hala z antresolami."""
    a = np.linspace(0, pi, 21); luk = lambda q: np.stack([x + q * np.cos(a), G + q * 1.12 * np.sin(a)], 1)[::-1]; zew, wew = luk(r), luk(r - 9); po = lambda p, y: np.stack([p[:, 0], np.full(21, y), p[:, 1]], 1)
    R.siec(np.stack([po(zew, y0), po(zew, y1)]), K(porcelana), odwroc=True); R.siec(np.stack([po(wew, y0), po(wew, y1 - 4)]), K(perla, .8)); R.siec(np.stack([po(zew, y0), po(wew, y0)]), K(porcelana))
    lp = luk(r - 9.6); R.siec(np.stack([po(lp, y0 + 2), po(lp, y0 + 5)]), K(listwa))
    for y in np.linspace(y0 + 34, y1 - 16, 5): R.siec(np.stack([po(luk(r), y - 4), po(luk(r + 6), y - 4), po(luk(r + 6), y + 4), po(luk(r), y + 4)]), K(perla), odwroc=True)
    pol = [(i, i + 1, 19 - i, 20 - i) for i in range(9)] + [(9, 10, 11, -1)]          # półkole: ściana tylna z zewnątrz i warsztaty w głębi hali
    R.dodaj(po(zew, y1), pol, K(porcelana), None, 1.0); R.dodaj(po(wew, y1 - 6), [q[::-1] if q[3] >= 0 else (q[2], q[1], q[0], -1) for q in pol], K(szyby), None, 1.0)
    pudla([(x - r * .82, x + r * .82, y1 - 40, y1 - 6, G + k * 17.5, G + k * 17.5 + 2) for k in (1, 2) if k * 17.5 < r * .7], porcelana)
    for y in np.linspace(y0 + 26, y1 - 50, 4): q = r * .55; pudla([(x - q, x + q, y - 1.6, y + 1.6, G + r * .80, G + r * .82)], listwa, 'g')
    pudla([(x - 1.4, x + 1.4, y0 - 34, y1 - 46, G + .1, G + .7)], zolty, 'd'); pudla([(x + s * r * .72 - 7, x + s * r * .72 + 7, y0 + 30, y1 - 60, G, G + 14) for s in (-1, 1)], szyby, 'd'); pudla([(x + s * r * .72 - 8, x + s * r * .72 + 8, y0 + 28, y1 - 58, G + 14, G + 16) for s in (-1, 1)], porcelana, 'd')


def wieza_kontroli(x, y, rng):
    obrotowa(x, y, [(POKLAD, 74, szyby), (POKLAD + 28, 74, porcelana), (POKLAD + 28, 80, porcelana), (POKLAD + 33, 80, lupek), (POKLAD + 33, 46, perla), (POKLAD + 62, 30, porcelana), (170, 21, porcelana), (430, 16, porcelana), (520, 19, mosiadz), (526, 22, porcelana), (542, 70, porcelana), (553, 84, porcelana), (556, 86, None)], 32)
    obrotowa(x, y, [(556, 84, szyby), (584.5, 91, porcelana), (584.5, 95, porcelana), (590, 97, porcelana), (596, 96, satyna), (597, 88, lupek), (597, 30, None)], 32); obrotowa(x, y, [(550.5, 80.5, listwa), (553.4, 85, None)], 32)
    a = np.arange(16) * pi / 8
    for q in a: rura([(x + 85 * cos(q), y + 85 * sin(q), 556), (x + 92.5 * cos(q), y + 92.5 * sin(q), 585)], 1.5, porcelana, 4)
    drzewa(x + 68 * np.cos(a), y + 68 * np.sin(a), 596, rng.uniform(9, 13, 16), rng.uniform(15, 28, 16), rng, 'pelna', None, .1); a = np.arange(22) * 2 * pi / 22; drzewa(x + 62 * np.cos(a), y + 62 * np.sin(a), POKLAD + 32, rng.uniform(9, 13, 22), rng.uniform(14, 28, 22), rng, 'gesta', None, .08)
    walec(x, y, 597, 640, 28, szyby, 18); walec(x, y, 640, 645, 34, porcelana, 24, dol=True); walec(x, y, 645, 654, 20, perla, 16, 9); rura([(x, y, 650), (x, y, 700), (x, y, 772)], [4.2, 3, 1], perla, 8); walec(x, y, 768, 775, 3.2, czerwone, 6)
    obrotowa(x, y, [(698, 3, perla), (700, 13, porcelana), (703, 13, perla), (705, 3, None)], 16)
    for q in (.5, 2.6, 4.7): rura([(x + 34 * cos(q), y + 34 * sin(q), 118), (x + 22.5 * cos(q), y + 22.5 * sin(q), 175), (x + 17.5 * cos(q), y + 17.5 * sin(q), 430), (x + 21 * cos(q), y + 21 * sin(q), 522)], 2.6, mosiadz, 6)
    pudla([(x - 3, x + 3, y - 24, y - 15, 120, 520)], szyby, 'dgk')                                         # szyb windy z oknami, od strony toru


def przystan(rng):
    plac(rng, 14)
    # płyta: fugi, drogi kołowania, światła krawędzi
    kwad((-930, Y_PRZOD + 10, G), (930, Y_PRZOD + 10, G), (930, Y_TYL + 6, G), (-930, Y_TYL + 6, G), lupek)
    pudla([(-930 + i * 124, -927.6 + i * 124, Y_PRZOD + 12, Y_TYL + 4, G + .05, G + .12) for i in range(1, 15)] + [(-928, 928, y, y + 2.4, G + .05, G + .12) for y in (2330, 2470, 2610, 2740)], grafit, 'dptok')
    pudla([(-900, 900, y - 1.2, y + 1.2, G, G + 1) for y in (2262, 2572)], polmrok, 'dpt'); pudla([(x, x + 30, 2428, 2430.6, G + .1, G + .7) for x in range(-860, 900, 62)], zolty, 'dptko')
    x = np.arange(-906, 920, 42.0); pudla([(q, q + 2.4, 2852, 2854.4, G, G + 4) for q in x], listwa, 'd'); pudla([(q, q + 2.4, 2206, 2208.4, G, G + 4) for q in x], cieple, 'd')
    for n, a, b in (('1', -520, 2292), ('2', -304, 2296), ('3', -346, 2628), ('4', 330, 2462), ('5', 694, 2604)): w.napis(n, a, b, G + .3, 34, zolty, True)
    for q in ((-628, 2388, 72, 116), (-396, 2362, 58, 92), (-250, 2566, 72, 116), (430, 2362, 58, 92), (604, 2500, 72, 116)): ladowisko(*q, rng)
    # kołyska z kutrem: sześć ramion obejmuje kadłub, w cokole warsztat
    pl = [(-650, 2664), (-390, 2664), (-390, 2742), (-650, 2742)]; z = dom(pl, POKLAD, 8, rng, pil=26, balk=0)
    for x in (-600, -520, -440):
        for s in (-1, 1): yy = 2703 + s * 38; p = R.krzywa([(yy, z - 1), (yy + s * 9, z + 24), (yy + s * 2, z + 52), (yy - s * 13, z + 66)], 7); zebra(p if s < 0 else p[::-1], [x], 11, 9, porcelana, True, False, 40, True); rura([(x, 2703 + s * 14, z), (x, yy + s * 2, z + 30)], 3.4, stal, 6, True)
    W = [(-92, 9, 26), (-84, 15, 21), (-50, 24, 17), (10, 26, 16), (56, 20, 18), (88, 11, 24), (104, 3, 31)]; a = (np.arange(16) + .5) * pi / 8; C = np.array([(-520 + q[0], 2703, z + 36) for q in W]); U = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75; V = np.sin(a)
    R.loft(C, np.tile((0, 1.0, 0), (7, 1)), np.tile((0, 0, 1.0), (7, 1)), lambda i: np.stack([U * W[i][1], V * (36 - W[i][2])], 1), lambda i, j: K(tytan) if 8 <= j <= 14 else K(stal) if j in (7, 15) else K(perla), 40, (False, False))
    for i in (0, 6): denko(np.stack([np.full(16, C[i][0]), 2703 + U * W[i][1], z + 36 + V * (36 - W[i][2])], 1), stal, (i - 3, 0, 0))
    pudla([(-560, -508, 2691, 2715, z + 53, z + 63)], perla); pudla([(-548, -506, 2692.5, 2713.5, z + 57, z + 60.5)], cieple); [toczenie((-616, 2703 + s * 8, z + 36), (1, 0, 0), [(0, 4, listwa), (.4, 6, tytan), (12, 6.8, tytan), (14, 0, None)], tytan, 12) for s in (-1, 1)]
    for x, r in ((-60, 92), (118, 74), (264, 62)): hangar(x, r)
    wieza_kontroli(742, 2412, rng)
    # zbiorniki w siodłach i rurociąg do ściany oporowej
    for x, y, r in ((-838, 2592, 43), (-838, 2690, 43), (-838, 2788, 43), (-742, 2788, 36)):
        k = np.linspace(-pi / 2, pi / 2, 11); zs = POKLAD + 20 + r; obrotowa(x, y, [(POKLAD, r * .62, tytan), (zs - r * .72, r * .72, None)], 20); obrotowa(x, y, [(zs + r * sin(q), max(.05, r * cos(q)), mosiadz if i == 5 else perla) for i, q in enumerate(k)], 24, 60)
        obrotowa(x, y, [(zs - 2, r + 1, porcelana), (zs - 2, r + 6, porcelana), (zs, r + 6, satyna), (zs, r, None)], 24); rura([(x + 12, y, POKLAD + 8), (x + 12, 2532, POKLAD + 8)], 5, mosiadz, 8)
    rura([(-742, 2532, POKLAD + 8), (-838, 2532, POKLAD + 8), (-838, 2196, POKLAD + 8), (-838, 2176, POKLAD + 4)], 7, mosiadz, 8); pudla([(-842, -834, y, y + 7, POKLAD, POKLAD + 7) for y in range(2210, 2530, 40)], tytan, 'd')
    # suwnica i plac skrzyń
    for x in (424, 564): tarcza([(2592, POKLAD), (2598, 236), (2850, 236), (2856, POKLAD), (2842, POKLAD), (2834, 214), (2614, 214), (2606, POKLAD)], [], x - 6, x + 6, porcelana, porcelana)
    pudla([(398, 662, y - 6, y + 6, 236, 249) for y in (2612, 2836)], satyna); pudla([(472, 520, 2608, 2842, 249, 261)], tytan); pudla([(480, 512, 2706, 2738, 228, 249)], porcelana, 'g'); pudla([(482, 510, 2704.6, 2706, 233, 242)], cieple, 'k'); pudla([(396, 664, y - 8, y - 6, 240, 243) for y in (2612, 2836)], listwa)
    for dx, dy in ((-9, -6), (9, -6), (9, 6), (-9, 6)): rura([(496 + dx, 2722 + dy, 229), (496 + dx, 2722 + dy, 146)], .9, stal, 4)
    pudla([(480, 512, 2712, 2732, 136, 146)], zolty); farby = [satyna, stal, perla, miedz, zolty, tytan]; sk = {m: [] for m in farby}
    for i in range(9):
        for j in range(7):
            if rng.random() < .72 and not (3 <= i <= 4 and j in (3, 4)):
                x, y = 392 + i * 28.5, 2628 + j * 28
                for k in range(int(rng.integers(1, 5))): sk[farby[int(rng.integers(0, 6))]].append((x, x + 25, y, y + 10, G + k * 10.4, G + k * 10.4 + 10.1))
    for m, l in sk.items(): pudla(l, m, 'd')
    # pierzeja portowa: siedem kamienic o różnej wysokości z ogrodami na dachach
    for i in range(7):
        x0 = -902 + i * 66; h = (10, 14, 9, 17, 12, 21, 13)[i]; z = dom([(x0, 2478), (x0 + 60, 2478), (x0 + 60, 2524), (x0, 2524)], POKLAD, h, rng, pil=20, gz=99, balk=.25); gaj(x0 + 3, x0 + 57, 2481, 2521, z, rng, 17, (8, 18), kwiaty=.12)
    # magazyn celny wzdłuż ulicy
    z = dom([(-24, 2222), (336, 2222), (336, 2290), (-24, 2290)], POKLAD, 15, rng, pil=30, gz=5, balk=.06); gaj(-18, 330, 2226, 2286, z, rng, 22, (9, 20), kwiaty=.08)
    sk = {m: [] for m in farby}
    for i in range(16): x = rng.uniform(-370, 340); y = 2446 + (i % 2) * 16; [sk[farby[int(rng.integers(0, 6))]].append((x, x + 25, y, y + 10, G + k * 10.4, G + k * 10.4 + 10.1)) for k in range(int(rng.integers(1, 3)))]
    for m, l in sk.items(): pudla(l, m, 'd')
    # promy: na lądowiskach, w kolejce, przed hangarami
    for q in ((-628, 2388, 116.5, .5, 1.4), (-396, 2362, 92.5, -1.1, 1.2), (-250, 2566, 116.5, 2.4, 1.4), (604, 2500, 116.5, -.4, 1.4), (-60, 2650, G + .4, -1.57, 1.25), (118, 2650, G + .4, -1.57, 1.0), (264, 2650, G + .4, -1.57, .85), (-170, 2412, G + .4, .06, 1.1), (30, 2400, G + .4, -.05, 1.1), (210, 2408, G + .4, .1, 1.1), (-742, 2360, G + .4, .9, 1.2)): prom(*q)
    dachy(-900, 900, 2846, 2852, G, rng, 8)
