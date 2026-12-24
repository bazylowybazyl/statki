# MIASTO ROZRYWKI · Palma: osobne liście z tarasowym licem, lustra zatok, łukowe wodospady między liśćmi, Wodne Schody na pniu, wyspa szczytu,
# akwedukt ze wzgórz. Kształt i poziomy wody: uklad.py (blok „Palma”).
import math
import sys
from pathlib import Path
import numpy as np
import baza
import materialy as M
import przyroda as P
import uklad as U
import teren
from siatki import *

PI = math.pi
JASNY, PIASEK, ZWIS, SPOD = (.80, .77, .70, 0.), (.78, .66, .47, 0.), (.055, .135, .030, 0.), (.30, .285, .26, 0.)
OGROD, TON = (.050, .118, .026, 0.), (.045, .300, .330, 0.)
LINIA = (1.9, 1.08, .42, .81)                        # krawędź liścia: jaśniejsza od okien, żeby wachlarz było widać z kanału


def _loft(b, S, N, prof, denka=False):
    """Przekrój [(odsunięcie w stronę N, wysokość, barwa pasma do następnego)] wzdłuż S (n × 2); `denka` zamyka oba końce pionową ścianą."""
    n = len(S); R = [np.column_stack([S + N * np.broadcast_to(np.asarray(o, float), (n,))[:, None], np.broadcast_to(np.asarray(z, float), (n,))]) for o, z, _ in prof]
    for A, B, (_, _, c) in zip(R, R[1:], prof):
        if c is not None: b.pasmo(A, B, c, False)
    if denka:
        for e in (0, -1): q = np.array([r[e] for r in R]); d = q.copy(); d[:, :2] = q[-1, :2]; w = np.array([c if isinstance(c, tuple) and c is not None and len(c) == 4 else JASNY for _, _, c in prof[:-1]], float); b.pasmo(q, d, w, False)
    return R


def _tarasy(r, low, top, dl, ile=3, cof=11.0, dol=30.0, ziarno=0):
    """Lico: kondygnacje hotelu, każda cofnięta. Biały falujący okap, pod nim szkło w cieniu i linia światła, na wierzchu ogród i zwisy."""
    L = np.random.default_rng([31, ziarno]); n = len(dl); m = max(1, n - 1); p = [(r + dol + 16, low - 3, PIASEK), (r + dol + 4, low + 3, KREM)]; h = (top - low - 3) / ile
    for k in range(ile):
        o = r + dol - 8 - k * cof; z = low + 3 + k * h; f = 4.6 * np.sin(dl / 58 + k * 1.9 + ziarno) + 2.6 * np.sin(dl / 23 + k * 2.7); zw = np.repeat(L.random(n // 6 + 2) < .50, 6)[:m, None]
        p += [(o, z, OKNA), (o, z + h * (.56 if k < ile - 1 else .46), CIEPLE2 if k < ile - 1 else LINIA), (o, z + h * .60, SPOD), (o + 5 + f, z + h * .60, np.where(zw, ZWIS, JASNY)), (o + 6.5 + f, z + h * .84, JASNY if k < ile - 1 else CIEPLE2), (o + 5 + f, z + h, np.where(L.random(m)[:, None] < .72, ZIELEN, KREM) if k < ile - 1 else JASNY)]
    return p


def _xy(uv, s): return np.stack(U.osiowo(uv[:, 0], s * uv[:, 1]), 1)
def _kier(d, s): return d[:, :1] * U.D + s * d[:, 1:] * U.V


def os_liscia(i, s, n=170):
    """Punkty osi co stały odcinek (x, g), normalna ku podstawie palmy (tam niższa zatoka), pół szerokości wierzchu, udział długości, długość."""
    Q, d = U.os_uv(i); q = np.linspace(0, d[-1], n); A = np.stack([np.interp(q, d, Q[:, k]) for k in (0, 1)], 1); T = np.gradient(A, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); return _xy(A, s), _kier(np.stack([-T[:, 1], T[:, 0]], 1), s), U.szer(i, q), q / d[-1], d[-1]


def odcinki(i):
    """Podniesiona część liścia → [(od, do, poziom wierzchu, poziom zatoki przed licem)], udziały długości."""
    t = np.unique(np.concatenate([[0.0], U.progi(i) if i else [], U.progi(i + 1)])); w = []
    for a, b in zip(t, t[1:]):
        m = (a + b) / 2; top, low = int(U.poziom_zatoki(i + 1, m)), int(U.poziom_zatoki(i, m)) if i else 0
        if w and w[-1][2:] == (top, low): w[-1] = (w[-1][0], b, top, low)
        else: w.append((a, b, top, low))
    return w


# ═══ Spadająca woda ═══
def mat_progu():
    """Kurtyna wody bez końców: `m1` = (metry wzdłuż progu, metry spadku, ziarno)."""
    m, g = M.material('PN · próg wody')
    if g is None: return m
    a = g.atrybut('m1'); u, s, r = a.x, a.y, a.z; nit = g.szum(g.vec(u * (1 / 19), s * (1 / 260), r), 1.0, 5, .66); kl = g.szum(g.vec(u * (1 / 60), s * (1 / 60), r + 5.0), 1.0, 4, .62); dr = g.szum(g.vec(u * (1 / 6), s * (1 / 15), r), 1.0, 3, .6)
    gest = g.clamp((nit - .5) * 3.6 + (kl - .5) * 2.0 + (dr - .5) * .8 + .66); kolor = g.mix((.16, .56, .64), (.92, .96, .97), g.smooth(.34, .60, nit * .55 + kl * .30 + dr * .15)); M.zakoncz(m, g, kolor, kolor * (.17, .21, .22) + kolor * (teren._noc(g) * (.62, .84, .92)), .6, 0.0, .2, przezr=1 - gest); m.cycles.emission_sampling = 'NONE'; return m


class Kurtyny:
    def __init__(self): self.V, self.F, self.A, self.o, self.nr = [], [], [], 0, 0
    def dodaj(self, S, N, tor, dl):
        """Woda wzdłuż S (n × 2) po torze [(odsunięcie, wysokość)]."""
        tor = np.asarray(tor, float); d = np.concatenate([[0], np.linalg.norm(np.diff(tor, axis=0), axis=1).cumsum()]); q = np.arange(0, d[-1] + 8, 9.0); w = np.stack([np.interp(q, d, tor[:, k]) for k in (0, 1)], 1); n, m = len(q), len(S)
        self.V.append(np.concatenate([(S[None] + N[None] * w[:, None, :1]), np.broadcast_to(w[:, None, 1:], (n, m, 1))], 2).reshape(-1, 3)); self.A.append(np.stack([np.broadcast_to(dl, (n, m)), np.broadcast_to(q[:, None], (n, m)), np.full((n, m), self.nr * 3.7)], -1).reshape(-1, 3)); k = np.arange(n * m).reshape(n, m) + self.o; self.o += n * m; self.nr += 1
        self.F.append(np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3))
    def obiekt(self, nazwa):
        import bpy
        V = np.concatenate(self.V); me = baza.siatka(nazwa, P.na_scene(V[:, 0], V[:, 1], V[:, 2]), np.concatenate(self.F).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(self.A))], mat_progu(), plaskie=False); kol().objects.link(bpy.data.objects.new(nazwa, me))


# ═══ Lustra zatok i progi między liśćmi: siatka przycięta dokładnie po polu wysokości ═══
def _tnij(T, k):
    """Zostawia część trójkątów T (n × 3 × (u, v, pole, woda od brzegu)) z polem ≥ k; oddaje też odcinki cięcia."""
    f = T[:, :, 2] >= k; n = f.sum(1); w = [T[n == 3]]; odc = []
    for ile in (1, 2):
        q = T[n == ile]
        if not len(q): continue
        i = (f[n == ile] if ile == 1 else ~f[n == ile]).argmax(1); r = np.arange(len(q)); a, b, c = q[r, i], q[r, (i + 1) % 3], q[r, (i + 2) % 3]; e = lambda p, z: p + (z - p) * np.clip((k - p[:, 2:3]) / np.where(np.abs(z[:, 2:3] - p[:, 2:3]) < 1e-9, 1e-9, z[:, 2:3] - p[:, 2:3]), 0, 1); ab, ac = e(a, b), e(a, c); odc.append(np.stack([ab, ac], 1)[:, :, :2])
        w += [np.stack([a, ab, ac], 1)] if ile == 1 else [np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]
    return np.concatenate(w), (np.concatenate(odc) if odc else np.zeros((0, 2, 2)))


def _lancuchy(E):
    """Odcinki (n × 2 × 2) → łamane."""
    kl = lambda p: (round(float(p[0]) * 8), round(float(p[1]) * 8)); s, pkt = {}, {}
    for a, b in E:
        x, y = kl(a), kl(b)
        if x == y: continue
        pkt[x], pkt[y] = a, b; s.setdefault(x, []).append(y); s.setdefault(y, []).append(x)
    w, byl = [], set(); kolej = [q for q in s if len(s[q]) == 1] + list(s)
    for p in kolej:
        if p in byl: continue
        l = [p]; byl.add(p)
        while True:
            n = [q for q in s[l[-1]] if q not in byl]
            if not n: break
            l.append(n[0]); byl.add(n[0])
        if len(l) > 2: w.append(np.array([pkt[q] for q in l]))
    return w


KEPY = []                                            # progi (u, v), normalna, wysokość: zielone kępy na półkach wodospadów
def zatoki():
    import bpy
    kr = 13.0; u, v = np.arange(-2300, 3330, kr), np.arange(0, 2560, kr); X, G = np.meshgrid(u, v); o = U.opisz(X, G); idx = np.arange(X.size).reshape(X.shape); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); j = o['j'].ravel(); jt = j[T]; ok = (jt.min(1) == jt.max(1)) & (jt.min(1) > 0); T, jt = T[ok], jt[ok, 0]
    kraw = np.maximum(o['krawedz'], o['grani']).ravel(); ok = kraw[T].min(1) < 6; T, jt = T[ok], jt[ok]; W = np.stack([X.ravel(), G.ravel(), o['pole'].ravel(), o['brzeg'].ravel()], 1); V, A, b, ku = [], [], Bryla(), Kurtyny(); progow, dl_p = 0, 0.0; KEPY.clear()
    from numpy import interp
    def pole(p): x, y = (p[:, 0] + 2300) / kr, p[:, 1] / kr; x, y = np.clip(np.rint(x).astype(int), 0, X.shape[1] - 1), np.clip(np.rint(y).astype(int), 0, X.shape[0] - 1); return o['pole'][y, x], np.maximum(o['krawedz'], o['grani'])[y, x]
    for nj in range(1, 9):
        t = W[T[jt == nj]]
        for k in range(1, nj + 1):
            t, E = _tnij(t, k); gorny, _ = _tnij(t * [1, 1, -1, 1], -(k + 1) + 1e-6); gorny = gorny * [1, 1, -1, 1]
            for s in (1, -1):
                x, g = U.osiowo(gorny[..., 0], s * gorny[..., 1]); V.append(np.stack([x, g, np.full(x.shape, U.h_basenu(k) + 0.)], -1)[:, ::s]); d = np.minimum(gorny[..., 3], -.5) * 2.2; A.append(np.stack([d, 0 * d, 0 * d + .42], -1)[:, ::s])
            for l in _lancuchy(E):
                d = np.concatenate([[0], np.linalg.norm(np.diff(l, axis=0), axis=1).cumsum()]); n = max(3, int(d[-1] / 9)); q = np.linspace(0, d[-1], n); l = np.stack([np.interp(q, d, l[:, z]) for z in (0, 1)], 1)
                for _ in range(3): l[1:-1] = (l[:-2] + 2 * l[1:-1] + l[2:]) / 4
                tn = np.gradient(l, axis=0); tn /= np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-9); N = np.stack([-tn[:, 1], tn[:, 0]], 1); N = N if np.median(pole(l + 14 * N)[0] - pole(l - 14 * N)[0]) < 0 else -N; m = pole(l)[1] < 16
                if m.sum() < 3: continue
                a0, a1 = np.nonzero(m)[0][[0, -1]]; l, N, q = l[a0:a1 + 1], N[a0:a1 + 1], q[a0:a1 + 1]; top, low = float(U.h_basenu(k)), float(U.h_basenu(k - 1)); progow += 2; dl_p += 2 * float(q[-1] - q[0])
                waski = nj == 8; c = 5.0 if waski else 10.0
                # Wokół szczytu woda spada kolumnami przez wszystkie progi, a między nimi stoją zielone tarasy; próg między liśćmi leje się cały.
                L_ = np.random.default_rng([9, k, nj]); kol_ = U.fbm(np.where(l[:, 0] > U.U_SZCZYT - 60, 60 + 2.6 * np.arctan2(l[:, 0] - U.U_SZCZYT + 60, l[:, 1]), l[:, 0] / 150), 0 * q + .4, 2, 17) if waski else np.ones(len(l)); mok = kol_ > .47; KEPY.append((l, N, top, nj, mok)); suc = ~(mok[:-1] | mok[1:])[:, None]
                tl_, li, po = (np.where(suc, a_, b_) for a_, b_ in ((OKNA, TON), (np.where(L_.random((len(l) - 1, 1)) < .32, ZWIS, JASNY), JASNY), (np.where(L_.random((len(l) - 1, 1)) < .75, ZIELEN, KREM), JASNY))) if waski else (TON, JASNY, JASNY)
                for s in (1, -1):
                    S, Ns = _xy(l, s), _kier(N, s); z1, z2 = top - 27, top - 54
                    _loft(b, S, Ns, [(-5, top - 3, JASNY), (-5, top + 1.0, JASNY), (0, top + 1.0, JASNY), (.5, top - 2.5, CIEPLE2), (.5, top - 4, tl_), (2, z1 + 5, li), (2, z1, po), (2 + c, z1 + .6, li), (2.5 + c, z1 - 2.5, CIEPLE2), (2.5 + c, z1 - 4, tl_), (4 + c, z2 + 5, li), (4 + c, z2, po), (4 + 2 * c, z2 + .6, li), (4.5 + 2 * c, z2 - 2.5, CIEPLE2), (4.5 + 2 * c, z2 - 4, tl_), (6 + 2 * c, low - 3, None)])
                    if waski:
                        g_ = np.flatnonzero(np.diff(np.concatenate([[0], mok.astype(int), [0]])))
                        for a_, b_ in zip(g_[::2], g_[1::2]):
                            if b_ - a_ > 2: ku.dodaj(S[a_:b_], Ns[a_:b_], [(-6, top + .6), (0, top + 1.8), (3, top - 6), (4, z1 + 2), (2 + c, z1 + 2.4), (5 + c, z1 - 7), (6 + c, z2 + 2), (4 + 2 * c, z2 + 2.4), (7 + 2 * c, z2 - 7), (9 + 2 * c, low + 2.0), (20 + 2 * c, low + 1.0), (40 + 2 * c, low + .6)], q[a_:b_])
                    else: ku.dodaj(S, Ns, [(-6, top + .6), (0, top + 1.8), (3, top - 6), (4, z1 + 2), (2 + c, z1 + 2.4), (5 + c, z1 - 7), (6 + c, z2 + 2), (4 + 2 * c, z2 + 2.4), (7 + 2 * c, z2 - 7), (9 + 2 * c, low + 2.0), (20 + 2 * c, low + 1.0), (40 + 2 * c, low + .6)], q)
    V, A = np.concatenate(V).reshape(-1, 3), np.concatenate(A).reshape(-1, 3); Vs = P.na_scene(V[:, 0], V[:, 1], V[:, 2]); n = len(Vs); F = np.arange(n).reshape(-1, 3); nz = np.cross(Vs[F[:, 1]] - Vs[F[:, 0]], Vs[F[:, 2]] - Vs[F[:, 0]])[:, 2]; F[nz < 0] = F[nz < 0][:, ::-1]
    me = baza.siatka('PN lustra zatok', Vs, F.ravel(), [('m1', 'FLOAT_VECTOR', A), ('m2', 'FLOAT_VECTOR', 0 * A)], teren.material(), plaskie=False); kol().objects.link(bpy.data.objects.new('PN lustra zatok', me)); b.obiekt('PN progi zatok', plan=True); ku.obiekt('PN wodospady zatok'); print(f'  zatoki: {n // 3} trójkątów luster, {progow} wodospadów, razem {dl_p / 1000:.1f} km', flush=True)


# ═══ Liście ═══
def _tafle(nazwa, pasy):
    """Poziome wody z pasów (S lewy, S prawy, wysokość): baseny na liściach i pniu, tym samym materiałem co morze."""
    import bpy
    V, F, A, o = [], [], [], 0
    for L_, R_, h in pasy:
        n = len(L_); w = np.linalg.norm(L_ - R_, axis=1); u = np.linspace(0, 1, 5); Q = L_[:, None] * (1 - u)[None, :, None] + R_[:, None] * u[None, :, None]; V.append(np.concatenate([Q, np.full((n, 5, 1), h)], 2).reshape(-1, 3)); A.append(np.stack([-np.maximum(np.minimum(u, 1 - u)[None] * w[:, None] * 5, .8), np.zeros((n, 5)), np.full((n, 5), .25)], -1).reshape(-1, 3)); k = np.arange(n * 5).reshape(n, 5) + o; o += 5 * n; F.append(np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3))
    V, F, A = np.concatenate(V), np.concatenate(F), np.concatenate(A); Vs = P.na_scene(V[:, 0], V[:, 1], V[:, 2]); nz = np.cross(Vs[F[:, 1]] - Vs[F[:, 0]], Vs[F[:, 2]] - Vs[F[:, 0]])[:, 2]; F[nz < 0] = F[nz < 0][:, ::-1]; me = baza.siatka(nazwa, Vs, F.ravel(), [('m1', 'FLOAT_VECTOR', A), ('m2', 'FLOAT_VECTOR', 0 * A)], teren.material(), plaskie=False); kol().objects.link(bpy.data.objects.new(nazwa, me))


def mury():
    zatoki(); b, ku, pasy = Bryla(), Kurtyny(), []; L = np.random.default_rng(77)
    for i, s in U.LISCIE:
        S0, N0, r0, t0, dl = os_liscia(i, s, 500); T0 = np.gradient(S0, axis=0); T0 /= np.linalg.norm(T0, axis=1, keepdims=True); wez = lambda t: tuple(np.stack([np.interp(t, t0, q[:, k]) for k in range(2)], 1) for q in (S0, N0, T0)) + (np.interp(t, t0, r0),)
        od = odcinki(i)
        for nr, (a, c, top, low) in enumerate(od):
            t = np.linspace(a, c, max(4, int((c - a) * dl / 11))); S, N, T, r = wez(t); g, gw, lw = float(U.h_pietra(top)), float(U.h_basenu(top)), float(U.h_basenu(low)); q = t * dl
            if top <= 0: continue
            przod = _tarasy(r, lw, g, q, ziarno=i * 2 + (s > 0)) if top > low else [(r + 36, lw - 3, PIASEK), (r + 6, lw + 4, KREM), (r + 1, lw + 4, OKNA), (r, g - 4.0, CIEPLE2), (r, g, JASNY)]
            _loft(b, S, N, przod + [(r - 1, g, CIEPLE2), (r - 3, g, KREM), (r - 8, g, OGROD), (U.NERW + 7, g, KREM), (-U.NERW - 7, g, OGROD), (-r + 8, g, KREM), (-r + 5, g, CIEPLE2), (-r + 3, g, KREM), (-r + 4, g - .4, PIASEK), (-r - 36, gw - 3, None)])
            # Koniec piętra: taras hotelu w poprzek liścia, przez środek spada woda z basenu.
            nast = od[nr + 1][2] if nr + 1 < len(od) else 0
            if nast < top:
                E, Ne, Te, re = (z[-1] for z in (S, N, T, r)); n = 24; w = np.linspace(re + 26, -re - 4, n); Sx = E + Ne * w[:, None]; Nx = np.broadcast_to(Te, Sx.shape); lo = float(U.h_pietra(nast)) if nast else U.H_PLAZY - 3; pr = _tarasy(-6, lo, g, w + 200, ziarno=60 + i); _loft(b, Sx, Nx, pr + [(-8, g, CIEPLE2), (-10, g, KREM), (-14, g, OGROD), (-40, g, None)], True)
                w = np.linspace(-17, 17, 7); ku.dodaj(E + Ne * w[:, None], np.broadcast_to(Te, (7, 2)), [(-40, g + 1), (-2, g + 1.4), (25, g - 9), (31, g - 40), (38, lo + 1)], w)
            if (c - a) * dl > 150:
                m = (t * dl > a * dl + 34) & (t * dl < c * dl - 34) & (t > .07); pasy += [(S[m] + N[m] * U.NERW, S[m] - N[m] * U.NERW, g + .5)] if m.sum() > 2 else []
            if top > low:                                                    # przelewy przez lico
                for f in np.arange(a * dl + 110, c * dl - 60, 330.0): sz = L.uniform(13, 34); w = np.linspace(-sz, sz, 5); _, _, _, rr = wez(np.array([f / dl])); Sp, Np, Tp, _ = wez(np.clip((f + w) / dl, 0, 1)); ku.dodaj(Sp, Np, [(rr[0] - 7, g + .8), (rr[0] + 5, g + .9), (rr[0] + 31, g - 9), (rr[0] + 37, g - 40), (rr[0] + 44, lw + 2), (rr[0] + 74, lw + .8)], w)
        t = np.linspace(od[-1][1] + 60 / dl, .955, 90); S, N, T, r = wez(t); pasy.append((S + N * U.NERW, S - N * U.NERW, U.H_PLAZY + 1.6)); h0 = U.H_PLAZY + 1.4; _loft(b, S, N, [(U.NERW + 11, h0 - 5, KREM), (U.NERW + 10, h0, KREM), (-U.NERW - 10, h0, KREM), (-U.NERW - 11, h0 - 5, None)])
    b.obiekt('PN liście palmy', plan=True); _tafle('PN baseny liści', pasy); ku.obiekt('PN przelewy liści'); print(f'  liście: {b.ile} trójkątów', flush=True)


# ═══ Pień: Wodne Schody ═══
KANAL = 28.0
def pien():
    b, ku, pasy = Bryla(), Kurtyny(), []; u = np.linspace(-4640, -2050, 170); w = U.pol_pnia(u); S = np.stack(U.osiowo(u, 0 * u), 1); N = np.broadcast_to(U.V, S.shape); h0 = U.H_BULWARU + 6.0
    for z in (-1, 1): _loft(b, S, N, [(z * (w + 34), U.H_WODY - 3, PIASEK), (z * (w + 4), U.H_WODY + 5, OKNA), (z * w, h0 - 3, CIEPLE), (z * w, h0 - 1.6, JASNY), (z * (w - 6), h0, KREM), (z * (w - 14), h0, OGROD), (z * (KANAL + 14), h0, KREM), (0, h0, None)])
    m = u > -3600; pasy.append((S[m] + N[m] * KANAL, S[m] - N[m] * KANAL, h0 + .6)); kon = [U.poczatek_pnia(k) for k in range(1, 9)] + [U.U_SZCZYT]
    for k in range(1, 9):
        ua, ub = kon[k - 1], kon[k] + (90 if k < 8 else 0); g, d = float(U.h_pietra(k)), float(U.h_pietra(k - 1)) if k > 1 else h0; w0 = float(U.pol_pnia(ua)); e = w0 * .5; u = np.concatenate([ua + e * (1 - np.cos(np.linspace(0, PI / 2, 12))), np.arange(ua + e + 14, ub, 14.0), [ub]]); w = U.pol_pnia(u) * np.where(u < ua + e, np.sqrt(np.clip(1 - ((ua + e - u) / e) ** 2, 0, 1)), 1); S = np.stack(U.osiowo(u, 0 * u), 1); N = np.broadcast_to(U.V, S.shape); mn = lambda o: np.minimum(o, w)
        for z in (-1, 1):
            _loft(b, S, N, [(z * w, g, KREM), (z * np.maximum(w - 6, 0), g, KREM), (z * mn(np.maximum(w - 14, KANAL + 14)), g, OGROD), (z * mn(KANAL + 14), g, KREM), (0 * u, g, None)]); j = u > ua + e; _loft(b, S[j], N[j], [(z * (w[j] + 34), float(U.h_basenu(k)) - 3, PIASEK), (z * (w[j] + 3), float(U.h_basenu(k)) + 4, OKNA), (z * w[j], g - 1.6, CIEPLE), (z * w[j], g, None)])
        f = np.linspace(-PI / 2, PI / 2, 40); uu, vv = ua + e - e * np.cos(f), w0 * np.sin(f); uu = np.concatenate([np.linspace(ua + 260, ua + e + 8, 14), uu, np.linspace(ua + e + 8, ua + 260, 14)]); vv = np.concatenate([np.full(14, -w0), vv, np.full(14, w0)]); S = np.stack(U.osiowo(uu, vv), 1); Tn = np.gradient(np.stack([uu, vv], 1), axis=0); Tn /= np.linalg.norm(Tn, axis=1, keepdims=True); Nn = np.stack([-Tn[:, 1], Tn[:, 0]], 1); N = Nn[:, :1] * U.D + Nn[:, 1:] * U.V; dl = np.concatenate([[0], np.linalg.norm(np.diff(S, axis=0), axis=1).cumsum()]); boki = np.abs(vv) > w0 * .92; lo = np.where(boki, d - 11, d); _loft(b, S, N, _tarasy(-8, lo, g, dl, ziarno=80 + k) + [(-24, g, None)])
        m = u > ua + e * .35; S = np.stack(U.osiowo(u[m], 0 * u[m]), 1); q = np.minimum(KANAL, w[m] - 4)[:, None]; pasy.append((S + U.V * q, S - U.V * q, g + .6)); v = np.linspace(-KANAL, KANAL, 11); A = np.stack(U.osiowo(ua + e * (1 - np.sqrt(1 - (v / w0) ** 2)), v), 1); ku.dodaj(A, np.broadcast_to(-U.D, A.shape), [(-e * .4, g + 1), (-2, g + 1.4), (22, g - 9), (30, g - 40), (40, d + 1)], v)
    # Wyspa szczytu: ogród z pierścieniem wody wokół hotelu.
    f = np.linspace(0, 2 * PI, 97); g = float(U.h_pietra(8)); gw = float(U.h_basenu(8)); el = lambda a, c: np.stack(U.osiowo(U.U_SZCZYT + a * np.cos(f), c * np.sin(f)), 1); pier = lambda a, z: np.column_stack([el(U.SZCZYT_A + a, U.SZCZYT_B + a), np.full(97, z)]); o_ = [(34, gw - 3, PIASEK), (3, gw + 4, OKNA), (0, g - 1.6, CIEPLE), (0, g + .2, JASNY), (-7, g + .2, KREM), (-16, g + .2, OGROD), (-60, g + .2, KREM), (-200, g + .2, None)]
    for (a, z, c), (a2, z2, _) in zip(o_, o_[1:]): b.pasmo(pier(a, z), pier(a2, z2), c, False)
    # Akwedukt: woda ze wzgórz pod Welonem do najwyższego lustra.
    ua, hh = U.U_SZCZYT + U.SZCZYT_A - 14, g + 6; os_ = np.arange(3300, 6000, 20.0); ub = float(os_[np.argmax(teren.h(*U.osiowo(os_, 0 * os_)) > hh + 30)]) + 40; u = np.linspace(ua, ub, 60); S = np.stack(U.osiowo(u, 0 * u), 1); N = np.broadcast_to(U.V, S.shape); _loft(b, S, N, [(-27, hh + 5, JASNY), (-31, hh - 9, CIEPLE2), (-31, hh - 11, JASNY), (-13, hh - 30, SPOD), (13, hh - 30, JASNY), (31, hh - 11, CIEPLE2), (31, hh - 9, JASNY), (27, hh + 5, JASNY), (22, hh + 5, JASNY), (22, hh, KREM), (-22, hh, JASNY), (-22, hh + 5, JASNY), (-27, hh + 5, None)]); pasy.append((S + N * 21.5, S - N * 21.5, hh + 2.5))
    ile = 6; sl = np.linspace(ua + 40, ub - 40, ile + 1); gr = teren.h(*U.osiowo(sl, 0 * sl)); prz = sl[1] - sl[0]
    for z in (-1, 1):                                                                   # dwie ściany łuków: smukłe słupy przechodzą w półkola, w pachwinach światło
        for a, c in zip(sl, sl[1:]):
            f = np.linspace(0, PI, 25); r = prz / 2 - 15; uu = (a + c) / 2 - r * np.cos(f); wys = np.minimum(hh - 44 - r * .92 + r * .92 * np.sin(f), hh - 34); x, y = U.osiowo(uu, z * 20.0 + 0 * f); b.pasmo(np.column_stack([x, y, wys]), np.column_stack([x, y, np.full(25, hh - 10)]), JASNY, False); x2, y2 = U.osiowo(uu, z * 13.0 + 0 * f); b.pasmo(np.column_stack([x, y, wys]), np.column_stack([x2, y2, wys]), CIEPLE2, False); b.rura(np.column_stack([x, y, wys]) , 1.6, PORC, 6)
        for q, h0 in zip(sl[1:-1], gr[1:-1]):
            for a in (-1, 1): t_ = np.linspace(0, 1, 9); x, y = U.osiowo(q + a * (15 - 5 * t_), z * (20 + 12 * (1 - t_) ** 2)); b.rura(np.column_stack([x, y, h0 - 6 + (hh - 40 - prz * .42 - h0) * t_]), 9 - 3.5 * t_, PORC, 9)
    w = np.linspace(-20, 20, 7); A = np.stack(U.osiowo(ua + 0 * w, w), 1); ku.dodaj(A, np.broadcast_to(-U.D, A.shape), [(-4, hh + 2.6), (4, hh + 2), (10, g + .5)], w)
    b.obiekt('PN pień palmy', plan=True); _tafle('PN Wodne Schody', pasy); ku.obiekt('PN wodospady pnia')


# ═══ Miejsca ═══
def wille():
    """→ miejsca willi „Liść” i posesji: (x, g, wysokość bulwaru, kierunek X modelu; +Y modelu patrzy na wodę)."""
    W, B_ = [], []
    for i, s in U.LISCIE:
        S, N, r, t, dl = os_liscia(i, s, 900); od = [q[:3] for q in odcinki(i) if q[2] > 0]; kon = []
        for a, b, k in od:                                                   # sklej odcinki tego samego poziomu
            if kon and kon[-1][2] == k: kon[-1] = (kon[-1][0], b, k)
            else: kon.append((a, b, k))
        kon.append((kon[-1][1], 1 - 190 / dl, 0))
        for a, b, k in kon:
            q = np.arange(a * dl + (56 if k < i + 1 else 40), b * dl - 44, 60.0); j = np.clip(np.rint(q / dl * 899).astype(int), 0, 899); j = j[r[j] >= 75]
            if not len(j): continue
            for z in (1, -1): w = z * (r[j] - 28); p = S[j] + N[j] * w[:, None]; ku = N[j] * z; h = np.full(len(j), float(U.h_pietra(k))) if k else teren.h(p[:, 0], p[:, 1]); W.append(np.column_stack([p, h, np.arctan2(ku[:, 0], -ku[:, 1]), np.full(len(j), k)]))
        T = S[-1] - S[-8]; c = S[-1] - T / np.linalg.norm(T) * 92; B_.append((*c, float(teren.h(*c)[0]) - 2.5, math.atan2(T[1], T[0])))
    for a, b in U.WYSPY_FALOCHRONU:                                          # wewnętrzny brzeg falochronu: willa z widokiem na liście
        f = np.radians(np.arange(a + 4.5, b - 4, 1.27)); c = (np.degrees(f) - a) / (b - a); rr = U.R_FALOCHRONU - U.SZER_FALOCHRONU * (.70 + .30 * np.sin(PI * c)) + 62; x, g = U.osiowo(rr * np.cos(f), rr * np.sin(f)); ku = -(np.cos(f)[:, None] * U.D + np.sin(f)[:, None] * U.V); W.append(np.column_stack([x, g, teren.h(x, g), np.arctan2(ku[:, 0], -ku[:, 1]), np.full(len(f), -1)]))
    return np.concatenate(W), np.array(B_)
