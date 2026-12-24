# MIASTO ROZRYWKI · bryły toru: belka z szynami i sierpem, maszty jak żebro liścia, składy ze smugą światła. Działa w Blenderze i na atrapach (miasto_numpy).
# Układ planu (x, g, h); barwa = (r, g, b, kod powierzchni). Ten sam zestaw obsługuje wielką kolejkę i kolejki parku: różni je tylko `Wym`.
import math
import numpy as np
from siatki import Bryla, PORC, KREM, ZLOTO, MOSIADZ, GRAFIT, OKNA, CIEPLE, CIEPLE2, CYJAN2, BETON, barwa

PI = math.pi
MUSZLA = (.69, .645, .57, 0.); KORAL = (.86, .135, .075, 0.); KORAL_S = (1.0, .20, .11, .81); BIALE = (1.0, .86, .66, .85); TURKUS = (.05, .68, .78, .85); CIEMNE = (.030, .034, .040, 0.); STEPKA = (.035, .42, .50, .85)
UBRANIA = ((.72, .70, .66, 0), (.62, .13, .065, 0), (.045, .30, .33, 0), (.66, .40, .10, 0), (.05, .08, .16, 0), (.60, .32, .34, 0)); SKORA = (.52, .33, .22, 0.)


class Wym:
    """Wymiary i barwy belki; `k` — skala względem wielkiej kolejki (1 = belka 30 m), `pod` — wagony wiszą pod szyną."""
    def __init__(self, k=1.0, barwa_szyn=ZLOTO, grzbiet=PORC, linia=CIEPLE, pod=False, stepka=STEPKA, slad=(1.0, .36, .14)): self.k, self.szyny, self.grzbiet, self.linia, self.pod, self.stepka, self.slad = k, barwa_szyn, grzbiet, linia, pod, stepka, slad


def _pas(b, P, R, U, a, c, kol, m=None):
    """Ściana wzdłuż toru między punktami przekroju a i c = (w bok, w górę); współrzędne mogą być tablicami na próbkę."""
    e = lambda q: np.broadcast_to(np.asarray(q, float), (len(P),))[:, None]; A, C = P + R * e(a[0]) + U * e(a[1]), P + R * e(c[0]) + U * e(c[1]); Q = np.stack([A[:-1], A[1:], C[1:], C[:-1]], 1); kol = np.asarray(kol, float)
    if m is not None: Q = Q[m]; kol = kol[m] if kol.ndim == 2 else kol
    b.czworokaty(Q, kol)


def belka(b, P, T, R, U, wym=None, naped=None, krok_zeber=24.0, zebra=True, smuga=None, sierp=None):
    """Belka po próbkach toru (co 10–20 m): skrzynia z ciepłą linią na kantach i turkusową na stępce, dwie szyny na żebrach.
    naped — bool na próbkę, tam kanty świecą turkusem; smuga — jasność śladu za składem (0 … 1); sierp — o ile metrów stępka schodzi głębiej (łuk, który niesie się sam)."""
    w = wym or Wym(); k = w.k; z = -1.0 if w.pod else 1.0; n = len(P) - 1; g = np.zeros(n + 1) if sierp is None else np.asarray(sierp, float); sz = 2.4 * k + .035 * g; pr = [(-4 * k, -18.5 * k * z), (4 * k, -18.5 * k * z), (7.6 * k, -21.5 * k * z), (7.75 * k, -22.3 * k * z), (7.75 * k, -26.2 * k * z), (7.6 * k, -27 * k * z), (5.2 * k, -32 * k * z), (sz, (-35.0 * k - g) * z), (-sz, (-35.0 * k - g) * z), (-5.2 * k, -32 * k * z), (-7.6 * k, -27 * k * z), (-7.75 * k, -26.2 * k * z), (-7.75 * k, -22.3 * k * z), (-7.6 * k, -21.5 * k * z), (-4 * k, -18.5 * k * z)]
    l = np.tile(np.asarray(w.linia, float), (n, 1)); l[:, :3] *= .60
    if naped is not None: l[naped[:-1]] = TURKUS
    if smuga is not None: q = smuga[:-1, None]; l[:, :3] = l[:, :3] * (1 + 1.2 * q) + np.array(w.slad) * q * 1.5
    for i, (a, c) in enumerate(zip(pr, pr[1:])): _pas(b, P, R, U, a, c, l if i in (3, 11) else MOSIADZ if i in (2, 4, 10, 12) else w.stepka if i == 7 else np.asarray(w.grzbiet if i in (0, 1, 13) else MUSZLA, float))
    f = np.linspace(0, 2 * PI, 9)[:-1]
    for s in (-1, 1):
        o = [(s * 13 * k + 2.0 * k * math.cos(q), z * -12.5 * k + 2.0 * k * math.sin(q)) for q in f]; kol = np.tile(np.asarray(w.szyny, float), (n, 1))
        if smuga is not None: q = smuga[:-1]; m = q > .06; kol[m] = np.column_stack([np.array(w.slad) * (.3 + 2.6 * q[m, None]), np.full(m.sum(), .81)])      # za składem szyny żarzą się i gasną
        for a, c in zip(o, o[1:] + o[:1]): _pas(b, P, R, U, a, c, kol)
    if smuga is not None:                                                                       # ślad: między szynami zostaje gasnąca wstęga światła, szeroka na tyle, żeby było ją widać z kanału
        q = smuga[:-1]; m = q > .05
        if m.any(): kol = np.zeros((n, 4)); kol[:, :3] = np.array(w.slad) * (3.2 * q ** 1.5)[:, None]; kol[:, 3] = .81; h = z * -12.0 * k; _pas(b, P, R, U, (-9.5 * k, h), (9.5 * k, h), kol, m); _pas(b, P, R, U, (9.5 * k, h - .5 * k), (-9.5 * k, h - .5 * k), kol, m)
    if not zebra: return
    d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); wez = lambda s: tuple(np.stack([np.interp(s, d, q[:, j]) for j in range(3)], 1) for q in (P, T, R, U))
    s = np.arange(krok_zeber * k / 2, d[-1], krok_zeber * k); C, t, r, u = wez(s)
    for q in (-1, 1):
        rog = [C + r * (q * x * k) + u * (y * k * z) + t * (e * k) for x, y, e in ((4.5, -19.5, -4.6), (4.5, -19.5, 4.6), (12.6, -13.6, 2.4), (12.6, -13.6, -2.4), (6.0, -25.0, -3.4), (6.0, -25.0, 3.4), (12.6, -15.6, 2.0), (12.6, -15.6, -2.0))]
        for i in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 3, 7, 4), (1, 2, 6, 5)): b.czworokaty(np.stack([rog[j] for j in i], 1), w.grzbiet)
    s = np.arange(60 * k, d[-1], 120 * k); C, t, r, u = wez(s); gg = np.interp(s, d, g); sz = 2.4 * k + .035 * gg               # mosiężne łączenia co 120 m
    ob = [(-7.9 * k + 0 * s, -21.2 * k * z + 0 * s), (-7.9 * k + 0 * s, -27.2 * k * z + 0 * s), (-5.6 * k + 0 * s, -32.2 * k * z + 0 * s), (-sz - .4 * k, (-34.6 * k - gg) * z), (sz + .4 * k, (-34.6 * k - gg) * z), (5.6 * k + 0 * s, -32.2 * k * z + 0 * s), (7.9 * k + 0 * s, -27.2 * k * z + 0 * s), (7.9 * k + 0 * s, -21.2 * k * z + 0 * s)]
    for (x0, y0), (x1, y1) in zip(ob, ob[1:]): b.czworokaty(np.stack([C + r * a[:, None] + u * c[:, None] + t * e * k for a, c, e in ((x0, y0, -1.6), (x0, y0, 1.6), (x1, y1, 1.6), (x1, y1, -1.6))], 1), MOSIADZ)


def rura(b, S, r, c, n=8): b.rura(np.asarray(S, float), r, c, n)
def _bezier(a, b, c, n=16): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.asarray(a, float) + 2 * t * (1 - t) * np.asarray(b, float) + t * t * np.asarray(c, float)


def stopa(b, x, g, h, r, woda=True):
    """Stopa masztu jak kielich morskiej lilii: na wodzie keson z turkusowym pierścieniem, na lądzie cokół z ciepłą linią."""
    b.toczona([(r * 2.5, h - 12, BETON), (r * 2.5, h + 3, PORC), (r * 2.4, h + 5, TURKUS if woda else CIEPLE), (r * 2.4, h + 7.5, PORC), (r * 1.6, h + 13, PORC), (r * 1.15, h + 28, PORC), (r * 1.0, h + 46, None)], (x, g, 0), 22, wiek=False)


def maszt(b, gl, gora, bok, st, r0, woda=True, k=1.0, swiatlo=True):
    """Jeden maszt: od stopy `st` wygina się jak żebro liścia i widełkami chwyta stępkę w punkcie `gl`. gora, bok — rama belki."""
    gl, st, gora, bok = (np.asarray(q, float) for q in (gl, st, gora, bok)); d = max(gl[2] - st[2], 1); sr = np.array([*(st[:2] + (gl[:2] - st[:2]) * .10), st[2] + d * .62]); szyja = gl - gora * (20 * k + .03 * d); S = np.vstack([_bezier(st, sr, szyja, 18), gl[None]]); rr = np.concatenate([np.linspace(r0, max(4.6 * k, r0 * .42), 18), [3.8 * k]]); b.rura(S, rr, PORC, 12)
    b.rura(S[13:16], rr[13:16] + .8 * k, ZLOTO, 12); stopa(b, *st, r0, woda)
    if swiatlo and d > 160: o = np.array([st[0] - gl[0], st[1] - gl[1], 0]); o = o / np.linalg.norm(o) if np.linalg.norm(o) > 1 else np.array([1., 0, 0]); b.rura(S[1:14] + o * rr[1:14, None], 1.1 * k + r0 * .05, CIEPLE2, 4)      # linia światła po zewnętrznej krawędzi: nocą maszt czyta się z kanału
    for z in (-1, 1): b.rura(np.array([gl - gora * 13 * k, gl - gora * 4 * k + z * 9 * k * bok, gl + gora * 9 * k + z * 8.4 * k * bok]), [4.0 * k, 3.2 * k, 2.4 * k], PORC, 7)


KORAL_C, WNETRZE, PODLOGA = (.70, .060, .030, 0.), (.30, .040, .028, 0.), (.052, .047, .050, 0.); ZAR = (2.6, .30, .13, .81)
def _wagon(b, C, t, r, u, dl, sz, przod, tyl, ludzie, k, barwy):
    """Jeden wagon: krótka łódź bez dachu, burta z pasem ciemnego szkła i żarzącą się linią, nad rzędami cienkie złote pałąki, z boków koła obejmują szyny.
    Zero w pionie to głowa pasażera. ludzie: 0 — pusty, 1 — z daleka, 2 — miejsca wypełnia osobna bryła z `pasazerowie`."""
    def q(x, y, z): return C + t * x * k + r * y * k + u * z * k
    n = 9; nos = 15; s = np.linspace(-dl / 2, dl / 2, n); s = np.concatenate([s, dl / 2 + np.linspace(0, 1, 13)[1:] ** .85 * nos]) if przod else s; w = np.where(s > dl / 2, np.sqrt(np.clip(1 - ((s - dl / 2) / (nos + 1)) ** 2, .02, 1)), 1.0) * sz / 2; w = w * (1 - .07 * np.clip((np.abs(s) - dl / 2 + 4) / 4, 0, 1) * (s < dl / 2 + .1)) if not przod else w * (1 - .07 * np.clip((-s - dl / 2 + 4) / 4, 0, 1)); opad = np.where(s > dl / 2, 5.4 * np.clip((s - dl / 2) / nos, 0, 1) ** 1.12, 0.0); bok, lin, dno = barwy
    for z in (-1, 1):
        for (a0, h0), (a1, h1), c in (((.55, -10.6), (.90, -9.0), bok), ((.90, -9.0), (.955, -7.8), lin), ((.955, -7.8), (1.0, -5.0), OKNA if ludzie < 2 else (.020, .026, .036, 0.)), ((1.0, -5.0), (1.01, -4.4), ZLOTO), ((1.01, -4.4), (1.0, -1.5), bok), ((1.0, -1.5), (.965, -.35), PORC), ((.965, -.35), (.915, -.42), PORC), ((.915, -.42), (.90, -1.7), WNETRZE)):
            o0, o1 = opad * np.clip((h0 + 9) / 8, 0, 1), opad * np.clip((h1 + 9) / 8, 0, 1); A, B = np.stack([q(x, z * a0 * y, h0 - e) for x, y, e in zip(s, w, o0)]), np.stack([q(x, z * a1 * y, h1 - e) for x, y, e in zip(s, w, o1)]); b.czworokaty(np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1), c if c is not WNETRZE else np.where((s[:-1] > dl / 2 - 3.1)[:, None], np.array(PORC), np.array(WNETRZE)))
    if ludzie > 1:                                                                     # z bliska: rząd okien pokładu dolnego i złote słupki między nimi
        xs = np.arange(-dl / 2 + 1.6, dl / 2 - .8, 1.45)
        for z in (-1, 1): e = lambda x, a, h: q(x, z * a * sz / 2, h); b.czworokaty([[e(x - .46, .972, -7.0), e(x + .46, .972, -7.0), e(x + .46, .992, -5.8), e(x - .46, .992, -5.8)] for x in xs], (1.0, .66, .34, .61)); b.czworokaty([[e(x + .68, .960, -7.75), e(x + .77, .960, -7.75), e(x + .77, 1.004, -5.05), e(x + .68, 1.004, -5.05)] for x in xs], ZLOTO)
    pas = lambda y, h, c, o=0: b.czworokaty(np.stack([[q(x, -y * e, h - o * p), q(x1, -y * e1, h - o * p1), q(x1, y * e1, h - o * p1), q(x, y * e, h - o * p)] for x, x1, e, e1, p, p1 in zip(s, s[1:], w, w[1:], opad, opad[1:]) if x < dl / 2 - .1 or o]), c); pas(.90, -1.7, PODLOGA if ludzie > 1 else WNETRZE); pas(.55, -10.6, bok, .001)
    for e, w_, c in ((s[0], w[0], (1.0, .05, .03, .81) if tyl else bok),) + (() if przod else ((s[-1], w[-1], bok),)): b.czworokaty([[q(e, -w_, -8.6), q(e, w_, -8.6), q(e, w_, -.4), q(e, -w_, -.4)]], c)
    if przod:                                                                          # otwarty dziób jak u łodzi: burty wysoko, środek pokładu nisko, żeby z foteli było widać tor
        j = s > dl / 2 - 3.0; ss, gg = s[j], opad[j]; ww = w[j]; f = np.linspace(-1, 1, 21); wn = lambda x: 1.30 * (1 - .75 * np.clip((x - dl / 2) / nos, 0, 1))
        def pok(v, e=0.0): return np.stack([q(x, y * .965 * v, -.37 - g - wn(x) * (1 - abs(v) ** 3.0) + e) for x, y, g in zip(ss[1:], ww[1:], gg[1:])])
        R_ = np.stack([pok(v) for v in f], 1)
        for A, B in zip(R_, R_[1:]): b.pasmo(A, B, PORC, False)
        for i in (2, 4): b.pasmo(R_[i] + u * .02 * k, R_[i] + (R_[i + 1] - R_[i]) * .05 + u * .02 * k, MOSIADZ, False)                    # łączenia płyt pokładu
        b.rura(pok(0.0, .10), .15 * k, ZLOTO, 8)
        for z in (-1, 1): b.rura(pok(z * .55, .06), .09 * k, (1.0, .62, .28, .81), 6); b.rura(pok(z * .995, .06), .20 * k, ZLOTO, 8)
        r0 = np.stack([q(dl / 2 - 2.2 + 1.1 * (1 - v * v), sz * .455 * v, -.98) for v in np.linspace(-1, 1, 25)]); b.rura(r0, .055 * k, ZLOTO, 8)                                               # reling przed pierwszym rzędem
        for i in range(2, 24, 4): b.rura(np.stack([r0[i], r0[i] - u * .70 * k]), .035 * k, ZLOTO, 6)
        j = s > dl / 2 + 5
        for z in (-1, 1): b.rura(np.stack([q(x, z * y * 1.012, -4.7 - g * .55) for x, y, g in zip(s[j], w[j], opad[j])]), np.linspace(.10, .42, int(j.sum())) * k, (1.7, 1.45, 1.05, .85), 8)                     # reflektory: dwie listwy światła zbiegają się na czole
    n_ = np.linspace(0, 2 * PI, 17)
    for x in (-dl * .32, dl * .32):                                                     # wózki: na każdej szynie koła u góry, z boku i od spodu, spięte mosiężnym jarzmem
        for z in (-1, 1):
            if ludzie < 2: Q = [q(x + i, z * 13 + j, e) for e in (-15.8, -8.8) for i, j in ((-2.6, -2.4), (2.6, -2.4), (2.6, 2.6), (-2.6, 2.6))]; b.czworokaty([[Q[0], Q[1], Q[5], Q[4]], [Q[2], Q[3], Q[7], Q[6]], [Q[1], Q[2], Q[6], Q[5]], [Q[3], Q[0], Q[4], Q[7]]], MOSIADZ); continue
            jarzmo = np.stack([np.stack([q(x + e, z * 13 + 3.3 * math.cos(o) * (1.1 if math.cos(o) * z > 0 else .9), -12.5 + 3.5 * math.sin(o)) for o in np.linspace(-.75 * PI, .75 * PI, 13) * (1 if z > 0 else -1) + (0 if z > 0 else PI)]) for e in (-.75, .75)]); b.pasmo(jarzmo[0], jarzmo[1], MOSIADZ, False)
            for e, A in ((-1, jarzmo[0]), (1, jarzmo[1])): b.rura(A, .34 * k, ZLOTO, 6)
            b.rura([q(x, z * 12.4, -9.2), q(x, z * 9.6, -7.2)], [1.3 * k, 2.4 * k], MOSIADZ, 10); b.rura([q(x - 3.6, z * 14.9, -9.6), q(x + 3.6, z * 14.9, -9.6)], .38 * k, ZLOTO, 6); b.rura([q(x - 3.6, z * 15.4, -14.6), q(x + 3.6, z * 15.4, -14.6)], .38 * k, ZLOTO, 6)
            for dx in (-2.35, 2.35):
                for (y0, h0), os_ in (((13, -9.20), r), ((13, -15.75), r), ((13 + 3.30, -12.5), u)):                       # koło: środek nad, pod i na zewnątrz szyny
                    C0 = q(x + dx, z * y0, h0); v = t if os_ is r else t; w_ = np.cross(os_, v); w_ /= np.linalg.norm(w_); kr = np.cos(n_)[:, None] * v + np.sin(n_)[:, None] * w_; a0, a1 = C0 + kr * 1.35 * k - os_ * .80 * k, C0 + kr * 1.35 * k + os_ * .80 * k; b.pasmo(a0, a1, GRAFIT, False); [b.denko(e + o_ * .02, (.42, .40, .36, 0)) for e, o_ in ((a0, -os_), (a1, os_))]
    for x in (-dl * .40, dl * .10):                                                      # pałąki nad rzędami
        f = np.linspace(0, PI, 41 if ludzie > 1 else 11); S = np.stack([q(x + 2.2 * math.sin(e), sz * .475 * math.cos(e), -.6 + 6.4 * math.sin(e)) for e in f]); b.rura(S, .30 * k if ludzie > 1 else .5 * k, ZLOTO, 10 if ludzie > 1 else 4)
    if not ludzie or ludzie > 1: return
    import pasazerowie as PS
    L = np.random.default_rng([int(abs(C[0])), int(abs(C[1]))]); S, W_, K_ = [], [], []
    for x in PS.rzedy(dl):
        for y in PS.MIEJSCA: ub = UBRANIA[L.integers(0, 6)]; S += [(x, y, -1.7), (x - .5, y, -1.25), (x - .15, y, -1.2), (x - .15, y, -.50)]; W_ += [(1.0, .62, .45), (.16, .62, 1.0), (.26, .44, .68), (.21, .18, .26)]; K_ += [KORAL_C, (.56, .53, .47, 0.), ub, SKORA]
    S, W_, K_ = np.array(S), np.array(W_), np.array(K_, float); e = np.array([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0), (-.5, -.5, 1), (.5, -.5, 1), (.5, .5, 1), (-.5, .5, 1)]); V = S[:, None] + e[None] * W_[:, None]; V = C + (V[..., :1] * t + V[..., 1:2] * r + V[..., 2:] * u) * k
    for i in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)): b.czworokaty(V[:, i], K_)


def sklad(b, ramka, s, wagonow=10, dl=22.0, przerwa=5.0, sz=27.0, k=1.0, ludzie=False, barwy=None, pod=False):
    """Skład na torze. ramka(s) → (P, T, R, U) w metrze toru; s — środek składu. Między wagonami widać przegub."""
    barwy = barwy or (KORAL_C, ZAR, WNETRZE); C = s + (np.arange(wagonow) - (wagonow - 1) / 2)[::-1] * (dl + przerwa) * k; z = -1 if pod else 1
    for i, q in enumerate(C):
        P, T, R, U = ramka(q); U = -U if pod else U; R = -R if pod else R; _wagon(b, P, T, R, U, dl, sz, i == 0, i == wagonow - 1, int(ludzie), k, barwy)
        if i: q1 = C[i - 1] - dl * k / 2; q0 = q + dl * k / 2; A, B = ramka(q0), ramka(q1); a, c = A[0] - A[3] * 7 * k * z, B[0] - B[3] * 7 * k * z; b.rura(np.stack([a, (a + c) / 2, c]), [1.5 * k, 3.4 * k, 1.5 * k], ZLOTO, 8)
