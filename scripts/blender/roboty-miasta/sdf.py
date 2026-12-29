# ROBOTY MIASTA — BRYŁY Z POLA ODLEGŁOŚCI. Kształt to funkcja f(p) → odległość od powierzchni [m] (ujemna w środku), p: tablica (3, n).
# Zaokrąglone krawędzie, szczeliny płyt i gniazda śrub są działaniami na odległościach, a normalna i wypukłość wychodzą wprost ze wzoru,
# więc odbicia są gładkie, a otarcia trafiają na krawędzie. Sam numpy, bez Blendera.
#
#   f = roz(walec(.05, .04, .004), walec(.02, .05, .002), .002)      # krążek z otworem i sfazowanym brzegiem
#   P, N, K, I = siatkuj(f, h=.0012)                                 # wierzchołki, normalne, wypukłość 0…1, trójkąty
#
# Każda bryła jest pełna. Płyta pancerza wchodzi w rdzeń, a trójkąty schowane w innej bryle tej samej części zdejmuje `siatkuj(…, inni=)`.
import numpy as np

A = lambda *a: np.array(a, float)
PI = np.pi
DUZO = 9.0


def _os(p, os):
    """(a, b, wzdłuż osi)."""
    return (p[1], p[2], p[0]) if os == 'x' else (p[2], p[0], p[1]) if os == 'y' else (p[0], p[1], p[2])


def obrot(os, kat):
    """Macierz obrotu wokół osi (Rodrigues), kąt w stopniach."""
    k = A(*os); k = k / np.linalg.norm(k); a = np.radians(kat); K = A([0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


# ── bryły ──

def kula(r, c=(0, 0, 0)):
    return lambda p: np.sqrt((p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2) - r


def elipsoida(rx, ry, rz, c=(0, 0, 0)):
    def f(p):
        x, y, z = p[0] - c[0], p[1] - c[1], p[2] - c[2]; k = np.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2); g = np.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2 + (z / rz ** 2) ** 2)
        return k * (k - 1) / np.maximum(g, 1e-9)
    return f


def pudelko(w, r=.002, c=(0, 0, 0)):
    """Prostopadłościan o bokach `w` z krawędziami zaokrąglonymi promieniem `r`."""
    h = A(*w) / 2 - r
    def f(p):
        q = [np.abs(p[i] - c[i]) - h[i] for i in range(3)]; m = np.maximum(np.maximum(q[0], q[1]), q[2])
        return np.sqrt(np.maximum(q[0], 0) ** 2 + np.maximum(q[1], 0) ** 2 + np.maximum(q[2], 0) ** 2) + np.minimum(m, 0) - r
    return f


def walec(r, h, f=.001, c=(0, 0, 0), os='z'):
    """Walec o promieniu `r` i wysokości `h` (środek w `c`), krawędzie denek zaokrąglone `f`."""
    def g(p):
        a, b, s = _os(p, os); ca, cb, cs = _os(c, os); q = np.sqrt((a - ca) ** 2 + (b - cb) ** 2) - (r - f); w = np.abs(s - cs) - (h / 2 - f)
        return np.sqrt(np.maximum(q, 0) ** 2 + np.maximum(w, 0) ** 2) + np.minimum(np.maximum(q, w), 0) - f
    return g


def kapsula(a, b, r1, r2=None):
    """Zaokrąglony stożek od punktu `a` (promień r1) do `b` (r2)."""
    a, b = A(*a), A(*b); r2 = r1 if r2 is None else r2; ba = b - a; l2 = ba @ ba; rr = r1 - r2; a2 = l2 - rr * rr; il2 = 1 / l2
    def f(p):
        pa = [p[i] - a[i] for i in range(3)]; y = pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]; z = y - l2
        x2 = sum((pa[i] * l2 - ba[i] * y) ** 2 for i in range(3)); y2, z2 = y * y * l2, z * z * l2; k = np.sign(rr) * rr * rr * x2
        o = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
        o = np.where(np.sign(z) * a2 * z2 > k, np.sqrt(x2 + z2) * il2 - r2, o); return np.where((np.sign(z) * a2 * z2 <= k) & (np.sign(y) * a2 * y2 < k), np.sqrt(x2 + y2) * il2 - r1, o)
    return f


def polprzestrzen(n, d=0.0):
    """Ujemna po stronie przeciwnej do `n`: płaszczyzna n·p = d."""
    n = A(*n); n = n / np.linalg.norm(n); return lambda p: p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d


def wielokat(P, r=0.0):
    """Odległość w płaszczyźnie (u, v) od zamkniętego wielokąta, z rogami zaokrąglonymi `r` (kształt rośnie o r)."""
    P = np.asarray(P, float); Q = np.roll(P, -1, 0)
    def f(u, v):
        d = np.full(np.shape(u), 1e9, np.asarray(u).dtype); s = np.ones(np.shape(u), bool)
        for (ax, ay), (bx, by) in zip(P, Q):
            ex, ey = bx - ax, by - ay; wx, wy = u - ax, v - ay; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
            c1, c2, c3 = v >= ay, v < by, ex * wy > ey * wx; s ^= (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
        return np.where(s, 1, -1) * np.sqrt(d) - r
    return f


def prostokat(a, b, r=0.0, c=(0, 0)):
    """Prostokąt w płaszczyźnie o bokach a × b, rogi `r`."""
    def f(u, v):
        x, y = np.abs(u - c[0]) - a / 2 + r, np.abs(v - c[1]) - b / 2 + r; return np.sqrt(np.maximum(x, 0) ** 2 + np.maximum(y, 0) ** 2) + np.minimum(np.maximum(x, y), 0) - r
    return f


def toczenie(prof, c=(0, 0, 0), os='z', spl=1.0):
    """Bryła obrotowa z kształtu w płaszczyźnie (promień, wzdłuż osi). `spl`: spłaszczenie drugiej osi przekroju (elipsa)."""
    def f(p):
        a, b, s = _os(p, os); ca, cb, cs = _os(c, os); return prof(np.sqrt((a - ca) ** 2 + ((b - cb) / spl) ** 2), s - cs)
    return f


def wyciagniecie(ksz, h, f=.001, c=(0, 0, 0), os='z'):
    """Kształt płaski wyciągnięty na wysokość `h` wzdłuż osi, krawędzie `f`."""
    def g(p):
        a, b, s = _os(p, os); ca, cb, cs = _os(c, os); q = ksz(a - ca, b - cb) + f; w = np.abs(s - cs) - (h / 2 - f)
        return np.sqrt(np.maximum(q, 0) ** 2 + np.maximum(w, 0) ** 2) + np.minimum(np.maximum(q, w), 0) - f
    return g


def _gladko(x, y):
    """Krzywa przez punkty bez przestrzeleń (Fritsch–Carlson), stablicowana."""
    x, y = np.asarray(x, float), np.asarray(y, float); h = np.diff(x); d = np.diff(y, axis=0) / h[:, None]; m = np.zeros_like(y); m[0], m[-1] = d[0], d[-1]; a, b = d[:-1], d[1:]; w1, w2 = (2 * h[1:] + h[:-1])[:, None], (h[1:] + 2 * h[:-1])[:, None]
    with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(a * b > 0, (w1 + w2) / (w1 / a + w2 / b), 0)
    q = np.linspace(x[0], x[-1], 1025); i = np.clip(np.searchsorted(x, q, 'right') - 1, 0, len(h) - 1); t = ((q - x[i]) / h[i])[:, None]; H = h[i][:, None]
    T = (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * H * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * H * m[i + 1]
    return q, T


def loft(prz, wyk=2.5, r=.012, os='z', konce=(True, True)):
    """Bryła z przekrojów [(s, szerokość a, szerokość b[, przesunięcie a[, przesunięcie b]])] wzdłuż osi (a, b — dwie pozostałe osie po kolei),
    o obrysie superelipsy `wyk`. Końce ścięte płasko i zaokrąglone `r`; `konce`: które."""
    P = sorted([tuple(q) + (0,) * (5 - len(q)) for q in prz]); s0, s1 = P[0][0], P[-1][0]; q, T = _gladko([k[0] for k in P], [k[1:] for k in P]); T[:, :2] /= 2; dT = np.gradient(T, q, axis=0)
    def f(p):
        a, b, s = _os(p, os); t = np.clip((s - s0) / (s1 - s0), 0, 1) * 1024; i = np.minimum(t.astype(np.int32), 1023); u = (t - i).astype(a.dtype)
        w = [(T[i, k] + (T[i + 1, k] - T[i, k]) * u).astype(a.dtype) for k in range(4)]; g = np.maximum(np.abs(dT[i, 0]), np.abs(dT[i, 1])).astype(a.dtype)
        x, y = np.abs(a - w[2]), np.abs(b - w[3]); k = ((x / w[0]) ** wyk + (y / w[1]) ** wyk + 1e-12) ** (1 / wyk); ro = np.sqrt(x * x + y * y)
        # odległość promieniowa poprawiona o skos ściany; blisko osi wystarcza mniejsza półoś
        d = np.where(k > .25, ro * (1 - 1 / np.maximum(k, .05)), -np.minimum(w[0], w[1]) * (1 - k)) / np.sqrt(1 + g * g)
        for war, e in ((konce[0], s0 - s), (konce[1], s - s1)):
            if war: d = _iz(d, e, r)
            else: d = np.maximum(d, e)
        return d
    return f


# ── działania ──

def _iz(a, b, r):
    """Część wspólna z krawędzią zaokrągloną promieniem r."""
    return np.minimum(-r, np.maximum(a, b)) + np.sqrt(np.maximum(a + r, 0) ** 2 + np.maximum(b + r, 0) ** 2) if r > 0 else np.maximum(a, b)


def _su(a, b, r):
    """Suma z wklęsłym łukiem r w styku."""
    return np.maximum(r, np.minimum(a, b)) - np.sqrt(np.maximum(r - a, 0) ** 2 + np.maximum(r - b, 0) ** 2) if r > 0 else np.minimum(a, b)


def suma(*f, r=0.0):
    def g(p):
        d = f[0](p)
        for q in f[1:]: d = _su(d, q(p), r)
        return d
    return g


def miekko(k, *f):
    """Suma zlewająca bryły na odległości `k`."""
    def g(p):
        d = f[0](p)
        for q in f[1:]: e = q(p); h = np.maximum(k - np.abs(d - e), 0) / k; d = np.minimum(d, e) - h * h * k * .25
        return d
    return g


def czesc(*f, r=.002):
    def g(p):
        d = f[0](p)
        for q in f[1:]: d = _iz(d, q(p), r)
        return d
    return g


def roz(f, *od, r=.002):
    """`f` bez brył `od`, krawędzie wycięcia zaokrąglone."""
    def g(p):
        d = f(p)
        for q in od: d = _iz(d, -q(p), r)
        return d
    return g


def odsun(f, t): return lambda p: f(p) - t


def gdzie(f, c=(0, 0, 0), R=None):
    """Bryła przesunięta do `c` i obrócona macierzą `R`."""
    c = A(*c)
    if R is None: return lambda p: f([p[i] - c[i] for i in range(3)])
    R = np.asarray(R, float)
    def g(p): q = [p[i] - c[i] for i in range(3)]; return f([q[0] * R[0, i] + q[1] * R[1, i] + q[2] * R[2, i] for i in range(3)])
    return g


def symetria(f, os=1):
    """Bryła powtórzona po drugiej stronie płaszczyzny (domyślnie y → −y)."""
    return lambda p: f([np.abs(p[i]) if i == os else p[i] for i in range(3)])


def wkolo(f, n, os='z', faza=0.0):
    """Bryła powtórzona `n` razy wokół osi (wzór leży przy kącie `faza` [stopnie])."""
    k = 2 * PI / n; fa = np.radians(faza)
    def g(p):
        a, b, s = _os(p, os); ro = np.sqrt(a * a + b * b); th = np.arctan2(b, a) - fa; th = th - k * np.round(th / k) + fa; q = [ro * np.cos(th), ro * np.sin(th), s]
        return f([q[2], q[0], q[1]] if os == 'x' else [q[1], q[2], q[0]] if os == 'y' else q)
    return g


def szereg(f, krok, n, os=2):
    """Bryła powtórzona `n` razy co `krok` wzdłuż osi, symetrycznie wokół zera."""
    def g(p): i = np.clip(np.round(p[os] / krok + (n - 1) / 2), 0, n - 1) - (n - 1) / 2; return f([p[k] - i * krok if k == os else p[k] for k in range(3)])
    return g


def blisko(f, c, R):
    """Drobiazg liczony tylko w kuli `R` wokół `c`; dalej jest po prostu daleko."""
    def g(p):
        d2 = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; m = d2 < R * R; o = np.full(np.shape(d2), DUZO, np.asarray(p[0]).dtype)
        if m.any(): o[m] = np.minimum(f([np.asarray(p[i])[m] for i in range(3)]), DUZO)
        # między drobiazgiem a brzegiem kuli odległość ma rosnąć, nie skakać
        return np.where(m, o, np.maximum(np.sqrt(d2) - R * .5, R * .25))
    return g


def szczelina(g, w=.003):
    """Szczelina wzdłuż powierzchni g = 0 (do `roz`)."""
    return lambda p: np.abs(g(p)) - w / 2


def napis(tekst, wys, czcionka='bahnschrift.ttf', odmiana='Bold', odstep=0.0):
    """Napis jako kształt płaski (u w prawo, v w górę, środek w zerze) → (funkcja, szerokość)."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
    K = 220; f = ImageFont.truetype(czcionka, K)
    try: f.set_variation_by_name(odmiana)
    except Exception: pass
    litery = [(z, f.getlength(z) + odstep * K) for z in tekst]; W = int(sum(l for _, l in litery)) + 80; im = Image.new('L', (W, K * 2), 0); d = ImageDraw.Draw(im); x = 40
    for z, l in litery: d.text((x, K * .35), z, fill=255, font=f); x += l
    b = im.getbbox(); im = im.crop((b[0] - 24, b[1] - 24, b[2] + 24, b[3] + 24)).filter(ImageFilter.GaussianBlur(3)); H = b[3] - b[1]; T = np.asarray(im, np.float32) / 255; sk = wys / H
    def g(u, v):
        x = np.clip(u / sk + T.shape[1] / 2 - .5, 0, T.shape[1] - 1.001); y = np.clip(T.shape[0] / 2 - .5 - v / sk, 0, T.shape[0] - 1.001); i, j = x.astype(np.int32), y.astype(np.int32); a, c = x - i, y - j
        t = (T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - c) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * c; poza = np.maximum(np.maximum(np.abs(u) - T.shape[1] / 2 * sk, np.abs(v) - T.shape[0] / 2 * sk), 0)
        return (.5 - t) * 7.5 * sk + poza
    return g, (b[2] - b[0]) * sk


# ── siatka ──

_ROGI = np.array([[i & 1, i >> 1 & 1, i >> 2 & 1] for i in range(8)])
_KRAW = [(a, b) for a in range(8) for b in range(a + 1, 8) if bin(a ^ b).count('1') == 1]


def _licz(f, P, ile=1_500_000):
    """f na punktach (n, 3) kawałkami."""
    if len(P) <= ile: return np.asarray(f([P[:, 0], P[:, 1], P[:, 2]]))
    return np.concatenate([np.asarray(f([P[i:i + ile, 0], P[i:i + ile, 1], P[i:i + ile, 2]])) for i in range(0, len(P), ile)])


def gradient(f, P, e):
    g = np.empty_like(P)
    for k in range(3): d = np.zeros(3); d[k] = e; g[:, k] = (_licz(f, P + d) - _licz(f, P - d)) / (2 * e)
    return g


def zakres(f, R=.9, c=(0, 0, 0), krok=.02):
    """Pudło bryły z rzadkiej kratki."""
    krok = max(krok, R / 45); n = int(np.ceil(2 * R / krok)); a = [np.linspace(c[i] - R, c[i] + R, n + 1) for i in range(3)]; G = np.stack(np.meshgrid(*a, indexing='ij'), -1).reshape(-1, 3); G = G[_licz(f, G) < krok * 1.8]
    if not len(G): raise ValueError('bryła poza zakresem')
    return G.min(0) - krok, G.max(0) + krok


def siatkuj(f, h=.0016, pud=None, inni=None, schowaj=.0004, R=.9, c=(0, 0, 0), krz=1.0, fk=None):
    """Powierzchnia f = 0 → (wierzchołki, normalne, wypukłość 0…1, trójkąty). `krz`: ile razy łagodniejsza krawędź liczy się już jako ostra (wielka maszyna ma duże zaokrąglenia); `fk`: pole, z którego liczy się wypukłość, gdy bryła to tylko pomalowany kawałek większej. `inni`: odległość od innych brył tej samej części; trójkąt, który
    cały leży w nich głębiej niż `schowaj`, odpada."""
    lo, hi = pud if pud else zakres(f, R, c); lo, hi = A(*lo), A(*hi); B = 8; b = B * h; nb = np.maximum(np.ceil((hi - lo) / b).astype(int), 1)
    I = np.stack(np.meshgrid(*[np.arange(n) for n in nb], indexing='ij'), -1).reshape(-1, 3); S = lo + (I + .5) * b; d = _licz(f, S); pr = .8661 * b; ok = np.abs(d) < pr * 1.45 + h
    if inni is not None: ok &= _licz(inni, S) > -(pr * 1.3 + schowaj)
    I = I[ok]
    if not len(I): return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0), np.zeros((0, 3), int)
    r = np.arange(B + 1); L = np.stack(np.meshgrid(r, r, r, indexing='ij'), -1).reshape(-1, 3); V, Kl, Zn = [], [], []; N = nb * B + 2
    for od in range(0, len(I), 1600):
        J = I[od:od + 1600]; G = (lo + (J[:, None] * B + L[None]) * h).astype(np.float32).reshape(-1, 3); D = _licz(f, G).reshape(-1, B + 1, B + 1, B + 1)
        C = np.stack([D[:, i:B + i, j:B + j, k:B + k] for i, j, k in _ROGI], -1); zn = C < 0; su = zn.sum(-1); t, x, y, z = np.nonzero((su > 0) & (su < 8)); C, zn = C[t, x, y, z], zn[t, x, y, z]
        s, m = np.zeros((len(t), 3)), np.zeros(len(t))
        for a, e in _KRAW: w = zn[:, a] != zn[:, e]; q = np.where(w, C[:, a] / np.where(w, C[:, a] - C[:, e], 1), 0); s += w[:, None] * (_ROGI[a] + q[:, None] * (_ROGI[e] - _ROGI[a])); m += w
        g = J[t] * B + np.stack([x, y, z], 1); V.append(lo + (g + s / m[:, None]) * h); Kl.append((g[:, 0] * N[1] + g[:, 1]) * N[2] + g[:, 2]); Zn.append(zn[:, [0, 1, 2, 4]])
    V, Kl, Zn = np.concatenate(V), np.concatenate(Kl), np.concatenate(Zn); por = np.argsort(Kl); V, Kl, Zn = V[por], Kl[por], Zn[por]
    if not len(V): return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0), np.zeros((0, 3), int)
    def szukaj(k): i = np.minimum(np.searchsorted(Kl, k), len(Kl) - 1); return i, Kl[i] == k
    kr = [N[1] * N[2], N[2], 1]; Q = []
    for os in range(3):
        u, w = kr[(os + 1) % 3], kr[(os + 2) % 3]; i = np.flatnonzero(Zn[:, 0] != Zn[:, os + 1]); a, wa = szukaj(Kl[i] - u); b_, wb = szukaj(Kl[i] - u - w); e, we = szukaj(Kl[i] - w); dobre = wa & wb & we
        q = np.stack([i, a, b_, e], 1)[dobre]; zw = Zn[i[dobre], 0]; Q.append(np.where(zw[:, None], q, q[:, ::-1]))
    Q = np.concatenate(Q)
    # wierzchołki na powierzchnię: krok Newtona wzdłuż gradientu, nie dalej niż oczko
    V0 = V.copy()
    for _ in range(3):
        g = gradient(f, V, h * .2); dv = -(_licz(f, V) / np.maximum((g * g).sum(1), .05))[:, None] * g; ll = np.linalg.norm(dv, axis=1, keepdims=True); V = V + dv * np.minimum(1, h * .5 / np.maximum(ll, 1e-12))
        o = V - V0; lo_ = np.linalg.norm(o, axis=1, keepdims=True); V = V0 + o * np.minimum(1, h * .95 / np.maximum(lo_, 1e-12))
    e = min(.0004, h * .3); g = gradient(f, V, e); gl = np.linalg.norm(g, axis=1); Nn = g / np.maximum(gl, 1e-9)[:, None]
    k = .0016 * min(krz, 3.0); fk = fk or f; lap = -6 * _licz(fk, V)
    for j in range(3): dd = np.zeros(3); dd[j] = k; lap = lap + _licz(fk, V + dd) + _licz(fk, V - dd)
    K = np.clip((lap / (k * k) / np.maximum(gl, .3) * krz - 70) / 330, 0, 1)
    # przekątna czworokąta tam, gdzie normalne rogów są bliższe
    a, b_, c_, d_ = (Q[:, i] for i in range(4)); w = (Nn[a] * Nn[c_]).sum(1) >= (Nn[b_] * Nn[d_]).sum(1); T = np.concatenate([np.where(w[:, None], np.stack([a, b_, c_], 1), np.stack([a, b_, d_], 1)), np.where(w[:, None], np.stack([a, c_, d_], 1), np.stack([b_, c_, d_], 1))])
    # na grani, gdzie wzór nie ma kierunku, normalna wychodzi z trójkątów
    zle = gl < .25
    if zle.any(): F = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); S_ = np.zeros_like(V); [np.add.at(S_, T[:, j], F) for j in range(3)]; Nn[zle] = S_[zle] / np.maximum(np.linalg.norm(S_[zle], axis=1, keepdims=True), 1e-15); zle = np.linalg.norm(Nn, axis=1) < .5
    if zle.any(): S_ = np.zeros_like(V); [np.add.at(S_, T[:, j], Nn[T[:, (j + 1) % 3]] + Nn[T[:, (j + 2) % 3]]) for j in range(3)]; Nn[zle] = S_[zle] + [0, 0, 1e-6]; Nn[zle] /= np.linalg.norm(Nn[zle], axis=1, keepdims=True)
    if inni is not None: w = _licz(inni, V) < -schowaj; T = T[~w[T].all(1)]
    uz = np.unique(T); m = np.full(len(V), -1); m[uz] = np.arange(len(uz)); return V[uz], Nn[uz], K[uz], m[T]
