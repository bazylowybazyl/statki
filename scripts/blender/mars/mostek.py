"""Mars — opancerzony mostek, pokład obserwacyjny i maszt."""

from stocznia import grupa, box, plyta, cyl, belka, bryla, szczelina, panel, luk, kratka


def _obrys(polowa):
    """Kontur jednej burty od rufy do dziobu, bez punktów na osi."""
    return [(x, -y) for x, y in polowa] + list(reversed(polowa))


def _wieniec(tyl, przod, szer, skos_t, skos_p):
    return _obrys([(tyl, szer - skos_t), (tyl + skos_t, szer),
                   (przod - skos_p, szer), (przod, szer - skos_p)])


# Każdemu bokowi zewnętrznej krawędzi odpowiada równoległy bok wewnętrzny.
# Płyty zsuwają się po połaci opisanego w ten sposób ściętego ostrosłupa.
OKAP = [(525, 31), (689, 122), (737, 190), (927, 190), (1087, 64)]
GORA = [(648, 12.5), (703, 43), (730, 81.25), (925, 81.25), (1005, 18.25)]


def _pochylnia(dol, gora, z0, z1, strona, i):
    """Współrzędne płatów i linii podziału wzdłuż i w poprzek skosu."""
    def punkt(u, v, h=0):
        x, y = ((1-v) * ((1-u)*dol[i][k] + u*dol[i+1][k])
                + v * ((1-u)*gora[i][k] + u*gora[i+1][k]) for k in (0, 1))
        return x, y*strona, z0 + (z1-z0)*v + h

    def plat(u0, u1, v0, v1, mat, h=1.6, b=0.36):
        rogi = [(u0,v0), (u1,v0), (u1,v1), (u0,v1)]
        if strona == 1:
            rogi.reverse()
        verts = [punkt(u, v, dz) for dz in (-0.5, h) for u, v in rogi]
        faces = [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
        bryla(verts, faces, mat, b)

    return punkt, plat


def _przejscie():
    """Rozchylone ściany pod galerią łączą dachy maszynowni z cytadelą."""
    grupa('Mostek', 'Cytadela • ukośne podpory i zawory', (802, 0, -9))
    dol = [(554,49),(636,160),(708,238),(935,238),(1113,108)]
    gora = [(571,28),(676,112),(728,171),(918,171),(1058,67)]
    plyta(_obrys(dol),-89,-30,'wnetrze',1.8)
    plyta(_obrys(dol),-33,29,'grafit',1.25,_obrys(gora))
    podzial = [(0,.65,1),(0,.43,.68,1),(0,.16,.37,.45,.72,.93,1),(0,.23,.55,.72,1)]
    for s in (-1,1):
        for i, granice in enumerate(podzial):
            p,plat = _pochylnia(dol,gora,-33,29,s,i)
            for j,(a,b) in enumerate(zip(granice,granice[1:])):
                plat(a+.005,b-.005,.02,.1,'tytan',2.4)
                plat(a+.005,b-.005,.12,.99,('pancerz','szary','pancerz')[j%3],2.7)
            if i==2:
                for a,w in ((.035,.10),(.19,.15),(.48,.21),(.75,.15)):
                    plat(a,a+w,.24,.8,'stal',3.65)
                    plat(a+.009,a+w-.009,.265,.77,'szary',5.5)
                    for u in (a+.024,a+w-.024):
                        plat(u,u+.008,.31,.39,'tytan',6.3,.12)
                    plat(a+.02,a+w-.02,.46,.49,'tytan',6.2,.12)
                for j in range(5):
                    v = .25+j*.109
                    plat(.385,.436,v,v+.054,'stal',5)
            if i==3:
                plat(.26,.53,.27,.68,'grafit',4.2)
                plat(.28,.51,.31,.64,'pancerz',5.6)
                for v in (.18,.23):
                    plat(.06,.17,v,v+.028,'czerwien',3.25,.12)
        for z in (-47,-58):
            belka((696,s*240,z),(937,s*240,z),3.7,'stal',12)
            for x in (723,806,898,928):
                cyl(x,s*240,z,5.1,7,'tytan',12,'X')
        for x in (733,823,916):
            box(x,239*s,-43,12,16,29,'tytan',.9,2)
        # Wąska pochylnia na osi nad przewodami między komorami napędu.
        xy = [(452,s*2),(452,s*29),(554,s*45),(621,s*45),(621,s*2)]
        def punkt(x,y):
            return (x,y,-11+.37*(x-452))
        od = [(x,y,-28) for x,y in xy]
        do = [punkt(x,y) for x,y in xy]
        n = len(od)
        bryla(od+do,[tuple(reversed(range(n))),tuple(range(n,2*n)),
                    *((j,(j+1)%n,n+(j+1)%n,j+n) for j in range(n))],'ciemny',1.2)
        for a,b,w in [(455,491,26),(493,552,32),(554,603,38)]:
            p,plat = _pochylnia([(a,3),(a,w)],[(b,3),(b,w)],punkt(a,0)[2],punkt(b,0)[2],s,0)
            plat(.01,.99,.01,.99,'pancerz',2.5)
            if a==493:
                plat(.22,.85,.11,.86,'stal',3)
                for j in range(6):
                    v=.15+j*.115
                    plat(.22,.85,v,v+.066,'tytan',4.7)


def _cokol():
    grupa('Mostek', 'Cytadela • grodzie i galeria pod okapem', (800, 0, 0))
    dol = _obrys([(561, 23), (682, 110), (724, 168), (909, 168), (1043, 54)])
    plyta(dol, -4, 27, 'ciemny', 2)
    plyta(_obrys([(584, 20), (695, 94), (741, 156), (917, 156), (1059, 50)]),
          24, 50, 'wnetrze', 1.5)
    plyta(_obrys(OKAP), 45, 54.7, 'grafit', 1.5)
    plyta(_obrys(OKAP), 54.5, 57.4, 'szary', 0.6)
    for s in (-1, 1):
        box(831, s*172, 37, 163, 37, 18, 'grafit', 1.6, 6)
        box(831, s*190, 38, 156, 3, 11, 'szew')
        # Szczelina iluminatorów i przydymione osłony.
        for i in range(16):
            x = 756+10*i
            box(x, s*192, 38, 8.6, 1.6, 6.5, 'szklo', 0.25)
            if i in (0, 1, 2, 4, 5, 10, 11, 12, 14, 15):
                box(x, s*193, 38.5, 5.2, 0.9, 1.35, 'led', 0.15)
        for x in (783, 873):
            box(x, s*189.5, 49.8, 41, 5, 8.5, 'ciemny', 0.6)
            box(x, s*192.2, 49.8, 38, 1, 5.8, 'szew', 0.2)
            for dx in (-13, -7, 0, 7, 13):
                cyl(x+dx, s*193.3, 49.8, 1.15, 1.6, 'bialy', 10, 'Y', 0.12)
        for x in (746, 812, 848, 914):
            box(x, s*177.5, 38, 6, 31, 25, 'stal', 0.8, 1.4)
            box(x, s*189.7, 37, 3.9, 8, 15, 'tytan', .4, 1.1)
        for i in range(6):
            x, y = 565+19*i, s*(53+10.55*i)
            box(x, y, 49.6, 20, 2.2, 3.8, 'czerwien' if i < 4 else 'stal',
                0.22, 0, s*0.507)


def _zasobnik(x, s):
    """Kaseta osadzona na skosie. Przy burcie spod płaszcza wychodzą prowadnice."""
    box(x, s*137, 74, 35, 84, 32, 'grafit', 1.5, 6)
    box(x, s*137, 86, 31, 82, 12, 'szary', 1.5, 5)
    box(x, s*137, 91.8, 28, 73, 2.4, 'tytan', .54, 4)
    panel(x, s*132, 93, 24, 58, 'jasny', 1.25, 2)
    panel(x, s*167, 93, 23, 12, 'pancerz', 1.6, 1.7)
    box(x, s*166, 94.7, 10.1, 2, 1.1, 'nikiel', .22)
    for y in (105, 158):
        box(x, s*y, 94.3, 21, 3.2, 1.7, 'tytan', .4)
        for d in (-8, 8):
            cyl(x+d, s*y, 95.35, 1.05, .95, 'nikiel', 8, b=.07)
    for d in (-1, 1):
        box(x+15.2*d, s*137, 88, 2.9, 64, 10.1, 'pancerz', .5, 1)
        box(x+15.2*d, s*137, 92.9, 1.5, 57, 1.3, 'srebro', .19)
        box(x+17.1*d, s*154, 80.4, 2, 31, 7.5, 'tytan', .45)
        for y in (145, 167):
            box(x+17*d, s*y, 80, 3.8, 3.5, 19, 'szary', .4, .9)
    # Skośny kołnierz i dolna, węższa klapa z poprzecznymi stopniami.
    box(x, s*177.5, 77.3, 24, 7.5, 22, 'tytan', .72, 2)
    box(x, s*181, 77.7, 21, 3.4, 15.5, 'pancerz', .7, 1)
    box(x, s*182.6, 77.8, 17.5, 1.7, 10.1, 'ciemny', .27)
    for z in (75.3, 78.1, 80.9):
        box(x, s*183.6, z, 15, 1.45, 1.6, 'tytan', .24)
    for d in (-1, 1):
        box(x+10.2*d, s*181, 77.7, 2.1, 4.3, 18, 'jasny', .4)


def _pancerz():
    grupa('Mostek', 'Cytadela • pochyły pancerz', (795, 0, 57))
    plyta(_obrys(OKAP), 57, 89, 'ciemny', 0.48, _obrys(GORA))
    podzial = (
        (0, 0.19, 0.51, 0.82, 1),
        (0, 1),
        (0, 0.24, 0.42, 0.59, 0.85, 1),
        (0, 0.16, 0.37, 0.66, 0.87, 1)
    )
    for s in (-1, 1):
        for i, linie in enumerate(podzial):
            p, plat = _pochylnia(OKAP, GORA, 57, 89, s, i)
            for j, (u0, u1) in enumerate(zip(linie, linie[1:])):
                mat = ('szary', 'pancerz', 'szary', 'jasny', 'szary')[(i+j) % 5]
                d = 0.004 if i != 1 else 0.012
                plat(u0+d, u1-d, 0.006, 0.062, 'pancerz')
                plat(u0+d, u1-d, 0.075, 0.991, mat)
            if i == 0:
                plat(0.255, 0.48, 0.31, 0.7, 'ciemny', 2.3)
                plat(0.275, 0.463, 0.34, 0.67, 'szary', 3.35)
                plat(0.54, 0.79, 0.21, 0.78, 'grafit', 2.3)
                plat(0.55, 0.78, 0.23, 0.76, 'pancerz', 3.7)
                plat(0.557, 0.635, 0.84, 0.87, 'srebro', 2.2, 0.15)
                for u in (.29, .41):
                    plat(u, u+.03, .34, .41, 'tytan', 4.3, .15)
                plat(.62, .715, .62, .65, 'tytan', 4.5, .15)
            if i == 1:
                plat(.24, .38, .57, .81, 'pancerz', 2.95)
                plat(.276, .338, .61, .78, 'grafit', 3.54)
                plat(.58, .77, .31, .341, 'tytan', 2.32)
            if i == 2:
                for u in (0.067, 0.148):
                    plat(u, u+0.07, 0.57, 0.87, 'ciemny', 2.25)
                    for j in range(4):
                        t = 0.585 + j*0.073
                        plat(u+0.004, u+0.064, t, t+0.035, 'stal', 3.55)
                plat(0.07, 0.203, 0.154, 0.36, 'grafit', 2.3)
                plat(0.078, 0.196, 0.174, 0.34, 'jasny', 3.05)
                for u in (.089, .17):
                    plat(u, u+.018, .187, .204, 'tytan', 4.1, .2)
                for u in (0.94, 0.965):
                    plat(u, u+0.01, 0.31, 0.94, 'szary', 3.2)
            if i == 3:
                plat(0.427, 0.611, 0.45, 0.75, 'grafit', 2.25)
                plat(0.438, 0.6, 0.471, 0.733, 'jasny', 4)
                for u in (0.19, 0.33, 0.69, 0.84):
                    szczelina(p(u, 0.85, 1.68), p(u, 0.89, 1.68), 1.25, 'nikiel')
                plat(0.247, 0.61, 0.012, 0.045, 'czerwien', 1.92, 0.08)
                for u in (.445, .56):
                    plat(u, u+.023, .468, .523, 'tytan', 4.78, .16)
                plat(.195, .342, .244, .259, 'grafit', 1.95, .09)
                plat(.704, .79, .275, .299, 'tytan', 2.4, .13)
                plat(.706, .75, .723, .775, 'srebro', 2.5)
        # Podwójne zasobniki na wierzchu płaszcza.
        for x in (827, 867):
            _zasobnik(x, s)
    # Poprzeczne blachy czoła i rufy. W tych dwóch miejscach skos przecina oś.
    for d, g, szer, w, mat in ((525, 648, 31, 12.5, 'pancerz'),
                               (1087, 1005, 64, 18.25, 'szary')):
        a = [(d, -szer), (d, szer)]
        r = [(g, -w), (g, w)]
        if d > g:
            a.reverse()
            r.reverse()
        _, plat = _pochylnia(a, r, 57, 89, -1, 0)
        for u in (0.01, 0.505):
            plat(u, u+0.485, 0.008, 0.991, mat)
    plyta(_obrys(GORA), 88.8, 91, 'pancerz', 0.55)
    box(988, 0, 91.7, 15.8, 37, 2, 'grafit', 0.5, 2)
    kratka(988, 0, 92.7, 13, 30, 5)


def _baszta():
    grupa('Mostek', 'Cytadela • baszta dowodzenia', (822, 0, 89))
    podstawa = _wieniec(675, 972, 71, 41, 47)
    plyta(podstawa, 89.5, 96.5, 'wnetrze', 1.05)
    dol = [(686, 24), (741, 67), (904, 67), (958, 24)]
    gora = [(710, 18), (755, 53), (887, 53), (931, 18)]
    # Przy ziemi pancerz rozchodzi się na boki nad ciemnym pierścieniem.
    prog = [(677, 28), (719, 70), (924, 70), (970, 24)]
    plyta(_obrys(prog), 93, 102, 'pancerz', .65, _obrys(dol))
    plyta(_obrys(dol), 100.9, 114.4, 'ciemny', 0.9)
    plyta(_obrys(dol), 114, 132, 'grafit', 0.6, _obrys(gora))
    for s in (-1, 1):
        for i, linie in enumerate(((0, 0.46, 1), (0, 0.32, 0.67, 1),
                                  (0, 0.27, 0.68, 1))):
            _, plat = _pochylnia(dol, gora, 114, 132, s, i)
            for j, (u, v) in enumerate(zip(linie, linie[1:])):
                plat(u+0.006, v-0.006, 0.02, 0.98, 'szary' if j != 1 else 'pancerz')
            if i == 2:
                plat(0.33, 0.61, 0.23, 0.87, 'grafit', 2.45)
                for u in (0.36, 0.485):
                    plat(u, u+0.1, 0.31, 0.77, 'szklo', 3.2)
        box(811, s*66.8, 104.6, 116, 5, 16, 'grafit', 1)
        for x in (777, 823, 866):
            box(x, s*69, 104.4, 39, 3.1, 11.6, 'stal', 0.4)
            box(x, s*70.5, 106.3, 35, 1.25, 6.7, 'tytan', .31)
            box(x+3, s*71, 105.5, 21, 1, 2.8, 'ciemny', .2)
        for x in (752, 764, 797, 849):
            box(x, s*69, 102, 5.8, 7, 23, 'tytan', 0.68)
            szczelina((x, s*70, 111), (x, s*53, 134), 4.8, 'jasny')
        for x in (766, 859):
            box(x, s*71.3, 104, 7.7, 2, 1.4, 'rdza', 0.18)
        # Zamki płyt na uskokach w stronę dziobu.
        for u in (.14, .79):
            _, plat = _pochylnia(prog, dol, 93, 102, s, 2)
            plat(u, u+.08, .08, .77, 'tytan', 1.8, .21)
        for x in (803, 833):
            _, plat = _pochylnia(dol, gora, 114, 132, s, 1)
            u = (x-741)/163
            plat(u, u+.045, .12, .48, 'pancerz', 2.57)
            plat(u+.008, u+.035, .17, .29, 'tytan', 3.2, .14)
    plyta(_obrys(gora), 131, 134.5, 'jasny', 0.7)
    box(913, 0, 124, 25, 30, 23, 'pancerz', 1.2, 4)
    kratka(914, 0, 135.5, 19, 22, 6)
    # Przednia część wieży wysunięta nad niższy pokład jak klin.
    plyta(_wieniec(728, 909, 47, 21, 28), 133.6, 139.5, 'grafit', 0.8)
    plyta(_wieniec(724, 912, 49, 22, 27), 135.7, 140.4, 'pancerz', .72,
          _wieniec(727, 905, 46, 22, 25))
    plyta(_wieniec(728, 903, 45, 20, 24), 139, 151, 'szary', 1.1,
          _wieniec(730, 869, 40, 17, 15))
    plyta(_wieniec(738, 879, 39, 13, 12), 149, 166, 'szklo', 0.9,
          _wieniec(730, 882, 42, 17, 15))
    plyta(_wieniec(728, 884, 44, 16, 15), 164, 170.4, 'pancerz', 0.55)
    plyta(_wieniec(728, 884, 44, 16, 15), 170, 179, 'szary', 0.8,
          _wieniec(733, 864, 29, 13, 19))
    for s in (-1, 1):
        plyta([(739, s*45), (819, s*45), (809, s*42), (739, s*37)],
              138, 165, 'ciemny')
        for x in (825, 847, 863):
            szczelina((x, 39*s, 149), (x+2, 43*s, 166), 2.1, 'tytan')
        for x in (835, 839, 843):
            box(x, s*41.4, 159.5, 2.2, 2.1, 1.15, 'led', 0.1)
        box(840, s*43, 165.8, 39, 3.4, 2.6, 'jasny', .42)
        box(841, s*42.5, 150.1, 49, 4.8, 3.2, 'tytan', .38, 1)
        panel(832, s*15, 179, 24, 21, 'pancerz', 1.2, 1.5)
        for x in (824, 831, 838):
            box(x, s*19, 180.4, 3, 6, 1.32, 'tytan', .25)
    for y in (-10, 0, 10):
        szczelina((878, y, 147), (883, y, 165), 1.9, 'tytan')
    luk(850, 0, 179, 22, 19, 'jasny')


def _mostek():
    grupa('Mostek', 'Pomost • sterówka i skrzydła', (766, 0, 160))
    # Przeszklona sala ze ściętymi narożnikami i wystającą czapką.
    plyta(_wieniec(722, 804, 50, 16, 18), 133, 164, 'grafit', 1.1,
          _wieniec(714, 813, 54, 18, 19))
    plyta(_wieniec(714, 825, 52, 16, 8), 133.6, 157, 'pancerz', .8,
          _wieniec(719, 810, 51, 15, 13))
    plyta(_wieniec(713, 813, 55, 18, 13), 158, 164.5, 'tytan', .8)
    plyta(_wieniec(714, 813, 54, 18, 19), 163, 183, 'szklo', 1,
          _wieniec(708, 821, 60, 20, 21))
    plyta(_wieniec(706, 823, 62, 20, 21), 181.5, 188.85, 'pancerz', 1.1)
    plyta(_wieniec(707, 822, 61, 20, 21), 188, 195, 'szary', 0.75,
          _wieniec(715, 816, 54, 13, 17))
    box(765, 0, 195, 4, 106, 2.8, 'tytan', 0.4)
    panel(790, 0, 195, 43, 85, 'szary', 1.3, 3)
    # Poprzeczny łącznik nakładek na stropie i tylny węzeł wentylacji.
    box(790, 0, 196.2, 41, 1.25, 1, 'tytan', .12)
    box(715, 0, 193.5, 5, 66, 3.8, 'tytan', .58, 1.5)
    box(714, 0, 165, 12, 72, 4.5, 'pancerz', .85, 2.6)
    box(715, 0, 155.2, 7, 48, 10.1, 'stal', .7, 2.5)
    for y in range(-19, 22, 5):
        box(711.5, y, 155.8, 3, 3, 7.6, 'tytan', .36)
    for s in (-1, 1):
        box(804, s*24, 196.3, 8, 28, 1.9, 'pancerz', .42, 1.7)
        for y in (14, 33):
            box(804, s*y, 197.3, 4.8, 2.6, 1.3, 'tytan', .26)
        szczelina((774, s*33, 196.27), (787, s*33, 196.27), 1.1, 'jasny')
        # Skośne podpory obejmują trzon pod przeszkleniami.
        for x in (774, 794):
            szczelina((x+15, s*51, 135), (x, s*52, 161), 4.5, 'tytan')
        for x in (774, 790, 801):
            szczelina((x, s*54, 162), (x, s*60.5, 182.5), 1.7, 'tytan')
        panel(740, s*38, 195, 39, 21, 'jasny', 1.7, 2)
        box(751, s*38, 196.7, 10, 3.2, 1.2, 'pancerz', .23)
        # Krótkie skrzydła sterówki schodzą nieco poniżej jej podłogi.
        xy = [(733, s*48), (776, s*48), (772, s*95), (766, s*101),
              (740, s*101), (733, s*95)]
        plyta(xy, 153, 172, 'grafit', 1.2)
        plyta(xy, 171.5, 177, 'jasny', 1)
        panel(753, s*79, 177, 29, 31, 'szary', 1.6, 2)
        box(750, s*80, 179, 2.4, 14, 1.5, 'pancerz', 0.25)
        for y in (72, 89):
            box(742, s*y, 178.7, 3.5, 5, 1.9, 'tytan', .3, 1)
        box(759, s*86, 178.9, 7.6, 2.7, 1.4, 'jasny', .22)
        box(753, s*99.5, 174, 28, 4.8, 2.2, 'tytan', .45, 1)
        for x in (740, 765):
            box(x, s*96, 165.7, 3.3, 12, 14, 'pancerz', .52)
        box(753, s*101, 164, 22, 1.4, 9.2, 'szklo', 0.38)
        for x in (744, 759):
            box(x, s*101.8, 165, 3, 1.1, 1.35, 'bialy', 0.14)
        box(754, s*60, 178, 45, 5.2, 4.5, 'tytan', 0.6, 2)
        cyl(776, s*50, 197, 2.1, 5, 'stal', 12)
        cyl(776, s*50, 199.7, 1.25, 0.9, 'nikiel', 10)


def _maszt():
    grupa('Mostek', 'Maszt • głowica i anteny', (738, 0, 195))
    box(738, 0, 198, 31, 46, 11, 'stal', 0.8, 4)
    box(738, 0, 207.8, 24, 34, 12, 'ciemny', 0.9, 3)
    plyta(_wieniec(718, 758, 29, 7, 9), 212, 219.7, 'grafit', 0.7)
    plyta(_wieniec(718, 758, 29, 7, 9), 219, 239, 'ciemny', 0.75,
          _wieniec(723, 752, 20, 5, 8))
    box(738, 0, 240, 30, 40, 3.3, 'szary', 0.55, 6)
    for s in (-1, 1):
        box(738, 17*s, 207.1, 27, 4, 6, 'tytan', .46, 1.4)
        for x in (729, 748):
            box(x, 21*s, 206.8, 4.7, 6.5, 14.7, 'pancerz', .55, 1.5)
        box(735, 26*s, 226, 22, 3.7, 8, 'szklo', 0.55)
        box(735, s*28.5, 224, 18, 1.8, 1.4, 'stal', 0.23)
        box(736, s*28, 216.1, 26, 4.2, 2, 'tytan', .28)
        szczelina((752, s*25, 217), (747, s*19, 238.7), 2.4, 'tytan')
        box(738, s*13.4, 244, 22, 8.5, 6, 'tytan', 0.55, 2)
        cyl(731, s*13.4, 248.5, 3.2, 4.2, 'stal', 10)
        belka((731, s*13.4, 250), (728, s*13.4, 266), 1.25, 'tytan', 8, 0.58)
    cyl(739, 0, 245.8, 7, 11.1, 'grafit', 12)
    belka((739, 0, 250), (735, 0, 273.8), 4, 'tytan', 10, 2.25)
    belka((738, 0, 257), (737, 0, 263), 3.7, 'jasny', 10, 3.4)
    cyl(735, 0, 273.8, 3.1, 2.4, 'nikiel', 10)
    belka((735, 0, 274.2), (731, 0, 301.1), 1.5, 'tytan', 8, .83)
    cyl(731, 0, 301.5, 1.11, 2.45, 'led', 10, b=0.1)


def zbuduj():
    _przejscie()
    _cokol()
    _pancerz()
    _baszta()
    _mostek()
    _maszt()
