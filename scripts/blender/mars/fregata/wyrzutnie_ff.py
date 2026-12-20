"""Fregata. Boczne zasobniki z czterema włazami oraz parami wylotów w czole."""
from math import atan2
from mathutils import Vector, Matrix
from stocznia import (sekcje, grupa, wyciagnij, box, cyl, belka, prostokat)
from kadlub_ff import BURTY, lakier, polka, warstwa, zaczepy, zmniejsz
from pancernik.pancerz import lokalnie

DZIAL = '05 • Wyrzutnie'
ODSUN = 23
# Dwie krawędzie jednego zespołu. Rzut ścina oba końce z przodu i z tyłu.
ZARYS = [(356,195,222),(441,168,257),(622,168,257),
         (748,152,229),(818,143,214),(898,133,178)]


def dach(x,y):
    return 78-.43*(abs(y)-169)-.083*(x-413)


def dno(x,y):
    return -69+.29*(abs(y)-169)+.067*(x-413)


def profil(i,zapas=0):
    x,a,b = ZARYS[i]
    a += zapas
    b -= zapas
    return [(x,a,dach(x,a)-zapas),(x,b,dach(x,b)-zapas),
            (x,b,dno(x,b)+zapas),(x,a,dno(x,a)+zapas)]


def wsporniki(k):
    grupa(DZIAL,'Wspornik • '+k)
    for x,y,z,l,w in ((488,168,-3,94,110),(687,158,-5,57,104),(771,153,-6,42,111)):
        box(x,y,z,l,w,56,'grafit',1.8,9)
        box(x,y,z+22,l-6,w,26,'ciemny',1.27,8)
        box(x,y,z+34,l-13,w,15,'pancerz',1.14,8)
        box(x,y,z-26,l-11,w,13,'tytan',1.14,7)
        for t in (1,-1):
            cyl(x+t*l*.47,y,z+6,5,w,'tytan',12,'Y')
            cyl(x+t*l*.47,y,z-10,6,w,'stal',12,'Y')
        for u in (-1,1):
            box(x+l*.23*u,y+5,z+41,5,w-14,4,'stal',.37,1)
            box(x+l*.23*u,y+5,z-32,5,w-14,4,'grafit',.37,1)
        box(x,y+5,z+42,7,23,4,'ciemny',.53,1.3)
        box(x,y+5,z+44,4,14,2,'nikiel',.16)
    for y in (168,177):
        belka((443,y,35),(623,y,34),3.2,'tytan',10)
    for x in (480,569,618):
        box(x,173,29,10,44,21,'stal',.67,1)
    for z in (4,-12):
        belka((507,179,z),(681,167,z),4,'tytan',12)


def poszycie(k):
    grupa(DZIAL,'Kaseta • '+k)
    for i,((x,a,b),(u,c,d)) in enumerate(zip(ZARYS,ZARYS[1:])):
        p = profil(i,8)
        if i:
            p = [(v-.5,y,z) for v,y,z in p]
        wyciagnij(p,profil(i+1,8),'wnetrze',1)
        plan = [(x,a),(u,c),(u,d),(x,b)]
        for h,z in ((1,dach),(-1,dno)):
            warstwa(plan,z,-15*h,-5.24*h,'grafit',.63)
            pole = zmniejsz(plan,.8)
            lakier(pole,z,h,('szary','jasny','szary','szary','pancerz')[i],.44,764,47,10,11)
            zaczepy(pole,z,h,i)
        for y,v,t in ((a,c,-1),(b,d,1)):
            def fartuch(x,y):
                return [(x,y,dno(x,y)+7),(x,y-13*t,dno(x,y)+7),
                        (x,y-13*t,dach(x,y)-7),(x,y,dach(x,y)-7)]
            wyciagnij(fartuch(x,y),fartuch(u,v),'stal' if t>0 else 'ciemny',.53)
        kat = atan2(d-b,u-x)
        R = Matrix.Rotation(kat,3,'Z')
        start = len(sekcje[-1][-1])
        dl = ((d-b)**2+(u-x)**2)**.5
        if i==1:
            # Zawory dysz manewrowych i serwisowa wnęka na bocznej ścianie.
            box(91,1,-1,167,8,48,'ciemny',.85,4)
            box(91,5,0,155,4,36,'wnetrze',.6,2)
            for x1 in (23,158):
                cyl(x1,7,0,15,12,'grafit',16,'Y')
                cyl(x1,13,0,13,4,'tytan',16,'Y')
                cyl(x1,15,0,10,2,'szew',16,'Y')
                cyl(x1,16,0,6,2,'stal',16,'Y')
            for z1 in (-9,0,9):
                cyl(91,8,z1,3.8,112,'tytan',12,'X')
            for x1 in (44,91,137):
                box(x1,10,0,7,11,40,'pancerz',.62,1)
            for x1 in (65,71,77):
                box(x1,7,16,4,3.7,2.1,'led',.25)
        else:
            gora = min(dach(x,b),dach(u,d))-12
            dol = max(dno(x,b),dno(u,d))+12
            box(dl/2,-.4,(gora+dol)/2,dl-7,7,gora-dol,'pancerz',.74,2)
            if i in (0,3,4):
                box(dl/2,3,(gora+dol)/2,dl-18,3.5,gora-dol-8,'grafit',.34,1)
                for j in range(5):
                    box(dl/2,4,dol+7+(gora-dol-14)*j/4,dl-22,5,2.4,'tytan',.35)
            else:
                for j in range(2):
                    box(dl*.5,4,dol+4+7*j,dl-21,3.7,3.5,'stal',.44,1)
                for j in range(3):
                    box(dl*.69+6*j,4,gora-7,3.7,2.2,2.6,'okno',.31)
        lokalnie(start,R,Vector((x,b,0)))


def pokrywa(k):
    grupa(DZIAL,'Wyrzutnie pionowe • '+k)
    for y in (180,246):
        warstwa(prostokat(530,y,166,8,1),dach,-.6,2.7,'tytan',.45)
    p = prostokat(530,213,167,59,8)
    warstwa(p,dach,-.9,3,'stal',.44)
    warstwa(zmniejsz(p,2),dach,2,4.2,'wnetrze',.43)
    for i in range(4):
        x=471.5+39*i
        for w,d,a,b,m in ((36,51,3.62,8,'tytan'),(31,43,7.36,9.5,'pancerz'),
                          (26,35,9,10.6,'szary')):
            warstwa(prostokat(x,213,w,d,5),dach,a,b,m,.42)
        for u in (-8,8):
            warstwa(prostokat(x+u,193,6,9,1),dach,7,11,'stal',.34)
        warstwa(prostokat(x,226,14,4,0),dach,10,11,'grafit',.19)
        warstwa(prostokat(x,226,9,2,0),dach,10.7,11.5,'czerwien',.18)
    # Na końcu kasety osłona prowadzenia wiązki.
    p = [(755,163),(809,156),(863,150),(863,181),(807,202),(755,213)]
    polka(p,dach,'szary',2.4)
    for j in range(5):
        x = 766+6*j
        warstwa(prostokat(x,183-(x-766)*.15,3.8,32,.4,-.14),dach,2,4.5,'stal',.36)
    warstwa(prostokat(828,171,38,16,2,-.16),dach,2,4,'tytan',.4)
    warstwa(prostokat(828,171,32,12,2,-.16),dach,3.8,5,'grafit',.44)
    for j in range(3):
        warstwa(prostokat(820+6*j,172-j,4,6,.45),dach,4.4,6,'okno',.16)
    for i in range(2):
        x=489+84*i
        warstwa(prostokat(x,212,72,64,7),dno,1,-2,'stal',.57)
        warstwa(prostokat(x,212,68,59,6),dno,-1.7,-4.7,'szary',.53)
        for j in range(6):
            warstwa(prostokat(x-20+8*j,211,4,39,1),dno,-4,-6,'grafit',.26)
    warstwa(prostokat(796,180,69,34,4,-.17),dno,.7,-3.3,'pancerz',.66)


def czolo(k):
    grupa(DZIAL,'Wyloty torped • '+k)
    # Para osłoniętych zamków w pionie, pod okapem wysuniętym w przód.
    box(895,155.5,3,14,45,79,'ciemny',1.22,4)
    box(901,155.5,3,9,39,75,'pancerz',.84,2)
    box(905,155.5,3,5,36,69,'wnetrze',.57,1)
    for z in (-13,19):
        for x,r,l,m in ((907,15,8,'stal'),(912,13.6,5,'tytan'),(914,11.7,3,'szew'),
                        (916,9,1.8,'grafit'),(917,6,1.6,'stal')):
            cyl(x,155.5,z,r,l,m,12,'X',.38)
    for t in (-1,1):
        box(907,155.5+20*t,3,17,5,60,'szary',.64,1)
        box(915,155.5+20*t,3,3,4.8,16,'tytan',.42,1)
        box(917,155.5+20*t,3,2,2.44,8,'led',.19)
    for z in (38,-32):
        box(905,155.5,z,15,39,6,'tytan',.66,1)


def zbuduj():
    for s,k in BURTY:
        poczatek=len(sekcje)
        wsporniki(k)
        poszycie(k)
        pokrywa(k)
        czolo(k)
        for nr,(_,_,_,cz) in enumerate(sekcje[poczatek:]):
            odsun = ODSUN if nr else 0
            for j,(vs,fs,m,b) in enumerate(cz):
                if s<0:
                    fs = [tuple(reversed(f)) for f in fs]
                cz[j]=([(x,s*(y+odsun),z) for x,y,z in vs],fs,m,b)
