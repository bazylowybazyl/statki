"""Supercapital Terra Novy do gry: odrywane płyty, szkielet, gniazda wież, dysze i dalekie poziomy.

    python scripts/blender/supercapital_tn/eksport_gry.py [etap…]

Etapy (bez nazw — wszystkie po kolei): plyty, konstrukcja, pelny, rzadki, dopisz (z naprawą ścianek), lod, gra.
Sama barwa złota i miedzi (`FARBY_GRY`): farby, lod, gra. Same ścianki płyt w gotowym pliku (`scripts/scianki-plyt.mjs`): scianki, gra.
Potrzebny warsztat `.tmp/blender/fizyka-wspolne` (kopia robocza trafia do `.tmp/blender/tn-gra`).
Wynik: `assets/statki-szkielet/supercapital-tn/` i `assets/lod3d/supercapital-tn-lod*.bin`, podmieniane naraz w etapie `gra`.
Po zmianie geometrii trzeba przejść wszystkie etapy: nowe cięcie może zmienić numery płyt.
Ten sam skrypt liczy superkapitał: `scripts/blender/augusta_tn/eksport_gry.py` podmienia w nim nastawy i generator.
"""
import filecmp
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
REPO = TU.parents[2]
MODEL = 'supercapital-tn'
ROBOCZY = REPO / '.tmp/blender/tn-gra'
WARSZTAT = REPO / '.tmp/blender/fizyka-wspolne'
NARZEDZIA = ROBOCZY / 'fizyka-wspolne'
EKS = ROBOCZY / MODEL / 'eksport'
FIZ = ROBOCZY / MODEL / 'fizyka'
WYNIK = REPO / 'assets/statki-szkielet' / MODEL
SKLAD = ROBOCZY / 'sklad' / MODEL                   # tu warsztat odkłada sprawdzone pliki; do gry wchodzi cały zestaw (`wydaj`)
SKRYPT = __file__                                   # plik, który Blender uruchamia do budowy sceny
KATALOGI = [TU]                                     # moduły generatora: przed każdym poziomem detalu wczytywane od nowa
SKALA = 1.0                                         # model w pliku gry względem generatora; resztę do skali gry dokłada `uklad` rejestru

# Oś lampy i żaru rozpoznaje gra po nazwie materiału (`zasilanie.js`, `dysze3D.js`). Reszta zachowuje nazwę generatora.
MATERIALY = {'swiatlo': 'lampaBiala', 'okno': 'okno', 'lampa_c': 'lampaCzerwona', 'lampa_z': 'lampaZielona', 'zar': 'zar',
             'grafit': 'stalCiemna'}
ZAR = 'zar'                                         # farba żaru w dyszach: jej brzeg wyznacza wylot
WYLOTY = False                                      # zapisz wymiary wylotów w `plyty.json` (dysze Marsa: szczeliny i koła na jednym okręcie)
# Złoto i miedź tylko w grze: barwa, metaliczność, szorstkość. W czarnym kosmosie metal nie ma czego odbijać i z farbą z renderów
# okucia były ciemnobrązowe. Te same liczby ma `wiezeTN.js` (szorstkość × 0,8).
FARBY_GRY = {'zloto': ((.76, .47, .16), .35, .34), 'zloto_c': ((.45, .26, .095), .35, .42), 'miedz': ((.42, .19, .09), .5, .42)}
# Podstawa wieży → rodzaj w nazwie części. Broń i model wieży wybiera `src/okrety-szkielet/walka/gniazda.js`.
RODZAJE = [('Wieża główna', 'tnglowna', 36.18), ('Bateria', 'tnbateria', 16.08), ('Działko', 'tndzialko', 6.4)]
WYRZUTNIE = [('Wyrzutnia', 'tnvls', 1.0)]           # stanowiska bez wieży: początek nazwy, rodzaj, skala portów
RUFOWE = ()                                        # wieże w osi kadłuba, obrócone w spoczynku o pół obrotu
CEL = 72.0                                          # komórka jednej płyty [j.]
# Obiekty generatora sklejane przed cięciem: listwy i krawędzie jadą z płytami, podkłady i obrzeża z rdzeniem pióra.
PIORO = r'((?:Ostrze|Pokrywa|Pióro|Ogon) .*?\d)'
SCAL = [(r'(?:Krawędź|Czub) ' + PIORO.replace('(?:Ostrze|Pokrywa|Pióro|Ogon)', '(?i:ostrze|pokrywa|pióro|ogon)'), r'\1'),
        (r'Obrzeże ' + PIORO.replace('(?:Ostrze|Pokrywa|Pióro|Ogon)', '(?i:ostrze|pokrywa|pióro|ogon)'), r'\1 rdzeń'),
        (PIORO + ' (?:odwrót )?podkład', r'\1 rdzeń'),
        ('Listwa barku|Owiewka wieży głównej 1|Owiewka baterii 1', 'Bark'),
        ('Listwa biodra|Obręb biodra|Owiewka baterii [234]', 'Biodro'),
        ('Grzbiet dziobu', 'Grzbiet'), ('Mosiężna linia stępki', 'Listwa stępki'), ('Płetwa krawędź', 'Płetwa'),
        (r'(.+?)(?: dach)? podkład', r'\1 podkład')]


def slug(n):
    n = unicodedata.normalize('NFKD', n.replace('ł', 'l').replace('Ł', 'L')).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')


def zapisz(plik, dane):
    plik.write_text(json.dumps(dane, ensure_ascii=False), encoding='utf8')


# ------------------------------------------------------------------ Blender
def generator(poziom):
    """Buduje części okrętu na danym poziomie szczegółu. Zwraca warsztat."""
    sys.path.insert(0, str(TU))
    import materialy
    import okret
    import warsztat as W
    W.POZIOM = poziom
    materialy.zbuduj(W.PALETA, prosto=True)
    okret.zbuduj()
    return W


def model(poziom):
    """Okręt z generatora w pustej scenie. Zwraca bpy."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    W = generator(poziom)
    W.zapisz_obiekty()
    for farba, wartosci in FARBY_GRY.items():
        bs = W.PALETA[farba].node_tree.nodes['Principled BSDF']
        for pole, v in zip(('Base Color', 'Metallic', 'Roughness'), wartosci):
            bs.inputs[pole].default_value = (*v, 1) if pole == 'Base Color' else v
    for stara, nowa in MATERIALY.items():
        W.PALETA[stara].name = nowa
    for ob in bpy.context.scene.objects:            # układ blach służył tylko teksturom Cycles
        while ob.type == 'MESH' and ob.data.uv_layers:
            ob.data.uv_layers.remove(ob.data.uv_layers[0])
    return bpy


def do_skali(bpy):
    """Zmniejsza cały model do SKALA: kształt i miejsca obiektów, obroty zostają."""
    from mathutils import Matrix
    if SKALA != 1:
        for ob in bpy.context.scene.objects:
            ob.data.transform(Matrix.Scale(SKALA, 4))
            M = ob.matrix_world.copy()
            M.translation *= SKALA
            ob.matrix_world = M
        bpy.context.view_layer.update()
    return bpy


def scal(bpy):
    """Skleja obiekty według SCAL (każda burta osobno). Wierzchołki muszą już leżeć w układzie okrętu."""
    grupy = {}
    for ob in bpy.context.scene.objects:
        if ob.users_collection[0].name in ('Broń', 'Detal') or ob.name.startswith('Dysza'):
            continue
        n, strona = re.fullmatch(r'(.*?)( [LP])?', ob.name).groups()
        for wzor, cel in SCAL:
            m = re.fullmatch(wzor, n)
            if m:
                n = m.expand(cel)
                n = n[0].upper() + n[1:]
                break
        grupy.setdefault(n + (strona or ''), []).append(ob)
    for n, obiekty in grupy.items():
        glowny = next((o for o in obiekty if o.name == n), obiekty[0])
        if len(obiekty) > 1:
            with bpy.context.temp_override(active_object=glowny, object=glowny, selected_objects=obiekty, selected_editable_objects=obiekty):
                bpy.ops.object.join()
        glowny.name = n


def nazwa_gry(dzial, n):
    s = slug(n)
    if n.startswith('Dysza'):
        return 'systemy__silnik-' + s
    if dzial == 'Kadłub':
        return ('pancerz__kadlub-' if re.search('podkład|rdzeń', n) else 'pancerz__') + s
    if dzial == 'Nadbudówka':
        return ('pancerz__kadlub-' if 'podkład' in n else 'pancerz__nadbudowka-') + s
    if dzial in ('Systemy', 'Napęd'):
        return 'systemy__' + s
    if n.startswith('Napis'):
        return 'pancerz__' + s
    if n.startswith(('Orzeł', 'Lampy')):
        return 'emisja__' + s
    return 'detal__osprzet-' + s


def odetnij_litery(bpy, ob):
    """Litery napisu to osobny obiekt: jadą z tablicą pod sobą. Sama tablica zostaje pancerzem."""
    import bmesh
    nr = [i for i, s in enumerate(ob.material_slots) if s.material.name == 'TN • pas']
    litery = ob.copy()
    litery.data = ob.data.copy()
    litery.name = 'emisja__litery-' + ob.name.split('__')[1]
    ob.users_collection[0].objects.link(litery)
    for o, zostaja in ((ob, False), (litery, True)):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index in nr) != zostaja], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    return litery


def eksportuj_glb(bpy, plik, obiekty):
    for ob in bpy.context.scene.objects:
        ob.select_set(ob in obiekty)
    bpy.context.view_layer.objects.active = obiekty[0]
    bpy.ops.export_scene.gltf(filepath=str(plik), export_format='GLB', use_selection=True, export_apply=True,
                              export_animations=False, export_lights=False, export_cameras=False)


def scena_plyt():
    bpy = do_skali(model(1))
    from mathutils import Matrix
    obiekty, liczniki, mocowania, silniki, bron = [], {}, {}, [], []
    wieze = {ob.name: ob.matrix_world.copy() for ob in bpy.context.scene.objects if ob.users_collection[0].name == 'Broń'
             and not ob.name.startswith('Podstawa')}
    for ob in bpy.context.scene.objects:            # wierzchołki wprost w układzie okrętu
        if ob.users_collection[0].name != 'Broń' and not ob.name.startswith('Dysza'):
            ob.data.transform(ob.matrix_world)
            ob.matrix_world = Matrix.Identity(4)
    scal(bpy)
    for ob in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        n, dzial = ob.name, ob.users_collection[0].name
        if dzial == 'Broń':
            if n.startswith('Podstawa • '):
                wieza = n.split(' • ')[1]
                poczatek, rodzaj, r = next((q for q in RODZAJE if wieza.startswith(q[0])))
                M = wieze[wieza]
                ob.data.transform(M.inverted() @ ob.matrix_world)
                ob.matrix_world = M
            elif n.startswith('Wyrzutnia'):
                _, rodzaj, porty = next(q for q in WYRZUTNIE if n.startswith(q[0]))
                r = 0
            else:
                continue                            # wieże rysuje gra, bo się obracają
            liczniki[rodzaj] = liczniki.get(rodzaj, 0) + 1
            nowa = f'detal__bron-{rodzaj}-{liczniki[rodzaj]:03}'
            if r:
                mocowania[nowa] = dict(wieniec=r, kurs=math.pi if wieza in RUFOWE else 0.0, wieza=wieza)
            elif porty != 1:
                mocowania[nowa] = dict(skala=porty)
            bron.append((nowa, n))
        else:
            nowa = nazwa_gry(dzial, n)
        ob.name = nowa
        if ob.name != nowa:
            raise ValueError('Powtórzona nazwa ' + nowa)
        if nowa.startswith('systemy__silnik-'):
            zar = [ob.matrix_world @ ob.data.vertices[i].co for p in ob.data.polygons
                   if ob.material_slots[p.material_index].material.name == ZAR for i in p.vertices]
            silniki.append(dict(nazwa=nowa, wylot=list(ob.matrix_world.translation), promien=(max(v.y for v in zar) - min(v.y for v in zar)) / 2,
                                wysokosc=(max(v.z for v in zar) - min(v.z for v in zar)) / 2))
        obiekty.append(ob)
        if nowa.startswith('pancerz__napis'):
            obiekty.append(odetnij_litery(bpy, ob))
    bpy.context.view_layer.update()
    ile = lambda ob: sum(len(p.vertices) - 2 for p in ob.data.polygons)
    razem = sum(map(ile, obiekty))
    uzyte = sorted({s.material.name for ob in obiekty for s in ob.material_slots})
    eksportuj_glb(bpy, EKS / f'{MODEL}.glb', obiekty)
    zapisz(EKS / 'raport.json', dict(trojkatyRazem=razem, warstwy=dict(pancerz=dict(trojkaty=sum(ile(o) for o in obiekty if o.name.startswith('pancerz')))),
                                     materialy=uzyte, silnikiMain=silniki, mocowania=mocowania, bron=bron))
    print(f'{MODEL}: {razem} trójkątów, {len(obiekty)} obiektów, silniki {len(silniki)}, broń {liczniki}, materiały {len(uzyte)}')


def scena_lod():
    from mathutils import Matrix
    cel = REPO / '.tmp/hullfall-lod'
    cel.mkdir(parents=True, exist_ok=True)
    for poziom in (1, 2):
        for m in [m for m in sys.modules if getattr(sys.modules[m], '__file__', None) and Path(sys.modules[m].__file__).parent in KATALOGI]:
            if m not in ('__main__', 'eksport_gry'):
                del sys.modules[m]                  # generator trzyma stan w modułach
        bpy = do_skali(model(poziom + 1))
        obiekty = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
        for ob in obiekty:
            ob.data.transform(ob.matrix_world)
            ob.matrix_world = Matrix.Identity(4)
        eksportuj_glb(bpy, cel / f'{MODEL}-lod{poziom}.glb', obiekty)
        print(f'{MODEL} LOD{poziom}:', sum(len(p.vertices) - 2 for ob in obiekty for p in ob.data.polygons), 'trójkątów')


# ------------------------------------------------------------------ warsztat fizyki
def zmien(skrypt, stare, nowe):
    """Łatka własnej kopii warsztatu."""
    plik = NARZEDZIA / skrypt
    s = plik.read_text(encoding='utf8')
    if s.count(stare) != 1:
        raise ValueError(f'{skrypt}: warsztat się zmienił, łatka nie pasuje: {stare[:60]!r}')
    plik.write_text(s.replace(stare, nowe), encoding='utf8')


# Pióra są cienkie i długie, a dolny wachlarz leży pod górnym. Wspólne skrypty szkieletu zakładają zwarty kadłub, więc:
# 1) pokrycie rośnie od gotowej kraty na zewnątrz (bez prętów w powietrzu między piórami), a węzeł nie staje na samym czubku;
POKRYCIE = ('''        i = int(np.argmax(d))
        if d[i] <= POKRYCIE: break
        q = P[i] - N[i] * min(3.0, d[i] * 0.2); n0 = g.n;''', '''        i = int(np.argmax(np.where(d <= 36.0, d, -1.0)))
        if d[i] <= POKRYCIE:
            if d.max() <= POKRYCIE: break
            i = int(np.argmin(np.where(d > 36.0, d, np.inf)))
        q = P[i] - N[i] * min(3.0, d[i] * 0.2); c_ = g.P[int(np.argmin(np.linalg.norm(g.P[:g.n] - q, axis=1)))]
        q = q + (c_ - q) * min(0.4, 10.0 / d[i]); n0 = g.n;''')
# 2) węzeł, który mimo to nie ma trzech niezależnych podpór (koniec czubka), znika, a płyty trzymają się sąsiednich;
PODPORY = ('''    N = g.n; P = g.P[:N]; nm = len(g.B)
''', '''    for _ in range(6):
        zle = {s_[0] for k_, s_ in enumerate(stezenia(g, CFG.get('od_srodka', False))[4]) if len(s_) - 1 < min(k_, 3)}
        if not zle: break
        log('wezly bez trzech podpor usuniete:', [g.P[i].round().tolist() for i in zle])
        zost = [i for i in range(g.n) if i not in zle]; nowy = {i: k for k, i in enumerate(zost)}
        g.P[:len(zost)] = g.P[zost]; g.zr = [g.zr[i] for i in zost]; g.n = len(zost); g.n1 -= sum(1 for i in zle if i < g.n1)
        g.B = [dict(e, a=nowy[e['a']], b=nowy[e['b']]) for e in g.B if e['a'] in nowy and e['b'] in nowy]
        g.pary = set((min(e['a'], e['b']), max(e['a'], e['b'])) for e in g.B)
    N = g.n; P = g.P[:N]; nm = len(g.B)
''')
# 3) szkielet rzadki dostaje węzły tam, gdzie wręgi ich nie stawiają: w dolnym wachlarzu i w cienkich końcach piór;
PIORA = ('''    stez = []; jest = set(g.pary); pola = []''', '''    def miejsca(x0, x1):                                    # (jedno na przemian gora / dol, wszystkie) miejsca na wezel w siatce 9 j.
        kand = []; oba = []
        for qx in np.arange(math.ceil(x0 / 9) * 9, x1, 9.0):
            for j_, qy in enumerate(np.arange(0.0, float(yc.max()) + 9, 9.0)):
                zz = np.arange(Wn.o[2], Wn.o[2] + Wn.n[2] * Wn.h, 1.5)
                w = Wn.odleglosc(np.c_[np.full(len(zz), qx), np.full(len(zz), qy), zz], True) >= 3.2
                gr = np.flatnonzero(np.diff(np.r_[False, w, False].astype(int)))
                for a, b in zip(gr[::2], gr[1::2]):
                    z0, z1 = zz[a], zz[b - 1]
                    oba += [(qx, qy, z0), (qx, qy, z1)]
                    kand += oba[-2:] if z1 - z0 > 28 else [oba[-1 - (int(qx // 9) + j_) % 2]]
        return np.array(kand).reshape(-1, 3), np.array(oba).reshape(-1, 3)
    kand, oba = miejsca(xa, xb + 40); Dk = np.min(np.linalg.norm(kand[:, None] - g.P[None, :g.n], axis=2), axis=1); odrz = np.zeros(len(kand), bool); npio = 0
    def podpory(c):                                         # podpory wezla i ich niezaleznosc (0 = wezel wiotki)
        d = np.linalg.norm(g.P[:g.n] - c, axis=1); ok = [int(j) for j in np.argsort(d)[:14] if 1.0 < d[j] <= 1.5 * p and wn(c, g.P[j], 'trzeciorzedna')][:7]
        return ok, float(np.linalg.svd((g.P[ok] - c) / d[ok][:, None], compute_uv=False)[-1]) if len(ok) > 2 else 0.0
    def pioro(c, ok):
        v_ = wezel(c, 'pioro', -1)
        for j in ok: g.belka(v_, j, 'trzeciorzedna', 'pioro', False)
    while True:
        m = (Dk > 30.0) & (Dk <= 1.5 * p) & ~odrz
        if not m.any(): break
        i = int(np.argmin(np.where(m, Dk, np.inf))); c = kand[i]; ok, szt = podpory(c)
        if szt < 0.04: odrz[i] = True; continue
        pioro(c, ok); npio += 1
        dc = np.linalg.norm(kand - c, axis=1); Dk = np.minimum(Dk, dc); odrz[dc <= 1.5 * p] = False
    # obiekt bez trzech mocowan: wezly dochodza do niego po kolei, kazdy sztywno podparty poprzednimi; najpierw w scislym
    # wnetrzu, potem (tylko dla tych, do ktorych nie doszly) w luznym
    for luzno in (False, True):
        if luzno: Wn.zamien()
        for nz, v in V.items():
            if v['P'][:, 1].mean() < -1.0: continue         # prawa burta powstaje z odbicia
            for _ in range(5):
                moc = SZ.mocowania(v['P'], g.P[:g.n])
                if sum(m['odleglosc'] <= p for m in moc) >= 3: break
                q = np.mean([m['punkt'] for m in moc], axis=0)
                M = miejsca(q[0] - 1.5 * p, q[0] + 1.5 * p)[1] if luzno else oba
                dq = np.linalg.norm(M - q, axis=1); blisko = np.linalg.norm(g.P[:g.n] - q, axis=1).min() - 4.0; i = -1
                for k in np.argsort(dq):
                    if dq[k] >= blisko: break
                    ok, szt = podpory(M[k])
                    if szt >= 0.04: i = int(k); break
                if i < 0: break
                pioro(M[i], ok); npio += 1; log('koniec piora:', nz, M[i].round().tolist(), 'podpor', len(ok), 'sztywnosc %.2f' % szt, 'luzno' if luzno else '')
    Wn.zamien()
    log('wezly w piorach:', npio)
    stez = []; jest = set(g.pary); pola = []''')

# 4) słup odrobinę wyższy niż 1,6 oczka trafia między poziomy siatki i zostaje jednym za długim prętem: mniejszy odstęp od końców.
SLUPY = ('int(math.ceil((z0 + p / 3) / p)), int(math.floor((z1 - p / 3) / p)) + 1)', 'int(math.ceil((z0 + 0.3 * p) / p)), int(math.floor((z1 - 0.3 * p) / p)) + 1)')
#    W płaskim miejscu brakuje kolumny, a pokładnik łączył sąsiadów przez dwa oczka: węzły co oczko, w liniach podłużnic.
POKLADNIKI = ('''                    g.belka(ka[l], kb[l], 'drugorzedna', 'pokladnik', False); pary_kl[f].append((klucz[ka[l]], klucz[kb[l]], 'poziom'))
''', '''                    cg = [ka[l], kb[l]]; j0, j1 = klucz[ka[l]][1], klucz[kb[l]][1]; A3, C3 = g.P[ka[l]].copy(), g.P[kb[l]].copy()
                    if np.linalg.norm(C3 - A3) > 1.55 * p and not isinstance(j0, tuple) and not isinstance(j1, tuple):
                        cg[1:1] = [wezel(tuple(A3 + (C3 - A3) * q / (j1 - j0)), 'wrega', f, ('P', j0 + q, l)) for q in range(1, j1 - j0)]
                    for a_, b_ in zip(cg[:-1], cg[1:]):
                        g.belka(a_, b_, 'drugorzedna', 'pokladnik', False); pary_kl[f].append((klucz[a_], klucz[b_], 'poziom'))
''')

# 5) belki szkieletu rzadkiego rysuje gra, a pióra leżą dachówkowo: miejsce widoczne z zewnątrz pod skosem też jest zewnętrzem.
#    SZYJA (x od, do, |y|, próg): nasada szpona dziobu jest cienka — z ogólnym progiem szpon traci połączenie z kadłubem.
#    Wnętrze bez skosów (`gl`, `gsl`, `zamien()`) zostaje na ostatnią próbę: części na samych czubkach, do których ścisłe nie sięga.
SZYJA = (180, 285, 90, .12)
SKOSY = (('def __init__(s, V, h=H_WOKSEL, r=R_DOMKNIECIA, pomin=()):', 'def __init__(s, V, h=H_WOKSEL, r=R_DOMKNIECIA, pomin=(), skosy=0, szyja=(0, 0, 0, 0)):'),
         ('''        s.gs = s._glebokosc(sym)
''', '''        s.gs = s._glebokosc(sym)
        s.gl, s.gsl = s.g, s.gs
        if skosy:
            prog = np.full(tuple(s.n[:2]), 0.02); xs, ys = (s.o[q] + (np.arange(s.n[q]) + 0.5) * h for q in (0, 1))
            prog[np.ix_((xs > szyja[0]) & (xs < szyja[1]), np.abs(ys) < szyja[2])] = szyja[3]
            s.wn &= ~_dyl6(widoczne(pow_, skosy) > prog[:, :, None], 1)
            s.g = s._glebokosc(s.wn); s.gs = s._glebokosc(s.wn & s.wn[:, ::-1, :])

    def zamien(s):
        s.g, s.gs, s.gl, s.gsl = s.gl, s.gsl, s.g, s.gs
'''), ('''class Wnetrze:
''', '''def widoczne(zam, ile):
    # udzial kierunkow (z `ile`, sfera Fibonacciego), w ktorych z woksela wychodzi sie poza siatke
    licz = np.zeros(zam.shape, np.uint8); z = 1 - (2 * np.arange(ile) + 1) / ile; kat = np.arange(ile) * math.pi * (3 - math.sqrt(5))
    kier = np.c_[np.sqrt(1 - z * z) * np.cos(kat), np.sqrt(1 - z * z) * np.sin(kat), z]
    for ax in range(3):
        Z = np.ascontiguousarray(np.moveaxis(zam, ax, 0)); Z = Z.copy(); Z[1:] |= Z[:-1].copy()   # domkniecie tylko wzdluz marszu: skos nie przecieka, waska szpara zostaje
        L = np.zeros(Z.shape, np.uint8); n, nb, nc = Z.shape
        for d in kier[np.abs(kier).argmax(1) == ax]:
            rb, rc = (np.rint(np.arange(n) * q / abs(d[ax])).astype(int) for q in np.delete(d, ax))
            rb -= rb.min(); rc -= rc.min(); blok = np.zeros((nb + rb.max(), nc + rc.max()), bool)
            for t in range(n):
                i = n - 1 - t if d[ax] > 0 else t; okno = blok[rb[t]:rb[t] + nb, rc[t]:rc[t] + nc]
                np.logical_or(okno, Z[i], out=okno); L[i] += ~okno
        licz += np.moveaxis(L, 0, ax)
    return licz / np.float32(ile)

class Wnetrze:
'''))

LUZNE = (('''    for proba in range(3):
        brak = 0
''', '''    for proba in range(3):
        brak = 0
        if proba == 2: Wn.zamien()                          # ostatnia proba: luzne wnetrze
'''), ('''        if not brak: break
    for i in range(g.n): ramka.setdefault(i, -1)
''', '''        if not brak: break
    if proba == 2: Wn.zamien()
    for i in range(g.n): ramka.setdefault(i, -1)
'''), ('''    poza = sum(1 for e in g.B''', '''    Wn.zamien()
    poza = sum(1 for e in g.B'''))


# Sztywność lżejszego szkieletu („Olimp”, 2026-12-28): program meldował 0 luźnych miejsc, a kontrola rzędu znajdowała dwa. Dobór krzyżulców
# odejmuje podparcia jedno po drugim, a przy słabych (lustrzany krzyżulec, który prawie nic nie daje) szum rośnie z każdym krokiem. Dlatego:
# 1) słabe podparcie nie jest liczone; 2) po doborze luźne ruchy liczą się od nowa z gotowej kraty i dostają brakujące krzyżulce;
# 3) węzeł trzymany tylko przez zaokrąglenie zapisu (sztywność poniżej 2e-5) też jest luźny. Jądro iteracjami odwrotnymi: 14–28 s zamiast 4 min.
SZTYWNOSC = [
    ('if nc / math.sqrt(2.0) < 1e-6: return', 'if nc / math.sqrt(2.0) < 4e-3: return'),
    ('''        zostalo = Z.shape[1] - 6
        log('sztywnosc: mechanizmy''', '''        for proba_ in range(5):
            Z = jadro(P, baza + [(a, b) for a, b, _ in krzyz] + [(e['a'], e['b']) for e in stez])
            if Z.shape[1] <= 6 or proba_ == 4: break
            log('sztywnosc: po doborze luznych ruchow', Z.shape[1] - 6)
            Z = dobierz(P, Z, kandA, wezA); Z = dobierz(P, Z, kandB, wezB)
        zostalo = Z.shape[1] - 6
        log('sztywnosc: mechanizmy'''),
    ('''def jadro(P, pary, piny=()):
    """Baza jadra macierzy sztywnosci kratownicy przegubowej (3N x d); piny — wezly zamocowane (wszystkie 3 stopnie)."""
    N = len(P); R = np.zeros((len(pary) + 3 * len(piny), 3 * N))
    for k, (a, b) in enumerate(pary):
        d = P[b] - P[a]; d = d / (np.linalg.norm(d) or 1.0); R[k, 3 * a:3 * a + 3] = -d; R[k, 3 * b:3 * b + 3] = d
    for q, i in enumerate(piny):
        for c in range(3): R[len(pary) + 3 * q + c, 3 * i + c] = 1.0
    U, sv, Vt = np.linalg.svd(R, full_matrices=True); del U
    tol = (sv.max() if len(sv) else 1.0) * max(R.shape) * np.finfo(float).eps * 100; rz = int((sv > tol).sum())
    return np.ascontiguousarray(Vt[rz:].T)
''', '''def jadro(P, pary, piny=()):
    """Baza jadra macierzy sztywnosci kratownicy przegubowej (3N x d); piny — wezly zamocowane (wszystkie 3 stopnie).
    Iteracje odwrotne na bloku, wartosci osobliwe wprost z R: ruchy o sztywnosci ponizej 2e-5 (wezel trzymany tylko przez zaokraglenie) tez sa luzne."""
    n = 3 * len(P); a = np.array([q[0] for q in pary]); b = np.array([q[1] for q in pary]); D = P[b] - P[a]; D = D / np.maximum(np.linalg.norm(D, axis=1), 1e-12)[:, None]
    A = np.zeros((n, n)); g = np.array([3 * i + c for i in piny for c in range(3)], dtype=int); A[g, g] = 1.0
    for i, j, d in zip(3 * a, 3 * b, D):
        G = np.outer(d, d); A[i:i + 3, i:i + 3] += G; A[j:j + 3, j:j + 3] += G; A[i:i + 3, j:j + 3] -= G; A[j:j + 3, i:i + 3] -= G
    A[np.arange(n), np.arange(n)] += 1e-9; A = np.linalg.inv(A); k = min(n, 200 + int(1.25 * max(0, n - len(pary) - len(g))))
    while True:
        X = np.random.default_rng(7).normal(size=(n, k))
        for _ in range(4): X = np.linalg.qr(A @ X)[0]
        X3 = X.reshape(len(P), 3, k); Y = sum(D[:, c, None] * (X3[b, c] - X3[a, c]) for c in range(3))
        sv, Vt = np.linalg.svd(np.concatenate([Y, X[g]]), full_matrices=False)[1:]; luz = sv < 2e-5
        if not luz.all() or k == n: return np.ascontiguousarray(X @ Vt[luz].T)
        k = min(n, 2 * k)
'''),
]


def przygotuj():
    if not (WARSZTAT / 'modele.py').is_file():
        raise FileNotFoundError(f'Brak warsztatu fizyki okrętów w {WARSZTAT}')
    for kat in (NARZEDZIA, EKS, FIZ):
        kat.mkdir(parents=True, exist_ok=True)
    for skrypt in WARSZTAT.glob('*.py'):
        shutil.copy2(skrypt, NARZEDZIA)
    reguly = [
        ('^systemy__silnik-', 'czesc', 'silnik', 'obiekt', {}),
        ('^pancerz__kadlub-', 'czesc', 'kadlub', 'siatka', dict(cel=96.)),
        ('^pancerz__nadbudowka-', 'plyta', 'auto-nadbudowka', 'skupiska', dict(cel=CEL, scal=True)),
        ('^pancerz__', 'plyta', 'auto', 'skupiska', dict(cel=CEL, scal=True)),
        ('^systemy__', 'czesc', 'system', 'siatka', dict(cel=84.)),
    ]
    # Pióra to długie blachy: ich kawałki dołączają do płyty swojej komórki razem z krawędzią i drobnicą.
    zmien('plyty_glb.py', '''skl[a].f]), []))
        return gotowe
''', '''skl[a].f]), []))
        if par.get('scal'):
            po = collections.defaultdict(list)
            for b, pl in gotowe:
                P = np.array([v.co[:] for v in b.verts])
                po[tuple(np.floor((P.min(0) + P.max(0)) / 2 / par['cel']).astype(int))].append((b, pl))
            gotowe = []
            for k in sorted(po):
                b, pl = po[k][0]
                for b2, pl2 in po[k][1:]:
                    dolacz(b, b2); b2.free(); pl = pl + pl2
                gotowe.append((b, pl))
        return gotowe
''')
    zmien('szkielet.py', *POKRYCIE)
    zmien('szkielet.py', *PODPORY)
    zmien('rzadki.py', *PIORA)
    zmien('rzadki.py', *SLUPY)
    zmien('rzadki.py', *POKLADNIKI)
    for zmiana in SKOSY:
        zmien('wnetrze.py', *zmiana)
    for zmiana in LUZNE:
        zmien('rzadki.py', *zmiana)
    # Węzły wręgi leżą w jednej płaszczyźnie dopiero po zaokrągleniu przy zapisie. Bez tego szum w czwartym miejscu udawał sztywność.
    zmien('rzadki.py', 'P = g.P[:N].copy(); baza = ', 'P = g.P[:N].round(3); baza = ')
    for zmiana in SZTYWNOSC:
        zmien('rzadki.py', *zmiana)
    zmien('rzadki.py', 'if not n.startswith(tuple(pomin))})\n', 'if not n.startswith(tuple(pomin))}, skosy=96, szyja=%r)\n' % (SZYJA,))
    with (NARZEDZIA / 'modele.py').open('a', encoding='utf8') as plik:
        plik.write(f'\nMODELE[{MODEL!r}] = ' + repr(dict(katalog=MODEL, glb=f'eksport/{MODEL}.glb', wyjscie=f'{MODEL}-plyty.glb',
                                                         skala=1, od_srodka=True, reguly=reguly)))
        plik.write('\nL_PLYTA, L_KAWAL, MALA = 96., 72., 8.\n')
        plik.write(f'REPO = {str(REPO)!r}\nDANE_REPO = {str(SKLAD.parent)!r}\n')


KROK = 32.0                                         # oczko kraty konstrukcji [j.]
PRZEKROJE = dict(glowna=6.0, drugorzedna=3.8, trzeciorzedna=2.4)


def konstrukcja():
    """Krata idąca za bryłą: w każdej kolumnie (x, y) węzły w środku każdego odcinka wnętrza, więc dostają ją też pióra dzioba."""
    import numpy as np
    sys.path.insert(0, str(NARZEDZIA))
    import glb as G
    import wnetrze
    V, _ = G.obiekty(str(EKS / f'{MODEL}-plyty.glb'), trojkaty=True)
    B = wnetrze.Wnetrze(V, 2.0, pomin=('czesc__bron-',))
    zapas = 3.0
    P = np.concatenate([v['P'] for n, v in V.items() if not n.startswith('czesc__bron-')])
    k, z = KROK, np.arange(np.floor(P[:, 2].min()), np.ceil(P[:, 2].max()) + 1, 1.0)
    wezly, kolumny = [], {}
    for i in range(int(math.floor(P[:, 0].min() / k)), int(math.ceil(P[:, 0].max() / k)) + 1):
        for j in range(0, int(math.ceil(P[:, 1].max() / k)) + 1):
            w = B.odleglosc(np.c_[np.full(len(z), i * k), np.full(len(z), j * k), z], sym=True) >= zapas
            gr = np.flatnonzero(np.diff(np.r_[False, w, False].astype(int)))
            pary = []
            for a, b in zip(gr[::2], gr[1::2]):
                z0, z1 = z[a], z[b - 1]
                n = max(1, int(math.ceil((z1 - z0) / k)))
                if n == 1:                          # cienkie pióro: węzły na przemian pod górnym i nad dolnym poszyciem, inaczej krata jest płaska i wiotka
                    pary.append([z0 if (i + j) % 2 else z1])
                else:
                    pary.append([z0 + (z1 - z0) * (q + .5) / n for q in range(n)] if n < 3 else list(np.linspace(z0, z1, n)))
            for s in ((1, -1) if j else (1,)):
                kol = kolumny[i, s * j] = []
                for odc in pary:
                    nr = []
                    for zz in odc:
                        nr.append(len(wezly))
                        wezly.append((float(i * k), float(s * j * k), float(zz)))
                    kol.append(nr)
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
    # bez węzłów zwisających (stężenia Henneberga potrzebują trzech prętów) i bez wysp
    n = len(wezly)
    while True:
        st = np.zeros(n, int)
        for a, b in belki:
            st[a] += 1
            st[b] += 1
        dobre = {p: kl for p, kl in belki.items() if st[p[0]] >= 3 and st[p[1]] >= 3}
        if len(dobre) == len(belki):
            break
        belki = dobre
    rodzic = list(range(n))

    def f(i):
        while rodzic[i] != i:
            rodzic[i] = rodzic[rodzic[i]]
            i = rodzic[i]
        return i
    for a, b in belki:
        rodzic[f(a)] = f(b)
    grupy = {}
    for i in {q for p in belki for q in p}:
        grupy.setdefault(f(i), []).append(i)
    ciala = sorted(grupy.values(), key=len, reverse=True)
    print('składowe kraty:', [len(c) for c in ciala[:12]])
    nowy = {i: q for q, i in enumerate(sorted(ciala[0]))}
    lista = [dict(a=nowy[a], b=nowy[b], klasa=kl, przekroj=dict(rodzaj='dwuteownik' if kl == 'glowna' else 'skrzynka', w=PRZEKROJE[kl], h=PRZEKROJE[kl]))
             for (a, b), kl in sorted(belki.items()) if a in nowy and b in nowy]
    zapisz(EKS / 'szkielet.json', dict(uklad='+X dziób, +Y lewa burta, +Z góra', przekroje=PRZEKROJE, wezly=[wezly[i] for i in nowy], belki=lista))
    with (FIZ / 'oryginaly.sha256').open('w', encoding='utf8') as kontrola:
        for nazwa in ('szkielet.json', 'raport.json', f'{MODEL}.glb'):
            print(hashlib.sha256((EKS / nazwa).read_bytes()).hexdigest(), f'eksport/{nazwa}', file=kontrola)
    print(f'konstrukcja: {len(nowy)} węzłów, {len(lista)} belek')


def dopisz():
    """Płyty nośne dolnych wież, promienie obrotnic i objętość do masy w `plyty.json` obu profili."""
    sys.path.insert(0, str(TU.parent))
    from dolne_baterie import koduj
    raport = json.loads((EKS / 'raport.json').read_text(encoding='utf8'))
    mocowania, wyloty = raport['mocowania'], {s['nazwa']: s for s in raport['silnikiMain']} if WYLOTY else {}
    zrodlo = {f: json.loads((EKS / f / 'plyty.json').read_text(encoding='utf8')) for f in ('.', 'rzadki')}
    dolne = [e for e in zrodlo['.']['obiekty'] if e['nazwa'].startswith('czesc__bron-') and e['transformacja']['macierz'][2][2] < 0]
    # pod wieżą na skosie płyta nośna leży wzdłuż jej osi, nie w pionie: pytamy tuż nad czopem
    pytania = [e['transformacja']['poczatek'] for e in dolne]
    dane = json.loads(subprocess.check_output(['node', TU.parent / 'mars/podparcie.mjs', EKS, json.dumps(pytania), MODEL], cwd=REPO))
    podpory = dict(zip((e['nazwa'] for e in dolne), dane['podpory']))
    print('podpory:', podpory)
    for folder, pj in zrodlo.items():
        pj['objetoscDoMasy'] = dane['objetosc'] / SKALA ** 3          # w jednostkach gry
        for e in pj['obiekty']:
            if e['nazwa'] in podpory:
                e['podpora'] = podpory[e['nazwa']]
            if e.get('obiektSceny') in wyloty and e['nazwa'].startswith('czesc__silnik'):
                s = wyloty[e['obiektSceny']]
                e['wylot'] = [round(s['promien'], 3), round(s['wysokosc'], 3)]
            m = mocowania.get(e.get('obiektSceny'))
            if m and 'skala' in m:
                e['skala'] = m['skala']
            elif m:
                e['wieniec'], e['kursSpoczynkowy'] = m['wieniec'], m['kurs']
        (SKLAD / folder / 'plyty.json').write_bytes(koduj(pj))


# ------------------------------------------------------------------ przebieg
def blender(*argumenty):
    program = os.getenv('BLENDER', 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe')
    subprocess.run([program, '-b', '--factory-startup', '--python-exit-code', '1', *map(str, argumenty)], check=True, cwd=REPO)


def farby():
    """FARBY_GRY w gotowym pliku płyt: zmiana samej barwy nie wymaga nowego cięcia i szkieletu."""
    for plik in (EKS / f'{MODEL}-plyty.glb', SKLAD / f'{MODEL}-plyty.glb'):
        b = plik.read_bytes()
        n = int.from_bytes(b[12:16], 'little')
        js = json.loads(b[20:20 + n])
        for m in js['materials']:
            if m['name'][5:] in FARBY_GRY and m['name'].startswith('TN • '):
                barwa, metal, szorst = FARBY_GRY[m['name'][5:]]
                m['pbrMetallicRoughness'].update(baseColorFactor=[*barwa, 1], metallicFactor=metal, roughnessFactor=szorst)
                print(plik.name, m['name'], m['pbrMetallicRoughness'])
        t = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf8')
        t += b' ' * (-len(t) % 4)
        reszta = b[20 + n:]
        plik.write_bytes(b[:8] + (20 + len(t) + len(reszta)).to_bytes(4, 'little') + len(t).to_bytes(4, 'little') + b[16:20] + t + reszta)


def scianki():
    """Ścianki cięcia i zgubione kawałki ścian według modelu sprzed cięcia. Szkielet pasuje dalej (bryły i mocowania bez zmian)."""
    subprocess.run(['node', '--no-warnings', 'scripts/scianki-plyt.mjs', SKLAD, EKS / f'{MODEL}.glb'], cwd=REPO, check=True)


def wydaj():
    """Sprawdzony zestaw w całości do gry. Szkielet liczy się kilkanaście minut, a pliki okrętu czytają wtedy gra i inne narzędzia."""
    for plik in sorted(SKLAD.rglob('*')):
        cel = WYNIK / plik.relative_to(SKLAD)
        if plik.is_file() and not (cel.exists() and filecmp.cmp(plik, cel, shallow=False)):
            cel.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(plik, cel)
            print('do gry:', cel.relative_to(REPO))


def warsztat(skrypt, *argumenty):
    subprocess.run([sys.executable, '-u', NARZEDZIA / f'{skrypt}.py', MODEL, *argumenty], check=True)


def main(etapy, klucz=None):
    os.environ.setdefault('PYTHONUTF8', '1')
    os.environ.setdefault('OPENBLAS_NUM_THREADS', '8')
    if 'plyty' in etapy or 'narzedzia' in etapy:
        przygotuj()
    if 'plyty' in etapy:
        blender('--python', SKRYPT, '--python', NARZEDZIA / 'plyty_glb.py', '--', MODEL)
    if 'konstrukcja' in etapy:
        konstrukcja()
    if 'pelny' in etapy:
        warsztat('szkielet')
        warsztat('sprawdz')
    if 'rzadki' in etapy:
        warsztat('rzadki')
        warsztat('sprawdz', 'rzadki')
    if 'farby' in etapy:
        farby()
    if 'dopisz' in etapy:
        dopisz()
    if 'dopisz' in etapy or 'scianki' in etapy:
        scianki()
    if 'lod' in etapy:
        blender('--python', SKRYPT, '--', 'lod')
    if 'gra' in etapy:
        wydaj()
        for skrypt in ('hullfall-lod', 'hullfall-lod-posredni'):
            subprocess.run(['node', f'scripts/{skrypt}.mjs', klucz or MODEL], cwd=REPO, check=True)


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        scena_lod() if sys.argv[-1] == 'lod' else scena_plyt()
    else:
        main(sys.argv[1:] or ['plyty', 'konstrukcja', 'pelny', 'rzadki', 'dopisz', 'lod', 'gra'])
