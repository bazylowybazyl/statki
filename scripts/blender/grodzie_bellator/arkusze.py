"""Zagięte skrzydła arkuszy. Wspólny kontur z pola wnętrza, rozkrój między ręcznie rozmieszczone panele."""
import numpy as np


def obrys(o, g, h, cfg):
    # Jeden punkt w oczku przeciętym przez izopowierzchnię, średnia przecięć
    # dwunastu krawędzi. Przy załamaniach burty dochodzi płytszy kołnierz.
    grid = np.stack(np.meshgrid(*[np.arange(0,n,s) for n,s in zip(g.shape,cfg['oczka'])],indexing='ij'),axis=-1)
    X = (grid+.5)*h+o
    b = np.clip((np.abs(X[...,1])-68)/40,0,1)
    r = np.clip((np.abs(X[...,2])-15)/11,0,1)
    pole = g[tuple(np.moveaxis(grid,-1,0))].astype(float)
    konce = np.clip((np.abs(X[...,0])-209)/50,0,1)
    kil = np.clip((np.abs(X[...,2])-31)/11,0,1)
    brzeg = np.maximum(b,np.maximum(konce,kil))
    pole -= cfg['cofniecie'] - brzeg*cfg['rant'] - brzeg*r*cfg['skos']
    idx = np.arange(pole.size).reshape(pole.shape)
    P = np.zeros((pole.size,3))
    ile = np.zeros(pole.size,int)
    sciany = []
    for k in range(3):
        i = np.where((pole>=0)!=(np.roll(pole,-1,k)>=0))
        j = list(i)
        j[k] = j[k]+1
        t = pole[i]/(pole[i]-pole[tuple(j)])
        p = X[i]+(X[tuple(j)]-X[i])*t[:,None]
        st = np.array(idx.strides)//idx.itemsize
        u,v = st[(k+1)%3],st[(k+2)%3]
        q = idx[i][:,None]-np.array([0,u,u+v,v])
        q[pole[i]<0] = q[pole[i]<0,::-1]
        sciany.append(q)
        np.add.at(P,q,p[:,None,:])
        np.add.at(ile,q,1)
    I = ile>0
    pp = P[I]/ile[I,None]
    ff = (np.cumsum(I)-1)[np.concatenate(sciany)]
    return pp,np.concatenate([ff[:,[0,1,2]],ff[:,[0,2,3]]])


def normalne(p, t):
    a,b,c = p[t].transpose((1,0,2))
    n = np.cross(b-a,c-a)
    w = np.zeros_like(p)
    for i in range(3):
        np.add.at(w,t[:,i],n)
    return w/np.maximum(np.linalg.norm(w,axis=1,keepdims=True),1.e-8)


def wyprofiluj(p,t,panele):
    # Lico technologiczne ma własne mocowania. Odegnij skrzydło pod nie,
    # by na powierzchni pozostały odsłonięte skrzynki i przewody.
    w = normalne(p,t)
    ruch = np.zeros_like(p)
    maxD = np.zeros(len(p))
    for panel in panele:
        if panel.rodzaj.startswith(('druga','poprzeczne')):
            continue
        n = panel.osie[2]
        x = (p-panel.poczatek)@panel.osie.T
        d = np.maximum(0,np.abs(x[:,:2])-panel.polowa)
        k = np.linalg.norm(d,axis=1)
        ile = np.clip((9.5-k)/7.5,0,1)*(x[:,2]+1.25)
        I = (w@n>.45)&(x[:,2]<18)&(ile>maxD)
        ruch[I] = -ile[I,None]*n
        maxD[I] = ile[I]
    return p+ruch


def wykroj(p,t,panele,cfg):
    # Jedna ściana należy do jednego panelu. Granice dwóch arkuszy mają
    # wspólne wierzchołki w spoczynku, lecz rozdzielają się przy wyrwaniu.
    s = p[t].mean(axis=1)
    w = normalne(p,t)[t].mean(axis=1)
    najblizszy = np.full(len(s),np.inf)
    ob = np.zeros(len(s),int)
    for i,panel in enumerate(panele):
        if panel.rodzaj.startswith(('druga','poprzeczne')):
            continue
        x = (s-panel.poczatek)@panel.osie.T
        d = np.maximum(0,np.abs(x[:,:2])-panel.polowa*.65)
        koszt = np.sum(d*d,axis=1)+x[:,2]**2+180*(1-w@panel.osie[2])
        I = koszt<najblizszy
        ob[I] = i
        najblizszy[I] = koszt[I]
    # Na wylotach dysz zostaw otwarte przejście. Dalekie skrawki blachy
    # odrywałyby się razem z grodzią z sąsiedniego przedziału.
    ob[najblizszy>cfg['zasieg']**2] = -1
    return ob


def zamknij(panel,p,q,t):
    # Zewnętrzna i tylna ścianka, zamknięte boki blachy wzdłuż szwów.
    i,ind = np.unique(t,return_inverse=True)
    k = len(panel.punkty)
    n = len(i)
    lico = ind.reshape(-1,3)+k
    # Lekko zwężony spód rozsuwa boki sąsiednich blach pod wspólnym szwem.
    spod = q[i] + .0015*(panel.poczatek-q[i])
    panel.punkty = np.concatenate((panel.punkty,p[i],spod))
    panel.gladkie.update(range(len(panel.sciany), len(panel.sciany)+2*len(lico)))
    panel.sciany.extend(lico.tolist())
    panel.sciany.extend((lico[:,::-1]+n).tolist())
    panel.barwy.extend([panel.blacha]*(2*len(lico)))
    brzeg = set()
    for a,b,c in lico.tolist():
        for u,v in ((a,b),(b,c),(c,a)):
            if (v,u) in brzeg:
                brzeg.remove((v,u))
            else:
                brzeg.add((u,v))
    for a,b in sorted(brzeg):
        panel.sciany.append([b,a,a+n,b+n])
        panel.barwy.append(panel.blacha)


def wolne(p,moduly,przeswit):
    ok = np.ones(len(p),bool)
    for m in moduly:
        c,d = np.array(m['srodek']), np.array(m['wymiary'])/2
        h = d+przeswit
        i = np.flatnonzero(np.all(np.abs(p-c)<=h,axis=1))
        if not len(i):
            continue
        if m['ksztalt']=='walec':
            i = i[np.sum(((p[i,1:]-c[1:])/h[1:])**2,axis=1)<=1]
        elif m['ksztalt']=='elipsoida':
            i = i[np.sum(((p[i]-c)/h)**2,axis=1)<=1]
        ok[i] = False
    return ok


def probki_scian(p):
    # Każdy punkt trójkąta leży do 0,75 j. od próbki.
    dl = np.max(np.sum((p - np.roll(p, 1, axis=1))**2, axis=2), axis=1)**.5
    k = np.maximum(1,np.ceil(dl/.75).astype(int))
    for n in np.unique(k):
        a,b = np.triu_indices(n+1)
        w = np.stack([n-b,a,b-a], axis=1)/n
        i = np.flatnonzero(k==n)
        yield i, w@p[i]


def rozwin(panele,o,g,h,moduly,cfg):
    p,t = obrys(o,g,h,cfg)
    p = wyprofiluj(p,t,panele)
    q = p-normalne(p,t)*cfg['blacha']
    def wewnatrz(x):
        i = np.floor((x-o)/h).astype(int)
        return (g[tuple(i.T)]>=3) & wolne(x,moduly,cfg['przeswit']+.75)
    t = t[(wewnatrz(p)&wewnatrz(q))[t].all(axis=1)]
    # Odetnij fragmenty kolidujące z modułami, także gdy jedynie krawędź
    # skrzydła przecina ich obrys. Wokół wycięć zamknij cienki rant.
    ok = np.ones(len(t),bool)
    lo = np.minimum(p,q)[t].min(axis=1)
    hi = np.maximum(p,q)[t].max(axis=1)
    for m in moduly:
        c = np.array(m['srodek'])
        r = np.array(m['wymiary'])/2+cfg['przeswit']+1
        I = np.flatnonzero(ok & np.all((lo<c+r)&(hi>c-r),axis=1))
        if not len(I):
            continue
        a,b = np.triu_indices(30)
        w = np.stack((a,b-a,29-b),axis=1)/29
        for strona in (p,q,(p+q)*.5):
            probki = (w@strona[t[I]]).reshape(-1,3)
            ok[I] &= wolne(probki,[m],cfg['przeswit']+1).reshape(len(I),-1).all(axis=1)
    t = t[ok]
    # Wklęsły brzeg może wypaść między wierzchołkami. Sprawdź całą blachę.
    ok = np.ones(len(t),bool)
    for strona in (p,q):
        for i,probki in probki_scian(strona[t]):
            indeks = np.floor((probki-o)/h).astype(int)
            ok[i] &= (g[tuple(np.moveaxis(indeks,-1,0))]>=3).all(axis=1)
    t = t[ok]
    ob = wykroj(p,t,panele,cfg)
    for i,panel in enumerate(panele):
        panel.detale = len(panel.sciany)
        if (ob==i).any():
            zamknij(panel,p,q,t[ob==i])
