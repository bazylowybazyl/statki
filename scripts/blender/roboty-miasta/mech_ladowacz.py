# ROBOTY MIASTA — MECH: ŁADOWACZ. Wózek widłowy na dwóch nogach, 4,6 m: z przodu maszt z karetką i widłami, z tyłu przeciwwaga, ręce tylko dociskają ładunek z boków.
# Palety i skrzynie przy sklepach i halach. Przedrostek kości `l_`.
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama
from elementy import *


# `bark`, `szyja` względem tułowia; `palce`: zawias czubka stopy (x, z) od kostki, `pieta`: tył stopy; `krok`, `krokZ`: długość dwóch kroków pustego i z ładunkiem
# `maszt`: oś masztu przed tułowiem, `widly` i `widlyPusty`: wysokość wideł nad początkiem tułowia z ładunkiem i bez
W = dict(maszt=1.46, widly=-1.46, widlyPusty=-1.60, biodro=2.20, bio=(0, .62, 0), udo=.98, golen=1.02, kostka=.36, talia=(0, 0, .36), brzuch=.15, bark=(0, 1.25, .84), ramie=.92, przed=.98, szyja=(.04, 0, 1.24), skG=2.45,
           pieta=-.50, palce=(.42, -.26), krok=2.90, krokZ=2.60, predkosc=2.4, wzrost=4.6, rozstaw=.70, zew=6, ugiecie=.04, kolysanie=.13, pochyl=5, wys=.24)


def l_miednica(K):
    siodlo = czesc(loft([(.12, .76, 1.16), (.20, .96, 1.40), (.31, .96, 1.40), (.39, .78, 1.14)], 6.0, .032), scieta((.7, 0, .71), (.42, 0, .32)), scieta((-.7, 0, .71), (-.42, 0, .32)), r=.018); S = suma(pudelko((.62, .60, .66), .08, (0, 0, -.12)), siodlo, r=.05)
    luz = SY(walec(.315, .62, .02, (0, .63, 0), 'y')); dz = [luz]
    if K.lod == 0: dz += [plaska((0, 0, 1), .150), pion(PRZOD, .44, .15), pion(PRZOD, -.44, .15), pion(TYL, .44, .15), pion(TYL, -.44, .15)]; sruby(K, S, rzad(PRZOD, -.36, .245, .36, .245, 5) + rzad(TYL, -.36, .245, .36, .245, 5), .017)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(luz, -.006), r=.012), SY(walec(.21, .40, .015, (0, .34, 0), 'y')), r=.02), dz, szare=strona((0, 0, 1), .150), R=1.05)
    # fartuch z numerem i pasem ostrzegawczym, z tyłu rozdzielacz hydrauliki
    F = gdzie(czesc(pudelko((.10, .56, .62), .038), scieta((0, .82, -.57), (0, .28, -.14)), scieta((0, -.82, -.57), (0, -.28, -.14)), scieta((.9, 0, -.44), (.05, 0, -.22)), r=.012), (.395, 0, -.19), obrot(Y, -8)); pas = lambda p: np.abs(p[2] + .325) - .052
    fd = [lambda p: np.abs(np.abs(p[2] + .325) - .052) - SM / 2] if K.lod == 0 else []
    if K.lod == 0: sruby(K, F, rogi(PRZOD, 0, -.12, .44, .34), .017)
    plytyM(K, F, gdzie(pudelko((.10, .46, .50), .03), (.36, 0, -.18), obrot(Y, -8)), fd, barwne=pas, R=.5, c=(.38, 0, -.2)); farbaM(K, F, '14', .17, PRZOD, 0, -.10)
    B = pudelko((.24, .50, .44), .03, (-.40, 0, -.14)); K.bryla(roz(B, *( [kratka(TYL, 0, -.20, .36, .20, .05, .024), plaska((0, 0, 1), -.04)] if K.lod == 0 else []), r=.006), P3, .0085, R=.45, c=(-.4, 0, -.14)); K.bryla(odsun(B, -.02), 'kompozyt', .014, R=.45, c=(-.4, 0, -.14))
    if K.lod == 0: sruby(K, B, rogi(TYL, 0, .01, .40, .07), .014)
    for zn in (-1, 1): waz(K, [(-.50, zn * .16, -.02), (-.60, zn * .22, .06), (-.56, zn * .36, .16), (-.46, zn * .46, .20)], .024); waz(K, [(-.50, zn * .08, -.02), (-.64, zn * .12, .10), (-.58, zn * .20, .24), (-.40, zn * .22, .37)], .020)
    n = [64, 24, 10][K.lod]; K.sk.obrotowa([(.30, .37), (.42, .37), (.425, .376), (.425, .405), (.41, .418), (.38, .420), (.375, .412), (.30, .412)], n, ['szczotka'] * 5 + ['czern', 'kompozyt'], kat=28)
    if K.lod == 0:
        for i in range(16): t = 2 * PI * i / 16; sr(K, (.396 * np.cos(t), .396 * np.sin(t), .418), Z, .013)


def l_brzuch(K):
    mieszekM(K, .16, .33, .40, 3)
    if K.lod < 2:
        for zn in (-1, 1): K.silownik((.32, zn * .24, -.03), (.35, zn * .30, .20), .040, cz=.52); K.silownik((-.30, zn * .30, -.03), (-.34, zn * .36, .20), .036, cz=.52, mat='szczotka')


def l_tulow(K):
    S = czesc(loft([(0, .80, .96, 0), (.16, .98, 1.26, .02), (.44, 1.18, 1.62, .04), (.80, 1.20, 1.78, .03), (1.02, 1.06, 1.68, 0), (1.13, .84, 1.40, -.03)], 6.4, .040), scieta((.86, 0, .51), (.62, 0, .72)), scieta((.88, 0, -.47), (.63, 0, .42)), scieta((.72, .69, 0), (.62, .50, 0)), scieta((.72, -.69, 0), (.62, -.50, 0)), scieta((-.72, .69, 0), (-.54, .56, 0)), scieta((-.72, -.69, 0), (-.54, -.56, 0)), scieta((0, .60, .80), (0, .70, 1.06)), scieta((0, -.60, .80), (0, -.70, 1.06)), r=.022)
    gn = SY(walec(.37, .40, .02, (0, .96, .84), 'y')); wlot = SY(kratka(PRZOD, .60, .60, .22, .26, .052, .026)); kon = pole(PRZOD, 0, .60, .58, .34, .06); dz = [gn, kon, wlot]
    if K.lod == 0:
        dz += [plaska((-.12, 0, 1), .235), plaska((.42, 0, 1), 1.085), pion(PRZOD, .40, .27, .90), pion(PRZOD, -.40, .27, .90), pion(PRZOD, 0, -.1, .23), pion(TYL, .60, .24, 1.05), pion(TYL, -.60, .24, 1.05)]
        sruby(K, S, [q for y in (-.345, .345) for q in rzad(PRZOD, y, .34, y, .80, 3)] + rzad(PRZOD, -.30, .885, .30, .885, 4) + [q for zn in (-1, 1) for q in rzad('y+' if zn > 0 else 'y-', -.30, .34, .34, .34, 3)], .017)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(gn, .0), r=.012), loft([(-.02, .66, .80), (.10, .66, .80)], 3, .02), SY(walec(.25, .50, .02, (0, .86, .84), 'y')), r=.02), dz, szare=lambda p: np.minimum(strona((-.12, 0, 1), .235)(p), -strona((.42, 0, 1), 1.085)(p)), R=1.25, c=(0, 0, .55), h=.0100)
    # konsola na piersi: ciemne szkło, znak i kreska światła
    T = odsun(S, -.012); K.bryla(czesc(T, pole(PRZOD, 0, .60, .58, .34, .06, .009), r=.010), 'polysk', .0095, R=.6, c=(.5, 0, .6)); farbaM(K, T, 'TN', .135, PRZOD, 0, .655, mat='zloto')
    K.bryla(lambda p: np.maximum(pole(PRZOD, 0, .505, .30, .022, .010)(p), np.abs(T(p)) - .004), 'ekran', .0050, sw='znak', ton=.9, R=.25, c=(.60, 0, .505), chowa=False)
    for zn in (-1, 1):
        with K.sk.wstaw((0, 0, .84), np.diag([1.0, zn, 1.0])): K.sk.obrotowa([(.25, .74), (.34, .74), (.345, .75), (.345, .80), (.33, .812), (.27, .812), (.262, .80), (.25, .80)], [56, 20, 9][K.lod], ['szczotka'] * 4 + [ZP, 'czern', 'kompozyt'], os='y', kat=28)
    # tył: przeciwwaga jak w wózku widłowym, nad nią chłodnica z wentylatorem i dwa zbiorniki
    Q = czesc(loft([(-1.64, 1.56, .78, 0, .30), (-1.50, 1.88, 1.06, 0, .30), (-1.08, 2.02, 1.26, 0, .31), (-.62, 1.96, 1.20, 0, .34)], 6.5, .045, 'x'), scieta((-.62, 0, -.78), (-1.44, 0, -.16)), r=.03); pasy = lambda p: np.maximum(zebra('x-', 0, .12, 1.50, .22, .085)(p), p[0] + 1.12); dq = [plaska((1, 0, 0), -1.12), SY(lambda p: np.maximum(np.abs(p[1] - .56) - SM / 2, p[0] + 1.12))] if K.lod == 0 else []
    sruby(K, Q, rzad(TYL, -.40, .66, .40, .66, 3) + rogi('z+', -.86, 0, .20, 1.44), .022); plytyM(K, Q, odsun(Q, -GM), dq, mat=P3, barwne=pasy, R=1.3, c=(-1.0, 0, .37), h=.0100); farbaM(K, Q, 'TERRA NOVA', .125, TYL, 0, .44); nalepka(K, Q, 'y+', -.80, .46, (.19, .14)); nalepka(K, Q, 'y-', -.80, .46, (.19, .14)); farbaM(K, Q, '14', .24, 'y+', -1.28, .40); farbaM(K, Q, '14', .24, 'y-', -1.28, .40)
    Pl = czesc(loft([(.80, .56, 1.30, -.76), (1.02, .60, 1.34, -.76), (1.20, .46, 1.12, -.72)], 4.6, .04), scieta((-.8, 0, .6), (-1.00, 0, 1.10)), r=.02); dp = [kratka(TYL, 0, .95, .92, .17, .046, .024)] if K.lod == 0 else []; plytyM(K, Pl, odsun(Pl, -GM), dp, R=.95, c=(-.75, 0, 1.0)); wentylator(K, (-.74, 0, 1.225), Z, .19, 9, X)
    for zn in (-1, 1):
        zbiornik(K, (-.50, zn * .80, .98), (-1.10, zn * .80, .98), .105); kogut(K, (-.98, zn * .50, 1.13)); K.sk.pudlo((-1.642, zn * .62, .42), (.03, .19, .09), 'kloszTyl', .008, 'tylne', 1.0); ucho(K, (-1.12, zn * .44, .875), Z, .06)
        waz(K, [(-.50, zn * .80, .98), (-.40, zn * .84, 1.12), (-.28, zn * .86, 1.16), (-.16, zn * .84, 1.06)], .026); reflektor(K, (.40, zn * .60, 1.085), (.95, 0, -.30), .30, .11, ile=2)
    # maszt: dwa ceowniki z poprzeczkami, wsporniki do tułowia, siłownik podnoszenia i łańcuchy
    mx, z0, z1 = W['maszt'], -1.62, 1.22; ceo = lambda y, x=mx, a=.200, b=.130, g=.036: roz(pudelko((a, b, z1 - z0), .010, (x, y, (z0 + z1) / 2)), pudelko((a - 2 * g, b, z1 - z0 + 1), .006, (x, y - g, (z0 + z1) / 2)), r=.004)
    K.bryla(SY(ceo(.56)), P3, .0085, R=1.7, c=(mx, 0, -.2)); K.bryla(suma(*[pudelko((g, 1.16, h), .016, (x, 0, q)) for g, x, q, h in ((.12, mx + .055, z0 + .06, .14), (.11, mx + .02, z1 - .08, .17))], pudelko((.06, 1.10, .16), .014, (mx - .085, 0, .34)), r=0), 'pancerz', .0085, R=1.7, c=(mx, 0, -.2)); K.bryla(SY(lambda p: np.maximum(np.abs(p[2] - z1 + .30) - .075, np.maximum(np.abs(p[1] - .56) - .069, np.abs(p[0] - mx) - .104))), 'barwny', .0080, R=.8, c=(mx, 0, .9), chowa=False)
    for zn in (-1, 1):
        K.bryla(suma(bok([(.52, .02), (mx - .06, .14), (mx - .06, .30), (.52, .34)], .07, zn * .44, .02, .010), bok([(.50, .66), (mx - .06, .74), (mx - .06, .88), (.46, .92)], .07, zn * .44, .02, .010), r=0), 'pancerzSzary', .0085, R=.8, c=(.9, zn * .44, .45)); K.silownik((mx - .02, zn * .30, z0 + .13), (mx - .02, zn * .30, .95), .048, cz=.62, os=(1, 0, 0))
        K.sk.pudlo((mx + .01, zn * .13, -.2), (.016, .050, z1 - z0 - .3), 'kompozyt', .004); waz(K, [(.60, zn * .22, .46), (.86, zn * .24, .52), (mx - .10, zn * .22, .30), (mx - .10, zn * .22, -.60), (mx - .06, zn * .22, -1.20)], .022)
        if K.lod == 0: [sr(K, (mx + .101, zn * .612, q), X, .014) for q in (-1.3, -.9, -.5, -.1, .3)]
    # obręcz: znak rodziny, na czterech wspornikach nad ciemnym kręgiem
    misa(K, (-.02, 0, 1.10), .46, .62, 2.2)
    for x, y in ((.30, .34), (-.34, .36)):
        for zn in (-1, 1): q, k = A(x, zn * y, 1.06), A(x * 1.42 + .02, zn * y * 1.62, 1.30 - .24 * x); K.bryla(kapsula(q, k, .052, .038), 'szczotka' if x > 0 else 'kompozyt', .0080, R=.4, c=tuple((q + k) / 2))
    obreczM(K, .60, .84, (.02, 0, 1.33), 2.6)


def l_udo(K):
    S = czesc(loft([(-.84, .42, .38, .015), (-.70, .52, .46, .015), (-.42, .66, .56, 0), (-.16, .68, .58, -.01), (.05, .54, .52, -.01)], 6.2, .036), scieta((.80, 0, .60), (.27, 0, -.05)), scieta((-.80, 0, .60), (-.29, 0, -.05)), scieta((.55, .84, 0), (.20, .245, 0)), scieta((.55, -.84, 0), (.20, -.245, 0)), r=.018)
    luz = SY(walec(.292, .20, .015, (0, .335, 0), 'y')); okn = pole(TYL, 0, -.44, .34, .46, .05); dz = [luz, okn]
    if K.lod == 0: dz += [klapaS(K, S, 'y+', .0, -.50, .30, .30), plaska((.18, 0, 1), -.735), pion(PRZOD, 0, -.72, -.30), ramka(PRZOD, 0, -.19, .30, .16, .03)]; sruby(K, S, rzad(PRZOD, -.13, -.36, -.13, -.66, 3) + rzad(PRZOD, .13, -.36, .13, -.66, 3), .017)
    plytyM(K, S, suma(roz(odsun(S, -GM), pudelko((.36, .30, .44), .04, (-.33, 0, -.44)), r=.018), walec(.255, .50, .02, os='y'), r=.02), dz, szare=lambda p: np.minimum(strona((.18, 0, 1), -.735)(p), pole(PRZOD, 0, -.19, .30, .16, .03)(p)), R=.9, c=(0, 0, -.4))
    przegub(K, .272, .62, ile=12); K.bryla(suma(SY(tarcza([(.0, -.66), (0, -.98)], .15, .165, .075, .262)), pudelko((.24, .46, .16), .03, (0, 0, -.72)), r=.02), P3, .0085, R=.6, c=(0, 0, -.82)); zaslepka(K, 0, -.98, .300, .110)
    farbaM(K, S, 'TERRA NOVA', .040, 'y+', 0, -.30); uchaS(K, (-.345, 0, -.20), .062, .11, .14, y=(-.105, .105))
    wiazka(K, [(-.20, .16, -.06), (-.36, .17, -.20), (-.38, .17, -.46), (-.30, .17, -.72), (-.18, .16, -.90)], 2, .06, .019, Y, (.30, .70))


def l_golen(K):
    S = czesc(loft([(-.90, .68, .64, .02), (-.76, .80, .74, .02), (-.48, .76, .70, .01), (-.24, .58, .58, 0), (-.03, .44, .46, 0)], 6.2, .036), scieta((.58, .81, 0), (.27, .31, -.6)), scieta((.58, -.81, 0), (.27, -.31, -.6)), scieta((-.62, .78, 0), (-.27, .32, -.6)), scieta((-.62, -.78, 0), (-.27, -.32, -.6)), r=.018)
    kol = walec(.232, 1.0, .02, os='y'); prz = pole(PRZOD, 0, -.655, .36, .50, .05); tyl = pole(TYL, 0, -.36, .32, .44, .05); dz = [kol, prz, tyl]
    if K.lod == 0: dz += [plaska((0, 0, 1), -.30), plaska((0, 0, 1), -.80), pion('y+', -.14, -.79, -.31), pion('y-', -.14, -.79, -.31), klapaS(K, S, TYL, 0, -.70, .30, .16, .03)]; sruby(K, S, [q for zn in ('y+', 'y-') for q in rzad(zn, .14, -.38, .14, -.72, 3)] + rzad(PRZOD, -.24, -.55, -.24, -.75, 2) + rzad(PRZOD, .24, -.55, .24, -.75, 2), .017)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(kol, -.02), pudelko((.30, .32, .46), .04, (.36, 0, -.655)), pudelko((.36, .28, .42), .04, (-.32, 0, -.36)), r=.018), tarcza([(0, 0), (0, -.34)], .19, .16, .30), r=.02), dz, szare=lambda p: np.minimum(-strona((0, 0, 1), -.30)(p), strona((0, 0, 1), -.80)(p)), R=.95, c=(0, 0, -.45))
    przegub(K, .212, .44, ile=9)
    # nakolannik z dwóch warstw
    N = czesc(lambda p: np.abs(np.sqrt((p[0] + .02) ** 2 + (p[1] * .62) ** 2 + (p[2] * .92) ** 2) - .318) - .022, pole(PRZOD, 0, .0, .42, .46, .09), scieta((0, .70, -.71), (0, .20, -.12)), scieta((0, -.70, -.71), (0, -.20, -.12)), r=.012)
    if K.lod == 0: N = roz(N, lambda p: np.maximum(np.abs(np.abs(p[1]) - .105) - SM / 2, -p[0]), r=.007); sruby(K, N, [q for y in (-.155, .155) for q in rzad(PRZOD, y, .10, y, -.02, 2)], .016)
    K.bryla(lambda p: np.maximum(N(p), .105 - np.abs(p[1])), 'pancerz', .0085, R=.45, c=(.2, 0, 0), chowa=False, kraw=N); K.bryla(lambda p: np.maximum(N(p), np.abs(p[1]) - .105), 'barwny', .0085, R=.45, c=(.2, 0, 0), chowa=False, kraw=N)
    for zn in (-1, 1): K.bryla(kapsula((.20, zn * .16, -.16), (.29, zn * .15, -.06), .030), 'szczotka', .0085, R=.2, c=(.24, zn * .15, -.1))
    K.bryla(suma(SY(tarcza([(0, -.80), (0, -1.02)], .13, .135, .070, .235)), pudelko((.30, .42, .12), .03, (0, 0, -.86)), r=.02), P3, .0085, R=.45, c=(0, 0, -.92))
    uchaS(K, (-.330, 0, -.170), .054, .11, .16, y=(-.105, .105)); uchaS(K, (.300, 0, -.47), .046, .09, .10, (1, 0, 0), (-.095, .095)); farbaM(K, S, '14', .12, 'y+', -.02, -.42)


def l_stopa(K):
    G = czesc(loft([(-.60, .48, .15, 0, -.235), (-.48, .66, .23, 0, -.205), (-.14, .76, .36, 0, -.145), (.14, .80, .32, 0, -.16), (.40, .82, .21, 0, -.215)], 6.0, .028, 'x'), scieta((.45, 0, .89), (.20, 0, -.015)), scieta((-.62, 0, .78), (-.38, 0, -.09)), r=.02); wn = pudelko((.50, .56, .36), .05, (0, 0, .03)); dz = [wn, pudelko((.34, .34, .3), .04, (.32, 0, .0))]
    if K.lod == 0: dz += [plaska((1, 0, .25), .26), plaska((1, 0, -.4), -.33)]; sruby(K, G, rzad('z+', -.42, -.18, -.42, .18, 2) + [q for zn in ('y+', 'y-') for q in rzad(zn, -.18, -.20, .18, -.20, 3)], .017)
    plytyM(K, G, suma(roz(odsun(G, -GM), odsun(wn, -.008), r=.012), pudelko((.36, .34, .20), .03, (0, 0, -.12)), r=.02), dz, szare=strona((-1, 0, .4), .33), R=.85, c=(-.1, 0, -.17)); przegub(K, .150, .40, ile=8)
    obr = prostokat(1.02, .80, .14, (-.10, 0)); K.bryla(wyciagniecie(obr, .070, .012, (0, 0, -.275)), 'kompozyt', .012, R=.8, c=(-.1, 0, -.27)); pod = wyciagniecie(lambda u, v: obr(u, v) - .012, .062, .012, (0, 0, -.329))
    if K.lod == 0: pod = roz(pod, lambda p: np.maximum(np.abs((p[0] + 2) % .13 - .065) - .016, p[2] + .338), lambda p: np.maximum(np.abs(p[1]) - .016, p[2] + .338), r=.006)
    K.bryla(pod, 'guma', .0095, R=.85, c=(-.1, 0, -.33)); K.bryla(SY(pudelko((.52, .05, .07), .018, (-.10, .425, -.245))), 'barwny', .0080, R=.7, c=(-.1, 0, -.24)); uchaS(K, (.300, 0, -.115), .046, .09, .10, (.55, 0, -.83), (-.095, .095))
    K.bryla(pudelko((.16, .34, .16), .035, (-.62, 0, -.25)), P3, .0085, R=.3, c=(-.62, 0, -.25))


def l_czub(K):
    """Czubek stopy w jednym kawałku, jak stalowy nosek buta roboczego."""
    G = czesc(loft([(.00, .78, .205, 0, .0), (.18, .79, .205, 0, -.003), (.33, .75, .145, 0, -.026), (.43, .64, .085, 0, -.050)], 7.0, .022, 'x'), scieta((.5, 0, .87), (.20, 0, .098)), SY(scieta((.60, .80, 0), (.33, .36, 0))), r=.012); dz = [plaska((1, 0, 0), .115), plaska((1, 0, 0), .185)] if K.lod == 0 else []
    if K.lod == 0: sruby(K, G, rzad('z+', .055, -.30, .055, .30, 5), .015)
    plytyM(K, G, None, dz, barwne=lambda p: np.abs(p[0] - .150) - .035, szare=strona((-1, 0, 0), -.185), R=.6, c=(.2, 0, 0)); K.sk.walec((0, -.40, 0), .070, .80, [28, 12, 7][K.lod], 'szczotka', 'y', .008)
    pod = wyciagniecie(prostokat(.42, .77, .07, (.215, 0)), .055, .012, (0, 0, -.0735))
    if K.lod == 0: pod = roz(pod, lambda p: np.maximum(np.abs((p[0] + 2) % .13 - .065) - .016, p[2] + .080), r=.006)
    K.bryla(pod, 'guma', .0095, R=.6, c=(.2, 0, -.07))


def l_ramie(K):
    # bez naramiennika: goły przegub z wąskim daszkiem w barwie zadania, żeby maszyna nie wyglądała na opancerzoną
    przegub(K, .300, .56, c=(0, .02, 0), ile=12); D = czesc(lambda p: np.abs(np.sqrt(p[0] ** 2 + p[2] ** 2) - .352) - .022, lambda p: np.abs(p[1] - .05) - .27, lambda p: .10 - p[2] - .10 * np.abs(p[0]), r=.012)
    if K.lod == 0: D = roz(D, SX(lambda p: np.abs(p[0] - .13) - SM / 2), r=.007); sruby(K, D, [q for x in (-.22, .22) for q in rzad('z+', x, -.12, x, .22, 2)], .016)
    K.bryla(lambda p: np.maximum(D(p), .13 - np.abs(p[0])), 'pancerz', .0085, R=.5, c=(0, .05, .2), chowa=False, kraw=D); K.bryla(lambda p: np.maximum(D(p), np.abs(p[0]) - .13), 'barwny', .0085, R=.5, c=(0, .05, .2), chowa=False, kraw=D); K.bryla(SX(pudelko((.05, .34, .16), .012, (.30, .05, .08))), 'kompozyt', .010, R=.5, c=(0, .05, .1))
    S = czesc(loft([(-.80, .36, .34), (-.66, .46, .42), (-.44, .54, .48), (-.26, .50, .44)], 6.0, .034), scieta((.60, .80, 0), (.18, .20, 0)), scieta((.60, -.80, 0), (.18, -.20, 0)), r=.016); okn = pole(TYL, 0, -.52, .22, .34, .04); dz = [okn]
    if K.lod == 0: dz += [plaska((-.15, 0, 1), -.70), klapaS(K, S, PRZOD, 0, -.50, .24, .26)]; sruby(K, S, rzad('y+', -.12, -.36, .12, -.36, 2) + rzad('y+', -.12, -.62, .12, -.62, 2), .016)
    plytyM(K, S, suma(odsun(S, -GM), walec(.18, .30, .02, (0, 0, -.22)), r=.02), dz, szare=strona((-.15, 0, 1), -.70), R=.6, c=(0, 0, -.5)); farbaM(K, S, '14', .12, 'y+', 0, -.49)
    K.bryla(suma(SY(tarcza([(0, -.66), (0, -.92)], .13, .145, .062, .232)), pudelko((.22, .40, .14), .03, (0, 0, -.70)), r=.018), P3, .0085, R=.5, c=(0, 0, -.8)); zaslepka(K, 0, -.92, .264, .095); uchaS(K, (-.300, 0, -.34), .050, .10, .12)
    wiazka(K, [(-.08, -.22, -.18), (.10, -.27, -.30), (.14, -.26, -.52), (.10, -.24, -.74), (.02, -.24, -.92)], 2, .055, .018, X, (.35, .75))


def l_przed(K):
    S = czesc(loft([(-.92, .36, .36, 0), (-.80, .48, .46, 0), (-.52, .64, .58, .01), (-.26, .64, .56, .01), (-.05, .46, .44, 0)], 6.0, .036), scieta((.60, .80, 0), (.23, .235, 0)), scieta((.60, -.80, 0), (.23, -.235, 0)), scieta((-.60, .80, 0), (-.21, .235, 0)), scieta((-.60, -.80, 0), (-.21, -.235, 0)), scieta((.80, 0, .60), (.27, 0, -.12)), r=.018); kol = walec(.212, 1.0, .02, os='y'); lam = pole('y+', 0, -.40, .042, .30, .02); b0, b1 = -.865, -.755; pas = lambda p: np.maximum(p[2] - b1, b0 - p[2]); dz = [kol, lam]
    if K.lod == 0: dz += [plaska((0, 0, 1), b0), plaska((0, 0, 1), b1), plaska((.1, 0, 1), -.235), klapaS(K, S, PRZOD, 0, -.50, .28, .30), pion(TYL, 0, b1, -.24)]; sruby(K, S, rzad('y+', -.17, -.30, -.17, -.66, 3) + rzad('y+', .17, -.30, .17, -.66, 3) + rzad(TYL, -.12, -.34, -.12, -.64, 2) + rzad(TYL, .12, -.34, .12, -.64, 2), .016)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(kol, -.02), r=.012), tarcza([(0, 0), (0, -.34)], .175, .15, .28), walec(.15, .16, .015, (0, 0, -.93)), r=.02), dz, barwne=pas, szare=lambda p: np.minimum(-strona((.1, 0, 1), -.235)(p), p[2] - b0), R=.9, c=(0, 0, -.48))
    K.bryla(lambda p: np.maximum(pole('y+', 0, -.40, .030, .285, .014)(p), np.abs(S(p) + .013) - .005), 'ekran', .0055, sw='znak', ton=1.0, R=.28, c=(0, .28, -.40), chowa=False); przegub(K, .192, .40, ile=8); farbaM(K, S, 'ZAŁADUNEK', .048, 'y+', .095, -.47, 90)
    n = [48, 18, 8][K.lod]; K.sk.obrotowa([(.12, -.945), (.185, -.945), (.192, -.952), (.192, -.985), (.180, -.995), (.175, -.995), (.175, -1.01), (.12, -1.01)], n, ['szczotka'] * 4 + ['zloto'] * 2 + ['kompozyt'], kat=30); uchaS(K, (-.250, 0, -.205), .044, .10, .10)


def l_dlon(K):
    """Docisk: płaska łapa z karbowaną gumą od strony ładunku (−Y), na kulowym nadgarstku. Trzyma stos z boku, kiedy widły niosą go od spodu."""
    n = [44, 16, 8][K.lod]; K.sk.obrotowa([(0, .012), (.165, .012), (.172, .004), (.172, -.050), (.160, -.062), (.120, -.062), (.115, -.16), (0, -.16)], n, ['kompozyt', 'szczotka', 'szczotka', 'szczotka', 'czern', 'kompozyt', 'kompozyt'], kat=30); K.bryla(kula(.125, (0, .02, -.20)), 'szczotka', .0085, R=.25, c=(0, 0, -.2))
    B = czesc(pudelko((.64, .085, .56), .030, (0, -.115, -.42)), *[scieta((a, 0, b), (a * .40, 0, -.42 + b * .36)) for a in (-.71, .71) for b in (-.71, .71)], r=.014); dz = [SX(plaska((1, 0, 0), .15))] if K.lod == 0 else []; sruby(K, B, [q for x in (-.23, .23) for q in rzad('y+', x, -.30, x, -.54, 2)], .017)
    plytyM(K, B, odsun(B, -.02), dz, barwne=lambda p: .15 - np.abs(p[0]), R=.6, c=(0, -.1, -.42)); K.bryla(suma(*[bok([(-.10 + x, -.18), (.10 + x, -.18), (.13 + x, -.52), (-.13 + x, -.52)], .11, -.035, .02, .010) for x in (0,)], r=0), P3, .0085, R=.4, c=(0, -.03, -.36))
    G = pudelko((.56, .055, .48), .014, (0, -.172, -.42)); K.bryla(roz(G, lambda p: np.maximum(np.abs((p[2] + 2) % .062 - .031) - .010, p[1] + .182), r=.004) if K.lod == 0 else G, 'guma', .0065, R=.5, c=(0, -.17, -.42)); farbaM(K, B, '14', .10, 'y+', .0, -.60) if False else None
    for zn in (-1, 1): K.silownik((zn * .09, .06, -.10), (zn * .20, -.05, -.36), .030, cz=.5, os=(1, 0, 0))


def l_karetka(K):
    """Karetka z widłami i kratą oporową; zero na górnej powierzchni wideł w osi masztu, widły biegną w +X."""
    l = K.lod; x0 = .115; R_ = suma(pudelko((.080, 1.34, .15), .012, (x0, 0, .11)), pudelko((.080, 1.34, .15), .012, (x0, 0, .55)), *[pudelko((.070, .11, .56), .012, (x0, y, .33)) for y in (-.61, 0, .61)], r=.006); K.bryla(R_, P3, .0080, R=.9, c=(.1, 0, .3))
    K.bryla(suma(pudelko((.045, 1.36, .055), .012, (x0, 0, 1.12)), *[pudelko((.040, .045, .56), .010, (x0, y, .86)) for y in np.linspace(-.655, .655, 7)], r=.004), 'pancerz', .0080, R=1.0, c=(.1, 0, .85)); K.sk.pudlo((-.02, 0, .33), (.10, .92, .40), 'kompozyt', .015)
    for y in (-.40, .40):
        W_ = wyciagniecie(wielokat([(0, x0 + .030), (.66, x0 + .030), (.66, x0 + .100), (.12, x0 + .118), (.0, x0 + .23), (.0, 1.44), (-.020, 1.44), (-.052, 1.12), (-.095, x0 + .44), (-.095, x0 + .08), (-.055, x0 + .030)], .004), .200, .009, (0, y, 0), 'y'); K.bryla(lambda p, W_=W_: np.maximum(W_(p), p[0] - 1.24), 'szczotka', .0060, R=1.0, c=(.75, y, .2), chowa=False, kraw=W_); K.bryla(lambda p, W_=W_: np.maximum(W_(p), 1.24 - p[0]), 'barwny', .0060, R=1.0, c=(.75, y, .2), chowa=False, kraw=W_)
        K.bryla(pudelko((.105, .25, .19), .014, (x0 + .055, y, .55)), 'kompozyt', .0085, R=.28, c=(x0, y, .55))
    if l == 0: [sr(K, (x0 + .040, y, q), X, .017) for y in (-.61, -.18, .18, .61) for q in (.11, .55)]
    for zn in (-1, 1): K.sk.walec((-.0, zn * .505 - .02, .16), .050, .04, [20, 8, 5][l], 'szczotka', 'y'); K.sk.walec((-.0, zn * .505 - .02, .52), .050, .04, [20, 8, 5][l], 'szczotka', 'y')


def l_maszt2(K):
    """Wewnętrzna rama masztu, wysuwa się z karetką; zero przy dolnym końcu."""
    mx = 0; H = 2.62; K.bryla(SY(roz(pudelko((.120, .075, H), .008, (mx, .455, H / 2)), pudelko((.070, .075, H + 1), .005, (mx, .430, H / 2)), r=.003)), 'szczotka', .0080, R=1.6, c=(0, 0, H / 2)); K.bryla(suma(pudelko((.07, .92, .09), .010, (mx, 0, H - .05)), pudelko((.07, .92, .09), .010, (mx, 0, .06)), r=0), P3, .0085, R=1.6, c=(0, 0, H / 2))
    for y in (-.13, .13): K.sk.walec((mx, y - .035, H - .02), .075, .07, [28, 12, 6][K.lod], 'kompozyt', 'y')


L_KOL, L_KOS, L_LOK = (.062, .40, .46), (.046, .385, .415), (.050, .52, .56)      # siłowniki kolana, kostki i łokcia: promień, długość korpusu i tłoczyska
l_kolanoS = lambda K: korpusS(K, L_KOL[0], L_KOL[1], (-.105, .105))
l_kolanoT = lambda K: tloczyskoS(K, L_KOL[0], L_KOL[2], (-.105, .105))
l_kostkaS = lambda K: korpusS(K, L_KOS[0], L_KOS[1], (-.095, .095))
l_kostkaT = lambda K: tloczyskoS(K, L_KOS[0], L_KOS[2], (-.095, .095))
l_lokiecS = lambda K: korpusS(K, L_LOK[0], L_LOK[1])
l_lokiecT = lambda K: tloczyskoS(K, L_LOK[0], L_LOK[2])


def l_ladunek(K):
    """Paleta z pięcioma skrzyniami spiętymi taśmami; początek pod środkiem palety."""
    P_ = suma(pudelko((1.36, 2.06, .045), .012, (0, 0, .150)), *[pudelko((1.36, .15, .10), .012, (0, y, .075)) for y in (-.95, 0, .95)], pudelko((1.36, 2.06, .024), .008, (0, 0, .014)), r=.004); K.bryla(P_, 'kompozyt', .011, R=1.4, c=(0, 0, .1))
    if K.lod < 2: [K.sk.pudlo((x, y, .075), (.022, .17, .11), 'barwny', .004) for x in (-.686, .686) for y in (-.95, 0, .95)]
    skrzyniaM(K, (1.24, .98, .66), (0, -.51, .175 + .33), znak='TN'); skrzyniaM(K, (1.24, .98, .66), (0, .51, .175 + .33), znak='TN'); skrzyniaM(K, (1.10, .90, .54), (.02, -.50, .845 + .27), 'ceramika', 'TN-7'); skrzyniaM(K, (.54, .86, .40), (.27, .52, .845 + .20), znak='14'); skrzyniaM(K, (.54, .86, .50), (-.30, .52, .845 + .25), 'grafit', 'TN')
    tasma(K, (2.02, .66), (0, 0, .505), -.36); tasma(K, (2.02, .66), (0, 0, .505), .36)
