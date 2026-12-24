# R01, układ lokalny pochylni. Wspólne narzędzia siatki z porty-ringu-c.py.
# +Y w stronę podejścia, +Z w górę. Bez zależności od zegara lub generatora losowego.

def suwnica(cx, y, side):
    """Dwudźwigarowa suwnica na szynach rozstawionych co 3340 j."""
    ident = 'R01 / ' + ('A' if cx > 0 else 'B')
    for s in (-1, 1):
        x = cx + s*1670
        # Wózki jezdne. Koła obracają się wokół osi X, podwozie schodzi do szyny.
        block(x, y, 858, 404, 1160, 94, graphite, 45, 16)
        block(x, y, 946, 372, 1128, 39, signal, 37)
        block(x, y, 985, 172, 562, 42, steel, 19)
        for j in (-1, 1):
            u = y+j*398
            block(x, u, 834, 468, 382, 106, steel, 46, 26)
            for k in (-1, 1):
                q = u+k*93
                beam((x-213,q,890), (x+213,q,890), 152, void, n=10)
                beam((x-228,q,890), (x+228,q,890), 95, champagne, n=8)
                beam((x-237,q,890), (x+237,q,890), 46, graphite, n=6)
            block(x, u, 974, 406, 344, 144, signal, 36, 24)
            block(x, y+j*580, 879, 332, 38, 86, graphite, 10)
            block(x, y+j*602, 905, 202, 10, 23, strip)

            # Portyk widoczny od czoła i wzdłuż szyny. Rozwidlone podpory z siłownikiem.
            a = (x, y+j*414, 1084)
            b = (x+s*98, y+j*204, 1756)
            beam(a, b, 223, signal, 208)
            beam((x, y+j*536, 1092), (x+s*98, y+j*335, 1760), 74, graphite, 66)
            beam((x, y+j*547, 1095), (x+s*46, y+j*454, 1400), 41, champagne, 68)
            beam((x+s*52, y+j*475, 1418), (x+s*91, y+j*394, 1689), 23, strip, 19)
            beam((x-s*104, y+j*385, 1104), (x-s*86, y+j*189, 1640), 45, steel, 67)
            beam((x-s*132, y+j*186, 1285), (x-s*468, y+j*199, 1862), 104, signal, 124)
            beam((x-s*159, y+j*196, 1337), (x-s*330, y+j*201, 1624), 112, graphite, 129)
            beam((x-s*54, y+j*296, 1248), (x-s*135, y+j*183, 1296), 134, steel, 110)
        block(x, y, 1207, 288, 756, 114, signal, 26, 16)
        beam((x-173,y,1266), (x+173,y,1266), 214, graphite, n=10)
        beam((x-185,y,1266), (x+185,y,1266), 137, champagne, n=10)
        beam((x-189,y,1266), (x+189,y,1266), 81, signal, n=8)
        # Węzeł podparcia mostu. Rozdzielnie napędu i światła końca szyny.
        block(x+s*48, y, 1688, 425, 839, 160, graphite, 78, 28)
        block(x+s*48, y, 1842, 492, 805, 416, signal, 82, 42)
        block(x+s*46, y, 2250, 362, 664, 52, steel, 34)
        block(x+s*15, y, 2300, 252, 526, 82, porcelain, 48, 23)
        for j in (-1, 1):
            u = y+j*402
            beam((x+s*33,u,2050), (x+s*33,u+j*27,2050), 272, graphite, n=12)
            beam((x+s*33,u+j*24,2050), (x+s*33,u+j*48,2050), 192, brass, n=12)
            beam((x+s*33,u+j*46,2050), (x+s*33,u+j*63,2050), 134, steel, n=8)
            beam((x+s*33,u+j*62,2050), (x+s*33,u+j*69,2050), 78, strip, n=8)
            block(x+s*55, y+j*280, 2300, 102, 96, 93, graphite, 20)
            drum(x+s*55, y+j*280, 2393, 32, 63, alert, 8)
        for j in range(6):
            block(x+s*298, y+90*j-225, 1900, 43, 62, 266, graphite)
        # Łańcuchy kablowe wiszące po zewnętrznej stronie podpory.
        block(x+s*360,y,1920,492,525,107,steel,28,17)
        for z in (2061,2106):
            block(x+s*593,y,z,9,511,8,signal)
        for j in range(5):
            block(x+s*593,y+j*122-244,2023,9,9,91,brass)
            u = y+84*j-167
            line([(x+s*(515-j*33),u,1936),(x+s*(508-j*31),u,1760),
                  (x+s*(447-j*26),u,1616+j*14),(x+s*(357-j*21),u,1552+j*12),
                  (x+s*240,u,1537+j*10),(x+s*111,u,1592+j*15)],14,
                 brass if j == 2 else void)
        # Kierunkowe oprawy robocze pod stopą mostu.
        for j in (-1, 1):
            p = (x-s*140, y+j*327, 1690)
            q = (x-s*237, y+j*365, 1595)
            beam(p, q, 129, graphite, 113)
            beam(q, (x-s*245, y+j*368, 1587), 96, strip, 75)
    section(ident + ' / Podwozia i podpory')

    # Dwa ażurowe dźwigary Warrena z pasami skrzynkowymi. Wolna przestrzeń
    # pomiędzy nimi mieści cztery wielokrążki i prowadzenie lin podnoszenia.
    for j in (-1, 1):
        u = y+j*206
        block(cx, u, 1834, 3136, 199, 104, signal, 28, 12)
        block(cx, u, 1810, 3100, 149, 24, graphite)
        block(cx, u, 2158, 3100, 191, 86, signal, 22, 12)
        block(cx, u, 2242, 3072, 102, 28, graphite)
        block(cx, u, 2270, 3072, 54, 18, champagne)
        for i in range(-6, 6):
            x = cx + i*240
            z0, z1 = (1910, 2180) if i % 2 == 0 else (2180, 1910)
            beam((x,u,z0), (x+240,u,z1), 93, signal, 66)
            beam((x,u-j*62,z1), (x+240,u-j*62,z0), 24, steel, 40)
            # Ciepłe lampy pod mostem, turkusowe znaczniki pozycjonowania na burtach.
            if i % 2 == 0:
                block(x+120, u, 1793, 162, 89, 17, strip)
            block(x+120, u+j*101, 1853, 221, 12, 38, graphite)
            if i % 3 == 0:
                block(x+120, u+j*109, 1861, 142, 6, 17, aqua)
            block(x, u+j*126, 2234, 16, 16, 109, steel)
            block(x, u+j*95, 1932, 9, 8, 84, brass)
            if i%2 == 0:
                line([(x,u-42,2180),(x+108,u-42,2055),(x+227,u-42,2028),
                      (x+384,u-42,2070),(x+479,u-42,2182)], 10, void)
        # Kładka rewizyjna z podwójną poręczą.
        block(cx, u+j*93, 2216, 3050, 108, 27, graphite)
        for z in (2290, 2336):
            block(cx, u+j*126, z, 3060, 13, 12, signal)
        for z in (1970,2010):
            block(cx,u+j*95,z,2920,9,8,brass)
        # Oznakowanie od strony wlotu i kratownicy.
        block(cx, u+j*104, 1904, 350, 38, 300, graphite, 10)
        for k in (-1, 1):
            for z in (1976, 2080):
                beam((cx+k*110,u+j*127,z+54), (cx,u+j*127,z), 16, signal, 43)
        for s in (-1, 1):
            for i in range(3):
                x = cx+s*(1140+98*i)
                beam((x,u+j*106,2165), (x+s*41,u+j*106,2237), 16, graphite, 46)
    for s in (-1, 1):
        block(cx+s*1425, y, 1927, 98, 392, 241, steel)
    section(ident + ' / Most kratownicowy')

    # Przeszklona sterówka przy filarze przeciwnym do wyciągarki. Wsporniki,
    # osłona przeciwsłoneczna, słupki szyb i podwieszony reflektor.
    x = cx-side*1190
    u = y+423
    for s in (-1, 1):
        beam((x+s*167,y+202,1966), (x+s*167,u,1702), 70, steel, 93)
    block(x, u, 1547, 449, 362, 87, graphite, 85, 15)
    block(x, u, 1628, 495, 378, 49, porcelain, 66)
    block(x, u, 1675, 463, 343, 84, technika, 71)
    block(x, u, 1759, 469, 349, 69, sterownia, 73)
    block(x, u, 1826, 501, 386, 43, champagne, 72)
    block(x, u, 1867, 529, 390, 51, porcelain, 75, 22)
    for i in range(-2,3):
        block(x+i*78, u+173, 1671, 11, 12, 161, steel)
        for k in (-1,1):
            block(x+i*71+k*19, u+172, 1689+(i*i+k+1)*6, 14, 4, 12, soft)
    block(x,u+172,1768,312,6,9,champagne)
    for s in (-1,1):
        block(x+s*160,u+190,1638,93,9,16,aqua)
        block(x+s*232,u,1671,17,17,161,steel)
    drum(x, u, 1492, 82, 56, steel, 10)
    drum(x, u, 1480, 63, 12, strip, 10)
    section(ident + ' / Sterówka')

    # Dwa silniki i bębny linowe na wózku. Policzki przejmują pionowe
    # obciążenie i przekazują je na obydwie szyny, bez belki w świetle haka.
    x = cx+side*800
    for j in (-1, 1):
        u = y+j*206
        block(x, u, 2288, 746, 186, 109, steel, 43, 16)
        block(x, u, 2396, 795, 195, 59, signal, 24)
        for i in (-1, 1):
            a = x+i*288
            beam((a,u-106,2346), (a,u+106,2346), 142, graphite, n=10)
            beam((a,u-112,2346), (a,u+112,2346), 87, brass, n=8)
        block(x,u+j*97,2311,312,33,65,void,11)
        for i in range(-2,3):
            block(x+i*57,u+j*115,2330,34,10,27,strip)
    for s in (-1,1):
        a = x+s*186
        beam((a,y-249,2522), (a,y+249,2522), 172, graphite, n=12)
        for k in (-1,1):
            for t in (108,236):
                beam((a,y+k*t,2522), (a,y+k*(t+23),2522), 213, signal, n=12)
            beam((a,y+k*258,2522), (a,y+k*323,2522), 146, porcelain, n=10)
        for t in range(-4,5):
            beam((a,y+t*22-4,2522), (a,y+t*22+4,2522), 183, steel, n=10)
        block(x+s*333,y,2430,117,470,166,porcelain,19,23)
        for k in (-1,1):
            block(x+s*327,y+k*175,2596,44,55,33,alert)
        # Zblocze dolne ma mniejszy rozstaw niż bębny.
        for j in (-1, 1):
            for k in (-1, 1):
                beam((a+k*73,y+j*92,2519), (x+s*149+k*49,y+j*79,1511), 13, steel)
            beam((x+s*149,y+j*53,1511), (x+s*149,y+j*102,1511), 125, graphite, n=10)
            beam((x+s*149,y+j*102,1511), (x+s*149,y+j*118,1511), 83, brass, n=8)
    block(x,y,1403,520,240,94,signal,45,19)
    block(x,y,1389,402,204,26,steel,28)
    for j in (-1,1):
        for h in (1519,1551):
            block(x,y+j*114,h,431,8,7,signal)
        for k in range(-2,3):
            block(x+k*106,y+j*114,1480,7,7,74,brass)
    for s in (-1,1):
        for j in (-1,1):
            beam((x+s*146,y+j*75,1398), (x+s*201,y+j*75,1300), 61, signal, 58)
            beam((x+s*201,y+j*75,1300), (x+s*119,y+j*75,1264), 57, graphite, 50)
            block(x+s*120,y+j*75,1242,37,62,47,champagne,7)
        block(x+s*132,y+s*122,1434,119,15,28,aqua)
    section(ident + ' / Wózek z chwytakiem')


def ramie(x, y, sign):
    """Manipulator przy burcie. Znak określa zwrot od ściany ku osi pochylni."""
    def p(dx, z, dy=0):
        return (x+sign*dx, y+dy, z)

    # Obrotnica i potrójne łożysko ramienia.
    drum(x, y, 170, 171, 33, graphite, 10)
    drum(x, y, 203, 160, 22, champagne, 10, 137)
    drum(x, y, 225, 119, 46, steel, 10)
    drum(x, y, 271, 117, 10, aqua, 10)
    block(x, y, 281, 198, 211, 52, signal, 26)
    for dx,z,r in [(0,330,73), (245,465,65), (145,687,69), (437,667,46)]:
        beam(p(dx,z,-112), p(dx,z,112), 2*r, graphite, n=8)
        beam(p(dx,z,-121), p(dx,z,121), 1.53*r, champagne, n=8)
        beam(p(dx,z,-127), p(dx,z,127), .96*r, steel, n=8)
        beam(p(dx,z,-130), p(dx,z,130), .48*r, signal, n=6)
    # Równoległe ramiona, odsłonięte tłoczyska i kanał zasilania narzędzia.
    for j in (-1,1):
        line([p(0,330,j*76), p(245,465,j*76), p(145,687,j*76)], 54, signal, 97)
        beam(p(145,687,j*76),p(437,667,j*76), 54, porcelain, 79)
        beam(p(186,690,j*105),p(394,676,j*105), 10, signal, 24)
        beam(p(63,305,j*28),p(203,365,j*28), 36, steel, 36)
        beam(p(202,364,j*28),p(250,429,j*28), 26, champagne, 26)
    beam(p(262,468),p(330,598), 63, steel, 60)
    beam(p(330,598),p(371,672), 34, champagne, 32)
    line([p(-75,322), p(-63,535), p(116,724), p(270,758), p(436,706)], 25, graphite)
    for j in (-1,1):
        line([p(70,316,j*57), p(45,458,j*72), p(67,597,j*64),
              p(170,642,j*57), p(312,596,j*50), p(439,650,j*39)], 14, void)
        beam(p(245,699,j*108), p(332,692,j*108), 9, graphite, 30)
        block(x+sign*416,y+j*114,689,34,11,14,brass)
    beam(p(157,679),p(433,673), 81, graphite, 95)
    beam(p(427,670),p(536,617), 116, signal, 83)
    # Blok głowicy spawalniczej i parzyste dysze z osłonami optyki.
    block(x+sign*533,y,581,94,168,92,graphite,16,12)
    for j in (-1,1):
        beam(p(571,627,j*48),p(612,622,j*48), 58, brass, n=6)
        beam(p(610,622,j*48),p(642,618,j*48), 33, steel, n=6)
        beam(p(640,618,j*48),p(648,617,j*48), 23, aqua, n=6)
    block(x+sign*529,y,673,39,106,14,strip)
    section('R01 / Manipulator ' + ('P' if sign < 0 else 'L'))


def pier(cx, side):
    """Wewnętrzne nabrzeża R01. Promień u rośnie od osi pochylni ku pirsom."""
    ident = 'D01' if side > 0 else 'D02'
    for s in (-1, 1):
        def x(u):
            return cx+s*u

        def belka(u, y, z, w, d, h, m, c=0, b=0):
            block(x(u), y, z, w, d, h, m, c, b)

        def listwa(profil, y, dl, m):
            # Profil XZ wzdłuż pirsu, widziany od końca +Y.
            n = len(profil)
            vs = [(x(u), y+j*dl/2, z) for j in (-1, 1) for u, z in profil]
            fs = [tuple(range(n)), tuple(range(n*2-1, n-1, -1))]
            for i in range(n):
                j = (i+1) % n
                fs.append((i, i+n, j+n, j))
            emit(vs, fs if s == 1 else [f[::-1] for f in fs], m)

        def barierka(u, a, b, z, n):
            # Słupki bez spodów i wierzchów, zatopione w poręczy i w podeście.
            for j in range(n+1):
                t = a+(b-a)*j/n
                vs = [(x(u)+i,t+k,v) for v in (z, z+42)
                      for i,k in ((-3,-4),(3,-4),(3,4),(-3,4))]
                emit(vs, [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], signal)
            for h in (17,39):
                belka(u,(a+b)/2,z+h,7,b-a+10,6,brass if h == 17 else signal)

        # Ciągłe szyny mocowane na ryglach. Cofnięcie ściany daje wnękom
        # prawdziwą głębokość także przy spojrzeniu wzdłuż pokładu.
        belka(1862,5180,-804,366,10040,1511,void,81,22)
        belka(1530,5180,-747,483,10040,418,graphite,52)
        belka(1640,5190,703,595,9810,68,bone)
        belka(1670,5190,770,139,9790,40,void)
        for t in (-1,1):
            belka(1670+t*58,5190,786,26,9830,24,brass)
        belka(1353,5190,735,41,9820,31,champagne)
        belka(1378,5190,659,127,9828,53,porcelain,18)
        barierka(1374,405,9970,770,52)
        # Dolne płyty ceramiczne i kasety oświetlenia roboczego.
        for j in range(14):
            y = 583+694*j
            listwa([(1265,-555),(1345,-555),(1345,-313),(1288,-313),(1265,-337)],y,666,bone)
            belka(1261,y,-353,14,641,18,brass)
            belka(1257,y,-568,19,564,123,void)
            belka(1244,y,-497,11,454,29,strip)
            for k in (-1,0,1):
                belka(1236,y+122*k,-497,8,7,29,graphite)
            belka(1246,y-305,-577,41,47,225,champagne,7)
            belka(1242,y,-423,39,285,37,porcelain)
        # Dwa piętra pomostów obserwacyjnych pod manipulatorami.
        for z,u in ((-314,1225),(-152,1266),(38,1208)):
            belka((1740+u)/2,5180,z,1740-u,9950,42,titan)
            belka(u,5180,z+23,14,9928,16,bone)
            barierka(u+9,344,10004,z+40,68)
        belka(1470,5175,79,442,9903,30,steel)
        for z,u,m in ((-213,1455,steel),(-231,1473,brass),(-63,1504,steel),(-34,1485,graphite)):
            beam((x(u),223,z),(x(u),10130,z),25,m,n=6)
        for j in range(21):
            y = 355+481*j
            belka(1452,y,-280,465,52,346,graphite)
            belka(1295,y,-278,59,61,321,titan)
            belka(1350,y+82,-182,54,143,23,void)
            belka(1322,y+82,-175,8,98,11,soft)
            belka(1332,y+243,8,111,268,33,graphite)
            belka(1271,y+243,17,12,146,11,strip)
            belka(1600,y+292,-110,148,220,132,titan)
            for k in (-1,1):
                belka(1518,y+292+k*59,-36,23,87,20,soft if (j+k)%3 else titan)
        section(ident+' / Przestrzeń techniczna i galeryjki')

        for i in range(8):
            y = 985+i*1170
            szafa = i in (0,6)
            # Czarna skrzynia wnęki, odsadzona od powierzchni szyny.
            belka(1679,y,108,32,1158,565,graphite)
            belka(1649,y,114,42,1104,513,void)
            belka(1466,y,614,239,1084,58,titan,12)
            for j in (-1,1):
                belka(1404,y+318*j,600,92,235,20,graphite)
                belka(1350,y+318*j,595,22,166,19,strip)
                belka(1509,y+504*j,115,235,44,522,steel)
                belka(1497,y+439*j,114,61,38,472,brass)
            if szafa:
                # Emaliowane pole numeru stanowiska z ciemnym drukiem.
                belka(1499,y,186,306,1056,448,porcelain,27)
                belka(1342,y,195,17,1040,24,brass)
                for z in (292,548):
                    belka(1346,y,z,4,975,5,bone)
                start = len(V)
                napis(ident,0,0,426,205,graphite,False,1.56)
                for k in range(start,len(V)):
                    a,b,c = V[k]
                    V[k] = (x(1342-b), y+s*a, c)
                for j in (-1,1):
                    belka(1420,y+368*j,113,139,188,70,graphite)
                    belka(1341,y+368*j,159,21,144,14,strip)
                continue
            # Wnęka mieszcząca odciągi hydrauliki, szpule, rozdzielnię
            # i kładkę. Kolanka pozostają widoczne pomiędzy narzędziami.
            for z,m in ((202,champagne),(387,graphite),(531,brass)):
                beam((x(1568),y-475,z),(x(1568),y+475,z),68,m,n=8)
                for j in (-1,1):
                    a = y+j*320
                    beam((x(1568),a-17,z),(x(1568),a+17,z),89,titan,n=8)
            for z in (255,279,470):
                belka(1527,y,z,17,955,15,brass if z == 279 else steel)
            belka(1535,y,320,251,972,33,steel)
            barierka(1419,y-432,y+432,351,7)
            belka(1403,y,306,20,980,21,graphite)
            belka(1390,y-185,314,8,218,10,soft)
            for j in (-1,1):
                # Rozdzielnie ze wskaźnikami napięcia.
                a = y+381*j
                belka(1473,a,109,91,161,123,steel)
                belka(1425,a,127,10,121,85,void)
                belka(1417,a+22,182,8,44,15,soft)
                belka(1541,a,418,132,165,83,graphite)
                belka(1472,a,459,10,114,17,brass)
            for k in range(3):
                a = y-327+34*k
                line([(x(1534),a,557), (x(1488),a+45,512),
                      (x(1488),a+45,448), (x(1430),a+76,390)], 16, steel if k==1 else void)
            # Kotwienie ramienia na cokole za poręczą.
            if i < 6:
                belka(1471,y+325,105,410,394,65,graphite,38)
                belka(1263,y+325,121,17,282,22,brass)
        section(ident+' / Wnęki robocze i instalacje')

        for i in range(9):
            y = 400+i*1170
            # Żebro ma załamaną stopę i wyobloną głowicę. Biały płaszcz
            # wystaje ponad rozdzielnie, a złocony kołnierz opasuje całe czoło.
            profil = [(1209,108),(1704,108),(1704,757),(1480,791),
                      (1383,783),(1327,746),(1304,698),(1227,261)]
            listwa(profil,y,133,champagne)
            listwa([(u-13,z+4) for u,z in profil],y,103,porcelain)
            for j in (-1,1):
                a = y+j*57
                line([(x(1218),a,203),(x(1297),a,700),(x(1321),a,751),
                      (x(1382),a,785),(x(1461),a,790)], 11,brass)
            beam((x(1210),y,247),(x(1264),y,558),20,brass,86)
            beam((x(1203),y,283),(x(1243),y,512),12,strip,43)
            belka(1221,y,86,109,136,135,bone,17,16)
            belka(1220,y,-286,35,131,45,graphite)
            belka(1199,y,-276,15,76,23,aqua)
            belka(1235,y,-142,59,84,172,titan)
            belka(1201,y,-66,15,54,55,void)
            belka(1191,y,-61,9,38,14,soft)
        section(ident+' / Żebra ceramiczne')
        # Obsługa w skafandrach przy barierze, pomiędzy wspornikami.
        for i,t in enumerate((1192, 1840, 3790, 3851, 4940, 6117, 7395, 8672)):
            a = t + (39 if s != side else 0)
            for j in (-1,1):
                beam((x(1233),a+j*5,110),(x(1232),a+j*(8+i%3),80),8,titan,9)
                beam((x(1232),a+j*12,127),(x(1218),a+j*15,117+i%3*3),7,champagne,7)
            belka(1232,a,107,16,20,25,porcelain if i%3 else signal,3)
            belka(1242,a,111,8,15,18,graphite)
            drum(x(1231),a,132,8,13,porcelain,6,6)
            belka(1224,a,135,4,12,6,sterownia)
        section(ident+' / Obsługa pomostu')
        # Dron spawa pod tablicą doku. Wolna burta po stronie toru lotu.
        a = 7700 if s == side else 1230
        belka(1205,a,312,98,116,54,graphite,18,8)
        belka(1205,a,365,83,99,15,porcelain,12)
        belka(1156,a,326,10,49,19,aqua)
        for j in (-1,1):
            beam((x(1205),a+j*46,349),(x(1219),a+j*118,376),24,brass,25)
            drum(x(1219),a+j*111,345,31,53,titan,8,41)
            drum(x(1219),a+j*111,339,25,7,polar,8)
            line([(x(1194),a+j*32,321),(x(1244),a+j*58,267),
                  (x(1314),a+j*14,252)],16,signal)
            beam((x(1312),a+j*14,251),(x(1347),a,248),6,scuk)
        drum(x(1336),a,233,17,29,scuk,6,9)
        for k in range(17):
            d = 31 + (73*k)%119
            r = (k*.618034%1-.5)*1.8
            p = (x(1338-.51*d),a+r*d,248-d)
            q = (x(1338-.51*(d+14)),a+r*(d+14),234-d)
            beam(p,q,3,scuk if k%4==0 else strip)
        section(ident+' / Dron spawalniczy')
    for s in (-1,1):
        for j in range(5):
            ramie(cx+s*1510,2480+j*1170,-s)
    suwnica(cx,3810 if side==1 else 6640,side)
