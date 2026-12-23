# CZOŁO „KLIF” · życie klifu: wieże w górę i w dół, windy, most nad gardłem, statki, kaskady (czolo_klif_woda),
# powierzchnie na ekrany i ogród na krawędzi tarasu.
import math
import numpy as np
import warsztat as w
import siatki as R
import struna_bryly as B
import czolo_klif_wymiary as W
import czolo_klif_portal as PT
from czolo_klif_bryly import *
import czolo_klif_bryly as C


# ── Wieże: w górę z placów i korony, w dół spod czasz i korzenia ──
def wieze():
    g = los(17)
    for y, h, r in ((-21300, 520, 70), (-19650, 760, 84), (-18200, 430, 66), (-16400, 940, 96), (-15100, 520, 70), (-13300, 640, 76), (-11400, 380, 58), (-11950, 700, 72)): wieza(-float(W.huba(y, *W.HUBY[0][1:4])) * .45 - (900 if y > -12100 else 150), y, 8652, h, r, 3)
    for k, u, v, h, r in ((2, -.62, .55, 420, 56), (3, .66, .6, 380, 52), (4, -.66, .62, 560, 62), (4, .64, .66, 360, 50), (7, -.72, .62, 700, 74), (7, .70, .66, 520, 62), (7, .58, .74, 330, 48), (9, .2, .55, 620, 66), (9, -.1, .7, 380, 50), (10, -.6, .6, 430, 56), (10, .62, .62, 560, 60), (11, -.66, .6, 520, 60), (11, .64, .66, 380, 50),
                          (13, .15, .6, 560, 60), (13, -.25, .66, 360, 48), (14, -.6, .62, 540, 60), (15, .3, .62, 420, 52), (16, .62, .62, 480, 56), (16, -.64, .6, 330, 48), (18, -.66, .58, 560, 60), (18, .60, .56, 700, 66), (18, .68, .66, 420, 52), (20, .62, .62, 520, 58), (20, -.64, .6, 380, 50), (21, -.68, .6, 420, 52), (23, .66, .6, 380, 50), (26, -.6, .62, 420, 54), (26, .62, .6, 330, 48),
                          (28, .1, .6, 620, 62), (28, -.35, .55, 380, 48), (30, .62, .58, 640, 64), (30, -.62, .6, 460, 54), (30, -.70, .7, 330, 46), (35, .66, .6, 330, 48), (29, .3, .6, 420, 54)):
        z, c, s, rr, *_ = W.HUBY[k]; y = c + u * s; wieza(-float(W.huba(y, c, s, rr)) * v, y, z, h, r, k)
    for k, u, v, h, r in ((4, .2, .55, 330, 52), (7, -.3, .62, 460, 64), (7, .28, .52, 330, 54), (10, .1, .55, 360, 52), (11, -.2, .56, 380, 54), (14, .1, .6, 420, 58), (14, -.36, .5, 300, 48), (18, -.1, .62, 460, 60), (18, .34, .5, 330, 52), (20, 0, .58, 380, 54), (21, .15, .6, 420, 56), (23, -.2, .55, 330, 50), (26, 0, .6, 460, 60), (26, .4, .5, 340, 52), (30, .1, .62, 440, 58), (30, -.34, .5, 330, 50), (35, 0, .6, 420, 56), (37, .1, .6, 520, 60), (1, 0, .5, 460, 58)):
        z, c, s, rr, *_ = W.HUBY[k]; y = c + u * s; d = float(W.huba(y, c, s, rr)); wieza(-d * v, y, z - W.grubosc(s, rr) - (W.czasza(rr) - W.grubosc(s, rr)) * (d / rr) ** .7 * (1 - v ** 1.75) + 30, -h, r, k, 6)
    for y, x, h, r in ((-7300, -1100, 760, 84), (-6300, -900, 520, 66), (-8300, -900, 460, 60), (-5400, -1050, 380, 54), (3300, -1150, 620, 72), (4200, -1000, 820, 86), (5000, -900, 500, 62), (2700, -900, 380, 52), (-11800, -500, 420, 56), (-13400, -420, 330, 50)):
        z = next(float(a) for a, b in zip(W.STROPY, W.STROPY[1:]) if any(p <= y <= q for p, q in W.zakresy(a, b))); wieza(x, y, z + 40, -h, r, 2, 6)


# ── Windy i most ──
def windy():
    for y, z0, z1 in ((-2720, -4300, -420), (3160, -4300, -420), (-16250, -4600, 3740), (-19500, -3600, 6040)):
        zs = np.arange(z0, z1, 330.0); x = np.array([-float(W.lico(np.array([y]), z)[0]) for z in zs]); x = np.minimum(x, np.minimum(np.concatenate([x[1:], x[-1:]]), np.concatenate([x[:1], x[:-1]]))) - 34; Q = np.stack([x, 0 * zs + y, zs], 1); r = 17.0
        P = np.stack([Q + V3(60, -r, 0), Q + V3(0, -r, 0), Q + V3(-9, -r * .5, 0), Q + V3(-9, r * .5, 0), Q + V3(0, r, 0), Q + V3(60, r, 0)], 1); plat(P, lambda i, j: K((KAMIEN, BIEL, CYJAN, BIEL, KAMIEN)[j], 1.0 if j != 2 else .8), (-1, 0, 0), 20)
        for t in (.16, .37, .58, .83): i = t * (len(zs) - 1); q = np.array([np.interp(i, np.arange(len(zs)), Q[:, a]) for a in range(3)]); skrzynki([q + V3(-22, 0, 0)], [(26, 44, 56)], WNETRZE, 3, True); skrzynki([q + V3(-22, 0, 56), q + V3(-22, 0, -6)], [(30, 48, 6)], BIEL, 1, True)


MOST = dict(z=-1426.0, x=-2150.0, y0=-3250.0, y1=3050.0)


def most():
    """Kolejka między przylądkami: płaski łuk nad gardłem, pod drogą statków wylatujących z kanału (ich skrajnia zaczyna się na −450)."""
    y = np.linspace(MOST['y0'], MOST['y1'], 33); t = np.linspace(-1, 1, 33); zp = MOST['z'] + 120 * (1 - t * t); zl = MOST['z'] - 250 + 330 * (1 - t * t); x = MOST['x'] - 130 * (1 - t * t)
    for zc, b, h, kol in ((zp, 27, 15, (BIEL, CIEPLA, BIEL, CHODNIK, BIEL, CIEPLA, BIEL, SPOD)), (zl, 15, 19, (KAMIEN,) * 8)):
        o = [(-b, -h), (-b - 2, -h * .3), (-b - 2, h * .3), (-b, h), (b, h), (b + 2, h * .3), (b + 2, -h * .3), (b, -h)]; P = np.stack([np.stack([x + a, y, zc + c], 1) for a, c in o], 1)
        R.siec(P, lambda i, j: K(kol[j]), zv=True, kat=24, odwroc=_zwrot(P)); B.czapka(P[0], BIEL, V3(0, -1, 0)); B.czapka(P[-1], BIEL, V3(0, 1, 0))
    for i in range(1, 32):
        if zp[i] - zl[i] > 40: pret((x[i], y[i], zl[i] + 10), (x[i], y[i], zp[i] - 12), 5, BIEL, 4)
    for i in (5, 14, 15, 25): a, b = np.array([x[i], y[i], zp[i] + 15]), np.array([x[i + 1], y[i + 1], zp[i + 1] + 15]); d = (b - a) * .92; k = math.atan2(d[1], d[0]); skrzynki([(*((a + b) / 2)[:2], a[2], k)], [(np.hypot(*d[:2]), 22, 26)], np.array([K(WNETRZE)]), 3); skrzynki([(*((a + b) / 2)[:2], a[2] + 26, k)], [(np.hypot(*d[:2]), 20, 4)], BIEL, 2)


def _zwrot(P):
    a = P[1:, :-1] - P[:-1, :-1]; b = P[:-1, 1:] - P[:-1, :-1]; n = np.cross(a, b); return float((n * ((P[:-1, :-1] + P[1:, 1:]) / 2 - P[:-1].mean(1)[:, None])).sum()) < 0


# ── Statki ──
def statki():
    g = los(5)
    for i, (x, y, z, dl, k) in enumerate(((-3300, 7600, -2150, 210, -.2), (-4300, 8800, -2300, 150, .3), (-3700, 6100, -3350, 180, .1), (-5200, 9600, -1000, 230, -.1), (-2600, 10300, -900, 120, .5), (-3600, 4900, -4600, 160, .2), (-6100, 7300, -1900, 170, 2.9), (-2900, 9200, -3350, 110, .1),
                                          (-3500, -9800, -700, 170, .4), (-4200, -13200, 1500, 210, .2), (-3400, -17500, 4700, 160, -.4), (-3900, -15800, -1300, 190, .1), (-3000, -20000, 2900, 130, 2.8), (-4700, -6800, 400, 220, .3), (-3900, -11200, -2500, 150, -.3), (-2900, -14600, 7900, 140, .2))): statek(x, y, z, dl, k, i)
    for k in (31, 32, 35, 37):                                               # stanowiska na placach przystani
        z, c, s, r, *_ = W.HUBY[k]
        for i, u in enumerate((-.62, -.42, -.2, .2, .42, .62)):
            y = c + u * s; x = -float(W.huba(y, c, s, r)) * .80; skrzynki([(x, y, z)], [(190, 120, 10)], KOSC, 8); skrzynki([(x, y - 64, z + 8), (x, y + 64, z + 8)], [(170, 3, 4)], CYJAN)
            if g.random() < .75: statek(x, y, z + 44, g.uniform(100, 170), g.uniform(-.2, .2) + (math.pi if i % 2 else 0), k + i)


# ── Ekrany ──
PAS_KORONY = dict(x=-660.0, y0=-21350.0, y1=-10950.0, z0=8255.0, z1=8560.0)


def rama_pasa(q):
    """Oprawa długiego pasa haseł w koronie miasta: bryła gzymsu z wnęką, w której siedzi ekran."""
    y0, y1, z0, z1, x = q['y0'], q['y1'], q['z0'], q['z1'], q['x']; L = B.czolo(x - 6, -1); e = np.array([(y0, z0), (y1, z0), (y1, z1), (y0, z1)]); zew = B.odsun(e, -44); L.plyta(zew, 0, BIEL, [e]); L.pas(e, [(-12, 0, MOS), (-12, 7, MOS), (-6, 7, KOSC), (0, 5, GRA), (0, -9, GRA)], True, 24)
    P = np.array([[(x - 6, b, c), (x + 380, b, c)] for b, c in np.concatenate([zew, zew[:1]])]); plat(P, KAMIEN, ('od', (x + 190, (y0 + y1) / 2, (z0 + z1) / 2)), 10)
    for i in range(1, 26): y = y0 + (y1 - y0) * i / 26; L.kostka(y - 5, y + 5, z1 + 6, z1 + 40, 0, 9, KAMIEN, 2); L.kostka(y - 5, y + 5, z0 - 40, z0 - 6, 0, 9, KAMIEN, 2)


def ekran(nazwa, P, u, v):
    """Jeden arkusz: P[n, 2, 3] dolna i górna krawędź, u — droga w stronę czytania [m], v = 0 na dole; w Blenderze zapisane 1 − v."""
    plat(P, EKRAN, (-1, 0, 0), 60); o = zamknij(nazwa, ekran=True); me = o.data; uv = me.uv_layers.new(name='UVMap').uv; dol, gora = np.asarray(P)[:, 0], np.asarray(P)[:, 1]; sr = (dol + gora) / 2
    for l in me.loops:
        q = np.array(me.vertices[l.vertex_index].co); q[0] *= C.STRONA; d0, d1 = np.linalg.norm(dol - q, axis=1), np.linalg.norm(gora - q, axis=1); i = int(np.minimum(d0, d1).argmin()); uv[l.index].vector = u[i] * C.STRONA, 1 - (0.0 if d0[i] < d1[i] else 1.0)
    return o


def ekrany(stan):
    """Belka nad portalami, pas korony i okna panoramy forów."""
    y = np.linspace(-W.Y_BELKI, W.Y_BELKI, 25)[::-1]; z = PT.os_belki(y); nz = np.gradient(z, y); nn = np.stack([-nz, 0 * nz + 1], 1); nn /= np.hypot(nn[:, 0], nn[:, 1])[:, None]; H = PT.POL_EKRANU; x = 0 * y + PT.X_BELKI + 3
    P = np.stack([np.stack([x, y + nn[:, 0] * h, z + nn[:, 1] * h], 1) for h in (-H, H)], 1); u = np.concatenate([[0], np.cumsum(np.hypot(np.diff(y), np.diff(z)))]); cz = [ekran('Ekran · belka nad portalami', P, u - u[-1] / 2, None)]
    q = PAS_KORONY; prost = lambda nazwa, y0, y1, z0, z1, x: ekran(nazwa, [[(x, y1, z0), (x, y1, z1)], [(x, y0, z0), (x, y0, z1)]], np.array([-(y1 - y0) / 2, (y1 - y0) / 2]), None)
    cz.append(prost('Ekran · pas korony', q['y0'], q['y1'], q['z0'], q['z1'], q['x']))
    for i, e in enumerate(stan.get('okna', [])): cz.append(prost(f'Ekran · okno panoramy {i + 1}', *e))
    return cz


def podglad_tresci(stan):
    """Przykładowa treść do obrazów próbnych: litery i godło tuż przed taflami. W grze znika, bo obraz daje moduł propagandy."""
    L = lambda x: B.Lico((x, 0, 0), (0, -1, 0), (0, 0, 1)); JAS = w.nowy_kolor('Klif • podgląd treści', (.42, .80, 1.0), .85); ZL = w.nowy_kolor('Klif • podgląd treści, złoto', (1.0, .66, .26), .85); R.z_warsztatu()
    def grupa(x, y, napisy, wys):                                            # odbite czoło: grupa napisów odwraca się względem własnego środka
        k = len(R.B.v)
        for t, u, v, m in napisy: L(x).napis(t, u - y, v, wys, m, .6, 1.5)
        if C.STRONA < 0: odbij_y(k, y)
    lit = [(c, u + (k - (len(t) - 1) / 2) * 135, ZL if not i else JAS) for i, (t, u) in enumerate((('TERRA NOVA', -1560), ('JEDEN RING', 0), ('JEDEN DOM', 1560))) for k, c in enumerate(t) if c != ' ']
    grupa(PT.X_BELKI + 1.5, 0.0, [(c, u, float(PT.os_belki(u)), m) for c, u, m in lit], 150)      # każda litera na własnej wysokości: belka jest łukiem i prosty napis wchodził końcem pod jej ramę
    q = PAS_KORONY; grupa(q['x'] - 1.5, (q['y0'] + q['y1']) / 2, [(t, (i - 1) * 3650, (q['z0'] + q['z1']) / 2, ZL if i != 1 else JAS) for i, t in enumerate(('TERRA NOVA', 'MIASTO NIE GASNIE', 'TERRA NOVA'))], 190)
    for y0, y1, z0, z1, x in stan.get('okna', []): L(x - 1.5).godlo(-(y0 + y1) / 2, (z0 + z1) / 2, min(z1 - z0, (y1 - y0) * .6) * .60, ZL, JAS, .10)
    return zamknij('Klif · podgląd treści ekranów', podglad=True)


# ── Ogród na krawędzi tarasu: miejsce po Arkadii ──
def ogrod():
    z = -418.0; x0, x1, y0, y1 = 8.0, 1130.0, -3240.0, -2440.0; cx, cy, a, b = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; k = np.linspace(0, 2 * math.pi, 41)[:-1]; e = lambda f, h=0.0, p=3.4: np.stack([cx + a * f * np.sign(np.cos(k)) * np.abs(np.cos(k)) ** (2 / p), cy + b * f * np.sign(np.sin(k)) * np.abs(np.sin(k)) ** (2 / p), 0 * k + z + h], 1)
    pr = [(1.0, 0, BIEL), (1.0, 5, BIEL), (.985, 5, CHODNIK), (.93, 5, TRAWA), (.62, 5.2, CHODNIK), (.58, 5.2, TRAWA2), (.40, 5.4, BIEL), (.39, 6.5, WODA), (0.0, 5.0, None)]; P = np.stack([e(f, h) for f, h, _ in pr], 1); R.siec(P, lambda i, j: K(pr[j][2]), zu=True, kat=20, odwroc=float(np.cross(P[1, 3] - P[0, 3], P[0, 4] - P[0, 3])[2]) < 0)
    g = los(9); t = g.uniform(0, 6.283, 150); f = np.where(g.random(150) < .7, g.uniform(.66, .90, 150), g.uniform(.43, .55, 150)); kepy(np.stack([cx + a * f * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .6, cy + b * f * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .6, 0 * t + z + 5], 1), g.uniform(13, 24, 150), 3, .8)
    q = np.linspace(0, math.pi / 2, 6); R.toczenie((cx, cy, z + 5), (0, 0, 1), [(0, 128, BIEL), (9, 128, BIEL), (9, 118, KOSC), (12, 0, KOSC)], KOSC, 28); D = np.array([[(cx + 112 * math.cos(v) * math.cos(u), cy + 112 * math.cos(v) * math.sin(u), z + 15 + 74 * math.sin(v)) for v in q] for u in np.linspace(0, 2 * math.pi, 15)[:-1]])
    for i in range(14):                                                      # pawilon: szklana kopuła na żebrach, w środku drzewa i ciepłe światło
        j = (i + 1) % 14
        for v in range(5): R.tafla([D[i, v], D[j, v], D[j, v + 1], D[i, v + 1]] if v < 4 else [D[i, v], D[j, v], D[i, v + 1]], w.szyba, D[i, v] * .5 + D[j, v + 1] * .5 - V3(cx, cy, z + 15))
        R.rura(D[i] * 1.0 + (D[i] - V3(cx, cy, z)) * .008, 1.6, BIEL, 4, (False, False))
    kepy([(cx + 60 * math.cos(u), cy + 60 * math.sin(u), z + 17) for u in np.linspace(0, 6.28, 9)[:-1]] + [(cx, cy, z + 17)], 22, 8, .9, gesto=True); R.toczenie((cx, cy, z + 17), (0, 0, 1), [(0, 104, CIEPLA), (4, 104, CIEPLA), (4, 100, CIEPLA)], CIEPLA, 28)


def swiatla(baza):
    for s in W.sale():
        x = -float(W.lico(np.array([s['y']]), s['z'] + 5)[0]); zimna = s['rodzaj'] == 'przystan'
        if s['rodzaj'] != 'forum': baza.swiatlo((x + s['gl'] * .3) * C.STRONA, s['y'], s['z'] + s['h'] * .86, .9, (s['gl'] * .8, s['a'] * .8), (.72, .86, 1.0) if zimna else (1.0, .80, .56), na_osi=False).visible_glossy = False


def zbuduj(baza, stan):
    import czolo_klif_woda; b = czolo_klif_woda.zbuduj(); wieze(); c = zamknij('Klif · wieże'); windy(); most(); statki(); rama_pasa(PAS_KORONY); d = zamknij('Klif · windy, most, statki'); ogrod(); e = zamknij('Klif · ogród na krawędzi'); swiatla(baza)
    return [*b, c, d, e, *ekrany(stan), podglad_tresci(stan)]
