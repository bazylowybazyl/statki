"""Wieże „ptaka” do gry: stopa, obudowa, jedna lufa i wirnik, w jednostkach okrętu, z wypieczonym AO.

blender --background --factory-startup --python-exit-code 1 -P scripts/blender/supercapital_tn/wieze_gry.py

Wynik: assets/weapons3d/tn{Glowna,Bateria,Dzialko}[_lod1].glb (węzły ring / housing / barrel / spin). Układ luf, czop
i farby są w src/3d/ships3d/weapons/wiezeTN.js; `UKLAD` niżej musi się z nimi zgadzać (test tests/okretTn.test.mjs).
"""
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

TU = Path(__file__).resolve().parent
REPO = TU.parents[2]
sys.path[:0] = [str(TU), str(TU.parent)]

import bryly as B  # noqa: E402
import kula as K  # noqa: E402
import materialy  # noqa: E402
import uzbrojenie as U  # noqa: E402
import warsztat as W  # noqa: E402

CEL = REPO / 'assets/weapons3d'


def kula(R):
    return (0.0, K.SRODEK * R), (0.0,), dict(ring=lambda: K.stopa(R), housing=lambda: K.jarzmo(R), barrel=lambda: K.kula(R))


# rodzina: czop (x, z) i lufy (y) w jednostkach okrętu, budowniczowie części
UKLAD = {
    'tnGlowna': kula(U.GLOWNE[0][3]),
    'tnBateria': kula(U.R_BATERII),
    'tnDzialko': ((-.6, 7.0), (0.0,), dict(ring=U.stopa_dzialka, housing=U.obudowa_dzialka, barrel=U.lufa_dzialka, spin=U.wirnik_dzialka)),
}
# poziom szczegółu generatora dla LOD0 i LOD1. Małych kul jest dziesięć: bez faz krawędzi, ale z gładszym łukiem niż płyty kadłuba.
POZIOMY = {'tnGlowna': (0, 2), 'tnBateria': (1, 2), 'tnDzialko': (0, 1)}
TOL = W.TOL


def zbuduj(rodzina, lod):
    """Części wieży w pustej scenie. Lufa i wirnik mają początek w czopie."""
    (tx, tz), _, budowa = UKLAD[rodzina]
    B.reset_scene()
    W.CZESCI.clear()
    W.PALETA.clear()
    W.POZIOM = POZIOMY[rodzina][lod]
    W.TOL = (0.0, .09, *TOL[2:]) if rodzina == 'tnBateria' else TOL
    materialy.zbuduj(W.PALETA, prosto=True)
    for czesc, f in budowa.items():
        M = Matrix.Translation((-tx, 0, -tz)) if czesc in ('barrel', 'spin') else Matrix.Identity(4)
        with W.srodek(), W.uklad(M):
            W.nowa('Broń', czesc, (0, 0, 0))
            f()
    W.zapisz_obiekty()
    for nazwa, m in W.PALETA.items():
        m.name = 'tn_' + nazwa
    czesci = {c: bpy.data.objects[c] for c in budowa}
    for ob in czesci.values():
        while ob.data.uv_layers:
            ob.data.uv_layers.remove(ob.data.uv_layers[0])
    return czesci


def cienie(czesci):
    B.setup_cycles(128)
    for c, ob in czesci.items():
        B.bake_ao([ob], [czesci['ring']] if c == 'housing' else [], 5.0)


def trojkaty(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


for rodzina, (_, lufy, _) in UKLAD.items():
    for lod in (0, 1):
        czesci = zbuduj(rodzina, lod)
        cienie(czesci)
        t = {c: trojkaty(ob) for c, ob in czesci.items()}
        razem = t['ring'] + t['housing'] + len(lufy) * (t['barrel'] + t.get('spin', 0))
        x = max((czesci[c].matrix_world @ v.co).x for c in ('barrel', 'spin') if c in czesci for v in czesci[c].data.vertices)
        uzyte = sorted({s.material.name for ob in czesci.values() for s in ob.material_slots if s.material})
        print(f'WIEŻA {rodzina} LOD{lod}: {razem} trójkątów {t}, wylot {x:.3f} od czopu, farby {uzyte}')
        B.export_glb(list(czesci.values()), str(CEL / f'{rodzina}{"_lod1" if lod else ""}.glb'))
