# CZOŁO „KLIF” · kaskady. Woda schodzi z tarasu na taras: niebieskawa przy źródle, coraz bielsza na progach, na dole niecka i jasny obłok.
# Trzy warstwy jednej kaskady:
#   strugi   wąskie, nierówne wstęgi z barwą w punktach (kod 0,85): same krzywe idą przez wszystkie poziomy, więc na krawędzi tarasu nie ma uskoku
#   mgła     miękkie półrury i obłoki na przezroczystym materiale „para” z pasa fabrycznego: w grze to ta sama warstwa `para`, której włókna płyną
#   niecka   kamienna misa z wodą; gdy taras pod nią jest za wąski, wystaje poza niego jak mała huba
# Droga wody jest policzona, nie narysowana: struga spada pionowo z najdalszego progu, a gdy trafi w dalej wysunięty taras albo hubę, spływa
# po nich do krawędzi.
import math
import numpy as np
import bpy
import baza
import czolo_klif_wymiary as W
import czolo_klif_pietra as PI
import czolo_klif_bryly as C
import o_akcelerator_para as PARA
from czolo_klif_bryly import *

# (y, szerokość, z góry, z dołu — plac huby albo podnóże), w dolinach fałd
KASKADY = [(-16450, 230, 8165, 6050), (-19950, 210, 4500, 2150), (-12750, 230, 5150, 2650), (-16500, 240, 3050, 950), (-13350, 200, 560, -160), (-10250, 250, 950, -160), (-15850, 230, -950, -2050), (-8050, 190, -414, -1290),
           (-6550, 220, 0, -1430), (-3450, 260, -414, -1430), (-3080, 210, -1700, -4330), (-9950, 200, -1850, -3420), (-6100, 210, -3250, -4470), (-13050, 210, -2650, -3420), (-19780, 200, -950, -2830), (3440, 230, -414, -1430), (3480, 200, -2050, -2830), (7550, 210, -2950, -3700), (9100, 200, -1450, -2400)]

GLEBIA_W = np.array((.050, .092, .124)); SREDNIA = np.array((.165, .228, .268)); BIALA = np.array((.500, .535, .550))      # woda u źródła, w locie, spieniona
KOD_WODY = .88                                       # w grze woda z tym kodem płynie (materialToru.js, „Woda”); świeci tak samo jak 0,85
OD = 13.0                                            # ile przed licem tarasu leci woda: przed balustradą i zwisami


def barwa(p):
    """0 — woda u źródła, .5 — w locie, 1 — piana."""
    p = np.clip(np.asarray(p, float), 0, 1)[..., None]; a, b = np.clip(p * 2, 0, 1), np.clip(p * 2 - 1, 0, 1); q = (GLEBIA_W * (1 - a) + SREDNIA * a) * (1 - b) + BIALA * b; return np.concatenate([q, np.full((*q.shape[:-1], 1), KOD_WODY)], -1)


class Droga:
    """Droga wody jednej kaskady: wiersze (x, z, spienienie) w kilku słupkach y; między słupkami liniowo."""
    def __init__(d, y0, sz, z1, z0):
        d.y0, d.sz = y0, sz; j1, j0 = W.nr_stropu(z1), W.nr_stropu(z0); d.ys = np.linspace(y0 - sz * .95, y0 + sz * .95, 11); hz = np.array([h[0] for h in W.HUBY])
        def wysiegi(j):
            q = PI.glebia(j, d.ys); hub = np.zeros_like(q)
            for k in np.nonzero(np.abs(hz - W.STROPY[j]) < 1)[0]: hub = np.maximum(hub, W.huba(d.ys, *W.HUBY[k][1:4]))
            return np.maximum(q, hub), hub
        D, _ = wysiegi(j1); x = D + OD; zg = float(W.STROPY[j1]); tyl = np.clip(D - PI.glebia(j1 + 1, d.ys) - 20, 25, 160); w_ = [(D - tyl, zg + 4.5, .25), (x - 7, zg + 5.5, .30), (x, zg - 4, .42)]; d.progi = []
        for j in range(j1 - 1, j0 - 1, -1):
            z, zp = float(W.STROPY[j]), float(W.STROPY[j + 1]); E, hub = wysiegi(j); E = E + OD
            if j == j0: d.hub = hub; w_.append((x + 2, zp + (z - zp) * .5, None)); w_.append((x + 3, z + 6, 1.0)); break
            if j1 - j0 < 8 or abs(y0) < 4000 or (j1 - j) % 3 == 1: w_.append((x + 2, zp + (z - zp) * .5, None))
            nowy = np.maximum(x + 3, E); skok = nowy - x - 3
            if skok.max() > 26: w_ += [(x + 3, z + 7, .95), (nowy - 6, z + 6, .80), (nowy, z - 5, 1.0)]; d.progi.append((x + 3, nowy, z, float(skok.mean())))
            else: w_.append((nowy, z, None))
            x = nowy
        d.X = np.array([q[0] for q in w_]); d.Z = np.array([q[1] for q in w_]); d.s = np.clip((d.Z[0] - d.Z) / (d.Z[0] - d.Z[-1]), 0, 1); d.dol = z = float(W.STROPY[j0])
        wart = np.array([np.nan if q[2] is None else q[2] for q in w_]); i = np.arange(len(wart)); ok = ~np.isnan(wart); wart = np.where(ok, wart, np.interp(i, i[ok], wart[ok]) * .72); d.piana = wart

    def x(d, i, y): return np.array([np.interp(b, d.ys, d.X[a]) for a, b in zip(np.broadcast_to(i, np.shape(y)).ravel(), np.ravel(y))]).reshape(np.shape(y))


def struga(d, g, u, a, b, sz, przed, jasno, wyp=1.5, ogon=.55, nic=False):
    """Jedna wstęga od wiersza a do b: u — miejsce w kaskadzie (−1…1), boki falują osobno, koniec schodzi do ostrza."""
    i = np.arange(a, b + 1); n = len(i)
    if n < 3: return
    s = d.s[i]; t = (s - s[0]) / (s[-1] - s[0]); L_ = d.Z[0] - d.Z[-1]; roz = 1 + .55 * s ** 1.4; f1, f2, f3 = g.uniform(0, 6.28, 3)      # szerzej ku dołowi
    sr = d.y0 + u * d.sz * .5 * roz + d.sz * .035 * np.sin(s * 9 + f1) + d.sz * .02 * np.sin(s * 23 + f2); ks = np.minimum(1, .45 + t * 5) * (1 - .42 * (.5 + .5 * np.sin(s * L_ / 210 + f3)) ** 2) * np.where(t > 1 - ogon, np.clip((1 - t) / ogon, 0, 1) ** .7, 1) if b < len(d.Z) - 1 else np.minimum(1, .45 + t * 5) * (1 - .42 * (.5 + .5 * np.sin(s * L_ / 210 + f3)) ** 2)
    gr = np.cumsum(np.concatenate([[0], d.Z[i][:-1] - d.Z[i][1:] > 20])); los_ = lambda q0, q1: g.uniform(q0, q1, n)[gr]      # wiersze jednego progu mają ten sam brzeg: woda zakręca na krawędzi tarasu bez uskoku w bok
    po = sz * .5 * ks; l, p = sr - po * los_(.45, 1.5), sr + po * los_(.45, 1.5); m = sr + po * los_(-.35, .35); l, p = np.minimum(l, m - .6), np.maximum(p, m + .6)
    P = np.stack([np.stack([-d.x(i, y) - o, y, d.Z[i] + 0 * y], 1) for y, o in ((l, przed), (m, przed + wyp * np.minimum(1, po / 14)), (p, przed))], 1); w_ = np.clip(d.piana[i] * .62 + .34 * s + jasno, 0, 1); V = np.stack([barwa(w_ - q) for q in g.uniform(-.24, .40, (3, n))], 1)
    if nic: P, V = P[:, ::2], barwa(np.stack([w_ - g.uniform(-.1, .2, n), w_ - g.uniform(-.1, .2, n)], 1))      # cienka nić: jeden pas, barwa tylko wzdłuż
    plat_barw(P, V, (-1, 0, .3))


def kaskada(nr, dane, gest):
    g = los(nr, 31); d = Droga(*dane); n = len(d.Z); sz = d.sz
    ile = 5 if gest > 10 else 4
    for k, u in enumerate(np.linspace(-.78, .78, ile) + g.uniform(-.09, .09, ile)):       # szerokie strugi: niebieskawe tło, dwie albo trzy dochodzą do dołu
        kon = n - 1 if k in (1, 2, 3) else int(n * g.uniform(.45, .8)); struga(d, g, u, int(g.integers(0, 2)) * 0, max(kon, 4), sz * g.uniform(.13, .25) * (5 / ile), 0, -.06)
    for k in range(gest):                                         # białe nici w różnych miejscach i różnej długości
        a = 0 if k % 4 == 0 else int(g.integers(0, max(1, n - 5))); b = min(n - 1, a + int(g.integers(4, max(6, n // 2 + 2)))); struga(d, g, g.uniform(-1, 1) * (.72 if b == n - 1 else 1), a, b, sz * g.uniform(.026, .072), 7 + 3 * (k % 3), .28, 0, .8, True)
    return d


def niecka(d, g, n=11):
    """Misa u podnóża: kamienny brzeg, woda biała tam, gdzie uderza, turkusowa dalej. Brzeg nie jest kołem."""
    x = float(d.X[-1].mean()); a, b = d.sz * .40, d.sz * .74; cx = x + a * .22; hub = float(np.interp(d.y0, d.ys, d.hub)); k = np.linspace(0, 2 * math.pi, n + 1)[:-1]; f = 1 + .10 * np.sin(2 * k + g.uniform(0, 6)) + .06 * np.sin(3 * k + g.uniform(0, 6)); z = d.dol + 2.5
    R_ = lambda q, h, dx=0.0: np.stack([-(cx + dx + a * f * q * np.cos(k)), d.y0 + b * f * q * np.sin(k), 0 * k + z + h], 1); wolna = hub < cx + a * 1.1      # deska huby nie sięga pod całą misę
    pr = ([(R_(.10, -118, -a), KAMIEN), (R_(.62, -74, -a * .35), SPOD)] if wolna else []) + [(R_(1.05, -9 if wolna else -1), BIEL), (R_(1.08, 8), KOSC), (R_(.985, 8), KOSC), (R_(.985, 4.5), None)]
    plat(np.stack([np.concatenate([q, q[:1]]) for q, _ in pr], 1), lambda i, j: K(pr[j][1]), ('od', (-cx, d.y0, z - (40 if wolna else 0))), 40)
    T = np.array(K(WODA)); T[:3] = GLEBIA_W * 1.15; T[3] = KOD_WODY; W_ = [(R_(.985, 5), T), (R_(.70, 5), barwa(.42)), (R_(.36, 6.5), barwa(.86)), (R_(.02, 8), barwa(1.0))]; P = np.stack([np.concatenate([q, q[:1]]) for q, _ in W_], 1); V = np.repeat(np.array([v for _, v in W_])[None], n + 1, 0); V[..., :3] *= g.uniform(.86, 1.12, (n, 4))[np.arange(n + 1) % n][..., None]; plat_barw(P, V, (0, 0, 1))
    return cx, a, b, z


# ── Mgła: warstwa „para” ──
class Mgla:
    """Siatka na materiale pary: „Color” = (droga 0…1, moc, los, 0). Brzegi półrur i obłoków miękną same, bo gęstość spada z kątem patrzenia."""
    def __init__(m): m.v, m.f, m.c, m.ile = [], [], [], 0

    def plat(m, P, t, moc, l):
        nu, nv = P.shape[:2]; i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij'); q = (i * nv + j).ravel() + m.ile; m.v.append(P.reshape(-1, 3)); m.f += [np.stack([q, q + nv, q + nv + 1], 1), np.stack([q, q + nv + 1, q + 1], 1)]; m.c.append(np.stack([np.broadcast_to(t[:, None], (nu, nv)).ravel(), np.full(nu * nv, moc), np.full(nu * nv, l), np.zeros(nu * nv)], 1)); m.ile += nu * nv

    def welon(m, d, g, a, b, u, sz, moc, n=4):
        """Półrura przed strugami między wierszami a i b: gęsta przy progu, niżej rzednie."""
        i = np.arange(a, b + 1); s = d.s[i]; t = (s - s[0]) / (s[-1] - s[0]); roz = 1 + .55 * s ** 1.4; sr = d.y0 + u * d.sz * .5 * roz + d.sz * .05 * np.sin(s * 7 + g.uniform(0, 6)); r = sz * .5 * (.70 + .75 * t); k = np.linspace(0, math.pi, n + 1); y = sr[:, None] - r[:, None] * np.cos(k); x = np.stack([d.x(i, np.clip(q, d.ys[0], d.ys[-1])) for q in y.T], 1); m.plat(np.stack([-x - 14 - np.sin(k) * r[:, None] * .55, y, np.repeat(d.Z[i][:, None], n + 1, 1)], 2), t * .80, moc, g.random())

    def oblok(m, x, y, z, r, h, moc, g, n=7, rz=3):
        """Kopuła rozpylonej wody: gęsta przy ziemi, ku górze gaśnie. Sam przód i boki, od strony klifu otwarta."""
        k = np.linspace(-.62 * math.pi, .62 * math.pi, n + 1); t = np.linspace(0, 1, rz + 1); q = np.sqrt(np.clip(1 - t ** 2, 0, 1)) * (1 + .18 * np.sin(t * 5)); f = 1 + .16 * np.sin(k * 3 + g.uniform(0, 6)); m.plat(np.stack([-(x + np.outer(q, np.cos(k) * f) * r * .62), y + np.outer(q, np.sin(k) * f) * r, z + np.outer(t, 0 * k + 1) * h], 2), .05 + t * .65, moc, g.random())

    def czesc(m, nazwa):
        v = np.concatenate(m.v); v = v * (1, 1, 1); v[:, 0] *= C.STRONA; ped, baza.S.ped = baza.S.ped, False
        try: mat = PARA._material()                                          # czoło stoi przed okrętem, więc w pędzie nie rozciąga się w smugę
        finally: baza.S.ped = ped
        me = baza.siatka(nazwa, v, np.concatenate(m.f).ravel(), [('Color', 'FLOAT_COLOR', np.concatenate(m.c))], mat, plaskie=False); me.shade_smooth(); o = bpy.data.objects.new(nazwa, me); o['rodzaj'] = 'czolo'; o['poziom'] = 0; o['przenikalne'] = 'mgła kaskad, sama przezroczystość'; print(f'  {nazwa}: {len(me.polygons)} trójkątów', flush=True); return o


def zbuduj():
    m = Mgla(); brzegi = []
    for nr, dane in enumerate(KASKADY):
        g = los(nr, 57); blisko = abs(dane[0]) < 7000; d = kaskada(nr, dane, 14 if blisko else 9); cx, a, b, z = niecka(d, g); n = len(d.Z); ciecia = [0] + [int(np.nonzero(d.Z < q[2])[0][0]) - 2 for q in d.progi if q[3] > 70] + [n - 1]; ciecia = [q for i, q in enumerate(ciecia) if not i or q - ciecia[i - 1] >= 4 or q == n - 1]
        for i0, i1 in zip(ciecia, ciecia[1:]):
            for u, sz in ((-.38, .85), (.40, .75)) if blisko else ((.05, 1.35),): m.welon(d, g, i0, i1, u + g.uniform(-.1, .1), d.sz * sz, .85)
        for u, r, h, moc in ((0, .95, .80, 1.7), (-.55, .62, .50, 1.4), (.60, .56, .40, 1.4)): m.oblok(cx - a * .45, d.y0 + u * d.sz, z + 2, d.sz * r, d.sz * h, moc, g, 5 if u else 7)
        for x0, x1, zp, skok in d.progi:
            if skok > 55: m.oblok(float(x0.mean()), d.y0 + g.uniform(-.2, .2) * d.sz, zp + 3, d.sz * .5, d.sz * .30, 1.3, g, 6, 2)
        for q in range(3): t = g.uniform(-1, 1); brzegi.append((-(cx - a * .2 + g.uniform(-.2, .5) * a), d.y0 + (b + g.uniform(12, 60)) * (1 if q % 2 else -1), z, g.uniform(16, 32)))
        for x0, x1, zp, _ in d.progi[::3]: brzegi += [(-float(x1.mean()) + OD + g.uniform(12, 24), d.y0 + ku * d.sz * g.uniform(.62, .85), zp, g.uniform(16, 28)) for ku in (-1, 1)]
    brzegi = np.array(brzegi); kepy(brzegi[:, :3], brzegi[:, 3], 6, .9); return [zamknij('Klif · kaskady'), m.czesc('Klif · mgła kaskad')]
