# ZAPADLISKO · gdzie co stoi: łuki półek, pierzeje, ulice, windy, mostki, lampy. Kształt przepaści bierze z projektu (uklad.py), tu jest tylko rozkład.
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np

_TU = Path(__file__).resolve().parent; _PROJ = _TU.parents[1] / 'koncepcje/miasto-rozrywki'
for _q in (str(_PROJ), str(_PROJ.parents[1] / 'wspolne')):
    if _q not in sys.path: sys.path.append(_q)
import uklad as U  # noqa: E402

PI = math.pi
G_CIECIA = -979.0                                    # płaszczyzna ujścia: lico bastionów przy kanale
GORA = U.H_BULWARU + 4                               # krawędź korony
A, B, XS, GS = U.ZAPAD['a'], U.ZAPAD['b'], U.ZAPAD['x'], U.ZAPAD['g']
PIETRA = U.PIETRA                                    # (promień muru, wysokość półki pod nim)
Q_WNETRZA = [p[0] for p in PIETRA[1:]] + [0.0]       # gdzie półka się kończy (początek następnego muru)
WYSOKOSC = [p[1] for p in PIETRA]
GZYMS = .034                                         # o tyle półka wystaje nad niższy mur
WODA = -2151.0                                       # lustro czarnej wody (uklad_gry.LUSTRO_DNA)
POKLAD = -2143.0                                     # pokłady portu, 8 m nad lustrem
SEKTORY = 6
# Barwy światła półek
ZLOTE, BURSZTYN, MAGENTA, POMARANCZ, LAZUR, TON = (1.0, .62, .27), (1.0, .42, .12), (1.0, .055, .36), (1.0, .30, .05), (.10, .55, .75), (.18, .80, .95)


def pkt(q, a): return XS + A * np.asarray(q) * np.cos(a), GS + B * np.asarray(q) * np.sin(a)
def a_poczatku(q):
    """Kąt, przy którym łuk q dochodzi do płaszczyzny ujścia."""
    return np.arcsin(np.clip((G_CIECIA - GS) / (B * np.asarray(q, float)), -1, 1))
def qa(x, g): u, v = (np.asarray(x, float) - XS) / A, (np.asarray(g, float) - GS) / B; return np.hypot(u, v), np.arctan2(v, u) % (2 * PI) - 2 * PI * (np.arctan2(v, u) % (2 * PI) > 1.5 * PI)
def promien_krzywizny(q, a): s, c = np.sin(a), np.cos(a); return q * (A * A * s * s + B * B * c * c) ** 1.5 / (A * B)
def normalna(a): n = np.stack([np.cos(a) / A, np.sin(a) / B], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)      # na zewnątrz przepaści
def obrot_na(a): n = normalna(np.asarray(a, float)); return np.degrees(np.arctan2(-n[..., 0], n[..., 1]))            # +Y modelu od przepaści, +X z biegiem malejącego kąta


@lru_cache(None)
def _tab(q): a0 = float(a_poczatku(q)); a = np.linspace(a0, PI - a0, 6000); x, g = pkt(q, a); return a, np.concatenate([[0], np.hypot(np.diff(x), np.diff(g)).cumsum()])
def dlugosc(q): return float(_tab(round(float(q), 6))[1][-1])
def kat_s(q, s): a, d = _tab(round(float(q), 6)); return np.interp(s, d, a)
def s_kata(q, a): t, d = _tab(round(float(q), 6)); return np.interp(a, t, d)


def na_luk(q, s0):
    """Prosty model (X w stronę malejącego kąta, Y na zewnątrz przepaści, Z od półki) → plan, dokładnie po łuku q wokół drogi s0."""
    def f(P): a = kat_s(q, s0 - P[:, 0]); x, g = pkt(q, a); n = normalna(a); return np.column_stack([x + n[:, 0] * P[:, 1], g + n[:, 1] * P[:, 1], P[:, 2]])
    return f


# ── Przeszkody: rów pod Koło, Kurtyna, wieże Koła ──
def od_kola(x, g): return U.w_osi(x, g, U.KOLO['s'])
ROW = 190.0                                          # pół szerokości rowu pod dolny łuk
R_ROWU = U.KOLO['r'] + 240.0
def dno_rowu(v): return U.KOLO['h'] - np.sqrt(np.maximum(R_ROWU ** 2 - np.asarray(v, float) ** 2, 0))
def w_rowie(x, g, zapas=0.0): u, v = od_kola(x, g); return (np.abs(u) < ROW + zapas) & (np.abs(v) < R_ROWU - 20 + zapas)
A_KURTYNY = U.KURTYNA[0]
def od_kurtyny(x, g):
    """Metry w bok od osi spadającej wody (wzdłuż półki)."""
    q, a = qa(x, g); return (a - A_KURTYNY) * q * math.hypot(A * math.sin(A_KURTYNY), B * math.cos(A_KURTYNY))
SIODLO = np.array(U.osiowo(0, math.sqrt(U.KOLO['r'] ** 2 - U.KOLO['h'] ** 2), U.KOLO['s']))      # wieże Koła na Złotym Sierpie
def przy_siodle(x, g, zapas=0.0): u, v = U.w_osi(x, g, SIODLO); return (np.abs(u) < 345 + zapas) & (np.abs(v) < 235 + zapas)
STEPKA = (7900., 1250.)
# Place, na których stoją targi „Sieć” (Środek) i magazyny „Skrytka” (Dół): kąt i pół szerokości wolnego miejsca
PLACE = {0: (), 1: ((.30, 150.), (.90, 150.), (1.38, 150.), (1.98, 150.), (2.62, 150.)), 2: ((.40, 190.), (.74, 190.), (2.02, 190.), (2.52, 190.))}


# ── Rzędy zabudowy: (półka, ułamek głębokości, długości odmian, przerwy) ──
def q_rzedu(w, f): q0, q1 = PIETRA[w][0], PIETRA[w + 1][0]; return q0 - .03 - (q0 - q1 - .05) * f
def f_rzedu(w, q): q0, q1 = PIETRA[w][0], PIETRA[w + 1][0]; return (q0 - .03 - q) / (q0 - q1 - .05)


def _pakuj(q, dl, przerwa, wolne, ziarno, od=30.0):
    """Układa odcinki o długościach `dl` wzdłuż łuku q tam, gdzie `wolne(x, g, a)`. → [(s środka, numer odmiany)]"""
    L = np.random.default_rng([77, ziarno]); s, kon, W, ost = od, dlugosc(q) - od, [], -1
    while s < kon:
        kol = [i for i in L.permutation(len(dl)) if i != ost]; bylo = False
        for i in [*kol, ost] if ost >= 0 else kol:
            if s + dl[i] > kon: continue
            p = np.linspace(s, s + dl[i], 9); a = kat_s(q, p); x, g = pkt(q, a)
            if wolne(x, g, a).all(): W.append((s + dl[i] / 2, int(i))); s += dl[i] + L.uniform(*przerwa); ost = i; bylo = True; break
        if not bylo: s += 14.0
    return W


def _wolne(w, zap_row=26.0, zap_kurt=138.0, windy=True):
    def f(x, g, a):
        ok = ~w_rowie(x, g, zap_row) & (np.abs(od_kurtyny(x, g)) > zap_kurt) & (g > G_CIECIA + 70)
        if w == 0: ok &= ~przy_siodle(x, g, 20)
        if w == 2: ok &= np.hypot(x - STEPKA[0], g - STEPKA[1]) > 330
        for ap, pol in PLACE[w]: ok &= np.abs(a - ap) * PIETRA[w][0] * 3300 > pol
        if windy:
            for aw in KATY_WIND[w]: ok &= np.abs(a - aw) * PIETRA[w][0] * 3400 > 62        # aleja od windy ku krawędzi półki
        return ok
    return f


KATY_WIND = [np.radians(q) for q in ([10., 21., 118., 139., 161.], [13., 50., 73., 108., 131., 152., 170.], [16., 55., 67., 103., 124., 147., 167.], [24., 91., 120., 149.])]      # windy stoją u stóp muru w; półka w
DL_SIERP, DL_SRODEK, DL_SKUPISK = (128., 178., 236.), (118., 166., 220.), (104., 118., 96., 126.)
RZEDY = {'sierp_a': (0, .25), 'sierp_b': (0, .69), 'srodek_a': (1, .20), 'srodek_b': (1, .66), 'dol_a': (2, .24), 'dol_b': (2, .70)}


@lru_cache(None)
def rzad(nazwa):
    """Domy rzędu: tablica (n, 7): x, g, h, obrót°, skala, odmiana, kąt a."""
    w, f = RZEDY[nazwa]; q = q_rzedu(w, f); nr = list(RZEDY).index(nazwa); dl = (DL_SIERP, DL_SRODEK, DL_SKUPISK)[w]; prz = ((30, 46), (24, 40), (16, 34))[w]; P = _pakuj(q, dl, prz, _wolne(w), 10 + nr); a = kat_s(q, np.array([p[0] for p in P])); x, g = pkt(q, a); o = obrot_na(a)
    if nazwa.endswith('_b'): o = o + 180                                     # drugi rząd patrzy tyłem do przepaści? nie: fronty obu rzędów stoją ku alei między nimi
    return np.column_stack([x, g, np.full(len(a), PIETRA[w][1]), o, np.ones(len(a)), [p[1] for p in P], a])


def ulice(w):
    """Kąty ulic poprzecznych półki: przerwy między domami rzędu A i aleje wind."""
    n = ('sierp_a', 'srodek_a', 'dol_a')[w]; r = rzad(n); q = q_rzedu(w, RZEDY[n][1]); dl = (DL_SIERP, DL_SRODEK, DL_SKUPISK)[w]; s = s_kata(q, r[:, 6]); d = np.array([dl[int(i)] for i in r[:, 5]]); o = np.argsort(s); s, d = s[o], d[o]; k = s[:-1] + d[:-1] / 2; p = s[1:] - d[1:] / 2; m = (p - k) < 90; return np.sort(np.concatenate([kat_s(q, (k + p)[m] / 2), KATY_WIND[w]]))


def lampy(w):
    """Lampy uliczne półki: (n, 2) → x, g. Bieg wzdłuż alei i na ulicach poprzecznych."""
    W = []
    for f in LINIE_LAMP[w]:
        q = q_rzedu(w, f); s = np.arange(24.0, dlugosc(q) - 20, 46.0); a = kat_s(q, s); W.append(np.stack(pkt(q, a), 1))
    for a in ulice(w):
        for f in (.36, .50): W.append(np.array([pkt(q_rzedu(w, f), a)], float).reshape(1, 2))
    P = np.concatenate(W); x, g = P.T; ok = (g > G_CIECIA + 16) & ~w_rowie(x, g, 6) & (np.abs(od_kurtyny(x, g)) > 128)
    if w == 0: ok &= ~przy_siodle(x, g, -20)
    return P[ok]


def schodnie(w): return np.radians(([], [29., 62., 84., 141., 163.], [27., 74., 113., 159.], [17., 104., 136., 158.])[w])


def _co(f, w, skok, faza=0.0): q = q_rzedu(w, f); return kat_s(q, np.arange(skok * (.5 + faza), dlugosc(q) - skok * .4, skok))
def _czyste(w, f, a, r):
    """Kąty, przy których krąg o promieniu r na półce w jest wolny od rowu, wody, wież i placów."""
    x, g = pkt(q_rzedu(w, f), a); ok = ~w_rowie(x, g, r) & (np.abs(od_kurtyny(x, g)) > 128 + r) & (g > G_CIECIA + r + 10)
    if w == 0: ok &= ~przy_siodle(x, g, r)
    if w == 2: ok &= np.hypot(x - STEPKA[0], g - STEPKA[1]) > 250 + r
    for ap, pol in PLACE[w]: ok &= np.abs(a - ap) * PIETRA[w][0] * 3300 > pol + r * .4
    return a[ok]
SALONY = [(1.0, float(a)) for a in _czyste(0, 1.0, _co(1.0, 0, 520.0), 48)]
STAWY = [float(a) for a in _czyste(0, .475, _co(.475, 0, 104.0), 36)]
@lru_cache(None)
def trawniki():
    """Trawniki ogrodów Złotego Sierpa: (n, 8) x, g, kąt a, długość, szerokość, ziarno, pas, wysokość. Wyspy o miękkim brzegu między ulicami; omijają baseny i salony."""
    W = []; ul = ulice(0); L = np.random.default_rng(29); baseny = [pkt(q_rzedu(0, .475), t) for t in STAWY]; salony = [pkt(q_rzedu(0, f), t) for f, t in SALONY]
    pasy = [(q_rzedu(0, f), szer, dl0, PIETRA[0][1]) for f, szer, dl0 in ((.132, 22., 74.), (.446, 17., 46.), (.505, 17., 46.), (.918, 37., 88.), (1.036, 40., 102.))] + [(PIETRA[1][0] - .0125, 34., 92., PIETRA[0][1] + 1.0), (PIETRA[1][0] - .0275, 17., 60., PIETRA[0][1] + 1.0), (1.0 - .0060, 26., 84., GORA + 1.0), (1.0 - .0245, 25., 70., GORA + 1.0)]
    for nr, (q, szer, dl0, h) in enumerate(pasy):
        su = np.sort(np.concatenate([[14.0], s_kata(q, ul), [dlugosc(q) - 14.0]]))
        if nr > 4: su = np.arange(20.0, dlugosc(q) - 20, 236.0 if nr < 7 else 300.0)
        for s0, s1 in zip(su, su[1:]):
            w = s1 - s0 - (26 if nr < 5 else 34)
            if w < 22: continue
            n = max(1, round(w / dl0)); d = w / n
            for i in range(n):
                sr = s0 + 13 + (i + .5) * d + L.uniform(-2, 2); dl = d - 5 - L.uniform(0, 6); t = float(kat_s(q, sr)); x, g = (float(v) for v in pkt(q, t)); r = dl / 2
                if dl < 16 or w_rowie(np.array([x]), np.array([g]), 14 + r * .6)[0] or abs(float(od_kurtyny(x, g))) < 128 + r or przy_siodle(np.array([x]), np.array([g]), 8 + r * .5)[0] or nr > 6 and abs(float(od_kurtyny(x, g))) < 250 + r or g < G_CIECIA + 14 + r: continue
                if nr in (1, 2) and any(math.hypot(x - a_, g - b_) < 38 + r * .55 for a_, b_ in baseny) and dl > 30: dl, r = 26.0, 13.0
                if nr in (1, 2) and any(math.hypot(x - a_, g - b_) < 41 for a_, b_ in baseny) or nr in (3, 4) and any(math.hypot(x - a_, g - b_) < 46 + r * .75 for a_, b_ in salony): continue
                W.append((x, g, t, dl, szer * L.uniform(.85, 1.05), len(W), nr, h))
    return np.array(W)


def obrys_trawnika(w, n):
    """Miękki obrys wyspy zieleni w planie (n, 2), przeciwny do zegara."""
    x, g, t, dl, sz, zi = w[:6]; L = np.random.default_rng([31, int(zi)]); f = np.arange(n) * 2 * PI / n; e = 2.7; c, s = np.cos(f), np.sin(f); r = 1 + .10 * np.sin(2 * f + L.uniform(0, 6)) + .07 * np.sin(3 * f + L.uniform(0, 6)); u = dl / 2 * np.sign(c) * np.abs(c) ** (2 / e) * r; v = sz / 2 * np.sign(s) * np.abs(s) ** (2 / e) * r; N = normalna(t); return np.column_stack([x + u * N[1] + v * N[0], g - u * N[0] + v * N[1]])[::1]


def drzewa_sierpa():
    """Drzewa i krzewy w ogrodach Złotego Sierpa (mieszanka kontraktu): x, y, z, wysokość, promień, obrót, gatunek, odcień × 3. Gatunki: 9 palma, 10 daktylowiec, 6 pinia, 8 kwitnące, 12 krzew."""
    L = np.random.default_rng(19); W = []; pr = {9: .29, 10: .40, 6: .41, 8: .37, 12: .68}; wg = np.array([3, 2, 1, .7, 3.0]); wg /= wg.sum()
    for w in trawniki():
        n = max(3, int(w[3] * w[4] / 75)); ob = obrys_trawnika(w, 16); r = np.sqrt(L.random(n)) * .86; f = L.integers(0, 16, n); u = L.random(n)[:, None]; b = ob[f] * (1 - u) + ob[(f + 1) % 16] * u; P = w[:2] + (b - w[:2]) * r[:, None]; k = np.array([9, 10, 6, 8, 12])[L.choice(5, n, p=wg)]; k = np.where((r > .72) & (L.random(n) < .5), 12, k); h = L.uniform(8.5, 16, n) * np.where(k == 12, .30, 1); t = L.uniform(.78, 1.2, n); W.append(np.column_stack([P, np.full(n, w[7] + .6), h, h * np.array([pr[int(i)] for i in k]), L.uniform(0, 2 * PI, n), k, t * L.uniform(.92, 1.14, n), t, t * L.uniform(.8, 1, n)]))
    return np.concatenate(W)


LINIE_LAMP = [(.055, .39, .55, .845, 1.13, 1.36), (.045, .345, .515, .84, 1.12, 1.38), (.04, .42, .53, .92, 1.12, 1.36)]
