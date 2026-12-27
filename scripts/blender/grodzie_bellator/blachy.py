"""Blacha z instalacjami w jednej siatce. Kolory liniowe względem materiału stal."""
from math import cos, sin, tau, sqrt
from random import Random
import numpy as np

CIEN = (.023, .025, .032)
GRAFIT = (.083, .091, .105)
STAL = (.225, .238, .266)
JASNY = (.365, .357, .342)
MIEDZ = (1., 1., 1.)
LAKIER = [(.128,.130,.141),(.11,.119,.133),(.139,.15,.166),(.10,.11,.13)]
KLOSZ = (.255, .035, .028)


class Panel:
    def __init__(self, nazwa, rodzaj, wiersz, strona, cfg):
        x, y, X, Y, z, szer, wzor, *skos = wiersz
        u = np.array([X-x, (Y-y)*strona, skos[0] if skos else 0.], float)
        dl = np.linalg.norm(u)
        u /= dl
        pion = np.array([0., 0., 1.])
        bok = np.cross(pion, u)
        bok /= np.linalg.norm(bok)
        if rodzaj.startswith(('burty', 'poprzeczne')):
            v = -pion * strona
        else:
            v = -bok if rodzaj.startswith('dno') else bok
        if dl < szer:
            u, v, dl, szer = v, -u, szer, dl
        if (wzor+int(nazwa[-3:])) % 3 == 0:
            u, v = -u, -v
        self.osie = np.stack([u, v, np.cross(u, v)])
        self.poczatek = np.array([(X+x)*.5, (Y+y)*.5*strona, z])
        self.nazwa = nazwa
        self.rodzaj = rodzaj
        self.punkty, self.sciany, self.barwy = [], [], []
        self.gladkie = set()
        self.lampa = None
        r = Random(cfg['ziarno'] + int(nazwa[-3:]))
        self.zbuduj(dl, szer, wzor if strona == 1 else (wzor+r.randint(1, 4)) % 5, cfg, r)
        self.punkty = self.poczatek + np.array(self.punkty) @ self.osie

    def bryla(self, spod, gora, kolor):
        """Dwa obrysy o jednakowej liczbie wierzchołków, od spodu do lica."""
        n = len(spod)
        i = len(self.punkty)
        self.punkty.extend(spod)
        self.punkty.extend(gora)
        self.sciany.extend([list(reversed(range(i, i+n))), list(range(i+n, i+2*n))])
        for j in range(n):
            a, b = i+j, i+(j+1) % n
            self.sciany.append([a, b, b+n, a+n])
        self.barwy.extend([kolor]*(n+2))

    def skrzynia(self, x, y, z, dl, szer, h, kolor, skos=0):
        a, b = dl/2, szer/2
        k = min(skos, .8*a, .8*b)
        p = [(-a,-b),(a,-b),(a,b),(-a,b)] if not k else [
            (-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k)]
        self.bryla(*[[(x+u,y+v,w) for u,v in p] for w in (z,z+h)], kolor)

    def rura(self, tor, promien, kolor, n=6):
        # Profil w płaszczyźnie YZ, odcinki ukośne dzielą przekrój na załamaniu.
        i = len(self.punkty)
        for x,y,z in tor:
            for j in range(n):
                t = (j+.5)*tau/n
                self.punkty.append((x, y+cos(t)*promien, z+sin(t)*promien))
        self.sciany.append(list(reversed(range(i, i+n))))
        self.gladkie.update(range(len(self.sciany), len(self.sciany)+(len(tor)-1)*n))
        for _ in range(len(tor)-1):
            for j in range(n):
                a, b = i+j, i+(j+1) % n
                self.sciany.append([a,b,b+n,a+n])
            i += n
        self.sciany.append(list(range(i, i+n)))
        self.barwy.extend([kolor]*(n*(len(tor)-1)+2))

    def zbuduj(self, dl, szer, wzor, cfg, los):
        s = min(1., szer/22, dl/32)
        a, b = dl/2, szer/2
        self.polowa = np.array([a,b])
        self.blacha = los.choice(LAKIER)
        box = self.skrzynia
        # Rama montażowa jest też licem używanym w dalekim LOD.
        h = cfg['blacha']
        box(0,0,-h,dl,szer,h,self.blacha,los.uniform(1.3,3.8)*s)
        for znak in (-1,1):
            box(0,znak*(b-.85*s),-.2,dl-3*s,1.35*s,1.4*s,STAL)

        # Dwa przewody rurowe w uprzęży, ułożone na przemian z rozdzielniami.
        burta = self.rodzaj.startswith('burty')
        rury = burta or wzor in (0,1,4)
        wiazka = burta or wzor in (2,3)
        if rury:
            y = -b+5.9*s
            koniec = a-.87*s
            for yy in (y,y+3.75*s):
                self.rura([(-koniec,yy,2*s),(koniec,yy,2*s)],1.49*s,MIEDZ,7)
            for x in (-koniec,koniec):
                box(x,y+1.88*s,-.2,1.64*s,7.6*s,3.98*s,GRAFIT)
            for x in (-a*.68,a*.64):
                box(x,y+1.88*s,-.08,2*s,7.85*s,3.8*s,STAL)
        if wiazka:
            # Kable wchodzą w obejmy po obu stronach łagodnego uskoku.
            y = -b+2.7*s
            skok = (1.55 if rury else 5.2)*s
            for i in range(-1,2):
                yy = y+i*1.12*s
                self.rura([(-a,yy,1.45*s),(-.28*a,yy,1.45*s),
                           (.15*a,yy+skok,1.45*s),(a,yy+skok,1.45*s)],.53*s,CIEN,4)
            for x in (-a*.51,a*.48):
                box(x,y+(skok if x>0 else 0),-.08,1.63*s,3.95*s,2.4*s,STAL)

        # Właz rewizyjny lub rozdzielnia z cofniętym licem, śrubami i uszczelką.
        y = (b+(-b+12*s if rury else -b+10*s))*.5
        wys = szer-(15 if rury else 13)*s
        x,w = -.37*a,.89*a
        if not burta:
            box(x,y,-.04,w,wys,.57*s,CIEN)
            box(x,y,.5*s,w-1.2*s,wys-1.25*s,.78*s,STAL if wzor==2 else GRAFIT,1.5*s)
            if wzor==0:
                box(x,y,1.28*s,w*.39,1.47*s,.97*s,STAL)
                box(x,y,2.2*s,1.7*s,wys*.61,.87*s,JASNY)
            elif wzor==4:
                for i in range(-1,2):
                    box(x+i*w*.14,y,1.25*s,.83*s,wys*.75,.74*s,CIEN)
            else:
                for znak in (-1,1):
                    box(x+znak*.36*w,y,1.26*s,.9*s,.9*s,.38*s,CIEN)
        else:
            box(x,y,-.06,w,wys,.74*s,GRAFIT)
            if s>.81:
                for znak in (-1,1):
                    box(x+znak*.43*w,y-.36*wys,.67*s,.94*s,.94*s,.41*s,STAL)
        if burta or wzor in (1,3):
            # Szeroka ukośna belka z wąskim błyszczącym grzbietem.
            x1,x2 = -.30*a,.48*a
            y1,y2 = -b+1.2*s,b-1.2*s
            z = (4.3 if rury else 2.45)*s
            for xx,yy in ((x1,y1),(x2,y2)):
                box(xx,yy,0,5.4*s,2*s,z+.1,STAL)
            for sz,lo,hi,kolor in ((2.65,z,z+1.35*s,STAL),(2.18,z+1.34*s,z+1.62*s,GRAFIT)):
                k = sz*s
                self.bryla(*[[(x1-k,y1,h),(x1+k,y1,h),(x2+k,y2,h),(x2-k,y2,h)]
                              for h in (lo,hi)],kolor)

        # Lampa z ciemnym kloszem, dwiema podłużnicami i trzema prętami ochronnymi.
        nr = self.nazwa[-3:]
        if (burta or wzor in (0,2,4)) and s > .62 and nr not in cfg['bezLamp'] and not self.rodzaj.startswith(('druga','poprzeczne')):
            x,y = (-min(.62*a,.81*a-4.5*s) if burta else .57*a), b-4.8*s
            if burta and b>11:
                y -= 1.65*s
            x,y = cfg['pozycjeLamp'].get(nr, (x,y))
            box(x,y,-.1,9*s,4.35*s,(2.05 if burta else 1.33)*s+.1,CIEN)
            z = 2*s if burta else 1.25*s
            self.rura([(x-3.68*s,y,z),(x+3.68*s,y,z)],1.84*s,KLOSZ,8)
            for znak in (-1,1):
                box(x,y+znak*1.15*s,z+1.5*s,8.4*s,.31*s,.37*s,STAL)
            for i in (-1,0,1):
                box(x+i*3.35*s,y,z+1.75*s,.44*s,3.82*s,.41*s,GRAFIT)
            self.lampa = dict(nazwa=self.nazwa,
                punkt=(self.poczatek+np.array([x,y,z+2.31*s])@self.osie).round(3).tolist(),
                kierunek=((self.osie[2]-1.5*self.osie[1])/sqrt(3.25)).round(6).tolist())
