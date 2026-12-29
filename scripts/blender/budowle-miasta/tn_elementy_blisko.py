# -*- coding: utf-8 -*-
"""Elementy `tn_elementy` i ludzie `tn_roboty` w wykonaniu „z bliska”. Ta sama nazwa i to samo wywołanie co zwykły element: dekorator
`z_bliska` podstawia je sam, gdy siatka jest poziomem „blisko” (`TN_POZIOM=-1`). Element bez wersji tutaj idzie zwykłą drogą, tylko na
gęstszej siatce (`tn_blisko.Blisko`: łuki z promienia, fazy, ramy tafli).

Zasada: obrys, barwy i światła jak w zwykłym elemencie, bo przy przełączeniu poziomu nic nie może zniknąć ani zmienić koloru.
"""
import math
from mathutils import Vector
import tn_elementy as E
import tn_detal as D
from tn_ksztalt import RAD, V
from tn_blisko import Tor, Wpis, segm, tor_kola, tor_lamanej, uklad

ZP = 0.3


def wzdluz(S, pts, prof, mat, maty=None, zamk=False, konce=None, gl=True):
    maty = maty or {}
    S.zamiec(tor_lamanej(pts, 0.03, zamk), list(prof) + [prof[0]], mat, maty=maty, bez={i for i, m in maty.items() if m is None}, konce=None if zamk else konce)


def latarnia(S, lod, x, y, kat=0, h=6.6):
    """Biały zwężany słup na stopie ze śrubami, wygięte ramię, głowica z żebrami i kloszem."""
    if lod:
        return E.latarnia.zwykla(S, lod, x, y, kat, h)
    S.M = None
    with uklad(S, (x, y, 0), kat):
        S.obrot(0, 0, [(0.34, ZP), (0.34, ZP + 0.05), (0.21, ZP + 0.1), (0.21, ZP + 0.6), (0.15, ZP + 0.72)], 0, 'rama', b=0.012, metry='tor')
        D.sruby(S, D.wianek(0.275, 4, ZP + 0.05, 45), 0.026, 0.03)
        S.box(-0.06, 0.06, -0.225, -0.1, ZP + 0.2, ZP + 0.5, 'metal', bez='N', b=0)
        S.obrot(0, 0, [(0.135, ZP + 0.7), (0.09, h - 0.25), (0.09, h - 0.05)], 0, 'lakier', b=0, metry='tor')
        S.obrot(0, 0, [(0.115, h - 0.42), (0.115, h - 0.02), (0, h - 0.02)], 0, 'rama', b=0.015)
        S.rura([(0, 0, h - 0.2), (0, -0.1, h - 0.03), (0, -0.4, h + 0.13), (0, -0.85, h + 0.24), (0, -1.4, h + 0.33)], 0.062, mat='rama')
        S.box(-0.32, 0.32, -2.88, -1.32, h + 0.18, h + 0.32, 'lampa', dol='lampa', bez='G', b=0)
        S.box(-0.35, 0.35, -2.92, -1.28, h + 0.32, h + 0.38, 'rama', dol='rama', b=0.015)
        for k in range(4):
            S.box(-0.26, 0.26, -2.72 + k * 0.36, -2.68 + k * 0.36, h + 0.38, h + 0.44, 'rama', b=0)


def _dach(S, tor, z1, f, attyka, wneka, dach, mat):
    """Attyka z obróbką blacharską i rynną wokół połaci."""
    S.zamiec(tor, [(-f - 0.02, z1), (-f - attyka, z1), (-f - attyka, z1 - wneka)], mat, b=0.02)
    if dach:
        S.zamiec(tor, [(-f - attyka, z1 - wneka + 0.02), (-f - attyka - 0.2, z1 - wneka + 0.02), (-f - attyka - 0.2, z1 - wneka - 0.05)], 'rama', b=0)
        S.pokrywa(tor, -f - attyka - 0.18, z1 - wneka - 0.03, dach)


def budynek(S, lod, x0, x1, y0, y1, z1, z0=ZP, r=1.5, f=0.8, attyka=0.45, mat='okladzina', dach='dach', n=3, wneka=0.3):
    if lod:
        return E.budynek.zwykla(S, lod, x0, x1, y0, y1, z1, z0, r, f, attyka, mat, dach, n, wneka)
    ob = E.obly(x0, x1, y0, y1, r, n)
    tor = tor_lamanej(ob, 0.05, True)
    S.toczony_brzeg(tor, [(0, z0), (0, z1 - f), (-f * 0.3, z1 - f * 0.3), (-f, z1), (-f - 0.04, z1)], mat)
    _dach(S, tor, z1, f, attyka, wneka, dach, mat)
    if abs(z0 - ZP) < 0.05 and S.M is None:
        D.cien_styku(S, ob, ZP + 0.012, szer=(0, 0.5, 1.6))
    return ob


def bryla_obrysu(S, lod, ob, z1, swiatlo=None, z0=ZP, mat='lakier', dach='dach'):
    if lod:
        return E.bryla_obrysu.zwykla(S, lod, ob, z1, swiatlo, z0, mat, dach)
    tor = tor_lamanej(ob, 0.05, True)
    S.zamiec(tor, [(0.1, z0), (0.1, z0 + 0.36), (0.0, z0 + 0.42)], 'rama', b=0.02)
    S.toczony_brzeg(tor, [(0, z0 + 0.4), (0, z1 - 0.75), (-0.22, z1 - 0.22), (-0.72, z1), (-0.82, z1)], mat)
    S.zamiec(tor, [(0.0, z1 - 1.06), (0.05, z1 - 1.04), (0.05, z1 - 0.9), (0.0, z1 - 0.88)], 'zloto', b=0)
    S.zamiec(tor, [(-0.8, z1 + 0.004), (-1.16, z1 + 0.004)], swiatlo or mat, b=0)
    S.zamiec(tor, [(-1.16, z1 + 0.004), (-1.16, z1 - 0.4)], mat, b=0)
    zd = z1 - 0.4
    if dach:
        S.zamiec(tor, [(-1.16, zd + 0.02), (-1.36, zd + 0.02), (-1.36, zd - 0.04)], 'rama', b=0)
        S.pokrywa(tor, -1.34, zd - 0.02, dach)
    if abs(z0 - ZP) < 0.05 and S.M is None:
        D.cien_styku(S, ob, ZP + 0.012, szer=(0, 0.5, 1.6))
    return E.odsun(ob, -1.16, True), zd


def okna(S, lod, a, b, z0, z1, n, mat='okno', rama=0.16, M=None, gzyms=None):
    """Pas okien: płyta w ścianie, słupki przed taflami, parapet i nadproże. Tafle cofnięte, więc rzucają na nie cień."""
    if lod:
        return E.okna.zwykla(S, lod, a, b, z0, z1, n, mat, rama, M, gzyms)
    A, C = Vector(a), Vector(b)
    L = (C - A).length
    t = (C - A) / L
    S.M = M
    with uklad(S, (A.x, A.y, 0), front=(t.y, -t.x)):
        S.box(0, L, -0.06, 0, z0 - rama, z1 + rama, 'rama', dol='rama', bez='N', b=0)
        w = (L - rama * (n + 1)) / n
        for i in range(n):
            s0 = rama + i * (w + rama)
            S.tafla([V(s0, -0.07, z0), V(s0 + w, -0.07, z0), V(s0 + w, -0.07, z1), V(s0, -0.07, z1)], mat)
        for i in range(n + 1):
            s0 = i * (w + rama)
            S.box(s0, s0 + rama, -0.19, -0.05, z0 - rama, z1 + rama, 'rama', bez='NG', b=0.014)
        S.box(0, L, -0.19, -0.05, z1, z1 + rama, 'rama', dol='rama', bez='N', b=0.014)
        S.box(0, L, -0.19, -0.05, z0 - rama, z0, 'rama', dol='rama', bez='N', b=0.014)
        S.wyciagnij([(0.0, -0.06), (0.0, 0.005), (-0.25, -0.02), (-0.25, -0.06)], (-0.05, 0, z0 - rama), (L + 0.05, 0, z0 - rama), (0, 1, 0), (0, 0, 1), 'rama', 'rama', 'rama', b=0)
    S.M = M
    if gzyms:
        wzdluz(S, [a, b], [(0, z1 + rama), (gzyms, z1 + rama), (gzyms, z1 + rama + 0.16), (0, z1 + rama + 0.22)], 'zloto', maty={3: None}, konce='zloto')
    S.M = None


def _slad_wstegi(pts):
    """Łamana okien → ślad po prawdziwym łuku: [(ślad odcinka)]. Kolejne cięciwy łuku dzielą normalne, odcinek prosty zostaje prosty."""
    P = [Vector((p[0], p[1])) for p in pts]
    m = len(P) - 1
    D_ = [(P[i + 1] - P[i]) for i in range(m)]
    N = [Vector((d.y, -d.x)).normalized() for d in D_]
    zal = [0.0] + [math.degrees(N[i - 1].angle_signed(N[i], 0)) for i in range(1, m)] + [0.0]
    luk = lambda i: 0 < i < m and 0.3 < abs(zal[i]) < 40
    w = [None] * (m + 1)                                     # wspólna normalna w wierzchołku; None — naroże albo koniec
    for i in range(1, m):
        if luk(i):
            pr, na = i == 1 or luk(i - 1), i == m - 1 or luk(i + 1)
            w[i] = (N[i - 1] * D_[i].length + N[i] * D_[i - 1].length).normalized() if pr == na else (N[i] if pr else N[i - 1])
    odb = lambda n, os: (os * (2 * n.dot(os)) - n)           # koniec łuku: normalna odbita względem środka cięciwy
    slady, u = [], 0.0
    for i in range(m):
        a, b = w[i], w[i + 1]
        a, b = a or (odb(b, N[i]) if b else N[i]), b or (odb(a, N[i]) if a else N[i])
        kat, L = a.angle_signed(b, 0), D_[i].length
        ile = max(1, math.ceil(math.sqrt(L * abs(kat) / (8 * 0.006)))) if abs(kat) > 0.01 else 1
        t = Tor()
        t.zamk = False
        for k in range(ile + 1):
            if ile == 1:
                n, p = (a, P[i]) if k == 0 else (b, P[i + 1])
            else:
                q = math.atan2(a.y, a.x) - kat * k / ile     # `angle_signed` liczy zgodnie z zegarem
                n = Vector((math.cos(q), math.sin(q)))
                r = L / (2 * math.sin(kat / 2)) * -1
                p = P[i] - a * r + n * r
            t.append(Wpis(p, n, n, u + L * k / ile))
        t.dlug = u = u + L
        slady.append(t)
    return slady


def wstega(S, lod, pts, z0, z1, mat='okno', luz=0.06):
    """Wstęga okien: jedna rama bez przerw po łuku, tafle cofnięte i gięte, słupki na łączeniach."""
    if lod:
        return E.wstega.zwykla(S, lod, pts, z0, z1, mat, luz)
    rama, krok = S.RAMY[mat]
    slady, h = _slad_wstegi(pts), 0.18
    prof = [(0.0, z0 - h), (0.17, z0 - h), (0.17, z0), (0.06, z0), (0.06, z1), (0.17, z1), (0.17, z1 + h), (0.0, z1 + h)]
    for nr, t in enumerate(slady):
        S.zamiec(t, prof, rama, b=0.014)
        S.grupa()
        s0, s1 = t[0].u, t[-1].u
        for A, C, ua, ub in t.pary():
            f0, f1 = (ua - s0) / (s1 - s0), (ub - s0) / (s1 - s0)
            na, nc = (A.n.x, A.n.y, 0), (C.n.x, C.n.y, 0)
            pa, pc = A.p + A.m * 0.075, C.p + C.m * 0.075
            S.f([(pa.x, pa.y, z0), (pc.x, pc.y, z0), (pc.x, pc.y, z1), (pa.x, pa.y, z1)], mat, uv=[(f0, 0), (f1, 0), (f1, 1), (f0, 1)], nor=[na, nc, nc, na],
                metry=[(ua, z0), (ub, z0), (ub, z1), (ua, z1)])
        ile = max(1, round((s1 - s0) / krok))
        for k in range(ile + 1):                             # słupki: grube na łączeniach, cienkie w środku tafli
            f = k / ile * (len(t) - 1)
            i = min(int(f), len(t) - 2)
            g = f - i
            p, n = t[i].p.lerp(t[i + 1].p, g), t[i].n.lerp(t[i + 1].n, g)
            if k == ile and nr < len(slady) - 1:
                continue                                    # ten sam słupek otworzy następną taflę
            w, d = (0.14, 0.17) if k in (0, ile) else (0.045, 0.115)
            zn = 0.07 if k == 0 and nr == 0 else (-0.07 if k == ile else 0.0)      # skrajne słupki w całości na ramie
            with uklad(S, (p.x, p.y, 0), front=(n.x, n.y)):
                S.box(zn - w / 2, zn + w / 2, -d, -0.05, z0, z1, rama, bez='NG', b=0.012)
        for koniec, w_, zn in ((nr == 0, t[0], -1), (nr == len(slady) - 1, t[-1], 1)):
            if koniec:                                      # czoło ramy na końcu wstęgi
                poz = lambda d, z: (w_.p.x + w_.m.x * d, w_.p.y + w_.m.y * d, z)
                S.f([poz(0, z0 - h), poz(0.17, z0 - h), poz(0.17, z1 + h), poz(0, z1 + h)], rama, nor=(-w_.n.y * zn, w_.n.x * zn, 0))


def tafle_kolo(S, r, z0, z1, n, mat, M=None, r1=None, luz=0.05, a0=0.0, a1=360.0, pomin=()):
    """Gięte tafle po łuku, każda w swojej ramie ze szprosami."""
    if r1 is not None and abs(r1 - r) > 0.02 or r < 1.2:
        return E.tafle_kolo.zwykla(S, r, z0, z1, n, mat, M, r1, luz, a0, a1, pomin)
    S.M = M
    da, w, g = (a1 - a0) / n, 0.055, 0.045
    luz = max(luz * da, 0.02 / r / RAD)
    rama, krok = S.RAMY.get(mat, (None, None))              # złote karby monet i inne pola bez szkła idą bez ramy
    for i in range(n):
        if i in pomin:
            continue
        p, q = a0 + da * i + luz, a0 + da * (i + 1) - luz
        m = segm(r, q - p, 0.010)
        D.tafla_luk(S, r, p, q, z0, z1, m, mat)
        if rama is None:
            continue
        t = tor_kola(0, 0, m, r, 0, p, q)
        for zz in (z0, z1 - w):
            S.zamiec(t, [(r - 0.004, zz), (r + g, zz), (r + g, zz + w), (r - 0.004, zz + w)], rama, b=0)
        dk, ile = w / r / RAD, max(1, round((q - p) * RAD * r / (krok or 9)))
        for k in range(ile + 1):
            D.slupek_luk(S, p + dk / 2 + (q - p - dk) * k / ile, r - 0.004, r + g, w if k in (0, ile) else 0.04, z0 + w, z1 - w, rama, b=0)
    S.M = None


def portal(S, B, lod, M, glebia=3.5, w=2.05, zg=3.0, z=ZP, wejscie='M_wejscie'):
    """Wejście: gładki łuk ze złotym brzegiem, dwa skrzydła z pochwytami, próg, wycieraczka i oprawa."""
    if lod:
        return E.portal.zwykla(S, B, lod, M, glebia, w, zg, z, wejscie)
    S.M = M
    n = max(16, segm(w, 180, 0.006))
    luk = lambda q: E.luk_bramy(q, z, z + zg - 0.5, n)
    zew, zl, srod, wew = luk(w), luk(w - 0.03), luk(w - 0.15), luk(w - 0.6)
    na = lambda P, y: [V(x, y, q) for x, q in P]
    y = 0.65
    S.loft([na(zew, 0.03), na(zew, glebia)], 'lakier', zamk=False)
    S.loft([na(zl, 0), na(zew, 0.03)], 'zloto', zamk=False)
    S.loft([na(srod, 0), na(zl, 0)], 'zloto', zamk=False, gl=False)
    S.loft([na(srod, 0.04), na(srod, 0)], 'zloto', zamk=False)
    S.loft([na(wew, 0.04), na(srod, 0.04)], 'rama', zamk=False, gl=False)
    S.loft([na(wew, y), na(wew, 0.04)], 'rama', zamk=False)
    S.grupa()
    S.f([V(x, y, q) for x, q in reversed(wew[1:-1])], 'rama')
    a, g = w - 0.6, z + zg - 0.5
    for x0, x1 in ((-a, -0.03), (0.03, a)):                 # skrzydła
        S.tafla([V(x0, y - 0.02, z + 0.04), V(x1, y - 0.02, z + 0.04), V(x1, y - 0.02, g - 0.04), V(x0, y - 0.02, g - 0.04)], 'drzwi')
    for s in (-1, 1):                                       # pochwyty
        S.rura([(s * 0.16, y - 0.04, z + 0.85), (s * 0.16, y - 0.13, z + 0.85), (s * 0.16, y - 0.13, z + min(1.75, zg - 1.1)), (s * 0.16, y - 0.04, z + min(1.75, zg - 1.1))], 0.022, mat='zloto', mn=8)
    S.box(-a, a, y - 0.16, y, g, g + 0.09, 'rama', dol='rama', bez='N', b=0.015)
    S.box(-a, a, y - 0.3, y, z, z + 0.03, 'metal', bez='N', b=0)
    S.box(-a * 0.8, a * 0.8, -1.15, -0.1, z, z + 0.02, 'rama', b=0)
    with uklad(S, (0, y, g + 0.36)):
        D.lampa_scienna(S, a * 1.2, 0.24, 0.12)
    if wejscie:
        B.punkt(wejscie, M @ V(0, -0.5, z), M.to_3x3() @ V(0, -1, 0))
    S.M = None


def rurociag(S, lod, pts, r, n=8, kolana=None, kolnierze=True, mat='metal', obejmy=()):
    if lod:
        return E.rurociag.zwykla(S, lod, pts, r, n, kolana, kolnierze, mat, obejmy)
    D.rurociag(S, pts, r, kolana or r * 2.2, mat, kol=6 if r > 0.18 else 0, blad=0.010, sciany=(0.06, 0.06) if kolnierze else (0, 0))
    W = [Vector(p) for p in pts]
    for i, u in obejmy:
        t = (W[i + 1] - W[i]).normalized()
        c = W[i].lerp(W[i + 1], u)
        with uklad(S, c, os=t):
            S.obrot(0, 0, [(r, -0.14), (r * 1.12, -0.12), (r * 1.12, 0.12), (r, 0.14)], 0, 'zloto', b=0.012)


def izolator(S, x, y, z, h=1.5, r=0.2):
    S.M = None
    D.izolator(S, x, y, z, z + h, r * 1.7, 5, 12, 'okladzina-3', 0.5)


def zbiornik(S, lod, x, y, r, z1, z0=ZP, n=16, pas=0.6, mat='lakier'):
    E.zbiornik.zwykla(S, lod, x, y, r, z1, z0, n, pas, mat)
    if lod or z1 - z0 < 3:
        return
    a = 225 * RAD                                            # drabina, właz i kotwy stopy
    c, s = math.cos(a), math.sin(a)
    zg = z1 - r * 0.42
    D.drabina(S, [(x + r * c, y + r * s, z0), (x + r * c, y + r * s, zg)], [(c, s, 0)] * 2, 0.2, 0.42, 2.4 if zg - z0 > 4 else 0)
    if r > 1.5:
        with uklad(S, (x + r * math.cos(4.9), y + r * math.sin(4.9), z0 + 1.35), os=(math.cos(4.9), math.sin(4.9), 0)):
            S.obrot(0, 0, [(0.36, -0.06), (0.36, 0.1), (0.47, 0.1), (0.47, 0.17), (0, 0.17)], 0, 'metal', b=0.012)
            D.sruby(S, D.wianek(0.42, 8, 0.17), 0.026, 0.026, 'rama')


# ------------------------------------------------------------------------------------------------ ludzie
def _pierscien(z, a, b, x=0.0, y=0.0, n=8):
    return [V(x + a * math.cos((k + 0.5) * 2 * math.pi / n), y + b * math.sin((k + 0.5) * 2 * math.pi / n), z) for k in range(n)]


def czlowiek(S, M, nr=0, lod=0, walizka=False):
    """Człowiek 1,75 m: sylwetka z nogami w lekkim wykroku, rękami, głową i włosami; `nr` wybiera barwę, wzrost i pozę."""
    import tn_roboty as T
    if lod:
        return T.czlowiek.zwykla(S, M, nr, lod, walizka)
    S.M = M
    u, h = T.UBRANIA[nr % 5], 1.0 + 0.05 * ((nr * 7) % 5 - 2)
    sp = 'ubranie-1' if nr % 5 else 'rama'
    krok, reka = 0.07 * ((nr * 3) % 3), 0.06 + 0.05 * ((nr * 5) % 4)
    for s in (-1, 1):
        dy = s * krok
        S.loft([_pierscien(0.07 * h, 0.05, 0.055, s * 0.095, dy, 6), _pierscien(0.48 * h, 0.06, 0.065, s * 0.09, dy * 0.45 - 0.015, 6), _pierscien(0.90 * h, 0.085, 0.095, s * 0.075, 0, 6)], sp)
        S.box(s * 0.095 - 0.05, s * 0.095 + 0.05, dy - 0.17, dy + 0.08, 0.0, 0.085, 'rama', b=0)
        lo = [(s * 0.17, 0.0, 1.452 * h, 0.018), (s * 0.198, 0.0, 1.415 * h, 0.045), (s * 0.228, 0.02, 1.15 * h, 0.038), (s * 0.225, -reka, 0.92 * h, 0.03)]
        S.loft([_pierscien(z, r, r, x, y, 6) for x, y, z, r in lo][::-1], u, kap0='skora')
    S.loft([_pierscien(z * h, a, b) for z, a, b in ((0.84, 0.15, 0.11), (1.0, 0.14, 0.10), (1.26, 0.172, 0.115), (1.40, 0.178, 0.10), (1.455, 0.12, 0.08), (1.49, 0.065, 0.06))], u, kap1=u)
    S.loft([_pierscien(z * h, a, b, 0, y, 6) for z, a, b, y in ((1.46, 0.045, 0.05, 0.0), (1.54, 0.048, 0.052, -0.005))], 'skora')
    gl = [(1.52, 0.035, 0.05), (1.56, 0.066, 0.085), (1.64, 0.077, 0.098), (1.70, 0.070, 0.092), (1.745, 0.04, 0.055)]
    S.loft([_pierscien(z * h, a, b, 0, -0.012) for z, a, b in gl], 'skora')
    wl = ('rama', 'okladzina-3', 'drewno', 'rama', 'zloto-ciche')[(nr * 3 + 1) % 5]
    S.loft([_pierscien(z * h, a, b, 0, y) for z, a, b, y in ((1.60, 0.079, 0.075, 0.03), (1.68, 0.082, 0.096, 0.006), (1.735, 0.066, 0.082, -0.002), (1.765, 0.03, 0.04, 0.0))], wl, kap1=wl)
    if walizka:
        S.skrzynka(0.34, 0.62, -0.22, 0.22, 0.05, 0.62, 'ubranie-%d' % (1 + (nr * 3) % 4), gora='rama', f=0.05)
        S.rura([(0.48, -0.1, 0.62), (0.48, -0.1, 0.7), (0.48, 0.1, 0.7), (0.48, 0.1, 0.62)], 0.014, mat='rama', mn=5)
    S.M = None
