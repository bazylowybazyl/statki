# „WIELKI PRĄD” i park „Wielka Rafa” · bryły do obrazów z Blendera. Kształty biorą się z kolejka.py i park.py; tu jest tylko to, jak wyglądają:
# belka z linią światła, żebrowe maszty z wody, wsporniki ze ścian Zapadliska, składy ze smugą światła, wyspy parku, cztery kolejki i atrakcje.
# Styl miasta: porcelana, mosiądz, ciepła linia na krawędzi, turkus przy wodzie; jedna rzecz z morza na budowlę (ość, płetwa, harpun, muszla, ukwiał, perły).
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki')]
from siatki import *                                                         # noqa: E402,F401  Bryla, paleta, instancje
import kolejka as K                                                          # noqa: E402
import park as PK                                                            # noqa: E402
import uklad as U                                                            # noqa: E402

PI = math.pi
BIEL = (.80, .77, .70, 0.)
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def _n(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def wstega(b, S, B, G, przekroj, barwy, zamkniety=True, wzdluz=None):
    """Przekrój [(y, z), …] ciągnięty po osi S z ramą (B w bok, G w górę). barwy: jedna na odcinek przekroju; `wzdluz` = {nr odcinka: barwy (n − 1) × 4} zmienia barwę po długości."""
    R = [S + B * y + G * z for y, z in przekroj]; m = len(R)
    for j in range(m if zamkniety else m - 1):
        a, c = R[j], R[(j + 1) % m]; kol = barwy[j] if wzdluz is None or j not in wzdluz else wzdluz[j]; b.czworokaty(np.stack([a[:-1], a[1:], c[1:], c[:-1]], 1), kol)


def pierscien(b, s, os, R, r, c, n=48, m=8, od=0.0, do=2 * PI, splaszcz=1.0):
    os = _n(os); u = _n(np.cross(os, [0, 0, 1.] if abs(os[2]) < .9 else [1., 0, 0])); v = np.cross(os, u); f = np.linspace(od, do, n + 1); S = np.asarray(s) + R * (np.cos(f)[:, None] * u + np.sin(f)[:, None] * v * splaszcz); b.rura(S, r, c, m)


def kula(b, s, r, c, pasy=None, n=20, m=10):
    e = np.linspace(-PI / 2, PI / 2, m + 1); b.toczona([(max(r * math.cos(q), .05), r * math.sin(q) + r, (pasy[i % len(pasy)] if pasy else c)) for i, q in enumerate(e)], (s[0], s[1], s[2] - r), n, wiek=False)


# ═══ Belka wielkiej kolejki ══════════════════════════════════════════════════════════════════════════════════════════
PRZEKROJ = [(-16, -2), (-16, -5), (-11, -11), (-4, -14), (4, -14), (11, -11), (16, -5), (16, -2), (6.5, -2), (6.5, 0), (-6.5, 0), (-6.5, -2)]


def belka(co=1):
    T = K.tor(); i = np.arange(0, len(T['s']) + 1, co) % len(T['s']); S, G = T['P'][i], T['gora'][i]; B = np.cross(T['T'][i], G); nap = T['naped'][i][:-1]; b = Bryla()
    szyna = np.where((nap == 1)[:, None], CYJAN, np.where((nap == -1)[:, None], barwa(CZERWONY, .5), (.30, .33, .36, 0.)))
    wstega(b, S, B, G, PRZEKROJ, [CIEPLE, BIEL, KREM, barwa(KREM, .8), KREM, BIEL, CIEPLE, GRAFIT, STAL, None, STAL, GRAFIT], wzdluz={9: szyna}); b.obiekt('WP belka', plan=True)
    # żebra co 60 m i spodnia stępka ze światłem: rytm, który czyta się z bliska
    b = Bryla(); k = np.arange(0, len(T['s']), 6)
    for d0 in (-1.6, 1.6):
        P1 = T['P'][k]; G1 = T['gora'][k]; T1 = T['T'][k]; B1 = np.cross(T1, G1); A = [P1 + T1 * d0 + B1 * y * 1.07 + G1 * (z * 1.07 - .3) for y, z in PRZEKROJ[:8]]
        if d0 < 0: A0 = A
    for j in range(7): b.czworokaty(np.stack([A0[j], A0[j + 1], A[j + 1], A[j]], 1), MOSIADZ)
    b.obiekt('WP żebra belki', plan=True)


def smugi(t):
    """Skład w pędzie: za ostatnim wagonem linia światła na kantach belki jaśnieje na 520 m i gaśnie; przed czołem biegnie krótki błysk."""
    T = K.tor(); s0, _, _, _ = K.sklady(t); b = Bryla(); ds = T['ds']
    for s in s0:
        v = float(np.interp(s % T['dl'], T['s'], T['v']))
        if v < 8: continue
        dl = 520.0 * min(1, v / 90); q = s - K.DL_SKLADU - np.arange(0, dl, ds); P, Tt, G = K.w_punkcie(q); B = np.cross(Tt, G); w = (1 - np.arange(len(q)) / len(q))[:-1, None] ** 1.6
        for zn in (-1, 1): wstega(b, P, B, G, [(zn * 16.6, -1.2), (zn * 16.6, -5.8)], [None], False, {0: np.column_stack([np.array(POMAR[:3]) * 0 + np.array((1.0, .50, .16)) * (1.0 + 5.0 * w), np.full(len(w), .81)])})
        wstega(b, P, B, G, [(-4, .4), (4, .4)], [None], False, {0: np.column_stack([np.array((.10, .75, 1.0)) * (3.0 * w), np.full(len(w), .85)])})
    b.obiekt('WP smugi składów', plan=True)


# ═══ Składy ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
def _wagon(dl, szer, wys, czolo=0, okrakiem=True):
    """Wagon w układzie lokalnym: X w przód, Y w bok, Z w górę (0 = wierzch szyny). czolo: 1 nos z przodu, −1 z tyłu."""
    b = Bryla(); h = szer / 2; d = wys; prof = np.array([(-h, -3 if okrakiem else 1), (-h, d * .30), (-h * .74, d * .76), (-h * .36, d), (h * .36, d), (h * .74, d * .76), (h, d * .30), (h, -3 if okrakiem else 1)])
    xs = np.array([-.5, -.46, -.3, .3, .46, .5]) * dl; sk = np.array([.80, .96, 1.0, 1.0, .96, .80])
    if czolo > 0: xs = np.array([-.5, -.46, -.3, .1, .36, .5, .62]) * dl; sk = np.array([.80, .96, 1.0, 1.0, .86, .55, .12])
    if czolo < 0: xs = np.array([-.62, -.5, -.36, -.1, .3, .46, .5]) * dl; sk = np.array([.12, .55, .86, 1.0, 1.0, .96, .80])
    R = [np.column_stack([np.full(len(prof), x), prof[:, 0] * s, np.where(prof[:, 1] > 0, prof[:, 1] * (.55 + .45 * s), prof[:, 1])]) for x, s in zip(xs, sk)]; kol = [(.62, .10, .06, 0.), OKNA, KABINA, (1.0, .78, .46, .81), KABINA, OKNA, (.62, .10, .06, 0.)]
    for A, B_ in zip(R, R[1:]):
        for j in range(len(prof) - 1): b.czworokaty([A[j], A[j + 1], B_[j + 1], B_[j]], kol[j])
    for zn in (-1, 1): b.czworokaty([(xs[1], zn * (h + .25), d * .22), (xs[-2], zn * (h + .25), d * .22), (xs[-2], zn * (h + .25), d * .30), (xs[1], zn * (h + .25), d * .30)], CIEPLE); b.czworokaty([(xs[1], zn * (h + .2), -2.6), (xs[-2], zn * (h + .2), -2.6), (xs[-2], zn * (h + .2), -1.2), (xs[1], zn * (h + .2), -1.2)], ZLOTO)
    b.denko(R[0][::-1], (1.0, .05, .03, .81) if czolo < 0 else GRAFIT); b.denko(R[-1], (1.0, .92, .75, .81) if czolo > 0 else GRAFIT); return b


def _wstaw(b, w, P, T, G):
    Bk = np.cross(T, G); M = np.stack([T, Bk, G], 1); b.dodaj(w, M, P)


def sklady(t):
    s0, P, T, G = K.sklady(t); b = Bryla(); dl = K.DL_SKLADU / K.N_WAGONOW; W = {c: _wagon(dl - 1.2, K.SZER_SKLADU, K.WYS_SKLADU, c) for c in (1, 0, -1)}
    for i in range(len(s0)):
        for j in range(K.N_WAGONOW): _wstaw(b, W[1 if j == 0 else -1 if j == K.N_WAGONOW - 1 else 0], P[i, j], _n(T[i, j]), _n(G[i, j]))
    b.obiekt('WP składy', plan=True)


# ═══ Podpory ══════════════════════════════════════════════════════════════════════════════════════════════════════════
def _zebro(b, F, Hd, L, zn, wys, woda):
    u = np.linspace(0, 1, 15)[:, None]; roz = 24 + .105 * wys; r0 = 5.0 + .013 * wys; S = F + (Hd - F) * u + L * zn * (roz * (1 - u) ** 1.35 + 11.5 * u ** .7) + np.array([0, 0, 1.]) * (-.0 * u); r = r0 * (1.3 - .72 * u[:, 0] ** .8)
    b.rura(S, r, BIEL, 8); b.rura(S[1:-1] + L * zn * (r[1:-1, None] + .8), 1.25, CIEPLE, 4); p = S[0]
    b.toczona([(r0 * 3.4, -6, BIEL), (r0 * 3.4, 2, CYJAN if woda else CIEPLE2), (r0 * 3.1, 3.2, BIEL), (r0 * 1.7, 7, BIEL), (r0 * 1.3, 12, None)], (p[0], p[1], p[2] - 2), 20, wiek=False); return S


def podpory():
    T = K.tor(); b = Bryla(); W = K.podpory()
    for q in W:
        i = int(q['s'] / T['ds']) % len(T['s']); G = T['gora'][i]; Bk = np.cross(T['T'][i], G); L = _n([Bk[0], Bk[1], 0.]); Hd = q['glowa'] - G * 15.0
        if q['rodzaj'] == 'maszt':
            F = q['stopa'].copy(); wys = Hd[2] - F[2]; woda = F[2] < U.H_WODY + 2 and PK.lad(F[0], F[1]) <= 0; A = [_zebro(b, F, Hd, L, zn, wys, woda) for zn in (-1, 1)]
            for k in ((9,) if wys < 160 else (6, 10) if wys < 420 else (4, 8, 11)): b.rura(np.stack([A[0][k], A[1][k]]), 2.4 + .004 * wys, MOSIADZ, 6)
            b.rura(np.stack([A[0][-1], Hd - G * 3, A[1][-1]]), 5.5, ZLOTO, 8)                                            # jarzmo pod belką
        else:
            S0 = q['stopa']; C = np.array([Hd[0], Hd[1], S0[2] - 40]); u = np.linspace(0, 1, 16)[:, None]; S = (1 - u) ** 2 * S0 + 2 * u * (1 - u) * C + u ** 2 * Hd; nisko = Hd[2] < -600; c = RDZA if nisko else BIEL
            b.rura(S, 15 - 8 * u[:, 0], c, 8); b.rura(S[1:-1] + np.array([0, 0, 1.]) * (15 - 8 * u[1:-1]) , 1.3, ROZ if nisko else CIEPLE, 4); b.rura(np.stack([S0 + [0, 0, 190.], Hd + [0, 0, 6.]]), 1.8, STAL, 4); b.rura(np.stack([S0 + [0, 0, -40.], S0 + [0, 0, 200.]]), 9, c, 6)
    # nogi pętli i półpętli: tam, gdzie tor stoi pionowo albo wisi do góry nogami
    P, G = T['P'], T['gora']; odw = np.where(G[:, 2] < .2)[0]
    for gr in np.split(odw, np.where(np.diff(odw) > 5)[0] + 1):
        if len(gr) < 20: continue
        h0, h1 = P[gr, 2].min(), P[gr, 2].max(); kier = _n([T['T'][gr[0], 0], T['T'][gr[0], 1], 0.]); L = np.array([-kier[1], kier[0], 0.])
        for cel in (.6,):
            for k in (gr[np.argmin(np.abs(P[gr[:len(gr) // 2], 2] - (h0 + cel * (h1 - h0))))], gr[len(gr) // 2 + np.argmin(np.abs(P[gr[len(gr) // 2:], 2] - (h0 + cel * (h1 - h0))))]):
                Hd = P[k] - G[k] * 15
                for zn in (-1, 1):
                    F = np.array([Hd[0], Hd[1], 0.]) + L * zn * (.40 * (Hd[2] - 14) + 60); F[2] = float(K.grunt(F[0], F[1])); u = np.linspace(0, 1, 14)[:, None]; S = F + (Hd - F) * u + L * zn * 40 * np.sin(PI * u) * (1 - u); r = 11 - 6 * u[:, 0]
                    b.rura(S, r, BIEL, 8); b.rura(S[1:-1] + L * zn * (r[1:-1, None] + .8), 1.2, CIEPLE, 4); b.toczona([(34, -6, BIEL), (34, 2, CYJAN), (30, 3, BIEL), (16, 8, None)], (F[0], F[1], F[2] - 2), 18, wiek=False)
    b.obiekt('WP podpory', plan=True); return len(W)


# ═══ Park: wyspy ══════════════════════════════════════════════════════════════════════════════════════════════════════
def wyspy():
    kr = 8.0; x = np.arange(PK.S[0] - 1000, PK.S[0] + 1000 + kr, kr); g = np.arange(PK.S[1] - 1240, PK.S[1] + 1000 + kr, kr); X, G = np.meshgrid(x, g); L = PK.lad(X, G); most = (np.abs(X - PK.S[0]) < 30) & (G > PK.MOST[0][1] - 10) & (G < PK.MOST[1][1] + 30); L = np.where(most, np.maximum(L, 30 - np.abs(X - PK.S[0])), L)
    H = U.H_WODY - 3 + np.clip(L, -4, 30) / 30 * (PK.H_PARKU - U.H_WODY + 3); H = np.where(most, PK.H_PARKU + 2, H); r = np.hypot(X - PK.S[0], G - PK.S[1]); k = np.degrees(np.arctan2(G - PK.S[1], X - PK.S[0])); sz = U.fbm(X / 90, G / 90, 3, 5)
    C = np.empty((*X.shape, 4)); C[:] = ZIELEN; C[..., :3] *= (.8 + .6 * sz)[..., None]; C[L < 30] = PIASK; C[(L < 30) & (r > PK.R_SR)] = KREM; C[(np.abs(r - PK.R_SR) < 20) & (L > 30)] = (.62, .56, .45, 0.); C[(np.abs(np.abs(r - PK.R_SR) - 21) < 1.6) & (L > 30) & (k % 3 < 1.2)] = CIEPLE
    C[(np.abs(r - PK.R_SR - 70) < 5) & (L > 30)] = (.60, .54, .44, 0.); C[most] = (.66, .60, .48, 0.); C[most & (np.abs(np.abs(X - PK.S[0]) - 27) < 3)] = CIEPLE; C[(L > 30) & (sz > .66) & (np.abs(r - PK.R_SR) > 26)] = BASEN
    ok = L > -4; q = ok[:-1, :-1] & ok[1:, :-1] & ok[:-1, 1:] & ok[1:, 1:]; V = np.stack([X, G, H], -1); b = Bryla(); b.czworokaty(np.stack([V[:-1, :-1][q], V[:-1, 1:][q], V[1:, 1:][q], V[1:, :-1][q]], 1), C[:-1, :-1][q]); b.obiekt('WP park · wyspy', plan=True)
    # ludzie na alejach, parasole i kioski: kropki barw, po których widać skalę
    Lr = _r(3); n = 9000; kk = Lr.uniform(-180, 180, n); rr = PK.R_SR + Lr.normal(0, 13, n); px, pg = PK.biegun(rr, kk); m = PK.lad(px, pg) > 34; px, pg = px[m], pg[m]; n = len(px); b = Bryla(); kol = np.array([(.8, .2, .15, 0.), (.9, .8, .3, 0.), (.2, .5, .8, 0.), (.9, .9, .9, 0.), (.15, .15, .2, 0.), (.9, .5, .2, 0.)])[Lr.integers(0, 6, n)]
    b.pudla(np.column_stack([px, pg, np.full(n, PK.H_PARKU + .2)]), np.tile((1.1, 1.1, 1.8), (n, 1)), kol); n2 = 420; kk = Lr.uniform(-180, 180, n2); rr = PK.R_SR + Lr.choice([-44, 44, -58, 58], n2) + Lr.normal(0, 5, n2); px, pg = PK.biegun(rr, kk); m = PK.lad(px, pg) > 40; px, pg = px[m], pg[m]
    for a, c_, t in zip(px, pg, Lr.integers(0, 5, len(px))): b.toczona([(.5, 0, BIEL), (.5, 5, BIEL), (7 + t, 5.2, ((.85, .35, .2, 0.), (.9, .78, .4, 0.), BIEL, (.25, .55, .6, 0.), (.9, .5, .25, 0.))[t]), (.4, 8.5, None)], (a, c_, PK.H_PARKU), 10, wiek=False)
    b.obiekt('WP park · ludzie i parasole', plan=True)


def drzewa_parku():
    """Palmy wzdłuż alei i kępy w ogrodach: lista dla wspólnych obrazków drzew (wzory.sadz)."""
    Lr = _r(8); W = []
    for przes, co in ((-25, 15), (25, 15), (64, 22)):
        kk = np.arange(-180, 180, np.degrees(co / PK.R_SR)); x, g = PK.biegun(PK.R_SR + przes, kk); m = PK.lad(x, g) > 32; W.append((x[m], g[m], 17.0, dict(palma=5, daktylowiec=3)))
    n = 1500; kk = Lr.uniform(-180, 180, n); rr = PK.R_SR + Lr.uniform(-110, 130, n); x, g = PK.biegun(rr, kk); m = (PK.lad(x, g) > 36) & (np.abs(rr - PK.R_SR) > 30); W.append((x[m], g[m], 14.0, dict(palma=4, daktylowiec=3, pinia=1, kwitnace=.6, krzew=1))); return W


# ═══ Park: kolejki ════════════════════════════════════════════════════════════════════════════════════════════════════
def _rama(P, zamknieta=True):
    T = (np.roll(P, -1, 0) - np.roll(P, 1, 0)) if zamknieta else np.gradient(P, axis=0); T = _n(T); B = _n(np.cross(T, [0, 0, 1.]) + 1e-9); pion = np.abs(T[:, 2]) > .97; B[pion] = B[~pion][-1] if (~pion).any() else [0, 1., 0]; G = np.cross(B, T); return T, B, G


def _tor_parku(b, q, kolor_linii, przekroj=None, zamknij=True):
    P = q['P']; T, B, G = _rama(P, q.get('zamknieta', True)); Pz, Bz, Gz = (np.concatenate([a, a[:1]]) if q.get('zamknieta', True) else a for a in (P, B, G)); h = q['belka'] / 2
    wstega(b, Pz, Bz, Gz, przekroj or [(-h, 0), (-h, -2.2), (-h * .5, -5), (h * .5, -5), (h, -2.2), (h, 0), (h * .45, 0), (h * .45, 1.2), (-h * .45, 1.2), (-h * .45, 0)], [kolor_linii, BIEL, KREM, BIEL, kolor_linii, GRAFIT, STAL, STAL, STAL, GRAFIT]); return P, T, B, G


def _sklady_parku(b, q, t, pod=False):
    P = q['P']; T, B, G = _rama(P, q.get('zamknieta', True)); dl, nw, szer = q['sklad']; S = PK.sklady_parku(t)[q['nazwa']]; W = {c: _wagon(dl / nw - .8, szer, 6.5, c, okrakiem=not pod) for c in (1, 0, -1)}; ds = q['dl'] / len(P)
    for p in S:
        i = int(np.argmin(np.linalg.norm(P - p, axis=1)))
        for j in range(nw):
            k = (i - int((j + .5) * dl / nw / ds)) % len(P) if q.get('zamknieta', True) else max(i - int((j + .5) * dl / nw / ds), 0); g_ = G[k]
            if pod: wy = .9 * math.sin(k * .05); g_ = _n(G[k] * math.cos(wy) + B[k] * math.sin(wy)); _wstaw(b, W[1 if j == 0 else -1 if j == nw - 1 else 0], P[k] - g_ * 16, T[k], g_); b.rura(np.stack([P[k] - G[k] * 4, P[k] - g_ * 9.5]), 1.0, STAL, 4)
            else: _wstaw(b, W[1 if j == 0 else -1 if j == nw - 1 else 0], P[k] + g_ * 1.4, T[k], g_)


def sztorm(t):
    q = PK.kolejki()[0]; b = Bryla(); P, T, B, G = _tor_parku(b, q, CIEPLE); gr = K.grunt(P[:, 0], P[:, 1]); krok = 6; I = np.arange(0, len(P), krok); pol = 9.0
    # kratownica: pary słupów co 36 m rozchylone ku dołowi, rygle co 40 m wysokości, krzyżulce; z daleka biała góra z falistym grzbietem
    stopy = []
    for i in I:
        wys = P[i, 2] - gr[i] - 4
        if wys < 12: stopy.append(None); continue
        L = _n([B[i, 0], B[i, 1], 0.]); roz = pol + .085 * wys; A = [(np.array([P[i, 0], P[i, 1], gr[i]]) + L * zn * roz, P[i] - [0, 0, 4.] + L * zn * pol) for zn in (-1, 1)]; stopy.append(A)
        for a, c in A: b.rura(np.stack([a, c]), [2.6 + .006 * wys, 1.8], BIEL, 5)
        zz = np.arange(gr[i] + 38, P[i, 2] - 14, 40.0)
        pp = [[a + (c - a) * ((z - a[2]) / (c[2] - a[2])) for z in np.concatenate([[gr[i] + 1], zz, [P[i, 2] - 5]])] for a, c in A]
        for k in range(len(pp[0])):
            if k: b.rura(np.stack([pp[0][k], pp[1][k]]), 1.3, BIEL, 4)
            if k + 1 < len(pp[0]): b.rura(np.stack([pp[0][k], pp[1][k + 1]]), 1.0, BIEL, 4); b.rura(np.stack([pp[1][k], pp[0][k + 1]]), 1.0, BIEL, 4)
    for a_, c_ in zip(stopy, stopy[1:] + stopy[:1]):                                                                   # stężenia podłużne między sąsiednimi parami
        if a_ is None or c_ is None: continue
        for zn in (0, 1):
            (a0, a1), (c0, c1) = a_[zn], c_[zn]; h = min(a1[2], c1[2]); lo = max(a0[2], c0[2])
            for z in np.arange(lo + 38, h - 10, 40.0): pa, pc = a0 + (a1 - a0) * ((z - a0[2]) / (a1[2] - a0[2])), c0 + (c1 - c0) * ((z - c0[2]) / (c1[2] - c0[2])); b.rura(np.stack([pa, pc]), 1.2, BIEL, 4); b.rura(np.stack([pa, pc + [0, 0, 40.]]), .9, BIEL, 4) if z + 40 < h - 6 else None
    _sklady_parku(b, q, t); b.obiekt('WP park · Sztorm', plan=True)


def ryba(t):
    q = PK.kolejki()[1]; b = Bryla(); P, T, B, G = _tor_parku(b, q, ROZ, [(-5, 0), (-5, 4), (-2, 7), (2, 7), (5, 4), (5, 0)]); gr = K.grunt(P[:, 0], P[:, 1])
    for i in range(0, len(P), 22):                                                                                     # łukowate maszty jak wędziska: stopa obok toru, czubek nad belką
        L = _n([B[i, 0], B[i, 1], 0.]) * (1 if (i // 22) % 2 else -1); wys = P[i, 2] - gr[i]; F = np.array([P[i, 0], P[i, 1], gr[i]]) + L * (34 + .22 * wys); u = np.linspace(0, 1, 14)[:, None]; C = F + [0, 0, wys + 46.]; S = (1 - u) ** 2 * F + 2 * u * (1 - u) * C + u ** 2 * (P[i] + [0, 0, 9.])
        b.rura(S, 4.6 - 3.0 * u[:, 0], BIEL, 6); b.toczona([(13, -5, BIEL), (13, 2, CYJAN), (6, 5, None)], (F[0], F[1], F[2] - 1), 14, wiek=False)
    _sklady_parku(b, q, t, pod=True); b.obiekt('WP park · Latająca Ryba', plan=True)


def harpun(t):
    q = PK.kolejki()[2]; b = Bryla(); P, T, B, G = _tor_parku(b, q, POMAR); d = _n([T[0, 0], T[0, 1], 0.]); L = np.array([-d[1], d[0], 0.]); top = P[-1]; baza_ = np.array([top[0], top[1], PK.H_PARKU - 8]); wys = top[2] - baza_[2] + 46
    for k in range(3):                                                                                                 # iglica: trzy żebra skręcone o 110° wokół pionowego toru, zbieżne ku ostrzu
        u = np.linspace(0, 1, 26); a = 2 * PI * k / 3 + u * math.radians(110) + .5; r = 62 * (1 - u) ** 1.25 + 7.5; S = baza_ + np.stack([r * np.cos(a), r * np.sin(a), wys * u], 1); S[:, :2] += -d[:2] * 14; b.rura(S, 6.5 - 4.6 * u, BIEL, 8); b.rura(S + np.stack([np.cos(a), np.sin(a), 0 * a], 1) * (7.5 - 4.6 * u[:, None]), 1.0, CIEPLE, 4)
        for j in (6, 12, 18): a2 = 2 * PI * (k + 1) / 3 + u[j] * math.radians(110) + .5; b.rura(np.stack([S[j], baza_ + [r[j] * math.cos(a2) - d[0] * 14, r[j] * math.sin(a2) - d[1] * 14, wys * u[j]]]), 1.6, MOSIADZ, 5)
    b.toczona([(3.0, 0, ZLOTO), (.2, 38, None)], (top[0] - d[0] * 14, top[1] - d[1] * 14, baza_[2] + wys - 2), 8, wiek=False)
    for i in range(0, int(.42 * len(P)), 12): b.rura(np.stack([[P[i, 0], P[i, 1], PK.H_PARKU if PK.lad(P[i, 0], P[i, 1]) > 0 else U.H_WODY - 4], P[i] - [0, 0, 4.]]), 3.0, BIEL, 6)
    _sklady_parku(b, q, t); b.obiekt('WP park · Harpun', plan=True)


def splaw(t):
    q = PK.kolejki()[3]; b = Bryla(); P = q['P']; T, B, G = _rama(P); B = _n(np.column_stack([B[:, 0], B[:, 1], 0 * B[:, 0]])); G = np.tile([0, 0, 1.], (len(P), 1)); Pz, Bz, Gz = (np.concatenate([a, a[:1]]) for a in (P, B, G)); nad = P[:, 2] > U.H_WODY + 4; kw = np.where(np.append(nad, nad[0])[:-1, None], BASEN, (.05, .40, .42, 0.))
    wstega(b, Pz, Bz, Gz, [(-9.5, 3.4), (-9.5, -2.5), (9.5, -2.5), (9.5, 3.4), (8, 3.4), (8, 1.2), (-8, 1.2), (-8, 3.4)], [BIEL, KREM, BIEL, CIEPLE, BIEL, None, BIEL, CIEPLE], wzdluz={5: kw}); x, g = PK.KOPIEC
    # kopiec-muszla: spiralne tarasy z ogrodami, na szczycie latarnia windy
    pr = []; n = 9
    for k in range(n): r = 150 - 13.5 * k; z = PK.H_PARKU + 18.5 * k; pr += [(r, z, BIEL), (r, z + 10, OKNA), (r - 1, z + 13.5, BIEL), (r + 3.5, z + 15, CIEPLE2), (r + 3.5, z + 16.4, BIEL), (r - 12.5, z + 18.5, ZIELEN if k % 2 else KREM)]
    b.toczona(pr + [(24, PK.H_PARKU + 168, BIEL), (20, PK.H_PARKU + 184, CIEPLE), (4, PK.H_PARKU + 196, None)], (x, g, 0), 64, wiek=False); gr = K.grunt(P[:, 0], P[:, 1])
    for i in range(0, len(P), 16):
        if P[i, 2] - gr[i] > 16 and np.hypot(P[i, 0] - x, P[i, 1] - g) > 150 - 13.5 * (P[i, 2] - PK.H_PARKU) / 18.5 + 6: b.rura(np.stack([[P[i, 0], P[i, 1], gr[i] - 3], P[i] - [0, 0, 3.]]), 2.6, BIEL, 6)
    S = PK.sklady_parku(t)['Spław']; lodz = Bryla(); lodz.slup(np.array([(-11, -5), (6, -5), (11, 0), (6, 5), (-11, 5)]), 0, 3.2, (.85, .35, .2, 0.), KABINA)
    for p in S: i = int(np.argmin(np.linalg.norm(P - p, axis=1))); _wstaw(b, lodz, P[i] + [0, 0, 1.4], _n([T[i, 0], T[i, 1], 0.]), np.array([0, 0, 1.]))
    i = int(np.argmax((P[:, 2] < U.H_WODY + 4) & (np.arange(len(P)) > 40))); L = _r(4)                                # pióropusz wody w miejscu spadku
    for k in range(60): a = L.uniform(0, 2 * PI); r_ = L.uniform(0, 26); hh = L.uniform(10, 62) * (1 - r_ / 34); b.toczona([(3.2, 0, (.75, .9, .92, 0.)), (1.2, hh, None)], (P[i, 0] + r_ * math.cos(a) + T[i, 0] * 20, P[i, 1] + r_ * math.sin(a) + T[i, 1] * 20, U.H_WODY), 5, wiek=False)
    b.obiekt('WP park · Spław', plan=True)


# ═══ Park: atrakcje ═══════════════════════════════════════════════════════════════════════════════════════════════════
def atrakcje(t):
    b = Bryla(); A = {q['nazwa']: q for q in PK.atrakcje()}; h0 = PK.H_PARKU
    # „Głębia”: wygięty trzon, pierścień gondoli w locie, latarnia
    a = A['Głębia']; u = np.linspace(0, 1, 30); S = np.stack([a['x'] + 34 * np.sin(u * 2.3) * u, a['g'] + 0 * u, h0 + (a['wys'] - h0) * u], 1); b.rura(S, 15 - 10.5 * u, BIEL, 10); b.rura(S + [16, 0, 0] - np.outer(10.5 * u, [1, 0, 0]), 1.3, CIEPLE, 4)
    k = int(np.interp(120 + (t * 37) % 420, S[:, 2], np.arange(30))); pierscien(b, S[k], [0, 0, 1], 37, 6.5, KABINA, 40, 8); pierscien(b, S[k] + [0, 0, 7.], [0, 0, 1], 37, 1.4, CIEPLE, 40, 4); kula(b, S[-1] + [0, 0, 10.], 11, CIEPLE); b.toczona([(46, 0, BIEL), (40, 10, CIEPLE2), (22, 14, BIEL), (16, 30, None)], (a['x'], a['g'], h0), 28, wiek=False)
    # „Ukwiał”: trzon, kielich, cięgna z gondolami odchylone w locie
    a = A['Ukwiał']; x, g, w = a['x'], a['g'], a['wys']; b.toczona([(30, h0, BIEL), (13, h0 + 40, BIEL), (9, w * .55, BIEL), (11, w * .86, ZLOTO), (a['ramie'] * .5, w * .90, BIEL), (a['ramie'], w * .93, CIEPLE), (a['ramie'] + 2, w * .95, BIEL), (a['ramie'] * .6, w * .985, BIEL), (6, w, None)], (x, g, 0), 48, wiek=False)
    f = np.linspace(0, 2 * PI, a['gondol'], endpoint=False) + t / 17 * 2 * PI; od = math.radians(52); gp = np.stack([x + (a['ramie'] + a['ciegno'] * math.sin(od)) * np.cos(f), g + (a['ramie'] + a['ciegno'] * math.sin(od)) * np.sin(f), np.full(len(f), w * .93 - a['ciegno'] * math.cos(od))], 1); gd = np.stack([x + a['ramie'] * np.cos(f), g + a['ramie'] * np.sin(f), np.full(len(f), w * .93)], 1)
    for p, d in zip(gp, gd): b.rura(np.stack([d, p]), .55, STAL, 3); kula(b, p, 4.6, KABINA, n=8, m=5)
    # „Kotwica”: łuk z dwóch żeber, ramię z pierścieniem w wychyleniu
    a = A['Kotwica']; x, g, w = a['x'], a['g'], a['wys']; d = np.array([math.cos(a['os']), math.sin(a['os']), 0.]); L = np.array([-d[1], d[0], 0.]); f = np.linspace(0, PI, 40); szcz = np.array([x, g, w])
    for zn in (-1, 1): S = np.array([x, g, h0]) + L * zn * (46 - 34 * np.sin(f)[:, None]) + d * (150 * np.cos(f)[:, None]) + np.array([0, 0, 1.]) * ((w - h0) * np.sin(f)[:, None]); b.rura(S, 9 - 4.5 * np.sin(f), BIEL, 8); b.rura(S + L * zn * (10 - 4.5 * np.sin(f)[:, None]), 1.2, CIEPLE, 4)
    wy = math.radians(a['wychyl']) * math.sin(t * .55 + 1.0); kon = szcz + d * a['ramie'] * math.sin(wy) - np.array([0, 0, 1.]) * a['ramie'] * math.cos(wy); b.rura(np.stack([szcz, kon]), [6, 4.2], BIEL, 8); os_ = _n(kon - szcz); pierscien(b, kon, os_, 30, 6, KABINA, 36, 8); pierscien(b, kon + os_ * 6.5, os_, 30, 1.3, CIEPLE, 36, 4); b.rura(np.stack([szcz - L * 14, szcz + L * 14]), 7, ZLOTO, 8)
    # „Sznur Pereł”: lina i siedem kul na pływającej tarczy z pomostem
    a = A['Sznur Pereł']; x, g, w = a['x'], a['g'], a['wys']; z = np.linspace(U.H_WODY + 6, w, 40); S = np.stack([x + 34 * np.sin(z / w * 3), g + 12 * np.sin(z / w * 2), z], 1); b.rura(S, .9, STAL, 4); b.toczona([(58, U.H_WODY - 4, BIEL), (58, U.H_WODY + 3, CYJAN), (52, U.H_WODY + 5, KREM), (10, U.H_WODY + 9, None)], (x, g, 0), 32, wiek=False)
    for i in range(a['kul']): zz = 170 + i * (w - 215) / (a['kul'] - 1); r = 34 - i * 2.4; p = (x + 34 * math.sin(zz / w * 3), g + 12 * math.sin(zz / w * 2), zz); kula(b, p, r, KABINA, pasy=[BIEL, KABINA, (1.0, .75, .42, .81), KABINA, OKNA, KABINA, (1.0, .75, .42, .81), KABINA, BIEL, BIEL], n=22, m=10)
    kon = np.array(PK.biegun(PK.R_SR + PK.POL_SZER - 10, 222)); b.rura(np.array([[kon[0], kon[1], h0 - 2], [x, g, U.H_WODY + 6]]), 5, KREM, 6)
    # Brama: dwie rozchylone muszle nad mostem
    a = A['Brama']; x, g, w = a['x'], a['g'], a['wys']
    for zn in (-1, 1):
        u = np.linspace(0, 1, 22)[:, None]; kraw = np.array([x + zn * 34, g, h0]) + np.array([zn * 118, 0, 0]) * u ** 1.7 + np.array([0, 0, w]) * np.sin(u * 1.5) / math.sin(1.5); tyl = np.array([x + zn * 150, g + 40, h0]) + np.array([zn * 10, 0, 0]) * u + np.array([0, 0, w * .55]) * u; tyl2 = tyl + [0, -80., 0]
        b.pasmo(kraw, tyl, BIEL, False); b.pasmo(tyl2, kraw, MACICA if 'MACICA' in globals() else KREM, False); b.pasmo(tyl, tyl2, BIEL, False); b.rura(kraw, 2.2, CIEPLE, 5)
    # Muszla stacji: jeden płat dachu nad peronami, od spodu ciepłe światło
    a = A['Muszla stacji']; x, g = a['x'], a['g']; n, m = 48, 14; fu, fv = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, m), indexing='ij'); dach = lambda dz: np.stack([x + 262 * fu, g + (78 - 16 * fu * fu) * fv, h0 + 22 + dz + 30 * (1 - fu * fu) ** .8 * (1 - .55 * fv * fv) + 10 * fu], -1)
    D1, D0 = dach(3.0), dach(0.0); b.czworokaty(np.stack([D1[:-1, :-1], D1[1:, :-1], D1[1:, 1:], D1[:-1, 1:]], 2).reshape(-1, 4, 3), BIEL); b.czworokaty(np.stack([D0[:-1, :-1], D0[:-1, 1:], D0[1:, 1:], D0[1:, :-1]], 2).reshape(-1, 4, 3), CIEPLE2)
    for kr_ in (D1[:, 0], D1[:, -1]): b.rura(kr_, 2.0, CIEPLE, 5)
    for i in range(4, n, 8):
        for j in (0, m - 1): b.rura(np.stack([[D0[i, j, 0], D0[i, j, 1], h0], D0[i, j]]), [3.4, 1.6], BIEL, 6)
    for zn in (-1, 1): b.pudlo(x, g + zn * 30, h0, 500, 18, 12, KREM, (.5, .46, .38, 0.)); b.pudlo(x, g + zn * 21.5, h0 + 10.5, 500, 1.2, 1.6, CIEPLE)
    b.obiekt('WP park · atrakcje', plan=True)


def zbuduj(t=120.0, log=print):
    for n, f in (('belka', belka), ('podpory', podpory), ('składy', lambda: sklady(t)), ('smugi', lambda: smugi(t)), ('wyspy', wyspy), ('Sztorm', lambda: sztorm(t)), ('Ryba', lambda: ryba(t)), ('Harpun', lambda: harpun(t)), ('Spław', lambda: splaw(t)), ('atrakcje', lambda: atrakcje(t))): f(); log('WP ' + n)
