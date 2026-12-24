# PRÓBA (nie koncepcja): celowo łamie każdą regułę kontroli; ma dać błędy wymienione w komentarzach.
import warsztat as w


def zbuduj(miejsce, baza):
    w.block(0, 0, -640, 1892, 1500, 120, w.graphite)
    w.beam((-900, -1300, 300), (900, 1300, 300), 60, w.steel)            # końce poza skrajnią, środek w niej
    w.block(900, 1100, -500, 92, 100, 300, w.signal)                      # nierówny styk i skrajnia pasa bocznego nietknięta
    o = w.czesc('Próba · zła belka'); o['rodzaj'] = 'przeslo'
    w.block(0, 0, -900, 800, 800, 250, w.bone)                            # w tunelu: poniżej −4350
    d = w.czesc('Próba · za nisko')                                       # bez rodzaju: ostrzeżenie
    x0, x1 = {'koniec_a': (1500, 30000), 'odkryty': (-10000, 20000), 'czolo_b': (-30000, -1500), 'centrum': (-26000, -500)}[miejsce]
    os = [(x, 0, 0) for x in baza.przesla_od_do(x0, x1)]
    baza.postaw(o, os); baza.postaw(d, os)
    # Te same nazwy w dwóch miejscach: na końcu miasta A obie części poprawne, na odkrytym zły styk i zajęty kod barwy.
    dobrze = miejsce == 'koniec_a'
    if miejsce in ('koniec_a', 'odkryty'):
        w.block(0, 0, -700, 1892, 1300, 100, w.graphite)
        if not dobrze: w.block(846, 2300, -700, 200, 200, 300, w.porcelain)
        a = w.czesc('Próba · wspólna nazwa, styk')
        w.block(0, 0, -700, 1892, 1300, 100, w.graphite if dobrze else w.nowy_kolor('zajety', (1, 0, 0), .70)); b = w.czesc('Próba · wspólna nazwa, barwa')
        for q, x0 in (a, 70000), (b, 80000): q['rodzaj'] = 'przeslo'; baza.postaw(q, [(x, 0, 0) for x in baza.przesla_od_do(x0, x0 + 6000)])
    if miejsce == 'odkryty':
        w.block(0, 1550, -30, 200, 200, 60, w.bone)                       # w skrajni pasa zewnętrznego
        w.block(0, 0, -900, 100, 6200, 40, w.steel)                       # szerzej niż |Y| = 2900
        a = w.czesc('Próba · na pasie bocznym'); a['rodzaj'] = 'wierza'   # nieznany rodzaj
        baza.postaw(a, [(500, 0, 0)])
        w.block(0, 0, -700, 1892, 1500, 100, w.graphite); b = w.czesc('Próba · wyróżnione'); b['rodzaj'] = 'wyroznione'
        baza.postaw(b, [(x, 0, 0) for x in baza.przesla_od_do(22000, 26000)])   # przekrój inny niż w przęśle zwykłym
        w.block(0, 0, -700, 1892, 1300, 100, w.graphite); z = w.czesc('Próba · zwykłe równe'); z['rodzaj'] = 'przeslo'
        baza.postaw(z, [(x, 0, 0) for x in baza.przesla_od_do(26000, 30000)])   # samo w sobie zgodne, do wyróżnionego nie pasuje
        w.block(0, 0, -500, 2000, 950, 700, w.titan); p = w.czesc('Próba · za duża platforma'); p['rodzaj'] = 'platforma'
        baza.postaw(p, [(0, 0, 0)])
        for i in (0, 1):                                                  # każda część w wymiarach, razem 2700 m
            w.block(0, 0, -400, 1500, 800, 300, w.titan); p = w.czesc(f'Próba · platforma, część {i}'); p['rodzaj'] = 'platforma'
            baza.postaw(p, [(40000 + 1200 * i, 0, 0)])
        w.block(0, 0, -200, 640, 360, 300, w.titan); p = w.czesc('Próba · platforma obok pasa'); p['rodzaj'] = 'platforma'
        baza.postaw(p, [(50000, 1750, 0)])                                  # wychodzi ze skrajni pasa zewnętrznego w bok
        w.block(0, 0, -200, 640, 360, 300, w.titan); p = w.czesc('Próba · literówka w Ruchu'); p['rodzaj'] = 'platfrma'
        baza.postaw(p, [(60000, 1550, 0)], kolekcja=baza.kolekcja_ruchu())  # nieznany rodzaj także w kolekcji „Ruch”
        for i in range(700): w.block(-800 + i * 2, 0, -900, 1, 1, 1, w.bone)
        for q in range(8):                                                 # każda siatka w budżecie, suma na przęśle nie
            g = w.czesc(f'Próba · gęsta {q}', None) if w.V else g
            g['rodzaj'] = 'przeslo'; baza.postaw(g, [(baza.przesla_od_do(0, 2000)[0], q * 3, 0)] )
    if miejsce == 'koniec_a':
        w.block(0, 1550, -200, 300, 900, 500, w.porcelain, 20); c = w.czesc('Próba · portal zasłonięty'); c['rodzaj'] = 'czolo'
        baza.postaw(c, [(0, 0, -3600)], na_osi=False)
    if miejsce == 'czolo_b':
        for i, h in enumerate((1300, 900)):                                 # przęsło z dwóch połówek o różnych przekrojach
            w.block(0, 2700, -690, 946, 195, h, w.porcelain); p = w.czesc(f'Próba · połówka {i}'); p['rodzaj'] = 'tunel'
            baza.postaw(p, [(x + 946 * i - 473, 0, 0) for x in baza.przesla_od_do(0, 6000)])
    if miejsce == 'centrum':
        for q in range(900): w.block(-230 + q % 230 * 2, q // 230 * 2, -700, 1, 1, 1, w.bone)
        g = w.czesc('Próba · gęsta rampa'); g['rodzaj'] = 'rampa'; baza.postaw(g, [(x, 0, 0) for x in range(-13500, -500, 473)])
        w.block(0, 0, -600, 10, 10, 10, w.bone); d = w.czesc('Próba · daleki znak rampy'); d['rodzaj'] = 'rampa'
        baza.postaw(d, [(-29000, 0, -600), (20000, 0, -3000)])              # nie rozcieńcza sumy: liczy się najcięższe 13,8 km
