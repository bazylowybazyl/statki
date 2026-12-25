# BARWY LEWEJ STRONY RINGU: lista dworca (`dworzec21/barwy.py`) i kilka powierzchni pokładu dopisanych na końcu, więc wspólne klocki (`siatka`,
# `drobne`) działają bez zmian. Kody alfy to słownik ringu (`materialTarasow`): 0 kamień w blokach, 0,035 gładka powierzchnia, 0,06 posadzka, 0,17 mosiądz,
# 0,26 pas sterowni, 0,41 ściana techniczna, 0,44 witryna, powyżej 0,55 świeci. Kodu 0,35 (okna mieszkań) tu nie ma i być nie może: pilnuje test `lewa21Zestaw`.
import sys
from pathlib import Path
import numpy as np

DWORZEC = Path(__file__).resolve().parents[1] / 'dworzec21'
if str(DWORZEC) not in sys.path: sys.path.append(str(DWORZEC))      # na końcu: moduły tego katalogu mają pierwszeństwo
import barwy

NOWE = [
    ('PLYTA', (.47, .445, .39), .06),            # jasna płyta pokładu i łóż
    ('PLYTA_C', (.115, .130, .155), .06),        # grafitowy pas jezdny, wnętrze łoża
    ('PLYTA_S', (.27, .262, .240), .06),         # średni ton: obrzeża, ścieżki
    ('TECH', (.40, .42, .44), .41),              # ściana techniczna: panele, żaluzje, oprawy robocze; bez okien
    ('TECH_C', (.235, .265, .30), .41),
    ('STEROWNIA', (.10, .16, .20), .26),
    # witryna: barwa niesie wymiary, nie kolor (szerokość pola / 200, wysokość kondygnacji / 200, podłoga w ułamku kondygnacji)
    ('WITRYNA', (24 / 200, 20 / 200, 0.0), .44),
    ('BURSZTYN', (1.0, .46, .070), .81),         # droga małych statków z kosmosu
    ('TURKUS_S', (.040, .40, .46), .61),         # przygaszony turkus: wolne łoże, linie obsługi
    ('TURKUS_L', (.10, .80, .90), .81),          # szeroki pas świecący na krawędzi kei
    ('KREG', (1.0, 1.0, 1.0), .81),              # okrąg przy łożu, odcinek zapalony zawsze: barwę daje gra ze stanu łoża
    ('LAMPA_ST', (1.0, 1.0, 1.0), .85),          # lampa masztu wezwania: barwę daje gra ze stanu platformy
    ('CEWKA', (.62, .255, .085), .17),           # miedź uzwojeń w rozdzielni
    ('JEZDNIA', (.300, .281, .240), .06),        # droga kołowania: ta sama porcelana co pokład, o ton ciemniejsza, satynowa
    ('KORYTO', (.225, .216, .196), .06),         # dno łoża: jeszcze ciemniejsze, żeby statek odcinał się od płyty
    # rabaty i trawniki: zieleń przygaszona i ciepła, bliżej porcelany i mosiądzu; kod .11 to powierzchnia bez spoin płyt, plamy i przetarcia nakłada wypiek (`lewa21-gry.mjs`, `trawa`)
    ('OLIWKA', (.080, .098, .046), .11), ('OLIWKA_J', (.128, .138, .066), .11),
    ('TURKUS_W', (.030, .245, .275), .81),       # strzałka wezwania w spoczynku: 30% jasności sygnału stacji
    ('EKRAN_T', (.010, .026, .050), .035),       # tło tablicy w spoczynku; treść gry (siatka `ekrany`) wisi 2,5 m przed nim
    ('EKRAN_L', (.060, .50, .57), .81),          # rysunek spoczynkowy tablicy: strzałka i linie rozkładu
    ('ROLETA', (.170, .200, .245), .035),        # segmenty wrót technicznych
    ('ROLETA_C', (.060, .092, .150), .035),
    ('WODA_C', (.022, .135, .165), .06),         # płytki basen: ciemniejsza od miasta, odbija niebo
    ('OKO', (.62, .44, .26), .61),               # oko w dachu hali nad portalem: ciepłe, przygaszone, żeby nie wybielało się z daleka
    ('CIEPLO_P', (.66, .39, .175), .61),         # szklana ściana pawilonu z daleka: tyle światła, ile z bliska daje jego wnętrze
    ('KREG_Z', (1.0, 0.0, 1.0), .81),            # odcinek okręgu łoża, który świeci tylko przy zajętym łożu (zielony kanał 0; `KREG` — zawsze)
    ('SZKLO_D', (.178, .162, .141), .035),       # szklany dach hali z daleka: szkło, wręgi i perony razem, dobrane do bliższego poziomu w dzień i w nocy
    ('OGROD_S', (.215, .222, .150), .11),        # szklarnia i palmiarnia z daleka: szkło, wręgi, korony i chodnik razem; ton zmierzony na zrzucie z gry
    ('TRAWNIK_D', (.190, .188, .140), .11),
    ('BRAMY_D', (.235, .205, .160), .035),       # parter hali z daleka: kamień, ciemne rolety i ich lampy razem
    ('CIEPLO_D', (.34, .20, .095), .61),         # oświetlone arkady i wnętrza z daleka: kamień i światło razem
    # dok z daleka: średnie barwy modelu `Pochylnia` (razem z wypieczonym cieniem), żeby zmiana postaci nie zmieniała tonu
    ('DOK_LUK', (.215, .186, .148), .035), ('DOK_CIEN', (.120, .098, .070), .035), ('DOK_BELKA', (.104, .083, .059), .035),
    ('DOK_PLYTA', (.104, .112, .117), .035), ('DOK_SUWNICA', (.206, .109, .025), .11), ('DOK_HALA', (.172, .164, .146), .035), ('DOK_WROTA', (.22, .115, .045), .61),
]
if barwy.BARWY[-1][0] != NOWE[-1][0]: barwy.BARWY.extend(NOWE)
barwy.NUMER.update({n: i for i, (n, _, _) in enumerate(barwy.BARWY)}); vars(barwy).update(barwy.NUMER)
globals().update(barwy.NUMER)
tabela = barwy.tabela


def witryna(pole, pietro, dol):
    """Numer barwy witryny o podanym polu i kondygnacji [m]; `dol` — wysokość podłogi. Każdy zestaw liczb to osobny wpis na końcu listy."""
    w = (round(pole / 200, 4), round(pietro / 200, 4), round(dol / pietro % 1, 4)); n = 'WITRYNA_%g_%g_%g' % w
    if n not in barwy.NUMER: barwy.NUMER[n] = len(barwy.BARWY); barwy.BARWY.append((n, w, .44)); setattr(barwy, n, barwy.NUMER[n])
    return barwy.NUMER[n]


def do_obrazow():
    """W Blenderze nie ma gry, która daje barwę ze stanu: okręgi łóż dostają ciepłą barwę zajętego miejsca, a lampy masztów turkus „można wezwać”."""
    for n, c in (('KREG', (1.0, .58, .25)), ('KREG_Z', (1.0, .58, .25)), ('LAMPA_ST', (.08, .80, .76))): i = barwy.NUMER[n]; barwy.BARWY[i] = (n, c, barwy.BARWY[i][2])


def bez_ekranow(b):
    """Bufor bez płaszczyzn na treść gry (`TABLICA`): w Blenderze nikt jej nie kładzie, więc widać stan spoczynkowy tablic, który jest za nią."""
    for i, m in enumerate(b.m): w = m != barwy.NUMER['TABLICA']; b.p[i], b.n[i], b.m[i] = b.p[i][w], b.n[i][w], m[w]
    return b
