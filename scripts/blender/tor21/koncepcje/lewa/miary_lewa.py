# MIARY LEWEJ STRONY DLA CZĘŚCI TORU (czysty Python z numpy, bez bpy): profile zjazdów, przekroje i miejsca z umowy
# docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md. Wzory są lustrem `src/game/ringStocznia/lewa21.js`; zgodność liczb pilnuje tests/tor21Lewa.test.mjs
# (eksport zapisuje je w `tor21.json`, pole `lewa.miary`).
# Osie: x po ringu w stronę lotu, y bok (kosmos dodatni), z od płaszczyzny gry; h — wysokość prostopadle do szyny, od jej osi.
import numpy as np

POKLAD, KROK, POL = -842.0, 1892.0, 946.0
SZYNA, KOLEJKA, Z_KOLEJKI, Z_TORU = 2900.0, 4700.0, -410.0, -3600.0
DL_CWIERCI = KROK / 4                                # odcinek szyny 473 m

G = lambda t: np.where(t <= 0, 0.0, np.where(t >= 1, t - .5, t ** 3 - t ** 4 / 2))
dG = lambda t: np.where(t <= 0, 0.0, np.where(t >= 1, 1.0, t * t * (3 - 2 * t)))


class Profil:
    """Zjazd z pokładu do toru głównego; x liczone od szczytu."""
    def __init__(self, nazwa, z0, m, L1, L2, wykop):
        self.nazwa, self.z0, self.m, self.L1, self.L2, self.wykop = nazwa, float(z0), m, float(L1), float(L2), wykop
        self.b = (z0 - Z_TORU) / m + (L1 - L2) / 2; self.dl = self.b + L2

    def z(self, x): x = np.asarray(x, float); return self.z0 - self.m * (self.L1 * G(x / self.L1) - self.L2 * G((x - self.b) / self.L2))
    def dz(self, x): x = np.asarray(x, float); return -self.m * (dG(x / self.L1) - dG((x - self.b) / self.L2))
    def kat(self, x): return np.arctan(self.dz(x))

    def punkt(self, x, h):
        """Punkt o wysokości `h` nad osią w miejscu `x` szyny → (x, z) bezwzględnie, liczone od szczytu."""
        a = self.kat(x); return np.asarray(x, float) - h * np.sin(a), self.z(x) + h * np.cos(a)

    def x_dla(self, x_swiata, h):
        """Miejsce szyny, nad którym punkt o wysokości `h` ma podane x (pionowa płaszczyzna, np. lico portalu)."""
        a, b = np.full(np.shape(x_swiata), np.min(x_swiata) - 2500.0), np.full(np.shape(x_swiata), np.max(x_swiata) + 2500.0)
        for _ in range(60):
            s = (a + b) / 2; za = self.punkt(s, h)[0] < x_swiata; a, b = np.where(za, s, a), np.where(za, b, s)
        return (a + b) / 2


STROMY = Profil('stromy', 0, .64, 2600, 8640, (420, 3635))
DLUGI = Profil('dlugi', 0, .40, 4800, 8400, (745, 6235))
KOLEJKI = Profil('kolejki', Z_KOLEJKI, .85, 1700, 7650, (245, 1610))
PROFILE = {p.nazwa: p for p in (STROMY, DLUGI, KOLEJKI)}
DL_PORTALU = 240.0
SPOD_POKLADU, SPOD_TUNELU = 840.0, 690.0             # spód wielkiej klingi pod osią: na pokładzie i w tunelu
# od szczytu: tu kończą się klingi ze spodem 840 (najwcześniej na którymkolwiek odcinku), dalej leżą `szyny-rampa` ze spodem 690
KONIEC_WYSOKICH = {'stromy': 2535.0, 'dlugi': 1945.0}

if __name__ == '__main__':
    for p in PROFILE.values():
        l = p.wykop[1]; print(p.nazwa, 'b', round(p.b, 1), 'dl', round(p.dl, 1), 'lico z', round(float(p.z(l))), 'kat', round(float(np.degrees(p.kat(l))), 2))
        for h in (-690, 0, 547, 575, 745, 780): print('   początek rury, h', h, [round(float(v)) for v in p.punkt(l + DL_PORTALU, h)], 'w licu: x szyny', round(float(p.x_dla(l, h))), 'z', round(float(p.punkt(p.x_dla(l, h), h)[1])))
        if p.nazwa != 'kolejki': print('   oko 490 w licu z', round(float(p.punkt(p.x_dla(l, 490), 490)[1])))
