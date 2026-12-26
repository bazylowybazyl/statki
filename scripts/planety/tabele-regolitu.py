# -*- coding: utf-8 -*-
"""Położenia przemysłu Merkurego i baz Luny jako tabele liczb dla reguł bez map (`src/data/merkuryPrzemysl.js`, `src/data/lunaBazy.js`).

  .tmp/venv-planety/Scripts/python -I scripts/planety/tabele-regolitu.py [--cialo merkury luna]

To te same miejsca, które rysowały dawne mapy: plan i sieć tras powstają z tych samych ziaren (`merkury.py`, `ksiezyce.py`). Zapisujemy same liczby (długość wsch.,
szerokość, promień), żadnych barw ani masek. Trasy są łamanymi co najwyżej co 45 km, uproszczonymi do 0,9 km. Zakręty wygładzają dopiero reguły.
"""
import argparse, math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402
from wspolne import KATALOG_REPO, kierunek_z_lonlat  # noqa: E402

DANE = os.path.join(KATALOG_REPO, 'src', 'data')
f2 = lambda x: format(round(float(x), 2), 'g')  # noqa: E731


def uprosc(P, R, tol=0.9, najdluzej=45.0):
    """Douglas–Peucker na kuli: odchyłka do `tol` km, odcinek do `najdluzej` km."""
    P = np.asarray(P); zostaje = {0, len(P) - 1}
    def dziel(a, b):
        if b - a < 2: return
        n = np.cross(P[a], P[b]); n /= np.linalg.norm(n) + 1e-12; d = np.abs(P[a + 1:b] @ n) * R; k = int(d.argmax())
        dl = R * math.acos(max(-1, min(1, float(P[a] @ P[b]))))
        if d[k] < tol and dl < najdluzej: return
        k = a + 1 + k if d[k] >= tol else (a + b) // 2
        zostaje.add(k); dziel(a, k); dziel(k, b)
    dziel(0, len(P) - 1)
    return P[sorted(zostaje)]


def trasa(P):
    """Łamana w setnych stopnia: pierwszy punkt wprost, dalej przyrosty. Długość bez przeskoku na 180°."""
    lon, lat = np.unwrap(np.arctan2(P[:, 1], P[:, 0])), np.arcsin(np.clip(P[:, 2], -1, 1))
    q = np.round(np.degrees(np.stack([lon, lat], -1)) * 100).astype(int); d = np.diff(q, axis=0, prepend=0)
    return ' '.join(str(int(x)) for x in d.ravel())


def tablica(nazwa, wiersze, opis, na_rzad=8):
    t = ['[' + ', '.join(f2(x) for x in w) + ']' for w in wiersze]
    return f'/** {opis} */\nexport const {nazwa} = [\n' + ',\n'.join('  ' + ', '.join(t[i:i + na_rzad]) for i in range(0, len(t), na_rzad)) + '\n];\n'


def trasy_js(trasy, opis):
    return f'/** {opis} */\nexport const TRASY = [\n' + ',\n'.join(f"  [{k}, '{trasa(P)}']" for k, P in trasy) + '\n];\n'


def zapisz(plik, naglowek, czesci):
    with open(os.path.join(DANE, plik), 'w', encoding='utf-8', newline='\n') as f: f.write(naglowek + '\n' + '\n'.join(czesci))
    print(plik, round(os.path.getsize(os.path.join(DANE, plik)) / 1e3), 'kB')


def merkury():
    import merkury as m
    rng = np.random.default_rng(m.P['ziarno']); cicho = lambda s: None  # noqa: E731
    pl = m.plan(rng, cicho); siec, _ = m.siec_tras(pl, rng, cicho); R = m.R_MERKUREGO_KM
    trasy = [(k, uprosc(P, R)) for P, k, _ in siec if len(P) > 1]
    zapisz('merkuryPrzemysl.js', '// Przemysł Merkurego: same położenia, w stopniach i kilometrach. Plik robi `scripts/planety/tabele-regolitu.py`, nie poprawiaj go ręcznie.\n', [
        tablica('HUTY', [(a, b) for a, b, _ in pl['huby']], 'Węzły sieci z hutami: [długość wsch., szerokość].'),
        tablica('ODKRYWKI', pl['kopalnie'], 'Odkrywki: [długość, szerokość, promień [km], 1 = wielka, w dnie dużego krateru].'),
        tablica('POLA', pl['pola'], 'Pola odkrywkowe na równinach: [długość, szerokość, długość [km], szerokość [km], obrót [rad], przekopany udział].', 4),
        tablica('LOD', pl['lod'], 'Kopalnie lodu w wiecznym cieniu przy biegunach: [długość, szerokość, promień [km]].'),
        tablica('WYRZUTNIE', pl['wyrzutnie'], 'Wyrzutnie masy: [numer huty, azymut od wschodu ku północy [°], długość toru [km]].'),
        tablica('WYCIAGI', pl['wyciagi'], 'Kotwice wyciągów orbitalnych na równiku: [długość, szerokość].'),
        trasy_js(trasy, 'Trasy: [klasa 0…3 (3 = magistrala między hutami), łamana w setnych stopnia: punkt, potem przyrosty].')])
    print('  odcinków tras', sum(len(P) - 1 for _, P in trasy))


def luna():
    import ksiezyce as k, infrastruktura as inf
    zlapane = {}
    k.drogi = lambda M, wezly, *a, **o: zlapane.update(M=M, wezly=wezly, **o)
    k.luna(4096, 2048)
    M, wezly = zlapane['M'], zlapane['wezly']; miejsca = M.miejsca
    # Ta sama sieć co w `drogi`: najkrótsze połączenia i skróty, lekko kręte.
    xyz, kraw = inf.siec(wezly, M.R, zlapane['maks_km'], zlapane['skroty'], zlapane['skrot_km']); trasy = []
    for n, (a, b) in enumerate(sorted(kraw)):
        A, B = xyz[a], xyz[b]; om = math.acos(max(-1, min(1, float(A @ B)))); t = np.linspace(0, 1, max(3, int(om * M.R / 12)))[:, None]
        P = (np.sin((1 - t) * om) * A + np.sin(t * om) * B) / math.sin(om); bok = np.cross(A, B); bok /= np.linalg.norm(bok); s = t * om * M.R
        P = P + bok * ((np.sin(s / 140 + n) * .6 + np.sin(s / 57 + 2 * n) * .3) * 9 * np.sin(np.pi * t)) / M.R; P /= np.linalg.norm(P, axis=1, keepdims=True)
        duze = a < len(miejsca) and b < len(miejsca); trasy.append((2 if duze else 1, uprosc(P, M.R)))
    zwykle = [w for w in wezly[len(miejsca):]]
    zapisz('lunaBazy.js', '// Bazy Terra Novy na Lunie: same położenia, w stopniach. Plik robi `scripts/planety/tabele-regolitu.py`, nie poprawiaj go ręcznie.\n', [
        "/** Miejsca: [długość wsch., szerokość, rodzaj]. */\nexport const BAZY = [\n" + ',\n'.join(f"  [{f2(a)}, {f2(b)}, '{r}']" for a, b, r in miejsca) + '\n];\n',
        tablica('PLACOWKI', zwykle, 'Placówki (radary, przekaźniki): [długość, szerokość].'), trasy_js(trasy, 'Drogi: [klasa, łamana w setnych stopnia: punkt, potem przyrosty].')])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--cialo', nargs='+', default=['merkury', 'luna'])
    for c in ap.parse_args().cialo: globals()[c]()
