"""Zagłębione ciągi burtowe między pasami pancerza i czujniki w obu dziobach."""
from math import atan2, cos, sin
from mathutils import Vector, Matrix
from stocznia import (grupa, sekcje, box, belka, cyl, plyta, wyciagnij, prostokat)
from pancerz import BURTY, WR, rant, lokalnie

KOL = '08 • Burty'


def swiatla(x,y,z,n,m='bialy',krok=6):
    box(x,y,z,n*krok+4,3.8,6,'szew',.4,1.3)
    for i in range(n):
        box(x+krok*(i-(n-1)/2),y+1.86,z,krok*.65,1.9,2.4,m,.24,.31)


def kanal(x,w,z,typ):
    box(x,2,z,w,8,66,'grafit',1.22,5)
    box(x,7,z,w-8,6,56,'stal',.82,3)
    box(x,10,z,w-14,4,50,'wnetrze',.67,1)
    if typ==0:
        # Podwójna wiązka chłodziwa na wspólnej prowadnicy.
        for t in (-1,1):
            cyl(x,13,z+t*13,5,w-10,'tytan',10,'X')
            for i in (-1,1):
                cyl(x+i*w*.28,13,z+t*13,6.6,6,'stal',10,'X')
                cyl(x+i*w*.28+3,13,z+t*13,5.9,2,'nikiel',10,'X')
        cyl(x,13,z,2.15,w-7,'rdza',10,'X')
        box(x-12,16,z,12,8,47,'ciemny',.53,2)
    if typ==1:
        box(x,12,z,w-24,6,40,'ciemny',.68,3)
        for t in (-1,1):
            box(x,16,z+16*t,w-23,5,4,'tytan',.62)
            box(x+t*(w*.5-15),15,z,4,8,40,'pancerz',.53)
        swiatla(x-6,16,z+8,int(w/10),'okno')
        swiatla(x+4,16,z-10,int(w/11),'okno')
    if typ==2:
        box(x,13,z,w-20,6,44,'pancerz',.72,4)
        box(x,17,z,w-26,3,33,'tytan',.38,3)
        box(x,18,z,w-30,4,29,'ciemny',.52,2)
        box(x-8,20,z+9,w*.38,2,2,'grafit',.15)
        for t in (-1,1):
            box(x+t*(w*.5-13),19,z-4,5,4,17,'stal',.4)
    if typ==3:
        for i in range(5):
            box(x,12,z-18+9*i,w-19,9,5,'tytan' if i%2 else 'ciemny',.76,1)
        for t in (-1,1):
            box(x+t*.29*w,17,z,6,6,44,'stal',.73)
        swiatla(x+3,15,z-22,3,'led')
    if typ==4:
        for t in (1,-1):
            for h in (13,20):
                cyl(x,12,z+t*h,2.1,w-9,'tytan',10,'X')
            box(x+t*w*.29,16,z,8,7,48,'stal',.64)
        box(x,15,z,w*.51,9,38,'tytan',.66,4)
        box(x,19,z,w*.43,6,30,'ciemny',.53,4)
        swiatla(x+3,22,z,2,'okno',4)
    if typ==5:
        box(x,9,z,w+7,17,75,'ciemny',1.8,5)
        box(x,18,z,w+2,9,72,'pancerz',1.1,4)
        box(x,21,z,w-11,6,51,'grafit',1,5)
        box(x,23,z,w-17,6,45,'ciemny',.85,4)
        box(x,26,z,w*.42,3,33,'tytan',.6,3)
        for i in (-1,1):
            box(x+i*5,28,z,3.8,2,14,'okno',.32)


def odcinek(s,k,i,x,y,u,v,z0,z1,n):
    kat = atan2(v-y,u-x)
    dl = ((u-x)**2+(v-y)**2)**.5
    R=Matrix.Rotation(kat,3,'Z')
    if s<0:
        R=Matrix.Diagonal((1,-1,1))@R
    p=Vector((x,s*y,0))
    grupa(KOL, f'Galeria {k} • {i+1}', tuple(p+R@Vector((dl/2,0,-18))))
    z = -23
    for d,w,m in ((6,9,'grafit'),(14,4,'tytan')):
        dol=[(1,-5,z0-d-w),(dl-1,-5,z1-d-w),(dl-1,15,z1-d-w),(1,15,z0-d-w)]
        wyciagnij(dol,[(a,b,c+w) for a,b,c in dol],m,.69)
    box(dl/2,4,-68,dl-1,21,10,'ciemny',.94)
    box(dl/2,10,-72,dl-2,12,6,'tytan',.65)
    for h in (-59,-52):
        cyl(dl/2,9,h,2.4,dl,'stal',10,'X')
    # Kolejność kaset zmienia się przy poszerzeniu kadłuba.
    wzor = ((0,3,0),(2,0,2),(3,1,1,4,1,2),(4,0),(0,4),(2,5),(3,5,2))[i]
    for j in range(n):
        a,b = j*dl/n,(j+1)*dl/n
        h = z0+(z1-z0)*j/n
        kanal((a+b)/2,b-a-10,z,wzor[j%len(wzor)])
        box(a+5,9,(h-79)/2,11,25,h+55,'grafit',.83,1)
        box(a+5,21,z,8,5,36,'tytan',.54,1)
        box(a+5,22,z,5,5,28,'stal',.34)
        for t in (-1,1):
            box(a+5,19,z+t*29,13,9,16,'ciemny',.64,1)
        if i==2 and j in (0,3,5) or i==6 and j==1:
            swiatla(a+6,24,z+11,1,'led' if j else 'lod',3)
        if i==0:
            for z1a in (18,29,39):
                cyl((a+b)/2,11,z1a,3.55,b-a,'stal' if z1a==29 else 'tytan',10,'X')
            box(a+32,11,26,10,14,47,'ciemny',.69,2)
    if i==1:
        for ods in (26,36):
            belka((4,10,z0-ods),(dl-8,10,z1-ods),3.7,'stal' if ods==26 else 'tytan')
    if i in (3,4,5):
        for j in (0,1):
            wys=-39-8*j
            x0=22+j*8
            x1=dl-18-8*j
            droga=[(x0,12,2),(x0,25,-25),(x0+10,25,wys),(x1-10,25,wys),
               (x1,25,wys+7),(x1,18,4)]
            for a,b in zip(droga,droga[1:]):
                belka(a,b,2.4,'stal' if j else 'tytan')
    if i==2:
        for a in (64,183,438):
            box(a,1,-77,104,15,12,'grafit',.75)
            for dx in (-46,46):
                box(a+dx,4,-76,11,17,19,'tytan',.71,2)
            swiatla(a,9,-77,6,'bialy',5)
    if i==3:
        # Pas lakieru na obu listwach po bokach wnęki.
        a = (1794-x-.285*y)/(cos(kat)+.285*sin(kat))
        for t,w in ((a,64),(a+82,15)):
            box(t+w/2,16,-66,w,5,11,'czerwien',.6)
            box(t+w/2,16,6,w,4,10,'czerwien',.5)
    if i in (0,4,5):
        for j in (-1,1):
            a = dl*.48+j*15
            box(a,18,z,10,9,46,'tytan',.81,2)
            cyl(a,24,z+8,4,6,'stal',10,'Y')
            cyl(a,24,z+8,2,6,'nikiel',8,'Y')
    lokalnie(0,R,p)


def koncowka(s,k):
    grupa(KOL,'Dziób • głowica '+k,(2400,s*143,-21))
    # Maska osłania trzy oddzielne kanały. Sondy wystają tylko z dwóch.
    for j,(y,w) in enumerate(((84,33),(133,61),(189,48))):
        z = 71-.415*max(0,y-108)
        h = z+49
        box(2400,s*y,z-h/2-9,11,w,h,'ciemny',1.1,4)
        box(2406,s*y,z-h/2-9,6,w-5,h-6,'stal',.86,2)
        box(2409,s*y,z-h/2-9,5,w-10,h-11,'wnetrze',.67,3)
        box(2411,s*y,-21,6,w-11,49,'grafit',.62,2)
        for t in (-1,1):
            box(2405,s*(y+t*(w/2-3)),z-h/2-7,12,5,h+2,'pancerz',.45,1)
        if j==1:
            for t in (-1,1):
                for i in range(3):
                    box(2413,s*y,t*(22+i*5)-18,5,39,2.8,'tytan',.38)
            cyl(2416,s*y,-14,20,11,'stal',16,'X')
            cyl(2422,s*y,-14,16,6,'tytan',16,'X')
            cyl(2426,s*y,-14,13,5,'wnetrze',20,'X')
            cyl(2438,s*y,-14,8,25,'grafit',16,'X')
            cyl(2461,s*y,-14,3.6,37,'tytan',12,'X')
            for x1 in (2454,2468,2477):
                cyl(x1,s*y,-14,4.6,3,'nikiel',10,'X')
            cyl(2501,s*y,-14,1.2,46,'stal',10,'X')
            cyl(2524,s*y,-14,1.5,2,'led',8,'X')
        elif j==2:
            for t in (-1,1):
                cyl(2417,s*y,-24+t*11,9,11,'tytan',12,'X')
                cyl(2423,s*y,-24+t*11,6,4,'grafit',12,'X')
                cyl(2439,s*y,-24+t*11,2.6,35,'stal',12,'X')
                cyl(2455,s*y,-24+t*11,3.2,4,'tytan',12,'X')
        else:
            for i in range(6):
                box(2414,s*y,-34+i*9,8,19,4,'tytan',.5,1)
        for q in range(-1,2):
            box(2411,s*(y+q*5),z-19,4,3,3,'lod' if j==0 else 'bialy',.22)
    for x in (2245,2317,2371):
        a=85-(x-2170)*20/230
        box(x,s*a,-32,13,17,79,'tytan',1,3)
        for h in (-58,-2):
            box(x,s*(a-8),h,17,11,15,'grafit',.62,2)
    for z in (-48,-36,-22):
        belka((2204,s*78,z),(2393,s*61,z),3.7,'tytan' if z!=-36 else 'stal')


def zbuduj():
    for s,k in BURTY:
        linia = [(551,259.8,80)]+[(r[0],r[1],rant(r[0])) for r in WR]
        for i,((x,y,z0),(u,v,z1)) in enumerate(zip(linia,linia[1:])):
            odcinek(s,k,i,x,y,u,v,z0,z1,(3,3,6,2,2,2,3)[i])
        koncowka(s,k)
