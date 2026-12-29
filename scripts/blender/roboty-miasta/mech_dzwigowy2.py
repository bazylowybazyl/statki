# ROBOTY MIASTA — MECH: DŹWIGOWY SZEROKI (wersja ulepszona, dwa kontenery obok siebie). Ta sama rodzina co Dźwigowy A, ale poszerzona, nie przeskalowana: pancerz jest szerszy niż
# dłuższy, ma dodatkowy rząd płyt środkowych i dłuższy pas czujników. Nad biodrami biegną dwa skrzydła, a między nimi z przodu i z tyłu są wycięcia, z których wystają końce
# kontenerów (widać je z kamery gry). Nogi, chwytnica i kontener to te same kości co w zwykłym, nogi większe o `NOGA`. Przedrostek kości `w_`.
import numpy as np
from siatka import A, PI, norm
from sdf import (czesc, gdzie, odsun, prostokat, pudelko, roz, suma, symetria, walec)
from kosci import Kosc, rama
from elementy import *
import mech_dzwigowy as MD
from mech_skorupy import (FUGA, GS, antena, beben, farbaZ, glebia, kaptur, kopula, listwa, nad, obrys, pas_czujnikow, pod, sciany, uchwyty, wiatrak, wsun, wycinek, zaluzja)

# `odstep`: środek kontenera od osi maszyny; `noga`: o ile większe nogi; `hak`: górna ściana kontenera pod osią bioder z ładunkiem, `hakPusty` bez niego
NOGA = 1.12
W = dict(MD.W, biodro=5.05, bio=(2.05, 3.46), udo=2.25 * NOGA, golen=2.35 * NOGA, kostka=.46 * NOGA, stopa=(2.36, 3.70), wys=.46, krok=3.20, krokZ=2.80, predkosc=2.2, wzrost=7.0, hak=-1.60, hakPusty=-1.05, odstep=1.40, noga=NOGA)
X0, GY, YK = *W['bio'], W['odstep']
SXY = lambda f: symetria(symetria(f, 0), 1)
BOK = lambda f: symetria(f, 1)

# pancerz (`P`, od przodu do tyłu) i lewe skrzydło nad biodrami (`S`, cały obrys)
P = obrys([(2.46, .92), (2.30, 1.98), (1.96, 2.82), (1.18, 3.98), (-1.14, 3.98), (-1.94, 2.82), (-2.24, 1.98), (-2.38, 1.00)])
S = [(3.06, 3.04), (2.92, 3.56), (2.34, 3.96), (1.22, 4.14), (-1.22, 4.14), (-2.34, 3.96), (-2.88, 3.56), (-3.00, 3.04), (-2.78, 2.74), (2.84, 2.74)]


def _barki(K, zg, zb, barwa=.17):
    """Cztery barki jak w wersji A, większe razem z nogami i osadzone szerzej."""
    l, q = K.lod, NOGA; r0, w0 = .475 * q, .92 * q
    kie = SXY(suma(walec(r0, w0, .02, (X0, GY, 0), 'y'), pudelko((1.02 * q, w0, .9 * q), .06, (X0, GY, -.52 * q)), r=.02)); otw = SXY(walec(.355 * q, .5, .012, (X0, GY + .60, 0), 'y'))
    B = czesc(pudelko((1.36 * q, 1.18 * q, zg - zb), .06, (X0, GY + .02, (zg + zb) / 2)), scieta((.60, 0, .80), (X0 + .67 * q, 0, zg - .26)), scieta((0, .60, .80), (0, GY + .60 * q, zg - .28)), scieta((.70, .70, 0), (X0 + .67 * q, GY + .34 * q, 0)), scieta((.80, 0, -.60), (X0 + .67 * q, 0, zb + .10)), r=.035)
    G = SXY(suma(B, tarcza([(X0, 0), (X0, zg - .60)], .50 * q, .53 * q, .15, GY + .535 * q, .03), tarcza([(X0, 0), (X0, zg - .60)], .50 * q, .53 * q, .12, GY - .52 * q, .02), r=.03)); dz = [kie, otw]; d0 = .60 * (X0 + .67 * q) + .80 * (zg - .26)
    if l == 0: dz += [SXY(plaska((.60, 0, .80), d0 - barwa, SM)), SXY(plaska((1, 0, 0), X0 - .30))]; sruby(K, G, [u for zn in ('y+', 'y-') for s in (-1, 1) for t in np.radians([205, 245, 295, 335]) for u in rzad(zn, s * (X0 + .48 * np.cos(t)), .48 * np.sin(t), s * (X0 + .48 * np.cos(t)), .48 * np.sin(t), 1)], .021)
    plytyM(K, G, roz(odsun(G, -GM), odsun(kie, -.012), odsun(otw, .006), r=.012), dz, barwne=lambda p: d0 - barwa - .60 * np.abs(p[0]) - .80 * p[2], R=4.4, h=.0140, hr=.028)
    for s in (-1, 1):
        for zn in (-1, 1):
            K.sk.walec((s * X0, zn * GY - .50, 0), .22, 1.0, [28, 12, 6][l], 'szczotka', 'y', .01); m = A(s * (X0 + .69 * q), zn * (GY + .02), (zg + zb) / 2 - .06)
            if s > 0: reflektor(K, m, (1, 0, -.22), .50, .14, ile=2)
            else: K.sk.pudlo(tuple(m), (.04, .46, .12), 'kloszTyl', .008 if l < 2 else 0, 'tylne', 1.0)


def _spod(K, zs, dlug):
    """Pod pancerzem: skrzynia z dwoma korytami na trawersy i belką między nimi, prowadnice ośmiu kolumn, konsole siłowników, lampy w dół i liny."""
    l = K.lod; kory = BOK(pudelko((8, 2.54, .62), .05, (0, YK, -.34))); T = roz(pudelko((2 * dlug, 5.86, zs + .42), .05, (0, 0, zs / 2 - .03)), kory, r=.03); K.bryla(T, 'kompozyt', .022, R=3.3, c=(0, 0, .1))
    x1 = X0 - 1.10 * NOGA; kon = SXY(suma(pudelko((.44, .92, .18), .03, (x1, GY - .20, zs - .04)), pudelko((.38, .50, zs + .12), .03, (x1, GY, zs / 2 + .01)), r=.03)); K.bryla(kon, P3, .0140, R=4.0)
    # między korytami biegnie podłużnica, po której jeżdżą obie trawersy
    B = roz(pudelko((2 * dlug + 1.5, .17, .30), .02, (0, 0, -.30)), *([gdzie(pudelko((.34, .5, .13), .04), (x, 0, -.30)) for x in np.arange(-1.9, 2.0, .62)] if l < 2 else []), r=.01); K.bryla(B, 'pancerzSzary', .0130, R=2.7, c=(0, 0, -.3))
    for y0 in (-YK, YK):
        for x in (-.60, .60):
            for y in (-.46, .46): K.sk.obrotowa([(.225, .06), (.225, -.36), (.262, -.39), (.262, -.48), (.240, -.52), (.185, -.52), (.174, -.46)], [36, 14, 7][l], ['pancerz', 'szczotka', ZP, 'szczotka', 'szczotka', 'czern'], c=(x, y0 + y, 0), kat=30, odwroc=True)
    for zn in (-1, 1):
        for s in (-1, 1): uchaS(K, (s * x1, zn * GY, -.115 * NOGA), .078, .145, .18, (0, 0, -1)); reflektor(K, (s * 1.40, zn * 2.80, -.245), (0, zn * -.25, -1), .32, .14, X); waz(K, [(s * 1.10, zn * 2.90, zs - .12), (s * 1.24, zn * 3.04, -.02), (s * 1.46, zn * 3.16, -.12), (s * 1.64, zn * 3.24, .02)], .034)


def _czolo(K, kier, z0, z1, zj, pola, wch=.13, szer=2.60, kat=126, barwne=None, strefy=()):
    """Przód albo tył między skrzydłami: pas czujników pod okapem, a pod nim żuchwa z płyt."""
    J = sciany(wsun(P, wch), [(0, 90), (zj + .12, kat)], .03, (pod(z0), nad(zj), lambda p: np.abs(p[1]) - szer, lambda p: 1.05 - kier * p[0])); dz = []; odc = wycinek(wsun(P, wch + .13), (0, 1, szer - .02), (0, -1, szer - .02), (-kier, 0, -1.05), kier=kier)
    if K.lod == 0: dz = [plaska((0, 1, 0), y) for y in sorted({round(float(q[1]), 3) for s in odc for q in s if abs(q[1]) < szer - .1})]
    plytyM(K, J, odsun(J, -GM), dz, barwne=barwne, strefy=strefy, R=2.95, c=(kier * 1.9, 0, 0), h=.0125, hr=.024); pas_czujnikow(K, odc, z0, z1, pola); return J


def w_korpus(K):
    l = K.lod; C = sciany(P, [(0, 90), (boki_([.58, .60, .62, .62, .62, .61, .60], .60, .57), boki_([18, 23, 26, 26, 26, 24, 22], 21, 16.5))], .055, (kopula(1.47, -.10, .022, .036), nad(.50))); Wl = sciany(S, [(0, 90), ([.58, .60, .62, .62, .62, .60, .58, .58, .60, .58], [24, 27, 27, 27, 27, 27, 24, 30, 42, 30])], .05, (nad(.47),))
    prz, tyl = glebia(P, (15, 0, 14)), glebia(P, (7, 6, 8)); szpic = glebia(S, (0, 1, 9)); ogon = glebia(S, (6, 7, 5)); wsk = lambda g: (lambda p: g([p[0], np.abs(p[1]), p[2]])); szpic, ogon = wsk(szpic), wsk(ogon)
    p1 = lambda p: np.abs(p[1]) - .54 - .045 * (2.4 - p[0]); p2 = lambda p: np.abs(p[1]) - 1.80 - .060 * (2.4 - p[0]); gr = lambda p: np.abs(p[1]) - 2.90
    # trzy rzędy płyt: środkowy leży najwyżej, drugi niżej, a skrzydła nachodzą na nie z boku
    S0 = suma(C, BOK(Wl), r=.02); H = suma(S0, czesc(odsun(S0, .055), lambda p: p1(p) + .05, lambda p: p[0] - 1.46, lambda p: -1.40 - p[0], nad(.9), r=.018), czesc(odsun(S0, .028), lambda p: p2(p) + .05, lambda p: p[0] - 1.02, lambda p: -1.22 - p[0], nad(.8), r=.012))
    # na pancerzu szwy biegną między rzędami, na skrzydłach tylko w poprzek
    na_c = lambda f: (lambda p: np.maximum(f(p), gr(p))); na_s = lambda f: (lambda p: np.maximum(f(p), -gr(p)))
    dz = [na_c(lambda p: np.abs(p1(p)) - FUGA / 2), na_c(lambda p: np.abs(p2(p)) - FUGA / 2), lambda p: np.abs(gr(p)) - FUGA / 2, na_c(plaska((1, 0, 0), 1.06, FUGA)), na_c(lambda p: np.maximum(np.abs(p[0] + 1.26) - FUGA / 2, .7 - p[2])), na_s(plaska((1, 0, 0), .62, FUGA)), na_s(plaska((1, 0, 0), -.74, FUGA)),
          na_c(lambda p: np.abs(prz(p) - .36) - FUGA / 2), na_c(lambda p: np.abs(tyl(p) - .30) - FUGA / 2), na_s(lambda p: np.abs(szpic(p) - .40) - FUGA / 2), na_s(lambda p: np.abs(ogon(p) - .34) - FUGA / 2)]
    for zn in (-1, 1): wiatrak(K, H, -1.62, zn * 1.12, .34, dz); wiatrak(K, H, -1.52, zn * 2.12, .30, dz); zaluzja(K, H, -.36, zn * 1.30, .82, .50, 8, dz); zaluzja(K, H, -.36, zn * 2.36, .70, .40, 7, dz)
    if l == 0: dz += [klapaS(K, H, 'z+', -.96, 0, .44, .80), SY(klapaS(K, H, 'z+', .56, 1.24, .60, .44)), SY(klapaS(K, H, 'z+', .52, 2.36, .56, .40)), SY(klapaS(K, H, 'z+', -1.24, 3.42, .50, .30))]; sruby(K, H, [q for zn in (-1, 1) for q in rzad('z+', 1.30, zn * .52, -1.10, zn * .62, 6) + rzad('z+', .90, zn * 1.02, .90, zn * 1.74, 4) + rzad('z+', .90, zn * 2.06, .90, zn * 2.74, 3) + rzad('z+', -1.10, zn * .86, -1.10, zn * 1.88, 4) + rzad('z+', 1.60, zn * 3.12, -2.00, zn * 3.12, 7)], .022)
    warga = lambda p: np.where(gr(p) < 0, np.minimum(prz(p) - .36, tyl(p) - .30), np.minimum(szpic(p) - .40, ogon(p) - .34)); paski = lambda p: np.maximum(np.where(gr(p) < 0, tyl(p) - .30, ogon(p) - .34), np.abs((p[1] + p[0] + 40) % .40 - .20) * .7071 - .071)
    plytyM(K, H, odsun(H, -GS), dz, strefy=[('grafit', paski)], barwne=warga, R=4.7, c=(0, 0, .9), h=.0150, hr=.032)
    farbaZ(K, H, '20', 1.02, .42, 0); farbaZ(K, H, 'II', .46, -.44, 0); [farbaZ(K, H, 'TERRA NOVA', .34, -.06, zn * 3.72, -90 * zn, naciag=1.12) for zn in (-1, 1)]
    listwa(K, H, wycinek(wsun(P, .18), (-1, 0, -1.90), (0, 1, 2.62), (0, -1, 2.62))); [listwa(K, H, wycinek([(x, zn * y) for x, y in (wsun(S, .20) if zn > 0 else wsun(S, .20)[::-1])], (-1, 0, -2.45), (0, -zn, -3.0)), .050, .06) for zn in (-1, 1)]
    for zn in (-1, 1):
        kaptur(K, H, 1.66, zn * .44); kaptur(K, H, 1.42, zn * 2.24, (.40, .38, .110)); antena(K, szczyt(K, H, -2.10, zn * 3.30)[0], .92); q, n = szczyt(K, H, -1.60, zn * 3.44); kogut(K, q, Z, .090); q, n = szczyt(K, H, 1.90, zn * 3.40); kogut(K, q, Z, .075)
        uchwyty(K, H, [(1.00, zn * 1.60), (.45, zn * 1.64), (-.10, zn * 1.66)]); uchwyty(K, H, [(.45, zn * 3.16), (0, zn * 3.16), (-.55, zn * 3.16)])
    # pod okapem: barki, bębny lin po bokach, przód i tył
    _barki(K, .70, .06); _spod(K, .50, 1.92)
    for zn in (-1, 1): beben(K, (0, zn * (GY + .06), .10), .34, 1.12, zwoje=17); K.bryla(SX(suma(pudelko((.17, .70, .70), .03, (.69, zn * (GY + .02), .18)), pudelko((.15, .46, .34), .03, (.82, zn * (GY + .02), .08)), r=.02)), 'kompozyt', .0135, R=1.1, c=(0, zn * (GY + .02), .2))
    J = _czolo(K, 1, .18, .51, -.12, ['s', 'sl', 'soos', 'ls', 's'], barwne=lambda p: 1.62 - np.abs(p[1]), strefy=[('grafit', lambda p: np.maximum(1.62 - np.abs(p[1]), np.abs((np.abs(p[1]) + p[2] + 40) % .28 - .14) * .7071 - .050))]); farbaM(K, J, 'TERRA NOVA', .125, 'x+', 0, .10)
    _czolo(K, -1, .22, .51, -.08, ['t', 'l', 'tsst', 'l', 't'])


def boki_(L, tyl, przod): return [*L, tyl, *L[::-1], przod]              # wartości na krawędzie obrysu z lewej połowy
