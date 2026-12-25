# WSPÓLNE BRYŁY WIEŻ I MURU. Bufor i zwrot ścian jak w zestawie dworca (`dworzec21/siatka.py`): x wzdłuż lotu, y (tam „g”) ku kosmosowi, z w górę, metry.
# Kąt α na baszcie liczy się od czoła (+Y) ku lotowi (+X), tak jak w umowie kształtu lewej strony.
import functools
import numpy as np
from barwy_wiez import *
from siatka import A, PI, Bufor, _norm

G = PI / 180


def bufor(f):
    @functools.lru_cache(None)
    def g(*a, **k):
        b = Bufor(); f(b, *a, **k); return b
    return g


def na_baszcie(alfa, r, z=0.0):
    """Miejsce dla `Bufor.wstaw`: lokalne +Y patrzy na zewnątrz baszty pod kątem α [°]."""
    a = alfa * G; return (r * np.sin(a), r * np.cos(a), z, -a)


def okrag(alfa, r):
    a = np.asarray(alfa, float) * G; return np.stack([np.asarray(r) * np.sin(a), np.asarray(r) * np.cos(a)], -1)


def luk(b, a0, a1, prof, m, n=8, gladko=False, konce=False):
    """Przekrój `prof` [(r, z)…] od dołu do góry (strona zewnętrzna), prowadzony po łuku α a0…a1 [°]. `konce` domyka oba końce (przekrój zamknięty i wypukły)."""
    k = np.linspace(a1, a0, n + 1); p = np.asarray(prof, float)                 # α maleje, czyli kąt matematyczny rośnie
    P = np.stack([np.column_stack([okrag(np.full(len(p), a), p[:, 0]), p[:, 1]]) for a in k]); ms = np.asarray(m if np.ndim(m) else [m] * (len(p) - 1), int)
    b.siec(P, ms[None].repeat(n, 0), gladko)
    if konce:
        for e, o in ((P[0], P[0].mean(0) - P[1].mean(0)), (P[-1], P[-1].mean(0) - P[-2].mean(0))): q = np.sum(np.cross(e - e[0], np.roll(e, -1, 0) - e[0]), 0); b.wielokat(e if np.dot(q, o) > 0 else e[::-1], int(ms[0]))


def obrecz(b, prof, m, n=48, gladko=True, faza=0.0):
    """Pełny pierścień wokół osi Z; `prof` od dołu do góry po stronie zewnętrznej. Załamania przekroju zostają ostre: każdy pas ma własne normalne."""
    p = np.asarray(prof, float); ms = m if np.ndim(m) else [m] * (len(p) - 1)
    for i, q in enumerate(ms): b.toczenie((0, 0, 0), p[i:i + 2], int(q), n, gladko=gladko, kat=(faza, faza + 2 * PI))


def pudlo_luk(b, a0, a1, r0, r1, z0, z1, m, n=2, bez=''):
    """Skrzynka wygięta po łuku: lico r1, wierzch, spód i boki; bez pleców."""
    prof = [(r0, z0), (r1, z0), (r1, z1), (r0, z1)]; k = np.linspace(a1, a0, n + 1); P = np.stack([np.column_stack([okrag(np.full(4, a), [q[0] for q in prof]), [q[1] for q in prof]]) for a in k])
    w = [i for i, s in enumerate(('z-', 'r+', 'z+')) if s not in bez]
    for i in w: b.siec(P[:, i:i + 2], m)
    if 'a' not in bez: b.wielokat(P[0], m); b.wielokat(P[-1][::-1], m)


def odbij_z(b, zs, od=0):
    """Dokłada odbicie całego bufora (od wpisu `od`) w płaszczyźnie z = zs, ze zwrotem ścian poprawionym."""
    for i in range(od, len(b.p)):
        P, N = b.p[i].copy(), b.n[i].copy(); P[..., 2] = 2 * zs - P[..., 2]; N[..., 2] *= -1; tr = np.all(P[:, 2] == P[:, 3], axis=1); Q, K = P[:, ::-1].copy(), N[:, ::-1].copy()
        if tr.any(): Q[tr] = P[tr][:, [1, 0, 2, 2]]; K[tr] = N[tr][:, [1, 0, 2, 2]]
        b.p.append(Q); b.n.append(K); b.m.append(b.m[i].copy())


def pole(p): p = np.asarray(p, float); return .5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])


def zwez(p, d):
    """Wielokąt (przeciwnie do zegara) zwężony o d prostopadle do boków."""
    p = np.asarray(p, float); t = _norm(np.roll(p, -1, 0) - p); n = np.column_stack([-t[:, 1], t[:, 0]]); u = np.roll(n, 1, 0); s = u + n; return p + d * s / np.maximum(1 + np.sum(u * n, 1), .25)[:, None]


def trojkaty(p):
    """Wielokąt bez dziur, także wklęsły → trójki numerów (odcinanie uszu)."""
    p = np.asarray(p, float); I = list(range(len(p))); w = []; kr = lambda a, b, c: (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0])
    while len(I) > 3:
        naj = None
        for k in range(len(I)):
            a, b, c = I[k - 1], I[k], I[(k + 1) % len(I)]
            if kr(a, b, c) <= 1e-9 or any(kr(a, b, q) >= -1e-9 and kr(b, c, q) >= -1e-9 and kr(c, a, q) >= -1e-9 for q in I if q not in (a, b, c)): continue
            e = max(np.linalg.norm(p[a] - p[b]), np.linalg.norm(p[b] - p[c]), np.linalg.norm(p[c] - p[a])); q = kr(a, b, c) / e ** 2
            if naj is None or q > naj[0]: naj = (q, k)
        k = naj[1]; w.append((I[k - 1], I[k], I[(k + 1) % len(I)])); I.pop(k)
    return w + [tuple(I)]


def tarcza(b, pts, y0, y1, m, m_lico=None, faza=0.0, tyl=False, m_faza=None):
    """Bryła o zarysie [(x, z)…] w płaszczyźnie muru, od y0 do lica y1 (ku kosmosowi), z fazą dookoła lica. Zarys może być wklęsły."""
    p = np.asarray(pts, float); p = p if pole(p) > 0 else p[::-1]; m_lico = m if m_lico is None else m_lico; w = zwez(p, faza) if faza else p; tr = trojkaty(w)
    q = lambda r, y: np.column_stack([r[:, 0], np.full(len(r), y), r[:, 1]]); L = q(w, y1)
    kol = [q(p, y0), q(p, y1 - faza)] + ([L] if faza else []); b.siec(np.stack(kol[::-1], 1), np.array(([m if m_faza is None else m_faza, m] if faza else [m]))[None].repeat(len(p), 0), zwin_u=True)
    b.tr([L[[c, k, a]] for a, k, c in tr], m_lico)
    if tyl: T = q(p, y0); b.tr([T[list(t)] for t in tr], m)


def plyta_yz(b, pts, x0, x1, m, m_boki=None, faza=0.0):
    """Żebro: zarys [(y, z)…] pogrubiony wzdłuż x, zamknięty z obu stron, z fazą."""
    p = np.asarray(pts, float); p = p if pole(p) > 0 else p[::-1]; m_boki = m if m_boki is None else m_boki; w = zwez(p, faza) if faza else p; tr = trojkaty(w)
    q = lambda r, x: np.column_stack([np.full(len(r), x), r]); kol = [q(w, x0), q(p, x0 + faza), q(p, x1 - faza), q(w, x1)] if faza else [q(p, x0), q(p, x1)]
    b.siec(np.stack(kol, 1), m, zwin_u=True); P, L = kol[-1], kol[0]; b.tr([P[list(t)] for t in tr], m_boki); b.tr([L[[c, k, a]] for a, k, c in tr], m_boki)


def rurociag(b, x0, x1, y, z, r, m, n=8, obejmy=(), m_ob=None, konce=False, sz=.36):
    """Rura wzdłuż muru z obejmami w podanych miejscach."""
    a = PI / n; q = [(r, x0), (r, x1)]; b.toczenie((0, y, z), q, m, n, 'x', kat=(a, a + 2 * PI))
    if konce: b.toczenie((0, y, z), [(.01, x0), (r, x0)], m, n, 'x', gladko=False, kat=(a, a + 2 * PI)); b.toczenie((0, y, z), [(r, x1), (.01, x1)], m, n, 'x', gladko=False, kat=(a, a + 2 * PI))
    for x in obejmy: b.toczenie((x, y, z), [(r, -r * sz), (r * (1.24 if sz > .2 else 1.07), -r * sz), (r * (1.24 if sz > .2 else 1.07), r * sz), (r, r * sz)], m if m_ob is None else m_ob, n, 'x', gladko=False, kat=(a, a + 2 * PI))


def listwa(b, x0, x1, y, z, w, m, os='z'):
    """Płaski pas światła na ścianie (os 'z': szerokość w pionie, lico ku kosmosowi; 'y': leży, licem w górę; 'y-': licem w dół)."""
    h = w / 2
    if os == 'z': q = [(x1, y, z - h), (x0, y, z - h), (x0, y, z + h), (x1, y, z + h)]
    elif os == 'y': q = [(x0, y - h, z), (x1, y - h, z), (x1, y + h, z), (x0, y + h, z)]
    else: q = [(x0, y + h, z), (x1, y + h, z), (x1, y - h, z), (x0, y - h, z)]
    b.kw([q], m)


@bufor
def wlaz(b, w, h, gl=3.0, m=None, rama=None, zawias=True):
    """Pokrywa serwisowa na ścianie (lico +Y, środek w zerze): rama, płyta, zawiasy i zamek."""
    m = KAMIEN_J if m is None else m; rama = MOSIADZ if rama is None else rama; f = min(w, h) * .10
    tarcza(b, [(-w / 2 + f, -h / 2), (w / 2 - f, -h / 2), (w / 2, -h / 2 + f), (w / 2, h / 2 - f), (w / 2 - f, h / 2), (-w / 2 + f, h / 2), (-w / 2, h / 2 - f), (-w / 2, -h / 2 + f)], -1, gl * .6, rama)
    tarcza(b, [(-w / 2 + f, -h / 2 + f), (w / 2 - f, -h / 2 + f), (w / 2 - f, h / 2 - f), (-w / 2 + f, h / 2 - f)], 0, gl, m, faza=gl * .4)
    if zawias: b.skrzynie([(-w * .36, gl * .9, z) for z in (-h * .3, h * .16)], (w * .10, gl * .9, h * .12), rama, 'g-'); b.skrzynie([(w * .30, gl * .9, -h * .07)], (w * .06, gl * .8, h * .14), GRAFIT, 'g-')
