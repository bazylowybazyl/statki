"""Lekki poziom jachtu do gry: ta sama bryła i ten sam układ, mniej ścian.

`sklad.policz` woła `wlacz()` przed wczytaniem modułów i `po_wczytaniu()` po nim. Moduły zostają bez zmian; podmieniane są
narzędzia, którymi budują:
- przekroje i siatki rzadsze tam, gdzie powierzchnia jest prawie prosta (odejście najwyżej TOL), bez faz na drobiazgach,
- bryły mniejsze od progu odpadają (światła mają próg niższy),
- meble, rośliny, pokoje i rzędy okien mają proste wzory,
- ludzie nie powstają jako siatki: każde miejsce trafia do `LUDZIE` (pozycja, kurs, poza, wzrost, barwy).
Losowania zużywają się tak samo jak w pełnej wersji, więc meble, rośliny i ludzie stoją w tych samych miejscach.
Jednostki robocze: 4 na jednostkę gry."""
import math
import sys
from collections import Counter

import numpy as np

import warsztat as W

TOL = .34                                   # odejście rzadszej siatki od powierzchni (0,085 j. gry)
TOL_POD = .9                                # podkłady, które widać tylko w szwach
TOL_SZ = .5                                 # szkło i pokłady za nim
TOLP, TOLP_D = .26, .5                      # odejście w przekroju brył obrotowych i rur: małych i dużych (promień ponad 25)
FAZA = 1.5                                  # mniejsze fazy znikają
DROBNE, DROBNE_SW = 1.6, .75                # bryła mniejsza w każdym wymiarze odpada; próg świateł
CIENKIE = .30                               # druty: dwa wymiary poniżej progu
WZGL = 1.0                                  # luz odejścia liczonego od rozmiaru bryły
SWIECI = {'cieplo', 'swiatlo', 'okno', 'okno_c', 'pokoj', 'pokoj_s', 'pokoj_c', 'holo', 'lampa_c', 'lampa_z', 'zar', 'zar_j', 'rdzen', 'rdzen_j'}
TAU = math.tau
LUDZIE = []
LICZNIK = Counter()
LUZ = [False]                               # True: pokład za szkłem, wolno mocniej rozrzedzać
ORY = {}                                    # podmienione funkcje w pierwotnej postaci
POMIN = {'lekko', 'warsztat', 'powierzchnie', 'mathutils'}


# ------------------------------------------------------------------ rozrzedzanie
def wybierz(Q, tol):
    """Indeksy przekrojów (n x m x 3), które wystarczą, żeby żaden punkt nie odszedł od prostej między nimi o więcej niż tol."""
    n = len(Q)
    if n < 3:
        return list(range(n))
    zost, stos = {0, n - 1}, [(0, n - 1)]
    while stos:
        a, b = stos.pop()
        if b - a < 2:
            continue
        d = Q[b] - Q[a]
        R = Q[a + 1:b] - Q[a]
        t = np.clip((R * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-12), 0, 1)
        o = np.sqrt(((R - t[..., None] * d) ** 2).sum(-1)).max(1)
        i = int(o.argmax())
        if o[i] > tol:
            i += a + 1
            zost.add(i)
            stos += [(a, i), (i, b)]
    return sorted(zost)


def obwod(Q, tol, najm=3):
    """To samo dla zamkniętego obrysu: Q (m punktów x k przekrojów x 3)."""
    m = len(Q)
    if m <= max(4, najm):
        return list(range(m))
    b = int(np.linalg.norm(Q - Q[0], axis=-1).max(1).argmax())
    if not b:
        return list(range(m))
    i = wybierz(Q[:b + 1], tol) + [b + k for k in wybierz(np.concatenate([Q[b:], Q[:1]]), tol)][1:-1]
    for a in (0, b):                        # punkty podziału też mogą leżeć na prostej
        if len(i) > max(4, najm) and a in i:
            k = i.index(a)
            p, q = i[k - 1], i[(k + 1) % len(i)]
            s = np.arange(p + 1, q if q > p else q + m) % m
            if len(s) and len(wybierz(np.concatenate([Q[p:p + 1], Q[s], Q[q:q + 1]]), tol)) == 2:
                i.pop(k)
    if len(i) < najm:
        i = sorted({round(k * m / 4) % m for k in range(4)})
    return i


def boki(r, n, tol=None):
    """Liczba boków koła o promieniu r, przy której wielokąt nie odchodzi od niego o więcej niż tol."""
    if r < .35:
        return min(n, 3)
    tol = tol or (TOLP_D if r > 25 else TOLP)
    k = math.pi / math.acos(max(-.999, 1 - min(tol, r * .4) / r))
    return min(n, max(4, math.ceil(k)))


# ------------------------------------------------------------------ zapis brył
def _kto():
    """Kto buduje: dwie najbliższe funkcje spoza narzędzi, do pomiaru."""
    f, w = sys._getframe(2), []
    while f and len(w) < 2:
        m = f.f_globals.get('__name__', '')
        if m not in POMIN and not f.f_code.co_name.startswith('<'):
            w.append(f'{m}.{f.f_code.co_name}')
        f = f.f_back
    return ' < '.join(w)


def dopisz(V, F, mat, gladko):
    V = np.asarray(V, float).reshape(-1, 3)
    e = np.sort(V.max(0) - V.min(0))[::-1]
    if e[0] < (DROBNE_SW if mat in SWIECI else DROBNE) or e[1] < CIENKIE:
        return
    LICZNIK[_kto()] += sum(len(s) - 2 for s in F)
    ORY['dopisz'](V, F, mat, gladko)


def _czworokaty(q, P, tez=None):
    """Płaskie czworokąty zostają, skręcone dzieli krótsza przekątna. Wybór zależy od kształtu, nie od kolejności wierzchołków,
    więc wierzch i spód cienkiej płyty dostają tę samą przekątną i nie przecinają się. Zwraca (podzielone, przekątna 0–2)."""
    def odejscie(P):
        n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        d = np.linalg.norm(n, axis=1)
        return np.where(d > 1e-6, np.abs(((P[:, 3] - P[:, 0]) * n).sum(1)) / np.maximum(d, 1e-6), 0)
    A = P[q]
    skos = odejscie(A)
    if tez is not None:
        skos = np.maximum(skos, odejscie(tez[q]))
    a, b = ((A[:, 2] - A[:, 0]) ** 2).sum(1), ((A[:, 3] - A[:, 1]) ** 2).sum(1)
    kier = np.sign((A[:, 1] - A[:, 0]) @ (.371, .613, .697))          # przy równych przekątnych rozstrzyga stały kierunek
    return skos > .02, (b - a) / np.maximum(a + b, 1e-9) + .004 * kier > 0


def _sciany(q, podz, prz):
    F = []
    for (a, b, c, d), p, k in zip(q.tolist(), podz.tolist(), prz.tolist()):
        F += [(a, b, c, d)] if not p else [(a, b, c), (a, c, d)] if k else [(a, b, d), (b, c, d)]
    return F


def _loft(Q, mat, gladko, konce=(True, True)):
    """Bryła z przekrojów. Zwrot ścian wynika z pola przekroju i drogi jego środka, więc nie myli go skręcenie cienkich płyt."""
    Q = np.asarray(Q, float)
    n, m = Q.shape[:2]
    c = Q.mean(1)
    R = Q - c[:, None]
    A = np.cross(R, np.roll(R, -1, 1)).sum(1)
    if ((A[1:] + A[:-1]) * (c[1:] - c[:-1])).sum() < 0:
        Q = Q[:, ::-1]
    nr = np.arange(n * m).reshape(n, m)
    ob = np.roll(nr, -1, 1)
    q = np.stack([nr[:-1], ob[:-1], ob[1:], nr[1:]], -1).reshape(-1, 4)
    P = Q.reshape(-1, 3)
    F = _sciany(q, *_czworokaty(q, P))
    if konce[0]:
        F.append(tuple(range(m - 1, -1, -1)))
    if konce[1]:
        F.append(tuple((n - 1) * m + j for j in range(m)))
    W.dopisz(P, F, mat, gladko)


def loft(przekroje, mat, gladko=True, konce=(True, True), tol=None):
    Q = np.asarray(przekroje, float)
    if tol is None:
        e = np.sort(np.ptp(Q.reshape(-1, 3), axis=0))[::-1]
        tol = min(TOL_SZ if mat.startswith('szyba') or LUZ[0] else TOL, max(.10, .08 * WZGL * e[1]))
    if len(Q) > 2:
        Q = Q[wybierz(Q, tol)]
    if Q.shape[1] > 4:
        Q = Q[:, obwod(Q.swapaxes(0, 1), tol)]
    _loft(Q, mat, gladko, konce)


def listwa(P, w, h, mat, gora=(0, 0, 1), faza=.25, dh=0.0, gladko=True):
    """Listwa bez fazy; cienka dostaje przekrój trójkąta (spód i tak leży na powierzchni)."""
    P = np.asarray(P, float)
    n = len(P)
    _, S, G = ORY['ramy_krzywej'](P, gora)
    w, h = np.broadcast_to(np.asarray(w, float), (n,)), np.broadcast_to(np.asarray(h, float), (n,))
    if np.max(dh) > 0 and h.max() < 1:      # cienka linia na płytach: wyżej, bo rzadsza siatka pod nią i w niej odchodzi od powierzchni
        h = h + .4
    m = min(w.max(), h.max())
    if m < .2:
        return
    if m < .85 and max(w.max(), h.max()) < 1.6:
        kat = [(-w * .6, 0 * h), (w * .6, 0 * h), (0 * w, h * 1.1)]
    elif faza >= FAZA:
        f = np.minimum(faza, np.minimum(w, h) * .3)
        kat = [(-w / 2, 0 * h), (w / 2, 0 * h), (w / 2, h - f), (w / 2 - f, h), (-w / 2 + f, h), (-w / 2, h - f)]
    else:
        kat = [(-w / 2, 0 * h), (w / 2, 0 * h), (w / 2, h), (-w / 2, h)]
    Q = np.stack([P + S * a[:, None] + G * (b + dh)[:, None] for a, b in kat], axis=1)
    if n > 2:
        Q = Q[wybierz(Q, min(TOL, max(.14, .35 * WZGL * h.max())))]
    _loft(Q, mat, gladko)


def gran(p, z0, z1, mat, f=.4, gora=None, fd=0.0):
    p = [tuple(q) for q in p]
    if len(p) > 4:
        A = np.array([[(*q, 0.0)] for q in p])
        if gora:
            A = np.concatenate([A, np.array([[(*q, 0.0)] for q in gora])], 1)
        x0, x1, y0, y1 = W.rozmiar(p)
        i = obwod(A, min(TOL, .06 * WZGL * max(x1 - x0, y1 - y0)))
        p, gora = [p[k] for k in i], ([tuple(gora[k]) for k in i] if gora else None)
    ORY['gran'](p, z0, z1, mat, f if f >= FAZA else 0, gora, 0)


def pud(x, y, z0, z1, dx, dy, mat, f=.4, c=0.0, kat=0.0, zw=0.0):
    p = W.prostokat(x, y, dx, dy, c if c > 2.2 else 0, kat)
    W.gran(p, z0, z1, mat, f, W.odsun_ostroznie(p, zw) if zw else None)


def obrot(o, os, prof, mat, n=24, gladko=True, faza=0.0):
    P = np.array([(t, r, 0.0) for t, r in prof])
    r = P[:, 1].max()
    tol = min(TOLP, .09 * WZGL * max(np.ptp(P[:, 0]), 2 * r))
    if len(P) > 3:
        if np.abs(P[0] - P[-1]).sum() < 1e-6:
            Q = P[:-1]
            i = obwod(Q[:, None], tol)
            P = np.concatenate([Q[i], Q[i[:1]]])
        else:
            P = P[wybierz(P[:, None], tol)]
    ORY['obrot'](o, os, [(t, r_) for t, r_, _ in P], mat, boki(r, n), gladko, faza)


def rura(p, r, mat, n=8, obejmy=0.0, luk=2.6, mat_o='tytan'):
    ORY['rura'](p, r, mat, boki(r, n), 0.0, luk, mat_o)


def _siatka(A, B, znak, mat, gladko, tol):
    """Zamknięta skorupa z dwóch siatek ni x nj x 3 (lico A, spód B), rozrzedzona w obu kierunkach."""
    X = np.concatenate([A, B], 1)
    i = wybierz(X, tol)
    j = wybierz(np.concatenate([A[i], B[i]], 0).swapaxes(0, 1), tol)
    A, B = A[np.ix_(i, j)], B[np.ix_(i, j)]
    ni, nj = len(i), len(j)
    n = ni * nj
    A, B = A.reshape(-1, 3), B.reshape(-1, 3)
    q = np.array(ORY['_siatka'](ni, nj, znak))
    F = _sciany(q, *_czworokaty(q, A, B))
    o = ORY['_obwod'](ni, nj)
    F = F + [tuple(n + k for k in reversed(s)) for s in F] + [((b, a, n + a, n + b) if znak > 0 else (a, b, n + b, n + a)) for a, b in zip(o, o[1:] + o[:1])]
    W.dopisz(np.concatenate([A, B]), F, mat, gladko)


def emituj_np(V, F, mat, gladko=True):
    """Skorupę zapisaną wprost jako siatka (lico, spód i obrzeże) też rozrzedza; inne bryły przepuszcza."""
    V = np.asarray(V, float).reshape(-1, 3)
    k = len(V) // 2
    nj = max(abs(F[0][1] - F[0][0]), abs(F[0][2] - F[0][1]))
    ni = k // nj
    if ni > 1 and nj > 1 and 2 * ni * nj == len(V) and len(F) == 2 * ((ni - 1) * (nj - 1) + ni + nj - 2):
        lico = [tuple(int(i) for i in f) for f in F[:(ni - 1) * (nj - 1)]]
        for znak in (1, -1):                # samo zgadzanie się liczb nie wystarcza: listwa o czterech bokach ma tyle samo ścian
            if lico == [tuple(f) for f in ORY['_siatka'](ni, nj, znak)]:
                return _siatka(V[:k].reshape(ni, nj, 3), V[k:].reshape(ni, nj, 3), znak, mat, gladko, TOL)
    W.dopisz(V, [tuple(int(i) for i in f) for f in F], mat, gladko)


def podklad(S, mat='szew', h=-1.2, nu=60, nv=6, u=None, v=None, gr=0.0):
    u0, u1 = u or S.u
    v0, v1 = v or S.v
    U, V = np.meshgrid(np.linspace(u0, u1, nu + 1), np.linspace(v0, v1, nv + 1), indexing='ij')
    P, N, _, _ = S.ramka(U, V)
    _siatka(P + N * h, P + N * (h - (gr or 2.0)), S.znak, mat, True, TOL_POD if h < -.8 else TOL)


def skorupa(P_, u0, u1, vA, vB, mat, h=0.0, gr=1.0, nu=160, nv=10, u=None, gladko=True):
    u = np.linspace(u0, u1, nu + 1) if u is None else np.asarray(u, float)
    st = ORY['stale']
    a, b = (np.broadcast_to(st(q)(u), u.shape).astype(float) for q in (vA, vB))
    t = np.linspace(0, 1, nv + 1)
    U = np.repeat(u[:, None], nv + 1, 1)
    P, N, _, _ = P_.ramka(U, a[:, None] + (b - a)[:, None] * t)
    _siatka(P + N * h, P + N * (h - gr), P_.znak, mat, gladko, TOL_POD if h < -4 else TOL)


def _dno(ni, nj):
    """Spód płyty z samych punktów brzegu, pasami w poprzek dłuższego boku: idzie za krzywizną, nie przebija lica."""
    a, b = ni - 1, nj - 1
    r = lambda i, j: i if j == 0 else a + j if i == a else 2 * a + b - i if j == b else 2 * a + 2 * b - j
    if ni >= nj:
        P = [[r(i, 0), r(i, b), r(i + 1, b), r(i + 1, 0)] for i in range(a)]
        P[0][1:1] = [r(0, j) for j in range(1, b)]
        P[-1][-1:-1] = [r(a, j) for j in range(b - 1, 0, -1)]
    else:
        P = [[r(0, j), r(0, j + 1), r(a, j + 1), r(a, j)] for j in range(b)]
        P[-1][-2:-2] = [r(i, b) for i in range(1, a)]
        P[0] += [r(i, 0) for i in range(a - 1, 0, -1)]
    return P


def plat(S, uL, uR, vA, vB, h=1.8, mat='kosc', szwy=(.4, .4, .4, .4), f=.5, d=1.6, krok=15.0, gladko=True):
    """Płyta bez fazy: lico rozrzedzone w granicach tolerancji, boki i spód z punktów brzegu."""
    st = ORY['stale']
    uL, uR, vA, vB = map(st, (uL, uR, vA, vB))
    k = np.linspace(0, 1, 9)

    def uv(s, t):
        um = .5 * (uL(t) + uR(t))
        vm = vA(um) + (vB(um) - vA(um)) * t
        a, b = uL(vm), uR(vm)
        u = a + (b - a) * s
        q, w = vA(u), vB(u)
        return u, q + (w - q) * t
    A, B = np.meshgrid(k, k, indexing='ij')
    P = S.p(*uv(A, B))
    dl = lambda os: np.linalg.norm(np.diff(P, axis=os), axis=-1).sum(os)
    Lu, Lv = dl(0), dl(1)
    if Lu.max() < 2 * (szwy[0] + szwy[1]) + 1 or Lv.max() < 2 * (szwy[2] + szwy[3]) + 1:
        return None
    nu, nv = max(2, math.ceil(Lu.max() / max(krok, 9))), max(2, math.ceil(Lv.max() / max(krok, 9)))
    s_, t_ = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)
    Lut, Lvs = np.maximum(np.interp(t_, k, Lu), 1e-3), np.maximum(np.interp(s_, k, Lv), 1e-3)

    def podzial(q, L, g0, g1):
        z = np.minimum(1.0, .86 * L / max(g0 + g1, 1e-6))
        a, b = g0 * z / L, 1 - g1 * z / L
        return a + (b - a) * q[:, None]
    P, N, _, _ = S.ramka(*uv(podzial(s_, Lut, szwy[0], szwy[1]), podzial(t_, Lvs, szwy[2], szwy[3]).T))
    G = P + N * h
    i = wybierz(G, TOL)
    j = wybierz(G[i].swapaxes(0, 1), TOL)
    x = np.ix_(i, j)
    G, P, N = G[x], P[x], N[x]
    ni, nj = len(i), len(j)
    o = ORY['_obwod'](ni, nj)
    dol = P.reshape(-1, 3)[o] - N.reshape(-1, 3)[o] * d
    n, m = ni * nj, len(o)
    q = np.array(ORY['_siatka'](ni, nj, S.znak))
    F = _sciany(q, *_czworokaty(q, G.reshape(-1, 3)))
    for a in range(m):
        b = (a + 1) % m
        F.append((o[b], o[a], n + a, n + b) if S.znak > 0 else (o[a], o[b], n + b, n + a))
    F += [tuple(n + a for a in (f if S.znak > 0 else reversed(f))) for f in _dno(ni, nj)]
    W.dopisz(np.concatenate([G.reshape(-1, 3), dol]), F, mat, gladko)
    return float(Lu.max()), float(Lv.max()), None, None


# ------------------------------------------------------------------ osprzęt płyt
def _krok(m, p, h=.18):
    """Podział nakładki wynika ze strzałki powierzchni pod nią."""
    x0, x1, y0, y1 = W.rozmiar(p)
    w = []
    for a, b in (((x0, (y0 + y1) / 2), (x1, (y0 + y1) / 2)), (((x0 + x1) / 2, y0), ((x0 + x1) / 2, y1))):
        A, C, B = m.pkt(np.array([a[0], (a[0] + b[0]) / 2, b[0]]), np.array([a[1], (a[1] + b[1]) / 2, b[1]]))
        s = float(np.linalg.norm(C - .5 * (A + B)))
        w.append(math.hypot(b[0] - a[0], b[1] - a[1]) / max(1, math.ceil(math.sqrt(s / h))))
    return max(8.0, min(w))


def nakladka(m, p, h0, h1, mat, f=.45, krok=9.0, gladko=True, zw=0.0):
    if h1 < .5:                             # rowki i cienkie obrysy: przy rzadszej siatce i tak wpadłyby pod lico
        return
    p = [tuple(map(float, q)) for q in p]
    x0, x1, y0, y1 = W.rozmiar(p)
    if max(x1 - x0, y1 - y0) < 2.4 or min(x1 - x0, y1 - y0) < .9:
        return
    if len(p) > 4:
        p = [p[k] for k in obwod(np.array([[(*q, 0.0)] for q in p]), .5)]
    ORY['nakladka'](m, p, h0, h1 + .1, mat, 0.0, _krok(m, p), gladko, zw)


def sciety(a, b, c, skos=0.0):
    return ORY['sciety'](a, b, c if c > 3.4 or (c > 1.8 and max(a, b) > 18) else 0, skos)


def wlaz(m, a, b, mat='kosc', kat=0.0, skos=0.0):
    nakladka(m, sciety(a, b, 2.4, skos), -.4, 1.0, 'tytan')
    nakladka(m, sciety(a - 2.8, b - 2.8, 2.0, skos), .3, 1.9, mat)


def panel(m, a, b, mat='kosc', skos=0.0, h=1.0, zamki=2):
    nakladka(m, sciety(a + 1.8, b + 1.8, 3.2, skos), -.5, .6, 'szew')
    nakladka(m, sciety(a, b, 2.8, skos), -.5, h + .4, mat)


def zaluzja(m, a, b, n=None, mat='popiel', skos=0.0, wzdl=False):
    """Kratka chłodnicy: rama, ciemne dno i co drugie pióro."""
    nakladka(m, sciety(a, b, 0, skos), -.4, 1.2, mat)
    nakladka(m, sciety(a - 3.2, b - 3.2, 0, skos), 1.0, 1.7, 'szew')
    A, B = (b, a) if wzdl else (a, b)
    n = max(2, int((A - 4) / 7.5))
    d = (A - 4.4) / n
    for i in range(n):
        s, l = d * (i - (n - 1) / 2), B - 4.6
        if wzdl:
            q = [(-l / 2 + skos * s, s - d * .22), (l / 2 + skos * s, s - d * .22), (l / 2 + skos * s, s + d * .22), (-l / 2 + skos * s, s + d * .22)]
        else:
            q = [(s - d * .22 - skos * l / 2, -l / 2), (s + d * .22 - skos * l / 2, -l / 2), (s + d * .22 + skos * l / 2, l / 2), (s - d * .22 + skos * l / 2, l / 2)]
        nakladka(m, q, 1.4, 2.6, 'stal')


def lampki(m, n, mat='swiatlo', odstep=3.6, a=0.0, b=0.0, dx=2.0, dy=1.1):
    with W.uklad(m.macierz(a, b, 0)):
        W.pud(0, 0, -.4, .8, n * odstep + 1.4, dy + 1.6, 'grafit', 0)
        W.pud(0, 0, .5, 1.3, n * odstep - 1.4, dy, mat, 0)


def skrzynki(m, a, b, n=3, mat='kosc'):
    los = W.los
    for _ in range(n):
        x, y = los.uniform(-a, a) / 2, los.uniform(-b, b) / 2
        with W.uklad(m.macierz(x, y, 0)):
            W.pud(0, 0, -.5, los.uniform(1.4, 3.0), los.uniform(3.5, 8), los.uniform(2.6, 5), los.choice((mat, 'tytan', 'popiel')), 0)


def manewrowe(m, mat='popiel_c', kat=0.0):
    nakladka(m, sciety(21, 13, 4.5), -.5, 1.3, mat)
    for x in (-4.6, 4.6):
        for y in (-2.9, 2.9):
            with W.uklad(m.macierz(x, y, 1.1, kat)):
                W.obrot((0, 0, 0), (0, 0, 1), [(0, 2.4), (1.6, 2.5)], 'stal', 7)
                W.obrot((0, 0, 0), (0, 0, 1), [(1.2, 1.7), (1.9, 1.7)], 'szew', 6)


def rysuj(nazwa, mat='popiel_c'):
    """Cienkie linie na płytach mają 0,1 j. gry: na lekkim poziomie ich nie ma. Obiekt zostaje pusty, ziarno losowania to samo."""
    W.nowa('detal', nazwa)


def napis(m, tekst, wys, mat='popiel_c', h0=-.4, h1=.30, pochyl=.22, rozs=1.12, plik='C:/Windows/Fonts/bahnschrift.ttf'):
    """Te same litery z rzadszych łuków i z rzadszym cięciem."""
    import bpy
    import plyty
    if (tekst, pochyl, rozs) not in plyty._kroj:
        cu = bpy.data.curves.new('napis', 'FONT')
        cu.body, cu.size, cu.resolution_u = tekst, 1.0, 1
        cu.shear, cu.space_character = pochyl, rozs
        try:
            cu.font = bpy.data.fonts.load(plik, check_existing=True)
        except RuntimeError:
            pass
        ob = bpy.data.objects.new('napis', cu)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        nr, V, mapa = {}, [], []
        for v in me.vertices:
            k = (round(v.co.x, 5), round(v.co.y, 5))
            if k not in nr:
                nr[k] = len(V)
                V.append(k)
            mapa.append(nr[k])
        F = [tuple(dict.fromkeys(mapa[i] for i in p.vertices)) for p in me.polygons]
        bpy.data.objects.remove(ob)
        V = np.array(V)
        plyty._kroj[(tekst, pochyl, rozs)] = plyty._potnij_litery(V, [f for f in F if len(f) > 2], np.ptp(V[:, 1]) / 1.6)
    ORY['napis'](m, tekst, wys, mat, h0, h1 + .25, pochyl, rozs, plik)


def rura_gladka(P, r, mat, n=12):
    ORY['rura_gladka'](P, r, mat, boki(float(np.max(r)), n, TOL))


# ------------------------------------------------------------------ ludzie: same miejsca
def czlowiek(x, y, z, kat=None, poza='stoi'):
    los = W.los
    r = sys.modules['rzeczy']
    skora = los.choice(('skora_a', 'skora_a', 'skora_b'))
    ua, ub, wl = los.choice(r.UBIORY), los.choice(r.UBIORY), los.choice(('ubior_f', 'pien', 'pien', 'drewno_j'))
    nr = los.randrange(4)
    kat = los.uniform(0, TAU) if kat is None else kat
    sk = los.uniform(.94, 1.07)
    M = np.array(W._uklad[-1])
    p, d, g = M[:3, :3] @ (x, y, z) + M[:3, 3], M[:3, :3] @ (math.cos(kat), math.sin(kat), 0), M[:3, :3] @ (0, 0, 1)
    if W._strona[-1] < 0:
        p, d, g = p * (1, -1, 1), d * (1, -1, 1), g * (1, -1, 1)
    LUDZIE.append({'miejsce': W.CZESCI[-1].nazwa, 'p': [round(float(q), 3) for q in p], 'kurs': round(math.atan2(d[1], d[0]), 4),
                   'gora': [round(float(q), 4) for q in g / np.linalg.norm(g)], 'poza': poza, 'nr': nr, 'skala': round(sk, 4),
                   'skora': skora, 'ubior_a': ua, 'ubior_b': ub, 'wlosy': wl})


# ------------------------------------------------------------------ zieleń
def _kleks(o, r, mat, splaszcz=.8, n=6, m=2):
    """Kępa liści z 24 trójkątów: dwa skręcone względem siebie wieńce i czubki."""
    los = W.los
    V = [(o[0], o[1], o[2] - r * splaszcz * .9)]
    for i, t in enumerate((-.42, .46)):
        for k in range(n):
            a = TAU * (k + .5 * i) / n
            q = r * los.uniform(.92, 1.2)
            V.append((o[0] + math.cos(t) * math.cos(a) * q, o[1] + math.cos(t) * math.sin(a) * q, o[2] + math.sin(t) * q * splaszcz * 1.15))
    V.append((o[0], o[1], o[2] + r * splaszcz * 1.06))
    F = [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)]
    for k in range(n):
        a, b, c, d = 1 + k, 1 + (k + 1) % n, 1 + n + k, 1 + n + (k + 1) % n
        F += [(a, b, c), (b, d, c)]
    F += [(1 + n + k, 1 + n + (k + 1) % n, len(V) - 1) for k in range(n)]
    W.emituj(V, F, mat, True)


def _palma(nr):
    los = W.los
    h = (17.5, 21.0, 14.0)[nr % 3]
    ug = 2.2 * los.uniform(.4, 1.3)
    q = np.array([0, .55, 1.0])
    P = np.c_[ug * q ** 2, 0 * q, h * q]
    a = np.linspace(0, TAU, 4, endpoint=False)
    _loft(np.stack([P + np.c_[np.cos(w) * (.72 - .3 * q), np.sin(w) * (.72 - .3 * q), 0 * q] for w in a], 1), 'pien', True)
    c = P[-1]
    n = 8
    for i in range(n):
        a = TAU * i / n + los.uniform(-.15, .15)
        dl, op = los.uniform(7.2, 8.8), los.uniform(.55, 1.05)
        t = np.array([0, .42, .98])
        r, z = dl * (t - .10 * t ** 2), dl * (.42 * t - op * t ** 2 * .95)
        w = np.array([.7, 1.75, .12])
        s, o = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
        G = c + s * r[:, None] + np.c_[0 * t, 0 * t, z]
        zz = np.array([0, 0, 1.0])
        _loft(np.stack([G + o * w[:, None] - zz * (w * .55)[:, None], G + zz * .12, G - o * w[:, None] - zz * (w * .55)[:, None]], 1), 'zielen_j' if i % 3 == 0 else 'zielen', False)


def _drzewo(nr):
    los = W.los
    h = (15.0, 18.5, 12.5, 16.5)[nr % 4]
    _loft(np.array([[(math.cos(a) * r, math.sin(a) * r, z) for a in np.linspace(0, TAU, 4, endpoint=False)] for z, r in ((0, .85), (h * .66, .5))]), 'pien', True)
    m = 'zielen_j' if nr % 4 == 2 else 'zielen'
    _kleks((0, 0, h * .84), h * .25, m, .9)
    for i in range(4):
        a = TAU * i / 4 + los.uniform(-.3, .3)
        _kleks((math.cos(a) * h * .235, math.sin(a) * h * .235, h * los.uniform(.62, .78)), h * .225 * los.uniform(.85, 1.15), m if i % 3 else 'zielen_j', .8)


def _krzew(nr):
    los = W.los
    for i in range(1 + (nr % 3 > 0)):
        a = math.pi * i + nr
        r = los.uniform(1.6, 2.2)
        _kleks((math.cos(a) * 1.3 * (nr % 3 > 0), math.sin(a) * 1.3 * (nr % 3 > 0), r * .6), r, ('zielen', 'zielen_j')[(i + nr) % 2], .8)


def donica(x, y, z, r=2.6, co='krzew'):
    R = sys.modules['rzeczy']
    if co != 'krzew' and R.STROP[0] and R.STROP[0](x, y, 3) < z + 13:
        co = 'krzew'
    ORY['obrot']((x, y, z), (0, 0, 1), [(0, r * .76), (2.6, r)], 'kosc_j', 7)
    ORY['obrot']((x, y, z), (0, 0, 1), [(2.5, r * .84), (3.1, 0)], 'ziemia', 6)
    {'krzew': R.krzew, 'palma': R.palma, 'drzewo': R.drzewo}[co](x, y, z + 2.2, r / 2.1 if co == 'krzew' else .72)


def zywoplot(P, z, w=2.4, h=3.2, donica=1.5, kwiaty=False):
    los = W.los
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]
    n = max(4, int(d[-1] / 2.0))
    s = np.linspace(0, d[-1], n)
    Q = np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1]), 0 * s + z]
    listwa(Q, w + .9, donica, 'kosc_j', (0, 0, 1), .25)
    T = ORY['jedn'](np.gradient(Q, axis=0))
    N = np.c_[-T[:, 1], T[:, 0], 0 * s]
    k = np.array([[los.uniform(.86, 1.12) for _ in range(7)] for _ in range(n)])
    e = np.clip(np.minimum(s, d[-1] - s) / 1.2, .25, 1) ** .5
    i = sorted({0, n - 1} | set(range(1, n - 1, 3)))
    a = np.array([-.25, .8, math.pi - .8, math.pi + .25])
    R = Q[i][:, None] + N[i][:, None] * (np.cos(a)[None] * w * .54 * k[i][:, [0, 2, 4, 6]] * e[i][:, None])[..., None]
    R[..., 2] = z + donica - .3 + np.maximum(np.sin(a) * 1.25, -.1)[None] * h * k[i][:, [0, 2, 4, 6]] * e[i][:, None]
    _loft(R, 'zielen', False)
    if kwiaty:
        KW = sys.modules['rzeczy'].KWIATY
        for j in range(1, n - 1):
            for g in range(2):
                q = Q[j] + N[j] * los.uniform(-.4, .4) * w
                m, b = los.choice(KW[:3]), los.uniform(0, 1.5)
                if (j + g) % 4 == 0:
                    W.pud(q[0], q[1], z + donica + h * .6, z + donica + h * 1.12, 1.7, 1.1, m, 0, 0, b)


# ------------------------------------------------------------------ meble
def bok(p, dy, mat, y=0.0):
    """Mebel jako graniastosłup o bocznym przekroju p [(x, z)] i szerokości dy."""
    _loft(np.array([[(a, y + s * dy / 2, b) for a, b in p] for s in (-1, 1)]), mat, False)


def _lezak():
    bok([(-3.5, 1.9), (-.6, .5), (3.75, .5), (3.75, 1.55), (-.6, 1.55), (-3.4, 2.95)], 2.4, 'tkanina')


def _krzeslo():
    bok([(-1.2, 1.1), (.9, 1.1), (.9, 1.95), (-.7, 1.95), (-1.15, 3.9)], 1.8, 'tkanina')


def _stolik(r):
    ORY['obrot']((0, 0, 2.5), (0, 0, 1), [(0, r * .92), (.5, r)], 'kosc_j', 7 if r > 2 else 6, False)
    ORY['obrot']((0, 0, 3.0), (0, 0, 1), [(0, .42), (.95, 0)], 'cieplo', 3)


def _lampa(h):
    ORY['obrot']((0, 0, 0), (0, 0, 1), [(0, .24), (h, .18)], 'chrom', 3)
    ORY['obrot']((0, 0, h), (0, 0, 1), [(-.85, 0), (0, .9), (.85, 0)], 'cieplo', 5)


def _kanapa(dl):
    bok([(-1.8, .3), (1.7, .3), (1.7, 1.8), (-.9, 1.8), (-1.0, 3.4), (-1.8, 3.4)], dl + .8, 'tkanina')


def _luneta():
    ORY['obrot']((0, 0, 0), (0, 0, 1), [(0, 1.1), (4.9, .15)], 'chrom', 3, False)
    W.walec((-1.7, 0, 4.7), (2.4, 0, 6.7), .36, 'kosc_j', 5, .56)


def _fortepian():
    p = [(3.6, -2.4), (3.6, 2.2), (.4, 2.2), (-3.6, .6), (-4.6, -.8), (-3.9, -2.4)]
    ORY['gran'](p, 1.6, 4.0, 'lakier', 0)
    V = np.array([(x, y, 4.1 + (y + 2.5) * 1.05) for x, y in p])
    _loft(np.stack([V, V + (0, -.2, .3)]), 'lakier', False)
    W.pud(4.3, 0, 2.3, 2.9, 1.4, 3.9, 'tkanina', 0)
    W.pud(7.0, 0, 0, 1.9, 1.4, 2.6, 'lakier', 0)


def _lozko(sz):
    W.pud(0, 0, .2, 2.2, 7.8, sz, 'tkanina', 0)
    W.pud(1.4, 0, 1.6, 2.6, 5.2, sz + .3, 'tkanina_g', 0)
    W.pud(-4.0, 0, 0, 4.4, .6, sz + 2.2, 'drewno', 0)


def lada(P, z, w=2.6, h=4.3, stolki=1, zamkniety=False):
    los = W.los
    P = np.asarray(P, float)
    Q = np.c_[P, 0 * P[:, 0] + z]
    listwa(Q, w, h - .4, 'drewno')
    listwa(Q, w + .5, .45, 'cieplo', dh=h - 1.0)
    listwa(Q, w + 1.3, .6, 'kamien', dh=h - .5)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    T = ORY['jedn'](np.gradient(P, axis=0))
    for s in np.arange(2.0, d[-1] - 1, 3.3):
        p = np.array([np.interp(s, d, P[:, i]) for i in (0, 1)])
        t = np.array([np.interp(s, d, T[:, i]) for i in (0, 1)])
        n = np.array([-t[1], t[0]]) * stolki
        q = p + n * (w / 2 + 2.0)
        W.pud(q[0], q[1], z + 2.4, z + 3.2, 1.7, 1.7, 'chrom', 0, 0, math.atan2(t[1], t[0]))
        if los.random() < .5:
            sys.modules['rzeczy'].czlowiek(q[0], q[1], z + 1.0, math.atan2(-n[1], -n[0]), 'siedzi')


def balustrada(P, z, h=4.4, mat='szyba'):
    P = np.asarray(P, float)
    Q = np.c_[P, 0 * P[:, 0] + z]
    listwa(Q, .3, h, mat, faza=0)
    listwa(Q, .6, .45, 'chrom', dh=h)


def schody(x0, x1, y0, y1, z0, z1, mat='kamien', porecz=True):
    """Stopnie trzy razy większe niż w pełnej wersji, na każdym ciepła linia."""
    n = max(3, round(abs(z1 - z0) / 2.1))
    dx = (x1 - x0) / n
    p = []
    for i in range(n):
        z = z1 - (z1 - z0) * i / n
        p += [(x0 + dx * i, z), (x0 + dx * (i + 1), z)]
    p += [(x1, z0 - .2), (x0, z0 - .2)]
    _loft(np.array([[(a, y, b) for a, b in p] for y in (y0, y1)]), mat, False)
    s = 1 if x1 > x0 else -1
    for i in range(n):
        z = z1 - (z1 - z0) * i / n
        W.pud(x0 + dx * (i + 1) + .05 * s, (y0 + y1) / 2, z - .45, z - .1, .32, abs(y1 - y0) * .92, 'cieplo', 0)
    if porecz:
        for y in (y0, y1):
            Q = np.array([(x0, y, z1), (x1, y, z0)], float)
            listwa(Q, .3, 4.2, 'szyba', faza=0)
            listwa(Q, .42, .36, 'chrom', dh=4.2)


def basen(P, z, h=1.1, mat='kamien', brzeg=2.0):
    P = np.asarray(P, float)
    P = P[obwod(np.c_[P, 0 * P[:, 0]][:, None], .13)]
    T = ORY['jedn'](np.roll(P, -1, 0) - np.roll(P, 1, 0))
    N = np.c_[T[:, 1], -T[:, 0]]
    A, B, o = P, P + N * brzeg, 0 * P[:, 0]
    Q = np.stack([np.c_[A, o + z - .1], np.c_[B, o + z - .1], np.c_[B, o + z + h], np.c_[A, o + z + h]], 1)
    _loft(np.concatenate([Q, Q[:1]]), mat, False, (False, False))
    R = np.c_[B + N * .1, o + z]            # ciepła obwódka przy podłodze: z góry od niej poznaje się basen
    R = np.stack([R - np.c_[N * .3, o], R + np.c_[N * .42, o], R + np.c_[N * .05, o + .5]], 1)
    _loft(np.concatenate([R, R[:1]]), 'cieplo', False, (False, False))
    I = P + N * .1
    _loft(np.stack([np.c_[I, o + z + .05], np.c_[I, o + z + h - .3]]), 'woda', False)


# ------------------------------------------------------------------ pokoje za szybą, rzędy okien
def _pokoj(nr):
    """Kabina 24 x 17 x 12: świecąca ściana, drzwi, łóżko z zagłówkiem i pledem."""
    a = -4.6 if nr % 2 else 4.6
    W.pud(a * .7, 16.6, .5, 11.0, 16.0, .7, 'pokoj', 0)
    W.pud(-a * 1.75, 16.4, 0, 8.6, 4.4, .8, 'drewno', 0)
    W.pud(a * .55, 11.2, .2, 2.3, 6.6, 8.4, 'tkanina', 0)
    W.pud(a * .55, 9.0, 1.0, 2.6, 6.9, 3.6, ('tkanina_g', 'tkanina_k')[nr // 2 % 2], 0)
    W.pud(a * .55, 15.6, 0, 4.6, 9.6, .8, 'drewno', 0)


def _zaslony(nr):
    W.pud(-6.5 + nr * 13.0, .15, .3, 11.4, 10.5, .7, 'pokoj_s', 0)


def _kabina(nr, sz, gl, wys):
    W.pud(-sz / 2, gl / 2, 0, wys, .9, gl, 'kosc_j', 0)
    W.pud(0, gl + .5, 0, wys, sz, 1.0, 'sciana', 0)
    a = -sz * .20 if nr % 2 else sz * .20
    W.pud(a * .6, gl - .2, .8, wys - 1.2, sz * .62, .7, 'pokoj', 0)
    W.pud(a, gl - 5.6, 0, 2.4, 6.2, 8.0, 'tkanina', 0)


def rzad(S, u0, u1, z0, z1, gl=6.5, szer=15.0, strop=False):
    """Rząd okien: sąsiednie okna o tym samym świetle to jedna tafla, słupek co trzecie okno."""
    K = sys.modules['kanaly']
    los = W.los
    p = K.Poklad(S, u0, u1, z0, z1, n=90, hmin=2.0)
    LUZ[0] = True
    p.bryla(gl, 'kosc_j', 'popiel', strop)
    LUZ[0] = False
    k = max(1, round(p.L / szer))
    kr = p.L / k
    rz = []
    for j in range(k):
        s = (j + .5) * kr
        h = min(p.wys(s - kr * .4), p.wys(s + kr * .4))
        if j and not j % 3:
            p.szczeblina(j * kr, 1.7, 'popiel_c')
        if h < 5:
            continue
        rz.append((j, h, K.OKNA[int(los.random() * len(K.OKNA))]))
        if h > 9 and los.random() < .10:
            x, y, z, kat = p.miejsce(s + los.uniform(-4, 4), 3.2)
            czlowiek(x, y, z, kat + 1.57)
    i = 0
    while i < len(rz):
        e = i
        while e + 1 < len(rz) and rz[e + 1][0] == rz[e][0] + 1 and rz[e + 1][2] == rz[i][2] and e - i < 3 and abs(rz[e + 1][1] - rz[i][1]) < 1.2:
            e += 1
        a, b, h = rz[i][0] * kr + .9, (rz[e][0] + 1) * kr - .9, min(q[1] for q in rz[i:e + 1])
        Q = []
        for s in (a, b):
            x, y, z, kat = p.miejsce(s, gl - .9)
            x2, y2, _, _ = p.miejsce(s, gl - .2)
            Q.append([(x, y, z + .9), (x2, y2, z + .9), (x2, y2, z + h - 1.1), (x, y, z + h - 1.1)])
        _loft(np.array(Q), rz[i][2], False)
        i = e + 1


def kopula(a, b, h, zebra=8, pierscien=True, k0=0.0):
    """Szklana kopuła z krawędziami pod żebrami."""
    m, n = 5, zebra * max(1, round(boki(max(a, b), 64, TOL_SZ) / zebra))
    f = np.linspace(k0, math.pi / 2, m)
    th = np.linspace(0, TAU, n, endpoint=False) + TAU * .5 / zebra
    V, F = [], []
    for gr in (0.0, .7):
        V += [(math.cos(w) * math.cos(q) * (a - gr), math.sin(w) * math.cos(q) * (b - gr), math.sin(q) * (h - gr)) for q in f[:-1] for w in th]
        V.append((0, 0, h - gr))
    s = (m - 1) * n + 1
    for o in (0, s):
        S = [(o + i * n + j, o + i * n + (j + 1) % n, o + (i + 1) * n + (j + 1) % n, o + (i + 1) * n + j) for i in range(m - 2) for j in range(n)]
        S += [(o + (m - 2) * n + j, o + (m - 2) * n + (j + 1) % n, o + s - 1) for j in range(n)]
        F += [tuple(reversed(q)) for q in S] if o else S
    F += [((j + 1) % n, j, s + j, s + (j + 1) % n) for j in range(n)]
    W.emituj(V, F, 'szyba', True)
    q = np.r_[f[:-1], math.pi / 2 - .06]
    for i in range(zebra):
        w = TAU * (i + .5) / zebra
        P = np.c_[math.cos(w) * np.cos(q) * a, math.sin(w) * np.cos(q) * b, np.sin(q) * h]
        N = ORY['jedn'](np.c_[math.cos(w) * np.cos(q) / a, math.sin(w) * np.cos(q) / b, np.sin(q) / h])
        listwa(P, np.interp(q, [0, 1.5], [1.1, .6]), .8, 'kosc_j', N, 0, -.3)
    if pierscien:
        W.obrot((0, 0, h - .5), (0, 0, 1), [(0, 2.2), (1.2, 1.3)], 'kosc_j', 8)


# ------------------------------------------------------------------ szalupy i promy
def _pasy(x, b, d, t, f, plan):
    """Kadłub łódki z pasów: f [(ułamek wysokości, ułamek szerokości)], plan [(od, do, materiał, zwężenie)]."""
    for i, j, m, w in plan:
        L_ = [(q, k * w) for q, k in f[i:j + 1]]
        Q = [np.c_[x, b * k, d + (t - d) * q] for q, k in L_] + [np.c_[x, -b * k, d + (t - d) * q] for q, k in L_[::-1]]
        _loft(np.stack(Q, 1), m, False)


def _szalupa():
    """Szalupa z płaskich połaci: pas okien przecięty słupkami, dach i silniki na rufie."""
    x = np.array([21.4, 14.5, -8, -20.6])
    b, d, g = np.array([.5, 5.6, 6.9, 5.3]), np.array([4.4, .6, 0, 1.8]), np.array([6.6, 6.0, 5.8, 6.1])
    _loft(np.stack([np.c_[x, 0 * x, d], np.c_[x, b * .8, d + (g - d) * .35], np.c_[x, b, g], np.c_[x, -b, g], np.c_[x, -b * .8, d + (g - d) * .35]], 1), 'kosc', True)
    x, b, t = np.array([16.4, 7, -6, -17.6]), np.array([2.4, 5.7, 5.8, 4.4]), np.array([7.4, 12.6, 12.7, 9.6])
    _pasy(x, b, 0 * x + 5.6, t, [(0, 1.0), (.34, 1.0), (.68, .90), (1.0, .42)], ((0, 1, 'pomarancz', 1.0), (1, 2, 'szklo', .985), (2, 3, 'pomarancz', 1.0)))
    for a in (3.6, -2.4, -9.6):
        W.pud(a, 0, 7.8, 10.5, 1.3, 11.5, 'pomarancz', 0)
    W.pud(-20.4, 0, 1.6, 5.0, 2.6, 6.6, 'grafit', 0)


def _prom():
    x = np.array([20.5, 13, 4, -8, -19.5])
    b, d, t = np.array([.6, 5.4, 6.3, 6.3, 4.6]), np.array([3.4, .7, 0, 0, 1.9]), np.array([4.6, 9.2, 10.8, 10.8, 8.2])
    _pasy(x, b, d, t, [(0, .45), (.40, 1.0), (.64, .92), (.88, .62), (1.0, .22)], ((0, 1, 'kosc', 1.0), (1, 3, 'szklo', .985), (3, 4, 'kosc', 1.0)))
    for s in (1, -1):
        W.obrot((-18.6, s * 2.6, 4.6), (-1, 0, 0), [(0, 1.9), (3.4, 2.0)], 'silnik', 8)
        W.obrot((-21.9, s * 2.6, 4.6), (-1, 0, 0), [(0, 1.5), (.4, 1.5)], 'zar', 7)
        W.gran([(-9, s * 5.4), (-15.5, s * 9.4), (-18.4, s * 9.6), (-17.4, s * 4.6)][::s], 3.4, 4.3, 'kosc_j', 0)


# ------------------------------------------------------------------ podmiana
# na oddalenie (z tych brył wybiera `oddalenie.py`): luz odejścia, luz względny, najmniejsza bryła, światło i drut
DALEKO = {'dal1': (6.0, 2.5, 8.0, 5.0, 1.0), 'dal2': (15.0, 4.0, 16.0, 10.0, 2.0)}


def ustaw(poziom):
    global TOL, TOL_POD, TOL_SZ, TOLP, TOLP_D, WZGL, DROBNE, DROBNE_SW, CIENKIE
    if poziom in DALEKO:
        k, WZGL, DROBNE, DROBNE_SW, CIENKIE = DALEKO[poziom]
        TOL, TOL_POD, TOL_SZ, TOLP, TOLP_D = TOL * k, TOL * k, TOL_SZ * k, TOLP * k, TOLP_D * k


def wlacz(poziom='gra'):
    """Podmienia narzędzia w modułach wspólnych. Kolejność ma znaczenie: moduły biorą funkcje po nazwie przy wczytaniu."""
    ustaw(poziom)

    def podmien(modul, **f):
        for n, g in f.items():
            ORY.setdefault(n, getattr(modul, n))
            setattr(modul, n, g)
    podmien(W, dopisz=dopisz, gran=gran, pud=pud, obrot=obrot, rura=rura)
    import powierzchnie as G
    for n in ('ramy_krzywej', '_siatka', '_obwod', 'stale', 'jedn'):
        ORY[n] = getattr(G, n)
    podmien(G, loft=loft, listwa=listwa, podklad=podklad, emituj_np=emituj_np)
    import powloki
    podmien(powloki, rura_gladka=rura_gladka)
    import plyty
    podmien(plyty, plat=plat, nakladka=nakladka, sciety=sciety, wlaz=wlaz, panel=panel, zaluzja=zaluzja, lampki=lampki, skrzynki=skrzynki, manewrowe=manewrowe, rysuj=rysuj, napis=napis,
            sruby=lambda *a, **k: None, _rysy_plyty=lambda *a, **k: None)
    import wspolne
    podmien(wspolne, skorupa=skorupa)
    import rzeczy
    podmien(rzeczy, czlowiek=czlowiek, donica=donica, zywoplot=zywoplot, lada=lada, balustrada=balustrada, schody=schody, basen=basen)
    for w, f in ((rzeczy.LEZAK, _lezak), (rzeczy.KRZESLO, _krzeslo), (rzeczy.STOLIK, _stolik), (rzeczy.STOL, _stolik), (rzeczy.LAMPA, _lampa), (rzeczy.LAMPKA, _lampa),
                 (rzeczy.KANAPA, _kanapa), (rzeczy.SOFA, _kanapa), (rzeczy.LUNETA, _luneta), (rzeczy.FORTEPIAN, _fortepian), (rzeczy.LOZKO, _lozko)):
        w.f = f
    for lista, f in ((rzeczy.PALMY, _palma), (rzeczy.DRZEWA, _drzewo), (rzeczy.KRZEWY, _krzew)):
        for w in lista:
            w.f = f


def po_wczytaniu():
    """Wzory i funkcje należące do modułów jachtu."""
    M = sys.modules
    if 'burty' in M:
        b = M['burty']
        for w in b.POKOJE:
            w.f = _pokoj
        for w in b.ZASLONY:
            w.f = _zaslony
        b.SZALUPA.f, b.PROM.f = _szalupa, _prom
    if 'hotel' in M:
        for w in M['hotel'].KABINY:
            w.f = _kabina
    if 'galerie' in M:
        M['galerie'].kopula = kopula
    for m in ('kanaly', 'atrium'):
        if m in M:
            M[m].rzad = rzad
