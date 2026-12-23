# Budowa siatek Żniwiarza, robotów i zakładu oraz zapis zniwiarze.bin.
# blender --background --factory-startup --python-exit-code 1 -P scripts/blender/zniwiarz/buduj.py -- [siatka[:lod] …] [bezao] [pakuj]
# Bez nazw buduje wszystko. Wyniki pośrednie: .tmp/blender/zniwiarz/siatki/*.npz; „pakuj” samo składa plik z tego, co jest.
import gzip
import importlib
import json
import os
import struct
import sys
import time

TU = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(TU, '..', '..', '..'))
sys.path.insert(0, TU)
import numpy as np   # noqa: E402
import kit           # noqa: E402

ROB = os.path.join(REPO, '.tmp', 'blender', 'zniwiarz', 'siatki')
BIN = os.path.join(REPO, 'public', 'assets', 'planety', 'solar', 'earth', 'zniwiarze.bin')
# nazwa: (moduł, poziomy, zasięg AO w m)
SIATKI = {
    'glowica': ('glowica', 3, 45), 'huta': ('huta', 3, 45), 'rampa': ('rampa', 3, 45),
    'stosy': ('stosy', 3, 12),
    'woznica': ('roboty', 2, 12), 'koparka': ('roboty', 2, 12), 'sortownik': ('roboty', 2, 12), 'dron': ('roboty', 2, 12),
    'z_piec': ('zaklad', 3, 40), 'z_silosy': ('zaklad', 3, 40), 'z_kruszarnia': ('zaklad', 3, 40),
    'z_sklad': ('zaklad', 3, 40), 'z_chlodnie': ('zaklad', 3, 40),
}
# położenie sekcji w złożonej maszynie (środek huty = 0), dla gry i podglądu
UKLAD = {'glowica': 275., 'huta': 0., 'rampa': -255.}


def kierunki(n):
    """Kierunki rozłożone cosinusowo na półkuli (spirala)."""
    out = []
    for i in range(n):
        r = ((i+.5)/n)**.5
        f = i*2.399963229728653
        out.append((r*np.cos(f), r*np.sin(f), (1-r*r)**.5))
    return np.array(out)


def usun_niewidoczne(s, zasieg, lata=False, n=48):
    """Wyrzuca trójkąty, których nie widać z żadnej strony. Każde ogniwo zasłania tylko siebie (ruch niczego nie odkryje)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    P, T = s['poz'].astype(float), s['idx']
    klucz = s['czesc'][T].astype(int).max(1)*256+s['ogniwo'][T].astype(int).max(1)
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    N = np.cross(b-a, c-a)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    sr = (a+b+c)/3
    dlug = np.maximum(np.maximum(np.linalg.norm(b-a, axis=1), np.linalg.norm(c-b, axis=1)), np.linalg.norm(a-c, axis=1))
    oczko = .7 if zasieg < 20 else 2.5

    def punkty(i):
        """Siatka próbek na trójkącie, najpierw środek; duże ściany bywają odkryte tylko w szparze między płytami."""
        n = int(min(18, max(2, np.ceil(dlug[i]/oczko))))
        out = [sr[i]]
        for u in range(n+1):
            for v in range(n+1-u):
                w = np.array([u, v, n-u-v])/n*.94+.02
                out.append(a[i]*w[0]+b[i]*w[1]+c[i]*w[2])
        return np.array(out)+N[i]*.015
    pom = np.where(np.abs(N[:, 2:3]) > .9, np.array([[1., 0, 0]]), np.array([[0, 0, 1.]]))
    S = np.cross(pom, N)
    S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    U = np.cross(N, S)
    # od kierunku najbardziej ukośnego w górę do normalnej, żeby widoczne ściany kończyły się po kilku promieniach
    K = kierunki(n)
    zost = np.zeros(len(T), bool)
    for k in np.unique(klucz):
        kto = np.nonzero(klucz == k)[0]
        rc = BVHTree.FromPolygons(P.tolist(), T[kto].tolist(), all_triangles=True).ray_cast
        for i in kto:
            R = (S[i]*K[:, 0:1]+U[i]*K[:, 1:2]+N[i]*K[:, 2:3])
            R = R[np.argsort(-R[:, 2], kind='stable')].tolist()
            for p in punkty(i):
                o = Vector(p)
                for r in R:
                    if r[2] < 0 and p[2] < 25 and k < 256 and not lata:
                        break        # dół maszyny przy gruncie
                    if rc(o, r)[3] is None:
                        zost[i] = True
                        break
                if zost[i]:
                    break
    T = T[zost]
    uz = np.zeros(len(P), bool)
    uz[T.ravel()] = True
    nr = np.cumsum(uz)-1
    for q in ('poz', 'norm', 'starcie', 'rodzaj', 'czesc', 'ogniwo', 'uv'):
        s[q] = s[q][uz]
    s['idx'] = nr[T].astype(np.uint32)
    return int((~zost).sum())


def licz_ao(s, zasieg, n=44, lata=False):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    P, N, T = s['poz'].astype(float), s['norm'].astype(float), s['idx']
    # punkt próbki odsunięty od brzegu ściany do środka przyległych trójkątów
    sr = np.zeros_like(P)
    ile = np.zeros(len(P))
    c = P[T].mean(1)
    for k in range(3):
        np.add.at(sr, T[:, k], c)
        np.add.at(ile, T[:, k], 1)
    d = sr/np.maximum(ile, 1)[:, None]-P
    L = np.linalg.norm(d, axis=1, keepdims=True)
    kr = zasieg/45
    Q = P+d*np.minimum(.12, .5*kr/np.maximum(L, 1e-6))+N*.06*kr
    pom = np.where(np.abs(N[:, 2:3]) > .9, np.array([[1., 0, 0]]), np.array([[0, 0, 1.]]))
    S = np.cross(pom, N)
    S /= np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
    U = np.cross(N, S)
    K = kierunki(n)

    def licz(kto, drzewo):
        out = np.ones(len(P))
        rc = drzewo.ray_cast
        for i in kto:
            R = S[i]*K[:, 0:1]+U[i]*K[:, 1:2]+N[i]*K[:, 2:3]
            o = Vector(Q[i])
            z = Q[i, 2]
            z = z if z > 0 else 0.
            suma = 0.
            for r in R.tolist():
                h = rc(o, r, zasieg)[3]
                if h is None:
                    h = zasieg
                if r[2] < -1e-3 and not lata:
                    g = -z/r[2]
                    if g < h:
                        h = g
                suma += 1-h/zasieg
            out[i] = 1-suma/n
        return out
    pelne = BVHTree.FromPolygons(P.tolist(), T.tolist(), all_triangles=True)
    ao = licz(range(len(P)), pelne)
    # części wirujące: tylko własne zasłanianie, uśredniona reszta (inaczej cień kręciłby się z nimi)
    for cz in s['czesci']:
        if cz['rodzaj'] not in ('walec', 'wirnik'):
            continue
        w = np.nonzero(s['czesc'] == cz['id'])[0]
        if not len(w):
            continue
        Tk = T[s['czesc'][T[:, 0]] == cz['id']]
        wl = licz(w, BVHTree.FromPolygons(P.tolist(), Tk.tolist(), all_triangles=True))
        ao[w] = wl[w]*min(1., ao[w].mean()/max(.05, wl[w].mean()))
    return np.clip(ao, 0, 1)


def zbuduj(nazwa, lod, ao=True):
    t = time.time()
    modul, _, zasieg = SIATKI[nazwa]
    b = importlib.import_module(modul)
    m = b.buduj(lod) if modul in ('glowica', 'huta', 'rampa', 'stosy') else b.buduj(nazwa, lod)
    s = m.wynik()
    s['czesci'] = m.czesci
    ukr = usun_niewidoczne(s, zasieg, nazwa == 'dron') if ao else 0
    s['ao'] = licz_ao(s, zasieg, lata=nazwa == 'dron') if ao else np.ones(len(s['poz']))
    os.makedirs(ROB, exist_ok=True)
    np.savez(os.path.join(ROB, f'{nazwa}_{lod}.npz'), **{k: v for k, v in s.items() if k != 'czesci'}, czesci=json.dumps(m.czesci))
    print(f"{nazwa} LOD{lod}: {len(s['idx'])} trójkątów, {len(s['poz'])} wierzchołków, części {len(m.czesci)}, usunięte niewidoczne {ukr}, {time.time()-t:.1f} s",
          {k: v for k, v in sorted(m.licz.items(), key=lambda a: -a[1])}, flush=True)


def pakuj(cel=BIN):
    siatki, tab, bufory, off = [], {}, [], 0

    def dodaj(a):
        nonlocal off
        b = a.tobytes()
        b += b'\0'*(-len(b) % 4)
        bufory.append(b)
        p, off = off, off+len(b)
        return p
    dane = {}
    for nazwa, (_, ile, _) in SIATKI.items():
        for lod in range(ile):
            pl = os.path.join(ROB, f'{nazwa}_{lod}.npz')
            if os.path.exists(pl):
                s = dict(np.load(pl))
                s['czesci'] = json.loads(str(s['czesci']))
                dane[nazwa, lod] = s
                for c in s['czesci']:     # numer globalny z nazwy, wspólny dla poziomów
                    if (nazwa, c['nazwa']) not in tab:
                        tab[nazwa, c['nazwa']] = dict(c, id=len(tab)+1, siatka=nazwa)
    assert len(tab) < 256, 'za dużo części ruchomych'
    for (nazwa, lod), s in dane.items():
        mapa = np.zeros(256, np.uint8)
        for c in s['czesci']:
            mapa[c['id']] = tab[nazwa, c['nazwa']]['id']
        n = np.zeros((len(s['poz']), 4), np.int8)
        n[:, :3] = np.rint(s['norm']*127)
        n[:, 3] = np.clip(s['starcie'], 0, 127)
        d = np.stack([s['rodzaj'], np.rint(s['ao']*255).astype(np.uint8), mapa[s['czesc']], s['ogniwo']], 1).astype(np.uint8)
        siatki.append(dict(nazwa=nazwa, lod=lod, wierzcholki=len(s['poz']), indeksy=int(s['idx'].size), poz=dodaj(s['poz'].astype('<f4')),
                           norm=dodaj(n), dane=dodaj(d), uv=dodaj(s['uv'].astype('<f4')), idx=dodaj(s['idx'].astype('<u4')),
                           skokOgniwa=3.2 if SIATKI[nazwa][0] in ('glowica', 'huta', 'rampa') else .8,
                           min=[round(float(v), 3) for v in s['poz'].min(0)], max=[round(float(v), 3) for v in s['poz'].max(0)]))
    j = dict(siatki=siatki, czesci=[{k: c[k] for k in ('id', 'siatka', 'nazwa', 'rodzaj', 'ogniwa')} for c in tab.values()],
             uklad=UKLAD, skokOgniwa=3.2)
    t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode()
    t += b' '*(-len(t) % 4)
    surowe = struct.pack('<I', len(t))+t+b''.join(bufory)
    # najpierw plik obok, potem podmiana: gra nigdy nie widzi połowy pliku
    with open(cel+'.nowy', 'wb') as f:
        f.write(gzip.compress(surowe, 9, mtime=0))
    os.replace(cel+'.nowy', cel)
    print(f'{cel}: {os.path.getsize(cel)/1e6:.2f} MB (surowe {len(surowe)/1e6:.1f} MB), siatek {len(siatki)}, części {len(tab)}')


if __name__ == '__main__':
    arg = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    ao = 'bezao' not in arg
    naz = [a for a in arg if a not in ('bezao', 'pakuj', 'bezpliku')]
    if naz or 'pakuj' not in arg:
        for nazwa, (_, ile, _) in SIATKI.items():
            for lod in range(ile):
                if not naz or nazwa in naz or f'{nazwa}:{lod}' in naz:
                    zbuduj(nazwa, lod, ao)
    if 'bezpliku' not in arg:
        pakuj()
