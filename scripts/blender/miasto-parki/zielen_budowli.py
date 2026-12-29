# -*- coding: utf-8 -*-
"""KRZEWY I MAŁE DRZEWA Z PARKÓW dla budowli z `scripts/blender/budowle-miasta/`, w miejsce zielonych kul i ściętych stożków.

    sys.path.insert(0, 'scripts/blender/miasto-parki')
    from zielen_budowli import Zielen, MATERIALY, ROLE
    MAT.update(MATERIALY)                       # raz, w `tn_budowla.py`
    MAPA.update(ROLE)                           # raz, w `budowle_osobne_tn.py`, za `role_tn.ROLE_ROZRYWKI`

    Z = Zielen(lod)
    Z.krzew(x, y, z, 'hortensja', skala=0.8, kat=1.2)       # rodzaje: `KRZEWY`; `gestosc` 0,15–1 to część liści i kwiatów
    Z.drzewko(x, y, z, 4.5, rodzaj='kuliste', ziarno=3)     # kuliste, smukle, parasol
    B.dodaj(lod, 'zielen', Z)

Jedna część `zielen` na budowlę wystarcza. Liście mają WŁASNE normalne (kierunek korony), które `gotowa` zapisuje w siatce, więc nie wygładzaj jej
ani nie licz normalnych od nowa. Barwy liści są sprowadzone do kilku materiałów, bo eksport budowli bierze barwę z nazwy materiału.
Ile trójkątów: `python scripts/blender/miasto-parki/zielen_budowli.py`."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from siatka import MAT as _MAT, Siatka
import czesci as _CZ, zielen as _ZI

#: rodzaj → numer krzewu parku. Promień ok. 1,6 m (`niski` 0,8 m), wysokość 1–1,5 m; w donicy i na dachu daj `skala` 0,5–0,7
KRZEWY = {'tawula': 0, 'hortensja': 1, 'rozanecznik': 2, 'trawy': 3, 'niski': 4}
#: materiał → barwa liniowa. Pięć zieleni od cienia w głębi korony po wierzchołki liści, dalej kwiaty, pióropusze traw i kora
MATERIALY = {'lisc-1': (.014, .038, .012), 'lisc-2': (.030, .072, .020), 'lisc-3': (.052, .115, .030), 'lisc-4': (.078, .160, .042), 'lisc-5': (.115, .205, .060),
             'kwiat-bialy': (.80, .75, .63), 'kwiat-rozowy': (.72, .30, .46), 'kwiat-fiolet': (.42, .14, .52), 'kwiat-niebieski': (.30, .38, .74), 'trawa-sucha': (.50, .42, .26), 'kora-drzewa': (.105, .078, .055)}
#: wpisy do `MAPA` eksportu budowli: (rola, barwa, krok, par)
ROLE = {n: ('zielen' if n.startswith(('lisc', 'trawa')) else 'meble', b, None, (0.0, 0.0, 0.0)) for n, b in MATERIALY.items()}
_NAZWY, _BARWY = list(MATERIALY), np.array(list(MATERIALY.values()))


def _rzadziej(s, g):
    """Siatka krzewu z częścią `g` liści i kwiatów: liście rosną, więc korona dalej jest pełna, a trójkątów jest kilka razy mniej."""
    out, licz = Siatka(s.lod), 0.0
    for c in s.cz:
        n, rola = len(c) // 3, int(round(c[0, 13])) % 32
        if n > 60 and rola == 15:                                # powłoka z liści: po dwa trójkąty na liść
            Q = c.reshape(-1, 6, c.shape[1]); k = (np.arange(max(8, int(len(Q) * g))) / max(8, int(len(Q) * g)) * len(Q)).astype(int); Q = Q[k].copy(); m = Q[..., :3].mean(1, keepdims=True); Q[..., :3] = m + (Q[..., :3] - m) * min(1.6, g ** -.5); c = Q.reshape(-1, c.shape[1])
        elif rola == 9 or n <= 3:                                # kwiaty i źdźbła
            licz += max(g, .3)
            if int(licz) == int(licz - max(g, .3)): continue
        out.cz.append(c)
    return out


class Zielen:
    """Zbiera krzewy i drzewka jednego poziomu szczegółu; `gotowa` oddaje obiekt Blendera tak jak `Siatka` z `tn_siatka.py`."""
    def __init__(self, lod=0): self.s = Siatka(1 if lod else 0); self._wzory = {}

    def krzew(self, x, y, z=0.0, rodzaj='tawula', skala=1.0, kat=0.0, gestosc=.35):
        t = KRZEWY[rodzaj], gestosc
        if t not in self._wzory: w = _CZ.krzewy(t[0])(self.s.lod); self._wzory[t] = w if gestosc >= 1 else _rzadziej(w, gestosc)
        c, q = math.cos(kat) * skala, math.sin(kat) * skala
        self.s.dodaj(self._wzory[t], (x, y, z), M=((c, -q, 0), (q, c, 0), (0, 0, skala))); return self

    def drzewko(self, x, y, z=0.0, wys=4.5, rodzaj='kuliste', barwa='swieza', ziarno=1, gestosc=.7):
        with self.s.wstaw((0, 0, z)): _ZI.drzewko(self.s, x, y, wys, ziarno, rodzaj, barwa, gestosc)
        return self

    def trojkaty(self): return self.s.ile()

    def gotowa(self, nazwa, materialy):
        import bpy
        D = self.s.tablica(); n = len(D) // 3; N = D[:, 3:6] / np.maximum(np.linalg.norm(D[:, 3:6], axis=1, keepdims=True), 1e-9)
        # rama bez skali: w logarytmie, bo cienie liści różnią się krotnie, nie o stałą
        b = np.log(np.maximum(D[:, 10:13].reshape(n, 3, 3).mean(1), 1e-3)); k = ((b[:, None] - np.log(_BARWY)[None]) ** 2).sum(2).argmin(1)
        me = bpy.data.meshes.new(nazwa); me.vertices.add(3 * n); me.vertices.foreach_set('co', D[:, :3].astype(np.float32).ravel()); me.loops.add(3 * n); me.loops.foreach_set('vertex_index', np.arange(3 * n, dtype=np.int32))
        me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, 3 * n, 3, dtype=np.int32)); uzyte = sorted(set(k.tolist()))
        for m in uzyte: me.materials.append(materialy(_NAZWY[m]))
        me.polygons.foreach_set('material_index', np.searchsorted(uzyte, k).astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(n, bool)); me.update(calc_edges=True); me.normals_split_custom_set([tuple(v) for v in N])
        return bpy.data.objects.new(nazwa, me)


if __name__ == '__main__':
    for r in KRZEWY: print('%-12s' % r, ' | '.join('gestosc %.2f: %d / %d' % (g, *(Zielen(lod).krzew(0, 0, 0, r, gestosc=g).trojkaty() for lod in (0, 1))) for g in (1, .35, .15)))
    for r in _ZI.KORONY: print('drzewko %-9s 4,5 m' % r, *(Zielen(lod).drzewko(0, 0, 0, 4.5, r).trojkaty() for lod in (0, 1)))
