# AKWEDUKT · nawa pod miastem (segment 1892 m). Ten sam rytm co na odkrytym torze, tylko od planety też stoi ściana: nawa główna,
# dwie nawy boczne z pasami jachtów, żebrowe sklepienie z ciepłą linią w każdym żebrze, a w ścianach zewnętrznych poziomy miasta.
from ak_bryly import *
import ak_przeslo as P

ZS = lambda y: 714 + 116 * (1 - min(1, (y / 1010) ** 2))                    # powłoka sklepienia nawy głównej
YN = 1008.0


def _zebro(pkt, sz, gl, swiatlo=zar, bok=False):
    """Żebro sklepienia po łamanej (x, y): kamienny profil pod powłoką i linia światła w spodzie."""
    t = []
    for i, (x, y) in enumerate(pkt):
        a, b = pkt[max(0, i - 1)], pkt[min(len(pkt) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; d = hypot(dx, dy) or 1; t.append(((x, y, ZS(y)), (0, 0, 1), (dy / d, -dx / d, 0)))
    for g0, pr, m in ((1, [(4, -sz), (-.55, -sz), (-1, -sz * .55), (-1, sz * .55), (-.55, sz), (4, sz)], [kosc, marmur, trawertyn, marmur, kosc]), (0, [(-1.04, -sz * .30), (-1.04, sz * .30)], swiatlo)):
        V = []
        for (o, e, f), (x, y) in zip(t, pkt):
            h = min(gl, ZS(y) - 703.5); V.append([(max(-STYK, min(STYK, o[0] + f[0] * v)), o[1] + f[1] * v, o[2] + (u * h if u < 0 else u)) for u, v in pr])
        for i in range(len(V) - 1):
            for j in range(len(pr) - 1): czworokat(V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1], m[j] if isinstance(m, list) else m)


def sklepienie(studnia=False):
    R = 700.0; C = 290.0                                                     # studnia: ośmiobok
    if not studnia:
        ys = [-YN + i * YN / 6 for i in range(13)]
        for a, b in zip(ys, ys[1:]): czworokat((-STYK, a, ZS(a)), (-STYK, b, ZS(b)), (STYK, b, ZS(b)), (STYK, a, ZS(a)), kosc)
    else:
        o = [(-C, -R), (C, -R), (R, -C), (R, C), (C, R), (-C, R), (-R, C), (-R, -C)]; g = [(-STYK, -YN), (0, -YN), (STYK, -YN), (STYK, 0), (STYK, YN), (0, YN), (-STYK, YN), (-STYK, 0)]
        q = lambda p: (p[0], p[1], ZS(p[1]))
        for k in range(4):
            a, b, c = o[2 * k], o[(2 * k + 1) % 8], o[(2 * k + 2) % 8]; g0, g1, g2 = g[2 * k], g[(2 * k + 1) % 8], g[(2 * k + 2) % 8]
            wielokat([q(a), q(b), q(g1)], kosc); wielokat([q(b), q(c), q(g2)], kosc)
            for v, e0, e1 in ((a, g0, g1), (b, g1, g2)):                      # brzeg w styku idzie po tej samej krzywej co w zwykłym segmencie
                m = 6 if k % 2 else 1; t = [(e0[0] + (e1[0] - e0[0]) * i / m, e0[1] + (e1[1] - e0[1]) * i / m) for i in range(m + 1)]
                for i in range(m): wielokat([q(v), q(t[i + 1]), q(t[i])], kosc)
        latarnia(o)
    # żebra promieniste z głowic filarów
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i, f in enumerate((13, 27, 41, 54, 66, 78)):
                a = f * pi / 180; dx, dy = sin(a), cos(a); L = min(STYK / dx, YN / dy)
                if studnia:                                                  # żebro kończy się na wieńcu latarni
                    for j in range(1, 400):
                        x, y = STYK - dx * j * 4, YN - dy * j * 4
                        if x < R and y < R and x + y < R + C: L = min(L, j * 4); break
                n = 7; _zebro([(sx * (STYK - dx * L * j / n), sy * (YN - dy * L * j / n)) for j in range(n + 1)][::sx * sy], 13, 34, zar if i % 2 else zar2)
            for r in (430, 800):                                             # łuki łączące
                _zebro([(sx * (STYK - r * sin(j * pi / 20)), sy * (YN - r * cos(j * pi / 20))) for j in range(2 if studnia and r > 500 else 11)][::sx * sy], 7, 18, zar2)
    if not studnia:
        _zebro([(-STYK + i * STYK / 4, 0) for i in range(9)], 17, 40, zar); _zebro([(0, YN - i * YN / 6) for i in range(13)], 15, 36, zar2)
        for r0, r1, h, m in ((150, 176, 42, marmur), (132, 150, 48, mosiadz), (96, 132, 40, w.graphite)):      # zwornik z wielkim kinkietem
            pierscien(0, 0, ZS(0) - h, r0, r1, m, 32); przemiec([((r1 * cos(-2 * pi * i / 32), r1 * sin(-2 * pi * i / 32), ZS(0)), (0, 0, 1), (0, 0, 0)) for i in range(33)], [(-h, 0), (0, 0)], m, zam=False)
        pierscien(0, 0, ZS(0) - 36, 0, 96, szron, 24)
        for i in range(12): a = i * pi / 6; w.beam((22 * cos(a), 22 * sin(a), ZS(0) - 42), (112 * cos(a), 112 * sin(a), ZS(0) - 42), 7, mosiadz)
    if studnia:
        for s in (-1, 1): _zebro([(s * STYK, 0), (s * 860, 0), (s * 756, 0)][::s], 17, 40, zar)
    for s in (-1, 1):                                                        # łuk poprzeczny w styku, po połowie
        with lustro_x(s): _pol_luku()


def _pol_luku():
    pk = [(YN - i * YN / 8) for i in range(17)]
    for a, b in zip(pk, pk[1:]):
        ha, hb = min(46, ZS(a) - 703.5), min(46, ZS(b) - 703.5)
        czworokat((STYK - 34, a, ZS(a) + 2), (STYK - 34, a, ZS(a) - ha * .6), (STYK - 34, b, ZS(b) - hb * .6), (STYK - 34, b, ZS(b) + 2), marmur)
        czworokat((STYK - 34, a, ZS(a) - ha * .6), (STYK - 22, a, ZS(a) - ha), (STYK - 22, b, ZS(b) - hb), (STYK - 34, b, ZS(b) - hb * .6), kosc)
        czworokat((STYK - 22, a, ZS(a) - ha), (STYK, a, ZS(a) - ha), (STYK, b, ZS(b) - hb), (STYK - 22, b, ZS(b) - hb), marmur)
        czworokat((STYK - 7, a, ZS(a) - ha - 1), (STYK, a, ZS(a) - ha - 1), (STYK, b, ZS(b) - hb - 1), (STYK - 7, b, ZS(b) - hb - 1), zar)


def latarnia(o, z1=930.0):
    """Studnia: ośmioboczna latarnia przebija dno kanału. Wokół otworu cztery kondygnacje miasta z oknami i balustradami."""
    k = lambda r, z: [(x * r, y * r, z) for x, y in o]
    def pas(r0, z0, r1, z1, m):
        a, b = k(r0, z0), k(r1, z1)
        for i in range(8): czworokat(a[i], b[i], b[(i + 1) % 8], a[(i + 1) % 8], m)
    # bęben od zewnątrz: wisi poniżej kalenicy, więc z nawy widać jego burtę z oknami
    for r0, z0, r1, z1_, m in ((1.0, 706, 1.075, 706, marmur), (1.075, 706, 1.080, 712, marmur), (1.080, 712, 1.080, 724, kosc), (1.080, 724, 1.062, 727, mosiadz), (1.062, 727, 1.062, 733, zar2), (1.062, 733, 1.072, 736, marmur), (1.072, 736, 1.072, 748, kosc),
                               (1.066, 748, 1.066, 790, w.glazing), (1.074, 790, 1.074, 840, kosc)): pas(r0, z0, r1, z1_, m)
    e = k(1.073, 748)
    for a, b in zip(e, e[1:] + e[:1]):
        for j in range(5): p = [a[q] + (b[q] - a[q]) * (j + .5) / 5 for q in range(2)]; w.beam((*p, 747), (*p, 791), 15, marmur, n=4)
    pas(1.0, 706, 1.0, 724, marmur); pas(1.0, 724, .985, 728, mosiadz); pas(.985, 728, 1.0, 732, marmur)
    pas(1.004, 709, 1.004, 716, zar)
    z = 732.0; r = 1.0
    for i in range(4):
        pas(r, z, r + .030, z, lupek); pas(r + .030, z, r + .030, z + 38, w.glazing); pas(r + .030, z + 38, r + .002, z + 38, trawertyn); pas(r + .020, z + 37.4, r + .012, z + 37.4, zar)
        pas(r + .002, z + 38, r - .004, z + 40, marmur); pas(r - .004, z + 40, r - .004, z + 45, marmur); pas(r - .004, z + 45, r + .004, z + 46, kosc)
        e = k(r + .003, z)
        for a, b in zip(e, e[1:] + e[:1]):
            n = 5; w.beam((a[0], a[1], z + 9), (b[0], b[1], z + 9), 2.4, mosiadz, n=3)
            for j in range(n): p = [a[q] + (b[q] - a[q]) * (j + .5) / n for q in range(2)]; w.beam((*p, z), (*p, z + 39), 10, marmur, n=4)
        z += 46; r += .004
    pas(r, z, r, z1, marmur); pas(r, z1, 1.10, z1, marmur)
    # rama prostokątna zakrywa wycięcie w dnie kanału
    q = 780.0; g = [(-q, -q), (0, -q), (q, -q), (q, 0), (q, q), (0, q), (-q, q), (-q, 0)]; u = k(1.02, z1 + 1)
    for i in range(4):
        a, b, c = u[2 * i], u[2 * i + 1], u[(2 * i + 2) % 8]; e = [(*g[(2 * i + d) % 8], z1 + 1) for d in range(3)]
        for t in ((e[0], e[1], a), (e[1], b, a), (e[1], e[2], b), (e[2], c, b)): wielokat(t, trawertyn)


def arkady_nawy():
    """Między nawami: jeden wielki łuk na przęsło, nad nim galeria okien (tryforium) i linia światła pod sklepieniem."""
    zs, rx, rz, ga, y0, y1 = 196.0, 838.0, 372.0, 50.0, 1040.0, 1212.0
    tor = tor_xz(0, zs, rx, rz, pi, 0, 37); z = [((o[0] + e[0] * 48, 0, o[2] + e[2] * 48), e, f) for o, e, f in tor]; z = [((-STYK, 0, zs), None, None)] + [q for q in z if abs(q[0][0]) < STYK] + [((STYK, 0, zs), None, None)]
    for s in (-1, 1):
        with lustro_y(s):
            P._archiwolta(tor, y0, y1, ga, 10); sciana_nad_lukiem(z, 700, y0, kosc, -1); sciana_nad_lukiem(z, 760, y1, kosc, 1)
            przemiec([((o[0] - e[0] * 2, y0 + 20, o[2] - e[2] * 2), e, f) for o, e, f in tor], [(0, 0), (0, 12)], zar, zam=False)
            przemiec([((o[0] - e[0] * 2, y1 - 30, o[2] - e[2] * 2), e, f) for o, e, f in tor], [(0, 0), (0, 10)], zar2, zam=False)
            wyciag([(y0, 634), (1022, 640), (1018, 648), (1018, 656), (1032, 658), (1032, 694), (1014, 698), (YN, 706), (YN, 716)], -STYK, STYK, [marmur, marmur, marmur, w.graphite, w.glazing, marmur, marmur, marmur])
            pudlo(-STYK, STYK, 1022, 1027, 657, 661, zar, konce=False)
            for i in range(32): x = -STYK + (i + .5) * P.AR; pudlo(x - 10, x + 10, 1016, 1033, 656, 698, marmur, dol=False)
            for sx in (-1, 1):
                with lustro_x(sx):                                           # wiązka służek z filara do żeber sklepienia
                    for x, r in ((STYK - 16, 13), (STYK - 46, 10), (STYK - 72, 10)): w.drum(x, 1020, 192, r, 522, marmur if r > 12 else kosc, 8)
                    for x in (STYK - 31, STYK - 59): pudlo(x - 2.4, x + 2.4, 1017, 1022, -280, 700, zar if x > STYK - 40 else zar2)
                    polblok(100, 1010, 1060, 640, 706, marmur, 14)


def posadzki():
    P.posadzka(False); P.cewki_glowne(True); P.szyna_zbiorcza(); P.belka_oporowa(); P.pole_oporowe(12); P.pas(1550, False, prosta=True)
    with lustro_y(-1): P.belka_oporowa(); P.pas(1550, False, prosta=True)
    # strona planety: ciemna posadzka z kratami i cienkimi żebrami, dalej ciągła linia światła
    wyciag([(-1006, -508), (-990, -508), (-984, -500), (-640, -500), (-632, -494), (-600, -494), (-592, -500), (-560, -500), (-552, -500)], -STYK, STYK, [w.graphite, w.graphite, bazalt, kosc, kosc, kosc, bazalt, bazalt])
    pudlo(-STYK, STYK, -619, -613, -495, -491, zar2, konce=False)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5; pudlo(x - 15, x + 15, -988, -634, -500, -474, kosc, dol=False); pudlo(x - 3, x + 3, -980, -642, -475, -472.5, mosiadz)
        for y in (-900, -730): plyta(x + 30 - (236.5 if i == 7 else 0) * 0, min(STYK - 4, x + 206), y - 52, y + 52, -499, w.vent)


def sciana_miasta():
    """Ściana zewnętrzna: promenada przy pasie jachtów i pięć poziomów miasta, każdy inny, wszystkie ciągłe wzdłuż biegu."""
    wyciag([(1850, -420), (1850, -300), (1862, -292), (1880, -292), (1890, -300), (2380, -300), (2380, -286), (2400, -280)], -STYK, STYK, [trawertyn, marmur, marmur, kosc, lupek, kosc, kosc])
    balustrada(-STYK, STYK, 1871, -292, 10, 23.65, w.steel, mosiadz); pudlo(-STYK, STYK, 1896, 1902, -300, -296, zar2, konce=False)
    arkada(-STYK, 32, P.AR, 2400, 32, -280, -190, -104, 42, marmur, kabina3, seg=6); wyciag([(2458, -280), (2458, -200), (2454, -196), (2454, -188), (2458, -184), (2458, -108)], -STYK, STYK, [w.glazing, marmur, marmur, marmur, kabina2]); plyta(-STYK, STYK, 2434, 2458, -130, zar); plyta(-STYK, STYK, 2402, 2433, -116, zar)
    gzyms(-STYK, STYK, 2400, -104, 36, 36, -1, marmur, kosc, kosc); plyta(-STYK, STYK, 2366, 2470, -68, lupek); balustrada(-STYK, STYK, 2372, -68, 10, 11.825, w.steel, mosiadz)
    pudlo(-STYK, STYK, 2384, 2406, -68, -60, kosc, konce=False); pudlo(-STYK, STYK, 2386, 2404, -60, -52, w.foliage, konce=False)
    wyciag([(2460, -68), (2460, 96)], -STYK, STYK, w.glazing)
    for z in (-30, 10, 50): pudlo(-STYK, STYK, 2450, 2460, z - 3, z + 3, kosc, konce=False)
    for i in range(16): x = -STYK + (i + .5) * 118.25; pudlo(x - 10, x + 10, 2440, 2460, -68, 96, marmur, dol=False)
    gzyms(-STYK, STYK, 2460, 96, 40, 34, -1, marmur, kosc, kosc); pudlo(-STYK, STYK, 2424, 2430, 128, 133, zar, konce=False)
    wyciag([(2424, 130), (2500, 130), (2500, 330)], -STYK, STYK, [lupek, w.glazing]); balustrada(-STYK, STYK, 2428, 134, 9, 23.65, w.steel, mosiadz)
    for z in (180, 230, 280): pudlo(-STYK, STYK, 2488, 2500, z - 4, z + 4, marmur, konce=False)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5; pudlo(x - 24, x + 24, 2468, 2500, 130, 330, kosc, dol=False); pudlo(x - 8, x + 8, 2464, 2468, 150, 310, w.glazing, dol=False)
    gzyms(-STYK, STYK, 2500, 330, 44, 40, -1, marmur, kosc, w.graphite); pudlo(-STYK, STYK, 2460, 2467, 368, 374, zar, konce=False)
    arkada(-STYK, 8, 236.5, 2520, 50, 370, 480, 640, 176, marmur, kosc, seg=10, rz=96); wyciag([(2568, 370), (2568, 600)], -STYK, STYK, szron_okna)
    for i in range(8):
        for d in (-44, 0, 44): pudlo(-STYK + (i + .5) * 236.5 + d - 3, -STYK + (i + .5) * 236.5 + d + 3, 2556, 2566, 370, 590, kosc, dol=False)
    gzyms(-STYK, STYK, 2520, 640, 50, 44, -1, marmur, kosc, kosc)
    # strop nawy bocznej: kasetony i linia światła w kalenicy
    wyciag([(2560, 684), (2560, 742), (1960, 768), (1860, 768), (1212, 742), (1212, 690)][::-1], -STYK, STYK, [kosc, trawertyn, w.graphite, trawertyn, kosc])
    pudlo(-STYK, STYK, 1890, 1930, 758, 764, zar, konce=False)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5
        for a, b in ((1212, 1860), (1960, 2560)): pudlo(x - 13, x + 13, a, b, 722, 756, kosc, dol=True)
    wyciag([(2900, 760), (2900, -640)], -STYK, STYK, w.titan)


szron_okna = w.nowy_kolor('AK • okna wysokie', (.95, .62, .30), .61)


def segment(studnia=False):
    posadzki(); arkady_nawy(); sklepienie(studnia); P.filar_i_leki(); sciana_miasta()
    with lustro_y(-1): P.filar_i_leki(); sciana_miasta()
    wyciag([(2900, -640), (-2900, -640)][::-1], -STYK, STYK, w.titan)
    return gotowe('Akwedukt · nawa ze studnią' if studnia else 'Akwedukt · nawa', 'tunel')


def nawy_boczne():
    """Pod rampą i centrum: same nawy boczne z pasami jachtów; środek zostaje wolny dla drogi okrętu."""
    for s in (-1, 1):
        with lustro_y(s): P.belka_oporowa(); P.pas(1550, False, prosta=True); P.filar_i_leki(); sciana_miasta()
    return gotowe('Akwedukt · nawy boczne', 'rampa')


def swiatla(baza, x, studnia=False):
    """Światło ogólne przęsła: z góry na nawę, z kalenic na nawy boczne i od dołu na sklepienie."""
    c = (1.0, .86, .69)
    baza.swiatlo(x, 0, 700, .62, (1300, 900), c, (0, 0, -1))
    if studnia: baza.swiatlo(x, 0, 1250, 4.2, (1150, 1150), (.88, .94, 1.0), (0, 0, -1))        # dzień wpada przez latarnię
    for s in (-1, 1): baza.swiatlo(x, s * 1900, 700, 1.4, (1700, 260), c, (0, s * .35, -1)); baza.swiatlo(x, s * 800, -440, .9, (1700, 150), c, (0, -s * .5, 1))
