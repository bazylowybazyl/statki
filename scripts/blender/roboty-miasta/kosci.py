# ROBOTY MIASTA — KOŚĆ: jedna sztywna część robota (goleń, dłoń, głowa). Zbiera bryły z pola odległości (`sdf.py`) i proste siatki
# (rury, śruby, toczone stawy z zestawu pojazdów), a potem oddaje gotowe trójkąty w swoim układzie: początek w stawie, kończyna zwisa w −Z,
# +X przód, +Y na zewnątrz lewej strony. Prawa strona robota to odbicie lewej.
import sys
from pathlib import Path
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parent / 'pojazdy-miasta')]
import numpy as np
from siatka import A, M, S, PI, Siatka, norm
from sdf import DUZO, blisko, gradient, roz, siatkuj, walec, gdzie, zakres, _licz

# oczko siatki rośnie z poziomem szczegółu: daleki poziom gubi szczeliny sam
OCZKO = [1.0, 2.6, 6.5]


def rama(n, up=(0, 0, 1)):
    """Obrót, w którym oś Z wskazuje `n`."""
    n = norm(A(*n)); u = A(*up) if abs(n @ A(*up)) < .95 else A(1, 0, 0); x = norm(np.cross(u, n)); return np.stack([x, np.cross(n, x), n], 1)


class Kosc:
    def __init__(s, nazwa, lod=0):
        s.nazwa = nazwa; s.lod = lod; s.bryly = []; s.sk = Siatka(lod); s.oczko = 1.0

    # ── bryły ──
    def bryla(s, f, mat, h=.0016, sw=0, ton=None, R=.55, c=(0, 0, 0), chowa=True, strona='', kraw=None):
        """Dodaje bryłę. `strona` 'L' albo 'P': tylko na lewej albo prawej kończynie (napis nie może być lustrzany). `kraw`: pole całej blachy, gdy bryła to jej kawałek w innej farbie. `ton`: jasność światła 0…1 (bez niego idzie wypukłość krawędzi, z której materiał robi otarcia); `chowa`: zasłania inne bryły części."""
        s.bryly.append(dict(f=f, mat=mat, h=h, sw=sw, ton=ton, R=R, c=c, chowa=chowa, strona=strona, kraw=kraw)); return f

    def oslona(s, f, R=.55, c=(0, 0, 0)):
        """Bryła, która tylko zasłania inne (sama się nie rysuje): cała skorupa podzielona na dwa tony."""
        s.bryly.append(dict(f=f, mat=None, h=0, sw=0, ton=None, R=R, c=c, chowa=True, strona='', kraw=None))

    def na(s, f, p, d):
        """Punkt powierzchni `f` na promieniu od `p` w kierunku `d` i normalna w tym punkcie. Gęste próbki zamiast skoków o odległość: część wspólna z zaokrągleniem
        zawyża ją daleko od bryły i skok przelatywał przez cienką płytę."""
        p, d = A(*p), norm(A(*d)); t = np.arange(0, 7, .004); D = _licz(f, p + d * t[:, None]); w = np.flatnonzero(D < 0)
        if not len(w) or w[0] == 0: return p, np.zeros(3)
        a, b = t[w[0] - 1], t[w[0]]
        for _ in range(16):
            m = (a + b) / 2
            if float(_licz(f, (p + d * m)[None])[0]) < 0: b = m
            else: a = m
        q = p + d * b; return q, norm(gradient(f, q[None], .0004)[0])

    # ── drobiazgi na powierzchni ──
    def wkret(s, f, p, d, r=.0046, mat='stal'):
        """Wkręt z gniazdem sześciokątnym, schowany w pogłębieniu powierzchni `f`. Zwraca wycięcie do `roz`."""
        if s.lod: return lambda q: np.full(np.shape(q[0]), DUZO)
        q, n = s.na(f, p, d); Rm = rama(n)
        with s.sk.wstaw(q - n * .0009, Rm): s.sk.obrotowa([(r * 1.04, -.004), (r * 1.04, -.0006), (r * .90, 0), (r * .56, 0), (r * .50, -.0022), (0, -.0022)], 9, mat, kat=25)
        return blisko(gdzie(walec(r * 1.22, .0040, .0005), q, Rm), q, r * 3)

    def wkrety(s, f, punkty, r=.0046, mat='stal'): return [s.wkret(f, p, d, r, mat) for p, d in punkty]

    def rura(s, P, r, mat='guma', n=12, gestosc=8, zamknij=False, sw=0, ton=0.0):
        """Rura po gładkiej krzywej przez punkty."""
        P = np.asarray(P, float); g = [gestosc, 3, 2][s.lod]
        if len(P) > 2:
            Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); t = np.linspace(0, 1, g, endpoint=False)[:, None]; W = []
            for i in range(1, len(Q) - 2): a, b, c, d = Q[i - 1:i + 3]; W.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
            P = np.vstack(W + [P[-1:]])
        s.sk.rura(P, r, [n, 6, 4][s.lod], mat, sw, zamknij=zamknij, ton=ton)

    def os_mieszek(s, P, r, n, mat='guma', gl=.18):
        """Karbowany przewód: rura o falującym promieniu."""
        P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; k = [n * 6, n * 2, 4][s.lod]; t = np.linspace(0, d[-1], k + 1); Q = np.stack([np.interp(t, d, P[:, i]) for i in range(3)], 1)
        s.sk.rura(Q, r * (1 - gl * (.5 + .5 * np.cos(t / d[-1] * 2 * PI * n)) if s.lod < 2 else np.full(k + 1, r)), [16, 8, 5][s.lod], mat)

    def silownik(s, a, b, r, cz=.55, mat='grafit', tlok='chrom', os=(0, 1, 0), ucho=True):
        """Siłownik liniowy od `a` do `b`: korpus z kołnierzami, chromowany tłok, na końcach ucha ze sworzniem wzdłuż `os`."""
        a, b = A(*a), A(*b); L = np.linalg.norm(b - a); Rm = rama(b - a, os); n = [22, 10, 6][s.lod]; c = L * cz; f = r * .16
        with s.sk.wstaw(a, Rm):
            s.sk.obrotowa([(0, r * .3), (r * .7, r * .3), (r * .96, r * .55), (r, r * .8), (r, r * 1.5), (r * .90, r * 1.6), (r * .90, c - r * 1.5), (r, c - r * 1.4), (r * 1.06, c - r * 1.2), (r * 1.06, c - f), (r * 1.06 - f, c), (r * .62, c)], n, [mat] * 6 + ['stal'] + [mat] * 2 + ['stal'] * 2, kat=28) if s.lod < 2 else s.sk.walec((0, 0, 0), r, c, n, mat)
            s.sk.walec((0, 0, c - .001), r * .52, L - c, n, tlok, denka=False)
        if ucho and s.lod < 2:
            for q in (a, b):
                with s.sk.wstaw(q, rama(os)): s.sk.obrotowa([(0, -r * .95), (r * .42, -r * .95), (r * .46, -r * .72), (r * .92, -r * .72), (r, -r * .60), (r, r * .60), (r * .92, r * .72), (r * .46, r * .72), (r * .42, r * .95), (0, r * .95)], n, ['stal', 'stal', mat, mat, mat, mat, mat, 'stal', 'stal'], kat=28)

    def staw(s, r, w, kapsel='pancerz', c=(0, 0, 0), sruby=6, os=(0, 1, 0), pierscien='zloto', strony=(1, 1)):
        """Staw w poprzek kończyny: ciemny bęben z rowkami, stalowa obejma, złoty pierścień i jasny kapsel ze śrubami po obu stronach."""
        n = [48, 18, 9][s.lod]; h = w / 2
        with s.sk.wstaw(c, rama(os, (1, 0, 0))):
            if s.lod == 2: s.sk.walec((0, 0, -h), r, w, n, 'kompozyt'); return
            b = [(r * .985, 0), (r * .985, h * .10), (r * .955, h * .12), (r * .955, h * .20), (r * .985, h * .22), (r * .985, h * .34), (r * .955, h * .36), (r * .955, h * .44), (r * .985, h * .46), (r * .99, h * .62), (r, h * .64), (r, h - .0052), (r - .0016, h - .0030), (r * .90, h - .0030)]
            k = [(r * .90, h - .0030), (r * .885, h - .0050), (r * .845, h - .0050), (r * .835, h - .0030)]; q0 = r / .054; d = [(r * .835, h - .0030), (r * .83, h + .0012), (r * .81, h + .0030), (r * .60, h + .0046), (r * .46, h + .0050), (r * .44, h + .0036), (r * .43, h - .0050 * q0), (r * .355, h - .0062 * q0), (r * .34, h - .0045 * q0), (r * .215, h - .0040 * q0), (r * .205, h + .0002), (r * .175, h + .0018), (0, h + .0018)]
            for zn, jest in zip((1, -1), strony):
                p = b + k + (d if jest else [(r * .835, h - .004), (0, h - .004)]); mt = ['kompozyt'] * 9 + ['szczotka'] * 4 + ['czern', 'czern', pierscien, 'czern'] + (['czern'] + [kapsel] * 5 + ['szczotka', 'czern', 'szczotka', 'szczotka', 'czern', 'chrom', 'chrom'] if jest else ['kompozyt'] * 2); q = [(x, zn * y) for x, y in p]
                s.sk.obrotowa(q if zn > 0 else q[::-1], n, mt if zn > 0 else mt[::-1], kat=30)
                if jest and s.lod == 0 and sruby:
                    for i in range(sruby):
                        t = 2 * PI * (i + .5) / sruby
                        with s.sk.wstaw((r * .70 * np.cos(t), r * .70 * np.sin(t), zn * (h + .0038)), np.diag([1.0, 1.0, zn])): q_ = r * .050; s.sk.obrotowa([(q_, -.001), (q_, .0009), (q_ * .8, .0014), (q_ * .55, .0014), (q_ * .5, .0004), (0, .0004)], 12, 'stal', kat=25)

    def zatrzask(s, p, n, w=(.030, .011, .006), up=(0, 0, 1), mat='zloto'):
        """Mały zatrzask albo zaczep na powierzchni."""
        with s.sk.wstaw(p, rama(n, up)): s.sk.pudlo((0, 0, 0), w, mat, .0016)

    # ── wynik ──
    def gotowe(s):
        """[(P, N, D, I, strona)] w układzie kości (`strona` 'sk': toczone i rury, obie strony); D: materiał, światło, 0, ton albo wypukłość (bajty)."""
        W = []; B = s.bryly; o = OCZKO[s.lod] * s.oczko
        for b in B: b['pud'] = zakres(b['f'], b['R'], b['c'])
        def inne(i):
            Q = [b for j, b in enumerate(B) if j != i and b['chowa'] and not (i >= 0 and b['mat'] is None and not B[i]['chowa'])]
            def f(p):
                d = np.full(np.shape(p[0]), DUZO)
                for b in Q:
                    lo, hi = b['pud']; m = np.ones(len(d), bool)
                    for k in range(3): m &= (p[k] > lo[k] - .02) & (p[k] < hi[k] + .02)
                    if m.any(): d[m] = np.minimum(d[m], b['f']([np.asarray(p[k])[m] for k in range(3)]))
                return d
            return f if Q else None
        for i, b in enumerate(B):
            if b['mat'] is None: continue
            P, N, K, I = siatkuj(b['f'], b['h'] * o, b['pud'], inne(i), .0004 * [1, 2, 4][s.lod], krz=max(1.0, b['h'] / .0026), fk=b['kraw'])
            if len(I): t = np.full(len(P), round(b['ton'] * 255)) if b['ton'] is not None else np.round(K * 255); W.append((P.astype(np.float32), N.astype(np.float32), np.stack([np.full(len(P), M[b['mat']]), np.full(len(P), S[b['sw']] if isinstance(b['sw'], str) else b['sw']), np.zeros(len(P)), t], 1).astype(np.uint8), I.astype(np.uint32), b['strona']))
        if s.sk.P:
            P, N, D, T = s.sk.tablice(); f = inne(-1)
            if f is not None: w = _licz(f, P.reshape(-1, 3)).reshape(-1, 3) < -.0006; z = ~w.all(1); P, N, D, T = P[z], N[z], D[z], T[z]
            q = np.concatenate([np.round(P.reshape(-1, 3) * 40000), np.round(N.reshape(-1, 3) * 500), np.repeat(D[:, :2], 3, 0), np.round(T.reshape(-1, 1) * 255)], 1).astype(np.int64); _, od, I = np.unique(q, axis=0, return_index=True, return_inverse=True); I = I.reshape(-1, 3); d = np.concatenate([np.repeat(D, 3, 0), np.round(T.reshape(-1, 1) * 255).astype(int)], 1)[od]; d[:, 2] &= 128                  # 128: śruba albo napis, który nie zasłania światła otoczenia
            W.append((P.reshape(-1, 3)[od].astype(np.float32), N.reshape(-1, 3)[od].astype(np.float32), d.astype(np.uint8), I.astype(np.uint32), 'sk'))
        return W


def odbij(W):
    """Prawa strona z lewej."""
    O = np.array([1, -1, 1], np.float32); return [(P * O, N * O, D, I[:, ::-1], s) for P, N, D, I, s in W if s != 'L']
