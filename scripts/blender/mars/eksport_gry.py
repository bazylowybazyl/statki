"""Eksport okrętów Marsa do gry. W katalogu repo: python scripts/blender/mars/eksport_gry.py [model] [--lod | --dol].

Modele (tabela MODELE): supercapital-mars (domyślny), pancernik-mars, niszczyciel-mars, fregata-mars.
Wymaga warsztatu .tmp/blender/fizyka-wspolne, NumPy, Node i Blendera 5.2 (zmienna BLENDER).
Skrypt pracuje na kopii warsztatu w .tmp/blender/mars-gra. Blender czyta scenę z assets/mars i eksportuje
zaznaczone siatki, a sprawdz.py publikuje zweryfikowany zestaw. Skrypt uzupełnia go o dolne baterie i LOD.
Opcja --lod odtwarza tylko poziomy szczegółowości. Opcja --dol przelicza rozmieszczenie dolnych barbet
na zachowanej kopii surowego eksportu w .tmp/blender/mars-gra i ponownie wypieka wszystkie LOD.
Modele uruchamiaj po kolei: kopia warsztatu jest wspólna.

Pancernik, niszczyciel i fregata mają scenę w jednostkach gry (dziób +X, grzbiet +Z). Ich wieże z Blendera
nie idą do gry: zostaje podstawa (barbeta albo stopa na skosie, kołnierz poziomy jak przy supercapitalu),
a obracającą się wieżę rysuje gra (rodziny Marsa z wiezeMarsa.js, skala z promienia podstawy — gniazda.js).
Poziomy LOD 1 i 2 biorą bryły z generatora sceny (oddalenie.py / odleglosc.py / lod_ff.py) bez wież.

AGENT: Podział siatki na płyty w Blenderze może zmienić numerację przy ponownym
cięciu. Po zmianie kadłuba generuj razem GLB, oba profile fizyki i wszystkie LOD.
"""
import hashlib
from copy import deepcopy
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO = Path(__file__).resolve().parents[3]
WARSZTAT = REPO / '.tmp/blender'
ROBOCZY = WARSZTAT / 'mars-gra'
NARZEDZIA = ROBOCZY / 'fizyka-wspolne'

# Wieże z Blendera: nazwa obiektu wieży → (rodzaj broni, podstawa). Podstawa: nazwa barbety albo
# dict(r, dol) — stopa na skosie (kołnierz o promieniu r na wysokości czopu, trzon do z = dol).
# Stałe stanowiska: obiekt → rodzaj; rodzaj „marsvls” to wyrzutnia pionowa, „marstorpedy” wyloty w osi dziobu.
# Dolne baterie: (rodzaj, numer, x, y, z, promień kołnierza, wzór geometrii albo 'kolnierz' — sam toczony kołnierz) w j. gry.
# Wieże na skosach burt (podstawa dict) — pochylone jak w modelu: kaseta pod wieżą jest podstawą w orientacji wieży.
MODELE = {
    'supercapital-mars': dict(
        scena='supercapital', skala=1550 / 2449.6, cel=65., plyta=(90., 64., 8.), oczko=None,
        dolne=[
            ('marsvalkyrie', 3, 310, 0, -130, 30, None),
            ('marsphobos', 4, 110, 145, -110, 25, None),
            ('marsphobos', 5, 110, -145, -110, 25, None),
            ('marspd', 3, -220, 136, -98, 13, None),
            ('marspd', 4, -220, -136, -98, 13, None),
            ('marsflak', 3, -420, 0, -157, 13, None),
        ]),
    'pancernik-mars': dict(
        scena='pancernik', dlugosc=700, cel=40., plyta=(60., 48., 6.), oczko=None, krok=16, przekroje=(6.0, 3.8, 2.4),
        wieze={
            'Bateria główna': ('marsvalkyrie', 'Barbeta • Bateria główna'),
            'Bateria dziobowa': ('marsvalkyrie', 'Barbeta • Bateria dziobowa'),
            'Obrona P1': ('marsflak', dict(r=7.5, kaseta='Kaseta działa P1')),
            'Obrona L1': ('marsflak', dict(r=7.5, kaseta='Kaseta działa L1')),
            'Obrona P2': ('marsphobos', dict(r=7.5, kaseta='Kaseta działa P2')),
            'Obrona L2': ('marsphobos', dict(r=7.5, kaseta='Kaseta działa L2')),
            'Obrona P3': ('marshydra', dict(r=7.5, kaseta='Kaseta działa P3')),
            'Obrona L3': ('marshydra', dict(r=7.5, kaseta='Kaseta działa L3')),
        },
        stale={},
        silniki=('Dysza •', 'Dysza boczna •'),
        detal=('Łączność', 'Skrzydło obserwacyjne'),
        system=(),
        nadbudowka=('Cokół', 'Sterówka', 'Pochylnia', 'Bastion'),
        dolne=[
            ('marsphobos', 3, 180, 62, -38, 7.5, 'kolnierz'),
            ('marsphobos', 4, 180, -62, -38, 7.5, 'kolnierz'),
            ('marsflak', 3, -20, 88, -36, 7.5, 'kolnierz'),
            ('marsflak', 4, -20, -88, -36, 7.5, 'kolnierz'),
            ('marspd', 1, 80, 100, -34, 7.5, 'kolnierz'),
            ('marspd', 2, 80, -100, -34, 7.5, 'kolnierz'),
        ]),
    'niszczyciel-mars': dict(
        scena='niszczyciel', dlugosc=320, cel=22., plyta=(36., 28., 5.), oczko=16., krok=8, kratka_zapas=2., przekroje=(2.38, 1.54, 0.98),
        wieze={
            'Bateria główna': ('marsvalkyrie', 'Barbeta • Bateria główna'),
            'Obrona P': ('marspd', dict(r=7., kaseta='Kaseta burtowa P')),
            'Obrona L': ('marspd', dict(r=7., kaseta='Kaseta burtowa L')),
        },
        stale={'Akcelerator': 'grot', 'Dwa bloki startowe': 'marsvls'},
        silniki=('Dysza •', 'Napęd osiowy'),
        detal=('Łączność', 'Radar', 'Numer burtowy', 'Światła podejścia', 'Sterowanie poprzeczne', 'Wylot •'),
        system=('Wręga',),
        nadbudowka=('Cytadela', 'Sterówka'),
        dolne=[
            ('marsphobos', 1, 20, 18, -18, 7, 'kolnierz'),
            ('marsphobos', 2, 20, -18, -18, 7, 'kolnierz'),
            ('marsflak', 1, -60, 36, -16, 7, 'kolnierz'),
            ('marsflak', 2, -60, -36, -16, 7, 'kolnierz'),
        ]),
    'fregata-mars': dict(
        scena='fregata', dlugosc=160, cel=14., plyta=(24., 18., 4.), oczko=14., krok=6, kratka_zapas=1.5, przekroje=(1.7, 1.1, 0.7),
        wieze={
            'Bateria główna': ('marsphobos', 'Barbeta • Bateria główna'),
            'Obrona dolna': ('marsflak', 'Gniazdo obrony'),
        },
        # Obrona punktowa nad pokładem: laser PD na dachu strzałowym mostka.
        dodatkowe=[('marspd', (-19.0, 0.0, 25.6), 3.5, 'Mostek • dach strzałowy')],
        stale={'Wyrzutnie pionowe • P': 'marsvls', 'Wyrzutnie pionowe • L': 'marsvls',
               'Wyloty torped • P': 'marstorpedy', 'Wyloty torped • L': 'marstorpedy'},
        silniki=('Dysza •',),
        detal=('Mostek • maszt', 'Numer burtowy', 'Kopuła', 'Nos •', 'Osprzęt burtowy'),
        system=('Wręga',),
        nadbudowka=('Mostek',),
        dolne=[('marsphobos', 2, 34, 0, -13.5, 6, ('marsflak', 1))]),
}


def wybierz_model():
    argumenty = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    for a in argumenty:
        if a in MODELE:
            return a
        if not a.startswith('--') and 'bpy' not in sys.modules:
            raise SystemExit(f'Nieznany model {a}. Do wyboru: {", ".join(MODELE)}')
    return 'supercapital-mars'


MODEL = wybierz_model()
CFG = MODELE[MODEL]
SCENA = REPO / f'assets/mars/{CFG["scena"]}/{MODEL}.blend'
KATALOG = ROBOCZY / MODEL
EKS = KATALOG / 'eksport'
FIZ = KATALOG / 'fizyka'
WYNIK = REPO / 'assets/statki-szkielet' / MODEL
S = 1550 / 2449.6
SUPER = MODEL == 'supercapital-mars'


def zapisz(plik, dane):
    plik.write_text(json.dumps(dane, ensure_ascii=False), encoding='utf8')


def osadz(ob, nazwa, poczatek, obrot=None):
    """Nowa nazwa i początek obiektu w punkcie (opcjonalnie z obrotem osi — wieża dolna)."""
    from mathutils import Matrix, Vector
    M = Matrix.Translation(Vector(poczatek))
    if obrot is not None:
        M = M @ obrot.to_4x4()
    ob.name = nazwa
    ob.data.transform(M.inverted() @ ob.matrix_world)
    ob.matrix_world = M


def oczysc_materialy():
    # Zostają kolory i własności fizyczne powłok. Proceduralne ślady zużycia
    # to węzły Cycles, których eksporter glTF nie przenosi.
    import bpy
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        bs = m.node_tree.nodes.get('Principled BSDF')
        if not bs:
            continue
        for gniazdo in ('Base Color', 'Roughness', 'Metallic', 'Normal'):
            for link in list(bs.inputs[gniazdo].links):
                m.node_tree.links.remove(link)
        bs.inputs['Base Color'].default_value = m.diffuse_color
        bs.inputs['Metallic'].default_value = m.metallic
        bs.inputs['Roughness'].default_value = m.roughness


def eksportuj_zrodlo():
    """Cała scena sprzed cięcia na płyty w jednym GLB: wzór dla scripts/scianki-plyt.mjs."""
    import bpy
    oczysc_materialy()
    for ob in bpy.context.scene.objects:
        ob.select_set(ob.type == 'MESH' and not ob.hide_render and ob.visible_get())
    KATALOG.mkdir(exist_ok=True, parents=True)
    bpy.ops.export_scene.gltf(filepath=str(KATALOG / 'zrodlo.glb'), export_format='GLB', use_selection=True, export_apply=True,
                              export_cameras=False, export_lights=False, export_animations=False)


def eksportuj_scene():
    if '--zrodlo' in sys.argv:
        return eksportuj_zrodlo()
    if SUPER:
        return scena_supercapital()
    if '--lod' in sys.argv:
        return lod_okretu()
    scena_okretu()


def scena_supercapital():
    import bpy
    from mathutils import Matrix, Vector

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

    oczysc_materialy()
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
    lod_supercapital()


def lod_supercapital():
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


def _pudlo(ob):
    import numpy as np
    P = np.array([(ob.matrix_world @ v.co)[:] for v in ob.data.vertices])
    return P.min(0), P.max(0)


def _stopy(bpy, cfg, wieze_sceny):
    """Stanowiska poza wieżami modelu (`dodatkowe`): kołnierz na wierzchu podstawy, trzon w nią. → [(nazwa, typ, kołnierz, trzon)].
    Wieże na skosach burt nie mają kołnierzy: ich podstawą jest kaseta z modelu w orientacji wieży (`scena_okretu`)."""
    stopy = []
    for typ, p, r, pod in cfg.get('dodatkowe', ()):
        # Stanowisko poza wieżami modelu: kołnierz na wierzchu podstawy, trzon w nią.
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=1.2, location=(p[0], p[1], p[2] - 0.6))
        kolnierz = bpy.context.object
        kolnierz.data.materials.append(bpy.data.materials['Mars • tytan'])
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r * 0.8, radius2=r * 0.7, depth=3,
                                        location=(p[0], p[1], p[2] - 2.7))
        trzon = bpy.context.object
        trzon.data.materials.append(bpy.data.materials['Mars • grafit'])
        stopy.append((f'{typ} {pod}', typ, kolnierz, trzon))
    bpy.context.view_layer.update()
    return stopy


def scena_okretu():
    import bpy
    from mathutils import Matrix
    oczysc_materialy()
    cfg = CFG
    wieze_sceny = {n: tuple(bpy.data.objects[n].matrix_world.translation) for n in cfg['wieze']}
    stopy = _stopy(bpy, cfg, wieze_sceny)
    bpy.ops.object.select_all(action='DESELECT')
    trojkaty = pancerz = 0
    silniki = []
    licz = {}

    def numer(typ):
        licz[typ] = licz.get(typ, 0) + 1
        return f'{typ}-{licz[typ]:03}'

    dodatkowe = {f'{typ} {pod}': p for typ, p, _, pod in cfg.get('dodatkowe', ())}
    for nazwa, typ, kolnierz, trzon in stopy:
        osadz(kolnierz, 'detal__bron-' + numer(typ), dodatkowe[nazwa])
        trzon.name = 'systemy__stopa-' + nazwa
    podstawy = {podstawa: (nazwa, typ) for nazwa, (typ, podstawa) in cfg['wieze'].items() if isinstance(podstawa, str)}
    # Wieże na skosach (decyzja użytkownika 2026-12-20: „Pochyl jak w modelu”): kaseta pod wieżą staje się podstawą broni
    # z początkiem w czopie i orientacją wieży z Blendera (oś Z prostopadła do płyty). Raport niesie promień wieńca
    # i kurs spoczynkowy (lufy za burtę) — dopisuje je do plyty.json `uzupelnij_mocowania`.
    mocowania = {}
    for nazwa, (typ, podstawa) in cfg['wieze'].items():
        if not isinstance(podstawa, dict):
            continue
        wieza = bpy.data.objects[nazwa]
        R = wieza.matrix_world.to_3x3().normalized()
        kaseta = bpy.data.objects[podstawa['kaseta']]
        kaseta.modifiers.clear()
        n = 'detal__bron-' + numer(typ)
        osadz(kaseta, n, wieze_sceny[nazwa], R)
        burta = 1.0 if wieze_sceny[nazwa][1] > 0 else -1.0
        kurs = math.atan2(burta * R[1][1], burta * R[1][0])      # lufy w spoczynku za burtę, w płaszczyźnie mocowania
        mocowania[n] = dict(wieniec=round(0.95 * podstawa['r'], 4), kurs=round(kurs, 6), wieza=nazwa,
                            os=[round(R[i][2], 6) for i in range(3)])
    for ob in list(bpy.context.scene.objects):
        nazwa = ob.name
        if ob.type != 'MESH' or nazwa in cfg['wieze']:
            continue
        ob.modifiers.clear()
        lo, hi = _pudlo(ob)
        srodek = (lo + hi) / 2
        if nazwa.startswith(('detal__bron-', 'systemy__stopa-')):
            pass
        elif nazwa in podstawy:
            wieza, typ = podstawy[nazwa]
            dolna = abs(bpy.data.objects[wieza].matrix_world.to_3x3()[2][2] + 1) < 1e-3
            if dolna:   # wieża dolna: czop na spodzie podstawy, oś Z w dół (obrót o 180° wokół X)
                osadz(ob, 'detal__bron-' + numer(typ), (*srodek[:2], lo[2]), Matrix.Rotation(math.pi, 3, 'X'))
            else:
                osadz(ob, 'detal__bron-' + numer(typ), (*srodek[:2], hi[2]))
        elif nazwa in cfg['stale']:
            typ = cfg['stale'][nazwa]
            # wyrzutnia pionowa — początek na wierzchu, wyloty torped — na czole, działo osiowe — w środku
            p = (hi[0], srodek[1], srodek[2]) if typ == 'marstorpedy' else (*srodek[:2], hi[2]) if typ == 'marsvls' else srodek
            osadz(ob, 'detal__bron-' + numer(typ), tuple(float(v) for v in p))
        elif nazwa.startswith(cfg['silniki']):
            # oś dyszy z początku obiektu (pudło dyszy bocznej pancernika obejmuje też obejmy za komorą)
            p = (float(lo[0]), *(float(v) for v in ob.matrix_world.translation[1:]))
            silniki.append(dict(nazwa=nazwa, wylot=[p[0] + 0.5, p[1], p[2]], promien=round(float(min(hi[1] - lo[1], hi[2] - lo[2])) / 2, 3)))
            osadz(ob, f'systemy__silnik-{len(silniki):02}', p)
        elif nazwa.startswith(cfg['detal']):
            ob.name = 'detal__' + nazwa
        elif nazwa.startswith(cfg['system']):
            ob.name = 'systemy__' + nazwa
        elif nazwa.startswith(cfg['nadbudowka']):
            ob.name = 'pancerz__nadbudowka-' + nazwa
        else:
            ob.name = 'pancerz__' + nazwa
        ob.select_set(True)
        n = sum(len(p.vertices)-2 for p in ob.data.polygons)
        trojkaty += n
        if ob.name.startswith('pancerz__'):
            pancerz += n
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(EKS / f'{MODEL}.glb'), export_format='GLB', use_selection=True,
                              export_apply=True, export_animations=False, export_lights=False, export_cameras=False)
    zapisz(EKS / 'raport.json', dict(trojkatyRazem=trojkaty, warstwy=dict(pancerz=dict(trojkaty=pancerz)),
                                     materialy=[m.name for m in bpy.data.materials], silnikiMain=silniki,
                                     wieze={n: list(p) for n, p in wieze_sceny.items()}, mocowania=mocowania))
    print(f'{MODEL}: {trojkaty} trójkątów, silniki {len(silniki)}, broń {licz}')


def lod_okretu():
    """LOD 1 i 2 z eksportu generatora sceny: bez obracanych wież, ze stopami, siatki w układzie modelu."""
    import bpy
    from mathutils import Matrix
    zrodlo = WARSZTAT / MODEL / 'eksport'
    cel = REPO / '.tmp/hullfall-lod'
    cel.mkdir(exist_ok=True, parents=True)
    wieze = json.loads((EKS / 'raport.json').read_text(encoding='utf8'))['wieze']
    for poziom in (1, 2):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(zrodlo / f'{MODEL}-lod{poziom}.glb'))
        for ob in list(bpy.context.scene.objects):
            if ob.type != 'MESH' or ob.name.split('.')[0] in CFG['wieze']:
                bpy.data.objects.remove(ob, do_unlink=True)
        # Stopy wież na skosie w bryłach jak w modelu pełnym (kaseta jest w LOD).
        stopy = _stopy(bpy, CFG, {n: tuple(p) for n, p in wieze.items()})
        for ob in bpy.context.scene.objects:
            if ob.type != 'MESH':
                continue
            if ob.data.users > 1:
                ob.data = ob.data.copy()
            ob.data.transform(ob.matrix_world)
            ob.matrix_world = Matrix.Identity(4)
            ob.select_set(True)
        n = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in bpy.context.scene.objects if ob.type == 'MESH')
        print(f'{MODEL} LOD{poziom}: {n} trójkątów, stopy {len(stopy)}')
        bpy.ops.export_scene.gltf(filepath=str(cel / f'{MODEL}-lod{poziom}.glb'), export_format='GLB', use_selection=True,
                                  export_cameras=False, export_lights=False, export_animations=False)


def przygotuj():
    zrodlo = WARSZTAT / NARZEDZIA.name
    if not (zrodlo / 'modele.py').is_file():
        raise FileNotFoundError(f'Brak warsztatu fizyki okrętów w {zrodlo}')
    for kat in [NARZEDZIA, EKS, FIZ]:
        kat.mkdir(exist_ok=True, parents=True)
    for skrypt in zrodlo.glob('*.py'):
        shutil.copy2(skrypt, NARZEDZIA)
    cel = CFG['cel']
    if SUPER:
        reguly = [
            ('^systemy__silnik-', 'czesc', 'silnik', 'obiekt', {}),
            ('^pancerz__kadlub-', 'czesc', 'kadlub', 'siatka', dict(cel=96.)),
            ('^pancerz__Cytadela', 'plyta', 'auto-nadbudowka', 'skupiska', dict(cel=cel)),
            ('^pancerz__', 'plyta', 'auto', 'skupiska', dict(cel=cel)),
            ('^systemy__', 'czesc', 'system', 'siatka', dict(cel=70.)),
        ]
    else:
        reguly = [
            ('^systemy__silnik-', 'czesc', 'silnik', 'obiekt', {}),
            ('^pancerz__nadbudowka-', 'plyta', 'auto-nadbudowka', 'skupiska', dict(cel=cel)),
            ('^pancerz__', 'plyta', 'auto', 'skupiska', dict(cel=cel)),
            ('^systemy__stopa-', 'czesc', 'system', 'obiekt', {}),
            ('^systemy__', 'czesc', 'system', 'siatka', dict(cel=cel)),
        ]
    parametry = dict(katalog=MODEL, glb=f'eksport/{MODEL}.glb', wyjscie=f'{MODEL}-plyty.glb',
                     skala=1, od_srodka=CFG.get('od_srodka', True), reguly=reguly)
    if CFG.get('oczko'):
        parametry['oczko'] = CFG['oczko']
        # Warsztat z oczkiem czyta oznaczenia burt (tu bez naklejek) i wyloty MAIN z raportu.
        zapisz(FIZ / 'napisy.json', dict(farba=dict(baseColorFactor=[0.1, 0.1, 0.1, 1], roughnessFactor=0.5), points=[]))
    with (NARZEDZIA / 'modele.py').open('a', encoding='utf8') as plik:
        plik.write(f'\nMODELE[{MODEL!r}] = {parametry!r}\n')
        plik.write('L_PLYTA, L_KAWAL, MALA = %r, %r, %r\n' % CFG['plyta'])
        plik.write(f'REPO = {str(REPO)!r}\nDANE_REPO = {str(REPO / "assets/statki-szkielet")!r}\n')


def konstrukcja():
    if SUPER:
        wezly, belki, przekroje = konstrukcja_supercapital()
    else:
        wezly, belki, przekroje = konstrukcja_okretu()
    zapisz(EKS/'szkielet.json', dict(uklad='+X dziób, +Y lewa burta, +Z góra', przekroje=przekroje,
                                     wezly=wezly, belki=belki))
    with (FIZ/'oryginaly.sha256').open('w', encoding='utf8') as kontrola:
        for nazwa in ['szkielet.json', 'raport.json', f'{MODEL}.glb']:
            print(hashlib.sha256((EKS/nazwa).read_bytes()).hexdigest(), f'eksport/{nazwa}', file=kontrola)


def konstrukcja_supercapital():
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
    return wezly, belki, przekroje


def konstrukcja_okretu():
    """Regularna krata w bryle z pliku płyt (mapa wysokości zwężona o pół oczka), jedna spójna składowa."""
    import numpy as np
    sys.path.insert(0, str(NARZEDZIA))
    sys.dont_write_bytecode = True
    import glb as G
    import bryla as BR
    k = CFG['krok']
    przekroje = dict(zip(('glowna', 'drugorzedna', 'trzeciorzedna'), CFG['przekroje']))
    V, _ = G.obiekty(str(EKS / f'{MODEL}-plyty.glb'), trojkaty=True)
    B = BR.Bryla(V, 1.0)
    mapy = B.zwez(CFG.get('kratka_zapas', 0.5 * k))
    P = np.concatenate([v['P'] for n, v in V.items() if not n.startswith(BR.POMIN)])
    zakres = [np.arange(np.floor(P[:, i].min() / k) * k, P[:, i].max() + k, k) for i in range(3)]
    indeks, wezly = {}, []
    for x in zakres[0]:
        for y in zakres[1]:
            for z in zakres[2]:
                if B.wewnatrz(mapy, np.array([[x, y, z]]))[0] and B.wewnatrz(mapy, np.array([[x, -y, z]]))[0]:
                    indeks[x, y, z] = len(wezly)
                    wezly.append((float(x), float(y), float(z)))
    pary = []
    for (x, y, z), b in indeks.items():
        for d, kl in [((k, 0, 0), 'glowna' if round(y / k) % 2 == 0 else 'drugorzedna'), ((0, k, 0), 'drugorzedna'),
                      ((0, 0, k), 'trzeciorzedna')]:
            a = indeks.get((x - d[0], y - d[1], z - d[2]))
            if a is not None and B.belka_wewnatrz(mapy, wezly[a], wezly[b]):
                pary.append((a, b, kl))
    # bez węzłów zwisających (mniej niż 3 sąsiadów — stężenia Henneberga wymagają 3 prętów do wcześniejszych węzłów)
    while True:
        st = [0] * len(wezly)
        for a, b, _ in pary:
            st[a] += 1
            st[b] += 1
        zostaja = [(a, b, kl) for a, b, kl in pary if st[a] >= 3 and st[b] >= 3]
        if len(zostaja) == len(pary):
            break
        pary = zostaja
    # największa spójna składowa
    rodzic = list(range(len(wezly)))
    def f(i):
        while rodzic[i] != i:
            rodzic[i] = rodzic[rodzic[i]]
            i = rodzic[i]
        return i
    for a, b, _ in pary:
        rodzic[f(a)] = f(b)
    from collections import Counter
    glowna = Counter(f(i) for i in range(len(wezly))).most_common(1)[0][0]
    nowy = {}
    for i in range(len(wezly)):
        if f(i) == glowna:
            nowy[i] = len(nowy)
    wezly = [wezly[i] for i in nowy]
    belki = [dict(a=nowy[a], b=nowy[b], klasa=kl, przekroj=dict(rodzaj='dwuteownik' if kl == 'glowna' else 'skrzynka',
                                                               w=przekroje[kl], h=przekroje[kl]))
             for a, b, kl in pary if a in nowy and b in nowy]
    print(f'konstrukcja {MODEL}: {len(wezly)} węzłów, {len(belki)} belek (krok {k} j.)')
    return wezly, belki, przekroje


def dolne_baterie():
    """Niezależna kopia każdej barbety. Współrzędne w jednostkach gry, przed COM."""
    import numpy as np
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from dolne_baterie import Model, bron, przepnij, podsumuj, koduj

    plan = CFG['dolne']
    baza = ROBOCZY / ('bez-dolnych-baterii' if SUPER else f'bez-dolnych-baterii-{MODEL}')
    if '--dol' not in sys.argv:
        shutil.copytree(WYNIK, baza, dirs_exist_ok=True)
    # Wieże dolne z modelu (oś Z gniazda w dół, bez podpory) dostają płytę nośną nad czopem jak kopie niżej.
    pj0 = json.loads((baza / 'plyty.json').read_bytes())
    natywne = [(e['nazwa'], e['transformacja']['poczatek']) for e in pj0['obiekty'] if e['nazwa'].startswith('czesc__bron-')
               and 'podpora' not in e and e.get('transformacja', {}).get('macierz', [[0], [0], [0, 0, 1]])[2][2] < 0]
    raport = EKS / 'raport.json'
    mocowania = json.loads(raport.read_text(encoding='utf8')).get('mocowania', {}) if raport.is_file() else {}
    pomiar = Path(__file__).with_name('podparcie.mjs')
    zapytania = [list(p[2:5]) for p in plan] + [p for _, p in natywne]
    dane = json.loads(subprocess.check_output(['node', pomiar, baza, json.dumps(zapytania), MODEL]))
    podpory_natywne = dict(zip((n for n, _ in natywne), dane['podpory'][len(plan):]))
    dane['podpory'] = dane['podpory'][:len(plan)]
    profile = []
    for folder in [Path('.'), Path('rzadki')]:
        kat = baza / folder
        sz = folder / 'szkielet-fizyka.json'
        if (baza / sz).read_bytes() != (WYNIK / sz).read_bytes():
            raise ValueError(f'Szkielet {sz} różni się od eksportu')
        pj = json.loads((kat / 'plyty.json').read_bytes())
        pj['objetoscDoMasy'] = dane['objetosc']
        obiekty = {e['nazwa']: e for e in pj['obiekty']}
        for nazwa, plyta in podpory_natywne.items():
            obiekty[nazwa]['podpora'] = plyta
        # Mocowania pochylone (wieże na skosach burt): promień wieńca i kurs spoczynkowy z raportu eksportu sceny.
        for e in obiekty.values():
            m = mocowania.get(e.get('obiektSceny'))
            if m:
                e['wieniec'], e['kursSpoczynkowy'] = m['wieniec'], m['kurs']
        wezly = np.array(json.loads((baza / sz).read_bytes())['wezly'])
        profile.append((folder, pj, obiekty, wezly))
    _, bazowy, czesci, _ = profile[0]
    model = Model(baza / bazowy['plik'])
    # Wspólny tokarski profil kołnierza, z własnymi materiałami Marsa.
    materialy = {m['name']: m for m in model.j['materials']}
    materialy['Mars • pancerz']['name'] = 'pancerz'
    materialy['Mars • grafit']['name'] = 'stalCiemna'
    for (typ, nr, x, y, z, r, wzor), plyta in zip(plan, dane['podpory'], strict=True):
        nazwa = bron(typ, nr)
        sam_kolnierz = wzor == 'kolnierz'
        if sam_kolnierz:
            # Sam toczony kołnierz; zapis części ze wzoru — pierwsza podstawa z osią w pionie (pochylone kasety burt
            # nie nadają się na geometrię dolnej barbety).
            wzor = next(n for n, e in czesci.items() if n.startswith('czesc__bron-')
                        and abs(e.get('transformacja', {}).get('macierz', [[0], [0], [0, 0, 0]])[2][2]) > 0.999)
        else:
            wzor = bron(*wzor) if wzor else bron(typ, 1)
        os_ = np.array([x, y, z], dtype=float)
        model.dodaj(nazwa)
        if not sam_kolnierz:
            model.prymitywy(nazwa).extend(deepcopy(model.prymitywy(wzor)))
        model.odwroc(nazwa, np.zeros(3), os_)   # nowy węzeł bez przesunięcia: geometria wzoru w układzie czopu
        gora = czesci[plyta]['pudlo']['max'][2]
        dol = os_ + [0, 0, 3 if r < 15 else 6]
        model.kolnierz(nazwa, gora, dol, r)
        punkty = model.punkty(nazwa)
        for folder, pj, obiekty, wezly in profile:
            e = deepcopy(obiekty[wzor])
            if 'stezenia' in e:
                e['stezenia'] = []
            e.update(nazwa=nazwa, gora=-1, podpora=plyta, obiektSceny='detal__'+nazwa.split('__')[1])
            e.pop('wieniec', None); e.pop('kursSpoczynkowy', None)
            e['transformacja'].update(poczatek=os_.tolist(), obrotZ=0,
                                      macierz=[[1,0,0,x], [0,-1,0,y], [0,0,-1,z], [0,0,0,1]])
            e['trojkaty'] = sum(model.j['accessors'][t['indices']]['count']//3 for t in model.prymitywy(nazwa))
            h, pole = gora-dol[2], np.pi*r**2
            e['pole'] = round(e['pole'] + pole + np.pi*r*h, 2)
            e['poleSiatki'] = 2*e['pole']
            e['objetosc'] = round(e['objetosc'] + .78*pole*h, 2)
            e['masa'] = round(e['objetosc'] * pj['rodzajeCzesci'][e['klasa']]['gestosc'], 2)
            przepnij(e, punkty, wezly, pj['progMocowania'], os_, r)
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
    if not SUPER and ('--lod' in sys.argv or '--dol' not in sys.argv):
        # Bryły LOD z generatora sceny (kilka sekund, bez renderów).
        subprocess.run([blender, '--background', '--factory-startup', '--python-exit-code', '1', '-P',
                        str(Path(__file__).parent / CFG['scena'] / 'scena.py'), '--', 'glb'], check=True, cwd=REPO)
    if '--lod' in sys.argv:
        scena = [] if not SUPER else [SCENA]
        subprocess.run([blender, '-b', *scena, '--python-exit-code', '1', '--python', __file__, '--', MODEL, '--lod'], check=True)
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
    if not SUPER:
        subprocess.run([blender, '-b', '--python-exit-code', '1', '--python', __file__, '--', MODEL, '--lod'], check=True)


def scianki():
    """Ścianki cięcia i zgubione kawałki ścian według sceny sprzed cięcia (reguła `okrety-glb`, ŚCIANKI PŁYT)."""
    blender = os.getenv('BLENDER', 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe')
    subprocess.run([blender, '-b', SCENA, '--python-exit-code', '1', '--python', __file__, '--', MODEL, '--zrodlo'], check=True)
    subprocess.run(['node', '--no-warnings', 'scripts/scianki-plyt.mjs', WYNIK, KATALOG / 'zrodlo.glb'], cwd=REPO, check=True)


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        eksportuj_scene()
    else:
        buduj()
        if '--lod' not in sys.argv:
            scianki()
        for skrypt in ['hullfall-lod', 'hullfall-lod-posredni']:
            subprocess.run(['node', f'scripts/{skrypt}.mjs', MODEL], cwd=REPO, check=True)
