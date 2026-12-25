# KULA LASEROWA MURU TERRA NOVY: następczyni „Orbisa” z Aquili (`supercapital_tn/kula.py`), ale z klinem zamiast okrągłego wylotu.
# Zero w środku kuli, lufa ku +Y, wszystkie wymiary w promieniach R. Kula obraca się i podnosi, jarzmo tylko obraca.
#   przód   granatowy klin z jedną pionową szczeliną światła (czoło na 1,25 R: stamtąd wychodzi wiązka)
#   boki    dziesięć długich płyt od klina do żeber, spięte mosiężnymi szwami, z pokrywami serwisowymi
#   tył     lamele chłodzenia do 1,10 R
# Trzy wielkości z jednego generatora; budżety trójkątów w `ROZMIARY`.
import numpy as np
from pomoc import *

WYLOT = 1.25
#            R    płyt na obwód, podział płyt, lameli
ROZMIARY = {'wielka': (450, 10, (5, 4), 11), 'srednia': (250, 10, (3, 4), 11), 'mala': (130, 10, (2, 1), 8), 'dzialko': (90, 8, (1, 1), 6)}
PRZOD, TYL = (.262, .372, 6.0), (.56, .865, 3.4)       # zarys otworu płyt przy klinie i przy żebrach: pół szerokości, pół wysokości, wykładnik


def punkt(th, fi, r=1.0):
    """θ — kąt od lufy (+Y), φ — wokół lufy: 0 w górze, + ku +X."""
    th, fi, r = np.broadcast_arrays(np.asarray(th, float), np.asarray(fi, float), np.asarray(r, float)); s = np.sin(th); return np.stack([r * s * np.sin(fi), r * np.cos(th), r * s * np.cos(fi)], -1)


def _brzeg(fi, q): a, c, n = q; return (np.abs(np.sin(fi) / a) ** n + np.abs(np.cos(fi) / c) ** n) ** (-1 / n)
def th_przod(fi): return np.arcsin(np.clip(_brzeg(fi, PRZOD), 0, 1))
def th_tyl(fi): return PI - np.arcsin(np.clip(_brzeg(fi, TYL), 0, 1))


def plat(b, f0, f1, t0, t1, r, r_dol, m, nt, nf, faza=.014, boki=True, m_faza=None):
    """Płyta pancerza na kuli: φ f0…f1, udział drogi klin–żebra t0…t1. Wierzch gładki, krawędzie ścięte, boki do dna szczeliny."""
    U, V = np.linspace(0, 1, nt + 1), np.linspace(0, 1, nf + 1)
    def siatka(d, rr):
        a = f0 + d + (f1 - f0 - 2 * d) * V; p, k = th_przod(a), th_tyl(a); th = p[None] + (k - p)[None] * (t0 + (t1 - t0) * U[:, None]); sr = (np.min(k) - np.max(p)); th = th + (d * (1 - 2 * U))[:, None] if sr > 0 else th
        return punkt(th, a[None], rr), th, a
    P, th, a = siatka(faza if boki else 0, r); N = punkt(th, a[None], 1.0); Q = lambda S: np.stack([S[:-1, 1:], S[:-1, :-1], S[1:, :-1], S[1:, 1:]], 2).reshape(-1, 4, 3)
    q, n = Q(P), Q(N); c = np.cross(q[0, 1] - q[0, 0], q[0, 2] - q[0, 0]); od = np.dot(c, q[0].mean(0)) < 0; o = [3, 2, 1, 0] if od else [0, 1, 2, 3]; b.kw(q[:, o], m, n[:, o])
    if not boki: return
    E, _, _ = siatka(0, r - faza * .8); D, _, _ = siatka(0, r_dol); obw = lambda S: np.concatenate([S[0, :-1], S[:-1, -1], S[-1, :0:-1], S[:0:-1, 0]])
    b.siec(np.stack([obw(D), obw(E), obw(P)][::1 if od else -1], 1), np.array([m, m if m_faza is None else m_faza] if od else [m if m_faza is None else m_faza, m])[None].repeat(2 * (nt + nf), 0), zwin_u=True)


def rysa(b, f0, f1, t0, t1, typ, nf, w=.0032, r=None):
    """Cienka rysa na płycie: podział na panele, który daje skalę z kilkuset metrów. typ 0 — w poprzek, 1 — wzdłuż, 2 — oba."""
    fm = (f0 + f1) / 2; T = lambda f, u: th_przod(f) + (th_tyl(f) - th_przod(f)) * u
    def pas_(C, N):
        P = np.stack([C - N * w, C + N * w], 1); q = np.cross(P[1, 0] - P[0, 0], P[0, 1] - P[0, 0]); b.siec(P if np.dot(q, C[0]) > 0 else P[::-1], SPOINA)
    if typ != 1: a = np.linspace(f0 + .023, f1 - .023, nf + 1); u = t0 + (t1 - t0) * .5; C = punkt(T(a, u), a, r or 1.0022)      # punkty na załamaniach płyty, więc rysa leży tuż na niej; pas_(C, punkt(T(a, u) + PI / 2, a, 1.0))
    if typ != 0: u = np.linspace(t0 + .02, t1 - .02, 4); C = punkt(T(fm, u), fm, r or (1.0025 if nf % 2 == 0 else 1.0025 * np.cos((f1 - f0) / nf / 2))); pas_(C, np.broadcast_to(A(np.cos(fm), 0, -np.sin(fm)), C.shape))


def szew(b, fi, r0, r1, szer, m, n, t0=0.0, t1=1.0, czapka=True):
    """Mosiężny szew wzdłuż krawędzi płyt: trapez wystający nad pancerz."""
    p, k = th_przod(fi), th_tyl(fi); th = p + (k - p) * np.linspace(t0, t1, n + 1); C = punkt(th, fi, 1.0); w = A(np.cos(fi), 0, -np.sin(fi)); h = szer / 2; kol = [C * r0 - w * h, C * r1 - w * h * .62, C * r1 + w * h * .62, C * r0 + w * h]; P = np.stack(kol, 1)
    q = np.cross(P[1, 1] - P[0, 1], P[0, 2] - P[0, 1]); P = P if np.dot(q, C[0]) > 0 else P[::-1]; b.siec(P, m)
    if czapka: [b.wielokat(e if np.dot(np.cross(e[1] - e[0], e[2] - e[1]), z) > 0 else e[::-1], m) for e, z in ((P[0], P[0].mean(0) - P[1].mean(0)), (P[-1], P[-1].mean(0) - P[-2].mean(0)))]


def ramka(b, q, r0, r1, szer, m, n, th_f, znak):
    """Obrzeże otworu płyt (przy klinie albo żebrach): listwa po kuli, `znak` +1 — szerokość ku tyłowi, −1 — ku przodowi."""
    fi = np.arange(n) * 2 * PI / n + PI / n; t = th_f(fi); w = znak * szer
    kol = [punkt(t, fi, r0), punkt(t, fi, r1), punkt(t + w, fi, r1), punkt(t + w, fi, r0)]; P = np.stack(kol if znak < 0 else kol[::-1], 1); c = np.cross(P[1, 1] - P[0, 1], P[0, 2] - P[0, 1]); P = P if np.dot(c, P[0, 1]) > 0 else P[::-1]; b.siec(P, m, zwin_u=True)


def pokrywa(b, th, fi, w, h, r, m=None, rama=None, gl=.012):
    """Pokrywa serwisowa leżąca na kuli: rama i płyta, w dół do pancerza."""
    m = PANCERZ_C if m is None else m; rama = MOSIADZ if rama is None else rama; o = punkt(th, fi, 1.0); e1 = punkt(th + PI / 2, fi, 1.0); e2 = np.cross(o, e1); d = np.hypot(w, h) / 2; dol = np.sqrt(max(0, r * r - d * d)) - .004
    def warstwa(sx, sy, f, rr): k = [(-sx + f, -sy), (sx - f, -sy), (sx, -sy + f), (sx, sy - f), (sx - f, sy), (-sx + f, sy), (-sx, sy - f), (-sx, -sy + f)]; return np.array([o * rr + e1 * u + e2 * v for u, v in k])
    f = min(w, h) * .14; s = [warstwa(w / 2, h / 2, f, dol), warstwa(w / 2, h / 2, f, r + gl), warstwa(w / 2 * .80, h / 2 * .80, f * .7, r + gl), warstwa(w / 2 * .80, h / 2 * .80, f * .7, r + gl * .35)]
    b.siec(np.stack(s, 1), np.array([rama, rama, rama])[None].repeat(8, 0), zwin_u=True); b.wielokat(s[-1], m)


def klin(b, det):
    """Klin: przekrój ze ściętymi rogami zwężany ku płaskiemu czołu, w czole szczelina światła."""
    def przekroj(y, w, h, f): return np.array([(x, y, z) for x, z in ((-w + f, -h), (w - f, -h), (w, -h + f), (w, h - f), (w - f, h), (-w + f, h), (-w, h - f), (-w, -h + f))])
    if det > 1: st = [(.72, .22, .30, .05), (.94, .234, .335, .055), (.965, .234, .335, .055), (.972, .222, .322, .052), (1.09, .212, .315, .056), (1.215, .163, .296, .050), (1.25, .146, .280, .046)]; ms = [KLIN, MOSIADZ, KLIN, KLIN, KLIN, KLIN_J]
    elif det == 1: st = [(.80, .22, .31, .05), (1.09, .212, .315, .056), (1.25, .150, .286, .046)]; ms = [KLIN, KLIN]
    else: P = np.stack([[(-w, y, -h), (w, y, -h), (w, y, h), (-w, y, h)] for y, w, h in ((.86, .21, .30), (1.25, .15, .285))], 1)[::-1]; b.siec(P, KLIN, zwin_u=True); b.wielokat(P[:, -1], KLIN); b.kw([[(.03, 1.254, -.25), (-.03, 1.254, -.25), (-.03, 1.254, .25), (.03, 1.254, .25)]], SZCZELINA); return
    P = np.stack([przekroj(*s) for s in st], 1)[::-1]; b.siec(P, np.array(ms)[None].repeat(8, 0), zwin_u=True); C = P[:, -1]; sw, sh = .030, .250
    # czoło: od zarysu do ramki szczeliny, potem ścięte ścianki w głąb i światło
    r = lambda a, c, y: np.array([(-a, y, -c), (a, y, -c), (a, y, -c), (a, y, c), (a, y, c), (-a, y, c), (-a, y, c), (-a, y, -c)]); ro = r(.074, .262, WYLOT); b.siec(np.stack([C, ro[::-1]], 1), KLIN, zwin_u=True); k4 = lambda a, c, y: np.array([(-a, y, -c), (a, y, -c), (a, y, c), (-a, y, c)])
    if det > 1: b.siec(np.stack([k4(.074, .262, WYLOT), k4(.066, .257, WYLOT + .010), k4(.050, .254, WYLOT + .010), k4(.036, .2505, WYLOT - .018), k4(sw, sh, WYLOT - .030)], 1)[::-1], np.array([MOSIADZ, MOSIADZ, SZCZELINA_C, SZCZELINA_C])[None].repeat(4, 0), zwin_u=True); y = WYLOT - .030
    else: b.siec(np.stack([k4(.074, .262, WYLOT), k4(sw, sh, WYLOT - .02)], 1)[::-1], SZCZELINA_C, zwin_u=True); y = WYLOT - .02
    b.kw([[(sw, y, -sh), (-sw, y, -sh), (-sw, y, sh), (sw, y, sh)]], SZCZELINA)
    if det < 2: return
    # policzki klina: płycina z żaluzją, wierzch i spód: pokrywa dojścia; trzy poprzeczki trzymają szczelinę
    for s in (1, -1):
        L = lambda u, z, h: A(s * (.2115 - .047 * max(0, u - 1.09) / .125 + (.010 * (1.09 - u) / .118 if u < 1.09 else 0) + h), u, z)
        for z0, z1 in ((-.205, -.035), (.035, .205)):
            q = [L(1.0, z0, .001), L(1.078, z0, .001), L(1.078, z1, .001), L(1.0, z1, .001)]; b.kw([q if s > 0 else q[::-1]], KLIN_J)
            for i in range(4): z = z0 + (z1 - z0) * (i + .5) / 4; q = [L(1.004, z - .014, .002), L(1.074, z - .014, .002), L(1.074, z + .004, .012), L(1.004, z + .004, .012)]; b.kw([q if s > 0 else q[::-1]], ZEBRO_C)
        q = [L(1.10, -.21, .001), L(1.20, -.20, .001), L(1.20, .20, .001), L(1.10, .21, .001)]; b.kw([q if s > 0 else q[::-1]], KLIN_J)
        b.prety(L(1.093, -.262, .002), L(1.093, .262, .002), .012, .012, MOSIADZ, gora=(0, 1, 0))
    for s in (1, -1): h = lambda u: s * (.322 - .007 * (u - .97) / .12 + .002); q = [(-.10, .985, h(.985)), (.10, .985, h(.985)), (.10, 1.07, h(1.07)), (-.10, 1.07, h(1.07))]; b.kw([q if s > 0 else q[::-1]], KLIN_J)


def zebra(b, det, n, duza=True):
    """Lamele chłodzenia w tylnym wycinku 125…235°: grube, gęste, zaokrąglone po bokach, na granatowym rdzeniu tuż pod nimi. Dwie mosiężne listwy spinają je
    wzdłuż, więc tył czyta się jako chłodnica, a nie jako otwarta paszcza."""
    kx = {2: 6, 1: 4, 0: 2}[det]; x = np.linspace(-.52, .52, kx + 1); r = .985 if det else 1.035
    a = np.linspace(121, 239, {2: 9, 1: 6, 0: 4}[det]) * G; X = np.linspace(-.548, .548, {2: 5, 1: 3, 0: 3}[det]); P = np.stack([np.stack([np.full(len(a), u), np.sqrt(r * r - u * u) * np.cos(a), np.sqrt(r * r - u * u) * np.sin(a)], -1) for u in X]); b.siec(P[::-1], KLIN_J if det else ZEBRO_D, True)
    if det == 0: return
    h = 55 * G / (n - 1) * 1.08                                                # lamela zajmuje nieco ponad połowę podziałki
    for i in range(n):
        s = (125 + 110 * i / (n - 1)) * G; t = A(0, -np.sin(s), np.cos(s)); u = A(0, np.cos(s), np.sin(s)); r1 = 1.10 - .1 * h * h - .060 * np.abs(x / .52) ** 3; w = np.sqrt(np.maximum(r1 ** 2 - x ** 2, 0)); d = np.sqrt((r - .004) ** 2 - x ** 2); X = np.column_stack([x, 0 * x, 0 * x])
        kol = [X + u * d[:, None] - t * h * 1.05, X + u * w[:, None] - t * h * .46, X + u * w[:, None] + t * h * .46, X + u * d[:, None] + t * h * 1.05]; P = np.stack(kol, 1); c = np.cross(P[1, 1] - P[0, 1], P[0, 2] - P[0, 1]); P = P if np.dot(c, u) > 0 else P[::-1]
        b.siec(P, np.array([ZEBRO_C, ZEBRO_J, ZEBRO_C])[None].repeat(kx, 0)); [b.wielokat(e if np.dot(np.cross(e[1] - e[0], e[2] - e[1]), z) > 0 else e[::-1], ZEBRO_C) for e, z in ((P[0], P[0].mean(0) * A(1, 0, 0)), (P[-1], P[-1].mean(0) * A(1, 0, 0)))]
    if det < 2 and not duza: return
    a = np.linspace(121.5, 238.5, 13 if duza else 9) * G if det > 1 else np.linspace(121.5, 238.5, 7) * G
    for x0 in (-.235, .235): q = lambda r_, dx: np.stack([np.full(len(a), x0 + dx), np.sqrt(r_ * r_ - x0 * x0) * np.cos(a), np.sqrt(r_ * r_ - x0 * x0) * np.sin(a)], -1); P = np.stack([q(1.0, -.028), q(1.099, -.018), q(1.099, .018), q(1.0, .028)] if det > 1 else [q(1.099, -.022), q(1.099, .022)], 1); c = np.cross(P[1, -2] - P[0, -2], P[0, -1] - P[0, -2]) if det < 2 else np.cross(P[1, 1] - P[0, 1], P[0, 2] - P[0, 1]); P = P if np.dot(c, P[0, 1]) > 0 else P[::-1]; b.siec(P, MOSIADZ)


def bryla(b, rozmiar, det):
    """Cała kula w promieniach R."""
    _, plyt, (dz_a, dz_b), lameli = ROZMIARY[rozmiar]; k = 2 * PI / plyt; dz = rozmiar == 'dzialko'; duza = rozmiar == 'wielka'
    if det == 0:
        n = 5 if dz else 10 if duza else 8; m = 3 if duza else 2
        if dz: b.toczenie((0, 0, 0), [(1e-4, -1.0), (.89, -.50), (.89, .50), (1e-4, 1.0)], PANCERZ_D, 5, 'g')
        if dz: y = 1.02; b.kw([[(.05, y, -.3), (-.05, y, -.3), (-.05, y, .3), (.05, y, .3)]], SZCZELINA); return
        for i in range(n): plat(b, i * 2 * PI / n, (i + 1) * 2 * PI / n, 0, 1, 1.0, 0, (PANCERZ, PANCERZ_J)[i % 2], m, 1, boki=False)
        zebra(b, 0, 0); klin(b, 0)
        if duza: [szew(b, i * k, .995, 1.012, .035, MOSIADZ, 3, czapka=False) for i in range(1, plyt, 2)]
        return
    gest = {'wielka': 1.0, 'srednia': .75, 'mala': .5, 'dzialko': .35}[rozmiar]; pelny = det > 1 and not dz      # działko: płyty bez szczelin, same szwy
    # dno szczelin
    if pelny:
        n = {'wielka': 20, 'srednia': 16, 'mala': 10}[rozmiar]; fi = np.arange(n + 1) * 2 * PI / n; u = np.linspace(-.02, 1.02, 7 if duza else 5); P = np.stack([punkt(th_przod(fi) + (th_tyl(fi) - th_przod(fi)) * q, fi, .955) for q in u], 0); b.siec(P, SPOINA, True)
    for i in range(plyt):
        f0, f1 = i * k, (i + 1) * k; d = .013 if pelny else 0; ile = (dz_a if i % 2 else dz_b) if pelny else 1; tony = (PANCERZ, PANCERZ, PANCERZ_J, PANCERZ_C)
        c = np.linspace(0, 1, ile + 1) + (np.array([0, *([.040 if i % 4 < 2 else -.045] * (ile - 1)), 0]) if ile > 1 else 0)
        for j in range(ile):
            nt = max(1, round({'wielka': 17, 'srednia': 10, 'mala': 5}[rozmiar] * (c[j + 1] - c[j]))) if pelny else (6 if duza else 5 if rozmiar == 'srednia' else 3 if rozmiar == 'mala' else 4 if det > 1 else 2); nf = (4 if duza else 3 if gest > .6 else 2) if pelny else (2 if duza or det > 1 and dz else 1)
            s = .006 if pelny else 0; plat(b, f0 + d, f1 - d, c[j] + (s if j else .012 if pelny else 0), c[j + 1] - (s if j < ile - 1 else .012 if pelny else 0), 1.0, .957, tony[(i * 3 + j * 5) % 4] if not dz else tony[2 * (i % 2)] if det > 1 else PANCERZ_C, nt, nf, faza=.010, boki=pelny)
            if det == 1 and not dz and rozmiar != 'mala':                      # poziom średni: szczeliny między płytami jako ciemne paski
                for u in (.27, .52, .76) if i % 2 else (.36, .66): rysa(b, f0, f1, u - .01, u + .01, 0, 2 if duza else 1, .010 if duza else .013, 1.005)
            if duza and pelny and (i + j) % 2 == 0: rysa(b, f0, f1, c[j], c[j + 1], j % 3, nf)
        if det > 1 or not dz and (duza or i % 2) or dz and i % 2: szew(b, f0, .957 if pelny else .99, 1.020 if det > 1 else 1.010, .040 if det > 1 else .034, MOSIADZ, {'wielka': 15, 'srednia': 9, 'mala': 4, 'dzialko': 4}[rozmiar] if det > 1 else (6 if duza else 4 if rozmiar == 'srednia' else 3 if not dz else 2), czapka=det > 1 and duza)
    n = {'wielka': 32, 'srednia': 20, 'mala': 11, 'dzialko': 8}[rozmiar] if det > 1 else (12 if duza else 8 if not dz else 5)
    ramka(b, PRZOD, .96, 1.026, .034, MOSIADZ, n, th_przod, -1); ramka(b, TYL, .94, 1.030, .036, MOSIADZ, n if det > 1 else (12 if duza else 8), th_tyl, 1) if det > 1 or duza else None
    klin(b, det if not dz or det < 2 else 1); zebra(b, det if not dz else det - 1, lameli if det > 1 or duza else max(4, lameli - 3), duza or rozmiar == 'srednia')
    if dz: return
    # pokrywy serwisowe na bocznych i górnych płytach
    for i in range(plyt):
        f = (i + .5) * k
        if i in (4, 5): continue                       # spód siedzi w studni
        for t, w, h in (((.60, .150, .115), (.27, .088, .070)) if i % 2 else ((.74, .110, .150), (.40, .075, .058))) if det > 1 else (((.62, .15, .12),) if duza and i % 2 else ()):
            if rozmiar == 'mala' and (t < .5 or i % 2 == 0): continue
            p, q = th_przod(f), th_tyl(f)
            if det > 1: pokrywa(b, p + (q - p) * t, f, w, h, 1.0)
            else: o = punkt(p + (q - p) * t, f, 1.004); e1 = punkt(p + (q - p) * t + PI / 2, f); e2 = np.cross(o, e1); b.kw([[o - e1 * w / 2 - e2 * h / 2, o + e1 * w / 2 - e2 * h / 2, o + e1 * w / 2 + e2 * h / 2, o - e1 * w / 2 + e2 * h / 2]], MOSIADZ)
    if det > 1 and rozmiar != 'mala':                  # lampki obsługi przy szwach, otwory chłodzenia i drabinka na grzbiet
        for i in (1, 3, 7, 9): f = i * k; p, q = th_przod(f), th_tyl(f); o = punkt(p + (q - p) * .90, f, 1.020); e1 = punkt(p + (q - p) * .90 + PI / 2, f); e2 = np.cross(o, e1); e2 /= np.linalg.norm(e2); s = .010; b.prety([o - e1 * .022], [o + e1 * .022], .020, .020, LAMPA, gora=o, konce=True)
        if duza:
            f = 2.5 * k
            for f in (2.5 * k, 7.5 * k):
                p, q = th_przod(f), th_tyl(f)
                for j in range(5): th = p + (q - p) * (.435 + .028 * j); o = punkt(th, f, 1.0); e2 = np.cross(o, punkt(th + PI / 2, f)); b.prety([o - e2 * .055], [o + e2 * .055], .010, .016, ZEBRO_C, gora=o)


def _w_metrach(robi, R):
    q = Bufor(); robi(q); b = Bufor()
    for P, N, M in zip(q.p, q.n, q.m): b.p.append(P * R); b.n.append(N); b.m.append(M)
    return b


def kula(rozmiar, det): return _w_metrach(lambda b: bryla(b, rozmiar, det), ROZMIARY[rozmiar][0])


# ── Jarzmo ──
def _jarzmo(b, rozmiar, det):
    """Pierścień obrotnicy równo z podłogą korony i dwa policzki z łożyskami osi. Przód i tył zostają otwarte: tędy przechodzą klin i żebra."""
    R = ROZMIARY[rozmiar][0]; pod = -(280 / 450 if rozmiar == 'wielka' else 155 / 250); d = rozmiar == 'wielka'; n = (48 if d else 32) if det > 1 else (24 if d else 16); z = lambda q: pod + q
    if det == 0: return
    if det > 1: obrecz(b, [(.93, z(-.10)), (.93, z(.012)), (.945, z(.026)), (1.005, z(.026)), (1.02, z(.012)), (1.02, z(-.03))][::-1], [ZEBRO_C, MOSIADZ, KLIN_J, MOSIADZ, ZEBRO_C], n)
    if det > 1:
        t = np.arange(54 if d else 40) * 360 / (54 if d else 40); b.kw(np.concatenate([np.stack([np.column_stack([okrag(t + e * 1.5, r), np.full(len(t), h)]) for e, r, h in q], 1) for q in (((1, .985, z(.036)), (1, .950, z(.036)), (-1, .950, z(.036)), (-1, .985, z(.036)))[::-1], ((1, .985, z(.022)), (-1, .985, z(.022)), (-1, .985, z(.036)), (1, .985, z(.036))), ((-1, .950, z(.022)), (1, .950, z(.022)), (1, .950, z(.036)), (-1, .950, z(.036))))]), MOSIADZ)
    else: obrecz(b, [(1.02, z(-.03)), (1.02, z(.022)), (.93, z(.022)), (.93, z(-.08))], [ZEBRO_C, KLIN_J, ZEBRO_C], n)
    # podpora: trapez wygięty po walcu, u góry skrzynka łożyska osi; niska i wąska, żeby kula została kulą, a nie hełmem
    for s in (90, -90):
        dol, r0, r1 = z(.02), 1.030, 1.085; top = -.09; k = 4 if det > 1 else 2; f = .014
        for u0, u1, m in (((-33, -7), (-19, -7.5), PANCERZ), ((7, 33), (7.5, 19), PANCERZ)) if det > 1 else (((-33, 33), (-17, 17), PANCERZ),):      # dwie nogi, między nimi widać siłownik
            w = lambda r, q0, q1, zz, d=0: np.column_stack([okrag(np.linspace(q0 + d, q1 - d, k + 1) + s, r), np.full(k + 1, zz)]); P = [w(r0, *u0, dol), w(r1, *u0, dol), w(r1, *u1, top)]; b.siec(np.stack([P[1], P[2]], 1)[::-1], m); b.siec(np.stack([w(r0, *u1, top), w(r0, *u0, dol)], 1)[::-1], m)
            for e, z_ in ((0, 1), (-1, -1)): q = [w(r0, *u0, dol)[e], w(r1, *u0, dol)[e], w(r1, *u1, top)[e], w(r0, *u1, top)[e]]; b.kw([q if z_ < 0 else q[::-1]], MOSIADZ)
        a = 11.5; prof = [(r0, top - .02), (r1 + .012, top - .02), (r1 + .030, top + .01), (r1 + .030, .085), (r1 + .006, .115), (r0, .115)]; luk(b, s - a, s + a, prof, [KLIN, KLIN, PANCERZ_J, PANCERZ_J, PANCERZ_J], 4 if det > 1 else 2, konce=True)
        if det > 1:
            luk(b, s - a - .8, s + a + .8, [(r1, .020), (r1 + .040, .020), (r1 + .040, .036), (r1, .036)], MOSIADZ, 4, konce=True); luk(b, s - 5.5, s + 5.5, [(r1 + .02, -.070), (r1 + .044, -.070), (r1 + .044, -.012), (r1 + .02, -.012)], KLIN_J, 2, konce=True)
            a0, a1 = okrag(s, 1.052), okrag(s, 1.052); b.prety([(*a0, dol)], [(*a1, top)], .050, .034, KLIN, gora=(np.sin(s * G), np.cos(s * G), 0)); b.prety([(*okrag(s, 1.062), dol + .10)], [(*okrag(s, 1.062), top)], .030, .034, MOSIADZ, gora=(np.sin(s * G), np.cos(s * G), 0))
            for u in (-1, 1):
                pudlo_luk(b, s + u * 26 - 9, s + u * 26 + 9, 1.03, 1.108, dol - .01, dol + .055, KLIN_J, 3, 'z-'); pudlo_luk(b, s + u * 26 - 3.4, s + u * 26 + 3.4, 1.10, 1.113, dol + .018, dol + .034, LAMPA, 1); a0, a1 = okrag(s + u * 21.5, 1.090), okrag(s + u * 13.5, 1.090); b.prety([(*a0, dol + .075)], [(*a1, top - .05)], .012, .012, MOSIADZ, gora=(np.sin(s * G), np.cos(s * G), 0))


def jarzmo(rozmiar, det): return _w_metrach(lambda b: _jarzmo(b, rozmiar, det), ROZMIARY[rozmiar][0])


if __name__ == '__main__':
    for r in ROZMIARY: print(r, [kula(r, d).trojkaty() for d in (2, 1, 0)])
    for r in ('wielka', 'srednia'): print('jarzmo', r, [jarzmo(r, d).trojkaty() for d in (2, 1)])
