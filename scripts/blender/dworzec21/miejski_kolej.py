# KOLEJKA ALEJOWA: wiadukt nad osią alei (moduł 236,5 m), łuki do hali dworca, rampa końcowa z portalem i pociąg.
#   wiadukt(detal, styl)          moduł wzdłuż x ∈ ±118,25, oś w g = 0, cztery filary; w grze stawia się go w g = −97
#   lacznik(strona, detal, styl)  łuk od hali (|x| = 168) do pierwszego modułu (|x| = 473), w układzie dworca; strona ±1
#   rampa_konca(detal, styl)      330 m w +x od końca modułu do portalu tunelu, oś w g = 0; profil toru: `rampa_z(x)`
#   kolejka(detal) → {'czlo', 'srodek'}   człony 30 m, nos w +x, z = 0 na główce szyny; `sklad_na_torze` ustawia pięć na łuku
import functools
import numpy as np
from siatka import A, PI, Bufor, _norm
from barwy import *
from drobne import kula
from miejski_czesci import drzewo, gwiazda, lico, lustro_wody, osmiokat, plycina, przemaluj, skrzynia_zieleni
from miejski_tory import ALEJA, GRUNT, KONIEC_LUKU, ROZSTAW, XH, os_pary, os_punkty, tory, wzdluz

MODUL = 236.5
FILARY = tuple(MODUL * (i / 4 - .375) for i in range(4))
FILARY_LUKU = (232.0, 288.0, 354.0, 473 - MODUL * .375, 473 - MODUL * .125)[:3] + (473 - MODUL * 3 / 8, 473 - MODUL / 8)
WEZG, KLUCZ = -15.4, -5.6                  # wezgłowie i klucz łuku pod pomostem; poniżej z = −20 jest tylko trzon filara
PERLA = {KAMIEN: MUSZLA, KAMIEN_J: MUSZLA, KAMIEN_C: MACICA, GRANAT: MACICA, COKOL: KAMIEN}
BRZEG = [(-2.6, -3.9), (2.6, -3.9), (4.2, -2.7), (6.1, -2.3), (6.4, -1.9), (6.4, -.6), (6.5, -.45), (6.5, .95), (6.1, .95), (6.1, -1.2), (-6.1, -1.2), (-6.1, .95), (-6.5, .95), (-6.5, -.45), (-6.4, -.6), (-6.4, -1.9), (-6.1, -2.3), (-4.2, -2.7)]
BRZEG_M = [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, GRANAT, MOSIADZ, KAMIEN_J, MOSIADZ, KAMIEN_J, TOROWISKO, KAMIEN_J, MOSIADZ, KAMIEN_J, MOSIADZ, GRANAT, KAMIEN_J, KAMIEN_J, KAMIEN_J]


def pomost(b, P, N, detal=2, z=0.0):
    """Skrzynka pomostu z balustradami, dwa tory i listwy światła wzdłuż osi P; z — wysokość albo tablica na punkt."""
    if detal == 0: return wzdluz(b, P, N, [(-6.4, -3.4), (6.4, -3.4), (6.5, .9), (-6.5, .9)], [KAMIEN_J, KAMIEN_J, TOROWISKO, KAMIEN_J], True, dz=z)
    wzdluz(b, P, N, BRZEG, BRZEG_M, True, dz=z); f = lambda p, m: wzdluz(b, P, N, p, m, dz=z)
    f([(-6.43, -1.35), (-6.43, -1.05)], CYJAN); f([(6.43, -1.05), (6.43, -1.35)], CYJAN)
    for t in (-ROZSTAW / 2, ROZSTAW / 2):
        f([(t - 1.3, -1.2), (t - 1.1, -.36), (t + 1.1, -.36), (t + 1.3, -1.2)], GRAFIT)
        if detal > 1:
            for d in (-.75, .75): f([(t + d - .1, -.36), (t + d - .1, 0), (t + d + .1, 0), (t + d + .1, -.36)], STAL)
        else: f([(t - .85, -.2), (t + .85, -.2)], STAL)
    if detal > 1: f([(-.35, -1.17), (.35, -1.17)], POSADZKA_C); f([(-6.08, .2), (-6.08, .5)][::-1], LAMPA); f([(6.08, .2), (6.08, .5)], LAMPA)


def przeslo(b, x0, x1, detal=2, na=os_punkty, z=None, klucz=KLUCZ, wezg=WEZG):
    """Dwa ażurowe łuki pod pomostem między filarami: ściągi z mosiądzu, światło na podłuczu."""
    n = 14 if detal > 1 else 6; s = np.linspace(0, 1, n + 1); x = x0 + (x1 - x0) * s; P, N = na(x); zz = klucz + (wezg - klucz) * (2 * s - 1) ** 2; zg = 0 * x if z is None else z(x); h = .75 + .55 * (2 * s - 1) ** 2
    for d in (-4.7, 4.7):
        k = lambda e, v: np.column_stack([P + N * (d + e), v + zg]); r = np.stack([k(-.5, zz - h), k(-.5, zz + h), k(.5, zz + h), k(.5, zz - h)], 1); b.siec(r, KAMIEN_J, zwin_v=True)
        if detal > 1:
            j = np.arange(1, n) if n % 2 else np.array([i for i in range(1, n) if abs(s[i] - .5) > .08]); b.prety(k(0, zz + h)[j], k(0, 0 * zz - 2.8)[j], .34, .42, MOSIADZ, gora=(0, 1, 0)); b.siec(np.stack([k(.16, zz - h - .04), k(-.16, zz - h - .04)], 1), LAMPA)


def filar(b, x, gf, gp, kat=0.0, detal=2, zp=0.0):
    """Filar w (x, gf): trzon w pasie ±2,5 m, od −19,4 kielich do pary łuków, wyżej ścianka z emalią i latarnie. gp — oś pomostu nad filarem."""
    q = Bufor(); o = (gf - gp) / np.cos(kat); dol = GRUNT; st = 2.4 if abs(kat) < .01 or abs(x) < 300 else 2.05          # skręcona stopa też mieści się w pasie
    L = lambda e, f, c, g: [(u, v + g) for u, v in osmiokat(e, c, f)]; gora = zp - 3.0; w = min(WEZG + zp, -4.5 + zp)
    if detal == 0: q.slup([(L(1.9, 1.9, .5, o), dol), (L(1.7, 1.7, .5, o), -19.4), (L(1.7, 5.2, .5, 0), w)], KAMIEN, dol=False, gora=False); q.slup([(L(1.5, 5.0, .4, 0), w), (L(1.5, 5.0, .4, 0), gora)], KAMIEN_J, dol=False, gora=False)
    else:
        q.slup([(L(st, st, .7, o), dol), (L(st, st, .7, o), dol + 2.6), (L(st * .85, st * .85, .6, o), dol + 3.2), (L(1.55, 1.55, .5, o), -21.0), (L(1.9, 1.9, .5, o), -20.4), (L(1.9, 1.9, .5, o), -19.6)], [COKOL, KAMIEN_J, KAMIEN, MOSIADZ, KAMIEN_J], dol=False, gora=False)
        u = np.linspace(0, 1, 5 if detal > 1 else 3); q.slup([(L(1.7 + .3 * v, 1.8 + 3.9 * v ** 1.7, .5, o * (1 - v) ** 1.4), -19.6 + (w + 19.6) * v) for v in u], KAMIEN_J, dol=False, gora=False, gladko=False)
        q.slup([(L(2.3, 6.0, .5, 0), w), (L(2.3, 6.0, .5, 0), w + .8), (L(1.7, 5.5, .4, 0), w + 1.0), (L(1.7, 5.5, .4, 0), gora)], [KAMIEN_J, KAMIEN_J, KAMIEN], dol=False, gora=False)
        for s in (0, 1): r = Bufor(); plycina(r, -.95, .95, -5.5, w + 1.8, gora - 1.2, 2 if detal > 1 else 1, .5, rama=detal > 1); q.wstaw(r, [(0, 0, 0, s * PI)])
        if detal > 1:
            for s in (-1, 1):                                                  # pionowe światło na trzonie i latarnia nad balustradą
                q.pudlo(-.18, .18, *sorted((o + s * 1.7, o + s * 1.95)), -29, -22.4, LAMPA, 'z- z+'); q.pudlo(-.6, .6, *sorted((s * 5.95, s * 6.55)), zp - 1.2, zp + 1.7, KAMIEN_J, 'z-'); q.toczenie((0, s * 6.25, zp + 1.7), [(.22, 0), (.13, .5), (.10, 3.0)], MOSIADZ, 6); kula(q, 0, s * 6.25, zp + 5.1, .55, LAMPA, 8, 5); q.toczenie((0, s * 6.25, zp + 5.55), [(.34, 0), (.10, .35), (.03, .9)], MOSIADZ, 6)
    b.wstaw(q, [(x, gp, 0, kat)])


def _styl(b, styl): return przemaluj(b, PERLA) if styl == 'perla' else b


@functools.lru_cache(None)
def wiadukt(detal=2, styl='tn'):
    b = Bufor(); h = MODUL / 2; f = lambda x: (np.column_stack([x, 0 * x]), np.column_stack([0 * x, 0 * x + 1])); pomost(b, *f(np.array([-h, h])), detal)
    for x in FILARY: filar(b, x, 0, 0, 0, detal)
    if detal:
        k = [-h, *FILARY, h]
        for a, c in zip(FILARY[:-1], FILARY[1:]): przeslo(b, a + 1.7, c - 1.7, detal, f)
        for s in (-1, 1): polowa(b, s, f, detal)
    return _styl(b, styl)


def polowa(b, s, f, detal, z=None):
    """Pół przęsła na końcu modułu: sąsiedni moduł dokłada drugą połowę i łuk zamyka się na styku."""
    q = Bufor(); przeslo(q, FILARY[-1] + 1.7, MODUL / 2 * 2 - FILARY[-1] - 1.7, detal, f, z); h = MODUL / 2
    for P, N, M in zip(q.p, q.n, q.m):
        w = P[..., 0].min(1) < h - 1e-6; P, N, M = P[w].copy(), N[w].copy(), M[w]; P[..., 0] = np.minimum(P[..., 0], h); b.p.append(P); b.n.append(N); b.m.append(M)
        if s < 0: r = Bufor(); r.p, r.n, r.m = [b.p.pop()], [b.n.pop()], [b.m.pop()]; r.odbij_x(); b.p += r.p; b.n += r.n; b.m += r.m


def na_osi(strona):
    def f(x):
        x = np.asarray(x, float); e = .5; g = os_pary(x); t = _norm(np.column_stack([np.full(len(x), 2 * e), os_pary(x + e) - os_pary(x - e)])); return np.column_stack([x, g]), np.column_stack([-t[:, 1], t[:, 0]])
    return f


@functools.lru_cache(None)
def lacznik(strona=1, detal=2, styl='tn'):
    """Łuk z alei do hali. Filary: na alei tylko w jej osi, dalej już na działce dworca."""
    b = Bufor(); a, c = sorted((strona * XH, strona * KONIEC_LUKU)); P, N = os_punkty(a, c, 10 if detal > 1 else 16)
    if detal == 0: P, N = os_punkty(a, c, 40); w = np.unique(np.append(np.arange(0, len(P), 3), len(P) - 1)); P, N = P[w], N[w]
    pomost(b, P, N, detal); f = na_osi(strona); xs = [strona * x for x in FILARY_LUKU]
    for x in xs:
        p, n = f(np.array([x])); g = p[0, 1]; gf = ALEJA if abs(x) > 300 else max(g, -67.4); filar(b, x, gf, g, float(np.arctan2(-n[0, 0], n[0, 1])), detal)
    if detal:
        k = sorted(xs); par = list(zip(k[:-1], k[1:]))
        for x0, x1 in par: przeslo(b, x0 + 1.7, x1 - 1.7, detal, f)
        q = strona * (XH + (43.0 if strona > 0 else 1.5)); x0, x1 = sorted((q, strona * (FILARY_LUKU[0] - 1.7))); przeslo(b, x0, x1, detal, f, klucz=-5.2, wezg=-8.0 if strona > 0 else WEZG)
        r = Bufor(); polowa(r, 1, lambda x: (np.column_stack([x, 0 * x]), np.column_stack([0 * x, 0 * x + 1])), detal); r2 = r if strona > 0 else r.lustro(); b.wstaw(r2, [(strona * (KONIEC_LUKU - MODUL / 2), ALEJA, 0)])
    return _styl(b, styl)


# ── rampa ──
PORTAL, SPAD = 286.0, .1255
def rampa_z(x): x = np.asarray(x, float); return np.where(x < 60, -SPAD * x ** 2 / 120, -SPAD * (x - 30))


@functools.lru_cache(None)
def rampa_konca(detal=2, styl='tn'):
    """Zejście kolejki pod aleję: łuki, potem mur z niszami, na końcu portal z zegarem i ogrodem na dachu."""
    b = Bufor(); n = 24 if detal > 1 else 10 if detal else 4; f = lambda x: (np.column_stack([x, 0 * x]), np.column_stack([0 * x, 0 * x + 1])); x = np.unique(np.append(np.linspace(0, PORTAL + 26, n + 1), [0, 60])); pomost(b, *f(x), detal, rampa_z(x)); XM = 150.0
    k = [MODUL / 8, MODUL * 3 / 8, 138.0]
    for u in k: filar(b, u, 0, 0, 0, detal, float(rampa_z(u)))
    if detal:
        r = Bufor(); polowa(r, -1, f, detal); r2 = Bufor(); r2.wstaw(r, [(MODUL / 2, 0, 0)]); b.p += r2.p; b.n += r2.n; b.m += r2.m
        for u, v in zip(k[:-1], k[1:]): d = v - u - 3.4; przeslo(b, u + 1.7, v - 1.7, detal, f, rampa_z, -5.4, -5.4 - 9.6 * (d / 56) ** 2 if v < 130 else -8.6)
    q = np.linspace(XM, PORTAL, 10 if detal > 1 else 5 if detal else 2); zd = rampa_z(q) - 2.6                                  # mur oporowy
    for s in (-1, 1):
        l, h = np.column_stack([q, 0 * q + s * 5.6, 0 * q + GRUNT]), np.column_stack([q, 0 * q + s * 5.6, np.maximum(zd, GRUNT + .2)]); b.siec(np.stack([l, h] if s < 0 else [h, l], 1), KAMIEN)
        if detal:
            for i in range(len(q) - 1):
                m, z1 = (q[i] + q[i + 1]) / 2, float(rampa_z(q[i + 1])) - 3.4; w = (q[1] - q[0]) * .34; r = min(w, (z1 - GRUNT) * .5)
                if z1 - GRUNT < 3.4: continue
                t = np.linspace(0, PI, 9); zs = z1 - r; o = Bufor(); o.wielokat([(m * (1 if s < 0 else -1) + a, -5.72, v) for a, v in [(-w, GRUNT + .4), (w, GRUNT + .4), *[(w * np.cos(e), zs + r * np.sin(e)) for e in t]]], CIEPLE if i % 3 == 0 else GRANAT)
                o.archiwolta(m * (1 if s < 0 else -1), w, zs, r, -5.6, KAMIEN_J, .7, .5, 8, dol=GRUNT); o.pudlo(q[i] * (1 if s < 0 else -1) - .7, q[i] * (1 if s < 0 else -1) + .7, -6.3, -5.6, GRUNT, float(rampa_z(q[i])) - 2.5, KAMIEN_J, 'z- g+'); b.wstaw(o, [(0, 0, 0, 0 if s < 0 else PI)])
    b.kw([[(XM, 5.6, GRUNT), (XM, -5.6, GRUNT), (XM, -5.6, float(zd[0])), (XM, 5.6, float(zd[0]))]], KAMIEN); portal(b, detal); return _styl(b, styl)


def portal(b, detal=2):
    """Portal: łuk z emalii i mosiądzu licem ku nadjeżdżającym, w środku ciemny tunel ze światłami, dach opada ogrodem do alei."""
    x0, x1, w, zs, zt = PORTAL, 330.0, 5.7, GRUNT + 5.2, GRUNT + 14.6; q = Bufor(); n = 14 if detal > 1 else 6
    q.sciana_z_lukami(-7, 7, GRUNT, zt, 0, 6, [(0, w, zs, w)], KAMIEN, KAMIEN_J, n=n)
    if detal:
        for r0, sz, wy, m in ((0, .7, 1.0, KAMIEN_J), (.7, .7, .7, GRANAT)): q.archiwolta(0, w + r0, zs, w + r0, 0, m, sz * .9, wy, n, dol=GRUNT)
        q.archiwolta(0, w - .3, zs, w - .3, 1, LAMPA, .25, .3, n, dol=GRUNT); q.pudlo(-7, 7, -1.2, .3, zt - 1.6, zt + .3, KAMIEN_J, 'g+'); q.pudlo(-1.4, 1.4, -1.5, 0, zs + w - .5, zt + 2.2, KAMIEN_J, 'g+', faza=.2)
        q.toczenie((0, -1.5, zt + 3.4), [(0, -1.4), (2.3, -1.4), (2.6, -1.1), (2.6, .3), (2.2, .6), (2.0, .5)], [KAMIEN_J, KAMIEN_J, MOSIADZ, MOSIADZ, MOSIADZ_C], 16, 'g'); k = np.arange(16) * PI / 8; q.wielokat(np.column_stack([2.1 * np.cos(k), 0 * k - 2.0, zt + 3.4 + 2.1 * np.sin(k)]), TARCZA)
        for s in (-1, 1): q.pudlo(s * 6.2 - .8, s * 6.2 + .8, -1.6, .4, GRUNT, zt + 1.6, KAMIEN_J, 'z-', faza=.25); q.pudlo(s * 6.2 - .22, s * 6.2 + .22, -1.75, -1.6, GRUNT + 3, zt - 2, LAMPA, 'g+'); kula(q, s * 6.2, -.6, zt + 2.5, .8, LAMPA, 8, 4)
    t = np.linspace(0, PI, n + 1); a = np.concatenate([[(-w, GRUNT)], np.column_stack([-w * np.cos(t), zs + w * np.sin(t)]), [(w, GRUNT)]]); g = lambda d: np.column_stack([a[:, 0], 0 * a[:, 0] + d, a[:, 1]]); q.siec(np.stack([g(30.0), g(6.0)], 1), GRAFIT)
    if detal > 1:
        for d in (10, 16, 22, 28): q.siec(np.stack([g(d + .5) * A(.985, 1, 1), g(d) * A(.985, 1, 1)], 1), BIALE if d % 3 else LAMPA)
    q.kw([[(-w, 30, GRUNT), (w, 30, GRUNT), (w, 30, zs + w), (-w, 30, zs + w)]], TOROWISKO); b.wstaw(q, [(x0, 0, 0, -PI / 2)])
    # nasyp za portalem: boki z kamienia, dach schodzi tarasami zieleni
    h = [(x0, zt), (x0 + 14, zt), (x0 + 14, zt - 4), (x0 + 26, zt - 4), (x0 + 26, zt - 8), (x0 + 36, zt - 8), (x0 + 36, zt - 12), (x1, zt - 12), (x1, GRUNT)]; u = np.array(h)
    b.siec(np.stack([np.column_stack([u[:, 0], 0 * u[:, 0] + d, u[:, 1]]) for d in (-7, 7)], 1), [[ZIELEN_J if i % 2 == 0 and i < 8 else KAMIEN_J] for i in range(len(u) - 1)])
    for i in range(0, 8, 2):
        for s in (-1, 1): p = [(h[i][0], s * 7, GRUNT), (h[i + 1][0], s * 7, GRUNT), (h[i + 1][0], s * 7, h[i][1]), (h[i][0], s * 7, h[i][1])]; b.kw([p if s < 0 else p[::-1]], KAMIEN)
        if detal:
            z = h[i][1]
            for s in (-1, 1): b.pudlo(h[i][0], h[i + 1][0], *sorted((s * 7.0, s * 6.5)), z - .3, z + .7, KAMIEN_J, 'z-')
            if detal > 1 and i < 6: b.wstaw(drzewo(i // 2), [(h[i][0] + d, g, z, d, 5.5) for d, g in ((4, -3), (9, 3))])


# ── pociąg ──
SZ, WY, CZLON = 2.1, 5.4, 30.0
PRZEKROJ = [(.34, .045, GRAFIT), (.74, .045, GRAFIT), (.80, .115, GRAFIT), (.915, .150, CYJAN), (.935, .168, GRAFIT), (.975, .195, BIEL), (1.0, .262, GRANAT), (1.0, .318, MOSIADZ), (1.0, .332, BIEL), (1.0, .368, SZYBA_P), (1.0, .388, CIEPLE), (.988, .600, SZYBA_P),
            (.984, .620, BIEL), (.962, .690, SZYBA_P), (.945, .715, CIEPLE), (.850, .815, SZYBA_P), (.820, .838, BIEL), (.640, .915, STAL), (.360, .958, STAL), (.0, .965, STAL)]
NOS = 8.5


def pierscien(sg=1.0, sz=1.0, dz=0.0):
    a = np.array([(p[0], p[1]) for p in PRZEKROJ]); g = np.concatenate([a[:, 0], -a[-2::-1, 0]]) * SZ * sg; z = np.concatenate([a[:, 1], a[-2::-1, 1]]) * WY * sz + dz; return np.column_stack([g, z])


def barwy_k(): m = [q[2] for q in PRZEKROJ[:-1]]; return np.array(m + m[::-1])


def powloka(b, x, R, m, gladko=True):
    P = np.stack([np.column_stack([np.full(len(r), u), r]) for u, r in zip(x, R)]); b.siec(P[:, ::-1], np.broadcast_to(m, (len(x) - 1, P.shape[1] - 1))[:, ::-1], gladko)


def denko(b, x, r, s, m=GRAFIT): P = np.column_stack([np.full(len(r), x), r]); t = np.stack([np.broadcast_to(P.mean(0), P.shape), P, np.roll(P, -1, 0)], 1); b.tr(t if s > 0 else t[:, ::-1], m)


def wyposaz(b, x0, x1, drzwi, detal):
    for s in (-1, 1):
        o = 1 if s < 0 else -1; y = s * (SZ + .03); F = lambda a, c, z0, z1, m, e: b.kw([[(a, y + s * e, z0), (c, y + s * e, z0), (c, y + s * e, z1), (a, y + s * e, z1)][::o]], m)
        for x in drzwi: F(x - 1.0, x + 1.0, 1.02, 3.42, MOSIADZ, 0); F(x - .88, x - .04, 1.08, 3.34, BIEL, .02); F(x + .04, x + .88, 1.08, 3.34, BIEL, .02); F(x - .74, x - .16, 1.75, 3.15, CIEPLE, .035); F(x + .16, x + .74, 1.75, 3.15, CIEPLE, .035)
        if detal > 1:
            k = np.array([v for v in np.arange(x0 + 1.1, x1 - .4, 1.55) if min(abs(v - d) for d in drzwi) > 1.05]); g = lambda q: s * SZ * q; b.prety(np.column_stack([k, 0 * k + g(1.0), 0 * k + WY * .388]), np.column_stack([k, 0 * k + g(.990), 0 * k + WY * .600]), .16, .10, BIEL, gora=(0, 1, 0)); b.prety(np.column_stack([k, 0 * k + g(.95), 0 * k + WY * .715]), np.column_stack([k, 0 * k + g(.855), 0 * k + WY * .815]), .16, .10, BIEL, gora=(0, 1, 0))
    if detal > 1:
        x = np.linspace(x0 + 4, x1 - 4, 3); b.skrzynie(np.column_stack([x, 0 * x, 0 * x + WY * .95]), (4.6, 1.9, .36), STAL, 'z-'); b.skrzynie(np.column_stack([x, 0 * x, 0 * x + WY * .95 + .36]), (4.0, 1.4, .06), GRAFIT, 'z-')
        b.skrzynie([(q, s * 1.05, .02) for q in (x0 + 4.2, x1 - 4.2) for s in (-1, 1)], (3.4, .7, .5), GRAFIT, 'z-')


@functools.lru_cache(None)
def srodek(detal=2):
    b = Bufor(); l = CZLON / 2 - .45; r, r2 = pierscien(), pierscien(.93, .965, .1)
    if detal == 0: powloka(b, [-l, l], [r[[0, 5, 7, 9, 12, 17, 20, 25, 28, 30, 32, 37]]] * 2, [GRAFIT, GRANAT, BIEL, CIEPLE, BIEL, STAL, BIEL, CIEPLE, BIEL, GRANAT, GRAFIT], False); return b
    powloka(b, [-l, -l + .35, l - .35, l], [r2, r, r, r2], barwy_k()); denko(b, -l, r2, -1); denko(b, l, r2, 1); wyposaz(b, -l, l, (-9.6, 0.0, 9.6), detal)
    if detal > 1: q = pierscien(.82, .90, .2); powloka(b, [l - .05, l + .95], [q, q], GRAFIT)
    return b


@functools.lru_cache(None)
def czlo(detal=2):
    """Człon czołowy, nos w +x: opływowy klin z jedną szybą od burty do burty, pod nią granat i listwa świateł."""
    b = Bufor(); l = CZLON / 2; r, r2 = pierscien(), pierscien(.93, .965, .1); k = 9 if detal > 1 else 5 if detal else 3; u = np.sin(np.linspace(0, 1, k + 1) * PI / 2); x = np.concatenate([[-l + .45, -l + .8], l - NOS + NOS * u])
    R = [r2, r] + [pierscien(max(.05, 1 - q ** 3.0) ** .5, .30 + .70 * max(0, 1 - q ** 2.1) ** .75, WY * .02 * q) for q in u]; m = np.broadcast_to(barwy_k(), (len(x) - 1, 2 * (len(PRZEKROJ) - 1))).copy(); z = np.array([q[1] for q in PRZEKROJ[:-1]]); z = np.concatenate([z, z[::-1]])
    for i in range(2, len(x) - 1): q = (u[i - 2] + u[i - 1]) / 2; m[i] = np.where((z > .168) & (z < .9), np.where(z < .20, BIEL, np.where(z < .332, GRANAT if q < .9 else BIEL, np.where((z > (.60 if q < .35 else .366)) & (q > .12) & (q < .93), SZYBA_P, BIEL))), m[i])
    if detal == 0: w = [0, 5, 7, 9, 12, 17, 20, 25, 28, 30, 32, 37]; R = [v[w] for v in R]; m = np.broadcast_to([GRAFIT, GRANAT, BIEL, CIEPLE, BIEL, STAL, BIEL, CIEPLE, BIEL, GRANAT, GRAFIT], (len(x) - 1, 11)).copy(); m[3:, 3:8] = SZYBA_P
    powloka(b, x, R, m, detal > 0); denko(b, x[0], r2 if detal else R[0], -1); denko(b, x[-1], R[-1], 1, BIEL)
    if detal:
        for s in (-1, 1): b.pudlo(l - 1.75, l - .85, *sorted((s * .62, s * 1.22)), WY * .262, WY * .262 + .22, BIALE, 'z-')
        wyposaz(b, -l + .5, l - NOS - .4, (-9.6, 0.0), detal)
    return b


def kolejka(detal=2): return {'czlo': czlo(detal), 'srodek': srodek(detal)}


def sklad(): return [('czlo', -2 * CZLON, PI), ('srodek', -CZLON, 0.0), ('srodek', 0.0, 0.0), ('srodek', CZLON, 0.0), ('czlo', 2 * CZLON, 0.0)]


def sklad_na_torze(nr, x, detal=2):
    """Pięć członów na torze nr ze środkiem w x: [(bufor, (x, g, z, obrót))]."""
    T = tory()[nr]; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(T[:, :2], axis=0), axis=1))]); s0 = np.interp(x, T[:, 0], s); K = kolejka(detal); r = []; p = lambda v: np.array([np.interp(v, s, T[:, i]) for i in (0, 1)])
    for n, d, ob in sklad(): a, c = p(s0 + d - 10), p(s0 + d + 10); m = (a + c) / 2; r.append((K[n], (m[0], m[1], 0.0, float(np.arctan2(c[1] - a[1], c[0] - a[0])) + ob)))
    return r


if __name__ == '__main__':
    import sprawdz
    for d in (2, 1, 0):
        for n, f in (('wiadukt', wiadukt), ('rampa', rampa_konca), ('łuk +', lambda q: lacznik(1, q)), ('łuk −', lambda q: lacznik(-1, q)), ('człon', czlo), ('środek', srodek)): sprawdz.raport(f'{n} {d}', f(d))
