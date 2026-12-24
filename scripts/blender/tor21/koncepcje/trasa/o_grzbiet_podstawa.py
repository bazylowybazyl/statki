# GRZBIET — to, co biegnie przez każde przęsło: kręgosłup od kosmosu (niesie szynę oporową), aleja pod szkłem na jego krawędzi, wręgi
# trzymające trzy klingi, zielona aleja między pasami i lekka kładka od planety. Przekrój na X = ±946 jest dla wszystkich odmian ten sam.
import szyny
from o_grzbiet_narz import *

POKLAD = 59.5                                        # poziom ulicy (17 pięter po 3,5 m: okna fasad trafiają w stropy)
Y_PRZOD, Y_TYL = 2190.0, 2862.0                      # działka miasta między aleją a krawędzią od kosmosu
WREGI = (-473.0, 473.0)
AL_Y, AL_R, AL_Z, AL_H = 2080.0, 86.0, 80.0, 98.0     # aleja pod szkłem: środek, połowa szerokości, spód i wysokość sklepienia
ZA_Y, ZA_R, ZA_Z = 970.0, 46.0, -536.0               # zielona aleja w prześwicie: po ok. 390 m nieba z każdej strony


# ── Kręgosłup ──
BRZUCH = ((1982, -366), (1984, -470), (2012, -600), (2068, -710), (2150, -790), (2262, -838), (2400, -846), (2540, -800), (2664, -712), (2766, -590), (2836, -450), (2868, -311.5))
LOGGIE = ((-294.0, -203.0), (-182.0, -91.0), (-70.0, 21.0))      # trzy pasy po 26 pięter na ścianie od kosmosu


def profil_kregoslupa():
    """Przekrój skrzyni: od ulicy w dół frontem, brzuchem i z powrotem ścianą od kosmosu. (y, z, materiał do następnego punktu)."""
    A = lambda m, n, z, t=.055: arkusze(m, n, z, t)
    p = [(1992, POKLAD, perla), (1992, 82, porcelana), (1971, 82, porcelana), (1967, 76, A(porcelana, 16, 1)), (1967, 62, grafit), (1978, 58, A(perla, 16, 2)), (1978, 42, porcelana), (1975, 42, grafit), (1987, 42, szyby), (1987, 14, porcelana), (1975, 14, A(perla, 16, 3)),
         (1975, -8, mosiadz), (1971, -10, mosiadz), (1971, -15, grafit), (2010, -15, grafit), (2010, -98, tytan), (1972, -104, A(perla, 16, 4)), (1978, -150, A(perla, 16, 5)), (1979, -248, satyna),
         (1954, -262, grafit), (1956, -350, grafit), (1982, -362, tytan)]      # listwa docisku wchodzi 12 m w lico szyny oporowej: tędy kręgosłup trzyma tor
    p += [(y, z, A(tytan, 8, 6 + i, .10) if i % 2 else tytan) for i, (y, z) in enumerate(BRZUCH)]
    for i, (z0, z1) in enumerate(LOGGIE): p += [(2868, z0, porcelana), (2864, z0, szyby), (2864, z1, porcelana), (2872, z1, perla), (2884, z1 + 4, A(porcelana, 12, 30 + i)), (2884, z1 + 14, ziemia), (2868, z1 + 14, perla)]
    return p + [(2868, 46, perla), (2884, 56, A(porcelana, 12, 40)), (2884, 74, porcelana), (2876, 74, perla), (2876, POKLAD, lupek)]


def kregoslup():
    p = profil_kregoslupa(); ciag([q[:2] for q in p], [q[2] for q in p])
    # front: galeria mieszkań pod gzymsem, pod nią wnęka zasobników energii z ciepłym światłem
    pudla([(x - 1.3, x + 1.3, 1975.5, 1987, 14, 42) for x in np.arange(X0 + 23.65, X1, 47.3)], perla, 'dgk')
    pudla([(X0, X1, 1975, 1986.5, 23.8, 24.6), (X0, X1, 1975, 1986.5, 34.3, 35.1)], porcelana, 'ptk')
    pudla([(X0, X1, 1968.4, 1971, 59.4, 61.8)], listwa, 'ptg'); pudla([(X0, X1, 1978, 1983, -21, -16)], listwa, 'ptk'); pudla([(X0, X1, 1976, 1980, -102, -98)], polmrok, 'ptk')
    xs = X0 + 47.3 + 94.6 * np.arange(20)
    pudla([(x - 36, x + 36, 1984, 2010, -90, -26) for x in xs], miedz, 'dk'); pudla([(x + s * 24 - 2.5, x + s * 24 + 2.5, 1981, 2010, -104, -23) for x in xs for s in (-1, 1)], grafit, 'dk')
    sl = X0 + 94.6 * np.arange(21); przytnij = lambda x, r: (max(X0, x - r), min(X1, x + r))      # słupy między zasobnikami; skrajne dzielą się na dwa przęsła
    pudla([(*przytnij(x, 6), 1978, 2010, -104, -18) for x in sl], tytan, 'dgk'); rura([(X0, 1981, -58), (X1, 1981, -58)], 3.2, mosiadz, 6)
    pudla([(*przytnij(x, 1.6), 1974, 1977.5, -100, -6) for x in sl], perla, 'k')
    # ściana od kosmosu: płyty balkonowe co pięć pięter, żebra przechodzące w brzuch, magistrale w pachwinie
    pudla([(X0, X1, 2864, 2867.4, z0 + k * 17.5 - .8, z0 + k * 17.5 + .8) for z0, _ in LOGGIE for k in range(1, 6)], popiel, 'pto')
    for _, z1 in LOGGIE[1:]: szpaler(-930, 930, 2876.5, z1 + 14, np.random.default_rng(int(z1) + 400), 62, (6.5, 8.5), (9, 15), .9)
    pudla([(X0, X1, 2872.5, 2875, z1 + 1.2, z1 + 3.4) for _, z1 in LOGGIE], cieple, 'pto')
    x8 = X0 + 118.25 + 236.5 * np.arange(8)
    zebra([(2014, -606), (2152, -799), (2262, -847), (2400, -855), (2542, -809), (2668, -720), (2772, -596), (2844, -452), (2872, -312), (2872, 60)], x8, 22, -14, popiel, konce=True)
    pudla([(x - 2, x + 2, 2864, 2868.5, z0, z1) for z0, z1 in LOGGIE for x in X0 + 118.25 * np.arange(1, 16) if np.abs(x8 - x).min() > 20], perla, 'dgo')
    rura([(X0, 2720, -676), (X1, 2720, -676)], 15, mosiadz, 8); rura([(X0, 2668, -724), (X1, 2668, -724)], 10, stal, 6)
    porecz([(X1, 2882), (X0, 2882)], 74); pudla([(X0, X1, 2875.4, 2876, 66, 69)], polmrok, 'ptgdk')


# ── Aleja pod szkłem ──
def aleja(rng):
    """Park na krawędzi miasta: dwa pasy drzew, bruk z latarniami pośrodku, sklepienie na mosiężnych żebrach. Ciągła na całym odcinku."""
    y, r = AL_Y, AL_R
    for a, b in ((y - r + 5, y - 20), (y + 20, y + r - 5)): kwad((X0, a, POKLAD + 1), (X1, a, POKLAD + 1), (X1, b, POKLAD + 1), (X0, b, POKLAD + 1), ziemia)
    kwad((X0, y - 20, POKLAD + 1.2), (X1, y - 20, POKLAD + 1.2), (X1, y + 20, POKLAD + 1.2), (X0, y + 20, POKLAD + 1.2), bruk)
    pudla([(X0, X1, y + s * 20 - .9, y + s * 20 + .9, POKLAD + 1, POKLAD + 2.8) for s in (-1, 1)], polmrok, 'dpt')
    gaj(-930, 930, y - r + 6, y - 20, POKLAD + 1, rng, 26, (26, 46), grunt=None, rzedy=2, mix='aleja'); gaj(-930, 930, y + 20, y + r - 6, POKLAD + 1, rng, 26, (32, 62), grunt=None, rzedy=2, mix='park')
    kioski(-930, 930, y - 13, y + 13, POKLAD + 1.2, rng, 9)
    p = ostroluk(y, AL_Z, r, AL_H, 10); xs = X0 + 94.6 * (np.arange(20) + .5); gl = xs[2::5]
    zebra(p, [x for i, x in enumerate(xs) if i % 5 != 2], 3.6, 3.2, mosiadz); zebra(p, gl, 14, 8, porcelana, False, True); szprosy(p, X0 + 94.6 * np.arange(1, 20), 1.8, 1.2, satyna, 'dalej')
    pudla([(X0, X1, q[0] - 1.1, q[0] + 1.1, q[1] - .5, q[1] + 1.8) for q in p[2:9:2]], mosiadz, 'pt')
    szyby_luku(p, np.concatenate([[X0], xs, [X1]]), (y, AL_Z))
    pudla([(X0, X1, y + r - 2, y + r + 14, POKLAD - 1, 84)], perla, 'dpt'); pudla([(X0, X1, y + r + 14, y + r + 14.8, 74, 77)], listwa, 'dptgo')
    pudla([(X0, X1, y - 3, y + 3, AL_Z + AL_H - 5.4, AL_Z + AL_H - 3.6)], listwa, 'pt')                     # światło wnętrza pod kalenicą


# ── Wręgi ──
def _spod(pas, ys, wglab): return [(y, szyny.brzeg(pas, y)[0] + wglab) for y in ys]


def _kosc(x, C, gr, sz, barwa, kat=22):
    """Belka o zmiennym przekroju w płaszczyźnie poprzecznej: C — oś (y, z), gr — wysokość, sz — szerokość wzdłuż toru.
    Które pole przekroju jest bokiem, oknami, wierzchem i spodem: stałe pod funkcją."""
    n = len(C); P = np.concatenate([np.full((n, 1), x), C], 1); T, U, N = R.osie(P); N = N if N[n // 2][2] > 0 else -N
    u = np.array((-.5, -.5, -.5, -.30, .30, .5, .5, .5, .30, -.30)); v = np.array((-.34, -.10, .34, .5, .5, .34, -.10, -.34, -.5, -.5))
    R.loft(P, U, N, lambda i: np.stack([u * sz[i], v * gr[i]], 1), barwa, kat=kat)


BOK, OKNA_BOKU, WIERZCH = (0, 6), (1, 5), (2, 3, 4)      # pola przekroju `_kosc`


def slup(x, a, b, g0, g1, s0, s1, m, konce=(False, False)):
    """Podpora między belką a klingą: rozszerza się ku stopie pod klingą. a, b — (y, z) dołu i góry; `konce` — denka tam, gdzie nie toną w bryle."""
    t = np.array((0, .22, .5, .78, 1)); C = np.array(a, float) + np.outer(t, np.subtract(b, a)); P = np.concatenate([np.full((5, 1), x), C], 1); T, U, N = R.osie(P); gr = R.wart((0, .45, 1), (g0, g0 * .62, g1), t); sz = R.wart((0, .45, 1), (s0, s0 * .7, s1), t)
    k = np.array(((-.5, -.3), (-.5, .3), (-.3, .5), (.3, .5), (.5, .3), (.5, -.3), (.3, -.5), (-.3, -.5))); R.loft(P, U, N, lambda i: k * (sz[i], gr[i]), lambda i, j: K(m) if j in (0, 1, 3, 4, 5, 7) else K(perla), kat=30, konce=konce)


OS_WREGI = R.krzywa([(2150, -740), (1920, -672), (1660, -634), (1400, -644), (1120, -696), (820, -774), (540, -856), (300, -892), (90, -846), (-120, -764), (-330, -696), (-620, -640), (-960, -592), (-1240, -506), (-1420, -420), (-1568, -346)], 36)
def z_wregi(y): return float(np.interp(-y, -OS_WREGI[:, 0], OS_WREGI[:, 1]))     # wysokość osi belki w odległości y


def wregi():
    """Kołyska toru. Jedna belka jak kość: gruba wyrasta z brzucha kręgosłupa, podpiera pas zewnętrzny i szynę oporową, obejmuje od
    dołu klingę główną, a od planety zwęża się do ostrza pod pasem wewnętrznym. Stopy wchodzą w klingi na 8–11 m."""
    C = OS_WREGI; q = -C[:, 0]
    gr = R.wart((-2150, -1900, -1640, -1400, -1100, -800, -540, -300, 0, 220, 460, 760, 1000, 1240, 1440, 1564), (190, 124, 88, 72, 68, 78, 92, 98, 92, 66, 44, 32, 24, 14, 9, 10), q); sz = R.wart((-2150, -1640, -800, -300, 220, 620, 1000, 1240, 1480, 1564), (74, 52, 44, 48, 34, 24, 17, 13, 13, 34), q)
    def barwa(i, j):
        y = C[i][0]
        if j in WIERZCH: return K(popiel, 1.3 if y > -500 else 1.0 if y > -1000 else .6)      # ciemniej niż klingi i od planety coraz cieniej: w pędzie smuga wręg nie robi dywanu ani nie rozjaśnia globu
        return K(tytan, 1.3) if j in BOK + OKNA_BOKU else K(satyna, .55) if j == 8 else K(grafit)
    luk = lambda y: np.interp(-y, q, C[:, 1]); kol = _spod('glowna', np.linspace(-96, 506, 17), 10); kd = [(y, luk(y)) for y in np.linspace(520, -110, 12)]
    for x in WREGI:
        _kosc(x, C, gr, sz, barwa); tarcza(kol + kd, [], x - 15, x + 15, tytan, perla)       # kołyska pod klingą główną
        for s in (-1, 1): p = np.array([(y, z + 9) for y, z in kd[1:-1]][::-1]); g = x + s * 15.6; czw([[(g, *a), (g, *b), (g, *(b + (0, 2.4))), (g, *(a + (0, 2.4)))][::-s] for a, b in zip(p, p[1:])], polmrok)
        slup(x, (1500, luk(1500) + 14), (1604, szyny.brzeg('zewnetrzna', 1604)[0] + 9), 62, 128, 40, 84, tytan); slup(x, (1790, luk(1790) + 30), (1884, szyny.brzeg('zewnetrzna', 1884)[0] + 9), 84, 120, 48, 92, tytan)
        # galeria załogi w belce: ciemny pas za łukiem belki, w nim równy szereg okien (od kosmosu dwa pokłady), nad nim i pod nim jasne listwy
        for s in (-1, 1):
            for y0, y1, dol, gora, poklady in ((572, 878, -10.5, 8.5, ((.9, 6.2), (-8.2, -2.9))), (1046, 1430, -10.5, 8.5, ((.9, 6.2), (-8.2, -2.9))), (-886, -462, -4.6, 4.6, ((-2.6, 2.7),))):
                def pas(ya, yb, h0, h1, d): q = [(x + s * (float(np.interp(-y_, q_, sz)) / 2 + d), y_, float(luk(y_)) + h) for y_, h in ((ya, h0), (yb, h0), (yb, h1), (ya, h1))]; return q[::s]
                q_ = q; ys = np.linspace(y0, y1, round((y1 - y0) / 130) + 1); n = round((y1 - y0) / 18.3); r = np.linspace(y0, y1, n + 1)
                czw([pas(a, b, dol, gora, .7) for a, b in zip(ys, ys[1:])], grafit); czw([pas(a, b, h, h + 1.8, 2.0) for a, b in zip(ys, ys[1:]) for h in (gora, dol - 1.8)], popiel)
                czw([pas(a + 2.2, b - 2.2, *h, 1.3) for h in poklady[:1 if s > 0 else 2] for a, b in zip(r, r[1:])], cieple)
        for y0, y1 in ((902, 944), (1038, 996)): slup(x, (y0, luk(y0) + 22), (y1, -586), 20, 26, 26, 40, perla, (False, True))      # widełki pod zieloną aleją


# ── Zielona aleja między pasami ──
def zielona_aleja(rng):
    """Smukła łódź z ogrodem w środku prześwitu, oparta na wręgach; po obu stronach zostaje niebo. Pod spodem cięgno rozpięte między wręgami."""
    y, r, z = ZA_Y, ZA_R, ZA_Z; A = lambda m, n, s: arkusze(m, n, s, .06)
    ciag([(y - r - 8, z + 8), (y - r - 3, z + 13), (y - r + 1, z + 13), (y - r + 1, z), (y + r - 1, z), (y + r - 1, z + 13), (y + r + 3, z + 13), (y + r + 8, z + 8), (y + r + 5, z - 8), (y + r - 8, z - 34), (y + 14, z - 56), (y - 14, z - 56), (y - r + 8, z - 34), (y - r - 5, z - 8)],
         [porcelana, porcelana, perla, ziemia, perla, porcelana, porcelana, A(porcelana, 16, 51), A(satyna, 16, 52), A(tytan, 10, 53), tytan, A(tytan, 10, 54), A(satyna, 16, 55), A(porcelana, 16, 56)])
    pudla([(X0, X1, y + s * (r + 6.2) - .7, y + s * (r + 6.2) + .7, z - 6.4, z - 4.4) for s in (-1, 1)], polmrok, 'pt')
    x = np.arange(-920, 930, 25.0); n = len(x)
    for s in (-1, 1): drzewa(x + rng.uniform(-8, 8, n) + 5.7 * s, y + s * 20 + rng.uniform(-6, 6, n), z - 1, rng.uniform(10, 18.5, n), rng.uniform(18, 44, n), rng, 'gesta', None, .06, 'aleja')
    p = ostroluk(y, z + 12, r, 52, 8, 1.1); xs = X0 + 94.6 * (np.arange(20) + .5); zebra(p, [q for i, q in enumerate(xs) if i % 5 != 2], 3.4, 2.8, mosiadz); zebra(p, xs[2::5], 10, 5.5, porcelana, False, True)
    pudla([(X0, X1, y - 1.4, y + 1.4, z + 63, z + 66)], mosiadz, 'pt'); szyby_luku(p, np.concatenate([[X0], xs, [X1]]), (y, z)); pudla([(X0, X1, y - .8, y + .8, z + .4, z + 2)], listwa, 'dpt')
    for a, b in ((-452, 452), (494, 946), (-946, -494)):                      # cięgno pod łodzią (parabola między wręgami, na styku przęseł najniższy punkt)
        q = np.linspace(a, b, 13 if a < -400 and b > 400 else 8); u = q / 452 if a > -460 and b < 460 else (946 - np.abs(q)) / 452; rura(np.stack([q, np.full(len(q), y), z - 60 - 58 * (1 - u ** 2)], 1), 2.6, mosiadz, 4)
        for k in q[1:-1:2]: h = 58 * (1 - (k / 452 if abs(k) < 460 else (946 - abs(k)) / 452) ** 2); rura([(k, y, z - 55), (k, y, z - 60 - h)], 1.8, perla, 4)


# ── Od planety ──
def kladka():
    """Jedna lekka belka obsługi między pasami od planety: pomost z poręczą i rurociąg pod spodem."""
    y, z = -960.0, -588.0
    ciag([(y - 15, z + 12), (y - 13, z + 15), (y + 13, z + 15), (y + 15, z + 12), (y + 9, z), (y - 9, z)], [perla, lupek, perla, perla, tytan, perla]); rura([(X0, y, z - 7), (X1, y, z - 7)], 5.5, mosiadz, 6)
    porecz([(X0, y - 14), (X1, y - 14)], z + 15); pudla([(X0, X1, y + 13.4, y + 14, z + 12.5, z + 14.5)], polmrok, 'ptd')


def belweder(x, rng):
    """Kopuła widokowa od planety: taras pod szkłem na ramieniu, które wychodzi spod klingi wewnętrznej. Leży poniżej osi pasa, więc nie zasłania globu.
    Wisi pod nowym małym pasem od planety (Y −2200, spód szyny ok. −360), dlatego ramię schodzi stromo."""
    y, z, r = -2004.0, -560.0, 100.0
    obrotowa(x, y, [(z - 118, 0, tytan), (z - 114, 14, tytan), (z - 84, 34, tytan), (z - 40, 78, perla), (z - 26, 92, porcelana), (z - 12, r + 7, porcelana), (z, r + 8, porcelana), (z + 2, r + 5, lupek), (z + 2, 0, None)], 32)
    obrotowa(x, y, [(z - 24.4, 95, cieple), (z - 19, 100.5, None)], 32); obrotowa(x, y, [(z - 66, 51, szyby), (z - 52, 67, None)], 32)
    a = np.arange(13) * 2 * pi / 13; drzewa(x + 78 * np.cos(a), y + 78 * np.sin(a), z + 1, rng.uniform(12, 17, 13), rng.uniform(18, 32, 13), rng, 'gesta', None, .08, 'palmiarnia'); a = np.arange(7) * 2 * pi / 7; drzewa(x + 45 * np.cos(a), y + 45 * np.sin(a), z + 1, 14, rng.uniform(28, 42, 7), rng, 'gesta', mix='palma')
    walec(x, y, z + 1, z + 5, 30, satyna, 20); walec(x, y, z + 5, z + 22.5, 17, szyby, 14); walec(x, y, z + 22.5, z + 26, 21, porcelana, 16)
    kopula_szklana(x, y, z + 2, r, 76, 15, 5, 4); walec(x, y, z + 76, z + 84, 9, porcelana, 12, 5)
    C = R.krzywa([(-1540, -350), (-1640, -500), (-1780, -640), (-1920, -672), (-2010, -660)], 14); P = np.concatenate([np.full((15, 1), x), C], 1); T, U, N = R.osie(P); t = np.linspace(0, 1, 15); gr = R.wart((0, .3, 1), (22, 40, 34), t); sz = R.wart((0, .25, 1), (74, 40, 34), t)
    u, v = np.array((-.5, -.5, -.3, .3, .5, .5, .3, -.3)), np.array((-.3, .3, .5, .5, .3, -.3, -.5, -.5)); R.loft(P, U, N, lambda i: np.stack([u * sz[i], v * gr[i]], 1), lambda i, j: K(popiel, .9) if j in (0, 4) else K(perla), kat=24)


def kopula_szklana(x, y, z, r, h, zeber, pasy, gr=5.0, szprosy=True):
    """Kopuła: szyby między południkami, co trzeci południk porcelanowy, pierścienie z mosiądzu."""
    k = [i * pi / 2 / pasy for i in range(pasy)]; W = [(z + h * sin(a), r * cos(a)) for a in k] + [(z + h * .985, r * .13)]; a = np.arange(zeber) * 2 * pi / zeber; b = np.roll(a, -1); Q = []
    for (za, ra), (zb, rb) in zip(W, W[1:]): Q += [[(x + ra * cos(p), y + ra * sin(p), za), (x + ra * cos(q), y + ra * sin(q), za), (x + rb * cos(q), y + rb * sin(q), zb), (x + rb * cos(p), y + rb * sin(p), zb)] for p, q in zip(a, b)]
    czw(Q, w.szyba); luk = R.krzywa([(q[1], q[0]) for q in W], 7)
    for i, p in enumerate(a):
        gl = i % 3 == 0
        with zmien(lambda P, p=p: np.stack([x + P[:, 1] * cos(p) + P[:, 0] * sin(p), y + P[:, 1] * sin(p) - P[:, 0] * cos(p), P[:, 2]], 1)): zebra(luk[::-1], [0], gr * (1.9 if gl else .75), gr * (1.3 if gl else .7), porcelana if gl else mosiadz, False, gl)
    if szprosy:
        for zz, rr in W[1:-1:2]: obrotowa(x, y, [(zz + gr * .15, rr - gr * .3, mosiadz), (zz - gr * .1, rr + gr * .5, mosiadz), (zz + gr * .5, rr + gr * .35, mosiadz), (zz + gr * .15, rr - gr * .3, None)], zeber)


def podstawa(rng):
    kregoslup(); aleja(rng); wregi(); zielona_aleja(rng); kladka()


def zamkniecie():
    """Koniec Grzbietu przy kotwicy (X = +946): czoła kręgosłupa, alei, łodzi i kładki domknięte płytami cofniętymi o kilka metrów,
    a przed nimi, jeszcze w obrębie przęsła, gzymsy, okna i brama ulicy."""
    x = X1 - 6.0; k = X1 - .2; ciag([q[:2] for q in profil_kregoslupa()], porcelana, x - 8, x, porcelana)
    for a, b in LOGGIE:                                                      # ta sama wysokość pięter co na ścianie od kosmosu
        d = 2838 if a > -200 else 2806; tasma([(x + .8, 2150), (x + .8, d)], a, [(x + .8, 2150), (x + .8, d)], b, szyby, False, 1.0); pudla([(x, k, 2132, d + 12, b, b + 9), (x, k, 2132, d + 12, a - 6, a)], porcelana, 't'); pudla([(x, k - 2, y - 2, y + 2, a, b) for y in np.arange(2150, d + 1, (d - 2150) / 12)], perla, 'tdg')
    for q in (ostroluk(AL_Y, AL_Z, AL_R, AL_H, 10), ostroluk(ZA_Y, ZA_Z + 12, ZA_R, 52, 8, 1.1)):
        zebra(q, [k - 8], 15, 9, porcelana, True); czw([[(x, *a), (x, *b), (x, b[0], q[0][1]), (x, a[0], q[0][1])] for a, b in zip(q, q[1:])], w.szyba)
        for i in range(2, len(q) - 1, 2): rura([(x, q[i][0], q[0][1]), (x, *q[i])], 1.8, mosiadz, 4)
    y, r, z = ZA_Y, ZA_R, ZA_Z; ciag([(y - r - 8, z + 8), (y - r - 3, z + 13), (y + r + 3, z + 13), (y + r + 8, z + 8), (y + r + 5, z - 8), (y + r - 8, z - 34), (y + 14, z - 56), (y - 14, z - 56), (y - r + 8, z - 34), (y - r - 5, z - 8)], porcelana, x - 8, x, porcelana)
    pudla([(x - 12, k, y - 7, y + 7, z - 124, z - 50)], perla)                 # wieszak, w którym kończy się cięgno spod łodzi
    y, z = -960.0, -588.0; ciag([(y - 15, z + 12), (y - 13, z + 15), (y + 13, z + 15), (y + 15, z + 12), (y + 9, z - 13), (y - 9, z - 13)], porcelana, x - 8, x, porcelana)
    pudla([(x - 6, k, 2176, 2860, 87, 98)], porcelana); pudla([(x - 6, k, a, b, POKLAD, 87) for a, b in ((2176, 2200), (2506, 2530), (2836, 2860))], perla); pudla([(x - 3, k - 2, 2202, 2834, 84, 87)], listwa, 'g')
    return R.czesc('Grzbiet · zamknięcie przy kotwicy', 'przeslo')
