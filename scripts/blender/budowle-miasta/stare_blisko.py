# -*- coding: utf-8 -*-
"""Poziom „blisko” dawnych budowli (szpital, komisariat, straż pożarna, stacja mediów, magazyn) z ich własnych skryptów.

  blender --factory-startup -b --python scripts/blender/budowle-miasta/stare_blisko.py -- <folder paczki> <katalog oddania>

Dawny `skrypty/buduj.py` rysuje przez `tn_siatka.Siatka` i funkcje z `tn_czesci`. Tutaj podstawiam pod nie siatkę `tn_blisko.Blisko`
(łuki z promienia, skosy, ramy tafli) i dokładniejsze części: okna z cofniętym szkłem, bramy z lamelami, latarnie, urządzenia dachowe, gięte
szkło na narożach. Obrys, barwy i światła zostają, bo LOD0 i LOD1 są bez zmian. Dodatki jednej budowli: `DODATKI`.
"""
import importlib.util
import json
import math
import os
import re
import shutil
import sys

os.environ['TN_POZIOM'] = '-1'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import tn_siatka  # noqa: E402
from tn_blisko import Blisko, tor_lamanej, uklad  # noqa: E402
import tn_elementy as E  # noqa: E402
import tn_detal as D_  # noqa: E402
from tn_budowla import _material, _tr  # noqa: E402

PACZKA, ODDANIE = (os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:][:2])
NAZWA = os.path.basename(PACZKA).split('-', 1)[1]
SKRYPTY = os.path.join(PACZKA, 'skrypty')
GESTO = 9                                                   # odcinków na zaokrąglone naroże obrysu (dawniej 2–3); wielokrotność 3, bo szkło naroża to trzy tafle


def modul(nazwa, plik):
    s = importlib.util.spec_from_file_location(nazwa, plik)
    m = importlib.util.module_from_spec(s)
    sys.modules[nazwa] = m
    s.loader.exec_module(m)
    return m


tn_siatka.Siatka = Blisko                                   # dawne skrypty biorą stąd siatkę, `luk`, `odsun` i `trasa`
_trasa = tn_siatka.trasa
tn_siatka.trasa = lambda wez, R=0.6, seg=2: _trasa(wez, R, 14)               # kolano rury z dwóch odcinków było graniaste
C = modul('tn_czesci', next(p for p in (os.path.join(SKRYPTY, 'tn_czesci.py'), os.path.join(PACZKA, '..', '07-szpital', 'skrypty', 'tn_czesci.py')) if os.path.exists(p)))


# ------------------------------------------------------------------------------------------------ części z bliska
def pasmo(S, strona, u0, u1, c, z0, z1, n, D=True, lod=False, mat='okno', sl=0.22, rama=True):
    a, b = C.odc(strona, u0, u1, c)
    E.okna(S, 0, a, b, z0, z1, n, mat, rama=0.18 if rama else 0.05)


def okno(S, a, b, z0, z1, D=True, mat='okno', gr=0.25):
    L = (Vector(b) - Vector(a)).length
    E.okna(S, 0, a, b, z0, z1, max(1, round(L / (3.2 if mat == 'okno' else 2.2))), mat, rama=min(gr, 0.2))


def naroze(S, arc, z0, z1, D=True, rama=True, ile=3):
    """Szkło na zaokrąglonym narożu: gięte tafle w jednej ramie."""
    E.wstega(S, 0, arc[::max(1, (len(arc) - 1) // ile)], z0, z1)


def urzadzenie(S, x0, x1, y0, y1, z, h, D, mat='metal'):
    dl, gl = x1 - x0, y1 - y0                               # ciemna płyta na wierzchu jest też z daleka
    if dl >= gl:
        D_.klimatyzator(S, x0, x1, y0, y1, z, h, wentylatory=max(1, round(dl / max(gl, 3.2))), plyta='rama')
    else:                                                   # `klimatyzator` układa wentylatory wzdłuż X
        with uklad(S, ((x0 + x1) / 2, (y0 + y1) / 2, 0), kat=90):
            D_.klimatyzator(S, -gl / 2, gl / 2, -dl / 2, dl / 2, z, h, wentylatory=max(1, round(gl / max(dl, 3.2))), plyta='rama')


def lampa_na_slupku(S, x, y, z0, h, kier, D, lod=False, moc=1.0):
    D_.latarnia(S, x, y, z0, h, kier, 2.0, 0.9)


def lamele(S, xl, xr, y, z0, z1, mat='metal', okienka=None):
    """Kurtyna z lameli o zaokrąglonej zakładce i listwa dolna; `okienka` — oś pasa szybek, w którym lameli nie ma."""
    n = max(8, round((z1 - z0) / 0.24))
    q = (z1 - z0) / n
    S.grupa()
    for i in range(n):
        a = z0 + q * i
        if okienka is not None and abs(a + q / 2 - okienka) < 0.42:
            continue
        P = [(-0.06, a), (-0.14, a + q * 0.12), (-0.15, a + q * 0.3), (-0.12, a + q * 0.82), (-0.06, a + q)]
        for (ya, za), (yb, zb) in zip(P, P[1:]):
            t = Vector((0, yb - ya, zb - za)).normalized()
            S.f([(xl, y + ya, za), (xr, y + ya, za), (xr, y + yb, zb), (xl, y + yb, zb)], mat, nor=(0, -t.z, t.y))
    S.box(xl, xr, y - 0.19, y - 0.05, z0 + 0.01, z0 + 0.16, 'rama', bez='N')


def kurtyna(w, h, mat='metal'):
    """Kurtyna bramy jako osobna część: góra w z = 0, lico ku −Y."""
    G = Blisko()
    lamele(G, -w / 2, w / 2, 0.06, -h, 0.0, mat)
    return G


def toczona(S, p0, t, prof, n, mat, maty=None, gl=True):
    """Bryła obrotowa wokół dowolnej osi; liczba boków z promienia."""
    with uklad(S, p0, os=t):
        S.obrot(0, 0, prof, n, mat, maty=maty)


def barierka(self, pts, h=1.1, mat='zloto', co=2.8, r=0.07, slupki=True, srodkowa=True):
    """Dawna barierka z rur 12–14 cm: z bliska cieńsza, z gęstszymi słupkami i krawężnikiem."""
    D_.balustrada(self, pts, h, mat, co=min(co, 1.9), r=0.03)


Blisko.barierka = barierka


def wzdluz_y(S, prof, y0, y1, mat, czola=True):
    """Belka o przekroju [(x, z)] wzdłuż Y; dawna wersja miała ściany lewą stroną na zewnątrz."""
    S.grupa()
    for (xa, za), (xb, zb) in zip(prof, prof[1:] + prof[:1]):
        S.f([(xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za)], mat, nor=(zb - za, 0, xa - xb))
    if czola:
        for y, n in ((y0, -1), (y1, 1)):
            S.f([(x, y, z) for x, z in prof], mat, nor=(0, n, 0))


def gesty_profil(P, sx=8.35, sy=2.3, ile=4):
    """Połówka przekroju dachu [(t, h)] z kilku punktów → ta sama krzywa z czterema odcinkami na każdym odcinku."""
    Q = [Vector((t * sx, h * sy)) for t, h in P]
    Q = [Vector((Q[0].x, -Q[1].y))] + Q + [Vector((-Q[-2].x, Q[-2].y))]
    out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(ile):
            t = k / ile
            p = (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * 0.5
            out.append((min(1.0, p.x / sx), min(1.0, p.y / sy)))
    return out + [P[-1]]


ODBOJE = []                                                 # słupki przy bramach; między sąsiednimi bramami stoi jeden


def odboje(S):
    P = sorted(ODBOJE)
    while P:
        x, y = P.pop(0)
        if P and abs(P[0][0] - x) < 2.4 and abs(P[0][1] - y) < 0.1:
            x = (x + P.pop(0)[0]) / 2
        D_.pacholek(S, x, y, C.Z_PLAC)


def brama(S, k, xc, y, w, hb, D, lod=False, okienko=False, pole=3.0, mat='metal'):
    """Brama rolowana: prowadnice, kaseta, kurtyna z lameli, oprawa, odboje."""
    xl, xr, z = xc - w / 2, xc + w / 2, C.Z_PLAC
    for x0, x1 in ((xl - 0.5, xl), (xr, xr + 0.5)):
        S.box(x0, x1, y - 0.35, y, z, hb + 0.5, 'rama', bez='N')
    S.box(xl, xr, y - 0.35, y, hb, hb + 0.5, 'rama', dol='rama', bez='NEW')
    zo = z + (hb - z) * 0.58                                # pas okienek w kurtynie
    lamele(S, xl, xr, y, z, hb, mat, zo if okienko else None)
    if okienko:
        S.box(xl + 0.2, xr - 0.2, y - 0.17, y - 0.05, zo - 0.44, zo + 0.44, 'rama', bez='N')
        m = max(2, round((w - 1.0) / 1.5))
        for i in range(m):
            a, b = xl + 0.5 + (w - 1.0) * i / m + 0.06, xl + 0.5 + (w - 1.0) * (i + 1) / m - 0.06
            S.tafla([(a, y - 0.185, zo - 0.3), (b, y - 0.185, zo - 0.3), (b, y - 0.185, zo + 0.3), (a, y - 0.185, zo + 0.3)], 'okno')
    if pole:
        S.box(xc - w / 2 - 0.4, xc + w / 2 + 0.4, y - 0.4 - pole, y - 0.4, z, z + 0.10, 'pasy')
    with uklad(S, (xc, y - 0.02, hb + 0.9)):
        S.box(-1.45, 1.45, -0.5, 0.0, 0.12, 0.2, 'rama', dol='rama', bez='N')
        S.box(-1.4, 1.4, -0.46, -0.02, -0.15, 0.12, 'lampa', dol='lampa', bez='N')
    ODBOJE.extend([(xl - 0.95, y - 1.0), (xr + 0.95, y - 1.0)])


def blok(S, x0, x1, y0, y1, z1, rn=1.5, rk=1.0, mat='okladzina', z0=0.0, nn=2, att=0.5, rogi=(1, 1, 1, 1), dach='dach'):
    """Bryła budynku z miękką krawędzią dachu; oddaje obrys o tylu punktach na naroże, o ile prosił skrypt."""
    D_.blok(S, x0, x1, y0, y1, z1, rn, rk, mat, z0, att, rogi, dach=dach, polac=0.3)
    return C.zaokr(x0, x1, y0, y1, rn, nn, rogi)


for nazwa, fn in dict(pasmo=pasmo, okno=okno, urzadzenie=urzadzenie, lampa_na_slupku=lampa_na_slupku, brama=brama, blok=blok).items():
    setattr(C, nazwa, fn)

ZMIANY = {'szpital': [
    ("P_H - 1.45, P_H - 1.25, 0.0, 0.12, 'zloto'", None, "P_H - 1.45, P_H - 1.25, 0.0, 0.2, 'zloto'"),      # listwa idzie przed ramami okien, nie między nimi
], 'stacja-mediow': [                               # (od, do, nowe): poprawki w tekście dawnego skryptu, przed `lod1`
    ("PROFIL_T = [", None, "PROFIL = gesty_profil(PROFIL)\nPROFIL_T = ["),
    ("sorted({0.0, r * (1 - math.cos(math.radians(30))), r * 0.5, r, NOS})", None, "sorted({r * (1 - math.cos(math.radians(a))) for a in range(0, 91, 9)})"),
    ("NW = luk(HX0 + r, HY1 - r, r, 90, 180, 3)", None, "NW = luk(HX0 + r, HY1 - r, r, 90, 180, 9)"),
    ("SW = luk(HX0 + r, HY0 + r, r, 180, 270, 3)", None, "SW = luk(HX0 + r, HY0 + r, r, 180, 270, 9)"),
    ("aneks_geom(3, 2)", None, "aneks_geom(9, 6)"),
    ("    B = Siatka()\n    B.grupa()\n    w = BRAMA_SZER\n", "    srodek = F0 + d", "    w = BRAMA_SZER\n    B = kurtyna(w, BRAMA_WYS - Z_PLAC)\n"),
    ("    # pas okien: tafle\n", "    # żebrowany pas nad oknami", "    E.wstega(S, 0, NW[::3] + [(WA[0], WA[1] + (WB[1] - WA[1]) * a) for a in (0.13, 0.29, 0.62, 0.81, 1.0)], OKNO_Z0, OKNO_Z1)\n"),
    ("    ns = 10\n", None, "    ns = 28\n"),
    ("for i in range(9)]\n", None, "for i in range(33)]\n"),
    ("cx + (R + 0.25) * math.cos(2 * math.pi * i / 8), cy + (R + 0.25) * math.sin(2 * math.pi * i / 8)", None, "cx + (R + 0.25) * math.cos(2 * math.pi * i / 32), cy + (R + 0.25) * math.sin(2 * math.pi * i / 32)"),
    ("    for dx in (-0.32, 0.32):\n        S.pret((ax_ + dx", "    px0, px1, py0, py1 = cx - 0.6", "    D_.drabina(S, [(ax_, cy - R, s['z_rama']), (ax_, cy - R, zb + 0.95)], [(0, -1, 0)] * 2, odsad=0.35, szer=0.5, kosz=zp + 2.2 - s['z_rama'], mat='zloto')\n"),
], 'magazyn': [
    ("-4.4 - Hk, -4.4, BIALY, dol=BIALY, bez='G')", None, "-4.4 - Hk, -4.4, BIALY, dol=BIALY)"),      # trzymany kontener nie miał wierzchu
    ("    ob = zaokr(XW, XE, YF, YB, R_NAR, 3)\n    zs = H_DACH - R_KR\n", "    # ---------- portal z bramami",
     "    ob = zaokr(XW, XE, YF, YB, R_NAR, 9)\n    zs = H_DACH - R_KR\n    D_.blok(S, XW, XE, YF, YB, H_DACH, R_NAR, R_KR, 'okladzina', 0.0, ATTYKA[0], polac=ATTYKA[1])\n"),
    ("        G = Siatka()\n        G.grupa()\n        w, hb = BRAMA_SZ, BRAMA_H - Z_PLAC\n", "        B.ruch('ruch_brama_%d'",
     "        w, hb = BRAMA_SZ, BRAMA_H - Z_PLAC\n        G = kurtyna(w, hb)\n        ODBOJE.extend([(xl - 1.2, YP - 0.9), (xr + 1.2, YP - 0.9)])\n"),
    ("ob[12:16]", None, "ob[30:40]"), ("prawa = ob[1:5]", None, "prawa = ob[3:11]"), ("S.pas(prawa[:3] +", None, "S.pas(prawa[:7] +"),
    ("    ob = zaokr(XW, XE, YF, YB, R_NAR, 3)\n    ramka(", None, "    ob = zaokr(XW, XE, YF, YB, R_NAR, 9)\n    ramka("),
    ("        S.box(x0, x1, y0, y1, z + (0.4 if 3 <= k <= 5 else 0.0), z + h, 'metal')\n", "    x0, x1, y0, y1, h = COKOL_U3",
     "        zu = 0.4 if 3 <= k <= 5 else 0.0\n        D_.klimatyzator(S, x0, x1, y0, y1, z + zu, h - zu, max(1, round((x1 - x0) / 3.4)), plyta='rama')\n"),
]}

# skrypt budowli bez `main()`; naroża obrysu gęstsze, wszystkie wycinki `ob[…]` liczą się tam z `nn`
kod = open(os.path.join(SKRYPTY, 'buduj.py'), encoding='utf-8').read()
kod = re.sub(r'(nn\s*=\s*1 if lod else )\d+', lambda m: m.group(1) + str(GESTO), kod)
kod = re.sub(r"for p, q in zip\(arc\[:-1\], arc\[1:\]\):\n\s+S\.pas\(\[p, q\], z0, z1, 0\.10, 0\.10, 'okno'[^\n]*\n\s+if D:\n\s+S\.pas\(arc[^\n]*\n\s+S\.pas\(arc[^\n]*\n", 'naroze(S, arc, z0, z1)\n', kod)
# żebrowana elewacja to blacha: rola kamiennej okładziny rysowała na żebrach poziome spoiny bloków
kod = re.sub(r"(S\.zebra\([^\n]*)'okladzina-2'\)", r"\1'blacha-zebra')", kod)
kod, dal = kod[:kod.index('def lod1(')], kod[kod.index('def lod1('):]
for od, do_, nowe in ZMIANY.get(NAZWA, ()):                # [od; do_) → nowe; `do_` None: podmienia sam napis `od`
    if kod.count(od) != 1:
        sys.exit('BLISKO Error: %d razy w %s: %s' % (kod.count(od), NAZWA, od[:90]))
    i = kod.index(od)
    j = i + len(od) if do_ is None else kod.index(do_, i)
    kod = kod[:i] + nowe + kod[j:]
kod += dal
stare = sys.argv
sys.argv = [sys.argv[0], '--', '--bez-eksportu']
sys.path.insert(1, SKRYPTY)
ns = {'__name__': 'buduj', '__file__': os.path.join(SKRYPTY, 'buduj.py'), 'E': E, 'D_': D_, 'kurtyna': kurtyna, 'gesty_profil': gesty_profil, 'ODBOJE': ODBOJE}
exec(compile(kod, ns['__file__'], 'exec'), ns)
sys.argv = stare
ns.update(naroze=naroze, toczona=toczona, wzdluz_y=wzdluz_y)


# ------------------------------------------------------------------------------------------------ detale, których z daleka nie widać
Z = C.Z_PLAC


def schodki(S, x, y, front, z0, z1, szer=1.2, gl=0.28, st=0.18):
    """Metalowe schodki z krawędzi podestu w dół: (x, y) to środek krawędzi, `front` kierunek zejścia."""
    n = max(2, round((z1 - z0) / st))
    h = (z1 - z0) / n
    with uklad(S, (x, y, 0), front=front):
        for k in range(1, n):
            S.box(-szer / 2, szer / 2, -gl * k - 0.02, -gl * (k - 1), z1 - h * k - 0.04, z1 - h * k, 'metal', dol='metal', b=0)
        for s in (-1, 1):
            q = s * (szer / 2 + 0.03)
            S.belka((q, 0, z1 - 0.13), (q, -gl * (n - 1) - 0.1, z0 + h * 0.55), 0.05, 0.2, 'rama', kap=True)
            D_.balustrada(S, [(q, 0, z1), (q, -gl * (n - 1), z0 + h)], h=1.0, co=1.1, cokol=False)


def siatka_ochronna(S, cx, cy, r, z, kat, szer=1.2):
    """Siatka wokół lądowiska: pręty na wspornikach, przerwa przy schodkach pod kątem `kat`."""
    a0, a1 = kat + 9, kat + 351
    P = lambda R, a, zz: (cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a)), zz)
    for i, f in enumerate((0.34, 0.67, 1.0)):
        m = 72
        S.rura([P(r + szer * f, a0 + (a1 - a0) * k / m, z - 0.24 + 0.26 * f) for k in range(m + 1)], 0.02 if i < 2 else 0.032, mat='rama', blad=0.03, mn=5)
    m = 40
    for k in range(m + 1):
        a = a0 + (a1 - a0) * k / m
        S.rura([P(r - 0.02, a, z - 0.24), P(r + szer, a, z + 0.02)], 0.026, mat='rama', blad=0.03, mn=5)


def pochwyty(S, x0, x1, y, z, n):
    """Pionowe pochwyty skrzydeł i wycieraczka w progu; drzwi patrzą na −Y."""
    for k in range(n):
        xc = x0 + (x1 - x0) * (k + 0.5) / n
        for s in (-1, 1):
            x = xc + s * 0.1
            S.rura([(x, y - 0.25, z + 0.85), (x, y - 0.25, z + 1.95)], 0.02, mat='metal', kap0=True, kap1=True, mn=8)
            for zz in (0.95, 1.85):
                S.rura([(x, y - 0.25, z + zz), (x, y - 0.1, z + zz)], 0.013, mat='metal', mn=5)
    D_.krata_sciekowa(S, (x0 + x1) / 2, y - 0.95, z + 0.004, x1 - x0 - 0.5, 1.2, 0, round((x1 - x0) / 0.12))


def pas_cienia(S, pts, z, mat, granice=None, szer=(0.0, 0.4, 1.2, 2.6)):
    """Pas niosący miękki cień u stóp bryły o obrysie `pts`; `granice` (x0, x1, y0, y1) to środek połaci, za który pas nie wychodzi."""
    tor = tor_lamanej(pts, 0, True)

    def ile(q):
        w = szer[-1]
        for k in (0, 1) if granice else ():
            if abs(q.m[k]) > 1e-6:
                w = min(w, (granice[2 * k + (q.m[k] > 0)] - q.p[k]) / q.m[k])
        return max(0.0, w) / szer[-1]
    S.grupa()
    for a, b in zip(szer, szer[1:]):
        for A, B, _, _ in tor.pary():
            wa, wb = ile(A), ile(B)
            S.f([(*(A.p + A.m * a * wa), z), (*(A.p + A.m * b * wa), z), (*(B.p + B.m * b * wb), z), (*(B.p + B.m * a * wb), z)], mat, nor=(0, 0, 1))


def styk(S, z, mat, *bryly, granice=None):
    """Miękki cień u stóp brył: (x0, x1, y0, y1, promień naroża)."""
    for i, (x0, x1, y0, y1, r) in enumerate(bryly):
        pas_cienia(S, C.zaokr(x0, x1, y0, y1, r, 5) if r else [(x1, y0), (x1, y1), (x0, y1), (x0, y0)], z + 0.012 + 0.0015 * i, mat, granice)


def polac(x0, x1, y0, y1, rk, att=0.5):
    """Środek połaci dachu za attyką i rynną."""
    o = rk + att + 0.22
    return x0 + o, x1 - o, y0 + o, y1 - o


def szpital(S):
    g = lambda *n: [ns[k] for k in n]
    px0, px1, py0, py1, ph = g('PX0', 'PX1', 'PY0', 'PY1', 'P_H')
    ty0, ty1, th = g('TY0', 'TY1', 'T_H')
    zr = ph - 0.3
    styk(S, Z, 'nawierzchnia', (px0, px1, py0, py1, 5.0))
    dach = polac(px0, px1, py0, py1, 1.2)
    styk(S, zr, 'dach', *[(a, b, ty0, ty1, 3.5) for a, b in ns['SKRZ']], granice=dach)
    cx, cy, r, h = ns['LAD']
    pas_cienia(S, C.kolo(cx, cy, r, 64), zr + 0.016, 'dach', dach)
    schodki(S, cx, cy + r - 0.02, (0, 1), zr, zr + h)
    siatka_ochronna(S, cx, cy, r, zr + h, 90)
    a, b = ns['DRZWI']
    pochwyty(S, a, b, py0, Z, 3)
    ky0, jezdnia = ns['KY0'], Z + 0.10
    for x in ns['SLUPY_X']:                                 # odboje przy słupach wiaty, ładowarki karetek przy ścianie
        for s in (-1, 1):
            D_.pacholek(S, x + s * 1.4, ky0 + 0.55, jezdnia)
        D_.szafka(S, x, py0 - 0.62, jezdnia, w=0.9, d=0.5, h=1.55)
        S.rura([(x + 0.2, py0 - 0.88, jezdnia + 1.1), (x + 0.24, py0 - 1.02, jezdnia + 0.95), (x + 0.3, py0 - 1.04, jezdnia + 0.5), (x + 0.42, py0 - 1.02, jezdnia + 0.32),
                (x + 0.54, py0 - 1.0, jezdnia + 0.5), (x + 0.58, py0 - 0.9, jezdnia + 1.0)], 0.022, mat='rama', mn=6)
    for xc in ns['STAN_X']:
        for s in (-1, 1):                                   # ograniczniki kół
            S.box(xc + s * 1.15 - 0.75, xc + s * 1.15 + 0.75, py0 - 3.75, py0 - 3.55, jezdnia, jezdnia + 0.14, 'beton')
        D_.krata_sciekowa(S, xc, ky0 - 5.25, Z + 0.004, 8.0, 0.4, 0, 40)
    for x, y in ((-30.0, -21.0), (-30.0, -38.0), (32.0, -40.0), (-46.5, 30.0)):
        D_.studzienka(S, x, y, Z)
    D_.wlaz(S, -14.0, 11.0, zr)
    for a, b in ns['SKRZ']:
        D_.wlaz(S, a + 22.5, ty0 + 19.0, th - 0.3)


def komisariat(S):
    g = lambda *n: [ns[k] for k in n]
    bx0, bx1, by0, by1, bh, sx0, sx1, sy0, sy1, sh, gy0 = g('BX0', 'BX1', 'BY0', 'BY1', 'B_H', 'SX0', 'SX1', 'SY0', 'SY1', 'S_H', 'GY0')
    styk(S, Z, 'nawierzchnia', (bx0, bx1, by0, by1, 2.5), (sx0, sx1, gy0, sy1, 1.8))
    cx, cy, r, h = ns['LAD']
    styk(S, bh - 0.3, 'dach', (-17.5, -6.5, 9.0, 19.5, 1.2), granice=polac(bx0, bx1, by0, by1, 0.8))
    styk(S, sh - 0.3, 'dach', (cx - r, cx + r, cy - r, cy + r, 0), granice=polac(sx0, sx1, sy0, sy1, 0.8))
    schodki(S, cx + r - 0.02, cy + 2.2, (1, 0), sh - 0.3, sh - 0.3 + h)
    D_.drabina(S, [(bx1, 13.2, sh - 0.3), (bx1, 13.2, bh + 0.9)], [(1, 0, 0)] * 2, kosz=0)
    pochwyty(S, *ns['DRZWI'], by0, Z + ns['SCH_H'], 2)
    for x in ns['BRAMY_X']:
        D_.krata_sciekowa(S, x, gy0 - 0.75, Z + 0.004, ns['BR_W'], 0.36, 0, 26)
    D_.wlaz(S, -9.5, 2.5, bh - 0.3)
    for x, y in ((14.0, -19.0), (-23.6, 20.0)):
        D_.studzienka(S, x, y, Z)


def straz(S):
    g = lambda *n: [ns[k] for k in n]
    gx0, gx1, gy0, gy1, gh, ax0, ax1, ay0, ay1, ah = g('GX0', 'GX1', 'GY0', 'GY1', 'G_H', 'AX0', 'AX1', 'AY0', 'AY1', 'A_H')
    styk(S, Z, 'nawierzchnia', (gx0, gx1, gy0, gy1, 2.5), (ax0, ax1, ay0, ay1, 2.5), (ns['TX0'], ns['TX1'], ns['TY0'], ns['TY1'], 0))
    x0, x1, y0, y1, h = ns['LAD']
    dach = polac(gx0, gx1, gy0, gy1, 1.0)
    pas_cienia(S, C.zaokr(x0, x1, y0, y1, 2.2, 1), gh - 0.3 + 0.016, 'dach', dach)
    styk(S, gh - 0.3, 'dach', *[(a, b, c, d, 0.9) for a, b, c, d in ns['WENT']], granice=dach)
    schodki(S, x1 - 0.02, (y0 + y1) / 2, (1, 0), gh - 0.3, gh - 0.3 + h)
    D_.drabina(S, [(gx1, 8.5, ah - 0.3), (gx1, 8.5, gh + 0.9)], [(1, 0, 0)] * 2, kosz=0)
    pochwyty(S, *ns['A_DRZWI'], ay0, Z, 1)
    for x in ns['BRAMY_X']:
        D_.krata_sciekowa(S, x, gy0 - 0.75, Z + 0.004, ns['BR_W'], 0.36, 0, 34)
    zx, zy = ns['ZB']                                       # drabina na zbiornik: po nodze, potem po płaszczu
    q = math.sqrt(0.5)
    p = lambda R, z: (zx - q * R, zy + q * R, z)
    D_.drabina(S, [p(5.03, Z), p(5.03, 20.0), p(4.25, 21.35)], [(-q, q, 0), (-q, q, 0.25), (-q * 0.6, q * 0.6, 0.9)])
    for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1)):       # stopy nóg na śrubach
        fx, fy = zx + s * ns['ZB_NOGI'], zy + t * ns['ZB_NOGI']
        S.box(fx - 0.5, fx + 0.5, fy - 0.5, fy + 0.5, Z, Z + 0.06, 'metal')
        with uklad(S, (fx, fy, Z + 0.06)):
            D_.sruby(S, [(a * 0.38, b * 0.38, 0) for a in (-1, 1) for b in (-1, 1)], 0.04, 0.05, 'rama')
    for x, y in ((-10.0, -22.5), (33.5, -3.0)):
        D_.studzienka(S, x, y, Z)


def stacja(S):
    g = lambda *n: [ns[k] for k in n]
    hx0, hx1, hy0, hy1 = g('HX0', 'HX1', 'HY0', 'HY1')
    styk(S, Z, 'nawierzchnia', (hx0, hx1, hy0, hy1, 2.8))
    t = ns['DUZY']                                          # śruby na wieńcu włazu dużego zbiornika
    rt, zt = ns['kopula'](t['R'], ns['ZP'] + t['hc'], t['hd'], [0, 20, 38, 54, 68])[-1]
    with uklad(S, (t['x'], t['y'], zt + 0.32)):
        D_.sruby(S, D_.wianek(rt - 0.15, 28), 0.04, 0.05, 'metal')
    D_.drabina(S, [(ns['PX1'], 7.4, Z), (ns['PX1'], 7.4, ns['ZP'] + 0.9)], [(1, 0, 0)] * 2, kosz=2.4)
    for x, y in ((-13.0, -19.0), (-2.0, 0.8)):
        D_.studzienka(S, x, y, Z)


def magazyn(S):
    g = lambda *n: [ns[k] for k in n]
    xw, xe, yf, yb, yp, zd = g('XW', 'XE', 'YF', 'YB', 'YP', 'Z_DACH')
    styk(S, Z, 'nawierzchnia', (xw, xe, yp, yb, 3.5), (xe - 1, ns['AX1'], ns['AY0'], ns['AY1'], 0), (ns['BX0'], ns['BX1'], ns['BY0'], yf + 1, 0))
    w, gl, hp = ns['LAD']
    for x, y in ns['LADOWISKA']:
        styk(S, zd, 'dach', (x - w / 2, x + w / 2, y - gl / 2, y + gl / 2, 0), granice=polac(xw, xe, yf, yb, 1.8, 0.7))
        schodki(S, x, y + gl / 2 - 0.02, (0, 1), zd, zd + hp)
    for x in ns['bramy_x']():
        D_.krata_sciekowa(S, x, yp - 3.35, Z + 0.004, 6.4, 0.4, 0, 30)
    D_.drabina(S, [(-30.0, yb, Z), (-30.0, yb, ns['H_DACH'] + 0.9)], [(0, 1, 0)] * 2, kosz=2.4)
    D_.wlaz(S, 6.5, 38.0, zd)
    L, wk, hk = ns['KONT']                                  # okucia naroży i drzwi kontenerów
    for x0, y0, os_, poz in ns['KONTENERY']:
        x1, y1 = (x0 + L, y0 + wk) if os_ == 'X' else (x0 + wk, y0 + L)
        for k, m in enumerate(poz):
            z = Z + k * hk
            for x in (x0, x1):
                for y in (y0, y1):
                    for zz in (z, z + hk - 0.22):
                        S.box(min(x, x + (0.24 if x == x0 else -0.24)) - (0.03 if x == x0 else -0.0), max(x, x + (0.24 if x == x0 else -0.24)) + (0.03 if x == x1 else 0.0),
                              min(y, y + (0.24 if y == y0 else -0.24)) - (0.03 if y == y0 else 0.0), max(y, y + (0.24 if y == y0 else -0.24)) + (0.03 if y == y1 else 0.0),
                              zz, zz + 0.22, 'rama', dol='rama', b=0)
            front, c = ((-1, 0), (x0, (y0 + y1) / 2)) if os_ == 'X' else ((0, -1), ((x0 + x1) / 2, y0))
            with uklad(S, (c[0], c[1], z), front=front):    # dwa skrzydła: ramki, cztery rygle z obejmami i klamki
                for s in (-1, 1):
                    a, b = min(s * 0.05, s * (wk / 2 - 0.3)), max(s * 0.05, s * (wk / 2 - 0.3))
                    D_.ramka(S, a, b, 0.3, hk - 0.3, 0.09, 0.05, m)
                    for q in (0.32, 0.72):
                        x = a + (b - a) * q
                        S.rura([(x, -0.09, 0.16), (x, -0.09, hk - 0.16)], 0.03, mat='metal' if m != 'metal' else 'rama', kap0=True, kap1=True, mn=6)
                        for zz in (0.34, 1.3, 2.6, hk - 0.34):
                            S.box(x - 0.07, x + 0.07, -0.13, 0.0, zz - 0.04, zz + 0.04, 'rama', dol='rama', bez='N', b=0)
                        S.box(x - 0.02, x + 0.34, -0.15, -0.11, 1.18, 1.25, 'rama', dol='rama', b=0)


DODATKI = {'szpital': szpital, 'komisariat': komisariat, 'straz-pozarna': straz, 'stacja-mediow': stacja, 'magazyn': magazyn}
S = Blisko()
CZESCI = ns.get('CZESCI') or [(n, ns[n]) for n in ('plac', 'hala', 'budki', 'zbiorniki', 'estakada', 'lampy', 'dach', 'suwnica', 'kontenery') if n in ns]
for nazwa, fn in CZESCI:
    p = S.trojkaty()
    fn(S, True)
    S.M = None
    print('BLISKO %-10s %6d' % (nazwa, S.trojkaty() - p))
odboje(S)
if NAZWA in DODATKI:
    DODATKI[NAZWA](S)
bpy.ops.wm.read_factory_settings(use_empty=True)
wy = os.path.join(ODDANIE, os.path.basename(PACZKA))
os.makedirs(wy, exist_ok=True)
RUCHOME = ns['RUCHOME'] if 'RUCHOME' in ns else ns['B'].ruchome        # w grze stoją, więc idą do jednej siatki
for nazwa, siatka, poz, kat in [(NAZWA, S, Vector((0, 0, 0)), 0.0)] + [(n, s, Vector(p), k) for n, s, p, k, *_ in RUCHOME]:
    o = siatka.gotowa(nazwa, _material)
    o.location, o.rotation_euler = poz, (0, 0, math.radians(kat))
    bpy.context.scene.collection.objects.link(o)
    print('BLISKO część %s %d' % (nazwa, _tr(o)))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(wy, NAZWA + '-blisko.glb'), export_format='GLB', use_selection=True, export_apply=True, export_extras=True, export_yup=True,
                          export_cameras=False, export_lights=False, export_animations=False)
shutil.copyfile(os.path.join(PACZKA, NAZWA + '.json'), os.path.join(wy, NAZWA + '.json'))
