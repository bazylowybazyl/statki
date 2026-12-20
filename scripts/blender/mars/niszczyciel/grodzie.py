"""Pas między górnymi i dolnymi płytami, pionowe wręgi, świetliki i numer boczny."""
from mathutils import Matrix, Vector
from stocznia import grupa, box, cyl, wyciagnij
from kadlub_dd import BURTY, W, dach, warstwa
from pancernik.pancerz import lokalnie

DZIAL = '07 • Galerie burtowe'


def lampy(x,y,z,n,m='okno'):
    box(x,y,z,n*5+4,3.8,5.9,'szew',.42,1.3)
    for i in range(n):
        box(x+5*(i-(n-1)/2),y+1.6,z,3.1,2.1,2.05,m,.16,.28)


def kaseta(x,w,typ):
    box(x,-11,-4,w,10,42,'grafit',.73,2)
    box(x,-6,-4,w-6,5.3,36,'stal',.66,1)
    box(x,-3,-4,w-10,4,31,'wnetrze',.37,1)
    if typ==0:
        for i in (-1,1):
            cyl(x,0,-4+i*8,3.21,w-6,'tytan',10,'X')
            for d in (-1,1):
                cyl(x+d*w*.31,0,-4+i*8,4.35,4,'stal',12,'X')
        cyl(x,0,-4,1.5,w-7,'rdza',10,'X')
        box(x-w*.18,2,-4,7,5,34,'ciemny',.53,1.2)
    elif typ==1:
        box(x,-.5,-4,w-15,4,28,'ciemny',.42,1)
        for t in (1,-1):
            box(x,2,-4+t*13,w-19,4,2,'tytan',.35)
            box(x+t*(w*.5-10),1,-4,3.6,6,30,'pancerz',.53)
        lampy(x-4,2,2,int(w/10))
        lampy(x+2,2,-9,int(w/9))
    elif typ==2:
        box(x,0,-4,w-12,7,26,'pancerz',.78,1.83)
        box(x,3,-4,w-18,4,20,'tytan',.43,1.3)
        box(x,5,-4,w-22,3,16,'ciemny',.31,1.3)
        box(x,6,-1,(w-22)*.6,2,3,'grafit',.25)
        lampy(x+.22*w,4,-14,3,'led')
    else:
        for j in range(4):
            box(x,.2,-15+7*j,w-11,7,3.6,'tytan' if j%2 else 'ciemny',.54,1)
        for t in (-1,1):
            box(x+t*w*.28,4,-4,4,4,31,'stal',.62)
        lampy(x,3,10,3,'led' if typ==4 else 'okno')


def burta(s,k,i,p,q):
    a,w,d,h = p[:4]
    b,v = q[:2]
    dl = b-a
    grupa(DZIAL,f'Burta {k} • {i+1}')
    # Lokalny układ kaset powtarza załamania obrysu.
    poczatek = Vector((a,s*w,0))
    macierz = Matrix(((1,0,0), (s*(v-w)/dl,s,0), (0,0,1)))
    r0,r1 = dach(a,w),dach(b,v)
    def pas(x0,x1,y0,y1,z0,z1,t,m,f):
        g = [(x0,y0,z0),(x1,y0,z1),(x1,y1,z1),(x0,y1,z0)]
        wyciagnij([(x,y,z-t) for x,y,z in g],g,m,f)
    pas(0,dl,-18,-3,19,19,51,'wnetrze',.5)
    pas(.4,dl-.4,-16,.1,-23,-23,10,'ciemny',.65)
    pas(1,dl-1,-9,1,-29,-29,3.7,'tytan',.38)
    pas(.3,dl-.3,-17,0,r0-3,r1-3,10,'tytan',.61)
    dol = [(0,-16,14),(dl,-16,14),(dl,-1,14),(0,-1,14)]
    gora = [(0,-16,r0-5),(dl,-16,r1-5),(dl,-1,r1-5),(0,-1,r0-5)]
    wyciagnij(dol,gora,'pancerz' if i in (0,1,3,6,9) else 'ciemny',.74)
    pas(1,dl-1,-8,2,18,18,4,'stal',.38)
    if i<4:
        n = 2 if i!=3 else 3
        for j in range(n):
            x0,x1=dl*j/n+3,dl*(j+1)/n-3
            def rzedna(u): return r0+(r1-r0)*u/dl
            for y,m,roznica in ((0,'stal',0),(1.6,'szary',1.8)):
                u,t=x0+roznica,x1-roznica
                z=23+roznica
                d=[(u,y-2.7,z),(t,y-2.7,z),(t,y,z),(u,y,z)]
                wyciagnij(d,[(x,l,rzedna(x)-15-roznica) for x,l,_ in d],m,.39)
            box(x0+10,1.4,28,8,2,2,'czerwien',.18)
    rodzaje = ((3,2),(0,3),(3,3),(0,3,1),(4,),(0,),(1,1,3),(2,0,0),(0,3,2),(4,))[i]
    for j,typ in enumerate(rodzaje):
        od,do = j*dl/len(rodzaje),(j+1)*dl/len(rodzaje)
        kaseta((od+do)/2,do-od-10,typ)
        box(od+1,-3,-4,8,17,45,'stal',.68,1)
        box(od+1,4,-4,5,6,32,'tytan',.44,1)
        for t in (-1,1):
            box(od+1,0,-4+t*21,11,9,10,'pancerz',.74,2)
    if i in (4,6,8):
        box(8,0,-3,15,12,65,'grafit',.87,2)
        box(9,5,-3,12,8,62,'pancerz',.82,1)
        box(9,8,-3,8,4,39,'ciemny',.57)
        lampy(10,9,6,1,'led')
    lokalnie(0,macierz,poczatek)


def numer(s,k):
    # Malowanie M–07 wycięte w geometrii skosu. Kierunek czytania od każdej burty.
    grupa(DZIAL,'Numer burtowy • '+k)
    def kreska(pts,mat='grafit'):
        warstwa([(971-s*x,s*(142-y)) for x,y in pts],dach,-.66,.31,mat,.035)
    kreska([(-43,-9),(-43,10),(-39,10),(-34,1),(-29,10),(-25,10),(-25,-9),
            (-29,-9),(-29,3),(-33,-4),(-35,-4),(-39,3),(-39,-9)])
    kreska([(-20,-2),(-20,1),(-10,1),(-10,-2)])
    for c in (-4,6):
        kreska([(c,-7),(c,8),(c+3.3,8),(c+3.3,-7)])
    for a,b in ((-9,-5.7),(6.7,10)):
        kreska([(-2,a),(-2,b),(7,b),(7,a)])
    kreska([(14,10),(28,10),(28,6),(21,-9),(17,-9),(24,6),(14,6)])
    for i in range(2):
        a=32+6*i
        kreska([(a,-9),(a+3,-9),(a+8,10),(a+5,10)],'czerwien')


def zbuduj():
    for s,k in BURTY:
        for i,(p,q) in enumerate(zip(W,W[1:])):
            burta(s,k,i,p,q)
        numer(s,k)
