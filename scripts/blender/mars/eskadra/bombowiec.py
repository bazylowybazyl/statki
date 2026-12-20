"""B-06. Krótki garb załogi, masywna gondola celownicza i pancerz komory."""
from platowiec import B06, BURTY, KABINA, KADLUB, oszklenie, poszycie, sygnatura, _bryla
from stocznia import (belka, box, cyl, grupa, kratka, luk, panel, plyta, prostokat,
                      szczelina, wyciagnij)


def _mostek():
    grupa(KABINA,'Kabina • przedni pokład')
    def profil(x,w,h):
        return [(x,y,z) for y,z in ((-w,28),(w,28),(w,h-8),(w-9,h),(9-w,h),(-w,h-8))]
    _bryla([profil(*r) for r in ((643,73,91),(730,90,115),(876,84,86),(954,60,55))],
           'pancerz',1.8)
    oszklenie(((680,54,94,105,47,114),(732,76,108,124,56,141),
               (815,76,93,124,54,141),(882,70,78,109,48,128),(928,58,64,78,41,90),
               (945,44,55,60,39,63)),(0,1,2,3,5),3.1)
    obrys = [(735,-59),(818,-59),(843,-48),(843,48),(818,59),(735,59),(664,40),(664,-40)]
    plyta(obrys,130,144,'pancerz',1.64,
          [(739,-55),(814,-55),(836,-43),(836,43),(814,55),(739,55),(680,35),(680,-35)])
    obrys = [(633,-40),(661,-63),(737,-63),(737,63),(661,63),(633,40)]
    plyta(obrys,81,143,'szary',1.5,
          [(676,-32),(696,-47),(740,-54),(740,54),(696,47),(676,32)])
    panel(769,0,144,90,86,'jasny',2.4,8)
    luk(755,12,146.34,43,43,'szary')
    kratka(794,-22,146.34,23,26)
    for s,k in BURTY:
        # Słupki dzielą czołową szybę i rozchodzą się ku dziobowi.
        belka((823,s*24,141),(882,s*29,128),2.3,'stal',8)
        belka((882,s*29,128),(928,s*33,90),2.3,'stal',8)
        belka((928,s*33,90),(945,s*33,63),2.3,'stal',8)
        grupa(KABINA,'Policzek • '+k)
        def profil2(x,w,z):
            return [(x,y*s,h) for y,h in ((w-34,z-29),(w,z-48),(w+10,z-19),
                                           (w+2,z),(w-20,z+3))]
        _bryla([profil2(*r) for r in ((626,85,96),(724,91,112),(814,87,98),
                                       (884,80,82),(950,62,54))],'szary',1.2)
        belka((727,92*s,109),(816,88*s,95),3.5,'grafit',8)
        belka((737,95*s,108),(778,93*s,101.5),1.21,'bialy',6)
        for j in range(3):
            belka((801+6*j,92*s,97-j),(804+6*j,92*s,96.5-j),1,'led',6)
    grupa(KABINA,'Kabina • wentylacja')
    for x in (688,703,718):
        box(x,0,143,8,56,4.4,'grafit',.6,2)
        box(x,0,145,3.8,53,4,'tytan',.46,1.9)


def _brzuch():
    grupa(KADLUB,'Rdzeń stępki')
    def profil(x,w,h):
        p = [(w,-14),(w,-42),(w*.81,h+9),(w*.55,h)]
        return [(x,y,z) for y,z in p]+[(x,-y,z) for y,z in reversed(p)]
    _bryla([profil(*r) for r in ((98,114,-61),(143,123,-82),(222,123,-106),
                                   (254,117,-111))],'pancerz',1.6)
    _bryla([profil(*r) for r in ((688,118,-111),(737,115,-102),(848,88,-84),
                                   (951,71,-63),(1042,53,-53))],'ciemny',1.68)
    for s,k in BURTY:
        grupa(KADLUB,'Profil komory • '+k)
        for i,(a,b) in enumerate(((191,263),(263,346),(346,428),(428,570),(570,662),(662,736))):
            def wr(x):
                w = 137-max(0,x-535)*.084
                return [(x,y*s,z) for y,z in ((98,-18),(w,-15),(w,-61),(w-14,-83),(98,-89))]
            wyciagnij(wr(a+.55),wr(b-.55),'pancerz' if i%2 else 'szary',1.11)
        for x in (305,471,623):
            box(x,108*s,-86,44,16,6,'grafit',.88,2)
            box(x,108*s,-89,38,12,3,'tytan',.38,1.31)
            for u in (-8,0,8):
                box(x+u,108*s,-90.5,4,4,1.3,'led',.13)
        belka((695,s*67,-101),(853,s*47,-79),4,'tytan',8)
    grupa(KADLUB,'OS • Głowica obserwacyjna')
    cyl(785,0,-94,53,21,'grafit',12,b=1.3,r2=57)
    cyl(785,0,-106,42,13,'tytan',16,b=1.2)
    cyl(785,0,-118,23,16,'stal',16,b=.6,r2=40)
    cyl(785,0,-126,19,6,'szklo',24)
    cyl(785,0,-129,14,2,'grafit',24)
    cyl(785,0,-130,9,2,'lod',24)
    for s,k in BURTY:
        box(790,42*s,-113,36,13,16,'pancerz',1.3,4)
        cyl(790,51*s,-113,7,10,'tytan',12,'Y')
        # Dolne płyty leżą wprost na skosach stępki.
        for a,b,w,h,r,kolor in ((144,221,61,-82,-.304,'pancerz'),
                                (852,949,36,-83,.204,'szary'),
                                (953,1033,28,-63,.111,'pancerz')):
            def rzad(x,gr):
                return [(x,s*y,h+(x-a)*r+gr) for y in (1,w)]
            def oslona(x,t,d,u,mat):
                wyciagnij(rzad(x,d)+rzad(t,d)[::-1],rzad(x,u)+rzad(t,u)[::-1],mat,.4)
            oslona(a,b,3,-2,'grafit')
            oslona(a+2,b-2,-1,-3.6,kolor)
            for dx in (8,15,22):
                oslona(a+dx,a+dx+3,-2,-4.6,'tytan')
            if a==953:
                oslona(976,996,-3,-4.4,'czerwien')
        for x in (187,895,977):
            y,z = {187:(100,-80),895:(70,-59),977:(54,-51)}[x]
            box(x,s*y,z,47,10,9,'grafit',.55,2)
            for u in (-12,0,12):
                box(x+u,s*(y+5),z-3,8,3,3,'led',.22)


def _dziob():
    grupa(KADLUB,'Rdzeń nosa • B-06')
    for z,koniec,wys,mat in ((-45,1050,18,'pancerz'),(-13,1047,50,'wnetrze'),(15,1050,16,'szary')):
        plyta([(1017,-61),(koniec-17,-61),(koniec,-44),(koniec,44),(koniec-17,61),(1017,61)],
              z-wys/2,z+wys/2,mat,1.1)
    for s,k in BURTY:
        box(1047,s*22,-12,4,41,29,'tytan',.74)
        box(1049,s*22,-12,1.6,37,23,'szew',.42)
        for z in (-18,-6):
            box(1049,s*24,z,1.8,22,4,'led' if z<-10 else 'bialy',.26)
    box(668,0,89,52,62,10,'pancerz',1.03,4)
    for y in (-40,40):
        belka((946,y,51.2),(1004,y,35),1.2,'stal',8)


def bombowiec():
    poszycie(B06,(10,12))
    _brzuch()
    _mostek()
    _dziob()
    grupa(KADLUB,'Ekrany reaktora')
    plyta(prostokat(242,0,228,151,18),62,100.5,'grafit',1.6,prostokat(253,0,202,140,11))
    for s,k in BURTY:
        panel(252,s*42,100.45,192,50,'szary',2.46,7)
        kratka(204,42*s,102.74,76,40,9)
        luk(308,s*42,102.78,61,42,'pancerz')
        belka((147,s*10,100),(361,s*10,100),6,'stal',10)
        for x in (168,213,268,321):
            cyl(x,s*10,100,7.77,12,'tytan',10,'X')
        for x in (463,564):
            luk(x,s*69,101.58,50,33)
        panel(387,s*53,101,64,47,'pancerz',2.36,4)
        kratka(386,s*53,103.3,52,29,6)
    panel(391,0,101,64,49,'jasny',2.38,4)
    sygnatura('B-06',391,0,103.38,1.4)
    for z in (-44,-18,8,34):
        box(96,0,z,12,161,19,'wnetrze',1.38,4)
        for y in (-40,40):
            box(89,y,z,8,72,8,'tytan',.61,2)
            box(85,y,z,3,54,4,'led' if z==8 else 'grafit',.24)
    for s,k in BURTY:
        box(108,96*s,0,38,23,86,'pancerz',2.3,7)
        cyl(89,96*s,0,12,13,'grafit',16,'X')
        cyl(82,96*s,0,8,4,'tytan',16,'X')
        cyl(80,96*s,0,6,3,'szew',16,'X')
