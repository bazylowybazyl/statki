# TORY DWORCA MIEJSKIEGO: oś istniejącego ekspresu i dwa tory kolejki alejowej z łukami do hali. Układ jak w `siatka.py`: x wzdłuż linii,
# g w głąb (aleja po stronie ujemnej), z = 0 na główce szyny. Tu są też wymiary wspólne obu stylów i zapis do `miejski.json`.
# Domy zaczynają się przy |x| > 300 zaraz za aleją (g > −70), więc łuk schodzi z alei dopiero nad działką: od |x| ≈ 400 do ≈ 178.
import json
import numpy as np
from siatka import _norm

GRUNT, POSADZKA_Z = -33.0, -32.5            # aleja i posadzka holu
ZP, ZE = 1.0, 2.1                           # peron kolejki i peron ekspresu (jak w zwykłym przystanku ekspresu)
ALEJA, HALA_G = -97.0, -47.0                # oś pary torów nad aleją i w hali
ROZSTAW, POMOST = 5.4, 13.0
PROMIEN, PRZEJSCIE = 256.0, 14.0            # promień osi pary i długość krzywej przejściowej
KR_K, KR_E = 2.25, 6.35                     # odległość krawędzi peronu od osi toru: kolejka, ekspres
XH = 168.0                                  # pół długości hal
KONIEC_LUKU = 473.0                         # odtąd stoją moduły wiaduktu (2 × 236,5)
_E = np.array([(-313, 5.8), (-255, 5.1), (-198, 4.2), (-141, 3.0), (-85, 1.8), (-28, .4), (28, -1.0), (84, -2.4), (140, -3.8), (196, -5.0), (251, -6.1), (306, -7.0)])
_W = np.polyfit(_E[:, 0] / 300, _E[:, 1], 5)


def ekspres(x): return np.polyval(_W, np.asarray(x, float) / 300)


def _luk():
    """Oś pary torów dla x > 0: prosta w hali, dwa łuki z krzywymi przejściowymi, prosta nad aleją. → (s, x, g)."""
    d = HALA_G - ALEJA; ds = .25; P, R = PRZEJSCIE, PROMIEN

    def tor(h):
        k = [(0, 0), (P, 1), (P + h, 1), (3 * P + h, -1), (3 * P + 2 * h, -1), (4 * P + 2 * h, 0)]; s = np.arange(0, k[-1][0] + ds / 2, ds); t = np.cumsum(np.interp(s, *zip(*k)) / R) * ds; return s, np.cumsum(np.cos(t)) * ds, -np.cumsum(np.sin(t)) * ds
    a, b = 1.0, 300.0
    for _ in range(50):
        m = (a + b) / 2
        if -tor(m)[2][-1] < d: a = m
        else: b = m
    s, x, g = tor(a); g = HALA_G + g; c = np.gradient(x) / np.hypot(np.gradient(x), np.gradient(g))
    i = np.argmax(g + POMOST / 2 / c <= -70.4); return x + 300 - x[i], g          # brzeg pomostu mija granicę działki dokładnie na jej rogu


LX, LG = _luk()


def os_pary(x):
    """g osi pary torów dla dowolnego x."""
    return np.interp(np.abs(np.asarray(x, float)), np.concatenate([[0, LX[0] - 1e-3], LX, [9e3]]), np.concatenate([[HALA_G, HALA_G], LG, [ALEJA]]))


def os_punkty(x0, x1, co=8.0):
    """Punkty osi pary (n, 2) i normalne ku +g; gęściej na łukach."""
    q = [x0, x1] + [s * v for s in (-1, 1) for v in np.linspace(LX[0], LX[-1], int(np.ceil((LX[-1] - LX[0]) / (co * .9))) + 1)] + list(np.arange(np.ceil(x0 / 11.8) * 11.8, x1, 11.8))
    x = np.unique(np.round([v for v in q if x0 <= v <= x1], 3)); x = x[np.concatenate([[True], np.diff(x) > .8])]; x[-1] = x1; e = .5; t = _norm(np.column_stack([np.full(len(x), 2 * e), os_pary(x + e) - os_pary(x - e)])); return np.column_stack([x, os_pary(x)]), np.column_stack([-t[:, 1], t[:, 0]])


def tory(co=8.0):
    """Łamane osi obu torów kolejki [(x, g, z)…]: tor 0 bliżej alei, tor 1 bliżej ekspresu."""
    P, N = os_punkty(-1500.0, 1500.0, co); return [np.column_stack([P + N * d, np.zeros(len(P))]) for d in (-ROZSTAW / 2, ROZSTAW / 2)]


def wzdluz(b, P, N, prof, m, zamkniety=False, gladko=False, dz=0.0):
    """Przekrój [(d, z)…] ciągnięty po osi P z normalnymi N, podniesiony o dz (liczba albo tablica na punkt); zwrot jak w `Bufor.profil` (otwarty: lico po prawej, patrząc w +x)."""
    q = np.asarray(prof, float); ms = np.asarray(m if np.ndim(m) else [m] * (len(q) if zamkniety else len(q) - 1), int)
    if zamkniety and np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) > 0: q = q[::-1]; ms = np.roll(ms[::-1], -1)
    S = np.stack([np.column_stack([P + N * d, np.zeros(len(P)) + z + dz]) for d, z in q], 1); b.siec(S, ms[None].repeat(len(P) - 1, 0), gladko, zwin_v=zamkniety)


def promien(p):
    a, b, c = p[:-2, :2], p[1:-1, :2], p[2:, :2]; A = np.abs(np.cross(np.pad(b - a, ((0, 0), (0, 1))), np.pad(c - a, ((0, 0), (0, 1))))[:, 2]); return np.min(np.linalg.norm(b - a, axis=1) * np.linalg.norm(c - b, axis=1) * np.linalg.norm(c - a, axis=1) / np.maximum(2 * A, 1e-9))


if __name__ == '__main__':
    print('ekspres: błąd', np.abs(ekspres(_E[:, 0]) - _E[:, 1]).max()); print('łuk x', LX[0], LX[-1])
    for t in tory(): d = np.diff(t, axis=0); q = np.linalg.norm(d, axis=1); k = np.degrees(np.arctan2(d[:, 1], d[:, 0])); print(len(t), 'odcinek', q.min(), q.max(), 'załamanie [st]', np.abs(np.diff(k)).max(), 'kurs', np.abs(k).max(), 'promień', promien(t))
    for x in (0, 168, 189, 210, 250, 280, 300, 340, 384, 443): print(x, round(float(os_pary(x)), 2))
