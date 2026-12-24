# ŻYWY GRZBIET — platformy: katamaran na dwóch płozach. Porcelanowe pontony lewitują nad szynami, między nimi rozpięte są łuki
# jak żebra, na nich leży łoże pod kadłubem. Z pontonów wyrastają pazury: przegub, ramię, siłownik i szczęka z gumową okładziną.
# Od kosmosu (+Y) pazurów jest więcej i są grubsze, bo tam przy 30 km/s działa 15 g.
from narz import *
import statki
from tor import Y_SZYNY

UCHWYT_Z = -150.0
LUZ = .5


def bezier(p0, p1, p2, p3, n):
    return [tuple((1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(n + 1))]


def wstega(pkt, x, szer, gr, m, spod=None, zakres=(0.0, 1.0)):
    """Ramię o zmiennym przekroju w płaszczyźnie poprzecznej: `pkt` (y, z), szerokość wzdłuż X i grubość jako funkcje 0…1;
    `zakres` — jaki kawałek całego ramienia opisują punkty."""
    pier = []; n = len(pkt)
    for i, (y, z) in enumerate(pkt):
        a, b = pkt[max(0, i - 1)], pkt[min(n - 1, i + 1)]; l = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; ny, nz = -(b[1] - a[1]) / l, (b[0] - a[0]) / l
        t = zakres[0] + (zakres[1] - zakres[0]) * i / (n - 1); s, g = szer(t) / 2, gr(t) / 2
        pier.append([(x + u * s, y + ny * g * v, z + nz * g * v) for u, v in ((-.72, -1), (.72, -1), (1, -.62), (1, .50), (.66, 1), (-.66, 1), (-1, .50), (-1, -.62))])
    loft(pier, [spod or m, m, m, m, m, m, m, m])


def pancerz(pkt, x, szer, gr, ile, m, rdzen=tytan, swiatlo=None, szew=.012, co=0):
    """Ramię z rdzeniem i osobnymi płytami pancerza: w szczelinach widać tytan, sworznie i światło stanu."""
    n = len(pkt) - 1; wstega(pkt, x, lambda t: szer(t) * .66, lambda t: gr(t) * .62, rdzen)
    for k in range(ile):
        a, b = k / ile + (szew if k else 0), (k + 1) / ile - (szew if k < ile - 1 else 0); cz = max(2, round((b - a) * n) + 1); q = []
        for i in range(cz + 1):
            t = (a + (b - a) * i / cz) * n; j = min(n - 1, int(t)); f = t - j; q.append(tuple(u + (v - u) * f for u, v in zip(pkt[j], pkt[j + 1])))
        wstega(q, x, szer, gr, m if (k + co) % 3 != 2 else satyna, perla, (a, b))
        if k:
            t = k / ile * n; j = min(n - 1, int(t)); y, z = (u + (v - u) * (t - j) for u, v in zip(pkt[j], pkt[j + 1])); w2, g2 = szer(k / ile), gr(k / ile)
            for e in (-1, 1): rura([(x + e * w2 * .30, y, z), (x + e * w2 * .53, y, z)], g2 * .20, mosiadz, 8, True)
            if swiatlo: rura([(x - w2 * .345, y, z), (x + w2 * .345, y, z)], g2 * .10, swiatlo, 5)


def ponton(y, x0, x1, zd, zg, szer, s, los, duzy):
    """Płoza o kształcie łodzi: ostry dziób, ścięta rufa, pas okien załogi, pod spodem magnesy i szczelina lewitacji."""
    L = x1 - x0; b = szer / 2; h = zg - zd
    prof = [(-.72, 0), (.72, 0), (1, .22), (1, .58), (.70, 1), (-.70, 1), (-1, .58), (-1, .22)]
    stacje = ((0, .66, .10, .84), (.012, .80, .04, .92), (.06, 1, 0, 1), (.72, 1, 0, 1), (.80, .965, 0, .965), (.87, .87, .005, .885), (.925, .72, .02, .775), (.965, .52, .05, .64), (.99, .30, .10, .50), (1.0, .13, .16, .40))
    loft([[(x0 + L * t, y + u * b * sz, zd + h * (d + (g - d) * v)) for u, v in prof] for t, sz, d, g in stacje], [grafit, tytan, porcelana, perla, porcelana, perla, porcelana, tytan])
    for u in (-1, 1):                                                                           # listwa, okna załogi, tylne światła
        yb = y + u * (b + .4)
        dodaj([(x0 + L * .08, yb, zd + h * .60), (x0 + L * .72, yb, zd + h * .60), (x0 + L * .72, yb, zd + h * .64), (x0 + L * .08, yb, zd + h * .64)], [(0, 1, 2, 3)], mosiadz)
        n = 26 if duzy else 12
        for i in range(n):
            if los.random() < .74:
                xa = x0 + L * (.10 + .60 * i / n); e = L * .60 / n * .62
                dodaj([(xa, yb, zd + h * .36), (xa + e, yb, zd + h * .36), (xa + e, yb, zd + h * .50), (xa, yb, zd + h * .50)], [(0, 1, 2, 3)], OKNA[0 if i % 4 else 3])
        dodaj([(x0 - .5, y + u * b * .62, zd + h * .38), (x0 - .5, y + u * b * .20, zd + h * .38), (x0 - .5, y + u * b * .20, zd + h * .56), (x0 - .5, y + u * b * .62, zd + h * .56)], [(0, 1, 2, 3)], czerwone)
        dodaj([(x0 + L * .985, y + u * b * .20, zd + h * .34), (x0 + L * .955, y + u * b * .50, zd + h * .34), (x0 + L * .955, y + u * b * .50, zd + h * .46), (x0 + L * .985, y + u * b * .20, zd + h * .46)], [(0, 1, 2, 3)], oprawa)
    k = 12 if duzy else 6
    for i in range(k):                                                                          # stopy magnesów
        x = x0 + L * (.09 + .72 * i / (k - 1)); pudlo(x - L * .022, x + L * .022, y - b * .60, y + b * .60, zd - h * .035, zd + 1, miedz, 'g')
    for u in (-1, 1): pudlo(x0 + L * .05, x0 + L * .84, y + u * b * .70 - b * .05, y + u * b * .70 + b * .05, zd - h * .03, zd, FALA[0], 'g')
    if duzy:                                                                                    # styki płyt, numer, tablice i pasy ostrzegawcze
        for i in range(16):
            x = x0 + L * (.07 + .042 * i)
            for u in (-1, 1): dodaj([(x, y + u * (b + .5), zd + h * .24), (x + 2, y + u * (b + .5), zd + h * .24), (x + 2, y + u * (b + .5), zd + h * .57), (x, y + u * (b + .5), zd + h * .57)], [(0, 1, 2, 3)], grafit)
            kwad((x, y - b * .69, zg + .5), (x + 2, y - b * .69, zg + .5), (x + 2, y + b * .69, zg + .5), (x, y + b * .69, zg + .5), grafit)
        i0 = len(w.V); w.napis('TOR 21', x0 + L * .765, y + b, zd + h * .40, 22, grafit); w.V[i0:] = [(q[0], y + b - 1.2 if q[1] < y + b - 1 else y + b + .8, q[2]) for q in w.V[i0:]]
        for i in range(31):                                                                     # wywietrzniki i klapy na dolnym pasie, światła obrysowe
            x = x0 + L * (.075 + .0205 * i)
            for u in (-1, 1): dodaj([(x, y + u * (b + .7), zd + h * .27), (x + 17, y + u * (b + .7), zd + h * .27), (x + 17, y + u * (b + .7), zd + h * .33), (x, y + u * (b + .7), zd + h * .33)], [(0, 1, 2, 3)], blacha if i % 5 else listwa)
        for u in (-1, 1): rura([(x0 + L * .06, y + u * b * .80, zg - h * .10), (x0 + L * .78, y + u * b * .80, zg - h * .10)], 3.2, mosiadz, 6)
        for i in range(20): x = x0 + L * (.08 + .036 * i); rura([(x, y - b * .62, zg), (x, y - b * .62, zg + 7)], .9, stal, 4); rura([(x, y + b * .62, zg), (x, y + b * .62, zg + 7)], .9, stal, 4)
        for u in (-1, 1): rura([(x0 + L * .08, y + u * b * .62, zg + 7), (x0 + L * .764, y + u * b * .62, zg + 7)], .9, stal, 4)
        for t in (.20, .46, .70): pudlo(x0 + L * t, x0 + L * t + 34, y - b * .34, y + b * .34, zg, zg + 7, tytan, 'd'); pudlo(x0 + L * t + 4, x0 + L * t + 30, y - b * .26, y + b * .26, zg + 7, zg + 8, zolty if t == .46 else stal, 'd')
    # grzbiet pontonu: luki, klimatyzacja, poręcz
    for i in range(16 if duzy else 5):
        x = x0 + L * los.uniform(.10, .72); a = b * los.uniform(.18, .5); pudlo(x, x + a * los.uniform(1, 2.6), y - a * .5, y + a * .5, zg, zg + h * los.uniform(.04, .12), los.choice((satyna, stal, blacha)), 'd')


def przegub(x, y, z, r, dl):
    v0 = len(w.V)
    v = [(x + e * dl / 2, y + r * cos((i + .5) * pi / 6), z + r * sin((i + .5) * pi / 6)) for e in (-1, 1) for i in range(12)]
    dodaj(v, [(i, (i + 1) % 12, (i + 1) % 12 + 12, i + 12) for i in range(12)] + [tuple(range(11, -1, -1)), tuple(range(12, 24))], [grafit] * 12 + [mosiadz, mosiadz])
    for e in (-1, 1):
        v = [(x + e * (dl / 2 + 1.2), y + r * .45 * cos(i * pi / 4), z + r * .45 * sin(i * pi / 4)) for i in range(8)]; dodaj(v, [tuple(range(8))], stal)


def pazur(k, x, zk, strona, y0, z0, gr, szukaj, granica):
    """Pazur z pontonu (y0, z0) do burty na wysokości zk; `gr` — grubość u nasady. Szczęka leży płasko na poszyciu."""
    dx, dz = gr * 1.35, gr * .46; q = k.szczeka(x, zk, strona, dx, dz, szukaj)
    if q is None: return False
    x, yk, nach, _ = q; s = strona; yk = abs(yk) + LUZ
    pas = max(abs(k.burta(x, z, s, gr * .8, gr * .5) or 0) for z in (zk - gr * i * .8 for i in range(5)))
    bok = min(granica - gr * .40, max(y0 + gr * .5, pas + gr * 1.05)); konc = (yk + gr * .78, zk - gr * .10)
    p = bezier((y0, z0 + gr * .3), (bok, z0 + gr * .6), (bok + gr * .1, zk - gr * 1.2), konc, 18 if gr > 30 else 9); p = [(min(a, granica - gr * .36), b) for a, b in p]
    pp = [(s * a, b) for a, b in p]
    if s < 0: pp = [(a, b) for a, b in pp]
    pancerz(pp, x, lambda t: gr * (1.18 - .46 * t), lambda t: gr * (.64 - .23 * t), 5 if gr > 30 else 3, porcelana, swiatlo=FALA[1])
    # odsłonięty rdzeń ramienia i światło stanu
    for e in (-1, 1): rura([(x + e * gr * (.62 - .23 * t / (len(p) - 1)), s * p[t][0], p[t][1]) for t in range(len(p) // 8, len(p) - 1, max(1, len(p) // 7))], gr * .05, mosiadz, 5)
    przegub(x, s * y0, z0 + gr * .30, gr * .52, gr * 1.55)
    przegub(x, s * konc[0], konc[1], gr * .27, gr * .92)
    # siłownik: cylinder przy łożu, tłoczysko w połowie ramienia
    a, b = (s * (y0 - gr * 1.5), z0 + gr * .15), (s * (p[len(p) // 2][0] - gr * .12), p[len(p) // 2][1]); m = tuple(u + (v - u) * .56 for u, v in zip(a, b))
    for e in (-1, 1):
        xx = x + e * gr * .36; rura([(xx, *a), (xx, *m)], gr * .125, tytan, 7, True); rura([(xx, *m), (xx, *b)], gr * .07, oprawa_stal, 8)
        rura([(xx, *a), (xx, a[0] + (m[0] - a[0]) * .06, a[1] + (m[1] - a[1]) * .06)], gr * .16, mosiadz, 8, True); rura([(xx, a[0] + (m[0] - a[0]) * .92, a[1] + (m[1] - a[1]) * .92), (xx, *m)], gr * .15, zolty, 8, True)
    # szczęka na burcie, obrócona o nachylenie kadłuba
    i0 = len(w.V); lico = s * yk
    pudlo(x - dx, x + dx, *sorted((lico, lico + s * gr * .10)), zk - dz, zk + dz, guma)
    v = [(x + e * dx * f, lico + s * gr * d, zk + g * dz * f2) for d, f, f2 in ((.10, 1.0, .96), (.30, 1.0, .96), (.52, .72, .60)) for e, g in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    dodaj(v, [(a + i, a + (i + 1) % 4, a + 4 + (i + 1) % 4, a + 4 + i) for a in (0, 4) for i in range(4)] + [(8, 9, 10, 11)], porcelana)
    for i in range(4):                                                                          # żebra szczęki i pasy ostrzegawcze przy krawędzi
        xx = x - dx * .72 + i * dx * .48; pudlo(xx - gr * .07, xx + gr * .07, *sorted((lico + s * gr * .28, lico + s * gr * .60)), zk - dz * .92, zk + dz * .50, satyna)
    for e in (-1, 1): pudlo(*sorted((x + e * dx * 1.002, x + e * dx * .93)), *sorted((lico + s * gr * .10, lico + s * gr * .315)), zk - dz * .70, zk + dz * .70, zolty)
    pudlo(x - dx * .82, x + dx * .82, *sorted((lico + s * gr * .305, lico + s * gr * .34)), zk + dz * .62, zk + dz * .80, listwa)
    al = math.atan(nach); c, sn = cos(al), sin(al)
    w.V[i0:] = [(x + (a - x) * c - (b - lico) * sn, lico + (a - x) * sn + (b - lico) * c, h) for a, b, h in w.V[i0:]]
    return True


oprawa_stal = perla


def platforma(k, x0, x1, y_pl, zd, zg, szer, xl, pazury, y_loze, gr, zk, szukaj, granica, los, duzy):
    for s in (-1, 1): ponton(s * y_pl, x0, x1, zd, zg, szer * (1.12 if s > 0 else 1), s, los, duzy)
    # łuki między pontonami: porcelanowe żebro z ciepłą galerią, wyżej łoże pod kadłubem
    zl = {}
    for x in xl:
        z = min([q for q in (k.spod(x, s * y_loze, gr * .9, gr * .42) for s in (-1, 1)) if q is not None] or [k.lo[2]]); zl[x] = z
        zs = z - LUZ - gr * .42; y1 = y_pl - szer * .32
        for s in (-1, 1):
            luk = bezier((y1, zg - (zg - zd) * .30), (y1 - (y1 - y_loze) * .20, zg + (zs - zg) * .55), (y_loze + (y1 - y_loze) * .55, zs - gr * .35), (y_loze - gr * .1, zs - gr * .34), 14 if duzy else 7); nl = len(luk) - 1
            pancerz([(s * a, b) for a, b in luk], x, lambda t: gr * (1.7 - .35 * t), lambda t: gr * (.80 - .28 * t), 4 if duzy else 3, porcelana, swiatlo=listwa, co=1)
            for e in (-1, 1): rura([(x + e * gr * (.87 - .17 * t / nl), s * luk[t][0], luk[t][1] - gr * .06) for t in range(1, nl + 1)], gr * .045, listwa if e < 0 else mosiadz, 4)
            # poduszka: talerz, amortyzator, guma pod poszyciem
            q = k.spod(x, s * y_loze, gr * .9, gr * .42)
            if q is not None:
                walec(x, s * y_loze, zs - gr * .42, q - LUZ - gr * .24, gr * .30, tytan, 10); pudlo(x - gr * .9, x + gr * .9, s * y_loze - gr * .42, s * y_loze + gr * .42, q - LUZ - gr * .24, q - LUZ - gr * .08, satyna)
                pudlo(x - gr * .86, x + gr * .86, s * y_loze - gr * .38, s * y_loze + gr * .38, q - LUZ - gr * .08, q - LUZ, guma, 'd')
        sr = k.spod(x, 0, gr * .60, y_loze * .9); wb = min(zs - gr * .14, (zs if sr is None else sr) - 2.5); zl[x] = min(zl[x], wb + gr * .14)      # rygiel mija wystającą stępkę
        pudlo(x - gr * .52, x + gr * .52, -y_loze - gr * .2, y_loze + gr * .2, wb - gr * .48, wb, porcelana); pudlo(x - gr * .54, x + gr * .54, -y_loze * .82, y_loze * .82, wb - gr * .32, wb - gr * .14, cieple, 'dg')
    # kil platformy: baterie, chłodnice i kabina; łączy łuki wzdłuż
    zz = min(min(zl.values()) - gr * .95, min(q for q in (k.spod(xx, 0, gr * 1.2, y_loze * .5) for xx in range(int(min(xl) - gr * 2), int(max(xl) + gr * 2), max(6, int(gr)))) if q is not None) - 3); a, b = min(xl) - gr * 1.4, max(xl) + gr * 1.6
    h = gr * .62; yk = y_loze * .46
    loft([[(a + (b - a) * t, u * yk * sz, zz - h + v * h) for u, v in ((-.6, 0), (.6, 0), (1, .5), (.72, 1), (-.72, 1), (-1, .5))] for t, sz in ((0, .5), (.05, .85), (.10, 1), (.86, 1), (.96, .7), (1, .3))], [grafit, tytan, perla, satyna, perla, tytan])
    for s in (-1, 1):
        rura([(a + (b - a) * .06, s * yk * 1.16, zz - h * .5), (a + (b - a) * .90, s * yk * 1.16, zz - h * .5)], gr * .09, mosiadz, 6)
        n = 22 if duzy else 8
        for i in range(n): x = a + (b - a) * (.12 + .72 * i / n); e = (b - a) * .72 / n * .5; dodaj([(x, s * (yk * .96), zz - h * .40), (x + e, s * (yk * .96), zz - h * .40), (x + e, s * yk * .84, zz - h * .10), (x, s * yk * .84, zz - h * .10)], [(0, 1, 2, 3)], OKNA[0 if i % 3 else 1])
    for x, ss in pazury:
        for s in ss: pazur(k, x, zk, s, y_pl + (szer * .10 if not duzy else 0), zg - gr * .1, gr * (1.18 if s > 0 else .84), szukaj, granica)


def platforma_duza():
    k = statki.kadlub('atlas'); los = random.Random('platforma atlas')
    platforma(k, -905, 830, Y_SZYNY, -446, -336, 124, (-540, -250, 60, 370), [(-640, (1,)), (-395, (1, -1)), (-110, (1, -1)), (180, (1, -1)), (440, (1,)), (600, (-1, 1))],
              118, 56, -2, 50, 446, los, True)
    # ogród załogi pod szkłem na pontonie od planety i mostek toru na dziobie obu płóz
    y, z = -Y_SZYNY, -336
    for a, b in ((-330, -30),):
        kwad((a, y - 34, z + 1), (b, y - 34, z + 1), (b, y + 34, z + 1), (a, y + 34, z + 1), ziemia); gaj(a + 2, b - 2, y - 30, y + 30, z + 1, los, 10, (6, 15), pelne=True)
        p = ostroluk(y, z + 1, 36, 30, 8)
        for i in range(9): wreg(p, a + (b - a) * i / 8, 3 if i % 4 else 7, 2.4 if i % 4 else 4, mosiadz if i % 4 else porcelana, True)
        for q, r in zip(p, p[1:]): tafla((a, *q), (b, *q), (b, *r), (a, *r))
    for s in (-1, 1):
        yy = s * Y_SZYNY; loft([[(x, yy + u * sz, z + v * h) for u, v in ((-1, 0), (1, 0), (.72, 1), (-.72, 1))] for x, sz, h in ((380, 24, 3), (420, 30, 26), (520, 30, 30), (585, 22, 4))], [tytan, szyby, porcelana, szyby])
        for u in (-1, 1): dodaj([(424, yy + u * 27.5, z + 11), (516, yy + u * 27.5, z + 11), (516, yy + u * 24, z + 22), (424, yy + u * 24, z + 22)], [(0, 1, 2, 3)], OKNA[0])
        dodaj([(586, yy - 17, z + 5), (586, yy + 17, z + 5), (524, yy + 20, z + 29.5), (524, yy - 20, z + 29.5)], [(0, 1, 2, 3)], cieple)
    return scal('Platforma Atlasa')


def platforma_mala(nazwa, kierunek):
    k = statki.kadlub(nazwa, UCHWYT_Z, kierunek); los = random.Random('platforma ' + nazwa)
    L = k.hi[0] - k.lo[0]; cx = (k.lo[0] + k.hi[0]) / 2; b = max(-k.lo[1], k.hi[1]); h = k.hi[2] - k.lo[2]
    gr = max(9.0, min(24.0, 6 + L * .042)); dl = min(632.0, max(128.0, L * .98)); szer = 46.0; zd, zg = -248.0, -212.0
    il = 4 if L > 400 else 3 if L > 140 else 2; xl = [cx + L * (-.30 + .54 * i / (il - 1)) for i in range(il)]
    ip = {'jacht': 4, 'liniowiec': 6, 'niszczyciel': 3, 'fregata': 3}.get(nazwa, 2)
    pazury = [(cx + L * (-.37 + .66 * i / (ip - 1)), (1, -1) if i % 2 == 0 or ip < 5 else (1,)) for i in range(ip)]
    zk = k.lo[2] + h * (.42 if L > 200 else .5)
    platforma(k, cx - dl * .52, cx + dl * .48, 105.0, zd, zg, szer, xl, pazury, min(b * .42, 60.0), gr, zk, L * .05, 178.0, los, False)
    return scal(f"Platforma {nazwa}{'' if kierunek > 0 else ' pod prąd'}")
