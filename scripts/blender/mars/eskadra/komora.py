"""Bombowiec Marsa. Wnęka pod kadłubem, dzielony pancerz i sześć atrap."""

from math import cos, radians, sin, tau

from pancernik.pancerz import granica, zmniejsz
from stocznia import box, bryla, cyl, grupa, prostokat, wyciagnij


DZIAL = '06 • Komora bombowa'
BURTY = ((-1, 'P'), (1, 'L'))
OTWARCIE = {'Klapa '+k: s*radians(89) for s,k in BURTY}
STANOWISKA = (335, 471, 607)
ZAWIASY = (301, 464, 642)
OS_Y, OS_Z = 88, -107.5


def _wneka():
    grupa(DZIAL, 'Komora • podsufitka i gródź', (471,0,-29))
    box(471,0,-29,438,200,10,'wnetrze',1.25,4)
    # Ciemne pola pomiędzy poprzecznicami i ciepłe listwy wzdłuż osi.
    for x in STANOWISKA:
        for s,k in BURTY:
            box(x,44*s,-34.5,128,73,4,'stal',.66,9)
            box(x,44*s,-36,116,61,3.8,'wnetrze',.52,6)
            box(x,44*s,-41,91,16,12,'grafit',.87,3)
            for dx in (-27,23):
                box(x+dx,44*s,-44.5,15,37,8,'tytan',.74,4)
                box(x+dx,44*s,-47,11,26,6,'ciemny',.45,2)
        box(x,0,-42,118,16,18,'grafit',.89,3)
        box(x,0,-51,102,12,4,'stal',.39,2)
        box(x,0,-53.1,88,7,2.4,'szew',.23,1)
        for j in (-1,0,1):
            box(x+28*j,0,-54.4,24,3.9,1.3,'bialy',.21,.58)
        for dx in (-50,50):
            box(x+dx,0,-53.3,4,10,3,'tytan',.3)
    for x in (403,539):
        box(x,0,-45,10,180,28,'grafit',.75,2)
        box(x,0,-60,7,177,6,'tytan',.47,1)
        for s,k in BURTY:
            box(x,s*43,-63,9.5,30,7,'stal',.54,1.7)
            for y in (35,43,51):
                box(x,s*y,-66.8,4,4,1.65,'nikiel',.19,.67)
    for t in (-1,1):
        x = 471+212.5*t
        # Zamyka oba końce wnęki. Dolna krawędź odpowiada załamaniu poszycia.
        def obrys(u):
            return [(u,y,z) for y,z in ((-100,-27),(100,-27),(100,-89),
                    (82,-111),(0,-117.1),(-82,-111),(-100,-89))]
        wyciagnij(obrys(x-6.5),obrys(x+6.5),'pancerz',1.06)
        for s,k in BURTY:
            box(x-6*t,s*44,-70,5,71,48,'grafit',.62,2)
            for j in range(5):
                box(x-8*t,s*44,-84+7*j,3,52,3,'tytan',.31)
            cyl(x,s*12,-116.1,2.25,2.14,'stal',10,b=.27)


def _burta(s, k):
    grupa(DZIAL, 'Komora • ściana '+k, (471,s*94,-62))
    box(471,s*94,-60.5,414,12,67,'grafit',1.02,2)
    box(471,s*94,-94,412,11,7,'pancerz',.64,1)
    box(471,s*87,-88,412,9,10,'stal',.62,1.5)
    for z,r,m in ((-51,3.3,'stal'),(-61,2.7,'rdza'),(-70,2.5,'tytan')):
        cyl(471,s*86,z,r,414,m,10,'X',.22)
    for x in STANOWISKA:
        box(x,s*86,-78,91,9,10,'wnetrze',.51,1.62)
        box(x,s*81.6,-77,82,2.8,7,'tytan',.35,.8)
        for t in (-1,1):
            box(x+t*20,s*80.3,-77,36,2,3.8,'bialy',.23,.7)
            box(x+t*54,s*85,-63,9,14,54,'ciemny',.71,2)
            box(x+t*54,s*78,-61,5,3,26,'tytan',.46,.86)
            box(x+t*54,s*85,-92,9,13,6,'grafit',.44,2)
        for j in range(6):
            box(x-14+j*5.6,s*94,-97.5,3.7,7,1.81,'stal',.24,.71)
    for x in ZAWIASY:
        # Stałe policzki zawiasu po bokach środkowej, ruchomej tulei.
        cyl(x,s*OS_Y,OS_Z,2.4,57,'nikiel',16,'X',.17)
        for t in (-1,1):
            u = x+t*21
            box(u,s*93,-99,10,11,19,'tytan',.68,1.77)
            cyl(u,s*OS_Y,OS_Z,6.45,10,'pancerz',16,'X',.52)
            cyl(u+t*5,s*OS_Y,OS_Z,4.6,2.6,'stal',16,'X',.26)
            cyl(u+t*6.4,s*OS_Y,OS_Z,2.77,1.44,'tytan',8,'X',.16)


def _tuleja(x, s):
    """Wieniec na osi X z prześwitem dla sworznia."""
    n = 16
    vs, fs = [], []
    for dx,r in ((-15,5.9),(15,5.9),(15,2.59),(-15,2.59)):
        vs.extend((x+dx, s*OS_Y+r*cos(tau*j/n), OS_Z+r*sin(tau*j/n)) for j in range(n))
    for i in range(4):
        a,b = i*n,((i+1)%4)*n
        for j in range(n):
            k = (j+1)%n
            fs.append((a+j,a+k,b+k,b+j))
    bryla(vs,fs,'stal',.26)
    box(x,s*79,-107.5,20,12,6.1,'tytan',.68,1.8)
    for t in (-1,1):
        box(x+t*6,s*78,-110,5,10,3.6,'pancerz',.34,.9)


def _klapa(s, k):
    grupa(DZIAL,'Klapa '+k,(471,s*OS_Y,OS_Z))

    def blacha(plan, od, do, mat, b=.32):
        def poziom(h):
            return [(x,s*y,-117.2+.071*y+h) for x,y in plan]
        wyciagnij(poziom(od),poziom(do),mat,b)

    def pole(x,y,dx,dy,od,do,mat,c=0,b=.32):
        blacha(prostokat(x,y,dx,dy,c),od,do,mat,b)

    pole(471,40.5,409,78.6,3.7,8.3,'grafit',3,.75)
    pole(471,3.3,406,4.2,1.3,8.8,'stal',.93)
    # Podział płyt uskakuje przy ryglach. Lakier ma wspólne granice
    # na obu skrzydłach, więc pas składa się w płytką literę V.
    szwy = ((267,267,267),(353,374,374),(472,472,456),
            (573,551,551),(675,675,675))
    for i,(a,b) in enumerate(zip(szwy,szwy[1:])):
        obrys = [(a[0],4.7),(b[0],4.7),(b[1],42),(b[2],79),
                 (a[2],79),(a[1],42)]
        plan = zmniejsz(obrys,.86)
        kolor = ('pancerz','szary','jasny','szary')[i]
        for lewo,prawo,m in ((0,516,kolor),(516,544,'czerwien'),
                             (544,552,kolor),(552,559,'czerwien'),(559,700,kolor)):
            p = granica(granica(plan,lambda x,y:x+.38*y-lewo),lambda x,y:prawo-x-.38*y)
            if len(p)>=3:
                blacha(p,0,4.33,m,.44)
        for t in (-1,1):
            x = .5*(a[0]+b[0])+t*24
            pole(x,11.5,12,3.7,-.6,.73,'tytan',.86,.19)
            pole(x-2,11.5,4,1.6,-1.13,-.37,'stal',.46,.12)
        # Przetłoczenia po wewnętrznej stronie pancerza.
        x = .5*(a[1]+b[1])
        pole(x,41,70,53,7.8,9.8,'stal',8,.46)
        pole(x,41,59,43,9.2,10.6,'wnetrze',6,.35)
        for dx in (-17,0,17):
            pole(x+dx,41,5,43,10.1,11.4,'tytan',1,.29)
        pole(x,41,56,4.1,11.1,12.3,'grafit',1,.23)
    # Niewielki wziernik w tylnej płycie i osłonięte zamki przy nosie.
    pole(319,43,46,32,-.69,.75,'grafit',5,.32)
    pole(319,43,41,27,-1.36,-.31,'szary',4,.3)
    for i in range(4):
        pole(308+i*7,43,4,17,-1.92,-1.02,'stal',.9,.26)
    pole(610,36,69,34,-.88,1,'pancerz',6,.34)
    pole(610,36,61,25,-1.42,-.57,'szary',4,.25)
    for x in (590,630):
        pole(x,36,8,14,-1.88,-1.26,'grafit',1.3,.19)
        pole(x,36,4,10,-2.1,-1.73,'tytan',.9,.14)
    for x in ZAWIASY:
        _tuleja(x,s)
        pole(x,71,34,11,-1.18,1,'ciemny',2.4,.51)
        for t in (-1,1):
            pole(x+t*12,71,5,7,-1.79,-.84,'tytan',1,.31)
    for x in (282,396,662):
        pole(x,28,5,22,-.59,.88,'stal',1.2,.23)
        for y in (23,29,35):
            pole(x,y,2.7,3.2,-1.18,-.34,'bialy' if y==29 else 'nikiel',.61,.14)


def _ladunek(numer, x, s):
    """Atrapa z jasnym płaszczem, ciemnym kołpakiem i pierścieniem świateł."""
    y,z = s*44,-69
    grupa(DZIAL,'Ładunek '+str(numer),(x,y,z))

    def pas(a,b,r,mat,r2=None,faza=.3):
        cyl(x+(a+b)*.5,y,z,r,b-a,mat,16,'X',faza,r2)

    # Przód wskazuje +X. Odstępy w jasnej skorupie odsłaniają ciemny spód.
    pas(-55,43,20.1,'grafit')
    pas(-39,-28,21.5,'pancerz',22.4)
    pas(-27,13,22.4,'jasny',22.4,.46)
    pas(14,24,22.4,'czerwien')
    pas(23.5,31,22.2,'srebro',21.5)
    pas(26,29,22.12,'czerwien',21.87,.14)
    pas(32,42,21.5,'jasny',19)
    pas(41,52,19.1,'pancerz',14)
    pas(51,58,14,'tytan',8)
    pas(57,60,8,'szklo',5,.2)
    pas(59,60.6,4.6,'nikiel',4,.13)
    pas(-53,-41,21,'stal',21.6)
    pas(-56,-52,21.3,'tytan')
    pas(-59,-55,19.7,'grafit',20.5)
    pas(-60,-58,14,'stal',17)
    pas(-60.5,-59,10.3,'wnetrze')
    pas(-60.8,-60,5.1,'tytan')
    # Cztery płaskie, ścięte grzbiety na obudowie i krótkie segmenty
    # biegnące po obwodzie kołpaka. Każdy zachodzi na sąsiednią warstwę.
    for j in range(4):
        a = tau*(j+.5)/4
        def punkt(u, v, r):
            return x+u,y+r*cos(a)-v*sin(a),z+r*sin(a)+v*cos(a)

        wyciagnij([punkt(u,v,19) for u,v in ((-57,-5),(-34,-5),(-34,5),(-57,5))],
                  [punkt(u,v,26) for u,v in ((-56,-3),(-41,-3),(-41,3),(-56,3))],
                  'szary',.54)
        for u,w,r,h,m in ((-48,11,25,26.6,'tytan'),(-6,31,21.1,22.91,'pancerz'),
                          (-15,7,22.6,23.36,'nikiel'), (36,6,18,21.7,'grafit'),
                          (36,3.5,21.44,22.1,'bialy')):
            d = 2 if m!='bialy' else 1.24
            p = [(u-w/2,-d),(u+w/2,-d),(u+w/2,d),(u-w/2,d)]
            wyciagnij([punkt(i,v,r) for i,v in p],[punkt(i,v,h) for i,v in p],m,.17)
    box(x-6,y,z-22,27,6.6,2.3,'grafit',.31,1.42)
    box(x-6,y,z-23.1,20,3.7,1.15,'tytan',.23,.71)
    for j in range(3):
        box(x-12+6*j,y,z-23.78,3.58,2,.61,'led' if not j else 'szew',.12,.31)


def bombowiec():
    _wneka()
    for s,k in BURTY:
        _burta(s,k)
        _klapa(s,k)
        for i,x in enumerate(STANOWISKA):
            _ladunek(i+(1 if s<0 else 4),x,s)

