"""Boczny przeładunek TN M. Test nie zapisuje sceny.

blender -b --factory-startup --python-exit-code 1 --python scripts/blender/m03_burty_test.py
Po -- można wskazać kopię pliku blend. Z otwartej sceny wywołać test(sc, 440).
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

poprzedni_tryb = sys.dont_write_bytecode
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from m03_przeswity import BLEND, EPS, Przeszkoda, podparcie, pudlo, wymagaj
finally:
    sys.path.pop(0)
    sys.dont_write_bytecode = poprzedni_tryb


KOD = '22-P-D'
SKRZYNIA = 'detal__kontener-' + KOD
CHWYTAK = 'M03_BOK_CHWYTAK'
WOZEK = 'M03_BOK_WOZEK'
STOL = 'M03_BOK_STOL'
POL = np.array([27., 16.5, 14.])
ROGI = {a + b: np.array([dx, -16.5, dz])
        for a, dx in [('A', 25), ('B', -25)] for b, dz in [('G', 12.16), ('D', -12.16)]}


def lico(o, punkt, kierunek):
    """Potwierdź, że punkt mocowania trafia w rzeczywiste lico siatki."""
    m = o.matrix_world.inverted()
    cel = m @ Vector(punkt)
    start = m @ (Vector(punkt) - Vector((0, kierunek, 0)))
    trafia, styk, _, _ = o.ray_cast(start, cel - start, distance=2)
    wymagaj(trafia and (styk - cel).length < EPS, f'Brak styku siatki {o.name}, punkt {punkt}')


def przebieg(sc, ruchome, frame):
    # Wspólny podział na przedziały liniowego ruchu sztywnych części.
    chwile = {400, frame, 440, 474, 482, 526, 540, 554, 598, 606, 640, 680}
    for o in ruchome:
        if o.name == WOZEK:
            wymagaj(o.parent == sc.objects[CHWYTAK] and not o.animation_data, 'Mocowanie wózka')
            continue
        for warstwa in o.animation_data.action.layers:
            for pasek in warstwa.strips:
                for kanal in pasek.channelbags:
                    for krzywa in kanal.fcurves:
                        for k in krzywa.keyframe_points:
                            if 400 <= k.co.x <= 680:
                                wymagaj(krzywa.data_path == 'location' and k.interpolation == 'LINEAR'
                                        and k.co.x == int(k.co.x), 'Inny ruch niż przesuw ' + o.name)
                                chwile.add(int(k.co.x))
    droga = {}
    ob = sc.objects
    slot = np.array(ob['SLOT_' + KOD].matrix_world.translation)
    odbior = slot - [0, 100, 0]
    wymagaj(np.linalg.norm(ob['M03_BOK_ODBIOR'].matrix_world.translation - Vector(odbior)) < EPS,
            'Punkt odbioru poza osią gniazda')
    poczatek = {o.name: np.array(o.matrix_world.translation) for o in ruchome}
    for f in sorted(chwile):
        sc.frame_set(f)
        droga[f] = {o.name: np.array(o.matrix_world.translation) - poczatek[o.name] for o in ruchome}
        if f <= 440 or f >= 640:
            wymagaj(np.linalg.norm(droga[f][CHWYTAK]) < EPS, f'Ruch chwytaka podczas pracy burt w klatce {f}')
        w = ob[WOZEK]
        for dx in (-32, 32):
            for dy in (-19, -9):
                p = w.matrix_world.translation + Vector((dx, dy, -13.3))
                podparcie(ob[STOL], p)
                trafia, styk, _, _ = w.ray_cast((dx, dy, -14.3), (0, 0, 1), distance=2)
                wymagaj(trafia and abs(styk.z + 13.3) < EPS, f'Płoza nad szyną w klatce {f}')
        c = np.array(ob[SKRZYNIA].matrix_world.translation)
        wymagaj(np.allclose(c[[0, 2]], slot[[0, 2]], atol=EPS, rtol=0)
                and odbior[1] - EPS <= c[1] <= slot[1] + EPS, f'Tor boczny skrzyni w klatce {f}')
        if f <= 482 or f >= 598:
            wymagaj(np.linalg.norm(c - slot) < EPS, f'Skrzynia poza gniazdem w klatce {f}')
        if 526 <= f <= 554:
            wymagaj(np.linalg.norm(c - odbior) < EPS, f'Skrzynia poza stołem w klatce {f}')
        for rog, offset in ROGI.items():
            stopa = np.array(ob['BOK_' + KOD + '_' + rog].matrix_world.translation)
            magnes = np.array(ob['BOK_MAG_' + rog].matrix_world.translation)
            wymagaj(np.linalg.norm(stopa - c - offset) < EPS, f'Zaczep {rog} poza narożnikiem')
            if 474 <= f <= 526 or 554 <= f <= 606:
                wymagaj(np.linalg.norm(stopa - magnes) < EPS, f'Brak styku {rog} w klatce {f}')
            if f == 474:
                lico(ob[SKRZYNIA], stopa, 1)
                lico(ob[CHWYTAK], magnes, -1)
            if f == 540:
                wymagaj(magnes[1] < stopa[1] - EPS, 'Chwytak nie oddaje skrzyni na stół')
    for dx in (-25, 25):
        for dy in (-14.5, 14.5):
            podparcie(ob[STOL], Vector(odbior + [dx, dy, -14]))
    return droga


def przeswity(ob, stale, oslony, otwarte, stol, zasieg, postoj):
    gniazda = {o['gniazdo']: np.array(o.matrix_world.translation) for o in ob if o.name.startswith('SLOT_')}
    oczekiwane = {f'{k}{i}-{s}-{p}' for k in range(1, 5) for i in [1, 2] for s in 'LP' for p in 'GD'}
    wymagaj(gniazda.keys() == oczekiwane, 'Brak kompletu 32 gniazd')
    for kod, srodek in gniazda.items():
        x, y, z = srodek
        wymagaj(abs(y - (31 if kod[3] == 'L' else -31)) < EPS, 'Przesunięte gniazdo ' + kod)
        wymagaj(abs(z - (22 if kod[-1] == 'G' else -15.75)) < EPS, 'Przesunięty poziom ' + kod)
        koniec = [x, np.sign(y) * 135, z]
        tor = pudlo(np.array([srodek, koniec])) + [-POL, POL]
        # Stół podjeżdża do osi badanego gniazda. Lewa burta wymaga obrotu stanowiska o 180°.
        obrot = [-1, -1, 1] if y > 0 else [1, 1, 1]
        stol.sprawdz(pudlo((tor - srodek) * obrot + gniazda[KOD]), kod)
        if 'detal__kontener-' + kod in ob:
            # Po stronie L odwrócona płyta trafia magnesem A w narożnik B i odwrotnie.
            for rog, offset in ROGI.items():
                cel = ('B' if rog[0] == 'A' else 'A') + rog[1] if y > 0 else rog
                zaczep = ob[f'BOK_{kod}_{cel}'].matrix_world.translation
                wymagaj(np.linalg.norm(zaczep - Vector(srodek + offset * obrot)) < EPS, f'Zaczep {kod} {cel}')
                lico(ob['detal__kontener-' + kod], zaczep, -np.sign(y))
        for n, zakres in postoj.items():
            spoczynek = pudlo((zakres - gniazda[KOD]) * obrot + srodek)
            for panel in oslony:
                ruch = zasieg[panel]
                luz = np.maximum(spoczynek[0] - ruch[1], ruch[0] - spoczynek[1])
                wymagaj(luz.max() >= -EPS, f'Ruch {panel} zahacza o {n} w osi {kod}')
        obszary = {'skrzynia': tor}
        for n, zakres in [(STOL, stol.pudlo), (WOZEK, zasieg[WOZEK]), (CHWYTAK, zasieg[CHWYTAK])]:
            obszary[n] = pudlo((zakres - gniazda[KOD]) * obrot + srodek)
        for nazwa, obszar in obszary.items():
            # Pełne obsadzenie, w tym miejsca puste w demonstracji. Bez zdejmowania sąsiadów.
            for drugi, p in gniazda.items():
                if drugi != kod:
                    nakladanie = np.minimum(obszar[1], p + POL) - np.maximum(obszar[0], p - POL)
                    wymagaj(np.min(nakladanie) <= EPS, f'{nazwa} gniazda {kod} zahacza o {drugi}')
            for p in stale:
                p.sprawdz(obszar, f'{kod} {nazwa}')
            for n, p in oslony.items():
                p.sprawdz(obszar - otwarte[n], f'{kod} {nazwa}')
    print('Obie burty i oba poziomy. Wszystkie 32 gniazda drożne od |y|=31 do |y|=135.')


def test(sc, frame=440):
    wymagaj(440 <= frame <= 640, 'Wybierz klatkę z otwartymi burtami')
    ob = sc.objects
    for n in (CHWYTAK, STOL, 'M03_BOK_ODBIOR'):
        wymagaj(ob[n].parent == ob['M03_BOK'], f'{n} poza zespołem M03_BOK')
    burty = [f'BURTA_{s}_{k}_{p}{i}' for s in 'LP' for k in range(1, 5) for p in 'GD' for i in range(1, 4)]
    ruch = burty + [SKRZYNIA, CHWYTAK, WOZEK]
    dach = [o for o in ob if o.name.startswith(('SZYNA_', 'detal__pokrywa-'))]
    wymagaj(len(dach) == 16, 'Niekompletny dach')
    sc.frame_set(sc.frame_start)
    zamkniete = {o.name: o.matrix_world.translation.copy() for o in dach}
    sc.frame_set(400)
    for o in dach:
        wymagaj((o.matrix_world.translation - zamkniete[o.name]).length < EPS, 'Dach otwarty ' + o.name)
    graf = bpy.context.evaluated_depsgraph_get()
    czesci = {n: Przeszkoda(ob[n], graf) for n in ruch}
    stale = [Przeszkoda(o, graf) for o in ob if o.type == 'MESH' and o.parent == ob['TN_M']
             and not o.name.startswith('detal__kontener-') and o.name not in burty]
    wymagaj(sum(p.nazwa.startswith('OPORA_') for p in stale) == 32, 'Niekompletne podpory')
    stol = Przeszkoda(ob[STOL], graf)
    sasiedzi = [Przeszkoda(o, graf) for o in ob if o.name.startswith('detal__kontener-') and o.name != SKRZYNIA]
    droga = przebieg(sc, [ob[n] for n in ruch] + dach, frame)
    for o in dach:
        wymagaj(all(np.linalg.norm(d[o.name]) < EPS for d in droga.values()), 'Dach rusza się podczas wyładunku')
    zasieg = {}
    for n in ruch:
        skok = pudlo(np.array([d[n] for d in droga.values()]))
        zasieg[n] = czesci[n].pudlo + skok
        for p in stale + sasiedzi + [stol]:
            p.sprawdz(zasieg[n], n)
        if n in burty:
            wymagaj(np.linalg.norm(droga[frame][n]) > EPS and np.linalg.norm(droga[680][n]) < EPS,
                    'Brak pełnego cyklu ' + n)
            for f, d in droga.items():
                if 440 <= f <= 640:
                    wymagaj(np.linalg.norm(d[n] - droga[frame][n]) < EPS, f'Przesłona {n} ruszyła w klatce {f}')
    postoj = {STOL: stol.pudlo, WOZEK: czesci[WOZEK].pudlo, CHWYTAK: czesci[CHWYTAK].pudlo,
              SKRZYNIA: np.array(ob['SLOT_' + KOD].matrix_world.translation) + [-POL, POL]}
    przeswity(ob, stale, {n: czesci[n] for n in burty}, droga[frame], stol, zasieg, postoj)

    # Względna obwiednia każdego odcinka między kluczami. Dozwolony styk, zakazane przenikanie.
    for i, n in enumerate(ruch):
        for m in ruch[:i]:
            if n == WOZEK and m == CHWYTAK:
                continue  # Sztywne połączenie wózka z płytą magnesów.
            if np.any(np.minimum(zasieg[n][1], zasieg[m][1]) - np.maximum(zasieg[n][0], zasieg[m][0]) <= EPS):
                continue
            for f, g in zip(droga, list(droga)[1:]):
                a, b = droga[f], droga[g]
                skok = pudlo(np.array([a[n] - a[m], b[n] - b[m]]))
                czesci[m].sprawdz(czesci[n].pudlo + skok, f'{n} [{f}–{g}]')
    print(f'Przesłony, skrzynia, chwytak, wózek, stół i zamknięty dach OK. {len(droga)-1} przedziałów animacji.')


if __name__ == '__main__':
    plik = Path(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else BLEND
    bpy.ops.wm.open_mainfile(filepath=str(plik.resolve()), load_ui=False)
    test(bpy.context.scene)
