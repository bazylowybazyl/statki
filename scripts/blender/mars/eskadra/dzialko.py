"""Bombowiec Marsa. Stała barbeta i obrotowe stanowisko samoobrony."""

from math import cos, sin, tau

from artyleria import _wylot
from stocznia import box, cyl, grupa, plyta, prostokat, wyciagnij


DZIAL = '08 • Samoobrona'
OS = (525, 0, 113)


def _barbeta():
    grupa(DZIAL, 'Barbeta grzbietowa', (525,0,100))
    cyl(525,0,100,47,5,'grafit',64,b=.55)
    cyl(525,0,104,46.6,5.5,'pancerz',64,b=.48,r2=44.5)
    cyl(525,0,107.4,39,2.4,'tytan',64,b=.24)
    cyl(525,0,110.5,37,5.6,'wnetrze',64,b=.35)
    cyl(525,0,110.5,37.5,1.4,'stal',64,b=.17)
    for i in range(24):
        a = i*tau/24
        x,y = 525+41.8*cos(a),41.8*sin(a)
        if i%6:
            cyl(x,y,106.98,1.31,1.24,'stal',8,b=.15)
        else:
            box(x,y,107,4.6,8,2.6,'grafit',.24,.67,a)
            box(x,y,108.23,2,6,1.3,'czerwien',.13,.45,a)


def _korpus():
    # Jedyny styk z nieruchomym pierścieniem jest w osi łożyska.
    cyl(525,0,114.6,35,4.6,'tytan',56,b=.39)
    cyl(525,0,117.6,36,3.8,'ciemny',56,b=.41)
    plyta(prostokat(524,0,73,71,16),118.5,124,'grafit',.64,
          prostokat(524,0,79,75,17))
    plyta(prostokat(510,0,53,64,10),122,141,'ciemny',.78,
          prostokat(510,0,52,61,9))
    plyta(prostokat(510,0,54,60,8),139,151,'szary',.65,
          prostokat(513,0,43,47,7))
    # Przednia przegroda pomiędzy dwiema kołyskami.
    przekroj = [(527,121),(558,121),(565,127),(567,138),
                (553,149),(532,151),(527,147)]
    wyciagnij([(x,-5,z) for x,z in przekroj],
              [(x,5,z) for x,z in przekroj],'pancerz',.61)
    box(565.5,0,135,4,8,10,'grafit',.37,1)
    box(567.2,0,135,2.4,6.3,6,'szklo',.23,.7)
    box(568.4,0,136,1.1,4,1.4,'led',.11)
    # Nad zamkami znajduje się niski, cofnięty dalmierz z dwoma soczewkami.
    box(522,0,150.9,21,28,3.3,'grafit',.47,3)
    plyta(prostokat(522,0,19,26,3),152,160.8,'pancerz',.43,
          prostokat(524,0,15,21,2.5))
    box(531.5,0,156.3,3.5,20,7.8,'stal',.32,1)
    for s in (-1,1):
        cyl(534,4.7*s,156.4,3.54,4,'tytan',20,'X',.21)
        cyl(536,4.7*s,156.4,2.95,1.4,'szklo',20,'X',.14)
        cyl(536.7,4.7*s,156.4,1.14,1,'led' if s<0 else 'lod',16,'X',.12)
    box(524,0,161,10,14,1.8,'szary',.23,1.4)
    box(501,0,151,13,31,2,'grafit',.27,2)
    for x in (497,501,505):
        box(x,0,152.1,2.2,27,1.85,'tytan',.22,.55)


def _policzek(s):
    # Boczna tarcza chroni czopy. Pogrubiony tył mieści podajnik taśmy.
    p = [(486,123),(497,120),(554,120),(564,128),
         (559,142),(546,150),(501,150),(486,138)]
    q = [(492,125),(500,122),(550,122),(558,129),
         (554,139),(544,145),(503,145),(492,136)]
    wyciagnij([(x,s*25,z) for x,z in p],[(x,s*37,z) for x,z in q],
              'pancerz',.69)
    cyl(541,37*s,136,10.6,4,'grafit',28,'Y',.4)
    cyl(541,39*s,136,8.2,2.6,'tytan',24,'Y',.28)
    cyl(541,40.5*s,136,5.2,2.2,'ciemny',12,'Y',.26)
    cyl(541,41.55*s,136,3,1.42,'stal',8,'Y',.21)
    box(512,37*s,133,30,3.5,16,'grafit',.33,1.7)
    box(513,39*s,133,25,2.6,12.5,'szary',.29,1)
    box(514,40.32*s,133,16,1.53,4,'czerwien',.21,.66)
    for x in (503,523):
        cyl(x,s*40,133,1.3,1.82,'stal',8,'Y',.12)
    box(485,s*15,132.5,7,17,17,'stal',.58,2.7)
    for z in (127,131,135,139):
        box(481.5,s*15,z,2.7,13,2.3,'tytan',.25,1)


def _armata(s):
    y = 15*s
    cyl(541,y,136,14.2,20.4,'wnetrze',32,'Y',.49)
    cyl(541,y,136,14.65,14,'tytan',32,'Y',.36)
    # Krótka osłona jarzma, szyny i odrębny oporopowrotnik pod lufą.
    cyl(564,y,136,9.3,29,'grafit',20,'X',.32,7.8)
    box(568,y,144.1,27,11,3.7,'szary',.36,2)
    for x in (559,564,569):
        box(x,y,146,2.9,8,1.23,'stal',.19,.47)
    cyl(568,y,127.6,3.05,32,'stal',14,'X',.24)
    cyl(584,y,127.6,1.85,13,'nikiel',14,'X',.17)
    box(591,y,130.3,5.8,7.1,9.55,'grafit',.29,1)
    cyl(605,y,136,4.45,65,'stal',20,'X',.18)
    cyl(591,y,136,6.1,30,'tytan',20,'X',.27,5.35)
    for x,r,h,m in ((577,8.45,4,'tytan'),(580,6.72,3,'nikiel'),
                    (592,6.65,5,'grafit'),(605,5.94,3,'stal'),
                    (618,4.98,2.8,'tytan'),(632,4.98,3.7,'tytan')):
        cyl(x,y,136,r,h,m,20,'X',.19)
    _wylot(645,y,136,4.95)


def bombowiec():
    _barbeta()
    grupa(DZIAL,'Wieża grzbietowa',OS)
    _korpus()
    for s in (-1,1):
        _policzek(s)
        _armata(s)
