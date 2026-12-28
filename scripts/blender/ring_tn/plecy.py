# PLECY: żebra co 29,3 km i spokojne pola między nimi. Duży podział robią żebra i dwie arterie, średni tarcze pól, drobny spoiny i włazy.
# Każde pole coś robi: poszycie z włazem, chłodnice (płetwy krawędzią do Słońca), baterie, dok. Moduł jednego przęsła: x = 0 w połowie między żebrami.
import numpy as np
from bryly import Bufor, krzywa, norm, styczne, gladko, zaokr, PI
from miara import ZEBRO, ODNOGA_PLECY
from tworzywa import *

POL = ZEBRO / 2
LINIE = {'A': (-23.5, -43.0), 'B': (-50.0, -69.5), 'C': (-80.5, -100.0), 'D': (-107.0, -139.0)}
ARTERIE = (-46.5, -103.5)
B0 = 4.0

# Dwadzieścia przęseł między klamrami: baterie stoją przy klamrach, doki w połowie drogi, reszta to spokojne poszycie.
UKLAD = {'A': 'b.d.c..d.cc.d..c..d.', 'B': 'b.c....c....c.....cb', 'C': 'b.c....c....c.....cb', 'D': 'b..dc...d..d...c...d'}


def _tarcza(B, x0, x1, z0, z1, r, h, mat, faza=.35, dziura=None, det=2, skos=None):
    """Tarcza pola: płyta o miękkich narożach z łagodnym brzegiem, uniesiona nad granatowe koryto."""
    n = {2: 10, 1: 5, 0: 2}[det]; p, _ = zaokr([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], r, n); c = p.mean(0)
    w = lambda d: c + (p - c) * (1 - d / np.maximum(np.abs(p - c).max(0), 1e-6))
    P = lambda q, y: np.column_stack([q[:, 0], np.full(len(q), y), q[:, 1]]); zam = lambda A: np.vstack([A, A[:1]])
    rz = [zam(P(p, B0 - .1)), zam(P(p, B0 + h * .55)), zam(P(w(faza * .35), B0 + h * .9)), zam(P(w(faza), B0 + h))]; g = np.stack(rz); B.siec(g, GRANAT if mat == GRANAT else GRAFIT)
    if dziura is None: q = w(faza); B.wielokat(P(q, B0 + h), mat) if mat != GRANAT else _plaska(B, q, B0 + h, mat)
    return w(faza)


def _plaska(B, q, y, mat):
    """Wypełnienie tarczy pasami w x, żeby UV zostały w kilometrach ringu."""
    x = np.unique(np.round(np.concatenate([q[:, 0], np.linspace(q[:, 0].min(), q[:, 0].max(), 5)]), 6)); gz = []; dz = []; n = len(q); c = q.mean(0)
    gora, dol = q[q[:, 1] >= c[1]], q[q[:, 1] < c[1]]; gora, dol = gora[np.argsort(gora[:, 0])], dol[np.argsort(dol[:, 0])]
    a, b = np.interp(x, gora[:, 0], gora[:, 1]), np.interp(x, dol[:, 0], dol[:, 1]); P = np.stack([np.column_stack([x, np.full(len(x), y), b]), np.column_stack([x, np.full(len(x), y), a])], 1); B.siec(P, mat, P[..., [0, 2]])


def pole(rodzaj, linia, det=2, przy=''):
    """przy: 'L' albo 'P', gdy z tej strony stoi klamra i zabiera więcej miejsca."""
    B = Bufor(); z1, z0 = LINIE[linia]; x0, x1 = -POL + (8.0 if przy == 'L' else 2.6), POL - (8.0 if przy == 'P' else 2.6); zs, dz = (z0 + z1) / 2, z1 - z0
    if rodzaj == '.':
        _tarcza(B, x0, x1, z0, z1, 3.0, .42, GRANAT, det=det)
        if det:
            for x, z, r in ((x1 - 4.4, z0 + 4.4, 1.15), (x0 + 3.6, z1 - 3.6, .55)):                       # włazy: jeden duży, jeden mały
                B.toczenie((x, B0 + .42, z), (0, 1, 0), [(r * 1.32, -.02), (r * 1.26, .16), (r * 1.02, .18)], [PORC, PORC], 40); B.toczenie((x, B0 + .42, z), (0, 1, 0), [(r * 1.02, .18), (r, .08), (r * .94, .08), (r * .94, .14), (0, .22)], [ZLOTO, CICHA, GRAFIT, STAL], 40)
    if rodzaj == 'c':
        _tarcza(B, x0, x1, z0, z1, 3.0, .30, GRAFIT, det=det); ile = max(3, int(round((dz - 4) / (1.9 if det else 3.8)))); n = {2: 40, 1: 16, 0: 8}[det]
        for z in np.linspace(z0 + 2.4, z1 - 2.4, ile):                                                       # płetwy: listki, najwyższe pośrodku
            t = np.linspace(-1, 1, n); x = t * (x1 - 2.0); hh = .25 + 1.75 * (1 - np.abs(t) ** 2.6); C = np.column_stack([x, np.full(n, B0 + .28), np.full(n, z)]); g = .11
            S = np.stack([np.column_stack([np.full(n, -g), 0 * hh]), np.column_stack([np.full(n, -g * .8), hh * .94]), np.column_stack([np.full(n, 0), hh]), np.column_stack([np.full(n, g * .8), hh * .94]), np.column_stack([np.full(n, g), 0 * hh])], 1); B.ksztalt(C, np.repeat([[0, 0, 1.0]], n, 0), np.repeat([[0, 1.0, 0]], n, 0), S, [CHLODNICA, ZLOTO, ZLOTO, CHLODNICA, CHLODNICA])
    if rodzaj == 'b':
        _tarcza(B, x0, x1, z0, z1, 3.0, .30, GRANAT, det=det); kol, rz = 3, max(2, int(round((dz - 3) / 7.2))); sx, sz = (x1 - x0 - 3.0) / kol, (dz - 3.0) / rz
        for i in range(kol):                                                                                    # tafle na wahaczach, pochylone ku Słońcu
            for j in range(rz):
                cx, cz = x0 + 1.5 + (i + .5) * sx, z0 + 1.5 + (j + .5) * sz; a, b = sx * .455, sz * .44; q, _ = zaokr([(-a, -b), (a, -b), (a, b), (-a, b)], 1.1, 6 if det else 1); k = .20; y = B0 + 1.18 - q[:, 0] * k
                O = np.column_stack([cx + q[:, 0], y, cz + q[:, 1]]); D = O - [0, .16, 0]; w = np.column_stack([cx + q[:, 0] * .965, B0 + 1.20 - q[:, 0] * .965 * k, cz + q[:, 1] * .955]); zam = lambda A: np.vstack([A, A[:1]]); B.siec(np.stack([zam(D), zam(O), zam(w)]), [ZLOTO] * (len(q))); x = np.unique(np.round(w[:, 0], 6)); c = cz; g, d = w[w[:, 2] >= c], w[w[:, 2] < c]; g, d = g[np.argsort(g[:, 0])], d[np.argsort(d[:, 0])]; yy = B0 + 1.20 - (x - cx) * k
                P = np.stack([np.column_stack([x, yy, np.interp(x, d[:, 0], d[:, 2])]), np.column_stack([x, yy, np.interp(x, g[:, 0], g[:, 2])])], 1); B.siec(P, BATERIA, P[..., [0, 2]])
                if det: B.rura([[cx, B0 + .2, cz - b * .55], [cx, B0 + 1.1, cz - b * .55]], .22, STAL, 8, (1, 0, 0)); B.rura([[cx, B0 + .2, cz + b * .55], [cx, B0 + 1.1, cz + b * .55]], .22, STAL, 8, (1, 0, 0))
    if rodzaj == 'd':
        # dok: soczewka wcięta w poszycie, porcelanowy brzeg, w środku oświetlony basen z pirsem
        a, b = 9.2, min(5.6, dz * .34); n = {2: 72, 1: 36, 0: 18}[det]; f = np.linspace(0, 2 * PI, n + 1); el = lambda k, y: np.column_stack([a * k * np.cos(f), np.full(n + 1, y), zs + (b + (k - 1) * a) * np.sin(f)]); pr = np.array([(x0, z0), (x1, z0), (x1, z1), (x0, z1)]); obr, _ = zaokr(pr, 3.0, 8); s = np.degrees(np.arctan2((obr[:, 1] - zs) / dz, obr[:, 0] / (x1 - x0)))
        kr = []
        for q in f:                                                                                              # brzeg tarczy w kierunku q
            u = np.array([np.cos(q) * a, np.sin(q) * b]); k = min((x1) / max(abs(u[0]), 1e-6), (dz / 2) / max(abs(u[1]), 1e-6)); kr.append((u[0] * k, zs + u[1] * k))
        kr = np.array(kr); Z = np.column_stack([kr[:, 0], np.full(n + 1, B0 + .42), kr[:, 1]]); D = Z.copy(); D[:, 1] = B0 - .05; W1 = el(1.16, B0 + .42); B.siec(np.stack([D, Z, W1]), GRANAT, np.stack([D[:, [0, 2]], Z[:, [0, 2]], W1[:, [0, 2]]]))
        B.siec(np.stack([el(1.16, B0 + .42), el(1.13, B0 + 1.0), el(1.05, B0 + 1.25), el(.99, B0 + 1.15), el(.965, B0 + .8)]), PORC); B.siec(np.stack([el(.965, B0 + .8), el(.96, B0 + .62)]), CIEPLA); B.siec(np.stack([el(.96, B0 + .62), el(.955, B0 - 1.9)]), TECH, None); [B.rura([[a * .94 * np.cos(q), B0 + .55, zs + (b - .06 * a) * np.sin(q)], [a * .94 * np.cos(q), B0 - 2.1, zs + (b - .06 * a) * np.sin(q)]], .10 if j % 3 else .17, MIEDZ if j % 3 else RURA, 8) for j, q in enumerate(np.linspace(0, 2 * PI, 48, endpoint=False)) if det]; B.siec(np.stack([el(.955, B0 - 1.9), el(.95, B0 - 2.0)]), LAMPA); dno = el(.95, B0 - 2.2); B.siec(np.stack([dno, dno * [0, 1, 0] + [0, 0, zs]]), POKLAD, np.stack([dno[:, [0, 2]], 0 * dno[:, [0, 2]] + [0, zs]]))
        for x in (-4.4, 0, 4.4): B.pudlo((x - .32, B0 - 2.2, zs - b * .72), (x + .32, B0 - .9, zs + b * .72), PORC_C); B.pudlo((x - .06, B0 - .9, zs - b * .70), (x + .06, B0 - .86, zs + b * .70), CICHA)
    return B


def koryto(det=2):
    """Wspólne dla każdego przęsła: dno koryt, dwie arterie i tor serwisowy pod odnogą."""
    B = Bufor(); X = np.array([-POL, POL]); Zs = [-20.5, -23.4, -43.1, -49.9, -69.6, -80.4, -100.1, -106.9, -141.2]
    for a, b, m in zip(Zs[:-1], Zs[1:], (GRAFIT, GRANAT, GRAFIT, GRANAT, GRAFIT, GRANAT, GRAFIT, GRANAT)): P = np.array([[(x, B0, a), (x, B0, b)] for x in X]); B.siec(P, m, P[..., [0, 2]])
    k = {2: 22, 1: 10, 0: 6}[det]; T = np.linspace(-POL, POL, 3)
    for zc in ARTERIE:
        for o, r in ((-2.0, .62), (0, .95), (2.0, .62)): B.rura(np.column_stack([T, np.full(3, B0 + .30 + r), np.full(3, zc + o)]), r, RURA, k)
        if det:
            for x in np.arange(-POL + ZEBRO / 12, POL, ZEBRO / 6):                                              # jarzma trzymają trzy rury naraz
                for o, r in ((-2.0, .62), (0, .95), (2.0, .62)): B.toczenie((x, B0 + .30 + r, zc + o), (1, 0, 0), [(r * 1.0, -.22), (r * 1.13, -.16), (r * 1.13, .16), (r * 1.0, .22)], [ZLOTO, STAL, ZLOTO], k)
                B.pudlo((x - .20, B0, zc - 3.0), (x + .20, B0 + .5, zc + 3.0), PORC_C)
    for z in (-72.2, -77.8): P = np.array([[(x, B0 + .02, z - .06), (x, B0 + .02, z + .06)] for x in X]); B.siec(P, CICHA)
    return B


# ── Żebro ──
PRZ_ZEBRA = [((-1, 0), PORC), ((-.74, .13), PORC), ((-.46, .66), PORC), ((-.33, .95), PORC), ((-.13, 1.0), ZLOTO), ((-.10, .97), CICHA), ((.10, .97), ZLOTO), ((.13, 1.0), PORC), ((.33, .95), PORC), ((.46, .66), PORC), ((.74, .13), PORC), ((1, 0), GRAFIT)]


def _pasmo(B, C, N, w, h, n_nar, kol=None, konce=(None, None)):
    pts = np.array([p for p, _ in PRZ_ZEBRA], float); S, bok = zaokr(pts, [0, .10, .14, .08, .01, 0, 0, .01, .08, .14, .10, 0], n_nar); T = styczne(C); U = norm(np.cross(N, T)); V = norm(np.cross(T, U)); m = np.array([q for _, q in PRZ_ZEBRA]) if kol is None else np.asarray(kol)
    B.ksztalt(C, U, V, np.stack([S[None, :, 0] * (np.broadcast_to(w, len(C)) / 2)[:, None], S[None, :, 1] * np.broadcast_to(h, len(C))[:, None]], -1), m[bok], konce)


def zatoka(t):
    """Łuk pod port: t 0…1 od pleców (z −21) do dolnej krawędzi portu."""
    f = np.asarray(t) * PI / 2; return -21.0 + 15.9 * np.sin(f), B0 + 6.3 * (1 - np.cos(f))


def zebro(det=2, kolej=False):
    """Żebro w poprzek pleców. x = 0 na osi żebra. Od góry rozchodzi się w wachlarz pięciu palców, na których leży port; na dole zawija się na wargę ściany."""
    B = Bufor(); n = {2: 60, 1: 24, 0: 8}[det]; nn = {2: 4, 1: 2, 0: 1}[det]
    z = np.concatenate([np.linspace(-20.5, -140.8, n), [-143.5, -146.5, -149.2, -150.8]]); b = np.concatenate([np.full(n, B0), [4.85, 4.85, 4.05, 3.0]]); C = np.column_stack([0 * z, b, z]); N = np.repeat([[0, 1.0, 0]], len(z), 0); N[-3:] = norm([[0, 1, -.25], [0, 1, -.6], [0, 1, -1.0]])
    _pasmo(B, C, N, 3.7 - .9 * gladko(-143, -150, z), 1.7 - .9 * gladko(-142, -150, z), nn, konce=(PORC, PORC))
    # palce pod portem
    t = np.linspace(0, 1, {2: 22, 1: 10, 0: 5}[det]); zz, bb = zatoka(t); nor = np.column_stack([0 * t, np.cos(t * PI / 2), -np.sin(t * PI / 2)])
    for x1, w0, w1, h0, h1 in ((0, 3.4, 1.5, 1.6, .7), (-5.6, 1.7, 1.0, 1.1, .55), (5.6, 1.7, 1.0, 1.1, .55), (-11.6, 1.5, .9, .9, .5), (11.6, 1.5, .9, .9, .5)): x = np.sign(x1) * .7 * min(abs(x1), 1) + x1 * t ** 1.25; _pasmo(B, np.column_stack([x, bb, zz]), nor, w0 + (w1 - w0) * t, h0 + (h1 - h0) * t, nn)
    if kolej: _widly(B, det, nn)
    return B


def _widly(B, det, nn, zs=-75.0, os=None, siodlo=True):
    """Dwa rogi wyrastają z żebra jedną linią i biorą szynę odnogi między siebie."""
    n = {2: 56, 1: 26, 0: 12}[det]; os = os if os is not None else np.array([(27, 4.1, 3.4, 1.3), (17, 4.9, 3.4, 1.45), (9.6, 7.3, 3.0, 1.35), (5.4, 10.4, 2.35, 1.15), (3.4, 13.8, 1.75, .95), (2.62, 16.6, 1.35, .78), (2.55, 18.6, .95, .55), (2.95, 20.4, .25, .12)])
    for zn in (-1, 1):
        q = krzywa(os * [1, 1, 3, 3], n) / [1, 1, 3, 3]; C = np.column_stack([0 * q[:, 0], q[:, 1], zs + zn * q[:, 0]]); T = styczne(C); N = norm(np.cross([1.0, 0, 0], T)); N = np.where((N[:, 2] * zn < 0)[:, None], -N, N)
        w, h = q[:, 2] / 2, q[:, 3]; pr = [(-1, .10), (-.80, .62), (-.35, .96), (.35, .96), (.80, .62), (1, .10), (1, -.05), (.72, -.16), (.055, -.20), (-.055, -.20), (-.72, -.16), (-1, -.05)]; S = np.stack([np.stack([u * w, v * h], -1) for u, v in pr], 1)
        B.ksztalt(C, np.repeat([[1.0, 0, 0]], n, 0), N, S, [PORC_G, PORC_G, PORC_G, PORC_G, PORC_G, ZLOTO, PORC_C, PORC_C, CIEPLA, PORC_C, PORC_C, ZLOTO], (PORC, PORC))
    if not siodlo: return
    # siodło: łagodna litera U, na której leży kil szyny
    t = np.linspace(-1, 1, 21 if det else 7); sz = float(np.interp(16.0, os[:, 1], os[:, 0])) + .1; C = np.column_stack([0 * t, 15.15 + 1.0 * t ** 2, zs + sz * t]); T = styczne(C); S = np.stack([np.stack([u * (.55 + .30 * t ** 2), v * (.42 + .1 * t ** 2)], -1) for u, v in ((-1, -.4), (-.8, .5), (.8, .5), (1, -.4), (.6, -.9), (-.6, -.9))], 1); B.ksztalt(C, np.repeat([[1.0, 0, 0]], len(t), 0), norm(np.cross(T, [1.0, 0, 0])) * np.sign(norm(np.cross(T, [1.0, 0, 0]))[:, 1:2]), S, [PORC, PORC_C, PORC, ZLOTO, PORC, ZLOTO])


def podpora(det=2):
    """Wolno stojące rogi pod odcinkiem odnogi biegnącym w poprzek pleców."""
    B = Bufor(); _widly(B, det, 2, 0.0, np.array([(9.5, 3.9, 3.0, .9), (6.6, 4.8, 2.8, 1.2), (4.7, 7.6, 2.4, 1.2), (3.6, 11.0, 2.0, 1.05), (2.85, 14.2, 1.6, .9), (2.62, 16.6, 1.35, .78), (2.55, 18.6, .95, .55), (2.95, 20.4, .25, .12)])); return B


def wrota(det=2):
    """Klamra pod odnogą: zwykłe rogi trzymają szynę, a nad nimi pas klamry przeskakuje kolej okrągłym łukiem, tak samo jak po drugiej stronie przeskakuje ląd."""
    B = Bufor(); _widly(B, det, 2, 0.0); _widly(B, det, 2, 0.0, np.array([(37, 4.0, 4.0, 1.9), (28, 4.9, 4.1, 2.0), (20.5, 8.2, 3.9, 2.0), (15.6, 12.8, 3.5, 1.9), (12.9, 18.4, 3.1, 1.75), (9.9, 23.8, 2.7, 1.6), (5.4, 27.6, 2.4, 1.5), (0.0, 28.9, 2.3, 1.5), (-.35, 28.9, 2.3, 1.5)]), False); return B


def sklepienie(det=2):
    """Zatoka między żebrami: gładka granatowa muszla od pleców do portu i linia światła pod krawędzią."""
    B = Bufor(); t = np.linspace(0, 1, {2: 20, 1: 10, 0: 5}[det]); z, b = zatoka(t); P = np.array([np.column_stack([np.full(len(t), x), b, z]) for x in np.linspace(-POL, POL, 3)]); B.siec(P, GRANAT)
    for y0, y1, z0, z1, m in ((10.3, 10.62, -5.1, -5.1, PORC), (10.62, 10.70, -5.1, -4.9, PORC), (10.22, 10.32, -5.16, -5.16, CIEPLA), (10.70, 10.4, -4.9, -3.9, PORC)): B.siec(np.array([[(x, y0, z0), (x, y1, z1)] for x in (-POL, POL)]), m)
    return B
