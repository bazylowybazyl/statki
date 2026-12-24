# RASTRY MIASTA ROZRYWKI: ląd, odległość od brzegu, barwy lądu i wody. Zwykły Python z numpy i PIL (nie Blender):
#   python scripts/blender/tor21/koncepcje/miasto-rozrywki-panorama/mapa.py
# Wynik: .tmp/miasto-rozrywki/panorama/mapa/{mapa.npz, woda.png}. Czyta je miasto_b.py i plan.py.
import sys
sys.stdout.reconfigure(encoding='utf-8')
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).parent))
import uklad as U

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
WY = REPO / '.tmp/miasto-rozrywki/panorama/mapa'


def raster(wielokaty, skala=2):
    nx, ny = int((U.X1 - U.X0) / U.D), int(U.T1 / U.D); im = Image.new('L', (nx * skala, ny * skala)); d = ImageDraw.Draw(im); k = skala / U.D
    for p in wielokaty: d.polygon([(float((x - U.X0) * k), float(t * k)) for x, t in p], fill=255)
    return np.asarray(im.resize((nx, ny), Image.BOX), np.float32) / 255


def main():
    WY.mkdir(parents=True, exist_ok=True)
    nx, ny = int((U.X1 - U.X0) / U.D), int(U.T1 / U.D); x = U.X0 + (np.arange(nx) + .5) * U.D; t = (np.arange(ny) + .5) * U.D; X, T = np.meshgrid(x, t)
    b, g = U.brzeg(x), U.grzbiet(x); zat = U.brama_zatoki(x); b = b + (g - b) * (1 - zat) * .98
    lad = (T < b[None]) | (T > g[None])
    drobne = [U._wstega_wielokat(*q) for q in [U.pien(), *U.liscie(), *U.sierp(), *U.ramiona()]]
    x0, t0, _ = U.ZNAKI['opera']; drobne.append(U.elipsa(x0, t0, 760, 470, .15, falisty=.05)); x0, t0, _ = U.ZNAKI['marina']; drobne.append(U.elipsa(x0, t0, 260, 260))
    drobne += [U.elipsa(a, c, r, r) for a, c, r in U.ZETONY] + [U.elipsa(a, c, p, q, k, falisty=.13) for a, c, p, q, k in U.archipelag()]
    lad |= raster(drobne) > .5
    most = raster([U._wstega_wielokat(np.linspace(a, c, 12).astype(float), np.full(12, 22.0)) for a, c in U.MOSTY], 4)
    sd = np.where(lad, U.odleglosc(~lad, 1300), -U.odleglosc(lad, 2600)).astype(np.float32)
    # Wygładzenie schodków rastra: średnia 3 × 3 dwa razy.
    for _ in range(2): q = np.pad(sd, 1, 'edge'); sd = sum(q[1 + a:ny + 1 + a, 1 + c:nx + 1 + c] for a in (-1, 0, 1) for c in (-1, 0, 1)) / 9
    n1, n2, n3 = U.szum(X / 420, T / 420, 1), U.szum(X / 120, T / 120, 2), U.szum(X / 1900, T / 1900, 3)
    mie = lambda a, c, w: a + (c - a) * w[..., None]
    # ── Ląd: 1 piasek, 2 zieleń, 3 promenada i place ──
    nad_kanalem = T < b[None] + 1; prom = nad_kanalem & (np.abs(T - 505 - 26 * np.sin(X / 700)) < 42)
    pas_piasku = np.where(nad_kanalem, 150 + 130 * n1, np.where(T > g[None] - 1, 120 + 80 * n1, 38 + 14 * n1))
    kod = np.where(sd < pas_piasku, 1, 2); kod[prom] = 3
    os_palmy = np.abs(X - U.PALMA['x']) < 34; kod[os_palmy & (T > 1300) & (T < 12500) & lad] = 3
    for nazwa, r in (('wachlarz', 420), ('ksiezyc', 340), ('wulkan', 0), ('trybuny', 0), ('opera', 330), ('marina', 200), ('latarnia', 170), ('terminal', 0)):
        a, c, _ = U.ZNAKI[nazwa]; kod[(np.hypot(X - a, T - c) < r) & (sd > 12)] = 3
    for a, c, r in U.ZETONY: kod[(np.hypot(X - a, T - c) < r - 34)] = 3
    kod[~lad] = 0; kod[(most > .35) & ~lad] = 4
    piasek = mie(np.array([.80, .66, .45]), np.array([.90, .80, .62]), n2) * (.86 + .14 * np.clip(sd / 26, 0, 1))[..., None]
    zielen = mie(np.array([.055, .125, .035]), np.array([.13, .22, .055]), np.clip(n1 * .7 + n2 * .5, 0, 1)); bruk = mie(np.array([.60, .55, .47]), np.array([.70, .65, .56]), n2)
    kol = np.zeros((ny, nx, 3), np.float32); kol[kod == 1] = piasek[kod == 1]; kol[kod == 2] = zielen[kod == 2]; kol[kod >= 3] = bruk[kod >= 3]
    # ── Woda: plycizna turkusowa, głębia granatowa, przybój i jaśniejsze laguny między liśćmi palmy ──
    gl = -sd; m1, m2, m3 = U.gl(0, 130, gl), U.gl(90, 620, gl), U.gl(700, 2500, gl)
    woda = mie(np.array([.32, .62, .53]), np.array([.022, .29, .31]), m1); woda = mie(woda, np.array([.006, .125, .180]), m2); woda = mie(woda, np.array([.003, .046, .100]), m3); woda = woda * (.86 + .28 * n3)[..., None]
    fala = np.sin((gl + 26 * n2 + 40 * n1) / 11.5); pian = np.clip(1 - np.abs(gl - 10) / 13, 0, 1) * .9 + np.clip(fala - .55, 0, 1) * 1.3 * np.clip(1 - gl / 85, 0, 1) * (n2 > .35)
    # Grzywa: smugi piany wzdłuż górnej krawędzi języka fali.
    dg = g[None] - T; jezyk = U.gl(14500, 18500, X) * (1 - U.gl(28500, 33000, X)); pian += jezyk * np.clip(1 - dg / 620, 0, 1) * (U.szum(X / 900, dg / 46, 5) > .52) * .75
    woda = mie(woda, np.array([.88, .94, .93]), np.clip(pian, 0, 1))
    np.savez_compressed(WY / 'mapa.npz', sd=sd.astype(np.float16), kod=kod.astype(np.uint8), kol=(np.clip(kol, 0, 1) * 255).astype(np.uint8), brzeg=b.astype(np.float32), grzbiet=g.astype(np.float32))
    s = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
    Image.fromarray((np.clip(s(woda), 0, 1) * 255).astype(np.uint8)).save(WY / 'woda.png')
    print('ląd', round(float(lad[:, (x > -8000) & (x < 60000)].mean()), 3), 'plaże km2', round(float((kod == 1).sum() * U.D ** 2 / 1e6), 2), 'woda km2', round(float((kod == 0).sum() * U.D ** 2 / 1e6), 1))


if __name__ == '__main__': main()
