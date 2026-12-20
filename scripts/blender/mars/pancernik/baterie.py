"""Ciężka bateria, lekkie jarzma w pochylniach i niska wieża dziobowa."""
from math import atan, pi, sin, cos
from mathutils import Matrix, Vector
from stocznia import (sekcje, grupa, plyta, prostokat, box, cyl, belka,
                     kratka, luk, panel)
from artyleria import _lufa, _pancerz, _pierscien
from pancerz import BURTY, S, dach, lokalnie

OSIE = {}


def glowna():
    x,y,z = 1352,0,96
    _pierscien((x,y,z),'Bateria główna',64)
    box(x,0,z+15,102,107,9,'grafit',1.5,23)
    _pancerz(x-6,0,z+18,100,77,22,18,6,'pancerz',-5)
    _pancerz(x-8,0,z+37,87,56,17,11,7,'szary',-7)
    panel(x-14,0,z+54,63,38,'jasny',2,5)
    kratka(x+2,0,z+56,19,24,5)
    luk(x-29,0,z+56,26,26)
    for s,k in BURTY:
        v=s*33
        cyl(x+25,v,z+36,16,24,'stal',24,'Y',.67)
        cyl(x+26,44*s,z+36,11,10,'tytan',24,'Y',.36)
        cyl(x+26,49*s,z+36,8,2,'grafit',16,'Y')
        cyl(x+26,50*s,z+36,5,2,'nikiel',12,'Y')
        _lufa(x+35,x+138,v,z+36,4.4)
        _pancerz(x-18,s*43,z+19,83,27,19,8,4,'szary',-3)
        _pancerz(x-16,s*37,z+37,75,25,11,8,3.8,'pancerz',1)
        panel(x-20,s*37,z+48,52,15,'jasny',1.7)
        for t in (0,1,2):
            box(x-36+9*t,s*38,z+50,4,9,1.8,'stal',.24)
        box(x-31,s*54,z+27,28,5,8,'ciemny',.53,2)
        box(x-33,s*57,z+26,9,1.6,2,'led',.1)
        for t in range(4):
            box(x-57,v,z+24+4*t,7,17,2,'tytan',.35)


def dziobowa():
    x,z = 2104,58
    grupa('Artyleria','Jarzmo • dziób',(x,0,z))
    box(x,0,z,139,145,9,'tytan',1,21)
    box(x,0,z+6,133,139,7,'pancerz',1,19)
    _pierscien((x,0,z+9),'Bateria dziobowa',56)
    box(x,0,z+24,91,92,9,'grafit',.92,16)
    _pancerz(x-6,0,z+28,107,85,24,14,9,'ciemny',-5)
    for s,k in BURTY:
        _pancerz(x-6,35*s,z+27,107,18,20,7,4,'szary',-8)
        _pancerz(x-13,17*s,z+42,83,29,17,9,4,'pancerz',-11)
        box(x-22,s*17,z+59,47,18,2,'tytan',.41,3)
        for i in range(4):
            box(x-35+7*i,s*17,z+60.2,3,14,2,'tytan',.22)
        box(x+23,23*s,z+36,46,22,23,'grafit',1.3,4)
        cyl(x+44,23*s,z+39,10,9,'stal',20,'X')
        _lufa(x+43,x+127,s*23,z+39,3.85)
        cyl(x+14,43*s,z+34,8,6,'tytan',16,'Y')
        box(x-23,42*s,z+31,34,6,9,'stal',.66,2)
        box(x-25,45*s,z+31,21,2.4,4,'grafit',.4)
        for i in range(3):
            box(x-29+i*6,46*s,z+31,3,1.5,1.7,'bialy',.15)


def lekka(x,s,k,nr):
    # Podstawę i jarzmo umieszczamy w układzie skośnej płyty.
    p = Vector((x,s*350,dach(x,350)))
    R = Matrix.Rotation(-s*atan(S),3,'X')
    grupa('Artyleria',f'Kaseta działa {k}{nr}',tuple(p))
    box(0,0,1,88,83,6,'tytan',.94,7)
    box(0,0,4,84,78,6,'szary',.84,6)
    box(0,0,7,68,67,4,'grafit',.74,9)
    box(0,0,9,59,61,3,'wnetrze',.54,8)
    for t in (-1,1):
        box(t*37,0,7,7,67,4,'pancerz',.83,2)
        box(t*37,s*25,9,5,9,3,'rdza',.37,1)
        box(t*37,-s*25,9,4,7,2.4,'nikiel',.41)
    cyl(0,0,11,27,5,'stal',24)
    lokalnie(0,R,p)
    nazwa = f'Obrona {k}{nr}'
    OSIE[nazwa] = R
    grupa('Artyleria',nazwa,tuple(p+R@Vector((0,0,12))))
    cyl(0,0,14,25,5,'ciemny',24)
    _pancerz(-4,0,15,45,43,16,7,4,'pancerz',-1)
    _pancerz(-7,0,29,34,36,8,6,3,'szary',-2)
    box(-9,0,37,18,15,2,'jasny',.36,2)
    cyl(8,0,24,11,42,'grafit',16,'Y')
    for t in (-1,1):
        cyl(8,t*21,24,7,4,'tytan',16,'Y')
        cyl(8,t*23,24,4,2,'stal',12,'Y')
        box(-8,t*19,24,27,7,16,'szary',.73,3)
        box(-9,t*13,36,19,7,2,'tytan',.33,1)
        _lufa(12,63,t*9,26,2.42)
        box(-17,t*9,36,13,5,4,'tytan',.48,1.2)
        box(-22,t*8,24,10,9,9,'grafit',.44,2)
        for a in range(3):
            box(-26,t*8,21+3*a,4,8,1.6,'tytan',.17)
    # Obie lufy lekko uniesione względem odlewu.
    for j,(vs,fs,m,b) in enumerate(sekcje[-1][-1]):
        if min(q[0] for q in vs)>10:
            sekcje[-1][-1][j]=([(u,v,z+.26*(u-12)) for u,v,z in vs],fs,m,b)
    lokalnie(0,R@Matrix.Rotation(s*1.49,3,'Z'),p)


def zbuduj():
    glowna()
    dziobowa()
    for s,k in BURTY:
        for i,x in enumerate((1148,1336,1524),1):
            lekka(x,s,k,i)
