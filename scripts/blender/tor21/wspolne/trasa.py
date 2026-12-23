# TRASA I KADRY TORU 21 — czysty Python z numpy, bez bpy (używają go baza, render, kontrola i koncepcje).
# Układ miejsca: początek na osi ringu w punkcie zaczepienia, +X styczna w kierunku lotu, +Y od planety, +Z góra, metry.
# „x” to droga po łuku od punktu zaczepienia, „y” odległość od osi ringu; `punkt(x, y, z)` daje współrzędne sceny.
import math
import numpy as np

R_RINGU = 6025000.0
R_PLANETY = 5675000.0
LICZBA_PRZESEL = 20009
KROK = 37856191.47575701 / LICZBA_PRZESEL            # przęsło ringu [m]
OKRES = 36860.94593549855                            # okres miasta [m]
# Krawędzie miast leżą na granicach przęseł (całkowite wielokrotności KROK), między okrągłymi osiedlami planu.
KM_A, KM_B, KM_KORONY = 160 * KROK / 1000, 858 * KROK / 1000, 1900.1177188603904
KM_ZEJSCIA = (KM_A, KM_A + 60.0)                     # oś lotu 0 → −3600
KM_RAMPY = (997 * KROK / 1000, KM_KORONY)            # oś lotu −3600 → 0
Z_TUNELU = -3600.0
# przedmiescie, fabryka i podejscie — odkryty tor bez danych miasta, w środku trzech odcinków wybranej trasy (koncepcje/trasa/odcinki.py);
# tunel_b — tunel przy pełnej prędkości, sam kadłub bez miasta (dane „centrum” zaczynają się dopiero 60 km przed Koroną).
MIEJSCA = {'koniec_a': KM_A, 'przedmiescie': 405.0, 'odkryty': 1000.0, 'fabryka': 858.0, 'podejscie': 1520.0, 'czolo_b': KM_B, 'tunel_b': 1834.0, 'centrum': KM_KORONY}
MIEJSCA_BAZOWE = ('koniec_a', 'odkryty', 'czolo_b', 'centrum')   # dla koncepcji, która nie podaje własnej listy `MIEJSCA`
SKRAJNIA = dict(y=1000.0, dol=-450.0, gora=700.0)    # względem osi lotu, w ramie toru
X_STYKU = 946.0                                      # połowa przęsła toru
X_RAMPY = (KM_RAMPY[0] - KM_KORONY) * 1000           # początek rampy w miejscu „centrum” [m]

# Pasy ruchu (kontrakt): oś Y, zwrot lotu; boczne biegną prosto na Z_TUNELU przez cały ring.
PASY = dict(glowny=(0.0, 1), wewnetrzny=(-1550.0, 1), zewnetrzny=(1550.0, -1))
SKRAJNIA_PASA = dict(y=300.0, dol=-250.0, gora=300.0)   # względem osi pasa bocznego
BOK_TORU = 2900.0                                    # konstrukcja toru: |Y| najwyżej tyle
PLATFORMY = dict(duza=dict(x=1900.0, y=900.0, dol=-450.0, gora=120.0), mala=dict(x=640.0, y=360.0, dol=-250.0, gora=300.0))
# Jasność obrazu po tonowaniu (piksele PNG 0–1, wagi Rec. 709): średnia i udział pikseli prawie czarnych.
# `widoki` mierzy kontrola każdej koncepcji, `dodatkowe` — tylko tej, która wpisze je u siebie w WIDOKI_JASNOSCI.
JASNOSC = dict(srednia=.16, ciemny=.03, udzial=.30, widoki=('tunel', 'rampa'), dodatkowe=('tunel_szybki',))


def os_tab(s_km):
    """Oś lotu wektorowo: (wysokość [m], pochylenie [rad], dodatnie = wznoszenie)."""
    s = np.asarray(s_km, float)
    (a0, a1), (b0, b1) = KM_ZEJSCIA, KM_RAMPY
    t1, t2 = np.clip((s - a0) / (a1 - a0), 0, 1), np.clip((s - b0) / (b1 - b0), 0, 1)
    h = Z_TUNELU * (t1 * t1 * (3 - 2 * t1) - t2 * t2 * (3 - 2 * t2))
    n = Z_TUNELU * 6 * (t1 * (1 - t1) / ((a1 - a0) * 1000) - t2 * (1 - t2) / ((b1 - b0) * 1000))
    return h, np.arctan(n)


def predkosc(s_km):
    """Prędkość lotu [m/s] w kilometrze trasy, lustro `RUCH_TORU` z trasa21.js: wyrzutnia do 4 km/s przy Bramie, rozpęd do 30 km/s na zejściu, kopy przy kotwicach 239 (do 60)
    i 509 (do 90), hamowanie przed miastem do 26, w tunelu na ostatnich 89 km do 2,5, na rampie do 0,5 km/s."""
    s = float(s_km); odc = lambda v0, v1, a, b: math.sqrt(v0 * v0 + (v1 * v1 - v0 * v0) * min(1, max(0, (s - a) / (b - a))))
    k1, k2, h = (n * 1.891958 for n in (239, 509, 851))
    if s <= KM_A: return odc(0, 4000, KM_A - 2.96, KM_A)
    if s <= k1: return odc(4000, 30000, KM_A, KM_A + 61.4)
    if s <= k2: return odc(30000, 60000, k1, k1 + 125)
    if s <= h: return min(odc(60000, 90000, k2, k2 + 205), 26000 + 64000 * (h - s) / 150)
    if s <= KM_RAMPY[0]: return odc(26000, 2500, KM_RAMPY[0] - 89, KM_RAMPY[0])
    return odc(2500, 500, *KM_RAMPY)


def os_lotu(s_km):
    """Oś lotu w kilometrze trasy: (wysokość [m], pochylenie [rad], dodatnie = wznoszenie)."""
    h, p = os_tab(s_km)
    return float(h), float(p)


def km(miejsce, x):
    return MIEJSCA[miejsce] + x / 1000


def punkt(x, y=0.0, z=0.0):
    a = x / R_RINGU
    return np.array([(R_RINGU + y) * math.sin(a), -2 * R_RINGU * math.sin(a / 2) ** 2 + y * math.cos(a), z])


def rama(miejsce, x, y=0.0, z=None, pochylenie=None):
    """Macierz 4 × 4 ramy toru w punkcie trasy: kolumny = przód (z pochyleniem osi), od planety, góra. z=None → oś lotu."""
    h, p = os_lotu(km(miejsce, x))
    if z is not None: h = z
    if pochylenie is not None: p = pochylenie
    a = x / R_RINGU
    t, n = np.array([math.cos(a), -math.sin(a), 0]), np.array([math.sin(a), math.cos(a), 0])
    m = np.eye(4)
    m[:3, 0] = t * math.cos(p) + np.array([0, 0, math.sin(p)])
    m[:3, 1] = n
    m[:3, 2] = -t * math.sin(p) + np.array([0, 0, math.cos(p)])
    m[:3, 3] = punkt(x, y, h)
    return m


# ── Kamera gry: ustalony stan `stepCameraRigRing` (src/game/cameraRig.js) ──
FOV_GRY = 50.0
def ramie_kamery(ciasno=1.0, strop=650.0, kadr=None, skret=0.0, viewH=1080.0, zoom=0.225, polowa=None, bok=0.0, normalna=math.pi / 2):
    """→ dict(d = odległość oka [m], kat = pochylenie od pionu [°], nad = podniesienie celu nad okręt [m]).
    `ciasno` 0 = otwarty kanał, 1 = tunel i dach; `strop` = prześwit nad osią okrętu minus 125 m; `kadr` = wysokość kadru
    z kółka myszy (None = najdalej, na ile gra pozwala: przy ciasnocie 3030 m, czyli oko 3249 m od okrętu)."""
    deg = 180 / math.pi
    zacisk = lambda v, a, b: max(a, min(b, v))
    baza = viewH / zoom if kadr is None else kadr / (.71 - .16 * ciasno)
    h = zacisk(1e9 if kadr is None else baza * (.71 - .16 * ciasno), 1950, 4200 - 1170 * ciasno)
    h = math.exp(math.log(h + (1670 - h) * skret))
    skala = 2 * math.tan(FOV_GRY / (2 * deg))
    if polowa:
        s = math.sin(normalna)                            # oko patrzy wzdłuż toru: normalna ściany prostopadle
        h = min(h, max(1100, skala * (polowa - 180 + math.copysign(1, s) * bok) / max(.001, abs(math.cos(normalna)) + 1e-9))) if abs(math.cos(normalna)) > .01 else h
    d = h / skala
    podn = min(h * .078, max(0, strop - d * math.cos(88 / deg)))
    kat = max(81 + 5 * skret, math.acos(zacisk((strop - podn) / d, 0, 1)) * deg)
    pochyl = 68 + (min(88, kat) - 68) * ciasno
    return dict(d=d, kat=pochyl, nad=h * .078 + (podn - h * .078) * ciasno)


KADR_KANALU = 1080 / .225 * .71                      # kadr otwartego kanału przy domyślnym zoomie: 3408 m, oko 3654 m od celu


def nad_osia(miejsce, p):
    """Wysokość punktu sceny nad osią lotu [m], prostopadle do osi."""
    h, a = os_lotu(km(miejsce, R_RINGU * math.atan2(p[0], R_RINGU + p[1])))
    return (p[2] - h) * math.cos(a)


def kamera_gry(miejsce, x_okretu, ciasno=1.0, strop=650.0, kadr=None, y_okretu=0.0, z=None):
    """Oko gry za okrętem w punkcie trasy: dict(oko, cel, przod, gora, fov [° pionowo], okret = rama okrętu).
    W niskim kadrze (`ciasno` = 1) oko nie wychodzi wyżej niż `strop` nad oś lotu w swoim miejscu: na łuku rampy ramię
    obrócone o pochylenie wznosiłoby je do 710 m, ponad skrajnię, więc strop jest tam zmniejszany o nadwyżkę."""
    m = rama(miejsce, x_okretu, y_okretu, z)
    st = strop
    for _ in range(6):
        k = ramie_kamery(ciasno, st, kadr)
        # Ramię obraca się razem z pochyleniem rampy, wzięte w połowie drogi między okiem a okrętem.
        sr = rama(miejsce, x_okretu - k['d'] * .5, y_okretu, z)
        f, u = sr[:3, 0], sr[:3, 2]
        a = math.radians(k['kat'])
        przod = f * math.sin(a) - u * math.cos(a)
        cel = m[:3, 3] + u * k['nad']; oko = cel - przod * k['d']
        nadwyzka = nad_osia(miejsce, oko) - strop
        if ciasno < 1 or z is not None or nadwyzka < .5: break
        st -= nadwyzka
    return dict(oko=oko, cel=cel, przod=przod, gora=np.array([0, 0, 1.0]), fov=FOV_GRY, okret=m)


def z_punktu(oko, cel, fov, **reszta):
    oko, cel = np.array(oko, float), np.array(cel, float)
    return dict(oko=oko, cel=cel, przod=(cel - oko) / np.linalg.norm(cel - oko), gora=np.array([0, 0, 1.0]), fov=fov, **reszta)


# ── Widoki wspólne dla wszystkich koncepcji: miejsce, droga okrętu względem punktu zaczepienia, ujęcie ──
OKRET_START, OKRET_CZOLO, OKRET_TUNEL, OKRET_RAMPA, OKRET_WYLOT = -2900.0, -29000.0, -18800.0, -10500.0, (1896.2 - KM_KORONY) * 1000
STROP_TUNELU = 575.0                                 # prześwit +700 minus 125 m, tak samo na rampie
# Kadry wybranej trasy: środki odcinków, 12 km przed granicą otoczeń i tunel przy pełnej prędkości tuż przed zmianą (granica 973).
PRZED_GRANICA = 12000.0
def _przed(miejsce, granica): return granica * KROK - PRZED_GRANICA - MIEJSCA[miejsce] * 1000
KADRY_TRASY = {                                      # widok gry: (miejsce, x okrętu, strop kamery)
    'tor_grzbiet': ('przedmiescie', 0.0, 650.0), 'tor_fabryka': ('fabryka', 0.0, 650.0), 'tor_akwedukt': ('podejscie', 0.0, 650.0),
    'przejscie_miasto': ('przedmiescie', _przed('przedmiescie', 239), 650.0), 'przejscie_fabryka': ('fabryka', _przed('fabryka', 398), 650.0),
    'przejscie_pustka': ('fabryka', _przed('fabryka', 509), 650.0), 'przejscie_akwedukt': ('podejscie', _przed('podejscie', 747), 650.0),
    'tunel_szybki': ('tunel_b', 0.0, STROP_TUNELU),
    'wyjazd': ('koniec_a', 3000.0, 650.0), 'zejscie': ('koniec_a', 24000.0, 650.0),       # miasto A: oko jeszcze w wylocie kanału; połowa zejścia
    'czolo_blisko': ('czolo_b', -10000.0, 650.0), 'wlot': ('czolo_b', -1500.0, STROP_TUNELU)}      # miasto B: portal wypełnia kadr; okręt już w portalu
KADRY_BOKU = {'bok_grzbiet': 'przedmiescie', 'bok_fabryka': 'fabryka', 'bok_akwedukt': 'podejscie'}      # ujęcie jak `tor_bok`
Y_PRZEKROJU = 330.0                                  # płaszczyzna przekroju rampy: tuż za burtą Atlasa


def widok(nazwa):
    if nazwa == 'start':
        return dict(miejsce='koniec_a', **kamera_gry('koniec_a', OKRET_START, ciasno=0.0, kadr=KADR_KANALU))
    if nazwa == 'tor':
        return dict(miejsce='odkryty', **kamera_gry('odkryty', 0.0))
    if nazwa in KADRY_TRASY:
        mj, x, st = KADRY_TRASY[nazwa]; return dict(miejsce=mj, **kamera_gry(mj, x, strop=st))
    if nazwa == 'tor_bok' or nazwa in KADRY_BOKU:
        mj = KADRY_BOKU.get(nazwa, 'odkryty'); m = rama(mj, 0.0)
        return dict(miejsce=mj, **z_punktu(punkt(-4300, 3300, Z_TUNELU + 1500), punkt(900, -260, Z_TUNELU - 60), 34, okret=m))
    if nazwa == 'czolo':
        return dict(miejsce='czolo_b', **kamera_gry('czolo_b', OKRET_CZOLO))
    if nazwa == 'czolo_orbita':
        return dict(miejsce='czolo_b', **z_punktu(punkt(-38000, 26000, 13500), punkt(3500, -4200, 200), 32, okret=rama('czolo_b', -9000.0)))
    if nazwa == 'tunel':
        return dict(miejsce='centrum', **kamera_gry('centrum', OKRET_TUNEL, strop=STROP_TUNELU))
    if nazwa == 'rampa':
        return dict(miejsce='centrum', **kamera_gry('centrum', OKRET_RAMPA, strop=STROP_TUNELU))
    if nazwa == 'wylot':
        return dict(miejsce='centrum', **kamera_gry('centrum', OKRET_WYLOT, strop=STROP_TUNELU))
    if nazwa == 'rampa_bok':
        x = -7000.0
        return dict(miejsce='centrum', orto=19000.0, przekroj=Y_PRZEKROJU, okret=rama('centrum', OKRET_WYLOT),
                    **z_punktu(punkt(x, 40000, -700), punkt(x, 0, -700), 20))
    if nazwa == 'korona':
        # Z kanału Korony nie widać (stoi na dachu tarasu, 12 km w bok i 9 km wyżej), więc jest ujęcie z góry.
        return dict(miejsce='centrum', **z_punktu(punkt(-19000, 11500, 15500), punkt(-900, -4700, 3000), 37, okret=rama('centrum', OKRET_WYLOT)))
    if nazwa in ('krawedz_a', 'krawedz_b'):
        # Sprawdzian cięcia miasta: rzut równoległy z góry na ostatnie kilometry; krawędź pionowo, lot w prawo.
        mj, zn = ('koniec_a', -1) if nazwa == 'krawedz_a' else ('czolo_b', 1)
        q = z_punktu(punkt(zn * 8500, -5200, 60000), punkt(zn * 8500, -5200, 0), 20)
        return dict(miejsce=mj, orto=35000.0, okret=rama(mj, -2900.0 if zn < 0 else -4000.0), **{**q, 'gora': np.array([0, 1.0, 0])})
    if nazwa in ('sciana_a', 'sciana_b'):
        # To samo cięcie na zagiętej części tarasu, którą z góry widać z ukosa: rzut równoległy od strony kanału.
        mj, zn = ('koniec_a', -1) if nazwa == 'sciana_a' else ('czolo_b', 1)
        return dict(miejsce=mj, orto=35000.0, okret=rama(mj, -2900.0 if zn < 0 else -4000.0),
                    **z_punktu(punkt(zn * 8500, 33000, 27000), punkt(zn * 8500, -9000, 1500), 20))
    raise ValueError('Nieznany widok: ' + nazwa)


WIDOKI = ('start', 'tor', 'tor_bok', 'czolo', 'czolo_orbita', 'tunel', 'rampa', 'wylot', 'rampa_bok')
WIDOKI_DODATKOWE = ('korona', 'krawedz_a', 'krawedz_b', 'sciana_a', 'sciana_b', *KADRY_TRASY, *KADRY_BOKU)
# Plansza koncepcji, która ma inny zestaw kadrów niż WIDOKI (kolejność: jak leci okręt).
PLANSZE = {'trasa': ('tor_grzbiet', 'bok_grzbiet', 'przejscie_miasto', 'przejscie_fabryka', 'tor', 'tor_bok', 'tor_fabryka', 'bok_fabryka', 'przejscie_pustka', 'przejscie_akwedukt',
                     'tor_akwedukt', 'bok_akwedukt', 'tunel_szybki', 'tunel', 'rampa', 'platforma', 'ruch', 'tor_ped')}


def zblizenie(arg, widoki=None):
    """Własne ujęcie z parametrów polecenia (render.py … widok=zblizenie). Dwa sposoby:
      m=<miejsce> oko=x,y,z cel=x,y,z [fov=40] [okret=x]   — x po łuku, z od osi pasów bocznych (Z = −3600); okret=brak — bez Atlasa,
      z=<widok> px=kolumna,wiersz [fov=10] [dojazd=metry]  — powiększenie miejsca gotowego kadru, piksele obrazu 1920 × 1080.
    `widoki` — funkcja nazwa → opis kadru dla ujęć spoza tego pliku (platforma, ruch)."""
    liczby = lambda k: [float(t) for t in arg[k].split(',')]
    if 'px' in arg:
        b = (widoki or widok)(arg['z']); px, py = liczby('px'); f = np.array(b['przod'], float); r = np.cross(f, b['gora']); r /= np.linalg.norm(r); u = np.cross(r, f)
        t = math.tan(math.radians(b.get('fov', 50) / 2)); d = f + r * (px - 960) / 540 * t - u * (py - 540) / 540 * t; d /= np.linalg.norm(d)
        o = np.array(b['oko'], float) + d * float(arg.get('dojazd', 0))
        return dict(miejsce=b['miejsce'], okret=b.get('okret'), **z_punktu(o, o + d * 1000, float(arg.get('fov', 10))))
    m = arg.get('m', 'odkryty'); o, c = liczby('oko'), liczby('cel'); x = arg.get('okret', '0')
    return dict(miejsce=m, okret=None if x == 'brak' else rama(m, float(x)),
                **z_punktu(punkt(o[0], o[1], o[2] + Z_TUNELU), punkt(c[0], c[1], c[2] + Z_TUNELU), float(arg.get('fov', 40))))

if __name__ == '__main__':
    print(f'KM_A {KM_A:.3f}  KM_B {KM_B:.3f}  zejście {KM_ZEJSCIA[0]:.3f}–{KM_ZEJSCIA[1]:.3f}  rampa {KM_RAMPY[0]:.3f}–{KM_RAMPY[1]:.3f}  X_RAMPY {X_RAMPY:.1f}')
    for s in (290, 302.713, 325, 362.713, 1000, 1886.282, 1890, 1896.2, 1900.2):
        print(s, [round(v, 3) for v in os_lotu(s)])
    for c, st in ((0, 650), (1, 650), (1, 575)):
        print(c, st, ramie_kamery(c, st), ramie_kamery(c, st, kadr=4800 * (.71 - .16 * c)))
    # Oko nigdy ponad skrajnią: cała rampa i całe zejście co 25 m, dla najdalszego i domyślnego kadru.
    for m, a, b in (('koniec_a', 1000, 66000), ('centrum', -18000, 3400)):
        for kd in (None, 2640.0, 1950.0):
            w = [(nad_osia(m, kamera_gry(m, x, strop=STROP_TUNELU, kadr=kd)['oko']), x) for x in np.arange(a, b, 25.0)]
            print(f'{m} kadr {kd}: oko nad osią {min(w)[0]:.0f}…{max(w)[0]:.0f} m (najwyżej przy okręcie x = {max(w)[1]:.0f})')
            assert max(w)[0] < SKRAJNIA['gora'] - 100
    for w in WIDOKI + WIDOKI_DODATKOWE:
        q = widok(w); print(w, q['miejsce'], q['oko'].round(0), q['przod'].round(3))
