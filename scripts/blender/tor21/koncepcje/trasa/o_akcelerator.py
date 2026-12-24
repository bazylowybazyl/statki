# OTOCZENIE „PAS FABRYCZNY” (przęsła 398–508, km 753–963, daleko od miast): styl koncepcji „Akcelerator” na szynach „Struny”, a między jarzmami
# zakłady, które potrzebują ogromnej mocy i stoją wprost przy przyspieszaczu. Umowa modułu: CZYTAJ.md.
#   o_akcelerator_tor.py      jarzma C, szyny prądowe, hel, rozdzielnia, węzeł, wsporniki
#   o_akcelerator_zaklady.py  walcownia, piece, suwnice, zasobniki, kontenery, żagle radiatorów
#   o_akcelerator_bryly.py, _powloka.py, _para.py   narzędzia, powłoka (ta sama co w koncepcji), para w próżni
# Jarzmo stoi co drugie przęsło (parzyste numery). Kolejność zakładów jest nieregularna i zapisana wprost; środek kadru „tor_fabryka” (453)
# ma to samo sąsiedztwo co przęsło 528, które użytkownik oglądał: przepusty przy okręcie, za pierwszym jarzmem węzeł zasilania.
import o_akcelerator_bryly as b
import o_akcelerator_tor as T
import o_akcelerator_zaklady as Z
import o_akcelerator_para as para
from o_akcelerator_powloka import czesc as _czesc

PIERWSZE = 398


def czesc(nazwa, rodzaj):
    o = _czesc(nazwa, rodzaj); print(f'  {nazwa}: {len(o.data.polygons)} trójkątów', flush=True); return o


# R walcownia, P piece, S plac wyrobów, E węzeł zasilania: przęsła 399, 401, … 507
KOLEJNOSC = 'RSPERPSRPERSPRSEPRRPSREPSRP' 'REPRSRPESRPRSPERPSRRPESPRPSR'
ZAKLADY = dict(R='walcownia', P='huta', S='sklad', E='wezel')
JARZMA_B = {400, 406, 408, 414, 420, 424, 430, 434, 440, 446, 450, 456, 460, 466, 472, 474, 482, 488, 494, 498, 504}      # drugi układ przy jarzmie


def odmiana(n):
    if n % 2 == 0: return 'jarzmo_b' if n in JARZMA_B else 'jarzmo'
    return ZAKLADY[KOLEJNOSC[(n - PIERWSZE) // 2]]


# ── Przęsła z jarzmem ──
def jarzmo():
    """Jak w koncepcji: po obu stronach jarzma zbiorniki helu i sprężarki, za nimi zasobniki i żagle radiatorów."""
    T.przekroj(); T.jarzmo(); T.podpora_helu()
    for s in (-1, 1): T.zbiorniki([s * (330 + q * 205) for q in range(3)]); T.sprezarki(*sorted((s * 240, s * 880)), ziarno=5 + s)
    Z.hala_mala(-880, -470, 2690, 2800, 84, b.KOSC); Z.rurociag_placu(-925, -200, 2622, 3); Z.silosy(330, 4, 2776, 68, 360)
    return czesc('Pas fabryczny · jarzmo ze zbiornikami helu', 'przeslo')


def jarzmo_b():
    """Przy jarzmie warsztat z żarem w bramie, plac kręgów i mniejszy piec."""
    T.przekroj(); T.jarzmo(); T.podpora_helu()
    Z.hala_mala(-900, -300, 2600, 2790, 190, brama=True, pieter=3); Z.kregi(-900, -250, 2412, 3, ziarno=4)
    T.zbiorniki([330, 535]); Z.hala_mala(640, 890, 2396, 2540, 110, b.KOSC); Z.piec(430, 2716, 78, 420, 10); Z.zagle(600, 910, z1=560, n=2)
    return czesc('Pas fabryczny · jarzmo z warsztatem', 'przeslo')


# ── Przęsła zakładów ──
def _wsporniki():
    T.przekroj(); T.dzwigar(-473); T.dzwigar(473)


def walcownia():
    """Przepusty przy okręcie jak w koncepcji, za nimi hala z pasmem i chłodnią; z tyłu przęsła plac wyrobów."""
    _wsporniki(); T.zasilanie((0, 95, 190))
    Z.piec(150, 2698, 102, 580, 13, nr='7'); Z.hala(360, 920, 7, 'WALCOWNIA', klatki=4, piec_x=110)
    Z.kregi(-920, -640, 2412, 5, ziarno=2); Z.sztaple(-610, -120, 2410, 2640, 3); Z.suwnica(-740, 2388, 2676, 450, lambda x, y, z: [b.toczone((x, y + d, z + 38), (0, 1, 0), [(0, 6), (0, 14), (28, 14), (28, 6)], Z.STAL_CIEMNA, 14, False) for d in (-32, 4)])
    Z.zagle(-920, 40, n=6); Z.rurociag_placu(-930, 60, 2702, 4); Z.uzbrojenie(-930, 60, 2752, 2782, 34, 7); Z.uzbrojenie(-100, 340, 2500, 2540, 22, 8)
    Z.droga(-940, 940); Z.pojazdy((-700, -420, 90, 560, 820))
    return czesc('Pas fabryczny · walcownia', 'przeslo')


def huta():
    """Trzy wielkie piece indukcyjne wpięte miedzianymi łukami wprost w szyny przyspieszacza, kadzie i hala odlewni."""
    _wsporniki()
    for i, x in enumerate((-790, -520, -250)):
        Z.piec(x, 2690, 98, 560, 13, nr=str(i + 1))
        b.rura(b.wygladz([(x, 2570, 700), (x, 2264, 700), (x, 2178, 60)], 90, 6), 17, b.MIEDZ, 8); b.toczone((x, 2596, 700), (0, -1, 0), [(0, 40), (12, 40), (26, 24), (60, 20)], b.MOSIADZ, 12)
    Z.kadz(-790, 2470, Z.D + 12); Z.kadz(-250, 2470, Z.D + 12); Z.suwnica(-520, 2388, 2560, 470, Z.kadz, wozek=.5)
    Z.zagle(-920, -90, n=5, z1=700); Z.uzbrojenie(-930, 0, 2400, 2440, 40, 5); Z.uzbrojenie(-930, 0, 2530, 2566, 30, 6)
    Z.hala(40, 910, 10, 'HUTA 21')
    Z.droga(-940, 940); Z.pojazdy((-820, -200, 300, 640))
    return czesc('Pas fabryczny · piece i odlewnia', 'przeslo')


def sklad():
    """Plac wyrobów: kontenery pod dwiema suwnicami, barka przy nabrzeżu, zasobniki, magazyn; przepusty na końcu przęsła."""
    _wsporniki()
    kont = lambda x, y, z: b.pudlo(x - 19, x + 19, y - 7.5, y + 7.5, z + 42, z + 57, Z.KONTENERY[3])
    Z.kontenery(-920, 60, 2402, 2664, 3); Z.suwnica(-700, 2388, 2676, 470, kont); Z.suwnica(-180, 2388, 2676, 470, kont, wozek=.7)
    Z.barka(-520, 2796, 430, 1.75); Z.uzbrojenie(-930, 60, 2700, 2750, 40, 9)
    Z.hala_mala(120, 620, 2396, 2570, 170, brama=True, pieter=3); Z.silosy(180, 5, 2770, 74, 420); T.zasilanie((685, 780, 875)); Z.uzbrojenie(110, 930, 2590, 2650, 34, 10)
    Z.droga(-940, 940); Z.pojazdy((-560, -60, 350, 600))
    return czesc('Pas fabryczny · plac wyrobów', 'przeslo')


def wezel():
    _wsporniki(); T.wezel(); Z.droga(-940, -230); Z.droga(230, 940); Z.pojazdy((-640, 420)); Z.uzbrojenie(-930, -320, 2600, 2660, 24, 11); Z.uzbrojenie(320, 930, 2600, 2660, 24, 12)
    return czesc('Pas fabryczny · węzeł zasilania', 'wyroznione')


ODMIANY = dict(jarzmo=jarzmo, jarzmo_b=jarzmo_b, walcownia=walcownia, huta=huta, sklad=sklad, wezel=wezel)


def zamkniecie(strona):
    T.czolo(strona); return czesc(f'Pas fabryczny · czoło przy kotwicy ({strona})', 'przeslo')


# ── Światło jarzm i para ──
PROGI = (1200, 4900, 8700, 14000)                      # odległość od okrętu, do której jarzmo świeci danym poziomem pola


def poziom(dx, polowa=900):
    """Poziom pola 0…3 jarzma w odległości dx od okrętu (dodatnia = przed nim) albo None. Przed okrętem fala sięga dalej niż za nim."""
    d = max(0.0, abs(dx) - polowa) * (1.0 if dx > 0 else 1.35); return next((i for i, p in enumerate(PROGI) if d <= p), None)


PARA = {'huta': [(x, 2690, 845, (.10, -.12, 1), 230, 130, .60) for x in (-790, -250)] + [(480, 2640, 770, (.1, .2, 1), 170, 100, .45)],
        'walcownia': [(150, 2698, 872, (.10, -.12, 1), 230, 130, .60), (640, 2640, 770, (.1, .2, 1), 190, 110, .5)], 'jarzmo': [(535 + 62, 2520, 300, (0, -.2, 1), 110, 60, .45)],
        'jarzmo_b': [(430, 2716, 712, (.1, -.1, 1), 180, 105, .55)], 'wezel': [(480, 2482, 730, (.1, -.1, 1), 180, 100, .5)]}


def dodatki(baza, przesla, okret):
    if okret is None: return
    wg = [[] for _ in PROGI]
    for n, x in przesla:
        if n % 2 == 0 and (p := poziom(x - okret)) is not None: wg[p].append((x, 0, 0))
    for i, gdzie in enumerate(wg):
        if gdzie: T.pole(i); baza.postaw(czesc(f'Pas fabryczny · pole jarzma {i}', 'przeslo'), gdzie)
    for k, lista in PARA.items():
        gdzie = [(x, 0, 0) for n, x in przesla if odmiana(n) == k and -6000 < x - okret < 14000]
        if gdzie: baza.postaw(para.stozki(f'Pas fabryczny · para, {k}', lista), gdzie)['z_okretem'] = baza.S.ped      # w pędzie smuga jest już rozciągnięta: render nie rozmywa jej drugi raz
