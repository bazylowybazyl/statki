# -*- coding: utf-8 -*-
# SZYBKI PODGLĄD MODELU bez Blendera (kilka sekund): własny bufor głębi i proste słońce. Do układania brył, ogrodów i barw; światło lamp, faktury i szkło
# pokazuje dopiero gra. W nagłówku liczba trójkątów wobec budżetu i to, ile model wystaje poza działkę (eksporter odrzuca od 0,3 m).
#   python scripts/blender/biura-miasta/bezblendera/szybki_podglad.py <wyjście.jpg> <nazwa> [dal] [gora] [front] [front2] [tyl] [bok] [nisko]
import math, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from wspolne import spis, zbuduj

BAZA = {'okladzina': (.80, .79, .76), 'zloto': (.78, .56, .18), 'grafit': (.10, .11, .12), 'dach': (.62, .60, .56), 'nawierzchnia': (.66, .63, .57), 'panel-pv': (.05, .07, .14), 'urzadzenia': (.6, .6, .6), 'drzwi': (.2, .2, .22), 'okno-biuro': (.25, .35, .42), 'okno': (.16, .24, .30), 'swiatlo': (1, 1, 1), 'szyba': (.55, .70, .78)}


def trojkaty(f, V):
    """Podział ściany na trójkąty: wypukła wachlarzem, wklęsła (basen w kształcie L) przez obcinanie uszu."""
    if len(f) < 5: return [(f[0], f[q], f[q + 1]) for q in range(1, len(f) - 1)]
    P = V[list(f)]; n = sum((np.cross(P[i] - P[0], P[i + 1] - P[0]) for i in range(1, len(f) - 1)), np.zeros(3)); os_ = int(np.argmax(np.abs(n))); u, v = [(1, 2), (2, 0), (0, 1)][os_]; z = 1 if n[os_] > 0 else -1; I = list(range(len(f))); W = []
    pole = lambda a, b, c: z * ((P[b][u] - P[a][u]) * (P[c][v] - P[a][v]) - (P[c][u] - P[a][u]) * (P[b][v] - P[a][v]))
    while len(I) > 3:
        for k in range(len(I)):
            a, b, c = I[k - 1], I[k], I[(k + 1) % len(I)]
            if pole(a, b, c) > 1e-9 and not any(pole(a, b, q) >= 0 and pole(b, c, q) >= 0 and pole(c, a, q) >= 0 for q in I if q not in (a, b, c)): break
        else: k = 0; a, b, c = I[-1], I[0], I[1]
        W.append((f[a], f[b], f[c])); I.pop(k)
    return W + [tuple(f[i] for i in I)]


def rysuj(S, kam, W=1500, H=844, R=None):
    V = np.array(S.V); az, el = kam; c, s = math.cos(az), math.sin(az); ce, se = math.cos(el), math.sin(el); x = V[:, 0] * c + V[:, 1] * s; y = -V[:, 0] * s + V[:, 1] * c; X = x; Y = y * se + V[:, 2] * ce; D = y * ce - V[:, 2] * se
    w = V[:, 2] > -3.0; x0, x1, y0, y1 = R or (X[w].min(), X[w].max(), Y[w].min(), Y[w].max()); k = min((W - 30) / (x1 - x0), (H - 30) / (y1 - y0)); PX = (X - (x0 + x1) / 2) * k + W / 2; PY = H / 2 - (Y - (y0 + y1) / 2) * k
    Z = np.full((H, W), 1e9, 'f4'); O = np.zeros((H, W, 3), 'f4'); O[:] = (.42, .50, .60); L = np.array((-.45, -.55, .72)); L /= np.linalg.norm(L); szyby = []
    for f, mi, bar in zip(S.F, S.FM, S.FBAR):
        n_ = S.mat[mi]
        for t in trojkaty(f, V):
            a = V[list(t)]; n = np.cross(a[1] - a[0], a[2] - a[0]); l = np.linalg.norm(n)
            if l < 1e-9: continue
            n /= l; ax, ay = PX[list(t)], PY[list(t)]; d = (ax[1] - ax[0]) * (ay[2] - ay[0]) - (ax[2] - ax[0]) * (ay[1] - ay[0])
            if abs(d) < 1e-6: continue
            u0, u1, v0, v1 = max(0, int(ax.min())), min(W - 1, int(ax.max()) + 1), max(0, int(ay.min())), min(H - 1, int(ay.max()) + 1)
            if u0 > u1 or v0 > v1: continue
            gu, gv = np.meshgrid(np.arange(u0, u1 + 1), np.arange(v0, v1 + 1)); p = ((gu - ax[0]) * (ay[2] - ay[0]) - (ax[2] - ax[0]) * (gv - ay[0])) / d; r = ((ax[1] - ax[0]) * (gv - ay[0]) - (gu - ax[0]) * (ay[1] - ay[0])) / d; ok = (p >= 0) & (r >= 0) & (p + r <= 1)
            if not ok.any(): continue
            dd = D[list(t)]; g = dd[0] + p * (dd[1] - dd[0]) + r * (dd[2] - dd[0]); zw = Z[v0:v1 + 1, u0:u1 + 1]; m = ok & (g < zw)
            if n_ == 'szyba': szyby.append((v0, v1, u0, u1, m, g)); continue
            zw[m] = g[m]; kol = np.array(BAZA[n_]) * np.array(bar[:3]); lum = .42 + .72 * max(0.0, abs(float(n @ L)) if n_ == 'swiatlo' else float(n @ L)); O[v0:v1 + 1, u0:u1 + 1][m] = np.minimum(1, kol * lum)
    for v0, v1, u0, u1, m, g in szyby: q = m & (g < Z[v0:v1 + 1, u0:u1 + 1]); o = O[v0:v1 + 1, u0:u1 + 1]; o[q] = o[q] * .80 + np.array((.62, .78, .86)) * .20
    return Image.fromarray((np.clip(O, 0, 1) ** (1 / 2.0) * 255).astype('u1'))
KAMERY = {'gora': (0.0, math.pi / 2 - .001), 'front': (-.42, .62), 'front2': (.42, .62), 'tyl': (math.pi - .42, .62), 'bok': (math.pi / 2 - .3, .55), 'nisko': (-.35, .28)}
if __name__ == '__main__':
    wy, nazwa, *r = sys.argv[1:]; dal = 'dal' in r; K = [q for q in r if q in KAMERY] or ['gora', 'front']; t = time.time(); S, m = zbuduj(nazwa, dal); tr = sum(len(f) - 2 for f in S.F); dl, gl = spis.MODELE[nazwa][2]; bud = spis.MODELE[nazwa][7][dal]
    X, Y = [v[0] for v in S.V], [v[1] for v in S.V]; poza = max(max(X) - dl / 2, -dl / 2 - min(X), max(Y) - gl / 2, -gl / 2 - min(Y)); I = [rysuj(S, KAMERY[q]) for q in K]; kol = 2 if len(I) > 1 else 1; n = -(-len(I) // kol)
    A = Image.new('RGB', (kol * 1510 + 10, n * 854 + 44), (18, 20, 24)); opis = f'{nazwa}{" z daleka" if dal else ""}: {tr} trójkątów z {bud}, wystaje {poza:.2f} m, ludzi {m.osob}, lamp {len(m.lampy)}'; ImageDraw.Draw(A).text((12, 8), opis, font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 26), fill=(238, 232, 218))
    for i, q in enumerate(I): A.paste(q, (10 + (i % kol) * 1510, 44 + (i // kol) * 854))
    A.save(wy, quality=90); print(opis, '|', round(time.time() - t, 1), 's')
