# MIASTO ROZRYWKI · bryły wielkiej kolejki: belka z sierpami, maszty, dworzec „Muszla”, kołnierz za Kurtyną, lej w lagunie, zaułek w tunelu, składy.
# Kształty i miejsca: kolejka.py. Układ planu (x, g, h).
import math
import numpy as np
import kolejka as F
import uklad as U
import bryly_toru as BT
from bryly_toru import *
from siatki import Bryla, PORC, KREM, ZLOTO, GRAFIT, BETON, CIEPLE, CIEPLE2, CYJAN, ROZ, POMAR, FIOLET, SMOLA, RDZA, RDZA2, STAL, barwa, instancje

KROK_BELKI = 12.0
SMOLA_ = (.018, .024, .032, 0.)


def probki(a, b, krok=KROK_BELKI): s = np.linspace(a, b, max(3, int((b - a) / krok) + 1)); return s, *F.ramka(s)


def strefy_napedu(s):
    m = np.zeros(len(s), bool); L = F.tor().L
    for a, b, v, _ in F.STREFY:
        if v > 40: m |= ((s % L) > F.s_zn(a)) & ((s % L) < F.s_zn(b))
    return m


def smugi(s, sklady, dl=1900.0):
    """Jasność śladu za składami: narasta zaraz za ostatnim wagonem i gaśnie na `dl` metrach."""
    w = np.zeros(len(s)); L = F.tor().L; v = np.interp(np.asarray(sklady) % L, F.tor().s, F.tor().v)
    for q, v_ in zip(sklady, v): d = (q - F.DL_SKLADU / 2 - s) % L; w = np.maximum(w, np.where(d < dl, np.exp(-d / dl * 3.0) * min(1, v_ / 60), 0))
    return w


def belka_kolejki(sklady=(), zebra=True, w_tunelu=False):
    b = Bryla(); L = F.tor().L; a0, a1 = F.tunel(); st = [(a0, a1)] if w_tunelu else [(a1, F.s_zn('peron0') - 420 + L), (F.s_zn('odjazd') + 190 + L, a0 + L)]
    for a, kon in ((q, min(q + 3000, y)) for x, y in st for q in np.arange(x, y, 3000.0)): s, P, T, R, U_ = probki(a, kon); belka(b, P, T, R, U_, None, strefy_napedu(s), zebra=zebra, smuga=smugi(s, sklady) if len(sklady) else None, sierp=F.sierp(s % L))
    return b


def maszty():
    b = Bryla()
    for q in F.podpory():
        if q['rodzaj'] in ('maszt', 'para'): maszt(b, q['gl'], q['gora'], q['bok'], q['st'], q['r'], q['woda'])
        elif q['rodzaj'] == 'wspornik':                                               # żebro wyrasta ze ściany i podpiera belkę od dołu
            gl, st = q['gl'], q['st']; nisko = gl[2] < -500; c = RDZA if nisko else PORC; S = BT._bezier(st, np.array([gl[0], gl[1], st[2] - 30]) * .75 + st * .25, gl - q['gora'] * 4, 18); rr = np.linspace(q['r'] * 1.6, 5.5, 18); b.rura(S, rr, c, 10); b.rura(S[1:-1] - np.outer(rr[1:-1], [0, 0, 1.]), 1.4, barwa(POMAR, .9) if nisko else CIEPLE, 4)
            for z in (-1, 1): b.rura(np.array([gl - q['gora'] * 6, gl + z * 9 * q['bok'], gl + q['gora'] * 9 + z * 8.4 * q['bok']]), [4, 3.2, 2.4], c, 7)
        else:                                                                         # palec: gruby u dołu, wygięty na zewnątrz pętli, trzy krótkie ramiona do belki
            gl, st = q['gl'], q['st']; H = gl[2] - st[2]; S = BT._bezier(st, st + (0, 0, H * .60), gl, 26); rr = np.linspace(q['r'], 6.0, 26); b.rura(S, rr, PORC, 14); stopa(b, *st, q['r'], q['woda'])
            for a, e in ((9, 11), (17, 19), (22, 24)): b.rura(S[a:e], rr[a:e] + .9, ZLOTO, 14)
            o = st - gl; o[2] = 0; o /= np.linalg.norm(o); b.rura(S[1:-1] + o * rr[1:-1, None], 1.5, CIEPLE, 4)
            for r in q['ramiona']: j = int(np.argmin(np.abs(S[:, 2] - r[2] + 26))); b.rura(np.array([S[j], (S[j] + r) / 2 + (0, 0, 10), r]), [4.6, 3.6, 3.0], PORC, 8)
    return b


# ═══ Dworzec „Muszla” ═══
TORY = (-69.0, -23.0, 23.0, 69.0)                    # przesunięcia czterech torów peronowych od osi trasy
def okno_dworca(s):
    """Udział rozjazdu: 1 przy peronach, 0 na wspólnym torze. Wyjazd jest gładki w czasie, nie w drodze: skład już przyspiesza, a w bok ma dostać mniej niż pół g."""
    z = F.s_zn; a, c = z('peron0'), z('odjazd'); L = F.tor().L; d = (np.asarray(s, float) - a + L / 2) % L - L / 2; v0, ac = F.STREFY[1][2], F.STREFY[2][3]; czas = lambda q: np.where(q < 0, q / v0, (np.sqrt(v0 ** 2 + 2 * ac * np.maximum(q, 0)) - v0) / ac); return F.gladko(-420, -120, d) * (1 - F.gladko(float(czas(-60.0)), float(czas(190.0)), czas(d - c + a)))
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
        u0, u1 = (-1 + 2 * i / n) * dl * .53, (-1 + 2 * (i + 1.24) / n) * dl * .53; sr = 1 - ((i - 4) / 5.2) ** 2; hh = 86 + 48 * sr ** .9; ww = 138 + 14 * sr; R_ = []
        for e in np.linspace(0, 1, 7): u = u0 + (u1 - u0) * e; k = 1 - .36 * e; R_.append(np.stack([q(u + 16 * (1 - x * x) * (e - .3), x * ww * k, 20 + hh * k * (1 - abs(x) ** 2.4)) for x in v]))
        S = np.stack(R_); Q = np.stack([S[:-1, :-1], S[:-1, 1:], S[1:, 1:], S[1:, :-1]], 2).reshape(-1, 4, 3); b.czworokaty(Q, PORC); b.czworokaty(Q - (0, 0, 2.2), (.62, .33, .125, .61) if i % 2 else (.40, .22, .085, .61)); b.czworokaty(np.stack([S[0, :-1], S[0, 1:], S[0, 1:] - (0, 0, 5.0), S[0, :-1] - (0, 0, 5.0)], 1), CIEPLE); [b.rura(S[:, j] + (0, 0, .5), .8, ZLOTO, 4) for j in range(2, m - 2, 4)]; b.rura(S[-1] + (0, 0, .6), 1.5, ZLOTO, 5)
        for x in (0, -1): b.rura([S[3][x], S[3][x] * (1, 1, 0) + (0, 0, 4)], [2.6, 4.4], PORC, 8)
    # Promenada do wyspy „Manty” i dwa wachlarze schodów do wody
    K0, K1 = q(-20, -150, 0), np.array([3560., 838., 0]); e = K1 - K0; ld = np.linalg.norm(e); e /= ld; o = np.array([-e[1], e[0], 0]); t = np.linspace(0, ld, 40); S = K0 + np.outer(t, e); S[:, 2] = 22 + 7 * np.sin(PI * t / ld)
    for v0, h0, v1, h1, kol in ((-17, 0, 17, 0, KREM), (-17, 0, -15, -5, PORC), (17, 0, 15, -5, PORC), (-17, 0, -17, 1.4, CIEPLE), (17, 0, 17, 1.4, CIEPLE)): b.pasmo(S + o * v0 + (0, 0, h0), S + o * v1 + (0, 0, h1), kol, False)
    for i in range(3, 38, 5): b.pudlo(S[i, 0], S[i, 1], 2, 6, 16, S[i, 2] - 6, PORC, None, math.atan2(e[1], e[0]))
    return b


# ═══ Za Kurtyną i lej w lagunie ═══════════════════════════════════════════════════════════════════════════════════════════
def kolnierz():
    """Wlot tunelu za ścianą wody: porcelanowa rura z daszkiem, na którym wodospad rozcina się na dwoje; w głębi pierścienie światła."""
    b = Bryla(); s0 = F.s_zn('kurtyna'); f = np.linspace(0, 2 * PI, 41)
    def krag(s, r, dh=-8.0): P, T, R, U_ = F.ramka(s); return P + U_ * dh + np.outer(np.cos(f), R) * r + np.outer(np.sin(f), U_) * r
    g = [(-70, 58, PORC), (-70, 66, PORC), (-20, 70, PORC), (70, 74, PORC)]; R_ = [krag(s0 + a, r) for a, r, _ in g]
    for A, B, (_, _, c) in zip(R_, R_[1:], g): b.pasmo(A, B, c, False)
    b.pasmo(krag(s0 - 71, 58), krag(s0 - 71, 62), CIEPLE, False); k = np.linspace(-70, 700, 40); W = [krag(s0 + a, 57) for a in k]
    for i, (A, B) in enumerate(zip(W, W[1:])): b.pasmo(A, B, barwa(ROZ, .8) if i % 6 == 3 else GRAFIT, False)
    return b


KRATER = dict(r0=U.LEJ['r'], r1=66.0, gleb=190.0)
def srodek_krateru(h=14.0):
    s = np.linspace(F.s_zn('lej') - 400, F.s_zn('lej') + 200, 600); P = F.ramka(s)[0]; i = np.argmin(np.abs(P[:, 2] - h)); return P[i], s[i]
def krater(woda=True):
    """Lej w lagunie parku: morze spływa po ścianach w głąb, a ze środka wylatuje tor. Pierścień z porcelany tuż pod lustrem i dwie linie światła."""
    b = Bryla(); n = 72; f = np.linspace(0, 2 * PI, n + 1); K_ = []; Q = KRATER
    for t in np.linspace(0, 1, 11): h = 13.0 - Q['gleb'] * t ** 1.25; c, _ = srodek_krateru(h - 10 * t); r = Q['r1'] + (Q['r0'] - Q['r1']) * (1 - t) ** 1.9; K_.append(np.column_stack([c[0] + r * np.cos(f), c[1] + r * np.sin(f), np.full(n + 1, h)]))
    c0, _ = srodek_krateru(); obr = lambda r, h: np.column_stack([c0[0] + r * np.cos(f), c0[1] + r * np.sin(f), np.full(n + 1, h)])
    for (r0, h0), (r1, h1), kol in (((Q['r0'] + 17, 12.6), (Q['r0'] + 14, 14.6), PORC), ((Q['r0'] + 14, 14.6), (Q['r0'] + 10, 14.8), TURKUS), ((Q['r0'] + 10, 14.8), (Q['r0'] + 3, 14.6), PORC)): b.pasmo(obr(r0, h0), obr(r1, h1), kol, False)
    b.pasmo(obr(Q['r0'] + 3, 14.6), K_[0], (.62, .84, .86, .61), False)
    for i, (A, B) in enumerate(zip(K_, K_[1:])):
        t = i / 9; x = np.arange(n); smuga = (np.sin(x * 1.7) + np.sin(x * .73 + 2) + np.sin(x * 2.9)) / 3; c = np.array((.10, .50, .55)) * (1 - t) + np.array((.01, .07, .11)) * t; c = np.where((smuga > .12)[:, None], c * .4 + np.array((.75, .88, .90)) * .6 * (1 - .75 * t), c); b.pasmo(A, B, np.column_stack([c, np.full(n, .61)]), False)
    for t in (.55, .95): i = int(t * 10); b.rura(K_[i], 2.2, TURKUS, 5)
    a0, a1 = F.s_zn('lej') - 900, srodek_krateru(-150)[1]; s, P, T, R, U_ = probki(a0, a1, 24.0); w = np.linspace(0, 2 * PI, 25); G_ = [P[i] - U_[i] * 8 + np.outer(np.cos(w), R[i]) * 64 + np.outer(np.sin(w), U_[i]) * 64 for i in range(len(s))]
    for i, (A, B) in enumerate(zip(G_, G_[1:])): b.pasmo(A, B, barwa(TURKUS, .7) if i % 5 == 2 else SMOLA_, False)
    return b


def tor_w_tunelu(sklady=()): return belka_kolejki(sklady, w_tunelu=True)


def skladow_w_ruchu(t, ludzie=False, bliski=None):
    """Wszystkie składy w chwili t; na dworcu każdy na swoim torze. → (Bryla, drogi środków składów)."""
    b = Bryla(); nr = np.arange(F.SKLADOW); S = F.polozenie(t, nr); K = F.SKLAD
    for i, s in zip(nr, S): sklad(b, lambda q, i=i: ramka_toru(q, int(F.peron(t, i))), float(s), K['wagonow'], K['wagon'], K['przerwa'], K['szer'], 1.0, 2 if bliski == int(i) else ludzie)
    return b, S


def wagony(s, tor=None):
    """Ramy (P, T, R, U) kolejnych wagonów składu o środku w metrze s, od dziobu."""
    K = F.SKLAD; return [ramka_toru(s + ((K['wagonow'] - 1) / 2 - i) * (K['wagon'] + K['przerwa']), tor) for i in range(K['wagonow'])]


def wnetrza_bliskie(s, tor=None):
    """Poręcze i listwy w składzie, przy którym stoi kamera; fotele i ludzi dokłada `atrakcje.obsadz`."""
    import pasazerowie as PS
    b = Bryla(); [PS.wnetrze(b, *w, F.SKLAD['wagon'], 1.0) for w in wagony(s, tor)]; return b


def zaulek():
    """„Zaułek Pod Falą”: sala półświatka w korpusie ringu, przez którą tunel przebiega przez cztery sekundy. Domy z kontenerów na półkach po obu stronach, w dole czarna woda."""
    import zapadlisko
    b = Bryla(); d = F.s_zn('zaulek1'); s, P, T, R, U_ = probki(d - 620, d + 480, 20.0); poz = np.stack([-T[:, 1], T[:, 0], 0 * s], 1); poz /= np.linalg.norm(poz, axis=1, keepdims=True); z = np.array([0, 0, 1.]); W = lambda a, h: P + poz * a + z * h
    for (a0, h0), (a1, h1), c in (((-190, -70), (190, -70), (.010, .022, .030, 0)), ((190, -70), (215, 10), SMOLA), ((215, 10), (170, 110), RDZA2), ((170, 110), (0, 150), SMOLA), ((0, 150), (-170, 110), SMOLA), ((-170, 110), (-215, 10), RDZA2), ((-215, 10), (-190, -70), SMOLA)): b.pasmo(W(a0, h0), W(a1, h1), c, False)
    obr = np.array([(-190, -70), (190, -70), (215, 10), (170, 110), (0, 150), (-170, 110), (-215, 10), (-190, -70)], float); dl = np.concatenate([[0], np.linalg.norm(np.diff(obr, axis=0), axis=1).cumsum()]); m = np.linspace(0, dl[-1], 65); ob = np.stack([np.interp(m, dl, obr[:, i]) for i in (0, 1)], 1); f = np.arctan2(ob[:, 1] + 6, ob[:, 0])
    for j in (0, -1):                                                                        # ściany szczytowe z wlotem tunelu
        A = P[j] + np.outer(ob[:, 0], poz[j]) + np.outer(ob[:, 1], z); B = P[j] + np.outer(66 * np.cos(f), R[j]) + np.outer(66 * np.sin(f), U_[j]) - U_[j] * 8; b.pasmo(A, B, BETON, False); b.rura(B, 3.2, (POMAR, CYJAN)[j], 5)
    for q in (-1, 1): b.pasmo(W(q * 62, -46), W(q * 200, -46), BETON, False); b.pasmo(W(q * 62, -46), W(q * 62, -52), barwa(ROZ if q > 0 else POMAR, 1.0), False); b.pasmo(W(q * 200, 60), W(q * 150, 60), RDZA2, False); b.pasmo(W(q * 150, 60), W(q * 150, 55), barwa(CYJAN if q > 0 else ROZ, .9), False)
    for i in range(2, len(s) - 2, 5): b.rura([W(-150, 57)[i], W(0, 64)[i], W(150, 57)[i]], 1.6, RDZA, 6); b.rura(np.stack([W(a, 60 - 16 * (1 - (a / 150) ** 2) - 3)[i] for a in np.linspace(-150, 150, 13)]), .55, (CIEPLE, barwa(FIOLET, .9), barwa(ROZ, .9))[i % 3], 4)
    L = np.random.default_rng(3); WZ = [zapadlisko.skupisko(i) for i in range(4)]; X, G, H, Q, V = [], [], [], [], []
    for j in range(2, len(s) - 3, 5):
        for q in (-1, 1):
            for a, h, sk in ((118, -46, 1.0), (172, 60, .55)): p = W(q * (a + L.uniform(-6, 10)), h)[j]; X.append(p[0]); G.append(p[1]); H.append(p[2]); k = math.atan2(T[j, 1], T[j, 0]) + (math.pi if q < 0 else 0); Q.append(k); V.append(sk * L.uniform(.85, 1.15))
    X, G, H, Q, V = (np.array(e) for e in (X, G, H, Q, V))
    for i in range(4): m = np.arange(len(X)) % 4 == i; instancje(f'PN zaułek {i}', WZ[i], X[m], G[m], H[m], Q[m], V[m])
    for i in range(6, len(s) - 4, 9): p = P[i]; zapadlisko._lampa(p[0], p[1], p[2] + 100, 1.6, (120, 60), ((1.0, .34, .42), (1.0, .55, .22), (.45, .55, 1.0))[i % 3])
    return b
