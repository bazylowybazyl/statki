# ROBOTY MIASTA — MECH: PRZEMYSŁOWY. Dwunożny i najcięższy, 6,8 m: chodząca suwnica hutnicza. Obie ręce trzymają na stałe trawersę: belkę z bębnem liny, hakami płytkowymi na czopy kadzi
# i ekranem cieplnym. Z przodu żaluzja z blachy,
# na barkach goła przekładnia z kołem zębatym, z tyłu garb z chłodnicami i kominami, szeroka miednica i nogi jak kolumny. Huty i hale: kadź z płynną stalą. Przedrostek kości `p_`.
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama
from elementy import *

# `bark`: węższy niż biodra ze stopami, żeby sylwetka była piramidą, a nie torsem siłacza; `hak`: siodło haka (x, z) od środka trawersy, `hakY` i `uchoY`: haki i ucha na niej, `belka`: (x, z pusta, z z kadzią) od początku tułowia
W = dict(biodro=3.05, bio=(0, 1.10, 0), udo=1.30, golen=1.36, kostka=.56, talia=(0, 0, .50), brzuch=.22, bark=(.06, 1.74, 1.34), ramie=1.36, przed=1.46, szyja=(.36, 0, 1.84), skG=3.0,
         pieta=-.72, palce=(.64, -.40), krok=3.90, krokZ=3.10, predkosc=2.3, wzrost=6.8, rozstaw=1.24, zew=8, ugiecie=.05, kolysanie=.20, pochyl=8, wys=.32, hak=(0, -1.06), hakY=1.30, uchoY=.88, belka=(2.12, -.50, -.02))
GS = .034                                                               # grubość płyt: najcięższa maszyna ma najgrubszy pancerz


def _plyty(K, S, rdzen, ciecia, **o): return plytyM(K, S, rdzen, ciecia, **{'h': .0120, 'hr': .024, 'r': .011, **o})


def p_miednica(K):
    siodlo = czesc(loft([(.16, 1.24, 2.12), (.28, 1.52, 2.50), (.44, 1.52, 2.50), (.55, 1.24, 2.06)], 6.0, .045), SX(scieta((.7, 0, .71), (.66, 0, .45))), SY(scieta((0, .7, .71), (0, 1.13, .45))), r=.024); S = suma(pudelko((1.02, .96, 1.00), .11, (0, 0, -.18)), siodlo, r=.07); luz = SY(walec(.475, .96, .03, (0, 1.13, 0), 'y')); dz = [luz]
    if K.lod == 0: dz += [plaska((0, 0, 1), .215), SY(pion(PRZOD, .80, .2)), SY(pion(TYL, .80, .2))]; sruby(K, S, rzad(PRZOD, -.58, .355, .58, .355, 6) + rzad(TYL, -.58, .355, .58, .355, 6), .024)
    _plyty(K, S, suma(roz(odsun(S, -GS), odsun(luz, -.008), r=.015), SY(walec(.33, .72, .02, (0, .58, 0), 'y')), r=.03), dz, szare=strona((0, 0, 1), .215), R=1.6)
    # fartuch z trzech nachodzących blach
    for i, (z, w, x) in enumerate(((-.62, .60, .585), (-.34, .76, .625), (-.06, .90, .665))):
        F = gdzie(czesc(pudelko((.09, w, .36), .030), SY(scieta((0, .8, -.6), (0, w / 2, -.08))), r=.012), (x, 0, z), obrot(Y, -9)); K.bryla(F, ('szczotka', 'szczotka', 'pancerz')[i], .0105, R=.75, c=(x, 0, z)); sruby(K, F, rzad(PRZOD, -w * .36, z + .10, w * .36, z + .10, 3 if i < 2 else 2), .022)
        if i == 2: farbaM(K, F, '19', .16, PRZOD, 0, z - .005)
    B = pudelko((.36, .76, .66), .045, (-.62, 0, -.22)); K.bryla(roz(B, *([kratka(TYL, 0, -.32, .54, .30, .068, .034), plaska((0, 0, 1), -.10)] if K.lod == 0 else []), r=.008), P3, .0110, R=.65, c=(-.62, 0, -.2)); K.bryla(odsun(B, -.026), 'kompozyt', .02, R=.65, c=(-.62, 0, -.2)); sruby(K, B, rogi(TYL, 0, .0, .60, .10), .020)
    for zn in (-1, 1): waz(K, [(-.76, zn * .26, .0), (-.92, zn * .36, .16), (-.86, zn * .60, .32), (-.70, zn * .78, .34)], .036); waz(K, [(-.76, zn * .12, .0), (-.98, zn * .18, .20), (-.88, zn * .32, .44), (-.62, zn * .36, .53)], .030)
    n = [72, 28, 11][K.lod]; K.sk.obrotowa([(.46, .53), (.66, .53), (.67, .54), (.67, .585), (.645, .60), (.60, .60), (.59, .585), (.46, .585)], n, ['szczotka'] * 5 + ['czern', 'kompozyt'], kat=28)
    if K.lod == 0:
        for i in range(20): t = 2 * PI * i / 20; sr(K, (.632 * np.cos(t), .632 * np.sin(t), .60), Z, .019)


def p_brzuch(K):
    mieszekM(K, .24, .54, .64, 3)
    if K.lod < 2:
        for zn in (-1, 1): K.silownik((.52, zn * .32, -.05), (.60, zn * .42, .30), .062, cz=.52); K.silownik((-.48, zn * .42, -.05), (-.56, zn * .52, .30), .056, cz=.52, mat='szczotka'); K.silownik((.10, zn * .66, -.05), (.12, zn * .80, .32), .056, cz=.52)


def p_tulow(K):
    l = K.lod; S = czesc(loft([(0, 1.24, 1.60, 0), (.28, 1.56, 2.06, .03), (.80, 1.92, 2.52, .05), (1.36, 1.98, 2.58, .03), (1.78, 1.70, 2.28, -.02), (2.00, 1.30, 1.84, -.08)], 6.0, .05), scieta((.78, 0, .62), (.98, 0, 1.18)), scieta((.90, 0, -.43), (1.0, 0, .66)), SY(scieta((.72, .69, 0), (.96, .80, 0))), SY(scieta((-.72, .69, 0), (-.88, .90, 0))), SY(scieta((0, .62, .78), (0, 1.02, 1.74))), r=.026)
    gn = SY(walec(.56, .60, .03, (.06, 1.36, 1.34), 'y')); wloty = SY(kratka(PRZOD, .88, .74, .26, .46, .085, .044)); dz = [gn, wloty]
    if l == 0:
        dz += [plaska((-.12, 0, 1), .30), plaska((.62, 0, 1), 1.90), pion(PRZOD, 0, -.1, .26), SY(pion(TYL, .90, .34, 1.8)), SY(plaska((0, 1, 0), .74))]
        sruby(K, S, rzad(PRZOD, -.62, 1.42, .62, 1.42, 6) + [q for zn in ('y+', 'y-') for q in rzad(zn, -.42, .42, .46, .42, 4)], .024)
    rdz = suma(roz(odsun(S, -GS), odsun(gn, 0), r=.015), loft([(-.02, 1.06, 1.26), (.14, 1.06, 1.26)], 3, .03), SY(walec(.39, .76, .03, (.06, 1.20, 1.34), 'y')), r=.03)
    _plyty(K, S, rdz, dz, szare=lambda p: np.minimum(strona((-.12, 0, 1), .30)(p), -strona((.62, 0, 1), 1.90)(p)), R=2.0, c=(0, 0, 1.0), h=.0130, hr=.028)
    # żaluzja cieplna: pięć nachodzących blach na dystansach, dolna krawędź każdej odstaje
    K.bryla(czesc(lambda p: np.abs(S(p) - .022) - .020, pole(PRZOD, 0, .84, 1.38, 1.06, .04), r=.004), 'grafit', .0140, R=1.0, c=(.95, 0, .84), chowa=False)
    for i in range(5):
        zi = 1.26 - .212 * i; B = czesc(lambda p, zi=zi: np.abs(S(p) - (.088 + .32 * (zi - p[2]))) - .017, pole(PRZOD, 0, zi, 1.50 - .03 * i, .232, .035), r=.006); K.bryla(B, ('pancerz', 'szczotka', 'szczotka', 'szczotka', 'barwny')[i], .0105, R=1.0, c=(1.02, 0, zi)); sruby(K, B, [q for y in (-.62, 0, .62) for q in rzad(PRZOD, y, zi + .055, y, zi + .055, 1)], .022)
        if i == 0: farbaM(K, B, 'TERRA NOVA', .095, PRZOD, 0, zi - .03)
        if i == 4: farbaM(K, B, 'HUTA', .095, PRZOD, 0, zi - .03)
    n = [72, 28, 11][l]
    for zn in (-1, 1):
        with K.sk.wstaw((.06, 0, 1.34), np.diag([1.0, zn, 1.0])): K.sk.obrotowa([(.40, 1.06), (.53, 1.06), (.54, 1.07), (.54, 1.17), (.515, 1.19), (.43, 1.19), (.42, 1.17), (.40, 1.17)], n, ['szczotka'] * 4 + [ZP, 'czern', 'kompozyt'], os='y', kat=28)
    # garb: skrzynia maszynowni z dwoma pakietami żeber i dwa kominy; między żebrami widać żar wymiennika
    G = czesc(loft([(.16, .70, 1.50, -1.02), (.50, .92, 1.76, -1.06), (1.30, .92, 1.80, -1.04), (1.86, .70, 1.60, -.94)], 6.2, .045), scieta((-.75, 0, .66), (-1.36, 0, 1.52)), scieta((-.80, 0, -.60), (-1.38, 0, .46)), r=.024); ch = SY(pudelko((.70, .60, 1.08), .04, (-1.44, .46, .92))); dg = [ch]
    if l == 0: dg += [plaska((0, 0, 1), .30), plaska((0, 0, 1), 1.56), klapaS(K, G, TYL, 0, .92, .24, .90, uchwyt=True)]; sruby(K, G, rzad(TYL, -.70, 1.64, -.50, 1.64, 2) + rzad(TYL, .50, 1.64, .70, 1.64, 2) + rzad(TYL, -.60, .36, .60, .36, 4), .022)
    _plyty(K, G, roz(odsun(G, -GS), odsun(ch, .0), r=.02), dg, szare=lambda p: p[2] - .30, R=1.6, c=(-1.0, 0, 1.0))
    ile = [15, 9, 5][l]
    for zn in (-1, 1):
        K.sk.pudlo((-1.115, zn * .46, .92), (.03, .54, 1.00), 'ekran', 0, 'zar', .30)
        for i in range(ile): z = .92 + (i - (ile - 1) / 2) * 1.00 / ile; K.sk.pudlo((-1.30, zn * .46, z), (.38, .56, 1.00 / ile * .42), 'szczotka' if l == 0 and i % 5 == 2 else 'grafit', .005 if l == 0 else 0)
        for y in (-.17, .17): K.sk.walec((-1.36, zn * .46 + y, .40), .022, 1.04, [12, 6, 4][l], ZP)
        n2 = [44, 18, 8][l]; K.sk.obrotowa([(.20, 1.62), (.235, 1.66), (.235, 1.84), (.19, 1.90), (.175, 2.46), (.21, 2.48), (.21, 2.60), (.185, 2.62), (.15, 2.62), (.14, 2.30), (0, 2.30)], n2, ['szczotka', 'szczotka', P3, 'grafit', 'szczotka', 'barwny', 'szczotka', 'czern', 'czern', 'czern'], c=(-1.02, zn * .54, 0), kat=30); K.sk.pudlo((-.86, zn * .54, 2.14), (.30, .10, .08), 'kompozyt', .015)
        waz(K, [(-.80, zn * .92, .62), (-.86, zn * 1.10, .84), (-.62, zn * 1.22, 1.02), (-.26, zn * 1.26, 1.02)], .044); waz(K, [(-.92, zn * .88, 1.70), (-.72, zn * 1.08, 1.92), (-.30, zn * 1.22, 1.94), (-.02, zn * 1.28, 1.82)], .038)
        reflektor(K, (.66, zn * .92, 1.88), (.92, 0, -.35), .40, .15, ile=2); q, k = szczyt(K, S, -.40, zn * .80); ucho(K, q, k, .075); q, _ = szczyt(K, G, -1.20, zn * .62); kogut(K, q + A(0, 0, .02), Z, .085)
    # chłodnica na szczycie garbu, między kominami
    if l < 2:
        K.sk.pudlo((-.98, 0, 1.880), (.56, .46, .03), 'ekran', 0, 'zar', .42)
        for x in (-1.27, -.69): K.sk.pudlo((x, 0, 1.925), (.05, .56, .15), P3, .008)
        for y in (-.255, .255): K.sk.pudlo((-.98, y, 1.925), (.60, .045, .15), P3, .008)
        for i in range(8): K.sk.pudlo((-1.21 + .066 * i, 0, 1.945), (.024, .48, .105), 'grafit', .004 if l == 0 else 0)
    farbaM(K, G, 'TERRA NOVA', .10, TYL, 0, 1.66); nalepka(K, G, 'y+', -1.04, .72, (.22, .165)); nalepka(K, G, 'y-', -1.04, .72, (.22, .165))
    # obręcz pochylona nad garbem, głowa nisko w środku
    misa(K, (.20, 0, 1.90), .62, .82, 2.9)
    for x, y in ((.46, .52), (-.42, .56)):
        for zn in (-1, 1): q, k = A(.12 + x, zn * y, 1.84), A(.20 + x * 1.46, zn * y * 1.66, 2.16 - .30 * x); K.bryla(kapsula(q, k, .078, .056), 'szczotka' if x > 0 else 'kompozyt', .0110, R=.6, c=tuple((q + k) / 2))
    obreczM(K, .86, 1.14, (.24, 0, 2.16), 3.5, 14.0)


def p_udo(K):
    S = czesc(loft([(-1.12, .66, .60, .03), (-.90, .84, .74, .03), (-.52, 1.00, .88, .01), (-.16, 1.02, .90, -.01), (.10, .80, .78, -.02)], 6.0, .05), scieta((.80, 0, .60), (.40, 0, -.04)), scieta((-.80, 0, .60), (-.43, 0, -.04)), scieta((.58, .81, 0), (.32, .38, 0)), scieta((.58, -.81, 0), (.32, -.38, 0)), r=.026); luz = SY(walec(.440, .30, .02, (0, .52, 0), 'y')); okn = pole(TYL, 0, -.58, .54, .62, .07); dz = [luz, okn]
    if K.lod == 0: dz += [klapaS(K, S, 'y+', .0, -.70, .44, .36), plaska((.18, 0, 1), -.97), pion(PRZOD, .22, -.95, -.10), pion(PRZOD, -.22, -.95, -.10)]; sruby(K, S, rzad(PRZOD, -.32, -.32, -.30, -.82, 4) + rzad(PRZOD, .32, -.32, .30, -.82, 4), .023)
    _plyty(K, S, suma(roz(odsun(S, -GS), pudelko((.56, .48, .60), .06, (-.50, 0, -.58)), r=.025), walec(.40, .78, .03, os='y'), r=.03), dz, szare=lambda p: np.minimum(strona((.18, 0, 1), -.97)(p), np.maximum(np.abs(p[1]) - .22, -p[0])), R=1.35, c=(0, 0, -.5))
    przegub(K, .415, .96, ile=14); K.bryla(suma(SY(tarcza([(.0, -.90), (0, -1.30)], .22, .235, .110, .375)), pudelko((.40, .68, .22), .04, (0, 0, -.98)), r=.03), P3, .0110, R=.85, c=(0, 0, -1.1)); zaslepka(K, 0, -1.30, .430, .165); farbaM(K, S, 'TERRA NOVA', .058, 'y+', 0, -.46); uchaS(K, (-.520, 0, -.26), .090, .16, .20, y=(-.16, .16))
    wiazka(K, [(-.30, .25, -.08), (-.52, .26, -.28), (-.56, .26, -.62), (-.44, .26, -.96), (-.26, .25, -1.22)], 2, .085, .028, Y, (.30, .70))


def p_golen(K):
    # kolumna: pod kolanem korpus, niżej trzy nachodzące pierścienie pancerza
    S = czesc(loft([(-.62, .92, .88, .02), (-.44, .94, .90, .01), (-.24, .78, .76, 0), (-.02, .62, .64, 0)], 6.0, .045), scieta((.58, .81, 0), (.34, .37, 0)), scieta((.58, -.81, 0), (.34, -.37, 0)), r=.024); kol = walec(.345, 1.5, .03, os='y'); tyl = pole(TYL, 0, -.38, .52, .50, .06); dz = [kol, tyl]
    if K.lod == 0: dz += [plaska((0, 0, 1), -.40), klapaS(K, S, 'y-', 0, -.52, .30, .14, uchwyt=False, zaw=False)]; sruby(K, S, rzad('y+', -.26, -.52, .26, -.52, 4), .022)
    _plyty(K, S, suma(roz(odsun(S, -GS), odsun(kol, -.03), pudelko((.50, .46, .50), .05, (-.48, 0, -.38)), r=.022), tarcza([(0, 0), (0, -.50)], .28, .26, .46), walec(.34, .80, .03, (0, 0, -.90)), r=.03), dz, R=1.1, c=(0, 0, -.35))
    for i, (z, w) in enumerate(((-.74, 1.00), (-.95, 1.08), (-1.16, 1.14))):
        P0 = czesc(loft([(z - .135, w, w * .95, .02), (z + .04, w * .985, w * .935, .02), (z + .115, w * .90, w * .86, .02)], 6.4, .032), *[scieta((a, b, 0), (a * w * .565 + .02, b * w * .54, 0)) for a in (-.71, .71) for b in (-.71, .71)], r=.022); prz = pole(PRZOD, 0, -.95, .46, .80, .06)
        dp = [prz] + ([SY(pion(PRZOD, .36)), pion('y+', 0), pion('y-', 0)] if K.lod == 0 else []); sruby(K, P0, rzad('y+', -.28, z - .02, .28, z - .02, 2) + rzad('y-', -.28, z - .02, .28, z - .02, 2) + rzad(TYL, -.24, z - .02, .24, z - .02, 3), .022)
        _plyty(K, P0, roz(odsun(P0, -GS), odsun(prz, .0), r=.012), dp, mat='pancerz', barwne=(lambda p, z=z: np.maximum(p[2] - z + .06, z - .5 - p[2])) if i == 2 else None, R=.95, c=(0, 0, z))
    przegub(K, .320, .66, ile=11)
    N = czesc(lambda p: np.abs(np.sqrt((p[0] + .03) ** 2 + (p[1] * .62) ** 2 + (p[2] * .92) ** 2) - .470) - .034, pole(PRZOD, 0, .02, .66, .74, .13), SY(scieta((0, .70, -.71), (0, .32, -.18))), r=.018)
    if K.lod == 0: N = roz(N, lambda p: np.maximum(np.abs(np.abs(p[1]) - .16) - SM / 2, -p[0]), r=.009); sruby(K, N, [q for y in (-.24, .24) for q in rzad(PRZOD, y, .20, y, -.04, 3)], .022)
    K.bryla(lambda p: np.maximum(N(p), .16 - np.abs(p[1])), 'pancerz', .0110, R=.70, c=(.3, 0, 0), chowa=False, kraw=N); K.bryla(lambda p: np.maximum(N(p), np.abs(p[1]) - .16), 'barwny', .0110, R=.70, c=(.3, 0, 0), chowa=False, kraw=N); farbaM(K, N, '19', .16, PRZOD, 0, .06)
    for zn in (-1, 1): K.bryla(kapsula((.30, zn * .24, -.26), (.43, zn * .22, -.10), .044), 'szczotka', .0110, R=.3, c=(.36, zn * .23, -.18))
    K.bryla(suma(SY(tarcza([(0, -1.10), (0, -1.36)], .20, .205, .100, .335)), pudelko((.46, .60, .16), .04, (0, 0, -1.14)), r=.03), P3, .0110, R=.65, c=(0, 0, -1.2)); zaslepka(K, 0, -1.36, .385, .145); uchaS(K, (-.500, 0, -.240), .078, .16, .22, y=(-.16, .16)); uchaS(K, (.440, 0, -.70), .066, .13, .14, (1, 0, 0), (-.13, .13))


def p_stopa(K):
    G = czesc(loft([(-.86, .84, .24, 0, -.36), (-.68, 1.10, .38, 0, -.31), (-.20, 1.24, .58, 0, -.22), (.22, 1.30, .50, 0, -.25), (.60, 1.32, .34, 0, -.33)], 6.0, .04, 'x'), scieta((.45, 0, .89), (.34, 0, -.02)), scieta((-.62, 0, .78), (-.56, 0, -.12)), SY(scieta((0, .62, .78), (0, .52, -.12))), r=.028); wn = pudelko((.78, .86, .60), .07, (0, 0, .07)); dz = [wn, pudelko((.44, .50, .4), .05, (.46, 0, .02))]
    if K.lod == 0: dz += [plaska((1, 0, .25), .40), plaska((1, 0, -.4), -.46), SY(plaska((0, 1, .1), .40))]; sruby(K, G, rzad('z+', -.60, -.26, -.60, .26, 3) + [q for zn in ('y+', 'y-') for q in rzad(zn, -.30, -.32, .30, -.32, 4)], .024)
    _plyty(K, G, suma(roz(odsun(G, -GS), odsun(wn, -.012), r=.015), pudelko((.56, .54, .32), .04, (0, 0, -.18)), r=.03), dz, szare=strona((-1, 0, .4), .46), R=1.25, c=(-.1, 0, -.25)); przegub(K, .235, .60, ile=9)
    obr = prostokat(1.56, 1.28, .22, (-.14, 0)); K.bryla(wyciagniecie(obr, .100, .018, (0, 0, -.435)), 'kompozyt', .015, R=1.2, c=(-.14, 0, -.43)); pod = wyciagniecie(lambda u, v: obr(u, v) - .018, .090, .016, (0, 0, -.515))
    if K.lod == 0: pod = roz(pod, lambda p: np.maximum(np.abs((p[0] + 2) % .19 - .095) - .022, p[2] + .528), lambda p: np.maximum(np.abs(np.abs(p[1]) - .30) - .022, p[2] + .528), r=.008)
    K.bryla(pod, 'guma', .0120, R=1.25, c=(-.14, 0, -.5)); K.bryla(SY(pudelko((.84, .07, .10), .024, (-.14, .675, -.39))), 'barwny', .0100, R=1.0, c=(-.14, 0, -.39)); uchaS(K, (.440, 0, -.150), .066, .13, .14, (.55, 0, -.83), (-.13, .13))


def p_czub(K):
    """Czubek stopy w jednym kawałku, jak lemiesz: stalowe listwy na wierzchu i starty brzeg."""
    G = czesc(loft([(.00, 1.30, .34, 0, .0), (.28, 1.32, .34, 0, -.004), (.50, 1.26, .24, 0, -.045), (.64, 1.12, .15, 0, -.078)], 7.0, .034, 'x'), scieta((.5, 0, .87), (.32, 0, .160)), SY(scieta((.55, .83, 0), (.50, .61, 0))), r=.018); dz = [plaska((1, 0, 0), .17), plaska((1, 0, 0), .27)] if K.lod == 0 else []
    if K.lod == 0: sruby(K, G, rzad('z+', .085, -.52, .085, .52, 6), .021)
    _plyty(K, G, None, dz, barwne=lambda p: np.abs(p[0] - .22) - .05, szare=strona((-1, 0, 0), -.27), R=1.0, c=(.3, 0, 0)); K.sk.walec((0, -.66, 0), .105, 1.32, [32, 14, 7][K.lod], 'szczotka', 'y', .012)
    K.bryla(suma(*[gdzie(pudelko((.34, .11, .09), .02), (.455, y, .078), obrot(Y, 30)) for y in (-.40, 0, .40)], r=0), 'szczotka', .0100, R=.8, c=(.45, 0, .08)); pod = wyciagniecie(prostokat(.60, 1.27, .12, (.31, 0)), .085, .016, (0, 0, -.115))
    if K.lod == 0: pod = roz(pod, lambda p: np.maximum(np.abs((p[0] + 2) % .19 - .095) - .022, p[2] + .128), r=.008)
    K.bryla(pod, 'guma', .0120, R=1.0, c=(.3, 0, -.11))


def p_ramie(K):
    # bez naramiennika: goły przegub i koło zębate przekładni
    przegub(K, .460, .90, c=(0, .05, 0), ile=14); zebatka(K, .590, .14, -.13, 32, h=.0110)
    S = czesc(loft([(-1.18, .54, .52), (-.98, .68, .64), (-.66, .80, .74), (-.40, .74, .68)], 6.0, .045), SY(scieta((.60, .80, 0), (.27, .31, 0))), r=.024); okn = pole(TYL, 0, -.78, .34, .50, .06); dz = [okn]
    if K.lod == 0: dz += [plaska((-.15, 0, 1), -1.03), klapaS(K, S, PRZOD, 0, -.76, .34, .36)]; sruby(K, S, rzad('y+', -.18, -.56, .18, -.56, 2) + rzad('y+', -.18, -.94, .18, -.94, 2), .022)
    _plyty(K, S, suma(odsun(S, -GS), walec(.28, .44, .03, (0, 0, -.34)), r=.03), dz, szare=strona((-.15, 0, 1), -1.03), R=.9, c=(0, 0, -.75))
    K.bryla(suma(SY(tarcza([(0, -.98), (0, -1.36)], .20, .215, .095, .350)), pudelko((.34, .62, .20), .04, (0, 0, -1.04)), r=.028), P3, .0110, R=.75, c=(0, 0, -1.2)); zaslepka(K, 0, -1.36, .3975, .150); uchaS(K, (-.450, 0, -.50), .076, .15, .18, y=(-.10, .10))
    wiazka(K, [(-.12, -.33, -.26), (.16, -.40, -.46), (.22, -.39, -.78), (.16, -.36, -1.10), (.04, -.36, -1.36)], 2, .085, .027, X, (.35, .75))


def p_przed(K):
    S = czesc(loft([(-1.36, .60, .60, 0), (-1.18, .84, .82, 0), (-.72, 1.02, .96, .02), (-.34, .98, .92, .02), (-.06, .66, .66, 0)], 6.0, .05), SY(scieta((.60, .80, 0), (.36, .40, 0))), SY(scieta((-.60, .80, 0), (-.33, .40, 0))), scieta((.80, 0, .60), (.42, 0, -.18)), r=.026); kol = walec(.330, 1.5, .03, os='y'); b0, b1 = -1.28, -1.12; pas = lambda p: np.maximum(p[2] - b1, b0 - p[2]); zeb = kratka('y+', .02, -.70, .52, .56, .094, .050); dz = [kol, zeb]
    if K.lod == 0: dz += [plaska((0, 0, 1), b0), plaska((0, 0, 1), b1), plaska((.1, 0, 1), -.32), pion(TYL, 0, b1, -.34)]; sruby(K, S, rzad('y+', -.32, -.42, -.32, -.98, 4) + rzad('y+', .36, -.42, .36, -.98, 4) + rzad(TYL, -.20, -.48, -.20, -.94, 3) + rzad(TYL, .20, -.48, .20, -.94, 3), .022)
    _plyty(K, S, suma(roz(odsun(S, -GS), odsun(kol, -.03), r=.018), tarcza([(0, 0), (0, -.52)], .27, .24, .44), walec(.25, .24, .02, (0, 0, -1.40)), r=.03), dz, barwne=pas, szare=lambda p: np.minimum(-strona((.1, 0, 1), -.32)(p), p[2] - b0), R=1.25, c=(0, 0, -.7)); przegub(K, .300, .60, ile=10); farbaM(K, S, 'HUTA', .10, 'y+', 0, -1.05)
    # osłona cieplna na przodzie przedramienia, odsunięta na dystansach
    O_ = czesc(odsun(S, .085), pole(PRZOD, 0, -.72, .74, .84, .09), scieta((.80, 0, .60), (.52, 0, -.36)), r=.018); O_ = roz(O_, odsun(S, .045), r=.005)
    if K.lod == 0: O_ = roz(O_, SY(lambda p: np.abs(p[1] - .20) - SM / 2), r=.008); sruby(K, O_, rogi(PRZOD, 0, -.72, .56, .62), .023)
    K.bryla(O_, 'szczotka', .0110, R=.95, c=(.4, 0, -.72)); K.bryla(suma(*[pudelko((.16, .10, .10), .015, (.47, y, z)) for y in (-.26, .26) for z in (-.98, -.48)], r=0), 'kompozyt', .013, R=.7, c=(.45, 0, -.72))
    n = [56, 22, 10][K.lod]; K.sk.obrotowa([(.20, -1.40), (.295, -1.40), (.305, -1.41), (.305, -1.46), (.29, -1.475), (.28, -1.475), (.28, -1.50), (.20, -1.50)], n, ['szczotka'] * 4 + ['zloto'] * 2 + ['kompozyt'], kat=30, odwroc=True); uchaS(K, (-.400, 0, -.32), .066, .15, .16, y=(-.10, .10))


def p_dlon(K):
    """Widelec na obrotnicy: sworzeń trzyma ucho trawersy w punkcie (0, 0, −0.50)."""
    l = K.lod; n = [56, 22, 10][l]; K.sk.obrotowa([(0, .02), (.25, .02), (.262, .008), (.262, -.075), (.245, -.09), (.23, -.09), (.23, -.16), (0, -.16)], n, ['kompozyt', 'szczotka', 'szczotka', 'szczotka', 'czern', 'kompozyt', 'kompozyt'], kat=30, odwroc=True)
    F = suma(czesc(pudelko((.44, .66, .24), .035, (0, 0, -.22)), SX(scieta((.62, 0, .78), (.17, 0, -.11))), SY(scieta((0, .62, .78), (0, .26, -.11))), r=.02), SY(tarcza([(0, -.24), (0, -.50)], .20, .19, .095, .265)), r=.02); sruby(K, F, [q for zn in ('y+', 'y-') for q in rzad(zn, -.12, -.22, .12, -.22, 2)], .022)
    _plyty(K, F, None, [plaska((0, 0, 1), -.30)] if l == 0 else [], szare=lambda p: p[2] + .30, R=.6, c=(0, 0, -.32)); K.sk.walec((0, -.35, -.50), .088, .70, n, 'chrom', 'y', .012); zaslepka(K, 0, -.50, .3125, .135)


def p_trawersa(K):
    """Belka jak w suwnicy hutniczej: skrzynkowy dźwigar wzdłuż Y z uchami na ręce, bęben liny, na końcach haki płytkowe, od strony maszyny ekran cieplny. Zero w środku belki,
    siodła haków leżą w punktach (x, ±`hakY`, z) z `hak`."""
    l = K.lod; n = [56, 22, 10][l]; hx, hz = W['hak']; hy, uy, oz = W['hakY'], W['uchoY'], -.46
    B = czesc(pudelko((.44, 3.36, .56), .035), SY(scieta((0, .42, .91), (0, 1.14, .28))), SY(scieta((0, .30, -.95), (0, 1.02, -.28))), r=.02); pas = lambda p: 1.42 - np.abs(p[1]); db = [SY(plaska((0, 1, 0), 1.42)), SY(plaska((0, 1, 0), .44))] if l == 0 else []
    _plyty(K, B, odsun(B, -GS), db, barwne=pas, strefy=[('grafit', lambda p: np.maximum(np.abs(p[1]) - .44, -p[0]))], R=1.75); K.bryla(suma(*[pudelko((.56, 3.10 - .5 * abs(q), .055), .014, (0, 0, .262 * q)) for q in (-1, 1)], *[pudelko((.54, .05, .56), .012, (0, y, 0)) for y in (-.44, .44, -1.08, 1.08)], r=.008), P3, .0110, R=1.75)
    if l == 0: sruby(K, B, [q for zn in ('x+', 'x-') for s in (-1, 1) for q in rzad(zn, s * .56, .15, s * .96, .15, 3) + rzad(zn, s * .56, -.15, s * .96, -.15, 3)], .022)
    farbaM(K, B, '40 t', .24, PRZOD, 0, 0, mat=ZP); [nalepka(K, B, PRZOD, y, 0, (.22, .165)) for y in (-.76, .76)]
    # ucha na widelce rąk i bęben z liną między nimi
    K.bryla(suma(*[tarcza([(0, .10), (0, .46)], .22, .145, .33, y) for y in (-uy, uy)], r=0), 'grafit', .0110, R=1.4, c=(0, 0, .3)); K.sk.walec((0, -.40, .44), .160, .80, n, 'grafit', 'y'); ile = [18, 7, 0][l]; [K.sk.walec((0, (i - (ile - 1) / 2) * .70 / ile - .018, .44), .182, .036, n, 'stal', 'y', .008 if l == 0 else 0) for i in range(ile)]
    for zn in (-1, 1): K.sk.walec((0, zn * .40 - .025, .44), .232, .05, n, 'szczotka', 'y', .010); waz(K, [(-.10, zn * .20, .30), (-.28, zn * .36, .32), (-.33, zn * .80, .16), (-.24, zn * 1.16, .06)], .030)
    # haki: ucho, trzon za czopem, łuk pod nim i dziób z przodu; pięć blach spiętych nitami
    ro = lambda p: np.sqrt((p[1] - hx) ** 2 + (p[0] - hz) ** 2); luk = lambda p: np.maximum(np.maximum(ro(p) - .375, .142 - ro(p)), np.minimum(p[0] - hz - .05, p[1] - hx + .10)); ks = suma(luk, kapsula((oz, 0, 0), (hz + .06, hx - .260, 0), .215, .150), kapsula((hz + .03, hx + .258, 0), (hz + .20, hx + .345, 0), .118, .064), r=.05)
    for zn in (-1, 1):
        y = zn * hy; H = wyciagniecie(lambda a, b: ks([a, b, np.zeros_like(a)]), .34, .012, (0, y, 0), 'y'); H0 = H
        if l == 0: H = roz(H, lambda p, H0=H0, y=y: np.maximum(np.abs((p[1] - y + .204) % .068 - .034) - .006, -H0(p) - .024), r=.004); [sr(K, (x, y + q * .171, z), (0, q, 0), .023) for q in (-1, 1) for x, z in ((-.07, oz - .20), (-.14, oz - .36), (-.25, hz + .04), (-.20, hz - .18), (.0, hz - .265), (.20, hz - .18), (.262, hz + .03))]
        gr = hz + .24; K.bryla(lambda p, H=H: np.maximum(H(p), gr - p[2]), 'barwny', .0095, R=.80, c=(0, y, hz + .2), chowa=False, kraw=H); K.bryla(lambda p, H=H: np.maximum(H(p), p[2] - gr), 'szczotka', .0095, R=.80, c=(0, y, hz + .2), chowa=False, kraw=H); K.oslona(H0, .80, (0, y, hz + .2))
        K.bryla(wyciagniecie(lambda a, b: np.maximum(np.maximum(np.sqrt((b - hx) ** 2 + (a - hz) ** 2) - .150, .118 - np.sqrt((b - hx) ** 2 + (a - hz) ** 2)), a - hz - .02), .40, .006, (0, y, 0), 'y'), ZP, .0080, R=.35, c=(hx, y, hz))
        K.bryla(suma(*[tarcza([(0, -.10), (0, oz)], .24, .20, .085, y + q * .235) for q in (-1, 1)], r=0), P3, .0105, R=.6, c=(0, y, -.3)); K.sk.walec((0, y - .32, oz), .092, .64, n, 'chrom', 'y', .012)
        with K.sk.wstaw((0, y, 0)): zaslepka(K, 0, oz, .2775, .140, strony=(1, -1))
    # ekran cieplny między kadzią a maszyną: trzy wygięte blachy na wspornikach
    rk = lambda p: np.sqrt(p[0] ** 2 + p[1] ** 2); wyc = lambda p: np.abs(np.arctan2(p[1], -p[0])) - np.radians(39)
    for i in range(3):
        z1 = -.02 - .47 * i; E = czesc(lambda p, z1=z1: np.abs(rk(p) - (1.165 - .10 * (z1 - p[2]) / .5)) - .017, wyc, lambda p, z1=z1: np.abs(p[2] - z1 + .25) - .265, lambda p: p[0], r=.008); K.bryla(E, 'szczotka', .0110, R=1.3, c=(-1.0, 0, z1 - .25)); sruby(K, E, [((-2.5, y, z1 - .07), (1, 0, 0)) for y in (-.56, 0, .56)], .022)
    for y in (-.52, .52): K.bryla(suma(bok([(-.16, .10), (-.16, -.10), (-.98, -.10), (-1.10, -.02), (-1.10, .06)], .06, y, .015, .010), pudelko((.05, .08, 1.36), .012, (-1.085, y, -.72)), r=.012), 'kompozyt', .0110, R=1.1, c=(-.8, y, -.4))


def p_kciuk(K):
    """Zapadka zamykająca hak od góry: dwa płaskowniki po bokach haka i rura na dziobie; zero w sworzniu na trzonie."""
    K.bryla(suma(SY(tarcza([(0, 0), (.36, -.25)], .062, .048, .032, .194)), pudelko((.05, .36, .05), .012, (.20, 0, -.139)), r=.008), 'barwny', .0085, R=.55, c=(.18, 0, -.12)); n = [24, 10, 6][K.lod]; K.sk.walec((0, -.225, 0), .040, .45, n, 'chrom', 'y', .008); K.sk.walec((.36, -.215, -.25), .038, .43, n, 'szczotka', 'y', .008)


def p_ladunek(K):
    """Kadź z płynną stalą; zero w osi czopów."""
    l = K.lod; n = [96, 34, 13][l]; r0, r1, h0, h1 = .74, .93, -1.12, .44; G = toczenie(wielokat([(0, h0), (r0 - .10, h0), (r0, h0 + .10), (r1, h1 - .02), (r1, h1), (r1 - .10, h1), (r1 - .115, h1 - .20), (0, h1 - .20)], .012)); dz = [lambda p: np.abs(p[2] + .16) - SM / 2, lambda p: np.abs(p[2] + .74) - SM / 2] if l == 0 else []
    K.bryla(roz(G, *dz, r=.008) if dz else G, 'grafit', .0125, R=1.5, c=(0, 0, -.35)); ob = lambda z, gr, w: toczenie(prostokat(gr, w, .012, (r0 + (r1 - r0) * (z - h0 - .10) / (h1 - h0 - .12) + gr * .25, z)))
    K.bryla(suma(ob(.33, .13, .17), ob(.0, .10, .14), ob(-.52, .09, .10), r=0), P3, .0110, R=1.5, c=(0, 0, -.2)); K.bryla(ob(-.93, .07, .09), 'barwny', .0100, R=1.3, c=(0, 0, -.9))
    # dziób i czopy z łapami
    K.bryla(roz(gdzie(pudelko((.40, .46, .24), .04), (r1 + .06, 0, h1 - .10), obrot(Y, -18)), gdzie(pudelko((.70, .26, .24), .06), (r1 + .02, 0, h1 + .05), obrot(Y, -10)), r=.012), P3, .0100, R=.6, c=(r1, 0, h1 - .1))
    for zn in (-1, 1):
        K.bryla(pudelko((.52, .16, .56), .035, (0, zn * .93, -.04)), P3, .0105, R=.6, c=(0, zn * .93, -.04))
        with K.sk.wstaw((0, 0, 0), np.diag([1.0, zn, 1.0])): K.sk.obrotowa([(.15, .98), (.15, 1.02), (.115, 1.04), (.115, 1.56), (.17, 1.58), (.17, 1.63), (.15, 1.65), (0, 1.65)], [40, 16, 8][l], ['szczotka', 'szczotka', 'chrom', 'szczotka', 'szczotka', 'zloto', 'zloto'], os='y', kat=30)
    # lustro stali: żużel popękany na płyty, między nimi jasne szczeliny, przy dziobie czysta stal
    m = [30, 8, 3][l]; n = [120, 34, 13][l]; R_ = np.linspace(0, r1 - .118, m + 1); t = np.linspace(0, 2 * PI, n + 1); g = np.random.default_rng(5); f = np.sqrt(g.random(30)) * R_[-1]; k = g.random(30) * 2 * PI; Q = np.stack([f * np.cos(k), f * np.sin(k)], 1); ton = .10 + .16 * g.random(30)
    def jas(r, q):
        x, y = r * np.cos(q), r * np.sin(q); d = np.sqrt((Q[:, 0] - x) ** 2 + (Q[:, 1] - y) ** 2); a, b = np.partition(d, 1)[:2]; pek = np.clip((b - a) / .085, 0, 1) ** .8; czyste = np.exp(-((x - .34) ** 2 + (y * .8) ** 2) / .075); return float(np.clip(max(1 - pek * (1 - ton[int(np.argmin(d))]), czyste), .08, 1) * (1 - .45 * (r / R_[-1]) ** 8))
    pt = lambda r, q: (r * np.cos(q), r * np.sin(q), h1 - .165); J = np.array([[jas(r, q) for q in t[:-1]] for r in R_]); J = np.concatenate([J, J[:, :1]], 1)
    for i in range(m):
        for j in range(n):
            a, b, c, d = (pt(R_[i + u], t[j + v]) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))); K.sk.tr([[a, b, c]], 'ekran', sw='zar', ton=np.array([[J[i, j], J[i + 1, j], J[i + 1, j + 1]]])); K.sk.tr([[a, c, d]], 'ekran', sw='zar', ton=np.array([[J[i, j], J[i + 1, j + 1], J[i, j + 1]]])) if i else None
    if l == 0: farbaM(K, G, 'TN-HUTA 03', .15, PRZOD, 0, -.36, mat='zloto'); [sr(K, (.0 + x, zn * 1.012, -.04 + z), (0, zn, 0), .024) for zn in (-1, 1) for x in (-.19, .19) for z in (-.20, .20)]


KOL, KOS, LOK = (.092, .56, .62), (.066, .45, .480), (.070, .95, .80)       # siłowniki kolana, kostki i łokcia: promień, korpus, tłoczysko
p_kolanoS = lambda K: korpusS(K, KOL[0], KOL[1], (-.16, .16))
p_kolanoT = lambda K: tloczyskoS(K, KOL[0], KOL[2], (-.16, .16))
p_kostkaS = lambda K: korpusS(K, KOS[0], KOS[1], (-.13, .13))
p_kostkaT = lambda K: tloczyskoS(K, KOS[0], KOS[2], (-.13, .13))
p_lokiecS = lambda K: korpusS(K, LOK[0], LOK[1], (-.10, .10))
p_lokiecT = lambda K: tloczyskoS(K, LOK[0], LOK[2], (-.10, .10))
