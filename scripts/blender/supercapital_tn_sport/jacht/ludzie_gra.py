"""Ludzie jachtu do gry: postacie w gotowych pozach i klatkach chodu oraz lista pasażerów.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/ludzie_gra.py -- [postacie] [pasazerowie]
Wynik w `.tmp/blender/supercapital-tn-sport/jacht/gra/ludzie/`; do `assets/` kopiuje go `eksport_j.py ludzie`.

`postacie.bin`: gra nie liczy szkieletu, tylko bierze gotowe wierzchołki. Każda postać (dwa poziomy szczegółów) ma jedną listę
trójkątów i po jednym zestawie wierzchołków na klatkę: 4 stojące, 12 chodu, 3 siedzące, 2 leżące i 12 bezwładnych w próżni.
Figurki na oddalenie to pięć osobnych „postaci” (po jednej na pozę), jedna klatka każda.
`pasazerowie.json`: miejsce, obrót, postać, poza, barwy, numer części podłogi (z nią pasażer jedzie) i przedział z powietrzem;
idący mają zmierzoną wolną drogę przed sobą i za sobą, więc nie przechodzą przez stoły, ściany ani siedzących."""
import json
import math
import random
import struct
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
JACHT = TU.parents[3] / '.tmp/blender/supercapital-tn-sport/jacht'
WYNIK = JACHT / 'gra/ludzie'
sys.path[:0] = [str(TU), str(TU.parent), str(JACHT / 'gra/fizyka-wspolne')]
import ludzie as figurki
import ludzie_modele as L

# średni poziom: te dwie postacie składają się z wielu drobnych części i nie dają się uprościć, więc z daleka zastępuje je podobna
ZAMIENNIK = {'Female_Party_01': 'Female_Adult_05', 'Male_Adult_06': 'Male_Adult_01'}
KLATKI = [('stoi', 4, 1), ('idzie', 1, 12), ('siedzi', 3, 1), ('lezy', 2, 1), ('prozni', 3, 4)]      # poza, odmiany, klatek na odmianę
METR = 1 / L.METR                           # jednostki robocze → metry (1 j. gry)
ZASIEG = 2.6                                # współrzędne wierzchołków w int16 mieszczą ± tyle metrów
BARWY = ('skora_a', 'skora_b', 'skora_c', 'ubior_a', 'ubior_b', 'ubior_c', 'ubior_d', 'ubior_e', 'ubior_f', 'tkanina', 'pien', 'skora', 'tkanina_b', 'len')


def normalne(V, T):
    n = np.zeros_like(V)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def osmioscian(n):
    """Normalna w dwóch bajtach."""
    n = n / np.abs(n).sum(1, keepdims=True)
    xy = np.where(n[:, 2:] < 0, (1 - np.abs(n[:, 1::-1])) * np.where(n[:, :2] >= 0, 1, -1), n[:, :2])
    return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)


def trojkaty(F, S):
    T, sl = [], []
    for f, s in zip(F, S):
        for i in range(1, len(f) - 1):
            T.append((f[0], f[i], f[i + 1]))
            sl.append(s)
    return np.array(T), sl


def zapisz_postacie():
    B = L.biblioteka()
    nazwy = sorted(B)
    idx, dane, spis = [], [], []

    def dopisz(nazwa, F, slot, klatki):
        T, sl = trojkaty(F, slot)
        nV = len(klatki[0])
        assert nV < 4096
        spis.append(dict(nazwa=nazwa, idx=[sum(map(len, idx)), T.size], wierz=[sum(map(len, dane)), nV], klatek=len(klatki)))
        idx.append((T + np.array([L.SLOTY.index(s) for s in sl])[:, None] * 4096).astype(np.uint32).ravel())
        for V in klatki:
            assert np.abs(V).max() < ZASIEG, (nazwa, np.abs(V).max())
            q = np.zeros((nV, 4), np.int16)
            q[:, :3] = np.round(V / ZASIEG * 32767)
            q[:, 3] = osmioscian(normalne(V, T)).copy().view(np.int16)[:, 0]
            dane.append(q)
    for poziom in (0, 1):
        for n in nazwy:
            if poziom and n in ZAMIENNIK:
                continue
            m = B[n][poziom]
            kl = [L.postac(m, p, nr, k / ile) * METR for p, odm, ile in KLATKI for nr in range(odm) for k in range(ile)]
            dopisz(n, m[1], m[2], kl)
        if poziom:
            po = {s['nazwa']: s for s in spis[len(nazwy):]}
            spis[len(nazwy):] = [dict(po[ZAMIENNIK.get(n, n)], nazwa=n) for n in nazwy]
    slot = {'skora': 'skora', 'ubior_a': 'gora', 'ubior_b': 'dol', 'wlosy': 'wlosy'}
    for p in figurki.POZY:
        V, F, S = figurki.figurka(p, 0)
        dopisz('figurka ' + p, F, [slot[s] for s in S], [V * METR])
    I, D = np.concatenate(idx), np.concatenate(dane)
    pocz, k = {}, 0
    for p, odm, ile in KLATKI:
        pocz[p] = [k, odm, ile]
        k += odm * ile
    glowa = json.dumps(dict(opis='Postacie: Microsoft Rocketbox (MIT, Copyright (c) 2020 Microsoft), uproszczone i ustawione w pozach.', zasieg=ZASIEG, sloty=L.SLOTY, klatki=pocz,
                            postaci=len(nazwy), nazwy=nazwy, figurki=list(figurki.POZY), modele=spis, idx=[0, len(I)], wierz=[0, len(D)]), ensure_ascii=False, separators=(',', ':')).encode('utf8')
    glowa += b' ' * (-len(glowa) % 4)
    WYNIK.mkdir(parents=True, exist_ok=True)
    (WYNIK / 'postacie.bin').write_bytes(b'LUD1' + struct.pack('<I', len(glowa)) + glowa + I.tobytes() + D.tobytes())
    tr = [[s['idx'][1] // 3 for s in spis[a:b]] for a, b in ((0, len(nazwy)), (len(nazwy), 2 * len(nazwy)), (2 * len(nazwy), None))]
    print('POSTACIE', len(nazwy), 'trójkąty (najwięcej):', [max(q) for q in tr], 'plik', (WYNIK / 'postacie.bin').stat().st_size // 1024, 'KB')


def zapisz_pasazerow():
    import glb as G
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    pj = json.loads((JACHT / 'gra/sklad/jacht-tn/plyty.json').read_text(encoding='utf8'))
    przedzial = json.loads((JACHT / 'gra/jacht-tn/eksport/ludzie-przedzialy.json').read_text(encoding='utf8'))
    osoby = json.loads((JACHT / 'ludzie.json').read_text(encoding='utf8'))['ludzie']
    siatki, _ = G.obiekty(str(JACHT / 'gra/sklad/jacht-tn/jacht-tn-plyty.glb'), trojkaty=True)
    V, T, czyj, k = [], [], [], 0
    for i, o in enumerate(pj['obiekty']):
        s = siatki[o['nazwa']]
        if o['klasa'] == 'szyba' or 'bron' in o['klasa']:
            continue
        V.append(s['P'])
        T.append(s['T'] + k)
        czyj += [i] * len(s['T'])
        k += len(s['P'])
    drz = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(T).tolist())
    P = np.array([c['p'] for c in osoby], float)

    def podloga(p, z=.45, d=1.1):
        h = drz.ray_cast(Vector((p[0], p[1], p[2] + z)), Vector((0, 0, -1)), z + d)
        return (h[0].z, h[2]) if h[0] else (None, None)

    def droga(i, kurs, znak):
        """Wolna droga od miejsca `i` wzdłuż kursu [m]: równa podłoga, nic na wysokości kolan i piersi, nikt na trasie."""
        d = np.array([math.cos(kurs) * znak, math.sin(kurs) * znak, 0])
        w = np.array([-d[1], d[0], 0])
        z0, p = P[i][2], P[i]
        s = 0.0
        while s < 11:
            n = p + d * (s + .25)
            z, _ = podloga((n[0], n[1], z0))
            if z is None or abs(z - z0) > .07:
                break
            a = p + d * s
            if any(drz.ray_cast(Vector((a + w * b + (0, 0, h)).tolist()), Vector(d.tolist()), .62)[0] for b in (-.24, 0, .24) for h in (.3, .75, 1.35)):
                break
            odl = np.linalg.norm(P[:, :2] - n[:2], axis=1)
            odl[i] = 9
            if ((odl < .55) & (np.abs(P[:, 2] - z0) < 1.2)).any():
                break
            s += .25
        return max(0.0, s - .25)
    wy, bez, ida, krotkie = [], 0, 0, 0
    B = sorted(L.biblioteka())
    for i, c in enumerate(osoby):
        los = random.Random(i * 7919 + 13)
        kto, zmiany = L.dobierz(c, los)
        odm = dict((p, o) for p, o, _ in KLATKI)[c['poza']]
        nr = los.randrange(L.ODMIANY[c['poza']]) % odm
        ub = {'skora': c['skora'], 'gora': c['ubior_a'], 'dol': c['ubior_b'], 'wlosy': c['wlosy'], 'buty': los.choice(('ubior_f', 'ubior_f', 'pien', 'ubior_a')),
              'akcent': 'ubior_a' if c['ubior_a'] != 'ubior_a' else 'ubior_e', **zmiany}
        kurs, poza, tyl, przod = c['kurs'], c['poza'], 0.0, 0.0
        z, t = podloga(P[i])
        if t is None:
            t = drz.find_nearest(Vector(c['p']))[2]
            bez += 1
        if poza == 'idzie':
            naj = max(((droga(i, a, 1), droga(i, a, -1), a) for a in [kurs + q * math.pi / 6 for q in range(6)]), key=lambda q: q[0] + q[1])
            if naj[0] + naj[1] >= 2:
                przod, tyl, kurs = round(naj[0], 2), round(naj[1], 2), naj[2]
                ida += 1
            else:
                poza, nr = 'stoi', nr % 4
                krotkie += 1
        g = np.array(c['gora'], float)
        x = np.array([math.cos(kurs), math.sin(kurs), 0.0])
        x -= g * (x @ g)
        x /= np.linalg.norm(x)
        from mathutils import Matrix
        q = Matrix(np.stack([x, np.cross(g, x), g], 1).tolist()).to_quaternion()
        wy.append([czyj[t], przedzial[i], *(round(float(v), 3) for v in c['p']), *(round(float(v), 4) for v in (q.x, q.y, q.z, q.w)), B.index(kto), [p for p, *_ in KLATKI].index(poza), nr,
                   round(c['skala'], 3), tyl, przod, *(PALETA.index(ub[s]) for s in L.SLOTY)])
    WYNIK.mkdir(parents=True, exist_ok=True)
    (WYNIK / 'pasazerowie.json').write_text(json.dumps(dict(
        opis='Wiersz: obiekt płyt, przedział, x, y, z [j. modelu], obrót x, y, z, w, postać, poza, odmiana, wzrost, wolna droga za i przed sobą [j.], barwy: ' + ', '.join(L.SLOTY),
        dzieci=[B.index(n) for n in L.DZIECI], pozy=[p for p, *_ in KLATKI], barwy=[[round(float(v), 4) for v in FARBY[n]] for n in PALETA], pasazerowie=wy), ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print('PASAŻEROWIE', len(wy), 'bez podłogi', bez, 'idą', ida, 'za ciasno na spacer', krotkie, 'dzieci', sum(w[9] in [B.index(n) for n in L.DZIECI] for w in wy), 'plik', (WYNIK / 'pasazerowie.json').stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import materialy
    import warsztat as W
    materialy.zbuduj(W.PALETA, prosto=True)
    FARBY = {n: m.diffuse_color[:3] for n, m in W.PALETA.items()}
    PALETA = sorted({n for n in FARBY if n.startswith(('skora', 'ubior', 'tkanina', 'pien', 'wlosy'))} | {c[k] for c in json.loads((JACHT / 'ludzie.json').read_text(encoding='utf8'))['ludzie'] for k in ('skora', 'ubior_a', 'ubior_b', 'wlosy')})
    co = sys.argv[sys.argv.index('--') + 1:] or ['postacie', 'pasazerowie']
    if 'postacie' in co:
        zapisz_postacie()
    if 'pasazerowie' in co:
        zapisz_pasazerow()
