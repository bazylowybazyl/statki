# ŚCIANA DWORCA PALMA NOVA (pole 946 m): te same trzy kondygnacje torów i peronów co w `sciana.py`, ale lico jest jedną falą. Na każdej
# kondygnacji linia fali podnosi się nad dwiema wielkimi szybami w kształcie muszli i opada między nimi; wszystkie okapy wyżej idą za nią.
# Klucz kształtu: M(x) — wysokość fali 0…1, okap j leży na M + (1 − M)·τ_j. Na stykach pól M = 0 i pochodne są zerowe, więc odmiany się łączą.
import numpy as np
import sciana as S
from siatka import A, PI, Bufor
from barwy import *
from drobne import bufor, kula
from perla_bryly import fala, garb, gladki, los_plata, palma, platy, probki, sekcja, zebro
from wymiary import AR, L, OSIE, PER, W

P2 = L / 2
K = W.kondygnacje
BALKON = S.BALKON
# fale na kondygnację: (początek, koniec, wysokość grzbietu, pochylenie < 1 — grzbiet bliżej początku); odmiana 'loggia' to lustro
FALE = (((-456, 80, .85, .74), (100, 455, .52, 1.10)), ((-455, -92, .54, .90), (-72, 456, .87, 1.30)), ((-454, -196, .44, .92), (-178, 188, .86, .84), (206, 454, .52, 1.08)))
OKAPY = {2: 8, 1: 5, 0: 2}
GRUBOSC = .44                    # okap w pasie: reszta to szkło


def fale(i, lustro=False):
    f = FALE[i]; return tuple((-c, -a, h, 1 / k) for a, c, h, k in f[::-1]) if lustro else f


def grzbiet(x, f):
    """M(x): wysokość fali jako ułamek od galerii do stropu."""
    x = np.asarray(x, float); y = np.zeros_like(x)
    for a, c, h, k in f: s = np.clip((x - a) / (c - a), 0, 1); s = s ** k if k < 1 else 1 - (1 - s) ** (1 / k); y = np.maximum(y, h * np.sin(PI * s) ** 1.9)
    return y


def szczyt(q):
    a, c, _, k = q; s = .5 ** (1 / k) if k < 1 else 1 - .5 ** k; return a + s * (c - a)


class Pietro:
    """Kształt jednej kondygnacji: krzywe okapów i wysunięcia dla podanych x."""
    def __init__(s, i, lustro, ile):
        s.i, s.f, s.ile, k = i, fale(i, lustro), ile, K[i]; s.g, s.z0, s.z1 = k.slupy, k.z + BALKON + 11.0, k.strop; s.zb = k.z + BALKON + .5

    def m(s, x): return grzbiet(x, s.f)
    def tau(s, j): return j / (s.ile - 1 + GRUBOSC)
    def dol(s, j, x): m = s.m(x); return s.z0 + (s.z1 - s.z0) * (m + (1 - m) * s.tau(j)) + (0 if j in (0, s.ile) else (1 - m) * 3.4 * np.cos(4 * PI * x / L + j * PI))

    def grub(s, j, x): return (s.z1 - s.z0) * (1 - s.m(x)) * GRUBOSC / (s.ile - 1 + GRUBOSC)

    def wys(s, j, x):
        """Wysunięcie okapu przed lico: brzuch między muszlami, wąska brew nad nimi. Najwyżej 25 m, tor zewnętrzny zostaje odkryty."""
        m = np.clip(s.m(x) / .5, 0, 1); t = j / max(1, s.ile - 1); brzuch = 9 + 15.0 * (1 - t) ** .8 + 2.2 * np.cos(2 * PI * x / L * 2 + j * 1.0 * PI) * (j > 0)
        brew = 8.5 - 4.5 * t + 5.0 * (j == 0); return brzuch + (brew - brzuch) * m * m * (3 - 2 * m)

    def szklo(s, j, x): return s.g + 5 - .46 * s.wys(j, x)


def krawedz_galerii(x):
    """Wysunięcie galerii: przy schodach ruchomych prosto, a w środku każdej muszli i pod brzuchem fali wykusz jak talerz."""
    return 12.0 + 13.0 * (garb(x, -AR, 62) + garb(x, AR, 62)) + 9.0 * garb(x, 0, 58) + 9.0 * (garb(x, -P2, 58) + garb(x, P2, 58))


def wpol(x): return x[:-1] + np.diff(x) / 2


def okapy(b, p, xs, detal):
    """Białe warstwy jednej kondygnacji: spód z macicy perłowej, linia światła, wypukłe lico, taras z ogrodem albo basenem, szkło."""
    c = wpol(xs); pts, m, mk = [], [], []; pinch = 1 - np.clip(p.m(c) / .30, 0, 1)
    for j in range(p.ile):
        zl, h, o = p.dol(j, xs), p.grub(j, xs), p.wys(j, xs); g = p.g - o; zt = zl + h if j < p.ile - 1 else np.full(len(xs), p.z1); gw = p.g + 14 if j == 0 else p.szklo(j - 1, xs); gg = p.szklo(j, xs); par = np.minimum(1.15, .3 * h)
        q = j == 0
        if detal == 0:
            if q: pts += [(gw, zl), (g, zl + .10 * h), (g - .4, zl + .52 * h), (g + .5, zt), (gg, zt)]; m += [MACICA, LAMPA, MUSZLA, POSADZKA, SZKLO_M]
            else: pts += [(gw, zl), (g, zl + .12 * h), (g + .5, zt), (gg, zt)]; m += [MACICA, MUSZLA, np.where(pinch > .5, ZIELEN, POSADZKA), SZKLO_M]
            continue
        k = len(pts); s = np.minimum(1.0, h / 6)
        if q:                                                                  # brew fali: na licu ciągła, gruba linia światła
            ln = np.clip(.34 * h, 3.2, 4.6); a = zl + .20 * h; pts += [(gw, zl), (g + 1.8, zl), (g, a), (g + .9, a + .2), (g + .9, a + ln), (g, a + ln + .2), (g + .3, zt - .15 * h)]; m += [MACICA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MUSZLA, MUSZLA]; mk += [k + 6]
        elif j % 3 == 0 or detal > 1:                                          # zwykły okap; co trzeci ma ciepłą listwę pod krawędzią
            if j % 3 == 0: pts += [(gw, zl), (g + 2.6 * s, zl), (g + 1.2 * s, zl + 1.5 * s)]; m += [MACICA, LAMPA, MUSZLA]
            else: pts += [(gw, zl), (g + 1.4 * s, zl + .6 * s)]; m += [MACICA, MUSZLA]
            if j < 4 or detal < 2: pts += [(g, zl + .42 * h)]; m += [MUSZLA]; mk += [len(pts) - 1]
        else: pts += [(gw, zl), (g + 1.0 * s, zl)]; m += [MACICA, MUSZLA]
        # taras: baseny na brzuchu fali (turkusowy brzeg), obok ogrody
        bas = np.zeros(len(c), bool); zie = np.zeros(len(c), bool)
        if j < p.ile - 1:
            if j % 3 == 1: bas = (pinch > .55)
            elif j % 3 == 2: zie = (pinch > .30) & (np.floor(c / 41.0) % 3 != j % 2)
            else: zie = (pinch > .15) & (np.floor(c / 57.0 + j) % 3 == 0)
        else: zie = los_plata(c / 78.83 + .5, 7 * p.i + 3, .78)
        pts += [(g + .5 * s, zt + par), (g + 1.2 * s, zt)]; m += [np.where(bas, CYJAN, MOSIADZ), np.where(bas, WODA, np.where(zie, ZIELEN_J, POSADZKA))]
        if detal > 1 and j < 5: gs = g + 1.2 * s + (gg - g - 1.2 * s) * (.72 if bas.any() else .58); pts += [(gs, zt)]; m += [DREWNO if j % 3 == 1 else POSADZKA]
        if j < p.ile - 1:
            zn = p.dol(j + 1, xs); pts += [(gg, zt)]; m += [CIEPLE if detal > 1 and j < 5 else SZKLO_M]
            if detal > 1 and j < 5: pts += [(gg, zt + np.minimum(5.2, .36 * (zn - zt)))]; m += [SZKLO_M]
        else:
            gd = np.full(len(xs), K[p.i + 1].lico + 9.0 if p.i < 2 else W.gzyms.lico + 4.0)
            if detal > 1: a = g + 1.2 * s; pts += [(a + (gd - a) * platy(xs / 78.83 + .5, .70), zt)]; m += [POSADZKA]
            pts += [(gd, zt)]
    if len(m) == len(pts): m = m[:-1]
    sekcja(b, xs, pts, m, mk, ciagle=True)
    if detal > 1:                                                              # od środka hali ścianka od brwi do stropu; w szkle między okapami szprosy
        rz = np.unique(np.append(xs[::3], P2)); sekcja(b, rz, [(p.g + 14, p.z1), (p.g + 14, p.dol(0, rz) - .3)], [MACICA], ciagle=True)
        for j in (0, 1, 3, 5):
            x = np.arange(-P2 + 11.8, P2, 11.825 * 2); w = p.m(x) < .12; x = x[w]
            if len(x): zt = p.dol(j, x) + p.grub(j, x); zn = p.dol(j + 1, x); b.skrzynie(np.column_stack([x, p.szklo(j, x) - .5, zt]), np.column_stack([0 * x + 1.0, 0 * x + 1.0, zn - zt]), MUSZLA, 'z- z+ g+' if j < 2 else 'z- z+ g+ x- x+')


def muszla_szyb(b, p, q, detal):
    """Wielka szyba jednej fali: plisowane szkło jak muszla przegrzebka, białe żebra rozchodzą się wachlarzem spod galerii i grubieją ku brwi."""
    a, c, h, _ = q; x0, x1 = a + 14, c - 14; xc = szczyt(q); zz = p.zb - 34.0; n = {2: 15, 1: 7}[detal] if c - a > 420 else {2: 11, 1: 5}[detal]; g = p.g + 9
    xl = np.linspace(x0, x1, 400); zl = p.dol(0, xl); kat = np.unwrap(np.arctan2(zl - zz, xl - xc)); kk = np.linspace(kat[0], kat[-1], 2 * n + 1)
    X = np.interp(-kk, -kat, xl); Z = p.dol(0, X); t0 = (p.zb - zz) / np.maximum(Z - zz, 1.0); B = np.column_stack([xc + (X - xc) * t0, 0 * X + g, 0 * X + p.zb]); G = np.column_stack([X, 0 * X + g, Z])
    fald = np.where(np.arange(2 * n + 1) % 2, 1.0, 0.0); B[:, 1] -= 2.0 * fald; G[:, 1] -= 7.0 * fald
    f = np.array([0, .34, .68, 1.0]) if detal > 1 else np.array([0, 1.0]); P = B[:, None] * (1 - f[None, :, None]) + G[:, None] * f[None, :, None]; b.siec(P, GALERIA if detal > 1 else np.where(np.arange(2 * n) % 2, KAMIEN, KAMIEN_C)[:, None])
    if detal < 2: wstegi(b, p, q, g - 8.0)
    os = A(0, -1, 0); s = np.linspace(0, 1, 6 if detal > 1 else 3)
    for i in range(0, 2 * n + 1, 2):                                           # żebra w dolinach plis
        dl = np.linalg.norm(G[i] - B[i])
        if dl < 14: continue
        C = B[i] + (G[i] + A(0, 0, .5) - B[i]) * s[:, None]; D = 2.2 + (p.wys(0, X[i]) + 5.5) * s ** 2.4; zebro(b, C, 2.4 - .4 * s + 1.8 * s ** 4, D, os, MUSZLA)
    if detal > 1:
        for i in range(1, 2 * n, 2):                                           # mosiężne grzbiety plis
            if np.linalg.norm(G[i] - B[i]) > 14: zebro(b, np.stack([B[i], G[i]]), .8, .9, os, MOSIADZ)
        for u in (.34, .68):                                                   # łuki spinające
            R = B + (G - B) * u; w = np.linalg.norm(G - B, axis=1) > 40; R = R[w] - A(0, .5, 0); b.kw([[e + A(0, 0, -.7), d + A(0, 0, -.7), d + A(0, 0, .7), e + A(0, 0, .7)] for d, e in zip(R[:-1], R[1:])], MOSIADZ)
        for u, v, r in ((-.02, .74, 5.6), (.09, .55, 4.4), (-.13, .44, 4.8), (.19, .33, 3.6)):      # perły lamp wiszące w głębi muszli
            zl0 = float(p.dol(0, xc)); y = p.zb + v * (zl0 - p.zb); x = xc + u * (c - a) * .8; kula(b, x, g + 26 + 60 * abs(u), y, r * min(1, h / .7), LAMPA, 7, 4); b.prety(A(x, g + 26 + 60 * abs(u), y), A(x, g + 26 + 60 * abs(u), K[p.i].strop), .5, .5, MOSIADZ)
        # drzwi na galerię: rząd ram wysokości 3 m pod mosiężnym ślemieniem
        x = np.arange(x0 + 10, x1 - 6, 14.4); S.prof(b, [(g + .4, p.zb + 3.1), (g - 3.0, p.zb + 3.1), (g - 3.0, p.zb + 3.7), (g + .4, p.zb + 3.7)], MOSIADZ, x0, x1); b.skrzynie(np.column_stack([x, 0 * x + g - 1.6, 0 * x + p.zb]), (.5, 1.2, 3.1), MOSIADZ, 'z- z+ g+')


def wstegi(b, p, q, g):
    """Z daleka w muszli zostają tylko ciepłe pasy balkonów w głębi hali."""
    x = np.linspace(q[0] + 14, q[1] - 14, 120); zl = p.dol(0, x)
    for z in (p.zb + 2, p.zb + 62, p.zb + 124, p.zb + 186):
        w = x[zl > z + 14]
        if len(w) > 9: b.kw([[(w[0], g, z), (w[-1], g, z), (w[-1], g, z + 9), (w[0], g, z + 9)]], CIEPLE)


def galeria(b, p, xs, detal):
    """Galeria nad peronem: tablica odjazdów w tym samym miejscu co w wersji klasycznej, nad nią cienka falująca płyta."""
    g, zb = p.g, p.zb - .5; e = krawedz_galerii(xs)
    pts = [(g + 14, zb - 9), (g - 6, zb - 9), (g - 10, zb - 8), (g - 10, zb - 1), (g - e + 1.6, zb - .9), (g - e + .4, zb - .3), (g - e, zb + .5), (g - e + .2, zb + 1.6), (g - e + .8, zb + 1.6), (g - e + .8, zb + .5), (g - e + 6, zb + .5), (g + 14, zb + .5)]
    m = [MACICA, MUSZLA, TABLICA, MACICA, LAMPA, MUSZLA, MUSZLA, MOSIADZ, MUSZLA, DREWNO, POSADZKA]
    if detal < 2: pts = [pts[i] for i in (0, 2, 3, 5, 7, 11)]; m = [MACICA, TABLICA, MACICA, MUSZLA, POSADZKA]
    sekcja(b, xs, pts, m, ciagle=True)


@bufor
def _trabka(b, h, detal):
    """Słup jak pień palmy: rozchyla się pod galerią."""
    t = np.linspace(0, 1, 6 if detal > 1 else 3); b.toczenie((0, 0, 0), np.column_stack([2.1 - .5 * np.sin(PI * np.minimum(t * 1.4, 1)) + 4.6 * t ** 5, h * t]), MUSZLA, 8 if detal > 1 else 5)


def noga(b, x, i, detal):
    """Wielka noga pod brzuchem fali: wyrasta z peronu i rozchyla się jak kielich, na styku pól połowa."""
    k = K[i]; z, zb = k.z + PER, k.z + BALKON - 1.0; n, v = (10, 4) if detal > 1 else (6, 2); t = np.linspace(0, 1, v + 1); a0, a1 = (PI / 2, PI) if x > P2 - 1 else (0, PI / 2) if x < -P2 + 1 else (0, PI)
    f = np.linspace(a0, a1, n + 1)[::-1]; hw, dg = 15 + 27 * t ** 2.6, 6 + 8.5 * t ** 2.2; P = np.stack([np.stack([x + hw * np.cos(q), k.slupy + 4 - dg * np.sin(q), z + (zb - z) * t], -1) for q in f]); b.siec(P, MUSZLA, True); b.siec(np.stack([P[-1], P[0]]), MUSZLA)
    if detal > 1:
        F = f[2:-1:2] if a1 - a0 > 2 else f[2:-1:4]
        for q in F: C = np.column_stack([x + hw * np.cos(q), k.slupy + 4 - dg * np.sin(q), z + (zb - z) * t]); zebro(b, C, 1.0, 1.1, (np.cos(q), -np.sin(q), 0), MOSIADZ)


def pokladowe_lico(b, i, xs, detal):
    """Brzeg płyty kondygnacji: wypukły biały brzuch, nad cofniętą witryną; krawędź peronu i pas prowadzenia ruchu tam, gdzie w `sciana.poklad`."""
    k = K[i]; g, z, zs, h = k.lico, k.z, k.z - W.plyta, k.z + PER; o = 5.5 + 4.5 * np.cos(4 * PI * xs / L) * (-1) ** i; sz = SZKLO_M if i else GRAFIT
    if detal == 0: return sekcja(b, xs, [(g + 9, zs), (g + 9, zs + 13), (g - o, zs + 16), (g - 2.5, z), (g, h + 1.5), (g + 2.2, h)], [sz, LAMPA, MUSZLA, MUSZLA, MOSIADZ], ciagle=True)
    if i == 0: sekcja(b, xs, [(g + 60, zs), (g + 9, zs)], [MACICA], ciagle=True)
    pts = [(g + 9, zs), (g + 9, zs + 5), (g + 9, zs + 13), (g + 1.5 - .5 * o, zs + 14), (g + .4 - o, zs + 15.5), (g - o, zs + 22), (g - .7 * o - 1, z - 14), (g - 2.6, z - 3), (g - 2.6, z + .2), (g - 2.6, z + 1.2), (g - 2.5, h + 1.3), (g - 1.6, h + 1.7), (g + 1.6, h + 1.7), (g + 2.2, h + 1.4), (g + 2.2, h)]
    m = [CIEPLE if i else GRAFIT, sz, MACICA, LAMPA, MUSZLA, MUSZLA, MUSZLA, MUSZLA, CYJAN, MUSZLA, MOSIADZ, MOSIADZ, MOSIADZ, MUSZLA]; mk = (5, 6, 7)
    if detal < 2: q = (0, 2, 3, 4, 5, 7, 8, 9, 11, 13, 14); pts = [pts[a] for a in q]; m = [sz, MACICA, LAMPA, MUSZLA, MUSZLA, MUSZLA, CYJAN, MUSZLA, MOSIADZ, MUSZLA]; mk = (4,)
    sekcja(b, xs, pts, m, mk, ciagle=True)
    if detal > 1 and i: x = np.arange(-P2 + 11.8, P2, 23.65); b.skrzynie(np.column_stack([x, 0 * x + g + 8.2, 0 * x + zs]), (1.2, 1.6, 13), MUSZLA, 'z- z+ g+')


def wnetrze(b, i, detal, tyl=None, xs=None):
    """Hala za muszlami: strop z macicy z białymi liniami nad torami, z tyłu trzy balkony jeden nad drugim i ciepłe witryny."""
    k = K[i]; g, z, zs = k.slupy, k.z + PER, k.strop; t = S.tyl(i) if tyl is None else tyl; zb = k.z + BALKON; S.prof(b, [(t, zs), (g + 14, zs)], MACICA)
    if tyl is None:
        for q in ((g + 28, t - 40) if t - g > 120 else (g + 28,)): S.prof(b, [(q + 1.8, zs - .4), (q - 1.8, zs - .4)], BIALE)
    S.prof(b, [(t, z), (t, z + 9), (t - 3, z + 10), (t - 3, z + 13), (t, z + 14), (t, zb - 14)], [CIEPLE, MACICA, MUSZLA, MUSZLA, MUSZLA]); S.prof(b, [(t - .1, zb - 14), (t - .1, zb - 2)], TABLICA)
    for j, (d, zz) in enumerate(((9, zb), (13, zb + 62), (17, zb + 124), (21, zb + 186)) if detal > 1 else ((9, zb), (17, zb + 110))):
        zn = zb + 62 * (j + 1) if detal > 1 else zb + 110 * (j + 1); zn = min(zn, zs); S.prof(b, [(t, zz - 2), (t - d, zz - 1), (t - d, zz + 1.6), (t - d + .6, zz + 1.6), (t - d + .6, zz + .5), (t, zz + .5), (t, zz + 11), (t, zn - 2 if zn < zs else zs)], [MACICA, MUSZLA, MOSIADZ, MUSZLA, POSADZKA, CIEPLE, MUSZLA])
        if j: S.prof(b, [(t - d + 1.5, zz - 1.3), (t - d + .2, zz - 1.1)], LAMPA)
    if detal > 1:
        x = -P2 + AR / 4 + np.arange(8) * AR / 2; s = np.linspace(0, 1, 5); d = t - g - 14
        for u in x:                                                            # żebra stropu schodzą po tylnej ścianie jak ości muszli
            C = np.column_stack([0 * s + u, t - .1 - d * s ** 1.6, zs - 60 * (1 - s) ** 2.4 - .1]); zebro(b, C, 4.0, 6.0, _w_dol(C), MUSZLA)
            b.pudlo(u - 1.5, u + 1.5, t - 3.5, t, z, zs - 58, MUSZLA, 'z- z+ g+')


def _w_dol(C):
    """Kierunek w dół i do hali, prostopadły do krzywej leżącej w płaszczyźnie g–z."""
    t = np.gradient(C, axis=0); return np.stack([0 * t[:, 0], t[:, 2], -t[:, 1]], 1) * np.sign(t[:, 1:2] + 1e-9)


def pietro(b, i, lustro, detal, glebia=None):
    """Lico jednej kondygnacji bez torów: galeria, muszle, okapy."""
    p = Pietro(i, lustro, OKAPY[detal]); n = {2: 40 if lustro else 47, 1: 22, 0: 12}[detal]
    xs = probki(-P2, P2, lambda x: np.stack([p.dol(0, x), p.dol(p.ile // 2, x), 1.5 * krawedz_galerii(x)]), n); okapy(b, p, xs, detal)
    if detal == 0:
        g = p.g + 9; sekcja(b, xs, [(g, p.z0 - 11), (g, p.dol(0, xs))], [KAMIEN_C], ciagle=True); [wstegi(b, p, q, g - 1.5) for q in p.f]; S.prof(b, [(g + 5, K[i].z + PER), (g + 5, p.z0 - 20)], OKNO_C); S.prof(b, [(g, p.z0 - 20), (g - 21, p.z0 - 12), (g - 21, p.z0 - 9), (g, p.z0 - 10)], [TABLICA, MUSZLA, POSADZKA]); return p
    ga = probki(-P2, P2, krawedz_galerii, 44 if detal > 1 else 12); galeria(b, p, ga, detal)
    for q in p.f: muszla_szyb(b, p, q, detal)
    prz = [(u[1] + v[0]) / 2 for u, v in zip(p.f[:-1], p.f[1:])]
    for x in (-P2, *prz, P2): noga(b, x, i, detal)
    kol = [c + d for c in OSIE for d in (-70, -46, 46, 70) if min(abs(c + d - q) for q in prz) > 24]; h = BALKON - 9 - PER; b.wstaw(_trabka(h, detal), [(x, p.g + 1, K[i].z + PER) for x in kol])
    return p


COKOL_G = lambda z: np.interp(z, [-2564, -2524, -2474, -2420, -2370, -2330, -2300, -2276], [1146, 1156, 1170, 1180, 1184, 1184, 1179, 1168])      # grzbiety fałd
FALDA = lambda z: np.interp(z, [-2564, -2524, -2464, -2390, -2330, -2300, -2276], [2, 12, 26, 33, 31, 24, 14])                                    # głębokość fałd


def cokol(b, detal):
    """Spód ściany: osiem wklęsłych fałd jak w muszli, wyrastają z dna i niosą pierwszą płytę; w dnie fałd szczeliny szkła, w podstawie galeria obsługi."""
    zeb = 8 if detal else 4; n = {2: 48, 1: 32, 0: 4}[detal]; xs = np.linspace(-P2, P2, n + 1); z0, z1 = W.dno + 2, K[0].z - W.plyta; u = (xs + P2) / L * zeb; f = np.abs(np.sin(PI * u)) ** .85; w = 5.0 * (1 - f)
    if detal == 0: return sekcja(b, xs, [(1132, z0), (1138, -2612), (1150, -2606), (1150, -2560), (1172 + 26 * f, -2460), (1184 + 32 * f, -2370), (1168, z1)], [COKOL, MUSZLA, CIEPLE, MUSZLA, SZKLO_M, MUSZLA], ciagle=True)
    zz = np.array([-2554, -2526, -2498, -2466, -2430, -2394, -2356, -2326, -2300, z1] if detal > 1 else [-2554, -2480, -2390, -2320, z1])
    pts = [(1134 - w, z0), (1132 - w, -2614), (1130 - w, -2611), (1130 - w, -2606), (1131.4 - w, -2607.4), (1176, -2607.4), (1176, -2595), (1176, -2568), (1142 - w, -2566), (1139 - w, -2563), (1140 - w, -2554)] + [(COKOL_G(q) + FALDA(q) * f, q) for q in zz[1:]]
    sekcja(b, xs, pts, [COKOL, COKOL, MUSZLA, MOSIADZ, POSADZKA_C, CIEPLE, SZKLO_M, MACICA, LAMPA, MUSZLA] + [MUSZLA] * (len(zz) - 1), tuple(range(11, 10 + len(zz) - 1)), True); sekcja(b, xs, [(1130 - w - .15, -2610), (1130 - w - .15, -2608.6)], [CYJAN], ciagle=True)
    s = np.linspace(-2554, z1 + 1, 9 if detal > 1 else 4)
    for j in range(zeb + 1):                                                   # żebra na grzbietach fałd; na styku pól żebro mieści się w polu
        x = np.clip(-P2 + j * L / zeb, -P2 + 1.8, P2 - 1.8); C = np.column_stack([0 * s + x, COKOL_G(s) + .4, s]); zebro(b, C, 3.6, np.interp(s, [-2554, -2430, -2330, z1], [9, 9, 10, 14]), (0, -1, 0), MUSZLA)
    # w dnie każdej fałdy wysoka soczewka szkła, z piętrami jak w skrzelach muszli
    t = np.linspace(0, 1, 9 if detal > 1 else 5); zs = -2536 + 226 * t; hw = 23 * np.sin(PI * t) ** .75; u0 = L / zeb
    wz, wg, wf = zz, np.array([COKOL_G(q) for q in zz]), np.array([FALDA(q) for q in zz]); siatka = xs[:n // zeb + 1] + P2 - u0 / 2; fs = f[:n // zeb + 1]
    def lico(dx, q): return np.interp(q, wz, wg) + np.interp(q, wz, wf) * np.interp(dx, siatka, fs)
    for j in range(zeb):
        x = -P2 + (j + .5) * u0; v = np.linspace(-1, 1, 5 if detal > 1 else 3); G = np.stack([np.column_stack([x + hw * k, lico(hw * k, zs) - (.5 if detal > 1 else 5.0), zs]) for k in v]); fala(b, G, SZKLO_M, tuple(range(1, len(t) - 1)))
        if detal > 1:
            for k in (-1, 1): zebro(b, np.column_stack([x + hw * k, lico(hw * k, zs), zs]), 1.8, 2.6, (0, -1, 0), MOSIADZ)
            for q in np.arange(-2520, -2320, 17.0): h = 23 * np.sin(PI * (q + 2536) / 226) ** .75; g = lico(0, q); b.pudlo(x - h, x + h, g - 5, g + 3, q, q + 1.3, MUSZLA, 'g+ x- x+'); b.kw([[(x - h, g - .9, q - 3.0), (x + h, g - .9, q - 3.0), (x + h, g - .9, q - .1), (x - h, g - .9, q - .1)]], CIEPLE)
    if detal > 1: b.skrzynie([(np.clip(-P2 + j * L / 32, -P2 + 1, P2 - 1), 1154.5, -2607) for j in range(33)], (2.0, 43, 40), MUSZLA, 'z- z+ g+')


def korona_o(j, x):
    """Wysunięcie okapów korony ściany: rosną ku górze, więc korona załamuje się nad kanałem jak grzywa fali."""
    q = 2 * PI * np.asarray(x, float) / L; return (4.0 + 0 * q, 8 + 2.5 * np.cos(2 * q), 12.5 + 3.5 * np.cos(2 * q + PI), 19.5 + 4.5 * np.cos(2 * q))[j]


KORONA_Z = (-824.0, -792.0, -762.0, -731.0)


def korona(b, odmiana, detal):
    """Zwieńczenie: pas ekranu 148 m na całe pole albo taras z basenem pod palmowymi żebrami; wyżej grzywa z czterech okapów."""
    q = W.gzyms; g = q.lico; e0, e1, zk = q.ekran0, q.ekran1, q.z1; log = odmiana == 'loggia'; n = {2: 40, 1: 20, 0: 6}[detal]; xs = np.linspace(-P2, P2, n + 1); c = wpol(xs); brz = gladki(P2 - 70, P2 - 6, np.abs(xs))
    # dolny okap: pod ekranem wąska listwa, w loggii głęboki taras
    o = 7 + (17.0 * (1 - brz) if log else 0 * xs); zs = q.z0; pts = [(g + 60, zs), (g - o + 2.4, zs), (g - o + 1, zs + 1.6), (g - o, zs + 12), (g - o + .5, e0 + 1.1), (g - o + 1.3, e0)]; m = [MACICA, LAMPA, MUSZLA, MUSZLA, MOSIADZ]
    pl = np.abs(c) < P2 - 76; bas = log & pl & (np.floor((c + P2) / 78.8) % 3 != 1)
    if log: m[4] = np.where(bas, CYJAN, MOSIADZ); pts += [(g - o + 1.3 + 13 * (1 - brz), e0), (g + 40, e0)]; m += [np.where(bas, WODA, DREWNO), POSADZKA]
    else: pts += [(g + 3.2, e0)]; m += [np.where(np.floor(c / 39) % 3 == 0, ZIELEN_J, POSADZKA)]
    if detal == 0: pts, m = [pts[1], pts[3], *pts[4:]], [LAMPA, MUSZLA, *m[4:]]
    sekcja(b, xs, pts, m, (3,) if detal else (), ciagle=True)
    if not log:
        r = 3.2; S.prof(b, [(g, e0), (g + r, e0 + 3)], MOSIADZ); S.prof(b, [(g + r, e0 + 3), (g + r, e1 - 3)], TABLICA); S.prof(b, [(g + r, e1 - 3), (g, e1)], MOSIADZ)
    else: taras_loggii(b, g, e0, e1, xs, detal)
    # grzywa
    pts, m, mk = [], [], []; js = (0, 1, 2, 3) if detal else (0, 3); fz = lambda j, x: KORONA_Z[j] + (8.0 * np.cos(4 * PI * x / L + j * .5 * PI * 2) if j in (1, 2) else 0) if j < 4 else np.full_like(x, zk)
    for k, j in enumerate(js):
        zl = fz(j, xs); nast = fz(js[k + 1], xs) if k + 1 < len(js) else np.full(len(xs), zk + 14.0); go = g - korona_o(j, xs); zt = zl + .46 * (nast - zl) if j < 3 else np.full(len(xs), zk); gw = g if j == 0 else g + 6 - .5 * korona_o(js[k - 1], xs); gg = g + 6 - .5 * korona_o(j, xs); h = zt - zl; i0 = len(pts)
        if j == 3: a = zl + 8; pts += [(gw, zl), (go + 3.4, zl), (go + .6, zl + 3), (go, a), (go + .9, a + .2), (go + .9, a + 5), (go, a + 5.2), (go + .2, zk - 5), (go + .9, zk + 1.15), (go + 1.7, zk + 1.15), (go + 1.9, zk), (np.full(len(xs), float(g)), zk)]; m += [MACICA, LAMPA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MUSZLA, MUSZLA, MOSIADZ, MUSZLA, POSADZKA]; continue
        if detal: pts += [(gw, zl), (go + 2, zl), (go + .8, zl + 1.4), (go, zl + .5 * h), (go + .5, zt + 1.1), (go + 1.3, zt), (gg, zt)]; m += [MACICA, LAMPA, MUSZLA, MUSZLA, MOSIADZ, np.where(np.floor(c / 47 + j) % 3 > 0, ZIELEN_J, POSADZKA), SZKLO_M]; mk += [i0 + 3]
        else: pts += [(gw, zl), (go, zl + 2), (go, zt), (gg, zt)]; m += [LAMPA, MUSZLA, ZIELEN_J, SZKLO_M]
    if detal == 0: pts = [p for i, p in enumerate(pts) if i not in (5, 7, 10, 11, 12, 13)]; m = [LAMPA, MUSZLA, ZIELEN_J, SZKLO_M, MACICA, MUSZLA, LAMPA, MUSZLA, POSADZKA]
    sekcja(b, xs, pts, m, mk, ciagle=True)
    if detal > 1:                                                              # ciepła wstęga nad posadzką i szprosy w szkle grzywy
        for j in range(3):
            z0 = lambda x: fz(j, x) + .46 * (fz(j + 1, x) - fz(j, x)); gg = lambda x: g + 6 - .5 * korona_o(j, x); sekcja(b, xs, [(gg(xs) - .15, z0(xs) + .1), (gg(xs) - .15, z0(xs) + 3.6)], [CIEPLE], ciagle=True); x = np.arange(-P2 + 11.8, P2, 23.65); b.skrzynie(np.column_stack([x, gg(x) - .5, z0(x)]), np.column_stack([0 * x + 1.1, 0 * x + .8, fz(j + 1, x) - z0(x)]), MUSZLA, 'z- z+ g+ x- x+')


def taras_loggii(b, g, e0, e1, xs, detal):
    """Otwarta loggia zamiast ekranu: pięć palmowych pni niesie okap wachlarzami żeber, za nimi szkło z ciepłą salą i dwoma balkonami."""
    t = g + 40; S.prof(b, [(t, e0), (t, e0 + 9), (t, e0 + 40)], [CIEPLE, GALERIA if detal > 1 else SZKLO_M]); S.prof(b, [(t, e1), (g, e1)], MACICA)
    if detal > 1: S.prof(b, [(t + 14, e0 + 9), (t + 14, e1)], MACICA); S.prof(b, [(t + 14, e0 + 9), (t, e0 + 9)][::-1], POSADZKA)
    for zz in ((e0 + 40, e0 + 78, e0 + 114) if detal else (e0 + 60,)):
        dg = 12 if detal else 8; S.prof(b, [(t, zz - 3), (t - dg + 1.4, zz - 3), (t - dg, zz - 2), (t - dg, zz + 1.1), (t - dg + .8, zz + 1.1), (t - dg + .8, zz), (t, zz), (t, zz + 8), (t, min(zz + 35, e1))] if detal else [(t, zz - 3), (t - dg, zz), (t, zz), (t, e1)], [MACICA, LAMPA, MUSZLA, MOSIADZ, MUSZLA, POSADZKA, CIEPLE, SZKLO_M] if detal else [LAMPA, POSADZKA, CIEPLE])
    for s in (-1, 1):                                                          # płetwa zamykająca loggię na styku z sąsiednim polem
        x = s * (P2 - 3); b.pudlo(x - 3, x + 3, g - 6.5, t, e0, e1, MUSZLA, 'z- z+ g+')
    if not detal: return
    n = 5; a = L / n
    for i in range(n):
        x = -P2 + (i + .5) * a; h = e1 - e0; zp = e0 + h * .40; o = A(x, g + 4, zp); b.toczenie((x, g + 4, e0), [(4.6, 0), (3.2, 5), (2.6, h * .26), (3.6, h * .40)], MUSZLA, 10 if detal > 1 else 6)
        m = 11 if detal > 1 else 5; s = np.array([0, .42, .72, .91, 1.0] if detal > 1 else [0, .5, 1.0])
        for k in range(m):                                                     # liście: łuki od korony pnia do krawędzi okapu
            u = -1 + 2 * k / (m - 1); e = A(x + u * a * .47, g + 2 - 3 * (1 - u * u), e1 + .4); C = o + (e - o) * np.column_stack([s, s, 1 - (1 - s) ** (1.25 + .9 * abs(u))]); zebro(b, C, 2.6 - .8 * s, 2.0 + 3.5 * s, (0, -1, 0), MUSZLA, MOSIADZ if k % 4 == 0 and detal > 1 else None, tyl=detal > 1 and k % 2 == 0)
        if detal > 1: b.toczenie((x, g + 4, zp - 1.5), [(3.3, 0), (4.4, 1.2), (4.4, 3.2), (3.3, 4.4)], MOSIADZ, 10); [palma(b, x + d, g + 13 + 6 * (d > 0), e0, 12 + 2 * (d > 0), i) for d in (-52, -38, 40, 56)]


def poklad(b, i, detal):
    if detal: return S.poklad(b, i, detal=detal > 1, lico=False)
    k = K[i]; z = k.z; h = z + PER; g = k.lico
    for r, a, c in S.pasy_g(i): S.prof(b, [(a, h), (c, h)] if r != 'tor' else [(a, z + .5), (c, z + .5)], TOROWISKO if r == 'tor' else POSADZKA)
    S.prof(b, [(g + 16.6, z + .9), (g + 17.4, z + .9)], CYJAN)


def sciana(odmiana='ekran', detal=2):
    b = Bufor(); lustro = odmiana == 'loggia'; cokol(b, detal); S.dno(b, detal=detal); xs = np.linspace(-P2, P2, {2: 17, 1: 9, 0: 5}[detal])
    for i in range(3):
        poklad(b, i, detal); pokladowe_lico(b, i, xs, detal); pietro(b, i, lustro, detal)
        if detal > 1: wnetrze(b, i, detal)
        elif detal: t = S.tyl(i); z = K[i].z; S.prof(b, [(t, z + PER), (t, z + 12), (t, z + BALKON - 9)], [CIEPLE, MUSZLA]); S.prof(b, [(t, z + BALKON - 9), (K[i].slupy + 9, z + BALKON - 9)], MACICA)
    korona(b, odmiana, detal); return b


if __name__ == '__main__':
    import sprawdz
    for o in ('ekran', 'loggia'):
        for d in (2, 1, 0): sprawdz.raport(f'perla {o} {d}', sciana(o, d))
