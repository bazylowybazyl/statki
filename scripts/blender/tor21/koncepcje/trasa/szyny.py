# SZYNY TRASY: jedyny układ jezdny na całej długości. Trzy klingi z koncepcji „Struna” (główna, wewnętrzna, zewnętrzna z szyną
# oporową), cewki w szczelinach, środkowy rowek ze struną światła, pomosty i drobiazgi. Bez płetw, naciągów, cięciwy i wsporników:
# niosą je otoczenia, każde swoje, w punktach KOTWY.
#
#   przeslo()    odkryty tor, 1892 m            tunel()      ten sam wierzch, brzuch klingi głównej ścięty na posadzce (dno −690)
#   boczne()     same pasy boczne pod rampą     rampa()      473 m samej klingi głównej; `siatki.po_osi` gnie ją wzdłuż rampy
#   KOTWY        gdzie i pod jakim kątem otoczenie łapie klingi
#   BRYLA        przekroje zajęte przez klingi: wielokąty (y, z)       SZCZELINY   prześwity wzdłuż toru między klingami
#   wejscia(o)   gdzie część otoczenia weszła w miejsce szyn (sprawdza to koncepcja.py przy każdej odmianie)
#
# Osie: X kierunek lotu, Y od planety, Z względem osi lotu (−3600 na odkrytym torze i w tunelu).
# AGENT: nie zmieniaj tego pliku w ramach pracy nad otoczeniem. Przekrój szyn jest wspólny, kontrola porównuje go na każdej granicy.
import math
import numpy as np
import warsztat as w
import siatki as R
from siatki import K, V3
from barwy import *

L, X0, X1 = 1892.0, -946.0, 946.0
Y_WEWN, Y_ZEWN = -1550.0, 1550.0
DNO_TUNELU = -690.0                                  # posadzka pod klingą główną w tunelu (bezwzględnie −4290)
# Podział trójkątów na przęśle (kontrakt: 60 tys. zwykłe, 90 tys. wyróżnione, 40 tys. segment tunelu, 250 tys. cała rampa).
BUDZET = dict(szyny=14000, przeslo=46000, wyroznione=76000, szyny_tunel=7500, tunel=32500, szyny_rampa=60000, rampa=190000)      # „szyny…” biorą szyny, reszta zostaje otoczeniu
CEWKI_ODKRYTE, CEWKI_TUNEL = 72, 40                  # par cewek na przęsło; po tej samej siatce biegnie fala
CEWKI = {'L': (-229.0, -506.0, 44.0), 'P': (252.0, -516.0, 78.0), 'W': (Y_WEWN, -297.0, 42.0), 'Z': (Y_ZEWN, -298.0, 46.0)}      # szczelina → (y środka, z dna, szerokość)
WARGI = {'L': (-254, -471, -204.5, -471), 'P': (210, -471, 294, -471), 'W': (Y_WEWN - 26, -263.5, Y_WEWN + 26, -263.5), 'Z': (Y_ZEWN - 28.5, -264.5, Y_ZEWN + 28.5, -264.5)}      # mosiężne brzegi szczelin (y, z, y, z)


# ── Przekroje ──
# Bryłę niosą płaskie fasety i ostre załamania, nie obłości: jasna skóra tylko z wierzchu, spód ciemny, więc klinga wygląda na
# cienką. Szkło na poziomych polach to polerowana czerń, w której odbija się planeta. Na samym ostrzu biegnie mosiężna krawędź.
def _biel(n, z, ton=.03): return ('panele', PORC, n, ton, 1.3, w.graphite, z)
def _spod(n, z): return ('panele', GLEBIA, n, .22, 2.0, CIEMNY, z)


def _wyciag(obrys, x0=X0, x1=X1):
    """Wyciągnięcie z arkuszami poszycia: na krótszym odcinku proporcjonalnie mniej arkuszy."""
    P, M = obrys; cz = (x1 - x0) / L; gotowe = {}
    def m(q):
        if not isinstance(q, tuple) or q[0] != 'panele': return q
        if q not in gotowe: gotowe[q] = R.panele(q[1], max(1, round(q[2] * cz)), *q[3:])
        return gotowe[q]
    R.wyciag(P, [m(q) for q in M], x0, x1, kat=15)


def galeria(y, z, dy, dz, ile, wys=8.4, plyta=2.6):
    """Galeria obsługi w obuchu: przeszklone kondygnacje między wysuniętymi stropami. (dy, dz) — bieg ściany w dół."""
    d = V3(dy, dz) / math.hypot(dy, dz); n = V3(-d[1], d[0]); n = n if n[0] > 0 else -n; p = V3(y, z); wyn = []
    for i in range(ile):
        a, b = p + d * i * (wys + plyta), p + d * (i * (wys + plyta) + wys)
        wyn += [(*(a - n * 5), 0, w.glazing), (*(b - n * 5), 0, KOSC), (*b, 0, KOSC), (*(b + d * plyta), 0, GRA)]
    return wyn


def profil_glowny(dno=None):
    """Klinga pasa głównego: ostrze y −452, obuch y +524. Wierzch jest zawsze ten sam; `dno` ścina brzuch i kładzie go na posadzce."""
    S = w.glazing
    gora = [(-452, -601, 0, MOS), (-446, -594, 0, _biel(12, 5)), (-352, -515, 0, GRA), (-349, -517, 0, GRA), (-344, -508, 0, _biel(12, 15)), (-262, -473, 0, MOS), (-256, -471, 0, GRA),
            (-251, -506, 0, CIEMNY), (-207, -506, 0, GRA), (-202, -471, 0, MOS), (-197, -470, 0, S), (-176, -469, 0, TYT), (-168, -469, 0, S), (-104, -466, 0, MOS), (-101, -466, 0, S), (-74, -466, 0, TYT),
            (-62, -471, 0, CIEMNY), (-44, -524, 0, GLEBIA), (44, -524, 0, CIEMNY), (62, -471, 0, TYT), (74, -466, 0, S), (101, -466, 0, MOS), (104, -466, 0, S), (176, -469, 0, TYT), (184, -469, 0, S),
            (205, -470, 0, MOS), (210, -471, 0, GRA), (213, -516, 0, CIEMNY), (291, -516, 0, GRA), (294, -471, 0, MOS), (300, -470, 0, _biel(12, 16)), (352, -473, 0, GRA),
            (354, -476, 0, NITKA), (360, -477, 0, GRA), (362, -474, 0, _biel(12, 6)), (446, -510, 0, _biel(12, 17)), (484.6, -573, 0, GRA), (483, -578, 0, GRA), (489, -580, 0, _biel(12, 29)), (508, -612, 0, MOS), (510, -616, 0, GRA)]
    if dno is not None: return R.obrys(gora + [(511, -622, 0, GRA), (511, dno, 0, GRA), (-490, dno, 0, GRA)])
    return R.obrys(gora + galeria(511, -620, 12, -60, 5) + [(524, -678, 0, GRA), (527, -682, 0, _biel(12, 18)), (520, -716, 0, _spod(12, 7)), (462, -806, 0, _spod(12, 8)), (330, -846, 120, _spod(12, 9)), (120, -770, 200, _spod(12, 10)), (-120, -676, 200, _spod(12, 11))])


def profil_wewn():
    """Lekka struna od strony planety: 240 m szerokości, jedna szczelina."""
    y = Y_WEWN
    return R.obrys([(y - 118, -322, 0, MOS), (y - 114, -317, 0, _biel(10, 8)), (y - 66, -277, 0, GRA), (y - 64, -278, 0, GRA), (y - 60, -273, 0, _biel(10, 18)), (y - 28, -264, 0, MOS), (y - 24, -263, 0, GRA), (y - 21, -297, 0, CIEMNY),
                    (y + 21, -297, 0, GRA), (y + 24, -263, 0, MOS), (y + 28, -264, 0, w.glazing), (y + 60, -266, 0, MOS), (y + 63, -266, 0, _biel(10, 19)), (y + 112, -302, 0, GRA), (y + 109, -306, 0, NITKA), (y + 110, -311, 0, GRA), (y + 116, -312, 0, _biel(10, 20)),
                    (y + 122, -338, 0, _spod(8, 9)), (y + 92, -386, 0, _spod(8, 21)), (y - 6, -360, 90, _spod(8, 22))])


def profil_zewn():
    """Cięższa klinga od strony kosmosu; jej obuch to szyna oporowa, w której kotwią się naciągi."""
    y = Y_ZEWN; S = w.glazing
    return R.obrys([(y - 134, -330, 0, MOS), (y - 130, -325, 0, _biel(10, 10)), (y - 78, -280, 0, GRA), (y - 76, -281, 0, GRA), (y - 72, -276, 0, _biel(10, 23)), (y - 31, -265, 0, MOS), (y - 26, -264, 0, GRA), (y - 23, -298, 0, CIEMNY),
                    (y + 23, -298, 0, GRA), (y + 26, -264, 0, MOS), (y + 31, -265, 0, _biel(10, 24)), (y + 92, -270, 0, MOS), (y + 96, -271, 0, S), (y + 150, -286, 0, TYT), (y + 160, -289, 0, S), (y + 252, -300, 0, GRA), (y + 290, -296, 0, CIEMNY),
                    (y + 299, -268, 0, NITKA), (y + 302, -259, 0, CIEMNY), (y + 304, -252, 0, _biel(12, 11)), (y + 312.5, -220, 0, GRA), (y + 316, -217, 0, GRA), (y + 314.6, -212, 0, _biel(12, 30)), (y + 338, -124, 0, _biel(12, 25)), (y + 352, -112, 0, MOS), (y + 358, -112, 0, _biel(12, 26)), (y + 392, -166, 0, _biel(12, 27)), (y + 414, -262, 0, GRA)]
                   + galeria(y + 415, -266, 4, -60, 4) + [(y + 420, -314, 0, GRA), (y + 424, -318, 0, _biel(12, 28)), (y + 418, -352, 0, _spod(8, 12)), (y + 352, -432, 0, _spod(8, 13)), (y + 200, -428, 60, _spod(8, 14)), (y + 40, -372, 100, _spod(8, 15))])


# ── Dla otoczeń: przekroje zajęte, punkty mocowania, wolne prześwity ──
BRYLA = {'glowna': profil_glowny()[0], 'glowna_tunel': profil_glowny(DNO_TUNELU)[0], 'wewnetrzna': profil_wewn()[0], 'zewnetrzna': profil_zewn()[0]}
SZCZELINY = ((-1420.0, -470.0), (540.0, 1405.0))     # między klingami: tylko pojedyncze wsporniki, nic ciągłego i nic gęściej niż co 473 m


def brzeg(pas, y, gora=False):
    """Spód (albo wierzch) klingi `pas` z BRYLA w odległości y: (z, normalna na zewnątrz (ny, nz))."""
    P = BRYLA[pas]; Q = np.roll(P, -1, 0); naj = None
    for a, b in zip(P, Q):
        if min(a[0], b[0]) <= y <= max(a[0], b[0]) and abs(b[0] - a[0]) > 1e-6:
            z = a[1] + (y - a[0]) / (b[0] - a[0]) * (b[1] - a[1])
            if naj is None or (z > naj[0]) == gora:
                n = np.array((b[1] - a[1], a[0] - b[0])); n /= np.linalg.norm(n); naj = (float(z), n if (n[1] > 0) == gora else -n)
    if naj is None: raise ValueError(f'klinga {pas} nie sięga y = {y}')
    return naj


def _kotwa(pas, y, kat, szer, opis, gora=False, z=None, w_tunelu=True):
    zz, n = brzeg(pas, y, gora); return dict(pas=pas, y=float(y), z=zz if z is None else float(z), normalna=(float(n[0]), float(n[1])), kat=float(kat), szer=float(szer), w_tunelu=w_tunelu, opis=opis)


# y, z — punkt na poszyciu klingi; normalna — kierunek na zewnątrz w płaszczyźnie (y, z); kat — kierunek, w którym odchodzi od klingi
# wspornik „Struny” [° od +Y ku +Z], dobry punkt wyjścia dla każdego otoczenia; szer — ile miejsca w Y zostaje na stopę wspornika.
# Wspornik wchodzi w klingę 6–20 m (klinga jest pusta w środku) i nie wychodzi z niej górą. X jest dowolne.
KOTWY = {
    'brzuch_planeta': _kotwa('glowna', -70, 184, 260, 'brzuch klingi głównej od planety: stąd idzie wspornik pasa wewnętrznego', w_tunelu=False),
    'brzuch_srodek': _kotwa('glowna', 180, -90, 240, 'najgłębsza część brzucha przy osi: filar, wręga albo łuk od dołu', w_tunelu=False),
    'brzuch_kosmos': _kotwa('glowna', 330, -10, 220, 'brzuch pod obuchem od kosmosu: stąd idzie ciężki wspornik szyny oporowej i nim płynie siła odśrodkowa', w_tunelu=False),
    'posadzka': _kotwa('glowna_tunel', 0, -90, 980, 'w tunelu klinga główna leży całym spodem na posadzce (z −690)'),
    'wewn_spod': _kotwa('wewnetrzna', Y_WEWN - 6, -26, 150, 'spód klingi wewnętrznej: jedyne podparcie pasa od planety, ma być smukłe'),
    'zewn_spod': _kotwa('zewnetrzna', Y_ZEWN + 60, -100, 200, 'spód klingi zewnętrznej pod szczeliną cewek'),
    'oporowa_spod': _kotwa('zewnetrzna', Y_ZEWN + 340, -60, 150, 'spód szyny oporowej: główne podparcie od kosmosu'),
    'oporowa_lico': _kotwa('zewnetrzna', Y_ZEWN + 420, 0, 60, 'zewnętrzne lico szyny oporowej, wysokość z −262…−350: galeria okien, można ją objąć albo oprzeć o nią belkę', z=-300),
    'oporowa_gora': _kotwa('zewnetrzna', Y_ZEWN + 355, 62, 14, 'mosiężny grzbiet szyny oporowej: tu kotwią się liny i cięgna od góry', gora=True),
}


def _pusto():
    """Prostokąty nad wierzchem kling, w które nie wolno wejść (y0, y1, z0, z1): tędy jadą platformy i widać cewki."""
    return [(-440, 440, -464, -450), (Y_WEWN - 300, Y_WEWN + 300, -262, -250), (Y_ZEWN - 300, Y_ZEWN + 298, -262, -250)] + [(y - s / 2 - 4, y + s / 2 + 4, z + 26, max(-450.0 if n in 'LP' else -250.0, z + 27)) for n, (y, z, s) in CEWKI.items()]


def wejscia(o, tunel=False):
    """Trójkąty części `o` (układ przęsła), które leżą nad wierzchem kling albo przechodzą przez klingę na wylot: lista opisów."""
    me = o.data; me.calc_loop_triangles(); v = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float)
    t = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', t); p = v[t.reshape(-1, 3)]; wyn = []
    for y0, y1, z0, z1 in _pusto():
        q = p[(p[:, :, 1].max(1) > y0) & (p[:, :, 1].min(1) < y1) & (p[:, :, 2].max(1) > z0) & (p[:, :, 2].min(1) < z1)]
        if not len(q): continue
        ok = np.ones(len(q), bool); r = np.array([(y0, z0), (y1, z0), (y1, z1), (y0, z1)])
        for k in range(3):                                                   # rozłączność trójkąta i prostokąta w przekroju
            d = q[:, (k + 1) % 3, 1:] - q[:, k, 1:]; n = np.stack([-d[:, 1], d[:, 0]], 1); a = np.einsum('ij,ikj->ik', n, q[:, :, 1:]); b = n @ r.T; ok &= (a.max(1) > b.min(1)) & (a.min(1) < b.max(1)) | (np.abs(n).sum(1) < 1e-9)
        if ok.any(): c = q[ok].reshape(-1, 3); wyn.append(f'{int(ok.sum())} trójkątów nad wierzchem szyn (y {y0:.0f}…{y1:.0f}, z {z0:.0f}…{z1:.0f}), x {c[:, 0].min():.0f}…{c[:, 0].max():.0f}')
    return wyn


# ── Wnętrze szczelin: cewki, prąd, pomosty ──
def cewki(nazwa, n, wys, x0=X0, x1=X1, rzedy=(-1, 1)):
    """Szczelina silnika liniowego: na dnie szyna prądowa (tli się, dopóki nie nadjedzie platforma), nad nią pary uzwojeń
    w miedzianych jarzmach, co szósta para z mosiężnym mostkiem. Cewki stoją na dnie szczeliny."""
    y, z, sz = CEWKI[nazwa]; k = (x1 - x0) / n
    R.dodaj([(x0, y - sz * .07, z + 1.2), (x1, y - sz * .07, z + 1.2), (x1, y + sz * .07, z + 1.2), (x0, y + sz * .07, z + 1.2)], [(0, 1, 2, 3)], K(JALOWY))
    v, f, c = [], [], []; a, b = k * .37, sz * .155
    for i in range(n):
        x = x0 + (i + .5) * k
        for s in rzedy:
            yy = y + s * sz * .325; o = len(v); h = wys
            v += [(x - a, yy - b, z), (x + a, yy - b, z), (x + a, yy + b, z), (x - a, yy + b, z), (x - a * .8, yy - b * .7, z + h), (x + a * .8, yy - b * .7, z + h), (x + a * .8, yy + b * .7, z + h), (x - a * .8, yy + b * .7, z + h)]
            f += [(o, o + 1, o + 5, o + 4), (o + 1, o + 2, o + 6, o + 5), (o + 2, o + 3, o + 7, o + 6), (o + 3, o, o + 4, o + 7), (o + 4, o + 5, o + 6, o + 7)]; c += [K(GRA)] * 4 + [K(w.patina, 1.5) if i % 6 else K(MOS, .8)]
    R.dodaj(v, f, c, None, 20)


GLOWA = {'L': 20, 'P': 24, 'W': 17, 'Z': 17}         # wysokość cewek nad dnem szczeliny


def rowek_glowny(x0=X0, x1=X1, gesto=1.0):
    """Środkowy rów klingi: dwa przewody nadprzewodzące, między nimi jedna ciągła nitka światła — „struna” pasa głównego."""
    a = np.linspace(0, 2 * math.pi, 9)[:-1]; n = max(1, round(24 * gesto * (x1 - x0) / L))
    for y in (-25, 25): R.wyciag(np.stack([y + 9 * np.cos(a), -510 + 9 * np.sin(a)], 1), [TYT] * 8, x0, x1, kat=60)
    P, M = R.obrys([(-6, -522, 0, GRA), (6, -522, 0, GRA), (3.4, -494, 0, NITKA), (-3.4, -494, 0, GRA)]); R.wyciag(P, M, x0, x1)
    for i in range(n):
        x = x0 + (i + .5) * (x1 - x0) / n; R.pudlo(x, 0, -524, 6, 86, 18, GRA, 3, False)
        for y in (-25, 25): R.pudlo(x, y, -506, 9, 22, 7, MOS if i % 4 == 0 else GRA, 2, False)


def _porecz(y, z, zn, x0, x1, n):
    """Pomost przy szczelinie: poręcz na słupkach i niski krawężnik po drugiej stronie."""
    R.dodaj([(x0, y, z + 2.3), (x1, y, z + 2.3), (x1, y, z + 2.9), (x0, y, z + 2.9)], [(0, 1, 2, 3)], K(SAT))
    R.dodaj([(x0, y + zn * 5, z - .3), (x1, y + zn * 5, z - .3), (x1, y + zn * 5, z + .7), (x0, y + zn * 5, z + .7)], [(0, 1, 2, 3)], K(SAT))
    v, f = [], []
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; o = len(v); v += [(x - .5, y, z - .3), (x + .5, y, z - .3), (x + .5, y, z + 2.4), (x - .5, y, z + 2.4)]; f.append((o, o + 1, o + 2, o + 3))
    R.dodaj(v, f, K(SAT))


def mikro_glowna(x0=X0, x1=X1, gesto=1.0):
    """Drobiazg, który daje skalę, wzdłuż szczelin klingi głównej: pomosty, długie pokrywy kanałów serwisowych, skrzynki przyłączy."""
    cz = (x1 - x0) / L * gesto; n = max(1, round(60 * cz)); _porecz(-176, -468.5, 1, x0, x1, n); _porecz(184, -468.5, -1, x0, x1, n); m = max(1, round(12 * cz)); s = max(1, round(48 * cz))
    for i in range(m):
        x = x0 + (i + .5) * (x1 - x0) / m; y = -138 if i % 2 else 142
        R.pudlo(x, y, -469.0, 96, 13, 3.0, TYT, .8, False); R.pudlo(x, y, -469.0, 92, 9.5, 3.7, CIEMNY, .5, False)
        for d in (-52, 52): R.pudlo(x + d, y, -469.0, 3.4, 9, 4.2, MOS, .5, False)
    for i in range(s):
        x = x0 + (i + .5) * (x1 - x0) / s
        for y in (-192, 199): R.pudlo(x, y, -470.5, 9 if i % 4 else 17, 4.6, 3.7 if i % 4 else 4.9, GRA if i % 4 else TYT, .6 if gesto == 1 else 0, False)


def mikro_boczne(gesto=1.0):
    """Pomost przy szczelinie pasa zewnętrznego, poręcz i drabinki na grzbiecie szyny oporowej."""
    _porecz(Y_ZEWN + 160, -289.0, 1, X0, X1, round(60 * gesto)); y, z = Y_ZEWN + 339.5, -124.5; n = round(86 * gesto)
    for h in (3.0, 5.0): R.dodaj([(X0, y, z + h), (X1, y, z + h), (X1, y, z + h + .7), (X0, y, z + h + .7)], [(0, 1, 2, 3)], K(SAT))
    for i in range(n): x = X0 + (i + .5) * L / n; R.dodaj([(x - .4, y, z), (x + .4, y, z), (x + .4, y, z + 5.4), (x - .4, y, z + 5.4)], [(0, 1, 2, 3)], K(SAT))


def okna_brzucha():
    """Dwa rzędy okien warsztatów na brzuchu klingi głównej od strony planety."""
    los = np.random.default_rng(14); xs = np.linspace(-940, 940, 135)
    for y in (40.0, 60.0):
        z, n = brzeg('glowna', y); g = (0, -n[1], n[0]) if n[1] < 0 else (0, n[1], -n[0])
        R.okna(np.stack([xs, np.full(135, y + n[0] * .6), np.full(135, z + n[1] * .6)], 1), g, los, 2.6, .5, .42, -.1)


def wozek(x, y, z, dl=34, m=PORC):
    """Wózek obsługi na szynie obucha."""
    R.pudlo(x, y, z, dl, dl * .36, dl * .20, m, dl * .06); R.pudlo(x + dl * .08, y, z + dl * .19, dl * .6, dl * .30, dl * .10, w.soft, dl * .02); R.pudlo(x, y, z + dl * .28, dl * .7, dl * .33, dl * .05, m, dl * .03)


# ── Części ──
def _boczne(cewek, gesto=1.0):
    _wyciag(profil_wewn()); _wyciag(profil_zewn()); cewki('W', cewek, GLOWA['W']); cewki('Z', cewek, GLOWA['Z']); mikro_boczne(gesto)


def _glowna(cewek, dno=None, x0=X0, x1=X1, gesto=1.0):
    _wyciag(profil_glowny(dno), x0, x1); cewki('L', cewek, GLOWA['L'], x0, x1); cewki('P', cewek, GLOWA['P'], x0, x1); rowek_glowny(x0, x1, gesto); mikro_glowna(x0, x1, gesto)


def przeslo():
    """Przęsło odkrytego toru: trzy klingi, X od −946 do 946."""
    _glowna(CEWKI_ODKRYTE); _boczne(CEWKI_ODKRYTE); okna_brzucha(); wozek(-512, 420, -502, 30); wozek(388, Y_ZEWN + 355, -113, 24); wozek(210, Y_WEWN + 88, -290, 18)
    return R.czesc('Trasa · szyny', 'przeslo', szyny=True)


def tunel():
    """Segment tunelu: ten sam wierzch, rzadsze cewki i drobiazgi (budżet), klinga główna leży na posadzce."""
    _glowna(CEWKI_TUNEL, DNO_TUNELU, gesto=.5); _boczne(CEWKI_TUNEL, .5); return R.czesc('Trasa · szyny w tunelu', 'tunel', szyny=True)


def boczne():
    """Pod rampą i pod miastem: same pasy boczne, prosto na Z = −3600."""
    _boczne(CEWKI_TUNEL, .5); return R.czesc('Trasa · szyny boczne', 'rampa', szyny=True)


DL_RAMPY = L / 4                                     # wzór odcinka rampy; całą rampę (29 odcinków) składa i wygina siatki.po_osi
def x_rampy(baza): return [baza.X_RAMPY + (i + .5) * DL_RAMPY for i in range(int((baza.KM_RAMPY[1] - baza.KM_RAMPY[0]) * 1000 // DL_RAMPY))]


def rampa():
    """Ćwierć przęsła samej klingi głównej (X od −236,5 do 236,5), jeszcze prosta."""
    _glowna(CEWKI_TUNEL // 4, DNO_TUNELU, -DL_RAMPY / 2, DL_RAMPY / 2, .5); return R.czesc('Trasa · szyny na rampie', 'rampa', szyny=True)


# ── Zejście z miasta A i wyrzutnia (zejscie.py) ──
# Oś lotu opada o 3,6 km, więc pas główny i pasy boczne są tu osobnymi częściami. Odcinek główny ma tylko 473 m: `siatki.po_osi`
# gnie go po łuku i styki schodzą się na ułamek metra, a w grze może to robić shader (ten sam wzór osi co w `trasa.os_tab`).
DL_ODCINKA = L / 4
def odcinek_glowny():
    """Ćwierć przęsła odkrytej klingi głównej: przekrój, cewki i drobiazgi jak w `przeslo()`."""
    a, b = -DL_ODCINKA / 2, DL_ODCINKA / 2; _glowna(CEWKI_ODKRYTE // 4, None, a, b); los = np.random.default_rng(14); xs = np.linspace(a + 5, b - 5, 33)
    for y in (40.0, 60.0):
        z, n = brzeg('glowna', y); g = (0, -n[1], n[0]) if n[1] < 0 else (0, n[1], -n[0]); R.okna(np.stack([xs, np.full(33, y + n[0] * .6), np.full(33, z + n[1] * .6)], 1), g, los, 2.6, .5, .42, -.1)
    return R.czesc('Trasa · szyna główna, ćwierć przęsła', 'przeslo', szyny=True)


def boczne_odkryte():
    """Same pasy boczne odkrytego toru, na prosto (Z = −3600): pod opadającą klingą główną."""
    _boczne(CEWKI_ODKRYTE); wozek(388, Y_ZEWN + 355, -113, 24); wozek(210, Y_WEWN + 88, -290, 18); return R.czesc('Trasa · szyny boczne na zejściu', 'przeslo', szyny=True)


def dziob(dl=500.0, n=22):
    """Początek klingi głównej w kanale: przekrój zbiega się w ostrze, wierzch zostaje na swojej wysokości, a brzuch podchodzi do góry.
    X od 0 (styk z odcinkiem głównym) do −dl. Szczeliny cewek i środkowa nitka biegną aż do czubka."""
    P, M = profil_glowny(); P = np.asarray(P, float); m = len(P); t = (1 - np.cos(np.linspace(0, math.pi / 2, n))); W = []
    for q in t:                                                              # q = 0 przy styku, 1 na czubku
        sy = max(.018, (1 - q) ** .78 * (1 + .55 * q * (1 - q))); sz = max(.05, 1 - q ** 1.3 * .95); z = -468 + (P[:, 1] + 468) * np.where(P[:, 1] < -468, sz, 1.0) - 26 * q ** 3; W.append(np.stack([np.full(m, -dl * q), 28 * q + (P[:, 0]) * sy, z], 1))
    kol = [K(q[1]) if isinstance(q, tuple) and q and q[0] == 'panele' else K(q) for q in M]
    R.siec(np.array(W), lambda i, j: kol[j], zv=True, kat=15, odwroc=(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]).sum() < 0); R.zaslepka(W[-1], MOS, True)
    g = t[:-2]; z = -468 - 56 * np.maximum(.05, 1 - g ** 1.3 * .95) - 26 * g ** 3 + 5; b = 3.4 * np.maximum(.25, 1 - g); R.siec(np.stack([np.stack([-dl * g, 28 * g + b, z], 1), np.stack([-dl * g, 28 * g - b, z], 1)], 1), K(NITKA), kat=60)      # środkowa nitka światła prowadzi od czubka na tor
    return R.czesc('Trasa · dziób szyny głównej', 'rampa')      # bez znaku „szyny”: przekrój się tu zwęża, a kontrola porównuje wierzch wszystkich szyn
