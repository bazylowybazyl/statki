"""Mars — ostrogi rufowe z pochylonym pancerzem i cofniętymi wlotami."""

from stocznia import (grupa, box, bryla, plyta, cyl, belka, panel, luk,
                      kratka, wyciagnij, sekcje)
from kadlub import RUFA, plytki, spoina, lancuch


OBRYS = [(470,232),(588,222),(659,211),(744,261),(938,261),
         (938,286),(859,438),(594,438),(470,320)]


def _wznios(y):
    return (430-abs(y))*.384


def _pokrywa(s):
    # Jedna połać. Przekształcenie afiniczne zachowuje płaskość każdej
    # ściany i układa na skosie także okucia, klapy i sygnały.
    czesci = sekcje[-1][-1]
    poczatek = len(czesci)

    def P(p):
        return [(x,y*s) for x,y in p]

    plyta(P(OBRYS),-13,-1,'grafit',1.2)
    plyta(P(OBRYS),-5,6,'pancerz',1.6)
    for p in [
        [(471,236),(574,232),(574,413),(471,317)],
        [(575,235),(614,228),(614,437),(596,437),(575,414)],
        [(615,228),(656,220),(713,252),(713,398),(684,437),(615,437)],
        [(715,254),(748,264),(801,264),(801,355),(715,355)],
        [(716,357),(800,357),(800,437),(688,437),(716,399)],
        [(803,263),(935,263),(935,285),(893,362),(803,362)],
        [(803,364),(891,364),(857,436),(803,436)]
    ]:
        plytki(P(p),6,h=1.6)
    if s == -1:
        for a,b in [(481,41),(534,9)]:
            plyta(P([(a+25,265),(a+b+25,265),(a+b,330+a+b-481),
                     (a,330+a-481)]),7.3,7.99,'czerwien',.05)
    spoina(P([(630,274),(680,274),(680,360),(699,389)]),7.75,1.1)
    spoina(P([(850,268),(850,298),(880,298),(880,269)]),7.75,1.4)
    for x,y in [(680,307),(759,310),(770,387),(829,332)]:
        panel(x,s*y,7.7,52,61,'szary',.9,3)
    box(652,278*s,12,44,61,13,'tytan',1.2,13)
    box(652,278*s,21,36,52,12,'pancerz',1,10)
    cyl(652,278*s,28,15,3,'stal',24)
    cyl(652,278*s,31,12,5,'jasny',24,r2=11)
    lancuch(826,s*341,9,5,6)
    lancuch(593,s*385,8,2,6)
    for j in range(3):
        x = 649+19*j
        box(x,s*427,9,17,58,14,'tytan',1.1,2)
        box(x,s*430,17,10,55,5,'jasny',.7,1)
        box(x,s*450,-2,16,16,23,'szary',1.2)
        box(x,s*431,19.5,4,36,1.1,'tytan',.2,1.2)

    # Długi pas wzdłuż nasady i wzmocnienia tuż przy krawędzi wlotu.
    spoina(P([(480,261),(608,253),(608,307),(582,339),(582,404)]),7.8,1.15,'tytan')
    spoina(P([(620,337),(638,356),(661,356),(661,397)]),7.8,1.2,'stal')
    spoina(P([(814,412),(848,412),(876,365)]),7.74,.94,'stal')
    panel(593,s*281,7.6,22,44,'pancerz',1.6,2)
    kratka(593,s*282,9,16,25,4)
    luk(636,s*371,7.6,29,39,'pancerz')
    panel(862,s*281,7.6,27,17,'pancerz',1.8,1.6)
    box(862,s*281,9.5,19,3.8,1.6,'tytan',.27)
    for x in (743,775):
        box(x,s*309,8.8,9,52,1.8,'pancerz',.42,1.4)
        box(x,s*294,10.15,5,10,1.5,'tytan',.34,1.3)
    for x,y in [(629,316),(625,412),(704,273),(772,271),(871,318),(847,424),(722,421)]:
        box(x,s*y,8,8,9,2.4,'grafit',.31,1.7)
        box(x,s*y,9.5,6.1,6.6,1.8,'tytan',.35,1.6)
        cyl(x,s*y,10.4,1.76,1.3,'nikiel',8,b=.15)
    for i in range(poczatek,len(czesci)):
        vs, fs, mat, b = czesci[i]
        czesci[i] = [(x,y,z+_wznios(y)) for x,y,z in vs], fs, mat, b


def _wlot(s):
    # d biegnie ku dziobowi po normalnej do czoła gondoli, t ku burcie.
    # Górna krawędź schodzi razem z poszyciem, dolna się wznosi.
    def p(d,t,z):
        return (884+.89*d-.456*t, s*(355+.456*d+.89*t), z)

    def sufit(t):
        return 6-.337*t

    def podloga(t):
        return -89+.082*t

    kontur = [(-68,podloga(-68)+16),(-51,podloga(-51)),(48,podloga(48)),
              (65,podloga(65)+13),(71,sufit(71)-11),(60,sufit(60)),
              (-55,sufit(-55)),(-71,sufit(-71)-14)]

    def przekroj(d, skala):
        return [p(d,t*skala,-42+(z+42)*skala) for t,z in kontur]

    def kolnierz(d0,d1,r0,r1,w0,w1,mat,b):
        # Zamknięty profil pierścienia z pustym światłem wlotu.
        n = len(kontur)
        v = (przekroj(d0,r0)+przekroj(d1,r1)+przekroj(d1,w1)+przekroj(d0,w0))
        f = []
        for i in range(4):
            a, c = n*i, n*((i+1)%4)
            for j in range(n):
                k = (j+1)%n
                f.append((a+j,a+k,c+k,c+j))
        bryla(v,f,mat,b)

    # Gardziel cofnięta pod pancerny daszek. Grube, ścięte kołnierze
    # wyrastają z korpusu silnika, w środku zostaje ciemna komora.
    wyciagnij(przekroj(-64,1.03),przekroj(-40,1.02),'grafit',1.3)
    wyciagnij(przekroj(-42,.94),przekroj(-38,.93),'szew',.5)
    kolnierz(-49,6,1.075,1.03,.82,.862,'ciemny',1.3)
    kolnierz(-22,12,1.05,1.018,.903,.886,'tytan',1)
    kolnierz(-42,14,.892,.924,.758,.855,'stal',.67)
    kolnierz(10,16,1.03,.988,.891,.899,'pancerz',.56)
    kolnierz(14.5,17,.965,.957,.916,.913,'nikiel',.38)
    # Pionowe łopaty z klinowym noskiem i wzmocnionym pasem pośrodku.
    # Ich stopy wchodzą w dolny i górny profil, za nimi biegną rurki.
    for z in (-27,-51,-67):
        belka(p(-36,-63,z),p(-36,63,z),2.6,'stal',10)
    for j,t in enumerate((-45,-23,0,23,45)):
        profil = [(-39,t-7),(-10,t-7),(3,t-3.7),(5,t+.3),
                  (2,t+3.3),(-17,t+4.4),(-39,t+5.9)]
        wyciagnij([p(d,u,podloga(u)+2) for d,u in profil],
                  [p(d,u,sufit(u)-2) for d,u in profil],
                  'tytan' if j==2 else 'ciemny',.94)
        z0,z1 = podloga(t)+9,sufit(t)-9
        belka(p(4,t-.2,z0),p(4,t-.2,z1),1.68,'tytan',8)
        if j==2:
            for z in (-65,-44,-23):
                belka(p(5,t,z),p(7,t,z),2.26,'nikiel',8)

    # Górna i dolna brew oraz osłony boków zamykają obrys nad kieszenią.
    for t in (-80,80):
        z1 = sufit(t)+9
        krawedz = [(-55,t-5),(13,t-5),(13,t+5),(-55,t+5)]
        wyciagnij([p(d,u,-103) for d,u in krawedz],
                  [p(d,u,sufit(u)+11) for d,u in krawedz],'pancerz',1.23)
        belka(p(13,t,-95),p(13,t,z1-10),3.7,'tytan',10)
        for z in (-87,-75,z1-19):
            belka(p(15,t,z),p(17.2,t,z),1.7,'nikiel',8)
    for t in (-76,76):
        belka(p(-35,t,-65),p(8,t,-65),4.3,'stal',10)
    for z0,z1,mat in ((-104,-97,'ciemny'),(-98,-94.5,'tytan')):
        o = [(-53,-82),(14,-82),(14,82),(-53,82)]
        wyciagnij([p(d,t,z0) for d,t in o],[p(d,t,z1) for d,t in o],mat,.71)
    pas = [(-52,-83),(14,-83),(14,83),(-52,83)]
    wyciagnij([p(d,t,sufit(t)+3) for d,t in pas],
              [p(d,t,sufit(t)+14) for d,t in pas],'grafit',1.03)


def _obrzeze(s):
    # Styk z pokładem. Pod uniesioną krawędzią widoczny jest uskok
    # z dwiema osłonami i poprzecznymi zawiasami.
    for x,w,y,z in [(532,79,229,58),(624,80,219,64),
                    (784,69,255,36),(861,73,257,34)]:
        box(x,s*y,z-14,w,17,45,'stal',1.2,3)
        box(x,s*(y-8),z-14,w-5,6,36,'pancerz',.72,2)
        box(x,s*(y-11),z-14,w-12,3,29,'szary',.53,1.2)
        for u in (-1,1):
            box(x+u*(w*.5-14),s*(y-12),z-5,7,4,5,'tytan',.35)
    box(905,s*269,-14,57,19,119,'ciemny',1.25,4)
    box(926,s*265,13,16,19,83,'pancerz',1.16,2)
    for z in (-64,-24):
        box(951,s*266,z,63,13,11,'grafit',.81,1)
        box(953,s*272,z,58,4,6.6,'tytan',.43,1.1)
    for j in range(3):
        x = 943+j*15
        belka((x,s*267,-80),(x,s*267,2),5,'nikiel',10)
        cyl(x,s*267,-33,6.4,6,'stal',10)

    # Boczne pióra rufy osłaniają kanały prowadzone po łuku wokół komory.
    box(488,281*s,-27,22,82,140,'grafit',1.76,7)
    box(478,281*s,-24,14,72,125,'pancerz',1.15,5)
    box(471,283*s,-20,6,60,101,'tytan',.94,2)
    box(468,283*s,-22,4,47,85,'wnetrze',.56,1.6)
    for z in range(-57,18,11):
        box(466,283*s,z,5,45,5,'ciemny',.53,1)
    for t in (0,.38,.76,1):
        x = 492+t*106
        y = 320+t*97
        box(x,s*y,-50,13,29,102,'tytan',1.14,3,-s*.823)
        box(x-6,s*(y+7),-49,7,18,85,'pancerz',.72,2,-s*.823)
    for z in (8,26):
        belka((487,s*317,z),(548,s*373,z-21),3.7,'tytan',10)
    # Zderzak zakończony skośnym ścięciem na przejściu do komory wlotowej.
    for x in (787,829):
        box(x,s*418,-49,12,35,102,'stal',1.2,2)
        box(x,s*433,-50,8,7,85,'tytan',.62,1)
    box(801,s*430,-24,91,16,30,'ciemny',1.14,4)
    box(799,s*437,-22,81,7,19,'pancerz',.58,2)
    box(800,s*437,-80,83,9,24,'pancerz',1.1,3)
    box(801,s*435,-94,83,9,21,'stal',1.06,2)
    for x in (772,810,823):
        box(x,s*441,-80,7,3,13,'tytan',.46,1)
    for x in (764,771,778):
        box(x,s*440,-23,3.8,3,2,'bialy',.15)


def _dolny_wywiew(x, y, dx, dy, n):
    """Kaseta z cofniętym dnem, żaluzjami i zamkami na krótszych bokach."""
    box(x,y,4.2,dx,dy,3.8,'tytan',.74,5)
    box(x,y,6,dx-6,dy-5,1.9,'szew',.4,3.8)
    krok = (dx-13)/n
    for j in range(n):
        x1 = x+krok*(j-(n-1)/2)
        # Łopatka pochyla się ku rufie.
        xy = [(x1+u*krok,y+v*(dy-9)) for u,v in
              ((-.24,-.5),(.38,-.5),(.38,.5),(-.24,.5))]
        plyta(xy,6.35,9.25,'ciemny',.53,[(u-1.6,v) for u,v in xy])
        box(x1-1.6,y,9.3,.24*krok,dy-13,.92,'pancerz',.18)
    for a in (-1,1):
        box(x+a*(dx/2-4),y,6.7,5,dy*.48,2.1,'pancerz',.36,1)
        cyl(x+a*(dx/2-4),y,7.87,1.46,1,'nikiel',8,b=.12)


def _dno(s):
    # Dolna krawędź wlotu pozostaje na miejscu. Pod nią bok cofa się
    # ku podłużnicy. Najgłębsze przetłoczenie wypada tuż przy nasadzie.
    czesci = sekcje[-1][-1]

    def z(y):
        return -106-.205*(438-abs(y))

    wew = [(488,232),(588,222),(659,211),(744,261),(921,261),(921,281),(488,281)]
    zew = [(488,280),(921,280),(921,286),(849,438),(604,438),(488,320)]
    wyciagnij([(x,s*y,z(280)+.49*(280-y)) for x,y in wew],
              [(x,s*y,-98.6) for x,y in OBRYS[:5]+[(938,281),(470,281)]],
              'ciemny',1.33)
    wyciagnij([(x,s*y,z(y)) for x,y in zew],
              [(x,s*y,-98.35) for x,y in [(470,280),(938,280)]+OBRYS[5:]],
              'pancerz',1.25)
    # Detale składane na wspólnej płaszczyźnie razem z pancerzem.
    poczatek = len(czesci)
    for material, p in [
        ('szary', [(491,283),(573,283),(586,339),(559,386),(491,318)]),
        ('pancerz', [(576,283),(728,283),(695,340),(589,340)]),
        ('szary', [(731,283),(820,283),(794,340),(699,340)]),
        ('jasny', [(823,283),(916,283),(892,334),(800,334)]),
        ('pancerz', [(799,337),(889,337),(867,384),(816,384),(788,364)]),
        ('szary', [(813,387),(866,387),(845,435),(757,435),(757,415)]),
        ('szary', [(783,366),(810,385),(753,413),(692,413),(692,371),(713,344),(792,344)]),
        ('pancerz', [(590,343),(710,343),(688,370),(688,413),(616,413),(566,387)]),
        ('jasny', [(568,391),(614,416),(753,416),(753,435),(607,435)]),
    ]:
        xy = [(x,s*y) for x,y in p]
        plyta(xy,-.72,1.88,'grafit',.48)
        cx,cy = (sum(q)/len(xy) for q in zip(*xy))
        plyta([(x+.017*(cx-x),y+.025*(cy-y)) for x,y in xy],1.3,3.62,material,.49)

    # Para pasów nad ukośną krawędzią odpowiada znakowi na górnym pancerzu.
    for a,b in ((498,28),(535,6.6)):
        plyta([(a,s*283.6),(a+b,s*283.6),(a+b+12,s*(a+b-179)),
               (a+12,s*(a-179))],3.2,4.07,'czerwien',.18)
    spoina([(549,s*289),(563,s*289),(576,s*336),(557,s*370)],3.73,1.08,'tytan')
    spoina([(610,s*349),(649,s*349),(663,s*365),(663,s*403)],3.73,1.2,'stal')
    spoina([(735,s*298),(768,s*298),(785,s*324)],3.76,1.21,'tytan')
    spoina([(773,s*417),(821,s*417),(839,s*398)],3.76,1.17,'stal')

    # Dwie chłodnice, właz i obejma przewodów upustowych.
    _dolny_wywiew(643,311*s,101,39,7)
    _dolny_wywiew(839,358*s,62,27,5)
    luk(732,377*s,3.52,53,43,'szary')
    panel(784,s*302,3.46,27,24,'pancerz',2.2,3)
    kratka(784,s*302,5.63,21,17,4)
    for a in (-1,1):
        box(621,s*(375+a*9.5),5.65,60,8,7.2,'ciemny',.78,2)
        y = s*(375+a*9.5)
        belka((592,y,9),(650,y,9),2.85,'tytan' if a==1 else 'rdza',10)
        for x in (597,644):
            cyl(x,y,9,3.78,5,'nikiel',10,'X',.26)
    box(626,s*375,9.63,9,34,6.8,'pancerz',.62,2)
    box(626,s*375,13.07,5,27,1.7,'jasny',.38,1.4)
    box(860,s*308,4.2,66,34,3.4,'grafit',.61,4)
    box(860,s*308,6.34,61,29,3.7,'szary',.74,4)
    box(860,s*304,8.35,37,5,1.67,'tytan',.36,1)
    lancuch(861,s*316,8.49,4,5,'led')
    lancuch(811,s*428,3.95,5,5,'bialy')
    for x,y in ((554,314),(569,383),(597,352),(671,355),(710,333),
                (713,405),(822,327),(847,394),(750,426)):
        box(x,s*y,4,7,9,2.6,'tytan',.56,1.8)
        cyl(x,s*y,5.34,1.96,1.5,'nikiel',8,b=.14)

    for i in range(poczatek,len(czesci)):
        vs, fs, mat, b = czesci[i]
        czesci[i] = [(x,y,z(y)-h) for x,y,h in vs],fs,mat,b


def skrzydlo(s,k):
    grupa(RUFA,'Ostroga rufowa '+k)
    _pokrywa(s)
    _dno(s)
    # Cofnięcie ściany przedniej zostawia miejsce na głębokie gniazdo wlotu.
    w = [(489,234),(595,221),(673,224),(743,256),(869,254),
         (873,271),(803,405),(600,405),(490,312)]
    wyciagnij([(x,s*y,-100) for x,y in w],
              [(x,s*y,_wznios(y)-10) for x,y in w],'wnetrze',2)
    _wlot(s)
    _obrzeze(s)
    for z in [-32,-51,-72,-90]:
        belka((632,s*416,z),(834,s*416,z),4,'tytan',12)
        for t in (740,806):
            cyl(t,s*416,z,6,5,'nikiel',12,'X')
        belka((492,s*320,z),(598,s*417,z),5,'stal',12)
    box(690,s*430,-55,134,41,90,'stal',3,6)
    for x,w in [(640,35),(690,58),(739,35)]:
        box(x,s*448,-54,w,13,84,'pancerz',1.5,3)
        box(x,s*455,-55,w*.81,4,68,'ciemny',.7,1.2)
        box(x,s*458,-49,w*.72,3,46,'szary',.6)
    for z in [-33,-81]:
        belka((646,s*454,z),(510,s*454,z),2,'nikiel',10,.8)
    cyl(660,s*463,-59,28,20,'tytan',20,'Y')
    box(660,s*480,-59,42,21,42,'pancerz',1.5,5)
    box(660,s*493,-59,17,11,18,'grafit',.6,2)
    belka((665,s*482,-62),(653,s*554,-85),2,'nikiel',8,.69)
    for x in (634,693):
        box(x,s*435,-109,24,47,18,'tytan',.9,2)
