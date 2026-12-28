"""Słup dymu dla gry: pętla obrazu, którą `ogienDym.js` kładzie na wstędze idącej za dymem. Zwykły Python z numpy, bez Blendera i bez karty.

  python scripts/blender/ogien/dym.py licz 0 2      co druga klatka od zerowej do .tmp/pozary/dym/ (ok. 40 s na klatkę, więc dwa procesy naraz)
  python scripts/blender/ogien/dym.py zloz          składa klatki w assets/ogien/dym.bin i pokazuje planszę

Kłęby to komórkowy szum w trzech wymiarach (jak w chmurach gry), wycięty w walec o promieniu 1. Światło jest policzone marszem przez tę bryłę
z sześciu stron. Obraz powtarza się w pionie co `DL` promieni i w czasie co `KLATEK` klatek, więc słup może być dowolnie długi.
Kanały RGBA8: R, G nachylenie światła w poprzek i wzdłuż słupa (0,5 — równo), B ile światła w ogóle dochodzi, A krycie.
"""
import gzip, json, math, os, sys
import numpy as np
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
WYJ, PROBY = os.path.join(REPO, 'assets', 'ogien'), os.path.join(REPO, '.tmp', 'pozary', 'dym')
KLATEK, SZER, WYS = 16, 192, 448                 # klatka w pikselach: w poprzek i wzdłuż słupa
POL = 1.32                                       # połowa szerokości obrazu w promieniach słupa
DL = 2 * POL * WYS / SZER                        # długość powtórzenia [promienie]
GLEB = 76                                        # próbek w głąb
SKALE = [(5, 0.46), (11, 0.30), (23, 0.16), (47, 0.08)]        # komórek na długość powtórzenia, udział
KRYCIE, CIEN = 9.0, 3.6                          # krycie i samoocienienie na promień słupa
SREDNIA, ODCHYLENIE = 0.541, 0.0965                # rozkład sumy komórek, stały dla całej pętli
RUCH = 0.24                                      # jak daleko krążą komórki w pętli [bok komórki]


def cechy(n, ziarno):
    """Punkty komórek: tablica modulo (n wzdłuż słupa, 64 w poprzek i w głąb)."""
    r = np.random.default_rng(ziarno)
    m = 32
    return r.random((m, m, n, 3), np.float32), r.random((m, m, n, 3), np.float32) * 2 * math.pi


def komorki(X, Y, S, n, tab, faza):
    """1 − odległość do najbliższego punktu komórki: okrągłe kłęby. X, Y, S w promieniach słupa."""
    C, F = tab
    k = n / DL
    x, y, s = X * k + 64.0, Y * k + 64.0, S * k
    ix, iy, iz = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(s).astype(np.int32)
    fx, fy, fz = x - ix, y - iy, s - iz
    naj = np.full(x.shape, 9.0, np.float32)
    P = C + RUCH * np.cos(faza + F)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                p = P[(ix + a) & 31, (iy + b) & 31, (iz + c) % n]
                d = (p[..., 0] + a - fx) ** 2 + (p[..., 1] + b - fy) ** 2 + (p[..., 2] + c - fz) ** 2
                np.minimum(naj, d, out=naj)
    return 1.0 - np.sqrt(naj)


def gladki(n, ziarno, m=8):
    """Okresowy gładki szum po długości słupa i kącie: słup nie jest równym walcem."""
    r = np.random.default_rng(ziarno)
    return r.random((n, m), np.float32)


def z_tablicy(T, s, a):
    n, m = T.shape
    s, a = s * n, a * m
    i, j = np.floor(s).astype(np.int32), np.floor(a).astype(np.int32)
    f, g = s - i, a - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    t = lambda p, q: T[(i + p) % n, (j + q) % m]
    return (t(0, 0) * (1 - f) + t(1, 0) * f) * (1 - g) + (t(0, 1) * (1 - f) + t(1, 1) * f) * g


def bryla(faza, W, H, D):
    """Gęstość 0…1 w siatce (H wzdłuż, D w głąb od oka, W w poprzek)."""
    x = (np.arange(W, dtype=np.float32) + 0.5) / W * 2 * POL - POL
    y = (np.arange(D, dtype=np.float32) + 0.5) / D * 2 * 1.2 - 1.2
    s = (np.arange(H, dtype=np.float32) + 0.5) / H * DL
    S, Y, X = np.meshgrid(s, y, x, indexing='ij')
    # Oś słupa lekko faluje, a grubość zmienia się po długości i dookoła.
    os_x = 0.13 * np.sin(2 * math.pi * S / DL) + 0.07 * np.sin(2 * math.pi * 3 * S / DL + 1.1)
    os_y = 0.12 * np.sin(2 * math.pi * 2 * S / DL + 2.0)
    qx, qy = X - os_x, Y - os_y
    r = np.sqrt(qx * qx + qy * qy)
    kat = np.arctan2(qy, qx) / (2 * math.pi) + 0.5
    grub = 0.76 + 0.34 * (z_tablicy(gladki(7, 5), S / DL, kat) - 0.5) + 0.24 * (z_tablicy(gladki(17, 6, 12), S / DL, kat) - 0.5)
    w = np.zeros_like(X)
    for k, (n, waga) in enumerate(SKALE):
        # Drobne kłęby przesuwa duża skala, więc nie układają się w kratkę.
        w += waga * np.clip(komorki(X + 0.05 * k * np.sin(2 * math.pi * 3 * S / DL), Y, S, n, cechy(n, 11 + k), 2 * math.pi * faza * (1 if k < 2 else 2)), 0, 1) ** 0.8
    w = (w - SREDNIA) / ODCHYLENIE * 0.25
    # Kłąb, który sięga brzegu obrazu, zanika przed nim, a nie kończy się kreską.
    brzeg = np.clip((POL - np.abs(X)) / 0.16, 0, 1) * np.clip((1.2 - np.abs(Y)) / 0.12, 0, 1)
    return np.clip((grub - r) * 2.8 + w * 2.6, 0, 1) ** 1.1 * brzeg


def swiatlo(g, os, wstecz, krok, okres):
    """Ile światła dochodzi z kierunku osi; wzdłuż słupa (`okres`) drugi obieg zaczyna się tam, gdzie skończył pierwszy."""
    v = np.moveaxis(g, os, 0)
    if wstecz:
        v = v[::-1]
    c = np.cumsum(v, 0) - 0.5 * v
    if okres:                                    # tylko najbliższe 1,6 promienia rzuca cień
        n, okno = v.shape[0], max(1, int(1.6 / krok))
        w = np.concatenate([v[-okno:], v], 0)
        cw = np.concatenate([np.zeros_like(v[:1]), np.cumsum(w, 0)], 0)
        i = np.arange(n) + okno
        c = cw[i] - cw[i - okno] + 0.5 * v
    if wstecz:
        c = c[::-1]
    t = np.exp(-np.moveaxis(c, 0, os) * krok * CIEN)
    # Niebo świeci szeroko, więc cień kłębu nie jest ostrą smugą w kierunku światła.
    for o in {0, 1, 2} - {os}:
        for k in (2, 5):
            t = 0.5 * t + 0.25 * (np.roll(t, k, o) + np.roll(t, -k, o))
    return t


def klatka(faza, W=SZER, H=WYS, D=GLEB):
    g = bryla(faza, W, H, D)
    ks, ky, kx = DL / H, 2.4 / D, 2 * POL / W
    # Światło w dymie rozprasza się, więc cień liczy lekko rozmyta bryła.
    m = 0.5 * g + 0.125 * (np.roll(g, 2, 0) + np.roll(g, -2, 0) + np.roll(g, 2, 2) + np.roll(g, -2, 2))
    L = [swiatlo(m, 2, False, kx, False), swiatlo(m, 2, True, kx, False), swiatlo(m, 0, False, ks, True), swiatlo(m, 0, True, ks, True), swiatlo(m, 1, False, ky, False)]
    sig = g * ky * KRYCIE
    przed = np.exp(-(np.cumsum(sig, 1) - sig))
    waga = przed * (1 - np.exp(-sig))
    a = waga.sum(1)
    q = [(waga * l).sum(1) / np.maximum(a, 1e-4) for l in L]
    # q[0] — światło od strony małych x, q[2] — od dołu słupa (mniejsze s), q[4] — od oka
    dx, ds, m0 = (q[1] - q[0]) / 2, (q[3] - q[2]) / 2, (q[0] + q[1] + q[2] + q[3] + 1.4 * q[4]) / 5.4
    return np.stack([dx, ds, m0, a], -1)         # (H, W, 4), wiersz 0 = dół słupa


def obraz(q, L, albedo=0.4, tlo=(0.13, 0.2, 0.1), slonce=1.0, ogien=0.0):
    pad = np.clip(q[..., 2] * 0.75 + q[..., 0] * L[0] * 1.5 + q[..., 1] * L[1] * 1.5 + (q[..., 2] - 0.35) * L[2] * 0.5, 0, 1.5)
    niebo = q[..., 2] * (0.8 + 0.5 * q[..., 1])
    rgb = albedo * (np.array((1.43, 1.2, 0.94)) * pad[..., None] * slonce + np.array((0.24, 0.3, 0.4)) * slonce * niebo[..., None] * 1.3)
    rgb = rgb + np.array((1, 0.36, 0.09)) * (np.clip(0.4 - q[..., 1], 0, 1) ** 2 * 2.2 * ogien)[..., None]
    o = np.array(tlo) * (1 - q[..., 3:]) + rgb * q[..., 3:]
    return (np.clip((o * (2.51 * o + 0.03)) / (o * (2.43 * o + 0.59) + 0.14), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)


def zloz():
    kl = np.stack([np.load(os.path.join(PROBY, 'k_%02d.npy' % i)) for i in range(KLATEK)])
    q = kl[..., :3].copy()
    q[..., :2] = q[..., :2] + 0.5
    # Poza dymem kierunek równy, żeby mipmapy nie ciągnęły brzegu w bok.
    q = np.where(kl[..., 3:] > 0.02, q, np.array((0.5, 0.5, 0.75), np.float32))
    A = np.concatenate([np.concatenate([q, kl[..., 3:]], -1)[i, ::-1] for i in range(KLATEK)], 1)      # klatki obok siebie, góra słupa u góry
    b = (np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)
    os.makedirs(WYJ, exist_ok=True)
    with open(os.path.join(WYJ, 'dym.bin'), 'wb') as f:
        f.write(gzip.compress(b.tobytes(), 9, mtime=0))
    spis = os.path.join(WYJ, 'ogien.json')
    o = json.load(open(spis, encoding='utf-8'))
    o['atlasy']['dym'] = dict(plik='dym.bin', bok=[A.shape[1], A.shape[0]], klatek=KLATEK, klatka=[SZER, WYS], polowa=POL, dlugosc=round(DL, 4))
    json.dump(o, open(spis, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
    print('dym', b.shape, 'MB na karcie', round(b.size * 4 / 3 / 1e6, 1), 'plik kB', os.path.getsize(os.path.join(WYJ, 'dym.bin')) // 1024)
    a = [obraz(kl[i], (-0.6, 0.5, 0.6), 0.4 if i < 8 else 0.09)[::-1] for i in (0, 1, 4, 8, 9, 12)] + [obraz(kl[2], (0, 0.6, 0.6), 0.2, (0.01, 0.012, 0.02), 0.08, 1.0)[::-1]]
    Image.fromarray(np.concatenate(a, 1)).save(os.path.join(PROBY, 'plansza.png'))


if __name__ == '__main__':
    os.makedirs(PROBY, exist_ok=True)
    if sys.argv[1] == 'licz':
        for i in range(int(sys.argv[2]), KLATEK, int(sys.argv[3])):
            np.save(os.path.join(PROBY, 'k_%02d.npy' % i), klatka(i / KLATEK).astype(np.float32))
            print('klatka', i, flush=True)
    else:
        zloz()
