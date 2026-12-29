"""Pomiar powierzchni pancerza z gotowych GLB w Blenderze. Pomijamy broń i osprzęt."""
import sys
from pathlib import Path
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from uklad import glb, ZRODLO, CEL, PRACA, KAT, czytaj, uklad


def drzewo(siatki):
    punkty, trojkaty = [], []
    od = 0
    for p,t in siatki:
        punkty.append(p)
        trojkaty.append(t+od)
        od += len(p)
    return BVHTree.FromPolygons(np.concatenate(punkty).tolist(),np.concatenate(trojkaty).tolist(),all_triangles=True)


def pancerz(krok):
    v,_ = glb.obiekty(ZRODLO/'pancernik-tn-plyty.glb',trojkaty=True)
    klasy = {p['nazwa']:p['klasa'] for p in czytaj(ZRODLO/'plyty.json')['obiekty']}
    kadlub = {n:m for n,m in v.items() if n.startswith(
        ('plyta__','czesc__burta','czesc__czolo-zeba','czesc__poklad-denny'))}
    s = drzewo((m['P'],m['T']) for m in kadlub.values())
    rodzaj = [klasy[n] for n,m in kadlub.items() for _ in m['T']]
    # Wierzch dna widziany przez otwór nie jest pokładem. Podobnie kanty płyt
    # pokładu i dna ani ściany nadbudówki nie są burtą.
    burta = {'burta','burta-dolna','burta-kila','listwa','polac','sciana','czolo-zeba'}
    powierzchnie = {'lewa':burta, 'prawa':burta, 'dno':{'dno','poklad-denny'},
                    'poklad':{'poklad','nadbudowka','polac','obrzeze'}}
    # Środek każdego pola widzianego z zewnątrz. Dominująca oś normalnej
    # wyznacza przynależność do powierzchni, 1/cos przywraca pole pochyłości.
    for os, znak, nazwa in [(1,1,'lewa'),(1,-1,'prawa'),(2,1,'poklad'),(2,-1,'dno')]:
        u = 3-os
        kierunek = [0,0,0]
        kierunek[os] = -znak
        start = [0,0,0]
        start[os] = znak*330
        probki = []
        for x in np.arange(-320+krok*.5,320,krok):
            start[0] = x
            dl = 210 if os==2 else 115
            for y in np.arange(-dl+krok*.5,dl,krok):
                start[u] = y
                p,n,t,_ = s.ray_cast(start,kierunek)
                if p is None or rodzaj[t] not in powierzchnie[nazwa] or abs(n[os]) < max(abs(n[0]),abs(n[u])):
                    continue
                if n[os]*znak < 0:
                    n.negate()
                probki.append((*p,*n,krok*krok/abs(n[os])))
        yield nazwa,np.array(probki),kierunek


def pomiar(s, widoki):
    wyniki = {}
    for nazwa, dane, kierunek in widoki:
        pole = dane[:,6]
        po_osi = np.array([s.ray_cast(p,kierunek,30)[0] is not None for p in dane[:,:3].tolist()])
        po_normalnej = np.array([s.ray_cast(p,n,30)[0] is not None for p,n in zip(dane[:,:3].tolist(),(-dane[:,3:6]).tolist())])
        typ = 'burty' if nazwa in ('lewa','prawa') else nazwa
        wyniki[typ] = wyniki.get(typ,0) + np.array([pole.sum(),pole[po_osi].sum(),pole[po_normalnej].sum()])
    for k,(A,B,C) in wyniki.items():
        print(f'{k}: pole {A:.0f} j², wzdłuż osi {100*B/A:.2f}%, po normalnej {100*C/A:.2f}%')
    return wyniki


def z_glb(plik):
    v,_ = glb.obiekty(plik,trojkaty=True)
    return drzewo((m['P'],m['T']) for n,m in v.items() if n.startswith('czesc__grodz-'))


def same_blachy(s):
    # Osobna próba bez osprzętu. Pierwsze 10 ścian to dwa ośmiokąty
    # i ich boki. Za osprzętem zaczynają się zagięte skrzydła.
    panele,bledy = uklad(czytaj(KAT/'nastawy.json'))
    if bledy:
        raise ValueError(bledy)
    siatki = []
    for p in panele:
        if p.lampa and s.ray_cast(p.lampa['punkt'],p.osie[2],16)[0] is not None:
            raise ValueError(f'Grodź zasłania oprawę {p.nazwa}')
        sciany = p.sciany[:10]+p.sciany[p.detale:]
        t = np.array([[f[0],a,b] for f in sciany for a,b in zip(f[1:],f[2:])])
        siatki.append((p.punkty,t))
    return drzewo(siatki)


def sprawdz(wyniki):
    for gdzie,prog in [('burty',.8),('poklad',.65),('dno',.65)]:
        pole,po_osi,po_normalnej = wyniki[gdzie]
        if min(po_osi,po_normalnej) < prog*pole:
            raise ValueError(f'{gdzie} poniżej {100*prog:.0f}% pokrycia')


if __name__ == '__main__':
    widoki = list(pancerz(.5))
    for k in [PRACA/'przed-poprawkami',CEL]:
        plik = k/(CEL.name+'-plyty.glb')
        if k != CEL and not plik.exists():
            continue
        print(plik)
        s = z_glb(plik)
        wyniki = pomiar(s,widoki)
        if k == CEL:
            sprawdz(wyniki)
            print('Same blachy z generatora, bez osprzętu')
            sprawdz(pomiar(same_blachy(s),widoki))
