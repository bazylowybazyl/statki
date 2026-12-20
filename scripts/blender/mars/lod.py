"""Dwa poziomy szczegółów superkapitału Marsa z zamkniętych brył źródłowych."""

from math import cos, sin, tau

import bpy
from mathutils import Vector

from stocznia import SKALA, SRODEK, NOS, prostokat, sekcje, siatka
from klin import START, przekroj


def _graniastoslup(dol, gora, kolor):
    n = len(dol)
    sciany = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    sciany.extend((i, (i+1) % n, n+(i+1) % n, i+n) for i in range(n))
    return dol+gora, sciany, kolor, 0


def _kolo(p, a, b, n):
    return [tuple(p + a*cos(tau*i/n) + b*sin(tau*i/n)) for i in range(n)]


def _uprosc(czesc, lod):
    punkty, sciany, kolor, _ = czesc
    n = len(punkty)//2
    if n < 8 or len(sciany) != n+2 or len(sciany[0]) != n:
        return czesc
    # Walce mają regularny obwód. Długie nieregularne obrysy kadłuba zostają w całości.
    wience = []
    for od in (0, n):
        w = [Vector(v) for v in punkty[od:od+n]]
        srodek = sum(w, Vector())/n
        a = w[0]-srodek
        b = (w[1]-srodek-a*cos(tau/n))/sin(tau/n)
        if abs(a.length-b.length) > .005 or abs(a.dot(b)) > max(.005, a.length*.005):
            return czesc
        if any((v-srodek-a*cos(tau*i/n)-b*sin(tau*i/n)).length > .01
               for i, v in enumerate(w)):
            return czesc
        wience.append((srodek, a, b))
    r = max(a.length for _, a, _ in wience)
    if lod == 1:
        ile = 12 if r > 20 else 8 if r > 6 else 6
    else:
        ile = 8 if r > 20 else 4
    if ile >= n:
        return czesc
    dol, gora = (_kolo(p, a, b, ile) for p, a, b in wience)
    return _graniastoslup(dol, gora, kolor)


def _dysza(pivot, lod):
    # Listki dyszy tworzą zamknięty wieniec. Zastępujemy cały zestaw rozchylonym
    # kołnierzem i cofniętą tarczą plazmy, by nie usuwać pojedynczych sektorów.
    x, y, z = pivot
    n = 16 if lod == 1 else 8
    def obwod(dx, r):
        return _kolo(Vector((x+dx,y,z)), Vector((0,r,0)), Vector((0,0,r)), n)
    for a, b, r, r2, mat in ((38, 89, 49, 56, 'grafit'), (31, 40, 32, 32, 'dysza')):
        yield _graniastoslup(obwod(a, r), obwod(b, r2), mat)
    if lod == 1:
        yield _graniastoslup(obwod(50, 55), obwod(56, 55), 'tytan')
        yield _graniastoslup(obwod(25, 8), obwod(34, 10), 'stal')
    # Czoło rygli w pełnym modelu wystaje o 1,6 j. przed początek dyszy.
    obrys = [(-1.6, 46), (39, 49), (39, 30), (-1.6, 39)]
    punkty = [v for a,r in obrys for v in obwod(a,r)]
    sciany = []
    for j in range(len(obrys)):
        a, b = j*n, ((j+1) % len(obrys))*n
        for i in range(n):
            k = (i+1) % n
            sciany.append((a+i, a+k, b+k, b+i))
    yield punkty, sciany, 'stal', 0


def _sylwetka(nazwa, pivot):
    # LOD2 ma zachować także niskie sylwetki wież. Ich pojedyncze płyty są
    # mniejsze od blach na pokładzie, dlatego grupujemy pancerz razem z podstawą.
    x, y, z = pivot
    def odlew(x, y, z0, z1, a, b, mat, c=0, skos=0):
        dol = [(u,v,z0) for u,v in prostokat(x, y, a, b, c)]
        gora = [(u,v,z1) for u,v in prostokat(x, y, a-skos, b-skos, c)]
        return _graniastoslup(dol, gora, mat)
    if nazwa.startswith('Klin • gródź'):
        # Z kilkudziesięciu małych płyt nie może zostać sama tylna grodź.
        yield _graniastoslup(przekroj(START),przekroj(NOS),'szary')
        yield odlew(NOS-2,0,-84,-31,4,157,'stal')
        for s in (-1,1):
            yield _graniastoslup([(u,s*v,-67) for u,v in
                                  [(2390,178),(2390,191),(2659,92),(2659,79)]],
                                 [(u,s*v,-45) for u,v in
                                  [(2390,178),(2390,191),(2659,92),(2659,79)]],'grafit')
    elif nazwa.startswith('Cytadela • baszta'):
        yield odlew(x,0,z-2,z+43,285,138,'pancerz',33,28)
        yield odlew(x,0,z+41,z+79,170,90,'grafit',19,7)
        yield odlew(x,0,z+78,z+90,156,88,'szary',16,13)
    elif nazwa.startswith('Pomost •'):
        yield odlew(x,y,z-27,z+30,113,116,'grafit',17)
        yield odlew(x,y,z+22,z+37,111,118,'szary',16,13)
        yield odlew(x,y,z-7,z+17,42,197,'pancerz')
    elif nazwa.startswith('Maszt •'):
        yield odlew(x,y,z-6,z+49,42,52,'ciemny',skos=14)
        yield odlew(x,y,z+48,z+108,9,10,'tytan',skos=6)
    elif nazwa=='Stępka • dolna śluza':
        def obwod(d,r):
            return _kolo(Vector((x,y,z-d)),Vector((r,0,0)),Vector((0,r,0)),10)
        yield _graniastoslup(obwod(62,54),obwod(-4,76),'tytan')
    elif nazwa.startswith('Stopa '):
        w = 98 if 'główna' in nazwa else 42
        yield odlew(x,y,z-42,z,w,w,'grafit',skos=4)
    elif nazwa.startswith('Obrona punktowa'):
        yield odlew(x,y,z-7,z+17,28,25,'pancerz',skos=4)
    elif nazwa.startswith('Bateria burtowa'):
        yield odlew(x,y,z-21,z+21,58,43,'pancerz')
    elif nazwa.startswith(('Bateria główna', 'Bateria osiowa')):
        szer = 76 if y else 56
        yield odlew(x, y, z-11, z+24, szer, szer, 'pancerz', 11, 12)
        for s in (-1, 1):
            yield odlew(x+szer*.83, y+s*szer/4, z+10, z+17, szer, 7, 'stal')
    elif nazwa.startswith('Mostek artyleryjski'):
        yield odlew(x, y, z-22, z+17, 137, 79, 'szary', 11, 20)
        yield odlew(x-16, y, z+16, z+(102 if y>0 else 52), 7, 7, 'stal', skos=5)


def _ocena(czesc, pasy):
    punkty, sciany, mat, _ = czesc
    w = [Vector(p) for p in punkty]
    pole = objetosc = 0
    koszt = 0
    for f in sciany:
        a = w[f[0]]
        normalna = Vector()
        for i in range(1, len(f)-1):
            normalna += (w[f[i]]-a).cross(w[f[i+1]]-a)
        pole += normalna.length/2
        objetosc += normalna.dot(a-w[0])/6
        koszt += len(f)-2
    priorytet = pole + 6*abs(objetosc)**(2/3)
    if mat == 'czerwien':
        priorytet *= 8
    elif mat == 'szew':
        priorytet *= .4
    elif mat in ('bialy', 'lod', 'led'):
        priorytet *= 3
    waga = priorytet/koszt**.5
    if pasy:
        # Każde przecięcie krawędzi dodaje wierzchołek i dwa trójkąty.
        # Krawędź zamkniętej bryły występuje w dwóch ścianach.
        x = [v.x+.095*v.y for v in w]
        for granica in (1897, 1989, 2011, 2029):
            if min(x) < granica < max(x):
                koszt += sum((x[i] < granica) != (x[j] < granica)
                             for f in sciany for i,j in zip(f, f[1:]+f[:1]))
    return waga, koszt


def _wybierz(lod, limit):
    ranking = []
    wybrane = [[] for _ in sekcje]
    for nr, (dzial, nazwa, pivot, czesci) in enumerate(sekcje):
        zastepcza = dzial=='Artyleria' or nazwa.startswith(
            ('Klin •', 'Cytadela • baszta', 'Pomost •', 'Maszt •', 'Stępka • dolna śluza'))
        if nazwa.startswith('Dysza •') or (lod == 2 and zastepcza):
            zestaw = _dysza(pivot, lod) if nazwa.startswith('Dysza •') else _sylwetka(nazwa, pivot)
            for czesc in zestaw:
                wybrane[nr].append(czesc)
                limit -= _ocena(czesc, False)[1]
            continue
        for czesc in czesci:
            uproszczona = _uprosc(czesc, lod)
            waga, koszt = _ocena(uproszczona, dzial.startswith('04'))
            if lod==1:
                # Domknij otwór z boków. Zachowaj długie, wąskie elementy
                # wystające poza obrys, nawet jeśli zajmują niewielkie pole.
                if nazwa.startswith('Klin •') and min(v[0] for v in czesc[0])>=2595:
                    waga *= 10
                if nazwa.startswith('Maszt •'):
                    waga *= 80
                if dzial=='Artyleria':
                    xx = [v[0] for v in czesc[0]]
                    if max(xx)-min(xx)>16 or nazwa.startswith(('Stopa ','Barbeta')):
                        waga *= 12
            if lod == 2 and nazwa.startswith('Galeria burtowa'):
                waga *= .25
            ranking.append((waga, koszt, nr, uproszczona))
    for _, koszt, nr, czesc in sorted(ranking, key=lambda a: -a[0]):
        if koszt <= limit:
            wybrane[nr].append(czesc)
            limit -= koszt
    return wybrane


def _eksportuj(folder, lod, limit):
    plik = folder / f'supercapital-mars-lod{lod}.glb'
    model = bpy.context.window.scene
    scena = bpy.data.scenes.new(f'Mars LOD{lod}')
    utworzone = []
    try:
        bpy.context.window.scene = scena
        liczba = 0
        for (dzial, nazwa, pivot, _), czesci in zip(sekcje, _wybierz(lod, limit)):
            if not czesci:
                continue
            me = siatka(nazwa, czesci, dzial.startswith('04'), False)
            ob = bpy.data.objects.new(nazwa, me)
            utworzone.append((ob, me))
            scena.collection.objects.link(ob)
            p = Vector(pivot) if any(pivot) else SRODEK
            ob.location = (p-SRODEK)*SKALA
            for v in me.vertices:
                v.co = (v.co-p)*SKALA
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
        bpy.context.window.scene = model
        for ob, me in utworzone:
            bpy.data.objects.remove(ob, do_unlink=True)
            bpy.data.meshes.remove(me)
        bpy.data.scenes.remove(scena)


def eksport(folder):
    """Wywołaj po przygotowaniu palety i sekcji modelu głównego."""
    folder.mkdir(exist_ok=True, parents=True)
    for lod, limit in ((1, 37000), (2, 4880)):
        _eksportuj(folder, lod, limit)
