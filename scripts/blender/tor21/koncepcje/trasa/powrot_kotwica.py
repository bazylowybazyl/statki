# PASY OD PLANETY · KOTWICE (przęsła 239, 397, 509, 746): tu kończy się albo zaczyna cięciwa po czubkach wręg „Struny”. Przęsło jest wachlarzem
# Struny z węzłem w czubku; cięciwa dochodzi do niego tylko od strony Struny, a po drugiej stronie jej naciąg przejmują trzy odciągi, które
# schodzą do bębnów na ramieniu pod wielką szyną (pod skrajnią, od planety). Przy Akwedukcie (746) kotwica niesie też połowę jego łęku w styku.
import numpy as np
import warsztat as w
import siatki as R
import powrot as P
import powrot_narz as N
from siatki import K, V3
from barwy import *


def _kotwica(nazwa, akwedukt=False):
    """Kotwica ze Struną po stronie +X (koniec przęsła). Odbicie w X daje drugą."""
    def buduj(odbij):
        R.z_warsztatu(); n0 = len(R.B.v)
        C, ci, gr, U, Nn = P.wrega(32, P.T_ROZ + .012); N.detal(C, ci, gr, U, Nn, .11, .93, 7, grupy=(.13, .46, .70), pieter=4, winda=False); C1, odch, ic = P.ucho(); P.stacja(C1, odch, ic); P.stopy(C); P.hak(C)
        cz = P.CZUBEK; X = np.linspace(cz[0], 946, 15); y, z = P.os_cieciwy(X)                     # cięciwa tylko ku Strunie
        for dy, dz, r, m in P.LINY: N.lina(X, y + dy, z + dz, r, m)
        xa = cz[0] - 300.0; ya, za = P.Y_DUZY - 1140.0, -716.0; zb, nn = P.spod('duzy', P.Y_DUZY - 420.0)            # ramię z bębnami: od ostrza wielkiej klingi ku planecie
        N.listwa([V3(xa, P.Y_DUZY - 420, zb + 8), V3(xa, P.Y_DUZY - 800, za - 30), V3(xa, ya - 40, za)], (150, 120, 190), (50, 40, 46), RAMIE, MOS, n=10); N.kolnierz(xa, P.Y_DUZY - 420, zb, nn, 200, 90)
        for k, dx in enumerate((-64, 0, 64)):
            d = V3(xa + dx, ya, za + 26); g = V3(cz[0] - 30 + dx * .3, cz[1] + 4, cz[2] - 14)
            R.toczenie(d - V3(0, 0, 30), (0, 0, 1), [(0, 0, GRA), (0, 26, GRA), (8, 26, MOS), (12, 20, GRA), (40, 20, PORC), (44, 26, MOS), (50, 26, GRA), (50, 0, GRA)], GRA, 12)
            R.rura([d, g], 5.0, SAT if k != 1 else NITKA, 6, (False, False)); N.kotew(d, g - d, 5.5)
        for dx in (-110, 110): N.kula_swiatla(V3(xa + dx, ya, za + 30), 6)
        if odbij:
            for i in range(n0, len(R.B.v)):
                R.B.v[i] = R.B.v[i] * (-1, 1, 1); f = R.B.f[i]; tr = f[:, 3] < 0; R.B.f[i] = np.where(tr[:, None], f[:, [2, 1, 0, 3]], f[:, ::-1])
                R.B.c[i] = np.where(tr[:, None, None], R.B.c[i][:, [2, 1, 0, 3]], R.B.c[i][:, ::-1]); q = R.B.n[i] * (-1, 1, 1); R.B.n[i] = np.where(tr[:, None, None], q[:, [2, 1, 0, 3]], q[:, ::-1])
        if akwedukt: import powrot_akwedukt as A; A.polowa(1)
        return R.czesc('Powrót · kotwica ' + nazwa, 'wyroznione', graniczna=True)
    return buduj


K_ = _kotwica('przed Struną'); K2 = _kotwica('za Struną'); K3 = _kotwica('przed Akweduktem', True)
PRZESLA = {239: 'kot_k', 509: 'kot_k', 397: 'kot_p', 746: 'kot_aw'}
def odmiana(n): return PRZESLA[n]
ODMIANY = {'kot_k': lambda: K_(False), 'kot_p': lambda: K2(True), 'kot_aw': lambda: K3(True)}
