# ŁODZIE I ŻAGLÓWKI NA LAGUNIE PALMA NOVA, razem z rozstawieniem. Czysty numpy. Wzór części dla eksportu zestawu (`../eksport.py`).
# Miejsca jak w koncepcji (`zycie.ruch`): tylko na wodzie z `uklad.lad`, regaty w czterech polach.
import json
import math
from pathlib import Path
import numpy as np
import uklad as U

PI = math.pi
BIEL, GRANAT, KORAL, MORSKA = (.74, .70, .62, 0.), (.030, .055, .105, 0.), (.62, .13, .065, 0.), (.045, .27, .30, 0.)
DREWNO, ZLOTO, SZYBA, SPOD = (.300, .175, .085, 0.), (.52, .335, .13, .17), (.020, .036, .047, .50), (.035, .040, .048, 0.)
CIEPLA, LAMPA, BASEN, PLOTNO, ZAGIEL = (1.0, .58, .23, .81), (1.0, .74, .46, .85), (.045, .52, .58, .52), (.72, .68, .60, 0.), (.80, .775, .72, 0.)


class Bryla:
    """Zbieracz trójkątów z normalnymi: siatki prostokątne gładkie, ściany płaskie."""
    def __init__(self): self.p, self.n, self.k, self.uv = [], [], [], []

    def _dodaj(self, p, n, c, uv=None):
        p, n = np.asarray(p, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3); t = p.reshape(-1, 3, 3); w = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); dobre = np.linalg.norm(w, axis=1) > 1e-7
        zle = (w * n.reshape(-1, 3, 3).mean(1)).sum(1) < 0; i = np.arange(len(p)).reshape(-1, 3); i[zle] = i[zle][:, ::-1]; i = i[dobre].ravel(); c = np.broadcast_to(np.asarray(c, float), (len(p), 4))
        self.p.append(p[i]); self.n.append(n[i]); self.k.append(c[i])

    def plat(self, P, c, na_zewnatrz=None, ostre=False):
        """Siatka punktów (u, v, 3). `na_zewnatrz` — punkt, od którego normalne mają patrzeć (domyślnie środek płata)."""
        P = np.asarray(P, float); A, B, C, D = P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]; q = np.cross(C - A, D - B)
        N = np.zeros_like(P); [np.add.at(N, (slice(a, a + len(q)), slice(b, b + q.shape[1])), q) for a in (0, 1) for b in (0, 1)]
        if ostre: nq = q / np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-9); nA = nB = nC = nD = nq
        else: N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); nA, nB, nC, nD = N[:-1, :-1], N[1:, :-1], N[1:, 1:], N[:-1, 1:]
        if na_zewnatrz is not None:
            s = np.sign(((A + B + C + D) / 4 - np.asarray(na_zewnatrz, float)) * q).sum(-1, keepdims=True) if False else np.where((((A + B + C + D) / 4 - np.asarray(na_zewnatrz, float)) * q).sum(-1, keepdims=True).sum() < 0, -1.0, 1.0); nA, nB, nC, nD = (n * s for n in (nA, nB, nC, nD))
        c = np.asarray(c, float); c = np.broadcast_to(c, (*A.shape[:2], 4)) if c.ndim == 1 else c; T = lambda *w: np.stack(w, 2).reshape(-1, 3); cc = np.repeat(c.reshape(-1, 4), 6, 0)
        self._dodaj(T(A, B, C, A, C, D), T(nA, nB, nC, nA, nC, nD), cc)

    def sciana(self, Q, c, n=None):
        """Wielokąt wypukły (k × 3) jako wachlarz."""
        Q = np.asarray(Q, float); t = np.stack([np.broadcast_to(Q[0], Q[1:-1].shape), Q[1:-1], Q[2:]], 1); w = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]).sum(0); w = np.asarray(n, float) if n is not None else w; w = w / max(np.linalg.norm(w), 1e-9); self._dodaj(t, np.broadcast_to(w, (len(t) * 3, 3)), c)

    def pudlo(self, x0, x1, y0, y1, z0, z1, c, gora=None):
        V = lambda x, y, z: (x, y, z); self.sciana([V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)], gora or c, (0, 0, 1)); self.sciana([V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1)], c, (0, -1, 0)); self.sciana([V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), V(x0, y1, z1)], c, (0, 1, 0)); self.sciana([V(x0, y0, z0), V(x0, y1, z0), V(x0, y1, z1), V(x0, y0, z1)], c, (-1, 0, 0)); self.sciana([V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), V(x1, y0, z1)], c, (1, 0, 0))

    def rura(self, S, r, c, n=6):
        S = np.asarray(S, float); T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.cross(T, (0, 0, 1.0)); m = np.linalg.norm(u, axis=1, keepdims=True); u = np.where(m > .05, u / np.maximum(m, 1e-9), (1.0, 0, 0)); w = np.cross(u, T); f = np.linspace(0, 2 * PI, n + 1); r = np.broadcast_to(np.asarray(r, float), (len(S),)); K = np.cos(f)[None, :, None] * u[:, None] + np.sin(f)[None, :, None] * w[:, None]; P = S[:, None] + r[:, None, None] * K
        A, B, C, D = P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]; a, b, d, e = K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, 1:]; T_ = lambda *q: np.stack(q, 2).reshape(-1, 3); self._dodaj(T_(A, B, C, A, C, D), T_(a, b, d, a, d, e), c)

    def siatka(self): return dict(poz=np.concatenate(self.p).astype(np.float32), nor=np.concatenate(self.n).astype(np.float32), kol=np.concatenate(self.k).astype(np.float32), uv=None)


def obrys(a, b, y, n, dziob=2.6, rufa=6.0):
    """Zamknięty obrys nadbudówki w planie: tępa rufa w x = a, smukły dziób w x = b, pół szerokości y. Od dziobu lewą burtą (y > 0) ku rufie."""
    t = np.linspace(0, 1, n); s = np.sin(t * PI / 2); x = a + (b - a) * (1 - s ** 1.15 * (1 - .0)); w = y * np.clip(1 - (1 - t) ** dziob, 0, 1) ** .62 * (1 - .10 * np.clip((t - .8) / .2, 0, 1) ** rufa); L = np.stack([x, w], 1); return np.concatenate([L, (L * (1, -1))[::-1]])


def kondygnacja(b, a, c, y, z, h, n, dach=1.06, pochyl=.22, okap=.7, barwa=BIEL):
    """Piętro nadbudówki: biały pas, pochylone szkło dookoła, biały dach z okapem i ciepłą linią pod nim."""
    s = np.array([(a + c) / 2, 0]); dl = c - a; R = lambda k, z_, dx=0.0: np.column_stack([(obrys(a, c, y, n) - s) * (1 - (1 - k) * .35, k) + s + (dx, 0), np.full(2 * n, z_)]); zam = lambda q: np.concatenate([q, q[:1]]); sr = (*s, z + h / 2)
    P = lambda *w: np.stack([zam(q) for q in w], 1)
    b.plat(P(R(1, z), R(.985, z + h * .24)), barwa, sr); b.plat(P(R(.985, z + h * .24), R(1 - pochyl, z + h * .80, -dl * .03)), SZYBA, sr); b.plat(P(R(1 - pochyl, z + h * .80, -dl * .03), R(1 - pochyl, z + h * .83, -dl * .03)), CIEPLA, sr)
    g, w = R(dach - pochyl * .55, z + h * .86, -dl * .02), R(dach - pochyl * .8, z + h, -dl * .025); d = R(1 - pochyl, z + h * .83, -dl * .03); b.plat(P(d, g), SPOD, (*s, z + h * 3)); b.plat(P(g, w), barwa, sr); q = w; b.plat(np.stack([q[:n], q[n:][::-1]], 1), barwa, (*s, z - 50)); return z + h


def lodz(i, poziom=0):
    """Łódź motorowa 26 / 44 / 70 m: kadłub z przekrojów z ciemną linią wody, pokład z drewna, przeszklone nadbudówki, górny mostek; największa ma basen na rufie."""
    b = Bryla(); L = (26.0, 44.0, 70.0)[i]; n = (15, 7, 4)[poziom]; t = np.linspace(0, 1, n) ** .92; B = L * (.125, .108, .096)[i]; D = L * .062
    kadlub = (BIEL, GRANAT, BIEL)[i]; pas = (KORAL, ZLOTO, MORSKA)[i]
    w = B * np.clip(1 - np.clip((t - .42) / .58, 0, 1) ** 2.4, 0, 1) ** .85 * (.90 + .10 * np.sin(PI * np.clip(t * 1.6, 0, 1))); wz = 1 + .55 * t ** 2.2; zad = np.clip((t - .55) / .45, 0, 1) ** 2
    def zebro(k, h): return np.stack([(t - .5) * L + zad * h * L * .055, w * (k + (1 - k) * 0), h * D * np.where(h > 0, wz, 1)], 1)
    PR = [(.55, -.40), (.80, .06), (.84, .16), (.955, .62), (.965, .70), (1.0, 1.0)]; barwy = [SPOD, SPOD, kadlub, pas, kadlub]
    if poziom: PR = [(.60, -.35), (.84, .16), (1.0, 1.0)]; barwy = [SPOD, kadlub]
    for z in (1, -1):
        for (a, c), k in zip(zip(PR, PR[1:]), barwy): b.plat(np.stack([zebro(*a) * (1, z, 1), zebro(*c) * (1, z, 1)], 1), k, (0, 0, D * .5))
    ru = [zebro(*q)[0] for q in PR]; b.sciana([*ru, *[q * (1, -1, 1) for q in ru[::-1]]], kadlub, (-1, 0, 0))
    G = zebro(1.0, 1.0); G[:, 1] *= .955; G[:, 2] -= D * .05; j = max(1, int(round((n - 1) * .36))); Pk = np.stack([G, G * (1, -1, 1)], 1); b.plat(Pk[:j + 1], DREWNO, (0, 0, -90)); b.plat(Pk[j:], BIEL, (0, 0, -90))
    if poziom == 2:
        b.pudlo(-L * .26, L * .22, -B * .62, B * .62, D, D + L * .055, SZYBA, BIEL)
        if i: b.pudlo(-L * .18, L * .08, -B * .42, B * .42, D + L * .055, D + L * .095, BIEL)
        return b.siatka()
    for z in (1, -1): R0, R1 = zebro(1.0, 1.0) * (1, z, 1), zebro(1.0, 1.0) * (1, .955 * z, 1); b.plat(np.stack([R0, R1 + (0, 0, D * .05)], 1), ZLOTO if not poziom else BIEL, (0, 0, -90)); b.plat(np.stack([R1 + (0, 0, D * .05), G * (1, z, 1)], 1), BIEL, (0, z * 1e4, 0))
    m = 9 if not poziom else 4; h = D * 1.0; h1 = kondygnacja(b, -L * .29, L * .25, B * .80, h, L * .062, m)
    if i: h1 = kondygnacja(b, -L * .22, L * .10, B * .60, h1, L * .050, m)
    if i == 2: h1 = kondygnacja(b, -L * .15, L * .02, B * .44, h1, L * .036, m)
    b.rura([(-L * .10, B * .34, h1 - .1), (-L * .125, B * .26, h1 + L * .030), (-L * .13, 0, h1 + L * .036), (-L * .125, -B * .26, h1 + L * .030), (-L * .10, -B * .34, h1 - .1)], L * .006, BIEL, 5 if not poziom else 3)
    b.rura([(-L * .13, 0, h1 + L * .036), (-L * .14, 0, h1 + L * .085)], (L * .004, L * .0018), BIEL, 4); b.pudlo(-L * .147, -L * .133, -L * .007, L * .007, h1 + L * .085, h1 + L * .092, LAMPA)
    if poziom: return b.siatka()
    b.pudlo(-L * .5 - L * .035, -L * .5 + .1, -B * .74, B * .74, D * .14, D * .26, DREWNO)                                   # pomost kąpielowy
    for k in range(3 if i else 2):                                                                                       # materace na dziobie i na rufie
        for z in (-1, 1): x = L * (.29 + .032 * k); b.pudlo(x, x + L * .026, z * B * .16 - B * .10, z * B * .16 + B * .10, D * 1.22, D * 1.22 + .45, PLOTNO)
    if i == 2: b.pudlo(-L * .435, -L * .335, -B * .50, B * .50, h - .4, h + .55, BIEL, BASEN)
    else: b.pudlo(-L * .42, -L * .385, -B * .55, B * .55, h - .4, h + .55, PLOTNO)
    for x in np.arange(-L * .46, L * .30, L * .075 if i else L * .11): [b.rura([(x, z * B * .925, D * 1.0), (x, z * B * .925, D * 1.0 + 1.05)], .05, ZLOTO, 3) for z in (-1, 1)]
    q = np.linspace(-L * .46, L * .30, 6); [b.rura(np.stack([q, 0 * q + z * B * .925, 0 * q + D + 1.05], 1), .06, ZLOTO, 3) for z in (-1, 1)]
    b.pudlo(-L * .33, -L * .30, -B * .70, B * .70, h + .2, h + .5, CIEPLA); return b.siatka()


def zaglowka(poziom=0):
    """Jacht żaglowy 30 m: smukły kadłub z linią wody, kabina z iluminatorami, wybrzuszony grot i fok z listwami, wanty."""
    b = Bryla(); n = (11, 6, 4)[poziom]; t = np.linspace(0, 1, n); x = -14 + 29.5 * t; w = 3.5 * np.sin(PI * np.clip(t * .82 + .16, 0, 1)) ** .7; w[-1] = .05
    zebro = lambda k, h: np.stack([x + (h > 1) * t ** 3 * 1.4, w * k, 0 * t + h + (.8 * t * t if h > 0 else 0)], 1); PR = [(.42, -.7), (.80, .15), (.86, .45), (1, 2.2)] if poziom < 2 else [(.6, -.5), (1, 2.2)]; barwy = [SPOD, KORAL, BIEL] if poziom < 2 else [BIEL]
    for z in (1, -1): [b.plat(np.stack([zebro(*a) * (1, z, 1), zebro(*c) * (1, z, 1)], 1), k, (0, 0, .8)) for (a, c), k in zip(zip(PR, PR[1:]), barwy)]
    r = [zebro(*q)[0] for q in PR]; b.sciana([*r, *[q * (1, -1, 1) for q in r[::-1]]], BIEL, (-1, 0, 0)); G = zebro(1, 2.2); b.plat(np.stack([G, G * (1, -1, 1)], 1), DREWNO, (0, 0, -90))
    if poziom < 2: kondygnacja(b, -5.5, 5.5, 1.9, 2.4, 1.5, 7 if not poziom else 4, 1.03, .16)
    b.rura([(3.2, 0, 2.2), (2.6, 0, 41)], (.28, .12), BIEL, 5 if not poziom else 3); b.rura([(3, 0, 4.6), (-12, 1.2, 4.4)], .18, ZLOTO, 4 if not poziom else 3)
    if not poziom: [b.rura([(p, z * 3.1, 2.6), (2.7, 0, 38)], .045, SPOD, 3) for p in (1.5, 4.5) for z in (-1, 1)]; b.pudlo(2.45, 2.75, -.15, .15, 41, 41.5, LAMPA)
    nu, nv = ((9, 13), (5, 6), (2, 3))[poziom]
    for A, B, C, wy in (((2.9, 0, 4.8), (-12, 1.2, 4.8), (2.6, 0, 40), 2.3), ((14.2, 0, 3.6), (3.6, 1.4, 4.4), (2.9, 0, 35), 1.9)):
        A, B, C = (np.array(q, float) for q in (A, B, C)); u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, .985, nv), indexing='ij'); S = (A + (B - A) * u[..., None]) * (1 - v[..., None]) + C * v[..., None]; S[..., 1] += wy * np.sin(PI * u) * np.sin(PI * np.clip(v * .8 + .12, 0, 1)); S[..., 0] -= 1.3 * (u > .99) * np.sin(PI * v) * 1.2
        k = np.broadcast_to(np.array(ZAGIEL), (nu - 1, nv - 1, 4)).copy()
        if poziom < 2: k[:, 1::3] = (.70, .30, .22, 0.) if wy < 2 else (.60, .66, .66, 0.)                                    # barwne bryty
        b.plat(S, k, (0, -1e4, 0)); b.plat(S - (0, .05, 0), k, (0, 1e4, 0))
    return b.siatka()


def kilwater(L, szer):
    """Kilwater na wodzie (kod 0,475): wąskie V od dziobu, w nim spieniony środek, który rozpływa się za rufą. R = krycie. Wygina go shader
    wzdłuż toru, więc promień toru ma być co najmniej siedem długości łodzi (`NAJMNIEJ_R`): ciaśniejszy robił z niego tęczę."""
    b = Bryla(); s = np.linspace(0, 1, 15) ** 1.25; dl = L * 5.2; x = -L * .30 - dl * s; P = lambda y: np.stack([x, y, 0 * s + .30], 1)
    def tasma(ya, yb, moc): b.plat(np.stack([P(ya), P(yb)], 1), np.stack([moc, moc, moc, 0 * moc + .475], -1)[:, None], (0, 0, -90))
    m = (s[:-1] + s[1:]) / 2; g = (1 - m) ** 1.35 * np.clip(m / .05, .2, 1); tasma(-szer * (.50 + .75 * s), szer * (.50 + .75 * s), .62 * (1 - m) ** 2.6 * np.clip(m / .03, .3, 1))
    for z in (1, -1): a = z * szer * (.72 + 2.5 * s); tasma(a, a + z * szer * (.22 + .55 * s), .72 * g)
    for z in (1, -1): q = np.linspace(0, 1, 5); X = L * (.36 - .66 * q); Y = z * szer * (.35 + .62 * q ** .6); W = np.stack([np.stack([X, Y, 0 * q + .32], 1), np.stack([X, Y + z * szer * .22 * (q + .2), 0 * q + .30], 1)], 1); k = .8 * np.ones(4); b.plat(W, np.stack([k, k, k, 0 * k + .475], -1)[:, None], (0, 0, -90))      # wąs przy dziobie
    return b.siatka()


def czesci():
    w = {}
    for i, n in enumerate(('lodz_mala', 'lodz_srednia', 'lodz_duza')):
        L = (26.0, 44.0, 70.0)[i]; w[n] = dict(poziomy=[lodz(i, p) for p in range(3)], szklo=kilwater(L, L * (.125, .108, .096)[i]), ekrany=[], opis=dict(nazwa=f'Łódź motorowa {L:.0f} m', budzet=2600, ruch=dict(rodzaj='rejs', v=(7, 15)), progi=((520, 1700, 7500), (800, 2600, 11000), (1200, 3800, 16000))[i]))
    w['zaglowka'] = dict(poziomy=[zaglowka(p) for p in range(3)], szklo=kilwater(30, 3.2), ekrany=[], opis=dict(nazwa='Jacht żaglowy 30 m', budzet=2600, ruch=dict(rodzaj='rejs', v=(4, 7), okres=960, przechyl=9), progi=(800, 2800, 15000)))
    return w


def _luk_na_wodzie(x, g, kurs, R, zapas):
    """Czy cały okrąg o promieniu |R| styczny do kursu leży na wodzie co najmniej `zapas` od brzegu (R > 0 — skręt ku planecie)."""
    nx, ng = -np.sin(kurs), np.cos(kurs); cx, cg = x + nx * R, g + ng * R; ok = np.ones(len(x), bool)
    for f in np.linspace(0, 2 * PI, 14, endpoint=False):
        i = np.flatnonzero(ok)
        if not len(i): break
        X, G = cx[i] + np.abs(R[i]) * math.cos(f), cg[i] + np.abs(R[i]) * math.sin(f); ok[i] = (U.lad(X, G) < -zapas) & ~U.w_leju(X, G, 90) & (np.abs(U.wysokosc(X, G) - U.wysokosc(x[i], g[i])) < 1)
    return ok


def _przeszkody():
    """Rzeczy innych części stojące w wodzie (maszty kolejki, nogi, pomosty): x, g, promień obrysu. Z ostatniego zestawu; bez niego — pusto."""
    p = Path(__file__).resolve().parents[5] / 'assets/terra-nova/miasto-b/miasto-b.json'
    if not p.is_file(): return np.zeros((1, 3)) - 1e6
    M = json.loads(p.read_text('utf-8')); w = [(-1e6, -1e6, 0)]
    for cz, r in M['rozstaw'].items():
        for id_, t in r.items():
            m = M['modele'].get(id_)
            if cz == 'lodzie' or not m or m.get('ruch') or m['r'] > 900: continue
            b = m['pudlo']; R = math.hypot(b[3] - b[0], b[4] - b[1]) / 2
            for q in t:
                if q[2] + b[2] * q[4] < U.H_WODY + 6 and q[2] + b[5] * q[4] > U.H_WODY - 2: w.append((q[0], q[1], R * q[4]))
    return np.array(w)


def _tory_statkow():
    """Woda, po której kursują statki z rozkładu (`src/game/miastoB/ruchPlan.js`): x, g, pół szerokości pasa. Zapisuje ją `node scripts/miastoB-ruch.mjs --tory 1`."""
    p = Path(__file__).resolve().parents[1] / 'ruch/tory-na-wodzie.json'
    return np.array(json.loads(p.read_text('utf-8'))['tory'], float) if p.is_file() else np.zeros((1, 3)) - 1e6


DL = dict(lodz_mala=26.0, lodz_srednia=44.0, lodz_duza=70.0)
# Najmniejszy promień toru w długościach łodzi: kilwater ma 5,5 długości, więc skręca najwyżej o 40°
NAJMNIEJ_R, NAJWIECEJ_R = 7.0, 17.0


def rozstaw():
    """Nikt na nikogo nie wpada: okręgi płynących są rozłączne albo jeden w drugim, regaty krążą szykiem wokół wspólnego środka, a kotwica omija wszystkie tory."""
    L = np.random.default_rng([42]); P = _przeszkody(); S = _tory_statkow(); kola, stoja, w = [], [], {n: [] for n in DL}; Z = []      # kola: x, g, promień, zapas
    def wolne(x, g, r, z):      # koło regat jest pełne, okrąg płynącego jest tylko torem i mieści w środku mniejsze
        for i, q in enumerate(kola):
            d, p = math.hypot(x - q[0], g - q[1]), z + q[3]
            if d <= r + q[2] + p and (i < regaty or (d + r >= q[2] - p and d + q[2] >= r - p)): return False
        return True
    # ── Regaty ──
    for cx, cg, rx, rg, ile in ((2000, 3900, 900, 500, 70), (8300, 4600, 1000, 300, 60), (18900, 2500, 500, 900, 50), (28500, 3500, 1500, 700, 90)):
        X, G = cx + L.uniform(-rx, rx, 900), cg + L.uniform(-rg, rg, 900); d = -U.lad(X, G); d = np.minimum(d, (np.hypot(X[:, None] - P[:, 0], G[:, None] - P[:, 1]) - P[:, 2]).min(1)); i = int(np.argmax(d)); x, g, R = X[i], G[i], min(d[i] - 40, 950)
        if R < 260: continue
        kat = L.uniform(0, 2 * PI); szyk = []
        for _ in range(9000):
            r, a = R * math.sqrt(L.uniform(.30, 1)), kat + L.uniform(-1.15, 1.15)
            if len(szyk) >= ile: break
            if all(abs(r - q[0]) > 34 or abs(a - q[1]) * r > 92 for q in szyk): szyk.append((r, a))
        for r, a in szyk: Z.append((x + r * math.cos(a), g + r * math.sin(a), U.H_WODY, math.degrees(a + PI / 2), 1.7, r))
        kola.append((x, g, R, 30))
    # ── Płynące ──
    regaty = len(kola)
    n = 60000; x, g = L.uniform(-400, 36800, n), L.uniform(80, 7600, n); d = U.lad(x, g); ok = (d < -34) & ~U.w_leju(x, g, 70) & (np.hypot(x - 3590, g - 1830) > 380); x, g, d = x[ok], g[ok], d[ok]; palma = U.w_palmie(x, g) > 0; h = np.where(palma, U.wysokosc(x, g), U.H_WODY)
    kurs, los = L.uniform(0, 2 * PI, len(x)), L.random(len(x)); nazwy = tuple(DL); typ = L.integers(0, 3, len(x)); dlg = np.array([DL[k] for k in nazwy])[typ]
    R = dlg * 1.3 * L.uniform(NAJMNIEJ_R, NAJWIECEJ_R, len(x)) * np.where(L.random(len(x)) < .5, -1, 1); j = np.flatnonzero(d < -90); j = j[_luk_na_wodzie(x[j], g[j], kurs[j], R[j], 24)]; plynie = 0; ile = [0, 0, 0]
    # największe potrzebują najwięcej miejsca, więc wybierają pierwsze; mniejsze krążą w środku ich torów
    for q in np.concatenate([j[typ[j] == t][:n_] for t, n_ in ((2, 6000), (1, 12000), (0, 26000))]):
        if ile[typ[q]] >= (170, 60, 26)[typ[q]]: continue
        c = (x[q] - math.sin(kurs[q]) * R[q], g[q] + math.cos(kurs[q]) * R[q]); r = abs(R[q]); nz = nazwy[typ[q]]; zap = DL[nz] * 1.3 * .5 + 8
        if not wolne(*c, r, zap) or np.any(np.abs(np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]) - r) < P[:, 2] + zap) or np.any(np.abs(np.hypot(S[:, 0] - c[0], S[:, 1] - c[1]) - r) < S[:, 2] + zap): continue
        kola.append((*c, r, zap)); w[nz].append((x[q], g[q], h[q], math.degrees(kurs[q]), 1.3, R[q])); plynie += 1; ile[typ[q]] += 1
    # ── Na kotwicy: przy brzegach i w zatokach ──
    for q in np.flatnonzero((d > -150) & (los < np.where(palma, .5, .62))):
        if len(stoja) >= 330: break
        nz = nazwy[len(stoja) % 3]; r = DL[nz] * 1.15 * .5 + 5
        if any(abs(math.hypot(x[q] - k[0], g[q] - k[1]) - k[2]) < r + k[3] for k in kola[regaty:]) or any(math.hypot(x[q] - k[0], g[q] - k[1]) < k[2] + r for k in kola[:regaty]) or any(math.hypot(x[q] - k[0], g[q] - k[1]) < r + k[2] for k in stoja) or np.any(np.hypot(P[:, 0] - x[q], P[:, 1] - g[q]) < P[:, 2] + r) or np.any(np.hypot(S[:, 0] - x[q], S[:, 1] - g[q]) < S[:, 2] + r): continue
        stoja.append((x[q], g[q], r)); w[nz].append((x[q], g[q], h[q], math.degrees(kurs[q]), 1.15, 0))
    return {**{n: np.array(t) for n, t in w.items()}, 'zaglowka': np.array(Z)}
