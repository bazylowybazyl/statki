"""Dalsze ujęcia pancernika. Podział na obiekty i osie obrotu jak w modelu pełnym."""

import bpy
from mathutils import Matrix, Vector

import stocznia
from baterie import OSIE
from lod import _graniastoslup, _kolo, _ocena, _uprosc


def _dysza(pivot, poziom):
    """Zamknięty wieniec zamiast pojedynczych listków każdej z sześciu dysz."""
    x, y, z = pivot
    boczna = x > 0
    koniec = 223 if boczna else 92
    n = 16 if poziom == 1 else 8

    def obwod(u, r):
        return _kolo(Vector((u, y, z)), Vector((0, r, 0)), Vector((0, 0, r)), n)

    if poziom == 2:
        yield _graniastoslup(obwod(x+.5, 61), obwod(koniec, 67), 'grafit')
        yield _graniastoslup(obwod(x, 48), obwod(x+2, 48), 'dysza')
        return
    profil = ((x, 60), (x+50, 64), (x+50, 40), (x, 51))
    punkty = [v for u, r in profil for v in obwod(u, r)]
    sciany = []
    for j in range(len(profil)):
        a = j*n
        b = (j+1) % len(profil)*n
        for i in range(n):
            k = (i+1) % n
            sciany.append((a+i, a+k, b+k, b+i))
    yield punkty, sciany, 'stal', 0
    yield _graniastoslup(obwod(x+44, 60), obwod(koniec, 67), 'grafit')
    yield _graniastoslup(obwod(x+36, 44), obwod(x+46, 44), 'dysza')
    yield _graniastoslup(obwod(x+55, 66), obwod(x+61, 66), 'tytan')


def _maszty(pivot):
    # Oba maszty mają zachować wysokość także po odrzuceniu cienkich anten.
    x, y, z = pivot
    for przes in (-33, 33):
        yield _graniastoslup(
            [(x+a, y+przes+b, z-4) for a,b in stocznia.prostokat(0, 0, 6, 6)],
            [(x+a, y+przes+b, z+110) for a,b in stocznia.prostokat(0, 0, 2, 2)], 'stal')
    obrys = stocznia.prostokat(x, y, 4, 102)
    yield _graniastoslup([(a,b,z+84) for a,b in obrys],
                         [(a,b,z+87) for a,b in obrys], 'tytan')


def _lufy(nazwa, pivot, poziom):
    # Średnicę i kierunek zachowujemy także tam, gdzie ranking pola
    # usunąłby długie, wąskie części mniejszych stanowisk.
    p = Vector(pivot)
    if nazwa in OSIE:
        r = OSIE[nazwa] @ Matrix.Rotation(1.49 if p.y>0 else -1.49,3,'Z')
        dl, rozstaw, h, dh, promien = 63, 9, 14, 13.26, 2.65
    else:
        r = Matrix.Identity(3)
        dl, rozstaw, h, dh, promien = ((138,33,26,0,4.7) if nazwa=='Bateria główna'
                                       else (127,23,20,0,4.15))
    for znak in (-1,1):
        def obrys(x,z):
            return _kolo(p+r@Vector((x,znak*rozstaw,z)),r@Vector((0,promien,0)),
                         r@Vector((0,0,promien)),6 if poziom==1 else 4)
        yield _graniastoslup(obrys(12,h), obrys(dl,h+dh), 'tytan')


def _wybierz(poziom, limit):
    wybrane = [[] for _ in stocznia.sekcje]
    ranking = []
    for nr, (dzial, nazwa, pivot, czesci) in enumerate(stocznia.sekcje):
        if nazwa.startswith(('Dysza •', 'Dysza boczna •')):
            # Boczne obejmy za komorą są częścią tego samego obiektu.
            wybrane[nr].extend(_dysza(pivot, poziom))
            czesci = [c for c in czesci if min(v[0] for v in c[0]) >= 150]
        elif poziom == 2 and nazwa.startswith('Łączność •'):
            wybrane[nr].extend(_maszty(pivot))
            czesci = ()
        elif dzial=='Artyleria' and nazwa.startswith(('Bateria ', 'Obrona ')):
            wybrane[nr].extend(_lufy(nazwa,pivot,poziom))
            prog = 13 if nazwa in OSIE else 55
            os = Vector((1,0,0))
            if nazwa in OSIE:
                os = OSIE[nazwa] @ Vector((0,1 if pivot[1]>0 else -1,0))
            czesci = [c for c in czesci if min(os.dot(Vector(v)-Vector(pivot)) for v in c[0])<prog]
        for czesc in wybrane[nr]:
            limit -= _ocena(czesc, False)[1]
        for czesc in czesci:
            uproszczona = _uprosc(czesc, poziom)
            waga, koszt = _ocena(uproszczona, False)
            punkty, _, kolor, _ = uproszczona
            # Pancerz ma podzielony już w modelu pas lakieru. Wspólna ocena
            # uwzględnia kolor, objętość, pole i koszt całej bryły.
            if dzial == 'Artyleria':
                xx = [v[0] for v in punkty]
                dlugosc = max(xx)-min(xx)
                if nazwa.startswith(('Bateria', 'Obrona')):
                    waga *= 15 if dlugosc >= 25 else 2
                else:
                    waga *= 6
            elif nazwa.startswith('Łączność •'):
                waga *= 80
            elif nazwa.startswith('Sterówka •'):
                # Zachowaj wszystkie główne przekroje kabiny pod masztami.
                xx = [v[0] for v in punkty]
                if max(xx)-min(xx) >= 140:
                    waga *= 15
            elif nazwa.startswith('Cokół •'):
                waga *= 2.5
            elif nazwa.startswith('Skrzydło obserwacyjne'):
                yy = [v[1] for v in punkty]
                if max(yy)-min(yy) >= 47:
                    waga *= 6
            elif nazwa.startswith(('Żaluzja wlotu', 'Zawieszenie gondoli')):
                waga *= 1.8
            if kolor == 'czerwien' or max(v[0] for v in punkty) >= 2399.9:
                waga *= 3
            ranking.append((waga, koszt, nr, uproszczona))
    for _, koszt, nr, czesc in sorted(ranking, key=lambda a: -a[0]):
        if koszt <= limit:
            wybrane[nr].append(czesc)
            limit -= koszt
    return wybrane


def _zapisz(plik, poziom, limit):
    wybrane = _wybierz(poziom, limit)
    okno = bpy.context.window
    poprzednia = okno.scene
    scena = bpy.data.scenes.new(f'Pancernik Marsa LOD{poziom}')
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
            if nazwa in OSIE:
                me.transform(OSIE[nazwa].transposed().to_4x4())
                ob.rotation_mode = 'ZXY'
                ob.rotation_euler = OSIE[nazwa].to_euler('ZXY')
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
    folder.mkdir(exist_ok=True, parents=True)
    # Nie dopuść do dopisku .001 do nazw węzłów gier na kolejnych poziomach.
    oryginaly = [(ob,ob.name) for ob in bpy.context.scene.objects if ob.type=='MESH']
    try:
        for ob,nazwa in oryginaly:
            ob.name = 'Źródło • '+nazwa
        for poziom, limit in ((1, 24000), (2, 5800)):
            _zapisz(folder / f'pancernik-mars-lod{poziom}.glb', poziom, limit)
    finally:
        for ob,nazwa in oryginaly:
            ob.name = nazwa
