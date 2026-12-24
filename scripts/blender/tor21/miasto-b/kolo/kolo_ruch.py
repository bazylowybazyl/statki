# MIASTO B · część „Koło”: miejsca części ruchomych w chwili t, do obrazów i do rozstawienia (t = 0). W grze to samo liczy src/game/miastoB/park.js
# z danych park-tory.json (dane_ruchu.py). Wiersz ruchu: 9 liczb macierzy (kolumny: osie X, Y, Z modelu w planie) i położenie x, g, h.
from kolo_narzedzia import *
import uklad as U
import park as K
from kolo_tory import SKLADY


def _uklad(P, T, U_):
    X = T / np.linalg.norm(T); Y = np.cross(U_, X); Y /= np.linalg.norm(Y); Z = np.cross(X, Y); return np.concatenate([np.stack([X, Y, Z], 1).ravel(), P])


def _obrot(x, g, h, a): return np.concatenate([obrot_z(a).ravel(), (x, g, h)])


def _tor_harpuna(q):
    M = K.harpun(); j = np.clip(q / M['s'][-1] * (len(M['s']) - 1), 0, len(M['s']) - 1.001); i = int(j); f = j - i; return tuple(M[k][i] * (1 - f) + M[k][i + 1] * f for k in ('P', 'T', 'U'))


def _czas_bystrza(): B = K.bystrze(); return np.concatenate([[0], np.cumsum(np.diff(B['s']) / np.maximum(B['v'][1:], 2))])


def w_chwili(id, t):
    """(m, 12) albo None, gdy część stoi."""
    k, _, q = id.partition('_')
    if q in ('dziob', 'wagon') and k in SKLADY:
        D = SKLADY[k]; W = []
        for i in range(D['ile']):
            if k == 'harpun': M = K.harpun(); s = float(np.interp((t + 5.4) % M['t'][-1], M['t'], M['droga'])); r = _tor_harpuna
            else: T = K.sztorm() if k == 'sztorm' else K.ryba(); u = (t + i * T.czas / D['ile']) % T.czas; s = float(np.interp(u, np.append(T.t, T.czas), np.append(T.s, T.L))); r = lambda s, T=T: tuple(np.asarray(K.ramka_toru(T, s))[[0, 1, 3]])
            C = s + (np.arange(D['wag']) - (D['wag'] - 1) / 2)[::-1] * (D['dl'] + D['przerwa']) * D['k']; W += [_uklad(*r(c)) for c in (C[:1] if q == 'dziob' else C[1:])]
        return np.array(W)
    if id == 'lodz_bystrza':
        B = K.bystrze(); tt = _czas_bystrza(); W = []
        for i in range(14):
            j = float(np.interp((t + i * tt[-1] / 14) % tt[-1], tt, np.arange(len(tt)))); a = min(int(j), len(tt) - 2); f = j - a; T = B['T'][a] * (1 - f) + B['T'][a + 1] * f; R = np.array([-T[1], T[0], 0]); U_ = np.cross(T, R); W.append(_uklad(B['P'][a] * (1 - f) + B['P'][a + 1] * f, T, U_ * np.sign(U_[2])))
        return np.array(W)
    if id == 'liliowiec_pierscien': L = K.LILIOWIEC; return np.array([_obrot(L['x'], L['g'], float(K.liliowiec_h(t + 40)), 0.0)])
    if id == 'ukwial_korona': Q = K.UKWIAL; return np.array([_obrot(Q['x'], Q['g'], Q['h'], Q['omega'] * t)])
    if id == 'talerz_muszle': return np.array([np.concatenate([(obrot_z(t * .25 * (-1) ** j) * (r / 46.0)).ravel(), (x, g, U.PARK['h'])]) for j, (x, g, r) in enumerate(K.PERLY)])
    if id == 'kolyska_lupina': Q = K.KOLYSKA; a = float(K.kolyska_kat(t)[0]); k = math.radians(Q['kurs']); d = np.array([math.cos(k), math.sin(k), 0]); z = np.array([0, 0, 1.]); return np.array([_uklad(np.array([Q['x'], Q['g'], Q['os']]), d * math.cos(a) + z * math.sin(a), z * math.cos(a) - d * math.sin(a))])
    return None


def miejsca(id, t=0.0):
    """To samo jako wiersze rozstawienia: x, g, h, obrót, skala, nr, skala Y, skala Z, pochylenie, przechył (najpierw przechył, potem pochylenie, na końcu obrót)."""
    W = []
    for i, w in enumerate(w_chwili(id, t)): M = w[:9].reshape(3, 3); s = float(np.linalg.norm(M[:, 0])); M = M / s; W.append((*w[9:], math.degrees(math.atan2(M[1, 0], M[0, 0])), s, i, 1, 1, math.degrees(math.asin(np.clip(M[2, 0], -1, 1))), math.degrees(math.atan2(M[2, 1], M[2, 2]))))
    return W
