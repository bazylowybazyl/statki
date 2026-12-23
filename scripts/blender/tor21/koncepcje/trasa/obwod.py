# OBWÓD: droga poza osią ringu. Czysty Python z numpy, bez bpy; lustro `src/game/tor21/obwod21.js` (te same liczby i ten sam rachunek).
#
# Pas główny rozwidla się na Akwedukcie: prosto jest miasto B, a szyna obwodu wznosi się, przechodzi NAD pasami od planety i skręca
# w prawo o ok. 230°. Kładzie się przy tym na prawą burtę: siła odśrodkowa dociska okręt do platformy, planeta stoi nad głową. Potem
# łagodny łuk w lewo wynosi ją z powrotem na ring, od strony planety i na tym samym poziomie, na wielki pas powrotny (Y_POWROTU).
#
# ZWROTNICA. Dwie platformy nie zmieszczą się jedna nad drugą, dopóki szyny nie rozejdą się w bok o 1000 m, a rozchodzą się na ok. 38 km.
# Dlatego początek obwodu to giętka iglica: podniesiona prowadzi na obwód, opuszczona (`a` = 0) chowa się cała w szynie głównej i
# droga prosto do miasta jest wolna. Tak przestawiają się zwrotnice prawdziwych kolei jednoszynowych.
#
# Płaszczyzna ringu: środek ringu w (0, 0), droga po ringu to kąt `al` od osi +Y w prawo, więc punkt osi ringu = R · (sin al, cos al),
# a kierunek lotu = (cos psi, −sin psi) z psi = al. Skręt w prawo zwiększa psi. Wysokość `h` liczy się od osi pasów (Z = −3600).
import math
import numpy as np

Y_POWROTU = -3550.0                                  # oś wielkiego pasa z naprzeciwka
Y_MALY, Y_DOLNY, Z_DOLNY = -2200.0, -5150.0, -1450.0 # nowe małe pasy: z naprzeciwka obok dzisiejszego i dolny, podwieszony pod czubkami, z lotem
PRZESLO_ROZJAZDU = 800                               # początek szyny obwodu [przęsła]
# Krzywizna: narastanie w prawo, łuk, przejście w lewo, łuk w lewo, wyjście na pas powrotny [m]. Długości łuków wylicza `rozwiaz`.
R_PRAWO, R_LEWO = 90000.0, 260000.0
WEJSCIE, PRZEJSCIE, WYJSCIE = 62000.0, 120000.0, 70000.0
PRZECHYL, PRZECHYL_LEWO = 90.0, -32.0                # [°] dodatni = na prawą burtę
KROK_CALKI = 250.0


def gladko(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def lagodnie(t): t = np.clip(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10)
def lagodnie1(t): t = np.clip(t, 0, 1); return 30 * t * t * (1 - t) ** 2


def suma(p, u, pochodna=False):
    """Suma przejść [(wartość, początek, długość), …] albo jej pochodna po drodze."""
    return sum(w * (lagodnie1 if pochodna else lagodnie)((np.asarray(u, float) - od) / dl) / (dl if pochodna else 1) for w, od, dl in p)


class Obwod:
    """Tablica drogi co KROK_CALKI: u, x, y (płaszczyzna ringu, środek w zerze), h, psi, kat (pochylenie), roll [rad]."""

    def __init__(s, R, s0, k1=1 / R_PRAWO, k2=1 / R_LEWO):
        s.R, s.s0, s.k1, s.k2 = R, s0, k1, k2; s.L1, s.L2 = s._rozwiaz(); s._tablica()

    def _krzywizna(s, u, L1, L2):
        a, b, c = WEJSCIE, WEJSCIE + L1, WEJSCIE + L1 + PRZEJSCIE; d = c + L2; k0, k9 = 1 / s.R, -1 / (s.R + Y_POWROTU)
        return k0 + (s.k1 - k0) * gladko(u / a) + (-s.k2 - s.k1) * gladko((u - b) / PRZEJSCIE) + (k9 + s.k2) * gladko((u - d) / WYJSCIE)

    def _bieg(s, L1, L2):
        """Całka po drodze: na odcinku kierunek ze środka (Simpson dla kąta), dokładność lepsza niż 1 cm."""
        dl = WEJSCIE + L1 + PRZEJSCIE + L2 + WYJSCIE; n = math.ceil(dl / KROK_CALKI); du = dl / n; u = np.arange(n + 1) * du; al = s.s0 / s.R
        k = s._krzywizna(np.arange(2 * n + 1) * du / 2, L1, L2); psi = np.empty(2 * n + 1); psi[0] = al
        # kąt w węzłach i w połowach: Simpson na pół kroku z wartością krzywizny w ćwiartkach liczoną wprost
        kq = s._krzywizna((np.arange(2 * n) + .5) * du / 2, L1, L2); psi[1:] = al + np.cumsum((k[:-1] + 4 * kq + k[1:]) * du / 12)
        ck = np.sqrt(1 - suma(wysokosci(dl), np.arange(2 * n + 1) * du / 2, True) ** 2); c, t = np.cos(psi) * ck, np.sin(psi) * ck; calka = lambda f: np.concatenate([[0], np.cumsum((f[:-2:2] + 4 * f[1:-1:2] + f[2::2]) * du / 6)])
        return u, s.R * math.sin(al) + calka(c), s.R * math.cos(al) - calka(t), psi[::2]

    def _blad(s, L1, L2):
        _, x, y, psi = s._bieg(L1, L2); al = math.atan2(x[-1], y[-1]); d = (psi[-1] - al - math.pi + math.pi) % (2 * math.pi) - math.pi
        return np.array([math.hypot(x[-1], y[-1]) - s.R - Y_POWROTU, d * 1e5])

    def _rozwiaz(s):
        """Newton: łuk kończy się na pasie powrotnym i wzdłuż niego."""
        L = np.array([s.R * 0 + 3.4 / s.k1, .75 / s.k2])
        for _ in range(40):
            e = s._blad(*L)
            if np.abs(e).max() < 1e-4: return L
            J = np.stack([(s._blad(*(L + d)) - s._blad(*(L - d))) / 20 for d in (np.array([10.0, 0]), np.array([0, 10.0]))], 1); q = np.linalg.solve(J, -e); L = L + q * min(1, 6e4 / np.abs(q).max())
        raise ValueError('obwód: łuki się nie domykają')

    def _tablica(s):
        s.u, s.x, s.y, s.psi = s._bieg(s.L1, s.L2); s.dl = float(s.u[-1]); s.al = np.unwrap(np.arctan2(s.x, s.y)); s.bok = np.hypot(s.x, s.y) - s.R
        s.h = wysokosc(s.u, s.dl); s.kat = np.arcsin(suma(wysokosci(s.dl), s.u, True)); s.roll = np.radians(przechyl(s.u, s.L1, s.L2, s.dl)); s.s1 = float(s.al[-1] * s.R)

    def poza(s, u):
        """(x, y, h, psi, kat, roll) na drodze `u` od rozjazdu."""
        return tuple(float(np.interp(u, s.u, q)) for q in (s.x, s.y, s.h, s.psi, s.kat, s.roll))


NAD, POD = 2150.0, -6000.0                           # przejście nad pasami od planety na wjeździe; w łuku niżej, żeby na powrocie widać było ring od spodu [m nad osią]
def wysokosci(dl): return ((NAD, 1500, 33000), (POD - NAD, 62000, 250000), (-POD, dl - 330000, 252000))
def wysokosc(u, dl):
    """Wysokość nad osią pasów: nad wszystkimi pasami (droga 30–58 km), niżej w łuku, na poziomie pasa powrotnego, zanim szyny się zejdą."""
    return suma(wysokosci(dl), u)


def przechyl(u, L1, L2, dl):
    """Przechył [°]: 90 na prawą burtę przez cały łuk w prawo, lekko w lewo na wyjściu, zero na pasie powrotnym."""
    return suma(((PRZECHYL, 4000, 104000), (PRZECHYL_LEWO - PRZECHYL, WEJSCIE + L1 - 20000, 150000), (-PRZECHYL_LEWO, dl - 96000, 90000)), u)


if __name__ == '__main__':
    import sys
    sys.stdout.reconfigure(encoding='utf-8'); K = 1891.958
    for R, K in ((6025000.0, 37856191.47575701 / 20009), (6721000.0, 1891.993)):
        q = Obwod(R, PRZESLO_ROZJAZDU * K); i = np.argmin(q.bok); v = 36000.0
        print(f'R {R / 1000:.0f} km: łuki {q.L1 / 1000:.1f} i {q.L2 / 1000:.1f} km, razem {q.dl / 1000:.1f} km, w prawo {math.degrees(q.psi.max() - q.psi[0]):.0f}°, najniżej {q.bok[i] / 1000:.1f} km, przęsła {q.al.min() * R / K:.0f}–{q.al.max() * R / K:.0f}, koniec {q.s1 / K:.1f}')
        for b in (-1000, -1250, -2500, -4550, -5450):
            j = np.argmax(q.bok < b); m = len(q.bok) - 1 - np.argmax(q.bok[::-1] < b); print(f'  bok {b}: u {q.u[j] / 1000:.1f} h {q.h[j]:.0f} przechył {math.degrees(q.roll[j]):.0f}°   powrót {(q.dl - q.u[m]) / 1000:.1f} km przed końcem, h {q.h[m]:.0f}, przechył {math.degrees(q.roll[m]):.0f}°')
        print(f'  obrót najszybciej {np.degrees(np.abs(np.gradient(q.roll, q.u)).max()) * v:.0f}°/s, skręt {np.degrees(np.abs(np.gradient(q.psi, q.u)).max()) * v:.0f}°/s przy 36 km/s, pochylenie do {np.degrees(np.abs(q.kat)).max():.1f}°, czas {q.dl / v:.1f} s')
