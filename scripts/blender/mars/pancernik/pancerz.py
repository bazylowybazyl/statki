"""Pancernik Marsa. Pochyłe pokrywy i ich podział w rzucie na płaszczyznę XY."""
from math import atan2
from mathutils import Vector
from stocznia import grupa, sekcje, prostokat, wyciagnij, szczelina

BURTY = ((-1,'P'),(1,'L'))
KAD = '01 • Kadłub'
POK = '02 • Pancerz'
SPOD = '07 • Stępka'
# X, szerokość połówki, krawędź płaskiego pasa, wysokość, połowa rowu
WR = [(810,265,186,109,115), (1015,416,194,116,115), (1620,416,194,116,115),
      (1810,361,170,107,96), (2020,310,149,98,93), (2170,270,127,89,85),
      (2400,219,108,71,65)]
S = .415


def przekroj(x):
    for a,b in zip(WR, WR[1:]):
        if a[0]-.0001<=x<=b[0]+.0001:
            t = (x-a[0])/(b[0]-a[0])
            return tuple(p+t*(q-p) for p,q in zip(a[1:],b[1:]))
    raise ValueError(f'Poza burtą: {x}')


def dach(x,y):
    w,d,h,e = przekroj(x)
    return h - S*max(0,abs(y)-d)


def rant(x):
    return dach(x,przekroj(x)[0])


def warstwa(xy, z, od, do, mat, b=.6):
    wyciagnij([(x,y,z(x,y)+od) for x,y in xy],[(x,y,z(x,y)+do) for x,y in xy],mat,b)


def polka(xy,z,mat='szary',wys=2.2,b=.46):
    warstwa(xy,z,-.75,.46,'szew',.12)
    warstwa(zmniejsz(xy,1.15),z,.25,wys,mat,b)


def zmniejsz(xy,odsun):
    # Przecięcie dwóch linii równoległych do brzegów płyty.
    znak = 1 if sum(x*v-y*u for (x,y),(u,v) in zip(xy,xy[1:]+xy[:1]))>0 else -1
    wynik = []
    for i,pt in enumerate(xy):
        p = Vector(pt)
        a,b = [(Vector(q)-p).normalized() for q in (xy[i-1],xy[(i+1)%len(xy)])]
        n = b-a
        v = Vector((-n.y,n.x)) * (znak*odsun/max(.1,1-a.dot(b)))
        wynik.append(tuple(p+v))
    return wynik


def lokalnie(poczatek,macierz,punkt):
    for j in range(poczatek,len(sekcje[-1][-1])):
        vs,fs,m,b = sekcje[-1][-1][j]
        sekcje[-1][-1][j] = ([tuple(macierz@Vector(v)+punkt) for v in vs],fs,m,b)


def granica(poly, f):
    """Przytnij płytę do dodatniej półpłaszczyzny."""
    wynik = []
    for a,b in zip(poly,poly[1:]+poly[:1]):
        fa,fb = f(*a),f(*b)
        if fa>=0:
            wynik.append(a)
        if (fa<0<fb or fb<0<fa) and min(abs(fa),abs(fb))>.00001:
            wynik.append(tuple(p+(q-p)*fa/(fa-fb) for p,q in zip(a,b)))
    return wynik


def blacha(xy,mat,nd,kolor=True):
    # Pas przecina płyty na obu pochylniach. Fuga pozostaje w kolorze podkładu.
    pole = zmniejsz(xy,1.04)
    def kreska(x,y):
        return x+.285*abs(y)
    przedzialy = [(0,1794,mat),(1794,1857,'czerwien'),(1857,1872,mat),
                  (1872,1886,'czerwien'),(1886,3000,mat)] if kolor else [(0,3000,mat)]
    for a,b,m in przedzialy:
        plytka = granica(granica(pole,lambda x,y:kreska(x,y)-a),lambda x,y:b-kreska(x,y))
        if len(plytka)>2:
            warstwa(plytka,dach,-5.7,0,m,.74)
    for i,(p,q) in enumerate(zip(pole,pole[1:]+pole[:1])):
        d = Vector(q)-Vector(p)
        if d.length<60 or (i+nd)%3==0:
            continue
        a = d.normalized()
        v = Vector((-a.y,a.x))
        if v.dot(sum((Vector(k) for k in pole),Vector((0,0)))/len(pole)-Vector(p))<0:
            v.negate()
        for u in (Vector(p)+a*8,Vector(q)-a*8):
            x,y = u+v*4.5
            ang = atan2(a.y,a.x)
            warstwa(prostokat(x,y,3.8,2.7,.32,ang),dach,-.6,.33,'tytan',.08)
            warstwa(prostokat(x,y,1.9,1.25,0,ang),dach,.2,.6,'stal',.06)


def okrycie(s,k):
    grupa(POK,'Nadburcie • '+k)
    for i,(p,q) in enumerate(zip(WR,WR[1:])):
        x,w,d,h,e = p
        u,v,g,j,f = q
        # Wewnętrzny pion rowu, klin od barku do listwy i pas krawędziowy.
        for a,b,c,l in [(e,d,f,g),(d,w,g,v)]:
            xy = [(x,s*a),(u,s*c),(u,s*l),(x,s*b)]
            wyciagnij([(t,y,-71) for t,y in xy],[(t,y,dach(t,y)-9) for t,y in xy],'wnetrze',1.25)
            warstwa(xy,dach,-17,-4,'grafit',1.35)
        # Nakładające się styki w pasach. Linie idą po połaci zamiast po obwiedni.
        for r,(a,b,c,l) in enumerate(((e,d,f,g),(d,d+20,g,g+20),
                                      (d+20,w-13,g+20,v-13),(w-13,w,v-13,v))):
            def pas(t):
                return x+t*(u-x),a+t*(c-a),b+t*(l-b)
            linie = [0,1]
            if i==1:
                linie = [[0,.245,.512,.814,1],[0,.32,.71,1],
                         [0,.148,.41,.69,.955,1],[0,.24,.63,1]][r]
            elif i in (0,2,3,5) and r in (0,2):
                linie = [0,.42 if r==0 else .60,1]
            for nr,(t0,t1) in enumerate(zip(linie,linie[1:])):
                x0,a0,b0 = pas(t0)
                x1,a1,b1 = pas(t1)
                o = (13 if (nr+i)%2 else -7) if r==2 else 0
                x2=x0+(o if t0 else 0)
                x3=x1+((-7 if o==13 else 13) if t1!=1 else 0)
                if i!=1:
                    x2,x3 = x0,x1
                pal = ('szary','jasny','szary','pancerz','szary','szary')
                mat = pal[(nr+2*i+3*r)%len(pal)] if r!=1 else 'jasny'
                blacha([(x0,s*a0),(x1,s*a1),(x3,s*b1),(x2,s*b0)],mat,nr+i+r)
        # Wąska osłona szwu od strony rowu i ciemna krawędź od burty.
        for a,c,off in [(e,f,6),(w,v,-6)]:
            paski = [(x,s*a),(u,s*c),(u,s*(c+off)),(x,s*(a+off))]
            warstwa(paski,dach,-23,-10,'tytan',.72)
    for x,dx,m in [(1124,125,'pancerz'),(1339,132,'szary'),(1503,119,'szary'),
                   (1679,86,'pancerz'),(1939,122,'szary'),(2091,100,'jasny'),(2252,89,'pancerz')]:
        w,d,h,e = przekroj(x)
        polka(prostokat(x,s*(d+e)/2,dx,(d-e)*.72,7),dach,m,3.1)
        if x in (1339,1939,2252):
            warstwa(prostokat(x-18,s*(d+e)/2,30,4,1),dach,3,4,'stal',.14)
    # Nieregularne techniczne wstawki na dużych płytach bocznych.
    for x,y,dx,dy,m,c in [(1073,261,87,68,'ciemny',6),(1190,261,70,69,'pancerz',11),
                  (1330,257,103,39,'pancerz',3),(1463,242,108,16,'tytan',3),
                  (1606,355,61,32,'grafit',5),(1980,194,59,48,'pancerz',6),
                  (2110,174,79,49,'szary',5),(2309,164,101,65,'pancerz',3)]:
        polka(prostokat(x,y*s,dx,dy,c),dach,m,2.9)
        if x in (1190,1980):
            warstwa(prostokat(x,y*s,dx-8,dy-8,c*.84),dach,2.2,5.6,'szary',.66)
            for t in (-1,1):
                warstwa(prostokat(x+dx*.38*t,y*s,6,14,1),dach,5.4,6.45,'tytan',.15)
        elif x in (1330,1463,1606):
            warstwa(prostokat(x,y*s,dx-10,7,1),dach,2.6,3.8,'wnetrze',.22)
            warstwa(prostokat(x-5,y*s,dx-26,3,.6),dach,3.5,4.2,'tytan',.12)
    for x,y,n in ((1582,254,5),(1865,223,6),(2214,169,5),(2300,158,4)):
        h = 3 if x==2300 else 0
        warstwa(prostokat(x,y*s,33,18,1.4),dach,h-.8,h+1.4,'grafit',.31)
        for j in range(n):
            warstwa(prostokat(x+(j-(n-1)/2)*28/n,y*s,13/n,15),dach,h+1.1,h+2.55,'tytan',.26)
    for x,y,m in [(1038,398,'bialy'),(1594,216,'led'),(2311,96,'bialy'),(2379,203,'lod')]:
        warstwa(prostokat(x,y*s,19,6,1),dach,-1,1.4,'grafit',.34)
        for j in (-1,0,1):
            warstwa(prostokat(x+j*4.6,y*s,3.4,2),dach,1.25,2.3,m,.12)
    # Wcięta strzała zaznacza przejście od prostego barku ku wąskiej końcówce.
    def szew(*punkty):
        for a,b in zip(punkty,punkty[1:]):
            szczelina((a[0],s*a[1],dach(*a)),(b[0],s*b[1],dach(*b)),1.28,'stal')
    szew((1463,264),(1594,264),(1620,291),(1675,348),(1675,377))
    szew((1145,217),(1145,273),(1087,273),(1063,293),(1063,332),(1019,332))
    szew((1246,239),(1246,316),(1225,337),(1225,401))
    szew((1252,302),(1376,302),(1405,273),(1451,273))
    szew((1415,340),(1415,396))
    szew((1824,213),(1912,213),(1912,278),(1944,295),(1944,313))
    szew((2022,240),(2154,240),(2154,198),(2168,185))
    szew((2173,185),(2214,185),(2214,229))
    szew((2270,133),(2270,223),(2329,223),(2329,207))
    for x,y,dx,dy,m in [(989,287,52,29,'pancerz'),(1098,234,43,9,'tytan'),
            (1287,286,52,12,'ciemny'),(1457,367,32,55,'pancerz'),
            (1552,228,39,14,'pancerz'),(1580,310,47,14,'szary'),
            (1881,262,103,63,'pancerz'),(2026,232,41,20,'szary'),
            (2075,266,48,13,'tytan'),(2184,216,58,32,'pancerz'),
            (2241,198,26,31,'tytan'),(2372,151,28,44,'szary')]:
        polka(prostokat(x,s*y,dx,dy,2.4),dach,m,1.35,.24)
        for t in (1,-1):
            warstwa(prostokat(x+dx*.33*t,s*(y-dy*.31),3.1,2),dach,1.15,1.68,'stal',.1)
        if dy>28:
            warstwa(prostokat(x-3,s*(y+dy*.19),dx*.45,3.8,.72),dach,1.2,1.83,'tytan',.13)
    # Światła podejścia na końcach obu ostróg.
    for x,y,m in [(2362,196,'bialy'),(2326,121,'tytan')]:
        warstwa(prostokat(x,s*y,14,10,3),dach,-.76,1.85,'stal',.55)
        warstwa(prostokat(x,s*y,6,5,1.5),dach,1.55,3.1,m,.36)
