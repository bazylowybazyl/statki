# PALMA · wierzch: ogrody liści z basenem, ścieżkami i mostkami, brzegi z plażą, pień z wodą środkiem, wyspa szczytu. Każde piętro liścia to osobny
# model wstawiony raz (obrót 0), więc krawędzie idą dokładnie po linii lica, a poziom szczegółów zmienia się piętrami.
import functools
import json
import math
import numpy as np
from siatka import *
import ksztalt as K
from ksztalt import U

_D = json.loads((K.PROJEKT.parents[4] / 'assets/terra-nova/tor21-drzewa/drzewa.json').read_text(encoding='utf-8'))['gatunki']
GAT, PROM = {q['nazwa']: i for i, q in enumerate(_D)}, np.array([q['promien'] for q in _D])
PALMY = dict(palma=5, daktylowiec=3.2, bananowiec=.6, krzew=.7)
OGRODY = dict(palma=3, krzew=3, kwitnace=.8, bananowiec=1)
Z = np.array([0, 0, 1.])
MIESZ = (.25, .27, .17, 0.)                          # z daleka: trawnik z promenadą
TRAWY = np.array([(.050, .118, .026, 0.), (.066, .140, .032, 0.), (.078, .152, .040, 0.), (.056, .128, .034, 0.)])


def drzewa(P, wys, mix, g):
    """Punkty (n × 3) → wiersze `opis['drzewa']`."""
    P = np.asarray(P, float).reshape(-1, 3); n = len(P)
    if not n: return np.zeros((0, 10))
    p = np.array(list(mix.values()), float); i = g.choice([GAT[k] for k in mix], n, p=p / p.sum()); w = wys * g.uniform(.8, 1.25, n) * np.where(i == GAT['krzew'], .42, 1); t = g.uniform(.8, 1.25, n)[:, None] * np.stack([g.uniform(.92, 1.15, n), np.ones(n), g.uniform(.82, 1.0, n)], 1); return np.column_stack([P, w, w * PROM[i], g.uniform(0, 6.28, n), i, t])


def z_dala_od_willi(P, s0, r=30.0):
    """Maska punktów modelu (względem s0), które nie wchodzą w willę."""
    W = K.wille(); P = np.asarray(P, float); return ((P[:, None, 0] + s0[0] - W[None, :, 0]) ** 2 + (P[:, None, 1] + s0[1] - W[None, :, 1]) ** 2).min(1) > r * r


class Teren:
    """Układ wzdłuż osi: (q — droga, w — bok ku licu) → punkty modelu względem środka `s0`."""
    def __init__(self, wez, s0): self.wez, self.s0 = wez, np.asarray(s0, float)
    def p(self, q, w, z=0.0):
        q, w, z = np.broadcast_arrays(*(np.asarray(v, float) for v in (q, w, z))); S, _, N, _ = self.wez(q); return np.concatenate([S + N * w[..., None] - self.s0, z[..., None]], -1)
    def pas(self, b, q, w0, w1, z, c, z1=None, n=None):
        A, B = self.p(q, w0, z), self.p(q, w1, z if z1 is None else z1); b.pasmo(A, B, c, Z if n is None else n)
    def sciana(self, b, q, w, z0, z1, c, zwrot):
        """Pionowa ściana wzdłuż osi; zwrot: +1 patrzy ku licu, −1 w drugą stronę."""
        _, _, N, _ = self.wez(np.asarray(q, float)); b.pasmo(self.p(q, w, z0), self.p(q, w, z1), c, np.column_stack([N * zwrot, 0 * q]))
    def kat(self, q): _, T, _, _ = self.wez(np.asarray(q, float)); return np.arctan2(T[..., 1], T[..., 0])


def niecka(b, t, q, w, z, poziom, kon=(True, True), sz=9.0, deska=True):
    """Basen wzdłuż osi: lustro pół szerokości w (tablica), biały brzeg ze światłem, pokład z drewna, promenada."""
    w = np.broadcast_to(np.asarray(w, float), q.shape); h = .5
    if poziom == 2: t.pas(b, q, -w - 2.2 - sz, w + 2.2 + sz, z + .1, KREM); t.pas(b, q, -w, w, z + h, WODA); return
    for s in (-1, 1): b.tafla(t.p(q, s * w, z + h), t.p(q, 0 * w, z + h), WODA, WODA_C)
    for s in (-1, 1):
        if poziom == 0:
            t.sciana(b, q, s * w, z + h, z + 1.0, CIEPLE2, -s); t.pas(b, q, s * w, s * (w + 2.2), z + 1.0, BIEL); t.sciana(b, q, s * (w + 2.2), z, z + 1.0, BIEL, s)
        else: t.pas(b, q, s * w, s * (w + 2.2), z + 1.0, BIEL)
        e = w + 2.2 + sz * .45; l = .5 if poziom == 0 else 1.1; t.pas(b, q, s * (w + 2.2), s * e, z + .12, DREWNO if deska else KREM); t.pas(b, q, s * e, s * (e + l), z + .12, CIEPLE2); t.pas(b, q, s * (e + l), s * (w + 2.2 + sz), z + .10, KREM)
    if poziom == 0:
        for e, zn in ((0, -1), (-1, 1)):
            if not kon[e]: continue
            qe = q[e]; a = w[e]; W = np.linspace(-a - 2.2, a + 2.2, 9); D = np.sqrt(np.maximum((a + 2.2) ** 2 - W ** 2, 0)) * .42 * zn; P, R = t.p(qe + 0 * W, W, z + 1.0), t.p(qe + D, W, z + 1.0); b.pasmo(P, R, BIEL, Z); r = R - P; b.pasmo(R, R - Z, BIEL, np.column_stack([jedn(r[:, :2] + 1e-6 * zn), 0 * W + .01])); b.czworokaty([[P[0], P[-1], P[-1] - Z * .5, P[0] - Z * .5]], CIEPLE2, -r[4])


def krag(b, c, j):
    """Okrągły placyk: ścieżka, biały murek, w środku sadzawka albo kwiaty."""
    f = np.linspace(0, 2 * math.pi, 13); k = np.column_stack([np.cos(f), np.sin(f), 0 * f]); b.pasmo(c + k * 6.2, c + k * 8.2, KREM, Z); b.pasmo(c + k * 6.2 + Z * .5, c + k * 5.4 + Z * .5, BIEL, Z); b.pasmo(c + k * 6.2, c + k * 6.2 + Z * .5, BIEL, k); b.wielokat((c + k * 5.4 + Z * .4)[:-1], WODA if j % 3 else KWIATY[j // 3 % 3], Z)


def mostek(b, t, q, a, z, szer=4.4):
    """Łukowa kładka nad basenem, a — pół rozpiętości."""
    W = np.linspace(-a, a, 9); h = z + .6 + 4.2 * (1 - (W / a) ** 2); d = lambda e, dz: t.p(np.full(9, q + e), W, h + dz); s = szer / 2; T = t.p(q + 1, 0) - t.p(q, 0); T = T / np.linalg.norm(T)
    b.pasmo(d(-s, 0), d(s, 0), DREWNO, Z); b.pasmo(d(-s, -.9), d(s, -.9), SPOD, -Z)
    for e in (-1, 1): b.pasmo(d(e * s, -.9), d(e * s, .1), BIEL, T * e); b.pasmo(d(e * s, .1), d(e * s, 1.1), MOSIADZ, T * e); b.pasmo(d(e * s, .1), d(e * s, 1.1), BIEL, -T * e)


def brzeg(b, t, q, w, s, dz_w, poziom, konce=True, plaza=True):
    """Brzeg bez lica: murek z linią światła i plaża schodząca pod lustro. w — krawędź, s = ±1 strona, dz_w — lustro względem ogrodu."""
    w = np.broadcast_to(np.asarray(w, float), q.shape); pr = [(-8, 0, KREM), (-4.6, 0, KREM)] + ([(-4.0, 0, BIEL), (-4.0, 1.0, BIEL), (-3.2, 1.0, BIEL)] if poziom == 0 else []) + [(-3.2, -.1, CIEPLE2), (-3.2, -1.9, PIASEK), (4.0, -3.6, PIASEK), (20.0, dz_w + .4, PIASEK), (36.0, dz_w - 3, None)]
    if not plaza: pr = pr[:-4] + [(-3.2, -1.9, KAMIEN), (-2.4, dz_w + .9, BIEL), (-.4, dz_w + .9, KAMIEN), (-.2, dz_w - 4, None)]        # nabrzeże z ławą tuż nad wodą
    R = [t.p(q, s * (w + o), z) for o, z, _ in pr]; _, _, N, _ = t.wez(q)
    for A, B, (o0, z0, c), (o1, z1, _) in zip(R, R[1:], pr, pr[1:]): b.pasmo(A, B, c, np.column_stack([N * s * (z0 - z1), np.full(len(q), float(o1 - o0))]))
    if konce and poziom < 2:
        T = t.p(q + 1, 0) - t.p(q, 0)
        for e, zn in ((0, -1), (-1, 1)):
            P = [r[e] for r in R]
            for i in range(len(P) - 1): b.czworokaty([[P[i], P[i + 1], (*P[i + 1][:2], dz_w - 3.2), (*P[i][:2], dz_w - 3.2)]], PIASEK, T[e] * zn)


@functools.lru_cache(None)
def _wille(i, s):
    """Willa → (q na osi, bok ±, poziom)."""
    w = {}
    for a, z in U.LISCIE:
        L = K.lisc(a, z); kon = K.pietra(a); kon = kon + [(kon[-1][1], 1 - 190 / L.dl, 0)]; lista = []
        for c, d, k in kon:
            q = np.arange(c * L.dl + (56 if k < a + 1 else 40), d * L.dl - 44, 60.0); r = L.wez(q)[3]; q = q[r >= 75]; lista.append((k, q))
        w[a, z] = lista
    return w[i, s]


def pietro(i, s, k, a, c, poziom):
    """Ogród jednego piętra liścia; zero w środku osi, z = 0 na poziomie ogrodu."""
    L = K.lisc(i, s); g = los(61, i, s + 1, k); qa, qc = a * L.dl, c * L.dl; pierwsze = a == 0
    od = lambda v: float(np.interp(v, np.abs(U.w_osi(L.S[:700, 0], L.S[:700, 1])[1]), L.q[:700])); qb0 = qa + 52           # od(v): gdzie oś liścia mija |v|
    if pierwsze: qa = max(0.0, min(K.u_na_linii(L)[0], od(K.PIEN - 26)) - 14); qb0 = max(od(K.PIEN + 22), qa + 60)           # grunt zaczyna się pod pniem, basen dopiero za nim
    s0 = L.wez((qa + qc) / 2)[0]; t = Teren(L.wez, s0); b = Siatka(); qk = qc - K.CZOLO; q1 = qk + 2.0; krok = (20.0, 60.0, 240.0)[poziom]; q = np.linspace(qa, qk - K.R_NAROZA, max(2, math.ceil((qk - K.R_NAROZA - qa) / krok)) + 1) if qk - K.R_NAROZA - qa > 12 else np.array([qa])
    nr = np.sin(np.linspace(0, math.pi / 2, (9, 4, 2)[poziom])) * (K.R_NAROZA - .6); qn = qk - K.R_NAROZA + nr; q = np.unique(np.round(np.concatenate([q, qn]), 3)); q = q[np.concatenate([[True], np.diff(q) > .4])]; r = L.wez(q)[3]
    def przod(q):                                                             # krawędź od lica: przy końcu piętra łuk naroża
        r = L.wez(q)[3]; e = np.maximum(q - (qk - K.R_NAROZA), 0); re = float(L.wez(max(qk - K.R_NAROZA, qa))[3]); return np.where(e > 0, re - K.R_NAROZA + np.sqrt(np.maximum(K.R_NAROZA ** 2 - e ** 2, 0)), r)
    # Przód bez lica: gdy zatoka z przodu ma ten sam poziom, zamiast tarasów jest brzeg z plażą.
    lico = [(x * L.dl, y * L.dl) for x, y, top, low in L.odcinki if top == k and low < top]; ql = min((x for x, _ in lico), default=qc); ql = qa if ql <= qa + 1 else ql; w1 = przod(q); w0 = r
    dz = (q[1:] + q[:-1]) / 2; dzialka = np.floor((dz - a * L.dl) / 60).astype(int); mk = lambda z: TRAWY[los(62, i, s + 1, k, z).integers(0, 4, dzialka.max() + 2)[dzialka]]
    if poziom < 2:
        t.pas(b, q, 32.0, np.maximum(w1 - 1.5, 32.0), -.15, mk(1)); t.pas(b, q, -32.0, -np.maximum(w0 - 7.8, 32.5), -.15, mk(2)); t.pas(b, q, -32.2, 32.2, -.15, KREM)
    else: t.pas(b, q, 30.0, np.maximum(w1 - 1.5, 30.0), -.15, OGROD); t.pas(b, q, -30.0, -np.maximum(w0 - 7.8, 30.5), -.15, OGROD); t.pas(b, q, -30, 30, -.15, KREM)
    def poza_pniem(q_, r_, zn):                                               # murek liścia zaczyna się przy krawędzi pnia; dalej przecinałby jego kanał
        if not pierwsze: return q_, r_
        x = np.linspace(q_[0], q_[-1], 900); P = L.wez(x); v = U.w_osi(*(P[0] + P[2] * (zn * P[3])[:, None]).T)[1]; v = v * np.sign(v[-1]); j = int(np.argmax(v >= K.PIEN - 3)); m = q_ > x[j] + .5
        return np.append(x[j], q_[m]), np.append(np.interp(x[j], q_, r_), r_[m])
    brzeg(b, t, *poza_pniem(np.append(q, qc + 4), np.append(r, r[-1]), -1), -1, -8.0, poziom)
    if ql > qa + 2:
        qb = np.linspace(qa, ql + 4, max(2, math.ceil((ql + 4 - qa) / krok)) + 1); brzeg(b, t, *poza_pniem(qb, L.wez(qb)[3], 1), 1, -8.0, poziom)
    # Basen środkiem piętra i koryto do krawędzi czoła.
    b0 = qb0; b1 = qk + K.TYL_LICA + .6; mokre = b1 - b0 > 60
    if mokre:
        qq = np.unique(np.concatenate([np.linspace(b0, b1 - 34, max(2, math.ceil((b1 - 34 - b0) / krok)) + 1), [b1 - 24, b1 - 14, b1]])); ww = np.interp(qq, [b1 - 34, b1 - 14], [U.NERW, 16.5]); niecka(b, t, qq, ww, 0.0, poziom, (True, False))
    else: t.pas(b, np.array([max(b1 - 30, qa), b1]), -16.5, 16.5, .4, WODA)
    D = []; will = [q_ for kk, q_ in _wille(i, s) if kk == k]; will = will[0] if will else np.zeros(0)
    if poziom < 2 and len(will):
        S, T, N, rw = L.wez(will)
        for zn in (-1, 1):
            z0, z1 = zn * 32.0, zn * (rw - 47.0); m = np.abs(z1) > 33.5
            A, B = t.p(will, z0, .10), t.p(will, z1, .10); e = np.column_stack([T, 0 * will]) * (1.7 if poziom == 0 else 2.6); b.czworokaty(np.stack([A - e, A + e, B + e, B - e], 1)[m], KREM, Z)
            if poziom: continue
            for j, (qw, rr) in enumerate(zip(will, rw)):
                if pierwsze and qw < od(K.PIEN + (62 if zn < 0 else 30)): continue
                for x0, x1 in ((3.2, 27.0), (-27.0, -3.2)):                    # żywopłot wzdłuż promenady, przerwa na ścieżkę
                    x = np.linspace(x0, x1, 4); zywoplot(b, t.p(qw + x, zn * 34.0, -.1), 2.2, 1.5, OGROD, i * 100 + j * 4 + (x0 > 0))
                kon = rr - (16 if zn > 0 else 12)
                if kon > 44: x = np.linspace(36.0, kon, 4); zywoplot(b, t.p(np.full(4, qw + 30), zn * x, -.1), 2.0, 2.0, ZIELEN, i * 50 + j)
                if kon > 62:                                                   # krąg z sadzawką albo rabatą pośrodku działki
                    krag(b, t.p(qw + (15 if j % 2 else -15), zn * (36 + kon) / 2, .05), j + (zn > 0))
                for _ in range(3):                                             # rabaty
                    x, y = g.uniform(-24, 24), g.uniform(37, max(38, rr - 56)); x = x + 5 * np.sign(x); c = t.p(qw + x, zn * y, .06); f = np.linspace(0, 2 * math.pi, 7)[:-1]; u, v = g.uniform(2.2, 4.6), g.uniform(1.4, 2.8); b.wielokat(np.column_stack([c[0] + u * np.cos(f), c[1] + v * np.sin(f), np.full(6, c[2])]), KWIATY[g.integers(0, 3)], Z)
    if poziom == 0 and mokre:
        for q_ in np.arange(b0 + 70, b1 - 50, 170.0): mostek(b, t, q_, U.NERW + 5.5, 0.0)
        for q_ in np.arange(b0 + 14, b1 - 44, 15.0):                          # parasole na pokładzie przy basenie
            for zn in (-1, 1):
                if g.random() < .55: parasol(b, t.p(q_ + g.uniform(-3, 3), zn * (U.NERW + 4.4), .1), 2.3, 2.8, TKANINY[g.integers(0, 4)], 5)
    zewn = lambda P: np.abs(U.w_osi(P[:, 0] + s0[0], P[:, 1] + s0[1])[1]) > K.PIEN + 5 if pierwsze else np.ones(len(P), bool)
    if poziom == 0:                                                           # drzewa: szpaler przy basenie i na krawędziach, ogrody między willami
        q_ = np.arange(qa + 8, qk - 24, 8.6)
        for w_ in (U.NERW + 9.5, -U.NERW - 9.5): D.append(drzewa(t.p(q_, w_, 0.0), 12, PALMY, g))
        D.append(drzewa(t.p(q_, przod(q_) - 11.5, 0.0), 12, PALMY, g)); D.append(drzewa(t.p(q_, -L.wez(q_)[3] + 9.5, 0.0), 12, PALMY, g)); n = int((qk - qa) / .9); q_ = g.uniform(qa + 6, qk - 20, n); w_ = g.uniform(-1, 1, n) * (L.wez(q_)[3] - 12); m = np.abs(w_) > 36
        if len(will): m &= ~((np.abs(q_[:, None] - will[None]).min(1) < 24) & (np.abs(w_) > L.wez(q_)[3] - 50))
        D.append(drzewa(t.p(q_[m], w_[m], -.2), 10, OGRODY, g))
    D = np.concatenate(D) if D else None; return b, s0, (D[zewn(D)] if D is not None else None)


@functools.lru_cache(None)
def _grunt(i, s):
    """Wysokość gruntu na niskim końcu liścia z siatki co 12 m (uklad.wysokosc na pojedynczych punktach jest wolne)."""
    L = K.lisc(i, s); P = L.S[L.q > (K.pietra(i)[-1][1] * L.dl - 20)]; x = np.arange(P[:, 0].min() - 220, P[:, 0].max() + 232, 12.0); g = np.arange(P[:, 1].min() - 220, P[:, 1].max() + 232, 12.0); H = U.wysokosc(*np.meshgrid(x, g))
    def f(a, b): u, v = np.clip((a - x[0]) / 12, 0, len(x) - 1.001), np.clip((b - g[0]) / 12, 0, len(g) - 1.001); p, q = u.astype(int), v.astype(int); u, v = u - p, v - q; return (H[q, p] * (1 - u) + H[q, p + 1] * u) * (1 - v) + (H[q + 1, p] * (1 - u) + H[q + 1, p + 1] * u) * v
    return f


def koniec_liscia(i, s, poziom):
    """Niska wyspa na końcu liścia: basen z pokładem i ścieżki nad gruntem części „morze”; z = 0 na wysokości plaży."""
    L = K.lisc(i, s); g = los(63, i, s + 1); c = K.pietra(i)[-1][1] * L.dl; q0, q1 = c + 60, .955 * L.dl - 96; s0 = L.wez((q0 + q1) / 2)[0]; t = Teren(L.wez, s0); b = Siatka(); krok = (20.0, 60.0, 240.0)[poziom]; z = 1.4; q = np.linspace(q0, q1, max(2, math.ceil((q1 - q0) / krok)) + 1); S, _, N, r = L.wez(q)
    niecka(b, t, q, np.full(len(q), U.NERW - 1.0), z, poziom); a = U.NERW - 1 + 2.2 + 9.0
    if poziom < 2:
        for zn in (-1, 1): t.sciana(b, q, zn * a, z - 6, z + .1, KREM, zn)
        for e, zn in ((0, -1), (-1, 1)): W = np.array([-a, a]); T = t.p(q[e] + 1, 0) - t.p(q[e], 0); qk = q[e] + zn * 10; P = t.p(np.full(2, qk), W, z + .1); R = t.p(np.full(2, q[e]), W, z + .1); b.czworokaty([[P[0], P[1], R[1], R[0]]], KREM, Z); b.czworokaty([[P[0], P[1], P[1] - Z * 6, P[0] - Z * 6]], KREM, T * zn)
    # Ścieżki idą po gruncie z uklad.py.
    D = []; will = [q_ for kk, q_ in _wille(i, s) if kk == 0]; will = will[0] if will else np.zeros(0); hz = lambda P: _grunt(i, s)(P[..., 0] + s0[0], P[..., 1] + s0[1]) - U.H_PLAZY
    if poziom < 2:
        T = L.wez(will)[1]
        for zn in (-1, 1):
            for j, q_ in enumerate(will):
                rr = float(L.wez(q_)[3]); w_ = np.linspace(a, rr - 46, 3)
                if w_[-1] < a + 3: continue
                if poziom: continue
                if rr - 52 > a + 14: sr = t.p(q_ + (15 if j % 2 else -15), zn * (a + rr - 48) / 2); sr[2] = float(hz(sr)) + .35; krag(b, sr, j + (zn > 0))
                P = t.p(np.full(3, q_), zn * w_); P[:, 2] = np.maximum(hz(P), -1.2) + .35; P[0, 2] = max(P[0, 2], z + .05); e = np.array([*T[j], 0]) * 1.7; b.pasmo(P - e, P + e, KREM, Z)
                for x0, x1 in ((3.2, 27.0), (-27.0, -3.2)): x = np.linspace(x0, x1, 4); Q = t.p(q_ + x, zn * (a + 2.2)); Q[:, 2] = np.maximum(hz(Q), -1.2) - .1; zywoplot(b, Q, 2.4, 1.7, OGROD, i * 90 + j * 3 + (x0 > 0))
    if poziom == 0:
        for q_ in np.arange(q0 + 60, q1 - 30, 170.0): mostek(b, t, q_, U.NERW + 4.5, z)
        def sadz(q_, w_, wys, mix): P = t.p(q_, w_); P[:, 2] = hz(P) - .2; D.append(drzewa(P, wys, mix, g))
        for zn in (-1, 1):
            q_ = np.arange(c + 55, L.dl - 120, 8.6); r_ = L.wez(q_)[3]; P = t.p(q_, zn * (U.NERW + 8.5), z + .1); m = (q_ > q0) & (q_ < q1); D.append(drzewa(P[m], 12, PALMY, g)); sadz(q_, zn * (r_ - 4.5), 12, PALMY)
        n = int((L.dl - c) / 1.0); q_ = g.uniform(c + 50, L.dl - 30, n); w_ = g.uniform(-1, 1, n) * (L.wez(q_)[3] - 5); m = (np.abs(w_) > a + 3) & (q_ < L.dl - 165) | (q_ > L.dl - 30)
        if len(will): m &= ~((np.abs(q_[:, None] - will[None]).min(1) < 24) & (np.abs(w_) > L.wez(q_)[3] - 50))
        sadz(q_[m], w_[m], 10, OGRODY)
    return b, s0, (np.concatenate(D) if D else None)


# ═══ Pień ═══
def _os(u): u = np.asarray(u, float); n = u.shape + (2,); return K.xy(np.stack([u, 0 * u], -1)), np.broadcast_to(U.D, n), np.broadcast_to(U.V, n), U.pol_pnia(u)


def pien(k, poziom):
    """Taras pnia nr k (1 … 8) od czoła do następnego progu; z = 0 na poziomie ogrodu."""
    ua = U.poczatek_pnia(k); ub = U.poczatek_pnia(k + 1) + 74 if k < 8 else U.U_SZCZYT - U.SZCZYT_A + 40; g = los(64, k); s0 = _os((ua + ub) / 2)[0]; t = Teren(_os, s0); b = Siatka(); krok = (20.0, 60.0, 200.0)[poziom]
    f = np.linspace(0, math.pi / 2, (12, 6, 3)[poziom]); ul = ua + K.GLEB_CZOLA * (1 - np.cos(f)); uu = np.concatenate([ul, np.linspace(ul[-1], ub, max(2, math.ceil((ub - ul[-1]) / krok)) + 1)[1:]]); pol = np.where(uu < ua + K.GLEB_CZOLA, K.PIEN * np.sqrt(np.clip(1 - ((ua + K.GLEB_CZOLA - uu) / K.GLEB_CZOLA) ** 2, 0, 1)), K.PIEN)
    a = np.minimum(pol, 44.0); ogr = np.minimum(pol, 62.0); zew = np.minimum(pol, 80.0)
    if poziom < 2: 
        t.pas(b, uu, -a, a, -.1, KREM)
        for zn in (-1, 1): t.pas(b, uu, zn * a, zn * ogr, -.1, OGROD); t.pas(b, uu, zn * ogr, zn * zew, -.1, KREM); t.pas(b, uu, zn * zew, zn * pol, -.1, OGROD)
    else: t.pas(b, uu, -a, a, -.1, KREM); t.pas(b, uu, a, pol, -.1, MIESZ); t.pas(b, uu, -a, -pol, -.1, MIESZ)
    # Brzeg do zatoki tam, gdzie woda stoi prawie równo z tarasem: za liściem k − 1 aż do następnego czoła.
    for s in (-1, 1):
        L = K.lisc(k - 1, s); u0 = K.u_na_linii(L, -1.0)[1] - 6; u1 = U.poczatek_pnia(k + 1) + K.GLEB_CZOLA + 6 if k < 8 else ub - 2
        if u1 - u0 > 12: q = np.linspace(u0, u1, max(2, math.ceil((u1 - u0) / krok)) + 1); brzeg(b, t, q, np.full(len(q), K.PIEN + 6), s, -8.0, poziom, False, False)
    b0, b1 = ua + 36, ub - (74 + 24 if k < 8 else 40); q = np.unique(np.concatenate([[ua + 14.6, ua + 24], np.linspace(b0, b1, max(2, math.ceil((b1 - b0) / krok)) + 1)])); niecka(b, t, q, np.interp(q, [ua + 14, ua + 36], [26.0, K.KANAL]), 0.0, poziom, (False, True), 10.0)
    D = []
    if poziom == 0:
        for q_ in np.arange(b0 + 60, b1 - 30, 120.0): mostek(b, t, q_, K.KANAL + 5.5, 0.0)
        for zn in (-1, 1):
            for e in np.arange(b0 + 6, b1 - 20, 40.0):
                x = np.linspace(e, e + 30, 4)
                for w_, sz, col in ((45.5, 2.4, OGROD), (61.0, 2.2, ZIELEN)):
                    Q = t.p(x, zn * w_, -.1)
                    if z_dala_od_willi(Q, s0).all(): zywoplot(b, Q, sz, 1.6, col, int(e) % 97)
            for q_ in np.arange(b0 + 8, b1 - 8, 14.0):
                if g.random() < .6: parasol(b, t.p(q_, zn * (K.KANAL + 4.6), .1), 2.3, 2.8, TKANINY[g.integers(0, 4)], 5)
            for w_ in (39.0, 53.0): Q = t.p(np.arange(b0, b1, 13.0), zn * w_, 0); D.append(drzewa(Q[z_dala_od_willi(Q, s0)], 14, PALMY, g))
    return b, s0, (np.concatenate(D) if D else None)


def bulwar(nr, poziom, ile=4):
    """Bulwar na wodzie od zapory do pierwszego czoła: nabrzeże ze światłem, dwa trawniki, woda środkiem; z = 0 na poziomie promenady (h 28)."""
    u0, u1 = -4640.0, U.poczatek_pnia(1) + 74.0; e = np.linspace(u0, u1, ile + 1); a, c = e[nr], e[nr + 1]; g = los(65, nr); s0 = _os((a + c) / 2)[0]; t = Teren(_os, s0); b = Siatka(); krok = (20.0, 60.0, 200.0)[poziom]; q = np.linspace(a, c, max(2, math.ceil((c - a) / krok)) + 1); w = U.pol_pnia(q); hw = U.H_WODY - (U.H_BULWARU + 6)
    for zn in (-1, 1):
        N = np.column_stack([np.broadcast_to(U.V, (len(q), 2)) * zn, 0 * q]); up = N + Z * .6
        pr = [(34, hw - 3, PIASEK, 1), (4, hw + 5, OKNA if poziom < 2 else KREM, 0), (.8, -3.6, CIEPLE, 0), (.8, -1.6, JASNY, 0), (1.6, -1.6, JASNY, 0), (1.6, .1, KREM, 2), (-7, .0, OGROD, 2), (-20, .0, KREM, 2)]
        if poziom == 2: pr = [pr[0], pr[1], (.8, -2.4, KREM, 2)]
        for (o0, z0, col, r), (o1, z1, *_) in zip(pr, pr[1:]): b.pasmo(t.p(q, zn * (w + o0), z0), t.p(q, zn * (w + o1), z1), col, up if r == 1 else N if r == 0 else Z)
        t.pas(b, q, zn * (w - 20) if poziom < 2 else zn * (w + .8), zn * 41.0, 0.0, TRAWA if poziom == 2 else OGROD); t.pas(b, q, zn * 41.0, 0.0, 0.0, KREM)
        if poziom == 0: b.pasmo(t.p(q, zn * (w + 1.2), .1), t.p(q, zn * (w + 1.2), 1.1), BIEL, N); b.pasmo(t.p(q, zn * (w + 1.0), .1), t.p(q, zn * (w + 1.0), 1.1), BIEL, -N); b.pasmo(t.p(q, zn * (w + 1.2), 1.1), t.p(q, zn * (w + 1.0), 1.1), MOSIADZ, Z)
    m0, m1 = max(a, -3600.0), min(c, U.poczatek_pnia(1) - 52.0); D = []
    if m1 - m0 > 60: niecka(b, t, np.linspace(m0, m1, max(2, math.ceil((m1 - m0) / krok)) + 1), np.full(max(2, math.ceil((m1 - m0) / krok)) + 1, K.KANAL), 0.0, poziom, (m0 == -3600.0, nr == ile - 1), 10.0)
    if poziom == 0:
        for q_ in np.arange(m0 + 80, m1 - 30, 160.0): mostek(b, t, q_, K.KANAL + 5.5, 0.0)
        for zn in (-1, 1):
            for x0 in np.arange(a + 4, min(c, U.poczatek_pnia(1) - 60) - 40, 44.0): x = np.linspace(x0, x0 + 34, 4); zywoplot(b, t.p(x, zn * 43.0, 0), 2.4, 1.6, OGROD, int(x0) % 91)
            for j, x0 in enumerate(np.arange(a + 22, min(c, U.poczatek_pnia(1) - 60) - 20, 44.0)):      # ścieżki w poprzek trawnika i placyki
                x = np.array([x0 - 1.8, x0 + 1.8]); wx = float(U.pol_pnia(x0)) - 20; t.pas(b, x, zn * 41, zn * wx, .08, KREM)
                if wx > 62: krag(b, t.p(x0 + 22, zn * (41 + wx) / 2, .08), j + (zn > 0))
            q_ = np.arange(a + 6, min(c, U.poczatek_pnia(1) - 60), 12.0)
            for w_ in (39.0, U.pol_pnia(q_) - 10): D.append(drzewa(t.p(q_, zn * w_, 0), 14, PALMY, g))
    return b, s0, (np.concatenate(D) if D else None)


def szczyt(poziom):
    """Wyspa hotelu „Grot i Fok”: nabrzeże dookoła, ogród z pierścieniem palm; środek jest gładki pod podłogę świetlną."""
    b = Siatka(); s0 = K.xy((U.U_SZCZYT, 0)); n = (72, 28, 12)[poziom]; f = np.linspace(0, 2 * math.pi, n + 1); hw = -8.0; g = los(66)
    def el(a, z): P = K.xy(np.stack([U.U_SZCZYT + (U.SZCZYT_A + a) * np.cos(f), (U.SZCZYT_B + a) * np.sin(f)], 1)) - s0; return np.column_stack([P, np.full(n + 1, z)])
    N = K.kier(np.stack([np.cos(f), np.sin(f)], 1)); no = np.column_stack([N, 0 * f]); pr = [(4.2, hw - 4, KAMIEN, 0), (4, hw + 1.2, BIEL, 2), (1, hw + 1.2, OKNA, 0), (1, -2.6, CIEPLE, 0), (1, -1.0, JASNY, 0), (2, -1.0, JASNY, 0), (2, 1.1, JASNY, 0), (1.2, 1.1, JASNY, 3), (1.2, .1, KREM, 2), (-8, .05, OGROD, 2), (-44, .05, KREM, 2), (-120, 0, KREM, 2), (-205, 0, None, 2)]
    if poziom: pr = [pr[1], pr[2], pr[3], (1, 0, KREM, 2), pr[9], pr[10], pr[12]]
    for (a, z, c, r), (a1, z1, *_) in zip(pr, pr[1:]): b.pasmo(el(a, z), el(a1, z1), c, {0: no, 1: no + Z * .6, 2: Z, 3: Z}[r])
    P = el(-205, 0)[:-1]; b.trojkaty([[P[j], P[(j + 1) % n], (0, 0, 0)] for j in range(n)], KREM, Z); D = None
    if poziom == 0:
        for j in range(0, n, 3): x = np.linspace(f[j], f[j] + .20, 4); Q = K.xy(np.stack([U.U_SZCZYT + (U.SZCZYT_A - 10) * np.cos(x), (U.SZCZYT_B - 10) * np.sin(x)], 1)) - s0; zywoplot(b, np.column_stack([Q, 0 * x]), 2.6, 1.7, ZIELEN, j)
        m = 620; x, r = g.uniform(0, 6.28, m), np.sqrt(g.uniform(.70, .93, m)); P = K.xy(np.stack([U.U_SZCZYT + 226 * r * np.cos(x), 204 * r * np.sin(x)], 1)) - s0; D = drzewa(np.column_stack([P, 0 * x]), 14, PALMY, g)
    return b, s0, D
