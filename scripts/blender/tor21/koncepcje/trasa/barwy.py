# BARWY WSPÓLNE TRASY (z koncepcji „Struna”): szyny, platformy, fala, Struna odkryta i jej muszla w tunelu. Pozostałe otoczenia mają
# własne palety w swoich plikach. Barwy należą do sceny, więc moduł jest wczytywany od nowa w każdym miejscu (robi to koncepcja.py).
import warsztat as w

KOSC, PORC, TYT, GRA, MOS, SAT = w.bone, w.porcelain, w.titan, w.graphite, w.brass, w.champagne
SZKLO = w.glazing                                    # ciemne, polerowane wstawki klingi: odbijają planetę i Słońce
CIEMNY = w.nowy_kolor('Struna • cień', (.018, .024, .031))
GLEBIA = w.nowy_kolor('Struna • głębia', (.045, .058, .072))
POKLAD = w.nowy_kolor('Struna • pokład', (.105, .128, .150))
NITKA = w.nowy_kolor('Struna • nitka', (1.0, .56, .20), .81)
JALOWY = w.nowy_kolor('Struna • cewka jałowa', (.012, .10, .135), 1.0)
RAMIE = w.nowy_kolor('Struna • ramię', (.29, .285, .262))         # wsporniki ciemniejsze od pasów: z daleka nie zlewają się z nimi w biały dywan
OKNO = w.nowy_kolor('Struna • okno', (1.0, .66, .34), .61)
LAMPKA = w.nowy_kolor('Struna • światło czubka', (.45, .90, 1.0), .85)
SZCZELINA = w.nowy_kolor('Struna • szczelina lewitacji', (.07, .46, .58), 1.0)
OBRYS = w.nowy_kolor('Struna • obrys platformy', (.72, .90, 1.0), .85)
ZACISK = w.nowy_kolor('Struna • zacisk', (.10, .80, .95), 1.0)
ZAR = w.nowy_kolor('Struna • skrzela', (1.0, .40, .10), .81)
GUMA = w.void
STAL = w.nowy_kolor('Struna • stal palców', (.135, .152, .172))
FALA = w.nowy_kolor('Trasa • fala', (.13, .64, .82), 1.0)         # barwa cewki pod prądem; jasność mnoży fala.py
