"""Miejsca dysz SKOŚNYCH na poszyciu okrętu (tabela `DYSZE_MODELI` w `src/okrety-szkielet/modele.js`).

python scripts/blender/miejsca_dysz.py <model> <miejsce…> [--r 12] [--szukaj 12]
  miejsce: `gora:500,190` | `dol:410,128` | `burta:-698,3` (x, z; lewa burta) — szuka poszycia z tej strony i bierze jego normalną,
           `punkt:8,303,-45@-0.55,0.83,0` — punkt i kierunek z ręki (narożnik, koniec galerii), tylko ocena.
Czyta plik płyt z gry (`assets/statki-szkielet/<model>/<model>-plyty.glb`), nic nie zapisuje. Wypisuje gotowe wpisy obu burt
i ocenę: skos od osi, nierówność poszycia pod obudową [j.], udział farb pod obudową i w pierścieniu tuż za nią, odległość do
najbliższej części kadłuba na drodze strugi (stożek 12°, do 12 promieni). `--szukaj` przesuwa miejsce najwyżej o tyle
jednostek tam, gdzie obudowa leży równiej i dalej od krawędzi blach.
"""
import argparse, json
from pathlib import Path
import numpy as np

KATALOG = Path(__file__).resolve().parents[2] / 'assets' / 'statki-szkielet'
OBUDOWA = 1.25          # promień obudowy w promieniach wylotu (`PROFIL_OBUDOWY` w `dysze3D.js`)
TYP = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
ILE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def wczytaj(model):
    """Trójkąty płyt w układzie modelu (+X dziób, +Y lewa burta, +Z góra) i nazwa farby każdego."""
    b = (KATALOG / model / f'{model}-plyty.glb').read_bytes(); n = int.from_bytes(b[12:16], 'little')
    J = json.loads(b[20:20 + n]); dane = b[28 + n:]

    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; k = ILE[a['type']]; t = np.dtype('<' + TYP[a['componentType']])
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or t.itemsize * k
        return np.ndarray((a['count'], k), t, dane, o, (s, t.itemsize)).copy()

    def macierz(w):
        if 'matrix' in w: return np.array(w['matrix'], float).reshape(4, 4).T
        x, y, z, q = w.get('rotation', [0, 0, 0, 1]); M = np.eye(4)
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * q), 2 * (x * z + y * q)], [2 * (x * y + z * q), 1 - 2 * (x * x + z * z), 2 * (y * z - x * q)],
                      [2 * (x * z - y * q), 2 * (y * z + x * q), 1 - 2 * (x * x + y * y)]])
        M[:3, :3] = R * np.array(w.get('scale', [1, 1, 1])); M[:3, 3] = w.get('translation', [0, 0, 0]); return M

    T, F = [], []

    def idz(i, P):
        w = J['nodes'][i]; M = P @ macierz(w)
        for p in J['meshes'][w['mesh']]['primitives'] if 'mesh' in w else []:
            v = acc(p['attributes']['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]
            t = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)[acc(p['indices']).ravel().reshape(-1, 3)]
            T.append(t); F.append(np.full(len(t), p['material']))
        for d in w.get('children', []): idz(d, M)
    for r in J['scenes'][J.get('scene', 0)]['nodes']: idz(r, np.eye(4))
    return np.concatenate(T), np.concatenate(F), [m['name'].split('•')[-1].strip() for m in J['materials']]


def promienie(T, P, D):
    """Pierwsze trafienie promieni P + t·D (t ≥ 0) → (t, numer trójkąta; brak = inf, −1)."""
    t0 = np.full(len(P), np.inf); nr = np.full(len(P), -1); e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    for i, (p, d) in enumerate(zip(P, D)):
        h = np.cross(d, e2); a = (e1 * h).sum(1); ok = np.abs(a) > 1e-9; f = np.where(ok, 1 / np.where(ok, a, 1), 0)
        s = p - T[:, 0]; u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (q * d).sum(1); t = f * (e2 * q).sum(1)
        ok &= (u >= -1e-7) & (v >= -1e-7) & (u + v <= 1 + 1e-7) & (t >= 0)
        if ok.any(): j = np.flatnonzero(ok); k = j[np.argmin(t[j])]; t0[i] = t[k]; nr[i] = k
    return t0, nr


def baza(n):
    a = np.cross(n, [0, 0, 1.0] if abs(n[2]) < .9 else [1.0, 0, 0]); a /= np.linalg.norm(a); return a, np.cross(n, a)


KAT = np.linspace(0, 2 * np.pi, 24, endpoint=False)
krag = lambda *r: np.concatenate([np.stack([np.cos(KAT), np.sin(KAT)], 1) * q for q in r])


def dopasuj(T, F, p, n, r):
    """Płaszczyzna poszycia pod obudową: (punkt, normalna, nierówność, farby pod obudową, farby tuż za nią)."""
    blisko = T[np.linalg.norm(T.mean(1) - p, axis=1) < 90 + np.linalg.norm(T.max(1) - T.min(1), axis=1)]
    farby = F[np.linalg.norm(T.mean(1) - p, axis=1) < 90 + np.linalg.norm(T.max(1) - T.min(1), axis=1)]
    for _ in range(4):
        a, b = baza(n); K = np.concatenate([[[0, 0]], krag(.35 * r, .7 * r, r, OBUDOWA * r)]); O = p + K @ np.stack([a, b])
        t, i = promienie(blisko, O + n * 14, np.repeat(-n[None], len(O), 0))
        if not np.isfinite(t).all() or t.max() > 40: return None
        q = O + n * (14 - t)[:, None]; s = q.mean(0); _, _, V = np.linalg.svd(q - s); m = V[2] * np.sign(V[2] @ n)
        p, n = p + m * ((s - p) @ m), m
    a, b = baza(n); O = p + krag(1.12 * OBUDOWA * r, 1.24 * OBUDOWA * r) @ np.stack([a, b]); _, j = promienie(blisko, O + n * 14, np.repeat(-n[None], len(O), 0))
    return p, n, np.abs((q - p) @ n).max(), farby[i], farby[j[j >= 0]]


def struga(T, p, n, r):
    """Najbliższa część kadłuba na drodze strugi [j.] (inf — wolna)."""
    a, b = baza(n); D = [n] + [n * np.cos(k) + (a * np.cos(f) + b * np.sin(f)) * np.sin(k) for k in np.radians([6, 12]) for f in KAT[::2]]
    B = T[(T.max(1) > p - 13 * r).all(1) & (T.min(1) < p + 13 * r).all(1)]
    t, _ = promienie(B, np.repeat((p + n * .35 * r)[None], len(D), 0), np.array(D)); return np.where(t < 12 * r, t, np.inf).min()


def main():
    A = argparse.ArgumentParser(description=__doc__.splitlines()[0]); A.add_argument('model'); A.add_argument('miejsca', nargs='+')
    A.add_argument('--r', type=float, default=12); A.add_argument('--szukaj', type=float, default=0); A = A.parse_args()
    T, F, FARBY = wczytaj(A.model); r = A.r
    opis = lambda f: ', '.join(f'{FARBY[k]} {100 * np.mean(f == k):.0f}%' for k in sorted(set(f), key=lambda k: -np.sum(f == k)))
    for m in A.miejsca:
        strona, liczby = m.split(':')
        if strona == 'punkt':
            p, n = (np.array(list(map(float, s.split(',')))) for s in liczby.split('@')); n /= np.linalg.norm(n); w = (p, n, np.nan, None, None)
        else:
            x, u = liczby.split(','); os_ = {'gora': [0, 0, 1.], 'dol': [0, 0, -1.], 'burta': [0, 1., 0]}[strona]; n = np.array(os_)
            start = np.array([float(x), float(u), 0]) if strona != 'burta' else np.array([float(x), 0, float(u)])
            t, i = promienie(T, (start + n * 2000)[None], -n[None])
            if i[0] < 0: print(m, '— nic pod promieniem'); continue
            p0 = start + n * (2000 - t[0]); g = np.cross(T[i[0], 1] - T[i[0], 0], T[i[0], 2] - T[i[0], 0]); g *= np.sign(g @ n) / np.linalg.norm(g)
            a, b = baza(g); w, naj = None, np.inf
            for q in [np.zeros(2)] + ([k for c in np.arange(2, A.szukaj + .1, 2) for k in krag(c)[::2]] if A.szukaj else []):
                o = dopasuj(T, F, p0 + q @ np.stack([a, b]), g, r)
                if o is None: continue
                kara = o[2] + 6 * (1 - np.mean(o[3] == np.bincount(o[3]).argmax())) + 3 * (1 - (np.mean(o[4] == np.bincount(o[3]).argmax()) if len(o[4]) else 0)) + np.hypot(*q) / 12
                if kara < naj: naj, w = kara, o
            if w is None: print(m, '— brak poszycia pod całą obudową'); continue
        p, n, bl, pod, obok = w; pion = abs(n[2]) >= abs(n[1]); skos = np.degrees(np.arccos(min(1, abs(n[2 if pion else 1])))); wolne = struga(T, p, n, r)
        print(f'{m}: skos {skos:.0f} st.' + ('' if pod is None else f', nierówność {bl:.1f} j., pod obudową {opis(pod)}, obok {opis(obok)}') + (', struga wolna' if np.isinf(wolne) else f', STRUGA TRAFIA W KADŁUB po {wolne:.0f} j.'))
        for s in (1, -1): print(f'    {{ x: {p[0]:.1f}, y: {s * p[1]:.1f}, z: {p[2]:.1f}, nx: {n[0]:.3f}, ny: {s * n[1]:.3f}, nz: {n[2]:.3f}, r: {r:g} }},')


if __name__ == '__main__': main()
