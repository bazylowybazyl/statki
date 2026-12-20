"""Niszczyciel Marsa. Wręgi kadłuba, ukośne płyty barkowe i odnoga po każdej stronie szyn."""
from math import atan2
from mathutils import Vector
from stocznia import grupa, wyciagnij, prostokat
from pancernik.pancerz import zmniejsz, granica, warstwa, polka, BURTY

# X od rufy, półszerokość, załamanie dachu, pułap, głębokość dna, półszerokość koryta.
W = [(106,82,52,84,66,0), (256,86,57,98,72,0),
     (374,98,84,108,76,0), (504,101,84,108,78,0),
     (671,191,84,108,78,0), (781,191,84,108,78,0),
     (862,184,73,86,74,0), (1040,165,73,86,68,0),
     (1268,133,61,73,59,25), (1484,102,51,59,51,25), (1600,59,39,35,36,25)]
NACHYLENIE = .56
SZCZELINA = 1040
FAZA_PLYTY = .68


def profil(x):
    for a,b in zip(W,W[1:]):
        if a[0]-.01 <= x <= b[0]+.01:
            t = (x-a[0])/(b[0]-a[0])
            return tuple(p+t*(q-p) for p,q in zip(a[1:],b[1:]))
    raise ValueError(f'Poza obrysem, x={x}')


def dach(x,y):
    _,d,h,_,_ = profil(x)
    return h - NACHYLENIE * max(0,abs(y)-d)


def dno(x,y):
    w,d,h,b,_ = profil(x)
    return -b + (b-33)*max(0,abs(y)-d*.74)/(w-d*.74)


def bryla(x,v):
    # Za osłonami pozostaje miejsce na magistrale i grodzie.
    w,d,h,b,e = v
    w -= 14
    r = dach(x,w)-10
    return [(x,y,z) for y,z in [(-w,-25),(-d*.74,-b+6),(d*.74,-b+6),
            (w,-25),(w,r),(d,h-9),(-d,h-9),(-w,r)]]


def rdzen(i,p,q):
    grupa('01 • Konstrukcja',f'Wręga {i+1:02}')
    a,b = p[0],q[0]
    def przekroj(x,wr,s):
        w,d,h,k = wr[1:5]
        return [(x,s*y,z) for y,z in [(0,-k+6),(d*.74,-k+6),(w-14,-25),
               (w-14,dach(x,w-14)-9),(d,h-9),(25,h-9),(25,1),(0,1)]]
    if a>=SZCZELINA:
        for s,_ in BURTY:
            wyciagnij(przekroj(a-.32,p,s),przekroj(b,q,s),'wnetrze',1.14)
    else:
        wyciagnij(bryla(a if not i else a-.32,p[1:]),bryla(b,q[1:]),'wnetrze',1.14)


def okleina(pole,z,od,do,material,b=.56):
    # Wspólny ukośny pas owija grzbiet i spód statku.
    for a,v,m in ((0,1177,material),(1177,1246,'czerwien'),(1246,1263,material),
                  (1263,1278,'czerwien'),(1278,1800,material)):
        p = granica(granica(pole,lambda x,y:x+.49*abs(y)-a),
                    lambda x,y:v-x-.49*abs(y))
        if len(p)<3:
            continue
        if abs(sum(x*j-y*i for (x,y),(i,j) in zip(p,p[1:]+p[:1])))<.1:
            continue
        warstwa(p,z,od,do,m,b)


def panele(pole,z,indeks,spod=False):
    pole = zmniejsz(pole,.76)
    mat = ('szary','jasny','pancerz','szary','szary','pancerz','szary')[indeks%7]
    h = -1 if spod else 1
    okleina(pole,z,-5.7*h,0,mat,FAZA_PLYTY)
    # Pary zaczepów przy narożach oraz przerywane oznaczenia serwisowe.
    srodek = sum((Vector(pt) for pt in pole), Vector((0,0)))/len(pole)
    for i,(p,q) in enumerate(zip(pole,pole[1:]+pole[:1])):
        u = Vector(q)-Vector(p)
        if u.length<48 or (indeks+i)%4==2:
            continue
        v = Vector((-u.y,u.x)).normalized()
        if v.dot(srodek-Vector(p)) < 0:
            v.negate()
        alfa = atan2(u.y,u.x)
        for t in (Vector(p)+7*u.normalized(),Vector(q)-7*u.normalized()):
            a,b = t+v*3.4
            warstwa(prostokat(a,b,3.8,2.1,0,alfa),z,-3*h,.36*h,'stal',.08)
            warstwa(prostokat(a,b,1.8,1.1,0,alfa),z,.17*h,.69*h,'nikiel',.04)
        if u.length>89 and i==1:
            for j in range(3):
                x,y = Vector(p)+u*.48+u.normalized()*4.7*j+v*3.54
                warstwa(prostokat(x,y,3.4,1.62,0,alfa),z,-.6*h,.21*h,'tytan',.04)


def pas(i,s,k,p,q,spod):
    z = dno if spod else dach
    a,b = p[0],q[0]
    grupa('06 • Dno' if spod else '02 • Poszycie',
          ('Kil ' if spod else 'Pokład ')+f'{k}{i+1:02}')
    def punkt(x,t):
        w,d = profil(x)[:2]
        if spod:
            d *= .74
        e = 25 if a>=SZCZELINA and not spod else 0
        y = e+(d-e)*t if t<=1 else d+(w-d)*(t-1)
        return x,s*y
    def obrys(u,v,m,n):
        return [punkt(a+u*(b-a),m),punkt(a+v*(b-a),m),
                punkt(a+v*(b-a),n),punkt(a+u*(b-a),n)]
    for j in (0,1):
        # Ciągły podkład widoczny w spoinach.
        plan = obrys(0,1,j,j+1)
        warstwa(plan,z,12 if spod else -13,4.6 if spod else -4.7,'grafit',.55)
        n = 1 if b-a<135 else 2
        if i==3 and j==1 and not spod:
            # Skośny bark poszerza się przy podstawach dział obrony.
            panele([punkt(a,1),punkt(b,1),punkt(b,1.35),punkt(a,2)],z,i,spod)
            panele([punkt(a+2,1.988),punkt(b,1.35),punkt(b,2)],z,i+2,spod)
        elif i==6 and j==1 and not spod:
            panele(obrys(0,.255,1,2),z,i,spod)
            panele(obrys(.255,1,1,2),z,i+1,spod)
        else:
            if spod and i==3 and j==1:
                n=4
            for t in range(n):
                panele(obrys(t/n,(t+1)/n,j,j+1),z,i*3+t+j,spod)
    if not spod:
        # Nakładki kończą się przed krawędzią poszycia. Na samym dziobie zostaje klamra.
        if i in (0,4,8):
            c = 1.08 if i!=4 else 1.78
            polka(obrys(.09,.86,c,c+(.14 if i==4 else .18)),z,'pancerz',1.85)
        if i==6:
            polka([punkt(a+10,1.11),punkt(b-17,1.11),punkt(b-48,1.47),
                   punkt(a+67,1.47),punkt(a+10,1.79)],z,'szary',2.24)
        if i in (5,8,9):
            c = .15 if i==9 else .07
            polka(obrys(c,.85 if i==9 else .44,.12,.87),z,'pancerz',1.77)
    elif i in (3,4,6,8):
        plan = obrys(.12,.43 if i>=6 else .87,1.25,1.77)
        warstwa(plan,z,.35,-1.7,'stal',.19)
        warstwa(zmniejsz(plan,2),z,-1.4,-3.3,'pancerz',.36)


def zbuduj():
    for i,(p,q) in enumerate(zip(W,W[1:])):
        rdzen(i,p,q)
        for s,k in BURTY:
            pas(i,s,k,p,q,False)
            pas(i,s,k,p,q,True)
