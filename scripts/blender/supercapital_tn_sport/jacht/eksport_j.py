"""Eksport jachtu do gry: płyty, części, tafle szkła, szkielet, przedziały z powietrzem i poziomy na oddalenie.

python scripts/blender/supercapital_tn_sport/jacht/eksport_j.py [plyty] [konstrukcja] [pelny] [rzadki] [dopisz] [lod] [ludzie] [gra]
Bez argumentów robi `plyty`. Praca zostaje w .tmp/blender/supercapital-tn-sport/jacht/gra/; do `assets/` pisze tylko etap `gra`.

Droga jak przy Aquili (`supercapital_tn/eksport_gry.py`), z własną kopią warsztatu `.tmp/blender/fizyka-wspolne`. Różnice:
- płyty kadłuba tnie warsztat, a wnętrza, galerie i maszyny przychodzą już pocięte w komórki co KOMORKA wzdłuż okrętu,
- szyba to jeden arkusz bez grubości, osobny obiekt na taflę (tak rozpoznaje szkło gra; reguła `szklo`),
- drobny osprzęt i litery jadą z płytą, na której leżą."""
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

TU = Path(__file__).resolve().parent
REPO = TU.parents[3]
MODEL = 'jacht-tn'
WARSZTAT = REPO / '.tmp/blender/fizyka-wspolne'
JACHT = REPO / '.tmp/blender/supercapital-tn-sport/jacht'
ROBOCZY = JACHT / 'gra'
NARZEDZIA = ROBOCZY / 'fizyka-wspolne'
EKS, FIZ = ROBOCZY / MODEL / 'eksport', ROBOCZY / MODEL / 'fizyka'
SKLAD = ROBOCZY / 'sklad'
SKALA = .25
KOMORKA, TAFLA = 28.0, 14.0                 # długość kawałka wnętrza (i tafli balkonu) oraz tafli dachu [j.]
CEL, PLYTA = 26.0, (44.0, 34.0, 5.0)        # komórka drobnych płyt; próg cięcia, cel kawałka, próg dołączania
SMUKLE = .72
KROK, OCZKO, PRZEKROJE = 12.0, 18.0, dict(glowna=3.0, drugorzedna=1.95, trzeciorzedna=1.25)

# gra poznaje lampy, okna i żar dysz po nazwie materiału; reszta zachowuje nazwę generatora
MATERIALY = {'swiatlo': 'lampaBiala', 'okno': 'okno', 'lampa_c': 'lampaCzerwona', 'lampa_z': 'lampaZielona', 'zar': 'zar', 'grafit': 'stalCiemna'}
# świecenie w skali gry; scena Cycles ma własną ekspozycję (pierwsze siedem liczb ustaliła sesja od szkła)
EMISJA = {'cieplo': 2.2, 'pokoj': 1.1, 'pokoj_c': .9, 'pokoj_s': .9, 'woda': .28, 'swiatlo': 3.0, 'okno': 1.6, 'okno_c': 1.5, 'lampa_c': 4.0, 'lampa_z': 4.0,
          'holo': 1.4, 'planeta': 1.2, 'rdzen': 1.2, 'rdzen_j': 2.4, 'pole': 1.0, 'zar': 4.0, 'zar_j': 6.0}
# w scenie Cycles te barwy liczy szum z dwóch odcieni; glTF bierze stałą, a bez tej tabeli wychodziła biel (barwa, świecenie)
Z_SZUMU = {'zielen': ((.10, .24, .045), None), 'zielen_j': ((.20, .34, .065), None), 'trawa': ((.11, .26, .055), None), 'drewno': ((.33, .175, .08), None),
           'drewno_j': ((.55, .39, .24), None), 'woda': ((.03, .47, .54), (.02, .13, .155)), 'planeta': ((.05, .25, .70), (.06, .26, .72))}
STREFY = [('Kabiny biodra|Balkony biodra|Galeria biodra|Okna biodra|Apartament|Ramy balkonów biodra', 'biodro'),
          ('Kabiny błotnika|Balkony błotnika|Galeria dziobowa|Okna błotnika|Salon burtowy|Lobby burtowe|Ramy balkonów błotnika', 'blotnik'),
          ('Okna kadłuba|Dno kanałów|Ściany kanałów|Atrium', 'kanal'), ('Most widokowy|Pomost', 'most'),
          ('Salon rufowy|Próg rufowy|Listwa rufowa', 'salon-rufowy'),
          ('Hotel|Restauracja|Salon widokowy|Antresola|Mostek|Gródź|Słupki|Kopuła czujników|Szkło restauracji|Szkło salonu', 'hotel'),
          ('Promenada|Wyposażenie|Żebra dachu|Grzbiet dachu|Szkło', 'promenada'), ('Salon pod gwiazdami|Szklane dno', 'salon-dolny'), ('Teatr', 'teatr'),
          ('Pokład łodziowy|Szalupy|Promy|Przystań|Dno zatoki|Ramy pasa|Osłona zatoki', 'lodzie'),
          ('Reaktor|Rury reaktora|Łoża|Ruszt|Zrębnica reaktora', 'reaktor'), ('Przewody', 'przewody'), ('Galeria stępki|Pierścień|Wrota', 'spod'),
          ('Światła dziobowe|Światło czuba', 'czolo')]
# podkłady płyt sklejone w kilka brył kadłuba, żeby komórek rdzenia nie było więcej niż płyt
RDZENIE = [('Biodro|Kołnierz gondoli|Warga', 'biodro'), ('Błotnik|Ogon błotnika', 'blotnik'), ('Bark|Nos|Ogon kropli|Przypora|Kołnierz ogona', 'kropla'), ('', 'wanna')]
POZA_BRYLA = ['czesc__bron-', 'czesc__szyba-']
# Miara wnętrza warsztatu domyka szczeliny, więc żebrowany dach bez szyb dalej uznaje za kadłub i stawia pod nim belki. Fizyce są
# potrzebne (to sztywność żeber, podłóg i ścian), ale w promenadzie nikt ich nie zbudował. Z szyb idą więc promienie do środka,
# a belka, którą przez nie widać, dostaje `ukryta`: gra ją liczy, lecz nie rysuje.
PRZEZ_SZKLO = '''
    def przez_szklo(s, okna, zasieg=60.0):
        """Woksele widoczne przez tafle: promienie z punktow szyb do srodka, az do pierwszej nieprzezroczystej powierzchni."""
        n = 48; k = np.arange(n) + .5; fi = np.arccos(1 - k / n); te = np.pi * (1 + 5 ** .5) * k
        kier = np.stack([np.sin(fi) * np.cos(te), np.sin(fi) * np.sin(te), np.cos(fi)], 1)                  # polkula wokol +Z
        wid = np.zeros(tuple(s.n), bool)
        for v in okna:
            T = v['P'][v['T']]; nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); pole = np.linalg.norm(nn, axis=1); N = nn.sum(0); N /= max(np.linalg.norm(N), 1e-9)
            U = np.cross(N, (1, 0, 0) if abs(N[0]) < .8 else (0, 1, 0)); U /= np.linalg.norm(U); W = np.cross(N, U)
            D = -(kier[:, :1] * U + kier[:, 1:2] * W + kier[:, 2:] * N)
            wyb = np.argsort(-pole)[:40]; Q = np.concatenate([T[wyb].mean(1), (T[wyb, 0] + T[wyb, 1]) / 2]) - N * s.h
            q = np.repeat(Q, len(D), 0); d = np.tile(D, (len(Q), 1)) * (s.h * .5)
            for _ in range(int(zasieg / (s.h * .5))):
                I = np.floor((q - s.o) / s.h).astype(int); ok = np.all((I >= 0) & (I < s.n), axis=1); q, d, I = q[ok], d[ok], I[ok]
                ok = ~s.pow[I[:, 0], I[:, 1], I[:, 2]]; q, d, I = q[ok], d[ok], I[ok]
                if not len(q): break
                wid[I[:, 0], I[:, 1], I[:, 2]] = True; q = q + d
        return _dyl6(wid)

    def _glebokosc('''
LATKI = [('wnetrze.py', '\n    def _glebokosc(', PRZEZ_SZKLO)]
OSLONY = 'Dach$|Wstęga|Osłona reaktora|Płetwa|Żaluzje|Zrębnica dachu'            # płyty nadbudówki; jej reszta to lekka zabudowa


def slug(n):
    n = unicodedata.normalize('NFKD', n.replace('ł', 'l').replace('Ł', 'L')).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')


def zapisz(plik, dane):
    plik.parent.mkdir(parents=True, exist_ok=True)
    plik.write_text(json.dumps(dane, ensure_ascii=False), encoding='utf8')


# ------------------------------------------------------------------ Blender
def farby(bpy, W):
    """Proste materiały z barwą, metalem i świeceniem w skali gry."""
    import materialy
    materialy.zbuduj(W.PALETA, prosto=True)
    for n in list(W.PALETA):
        if n.startswith('szyba'):
            m = bpy.data.materials.new('szkło')
            m.use_nodes = True
            bs = m.node_tree.nodes['Principled BSDF']
            bs.inputs['Base Color'].default_value = (*W.PALETA[n].diffuse_color[:3], 1)
            bs.inputs['Roughness'].default_value = .05
            W.PALETA[n].name = 'źródło ' + n
            m.name = 'TN • ' + n
            W.PALETA[n] = m
        elif n in EMISJA:
            W.PALETA[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = EMISJA[n]
    for stara, nowa in MATERIALY.items():
        W.PALETA[stara].name = nowa


class Zbior:
    """Ściany zbierane pod nazwami obiektów wyjściowych."""

    def __init__(s):
        s.ob = {}

    def dodaj(s, nazwa, V, F, M, G):
        o = s.ob.setdefault(nazwa, dict(V=[], F=[], M=[], G=[]))
        k = len(o['V'])
        o['V'] += [tuple(map(float, v)) for v in V]
        o['F'] += [tuple(i + k for i in f) for f in F]
        o['M'] += list(M)
        o['G'] += list(G)


def zbity(V, F, M, G):
    """Tylko używane wierzchołki."""
    uz = sorted({i for f in F for i in f})
    nr = {i: k for k, i in enumerate(uz)}
    return [V[i] for i in uz], [tuple(nr[i] for i in f) for f in F], M, G


def tnij(V, F, M, G, ciecia, zaslep=True, szpara=0.0):
    """Bryła pocięta płaszczyznami x = const: {numer kawałka: (V, F, M, G)}; przekroje zaślepione.
    szpara: o tyle cofa się przekrój, żeby warsztat nie zgrzał kawałków z powrotem (skleja punkty bliższe niż 0,002 j.)."""
    import bmesh
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V]
    nazwy = sorted(set(M))
    for f, m, g in zip(F, M, G):
        try:
            q = bm.faces.new([vs[i] for i in f])
        except ValueError:
            continue
        q.material_index, q.smooth = nazwy.index(m), g
    for x in ciecia:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=(x, 0, 0), plane_no=(1, 0, 0))
    po = defaultdict(list)
    for f in bm.faces:
        x = f.calc_center_median().x
        po[sum(x > c for c in ciecia)].append(f)
    wy = {}
    for k, sc in po.items():
        b, vm = bmesh.new(), {}
        for f in sc:
            q = b.faces.new([vm.get(v) or vm.setdefault(v, b.verts.new(v.co)) for v in f.verts])
            q.material_index, q.smooth = f.material_index, f.smooth
        if zaslep:
            kr = [e for e in b.edges if len(e.link_faces) == 1 and any(all(abs(v.co.x - c) < 2e-3 for v in e.verts) for c in ciecia)]
            if kr:
                for f in bmesh.ops.holes_fill(b, edges=kr, sides=0)['faces']:
                    s = next((x for e in f.edges for x in e.link_faces if x is not f), None)
                    f.material_index, f.smooth = s.material_index if s else 0, False
        if szpara:
            sr = sum(v.co.x for v in b.verts) / len(b.verts)
            for v in b.verts:
                if any(abs(v.co.x - c) < 2e-3 for c in ciecia):
                    v.co.x += szpara if sr > v.co.x else -szpara
        b.verts.index_update()
        wy[k] = ([v.co[:] for v in b.verts], [tuple(v.index for v in f.verts) for f in b.faces], [nazwy[f.material_index] for f in b.faces], [f.smooth for f in b.faces])
        b.free()
    bm.free()
    return wy


def arkusz(V, F):
    """Ściany zewnętrznego arkusza cienkiej zamkniętej szyby (druga ściana i obrzeże odpadają)."""
    import numpy as np
    from mathutils.bvhtree import BVHTree
    P = np.array(V, float)
    drz = BVHTree.FromPolygons(P.tolist(), [list(f) for f in F])
    n = np.array([np.cross(P[list(f)], np.roll(P[list(f)], -1, 0)).sum(0) for f in F]) / 2
    pole = np.linalg.norm(n, axis=1)
    n /= np.maximum(pole, 1e-12)[:, None]
    c = np.array([P[list(f)].mean(0) for f in F])
    sc = []                                 # ściana arkusza ma tuż za sobą drugą, zwróconą w przeciwną stronę; obrzeże nie ma
    for i in range(len(F)):
        if pole[i] > 1e-6:
            t = drz.ray_cast((c[i] - n[i] * 1e-3).tolist(), (-n[i]).tolist(), .4)
            if t[2] is not None and n[t[2]] @ n[i] < -.8:
                sc.append(i)
    kr = defaultdict(list)
    for i in sc:
        for a, b in zip(F[i], F[i][1:] + F[i][:1]):
            kr[min(a, b), max(a, b)].append(i)
    r = {i: i for i in sc}

    def f(i):
        while r[i] != i:
            r[i] = r[r[i]]
            i = r[i]
        return i
    for l in kr.values():
        for i in l[1:]:
            if n[i] @ n[l[0]] > 0:          # ściany szyby bez obrzeża stykają się krawędzią, ale to dalej dwa arkusze
                r[f(i)] = f(l[0])
    gr = defaultdict(list)
    for i in sc:
        gr[f(i)].append(i)
    C = (P.min(0) + P.max(0)) / 2
    na_zew = np.array([0, np.sign(C[1]) * (abs(C[1]) > 2), -1.0 if C[2] < -25 else .6])
    if not gr:
        return []
    ocena = lambda l: float((pole[l] * (((c[l] - C) * n[l]).sum(1) + .15 * n[l] @ na_zew)).sum())
    return max(gr.values(), key=lambda l: ocena(np.array(l)))


def scena_plyt():
    import bpy
    import numpy as np
    from mathutils import Matrix, Vector
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(TU), str(TU.parent)]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import sklad
    import warsztat as W
    from oddalenie import bryly
    farby(bpy, W)
    sklad.POZIOM[0] = 'gra'
    sklad.zbuduj()
    Z, osie, mocowania, bron, silniki = Zbior(), {}, {}, [], []
    nr_szyby, szklo, zrodla = 0, Counter(), {}
    ciecia = lambda x0, x1, k: [q * k for q in range(math.floor(x0 / k) + 1, math.ceil(x1 / k)) if x0 + .5 < q * k < x1 - .5]
    pivot = {c.nazwa: c.pivot for c in W.CZESCI if c.pivot}
    for c in W.CZESCI:
        if not c.f or c.dzial == 'broń':            # działka rysuje gra, bo się obracają; tu zostaje podstawa
            continue
        n, strona = re.fullmatch(r'(.*?)(?: ([LP]))?', c.nazwa).groups()
        st = f'-{strona.lower()}' if strona else ''
        V = np.array(c.v, float) * SKALA
        if n.startswith('Podstawa obrony'):
            i = len(bron) + 1
            o = np.array(pivot[c.nazwa.replace('Podstawa obrony', 'Obrona punktowa')]) * SKALA
            _, _, vt = np.linalg.svd(V - V.mean(0))
            z = vt[2] * np.sign(vt[2] @ (o - V.mean(0)) or 1)
            os_x = np.array([1.0, 0, 0]) - z * z[0]
            os_x /= np.linalg.norm(os_x)
            nazwa = f'detal__bron-tndzialko-{i:03}'
            osie[nazwa] = Matrix((os_x, np.cross(z, os_x), z)).transposed().to_4x4()
            osie[nazwa].translation = Vector(o)
            r = float(np.linalg.norm((V - o) - ((V - o) @ z)[:, None] * z, axis=1).max())
            mocowania[nazwa] = dict(wieniec=round(r * .8, 2), kurs=0.0, wieza=c.nazwa)
            bron.append((nazwa, c.nazwa))
            Z.dodaj(nazwa, V, c.f, c.m, c.g)
            continue
        if n.startswith('Dysza'):
            nazwa = 'systemy__silnik-' + slug(c.nazwa)
            o = np.array(c.pivot) * SKALA
            osie[nazwa] = Matrix.Translation(Vector(o))
            zar = V[sorted({i for f, m in zip(c.f, c.m) if m == 'zar' for i in f})]
            silniki.append(dict(nazwa=nazwa, wylot=o.tolist(), promien=float(np.ptp(zar[:, 1])) / 2))
            Z.dodaj(nazwa, V, c.f, c.m, c.g)
            continue
        b = bryly(c.f)
        gr = np.r_[np.flatnonzero(np.r_[True, np.diff(b) > 0]), len(c.f)]
        strefa = next((s for w, s in STREFY if re.match(w, n)), None)
        for x, y in zip(gr[:-1], gr[1:]):
            Vb, Fb, Mb, Gb = zbity(V, c.f[x:y], c.m[x:y], c.g[x:y])
            P = np.array(Vb)
            lo, hi = P.min(0), P.max(0)
            dl = float(hi[0] - lo[0])
            if Mb[0].startswith('szyba'):
                zost = arkusz(Vb, Fb)
                szklo['bryły'] += 1
                szklo['ściany'] += len(Fb)
                if not zost:
                    szklo['bez arkusza'] += 1
                    continue
                Vb, Fb, Mb, Gb = zbity(Vb, [Fb[i] for i in zost], [Mb[i] for i in zost], [Gb[i] for i in zost])
                szklo['zostało'] += len(Fb)
                pole = sum(float(np.linalg.norm(np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]))) / (2 if len(f) == 3 else 1) for f in (c_f for c_f in zbity(V, c.f[x:y], c.m[x:y], c.g[x:y])[1])) / 2
                if c.dzial == 'nadbudówka' and float((hi - lo).max()) >= 7 and pole > 12:     # tafla zewnętrzna; balustrady jadą z pokładem
                    t = TAFLA if re.match('Szkło|Szklane|Salon rufowy|Teatr', n) else KOMORKA
                    ci = ciecia(lo[0], hi[0], t) if dl > 1.5 * t else []
                    for q in (tnij(Vb, Fb, Mb, Gb, ci, False) if ci else {0: (Vb, Fb, Mb, Gb)}).values():
                        nr_szyby += 1
                        Z.dodaj(f'szyba__{nr_szyby:03}', *q)
                        nn = np.array([np.cross(p, np.roll(p, -1, 0)).sum(0) for p in (np.array([q[0][i] for i in f]) for f in q[1])])
                        if np.linalg.norm(nn.sum(0)) < .3 * np.linalg.norm(nn, axis=1).sum():
                            print('UWAGA szyba z obu ścianami:', nr_szyby, c.nazwa)
                        zrodla[f'szyba__{nr_szyby:03}'] = dict(z=c.nazwa, srodek=[round(float(v), 2) for v in (np.min(q[0], 0) + np.max(q[0], 0)) / 2])
                    continue
            oslona = c.dzial == 'nadbudówka' and re.match(OSLONY, n)
            if oslona or c.dzial == 'kadłub' and not strefa:
                if not oslona and Mb[0] in ('szew', 'wnetrze') and float((hi - lo).max()) > 12:
                    Z.dodaj(f'pancerz__kadlub-{next(q for w, q in RDZENIE if re.match(w, n))}{st}', Vb, Fb, Mb, Gb)
                    continue
                # długą płytę tniemy w poprzek okrętu: przekrój jest płaski, więc zamyka się czysto, a szew wygląda jak wręga
                kaw = tnij(Vb, Fb, Mb, Gb, ciecia(lo[0], hi[0], PLYTA[1]), szpara=.008).values() if dl > PLYTA[0] else [(Vb, Fb, Mb, Gb)]
                for q in kaw:
                    Z.dodaj(('pancerz__nadbudowka-' if oslona else 'pancerz__') + slug(c.nazwa), *q)
                continue
            if not strefa and c.dzial in ('detal', 'napęd') and dl < 1.2 * KOMORKA:
                Z.dodaj('emisja__' + slug(c.nazwa), Vb, Fb, Mb, Gb)              # jedzie z najbliższą płytą
                continue
            wzor = f'systemy__strefa-{strefa}{st}-{{:02d}}' if strefa else 'emisja__' + slug(c.nazwa) + '-{:02d}'
            k0 = math.floor(lo[0] / KOMORKA)
            if dl > .7 * KOMORKA and (ci := ciecia(lo[0], hi[0], KOMORKA)):
                for k, q in tnij(Vb, Fb, Mb, Gb, ci).items():
                    Z.dodaj(wzor.format(math.floor((ci[k - 1] + .1) / KOMORKA) + 20 if k else math.floor((ci[0] - .1) / KOMORKA) + 20), *q)
            else:
                Z.dodaj(wzor.format(math.floor((lo[0] + hi[0]) / 2 / KOMORKA) + 20), Vb, Fb, Mb, Gb)
    zapisz(EKS / 'szyby.json', zrodla)          # z której części modelu jest tafla: `dopisz` zna po tym przedział z powietrzem
    if sys.argv[-1] == 'szyby':
        return
    obiekty, ile = [], Counter()
    for nazwa, o in sorted(Z.ob.items()):
        me = bpy.data.meshes.new(nazwa)
        M = osie.get(nazwa)
        Vw = [tuple(M.inverted() @ Vector(v)) for v in o['V']] if M else o['V']
        me.from_pydata(Vw, [], o['F'])
        uz = sorted(set(o['M']))
        for m in uz:
            me.materials.append(W.PALETA[m])
        me.polygons.foreach_set('material_index', [uz.index(m) for m in o['M']])
        me.polygons.foreach_set('use_smooth', o['G'])
        me.validate()
        me.set_sharp_from_angle(angle=math.radians(40))
        ob = bpy.data.objects.new(nazwa, me)
        if ob.name != nazwa:
            raise ValueError('Powtórzona nazwa ' + nazwa)
        if M:
            ob.matrix_world = M
        bpy.context.scene.collection.objects.link(ob)
        ob.select_set(True)
        obiekty.append(ob)
        ile[nazwa.split('__')[0] + ('__strefa' if '__strefa' in nazwa else '')] += sum(len(p.vertices) - 2 for p in me.polygons)
    bpy.context.view_layer.objects.active = obiekty[0]
    bpy.context.view_layer.update()
    EKS.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(EKS / f'{MODEL}.glb'), export_format='GLB', use_selection=True, export_apply=True,
                              export_animations=False, export_lights=False, export_cameras=False)
    zapisz(EKS / 'raport.json', dict(trojkatyRazem=sum(ile.values()), warstwy=dict(pancerz=dict(trojkaty=ile['pancerz'])), materialy=sorted({m.name for ob in obiekty for m in ob.data.materials}),
                                     silnikiMain=silniki, mocowania=mocowania, bron=bron, szyby=nr_szyby))
    print(f'EKSPORT {sum(ile.values())} trójkątów, {len(obiekty)} obiektów: {dict(ile)}; szyby {nr_szyby} {dict(szklo)}; silniki {len(silniki)}, działka {len(bron)}')


def scena_lod():
    """Poziomy na oddalenie z tymi samymi nazwami materiałów co płyty."""
    import bpy
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(TU), str(TU.parent)]
    import warsztat as W
    for nr in (1, 2):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        W.PALETA.clear()
        farby(bpy, W)
        with bpy.data.libraries.load(str(JACHT / 'lod' / f'jacht-lod{nr}.blend')) as (a, b):
            b.objects = a.objects
        for ob in b.objects:
            bpy.context.scene.collection.objects.link(ob)
            for gn in ob.material_slots:
                gn.material = W.PALETA[gn.material.name.split(' • ')[1].split('.')[0]]
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
        (ROBOCZY / 'lod').mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(ROBOCZY / 'lod' / f'{MODEL}-lod{nr}.glb'), export_format='GLB', use_selection=True, export_apply=True,
                                  export_animations=False, export_lights=False, export_cameras=False)


# ------------------------------------------------------------------ warsztat fizyki
def przygotuj():
    for kat in (NARZEDZIA, EKS, FIZ, SKLAD):
        kat.mkdir(parents=True, exist_ok=True)
    for skrypt in WARSZTAT.glob('*.py'):
        shutil.copy2(skrypt, NARZEDZIA)
    reguly = [('^systemy__silnik-', 'czesc', 'silnik', 'obiekt', {}), ('^systemy__strefa-(reaktor|przewody)', 'czesc', 'system', 'obiekt', {}),
              ('^systemy__strefa-', 'czesc', 'nadbudowka', 'obiekt', {}), ('^szyba__', 'czesc', 'szyba', 'obiekt', {}),
              ('^pancerz__kadlub-', 'czesc', 'kadlub', 'siatka', dict(cel=40.)), ('^pancerz__nadbudowka-', 'plyta', 'auto-nadbudowka', 'skupiska', dict(cel=CEL)),
              ('^pancerz__', 'plyta', 'auto', 'skupiska', dict(cel=CEL))]
    # łatki Aquili: węzeł bez trzech niezależnych podpór znika, a słup dostaje poziomy bliżej końców
    sys.path.insert(0, str(TU.parents[1] / 'supercapital_tn'))
    from eksport_gry import PODPORY, SLUPY
    for skrypt, stare, nowe in (('szkielet.py', *PODPORY), ('rzadki.py', *SLUPY), *LATKI):
        tekst = (NARZEDZIA / skrypt).read_text(encoding='utf8')
        if tekst.count(stare) != 1:
            raise ValueError(f'{skrypt}: warsztat się zmienił, łatka nie pasuje')
        (NARZEDZIA / skrypt).write_text(tekst.replace(stare, nowe), encoding='utf8')
    zapisz(FIZ / 'napisy.json', dict(farba=dict(baseColorFactor=[.1, .1, .1, 1], roughnessFactor=.5), points=[]))
    with (NARZEDZIA / 'modele.py').open('a', encoding='utf8') as plik:
        plik.write(f'\nMODELE[{MODEL!r}] = ' + repr(dict(katalog=MODEL, glb=f'eksport/{MODEL}.glb', wyjscie=f'{MODEL}-plyty.glb', skala=1, od_srodka=True, oczko=OCZKO, reguly=reguly,
                                                               bryla_pomin=POZA_BRYLA)))
        plik.write('\nL_PLYTA, L_KAWAL, MALA = %r, %r, %r\n' % PLYTA)
        plik.write("RODZAJE['szyba'] = dict(opis='tafla szkla (jeden arkusz)', mocowanie=.45, gestosc=.6)\n")
        plik.write(f'REPO = {str(REPO)!r}\nDANE_REPO = {str(SKLAD)!r}\n')


def barwy(plik):
    """Stałe barwy materiałów, których kolor w Blenderze pochodzi z szumu."""
    import struct
    b = plik.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    for m in j['materials']:
        k = Z_SZUMU.get(m['name'].removeprefix('TN • '))
        if k:
            m.setdefault('pbrMetallicRoughness', {})['baseColorFactor'] = [*k[0], 1]
            if k[1]:
                m['emissiveFactor'] = list(k[1])
                m.pop('extensions', None)
    s = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    s += b' ' * (-len(s) % 4)
    reszta = b[20 + n:]
    plik.write_bytes(b[:8] + struct.pack('<II', 20 + len(s) + len(reszta), len(s)) + b[16:20] + s + reszta)


def konstrukcja():
    """Krata w pełnych częściach kadłuba. Szyb nie liczy, więc pod szklanym dachem i w galeriach nie ma belek."""
    import numpy as np
    sys.path.insert(0, str(NARZEDZIA))
    import glb as G
    import wnetrze
    V, _ = G.obiekty(str(EKS / f'{MODEL}-plyty.glb'), trojkaty=True)
    pomin = ('czesc__bron-', 'czesc__szyba-')
    B = wnetrze.Wnetrze(V, 1.0, pomin=pomin)
    P = np.concatenate([v['P'] for n, v in V.items() if not n.startswith(pomin)])
    k, z = KROK, np.arange(np.floor(P[:, 2].min()), np.ceil(P[:, 2].max()) + 1, .5)
    wezly, kolumny = [], {}
    for i in range(math.floor(P[:, 0].min() / k), math.ceil(P[:, 0].max() / k) + 1):
        for j in range(0, math.ceil(P[:, 1].max() / k) + 1):
            w = B.odleglosc(np.c_[np.full(len(z), i * k), np.full(len(z), j * k), z], sym=True) >= 1.4
            gr = np.flatnonzero(np.diff(np.r_[False, w, False].astype(int)))
            pary = []
            for a, b in zip(gr[::2], gr[1::2]):
                z0, z1 = z[a], z[b - 1]
                n = max(1, math.ceil((z1 - z0) / k))
                pary.append([z0 if (i + j) % 2 else z1] if n == 1 else [z0 + (z1 - z0) * (q + .5) / n for q in range(n)] if n < 3 else list(np.linspace(z0, z1, n)))
            for s in ((1, -1) if j else (1,)):
                kol = kolumny[i, s * j] = []
                for odc in pary:
                    kol.append(list(range(len(wezly), len(wezly) + len(odc))))
                    wezly += [(float(i * k), float(s * j * k), float(q)) for q in odc]
    W = np.array(wezly)
    belki = {}

    def polacz(a, b, klasa):
        for kl in (klasa, 'trzeciorzedna'):
            if B.belka(W[a], W[b], PRZEKROJE[kl] / 2, sym=True) >= 0:
                belki.setdefault((min(a, b), max(a, b)), kl)
                break
    for (i, j), kol in kolumny.items():
        for odc in kol:
            for a, b in zip(odc, odc[1:]):
                polacz(a, b, 'trzeciorzedna')
        for (di, dj), klasa in (((1, 0), 'glowna' if j % 2 == 0 else 'drugorzedna'), ((0, 1), 'drugorzedna')):
            for odc in kol:
                for a in odc:
                    kand = [b for o in kolumny.get((i + di, j + dj), []) for b in o if abs(W[b][2] - W[a][2]) < .8 * k]
                    for b in sorted(kand, key=lambda b: abs(W[b][2] - W[a][2]))[:2]:
                        polacz(a, b, klasa)
    while True:                             # bez węzłów zwisających: stężenia potrzebują trzech prętów
        st = Counter(i for p in belki for i in p)
        dobre = {p: kl for p, kl in belki.items() if min(st[p[0]], st[p[1]]) >= 3}
        if len(dobre) == len(belki):
            break
        belki = dobre
    r = list(range(len(wezly)))

    def f(i):
        while r[i] != i:
            r[i] = r[r[i]]
            i = r[i]
        return i
    for a, b in belki:
        r[f(a)] = f(b)
    grupy = defaultdict(list)
    for i in {q for p in belki for q in p}:
        grupy[f(i)].append(i)
    ciala = sorted(grupy.values(), key=len, reverse=True)
    print('KRATA składowe:', [len(c) for c in ciala[:12]])
    nowy = {i: q for q, i in enumerate(sorted(ciala[0]))}
    lista = [dict(a=nowy[a], b=nowy[b], klasa=kl, przekroj=dict(rodzaj='dwuteownik' if kl == 'glowna' else 'skrzynka', w=PRZEKROJE[kl], h=PRZEKROJE[kl]))
             for (a, b), kl in sorted(belki.items()) if a in nowy and b in nowy]
    zapisz(EKS / 'szkielet.json', dict(uklad='+X dziób, +Y lewa burta, +Z góra', przekroje=PRZEKROJE, wezly=[wezly[i] for i in nowy], belki=lista))
    with (FIZ / 'oryginaly.sha256').open('w', encoding='utf8') as kontrola:
        for nazwa in ('szkielet.json', 'raport.json', f'{MODEL}.glb'):
            print(hashlib.sha256((EKS / nazwa).read_bytes()).hexdigest(), f'eksport/{nazwa}', file=kontrola)
    print(f'KRATA {len(nowy)} węzłów, {len(lista)} belek')


def ukryj(okruchy, siatki):
    """Zbiór belek widocznych przez szkło: co najmniej 1,5 j. osi leży w miejscu, które widać z którejś tafli."""
    import numpy as np
    import wnetrze
    okna = [v for n, v in siatki.items() if n.startswith('czesc__szyba-')]
    W = wnetrze.Wnetrze({n: v for n, v in siatki.items() if not n.startswith(tuple(POZA_BRYLA))}, 1.0)
    widac = W.przez_szklo(okna)
    for nazwa, sj in okruchy.items():
        for e in sj['belki']:                       # lekki statek: smuklejsze belki w miejscu tych, które wymierzył warsztat
            if e.get('obiekt') is None and e.get('przekroj'):
                e['przekroj'].update({k: round(e['przekroj'][k] * SMUKLE, 3) for k in ('w', 'h')})
        P, n, dl = np.array(sj['wezly'], float)[:, :3], 0, 0.
        for e in sj['belki']:
            e.pop('ukryta', None)
            if e.get('obiekt') is not None:
                continue
            a, b = P[e['a']], P[e['b']]
            L = float(np.linalg.norm(b - a))
            q = a + (b - a) * ((np.arange(max(2, math.ceil(L * 2))) + .5) / max(2, math.ceil(L * 2)))[:, None]
            I = np.floor((q - W.o) / W.h).astype(int)
            ok = np.all((I >= 0) & (I < W.n), axis=1)
            if widac[tuple(I[ok].T)].sum() * L / len(q) >= 1.5:
                e['ukryta'] = 1
                n, dl = n + 1, dl + L
        print(f'szkielet {nazwa}: {n} z {len(sj["belki"])} belek przechodzi przez oszklone wnętrza ({dl:.0f} j.)')


def dopisz():
    """Do `plyty.json` obu profili: masa, podpory i wieńce działek (jak przy Aquili) oraz przedziały z powietrzem."""
    sys.path[:0] = [str(TU.parents[1]), str(NARZEDZIA)]
    import glb as G
    import przedzialy
    from dolne_baterie import koduj
    raport = json.loads((EKS / 'raport.json').read_text(encoding='utf8'))
    zrodlo = {f: json.loads((EKS / f / 'plyty.json').read_text(encoding='utf8')) for f in ('.', 'rzadki')}
    ob = zrodlo['.']['obiekty']
    dolne = [e for e in ob if e['nazwa'].startswith('czesc__bron-') and e['transformacja']['macierz'][2][2] < 0]
    dane = json.loads(subprocess.check_output(['node', TU.parents[1] / 'mars/podparcie.mjs', EKS, json.dumps([e['transformacja']['poczatek'] for e in dolne]), MODEL], cwd=REPO))
    podpory = dict(zip((e['nazwa'] for e in dolne), dane['podpory']))
    ludzie = json.loads((JACHT / 'ludzie.json').read_text(encoding='utf8'))['ludzie']
    siatki, _ = G.obiekty(str(EKS / f'{MODEL}-plyty.glb'), trojkaty=True)
    przed, przydzial, kto = przedzialy.policz(ob, siatki, json.loads((EKS / 'szyby.json').read_text(encoding='utf8')), ludzie)
    przedzialy.raport(przed, przydzial, kto, ob)
    zapisz(EKS / 'ludzie-przedzialy.json', kto)
    print('objętość', dane['objetosc'], 'podpory:', podpory)
    kosci = {f: json.loads((EKS / f / 'szkielet-fizyka.json').read_text(encoding='utf8')) for f in zrodlo}
    ukryj(kosci, siatki)
    for folder, sj in kosci.items():
        (SKLAD / MODEL / folder / 'szkielet-fizyka.json').write_bytes(koduj(sj))
    for folder, pj in zrodlo.items():
        pj['objetoscDoMasy'], pj['przedzialy'] = dane['objetosc'], przed
        for e in pj['obiekty']:
            if e['nazwa'] in podpory:
                e['podpora'] = podpory[e['nazwa']]
            m = raport['mocowania'].get(e.get('obiektSceny'))
            if m:
                e['wieniec'], e['kursSpoczynkowy'] = m['wieniec'], m['kurs']
            if e['nazwa'] in przydzial:
                e['przedzial'], normalna = przydzial[e['nazwa']]
                if normalna:
                    e['normalna'] = normalna
        (SKLAD / MODEL / folder / 'plyty.json').write_bytes(koduj(pj))


def ludzie():
    """Pasażerowie i postacie (Microsoft Rocketbox, MIT: licencja jedzie z plikiem)."""
    blender('-P', TU / 'ludzie_gra.py', '--', 'postacie', 'pasazerowie')
    for skad, dokad in ((ROBOCZY / 'ludzie/postacie.bin', 'ludzie/postacie.bin'), (ROBOCZY / 'ludzie/pasazerowie.json', f'statki-szkielet/{MODEL}/pasazerowie.json'),
                        (JACHT / 'ludzie/zrodlo-rocketbox/LICENSE.md', 'ludzie/LICENSE.md')):
        cel = REPO / 'assets' / dokad
        cel.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(skad, cel)
        print('do gry:', cel.relative_to(REPO), cel.stat().st_size // 1024, 'KB')


def wydaj():
    """Sprawdzony zestaw do gry, potem trzy poziomy na oddalenie."""
    for plik in sorted((SKLAD / MODEL).rglob('*')):
        cel = REPO / 'assets/statki-szkielet' / MODEL / plik.relative_to(SKLAD / MODEL)
        if plik.is_file() and not (cel.exists() and cel.read_bytes() == plik.read_bytes()):
            cel.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(plik, cel)
            print('do gry:', cel.relative_to(REPO))
    (REPO / '.tmp/hullfall-lod').mkdir(parents=True, exist_ok=True)
    for nr in (1, 2):
        shutil.copy2(ROBOCZY / 'lod' / f'{MODEL}-lod{nr}.glb', REPO / '.tmp/hullfall-lod')
    for skrypt in ('hullfall-lod', 'hullfall-lod-posredni'):
        subprocess.run(['node', f'scripts/{skrypt}.mjs', MODEL], cwd=REPO, check=True)


def blender(*argumenty):
    subprocess.run(['C:/Program Files/Blender Foundation/Blender 5.2/blender.exe', '-b', '--factory-startup', '--python-exit-code', '1', *map(str, argumenty)], check=True, cwd=REPO)


def main(etapy):
    import os
    os.environ.setdefault('PYTHONUTF8', '1')
    os.environ.setdefault('OPENBLAS_NUM_THREADS', '6')
    sys.stdout.reconfigure(line_buffering=True)
    warsztat = lambda skrypt, *a: subprocess.run([sys.executable, '-u', NARZEDZIA / f'{skrypt}.py', MODEL, *a], check=True)
    if 'plyty' in etapy or 'narzedzia' in etapy:
        przygotuj()
    if 'plyty' in etapy:
        blender('--python', __file__, '--python', NARZEDZIA / 'plyty_glb.py', '--', MODEL)
        sys.path.insert(0, str(TU.parents[1]))
        from scianki_plyt import scianki                 # ścianki cięcia bez klinów wystających z blachy
        scianki(EKS / f'{MODEL}-plyty.glb')
        barwy(EKS / f'{MODEL}-plyty.glb')
    if 'szyby' in etapy:
        blender('--python', __file__, '--', 'szyby')
    if 'konstrukcja' in etapy:
        konstrukcja()
    if 'pelny' in etapy:
        warsztat('szkielet')
        warsztat('sprawdz')
    if 'rzadki' in etapy:
        warsztat('rzadki')
        warsztat('sprawdz', 'rzadki')
    if 'dopisz' in etapy:
        dopisz()
    if 'lod' in etapy:
        blender('--python', __file__, '--', 'lod')
        for nr in (1, 2):
            barwy(ROBOCZY / 'lod' / f'{MODEL}-lod{nr}.glb')
    if 'ludzie' in etapy:
        ludzie()
    if 'gra' in etapy:
        wydaj()


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        scena_lod() if sys.argv[-1] == 'lod' else scena_plyt()
    else:
        main(sys.argv[1:] or ['plyty'])
