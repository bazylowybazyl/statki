# PRÓBA PRZYRODY w centrum miasta B (nie koncepcja): dolina z rzeką i jeziorem, las, pasmo gór pod ścianą, klin zieleni
# w poprzek pasa, bulwar, tarasy na stokach i zagęszczony brzeg miasta. Wzór użycia `przyroda` (wspolne/PRZYRODA.md).


def krajobraz(przyroda):
    k = przyroda.Krajobraz(-15000, 26000, nazwa='proba')
    k.o['poziom'] = 18.0
    k.dolina(-13500, 25000, g0=2750)
    k.klin(-3900, szer_przy_dolinie=1900, szer_przy_kanale=900)
    k.gory(-13000, 20500, szczyt=3000, stopa=5350)
    k.kociol(1500, promien=1000, prog=720)
    k.jezioro(1800, 3900, dl=5200, szer=1500, poziom=15, kat=2)
    k.jezioro(-9600, 4000, dl=2500, szer=1000, poziom=11, kat=-8)
    k.rzeka([(23800, 5600), (19000, 4500), (14000, 5300), (9000, 4200), (4300, 4000), (0, 3900), (-3500, 4900), (-6500, 4200), (-9600, 4000)],
            szer=(70, 170), poziom=(40, 11))
    k.park(-3900, 2150, dl=820, szer=1050)
    k.bulwar(-400, 3900, jezioro=0)
    k.tarasy(5600, 8800, h0=60, h1=330)
    return k


def zbuduj(miejsce, baza):
    import przyroda
    if miejsce != 'centrum': return
    baza.wytnij_rampe()                                                  # otwór w dnie kanału z kontraktu; toru ta próba nie ma
    k = krajobraz(przyroda)
    k.postaw(baza)
    przyroda.zagesc(lambda s, t: (k.pas_brzegu(s, t, 60, 2600)) & (t > 700))


def kadr_wodospad():
    """Własny kadr koncepcji (`widok=wodospad`): amfiteatr z wodospadem znad łąki."""
    import przyroda
    return przyroda.kadr((-2300, 6100, 650), (-1040, 8400, 850), 50, miejsce='centrum')
