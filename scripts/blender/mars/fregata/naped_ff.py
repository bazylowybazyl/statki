"""Fregata Marsa. Para szerokich dysz, komory i ukośne płyty rufy."""

from math import cos, sin, tau

from pancernik.silniki import _dysza
from stocznia import (
    belka, box, cyl, grupa, kratka, luk, panel, plyta, sekcje, szczelina, wyciagnij,
)


DZIAL = '05 • Napęd'
OS = 110
SKALA_DYSZY = 1.28
OBRYS = [(103,43), (175,40), (430,40), (430,151),
         (319,207), (139,207), (103,175)]


def _dach(y):
    return 88 - (y-50)*53/155


def _dno(y):
    return -79 + (y-50)*37/155


def _wylot(burta):
    _dysza(OS, 0, burta)
    czesci = sekcje[-1][-1]
    for i, (vs, fs, m, b) in enumerate(czesci):
        # Kielich zachowuje okrągły przekrój. Za ostatnim pierścieniem
        # skracamy trzpień, aby wszedł w stożkową oprawę fregaty.
        czesci[i] = [(min(91., x*SKALA_DYSZY), OS+(y-OS)*SKALA_DYSZY,
                      z*SKALA_DYSZY) for x,y,z in vs], fs, m, b*SKALA_DYSZY


def _stozek(burta):
    grupa(DZIAL, 'Pierścień oporowy • ' + burta, (96,OS,0))
    # Przy X=103 oba skosy pancerza przechodzą już na wysokości
    # odpowiadającej promieniowi 62. Stożek wchodzi pod płaszcz z zapasem.
    cyl(88,OS,0,84,9,'stal',48,'X',.62)
    cyl(87,OS,0,85,3,'nikiel',48,'X',.32)
    cyl(97,OS,0,82,12,'grafit',48,'X',.35,54)
    cyl(116,OS,0,55,32,'wnetrze',48,'X',.65,46)
    for i in range(16):
        a = i*tau/16
        def punkt(x, u, r):
            return (x, OS + r*cos(a) - u*sin(a), r*sin(a) + u*cos(a))
        # Krótkie, wyraźnie fazowane listki na skosie, naprzemienne rygle.
        wyciagnij([punkt(91,u,r) for u,r in ((-15,74),(15,74),(15,84),(-15,84))],
                  [punkt(102,u,r) for u,r in ((-10,46),(10,46),(10,56),(-10,56))],
                  'pancerz' if i%2 else 'tytan', .63)
        belka(punkt(91,0,80), punkt(95,0,80), 2.45, 'stal', 8)
        belka(punkt(94,0,80), punkt(96,0,80), 1.36, 'nikiel', 6)


def _poszycie(burta, gora):
    grupa(DZIAL, ('Pokrywa termiczna • ' if gora else 'Osłona denna • ') + burta,
          (259,128,56 if gora else -55))
    czesci = sekcje[-1][-1]
    plyta(OBRYS,-14,-6,'grafit',1.25)
    plyta(OBRYS,-6,0,'szary' if gora else 'pancerz',1.06)
    if gora:
        # Obie linie dochodzą do zewnętrznej krawędzi pokrywy.
        for x,w in ((122,34),(166,8)):
            plyta([(x,43),(x+w,43),(x+w+40,207),(x+40,207)],
                  -.31,.46,'czerwien',.08)
            box(x+w/2+40,206.86,-3.3,w,.76,7.2,'czerwien',.11)
    for linia in (
        [(112,51),(112,169),(144,197),(316,197),(414,148)],
        [(104,114),(204,114),(219,129),(306,129)],
        [(181,48),(217,196),(217,206)],
        [(269,45),(269,103),(285,119),(285,197)],
        [(306,71),(306,148),(342,184)],
        [(306,119),(384,119),(414,149)],
    ):
        for u,v in zip(linia,linia[1:]):
            szczelina((*u,.18),(*v,.18),1.25,'stal')
    if gora:
        # Dosunięte do grzbietu płaskie pokrywy i jeden głębszy zestaw żaluzji.
        luk(233,91,0,53,36,'szary')
        panel(249,161,0,54,51,'pancerz',1.65,4)
        kratka(249,161,1.65,46,37,6)
        panel(346,145,0,49,32,'szary',1.85,4)
        for x in (332,337,342):
            box(x,144,2,2.1,14,1,'tytan',.14)
        box(295,134,1.9,11,101,5,'ciemny',.45,2)
        box(295,134,4.3,7,93,3,'tytan',.52,1)
        for y in (105,164):
            box(295,y,5,14,6,4,'pancerz',.35,1)
            cyl(295,y,7,1.9,1.4,'nikiel',8,b=.15)
        box(325,99,1,18,24,3.8,'grafit',.55,2)
        for y in (92,99,106):
            box(325,y,3,14,3,1.9,'tytan',.24)
        for x,y in ((123,155),(203,97),(228,189),(317,181),(394,140)):
            cyl(x,y,.44,2.3,1.7,'grafit',10,b=.26)
            cyl(x,y,1.1,1.44,1.6,'nikiel',8,b=.18)
        box(307,202,.55,22,5,1.8,'wnetrze',.33,1)
        for x in (301,306,311):
            box(x,202,1.64,3,2.6,1.2,'bialy',.22)
    else:
        panel(159,92,0,67,35,'szary',2.1,4)
        kratka(159,92,2.1,56,26,7)
        luk(168,155,0,59,52,'pancerz')
        panel(234,84,0,55,41,'szary',2.35,3.5)
        for x in (219,248):
            box(x,84,2.6,7,24,1.5,'tytan',.32,1)
        box(250,163,1.35,56,53,4,'grafit',.68,5)
        for y in (146,157,168,179):
            belka((227,y,4),(273,y,4),3.7,'tytan' if y!=157 else 'rdza',10)
        for x in (231,269):
            box(x,163,5.5,6,48,7,'pancerz',.48,1.6)
        panel(353,141,0,63,29,'szary',2.4,3.5)
        for x in (340,348,356):
            box(x,141,2.5,4,12,1.15,'tytan',.22)
        box(294,166,1.15,9,47,3.5,'ciemny',.47,2)
        for y in (153,159,165):
            box(294,y,3,5,3,1.3,'led',.2)
    # Tłoczenia, pokrywy i oznaczenia przylegają do tej samej połaci.
    for i,(vs,fs,m,b) in enumerate(czesci):
        vs = [(x,y,_dach(y)+z if gora else _dno(y)-z) for x,y,z in vs]
        if not gora:
            fs = [tuple(reversed(f)) for f in fs]
        czesci[i] = vs,fs,m,b


def _komora(burta):
    grupa(DZIAL, 'Komora i bark • ' + burta, (272,OS,0))

    def odlew(p, mat, b):
        wyciagnij([(x,y,_dno(y)+10) for x,y in p],
                  [(x,y,_dach(y)-10) for x,y in p],mat,b)

    # Środkowy korpus wchodzi pod grzbiet okrętu, a ścięty policzek
    # biegnie wzdłuż przedniej krawędzi płyt. Pomiędzy nimi jest wnęka.
    odlew([(110,51),(180,43),(430,43),(430,145),(326,191),
           (309,181),(267,154),(125,154),(110,142)],'wnetrze',1.65)
    odlew([(316,186),(414,141),(430,144),(430,151),(319,207),(304,207)],
          'ciemny',1.15)
    odlew([(103,46),(120,44),(125,150),(103,170)],'grafit',1)
    odlew([(104,159),(145,177),(148,199),(139,201),(103,173)],'tytan',.91)
    for a,b in ((320,356),(359,396),(399,424)):
        def pole(x,od):
            return x,207-(x-319)*56/111+od
        p = [pole(a,-3),pole(b,-3),pole(b,.81),pole(a,.81)]
        for z0,z1 in ((-29,-5),(0,21)):
            plyta(p,z0,z1,'pancerz',.46)
        for x in (a+5,b-5):
            u,v = pole(x,1)
            for z in (-17,10):
                box(u,v,z,4,2,10,'tytan',.31,0,-.467)


def _radiator(burta):
    grupa(DZIAL, 'Chłodnice i siłowniki • ' + burta, (217,174,0))
    # Widoczny od boku walec wymiennika z kołnierzami i żebrami.
    cyl(205,145,-2,40,206,'grafit',32,'X',.85)
    for x,r,w,m in ((137,45,11,'stal'),(151,44,7,'tytan'),
                    (181,43,5,'tytan'),(240,44,8,'stal'),(295,46,9,'tytan')):
        cyl(x,145,-2,r,w,m,32,'X',.45)
    for x in range(189,237,6):
        cyl(x,145,-2,45,3.5,'ciemny',28,'X',.42)
    for x in (144,246,305):
        box(x,189,-3,15,29,60,'grafit',1.1,3)
        box(x,201,-4,12,7,48,'pancerz',.66,1)
        for z in (-21,14):
            cyl(x,205,z,3.25,4,'tytan',10,'Y')
            cyl(x,206.7,z,1.45,1.1,'stal',6,'Y',.12)
    # Parowane tłoki, ciemna prowadnica i polerowane tłoczysko.
    for z in (-17,11):
        belka((146,198,z),(185,198,z),6.6,'tytan',12)
        cyl(181,198,z,7.2,5,'stal',12,'X')
        belka((182,198,z),(241,198,z),3.65,'nikiel',12)
        for x in (156,171,234):
            cyl(x,198,z,7 if x<200 else 5.2,3,'grafit',12,'X')
    for y,z in ((190,1),(190,-8)):
        belka((148,y,z),(249,y,z),2.65,'rdza' if z>0 else 'stal',10)
    # Segmentowa chłodnica po stronie dziobu.
    box(275,186,-4,58,21,52,'wnetrze',.96,2)
    for x in range(254,300,6):
        box(x,197,-4,3.14,13,44,'tytan',.53,1.5)
        box(x,203,-4,2.7,3,36,'ciemny',.36)
    for z in (-26,18):
        box(275,199,z,51,10,5,'pancerz',.55,1.7)
    box(276,204,-3,28,4,9,'grafit',.34,1)
    for x in (267,273,279,285):
        box(x,206,-3,3.7,2.5,3,'led',.21)


def zbuduj():
    for s, burta in ((1,'L'),(-1,'P')):
        poczatek = len(sekcje)
        _wylot(burta)
        _stozek(burta)
        _komora(burta)
        _poszycie(burta,True)
        _poszycie(burta,False)
        _radiator(burta)
        if s < 0:
            for i in range(poczatek,len(sekcje)):
                dzial,nazwa,(x,y,z),czesci = sekcje[i]
                for j,(vs,fs,m,b) in enumerate(czesci):
                    czesci[j] = ([(u,-v,h) for u,v,h in vs],
                                 [tuple(reversed(f)) for f in fs],m,b)
                sekcje[i] = dzial,nazwa,(x,-y,z),czesci
