# Tekstury ulicy miasta: składa zdjęcia CC0 z ambientCG i własne rysunki w dwie tablice warstw w formatach karty.
#   python scripts/miasto/tekstury-ulicy.py [--podglad .tmp/ulica]
# Źródła (CC0, ambientcg.com): Asphalt031, Road012A, PavingStones128, PavingStones146, Concrete034 (2K, zmienna AMBIENTCG2K),
# Concrete049, Asphalt033, Plaster001, SurfaceImperfections003 i 015, SheetMetal001 (1K, zmienna AMBIENTCG).
# Wynik: assets/miasto/ulica.bin i ulica.json. Barwa: BC7 (rgb = pierwiastek z barwy liniowej, a = szorstkość albo wysokość), normalna: BC5.
# Mipmapy liczą się tutaj: rozrzut normalnej, która ginie w mipmapie, przechodzi do szorstkości.
import json, sys, os
import numpy as np
from PIL import Image, ImageFilter
N = 1024; P = os.environ.get('AMBIENTCG', 'C:/Users/Szymon/Documents/Blender/CyberCityGenerator/textures/ambientcg/'); los = np.random.default_rng(21)
def zdj(n, t, kol=False): a = np.asarray(Image.open(f'{P}{n}/{n}_{t}.jpg').convert('RGB'), np.float32) / 255; return a if kol else a[..., 0]
P2 = os.environ.get('AMBIENTCG2K', '.tmp/ulica/pobrane/')
def zdj2(n, t, kol=False, pelne=False):
    a = np.asarray(Image.open(f'{P2}{n}/{n}_2K-JPG_{t}.jpg').convert('RGB'), np.float32) / 255; a = a if pelne else (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4; a = np.tile(a, (a.shape[1] // a.shape[0], 1, 1)); return a if kol else a[..., 0]      # Concrete034 jest dwa razy szersze niż wysokie
lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
lum = lambda a: a @ np.float32([0.2126, 0.7152, 0.0722])
plyn = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def rozmyj(a, s):      # Gauss okresowy
    f = np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.rfftfreq(a.shape[1])[None] ** 2; return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * s * s * f), a.shape).astype(np.float32)
def szum(oczek, oktaw=4, spadek=0.55):
    a = np.zeros((N, N), np.float32); m = 1.0
    for k in range(oktaw): a += m * (lambda q: q / q.std())(rozmyj(los.standard_normal((N, N)).astype(np.float32), N / (oczek << k) / 2.5)); m *= spadek
    return a / a.std()
def normalne(h, mm, metry):      # h w mm → normalna (x w prawo, y w górę obrazu, jak NormalGL)
    k = N / (metry * 1000) / 2 * mm; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k; return np.stack([-gx, -gy, np.ones_like(h)], -1)
def nGL(n, sila=1.0, f=zdj, **k): a = f(n, 'NormalGL', True, **k) * 2 - 1; a[..., :2] *= sila; a[..., 2] = np.maximum(a[..., 2], 0.2); a[..., :2] -= (a[..., :2] / a[..., 2:]).mean((0, 1)) * a[..., 2:]; return a
def dodaj(*L): xy = sum(n[..., :2] / n[..., 2:] for n in L); return np.concatenate([xy, np.ones((N, N, 1), np.float32)], -1)
wzgl = lambda a, sila=1.0: 1 + (a / a.mean() - 1) * sila
def kafelkuj(a):      # wycinek zdjęcia bez pasów → płytka okresowa: cztery przesunięte kopie, wagi trzymają rozrzut
    h, w = a.shape[:2]; y, x = np.mgrid[0:N, 0:N] / N; out = 0; s2 = 0; m = a.mean()
    for dy, dx in ((0, 0), (0, .5), (.5, 0), (.5, .5)):
        wy = np.sin(np.pi * ((y + dy) % 1)) ** 2; wx = np.sin(np.pi * ((x + dx) % 1)) ** 2; W = wy * wx
        iy = (((y + dy) % 1) * (h - 1)).astype(int); ix = (((x + dx) % 1) * (w - 1)).astype(int); q = a[iy, ix] if dy == dx == 0 else a[::-1, ::-1][iy, ix] if dy and dx else a[::-1][iy, ix] if dy else a[:, ::-1][iy, ix]; out = out + (q - m) * W; s2 = s2 + W * W
    return (m + out / np.sqrt(s2)).astype(np.float32)

W = {}      # nazwa → (barwa liniowa rgb, szorstkość, normalna)
kr = lin(zdj('Concrete049', 'Color', True)); kl = lum(kr); as_ = lum(lin(zdj('Asphalt033', 'Color', True)))
# 0. Asfalt z bliska, 1,3 m: starta jezdnia z kruszywem i ubytkami, ściemniona do lepiszcza po kilku latach. a — wysokość.
al = lum(lin(zdj2('Asphalt031', 'Color', True))); hA = zdj2('Asphalt031', 'Displacement'); hA = np.clip((hA - np.percentile(hA, 0.3)) / (np.percentile(hA, 97) - np.percentile(hA, 0.3)), 0, 1)
barw = np.clip(1 + (kr / kl[..., None].clip(0.02) - 1) * 0.14, 0.7, 1.35); ostre = np.clip(al + 0.9 * (al - rozmyj(al, 1.4)), 0.01, 1); W['asfalt'] = (0.098 * np.clip(wzgl(ostre, 1.12), 0.18, 3.2)[..., None] * barw * np.float32([0.985, 1.0, 1.02]), hA, nGL('Asphalt031', 1.6, zdj2))
# 1. Nawierzchnia z daleka, 6 m: plamy z prawdziwej jezdni (R), wytarcia i wilgoć (G), smugi wzdłuż (B); średnia 0,5.
plamy = lum(lin(zdj2('Road012A', 'Color', True)))
bru = rozmyj(-zdj2('Road012A', 'Roughness'), 0.8); smu = rozmyj(zdj('SI003', 'Color'), 1.0); unor = lambda a, s: np.clip(0.5 + (a - a.mean()) / a.std() * s, 0, 1)
W['plamy'] = ('maska', np.stack([unor(plamy, 0.16), unor(bru, 0.17), unor(smu, 0.17)], -1), 0.5 + 0 * bru, normalne(szum(7, 4), 1.6, 6))
# 2. Granit płyt, 1,1 m: jasny, drobne ciemne i rude ziarna.
g = wzgl(kl, 0.30)[..., None] * (0.80 + 0.20 * kr / kl[..., None].clip(0.02)); W['granit'] = (0.31 * np.clip(g, 0.45, 1.9) * np.float32([1.0, 0.975, 0.93]), 0.72 + (zdj('Concrete049', 'Roughness') - 0.66) * 0.6, dodaj(nGL('Concrete049', 0.8), nGL('Plaster001', 0.12)))
# 3. Beton, 2 m: zacierany, z porami.
pl = lum(lin(zdj2('Concrete034', 'Color', True))); por = plyn(0.47, 0.40, zdj('Asphalt033', 'Displacement'))
b = wzgl(pl, 1.8) * (1 - 0.22 * por); W['beton'] = (0.27 * np.clip(b, 0.5, 1.5)[..., None] * np.float32([1.0, 0.985, 0.955]), 0.80 + 0.04 * szum(9) + 0.05 * por, dodaj(nGL('Concrete034', 0.5, zdj2), nGL('Asphalt033', 0.35)))
# 4. Maski, 4 m: R pęknięcia, G starcie farby, B drobne plamy, a — obniżenie pęknięcia.
def spekania(ile, dr, grub):      # granice komórek Woronoja, pogięte szumem; brzeg o zmiennej szerokości
    p = los.random((ile, 2)) * N; y, x = np.mgrid[0:N, 0:N].astype(np.float32); x = x + dr * szum(9, 5); y = y + dr * szum(9, 5); d = np.full((2, N, N), 1e9, np.float32)
    for a, c in p:
        e = np.hypot((x - a + N / 2) % N - N / 2, (y - c + N / 2) % N - N / 2); m = e < d[0]; d[1] = np.where(m, d[0], np.minimum(d[1], e)); d[0] = np.where(m, e, d[0])
    r = d[1] - d[0]; gy = (np.roll(r, -1, 0) - np.roll(r, 1, 0)) / 2; gx = (np.roll(r, -1, 1) - np.roll(r, 1, 1)) / 2      # przez nachylenie: szerokość w pikselach, nie plama
    return plyn(grub, 0, r / np.clip(np.hypot(gx, gy), 0.35, 4) / (0.6 + 0.6 * plyn(-1, 1, szum(12))))
pek = np.maximum(spekania(7, 9, 2.2), spekania(60, 5, 1.7) * plyn(0.9, 1.5, szum(3, 3)))
star = np.clip(0.55 * plyn(-0.6, 1.4, szum(26, 5, 0.8)) + 0.75 * plyn(0.2, 0.7, zdj('SM001', 'Color')) + 0.5 * plyn(0.55, 0.9, zdj('SI015', 'Opacity')), 0, 1)
kro = np.zeros((N, N), np.float32); yy, xx = np.mgrid[-14:15, -14:15]
for _ in range(210):
    cy, cx = los.integers(0, N, 2); r = 1.4 + 2.6 * los.random() ** 2; e = np.hypot(yy * (1 + 0.3 * los.random()), xx); q = plyn(r, r * 0.55, e) * (0.35 + 0.65 * los.random()); iy = (yy + cy) % N; ix = (xx + cx) % N; kro[iy, ix] = np.maximum(kro[iy, ix], q)
W['maski'] = ('maska', np.stack([pek, star, kro], -1), pek * 0 + 0.5, normalne(-4.0 * rozmyj(pek, 0.8), 1, 4))
# 5. Żeliwo: atlas 2 × 2 (właz jezdni 0,72 m, kratka ścieku 0,56 × 0,40 m, właz w chodniku 0,60 m, narożnik pusty); a barwy — krycie.
def zeliwo():
    M = N // 2; y, x = (np.mgrid[0:M, 0:M] + 0.5) / M * 2 - 1; r = np.hypot(x, y); k = np.arctan2(y, x); H = np.zeros((N, N), np.float32); K = np.zeros((N, N), np.float32); B = np.zeros((N, N), np.float32)
    # właz: rama, szczelina, romby na przemian, dwa otwory, pierścień napisu z kresek
    u, v = (x + y) * 9, (x - y) * 9; romb = plyn(0.62, 0.46, np.maximum(np.abs((u % 2) - 1), np.abs((v % 2) - 1) * 2.1)) * ((np.floor(u / 2) + np.floor(v / 2)) % 2 == 0) + plyn(0.62, 0.46, np.maximum(np.abs((v % 2) - 1), np.abs((u % 2) - 1) * 2.1)) * ((np.floor(u / 2) + np.floor(v / 2)) % 2 != 0)
    h = np.where(r < 0.66, 5 * romb, 0) + 4 * plyn(0.02, 0.0, np.abs(r - 0.70)) + 4 * plyn(0.012, 0, np.abs(r - 0.83)) + 3 * (np.abs(r - 0.765) < 0.035) * (np.abs((k * 46 / np.pi) % 2 - 1) < 0.55); szcz = plyn(0.016, 0.008, np.abs(r - 0.875)); h = h - 26 * szcz + 2 * (r > 0.885)
    otw = np.maximum(plyn(0.045, 0.035, np.hypot(x - 0.42, y)), plyn(0.045, 0.035, np.hypot(x + 0.42, y))); h -= 24 * otw; H[:M, :M] = h; K[:M, :M] = plyn(0.985, 0.965, r); B[:M, :M] = np.maximum(szcz, otw)
    # kratka: rama i żebra w poprzek, między nimi ciemno
    ax, ay = np.abs(x), np.abs(y); pol = np.maximum(ax / 0.98, ay / 0.72); wew = np.minimum(plyn(0.86, 0.84, ax), plyn(0.59, 0.57, ay)); zeb = plyn(0.30, 0.38, np.abs(((x / 0.86) * 5.5 + 0.5) % 1 - 0.5) * 2 * 0.62); sr = plyn(0.05, 0.035, ay); pelne = np.maximum(zeb, sr); dz = wew * (1 - pelne); H[:M, M:] = -45 * dz + 2 * (1 - wew); K[:M, M:] = plyn(1.0, 0.985, pol); B[:M, M:] = dz
    # właz w chodniku: kwadratowa rama i pole na płytę
    q = np.maximum(ax, ay); s2 = plyn(0.012, 0.005, np.abs(q - 0.90)); uch = np.maximum(plyn(0.04, 0.03, np.hypot(ax - 0.70, (ay - 0.0) * 0.5)), 0); H[M:, :M] = 3 * plyn(0.015, 0, np.abs(q - 0.86)) + 3 * plyn(0.015, 0, np.abs(q - 0.94)) - 22 * s2 - 18 * uch; K[M:, :M] = plyn(0.985, 0.97, q) * np.maximum(plyn(0.80, 0.82, q), uch); B[M:, :M] = np.maximum(s2, uch)
    return H, K, B
H, K, B = zeliwo(); chr_ = szum(40, 4); poler = plyn(1.0, 5.0, rozmyj(H, 0.8)); rdza = plyn(0.2, 1.6, szum(14))
z = (0.050 + 0.075 * poler + 0.012 * chr_)[..., None] * (np.float32([1, 0.97, 0.93]) * (1 - 0.5 * rdza[..., None] * (1 - poler[..., None])) + np.float32([1.5, 0.75, 0.35]) * 0.5 * rdza[..., None] * (1 - poler[..., None])); z = z * (1 - 0.93 * B[..., None]) + 0.002; W['zeliwo'] = (np.clip(z, 0.001, 1), K, normalne(rozmyj(H, 1.1) + 0.12 * chr_, 1, 1.44), 'krycie')

# 6 i 7. Płyty chodnika 0,6 × 0,3 m: 36 kamieni wyciętych ze zdjęcia, po 3 × 6 na warstwę. Płyta na ulicy losuje kamień, więc nic się nie powtarza.
szary = lambda a, ile: lum(a)[..., None] * (1 - ile) + a * ile
kP = szary(lin(zdj2('PavingStones128', 'Color', True, True)), 0.22); kP = kP / kP.mean(); sP = zdj2('PavingStones128', 'Roughness', pelne=True); nP = nGL('PavingStones128', 1.0, zdj2, pelne=True)
kam = [(w, k) for w in range(12) for k in range(6)]; kam = [kam[i] for i in los.permutation(72)]
for nr in (0, 1):
    K6, S6, N6 = np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), np.zeros((N, N, 3), np.float32)
    for q in range(18):
        w, k = kam[nr * 18 + q]; y0, y1 = round(q // 3 * N / 6), round((q // 3 + 1) * N / 6); x0, x1 = round(q % 3 * N / 3), round((q % 3 + 1) * N / 3); iy = (np.arange(y1 - y0) + round(w * 2048 / 12)) % 2048; ix = (np.arange(x1 - x0) + round((k + 0.5 * (w % 2)) * 2048 / 6)) % 2048; s = np.ix_(iy, ix)
        # smugi piaskowca wzdłuż płyty wyglądały jak słoje deski: zostaje ich mniej niż połowa, ziarno i ubytki w całości, a płyty są bliższe sobie tonem
        k0 = kP[s]; d = lum(k0); mid = rozmyj(d, 6); sr = d.mean(); d2 = 1 + (sr - 1) * 0.42 + (mid - sr) * 0.4 + (d - mid) * 1.2
        K6[y0:y1, x0:x1] = k0 * (d2 / d.clip(0.05))[..., None] * 0.30; S6[y0:y1, x0:x1] = sP[s]; N6[y0:y1, x0:x1] = nP[s]
    W[f'plyty{nr + 1}'] = (np.clip(K6, 0.04, 1), 0.70 + (S6 - sP.mean()) * 1.1, N6)
# 8. Kostka na place, 2,8 m: cała płytka zdjęcia, zgaszona do barw chodnika. a — wysokość (fugi).
kB = lin(zdj2('PavingStones146', 'Color', True)); hB = zdj2('PavingStones146', 'Displacement'); hB = np.clip((hB - np.percentile(hB, 0.4)) / (np.percentile(hB, 60) - np.percentile(hB, 0.4)), 0, 1); kB = szary(kB, 0.38); W['kostka'] = (np.clip(kB / kB.mean() * 0.25, 0.012, 1), hB, nGL('PavingStones146', 1.0, zdj2))

# ------------------------------------------------------------------------------------------------------------ kodowanie
STOPNIE = np.float32([0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64])
def bloki(a): h, w, c = a.shape; H4, W4 = max(4, h), max(4, w); a = np.tile(a, (H4 // h, W4 // w, 1)); return a.reshape(H4 // 4, 4, W4 // 4, 4, c).transpose(0, 2, 1, 3, 4).reshape(-1, 16, c)
def bc7(a):      # tryb 6: dwa końce RGBA po 7 bitów + bit, 16 stopni
    p = bloki(np.round(np.clip(a, 0, 1) * 255).astype(np.float32)); n = len(p); m = p.mean(1, keepdims=True); q = p - m; A = np.einsum('bij,bik->bjk', q, q); o = np.ones((n, 4), np.float32) * np.float32([.55, .6, .5, .3])
    for _ in range(8): o = np.einsum('bij,bj->bi', A, o); o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-6)
    t = np.einsum('bij,bj->bi', q, o); a0 = m[:, 0] + o * t.min(1)[:, None]; a1 = m[:, 0] + o * t.max(1)[:, None]; naj = np.full(n, 1e18, np.float32); E0 = np.zeros((n, 4), np.float32); E1 = E0.copy(); NR = np.zeros((n, 16), np.int64)
    kw = lambda c, b: np.clip(np.round((c - b) / 2), 0, 127) * 2 + b
    for krok in range(4):
        for w in range(4):
            e0, e1 = kw(a0, w & 1), kw(a1, w >> 1); pal = np.floor((e0[:, None] * (64 - STOPNIE[None, :, None]) + e1[:, None] * STOPNIE[None, :, None] + 32) / 64); d = ((p[:, :, None] - pal[:, None]) ** 2).sum(-1); i = d.argmin(-1); e = np.take_along_axis(d, i[..., None], -1)[..., 0].sum(1); l = e < naj; naj[l] = e[l]; E0[l] = e0[l]; E1[l] = e1[l]; NR[l] = i[l]
        k = STOPNIE[NR] / 64; l = 1 - k; aa, ab, bb = (l * l).sum(1), (l * k).sum(1), (k * k).sum(1); xa = np.einsum('bi,bij->bj', l, p); xb = np.einsum('bi,bij->bj', k, p); dt = aa * bb - ab * ab; ok = np.abs(dt) > 1e-4; dt = np.where(ok, dt, 1)[:, None]
        a0 = np.where(ok[:, None], np.clip((xa * bb[:, None] - xb * ab[:, None]) / dt, 0, 255), a0); a1 = np.where(ok[:, None], np.clip((xb * aa[:, None] - xa * ab[:, None]) / dt, 0, 255), a1)
    z = NR[:, 0] > 7; E0[z], E1[z] = E1[z].copy(), E0[z].copy(); NR[z] = 15 - NR[z]; x, y = E0.astype(np.uint64), E1.astype(np.uint64); lo = np.full(n, 64, np.uint64); hi = np.zeros(n, np.uint64); U = np.uint64
    for c in range(4): lo |= (x[:, c] >> U(1)) << U(7 + c * 14); lo |= (y[:, c] >> U(1)) << U(14 + c * 14)
    lo |= (x[:, 0] & U(1)) << U(63); hi |= y[:, 0] & U(1); hi |= NR[:, 0].astype(U) << U(1)
    for i in range(1, 16): hi |= NR[:, i].astype(U) << U(i * 4)
    return np.stack([lo, hi], 1).astype('<u8').tobytes()
def bc4(v):      # v: bloki × 16 w 0…255
    hi, lo = np.round(v.max(1)), np.round(v.min(1)); hi = np.where(hi == lo, np.minimum(hi + 1, 255), hi); lo = np.where(hi == lo, lo - 1, lo); s = np.float32([0, 7, 1, 2, 3, 4, 5, 6]) / 7; pal = hi[:, None] * (1 - s) + lo[:, None] * s; i = np.abs(v[:, :, None] - pal[:, None]).argmin(-1).astype(np.uint64); r = hi.astype(np.uint64) | lo.astype(np.uint64) << np.uint64(8)
    for k in range(16): r |= i[:, k] << np.uint64(16 + 3 * k)
    return r
def bc5(a): p = bloki(np.clip(a, 0, 1) * 255); return np.stack([bc4(p[..., 0]), bc4(p[..., 1])], 1).astype('<u8').tobytes()
pol = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
WYSOKOSC = ('asfalt', 'kostka')
dane = {'barwa': [], 'normalna': []}; opis = []
for nazwa, w in W.items():
    maska = isinstance(w[0], str); kol, sz, n = w[1:4] if maska else w[:3]; kryc = nazwa == 'zeliwo'; n = n / np.linalg.norm(n, axis=-1, keepdims=True); kol = np.clip(np.asarray(kol, np.float32), 0, 1); sz = np.asarray(sz, np.float32); opis.append(dict(nazwa=nazwa, srednia=[round(float(v), 4) for v in kol.mean((0, 1))])); f = {'barwa': [], 'normalna': []}
    if kryc: kol = kol * sz[..., None]      # barwa × krycie, żeby tło nie wchodziło w mipmapy
    while True:
        l = np.clip(np.linalg.norm(n, axis=-1), 1e-3, 1); s = sz if maska or kryc or nazwa in WYSOKOSC else np.clip(((sz ** 4 + np.minimum(0.3, 2 * (1 - l) / l)) ** 0.25), 0, 1)
        f['barwa'].append(bc7(np.concatenate([kol if maska else np.sqrt(kol), s[..., None]], -1).astype(np.float32))); f['normalna'].append(bc5((n[..., :2] / np.maximum(l, 0.5)[..., None] * 0.5 + 0.5).astype(np.float32)))
        if len(sz) == 1: break
        kol, sz, n = pol(kol), pol(sz), pol(n)
    for k in f: dane[k].append(f[k])
    print(nazwa, opis[-1]['srednia'])
poziomow = len(dane['barwa'][0]); wyn = b''; spis = []
for k in ('barwa', 'normalna'):
    for m in range(poziomow): b = b''.join(x[m] for x in dane[k]); spis.append([k, m, len(wyn), len(b)]); wyn += b
open('assets/miasto/ulica.bin', 'wb').write(wyn)
json.dump(dict(bok=N, warstwy=opis, spis=spis, zrodla='Zdjęcia: ambientCG (ambientcg.com), licencja CC0 1.0: Asphalt031, Road012A, PavingStones128, PavingStones146, Concrete034, Concrete049, Asphalt033, Plaster001, SurfaceImperfections003, SurfaceImperfections015, SheetMetal001. Właz, kratka i pęknięcia: własne.'), open('assets/miasto/ulica.json', 'w', encoding='utf8'), ensure_ascii=False)
print('razem', round(len(wyn) / 1048576, 1), 'MB')
if '--podglad' in sys.argv:      # rozpakowanie przez Pillow: sprawdza kodowanie, nie tylko obraz
    import struct, io
    def dds(b, fmt): return b'DDS ' + struct.pack('<7I44x', 124, 0x81007, N, N, len(b), 0, 1) + struct.pack('<2I4s5I', 32, 4, b'DX10', 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1000, 0, 0, 0, 0) + struct.pack('<5I', fmt, 3, 0, 1, 0) + b
    o = Image.new('RGB', (len(W) * 512, 1536)); kat = sys.argv[sys.argv.index('--podglad') + 1]
    for i in range(len(W)):
        c = Image.open(io.BytesIO(dds(dane['barwa'][i][0], 98))); c = np.asarray(c.convert('RGBA')); nn = np.asarray(Image.open(io.BytesIO(dds(dane['normalna'][i][0], 83))).convert('RGB')); m = isinstance(list(W.values())[i][0], str)
        rgb = c[..., :3] if m else np.clip((c[..., :3] / 255.0) ** 2, 0, 1) ** (1 / 2.2) * 255; nx = nn[..., 0] / 127.5 - 1; ny = nn[..., 1] / 127.5 - 1; sw = np.clip(0.5 + 0.55 * nx + 0.45 * ny, 0, 1.6)[..., None]
        for r, q in enumerate((rgb, np.repeat(c[..., 3:], 3, -1), (np.full_like(rgb, 150.0) if m else rgb) * (0.35 + sw * 1.3))): o.paste(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).crop((0, 0, 768, 768)).resize((512, 512), Image.LANCZOS), (i * 512, r * 512))
    o.save(kat + '/warstwy.png')
