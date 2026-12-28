# OTOCZENIE MIASTA: port z kanałem na górnej krawędzi, dolna ściana z wieżami poza dokami, klamry i daleka obręcz. Bryły z projektu ringu (`ring_tn`).
import numpy as np
import modele
import bryly as B
from warsztat_m import GRA, MIEJSCE
from scena import Ring
from miara import KLAMRA_S0, ZEBRO, OBWOD, klamry
import brzeg, maszyneria, klamra
from tworzywa import *


def ring(m, kol):
    modele.DANE[0] = GRA / '.tmp/ring-wyglad/blender/dane'; r = Ring(MIEJSCE, m.O, kol); i0, i1 = (int(np.floor((MIEJSCE.s0 + d - KLAMRA_S0) / ZEBRO)) for d in (-420, 420)); przerwa = (MIEJSCE.s0 - 62, MIEJSCE.s0 + 62)      # pięć przęseł: x od −75 do 71 km
    for i in range(i0, i1):
        s, sr = KLAMRA_S0 + i * ZEBRO, KLAMRA_S0 + (i + .5) * ZEBRO; n = i % 20; d = r.det(sr, (70.0, 260.0))
        if przerwa[0] < sr < przerwa[1]: continue                                                 # doki: dolna ściana ma tu przerwę, zostaje płaska grodź
        r.postaw(('brzeg', d, False, None), lambda: brzeg.zbuduj(d, False, None), s); o = maszyneria.odmiana(n); r.postaw(('maszyny', o, d, False), lambda: maszyneria.zbuduj(o, d, False), s); r.kolumna(s, d)
        if not przerwa[0] < sr + ZEBRO < przerwa[1]: continue
        r.kolumna(s + ZEBRO, d)
    X = np.linspace(MIEJSCE.s0 - 75.4, MIEJSCE.s0 + 71.6, 74); b = B.Bufor(); b.siec(np.array([[(x, q, z) for q, z in ((-6.10, -146.0), (-6.11, -146.38), (-2.2, -146.4), (4.0, -146.4))] for x in X]), [PORC, GRAFIT, GRAFIT]); r.dodaj('grodź', b)
    for s in klamry(MIEJSCE.s0, 36)[:-1]: d = r.det(s, (240.0, 900.0)); r.postaw(('klamra', d), lambda: klamra.zbuduj(d), s)
    r.skorupa(KLAMRA_S0 + i1 * ZEBRO, KLAMRA_S0 + i0 * ZEBRO + OBWOD, 900); r.port(140.0)
    # daleki ląd: jedna wstęga do pełnego okrążenia
    from scena_m import siatka
    import tworzywa_m as T
    X = MIEJSCE.s0 + np.r_[np.linspace(1240, OBWOD - 1290, 700)]; P = np.array([MIEJSCE(X, np.full(700, -6.25), np.full(700, z)) for z in (-146.4, -75.0, -4.4)]).transpose(1, 0, 2); i = np.arange(2100).reshape(700, 3); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); me = siatka('daleki ląd', P.reshape(-1, 3), np.vstack([f[:, :3], f[:, [0, 2, 3]]]), [T.lakier('daleki ląd', (.075, .085, .045), .9, 0, (9000, 5000), .5)], uv={'km': np.stack(np.meshgrid(X, (0, 70, 140), indexing='ij'), -1).reshape(-1, 2)}); kol.objects.link(__import__('bpy').data.objects.new('daleki ląd', me))
