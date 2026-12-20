"""Fregata Marsa. Dwa poziomy szczegółów z brył, bez zmiany osi obrotu wież."""

import bpy
from mathutils import Vector

import stocznia
from lod import _graniastoslup, _kolo, _ocena, _uprosc


def _dysza(pivot, poziom):
    """Otwarty kielich z cofniętym emiterem, na dalekim planie tarcza w obudowie."""
    x, y, z = pivot
    n = 12 if poziom == 1 else 8

    def obwod(dx, r):
        return _kolo(Vector((x+dx,y,z)), Vector((0,r,0)), Vector((0,0,r)), n)

    def walec(x0, x1, r0, r1, mat):
        return _graniastoslup(obwod(x0,r0), obwod(x1,r1), mat)

    if poziom == 1:
        # Zamknięty przekrój listków. Po stronie kadłuba kołnierz zachodzi
        # zarówno na listki, jak i na obudowę komory.
        profil = [(0, 76), (57, 82), (57, 50), (0, 65)]
        vs = [v for u,r in profil for v in obwod(u,r)]
        fs = []
        for j in range(len(profil)):
            a, b = j*n, ((j+1) % len(profil))*n
            for i in range(n):
                k = (i+1) % n
                fs.append((a+i, a+k, b+k, b+i))
        yield vs, fs, 'stal', 0
        yield walec(55, 92, 75, 80, 'grafit')
        yield walec(71, 79, 84, 84, 'tytan')
        yield walec(48, 57, 58, 60, 'lod')
        yield walec(46, 51, 53, 53, 'dysza')
    else:
        yield walec(.6, 92, 78, 82, 'grafit')
        yield walec(0, 2, 60, 60, 'dysza')
    # Pod górnym pancerzem promień maleje szybciej niż głębiej w gondoli.
    yield walec(84, 103, 83, 54, 'stal')
    yield walec(102, 132, 55, 46, 'grafit')


def _uzbrojenie(czesci, poziom):
    """Scal każdą lufę z jej obejmami w przestrzeni modelu, także w odwróconej wieży."""
    zakresy, lufy = [], []
    for i, (vs, fs, mat, _) in enumerate(czesci):
        # artyleria._lufa kończy osiem współosiowych walców koroną
        # z pięciu wieńców i czarną zaślepką. Pierwszy i ostatni wieniec
        # wyznaczają położenie wylotu bez założeń o kierunku strzału.
        if mat != 'tytan' or len(vs) != 100 or len(fs) != 100:
            continue
        poczatek = i-8
        rura = czesci[poczatek][0]
        if len(rura) != 40 or czesci[i+1][2] != 'szew':
            raise ValueError('Nieznany układ korony lufy')
        p = sum(map(Vector, rura[:20]), Vector())/20
        q = sum(map(Vector, vs[40:60]), Vector())/20
        a = Vector(rura[0])-p
        b = Vector(rura[5])-p

        def obwod(t, r):
            return _kolo(p+(q-p)*t, a*r, b*r, 8 if poziom == 1 else 4)

        if poziom == 1:
            lufy.append(_graniastoslup(obwod(-.07, 1.65), obwod(.26, 1.4), 'grafit'))
            lufy.append(_graniastoslup(obwod(.24, 1.16), obwod(1, 1.08), 'tytan'))
        else:
            lufy.append(_graniastoslup(obwod(-.28, 1.55), obwod(1, 1.15), 'tytan'))
        zakresy.append((poczatek, i+2))
    if len(zakresy) != 2:
        raise ValueError(f'Niepełna bateria fregaty, rozpoznano {len(zakresy)} luf')
    (a,b), (c,d) = zakresy
    return lufy, czesci[:a] + czesci[b:c] + czesci[d:]


def _odlew(x, y, z0, z1, dx, dy, mat, skos=0, przesun=0):
    dol = [(u,v,z0) for u,v in stocznia.prostokat(x, y, dx, dy)]
    gora = [(u,v,z1) for u,v in stocznia.prostokat(x+przesun, y, dx-skos, dy-skos)]
    return _graniastoslup(dol, gora, mat)


def _podstawa(x, z0, z1, r, mat, n=8):
    def obrys(z, promien):
        return _kolo(Vector((x,0,z)), Vector((promien,0,0)), Vector((0,promien,0)), n)

    return _graniastoslup(obrys(z0,r), obrys(z1,r-4), mat)


def _bateria(nazwa, pivot, czesci):
    if nazwa == 'Studnia działa':
        yield _odlew(755,0,84,97,145,131,'stal',9)
    elif nazwa == 'Barbeta • Bateria główna':
        yield _podstawa(755,95,107,57,'grafit')
    elif nazwa == 'Gniazdo obrony':
        yield _podstawa(622,-95,-110,44,'grafit')
    elif nazwa in ('Bateria główna', 'Obrona dolna'):
        x,y,z = pivot
        if nazwa == 'Bateria główna':
            yield _odlew(x,y,z-1,z+53,118,110,'pancerz',35,-11)
        else:
            yield _odlew(x,y,z+1,z-38,68,64,'pancerz',12,-9)
        yield from _uzbrojenie(czesci, 2)[0]


def _kil():
    def przekroj(x, w, z):
        return [(x,-w,-62), (x,w,-62), (x,w-7,z), (x,7-w,z)]

    a = przekroj(170,19,-79)
    b = przekroj(217,37,-100)
    c = przekroj(443,38,-100)
    d = przekroj(536,18,-88)
    yield _graniastoslup(a,b,'pancerz')
    yield _graniastoslup(b,c,'ciemny')
    yield _graniastoslup(c,d,'pancerz')


def _wrega(i):
    from kadlub_ff import przekroj

    # Nawet w najniższym LOD czerwone pasy leżą na oryginalnym profilu.
    return _graniastoslup(przekroj(i,.4), przekroj(i+1,.4),
                         'pancerz' if i in (0,4,8) else 'szary')


def _mostek(nazwa, czesci):
    """Trzy warstwy panoramicznej kabiny i skośna antena."""
    from kabina_ff import PODSTAWA, PROG, SZYBY, KORONA

    def obrys(bok, z):
        pol = [bok[i] for i in (0,1,2,-1)]
        return [(x,-y,z) for x,y in pol] + [(x,y,z) for x,y in reversed(pol)]

    if nazwa.startswith('Mostek • dolny klin'):
        yield _graniastoslup(obrys(PODSTAWA,104), obrys(PROG,132), 'pancerz')
    elif nazwa.startswith('Mostek • panoramiczna'):
        yield _graniastoslup(obrys(SZYBY,130), obrys(KORONA,174), 'szklo')
    elif nazwa.startswith('Mostek • dach'):
        # Zostają punkty oryginalnego okapu i stropu.
        dol = [(x,-y) for x,y,z in czesci[0][0][:6]]
        gora = [(x,-y) for x,y,z in czesci[1][0][12:18]]
        yield _graniastoslup(obrys(dol,172), obrys(gora,185), 'jasny')
    elif nazwa.startswith('Mostek • maszt'):
        yield _odlew(408,-9,182,247.89,14,14,'tytan',12,-26)


def _komora(s):
    from naped_ff import OBRYS, _dach, _dno

    def poziom(f, h):
        return [(x,s*y,f(y)+h) for x,y in OBRYS]

    yield _graniastoslup(poziom(_dno,11), poziom(_dach,-11), 'grafit')
    yield _graniastoslup(poziom(_dach,-12), poziom(_dach,0), 'szary')
    yield _graniastoslup(poziom(_dno,0), poziom(_dno,12), 'pancerz')


def _kaseta(s, czesci):
    from wyrzutnie_ff import ODSUN, ZARYS, profil

    def obrys(i):
        return [(x,s*(y+ODSUN),z) for x,y,z in profil(i,.4)]

    for i in range(len(ZARYS)-1):
        yield _graniastoslup(obrys(i), obrys(i+1), 'pancerz' if i in (0,4) else 'szary')
    # Ciemna wnęka z bocznymi dyszami manewrowymi wyznacza szerokość okrętu.
    yield _odlew(532,s*(264+ODSUN),-24,24,164,20,'grafit')
    yield from (c for c in czesci if c[2]=='czerwien')


def _wsporniki(s):
    for x,y,dx,dy in ((488,168,94,110),(687,158,57,104),(771,153,42,111)):
        yield _odlew(x,y*s,-36,37,dx,dy,'grafit',9)


def _pokrywy(s):
    from wyrzutnie_ff import ODSUN, dach

    def plyta(x,dx,dy,dol,gora,kolor):
        plan = stocznia.prostokat(x,213,dx,dy)
        def obrys(h):
            return [(u,s*(v+ODSUN),dach(u,v)+h) for u,v in plan]
        return _graniastoslup(obrys(dol),obrys(gora),kolor)

    yield plyta(530,167,59,-2,4.2,'wnetrze')
    for i in range(4):
        yield plyta(471.5+39*i,34,48,3.6,11,'pancerz')


def _podstawy(dzial, nazwa, pivot, czesci, poziom):
    """Zwróć bryły konieczne oraz detale, z których można dobierać do limitu."""
    from kadlub_ff import FAZA
    from wyrzutnie_ff import ODSUN

    if nazwa.startswith('Dysza •'):
        return list(_dysza(pivot, poziom)), ()
    if nazwa.startswith('Pierścień oporowy •'):
        return [], ()
    if nazwa.startswith('Wręga '):
        i = int(nazwa.split()[-1])-1
        return ([_wrega(i)] if poziom == 2 else list(czesci)), ()
    if nazwa.startswith('Płyty '):
        if poziom == 2:
            return [c for c in czesci if c[2]=='czerwien'], ()
        # Wąskie kliny na skraju malowania muszą pozostać obok pasów.
        return [c for c in czesci if c[3] in (FAZA,.45)], [c for c in czesci if c[3] not in (FAZA,.45)]
    if nazwa.startswith('Nos • maskownica'):
        if poziom == 2:
            return [_odlew(1191,0,-29,-9,16,89,'pancerz'),
                    _odlew(1191,0,-10,10,12,89,'szklo'),
                    _odlew(1191,0,9,31,18,89,'szary',9)], ()
        return [c for c in czesci if len(c[0])<=16], [c for c in czesci if len(c[0])>16]
    if dzial == 'Artyleria':
        if poziom == 2:
            return list(_bateria(nazwa, pivot, czesci)), ()
        if nazwa in ('Bateria główna', 'Obrona dolna'):
            return _uzbrojenie(czesci, poziom)
    if nazwa.startswith('Stępka • pierścień'):
        return [_podstawa(387,-97,-110,28,'tytan',6 if poziom == 2 else 12)], ()
    if nazwa.startswith('Stępka • prowadnica'):
        return list(czesci[:3]), czesci[3:]
    if poziom == 2:
        s = 1 if nazwa.endswith(' L') else -1
        if nazwa.startswith('Stępka • płaszcz'):
            return list(_kil()), ()
        if nazwa.startswith('Stępka • prosty'):
            return [_odlew(286,0,-109,-98,135,54,'grafit')], ()
        if nazwa.startswith('Kaseta •'):
            return list(_kaseta(s, czesci)), ()
        if nazwa.startswith('Wspornik •'):
            return list(_wsporniki(s)), ()
        if nazwa.startswith('Wyrzutnie pionowe •'):
            return list(_pokrywy(s)), ()
        if nazwa.startswith('Wyloty torped •'):
            return [_odlew(903,s*(155.5+ODSUN),-36,42,29,44,'ciemny')], ()
        if nazwa.startswith('Mostek •'):
            return list(_mostek(nazwa, czesci)), ()
        if nazwa.startswith('Komora i bark •'):
            return list(_komora(1 if pivot[1]>0 else -1)), ()
        if nazwa.startswith(('Pokrywa termiczna •', 'Osłona denna •', 'Chłodnice i siłowniki •')):
            return [c for c in czesci if c[2]=='czerwien'], ()
    if nazwa.startswith('Kaseta •'):
        return [c for c in czesci if c[3]==FAZA], [c for c in czesci if c[3]!=FAZA]
    if nazwa.startswith('Mostek • dach'):
        return [c for c in czesci if c[3]==.44], [c for c in czesci if c[3]!=.44]
    if nazwa.startswith('Wyrzutnie pionowe •'):
        s = 1 if nazwa.endswith(' L') else -1
        # Połącz trzy poziomy każdej z czterech klap. Zachowaj ich osobne oznaczenia.
        klapy = list(_pokrywy(s)) + [c for c in czesci if c[2]=='czerwien']
        return klapy, [c for c in czesci if max(v[2] for v in c[0])<0 or min(v[0] for v in c[0])>700]
    if nazwa.startswith('Pokrywa termiczna •'):
        return [c for c in czesci if c[2]=='czerwien'], [c for c in czesci if c[2]!='czerwien']
    return [], czesci


def _wybierz(poziom, limit):
    from wyrzutnie_ff import ODSUN

    wybrane = []
    ranking = []
    for nr, sekcja in enumerate(stocznia.sekcje):
        dzial, nazwa, _, _ = sekcja
        bryly, detale = _podstawy(*sekcja, poziom)
        wybrane.append(bryly)
        limit -= sum(len(f)-2 for _,fs,_,_ in bryly for f in fs)
        for czesc in detale:
            detal = _uprosc(czesc, poziom)
            waga, koszt = _ocena(detal, False)
            punkty, _, kolor, _ = detal
            x,y,z = zip(*punkty)
            dx,dy = max(x)-min(x), max(y)-min(y)
            if dzial == 'Artyleria':
                waga *= 10 if min(dx,dy) > 22 else 3
            elif nazwa.startswith('Kaseta •') and max(map(abs,y))>=264+ODSUN:
                waga *= 80
            elif nazwa.startswith('Mostek • maszt'):
                waga *= 120
            elif nazwa.startswith('Mostek •'):
                waga *= 3
            elif nazwa.startswith('Wyloty torped •'):
                waga *= 5
            elif nazwa.startswith('Chłodnice i siłowniki •') and dx<25:
                waga *= .25
            if kolor=='czerwien' or max(x)>=1199.9:
                waga *= 5
            ranking.append((waga, koszt, nr, detal))
    if limit < 0:
        raise ValueError(f'Sylwetka przekracza budżet LOD{poziom} o {-limit} trójkątów')
    for _, koszt, nr, detal in sorted(ranking, key=lambda a: -a[0]):
        if koszt <= limit:
            wybrane[nr].append(detal)
            limit -= koszt
    return wybrane


def _zapisz(plik, poziom, limit, osie):
    wybrane = _wybierz(poziom, limit)
    okno = bpy.context.window
    poprzednia = okno.scene
    scena = bpy.data.scenes.new(f'Fregata Marsa LOD{poziom}')
    utworzone = []
    try:
        okno.scene = scena
        liczba = 0
        for (_, nazwa, pivot, _), czesci in zip(stocznia.sekcje, wybrane):
            if not czesci:
                continue
            me = stocznia.siatka(nazwa, czesci, maluj=False, detal=False)
            ob = bpy.data.objects.new(nazwa, me)
            utworzone.append((ob, me))
            scena.collection.objects.link(ob)
            p = Vector(pivot) if any(pivot) else stocznia.SRODEK
            ob.location = (p-stocznia.SRODEK)*stocznia.SKALA
            for v in me.vertices:
                v.co = (v.co-p)*stocznia.SKALA
            if nazwa in osie:
                me.transform(osie[nazwa].transposed().to_4x4())
                ob.rotation_mode = 'ZXY'
                ob.rotation_euler = osie[nazwa].to_euler('ZXY')
            me.update()
            me.calc_loop_triangles()
            liczba += len(me.loop_triangles)
        if liczba > limit:
            raise ValueError(f'Przekroczony budżet {plik.name} o {liczba-limit} trójkątów')
        bpy.context.view_layer.update()
        print(f'{plik.name}: {liczba} trójkątów, {len(utworzone)} obiektów')
        wynik = bpy.ops.export_scene.gltf(
            filepath=str(plik), export_format='GLB', use_active_scene=True,
            export_cameras=False, export_lights=False, export_animations=False)
        if 'FINISHED' not in wynik:
            raise RuntimeError(f'Nie udało się zapisać {plik}')
    finally:
        okno.scene = poprzednia
        for ob, me in utworzone:
            bpy.data.objects.remove(ob, do_unlink=True)
            bpy.data.meshes.remove(me)
        bpy.data.scenes.remove(scena)


def eksport(folder):
    from bron_ff import OSIE

    folder.mkdir(exist_ok=True, parents=True)
    oryginaly = [(ob, ob.name) for ob in bpy.context.scene.objects if ob.type == 'MESH']
    try:
        # Te same nazwy przegubów w każdym z eksportowanych plików.
        for ob, nazwa in oryginaly:
            ob.name = 'Źródło • '+nazwa
        for poziom, limit in ((1, 9800), (2, 1990)):
            _zapisz(folder / f'fregata-mars-lod{poziom}.glb', poziom, limit, OSIE)
    finally:
        for ob, nazwa in oryginaly:
            ob.name = nazwa
