# AKWEDUKT · platformy: pojazdy magnetyczne. Dwie płozy nad szynami, między nimi kadłub maszynowni, a okręt trzymają ramiona o tym
# samym przekroju co łęki przyporowe toru: dwie kamienne krawędzie, ciemna wnęka i cięgna. Strona kosmosu (+Y) jest cięższa.
from ak_bryly import *
import statki

UCHWYT_Z = -150.0
LUZ = .5


# Przekrój płozy: płaski but u dołu, burta z ciemnym pasem okien, zaokrąglony grzbiet. Kolejność od burty −Y przez grzbiet do +Y.
PR_PLOZY = [(-1, .27), (-1, .40), (-.975, .43), (-.975, .50), (-.99, .53), (-.93, .70), (-.80, .85), (-.62, .95), (-.42, 1), (.42, 1), (.62, .95), (.80, .85), (.93, .70), (.99, .53), (.975, .50), (.975, .43), (1, .40), (1, .27), (.92, .14), (.92, 0), (-.92, 0), (-.92, .14)]


def ploza(yc, h, z0, z1, x0, x1, dziob, strona, g):
    """Płoza: opływowy ponton z ceramicznych płyt, w spodzie ciemny but z biegunami, na burcie pas okien przedziałów załogi."""
    d = z1 - z0; L = x1 - x0; ogon = dziob * .62; xa, xb = x0 + ogon, x1 - dziob
    n = max(3, round((xb - xa) / (92 * g + 14))); rowki = [xa + (xb - xa) * i / n for i in range(n + 1)]
    def m(i, u, rowek, j):
        if rowek: return w.graphite
        if i in (2, 14): return w.graphite if u < .15 else w.polar if .30 < u < .86 else w.graphite
        if i in (1, 3, 13, 15): return w.graphite
        if i >= 17: return w.titan if i in (18, 20) else w.graphite
        if i == 8: return lupek if u == 0 else kosc
        return marmur if (j // 4) % 2 or u > 0 else marmur2
    loft_gladki(x0, x1, yc, z0, h, d, PR_PLOZY, m, dziob, ogon, .58, rowki if g > .3 else rowki[::2])
    y = yc + strona * h * .985; no = max(4, int((xb - xa) / (13 * max(g, .42))))
    for i in range(no):                                                      # okna w pasie burty, co piąte puste (przegroda)
        x = xa + (i + .5) * (xb - xa) / no
        if i % 5 != 4: pudlo(x - 4.2 * max(g, .42), x + 4.2 * max(g, .42), *sorted((y - strona * h * .04, y + strona * .4)), z0 + d * .438, z0 + d * .492, kabina)
    for i in range(n):                                                       # grzbiet: kraty chłodnic i włazy między rowkami
        x, q = xa + (i + .5) * (xb - xa) / n, (xb - xa) / n
        pudlo(x - q * .34, x + q * .10, yc - h * .30, yc + h * .30, z1 - .5, z1 + 2.4 * g, w.vent, dol=False); pudlo(x + q * .20, x + q * .36, yc - h * .20, yc + h * .20, z1 - .5, z1 + 3.4 * g, kosc if i % 2 else mosiadz, dol=False)
    a, b = x0 + ogon * .55, x1 - dziob * .62; n = max(4, round((b - a) / (62 * g + 24))); q = (b - a) / n
    for i in range(n): x = a + (i + .5) * q; pudlo(x - q * .40, x + q * .40, yc - h * .74, yc + h * .74, z0 - 3 * max(.5, g), z0 + 1, prad)     # szczelina lewitacji: bieguny nad cewkami
    for u in (-1, 1): pudlo(x0 - 1.2, x0 + 2, yc + u * h * .40 - h * .07, yc + u * h * .40 + h * .07, z0 + d * .34, z0 + d * .62, czerwien)
    pudlo(x0 - .8, x0 + 2, yc - h * .28, yc + h * .28, z0 + d * .30, z0 + d * .66, lupek); pudlo(x0 - 1.4, x0 + 2, yc - h * .22, yc + h * .22, z0 + d * .46, z0 + d * .50, mosiadz)


PR_KADLUBA = [(-1, .36), (-.99, .50), (-.95, .60), (-.91, .68), (-.82, .80), (-.66, .91), (-.44, .98), (-.22, 1), (.22, 1), (.44, .98), (.66, .91), (.82, .80), (.91, .68), (.95, .60), (.99, .50), (1, .36), (.86, .16), (.56, .04), (.20, 0), (-.20, 0), (-.56, .04), (-.86, .16)]


def kadlub_pojazdu(h, z0, z1, x0, x1, g):
    """Maszynownia między płozami: na dziobie przeszklony mostek, wzdłuż burt korytarz z oknami, na grzbiecie żaluzje chłodnic, na rufie pawęż ze złączem."""
    d, L = z1 - z0, x1 - x0; nos, ogon = L * .34, L * .20; xa, xb = x0 + ogon, x1 - nos
    n = max(3, round((xb - xa) / (100 * g + 14))); rowki = [xa + (xb - xa) * i / n for i in range(n + 1)]
    def m(i, u, rowek, j):
        if rowek: return w.graphite
        if i in (1, 2, 12, 13): return (w.glazing if .18 < u < .80 else w.graphite) if i in (2, 12) else (w.graphite if u < .9 else kosc)
        if i >= 15: return kosc if i in (15, 21) else w.titan if i in (16, 20) else w.graphite
        if i == 7: return lupek if u <= 0 else marmur
        return marmur if (j // 4) % 2 or u > 0 else marmur2
    loft_gladki(x0, x1, 0, z0, h, d, PR_KADLUBA, m, nos, ogon, .52, rowki if g > .3 else rowki[::2], 13, 7, .24)
    no = max(6, int((xb - xa) / (11 * max(g, .42))))
    for s in (-1, 1):
        for i in range(no):
            x = xa + (i + .5) * (xb - xa) / no
            if i % 7 != 6: pudlo(x - 3.4 * max(g, .42), x + 3.4 * max(g, .42), *sorted((s * h * .95, s * h * .978)), z0 + d * .53, z0 + d * .575, kabina)
    k = max(4, int((xb - xa) / (24 * g + 4)))
    for i in range(k):
        x = xa + (i + .5) * (xb - xa) / k; pudlo(x - 6.5 * g, x + 6.5 * g, -h * .20, h * .20, z1 - 1, z1 + 5 * g, w.vent, dol=False)
        if i % 4 == 0: pudlo(x + 10 * g, x + 14 * g, -h * .46, h * .46, z0 + d * .94, z1 + 3 * g, kosc, dol=False)
    # pawęż: łukowa wnęka maszynowni, w niej żaluzja i złącze sieci; po bokach światła
    with ramka(lambda a, b, c: (x0 - c, a, z0 + d * .42 + b)):
        r = h * .34; pk = [(r * cos(pi * i / 14), r * .62 * sin(pi * i / 14)) for i in range(15)]
        wielokat([(a, b, 1.0) for a, b in pk] + [(-r, -d * .16, 1.0), (r, -d * .16, 1.0)], bazalt)
        for (a, b), (c, e) in zip(pk, pk[1:]): czworokat((a, b, 1.4), (a * 1.09, b * 1.12, 1.4), (c * 1.09, e * 1.12, 1.4), (c, e, 1.4), mosiadz)
        for i in range(4): q = -d * .12 + i * r * .19; pudlo(-r * .74, r * .74, q, q + r * .07, 1.2, 2.6, w.titan)
        for s in (-1, 1): pudlo(*sorted((s * r * 1.30, s * r * 1.42)), -d * .14, d * .14, .8, 2.4, czerwien)


def _przekroj(h): return [(1, -h * .7), (.80, -h), (.48, -h), (.42, -h * .55), (-.42, -h * .55), (-.48, -h), (-.80, -h), (-1, -h * .7), (-1, h * .7), (-.80, h), (-.48, h), (-.42, h * .55), (.42, h * .55), (.48, h), (.80, h), (1, h * .7)]
_KL = [marmur, marmur, w.graphite, w.titan, w.graphite, marmur, marmur, kosc, marmur, marmur, w.graphite, w.titan, w.graphite, marmur, marmur, marmur]
def K_LEKU(i, j): return marmur2 if _KL[i] == marmur and (j // 2) % 2 else _KL[i]


def lek(pkt, x, gr, hx, skala=None):
    przemiec(tor_yz(pkt, x), _przekroj(hx), K_LEKU, czapki=False, skala=skala or (lambda t: (gr, 1)))
    for u in (-.2, .2):
        for s in (-1, 1): przemiec([((x + s * hx * .62, o[1] + e[1] * u * gr, o[2] + e[2] * u * gr), e, f) for o, e, f in tor_yz(pkt)], [(-gr * .07, 0), (0, s * gr * .1), (gr * .07, 0)], w.steel, zam=False)


def wrega(x, yl, yp, zp, zk, gr, hx):
    """Łuk poprzeczny między płozami, na którym leży okręt."""
    p = bezier((yp, zp), (yp * .52, zk), (yl * .52, zk), (yl, zp), 14)[::-1]; lek(p, x, gr, hx)
    for y in (yl, yp): w.block(x, y, zp - gr * 1.1, hx * 3.2, gr * 2.8, gr * 1.9, kosc, gr * .5, gr * .2); pudlo(x - hx * 1.2, x + hx * 1.2, y - gr * 1.45, y + gr * 1.45, zp + gr * .2, zp + gr * .42, mosiadz)
    return p


def siodlo(k, x, y, zl, r):
    """Poduszka pod spodem kadłuba na krótkim siłowniku."""
    q = k.spod(x, y, r * 1.6, r * 1.1)
    if q is None: return
    z = q - LUZ; h = z - zl
    if h < r * .8: return
    w.drum(x, y, zl, r * .86, h * .5, kosc, 14); w.drum(x, y, zl + h * .5, r * .96, r * .16, mosiadz, 14); w.drum(x, y, zl + h * .4, r * .52, h * .6 - r * .5, w.steel, 12)
    w.block(x, y, z - r * .62, r * 2.6, r * 1.9, r * .34, marmur, r * .4, r * .1); w.block(x, y, z - r * .28, r * 3.1, r * 2.1, r * .28, w.void, r * .5)


def ramie(k, x, zk, strona, yb, zb, gr, hx, ymax, szukaj, podwojne=False):
    """Chwytak: ramię wyrasta z zawiasu na płozie, wygina się wokół burty i dociska szczękę; od wewnątrz pcha je siłownik."""
    dx, dz = gr * 2.5 * (1.7 if podwojne else 1), gr * 1.05
    q = k.szczeka(x, zk, strona, dx, dz, szukaj)
    if q is None: return None
    x, ys, nach, _ = q; ys = abs(ys) + LUZ; y0 = abs(yb); gl = gr * 1.5                               # lico burty, nasada, głębokość szczęki
    yk = ys + gl; ym = min(ymax - gr * 1.05, max(y0, yk + gr * 1.2)); wys = zk - zb
    pkt = bezier((y0, zb), (max(y0, ym), zb + wys * .45), (max(ym - gr * .2, yk), zk + gr * .25), (yk, zk), 14)
    xs = (x - dx * .62, x + dx * .62) if podwojne else (x,)
    with lustro_y(strona):
        for xx in xs:
            lek(pkt, xx, gr, hx, lambda t: (gr * (1.12 - .42 * t), 1))
            walec_x(xx - hx * 1.75, xx + hx * 1.75, y0, zb, gr * 1.25, kosc, 18, m_cz=marmur); walec_x(xx - hx * 1.95, xx + hx * 1.95, y0, zb, gr * .72, mosiadz, 14, m_cz=mosiadz)
            tarcza_x(xx + hx * 1.96, y0, zb, gr * 1.02, 1); tarcza_x(xx - hx * 1.96, y0, zb, gr * 1.02, -1)
            for d in (-1, 1): w.block(xx + d * hx * 1.4, y0, zb - gr * 2.0, hx * .5, gr * 3.0, gr * 2.0, marmur, gr * .3)
            a = pkt[7]; b = (y0 - gr * 2.9, zb - gr * .7); m = (b[0] + (a[0] - b[0]) * .55, b[1] + (a[1] - b[1]) * .55)
            w.beam((xx, *b), (xx, *m), gr * .66, w.titan, n=10); w.beam((xx, *m), (xx, *a), gr * .36, w.steel, n=8); walec_x(xx - hx * .8, xx + hx * .8, *b, gr * .52, w.graphite, 10)
            walec_x(xx - hx * 1.35, xx + hx * 1.35, *a, gr * .42, kosc, 12); tarcza_x(xx + hx * 1.36, *a, gr * .40, 1); tarcza_x(xx - hx * 1.36, *a, gr * .40, -1); walec_x(xx - hx * 1.3, xx + hx * 1.3, yk, zk, gr * .62, kosc, 14); tarcza_x(xx + hx * 1.32, yk, zk, gr * .56, 1); tarcza_x(xx - hx * 1.32, yk, zk, gr * .56, -1)
        # szczęka: guma przy burcie, ceramiczny grzbiet, listwa stanu (bursztyn = zaciśnięte)
        with obrot_z(x, ys, math.atan(nach * strona)):
            w.block(x, ys + gl * .14, zk - dz, dx * 2, gl * .28, dz * 2, w.void, 0); w.block(x, ys + gl * .46, zk - dz * .92, dx * 1.96, gl * .36, dz * 1.84, w.titan, gl * .1)
            w.block(x, ys + gl * .74, zk - dz * .78, dx * 1.84, gl * .30, dz * 1.56, marmur, gl * .12, dz * .1); pudlo(x - dx * .70, x + dx * .70, ys + gl * .885, ys + gl * .92, zk + dz * .48, zk + dz * .60, bursztyn)
            for d in (-1, 1): pudlo(x + d * dx * .80 - gr * .1, x + d * dx * .80 + gr * .1, ys + gl * .2, ys + gl * .90, zk - dz * .86, zk + dz * .86, mosiadz)
    return x


def platforma_duza():
    k = statki.kadlub('atlas'); g = 1.0
    ploza(342, 105, -446, -318, -806, 850, 300, 1, g); ploza(-343, 92, -446, -330, -786, 830, 300, -1, g)
    kadlub_pojazdu(152, -426, -256, -760, 800, g)
    for x, yo in ((-560, 1), (-350, 1), (-90, 1), (170, 1), (420, 1), (620, .8)):
        p = wrega(x, 330, -332, -322, -196, 21, 23)
        for y in (-100, 100): siodlo(k, x, y * yo, -206, 25)
    for x, dw in ((-470, True), (-250, False), (-70, True), (250, True), (575, True)): ramie(k, x, 0, 1, 392, -306, 27, 17, 449, 50, dw)
    for x in (-430, -70, 270, 590): ramie(k, x, 0, -1, -386, -318, 20, 12, 446, 50)
    # belka wyrównująca nacisk po stronie kosmosu, pomost z barierką, przewody
    wyciag([(414, -330), (441, -326), (446, -312), (446, -296), (436, -288), (420, -288), (414, -296)][::-1], -600, 640, [marmur, marmur, marmur, marmur, kosc, w.graphite, w.graphite], zam=True, czapki=True)
    for y, a, b in ((288, -560, 600), (-288, -560, 600)): balustrada(a, b, y, -317 if y > 0 else -329, 9, 14, w.steel, mosiadz)
    for y in (-60, 60): rura([(-600, y, -254), (560, y, -254)], 7, w.champagne, 6)
    return gotowe('Akwedukt · platforma Atlasa')


WYM = {  # długość platformy, stacje ramion (+Y, −Y) i siodeł jako ułamek długości kadłuba, wysokość chwytu (ułamek wysokości), grubość ramion
    'jacht': (470, (-.30, -.06, .20), (-.20, .16), (-.34, -.12, .12, .30), .44, 9.5),
    'liniowiec': (612, (-.36, -.13, .13, .36), (-.27, .0, .27), (-.40, -.20, 0, .20, .40), .34, 10.5),
    'kurier': (150, (-.16, .20), (.02,), (-.20, .20), .45, 3.6),
    'fregata': (236, (-.24, .10), (-.10, .24), (-.26, .20), .45, 6.5),
    'niszczyciel': (330, (-.32, -.02, .28), (-.20, .16), (-.34, 0, .30), .42, 8.0)}


def platforma_mala(nazwa, kierunek):
    k = statki.kadlub(nazwa, UCHWYT_Z, kierunek); dl = k.hi[0] - k.lo[0]; cx = (k.lo[0] + k.hi[0]) / 2; h = k.hi[2] - k.lo[2]
    L, sp, sm, ss, fz, gr = WYM[nazwa]; L = min(636, L); x0, x1 = cx - L / 2, cx + L / 2; g = max(.24, gr / 24); dz = L * .19
    ploza(129, 46, -247, -204, x0, x1, dz, 1, g); ploza(-128, 40, -247, -208, x0 + L * .02, x1 - L * .02, dz, -1, g)
    hk = min(58, max(24, gr * 6)); kadlub_pojazdu(hk, -238, -186, x0 + L * .10, x1 - L * .06, g)
    zk = k.lo[2] + h * fz; szer = max(-k.lo[1], k.hi[1])
    for f in ss:
        x = cx + dl * f if nazwa != 'kurier' else cx + L * f; wrega(x, 126, -126, -205, -166 - gr * .5, gr * .78, gr * .85)
        for y in ((-szer * .40, szer * .40) if szer > 20 else (0,)): siodlo(k, x, y, -170 - gr * .4, max(2.4, gr * .8))
    for f in sp: ramie(k, cx + dl * f, zk, 1, 152, -201, gr, gr * .66, 179, dl * .05, nazwa in ('jacht', 'liniowiec', 'niszczyciel'))
    for f in sm: ramie(k, cx + dl * f, zk, -1, -148, -204, gr * .8, gr * .5, 178, dl * .05)
    wyciag([(158, -212), (173, -210), (176, -204), (173, -197), (160, -197)][::-1], x0 + dz * .7, x1 - dz * 1.1, [marmur, marmur, marmur, kosc, w.graphite], zam=True, czapki=True)
    for y in (104, -106): balustrada(x0 + dz * .8, x1 - dz * 1.1, y, -204 if y > 0 else -208, 3.6, 6, w.steel, mosiadz)
    return gotowe(f"Akwedukt · platforma {nazwa}{'' if kierunek > 0 else ' pod prąd'}")
