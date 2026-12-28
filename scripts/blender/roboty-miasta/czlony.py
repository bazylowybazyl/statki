# ROBOTY MIASTA — CZŁONY: miednica, tułów z obręczą, głowa, ręce i nogi robotów chodzących. Każda funkcja rysuje jedną kość (`Kosc`) w jej układzie:
# początek w stawie, kończyna zwisa w −Z, +X przód, +Y na zewnątrz. Budowa jest zawsze ta sama: ciemny rdzeń z kompozytu, na nim jasne płyty
# grube na `GL`, między płytami szczelina `SZ`, w okienkach siłowniki. Wymiary w metrach gotowego robota.
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama

SZ, RK, GL = .0034, .0019, .0075
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
LUZ = lambda K, *f: list(f) if K.lod == 0 else []                       # szczeliny i drobne wycięcia tylko z bliska


def obw(z0, sk=0.0, w=SZ, sy=0.0):
    """Szczelina w poprzek kończyny na wysokości `z0`, pochylona `sk` ku przodowi."""
    return lambda p: np.abs(p[2] - z0 - sk * p[0] - sy * p[1]) - w / 2


def pas(z0, z1, sk=0.0, m=0.0):
    """Pas kończyny między wysokościami; `m` > 0 zwęża go z obu stron."""
    c, h = (z0 + z1) / 2, abs(z1 - z0) / 2 - m; return lambda p: np.abs(p[2] - c - sk * p[0]) - h


def wzdl(kat, z0=-9, z1=9, w=SZ, c=(0, 0)):
    """Szczelina wzdłuż kończyny po stronie kąta `kat` (0 przód, 90 na zewnątrz)."""
    t = np.radians(kat); a, b = np.cos(t), np.sin(t)
    return lambda p: np.maximum(np.maximum(np.abs((p[1] - c[1]) * a - (p[0] - c[0]) * b) - w / 2, -((p[0] - c[0]) * a + (p[1] - c[1]) * b)), np.maximum(z0 - p[2], p[2] - z1))


def _str(kier):
    i = 0 if kier[0] == 'x' else 1; zn = 1 if kier[1] == '+' else -1; return i, 1 - i, zn


def okno(kier, u, z, a, b, r=.01, m=0.0):
    """Obszar o obrysie zaokrąglonego prostokąta na ścianie `kier` ('x+', 'x-', 'y+', 'y-'); `m` > 0 zmniejsza."""
    i, j, zn = _str(kier); q = prostokat(a - 2 * m, b - 2 * m, max(r - m, .001), (u, z)); return lambda p: np.maximum(q(p[j], p[2]), -zn * p[i])


def klapa(kier, u, z, a, b, r=.01, w=SZ):
    """Szczelina po obrysie klapy na ścianie `kier`."""
    i, j, zn = _str(kier); q = prostokat(a, b, r, (u, z)); return lambda p: np.maximum(np.abs(q(p[j], p[2])) - w / 2, -zn * p[i])


def farba(K, f, tekst, wys, kier, u, z, obr=0.0, mat='farba', gr=.00035, h=.0007):
    """Napis z farby na powierzchni `f`."""
    if K.lod: return
    g, sz = napis(tekst, wys); i, j, zn = _str(kier); lustro = zn if kier[0] == 'x' else -zn; c, s = np.cos(np.radians(obr)), np.sin(np.radians(obr))
    def t(p, wz): o = -1 if wz < 0 and obr else 1; a, b = (p[j] - u) * lustro * wz * o, (p[2] - z) * o; return np.maximum(g(a * c + b * s, b * c - a * s), -zn * p[i])
    R = max(sz, wys) * .75 + .01; q = [0, 0, z]; q[j] = u; para = K.nazwa.endswith('L')
    ob, _ = K.na(f, tuple(q[k] + (zn * 3 if k == i else 0) for k in range(3)), tuple(-zn if k == i else 0 for k in range(3)))
    K.bryla(lambda p: np.maximum(t(p, 1), np.abs(f(p)) - gr), mat, h, R=R, c=ob, chowa=False, strona='L' if para else '')
    if para: K.bryla(lambda p: np.maximum(t(p, -1), np.abs(f(p)) - gr), mat, h, R=R, c=ob, chowa=False, strona='P')


def plyty(K, S, rdzen, ciecia, mat='pancerz', h=.0016, r=RK, R=.5, c=(0, 0, 0), szare=None):
    """Jasna skorupa `S` pocięta szczelinami i dziurami, pod nią ciemny rdzeń. `szare`: obszar płyt w drugim, ciemniejszym tonie."""
    f = roz(S, *ciecia, r=r) if ciecia else S
    if szare is None: K.bryla(f, mat, h, R=R, c=c)
    else: K.bryla(lambda p: np.maximum(f(p), -szare(p)), mat, h, R=R, c=c, chowa=False); K.bryla(lambda p: np.maximum(f(p), szare(p)), 'pancerzSzary', h, R=R, c=c, chowa=False); K.oslona(f, R, c)
    if rdzen is not None: K.bryla(rdzen, 'kompozyt', .0024, R=R, c=c)
    return f


# ── nogi ──

def udo(K, L=.44, g=1.0, bok='07'):
    S = loft([(-.392, .108, .100, .006), (-.33, .126, .116, .005), (-.22, .160, .142, .002), (-.125, .180, .154, -.002), (-.062, .170, .146, -.004)], 2.45, .016); S = miekko(.06, S, elipsoida(.030, .048, .150, (.060, .004, -.205)))
    tyl = okno('x-', 0, -.222, .072, .250, .026); ko = .040; dziury = [tyl]
    if K.lod == 0: dziury += [obw(-.352, .20), klapa('y+', .004, -.232, .066, .120, .014), wzdl(38, -.341, -.02), wzdl(-38, -.341, -.02)] + K.wkrety(S, [((.026 * a + .004, .3, -.232 + .052 * b), (0, -1, 0)) for a in (-1, 1) for b in (-1, 1)] + [((.3, y, -.105), (-1, 0, 0)) for y in (-.030, .030)], .0044)
    S2 = plyty(K, S, suma(roz(odsun(S, -GL), pudelko((.060, .062, .238), .014, (-.092, 0, -.222)), r=.004), kapsula((0, .008, .005), (0, 0, -.12), .056), r=.01), dziury, szare=lambda p: np.minimum(okno('y+', .004, -.232, .066, .120, .014)(p), p[2] + .352 - .20 * p[0]))
    farba(K, S, bok, .030, 'y+', .004, -.222); K.silownik((-.052, 0, -.112), (-.046, 0, -.372), .0165, cz=.50)
    if K.lod < 2:
        K.staw(.066, .104, c=(0, .010, 0), strony=(1, 0)); K.rura([(-.050, .024, -.10), (-.060, .026, -.17), (-.058, .025, -.27), (-.040, .030, -.36)], .0046)
        for y in (-.020,): K.rura([(-.048, y, -.10), (-.062, y - .004, -.20), (-.056, y - .002, -.30), (-.040, y - .006, -.36)], .0034)
    else: K.sk.walec((0, -.045, 0), .066, .108, 9, 'kompozyt', 'y')


def golen(K, L=.44):
    S = loft([(-.392, .082, .074, .008), (-.335, .090, .082, .004), (-.245, .116, .100, -.006), (-.155, .138, .116, -.012), (-.090, .130, .114, -.006), (-.058, .112, .106, .006)], 2.4, .014); S = miekko(.035, S, kapsula((.050, 0, -.105), (.036, 0, -.355), .020, .012))
    tyl = okno('x-', 0, -.288, .054, .190, .020); a0, a1, sk = -.350 - .004 * K.lod, -.292 + .004 * K.lod, .22; dziury = [tyl, pas(a0 - SZ / 2, a1 + SZ / 2, sk)]
    if K.lod == 0: dziury += [wzdl(62, a1 + .004, 0), wzdl(-62, a1 + .004, 0), obw(-.128, -.30)] + K.wkrety(S, [((.3, y, -.150), (-1, 0, 0)) for y in (-.026, .026)] + [((.3, y, -.272), (-1, 0, 0)) for y in (-.018, .018)], .0040)
    rdzen = suma(roz(odsun(S, -GL), pudelko((.050, .046, .180), .012, (-.076, 0, -.288)), r=.004), kapsula((0, 0, 0), (0, 0, -.09), .044), walec(.032, .06, .004, (.003, 0, -.402)), r=.008)
    plyty(K, S, rdzen, dziury, szare=lambda p: np.maximum(np.maximum(p[0] - np.abs(p[1]) * .5317, p[2] + .128 + .30 * p[0]), -(p[2] - a1 - sk * p[0]))); K.bryla(czesc(S, pas(a0, a1, sk), roz(lambda p: np.full(np.shape(p[0]), -1.0), tyl, r=0), r=.0016), 'barwny', .0016)
    K.staw(.058, .126)
    # nakolannik: wycinek kuli przed stawem
    kol = czesc(lambda p: np.abs(np.sqrt(p[0] ** 2 + (p[1] * .72) ** 2 + (p[2] * .96) ** 2) - .0705) - .0044, okno('x+', 0, .004, .088, .100, .026), r=.0036)
    if K.lod == 0: kol = roz(kol, lambda p: np.maximum(np.abs(p[2] - .004) - SZ / 2, -p[0]), *K.wkrety(kol, [((.3, y, z + .004), (-1, 0, 0)) for y in (-.027, .027) for z in (-.030, .030)], .0036), r=.0015)
    K.bryla(kol, 'pancerz', .0016)
    for y in (-1, 1): K.silownik((-.048, y * .0135, -.205), (-.034, y * .021, -.428), .0088, cz=.52)


def stopa(K, h=.10):
    K.staw(.037, .082, sruby=4); z0 = -h
    gora = loft([(-.088, .066, .040, 0, z0 + .036), (-.060, .088, .072, 0, z0 + .046), (-.005, .098, .092, 0, z0 + .053), (.050, .104, .072, 0, z0 + .046), (.110, .108, .046, 0, z0 + .036), (.158, .094, .030, 0, z0 + .030), (.180, .070, .020, 0, z0 + .027)], 2.6, .010, 'x')
    kostka = pudelko((.088, .110, .10), .012, (.004, 0, .010)); wyr = [kostka]
    if K.lod == 0: wyr += [lambda p: np.abs(p[0] - .098 - .35 * (p[2] - z0)) - SZ / 2, lambda p: np.maximum(np.abs(p[0] + .046 - .25 * (p[2] - z0)) - SZ / 2, z0 + .02 - p[2])] + K.wkrety(gora, [((.062, y, .1), (0, 0, -1)) for y in (-.030, .030)], .0038)
    obrys = lambda u, v: kapsula((-.050, 0, 0), (.124, 0, 0), .046, .0565)([u, v, np.zeros_like(u)])
    srodek = wyciagniecie(lambda u, v: obrys(u, v) + .0035, .022, .003, (0, 0, z0 + .026)); podeszwa = wyciagniecie(obrys, .0185, .0055, (0, 0, z0 + .00925))
    if K.lod == 0: podeszwa = roz(podeszwa, lambda p: np.maximum(np.abs((p[0] + .3) % .0165 - .00825) - .0022, p[2] - z0 - .0042), lambda p: np.abs(p[0] - .078) - .0022 - 9 * (p[2] - z0 > .02), r=.0010)
    K.bryla(roz(gora, *wyr, r=RK), 'pancerz', .0016); K.bryla(suma(srodek, roz(odsun(gora, -GL), odsun(kostka, -.003), r=.003), pudelko((.052, .070, .075), .010, (0, 0, -.034)), r=.006), 'kompozyt', .0022); K.bryla(podeszwa, 'guma', .0018)


def miednica(K):
    S = loft([(-.120, .096, .078), (-.080, .150, .140), (-.030, .196, .250), (.022, .206, .292), (.062, .178, .262)], 2.8, .016); luz = symetria(walec(.077, .20, .006, (0, .172, -.002), 'y')); dziury = [luz]
    if K.lod == 0: dziury += [obw(.020), klapa('x+', 0, -.048, .074, .078, .018), klapa('x-', 0, -.040, .092, .076, .014)] + K.wkrety(S, [((.3, y, z), (-1, 0, 0)) for y in (-.082, .082) for z in (.042,)] + [((-.3, y, .042), (1, 0, 0)) for y in (-.082, .082)], .0044)
    plyty(K, S, suma(roz(odsun(S, -GL), odsun(luz, -.003), r=.004), symetria(walec(.060, .10, .006, (0, .080, 0), 'y')), r=.012), dziury, szare=lambda p: p[2] - .020)
    if K.lod < 2:
        n = [56, 20, 9][K.lod]
        with K.sk.wstaw((0, 0, .058)): K.sk.obrotowa([(.070, 0), (.094, 0), (.096, .002), (.096, .009), (.094, .011), (.090, .012), (.088, .010), (.070, .010)], n, ['szczotka'] * 5 + ['czern', 'kompozyt'], kat=28)
    if K.lod == 0:
        with K.sk.wstaw((0, 0, .070)):
            for i in range(10): t = 2 * PI * i / 10; K.sk.obrotowa([(.0040, -.001), (.0040, .0018), (.0032, .0024), (.0020, .0024), (.0018, .001), (0, .001)], 12, 'stal', c=(.0915 * np.cos(t), .0915 * np.sin(t), -.001), kat=25)


def brzuch(K, H=.098, r=.092):
    """Gumowy mieszek między miednicą a tułowiem i dwa siłowniki pochylenia."""
    n = [64, 22, 10][K.lod]; k = 4; m = [k * 10, k * 4, 3][K.lod]; t = np.linspace(0, 1, m + 1); pr = r * (.94 + .10 * np.sin(PI * t) - (.085 * np.cos(2 * PI * k * t) if K.lod < 2 else 0))
    with K.sk.wstaw((0, 0, 0), np.diag([.86, 1.06, 1.0])): K.sk.obrotowa(list(zip(pr, H * t)), n, 'mieszek', kat=70)
    if K.lod < 2:
        for y in (-1, 1): K.silownik((.060, y * .076, -.002), (.066, y * .084, H + .016), .0110, cz=.50); K.silownik((-.066, y * .070, -.002), (-.070, y * .076, H + .016), .0095, cz=.5, mat='szczotka')


# ── tułów z obręczą ──

OBR = dict(rx=.232, ry=.322, z=.462, poch=10.0)                          # półosie i miejsce świecącej obręczy względem talii


def _obrecz_uklad(p, O=OBR):
    """Punkty w układzie obręczy (pochylonej ku przodowi)."""
    t = np.radians(O['poch']); c, s = np.cos(t), np.sin(t); z = p[2] - O['z']; return [p[0] * c - z * s, p[1], p[0] * s + z * c]


def _obrecz2(rx, ry):
    """(odległość od obrysu elipsy w planie, kąt) z pierwszego rzędu."""
    def g(q): x, y = q[0], q[1]; k = np.sqrt((x / rx) ** 2 + (y / ry) ** 2); gr = np.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2); return k * (k - 1) / np.maximum(gr, 1e-6)
    return g


def obrecz(K, sek=4, O=OBR):
    """Obręcz z kanałem światła; `O`: półosie, wysokość i pochylenie (cięższe maszyny mają własne)."""
    e = _obrecz2(O['rx'], O['ry']); prof = wielokat([(-.030, -.040), (.022, -.040), (.033, -.022), (.033, .010), (.018, .030), (-.022, .030), (-.030, .022)], .009); f = lambda p: (lambda q: prof(e(q), q[2]))(_obrecz_uklad(p, O))
    kanal = lambda p: (lambda q: prostokat(.0300, .022, .004, (-.004, .041))(e(q), q[2]))(_obrecz_uklad(p, O)); srodek = lambda p: (lambda q: prostokat(.030, .20, .002, (-.0395, 0))(e(q), q[2]))(_obrecz_uklad(p, O)); rowek = lambda p: (lambda q: prostokat(.008, .0046, .001, (.0425, -.006))(e(q), q[2]))(_obrecz_uklad(p, O)); dziury = [kanal, srodek]
    if K.lod == 0:
        def szwy(p): q = _obrecz_uklad(p, O); t = np.arctan2(q[1] / O['ry'], q[0] / O['rx']); t = (t + PI / 4 + PI / sek) % (2 * PI / sek) - PI / sek; return np.maximum(np.abs(t) * np.sqrt(q[0] ** 2 + q[1] ** 2) - SZ / 2, -1)
        dziury += [rowek, szwy]
    TYL = np.radians(148); tyl = lambda p: (lambda q: (TYL - np.abs(np.arctan2(q[1] / O['ry'], q[0] / O['rx']))) * .25)(_obrecz_uklad(p, O))
    if K.lod == 0: dziury.append(lambda p: np.abs(tyl(p)) - SZ / 2)
    cala = roz(f, *dziury, r=.0016)
    for znak, mat in ((-1, 'pancerz'), (1, 'barwny')): K.bryla(lambda p, znak=znak: np.maximum(cala(p), znak * tyl(p)), mat, .0017, R=.5, c=(0, 0, O['z']), chowa=False)
    K.oslona(cala, .5, (0, 0, O['z']))
    K.bryla(lambda p: (lambda q: wielokat([(-.026, -.036), (.018, -.036), (.026, -.020), (.026, .008), (.014, .0255), (-.018, .0255), (-.026, .018)], .009)(e(q), q[2]))(_obrecz_uklad(p, O)), 'kompozyt', .0030, R=.5, c=(0, 0, O['z']))
    if K.lod < 2: K.bryla(lambda p: (lambda q: prostokat(.0262, .0150, .0060, (-.004, .0320))(e(q), q[2]))(_obrecz_uklad(p, O)), 'ekran', .0024, sw='znak', ton=1.0, R=.5, c=(0, 0, O['z']))
    else:
        t = np.linspace(0, 2 * PI, 21); a = np.radians(O['poch']); x, y = (O['rx'] - .006) * np.cos(t), (O['ry'] - .006) * np.sin(t); z = .030 * np.ones_like(t); K.sk.rura(np.stack([x * np.cos(a) + z * np.sin(a), y, O['z'] - x * np.sin(a) + z * np.cos(a)], 1), .022, 4, 'ekran', 'znak', zamknij=True, ton=1.0)
    if K.lod == 0: K.bryla(lambda p: (lambda q: prostokat(.0050, .0036, .0008, (.0395, -.006))(e(q), q[2]))(_obrecz_uklad(p, O)), 'zloto', .0014, R=.5, c=(0, 0, O['z']))


def tulow(K):
    S = loft([(.012, .176, .190, .004), (.070, .200, .226, .008), (.165, .238, .306, .010), (.270, .262, .374, .004), (.350, .258, .392, -.002), (.410, .226, .366, -.006)], 2.8, .020)
    klatka = okno('x+', 0, .272, .126, .150, .036); szyb = roz(odsun(S, -.0030), r=0); boki = lambda p: np.maximum(np.maximum(np.abs(p[2] - .235) - .085, np.abs(p[0]) - .038), .06 - np.abs(p[1])); dziury = [klatka, boki]
    if K.lod == 0: dziury += [wzdl(0, 0, .172), wzdl(0, .349, .5), obw(.156, .20), obw(.374, -.22), wzdl(52, .372, .5), wzdl(-52, .372, .5)] + K.wkrety(S, [((.5, y, z), (-1, 0, 0)) for y in (-.104, .104) for z in (.212, .338)] + [((.5, y, z), (-1, 0, 0)) for y in (-.062, .062) for z in (.046, .128)], .0050)
    rdzen = suma(odsun(S, -GL), loft([(-.004, .150, .164), (.05, .150, .164)], 2.4, .008), r=.010)
    if K.lod == 0: rdzen = roz(rdzen, lambda p: np.maximum(np.maximum(np.abs((p[2] - .235 + .5) % .017 - .0085) - .0036, np.abs(p[2] - .235) - .070), np.maximum(np.abs(p[0]) - .029, .088 - np.abs(p[1]))), r=.0012)
    plyty(K, S, rdzen, dziury, h=.0018, szare=lambda p: p[2] - .156 - .20 * p[0])
    # szyba na piersi: ciemne szkło w ramce, pod nim znak i kreska światła
    K.bryla(czesc(odsun(S, -.0016), okno('x+', 0, .272, .126, .150, .036, .0022), r=.003), 'polysk', .0020)
    if K.lod == 0:
        T = odsun(S, -.0016); farba(K, T, 'TN', .040, 'x+', 0, .294, mat='zloto', gr=.0005); K.bryla(lambda p: np.maximum(okno('x+', 0, .238, .060, .0056, .0026)(p), np.abs(T(p)) - .0007), 'ekran', .0011, sw='znak', ton=.9, R=.06, c=(.128, 0, .238), chowa=False)
    # plecak: zasilanie, żebra chłodzenia, uchwyt i zatrzaski
    pl = miekko(.012, pudelko((.075, .210, .250), .022, (-.144, 0, .262)), pudelko((.056, .164, .30), .020, (-.126, 0, .262))); zebra = szereg(gdzie(pudelko((.03, .118, .0062), .0024), (-.186, 0, 0)), .0135, 9); zeb = gdzie(zebra, (0, 0, .240)); wyc = []
    if K.lod == 0: wyc = [zeb, lambda p: np.maximum(np.abs(p[2] - .335) - SZ / 2, p[0] + .11), lambda p: np.maximum(np.abs(p[0] + .136) - SZ / 2, -1)] + K.wkrety(pl, [((-.5, y, z), (1, 0, 0)) for y in (-.082, .082) for z in (.160, .364)], .0048)
    K.bryla(roz(pl, *wyc, r=.0018), 'pancerzSzary', .0018, R=.4, c=(-.14, 0, .26)); K.bryla(odsun(pl, -.0075), 'kompozyt', .0026, R=.4, c=(-.14, 0, .26))
    if K.lod < 2:
        K.rura([(-.170, -.052, .366), (-.186, -.048, .392), (-.188, 0, .397), (-.186, .048, .392), (-.170, .052, .366)], .0072, 'kompozyt', 14)
        for y in (-.074, .074): K.zatrzask((-.1825, y, .336), (-1, 0, 0))
        K.sk.pudlo((-.1812, .074, .186), (.004, .034, .008), 'ekran', .001, 'znak', .8)
    # wsporniki obręczy: cztery łapy z tułowia, pod spodem stożek z żebrami
    for x, y in ((.085, .115), (-.095, .115)):
        for zn in (-1, 1):
            q = A(x, zn * y, .388); k = A(x * 1.62, zn * y * 1.72, OBR['z'] - .012 + x * 1.62 * np.tan(np.radians(OBR['poch'])))
            K.bryla(kapsula(q, k, .019, .014), 'szczotka' if x > 0 else 'kompozyt', .0022, R=.2, c=tuple((q + k) / 2))
    n = [56, 20, 9][K.lod]
    with K.sk.wstaw((0, 0, .404), np.diag([.80, 1.12, 1.0])): K.sk.obrotowa([(.150, -.004), (.146, .012), (.128, .020), (.124, .028), (.102, .032), (.098, .042), (.074, .046), (.070, .060), (.052, .064), (0, .064)] if K.lod < 2 else [(.150, -.004), (.070, .060), (0, .064)], n, 'kompozyt', kat=28)
    obrecz(K)


# ── głowa ──

def glowa(K):
    n = [40, 16, 8][K.lod]; m = [30, 9, 2][K.lod]; t = np.linspace(0, 1, m + 1)
    with K.sk.wstaw((0, 0, -.050)): K.sk.obrotowa(list(zip(.046 + .0055 * np.sin(2 * PI * 5 * t) * (K.lod < 2), .105 * t)), n, 'mieszek', kat=70)
    S = miekko(.05, elipsoida(.116, .096, .118, (.004, 0, .172)), elipsoida(.100, .088, .085, (.012, 0, .115))); S = czesc(S, lambda p: .062 - p[2], r=.016); wiz = lambda p: np.maximum(np.maximum(np.abs(p[2] - .166 - .10 * (p[0] - .1)) - .0365, .020 - p[0]), np.abs(p[1]) - .2)
    wizm = lambda p: np.maximum(np.abs(p[2] - .166 - .10 * (p[0] - .1)) - .0365, .020 - p[0]); ucho = symetria(walec(.034, .05, .003, (-.012, .100, .160), 'y')); dziury = [wizm, ucho]
    if K.lod == 0: dziury += [lambda p: np.maximum(np.abs(p[1]) - SZ / 2, .205 - p[2]), lambda p: np.maximum(np.abs(p[2] - .118 - .2 * p[0]) - SZ / 2, p[0] - .30), gdzie(szereg(pudelko((.05, .062, .0052), .002), .0115, 4), (-.115, 0, .150))] + K.wkrety(S, [((-.4, y, .205), (1, 0, 0)) for y in (-.034, .034)], .0034)
    glf = roz(S, *dziury, r=.0017); brod = lambda p: p[2] - .118 - .2 * p[0]; K.bryla(lambda p: np.maximum(glf(p), -brod(p)), 'pancerz', .0015, R=.22, c=(0, 0, .15), chowa=False); K.bryla(lambda p: np.maximum(glf(p), brod(p)), 'pancerzSzary', .0015, R=.22, c=(0, 0, .15), chowa=False); K.oslona(glf, .22, (0, 0, .15)); K.bryla(roz(suma(odsun(S, -.0065), walec(.052, .04, .004, (0, 0, .060)), r=.008), odsun(ucho, .001), r=0), 'kompozyt', .0024, R=.22, c=(0, 0, .15))
    szk = czesc(odsun(S, -.0020), lambda p: wizm(p) + .0016, r=.0022); K.bryla(szk, 'polysk', .0016, R=.22, c=(0, 0, .15))
    G = odsun(S, -.0020); K.bryla(lambda p: np.maximum(np.maximum(np.abs(p[2] - .166 - .10 * (p[0] - .1)) - .0036, .052 - p[0]), np.abs(G(p)) - .0010), 'ekran', .0012 if K.lod == 0 else .0016, sw='znak', ton=1.0, R=.22, c=(0, 0, .15), chowa=False)
    if K.lod < 2:
        for zn in (-1, 1):
            with K.sk.wstaw((-.012, zn * .0785, .160), rama((0, zn, 0), (0, 0, 1))): K.sk.obrotowa([(.031, 0), (.031, .010), (.0295, .0125), (.0255, .0125), (.0245, .0110), (.0215, .0110), (.0205, .0135), (.012, .0155), (.0, .0160)], n, ['kompozyt', 'kompozyt', 'szczotka', 'czern', 'czern', 'zloto', 'pancerz', 'pancerz'], kat=30)
            K.rura([(-.036, zn * .024, -.030), (-.050, zn * .030, .010), (-.050, zn * .034, .050), (-.036, zn * .040, .080)], .0040)
    if K.lod == 0:
        for y in (-.026, .026):
            q, d = K.na(G, (.4, y, .188), (-1, 0, 0))
            with K.sk.wstaw(q, rama(d)): K.sk.obrotowa([(.0085, -.001), (.0085, .0010), (.0074, .0016), (.0062, .0012), (.0040, .0026), (0, .0032)], 20, ['szczotka', 'szczotka', 'czern', 'polysk', 'polysk'], kat=35)


# ── ręce ──

def naramiennik(K, r, gr, y, pasek, wys):
    """Czasza nad stawem barku o promieniu `r` i grubości `gr`, na wsporniku przy `wys`: jasne płyty, przez środek pasek w barwie zadania, widoczny z góry."""
    sk = (lambda p: np.abs(np.sqrt(p[0] ** 2 + (p[1] - y) ** 2 + (p[2] * .96) ** 2) - r) - gr) if K.lod < 2 else kula(r + gr, (0, y, 0)); d = r / .0655; g = SZ * d ** .5
    n = czesc(sk, lambda p: -.036 * d - p[1] - .55 * p[2], lambda p: -.030 * d - p[2] - .25 * p[1], r=.0032 * d if K.lod < 2 else 0); w = pasek + .004 * d * K.lod; bok = roz(n, lambda p: np.abs(p[0]) - w - g, r=RK * d if K.lod == 0 else 0)
    if K.lod == 0: bok = roz(bok, *K.wkrety(n, [((x * d, .4 * d, .010 * d), (0, -1, 0)) for x in (-.034, .034)], .0040 * d ** .6), r=.0016)
    K.bryla(bok, 'pancerz', .0016 * d ** .8); K.bryla(czesc(n, lambda p: np.abs(p[0]) - w, r=.0014 * d if K.lod < 2 else 0), 'barwny', .0015 * d ** .8)
    if K.lod < 2: K.sk.pudlo((0, y, wys), (.030 * d, .040 * d, .020 * d), 'kompozyt', .003 * d); K.sk.walec((-.020 * d, y, wys - .002 * d), .0060 * d, .040 * d, [14, 6, 4][K.lod], 'szczotka', 'x', .001)


def ramie(K, L=.32):
    K.staw(.054, .108, c=(0, -.004, 0), strony=(1, 0)); K.bryla(kapsula((0, 0, -.02), (0, 0, -.10), .040), 'kompozyt', .0024)
    S = loft([(-.282, .082, .078, .002), (-.235, .096, .092, .002), (-.150, .118, .110, 0), (-.085, .112, .106, 0), (-.062, .100, .096, 0)], 2.4, .012); wew = okno('y-', 0, -.175, .044, .150, .018); dziury = [wew]
    if K.lod == 0: dziury += [obw(-.240, .15), wzdl(0, -.24, 0), wzdl(180, -.24, 0)] + K.wkrety(S, [((0, .4, z), (0, -1, 0)) for z in (-.100, -.215)], .0042)
    plyty(K, S, suma(roz(odsun(S, -GL), pudelko((.036, .040, .140), .010, (0, -.060, -.175)), r=.004), walec(.034, .05, .003, (.002, 0, -.292)), r=.006), dziury, szare=lambda p: p[2] + .240 - .15 * p[0]); farba(K, S, 'TN', .017, 'y+', 0, -.158)
    naramiennik(K, .0655, .0046, -.004, .0190, .058)
    if K.lod < 2:
        K.silownik((.004, -.050, -.105), (.004, -.046, -.255), .0098, cz=.52); K.rura([(-.044, -.020, -.030), (-.062, -.016, -.075), (-.064, -.010, -.150), (-.056, -.008, -.235), (-.046, -.010, -.300)], .0048)
        for z in (-.110, -.205): K.sk.pudlo((-.060, -.012, z), (.013, .018, .010), 'szczotka', .002)


def przedramie(K, L=.29):
    K.staw(.0455, .098, sruby=5); S = loft([(-.258, .068, .064, .002), (-.225, .078, .072, .002), (-.150, .110, .098, .002), (-.095, .118, .104, 0), (-.050, .100, .092, 0)], 2.5, .011); b0, b1 = -.232 - .004 * K.lod, -.166 + .004 * K.lod; dziury = [pas(b0 - SZ / 2, b1 + SZ / 2)]; lampa = okno('y+', .0, -.128, .0105, .074, .005)
    dziury.append(lampa)
    if K.lod == 0: dziury += [klapa('x+', 0, -.118, .048, .076, .012), wzdl(-90, b1, 0), wzdl(180, b1, 0)] + K.wkrety(S, [((.4, .0165 * a, -.118 + .030 * b), (-1, 0, 0)) for a in (-1, 1) for b in (-1, 1)], .0032)
    plyty(K, S, suma(odsun(S, -GL), kapsula((0, 0, 0), (0, 0, -.06), .034), walec(.026, .06, .003, (.002, 0, -.262)), r=.006), dziury, szare=lambda p: np.minimum(okno('x+', 0, -.118, .048, .076, .012)(p), p[2] - b0)); K.bryla(czesc(S, pas(b0, b1), r=.0016), 'barwny', .0015)
    K.bryla(lambda p: np.maximum(okno('y+', 0, -.128, .0075, .070, .0036)(p), np.abs(S(p) + .0024) - .0010), 'ekran', .0013, sw='znak', ton=1.0, R=.06, c=(0, .05, -.128), chowa=False); farba(K, S, 'SERWIS', .0100, 'y+', .026, -.128, 90)
    if K.lod < 2:
        n = [36, 14, 8][K.lod]
        with K.sk.wstaw((.002, 0, -.283)): K.sk.obrotowa([(.024, -.006), (.0300, -.006), (.0318, -.004), (.0318, .004), (.0300, .006), (.0290, .0065), (.0290, .0100), (.0300, .0105), (.0312, .0125), (.0300, .0150), (.024, .0150)], n, ['szczotka'] * 5 + ['czern'] * 2 + ['mieszek'] * 3, kat=30)
        K.rura([(-.040, -.014, -.012), (-.058, -.018, -.055), (-.060, -.016, -.120), (-.046, -.014, -.200), (-.030, -.010, -.262)], .0042)


def dlon(K, g=1.0):
    """Śródręcze: ciemny korpus, jasna płytka grzbietu na zewnątrz, kciuk i cztery stawy palców. Dłoń patrzy ku ciału (−Y)."""
    K.bryla(suma(pudelko((.086, .034, .088), .011, (.004, 0, -.056)), kapsula((0, 0, .0), (0, 0, -.03), .0225), r=.010), 'kompozyt', .0015, R=.14, c=(0, 0, -.05))
    pl = pudelko((.070, .010, .066), .004, (.002, .0185, -.056)); wyc = [lambda p: np.abs(p[2] + .040) - .0010] + K.wkrety(pl, [((x, .2, -.074), (0, -1, 0)) for x in (-.022, .026)], .0030) if K.lod == 0 else []; K.bryla(roz(pl, *wyc, r=.0010) if wyc else pl, 'pancerz', .0013, R=.10, c=(0, .02, -.056))
    K.bryla(suma(kapsula((.040, -.008, -.026), (.058, -.022, -.050), .0135, .0115), r=0), 'kompozyt', .0013, R=.08, c=(.05, -.015, -.04)); K.bryla(kapsula((.060, -.0245, -.054), (.062, -.030, -.082), .0105, .0095), 'szczotka' if K.lod else 'kompozyt', .0012, R=.08, c=(.06, -.026, -.07)); K.bryla(kapsula((.0615, -.030, -.087), (.054, -.031, -.108), .0100, .0082), 'guma', .0012, R=.08, c=(.058, -.03, -.1))
    if K.lod < 2:
        for x in PALCE: K.sk.walec((x - .0085, -.002, -.100), .0095, .017, [16, 8, 6][K.lod], 'szczotka', 'x', .001)


PALCE = (-.030, -.0095, .011, .0315)


def palce1(K):
    """Pierwsze człony czterech palców; początek w osi stawów śródręcza."""
    for i, x in enumerate(PALCE): K.bryla(suma(pudelko((.0165, .0165, .036), .0055, (x, 0, -.022)), r=0), 'kompozyt', .0011, R=.03, c=(x, 0, -.022)); K.bryla(pudelko((.0125, .0045, .025), .0016, (x, .0090, -.022)), 'pancerz', .0010, R=.03, c=(x, .009, -.022))


def palce2(K):
    """Końce palców: człon środkowy, staw i gumowa opuszka."""
    for x in PALCE:
        if K.lod < 2: K.sk.walec((x - .0070, 0, 0), .0078, .014, [14, 8, 6][K.lod], 'szczotka', 'x', .0008)
        K.bryla(pudelko((.0150, .0150, .030), .0052, (x, 0, -.019)), 'kompozyt', .0011, R=.03, c=(x, 0, -.019)); K.bryla(pudelko((.0145, .0142, .024), .0062, (x, -.0004, -.044)), 'guma', .0011, R=.03, c=(x, 0, -.044))


# ── to, co robot trzyma ──

def skrzynka(K, w=(.36, .48, .30)):
    """Skrzynia transportowa: jasne ścianki z przetłoczeniem, grafitowe naroża i pasy, złote zapięcia, uchwyty w burtach. Środek w zerze."""
    a, b, h = w; S = pudelko(w, .012); prz = lambda p: np.minimum(np.maximum(prostokat(b - .13, h - .13, .014)(p[1], p[2]), .02 - np.abs(p[0])), np.maximum(prostokat(a - .13, h - .13, .014)(p[0], p[2]), .02 - np.abs(p[1]))); gl = lambda p: np.maximum(prz(p), -(S(p) + .0045))
    K.bryla(roz(S, gl, r=.0022) if K.lod < 2 else S, 'skora', .0026, R=.45)
    if K.lod == 2: return
    nar = symetria(symetria(symetria(pudelko((.052, .052, .052), .009, (a / 2 - .0215, b / 2 - .0215, h / 2 - .0215)), 0), 1), 2); pasy = symetria(lambda p: np.maximum(np.maximum(np.abs(p[2] - (h / 2 - .046)) - .010, pudelko((a + .007, b + .007, h), .013)(p)), -pudelko((a - .006, b - .006, h + .1), .010)(p)), 2)
    K.bryla(suma(nar, pasy, r=.002), 'kompozyt', .0022, R=.45)
    for x in (-1, 1):
        for y in (-.115, .115): K.zatrzask((x * (a / 2 + .0050), y, h / 2 - .046), (x, 0, 0), (.040, .026, .006))
    for y in (-1, 1):
        K.rura([(-.070, y * (b / 2 - .004), .022), (-.066, y * (b / 2 + .022), .022), (-.056, y * (b / 2 + .030), .022), (.056, y * (b / 2 + .030), .022), (.066, y * (b / 2 + .022), .022), (.070, y * (b / 2 - .004), .022)], .0085, 'mieszek', 12)
        for x in (-.070, .070): K.sk.pudlo((x, y * (b / 2 + .003), .022), (.030, .010, .036), 'kompozyt', .002)
    farba(K, S, 'TN', .040, 'x+', 0, .012); farba(K, S, 'TN', .040, 'x-', 0, .012)


def palnik(K):
    """Palnik w prawej dłoni: rękojeść w osi dłoni, ciemny korpus z zaworem, długa dysza w przód i łuk na jej końcu, przewód do przedramienia. Z daleka łuk jest większy."""
    n = [22, 10, 6][K.lod]; K.sk.obrotowa([(0, -.080), (.0150, -.080), (.0175, -.074), (.0165, .030), (.0230, .040), (.0230, .074), (.0170, .084), (0, .084)], n, ['mieszek', 'mieszek', 'mieszek', 'kompozyt', 'barwny', 'kompozyt', 'kompozyt'], kat=30)
    K.rura([(0, 0, .060), (.014, 0, .096), (.060, 0, .122), (.130, 0, .134), (.185, 0, .138)], .0100, 'szczotka', 14); K.rura([(.180, 0, .1378), (.230, 0, .1405)], .0135, 'kompozyt', 14); K.rura([(.226, 0, .1402), (.262, 0, .1420)], .0090, 'zloto', 12)
    if K.lod < 2: K.sk.walec((-.004, -.030, .058), .0075, .060, n, 'stal', 'y', .001); K.sk.walec((-.004, -.040, .058), .0140, .008, n, 'barwny', 'y', .001)
    # płomień i jądro łuku
    k = [1.0, 1.5, 2.6][K.lod]; K.sk.obrotowa([(0, 0), (.0075 * k, .004), (.0110 * k, .014), (.0085 * k, .030), (.0040 * k, .056), (0, .082)], n, 'ekran', 'x', (.258, 0, .1420), sw='luk', ton=1.0)
    if K.lod < 2: K.rura([(-.004, 0, -.078), (-.030, .012, -.130), (-.090, .035, -.150), (-.150, .040, -.120)], .0060)
