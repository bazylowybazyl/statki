"""Prześwity TN-M w źródle Blendera. Nie zapisuje sceny.

blender -b --factory-startup --python-exit-code 1 --python scripts/blender/m03_przeswity.py
Opcjonalnie po -- można podać ścieżkę do kopii .blend.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
BLEND = ROOT / 'assets/terra-nova/frachtowiec-m03/TN-M-M03.blend'
EPS = 1e-4  # Styk lica ze stopką lub trawersą jest dozwolony.
SKRZYNIA = 'detal__kontener-21-P-G'
TRAWERSA = 'M03_TRAWERSA'


def wymagaj(warunek, opis):
    if not warunek:
        raise AssertionError(opis)


def pudlo(punkty):
    return np.array([punkty.min(axis=0), punkty.max(axis=0)])


def podparcie(ob, stopka):
    punkt = ob.matrix_world.inverted() @ stopka
    trafia, styk, _, _ = ob.ray_cast(punkt + Vector((0, 0, 1)), (0, 0, -1), distance=2)
    wymagaj(trafia and (styk - punkt).length < EPS, f'Brak podparcia {ob.name}, punkt {stopka}')


def wnetrze(trojkat, lo, hi):
    """Przytnij trójkąt sześcioma płaszczyznami. Uwzględnia też detale całkiem w szybie."""
    for granica, znak in [(lo, 1), (hi, -1)]:
        for os in range(3):
            wielokat = []
            a = trojkat[-1]
            da = znak * (a[os] - granica[os])
            for b in trojkat:
                db = znak * (b[os] - granica[os])
                if (da >= 0) != (db >= 0):
                    wielokat.append(a + (b - a) * (da / (da - db)))
                if db >= 0:
                    wielokat.append(b)
                a, da = b, db
            if not wielokat:
                return None
            trojkat = wielokat
    return np.mean(trojkat, axis=0)


class Przeszkoda:
    def __init__(self, obiekt, graf):
        self.nazwa = obiekt.name
        # Siatka po modyfikatorach, we współrzędnych świata w pierwszej klatce.
        ob = obiekt.evaluated_get(graf)
        m = ob.data
        v = np.empty((len(m.vertices), 3), dtype=np.float32)
        m.vertices.foreach_get('co', v.ravel())
        t = np.empty((len(m.loop_triangles), 3), dtype=np.int32)
        m.loop_triangles.foreach_get('vertices', t.ravel())
        a = np.array(ob.matrix_world)
        self.tri = (v @ a[:3, :3].T + a[:3, 3])[t]
        self.lo = self.tri.min(axis=1)
        self.hi = self.tri.max(axis=1)
        self.pudlo = np.array([self.lo.min(axis=0), self.hi.max(axis=0)])

    def sprawdz(self, obszar, opis):
        lo, hi = obszar[0] + EPS, obszar[1] - EPS
        if (self.pudlo[1] < lo).any() or (self.pudlo[0] > hi).any():
            return
        mozliwe = np.all((self.lo <= hi) & (self.hi >= lo), axis=1)
        for tri in self.tri[mozliwe]:
            punkt = wnetrze(tri, lo, hi)
            wymagaj(punkt is None, f'{opis} / {self.nazwa}, punkt {punkt}')

    def luz_boczny(self, szyb):
        # Dolna granica luzu z prostokątów trójkątów na wysokości szybu.
        # Pomijamy stopki stykające się z dnem skrzyni w pozycji spoczynkowej.
        lo, hi = szyb
        maska = (self.hi[:, 2] > lo[2] + EPS) & (self.lo[:, 2] < hi[2] - EPS)
        if not maska.any():
            return np.inf
        d = np.maximum(self.lo[maska, :2] - hi[:2], lo[:2] - self.hi[maska, :2])
        return max(0, d.max(axis=1).min())


def przebieg(scena, ruchome):
    # Odcinki między wszystkimi kluczami. Przesunięcia liniowe pozwalają sprawdzić
    # także drogę pomiędzy klatkami, bez próbkowania z ustalonym krokiem.
    klatki = {scena.frame_start, scena.frame_end, 140}
    for ob in ruchome:
        for warstwa in ob.animation_data.action.layers:
            for pasek in warstwa.strips:
                for kanal in pasek.channelbags:
                    for krzywa in kanal.fcurves:
                        for k in krzywa.keyframe_points:
                            wymagaj(krzywa.data_path == 'location' and k.interpolation == 'LINEAR'
                                    and k.co.x == int(k.co.x), 'Nieliniowy ruch ' + ob.name)
                            klatki.add(int(k.co.x))
    start = {ob.name: np.array(ob.matrix_world.translation) for ob in ruchome}
    na_stole = np.array([start[SKRZYNIA][0], -174, 82 + 14]) - start[SKRZYNIA]
    # Na stole skrzynia musi mieć podparcie pod każdym narożem.
    zaczepy = []
    for rog in ('AL', 'AP', 'BL', 'BP'):
        chwyt = scena.objects['TW_M03_' + rog].matrix_world.translation
        zaczep = scena.objects['TW_21-P-G_' + rog].matrix_world.translation
        zaczepy.append(np.array(chwyt - zaczep))
        stopka = Vector(np.array(zaczep) + na_stole - [0, 0, 28])
        podparcie(scena.objects['M03_STOL'], stopka)
    droga = {}
    odstawiono = False
    poprzednie = None
    for f in sorted(klatki):
        scena.frame_set(f)
        droga[f] = {o.name: np.array(o.matrix_world.translation) - start[o.name] for o in ruchome}
        ruch = droga[f][SKRZYNIA]
        przy_stole = np.linalg.norm(ruch - na_stole) < EPS
        odstawiono |= przy_stole
        if poprzednie is not None and np.linalg.norm(ruch - poprzednie[SKRZYNIA]) > EPS:
            for d in (poprzednie, droga[f]):
                bledy = np.array(zaczepy) + d[TRAWERSA] - d[SKRZYNIA]
                wymagaj(np.max(np.abs(bledy)) < EPS, f'Odpięcie przy ruchu do klatki {f}')
        poprzednie = droga[f]
    wymagaj(odstawiono and np.allclose(droga[scena.frame_end][SKRZYNIA], 0),
            'Brak odstawienia na stół z = 82 lub powrotu do gniazda')
    return droga


def test():
    plik = Path(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else BLEND
    bpy.ops.wm.open_mainfile(filepath=str(plik.resolve()), load_ui=False)
    sc = bpy.context.scene
    sc.frame_set(sc.frame_start)
    ob = sc.objects
    graf = bpy.context.evaluated_depsgraph_get()
    dach = [o.name for o in ob if o.name.startswith(('SZYNA_', 'detal__pokrywa-'))]
    ruch = dach + [SKRZYNIA, TRAWERSA]
    statyczne = [o for o in ob if o.type == 'MESH' and o.parent == ob['TN_M']
                 and not o.name.startswith('detal__kontener-') and o.name not in dach]
    gniazda = [o for o in ob if o.name.startswith('SLOT_') and o.name.endswith('-D')]
    wymagaj(len(dach) == 16 and len(gniazda) == 16 and
            sum(o.name.startswith('OPORA_') for o in statyczne) == 32, 'Niekompletna ładownia')
    stale = [Przeszkoda(o, graf) for o in statyczne]
    stol = Przeszkoda(ob['M03_STOL'], graf)
    czesci = {n: Przeszkoda(ob[n], graf) for n in ruch}
    sasiedzi = [Przeszkoda(o, graf) for o in ob
                if o.name.startswith('detal__kontener-') and o.name != SKRZYNIA]
    for kontener in sasiedzi + [czesci[SKRZYNIA]]:
        gniazdo = ob['SLOT_' + ob[kontener.nazwa]['gniazdo']]
        centrum = np.array(gniazdo.matrix_world.translation)
        wymagaj(np.all(np.abs(kontener.pudlo - centrum) <= [27 + EPS, 16.5 + EPS, 14 + EPS]),
                'Obrys względem gniazda ' + kontener.nazwa)
    trawersa = czesci[TRAWERSA].pudlo - np.array(ob[TRAWERSA].matrix_world.translation)
    wymagaj(np.all(np.abs(trawersa[:, :2]) <= [27, 16.5]) and abs(trawersa[0, 2]) < EPS,
            'Trawersa nie mieści się w pionowym szybie ładowni')
    droga = przebieg(sc, [ob[n] for n in ruch])

    # Obie kondygnacje mają wspólną drogę pionową. Wyjmujemy skrzynie i odsuwamy
    # podpory zgodnie z odsunY. Wózek, liny i trawersa pozostają poza tym testem.
    for r in stale:
        if r.nazwa.startswith('OPORA_'):
            skok = np.array([0, ob[r.nazwa]['odsunY'], 0])
            zasieg = r.pudlo + pudlo(np.array([[0,0,0], skok]))
            for p in stale:
                if p != r:
                    p.sprawdz(zasieg, r.nazwa)
    luz = np.inf
    otwarte = [(p, np.array([0, ob[p.nazwa]['odsunY'] if p.nazwa.startswith('OPORA_') else 0, 0]))
               for p in stale] + [(czesci[n], droga[140][n]) for n in dach]
    for dol in gniazda:
        x, y, z = dol.matrix_world.translation
        gora = ob[dol.name[:-1] + 'G'].matrix_world.translation
        wymagaj(np.allclose([gora.x, gora.y, gora.z, z], [x, y, 22, -15.75]), dol.name)
        for dy, bok in ((14.5, 'L'), (-14.5, 'P')):
            opora = ob['OPORA_' + dol['gniazdo'][:-1] + 'G_' + bok]
            for dx in (-25, 25):
                podparcie(opora, Vector((x + dx, y + dy, gora.z - 14)))
                podparcie(ob['TN_STOPKI_DOLNE'], Vector((x + dx, y + dy, z - 14)))
        szyb = np.array([[x - 27, y - 16.5, z - 14], [x + 27, y + 16.5, 200]])
        for p, przesuniecie in otwarte:
            p.sprawdz(szyb - przesuniecie, dol.name)
            luz = min(luz, p.luz_boczny(szyb - przesuniecie))
    print(f'16 szybów 54 × 33 j. od z = −29,75 do 200, 32 gniazda OK. Luz boczny ≥ {luz:.3f} j.')

    # Względna obwiednia pełnego ruchu jednej części wobec drugiej.
    # Dla prowadnic i klap względem nieruchomego kadłuba wystarczy cały skok.
    for n in dach:
        skok = pudlo(np.array([d[n] for d in droga.values()]))
        wymagaj(skok[1, 1] - skok[0, 1] > 24 and np.allclose(droga[sc.frame_end][n], 0), n)
        for p in stale + sasiedzi:
            p.sprawdz(czesci[n].pudlo + skok, n)
    print('Pokrywy i prowadnice względem kadłuba i pozostałych kontenerów OK')

    # Sprawdzamy rzeczywiste położenia animacji, z podporami pod ładunkiem.
    for f, g in zip(droga, list(droga)[1:]):
        a, b = droga[f], droga[g]
        for n in (SKRZYNIA, TRAWERSA):
            obszar = czesci[n].pudlo + pudlo(np.array([a[n], b[n]]))
            for p in stale + sasiedzi + [stol]:
                p.sprawdz(obszar, f'{n} [{f}–{g}]')
            for m in dach:
                skok = pudlo(np.array([a[n] - a[m], b[n] - b[m]]))
                czesci[m].sprawdz(czesci[n].pudlo + skok, f'{n} [{f}–{g}]')
        for d in (a, b):
            dol = czesci[TRAWERSA].pudlo[0, 2] + d[TRAWERSA][2]
            gora = czesci[SKRZYNIA].pudlo[1, 2] + d[SKRZYNIA][2]
            wymagaj(dol >= gora - EPS, f'Trawersa przecina skrzynię [{f}–{g}]')
        for i, n in enumerate(dach):
            for m in dach[:i]:
                skok = pudlo(np.array([a[n] - a[m], b[n] - b[m]]))
                czesci[m].sprawdz(czesci[n].pudlo + skok, f'{n} [{f}–{g}]')
    print(f'Przeładunek i praca dachu OK, {len(droga)-1} przedziałów animacji')


if __name__ == '__main__':
    test()
