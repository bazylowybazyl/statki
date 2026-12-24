# ZEJŚCIE Z MIASTA A I WYRZUTNIA (przęsła 158–191): pierwsze 10 sekund przejazdu. Wszystko, co stoi między ostatnimi przęsłami kanału
# a zwykłym torem od przęsła 192, razem z własnymi szynami, bo oś lotu opada tu z 0 na −3600.
#   zejscie_plan.py       wysokości, kaskada tarasów, kolejność miasta          zejscie_estakada.py   sierpy, widełki na wrędze, ściąg, mosty
#   zejscie_miasto.py     dno Grzbietu, cokoły, las, odmiany na tarasach        zejscie_wyrzutnia.py  jarzma cewek, łoże, portal kanału
# koncepcja.py woła `zbuduj(baza)` w miejscu „koniec_a”; falę światła i platformę Atlasa stawia sama, na tej samej osi.
# Próby: moduly=zejscie, a z częściami do pominięcia: bez=miasto,wyrzutnia,estakada
import sys
import statki
import platformy
import siatki
import szyny
import zejscie_plan as Z
import zejscie_estakada as E
import zejscie_miasto as M
import zejscie_wyrzutnia as W

BEZ = next((a[4:].split(',') for a in sys.argv if a.startswith('bez=')), [])


def szyny_zejscia(baza):
    """Klinga główna: osiem prostych odcinków w kanale, dalej wygięte wzdłuż osi. Pasy boczne prosto od wnętrza kadłuba."""
    q = szyny.odcinek_glowny(); d = baza.KROK / 4; dy = baza.KROK ** 2 / (8 * baza.R_RINGU)      # zwykłe przęsło jest prostą styczną do ringu i na końcu wystaje poza łuk o 7 cm; wygięta klinga leży cała o tyle dalej, więc styk z przęsłem 192 schodzi się co do centymetra
    o, xm = siatki.po_osi(q, [-d * (i + .5) for i in range(8)], 'Wyrzutnia · szyna główna w kanale'); o['rodzaj'] = 'rampa'; baza.postaw(o, [(xm, dy, 0)]); baza.postaw(szyny.dziob(), [(-2 * baza.KROK, dy, 0)])
    for i in range(4 * (Z.N1 - Z.N0)):
        x = d * (i + .5); o, xm = siatki.po_osi(q, [x], f'Zejście · szyna główna {i + 1}'); baza.postaw(o, [(xm, dy, 0)])
    baza.postaw(szyny.boczne_odkryte(), [(Z.srodek(n), 0, 0) for n in range(Z.N0 - 1, Z.N1)], z_pasa=baza.Z_TUNELU)


def zbuduj(baza):
    postaw = lambda o, ny, wz=0.0: baza.postaw(o, [(Z.srodek(n), 0, wz) for n in ny], z_pasa=baza.Z_TUNELU); przesla = range(Z.N0, Z.N1)
    def grupy(f, ny=przesla):
        g = {}
        for n in ny: g.setdefault(f(n), []).append(n)
        return g.items()
    baza.wytnij(-5500, 62000, -1175, 1175, -2350, 1500, 'kanał nad wyrzutnią: ruch z gry omija skrajnię toru')
    szyny_zejscia(baza)
    if 'estakada' not in BEZ:
        for n in przesla:
            for o in E.estakada(n): postaw(o, [n])
    # dno: taki sam przekrój jak w Grzbiecie; na przęśle z pierścieniem tańsza zielona aleja, bo pierścień zabiera cały budżet
    for (sierpy, tani), ny in grupy(lambda n: (Z.sierp(Z.srodek(n)), Z.miasto(n) == 'S')): postaw(M.dno(E.wregi_dolne if sierpy else M.P.wregi, tani, f'{"sierpami" if sierpy else "widełkami"}{", tańsze" if tani else ""}'), ny)
    postaw(M.czolo_kregoslupa(), [Z.N0])
    if 'miasto' not in BEZ:
        for (k, koniec), ny in grupy(lambda n: (Z.kondygnacje(n), Z.koniec_grupy(n))):
            if k: postaw(M.cokol(k, koniec), ny)
        for k, ny in grupy(Z.kondygnacje):
            if k: postaw(M.ekran(k), ny)
        for (lit, wysoko), ny in grupy(lambda n: (Z.miasto(n), Z.miasto(n) != 'S' or Z.kondygnacje(n) > 0)):
            o = M.miasto(lit, wysoko); baza.postaw(o, [(Z.srodek(n), 0, Z.taras(n)) for n in ny], z_pasa=baza.Z_TUNELU)
        for (lit, sierpy), ny in grupy(lambda n: (Z.miasto(n), Z.sierp(Z.srodek(n))), [n for n in przesla if Z.kondygnacje(n) <= 13]):      # wyżej budżet przęsła zabiera cokół
            if o := M.dodatki(lit, E.z_dolnej if sierpy else None): postaw(o, ny)
    if 'wyrzutnia' not in BEZ:
        W.zbuduj(baza); x = statki.okret('koniec_a')
        if x is not None: W.fala_jarzm(baza, x)
        elif not statki._bez_statkow():                                      # ujęcie bez Atlasa: platforma czeka w jarzmach na wysokości osi lotu
            o = platformy.platforma('atlas'); o['rozmiar'] = 'duza'; baza.postaw(o, [(baza.trasa.OKRET_START, 0, 0)])
