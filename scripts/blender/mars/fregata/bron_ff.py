"""Fregata. Artyleria pokładowa i dolna wieżyczka osłaniająca stępkę."""
from math import pi
from mathutils import Matrix, Vector
from stocznia import (sekcje, grupa, wyciagnij, box, cyl, panel, luk, kratka)
from artyleria import _pierscien, _lufa, _pancerz
from pancernik.pancerz import lokalnie

OSIE={'Obrona dolna':Matrix.Rotation(pi,3,'X')}


def loze():
    grupa('Artyleria','Studnia działa')
    box(755,0,89,145,131,10,'stal',1.22,26)
    box(755,0,93,142,128,8,'pancerz',1.16,25)
    for s in (-1,1):
        for x in (696,814):
            box(x,36*s,97,9,23,3,'tytan',.46,2)
            box(x,37*s,98,4,13,2.7,'grafit',.31)
    _pierscien((755,0,96),'Bateria główna',57)
    box(755,0,111,102,97,11,'grafit',1.27,19)
    _pancerz(753,0,115,100,86,24,17,5,'pancerz',-5)
    _pancerz(747,0,138,88,68,17,10,9,'szary',-9)
    panel(740,0,155,64,43,'jasny',2.2,6)
    luk(729,0,157,25,31)
    kratka(754,0,157,19,30,4)
    for s in (-1,1):
        y = 21*s
        # Boczne skosy biegną wzdłuż kolebek, aż na osłony zamka.
        _pancerz(749,s*39,115,108,27,22,10,3,'szary',-4)
        _pancerz(737,s*36,136,68,20,10,7,2.4,'jasny',-5)
        for t in range(4):
            box(716+t*8,s*36,146,4,10,2.4,'tytan',.32)
        box(731,s*50,126,56,7,11,'stal',.67,1.8)
        box(727,s*54,126,33,3,7,'grafit',.32)
        box(726,s*55,127,17,2,2.3,'led',.1)
        cyl(776,40*s,128,14,24,'grafit',24,'Y',.67)
        cyl(776,53*s,128,11.6,5,'tytan',24,'Y',.55)
        cyl(776,56*s,128,9,2.6,'stal',24,'Y')
        cyl(776,57*s,128,5,2.7,'ciemny',12,'Y')
        for h in (121,127,133):
            box(696,y,h,12,25,4,'tytan',.43,1)
        box(797,y,130,49,26,27,'grafit',1.2,6)
        _pancerz(801,y,139,44,26,7,5,2,'pancerz',-2)
        box(802,y,146,22,5,1.7,'stal',.41,1)
        cyl(817,y,129,11,18,'tytan',16,'X',.53,8)
        _lufa(822,921,y,129,5.25)
        # Czarna osłona początkowego odcinka luf.
        box(841,y,136,32,12,4,'ciemny',.53,2)
        for i in range(3):
            box(833+6*i,y,138,3,10,2,'tytan',.24)


def dol():
    grupa('06 • Stępka','Stępka • prowadnica lawety')
    def profil(x,y,h):
        return [(x,d,z) for d,z in ((-y,-60),(y,-60),(y,h+10),(y-12,h),(-y+12,h),(-y,h+10))]
    a,b,c,d=profil(500,38,-88),profil(555,53,-98),profil(681,53,-98),profil(740,31,-72)
    wyciagnij(a,b,'pancerz',.93)
    wyciagnij(profil(554,53,-98),c,'szary',.93)
    wyciagnij(profil(680,53,-98),d,'pancerz',.93)
    for s in (-1,1):
        box(617,s*52,-84,97,8,12,'tytan',.75,3)
        box(617,s*56,-84,84,5,7,'grafit',.43,1)
        for i in (-1,1):
            box(617+34*i,s*59,-84,8,2,3,'led',.18)
    p = Vector((622,0,-98))
    R = OSIE['Obrona dolna']
    dzial = 'Artyleria'
    grupa(dzial,'Gniazdo obrony',tuple(p))
    cyl(0,0,1,44,8,'grafit',32)
    cyl(0,0,5,42,6,'pancerz',32,r2=38)
    cyl(0,0,9,36,5,'stal',32)
    lokalnie(0,R,p)
    grupa(dzial,'Obrona dolna',(622,0,-108))
    cyl(0,0,13,32,7,'tytan',24)
    box(-1,0,20,60,55,12,'grafit',.84,10)
    _pancerz(-5,0,24,59,57,20,9,4,'szary',-5)
    panel(-11,0,44,35,33,'pancerz',1.92,4)
    kratka(-12,0,46,22,21,5)
    for t in (-1,1):
        box(16,12*t,29,44,18,19,'grafit',.8,5)
        _lufa(34,112,t*12,30,3.8)
        cyl(9,t*28,31,11,9,'stal',16,'Y')
        cyl(9,t*33,31,7,3,'tytan',16,'Y')
        box(-19,t*27,31,25,6,16,'pancerz',.53,3)
        box(-19,t*30,32,15,2.23,6,'stal',.39,1)
        box(-22,t*31,32,5,1.8,2,'okno',.16)
    lokalnie(0,R,p)


def zbuduj():
    loze()
    dol()
