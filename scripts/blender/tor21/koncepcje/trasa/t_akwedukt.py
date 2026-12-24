# OTOCZENIE „AKWEDUKT” pod miastem B: nawa na odcinku hamowania (przęsła 973–996), rampa i nawy boczne pod kanałem (997 i dalej).
# Bryły są w akwedukt_nawa.py; tu odmiany, zamknięcie przy muszli „Struny”, światła, wycięcia w mieście i sama rampa.
import math
import siatki
import szyny
import odcinki
import akwedukt_nawa as N
import akwedukt_prad as P

PELNE = 4                                            # tyle przęseł za początkiem rampy ma jeszcze ściany nawy głównej: widać je, dopóki okręt nie minie dna kanału


def studnia(n): return n < odcinki.RAMPA and n % 3 == 0                       # ostatnia tuż przed rampą, dalej co trzecie przęsło


def odmiana(n):
    if n >= odcinki.RAMPA: return 'przy_rampie' if n < odcinki.RAMPA + PELNE else 'boczne'
    return 'studnia' if studnia(n) else 'nawa'


ODMIANY = {'nawa': N.segment, 'studnia': lambda: N.segment(True), 'przy_rampie': N.boczna, 'boczne': lambda: N.boczna(False)}


def lampy(baza, przesla, okret):
    o = okret if okret is not None else przesla[0][1]; c = (1.0, .86, .69)
    for n, x in przesla:
        if not -8000 < x - o < 16000: continue
        if n < odcinki.RAMPA: N.swiatla(baza, x, studnia(n)); continue
        if n >= odcinki.RAMPA + PELNE + 1: continue
        z = baza.Z_TUNELU
        for s in (-1, 1): baza.swiatlo(x, s * 1900, z + 700, 1.4, (1700, 260), c, (0, s * .35, -1), na_osi=False); baza.swiatlo(x, s * 860, z - 560, 1.1, (1700, 200), c, (0, s * .35, 1), na_osi=False)
        if n == odcinki.RAMPA: baza.swiatlo(x, 0, -2730, 1.0, (1500, 1700), c, (0, 0, -1), na_osi=False)


def dodatki(baza, przesla, okret):
    for n, x in przesla:
        if studnia(n): baza.wytnij(x - 770, x + 770, -770, 770, -2800, -2350, 'studnia')
        if n == odcinki.RAMPA + PELNE - 1: o = N.koniec_scian(); o['otoczenie'] = 'akwedukt'; baza.postaw(o, [(x + 946, 0, baza.Z_TUNELU)], na_osi=False)
    P.postaw(baza, [q for q in przesla if q[0] < odcinki.RAMPA], okret, 'tunel', oczy=False)
    if any(n >= odcinki.RAMPA for n, _ in przesla): rampa(baza)


def rampa(baza):
    """Obudowa klingi na wznoszącej się osi, podpory pod nią, strop przed otworem i za nim, obramienie otworu w dnie kanału."""
    def wstaw(o, gdzie, **k): o['otoczenie'] = 'akwedukt'; baza.postaw(o, gdzie, **k)
    xs = szyny.x_rampy(baza); o, x = siatki.po_osi(N.policzki(), xs); wstaw(o, [(x, 0, 0)])
    for s, x in ((-1, xs[0]), (1, xs[-1])): wstaw(N.czolo_obudowy(s), [(x + s * szyny.DL_RAMPY / 2, 0, 0)])
    a, b = baza.otwor_rampy()[:2]; dno = -2700.0; wstaw(N.koniec_nawy(), [(baza.X_RAMPY, 0, baza.Z_TUNELU)], na_osi=False)
    for i in range(12):                                                      # podpory co 946 m, dopóki rampa jest pod dnem kanału
        x = baza.X_RAMPY + 1419 + i * 946; z = baza.os_lotu(baza.trasa.km(baza.S.miejsce, x))[0]; h = z - 735 - (baza.Z_TUNELU - 690)      # wierzch: spód skrzyni
        if h < 120: continue
        if z - 735 > dno - 40: break
        wstaw(N.slup(h, f'Akwedukt · podpora rampy {i + 1}'), [(x, 0, baza.Z_TUNELU - 690)], na_osi=False)
    dl = a - 30 - baza.X_RAMPY; wstaw(N.strop_przed_rampa(dl), [(baza.X_RAMPY + dl / 2, 0, dno)], na_osi=False)
    dl = 2 * 1892.0; wstaw(N.strop_przed_rampa(dl, 'Akwedukt · strop za otworem'), [(b + 60 + dl / 2, 0, dno)], na_osi=False)
    wstaw(N.rama_wylotu(a, b, 1175.0), [((a + b) / 2, 0, dno)], na_osi=False)


def zamkniecie(strona): return N.portal() if strona == 'poczatek' else None
