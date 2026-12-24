# PLATFORMY „AKCELERATORA”: sanie na dwóch płozach magnetycznych i kołyska z małych jarzm. Jarzmo kołyski to ta sama litera C co jarzma toru, tylko otwarta
# do góry: obejmuje kadłub od spodu, a szczęki na siłownikach dociskają obie burty. Od kosmosu (+Y) wszystko jest cięższe, bo tam pcha 15 g.
import math
import random
import warsztat as w
import statki
import bryly as b
from powloka import czesc
from bryly import pudlo, rura, toczone, loft, barierka, Luk, graniastoslup, obrot_z

LUZ = .5
UCHWYT_Z = -128.0                                      # najniższy punkt statku nad osią pasa bocznego


def _osmiokat(x, y, z, a, c, sc=.36):
    """Przekrój trzonu: spłaszczony ośmiokąt o połowach a × c."""
    q = sc * min(a, c) * 1.4
    return [(x, y + dy, z + dz) for dy, dz in ((-a + q, -c), (a - q, -c), (a, -c + q), (a, c * .25), (a - q * 1.3, c), (-a + q * 1.3, c), (-a, c * .25), (-a, -c + q))]


# Przekroje płozy w ułamkach połowy szerokości i wysokości: ciemny spód z magnesami i biała skorupa nachodząca na niego okapem.
_SPOD = ((-.70, -1.0), (.70, -1.0), (.86, -.78), (.86, -.05), (-.86, -.05), (-.86, -.78))


def _luk_skorupy(n):
    """Pionowa burta u dołu, wyżej łagodny grzbiet (superelipsa); punkty od −Y przez dół do +Y i górą z powrotem."""
    g = [(math.copysign(abs(math.cos(k)) ** .62, math.cos(k)), .22 + .78 * math.sin(k) ** .80) for k in [math.pi * i / n for i in range(n + 1)]]
    return ((-.93, -.34), (.93, -.34), (1.0, -.20), *g, (-1.0, -.20))


# Obrys z boku: (położenie 0…1, szerokość, spód, góra) — wysmukły dziób, krótka zaokrąglona rufa.
_OBRYS = [(0, .80, -.60, .60), (.010, .89, -.80, .80), (.026, .96, -.95, .93), (.052, 1, -1, 1)] + [
    (.80 + .20 * u, max(.16, (1 - u ** 2.5) ** .62), -1 + .30 * u ** 3, 1 - 1.30 * u ** 2.1) for u in (0, .15, .3, .45, .58, .70, .80, .88, .94, .98)]


def _obrys(f):
    for p, q in zip(_OBRYS, _OBRYS[1:]):
        if f <= q[0]: k = (f - p[0]) / (q[0] - p[0]); return tuple(i + (j - i) * k for i, j in zip(p, q))[1:]
    return _OBRYS[-1][1:]


def _przekroj_plozy(ksz, f, x, y, z, a, c, zapas=0.0):
    sz, dol, gora = _obrys(f)
    return [(x, y + dy * (a * sz + zapas), z + (c * (dol + (dz + 1) / 2 * (gora - dol))) + (zapas if dz > 0 else -zapas)) for dy, dz in ksz]


def ploza(y, x0, x1, z0, z1, a, g, strona, okna=True):
    """Płoza: ciemny spód z magnesami lewitacji i świecącą szczeliną, nad nim biała skorupa z galerią okien, szwami płyt i światłami."""
    c = (z1 - z0) / 2; z = (z0 + z1) / 2; D = x1 - x0; X = lambda f: x0 + D * f; duza = a > 50; _SKORUPA = _luk_skorupy(12 if duza else 7)
    f_ = [q[0] for q in (_OBRYS if duza else _OBRYS[::2] + _OBRYS[-1:])]
    loft([_przekroj_plozy(_SPOD, f, X(f), y, z, a, c) for f in f_], b.TYTAN)
    loft([_przekroj_plozy(_SKORUPA, f * .988 + .004, X(f * .988 + .004), y, z, a, c) for f in f_], b.BIEL)
    n = max(5, round(D * .82 / ((1.55 if a > 50 else 2.6) * a)))                                             # szwy płyt i na przemian barwa skorupy
    for i in range(n + 1):
        f = .055 + .745 * i / n; loft([_przekroj_plozy(_SKORUPA, f, X(f) + d, y, z, a, c, .018 * g) for d in (-.035 * g, .035 * g)], b.GRAFIT)
        if i % 3 == 1 and i < n:
            f1 = .055 + .745 * (i + 1) / n; loft([_przekroj_plozy(_SKORUPA, q, X(q) + d, y, z, a, c, .010 * g) for q, d in ((f, .10 * g), (f1, -.10 * g))], b.BIEL_C)
    L0, L1 = X(.075), X(.775)
    for s in (-1, 1):                                                                      # burta: galeria załogi, listwa, przewód
        yy = y + s * a; zz = z + c * .02
        pudlo(L0, L1, yy - .05 * g, yy + .05 * g, zz - c * .19, zz + c * .17, b.GRAFIT)
        if okna: pudlo(L0 + g * .3, L1 - g * .3, yy - .04 * g, yy + .07 * g, zz - c * .13, zz + c * .10, b.OKNA)
        pudlo(L0 - g * .4, L1 + g * .4, yy - .05 * g, yy + .09 * g, zz + c * .185, zz + c * .225, b.MOSIADZ)
        for i in range(n): x = L0 + (L1 - L0) * (i + .5) / n; pudlo(x - .05 * g, x + .05 * g, yy - .04 * g, yy + .10 * g, zz - c * .20, zz + c * .18, b.BIEL)
        rura([(L0, y + s * a * .90, z - c * .62), (L1, y + s * a * .90, z - c * .62)], .055 * g, b.MIEDZ, 8)
    m = max(4, round((L1 - L0) / ((1.35 if a > 50 else 2.4) * a))); k = (L1 - L0) / m
    for i in range(m):                                                                     # magnesy: rdzeń, uzwojenie, odstęp
        x = L0 + (i + .5) * k; pudlo(x - k * .40, x + k * .40, y - a * .64, y + a * .64, z0 - .09 * g, z0 + .06 * g, b.GRAFIT)
        for s in (-1, 1): pudlo(x - k * .36, x + k * .36, y + s * a * .52 - .05 * g, y + s * a * .52 + .05 * g, z0 - .13 * g, z0, b.MIEDZ)
        for s in (-1, 1): pudlo(x - k * .30, x + k * .30, *sorted((y + s * a * .82, y + s * a * .885)), z - c * .92, z - c * .50, b.POPIEL)
    pudlo(L0, L1, y - a * .20, y + a * .20, z0 - .15 * g, z0 - .08 * g, b.POLE[0])
    for i in range(n):                                                                     # pokład: włazy, kratki, pachołki
        x = L0 + (L1 - L0) * (i + .5) / n
        if i % 2: w.block(x, y, z1 - .02 * g, a * .8, a * .62, .09 * g, b.POPIEL, .08 * g, .03 * g)
        else: pudlo(x - a * .34, x + a * .34, y - a * .30, y + a * .30, z1 - .02 * g, z1 + .025 * g, w.vent)
    sz, dol, gora = _obrys(0)                                                               # rufa: ciemna wnęka ze światłem, dziób: wąski reflektor
    pudlo(x0 - .04 * g, x0 + .05 * g, y - a * .62, y + a * .62, z - c * .10, z + c * .42, b.GRAFIT)
    pudlo(x0 - .07 * g, x0, y - a * .50, y + a * .50, z + c * .06, z + c * .18, b.CZERWONE)
    for s in (-1, 1): toczone((x0 - .06 * g, y + s * a * .40, z - c * .40), (1, 0, 0), [(0, .13 * g), (.10 * g, .16 * g)], b.STAL, 10)
    pas = lambda f, d0, d1, za: [(X(f), y + e * (a * _obrys(f)[0] * .995 + za), z + c * (_obrys(f)[1] + (d + 1) / 2 * (_obrys(f)[2] - _obrys(f)[1]))) for e, d in ((-1, d0), (1, d0), (1, d1), (-1, d1))]
    fd = (.835, .87, .90, .925, .945, .962, .976)                                          # wizjer dziobu: ciemny pas, w nim okna i reflektory
    loft([pas(f, -.16, .16, .03 * g) for f in fd], b.GRAFIT); loft([pas(f, -.08, .10, .05 * g) for f in fd[:4]], b.OKNA); loft([pas(f, -.07, .07, .055 * g) for f in fd[4:]], b.BIALE)
    return L0, L1


def kolyska(kad, x, dx, g, y_ploz, z_ploz, z_dna, th_l, th_p, pady, szukaj, odst=.42, numer=0):
    """Jedno jarzmo kołyski w punkcie x (połowa grubości dx): łuk C otwarty do góry, uzwojenia, wsporniki do płóz, siłowniki ze szczękami, podpory spodu."""
    kl, kp = (max(abs(kad.burta(x, zz, s, dx * 1.3, g * .30) or 0) for zz in (kad.lo[2] + (kad.hi[2] - kad.lo[2]) * q for q in (.12, .25, .38, .50))) for s in (-1, 1))
    spod_, wys = kad.lo[2], kad.hi[2] - kad.lo[2]
    if kad.nazwa == 'atlas': zk, gora = 0.0, 58.0
    else: zk = spod_ + wys * (.30 if kad.nazwa in ('jacht', 'niszczyciel') else .42); gora = zk + g * .62
    o = g * odst; m = z_dna
    pud = kad.nazwa in ('liniowiec', 'kurier')                                                      # skrzyniowy kadłub: kołyska omija jego dolny narożnik
    zn, zw_, kn = (spod_ + g * .15, .95, .80) if pud else ((zk + m) * .5, .5, .42); fn = 1.0 if pud else .86
    luk = Luk([(-kl - o * 1.35, gora, -kl - o * 1.35 - th_l * .55, gora - g * .10), (-kl - o * 1.25, zk - g * .5, -kl - o * 1.25 - th_l, zk - g * .75),
               (-kl * fn - o * zw_, zn, -kl * (fn + .09) - o * zw_ - th_l * .95, zn - th_l * .55), (-kl * kn, m + g * .10, -kl * (kn + .10), m - th_l),
               (0, m, 0, m - (th_l + th_p) / 2), (kp * kn, m + g * .10, kp * (kn + .10), m - th_p), (kp * fn + o * zw_, zn, kp * (fn + .09) + o * zw_ + th_p * .95, zn - th_p * .55),
               (kp + o * 1.25, zk - g * .5, kp + o * 1.25 + th_p, zk - g * .75), (kp + o * 1.35, gora, kp + o * 1.35 + th_p * .55, gora - g * .10)], 8)
    X = lambda f: (x - dx * f, x + dx * f); zw = lambda t: 1.12 - .52 * max(0, (abs(t - .5) - .18) / .32) ** 1.5       # palce zwężają się ku szczękom
    luk.bryla(0, 1, 0, 1, *X(.70), b.TYTAN, 30, dx * .06, zw)
    for t0, t1 in ((.035, .150), (.255, .455), (.545, .745), (.85, .965)):
        luk.bryla(t0, t1, .42, (1, g * .04), *X(1), b.BIEL, 7, dx * .20, zw); n = max(2, round((t1 - t0) * luk.dl / (g * 1.05))); k = (t1 - t0) / n
        for j in range(n):
            u0, u1 = t0 + j * k + .004, t0 + (j + 1) * k - .004
            luk.bryla(u0, u1, (1, g * .02), (1, g * .09), *X(.56), b.POPIEL if j % 2 else b.KOSC, 2, dx * .06, zw)
            for s in (-1, 1): luk.bryla(u0, u1, .60, .92, x + s * dx * .97, x + s * dx * 1.06, b.POPIEL if j % 2 else b.BIEL_C, 2, 0, zw)
        for s in (-1, 1):
            luk.bryla(t0, t1, .18, .32, x + s * dx * .70, x + s * dx * .90, b.POPIEL, 6, 0, zw); luk.bryla(t0, t1, .39, .45, x + s * dx * .70, x + s * dx * 1.05, b.MOSIADZ, 6, 0, zw)
            luk.bryla(t0 + .006, t1 - .006, .505, .525, x + s * dx * .97, x + s * dx * 1.03, b.CIEPLE, 6, 0, zw)
    for t0, t1, n in ((.165, .24, 7), (.76, .835, 8)) if kad.nazwa != 'liniowiec' else ((.165, .24, 5), (.76, .835, 6)):                                 # uzwojenia w narożach
        luk.bryla(t0 - .008, t1 + .008, (0, -g * .05), (1, g * .02), *X(.86), b.CZERN, 3, 0, zw); luk.uzwojenie(t0, t1, n, dx * .86, g * .05, g * .02, g * .13, b.MIEDZ, wyp=.78, x0=x, zwez=zw, nr=2, prof=b.LEKKI)
        k = (t1 - t0) / n
        for j in range(1, n): luk.zwoj(t0 + j * k, dx * .86, g * .055, g * .025, k * luk.dl * .20, g * .07, b.POLE[1], x0=x, zwez=zw, nr=2, prof=b.TASMA)
    for s, t, th in ((-1, .20, th_l), (1, .80, th_p)):                                  # wspornik: rama A z dwóch nóg, w środku siłownik; od kosmosu masywniejsza
        y1, z1 = luk.p(t, .90); y0 = s * y_ploz; gr = .46 if s > 0 else .30; roz = 1.75 if s > 0 else 1.45
        P = lambda q, f, h, v: [(x + q * dx * (roz + (.55 - roz) * f) + i * dx * h, y0 + (y1 - y0) * f + j * th * v, z_ploz + (z1 - z_ploz) * f) for i, j in ((-1, -.7), (-.7, -1), (.7, -1), (1, -.7), (1, .7), (.7, 1), (-.7, 1), (-1, .7))]
        for q in (-1, 1):
            loft([P(q, 0, gr, .42), P(q, .45, gr * .74, .32), P(q, 1, gr * .60, .27)], b.POPIEL)
            for f0, f1, km in ((.05, .37, b.BIEL), (.50, .86, b.BIEL_C)): loft([[tuple(o + (c - o) * k for o, c in zip((x + q * dx * (roz + (.55 - roz) * f), y0 + (y1 - y0) * f, z_ploz + (z1 - z_ploz) * f), v)) for v in P(q, f, gr * (1.16 - .44 * f), .52 - .20 * f)] for f, k in ((f0, .94), (f0 + .03, 1.0), (f1 - .03, 1.0), (f1, .92))], km)
        f = .42; ym, zm = y0 + (y1 - y0) * f, z_ploz + (z1 - z_ploz) * f; pudlo(x - dx * 1.3, x + dx * 1.3, ym - th * .20, ym + th * .20, zm - g * .10, zm + g * .10, b.TYTAN, g * .02)
        w.block(x, y0, z_ploz - g * .05, dx * (roz + gr) * 2.3, th * 1.25, g * .16, b.GRAFIT, g * .12, g * .04)
        toczone((x - dx * 1.12, y1, z1), (1, 0, 0), [(0, th * .16), (dx * .10, th * .27), (dx * 2.14, th * .27), (dx * 2.24, th * .16)], b.STAL, 14)
        for e in (-1.14, 1.10): toczone((x + dx * e, y1, z1), (1, 0, 0), [(0, th * .17), (dx * .05, th * .17)], b.MOSIADZ, 12)
        p0, p1 = (x, y0, z_ploz), (x, y1, z1); D = math.dist(p0, p1); v = tuple(j - i for i, j in zip(p0, p1))
        toczone(p0, v, [(0, g * .17), (D * .55, g * .17), (D * .55, g * .10), (D, g * .10)], b.STAL, 12); toczone(p0, v, [(D * .48, g * .20), (D * .57, g * .20)], b.MOSIADZ, 12)
    for s, th in ((-1, th_l), (1, th_p)):                                                # siłowniki i szczęki
        sdx, sdz = dx * (1.20 if s > 0 else .95), g * (.40 if kad.nazwa == 'atlas' else .24)
        q = kad.szczeka(x, zk, s, sdx, sdz, szukaj)
        if q is None: continue
        xs, ys, nach, _ = q; ys += s * LUZ; t = .035 if s < 0 else .965; yl = luk.p(.06 if s < 0 else .94, .45)[0]
        with obrot_z(xs, ys, math.atan(nach)):
            graniastoslup([(ys, zk - sdz), (ys, zk + sdz), (ys + s * g * .10, zk + sdz), (ys + s * g * .10, zk - sdz)], xs - sdx, xs + sdx, b.CZERN)
            graniastoslup([(ys + s * g * .10, zk - sdz * .96), (ys + s * g * .10, zk + sdz * .96), (ys + s * g * .24, zk + sdz * .60), (ys + s * g * .24, zk - sdz * .60)], xs - sdx * .97, xs + sdx * .97, b.BIEL, g * .05)
            for e in (-1, 1): pudlo(xs + e * sdx * .62 - g * .03, xs + e * sdx * .62 + g * .03, *sorted((ys + s * g * .08, ys + s * g * .27)), zk - sdz * .8, zk + sdz * .8, b.MOSIADZ)
        for e in (-.52, .52):
            p0, p1 = (x + e * dx, yl, zk), (xs + e * dx, ys + s * g * .20, zk); L = math.dist(p0, p1); v = tuple(j - i for i, j in zip(p0, p1))
            toczone(p0, v, [(0, g * .135), (L * .58, g * .135), (L * .58, g * .085), (L, g * .085)], b.STAL, 10)
            toczone(p0, v, [(L * .50, g * .155), (L * .60, g * .155)], b.MOSIADZ, 10)
        pudlo(x - dx * .5, x + dx * .5, *sorted((yl - s * g * .02, yl + s * g * .30)), zk + g * .28, zk + g * .33, b.BURSZTYN if s > 0 else b.OPRAWA)
    if kad.nazwa == 'atlas': osprzet_ramienia(luk, x, dx, g, zw, numer)
    for yy in pady:                                                                      # podpory spodu
        z = kad.spod(x, yy, dx * .8, g * .26)
        if z is None: continue
        i = min(range(41), key=lambda j: abs(luk.p(.3 + j * .01, 0)[0] - yy)); z0 = luk.p(.3 + i * .01, 0)[1] - g * .05
        if z - LUZ - z0 < g * .12: continue
        h = z - LUZ - z0
        toczone((x, yy, z0), (0, 0, 1), [(0, g * .22), (h * .45, g * .22), (h * .45, g * .15), (h - g * .08, g * .15)], b.STAL, 12)
        w.block(x, yy, z - LUZ - g * .10, dx * 1.6, g * .52, g * .10, b.CZERN, g * .08, 0); toczone((x, yy, z0), (0, 0, 1), [(h * .40, g * .25), (h * .50, g * .25)], b.MOSIADZ, 12)


def osprzet_ramienia(luk, x, dx, g, zw, numer):
    """Tylko platforma Atlasa: przewody hydrauliki i helu na bokach ramion, drabina i pomost na grzbiecie, śruby osłon, numer, światła."""
    for s in (-1, 1):
        for d, r, m, a, c in ((.255, 4.0, b.MIEDZ, .03, .45), (.215, 3.0, b.STAL, .03, .45), (.255, 4.0, b.MIEDZ, .55, .97), (.215, 3.0, b.STAL, .55, .97)):
            rura([(x + s * dx * .93 * zw(t), *luk.p(t, d)) for t in [a + (c - a) * i / 12 for i in range(13)]], r, m, 6)
        for i in range(26):
            t = .045 + .91 * i / 25
            if min(abs(t - q) for q in (.2, .8)) < .045: continue
            y, z = luk.p(t, .955); pudlo(*sorted((x + s * dx * 1.0 * zw(t), x + s * dx * 1.09 * zw(t))), y - 2.2, y + 2.2, z - 2.2, z + 2.2, b.STAL)
            if i % 4 == 1: luk.bryla(t - .004, t + .004, .20, .27, x + s * dx * .88, x + s * dx * 1.02, b.GRAFIT, 1, 0, zw)
    for a, c in ((.045, .148), (.852, .955)):                                                  # drabina po zewnętrznej stronie palca
        for q in (-.20, .20): rura([(x + dx * q, *luk.p(t, (1, g * .16))) for t in [a + (c - a) * i / 5 for i in range(6)]], 1.3, b.STAL, 5)
        for i in range(14): t = a + (c - a) * (i + .5) / 14; y, z = luk.p(t, (1, g * .16)); pudlo(x - dx * .20, x + dx * .20, y - .9, y + .9, z - .9, z + .9, b.STAL)
    for t, s in ((.02, -1), (.98, 1)):
        y, z = luk.p(t, .5); pudlo(x - 5, x + 5, y - 5, y + 5, z, z + 9, b.CZERWONE); w.block(x, y, z - 4, dx * .9, 30, 5, b.GRAFIT, 4, 1)
    for s in (-1, 1):                                                                           # numer ramienia na tarczy golenia: spłaszczone litery
        y0 = s * (398 if s > 0 else 384)
        with b.uklad(lambda X, Y, Z: (x + dx * 1.66 * s + X * s, y0 + Y * s * .12, Z)): w.napis('0' + str(numer), 0, 0, -274, 21, b.GRAFIT)


def kadlub_srodkowy(x0, x1, a, z0, z1, g, y_ploz, xs, dx):
    """Trzon sań: zbiorniki helu i nadprzewodzący magnes ciągu, kabina na dziobie, poprzeczki do płóz."""
    c = (z1 - z0) / 2; z = (z0 + z1) / 2; d = (x1 - x0) * .12
    loft([_osmiokat(x, 0, z + c * dz, a * k, c * h, .30) for x, k, h, dz in ((x0, .72, .74, 0), (x0 + d * .3, 1, 1, 0), (x1 - d * 1.5, 1, 1, 0), (x1 - d * .55, .82, .78, -.08), (x1, .36, .34, -.45))], b.POPIEL)
    pudlo(x0 + d * .4, x1 - d * 1.7, -a * .56, a * .56, z1 - .02 * g, z1 + .07 * g, b.BIEL, .03 * g)
    n = max(3, round((x1 - x0) / (2.4 * a)))
    for i in range(n):                                                                    # grzbiet: kratki i zbiorniki
        x = x0 + d * .6 + (x1 - x0 - d * 2.6) * (i + .5) / n
        if i % 2: pudlo(x - a * .5, x + a * .5, -a * .34, a * .34, z1 + .06 * g, z1 + .10 * g, w.vent)
        else:
            for s in (-1, 1): toczone((x - a * .62, s * a * .30, z1 + .22 * g), (1, 0, 0), [(0, .06 * g), (a * .10, .16 * g), (a * 1.14, .16 * g), (a * 1.24, .06 * g)], b.KOSC, 12)
    kx = x1 - d * 1.55                                                                      # kabina
    loft([[(kx - 1.3 * g, y_, z_) for y_, z_ in ((-a * .60, z1 - .1 * g), (a * .60, z1 - .1 * g), (a * .46, z1 + .42 * g), (-a * .46, z1 + .42 * g))],
          [(kx + .1 * g, y_, z_) for y_, z_ in ((-a * .56, z1 - .1 * g), (a * .56, z1 - .1 * g), (a * .40, z1 + .42 * g), (-a * .40, z1 + .42 * g))],
          [(kx + .9 * g, y_, z_) for y_, z_ in ((-a * .40, z1 - .16 * g), (a * .40, z1 - .16 * g), (a * .28, z1 - .06 * g), (-a * .28, z1 - .06 * g))]], b.BIEL)
    loft([[(kx + .14 * g, y_, z_) for y_, z_ in ((-a * .50, z1 + .10 * g), (a * .50, z1 + .10 * g), (a * .42, z1 + .39 * g), (-a * .42, z1 + .39 * g))],
          [(kx + .72 * g, y_, z_) for y_, z_ in ((-a * .40, z1 + .02 * g), (a * .40, z1 + .02 * g), (a * .33, z1 + .12 * g), (-a * .33, z1 + .12 * g))]], b.OKNA)
    for s in (-1, 1): pudlo(kx - 1.2 * g, kx, *sorted((s * a * .50, s * a * .575)), z1 + .10 * g, z1 + .26 * g, b.OKNA)
    pudlo(x0 + d * .3, x1 - d * 1.4, -a * .62, a * .62, z0 - .14 * g, z0 + .1 * g, b.TYTAN); pudlo(x0 + d * .5, x1 - d * 1.6, -a * .10, a * .10, z0 - .18 * g, z0 - .12 * g, b.POLE[0])
    for s in (-1, 1):
        for zz, m in ((z + c * .30, b.MOSIADZ), (z - c * .16, b.CZERN)): pudlo(x0 + d * .5, x1 - d * 1.6, *sorted((s * a * .97, s * a * 1.03)), zz, zz + .07 * g, m)
    for y_ in (-.5, 0, .5): pudlo(x0 - .04 * g, x0 + .1 * g, a * y_ - a * .13, a * y_ + a * .13, z - c * .12, z + c * .20, b.BURSZTYN if y_ else b.CZERWONE)
    for x in xs:                                                                             # poprzeczki trzon–płozy: dźwigar i przewody
        for q in (-1, 1): rura([(x + q * dx * .8, -y_ploz, z), (x + q * dx * .8, y_ploz, z)], .12 * g, b.TYTAN, 8, (.24 * g, .34 * g))
        pudlo(x - dx * .8, x + dx * .8, -y_ploz, y_ploz, z + .12 * g, z + .17 * g, b.POPIEL)
        for s in (-1, 1): rura([(x, s * a, z + .3 * g), (x, s * y_ploz, z + .3 * g)], .07 * g, b.MIEDZ, 8)


def platforma_duza():
    k = statki.kadlub('atlas'); g, dx = 62.0, 46.0; xs = (-588, -330, -70, 205, 500); yp = 350.0
    for s, a in ((-1, 78), (1, 94)): ploza(s * yp, -800, 800, -434, -302, a, g, s)
    kadlub_srodkowy(-770, 740, 128, -424, -322, g, yp, xs, dx)
    for i, x in enumerate(xs): kolyska(k, x, dx, g, yp, -300, -196, 62, 92, (-86, 86), 34, numer=i + 1)
    for s, a in ((-1, 78), (1, 94)):                                                       # pomosty z poręczą i liny usztywniające
        for q in (-1, 1): barierka(-660, 560, s * yp + q * (a - 30), -302, b.STAL, 5, 40)
        for p, q in zip(xs, xs[1:]): m = (p + q) / 2; rura([(p + dx, s * 372, -112), (m, s * yp, -300)], 5, b.STAL, 6); rura([(q - dx, s * 372, -112), (m, s * yp, -300)], 5, b.STAL, 6)
    los = random.Random(8)
    for s in (-1, 1):                                                                       # pokład płóz między ramionami: maszynownie, bębny kabli, zbiorniki, lampy
        for p, q in zip((-720, *xs), xs):
            m = (p + q) / 2; y = s * yp
            if q == xs[0]: m += 40
            w.block(m, y, -305, 88, 54, 22, b.BIEL, 9, 5); pudlo(m - 38, m + 38, y - 28, y + 28, -296, -288, b.OKNA); w.block(m, y, -283, 64, 34, 5, b.POPIEL, 6, 2)
            for e in (-1, 1): toczone((m + e * 64, y - 17, -288), (0, 1, 0), [(0, 15), (4, 15), (4, 10), (30, 10), (30, 15), (34, 15)], b.MIEDZ if e > 0 else b.STAL, 14)
            for _ in range(6): w.block(m + los.uniform(-80, 80), y + s * los.uniform(-34, 34), -304, los.uniform(7, 16), los.uniform(6, 12), los.uniform(7, 15), los.choice((b.POPIEL, b.KOSC, b.GRAFIT, b.TYTAN)), 1.5, 1)
            pudlo(m - 1.2, m + 1.2, y - 1.2, y + 1.2, -278, -250, b.STAL); pudlo(m - 3, m + 3, y - 3, y + 3, -250, -245, b.BIALE)
        for i in range(13):                                                                 # linie światła krawędziowego: co 100 m lampa
            x = -640 + i * 96; pudlo(x - 3, x + 3, *sorted((s * (yp + (93 if s > 0 else 77)), s * (yp + (96 if s > 0 else 80)))), -390, -386, b.BIALE)
        for y in (150, 178, 206): rura([(-680, s * y, -352), (620, s * y, -352)], 6, (b.MIEDZ, b.STAL, b.BIEL)[(y - 150) // 28], 8)       # magistrale między trzonem a płozą
        for i in range(9): x = -660 + i * 155; pudlo(x - 5, x + 5, *sorted((s * 132, s * 262)), -366, -358, b.TYTAN)
    return czesc('Akcelerator · platforma duża', 'platforma')


UKLADY = dict(jacht=(20, 11, (-.36, -.14, .10, .32), (-28, 28)), liniowiec=(20, 12, (-.38, -.19, .0, .19, .38), (-30, 30)), kurier=(6.5, 4.0, (-.27, .20), (-4, 4)),
              fregata=(11, 6.5, (-.26, .02, .30), (-9, 9)), niszczyciel=(15, 9, (-.30, .0, .30), (-14, 14)))


def platforma_mala(nazwa, kierunek):
    k = statki.kadlub(nazwa, UCHWYT_Z, kierunek); g, dx, fr, pady = UKLADY[nazwa]
    dl = k.hi[0] - k.lo[0]; cx = (k.hi[0] + k.lo[0]) / 2; pol = min(305, max(92, dl * .47)); gp = max(g, 11)
    xs = [cx + dl * f for f in fr]; yp = 121.0
    for s, a in ((-1, 24), (1, 30)): ploza(s * yp, cx - pol, cx + pol, -246, -246 + 1.9 * gp + 4, a, gp, s)
    zt = -246 + 1.9 * gp + 4
    kadlub_srodkowy(cx - pol * .94, cx + pol * .92, 38, -243, zt - 5, gp, yp, xs, dx)
    m = max(k.lo[2] - g * (1.0 if nazwa in ('liniowiec', 'kurier') else .70), zt + (g * .85 if nazwa != 'kurier' else 14))
    for x in xs: kolyska(k, x, dx, g, yp, zt, m, g * .85, g * 1.15, pady, dl * .035)
    return czesc(f"Akcelerator · platforma {nazwa}{'' if kierunek > 0 else ' pod prąd'}", 'platforma')
