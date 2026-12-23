# CZOŁO „KLIF” · sale: otwarte hale miasta nad placami hub. Usta sali to mniejsze echo portalu: ta sama warga ze wstęgą światła.
#   aleja      ulica między tarasami domów, mosty i wiszące wieże, na końcu ściana galerii
#   forum      płytka scena z wielkim oknem panoramy (ekran propagandy) i widownią na placu
#   przystan   hala małych statków: chłodne światło, stanowiska, suwnice
import math
import numpy as np
import warsztat as w
import siatki as R
import struna_bryly as B
import czolo_klif_wymiary as W
from czolo_klif_bryly import *
from czolo_klif_portal import do_wnetrza


def przod(s, P, wys=0.0):
    """Punkty ust na licu klifu: x z głębokości stoku w tym miejscu."""
    return np.array([-float(W.lico(np.array([y]), z + 2)[0]) - wys for y, z in P])


def usta(s, sw):
    P = W.usta_sali(s, 28 if s['a'] > 800 or blisko_(s) else 20); x = przod(s, P); k = np.clip(s['a'] / 900, .6, 1.35); n = -do_wnetrza(P); pr = [(0, 60, sw), (3, -12, sw), (13, -30, MOS), (17, -32, BIEL), (40, -38, BIEL), (62, -26, BIEL), (74, 10, KAMIEN), (78, 150, KAMIEN)]
    plat(np.stack([np.stack([x + dx * k, P[:, 0] + n[:, 0] * o * k, P[:, 1] + n[:, 1] * o * k], 1) for o, dx, _ in pr], 1), lambda i, j: K(pr[j][2]), (-1, 0, .001), 40); return P, x


def bryla_sali(s, zimna=False):
    """Sklepienie, posadzka i tył. Wnętrze świeci własnym, przygaszonym światłem, bo Słońce tu nie sięga."""
    P, x = usta(s, DZIEN if zimna else CIEPLA); xb = min(float(x.mean()) + s['gl'], -40.0 if s['y'] > -14600 and s['z'] + s['h'] > W.Z_POKLADU else 1500.0)      # nad pokładem za krawędzią stoi już ściana od strony miasta
    n = len(P); cie = BLASK_Z if zimna else BLASK; ts = np.linspace(0, 1, 5)
    S = np.array([np.stack([x + 55 + (xb - x - 55) * t, P[:, 0], P[:, 1]], 1) for t in ts]); f = [.26, .42, .58, .74]
    plat(S, lambda i, j: K(DZIEN if zimna else CIEPLA, 1.6) if j in (n // 2 - 4, n // 2 + 3) else K(cie, f[i] * (1.0 if j % 4 else .5)), ('do', (float(x.mean()) + s['gl'] / 2, s['y'], s['z'] + s['h'] * .3)), 40)
    a, z = s['a'], s['z']; ys = np.array([-1, -.55, -.5, -.2, -.185, .185, .2, .5, .55, 1]) * a + s['y']; xf = np.array([-float(W.lico(np.array([y]), z + 2)[0]) - 24 for y in ys]); kol = (WNETRZE3, CIEPLA, WNETRZE3, CICHA, JEZDNIA, CICHA, WNETRZE3, CIEPLA, WNETRZE3) if not zimna else (JEZDNIA, CYJAN, JEZDNIA, CICHA, JEZDNIA, CICHA, JEZDNIA, CYJAN, JEZDNIA)
    plat(np.stack([np.stack([xf, ys, 0 * ys + z + 1.0], 1), np.stack([0 * ys + xb, ys, 0 * ys + z + 1.0], 1)], 1), lambda i, j: K(kol[i]), (0, 0, 1), 60)
    # ściana w głębi: kondygnacje galerii
    skok = 44.0 if s['h'] < 700 else 58.0; h = np.arange(0, s['h'] - 6, skok); Q, b = [], []
    for i, v in enumerate(h):
        for v0, v1, m in ((v, v + skok * .60, cie if i % 3 == 0 else w.glazing), (v + skok * .60, v + skok * .74, CIEPLA if i % 3 == 0 else KOSC), (v + skok * .74, v + skok, KAMIEN)):
            v1 = min(v1, s['h'] - 1); q0, q1 = W.pol_sali(s, z + v0), W.pol_sali(s, z + v1)
            if v1 > v0: Q.append([(xb, s['y'] - q0, z + v0), (xb, s['y'] + q0, z + v0), (xb, s['y'] + q1, z + v1), (xb, s['y'] - q1, z + v1)]); b.append(K(m, .8 if m is cie else 1.0))
    czworokaty(Q, np.array(b), (-1, 0, 0)); return P, x, xb


def aleja(s):
    P, x, xb = bryla_sali(s); g = los(s['huba'], 5); a, z, h, y0 = s['a'], s['z'], s['h'], s['y']; xf = float(x[len(x) // 2]) + 130
    for sg in (-1, 1):                                                       # tarasy domów po obu stronach ulicy
        for u0, u1, v in ((.50, .66, .20), (.66, .80, .36), (.80, .97, .52)):
            ya, yb, H = y0 + sg * a * u0, y0 + sg * a * u1, h * v; n = max(2, int((xb - xf) // 190)); e = np.linspace(xf + (u0 - .5) * 240, xb, n + 1)
            for i in range(n):
                xa, xk, hh = e[i] + 8, e[i + 1] - 8, H * g.uniform(.72, 1.16); r = [(xa, ya), (xk, ya)]
                czworokaty([[(xa, ya, z), (xk, ya, z), (xk, ya, z + hh), (xa, ya, z + hh)]], w.glazing if g.random() < .8 else WNETRZE2, (0, -sg, 0)); czworokaty([[(xa, ya, z), (xa, yb, z), (xa, yb, z + hh), (xa, ya, z + hh)]], w.glazing, (-1, 0, 0))
                if i == 0: czworokaty([[(xa, yb, z), (xk, yb, z), (xk, yb, z + hh + 7), (xa, yb, z + hh + 7)]], KOSC, (0, sg, 0))
                czworokaty([[(xa - 5, ya - sg * 5, z + hh), (xk + 5, ya - sg * 5, z + hh), (xk + 5, ya - sg * 5, z + hh + 7), (xa - 5, ya - sg * 5, z + hh + 7)]], BIEL, (0, -sg, 0)); czworokaty([[(xa - 5, ya - sg * 5, z + hh), (xa - 5, yb, z + hh), (xa - 5, yb, z + hh + 7), (xa - 5, ya - sg * 5, z + hh + 7)]], BIEL, (-1, 0, 0))
                czworokaty([[(xa - 5, ya - sg * 5, z + hh + 7), (xk + 5, ya - sg * 5, z + hh + 7), (xk + 5, yb, z + hh + 7), (xa - 5, yb, z + hh + 7)]], TRAWA, (0, 0, 1))
    m = int((xb - xf) // 170); kepy([(xf - 90 + (i + .5) * 170, y0 + q * a * .35, z + 1) for i in range(m) for q in (-1, 1)], 22, s['huba'] + 300)
    for i, (u, v) in enumerate(((.24, .44), (.52, .30), (.74, .55))):        # mosty w poprzek i wieże pod sklepieniem
        X = xf + (xb - xf) * u; H = z + h * v; q = W.pol_sali(s, H) - 4; t = np.linspace(-1, 1, 7); C = np.stack([0 * t + X, y0 + t * q, H + 26 * (1 - t * t)], 1)
        for o, ku, k in ((-9, (0, 0, 1), CHODNIK), (0, (-1, 0, 0), CIEPLA), (-9, (0, 0, -1), KAMIEN)):
            if ku[0]: plat(np.stack([C + V3(-11, 0, -7), C + V3(-11, 0, 3)], 1), lambda i_, j_: K(BIEL), ku, 40); plat(np.stack([C + V3(-11.4, 0, -5), C + V3(-11.4, 0, -2)], 1), k, ku, 40)
            else: plat(np.stack([C + V3(-11, 0, 0 if ku[2] > 0 else -7), C + V3(11, 0, 0 if ku[2] > 0 else -7)], 1), k, ku, 40)
    for i in range(3 if a > 700 else 2):
        q = g.uniform(-.55, .55); X = xf + (xb - xf) * g.uniform(.08, .8); H = z + (h * (1 - abs(q) ** W.P_SALI) ** (1 / W.P_SALI)) + 20; wieza(X, y0 + q * a, H, -h * g.uniform(.28, .5), a * .045 + 14, i, 5, False)


def blisko_(s): return abs(s['y']) < 7200 and s['z'] < 700


def forum(s):
    """Wielkie okno panoramy: prostokąt w głębi ust, przed nim widownia. Zwraca prostokąt ekranu (y0, y1, z0, z1, x)."""
    P, x = usta(s, DZIEN); a, z, h, y0 = s['a'], s['z'], s['h'], s['y']; xs = float(x.mean()) + 260; n = len(P); u = .66; H1 = h * (1 - u ** W.P_SALI) ** (1 / W.P_SALI) - 34; E = (y0 - a * u, y0 + a * u, z + 74, z + H1, xs)
    S = np.array([np.stack([x + 55 + (xs - x - 55) * t, P[:, 0], P[:, 1]], 1) for t in (0, .5, 1)]); plat(S, lambda i, j: K(CICHA if j % 5 == 2 else KAMIEN, 1.0), ('do', (xs - 100, y0, z + h * .3)), 40)
    L = B.czolo(xs - 8, -1); e = np.array([(E[0], E[2]), (E[1], E[2]), (E[1], E[3]), (E[0], E[3])]); q = np.concatenate([P[::-1], []]) if False else P[::-1]; L.plyta(q, 0, KAMIEN, [B.odsun(e, -8)])
    L.pas(e, [(-26, 0, BIEL), (-26, 16, BIEL), (-10, 16, MOS), (-7, 16, GRA), (0, 6, GRA), (0, -10, GRA)], True, 24)
    ys = np.linspace(-1, 1, 9) * a + y0; xf = np.array([-float(W.lico(np.array([y]), z + 2)[0]) - 24 for y in ys]); plat(np.stack([np.stack([xf, ys, 0 * ys + z + 1], 1), np.stack([0 * ys + xs, ys, 0 * ys + z + 1], 1)], 1), JEZDNIA, (0, 0, 1), 60)
    for i in range(5):                                                       # widownia: łuki schodzące ku scenie
        r0 = a * (.72 + .16 * i); t = np.linspace(-.72, .72, 15); c = lambda r: np.stack([float(x.mean()) - 60 - r * np.cos(t) * .95, y0 + r * np.sin(t) * 1.05], 1); hh = 9.0 * (i + 1); A, B_ = c(r0), c(r0 + a * .12)
        plat(np.stack([pion(A, z), pion(A, z + hh), pion(B_, z + hh), pion(B_, z)], 1), lambda u_, v: K((CICHA if i % 2 else BIEL, KOSC if i % 2 else KAMIEN, BIEL)[v]), ('do', (float(x.mean()) - 60 - r0 - a * .06, y0, z + 4000)), 30)
    return E


def przystan(s):
    P, x, xb = bryla_sali(s, True); g = los(s['huba'], 9); a, z, h, y0 = s['a'], s['z'], s['h'], s['y']; xf = float(x[len(x) // 2])
    for i in range(3):                                                       # suwnice pod sklepieniem
        X = xf + 200 + i * (s['gl'] - 300) / 3; H = z + h * .62; q = W.pol_sali(s, H) - 5; skrzynki([(X, y0, H)], [(34, 2 * q, 20)], w.signal, 0, True); skrzynki([(X, y0 + g.uniform(-.5, .5) * q, H - 40)], [(44, 60, 42)], GRA, 4, True)
    for i in range(6):
        for sg in (-1, 1):
            X = xf - 40 + i * (s['gl'] - 80) / 6; Y = y0 + sg * a * .60; skrzynki([(X, Y, z)], [(130, a * .34, 14)], KOSC, 6); skrzynki([(X, y0 + sg * a * .86, z)], [(120, a * .16, h * g.uniform(.16, .4))], w.glazing, 3)
            if g.random() < .8: statek(X, Y, z + 40, g.uniform(80, 150), math.pi * (.5 if sg < 0 else -.5) + g.uniform(-.1, .1), i)


def zbuduj(baza, stan):
    stan['okna'] = []
    for s in W.sale():
        if s['rodzaj'] == 'forum': stan['okna'].append(forum(s))
        else: dict(aleja=aleja, przystan=przystan)[s['rodzaj']](s)
    return [zamknij('Klif · sale')]
