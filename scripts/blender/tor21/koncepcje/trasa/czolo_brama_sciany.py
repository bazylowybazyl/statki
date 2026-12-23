# CZOŁO „BRAMA” · ściany boczne: domykają surowy przekrój miasta od kila po dach. Poziomy wspólne dla obu stron: wielka arkada z wiszącymi ogrodami
# (GZ0–GZ1), pas haseł, piętro ostrołuków (GZ2–GZ3), na wierzchu esplanada. Od kosmosu dochodzi attyka przed dokami, od planety — ściana
# zagiętego tarasu z oknem panoramy, której brzeg jest archiwoltą poprowadzoną po profilu miasta: od przypory, łukiem w górę, po czubek nawisu.
import math
import numpy as np
from czolo_brama_bryly import *
from czolo_brama_wymiary import *

OKNO_PANORAMY = dict(y0=-20350.0, y1=-15150.0, z0=3250.0, z1=6750.0, x=-300.0)
X_NAR = -900.0                                       # lico wież narożnych


def arkada(x, u0, u1, z0, z1, n, gl=220.0, slup_=.22, m=MARMUR, m2=PORC, co=88.0, ostry=False, rama=30.0, wyst=26.0, balkon=False, filary=True, slupy=1, swiatlo=ZAR):
    """Ściana z `n` arkadami: pole z otworami, profilowane łuki ze światłem, w głębi piętra za szkłem, między arkadami przypory z głowicą."""
    F = przod(x); d = (u1 - u0) / n; s = d * (1 - slup_); otw = []
    for i in range(n):
        a, b = u0 + (i + .5) * d - s / 2, u0 + (i + .5) * d + s / 2; h = z1 - z0
        q = ostroluk(a, b, z0, z1 - rama * 1.5 - s * .87, 5) if ostry else nisza(a, b, z0, z1 - rama * 1.6 - s * .5, s * .5, 12); otw.append(q)
    F.plyta([(u0, z0 - .5), (u1, z0 - .5), (u1, z1), (u0, z1)], 0, m, [np.concatenate([[(q[0][0], z0 - .4), (q[1][0], z0 - .4)], q[2:]]) for q in otw])
    for i, q in enumerate(otw):
        li = otwarta(q); a, b = q[0][0], q[1][0]; F.pas(li, [(-rama, 0, m2), (-rama, wyst, (m2, KOSC)), (-rama * .3, wyst, MOS), (-rama * .2, wyst * .4, GRA), (-rama * .2, -10, swiatlo), (0, -12, m), (0, -gl, m)], False, 24);
        zg = q[:, 1].max(); F.plyta(q, -gl + .5, SZKLO); k = max(1, int((zg - z0) // co))
        for j in range(1, k): v = z0 + j * co; F.polka(a, b, v - 7, v + 7, -gl, -gl + 34, KAMIEN)
        for j in range(1, slupy + 1): c = a + j * (b - a) / (slupy + 1); F.slupek(c - 9, c + 9, z0, zg - 10, -gl, -gl + 40, KOSC)
        posadzka(z0).prostokat(x, x + gl, a, b, 0, POSADZKA)
    for i in range(n + 1) if filary else ():
        c = u0 + i * d; g = d * slup_ * .30; a, b = max(u0, c - g), min(u1, c + g)
        F.kostka(a, b, z0, z0 + 60, 0, 60, KAMIEN, 8, bez='d'); F.kostka(a, b, z0 + 60, z1 - 90, 0, 44, m2, 12, bez='dg'); F.kostka(a, b, z1 - 90, z1 - 74, 0, 58, MOS, 4, bez='g'); F.kostka(a, b, z1 - 74, z1, 0, 70, m2, 10)


# ── Przęsło ściany bocznej ──
def przeslo_sciany():
    """Tysiąc metrów ściany, wzór powtarzany po obu stronach (środek w Y = 0): cztery piętra form od kila po esplanadę."""
    L = licznik('przęsło ściany'); los = np.random.default_rng(17); h = PRZESLO / 2; F0 = przod(-60)
    # wielka arkada: jeden łuk na przęsło, w nim dwa zawieszone ogrody i trzy piętra galerii
    z0, z1 = GZ0, GZ1 - 60; s = 372.0; q = nisza(-s, s, z0, z1 - 70 - s * .92, s * .92, 18); F = przod(-560); F.plyta([(-h, z0), (h, z0), (h, z1), (-h, z1)], 0, MARMUR, [np.concatenate([[(-s, z0 + .1), (s, z0 + .1)], q[2:]])])
    F.pas(otwarta(q), [(-62, 0, PORC), (-62, 30, (PORC, MARMUR2)), (-24, 36, (PORC, MARMUR2)), (-18, 24, MOS), (-14, 6, GRA), (-14, -30, ZAR), (-4, -34, MARMUR), (4, -60, MARMUR), (6, -150, KAMIEN), (6, -470, KAMIEN)], False, 24)
    B = przod(-90); B.plyta(q, .5, SZKLO); zg = q[:, 1].max()
    for v in np.arange(z0 + 92, zg - 40, 92): r = s if v < z1 - 70 - s * .92 else s * math.sqrt(max(0, 1 - ((v - (z1 - 70 - s * .92)) / (s * .92)) ** 2)); B.polka(-r, r, v - 8, v + 8, 0, 40, KAMIEN)
    for u in (-248, -124, 0, 124, 248): zz = z1 - 70 - s * .92 + s * .92 * math.sqrt(1 - (u / s) ** 2) - 6; B.kostka(u - 13, u + 13, z0, zz, 0, 62, MARMUR)
    for v, wys, sz in ((z0 + 330, -330, 372), (z0 + 700, -250, 352)):       # dwa wiszące ogrody w głębi arkady
        F2 = przod(-90); F2.kostka(-sz, sz, v - 34, v, 0, -wys - 90, MARMUR, 10); F2.kostka(-sz, sz, v - 44, v - 34, 0, -wys - 130, ZAR); gaj(wys + 30, wys + 120, -sz + 30, sz - 30, v, 13, 40, los); barierka([(wys + 6, -sz + 6), (wys + 6, sz - 6)], v, 9); bluszcz(przod(wys), -sz + 4, sz - 4, v + 4, 120, 2, los, 30)
    posadzka(z0).prostokat(-560, -90, -s, s, .5, POSADZKA); gaj(-530, -330, -s + 40, s - 40, z0, 16, 42, los); bluszcz(przod(-664), -h, h, z0 + 16, 110, 14, los, 40); L('arkada')
    # przypora przęsła na styku: połówki po obu stronach
    for a, b in ((-h, -h + 92), (h - 92, h)):
        F.kostka(a, b, z0, z0 + 110, 0, 118, KAMIEN, 14, bez='d'); F.kostka(a, b, z0 + 110, z1 - 210, 0, 92, PORC, 20, bez='dg'); F.kostka(a, b, z1 - 210, z1 - 186, 0, 112, MOS, 6, bez='g'); F.kostka(a, b, z1 - 186, z1 + 6, 0, 126, PORC, 16)
    for u in (-368, 368): F.krazek(u, z1 - 62, [(34, 0, PORC), (32, 12, PORC), (23, 15, MOS), (20, 5, ZAR), (0, 5, ZAR)], 12)
    # gzyms z ogrodem, rama pasa haseł, drugi gzyms
    a, b = EKRAN_SCIANY; listwa_y([(-560, GZ1 - 62, MARMUR), (-600, GZ1 - 56, ZAR), (-622, GZ1 - 44, PORC), (-690, GZ1 - 26, PORC), (-706, GZ1 - 8, MOS), (-706, GZ1 + 4, PORC), (-690, GZ1 + 12, PORC), (-690, GZ1 + 26, KOSC), (-672, GZ1 + 26, GRA), (-672, GZ1 + 10, TRAWA), (-590, GZ1 + 10, KOSC), (-584, GZ1 + 16, POSADZKA), (-440, GZ1 + 16, MARMUR), (-430, a - 54, PORC), (-446, a - 46, PORC), (-446, a - 20, MOS), (-436, a - 6, GRA), (-404, a - 2, CIEN),
              (-404, b + 2, GRA), (-436, b + 6, PORC), (-446, b + 18, PORC), (-446, b + 40, ZAR), (-430, b + 50, MARMUR), (-430, GZ2 - 34, PORC), (-520, GZ2 - 14, MOS), (-520, GZ2 - 2, PORC), (-500, GZ2 + 6, POSADZKA), (-360, GZ2 + 6, POSADZKA)], -h, h)
    szpaler([(-632, -h + 30), (-632, h - 30)], GZ1 + 10, 52, 38, los); bluszcz(przod(-706), -h, h, GZ1 + 22, 74, 2, los, 36); barierka([(-498, -h), (-498, h)], GZ2 + 4)
    for i in range(10): c = -h + (i + .5) * 100; przod(-446).kostka(c - 5, c + 5, a - 44, a - 22, 0, 6, MOS)
    L('gzymsy'); arkada(-360, -h, h, GZ2 + 6, -560, 4, 210, .30, KAMIEN, PORC, 92, True, 24, 22, slupy=1); L('ostrołuki')
    listwa_y([(-360, -560, MARMUR), (-392, -552, ZAR), (-412, -540, PORC), (-470, -512, KOSC), (-560, -476, PORC), (-590, -462, MOS), (-590, -448, PORC), (-572, -440, PORC), (-572, GZ3 + 4, POSADZKA), (-540, GZ3 + 4, POSADZKA), (-540, GZ3, POSADZKA), (0, GZ3, POSADZKA)], -h, h)
    bluszcz(przod(-590), -h, h, GZ3 + 2, 90, 2, los, 42); gaj(-545, -430, -h + 20, h - 20, GZ3, 9, 34, los)
    for i in range(20): c = -h + (i + .5) * 50; przod(-412).kostka(c - 12, c + 12, -536, -486, -20, 96, MARMUR if i % 2 else KOSC, bez='g')
    barierka([(-560, -h), (-560, h)], GZ3 + 4, 11); [wozek(x_, y, z_, dl) for y, dl, z_, x_ in ((-290, 44, GZ2 + 6, -470), (330, 52, GZ3, -330))]; L('korona ściany'); L.koniec()


# ── Kil ──
def dol_kadluba(y):
    q = [k for k in KADLUB if k[1] <= -2050]; q = sorted(((-20500, -4100), (-21690, -2900), (-22100, -2050), (11800, -2540), (10400, -3900), (8230, -3900), (7020, -4350), (-3100, -4350), (-5000, -5540), (-12920, -5540), (-18200, -4610))); return float(np.interp(y, [k[0] for k in q], [k[1] for k in q]))


def kil_sciany(s):
    """Dolna część ściany: kamienne wręgi schodzące z gzymsu pod kadłub jak kroksztyny, między nimi okna pokładów technicznych."""
    y0, y1 = (Y_SCIANY - 1650, Y_NAROZA_K + 40) if s > 0 else (Y_NAROZA_P - 40, -Y_SCIANY + 1650); ys = np.arange(y0, y1 + 1, 125.0); L = licznik('kil ' + ('od kosmosu' if s > 0 else 'od planety')); T = np.linspace(0, 1, 7)
    def prz(y, w_=0.0): zk = kil(y); return [(-430 - w_ + (330 + w_ * .9) * t ** 1.9, GZ0 - 40 + (zk - GZ0 + 40) * t) for t in T]
    siec_ku([[(x, y, z) for x, z in prz(y)] for y in ys], lambda i, j: (KAMIEN, SZKLO, KAMIEN, SZKLO, TRAWERTYN, GRA)[j], (-1, 0, 0), kat=30)
    for y in np.arange(y0 + 125, y1, 250.0):                                 # wręgi
        p = prz(y, 120); q = prz(y); g = 27 if round((y - y0 - 125) / 250) % 2 else 40
        siec_ku([[(q[i][0], y - g, q[i][1]), (p[i][0], y - g * .8, p[i][1]), (p[i][0], y + g * .8, p[i][1]), (q[i][0], y + g, q[i][1])] for i in range(7)], lambda i, j: PORC if g > 30 else MARMUR, (-1, 0, 0), kat=20)
    # stępka: wałek z linią światła wzdłuż całej dolnej krawędzi i podniebienie do spodu kadłuba
    siec_ku([[(-100, y, kil(y) + 40), (-150, y, kil(y) + 30), (-170, y, kil(y) - 10), (-150, y, kil(y) - 46), (-120, y, kil(y) - 52), (-60, y, kil(y) - 52), (-20, y, kil(y) - 40), (900, y, max(kil(y) - 20, dol_kadluba(y) - 4))] for y in ys[::2]], lambda i, j: (MARMUR, PORC, MOS, ZAR, GRA, TRAWERTYN, LUPEK)[j], (0, 0, -1), kat=30)
    for y, k in ((ys[0], -1), (ys[2 * ((len(ys) - 1) // 2)], 1)): zk = kil(y) - 40; zg = max(kil(y) - 20, dol_kadluba(y) - 4); wielokat([(-60, y, zk - 12), (-20, y, zk), (900, y, zg), (900, y, zg + 60), (-60, y, zg + 60)], LUPEK, (0, k, 0))      # boczne domknięcie klina między stępką a spodem kadłuba
    listwa_y([(-400, GZ0 - 60, MARMUR), (-520, GZ0 - 50, ZAR), (-560, GZ0 - 38, PORC), (-660, GZ0 - 20, PORC), (-676, GZ0 - 6, MOS), (-676, GZ0 + 6, PORC), (-660, GZ0 + 14, POSADZKA), (-540, GZ0 + 14, POSADZKA)], y0, y1); barierka([(-656, y0), (-656, y1)], GZ0 + 14); L('wręgi'); L.koniec()


def zaplecze():
    """Pełna tarcza 20 m przed krawędzią miasta: od niej zaczyna się każda ściana, więc żaden kawałek surowego cięcia nie prześwituje. Zostawia
    wolny wylot kanału i światło tunelu (oba w obrysie wielkiego łuku)."""
    r = PROMIENIE[0] + 60; a = [(11820, -860), (r, -860), (r, -4380), (7020, -4380), (8230, -3930), (10400, -3930), (11820, -2560)]; b = [(-r, -400), (-22120, -400), (-22120, -2060), (-21700, -2930), (-20500, -4130), (-18200, -4640), (-12920, -5570), (-5000, -5570), (-3100, -4380), (-r, -4380)]
    for F, m in ((przod(-20), GRA), (tyl(-19), LUPEK)): F.plyta(a, 0, m); F.plyta(b, 0, m)      # druga strona: widać ją przez szczeliny ściany tunelu
    T = tyl(-30)
    for s in (-1, 1): T.prostokat(*sorted((s * PROMIENIE[0], s * PROMIENIE[-1])), Z_STOP, -4300, 0, KAMIEN)      # plecy filarów bramy poniżej spodu kadłuba


# ── Attyka przed dokami ──
def attyka_dokow():
    """Od kosmosu nad esplanadą stoją jeszcze doki (do Z 800): zakrywa je druga arkada z tarasem na dachu."""
    L = licznik('attyka doków'); y0, y1 = Y_SCIANY - 200, Y_NAROZA_K + 40; los = np.random.default_rng(23); arkada(-300, y0, y1, GZ3, 560, 15, 230, .26, MARMUR, PORC, 96, False, 28, 26, slupy=2); L('arkada')
    listwa_y([(-300, 560, MARMUR), (-330, 566, ZAR), (-348, 580, PORC), (-430, 620, PORC), (-450, 640, MOS), (-450, 654, PORC), (-430, 664, PORC), (-430, 690, POSADZKA), (-10, 690, KAMIEN), (-10, -860, GRA)], y0, y1, (1, 0, .2)); przod(-440).kostka(y0, y1, 700, 702, -10, 0, MOS)
    gaj(-390, -60, y0 + 80, y1 - 80, 690, 60, 34, los); barierka([(-424, y0), (-424, y1)], 690, 11)
    for i in range(16): y = y0 + i * (y1 - y0) / 15; P = plan(-392, -330, y - 40, y + 40, 12); slup([(P, 690), (P, 860)], PORC, MOS); slup([(P, 860), (plan(-364, -358, y - 4, y + 4, 1), 1060)], KOSC)
    for y, dl in ((5700, 46), (6400, 34), (7600, 60), (9100, 46), (10200, 34)): wozek(-405, y, 690, dl)
    # plecy od strony doków: piętra magazynów i galerii portowych w rytmie pilastrów, żeby nad halami nie stała goła płyta
    T = tyl(-9); n = 15; d = (y1 - y0) / n; T.kostka(y0, y1, 628, 690, 0, 40, PORC); T.kostka(y0, y1, 616, 628, 0, 28, ZAR2)
    for i in range(n): T.okna(y0 + i * d + 52, y0 + (i + 1) * d - 52, -330, 560, .8)
    for i in range(n + 1): c = min(y1 - 34, max(y0 + 34, y0 + i * d)); T.kostka(c - 34, c + 34, -400, 628, 0, 46, MARMUR if i % 2 else KOSC)
    for z in (-230, -120, -10, 100, 210, 320, 430): T.polka(y0, y1, z - 9, z + 9, 0, 22, KAMIEN)
    L('taras'); L.koniec()


# ── Wieże narożne ──
def naroze(y0, y1, zt, szczyt, zd, nazwa, m_dach=MIEDZ, x0=X_NAR):
    """Wieża na skraju czoła: smuklejsza siostra wieży bramy, od konsoli pod kilem po hełm."""
    from czolo_brama_wieze import sciana_wiezy, sterczyna, helm
    L = licznik(nazwa); yc = (y0 + y1) / 2; st = [zd] + [z for z in (GZ1, GZ3, 800.0, 2400.0, 4000.0, 5600.0, 7200.0) if zd + 300 < z < zt - 300] + [zt]
    slup([(plan(x0 + 420, -200, yc - 80, yc + 80, 20), zd - 420), (plan(x0 + 20, 20, y0 + 40, y1 - 40, 90), zd)], TRAWERTYN, dol=ZAR)
    for nr, (a, b) in enumerate(zip(st, st[1:])):
        d = 22.0 * nr; p = plan(x0 + d, 10, y0 + d * .8, y1 - d * .8, 90)
        def f(L_, u0, u1, h, i, nr=nr):
            if i == 6: sciana_wiezy(L_, u0, u1, h, 3, 74, 46, PORC if nr % 2 else MARMUR, 132)
            elif i in (0, 4): sciana_wiezy(L_, u0 + 40, u1 - 40, h, 2, 120, 40, MARMUR, 180)
            elif i != 2: L_.kostka(-5, 5, 50, h - 80, 0, 6, ZAR)
            elif a >= GZ3 and y0 > 0: L_.pietra(u0 + 150, u1 - 150, 60, h - 100, .8, 160, 14, 24, KAMIEN, 3)      # od planety za wieżą stoi miasto, od kosmosu widać plecy ponad dokami
        trzon(p, a, p, b, KAMIEN if nr % 2 == 0 else MARMUR, f, POSADZKA); gzyms(p, b - 34, 48, 40, PORC, MOS, ZAR)
    for x in (x0 + 230, x0 + 640): sterczyna(x, y0 + 190, zt + 10, 50, szczyt * .55, PORC); sterczyna(x, y1 - 190, zt + 10, 50, szczyt * .55, PORC)
    xc = x0 + 440; slup([(kolo(xc, yc, 250, 8), zt), (kolo(xc, yc, 250, 8), zt + szczyt * .22)], lambda i, j: SZKLO if j % 2 else PORC); slup([(kolo(xc, yc, 276, 8), zt + szczyt * .22), (kolo(xc, yc, 276, 8), zt + szczyt * .22 + 30)], PORC, KOSC, ZAR2); helm(xc, yc, zt + szczyt * .22 + 34, 240, szczyt * .78 - 34, 8, m_dach); L('wieża'); L.koniec()


# ── Głowice na końcach półek miasta ──
# Z zagiętej ściany miasta wystają przed łuk brzegu trzy rzeczy: czubek nawisu dachu i dwie wielkie półki z drogami. Na krawędzi miasta są ucięte na
# pusto, więc każdą kończy kamienna głowica. Obrysy (y, z) zmierzone na siatce miasta w x = 2, od ściany dołem ku czubkowi i górą z powrotem;
# oba końce półek siedzą już w archiwolcie.
# (NAWIS, POLKA_G, POLKA_D i przesunięcia sterczyn: czolo_brama_wymiary.py, osobno dla każdej krawędzi.)


def _przekroj(P, os_, q):
    """Między czym a czym obrys P przecina linię: os_ = 1 — poziomą v = q (oddaje u), 0 — pionową u = q (oddaje v)."""
    P = np.asarray(P, float); A, B = P, np.roll(P, -1, 0); t = (A[:, os_] <= q) != (B[:, os_] <= q); a, b = A[t], B[t]
    s = a[:, 1 - os_] + (b[:, 1 - os_] - a[:, 1 - os_]) * (q - a[:, os_]) / (b[:, os_] - a[:, os_]); return float(s.min()), float(s.max())


def glowica(P, wysun, tyl_=-90.0, zamknieta=False, r=46.0, podloga=None, pietro=58.0, slupy=84.0, los=None):
    """Kamienna rama obejmująca cały przekrój półki: zachodzi 60 m na miasto, wystaje `wysun` przed krawędź, a w środku ma oświetloną salę z galeriami,
    zamkniętą przeszkloną ścianą na głębokości `tyl_` (ujemna = już wewnątrz półki). `podloga` — wysokość ogrodu w sali."""
    F = przod(0); P = np.asarray(P, float); g = 26.0
    F.pas(P, [(0, -60, KAMIEN), (-r, -60, PORC), (-r, wysun - 78, MOS), (-r - 14, wysun - 72, PORC), (-r - 14, wysun - 12, KOSC), (-r, wysun, PORC), (-12, wysun, MOS), (-4, wysun - 10, GRA), (-4, wysun - 34, ZAR), (6, wysun - 42, KOSC), (g, wysun - 60, (MARMUR, KOSC)), (g, tyl_, GRA)], zamknieta, 24)
    S = odsun(P, g); F.plyta(S, tyl_, SZKLO); lo, hi = S.min(0), S.max(0); n = max(2, round((hi[1] - lo[1]) / pietro))
    for i in range(1, n):
        v = lo[1] + i * (hi[1] - lo[1]) / n; a, b = _przekroj(S, 1, v)
        if b - a > 60: F.polka(a, b, v - 6, v + 6, tyl_, tyl_ + 44, KAMIEN)
    n = max(2, round((hi[0] - lo[0]) / slupy))
    for i in range(1, n): u = lo[0] + i * (hi[0] - lo[0]) / n; a, b = _przekroj(S, 0, u); F.slupek(u - 7, u + 7, a, b, tyl_, tyl_ + 56, MARMUR)
    y = P[:, 0].max() + r; z = [q[1] for q in P if q[0] > y - r - 12]; bok(y, 1).pietra(24 - wysun + 78, -24, min(z) + 14, max(z) - 14, 1.0, 62, 10, 16, MARMUR, max(2, round((wysun - 100) / 80)))      # okna galerii w czubku
    if podloga is not None:                                                  # ogród zimowy: posadzka w poprzek sali, światło pod jej brzegiem, szpaler drzew
        a, b = _przekroj(S, 1, podloga); w1 = wysun - 70; F.polka(a, b, podloga - 14, podloga, tyl_, w1, PORC); F.polka(a, b, podloga - 26, podloga - 14, tyl_ + 60, w1 - 14, ZAR); barierka([(6 - w1, a), (6 - w1, b)], podloga, 9)
        gaj(-w1 + 26, -tyl_ - 90, a + 24, b - 24, podloga, max(3, round((b - a) / 74)), 25, los)


def glowice_polek():
    from czolo_brama_wieze import sterczyna
    L = licznik('głowice półek'); los = np.random.default_rng(47)
    glowica(NAWIS, 420.0, 326.0, True); L('nawis')                            # tylna ściana przed końcem archiwolty i gzymsu dachu: oba chowają się w głowicy
    a, b = P_NAWIS
    for x, h in ((-330, 560), (-110, 420)): sterczyna(x, a - 10910, b + 8690, 62, h, PORC)
    slup([(plan(-250, -190, a - 10868, a - 10808, 12), b + 7990), (plan(-370, -40, a - 10975, a - 10800, 30), b + 8150)], MARMUR, dol=ZAR); L('sterczyny nawisu')
    glowica(POLKA_G, 250.0, podloga=5640.0 + P_POLKI_G[1], los=los); L('półka górna'); glowica(POLKA_D, 230.0, podloga=None, slupy=70.0); L('półka dolna')
    for x, y, z, h, (a, b) in ((-150, -12856, 5894, 380, P_POLKI_G), (-140, -12640, 936, 300, P_POLKI_D)): sterczyna(x, y + a, z + b, 46, h, PORC)
    a, b = P_POLKI_G; slup([(plan(-150, -90, a - 12900, a - 12840, 12), b + 5380), (plan(-220, -10, a - 13010, a - 12830, 30), b + 5534)], MARMUR, dol=ZAR); L('sterczyny'); L.koniec()


# ── Ściana zagiętego tarasu ──
def sciana_tarasu():
    los = np.random.default_rng(31); L = licznik('ściana tarasu'); W = np.array(SCIANA_WEWN, float); obr = np.concatenate([W, np.array(SCIANA_ZEWN[:4], float), [(-22100, -419)]])[::-1]; przod(-30).plyta(obr, 0, KAMIEN)
    # archiwolta po profilu miasta
    c = R.krzywa(W, 46); F = przod(-60)
    sk = np.interp(c[:, 0], [-13560, -13200], [1.0, .66]) * (c[:, 1] > 5000) + 1.0 * (c[:, 1] <= 5000)      # w cienkim nawisie dachu archiwolta jest węższa
    F.pas(c, [(d_ * sk, h_, m_) for d_, h_, m_ in [(-34, -50, MARMUR), (-34, 210, PORC), (-20, 236, PORC), (44, 236, PORC), (58, 224, MOS), (64, 150, GRA), (64, 60, ZAR), (96, 56, KOSC), (110, 84, (PORC, MARMUR2)), (206, 84, (PORC, MARMUR2)), (214, 60, GRA), (216, 20, SZKLO), (452, 20, GRA), (456, 60, KOSC), (470, 130, (MARMUR, KAMIEN)), (560, 130, (MARMUR, KAMIEN)), (574, 96, MOS), (578, 60, GRA), (578, 34, ZAR), (606, 32, MARMUR), (630, 0, MARMUR)]], False, 22, MARMUR, True)
    dl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); n = 96
    for i in range(1, n):                                                    # stropy w pasie okien archiwolty
        t = dl[-1] * i / n; p = np.array([np.interp(t, dl, c[:, k]) for k in (0, 1)]); q = np.array([np.interp(t + 5, dl, c[:, k]) for k in (0, 1)]); e = (q - p) / np.linalg.norm(q - p); G = Lico((-80, *p), (0, e[0], e[1]), (0, -e[1], e[0]), (-1, 0, 0)); f_ = np.interp(t, dl, sk); G.slupek(-9, 9, 216 * f_, 454 * f_, 0, 34, KAMIEN if i % 4 else PORC)
    L('archiwolta')
    # trzy piętra arkad pod oknem panoramy; pierwszy rząd omija zagięcie
    ya = Y_NAROZA_P + 20; DY = DY_ZAGIECIA
    for z0, z1, y1, n, ostry in ((GZ3 + 20, 860.0, DY - 14150.0, 7, False), (940.0, 2020.0, DY - 14150.0, 14, True), (2100.0, 2960.0, DY - 14150.0, 7, False)):
        arkada(-330, ya, y1, z0, z1, n, 240, .24, MARMUR if not ostry else KAMIEN, PORC, 98, ostry, 34, 30, slupy=2 if not ostry else 1); L(f'arkady {z0:.0f}')
        pr = [(-330, z1, MARMUR), (-380, z1 + 8, ZAR), (-400, z1 + 20, PORC), (-500, z1 + 44, PORC), (-516, z1 + 60, MOS), (-516, z1 + 72, PORC), (-500, z1 + 80, POSADZKA), (-40, z1 + 80, POSADZKA)]; listwa_y(pr, ya, y1); zaslep_y(pr, y1, MARMUR, 1, -40); bok(y1, 1).prostokat(-330, -30, z0, z1, 0, KAMIEN); gaj(-480, -350, ya + 60, y1 - 60, z1 + 80, 60, 40, los); bluszcz(przod(-516), ya, y1, z1 + 78, 100, 2, los, 52); barierka([(-494, ya), (-494, y1)], z1 + 80)
    # ogrody schodzące po zagięciu tarasu: między archiwoltą a arkadami stopnie z drzewami, każdy niższy bliżej miasta
    for i in range(9):
        zt = 1450 - i * 205; yb = float(np.interp(zt, c[::-1, 1] if c[0, 1] > c[-1, 1] else c[:20, 1], c[::-1, 0] if c[0, 1] > c[-1, 1] else c[:20, 0])) - 640
        if yb < DY - 14100: yb = DY - 14100
        P = plan(-330 - 22 * i, -40, DY - 14190, yb, 0) if yb > DY - 14150 else None
        if P is not None and yb + 14190 - DY > 70: graniastoslup(P, zt - 215, zt, KAMIEN if i % 2 else MARMUR, POSADZKA); X = -330 - 22 * i; przod(X).kostka(DY - 14190, yb, zt - 16, zt + 6, -4, 16, PORC, 5); przod(X).kostka(DY - 14190, yb, zt - 26, zt - 16, 0, 10, ZAR2); gaj(X + 20, X + 60, DY - 14170, yb - 12, zt, max(1, round((yb + 14190 - DY) / 44)), 38, los); bluszcz(przod(X), DY - 14188, yb, zt + 2, 130, 17, los, 34)
    L('ogrody zagięcia')
    q = OKNO_PANORAMY; F = przod(-60); ram = np.array([(q['y0'], q['z0']), (q['y1'], q['z0']), (q['y1'], q['z1']), (q['y0'], q['z1'])]); xw = -q['x'] - 60      # w nad ścianą −60
    F.pas(ram, [(-420, 0, KAMIEN), (-420, 250, KAMIEN), (-300, 300, PORC), (-286, 300, MOS), (-272, 280, GRA), (-272, 250, ZAR), (-236, 246, MARMUR), (-120, 270, PORC), (-60, 290, PORC), (-44, 290, MOS), (-30, 270, GRA), (-30, 262, JASNE), (-8, 250, GRA), (0, xw + 6, GRA), (0, xw, CIEN), (4, xw - 3, CIEN)], True, 20); F.prostokat(q['y0'], q['y1'], q['z0'], q['z1'], xw - 8, CIEN)
    for y in np.arange(q['y0'] - 330, q['y1'] + 331, (q['y1'] - q['y0'] + 660) / 12): F.kostka(y - 26, y + 26, q['z0'] - 420, q['z0'] - 300, 200, 330, PORC, 10); F.kostka(y - 26, y + 26, q['z1'] + 300, q['z1'] + 420, 200, 330, PORC, 10)
    yc, zc = (q['y0'] + q['y1']) / 2, q['z1'] + 236                              # nad oknem herb miasta, w narożach ramy tarcze ze światłem
    F.krazek(yc, zc, [(330, 200, PORC), (324, 330, PORC), (286, 352, MOS), (276, 346, GRA), (270, 306, LUPEK), (0, 306, LUPEK)], 36); F.godlo(yc, zc, 246, w.enamel, MOS, .8, 306)
    for a in (q['y0'] - 215, q['y1'] + 215):
        for b in (q['z0'] - 190, q['z1'] + 190): F.krazek(a, b, [(150, 200, PORC), (146, 316, PORC), (112, 328, MOS), (104, 306, ZAR), (70, 306, KOSC), (62, 322, MOS), (0, 326, MOS)], 20)
    for y in np.arange(q['y0'] + 260, q['y1'], 520): F.kostka(y - 40, y + 40, q['z1'] + 286, q['z1'] + 440, 200, 340, PORC, 14) if abs(y - yc) > 420 else None; F.kostka(y - 30, y + 30, q['z0'] - 288, q['z0'] - 60, 200, 306, MARMUR, 10)
    L('okno panoramy')
    # przypory po bokach okna: idą aż po dach, z nich sterczyny
    from czolo_brama_wieze import sciana_wiezy, sterczyna
    for yc, s in ((-14660.0, 190.0), (-20850.0, 210.0)):
        for z0, z1, x0 in ((GZ3, 3040.0, -860), (3040.0, 7060.0, -760), (7060.0, 8560.0, -660)):
            p = plan(x0, -40, yc - s, yc + s, 60)
            def f(L_, u0, u1, h, i):
                if i == 6: sciana_wiezy(L_, u0, u1, h, 1, 80, 44, PORC, 110)
                elif i in (0, 4): L_.pietra(u0 + 90, u1 - 90, 60, h - 80, .8, 160, 16, 24, KAMIEN)
                elif i != 2: L_.kostka(-5, 5, 50, h - 70, 0, 6, ZAR2)
            trzon(p, z0, p, z1, MARMUR, f, POSADZKA); gzyms(p, z1 - 34, 48, 40, PORC, MOS, ZAR2)
        for x in (-540, -260): sterczyna(x, yc, 8570, 60, 420, PORC)
    L('przypory')
    # nad oknem: rząd wysokich ostrołuków i gzyms dachu przez całą szerokość aż po czubek nawisu
    arkada(-300, -20640, -14850, 7180, 8290, 12, 230, .26, MARMUR, PORC, 98, True, 30, 26, slupy=1); L('attyka')
    pr = [(-60, 8300, MARMUR), (-330, 8306, ZAR), (-352, 8320, PORC), (-420, 8380, KOSC), (-470, 8470, PORC), (-500, 8500, MOS), (-500, 8520, PORC), (-480, 8540, PORC), (-480, 8630, MOS), (-470, 8644, POSADZKA), (0, 8644, POSADZKA)]; listwa_y(pr, -22080, -13500); zaslep_y(pr, -13500, MARMUR, 1); listwa_y([(-50, 8576, KAMIEN), (-300, 8580, PORC), (-320, 8600, MOS), (-320, 8620, PORC), (-300, 8640, POSADZKA), (0, 8640, POSADZKA)], -13500, -10800)
    for i in range(30): y = -21900 + i * 285; przod(-420).kostka(y - 22, y + 22, 8330, 8470, -60, 46, MARMUR, 8)
    gaj(-420, -60, -21000, -13700, 8644, 60, 34, los); barierka([(-474, -22000), (-474, -13500)], 8644, 11); L('dach')
    # pas ściany między archiwoltą a najbliższą przyporą: wysokie okna klatek
    for z0, z1 in ((3150.0, 4900.0), (4980.0, 6730.0)): F.pietra(-14440, -14240, z0, z1, 1, 125, 14, 30, KAMIEN)
    for z0, z1 in ((3150.0, 4900.0), (4980.0, 6730.0)): F.pietra(-21290, -21080, z0, z1, 1, 125, 14, 30, KAMIEN)
    L.koniec()
