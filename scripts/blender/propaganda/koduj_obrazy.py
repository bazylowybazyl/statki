# Obrazy ciągów do plików gry: python scripts/blender/propaganda/koduj_obrazy.py <nazwa> <plik> [<nazwa> <plik> …] — zapis assets/propaganda/<nazwa>.webp.
# Plik .png to panorama, plik .npy to flota z przezroczystym tłem (oba z obrazy_ciagow.py). Terra Nova: panorama-chmury, flota-szyk; Mars: panorama-kuznie, flota-mars.
import sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
A = Path(__file__).resolve().parents[3] / 'assets/propaganda'


def panorama(plik, wyj):
    # ekran w mieście konkuruje ze Słońcem i lampami: trochę więcej kontrastu i barwy niż w renderze
    x = np.asarray(Image.open(plik).convert('RGB')).astype(np.float32) / 255; l = (x @ np.array([.2126, .7152, .0722], np.float32))[..., None]; x = np.clip(l + (x - l) * 1.42, 0, 1); x = x + (x * x * (3 - 2 * x) - x) * .55
    Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(wyj, quality=88, method=6)


def flota(plik, wyj):
    d = np.load(plik).astype(np.float32); a = d[..., 3:4] / 255; rgb = d[..., :3].copy(); pewne = a > .03
    bl = lambda q, r: np.asarray(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
    # barwa pod przezroczystymi pikselami = barwa najbliższej krawędzi (bez ciemnej obwódki przy filtrowaniu)
    for r in (3, 8, 24, 70):
        c, w = bl(rgb * pewne, r), bl(np.repeat(pewne * 255., 3, 2), r); nowe = (w > 4) & ~pewne; rgb = np.where(nowe, c / np.maximum(w, 1) * 255, rgb); pewne = pewne | nowe[..., :1]
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a[..., 0] * 255]).astype(np.uint8), 'RGBA').save(wyj, quality=90, method=6, exact=True)


for n, p in zip(sys.argv[1::2], sys.argv[2::2]):
    wyj = A / f'{n}.webp'; (flota if p.endswith('.npy') else panorama)(p, wyj); print(wyj.name, Image.open(wyj).size, wyj.stat().st_size // 1024, 'kB')
