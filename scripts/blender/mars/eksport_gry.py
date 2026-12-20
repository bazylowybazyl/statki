"""Eksport Marsa do gry. W katalogu repo uruchom python scripts/blender/mars/eksport_gry.py.

Wymaga warsztatu .tmp/blender/fizyka-wspolne, NumPy, Node i Blendera 5.2 (zmienna BLENDER).
Skrypt pracuje na kopii warsztatu. Blender czyta scenę i eksportuje zaznaczone siatki,
a sprawdz.py publikuje zweryfikowany zestaw. Skrypt uzupełnia go o dolne baterie i LOD.
Opcja --lod odtwarza tylko poziomy szczegółowości. Opcja --dol przelicza rozmieszczenie
dolnych barbet na zachowanej kopii surowego eksportu w .tmp/blender/mars-gra
i ponownie wypieka wszystkie LOD.

AGENT: Podział siatki na płyty w Blenderze może zmienić numerację przy ponownym
cięciu. Po zmianie kadłuba generuj razem GLB, oba profile fizyki i wszystkie LOD.
"""
import hashlib
from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO = Path(__file__).resolve().parents[3]
MODEL = 'supercapital-mars'
SCENA = REPO / f'assets/mars/supercapital/{MODEL}.blend'
WARSZTAT = REPO / '.tmp/blender'
ROBOCZY = WARSZTAT / 'mars-gra'
NARZEDZIA = ROBOCZY / 'fizyka-wspolne'
KATALOG = ROBOCZY / MODEL
EKS = KATALOG / 'eksport'
FIZ = KATALOG / 'fizyka'
WYNIK = REPO / 'assets/statki-szkielet' / MODEL
S = 1550 / 2449.6


def zapisz(plik, dane):
    plik.write_text(json.dumps(dane, ensure_ascii=False), encoding='utf8')


def eksportuj_scene():
    import bpy
    from mathutils import Matrix, Vector

    def osadz(ob, nazwa, poczatek):
        ob.name = nazwa
        ob.data.transform(Matrix.Translation(-Vector(poczatek)) @ ob.matrix_world)
        ob.matrix_world = Matrix.Translation(poczatek)

    def piedestal(nazwa, x, y, z, r, dol, wzor):
        # Kołnierz ma poziomą powierzchnię, trzon wchodzi pod płyty pochyłego pokładu.
        barbeta = bpy.data.objects[wzor]
        ob = barbeta.copy()
        ob.data = barbeta.data.copy()
        bpy.context.scene.collection.objects.link(ob)
        ob.location = (x, y, z - max(v.co.z for v in ob.data.vertices))
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r+3, radius2=r,
                                        depth=z-dol-1, location=(x,y,(z+dol-1)/2))
        trzon = bpy.context.object
        trzon.name = 'systemy__stopa-' + nazwa
        trzon.data.materials.append(bpy.data.materials['Mars • tytan'])
        bpy.context.view_layer.update()
        osadz(ob, 'detal__bron-' + nazwa, (x, y, z))

    for i, znak in enumerate([1, -1], 1):
        piedestal(f'marsphobos-{i:03}', 335, znak*102, 75, 37*S, 36, 'Barbeta • Bateria osiowa')
        piedestal(f'marspd-{i:03}', -470, znak*193, 60, 18*S, 41, 'Podstawa obrony L')
        for j, x in enumerate([-78, 52]):
            piedestal(f'marshydra-{i+2*j:03}', x, znak*120, 71, 37*S, 50, 'Barbeta • Bateria osiowa')

    # Zostają kolory i własności fizyczne powłok. Proceduralne ślady zużycia
    # to węzły Cycles, których eksporter glTF nie przenosi.
    for m in bpy.data.materials:
        bs = m.node_tree.nodes.get('Principled BSDF')
        for gniazdo in ('Base Color', 'Roughness', 'Metallic', 'Normal'):
            for link in list(bs.inputs[gniazdo].links):
                m.node_tree.links.remove(link)
        bs.inputs['Base Color'].default_value = m.diffuse_color
        bs.inputs['Metallic'].default_value = m.metallic
        bs.inputs['Roughness'].default_value = m.roughness

    bpy.ops.object.select_all(action='DESELECT')
    trojkaty = pancerz = 0
    for ob in list(bpy.context.scene.objects):
        nazwa = ob.name
        if ob.type != 'MESH' or nazwa.startswith(('Bateria ', 'Obrona punktowa ', 'Wspornik baterii ')):
            continue
        ob.modifiers.clear()
        if nazwa.startswith(('Barbeta ', 'Podstawa obrony ')):
            typ = 'marsflak' if 'obrony' in nazwa else ('marsphobos' if 'osiowa' in nazwa else 'marsvalkyrie')
            osadz(ob, f'detal__bron-{typ}-000', (*ob.location[:2], max((ob.matrix_world @ v.co).z for v in ob.data.vertices)))
        elif nazwa == 'Działa osiowe dziobu':
            ob.name = 'detal__bron-deimos-001'
        elif nazwa.startswith('Dysza •'):
            osadz(ob, 'systemy__silnik-' + nazwa[-1], (-775, ob.location.y, ob.location.z))
        elif nazwa.startswith(('detal__', 'systemy__')):
            pass
        elif nazwa.startswith(('Cytadela ciśnieniowa', 'Klin • gródź', 'Komora •')):
            ob.name = 'pancerz__kadlub-' + nazwa
        elif nazwa.startswith(('Maszt', 'Mostek artyleryjski', 'Łożysko', 'Pomost', 'Cytadela • baszta')):
            ob.name = 'detal__' + nazwa
        elif nazwa.startswith(('Przewody', 'Galeria', 'Magistrala', 'Dolne włazy', 'Stopa')):
            ob.name = 'systemy__' + nazwa
        else:
            ob.name = 'pancerz__' + nazwa
        ob.select_set(True)
        n = sum(len(p.vertices)-2 for p in ob.data.polygons)
        trojkaty += n
        if ob.name.startswith('pancerz__'):
            pancerz += n
    bpy.context.view_layer.update()
    if '--lod' not in sys.argv:
        bpy.ops.export_scene.gltf(filepath=str(EKS / f'{MODEL}.glb'), export_format='GLB', use_selection=True,
                                  export_apply=True, export_animations=False, export_lights=False, export_cameras=False)
        zapisz(EKS / 'raport.json', dict(trojkatyRazem=trojkaty, warstwy=dict(pancerz=dict(trojkaty=pancerz)),
                                         materialy=[m.name for m in bpy.data.materials]))
    eksportuj_lod()


def eksportuj_lod():
    import bpy
    from mathutils import Matrix
    sys.path.insert(0, str(Path(__file__).parent))
    sys.dont_write_bytecode = True
    import artyleria, mostek, naped, kadlub, stepka, lod, klin
    from profil import podnies_poklad
    from stocznia import SRODEK, SKALA, paleta, mocowania, sekcje, siatka

    for mat in bpy.data.materials:
        paleta[mat.name.removeprefix('Mars • ')] = mat
    for modul in [kadlub, mostek, naped, artyleria, stepka, klin]:
        modul.zbuduj()
    mocowania()
    podnies_poklad()
    # hullfall-lod.mjs dodaje wszystkie części bron-* z właściwym ID oderwania.
    # Odtwarzamy drobne korony luf i skrajne przewody Deimosa odrzucone w JS
    # poniżej progu długości wyspy (9 j. dla LOD 1, 11 j. dla LOD 2).
    deimos = next(s[3] for s in sekcje if s[1] == 'Działa osiowe dziobu')
    pomin = ('Bateria ', 'Obrona punktowa ', 'Wspornik baterii ', 'Barbeta ', 'Podstawa obrony ', 'Działa osiowe')
    sekcje[:] = [s for s in sekcje if not s[1].startswith(pomin)]
    podpory = [o for o in bpy.context.scene.objects if o.name.startswith('systemy__stopa-')]
    for ob in podpory:
        ob.data.transform(ob.matrix_world)
        ob.matrix_world = Matrix.Identity(4)
    cel = REPO / '.tmp/hullfall-lod'
    cel.mkdir(exist_ok=True, parents=True)
    for poziom, limit in [(1, 37000), (2, 4880)]:
        bpy.ops.object.select_all(action='DESELECT')
        for ob in podpory:
            ob.select_set(True)
        kadlub_lod = lod._wybierz(poziom, limit)
        koncowki = []
        for bryla in deimos:
            w, _, mat, _ = bryla
            if mat == 'tytan' and len(w) == 100:  # pięć pierścieni po 20 wierzchołków
                koncowki.append(lod._graniastoslup(w[:20:4], w[40:60:4], 'tytan'))
            if mat == 'stal' and 10 < max(p[0] for p in w)-min(p[0] for p in w) < 14:
                koncowki.append(lod._uprosc(bryla, poziom))
        assert len(koncowki) == 12
        geometrie = [(s[0], s[1], czesci) for s, czesci in zip(sekcje, kadlub_lod)]
        geometrie.append(('Artyleria', 'Deimos', koncowki))
        for dzial, nazwa, czesci in geometrie:
            if not czesci:
                continue
            me = siatka(nazwa, czesci, dzial.startswith('04'), False)
            me.transform(Matrix.Scale(SKALA, 4) @ Matrix.Translation(-SRODEK))
            ob = bpy.data.objects.new(nazwa, me)
            bpy.context.scene.collection.objects.link(ob)
            ob.select_set(True)
        bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=str(cel / f'{MODEL}-lod{poziom}.glb'), export_format='GLB',
                                  use_selection=True, export_cameras=False, export_lights=False, export_animations=False)


def przygotuj():
    zrodlo = WARSZTAT / NARZEDZIA.name
    if not (zrodlo / 'modele.py').is_file():
        raise FileNotFoundError(f'Brak warsztatu fizyki okrętów w {zrodlo}')
    for kat in [NARZEDZIA, EKS, FIZ]:
        kat.mkdir(exist_ok=True, parents=True)
    for skrypt in zrodlo.glob('*.py'):
        shutil.copy2(skrypt, NARZEDZIA)
    parametry = dict(katalog=MODEL, glb=f'eksport/{MODEL}.glb', wyjscie=f'{MODEL}-plyty.glb',
                     skala=1, od_srodka=True, reguly=[
                         ('^systemy__silnik-', 'czesc', 'silnik', 'obiekt', {}),
                         ('^pancerz__kadlub-', 'czesc', 'kadlub', 'siatka', dict(cel=96.)),
                         ('^pancerz__Cytadela', 'plyta', 'auto-nadbudowka', 'skupiska', dict(cel=65.)),
                         ('^pancerz__', 'plyta', 'auto', 'skupiska', dict(cel=65.)),
                         ('^systemy__', 'czesc', 'system', 'siatka', dict(cel=70.)),
                     ])
    with (NARZEDZIA / 'modele.py').open('a', encoding='utf8') as plik:
        plik.write(f'\nMODELE[{MODEL!r}] = {parametry!r}\n')
        plik.write('L_PLYTA, L_KAWAL = 90., 64.\n')
        plik.write(f'REPO = {str(REPO)!r}\nDANE_REPO = {str(REPO / "assets/statki-szkielet")!r}\n')


def konstrukcja():
    # Dwupokładowa kratownica śródokręcia, zwężona na dziobie i rozwidlona przy silnikach.
    # Warsztat na jej podstawie dobudowuje podparcia dochodzące do właściwych blach.
    przekroje = {'glowna': 6.0, 'drugorzedna': 3.8, 'trzeciorzedna': 2.4}
    wezly, belki, indeks = [], [], {}
    for x in range(-704, 705, 32):
        polowa = 96 if x > 470 or x < -550 else 128
        for y in range(-polowa, polowa+1, 32):
            if x < -640 and abs(y) < 64:
                continue
            for z in (-48, -16, 16):
                b = len(wezly)
                wezly.append((x, y, z))
                indeks[x,y,z] = b
                for a, kl in [(indeks.get((x-32,y,z)), 'glowna' if y % 64 == 0 else 'drugorzedna'),
                              (indeks.get((x,y-32,z)), 'drugorzedna'),
                              (indeks.get((x,y,z-32)), 'trzeciorzedna')]:
                    if a is None:
                        continue
                    p = dict(rodzaj='dwuteownik' if kl == 'glowna' else 'skrzynka', w=przekroje[kl], h=przekroje[kl])
                    belki.append(dict(a=a, b=b, klasa=kl, przekroj=p))
    zapisz(EKS/'szkielet.json', dict(uklad='+X dziób, +Y lewa burta, +Z góra', przekroje=przekroje,
                                     wezly=wezly, belki=belki))
    with (FIZ/'oryginaly.sha256').open('w', encoding='utf8') as kontrola:
        for nazwa in ['szkielet.json', 'raport.json', f'{MODEL}.glb']:
            print(hashlib.sha256((EKS/nazwa).read_bytes()).hexdigest(), f'eksport/{nazwa}', file=kontrola)


def dolne_baterie():
    """Niezależna kopia każdej barbety. Współrzędne w jednostkach gry, przed COM."""
    import numpy as np
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from dolne_baterie import Model, bron, przepnij, podsumuj, koduj

    plan = [
        ('marsvalkyrie', 3, 310, 0, -130, 30),
        ('marsphobos', 4, 110, 145, -110, 25),
        ('marsphobos', 5, 110, -145, -110, 25),
        ('marspd', 3, -220, 136, -98, 13),
        ('marspd', 4, -220, -136, -98, 13),
        ('marsflak', 3, -420, 0, -157, 13),
    ]
    baza = ROBOCZY / 'bez-dolnych-baterii'
    if '--dol' not in sys.argv:
        shutil.copytree(WYNIK, baza, dirs_exist_ok=True)
    pomiar = Path(__file__).with_name('podparcie.mjs')
    dane = json.loads(subprocess.check_output(['node', pomiar, baza, json.dumps([p[2:5] for p in plan])]))
    profile = []
    for folder in [Path('.'), Path('rzadki')]:
        kat = baza / folder
        sz = folder / 'szkielet-fizyka.json'
        if (baza / sz).read_bytes() != (WYNIK / sz).read_bytes():
            raise ValueError(f'Szkielet {sz} różni się od eksportu')
        pj = json.loads((kat / 'plyty.json').read_bytes())
        pj['objetoscDoMasy'] = dane['objetosc']
        obiekty = {e['nazwa']: e for e in pj['obiekty']}
        wezly = np.array(json.loads((baza / sz).read_bytes())['wezly'])
        profile.append((folder, pj, obiekty, wezly))
    _, bazowy, czesci, _ = profile[0]
    model = Model(baza / bazowy['plik'])
    # Wspólny tokarski profil kołnierza, z własnymi materiałami Marsa.
    materialy = {m['name']: m for m in model.j['materials']}
    materialy['Mars • pancerz']['name'] = 'pancerz'
    materialy['Mars • grafit']['name'] = 'stalCiemna'
    for (typ, nr, x, y, z, r), plyta in zip(plan, dane['podpory'], strict=True):
        nazwa, wzor = bron(typ, nr), bron(typ, 1)
        os = np.array([x, y, z], dtype=float)
        model.dodaj(nazwa)
        model.prymitywy(nazwa).extend(deepcopy(model.prymitywy(wzor)))
        model.odwroc(nazwa, np.zeros(3), os)
        gora = czesci[plyta]['pudlo']['max'][2]
        dol = os + [0, 0, 3 if r < 15 else 6]
        model.kolnierz(nazwa, gora, dol, r)
        punkty = model.punkty(nazwa)
        for folder, pj, obiekty, wezly in profile:
            e = deepcopy(obiekty[wzor])
            if 'stezenia' in e:
                e['stezenia'] = []
            e.update(nazwa=nazwa, gora=-1, podpora=plyta, obiektSceny='detal__'+nazwa.split('__')[1])
            e['transformacja'].update(poczatek=os.tolist(), obrotZ=0,
                                      macierz=[[1,0,0,x], [0,-1,0,y], [0,0,-1,z], [0,0,0,1]])
            e['trojkaty'] = sum(model.j['accessors'][t['indices']]['count']//3 for t in model.prymitywy(nazwa))
            h, pole = gora-dol[2], np.pi*r**2
            e['pole'] = round(e['pole'] + pole + np.pi*r*h, 2)
            e['poleSiatki'] = 2*e['pole']
            e['objetosc'] = round(e['objetosc'] + .78*pole*h, 2)
            e['masa'] = round(e['objetosc'] * pj['rodzajeCzesci'][e['klasa']]['gestosc'], 2)
            przepnij(e, punkty, wezly, pj['progMocowania'], os, r)
            obiekty[nazwa] = e
            pj['obiekty'].append(e)
    for nazwa, mat in materialy.items():
        mat['name'] = nazwa
    pliki = {bazowy['plik']: model.zapisz()}
    for folder, pj, obiekty, _ in profile:
        assert list(obiekty) == list(czesci) and set(obiekty) == set(model.nodes)
        podsumuj(pj)
        pliki[folder / 'plyty.json'] = koduj(pj)
    for sciezka, tresc in pliki.items():
        (WYNIK / sciezka).write_bytes(tresc)


def buduj():
    os.environ.setdefault('PYTHONUTF8', '1')
    os.environ.setdefault('OPENBLAS_NUM_THREADS', '4')
    blender = os.getenv('BLENDER', 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe')
    if '--lod' in sys.argv:
        subprocess.run([blender, '-b', SCENA, '--python-exit-code', '1', '--python', __file__, '--', '--lod'], check=True)
        return
    if '--dol' in sys.argv:
        dolne_baterie()
        return
    przygotuj()
    subprocess.run([blender, '-b', SCENA, '--python-exit-code', '1', '--python', __file__,
                    '--python', NARZEDZIA/'plyty_glb.py', '--', MODEL], check=True)
    konstrukcja()
    for etap, *argumenty in [('szkielet',), ('sprawdz',), ('rzadki',), ('sprawdz','rzadki')]:
        subprocess.run([sys.executable, '-u', NARZEDZIA / f'{etap}.py', MODEL, *argumenty], check=True)
    dolne_baterie()


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        eksportuj_scene()
    else:
        buduj()
        for skrypt in ['hullfall-lod', 'hullfall-lod-posredni']:
            subprocess.run(['node', f'scripts/{skrypt}.mjs', MODEL], cwd=REPO, check=True)
