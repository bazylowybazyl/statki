"""Bombowiec Marsa. Płaty z osadzonymi komorami napędu i rozchylonymi płetwami."""

from stocznia import (belka, box, bryla, cyl, grupa, kratka, luk, panel, plyta,
                      sekcje, szczelina, wyciagnij)


DZIAL = '05 • Skrzydła'

# Od nasady do końcówki: współrzędna poprzeczna, krawędź spływu, początek
# skosu natarcia, krawędź natarcia, półgrubość płata, półgrubość jego nosa.
# W miejscu połączenia z kołnierzami rzędne obu powłok są jednakowe.
PRZEKROJE = (
    ( 99,601,715,795,39,14),
    (116,143.5,705,779,43,14),
    (134,143.5,685,763,59,14),
    (246,143.5,608,660,59,15),
    (265,143.5,530,580,59,15),
    (320,143.5,449,499,59,14),
    (345,143.5,413,462,43,13),
    (400, 70,344,382,22,10),
    (415,111,331,360,16, 8),
    (425,145,175,224,10, 7),
)
SKOS = .568
PASY = ((491,534),(547,557))


def _wysokosc(y):
    for (a,_,_,_,ha,_),(b,_,_,_,hb,_) in zip(PRZEKROJE,PRZEKROJE[1:]):
        if a <= y <= b:
            return ha+(y-a)*(hb-ha)/(b-a)
    raise ValueError(f'Poza obrysem płata: {y}')


def _poszycie(z):
    # Każda krawędź na powierzchni ma przeciwległą po stronie brzusznej.
    # Obie połacie łączy pas wokół całego płata, bez wewnętrznych ścian.
    n = len(PRZEKROJE)
    vs = [(x,y,s*w) for s in (1,-1) for y,t,b,p,h,k in PRZEKROJE
          for x,w in ((t,h-z),(b,h-z),(p,k-z))]
    fs = []
    for i in range(n-1):
        j = i*3
        # Krawędź grzbietu leży w jednej płaszczyźnie, drugi skos zmienia
        # nachylenie między rzędami, dlatego ma ustaloną przekątną.
        fs.extend(((j,j+1,j+4,j+3),(j+1,j+2,j+4),(j+4,j+2,j+5)))
    k = n*3
    fs += [tuple(v+k for v in reversed(f)) for f in fs]
    obwod = [0,1]+list(range(2,k,3))+[k-2]+list(range(k-3,0,-3))
    for a,b in zip(obwod,obwod[1:]+obwod[:1]):
        fs.append((a,a+k,b+k,b))
    bryla(vs,fs,'pancerz',1.18)


def _pas_daleko(a,b):
    # Jedna zamknięta bryła przenosi lakier przez wszystkie zagięcia na
    # obydwu stronach płata. Zajmuje 28 trójkątów niezależnie od szerokości.
    vs,fs = [],[(3,2,1,0)]
    for y in (135,320,345,414):
        z = _wysokosc(y)+.55
        i = len(vs)
        vs.extend((x-SKOS*y,y,h) for x,h in ((a,z),(b,z),(b,-z),(a,-z)))
        if i:
            for j in range(4):
                u,v = i+j,i+(j+1)%4
                fs.append((u-4,v-4,v,u))
    fs.append((12,13,14,15))
    bryla(vs,fs,'czerwien',0)


def _przytnij(p,granica,kierunek):
    q = []
    for (x,y),(u,v) in zip(p,p[1:]+p[:1]):
        a = kierunek*(x+SKOS*y-granica)
        b = kierunek*(u+SKOS*v-granica)
        if a >= 0:
            q.append((x,y))
        if a*b < 0:
            t = a/(a-b)
            q.append((x+t*(u-x),y+t*(v-y)))
    return q


def _lakier(p,s,mat,d):
    # Na spoinach lakier kończy się razem z płytą, wgłębienia zostają ciemne.
    granice = (0,*PASY[0],*PASY[1],1200)
    for i,(a,b) in enumerate(zip(granice,granice[1:])):
        q = _przytnij(_przytnij(p,a,1),b,-1)
        if len(q)<3:
            continue
        wyciagnij([(x,y,s*(_wysokosc(y)-3.4)) for x,y in q],
                  [(x,y,s*(_wysokosc(y)+d)) for x,y in q],
                  'czerwien' if i%2 else mat,.48)


def _okladziny(s,burta):
    grupa(DZIAL,('Poszycie grzbietowe • ' if s>0 else 'Spód płata • ')+burta)
    # Szwy mijają się na kolejnych wręgach, zachowując szerokie ukosy.
    for i,(a,b) in enumerate(zip(PRZEKROJE,PRZEKROJE[1:])):
        y,t,l,x,h,k = a
        v,u,m,w,g,j = b
        if i==0:
            continue

        def punkt(r,f):
            return (t+(l-t)*f)*(1-r)+(u+(m-u)*f)*r,y+(v-y)*r

        def brzeg(r,f):
            return ((l+(x-l)*f)*(1-r)+(m+(w-m)*f)*r,y+(v-y)*r,
                    s*((h+(k-h)*f)*(1-r)+(g+(j-g)*f)*r))

        r = 1/(v-y)
        podzial = (
            (),(.41,.84),(.13,.41,.61,.855),(.415,.795),
            (.22,.55,.876),(.31,.655),(.12,.406,.78),(.34,.74),(.55,)
        )[i]
        linie = (0,*podzial,1)
        for nr,(f0,f1) in enumerate(zip(linie,linie[1:])):
            a0,a1 = f0+.93/(l-t), f1-.93/(l-t)
            b0,b1 = f0+.93/(m-u), f1-.93/(m-u)
            p = [punkt(r,a0),punkt(r,a1),punkt(1-r,b1),punkt(1-r,b0)]
            ton = ('szary','pancerz','szary','jasny','szary')[(nr+2*i)%5]
            _lakier(p,s,ton,0 if i in (1,2) else .21*(nr%3))
        # Poszycie na skosie przedniej krawędzi. Wąska metalowa warga
        # łapie światło od strony dziobu również przy niskiej kamerze.
        for f0,f1,z,mat in ((.015,.82,.16,'pancerz' if i%3==0 else 'szary'),
                            (.84,.985,.39,'tytan')):
            p = [brzeg(r,f0),brzeg(r,f1),brzeg(1-r,f1),brzeg(1-r,f0)]
            wyciagnij([(x0,y0,z0-5.3*s) for x0,y0,z0 in p],
                      [(x0,y0,z0+z*s) for x0,y0,z0 in p],mat,.51)


def _poloz(od,s):
    czesci = sekcje[-1][-1]
    for i in range(od,len(czesci)):
        vs,fs,m,b = czesci[i]
        czesci[i] = [(x,y,s*(_wysokosc(y)+z)) for x,y,z in vs],fs,m,b


def _szew(p):
    for a,b in zip(p,p[1:]):
        szczelina((*a,.05),(*b,.05),1.37,'stal')


def _znacznik(x,y):
    box(x,y,.5,21,6,3,'grafit',.47,1.3)
    for u in (-6,0,6):
        box(x+u,y,2,3.8,2.4,1.31,'led',.14)


def _pokrywy(s,burta):
    grupa(DZIAL,('Kasety silników • ' if s>0 else 'Chłodnice • ')+burta)
    # Dwa rozdzielone ramami kanały, nawiewy na górze i połączone
    # magistralą chłodnice od spodu.
    for y in (184,285):
        panel(203,y,-.11,100,61,'pancerz',2.24,6)
        if s>0:
            luk(207,y,2.11,73,53,'szary')
            box(203,y+4,5.64,41,12,2,'tytan',.35,1.6)
            box(204,y+4,6.65,33,7,1.47,'pancerz',.29,1.2)
        else:
            kratka(204,y,2.12,83,47,10)
            for x in (179,229):
                box(x,y,5,4,50,4,'tytan',.51,1.3)
        for x in (161,244):
            for v in (-21,21):
                cyl(x,y+v,2.31,2.34,2,'tytan',8)
                cyl(x,y+v,3.33,1.21,.87,'nikiel',6,b=.09)
    for y in (227,239):
        belka((154,y,2),(275,y,2),3.7,'tytan' if y==227 else 'stal',12)
        for x in (166,205,256):
            cyl(x,y,2,4.84,5,'grafit',12,'X')
    for x in (167,254):
        box(x,233,6.1,7,33,4,'pancerz',.72,1.1)
        for y in (221,245):
            cyl(x,y,8,1.71,1.6,'nikiel',8)
    _znacznik(192,147)
    _znacznik(304,266)
    _szew([(164,220),(247,220),(277,247),(293,247)])
    _szew([(272,159),(279,159),(279,209),(299,230),(325,230)])
    if s>0:
        # Wpuszczony w bark odbierak powietrza z pięcioma pochylonymi
        # łopatkami. Przed wlotem pozostaje otwarta, szeroka płaszczyzna.
        ob = [(288,163),(364,163),(384,172),(384,201),(363,214),(288,214)]
        plyta(ob,-2,2.4,'grafit',.81)
        box(334,188,2.96,89,42,3,'szew',.66,6)
        for i in range(5):
            x = 299+i*15
            z = 13-i*1.41
            profil = [(x,3.66),(x+6,3.66),(x+12,z),(x+5,z+1)]
            wyciagnij([(a,169,b) for a,b in profil],[(a,207,b) for a,b in profil],
                      'tytan',.48)
        for y in (167,209):
            profil = [(289,-1),(380,-1),(366,7),(289,17)]
            wyciagnij([(a,y-4,b) for a,b in profil],[(a,y+4,b) for a,b in profil],
                      'pancerz',.72)
        panel(303,285,-.13,52,21,'szary',1.91,2)
        kratka(302,284,1.73,37,14,6)
    else:
        luk(319,191,-.15,78,59,'pancerz')
        for y in (282,302):
            belka((269,y,2),(309,y,2),4.3,'tytan',10)
            for x in (271,307):
                cyl(x,y,2,6,6,'stal',12,'X')
    _poloz(0,s)


def _bark(s,burta):
    grupa(DZIAL,('Bark • ' if s>0 else 'Węzły uzbrojenia • ')+burta)
    ob = [(448,233),(484,168),(567,168),(583,181),(559,224),(532,233)]
    plyta(ob,-2.66,1.52,'grafit',.49)
    plyta([(454,230),(487,171),(566,171),(579,182),(556,221),(531,230)],
          .27,3.8,'szary' if s>0 else 'pancerz',.6)
    if s>0:
        panel(523,200,3.55,57,38,'jasny',1.45,4)
        for y in (190,199,208):
            box(521,y,5.15,32,5,1.76,'szew',.27,1.6)
            box(522,y,6.15,28,2.4,.95,'tytan',.2)
    else:
        # Grzebień z dwiema wpuszczonymi szynami i ryglami.
        for y in (189,212):
            box(523,y,5.1,69,13,5,'grafit',.54,4)
            box(524,y,7.6,61,6,3,'tytan',.41,1.4)
            for x in (502,546):
                box(x,y,9,7,10,5,'stal',.66,1.3)
                cyl(x,y,11.63,2.1,1.35,'srebro',8)
    for x,y in ((467,224),(490,178),(563,181),(550,220)):
        cyl(x,y,3.94,2.38,1.5,'tytan',8)
        cyl(x,y,4.76,1.26,.94,'grafit',6,b=.04)
    _szew([(587,233),(587,222),(614,176),(614,152)])
    _szew([(466,169),(423,242),(397,242)])
    _szew([(413,311),(433,311),(468,274),(493,274)])
    for y in (191,213):
        x = 611-.58*(y-191)
        box(x,y,.21,26,10,3.8,'tytan',.45,2)
        box(x,y,2,21,5,1.45,'szew',.22,.81)
        box(x-3,y,2.73,12,2.9,.97,'srebro',.1)
    panel(435,284,-.15,46,24,'szary',1.7,3)
    kratka(436,284,1.51,33,16,5)
    _znacznik(524,258)
    _poloz(0,s)


def _lotka(s,burta):
    grupa(DZIAL,('Lotka • ' if s>0 else 'Dolna krawędź • ')+burta)
    # Sekcja skrajna jest odchylona w dół od powierzchni skrzydła.
    # Jej płyty i mechanizm klap leżą w lokalnej płaszczyźnie skosu.
    ob = [(100,394),(151,352),(234,352),(248,362),(232,393)]
    plyta(ob,-3,1.5,'grafit',.4)
    plyta([(109,391),(153,355),(233,355),(244,363),(230,390)],
          .27,3.17,'szary' if s>0 else 'pancerz',.54)
    for x in (155,213):
        box(x,372,3.2,12,30,4.5,'tytan',.6,2)
        box(x,374,5.3,8,21,2.5,'szary',.53,1.3)
        for y in (367,381):
            cyl(x,y,6.73,1.9,1.1,'stal',8,b=.15)
    if s>0:
        _szew([(184,347),(191,351),(214,351)])
        box(184,378,3.21,28,7,2.3,'pancerz',.21,1)
        for x in (176,183,190):
            box(x,378,4.63,3.64,4,1.2,'bialy',.15)
    else:
        kratka(183,372,3.03,32,20,5)
    _szew([(249,389),(263,367),(262,348)])
    _szew([(342,380),(369,359),(369,352)])
    for x in (164,212):
        box(x,407,.68,39,7,3.41,'grafit',.31,1.5)
        box(x,407,2.6,30,4,1.73,'tytan',.31,.84)
    box(124,402,.18,25,11,4.4,'grafit',.32,2.11)
    box(123,402,2.54,16,5,2.05,'led',.47,1.1)
    _poloz(0,s)


def _pletwa(burta,daleki):
    grupa(DZIAL,'Statecznik • '+burta)

    def obrys(z):
        t = (z-42)/91
        x, y = 161-65*t, 316+57*t
        u, v = 268-117*t, 336+45*t
        return [(x,y),(u,y),(u,v),(x,v)]

    plyta(obrys(42),42,122,'pancerz',.83,obrys(122))
    stopa = [(x+dx,y+dy) for (x,y),(dx,dy) in
             zip(obrys(120.9),((1,1),(-1,1),(-1,-1),(1,-1)))]
    plyta(stopa,120.9,133,'czerwien',.6,obrys(133))
    if daleki:
        return
    podstawa = [(151,317),(165,306),(253,306),(279,327),(265,342),(157,342)]
    plyta(podstawa,38,61,'grafit',1.18,
          [(154,319),(165,311),(250,311),(267,328),(258,339),(159,339)])
    box(202,317,61,98,8,9,'tytan',.7,3.2)
    box(201,338,59,94,10,11,'szary',.8,3.5)
    for x in (166,205,237):
        box(x,341,54,10,10,25,'pancerz',.61,1.91)
        cyl(x,346,56,3,2,'stal',8,'Y')
    for s in (-1,1):
        def bok(p,d):
            return [(x,obrys(z)[0 if s<0 else 2][1]+s*d,z) for x,z in p]

        def pasek(p,d0,d1,m):
            wyciagnij(bok(p,d0),bok(p,d1),m,.31)

        # Wąska nakładka osłania krawędź natarcia aż do czerwonej końcówki.
        pasek([(148,68),(213,68),(153,116),(113,116)],-.79,1.18,'szary')
        pasek([(215,68),(228,68),(161,120),(153,120)],-.84,1.73,'tytan')
        pasek([(151,74),(166,74),(129,114),(117,114)],.43,2.34,'grafit')
        pasek([(177,76),(188,76),(151,109),(144,109)],.37,1.85,'jasny')
        pasek([(147,89),(151,89),(136,106),(132,106)],1.86,2.96,'czerwien')


def _zbuduj(daleki):
    for s,burta in ((1,'L'),(-1,'P')):
        od = len(sekcje)
        grupa(DZIAL,'Płat • '+burta)
        _poszycie(0 if daleki else 2.4)
        if daleki:
            for a,b in PASY:
                _pas_daleko(a,b)
        else:
            for strona in (1,-1):
                _okladziny(strona,burta)
                _pokrywy(strona,burta)
                _bark(strona,burta)
                _lotka(strona,burta)
        _pletwa(burta,daleki)
        if s<0:
            for i in range(od,len(sekcje)):
                dzial,nazwa,(x,y,z),czesci = sekcje[i]
                for j,(vs,fs,m,b) in enumerate(czesci):
                    czesci[j] = ([(u,-v,h) for u,v,h in vs],
                                 [tuple(reversed(f)) for f in fs],m,b)
                sekcje[i] = dzial,nazwa,(x,-y,z),czesci


def bombowiec():
    _zbuduj(False)


def daleko():
    _zbuduj(True)
