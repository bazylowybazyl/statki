# TUNEL PRZY PEŁNEJ PRĘDKOŚCI (przęsła 858–972): gładka muszla „Struny” ze wstęgami światła i powiekami otwartymi na poziomy miasta.
# Moduł otoczenia trasy (umowa: CZYTAJ.md). Szyny stawia rdzeń, tu jest wszystko dookoła nich:
#   struna_muszla.py   lamele, wstęgi, żebro, podłoga z postumentami pasów, ściana z galerią, miejsca na ekrany propagandy
#   struna_studnia.py  oko w powiekach: przezroczyste tafle i atrium z tarasami
#   struna_brama.py    przęsło 972: muszla przechodzi w nawę Akweduktu
import odcinki
import siatki as R
import struna_muszla as M
import struna_studnia as S

OSTATNIE = 972                                       # przejście w nawę


def odmiana(n):
    """Studnia co cztery segmenty, tak żeby przy środku kadru `tunel_szybki` (969) stało to, co w obrazie koncepcji."""
    return 'brama' if n == OSTATNIE else 'studnia' if n % 4 == 1 else 'tunel'


def tunel():
    M.podloga(); M.muszla(); M.rama_ekranow(); M.szyby_ekranow(); M.zebro(); M.drobiazgi(); return [R.czesc('Struna · tunel', 'tunel'), *M.ekrany('Ekran · tunel')]


def studnia():
    M.podloga(); M.muszla(True); M.rama_ekranow(); M.szyby_ekranow(); S.studnia(); M.drobiazgi(); return [R.czesc('Struna · tunel ze studnią', 'tunel'), *M.ekrany('Ekran · tunel przy studni')]


def brama():
    import struna_brama; return struna_brama.przeslo()


ODMIANY = {'tunel': tunel, 'studnia': studnia, 'brama': brama}
ZASIEG_LAMP = 16000.0


def lampy(baza, przesla, okret):
    """Łagodne światło ogólne tam, gdzie patrzy kamera; dalej wystarcza emisja wstęg."""
    def lampa(*a):
        baza.swiatlo(*a).visible_glossy = False                             # w szybach i tafli podłogi mają się odbijać wstęgi, nie lampy pomocnicze
    for n, x in przesla:
        if okret is None or not -6000 < x - okret < ZASIEG_LAMP: continue
        lampa(x, 0, 735, .34, (1800, 500), (.80, .90, 1.0))
        for y in (-1850, 1850): lampa(x, y, 560, .36, (1800, 300), (1.0, .84, .62))
        if odmiana(n) == 'studnia':                                          # dzień wpada od góry do studni i przez oko na tor
            lampa(x, -2300, 1380, 4.5, (1300, 900), (1.0, .95, .86)); lampa(x, -2050, 560, 1.6, (1200, 300), (1.0, .92, .80), (0, -.95, -.1)); lampa(x, -2000, 700, 1.6, (1100, 300), (1.0, .92, .80), (0, .8, -.6))
