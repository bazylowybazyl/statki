# NOŚNIKI PROPAGANDY Terra Novy: ekran na wieży i projektor hologramu, po trzy poziomy szczegółu.
#   blender -b --factory-startup --threads 2 --python-exit-code 1 --python scripts/blender/propaganda/nosniki.py -- assets/propaganda/nosniki.glb [Wieza|Projektor]
# Wymiary ekranu (SZER, WYS, DOL, PROMIEN, LICO) powtarza src/3d/propaganda/nosniki.js — powierzchnię, która świeci, buduje gra.
import sys, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from warsztat_prop import *
from math import sin, cos, pi

SZER, WYS, DOL, PROMIEN, LICO = 800, 450, 440, 1700, 0
kuznia = mat('PROP • godło kuźni', (1, .42, .06)); KODY[kuznia] = .89
GORA = DOL + WYS; WZ = DOL - 330      # ekran stoi ponad dachami dzielnicy; WZ podnosi mocowania razem z nim


def szer_pylonu(z):
    return .62 + 1.02 * math.exp(-max(z, 0) / 92) - .10 * max(0, z - 300) / 560


def pylon(s, L):
    x0, y0 = s * 222, -92
    prof = owal(47, 60, 24, 6 if L == 0 else 3 if L == 1 else 1)
    pas = [20] + [20 + i * 46 for i in range(1, 21)]
    szczyt = 940
    if L == 2:
        w = [20, 70, 150, 320, szczyt]
        loft(prof, [(z, szer_pylonu(z), szer_pylonu(z), x0, y0) for z in w], porcelain); return
    for i, z in enumerate(pas[:-1]):
        z1 = min(pas[i + 1], szczyt) - 2.6; n = 3 if L == 0 and i < 4 else 1
        lv = [z + (z1 - z) * j / n for j in range(n + 1)]
        m = champagne if i in (6, 12) else porcelain
        loft(prof, [(q, szer_pylonu(q), szer_pylonu(q), x0, y0) for q in lv], m)
        k = szer_pylonu(z1)
        loft(prof, [(z1 - .2, k * .955, k * .955, x0, y0), (z1 + 2.8, k * .955, k * .955, x0, y0)], graphite)
        if L == 0:
            # żebro mosiężne z przodu, pionowa listwa światła w rowku od zewnątrz, blachy techniczne z tyłu
            ky = y0 + 60 * szer_pylonu(z) ; ky1 = y0 + 60 * szer_pylonu(z1)
            beam((x0, ky + .4, z), (x0, ky1 + .4, z1), 9 * k, brass, 4.2)
            for t in (-1, 1): beam((x0 + t * 11 * k, ky - .1, z + 2), (x0 + t * 11 * k, ky1 - .1, z1 - 2), 2.4, graphite, 2)
            ex = x0 + s * 47 * szer_pylonu(z); ex1 = x0 + s * 47 * szer_pylonu(z1)
            beam((ex + s * .3, y0 + 4, z + 3), (ex1 + s * .3, y0 + 4, z1 - 3), 5.2, graphite, 1.6)
            beam((ex + s * 1.0, y0 + 4, z + 5), (ex1 + s * 1.0, y0 + 4, z1 - 5), 1.7, strip, 1.2)
            if i % 3 == 1:
                b = y0 - 60 * szer_pylonu((z + z1) / 2)
                block(x0, b - .8, z + 7, 44 * k, 5, 29, vent, 3, 1.2)
                for q in range(3): block(x0, b - 3.8, z + 11 + q * 8, 39 * k, 2, 3.4, steel)
            if i % 4 == 2:
                gx = x0 + s * 50 * k
                block(gx + s * 5, y0 - 22, z + 6, 16, 26, 1.6, steel, 2)
                for q in range(4): block(gx + s * 12, y0 - 34 + q * 8, z + 7.4, .7, .7, 7, steel)
                line([(gx + s * 12, y0 - 34, z + 14.4), (gx + s * 12, y0 - 10, z + 14.4)], .7, brass)
                block(gx + s * 1.2, y0 - 22, z + 7.4, 2, 9, 13, glazing)
                block(gx + s * 2.2, y0 - 22, z + 21, 2.2, 12, 1.6, strip)
        elif i % 2 == 0:
            beam((x0, y0 + 60 * szer_pylonu(z) + .4, z), (x0, y0 + 60 * szer_pylonu(z1) + .4, z1), 9 * k, brass, 4.2)
    k = szer_pylonu(szczyt)
    loft(prof, [(szczyt - 5, k * 1.07, k * 1.07, x0, y0), (szczyt + 5, k * 1.07, k * 1.07, x0, y0)], brass)
    loft(prof, [(szczyt + 5, k * .98, k * .98, x0, y0), (szczyt + 26, k * .55, k * .55, x0, y0)], porcelain)
    if L == 0:
        drum(x0, y0, szczyt + 24, 13, 7, graphite, 20); drum(x0, y0, szczyt + 31, 10, 2.4, strip, 20); drum(x0, y0, szczyt + 33.4, 12, 4, brass, 20)
    beam((x0, y0, szczyt + 24), (x0, y0, szczyt + 104), 4, steel, 4, 8 if L == 0 else 4)
    drum(x0, y0, szczyt + 104, 2.6, 5, czerwone, 8)
    if L == 0:
        for q, r in ((44, 15), (62, 11), (78, 7)): drum(x0, y0, szczyt + q, r, 1.4, steel, 14); drum(x0 + s * r * .7, y0, szczyt + q + 1.4, 1.5, 6, brass, 8)


def trzon(L):
    """Trzon środkowy: szyb z biurami nadawców i windami, widoczny z tyłu i pod ekranem."""
    prof = owal(58, 36, 18, 4 if L == 0 else 2)
    if L == 2: loft(prof, [(20, 1, 1, 0, -104), (832 + WZ, 1, 1, 0, -104)], glazing); return
    z = 20
    while z < 822 + WZ:
        h = min(52, 832 + WZ - z)
        loft(prof, [(z, .965, .965, 0, -104), (z + h - 5, .965, .965, 0, -104)], glazing)
        loft(prof, [(z + h - 5, 1.03, 1.03, 0, -104), (z + h, 1.03, 1.03, 0, -104)], champagne if int(z / 52) % 3 else brass)
        if L == 0:
            for t in (-1, 1):
                for q in (-1, 1): block(t * 57, -104 + q * 20, z, 3.2, 5, h - 4, porcelain)
            for q in (-34, 0, 34): block(q, -140.6, z, 3, 3, h - 4, porcelain)
        z += h
    loft(prof, [(832 + WZ, 1.05, 1.05, 0, -104), (846 + WZ, .8, .8, 0, -104)], porcelain)
    if L == 0:
        for q in range(7): drum(-30 + q * 10, -104, 846 + WZ, 3.4, 9 + (q % 3) * 4, steel, 10)


def cokol(L):
    n = 6 if L == 0 else 2
    roundbox(0, -40, -34, 660, 372, 44, slab, 92, n)
    roundbox(0, -40, 10, 612, 326, 6, bone, 80, n)
    roundbox(0, -40, 16, 560, 280, 8, porcelain, 66, n)
    if L == 2: return
    for z, w, d, r in ((9.0, 616, 330, 82), (15.0, 564, 284, 68)): roundbox(0, -40, z, w, d, 1.3, strip, r, n)
    # hala wejściowa pod ekranem
    prof = owal(150, 44, 40, 6 if L == 0 else 3)
    loft(prof, [(24, 1, 1, 0, -40), (52, 1, 1, 0, -40)], glazing); loft(prof, [(52, 1.06, 1.1, 0, -40), (57, 1.09, 1.16, 0, -40)], porcelain)
    loft(prof, [(57, 1.0, 1.02, 0, -40), (58.6, 1.0, 1.02, 0, -40)], strip); loft(prof, [(58.6, .98, .98, 0, -40), (74, .84, .7, 0, -46)], porcelain)
    if L: return
    for i in range(15):
        x = -140 + i * 20
        if abs(x) < 122: block(x, 3.6, 24, 2.6, 3, 28, porcelain)
    block(0, 6, 24, 34, 8, 20, graphite, 2, 1); block(0, 9.6, 26, 26, 2, 15, soft); block(0, 14, 45, 44, 24, 2.4, brass, 4, .8)
    for s in (-1, 1):
        # stacje zasilania po obu stronach: transformatory, chłodnie, szynoprzewody do pylonów
        block(s * 262, -128, 24, 56, 84, 22, bone, 7, 2); block(s * 262, -128, 46, 48, 76, 4, champagne, 6, 1.5)
        for j in range(3):
            y = -154 + j * 26
            drum(s * 262, y, 50, 9, 13, steel, 18); drum(s * 262, y, 63, 7, 2.4, brass, 18)
            for q in range(6): a = q * pi / 3; beam((s * 262 + 8.6 * cos(a), y + 8.6 * sin(a), 51), (s * 262 + 8.6 * cos(a), y + 8.6 * sin(a), 61), 1.4, graphite, 1.4)
            line([(s * 262 - s * 9, y, 57), (s * 242, y, 57), (s * 236, y * .55 - 42, 76)], 3.2, brass, 3.2, 8)
        block(s * 289.6, -128, 28, 2, 70, 13, vent); block(s * 262, -85.4, 24, 40, 1.6, 2.4, signal); block(s * 262, -170.4, 24, 40, 1.6, 2.4, signal)
        for j in range(5): drum(s * (170 + j * 24), 82, 24, 2.2, 5, graphite, 10); drum(s * (170 + j * 24), 82, 29, 3.2, 1.8, polar, 10)
        for j in range(8): block(s * 292, 60 - j * 22, 10, 1.1, 1.1, 9, steel)
        line([(s * 292, 60, 18.4), (s * 292, -94, 18.4)], .9, brass)
    for i in range(6): block(0, 104 + i * 9, 21 - i * 3.6, 150 - i * 2, 9, 3.4, bone)
    for i in range(9): drum(-96 + i * 24, 92, 16, 3, 1.4, slab, 12); drum(-96 + i * 24, 92, 17.4, .8, 13, steel, 6); drum(-96 + i * 24, 92, 30, 2.2, 2.2, strip, 8)


def obudowa(L):
    """Rama ekranu: porcelana, mosiężna krawędź, czarna szczelina; wygięta razem z ekranem."""
    od = len(V); kol = 16; mod = SZER / kol; ram = 26; gl = 40
    if L == 2:
        for i in range(8):
            x = -SZER / 2 + (i + .5) * 100
            block(x, -20, DOL - ram, 100.4, 30, WYS + 2 * ram, grzbiet)
            block(x, -16, DOL - ram - 8, 100.4, gl, ram + 5, porcelain); block(x, -16, GORA + 3, 100.4, gl, ram, porcelain)
        for s in (-1, 1): block(s * (SZER / 2 + 3 + ram / 2), -16, DOL - ram - 8, ram, gl, WYS + 2 * ram + 11, porcelain)
        wygnij(od, PROMIEN); return
    for i in range(kol):
        x = -SZER / 2 + (i + .5) * mod; w = mod - (.9 if L == 0 else 0)
        block(x, -9, DOL - 4, mod + .2, 8, WYS + 8, void)                                   # głębia szczeliny wokół obrazu
        if L == 0:
            for j in range(9):
                z = DOL + j * 50
                block(x, -21, z + .8, 48.6, 16, 48.4, grzbiet, 2.4, 1.6)
                block(x, -30.4, z + 7, 38, 3.4, 34, vent if (i + j) % 3 else graphite, 2, .8)
                if (i * 5 + j * 3) % 4 == 0:
                    for q in range(4): block(x - 13 + q * 8.6, -33.4, z + 11, 3, 4, 26, steel)
                block(x + 19.8, -31.6, z + 42, 2.4, 1.6, 1.4, aqua)
        else: block(x, -20, DOL - 2, mod + .1, 22, WYS + 4, grzbiet)
        for z0, h, dol in ((GORA + 4, ram, 0), (DOL - 4 - ram - 12, ram + 12, 1)):
            block(x, -15, z0, w, gl, h, porcelain, 0, 3.4 if L == 0 else 0)
            zz = z0 + h if dol else z0
            block(x, 2.5, zz - (3.6 if dol else 0), mod + .1, 9, 3.6, brass)                  # mosiężna krawędź przy obrazie
            if L == 0:
                block(x, 5.4, z0 + h * .5 - 1, w - 4, 1.4, 2, graphite)
                block(x, -15, z0 + (h if not dol else -1.6), w - 8, 14, 1.6, champagne)
                block(x, 5.6, z0 + h * .5 - .5, w - 9, 1.4, 1, strip)
                if dol:
                    for q in range(6): block(x - 17.5 + q * 7, 5.5, z0 + 3.4, 3.8, 1.2, 10, vent)
                    block(x, 14, z0 + 1, mod + .1, 17, 1.5, steel)                              # pomost obsługi z poręczą
                    for q in range(4): block(x - 18.75 + q * 12.5, 21.6, z0 + 2.4, .6, .6, 6.4, steel)
                    beam((x - mod / 2, 21.6, z0 + 8.8), (x + mod / 2, 21.6, z0 + 8.8), .8, brass)
                    if i % 2 == 0: beam((x, 4, z0 - 9), (x, 20, z0 + 1), 1.8, steel)
    wys = WYS / 9
    for s in (-1, 1):
        xs = s * (SZER / 2 + 4 + ram / 2)
        for j in range(9 if L == 0 else 3):
            hh = wys if L == 0 else WYS / 3; z = DOL + j * hh
            block(xs, -15, z + .4, ram, gl, hh - .8, porcelain, 0, 3.2 if L == 0 else 0)
            block(s * (SZER / 2 + 3), 2.5, z, 3.6, 9, hh, brass)
            if L == 0:
                block(xs, 5.5, z + 4, 2, 1.4, hh - 8, graphite); block(xs, 5.8, z + 5, 1, 1.4, hh - 10, strip)
                block(xs + s * (ram / 2 + .6), -15, z + 5, 1.6, 7, hh - 10, graphite); block(xs + s * (ram / 2 + 1.3), -15, z + 6.4, 1.2, 1.8, hh - 12.8, aqua)
                if j % 3 == 1: block(xs + s * (ram / 2 + 2), -28, z + 12, 5, 12, 22, champagne, 2, 1)
        for zc, wzr in ((GORA + 4 + ram / 2, 1), (DOL - 4 - (ram + 12) / 2, -1)):                 # narożniki: tarcza z mosiądzu i śruby
            hz = ram if wzr > 0 else ram + 12
            pion(xs, -14, zc, ram + 9, gl + 5, hz + 7, champagne, 9)
            if L == 0:
                pion(xs, 9.4, zc, ram - 3, 3, hz - 6, brass, 6)
                for a in (-1, 1):
                    for b in (-1, 1): cyl_y(xs + a * 7.4, 11.6, zc + b * (hz / 2 - 8), 1.7, 2, graphite, 10)
                cyl_y(xs, 11.8, zc, 4.4, 2, enamel, 20)
    wygnij(od, PROMIEN)


def mocowania(L):
    if L == 2:
        for s in (-1, 1): block(s * 222, -56, 540 + WZ, 40, 30, 60, graphite)
        return
    for z in (392 + WZ, 560 + WZ, 728 + WZ):
        for s in (-1, 1):
            block(s * 205, -52, z - 13, 62, 26, 26, graphite, 5, 2); block(s * 205, -37.5, z - 9, 48, 6, 18, brass, 3, 1)
            if L == 0:
                for q in (-1, 1): cyl_y(s * 205 + q * 21, -58, z, 6.5, 42, steel, 16); beam((s * 205 + q * 26, -46, z - 12), (s * 205 + q * 60, -44, z - 54), 4.6, steel, 4.6, 8)
    for z in ((180, 300 + WZ, 476 + WZ, 644 + WZ, 812 + WZ) if L == 0 else (180, 300 + WZ, 812 + WZ)):                                     # poprzeczne kratownice między pylonami
        for y in (-74, -128):
            for h in (0, 20): beam((-190, y, z + h), (190, y, z + h), 5, steel, 5, 6 if L == 0 else 4)
            if L == 0:
                for i in range(12):
                    x = -190 + i * 380 / 12
                    beam((x, y, z + (0 if i % 2 else 20)), (x + 380 / 12, y, z + (20 if i % 2 else 0)), 2.6, steel, 2.6)
        if L == 0:
            for i in range(13): x = -190 + i * 380 / 12; beam((x, -74, z), (x, -128, z), 2.2, steel)
            block(0, -101, z + 20.5, 376, 20, 1.4, titan)
    if L == 0:                                                                                      # główne kable zasilania ekranu
        for s in (-1, 1):
            for j in range(4):
                x = s * (86 + j * 9)
                line([(x, -82, 58), (x, -70, 120 + j * 6), (x, -58, DOL + j * 4), (x, -44, DOL + 42 + j * 5)], 4.4, graphite if j % 2 else brass, 4.4, 8)


def korona(L):
    """Mosiężny łuk pod godło nad ekranem; samo godło jest osobnym modelem (`godlo_nosnika`), bo zależy od frakcji."""
    z0 = GORA + 30
    if L < 2:
        n = 24 if L == 0 else 10; p = []
        for i in range(n + 1):
            t = -1 + 2 * i / n; p.append((t * 215, -8 - 14 * t * t, z0 + 34 * (1 - t * t)))
        for a, b in zip(p, p[1:]): beam(a, b, 12, porcelain, 9); beam((a[0], a[1] + 5.2, a[2]), (b[0], b[1] + 5.2, b[2]), 2.6, brass, 2)
        if L == 0:
            for i in range(2, n - 1, 2): x, y, z = p[i]; beam((x, y, z0 - 3), (x, y, z - 4), 3.4, steel, 3.4)
    else: beam((-150, -10, z0 + 12), (150, -10, z0 + 12), 26, porcelain, 10)
    if L == 0:
        cyl_y(0, 1, z0 + 112, 45, 5, porcelain, 48)
        for s in (-1, 1): beam((s * 24, -8, z0 + 26), (s * 30, -2, z0 + 84), 7, brass, 6)
        beam((0, -10, z0 + 30), (0, -2, z0 + 76), 14, porcelain, 8)


def godlo_nosnika(frakcja):
    """Znak frakcji nad ekranem wieży, w miejscu wieńca z `korona`."""
    od = len(V)
    if frakcja == 'terra_nova': znak(0, 0, 0, 176, enamel); cyl_y(0, 7.4, 0, 27, 3, patina, 40); cyl_y(0, 9.4, 0, 24.5, 3, enamel, 40)
    else:
        # Mars: zębaty sześciokąt kuźni, krąg planety i młot (te same proporcje co `polaGodlaMars` w tasma.js)
        h = 150; r6 = lambda r, t: r / max(.5, cos(((t + pi / 6) % (pi / 3)) - pi / 6)); n = 108; pas = []
        for i in range(n):
            t = 2 * pi * i / n; zab = .032 if abs(((t / (pi / 9)) % 1) - .5) * 2 > .62 else 0; pas.append((t, r6(.335, t) * h, r6(.43 - zab, t) * h))
        for (t0, a0, b0), (t1, a1, b1) in zip(pas, pas[1:] + pas[:1]):
            q = [(cos(t0) * a0, sin(t0) * a0), (cos(t0) * b0, sin(t0) * b0), (cos(t1) * b1, sin(t1) * b1), (cos(t1) * a1, sin(t1) * a1)]; v = [(x, y, z) for y in (-7, 7) for x, z in q]; emit(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (2, 6, 7, 3), (1, 5, 6, 2), (0, 3, 7, 4)], kuznia)
        for i in range(40):
            t0, t1 = pi + pi * .92 * (i / 40 - .5) * 1.25 - pi / 2 + pi, pi + pi * .92 * ((i + 1) / 40 - .5) * 1.25 - pi / 2 + pi; beam((cos(t0) * .225 * h, 0, sin(t0) * .225 * h), (cos(t1) * .225 * h, 0, sin(t1) * .225 * h), .044 * h, kuznia, 9)
        block(0, 0, -.26 * h, .068 * h, 12, .42 * h, enamel, 2, 1); block(0, 0, .123 * h, .30 * h, 14, .124 * h, enamel, 3, 2); block(0, 0, .15 * h, .44 * h, 10, .07 * h, enamel, 3, 2)
    for i in range(od, len(V)): x, y, z = V[i]; V[i] = (x, y + 4, z + GORA + 30 + 112)
    return model(f'Godlo-{frakcja}', 60)


def skrzydla(L):
    """Trzy porcelanowe lotki po każdej stronie ekranu — złożone skrzydła godła."""
    kr = 18 if L == 0 else 7 if L == 1 else 3
    for s in (-1, 1):
        for i, (dol, gora, x0, x1, szer) in enumerate(((DOL - 128, GORA + 92, 436, 520, 74), (DOL - 92, GORA - 26, 474, 596, 62), (DOL - 50, GORA - 156, 508, 652, 50))):
            pk = []
            for j in range(kr + 1):
                t = j / kr; w = szer * (math.sin(pi * min(1, .16 + t * .84)) ** .62) * (1 - .30 * t) + 3
                pk.append((s * (x0 + (x1 - x0) * t ** 2.1), -52 - i * 13 - 34 * t * t, dol + (gora - dol) * t, w))
            for j, ((ax, ay, az, aw), (bx, by, bz, bw)) in enumerate(zip(pk, pk[1:])):
                # przekrój soczewki: krawędź natarcia z przodu, grubość 9 m, szeroko w głąb i na zewnątrz
                def prz(x, y, z, w): return [(x + s * w * .5, y - w * .42, z), (x + s * w * .06 + s * 4.5, y - 2, z), (x - s * w * .42, y + w * .22, z), (x + s * w * .02 - s * 4.5, y - 9, z)]
                v = prz(ax, ay, az, aw) + prz(bx, by, bz - (.9 if L == 0 else 0), bw)
                f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)]
                emit(v, f if s > 0 else [q[::-1] for q in f], champagne if j % 6 == 5 and L == 0 else porcelain)
                if L < 2:
                    e = lambda x, y, z, w: (x - s * w * .42, y + w * .22 + .6, z)
                    beam(e(ax, ay, az, aw), e(bx, by, bz, bw), 3.6, brass, 3)
                if L == 0 and 0 < j < kr - 1:
                    e = lambda x, y, z, w: (x - s * w * .16, y + w * .115 + 1.3, z)
                    beam(e(ax, ay, az, aw), e(bx, by, bz, bw), 1.7, strip, 1.4)
        if L < 2:                                                                                  # wsporniki lotek do ramy
            for z in ((DOL + 30, DOL + 180, DOL + 330) if L == 0 else (DOL + 180,)):
                beam((s * 424, -66, z), (s * 560, -96, z + 34), 8, graphite, 6, 8 if L == 0 else 4)
                if L == 0: beam((s * 424, -66, z - 22), (s * 520, -88, z + 22), 4.4, steel, 4.4, 8); drum(s * 430, -66, z - 26, 7, 40, brass, 14)


def wieza(L):
    cokol(L); trzon(L); skrzydla(L)
    for s in (-1, 1): pylon(s, L)
    mocowania(L); obudowa(L); korona(L)
    return model(f'Wieza-{L}', 110)


def projektor(L):
    """Plac z projektorem: rozchylona korona ośmiu porcelanowych płatków z soczewkami wokół głównej czaszy."""
    n = 64 if L == 0 else 28 if L == 1 else 12
    for z, r, h, m in ((-34, 262, 44, slab), (10, 244, 5, bone), (15, 226, 6, porcelain)): drum(0, 0, z, r, h, m, n)
    if L < 2:
        drum(0, 0, 9, 246, 1.2, strip, n); drum(0, 0, 14, 228, 1.2, strip, n)
        for r, h, m in ((150, 10, champagne), (138, 17, graphite), (126, 20, brass), (117, 22, void)): drum(0, 0, 21, r, h, m, n)
        drum(0, 0, 43, 112, 16, glazing, n, 66); drum(0, 0, 59, 64, 3, brass, n); drum(0, 0, 62, 56, 1.6, aqua, n); drum(0, 0, 63.6, 46, 9, graphite, n, 30); drum(0, 0, 72.6, 27, 2, aqua, n)
    else: drum(0, 0, 21, 145, 20, champagne, n); drum(0, 0, 41, 112, 20, graphite, n, 60); drum(0, 0, 61, 54, 3, aqua, n)
    for i in range(8):
        a = (i + .5) * pi / 4; od = len(V)
        kr = 12 if L == 0 else 5 if L == 1 else 2; pk = []
        for j in range(kr + 1):
            t = j / kr; pk.append((164 + 62 * t + 40 * t * t, 21 + 118 * t ** 1.35, 50 * (1 - .62 * t), 17 * (1 - .55 * t)))
        for (r0, z0, w0, g0), (r1, z1, w1, g1) in zip(pk, pk[1:]):
            nx, nz = z1 - z0, -(r1 - r0); q = math.hypot(nx, nz); nx /= q; nz /= q
            v = []
            for r, z, w, g in ((r0, z0, w0, g0), (r1, z1, w1, g1)):
                v += [(r + nx * d * g, y * w, z + nz * d * g) for d, y in ((-.5, -.5), (.5, -.36), (.5, .36), (-.5, .5))]
            emit(v, [(0, 1, 2, 3), (7, 6, 5, 4)] + [(k + 4, (k + 1) % 4 + 4, (k + 1) % 4, k) for k in range(4)], porcelain)
            if L == 0:
                d = -.5; beam((r0 + nx * d * g0, 0, z0 + nz * d * g0), (r1 + nx * d * g1, 0, z1 + nz * d * g1), w0 * .16, brass, 2)
                for s in (-1, 1): beam((r0 + nx * d * g0, s * w0 * .3, z0 + nz * d * g0), (r1 + nx * d * g1, s * w1 * .3, z1 + nz * d * g1), 1.3, strip, 1.3)
        r, z, w, g = pk[-1]
        block(r - 2, 0, z - 6, 20, 26, 15, graphite, 4, 2); drum(r - 9, 0, z + 9, 8, 4, brass, 16 if L == 0 else 8); drum(r - 9, 0, z + 13, 6.4, 1.6, aqua, 16 if L == 0 else 8)
        if L == 0:
            block(176, 0, 21, 46, 62, 11, champagne, 8, 3); block(200, 0, 21, 10, 40, 20, graphite, 3, 1.4)
            for s in (-1, 1):
                line([(204, s * 24, 30), (178, s * 26, 36), (148, s * 18, 34)], 4, brass, 4, 8); drum(214, s * 31, 21, 5, 12, steel, 12); drum(214, s * 31, 33, 3.6, 2, polar, 12)
                beam((190, s * 14, 32), (222, s * 9, 66), 5, steel, 5, 8)
        c, s_ = cos(a), sin(a)
        for k in range(od, len(V)): x, y, zz = V[k]; V[k] = (x * c - y * s_, x * s_ + y * c, zz)
    if L == 0:
        for i in range(48):
            a = i * pi / 24; x, y = cos(a), sin(a)
            beam((x * 119, y * 119, 43), (x * 136, y * 136, 40), 3.2, brass, 5)
            if i % 2: drum(x * 234, y * 234, 15, .8, 11, steel, 6); drum(x * 234, y * 234, 26, 2, 2, strip, 8)
        for i in range(4):
            a = i * pi / 2; c, s_ = cos(a), sin(a); od = len(V)
            block(238, 0, -4, 62, 74, 34, bone, 9, 3); block(238, 0, 30, 52, 64, 4, champagne, 7, 1.4)
            for j in (-1, 0, 1): drum(238, j * 20, 34, 7.4, 11, steel, 16); drum(238, j * 20, 45, 5.6, 2, brass, 16)
            block(269.4, 0, 2, 2, 54, 20, vent); block(238, 37.6, 0, 40, 1.4, 2.6, signal); block(238, -37.6, 0, 40, 1.4, 2.6, signal)
            for j in (-1, 1): line([(214, j * 20, 40), (190, j * 16, 32), (152, j * 10, 32)], 5, graphite, 5, 8)
            for k in range(od, len(V)): x, y, zz = V[k]; V[k] = (x * c - y * s_, x * s_ + y * c, zz)
    return model(f'Projektor-{L}', 90)


if __name__ == '__main__':
    arg = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
    co = arg[1:] or ['Wieza', 'Projektor', 'Godlo']
    ob = [f(L) for n, f in (('Wieza', wieza), ('Projektor', projektor)) if n in co for L in range(3)] + [godlo_nosnika(f) for f in ('terra_nova', 'mars_yards') if 'Godlo' in co]
    zapisz(ob, Path(arg[0]).resolve())
