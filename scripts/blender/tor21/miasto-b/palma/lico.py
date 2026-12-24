# PALMA · lico tarasów: łańcuch modułów o wspólnym przekroju (88 m, trzy kondygnacje), naroże, czoło z grotą, przelew, przyczółek i czoło Wodnych Schodów.
# Końce wszystkich modułów mają ten sam przekrój i zachodzą na siebie o ZAKL, więc łuk nie zostawia szczelin; każdy moduł jest zamknięty z boków.
# Profil: o — metry na zewnątrz linii lica, z — metry nad lustrem u stopy. Obrys zgadza się z projektem (palma.py: _tarasy).
import math
import numpy as np
from siatka import *
import ksztalt as K

ZAKL = .5
KRZYWIZNA = -.40e-3                                  # średnie wygięcie krawędzi liścia (wklęsłe): reszta to < 1 m w stopie i kryje ją zakładka
ILE, COF, H1 = 3, 11.0, (K.WYS_LICA - 3) / 3         # kondygnacje, cofnięcie, wysokość jednej
TYL = K.TYL_LICA
SZYBA = [22.0 - k * COF for k in range(ILE)]         # odsunięcie szkła kondygnacji
DOL = [3.0 + k * H1 for k in range(ILE)]
# odmiana: wychylenie okapu [m] i liczba fal na każdej kondygnacji, środki basenów na tarasach, udział zieleni
ODMIANY = dict(a=dict(fala=((5.5, 1, 0), (3.0, 2, 0), (1.2, 1, 0)), baseny=((0, -9),), ziel=.75), b=dict(fala=((2.2, 2, 0), (6.5, 1, 0), (.6, 2, 0)), baseny=((1, 8),), ziel=.60),
               c=dict(fala=((6.8, 1, .35), (1.5, 1, 0), (1.4, 1, 0)), baseny=((0, 10), (1, -10)), ziel=.70), d=dict(fala=((1.2, 1, 0), (4.6, 1, -.4), (.9, 1, 0)), baseny=(), ziel=.88))


class Prosta:
    """Linia lica stałej krzywizny (dodatnia: wypukła na zewnątrz). x — droga po linii, wynik w osiach modelu (lico −Y)."""
    def __init__(self, dl, kr): self.dl, self.kr = dl, kr
    def __call__(self, x, o):
        x, o = np.broadcast_arrays(np.asarray(x, float), np.asarray(o, float))
        if abs(self.kr) < 1e-7: return np.stack([x, -o], -1)
        R = 1 / self.kr; return np.stack([(R + o) * np.sin(x / R), R - (R + o) * np.cos(x / R)], -1)
    def n(self, x): a = np.asarray(x, float) * self.kr; return np.stack([np.sin(a), -np.cos(a)], -1)


class Luk:
    """Czoło progu pnia: pół elipsy, końce prostopadłe do osi pnia."""
    def __init__(self):
        f = np.linspace(-math.pi / 2, math.pi / 2, 900); P = np.stack([K.PIEN * np.sin(f), K.GLEB_CZOLA * (1 - np.cos(f))], 1); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); self.d, self.P, self.dl = d - d[-1] / 2, P, d[-1]; N = jedn(np.stack([np.sin(f) / K.PIEN, -np.cos(f) / K.GLEB_CZOLA], 1)); self.N = N
    def n(self, x): x = np.asarray(x, float); return jedn(np.stack([np.interp(x, self.d, self.N[:, k]) for k in (0, 1)], -1))
    def __call__(self, x, o):
        x, o = np.broadcast_arrays(np.asarray(x, float), np.asarray(o, float)); z = np.maximum(np.abs(x) - self.dl / 2, 0) * np.sign(x); n = self.n(x); t = np.stack([-n[..., 1], n[..., 0]], -1); return np.stack([np.interp(x, self.d, self.P[:, k]) for k in (0, 1)], -1) + n * o[..., None] + t * z[..., None]


def loft(b, m, x, prof):
    """Przekrój wzdłuż linii `m`. prof: [(o, z, barwa pasma do następnego albo None, gładko?)]; o i z to liczby albo tablice po x."""
    R = []
    for o, z, *_ in prof: R.append(np.concatenate([m(x, o), np.broadcast_to(np.asarray(z, float), x.shape)[:, None]], 1))
    n2 = m.n(x); NP = []
    for A, B in zip(R, R[1:]):
        o0, o1 = (((q[:, :2] - m(x, 0 * x)) * n2).sum(1) for q in (A, B)); spodz = np.column_stack([n2 * (B[:, 2] - A[:, 2])[:, None], o0 - o1]); s = np.gradient((A + B) / 2, axis=0); n = np.cross(s, B - A); n = np.where((n * spodz).sum(1, keepdims=True) < 0, -n, n); zl = np.linalg.norm(n, axis=1, keepdims=True); NP.append(jedn(np.where(zl > 1e-6, n, spodz)))
    for i, (A, B) in enumerate(zip(R, R[1:])):
        c = prof[i][2]
        if c is None: continue
        g0, g1 = len(prof[i]) > 3 and prof[i][3], len(prof[i + 1]) > 3 and prof[i + 1][3]; na = jedn(NP[i] + NP[i - 1]) if g0 and i else NP[i]; nb = jedn(NP[i] + NP[i + 1]) if g1 and i + 1 < len(NP) else NP[i]; b.pasmo(A, B, c, na, nb)
    return R


def zamknij(b, m, x, prof, strona, c=JASNY):
    """Boczna ściana modułu: od przekroju w głąb do płaszczyzny TYL."""
    n = m.n(np.float64(x)); t = np.array([-n[1], n[0], 0]) * strona; P = [np.array([*m(np.float64(x), np.float64(o)), z]) for o, z, *_ in prof]; T = [np.array([*m(np.float64(x), np.float64(TYL)), z]) for _, z, *_ in prof]
    for i in range(len(P) - 1):
        if abs(P[i + 1][2] - P[i][2]) > .05: b.czworokaty([[P[i], P[i + 1], T[i + 1], T[i]]], c, t)


def _pudla(b, m, x, o, z, W, c, **k):
    """Pudła w osiach linii: W = (wzdłuż, w głąb, wysokość)."""
    x, o, z = np.broadcast_arrays(*(np.atleast_1d(np.asarray(q, float)) for q in (x, o, z))); n = m.n(x); b.pudla(np.column_stack([m(x, o), z]), W, c, np.arctan2(n[:, 0], -n[:, 1]), **k)


def buduj(m, poziom=0, ziarno=0, fala=((0, 1, 0),) * 3, baseny=(), ziel=.7, grota=0.0, przelew=0.0, woda_z=0.0, meble=True, krok=5.0, zakl=ZAKL, plaza=True, schody=False):
    """Jeden moduł. grota — pół szerokości niszy ze skałą za spadającą wodą, przelew — pół szerokości koryta w promenadzie, woda_z — poziom gruntu u stopy."""
    b = Siatka(); g = los(31, ziarno); p = m.dl / 2 + zakl; kret = float(np.arccos(np.clip(m.n(np.float64(-p)) @ m.n(np.float64(p)), -1, 1))); n = max((math.ceil(2 * p / krok), max(2, math.ceil(p / 12), math.ceil(kret / .30)), max(1, math.ceil(kret / .60)))[poziom], 1); x = np.linspace(-p, p, n + 1); xs = (x[1:] + x[:-1]) / 2; bok = np.clip((p - zakl - np.abs(x)) / 1e-9, 0, 1)
    if n < 2: x = np.array([-p, p]); xs = np.zeros(1); bok = np.zeros(2)
    wg = np.abs(xs) < grota; wp = np.abs(xs) < przelew
    def wych(k): a, w, f = fala[k]; u = np.clip((x + p - zakl) / (2 * (p - zakl)), 0, 1); u = u + f * u * (1 - u); return a * np.sin(math.pi * w * u) ** 2 * bok
    def wyb(a, c): return np.where(wg[:, None], np.asarray(a, float), np.asarray(c, float))
    # ── Przekrój ──
    prof = [(46.0, -3.0, PIASEK), (34.0, 3.0, KREM)]
    for k in range(ILE):
        o, z, gora = SZYBA[k], DOL[k], k == ILE - 1; f = wych(k) if poziom < 2 else 0 * x + fala[k][0] * .45; e = o + 5 + f; zc = z + H1 * ((.46, .43, .40)[poziom] if gora else .56); zs = z + H1 * .60; pas = LINIA if gora else CIEPLE2 if poziom < 2 else KREM; L_ = np.repeat(g.random(n // 2 + 1) < ziel, 2)[:n]
        prof += [(o, z, wyb(TON, OKNA)), (o, zc, wyb(SKALA, pas)), (o, zs, SPOD)]
        if poziom == 0: prof += [(e, zs, JASNY), (e + 1.5, zs + 1.9, JASNY, True), (e + 1.5, zs + 5.4, JASNY, True), (e + .4, zs + 6.9, SPOD), (e - .9, zs + 6.9, CIEPLE if gora else OKNA), (e - .9, zs + 9.2, SPOD), (e + .5, zs + 9.2, JASNY), (e + .5, z + H1, JASNY), (e - .6, z + H1, None)]
        elif poziom == 1: prof += [(e, zs, JASNY), (e + 1.5, zs + 6.4, CIEPLE if gora else JASNY)] + ([(e + .8, zs + 9.0, JASNY)] if gora else []) + [(e + .4, z + H1, None)]
        else: prof += [(e + 1.2, zs + 5.0, (.80, .56, .30, .61) if gora else JASNY), (e, z + H1, None)]
        ob = [q for q in prof]; prof[-1] = (*prof[-1][:2], (np.where(L_[:, None], np.asarray(ZIELEN, float), np.asarray(DREWNO if poziom == 0 else KREM, float)) if not gora else JASNY)) if poziom else (*prof[-1][:2], DREWNO if not gora else KREM)
    if poziom == 0: prof += [(3.4, K.WYS_LICA, KREM), (0.4, K.WYS_LICA, DREWNO), (-2.2, K.WYS_LICA, KREM), (-6.0, K.WYS_LICA, OGROD), (-11.0, K.WYS_LICA, KREM), (TYL, K.WYS_LICA, None)]
    else: prof += [(-4.0, K.WYS_LICA, OGROD if poziom == 1 else KREM), (TYL, K.WYS_LICA, None)]
    if poziom == 2: prof = [q for q in prof if q[2] is not SPOD]
    if przelew and poziom < 2:                                               # koryto wody w promenadzie
        i0 = next(i for i, q in enumerate(prof) if np.ndim(q[0]) == 0 and q[0] in (3.4, -4.0) and q[1] == K.WYS_LICA)
        for i in range(i0 - 1, len(prof) - 1): q = prof[i]; prof[i] = (q[0], q[1], np.where(wp[:, None], np.asarray(WODA, float), np.broadcast_to(np.asarray(q[2], float), (n, 4))), *q[3:])
    loft(b, m, x, prof)
    if poziom < 2:
        for e, z in ((-p, -1), (p, 1)): i = 0 if z < 0 else -1; zamknij(b, m, e, [(np.broadcast_to(np.asarray(o, float), x.shape)[i], zz) for o, zz, *_ in prof], z)
    if poziom: return b
    # ── Piętra: stropy z balkonami i przegrody ──
    x3 = np.linspace(-p, p, max(2, math.ceil(p / 10)) + 1); xo = np.linspace(-p, p, max(2, round(2 * p / 10)) + 1)[1:-1]; xo = xo[np.abs(xo) > grota + 1]
    for k in range(ILE):
        for j in range(1, 4 if k < ILE - 1 else 3):
            z = DOL[k] + j * 3.95; loft(b, m, x3, [(SZYBA[k], z - .3, SPOD), (SZYBA[k] + 2.0, z - .3, KREM), (SZYBA[k] + 2.0, z + .35, SPOD), (SZYBA[k], z + .35, None)])
        _pudla(b, m, xo, SZYBA[k] + 1.1, DOL[k], (.5, 2.2, H1 * (.46 if k == ILE - 1 else .56) + .3), KAMIEN, bez='dgy')
    # ── Tarasy: donice z żywopłotem, zwisy, baseny, parasole ──
    xg = np.linspace(-p + zakl, p - zakl, max(3, round(2 * p / 5)) + 1); czyste = max(grota, przelew)
    for k in range(ILE - 1):
        ek = SZYBA[k] + 5 + np.interp(xg, x, wych(k)); z = DOL[k] + H1
        for a in range(0, len(xg) - 2, 2):
            if g.random() < ziel and abs(xg[a + 1]) > czyste + 5:
                q = slice(a, a + 3); zywoplot(b, np.column_stack([m(xg[q], ek[q] - 2.2), np.full(3, z)]), 2.4, 1.9, ZIELEN, ziarno * 7 + k * 3 + a)
                for c in (a, a + 1):                                         # zwisy przez okap: nierówna firanka
                    u = np.linspace(xg[c], xg[c + 1], 6) + np.array([0, *g.uniform(-.3, .3, 4), 0]); d = np.array([1.2, *g.uniform(2.0, 5.6, 4), 1.2]); eo = np.interp(u, xg, ek) + 1.75; P = np.column_stack([m(u, eo), z - d]); G = np.column_stack([m(u, eo - 1.1), np.full(6, z + .35)]); b.pasmo(G, P, [barwa(ZWIS, v) for v in g.uniform(.8, 1.25, 5)], np.column_stack([m.n(u), [.3] * 6]))
        zas = [float(q) for kk, q in baseny if kk == k]
        if meble:
            for q in np.arange(-p + 6, p - 5, 11.0) + g.uniform(-1, 1):
                if abs(q) < czyste + 4 or any(abs(q - w) < 11 for w in zas): continue
                parasol(b, (*m(np.float64(q), SZYBA[k] + 1.6 + g.uniform(-1, .5)), z), 2.5, 2.9, TKANINY[g.integers(0, 4)], 5)
    for k, q in baseny:
        s = Siatka(); basen(s, -7.5, 7.5, -2.6, 2.6, 0.0, 1.1); nn = m.n(np.float64(q)); b.dodaj(s, math.atan2(nn[0], -nn[1]), (*m(np.float64(q), SZYBA[k] + 1.2), DOL[k] + H1))
    # ── Promenada na koronie: balustrada z mosiężną poręczą, ogród ──
    xk = x if grota == 0 and przelew == 0 else None
    for a0, a1 in (((-p, p),) if xk is not None else ((-p, -czyste), (czyste, p))):
        q = np.linspace(a0, a1, max(2, round((a1 - a0) / 10)) + 1); loft(b, m, q, [(3.9, K.WYS_LICA, BIEL), (3.9, K.WYS_LICA + .95, MOSIADZ), (3.4, K.WYS_LICA + .95, BIEL), (3.4, K.WYS_LICA, None)]); zywoplot(b, np.column_stack([m(q, -8.4), np.full(len(q), K.WYS_LICA)]), 3.0, 1.7, OGROD, ziarno + 5)
    if meble:                                                                # latarnie i ławki na promenadzie
        q = np.arange(-p + 10, p - 5, 20.0); q = q[np.abs(q) > czyste + 2]
        for a in q: c = m(np.float64(a), np.float64(2.6)); b.toczona((*c, K.WYS_LICA), [(.2, 0, MOSIADZ), (.14, 5.4, None)], 3); b.toczona((*c, K.WYS_LICA + 5.2), [(.05, 0, CIEPLE), (.75, .5, CIEPLE), (.05, 1.0, None)], 5)
        if len(q): _pudla(b, m, q + 7, -4.2, K.WYS_LICA, (5, 1.1, .7), DREWNO)
    if plaza and meble and woda_z == 0:
        for q in np.arange(-p + 7, p - 6, 13.0): parasol(b, (*m(np.float64(q + g.uniform(-2, 2)), 37.6), 1.2), 2.3, 2.8, TKANINY[g.integers(0, 4)], 5)
    if grota:                                                                # nisza za wodą: porcelanowe żebra, półki, niecka u stopy
        zeb = np.linspace(-grota, grota, 5 if grota < 20 else 8)
        for q in zeb:
            kr = abs(abs(q) - grota) < .1; P = [(31.0 if kr else 25.5, 3.0), (24.0 if kr else 16.0, DOL[1] + 4), (14.0 if kr else 7.0, DOL[2] + 4), (8.2 if kr else 4.6, K.WYS_LICA - 1.0)]; s = 1.6 if kr else .8; r = np.array([m(np.float64(q), np.float64(o)) for o, _ in P]); nn = m.n(np.float64(q)); t = np.array([-nn[1], nn[0]]); Z = np.array([z for _, z in P]); w = np.array([m(np.float64(q), np.float64(SZYBA[0] if z < DOL[1] else SZYBA[1] if z < DOL[2] else SZYBA[2])) for _, z in P])
            for zn in (-1, 1): b.pasmo(np.column_stack([r + t * s * zn, Z]), np.column_stack([w + t * s * zn, Z]), JASNY, (*(t * zn), 0))
            b.pasmo(np.column_stack([r - t * s, Z]), np.column_stack([r + t * s, Z]), CIEPLE if kr else JASNY, (*nn, .35))
        if woda_z >= 0:                                                      # niecka z białym brzegiem, do której spada woda
            f = np.linspace(-math.pi / 2, math.pi / 2, 13); gx, go = grota + 5, 22.0; ob = lambda d: np.column_stack([m((gx + d) * np.sin(f), 32.0 + (go + d) * np.cos(f)), np.zeros(13)]); W, Z = ob(0), ob(1.8); no = np.column_stack([np.sin(f), -np.cos(f), 0 * f]); h = np.array([0, 0, woda_z]); b.pasmo(Z + h - (0, 0, 2), Z + h + (0, 0, 1.6), BIEL, no); b.pasmo(Z + h + (0, 0, 1.6), W + h + (0, 0, 1.6), BIEL, (0, 0, 1)); b.pasmo(W + h + (0, 0, 1.6), W + h + (0, 0, .9), CIEPLE2, -no); S = np.array([*m(np.float64(0), np.float64(30.0)), woda_z + .95]); b.trojkaty([[S, W[i] + h + (0, 0, .95), W[i + 1] + h + (0, 0, .95)] for i in range(12)], WODA, (0, 0, 1))
    if schody:                                                               # dwa ciągi schodów po bokach wody: po trzy biegi na kondygnację
        for zn in (-1, 1):
            for k in range(ILE):
                for j in range(3):
                    z0 = DOL[k] + j * H1 / 3; z1 = z0 + H1 / 3; a, c = (36.0, 56.0) if (j + k) % 2 else (56.0, 36.0); o = SZYBA[k] + 8.8; q = np.linspace(a, c, 5) * zn; q = q if q[0] < q[-1] else q[::-1]; zz = np.interp(np.abs(q), sorted((a, c)), [z0, z1] if a < c else [z1, z0]); D = [np.column_stack([m(q, o + d), zz + h]) for d, h in ((-1.6, .3), (1.6, .3), (1.6, 1.4), (1.6, -.9), (-1.6, -.9))]; nn = np.column_stack([m.n(q), 0 * q])
                    b.pasmo(D[0], D[1], PIASKOWIEC, (0, 0, 1)); b.pasmo(D[2], D[3], BIEL, nn); b.pasmo(D[3], D[4], SPOD, (0, 0, -1)); b.pasmo(D[1], D[2], BIEL, -nn)
                    b.pudla([[*m(np.float64(c * zn), np.float64(o)), z1 - .9]], (6.0, 4.4, 1.2), BIEL, float(np.arctan2(*(m.n(np.float64(c * zn)) * (1, -1)))))
    if meble:                                                                # palmy i krzewy w donicach tarasów i w ogrodzie promenady
        D = []
        for k in range(ILE - 1):
            q = np.arange(-p + 4, p - 3, 7.5) + g.uniform(-2, 2, len(np.arange(-p + 4, p - 3, 7.5))); q = q[(np.abs(q) > czyste + 5) & (g.random(len(q)) < ziel)]; D.append(np.column_stack([m(q, SZYBA[k] + 2.6 + np.interp(q, x, wych(k))), np.full(len(q), DOL[k] + H1)]))
        q = np.arange(-p + 5, p - 4, 9.0); q = q[np.abs(q) > czyste + 2]; D.append(np.column_stack([m(q, -8.4), np.full(len(q), K.WYS_LICA)])); b.drzewa = np.concatenate(D)
    return b


def przyczolek(poziom=0):
    """Porcelanowa płetwa na końcu czoła tarasu, przy koronie progu: zamyka przekrój lica i trzyma latarnię."""
    b = Siatka(); H = 93.0; n = (12, 5, 2)[poziom]; z = H - (H + 4) * np.linspace(0, 1, n + 1) ** .8; o = 12.4 + 36.6 * ((H - z) / (H + 4)) ** 1.5; s = 4.6; w = -10.0
    for zn in (-1, 1): b.pasmo(np.column_stack([0 * z + zn * s, -o, z]), np.column_stack([0 * z + zn * s, 0 * z - w, z]), JASNY, (zn, 0, 0))
    dz, do = np.gradient(z), np.gradient(o); no = jedn(np.column_stack([0 * z, dz, do])); no = np.where(no[:, 1:2] > 0, -no, no); xk = (-s, -.9, .9, s) if poziom < 2 else (-s, s)
    for i, (a, c) in enumerate(zip(xk, xk[1:])): b.pasmo(np.column_stack([0 * z + a, -o, z]), np.column_stack([0 * z + c, -o, z]), CIEPLE if i == 1 else JASNY, no)
    b.czworokaty([[(-s, -12.4, H), (s, -12.4, H), (s, -w, H), (-s, -w, H)]], KREM, (0, 0, 1)); b.czworokaty([[(-s, -w, H), (s, -w, H), (s, -w, 74), (-s, -w, 74)]], JASNY, (0, 1, 0))
    if poziom < 2: b.toczona((0, -4.0, H), [(3.4, 0, BIEL), (3.4, 1.4, CIEPLE), (3.0, 6.2, BIEL), (4.2, 6.6, BIEL), (3.4, 8.0, MOSIADZ), (0.01, 11.5, None)], (10, 5)[poziom])
    if poziom == 0:
        for q in np.linspace(.12, .82, 7): i = q * n; zz, oo = np.interp(i, range(n + 1), z), np.interp(i, range(n + 1), o); b.pudla([[0, -(oo + .2), zz - .5]], (2 * s + 1.0, 1.4, 1.0), MOSIADZ)
    return b


def zestaw():
    """→ {id: ([siatki poziomów], opis)}"""
    w = {}; pr = Prosta(K.MODUL, KRZYWIZNA)
    for j, (n, o) in enumerate(ODMIANY.items()): w[f'lico_{n}'] = [buduj(pr, p, j + 1, **o) for p in range(3)]
    plaska = ((3.0, 1, 0), (2.0, 1, 0), (.8, 1, 0)); w['lico_przelew'] = [buduj(pr, p, 11, ((0, 1, 0), (0, 1, 0), (0, 1, 0)), przelew=15.0, ziel=.8) for p in range(3)]
    w['lico_naroze'] = [buduj(Prosta(K.R_NAROZA * math.pi / 2, 1 / K.R_NAROZA), p, 17, plaska, ziel=.7, krok=4.4, zakl=1.3) for p in range(2)] + [buduj(Prosta(K.R_NAROZA * math.pi / 2, 1 / K.R_NAROZA), 2, 17, plaska, zakl=1.3)]
    w['lico_czolo'] = [buduj(Prosta(K.MODUL, 0.0), p, 23, ziel=.8, grota=16.5, przelew=16.5, woda_z=8.0, krok=3.4) for p in range(3)]
    w['lico_filar'] = [przyczolek(p) for p in range(3)]
    lk = Luk(); w['wodne_schody'] = [buduj(lk, p, 29, ((2.4, 4, 0), (3.2, 6, 0), (.8, 4, 0)), ziel=.75, grota=29.0, przelew=29.0, woda_z=8.0, krok=5.6, schody=True, meble=True, plaza=False) for p in range(3)]
    return w


if __name__ == '__main__':
    for n, s in zestaw().items(): print(n, [q.ile for q in s])
