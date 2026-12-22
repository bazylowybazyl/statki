"""Niszczyciel Terra Novy: składa moduły w całość. Lewa burta jest wzorem, prawa powstaje jako odbicie (W.obie)."""
import importlib

import uzbrojenie  # noqa: F401 (wieże z Aquili; jej miejsca zajęte przez broń tu nie obowiązują)
import warsztat as W

W.ZAJETE.clear()
W.TOL = (0.0, .085, .9, 3.8)                  # okręt jest pięć razy krótszy od Aquili, więc łuki mają gęstszą siatkę
MODULY = ('bron', 'detal', 'kadlub', 'biodra', 'grzbiet', 'mostek')


def farby(prosto=False):
    """Barwy Aquili; ślady i drobny podział blach zmniejszone do okrętu pięć razy krótszego."""
    import materialy as M
    nt_blachy, nt_krawedz, nt_wezel = M.blachy, M.krawedz, M.wezel

    def wezel(nt, typ, wej=None, **kw):
        if typ == 'TexBrick':
            wej = {**wej, 'Brick Width': 13.0, 'Row Height': 4.6, 'Mortar Size': .075}
        if typ == 'AmbientOcclusion':
            wej = {**wej, 'Distance': 2.4}
        return nt_wezel(nt, typ, wej, **kw)
    M.wezel = wezel
    M.krawedz = lambda nt, r: nt_krawedz(nt, r * .45)
    M.zbuduj(W.PALETA, prosto)
    M.blachy, M.krawedz, M.wezel = nt_blachy, nt_krawedz, nt_wezel


def zbuduj(tylko=None):
    M = {}
    for n in MODULY:                                        # broń i znaki wczytują się pierwsze: zgłaszają miejsca bez drobnego osprzętu
        try:
            M[n] = importlib.import_module('ns_' + n)
        except ModuleNotFoundError as e:
            if e.name != 'ns_' + n:
                raise
    for n in (tylko.split(',') if tylko else M):
        M[n].zbuduj()
