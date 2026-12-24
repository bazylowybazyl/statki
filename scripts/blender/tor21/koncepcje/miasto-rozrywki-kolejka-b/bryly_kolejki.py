# BRYŁY GOLFSZTROMU: belka, łuki na strunie, kolumny, dworzec „Muszla”, kołnierz za Kurtyną, krater w morzu, składy. Układ planu (x, g, h).
import math
import numpy as np
import golfsztrom as F
import uklad as U
import mapy
import bryly_toru as BT
from bryly_toru import *

KROK_BELKI = 12.0
# Łuki, które niosą się same: (od, do, największa głębokość struny). Przesunięcia w metrach od znaczników.
def luki():
    z = F.s_zn; return [(z('wsp') + 260, z('dno1') - 330, 120.0), (z('dno1') + 700, z('zapora') - 60, 62.0), (z('siodlo') + 240, z('kurtyna') - 150, 105.0), (z('krater') + 70, z('petla1') - 60, 88.0), (z('wyrz1') + 300, z('brzeg0') - 420, 110.0), (z('nawrot0') + 380, z('nawrot1') - 380, 95.0)]
def tunel(): return F.s_zn('kurtyna') - 60, F.s_zn('krater') - 10


def probki(a, b, krok=KROK_BELKI): s = np.linspace(a, b, max(3, int((b - a) / krok) + 1)); return s, *F.ramka(s)


def strefy_napedu(s):
    m = np.zeros(len(s), bool); L = F.tor().L
    for a, b, v, _ in F.STREFY:
        if v > 40: m |= ((s % L) > F.s_zn(a)) & ((s % L) < F.s_zn(b))
    return m


def smugi(s, sklady, dl=1500.0):
    """Jasność linii za składami: świecący kilwater, który gaśnie na `dl` metrach."""
    w = np.zeros(len(s)); L = F.tor().L
    for q in sklady: d = (q - s) % L; w = np.maximum(w, np.where(d < dl, np.exp(-d / dl * 2.6) * (d > 0), 0))
    return w


def belka_golfsztromu(sklady=(), zebra=True, pomin_tunel=True, w_tunelu=False):
    b = Bryla(); L = F.tor().L; a0, a1 = tunel(); od, do = (a0, a1) if w_tunelu else (a1, a0 + L)
    st = [(od, do)] if w_tunelu else [(od, F.s_zn('peron0') - 420 + L), (F.s_zn('odjazd') + 190 + L, do)]
    for a, kon in ((q, min(q + 3000, y)) for x, y in st for q in np.arange(x, y, 3000.0)): s, P, T, R, U_ = probki(a, kon); belka(b, P, T, R, U_, None, strefy_napedu(s), zebra=zebra, smuga=smugi(s, sklady) if len(sklady) else None)
    return b


def struny():
    b = Bryla()
    for a, c, g in luki(): s, P, T, R, U_ = probki(a, c); q = (s - a) / (c - a); struna(b, P, T, R, U_, g * np.sin(PI * q) ** .55)
    return b


def ziemia(x, g): return float(mapy.czytaj('H', np.array([x]), np.array([g]), False)[0])


def wolne_miejsce(x, g, h, r=26.0):
    """Czy w miejscu stopy i trzonu nie stoi budynek."""
    import miasto_numpy as M
    K = M.klocki(); p = K['p']; global _SX
    if '_SX' not in globals(): _SX = np.argsort(p[:, 0])
    X = p[_SX, 0]; i, j = np.searchsorted(X, (x - r, x + r)); q = p[_SX[i:j]]; zi = ziemia(x, g); return not ((np.abs(q[:, 1] - g) < r) & (q[:, 2] > zi + 12) & (q[:, 2] < h - 45)).any()


# Kolumny ustawione ręcznie tam, gdzie odstęp ma rytm miejsca, reszta co ok. 330 m. Droga w metrach od znacznika.
def miejsca_kolumn():
    L = F.tor().L; a0, a1 = tunel(); lu = luki(); z = F.s_zn; wolno = lambda s: not any(a - 20 < s < c + 20 for a, c, _ in lu) and not (a0 - 200 < s < a1 + 130) and not (s > z('plusk') - 500 or s < z('odjazd') + 330); W = []; s = z('odjazd') + 340
    while s < L:
        if wolno(s):
            for ds in (0, 35, -35, 70, -70, 105, -105, 140, 175, 210):
                P, T, R, U_ = F.ramka(s + ds)
                if not wolno(s + ds) or U_[2] < .3: continue
                A = P - U_ * 34; zi = ziemia(A[0], A[1])
                o = min(110, (A[2] - zi) * .34) * 1.07
                if A[2] - zi < 14 or wolne_miejsce(A[0] - U_[0] * o, A[1] - U_[1] * o, A[2], 34.0): W.append(s + ds); break
        P = F.ramka(min(s, L - 1))[0]; wys = max(0, P[2] - ziemia(P[0], P[1])); s = max(s, W[-1] if W else 0) + float(np.clip(210 + wys * .42, 230, 430))
    return np.array(W)


def kolumny():
    b = Bryla(); L = F.tor().L
    for s in miejsca_kolumn():
        P, T, R, U_ = F.ramka(s); A = P - U_ * 34; zi = ziemia(A[0], A[1]); woda = float(mapy.czytaj('L', A[:1], A[1:2])[0]) < 0
        if A[2] - zi > 14: kolumna(b, A, -U_, zi, None, woda, bok=R)
    # Nasady łuków: po dwie zbieżne nogi, które przejmują rozpór struny.
    for a, c, g in luki():
        for s, zn in ((a, -1), (c, 1)):
            if s > tunel()[0] - 400: continue
            for d in (0, 150):
                P, T, R, U_ = F.ramka(s + zn * d); A = P - U_ * 34; zi = ziemia(A[0], A[1])
                if A[2] - zi > 14: kolumna(b, A, -U_, zi, None, float(mapy.czytaj('L', A[:1], A[1:2])[0]) < 0, bok=R, wzgl=1.25)
    return b


def maszty():
    """Maszt pod szpilką i dwie pary zastrzałów pętli: trójnogi z porcelany, które łapią strunę, a nie szynę."""
    b = Bryla(); z = F.s_zn; P, T, R, U_ = F.ramka(z('szczyt')); W = P - U_ * 152; H = W[2] - 14; w0 = lambda e: 300 * e ** 2.1 + 26 * np.sin(PI * e)      # nogi rozchodzą się łukiem ku wodzie, jak łodygi
    for f in np.radians((20, 140, 260)): e = np.linspace(0, 1, 33); q = np.stack([W[0] + w0(e) * math.cos(f), W[1] + w0(e) * math.sin(f), W[2] + 6 - e * (H + 6)], 1); r_ = 6.5 + 10.5 * e ** 1.4; b.rura(q, r_, PORC, 12); d_ = np.array([math.cos(f), math.sin(f), 0]); b.rura(q + np.outer(r_ * 1.0, d_), 1.3, CIEPLE2, 4); stopa(b, q[-1, 0], q[-1, 1], 14, 17)
    for e in (.36, .62, .84): f = np.radians(np.linspace(20, 380, 25)); b.rura(np.stack([W[0] + w0(e) * np.cos(f), W[1] + w0(e) * np.sin(f), np.full(25, W[2] - e * H)], 1), 3.6, ZLOTO, 6)
    a, c, g = next(q for q in luki() if q[0] > F.s_zn('krater') and q[0] < F.s_zn('petla'))
    for u in (.29, .71):
        P, T, R, U_ = F.ramka(a + (c - a) * u); W = P - U_ * (30 + g * math.sin(PI * u) ** .55)
        for q in (-1, 1):                                                                # smukłe, wygięte na zewnątrz jak łodygi
            e = np.linspace(0, 1, 21); d = np.array([R[0], R[1], 0]) * q - np.array([U_[0], U_[1], 0]) * .30; S = W + np.outer(215 * e ** 1.9 + 14 * np.sin(PI * e), d); S[:, 2] = W[2] - e * (W[2] - 14); r_ = 4.6 + 5.6 * e ** 1.5; b.rura(S, r_, PORC, 10); b.rura(S + np.outer(r_, d / np.linalg.norm(d)), 1.1, CIEPLE2, 4); stopa(b, S[-1, 0], S[-1, 1], 14, 10.2)
    return b


# ═══ Dworzec „Muszla” ═══
TORY = (-69.0, -23.0, 23.0, 69.0)                    # przesunięcia czterech torów peronowych od osi trasy
def okno_dworca(s): z = F.s_zn; a, c = z('peron0'), z('odjazd'); L = F.tor().L; d = (np.asarray(s, float) - a + L / 2) % L - L / 2; return F.gladko(-420, -120, d) * (1 - F.gladko(c - a - 60, c - a + 190, d))
def ramka_toru(s, tor=None):
    """Rama z rozjazdem na dworcu: tor 0 … 3 odsuwa się w bok od osi trasy."""
    P, T, R, U_ = F.ramka(s)
    if tor is None: return P, T, R, U_
    w = okno_dworca(s) * TORY[tor]; poz = np.stack([-T[..., 1], T[..., 0], 0 * T[..., 0]], -1); return P + poz * np.asarray(w)[..., None], T, R, U_


def dworzec():
    """Cztery perony na wodzie pod dachem jak dziewięć złożonych płatków muszli; promenada łączy je z terminalem „Manta”."""
    b = Bryla(); L = F.tor().L; a, c = F.s_zn('peron0') - 420, F.s_zn('odjazd') + 190
    for k in range(4): s = np.linspace(a, c, 82); P, T, R, U_ = ramka_toru(s % L, k); belka(b, P, T, R, U_, None, np.ones(len(s), bool))
    P0, T0, R0, _ = F.ramka(F.s_zn('peron0') - 40); P1 = F.ramka(F.s_zn('odjazd') - 40)[0]; d = P1 - P0; d[2] = 0; dl = np.linalg.norm(d); d /= dl; p = np.array([-d[1], d[0], 0]); C = (P0 + P1) / 2 * (1, 1, 0); q = lambda u, v, h: C + d * u + p * v + np.array([0, 0, 1.]) * h
    for v in (-115, -46, 0, 46, 115):                                                        # perony między torami, z zaokrąglonymi końcami i linią światła
        w = 23 if abs(v) == 115 else 9; ob = np.array([(-dl / 2 + 14, -w), (dl / 2 - 14, -w), (dl / 2, 0), (dl / 2 - 14, w), (-dl / 2 + 14, w), (-dl / 2, 0)]); A, B = (np.stack([q(x, v + y, h) for x, y in ob]) for h in (6, 27.0)); b.pasmo(A, B, PORC); b.denko(B, KREM); b.pasmo(B, B + (0, 0, 1.1), CIEPLE)
    ob = [(-dl / 2 - 30, -146), (dl / 2 + 30, -146), (dl / 2 + 30, 146), (-dl / 2 - 30, 146)]; A, B = (np.stack([q(x, y, h) for x, y in ob]) for h in (2, 8)); b.pasmo(A, B, PORC); b.denko(B, (.40, .37, .315, .06)); b.pasmo(B - (0, 0, 2.5), B, TURKUS)
    n = 9; m = 21; v = np.linspace(-1, 1, m)                                                 # dach: dziewięć płatków zachodzących na siebie, środkowy najwyższy
    for i in range(n):
        u0, u1 = (-1 + 2 * i / n) * dl * .53, (-1 + 2 * (i + 1.24) / n) * dl * .53; sr = 1 - ((i - 4) / 5.2) ** 2; hh = 54 + 66 * sr ** .9; ww = 138 + 14 * sr; R_ = []
        for e in np.linspace(0, 1, 7): u = u0 + (u1 - u0) * e; k = 1 - .20 * e; R_.append(np.stack([q(u + 16 * (1 - x * x) * (e - .3), x * ww * k, 20 + hh * k * (1 - abs(x) ** 2.4)) for x in v]))
        S = np.stack(R_); Q = np.stack([S[:-1, :-1], S[:-1, 1:], S[1:, 1:], S[1:, :-1]], 2).reshape(-1, 4, 3); b.czworokaty(Q, PORC); b.czworokaty(Q - (0, 0, 2.2), (.62, .33, .125, .61) if i % 2 else (.40, .22, .085, .61)); b.czworokaty(np.stack([S[0, :-1], S[0, 1:], S[0, 1:] - (0, 0, 3.2), S[0, :-1] - (0, 0, 3.2)], 1), CIEPLE); b.rura(S[-1] + (0, 0, .6), 1.5, ZLOTO, 5)
        for x in (0, -1): b.rura([S[3][x], S[3][x] * (1, 1, 0) + (0, 0, 4)], [2.6, 4.4], PORC, 8)
    # Promenada do wyspy „Manty” i dwa wachlarze schodów do wody
    K0, K1 = q(-20, -150, 0), np.array([3560., 838., 0]); e = K1 - K0; ld = np.linalg.norm(e); e /= ld; o = np.array([-e[1], e[0], 0]); t = np.linspace(0, ld, 40); S = K0 + np.outer(t, e); S[:, 2] = 22 + 7 * np.sin(PI * t / ld)
    for v0, h0, v1, h1, kol in ((-17, 0, 17, 0, KREM), (-17, 0, -15, -5, PORC), (17, 0, 15, -5, PORC), (-17, 0, -17, 1.4, CIEPLE), (17, 0, 17, 1.4, CIEPLE)): b.pasmo(S + o * v0 + (0, 0, h0), S + o * v1 + (0, 0, h1), kol, False)
    for i in range(3, 38, 5): b.pudlo(S[i, 0], S[i, 1], 2, 6, 16, S[i, 2] - 6, PORC, None, math.atan2(e[1], e[0]))
    return b


# ═══ Za Kurtyną i lej w morzu ═══
def kolnierz():
    """Wlot tunelu za ścianą wody: porcelanowa rura z daszkiem, na którym wodospad rozcina się na dwoje; w głębi pierścienie światła."""
    b = Bryla(); s0 = F.s_zn('kurtyna'); f = np.linspace(0, 2 * PI, 41)
    def krag(s, r, dh=-8.0): P, T, R, U_ = F.ramka(s); return P + U_ * dh + np.outer(np.cos(f), R) * r + np.outer(np.sin(f), U_) * r
    g = [(-70, 58, PORC), (-70, 66, PORC), (-20, 70, PORC), (70, 74, PORC)]; R_ = [krag(s0 + a, r) for a, r, _ in g]
    for A, B, (_, _, c) in zip(R_, R_[1:], g): b.pasmo(A, B, c, False)
    b.pasmo(krag(s0 - 71, 58), krag(s0 - 71, 62), CIEPLE, False); k = np.linspace(-70, 700, 40); W = [krag(s0 + a, 57) for a in k]
    for i, (A, B) in enumerate(zip(W, W[1:])): b.pasmo(A, B, barwa(ROZ, .8) if i % 6 == 3 else GRAFIT, False)
    return b


KRATER = dict(r0=196.0, r1=66.0, gleb=190.0)
def srodek_krateru(h=14.0):
    s = np.linspace(F.s_zn('krater') - 400, F.s_zn('krater') + 200, 600); P = F.ramka(s)[0]; i = np.argmin(np.abs(P[:, 2] - h)); return P[i], s[i]
def krater(woda=True):
    """Lej w lagunie: morze spływa po ścianach w głąb, a ze środka wylatuje tor. Pierścień z porcelany tuż pod lustrem i dwie linie światła."""
    b = Bryla(); n = 72; f = np.linspace(0, 2 * PI, n + 1); K_ = []; Q = KRATER
    for t in np.linspace(0, 1, 11): h = 13.0 - Q['gleb'] * t ** 1.25; c, _ = srodek_krateru(h - 10 * t); r = Q['r1'] + (Q['r0'] - Q['r1']) * (1 - t) ** 1.9; K_.append(np.column_stack([c[0] + r * np.cos(f), c[1] + r * np.sin(f), np.full(n + 1, h)]))
    c0, _ = srodek_krateru(); obr = lambda r, h: np.column_stack([c0[0] + r * np.cos(f), c0[1] + r * np.sin(f), np.full(n + 1, h)])
    for (r0, h0), (r1, h1), kol in (((Q['r0'] + 17, 12.6), (Q['r0'] + 14, 14.6), PORC), ((Q['r0'] + 14, 14.6), (Q['r0'] + 10, 14.8), TURKUS), ((Q['r0'] + 10, 14.8), (Q['r0'] + 3, 14.6), PORC)): b.pasmo(obr(r0, h0), obr(r1, h1), kol, False)
    b.pasmo(obr(Q['r0'] + 3, 14.6), K_[0], (.62, .84, .86, .61), False)
    for i, (A, B) in enumerate(zip(K_, K_[1:])):
        t = i / 9; x = np.arange(n); smuga = (np.sin(x * 1.7) + np.sin(x * .73 + 2) + np.sin(x * 2.9)) / 3; c = np.array((.10, .50, .55)) * (1 - t) + np.array((.01, .07, .11)) * t; c = np.where((smuga > .12)[:, None], c * .4 + np.array((.75, .88, .90)) * .6 * (1 - .75 * t), c); b.pasmo(A, B, np.column_stack([c, np.full(n, .61)]), False)
    for t in (.55, .95): i = int(t * 10); b.rura(K_[i], 2.2, TURKUS, 5)
    a0, a1 = F.s_zn('krater') - 900, srodek_krateru(-150)[1]; s, P, T, R, U_ = probki(a0, a1, 24.0); w = np.linspace(0, 2 * PI, 25); G_ = [P[i] - U_[i] * 8 + np.outer(np.cos(w), R[i]) * 64 + np.outer(np.sin(w), U_[i]) * 64 for i in range(len(s))]
    for i, (A, B) in enumerate(zip(G_, G_[1:])): b.pasmo(A, B, barwa(TURKUS, .7) if i % 5 == 2 else SMOLA_, False)
    return b
SMOLA_ = (.018, .024, .032, 0.)


def tor_w_tunelu(sklady=()): return belka_golfsztromu(sklady, w_tunelu=True)
DODATKI = [dworzec, kolnierz, krater]


def skladow_w_ruchu(t, ludzie=False, bliski=None):
    """Wszystkie składy w chwili t; na dworcu każdy na swoim torze."""
    b = Bryla(); nr = np.arange(F.SKLADOW); S = F.polozenie(t, nr)
    for i, s in zip(nr, S): sklad(b, lambda q, i=i: ramka_toru(q, int(i) % 4), float(s), SKL['wagonow'], SKL['wagon'], SKL['przerwa'], SKL['szer'], 1.0, 2 if bliski == int(i) else ludzie)
    return b, S
SKL = F.SKLAD
def wnetrza_bliskie(s, tor=None, ile=2, pusty=(6, 7)):
    """Fotele i ludzie w pierwszych wagonach składu, przy którym stoi kamera (gładka bryła). pusty — miejsce kamery w pierwszym wagonie."""
    import pasazerowie as PS
    b = Bryla()
    for i in range(ile): q = s + ((SKL['wagonow'] - 1) / 2 - i) * (SKL['wagon'] + SKL['przerwa']); P, T, R, U_ = ramka_toru(q, tor); PS.wnetrze(b, P, T, R, U_, SKL['wagon'], 1.0, i, pusty if i == 0 else None)
    return b
