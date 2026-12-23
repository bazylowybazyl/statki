# PRÓBA (nie koncepcja): wzór użycia przezroczystego szkła gry w trzech miejscach, w których ma być na trasie.
#   render.py -- koncepcja=proba-szklo widok=zblizenie nazwa=szklo m=odkryty okret=brak oko=-900,900,330 cel=0,2300,40 fov=42
# Zasady: szyba to `w.tafla` — jeden arkusz bez grubości, z normalną na zewnątrz, cięty na żebrach; konstrukcję robią zwykłe bryły
# przed szybą i za nią; za szybą stoi wnętrze z własnym światłem (listwy `strip` / `soft`, okna `glazing`), bo inaczej widać czarną
# dziurę. Zwykłe okna w ścianach zostają malowane: `w.glazing`.
import math
import random
import warsztat as w

MIEJSCA = ('odkryty',)


def sklepienie(x0, x1, y, z, r, h, pol, szklo, rama, los, co_ile=6):
    """Długi dach z tafli: łuk w poprzek, żebra co przęsło tafli; w środku ziemia, krzewy i linia światła pod kalenicą."""
    luk = [(y - r * math.cos(math.pi * k / co_ile), z + h * math.sin(math.pi * k / co_ile)) for k in range(co_ile + 1)]; n = round((x1 - x0) / pol)
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        for (ya, za), (yb, zb) in zip(luk, luk[1:]): w.tafla([(a, ya, za), (b, ya, za), (b, yb, zb), (a, yb, zb)], szklo, (0, (ya + yb) / 2 - y, (za + zb) / 2 - z + 1))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        for (ya, za), (yb, zb) in zip(luk, luk[1:]): w.beam((x, ya, za), (x, yb, zb), 3.2, rama)
    for ya, za in luk[1:-1]: w.beam((x0, ya, za), (x1, ya, za), 2.0, rama)
    w.block((x0 + x1) / 2, y, z - 14, x1 - x0, 2 * r + 24, 14, w.porcelain, 0, 3); w.block((x0 + x1) / 2, y, z, x1 - x0 - 4, 2 * r - 14, 1.5, w.lawn)
    w.block((x0 + x1) / 2, y, z + h - 9, x1 - x0 - 8, 5, 2, w.strip)          # światło wnętrza biegnie wzdłuż, nie w rytmie
    for _ in range(int((x1 - x0) * r / 900)):
        x, yy, q = los.uniform(x0 + 8, x1 - 8), y + los.uniform(-.7, .7) * r, los.uniform(5, 11); w.drum(x, yy, z + 1, q * .5, q * .9, w.foliage, 6, q); w.drum(x, yy, z + 1 + q * .9, q, q * 1.1, w.foliage, 6, q * .3)


def okno_studni(x, y, z, szer, wys, pol, szklo):
    """Wielkie okno od strony toru (−Y): słupy i rygle, za szybą trzy tarasy z balustradą, oknami i światłem pod stropem."""
    n, m = round(szer / pol), round(wys / pol)
    for i in range(n):
        for j in range(m): a, b, c, d = x + i * pol, x + (i + 1) * pol, z + j * pol, z + (j + 1) * pol; w.tafla([(a, y, c), (b, y, c), (b, y, d), (a, y, d)], szklo, (0, -1, 0))
    for i in range(n + 1): w.block(x + i * pol, y, z, 5, 14, wys, w.porcelain)
    for j in range(m + 1): w.block(x + szer / 2, y, z + j * pol - 2, szer + 5, 9, 4, w.brass)
    for k in range(3):
        zz = z + k * wys / 3; w.block(x + szer / 2, y + 90, zz, szer, 130 - k * 20, 6, w.porcelain); w.block(x + szer / 2, y + 26 + k * 20, zz + 6, szer - 6, 1.2, 5, w.champagne)
        w.block(x + szer / 2, y + 150, zz, szer, 8, wys / 3, w.glazing); w.block(x + szer / 2, y + 90, zz + wys / 3 - 6, szer - 10, 8, 3, w.strip); w.block(x + szer / 2, y + 60, zz + 6, szer * .8, 16, 3, w.lawn)
    w.block(x + szer / 2, y + 85, z + wys, szer + 20, 200, 10, w.porcelain); w.block(x + szer / 2, y + 160, z - 6, szer + 20, 14, wys + 6, w.bone)


def zbuduj(miejsce, baza):
    los = random.Random(21)
    w.block(0, 2350, -130, 1892, 700, 110, w.titan, 0, 8)
    sklepienie(-700, -160, 2210, 0, 90, 74, 45, w.szyba, w.champagne, los)     # dach ogrodu Grzbietu
    sklepienie(-120, 420, 2210, 0, 90, 74, 60, w.galeria, w.titan, los)        # pasaż Akweduktu: stal i jaśniejsza tafla
    okno_studni(480, 2140, -10, 360, 240, 60, w.szyba_b)                       # okno studni
    for x, m in ((-430, w.szyba_c), (-370, w.szyba)): w.tafla([(x - 25, 2080, 4), (x + 25, 2080, 4), (x + 25, 2080, 60), (x - 25, 2080, 60)], m, (0, -1, 0))      # dwie luźne tafle: przydymiona i czysta
    o = w.czesc('Próba szkła'); o['rodzaj'] = 'przeslo'; baza.postaw(o, [(baza.przesla_od_do(-1000, 1000)[0], 0, 0)])
