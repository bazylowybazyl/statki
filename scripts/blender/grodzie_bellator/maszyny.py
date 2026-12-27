"""Moduły Bellatora. Jedna siatka i wspólne mocowania na maszynę lub odcinek tunelu."""
from collections import Counter
from math import cos, sin, tau
import numpy as np
from blachy import Panel, CIEN, GRAFIT, STAL, JASNY, MIEDZ

# Barwy liniowe. Nazwy materiałów są też dostępne w partiach GLB.
EMISJE = {
    'reaktor': ('szczelinyReaktora', (.02,.66,1.)),
    'kondensator': ('szynyKondensatora', (.43,.11,1.)),
    'paliwo': ('wskaznikPaliwa', (.025,1.,.51)),
    'tempest': ('podajnikTempesta', (1.,.37,.024)),
    'rakiety': ('kasetaRakiet', (1.,.042,.085)),
    'tunel': ('oknaTunelu', (1.,.81,.34)),
}
MOSIADZ = (.97,.61,.22)


class Maszyna(Panel):
    def __init__(self,m,nr):
        self.rodzaj = m['rodzaj']
        self.nazwa = f'czesc__modul-{self.rodzaj}-{nr:03d}'
        self.poczatek = np.array(m['srodek'],float)
        self.punkty,self.sciany,self.barwy = [],[],[]
        self.gladkie = set()
        self.lampa = None
        self.dane = dict(obiekt=self.nazwa,rodzaj=self.rodzaj,srodek=m['srodek'],wymiary=m['wymiary'])
        if 'gniazdo' in m:
            self.dane['gniazdo'] = m['gniazdo']
        self.swiatlo = EMISJE[self.rodzaj][1]
        getattr(self,self.rodzaj)(m)
        # Każda bryła ma lokalny układ od -1 do 1. Przeliczamy przed triangulacją.
        p = np.array(self.punkty)
        assert np.max(np.abs(p))<=1.00001, (self.nazwa,np.max(np.abs(p),axis=0))
        if m['ksztalt']=='walec':
            assert np.max(np.linalg.norm(p[:,1:],axis=1))<=1.00001
        self.punkty = self.poczatek + p*(np.array(m['wymiary'])/2)

    def wal(self,x,X,y,z,r,R,kolor,n=10,os=0):
        """Ścięty stożek wzdłuż X lub po cyklicznej permutacji osi."""
        def okrag(a,b):
            return [np.roll((a,y+b*cos(tau*j/n),z+b*sin(tau*j/n)),os) for j in range(n)]
        k = len(self.sciany)
        self.bryla(okrag(x,r),okrag(X,R),kolor)
        self.gladkie.update(range(k+2,k+2+n))

    def tocz(self,profil,y,z,n,os=0):
        """Wspólne krawędzie na załamaniach profilu, bez denek w środku bryły."""
        k = len(self.punkty)
        self.sciany.append(list(reversed(range(k,k+n))))
        self.barwy.append(profil[0][2])
        for i,(x,r,kolor) in enumerate(profil):
            for j in range(n):
                t = j*tau/n
                self.punkty.append(np.roll((x,y+r*cos(t),z+r*sin(t)),os))
            if i:
                for j in range(n):
                    a,b = k+j,k+(j+1)%n
                    self.gladkie.add(len(self.sciany))
                    self.sciany.append([a,b,b+n,a+n])
                    self.barwy.append(kolor)
                k += n
        self.sciany.append(list(range(k,k+n)))
        self.barwy.append(profil[-1][2])

    def obrecz(self,x,X,r,R,kolor,n=24):
        # Pierścień z otwartym kanałem, dwa czoła z normalnymi płaskimi.
        k = len(self.punkty)
        for a,b in [(x,R),(X,R),(X,r),(x,r)]:
            ry,rz = (b,b) if np.isscalar(b) else b
            self.punkty.extend((a,ry*cos(tau*j/n),rz*sin(tau*j/n)) for j in range(n))
        for i in range(4):
            a,b = k+i*n,k+(i+1)%4*n
            for j in range(n):
                e = (j+1)%n
                if i%2==0:
                    self.gladkie.add(len(self.sciany))
                self.sciany.append([a+j,a+e,b+e,b+j])
                self.barwy.append(kolor)

    def pas(self,kat,x,dl,r,szer,h,kolor):
        k = len(self.punkty)
        self.skrzynia(x,0,r,dl,szer,h,kolor)
        for i in range(k,len(self.punkty)):
            a,b,c = self.punkty[i]
            self.punkty[i] = a,b*cos(kat)-c*sin(kat),b*sin(kat)+c*cos(kat)

    def reaktor(self,m):
        # Eliptyczny kanał z ceramiczną izolacją wokół niezależnego tunelu.
        kanal = np.array(m['kanal'])/m['wymiary'][1:]
        self.obrecz(-1,1,kanal,.78,GRAFIT,32)
        self.obrecz(-.84,.84,.775,.872,CIEN,32)
        for x in (-.975,.765):
            self.obrecz(x,x+.21,.755,.982,STAL,32)
            self.obrecz(x+.045,x+.155,.979,1.,GRAFIT,32)
        for x in (-.734,.65):
            self.obrecz(x,x+.084,.87,.96,MIEDZ,32)
        for j in range(16):
            t = j*tau/16
            self.pas(t,0,1.33,.838,.246,.111,GRAFIT)
            self.pas(t,0,1.14,.944,.12,.018,CIEN)
            self.pas(t,0,1.08,.96,.066,.016,self.swiatlo)
            for x in (-.944,.942):
                self.pas(t,x,.06,.956,.128,.04,JASNY)

    def kondensator(self,m):
        self.wal(-.96,.96,0,0,.37,.37,CIEN,12)
        for j in range(6):
            a = tau*j/6
            y,z = .62*cos(a),.62*sin(a)
            self.wal(-.88,.88,y,z,.292,.292,STAL,12)
            self.wal(-.68,.68,y,z,.30,.30,GRAFIT,12)
            self.wal(-1,1,y,z,.14,.14,MIEDZ,8)
            self.pas(a-tau/4,0,1.46,.88,.13,.048,self.swiatlo)
        for x in (-.81,.71):
            self.obrecz(x,x+.1,.82,.98,STAL,18)
        for j in range(6):
            self.pas(j*tau/6,0,1.96,.8,.115,.16,GRAFIT)
            self.pas(j*tau/6,0,1.86,.956,.068,.025,MIEDZ)

    def paliwo(self,m):
        # Płaszcz z wypukłymi dennicami, dwie opaski, przewód i koło zaworu.
        profil = [(-.98,.49),(-.93,.69),(-.81,.84),(-.68,.884),(.64,.884),(.755,.84),(.84,.69),(.88,.49)]
        self.tocz([(x,r,(.16,.27,.25)) for x,r in profil],0,0,16)
        for x in (-.64,.52):
            self.obrecz(x,x+.12,.866,.956,STAL,16)
        self.wal(-.79,.758,.41,.8,.067,.067,MIEDZ)
        self.wal(-.19,.19,.41,.8,.087,.087,GRAFIT)
        self.wal(-1,-.96,0,0,.38,.38,STAL)
        self.wal(.86,.91,0,0,.36,.36,GRAFIT,12)
        self.wal(.89,1,0,0,.105,.105,STAL,8)
        self.obrecz(.947,.992,.33,.41,MIEDZ,12)
        for a in range(3):
            self.pas(a*tau/3,.97,.033,.07,.07,.3,MIEDZ)
        for a in (0,tau/4,tau/2,3*tau/4):
            self.pas(a,0,.63,.831,.21,.068,GRAFIT)
            for j in (-1,0,1):
                self.pas(a,j*.134,.086,.896,.11,.025,self.swiatlo)

    def tempest(self,m):
        box = self.skrzynia
        box(0,0,-1,2,2,.19,GRAFIT,.08)
        for y in (-.95,.95):
            box(0,y,-.92,1.98,.1,.51,STAL)
            for x in (-.94,0,.94):
                box(x,y,-.48,.093,.092,1.05,STAL)
            box(0,y,.51,1.96,.08,.12,MIEDZ)
        for y in (-.43,.43):
            for x in (-.71,-.25,.21,.67):
                self.tocz([(-.86,.197,MOSIADZ),(.24,.197,MOSIADZ),(.407,.21,STAL),
                           (.435,.18,MIEDZ),(.70,.042,MIEDZ)],x,y,8,2)
        for x in (-.945,.94):
            box(x,0,-.8,.11,1.84,1.1,GRAFIT)
        box(0,0,-.83,1.96,.2,1.7,CIEN)
        # Szyna transportowa kończy się głowicą podajnika od strony studni wieży.
        box(0,0,.81,1.94,.26,.115,STAL)
        dx,dy,dz = 2*(m['os']-self.poczatek)/m['wymiary']
        x = np.clip(dx,-.72,.72)
        y = dy*np.sign(dz)
        for u in (-.78,-.47,-.16,.16,.47,.78):
            if abs(u-x)>.36:
                box(u,0,.91,.21,.145,.05,self.swiatlo)
        box(x,y/2,.67,.536,.42+abs(y),.27,GRAFIT,.08)
        self.wal(.93,.991,x,y,.19,.19,MIEDZ,10,2)
        self.wal(.959,1,x,y,.123,.123,CIEN,10,2)
        for bok in (min(0,y)-.242,max(0,y)+.242):
            self.wal(x-.21,x+.21,bok,.823,.096,.096,STAL,8)
        if dz<0:
            self.punkty = [(x,-y,-z) for x,y,z in self.punkty]

    def rakiety(self,m):
        box = self.skrzynia
        box(0,0,-1,2,2,.18,GRAFIT,.14)
        for y in (-.96,.96):
            for x in (-.69,.55):
                box(x,y,-.89,.145,.08,1.64,GRAFIT)
        for y in (-.945,-.31,.31,.945):
            box(0,y,-.88,2,.095,1.57,STAL)
            box(0,y,.68,1.87,.08,.16,GRAFIT)
        for y in (-.63,0,.63):
            box(0,y,-.82,1.95,.48,.96,CIEN)
            self.wal(-.96,.52,y,.38,.25,.25,JASNY,10)
            self.wal(-.86,-.73,y,.38,.27,.27,GRAFIT,10)
            self.wal(.31,.43,y,.38,.261,.261,self.swiatlo,10)
            self.wal(.52,.98,y,.38,.246,.018,(.69,.048,.044),10)
            for x in (-.76,-.56):
                box(x,y,.58,.12,.06,.36,STAL)
        for x in (-.96,.96):
            box(x,0,-.84,.08,2,1.22,GRAFIT)

    def tunel(self,m):
        self.wal(-.986,.986,0,0,.844,.844,GRAFIT,12)
        # Kołnierze i rygle dwóch śluz. Szczelina między sąsiednimi segmentami.
        for x in (-.998,-.46,.43,.928):
            self.obrecz(x,x+.07,.81,1.,STAL,12)
        for x in (-.989,.989):
            self.skrzynia(x,0,-.715,.016,.18,1.43,STAL)
            self.skrzynia(x,0,-.085,.019,.96,.17,MIEDZ)
        for a in (0,tau/4,tau/2,3*tau/4):
            for x in (-.72,0,.7):
                self.pas(a,x,.39,.78,.62,.086,CIEN)
                self.pas(a,x,.34,.85,.425,.048,self.swiatlo)
        for a in (tau/8,5*tau/8):
            self.pas(a,0,1.965,.836,.1,.105,MIEDZ)


def maszyny(cfg,obiekty):
    osie = {o['nazwa']:o['transformacja']['poczatek'] for o in obiekty if 'transformacja' in o}
    # Sprawdź najdalszy narożnik tunelu względem wielokąta kanału.
    reaktor = next(m for m in cfg['rezerwacje'] if m['rodzaj']=='reaktor')
    tunel = next(m for m in cfg['rezerwacje'] if m['rodzaj']=='tunel')
    delta = np.abs(np.array(tunel['srodek'])-reaktor['srodek'])
    naroznik = 2*delta[1:] + tunel['wymiary'][1:]
    if np.linalg.norm(naroznik/reaktor['kanal'])>=cos(tau/64):
        raise ValueError('Tunel nie mieści się w kanale reaktora')
    liczniki = Counter()
    for m in cfg['rezerwacje']:
        if 'gniazdo' in m:
            odleglosc = np.array(osie[m['gniazdo']])-m['srodek']
            if (np.abs(odleglosc[:2])>np.array(m['wymiary'][:2])/2).any():
                raise ValueError(f"Oś gniazda poza magazynem {m['nazwa']}")
        n = m.get('segmenty',1)
        for i in range(n):
            czesc = dict(m,srodek=m['srodek'].copy(),wymiary=m['wymiary'].copy())
            czesc['wymiary'][0] /= n
            czesc['srodek'][0] += (i-(n-1)/2)*czesc['wymiary'][0]
            liczniki[m['rodzaj']] += 1
            if m['rodzaj']=='tempest':
                czesc['os'] = osie[m['gniazdo']]
            yield Maszyna(czesc,liczniki[m['rodzaj']])
