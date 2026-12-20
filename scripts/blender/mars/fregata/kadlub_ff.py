"""Fregata Marsa. Wspólny profil płyt, wręg, gniazd uzbrojenia i galerii."""
from math import atan2
from mathutils import Vector
from stocznia import grupa, wyciagnij, prostokat
from pancernik.pancerz import zmniejsz, granica, warstwa, polka, BURTY

# X, półszerokość, krawędź płaskiego grzbietu, jego Z i głębokość stępki.
W = [(118,64,44,84,66), (216,67,48,102,72), (338,90,71,111,76),
     (443,154,71,111,82), (545,154,71,111,82), (630,147,71,111,82),
     (683,136,68,88,77), (834,115,68,88,71), (933,104,51,73,58),
     (1082,90,40,65,56), (1189,47,26,34,32)]
FAZA = .81


def profil(x):
    for p,q in zip(W,W[1:]):
        if p[0]-.01 <= x <= q[0]+.01:
            t = (x-p[0])/(q[0]-p[0])
            return tuple(u+t*(v-u) for u,v in zip(p[1:],q[1:]))
    raise ValueError(f'Poza obrysem fregaty, x={x}')


def dach(x,y):
    _,d,h,_ = profil(x)
    return h-.735*max(0,abs(y)-d)


def dno(x,y):
    _,d,_,b = profil(x)
    return -b+.48*max(0,abs(y)-d*.74)


def przekroj(i,luz=0):
    x,w,d,h,b = W[i]
    w -= luz
    bok = [(d*.74,-b+luz), (w,dno(x,w)+luz), (w,dach(x,w)-luz), (d,h-luz)]
    return [(x,y,z) for y,z in bok]+[(x,-y,z) for y,z in reversed(bok)]


def lakier(xy,z,h,mat,skos=.41,poczatek=968,gruby=50,przerwa=10,cienki=10):
    # Szeroki pas i równoległa kreska ze wspólnym początkiem na obu skosach.
    p = poczatek
    kresy = [0,p,p+gruby,p+gruby+przerwa,p+gruby+przerwa+cienki,2000]
    for j,(a,b) in enumerate(zip(kresy,kresy[1:])):
        cz = granica(granica(xy,lambda x,y:x+skos*abs(y)-a),lambda x,y:b-x-skos*abs(y))
        if len(cz)<3 or abs(sum(x*v-y*u for (x,y),(u,v) in zip(cz,cz[1:]+cz[:1])))<.1:
            continue
        warstwa(cz,z,-6*h,0,'czerwien' if j%2 else mat,FAZA)


def zaczepy(pole,z,h,i):
    sr = sum(map(Vector,pole),Vector((0,0)))/len(pole)
    for j,(p,q) in enumerate(zip(pole,pole[1:]+pole[:1])):
        u = Vector(q)-Vector(p)
        if u.length<41 or (i+j)%3==1:
            continue
        kat = atan2(u.y,u.x)
        v = Vector((-u.y,u.x)).normalized()
        if v.dot(sr-Vector(p)) < 0:
            v.negate()
        for pt in (Vector(p)+7*u.normalized(),Vector(q)-7*u.normalized()):
            a,b = pt+v*3.6
            warstwa(prostokat(a,b,4,2.4,0,kat),z,-1.7*h,.49*h,'stal',.12)
            warstwa(prostokat(a,b,2.4,1.3,0,kat),z,.27*h,.81*h,'tytan',.08)
        if u.length>60 and (i+2*j)%5==0:
            a,b = Vector(p)+u*.44+v*3.2
            warstwa(prostokat(a,b,14,2.6,.38,kat),z,-1*h,.55*h,'tytan',.15)


def pancerz(s,k,i,h):
    z = dach if h>0 else dno
    grupa('02 • Pancerz',f'Płyty {k} • '+('grzbiet' if h>0 else 'dno')+f' {i+1:02}')
    a,b = W[i][0],W[i+1][0]

    def punkt(t,f):
        x = a+(b-a)*t
        w,d,_,_ = profil(x)
        if h<0:
            d *= .74
        return (x,s*(min(1,f)*d+max(0,f-1)*(w-d)))

    def pole(u,v,j,l):
        return [punkt(u,j),punkt(v,j),punkt(v,l),punkt(u,l)]

    for j in (0,1):
        warstwa(pole(0,1,j,j+1),z,-14*h,-5.1*h,'grafit',.45)
        if j==1 and i in (3,4,6,9):
            od,do = ((.77,.42) if i in (4,9) else (.29,.52))
            podzial = [[punkt(0,1),punkt(od,1),punkt(do,2),punkt(0,2)],
                       [punkt(od,1),punkt(1,1),punkt(1,2),punkt(do,2)]]
        elif j==0 and i in (1,6,8):
            podzial = [pole(0,.58,0,1),pole(.58,1,0,1)]
        else:
            podzial = [pole(0,1,j,j+1)]
        for t,xy in enumerate(podzial):
            mat = ('szary','jasny','szary','pancerz','szary','szary')[(2*i+j+3*t)%6]
            plyta = zmniejsz(xy,.84)
            lakier(plyta,z,h,mat)
            zaczepy(plyta,z,h,i+t+j)
    if h>0 and i in (2,3,7):
        polka(pole(.11,.88,1.14,1.43),z,'pancerz',2.55)
    if h<0 and i in (2,4,5,6):
        cz = pole(.1,.88,1.22,1.79)
        warstwa(cz,z,.5,-2,'stal',.47)
        warstwa(zmniejsz(cz,2),z,-1.7,-3.6,'pancerz',.56)


def zbuduj():
    for i in range(len(W)-1):
        grupa('01 • Kadłub',f'Wręga {i+1:02}')
        poczatek = [(x-(.42 if i else 0),y,z) for x,y,z in przekroj(i,10)]
        wyciagnij(poczatek,przekroj(i+1,10),'wnetrze',.76)
        for s,k in BURTY:
            pancerz(s,k,i,1)
            pancerz(s,k,i,-1)
