# KONTROLA KONCEPCJI (bez renderu i bez karty):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/kontrola.py -- koncepcja=<nazwa>
#   (miejsca=fabryka,tunel_b — szybka próba na wybranych miejscach; ostatnia kontrola idzie bez tego)
# Sprawdza siatki kolekcji „Koncepcja” (z instancjami) we wszystkich miejscach koncepcji (`MIEJSCA` w jej module, domyślnie
# cztery bazowe z trasa.MIEJSCA_BAZOWE):
#   skrajnia  — pas główny: |Y| ≤ 1000, Z −450…+700 po osi lotu z pochyleniem; pasy boczne Y = ±1550: |ΔY| ≤ 300,
#               Z −250…+300 względem −3600, prosto przez cały ring (pod miastami, przez portale, pod rampą). Nic ich nie przecina,
#   platformy — o['rodzaj'] = 'platforma' i statki w kolekcji „Ruch” wolno mieć w skrajni. Części tej samej wielkości na tym
#               samym pasie, które po X nakładają się, stykają albo dzieli je do 200 m, to jedna platforma: razem mieszczą się
#               w wymiarach, w swoim pasie w bok i w budżecie (o['rozmiar'] = 'duza' albo 'mala'; bez niego z pasa).
#               o['schowana'] = True — platforma pod dnem kanału: bez wysokości względem osi, za to skrajnie musi mieć wolne,
#   bok       — konstrukcja toru w |Y| ≤ 2900: wszystko na odkrytym odcinku, a w pozostałych miejscach części toru, tunelu i rampy,
#   styk      — przęsła, przęsła wyróżnione i segmenty tunelu (oraz części z o['przeslo'] = True) mają równe przekroje
#               w X = ±946; na każdej granicy przęseł to, co się na niej kończy, pasuje do tego, co się zaczyna, a warianty
#               o tym samym składzie pasów pasują do siebie także z daleka. Pas główny i pasy boczne osobno, bo na zejściu
#               i pod rampą mają inne osie. Liczy się obrys przekroju, nie podział na bryły. Połówki: ostrzeżenie w środku,
#               Trasa z odcinkami: o['szyny'] = True — szyny, porównywane tylko z szynami, na każdej granicy i między miejscami
#               (wierzch odkrytych i tych w tunelu musi być ten sam); o['otoczenie'] = 'nazwa' — porównywane tylko z tym samym
#               otoczeniem, więc na granicy odcinków przekrój może się zmienić; o['graniczna'] = True — kotwica albo zamknięcie:
#               jej końce mogą się różnić, a koniec od strony własnego otoczenia nadal musi do niego pasować,
#   przerwy   — ostrzeżenie, gdy w torze albo tunelu brakuje przęsła między dwoma innymi (pas główny i boczne osobno),
#   kadłub    — w mieście nic nie wychodzi pod spód kadłuba ani przez ściany kanału (poza wycięciami koncepcji),
#   baza      — kadłub i przęsła miasta (po wycięciach) też nie wchodzą w skrajnie: brak wycięcia dna na rampie to błąd,
#   barwy     — atrybut „Color” na każdej części, bez kodów zajętych w kontrakcie (0,28 i 0,70),
#   trójkąty  — każda siatka i suma na część z kontraktu: przęsło i segment tunelu — wszystko, co stoi na jednym przęśle,
#               czoło — całe czoło miasta, rampa — najcięższe 13,8 km, platforma — wszystkie jej części; budżet wg o['rodzaj'] i o['poziom'] (0 pełny, 1 średni, 2 daleki),
#               Przęsło zwykłe i wyróżnione na tym samym numerze (na przykład wspólne szyny i osobne otoczenie) liczą się razem,
#   klingi    — (tylko koncepcja, która podaje przekroje kling w BRYLA_SZYN) na każdym przęśle z szynami coś z otoczenia wchodzi w każdą klingę
#               na co najmniej pół metra (klinga główna w tunelu może leżeć na posadzce); inaczej szyna wisi w powietrzu,
#   posadzka  — w tunelu promienie z góry co 4 m w bok muszą trafić w podłogę albo w szyny: dziura od 3 m szerokości to błąd, węższa szczelina — ostrzeżenie,
#   ekrany    — części „Ekran …”: jeden arkusz bez szyby, licem ku torowi, UV wg kontraktu (U w metrach w stronę czytania, V w Blenderze 1 − v),
#   zwrot     — ostrzeżenie, gdy zamknięta bryła (albo rura bez denek) ma ściany tyłem na zewnątrz: Blender tego nie pokaże,
#               a gra rysuje jedną stronę ściany, więc w grze widać by było jej wnętrze,
#   tyłem     — promienie z miejsc kamery gry (nazwane kadry i przelot nad każdym innym przęsłem), z osi pasów i z kamery obracanej wokół
#               okrętu: ostrzeżenie, gdy promień trafia najpierw w TYLNĄ stronę ściany. Łapie to, czego `zwrot` nie widzi: pojedyncze arkusze
#               (stropy, podłogi, gzymsy, tarasy, okna malowane). Szyby przepuszczają promień. Szczegóły w json, pole „tylem”;
#               promienie=0 pomija ten sprawdzian, promienie=kadry liczy same kadry gry, promienie=3 ogląda każdy zestaw przęsła z trzech różnych miejsc
#               zamiast z jednego (przed oddaniem swojej części),
#   jasność   — ostrzeżenie, gdy gotowy obraz `tunel` albo `rampa` jest za ciemny (z json widoku; brak obrazu też wypisuje);
#               koncepcja może podać własną listę widoków w WIDOKI_JASNOSCI, a obraz w pędzie (`_ped`) mierzy się, jeśli jest,
#   uwagi     — komunikaty `baza.uwaga(…)` koncepcji: brak modułu otoczenia to ostrzeżenie, błąd w nim to błąd.
# Nieznany o['rodzaj'] to błąd (także w kolekcji „Ruch”, gdzie wolno tylko platformy i rzeczy bez rodzaju), brak rodzaju — ostrzeżenie. Obiekt z o['przenikalne'] = 'powód' (np. pole siłowe, przez
# które się przelatuje) jest pomijany w skrajni i wypisany.
# Siatkę rozpoznaje nazwa razem z geometrią, kodami barw, rodzajem i poziomem: `zbuduj` jest wołane osobno dla każdego miejsca,
# więc ta sama nazwa może tam oznaczać co innego. Każda następna wersja jest sprawdzana od nowa i dostaje w wyniku dopisek,
# np. „Przęsło toru [odkryty]”.
# Wynik: tekst + .tmp/blender/tor21/<koncepcja>/kontrola.json; kod wyjścia 1, gdy coś nie przeszło (ostrzeżenia nie zmieniają kodu).
import hashlib
import importlib.util
import json
import math
import sys
import time
from pathlib import Path
import numpy as np
import bpy

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(TU))
import baza
import trasa
from trasa import R_RINGU, SKRAJNIA, SKRAJNIA_PASA, PASY, PLATFORMY, BOK_TORU, KROK, X_STYKU, Z_TUNELU, os_tab

arg = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
KONCEPCJA = arg['koncepcja']
BUDZET = dict(przeslo=(60e3, 6e3, 300), wyroznione=(90e3, 8e3, 400), czolo=(400e3, 40e3, 4e3), tunel=(40e3, 5e3, 300), rampa=(250e3, 25e3, 2e3))
BUDZET_PLATFORM = dict(duza=(120e3, 12e3, 1e3), mala=(40e3, 4e3, 300))
RODZAJE = (*BUDZET, 'platforma')
NAZWY = dict(przeslo='Przęsło toru', wyroznione='Przęsło wyróżnione', czolo='Czoło miasta', tunel='Segment tunelu', rampa='Rampa i wylot')
STYKI = dict(przeslo='tor', wyroznione='tor', tunel='tunel')   # rodzaje o tej samej nazwie muszą do siebie pasować
DL_RAMPY = (trasa.KM_RAMPY[1] - trasa.KM_RAMPY[0]) * 1000
LUZ = .5                                             # tolerancja [m]
PRZERWA = 200.0                                      # części platformy oddalone po X najwyżej o tyle to jedna platforma [m]
DL_PRZESLA = 1700.0                                  # część wewnątrz przęsła krótsza od tego nie potrzebuje styku; dłuższa liczy się jako całe przęsło [m]
LUKA = 200.0                                         # przerwa w torze, od której kontrola ostrzega [m]
# Prostokąty pustych skrajni: (nazwa, Y od, Y do, Z od, Z do, oś): „os” — nad osią lotu, „prosto” — nad Z = −3600.
SKRAJNIE = [('pas główny', -SKRAJNIA['y'], SKRAJNIA['y'], SKRAJNIA['dol'], SKRAJNIA['gora'], 'os')] + [
    (f'pas {n}', y - SKRAJNIA_PASA['y'], y + SKRAJNIA_PASA['y'], SKRAJNIA_PASA['dol'], SKRAJNIA_PASA['gora'], 'prosto')
    for n, y in (('wewnętrzny', PASY['wewnetrzny'][0]), ('zewnętrzny', PASY['zewnetrzny'][0]))]


def do_osi(p, km0):
    """Punkty sceny → (droga wzdłuż osi [m], odległość w bok Y, wysokość nad osią w ramie pochylonej, x po łuku, z)."""
    x = R_RINGU * np.arctan2(p[:, 0], R_RINGU + p[:, 1])
    y = np.sqrt(p[:, 0] ** 2 + (R_RINGU + p[:, 1]) ** 2) - R_RINGU
    s = x.copy()
    for _ in range(12):
        h, a = os_tab(km0 + s / 1000); v = (p[:, 2] - h) / np.cos(a)
        # x = s − v·sin a; z = h + v·cos a → rozwiązanie stałopunktowe z rzutem na normalną.
        v = (p[:, 2] - h) * np.cos(a) - (x - s) * np.sin(a)
        ds = (x - s) * np.cos(a) + (p[:, 2] - h) * np.sin(a)
        s = s + ds * np.cos(a)
        if np.abs(ds).max() < .01: break
    return s, y, v, x, p[:, 2]


def tnie(y, v, pr):
    """Trójkąty (n × 3) przecinające prostokąt `pr` = (Y0, Y1, V0, V1) w przekroju: twierdzenie o osi rozdzielającej."""
    a0, a1, b0, b1 = pr[0] + LUZ, pr[1] - LUZ, pr[2] + LUZ, pr[3] - LUZ
    t = (y.max(1) > a0) & (y.min(1) < a1) & (v.max(1) > b0) & (v.min(1) < b1)
    if not t.any(): return t
    i = np.nonzero(t)[0]; y, v = y[i], v[i]; ok = np.ones(len(i), bool)
    ry, rv = np.array([a0, a1, a1, a0]), np.array([b0, b0, b1, b1])
    for k in range(3):
        ny, nv = v[:, k] - v[:, (k + 1) % 3], y[:, (k + 1) % 3] - y[:, k]
        q = ny[:, None] * y + nv[:, None] * v; r = ny[:, None] * ry + nv[:, None] * rv
        ok &= (q.max(1) > r.min(1)) & (q.min(1) < r.max(1)) | (np.abs(ny) + np.abs(nv) < 1e-6)
    t[i[~ok]] = False
    return t


def bez_wyciec(p, pudla):
    """Trójkąty (n × 3 × 3 w układzie x po łuku, y, z) minus pudła wycięć: dokładne odcięcie płaszczyznami pudła.
    → (trójkąty reszty, numer trójkąta źródłowego)."""
    nr = np.arange(len(p))
    for x0, x1, y0, y1, za0, zb0, za1, zb1 in pudla:
        if not len(p): break
        dl = max(1.0, x1 - x0); na, nb = (za1 - za0) / dl, (zb1 - zb0) / dl
        # Sześć półprzestrzeni n·p + d ≥ 0 (dno i strop liniowe po x, jak w materiale z wycięciem).
        pl = np.array([[1, 0, 0, -x0], [-1, 0, 0, x1], [0, 1, 0, -y0], [0, -1, 0, y1], [-na, 0, 1, na * x0 - za0], [nb, 0, -1, zb0 - nb * x0]])
        odl = p @ pl[:, :3].T + pl[:, 3]                                      # n × 3 × 6
        poza = (odl <= 1e-6).all(1).any(1); srodek = (odl >= -1e-6).all((1, 2))
        gotowe, numery = [p[poza]], [nr[poza]]
        for i in np.nonzero(~poza & ~srodek)[0]:
            w = list(p[i])                                                    # wielokąt, od którego odcinamy to, co na zewnątrz kolejnych ścian
            for n in pl:
                d = [float(q @ n[:3] + n[3]) for q in w]; wew, zew = [], []
                for k in range(len(w)):
                    a, b, da, db = w[k], w[(k + 1) % len(w)], d[k], d[(k + 1) % len(w)]
                    (wew if da >= 0 else zew).append(a)
                    if (da >= 0) != (db >= 0): c = a + (b - a) * (da / (da - db)); wew.append(c); zew.append(c)
                if len(zew) > 2: gotowe.append(np.array([[zew[0], zew[k], zew[k + 1]] for k in range(1, len(zew) - 1)])); numery.append(np.full(len(zew) - 2, nr[i]))
                w = wew
                if len(w) < 3: break
        p, nr = np.concatenate(gotowe), np.concatenate(numery)
    return p, nr


def podziel(tr, limit):
    """Długie trójkąty na krótsze (połowienie najdłuższego boku), żeby cięciwa nie zakłamała łuku ani rampy."""
    gotowe = []
    while len(tr):
        d = np.linalg.norm(tr - np.roll(tr, -1, 1), axis=2); k = d.argmax(1); dl = d[np.arange(len(tr)), k] > limit
        gotowe.append(tr[~dl]); tr, k = tr[dl], k[dl]
        if not len(tr): break
        n = np.arange(len(tr)); a, b, c = tr[n, k], tr[n, (k + 1) % 3], tr[n, (k + 2) % 3]; m = (a + b) / 2
        tr = np.concatenate([np.stack([a, m, c], 1), np.stack([m, b, c], 1)])
    return np.concatenate(gotowe) if gotowe else tr


def siatka_wzoru(me):
    me.calc_loop_triangles()
    v = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', v)
    t = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3).astype(np.float64), t.reshape(-1, 3)


def kody_barw(me):
    """Kody alfy siatki albo None, gdy nie ma atrybutu „Color”."""
    a = me.color_attributes.get('Color')
    if not a: return None
    c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c); return c[3::4]


def skrot(v, t, alfa):
    """Odcisk siatki: wierzchołki, trójkąty i kody barw."""
    h = hashlib.sha1()
    for q in (v, t, np.zeros(0) if alfa is None else alfa): h.update(f'{q.shape}'.encode()); h.update(q.tobytes())
    return h.digest()


def zajete_kody(alfa):
    """Kody alfy zajęte przez logikę ringu (kontrakt): 0,28 burty promów, 0,70 światła progu portalu."""
    if alfa is None: return ['brak atrybutu „Color”']
    return [f'kod {k} jest zajęty przez logikę ringu' for k in (.28, .70) if (np.abs(alfa - k) < .015).any()]


def spod(profil):
    """Dolna obwiednia przekroju kadłuba: funkcja y → najniższe z (nan poza kadłubem)."""
    P = np.array([w[:2] for w in profil], float); Q = np.roll(P, -1, 0)
    def f(y):
        w = np.full(len(y), np.inf)
        for (ya, za), (yb, zb) in zip(P, Q):
            m = (y >= min(ya, yb)) & (y <= max(ya, yb))
            if abs(yb - ya) > 1e-6: w[m] = np.minimum(w[m], (za + (y - ya) / (yb - ya) * (zb - za))[m])
        return w
    return f


def wzgledem_osi(miejsce, M, prosto=False):
    """Położenie instancji w ramie osi lotu (albo prostego pasa bocznego) w jej własnym punkcie trasy."""
    x = R_RINGU * math.atan2(M[0, 3], R_RINGU + M[1, 3])
    return np.linalg.inv(trasa.rama(miejsce, x, 0.0, Z_TUNELU, 0.0) if prosto else trasa.rama(miejsce, x)) @ M


def naruszenia(w, t, miejsce, km0):
    """Trójkąty siatki w skrajniach: {pas: opis najgłębszego miejsca}."""
    s, y, h, x, z = do_osi(w, km0); wyn = {}
    limit = 700.0 if np.ptp(os_tab(km0 + np.array([s.min(), s.max()]) / 1000)[1]) < 1e-7 and np.ptp(s) < 9000 else 120.0
    for nazwa, y0, y1, v0, v1, os in SKRAJNIE:
        v = h if os == 'os' else z - Z_TUNELU
        if y.min() > y1 or y.max() < y0 or v.min() > v1 or v.max() < v0: continue
        yt, vt = y[t], v[t]
        kand = (yt.min(1) < y1 + 5) & (yt.max(1) > y0 - 5) & (vt.min(1) < v1 + 60) & (vt.max(1) > v0 - 60)
        if not kand.any(): continue
        a = do_osi(podziel(w[t[kand]], limit).reshape(-1, 3), km0)
        yy, vv, xx = a[1].reshape(-1, 3), (a[2] if os == 'os' else a[4] - Z_TUNELU).reshape(-1, 3), a[3].reshape(-1, 3)
        c = tnie(yy, vv, (y0, y1, v0, v1))
        if not c.any(): continue
        pt = np.stack([xx[c].ravel(), yy[c].ravel(), vv[c].ravel()], 1)
        wgl = np.minimum.reduce([pt[:, 1] - y0, y1 - pt[:, 1], pt[:, 2] - v0, v1 - pt[:, 2]]); k = wgl.argmax()
        wyn[nazwa] = dict(trojkaty=int(c.sum()), glebokosc=round(float(max(0, wgl[k])), 1), gdzie=[round(float(q), 1) for q in pt[k]])
    return wyn


def pas_boczny(y):
    """Oś pasa, na którym stoi rzecz o środku w `y`: 0, ±1550 albo ±2350."""
    return min((0.0, -1550.0, 1550.0, -2350.0, 2350.0), key=lambda q: abs(y - q))


def platforma(v, M, miejsce, wz, schowana, nazwa, poziom, trojkaty, bledy):
    """Jedna część platformy: zakres po łuku, w bok od osi pasa i w górę od osi pasa. → zapis do `zestawy_platform`."""
    sr = M[:3, :3] @ ((v.min(0) + v.max(0)) / 2) + M[:3, 3]; pas = pas_boczny(math.hypot(sr[0], R_RINGU + sr[1]) - R_RINGU)
    rozmiar = wz.get('rozmiar') or ('mala' if pas else 'duza')
    if rozmiar not in PLATFORMY: bledy.add(f'„{nazwa}”: nieznany rozmiar platformy „{rozmiar}” (duza albo mala)')
    q = wzgledem_osi(miejsce, M, bool(pas)); w = v @ q[:3, :3].T + q[:3, 3]; w[:, 0] += R_RINGU * math.atan2(M[0, 3], R_RINGU + M[1, 3]); w[:, 1] -= pas
    return dict(klucz=(miejsce, rozmiar, pas, poziom, schowana), lo=w.min(0), hi=w.max(0), nazwa=nazwa, trojkaty=trojkaty, wzor=wz.name)


def zestawy_platform(czesci, bledy, wynik):
    """Składa części w platformy i sprawdza każdą całość: wymiary, położenie w pasie, budżet. Kontrola stawia Atlasa naraz we wszystkich
    jego kadrach, więc ta sama część przesunięta o mniej niż własną długość to ta sama platforma w innym kadrze, a nie dalszy ciąg."""
    grupy, sumy = {}, {}
    for c in czesci: grupy.setdefault(c['klucz'], []).append(c)
    for (miejsce, rozmiar, pas, poziom, schowana), lista in grupy.items():
        if rozmiar not in PLATFORMY: continue
        zest = []
        for c in sorted(lista, key=lambda q: q['lo'][0]):
            obok = [e for e in zest if c['lo'][0] <= e['hi'][0] + PRZERWA and not 50 < c['lo'][0] - e['wzory'].get(c['wzor'], c['lo'][0]) < c['hi'][0] - c['lo'][0]]
            if obok: e = obok[-1]; e['wzory'][c['wzor']] = c['lo'][0]; e['lo'], e['hi'] = np.minimum(e['lo'], c['lo']), np.maximum(e['hi'], c['hi']); e['trojkaty'] += c['trojkaty']; e['nazwy'].add(c['nazwa'])
            else: zest.append(dict(lo=c['lo'], hi=c['hi'], trojkaty=c['trojkaty'], nazwy={c['nazwa']}, wzory={c['wzor']: c['lo'][0]}))
        W, b = PLATFORMY[rozmiar], BUDZET_PLATFORM[rozmiar][poziom]
        bok = W['y'] / 2 if pas == 0 and rozmiar == 'duza' else SKRAJNIA['y'] if pas == 0 else SKRAJNIA_PASA['y']
        for e in zest:
            kto = '„' + '” + „'.join(sorted(e['nazwy'])) + '”'; d = e['hi'] - e['lo']; opis = f'{kto}: platforma {rozmiar}'
            for ile, dop, os in ((d[0], W['x'], 'długości'), (d[1], W['y'], 'szerokości')):
                if ile > dop + LUZ: bledy.add(f'{opis} ma {ile:.0f} m {os}, dopuszczalne {dop:.0f} m')
            if schowana:
                if d[2] > W['gora'] - W['dol'] + LUZ: bledy.add(f"{opis} (schowana) ma {d[2]:.0f} m wysokości, dopuszczalne {W['gora'] - W['dol']:.0f} m")
            else:
                if e['lo'][2] < W['dol'] - LUZ or e['hi'][2] > W['gora'] + LUZ:
                    bledy.add(f"{opis} sięga Z {e['lo'][2]:.0f}…{e['hi'][2]:.0f} m względem osi pasa, dopuszczalne {W['dol']:.0f}…{W['gora']:.0f}" + (' (platforma pod dnem kanału: o[\'schowana\'] = True)' if e['hi'][2] < W['dol'] else ''))
                if max(-e['lo'][1], e['hi'][1]) > bok + LUZ: bledy.add(f"{opis} sięga {e['lo'][1]:.0f}…{e['hi'][1]:.0f} m w bok od osi pasa Y = {pas:.0f}, dopuszczalne ±{bok:.0f}")
            if e['trojkaty'] > sumy.get((rozmiar, poziom), (0,))[0]: sumy[rozmiar, poziom] = (e['trojkaty'], f"{miejsce}, x {(e['lo'][0] + e['hi'][0]) / 2:.0f}, {len(e['nazwy'])} cz.", b, kto)
    for (rozmiar, poziom), (ile, gdzie, b, kto) in sorted(sumy.items()):
        wynik['sumy'][f'platforma {rozmiar} {poziom}'] = dict(nazwa='Platforma ' + dict(duza='duża', mala='mała')[rozmiar], poziom=poziom, trojkaty=ile, budzet=b, gdzie=gdzie)
        if ile > b: bledy.add(f'{kto}: platforma {rozmiar} (poziom {poziom}) razem {ile} trójkątów, budżet {int(b)} ({gdzie})')


def najciezsze_okno(czesci, dl):
    """Największa suma trójkątów części (od, do, trójkąty) w przesuwanym oknie długości `dl`; część liczy się proporcjonalnie."""
    c = np.array(czesci, float); a, b, t = c[:, 0], np.maximum(c[:, 1], c[:, 0] + 1), c[:, 2]
    p = np.unique(np.concatenate([a, b, a - dl, b - dl])); suma = lambda x: np.concatenate([(np.clip((q[:, None] - a) / (b - a), 0, 1) * t).sum(1) for q in np.array_split(x, len(x) // 500 + 1)])
    w = suma(p + dl) - suma(p); i = w.argmax()
    return float(w[i]), float(p[i])


def przerwy(pokrycie, ostrz):
    """Ostrzeżenia o brakujących przęsłach: przerwa między dwiema częściami toru (albo tunelu), której nie wypełnia nic
    z rampy ani czoła. Przerwa bywa celowa, więc to nie błąd."""
    luki = {}
    for (miejsce, grupa, pas), odc in pokrycie.items():
        if grupa is None: continue
        x0, x1 = min(q[0] for q in odc), max(q[1] for q in odc); do = x0
        for a, b in sorted(odc + pokrycie.get((miejsce, None, pas), [])):
            if a >= x1: break
            if a - do > LUKA: luki.setdefault((miejsce, grupa, round(do), round(a)), []).append(pas)
            do = max(do, b)
    wg = {}
    for (miejsce, grupa, a, b), pasy in luki.items():
        s0 = trasa.MIEJSCA[miejsce] * 1000; nry = [n for n in range(math.floor((s0 + a) / KROK), math.ceil((s0 + b) / KROK)) if min(s0 + b, (n + 1) * KROK) - max(s0 + a, n * KROK) > KROK / 2]
        co = ('brak przęsła ' if len(nry) == 1 else 'brak przęseł ') + (str(nry[0]) if len(nry) == 1 else f'{nry[0]}–{nry[-1]}') if nry else f'przerwa {b - a} m'
        wg.setdefault((miejsce, grupa, '' if grupa == 'tunel' or len(pasy) > 1 else dict(główny=', pas główny', boczne=', pasy boczne')[pasy[0]]), []).append(f'{co} (x {a}…{b})')
    for (miejsce, grupa, pas), q in wg.items():
        ostrz.append(f'{miejsce} ({grupa}{pas}): ' + ', '.join(q[:5]) + (f' i {len(q) - 5} dalszych' if len(q) > 5 else '') + '; jeśli przerwa jest celowa, pomiń')


def main():
    t0 = time.time()
    p = TU.parent / 'koncepcje' / KONCEPCJA / 'koncepcja.py'
    sys.path.insert(0, str(p.parent))
    wynik = dict(koncepcja=KONCEPCJA, miejsca={}, czesci={}, sumy={}, bledy=[], ostrzezenia=[], przenikalne=[], jasnosc={})
    bledy, ostrz, zliczone = wynik['bledy'], wynik['ostrzezenia'], {}
    obciazenie, rampy, konce, przekroje, zle_platformy, czesci_platform, zle_ruch, znane, pokrycie, szyny = {}, {}, [], {}, set(), [], set(), {}, {}, {}
    widoki_jasnosci = trasa.JASNOSC['widoki']; zbadane = set(); tylem, zbadane_kadry = {}, {}
    for miejsce in trasa.MIEJSCA:
        if 'miejsca' in arg and miejsce not in arg['miejsca'].split(','): continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for q in ('warsztat', 'koncepcja'): sys.modules.pop(q, None)
        baza.przygotuj(miejsce)
        spec = importlib.util.spec_from_file_location('koncepcja', p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        if miejsce not in getattr(m, 'MIEJSCA', trasa.MIEJSCA_BAZOWE): continue
        widoki_jasnosci = getattr(m, 'WIDOKI_JASNOSCI', trasa.JASNOSC['widoki'])
        m.zbuduj(miejsce, baza)
        for tekst, blad in baza.S.uwagi:
            if (q := f'{miejsce}: {tekst}') not in bledy + ostrz: (bledy if blad else ostrz).append(q)
        if 'statki' in sys.modules: bledy += sys.modules['statki'].sprawdz_uchwyty()      # platformy wobec pełnych kadłubów
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        ruch = {o.name for o in baza.kolekcja_ruchu().all_objects}
        nasze = {o.name for o in baza.kolekcja_koncepcji().all_objects} | ruch
        km0, siatki, pamiec = trasa.MIEJSCA[miejsce], {}, {}; s0 = km0 * 1000
        opis = baza.S.opis; dol = spod(opis['profilKadluba']) if opis.get('profilKadluba') else None
        sciany = Sciany(miejsce) if arg.get('promienie') != '0' else None
        zlozenia = {}; zakres = np.array([[np.inf] * 5, [-np.inf] * 5]); n_inst = n_tr = 0; zle, kadl, szer, siatka_przesel = {}, {}, {}, set()
        for i in dg.object_instances:
            rodzic = i.parent.original if i.is_instance and i.parent else None
            o = i.object; wlasciciel = rodzic.name if rodzic else o.original.name
            if wlasciciel not in nasze or o.type != 'MESH' or (i.is_instance and rodzic is None): continue
            wz = o.original; nazwa = wz.data.name; rodzaj = wz.get('rodzaj'); poziom = min(2, int(wz.get('poziom', 0)))
            if sciany and not poziom and not wz.get('przenikalne') and (wlasciciel not in ruch or rodzaj == 'platforma'): sciany.dodaj(wz, o.data, np.array(i.matrix_world, float), nazwa, rodzaj == 'platforma')
            if wlasciciel in ruch and rodzaj != 'platforma':                   # statki i smugi: poza kontrolą
                if rodzaj is not None: zle_ruch.add(f'„{nazwa}”: ' + (f'„{rodzaj}” w kolekcji „Ruch”; tam wolno tylko platformy i statki bez rodzaju' if rodzaj in RODZAJE else f'nieznany rodzaj „{rodzaj}”; są: ' + ', '.join(RODZAJE)))
                continue
            if wz.name not in siatki:
                v, t = siatka_wzoru(o.data); alfa = kody_barw(o.data); warstwa = 'szyny' if wz.get('szyny') else str(wz.get('otoczenie', '')); klucz = (nazwa, skrot(v, t, alfa), rodzaj, poziom, bool(wz.get('przeslo')), warstwa, bool(wz.get('graniczna')))
                if klucz in znane: nazwa = znane[klucz]
                elif len(t):                                                   # nowa siatka albo ta sama nazwa z inną zawartością
                    goly, nr = nazwa, 1
                    while nazwa in zliczone: nazwa = f'{goly} [{miejsce}' + (f' {nr}]' if nr > 1 else ']'); nr += 1
                    znane[klucz] = nazwa
                    zliczone[nazwa] = dict(trojkaty=len(t), instancje={}, rodzaj=rodzaj, poziom=poziom, **({'warstwa': warstwa} if warstwa else {}))
                    bledy += [f'„{nazwa}”: {q}' for q in zajete_kody(alfa)]
                    if nazwa.startswith('Ekran') or wz.get('ekran'): bledy += [f'„{nazwa}”: {q}' for q in ekran(o.data, v, t, alfa)]
                    if (q := wywrocone(v, t))[0]: zliczone[nazwa]['wywrocone'] = q[0]; ostrz.append(f'„{nazwa}”: {q[0]} trójkątów w {q[1]} bryłach zwróconych tyłem na zewnątrz (gra rysuje jedną stronę ściany; popraw przed eksportem), największa w {q[2]}')
                    if rodzaj is None: ostrz.append(f'„{nazwa}”: brak o[\'rodzaj\'], więc nie liczy się do budżetu części')
                    elif rodzaj not in RODZAJE: bledy.append(f'„{nazwa}”: nieznany rodzaj „{rodzaj}”; są: ' + ', '.join(RODZAJE))
                    if wz.get('przeslo') or rodzaj in STYKI:
                        zliczone[nazwa]['styk'], przekroje[nazwa] = styk(v, t, nazwa, bledy, bool(wz.get('przeslo')), bool(wz.get('graniczna')))
                siatki[wz.name] = (v, t, nazwa)
                if sciany: sciany.nazwy[wz.name] = nazwa
            v, t, nazwa = siatki[wz.name]                                      # od tego miejsca `nazwa` wskazuje dokładnie jedną geometrię
            if not len(t): continue
            zliczone[nazwa]['instancje'][miejsce] = zliczone[nazwa]['instancje'].get(miejsce, 0) + 1
            n_inst += 1; n_tr += len(t)
            M = np.array(i.matrix_world, float)
            if rodzaj == 'platforma':
                schowana = bool(wz.get('schowana') or (rodzic and rodzic.get('schowana')))
                e = platforma(v, M, miejsce, wz, schowana, nazwa, poziom, len(t), zle_platformy); czesci_platform.append(e); zliczone[nazwa]['rozmiar'] = e['klucz'][1]
                if not schowana: continue                                      # schowana ma zostawić skrajnie wolne jak każda część
            w = v @ M[:3, :3].T + M[:3, 3]
            s, y, h, x, z = do_osi(w, km0)
            q = np.stack([x, y, z, s, h], 1); zakres[0] = np.minimum(zakres[0], q.min(0)); zakres[1] = np.maximum(zakres[1], q.max(0))
            # Suma na część z kontraktu: przęsło albo segment zbiera wszystko, co stoi na jednym przęśle siatki ringu.
            dlug, sr = np.ptp(x), (x.min() + x.max()) / 2; nr = math.floor((s0 + sr) / KROK + 1e-3)
            if rodzaj in STYKI:
                k = (rodzaj, poziom, miejsce, nr); obciazenie[k] = obciazenie.get(k, 0) + len(t) * min(1.0, KROK / max(dlug, 1.0))
                if wz.get('szyny'): k = (STYKI[rodzaj], poziom, miejsce, nr); szyny[k] = szyny.get(k, 0) + len(t) * min(1.0, KROK / max(dlug, 1.0))
                konce_czesci(konce, przekroje, (v, t), M, miejsce, STYKI[rodzaj], poziom, nazwa, s0, 'szyny' if wz.get('szyny') else str(wz.get('otoczenie', '')), bool(wz.get('graniczna')))
                if przekroje.get(nazwa) and abs((s0 + sr) / KROK - nr - .5) > .002: siatka_przesel.add(nazwa)
            elif rodzaj == 'czolo': k = (rodzaj, poziom, miejsce, None); obciazenie[k] = obciazenie.get(k, 0) + len(t)
            elif rodzaj == 'rampa': rampy.setdefault((poziom, miejsce), []).append((x.min(), x.max(), len(t)))
            if rodzaj in STYKI or rodzaj in ('rampa', 'czolo'):
                yt = y[t]; lo, hi = yt.min(1), yt.max(1)
                for pas, jest in (('główny', (lo < 1200) & (hi > -1200)), ('boczne', ((lo < 1850) & (hi > 1255)) | ((lo < -1255) & (hi > -1850)))):
                    if jest.any() or rodzaj == 'tunel': pokrycie.setdefault((miejsce, STYKI.get(rodzaj), pas), []).append((x.min(), x.max()))
            if (rodzaj in ('przeslo', 'wyroznione', 'tunel', 'rampa') or miejsce == 'odkryty') and np.abs(y).max() > BOK_TORU + LUZ:
                szer[nazwa] = max(szer.get(nazwa, 0), float(np.abs(y).max()))
            if dol is not None: poza(q, dol, miejsce, nazwa, kadl)
            if (rodzaj in STYKI or rodzaj == 'rampa') and dlug < KROK + 5:       # wszystko, co stoi na jednym przęśle, w ramie pasów bocznych
                zlozenia.setdefault(nr, []).append((nazwa, v, t, wzgledem_osi(miejsce, M, True), rodzaj, bool(wz.get('szyny'))))
            if wz.get('przenikalne'):
                wpis = f'{nazwa}: {wz["przenikalne"]}'
                if wpis not in wynik['przenikalne']: wynik['przenikalne'].append(wpis)
                continue
            # Prosty odcinek: ta sama siatka w tym samym położeniu względem osi daje ten sam wynik.
            kl = None; hh, pp = os_tab(km0 + np.array([s.min(), s.max()]) / 1000)
            if np.ptp(pp) < 1e-7 and np.ptp(hh) < .01: kl = (nazwa, round(float(hh[0])), *np.round(wzgledem_osi(miejsce, M)[:3].ravel(), 2))
            if kl is None or kl not in pamiec:
                r = naruszenia(w, t, miejsce, km0)
                if kl is not None: pamiec[kl] = r
            else: r = pamiec[kl]
            for pas, e in r.items():
                c = zle.setdefault(pas, {}).setdefault(nazwa, dict(instancje=0, najgorzej=e)); c['instancje'] += 1
                if e['glebokosc'] > c['najgorzej']['glebokosc']: c['najgorzej'] = e
        cale_przesla(zlozenia, getattr(m, 'BRYLA_SZYN', None), miejsce, zbadane, bledy, ostrz)
        print(f'  [{time.time() - t0:5.1f} s] {miejsce}: {n_inst} szt.', flush=True)   # duża koncepcja liczy się długo: widać postęp
        baza_zle = baza_w_skrajni(miejsce, km0) if miejsce in OKNA else {}
        if sciany: sciany.sprawdz(tylem, zbadane_kadry); print(f'  [{time.time() - t0:5.1f} s] {miejsce}: promienie {sciany.promieni / 1e6:.1f} mln, {sciany.miejsc} różnych przęseł', flush=True)
        for pas, q in baza_zle.items(): bledy += [f'{miejsce}: BAZA „{n}” zostaje w skrajni ({pas}): {e}' for n, e in q.items()]
        for pas, q in zle.items():
            for nazwa, e in q.items():
                g = e['najgorzej']; bledy.append(f"{miejsce}: „{nazwa}” wchodzi w skrajnię ({pas}; {e['instancje']} szt., najgłębiej {g['glebokosc']} m; x {g['gdzie'][0]:.0f}, y {g['gdzie'][1]:.0f}, {g['gdzie'][2]:.0f} m względem osi)")
        for nazwa, e in szer.items(): bledy.append(f'{miejsce}: „{nazwa}” sięga |Y| = {e:.0f} m, konstrukcja toru mieści się w {BOK_TORU:.0f} m')
        for nazwa, e in kadl.items(): bledy.append(f'{miejsce}: „{nazwa}” {e}')
        for nazwa in sorted(siatka_przesel): ostrz.append(f'{miejsce}: „{nazwa}” stoi poza siatką przęseł (środki daje baza.przesla_od_do)')
        wynik['miejsca'][miejsce] = dict(instancje=n_inst, trojkaty=n_tr, skrajnia_ok=not zle, naruszenia=zle, poza_kadlubem=kadl, baza_w_skrajni=baza_zle, wyciecia=len(baza.S.pudla) - baza.S.stale,
            zakres=None if not np.isfinite(zakres).all() else {k: [round(float(zakres[0][j]), 1), round(float(zakres[1][j]), 1)] for j, k in enumerate(('x_po_luku', 'y', 'z', 's_osi', 'nad_osia'))})
    zestawy_platform(czesci_platform, zle_platformy, wynik)
    bledy += sorted(zle_platformy) + sorted(zle_ruch)
    styki_zestawow(konce, przekroje, bledy, ostrz); wierzch_szyn(konce, bledy, wynik)
    przerwy(pokrycie, ostrz); wynik['tylem'] = opis_tylem(tylem, ostrz)
    for nazwa, c in zliczone.items():
        b = BUDZET_PLATFORM.get(c.get('rozmiar')) if c['rodzaj'] == 'platforma' else BUDZET.get(c['rodzaj'] or '')
        if b: c['budzet'] = b[c['poziom']]
        if b and c['trojkaty'] > c['budzet']: bledy.append(f"„{nazwa}”: {c['trojkaty']} trójkątów, budżet {int(c['budzet'])}")
    sumy = {}
    for k in [k for k in obciazenie if k[0] == 'przeslo' and ('wyroznione', *k[1:]) in obciazenie]: obciazenie['wyroznione', *k[1:]] += obciazenie.pop(k)
    for (rodzaj, poziom, miejsce, nr), ile in obciazenie.items():
        if ile > sumy.get((rodzaj, poziom), (0, ''))[0]: sumy[rodzaj, poziom] = (ile, miejsce if nr is None else f'{miejsce}, przęsło {nr}')
    for (poziom, miejsce), q in rampy.items():
        ile, x0 = najciezsze_okno(q, DL_RAMPY)
        if ile > sumy.get(('rampa', poziom), (0, ''))[0]: sumy['rampa', poziom] = (ile, f'{miejsce}, najcięższe {DL_RAMPY / 1000:.1f} km od x {x0:.0f}')
    for (rodzaj, poziom), (ile, gdzie) in sorted(sumy.items()):
        b = BUDZET[rodzaj][poziom]; wynik['sumy'][f'{rodzaj} {poziom}'] = dict(nazwa=NAZWY[rodzaj], poziom=poziom, trojkaty=round(ile), budzet=b, gdzie=gdzie)
        if ile > b: bledy.append(f'{NAZWY[rodzaj]} (poziom {poziom}) razem: {round(ile)} trójkątów, budżet {int(b)} ({gdzie})')
    for grupa, nazwa in (('tor', 'Szyny na przęśle'), ('tunel', 'Szyny w segmencie tunelu')):       # ile z budżetu przęsła zabierają same szyny
        if q := [(ile, k) for k, ile in szyny.items() if k[0] == grupa and k[1] == 0]: ile, k = max(q); wynik['sumy']['szyny ' + grupa] = dict(nazwa=nazwa, poziom=0, trojkaty=round(ile), budzet=BUDZET['przeslo' if grupa == 'tor' else 'tunel'][0], gdzie=f'{k[2]}, przęsło {k[3]}')
    kat = baza.WYNIKI / KONCEPCJA; kat.mkdir(parents=True, exist_ok=True)
    J = trasa.JASNOSC
    for wd in [q for w in widoki_jasnosci for q in (w, w + '_ped')]:
        try: j = json.loads((kat / f'{wd}.json').read_text(encoding='utf-8')); sr, ud = j['srednia_luminancja'], j['udzial_ciemnych']
        except (OSError, ValueError, KeyError):
            if not wd.endswith('_ped'): ostrz.append(f'jasność: brak pomiaru widoku „{wd}”, wyrenderuj go')
            continue
        wynik['jasnosc'][wd] = dict(srednia=sr, ciemne=ud)
        if sr < J['srednia'] or ud >= J['udzial']: ostrz.append(f'jasność: „{wd}” za ciemny: średnia {sr:.3f} (co najmniej {J["srednia"]}), prawie czarne {ud:.0%} (mniej niż {J["udzial"]:.0%})')
    wynik['czesci'] = zliczone; wynik['ok'] = not bledy; wynik['czas_s'] = round(time.time() - t0, 1)
    (kat / 'kontrola.json').write_text(json.dumps(wynik, ensure_ascii=False, indent=1, default=float), encoding='utf-8')
    print(f'\n══ KONTROLA „{KONCEPCJA}”: ' + (f'(tylko {arg["miejsca"]}) ' if 'miejsca' in arg else '') + ('PRZESZŁA' if not bledy else f'{len(bledy)} BŁĘDÓW') + (f', ostrzeżenia: {len(ostrz)}' if ostrz else '') + f' ({wynik["czas_s"]} s)')
    for k, q in wynik['miejsca'].items():
        z = q['zakres']; print(f"  {k:9} {q['instancje']:5} szt. {q['trojkaty']:>10} trójkątów  skrajnie {'wolne' if q['skrajnia_ok'] else 'NARUSZONE'}  wycięcia: {q['wyciecia']}" + (f"  y {z['y']}  z {z['z']}  nad osią {z['nad_osia']}" if z else ''))
    print('  Części:')
    for k, c in sorted(zliczone.items(), key=lambda q: -q[1]['trojkaty']):
        print(f"    {k:40} {c['trojkaty']:>8} trójkątów" + (f" (budżet {int(c['budzet'])})" if 'budzet' in c else '') + (f"  styk: {c['styk']}" if 'styk' in c else '') + '  ' + ', '.join(f'{a} × {b}' for a, b in c['instancje'].items()))
    if wynik['sumy']: print('  Suma na część z kontraktu:')
    for c in wynik['sumy'].values(): print(f"    {c['nazwa']}, poziom {c['poziom']}: {c['trojkaty']} z {int(c['budzet'])} trójkątów ({c['gdzie']})")
    for k, c in wynik['jasnosc'].items(): print(f"  Jasność „{k}”: średnia {c['srednia']:.3f}, prawie czarne {c['ciemne']:.0%}")
    for q in wynik['przenikalne']: print('  Pominięte w skrajni —', q)
    for q in ostrz: print('  OSTRZEŻENIE', q)
    for q in bledy: print('  BŁĄD', q)
    print('  JSON:', kat / 'kontrola.json', flush=True)
    if bledy: sys.exit(1)


OKNA = dict(koniec_a=(-8000, 0), czolo_b=(0, 8000), tunel_b=(-4000, 4000), centrum=(-24000, 4000))


def baza_w_skrajni(miejsce, km0):
    """Części miasta, które po wycięciach koncepcji nadal przecinają skrajnie, z zakresem do wycięcia: {pas: {część: opis}}."""
    x0, x1 = OKNA[miejsce]; baza.kadlub_i_przesla(x0, x1); bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get(); nasze = {o.name for o in bpy.data.collections['Baza'].all_objects}
    siatki, wynik, pamiec = {}, {}, set()
    for i in dg.object_instances:
        o = i.object; rodzic = i.parent.original if i.is_instance and i.parent else None
        if (rodzic.name if rodzic else o.original.name) not in nasze or o.type != 'MESH' or (i.is_instance and rodzic is None): continue
        n = o.original.name.replace('Wzór ', '').replace(' [cięty]', '')
        if n not in siatki: siatki[n] = siatka_wzoru(o.data)
        v, t = siatki[n]
        if not len(t): continue
        M = np.array(i.matrix_world, float); w = v @ M[:3, :3].T + M[:3, 3]
        s, y, h, x, z = do_osi(w, km0)
        if x.min() > x1 or x.max() < x0: continue
        hh, pp = os_tab(km0 + np.array([s.min(), s.max()]) / 1000)
        if n != 'Kadlub' and np.ptp(pp) < 1e-7 and '[cięty]' not in o.original.name:
            kl = (n, round(float(hh[0])), tuple(np.round(wzgledem_osi(miejsce, M)[:3].ravel(), 1)))
            if kl in pamiec: continue
            pamiec.add(kl)
        for pas, y0, y1, v0, v1, os in SKRAJNIE:
            g = h if os == 'os' else z - Z_TUNELU; yt, gt, xt = y[t], g[t], x[t]
            kand = (yt.min(1) < y1) & (yt.max(1) > y0) & (gt.min(1) < v1 + 60) & (gt.max(1) > v0 - 60) & (xt.max(1) > x0) & (xt.min(1) < x1)
            if not kand.any(): continue
            # Kawałki do 120 m (oś rampy odchodzi od nich o 0,2 m), od nich dokładnie odjęte wycięcia koncepcji.
            a = do_osi(podziel(w[t[kand]], 120.0).reshape(-1, 3), km0)
            yy, gg = a[1].reshape(-1, 3), (a[2] if os == 'os' else a[4] - Z_TUNELU).reshape(-1, 3); c = tnie(yy, gg, (y0, y1, v0, v1))
            if not c.any(): continue
            r, _ = bez_wyciec(np.stack([a[3], a[1], a[4]], 1).reshape(-1, 3, 3)[c], baza.S.pudla)
            if not len(r): continue
            q = r.reshape(-1, 3); osie = do_osi(np.stack([(R_RINGU + q[:, 1]) * np.sin(q[:, 0] / R_RINGU), (R_RINGU + q[:, 1]) * np.cos(q[:, 0] / R_RINGU) - R_RINGU, q[:, 2]], 1), km0)
            c = tnie(r[:, :, 1], (osie[2] if os == 'os' else q[:, 2] - Z_TUNELU).reshape(-1, 3), (y0, y1, v0, v1)) & (r[:, :, 0].max(1) > x0) & (r[:, :, 0].min(1) < x1)
            if c.any():
                lo, hi = r[c].reshape(-1, 3).min(0), r[c].reshape(-1, 3).max(0); e = wynik.setdefault(pas, {}).setdefault(n, [lo, hi])
                e[0], e[1] = np.minimum(e[0], lo), np.maximum(e[1], hi)
    return {pas: {n: 'x {:.1f}…{:.1f}, y {:.1f}…{:.1f}, z {:.1f}…{:.1f}'.format(*np.stack(e, 1).ravel()) for n, e in q.items()} for pas, q in wynik.items()}


# ── Styki: przekrój w płaszczyźnie końca części jako zorientowany obrys (odcinki n × 2 × 2 w (y, z)) ──
def obrys(v, t, x):
    """Obrys przekroju w płaszczyźnie X = x: krawędzie trójkątów, które się na niej kończą (dwa wierzchołki na płaszczyźnie).
    Trójkąty leżące w całości na płaszczyźnie to zaślepka, której podział na trójkąty nic nie znaczy."""
    na = np.abs(v[:, 0] - x) < .6; m = na[t]; jeden = m.sum(1) == 2
    if not jeden.any():
        if not (m.sum(1) == 3).any(): return np.zeros((0, 2, 2))
        q = t[m.sum(1) == 3]; return np.concatenate([v[q[:, [i, (i + 1) % 3]]][:, :, 1:] for i in range(3)])     # sama płaska tafla
    q, k = t[jeden], (~m[jeden]).argmax(1); r = np.arange(len(q))
    e = np.stack([v[q[r, (k + 1) % 3]], v[q[r, (k + 2) % 3]]], 1)[:, :, 1:]
    return e[np.linalg.norm(e[:, 1] - e[:, 0], axis=1) > 1e-3]


def _petle(e):
    """Dzieli obrys na (odcinki otwarte, [zamknięte pętle]). Pętla zamknięta nie obiega punktu spoza swojego pudła, więc przy
    gęstym przekroju (setki rur) większości par punkt–odcinek nie trzeba liczyć."""
    _, w = np.unique(np.round(e.reshape(-1, 2), 2), axis=0, return_inverse=True); w = w.reshape(-1, 2); ojciec = list(range(int(w.max()) + 1))
    def korzen(i):
        while ojciec[i] != i: ojciec[i] = ojciec[ojciec[i]]; i = ojciec[i]
        return i
    for a, b in w.tolist(): ojciec[korzen(a)] = korzen(b)
    bilans = np.bincount(w[:, 0], minlength=len(ojciec)) - np.bincount(w[:, 1], minlength=len(ojciec))
    gr = np.array([korzen(i) for i in range(len(ojciec))]); otwarte = np.isin(gr[w[:, 0]], gr[bilans != 0]); z = np.nonzero(~otwarte)[0]
    if not len(z): return e, []
    k = gr[w[z, 0]]; kol = np.argsort(k, kind='stable')
    return e[otwarte], [e[z[q]] for q in np.split(kol, np.nonzero(np.diff(k[kol]))[0] + 1)]


def _wewnatrz(p, e, petle):
    """Czy punkty (y, z) leżą w pełnym przekroju: liczba obrotów obrysu wokół punktu. Nakładające się bryły się sumują."""
    w = np.zeros(len(p))
    def dodaj(i, e):
        for i in np.array_split(i, len(i) * len(e) // 4000000 + 1):
            a, b = e[None, :, 0] - p[i, None], e[None, :, 1] - p[i, None]
            w[i] += np.arctan2(a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0], (a * b).sum(2)).sum(1)
    if len(petle[0]): dodaj(np.arange(len(p)), petle[0])
    for q in petle[1]:
        lo, hi = q.min((0, 1)) - .02, q.max((0, 1)) + .02; i = np.nonzero(((p >= lo) & (p <= hi)).all(1))[0]
        if len(i): dodaj(i, q)
    return np.abs(w) > 1.5 * math.pi


def probki(e):
    """Punkty obrysu co najwyżej 25 m, z końcami. Bez linii wewnątrz pełnego przekroju: ściana z dwóch brył ma w środku
    ich wspólną krawędź, a z zewnątrz jest tą samą ścianą (szczelina do 1 m też się nie liczy)."""
    d = e[:, 1] - e[:, 0]; dl = np.linalg.norm(d, axis=1); n = np.maximum(2, np.ceil(dl / 25).astype(int)); i = np.repeat(np.arange(len(e)), n + 1)
    f = np.concatenate([np.linspace(0, 1, k + 1) for k in n]); f = np.clip(f, np.minimum(.5, .02 / dl)[i], 1 - np.minimum(.5, .02 / dl)[i])
    p = e[i, 0] + d[i] * f[:, None]; no = np.stack([-d[:, 1], d[:, 0]], 1)[i] / dl[i, None]
    # Przesunięcie wzdłuż odcinka sprawia, że próbka przy narożu nie trafia dokładnie w cudzą krawędź.
    petle = _petle(e); return p[~(_wewnatrz(p + no * 1.02, e, petle) & _wewnatrz(p - no * 1.02, e, petle))]


def _odleglosc(p, e):
    """Największa odległość punktów od najbliższego odcinka obrysu [m]. Punkty idą kratkami po 60 m, a kratka bierze tylko
    odcinki, które mogą być najbliższe któremuś z jej punktów: do (odległość najbliższego od środka) + 2 promienie."""
    def odl(q, e):
        d = e[None, :, 1] - e[None, :, 0]; u = np.clip(((q[:, None] - e[None, :, 0]) * d).sum(2) / np.maximum(1e-9, (d * d).sum(2)), 0, 1)
        return np.sqrt(((q[:, None] - e[None, :, 0] - d * u[..., None]) ** 2).sum(2))
    naj = 0.0; _, kr = np.unique(np.floor(p / 60), axis=0, return_inverse=True); kr = kr.reshape(-1); kol = np.argsort(kr, kind='stable')
    for i in np.split(kol, np.nonzero(np.diff(kr[kol]))[0] + 1):
        q = p[i]; sr = (q.min(0) + q.max(0)) / 2; r = float(np.linalg.norm(q - sr, axis=1).max()); d = odl(sr[None], e)[0]; blisko = e[d <= d.min() + 2 * r + .01]
        for w in np.array_split(q, len(q) * len(blisko) // 2000000 + 1): naj = max(naj, float(odl(w, blisko).min(1).max()))
    return naj


STREFY = dict(glowny=lambda y: np.abs(y) < 1000, boczne=lambda y: np.abs(y) > 1255)
def roznica(a, b, strefa=None):
    """Największa odległość obrysów (odcinki, próbki) w obie strony [m]; `strefa` — tylko pas główny albo tylko boczne."""
    naj = 0.0
    for (_, p), (e, _) in ((a, b), (b, a)):
        if strefa: p = p[STREFY[strefa](p[:, 0])]
        if len(p): naj = max(naj, _odleglosc(p, e) if len(e) else math.inf)
    return naj


def styk(v, t, nazwa, bledy, wymagany, graniczna=False):
    """Przekroje obu końców przęsła w X = ±946 mają ten sam obrys z dokładnością 0,5 m. → (opis, True — zgodne, False — błąd, None — część w środku).
    `graniczna`: kotwica między odcinkami albo samo zamknięcie końca — oba końce mogą być różne."""
    lo, hi = v[:, 0].min(), v[:, 0].max()
    if graniczna and hi - lo < DL_PRZESLA and lo > -X_STYKU - .6 and hi < X_STYKU + .6: return 'część graniczna', None
    if not wymagany and hi - lo < DL_PRZESLA and lo > -X_STYKU + .6 and hi < X_STYKU - .6: return 'część wewnątrz przęsła', None
    if abs(lo + X_STYKU) > .6 or abs(hi - X_STYKU) > .6:
        bledy.append(f'„{nazwa}”: ma X {lo:.1f}…{hi:.1f}, powinno −946…946' + (f' (część wewnątrz przęsła nie potrzebuje styku, gdy jest krótsza niż {DL_PRZESLA:.0f} m)' if hi - lo >= DL_PRZESLA and lo > -X_STYKU and hi < X_STYKU else ''))
        return 'zła długość', False
    if graniczna: return 'graniczna: końce mogą się różnić', True
    a, b = obrys(v, t, -X_STYKU), obrys(v, t, X_STYKU)
    if not len(a) or not len(b): bledy.append(f'„{nazwa}”: brak przekroju na styku X = ±946'); return 'brak przekroju', False
    r = roznica((a, probki(a)), (b, probki(b)))
    if r > .5: bledy.append(f'„{nazwa}”: przekroje na styku różnią się o {r:.1f} m'); return f'RÓŻNICA {r:.1f} m', False
    return 'zgodny', True


OBRYSY = {}
def konce_czesci(konce, przekroje, siatka, M, miejsce, grupa, poziom, nazwa, s0, warstwa='', graniczna=False):
    """Dopisuje oba końce części: miejsce na trasie i obrys w ramie jej osi. Części pochylone jak oś lotu mierzymy od osi
    lotu, stojące prosto — od osi pasów bocznych (Z = −3600). Gdzie obie osie się pokrywają, rama jest wspólna."""
    v, t = siatka; x = R_RINGU * math.atan2(M[0, 3], R_RINGU + M[1, 3]); h, p = trasa.os_lotu(trasa.km(miejsce, x))
    if abs(h - Z_TUNELU) < .05 and abs(p) < 1e-5: uklad = 'razem'
    else:
        pochyl = abs(math.asin(max(-1.0, min(1.0, -(M[:3, 2] / np.linalg.norm(M[:3, 2])) @ trasa.rama(miejsce, x, 0, 0.0, 0.0)[:3, 0]))))
        if abs(p) > 1e-4: prosto = pochyl < abs(p) / 2
        else: sr = (M[:3, :3] @ ((v.min(0) + v.max(0)) / 2) + M[:3, 3])[2]; prosto = abs(sr - Z_TUNELU) < abs(sr - h)
        uklad = 'prosto' if prosto else 'os'
    q = wzgledem_osi(miejsce, M, uklad == 'prosto'); kl = (nazwa, *np.round(q[:3, :3].ravel(), 3))
    if kl not in OBRYSY:
        w = v @ q[:3, :3].T; lo, hi = w[:, 0].min(), w[:, 0].max(); OBRYSY[kl] = (lo, hi, obrys(w, t, lo), obrys(w, t, hi))
    lo, hi, _, _ = OBRYSY[kl]
    if hi - lo < 400: return                                                   # drobne części wewnątrz przęsła
    dy, dz = round(float(q[1, 3]), 1), round(float(q[2, 3]), 1)
    for strona, xx in ((0, lo), (1, hi)): konce.append(((grupa, poziom, miejsce, warstwa), s0 + x + q[0, 3] + xx, strona, uklad, (kl, strona, dy, dz), nazwa, graniczna))


ZLOZONE = {}
def _zlozony(zestaw):
    """Obrys i próbki kilku części stojących w jednej płaszczyźnie."""
    if zestaw not in ZLOZONE:
        e = [OBRYSY[kl][2 + strona] + (dy, dz) for kl, strona, dy, dz in zestaw]; e = np.concatenate(e) if e else np.zeros((0, 2, 2))
        ZLOZONE[zestaw] = (e, probki(e) if len(e) else np.zeros((0, 2)))
    return ZLOZONE[zestaw]


def styki_zestawow(konce, przekroje, bledy, ostrz):
    """Na każdej granicy: to, co się na niej kończy, i to, co się zaczyna. Potem warianty o tym samym składzie pasów między sobą.
    Szyny i każde otoczenie są osobnymi grupami: gdzie otoczenie się zmienia, po drugiej stronie nie ma z czym go porównać."""
    grupy, warianty, znane, zgloszone, brzegowe = {}, {}, {}, set(), set()
    for k, s, strona, uklad, wzor, nazwa, graniczna in konce:
        grupy.setdefault(k, []).append((s, strona, uklad, wzor, nazwa))
        if graniczna: brzegowe.add(wzor)
    def r(a, b, strefa=None):
        if (a, b, strefa) not in znane: znane[a, b, strefa] = roznica(_zlozony(a), _zlozony(b), strefa)
        return znane[a, b, strefa]
    def zglos(gr, poz, ile, na, nb, ga, gb, granica, opis):
        if (gr, poz, na, nb, opis, granica) in zgloszone or (gr, poz, nb, na, opis, granica) in zgloszone or na == nb and przekroje.get(na) is False: return
        zgloszone.add((gr, poz, na, nb, opis, granica)); ile = f'o {ile:.1f} m' if np.isfinite(ile) else '(po jednej stronie nic nie ma)'
        gr, war = gr; tekst = f'styk ({gr}{", " + war if war else ""}, poziom {poz}{opis}): „{na}” ({ga}) i „{nb}” ({gb}) różnią się na granicy części {ile}'
        (bledy if granica else ostrz).append(tekst if granica else tekst + '; granica w środku przęsła')
    for (gr, poz, miejsce, war), lista in grupy.items():
        gr = (gr, war); lista.sort(key=lambda q: q[0]); i = 0
        while i < len(lista):
            j = i + 1
            while j < len(lista) and lista[j][0] - lista[i][0] < 1.5: j += 1
            g, s = lista[i:j], lista[i][0]; i = j; nr = round(s / KROK); granica = abs(s - nr * KROK) < 1.5
            strony = [{}, {}]                                                  # [co się tu zaczyna, co się tu kończy]: układ → (obrys, nazwy)
            for _, strona, uklad, wzor, nazwa in g: e = strony[strona].setdefault(uklad, (set(), set())); e[0].add(wzor); e[1].add(nazwa)
            # Koniec zejścia wypada w środku przęsła, a na jego granicy oś jest już płaska: ramy się pokrywają, więc pas główny
            # i boczne z osobnych części składają się w jeden przekrój. Same boczne albo sam główny zostają przy swoim pasie.
            h, p = trasa.os_lotu(s / 1000)
            if abs(h - Z_TUNELU) < .05 and abs(p) < 1e-5:
                strony = [{'razem': tuple(set().union(*(e[k] for e in q.values())) for k in (0, 1))} if len(q) > 1 else q for q in strony]
            strony = [{u: (frozenset(e), ' + '.join(sorted(n))) for u, (e, n) in q.items()} for q in strony]
            gdzie = f'{miejsce}, przęsło {nr}', f'{miejsce}, przęsło {nr - 1}'
            if not granica: gdzie = (f'{miejsce}, km {s / 1000:.2f}',) * 2
            else:
                for q, m in zip(strony, gdzie):
                    for u, (e, n) in q.items():
                        pasy = tuple(k for k, f in STREFY.items() if (f(_zlozony(e)[1][:, 0]) & (np.abs(_zlozony(e)[1][:, 0]) < 1850)).any())
                        if all(przekroje.get(w[0][0]) is not False for w in e) and not e & brzegowe: warianty.setdefault((gr, poz, u, pasy if u == 'razem' else ''), {}).setdefault(e, (n, m))   # część z błędem własnym już zgłoszona
            a, b = strony[1], strony[0]
            if not a or not b: continue
            # Ta sama rama po obu stronach: cały przekrój. Tor płaski obok zejścia albo rampy: tylko wspólny pas.
            for u in set(a) & set(b):
                d = r(a[u][0], b[u][0])
                if d > .5: zglos(gr, poz, d, a[u][1], b[u][1], gdzie[1], gdzie[0], granica, '')
            for x, y, gx, gy in ((a, b, gdzie[1], gdzie[0]), (b, a, gdzie[0], gdzie[1])):
                if 'razem' in x and 'razem' not in y:
                    for u, strefa, opis in (('os', 'glowny', ', pas główny'), ('prosto', 'boczne', ', pasy boczne')):
                        if u in y and (d := r(x['razem'][0], y[u][0], strefa)) > .5: zglos(gr, poz, d, x['razem'][1], y[u][1], gx, gy, granica, opis)
    for (gr, poz, u, pasy), w in warianty.items():
        w = list(w.items())
        for e, (n, m) in w[1:]:
            d = r(w[0][0], e)
            if d > .5: zglos(gr, poz, d, w[0][1][0], n, w[0][1][1], m, True, '')


def _gora(e, y):
    """Górna obwiednia obrysu: najwyższe z w punktach y (nan poza obrysem)."""
    a, b = np.minimum(e[:, 0, 0], e[:, 1, 0]), np.maximum(e[:, 0, 0], e[:, 1, 0]); w = np.full(len(y), np.nan)
    for i in range(len(y)):
        q = e[(a <= y[i]) & (b >= y[i]) & (b - a > 1e-6)]
        if len(q): w[i] = (q[:, 0, 1] + (y[i] - q[:, 0, 0]) / (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])).max()
    return w


def wierzch_szyn(konce, bledy, wynik):
    """Szyny odkryte, w tunelu i na rampie mają różne spody, ale wierzch (po nim jedzie platforma) wszędzie ten sam."""
    wz = {q[4][0]: q[5] for q in konce if q[0][3] == 'szyny'}; y = np.arange(-2895.0, 2896.0, 1.3); gory = [(n, _gora(OBRYSY[kl][2], y)) for kl, n in wz.items()]
    if gory: wynik['wierzch_szyn'] = [n for n, _ in gory]
    for i, (na, a) in enumerate(gory):
        for nb, b in gory[i + 1:]:
            w = np.isfinite(a) & np.isfinite(b); d = np.abs(a - b)[w]
            if len(d) and np.sort(d)[-min(len(d), 3)] > LUZ: k = int(np.nanargmax(np.where(w, np.abs(a - b), np.nan))); bledy.append(f'wierzch szyn: „{na}” i „{nb}” różnią się o {np.abs(a - b)[k]:.1f} m w y {y[k]:.0f}')


# ── Całe przęsło (szyny i otoczenie razem), ekrany, zwrot ścian ──
def _w_wielokacie(p, P):
    """(czy punkty (y, z) leżą w wielokącie P, odległość od jego brzegu)."""
    wew, odl = np.zeros(len(p), bool), np.full(len(p), np.inf)
    for a, b in zip(P, np.roll(P, -1, 0)):
        d = b - a; dl = float(d @ d)
        if dl < 1e-9: continue
        u = np.clip(((p - a) @ d) / dl, 0, 1); odl = np.minimum(odl, np.linalg.norm(p - a - u[:, None] * d, axis=1))
        if a[1] != b[1]: wew ^= ((a[1] > p[:, 1]) != (b[1] > p[:, 1])) & (p[:, 0] < a[0] + (p[:, 1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
    return wew, odl


def _w_klindze(q, P):
    """Jak głęboko trójkąty `q` (n × 3 × 3) wchodzą w klingę o przekroju P: (głębokość, odległość najbliższej części od niej).
    Klinga ma stały przekrój, więc liczy się sam rzut na (y, z). Najpierw wierzchołki i środki; gęste próbki dopiero, gdy nic nie weszło."""
    q = np.unique(np.round(np.concatenate([np.zeros((len(q), 3, 1)), q[:, :, 1:]], 2), 2).reshape(-1, 9), axis=0).reshape(-1, 3, 3); a = np.linspace(0, 1, 5)
    for gesto in (False, True):
        if gesto: q = podziel(q, 25.0); s = np.concatenate([q[:, 0] * i + q[:, 1] * j + q[:, 2] * (1 - i - j) for i in a for j in a if i + j <= 1.001])
        else: s = np.concatenate([q.reshape(-1, 3), q.mean(1)])
        wew, odl = _w_wielokacie(np.unique(s[:, 1:], axis=0), P); g = float(odl[wew].max()) if wew.any() else 0.0
        if g >= .5: break
    return g, float(odl.min())


def cale_przesla(zlozenia, bryla, miejsce, zbadane, bledy, ostrz):
    """Każdy inny zestaw części stojących na jednym przęśle: czy otoczenie trzyma klingi i czy posadzka tunelu nie ma dziur."""
    for nr, czesci in sorted(zlozenia.items()):
        rodzaj = next((r for _, _, _, _, r, s in czesci if s), None); otoczenie = [c for c in czesci if not c[5]]
        # Drobne części pojedyncze (prąd, oczy) nie zmieniają ani podpór, ani podłogi.
        klucz = (rodzaj, frozenset((n, tuple(np.round(q[:3].ravel(), 1))) for n, _, t, q, _, _ in czesci if len(t) > 100))
        if rodzaj is None or not otoczenie or klucz in zbadane: continue
        zbadane.add(klucz); kto = f'{miejsce}, przęsło {nr}, „' + '” + „'.join(sorted({c[0] for c in otoczenie if len(c[2]) > 100} or {c[0] for c in otoczenie})) + '”'
        swiat = [(v @ q[:3, :3].T + q[:3, 3], t) for _, v, t, q, _, s in czesci]; dl = [s for *_, s in czesci]
        if bryla:
            p = np.concatenate([w[t] for (w, t), s in zip(swiat, dl) if not s])
            for k, P in bryla.items():
                if k == dict(tunel='glowna', rampa='glowna').get(rodzaj, 'glowna_tunel') or rodzaj == 'rampa' and k.startswith('glowna'): continue
                P = np.asarray(P, float); lo, hi = P.min(0) - 60, P.max(0) + 60; q = p[((p[:, :, 1:].max(1) > lo) & (p[:, :, 1:].min(1) < hi)).all(1)]
                if not len(q): bledy.append(f'{kto}: klingi „{k}” nic nie trzyma (najbliższa część otoczenia dalej niż 60 m)'); continue
                g, d = _w_klindze(q, P)
                if g < .5 and not (k == 'glowna_tunel' and d < .3): bledy.append(f'{kto}: klingi „{k}” nic nie trzyma: ' + (f'otoczenie wchodzi w nią tylko {g:.2f} m' if g else f'najbliższa część otoczenia kończy się {d:.1f} m od niej'))
        if rodzaj in ('tunel', 'rampa'):
            from mathutils.bvhtree import BVHTree
            n = np.cumsum([0] + [len(w) for w, _ in swiat]); drz = BVHTree.FromPolygons(np.concatenate([w for w, _ in swiat]).tolist(), np.concatenate([t + i for (_, t), i in zip(swiat, n)]).tolist())
            xs = np.linspace(-925.3, 924.6, 38).tolist(); ys = np.arange(-2198.37, 2199.0, 4.0); ys = ys if rodzaj == 'tunel' else ys[np.abs(ys) > 1250]
            def pusto(y): return sum(1 for x in xs if (h := drz.ray_cast((x, y, -200.0), (0, 0, -1)))[0] is None or h[0].z < -800)
            gr = []
            for y in (q for q in ys.tolist() if pusto(q) > 2):
                if gr and y - gr[-1][-1] < 9: gr[-1].append(y)
                else: gr.append([y])
            opis = {True: [], False: []}                                       # szeroka dziura to błąd, włosowa szczelina — ostrzeżenie
            for g in gr:
                w = [(y, n) for y in np.arange(g[0] - 4, g[-1] + 4.01, .5).tolist() if (n := pusto(y)) > 2]; szer = .5 * len(w)
                opis[szer >= 3].append(f'y {w[0][0]:.0f}…{w[-1][0]:.0f} (ok. {szer:.1f} m, {max(n for _, n in w) / len(xs):.0%} długości)')
            for duza, q in opis.items():
                if q: (bledy if duza else ostrz).append(f'{kto}: ' + ('dziury' if duza else 'włosowe szczeliny') + ' w posadzce: ' + ', '.join(q[:6]) + (f' i {len(q) - 6} dalszych' if len(q) > 6 else ''))


def ekran(me, v, t, alfa):
    """Błędy powierzchni na ekran propagandy (kontrakt, „Powierzchnie na ekrany”)."""
    wyn = []; p = v[t]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); pole = np.linalg.norm(n, axis=1); ok = pole > 1e-3; p, n = p[ok], n[ok] / pole[ok, None]
    if alfa is not None and any((np.abs(alfa - k) < 3e-4).any() for k, _ in baza.M.SZKLA.values()): wyn.append('w części ekranu jest szyba; ekran to jeden arkusz, szyba należy do otoczenia')
    sr = p.mean(1); zle = (np.abs(sr[:, 1]) > 200) & (sr[:, 1] * n[:, 1] > 0)
    if zle.any(): wyn.append(f'{int(zle.sum())} trójkątów ekranu licem od toru')
    if not me.uv_layers: return wyn + ['brak UV na ekranie']
    q = np.empty(2 * len(me.loops), np.float32); (me.uv_layers.active or me.uv_layers[0]).uv.foreach_get('vector', q); l = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('loops', l)
    uv = q.reshape(-1, 2).astype(float)[l.reshape(-1, 3)][ok]; e1, e2, d1, d2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0], uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; wyz = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    if (np.abs(wyz) < 1e-9).any(): return wyn + ['UV ekranu ma trójkąty bez powierzchni']
    du, dv = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / wyz[:, None], (e2 * d1[:, :1] - e1 * d2[:, :1]) / wyz[:, None]
    skala = np.linalg.norm(du, axis=1); prawo = np.cross(-n, (0, 0, 1.0))
    if np.abs(skala - 1).max() > .05: wyn.append(f'U ekranu nie jest w metrach (jednostka ma {skala.min():.2f}…{skala.max():.2f} m)')
    if ((du * prawo).sum(1) <= 0).any(): wyn.append('U ekranu biegnie przeciwnie do czytania: napisy wyjdą lustrzane')
    if (dv[:, 2] >= 0).any(): wyn.append('V ekranu jest odwrócone: w Blenderze na dole ma być 1, na górze 0 (eksport glTF odwraca V)')
    if abs(uv[..., 1].min()) > .02 or abs(uv[..., 1].max() - 1) > .02: wyn.append(f'V ekranu ma zakres {uv[..., 1].min():.2f}…{uv[..., 1].max():.2f}, powinno 0…1')
    return wyn


def _spojne(n, e):
    """Numer spójnej części dla każdego z `n` węzłów grafu o krawędziach `e`."""
    p = np.arange(n)
    while True:
        a, b = p[e[:, 0]], p[e[:, 1]]; m = np.minimum(a, b); q = p.copy()
        for i in (e[:, 0], e[:, 1], a, b): np.minimum.at(q, i, m)
        q = q[q]
        if (q == p).all(): return p
        p = q


def wywrocone(v, t):
    """Bryły o ujemnej objętości: → (trójkątów, brył, pudło największej). Otwarta rura też się liczy, gdy jej otwory są małe wobec
    powierzchni; pojedyncze ściany i wnęki nie mają zwrotu, a obudowa na całą długość przęsła ma prawo patrzeć do środka."""
    _, w = np.unique(np.round(v, 2), axis=0, return_inverse=True); T = w.reshape(-1)[t]; ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); T, p = T[ok], v[t[ok]]
    if not len(T): return 0, 0, None
    n = int(T.max()) + 1; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); kon = np.concatenate([p[:, [0, 1]], p[:, [1, 2]], p[:, [2, 0]]]); czesc = _spojne(n, e); c = czesc[T[:, 0]]
    ile = np.bincount(c, minlength=n); sr = np.stack([np.bincount(c, p.mean(1)[:, k], n) for k in range(3)], 1) / np.maximum(ile, 1)[:, None]
    def objetosc(p, c): q = p - sr[c][:, None]; return np.bincount(c, np.einsum('ij,ij->i', q[:, 0], np.cross(q[:, 1], q[:, 2])) / 6, n), np.bincount(c, np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2, n)
    obj, pole = objetosc(p, c); wolna = ~np.isin(e[:, 0].astype(np.int64) * n + e[:, 1], e[:, 1].astype(np.int64) * n + e[:, 0]); denka = np.zeros(n); niejasne = np.zeros(n, bool)
    if wolna.any():                                                          # denka: wachlarz od środka każdej pętli brzegu
        eb, kb = e[wolna], kon[wolna]; g = _spojne(n, eb)[eb[:, 0]]; il = np.maximum(np.bincount(g, minlength=n), 1); s = np.stack([np.bincount(g, kb.mean(1)[:, k], n) for k in range(3)], 1) / il[:, None]
        o, denka = objetosc(np.stack([kb[:, 1], kb[:, 0], s[g]], 1), czesc[eb[:, 0]]); obj = obj + o
        niejasne[czesc[np.bincount(eb[:, 0], minlength=n) != np.bincount(eb[:, 1], minlength=n)]] = True      # brzeg nie tworzy pętli: bryły stykają się krawędzią płyty, zwrotu nie da się orzec
    lo, hi = np.full(n, np.inf), np.full(n, -np.inf); np.minimum.at(lo, c, p[:, :, 0].min(1)); np.maximum.at(hi, c, p[:, :, 0].max(1))
    zle = np.nonzero((obj < -1) & ~niejasne & ((denka == 0) | (denka < .12 * pole) & (hi - lo < DL_PRZESLA)))[0]
    if not len(zle): return 0, 0, None
    q = p[c == zle[np.argmin(obj[zle])]].reshape(-1, 3); return int(ile[zle].sum()), len(zle), ', '.join(f'{o} {a:.0f}…{b:.0f}' for o, a, b in zip('xyz', q.min(0), q.max(0)))


# ── Powierzchnie tyłem do widza: promienie z miejsc kamery ──
KADR_GESTY, KADR_RZADKI, KADR_WOLNY = (160, 90), (96, 54), (48, 27)      # promieni w kadrze: nazwany kadr gry, przelot, kamera wokół okrętu
ZAKRES_PROMIENI = 60000.0                            # dalej ściana ma mniej niż piksel [m]


class Sciany:
    """Wszystko, co stoi w miejscu, jako drzewa siatek i ich położenia. Promień liczy się w układzie siatki, więc platforma odbita
    w X (pas pod prąd) ma ten sam zwrot co wzór, tak jak w grze."""
    def __init__(self, miejsce): self.miejsce, self.wzory, self.lista, self.nazwy, self.promieni, self.miejsc = miejsce, {}, [], {}, 0, 0

    def dodaj(self, wz, me, M, nazwa=None, ruch=False):
        """`nazwa` None — zasłona (kadłub miasta): zatrzymuje promień, ale sama nie jest sprawdzana."""
        if wz.name not in self.wzory: v, t = siatka_wzoru(me); alfa = kody_barw(me); self._wzor(wz.name, v, t, alfa, nazwa is not None and alfa is not None, ruch)
        self._wstaw(wz.name, M)

    def _wzor(self, k, v, t, alfa, nasza, ruch):
        from mathutils.bvhtree import BVHTree
        szklo = np.any([np.abs(alfa[t[:, 0]] - kod) < 3e-4 for kod, _ in baza.M.SZKLA.values()], 0) if alfa is not None and len(t) else np.zeros(len(t), bool)      # szyba: promień leci dalej
        drzewo = lambda t: BVHTree.FromPolygons(v.tolist(), t.tolist(), all_triangles=True) if len(t) else None
        self.wzory[k] = dict(szyby=drzewo(t[szklo]), v=v, t=t[~szklo], alfa=alfa, nasza=nasza, ruch=ruch, lo=v.min(0), hi=v.max(0), drzewo=drzewo(t[~szklo])) if len(t) and not szklo.all() else None

    def _wstaw(self, k, M):
        w = self.wzory[k]
        if w is None: return
        if abs(w['hi'][0] - X_STYKU) < 1 and abs(w['lo'][0] + X_STYKU) < 1: M = M.copy(); M[:3, 0] *= 1 + .6 / X_STYKU      # sztywne przęsła na łuku rozchodzą się od kosmosu o niecały metr; ta szpara to nie błąd zwrotu
        Q = np.linalg.inv(M); sr = M[:3, :3] @ ((w['lo'] + w['hi']) / 2) + M[:3, 3]
        self.lista.append((k, M, Q, sr, float(np.linalg.norm((w['hi'] - w['lo']) / 2 * np.linalg.norm(M[:3, :3], axis=0)))))

    def wolne(self, o, d, dl):
        """Czy na odcinku nie ma ściany ani szyby: kamera przez nie nie przechodzi."""
        from mathutils import Vector
        if self.strzal(o, d[None], dl)[1][0] >= 0: return False
        for k, M, Q, sr, r in self.lista:
            if (s := self.wzory[k]['szyby']) and float(np.linalg.norm(sr - o)) < r + dl and s.ray_cast(Vector(Q[:3, :3] @ o + Q[:3, 3]), Vector(Q[:3, :3] @ d), dl)[0] is not None: return False
        return True

    def strzal(self, o, D, daleko=ZAKRES_PROMIENI):
        """Pierwsze trafienia promieni z punktu `o` w kierunkach `D` (n × 3): (odległość, numer w liście, trójkąt, czy tyłem)."""
        from mathutils import Vector
        n = len(D); naj, kto, tr, tyl = np.full(n, daleko), np.full(n, -1), np.full(n, -1), np.zeros(n, bool); self.promieni += n
        os = D.mean(0); d = np.linalg.norm(os); os = os / max(d, 1e-9); rozw = math.acos(max(-1.0, min(1.0, float((D @ os).min())))) if d > .2 else math.pi; kand = []
        for nr, (k, M, Q, sr, r) in enumerate(self.lista):
            q = sr - o; dl = float(np.linalg.norm(q))
            if dl - r > daleko or dl > r and math.acos(max(-1.0, min(1.0, float(q @ os) / dl))) - math.asin(r / dl) > rozw: continue
            w = self.wzory[k]; ol = Q[:3, :3] @ o + Q[:3, 3]; Dl = D @ Q[:3, :3].T
            with np.errstate(divide='ignore', invalid='ignore'): a, b = (w['lo'] - .1 - ol) / Dl, (w['hi'] + .1 - ol) / Dl
            t0, t1 = np.fmax.reduce(np.fmin(a, b), 1), np.fmin.reduce(np.fmax(a, b), 1); i = np.nonzero((t1 >= t0) & (t1 > 0) & (t0 < naj))[0]
            if len(i): kand.append((float(max(0, t0[i].min())), nr, i, np.maximum(t0[i], 0), Vector(ol), Dl))
        for _, nr, i, t0, ol, Dl in sorted(kand, key=lambda q: q[0]):
            drzewo = self.wzory[self.lista[nr][0]]['drzewo'].ray_cast; j = i[t0 < naj[i]]
            for r, d in zip(j.tolist(), Dl[j].tolist()):
                h = drzewo(ol, d, naj[r])
                if h[0] is not None and h[3] < naj[r]: naj[r], kto[r], tr[r], tyl[r] = h[3], nr, h[2], h[1][0] * d[0] + h[1][1] * d[1] + h[1][2] * d[2] > 0
        return naj, kto, tr, tyl

    def _zaslona(self, wz, me, M):
        """Kadłub albo przęsło miasta: gdy sięga w wycięcie koncepcji, wchodzi do drzewa już bez wyciętego kawałka."""
        v, t = siatka_wzoru(me)
        if not len(t): return
        p = v @ M[:3, :3].T + M[:3, 3]; x = R_RINGU * np.arctan2(p[:, 0], R_RINGU + p[:, 1]); q = np.stack([x, np.sqrt(p[:, 0] ** 2 + (R_RINGU + p[:, 1]) ** 2) - R_RINGU, p[:, 2]], 1); lo, hi = q.min(0), q.max(0)
        if not any(lo[0] < b[1] and hi[0] > b[0] and lo[1] < b[3] and hi[1] > b[2] and lo[2] < max(b[5], b[7]) and hi[2] > min(b[4], b[6]) for b in baza.S.pudla): return self.dodaj(wz, me, M)
        r = bez_wyciec(q[t], baza.S.pudla)[0].reshape(-1, 3); a = r[:, 0] / R_RINGU; r = np.stack([(R_RINGU + r[:, 1]) * np.sin(a), (R_RINGU + r[:, 1]) * np.cos(a) - R_RINGU, r[:, 2]], 1)
        if len(r): k = f'zasłona {len(self.wzory)}'; self._wzor(k, r, np.arange(len(r)).reshape(-1, 3), None, False, False); self._wstaw(k, np.eye(4))

    def zlicz(self, o, D, klasa, skad, wynik):
        """Dopisuje do `wynik` trafienia w tylną stronę. Nie liczą się: arkusz dwustronny (w tym samym miejscu albo najdalej metr dalej
        stoi druga ściana, przodem do widza, licząc w poprzek ściany) i promień, który po drgnięciu o 3 cm trafia już przodem (styk krawędzi)."""
        naj, kto, tr, tyl = self.strzal(o, D); nasze = np.array([self.wzory[k]['nasza'] for k, *_ in self.lista] + [False])
        for r in np.nonzero(tyl & nasze[kto])[0].tolist():
            d = D[r]; z0 = max(0.0, naj[r] - 20); a, b, c, e = self.strzal(o + d * z0, d[None], 40.0)      # z kilku kilometrów trafienie bywa o 2 m niedokładne: jeszcze raz z bliska
            if b[0] < 0 or not e[0] or not nasze[b[0]]: continue
            naj[r], kto[r], tr[r] = z0 + a[0], b[0], c[0]; k, M, Q, *_ = self.lista[kto[r]]; p = Q[:3, :3] @ (o + d * naj[r]) + Q[:3, 3]; dl = Q[:3, :3] @ d
            skos = abs(float(self._normalna(k, int(tr[r])) @ dl))
            if w_styku(p, self.wzory[k]) or skos < .03 or self._dwustronny(k, p, dl): continue
            bok = np.cross(d, (0, 0, 1.0) if abs(d[2]) < .9 else (1.0, 0, 0)); bok = bok / np.linalg.norm(bok) * .03
            a, b, _, e = self.strzal(o + d * (naj[r] + .002), d[None], min(20.0, 1 / skos))
            if b[0] >= 0 and not e[0]: continue
            if not all(self.strzal(o + s * bok + d * max(0.0, naj[r] - 5), d[None], 10.0)[3][0] for s in (-1, 1)): continue
            w = wynik.setdefault((self.nazwy.get(k, k), k), dict(wzor=self.wzory[k], trafienia=[]))
            w['trafienia'].append((klasa, skad, int(tr[r]), *p, len(D), self._podglad(o, d, naj[r]), [round(float(q), 4) for q in o] + [round(float(q), 8) for q in d]))

    def _dwustronny(self, k, p, dl):
        """Czy w tym samym punkcie leży druga ściana, przodem do widza. Liczone wprost, bo `find_nearest_range` gubi trójkąty wąskie i długie na całe przęsło."""
        w = self.wzory[k]
        if 'pudla' not in w: q = w['v'][w['t']]; w['pudla'] = q.min(1) - .05, q.max(1) + .05
        for i in np.nonzero((w['pudla'][0] <= p).all(1) & (w['pudla'][1] >= p).all(1))[0].tolist():
            n = self._normalna(k, i); a, b, c = w['v'][w['t'][i]].astype(float)
            if n @ dl < -1e-3 and abs(n @ (p - a)) < .03 and all(np.cross(t - s, p - s) @ n > -.05 * np.linalg.norm(t - s) for s, t in ((a, b), (b, c), (c, a))): return True
        return False

    def _normalna(self, k, tr):
        w = self.wzory[k]; a, b, c = w['v'][w['t'][tr]]; n = np.cross(b - a, c - a); return n / max(1e-12, np.linalg.norm(n))

    def _podglad(self, o, d, dl):
        """Parametry `render.py widok=zblizenie`, które pokażą trafione miejsce wzdłuż tego samego promienia."""
        def p(q): return f'{R_RINGU * math.atan2(q[0], R_RINGU + q[1]):.0f},{math.hypot(q[0], R_RINGU + q[1]) - R_RINGU:.0f},{q[2] - Z_TUNELU:.0f}'
        return f'm={self.miejsce} oko={p(o + d * max(0.0, dl - 300))} cel={p(o + d * dl)} fov=40'

    def sprawdz(self, wynik, zbadane):
        """Nazwane kadry gry; przelot kamery gry, osie pasów i kamera wokół okrętu przy każdym przęśle, którego zestaw części się nie powtórzył."""
        if 'Baza' in bpy.data.collections:                                    # kadłub i przęsła miasta zasłaniają to, co za nimi
            obce = {o.name for o in bpy.data.collections['Baza'].all_objects}
            for i in bpy.context.evaluated_depsgraph_get().object_instances:
                rodzic = i.parent.original if i.is_instance and i.parent else None
                if i.object.type == 'MESH' and (rodzic.name if rodzic else i.object.original.name) in obce and not (i.is_instance and rodzic is None): self._zaslona(i.object.original, i.object.data, np.array(i.matrix_world, float))
        mj = self.miejsce
        for n in trasa.WIDOKI + trasa.WIDOKI_DODATKOWE:
            k = trasa.widok(n)
            if k['miejsce'] == mj and 'orto' not in k and k['fov'] == trasa.FOV_GRY: self.zlicz(k['oko'], _kadr(k, KADR_GESTY), 'kadr gry', n, wynik)
        if arg.get('promienie') == 'kadry': return
        s0 = trasa.MIEJSCA[mj] * 1000; zest, platf, kres = {}, {}, [np.inf, -np.inf]
        for k, M, _, sr, r in self.lista:
            w = self.wzory[k]; n = self.nazwy.get(k, k)
            if not w['nasza']: continue
            if w['ruch']: platf.setdefault(n, (M, r)); continue
            a, d = R_RINGU * math.atan2(sr[0], R_RINGU + sr[1]), float((w['hi'] - w['lo'])[0] / 2 * np.linalg.norm(M[:3, 0])); kres = [min(kres[0], a - d), max(kres[1], a + d)]
            od, do = math.floor((s0 + a - d) / KROK + .02), math.floor((s0 + a + d) / KROK - .02)      # rampa i czoło zajmują wiele przęseł, każde inne
            for nr in range(od, max(od, do) + 1): zest.setdefault(nr, set()).add((n, nr) if do > od else n)
        # Szyny kończą się tam, gdzie kończy się miejsce, więc zza ich końca widać puste wnętrze. W grze tor biegnie dalej: takich miejsc nie ma.
        def oko(p, D, *q):
            if kres[0] < R_RINGU * math.atan2(p[0], R_RINGU + p[1]) < kres[1]: self.zlicz(p, D, *q, wynik)
        def wokol(p, m, R, el_, az_, kto):
            for el in el_:
                for az in az_:
                    e, a = math.radians(el), math.radians(az); d = m @ (math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))
                    if not self.wolne(p + d * R * .3, d, R * .7): continue             # oko za ścianą: kamera tam nie wejdzie
                    oko(p + d * R, _kadr(trasa.z_punktu(p + d * R, p, 50.0), KADR_WOLNY), 'wokół', f'{kto}, {az}° / {el}°')
        ile = int(arg['promienie']) if arg.get('promienie', '').isdigit() else 1      # ile razy oglądać to samo przęsło, za każdym razem z innych miejsc
        for nr, z in sorted(zest.items()):
            if (n := zbadane.get(z := frozenset(z), 0)) >= ile: continue
            x = (nr + .5) * KROK - s0
            if not kres[0] + 3300 < x < kres[1] - 3300 and nr not in (160, 857, 858): continue
            zbadane[z] = n + 1; self.miejsc += 1; los = np.random.default_rng(nr); st = trasa.STROP_TUNELU if nr >= 858 or nr < 160 else 650.0; kto = f'przęsło {nr}'; m = trasa.rama(mj, x)
            for dx in (los.uniform(-900, 900), los.uniform(1500, 2900)): k = trasa.kamera_gry(mj, x + dx, strop=st); oko(k['oko'], _kadr(k, KADR_RZADKI), 'przelot', kto)
            for y in (-1550.0, 0.0, 1550.0): dx = los.uniform(-900, 900); oko((trasa.rama(mj, x + dx) @ (0, 0, 60, 1))[:3] if y == 0 else trasa.punkt(x + dx, y, Z_TUNELU + 60.0), KULA, 'z pasa', f'{kto}, y {y:.0f}')
            wokol(m[:3, 3] + m[:3, 2] * 100, m[:3, :3], 3250.0, (-35, 5, 40, 75) if nr < 858 else (-9, 5, 25), [round(a + los.uniform(-20, 20)) for a in range(0, 360, 45)], kto)
        for n, (M, r) in platf.items():                                          # platformy i światło cewek: każda raz, z bliska dookoła
            if n in zbadane: continue
            zbadane[n] = 1; m = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0)
            for j in range(ile): wokol(M[:3, 3], m, max(500.0, r * 1.5), (-30 + 7 * j, 10 + 5 * j, 45 + 8 * j), range(j * 11, 360, 45), n)


def w_styku(p, w):
    """Trafienie w ostatni metr przęsła: sąsiednie sztywne przęsła rozchodzą się tam na łuku ringu, a zwrot ściany nie ma z tym nic wspólnego."""
    return abs(w['hi'][0] - X_STYKU) < 1 and abs(w['lo'][0] + X_STYKU) < 1 and abs(abs(p[0]) - X_STYKU) < 1.3


def _kadr(k, siatka):
    """Kierunki promieni przez środki pól siatki kadru 16 : 9."""
    f = np.asarray(k['przod'], float); r = np.cross(f, k['gora']); r /= np.linalg.norm(r); u = np.cross(r, f); t = math.tan(math.radians(k['fov'] / 2)); n, m = siatka
    a, b = np.meshgrid(((np.arange(n) + .5) / n * 2 - 1) * t * 16 / 9, ((np.arange(m) + .5) / m * 2 - 1) * t); d = f + a.reshape(-1, 1) * r + b.reshape(-1, 1) * u
    return d / np.linalg.norm(d, axis=1, keepdims=True)


_i = np.arange(2500) + .5; _f = np.arccos(1 - 2 * _i / 2500); _g = math.pi * (1 + 5 ** .5) * _i
KULA = np.stack([np.cos(_g) * np.sin(_f), np.sin(_g) * np.sin(_f), np.cos(_f)], 1)      # równomierne kierunki dookoła


def opis_tylem(wynik, ostrz):
    """Trafienia w tylną stronę zebrane w spójne kawałki siatki → lista do json i po jednym ostrzeżeniu na część."""
    wyn = {}
    for (nazwa, _), e in wynik.items():
        w = e['wzor']; v, t = w['v'], w['t']; _, q = np.unique(np.round(v, 2), axis=0, return_inverse=True); T = q.reshape(-1)[t]; c = _spojne(int(T.max()) + 1, np.concatenate([T[:, [0, 1]], T[:, [1, 2]]]))[T[:, 0]]
        gr = {}
        for h in e['trafienia']: gr.setdefault(int(c[h[2]]), []).append(h)
        lista = wyn.setdefault(nazwa, [])
        for k, h in gr.items():
            p = v[t[np.unique([q[2] for q in h])]]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]).sum(0); n = n / max(1e-9, np.linalg.norm(n)); u = np.array([q[3:6] for q in h]); klasy = {}
            for q in h: klasy[q[0]] = klasy.get(q[0], 0) + 1
            lista.append(dict(promieni=len(h), klasy=klasy, skad=sorted({q[1] for q in h})[:4], kadru=round(100 * max(sum(1 for q in h if q[1] == s) / q_[6] for q_ in h for s in (q_[1],)), 3), lo=[round(float(a), 1) for a in u.min(0)], hi=[round(float(a), 1) for a in u.max(0)],
                normalna=[round(float(a), 2) for a in n], kod=round(float(w['alfa'][t[h[0][2], 0]]), 3), trojkatow=int((c == k).sum()), przyklad=h[0][2], podglad=h[0][7], promien=h[0][8]))
        lista.sort(key=lambda q: -q['promieni'])
    for nazwa, l in sorted(wyn.items(), key=lambda q: -sum(e['promieni'] for e in q[1])):
        if (ile := sum(e['promieni'] for e in l)) < 3: continue
        e = l[0]; ostrz.append(f'„{nazwa}”: {ile} promieni kamery trafia w tylną stronę ściany w {len(l)} miejscach (gra jej nie narysuje: dziura albo widok na wylot); najwięcej w ' + ', '.join(f'{o} {a:.0f}…{b:.0f}' for o, a, b in zip('xyz', e['lo'], e['hi'])) + f", {', '.join(e['klasy'])}: {e['skad'][0]}")
    return wyn


def poza(q, dol, miejsce, nazwa, kadl):
    """Geometria w głębi miasta: pod spodem kadłuba albo w ścianie kanału (ponad dnem kanału, poniżej pokładu)."""
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    glab = {'koniec_a': x < -1500, 'czolo_b': x > 1500, 'centrum': np.ones(len(x), bool), 'tunel_b': np.ones(len(x), bool)}.get(miejsce)
    if glab is None: return
    for x0, x1, y0, y1, za0, zb0, za1, zb1 in baza.S.pudla[baza.S.stale:]:
        t = (x - x0) / max(1, x1 - x0)
        glab = glab & ~((x >= x0 - 1) & (x <= x1 + 1) & (y >= y0 - 1) & (y <= y1 + 1) & (z >= za0 + t * (za1 - za0) - 1) & (z <= zb0 + t * (zb1 - zb0) + 1))
    if not glab.any(): return
    d = dol(y[glab]); pod = np.where(np.isfinite(d), d - z[glab], 0)
    if pod.max() > LUZ: kadl[nazwa] = f'wystaje {pod.max():.0f} m pod spód kadłuba'
    sc = glab & (np.abs(y) > 1545) & (np.abs(y) < 1940) & (z > -2100) & (z < -860)
    if sc.any(): kadl[nazwa] = (kadl.get(nazwa, '') + f' wchodzi {np.abs(y[sc]).max() - 1540:.0f} m w ścianę kanału').strip()


main()
