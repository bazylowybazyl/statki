# Obrazy ciągów do plików gry: python scripts/blender/propaganda/koduj_obrazy.py <panorama.png | -> [flota.npy] — zapis w assets/propaganda/ (WebP).
import sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
A = Path(__file__).resolve().parents[3] / 'assets/propaganda'
if sys.argv[1] != '-':
    # ekran w mieście konkuruje ze Słońcem i lampami: trochę więcej kontrastu i barwy niż w renderze
    x = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255; l = (x @ np.array([.2126, .7152, .0722], np.float32))[..., None]; x = l + (x - l) * 1.42; x = np.clip(x, 0, 1); x = x + (x * x * (3 - 2 * x) - x) * .55
    Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(A / 'panorama-chmury.webp', quality=88, method=6)
if len(sys.argv) > 2:
    d = np.load(sys.argv[2]).astype(np.float32); a = d[..., 3:4] / 255; rgb = d[..., :3].copy(); pewne = a > .03
    bl = lambda q, r: np.asarray(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
    # barwa pod przezroczystymi pikselami = barwa najbliższej krawędzi (bez ciemnej obwódki przy filtrowaniu)
    for r in (3, 8, 24, 70):
        c, w = bl(rgb * pewne, r), bl(np.repeat(pewne * 255., 3, 2), r); nowe = (w > 4) & ~pewne; rgb = np.where(nowe, c / np.maximum(w, 1) * 255, rgb); pewne = pewne | nowe[..., :1]
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a[..., 0] * 255]).astype(np.uint8), 'RGBA').save(A / 'flota-szyk.webp', quality=90, method=6, exact=True)
for n in ('panorama-chmury.webp', 'flota-szyk.webp'): print(n, Image.open(A / n).size, (A / n).stat().st_size // 1024, 'kB')
