"""Kadłuby maszyn Marsa. Oś X od wylotów silników do nosa. Jedna działka to 4 cm."""
from mathutils import Vector
from stocznia import (belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta,
                      prostokat, szczelina, wyciagnij)

BURTY = ((-1,'P'),(1,'L'))
KADLUB = '01 • Kadłub'
KABINA = '02 • Załoga'
# X, półszerokość, wysokość krawędzi barku, półszerokość dachu, dach, stępka.
F21 = (
    (84,90,20,65,41,-38), (119,96,23,69,46,-42),
    (190,97,23,64,46,-42), (252,94,20,56,46,-42),
    (301,84,16,43,41,-39), (358,64,10,33,32,-35),
    (428,50,5,26,23,-30), (476,38,3,18,17,-24),
    (503,33,2,15,14,-21), (510,32,1,14,13,-20),
    (515,31,1,13,12,-20), (584,10,-1,5,4,-10),
    (600,6,-2,4,0,-8),
)
B06 = (
    (98,127,45,75,71,-29),(164,150,55,94,90,-29),
    (252,157,58,98,97,-29),(355,157,58,98,97,-29),
    (429,157,58,96,100,-29),(510,157,58,96,100,-29),
    (618,157,58,96,100,-29),(690,148,52,93,91,-29),
    (778,121,40,78,79,-29),(851,101,32,69,69,-29),
    (936,87,20,61,51,-29),(983,76,15,56,39,-29),
    (996,73,14,54,36,-29),(1004,72,13,53,34,-29),
    (1042,61,9,47,24,-29),
)


def _profil(r):
    x,w,h,t,z,b = r
    p = [(t,z),(w,h),(w,max(b+4,min(-5,h-3))),(w*.71,b)]
    return [Vector((x,y,u)) for y,u in p]+[Vector((x,-y,u)) for y,u in reversed(p)]


def _bryla(profile,kolor,faza):
    n = len(profile[0])
    vs = [tuple(p) for r in profile for p in r]
    fs = [tuple(range(n-1,-1,-1)),tuple(range(len(vs)-n,len(vs)))]
    for i in range(0,len(vs)-n,n):
        for j in range(n):
            a,b = i+j,i+(j+1)%n
            fs.append((a,b,b+n,a+n))
    bryla(vs,fs,kolor,faza)


def poszycie(wregi, pas):
    grupa(KADLUB,'Rdzeń kadłuba')
    profile = [_profil(r) for r in wregi]
    _bryla(profile,'grafit',1.22)
    for i,(l,p) in enumerate(zip(profile,profile[1:])):
        grupa(KADLUB,f'Pancerz {i+1:02}')
        dx = p[0].x-l[0].x
        c = min(.11,.56/dx)
        for j in (7,0,1,2,3,4,5,6):
            if j==3 and wregi is B06:
                continue
            k = (j+1)%8
            podzial = {7:0,0:1,6:1,1:2,5:2,2:3,4:3,3:4}[j]
            # Każda płyta styka się z wręgą. Fazę ma również brzeg dolny.
            a,b,d,e = l[j],l[k],p[j],p[k]
            m = (a-b).length
            t = min(.12,.48/min(m,(d-e).length))
            zewn = (d-a).cross(b-a).normalized()
            if zewn.dot(Vector((0,a.y+b.y,a.z+b.z)))<0:
                zewn.negate()
            if j==7:
                zewn = Vector((0,0,1))
            if j==3:
                zewn = Vector((0,0,-1))
            wys = 1.35 if podzial==1 else 0
            kolor = ('szary','pancerz','wnetrze','pancerz','ciemny')[podzial]
            if j==7 and i in (0,2,6,9):
                kolor = 'jasny'
            if podzial==1 and i%3!=0:
                kolor = 'szary'
            if i in pas and podzial!=2:
                kolor = 'czerwien'
            def punkt(x,y):
                return a.lerp(d,x).lerp(b.lerp(e,x),y)
            def plytka(x0,x1,y0,y1,mat,h=0):
                punkty = [punkt(x0,y0),punkt(x1,y0),punkt(x1,y1),punkt(x0,y1)]
                wyciagnij([tuple(v-zewn*3) for v in punkty],
                          [tuple(v+zewn*(1.6+wys+h)) for v in punkty],mat,.51)
            plytka(c,1-c,t,1-t,kolor)
            if dx<30 or i in pas:
                continue
            if podzial==1 and i%3==1 and i>0:
                plytka(.12,.8,.11,.84,'tytan',.77)
                plytka(.145,.78,.15,.8,'pancerz',1.53)
                for f in (.23,.66):
                    plytka(f,f+.06,.57,.72,'nikiel',1.97)
            if podzial==2:
                plytka(.06,.91,.35,.72,'tytan',.98)
                plytka(.09,.89,.45,.61,'szew',1.39)
                if i%3==1:
                    for f in (.18,.33,.48):
                        plytka(f,f+.111,.46,.59,'led',1.59)
            if podzial==3 and i%2==1:
                plytka(.1,.71,.18,.81,'grafit',.7)
                for f in (.2,.29,.38,.47,.56):
                    plytka(f,f+.052,.23,.74,'tytan',1.55)


def oszklenie(wregi, poprzeczki, szer):
    """Łamana osłona z ciągłą ramą boczną i wzmocnieniami szyb."""
    grupa(KABINA,'Kabina • owiewka')
    profile = []
    for x,w,d,h,y,r in wregi:
        p = [(w,d),(w*.93,h),(y,r)]
        profile.append([Vector((x,j,z)) for j,z in p]+[Vector((x,-j,z)) for j,z in reversed(p)])
    _bryla(profile,'szklo',.82)
    grupa(KABINA,'Kabina • okucie')
    for s,k in BURTY:
        for i,(a,b) in enumerate(zip(wregi,wregi[1:])):
            def prog(r):
                x,w,d,h,y,z = r
                return [(x,s*(w+u*szer),d+v*szer) for u,v in
                        ((-3.7,-5),(1,-5),(1,0),(.35,1.08),(-.83,1.08))]
            wyciagnij(prog(a),prog(b),'tytan' if i in (1,3) else 'stal',.34)
            belka((a[0],s*a[1],a[2]+szer),(b[0],s*b[1],b[2]+szer),
                  szer*.48,'nikiel',7)
            if i in (1,2):
                v1 = Vector((a[0],s*(a[1]+szer),a[2]-.82*szer))
                v2 = Vector((b[0],s*(b[1]+szer),b[2]-.82*szer))
                belka(v1.lerp(v2,.11),v1.lerp(v2,.78),szer*.31,'led',6)
    for i in poprzeczki:
        p = profile[i]
        for j in range(5):
            belka(p[j],p[j+1],szer,'grafit',8)
            belka(p[j]+Vector((0,0,szer*.7)),p[j+1]+Vector((0,0,szer*.7)),szer*.45,'tytan',7)


def sygnatura(tekst,x,y,z,skala):
    """Szablon oznaczeń na poziomych płytach, czytelny z prawej burty."""
    znaki = {
        'F': [[(0,0),(0,10),(6,10)],[(0,5),(5,5)]],
        'B': [[(0,0),(0,10),(5,10),(6,9),(6,6),(5,5),(0,5)],[(5,5),(6,4),(6,1),(5,0),(0,0)]],
        '-': [[(1,5),(5,5)]],
        '2': [[(0,9),(1,10),(5,10),(6,9),(6,6),(0,2),(0,0),(6,0)]],
        '1': [[(1,8),(3,10),(3,0)],[(1,0),(5,0)]],
        '0': [[(1,0),(0,1),(0,9),(1,10),(5,10),(6,9),(6,1),(5,0),(1,0)]],
        '6': [[(6,10),(1,10),(0,9),(0,1),(1,0),(5,0),(6,1),(6,4),(5,5),(0,5)]]
    }
    for i,ch in enumerate(tekst):
        def p(a,b):
            return (x+((i-1.5)*9+a-3)*skala,y+(b-5)*skala,z-.26*skala)
        for sciezka in znaki[ch]:
            for a,b in zip(sciezka,sciezka[1:]):
                szczelina(p(*a),p(*b),1.34*skala,'grafit')
