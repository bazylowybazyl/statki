"""Dwie lekkie lawety na skosach, bateria dalekiego zasięgu przed sterówką."""
from math import atan
from mathutils import Vector, Matrix
from stocznia import (sekcje, grupa, panel, box, cyl, kratka)
from artyleria import _pierscien, _lufa, _pancerz
from pancernik.pancerz import lokalnie
from kadlub_dd import BURTY, NACHYLENIE, dach

OSIE = {}


def glowna():
    x,y,z = 944,0,86
    grupa('Artyleria','Studnia działa')
    box(x,0,z,157,144,8,'grafit',1.24,29)
    box(x,0,z+4,153,140,6,'szary',.84,28)
    for s,k in BURTY:
        box(x+65,s*35,z+6.6,6,26,2.4,'tytan',.35,1)
    _pierscien((x,y,z+6),'Bateria główna',64)
    box(x,0,z+21,105,106,12,'grafit',1.14,22)
    _pancerz(x-5,0,z+24,111,97,26,21,6,'pancerz',-5)
    _pancerz(x-6,0,z+48,92,68,16,12,8,'szary',-13)
    panel(x-19,0,z+64,60,37,'jasny',2.2,6)
    kratka(x-29,0,z+66,26,26)
    for s,k in BURTY:
        y=s*25
        _pancerz(x-12,s*44,z+23,97,25,24,9,3,'szary',-6)
        _pancerz(x-22,s*40,z+46,70,23,11,6,3,'jasny',-4)
        cyl(x+21,s*47,z+39,15.2,23,'grafit',24,'Y')
        cyl(x+21,s*58,z+39,12,4,'tytan',24,'Y')
        cyl(x+21,s*60,z+39,8,2,'stal',16,'Y')
        cyl(x+21,s*61,z+39,5.5,2,'pancerz',12,'Y')
        box(x-30,s*55,z+33,49,6,12,'tytan',.7,2)
        box(x-31,s*58,z+33,34,2,7,'grafit',.4,1)
        box(x-36,s*59,z+34,16,1.3,1.8,'led',.1)
        box(x+42,y,z+41,49,28,30,'grafit',1.4,5)
        cyl(x+63,y,z+41,12.4,16,'tytan',20,'X',.68,9.7)
        _lufa(x+66,x+186,y,z+41,5.11)
        # Płyty wzdłuż zamków.
        box(x+40,y,z+56,36,22,3,'pancerz',.42,2)
        box(x+42,y,z+57.7,19,4,1.3,'stal',.19)
        for t in range(3):
            box(x-60,y,z+29+6*t,9,25,3.8,'tytan',.35,1)
            box(x-48+9*t,s*40,z+57,4,14,2,'stal',.24)


def obrona(s,k):
    p = Vector((730,s*139,dach(730,139)))
    r = Matrix.Rotation(-s*atan(NACHYLENIE),3,'X')
    grupa('Artyleria','Kaseta burtowa '+k,tuple(p))
    box(0,0,0,88,84,8,'stal',1.3,11)
    box(0,0,4,85,80,5,'pancerz',.76,9)
    box(0,0,7,72,65,4,'grafit',.8,12)
    cyl(0,0,9,31,5,'tytan',32)
    cyl(0,0,12,28,4,'szew',32)
    for t in (-1,1):
        box(t*37,0,7,6,46,3,'jasny',.53,1.5)
        box(t*37,15*s,8.5,4,9,2,'czerwien',.18,1)
    lokalnie(0,r,p)
    nazwa = 'Obrona '+k
    OSIE[nazwa] = r
    grupa('Artyleria',nazwa,tuple(p+r@Vector((0,0,13))))
    cyl(0,0,16,26,7,'ciemny',24)
    _pancerz(-3,0,18,53,49,18,9,4,'pancerz',-2)
    _pancerz(-8,0,34,38,38,10,6,4,'szary',-4)
    panel(-11,0,44,21,21,'jasny',1.6,3)
    cyl(13,0,30,11,49,'grafit',24,'Y')
    for t in (-1,1):
        cyl(13,24*t,30,9,4,'tytan',20,'Y')
        cyl(13,26*t,30,5,3,'stal',16,'Y')
        box(-11,21*t,27,29,8,15,'szary',.64,3)
        box(-15,25*t,28,10,2,3,'grafit',.4)
        box(-16,26*t,28,4,1,1.7,'led',.08)
        for i in range(3):
            box(-29,11*t,22+5*i,7,13,2.8,'tytan',.36)
        _lufa(17,81,t*10,31,2.85)
    for j,(vs,fs,m,b) in enumerate(sekcje[-1][-1]):
        if min(q[0] for q in vs)>16:
            sekcje[-1][-1][j]=([(u,v,z+.16*(u-17)) for u,v,z in vs],fs,m,b)
    lokalnie(0,r@Matrix.Rotation(s*1.12,3,'Z'),p)


def zbuduj():
    glowna()
    for s,k in BURTY:
        obrona(s,k)
