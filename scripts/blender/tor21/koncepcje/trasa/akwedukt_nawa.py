# AKWEDUKT · nawa pod miastem (segment 1892 m). Ten sam rytm co na odkrytym torze, tylko od planety też stoi ściana: nawa główna z
# klingą w polerowanej posadzce, dwie nawy boczne z pasami jachtów, żebrowe sklepienie, a w ścianach zewnętrznych poziomy miasta.
# Co trzeci segment ma studnię: ośmioboczna latarnia przebija dno kanału, wokół niej za wielkimi szybami biegną galerie miasta.
# Forma z koncepcji „Akwedukt” (ak_tunel.py). Światło wzdłuż biegu jest mocne i ciągłe (kalenica, dwa żebra boczne, listwy nad
# arkadą), światło w żebrach poprzecznych przygaszone, bo w pędzie mija się rytmem. Nad arkadami biegnie wstęga na ekrany.
import random
import numpy as np
from akwedukt_bryly import *
import akwedukt_tor as T
import szyny

ZS = lambda y: 714 + 116 * (1 - min(1, (y / 1010) ** 2))                    # powłoka sklepienia nawy głównej
YN = 1008.0
KAP = -46.0                                          # kapitele niżej niż na torze: nad łukiem mieści się wstęga ekranu
Z_POS, Z_BOK = -598.0, -352.0                        # posadzka nawy głównej i naw bocznych
R_ST, C_ST, W_ST = 700.0, 290.0, 1.10                # studnia: połowa rozpiętości, połowa boku ośmioboku, zewnętrzne lico bębna (krotność)
EKRAN_NAWY = dict(x=842.0, dol=(1035.0, 577.0), gora=(1024.0, 633.0))        # 1684 × 57 m, po obu stronach nawy
OSM = [(-C_ST, -R_ST), (C_ST, -R_ST), (R_ST, -C_ST), (R_ST, C_ST), (C_ST, R_ST), (-C_ST, R_ST), (-R_ST, C_ST), (-R_ST, -C_ST)]
tafla_podlogi = w.glazing                            # polerowana czerń: na poziomej płaszczyźnie nie ma okien, zostaje odbicie


# ── Sklepienie ──
def _zebro(pkt, sz, gl, swiatlo=zar3):
    """Żebro sklepienia po łamanej (x, y): kamienny profil pod powłoką i linia światła w spodzie."""
    t = []
    for i, (x, y) in enumerate(pkt):
        a, b = pkt[max(0, i - 1)], pkt[min(len(pkt) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; d = hypot(dx, dy) or 1; t.append(((x, y, ZS(y)), (0, 0, 1), (dy / d, -dx / d, 0)))
    for pr, m in (([(4, -sz), (-.55, -sz), (-1, -sz * .55), (-1, sz * .55), (-.55, sz), (4, sz)], [kosc, marmur, trawertyn, marmur, kosc]), ([(-1.04, -sz * .30), (-1.04, sz * .30)], swiatlo)):
        V = []
        for (o, e, f), (x, y) in zip(t, pkt):
            h = min(gl, ZS(y) - 703.5); V.append([(max(-STYK, min(STYK, o[0] + f[0] * v)), o[1] + f[1] * v, o[2] + (u * h if u < 0 else u)) for u, v in pr])
        for i in range(len(V) - 1):
            for j in range(len(pr) - 1): czworokat(V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1], m[j] if isinstance(m, list) else m)


def sklepienie(studnia=False):
    RB, CB = R_ST * W_ST, C_ST * W_ST
    if not studnia:
        ys = [-YN + i * YN / 6 for i in range(13)]
        for a, b in zip(ys, ys[1:]): czworokat((-STYK, a, ZS(a)), (-STYK, b, ZS(b)), (STYK, b, ZS(b)), (STYK, a, ZS(a)), kosc)
    else:
        o = [(x * W_ST, y * W_ST) for x, y in OSM]; g = [(-STYK, -YN), (0, -YN), (STYK, -YN), (STYK, 0), (STYK, YN), (0, YN), (-STYK, YN), (-STYK, 0)]
        q = lambda p: (p[0], p[1], ZS(p[1]))
        for k in range(4):
            a, b, c = o[2 * k], o[(2 * k + 1) % 8], o[(2 * k + 2) % 8]; g0, g1, g2 = g[2 * k], g[(2 * k + 1) % 8], g[(2 * k + 2) % 8]
            wielokat([q(a), q(b), q(g1)], kosc); wielokat([q(b), q(c), q(g2)], kosc)
            for v, e0, e1 in ((a, g0, g1), (b, g1, g2)):                      # brzeg w styku idzie po tej samej krzywej co w zwykłym segmencie
                m = 6 if k % 2 else 1; t = [(e0[0] + (e1[0] - e0[0]) * i / m, e0[1] + (e1[1] - e0[1]) * i / m) for i in range(m + 1)]
                for i in range(m): wielokat([q(v), q(t[i + 1]), q(t[i])], kosc)
        latarnia()
    # żebra promieniste z głowic filarów
    for sx in (-1, 1):
        for sy in (-1, 1):
            for i, f in enumerate((13, 27, 41, 54, 66, 78)):
                a = f * pi / 180; dx, dy = sin(a), cos(a); L = min(STYK / dx, YN / dy)
                if studnia:                                                  # żebro kończy się na burcie bębna latarni
                    for j in range(1, 400):
                        x, y = STYK - dx * j * 4, YN - dy * j * 4
                        if x < RB and y < RB and x + y < RB + CB: L = min(L, j * 4); break
                n = 7; _zebro([(sx * (STYK - dx * L * j / n), sy * (YN - dy * L * j / n)) for j in range(n + 1)][::sx * sy], 13, 34)
            for r in (430, 800):                                             # łuki łączące
                _zebro([(sx * (STYK - r * sin(j * pi / 20)), sy * (YN - r * cos(j * pi / 20))) for j in range(2 if studnia and r > 500 else 11)][::sx * sy], 7, 18, trawertyn)
    for y in (-830, 830): _zebro([(-STYK, y), (0, y), (STYK, y)], 15, 30, zar0)      # dwa żebra boczne biegną przez wszystkie segmenty bez przerwy, także obok studni
    if not studnia:
        _zebro([(-STYK + i * STYK / 4, 0) for i in range(9)], 19, 40, zar0); _zebro([(0, YN - i * YN / 6) for i in range(13)], 15, 36)
        for r0, r1, h, m in ((150, 176, 42, marmur), (132, 150, 48, mosiadz), (96, 132, 40, w.graphite)):      # zwornik z wielkim kinkietem
            pierscien(0, 0, ZS(0) - h, r0, r1, m, 32, sufit=True); przemiec([((r1 * cos(-2 * pi * i / 32), r1 * sin(-2 * pi * i / 32), ZS(0)), (0, 0, 1), (0, 0, 0)) for i in range(33)], [(-h, 0), (0, 0)], m, zam=False)
        for r, h0, h1, m in ((132, 48, 40, mosiadz), (96, 40, 36, w.graphite)): przemiec([((r * cos(2 * pi * i / 32), r * sin(2 * pi * i / 32), ZS(0)), (0, 0, 1), (0, 0, 0)) for i in range(33)], [(-h0, 0), (-h1, 0)], m, zam=False)      # stopnie od środka
        pierscien(0, 0, ZS(0) - 36, 0, 96, szron, 24, sufit=True)
        for i in range(12): a = i * pi / 6; w.beam((22 * cos(a), 22 * sin(a), ZS(0) - 42), (112 * cos(a), 112 * sin(a), ZS(0) - 42), 7, mosiadz)
    else:
        for s in (-1, 1): _zebro([(s * STYK, 0), (s * 880, 0), (s * RB, 0)][::s], 19, 40, zar0)
    for s in (-1, 1):                                                        # łuk poprzeczny w styku, po połowie
        with lustro_x(s): _pol_luku()


def _pol_luku():
    pk = [(YN - i * YN / 8) for i in range(17)]
    for a, b in zip(pk, pk[1:]):
        ha, hb = min(46, ZS(a) - 703.5), min(46, ZS(b) - 703.5)
        czworokat((STYK - 34, a, ZS(a) + 2), (STYK - 34, a, ZS(a) - ha * .6), (STYK - 34, b, ZS(b) - hb * .6), (STYK - 34, b, ZS(b) + 2), marmur)
        czworokat((STYK - 34, a, ZS(a) - ha * .6), (STYK - 22, a, ZS(a) - ha), (STYK - 22, b, ZS(b) - hb), (STYK - 34, b, ZS(b) - hb * .6), kosc)
        czworokat((STYK - 22, a, ZS(a) - ha), (STYK, a, ZS(a) - ha), (STYK, b, ZS(b) - hb), (STYK - 22, b, ZS(b) - hb), marmur)
        czworokat((STYK - 7, a, ZS(a) - ha - 1), (STYK, a, ZS(a) - ha - 1), (STYK, b, ZS(b) - hb - 1), (STYK - 7, b, ZS(b) - hb - 1), zar3)


# ── Studnia ──
def latarnia(z1=930.0):
    """Bęben wisi poniżej kalenicy, więc z nawy widać jego burtę: dwie kondygnacje galerii za wielkimi szybami. W środku cztery
    poziomy miasta: stropy, słupy, balustrady, za szybą oświetlony ganek z zielenią i okna mieszkań."""
    k = lambda r, z: [(x * r, y * r, z) for x, y in OSM]
    def pas(r0, z0, r1, z1, m):
        a, b = k(r0, z0), k(r1, z1)
        for i in range(8): czworokat(a[i], b[i], b[(i + 1) % 8], a[(i + 1) % 8], m)      # w górę: licem do środka studni, na zewnątrz: licem w górę
    def zewn(r0, z0, r1, z1, m): pas(r1, z1, r0, z0, m)                      # to samo pole od strony nawy: licem na zewnątrz albo w dół
    def boki(r, z): e = k(r, z); return list(zip(e, e[1:] + e[:1]))
    def na(a, b, t): return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    RZ = W_ST                                                                # lico szyb bębna
    for r0, z0, r1, z1_, m in ((1.0, 706, RZ + .008, 706, marmur), (RZ + .008, 706, RZ + .014, 712, marmur), (RZ + .014, 712, RZ + .014, 724, kosc), (RZ + .014, 724, RZ - .004, 727, mosiadz), (RZ - .004, 727, RZ - .004, 733, zar2), (RZ - .004, 733, RZ + .010, 736, marmur),
                               (RZ + .010, 736, RZ + .010, 742, kosc), (RZ + .010, 742, RZ - .006, 744, marmur), (RZ + .006, 815, RZ + .006, 850, kosc)): zewn(r0, z0, r1, z1_, m)
    for z, h in ((744, 34), (781, 36)):                                      # dwie galerie: posadzka, ściana z oknami, strop z ciągłą linią światła
        zewn(RZ - .006, z, 1.052, z, w.slab); zewn(1.052, z, 1.052, z + h, w.glazing); zewn(1.052, z + h, RZ + .004, z + h, kosc); zewn(1.060, z + h - .6, 1.067, z + h - .6, zar0); zewn(RZ - .020, z + h - .6, RZ - .014, z + h - .6, zar2)
        zewn(RZ + .006, z + h - 1, RZ + .006, z + h + 4, marmur) if z < 760 else None
        pas(1.076, z + 5, 1.090, z + 5, zielen); zewn(1.090, z, 1.090, z + 5, kosc)
        for a, b in boki(1.0545, z):                                         # filary i nadproża ściany galerii
            for j in range(10): p, q = na(a, b, (j - .09) / 10 if j else 0), na(a, b, (j + .09) / 10); czworokat((*p, z), (*q, z), (*q, z + h), (*p, z + h), marmur)
        for a, b in boki(RZ, z):
            for j in range(5): p, q = na(a, b, j / 5), na(a, b, (j + 1) / 5); szyba([(*p, z + 1), (*q, z + 1), (*q, z + h - 1), (*p, z + h - 1)], w.szyba_b, ((a[0] + b[0]), (a[1] + b[1]), 0))
    for a, b in boki(RZ + .003, 744):
        for j in range(5): p = na(a, b, (j + .5) / 5) if 0 else na(a, b, j / 5); w.beam((*p, 742), (*p, 820), 15 if j else 26, marmur, n=4)
        for j in range(5): p = na(a, b, (j + .5) / 5); w.beam((*p, 743), (*p, 820), 4, mosiadz, n=4)
    pas(1.0, 706, 1.0, 724, marmur); pas(1.0, 724, .985, 728, mosiadz); pas(.985, 728, 1.0, 732, marmur)
    pas(1.004, 709, 1.004, 716, zar)
    z = 732.0; r = 1.0
    for i in range(4):
        pas(r, z, r + .036, z, w.slab); pas(r + .036, z, r + .036, z + 38, w.glazing); pas(r + .036, z + 38, r + .002, z + 38, trawertyn); pas(r + .022, z + 37.4, r + .012, z + 37.4, zar0); pas(r + .016, z + 4, r + .030, z + 4, zielen2 if i % 2 else zielen); pas(r + .016, z, r + .016, z + 4, kosc)
        pas(r + .002, z + 38, r - .004, z + 40, marmur); pas(r - .004, z + 40, r - .004, z + 45, marmur); pas(r - .004, z + 45, r + .004, z + 46, kosc)
        for a, b in boki(r + .003, z):
            n = 5; w.beam((a[0], a[1], z + 9), (b[0], b[1], z + 9), 2.4, mosiadz, n=3)
            for j in range(n):
                p, q = na(a, b, j / n), na(a, b, (j + 1) / n); w.beam((*p, z), (*p, z + 39), 10, marmur, n=4)
                f = 1.004; szyba([(p[0] * f, p[1] * f, z + .5), (q[0] * f, q[1] * f, z + .5), (q[0] * f, q[1] * f, z + 37), (p[0] * f, p[1] * f, z + 37)], w.szyba_b, (-(a[0] + b[0]), -(a[1] + b[1]), 0))
        z += 46; r += .004
    pas(r, z, r, z1, marmur); pas(r, z1, 1.10, z1, marmur); pas(1.02, z1, 1.02, z1 + 1, trawertyn)
    # rama prostokątna zakrywa wycięcie w dnie kanału
    q = 780.0; g = [(-q, -q), (0, -q), (q, -q), (q, 0), (q, q), (0, q), (-q, q), (-q, 0)]; u = k(1.02, z1 + 1)
    for i in range(4):
        a, b, c = u[2 * i], u[2 * i + 1], u[(2 * i + 2) % 8]; e = [(*g[(2 * i + d) % 8], z1 + 1) for d in range(3)]
        for t in ((e[0], e[1], a), (e[1], b, a), (e[1], e[2], b), (e[2], c, b)): wielokat(t, trawertyn)
        czworokat(*(((*e[p][:2], z) for p, z in ((0, z1 - 34), (2, z1 - 34), (2, z1 + 1), (0, z1 + 1)))), trawertyn)      # bok ramy, bo jej wierzch leży ponad dnem kanału


# ── Ściany nawy ──
def arkady_nawy():
    """Między nawami: jeden wielki łuk na przęsło, nad nim wstęga ekranu w kamiennej ramie, tryforium i linie światła."""
    zs, rx, rz, ga, y0, y1 = 196.0 + KAP, 838.0, 372.0, 50.0, 1040.0, 1212.0
    tor = tor_xz(0, zs, rx, rz, pi, 0, 33); z = [((o[0] + e[0] * 48, 0, o[2] + e[2] * 48), e, f) for o, e, f in tor]; z = [((-STYK, 0, zs), None, None)] + [q for q in z if abs(q[0][0]) < STYK] + [((STYK, 0, zs), None, None)]
    for s in (-1, 1):
        with lustro_y(s):
            T.archiwolta(tor, y0, y1, ga, 10); T.sciana_nad_lukiem(z, 700, y0, kosc, -1); T.sciana_nad_lukiem(z, 760, y1, kosc, 1)
            przemiec([((o[0] - e[0] * .6, y0 + 20, o[2] - e[2] * .6), e, f) for o, e, f in tor], [(0, 0), (0, 12)], zar, zam=False)
            przemiec([((o[0] - e[0] * .6, y1 - 30, o[2] - e[2] * .6), e, f) for o, e, f in tor], [(0, 0), (0, 10)], zar2, zam=False)
            # rama ekranu i tryforium jednym profilem, od dołu ku górze
            wyciag([(1040, 562), (1022, 567), (1022, 571), (1030, 573), (1030, 576), (1037, 576), (1026, 634), (1019, 634), (1019, 636), (1014, 638), (1014, 645), (1018, 648), (1018, 656), (1032, 658), (1032, 694), (1014, 698), (YN, 706), (YN, 716)], -STYK, STYK,
                   [marmur, marmur, zar0, mosiadz, mosiadz, podkladka, mosiadz, zar2, marmur, marmur, marmur, marmur, w.graphite, w.glazing, marmur, marmur, marmur])
            pudlo(-STYK, STYK, 1022, 1027, 657, 661, zar0, konce=False); szyba_ekranu(EKRAN_NAWY)
            for i in range(32): x = -STYK + (i + .5) * T.AR; pudlo(x - 10, x + 10, 1016, 1033, 656, 698, marmur, tyl=False)
            for sx in (-1, 1):
                with lustro_x(sx):                                           # wiązka służek z filara do żeber sklepienia, za nią blok między ekranami
                    pudlo(846, STYK, 1018, 1040, 562, 640, marmur, konce=True); pudlo(843, 847, 1016, 1040, 570, 640, mosiadz)
                    for x, r in ((STYK - 16, 13), (STYK - 46, 10), (STYK - 72, 10)): w.drum(x, 1016, 192 + KAP, r, 522 - KAP, marmur if r > 12 else kosc, 8)
                    for x in (STYK - 31, STYK - 59): pudlo(x - 2.4, x + 2.4, 1014, 1020, 198 + KAP, 700, zar3); pudlo(x - 2.4, x + 2.4, 1024, 1032, -280, 104 + KAP, zar2)
                    polblok(100, 1010, 1060, 640, 706, marmur, 14)


def posadzki():
    """Klingi leżą w posadzce: wokół każdej biegnie rowek ze światłem, dalej kamienna ława i polerowana ciemna tafla z mosiężnymi żyłami."""
    for s, y0 in ((1, 505.0), (-1, 465.0)):
        with lustro_y(s):
            wyciag([(y0, -652), (y0 + 9, -652), (y0 + 9, -640), (y0 + 21, -640), (y0 + 21, -646), (y0 + 25, -646), (y0 + 40, -614), (y0 + 60, -602), (580, -596), (602, -596), (606, Z_POS), (926, Z_POS), (930, -596), (950, -596), (956, -588), (956, -570), (964, -562), (1008, -562)], -STYK, STYK,
                   [w.graphite, w.graphite, zar0, w.graphite, w.graphite, kosc, marmur, marmur, kosc, mosiadz, tafla_podlogi, mosiadz, kosc, marmur, w.graphite, marmur, kosc])
            for y in (684, 848): plyta(-STYK, STYK, y - 2.5, y + 2.5, Z_POS + .5, mosiadz)
            for i in range(8): x = -STYK + (i + .5) * 236.5; plyta(x - 104, x + 104, 886, 912, Z_POS + .6, w.vent)
            T.belka(1.0, False, -562)
            for x in T.X_ZEBER:                                              # próg oporowy z zasobnikiem (od kosmosu) albo z rozetą wentylacji (od planety)
                T.plat(x - 17, x + 17, [(592, -574), (680, -570), (850, -562), (958, -548)], [(592, -600), (680, -600), (850, -600), (958, -600)], kosc)
                for d in (-1, 1): plyta(x + d * 9 - 2, x + d * 9 + 2, 596, 676, -571.4 + 1.2, mosiadz)
                if s > 0: T.zasobnik(x, 767, -556, .92, 20)
                else:
                    for r0, r1, h, m in ((74, 88, 6, marmur), (66, 74, 8, mosiadz), (0, 66, 3, w.vent)): pierscien(x, 767, -562 + h, r0, r1, m, 24)
                    przemiec([((x + 88 * cos(-2 * pi * i / 24), 767 + 88 * sin(-2 * pi * i / 24), 0), (0, 0, 1), (0, 0, 0)) for i in range(25)], [(Z_POS, 0), (-556, 0)], kosc, zam=False)
                    for r, h0, h1, u in ((74, 6, 8, -1), (66, 3, 8, 1)): przemiec([((x + r * cos(u * 2 * pi * i / 24), 767 + r * sin(u * 2 * pi * i / 24), 0), (0, 0, 1), (0, 0, 0)) for i in range(25)], [(-562 + h0, 0), (-562 + h1, 0)], mosiadz, zam=False)      # stopnie między nimi
    posadzki_boczne()


def _loze(s):
    """Kamienne łoże klingi bocznej: ciągła ława, której wierzch idzie za spodem klingi 8–10 m w jej głębi, więc klinga leży na niej w
    kotwach `wewn_spod` albo `zewn_spod` i `oporowa_spod`. Punkty (|y|, z) od toru na zewnątrz."""
    pas, ys = ('zewnetrzna', (1456, 1500, 1556, 1610, 1690, 1752, 1820, 1890, 1926)) if s > 0 else ('wewnetrzna', (1462, 1500, 1530, 1556, 1584, 1612, 1640))
    l = [(y, szyny.brzeg(pas, s * y)[0] + (10 if y < 1630 or s > 0 else 8)) for y in ys]
    return l if s > 0 else [(1436, -339)] + l                                # od toru wywinięte na ciemny skos krawędzi: dolna warga klingi wchodzi w kamień


def posadzki_boczne():
    """Posadzka nawy bocznej równo z krawędziami klingi. Wzdłuż klingi biegnie linia światła, za nią łoże:
    od kosmosu stopień niżej kamienne dno i ściana z płaskimi skarpami, od planety warga łoża zaraz za światłem."""
    for s, a, c in ((1, 1392.0, 1998.0), (-1, 1404.0, 1694.0)):
        yp = YP[s]; l = _loze(s); n = len(l) - 1; y0, y1 = l[0][0], l[-1][0]; dno_z = -440 if s > 0 else -392; prog = [(a + 16, -392), (y0 - 8, -392)] if s > 0 else [(a + 16, -366)]
        p = [(1244, Z_BOK - 6), (1250, Z_BOK), (1262, Z_BOK), (1266, Z_BOK - 1), (a - 34, Z_BOK - 1), (a - 30, Z_BOK), (a - 6, Z_BOK), (a, Z_BOK - 12), (a + 14, Z_BOK - 12)] + prog
        k = [kosc, kosc, mosiadz, tafla_podlogi, mosiadz, marmur, kosc, zar0, trawertyn] + [marmur] * len(prog)
        p += l + [(y1 + 6, dno_z), (c - 32, dno_z), (c - 28, Z_BOK - 18), (c - 18, Z_BOK - 12), (c - 6, Z_BOK - 12), (c, Z_BOK)]; k += [trawertyn] * n + [marmur, kosc, trawertyn, w.graphite, zar0, kosc]
        if yp > c + 30: p += [(c + 14, Z_BOK), (c + 16, Z_BOK - 1), (yp - 4, Z_BOK - 1), (yp - 2, Z_BOK)]; k += [marmur, mosiadz, tafla_podlogi, mosiadz]
        p += [(yp, Z_BOK), (yp, -300)]; k += [kosc if yp > c + 30 else marmur, trawertyn]
        with lustro_y(s):
            wyciag(p, -STYK, STYK, k)
            for i in range(8) if s > 0 else ():
                x = -STYK + (i + .5) * 236.5; q = (a + 22, -392), (a + 22, -386), (y0 - 2, -356), (y0 - 2, -392)
                czworokat(*((x - 9, *u) for u in q), kosc); czworokat(*((x + 9, *u) for u in q[::-1]), kosc); czworokat((x - 9, *q[1]), (x + 9, *q[1]), (x + 9, *q[2]), (x - 9, *q[2]), kosc); czworokat((x - 9, *q[0]), (x + 9, *q[0]), (x + 9, *q[1]), (x - 9, *q[1]), mosiadz)


YP = {1: 2014.0, -1: 1850.0}                         # krawędź promenady: od kosmosu dalej, bo pas z szyną oporową jest szerszy


# ── Poziomy miasta w ścianach zewnętrznych ──
szron_okna = w.nowy_kolor('AW • okna wysokie', (.95, .62, .30), .61)


def sciana_miasta(yp):
    """Ściana zewnętrzna: promenada przy pasie jachtów i pięć poziomów miasta, każdy inny, wszystkie ciągłe wzdłuż biegu.
    `yp` — krawędź promenady: przy szynie oporowej dalej niż przy lekkim pasie od planety."""
    wyciag([(yp, -300), (yp + 12, -292), (yp + 30, -292), (yp + 40, -300), (yp + 86, -300), (yp + 90, -299), (yp + 94, -300), (2114, -300), (2118, -299), (2146, -299), (2150, -300), (2156, -296), (2226, -296), (2232, -300), (2262, -300), (2266, -299), (2270, -300), (2336, -300), (2340, -299), (2344, -300), (2380, -300), (2380, -286), (2400, -280)], -STYK, STYK,
           [marmur, marmur, kosc, w.slab, kosc, kosc, lupek, kosc, kosc, kosc, kosc, zielen, kosc, w.slab, mosiadz, mosiadz, lupek, mosiadz, mosiadz, w.slab, kosc, kosc])
    balustrada(-STYK, STYK, yp + 21, -292, 10, 23.65, w.steel, mosiadz); pudlo(-STYK, STYK, yp + 46, yp + 52, -300, -296, zar2, konce=False); pudlo(-STYK, STYK, 2300, 2304, -300, -298.6, zar2, konce=False)
    for i in range(3):                                                       # tramwaje promenady na torze przy arkadach i wózki przy pasie
        x = -STYK + 240 + i * 590 + 80 * sin(i * 2.3 + yp); w.block(x, 2303, -299, 92, 15, 13, marmur, 4, 3); pudlo(x - 41, x + 41, 2295, 2311, -293.5, -289, kabina); w.block(x + 210, yp + 66, -299, 30, 11, 9, kosc, 3, 2); pudlo(x + 198, x + 222, yp + 60, yp + 72, -295, -292, kabina)
    arkada(-STYK, 32, T.AR, 2400, 32, -280, -190, -104, 42, marmur, kabina3, seg=6); wyciag([(2458, -280), (2458, -200), (2454, -196), (2454, -188), (2458, -184), (2458, -108)], -STYK, STYK, [w.glazing, marmur, marmur, marmur, kabina2]); plyta(-STYK, STYK, 2434, 2458, -130, zar); plyta(-STYK, STYK, 2402, 2433, -116, zar)
    gzyms(-STYK, STYK, 2400, -104, 36, 36, -1, marmur, kosc, kosc); plyta(-STYK, STYK, 2368, 2470, -68, lupek); balustrada(-STYK, STYK, 2372, -68, 10, 47.3, w.steel, mosiadz)
    pudlo(-STYK, STYK, 2384, 2406, -68, -60, kosc, konce=False); pudlo(-STYK, STYK, 2386, 2404, -60, -52, zielen, konce=False)
    wyciag([(2460, -68), (2460, 96)], -STYK, STYK, w.glazing)
    for z in (-30, 10, 50): pudlo(-STYK, STYK, 2450, 2460, z - 3, z + 3, kosc, konce=False)
    for i in range(16): x = -STYK + (i + .5) * 118.25; pudlo(x - 10, x + 10, 2440, 2460, -68, 96, marmur, dol=False, tyl=False)
    gzyms(-STYK, STYK, 2460, 96, 40, 34, -1, marmur, kosc, kosc); pudlo(-STYK, STYK, 2424, 2430, 128, 133, zar, konce=False)
    wyciag([(2424, 130), (2500, 130), (2500, 330)], -STYK, STYK, [lupek, w.glazing]); balustrada(-STYK, STYK, 2428, 134, 9, 47.3, w.steel, mosiadz)
    for z in (180, 230, 280): pudlo(-STYK, STYK, 2488, 2500, z - 4, z + 4, marmur, konce=False)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5; pudlo(x - 24, x + 24, 2468, 2500, 130, 330, kosc, dol=False, tyl=False); pudlo(x - 8, x + 8, 2464, 2468, 150, 310, w.glazing, tyl=False)
    gzyms(-STYK, STYK, 2500, 330, 44, 40, -1, marmur, kosc, w.graphite); pudlo(-STYK, STYK, 2460, 2467, 368, 374, zar, konce=False)
    arkada(-STYK, 8, 236.5, 2520, 50, 370, 480, 640, 176, marmur, kosc, seg=10, rz=96); wyciag([(2568, 370), (2568, 600)], -STYK, STYK, szron_okna)
    for i in range(8):
        for d in (-44, 0, 44): pudlo(-STYK + (i + .5) * 236.5 + d - 3, -STYK + (i + .5) * 236.5 + d + 3, 2556, 2566, 370, 590, kosc, dol=False)
    gzyms(-STYK, STYK, 2520, 640, 50, 44, -1, marmur, kosc, kosc)
    # strop nawy bocznej: kasetony i linia światła w kalenicy
    wyciag([(2560, 684), (2560, 742), (1960, 768), (1860, 768), (1212, 742), (1212, 690)], -STYK, STYK, [kosc, trawertyn, w.graphite, trawertyn, kosc])
    pudlo(-STYK, STYK, 1890, 1930, 758, 764, zar0, konce=False)
    for i in range(8):
        x = -STYK + (i + .5) * 236.5
        for a, b in ((1212, 1860), (1960, 2560)): pudlo(x - 13, x + 13, a, b, 722, 756, kosc, dol=True)


def _drzewa(ile=14):
    los = random.Random(12)
    for s in (-1, 1): T.aleja([(-STYK + (i + .5) * 2 * STYK / ile + los.uniform(-20, 20), s * (2191 + los.uniform(-12, 12)), -296, los.uniform(15, 23)) for i in range(ile)], los)


def boki():
    for s in (1, -1):
        with lustro_y(s): T.filar_i_leki(KAP, -562, sterczyny=False, wnetrze=True); sciana_miasta(YP[s])
    _drzewa()


def _ekrany(gdzie, rodzaj):
    """Wstęgi ekranów nad arkadami: po każdej stronie nawy osobna część, jeden arkusz."""
    return [ekran(f'Ekran · {gdzie}, od {skad}', rodzaj, EKRAN_NAWY, s) for s, skad in ((1, 'kosmosu'), (-1, 'planety'))]


def boczna(pelna=True):
    """Pod rampą: nawy boczne z pasami jachtów idą dalej prosto. Na pierwszych przęsłach (`pelna`) stoi jeszcze ściana nawy głównej z
    ekranami i posadzka z pustym rowem po klindze, bo widać je z rampy; dalej okręt jest już nad dnem kanału."""
    if pelna:
        posadzki(); arkady_nawy(); plyta(-STYK, STYK, -466, 506, -690, w.graphite); wyciag([(506, -690), (506, -652)], -STYK, STYK, w.titan); wyciag([(-466, -652), (-466, -690)], -STYK, STYK, w.titan)
        for s in (-1, 1):
            with lustro_y(s): wyciag([(YN, 716), (1016, 722), (1016, 742), (1050, 752), (1212, 768), (1212, 897)], -STYK, STYK, [marmur, kosc, marmur, trawertyn, w.graphite]); pudlo(-STYK, STYK, 1012, 1016, 724, 729, zar0, konce=False)
    else:
        posadzki_boczne()
        for s in (-1, 1):
            with lustro_y(s): T.belka(1.0, False, -562); wyciag([(1212, 690), (1211.5, 690), (1211.5, 768), (1212, 897)], -STYK, STYK, [kosc, kosc, w.graphite])      # brzeg stropu nawy bocznej od strony rampy, nad nim ciemna ściana do dna kanału
    boki(); czesci = [gotowe('Akwedukt · nawy boczne przy rampie' if pelna else 'Akwedukt · nawy boczne', 'rampa')]
    if pelna:
        czesci += _ekrany('ściana przy rampie', 'rampa')
    return czesci


def koniec_nawy():
    """Czoło nawy głównej od strony rampy: pachwina nad sklepieniem aż pod dno kanału, żeby z rampy nie było widać wierzchu sklepienia.
    X = 0 na końcu ostatniego przęsła nawy."""
    ys = [-YN + YN * i / 8 for i in range(17)]
    for a, b in zip(ys, ys[1:]): wielokat([(0, a, ZS(a) - min(46, ZS(a) - 703.5)), (0, b, ZS(b) - min(46, ZS(b) - 703.5)), (0, b, 897), (0, a, 897)], trawertyn)
    return gotowe('Akwedukt · koniec nawy przy rampie', 'rampa')


def koniec_scian():
    """Czoło muru i posadzki za ostatnim przęsłem `boczna(True)`: dalej są już same nawy boczne. X = 0 na jego końcu."""
    for s in (-1, 1):
        with lustro_y(s):
            for p in ([(1040, 150), (1212, 150), (1212, 769), (1050, 753), (1040, 749)], [(1040, 562), (1040, 720), (1008, 716), (1008, 640)], [(485, -690), (1006, -690), (1006, -563), (964, -563), (956, -597), (580, -597), (560, -604), (530.0 if s > 0 else 490.0, -650)]): wielokat([(0, *q) for q in p], trawertyn)
    return gotowe('Akwedukt · koniec ścian przy rampie', 'rampa')


# ── Rampa ──
OBUDOWA = [(505, -652), (514, -652), (514, -640), (526, -640), (526, -646), (530, -646), (545, -614), (565, -602), (580, -596), (602, -596), (606, Z_POS), (866, Z_POS), (870, -596), (890, -596), (896, -566), (904, -520), (916, -500), (960, -492), (984, -500), (996, -520), (996, -640), (960, -692), (700, -726), (300, -735), (-300, -735), (-560, -718), (-706, -676), (-712, -640), (-712, -596), (-700, -590), (-676, -590), (-672, -596), (-668, Z_POS), (-572, Z_POS), (-568, -596), (-540, -596), (-525, -602), (-505, -614), (-490, -646), (-486, -646), (-486, -640), (-474, -640), (-474, -652), (-465, -652)]


def czolo_obudowy(strona):
    """Czoło kamiennej obudowy na początku (−1) albo na końcu (1) rampy: przekrój wystaje ponad posadzkę nawy, więc bez niego widać pustą skrzynię."""
    for obrys, m in ((OBUDOWA, marmur),) + (((szyny.BRYLA['glowna_tunel'], w.graphite),) if strona > 0 else ()):      # na końcu rampy kończy się też sama klinga
        p = np.array([(0.0, *q) for q in obrys]); lewo = (p[:, 1] * np.roll(p[:, 2], -1) - np.roll(p[:, 1], -1) * p[:, 2]).sum() > 0; R.zaslepka(p, m, lewo != (strona > 0))
    return gotowe(f'Akwedukt · czoło rampy, {"początek" if strona < 0 else "koniec"}', 'rampa')


def policzki(dl=szyny.DL_RAMPY):
    """Ćwierć przęsła kamiennej obudowy klingi na rampie (jeszcze prosta, wygina ją `siatki.po_osi`): od kosmosu ciężki mur oporowy,
    od planety lekka krawędź z balustradą; pod spodem skrzynia nośna z wręgami."""
    a, b = -dl / 2, dl / 2
    wyciag(OBUDOWA, a, b,
           [w.graphite, w.graphite, zar0, w.graphite, w.graphite, kosc, marmur, marmur, kosc, mosiadz, tafla_podlogi, mosiadz, kosc, w.graphite, w.graphite, marmur, marmur, marmur, kosc, marmur, trawertyn, w.titan, w.graphite, w.graphite, w.graphite, w.titan, kosc, marmur, marmur, marmur, mosiadz, mosiadz, tafla_podlogi, mosiadz, kosc, marmur, marmur, kosc, w.graphite, w.graphite, zar0, w.graphite, w.graphite])
    pudlo(a, b, 996, 1000, -600, -595, zar2, konce=False); pudlo(a, b, -716, -712, -612, -607, zar2, konce=False); balustrada(a, b, -694, -590, 9, 23.65, w.steel, mosiadz); balustrada(a, b, 972, -496, 9, 23.65, w.steel, mosiadz)
    for y in (690, 780): plyta(a, b, y - 2.5, y + 2.5, Z_POS + .5, mosiadz)
    plyta(a + 60, b - 60, 812, 842, Z_POS + .6, w.vent)
    przemiec(tor_yz([(1002, -560), (1002, -644), (962, -699), (700, -733), (300, -742), (-300, -742), (-562, -725), (-714, -681), (-718, -640)], 0), [(-6, -16), (5, -13), (5, 13), (-6, 16)], [marmur, kosc, marmur], zam=False)
    return gotowe('Akwedukt · obudowa rampy', 'rampa')


def slup(h, nazwa):
    """Podpora rampy: dwa kamienne filary spięte łukiem; Z = 0 na posadzce, wierzch h pod skrzynią."""
    for y in (-420, 640):
        for z0, z1, a, b, m in ((0, 40, 120, 130, kosc), (40, 50, 108, 118, mosiadz), (50, h - 60, 84, 92, marmur), (h - 60, h - 50, 96, 104, mosiadz), (h - 50, h + 30, 108, 122, kosc)):
            if z1 > z0: w.block(0, y, z0, a, b, z1 - z0, m, 16)
        if h > 160: pudlo(-43, 43, y - 14, y + 14, 70, h - 80, w.glazing, dol=False)
    if h > 260: przemiec(tor_yz(bezier((-376, h - 230), (-300, h - 40), (520, h - 40), (596, h - 230), 12)), [(-14, -30), (14, -30), (14, 30), (-14, 30)], [kosc, trawertyn, marmur, trawertyn])
    return gotowe(nazwa, 'rampa')


def strop_przed_rampa(dl, nazwa='Akwedukt · strop przed rampą'):
    """Kasetonowy strop między końcem nawy a otworem w dnie kanału (i kawałek za otworem). Z = 0 na dnie kanału, wszystko wisi pod nim; linie światła
    prowadzą w otwór."""
    a, b = -dl / 2, dl / 2; plyta_dol = lambda x0, x1, y0, y1, z, m: czworokat((x0, y1, z), (x1, y1, z), (x1, y0, z), (x0, y0, z), m)
    plyta_dol(a, b, -1300, 1300, -3, lupek)
    for y in (-1230, -830, -415, 0, 415, 830, 1230): pudlo(a, b, y - 17, y + 17, -13, -3, kosc if y else marmur, konce=False); plyta_dol(a, b, y - 6, y + 6, -13.6, zar0)
    n = max(1, round(dl / 473))
    for i in range(n + 1): x = a + i * dl / n; pudlo(max(a, x - 16), min(b, x + 16), -1300, 1300, -11, -3, trawertyn)
    return gotowe(nazwa, 'rampa')


def rama_wylotu(x0, x1, y):
    """Kamienne obramienie otworu w dnie kanału: zakrywa surowe krawędzie cięcia i prowadzi wzrok linią światła. X od środka, Z od dna."""
    d = (x1 - x0) / 2
    for s in (-1, 1):
        with lustro_y(s):
            wyciag([(y + 6, -104), (y - 10, -100), (y - 10, -72), (y - 4, -66), (y - 4, -30), (y - 12, -24), (y - 12, 14), (y, 26), (y + 60, 26), (y + 76, 12), (y + 76, 0)], -d, d, [trawertyn, marmur, marmur, w.glazing, marmur, marmur, marmur, kosc, marmur, trawertyn]); pudlo(-d, d, y - 15, y - 12, -6, 0, zar0, konce=False); pudlo(-d, d, y - 13, y - 10, -88, -83, zar2, konce=False)
    for q, u in ((-d, 1), (d, -1)): pudlo(*sorted((q - u * 60, q + u * 14)), -y - 76, y + 76, -104, -3, marmur); pudlo(*sorted((q - u * 60, q - u * 61.5)), -y + 40, y - 40, -78, -30, w.glazing); [pudlo(*sorted((q - u * 60, q - u * 66)), v - 9, v + 9, -84, -24, marmur) for v in range(-1100, 1101, 220)]; pudlo(*sorted((q - u * 58, q - u * 63)), -y, y, -96, -91, zar3)
    # attyka na dalekim końcu: domyka widok spod dna w głąb ciemnego kanału; klinga na rampie przechodzi 70 m nad nią
    g = d - 14; pudlo(g + 6, d + 60, -y - 76, y + 76, -3, 84, marmur, dol=False); pudlo(g - 4, d + 64, -y - 80, y + 80, 84, 95, kosc); pudlo(g + 2, g + 6, -y, y, 14, 66, w.glazing); pudlo(g - 6, g, -y, y, 70, 75, zar0); pudlo(g, g + 6, -y, y, 2, 7, mosiadz)
    for v in range(-1100, 1101, 220): pudlo(g - 4, g + 6, v - 9, v + 9, -3, 84, marmur, dol=False)
    return gotowe('Akwedukt · rama wylotu', 'rampa')


# ── Zamknięcie przy muszli „Struny” ──
def portal():
    """Czoło nawy przy przejściu z muszli (X = −946): trzy bramy, między nimi filary z oknami, nad nimi fryz z linią światła."""
    x0, x1 = -STYK, -STYK + 26
    def lico(p, m): q = [(x0, *a) for a in p]; wielokat(q, m); wielokat(q[::-1], m)      # punkty (y, z); z obu stron: przez arkady widać płytę także od środka nawy
    for s in (-1, 1):
        with lustro_y(s):
            lico([(1006, -640), (1006, 706), (1245, 706), (1245, -640)], marmur)                      # filar między nawami w całym przekroju
            lico([(1245, -640), (1245, Z_BOK - 12), (2560, Z_BOK - 12), (2560, -640)], trawertyn); lico([(YP[s], Z_BOK - 12), (YP[s], -300), (2400, -300), (2400, Z_BOK - 12)], marmur)
            for y0, y1 in ((1245, 1386 if s > 0 else 1398), (1998 if s > 0 else 1694, YP[s])): lico([(y0, Z_BOK - 12), (y0, Z_BOK), (y1, Z_BOK), (y1, Z_BOK - 12)], marmur)
            for (y0, z0), (y1, z1) in zip(SCHODY, SCHODY[1:]): lico([(y0, z0), (y0, z1), (2860, z1), (2860, z0)], kosc)
            l = [(y, max(z, Z_BOK - 12)) for y, z in ([] if s > 0 else [(1421, -366)]) + _loze(s)]      # łoże klingi ponad progiem posadzki
            for (y0, z0), (y1, z1) in zip(l, l[1:]):
                if max(z0, z1) > Z_BOK - 12: lico([(y0, Z_BOK - 12), (y0, z0), (y1, z1), (y1, Z_BOK - 12)], marmur)
            lico([(1245, 690), (1245, 800), (1700, 800), (1700, 745)], marmur); lico([(1700, 745), (1700, 800), (2300, 780), (2560, 720), (2560, 690)], marmur)
    for s, y0 in ((1, 505.0), (-1, 465.0)):                                  # próg posadzki: muszla ma podłogę niżej
        with lustro_y(s):
            lico([(y0 + 25, -720), (y0 + 25, -646), (y0 + 40, -614), (y0 + 60, -602), (580, -596), (956, -596), (956, -570), (964, -562), (1006, -562), (1006, -720)], marmur)
            for z0, z1, m in ((-612, -608, zar0), (-664, -640, w.vent)): czworokat((x0 - .4, y0 + 62, z0), (x0 - .4, 990, z0), (x0 - .4, 990, z1), (x0 - .4, y0 + 62, z1), m); czworokat((x0 - .4, y0 + 62, z1), (x0 - .4, 990, z1), (x0 - .4, 990, z0), (x0 - .4, y0 + 62, z0), m)
    n = 14; ys = [-YN + 2 * YN * i / n for i in range(n + 1)]                 # pachwina nad sklepieniem nawy głównej aż do muszli
    for a, b in zip(ys, ys[1:]): lico([(a, ZS(a) - min(46, ZS(a) - 703.5)), (a, 846), (b, 846), (b, ZS(b) - min(46, ZS(b) - 703.5))], kosc)      # razem z połówką łuku poprzecznego
    for s in (-1, 1):                                                        # połówki łęków w styku: bez płyty widać by było ich puste wnętrze
        with lustro_y(s):
            for luk, g in ((T.LEK_G, lambda i: 98 - 42 * min(1, i / 24 * 1.5)), (T.LEK_D, lambda i: 33)):
                r = tor_yz(luk)
                for i, ((o, e, _), (q, f, _)) in enumerate(zip(r, r[1:])):
                    a, b = g(i), g(i + 1); lico([(o[1] - e[1] * a, o[2] - e[2] * a), (o[1] + e[1] * a, o[2] + e[2] * a), (q[1] + f[1] * b, q[2] + f[2] * b), (q[1] - f[1] * b, q[2] - f[2] * b)], marmur)
    return gotowe('Akwedukt · czoło nawy', 'tunel')


SCHODY = ((2400, -300), (2460, -68), (2500, 130), (2520, 370), (2560, 690))


def segment(studnia=False):
    posadzki(); arkady_nawy(); sklepienie(studnia); boki(); czesci = [gotowe('Akwedukt · nawa ze studnią' if studnia else 'Akwedukt · nawa', 'tunel')]
    return czesci + _ekrany('nawa ze studnią' if studnia else 'nawa', 'tunel')


def swiatla(baza, x, studnia=False):
    """Światło ogólne przęsła: z góry na nawę, z kalenic na nawy boczne i od dołu na sklepienie."""
    c = (1.0, .86, .69)
    baza.swiatlo(x, 0, 700, .62, (1300, 900), c, (0, 0, -1))
    if studnia: baza.swiatlo(x, 0, 1250, 4.2, (1150, 1150), (.88, .94, 1.0), (0, 0, -1))        # dzień wpada przez latarnię
    for s in (-1, 1): baza.swiatlo(x, s * 1900, 700, 1.4, (1700, 260), c, (0, s * .35, -1)); baza.swiatlo(x, s * 800, -540, .9, (1700, 150), c, (0, -s * .5, 1))
