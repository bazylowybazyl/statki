"""Atlas płomienia dla gry z klatek symulacji (symulacja.py). Zwykły Python z numpy, bez Blendera i bez karty.

  python scripts/blender/ogien/atlas.py [--podglad]      --podglad: tylko plansza w .tmp/pozary/, bez zapisu

Każda klatka to rzut bryły z kilku wysokości oka (kamera gry patrzy z góry, więc sam widok z boku nie wystarcza).
Kanały RGBA8: R natężenie (pierwiastek), G temperatura 0..1, B krycie sadzą, A krycie całości.
Pętla jest domknięta przenikaniem ostatnich klatek z klatkami sprzed początku.
"""
import gzip, json, math, os, sys
import numpy as np
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
PODGLAD = '--podglad' in sys.argv
SYM = os.path.join(REPO, '.tmp', 'pozary', 'sym', 'plomien')
WYJ = os.path.join(REPO, 'assets', 'ogien')
# klatek pętli, wysokości oka [stopnie nad poziomem], klatka [px], klatek przenikania
UKLAD = dict(klatek=48, elewacje=(8, 34, 60, 84), klatka=(80, 128), zlanie=14, kolumn=16, skok=0.02, wyciecie=(5.9, 12.3))


# krycie płomienia na metr przy pełnej sile
GESTOSC = 0.62
# większy: przerwy między językami, mniejszy: jednolity słup
KONTRAST = 1.45


def petla(t, n, zlanie):
    """Ostatnie `zlanie` klatek pętli przechodzi w klatki sprzed jej początku."""
    start = t.shape[0] - n
    assert start >= zlanie, 'za mało klatek na domknięcie pętli'
    w = t[start:].astype(np.float32).copy()
    for k in range(zlanie):
        u = (k + 1) / (zlanie + 1)
        u = u * u * (3 - 2 * u)
        i = n - zlanie + k
        w[i] = w[i] * (1 - u) + t[start - zlanie + k].astype(np.float32) * u
    return w


def wPoziomie(v, w):
    """Rozciąga tablicę w osi x do `w` kolumn (liniowo)."""
    nx = v.shape[0]
    x = np.clip((np.arange(w) + 0.5) / w * nx - 0.5, 0, nx - 1)
    i = np.minimum(np.floor(x).astype(np.int32), nx - 2)
    f = (x - i).astype(np.float32).reshape((-1,) + (1,) * (v.ndim - 1))
    return v[i] * (1 - f) + v[i + 1] * f


def ramka(opis, el):
    """Kadr rzutu [m]: { szer, dol, gora } wokół środka podstawy, wspólny dla wszystkich klatek."""
    bx, by = opis['bok']
    s, c = math.sin(math.radians(el)), math.cos(math.radians(el))
    return dict(szer=bx, dol=-by / 2 * s, gora=opis['wys'] * c + by / 2 * s)


def przez(pola, opis, el, wym, krokow=72, nad=2):
    """Próbki pól wzdłuż promieni od oka w głąb, na odcinku przecięcia z bryłą: tablica (kolumna, wiersz, krok, pole) i długość kroku wiersza.
    Promienie leżą w płaszczyźnie y–z, więc odczyt jest dwuliniowy, a poziom rozciąga `wPoziomie`."""
    w, h = wym[0], wym[1] * nad
    r = ramka(opis, el)
    a = math.radians(el)
    s, c = math.sin(a), math.cos(a)
    by, H = opis['bok'][1], opis['wys']
    py = r['gora'] - (np.arange(h) + 0.5) / h * (r['gora'] - r['dol'])
    # P(t) = (py*s + t*c, py*c - t*s); przecięcie z |y| <= by/2 i 0 <= z <= H
    ty0, ty1 = ((-by / 2 - py * s) / c, (by / 2 - py * s) / c) if c > 1e-4 else (np.full_like(py, -1e9), np.full_like(py, 1e9))
    tz0, tz1 = ((py * c - H) / s, py * c / s) if s > 1e-4 else (np.full_like(py, -1e9), np.full_like(py, 1e9))
    od, do = np.maximum(ty0, tz0), np.minimum(ty1, tz1)
    do = np.where(do > od, do, od)
    krok = (do - od) / krokow
    T = od[:, None] + (np.arange(krokow) + 0.5) * krok[:, None]
    v = wPoziomie(pola, w)
    _, ny, nz = v.shape[:3]
    y = np.clip(((py[:, None] * s + T * c) / by + 0.5) * ny - 0.5, 0, ny - 1.001)
    z = np.clip((py[:, None] * c - T * s) / H * nz - 0.5, 0, nz - 1.001)
    j, k = y.astype(np.int32), z.astype(np.int32)
    fy, fz = (y - j).astype(np.float32)[None, ..., None], (z - k).astype(np.float32)[None, ..., None]
    q = (v[:, j, k] * (1 - fy) + v[:, j + 1, k] * fy) * (1 - fz) + (v[:, j, k + 1] * (1 - fy) + v[:, j + 1, k + 1] * fy) * fz
    return q, krok.astype(np.float32)[None, :, None]


def naPiksele(t, nad=2):
    """(kolumna, wiersz × nad, kanały) → (wiersz, kolumna, kanały)."""
    w, h = t.shape[0], t.shape[1] // nad
    return t.reshape(w, h, nad, -1).mean(2).transpose(1, 0, 2)


def brzeg(n, ile):
    x = (np.arange(n) + 0.5) / n
    return np.clip(np.minimum(x, 1 - x) / ile, 0, 1) ** 0.7


def plomien():
    D = np.load(os.path.join(SYM, 'klatki.npz'))
    opis = json.load(open(os.path.join(SYM, 'opis.json')))
    n = UKLAD['klatek']
    og, dy, za = (petla(D[k], n, UKLAD['zlanie']) for k in ('ogien', 'dym', 'zar'))
    print('zakres: ogien', og.max(), 'dym', dy.max(), 'zar', za.max())
    # Kadr ciaśniejszy niż bryła symulacji: po bokach i u góry prawie nic już nie ma, a pusty piksel też kosztuje.
    bok, wys = UKLAD['wyciecie']
    px, py = (int(round(bok / 2 / b * m)) for b, m in zip(opis['bok'], og.shape[1:3]))
    pz = int(round(wys / opis['wys'] * og.shape[3]))
    og, dy, za = (t[:, t.shape[1] // 2 - px:t.shape[1] // 2 + px, t.shape[2] // 2 - py:t.shape[2] // 2 + py, :pz] for t in (og, dy, za))
    opis = dict(opis, bok=(bok, bok), wys=wys)
    nx, ny, nz = og.shape[1:]
    miekko = (brzeg(nx, 0.08)[:, None, None] * brzeg(ny, 0.08)[None, :, None] * (np.clip((1 - (np.arange(nz) + 0.5) / nz) / 0.12, 0, 1) * np.clip((np.arange(nz) + 0.5) / nz / 0.075, 0, 1) ** 1.5)[None, None, :])
    norma = np.percentile(og[og > 0.05], 97) if (og > 0.05).any() else 1
    zn = np.percentile(za[za > 0.05], 99) if (za > 0.05).any() else 1
    kw, kh = UKLAD['klatka']
    kl = np.zeros((len(UKLAD['elewacje']), n, kh, kw, 4), np.float32)
    for i in range(n):
        o, d, t = np.clip(og[i] / norma, 0, 1.6) ** KONTRAST * miekko, dy[i] * miekko, np.clip(za[i] / zn, 0, 1.2)
        # temperatura: gorące jądro przy źródle, chłodniejsze końce języków
        pola = np.stack([o, d, o * (0.62 * np.clip(o, 0, 1) ** 1.4 + 0.38 * np.clip(t, 0, 1))], -1)
        for e, el in enumerate(UKLAD['elewacje']):
            q, krok = przez(pola, opis, el, (kw, kh))
            sig_o, sig_d = q[..., 0] * GESTOSC, q[..., 1] * 0.42
            sig = (sig_o + sig_d) * krok
            przed = np.exp(-(np.cumsum(sig, -1) - sig))
            waga = przed * (1 - np.exp(-sig))
            udz_o = sig_o / np.maximum(sig_o + sig_d, 1e-6)
            kry = waga.sum(-1)
            swieci = (waga * udz_o).sum(-1)
            temp = np.clip(q[..., 2] / np.maximum(q[..., 0], 1e-4), 0, 1.4)
            sr = (waga * udz_o * temp).sum(-1) / np.maximum(swieci, 1e-5)
            kl[e, i] = naPiksele(np.stack([swieci, sr * swieci, kry - swieci, kry], -1))
    kl[..., 1] /= np.maximum(kl[..., 0], 1e-4)
    return kl, opis


def do_atlasu(kl, kol):
    """Rząd = wysokość oka × część pętli, kolumna = klatka."""
    e, n, h, w, c = kl.shape
    wier = math.ceil(n / kol)
    A = np.zeros((e * wier * h, kol * w, c), np.float32)
    for a in range(e):
        for i in range(n):
            y, x = (a * wier + i // kol) * h, (i % kol) * w
            A[y:y + h, x:x + w] = kl[a, i]
    return A


def zapisz(A, plik, opis_atlasu):
    """Bajty RGBA spakowane gzipem i wpis w `ogien.json`."""
    os.makedirs(WYJ, exist_ok=True)
    b = (np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)
    with open(os.path.join(WYJ, plik), 'wb') as f:
        f.write(gzip.compress(b.tobytes(), 9, mtime=0))
    spis = os.path.join(WYJ, 'ogien.json')
    o = json.load(open(spis, encoding='utf-8')) if os.path.exists(spis) else dict(umowa='ogien-1', zrodlo='scripts/blender/ogien/', atlasy={})
    o['atlasy']['plomien'] = dict(plik=plik, bok=[A.shape[1], A.shape[0]], **opis_atlasu)
    json.dump(o, open(spis, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
    print('atlas', plik, b.shape, 'MB na karcie', round(b.size * 4 / 3 / 1e6, 1), 'plik kB', os.path.getsize(os.path.join(WYJ, plik)) // 1024)


def paleta(T):
    """Przybliżenie palety gazu gry do podglądu."""
    p = [(0.0, (0.02, 0.0, 0.0)), (0.25, (0.55, 0.05, 0.005)), (0.5, (1.0, 0.25, 0.02)), (0.75, (1.0, 0.6, 0.16)), (1.0, (1.0, 0.88, 0.62))]
    xs = [a for a, _ in p]
    return np.stack([np.interp(T, xs, [c[k] for _, c in p]) for k in range(3)], -1)


def podglad(kl, nazwa, co=6, tla=((0.16, 0.24, 0.12), (0.01, 0.012, 0.02))):
    e, n, h, w, _ = kl.shape
    rzedy = []
    for tlo in tla:
        for a in range(e):
            klatki = []
            for i in range(0, n, co):
                q = kl[a, i]
                I, T, S, A = q[..., 0], np.clip(q[..., 1], 0, 1), q[..., 2], q[..., 3]
                rgb = paleta(T * (0.45 + 0.62 * I)) * (I * (0.5 + 5.5 * I * T))[..., None] + np.array((0.05, 0.042, 0.036)) * S[..., None] * (1.6 if tlo[1] > 0.1 else 0.4)
                obr = np.array(tlo) * (1 - A[..., None]) + rgb
                obr = obr * 1.05
                obr = np.clip((obr * (2.51 * obr + 0.03)) / (obr * (2.43 * obr + 0.59) + 0.14), 0, 1) ** (1 / 2.2)
                klatki.append((obr * 255).astype(np.uint8))
            rzedy.append(np.concatenate(klatki, 1))
    o = Image.fromarray(np.concatenate(rzedy, 0))
    if o.width < 1500:
        o = o.resize((o.width * 2, o.height * 2), Image.BICUBIC)
    o.save(os.path.join(REPO, '.tmp', 'pozary', nazwa))
    print('podglad', nazwa, o.size)


dost = np.load(os.path.join(SYM, 'klatki.npz'))['dym'].shape[0]
if dost < UKLAD['klatek'] + UKLAD['zlanie']:      # próba na małej liczbie klatek
    print('UWAGA: krótka próba,', dost, 'klatek')
    UKLAD['klatek'], UKLAD['zlanie'] = max(4, dost - 4), min(4, dost // 3)
kl, opis = plomien()
podglad(kl, 'plomien-podglad.png', co=max(1, kl.shape[1] // 8))
if not PODGLAD:
    e, n, h, w, _ = kl.shape
    A = do_atlasu(kl, UKLAD['kolumn'])
    A = np.stack([np.sqrt(np.clip(A[..., 0], 0, 1)), np.clip(A[..., 1], 0, 1), np.clip(A[..., 2], 0, 1), np.clip(A[..., 3], 0, 1)], -1)
    ram = [dict(el=x, **{k: round(v, 3) for k, v in ramka(opis, x).items()}) for x in UKLAD['elewacje']]
    zapisz(A, 'plomien.bin', dict(klatek=n, kolumn=UKLAD['kolumn'], klatka=[w, h], fps=opis['fps'], wys=opis['wys'], szer=opis['bok'][0], glebia=opis['bok'][1], skok=UKLAD['skok'], elewacje=ram))
