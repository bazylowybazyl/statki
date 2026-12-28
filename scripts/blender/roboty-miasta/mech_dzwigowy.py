# ROBOTY MIASTA — MECH: DŹWIGOWY. Czworonożny, 6,6 m: rama na wysokich nogach staje okrakiem nad kontenerem i niesie go pod sobą. Magazyn, port, cytadela. Przedrostek kości `d_`.
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama
from elementy import *

# `bio`: biodra od środka ramy, `stopa`: miejsce stóp w postoju, `kont`: wymiary kontenera, `hak` i `hakPusty`: chwytnica pod środkiem ramy z ładunkiem i bez
W = dict(biodro=4.55, bio=(2.05, 2.06), udo=2.25, golen=2.35, kostka=.46, stopa=(2.30, 2.16), wys=.42, krok=3.60, krokZ=3.00, predkosc=2.5, wzrost=6.6, skG=2.8, szyja=(0, 0, .98), kont=(6.06, 2.44, 2.59), hak=-1.10, hakPusty=-.98)
X0, GY = W['bio']                                                       # biodra; w tej samej osi biegną gondole boczne
SXY = lambda f: symetria(symetria(f, 0), 1)


def d_korpus(K):
    l = K.lod; G = SY(loft([(-3.02, .52, .46, GY, .08), (-2.72, .90, .94, GY, .17), (-2.05, 1.06, 1.22, GY, .22), (-1.15, .96, .94, GY, .32), (0, .92, .84, GY, .35), (1.15, .96, .94, GY, .32), (2.05, 1.06, 1.22, GY, .22), (2.72, .90, .94, GY, .17), (3.02, .52, .46, GY, .08)], 6.0, .045, 'x'))
    G = czesc(G, SY(scieta((0, .62, .78), (0, GY + .34, .74))), SY(scieta((0, -.62, .78), (0, GY - .34, .74))), r=.022)
    kie = SXY(suma(walec(.475, .90, .02, (X0, GY, 0), 'y'), pudelko((1.02, .90, .9), .06, (X0, GY, -.52)), r=.02)); otw = SXY(walec(.355, .5, .012, (X0, GY + .52, 0), 'y')); dz = [kie, otw]
    if l == 0:
        dz += [SXY(kratka('y+', 1.06, .42, .42, .28, .062, .030)), SX(plaska((1, 0, .25), 1.42)), SX(plaska((1, 0, 0), 2.62)), lambda p: np.maximum(np.abs(p[2] - .10) - SM / 2, np.abs(p[0]) - 1.36), SY(ramka('z+', 0, GY, 2.5, .50, .05)), lambda p: np.maximum(np.abs(prostokat(.60, .54, .045)(np.abs(p[1]) - GY, p[2] - .11)) - SM / 2, 2.84 - np.abs(p[0]))]
        sruby(K, G, [q for zn in ('y+', 'y-') for s in (-1, 1) for q in rzad(zn, s * 1.56, .62, s * 1.56, .20, 3) + rzad(zn, s * 2.50, .46, s * 2.50, .16, 2)], .021)
    plytyM(K, G, roz(odsun(G, -GM), odsun(kie, -.012), odsun(otw, .006), r=.012), dz, strefy=[('grafit', lambda p: np.maximum(np.maximum(2.84 - np.abs(p[0]), prostokat(.56, .50, .03)(np.abs(p[1]) - GY, p[2] - .11)), np.abs((np.abs(p[1]) - GY + p[2] - .11 + 40.075) % .30 - .15) * .7071 - .053))], barwne=lambda p: 2.62 - np.abs(p[0]), szare=lambda p: np.maximum(p[2] - .10, np.abs(p[0]) - 1.42), R=3.1, h=.0125, hr=.024)
    for s in (-1, 1):
        for zn in (-1, 1): K.sk.walec((s * X0, zn * GY - .44, 0), .20, .88, [28, 12, 6][l], 'szczotka', 'y', .01)
    for zn in ('y+', 'y-'): farbaM(K, G, 'TERRA NOVA', .200, zn, 0, .425); farbaM(K, G, '20', .150, zn, 2.05, .495)
    # poprzeczki skrzynkowe z otworami, w środku bęben wciągarki
    B = SX(suma(pudelko((.56, 3.4, .44), .05, (1.18, 0, .36)), pudelko((.76, 3.4, .07), .02, (1.18, 0, .60)), pudelko((.76, 3.4, .07), .02, (1.18, 0, .12)), r=.02)); ot = SXY(wyciagniecie(prostokat(.40, .23, .11, (1.36, .36)), 1.0, .01, (1.18, 0, 0), 'x'))
    K.bryla(roz(B, ot, *([SXY(plaska((0, 1, 0), 1.10))] if l == 0 else []), r=.012 if l == 0 else 0), 'pancerz', .0120, R=2.1, c=(0, 0, .36))
    if l == 0: sruby(K, B, [q for s in (-1, 1) for y in (-1.62, -1.20, 1.20, 1.62) for q in rzad('z+', s * 1.02, y, s * 1.34, y, 2)], .021)
    H = toczenie(wielokat([(0, -.06), (.92, -.06), (1.02, .06), (1.02, .16), (1.12, .22), (1.12, .52), (1.02, .62), (.86, .74), (0, .74)], .012)); dh = [lambda p: np.abs(p[2] - .37) - .034]; ro = lambda p: np.sqrt(p[0] ** 2 + p[1] ** 2)
    if l == 0: dh += [lambda p: np.maximum(np.abs(p[2] - .20) - SM / 2, .5 - ro(p)), lambda p: np.maximum(np.abs(p[2] - .54) - SM / 2, .5 - ro(p)), wkolo(pudelko((.30, SM, .5), .001, (1.05, 0, .70)), 8, faza=22.5), wkolo(pudelko((.10, .16, .10), .012, (1.12, 0, .46)), 8)]
    plytyM(K, H, odsun(H, -GM), dh, szare=lambda p: p[2] - .20, R=1.35, c=(0, 0, .35), h=.0105)
    if l == 0:
        for i in range(24): t = 2 * PI * (i + .5) / 24; sr(K, (1.123 * np.cos(t), 1.123 * np.sin(t), .275), (np.cos(t), np.sin(t), 0), .016)
    # prowadnice czterech kolumn podnośnika
    for x in (-.60, .60):
        for y in (-.46, .46): K.sk.obrotowa([(.225, .0), (.225, -.36), (.262, -.39), (.262, -.48), (.240, -.52), (.185, -.52), (.174, -.46)], [36, 14, 7][l], ['pancerz', 'szczotka', ZP, 'szczotka', 'szczotka', 'czern'], c=(x, y, 0), kat=30, odwroc=True)
    for s in (-1, 1): nalepka(K, B, 'x+' if s > 0 else 'x-', .62, .36, (.20, .15)); nalepka(K, B, 'x+' if s > 0 else 'x-', -.62, .36, (.20, .15))
    # obręcz z głową pośrodku; pomosty z poręczą, stopnie, lampy, węże
    misa(K, (0, 0, .73), .62, .62, 2.3); obreczM(K, .92, .92, (0, 0, 1.12), 2.9, 4.0)
    for i in range(6): t = np.radians(30 + 60 * i); q, k = A(.66 * np.cos(t), .66 * np.sin(t), .66), A(.93 * np.cos(t), .93 * np.sin(t), 1.06); K.bryla(kapsula(q, k, .058, .044), 'szczotka' if i % 2 else 'kompozyt', .0095, R=.4, c=tuple((q + k) / 2))
    for zn in (-1, 1):
        y1 = zn * (GY + .30); porecz(K, [(-1.45, zn * (GY - .22), .76), (-1.45, y1, .75), (1.45, y1, .75), (1.45, zn * (GY - .22), .76)], .92, [(x, y1, .72) for x in (-1.45, -.72, 0, .72, 1.45)] + [(s * 1.45, zn * (GY - .22), .74) for s in (-1, 1)], .020); szczeble(K, (0, zn * (GY + .455), .0), (0, zn, 0), 2, .20, .36, .09, .013)
        for s in (-1, 1):
            q, _ = szczyt(K, G, s * 2.40, zn * GY); kogut(K, q + A(0, 0, .02), Z, .085)
            reflektor(K, (s * 3.07, zn * GY, .10), (s, 0, -.30), .36, .13, ile=2); reflektor(K, (s * .80, zn * 1.48, .10), (0, 0, -1), .24, .12, X); ucho(K, (s * 1.95, zn * GY, .80), Z, .07); uchaS(K, (s * (X0 - 1.10), zn * GY, -.115), .070, .13, .16, (0, 0, -1))
            waz(K, [(s * .90, zn * .62, .30), (s * .98, zn * 1.05, .06), (s * 1.36, zn * 1.45, -.06), (s * 1.62, zn * 1.70, .02)], .030)
        zbiornik(K, (-.36, zn * 1.36, .36), (.36, zn * 1.36, .36), .18, 'grafit'); K.sk.pudlo((0, zn * 1.18, .36), (.42, .20, .22), 'kompozyt', .02)


def d_udo(K):
    S = czesc(loft([(-2.02, .50, .48, .02), (-1.78, .64, .58, .03), (-1.20, .76, .66, .02), (-.62, .80, .68, 0), (-.34, .66, .62, 0)], 5.8, .042), scieta((.62, .79, 0), (.25, .28, -1)), scieta((.62, -.79, 0), (.25, -.28, -1)), scieta((-.62, .79, 0), (-.23, .28, -1)), scieta((-.62, -.79, 0), (-.23, -.28, -1)), r=.02); dz = [pole(TYL, 0, -1.02, .34, .92, .06)]
    if K.lod == 0: dz += [plaska((.2, 0, 1), -1.80), plaska((-.2, 0, 1), -.62), klapaS(K, S, 'y+', 0, -1.02, .40, .44), pion(PRZOD, .15, -1.78, -.62), pion(PRZOD, -.15, -1.78, -.62)]; sruby(K, S, rzad('y+', -.21, -.74, -.21, -1.62, 4) + rzad('y+', .25, -.74, .25, -1.62, 4) + rzad(PRZOD, 0, -.74, 0, -1.66, 4), .020)
    plytyM(K, S, suma(roz(odsun(S, -GM), pudelko((.40, .30, .88), .04, (-.36, 0, -1.02)), r=.02), tarcza([(0, 0), (0, -.70)], .30, .26, .46), r=.03), dz, szare=lambda p: np.minimum(strona((.2, 0, 1), -1.80)(p), np.maximum(np.maximum(np.abs(p[1]) - .15, -p[0]), strona((-.2, 0, 1), -.62)(p))), R=1.2, c=(0, 0, -1.1), h=.0110, hr=.020)
    przegub(K, .405, .86, ile=14); K.bryla(suma(SY(tarcza([(0, -1.82), (0, -2.25)], .22, .245, .090, .395)), pudelko((.40, .72, .22), .04, (0, 0, -1.92)), r=.025), P3, .0105, R=.75, c=(0, 0, -2.05)); zaslepka(K, 0, -2.25, .440, .172); farbaM(K, S, '20', .17, 'y+', .0, -1.46)
    uchaS(K, (-.420, 0, -.62), .070, .13, .16); uchaS(K, (-.430, 0, -1.02), .070, .15, .16, y=(-.12, .12))
    wiazka(K, [(.18, -.36, -.30), (.24, -.42, -.60), (.22, -.43, -1.20), (.22, -.44, -1.74), (.30, -.44, -2.20)], 3, .062, .024, X, (.25, .55, .82))


def d_golen(K):
    S = czesc(loft([(-1.44, .66, .62, 0), (-1.28, .78, .72, 0), (-.80, .84, .78, 0), (-.34, .74, .68, 0), (-.06, .60, .58, 0)], 5.8, .042), scieta((.62, .79, 0), (.28, .31, -1)), scieta((.62, -.79, 0), (.28, -.31, -1)), scieta((-.62, .79, 0), (-.28, .31, -1)), scieta((-.62, -.79, 0), (-.28, -.31, -1)), r=.02); kol = walec(.385, 1.4, .02, os='y'); dz = [kol]; b0, b1 = -1.38, -1.20; pas = lambda p: np.maximum(p[2] - b1, b0 - p[2])
    if K.lod == 0: dz += [plaska((0, 0, 1), b0), plaska((0, 0, 1), b1), pion(PRZOD, 0, b1, -.46), klapaS(K, S, 'y+', 0, -.80, .36, .40), klapaS(K, S, TYL, 0, -1.02, .32, .16)]; sruby(K, S, rzad('y+', -.25, -.56, -.25, -1.08, 3) + rzad('y+', .25, -.56, .25, -1.08, 3) + rzad(PRZOD, -.18, -.56, -.18, -1.08, 3) + rzad(PRZOD, .18, -.56, .18, -1.08, 3), .020)
    plytyM(K, S, suma(roz(odsun(S, -GM), odsun(kol, -.03), r=.015), tarcza([(0, 0), (0, -.56)], .30, .26, .50), walec(.27, .22, .02, (0, 0, -1.50)), r=.025), dz, barwne=pas, szare=lambda p: p[2] - b0, R=1.05, c=(0, 0, -.75), h=.0110, hr=.020)
    przegub(K, .345, .70, ile=12); n = [44, 18, 8][K.lod]; prz = czesc(lambda p: np.abs(np.sqrt((p[0] + .02) ** 2 + (p[1] * .55) ** 2 + (p[2] * .9) ** 2) - .455) - .026, pole(PRZOD, 0, .03, .58, .64, .10), r=.014)
    if K.lod == 0: prz = roz(prz, lambda p: np.maximum(np.abs(np.abs(p[1]) - .15) - SM / 2, -p[0]), r=.007); sruby(K, prz, rogi(PRZOD, 0, .03, .43, .38), .020)
    K.bryla(prz, 'pancerz', .0105, R=.65, c=(.2, 0, 0))
    # goleń jak w podwoziu ciężkiego samolotu: gruba chromowana rura wchodzi w korpus, z tyłu nożyce, po bokach dwa siłowniki poziomujące stopę
    K.sk.obrotowa([(.315, -1.44), (.315, -1.60), (.290, -1.625), (.245, -1.625), (.235, -1.605)], n, ['szczotka', 'szczotka', ZP, 'czern'], kat=30, odwroc=True); K.sk.walec((0, 0, -2.20), .195, .66, n, 'chrom', denka=False); K.sk.obrotowa([(.255, -2.12), (.280, -2.14), (.280, -2.28), (.235, -2.34), (0, -2.34)], n, ['szczotka', 'szczotka', P3, P3], kat=30, odwroc=True)
    if K.lod < 2:
        for a, b in (((-.31, -1.52), (-.56, -1.86)), ((-.56, -1.86), (-.26, -2.20))): K.bryla(suma(*[tarcza([a, b], .055, .046, .044, y) for y in (-.125, .125)], tarcza([((a[0] * .55 + b[0] * .45), (a[1] * .55 + b[1] * .45)), ((a[0] * .45 + b[0] * .55), (a[1] * .45 + b[1] * .55))], .034, .034, .26), r=.010), P3, .0085, R=.45, c=((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2))
        for x, z in ((-.31, -1.52), (-.56, -1.86), (-.26, -2.20)): K.sk.walec((x, -.17, z), .032, .34, 12, 'chrom', 'y')
        for y in (-1, 1): K.silownik((.16, y * .30, -1.52), (.20, y * .34, -2.24), .046, cz=.50)
    uchaS(K, (-.470, 0, -.62), .070, .15, .16, y=(-.12, .12)); farbaM(K, S, 'TN', .11, 'y+', 0, -1.10)


def d_stopa(K):
    """Talerz jak pod dźwigiem: szeroka żebrowana czasza na przegubie kulowym i gruba karbowana guma."""
    n = [72, 28, 12][K.lod]; G = toczenie(wielokat([(0, .06), (.27, .06), (.36, -.02), (.42, -.12), (.69, -.235), (.745, -.27), (.745, -.33), (0, -.33)], .014)); ro = lambda p: np.sqrt(p[0] ** 2 + p[1] ** 2); dz = []
    if K.lod == 0: dz = [wkolo(pudelko((.50, SM, .6), .001, (.52, 0, -.1)), 6, faza=30), lambda p: np.maximum(np.abs(p[2] + .245) - SM / 2, .4 - ro(p))]
    plytyM(K, G, odsun(G, -GM), dz, barwne=lambda p: p[2] + .245, R=.95, c=(0, 0, -.15)); K.sk.obrotowa([(0, -.46), (.745, -.46), (.775, -.455), (.795, -.42), (.790, -.345), (.765, -.32), (0, -.32)], n, 'guma', kat=30); K.bryla(kula(.250), 'szczotka', .0100, R=.4)
    if K.lod < 2: K.bryla(wkolo(bok([(.28, -.02), (.40, .02), (.66, -.17), (.66, -.23), (.40, -.16)], .070, 0, .012), 6), P3, .0095, R=.95, c=(0, 0, -.1))
    if K.lod == 0:
        for i in range(12): t = 2 * PI * (i + .5) / 12; sr(K, (.60 * np.cos(t), .60 * np.sin(t), -.190), (.40 * np.cos(t), .40 * np.sin(t), .9), .019)
        for i in range(24):
            t = 2 * PI * i / 24
            with K.sk.wstaw((.782 * np.cos(t), .782 * np.sin(t), -.39), obrot(Z, np.degrees(t))): K.sk.pudlo((0, 0, 0), (.040, .10, .10), 'guma', .010)


def d_chwytnica(K):
    """Chwytnica kontenera: podłużnica, poprzeczki z zaczepami i blachami naprowadzającymi w narożach, cztery kolumny. Zero w górnej płaszczyźnie kontenera."""
    a, b, _ = W['kont']; l = K.lod; F = suma(pudelko((a - .5, .66, .34), .03, (0, 0, .23)), SX(pudelko((.44, b - .06, .34), .03, (a / 2 - .24, 0, .23))), pudelko((1.90, 1.46, .28), .04, (0, 0, .23)), r=.03); dz = []
    if l == 0: dz = [SX(kratka('z+', 1.76, 0, .90, .40, .11, .05, True)), SX(plaska((1, 0, 0), 1.02)), SX(plaska((1, 0, 0), 2.46)), SXY(plaska((0, 1, 0), .74))]; sruby(K, F, [q for s in (-1, 1) for q in rzad('z+', s * 1.14, -.24, s * 1.14, .24, 2) + rzad('z+', s * 2.36, -.24, s * 2.36, .24, 2)] + rogi('z+', 0, 0, 1.70, 1.26), .021)
    plytyM(K, F, odsun(F, -GM), dz, barwne=lambda p: 1.02 - np.abs(p[0]), R=3.3, h=.0120, hr=.026)
    for s in (-1, 1):
        for zn in (-1, 1):
            x, y = s * (a / 2 - .09), zn * (b / 2 - .09); K.bryla(suma(pudelko((.36, .34, .46), .030, (x - s * .05, y - zn * .04, .23)), pudelko((.46, .20, .16), .03, (x - s * .12, y - zn * .04, .40)), r=.02), P3, .0100, R=.45, c=(x, y, .2)); K.sk.walec((x, y, -.10), .045, .12, [16, 8, 5][l], 'chrom')
            K.bryla(suma(gdzie(pudelko((.035, .22, .42), .010), (s * (a / 2 + .075), y, -.02), obrot(Y, s * -14)), gdzie(pudelko((.22, .035, .42), .010), (x, zn * (b / 2 + .075), -.02), obrot(X, zn * 14)), r=.004), 'grafit', .0095, R=.5, c=(x, y, 0))
            if l == 0: [sr(K, (x - s * .05 + i * .11, y - zn * .04 + j * .11 - zn * .02, .462), Z, .018) for i in (-1, 1) for j in (-1, 1)]
    for x in (-.60, .60):
        for y in (-.46, .46): K.sk.walec((x, y, .30), .165, 1.40, [32, 12, 7][l], 'chrom', denka=False); K.sk.obrotowa([(.245, .34), (.245, .42), (.215, .47), (.165, .48)], [32, 12, 7][l], ['szczotka', 'szczotka', ZP], c=(x, y, 0), kat=30)
    K.sk.pudlo((0, 0, .42), (.62, .56, .14), 'kompozyt', .03)
    for zn in (-1, 1): waz(K, [(-.20, zn * .16, .40), (-.24, zn * .18, .70), (-.10, zn * .22, 1.0), (.06, zn * .20, 1.35), (.04, zn * .18, 1.62)], .030); waz(K, [(.28, zn * .12, .46), (.60, zn * .10, .44), (1.0, zn * .28, .43), (2.5, zn * .28, .43), (2.8, zn * .46, .42)], .024)
    for s in (-1, 1): reflektor(K, (s * (a / 2 - .02), 0, .23), (s, 0, -.2), .34, .13, ile=2)


def d_kontener(K):
    """Kontener 6,06 × 2,44 × 2,59 m; zero w środku górnej ściany."""
    a, b, h = W['kont']; l = K.lod; zs = -h / 2; S = pudelko((a, b, h), .02, (0, 0, zs)); fala = lambda t, k: np.clip(1.7 * np.cos(2 * PI * t / k), -1, 1) * .020; f = S; gz = lambda g: (lambda p: g([p[0], p[1], np.abs(p[2] - zs)]))
    if l < 2:
        w = .026 if l == 0 else .03; f0 = 1.0 if l == 0 else 0.0; pY, pX, pZ = prostokat(a - .34, h - .40, .02, (0, zs)), prostokat(b - .30, h - .40, .02, (0, zs)), prostokat(a - .34, b - .30, .02)
        wciecia = [lambda p: np.maximum(np.maximum(pY(p[0], p[2]), .1 - np.abs(p[1])), -(S(p) + w + f0 * fala(p[0], .30))), lambda p: np.maximum(np.maximum(pX(p[1], p[2]), p[0]), -(S(p) + w + f0 * fala(p[1], .26))), lambda p: np.maximum(np.maximum(pZ(p[0], p[1]), zs - p[2]), -(S(p) + .022 + f0 * .5 * fala(p[0], .30)))]
        if l == 0: wciecia.append(lambda p: np.maximum(np.maximum(np.abs(p[1]) - .011, np.abs(p[2] - zs) - h / 2 + .20), a / 2 - .05 - p[0]))
        f = roz(S, *wciecia, r=.006 if l == 0 else 0)
    K.bryla(f, 'skora', .0125, R=3.4, c=(0, 0, zs))
    ram = suma(pudelko((.13, .13, h), .015, (a / 2 - .05, b / 2 - .05, 0)), pudelko((a, .10, .13), .015, (0, b / 2 - .035, h / 2 - .055)), pudelko((.10, b, .13), .015, (a / 2 - .035, 0, h / 2 - .055)), pudelko((.20, .19, .16), .018, (a / 2 - .085, b / 2 - .08, h / 2 - .068)), r=.006)
    if l == 0: ram = roz(ram, walec(.036, .12, .004, (a / 2 - .085, b / 2, h / 2 - .068), 'y'), walec(.036, .12, .004, (a / 2, b / 2 - .08, h / 2 - .068), 'x'), r=.004)
    K.bryla(gz(SXY(ram)), 'kompozyt', .0120, R=3.4, c=(0, 0, zs))
    if l < 2:
        for y in (-.86, -.34, .34, .86):
            K.sk.walec((a / 2 + .035, y, -h + .12), .020, h - .24, [14, 6][l], 'szczotka'); K.sk.pudlo((a / 2 + .055, y - .12 * np.sign(y), -h * .55), (.02, .26, .045), 'szczotka', .006)
            for z in (-.25, -h / 2, -h + .30): K.sk.pudlo((a / 2 + .030, y, z), (.05, .11, .05), 'szczotka', .006)
        g, g2 = napis('TERRA NOVA', .42)[0], napis('TNLU 214 077 4', .115)[0]
        for zn in (-1, 1): sciana = lambda p, zn=zn: np.abs(zn * p[1] - b / 2 + .026) - .034; K.bryla(lambda p, zn=zn, q=sciana: np.maximum(g(-p[0] * zn, p[2] + 1.0), q(p)), 'farba', [.0095, .014][l], R=2.1, c=(0, zn * b / 2, -1.0), chowa=False); K.bryla(lambda p, zn=zn, q=sciana: np.maximum(g2(-p[0] * zn - 1.9, p[2] + .42), q(p)), 'farba', [.006, .010][l], R=.7, c=(-1.9 * zn, zn * b / 2, -.42), chowa=False)


BIO, KOL = (.070, .80, .80), (.070, .94, .92)                            # siłowniki biodra i kolana: promień, korpus, tłoczysko
d_bioS = lambda K: korpusS(K, BIO[0], BIO[1])
d_bioT = lambda K: tloczyskoS(K, BIO[0], BIO[2])
d_kolS = lambda K: korpusS(K, KOL[0], KOL[1], (-.12, .12))
d_kolT = lambda K: tloczyskoS(K, KOL[0], KOL[2], (-.12, .12))
