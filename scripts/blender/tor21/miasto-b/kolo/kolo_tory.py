# MIASTO B · park „Wielka Rafa”: cztery kolejki. Kształt toru i ruch: park.py projektu. Każdy model ma zero w podanym punkcie planu (h bez przesunięcia).
#   „Sztorm”  kratownica z jasnego drewna      „Latająca Ryba”  podwieszana      „Harpun”  katapulta z iglicą      „Bystrze”  rynna z wodą po muszli
from kolo_narzedzia import *
import uklad as U
import park as K

H0 = K.H_PLACU
C_SZTORMU, C_RYBY = np.array([18330., 1900.]), np.array([17200., 1500.])
_M = K.harpun(); C_HARPUNA = _M['P'][-1, :2].copy(); C_MUSZLI = np.array([float(q) for q in K.MUSZLA_B])


def belka(S, P, T, R, U_, k, szyny, grzbiet, linia, stepka, pod=False, sierp=None, zebra=24.0, zamkniete=True, naped=None):
    """Belka kolejki w skali k (1 = 30 m wysokości): skrzynia ze świecącym kantem, dwie szyny na żebrach. Zero ramki to głowa pasażera; pod — skład wisi pod szyną."""
    z = -1.0 if pod else 1.0; n = len(P); g = np.zeros(n) if sierp is None else np.asarray(sierp, float); w = lambda a, b: P + R * np.asarray(a, float).reshape(-1, 1) + U_ * np.asarray(b, float).reshape(-1, 1); c1 = lambda q: np.full(n, float(q))
    if S.q == 0: pr = [(-4, -18.5, grzbiet), (4, -18.5, grzbiet), (7.6, -21.5, linia), (7.75, -26.2, MUSZLA), (5.2, -32, MUSZLA), ('s', 's', stepka), ('-s', 's', MUSZLA), (-5.2, -32, MUSZLA), (-7.75, -26.2, linia), (-7.6, -21.5, grzbiet)]
    elif S.q == 1: pr = [(-5, -18.5, grzbiet), (5, -18.5, grzbiet), (7.7, -21.5, linia), (7.7, -26.2, MUSZLA), (0, 's', MUSZLA), (-7.7, -26.2, linia), (-7.7, -21.5, grzbiet)]
    else: pr = [(-9, -14, szyny), (9, -14, grzbiet), (7.7, -21.5, linia), (7.7, -26.2, MUSZLA), (0, 's', MUSZLA), (-7.7, -26.2, linia), (-7.7, -21.5, grzbiet)]
    sz = 2.4 * k + .035 * g; O = []
    for a, b, _ in pr: A = sz if a == 's' else -sz if a == '-s' else c1(a * k); B = (-35 * k - g) * z if b == 's' else c1(b * k * z); O.append(w(A, B))
    C = np.broadcast_to(np.array([q[2] for q in pr], float), (n if zamkniete else n - 1, len(pr), 4)).copy()
    if naped is not None:
        for j, q in enumerate(pr):
            if q[2] == linia: C[np.asarray(naped)[:len(C)], j] = TURKUS
    S.bryla(np.stack(O, 1), C, petla=zamkniete)
    if S.q == 2: return
    for s in (-1, 1): f = np.arange(S.p(5, 3)) * TAU / S.p(5, 3); S.bryla(np.stack([w(c1(s * 13 * k + S.p(2.1, 2.4) * k * math.cos(a)), c1(z * -12.5 * k + S.p(2.1, 2.4) * k * math.sin(a))) for a in f], 1), szyny, petla=zamkniete)
    if S.q: zebra, gr = zebra * 2, 2.3
    else: gr = 1.55
    d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); s = np.arange(zebra * k / 2, d[-1], zebra * k); q_ = [np.stack([np.interp(s, d, A[:, j]) for j in range(3)], 1) for A in (P, R, U_)]
    for s_ in (-1, 1): p = lambda a, b: q_[0] + q_[1] * s_ * a * k + q_[2] * b * k * z; S.prety(p(3.5, -21), p(12.6, -13.4), gr * k, grzbiet, S.p(4, 3))


def _probki(T, krok): s = np.arange(0, T.L, T.L / int(T.L / krok)); return s, K.ramka_toru(T, s)
def _lok(P, c): return P - np.array([c[0], c[1], 0.0])


# ═══ „Sztorm” ═══
def sztorm(S):
    T = K.sztorm(); s, (P, t, r, u) = _probki(T, S.p(11., 33., 90.)); belka(S, _lok(P, C_SZTORMU), t, r, u, S.p(.46, .52, .62), KORAL, SOSNA, CIEPLE, SOSNA, zebra=36.0)
    # Kratownica: co 22 m para nóg wygiętych jak ości, poprzeczki co 26 m, podłużnice i zastrzały. Drewno klejone w dwóch tonach, co trzecie żebro ma linię światła.
    krok = S.p(22., 22., 66.); s = np.arange(0, T.L, T.L / int(T.L / krok)); P, t, r, u = K.ramka_toru(T, s); P = _lok(P, C_SZTORMU); r0 = np.column_stack([-t[:, 1], t[:, 0], 0 * s]); r0 /= np.linalg.norm(r0, axis=1, keepdims=True); W = P - u * 15.0; H = W[:, 2] - H0 + 8; ile = S.p(6, 3, 2); e = np.linspace(0, 1, ile); N = {}; m = len(s)
    for z in (-1, 1): o = 4.5 + H[:, None] * .155 * e[None] ** .72 + 6.5 * np.sin(PI * e)[None] * np.clip(H / 150, 0, 1)[:, None]; Q = W[:, None] + r0[:, None] * (z * o)[..., None]; Q[..., 2] = W[:, 2, None] - e[None] * H[:, None]; N[z] = Q
    ok = H > 10; gr = S.p(1.35, 1.55, 3.0); A = lambda z, i, f: np.stack([np.array([np.interp(q, e, N[z][j, :, k]) for q, j in zip(np.atleast_1d(f), np.atleast_1d(i))]) for k in range(3)], -1)
    for z in (-1, 1):
        for a in range(ile - 1): w = np.where(np.arange(m) % 2 == 0, 1.0, .72 if S.q < 2 else 1.0) * gr; S.prety(N[z][ok, a], N[z][ok, a + 1], (w * (1 + .3 * e[a]))[ok], np.where((np.arange(m) % 2 == 0)[:, None], np.array(SOSNA), np.array(DREWNO))[ok], S.p(4, 3, 3), (w * (1 + .3 * e[a + 1]))[ok])
        q = ok & (np.arange(m) % S.p(3, 3, 3) == 0)
        for a in range(0, ile - 1): S.prety(N[z][q, a] + r0[q] * z * gr * 1.35, N[z][q, a + 1] + r0[q] * z * gr * 1.45, S.p(.62, .75, 1.0), CIEPLE, 3)
    for h in np.arange(26, 330, S.p(26., 52., 156.)):                                    # poprzeczki i zastrzały w płaszczyźnie żebra
        i = np.nonzero(H > h + 4)[0]
        if len(i): a, b = A(-1, i, h / H[i]), A(1, i, h / H[i]); S.prety(a, b, S.p(.75, 1.1, 2.6), DREWNO, 4 if S.q == 0 else 3); (S.prety(a[i % 2 == 0], A(1, i[i % 2 == 0], np.minimum(1, (h + 26) / H[i[i % 2 == 0]])), .55, DREWNO2, 3) if S.q == 0 else None)
    j = np.roll(np.arange(m), -1)
    for h in np.arange(H0 + 24, 330, S.p(38., 114., 1e3)):                                 # podłużnice
        i = np.nonzero(np.minimum(W[:, 2], W[j, 2]) - 4 > h)[0]
        for z in (-1, 1):
            if len(i): S.prety(A(z, i, (W[i, 2] - h) / H[i]), A(z, j[i], (W[j[i], 2] - h) / H[j[i]]), S.p(.6, 1.0), DREWNO2, 3)
    if S.q == 2: return
    # Stacja: długi drewniany dach nad peronami przy brzegu wyspy wschodniej.
    P1, t1, _, _ = K.ramka_toru(T, 85.0); _dach(S, _lok(P1, C_SZTORMU), t1, 88, 27, P1[2], SOSNA, KORAL_S)
    if S.q == 0:                                                                          # keson pod każdym czwartym żebrem na wodzie
        for i in range(0, m, 4):
            for z in (-1, 1):
                if H[i] > 60: S.toczona([(3.6, 8, BETON), (3.6, 18, PORC2), (2.4, 21, None)], (N[z][i, -1, 0], N[z][i, -1, 1], 0), 7, wiek=False)


def _dach(S, P1, t1, dl, szer, h, c, sw):
    """Przystań kolejki: peron, wygięty płat dachu ze świecącym spodem, mosiężny kant, słupy."""
    d = np.array([t1[0], t1[1], 0]); d /= np.linalg.norm(d); p = np.array([-d[1], d[0], 0]); fu, fv = np.meshgrid(np.linspace(-1, 1, S.p(17, 7)), np.linspace(-1, 1, S.p(9, 5)), indexing='ij'); D = np.array([P1[0], P1[1], 0]) + fu[..., None] * dl * d + (fv * (szer + 3 - 8 * fu * fu))[..., None] * p; D[..., 2] = h + 21 + 12 * (1 - fu * fu) * (1 - .6 * fv * fv); S.plat(D, 1.6, c, CIEPLE2, ZLOTO)
    a = math.atan2(d[1], d[0]); S.pudla([(P1[0], P1[1], 10)], (dl * 1.92, szer * 1.75, 16), PORC2, KREM, kat=a); hh = h - 22 - 26; (S.pudla([(P1[0], P1[1], 26)], (dl * 1.84, szer * 1.6, hh - 3), OKNA, KREM, kat=a), S.pudla([(P1[0], P1[1], 26 + hh - 3)], (dl * 1.92, szer * 1.75, 3), PORC, KREM, kat=a, spod=True)) if hh > 5 else None
    if S.q: return
    for z in (-1, 1):
        q = np.array([P1[0], P1[1], 0]) + p * z * szer * .66; S.pudla([(q[0], q[1], h - 22)], (dl * 1.86, 9, 6.5), PORC, POSADZKA, kat=a); S.pudla([(*(q - p * z * 4.4)[:2], h - 15.4)], (dl * 1.86, .7, .8), sw, kat=a)
        for u in np.linspace(-.82, .82, 7): b = q + d * dl * u; k = int(round((u + 1) / 2 * 16)); S.rura(np.array([(b[0], b[1], h - 16), (b[0], b[1], h + 6), (*(b - p * z * 5)[:2], h + 19.5)]), [1.0, .9, 1.7], PORC, 5)
        S.rura(D[:, 0 if z < 0 else -1] + (0, 0, -.8), 1.0, sw, 4)


# ═══ „Latająca Ryba” ═══
def _stopa(S, x, g, h, r, woda=True):
    n = S.p(14, 8); S.toczona([(r * 2.5, h - 8, BETON), (r * 2.5, h + 3, PORC), (r * 2.4, h + 5, TURKUS if woda else CIEPLE), (r * 2.4, h + 7.5, PORC), (r * 1.6, h + 13, PORC), (r * 1.15, h + 28, PORC), (r, h + 46, None)] if S.q == 0 else [(r * 2.5, h - 4, PORC2), (r * 2.45, h + 5, TURKUS if woda else CIEPLE), (r * 2.4, h + 7.5, PORC), (r * 1.6, h + 13, PORC), (r, h + 40, None)], (x, g, 0), n, wiek=False)


def haki():
    """Podpory jak wędziska: (stopa x, g, wysokość podstawy, punkt nad torem, w bok, wysokość toru). Omijają lej i słup światła wielkiej pętli."""
    import kolejka as F
    T = K.ryba(); D = F.ramka(np.arange(F.s_zn('lej') - 200, F.s_zn('petla1') + 900, 24.0))[0]; W = []
    for i, q in enumerate(np.arange(60, T.L, 178.0)):
        P1, t1, r1, u1 = K.ramka_toru(T, q); z0 = np.array([-t1[1], t1[0], 0]); z0 /= np.linalg.norm(z0) + 1e-9; A = P1 + u1 * 18.0
        for zn in ((1, -1) if int(q / 178) % 2 else (-1, 1)):
            B = P1 + z0 * zn * (30 + .10 * P1[2]); wolny = np.hypot(D[:, 0] - B[0], D[:, 1] - B[1])[D[:, 2] < P1[2] + 90].min(initial=1e9) > 62 and not U.w_leju(B[0], B[1], 26)
            if wolny: W.append((B[0], B[1], bool(U.park_lad(B[0], B[1]) < 0), A, z0 * zn, P1[2])); break
    return W


def ryba(S):
    T = K.ryba(); s, (P, t, r, u) = _probki(T, S.p(9., 25., 75.)); belka(S, _lok(P, C_RYBY), t, r, u, S.p(.50, .54, .62), FIO, FIO, FIO_S, PORC, pod=True, zebra=30.0); c = np.array([*C_RYBY, 0.])
    for x, g, woda, A, z0, h in haki():
        w = h + 34; C = np.array([x, g, w]); n = S.p(9, 5, 4); L_ = np.vstack([bezier((x, g, 12.), (x - z0[0] * 6, g - z0[1] * 6, w * .72), C, n), bezier(C, C + (0, 0, 16) - z0 * 10, A, S.p(8, 4, 3))[1:]]) - c; rr = np.linspace(4.4 + h / 95, 2.0, len(L_)) * S.p(1, 1, 1.25); S.rura(L_, rr, PORC, S.p(9, 5, 3))
        if S.q == 0: S.rura(L_[1:-1] + z0 * rr[1:-1, None], .85, FIO_S, 4)
        if S.q < 2: _stopa(S, x - c[0], g - c[1], 14 if woda else H0, 4.4 + h / 95, woda)
    if S.q < 2: P1, t1, _, _ = K.ramka_toru(T, 70.0); _dach(S, _lok(P1, C_RYBY), t1, 92, 27, P1[2] + 2, PORC, FIO_S)


# ═══ „Harpun” ═══
def harpun(S):
    M = _M; m = slice(None, None, S.p(5, 10, 44)); s, P, T, R, U_ = (M[k][m] for k in ('s', 'P', 'T', 'R', 'U'))
    if s[-1] < M['s'][-1]: s, P, T, R, U_ = (np.concatenate([a, M[k][-1:]]) for a, k in zip((s, P, T, R, U_), ('s', 'P', 'T', 'R', 'U')))
    c = C_HARPUNA; P = _lok(P, c); belka(S, P, T, R, U_, S.p(.5, .55, .62), BLEK, BLEK, BLEK_S, PORC, sierp=16 * np.sin(PI * np.clip((s - M['prosta'][1] + 60) / 640, 0, 1)) ** .8, zebra=26.0, zamkniete=False, naped=(s[:-1] + s[1:]) / 2 < M['prosta'][1])
    d = M['kier']; top = P[-1]; os_ = np.array([top[0], top[1], 0]) + d * 13; wys = top[2] + 74; u = np.linspace(0, 1, S.p(22, 14, 7)) ** .8; a0 = math.atan2(d[1], d[0]) + PI / 3; r_ = lambda u: 52 * (1 - u) ** 2.1 + 15 * (1 - u) ** .5
    for k in range(3):
        a = TAU * k / 3 + u * 1.5 + a0; r = r_(u); L_ = np.stack([os_[0] + r * np.cos(a), os_[1] + r * np.sin(a), 12 + (wys - 12) * u], 1); rr = (7.5 - 6.0 * u ** .8) * S.p(1, 1, 1.15); S.rura(L_, rr, PORC, S.p(8, 5, 3))
        if S.q < 2: S.rura(L_ + np.stack([np.cos(a), np.sin(a), 0 * a], 1) * rr[:, None], S.p(1.3, 1.5), BLEK_S if k else CIEPLE, S.p(4, 3)); _stopa(S, L_[0, 0], L_[0, 1], 14, 7.5, True)
    if S.q < 2:
        for z in np.arange(120, wys - 90, S.p(39., 39.)): v = (z - 12) / (wys - 12); a = TAU * np.arange(3) / 3 + v * 1.5 + a0; S.rura(np.stack([os_[0] + r_(v) * np.cos(a), os_[1] + r_(v) * np.sin(a), 0 * a + z], 1), 1.5, ZLOTO, S.p(6, 3), petla=True)
        S.toczona([(3.4, 0, ZLOTO), (4.0, 4, CZERWONY), (4.0, 7, ZLOTO), (2.2, 10, ZLOTO), (.2, 50, None)], (os_[0], os_[1], wys - 4), S.p(10, 5), wiek=False)
        P0 = _M['P']; U0 = _M['U']
        for i in range(0, int(.44 * len(P0)), S.p(30, 60)):
            A = P0[i] - U0[i] * 17; h = H0 if U.park_lad(A[0], A[1]) > 0 else 12
            if A[2] - h > 3: S.rura(_lok(np.array([A, (A[0], A[1], h)]), c), [2.6, 4.2], PORC, S.p(8, 4), konce=False)
    if S.q: return
    # Wyrzutnia: portal startowy z cewkami i sala czekania nad pierwszym odcinkiem.
    P0, T0, R0 = _M['P'], _M['T'], _M['R']; t0 = T0[0]; a = math.atan2(t0[1], t0[0]); q = lambda s: _lok(P0[int(s / _M['s'][-1] * (len(P0) - 1))], c); _dach(S, q(62), t0, 58, 24, 40, PORC, BLEK_S)
    for s_ in np.arange(135, 390, 42.0): b = q(s_); f = np.linspace(-.12, PI + .12, 13); S.rura(np.stack([b[0] + R0[0][0] * 21 * np.cos(f), b[1] + R0[0][1] * 21 * np.cos(f), H0 + 2 + 30 * np.sin(f)], 1), 1.7, PORC, 6); S.rura(np.stack([b[0] + t0[0] * 1.4 + R0[0][0] * 18.8 * np.cos(f), b[1] + t0[1] * 1.4 + R0[0][1] * 18.8 * np.cos(f), H0 + 2 + 27.6 * np.sin(f)], 1), .8, BLEK_S, 4)


# ═══ „Bystrze” ═══
WODA_R = (.07, .55, .58, .52)
def bystrze(S):
    """Koncha: trzy zwoje tarasu z rynną, ściany żebrowane jak muszla, na czubku źródło; u dołu zjazd do laguny."""
    B = K.bystrze(); kr = S.p(2, 9, 34); k = np.unique(np.concatenate([np.arange(0, len(B['s']), kr), [len(B['s']) - 1]])); a, c = 0.0, 0.0; P, s = _lok(B['P'], C_MUSZLI), B['s']; zj = s[-1] - B['zjazd'] - 34; k1 = k[s[k] < zj]; Q = P[k1]; N = np.column_stack([Q[:, :2], 0 * k1]); N /= np.linalg.norm(N, axis=1, keepdims=True); r = np.hypot(Q[:, 0], Q[:, 1]); h = Q[:, 2]; n = len(k1); f = np.unwrap(np.arctan2(N[:, 1], N[:, 0]))
    w = lambda o, z: np.column_stack([N[:, 0] * (r + o), N[:, 1] * (r + o), h + z])
    # Ściana zwoju schodzi do zwoju niżej: żebra co 9 m, w cieniu pod okapem okna sal.
    jj = np.interp(f + TAU, f, np.arange(n), right=-1); ok = jj >= 0; dol = np.full(n, H0 - 3.0); rr = r + 6; dol[ok] = np.interp(jj[ok], np.arange(n), h) + 4; rr[ok] = np.interp(jj[ok], np.arange(n), r) - 26; D = np.column_stack([N[:, 0] * rr, N[:, 1] * rr, dol]); A = w(15, -6)
    zb = (np.where(np.arange(n) % 4 < 2, 5.5, 0.) if S.q == 0 else np.where(np.arange(n) % 2 == 1, 3.6, 0.) if S.q == 1 else np.full(n, 2.0))[:, None]; M1 = A * .60 + D * .40 + N * 13 + N * zb; A1 = A * .84 + D * .16 + N * zb * .7; M2 = A * .28 + D * .72 + N * 9 + N * zb * .8; D1 = D + N * zb * .4; wew = np.column_stack([N[:, 0] * 12, N[:, 1] * 12, dol]); gor = np.column_stack([N[:, 0] * 12, N[:, 1] * 12, h + 6])
    if S.q == 0: R_ = [w(-13, 0), w(13, 0), w(14, 6), w(18, 6.4), w(19, 2), A, A1, M1, M2, D1, wew, gor, w(-27, 6), w(-15, 5)]; C = [WODA_R, PORC, PORC, CIEPLE, MUSZLA, OKNA, PORC, PORC, PORC, PORC, PORC, PORC, ZIELEN, PORC]
    elif S.q == 1: R_ = [w(-13, 0), w(14, 1), w(17, 6), w(19, 1), A1, M1, D1, wew, gor, w(-20, 6)]; C = [WODA_R, PORC, CIEPLE, OKNA, PORC, PORC, PORC, PORC, ZIELEN, PORC]
    else: R_ = [w(-13, 0), w(16, 3), w(19, -1), M1, D1, wew, gor]; C = [WODA_R, CIEPLE, PORC, PORC, PORC, PORC, ZIELEN]
    C = np.broadcast_to(np.array(C, float), (n - 1, len(C), 4)).copy()
    if S.q == 0:
        z = np.arange(n - 1) % 4 >= 2
        for q in (7, 8, 9): C[z, q] = MUSZLA
        for q in (6, 7, 8): C[z, q] = barwa(MUSZLA, .93)
    S.bryla(np.stack(R_, 1), C, (PORC, PORC))
    # Czubek konchy: coraz mniejsze zwoje, każdy pękaty, ze spiralną linią światła i mosiężnym kolcem.
    z0, r0, pr = 190.0, 60.0, [(63, 180, PORC)]
    for i in range(S.p(6, 6, 4)):
        r1, w_ = r0 * .70, r0 * .62; pr += [(r0 * .90, z0 + (14 if i == 0 else 0), PORC), (r0 * 1.04, z0 + w_ * .30 + (14 if i == 0 else 0), MUSZLA if i % 2 else PORC), (r0 * .98, z0 + w_ * .62 + (14 if i == 0 else 0), PORC), (r1 * 1.02, z0 + w_ * .96 + (14 if i == 0 else 0), CIEPLE if i < 4 else ZLOTO)] if S.q < 2 else [(r0, z0 + w_ * .4 + 10, PORC), (r1, z0 + w_ + 10, CIEPLE)]; z0 += w_ + (14 if i == 0 else 0); r0 = r1
    S.toczona(pr + [(r0 * .7, z0 + 4, ZLOTO), (.6, z0 + 34, None)], (0, 0, 0), S.p(36, 16, 7), wiek=False)
    # Zjazd do zatoki: rynna na smukłych nogach.
    k2 = np.unique(np.concatenate([[k1[-1]], k[s[k] >= zj]])); Q = P[k2]; T = B['T'][k1[-1]]; t = np.array([T[0], T[1], 0]); t /= np.linalg.norm(t); p = np.array([-t[1], t[0], 0]); v = lambda o, z: Q + p * o + (0, 0, z)
    if S.q < 2: S.bryla(np.stack([v(-14, 0), v(14, 0), v(16, 7), v(20, 7), v(19, 1), v(14, -5), v(-14, -5), v(-19, 1), v(-20, 7), v(-16, 7)], 1), np.broadcast_to(np.array([WODA_R, PORC, PORC, CIEPLE, MUSZLA, MUSZLA, MUSZLA, CIEPLE, PORC, PORC], float), (len(k2) - 1, 10, 4)), (PORC, PORC))
    else: S.bryla(np.stack([v(-17, 3), v(17, 3), v(0, -5)], 1), np.broadcast_to(np.array([WODA_R, PORC, PORC], float), (len(k2) - 1, 3, 4)), (PORC, PORC))
    if S.q == 2: return
    q = P[s >= zj][::S.p(12, 24)]; q = q[q[:, 2] > 34]
    for e in (-1, 1):
        for b in q: S.rura(np.array([b + p * e * 13 - (0, 0, 4), (*(b + p * e * 17)[:2], 10)]), [2.2, 4.0], PORC, S.p(8, 4), konce=False)
    if S.q: return
    # Życie na tarasach: krzewy na rabacie wzdłuż rynny, parasole, wejście z mosiężnym łukiem, pomost dla łodzi.
    q = np.arange(4, n - 4, 5); L = los(41); S.kepy(np.column_stack([N[q, 0] * (r[q] - 21), N[q, 1] * (r[q] - 21), h[q] + 5.6]), L.uniform(3.2, 5.4, len(q)), ZIELEN, 1.0, 12)
    for a0 in (-2.2, -.9, 2.4): i = n - 1 - int(np.argmin(np.abs((f[::-1] - a0 + PI) % TAU - PI))); d = np.array([math.cos(a0), math.sin(a0), 0]); e = np.array([-d[1], d[0], 0]); b = np.array([*(d[:2] * (rr[i] + 9)), H0]); g = np.linspace(-.05, PI + .05, 13); S.rura(b + np.outer(15 * np.cos(g), e) + np.outer(24 * np.sin(g), [0, 0, 1.]), 1.8, ZLOTO, 6); S.bryla(np.stack([b + d * x + np.outer(13.5 * np.cos(g), e) + np.outer(22 * np.sin(g), [0, 0, 1.]) for x in (-8, .6)]), KABINA)


# ═══ Składy ═══
def wagon(S, dl, sz, przod, bok, lin, dno, k=.5, pod=False, kotwa=ZLOTO):
    """Krótka łódź bez dachu z rzędami ludzi. x — w stronę jazdy, z = 0 na wysokości głów. pod=True: łódź wisi pod szyną na jarzmie."""
    if S.q: dno = (.40, .24, .19, 0.)                                                    # z daleka: rzędy foteli i ludzi
    n = S.p(7, 4, 2); nos = 15.0 if przod else 0.0; s = np.linspace(-dl / 2, dl / 2, n); s = np.concatenate([s, dl / 2 + np.linspace(0, 1, S.p(7, 4, 2))[1:] ** .85 * nos]) if przod else s; w = np.where(s > dl / 2, np.sqrt(np.clip(1 - ((s - dl / 2) / (nos + 1)) ** 2, .02, 1)), 1.0) * sz / 2; op = np.where(s > dl / 2, 5.0 * np.clip((s - dl / 2) / max(nos, 1), 0, 1) ** 1.1, 0.0); p = lambda a, h, o=1.0: np.column_stack([s, a * w, h - op * o]) * k
    O = [(-.55, -10.6, 0, bok), (.55, -10.6, 0, bok), (.92, -8.6, .2, lin), (.96, -7.6, .3, OKNA), (1.0, -5.0, .7, bok), (1.0, -1.5, 1, PORC), (.95, -.35, 1, dno), (.88, -1.8, 1, dno), (-.88, -1.8, 1, PORC), (-.95, -.35, 1, bok), (-1.0, -1.5, 1, bok), (-1.0, -5.0, .7, OKNA), (-.96, -7.6, .3, lin), (-.92, -8.6, .2, bok)] if S.q < 2 else [(-.6, -10, 0, bok), (.6, -10, 0, lin), (1, -5, .5, bok), (.95, -.5, 1, dno), (-.95, -.5, 1, bok), (-1, -5, .5, lin)]
    S.bryla(np.stack([p(a, h, o) for a, h, o, _ in O], 1), np.broadcast_to(np.array([q[3] for q in O], float), (len(s) - 1, len(O), 4)), (bok, bok))
    if S.q == 2: S.pudla([(0, 0, (6.0 if pod else -15) * k)], (dl * .8 * k, (24 if pod else 30) * k, (7 if pod else 5) * k), GRAFIT, spod=True); return
    if pod:                                                                                # jarzmo ku szynie nad głowami
        for x in (-dl * .3, dl * .3): S.rura(np.array([(x, -sz * .49, -4), (x, -sz * .46, 7), (x, 0, 11.5), (x, sz * .46, 7), (x, sz * .49, -4)]) * k, 1.1 * k, PORC, S.p(5, 3)); S.pudla([(x * k, 0, 10.5 * k)], (7 * k, 27 * k, 4 * k), GRAFIT, kotwa, spod=True)
    else:
        for x in (-dl * .32, dl * .32):
            for z in (-1, 1): S.pudla([(x * k, z * 13 * k, -15.6 * k)], (6 * k, 5 * k, 7 * k), GRAFIT, kotwa, spod=True)
    S.prety(np.array([(-dl / 2 - 2.6, 0, -7)]) * k, np.array([(-dl / 2 + 1, 0, -7)]) * k, 2.4 * k, GRAFIT, 5, denka=True)
    if S.q: return
    L = los(dl, sz, przod); X, Y = np.meshgrid(np.arange(-dl / 2 + 3.4, dl / 2 - 1, 3.6), np.linspace(-.72, .72, 6) * sz / 2); X, Y = X.ravel(), Y.ravel(); m = len(X); ub = np.array(UBRANIA, float)[L.integers(0, 6, m)]; sk = np.tile(SKORA, (m, 1)) * np.column_stack([np.repeat(L.uniform(.55, 1.25, (m, 1)), 3, 1), np.ones(m)]); q = lambda dx, h: np.column_stack([X + dx, Y, 0 * X + h]) * k
    S.pudla(q(-1.0, -1.8), np.array([.6, 3.0, 2.0]) * k, KORAL if lin is not KORAL_S else (.30, .04, .03, 0)); S.pudla(q(.2, -1.7), np.array([1.4, 2.3, 1.7]) * k, ub); S.pudla(q(.25, 0.05), np.array([1.05, 1.0, 1.2]) * k, sk)
    r = np.linspace(0, PI, 9)
    for x in (-dl * .4, dl * .08): S.rura(np.column_stack([x + 2.2 * np.sin(r), sz * .475 * np.cos(r), -.6 + 6.2 * np.sin(r)]) * k, .32 * k, kotwa, 4)


def lodz(S):
    """Łódź „Bystrza”: 22 × 14 m, dziób uniesiony, dwanaście osób."""
    x = np.linspace(-20, 23, S.p(9, 5, 3)); t = (x + 20) / 43; w = 8.0 * np.sqrt(np.clip(1 - np.abs(t * 1.55 - .55) ** 3.2, .015, 1)); u = 2.6 * t ** 3; O = [(-.62, 1.0, KORAL), (.62, 1.0, KORAL), (.96, 3.4, KORAL), (1.0, 6.4, BIALE), (1.02, 7.2, PORC), (.93, 7.4, KREM), (.80, 4.2, DREWNO_P), (-.80, 4.2, KREM), (-.93, 7.4, PORC), (-1.02, 7.2, BIALE), (-1.0, 6.4, KORAL), (-.96, 3.4, KORAL)]
    if S.q: O = [(-.62, 1.0, KORAL), (.62, 1.0, KORAL), (1.0, 6.3, BIALE), (1.0, 7.0, (.62, .42, .32, 0.)), (-1.0, 7.0, BIALE), (-1.0, 6.3, KORAL)]
    S.bryla(np.stack([np.column_stack([x, a * w, h + u * (h / 7)]) for a, h, _ in O], 1), np.broadcast_to(np.array([q[2] for q in O], float), (len(x) - 1, len(O), 4)), (KORAL, KORAL))
    if S.q: return
    X, Y = np.meshgrid([-13., -6., 1., 8.], [-3.4, 0, 3.4]); X, Y = X.ravel(), Y.ravel(); m = len(X); L = los(6); q = lambda d, h: np.column_stack([X + d, Y, 0 * X + h]); S.pudla(q(-1.6, 4.2), (1.0, 3.0, 4.2), KORAL); S.pudla(q(0, 4.2), (1.7, 2.4, 3.2), np.array(UBRANIA, float)[L.integers(0, 6, m)]); S.pudla(q(0, 7.5), (1.2, 1.2, 1.5), SKORA)


SKLADY = dict(sztorm=dict(ile=3, wag=8, dl=27.0, przerwa=3.0, k=.5), ryba=dict(ile=4, wag=6, dl=27.0, przerwa=3.0, k=.5), harpun=dict(ile=1, wag=5, dl=22.0, przerwa=3.0, k=.5), lodz=dict(ile=14))
_W = dict(sztorm=(27.0, 27.0, MIOD, BIALE, KREM, False), ryba=(27.0, 27.0, FIO, FIO_S, KREM, True), harpun=(22.0, 27.0, BLEK, BIALE, KREM, False))


def rozstaw():
    W = dict(sztorm=[(*C_SZTORMU, 0, 0, 1, 0)], ryba=[(*C_RYBY, 0, 0, 1, 0)], harpun=[(*C_HARPUNA, 0, 0, 1, 0)], bystrze=[(*C_MUSZLI, 0, 0, 1, 0)]); import kolo_ruch
    for k in ('sztorm', 'ryba', 'harpun'): W[k + '_dziob'], W[k + '_wagon'] = (kolo_ruch.miejsca(k + q, 0.0) for q in ('_dziob', '_wagon'))
    W['lodz_bystrza'] = kolo_ruch.miejsca('lodz_bystrza', 0.0); return W


def czesci():
    from kolo_wyspy import zielen_muszli
    W = dict(sztorm=czesc(sztorm, dict(nazwa='Kolejka „Sztorm”', budzet=60000, jedyny=True, progi=(4500, 10000, 90000))), ryba=czesc(ryba, dict(nazwa='Kolejka „Latająca Ryba”', budzet=30000, jedyny=True, progi=(2800, 9000, 90000))), harpun=czesc(harpun, dict(nazwa='Katapulta „Harpun”', budzet=20000, jedyny=True, progi=(2800, 9000, 90000))), bystrze=czesc(bystrze, dict(nazwa='Kolejka wodna „Bystrze”', budzet=40000, jedyny=True, progi=(3000, 8000, 90000), drzewa=zielen_muszli())))
    r = lambda id: dict(rodzaj='modul', modul='src/game/miastoB/park.js', id=id)
    for k, (dl, sz, b, l, d, pod) in _W.items():
        for q, przod in (('_dziob', True), ('_wagon', False)): W[k + q] = czesc(wagon, dict(nazwa=f'Skład {k}: {"dziób" if przod else "wagon"}', budzet=2000, progi=(700, 1900, 16000), ruch=r(k + q)), dl=dl, sz=sz, przod=przod, bok=b, lin=l, dno=d, pod=pod)
    W['lodz_bystrza'] = czesc(lodz, dict(nazwa='Łódź „Bystrza”', budzet=1000, ruch=r('lodz_bystrza'))); return W
