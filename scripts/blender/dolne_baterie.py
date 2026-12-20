"""Ostatni etap eksportu płyt. Z katalogu gry: python scripts/blender/dolne_baterie.py [katalog…]

Źródło: niezmienione wyniki fizyka-wspolne (Python + numpy i Node). Publikacja po sprawdzeniu obu
profili. Współrzędne w tabeli w jednostkach gry, przed odjęciem środka masy. Każdy wiersz
przenosi istniejące stanowisko razem z osprzętem. Pierścień wyrównuje uskok pancerza.
"""
import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np


def g(n):
    return f'czesc__gniazdo-{n:03}'


def bron(rodzina, n):
    return f'czesc__bron-{rodzina}-{n:03}'


# Nazwa części, x, y, z podstawy wieży, promień kołnierza, płyta nośna,
# numery przenoszonych części podstawy (pierwsza przenosi obciążenie).
PLAN = {
    'atlas': [
        (g(n), x, y, z, r, f'dno-{p:03}', [])
        for a, b, x, dy, z, r, lewa, prawa in [
            (55, 56, 700, 61, -60, 10, 18, 21),
            (20, 19, 450, 123, -58, 4, 50, 45),
            (53, 54, 285, 117, -73, 15, 92, 93),
            (83, 86, -56, 150, -75, 4, 177, 183),
            (87, 88, -208, 132, -75, 15, 224, 217),
            (107, 109, -437, 237, -53, 4, 280, 274),
            (91, 92, -554, 67, -84, 10, 313, 312),
        ] for n, y, p in [(a, dy, lewa), (b, -dy, prawa)]
    ],
    'pancernik-tn': [
        (bron('tempest2', 7), 150, 100, -42, 13, 'dno-055', [13]),
        (bron('tempest2', 8), 150, -100, -42, 13, 'dno-063', [14]),
        (bron('tempest2', 9), -68.9, 127.7, -39, 13, 'dno-220', [17]),
        (bron('tempest2', 10), -68.9, -127.7, -39, 13, 'dno-207', [18]),
        (bron('heliospd', 5), -190, 132, -50, 9, 'dno-261', [19]),
        (bron('heliospd', 6), -190, -132, -50, 9, 'dno-262', [20]),
    ],
    'pancernik-piraci': [
        (bron('wiezaciezka', 3), -104, -87, -57, 32, 'polac-580', []),
        (bron('wiezaciezka', 4), -104, 87, -57, 32, 'polac-579', []),
        (bron('wiezapiracka', 2), 151, 86, -54, 11, 'polac-343', []),
        (bron('wiezapiracka', 3), 151, -86, -54, 11, 'dno-080', []),
    ],
    'niszczyciel-tn': [
        (bron('tempest2', 3), -35, 21, -21, 9, 'dno-028', [11, 12, 13]),
        (bron('tempest2', 4), -35, -21, -21, 9, 'dno-029', [14, 15, 16]),
        (bron('heliospd', 4), 23, 0, -26, 5, 'dno-019', [18]),
    ],
    'fregata-tn': [
        (bron('tempest2', 2), 16, 0, -20, 6, 'dno-013', [10, 11, 12]),
        (bron('heliospd', 2), -24, 0, -19, 4, 'dno-027', [2]),
    ],
    'frachtowiec-tn': [(bron('heliospd', 3), -66, 0, -42, 4, 'listwa-107', [])],
}

# Przed przeniesieniem na dno po jednym czynnym CIWS na czwórkę. Pozostałe trzy
# gniazda w każdej czwórce nie przejmują broni przeniesionej pod kadłub.
CIWS = {g(n) for n in [3, 5, 19, 20, 29, 35, 38, 47, 65, 68, 73, 83, 86, 107, 109, 111, 123, 126, 131]}


def koduj(j):
    return json.dumps(j, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def gltf(p):
    return np.array([p[0], p[2], -p[1]])


def obrot(n):
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                     [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                     [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])


class Model:
    def __init__(self, path):
        data = path.read_bytes()
        dl, = struct.unpack_from('<I', data, 12)
        self.j = json.loads(data[20:20+dl])
        self.bin = bytearray(data[28+dl:])
        self.nodes = {n['name']: n for n in self.j['nodes']}

    def zapisz(self):
        self.j['buffers'][0]['byteLength'] = len(self.bin)
        j = koduj(self.j)
        j += b' ' * (-len(j) % 4)
        return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(j)+len(self.bin), len(j), b'JSON')
                + j + struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin)

    def dodaj(self, nazwa):
        n = dict(name=nazwa, mesh=len(self.j['meshes']))
        self.j['meshes'].append(dict(name=nazwa, primitives=[]))
        self.j['scenes'][self.j.get('scene', 0)]['nodes'].append(len(self.j['nodes']))
        self.j['nodes'].append(n)
        self.nodes[nazwa] = n

    def prymitywy(self, nazwa):
        return self.j['meshes'][self.nodes[nazwa]['mesh']]['primitives']

    def punkty(self, nazwa):
        n = self.nodes[nazwa]
        ps = []
        for p in self.prymitywy(nazwa):
            a = self.j['accessors'][p['attributes']['POSITION']]
            b = self.j['bufferViews'][a['bufferView']]
            assert a['componentType'] == 5126 and b.get('byteStride', 12) == 12
            ps.append(np.frombuffer(self.bin, '<f4', 3*a['count'],
                                    b.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, 3))
        p = (np.concatenate(ps)*n.get('scale', 1)) @ obrot(n).T + n.get('translation', 0)
        return p[:, [0, 2, 1]] * [1, -1, 1]

    def odwroc(self, nazwa, stare, nowe):
        n = self.nodes[nazwa]
        assert 'matrix' not in n and 'children' not in n
        x, y, z, w = n.get('rotation', [0, 0, 0, 1])
        n['rotation'] = [w, -z, y, -x]  # Rx(π) · R, lokalny kurs wieży zostaje
        n['translation'] = (gltf(nowe) + (n.get('translation', 0)-gltf(stare))*[1, -1, -1]).tolist()

    def bufor(self, tab, indeks=False):
        a = np.asarray(tab, dtype='<u4' if indeks else '<f4')
        b = dict(buffer=0, byteOffset=len(self.bin), byteLength=a.nbytes, target=34963 if indeks else 34962)
        self.bin.extend(a.tobytes())
        acc = dict(bufferView=len(self.j['bufferViews']), count=len(a),
                   type='SCALAR' if indeks else 'VEC3', componentType=5125 if indeks else 5126)
        if not indeks:
            acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        self.j['bufferViews'].append(b)
        self.j['accessors'].append(acc)
        return len(self.j['accessors'])-1

    def kolnierz(self, nazwa, gora, dol, r):
        # Toczone opancerzenie z fazą i stalowym pasem. Wspólny obiekt trafień z gniazdem.
        n = self.nodes[nazwa]
        assert 'scale' not in n and sum(a.get('mesh') == n['mesh'] for a in self.nodes.values()) == 1
        R = obrot(n)
        mat = {m['name']: i for i, m in enumerate(self.j['materials'])}
        farba = next(i for k, i in mat.items() if k in ['pancerz', 'atlasPancerz', 'piratPancerz'])
        h = gora - dol[2]
        assert h > 0
        buf = {farba: ([], [], []), mat['stalCiemna']: ([], [], [])}
        profil = [(0, 0), (.82, 0), (.9, .14), (.9, .32), (.83, .4), (.83, .54), (1, .77), (1, 1), (0, 1)]
        for j, ((ra, za), (rb, zb)) in enumerate(zip(profil, profil[1:])):
            pos, nor, idx = buf[mat['stalCiemna'] if j in (0, 3, 4, 6) else farba]
            for i in range(16):
                a, b = np.pi*i/8, np.pi*(i+1)/8
                v = np.array([[r*q*np.cos(t), r*q*np.sin(t), h*z]
                              for q, z, t in [(ra, za, a), (ra, za, b), (rb, zb, b), (rb, zb, a)]])
                normal = np.cross(v[2]-v[0], v[3]-v[1])
                normal /= np.linalg.norm(normal)
                k = len(pos)
                if ra:
                    idx.extend([k, k+1, k+2])
                if rb:
                    idx.extend([k, k+2, k+3])
                pos.extend((gltf(dol+p)-n.get('translation', 0)) @ R for p in v)
                nor.extend([gltf(normal) @ R]*4)
        for m, (p, a, i) in buf.items():
            self.prymitywy(nazwa).append(dict(material=m, attributes=dict(POSITION=self.bufor(p), NORMAL=self.bufor(a)),
                                               indices=self.bufor(i, True)))


def przepnij(e, punkty, wezly, prog, os, r):
    """Cztery sektory stopy, na każdym wierzchołek blisko węzła. Lufy nie są podporami."""
    assert not e.get('stezenia'), e['nazwa']
    p = np.unique(punkty.round(3), axis=0)
    d = p[:, :2] - os[:2]
    blisko = np.sum(d*d, axis=1) < (r*1.1)**2
    p = p[blisko]
    w = np.flatnonzero(np.max(np.abs(wezly-os), axis=1) < prog*2.5+r)
    dyst = np.linalg.norm(p[:, None, :] - wezly[w], axis=2)
    moc = []
    for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
        cel = os + np.array([dx, dy, 0])*r*.72
        koszt = np.linalg.norm(p-cel, axis=1)[:, None] + .22*dyst
        koszt[dyst > prog-.01] = np.inf
        koszt += 0.4*r*np.isin(w, [m['wezel'] for m in moc])
        a, b = np.unravel_index(koszt.argmin(), koszt.shape)
        if not np.isfinite(koszt[a, b]):
            raise ValueError(f"{e['nazwa']}: brak mocowania do {prog}, minimum {dyst.min():.2f}")
        moc.append(dict(wezel=int(w[b]), punkt=p[a].tolist(), odleglosc=round(float(dyst[a, b]), 3)))
        dyst[a] = np.inf
    e.update(mocowania=moc, mocowaniaWazne=len(moc), wezlyRozne=len({m['wezel'] for m in moc}),
             pudlo=dict(min=punkty.min(0).round(3).tolist(), max=punkty.max(0).round(3).tolist()),
             srodek=punkty.mean(0).round(3).tolist())


def podsumuj(pj):
    l = pj['liczby']
    cz = [o for o in pj['obiekty'] if o['typ'] == 'czesc']
    for k in {e['klasa'] for e in cz}:
        el = [e for e in cz if e['klasa'] == k]
        l['wgKlas']['czesc:'+k] = dict(obiekty=len(el), trojkaty=sum(e['trojkaty'] for e in el))
    l['czesci'] = dict(obiekty=len(cz), trojkaty=sum(e['trojkaty'] for e in cz))
    l['razemTrojkaty'] = l['czesci']['trojkaty'] + l['plyty']['trojkaty']
    l['krotnoscModeluGlownego'] = round(l['razemTrojkaty']/l['modelGlownyTrojkaty'], 3)
    odl = [m['odleglosc'] for e in pj['obiekty'] for m in e['mocowania']]
    l.update(mocowania=len(odl), mocowaniaWazne=sum(e['mocowaniaWazne'] for e in pj['obiekty']),
             odlegloscMocowan=dict(zip(['mediana', 'percentyl90', 'max'], np.percentile(odl, [50, 90, 100]).round(2).tolist())))


def eksport(k):
    src = Path('.tmp/blender') / k / 'eksport'
    dst = Path('assets/statki-szkielet') / k
    dane = json.loads(subprocess.check_output(['node', 'scripts/blender/parametryKadluba.mjs', k]))
    u = dane['uklad'] or {}
    s, dx, dy = u.get('s', 1), u.get('dx', 0), u.get('dy', 0)
    profile = []
    for profil in ['', 'rzadki']:
        p = Path(profil) / 'szkielet-fizyka.json'
        if (src/p).read_bytes() != (dst/p).read_bytes():
            raise ValueError(f'{k}: szkielet {profil} różni się od eksportu')
        pj = json.loads((src/profil/'plyty.json').read_bytes())
        ob = {e['nazwa']: e for e in pj['obiekty']}
        pj['objetoscDoMasy'] = dane['objetosc']
        for nazwa in dane['ruchome']:
            ob[nazwa]['ruchomaWieza'] = True
        if k == 'atlas':
            for nazwa in CIWS:
                ob[nazwa]['pd'] = True
        profile.append((profil, pj, ob, np.array(json.loads((src/p).read_bytes())['wezly'])))
    _, bazowy, obiekty, _ = profile[0]
    plik = bazowy['plik']
    model = Model(src/plik)
    for nr, (n, x, y, z, r, plyta, czesci) in enumerate(PLAN[k], 1):
        podpora = 'plyta__' + plyta
        os = np.array([x-dx, y-dy, z])/s
        r /= s
        e = obiekty[n]
        p = e['pudlo']
        atlas = k == 'atlas'
        stare = (np.array([(p['min'][0]+p['max'][0])/2, (p['min'][1]+p['max'][1])/2, p['max'][2]])
                 if atlas else np.array(e['transformacja']['poczatek']))
        cz = [g(i) for i in czesci]
        for nazwa in [n, *cz]:
            model.odwroc(nazwa, stare, os)
        stopa = n if atlas else cz[0] if cz else f'czesc__barbeta-{nr:03}'
        if not cz and not atlas:
            model.dodaj(stopa)
            for profil, pj, ob, _ in profile:
                o = dict(nazwa=stopa, typ='czesc', klasa='gniazdo', zamknieta=True, wytrzymaloscMocowania=1.5)
                if profil:
                    o['stezenia'] = []
                ob[stopa] = o
                pj['obiekty'].append(o)
        # Kołnierz wchodzi w płytę na środku i sięga pod oryginalną podstawę.
        gora = obiekty[podpora]['pudlo']['max'][2]
        dol = os.copy()
        if cz or atlas:
            dol[2] += min(.42*r, .45*(gora-os[2]))
        model.kolnierz(stopa, gora, dol, r)
        for nazwa in dict.fromkeys([stopa, n, *cz]):
            pkt = model.punkty(nazwa)
            for profil, pj, ob, wezly in profile:
                a = ob[nazwa]
                a['podpora'] = podpora if nazwa == stopa else stopa
                a['trojkaty'] = sum(model.j['accessors'][t['indices']]['count']//3 for t in model.prymitywy(nazwa))
                if nazwa == stopa:
                    pole = np.pi*r**2
                    h = gora-dol[2]
                    a['pole'] = round(a.get('pole', 0) + pole + np.pi*r*h, 2)
                    a['poleSiatki'] = 2*a['pole']
                    a['objetosc'] = round(a.get('objetosc', 0) + .78*pole*h, 2)
                    a['masa'] = a['objetosc']
                if nazwa == n:
                    a['gora'] = -1
                    # Rufowa para Bellatora czuwa na obu burtach. Po obrocie
                    # wokół X lokalna dodatnia oś Y wskazuje prawą burtę.
                    if k == 'pancernik-tn' and n.startswith('czesc__bron-heliospd-'):
                        a['kursSpoczynkowy'] = -np.sign(y)*np.pi/2
                    if not atlas:
                        t = a['transformacja']
                        t['poczatek'] = os.tolist()
                        if 'macierz' in t:
                            c, si = np.cos(t['obrotZ']), np.sin(t['obrotZ'])
                            t['macierz'] = [[c, -si, 0, os[0]], [-si, -c, 0, os[1]], [0, 0, -1, os[2]], [0, 0, 0, 1]]
                przepnij(a, pkt, wezly, pj['progMocowania'], os, r)
    wyniki = {plik: model.zapisz()}
    for profil, pj, ob, _ in profile:
        assert list(ob) == list(obiekty) and set(ob) == set(model.nodes)
        podsumuj(pj)
        wyniki[Path(profil)/'plyty.json'] = koduj(pj)
    for p, dane in wyniki.items():
        (dst/p).write_bytes(dane)
    print(k, len(PLAN[k]), 'stanowisk,', len(obiekty), 'obiektów')


if __name__ == '__main__':
    for klucz in sys.argv[1:] or PLAN:
        eksport(klucz)

