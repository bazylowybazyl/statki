# ROBOTY MIASTA — PROPOZYCJE do wyboru (proste bryły): cztery humanoidalne i cztery ciężkie na kołach. Każda w gotowych pozach
# (stoi, idzie, niesie; pusty, z ładunkiem), bez ruchu. Po wyborze użytkownika zostaje wybrana para, reszta znika razem z tym plikiem.
import numpy as np
from zestaw import (A, LUSTRO, POZY, PI, Powloka, Siatka, X, Y, Z, dlon, golen, katy_obrysu, kula, lapa, norm, obrecz, obrot, obrys, opaska, plyta, przedramie, przegub, ramie,
                    skrzynka, stopa, udo, zloz)
from czesci import kolo, owal

SW = 'znak'                                                                        # stałe błękitne światło: znak robota
# przekrój obręczy barkowej: jasna skorupa ze złotą kreską, na wierzchu pas światła, w środku grafit
OBRECZ = [(.032, -.055), (.049, -.040), (.0545, -.010), (.0545, -.002), (.051, .026), (.036, .049), (.014, .057), (-.014, .055), (-.030, .042), (-.036, .015), (-.036, -.042), (-.024, -.055)]
OBRECZ_M = ['ceramika', 'ceramika', 'zloto', 'ceramika', 'ceramika', 'ceramika', 'ekran', 'grafit', 'grafit', 'grafit', 'grafit', 'grafit']
OBRECZ_S = [0, 0, 0, 0, 0, 0, SW, 0, 0, 0, 0, 0]
OBRECZ_T = [0, 0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 0]


def pierscien(sk, c, rx, ry, s=1.0, n=56): obrecz(sk, c, rx, ry, np.array(OBRECZ) * s, OBRECZ_M, OBRECZ_S, OBRECZ_T, n)


def miednica(sk, g=1.0):
    sk.walec((0, 0, -.02 * g), .060 * g, .16 * g, [18, 10, 6][sk.lod], 'grafit')
    Powloka([(-.075 * g, .16 * g, .13 * g), (-.035 * g, .255 * g, .172 * g), (.025 * g, .270 * g, .182 * g), (.055 * g, .235 * g, .160 * g)], 3, (.018 * g, .016 * g)).rysuj(sk, 'ceramika', 28)


# ── humanoidalne ──

def a_tulow(sk):
    sk.walec((0, 0, .05), .090, .17, [24, 12, 8][sk.lod], 'grafit'); [opaska(sk, z, .099, .015, 'stal') for z in (.105, .140, .175)]
    k = Powloka([(.215, .215, .170), (.29, .305, .218), (.39, .395, .250), (.47, .425, .258), (.525, .405, .240)], 3.0, (.022, .018)).rysuj(sk, 'ceramika', 36)
    k.plat(sk, -27, 27, .300, .462, 'polysk', .004); k.plat(sk, -1.5, 1.5, .325, .437, 'zloto', .007, zaokr=4, n=3, m=4); k.plat(sk, 158, 202, .270, .480, 'grafit', .016, zaokr=5)
    with sk.wstaw((0, 0, .572), obrot(Y, 12)): pierscien(sk, (0, 0, 0), .232, .312, 1.08); Powloka([(-.03, .56, .405), (.012, .540, .385), (.036, .36, .255), (.058, .19, .150), (.080, .125, .115)], 2.1).rysuj(sk, 'grafit', 36, denka=(False, True))


def a_glowa(sk, s=1.0):
    sk.walec((0, 0, -.07 * s), .044 * s, .19 * s, [16, 8, 6][sk.lod], 'grafit'); opaska(sk, .035 * s, .052 * s, .012 * s)
    k = Powloka([(.105 * s, .148 * s, .176 * s), (.155 * s, .180 * s, .208 * s, .004 * s), (.215 * s, .186 * s, .214 * s, .005 * s), (.268 * s, .164 * s, .190 * s)], 2.6, (.026 * s, .042 * s)).rysuj(sk, 'ceramika', 30)
    k.plat(sk, -80, 80, .140 * s, .232 * s, 'polysk', .004 * s); k.plat(sk, -46, 46, .180 * s, .190 * s, 'ekran', .008 * s, SW, 1.0, 0, 14, 2, .004 * s)


W_A = dict(biodro=.94, by=.128, udo=.42, golen=.42, kostka=.095, talia=0, bark=(.0, .392, .562), ramie=.305, przed=.275, szyja=(.004, .540))


def b_tulow(sk):
    k = Powloka([(-.03, .38, .34), (.08, .57, .48), (.25, .690, .560), (.46, .725, .585), (.66, .690, .560), (.80, .560, .470)], 2.35, (.05, .13)).rysuj(sk, 'ceramika', 72)
    k.plat(sk, -68, 68, .595, .755, 'polysk', .009, zaokr=2.6, n=44, m=12)
    for s in (1, -1): k.plat(sk, s * 16 - 3.4, s * 16 + 3.4, .636, .714, 'ekran', .014, SW, 1.0, 2.2, 5, 7, .005)
    m = 65 if sk.lod == 0 else 21; k.po_powierzchni(sk, np.linspace(0, 360, m), np.full(m, .862), .0165, 'ekran', SW, unies=-.003)
    k.po_powierzchni(sk, np.linspace(0, 360, 49 if sk.lod == 0 else 17), np.full(49 if sk.lod == 0 else 17, .180), .006, 'grafit', n=6); k.po_powierzchni(sk, np.linspace(0, 360, 49 if sk.lod == 0 else 17), np.full(49 if sk.lod == 0 else 17, .530), .005, 'zloto', n=6)
    k.plat(sk, 150, 210, .22, .50, 'grafit', .022, zaokr=5)


def b_ramie(sk): kula(sk, (0, .012, 0), .112, 'ceramika', 24); opaska(sk, -.088, .074, .014); ramie(sk, .33, 1.26, kaptur=False)


W_B = dict(biodro=.88, by=.170, udo=.375, golen=.395, kostka=.11, talia=0, bark=(.0, .400, .470), ramie=.33, przed=.30, szyja=(0, 1.0))


def c_tulow(sk):
    l = sk.lod; sk.walec((0, 0, .05), .052, .16, [18, 10, 6][l], 'grafit'); [opaska(sk, z, .060, .012, 'stal') for z in (.10, .135)]
    k = Powloka([(.165, .185, .160), (.25, .265, .200), (.36, .345, .222), (.455, .355, .214), (.505, .320, .190)], 2.9, (.02, .024)).rysuj(sk, 'ceramika', 32); k.plat(sk, -24, 24, .285, .440, 'polysk', .004); k.plat(sk, -2.4, 2.4, .32, .41, 'ekran', .008, SW, 1.0, 4, 3, 4)
    # łuk nośny: płaska obręcz od bioder nad głowę, na grzbiecie pas światła; z tyłu widły
    m = [22, 10, 6][l]; a = np.linspace(0, PI, m + 1); r = .300; tor = np.r_[[(.262, .0), (.284, .10), (.298, .22), (.300, .42)], np.stack([r * np.cos(a), .640 + r * .94 * np.sin(a)], 1), [(-.300, .42), (-.298, .22), (-.284, .10), (-.262, .0)]]; d = norm(np.gradient(tor, axis=0)); nn = np.stack([d[:, 1], -d[:, 0]], 1); t = np.arange([14, 8, 6][l]) * 2 * PI / [14, 8, 6][l] + .2; f = lambda v: np.sign(v) * np.abs(v) ** .5
    def pas(tor, nn, sz, g0, g1, mat, sw=0, ton=0.0): sk.loft([np.stack([-.195 + f(np.cos(t)) * sz / 2, np.full(len(t), p[0]) + q[0] * ((g0 + g1) / 2 + f(np.sin(t)) * (g1 - g0) / 2), np.full(len(t), p[1]) + q[1] * ((g0 + g1) / 2 + f(np.sin(t)) * (g1 - g0) / 2)], 1) for p, q in zip(tor, nn)], mat, 50, sw=sw, ton=ton)
    pas(tor, nn, .185, -.030, .030, 'ceramika'); w = (tor[:, 1] > .30); pas(tor[w], nn[w], .046, .020, .0355, 'ekran', SW, 1.0)
    q = tor[w]; [sk.rura(np.stack([np.full(len(q), x), q[:, 0], q[:, 1]], 1), .0105, [6, 4, 4][l], 'ekran', SW, ton=1.0) for x in (-.1035, -.2865)]
    for zn in (1, -1):
        sk.rura([(-.02, zn * .15, .45), (-.12, zn * .20, .46), (-.19, zn * .275, .46)], .017, 6, 'grafit'); sk.rura([(-.04, zn * .11, .0), (-.12, zn * .18, .03), (-.19, zn * .25, .05)], .017, 6, 'grafit'); sk.pudlo((-.47, zn * .155, .012), (.40, .066, .026), 'stal', .006)
    sk.pudlo((-.275, 0, .11), (.036, .50, .22), 'grafit', .010)


def c_glowa(sk):
    sk.walec((0, 0, -.06), .040, .13, [14, 8, 6][sk.lod], 'grafit'); k = Powloka([(.075, .225, .140, .012), (.115, .255, .168, .014), (.165, .240, .156, .008)], 3.0, (.022, .032)).rysuj(sk, 'ceramika', 30); k.plat(sk, -72, 72, .085, .150, 'polysk', .004); k.plat(sk, -50, 50, .113, .122, 'ekran', .008, SW, 1.0, 0, 14, 2, .004)


W_C = dict(biodro=.93, by=.105, udo=.415, golen=.415, kostka=.095, talia=0, bark=(.0, .232, .462), ramie=.30, przed=.28, szyja=(.02, .535))


def d_tulow(sk):
    sk.walec((0, 0, .02), .060, .13, [18, 10, 6][sk.lod], 'grafit')
    k = Powloka([(.115, .215, .150), (.21, .240, .165), (.33, .320, .200), (.44, .365, .205), (.505, .300, .170)], 2.35, (.03, .035)).rysuj(sk, 'ceramika', 32); k.plat(sk, 90 - 9, 90 + 9, .16, .36, 'grafit', .003); k.plat(sk, -99, -81, .16, .36, 'grafit', .003); k.plat(sk, -9, 9, .395, .425, 'ekran', .005, SW, 1.0, 3, 6, 3, .004)


def d_glowa(sk):
    sk.walec((0, 0, -.05), .036, .13, [14, 8, 6][sk.lod], 'grafit'); k = Powloka([(.070, .100, .125, .008), (.115, .142, .176, .012), (.175, .160, .200, .010), (.235, .152, .190, .004)], 2.15, (.022, .064)).rysuj(sk, 'ceramika', 48)
    m = 41 if sk.lod == 0 else 15; k.po_powierzchni(sk, np.linspace(0, 360, m), np.full(m, .268), .0075, 'ekran', SW, unies=-.001)
    k.plat(sk, -60, 60, .092, .246, 'polysk', .005, zaokr=2.3, n=36, m=18); a = np.linspace(0, 2 * PI, 41 if sk.lod == 0 else 15); f = lambda v: np.sign(v) * np.abs(v) ** (2 / 2.3); k.po_powierzchni(sk, 62 * f(np.cos(a)), .169 + .082 * f(np.sin(a)), .0052, 'ekran', SW, 6, unies=.002)


W_D = dict(biodro=1.0, by=.092, udo=.455, golen=.455, kostka=.085, talia=0, bark=(-.005, .212, .478), ramie=.31, przed=.28, szyja=(.0, .535))


def czlowiek(nazwa, poza, lod):
    """Humanoidalny robot w pozie."""
    sk = Siatka(lod); ch = .85 if poza == 'niesie' and nazwa != 'nosiciel' else .15; K = dict(POZY[poza])
    if nazwa == 'pierscien': W = W_A; B = dict(miednica=lambda s: miednica(s, 1.14), tulow=a_tulow, glowa=a_glowa, ramie=lambda s: ramie(s, .305, 1.02), przed=lambda s: przedramie(s, .275, 1.10, swiatlo=True), dlon=lambda s: dlon(s, 1.08, ch), udo=lambda s: udo(s, .42, 1.06), golen=lambda s: golen(s, .42, 1.06), stopa=lambda s: stopa(s, .095, 1.0, dl=.30, szer=.128))
    if nazwa == 'kapsula':
        W = W_B; B = dict(miednica=lambda s: None, tulow=b_tulow, ramie=b_ramie, przed=lambda s: przedramie(s, .30, 1.42), dlon=lambda s: dlon(s, 1.28, ch), udo=lambda s: udo(s, .375, 1.30), golen=lambda s: golen(s, .395, 1.36), stopa=lambda s: stopa(s, .11, 1.05, dl=.32, szer=.158))
        for r in ('rekaL', 'rekaP'): K[r] = (K[r][0], K[r][1] + 6, K[r][2], K[r][3])
    if nazwa == 'nosiciel':
        W = W_C; B = dict(miednica=lambda s: miednica(s, .94), tulow=c_tulow, glowa=c_glowa, ramie=lambda s: ramie(s, .30, .92), przed=lambda s: przedramie(s, .28, .95), dlon=lambda s: dlon(s, 1.0, ch), udo=lambda s: udo(s, .415, .94), golen=lambda s: golen(s, .415, .95), stopa=lambda s: stopa(s, .095, .97))
        if poza == 'niesie': K.update({k: v for k, v in POZY['idzie'].items()}); K['pochyl'] = 10; K['glowa'] = (-8, -2)
    if nazwa == 'smukly': W = W_D; B = dict(miednica=lambda s: miednica(s, .90), tulow=d_tulow, glowa=d_glowa, ramie=lambda s: ramie(s, .31, .84), przed=lambda s: przedramie(s, .28, .84), dlon=lambda s: dlon(s, .92, ch), udo=lambda s: udo(s, .455, .88), golen=lambda s: golen(s, .455, .88), stopa=lambda s: stopa(s, .085, .92))
    k = dict(pierscien=1.05, kapsula=1.02, nosiciel=.97, smukly=1.045)[nazwa]; sk._T.append((np.eye(3) * k, np.zeros(3)))                      # wzrost ok. 1,9 m
    R = zloz(sk, W, K, B)
    if poza == 'spawa':
        p, Q = R['dlonP']; g = p + Q @ A(.035, 0, -.115); k2 = A(.86, -.02, .80); o = norm(k2 - g); sk.rura([g - o * .05, g + o * .10, g + o * .16], [.020, .018, .010], [10, 6, 4][lod], 'grafit'); sk.rura([g + o * .16, k2 - o * .012], .005, 5, 'zloto'); kula(sk, k2, .020, 'ekran', 10, 'luk', 1.0)
        sk.pudlo((.86, .05, .70), (.16, 1.30, .17), 'stal', .012); sk.pudlo((.86, .05, .80), (.24, 1.34, .022), 'stal', .006); sk.pudlo((.86, .05, .61), (.24, 1.34, .022), 'stal', .006)
        for y in (-.42, .52): sk.pudlo((.86, y, .30), (.10, .07, .60), 'grafit', .01); sk.pudlo((.86, y, .02), (.44, .10, .04), 'grafit', .01)
    if poza == 'niesie':
        if nazwa == 'nosiciel': p, Q = R['tulow']; skrzynka(sk, p + Q @ A(-.475, 0, .265), (.36, .52, .46), Q)
        else: a, b = R['dlonL'][0], R['dlonP'][0]; skrzynka(sk, (a + b) / 2 + A(.075, 0, .165), (.36, .52, .30))
    return sk


# ── ciężkie na kołach (ok. 4 × 2,2 m) ──

def reka(sk, p, bok, a, b, zg, wn, L1, L2, g, d=0, chwyt=.35, koniec=None):
    """Ramię maszyny od barku `p`: kąty jak u humanoidalnych, łokieć może iść w górę (zgięcie ujemne)."""
    Q = obrot(X, bok * b) @ obrot(Y, -a); O = np.eye(3) if bok > 0 else LUSTRO
    with sk.wstaw(p, Q @ O): przegub(sk, .072 * g, .13 * g); ramie(sk, L1, g, kaptur=False)
    q = A(*p) + Q @ A(0, 0, -L1); Q = Q @ obrot(Z, -bok * wn) @ obrot(Y, -zg)
    with sk.wstaw(q, Q @ O): przedramie(sk, L2, g)
    q = q + Q @ A(0, 0, -L2)
    with sk.wstaw(q, Q @ obrot(Y, -d) @ O): (koniec or (lambda k: dlon(k, g * 1.12, chwyt)))(sk)
    return q, Q


def chwytak(sk, g=1.0):
    """Chwytak do skał: piasta i trzy szerokie, tępe palce."""
    sk.walec((0, 0, -.075 * g), .060 * g, .085 * g, [20, 10, 6][sk.lod], 'grafit', faza=.008 * g); opaska(sk, -.030 * g, .063 * g, .012 * g)
    for i in range(3):
        with sk.wstaw(R=obrot(Z, 60 + 120 * i)):
            p = [(.045, 0, -.055), (.110, 0, -.085), (.138, 0, -.150), (.128, 0, -.215), (.092, 0, -.255)]; sk.rura(np.array(p) * g, np.array([.024, .028, .029, .028, .020]) * g, [10, 5, 4][sk.lod], 'ceramika', splaszcz=1.9)
            if sk.lod == 0: przegub(sk, .020 * g, .062 * g, 'grafit', (.105 * g, 0, -.085 * g))


def kontener(sk, c, w, mat='ceramika', ramka='grafit'):
    sk.pudlo(c, w, mat, .03); a, b, h = A(*w) / 2
    if sk.lod == 2: return
    sk.naklejka = True                                                             # rama nie rzuca cienia na wielkie ściany
    for x in (-1, 1):
        for y in (-1, 1): sk.pudlo(A(*c) + A(x * (a - .045), y * (b - .045), 0), (.10, .10, 2 * h + .014), ramka, .012)
    for z in (-1, 1): sk.pudlo(A(*c) + A(0, 0, z * (h - .045)), (2 * a + .012, 2 * b + .012, .06), ramka, .012)
    sk.naklejka = False
    for y in (-1, 1): sk.pudlo(A(*c) + A(0, y * (b + .002), h * .30), (2 * a - .22, .010, .05), 'zloto', 0, bez='zZ')


def linia(sk, c, rx, ry, r, wyk=7.0, mat='ekran', sw=SW, n=64):
    """Świecąca linia po obrysie platformy."""
    n = [n, 28, 16][sk.lod]; B, e = obrys(rx, ry, katy_obrysu(rx, ry, n, wyk), wyk); sk.rura(np.concatenate([B, np.zeros((n + 1, 1))], 1) + A(*c), r, [6, 4, 4][sk.lod], mat, sw, zamknij=True, ton=1.0)


def kola(sk, X_, y, R, szer, styl='ciezkie', felga='ceramika', skretne=(0,)):
    for i, x in enumerate(X_):
        for b in (1, -1):
            n = f'k{i}{"L" if b > 0 else "P"}'; kolo(sk, n, (x, b * y, R), R, szer, przod=i in skretne, styl=styl, felga=felga); sk.czesc(n); w = szer / 2; rf = R * .74
            with sk.wstaw((x, b * y, R), None if b > 0 else LUSTRO): sk.obrotowa([(rf * .93, w - .010), (rf * .90, w + .014), (rf * .60, w + .030), (rf * .42, w + .034), (rf * .40, w + .020)], [36, 14, 8][sk.lod], 'ceramika', 'y', kat=50)
            sk.czesc()


def h_pierscien(lod, pelny):
    """Dwoje ramion na obrotowej obręczy z przodu, z tyłu platforma."""
    sk = Siatka(lod); l = lod; kola(sk, (1.34, 0, -1.34), .885, .44, .36)
    plyta(sk, (0, 0, 0), 1.72, .66, [(.40, .10), (.46, 0), (.88, 0), (.94, .05)], 'grafit', 6); plyta(sk, (0, 0, 0), 1.99, 1.09, [(.925, .06), (.945, .012), (.975, 0), (1.075, 0), (1.105, .022), (1.112, .05)], 'ceramika', 8, 56); linia(sk, (0, 0, .985), 1.992, 1.092, .010, 8)
    sk.pudlo((-.80, 0, 1.118), (2.16, 1.90, .030), 'grafit', .008)
    if l < 2:
        for x in np.linspace(-1.72, .12, 8): sk.pudlo((x, 0, 1.136), (.03, 1.78, .012), 'stal', .003)
        for x in (-1.78, -.80, .18):
            for y in (-1, 1): sk.pudlo((x, y * .985, 1.135), (.12, .05, .035), 'zloto', .008)
    # tors jak u Pierścienia, 1,6 raza większy, na obrotnicy z przodu platformy
    x0, z0, k = 1.46, .98, 1.62; z0 = 1.10; sk.obrotowa([(.50, z0), (.50, z0 + .05), (.42, z0 + .08), (.27, z0 + .13), (.215, z0 + .18), (.215, z0 + .32)], [40, 18, 10][l], ['grafit', 'zloto', 'grafit', 'grafit', 'grafit'], c=(x0, 0, 0)); [opaska(sk, z0 + z, .232, .022, 'stal', (x0, 0)) for z in (.19, .24)]
    z0 -= .13
    with sk.wstaw((x0, 0, z0), np.eye(3) * k): a_tulow(sk)
    with sk.wstaw((x0 + .01, 0, z0 + .540 * k)): a_glowa(sk, k)
    r = [reka(sk, (x0, b * .392 * k, z0 + .562 * k), b, *((34, 6, 58, 8) if pelny else (6, 10, 78, 10)), .60, .64, 2.05, -4 if pelny else 14, koniec=lambda q: lapa(q, 2.35, .75 if pelny else .25))[0] for b in (1, -1)]
    if pelny: kontener(sk, (-1.32, 0, 1.70), (1.0, 1.72, 1.12)); kontener(sk, (-.24, 0, 1.55), (.90, 1.72, .82), 'skora'); skrzynka(sk, (r[0] + r[1]) / 2 + A(.16, 0, .29), (.60, .98, .52))
    return sk


def h_platforma(lod, pelny):
    """Niska płyta na ośmiu małych kołach, jeździ w obie strony."""
    sk = Siatka(lod); l = lod; kola(sk, (1.50, .60, -.60, -1.50), .86, .27, .26, skretne=(0, 3)); plyta(sk, (0, 0, 0), 1.80, .66, [(.24, .06), (.28, 0), (.56, 0)], 'grafit', 6)
    plyta(sk, (0, 0, 0), 2.0, 1.09, [(.545, .08), (.570, .015), (.60, 0), (.76, 0), (.80, .03), (.812, .07)], 'ceramika', 6, 56, 'ceramika'); linia(sk, (0, 0, .665), 2.003, 1.093, .017, 6); sk.pudlo((0, 0, .818), (3.20, 1.86, .024), 'grafit', .006)
    if l < 2:
        for x in np.linspace(-1.4, 1.4, 11): sk.pudlo((x, 0, .833), (.03, 1.74, .012), 'stal', .003)
    for x in (1, -1):
        for y in (1, -1):
            c = (x * 1.79, y * .88, .81); sk.obrotowa([(.085, 0), (.085, .10), (.062, .125), (.062, .165), (.078, .175), (.070, .205), (0, .215)], [20, 10, 6][l], ['grafit', 'grafit', 'ekran', 'grafit', 'ceramika', 'ceramika'], c=c, sw=[0, 0, SW, 0, 0, 0], ton=1.0)
    sk.obrotowa([(.17, .80), (.17, .84), (.10, .90), (.075, 1.02), (.070, 1.30)], [24, 12, 8][l], ['grafit', 'zloto', 'ceramika', 'ceramika'], c=(1.72, 0, 0)); pierscien(sk, (1.72, 0, 1.40), .19, .27, 1.0, 48)
    with sk.wstaw((1.72, 0, 1.36)): a_glowa(sk, 1.35)
    if pelny: kontener(sk, (.56, 0, 1.36), (1.36, 1.74, 1.06), 'skora'); kontener(sk, (-.90, 0, 1.36), (1.36, 1.74, 1.06), 'skora')
    return sk


def h_brama(lod, pelny):
    """Brama na czterech nogach z kołami: ładunek wisi w środku."""
    sk = Siatka(lod); l = lod; kola(sk, (1.40, -1.40), .90, .42, .30, skretne=(0, 1))
    for x in (1, -1):
        for y in (1, -1):
            with sk.wstaw((x * 1.40, y * .90, 0)):
                Powloka([(.84, .36, .62), (1.10, .33, .52), (1.50, .28, .42), (1.88, .30, .44)], 3.2, (.06, .02)).rysuj(sk, 'ceramika', 24); sk.pudlo((0, .185, .60), (.18, .034, .48), 'grafit', .012); sk.pudlo((0, -.185, .60), (.18, .034, .48), 'grafit', .012)
                if l < 2: sk.pudlo((x * .222, 0, 1.44), (.016, .040, .50), 'ekran', .004, SW, 1.0)
    pr = [(.115, -.12), (.150, -.08), (.155, .06), (.120, .115), (.045, .130), (-.045, .130), (-.120, .115), (-.155, .06), (-.150, -.08), (-.115, -.12)]; obrecz(sk, (0, 0, 1.99), 1.60, .92, pr, ['ceramika', 'ceramika', 'ceramika', 'ceramika', 'ekran', 'ceramika', 'ceramika', 'ceramika', 'ceramika', 'grafit'], [0, 0, 0, 0, SW, 0, 0, 0, 0, 0], [0, 0, 0, 0, .8, 0, 0, 0, 0, 0], 64, wyk=5)
    for x in (.62, -.62): sk.pudlo((x, 0, 1.97), (.20, 1.70, .16), 'grafit', .03)
    z = 1.80 if not pelny else 1.66; sk.pudlo((0, 0, z), (1.70, .96, .12), 'grafit', .02)
    for x in (.62, -.62):
        for y in (.34, -.34): sk.rura([(x, y, 1.95), (x, y, z)], .024, 6, 'stal')
    for x in (.70, -.70):
        for y in (1, -1): sk.pudlo((x, y * .605, z - .20), (.20, .060, .52), 'grafit', .015); sk.pudlo((x, y * .575, z - .44), (.20, .12, .05), 'zloto', .01); sk.pudlo((x, y * .54, z), (.20, .18, .10), 'grafit', .01)
    with sk.wstaw((1.76, 0, 2.00)): kula(sk, (0, 0, 0), .115, 'polysk', 20); sk.obrotowa([(.120, -.02), (.132, -.02), (.132, .02), (.120, .02)], [24, 12, 8][l], ['grafit', 'ekran', 'grafit'], 'x', sw=[0, SW, 0], ton=1.0)
    if pelny: kontener(sk, (0, 0, 1.10), (2.10, 1.10, .96), 'skora')
    return sk


def h_wanna(lod, pelny):
    """Górniczy: cztery wielkie koła, otwarta skrzynia, jedno ramię z chwytakiem."""
    sk = Siatka(lod); l = lod; kola(sk, (1.20, -1.24), .86, .60, .44); plyta(sk, (0, 0, 0), 1.70, .55, [(.46, .08), (.54, 0), (.98, 0), (1.04, .06)], 'grafit', 5)
    # skrzynia: zewnątrz jasna, w środku ciemna, złoty brzeg
    r = lambda z, a, b, x=-.72: np.concatenate([obrys(a, b, katy_obrysu(a, b, [40, 20, 12][l], 6)[:-1], 6)[0] + A(x, 0), np.full(([40, 20, 12][l], 1), z)], 1); wn = [r(1.80, 1.19, 1.01), r(1.12, .86, .62)]
    sk.loft([r(.98, .78, .52), r(1.06, .88, .64), r(1.76, 1.25, 1.06), r(1.80, 1.265, 1.075)], 'ceramika', 40, (True, False)); od = sk.znak(); sk.loft(wn[::-1], 'czern', 40, (True, False)); sk.P[od:] = [p[:, ::-1] for p in sk.P[od:]]; sk.N[od:] = [-n[:, ::-1] for n in sk.N[od:]]; sk.T[od:] = [t[:, ::-1] for t in sk.T[od:]]
    a, b = r(1.80, 1.265, 1.075), wn[0]; sk.kw(np.stack([a, np.roll(a, -1, 0), np.roll(b, -1, 0), b], 1), 'zloto', A(0, 0, 1)); linia(sk, (-.72, 0, 1.715), 1.242, 1.052, .026, 6)
    if pelny:
        g = np.random.default_rng(7); sk.loft([r(1.55, 1.05, .86), r(1.80, 1.12, .92), r(1.96, .80, .62), r(2.05, .34, .28)], 'tapicerka', 30, (False, True))
        for i in range([70, 26, 8][l]):
            x, y = g.uniform(-1, 1, 2); q = max(abs(x), abs(y)); s = g.uniform(.09, .20) * (1.2 if l else 1); c = A(-.72 + x * 1.02, y * .84, 1.80 + .24 * (1 - q ** 1.6)); k = norm(g.normal(size=3)); V = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float) * g.uniform(.65, 1.15, (6, 1)) * s; V = V @ obrot(k, g.uniform(0, 180)).T + c
            sk.tr([[V[a] for a in t] for t in ((0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5))], ['skora', 'grafit', 'tapicerka', 'smuga'][int(g.integers(0, 4))])
    with sk.wstaw((1.18, 0, 0)):
        plyta(sk, (0, 0, 0), .60, .60, [(1.02, .06), (1.06, 0), (1.42, 0), (1.52, .05), (1.56, .13)], 'ceramika', 4, 40); sk.pudlo((.592, 0, 1.24), (.03, .70, .20), 'polysk', .012); sk.pudlo((.610, 0, 1.24), (.010, .46, .022), 'ekran', .004, SW, 1.0)
        sk.obrotowa([(.22, 1.54), (.17, 1.62), (.13, 1.74)], [24, 12, 8][l], 'grafit', c=(-.14, 0, 0)); pierscien(sk, (-.14, 0, 1.80), .33, .40, 1.35, 48)
        with sk.wstaw((-.14, 0, 1.76)): a_glowa(sk, 1.6)
    reka(sk, (1.56, .0, 1.46), 1, *((112, 0, -84, 0) if pelny else (152, 0, -132, 0)), .84, .70, 3.4, -28 if pelny else -20, koniec=lambda q: chwytak(q, 2.6))
    return sk


HUMAN = ['pierscien', 'kapsula', 'nosiciel', 'smukly']; CIEZKIE = dict(dzwigacz=h_pierscien, platforma=h_platforma, brama=h_brama, wanna=h_wanna)
TYTULY = dict(pierscien='Pierścień', kapsula='Kapsuła', nosiciel='Nosiciel', smukly='Smukły', dzwigacz='Dwuręki z obręczą', platforma='Platforma', brama='Brama', wanna='Górniczy')
MODELE, OPIS = {}, {}
for n in HUMAN:
    for p in ('stoi', 'idzie', 'niesie', 'spawa'): MODELE[f'{n}-{p}'] = (lambda lod, n=n, p=p: czlowiek(n, p, lod)); OPIS[f'{n}-{p}'] = dict(tytul=TYTULY[n], rodzaj='chodzacy', kategoria='robot', wzor=n, poza=p, kolej=len(OPIS))
for n, f in CIEZKIE.items():
    for p in ('pusty', 'pelny'): MODELE[f'{n}-{p}'] = (lambda lod, f=f, p=p: f(lod, p == 'pelny')); OPIS[f'{n}-{p}'] = dict(tytul=TYTULY[n], rodzaj='jezdzacy', kategoria='robot-ciezki', wzor=n, poza=p, kolej=len(OPIS))
