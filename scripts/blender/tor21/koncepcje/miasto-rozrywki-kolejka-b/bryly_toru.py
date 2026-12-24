# BRYŁY TORU: belka z szynami, struna i żebra łuków, kolumny, składy ze smugą światła. Działa w Blenderze i na atrapach (miasto_numpy.atrapy()).
# Wszystko w układzie planu (x, g, h); barwa = (r, g, b, kod powierzchni). Ten sam zestaw obsługuje Golfsztrom i kolejki parku: różni je tylko `Wym`.
import math
import numpy as np
from siatki import Bryla, PORC, KREM, PIASK, ZLOTO, MOSIADZ, GRAFIT, STAL, OKNA, CIEPLE, CIEPLE2, KABINA, CYJAN, CYJAN2, BETON, ROZ, FIOLET, POMAR, ZIELEN, BASEN, barwa, okrag

PI = math.pi
MUSZLA = (.69, .645, .57, 0.); KORAL = (.86, .135, .075, 0.); KORAL_S = (1.0, .20, .11, .81); BIALE = (1.0, .86, .66, .85); TURKUS = (.05, .68, .78, .85); CIEMNE = (.030, .034, .040, 0.)
UBRANIA = ((.72, .70, .66, 0), (.62, .13, .065, 0), (.045, .30, .33, 0), (.66, .40, .10, 0), (.05, .08, .16, 0), (.60, .32, .34, 0)); SKORA = (.52, .33, .22, 0.)


class Wym:
    """Wymiary belki; `k` — skala względem wielkiej kolejki (1 = belka 30 m)."""
    def __init__(self, k=1.0, barwa_szyn=ZLOTO, grzbiet=PORC, linia=CIEPLE, pod=False): self.k, self.szyny, self.grzbiet, self.linia, self.pod = k, barwa_szyn, grzbiet, linia, pod


def _pas(b, P, R, U, a, c, kol, m=None):
    """Ściana wzdłuż toru między punktami przekroju a i c = (w bok, w górę)."""
    A, C = P + R * a[0] + U * a[1], P + R * c[0] + U * c[1]; Q = np.stack([A[:-1], A[1:], C[1:], C[:-1]], 1); kol = np.asarray(kol, float)
    if m is not None: Q = Q[m]; kol = kol[m] if kol.ndim == 2 else kol
    b.czworokaty(Q, kol)


def belka(b, P, T, R, U, wym=None, naped=None, krok_zeber=24.0, zebra=True, smuga=None):
    """Belka po próbkach toru (co 10–20 m). naped: bool na próbkę — tam linia świeci turkusem. smuga: dodatkowa jasność linii (0 … 1) na próbkę."""
    w = wym or Wym(); k = w.k; z = -1.0 if w.pod else 1.0; pr = [(-4, -18.5), (4, -18.5), (7.6, -21.5), (7.6, -27.0), (5.2, -32), (0, -36.5), (-5.2, -32), (-7.6, -27.0), (-7.6, -21.5), (-4, -18.5)]; n = len(P) - 1; l = np.tile(np.asarray(w.linia, float), (n, 1)); l[:, :3] *= .80
    if naped is not None: l[naped[:-1]] = TURKUS
    if smuga is not None: q = smuga[:-1, None]; l[:, :3] = l[:, :3] * (1 + 1.8 * q) + np.array((.9, .66, .36)) * q * .8
    for i, (a, c) in enumerate(zip(pr, pr[1:])):
        kol = l if i in (2, 7) else np.asarray(w.grzbiet if i in (0, 1, 8) else MUSZLA, float); _pas(b, P, R, U, (a[0] * k, a[1] * k * z), (c[0] * k, c[1] * k * z), kol)
    f = np.linspace(0, 2 * PI, 9)[:-1]
    for s in (-1, 1):
        o = [(s * 13 * k + 2.0 * k * math.cos(q), z * -12.5 * k + 2.0 * k * math.sin(q)) for q in f]
        sz = np.tile(np.asarray(w.szyny, float), (n, 1))
        if smuga is not None: q = smuga[:-1]; g = q > .10; sz[g] = np.column_stack([np.array((1.0, .60, .26)) * (.25 + 1.15 * q[g, None]), np.full(g.sum(), .81)])      # za składem szyny żarzą się i gasną
        for a, c in zip(o, o[1:] + o[:1]): _pas(b, P, R, U, a, c, sz)
    if zebra:
        d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); s = np.arange(krok_zeber * k / 2, d[-1], krok_zeber * k); C, t, r, u = (np.stack([np.interp(s, d, q[:, j]) for j in range(3)], 1) for q in (P, T, R, U))
        for q in (-1, 1):
            rog = [C + r * (q * x * k) + u * (y * k * z) + t * (e * k) for x, y, e in ((4.5, -19.5, -4.6), (4.5, -19.5, 4.6), (12.6, -13.6, 2.4), (12.6, -13.6, -2.4), (6.0, -25.0, -3.4), (6.0, -25.0, 3.4), (12.6, -15.6, 2.0), (12.6, -15.6, -2.0))]
            for i in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 3, 7, 4), (1, 2, 6, 5)): b.czworokaty(np.stack([rog[j] for j in i], 1), w.grzbiet)


def rura(b, S, r, c, n=8): b.rura(np.asarray(S, float), r, c, n)


def struna(b, P, T, R, U, glebokosc, wym=None, krok=92.0, linia=True):
    """Druga struna pod łukiem i żebra jak ości: łuk niesie się sam. glebokosc — tablica odstępu struny od grzbietu na próbkę."""
    k = (wym or Wym()).k; g = np.asarray(glebokosc, float); C = P - U * (30 * k + g)[:, None]; m = max(1, round(24 * k / np.linalg.norm(P[1] - P[0]))); r = (4.0 + 5.5 * np.clip(g / (80 * k), 0, 1)) * k; rura(b, np.concatenate([C[::m], C[-1:]]), np.append(r[::m], r[-1]), PORC, 8); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); s = np.arange(krok * k * .5, d[-1], krok * k); G = np.stack([np.interp(s, d, (P - U * 34 * k)[:, j]) for j in range(3)], 1); D = np.stack([np.interp(s, d, C[:, j]) for j in range(3)], 1); gl = np.interp(s, d, g)
    if linia: b.rura(np.concatenate([C[::m], C[-1:]]) - np.concatenate([U[::m], U[-1:]]) * (r.max() * .75), 1.5 * k, CIEPLE2, 4)
    for i in range(len(s)):
        if gl[i] < 7 * k: continue
        rr = (1.5 + 2.2 * min(1, gl[i] / (90 * k))) * k; b.rura(np.stack([G[i], (G[i] + D[i]) / 2, D[i]]), [rr * 1.5, rr, rr * 1.4], PORC, 6)
        if i + 1 < len(s): b.rura(np.stack([G[i + 1] if i % 2 else G[i], D[i] if i % 2 else D[i + 1]]), rr * .62, ZLOTO, 5)


def stopa(b, x, g, h, r, woda=True, szyja=None):
    """Stopa kolumny jak kielich morskiej lilii: fundament, biały rozchył, pierścień światła tuż nad wodą."""
    b.toczona([(r * 2.5, h - 12, BETON), (r * 2.5, h + 3, PORC), (r * 2.4, h + 5, TURKUS if woda else CIEPLE), (r * 2.4, h + 7.5, PORC), (r * 1.7, h + 11, PORC), (r * 1.22, h + 26, PORC), ((szyja or r * .96), h + 52, None)], (x, g, 0), 18, wiek=False)


def kolumna(b, A, w_dol, ziemia, wym=None, woda=True, rozstaw=8.0, bok=None, wzgl=1.0):
    """Kolumna od belki do ziemi. A — spód grzbietu, w_dol — kierunek od toru (−U), ziemia — wysokość gruntu, bok — kierunek poprzeczny toru.
    Górą widelec o dwóch zębach obejmuje grzbiet, niżej jeden smukły trzon, u dołu stopa-kielich."""
    k = (wym or Wym()).k; A = np.asarray(A, float); H = A[2] - ziemia; d = np.asarray(w_dol, float); pz = d * np.array([1, 1, 0]); wys = min(110 * k, H * .34); W = A + d * wys * .72 + np.array([0, 0, -wys * .28]); B = np.array([W[0] + pz[0] * wys * .35, W[1] + pz[1] * wys * .35, ziemia]); hh = max(W[2] - ziemia, 1); r0, r1 = (4.4 * k + hh / 150) * wzgl, (6.0 * k + hh / 52) * wzgl
    t = np.linspace(0, 1, 13)[:, None]; S = W * (1 - t) + np.array([B[0], B[1], ziemia]) * t; e = (1 - t) * t * (1 - t) * .55; S = S + pz * e * wys; r = r0 + (r1 - r0) * t[:, 0] ** 1.6; b.rura(S, r, PORC, 12); stopa(b, B[0], B[1], ziemia, r1, woda, float(np.interp(1 - 52 / hh, t[:, 0], r)) * .99 if hh > 90 else r1 * .97); bok = np.zeros(3) if bok is None else np.asarray(bok, float)
    for z in (-1, 1): q = np.linspace(0, 1, 7)[:, None]; G0 = A + bok * z * rozstaw * k - d * 4 * k; M_ = (A + W) / 2 + bok * z * rozstaw * 1.9 * k; b.rura((1 - q) ** 2 * G0 + 2 * q * (1 - q) * M_ + q ** 2 * W, (3.2 + 1.6 * q[:, 0]) * k * (1 + hh / 1500), PORC, 8)
    b.toczona([(r0 * 1.25, W[2] - 9 * k, ZLOTO), (r0 * 1.45, W[2] - 3 * k, ZLOTO), (r0 * 1.2, W[2] + 3 * k, None)], (W[0], W[1], 0), 14, wiek=False); return B


KORAL_C, WNETRZE = (.70, .060, .030, 0.), (.30, .040, .028, 0.); ZAR = (1.75, .11, .055, .81)
def _wagon(b, C, t, r, u, dl, sz, przod, tyl, ludzie, k, barwy):
    """Jeden wagon: kadłub jak łódź bez dachu, burta sięga pasażerom do ramion, po bokach żarząca się linia, nad rzędami cienkie pałąki, pod spodem wózki.
    Zero w pionie to głowa pasażera. ludzie: 0 — pusty, 1 — z daleka, 2 — z bliska (głowy, ręce w górze, zagłówki)."""
    def q(x, y, z): return C + t * x * k + r * y * k + u * z * k
    n = 9; s = np.linspace(-dl / 2, dl / 2 + (16 if przod else 0), n + (5 if przod else 0)); w = np.where(s > dl / 2, np.sqrt(np.clip(1 - ((s - dl / 2) / 17) ** 2, .02, 1)), 1.0) * sz / 2; w = w * (1 - .10 * np.clip((-s - dl / 2 + 5) / 5, 0, 1) * tyl); opad = np.where(s > dl / 2, 5.4 * np.clip((s - dl / 2) / 16, 0, 1) ** 1.7, 0.0); bok, lin, dno = barwy
    for z in (-1, 1):
        for (a0, h0), (a1, h1), c in (((.55, -10.6), (.90, -9.0), KORAL_C if bok is KORAL_C else bok), ((.90, -9.0), (.95, -7.9), lin), ((.95, -7.9), (1.0, -5.6), bok), ((1.0, -5.6), (1.012, -3.9), lin), ((1.012, -3.9), (1.0, -1.5), bok), ((1.0, -1.5), (.965, -.35), PORC), ((.965, -.35), (.915, -.42), PORC), ((.915, -.42), (.90, -1.7), WNETRZE)):
            o0, o1 = opad * np.clip((h0 + 9) / 8, 0, 1), opad * np.clip((h1 + 9) / 8, 0, 1); A, B = np.stack([q(x, z * a0 * y, h0 - e) for x, y, e in zip(s, w, o0)]), np.stack([q(x, z * a1 * y, h1 - e) for x, y, e in zip(s, w, o1)]); b.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), c)
    m = s <= dl / 2 + .1; pas = lambda y, h, c, o=0: b.czworokaty(np.stack([[q(x, -y * e, h - o * p), q(x1, -y * e1, h - o * p1), q(x1, y * e1, h - o * p1), q(x, y * e, h - o * p)] for x, x1, e, e1, p, p1 in zip(s, s[1:], w, w[1:], opad, opad[1:])]), c); pas(.90, -1.7, WNETRZE); pas(.55, -10.6, bok); e = s[0]; b.czworokaty([[q(e, -w[0], -8.6), q(e, w[0], -8.6), q(e, w[0], -.4), q(e, -w[0], -.4)]], (1.0, .05, .03, .81) if tyl else bok)
    if przod:                                                                          # gładki dziób z owiewką i dwa reflektory
        j = s > dl / 2 - 3.5; ss, ww, gg = s[j], w[j], opad[j]; f = np.linspace(-1, 1, 9); R_ = [np.stack([q(x, y * .965 * v, -.35 - g + .9 * (1 - v * v) * (1 if x > dl / 2 else 0)) for v in f]) for x, y, g in zip(ss, ww, gg)]
        for A, B in zip(R_[1:], R_[2:]): b.pasmo(A, B, PORC, False)
        for z in (-1, 1): b.czworokaty([[q(dl / 2 + 8, z * sz * .445, -6.0), q(dl / 2 + 15.7, z * sz * .16, -6.4), q(dl / 2 + 15.5, z * sz * .16, -4.2), q(dl / 2 + 8, z * sz * .447, -3.0)]], BIALE)
        b.czworokaty([[q(dl / 2 + 16.5, -sz * .15, -7.2), q(dl / 2 + 16.5, sz * .15, -7.2), q(dl / 2 + 16.3, sz * .15, -5.6), q(dl / 2 + 16.3, -sz * .15, -5.6)]], BIALE)
    for x in (-dl * .3, dl * .3):                                                       # wózki na szynach
        for z in (-1, 1): Q = [q(x + i, z * 13 + j, e) for e in (-15.5, -9.0) for i, j in ((-3, -2.2), (3, -2.2), (3, 2.2), (-3, 2.2))]; b.czworokaty([[Q[0], Q[1], Q[5], Q[4]], [Q[2], Q[3], Q[7], Q[6]], [Q[1], Q[2], Q[6], Q[5]], [Q[3], Q[0], Q[4], Q[7]]], MOSIADZ)
    for x in (-dl * .40, dl * .06):                                                      # pałąki nad rzędami, jak żebra
        f = np.linspace(0, PI, 41 if ludzie > 1 else 11); S = np.stack([q(x + 2.2 * math.sin(e), sz * .475 * math.cos(e), -.6 + 8.2 * math.sin(e)) for e in f]); b.rura(S, .36 * k if ludzie > 1 else .55 * k, PORC, 10 if ludzie > 1 else 4); b.rura(S + u * .42 * k, .11 * k if ludzie > 1 else .75 * k, tuple(np.array(lin[:3]) * (.45 if ludzie > 1 else 1)) + (lin[3],), 6)
    if not ludzie: return
    if ludzie > 1: return                                                               # z bliska: osobna, gładka bryła z `pasazerowie`
    import pasazerowie as PS
    L = np.random.default_rng([int(abs(C[0])), int(abs(C[1]))]); S, W_, K_ = [], [], []
    for x in PS.rzedy(dl):
        for y in PS.MIEJSCA: ub = UBRANIA[L.integers(0, 6)]; S += [(x, y, -1.7), (x - .5, y, -1.25), (x - .15, y, -1.2), (x - .15, y, -.50)]; W_ += [(1.0, .62, .45), (.16, .62, 1.0), (.26, .44, .68), (.21, .18, .26)]; K_ += [KORAL_C, (.56, .53, .47, 0.), ub, SKORA]
    S, W_, K_ = np.array(S), np.array(W_), np.array(K_, float); e = np.array([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0), (-.5, -.5, 1), (.5, -.5, 1), (.5, .5, 1), (-.5, .5, 1)]); V = S[:, None] + e[None] * W_[:, None]; V = C + (V[..., :1] * t + V[..., 1:2] * r + V[..., 2:] * u) * k
    for i in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)): b.czworokaty(V[:, i], K_)


def sklad(b, ramka, s, wagonow=9, dl=27.0, przerwa=3.0, sz=27.0, k=1.0, ludzie=False, barwy=None, pod=False):
    """Skład na torze. ramka(s) → (P, T, R, U) w metrze toru; s — środek składu."""
    barwy = barwy or (KORAL_C, ZAR, WNETRZE); C = s + (np.arange(wagonow) - (wagonow - 1) / 2)[::-1] * (dl + przerwa) * k
    for i, q in enumerate(C):
        P, T, R, U = ramka(q); U = -U if pod else U; R = -R if pod else R; _wagon(b, P, T, R, U, dl, sz, i == 0, i == wagonow - 1, 2 if ludzie == 2 and i < 2 else min(int(ludzie), 1), k, barwy)
        if i: q1 = C[i - 1] - dl * k / 2; q0 = q + dl * k / 2; A, B = ramka(q0), ramka(q1); z = -1 if pod else 1; b.rura(np.stack([A[0] - A[3] * 8 * k * z, B[0] - B[3] * 8 * k * z]), 2.2 * k, CIEMNE, 6)
