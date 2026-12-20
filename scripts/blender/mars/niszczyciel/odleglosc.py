"""Dwa poziomy szczegółów niszczyciela. Układ i osie wież jak w scenie źródłowej."""

import bpy
from mathutils import Vector

import stocznia
from kadlub_dd import FAZA_PLYTY
from lod import _graniastoslup, _kolo, _ocena, _uprosc


def _lufy(czesci, poziom):
    """Z każdej lufy zostaw jedną rurę aż po rzeczywisty wylot, już po naprowadzeniu."""
    lufy = []
    korpus = []
    for czesc in czesci:
        punkty, sciany, mat, _ = czesc
        # artyleria._lufa kończy rurę i jej obejmy koroną z pięciu wieńców
        # oraz zaślepką. Pierwszą obręcz rury i czoło korony łączy wspólna oś.
        if mat == 'tytan' and len(punkty) == len(sciany) == 100:
            rura = korpus[-8][0]
            assert len(rura) == 40
            del korpus[-8:]
            poczatek = sum(map(Vector, rura[:20]), Vector())/20
            koniec = sum(map(Vector, punkty[40:60]), Vector())/20
            a = Vector(rura[0])-poczatek
            b = Vector(rura[5])-poczatek
            n = 6 if poziom == 1 else 4
            # Krótszy zamek w uproszczonej obudowie. Wsunięcie u nasady
            # zapewnia styk również po usunięciu ozdobnego kołnierza.
            dol = _kolo(poczatek-.16*(koniec-poczatek), a*1.35, b*1.35, n)
            gora = _kolo(koniec, a*1.08, b*1.08, n)
            lufy.append(_graniastoslup(dol, gora, 'tytan'))
        elif not (mat == 'szew' and len(punkty) == 40 and len(sciany) == 22):
            korpus.append(czesc)
    if len(lufy) != 2:
        raise ValueError(f'Niepełna bateria niszczyciela: {len(lufy)} luf')
    return lufy, korpus


def _dysza(pivot, poziom, skala=1):
    """Jeden zamknięty kielich w miejsce obręczy z kilkudziesięciu listków."""
    x, y, z = pivot
    n = 12 if poziom == 1 else 8
    zasieg = 118 if y else 92

    def obwod(dx, r):
        r *= skala
        return _kolo(Vector((x+dx, y, z)), Vector((0, r, 0)), Vector((0, 0, r)), n)

    if poziom == 2:
        yield _graniastoslup(obwod(.5, 61), obwod(zasieg, 67), 'grafit')
        yield _graniastoslup(obwod(0, 48), obwod(2, 48), 'dysza')
        return
    profil = [(0, 60), (50, 64), (50, 40), (0, 51)]
    punkty = [v for u, r in profil for v in obwod(u, r)]
    sciany = []
    for j in range(len(profil)):
        a = j*n
        b = (j+1) % len(profil)*n
        for i in range(n):
            k = (i+1) % n
            sciany.append((a+i, a+k, b+k, b+i))
    yield punkty, sciany, 'stal', 0
    yield _graniastoslup(obwod(44, 60), obwod(zasieg, 67), 'grafit')
    yield _graniastoslup(obwod(36, 44), obwod(46, 44), 'dysza')
    yield _graniastoslup(obwod(55, 66), obwod(61, 66), 'tytan')


def _wrega(numer):
    """W LOD2 ciągły płaszcz wręgi zastępuje poszczególne szare płytki."""
    from kadlub_dd import W, SZCZELINA, dach
    a, b = W[numer:numer+2]

    def przekroj(stacja, s=0):
        x, w, d, h, k, _ = stacja
        # Lakier leży na oryginalnym profilu. Odsuń podłoże w głąb
        # o pół jednostki, żeby czerwone pasy nie migały nad blachą.
        h -= .5
        bok = [(d*.74, -k+.5), (w, -32.5), (w, dach(x, w)-.5), (d, h)]
        if s:
            pol = [(0, -k+.5), *bok, (25, h), (25, 1), (0, 1)]
            return [(x, s*y, z) for y,z in pol]
        return [(x, y, z) for y,z in bok]+[(x, -y, z) for y,z in reversed(bok)]

    for s in ((-1, 1) if a[0] >= SZCZELINA else (0,)):
        yield _graniastoslup(przekroj(a,s), przekroj(b,s),
                             'pancerz' if numer in (1, 5, 8) else 'szary')


def _odlew(x, y, z0, z1, a, b, mat, skos=0):
    dol = [(u,v,z0) for u,v in stocznia.prostokat(x, y, a, b)]
    gora = [(u,v,z1) for u,v in stocznia.prostokat(x, y, a-skos, b-skos)]
    return _graniastoslup(dol, gora, mat)


def _walec(pivot, h0, h1, r0, r1, mat):
    x, y, z = pivot
    def obwod(h, r):
        return _kolo(Vector((x,y,z+h)), Vector((r,0,0)), Vector((0,r,0)), 8)
    return _graniastoslup(obwod(h0, r0), obwod(h1, r1), mat)


def _mostek(nazwa):
    # Na dalekim planie zachowaj schodki, ciemny wizjer i koniec masztu.
    if nazwa.startswith('Cytadela'):
        yield _odlew(540, 0, 101, 151, 298, 149, 'pancerz', 57)
        yield _odlew(518, 0, 147, 164, 128, 79, 'grafit')
    elif nazwa.startswith('Sterówka • osłona'):
        yield _odlew(536, 0, 160, 176, 160, 125, 'szary')
        yield _odlew(539, 0, 174, 193, 157, 125, 'szklo')
        yield _odlew(538, 0, 190, 204, 172, 146, 'jasny', 13)
    elif nazwa.startswith('Łączność • maszt'):
        yield _graniastoslup(
            [(x,y,202) for x,y in stocznia.prostokat(491, -31, 12, 12)],
            [(x,y,290.8) for x,y in stocznia.prostokat(471, -31, 2, 2)], 'stal')
    elif nazwa.startswith('Radar • antena'):
        yield _odlew(490, 32, 202, 232, 15, 47, 'tytan', 6)


def _bateria(nazwa, pivot, czesci):
    """Odtwórz bryły podpierające lufy nawet na najdalszym poziomie."""
    from baterie_dd import OSIE
    x, y, z = pivot
    if nazwa == 'Studnia działa':
        yield _odlew(944, 0, 82, 94, 151, 139, 'grafit', 13)
    elif nazwa.startswith('Barbeta'):
        yield _walec(pivot, -1, 11, 63, 63, 'tytan')
    elif nazwa == 'Bateria główna':
        yield _odlew(x-3, y, z-1, z+49, 122, 114, 'pancerz', 22)
        yield from _lufy(czesci, 2)[0]
    elif nazwa.startswith(('Kaseta burtowa', 'Obrona ')):
        r = OSIE['Obrona '+nazwa[-1]]
        if nazwa.startswith('Obrona '):
            korpus = _odlew(0, 0, -1, 31, 51, 52, 'pancerz', 8)
            yield from _lufy(czesci, 2)[0]
        else:
            korpus = _odlew(0, 0, -3, 14, 88, 83, 'grafit', 11)
        vs, fs, mat, b = korpus
        yield [tuple(Vector(pivot)+r@Vector(v)) for v in vs], fs, mat, b


def _wybierz(poziom, limit):
    wybrane = [[] for _ in stocznia.sekcje]
    ranking = []
    for nr, (dzial, nazwa, pivot, czesci) in enumerate(stocznia.sekcje):
        if nazwa.startswith('Dysza •') or nazwa == 'Napęd osiowy':
            wybrane[nr].extend(_dysza(pivot, poziom, 1.08 if nazwa == 'Napęd osiowy' else 1))
            czesci = ()
        elif nazwa.startswith('Śluza dokująca'):
            wybrane[nr].append(_walec(pivot, -2, 14, 26, 38, 'tytan'))
            czesci = ()
        elif poziom == 2 and nazwa == 'Akcelerator':
            wybrane[nr].append(_odlew(1317, 0, -4, 25, 562, 53, 'grafit'))
            for s in (-1, 1):
                wybrane[nr].append(_odlew(1319, s*13.4, 19, 44, 561, 15, 'tytan'))
            czesci = ()
        elif poziom == 2 and nazwa.startswith('Wylot •'):
            wybrane[nr].append(_odlew(1583, 0, 12, 49, 34, 53, 'stal'))
            czesci = ()
        elif poziom == 2 and nazwa.startswith('Łączniki '):
            s = 1 if nazwa.endswith('L') else -1
            for x in (248, 440):
                wybrane[nr].append(_odlew(x, s*103, -32, 34, 83, 91, 'grafit'))
            czesci = ()
        elif poziom == 2 and dzial == '03 • Mostek':
            wybrane[nr].extend(_mostek(nazwa))
            czesci = ()
        elif poziom == 2 and nazwa.startswith('Wręga '):
            wybrane[nr].extend(_wrega(int(nazwa.split()[-1])-1))
            czesci = ()
        elif poziom == 2 and nazwa.startswith(('Kil ', 'Pokład ')):
            wybrane[nr].extend(c for c in czesci if c[2] == 'czerwien')
            czesci = ()
        elif poziom == 1 and nazwa.startswith(('Kil ', 'Pokład ')):
            # Podział lakierem tworzy wąskie kliny obok czerwonego pasa.
            # Zachowaj też najmniejszy z nich, aby nie odsłaniać podkładu.
            wybrane[nr].extend(c for c in czesci if c[3] == FAZA_PLYTY)
            czesci = [c for c in czesci if c[3] != FAZA_PLYTY]
        elif poziom == 2 and dzial == 'Artyleria' and nazwa.startswith(
                ('Studnia działa', 'Barbeta', 'Bateria główna', 'Kaseta burtowa', 'Obrona ')):
            wybrane[nr].extend(_bateria(nazwa, pivot, czesci))
            czesci = ()
        elif dzial == 'Artyleria' and nazwa in ('Bateria główna', 'Obrona P', 'Obrona L'):
            lufy, czesci = _lufy(czesci, poziom)
            wybrane[nr].extend(lufy)
        for czesc in wybrane[nr]:
            limit -= _ocena(czesc, False)[1]
        for czesc in czesci:
            uproszczona = _uprosc(czesc, poziom)
            waga, koszt = _ocena(uproszczona, False)
            punkty, _, kolor, _ = uproszczona
            x, y, z = zip(*punkty)
            dx, dy, dz = max(x)-min(x), max(y)-min(y), max(z)-min(z)
            if dzial == 'Artyleria':
                waga *= 10 if min(dx, dy) > 24 else 2
            elif nazwa.startswith('Sterówka •') and dx > 140:
                waga *= 5
            elif nazwa.startswith('Cytadela •') and dx > 110:
                waga *= 3
            elif nazwa.startswith(('Łączność •', 'Radar •')):
                waga *= 120 if max(dx, dy, dz) > 15 else 8
            elif nazwa.startswith('Wlot klinowy') and dy > 100:
                waga *= 2
            if kolor == 'czerwien' and max(dx, dy, dz) > 30:
                waga *= 5
            if kolor == 'dysza' or max(x) >= 1599.9:
                waga *= 6
            if 'Akcelerator' in dzial or 'Akcelerator' in nazwa:
                waga *= 100 if dx > 200 else 2
            ranking.append((waga, koszt, nr, uproszczona))
    if limit < 0:
        raise ValueError(f'Sylwetka niszczyciela przekracza budżet LOD{poziom} o {-limit} trójkątów')
    for _, koszt, nr, czesc in sorted(ranking, key=lambda a: -a[0]):
        if koszt <= limit:
            wybrane[nr].append(czesc)
            limit -= koszt
    return wybrane


def _zapisz(plik, poziom, limit, osie):
    wybrane = _wybierz(poziom, limit)
    okno = bpy.context.window
    poprzednia = okno.scene
    scena = bpy.data.scenes.new(f'Niszczyciel Marsa LOD{poziom}')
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
    from baterie_dd import OSIE

    folder.mkdir(exist_ok=True, parents=True)
    oryginaly = [(ob, ob.name) for ob in bpy.context.scene.objects if ob.type == 'MESH']
    try:
        # Nazwy przegubów muszą być jednakowe na każdym poziomie.
        for ob, nazwa in oryginaly:
            ob.name = 'Źródło • '+nazwa
        for poziom, limit in ((1, 9800), (2, 1990)):
            _zapisz(folder / f'niszczyciel-mars-lod{poziom}.glb', poziom, limit, OSIE)
    finally:
        for ob, nazwa in oryginaly:
            ob.name = nazwa
