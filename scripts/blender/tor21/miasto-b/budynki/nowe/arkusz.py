# Podgląd nowych brył bez karty: python nowe/arkusz.py modul[:odmiana] … → .tmp/miasto-b/budynki/podglad-<modul>.png (z czterech stron)
import sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import odlew, widok, naprawa, poziomy  # noqa: E401,E402

KAT = odlew.REPO / '.tmp/miasto-b/budynki'


def cieniuj(S, d, px, r):
    """Prosty obraz: barwa, Słońce z lewej, ciemniejące spody; okna w kratkę, światła pełne."""
    T = S['poz'].reshape(-1, 3, 3).astype(float); k = S['kol'][::3]; c = k[:, :3].copy(); a = k[:, 3]; P, nr = widok.punkty(T, px * .5); q, g = widok.osie(d); x0, y0, sz, wy = r; w, h = int(sz / px) + 1, int(wy / px) + 1; i, j = ((P @ q - x0) / px).astype(int), ((P @ g - y0) / px).astype(int); n = S['nor'].reshape(-1, 3, 3).mean(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); gn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ok = (i >= 0) & (i < w) & (j >= 0) & (j < h) & ((gn @ d)[nr] > 0)
    l = .30 + .12 * n[:, 2] + .80 * np.clip(n @ np.array((-.52, .50, .69)), 0, 1); c = np.where(a[:, None] > .55, c, c * l[:, None]); kol = c[nr]; o = np.abs(a - .35)[nr] < .01; m = n[nr]; u = P[:, 0] * -m[:, 1] + P[:, 1] * m[:, 0]; f = np.sin(np.floor(u / 4.5) * 12.98 + np.floor(P[:, 2] / 3.5) * 78.2) * 43758.5; f -= np.floor(f); ra = ((u / 4.5) % 1 > .1) & ((P[:, 2] / 3.5) % 1 > .25); kol[o] = np.where(ra[o, None], np.where((f[o] > .55)[:, None], (.55, .32, .13), (.03, .05, .065)), (.05, .05, .05))
    k2 = (j * w + i)[ok]; z = (P @ d)[ok]; kol = kol[ok]; za = np.full(w * h, -1e18); np.maximum.at(za, k2, z); s = z >= za[k2] - px * .4; A, B = np.zeros((w * h, 3)), np.zeros(w * h); np.add.at(A, k2[s], kol[s]); np.add.at(B, k2[s], 1); A[B == 0] = (.02, .035, .06); B[B == 0] = 1; return (np.clip((A / B[:, None]).reshape(h, w, 3)[::-1] * 1.25, 0, 1) ** (1 / 2.2) * 255).astype('u1')


def arkusz(S, plik, kier=((-.55, .72, .42), (.6, .72, .30), (-.6, -.72, .38), (.05, .35, .93)), szer=950):
    T = S['poz'].reshape(-1, 3, 3).astype(float); I = []
    for d in kier: d = np.array(d) / np.linalg.norm(d); r = widok.ramka(T, d); px = max(r[2] / szer, r[3] / (szer * .62)); I.append(cieniuj(S, d, px, r))
    w, h = szer + 4, int(szer * .62) + 4; K = np.zeros((2 * h, 2 * w, 3), 'u1')
    for q, o in enumerate(I): o = o[:h, :w]; K[(q // 2) * h:(q // 2) * h + o.shape[0], (q % 2) * w:(q % 2) * w + o.shape[1]] = o
    Image.fromarray(K).save(plik)


if __name__ == '__main__':
    kier = None
    szybko = 'szybko' in sys.argv
    for a in [q for q in sys.argv[1:] if q != 'szybko']:
        n, _, o = a.partition(':'); par = dict(p.split('=') for p in o.split(',') if '=' in p) or (dict(odmiana=int(o)) if o else {}); S = odlew.zbuduj(n, **par); m = np.repeat(np.isfinite(S['poz'].reshape(-1, 9)).all(1), 3); n0 = len(S['poz']) // 3; r = {} if szybko else naprawa.napraw(S); arkusz(S, KAT / f'podglad-{n}{o.replace("=", "").replace(",", "")}.png'); T = S['poz'].reshape(-1, 3, 3).astype(float); print(n, o, n0, '→', len(S['poz']) // 3, r, 'NaN', int((~m).sum()), 'drzew', len(S['drzewa']), 'wymiary', np.round(np.ptp(S['poz'], axis=0), 1), 'od', np.round(S['poz'].min(0), 1), '' if szybko else 'tył %.1f%% / %.1f%%' % tuple(100 * q for q in widok.udzial_tylu(T, naprawa.krok_dla(T), dol=.03)), flush=True)
