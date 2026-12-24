# MIASTO ROZRYWKI · bryły parku „Wielka Rafa”: brama i aleja, pawilony-muszle, cztery kolejki, wieża, karuzela, kołyska, sznur kul. Kształty: park.py.
# Układ planu (x, g, h), barwy z kodami powierzchni. Kratownica jest z jasnego drewna, podwieszana fioletowa, katapulta błękitna, wodna turkusowa.
import math
import numpy as np
import uklad as U
import park as K
import bryly_toru as BT
from bryly_toru import *
from siatki import Bryla, PORC, KREM, ZLOTO, GRAFIT, STAL, OKNA, CIEPLE, CIEPLE2, KABINA, BASEN, ZIELEN, okrag

DREWNO, DREWNO2, SOSNA = (.60, .37, .17, 0.), (.42, .245, .105, 0.), (.72, .50, .27, 0.)
FIO, BLEK, MIOD = (.36, .17, .70, 0.), (.05, .33, .60, 0.), (.88, .54, .13, 0.); FIO_S, BLEK_S = (.75, .34, 1.35, .85), (.10, .62, 1.3, .85)
WODA_J = (.10, .62, .66, .61); PIANA = (.86, .92, .93, .61); H0 = K.H_PLACU
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])


def siatka_wysp(krok=14.0):
    """Wierzch wysp dla szybkiego podglądu (w Blenderze robi to grunt miasta z tą samą funkcją brzegu)."""
    b = Bryla(); s = K.S; x, g = np.arange(s[0] - 1000, s[0] + 1000, krok), np.arange(s[1] - 1000, s[1] + 1000, krok); X, G = np.meshgrid(x, g); L = U.park_lad(X, G); H = 14 + np.clip(L, -4, 30) / 30 * 10; i = (L[:-1, :-1] > -6) & (L[1:, 1:] > -6) & (L[:-1, 1:] > -6) & (L[1:, :-1] > -6); V = np.stack([X, G, H], -1); Q = np.stack([V[:-1, :-1][i], V[:-1, 1:][i], V[1:, 1:][i], V[1:, :-1][i]], 1); l = L[:-1, :-1][i]; n = U.szum(X[:-1, :-1][i] / 70, G[:-1, :-1][i] / 70, 3); z = K.zajete(X[:-1, :-1][i], G[:-1, :-1][i], 4)
    c = np.where((l < 22)[:, None], np.array((.80, .69, .50, 0)), np.where(z[:, None], np.array((.56, .51, .42, 0)), np.array((.09, .17, .045, 0)) * (.7 + .8 * n)[:, None] * (1, 1, 1, 0))); b.czworokaty(Q, c); return b


# ═══ Brama, mostki, pawilony ═══
def mostki():
    """Mostek z plaży pod Bramę i dwa mostki nad kanałami po łuku alei: jasny pokład, linia światła na balustradzie, pod spodem żebra."""
    b = Bryla(); W = [(np.array(U.MOST_PARKU[0]), np.array(U.MOST_PARKU[1]), U.MOST_PARKU[2], None)] + [(None, None, 24.0, a) for a in K.MOSTKI]
    for a, c, s, kat in W:
        if kat is None: m = 20; t = np.linspace(0, 1, m); S = a + np.outer(t, c - a)
        else: m = 14; t = np.linspace(0, 1, m); S = np.stack(U.biegun_parku(K.R0, np.linspace(*kat, m)), 1)
        d = np.gradient(S, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); p = np.stack([-d[:, 1], d[:, 0]], 1); w = H0 + .8 + 5.5 * np.sin(PI * t); r = lambda o, h: np.column_stack([S + p * o, w + h]); b.pasmo(r(-s / 2, 0), r(s / 2, 0), KREM, False); b.pasmo(r(-s / 2, 0), r(-s / 2 + 3, -4), PORC, False); b.pasmo(r(s / 2, 0), r(s / 2 - 3, -4), PORC, False)
        for z in (-1, 1): b.pasmo(r(z * s / 2, 0), r(z * s / 2, 1.5), CIEPLE, False); b.pasmo(r(z * s / 2, 1.5), r(z * s / 2 * .97, 2.6), PORC, False)
        for i in range(2, m - 2, 3): b.pudlo(S[i, 0], S[i, 1], 4, 6, s * .55, w[i] - 5, PORC, None, math.atan2(d[i, 1], d[i, 0]))
    return b


def _platek(b, stopa_, kier, wys, szer, wych, skret=0.0, barwa_z=PORC, wew=None, linia=CIEPLE, gr=5.0, n=22, m=9):
    """Płatek muszli: wyrasta z punktu, rozszerza się i wychyla. kier — kierunek wychylenia w planie [rad]; wew — barwa wnętrza (ekran) albo None."""
    t = np.linspace(0, 1, n); v = np.linspace(-1, 1, m); w = szer * np.sin(PI * np.clip(t * .80 + .14, 0, 1)) ** .8 * (1 - .55 * t ** 6); w[-1] *= .25; o = wych * t ** 2.1; h = wys * (t - .06 * t ** 3); d = np.array([math.cos(kier), math.sin(kier)]); S = []
    for k in range(n): a = skret * t[k]; p = np.array([-math.sin(kier + a), math.cos(kier + a)]); cz = .34 * w[k] * v ** 2; S.append(np.column_stack([stopa_[0] + d[0] * (o[k] - cz) + p[0] * v * w[k], stopa_[1] + d[1] * (o[k] - cz) + p[1] * v * w[k], np.full(m, stopa_[2] + h[k]) - .05 * w[k] * v ** 2]))
    S = np.stack(S); N = np.array([d[0], d[1], .15]); Z = S + N * gr * (1 - .6 * t)[:, None, None]
    for A, kol in ((S, wew or MUSZLA), (Z, barwa_z)):
        Q = np.stack([A[:-1, :-1], A[:-1, 1:], A[1:, 1:], A[1:, :-1]], 2).reshape(-1, 4, 3); b.czworokaty(Q, kol if not callable(kol) else kol(t, v))
    for j in (0, -1): b.czworokaty(np.stack([S[:-1, j], S[1:, j], Z[1:, j], Z[:-1, j]], 1), linia); e = S[:, j] + (Z[:, j] - S[:, j]) * .5; b.rura(e, .5 * gr * .5, linia, 4)
    b.czworokaty(np.stack([S[-1, :-1], S[-1, 1:], Z[-1, 1:], Z[-1, :-1]], 1), ZLOTO); b.rura(S[:, m // 2] + N * gr * 1.15, np.linspace(gr * .5, gr * .18, n), ZLOTO, 5); return S


def ekran_atrakcji(t, v):
    """Zastępcza treść ekranu na wnętrzu płatka: spokojne pasy fal w barwach laguny i koralu (treść daje moduł propagandy)."""
    T, V = np.meshgrid((t[1:] + t[:-1]) / 2, (v[1:] + v[:-1]) / 2, indexing='ij'); q = T * 9 + .55 * np.sin(V * 2.2 + T * 3.1); f = .5 + .5 * np.sin(q * 2 * PI); c = np.array((.008, .050, .085)) * (1 - T[..., None] * .4) + np.array((.02, .26, .32)) * (f ** 3)[..., None] * (1 - .55 * T[..., None]); lin = np.clip(1 - np.abs((q % 1) - .25) / .055, 0, 1)[..., None]; c = c * (1 - lin) + np.array((.95, .66, .36)) * lin * (.35 + .65 * np.exp(-T * 2.4)[..., None]); return np.column_stack([c.reshape(-1, 3), np.full(c.size // 3, .81)])


def brama():
    """Brama Fal: dwie połówki muszli różnej wysokości po bokach alei. Ich wnętrza są ekranami z reklamą atrakcji i patrzą na plażę oraz kanał."""
    b = Bryla(); g = K.G_BRAMY
    for z, wys, s in ((-1, 250, 50), (1, 190, 41)):
        x = K.X_BRAMY + z * 68; b.toczona([(54, 4, KREM), (54, H0, PORC), (52, H0 + 2.5, CIEPLE2), (52, H0 + 4, PORC), (30, H0 + 5, KREM)], (x, g, 0), 30, wiek=True); _platek(b, (x, g, H0 + 2), math.radians(90 - z * 47), wys, s, 62, z * .16, PORC, ekran_atrakcji, n=72, m=33)
        for i, (w, q) in enumerate(((.55, 24), (.36, 40))): _platek(b, (x + z * q * .9, g + 14 + 10 * i, H0 + 2), math.radians(90 - z * (62 + 14 * i)), wys * w, s * .62, 44, z * .16, PORC)
    return b


def pawilon():
    """Pawilon-muszla Ø 44 m: siedem żeber, pod dachem jasne wnętrze (bary, kolejki do atrakcji, sklepy)."""
    b = Bryla(); n = 15; m = 9; f = np.linspace(-.12 * PI, 1.12 * PI, n * 2 - 1); r = np.linspace(0, 1, m); zeb = 1 + .07 * (np.arange(len(f)) % 2); S = np.stack([np.stack([22 * q * np.cos(f) * zeb, 24 * q * np.sin(f) * zeb - 6, 5.5 + 11 * (1 - q ** 2.2) + 1.6 * (np.arange(len(f)) % 2) * q], 1) for q in r]); Q = np.stack([S[:-1, :-1], S[:-1, 1:], S[1:, 1:], S[1:, :-1]], 2).reshape(-1, 4, 3); b.czworokaty(Q, PORC); b.czworokaty(Q - (0, 0, 1.0), KABINA); b.czworokaty(np.stack([S[-1, :-1], S[-1, 1:], S[-1, 1:] - (0, 0, 1.0), S[-1, :-1] - (0, 0, 1.0)], 1), CIEPLE)
    b.slup(okrag(15, 20), 0, 5.5, KABINA, KREM); b.slup(okrag(24, 28), -1, .5, KREM, KREM)
    for a in np.linspace(.05, PI - .05, 7): b.rura([(19 * math.cos(a), 21 * math.sin(a) - 6, 0), (20 * math.cos(a), 22 * math.sin(a) - 6, 6)], .5, ZLOTO, 5)
    for i in range(10): a = i * .63; b.toczona([(1.9, 2.4, (KORAL, PORC, BASEN, MIOD)[i % 4]), (.2, 3.4, None)], (30 * math.cos(a), 30 * math.sin(a), 0), 6, wiek=False)
    return b


def miejsca_pawilonow(ile=26):
    L = _r(8); W = []
    for _ in range(4000):
        k, r = L.uniform(-180, 180), K.R0 + L.choice([-62, 62]) + L.normal(0, 14); x, g = map(float, U.biegun_parku(r, k))
        if U.park_lad(x, g) < 40 or bool(K.zajete(np.array([x]), np.array([g]), 26)[0]) or any(math.hypot(x - a, g - c) < 110 for a, c, _ in W): continue
        W.append((x, g, math.radians(k) + (PI if r > K.R0 else 0) + PI / 2))
        if len(W) >= ile: break
    return np.array(W)


# ═══ „Sztorm”: kratownica ═══
def kratownica_sztormu(krok=22.0):
    """Żebra co 22 m: dwie wygięte nogi jak ości, poprzeczki co 26 m, podłużnice i zastrzały. Drewno klejone w dwóch tonach."""
    b = Bryla(); T = K.sztorm(); s = np.arange(0, T.L, krok); P, t, r, u = K.ramka_toru(T, s); r0 = np.column_stack([-t[:, 1], t[:, 0], 0 * s]); r0 /= np.linalg.norm(r0, axis=1, keepdims=True); W = P - u * 9.5; H = W[:, 2] - H0 + 6; ile = 9; e = np.linspace(0, 1, ile); N = {}
    for z in (-1, 1):
        o = 5.0 + H[:, None] * .155 * e[None] ** .72 + 6.5 * np.sin(PI * e)[None] * np.clip(H / 150, 0, 1)[:, None]; S = W[:, None] + r0[:, None] * (z * o)[..., None]; S[..., 2] = W[:, 2, None] - e[None] * H[:, None]; N[z] = S
        for i in range(len(s)):
            if H[i] < 12: continue
            k = 1.45 if i % 2 == 0 else .95; b.rura(S[i], np.linspace(k, k * 1.5, ile), SOSNA if i % 2 == 0 else DREWNO, 4)
            if i % 3 == 0: b.rura(S[i] + r0[i] * z * 1.9, .62, CIEPLE, 4)                                            # nocą kratownica jest kurtyną ze świateł
    for i in range(len(s)):
        m = int(H[i] // 26)
        for q in range(1, m + 1): f = q * 26 / H[i]; A, B = (np.array([np.interp(f, e, N[z][i, :, k]) for k in range(3)]) for z in (-1, 1)); b.rura([A, B], .75, DREWNO, 4); f2 = min(1, (q + 1) * 26 / H[i]); C = np.array([np.interp(f2, e, N[1][i, :, k]) for k in range(3)]); (b.rura([A, C], .55, DREWNO2, 4) if q % 2 and i % 2 == 0 else None)
        j = (i + 1) % len(s)
        for z in (-1, 1):
            for h in np.arange(H0 + 24, min(W[i, 2], W[j, 2]) - 4, 38.0): A, B = (np.array([np.interp((W[k, 2] - h) / H[k], e, N[z][k, :, c]) for c in range(3)]) for k in (i, j)); b.rura([A, B], .6, DREWNO2, 4)
    return b


def _slad(T, s, sklady, dl=120.0): return np.exp(-np.min([(q - s) % T.L for q in sklady], 0) / dl) if len(sklady) else 0 * s


def tor_sztormu(sklady=()):
    b = Bryla(); T = K.sztorm(); s = np.linspace(0, T.L, int(T.L / 7)); belka(b, *K.ramka_toru(T, s), BT.Wym(.46, KORAL, SOSNA, CIEPLE, stepka=SOSNA), smuga=_slad(T, s, sklady)); return b


# ═══ „Latająca Ryba”: podwieszana ═══
def tor_ryby(sklady=()):
    b = Bryla(); T = K.ryba(); s = np.linspace(0, T.L, int(T.L / 6)); belka(b, *K.ramka_toru(T, s), BT.Wym(.50, FIO, FIO, FIO_S, pod=True, stepka=PORC, slad=(.9, .35, 1.0)), smuga=_slad(T, s, sklady))
    import kolejka as F
    D = F.ramka(np.arange(F.s_zn('lej') - 200, F.s_zn('petla1') + 900, 24.0))[0]
    for q in np.arange(60, T.L, 178.0):                                                       # haki jak wędziska: stopa obok toru, czubek zagina się nad belkę; rzadko, żeby laguna została wolna
        P1, t1, r1, u1 = K.ramka_toru(T, q); z0 = np.array([-t1[1], t1[0], 0]); z0 /= np.linalg.norm(z0) + 1e-9; A = P1 + u1 * 18.0
        for zn in ((1, -1) if int(q / 178) % 2 else (-1, 1)):
            B = P1 + z0 * zn * (30 + .10 * P1[2]); wolny = np.hypot(D[:, 0] - B[0], D[:, 1] - B[1])[D[:, 2] < P1[2] + 90].min(initial=1e9) > 62 and not U.w_leju(B[0], B[1], 26)
            if wolny: break
        if not wolny: continue
        w = P1[2] + 34; C = np.array([B[0], B[1], w]); S_ = np.vstack([BT._bezier((B[0], B[1], 12.), (B[0] - z0[0] * zn * 6, B[1] - z0[1] * zn * 6, w * .72), C, 12), BT._bezier(C, C + (0, 0, 16) - z0 * zn * 10, A, 9)[1:]]); rr = np.linspace(4.4 + P1[2] / 95, 2.0, len(S_)); b.rura(S_, rr, PORC, 9); o = z0 * zn; b.rura(S_[1:-1] + o * rr[1:-1, None], .8, FIO_S, 4); stopa(b, B[0], B[1], 14 if U.park_lad(B[0], B[1]) < 0 else H0, 4.4 + P1[2] / 95, U.park_lad(B[0], B[1]) < 0)
    # przystań na wyspie zachodniej: płat dachu nad peronem
    P1, t1, _, _ = K.ramka_toru(T, 70.0); d = np.array([t1[0], t1[1], 0]); d /= np.linalg.norm(d); p = np.array([-d[1], d[0], 0]); fu, fv = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(-1, 1, 9), indexing='ij'); D1 = np.array([P1[0], P1[1], 0]) + fu[..., None] * 92 * d + (fv * (30 - 8 * fu * fu))[..., None] * p; D1[..., 2] = P1[2] + 20 + 12 * (1 - fu * fu) * (1 - .6 * fv * fv); q = np.stack([D1[:-1, :-1], D1[1:, :-1], D1[1:, 1:], D1[:-1, 1:]], 2).reshape(-1, 4, 3); b.czworokaty(q, PORC); b.czworokaty(q - (0, 0, 2), CIEPLE2); b.rura(D1[:, 0], 1.1, CIEPLE, 5); b.rura(D1[:, -1], 1.1, CIEPLE, 5); b.pudlo(P1[0], P1[1], 12, 176, 46, P1[2] - 42, PORC, KREM, math.atan2(d[1], d[0]))
    return b


# ═══ „Harpun”: katapulta ═══
def tor_harpuna():
    """Prosta na wyspie, łuk i pionowa szyna między trzema smukłymi żebrami, które schodzą się w ostrze."""
    b = Bryla(); M = K.harpun(); s, P, T, R, U_ = (M[k] for k in ('s', 'P', 'T', 'R', 'U')); m = slice(None, None, 4); belka(b, P[m], T[m], R[m], U_[m], BT.Wym(.5, BLEK, BLEK, BLEK_S, stepka=PORC), (s < M['prosta'][1])[m], sierp=(16 * np.sin(PI * np.clip((s - M['prosta'][1] + 60) / 640, 0, 1)) ** .8)[m]); d = M['kier']; top = P[-1]; os_ = np.array([top[0], top[1], 0]) + d * 13; wys = top[2] + 74; u = np.linspace(0, 1, 34)
    for k in range(3):
        a = 2 * PI * k / 3 + u * 1.5 + math.atan2(d[1], d[0]) + PI / 3; r = 52 * (1 - u) ** 2.1 + 15 * (1 - u) ** .5; S = np.stack([os_[0] + r * np.cos(a), os_[1] + r * np.sin(a), 12 + (wys - 12) * u], 1); rr = 7.5 - 6.0 * u ** .8; b.rura(S, rr, PORC, 10); b.rura(S + np.stack([np.cos(a), np.sin(a), 0 * a], 1) * rr[:, None], 1.3, BLEK_S if k else CIEPLE, 4); stopa(b, S[0, 0], S[0, 1], 14, 7.5, True)
    for z in np.arange(120, wys - 90, 78.0): u_ = (z - 12) / (wys - 12); a = 2 * PI * np.arange(4) / 3 + u_ * 1.5 + math.atan2(d[1], d[0]) + PI / 3; r = 52 * (1 - u_) ** 2.1 + 15 * (1 - u_) ** .5; b.rura(np.stack([os_[0] + r * np.cos(a), os_[1] + r * np.sin(a), 0 * a + z], 1), 1.7, ZLOTO, 6)
    b.toczona([(2.2, 0, ZLOTO), (.2, 46, None)], (os_[0], os_[1], wys - 2), 8, wiek=False)
    for i in range(0, int(.44 * len(P)), 42):
        A = P[i] - U_[i] * 17; h = H0 if U.park_lad(A[0], A[1]) > 0 else 12
        if A[2] - h > 3: b.rura([A, (A[0], A[1], h)], [2.6, 4.2], PORC, 8)
    return b


# ═══ „Bystrze”: wodna ═══
def bystrze():
    """Koncha: trzy zwoje tarasu z rynną turkusowej wody, ściany żebrowane jak muszla, na czubku źródło."""
    b = Bryla(); B = K.bystrze(); a, c = K.MUSZLA_B; P, T, s = B['P'], B['T'], B['s']; R = np.stack([P[:, 0] - a, P[:, 1] - c, 0 * s], 1); R /= np.linalg.norm(R, axis=1, keepdims=True); zw = s < s[-1] - B['zjazd'] - 34; k = np.nonzero(zw)[0]; Q, N, h = P[k], R[k], P[k, 2]; r = np.hypot(Q[:, 0] - a, Q[:, 1] - c); W = lambda o, z: np.column_stack([a + N[:, 0] * (r + o), c + N[:, 1] * (r + o), h + z])
    for (o0, z0), (o1, z1), kol in (((-13, 0), (13, 0), WODA_J), ((-13, 0), (-15, 5), PORC), ((13, 0), (14, 6), PORC), ((14, 6), (18, 6.4), PORC), ((18, 6.4), (19, 2), CIEPLE), ((19, 2), (15, -6), MUSZLA), ((-15, 5), (-26, 6), ZIELEN)): b.pasmo(W(o0, z0), W(o1, z1), kol, False)
    # Ściana zwoju schodzi do zwoju niżej: żebra co 9 m, w cieniu pod okapem okna sal.
    f = np.unwrap(np.arctan2(N[:, 1], N[:, 0])); n1 = int(np.searchsorted(f - f[0], 2 * PI)); dol = np.full(len(k), H0); rr = np.full(len(k), 0.0); j = np.arange(len(k)) + n1; m = j < len(k); jj = np.interp(f + 2 * PI, f, np.arange(len(k)), right=-1); ok = jj >= 0; dol[ok] = np.interp(jj[ok], np.arange(len(k)), h) + 5; rr[ok] = np.interp(jj[ok], np.arange(len(k)), r) - 24; rr[~ok] = r[~ok] + 6; A = W(15, -6); D = np.column_stack([a + N[:, 0] * rr, c + N[:, 1] * rr, dol]); M1 = A * .60 + D * .40 + N * 13; zb = np.where(np.arange(len(k)) % 7 < 3, 5.5, 0.0)[:, None]; M1 = M1 + N * zb; A1 = A * .86 + D * .14 + N * zb * .7; w = np.arange(len(k) - 1); b.pasmo(A, A1, OKNA, False); kz = np.where((w % 7 < 3)[:, None], np.array(PORC), np.array((.60, .50, .42, 0))); b.pasmo(A1, M1, kz, False); b.pasmo(M1, D + N * zb * .5, kz, False)
    # Czubek konchy: coraz mniejsze zwoje, każdy pękaty, ze spiralną linią światła i mosiężnym kolcem.
    z0, r0, pr = 204.0, 60.0, []
    for i in range(6): r1 = r0 * .70; w_ = r0 * .62; pr += [(r0 * .90, z0, PORC), (r0 * 1.04, z0 + w_ * .30, MUSZLA if i % 2 else PORC), (r0 * .98, z0 + w_ * .62, PORC), (r1 * 1.02, z0 + w_ * .96, CIEPLE if i < 4 else ZLOTO)]; z0 += w_; r0 = r1
    b.toczona(pr + [(r0 * .7, z0 + 4, ZLOTO), (.6, z0 + 34, None)], (a, c, 0), 30, wiek=False)
    # Zjazd do zatoki: rynna na smukłych nogach i bryzg.
    k = np.nonzero(~zw)[0]; Q = P[k]; t = np.array([T[k[0]][0], T[k[0]][1], 0]); t /= np.linalg.norm(t); p = np.array([-t[1], t[0], 0])
    for o0, z0, o1, z1, kol in ((-14, 0, 14, 0, WODA_J), (-14, 0, -16, 7, PORC), (14, 0, 16, 7, PORC), (-16, 7, -20, 7, PORC), (16, 7, 20, 7, PORC), (-20, 7, -19, -4, CIEPLE), (20, 7, 19, -4, CIEPLE), (-19, -4, 19, -4, MUSZLA)): b.pasmo(Q + p * o0 + (0, 0, z0), Q + p * o1 + (0, 0, z1), kol, False)
    for i in range(8, len(k), 14):
        if Q[i, 2] > 34: [b.rura([Q[i] + p * e * 13 - (0, 0, 4), (*(Q[i] + p * e * 17)[:2], 12)], [2.2, 4.0], PORC, 8) for e in (-1, 1)]
    e = Q[-1]                                                                          # piana na wodzie; kłęby bryzgu dokłada scena
    for i, (r, d) in enumerate(((64, 0), (48, -60), (34, -104))): b.toczona([(r, 14.4, PIANA), (r * .5, 15.4, PIANA), (1, 15.8, None)], tuple(e + t * d + (0, 0, -e[2])), 16, wiek=False)
    return b


def sklady_parku(t=12.0, ludzie=False):
    """Składy czterech kolejek w chwili t. → (Bryla, położenia do smug)"""
    b = Bryla(); poz = {}
    for n, T, ile, wag, bar, pod in (('sztorm', K.sztorm(), 3, 8, (MIOD, BIALE, KREM), False), ('ryba', K.ryba(), 4, 6, (FIO, FIO_S, KREM), True)):
        for i in range(ile): u = (t + i * T.czas / ile) % T.czas; s = float(np.interp(u, np.append(T.t, T.czas), np.append(T.s, T.L))); poz.setdefault(n, []).append(s); sklad(b, lambda q, T=T: K.ramka_toru(T, q), s, wag, 27.0, 3.0, 27.0, .5, ludzie, bar, pod)
    M = K.harpun(); u = (t + 5.4) % M['t'][-1]; s = float(np.interp(u, M['t'], M['droga'])); poz['harpun'] = s
    def r(q): j = np.clip(q / M['s'][-1] * (len(M['s']) - 1), 0, len(M['s']) - 1.001); i = int(j); f = j - i; return tuple(M[k][i] * (1 - f) + M[k][i + 1] * f for k in ('P', 'T', 'R', 'U'))
    sklad(b, r, s, 5, 22.0, 3.0, 27.0, .5, ludzie, (BLEK, BIALE, KREM)); B = K.bystrze(); tt = np.concatenate([[0], np.cumsum(np.diff(B['s']) / np.maximum(B['v'][1:], 2))])
    for i in range(14):                                                                          # łodzie „Bystrza”: jedna zawsze na zjeździe
        q = float(np.interp((t + i * tt[-1] / 14) % tt[-1], tt, B['s'])); j = int(q / B['s'][-1] * (len(B['s']) - 1)); P, T = B['P'][j], B['T'][j]; R = np.array([-T[1], T[0], 0]); R /= np.linalg.norm(R); U_ = np.cross(T, R); U_ = U_ * np.sign(U_[2]); o = np.array([(-20, -7), (12, -8), (23, 0), (12, 8), (-20, 7)]); A, C = (P + np.outer(o[:, 0] * k, T) + np.outer(o[:, 1] * k, R) + U_ * h for k, h in ((.85, 1.0), (1.0, 6.5))); b.pasmo(A, C, KORAL); b.denko(C - U_ * 1.2, KREM); b.pasmo(C, C + U_ * 1.0, BIALE)
    return b, poz


# ═══ Wieża, karuzela, kołyska, talerze, sznur kul ═══
def liliowiec(t=52.0):
    """Wieża swobodnego spadku: trzy skręcone żebra, u góry korona dziesięciu płatków, z której wypada pierścień ze 140 osobami."""
    b = Bryla(); L = K.LILIOWIEC; x, g, H = L['x'], L['g'], L['h']; h = np.linspace(H0, H - 60, 70); q = (h - H0) / (H - 60 - H0)
    for i in range(3): f = i * 2 * PI / 3 + q * 2.4; r = 24 + 26 * (1 - q) ** 3; b.rura(np.stack([x + r * np.cos(f), g + r * np.sin(f), h], 1), 6.2 - 2.4 * q, PORC, 8); b.rura(np.stack([x + (r + 5) * np.cos(f), g + (r + 5) * np.sin(f), h], 1), 1.5, CIEPLE, 4)
    b.rura(np.stack([0 * h + x, 0 * h + g, h], 1), 8.5, GRAFIT, 10)
    for z in np.arange(H0 + 40, H - 90, 46.0): u = (z - H0) / (H - 60 - H0); f = np.arange(4) * 2 * PI / 3 + u * 2.4; r = 24 + 26 * (1 - u) ** 3; b.rura(np.stack([x + r * np.cos(f), g + r * np.sin(f), 0 * f + z], 1), 1.7, ZLOTO, 5)
    for k, (ile, wys, wych, sz, d) in enumerate(((10, 150, 104, 30, 0), (10, 112, 60, 22, .314))):
        for i in range(ile): f = i * 2 * PI / ile + d; _platek(b, (x + 22 * math.cos(f), g + 22 * math.sin(f), H - 128 + 14 * k), f, wys, sz, wych, 0, PORC, (.62, .30, .20, 0) if k else MUSZLA, KORAL_S if k else CIEPLE, 3.2, 14, 5)
    b.toczona([(30, H - 150, PORC), (40, H - 128, KABINA), (40, H - 112, ZLOTO), (24, H - 96, None)], (x, g, 0), 30, wiek=False); b.toczona([(13, H - 60, KABINA), (8, H - 20, KABINA), (3, H + 26, ZLOTO), (.5, H + 60, None)], (x, g, 0), 14, wiek=False)
    p = float(K.liliowiec_h(t)); r = L['pierscien']; b.toczona([(r - 9, p - 5, GRAFIT), (r + 8, p - 5, PORC), (r + 12, p - 1, KORAL_S), (r + 12, p + 2, PORC), (r + 5, p + 2.5, KORAL), (r + 4, p + 8, PORC), (r - 6, p + 9, PORC), (r - 9, p + 2, GRAFIT), (r - 9, p - 5, None)], (x, g, 0), 56, wiek=False)
    for i in range(70): f = i * 2 * PI / 70; b.pudlo(x + (r + 8.5) * math.cos(f), g + (r + 8.5) * math.sin(f), p + 2.4, 1.3, 1.5, 1.4, UBRANIA[i % 6], SKORA, f)
    b.toczona([(60, H0, KREM), (60, H0 + 6, PORC), (57, H0 + 8, CIEPLE), (56, H0 + 9, BASEN), (30, H0 + 9, None)], (x, g, 0), 48, wiek=False); return b


def ukwial(t=0.0):
    """Łańcuchowa karuzela: korona jak ukwiał, 72 muszelki na linach, w biegu rozchylają się do Ø 388 m."""
    b = Bryla(); Q = K.UKWIAL; x, g, H = Q['x'], Q['g'], Q['h']; a = K.ukwial_kat(); f0 = Q['omega'] * t; b.toczona([(40, H0, PORC), (22, H0 + 16, PORC), (11, H0 + 70, PORC), (9, H - 40, CIEPLE), (9.5, H - 34, PORC), (20, H - 14, PORC), (62, H, PORC), (66, H + 3, CIEPLE), (66, H + 7, PORC), (50, H + 14, KORAL), (24, H + 30, PORC), (6, H + 52, ZLOTO), (1, H + 78, None)], (x, g, 0), 36, wiek=False)
    for i in range(12): f = i * 2 * PI / 12 + f0; b.rura([(x + 12 * math.cos(f), g + 12 * math.sin(f), H - 30), (x + 40 * math.cos(f), g + 40 * math.sin(f), H - 9), (x + 62 * math.cos(f), g + 62 * math.sin(f), H + 1)], [1.4, 1.2, .9], ZLOTO, 5)
    for i in range(6): f = i * PI / 3; b.rura([(x + 23 * math.cos(f), g + 23 * math.sin(f), H0 + 16), (x + 12 * math.cos(f), g + 12 * math.sin(f), H0 + 72), (x + 10 * math.cos(f), g + 10 * math.sin(f), H - 42)], 1.0, CIEPLE, 4)
    for i in range(24): f = i * PI / 12 + f0; b.rura([(x + 22 * math.cos(f), g + 22 * math.sin(f), H - 11), (x + 60 * math.cos(f), g + 60 * math.sin(f), H - .5)], .55, KORAL_S if i % 2 else CIEPLE, 4)                    # spód korony: promienie światła
    for i in range(72): f = i * 2 * PI / 72 + f0; r1 = Q['promien'] - (i % 2) * 9; d = Q['lancuch'] * (1 - .22 * (i % 2)); A = np.array([x + r1 * math.cos(f), g + r1 * math.sin(f), H + 1]); s = np.array([math.cos(f) * math.sin(a), math.sin(f) * math.sin(a), -math.cos(a)]); B = A + s * d; b.rura([A, B], .38, PORC, 3); b.toczona([(.4, 3.0, PORC), (4.4, -1.2, (KORAL, PORC, MIOD)[i % 3]), (4.6, -2.0, BIALE), (3.0, -4.0, KREM), (.2, -4.4, None)], tuple(B), 9, wiek=False)
    return b


def kolyska(t=6.0):
    """„Kołyska”: łupina 230 m długości na wahadle 232 m, 360 osób w rzędach twarzą do siebie. Dwie pary wygiętych nóg."""
    b = Bryla(); Q = K.KOLYSKA; x, g, h = Q['x'], Q['g'], Q['os']; k = math.radians(Q['kurs']); d, p = np.array([math.cos(k), math.sin(k), 0]), np.array([-math.sin(k), math.cos(k), 0]); C = np.array([x, g, h]); a = float(K.kolyska_kat(t)[0])
    for z in (-1, 1):
        for y in (-1, 1): e = np.linspace(0, 1, 15); S = C + np.outer(e * 0 + 34 * z, p) * 1 + np.outer(y * 118 * e ** 1.5, d) + np.outer(z * 10 * e, p); S[:, 2] = h - e * (h - H0); b.rura(S, 4.2 + 3.2 * e, PORC, 9); b.rura(S + p * z * (4.4 + 3.2 * e)[:, None], 1.0, KORAL_S, 4); b.toczona([(13, H0 - 8, KREM), (13, H0 + 3, PORC), (12, H0 + 5, CIEPLE), (7.5, H0 + 12, None)], (S[-1][0], S[-1][1], 0), 16, wiek=False)
        b.toczona([(0.1, -4, ZLOTO), (9, -4, ZLOTO), (9, 4, ZLOTO), (.1, 4, None)], tuple(C + p * z * 34 - (0, 0, 0)), 14, wiek=False)
    b.rura([C - p * 40, C + p * 40], 6, ZLOTO, 10); w = lambda f, r, y: C + d * r * math.sin(f) - np.array([0, 0, 1.]) * r * math.cos(f) + p * y; R = Q['promien']; hw = Q['dl'] / 2 / R; F_ = np.linspace(a - hw, a + hw, 29); u = np.linspace(-1, 1, 29); sz = 17 * np.sqrt(np.clip(1 - np.abs(u) ** 3.2, .015, 1)); wz = 20 * np.abs(u) ** 2.4
    pr = [(0, R + 8), (.55, R + 6), (.92, R), (1.0, R - 6), (.96, R - 8), (.88, R - 7.5), (.84, R - 1), (0, R)]
    for z in (-1, 1):
        for i, ((y0, r0), (y1, r1)) in enumerate(zip(pr, pr[1:])): A, B = (np.stack([w(f, r - v * (.0 if r > R - 2 else .55), z * y * s) for f, s, v in zip(F_, sz, wz)]) for y, r in ((y0, r0), (y1, r1))); b.pasmo(A, B, (PORC, PORC, KORAL, BIALE, PORC, KREM, KREM)[i], False)
        for f in (a - hw * .62, a + hw * .62): b.rura([C + p * z * 20, w(f, R - 7, z * 13)], 1.6, PORC, 6)
        for f in np.linspace(a - hw * .8, a + hw * .8, 34): q = w(f, R - 3.2, z * 7); e = w(f, R - 4.6, z * 7); b.rura([q, e], 1.0, UBRANIA[int(abs(f) * 90) % 6], 4)
    return b


def perly(t=0.0):
    """Talerze z dziewięcioma wirującymi muszlami i perłą pośrodku: łagodna atrakcja dla dzieci."""
    b = Bryla()
    for j, (x, g, r) in enumerate(K.PERLY):
        b.toczona([(r + 8, H0 - 2, KREM), (r + 8, H0 + 3, PORC), (r + 5, H0 + 4, CIEPLE), (r + 4, H0 + 4.4, (.045, .30, .33, 0)), (r * .30, H0 + 6, PORC), (r * .28, H0 + 9, None)], (x, g, 0), 48, wiek=False); b.toczona([(r * .22 * math.sin(e), H0 + 9 + r * .22 * (1 - math.cos(e)), (.95, .82, .68, .61)) for e in np.linspace(.05, PI - .05, 9)], (x, g, 0), 20, wiek=False)
        for i in range(9): f = i * 2 * PI / 9 + t * .25 * (-1) ** j; c = (x + r * .68 * math.cos(f), g + r * .68 * math.sin(f), H0 + 5); b.toczona([(r * .05, 0, PORC), (r * .16, 1.5, (KORAL, PORC, MIOD)[i % 3]), (r * .185, 6, BIALE), (r * .18, 6.6, KREM), (r * .13, 3, KREM)], c, 12); _platek(b, (c[0] + r * .12 * math.cos(f), c[1] + r * .12 * math.sin(f), c[2] + 4), f, r * .30, r * .15, r * .05, 0, (KORAL, PORC, MIOD)[i % 3], None, CIEPLE2, 1.0, 7, 5)
    return b


def sznur():
    """„Sznur Pereł”: siedem szklanych kul widokowych na wygiętym maszcie; nocą łuk świateł nad wejściem do parku."""
    b = Bryla(); Q = K.SZNUR; u = np.linspace(0, 1, 40); S = K.sznur_punkt(u); b.rura(S, 8.5 - 6.2 * u ** .8, PORC, 12); stopa(b, S[0, 0], S[0, 1], 14, 15, True); x, g = S[0, :2]; b.toczona([(58, 8, PORC), (58, 17, TURKUS), (55, 19, KREM), (10, 21, None)], (x, g, 0), 40, wiek=False)
    for i in range(Q['kul']):
        f = .24 + .76 * i / (Q['kul'] - 1); p = K.sznur_punkt(f); r = 33 - 2.6 * i; e = np.linspace(-PI / 2, PI / 2, 15); pasy = [PORC, PORC, KABINA, OKNA, KABINA, KABINA, OKNA, OKNA, KABINA, KABINA, OKNA, KABINA, PORC, ZLOTO, ZLOTO]; b.toczona([(max(r * math.cos(q), .3), r * math.sin(q), pasy[j]) for j, q in enumerate(e)], tuple(p), 26, wiek=False); f_ = np.linspace(0, 2 * PI, 33); b.rura(np.stack([p[0] + (r + 3) * np.cos(f_), p[1] + (r + 3) * np.sin(f_), 0 * f_ + p[2]], 1), 1.5, CIEPLE, 5)
    a = np.array(U.biegun_parku(K.R0 + 150, -79.0)); d = np.array([x, g]) - a; l = np.linalg.norm(d); d /= l; p_ = np.array([-d[1], d[0]]); A = np.stack([a - d * 20 + p_ * z * 9 for z in (-1, 1)]); C = np.stack([a + d * (l - 50) + p_ * z * 9 for z in (-1, 1)]); b.czworokaty([[(*A[0], 21), (*C[0], 21), (*C[1], 21), (*A[1], 21)]], KREM); [b.czworokaty([[(*A[z], 21), (*C[z], 21), (*C[z], 22.4), (*A[z], 22.4)]], CIEPLE) for z in (0, 1)]; return b


def nieruchome(): return [('mostki', mostki()), ('Brama Fal', brama()), ('Sztorm, żebra', kratownica_sztormu()), ('Harpun', tor_harpuna()), ('Bystrze', bystrze()), ('Sznur Pereł', sznur())]
def ruchome(t=12.0, ludzie=False):
    S, poz = sklady_parku(t, ludzie); return [('składy', S), ('Sztorm, tor', tor_sztormu(poz['sztorm'])), ('Latająca Ryba', tor_ryby(poz['ryba'])), ('Liliowiec', liliowiec(t + 40)), ('Ukwiał', ukwial(t)), ('Kołyska', kolyska(t)), ('Perły', perly(t))]
def wszystko(t=12.0, ludzie=False, podglad=False): return ([('wyspy', siatka_wysp())] if podglad else []) + nieruchome() + ruchome(t, ludzie)
