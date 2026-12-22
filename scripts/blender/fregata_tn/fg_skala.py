"""Skala małego okrętu: progi upraszczania siatek i drobniejsza faktura lakieru. Warsztat Aquili zostaje bez zmian."""
from contextlib import contextmanager

from mathutils import Matrix

import warsztat as W

# Okręt jest dziesięć razy krótszy od Aquili, więc dopuszczalna strzałka łuku i najmniejsza bryła na oddaleniu też maleją.
TOL = (0.0, .025, .20, .60)
DROBNE = (0.0, 0.0, .9, 3.2)
GESTOSC = 2.6                                   # ile razy drobniejsze plamy, rysy i podział blach niż na Aquili


def ustaw():
    W.TOL, W.DROBNE = TOL, DROBNE


@contextmanager
def pomniejsz(k, M=None):
    """Bryły rysowane w skali Aquili (wieże, beczka silnika, włazy) pomniejszone k razy; progi siatek liczą się po pomniejszeniu."""
    stare = W.TOL, W.DROBNE
    W.TOL, W.DROBNE = tuple(t / k for t in stare[0]), tuple(t / k for t in stare[1])
    try:
        with W.uklad((M if M is not None else Matrix.Identity(4)) @ Matrix.Scale(k, 4)):
            yield
    finally:
        W.TOL, W.DROBNE = stare


def farby(P):
    """Lakier Aquili w drobniejszej skali: blachy, plamy, smugi, fazy krawędzi i brud we wnękach. Okna są tu duże względem okrętu,
    więc świecą słabiej: widać w nich barwę zamiast białej plamy."""
    for n, moc in (('okno', 2.4), ('okno_c', 2.4), ('swiatlo', 5.0)):
        P[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = moc
    for m in P.values():
        for n in m.node_tree.nodes:
            t = n.bl_idname
            if t == 'ShaderNodeTexBrick':
                n.inputs['Scale'].default_value = GESTOSC
            elif t == 'ShaderNodeTexNoise':
                n.inputs['Scale'].default_value *= GESTOSC if n.inputs['Scale'].default_value < 1.0 else 1.0
            elif t == 'ShaderNodeMapping' and max(n.inputs['Scale'].default_value) < 1.0:
                n.inputs['Scale'].default_value = [q * GESTOSC for q in n.inputs['Scale'].default_value]
            elif t == 'ShaderNodeBevel':
                n.inputs['Radius'].default_value = .16
            elif t == 'ShaderNodeAmbientOcclusion':
                n.inputs['Distance'].default_value = 2.0
