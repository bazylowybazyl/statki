# TRASA WYBRANA PRZEZ UŻYTKOWNIKA: szyny i platformy „Struny” na całej długości, otoczenie zmienia się odcinkami (odcinki.py).
# Ten plik tylko składa: szyny, falę, platformy i ruch stawia sam, a otoczenie każdego przęsła bierze z modułu, który za nie
# odpowiada. Moduł wczytuje się dopiero wtedy, gdy jego przęsło jest w miejscu. Umowa z modułami i podział plików: CZYTAJ.md obok.
#   parametry polecenia: moduly=o_akwedukt,kotwice — tylko te otoczenia (szybsza próba), ruch=0 — bez statków i małych platform,
#   czolo=<nazwa> — odmiana czoła miasta B (czolo_<nazwa>.py)
import importlib
import sys
import traceback
from pathlib import Path
TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
# Kontrola buduje wszystkie miejsca w jednym procesie, a barwy i siatki należą do sceny: każde miejsce zaczyna od świeżych modułów.
for _n, _m in list(sys.modules.items()):
    if _n != __name__ and getattr(_m, '__file__', None) and Path(_m.__file__).resolve().parent == TU: del sys.modules[_n]
import statki
import odcinki
import siatki
import szyny
import fala
import platformy

MIEJSCA = ('koniec_a', 'przedmiescie', 'odkryty', 'fabryka', 'podejscie', 'czolo_b', 'tunel_b', 'centrum')
TUNELE = ('tunel_b', 'centrum')                      # w obu stoi też rampa: z tunel_b widać ją na końcu prostej nawy
BRYLA_SZYN = szyny.BRYLA                             # przekroje kling: kontrola sprawdza, czy otoczenie naprawdę je trzyma
WIDOKI_JASNOSCI = ('tunel_szybki', 'tunel', 'rampa')
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
# Zakres toru w miejscu [m po łuku]. koniec_a zaczyna się za zejściem (wyrzutnię i zejście z własnymi szynami stawia zejscie.py), czolo_b i podejscie kończą się na mieście B.
ZAKRES = {'koniec_a': (60000, 300000), 'przedmiescie': (-42000, 160000), 'odkryty': (-70000, 160000), 'fabryka': (-135000, 160000), 'podejscie': (-135000, 103400), 'czolo_b': (-160000, 0), 'tunel_b': (-13000, 97000), 'centrum': (-75000, 45000)}


def numer(x, baza):
    """Numer przęsła ringu, w którym leży punkt x miejsca."""
    return int((baza.MIEJSCA[baza.S.miejsce] * 1000 + x) // baza.KROK)


def zbuduj(miejsce, baza):
    przesla = [(numer(x, baza), x) for x in baza.przesla_od_do(*ZAKRES[miejsce])]
    postaw_szyny(miejsce, baza, przesla)
    postaw_otoczenia(baza, przesla)
    postaw_calosci(miejsce, baza)
    if ARG.get('obwod', '0') != '0': import szkic_obwodu; szkic_obwodu.zbuduj(miejsce, baza, przesla)
    postaw_pojazdy(miejsce, baza)


# ── Szyny ──
def postaw_szyny(miejsce, baza, przesla):
    if miejsce not in TUNELE: return baza.postaw(szyny.przeslo(), [(x, 0, 0) for _, x in przesla])
    baza.postaw(szyny.tunel(), [(x, 0, 0) for n, x in przesla if n < odcinki.RAMPA])
    if przesla[-1][0] < odcinki.RAMPA: return
    baza.postaw(szyny.boczne(), [(x, 0, 0) for n, x in przesla if n >= odcinki.RAMPA], z_pasa=baza.Z_TUNELU)
    o, x = siatki.po_osi(szyny.rampa(), szyny.x_rampy(baza)); baza.postaw(o, [(x, 0, 0)]); baza.wytnij_rampe()


# ── Otoczenia ──
def wczytaj(nazwa, baza, gdzie):
    """Moduł otoczenia albo None z wyraźnym komunikatem: brak pliku to uwaga, błąd w środku — błąd kontroli. Kadr powstaje tak czy tak."""
    if not (TU / f'{nazwa}.py').exists(): baza.uwaga(f'BRAK OTOCZENIA: nie ma pliku {nazwa}.py, na przęsłach {gdzie} stoją same szyny'); return None
    return _proba(nazwa, baza, 'wczytanie', lambda: importlib.import_module(nazwa))


def _proba(nazwa, baza, co, f):
    try: return f()
    except Exception as e:                                                   # cudzy moduł w budowie nie może przewrócić kadru: zostają same szyny
        traceback.print_exc(); mj = traceback.extract_tb(e.__traceback__)[-1]; baza.uwaga(f'MODUŁ {nazwa}.py NIE DZIAŁA ({co}), stoją same szyny: {type(e).__name__}: {e} [{Path(mj.filename).name}:{mj.lineno}]', True); import warsztat as w
        w.V.clear(); w.F.clear(); w.M.clear(); siatki.B.czysc(); return None


def postaw_otoczenia(baza, przesla):
    wg = {}; tylko = ARG.get('moduly')
    for n, x in przesla:
        if m := odcinki.modul(n): wg.setdefault(m, []).append((n, x))
    for nazwa, lista in wg.items():
        if tylko is not None and nazwa not in tylko.split(','): print(f'  (pominięty moduł {nazwa}: moduly={tylko})', flush=True); continue
        n = [q for q, _ in lista]; mod = wczytaj(nazwa, baza, ', '.join(map(str, n)) if len(n) < 4 else f'{n[0]}–{n[-1]}')
        if mod: _proba(nazwa, baza, 'budowa', lambda: postaw_modul(baza, nazwa, mod, lista))


def postaw_calosci(miejsce, baza):
    """Jednorazowe budowle na krawędziach miast, spoza siatki przęseł: moduł z funkcją zbuduj(baza). Zejście z miasta A (przęsła 160–191)
    stawia też własne szyny, bo oś lotu opada. Czoło miasta B ma odmiany do wyboru: czolo=<nazwa> → czolo_<nazwa>.py."""
    lista = {'koniec_a': ['zejscie'], 'czolo_b': [f"czolo_{ARG['czolo']}"] if ARG.get('czolo') else []}.get(miejsce, []); tylko = ARG.get('moduly')
    if miejsce == 'czolo_b' and not lista: baza.uwaga('Czoło miasta B: brak czolo=<nazwa>, krawędź miasta zostaje surowa')
    for nazwa in lista:
        if tylko is not None and nazwa not in tylko.split(','): print(f'  (pominięty moduł {nazwa}: moduly={tylko})', flush=True); continue
        mod = wczytaj(nazwa, baza, 'krawędzi miasta')
        if mod: _proba(nazwa, baza, 'budowa', lambda: mod.zbuduj(baza))


def postaw_modul(baza, nazwa, mod, lista):
    """Odmiany modułu na jego przęsłach, zamknięcia przy kotwicach, lampy i dodatki."""
    wg = {}
    for n, x in lista: wg.setdefault(mod.odmiana(n), []).append((n, x))
    for klucz, gdzie in wg.items():
        if klucz is None: continue
        czesci = mod.ODMIANY[klucz](); rampa = all(n >= odcinki.RAMPA for n, _ in gdzie)
        for o in czesci if isinstance(czesci, (list, tuple)) else [czesci]: _postaw(baza, nazwa, o, gdzie, rampa)
    if hasattr(mod, 'zamkniecie'):
        for strona in ('poczatek', 'koniec'):
            gdzie = [(n, x) for n, x in lista if odcinki.sasiad_kotwicy(n) in (strona, 'oba')]
            if gdzie and (o := mod.zamkniecie(strona)): o['graniczna'] = True; _postaw(baza, nazwa, o, gdzie, False)
    if hasattr(mod, 'lampy'): mod.lampy(baza, lista, okret(baza))
    if hasattr(mod, 'dodatki'): mod.dodatki(baza, lista, okret(baza))


def _postaw(baza, nazwa, o, gdzie, rampa):
    n0 = gdzie[0][0]; o['otoczenie'] = odcinki.otoczenie(n0)
    if odcinki.graniczne(n0): o['graniczna'] = True
    if not o.get('rodzaj'): raise ValueError(f'część „{o.name}” nie ma o["rodzaj"]')
    for q in szyny.wejscia(o): baza.uwaga(f'{nazwa}: „{o.name}” wchodzi w szyny: {q}', True)
    baza.postaw(o, [(x, 0, 0) for _, x in gdzie], z_pasa=baza.Z_TUNELU if rampa else None)


# ── Platformy, ruch, fala ──
def okret(baza):
    """x Atlasa w renderowanym widoku; w kontroli pierwsze z jego miejsc; None, gdy go nie ma."""
    m = baza.S.miejsce; x = statki.okret(m); return x if x is not None or not statki._bez_statkow() or not statki.OKRETY[m] else statki.OKRETY[m][0]


def koniec_toru(miejsce, baza, pas):
    """Droga (od, do), na której leżą szyny tego pasa: światło cewek nie może wisieć w pustce."""
    a, b = ZAKRES[miejsce]; s = baza.przesla_od_do(a, b); a, b = s[0] - 946, s[-1] + 946
    if miejsce == 'koniec_a': a = -2 * baza.KROK if pas == 'glowny' else -baza.KROK      # szyny w kanale miasta A i na zejściu stawia zejscie.py
    return (a, szyny.x_rampy(baza)[-1] + szyny.DL_RAMPY / 2) if miejsce in TUNELE and pas == 'glowny' else (a, b)


def postaw_pojazdy(miejsce, baza):
    kol = baza.kolekcja_ruchu(); cewek = szyny.CEWKI_TUNEL if miejsce in TUNELE else szyny.CEWKI_ODKRYTE; ped = baza.S.ped
    def swiatlo(pas, szczeliny, nazwa, dl, rodzaj, xs, przeciw=False):
        a, b = koniec_toru(miejsce, baza, pas); z0, z1 = fala.zasieg(dl / 2, rodzaj); cale, ciete = [], []; rampa = lambda x: pas == 'glowny' and (miejsce in TUNELE and x + z1 > baza.X_RAMPY or miejsce == 'koniec_a' and x + z0 < 60000)      # oś lotu wznosi się albo opada: światło gnie się razem z nią
        for x in xs:
            q = x if ped else fala.siatka_x(baza, x, cewek)                  # nieruchome cewki: światło staje w ich podziałce, w pędzie nie ma to znaczenia
            if a <= x + z0 and x + z1 <= b and not rampa(x): cale.append(q)
            elif x + dl / 2 > a and x - dl / 2 < b: ciete.append(q)
        if cale: baza.postaw(fala.swiatlo(szczeliny, dl, 'Trasa · fala, ' + nazwa, rodzaj, cewek, ped, przeciw=przeciw), [(x, 0, 0) for x in cale], z_pasa=baza.Z_TUNELU, kolekcja=kol)
        for i, x in enumerate(ciete):
            if miejsce == 'koniec_a' and pas == 'glowny': q = fala.MOC[rodzaj]; a, b = max(a, x - dl * .41 - q['tyl'] * 1.35), min(b, x + dl * .41 + q['przod'] * 1.35)      # z góry widać, że słabsza fala jest ciemniejsza od jałowych cewek: urywa się tam, gdzie się z nimi zrównuje
            o = fala.swiatlo(szczeliny, dl, f'Trasa · fala przy końcu toru, {nazwa} {i + 1}', rodzaj, cewek, ped, a - x, b - x, przeciw)
            if o and rampa(x): o = siatki.po_osi(o, [x])[0]                     # na rampie cewki wspinają się razem z osią
            if o: baza.postaw(o, [(x, 0, 0)], z_pasa=None if rampa(x) else baza.Z_TUNELU, kolekcja=kol)
    xs = statki.platforma_okretu(miejsce, platformy.platforma('atlas')); a, b = koniec_toru(miejsce, baza, 'glowny')
    swiatlo('glowny', 'LP', 'Atlas', 1700, 'atlas', [x for x in xs if a < x < b])
    if ARG.get('ruch') == '0': return
    statki.ruch(miejsce, platformy.platforma, platformy.uchwyt_z)
    for pas, s in (('wewnetrzny', 'W'), ('zewnetrzny', 'Z')):
        wg = {}
        for n, x, q, _ in statki.rozklad(miejsce):
            if q == pas: wg.setdefault(n, []).append(x)
        for n, lista in wg.items(): m = platformy.MIARY[n]; swiatlo(pas, s, n + ', pas ' + pas, m['przod'] - m['tyl'], 'mala', lista, pas == 'zewnetrzny')
