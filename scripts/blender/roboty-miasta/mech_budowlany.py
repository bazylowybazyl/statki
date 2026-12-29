# ROBOTY MIASTA — MECH: BUDOWLANY. Czworonożny, niski i szeroki jak koparka krocząca, na obrotnicy silnik z przeciwwagą, głowa w obręczy zamiast kabiny i wysięgnik z chwytakiem.
# Place budowy: gruz, belki, zbrojenie. Przedrostek kości `b_`. Wysięgnik biegnie wzdłuż +X, ramię i chwytak wiszą w −Z; w nodze +X to strona zewnętrzna (górna).
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama
from elementy import *

# `glowa`, `maszt` (sworzeń wysięgnika) i `nogaMasztu` (dolne ucha jego siłowników) od środka obrotnicy; `czub`: koniec wysięgnika, `dl`: długość ramienia, `wPol`, `wGora`: ucha siłowników na wysięgniku
W = dict(biodro=1.78, bio=(.95, .80), udo=1.45, golen=1.80, kostka=.30, stopa=(2.50, 2.06), wys=.36, krok=2.50, krokZ=2.10, predkosc=2.2, wzrost=5.2, skG=2.5, obrotnica=.46, glowa=(.74, .64, 1.52), maszt=(.80, -.46, .84), nogaMasztu=(1.24, -.46, .12), czub=(3.35, 0, .36), dl=2.05, wPol=(1.52, 0, .50), wGora=(1.05, 0, .86), szczeki=(.24, -.58), chwyt=2)
YB, SXY = W['maszt'][1], lambda f: symetria(symetria(f, 0), 1)


def b_podwozie(K):
    l = K.lod; bx, by = W['bio']; S = czesc(suma(pudelko((2.10, 1.50, .60), .08, (0, 0, .02)), pudelko((2.60, .84, .44), .08, (0, 0, .0)), r=.05), SXY(scieta((.62, 0, .78), (1.02, 0, .22))), SXY(scieta((0, -.62, -.78), (0, 0, -.9))), r=.02); luz = SXY(walec(.395, 1.4, .02, (bx, by, 0))); dz = [luz]
    if l == 0: dz += [plaska((0, 0, 1), -.10), SX(plaska((1, 0, 0), .52))]; sruby(K, S, [q for s in ('x+', 'x-') for q in rzad(s, -.32, -.13, .32, -.13, 4)] + [q for s in ('y+', 'y-') for q in rzad(s, -.40, .10, .40, .10, 4)], .019)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(luz, -.03), r=.015), SXY(walec(.24, .74, .02, (bx, by, 0))), r=.03), dz, barwne=lambda p: np.maximum(1.16 - np.abs(p[0]), p[2] + .10), szare=lambda p: p[2] + .10, R=1.7, h=.0110, hr=.020)
    # pionowe bębny bioder i ucha siłowników pod nimi
    for sx in (-1, 1):
        for sy in (-1, 1):
            przegub(K, .360, .88, (sx * bx, sy * by, -.02), (0, 0, 1), ile=10); d = norm(A(sx * (W['stopa'][0] - bx), sy * (W['stopa'][1] - by), 0)); q = A(sx * bx, sy * by, -.56) + d * .08; K.bryla(gdzie(suma(*[pudelko((.24, .045, .30), .015, (-.02, y, .08)) for y in (-.105, .105)], pudelko((.34, .30, .08), .02, (0, 0, .20)), r=.012), tuple(q), np.stack([d, np.cross(A(0, 0, 1), d), A(0, 0, 1)], 1)), P3, .0095, R=.45, c=tuple(q))
            waz(K, [tuple(A(sx * .62, sy * .62, .10)), tuple(A(sx * .80, sy * .98, .26)), tuple(A(sx * bx, sy * by, .42) + d * .30), tuple(A(sx * bx, sy * by, .30) + d * .52)], .026)
    # łożysko obrotnicy
    n = [80, 30, 12][l]; K.sk.obrotowa([(.70, .28), (.96, .28), (.97, .29), (.97, .37), (.93, .385), (.90, .385), (.90, .44), (.70, .44)], n, ['szczotka'] * 3 + ['zloto'] + ['czern', 'kompozyt', 'kompozyt'], kat=28)
    if l == 0:
        for i in range(28): t = 2 * PI * i / 28; sr(K, (.935 * np.cos(t), .935 * np.sin(t), .383), Z, .014)
    for s in (-1, 1): reflektor(K, (s * 1.31, 0, .06), (s, 0, -.25), .36, .12, ile=2); ucho(K, (s * 1.28, .34, -.10), (s, 0, 0), .055); ucho(K, (s * 1.28, -.34, -.10), (s, 0, 0), .055)


def b_nadwozie(K):
    l = K.lod; plan = lambda x, y: prostokat(3.20, 2.24, .22, (-.28, 0))(x, y); P = wyciagniecie(plan, .22, .03, (0, 0, .14)); dz = [lambda p: np.abs(p[2] - .14) - SM / 2, plaska((1, 0, 0), .10)] if l == 0 else []
    plytyM(K, P, odsun(P, -GM), dz, szare=lambda p: p[2] - .14, R=2.1, c=(-.28, 0, .14), h=.0110, hr=.022); K.sk.obrotowa([(.70, -.02), (.90, -.02), (.92, .0), (.92, .05), (.70, .05)], [80, 30, 12][l], 'szczotka', kat=28)
    # silnik pod białą maską, z boków drzwi z kratką, na dachu wentylator, wydech i poręcz
    M_ = czesc(loft([(.22, 1.52, 2.10, -.66), (.60, 1.54, 2.14, -.67), (1.10, 1.46, 2.06, -.68), (1.30, 1.26, 1.90, -.70)], 6.5, .045), scieta((.80, 0, .60), (.06, 0, 1.06)), SY(scieta((0, .72, .69), (0, .98, 1.10))), r=.02); dm = [SY(kratka('y+', -.92, .74, .56, .54, .066, .034))]
    if l == 0: dm += [SY(ramka('y+', -.92, .74, .68, .74, .04)), SY(ramka('y+', -.22, .74, .56, .74, .04)), plaska((0, 0, 1), .30), ramka('x+', .10, .72, .90, .56, .05)]; sruby(K, M_, [q for zn in ('y+', 'y-') for q in rogi(zn, -.22, .74, .46, .62) + rogi(zn, -.92, .74, .62, .68)] + rogi('z+', -.72, 0, .90, 1.44), .018); [K.zatrzask((-.50, zn * 1.062, .74), (0, zn, 0), (.05, .12, .02)) for zn in (-1, 1)]
    plytyM(K, M_, odsun(M_, -GM), dm, R=1.6, c=(-.66, 0, .75), h=.0110, hr=.020)
    for zn in ('y+', 'y-'): farbaM(K, M_, '21', .24, zn, -.22, .80); nalepka(K, M_, zn, -.22, .52, (.19, .14))
    D_ = pudelko((1.16, 1.90, .05), .010, (-.77, 0, 1.335)); K.bryla(roz(D_, *([kratka('z+', -.77, 0, 1.04, 1.78, .060, .034, True)] if l == 0 else []), r=.004), 'kompozyt', .0100, R=1.2, c=(-.77, 0, 1.33)); [K.sk.pudlo((-.77 + a, b, 1.345), (w, d, .085), ZP, .008) for a, b, w, d in ((.585, 0, .03, 1.94), (-.585, 0, .03, 1.94), (0, .955, 1.20, .03), (0, -.955, 1.20, .03))]; wentylator(K, (-.60, -.42, 1.395), Z, .30, 9, X); K.sk.obrotowa([(.07, 1.24), (.10, 1.25), (.10, 1.66), (.085, 1.68), (.085, 1.45), (0, 1.45)], [28, 12, 7][l], ['szczotka', 'szczotka', 'szczotka', 'czern', 'czern'], c=(-1.02, .52, 0), kat=30)
    # przeciwwaga
    P0 = loft([(-2.60, 1.98, .92, 0, .56), (-2.44, 2.32, 1.24, 0, .56), (-1.96, 2.44, 1.42, 0, .57), (-1.46, 2.44, 1.40, 0, .58)], 7.5, .045, 'x'); dp = [plaska((1, 0, 0), -2.02), lambda p: np.maximum(np.abs(np.abs(p[1]) - .68) - SM / 2, p[0] + 2.02)] if l == 0 else []
    paski = lambda p: np.maximum(zebra('x-', 0, .24, 2.02, .24, .090)(p), p[0] + 2.02); sruby(K, P0, rzad('x-', -.46, .94, .46, .94, 3) + rogi('z+', -1.72, 0, .26, 1.7), .024)
    plytyM(K, P0, odsun(P0, -GM), dp, mat=P3, barwne=paski, R=1.6, c=(-2.0, 0, .6), h=.0110, hr=.022); farbaM(K, P0, 'TERRA NOVA', .16, 'x-', 0, .66)
    for zn in (-1, 1): K.sk.pudlo((-2.608, zn * .80, .62), (.03, .22, .10), 'kloszTyl', .008, 'tylne', 1.0); q, _ = szczyt(K, P0, -1.72, zn * .62); ucho(K, q, Z, .07); q, _ = szczyt(K, P0, -2.18, zn * .90); kogut(K, q + A(0, 0, .02), Z, .075)
    # maszt głowy zamiast kabiny
    C_ = czesc(loft([(.22, .92, .90, .78, .62), (.70, .86, .84, .77, .62), (1.12, .68, .68, .75, .62), (1.30, .58, .60, .74, .62)], 6.0, .036), scieta((.86, 0, .51), (1.10, 0, .92)), r=.018); dc = [pole(PRZOD, .62, .68, .50, .40, .06)]
    if l == 0: dc += [plaska((0, 0, 1), .38), plaska((-.3, 0, 1), .92), klapaS(K, C_, 'y+', .74, .64, .42, .40)]; sruby(K, C_, rzad(PRZOD, .30, .50, .30, .84, 3) + rzad(PRZOD, .94, .50, .94, .84, 3), .016)
    plytyM(K, C_, odsun(C_, -GM), dc, szare=strona((0, 0, 1), .38), R=.95, c=(.75, .62, .76)); T = odsun(C_, -.012); K.bryla(czesc(T, pole(PRZOD, .62, .68, .50, .40, .06, .009), r=.010), 'polysk', .0095, R=.5, c=(1.1, .62, .68)); farbaM(K, T, 'TN', .13, PRZOD, .62, .74, mat='zloto'); K.bryla(lambda p: np.maximum(pole(PRZOD, .62, .575, .26, .020, .009)(p), np.abs(T(p)) - .004), 'ekran', .0050, sw='znak', ton=.9, R=.22, c=(1.18, .62, .575), chowa=False)
    misa(K, (.72, .62, 1.27), .42, .46, 2.0); obreczM(K, .64, .74, (.74, .64, 1.69), 2.6, 6.0)
    for x, y in ((.24, .26), (-.26, .26)):
        for zn in (-1, 1): q, k = A(.72 + x, .62 + zn * y, 1.24), A(.74 + x * 1.95, .64 + zn * y * 2.05, 1.63 - .1 * x); K.bryla(kapsula(q, k, .048, .038), 'szczotka' if x > 0 else 'kompozyt', .0080, R=.35, c=tuple((q + k) / 2))
    # kozioł wysięgnika: dwie blachy, sworzeń, ucha siłowników
    mx, my, mz = W['maszt']; nx, _, nz = W['nogaMasztu']; B = suma(*[bok([(-.10, .20), (1.36, .20), (1.38, .30), (1.12, .52), (mx + .19, mz + .08), (mx + .06, mz + .20), (mx - .10, mz + .20), (mx - .22, mz + .08), (.30, .60), (-.10, .34)], .075, YB + s * .305, .02, .012) for s in (-1, 1)], r=0)
    if l == 0: B = roz(B, wyciagniecie(prostokat(.34, .22, .08, (.44, .62)), 2.0, .01, os='y'), r=.008)
    K.bryla(B, P3, .0100, R=1.1, c=(.6, YB, .5)); K.sk.walec((mx, YB - .37, mz), .085, .74, [30, 12, 7][l], 'szczotka', 'y', .012); K.sk.walec((nx, YB - .46, nz + .0), .055, .92, [22, 10, 6][l], 'szczotka', 'y', .01); K.bryla(suma(*[pudelko((.26, .05, .24), .015, (nx - .02, YB + s, .20)) for s in (-.255, .255, -.425, .425)], r=0), P3, .0095, R=.6, c=(nx, YB, .2))
    if l == 0: [sr(K, (mx + .105 * np.cos(t), YB + s * .345, mz + .105 * np.sin(t)), (0, s, 0), .014) for s in (-1, 1) for t in np.linspace(0, 2 * PI, 6, endpoint=False)]
    wiazka(K, [(.10, YB, 1.02), (.28, YB, 1.26), (.62, YB, 1.40), (.92, YB, 1.36), (1.14, YB, 1.24)], 4, .058, .024, Y, (.30, .70)); porecz(K, [(-.24, .925, 1.37), (-1.32, .925, 1.37), (-1.32, -.925, 1.37), (-.24, -.925, 1.37)], .80, [(x, y, 1.35) for x in (-.24, -.78, -1.32) for y in (-.925, .925)] + [(-1.32, 0, 1.35)], .021)
    szczeble(K, (.16, 1.13, .10), (0, 1, 0), 2, .20, .34, .10, .014); K.sk.pudlo((.16, 1.10, .27), (.44, .06, .03), 'zloto', .008)
    for y in (.98, -.98): reflektor(K, (1.33, y * .98, .30), (1, 0, -.22), .26, .11)
    for y in (.38, .86): reflektor(K, (.98, y, 1.305), (1, 0, -.25), .17, .085)


def b_wysiegnik(K):
    l = K.lod; O = [(-.17, -.02), (-.10, .16), (.55, .54), (1.42, .94), (1.78, .97), (2.10, .90), (3.42, .53), (3.53, .40), (3.50, .26), (3.36, .19), (2.05, .44), (1.62, .44), (1.25, .30), (.45, -.02), (.06, -.17), (-.10, -.14)]
    R_ = bok(O, .36, 0, .02, .014); kol = suma(bok(O, .46, 0, .02, .010), r=0); wne = bok(O, .60, 0, -.055, .004); kol = roz(kol, wne, r=.006 if l == 0 else 0)      # środnik i szerszy pas po obrysie, jak w dźwigarze
    dz = [plaska((1, 0, .2), .58)] if l == 0 else []
    if l == 0: sruby(K, R_, [q for zn in ('y+', 'y-') for q in rzad(zn, .50, .26, 1.16, .56, 4)], .018)
    szpara = lambda p: np.maximum(2.80 - p[0], np.abs(p[1]) - .206); R_ = roz(R_, szpara, r=.008); plytyM(K, R_, odsun(R_, -GM), dz, R=2.2, c=(1.7, 0, .4), h=.0110, hr=.020); K.bryla(roz(kol, szpara, r=.006), 'pancerz', .0105, R=2.2, c=(1.7, 0, .4)); Wi = SY(bok([(2.50, .68), (3.38, .56), (3.56, .43), (3.55, .25), (3.39, .13), (2.86, .21), (2.50, .36)], .080, .250, .02, .010)); K.bryla(Wi, 'barwny', .0095, R=.8, c=(3.0, 0, .4)); sruby(K, Wi, [q for zn in ('y+', 'y-') for q in rzad(zn, 2.66, .46, 2.96, .40, 3)], .019)
    for zn in ('y+', 'y-'): farbaM(K, R_, 'TERRA NOVA', .105, zn, 1.93, .690, 13.2 if zn == 'y+' else -13.2); nalepka(K, R_, zn, .84, .42, (.19, .14))
    for x, z, r, w in ((0, 0, .150, .50), (W['czub'][0], W['czub'][2], .135, .62), (W['wPol'][0], W['wPol'][2], .095, .86)): przegub(K, r, w, (x, 0, z), ile=6 if r > .1 else 0)
    x, _, z = W['wGora']; K.bryla(suma(*[bok([(x - .20, z - .16), (x + .26, z + .02), (x + .07, z + .10), (x - .07, z + .08)], .045, s * .095, .012) for s in (-1, 1)], r=0), P3, .0090, R=.35, c=(x, 0, z)); K.sk.walec((x, -.13, z), .042, .26, 14, 'chrom', 'y')
    wiazka(K, [(.02, .0, .32), (.50, .0, .60), (.92, .0, .76)], 3, .058, .022, Y, (.5,)); wiazka(K, [(1.42, .13, 1.0), (1.80, .13, 1.02), (2.40, .13, .86), (3.10, .13, .67), (3.40, .13, .62), (3.58, .13, .40)], 2, .055, .020, Y, (.20, .5, .78)); reflektor(K, (2.30, 0, .36), (.45, 0, -1), .22, .10, X)


def b_ramie(K):
    L = W['dl']; l = K.lod; O = [(-.09, .60), (.08, .60), (.20, .18), (.21, -.22), (.12, -L - .02), (.06, -L - .12), (-.06, -L - .12), (-.12, -L - .02), (-.21, -.22), (-.19, .10)]; R_ = bok(O, .28, 0, .009, .012); kol = roz(bok(O, .36, 0, .015, .010), bok(O, .50, 0, -.045, .004), r=.005 if l == 0 else 0); dz = [plaska((0, 0, 1), -.52), plaska((0, 0, 1), -1.62)] if l == 0 else []
    if l == 0: sruby(K, R_, [q for zn in ('y+', 'y-') for q in rzad(zn, 0, -.66, 0, -1.48, 5)], .017)
    plytyM(K, R_, odsun(R_, -GM), dz, barwne=strona((0, 0, 1), -1.62), R=1.6, c=(0, 0, -.75), hr=.018); K.bryla(kol, 'pancerz', .0095, R=1.6, c=(0, 0, -.75)); przegub(K, .150, .40, ile=6); przegub(K, .100, .42, (0, 0, -L), ile=0); przegub(K, .070, .34, (0, 0, .50), ile=0)
    wiazka(K, [(.18, 0, .12), (.27, 0, -.10), (.25, 0, -.60), (.20, 0, -1.40), (.17, 0, -1.90), (.14, 0, -2.14)], 2, .055, .019, Y, (.3, .7))


def b_chwytak(K):
    n = [44, 18, 8][K.lod]; K.bryla(suma(*[tarcza([(0, .0), (0, -.20)], .085, .10, .055, s * .235) for s in (-1, 1)], pudelko((.22, .52, .08), .02, (0, 0, -.27)), r=.015), P3, .0090, R=.45, c=(0, 0, -.12)); K.sk.walec((0, -.28, 0), .050, .56, 16, 'chrom', 'y'); K.sk.obrotowa([(0, -.30), (.23, -.30), (.24, -.31), (.24, -.39), (.22, -.41), (0, -.41)], n, ['szczotka', 'szczotka', 'zloto', 'szczotka', 'szczotka'], kat=30, odwroc=True)
    B = czesc(pudelko((.70, .58, .30), .04, (0, 0, -.55)), SX(scieta((.7, 0, .71), (.24, 0, -.41))), r=.016); hx, hz = W['szczeki']; dz = [SX(walec(.135, .40, .01, (hx + .10, 0, hz - .06), 'y'))]
    if K.lod == 0: dz.append(plaska((0, 0, 1), -.55)); sruby(K, B, [q for zn in ('y+', 'y-') for q in rzad(zn, -.16, -.47, .16, -.47, 3)], .017)
    plytyM(K, B, odsun(B, -GM), dz, R=.6, c=(0, 0, -.55)); farbaM(K, B, '3 t', .10, 'y+', 0, -.62)
    for s in (-1, 1): K.sk.walec((s * hx, -.35, hz), .055, .70, [24, 10, 6][K.lod], 'szczotka', 'y', .008); [K.silownik((s * .10, y, -.40), (s * .40, y, -.72), .038, cz=.55) for y in (-.33, .33)]


def b_szczeka(K):
    """Jedna szczęka chwytaka po stronie +X: trzy zęby i skorupa między nimi."""
    O = [(x, z * .82) for x, z in ((-.07, .03), (.05, .09), (.38, -.04), (.55, -.34), (.55, -.66), (.42, -.94), (.18, -1.14), (.0, -1.18), (.17, -.96), (.30, -.76), (.34, -.54), (.30, -.34), (.17, -.15), (-.02, -.09))]; Zb = suma(*[bok(O, .13, y, .012, .010) for y in (-.32, 0, .32)], r=0); konc = lambda p: p[2] + .76
    K.bryla(lambda p: np.maximum(Zb(p), -konc(p)), P3, .0090, R=.95, c=(.25, 0, -.55), chowa=False, kraw=Zb); K.bryla(lambda p: np.maximum(Zb(p), konc(p)), 'szczotka', .0085, R=.95, c=(.25, 0, -.55), chowa=False, kraw=Zb); K.oslona(Zb, .95, (.25, 0, -.55))
    S = czesc(bok(O, .66, 0, -.030, .008), lambda p: -.71 - p[2], lambda p: p[2] + .10, r=.008); K.bryla(roz(S, *([SY(wyciagniecie(prostokat(.18, .16, .05, (.16, -.42)), 2.0, .008, os='x'))] if K.lod == 0 else []), r=.006), 'barwny', .0090, R=.95, c=(.25, 0, -.5)); K.sk.walec((0, -.36, 0), .085, .72, [28, 12, 7][K.lod], P3, 'y', .01)
    if K.lod == 0: [sr(K, (.56, y, z), (1, 0, 0), .015) for y in (-.32, 0, .32) for z in (-.35, -.47)]


def b_udo(K):
    S = czesc(loft([(-1.28, .50, .50, .0), (-1.08, .62, .58, .01), (-.66, .74, .64, .02), (-.26, .64, .60, .0)], 5.8, .036), scieta((.62, .79, 0), (.24, .26, -.7)), scieta((.62, -.79, 0), (.24, -.26, -.7)), r=.018); dz = []
    if K.lod == 0: dz = [plaska((-.15, 0, 1), -.36), plaska((.15, 0, 1), -1.14), klapaS(K, S, 'y+', .0, -.74, .34, .36), klapaS(K, S, 'y-', .0, -.74, .34, .36)]; sruby(K, S, rzad(PRZOD, -.15, -.60, -.15, -1.02, 3) + rzad(PRZOD, .15, -.60, .15, -1.02, 3), .018)
    plytyM(K, S, suma(odsun(S, -GM), walec(.23, .48, .02, os='y'), tarcza([(0, 0), (0, -.36)], .23, .20, .38), r=.02), dz, szare=lambda p: np.minimum(-strona((-.15, 0, 1), -.36)(p), strona((.15, 0, 1), -1.14)(p)), R=.95, c=(0, 0, -.75)); przegub(K, .275, .68, ile=10)
    K.bryla(suma(SY(tarcza([(0, -1.12), (0, -1.45)], .17, .195, .074, .305)), pudelko((.32, .56, .18), .035, (0, 0, -1.18)), r=.02), P3, .0095, R=.55, c=(0, 0, -1.3)); zaslepka(K, 0, -1.45, .342, .138); uchaS(K, (-.420, 0, -.80), .062, .12, .14); uchaS(K, (.450, 0, -.46), .056, .11, .16, (1, 0, 0), (-.10, .10)); farbaM(K, S, '21', .15, PRZOD, 0, -.88)
    wiazka(K, [(.05, .33, -.10), (.0, .34, -.36), (-.05, .35, -.80), (.10, .35, -1.12), (.24, .35, -1.42)], 2, .062, .021, X, (.35, .72))


def b_golen(K):
    S = czesc(loft([(-1.48, .46, .44, 0), (-1.28, .56, .52, 0), (-.80, .66, .58, .02), (-.36, .70, .60, .02), (-.08, .56, .54, 0)], 5.8, .036), scieta((.62, .79, 0), (.24, .25, -.5)), scieta((.62, -.79, 0), (.24, -.25, -.5)), scieta((-.62, .79, 0), (-.21, .25, -.5)), scieta((-.62, -.79, 0), (-.21, -.25, -.5)), r=.018); kol = walec(.305, 1.2, .015, os='y'); b0, b1 = -1.36, -1.16; dz = [kol]
    if K.lod == 0: dz += [plaska((0, 0, 1), b0), plaska((0, 0, 1), b1), pion(PRZOD, 0, b1, -.34), klapaS(K, S, 'y+', .02, -.78, .30, .36)]; sruby(K, S, rzad('y+', -.20, -.48, -.18, -1.02, 3) + rzad('y+', .23, -.48, .21, -1.02, 3) + rzad('y-', -.20, -.48, -.18, -1.02, 3) + rzad('y-', .23, -.48, .21, -1.02, 3), .018)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(kol, -.02), r=.012), tarcza([(0, 0), (0, -.40)], .23, .20, .38), walec(.20, .24, .015, (0, 0, -1.54)), r=.02), dz, barwne=lambda p: np.maximum(p[2] - b1, b0 - p[2]), szare=lambda p: p[2] - b0, R=1.0, c=(0, 0, -.8)); przegub(K, .270, .52, ile=9)
    n = [40, 16, 7][K.lod]; K.sk.walec((0, 0, -1.80), .140, .24, n, 'chrom', denka=False); K.sk.obrotowa([(.235, -1.46), (.235, -1.60), (.215, -1.625), (.150, -1.625)], n, ['szczotka', ZP, 'czern'], kat=30, odwroc=True)
    # dźwignia siłownika kolana nad przegubem
    K.bryla(suma(*[bok([(-.10, -.18), (.18, -.25), (.33, .15), (.27, .27), (.13, .25)], .056, s * .135, .012) for s in (-1, 0, 1)], r=0), P3, .0090, R=.48, c=(.1, 0, 0)); K.sk.walec((.225, -.18, .185), .042, .36, 14, 'chrom', 'y')


def b_stopa(K):
    n = [64, 26, 11][K.lod]; G = toczenie(wielokat([(0, .05), (.20, .05), (.27, -.02), (.50, -.13), (.56, -.165), (.56, -.22), (0, -.22)], .012)); plytyM(K, G, odsun(G, -GM), [wkolo(pudelko((.42, SM, .5), .001, (.40, 0, -.1)), 3, faza=0)] if K.lod == 0 else [], R=.75, c=(0, 0, -.1)); K.sk.obrotowa([(0, -.30), (.56, -.30), (.59, -.28), (.59, -.225), (.57, -.21), (0, -.21)], n, 'guma', kat=30); K.bryla(kula(.205), 'szczotka', .0095, R=.32)
    # trzy ostrogi do miękkiego gruntu
    for i in range(3):
        t = np.degrees(2 * PI * i / 3) + 60; Rm = obrot(Z, t); K.bryla(gdzie(suma(bok([(.30, .02), (.42, .02), (.68, -.12), (.79, -.24), (.78, -.30), (.71, -.27), (.58, -.19), (.30, -.18)], .15, 0, .012), r=0), (0, 0, 0), Rm), P3, .0090, R=1.0)
        if K.lod == 0:
            with K.sk.wstaw((0, 0, 0), Rm): sr(K, (.40, .0, .022), Z, .022); sr(K, (.555, .0, -.045), (.42, 0, .9), .022)


def b_ladunek(K):
    """Pięć stalowych dwuteowników wzdłuż Y spiętych taśmą; zero w środku wiązki."""
    L = 4.2
    for x, z in ((-.315, -.155), (0, -.155), (.315, -.155), (-.158, .155), (.158, .155)):
        for q in (-1, 1): K.sk.pudlo((x, 0, z + q * .138), (.30, L, .024), 'stal', .004)
        K.sk.pudlo((x, 0, z), (.016, L, .256), 'stal', 0); [K.sk.pudlo((x + q * .045, y, z), (.075, .012, .250), 'stal', 0) for q in (-1, 1) for y in (-1.8, 0, 1.8)] if K.lod < 2 else None
    obw = [(-.48, -.31), (.48, -.31), (.48, .02), (.32, .31), (-.32, .31), (-.48, .02)]
    for y in (-1.35, 1.35): K.bryla(roz(bok(obw, .07, y, .012, .003), bok(obw, .20, y, .002, .001), r=0), 'barwny', .0080, R=.75, c=(0, y, 0))


BIO, KOL, WYS, RAM = (.056, .54, .58), (.050, .78, .70), (.078, 1.25, 1.05), (.072, 1.60, 1.45)      # siłowniki biodra, kolana, wysięgnika i ramienia: promień, korpus, tłoczysko
b_bioS = lambda K: korpusS(K, BIO[0], BIO[1])
b_bioT = lambda K: tloczyskoS(K, BIO[0], BIO[2])
b_kolS = lambda K: korpusS(K, KOL[0], KOL[1], (-.10, .10))
b_kolT = lambda K: tloczyskoS(K, KOL[0], KOL[2], (-.10, .10))
b_wysS = lambda K: korpusS(K, WYS[0], WYS[1], (-.34, .34))
b_wysT = lambda K: tloczyskoS(K, WYS[0], WYS[2], (-.34, .34))
b_ramS = lambda K: korpusS(K, RAM[0], RAM[1])
b_ramT = lambda K: tloczyskoS(K, RAM[0], RAM[2])
