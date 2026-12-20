"""Fregata Marsa. Rufowa część stępki, galeria techniczna i dolny właz."""

from math import cos, sin, tau

from kadlub_ff import dno
from stocznia import belka, box, cyl, grupa, wyciagnij


DZIAL = '06 • Stępka'


def _przekroj(x,w,z):
    a = dno(x,0)
    b = dno(x,w)
    obrys = [(w-3,a+7),(w,b-1.6),(w-5,z+3.1),(w-9,z)]
    return [(x,y,h) for y,h in obrys]+[(x,-y,h) for y,h in reversed(obrys)]


def _korpus():
    grupa(DZIAL,'Stępka • płaszcz rufowy',(345,0,-80))
    # Odcinki wchodzą pod oparcie sąsiedniej sekcji. Przed stanowiskiem
    # obronnym dno unosi się na tyle, by schować się pod jego płytą.
    for a,b,m in (
        ((170,19,-79),(217,37,-100),'pancerz'),
        ((215,36.8,-99.7),(339,38,-100),'ciemny'),
        ((337,37.7,-99.7),(443,38,-100),'pancerz'),
        ((441,37.7,-99.7),(536,18,-88),'szary')
    ):
        wyciagnij(_przekroj(*a),_przekroj(*b),m,.83)

    def nakladka(x0,x1,y0,y1,z0,z1,h,mat):
        os = [(x0,-y0,z0),(x1,-y1,z1),(x1,y1,z1),(x0,y0,z0)]
        wyciagnij([(x,y,z-h) for x,y,z in os],[(x,y,z+1) for x,y,z in os],mat,.51)

    nakladka(174,214,11,26,-80.8,-98.6,2.1,'szary')
    nakladka(446,495,26,15,-99,-92.8,2.35,'pancerz')
    nakladka(451,478,16,11,-101.1,-97.7,1.66,'szary')
    for s in (-1,1):
        # Oprawy instalacji i rygle dwóch osłon na każdej burcie.
        for x,w in ((244,46),(303,66),(366,45),(419,39)):
            box(x,32*s,-86,w,11,15,'tytan',.74,2.6)
            box(x,37*s,-86,w-4,4,11,'pancerz',.52,1.42)
            box(x,39*s,-86,w-15,1.2,3.8,'stal',.24)
            for dx in (-1,1):
                box(x+dx*(w*.5-6),38*s,-86,3.33,4,8,'szary',.41)
        for x in (296,302,308):
            box(x,39.58*s,-86,3.63,.8,1.69,'led',.1)
        belka((183,13*s,-85.7),(211,22*s,-98.3),2.3,'tytan',10)
        belka((444,21*s,-101),(491,13*s,-95),1.69,'tytan',10)


def _kanal():
    grupa(DZIAL,'Stępka • prosty kanał chłodziwa',(297,0,-99))
    box(286,0,-99.2,136,54,4.2,'grafit',.73,6)
    box(269,0,-101.7,96,26,1.65,'szew',.4,4)
    for y,r,m in ((-8,2,'rdza'),(0,3.2,'tytan'),(8,2,'stal')):
        belka((225,y,-104.4),(315,y,-104.4),r,m,12)
        for x in (230,268,306):
            cyl(x,y,-104.4,r+1.23,4,'stal',12,'X',.3)
    for x in (225,268,311):
        box(x,0,-105,6.65,33,8,'pancerz',.65,1.5)
        box(x,0,-108.9,4.3,25,1.7,'tytan',.31)
    for s in (-1,1):
        box(287,21*s,-103,133,14,9.5,'pancerz',.71,2.6)
        for x,w in ((240,34),(284,50),(332,39)):
            box(x,21*s,-107.7,w,11,2.54,'szary',.42,1.8)
            for u in (-1,1):
                cyl(x+u*(w/2-5),21*s,-109,1.38,1.3,'tytan',8,b=.15)
    # Dwie sekcje żaluzji między przewodami a pierścieniem.
    for x,w in ((336,37),(431,22)):
        box(x,0,-101,w,29,6,'tytan',.68,3)
        box(x,0,-104.4,w-2,25,3,'szew',.37,2)
        n = 6 if x==336 else 3
        for i in range(n):
            u = x+(i-(n-1)*.5)*5.3
            box(u,0,-106.5,3.36,24,4.6,'ciemny',.53,1.1)
            box(u,0,-108.7,2.2,21,1.33,'tytan',.28)


def _wlaz():
    grupa(DZIAL,'Stępka • pierścień dokowania',(387,0,-99))
    for r,z,h,m in ((30,-100.35,5,'grafit'),(27,-103.7,3.84,'pancerz'),
                    (24,-105.6,2.71,'tytan'),(21,-106.9,1.9,'szew'),
                    (15,-107.8,2.3,'stal')):
        cyl(387,0,z,r,h,m,24,b=.45)
    for i in range(8):
        a = i*tau/8
        x,y = 387+19*cos(a),19*sin(a)
        box(x,y,-107.7,6,9,3.26,'tytan',.41,1.45,a)
        if i%2==0:
            box(x,y,-109.25,2.35,4.38,1.33,'led',.16,0,a)
        else:
            cyl(x,y,-109.4,1.56,1.19,'nikiel',8,b=.15)
    for s in (-1,1):
        box(387+5.33*s,0,-109.13,9,20,1.5,'szary',.31,1.91)


def zbuduj():
    _korpus()
    _kanal()
    _wlaz()
