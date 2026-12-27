"""Przebudowa instalacji starego modelu tylko w kopii GLB. Zachowujemy numery obiektów."""
from types import SimpleNamespace
import numpy as np
from uklad import glb, pole, wnetrze


def uloz(lo,hi,strefy,o,g):
    # Wsuń szafę na wolną stronę przedziału. Zachowaj możliwie duży gabaryt,
    # przy ciasnym przejściu zwęź wzdłuż pojedynczej osi.
    c,r = (lo+hi)/2,(hi-lo)/2
    bliskie = [m for m in strefy if (abs(c-m[0]) < m[1]+r+32).all()]
    opcje = []
    for skala in (1.,.88,.72,.56,.4,.25):
        a = r*skala
        opcje.append((c,a))
        for s,b in bliskie:
            for j in range(3):
                for znak in (-1,1):
                    koniec = s[j]+znak*b[j]
                    x = c.copy()
                    x[j] = koniec+znak*a[j]
                    opcje.append((x,a))
                    polowa = (znak*(c[j]-koniec)+a[j])/2
                    if a[j]*.35 < polowa < a[j]:
                        h = a.copy()
                        h[j] = polowa
                        x = c.copy()
                        x[j] = koniec+znak*polowa
                        opcje.append((x,h))
    C,R = np.array(opcje).transpose(1,0,2)
    ok = np.linalg.norm(C-c,axis=1)<32
    for s,b in bliskie:
        ok &= np.any(abs(C-s)+.0001>=R+b,axis=1)
    koszt = np.linalg.norm(C-c,axis=1) + 1.1*np.linalg.norm(R-r,axis=1)
    for i in np.argsort(koszt):
        if not ok[i]:
            continue
        x,h = C[i],R[i]
        L,U = np.floor((np.array([x-h,x+h])-o)/wnetrze.H_WOKSEL).astype(int)
        if g[tuple(slice(l,u+1) for l,u in zip(L,U))].min()>=3:
            return h/r,x-c*h/r
    raise ValueError(f'Brak miejsca na osprzęt przy {c}')


def przebuduj(model,buf,cfg):
    wezly = {n['name']:n for n in model['nodes']}
    def siatka(n):
        return model['meshes'][wezly[n]['mesh']]

    def dane(p,klucz):
        return glb.akcesor(model,buf,p['attributes'][klucz])

    def zapisz(p,P,N):
        dane(p,'POSITION')[:] = P
        dane(p,'NORMAL')[:] = N
        a = model['accessors'][p['attributes']['POSITION']]
        a.update(min=P.astype('<f4').min(0).tolist(),max=P.astype('<f4').max(0).tolist())

    # Piasty włącz do istniejącej klatki. Na grzbiecie zostają wyłącznie
    # zewnętrzne obręcze, miedź i świecące szczeliny. Nie są komorą trafień.
    zmiany = {}
    for i in (1,2):
        n = f'czesc__rdzen-{i:03d}'
        wspornik = f'czesc__osprzet-{9+i:03d}'
        korona = f'czesc__osprzet-grzbiet-{i:03d}'
        M = glb.macierz(wezly[n])
        mesh = siatka(n)
        for p in mesh['primitives'][:]:
            if model['materials'][p['material']]['name'] in ('maszynownia','stal'):
                zapisz(p,dane(p,'POSITION')@M[:3,:3].T+M[:3,3],dane(p,'NORMAL')@M[:3,:3].T)
                mesh['primitives'].remove(p)
                siatka(wspornik)['primitives'].append(p)
        wezly[n]['name'] = mesh['name'] = korona
        zmiany[n] = korona
        zmiany[wspornik] = wspornik

    o,g = pole()
    strefy = [(np.array(m['srodek']),np.array(m['wymiary'])/2+.5) for m in cfg['rezerwacje']]
    for n,node in wezly.items():
        if not n.startswith(('czesc__system-', 'czesc__osprzet-')):
            continue
        if n in zmiany:
            continue
        mesh = siatka(n)
        prim = mesh['primitives']
        P = glb.na_okret(np.concatenate([dane(p,'POSITION') for p in prim]))
        lo,hi = P.min(0),P.max(0)
        if not any((lo<c+h).all() and (hi>c-h).all() for c,h in strefy):
            continue
        assert 'rotation' not in node and 'translation' not in node
        if n.startswith('czesc__osprzet-'):
            # Dolna krawędź bębnów podłużnicy ustępuje tunelowi.
            tunel = next(m for m in cfg['rezerwacje'] if m['rodzaj']=='tunel')
            dol = tunel['srodek'][2]+tunel['wymiary'][2]/2+.45
            if lo[2]>=dol:
                continue
            for p in prim:
                V = dane(p,'POSITION').copy()
                V[:,1] = np.where(V[:,1]<0,V[:,1]*dol/lo[2],V[:,1])
                zapisz(p,V,dane(p,'NORMAL'))
        else:
            skala,offset = uloz(lo,hi,strefy,o,g)
            for p in prim:
                N = dane(p,'NORMAL')/skala[[0,2,1]]
                V = dane(p,'POSITION')*skala[[0,2,1]]+offset[[0,2,1]]*[1,1,-1]
                zapisz(p,V,N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1.e-8))
        zmiany[n] = n

    wynik = {}
    for n,nowa in zmiany.items():
        M = glb.macierz(wezly[n])
        tris = []
        for p in siatka(n)['primitives']:
            P = glb.na_okret(dane(p,'POSITION')@M[:3,:3].T+M[:3,3])
            tris.append(P[glb.akcesor(model,buf,p['indices']).reshape(-1,3)])
        T = np.concatenate(tris)
        P = np.unique(T.reshape(-1,3),axis=0)
        a,b,c = T.transpose(1,0,2)
        A = np.linalg.norm(np.cross(b-a,c-a),axis=1).sum()/2
        V = abs((np.cross(a,b)*c).sum()/6)
        wynik[n] = SimpleNamespace(nazwa=nowa,punkty=P,poczatek=P.mean(0),pole=A,objetosc=V,trojkaty=len(T))
    return wynik


def popraw_dane(d,zmiany,wezly,mocowania):
    for ob in d['obiekty']:
        a = zmiany.get(ob['nazwa'])
        if a is None:
            continue
        klasa = 'osprzet' if ob['klasa']=='rdzen' else ob['klasa']
        opis = d['rodzajeCzesci'][klasa]
        m = mocowania(a,wezly,d['progMocowania'],odstep=2)
        ob.update(nazwa=a.nazwa,klasa=klasa,obiektSceny=a.nazwa,
                  srodek=a.poczatek.round(3).tolist(),trojkaty=a.trojkaty,
                  pudlo=dict(min=a.punkty.min(0).round(3).tolist(),max=a.punkty.max(0).round(3).tolist()),
                  pole=round(float(a.pole)/2,2),poleSiatki=round(float(a.pole),2),
                  objetosc=round(float(a.objetosc),2),masa=round(float(a.objetosc)*opis['gestosc'],2),
                  wytrzymaloscMocowania=opis['mocowanie'],mocowania=m,mocowaniaWazne=len(m),wezlyRozne=len(m))
    d['rodzajeCzesci'].pop('rdzen')
    l = d['liczby']
    w = l['wgKlas']
    usuniete = w.pop('czesc:rdzen')
    for k in ('obiekty','trojkaty'):
        w['czesc:osprzet'][k] += usuniete[k]
    l['mocowania'] = sum(len(o['mocowania']) for o in d['obiekty'])
    l['mocowaniaWazne'] = sum(o['mocowaniaWazne'] for o in d['obiekty'])
