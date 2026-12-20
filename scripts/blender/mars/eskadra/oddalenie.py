"""Mars. Poziomy szczegółowości eskadry z zachowaniem ruchomych części.

Trzy poziomy gry (reguła `mysliwce-gra`, „Maszyny Marsa”): plik `<nazwa>-lod<n>.glb`, n = poziom LOD w grze.
Styl 1 — bryły z detalami (pełny model gry), 2 — sylwetka z detalami w budżecie, 3 — sama sylwetka
(daleko: mniej wręg, bez pylonów, ramek i wnętrza zamkniętej komory). Limit = trójkąty przed testem widoczności.
"""

import bpy
from mathutils import Vector

import stocznia
from lod import _graniastoslup, _kolo, _ocena, _uprosc


# (styl, limit trójkątów) dla LOD 0, 1, 2 gry. Budżet: najwyżej ~2× maszyny TN tej roli.
LIMITY = {'mysliwiec-mars': ((1,6000),(2,2000),(3,700)),
          'bombowiec-mars': ((1,9000),(2,2600),(3,1150))}
# Styl 3 pomija części niewidoczne z daleka albo schowane w zamkniętej komorze.
POMIN_DALEKO = ('Pylon ','Rama •','Most dopalaczy','Kabina • kil','Obejma dopalacza',
                'Ładunek ','Komora •','Jarzmo')


def _bryla(x, y, z0, z1, dx, dy, mat, skos=0, przesun=0):
    a = [(u,v,z0) for u,v in stocznia.prostokat(x,y,dx,dy)]
    b = [(u,v,z1) for u,v in stocznia.prostokat(x+przesun,y,dx-skos,dy-skos)]
    return _graniastoslup(a,b,mat)


def _profil(pivot, profil, n, mat, pierscien=False):
    """Obrót profilu (X, promień) wokół osi X. Wspólne krawędzie na załamaniach."""
    x,y,z = pivot
    vs = [v for u,r in profil for v in _kolo(Vector((x+u,y,z)),
                                             Vector((0,r,0)),Vector((0,0,r)),n)]
    fs = []
    for j in range(len(profil) if pierscien else len(profil)-1):
        a,b = j*n,(j+1)*n%len(vs)
        for i in range(n):
            k = (i+1)%n
            fs.append((a+i,a+k,b+k,b+i))
    if not pierscien:
        fs.extend((tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))))
    return vs,fs,mat,0


def _dysza(pivot, ciezki, poziom):
    r = 48 if ciezki else 33
    n = 10 if poziom==1 else 6 if poziom==2 else 4
    if poziom==1:
        yield _profil(pivot,[(0,.98*r),(.73*r,.95*r),(.73*r,.61*r),(0,.79*r)],
                      n,'stal',True)
        yield _profil(pivot,[(.48*r,.65*r),(.74*r,.65*r)],n,'dysza')
        yield _profil(pivot,[(.32*r,.18*r),(.53*r,.24*r)],6,'tytan')
        yield _profil(pivot,[(.70*r,.92*r),(1.85*r,.85*r)],n,'grafit')
        if not ciezki:
            yield _profil(pivot,[(.84*r,1.05*r),(1.27*r,1.12*r)],n,'tytan')
    else:
        yield _profil(pivot,[(.5,r),(1.85*r,r)],n,'grafit')
        yield _profil(pivot,[(0,.71*r),(2,.71*r)],n,'dysza')
    if ciezki and poziom<3:
        # Osłona sześciokątna jak w silniki._szesciokat.
        yield _profil(pivot,[(26,52),(76,56)],6,'pancerz')


def _ladunek(pivot, poziom):
    n = 8 if poziom==1 else 4
    if poziom==1:
        yield _profil(pivot,[(-60,14),(-54,21),(-39,21.5),(-35,22.4),(31,22),
                             (43,19),(53,13),(60.6,4)],n,'jasny')
        yield _profil(pivot,[(-57,22),(-42,23)],n,'grafit')
        yield _profil(pivot,[(26,22.5),(29,22.5)],n,'czerwien')
    else:
        yield _profil(pivot,[(-60,18),(-40,22.4),(41,21),(60.6,5)],n,'jasny')
    yield _profil(pivot,[(14,22.85),(24,22.85)],n,'czerwien')


def _klapa(pivot, czesci, poziom):
    from komora import ZAWIASY
    s = 1 if pivot[1]>0 else -1

    def poszycie(a,b,dy,z):
        return [(u,s*v,-117.2+.071*v+z) for u,v in
                ((a,1.2),(b,1.2),(b,dy),(a,dy))]

    if poziom==1:
        # Zachowaj wszystkie kliny po obu stronach lakieru oraz jego podkład.
        yield from (c for c in czesci if c[3] in (.75,.44))
        for x in ZAWIASY:
            yield _profil((x,*pivot[1:]), [(-24,6),(24,6)],8,'stal')
            yield _bryla(x,s*79,-111,-104,21,14,'tytan')
    else:
        # Krawędź przy osi ma wspólną styczną z górą walca zawiasu.
        yield _graniastoslup(poszycie(266.5,675.5,88,0),poszycie(266.5,675.5,88,9.452),'szary')
        for a,b in ((516,544),(552,559)):
            def pasek(h):
                return [(x-.38*abs(y),y,z) for x,y,z in poszycie(a,b,80,h)]
            yield _graniastoslup(pasek(-.6),pasek(.5),'czerwien')


def _komora(nazwa, pivot, czesci, poziom):
    if nazwa.startswith('Ładunek '):
        yield from _ladunek(pivot, poziom)
    elif nazwa.startswith('Klapa '):
        yield from _klapa(pivot, czesci, poziom)
    elif nazwa.startswith('Komora • ściana'):
        s = 1 if pivot[1]>0 else -1
        yield _bryla(471,s*94,-101.5,-27,413,12,'grafit')
        if poziom==1:
            yield _bryla(471,s*84,-84,-73,383,10,'stal')
            for x in (335,471,607):
                yield _bryla(x,s*79,-79,-75,76,3,'bialy')
    elif nazwa.startswith('Komora • podsufitka'):
        yield czesci[0]
        for x in (258.5,683.5):
            yield _bryla(x,0,-115,-27,13,187,'pancerz')
        if poziom==1:
            yield _bryla(471,0,-54,-31,412,16,'stal')
            for x in (335,471,607):
                yield _bryla(x,0,-55,-52,84,5,'bialy')
        for s in (-1,1):
            yield _bryla(471,s*44,-49,-32,394,19,'ciemny')


def _wieza(pivot, poziom):
    x,y,z = pivot
    yield _bryla(x-2,y,z-1,z+(46 if poziom==1 else 48.9),87,81,'pancerz',21,-8)
    for s in (-1,1):
        if poziom==1:
            yield _bryla(x+26,15*s,124,149,44,19,'grafit',4)
        yield _profil((x,15*s,136),[(20,7),(120,5.5)],6 if poziom==1 else 4,'tytan')
    if poziom==1:
        yield _bryla(x-12,0,157,161.9,50,45,'jasny',5)


def _stepka(czesci):
    # Zostają wszystkie stacje, pomijamy dwie krawędzie na załamaniu pancerza.
    for vs,_,mat,_ in czesci:
        punkty = [v for i,v in enumerate(vs) if i%8 in (0,3,4,7)]
        fs = [(3,2,1,0),tuple(range(len(punkty)-4,len(punkty)))]
        for i in range(0,len(punkty)-4,4):
            for j in range(4):
                a,b = i+j,i+(j+1)%4
                fs.append((a,b,b+4,a+4))
        yield punkty,fs,mat,0


def _platy():
    import skrzydla
    # Generator korzysta z tych samych współrzędnych sekcji co pełny płat.
    # Odłącz jego wynik także przy błędzie, by nie dopisać go do oryginału.
    start = len(stocznia.sekcje)
    try:
        skrzydla.daleko()
        return {nazwa:czesci for _,nazwa,_,czesci in stocznia.sekcje[start:]}
    finally:
        del stocznia.sekcje[start:]


def _mysliwiec(nazwa, pivot, czesci, poziom):
    s = 1 if nazwa.endswith(' L') else -1
    if nazwa.startswith('Płat '):
        vs,fs,_,b = czesci[0]
        if poziom==1:
            # Na h(y)+1 leżą główne płyty. Nałożone na nie kratki i osłony
            # używają tej samej fazy, lecz sięgają wyżej.
            panele = [c for c in czesci[1:] if c[3]==.39 and
                      all(abs(z)+.078*abs(y)<25.01 for x,y,z in c[0])]
            return czesci[:1]+panele, [c for c in czesci[1:] if c[3]==.33]
        # Jeden klin przenosi kolor z wierzchu na spód na całej rozpiętości.
        bryly = [(vs,fs,'szary',b)]
        for a,w in ((294,30),(331,6)):
            def koniec(y):
                h = 25-.078*y
                x = a-.79*y
                return [(x+u,s*y,z) for u,z in ((0,-h),(w,-h),(w,h),(0,h))]
            bryly.append(_graniastoslup(koniec(49.5),koniec(211.5),'czerwien'))
        return bryly, ()
    if nazwa.startswith('Statecznik '):
        return czesci[:3], [c for c in czesci[3:] if c[2]!='czerwien'] if poziom==1 else ()
    if nazwa.startswith('Rama •'):
        # Dwa przednie płaty i oznaczenia na obu stronach.
        platy = [c for c in czesci if c[2] in ('tytan','czerwien') and min(v[0] for v in c[0])>320]
        return platy, czesci[:2] if poziom==1 else ()
    if nazwa.startswith('Gondola końcowa'):
        bryly = [_bryla(110,s*216,-13,13,130,28.2,'pancerz')]
        if poziom==1:
            bryly.extend(c for c in czesci if c[2]=='czerwien')
        return bryly, ()
    if nazwa.startswith('Działko '):
        p = (0,s*215,0)
        if poziom==2:
            return [_profil(p,[(153,8),(240,6)],4,'stal')], ()
        return [_profil(p,[(153,9),(185,7)],6,'stal'),
                _profil(p,[(182,4.7),(240,5.4)],6,'tytan')], ()
    if nazwa.startswith('Pylon '):
        x,y,z = [sum(v[i] for v in czesci[1][0])/len(czesci[1][0]) for i in range(3)]
        return [_bryla(x,y,z-4,-6,76,12,'grafit')], ()
    if nazwa.startswith('Rakieta '):
        n = 6 if poziom==1 else 4
        bryly = [_profil(pivot,[(-56,6.6),(40,6.6),(60,1.3)],n,'jasny'),
                 _profil(pivot,[(33,7),(41,7)],n,'czerwien')]
        return bryly, czesci[7:] if poziom==1 else ()
    if nazwa=='Kręgosłup':
        return [_bryla(265,0,-50,-40,79,34,'pancerz')], czesci if poziom==1 else ()
    return [], czesci


def _loft(czesc, ile):
    """Bryła z wręg (n punktów na wręgę, dwa denka): zostaw `ile` wręg, usuwając po kolei
    tę, którą najlepiej zastępuje odcinek między sąsiadkami (kształt nosa i rufy zostaje)."""
    vs, fs, mat, b = czesc
    n = len(fs[0])
    k = len(vs)//n
    if n < 3 or len(vs) != k*n or len(fs) != 2+n*(k-1) or k <= ile:
        return czesc
    wregi = [[Vector(v) for v in vs[i*n:(i+1)*n]] for i in range(k)]
    while len(wregi) > max(2, ile):
        def blad(i):
            a, w, c = wregi[i-1], wregi[i], wregi[i+1]
            xa, xw, xc = (sum(p.x for p in r)/n for r in (a, w, c))
            t = (xw-xa)/(xc-xa) if abs(xc-xa) > 1e-6 else .5
            return max((a[j].lerp(c[j], t)-w[j]).length for j in range(n))
        del wregi[min(range(1, len(wregi)-1), key=blad)]
    k = len(wregi)
    punkty = [tuple(p) for r in wregi for p in r]
    sciany = [tuple(fs[0]), tuple(range((k-1)*n, k*n))]
    for i in range(k-1):
        for j in range(n):
            a, c = i*n+j, i*n+(j+1) % n
            sciany.append((a, c, c+n, a+n))
    return punkty, sciany, mat, b


def _daleko(sekcja, ciezki, skrzydla):
    """Styl 3: sylwetka z najmniejszą liczbą ścian — bez części, których z daleka nie widać."""
    dzial, nazwa, pivot, czesci = sekcja
    if nazwa.startswith(POMIN_DALEKO):
        return []
    if nazwa.startswith('Rakieta '):
        return [_profil(pivot,[(-56,6.6),(60,1.3)],4,'jasny')]
    if nazwa.startswith('Dysza •'):
        return list(_dysza(pivot, ciezki, 3))
    baza, _ = _baza(sekcja, ciezki, 2, skrzydla)
    if nazwa.startswith('Statecznik ') and not ciezki:
        baza = baza[:1]
    if nazwa.startswith('Rdzeń kadłuba'):
        baza = [_loft(c, 6) for c in baza]
    elif nazwa.startswith('Kabina • owiewka'):
        baza = [_loft(c, 3) for c in baza]
    return baza


def _baza(sekcja, ciezki, poziom, skrzydla):
    dzial, nazwa, pivot, czesci = sekcja
    if poziom==3:
        return _daleko(sekcja, ciezki, skrzydla), ()
    if nazwa.startswith('Rdzeń nosa • B-06') and poziom==2:
        return [_bryla(1033,0,-54,-34,34,112,'pancerz'),
                _bryla(1033,0,-37,11,30,112,'wnetrze'),
                _bryla(1033,0,9,23,34,112,'szary')], ()
    if nazwa=='Rdzeń stępki' and poziom==2:
        return list(_stepka(czesci)), ()
    if nazwa.startswith('Profil komory') and poziom==2:
        s = 1 if nazwa.endswith(' L') else -1
        return [_bryla(464,115*s,-89,-15,540,36,'pancerz')], ()
    if nazwa.startswith('OS • Głowica'):
        if poziom==1:
            return [_uprosc(c,poziom) for c in czesci[:6]], czesci[6:]
        a = _kolo(Vector((785,0,-131)),Vector((14,0,0)),Vector((0,14,0)),6)
        b = _kolo(Vector((785,0,-83)),Vector((57,0,0)),Vector((0,57,0)),6)
        return [_graniastoslup(a,b,'grafit')], ()
    if nazwa.startswith('Rdzeń '):
        if poziom==2:
            return [(v,f,'szary',b) for v,f,m,b in czesci], ()
        return list(czesci), ()
    if nazwa.startswith('Pancerz '):
        if poziom==2:
            return [c for c in czesci if c[2]=='czerwien'], ()
        pancerz = {'szary','jasny','pancerz','wnetrze','czerwien'}
        return [c for c in czesci if c[2] in pancerz], [c for c in czesci if c[2] not in pancerz]
    if nazwa.startswith(('Kabina • owiewka','Kabina • przedni pokład','Kabina • kil')):
        return list(czesci), ()
    if nazwa.startswith('Dysza •'):
        return list(_dysza(pivot, ciezki, poziom)), ()
    if nazwa.startswith('Jarzmo sześciokątne'):
        return [], ()
    if nazwa.startswith('Obejma dopalacza'):
        # Czerwone znaczniki leżą na przetłoczeniach osłony. Włącz je
        # wraz z podłożem, nawet gdy pomijamy drobne żebra i siłowniki.
        if poziom==2:
            return czesci[:1], ()
        pokrywy = czesci[:1]+[c for c in czesci if c[3]==.86]
        for s in (-1,1):
            pokrywy.append(_bryla(67,pivot[1],40*s,43.2*s,39,33,'szary',2))
            pokrywy.append(_bryla(77,pivot[1],43*s,44.21*s,3.8,20,'czerwien'))
        return pokrywy, ()
    if nazwa.startswith(('Gródź podwójna', 'Most dopalaczy')):
        return czesci[:1], czesci[1:]
    if ciezki:
        if nazwa in skrzydla:
            return skrzydla[nazwa], ()
        if nazwa.startswith(('Poszycie grzbietowe','Spód płata')):
            return [], ()
        if dzial=='06 • Komora bombowa':
            return list(_komora(nazwa,pivot,czesci,poziom)), ()
        if nazwa=='Wieża grzbietowa':
            return list(_wieza(pivot,poziom)), ()
        if nazwa=='Barbeta grzbietowa':
            dol = _kolo(Vector((525,0,98)),Vector((47,0,0)),Vector((0,47,0)),8)
            gora = _kolo(Vector((525,0,114)),Vector((38,0,0)),Vector((0,38,0)),8)
            return [_graniastoslup(dol,gora,'grafit')], ()
    else:
        return _mysliwiec(nazwa,pivot,czesci,poziom)
    return [], czesci


def _wybierz(nazwa, poziom, limit):
    ciezki = nazwa=='bombowiec-mars'
    skrzydla = _platy() if ciezki else {}
    wybrane = []
    ranking = []
    for i,sekcja in enumerate(stocznia.sekcje):
        _,n,_,_ = sekcja
        baza,detale = _baza(sekcja,ciezki,poziom,skrzydla)
        wybrane.append(baza)
        limit -= sum(len(f)-2 for _,fs,_,_ in baza for f in fs)
        for czesc in detale:
            detal = _uprosc(czesc,poziom)
            waga,koszt = _ocena(detal,False)
            vs,_,kolor,_ = detal
            x,y,z = zip(*vs)
            if n.startswith('Kabina '):
                waga *= 6
            if kolor=='czerwien' or max(x)>=(1049.9 if ciezki else 599.9):
                waga *= 5
            ranking.append((waga,koszt,i,detal))
    if limit < 0:
        raise ValueError(f'Sylwetka {nazwa} przekracza budżet LOD{poziom} o {-limit} trójkątów')
    for _,koszt,i,detal in sorted(ranking,key=lambda a: -a[0]):
        if koszt<=limit:
            wybrane[i].append(detal)
            limit -= koszt
    return wybrane


def _zapisz(folder, nazwa, lod, poziom, limit):
    plik = folder/f'{nazwa}-lod{lod}.glb'
    wybrane = _wybierz(nazwa,poziom,limit)
    okno = bpy.context.window
    poprzednia = okno.scene
    scena = bpy.data.scenes.new(f'{nazwa} LOD{poziom}')
    utworzone = []
    try:
        okno.scene = scena
        liczba = 0
        for (_,n,pivot,_),czesci in zip(stocznia.sekcje,wybrane):
            if not czesci:
                continue
            me = stocznia.siatka(n,czesci,maluj=False,detal=False)
            ob = bpy.data.objects.new(n,me)
            utworzone.append((ob,me))
            scena.collection.objects.link(ob)
            p = Vector(pivot) if any(pivot) else stocznia.SRODEK
            ob.location = (p-stocznia.SRODEK)*stocznia.SKALA
            for v in me.vertices:
                v.co = (v.co-p)*stocznia.SKALA
            me.update()
            me.calc_loop_triangles()
            liczba += len(me.loop_triangles)
        if liczba>limit:
            raise ValueError(f'Przekroczony budżet {plik.name} o {liczba-limit} trójkątów')
        bpy.context.view_layer.update()
        print(f'{plik.name}: {liczba} trójkątów (styl {poziom}, limit {limit}), {len(utworzone)} obiektów')
        wynik = bpy.ops.export_scene.gltf(
            filepath=str(plik),export_format='GLB',use_active_scene=True,
            export_cameras=False,export_lights=False,export_animations=False)
        if 'FINISHED' not in wynik:
            raise RuntimeError(f'Nie udało się zapisać {plik}')
    finally:
        okno.scene = poprzednia
        for ob,me in utworzone:
            bpy.data.objects.remove(ob,do_unlink=True)
            bpy.data.meshes.remove(me)
        bpy.data.scenes.remove(scena)


def eksport(folder, nazwa):
    """Wywołaj po zbudowaniu sekcji i ustawieniu palety w scenie głównej. Pliki <nazwa>-lod{0,1,2}.glb."""
    limity = LIMITY[nazwa]
    folder.mkdir(exist_ok=True,parents=True)
    oryginaly = [(ob,ob.name) for ob in bpy.context.scene.objects if ob.type=='MESH']
    try:
        for ob,n in oryginaly:
            ob.name = 'Źródło • '+n
        for lod,(poziom,limit) in enumerate(limity):
            _zapisz(folder,nazwa,lod,poziom,limit)
    finally:
        for ob,n in oryginaly:
            ob.name = n
