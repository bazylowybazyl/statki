"""Czterolufowa wieża Valkyrie „Olimpa” do gry: podstawa obrotnicy, korpus i jedna lufa, w jednostkach okrętu, z wypieczonym AO.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/olimp_mars/wieza_gry.py

Wynik: assets/weapons3d/marsValkyrie4[_lod1].glb (węzły ring / housing / barrel). Kształt bierze z `ol_bron.py`, żeby wieża w grze
była tą samą, co na modelu okrętu. Farby są te same co na płytach kadłuba (`ol_farby.py`; w grze `PALETA_WIEZ_OLIMPA` w `wiezeMarsa.js`):
ze wspólnej stali małych wieżyczek wielka wieża wychodziła niebieskawa i w drobną cegiełkę (użytkownik 2026-12-27: „za bardzo sie wyrozniaja”).
Czop, lufy i wylot są w `wiezeMarsa.js` i `RODZINY_WIEZ` (`src/okrety-szkielet/walka/bronie.js`).
"""
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn'), str(TU.parent)]

import bryly as B  # noqa: E402
import warsztat as W  # noqa: E402
import ol_farby  # noqa: E402

ol_farby.zbuduj(W.PALETA, prosto=True)
import ol_bron as O  # noqa: E402

CZOP, LUFA, KOLNIERZ = (58.0, O.LUFA4_Z), O.LUFA4, 6.0             # czop lufy, długość od czopu, wysokość ruchomego wieńca nad podstawą
FARBY = dict(szary='OL_SZARY', szary_c='OL_SZARY', szary_j='OL_JASNY', pancerz='OL_PANCERZ', pancerz_c='OL_PANCERZ', pancerz_j='OL_PANCERZ', jasny='OL_JASNY', jasny_c='OL_JASNY',
             ciemny='OL_CIEMNY', ciemny_j='OL_CIEMNY', grafit='OL_GRAFIT', szew='OL_SZEW', stal='OL_STAL', tytan='OL_TYTAN', nikiel='OL_TYTAN', led='OL_LED')


def wieniec():
    W.obrot((0, 0, 0), (0, 0, 1), [(0, O.R4 - 4), (KOLNIERZ, O.R4 - 4), (KOLNIERZ + 3, O.R4 - 9)], 'tytan', 56, False)


def korpus():
    """Wieża z modelu bez luf: `ol_bron.wieza4` woła `lufa4`, tu zastępuje ją pusta funkcja."""
    lufa, O.lufa4 = O.lufa4, lambda *a, **k: None
    try:
        O.wieza4()
    finally:
        O.lufa4 = lufa


def lufa(lod):
    """Z daleka (LOD 1, poniżej 40 px) lufa to sam płaszcz z koroną: cewki i skrzynka na niej są mniejsze niż piksel."""
    obrot, pud = W.obrot, W.pud
    if lod:
        W.obrot = lambda p, o, prof, mat, *a, **k: None if mat == 'nikiel' else obrot(p, o, prof, mat, *a, **k)
        W.pud = lambda *a, **k: None
    try:
        O.lufa4(0, CZOP[1])
    finally:
        W.obrot, W.pud = obrot, pud


def zbuduj(lod):
    B.reset_scene()
    W.CZESCI.clear()
    W.PALETA.clear()
    W.POZIOM, W.TOL = (1, 2)[lod], (0, .35, 1.6, 4)
    ol_farby.zbuduj(W.PALETA, prosto=True)
    for czesc, f, M in (('ring', wieniec, None), ('housing', korpus, None), ('barrel', lambda: lufa(lod), Matrix.Translation((-CZOP[0], 0, -CZOP[1])))):
        with W.srodek(), W.uklad(M or Matrix.Identity(4)):
            W.nowa('Broń', czesc, (0, 0, 0))
            f()
    W.zapisz_obiekty()
    czesci = {c: bpy.data.objects[c] for c in ('ring', 'housing', 'barrel')}
    gotowe = {}
    for ob in czesci.values():
        for s in ob.material_slots:
            n = s.material.name.split('•')[-1].split('.')[0].strip()
            cel = FARBY[n]
            if cel not in gotowe:
                gotowe[cel] = bpy.data.materials.new(cel)
            s.material = gotowe[cel]
        while ob.data.uv_layers:
            ob.data.uv_layers.remove(ob.data.uv_layers[0])
    return czesci


for lod in (0, 1):
    czesci = zbuduj(lod)
    B.setup_cycles(96)
    for c, ob in czesci.items():
        B.bake_ao([ob], [czesci['ring']] if c == 'housing' else [], 14.0)
    t = {c: sum(len(p.vertices) - 2 for p in ob.data.polygons) for c, ob in czesci.items()}
    x = max(v.co.x for v in czesci['barrel'].data.vertices)
    print(f'WIEŻA marsValkyrie4 LOD{lod}: {t["ring"] + t["housing"] + 4 * t["barrel"]} trójkątów {t}, wylot {x:.2f} od czopu')
    B.export_glb(list(czesci.values()), str(TU.parents[2] / f'assets/weapons3d/marsValkyrie4{"_lod1" if lod else ""}.glb'))
