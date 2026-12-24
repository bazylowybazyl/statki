# PALMA · linie, na których stoją moduły: krawędzie liści, czoła tarasów, pień, korony progów, miejsca willi. Liczby wprost z uklad.py.
# „Linia lica” (odsunięcie o = 0): szkło najwyższej kondygnacji; stopa lica sięga o = 46, promenada do o = −14.
import functools
import math
import sys
from pathlib import Path
import numpy as np

PROJEKT = Path(__file__).resolve().parents[2] / 'koncepcje/miasto-rozrywki'
if str(PROJEKT) not in sys.path: sys.path.insert(0, str(PROJEKT))
import uklad as U  # noqa: E402

MODUL = 40.0                                         # długość modułu lica
R_NAROZA = 40.0                                      # promień naroża tarasu na linii lica
CZOLO = 6.0                                          # linia czoła tarasu leży tyle przed końcem piętra
PIEN = 96.0                                          # linia lica pnia: |v|
TYL_LICA = -14.0                                     # tylna krawędź promenady lica
GLEB_CZOLA = 52.0                                    # o ile czoło progu pnia wystaje łukiem w dół osi
KANAL = 28.0                                         # pół szerokości wody na pniu
WYS_LICA = U.DH + 8.0


def xy(uv, s=1): uv = np.asarray(uv, float); return np.stack(U.osiowo(uv[..., 0], s * uv[..., 1]), -1)
def kier(d, s=1): d = np.asarray(d, float); return d[..., :1] * U.D + s * d[..., 1:] * U.V
def obrot(n): return np.degrees(np.arctan2(n[..., 0], -n[..., 1]))      # kąt osi +X modelu, którego lico (−Y) patrzy w kierunku n
def jedn(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def h_g(k): return float(U.h_pietra(k))
def h_w(k): return float(U.h_basenu(k))


class Lisc:
    """Oś liścia (i, strona) co ok. 2 m: S — punkty (x, g), T ku czubkowi, N ku podstawie palmy (tam niższa zatoka), r — pół szerokości, q — droga."""
    def __init__(self, i, s):
        Q, d = U.os_uv(i, 160); n = 1400; q = np.linspace(0, d[-1], n); A = np.stack([np.interp(q, d, Q[:, k]) for k in (0, 1)], 1); T = np.gradient(A, axis=0); w = np.ones(41) / 41; T = np.stack([np.convolve(np.pad(T[:, k], 20, 'edge'), w, 'valid') for k in (0, 1)], 1); T = jedn(T)
        self.i, self.s, self.dl, self.q = i, s, float(d[-1]), q; self.uv = A; self.S, self.T = xy(A, s), kier(T, s); self.N = kier(np.stack([-T[:, 1], T[:, 0]], 1), s); self.r = U.szer(i, q); self.odcinki = odcinki(i)

    def wez(self, q):
        q = np.asarray(q, float); f = lambda a: np.stack([np.interp(q, self.q, a[:, k]) for k in (0, 1)], -1); return f(self.S), jedn(f(self.T)), jedn(f(self.N)), np.interp(q, self.q, self.r)

    def linia(self, q, bok=1.0, o=0.0):
        """Krawędź liścia: punkty i normalna na zewnątrz."""
        q = np.asarray(q, float); p = lambda z: (lambda S, T, N, r: S + N * (bok * r)[..., None])(*self.wez(z)); P = p(q); t = jedn(p(q + 3) - p(q - 3)); _, _, N, _ = self.wez(q); n = np.stack([-t[..., 1], t[..., 0]], -1); n = np.where((n * N * bok).sum(-1, keepdims=True) < 0, -n, n); return P + n * o, n


@functools.lru_cache(None)
def lisc(i, s): return Lisc(i, s)


@functools.lru_cache(None)
def odcinki(i):
    """Podniesiona część liścia → [(od, do, poziom wierzchu, poziom zatoki przed licem)] w udziałach długości."""
    t = np.unique(np.concatenate([[0.0], U.progi(i) if i else [], U.progi(i + 1)])); w = []
    for a, b in zip(t, t[1:]):
        m = (a + b) / 2; top, low = int(U.poziom_zatoki(i + 1, m)), int(U.poziom_zatoki(i, m)) if i else 0
        if w and w[-1][2:] == (top, low): w[-1] = (w[-1][0], float(b), top, low)
        else: w.append((float(a), float(b), top, low))
    return tuple(w)


def pietra(i):
    """Poziomy liścia sklejone → [(od, do, poziom)], na końcu niska wyspa (poziom 0)."""
    w = []
    for a, b, k, _ in odcinki(i):
        if k <= 0: continue
        if w and w[-1][2] == k: w[-1] = (w[-1][0], b, k)
        else: w.append((a, b, k))
    return w


def _na_lisciach(u):
    """Metry w głąb każdego liścia w punktach linii lica pnia (strona +1)."""
    w = []
    for i in range(U.N_LISCI): d, b = U.na_lisciu(u, 0 * u + PIEN + 3, i); w.append(np.where(d >= 0, U.szer(i, np.clip(d, 0, U.dlugosc(i))) - np.abs(b), -1e3))
    return w


def u_na_linii(L, bok=1.0):
    """Droga na liściu, na której jego krawędź wychodzi z lica pnia (|v| = PIEN)."""
    P, _ = L.linia(L.q[:500], bok); _, v = U.w_osi(P[:, 0], P[:, 1]); j = int(np.argmax(v * L.s > PIEN)); return float(L.q[j]), float(U.w_osi(P[j, 0], P[j, 1])[0])


# ═══ Łańcuch modułów lica ═══
def podziel(q0, q1):
    """Środki i mnożniki długości modułów na odcinku prawie prostym."""
    d = q1 - q0
    if d < .6: return []
    n = max(1, round(d / MODUL)); return [(q0 + d * (j + .5) / n, d / n / MODUL) for j in range(n)]


def lico():
    """→ moduły [(id, x, g, h, obrót, mnożnik długości, ziarno)]."""
    M = []; g = np.random.default_rng(21); ost = [-1]
    def odmiana():
        w = [j for j in range(4) if j != ost[0]]; ost[0] = int(g.choice(w)); return f'lico_{"abcd"[ost[0]]}'
    def modul(id_, p, n, h, sx=1.0): M.append((id_, float(p[0]), float(p[1]), h, float(obrot(np.asarray(n, float))), sx, len(M) % 97))
    def odcinek(f, q0, q1, h, przelewy=()):
        """f(q) → (punkt, normalna) na linii lica; droga q w metrach. `przelewy` — środki wodospadów przez lico."""
        lista, od = [], q0
        for z in przelewy:
            p, k = max(od, z - 20), min(z + 20, q1 + 8); p = od if p - od < 14 else p; k = q1 if abs(q1 - k) < 14 else k
            if k - p < 22: continue
            lista += [(*w, 0) for w in podziel(od, p)] + [((p + k) / 2, (k - p) / MODUL, 1)]; od = k
        for q, sx, pr in lista + [(*w, 0) for w in podziel(od, q1)]:
            a, b = f(q - sx * MODUL / 2)[0], f(q + sx * MODUL / 2)[0]; sr = f(q)[0]; dl = float(np.linalg.norm(b - a)); c = (a + b) / 2; c = c * .5 + sr * .5; t = jedn(b - a); nn = f(q)[1]; no = np.array([-t[1], t[0]]); no = no if no @ nn > 0 else -no
            modul('lico_przelew' if pr else odmiana(), c, no, h, dl / MODUL)
    for i, s in U.LISCIE:
        L = lisc(i, s); q_pnia = u_na_linii(L)[0]
        for nr, (a, c, top, low) in enumerate(L.odcinki):
            if top <= low: continue
            h = h_w(low); qa, qc = a * L.dl, c * L.dl; q0 = q_pnia - 4 if nr == 0 else qa - 6; q1 = qc - CZOLO - R_NAROZA; f = lambda q: L.linia(np.float64(q)); odcinek(f, q0, q1, h, np.arange(qa + 110, qc - 60, 330.0))
            # Naroże i czoło tarasu: naroże po stronie lica, dalej prosto w poprzek liścia aż do przyczółka przy progu zatoki.
            S, T, N, r = L.wez(qc - CZOLO); r0 = float(r); hc = h_g(top) - WYS_LICA; Pf, nf = L.linia(np.float64(max(q1, q0 - 30))); O = Pf - nf * R_NAROZA; S = S + T * ((O - S) @ T + R_NAROZA); r = float((O - S) @ N) + R_NAROZA; n2 = jedn(T + nf); naroze = O + n2 * R_NAROZA; modul('lico_naroze', naroze, n2, hc)
            modul('lico_czolo', S, T, hc)
            fc = lambda q: (S + N * q, T); odcinek(fc, 20.0, r - R_NAROZA, hc); odcinek(fc, -(r0 - 1.0), -20.0, hc); modul('lico_filar', S - N * r0, T, hc)
    for k in range(1, 9):                                                    # pień: czoło progu łukiem, boki do pierwszego lica liścia
        ua = U.poczatek_pnia(k); hc = h_g(k) - WYS_LICA; modul('wodne_schody', xy((ua, 0)), -U.D, hc)
        for s in (-1, 1): up = u_na_linii(lisc(k - 1, s))[1]; f = lambda u: (xy((u, PIEN), s), s * U.V); odcinek(f, ua + GLEB_CZOLA, up + 4, h_w(k - 1))
    # Gdzie liść jest już niżej niż pień, a jeszcze się z nim styka (ostatnia para, 12° od osi): ściana pnia stoi na jego tarasach i chowa się za koroną progu.
    u = np.arange(U.poczatek_pnia(1) + 60, U.U_SZCZYT - U.SZCZYT_A, 4.0); o = U.opisz(u, 0 * u + PIEN + 3); p = U.poziom_pnia(u); t = np.where(o['krawedz'] > 0, U.poziom_zatoki(np.argmax(_na_lisciach(u), 0) + 1, o['t']), p)
    for w in range(1, 8):
        m = np.flatnonzero(np.diff(np.concatenate([[0], (p - t >= w).astype(int), [0]])))
        for a, b in zip(m[::2], m[1::2]):
            for s in (-1, 1): odcinek(lambda q, s=s: (xy((q, PIEN), s), s * U.V), u[a] - 8, u[b - 1] + 32, h_g(int(p[a])) - WYS_LICA - U.DH * (w - 1))
    return M


# ═══ Progi zatok: linie stałego pola wysokości ═══
def _tnij(T, k):
    f = T[:, :, 2] >= k; n = f.sum(1); w, odc = [T[n == 3]], []
    for ile in (1, 2):
        q = T[n == ile]
        if not len(q): continue
        i = (f[n == ile] if ile == 1 else ~f[n == ile]).argmax(1); r = np.arange(len(q)); a, b, c = q[r, i], q[r, (i + 1) % 3], q[r, (i + 2) % 3]
        def e(p, z): d = z[:, 2:3] - p[:, 2:3]; return p + (z - p) * np.clip((k - p[:, 2:3]) / np.where(np.abs(d) < 1e-9, 1e-9, d), 0, 1)
        ab, ac = e(a, b), e(a, c); odc.append(np.stack([ab, ac], 1)[:, :, :2]); w += [np.stack([a, ab, ac], 1)] if ile == 1 else [np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]
    return np.concatenate(w), (np.concatenate(odc) if odc else np.zeros((0, 2, 2)))


def _lancuchy(E):
    kl = lambda p: (round(float(p[0]) * 8), round(float(p[1]) * 8)); s, pkt = {}, {}
    for a, b in E:
        x, y = kl(a), kl(b)
        if x == y: continue
        pkt[x], pkt[y] = a, b; s.setdefault(x, []).append(y); s.setdefault(y, []).append(x)
    w, byl = [], set()
    for p in [q for q in s if len(s[q]) == 1] + list(s):
        if p in byl: continue
        l = [p]; byl.add(p)
        while True:
            n = [q for q in s[l[-1]] if q not in byl]
            if not n: break
            l.append(n[0]); byl.add(n[0])
        if len(l) > 2: w.append(np.array([pkt[q] for q in l]))
    return w


@functools.lru_cache(None)
def progi():
    """Korony progów po stronie +1 → [dict(nj, k, l (n × 2: u, v), N ku niższej wodzie, q droga, mok: czy w tym miejscu leje się woda)]. Punkty co ok. 9 m."""
    kr = 13.0; u, v = np.arange(-2300, 3330, kr), np.arange(0, 2560, kr); X, G = np.meshgrid(u, v); o = U.opisz(X, G); idx = np.arange(X.size).reshape(X.shape); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); j = o['j'].ravel(); jt = j[T]; ok = (jt.min(1) == jt.max(1)) & (jt.min(1) > 0); T, jt = T[ok], jt[ok, 0]
    kraw = np.maximum(o['krawedz'], o['grani']); ok = kraw.ravel()[T].min(1) < 22; T, jt = T[ok], jt[ok]; W = np.stack([X.ravel(), G.ravel(), o['pole'].ravel()], 1); w = []
    def pole(p): a, b = np.clip(np.rint((p[:, 0] + 2300) / kr).astype(int), 0, X.shape[1] - 1), np.clip(np.rint(p[:, 1] / kr).astype(int), 0, X.shape[0] - 1); return o['pole'][b, a], kraw[b, a]
    for nj in range(1, 9):
        t = W[T[jt == nj]]
        for k in range(1, nj + 1):
            t, E = _tnij(t, k)
            for l in _lancuchy(E):
                d = np.concatenate([[0], np.linalg.norm(np.diff(l, axis=0), axis=1).cumsum()]); n = max(3, int(d[-1] / 9)); q = np.linspace(0, d[-1], n); l = np.stack([np.interp(q, d, l[:, z]) for z in (0, 1)], 1)
                for _ in range(4): l[1:-1] = (l[:-2] + 2 * l[1:-1] + l[2:]) / 4
                tn = jedn(np.gradient(l, axis=0)); N = np.stack([-tn[:, 1], tn[:, 0]], 1); N = N if np.median(pole(l + 14 * N)[0] - pole(l - 14 * N)[0]) < 0 else -N; m = pole(l)[1] < 9
                if m.sum() < 3 or d[-1] < 45: continue
                a0, a1 = np.nonzero(m)[0][[0, -1]]; l, N, q = l[a0:a1 + 1], N[a0:a1 + 1], q[a0:a1 + 1] - q[a0]
                kol = U.fbm(np.where(l[:, 0] > U.U_SZCZYT - 60, 60 + 2.6 * np.arctan2(l[:, 0] - U.U_SZCZYT + 60, l[:, 1]), l[:, 0] / 150), 0 * q + .4, 2, 17) if nj == 8 else np.ones(len(l)); w.append(dict(nj=nj, k=k, l=l, N=N, q=q, mok=kol > .47))
    return w


@functools.lru_cache(None)
def akwedukt():
    """(u początku na szczycie, u końca w stoku, h lustra, słupy u, grunt pod słupami)."""
    ua, hh = U.U_SZCZYT + U.SZCZYT_A - 14, h_g(8) + 6; w = np.arange(3300, 6000, 20.0); gr = U.wysokosc(*U.osiowo(w, 0 * w)); ub = float(w[np.argmax(gr > hh + 30)]) + 40; sl = np.linspace(ua + 40, ub - 40, 7); return ua, ub, hh, sl, U.wysokosc(*U.osiowo(sl, 0 * sl))


def _na_gruncie(x, g): return U.wysokosc(x, g)


@functools.lru_cache(None)
def wille():
    """Miejsca 986 willi „Liść” (x, g, h, obrót, skala, ziarno): lico −Y ku wodzie. Układ z projektu (palma.py: wille)."""
    W = []
    for i, s in U.LISCIE:
        L = lisc(i, s); q9 = np.linspace(0, L.dl, 900); S, T, N, r = L.wez(q9); kon = pietra(i); kon = kon + [(kon[-1][1], 1 - 190 / L.dl, 0)]
        for a, b, k in kon:
            q = np.arange(a * L.dl + (56 if k < i + 1 else 40), b * L.dl - 44, 60.0); j = np.clip(np.rint(q / L.dl * 899).astype(int), 0, 899); j = j[r[j] >= 75]
            if not len(j): continue
            for z in (1, -1): p = S[j] + N[j] * (z * (r[j] - 28))[:, None]; h = np.full(len(j), h_g(k)) if k else _na_gruncie(p[:, 0], p[:, 1]); W.append(np.column_stack([p, h, obrot(N[j] * z)]))
    for a, b in U.WYSPY_FALOCHRONU:
        f = np.radians(np.arange(a + 4.5, b - 4, 1.27)); c = (np.degrees(f) - a) / (b - a); rr = U.R_FALOCHRONU - U.SZER_FALOCHRONU * (.70 + .30 * np.sin(math.pi * c)) + 62; p = xy(np.stack([rr * np.cos(f), rr * np.sin(f)], 1)); W.append(np.column_stack([p, _na_gruncie(p[:, 0], p[:, 1]), obrot(-(np.cos(f)[:, None] * U.D + np.sin(f)[:, None] * U.V))]))
    W = np.concatenate(W); u, v = U.w_osi(W[:, 0], W[:, 1]); m = (np.abs(v) < 74) & (u > U.poczatek_pnia(1)) & (u < U.U_SZCZYT)
    W[m, :2] = xy(np.stack([u[m], np.sign(v[m]) * 74], 1))                    # u nasady liści: willa odsuwa się od wody i promenady pnia
    return np.column_stack([W, np.ones(len(W)), np.arange(len(W))])


def posesje():
    """Miejsca 16 posesji na końcach liści: oś X ku czubkowi, jak w projekcie."""
    W = []
    for n, (i, s) in enumerate(U.LISCIE): L = lisc(i, s); S, T, _, _ = L.wez(L.dl); c = S - T * 92; W.append((*c, float(_na_gruncie(np.array([c[0]]), np.array([c[1]]))[0]) - 2.5, math.degrees(math.atan2(T[1], T[0])), .95, n))
    return np.array(W)
