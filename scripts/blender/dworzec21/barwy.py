# BARWY DWORCA: (nazwa, barwa liniowa, kod alfy). Kody wspólne z zestawem ringu (słownik w KONTRAKT-tor-ringu-planety21.md);
# powyżej 0,55 świeci. Kod 0 to kamień w blokach, 0,035 gładka blacha, emalia, zieleń i dno. Numer na liście to numer materiału w `siatka.Bufor`. Kodu 0,35 (fasada z oknami mieszkań) dworzec nie używa.
BARWY = [
    ('KAMIEN', (.60, .560, .475), 0.0),          # jasny wapień: pylony, łuki, wieże
    ('KAMIEN_J', (.73, .690, .605), .035),        # porcelana: gzymsy, obramienia, balustrady
    ('KAMIEN_C', (.345, .325, .285), .035),       # wnęki i tylne ściany
    ('COKOL', (.150, .158, .172), 0.0),          # ciemny granit cokołu
    ('GRANAT', (.022, .055, .135), .035),        # emalia w płycinach i na kopułach
    ('MOSIADZ', (.80, .47, .145), .17),
    ('MOSIADZ_C', (.36, .205, .070), .17),       # szprosy pod światło
    ('GRAFIT', (.055, .066, .080), .035),
    ('STAL', (.29, .32, .35), .035),
    ('POSADZKA', (.36, .335, .285), .06),        # jasny marmur peronów
    ('POSADZKA_C', (.135, .125, .115), .06),     # ciemny pas marmuru
    ('TOROWISKO', (.032, .040, .050), .035),
    ('CIEPLE', (1.0, .56, .235), .61),           # oświetlone wnętrza i witryny
    ('LAMPA', (1.0, .64, .31), .81),             # listwy lamp
    ('KLOSZ', (.66, .385, .165), .81),           # kule kandelabrów: ciepły bursztyn, z bliska nie wypala się do bieli
    ('BIALE', (.80, .90, 1.0), .85),             # zimne oprawy nad torami
    ('LITERY', (1.0, .72, .36), .89),
    ('CYJAN', (.055, .74, .87), 1.0),            # prowadzenie ruchu
    ('SZKLO_M', (.050, .115, .125), .47),        # szkło malowane: dalekie poziomy i małe witryny
    ('SZYBA', (.90, .955, .970), .471),          # prawdziwa szyba hal i dachów
    ('GALERIA', (.88, .95, .94), .474),          # szyba w metalowych ramach, okna arkad
    ('ZIELEN', (.052, .150, .050), .035),
    ('ZIELEN_J', (.115, .235, .070), .035),
    ('DREWNO', (.30, .150, .060), .035),
    ('WODA', (.020, .33, .37), .035),
    ('CZERWIEN', (1.0, .060, .025), .81),        # światła końca toru
    ('TABLICA', (.008, .018, .034), 0.0),        # podkład tablic odjazdów i ekranów, treść daje osobna siatka
    ('TARCZA', (1.0, .90, .70), .68),            # podświetlona tarcza zegara; wskazówki rysuje gra
    ('BIEL', (.80, .785, .745), .035),            # lakier pociągów
    ('SZYBA_P', (.012, .020, .030), .47),        # szyby pociągów
    ('MUSZLA', (.78, .745, .690), .035),          # biel miasta rozrywki
    ('MACICA', (.70, .72, .74), .035),
    ('KORAL', (1.0, .30, .20), .81),
    ('SKORA', (.42, .24, .15), 0.0),
    ('KORONA', (.060, .135, .035), 0.0),         # korony drzew z brył: w grze tylko z daleka, z bliska stoi obrazek drzewa z atlasu
    ('KORONA_J', (.115, .200, .055), 0.0),
    ('KORONA_K', (.62, .30, .34), 0.0),          # drzewa kwitnące
    ('OKNO_D', (.30, .185, .095), .41),          # witraż z daleka: wnętrze świeci od dołu, wyżej szkło ze szprosami (wzór w materiale gry)
    ('OKNO_C', (.115, .075, .045), .035),
    ('SCHODY_D', (.50, .465, .400), .035),       # podstopnie i bieg schodów z daleka
    ('DACH_D', (.235, .215, .165), .035),        # szklane sklepienie z daleka: szkło, szprosy i oświetlone perony razem
    ('OGROD_D', (.205, .245, .150), .035),       # taras ogrodowy z daleka: posadzka, trawniki i korony razem
    ('MUR_D', (.50, .400, .270), .035),          # czoło tarasu z daleka: kamień i świecące łuki razem
    ('PLAC', (.105, .112, .122), 0.0),           # płyta postojowa pod molem: ciemne i jasne bloki
    ('PLAC_J', (.215, .212, .200), 0.0),
]
NUMER = {n: i for i, (n, _, _) in enumerate(BARWY)}
globals().update(NUMER)
KORONY = (KORONA, KORONA_J, KORONA_K)      # noqa: F821
SZKLA = (SZYBA, GALERIA)          # noqa: F821 — przezroczyste arkusze: osobny rysunek w grze


def tabela():
    import numpy as np
    return np.array([(*b, k) for _, b, k in BARWY], np.float32)
