# MIARY STOCZNI WOJSKOWEJ. Kilometry, osie ringu: x wzdłuż obwodu od `S0` (ku portowi R01 dodatnie, z ruchem w kanale), b od osi kanału ku kosmosowi, z w górę. Te same liczby ma w metrach `src/game/ringSzeroki/stocznia.js`.
# Poziom gry to z = 0. Istniejący port: kanał b = ±1,54 (3080 m), dno −2,70, pokład −0,842, lico od kosmosu b = 11,8 (port.py w `ring_tn`).
import numpy as np

S0 = -904.588                                             # początek osi x stoczni na obwodzie: 4,3 km przed środkiem miasta wojskowego, tak że droga z bramy (x + b = 9,7) mija bramę G i celuje w wylot alei
SLONCE = (-.71244, .70174, 0.0)                            # kierunek ku Słońcu przy stoczni, z układu gry w skali orbit ×600 (`slonceStoczni` w `scripts/stocznia-w-gry/model.mjs`)
KANAL, DNO_KANALU, WIERZCH_PORTU, LICO = 1.54, -2.70, -.842, 11.8

# ── Okręty z gry: (długość, szerokość, wysokość) zmierzone na siatkach w km ──
OKRETY = {'velox': (.1665, .0506, .0426), 'niszczyciel': (.3248, .1338, .0810), 'pancernik': (.7105, .3116, .2402), 'aquila': (1.7547, .6982, .3957), 'augusta': (5.3445, 2.2926, 1.3074)}

# ── Pirs patrolowy ──
PIRS_X0, WYLOT = -7.75, -6.0                              # tył pirsu i płaszczyzna wylotów
SKOK_GNIAZD, ILE_GNIAZD, B_GRACZA = .46, 5, 6.20          # N1 = gniazdo gracza, na osi złotej linii
B_GNIAZD = [B_GRACZA - i * SKOK_GNIAZD for i in range(ILE_GNIAZD)]
GN_SZER, GN_DL, GN_DNO, GN_SCIANA = .30, .52, -.095, .115 # światło gniazda, długość, posadzka, wierzch ścian
X_GRACZA = WYLOT - .175                                   # środek Veloxa

# ── Basen ──
BASEN_X, BASEN_B = (-6.0, 6.1), (4.30, 10.50)              # basen to otwór w pokładzie lewej strony (b do 10,6): lico ringu za nim zostaje całe
DNO, GROBLA = -1.50, -.56                                 # posadzka basenu i wierzch grobli ze złotą linią
POCH_X, POCH_B, POCH_Z = (-4.80, 1.25), (6.72, 10.36), -.66
AUGUSTA = dict(x=-1.67, b=7.95, z=0.0, kurs=np.pi)        # dziobem ku gniazdom
AQUILA = dict(x=-2.72, b=4.97, z=0.0, kurs=0.0)
PANCERNIK = dict(x=.10, b=3.98, z=0.0, kurs=0.0)

# ── Szpony z torami suwnic nad pochylnią ──
SZPONY = [-4.60 + 1.2 * i for i in range(5)]
SZPON = np.array([(11.30, -1.45), (11.92, -.55), (12.00, .45), (11.40, 1.35), (10.15, 1.92), (8.70, 2.06), (7.40, 1.80), (6.55, 1.22)])
TORY_SUWNIC, TOR_Z = (7.45, 9.05), 1.46

# ── Grzbiet między basenem a kanałem ──
GRZBIET_B, GRZBIET_X = (1.95, 4.30), (-9.6, 7.04)          # wschodni koniec to skos przesmyku; za bramą zaczyna się pokład stacji

# ── Droga wyjścia ──
def _luk(p0, p1, p2, R, n=40):
    """Zaokrąglenie naroża łamanej promieniem R → punkty łuku."""
    p0, p1, p2 = (np.asarray(p, float) for p in (p0, p1, p2)); u, v = (p0 - p1) / np.linalg.norm(p0 - p1), (p2 - p1) / np.linalg.norm(p2 - p1); kat = np.arccos(np.clip(u @ v, -1, 1)); d = R / np.tan(kat / 2); a, c = p1 + u * d, p1 + v * d; sr = p1 + (u + v) / np.linalg.norm(u + v) * R / np.sin(kat / 2)
    f0, f1 = np.arctan2(*(a - sr)[::-1]), np.arctan2(*(c - sr)[::-1]); df = (f1 - f0 + np.pi) % (2 * np.pi) - np.pi; f = f0 + df * np.linspace(0, 1, n); return sr + R * np.stack([np.cos(f), np.sin(f)], -1)


R_ZAKRETU = 4.0
ZALOM1, ZALOM2 = (3.5, B_GRACZA), (3.5 + B_GRACZA, 0.0)
def droga():
    """Oś drogi gracza (x, b): gniazdo, basen, brama, a dalej prosto w poprzek kanału w wylot alei miasta."""
    return np.vstack([[(X_GRACZA, B_GRACZA)], _luk((-6, B_GRACZA), ZALOM1, ZALOM2, R_ZAKRETU), [ZALOM2, (ZALOM2[0] + 6.6, -6.6)]])


def droga_kapitalna():
    """Oś drogi Aquili (x, b) po odsunięciu się bokiem o 280 m od nabrzeża: środkiem basenu do wielkiej bramy i w kosmos."""
    from bryly import krzywa
    return krzywa(np.array([(AQUILA['x'], AQUILA['b'] + .28), (-1.2, 5.42), (.5, 5.72), (1.9, 6.45), (3.05, 7.8), (3.65, 9.7), (WIELKA_X, 11.6), (WIELKA_X, 14.5)]), 90)


BRAMA = np.array([5.80, 3.90]); BRAMA_KAT = -np.pi / 4    # środek i kierunek lotu przez bramę do kanału
BRAMA_SW, BRAMA_WYS, PRZESMYK = .86, .56, 1.00            # światło bramy (szerokość, wysokość) i szerokość przesmyku między ścianami
WIELKA_X, WIELKA_SW, WIELKA_WYS = 3.80, 2.90, 1.90        # brama wielka ku kosmosowi: środek, światło
BATERIE = (-12.9, -6.55, 8.1)                              # wieże obrony na krawędzi od kosmosu: kula u góry i taka sama u dołu; środkowa stoi tam, gdzie jej cień mija Aquilę i Augustę
MASZTY = ((-8.5, 8.5), (-10.4, 8.5), (-12.0, 8.5), (-8.6, 6.3), (7.0, 10.2), (7.1, 7.9), (9.3, 7.9))
KRES_X = (-13.0, 9.6)                                     # odcinek stoczni: na zachód stoją zwykłe doki portu, na wschód brama G
PRZYSTAN = (8.35, 3.35)                                  # środek przystani załogi na pokładzie za bramą


PLAN = (-15.0, 23.0, 13.35)                               # zakres planu z góry: x od, x do, górna krawędź b


def przeswity():
    """Zapasy przelotu [m]: (gdzie, okręt, wolne w bok z każdej strony, wolne w pionie)."""
    wy = []; q = lambda gdzie, o, s, w: wy.append((gdzie, o, round((s - OKRETY[o][1]) * 500), None if w is None else round((w - OKRETY[o][2]) * 500)))
    q('gniazdo', 'velox', GN_SZER, None); q('gniazdo', 'niszczyciel', GN_SZER, None); q('brama do kanału', 'niszczyciel', BRAMA_SW, BRAMA_WYS); q('brama do kanału', 'pancernik', BRAMA_SW, BRAMA_WYS); q('przesmyk', 'niszczyciel', PRZESMYK, None)
    wolne = (AUGUSTA['b'] - OKRETY['augusta'][1] / 2) - (AQUILA['b'] + OKRETY['aquila'][1] / 2); q('basen między Aquilą a Augustą', 'niszczyciel', wolne, None); q('basen między Aquilą a Augustą', 'aquila', wolne, None)
    q('brama wielka', 'aquila', WIELKA_SW, WIELKA_WYS); q('brama wielka', 'augusta', WIELKA_SW, WIELKA_WYS); q('kanał', 'niszczyciel', 2 * KANAL, None); return wy


if __name__ == '__main__':
    for w in przeswity(): print('{:32s} {:12s} bok {:5d} m  pion {} m'.format(*w))
    d = droga(); print('długość drogi do stacji', round(float(np.linalg.norm(np.diff(d, axis=0), axis=1).sum()), 1), 'km')
