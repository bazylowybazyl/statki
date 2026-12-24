# MIASTO B · park „Wielka Rafa”: wszystko, co leży na wyspach między atrakcjami — promenada wzdłuż alei świetlnej, plac wieży, meble promenady,
# mostki, pomosty nad laguną, drzewa. Sam grunt i plaże wysp rysuje „Morze”, podłogę świetlną „Podłogi”: tu jest to, co stoi na nich i obok nich.
from kolo_narzedzia import *
import json
import uklad as U
import park as K
from kolo_atrakcje import MACICA, TURK, WODA_B

H0, R0, S0 = K.H_PLACU, K.R0, K.S
_G = json.loads((TU.parents[4] / 'assets/terra-nova/tor21-drzewa/drzewa.json').read_text(encoding='utf-8'))['gatunki']; GAT = {q['nazwa']: i for i, q in enumerate(_G)}; PROM = np.array([q['promien'] for q in _G])


def drzewa(P, wys, mix, L):
    """Punkty (n, 3) → wiersze opis['drzewa']: x, y, z, wysokość, promień, obrót, gatunek, odcień × 3 (los jak `wzory.sadz` projektu)."""
    P = np.asarray(P, float).reshape(-1, 3); n = len(P); p = np.array(list(mix.values()), float); i = L.choice([GAT[k] for k in mix], n, p=p / p.sum()); w = wys * L.uniform(.8, 1.25, n) * np.where(i == GAT['krzew'], .42, 1.0); t = np.repeat(L.uniform(.8, 1.25, n)[:, None], 3, 1) * np.stack([L.uniform(.92, 1.15, n), np.ones(n), L.uniform(.82, 1.0, n)], 1); return np.column_stack([P, w, w * PROM[i], L.uniform(0, 6.28, n), i, t])


def bieg(r, k, z): a = np.radians(k); return np.column_stack([r * np.cos(a), r * np.sin(a), np.broadcast_to(np.asarray(z, float), np.shape(a))])


def odcinki(r, brzeg=34.0):
    """Zakresy kąta [°], w których pas alei na promieniu r leży na lądzie i omija atrakcje."""
    k = np.arange(-180, 180, .5); x, g = U.biegun_parku(r, k); od = lambda q: np.hypot(x - q[0], g - q[1]); ok = (U.park_lad(x, g) > brzeg) & (od(K.MUSZLA_B) > 196) & (od((K.LILIOWIEC['x'], K.LILIOWIEC['g'])) > 147) & (od((K.UKWIAL['x'], K.UKWIAL['g'])) > 78) & (od((K.KOLYSKA['x'], K.KOLYSKA['g'])) > 62) & (od((K.X_BRAMY, K.G_BRAMY)) > 128)
    for a, c, p in K.PERLY: ok &= od((a, c)) > p + 13
    W, p = [], None
    for i in range(len(k)):
        if ok[i] and p is None: p = k[i]
        if p is not None and (not ok[i] or i == len(k) - 1): (W.append((p, k[i - 1])) if k[i - 1] - p > 2.5 else None); p = None
    return W


def aleja(S):
    """Zero w środku laguny parku. Po obu stronach alei świetlnej: krawężnik z linią światła, posadzka, niski mur z żywopłotem; osobno plac wieży."""
    for s in (-1, 1):
        for a, b in odcinki(R0 + s * 36):
            n = max(3, int((b - a) * math.radians(1) * R0 / S.p(10.5, 56, 150))); k = np.linspace(a, b, n); r = lambda d, z: bieg(R0 + s * d, k, z)
            if S.q == 2: S.bryla(np.stack([r(26.2, H0 - 2), r(26.2, H0 + 1.0), r(42, H0 + 1.8), r(42, H0 - 2)], 1), np.broadcast_to(np.array([CIEPLE2, POSADZKA, ZIELEN, KREM], float), (n - 1, 4, 4)), (PORC, PORC)); continue
            S.bryla(np.stack([r(26.2, H0 - 2), r(26.2, H0 + .62), r(26.8, H0 + .95), r(27.5, H0 + .95), r(27.8, H0 + .46), r(38.2, H0 + .46), r(38.2, H0 - 2)], 1), np.broadcast_to(np.array([CIEPLE, PORC, PORC, PORC, POSADZKA, KREM, KREM], float), (n - 1, 7, 4)), (PORC, PORC))
            S.bryla(np.stack([r(38.0, H0 - 2), r(38.0, H0 + 1.5), r(38.5, H0 + 1.7), r(39.4, H0 + 1.7), r(39.6, H0 + 2.9), r(41.8, H0 + 2.9), r(42.2, H0 + .6), r(42.2, H0 - 2)], 1), np.broadcast_to(np.array([PORC, PORC, PORC, ZIELEN, ZIELEN, ZIELEN2, KREM, KREM], float), (n - 1, 8, 4)), (PORC, PORC))
    c = np.array([K.LILIOWIEC['x'], K.LILIOWIEC['g']]) - S0; f = np.linspace(0, TAU, S.p(81, 25, 11)); x, g = c[0] + S0[0] + 140 * np.cos(f), c[1] + S0[1] + 140 * np.sin(f); ok = (U.park_lad(x, g) > 14) & (np.abs(np.hypot(x - S0[0], g - S0[1]) - R0) > 27); i = 0
    while i < len(f):                                                                      # plac wieży: krawężnik na obwodzie podłogi, przerwany tam, gdzie wchodzi aleja
        if not ok[i]: i += 1; continue
        j = i
        while j + 1 < len(f) and ok[j + 1]: j += 1
        if j > i + 1: q = f[i:j + 1]; w = lambda r, z: np.column_stack([c[0] + r * np.cos(q), c[1] + r * np.sin(q), 0 * q + z]); S.bryla(np.stack([w(135.4, H0 - 3), w(135.4, H0 + .62), w(136, H0 + .95), w(137, H0 + .95), w(137.4, H0 + .46), w(146, H0 + .46), w(146, H0 - 3)], 1), np.broadcast_to(np.array([CIEPLE, PORC, PORC, PORC, POSADZKA, KREM, KREM], float), (len(q) - 1, 7, 4)), (PORC, PORC))
        i = j + 1


def promenada(S, odm=0):
    """Odcinek 20 m wzdłuż alei: donica z ławką, latarnia, stragan albo parasole, kilka osób. +Y patrzy ku alei."""
    if S.q == 2: S.pudla([(-4.5, -2.4, 0), (4.4, -2.4, 0 if odm == 0 else 2.2)], ((9.5, 3.0, 1.9), (4.6, 3.6, 3.0 if odm == 0 else .6)), ((.34, .36, .27, 0), PORC2 if odm == 0 else (.45, .22, .19, 0)), (ZIELEN, (.72, .34, .28, 0))); return
    S.pudla([(-4.5, -2.4, 0)], (9.5, 3.0, 1.0), PORC, ZIELEN); S.kepy([(-7.6, -2.4, .9), (-4.6, -2.5, .9), (-1.6, -2.3, .9)], 1.35, ZIELEN, 1.0, 3 + odm)
    S.prety([(9, -1.6, 0)], [(9, -1.6, 7.4)], .16, PORC, S.p(5, 3)); S.toczona([(.12, 7.2, ZLOTO), (.62, 7.7, BIALE), (.62, 8.3, BIALE), (.1, 8.9, None)], (9, -1.6, 0), S.p(8, 4), wiek=False)
    if S.q:
        if odm == 0: S.pudla([(4.4, -2.6, 0)], (4.6, 2.4, 2.4), PORC2); S.pudla([(4.4, -2.2, 2.4)], (5.0, 3.8, .7), (.78, .38, .32, 0))
        else: [S.toczona([(1.75, 2.35, c), (.06, 3.1, None)], (x, -1.4, 0), 6, wiek=False, spod=True) for x, c in ((2.6, KORAL), (6.0, TURK))]
        S.pudla([(-6.5, 2.2, 0), (.8, 1.6, 0), (6.2, 2.6, 0)], (.7, .5, 1.7), [UBRANIA[i] for i in (1, 2, 0)]); return
    S.pudla([(-4.5, .1, .42)], (7.4, 1.0, .12), DREWNO_P, spod=True); S.pudla([(-7.2, .1, 0), (-1.8, .1, 0)], (.3, .8, .42), PORC)
    if odm == 0:                                                                          # stragan z pasiastą markizą
        S.pudla([(4.4, -2.6, 0)], (4.6, 2.4, 1.05), PORC2, DREWNO_P); S.pudla([(4.4, -3.7, 0)], (4.6, .2, 2.9), KABINA); S.prety([(2.2, -1.2, 0), (6.6, -1.2, 0)], [(2.2, -1.2, 2.6), (6.6, -1.2, 2.6)], .07, ZLOTO, 4)
        for i in range(6): x = 1.9 + i * .84; S.plat(np.array([[(x, -4.0, 3.25), (x, -.3, 2.45)], [(x + .84, -4.0, 3.25), (x + .84, -.3, 2.45)]]), .08, KORAL if i % 2 else PORC, KREM)
    else:
        for x, c in ((2.6, KORAL), (6.0, TURK)): S.toczona([(.07, 0, PORC), (.07, 2.4, c), (1.75, 2.35, c), (.06, 3.1, None)], (x, -1.4, 0), 8, wiek=False); S.toczona([(.12, 0, PORC), (.1, .72, PORC), (.62, .74, DREWNO_P), (.6, .8, DREWNO_P)], (x, -1.4, 0), 7); S.pudla([(x - 1.05, -1.4, 0), (x + 1.05, -1.4, 0)], (.5, .5, .45), DREWNO_P)
    L = los(17, odm); n = 7; p = np.column_stack([L.uniform(-9, 9, n), L.uniform(.9, 3.4, n), np.zeros(n)]); k = L.uniform(0, 3.1, n); ub = np.array(UBRANIA, float)
    S.pudla(p, (.34, .22, .84), ub[L.integers(3, 6, n)], kat=k); S.pudla(p + (0, 0, .84), (.44, .26, .60), ub[L.integers(0, 6, n)], kat=k); S.pudla(p + (0, 0, 1.46), (.21, .23, .27), SKORA, kat=k)


def _mostek(S, P, szer, filary):
    """Pokład po łamanej P (n, 3): posadzka, balustrada z linią światła, wygięty spód, filary jak płetwy."""
    d = np.gradient(P, axis=0); d[:, 2] = 0; d /= np.linalg.norm(d, axis=1, keepdims=True); p = np.column_stack([-d[:, 1], d[:, 0], 0 * d[:, 0]]); w = lambda o, z: P + p * o + (0, 0, z); s = szer / 2
    if S.q == 0: O = [(-s + 3, -4.2, PORC2), (s - 3, -4.2, PORC), (s, -.9, PORC), (s + .15, .1, CIEPLE), (s + .15, 1.1, PORC), (s, 2.5, ZLOTO), (s - .5, 2.5, PORC), (s - .6, 0, POSADZKA), (-s + .6, 0, PORC), (-s + .5, 2.5, ZLOTO), (-s, 2.5, PORC), (-s - .15, 1.1, CIEPLE), (-s - .15, .1, PORC), (-s, -.9, PORC)]
    elif S.q == 1: O = [(-s + 3, -4.2, PORC2), (s - 3, -4.2, PORC), (s, 0, CIEPLE), (s, 2.4, PORC), (s - .8, 0, POSADZKA), (-s + .8, 0, PORC), (-s, 2.4, CIEPLE), (-s, 0, PORC)]
    else: O = [(-s, -3, PORC), (s, -3, CIEPLE), (s, 1, POSADZKA), (-s, 1, CIEPLE)]
    S.bryla(np.stack([w(o, z) for o, z, _ in O], 1), np.broadcast_to(np.array([q[2] for q in O], float), (len(P) - 1, len(O), 4)), (PORC, PORC))
    if S.q == 2: return
    for i in filary:
        a = math.atan2(d[i, 1], d[i, 0]); f = superel(3.6, s * .62, S.p(12, 6)); c, q = math.cos(a), math.sin(a); f = f @ np.array([[c, q], [-q, c]]); S.slup(f + P[i, :2], (4, P[i, 2] - 9, P[i, 2] - 3.6), PORC, None, (.72, .78, 1.25), P[i, :2])
    if S.q: e = np.arange(1, len(P) - 1); [S.prety(w(z * (s - 1.4), 0)[e], w(z * (s - 1.4), 7.4)[e], .3, PORC, 3) for z in (-1, 1)]; return
    e = np.arange(2, len(P) - 1, 3)
    for z in (-1, 1): b = w(z * (s - 1.4), 0)[e]; S.prety(b, b + (0, 0, 6.6), .16, PORC, 5); S.pudla(b + (0, 0, 6.6), (.9, .9, 1.1), BIALE, spod=True)


def superel(a, b, n): f = np.arange(n) * TAU / n; return np.stack([a * np.cos(f), b * np.sin(f)], 1)


def mostek_brama(S):
    """Z bulwaru plaży kanałowej pod Bramę Fal; zero w połowie długości, w osi x."""
    a, c, s = np.array(U.MOST_PARKU[0]), np.array(U.MOST_PARKU[1]), U.MOST_PARKU[2]; n = S.p(25, 9, 5); t = np.linspace(0, 1, n); l = float(np.linalg.norm(c - a)); _mostek(S, np.column_stack([0 * t, (t - .5) * l, H0 + .6 + 5.5 * np.sin(PI * t)]), s, range(4, n - 3, 4) if S.q == 0 else range(2, n - 2, 2))


def mostek_luk(S, a=0.0, b=10.0):
    """Mostek nad kanałem między wyspami, po łuku alei; zero w środku laguny parku."""
    n = S.p(23, 9, 5); k = np.linspace(a, b, n); t = np.linspace(0, 1, n); P = bieg(R0, k, 0.0); P[:, 2] = H0 + .6 + 5.5 * np.sin(PI * t); _mostek(S, P, 24.0, range(4, n - 3, 4) if S.q == 0 else range(2, n - 2, 2))


POMOSTY = (-100.0, -12.0, 22.0, 108.0, 162.0, 196.0)
def pomost(S):
    """Pomost nad laguną parku: deska 64 × 7 m na palach, na końcu altana-muszla, dwie łódki. +X w stronę wody, zero na brzegu, z = 0 na lustrze."""
    S.pudla([(30, 0, 2.2)], (68, 7, .7), PORC2, DREWNO_P, spod=True); m = S.p(20, 9, 5); S.slup(superel(12, 12, m) + (66, 0), (2.0, 2.9), PORC2, DREWNO_P, spod=True)
    if S.q == 2: S.toczona([(9, 6.5, PORC), (.3, 10.5, None)], (66, 0, 0), 6, wiek=False); return
    f = np.arange(m) * TAU / m; r = np.linspace(.03, 1, S.p(5, 3)); g = np.linspace(0, TAU, S.p(21, 10)); P = np.stack([np.column_stack([66 + 10 * q * np.cos(g) * (1 + .05 * np.cos(g * 10)), 10 * q * np.sin(g) * (1 + .05 * np.cos(g * 10)), 10.6 - 4.2 * q ** 2 + .5 * q * np.cos(g * 10)]) for q in r]); S.plat(P, .35, PORC, KABINA, CIEPLE, N=np.broadcast_to([0, 0, 1.], P.shape))
    a = np.arange(S.p(8, 4)) * TAU / S.p(8, 4) + .2; S.prety(np.column_stack([66 + 8.4 * np.cos(a), 8.4 * np.sin(a), 0 * a + 2.8]), np.column_stack([66 + 8.6 * np.cos(a), 8.6 * np.sin(a), 0 * a + 7.4]), .22, ZLOTO, 4)
    if S.q: S.pudla([(14, 7.4, 0), (32, -7.2, 0), (47, 7.0, 0)], (7.6, 2.4, .9), (KORAL, TURK, MIOD), DREWNO_P); return
    x = np.arange(4, 60, 9.); [S.prety(np.column_stack([x, 0 * x + z * 3.1, 0 * x - 3]), np.column_stack([x, 0 * x + z * 3.1, 0 * x + 3.6]), .32, PORC2, 5) for z in (-1, 1)]
    for z in (-1, 1): S.pudla([(27, z * 3.35, 2.92)], (56, .22, .16), CIEPLE); S.prety(np.column_stack([x, 0 * x + z * 3.3, 0 * x + 2.9]), np.column_stack([x, 0 * x + z * 3.3, 0 * x + 4.0]), .07, PORC, 4)
    S.toczona([(2.6, 2.9, PORC2), (2.6, 4.0, DREWNO_P), (2.9, 4.05, DREWNO_P)], (66, 0, 0), 12)
    for i, (x0, z, c) in enumerate(((14, 7.4, KORAL), (32, -7.2, TURK), (47, 7.0, MIOD))):
        t = np.linspace(-1, 1, 9); w = 1.5 * np.sqrt(np.clip(1 - np.abs(t) ** 2.6, .03, 1)); O = ((-.5, -.3, c), (.5, -.3, c), (1, .9, PORC), (.86, .95, DREWNO_P), (.7, .3, DREWNO_P), (-.7, .3, DREWNO_P), (-.86, .95, PORC), (-1, .9, c)); S.bryla(np.stack([np.column_stack([x0 + 4.6 * t, z + a_ * w, h + .5 * np.maximum(t, 0) ** 3 * (h > 0)]) for a_, h, _ in O], 1), np.broadcast_to(np.array([q[2] for q in O], float), (8, 8, 4)), (c, c))


def noga(S):
    """Noga siodła po stronie kanału: siodło wisi 1,6 km nad dnem. Od porcelany u góry po rdzę u stóp; dwie nogi spinają rozpory pod obręczą. Zero jak w `siodlo`."""
    D = U.H_DNA; n = S.p(20, 8, 6); ob = superelipsa_(1, 1, n, 4.0); w = lambda sx, sy, z: np.column_stack([ob[:, 0] * sx / 2, ob[:, 1] * sy / 2, np.full(n, float(z))]); zz = [-552, -600, -720, -900, -1100, -1330, -1560, -1760, -1960, -2090, -2120, D - 6]; sx = [186, 176, 138, 112, 104, 104, 108, 118, 134, 152, 190, 196]; sy = [392, 360, 286, 236, 220, 220, 226, 244, 270, 300, 350, 356]
    if S.q < 2:
        R_, C = [], []; kr = 28.0; z = -552.0
        while z > -2090:
            z1 = max(-2090.0, z - kr); a, b = (np.interp(-q, [-v for v in zz], sx) for q in (z, z1)); c, d = (np.interp(-q, [-v for v in zz], sy) for q in (z, z1)); okno = int(-z / kr) % 3 != 0; dol = z < -1300; R_ += [w(a, c, z), w(a, c, z - kr * .16), w(a - 6, c - 6, z - kr * .2)]; C += [PORC if z > -900 else BETON if not dol else RDZA2, SMOLA if dol else CIEPLE2, (OKNA if okno else PORC2 if z > -900 else BETON) if not dol else (OKNA if okno and int(-z / kr) % 2 else RDZA)]; z = z1
        S.bryla(np.stack(R_[::-1]), np.array(C[::-1][1:], float), pokaz=(False, True)); S.slup(ob, (0, 1), PORC) if False else None
        S.bryla(np.stack([w(a, b, z) for a, b, z in ((196, 356, D - 6), (190, 350, D + 40), (156, 306, D + 66), (146, 296, D + 90))]), np.array([RDZA2, barwa(POMAR, .8), RDZA2], float), (None, RDZA), pokaz=(False, True))
    else: S.bryla(np.stack([w(sx[i], sy[i], zz[i]) for i in (11, 9, 5, 3, 0)]), np.array([RDZA2, RDZA, BETON, PORC2], float), pokaz=(False, True)); 
    for z, c in ((-1000, PORC2), (-1380, BETON), (-1760, RDZA2)):                           # rozpory: połowa do osi obręczy, druga należy do bliźniaczej nogi
        t = np.linspace(0, 1, S.p(7, 4, 2)); L_ = np.column_stack([-40 - 199 * t, 0 * t, z + 46 * np.sin(t * PI / 2)]); S.rura(L_, 17 - 5 * t, c, S.p(8, 5, 3), w=(1.9, 1.0), konce=False)
        if S.q == 0: S.rura(L_ - (0, 0, 13), 1.4, (CIEPLE, barwa(POMAR, .9), ROZ)[(-z - 1000) // 380], 4, konce=False)
    if S.q == 2: return
    zz_, sx_ = [-v for v in zz], sx
    for y in S.p((-.62, -.2, .2, .62), (-.4, .4)):
        for s in (-1, 1): z = np.array(zz[:-2], float); S.rura(np.column_stack([s * (np.interp(-z, zz_, sx_) / 2 + 1), y * np.interp(-z, zz_, sy) / 2, z]), 4.6, PORC2 if y > 0 else STAL, S.p(4, 3), konce=False)
    if S.q: return
    L = los(77)
    for i in range(46): z = L.uniform(-2060, -1330); s = L.choice((-1, 1)); W = L.uniform((9, 14, 9), (18, 34, 20)); y = L.uniform(-.36, .36) * np.interp(-z, zz_, sy); x = s * np.interp(-z, zz_, sx_) / 2; S.pudla([(x + s * (W[0] / 2 - 4), y, z)], W, (RDZA, MORSKA, BETON, (.12, .135, .14, .23))[i % 4], spod=True); S.pudla([(x + s * (W[0] - 3.6), y, z + W[2] * .34)], (1.1, W[1] * .72, 3.4), (KABINA, KABINA, KABINA, ROZ, CYJAN)[i % 5], spod=True)
    for i in range(8): s = L.choice((-1, 1)); y = L.uniform(-90, 90); z = np.linspace(-1300, D + 60, 7); S.rura(np.column_stack([s * (np.interp(-z, zz_, sx_) / 2 + 4), y + L.uniform(-16, 16, 7), z]), L.uniform(1.8, 4), (RDZA, STAL, MORSKA)[i % 3], 6, konce=False)


def superelipsa_(a, b, n, p): f = np.arange(n) * TAU / n + PI / n; c, s = np.cos(f), np.sin(f); return np.stack([a * np.sign(c) * np.abs(c) ** (2 / p), b * np.sign(s) * np.abs(s) ** (2 / p)], 1)


def zielen_parku():
    """Drzewa wysp: ten sam los co w projekcie (atrakcje.park_stale), wokół alei, atrakcji i pawilonów zostaje wolne."""
    from bryly_parku_miejsca import pawilony
    M = np.array([q[:2] for q in pawilony()]); L = np.random.default_rng(11); n = 22000; r, k = R0 + L.uniform(-220, 240, n), L.uniform(-180, 180, n); x, g = U.biegun_parku(r, k); ok = (U.park_lad(x, g) > 25) & (U.szum(x / 60, g / 60, 3) < .70); x, g = x[ok], g[ok]; z = np.concatenate([K.zajete(x[a:a + 3000], g[a:a + 3000], 6) for a in range(0, len(x), 3000)]); od = np.min(np.hypot(x[:, None] - M[None, :, 0], g[:, None] - M[None, :, 1]), 1); ok = ~z & (od > 34) & (np.abs(np.hypot(x - S0[0], g - S0[1]) - R0) > 54); x, g = x[ok], g[ok]
    return drzewa(np.column_stack([x - S0[0], g - S0[1], U.wysokosc(x, g) - .3]), 15, dict(palma=4, daktylowiec=2.5, pinia=1.2, kwitnace=1.8, krzew=2.2, bananowiec=.6), L)


def zielen_muszli():
    L = los(12); B = K.bystrze(); q = np.nonzero(B['s'] < B['s'][-1] - B['zjazd'] - 60)[0][::5]; ro = B['P'][q, :2] - np.array(K.MUSZLA_B); m = ro / np.linalg.norm(ro, axis=1, keepdims=True); return drzewa(np.column_stack([ro - m * 21, B['P'][q, 2] + 5]), 10, dict(palma=3, krzew=2, kwitnace=.6), L)


def rozstaw():
    from bryly_parku_miejsca import promenada as prom
    a, c = (np.array(q) for q in U.MOST_PARKU[:2]); s = U.KOLO['s']; w = lambda u, v: tuple(map(float, U.osiowo(u, v, s))); R1 = math.sqrt(U.KOLO['r'] ** 2 - U.KOLO['h'] ** 2); P = prom(); W = dict(aleja_parku=[(*S0, 0, 0, 1, 0)], mostek_brama=[(*((a + c) / 2), 0, 0, 1, 0)], promenada_parku_0=[q for q in P if q[5] % 2 == 0], promenada_parku_1=[q for q in P if q[5] % 2 == 1], noga_siodla=[(*w(-238, -R1), 0, U.OS + 180, 1, 0), (*w(238, -R1), 0, U.OS, 1, 1)])
    for i in range(len(K.MOSTKI)): W[f'mostek_luk_{i}'] = [(*S0, 0, 0, 1, 0)]
    O = []
    for k in POMOSTY:                                                                      # brzeg laguny po wewnętrznej stronie wyspy
        r = np.arange(R0, 420, -1.0); x, g = U.biegun_parku(r, k); i = int(np.argmax(U.park_lad(x, g) < 6)); O.append((float(x[i]), float(g[i]), U.H_WODY, k + 180, 1, len(O)))
    W['pomost_parku'] = O; return W


def czesci():
    o = lambda n, b, **k: dict(nazwa=n, budzet=b, **k); W = dict(aleja_parku=czesc(aleja, o('Aleja parku', 14000, progi=(1800, 5000, 90000), drzewa=zielen_parku())), promenada_parku_0=czesc(promenada, o('Promenada parku ze straganem', 1400, drobne=True, progi=(520, 1600, 7000)), odm=0), promenada_parku_1=czesc(promenada, o('Promenada parku z parasolami', 1400, drobne=True, progi=(520, 1600, 7000)), odm=1), mostek_brama=czesc(mostek_brama, o('Most wejściowy parku', 4000, progi=(1900, 7000, 90000))), pomost_parku=czesc(pomost, o('Pomost nad laguną parku', 3000)), noga_siodla=czesc(noga, o('Noga siodła Koła', 12000, progi=(4500, 13000, 90000))))
    for i, (a, b) in enumerate(K.MOSTKI): W[f'mostek_luk_{i}'] = czesc(mostek_luk, o('Mostek między wyspami', 4000, progi=(1900, 7000, 90000)), a=a, b=b)
    return W
