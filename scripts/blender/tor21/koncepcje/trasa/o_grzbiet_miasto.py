# GRZBIET — odmiany miasta nad kręgosłupem: oranżerie, tarasy, wieże, pierścień mocy i ogród wiszący między wręgami.
# Wszystko mieści się w X ±930, więc przekrój na styku przęseł zostaje wspólny. Poziomy to wielokrotności piętra 3,5 m.
from o_grzbiet_narz import *
from o_grzbiet_podstawa import POKLAD, Y_PRZOD, Y_TYL, WREGI, kopula_szklana, slup, z_wregi


def plac(rng, kiosk=16):
    """Ulica przed zabudową: krawężnik z linią światła, latarnie i pawilony."""
    pudla([(-930, 930, Y_PRZOD - 5, Y_PRZOD - 3.6, POKLAD, POKLAD + 1.6)], polmrok, 'dpt'); kwad((-930, Y_PRZOD - 3, POKLAD + .5), (930, Y_PRZOD - 3, POKLAD + .5), (930, Y_PRZOD + 9, POKLAD + .5), (-930, Y_PRZOD + 9, POKLAD + .5), bruk)
    kioski(-900, 900, Y_PRZOD - 1, Y_PRZOD + 8, POKLAD + .5, rng, kiosk)


# ══ A. Oranżerie: dwie długie nawy i palmiarnia między nimi ══
def _nawa(a, b, rng, cy=2524.0, r=296.0, h=338.0):
    z0 = POKLAD + 35.0; n = 18; p = ostroluk(cy, z0 + 6, r, h, n, 1.12); srodek = lambda x: cy + 58 * np.sin(x * .0085)
    # cokół: dziesięć pięter sklepów i pracowni pod nawą, gzyms, linia światła
    pl = np.array([(a, cy - r - 14), (b, cy - r - 14), (b, cy + r + 14), (a, cy + r + 14)]); fasada(pl, POKLAD, z0, True); gzyms(pl, z0 - 6, 7, 7, porcelana, True); gzyms(pl, POKLAD + 15.5, 3.5, 1.8, perla, True); pilastry(pl, POKLAD, z0, 58, 4, 3, perla, True)
    pudla([(a, b, cy - r - 17, cy - r - 14, z0 - 8.2, z0 - 6.4), (a, b, cy + r + 14, cy + r + 17, z0 - 8.2, z0 - 6.4)], cieple, 'g')
    # wnętrze: wzgórza lasu po bokach, w środku dolina ze strumieniem, ścieżką i pawilonami
    brzeg = lambda x, y: np.clip(np.minimum(np.minimum(x - a, b - x) / 60, (r - np.abs(y - cy)) / 70), 0, 1); wzg = lambda x, y: 4 + brzeg(x, y) * (52 * np.minimum(1, np.abs(y - cy) / (r * .8)) ** 2 + 7 * np.sin(x * .0111 + y * .009)); gx, gy = np.meshgrid(np.linspace(a + 4, b - 4, 13), np.linspace(cy - r + 3, cy + r - 3, 13), indexing='ij'); R.siec(np.stack([gx, gy, z0 + wzg(gx, gy) - 3], 2), K(ziemia), kat=60); plyta(pl, z0 + .95, bruk)
    gaj(a + 6, b - 6, cy - r + 5, cy + r - 5, z0, rng, 28.5, (21, 42), wzg, lambda x, y: (np.abs(y - srodek(x)) > 50) & ((np.abs(y - cy) > 52) | (np.minimum(x - a, b - x) > 26)), .03, mix='oranzeria')
    X = np.linspace(a + 12, b - 12, 15); Y = srodek(X)
    for d0, d1, dz, m in ((-46, 48, 11, trawa), (-15, 13, 12.4, woda), (22, 28, 12.6, polmrok), (-30, -26, 12.6, bruk)): czw([[(X[i], Y[i] + d0, z0 + dz), (X[i + 1], Y[i + 1] + d0, z0 + dz), (X[i + 1], Y[i + 1] + d1, z0 + dz), (X[i], Y[i] + d1, z0 + dz)] for i in range(14)], m)
    for _ in range(3): x = rng.uniform(a + 60, b - 60); y = srodek(x) + rng.choice((-39, 39)); walec(x, y, z0 + 8, z0 + 15.5, 10, szyby, 10); walec(x, y, z0 + 15.5, z0 + 17.5, 13, satyna, 12, 4)
    n0 = 9; x = rng.uniform(a + 30, b - 30, n0); drzewa(x, srodek(x) + rng.choice((-1, 1), n0) * rng.uniform(34, 46, n0), z0 + 11, rng.uniform(10, 15, n0), rng.uniform(26, 44, n0), rng, 'pelna', None, .12, 'palmiarnia')
    # konstrukcja: porcelanowe łuki z przyporami, między nimi po dwa mosiężne żebra, płatwie i kalenica
    xs = np.linspace(a + 9, b - 9, 13); gl = xs[::4]
    zebra(p, gl, 19, 14, porcelana, False, True); zebra(p, xs[2::4], 5.5, 6, mosiadz); szprosy(p, xs[1::2], 2.4, 1.6, satyna, True)
    zebra(R.krzywa([(cy + r + 52, POKLAD), (cy + r + 43, 150), (cy + r + 24, 205), (cy + r - 10, 262), (cy + r - 50, 305), (cy + r - 83, 344)], 7), gl, 9, 13, perla, True)      # przypora kończy się w grzbiecie łuku
    pudla([(a, b, y - 1.9, y + 1.9, z - .5, z + 4) for y, z in (p[3], p[6], p[12], p[15])], mosiadz); y, z = p[9]
    pudla([(a - 6, b + 6, y - 17, y + 17, z + 2, z + 15)], perla); pudla([(a, b, y - 5, y + 5, z + 15, z + 20)], blacha, 'd'); pudla([(a + 4, b - 4, y + s * 17.8 - .8, y + s * 17.8 + .8, z + 5, z + 9) for s in (-1, 1)], listwa); pudla([(a + 6, b - 6, y - 4, y + 4, z - 3, z - 1)], listwa)
    pudla([(x - 9, x + 9, y - 9, y + 9, z + 20, z + 25) for x in gl[1:-1]], satyna, 'd'); szyby_luku(p, xs, (cy, z0))
    # szczyty: szkło z promienistym szprosem i portal
    for x, zn in ((a + 3, -1), (b - 3, 1)):
        P = np.column_stack([np.full(n + 1, x), p]); s0 = np.array((x, cy, z0 + 6)); R.dodaj(np.concatenate([P, s0[None]]), [(i, i + 1, n + 1, -1) if zn < 0 else (i + 1, i, n + 1, -1) for i in range(n)], K(w.szyba), None, 1.0)
        for j in (3, 6, 9, 12, 15): rura([s0, P[j]], 3.4 if j == 9 else 2.2, porcelana if j == 9 else mosiadz, 4)
        for q in (.42, .74): rura(s0 + (P[2:-2] - s0) * q, 2.0, mosiadz, 4)
        q = np.array([(x - 11, cy - 44), (x + 11, cy - 44), (x + 11, cy + 44), (x - 11, cy + 44)]); fasada(q, z0, z0 + 38.5, True); gzyms(q, z0 + 36, 3, 6, porcelana, True); plyta(odsun(q, 2.9, True), z0 + 42, satyna); gzyms(q, z0 + 17, 2, 1.6, perla, True); pilastry(q, z0, z0 + 36, 22, 3, 2, porcelana, True)
        pudla([(x + zn * 13 - 2, x + zn * 13 + 2, cy - 12, cy + 12, z0, z0 + 7)], cieple, 'd')


def rotunda(x, y, r, h, rng, zeber=24, z0=None, drzew=26):
    """Palmiarnia: szklany cokół, wzgórze z drzewami i pawilonem, kopuła na południkach, latarnia na szczycie."""
    z0 = POKLAD + 42 if z0 is None else z0
    obrotowa(x, y, [(POKLAD, r + 22, szyby), (z0 - 7, r + 22, perla), (z0 - 7, r + 30, porcelana), (z0, r + 30, porcelana), (z0 + 2, r + 24, satyna), (z0 + 2, r + 4, None)], 36); obrotowa(x, y, [(z0 - 10, r + 23.4, cieple), (z0 - 8, r + 23.4, None)], 36)
    obrotowa(x, y, [(POKLAD + 17, r + 22, perla), (POKLAD + 17, r + 26, porcelana), (POKLAD + 19, r + 26, perla), (POKLAD + 19, r + 22, None)], 36)
    obrotowa(x, y, [(z0 + 1.5, r + 6, ziemia), (z0 + 14, r * .7, ziemia), (z0 + 34, r * .28, trawa), (z0 + 35, 0, None)], 18, 60)
    for k, (q, m, ro, ho) in enumerate(((.84, 1.0, .072, .16), (.62, .72, .080, .21), (.44, .5, .07, .26))):
        n = int(drzew * m); a = np.arange(n) * 2 * pi / n + rng.uniform(-.08, .08, n); d = r * q * rng.uniform(.94, 1.06, n); drzewa(x + d * np.cos(a), y + d * np.sin(a), z0 + 4 + k * 9, r * ro * rng.uniform(.85, 1.2, n), h * ho * rng.uniform(.75, 1.2, n), rng, 'gesta', None, .06, 'palmiarnia')
    walec(x, y, z0 + 30, z0 + 68.5, 22, szyby, 14); walec(x, y, z0 + 68.5, z0 + 73, 28, porcelana, 18); a = np.arange(7) * 2 * pi / 7; drzewa(x + 17 * np.cos(a), y + 17 * np.sin(a), z0 + 72, 11, rng.uniform(26, 48, 7), rng, 'pelna', mix='palma')
    kopula_szklana(x, y, z0 + 2, r, h, zeber, 6, 5.2); obrotowa(x, y, [(z0 + h - 8, r * .15, porcelana), (z0 + h + 6, r * .15, perla), (z0 + h + 8, r * .10, listwa), (z0 + h + 22, r * .10, porcelana), (z0 + h + 22, r * .13, mosiadz), (z0 + h + 28, r * .05, perla), (z0 + h + 60, 1.2, None)], 16)


def oranzerie(rng):
    plac(rng); _nawa(-905, -252, rng); _nawa(262, 905, rng); rotunda(5, 2524, 214, 300, rng, 18)
    pudla([(5 + s * 241 - 26, 5 + s * 241 + 26, 2466, 2582, POKLAD, 157.5) for s in (-1, 1)], szyby, 'd'); pudla([(5 + s * 241 - 31, 5 + s * 241 + 31, 2460, 2588, 157.5, 166) for s in (-1, 1)], porcelana)
    for s in (-1, 1): gaj(5 + s * 160 - 60, 5 + s * 160 + 60, 2200, 2262, POKLAD + .5, rng, 22, (16, 32)); gaj(5 + s * 160 - 60, 5 + s * 160 + 60, 2786, 2846, POKLAD + .5, rng, 24, (16, 32))
    dachy(-900, 900, 2866, 2872, POKLAD, rng, 14)


# ══ B. Tarasy: osiedle schodzące ku torowi, każdy próg pod własnym szkłem ══
PROGI, WYS, GLAB, WYBR = 7, 105.0, 85.0, 68.0        # próg to 30 pięter
JARY = ((-352, 84), (418, 70))


def _front(i): return Y_PRZOD + 14 + i * GLAB
def _konce(i): return -905.0 + i * 46 + (26 if i % 2 else 0), 905.0 - i * 71 + (22 if i % 3 == 1 else 0)
def _yt(x, i): return _front(i) + WYBR * (np.asarray(x, float) / 900.0) ** 2 * (1 - i / (PROGI + 1))


def tarasy(rng):
    plac(rng, 14); n = 14; nad_jarem = lambda x: np.min([np.abs(np.asarray(x) - jx) - js * .5 for jx, js in JARY], 0) < 6
    for i in range(PROGI):
        a, b = _konce(i); z0, z1 = POKLAD + i * WYS, POKLAD + (i + 1) * WYS; xs = np.linspace(a + 58, b - 58, n + 1)
        plan = np.array([(a, Y_TYL), (a, _yt(a, i) + 62), *np.column_stack([xs, _yt(xs, i)]), (b, _yt(b, i) + 62), (b, Y_TYL)]); caly = plan
        fasada(caly, z0, z1, True)
        for k in (1, 2, 3):                                                  # gzyms co dziesięć pięter, najwyższy z listwą światła
            z = z0 + 35 * k - (6 if k == 3 else 2.6); wy, gr = ((4.5, 2.6), (6.5, 2.6), (11, 9))[k - 1]; gzyms(caly, z, wy, gr, porcelana if k == 3 else perla, True)
        q = odsun(plan[1:-1], 9.6); tasma(q, z - 2.6, q, z - .4, cieple if i % 2 else polmrok)
        kr = np.concatenate([np.linspace(p, q, max(2, int(np.hypot(*(q - p)) / 34) + 1))[:-1] for p, q in zip(plan[1:-2], plan[2:-1])]); q = odsun(kr, 11.8); zw = z1 + 3 - rng.uniform(4, 13, len(kr)) * .45; Z.zwisy(odsun(kr, 13.2), z1 + 4.2, (11, 27))      # bluszcz zwisa z krawędzi tarasu: krótka zielona wstęga, a przed nią pnącza
        kl = np.column_stack([odcienie(kr[:-1, 0], kr[:-1, 1], rng, 0) * .9, np.zeros(len(kr) - 1)]); L = np.column_stack; czw(np.stack([L([q, zw])[:-1], L([q, zw])[1:], L([q, np.full(len(q), z1 + 3.2)])[1:], L([q, np.full(len(q), z1 + 3.2)])[:-1]], 1), kl, 40.0); czw(np.stack([L([q, np.full(len(q), z1 + 3.2)])[:-1], L([q, np.full(len(q), z1 + 3.2)])[1:], L([kr, np.full(len(q), z1 + 1.2)])[1:], L([kr, np.full(len(q), z1 + 1.2)])[:-1]], 1), kl * 1.15, 40.0)
        pilastry(plan[1:-1], z0, z1 - 6, 58, 5.5, 7, perla); balkony(plan[1:-1], z0, z1 - 7, rng, .016, 12, 3.2, 19)
        tyl = np.array([(b, Y_TYL), (a, Y_TYL)]); pilastry(tyl, z0, z1, 236, 16, 8, porcelana if i % 2 else satyna); pilastry(tyl, z0, z1 - 6, 118, 3, 2.4, perla); balkony(tyl, z0, z1 - 7, rng, .012, 12, 2.6, 24)
        plyta(caly, z1 + .4, lupek); bok = caly[[1, 0, -1, -2]]; tasma(bok, z1 + .4, bok, z1 + 3, porcelana)      # parapet od strony dachu; z przodu zasłania go zieleń
        if i == PROGI - 1: break
        # taras: ogród pod szkłem opartym o następny próg; deptak z linią światła, dalej drugi rząd drzew
        a2, b2 = _konce(i + 1); f = _front(i)
        x = np.arange(a2 + 18, b2 - 12, 27.5); m = len(x); dodaj_ = lambda dy, r0, r1, h0, h1, ud: (lambda ok, X: drzewa(X, _yt(X, i) + dy + rng.uniform(-3, 3, len(X)), z1, rng.uniform(r0, r1, len(X)), rng.uniform(h0, h1, len(X)), rng, 'gesta', None, .045, 'taras'))(None, (x + rng.uniform(-4, 4, m))[rng.random(m) < ud])
        dodaj_(13, 9.5, 14.5, 15, 25, 1.0); dodaj_(36, 14.5, 21, 30, 43, .97); dodaj_(68, 13, 19, 34, 50, .5)      # niżej przy balustradzie, wyżej pod grzbietem szkła
        X = np.linspace(a2 + 10, b2 - 10, n + 1); Y = _yt(X, i)
        for d0, d1, dz, mt in ((3, 47, .8, ziemia), (47, 57, 1.0, bruk), (47.2, 48.6, 2.6, listwa if i % 3 == 0 else polmrok)): czw([[(X[j], Y[j] + d0, z1 + dz), (X[j + 1], Y[j + 1] + d0, z1 + dz), (X[j + 1], Y[j + 1] + d1, z1 + dz), (X[j], Y[j] + d1, z1 + dz)] for j in range(n)], mt)
        for u0, u1 in ((a + 12, a2 - 6), (b2 + 6, b - 10)):                  # odkryte końce tarasu
            if u1 - u0 > 24: k = max(2, int((u1 - u0) / 24) * 4); U = rng.uniform(u0 + 8, u1 - 4, k); drzewa(U, _yt(u0, i) + 76 + rng.uniform(0, Y_TYL - _yt(u0, i) - 96, k), z1, rng.uniform(12, 19, k), rng.uniform(18, 36, k), rng, 'gesta', None, .08, 'taras'); g0 = _yt(u0, i) + 70; kwad((u0 + 4, g0, z1 + .8), (u1 - 2, g0, z1 + .8), (u1 - 2, Y_TYL - 14, z1 + .8), (u0 + 4, Y_TYL - 14, z1 + .8), ziemia); gaj(u0 + 7, u1 - 5, g0 + 5, Y_TYL - 20, z1 + .8, np.random.default_rng(i * 2 + (u0 > 0)), 25, (20, 38), grunt=None, gestosc=.72, mix='taras')
        kr = round((b2 - a2) / 92); xk = np.linspace(a2 + 8, b2 - 8, kr + 1); y0 = _yt(xk, i); y3 = _yt(xk, i + 1) + 2; L = np.stack([np.stack([y0 + 1, y0 + 16, y0 + 46, y3], 1), np.full((kr + 1, 4), (z1 + 4, z1 + 34, z1 + 55, z1 + 66))], 2); wolne = ~nad_jarem(xk)
        for j in np.nonzero(wolne)[0]: g = j % 3 == 0; zebra(L[j], [xk[j]], 12 if g else 4.4, 9 if g else 5, porcelana if g else mosiadz, False, g, 30.0, True)
        for j in range(kr):
            for s in range(3): czw([[(xk[j], *L[j, s]), (xk[j + 1], *L[j + 1, s]), (xk[j + 1], *L[j + 1, s + 1]), (xk[j], *L[j, s + 1])]], w.szyba)
        p = np.column_stack([xk, L[:, 2]]); czw([[p[j], p[j + 1], p[j + 1] + (0, 3, 4.5), p[j] + (0, 3, 4.5)] for j in range(kr)], mosiadz)
        q = np.column_stack([xk, L[:, 3]]) + (0, -4, -6); czw([[q[j], q[j + 1], q[j + 1] + (0, 0, 2.4), q[j] + (0, 0, 2.4)] for j in range(kr)], listwa)      # światło pod szkłem, na ścianie następnego progu
    # szczyt: ogród na dachu, nadbudówki, maszty
    a, b = _konce(PROGI - 1); z = POKLAD + PROGI * WYS + .4; f = _front(PROGI - 1); gaj(a + 40, b - 60, f + 12, f + 66, z, rng, 29, (15, 34), mix='dach')
    dom([(a + 90, f + 84), (a + 330, f + 84), (a + 330, Y_TYL - 14), (a + 90, Y_TYL - 14)], z, 8, rng, pil=30); dom([(b - 420, f + 90), (b - 230, f + 90), (b - 230, Y_TYL - 14), (b - 420, Y_TYL - 14)], z, 5, rng, pil=30); dachy(a + 100, a + 320, f + 90, Y_TYL - 20, z + 29.4, rng, 7); dachy(a + 350, b - 440, f + 80, Y_TYL - 12, z, rng, 9)
    for x, h in ((a + 150, 150), (a + 182, 96), (b - 300, 120)): walec(x, f + 106, z, z + h, 4.6, perla, 8, 1.8); walec(x, f + 106, z + h, z + h + 6, 3, czerwone, 6)
    for j in JARY: _jar(*j, rng)


def _jar(jx, js, rng):
    """Szklany wąwóz z ogrodem i kolejką: przecina tarasy z góry na dół."""
    ya, za, yb, zb = float(_yt(jx, 0)) - 6, POKLAD + 20, _front(PROGI - 1) + 40, POKLAD + PROGI * WYS + 34; nach = (zb - za) / (yb - ya); L = yb - ya; pas = lambda y: za + (y - ya) * nach
    for s in (-1, 1):
        x = jx + s * js / 2; ciag([(ya - 16, POKLAD), (ya - 16, za + 26), (yb, zb + 26), (yb + 46, zb + 26), (yb + 46, zb - 60), (ya + 40, POKLAD)], porcelana, x - 6, x + 6, porcelana)
        czw([[(x - s * 6.6, ya + 6, za + 12), (x - s * 6.6, yb, zb + 12), (x - s * 6.6, yb, zb + 16), (x - s * 6.6, ya + 6, za + 16)][::-s]], listwa)
    kwad((jx - js / 2, ya, za - 34), (jx + js / 2, ya, za - 34), (jx + js / 2, yb, zb - 34), (jx - js / 2, yb, zb - 34), ziemia); n = 20
    for s in (-1, 1): y = np.linspace(ya + 14, yb - 14, n) + rng.uniform(-6, 6, n); drzewa(jx + s * (js / 2 - 17) + rng.uniform(-3, 3, n), y, pas(y) - 36, rng.uniform(12, 17, n), rng.uniform(18, 35, n), rng, 'gesta', None, .05, 'taras')
    kwad((jx - 4, ya, za - 30), (jx + 4, ya, za - 30), (jx + 4, yb, zb - 30), (jx - 4, yb, zb - 30), cieple)
    for y in (ya + L * .30, ya + L * .66): pudla([(jx - 8, jx + 8, y - 13, y + 13, pas(y) - 27, pas(y) - 17)], porcelana, 'd'); pudla([(jx - 7, jx + 7, y - 14, y + 14, pas(y) - 24, pas(y) - 19.5)], cieple, 'd')      # wagony kolejki
    t = np.linspace(0, 1, 15); pudla([(jx - js / 2, jx + js / 2, ya + L * q - 2, ya + L * q + 2, za + 13 + (zb - za) * q, za + 18 + (zb - za) * q) for q in t], mosiadz, 'k')
    for q0, q1 in zip(t, t[1:]): czw([[(jx - js / 2, ya + L * q0, za + 16 + (zb - za) * q0), (jx + js / 2, ya + L * q0, za + 16 + (zb - za) * q0), (jx + js / 2, ya + L * q1, za + 16 + (zb - za) * q1), (jx - js / 2, ya + L * q1, za + 16 + (zb - za) * q1)]], w.szyba)
    pudla([(jx - js / 2 - 14, jx + js / 2 + 14, yb + 2, yb + 60, zb - 40, zb + 44)], satyna); pudla([(jx - js / 2 + 4, jx + js / 2 - 4, yb + .6, yb + 2.2, zb - 20, zb + 22)], cieple, 'dk')


# ══ D. Wieże: trzy smukłe domy z ogrodami w przerwach ══
KOND = 52.5                                          # kondygnacja wieży: 15 pięter między gzymsami


def _wieza(x, y, a, b, pieter, rng, skret=0.0, przerwy=(.30, .64), zwez=.74):
    """Dom-żagiel: soczewka w planie, porcelanowe ostrza na obu krawędziach, w przerwach wiszące ogrody."""
    n = 18; z0 = POKLAD; ile_k = pieter // 15; H = ile_k * KOND; z1 = z0 + H; t = np.arange(n) * 2 * pi / n; pl = np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .92, np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 1.28], 1)
    def ksz(z, r=1.0): q = (z - z0) / H; s = (1 - (1 - zwez) * max(0, q) ** 1.6) * r; f = skret * q; P = pl * (a * s, b * s); return np.stack([x + P[:, 0] * cos(f) - P[:, 1] * sin(f), y + P[:, 0] * sin(f) + P[:, 1] * cos(f)], 1)
    def pas(za, zb, ra, rb, m, kat=30.0): tasma(ksz(za, ra), za, ksz(zb, rb), zb, m, True, kat)
    ogrody = {k + d for p in przerwy for k in [round(p * ile_k)] for d in (0, 1)}; k = 0
    while k < ile_k:
        za = z0 + k * KOND
        if k in ogrody:                                                      # dwie kondygnacje (105 m) ogrodu pod szkłem
            zb = za + 105.0; rdz = ksz(za, .50); fasada(rdz, za, zb, True)
            q = ksz(za, 1.09); gzyms(ksz(za, .98), za - 4, 9, 7, porcelana, True); plyta(q, za + 3, lupek); tasma(ksz(za, 1.10), za + .2, ksz(za, 1.10), za + 1.8, listwa, True); plyta(ksz(zb, .98), zb - 9, cieple, True); gzyms(ksz(zb, .98), zb - 9, 5, 9, porcelana, True); tasma(ksz(zb, .98), zb, ksz(zb, .955), zb, porcelana, True)
            for r, h0, h1, ro in ((.69, 44, 78, 15), (.90, 26, 50, 12)): P = ksz(za, r); drzewa(P[:, 0] + rng.uniform(-4, 4, n), P[:, 1] + rng.uniform(-4, 4, n), za + 3, rng.uniform(.85, 1.2, n) * ro, rng.uniform(h0, h1, n), rng, 'gesta', None, .06, 'taras')
            gzyms(ksz(za, .5), za + KOND, 9, 2, perla, True)
            p, q = ksz(za, 1.05), ksz(zb, 1.02); i = np.arange(n); j = (i + 1) % n; e = lambda P, z: np.column_stack([P, np.full(n, z)]); zs = za + 7; zg = zb - 9; czw(np.stack([e(p, zs)[i], e(p, zs)[j], e(q, zg)[j], e(q, zg)[i]], 1), w.szyba)
            for s in range(0, n, 2): rura([(*p[s], zs - 4), (*q[s], zg)], 1.7, mosiadz, 4)
            m = (p + q) / 2; tasma(odsun(m, 1.2, True), (zs + zg) / 2 - 1, odsun(m, 1.2, True), (zs + zg) / 2 + 1, mosiadz, True); tasma(odsun(m, 1.2, True)[::-1], (zs + zg) / 2 - 1, odsun(m, 1.2, True)[::-1], (zs + zg) / 2 + 1, mosiadz, True); k += 2; continue
        zb = za + KOND; tasma(ksz(za, .965), za, ksz(zb, .965), zb, szyby, True, 1.0); duzy = k % 2 == 1; q0 = ksz(zb, .965); wy, gr = (8, 5) if duzy else (4.5, 2.6); m = porcelana if duzy else perla; q1 = odsun(q0, wy, True); tasma(q1, zb - gr, q1, zb, m, True); tasma(q1, zb, q0, zb, m, True) if zb < 640 else tasma(q0, zb - gr, q1, zb - gr, m, True)
        if duzy and zb < z1 - 5: P = ksz(zb, .995)[k % 3::3]; drzewa(P[:, 0], P[:, 1], zb - .5, 5.2, rng.uniform(6, 11, len(P)), rng, 'gesta', None, .05, 'dach'); Z.zwisy(np.concatenate([ksz(zb, .975), ksz(zb, .975)[:1]]) + (0, -1.5), zb + 1, (6, 13), 13, .5)
        k += 1
    zs = np.linspace(z0, z1, 11)
    for i, m, gr in ((0, porcelana, 15), (n // 2, porcelana, 15), (n // 4, satyna, 5), (3 * n // 4, satyna, 5), (3 * n // 4 - 2, perla, 3.4), (3 * n // 4 + 3, perla, 3.4)):
        r = [(*ksz(z, 1.035 if gr > 10 else .985)[i], z) for z in zs]; g = [gr * 1.3] * 2 + [gr] * (len(r) - 2)
        if gr > 10: r += [(*ksz(z1, .84)[i], z1 + 58), (*ksz(z1, .52)[i], z1 + 102), (*ksz(z1, .16)[i], z1 + 124)]; g += [gr * .9, gr * .7, gr * .35]
        rura(r, g, m, 7 if gr > 10 else 4)
    # korona: ogród pod szkłem między ostrzami, świecący trzon i iglica
    P = ksz(z1, .98); plyta(P, z1 + .6, trawa); q = ksz(z1, .60); drzewa(q[:, 0], q[:, 1], z1 + .5, 13, rng.uniform(26, 48, n), rng, 'gesta'); p0, p1 = ksz(z1, .92), ksz(z1, .36); i = np.arange(n); j = (i + 1) % n; e = lambda P, z: np.column_stack([P, np.full(n, z)])
    czw(np.stack([e(p0, z1)[i], e(p0, z1)[j], e(p1, z1 + 74)[j], e(p1, z1 + 74)[i]], 1), w.szyba)
    for s in range(2, n, 4): rura([(*p0[s], z1), (*p1[s], z1 + 74)], 2.4, mosiadz, 4)
    walec(x, y, z1, z1 + 77, a * .15, szyby, 12); walec(x, y, z1 + 77, z1 + 82, a * .22, porcelana, 16, dol=True); rura([(x, y, z1 + 80), (x, y, z1 + 160), (x, y, z1 + 262)], [6, 4, .9], perla, 8); walec(x, y, z1 + 258, z1 + 265, 3, czerwone, 6)


def wieze(rng):
    plac(rng); z = POKLAD                                                     # cokół: dwa niskie tarasy z ogrodem, z których wyrastają wieże
    for a, b, y0, z0, pi_ in ((-900, 330, 2222, POKLAD, 25), (-820, 200, 2336, POKLAD + 87.5, 25)):
        plan = np.array([(a, y0 + 60), (a + 18, y0 + 18), (a + 60, y0), (b - 60, y0), (b - 18, y0 + 18), (b, y0 + 60), (b, Y_TYL), (a, Y_TYL)]); z1 = z0 + pi_ * PIETRO; fasada(plan, z0, z1, True); gzyms(plan, z1 - 9, 9, 9, porcelana, True); gzyms(plan, z0 + 34, 4, 2.4, perla, True); pilastry(plan, z0, z1 - 8, 46, 4.5, 6, perla, True); plyta(plan, z1 + .4, lupek)
        balkony(plan[:6], z0, z1 - 9, rng, .03, 12, 3, 19); pudla([(a + 60, b - 60, y0 - 8.4, y0 - 7, z1 - 12, z1 - 9.6)], listwa)
        gaj(a + 24, b - 24, y0 + 12, y0 + 104, z1 + .4, rng, 31, (17, 38), kwiaty=.04, mix='taras'); Z.zwisy([(a + 60, y0 - 9.6), (b - 60, y0 - 9.6)], z1 + 1.6, (10, 24)); p = np.array([(y0 + 4, z1 + 3), (y0 + 14, z1 + 32), (y0 + 34, z1 + 49), (y0 + 60, z1 + 54), (y0 + 86, z1 + 49), (y0 + 106, z1 + 32), (y0 + 114, z1 + 3)]); xs = np.linspace(a + 20, b - 20, round((b - a) / 92) + 1)
        zebra(p, xs[::3], 12, 8, porcelana, False, True); zebra(p, [x for i, x in enumerate(xs) if i % 3], 4.2, 4.4, mosiadz); szyby_luku(p, xs, (y0 + 60, z1)); pudla([(a + 20, b - 20, y0 + 58.6, y0 + 61.4, z1 + 54, z1 + 58)], mosiadz); pudla([(a + 22, b - 22, y0 + 57, y0 + 63, z1 + 49, z1 + 50.6)], listwa)
    _wieza(-560, 2596, 138, 80, 270, rng, .30, (.46,)); _wieza(-235, 2672, 158, 88, 450, rng, -.42); _wieza(85, 2600, 124, 74, 330, rng, .40, (.42,))
    for (xa, ya), (xb, yb), z in (((-452, 2620), (-372, 2652), 584.5), ((-110, 2656), (-18, 2624), 794.5)):       # mosty między wieżami: szklana rura na porcelanowym korycie
        rura([(xa, ya, z), (xb, yb, z)], 17, szyby, 10); rura([(xa, ya, z - 9), (xb, yb, z - 9)], 14, perla, 10); d = np.array((xb - xa, yb - ya, 0.0))
        for q in (.12, .5, .88): c = np.array((xa, ya, z)) + d * q; rura([c - d * .02, c + d * .02], 19.5, porcelana, 12, True)
    rotunda(628, 2520, 212, 232, rng, 18, POKLAD + 28, 24); gaj(352, 420, 2212, 2300, POKLAD + .5, rng, 24, (16, 34)); gaj(850, 918, 2212, 2320, POKLAD + .5, rng, 24, (16, 34))
    dom([(400, 2786), (560, 2786), (560, 2852), (400, 2852)], POKLAD, 16, rng, pil=26); dom([(700, 2790), (900, 2790), (900, 2852), (700, 2852)], POKLAD, 24, rng, pil=26); dachy(410, 890, 2840, 2850, POKLAD, rng, 6)


# ══ S. Pierścień mocy: przęsło wyróżnione, zasobnik energii przyspieszacza ══
P_Y, P_Z, P_N = 2384.0, 676.0, 96                 # od kosmosu pierścień kończy się na Y = 2898
def _na_pierscieniu(r, a, x): return np.stack([np.broadcast_to(x, np.broadcast(r, a, x).shape), P_Y + r * np.cos(a), P_Z + r * np.sin(a)], -1)


def _obwod(profil, m, a0=0.0, a1=2 * pi, n=P_N, kat=34.0):
    """Zamknięty przekrój (promień, x) prowadzony po pierścieniu; `m` — materiał albo lista na krawędzie. Szkło fasady i czoła zostają płaskie."""
    pr = np.asarray(profil, float); mm = m if isinstance(m, list) else [m] * len(pr)
    if (pr[:, 0] * np.roll(pr[:, 1], -1) - np.roll(pr[:, 0], -1) * pr[:, 1]).sum() < 0: pr = pr[::-1]; mm = [mm[(len(mm) - 2 - i) % len(mm)] for i in range(len(mm))]
    pel = abs(a1 - a0 - 2 * pi) < 1e-6; a = np.linspace(a0, a1, n + 1)[:n if pel else n + 1]; P = _na_pierscieniu(pr[None, :, 0], a[:, None], pr[None, :, 1]); kol = [K(q) for q in mm]
    R.siec(P, lambda i, j: kol[j], zu=pel, zv=True, kat=kat)
    if not pel: R.zaslepka(P[0], mm[0], False); R.zaslepka(P[-1], mm[0], True)


def _krazki(r, xs, promien, wys, m, kat, n=10):
    """Walce wystające z czoła pierścienia (oś X)."""
    for a in kat:
        for zn in (-1, 1): toczenie(_na_pierscieniu(r, a, zn * xs), (zn, 0, 0), [(0, promien, m), (wys, promien * .92, m), (wys, 0, None)], m, n)


def pierscien(rng):
    plac(rng, 14); cy, cz = P_Y, P_Z
    # rdzeń z pasem mieszkań na czole, wewnętrzna muszla z żarem uzwojeń, mosiężny próg
    _obwod([(372, -78), (486, -88), (502, -50), (502, 50), (486, 88), (372, 78)], grafit); _obwod([(350, -52), (358, -62), (376, -70), (376, 70), (358, 62), (350, 52)], mosiadz)
    _obwod([(347, -27), (352, -30), (352, 30), (347, 27)], listwa); _obwod([(345, -4), (349, -4), (349, 4), (345, 4)], perla)
    for s in (-1, 1): _obwod([(362, s * 92), (366, s * 98), (384, s * 98), (388, s * 92), (384, s * 70), (362, s * 70)], mosiadz); _obwod([(390, s * 84), (396, s * 84), (396, s * 92), (390, s * 92)], listwa)
    for i in range(120): a = i * 2 * pi / 120; _obwod([(340, -48), (352, -53), (352, -33), (342, -31)], grafit if i % 5 else perla, a, a + .018, 1); _obwod([(342, 31), (352, 33), (352, 53), (340, 48)], grafit if i % 5 else perla, a, a + .018, 1)
    # powłoka: 24 płyty ze szczelinami, na czołach wnęka z trzema piętrami okien między gzymsami
    for i in range(24):
        a0, a1 = (i + .03) * pi / 12, (i + .97) * pi / 12; m = porcelana if i % 6 else perla
        _obwod([(400, -98), (404, -101), (430, -104), (430, -98), (468, -101), (468, -108), (480, -109), (496, -98), (513, -72), (514, 0), (513, 72), (496, 98), (480, 109), (468, 108), (468, 101), (430, 98), (430, 104), (404, 101), (400, 98), (400, 0)],
               [m, m, perla, szyby, perla, m, m, m, m, m, m, m, m, perla, szyby, perla, m, m, grafit, grafit], a0, a1, 4, 26)
        b = a0 + (a1 - a0) * (np.arange(5) + .5) / 5
        for q in b: _obwod([(429, -99), (469, -102), (469, -107), (429, -104)], m, q - .004, q + .004, 1); _obwod([(429, 99), (469, 102), (469, 107), (429, 104)], m, q - .004, q + .004, 1)
        for s in (-1, 1): _obwod([(447, s * 98.5), (450, s * 98.7), (450, s * 104), (447, s * 104)], m, a0, a1, 4); _obwod([(472, s * 108), (476, s * 108.4), (476, s * 109.8), (472, s * 109.6)], mosiadz, a0, a1, 4)
        if i in (5, 6): pass                                                 # tu biegnie napis
        elif i % 3: _krazki(415, 102, 7, 6, stal, [(i + .28) * pi / 12, (i + .72) * pi / 12], 8)
        else: _krazki(416, 102, 11, 5, satyna, [(i + .5) * pi / 12], 14); _krazki(416, 107, 6.5, 2, listwa, [(i + .5) * pi / 12], 10)
    for i in range(8):                                                        # obejmy: ściągają płyty z rdzeniem, na grzbiecie chłodnice
        a = i * pi / 4 + pi / 8; da = .040; _obwod([(390, -112), (486, -119), (508, -106), (524, -80), (524, 80), (508, 106), (486, 119), (390, 112), (390, 90), (390, -90)], satyna, a - da, a + da, 3)
        for s in (-1, 1): _obwod([(400, s * 112), (474, s * 117), (474, s * 123), (400, s * 119)], tytan, a - da * .5, a + da * .5, 1); _obwod([(388, s * 104), (396, s * 104), (396, s * 114), (388, s * 114)], cieple, a - da * .6, a + da * .6, 1)
        for u in np.linspace(-.026, .026, 6): _obwod([(522, -60), (534, -54), (534, 54), (522, 60)], tytan, a + u - .0022, a + u + .0022, 1)
    for i in range(64):                                                       # radiatory na obwodzie od strony kosmosu i spodu
        a = -1.15 + i * .036
        if a < 1.0 and abs(a) > .27 and min(abs((a - pi / 8) % (pi / 4)), pi / 4 - abs((a - pi / 8) % (pi / 4))) > .05: _obwod([(511, -52), (531, -46), (531, 46), (511, 52)], perla if i % 2 else stal, a, a + .011, 1)
    # korona pierścienia: sad pod szkłem z widokiem na planetę
    a0, a1, n = 1.06, 2.38, 24; kt = np.linspace(a0, a1, n + 1); ps = np.array([(512, -68), (532, -58), (547, -38), (553, 0), (547, 38), (532, 58), (512, 68)])
    N = 170; a = rng.uniform(a0 + .02, a1 - .02, N); a = a0 + .02 + (a1 - a0 - .04) * (np.arange(N) % 43 + .5 + rng.uniform(-.3, .3, N)) / 43; xx = np.array((-45, -15, 15, 45))[np.arange(N) // 43 % 4] + rng.uniform(-5, 5, N); P = _na_pierscieniu(512.0, a, xx); drzewa(P[:, 0], P[:, 1], P[:, 2] - 2, rng.uniform(9.5, 14, N), rng.uniform(16, 32, N), rng, 'gesta', None, .06)
    for q, s in zip(kt, kt[1:]):
        for (ra, xa), (rb, xb) in zip(ps, ps[1:]): czw([[_na_pierscieniu(ra, q, xa), _na_pierscieniu(rb, q, xb), _na_pierscieniu(rb, s, xb), _na_pierscieniu(ra, s, xa)][::-1]], w.szyba)
    for i, q in enumerate(kt): rura(_na_pierscieniu(ps[:, 0], q, ps[:, 1]), 4.6 if i % 4 == 0 else 2.0, porcelana if i % 4 == 0 else mosiadz, 6 if i % 4 == 0 else 4)
    for s in (-1, 1): _obwod([(510, s * 64), (521, s * 66), (521, s * 74), (508, s * 76)], porcelana, a0 - .03, a1 + .03, 30); _obwod([(512, s * 75.6), (515, s * 75.2), (515, s * 76.6), (512, s * 77)], listwa, a0, a1, 30)
    _obwod([(511, -66), (513, -66), (513, 66), (511, 66)], ziemia, a0, a1, 24); _obwod([(551, -1.8), (555.5, -1.8), (555.5, 1.8), (551, 1.8)], mosiadz, a0, a1, 24)
    # stopy: dwa filary obejmują pierścień, między nimi hala; w stopach przejście alei
    obr = [(cy - 404, POKLAD), (cy - 404, 146), (cy - 388, 196), (cy - 316, 318), (cy - 292, 330), (cy - 218, 330), (cy - 200, 316), (cy - 150, 236), (cy - 128, 224), (cy + 128, 224), (cy + 150, 236), (cy + 200, 316), (cy + 218, 330), (cy + 292, 330), (cy + 316, 318), (cy + 440, 196), (cy + 476, 146), (cy + 476, POKLAD)]
    brama = ostroluk(2080, 82, 58, 74, 12)
    for s in (-1, 1):
        tarcza(obr, [brama], s * 118 - 15, s * 118 + 15, porcelana, porcelana); wstega(brama, s * 133 - 1, s * 133 + 1, 5, listwa) if s < 0 else None
        for yy in (cy - 262, cy + 262): u = 1 if yy > cy else -1; q = [(yy - u * 40, 118), (yy + u * 74, 118), (yy + u * 74, 176), (yy + u * 22, 262), (yy - u * 18, 268), (yy - u * 40, 238)]; ciag(q, satyna, s * 133 - 1, s * 133 + 1.6, satyna)
        x = s * 134.8; pudla([(x - .8, x + .8, cy - 148, cy + 148, 157.5, 185.5)], szyby); pudla([(x - 2, x + 2, cy - 152, cy + 152, z, z + 3) for z in (154.5, 185.5)], perla); pudla([(x - 3, x + 3, cy - 398 + k * 12, cy - 396 + k * 12, POKLAD, 128) for k in range(2)], perla, 'd')
    pudla([(-103, 103, cy - 130, cy + 130, POKLAD, 216)], szyby, 'd'); pudla([(-103, 103, cy - 136, cy + 136, 216, 224)], perla)
    for s in (-1, 1):                                                         # hale rozdzielni z ogrodem na dachu, przeszklone, 39 pięter
        c = s * 306.0; pl = [(c - 164, 2226), (c - 144, 2206), (c + 144, 2206), (c + 164, 2226), (c + 164, 2620), (c - 164, 2620)]; zd = dom(pl, POKLAD, 39, rng, pil=41, wy=4, gz=13, balk=.10)
        gaj(c - 150, c + 150, 2216, 2318, zd, rng, 24, (14, 32), kwiaty=.05, mix='taras'); Z.zwisy([(c - 142, 2191.5), (c + 142, 2191.5)], zd + 1.5, (9, 20)); dachy(c - 150, c + 150, 2350, 2600, zd, rng, 16); p = np.array([(2212, zd + 2), (2222, zd + 32), (2242, zd + 50), (2267, zd + 56), (2292, zd + 50), (2312, zd + 32), (2322, zd + 2)]); xs = np.linspace(c - 150, c + 150, 9)
        zebra(p, xs[::4], 11, 8, porcelana, False, True); zebra(p, [xs[i] for i in range(9) if i % 4], 3.4, 4, mosiadz); szyby_luku(p, xs, (2267, zd)); pudla([(c - 148, c + 148, 2264, 2270, zd + 51, zd + 52.6)], listwa)
        # baterie zasobników: szeregi walców z miedzianymi głowicami
        for i in range(4):
            for j in range(4):
                x, y, r = s * (548 + i * 98), 2262 + j * 104, 35; obrotowa(x, y, [(POKLAD, r + 6, grafit), (73, r + 6, tytan), (75, r + 1, perla), (120, r, perla), (121, r + 1.6, mosiadz), (127, r + 1.6, perla), (128, r, perla), (206, r, perla), (210, r - 4, miedz), (228, r - 5, miedz), (230, r - 1, perla), (238, r - 6, perla), (243, 9, perla), (249, 8, perla), (249, 0, None)], 16, 40)
                obrotowa(x, y, [(134, r + .9, oprawa if (i + j) % 5 == 0 else polmrok), (138, r + .9, None)], 16)
            rura([(s * (548 + i * 98), 2262, 247), (s * (548 + i * 98), 2574, 247)], 4, miedz, 8)
        rura([(s * 470, 2330, 206), (s * 505, 2330, 252), (s * 850, 2330, 252)], 5.5, perla, 8); porecz([(s * 500 - 8, 2212), (s * 700 + 200, 2212)] if s > 0 else [(-900, 2212), (-500, 2212)], POKLAD + .5)
        for i in range(9):                                                    # radiatory krawędzią do Słońca: ciemne panele w jasnej ramie, u dołu kolektor
            x, h = s * (190 + i * 82), 330 - i * 16; pudla([(x - 1.6, x + 1.6, 2664, 2850, 84, h - 6)], grafit, 'dg'); pudla([(x - 4, x + 4, 2652, 2664, 74, h), (x - 4, x + 4, 2850, 2860, 74, h)], porcelana, 'd'); pudla([(x - 5, x + 5, 2648, 2863, h - 6, h + 3)], porcelana); pudla([(x - 2.4, x + 2.4, 2664, 2850, q, q + 2) for q in np.linspace(100, h - 30, 5)], mosiadz, 'kod')
        rura([(s * 180, 2700, 92), (s * 860, 2700, 92)], 12, mosiadz, 10); szpaler(-900 if s < 0 else 490, -490 if s < 0 else 900, 2206, POKLAD, rng, 22, (9, 13), (18, 32), .92)
    # żyły zasilające: z pierścienia ponad aleją do zasobników w ścianie frontowej
    for i in range(6): x = -62.5 + i * 25; rura(R.krzywa([(x, cy - 318, 262), (x, 2160, 196), (x, 2080, 189), (x, 2006, 180), (x, 1978, 122), (x, 1973, 70)], 14), 7.6, miedz if i % 2 else mosiadz, 8, True)
    pudla([(-86, 86, 1966, 1990, 18, 92)], satyna, 'k'); pudla([(-80, 80, 1965, 1966.5, 46, 50)], listwa, 'k'); pudla([(s * 92 - 6, s * 92 + 6, 1972, 2176, POKLAD, 206) for s in (-1, 1)], porcelana, 'd')
    # napis i godło od strony nadlatujących
    def po_luku(P): a = pi / 2 - P[:, 0] / 417.0; r = 417.0 + P[:, 2]; return np.stack([-104.2 - P[:, 1], cy + r * np.cos(a), cz + r * np.sin(a)], 1)
    with zmien(po_luku): w.napis('TERRA NOVA', 0, 0, 0, 20.5, godlo)          # litery po łuku pod godłem, wpuszczone w płytę powłoki
    with zmien(lambda P: np.stack([-P[:, 1] - 112, P[:, 0] + cy, P[:, 2]], 1)): w.znak(0, 0, cz + 440, 66, godlo)


# ══ Ogród wiszący między wręgami ══
def ogrod_wiszacy(rng, x0, x1, pieter=3):
    """Odwrócony ziggurat na dwóch dźwigarach podwieszonych do wręg: na wierzchu ogród pod szkłem, niżej mieszkania z widokiem na planetę."""
    z, y0, y1 = -868.0, 778.0, 1150.0
    for y in (y0 + 24, y1 - 24):
        pudla([(-486, 486, y - 13, y + 13, z - 27, z - 1)], perla); pudla([(-452, 452, y - 13.8, y + 13.8, z - 15, z - 12.6)], polmrok, 'dg')
        for x in WREGI: slup(x, (y, z_wregi(y)), (y, z - 20), 40, 40, 42, 60, perla, (False, True))
    for i in range(pieter):
        a, b, c, d = x0 + i * 62, x1 - i * 80, y0 + i * 34, y1 - i * 28; zg, zd = z - i * 91, z - (i + 1) * 91; pl = np.array([(a, c + 40), (a + 14, c + 14), (a + 40, c), (b - 40, c), (b - 14, c + 14), (b, c + 40), (b, d - 40), (b - 14, d - 14), (b - 40, d), (a + 40, d), (a + 14, d - 14), (a, d - 40)])
        fasada(pl, zd, zg, True); gzyms(pl, zg - 8, 8, 8, porcelana, True); gzyms(pl, zd + 45, 3.6, 2.2, perla, True); plyta(pl, zd, tytan, True); plyta(pl, zg, lupek) if i == 0 else None; pilastry(pl, zd, zg - 8, 62, 4, 5, perla, True, dol=True); balkony(pl, zd, zg - 9, rng, .02, 11, 3, 20, zamk=True, z_dolu=-1e4)
    a, b, c, d = x0 + 14, x1 - 14, y0 + 12, y1 - 12; sr = (c + d) / 2; gaj(a, b, c, sr - 16, z + .4, rng, 29, (16, 36), kwiaty=.04, mix='taras'); gaj(a, b, sr + 16, d, z + .4, rng, 29, (16, 36), kwiaty=.04, mix='taras'); Z.zwisy([(x0 + 44, y0 - 9.5), (x1 - 44, y0 - 9.5)], z + 1.5, (10, 24)); Z.zwisy([(x0 + 44, y1 + 9.5), (x1 - 44, y1 + 9.5)], z + 1.5, (10, 24)); pudla([(a, b, sr - 2, sr + 2, z + .4, z + 2)], listwa, 'dpt')
    p = ostroluk(sr, z + 3, (d - c) / 2 + 6, 66, 10); m = round((b - a) / 76); xs = np.linspace(a, b, m + 1); zebra(p, xs[::3], 12, 8, porcelana, False, True); zebra(p, [x for i, x in enumerate(xs) if i % 3], 4, 4.4, mosiadz); szyby_luku(p, xs, (sr, z)); pudla([(a, b, sr - 2, sr + 2, z + 69, z + 73)], mosiadz)
