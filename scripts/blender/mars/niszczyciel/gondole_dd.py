"""Niszczyciel Marsa. Gondole z ukośnym wlotem i wspólną z pancernikiem dyszą."""

from math import cos, sin, tau

from pancernik.silniki import _dysza
from stocznia import (
    belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta,
    sekcje, szczelina, wyciagnij,
)


DZIAL = '05 • Napęd'
OS = 188


def _dach(y):
    return 90 - (y-113)*60/157


def _dno(y):
    return -71 + (y-113)*24/157


def _czolo(y):
    return 560 - (y-113)*.53


def _oslona(burta, gora):
    nazwa = 'Okap • ' if gora else 'Pancerz denny • '
    grupa(DZIAL, nazwa + burta, (305, OS, 60 if gora else -59))
    czesci = sekcje[-1][-1]
    ksztalt = [(98,131), (111,113), (560,113), (_czolo(270),270),
               (165,270), (121,243)]
    plyta(ksztalt, -14, -5, 'grafit', .95)
    plyta(ksztalt, -5.6, 0, 'szary' if gora else 'pancerz', .92)
    # Lakier za kołnierzem. Ten sam skos przechodzi przez wszystkie
    # rzędy płyt od strony kadłuba do krawędzi zewnętrznej.
    for x, w in ((143, 36), (189, 8)):
        plyta([(x,113), (x+w,113), (x+w+32,270), (x+32,270)],
              -.4, .44, 'czerwien', .08)
    for linia in (
        [(122,121), (144,231), (190,261), (474,261)],
        [(216,114), (237,213), (237,269)],
        [(111,178), (261,178), (276,194), (418,194)],
        [(310,114), (310,166), (345,166), (345,193)],
        [(360,194), (342,224), (342,262)],
        [(401,114), (401,142), (416,157), (416,262)],
        [(530,114), (459,249), (416,249)],
    ):
        for a,b in zip(linia, linia[1:]):
            szczelina((*a,.24), (*b,.24), 1.15, 'stal')
    if gora:
        panel(267,146,0,66,47,'szary',1.8,4)
        box(259,146,2.4,32,14,2,'tytan',.35,1)
        box(259,146,3.8,26,10,1.3,'pancerz',.21,1)
        luk(290,224,0,77,52,'szary')
        panel(355,140,0,76,37,'pancerz',1.8,2)
        kratka(355,140,1.8,67,26,8)
        # Liniowa osłona prowadnicy, w głębi wąski rowek i dwa rygle.
        box(389,224,2,17,56,6,'tytan',.73,3)
        box(389,224,5,12,50,3,'grafit',.53,2)
        for y in (208,240):
            box(389,y,6,16,6,3,'nikiel',.53,1.3)
        panel(457,158,0,63,59,'szary',2.4,4)
        for y in (148,155,162):
            box(472,y,2.55,20,3,.8,'tytan',.17)
        for x, y in ((133,151),(249,252),(327,252),(433,227)):
            cyl(x,y,.5,2.8,2.4,'grafit',10)
            cyl(x,y,1.86,1.8,.94,'nikiel',8,b=.15)
        box(380,121,.7,24,5,2,'stal',.24,1)
        for x in (373,378,383):
            box(x,121,1.95,3,2,1.2,'bialy',.15)
    else:
        panel(281,144,0,52,48,'szary',1.9,6)
        panel(289,225,0,81,48,'pancerz',2.4,4)
        kratka(289,225,2.4,71,36,8)
        luk(381,220,0,55,43,'szary')
        for y in (134,154):
            belka((331,y,2),(391,y,2),3.7,'stal',10)
            for x in (335,379):
                cyl(x,y,2,5,6,'tytan',10,'X')
        for x in (432,443,454):
            box(x,165,1,7,66,3.7,'ciemny',.45,2)
            box(x,165,2.8,4,50,1.4,'tytan',.25)
        for x,y in ((146,145),(244,249),(396,250),(492,137)):
            cyl(x,y,-7,4.2,17,'stal',10,b=.32)
            cyl(x,y,1.5,2.7,1.7,'nikiel',6,b=.15)
    # Wspólny lokalny układ dla blach i osprzętu na pochyłej płaszczyźnie.
    for i, (vs, fs, m, b) in enumerate(czesci):
        vs = [(x,y,_dach(y)+z if gora else _dno(y)-z) for x,y,z in vs]
        if not gora:
            fs = [tuple(reversed(f)) for f in fs]
        czesci[i] = vs, fs, m, b


def _kolnierz(burta):
    """Rozbieralny pierścień gardzieli. Średnica maleje przed skosem okapu."""
    grupa(DZIAL, 'Kołnierz i zamki • ' + burta, (87, OS, 4))
    czesci = sekcje[-1][-1]
    cyl(82,OS,4,67.5,33,'wnetrze',48,'X',.47)
    cyl(70,OS,4,69.5,8,'tytan',48,'X',.56)
    cyl(95,OS,4,68.4,6,'stal',48,'X',.47)
    cyl(105,OS,4,67,17,'grafit',48,'X',.45,51)
    cyl(121,OS,4,51,19,'wnetrze',40,'X',.47,45)
    # Każda z dwunastu osłon jest płaską płytą z płaskim skosem,
    # dzięki czemu nie występują załamania na przekątnych ścian.
    for i in range(12):
        poczatek = len(czesci)
        a = i*tau/12
        box(84, 0, 67, 21, 33.5, 6, 'pancerz' if i%3 else 'ciemny', .64, 2)
        wyciagnij([(93,y,h) for y,h in ((-17,60),(17,60),(17,69),(-17,69))],
                  [(112,y,h) for y,h in ((-12,44),(12,44),(12,52),(-12,52))],
                  'stal', .47)
        for u in (-11,11):
            cyl(79,u,70,2.4,1.8,'grafit',8,b=.15)
            cyl(79,u,71,1.48,1.3,'nikiel',6,b=.14)
        if i%3 == 0:
            box(86,0,70.3,11,15,1.6,'szew',.26,1)
            for u in (-5,0,5):
                box(86,u,71.2,9,2.4,1.2,'tytan',.28)
        else:
            box(89,0,70.1,4,21,1.25,'tytan',.21,1)
        for j in range(poczatek,len(czesci)):
            vs, fs, m, b = czesci[j]
            czesci[j] = [(x, OS+u*cos(a)-h*sin(a), 4+u*sin(a)+h*cos(a))
                         for x,u,h in vs],fs,m,b


def _komora(burta):
    grupa(DZIAL, 'Komora plazmowa • ' + burta, (309, OS, 4))

    def rdzen(p, m, faza, luz=10):
        wyciagnij([(x,y,_dno(y)+luz) for x,y in p],
                  [(x,y,_dach(y)-luz) for x,y in p], m, faza)

    # Gładka strefa mocowań przechodzi przez oba przęsła. Od strony
    # dziobu gródź komory zamyka kanał dopiero za kierownicami wlotu.
    rdzen([(114,125),(130,116),(502,116),(_czolo(254)-55,254),
           (168,254),(124,229)], 'wnetrze', 1.85)
    rdzen([(111,113),(560,113),(_czolo(125),125),(103,125)], 'pancerz', .9)
    rdzen([(158,252),(_czolo(252),252),(_czolo(270),270),(469,270),
           (463,261),(165,261)], 'grafit', 1)
    # Ukośne policzki komory przylegają do gardzieli po obu stronach.
    rdzen([(106,132),(125,122),(149,128),(150,225),
           (125,238),(106,212)], 'grafit', .98, 12)
    rdzen([(115,221),(175,246),(174,264),(124,237)], 'ciemny', .85, 11)
    for y in (139,233):
        box(115,y,3,33,12,43,'stal',.72,3)
        for z in (-9,3,15):
            cyl(104,y,z,3.8,15,'tytan',10,'X')
    for z in (-24,-12,0,12):
        belka((126,238,z),(165,260,z),3.3,'tytan' if z in (0,-24) else 'stal',10)
    box(146,249,-6,9,12,52,'pancerz',.75,2,.51)
    # Uskok pod górnym pancerzem odsłania przewody i jarzmo zaworu.
    for a,b in ((167,240), (243,330), (393,466)):
        x = (a+b)/2
        box(x,260,11,b-a,14,21,'szary',.95,2)
        box(x,260,-27,b-a,14,21,'pancerz',.88,2)
        for u in (a+8,b-8):
            box(u,267,10,5,4,11,'tytan',.41)
    for z, m in ((-6,'stal'),(-12,'tytan')):
        belka((173,264,z),(459,264,z),2.6,m,10)
    for x in (194,278,413):
        box(x,262,-9,10,12,26,'ciemny',.58,1.5)
    box(362,254,-7,57,20,62,'grafit',1,5)
    for y,r,h,m in ((262,22,6,'tytan'), (265,18,4,'stal'), (268,11,4,'wnetrze')):
        cyl(362,y,-12,r,h,m,24,'Y',.54)
    for x in (349,358,367,376):
        box(x,263,15,5,5,7,'stal',.3)
        box(x,266,15,3,2.6,4,'led',.32)
    for z in (-39,45):
        belka((141,116,z),(493,116,z),4,'tytan',10)
        for x in (169,310,377,469):
            cyl(x,116,z,5.15,7,'stal',10,'X')
    for x in (161,305,360,496):
        box(x,119,4,12,14,102,'ciemny',.76,3)
    # Płytkie wzierniki wewnętrzne, poza obwiednią obu przęseł.
    for x,w in ((134,29),(188,29),(333,39),(380,24),(517,29)):
        box(x,112.5,4,w,2.6,61,'grafit',.44,1)
        box(x,111.4,4,w-3,1.9,57,'szary',.41,.7)
        for z in (-18,26):
            box(x,110.5,z,w-9,1,3,'tytan',.24)
        if x in (134,333,517):
            box(x,110.6,4,w-8,1.2,27,'wnetrze',.26)
            for z in (-5,1,7,13):
                box(x,110.25,z,w-11,1.5,2.8,'tytan',.19)
    for x in (186,279,343,419,481):
        box(x,112.4,61,34,2,7,'grafit',.33)
        for j in (-1,0,1):
            box(x+j*6,111.2,61,4,1.5,2.4,'bialy' if x in (186,481) else 'tytan',.21)


def _wlot(burta):
    grupa(DZIAL, 'Wlot klinowy • ' + burta, (509, OS, 4))

    def p(d, y, z):
        return (_czolo(y)+d, y, z)

    # Górne i dolne krawędzie podążają za skosami obudowy, a płaszczyzna
    # wlotu cofa się ku burcie o ponad osiemdziesiąt jednostek.
    kontur = [(129,-27),(134,-38),(148,-46),(227,-34),(244,-28),(255,-18),
              (255,9),(247,18),(157,53),(142,55),(133,49),(129,38)]

    def wieniec(d,r):
        return [p(d,192+(y-192)*r,4+(z-4)*r) for y,z in kontur]

    def rama(d0,d1,r0,r1,s0,s1,m,b):
        n = len(kontur)
        vs = wieniec(d0,r0)+wieniec(d1,r1)+wieniec(d1,s1)+wieniec(d0,s0)
        fs = []
        for i in range(4):
            a, v = i*n, ((i+1)%4)*n
            for j in range(n):
                k = (j+1)%n
                fs.append((a+j, a+k, v+k, v+j))
        bryla(vs,fs,m,b)

    wyciagnij(wieniec(-66,1.1),wieniec(-53,1.06),'wnetrze',1.2)
    wyciagnij(wieniec(-55,.94),wieniec(-50,.94),'szew',.63)
    rama(-61,-21,1.087,1.064,.79,.87,'grafit',1.12)
    rama(-28,-7,1.07,1.011,.86,.92,'tytan',.86)
    rama(-53,-9,.882,.95,.77,.894,'stal',.65)
    rama(-11,-5,1.025,1,.91,.94,'nikiel',.35)
    for z in (-12,3):
        belka(p(-46,126,z),p(-46,257,z),2.5,'tytan',10)
    for y in (148,165,182,199,216,233):
        w = 5 if y==182 else 3.2
        profil = [(-54,y-w),(-25,y-w),(-13,y),(-23,y+w),(-54,y+w)]
        wyciagnij([p(d,v,_dno(v)+25) for d,v in profil],
                  [p(d,v,_dach(v)-25) for d,v in profil], 'ciemny', .64)
        belka(p(-14,y,_dno(y)+30),p(-14,y,_dach(y)-30),1.5,'tytan',8)
    for y in (151,198,231):
        for z in (_dach(y)-16, _dno(y)+17):
            x = _czolo(y)-32
            box(x,y,z,39,9,20,'stal',.88,1.5)
            box(x+19,y,z,4,6,13,'tytan',.38,1)


def zbuduj():
    for s, burta in ((1,'L'),(-1,'P')):
        poczatek = len(sekcje)
        _komora(burta)
        _kolnierz(burta)
        _oslona(burta, True)
        _oslona(burta, False)
        _wlot(burta)
        _dysza(OS,4,burta)
        if s < 0:
            for nr in range(poczatek,len(sekcje)):
                dzial,nazwa,(x,y,z),czesci = sekcje[nr]
                for j,(vs,fs,m,b) in enumerate(czesci):
                    czesci[j] = ([(u,-v,h) for u,v,h in vs],
                                 [tuple(reversed(f)) for f in fs],m,b)
                sekcje[nr] = dzial,nazwa,(x,-y,z),czesci
