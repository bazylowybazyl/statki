# WIELKA KOLEJKA · wagony „Golfsztromu” w ramie toru: x do przodu, y w bok, z w górę, zero na wysokości głów pasażerów.
# 22 × 27 m, 128 miejsc; dziób otwarty jak u łodzi (burty wysoko, pokład nisko), koniec z czerwoną listwą. Wygląd: `sklad.png`, `fotel.png` projektu.
import sys
from pathlib import Path
import numpy as np
from ksztalty import *

REFLEKTOR = (1.0, .84, .62, 1.0)                     # kod 1: najjaśniejsze światło (barwa × 2,94)
DL, SZ, NOS, PRZERWA = 22.0, 27.0, 15.0, 5.0
P_BOK = SZ / 2
RZEDY = np.arange(-DL / 2 + 2.2, DL / 2 - 1.2, 2.4)                                         # jak `pasazerowie.rzedy`
MIEJSCA = np.concatenate([np.arange(-7, 1) * 1.28 - 1.05, np.arange(0, 8) * 1.28 + 1.05])   # jak `pasazerowie.MIEJSCA`
POKLAD = -1.70
# Przekrój burty: (ułamek połowy szerokości, wysokość, barwa pasa do następnego punktu, ostra krawędź na początku pasa)
BURTA = [(.44, -10.95, GRAFIT, 1), (.66, -10.75, KORAL_C, 1), (.845, -10.0, KORAL_C, 0), (.905, -9.25, ZAR, 1), (.945, -8.05, MOSIADZ, 1), (.962, -7.75, SZYBA, 1), (.996, -5.15, ZLOTO, 1), (1.006, -4.70, KORAL_C, 1), (1.014, -3.15, KORAL_C, 0), (1.002, -1.62, BIEL, 1), (.998, -.72, BIEL, 0), (.972, -.36, BIEL, 0), (.928, -.36, BIEL, 0), (.905, -.80, WNETRZE, 1), (.900, POKLAD, None, 1)]


def _burty(b, xs, szer, opad=None, dno=None, profil=BURTA):
    """Obie burty wzdłuż stacji `xs` o ułamku szerokości `szer`. opad — o ile schodzi relings, dno — o ile podnosi się spód (dziób)."""
    xs, szer = np.asarray(xs, float), np.asarray(szer, float); opad = np.zeros(len(xs)) if opad is None else opad; dno = np.zeros(len(xs)) if dno is None else dno; y = np.array([p[0] for p in profil]) * P_BOK; z = np.array([p[1] for p in profil])
    f = np.clip((z + 10.95) / 10.6, 0, 1); H = z[None] - opad[:, None] * f[None] ** 1.15 + dno[:, None] * (1 - f[None]) ** 1.3; Y = y[None] * szer[:, None]; kol = np.array([p[2] for p in profil[:-1]], float); par = np.zeros((len(profil) - 1, 4, 2))
    for j, p in enumerate(profil[:-1]):
        if p[2] == ZAR: h = profil[j + 1][1] - p[1]; par[j] = [linia(0, -1, h), linia(0, 1, h)][0], linia(0, -1, h), linia(0, 1, h), linia(0, 1, h)
    kier = 1 if xs[-1] > xs[0] else -1
    for z_ in (-1, 1):
        P = np.stack([np.broadcast_to(xs[:, None], Y.shape), Y * z_, H], -1); dx = np.gradient(P, axis=0) if len(xs) > 2 else np.repeat(P[1:] - P[:1], 2, 0); m = len(profil)
        for j in range(m - 1):
            e = P[:, j + 1] - P[:, j]; pop = P[:, j] - P[:, j - 1] if j and not profil[j][3] else e; nas = P[:, j + 2] - P[:, j + 1] if j + 2 < m and not profil[j + 1][3] else e; na, nc = (-jedn(np.cross(dx[:, j + i], jedn(e) + jedn(o))) * z_ * kier for i, o in ((0, pop), (1, nas)))
            Q = np.stack([P[:-1, j], P[1:, j], P[1:, j + 1], P[:-1, j + 1]], 1); N = np.stack([na[:-1], na[1:], nc[1:], nc[:-1]], 1); b.czworokaty(Q, kol[j], np.broadcast_to(par[j], (len(Q), 4, 2)), N)


def _dno(b, x, w, h, kol=GRAFIT):
    """Spód między burtami wzdłuż stacji `x`: ułamek szerokości `w`, wysokość `h`."""
    x, w, h = np.broadcast_arrays(np.asarray(x, float), w, h); A = np.stack([np.column_stack([x, z * P_BOK * w, h]) for z in (-1, 1)]); b.czworokaty(np.stack([A[0, :-1], A[0, 1:], A[1, 1:], A[1, :-1]], 1), kol, od=(np.stack([(x[:-1] + x[1:]) / 2, 0 * x[1:], 0 * x[1:] - 5.0], 1)))


def _szczyt(b, x, szer, kier, kol=KORAL_C, opad=0.0, dno=0.0):
    """Ściana czołowa: obrys burty bez wnętrza, w niej wnęka przejścia, od środka oparcie w barwie wnętrza."""
    q = [(p[0] * P_BOK * szer, p[1]) for p in BURTA[:12]]; A = np.array([(x, y, h) for y, h in q] + [(x, -y, h) for y, h in q[::-1]]); b.denko(A, kol, (kier, 0, 0)); w = .895 * P_BOK * szer
    b.czworokaty([[(x - kier * .5, -w, POKLAD), (x - kier * .5, w, POKLAD), (x - kier * .5, w, -.36), (x - kier * .5, -w, -.36)], [(x - kier * .5, -w, -.36), (x - kier * .5, w, -.36), (x, w, -.36), (x, -w, -.36)]], [WNETRZE, BIEL], od=(x + kier * 9, 0, -9))
    o = .02 * kier; b.czworokaty([[(x + o, -3.4, -9.6), (x + o, 3.4, -9.6), (x + o, 3.0, -4.6), (x + o, -3.0, -4.6)]], GRAFIT, od=(0, 0, -6)); b.czworokaty([[(x + 2 * o, z * 5.0 - .5, -8.9), (x + 2 * o, z * 5.0 + .5, -8.9), (x + 2 * o, z * 5.0 + .5, -7.6), (x + 2 * o, z * 5.0 - .5, -7.6)] for z in (-1, 1)], KABINA, od=(0, 0, -6))


def _okna(b, x0=-DL / 2 + 1.5, x1=DL / 2 - 1.5, n=13):
    """Rząd okien pokładu dolnego: ciepłe szyby na ciemnym pasie."""
    xs = np.linspace(x0, x1, n)
    for z in (-1, 1): e = lambda x, a, h: (x, z * a * P_BOK, h); b.czworokaty([[e(x - .52, .974, -7.05), e(x + .52, .974, -7.05), e(x + .52, .993, -5.75), e(x - .52, .993, -5.75)] for x in xs], KABINA, od=(0, 0, -6))


def _luki(b, xs, n=17, r=.27):
    """Pałąki nad rzędami: pochylone do przodu, przy burtach stopa z mosiądzu."""
    f = np.linspace(.02, PI - .02, n)
    for x in xs:
        S = np.column_stack([x + 2.3 * np.sin(f), .955 * P_BOK * np.cos(f), -.45 + 6.2 * np.sin(f) ** .85]); b.rura(S, r * (1 + .7 * np.abs(np.cos(f)) ** 6), ZLOTO, 5, (False, False))


def _wozek(b, x, z, dokladny=True):
    """Wózek na szynie: jarzmo w kształcie litery C, koła u góry, z boku i od spodu, zastrzał do podwozia."""
    y0, h0 = z * 13.0, -12.5; n = 9; o = np.linspace(-.74 * PI, .74 * PI, n) if z > 0 else np.linspace(.26 * PI, 1.74 * PI, n); w = .95
    if dokladny:
        k = lambda r, e: np.column_stack([np.full(n, x + e), y0 + r * np.cos(o), h0 + r * np.sin(o)]); A, B, C, D = k(3.8, -w), k(3.8, w), k(2.9, w), k(2.9, -w); W = np.column_stack([0 * o, np.cos(o), np.sin(o)])
        pas = lambda p, q, kol, N: b.czworokaty(np.stack([p[:-1], p[1:], q[1:], q[:-1]], 1), kol, N=N if np.ndim(N) == 3 else np.broadcast_to(np.asarray(N, float), (n - 1, 4, 3)))
        pas(A, B, MOSIADZ, np.stack([W[:-1], W[1:], W[1:], W[:-1]], 1)); pas(B, C, ZLOTO, (1, 0, 0)); pas(D, A, ZLOTO, (-1, 0, 0)); pas(C, D, GRAFIT, -np.stack([W[:-1], W[1:], W[1:], W[:-1]], 1)); [b.czworokaty([[A[i], B[i], C[i], D[i]]], ZLOTO) for i in (0, -1)]
        f = np.linspace(0, 2 * PI, 9)[:-1] + PI / 8
        for dx in (-2.45, 2.45):
            for sy, sh, os_ in ((0, 3.3, 'y'), (0, -3.25, 'y'), (z * 3.3, 0, 'z')):
                r, g = 1.32, .85; s = np.array([x + dx, y0 + sy, h0 + sh]); u, v, t = (np.array([1., 0, 0]), np.array([0, 0, 1.]), np.array([0, 1., 0])) if os_ == 'y' else (np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([0, 0, 1.])); W = np.cos(f)[:, None] * u + np.sin(f)[:, None] * v; P0, P1 = s + W * r - t * g, s + W * r + t * g; N = np.stack([W, np.roll(W, -1, 0), np.roll(W, -1, 0), W], 1); b.czworokaty(np.stack([P0, np.roll(P0, -1, 0), np.roll(P1, -1, 0), P1], 1), GRAFIT, (0, 0), N)
                for e, zn in ((P0, -1), (P1, 1)):
                    b.denko(e, (.46, .44, .40, 0.), t * zn)
        b.pudlo((x, y0 - z * 2.1, h0 + 4.4), (1.9, 3.6, 1.5), MOSIADZ); [b.czworokaty([[(x - 3.9, y0 + z * a, h0 + h - .3), (x + 3.9, y0 + z * a, h0 + h - .3), (x + 3.9, y0 + z * a, h0 + h + .3), (x - 3.9, y0 + z * a, h0 + h + .3)]], ZLOTO, N=np.broadcast_to((0, zn, 0.), (1, 4, 3))) for a, h in ((1.95, 3.3), (2.2, -2.6)) for zn in (-1, 1)]
    else:
        for e, h, wys, kol in ((3.8, h0 + 2.6, 3.0, MOSIADZ), (3.6, h0 - 3.0, 2.0, GRAFIT)): y1 = y0 + z * 3.4; y2 = y0 - z * 2.6; b.czworokaty([[(x - e, y1, h - wys / 2), (x + e, y1, h - wys / 2), (x + e, y1, h + wys / 2), (x - e, y1, h + wys / 2)], *[[(x + q * e, y1, h - wys / 2), (x + q * e, y2, h - wys / 2), (x + q * e, y2, h + wys / 2), (x + q * e, y1, h + wys / 2)] for q in (-1, 1)], *[[(x - e, y1, h + q * wys / 2), (x + e, y1, h + q * wys / 2), (x + e, y2, h + q * wys / 2), (x - e, y2, h + q * wys / 2)] for q in (-1, 1)], [(x - e, y2, h - wys / 2), (x + e, y2, h - wys / 2), (x + e, y2, h + wys / 2), (x - e, y2, h + wys / 2)]], kol, od=(x, (y1 + y2) / 2, h))


def _przegub(b, od, do, n=8):
    """Połowa przegubu między wagonami: mieszek ze złotymi pierścieniami. PRZEGUB: shader dociąga go do sąsiedniego wagonu."""
    x = np.array([0, .28, .30, .52, .54, 1.0]) * (do - od) + od; r = np.array([1.9, 2.0, 2.7, 2.7, 2.0, 2.1]); f = np.linspace(0, 2 * PI, n, endpoint=False) + PI / n; P = np.stack([np.column_stack([np.full(n, a), c * 1.35 * np.cos(f), -7.0 + c * np.sin(f)]) for a, c in zip(x, r)]); t = (x - od) / (do - od); kol = np.broadcast_to(np.array([GRAFIT, ZLOTO, ZLOTO, ZLOTO, GRAFIT], float)[:, None], (5, n, 4))
    I = np.arange(n); J = (I + 1) % n
    for i in range(5):
        e = P[i + 1] - P[i]; Q = np.stack([P[i][I], P[i][J], P[i + 1][J], P[i + 1][I]], 1); W = np.column_stack([np.zeros(n), np.cos(f), np.sin(f)]); pion = abs(r[i + 1] - r[i]) > .5; N = np.broadcast_to(np.array([np.sign(r[i] - r[i + 1]) * np.sign(do - od), 0, 0.]), (n, 4, 3)) if pion else np.stack([W[I], W[J], W[J], W[I]], 1); p = np.array([(PRZEGUB, t[i] * 1000), (PRZEGUB, t[i] * 1000), (PRZEGUB, t[i + 1] * 1000), (PRZEGUB, t[i + 1] * 1000)]); b.czworokaty(Q, kol[i], np.broadcast_to(p, (n, 4, 2)), N)


def _poklad(b, x0=-DL / 2, x1=DL / 2):
    w = .90 * P_BOK; b.czworokaty([[(x0, -w, POKLAD), (x1, -w, POKLAD), (x1, w, POKLAD), (x0, w, POKLAD)], [(x0, -6.0, -10.95), (x1, -6.0, -10.95), (x1, 6.0, -10.95), (x0, 6.0, -10.95)]], [(.052, .047, .050, .06), GRAFIT], N=np.broadcast_to(np.array([[0, 0, 1.], [0, 0, -1.]])[:, None], (2, 4, 3)))
    b.czworokaty([[(x0 + .4, z * .46, POKLAD + .02), (x1 - .4, z * .46, POKLAD + .02), (x1 - .4, z * .62, POKLAD + .02), (x0 + .4, z * .62, POKLAD + .02)] for z in (-1, 1)], (1.0, .42, .16, .81), od=(0, 0, -9))


def _tlum(b, co=1):
    """Pasażerowie z daleka (ponad 300 m): rząd głów i ramion. Barwę osoby losuje shader z numeru rzędu i miejsca (TLUM)."""
    for i, x in enumerate(RZEDY[::co]):
        for z in (-1, 1):
            y0, y1 = z * .42, z * 10.7; p = (TLUM, i * co + (0 if z < 0 else 8)); G = [(x - .30, y0, -.36), (x + .10, y0, -.36), (x + .10, y1, -.36), (x - .30, y1, -.36)]; b.czworokaty([G, [(x + .22, y0, -1.25), (x + .22, y1, -1.25), G[2], G[1]], [(x - .42, y0, -1.30), (x - .42, y1, -1.30), G[3], G[0]]], (.42, .30, .26, 0.), p, np.broadcast_to(np.array([[0, 0, 1.], [.9, 0, .4], [-.9, 0, .4]])[:, None], (3, 4, 3)))


def _dziob(b, n=9):
    """Dziób: burty zbiegają się łukiem, relings opada, spód się podnosi. Pokład wklęsły, żeby z foteli było widać tor."""
    u = np.linspace(0, 1, n) ** .82; x = DL / 2 + u * NOS; w = np.sqrt(np.clip(1 - (u * .985) ** 2.3, 0, 1)); op = 5.0 * u ** 1.25; dn = 2.6 * u ** 1.8; _burty(b, x, w, op, dn, BURTA[:13] + [(.915, -.55, BIEL, 1), (.90, -.62, None, 1)]); _dno(b, x, BURTA[0][0] * w, BURTA[0][1] + dn)
    v = np.linspace(-1, 1, 10); wn = 1.14 * (1 - .55 * u); P = np.stack([np.column_stack([np.full(len(v), a), v * .915 * P_BOK * q, -.52 - o - g * (1 - np.abs(v) ** 2.6)]) for a, q, o, g in zip(x, w, op, wn)]); b.plat(P, BIEL, zn=(18.0, 0, -60.0))
    for y0, y1, kol in ((-.035, .035, ZLOTO), (-.46, -.43, CIEPLE), (.43, .46, CIEPLE)):                    # grzbiet pokładu i dwie linie światła
        z = lambda v_, o, g: -.44 - o - g * (1 - abs(v_) ** 2.6); Q = [[(x[i], y0 * P_BOK * w[i], z(y0, op[i], wn[i])), (x[i + 1], y0 * P_BOK * w[i + 1], z(y0, op[i + 1], wn[i + 1])), (x[i + 1], y1 * P_BOK * w[i + 1], z(y1, op[i + 1], wn[i + 1])), (x[i], y1 * P_BOK * w[i], z(y1, op[i], wn[i]))] for i in range(n - 1)]; b.czworokaty(Q, kol, N=np.broadcast_to((0, 0, 1.), (n - 1, 4, 3)))
    f_ = np.clip((np.array([p[1] for p in BURTA[:13]]) + 10.95) / 10.6, 0, 1); q = [(p[0] * P_BOK * w[-1], p[1] - op[-1] * e ** 1.15 + dn[-1] * (1 - e) ** 1.3) for p, e in zip(BURTA[:13], f_)]; b.denko(np.array([(x[-1], y, h) for y, h in q] + [(x[-1], -y, h) for y, h in q[::-1]]), KORAL_C, (1, 0, 0))      # czoło dziobu
    b.czworokaty([[(x[-1] + .04, -1.0 * q[4][0], q[7][1] - .55), (x[-1] + .04, q[4][0], q[7][1] - .55), (x[-1] + .04, q[4][0], q[7][1] + .35), (x[-1] + .04, -1.0 * q[4][0], q[7][1] + .35)]], REFLEKTOR, od=(0, 0, -5))
    # próg przed pierwszym rzędem i reling
    q = np.linspace(-1, 1, 11); R = np.column_stack([DL / 2 - 1.9 + 1.3 * (1 - q * q), .885 * P_BOK * q, 0 * q - .72]); b.rura(R, .11, ZLOTO, 4, (False, False)); b.czworokaty([[(DL / 2, -.905 * P_BOK, POKLAD), (DL / 2, .905 * P_BOK, POKLAD), (DL / 2, .905 * P_BOK, -.62), (DL / 2, -.905 * P_BOK, -.62)]], WNETRZE, N=np.broadcast_to((-1., 0, 0), (1, 4, 3)))
    # reflektory: dwie listwy światła zbiegają się na czole i grubieją ku niemu
    i = np.arange(3, n); f = lambda k, e: np.column_stack([x[k] + .05, e[0] * (1.022 * P_BOK * w[k] + .06), -3.4 - op[k] * .78 + e[1] * (.10 + .34 * (u[k] ** 2))])
    for z in (-1, 1): A, B = f(i, (z, -1)), f(i, (z, 1)); b.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), REFLEKTOR, N=np.broadcast_to(jedn((.5, z, 0)), (len(i) - 1, 4, 3)))


def _rufa(b):
    """Koniec składu: krótka rufa z czerwoną listwą przez całą szerokość i dwiema lampami."""
    u = np.array([0, .35, .7, 1.0]); x = -DL / 2 - 2.6 * u; w = .90 - .16 * u ** 2; op = .9 * u ** 1.6; dn = 1.6 * u; _burty(b, x, w, op, dn, BURTA[:12] + [(.90, -.36, None, 1)]); _dno(b, x, BURTA[0][0] * w, BURTA[0][1] + dn); k = -1; q = [(p[0] * P_BOK * w[k], p[1] - op[k] * np.clip((p[1] + 10.95) / 10.6, 0, 1) ** 1.15 + dn[k] * (1 - np.clip((p[1] + 10.95) / 10.6, 0, 1)) ** 1.3) for p in BURTA[:12]]; A = np.array([(x[k], y, h) for y, h in q] + [(x[k], -y, h) for y, h in q[::-1]]); b.denko(A, KORAL_C, (-1, 0, 0))
    b.czworokaty([[(x[i], -.9 * P_BOK * w[i], -.36 - op[i]), (x[i + 1], -.9 * P_BOK * w[i + 1], -.36 - op[i + 1]), (x[i + 1], .9 * P_BOK * w[i + 1], -.36 - op[i + 1]), (x[i], .9 * P_BOK * w[i], -.36 - op[i])] for i in range(3)], BIEL, od=(-12, 0, -9))
    e = x[k] - .03; W = P_BOK * w[k]; b.czworokaty([[(e, -.86 * W, -5.6), (e, .86 * W, -5.6), (e, .86 * W, -4.4), (e, -.86 * W, -4.4)]], CZERWONE, np.array([[linia(0, -1, 1.2), linia(0, -1, 1.2), linia(0, 1, 1.2), linia(0, 1, 1.2)]], float), N=np.broadcast_to((-1., 0, 0), (1, 4, 3)))
    for z in (-1, 1): f = np.linspace(0, 2 * PI, 9)[:-1]; b.denko(np.column_stack([np.full(8, e), z * .62 * W + 1.1 * np.cos(f), -7.2 + 1.1 * np.sin(f)]), CZERWONE, (-1, 0, 0))


def wagon(rodzaj='srodek', poziom=0):
    b = Zbior(); przod, tyl = rodzaj == 'dziob', rodzaj == 'koniec'; h = DL / 2
    if poziom == 0:
        xs = [-h, -h + .5, -h + 1.8, *([h - 1.8, h - .5, h] if not przod else [h])]; w = [.90, .965, 1.0, *([1.0, .965, .90] if not przod else [1.0])]; _burty(b, xs, w); _szczyt(b, -h, .90, -1) if not tyl else _rufa(b)
        if not przod: _szczyt(b, h, .90, 1); _przegub(b, h, h + PRZERWA / 2)
        else: _dziob(b)
        if not tyl: _przegub(b, -h, -h - PRZERWA / 2)
        else: b.czworokaty([[(-h + .5, -.80 * P_BOK, POKLAD), (-h + .5, .80 * P_BOK, POKLAD), (-h + .5, .80 * P_BOK, -.36), (-h + .5, -.80 * P_BOK, -.36)]], WNETRZE, N=np.broadcast_to((1., 0, 0), (1, 4, 3)))
        _okna(b); _luki(b, (-8.6, -1.3, 6.0) if przod else (-8.6, 2.0)); _poklad(b); [_wozek(b, x, z) for x in (-.32 * DL, .32 * DL) for z in (-1, 1)]
        return b
    if poziom == 1:
        prof = [(.60, -10.9, KORAL_C, 1), (.90, -9.3, ZAR, 1), (.945, -8.0, tuple(np.array(SZYBA) * (.55, .55, .55, 0) + np.array((.36, .24, .13, 0.))), 1), (1.0, -4.9, KORAL_C, 1), (1.004, -1.6, BIEL, 1), (.95, -.36, BIEL, 0), (.90, -.62, None, 1)]
        _burty(b, [-h, h], [.96, .96 if not przod else 1.0], profil=prof); _dno(b, [-h, h], [.576, .576 if not przod else .60], -10.9)
        if przod: u = np.array([0, .35, .68, .90, 1.0]); _burty(b, h + u * NOS, np.sqrt(np.clip(1 - (u * .985) ** 2.3, 0, 1)), 5.0 * u ** 1.25, 2.6 * u ** 1.8, prof); _dno(b, h + u * NOS, .60 * np.sqrt(np.clip(1 - (u * .985) ** 2.3, 0, 1)), -10.9 + 2.6 * u ** 1.8); w = np.sqrt(np.clip(1 - (u * .985) ** 2.3, 0, 1)); P = np.stack([np.column_stack([np.full(3, h + a * NOS), np.array([-.9, 0, .9]) * P_BOK * q, np.array([0, -1.2 * (1 - .6 * a), 0]) - .55 - 5.0 * a ** 1.25]) for a, q in zip(u, w)]); b.plat(P, BIEL, zn=(18., 0, -60.)); y, e = w[-1] * P_BOK, h + NOS; b.czworokaty([[(e, -y, -8.2), (e, y, -8.2), (e, y, -5.4), (e, -y, -5.4)], [(e, -y, -9.0), (e, y, -9.0), (e, y, -8.2), (e, -y, -8.2)]], [REFLEKTOR, KORAL_C], N=np.broadcast_to((1., 0, 0), (2, 4, 3)))
        for x, k in ((-h, -1),) + (() if przod else ((h, 1),)):
            q = [(p[0] * P_BOK * .96, p[1]) for p in prof[:6]]; b.denko(np.array([(x, y, z) for y, z in q] + [(x, -y, z) for y, z in q[::-1]]), KORAL_C, (k, 0, 0)); e = x + k * PRZERWA / 2
            if not (tyl and k < 0): b.czworokaty([[(x, -2.6, -5.1), (e, -2.6, -5.1), (e, 2.6, -5.1), (x, 2.6, -5.1)], *[[(x, z * 2.6, -9.0), (e, z * 2.6, -9.0), (e, z * 2.6, -5.1), (x, z * 2.6, -5.1)] for z in (-1, 1)]], ZLOTO, od=((x + e) / 2, 0, -7))
            else: b.czworokaty([[(x - .05, -11, -5.8), (x - .05, 11, -5.8), (x - .05, 11, -4.2), (x - .05, -11, -4.2)]], CZERWONE, np.array([[linia(0, -1, 1.6), linia(0, -1, 1.6), linia(0, 1, 1.6), linia(0, 1, 1.6)]], float), od=(0, 0, -5))
        i = .90 * .96 * P_BOK; b.czworokaty([[(-h, z * i, POKLAD), (h, z * i, POKLAD), (h, z * i, -.62), (-h, z * i, -.62)] for z in (-1, 1)] + [[(k * h, -i, POKLAD), (k * h, i, POKLAD), (k * h, i, -.50), (k * h, -i, -.50)] for k in (-1, 1)], WNETRZE, N=np.repeat(np.array([(0, 1., 0), (0, -1., 0), (1., 0, 0), (-1., 0, 0)])[:, None], 4, 1))      # wnętrze burt nad pokładem
        b.czworokaty([[(x - 1.05, z * .3, -.95), (x + 1.05, z * .3, -.95), (x + 1.05, z * 11.4, -.95), (x - 1.05, z * 11.4, -.95)] for x in (-7.6, -2.8, 2.0, 6.8) for z in (-1, 1)], (.42, .30, .26, 0.), np.array([[(TLUM, 2 * x + (0 if z < 0 else 8))] * 4 for x in range(4) for z in (-1, 1)], float), od=(0, 0, -9)); b.czworokaty([[(-h, -11.6, POKLAD), (h, -11.6, POKLAD), (h, 11.6, POKLAD), (-h, 11.6, POKLAD)]], (.15, .07, .06, .06), N=np.broadcast_to((0, 0, 1.), (1, 4, 3)))
        for x in ((-8.6, -1.3, 6.0) if przod else (-8.6, 2.0)): f = np.linspace(.03, PI - .03, 6); b.rura(np.column_stack([x + 2.3 * np.sin(f), .955 * P_BOK * np.cos(f), -.45 + 6.2 * np.sin(f) ** .85]), .42, ZLOTO, 3, (False, False))
        [_wozek(b, x, z, False) for x in (-.32 * DL, .32 * DL) for z in (-1, 1)]
        return b
    # poziom 2: skrzynka z listwą żaru i jasnym rantem; wierzch ma średnią barwę ludzi, foteli i pałąków
    w = P_BOK * .985; e = h + (0 if przod else PRZERWA / 2); r = -h - PRZERWA / 2 * (not tyl); lin = np.array([linia(0, -1, 1.2), linia(0, -1, 1.2), linia(0, 1, 1.2), linia(0, 1, 1.2)], float); sred = (.50, .115, .075, 0.)
    for z in (-1, 1):
        q = lambda x, a, h_: (x, z * w * a, h_); b.czworokaty([[q(r, 1.24, -15.8), q(e, 1.24, -15.8), q(e, 1.24, -9.6), q(r, 1.24, -9.6)], [q(r, 1.24, -9.6), q(e, 1.24, -9.6), q(e, .93, -9.3), q(r, .93, -9.3)], [q(r, .93, -9.3), q(e, .93, -9.3), q(e, .95, -8.0), q(r, .95, -8.0)], [q(r, .95, -8.0), q(e, .95, -8.0), q(e, 1, -1.5), q(r, 1, -1.5)], [q(r, 1, -1.5), q(e, 1, -1.5), q(e, .90, -.4), q(r, .90, -.4)]], [(.17, .12, .07, 0.), (.24, .17, .09, 0.), ZAR, sred, BIEL], np.stack([np.zeros((4, 2)), np.zeros((4, 2)), lin, np.zeros((4, 2)), np.zeros((4, 2))]), od=np.array([(0, 0, -12.7), (0, z * w * 1.1, -13.0), (0, 0, -8.6), (0, 0, -5), (0, 0, -5)]))      # półka nad wózkiem patrzy w górę
    b.czworokaty([[(r, -w * .9, -.4), (e, -w * .9, -.4), (e, w * .9, -.4), (r, w * .9, -.4)]], (.30, .185, .145, 0.), N=np.broadcast_to((0, 0, 1.), (1, 4, 3)))
    _dno(b, [r, e], 1.24 * .985, -15.8); czola = [(x, k) for x, k, jest in ((e, 1, przod), (r, -1, tyl)) if jest]      # podwozie zamknięte od spodu i na końcach składu
    for x, k in czola: b.czworokaty([[(x, -w * 1.24, -15.8), (x, w * 1.24, -15.8), (x, w * 1.24, -9.6), (x, -w * 1.24, -9.6)]], GRAFIT, od=(x - k * 5, 0, -12))
    if przod:
        d = h + NOS * .93
        b.czworokaty([[(h, -w * .93, -9.3), (d, -2.4, -7.4), (d, 2.4, -7.4), (h, w * .93, -9.3)]], GRAFIT, od=(h, 0, -5))
        for z in (-1, 1): b.czworokaty([[(h, z * w * .93, -9.3), (d, z * 2.4, -7.4), (d, z * 2.4, -6.2), (h, z * w * .95, -8.0)], [(h, z * w * .95, -8.0), (d, z * 2.4, -6.2), (d, z * 2.4, -4.9), (h, z * w, -1.0)]], [ZAR, KORAL_C], od=(h, 0, -6))
        b.czworokaty([[(h, -w, -1.0), (d, -2.4, -4.9), (d, 2.4, -4.9), (h, w, -1.0)], [(d, -2.4, -7.4), (d, 2.4, -7.4), (d, 2.4, -4.9), (d, -2.4, -4.9)]], [BIEL, REFLEKTOR], od=(h - 3, 0, -9))
    else: b.czworokaty([[(e, -w * .9, -9.6), (e, w * .9, -9.6), (e, w * .9, -.4), (e, -w * .9, -.4)]], KORAL_C, od=(0, 0, -5))
    if tyl: b.czworokaty([[(r, -w * .9, -9.6), (r, w * .9, -9.6), (r, w * .9, -6.6), (r, -w * .9, -6.6)], [(r, -w * .9, -6.6), (r, w * .9, -6.6), (r, w * .9, -.4), (r, -w * .9, -.4)]], [CZERWONE, KORAL_C], od=(0, 0, -5))
    return b


def tlum(): b = Zbior(); _tlum(b); return b


if __name__ == '__main__':
    for r in ('dziob', 'srodek', 'koniec'): print(r, [wagon(r, p).ile for p in range(3)])
    print('tlum', tlum().ile)
