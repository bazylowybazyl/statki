# PYLONY: podpory szyn, które schodzą przez komorę, ramię iglicy i pylony zejścia pod Bramą. Jeden język z chwytakami platform „Struny”: zwężany trzon
# z wpuszczoną lampą, stopa na kotwach, a u góry siodło, które obejmuje szynę dwoma łukami.
#   podpora-szyny     lira: dwie nogi rozchylone pod klingę szeroką na kilometr      podpora-kolejki   jedna noga pod małą klingą
# Osie: x wzdłuż toru, y w poprzek, h od posadzki; model ma 1000 m, gra rozciąga trzon (h od 60 do 740) tak jak `rampa-podpora`.
# Wysokość dla szyny o pochyleniu a: z osi − (spód + WALEK) / cos a + WALEK + 4 − posadzka. Walec siedzi w korycie siodła: wystaje z niego tylko tyle, żeby dotknąć
# szyny przy każdym jej pochyleniu (do 32° wielka klinga, 39° mała), a łuki stoją poza jej przekrojem.
import numpy as np
from narz_lewa import *

WALEK = 54.0                                         # promień łożyska w siodle


def _przekroj(a, b, g):
    """Przekrój trzonu (x, na zewnątrz): zaokrąglony klin z rowkiem na lampę od strony zewnętrznej i barwy krawędzi."""
    return np.array([(a, -b * .50), (a, b * .42), (a * .60, b), (g, b), (g * .72, b * .78), (-g * .72, b * .78), (-g, b), (-a * .60, b), (-a, b * .42), (-a, -b * .50), (-a * .56, -b), (a * .56, -b)])


_BARWY_TRZONU = (PORC, PORC, KOSC, MOS, CIEPLO_S, MOS, KOSC, PORC, PORC, KOSC, KOSC, KOSC)


def trzon_lampa(C, a, b, s=1, g=9.0, barwy=_BARWY_TRZONU, od_lampy=1, do_lampy=1):
    """Trzon po krzywej `C` (x, y, h) o połowach grubości `a` (wzdłuż toru) i `b` (w poprzek); lampa po stronie `s`, bez pierwszych i ostatnich przęseł."""
    n = len(C); U, N = np.tile((1.0, 0, 0), (n, 1)), np.tile((0.0, s, 0), (n, 1)); R.loft(C, U, N, lambda i: _przekroj(a[i], b[i], g), lambda i, j: GRA if j == 4 and not od_lampy <= i < n - 1 - do_lampy else barwy[j % 12], 30, (False, False))


def _pierscienie(st, m, e=3.2, n=16, y0=0.0):
    """Bryła z pierścieni [(h, półoś x, półoś y, barwa do następnego)]: stopy i głowice bez kantów."""
    t = 2 * math.pi * np.arange(n) / n; c, s = np.cos(t), np.sin(t); k = lambda v: np.sign(v) * np.abs(v) ** (2 / e); P = np.array([np.column_stack([a * k(c), y0 + b * k(s), np.full(n, h)]) for h, a, b, *_ in st]); sr = np.array((0, y0))
    siec_ku(P, lambda i, j: st[i][3] if len(st[i]) > 3 else m, lambda q: np.column_stack([q[:, :2] - sr, np.full(len(q), 40.0)]), zv=True, kat=28); wielobok(P[-1], st[-1][3] if len(st[-1]) > 3 else m, (0, 0, 1))


def luk_siodla(P, a, g, y_szyny):
    """Ramię obejmujące szynę: sierp po punktach `P` (y, h), grubość wzdłuż toru `a`, w poprzek `g`; na czubku mosiężna stopka i lampka od strony szyny."""
    C = R.krzywa(np.column_stack([np.zeros(len(P)), P]), 5); n = len(C); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.tile((1.0, 0, 0), (n, 1)); N = np.cross(T, U); zw = N[:, 1] * (C[:, 1] - y_szyny); N *= np.where(zw < 0, -1, 1)[:, None]
    R.loft(C, U, N, lambda i: np.array([(a[i], -g[i] * .35), (a[i] * .8, g[i] * .8), (a[i] * .30, g[i]), (-a[i] * .30, g[i]), (-a[i] * .8, g[i] * .8), (-a[i], -g[i] * .35), (-a[i] * .5, -g[i]), (a[i] * .5, -g[i])]), lambda i, j: (PORC, MOS, KOSC, MOS, PORC, KOSC, GRA, KOSC)[j], 30, (True, True))
    c, k = C[-1], -N[-1]; q = c + k * g[-1] * .8; R.loft([q, q + k * 7], [(1, 0, 0)] * 2, [T[-1]] * 2, lambda i: np.array([(-a[-1] * .8, -15), (a[-1] * .8, -15), (a[-1] * .8, 13), (-a[-1] * .8, 13)]) * (1 - .15 * i), MOS, 10)
    q = C[-2] + N[-2] * (g[-2] + .6); d = T[-2] * 12; e = np.array((a[-2] * .22, 0, 0)); f = [q - d - e, q - d + e, q + d + e, q + d - e]; f = f if np.cross(f[1] - f[0], f[2] - f[0]) @ N[-2] > 0 else f[::-1]; R.dodaj(f, [(0, 1, 2, 3)], K(CIEPLO))


def _walec(pol, x=0.0):
    r = WALEK; g = pol; R.toczenie((x, -g, 1000 - r), (0, 1, 0), [(0, r * .78, GRA), (6, r, PORC), (g * .62 - 9, r, MOS), (g * .62, r, PORC), (g * 1.38, r, MOS), (g * 1.38 + 9, r, PORC), (2 * g - 6, r, GRA), (2 * g, r * .78, MOS)], PORC, 12, 34)


def _koryto(pol, dol, a=80.0, sc=17.0):
    """Koryto walca: policzki sięgają 47 m pod grzbiet, więc pochylona szyna ich nie dotknie; na końcach okrągłe tarcze łożysk."""
    g = 1000 - 49.0; pr = [(-a + 10, dol, KOSC), (-a, dol + 10, PORC), (-a, g - 9, MOS), (-a + 5, g, MOS), (-a + sc, g, GRA), (-a + sc, dol + 22, GLEBIA), (a - sc, dol + 22, GRA), (a - sc, g, MOS), (a - 5, g, MOS), (a, g - 9, PORC), (a, dol + 10, KOSC), (a - 10, dol, KOSC)]
    P = np.stack([np.array([(x, y, h) for y in (-pol, pol)]) for x, h, _ in pr], 1); sr = lambda q: np.stack([np.where(np.abs(q[:, 0]) > a - sc - .5, np.sign(q[:, 0]) * np.where(np.abs(q[:, 0]) < a - sc + .5, -1, 1), 0.0), 0 * q[:, 0], np.where(np.abs(q[:, 0]) < a - sc - .5, 1.0, .1)], 1)
    siec_ku(P, lambda i, j: pr[j][2], sr, kat=20)
    for s in (1, -1): wielobok(P[0 if s < 0 else -1], KOSC, (0, s, 0)); bok(s * (pol + .3), s).krazek(0, 1000 - WALEK - 4, [(40, 0, PORC), (38, 7, MOS), (29, 7, KOSC), (12, 6, MOS), (0, 11, MOS)], 12)


def podpora(mala=False):
    t = np.linspace(0, 1, 6); hs = 44 + 706 * t; reflektory = []
    if mala:
        _pierscienie([(0, 128, 118, KOSC), (13, 128, 118, MOS), (17, 121, 111, KOSC), (30, 112, 102, PORC), (46, 92, 88, KOSC), (58, 84, 82, KOSC)], KOSC)
        trzon_lampa(np.column_stack([0 * t, 0 * t, hs]), 78 - 32 * t ** .8, 78 - 30 * t ** .8, 1); trzon_lampa(np.column_stack([0 * t, 0 * t, hs]), 78 - 32 * t ** .8, 78 - 30 * t ** .8, -1) if False else None
        kotwy = [(x, y) for x in (-104, 104) for y in (-66, 66)]
        # głowica: trzon rozszerza się w kielich pod korytem
        _pierscienie([(738, 48, 50, MOS), (748, 54, 56, MOS), (756, 50, 54, PORC), (800, 52, 74, PORC), (846, 62, 112, KOSC), (872, 74, 134, KOSC)], PORC, 3.0); pletwa([(-138, 868), (138, 868), (146, 884), (134, 902), (-134, 902), (-146, 884)], 0, 150, KOSC, PORC)
        _koryto(94, 896, 72, 15); _walec(92)
        for s in (1, -1): luk_siodla([(s * 120, 884), (s * 162, 906), (s * 178, 968), (s * 173, 1046), (s * 152, 1106)], np.linspace(34, 17, 6), np.linspace(18, 8, 6), 0.0)
        reflektory = [((0, s * 150, 34), (0, -s * .28, 1), 420) for s in (1, -1)]
    else:
        _pierscienie([(0, 176, 330, KOSC), (13, 176, 330, MOS), (18, 168, 322, KOSC), (32, 156, 308, PORC), (46, 122, 262, KOSC), (58, 108, 246, KOSC)], KOSC, 4.0, 20)
        for s in (1, -1):
            y = s * (150 + 176 * t ** 1.35); trzon_lampa(np.column_stack([0 * t, y, hs]), 98 - 38 * t ** .8, 74 - 26 * t ** .8, s, 11)
            _pierscienie([(738, 63, 52, MOS), (748, 70, 59, MOS), (757, 65, 54, KOSC), (790, 66, 60, KOSC)], KOSC, 3.4, 12, float(y[-1]))
        kotwy = [(x, y) for x in (-150, 150) for y in (-250, -84, 84, 250)]
        # belka siodła: od spodu łuk między nogami, końce wchodzą w ramiona
        a = np.linspace(0, math.pi, 11); sp = np.column_stack([-268 * np.cos(a), 772 + 74 * np.sin(a)]); pletwa([*sp, (392, 772), (470, 846), (484, 884), (462, 906), (-462, 906), (-484, 884), (-470, 846), (-392, 772)], 0, 128, PORC, KOSC)
        for s in (1, -1): F = czolo(s * 64.4, s); F.kreska([(q[0], q[1] + 16) for q in sp], 5, 2.5, MOS); F.kostka(-440, 440, 886, 892, 0, 3, MOS)
        _koryto(330, 898); _walec(326)
        for s, d in ((1, 0.0), (-1, -20.0)): luk_siodla([(s * (440 + d), 876), (s * (536 + d), 892), (s * (590 + d), 958), (s * (588 + d), 1050), (s * (548 + d), 1122)], np.linspace(58, 26, 6), np.linspace(30, 12, 6), 0.0)
        reflektory = [((0, s * 360, 40), (0, -s * .10, 1), 800) for s in (1, -1)]
    for x, y in kotwy: w.drum(x, y, 12, 13, 15, TYT, 8); w.drum(x, y, 27, 7, 8, MOS, 6)
    for p, k, moc in reflektory: reflektor(p, k, moc)
    return zbierz_bufor('podpora ' + ('kolejki' if mala else 'szyny'))


# ── Pylony zejścia i ramię iglicy ──
def pylon_zejscia(x, y, z0, z1, s):
    """Pylon obok toru głównego: zwężany trzon z lampą od strony toru, stopa na wręgu, pierścieniowa głowica z osią ramienia."""
    from siatki import B
    n0 = len(B.v); t = np.linspace(0, 1, 6); H = z1 - z0; C = np.column_stack([0 * t, 0 * t, z0 + 16 + (H - 30) * t]); trzon_lampa(C, 84 - 40 * t ** .7, 72 - 32 * t ** .7, -s, 7, (PORC, PORC, KOSC, MOS, CIEPLO, MOS, KOSC, PORC, PORC, KOSC, KOSC, KOSC))
    _pierscienie([(z0 - 4, 112, 98, KOSC), (z0 + 8, 112, 98, MOS), (z0 + 12, 104, 91, KOSC), (z0 + 30, 88, 77, PORC)], KOSC, 3.4, 16)
    _pierscienie([(z1 - 20, 46, 42, MOS), (z1 - 12, 56, 52, MOS), (z1 - 8, 60, 56, PORC), (z1 + 6, 60, 56, PORC), (z1 + 13, 48, 45, MOS), (z1 + 17, 30, 28, KOSC)], PORC, 2.6, 16)
    for i in range(n0, len(B.v)): B.v[i] = B.v[i] + np.array((x, y, 0.0))


def ramie():
    """Ramię iglicy: oś obrotu w (0, 0, 0), wyciągnięte ku torowi (−y), na końcu magnetyczne siodło. Strona planety: ta sama część obrócona.
    Wspornik: przy osi wysoki na 96 m, u końca na 24, od spodu łuk; górą idzie odciąg przez kozioł. Podniesiona iglica: kąt 0; opuszczona: obrót o 90° ku +x,
    ramię leży wtedy wzdłuż toru między |y| 1025 i 1145."""
    dl = 640.0; t = np.linspace(0, 1, 11); y = -30 - (dl - 30) * t; gora = 21 - 11 * t; dol = -26 - 64 * (1 - t) ** 1.7 + 12 * t; a = 50 - 27 * t ** .7; sr = (gora + dol) / 2; h = (gora - dol) / 2; k = [(-.62, 1), (.62, 1), (1, .72), (.72, .30), (.72, -.45), (1, -.80), (.55, -1), (-.55, -1), (-1, -.80), (-.72, -.45), (-.72, .30), (-1, .72)]
    P = np.stack([np.column_stack([a * u, y, sr + h * v]) for u, v in k], 1); siec_ku(P, lambda i, j: (KOSC, PORC, MOS, KOSC, MOS, PORC, KOSC, PORC, MOS, KOSC, MOS, PORC)[j], lambda q: np.stack([q[:, 0], 0 * q[:, 0], np.where(np.abs(q[:, 0]) < 30, np.sign(q[:, 2] + 12) * 30, 0)], 1), zv=True, kat=26); wielobok(P[-1], PORC, (0, -1, 0)); wielobok(P[0], KOSC, (0, 1, 0))
    for i in range(2, 9, 2):                                                 # otwory odciążające z mosiężną obręczą, coraz mniejsze ku końcowi
        for s in (1, -1): r = float(h[i]) * .40; F = bok(0, -1); L_ = Lico((s * a[i] * .72, 0, 0), (0, 1, 0), (0, 0, 1), (s, 0, 0)); L_.krazek(float(y[i]) , float(sr[i]) - 2, [(r * 1.28, .2, MOS), (r * 1.22, 4, MOS), (r, 4, GRA), (r * .94, .8, GLEBIA), (0, .8, GLEBIA)], 12)
    # kozioł z odciągami: dwa pręty do końca ramienia i dwa z powrotem do kołnierza osi
    y1, z1 = -118.0, 168.0
    for s in (1, -1): rura_p([(s * 34, y1 + 6, 14), (s * 15, y1, z1 - 8)], [8, 5], PORC, 6, (False, True)); rura_p([(s * 12, y1, z1 - 6), (s * 17, -486, 16)], 3.6, MOS, 5); rura_p([(s * 14, y1, z1 - 6), (s * 40, -20, 30)], 3.6, MOS, 5)
    R.toczenie((-24, y1, z1 - 6), (1, 0, 0), [(0, 0, MOS), (0, 11, MOS), (5, 13, PORC), (43, 13, PORC), (48, 11, MOS), (48, 0, MOS)], PORC, 10); kostka(-8, 8, y1 - 8, y1 + 8, z1 + 6, z1 + 14, BURSZTYN, 2, True)
    for z, hh in ((-34, 26), (8, 26)): w.drum(0, 0, z, 64, hh, PORC, 18)
    w.drum(0, 0, -8, 58, 16, MOS, 18); w.drum(0, 0, 34, 50, 6, MOS, 18)
    # siodło magnetyczne pod krawędzią klingi: łoże z czterema cewkami i dwoma palcami
    kostka(-58, 58, -dl - 26, -dl + 70, -12, 7, TYT, 5, True)
    for i in range(4): kostka(-50 + i * 27, -31 + i * 27, -dl - 18, -dl + 62, 7, 14, MIEDZ, 2)
    for s in (1, -1): rura_p([(s * 58, -dl + 40, -4), (s * 72, -dl + 8, 6), (s * 66, -dl - 22, 16)], [8, 7, 4], PORC, 6, (True, True))
    kostka(-46, 46, -dl - 28, -dl - 25, -6, -1, TURKUS, 0, True); return zbierz_bufor('ramię iglicy')
