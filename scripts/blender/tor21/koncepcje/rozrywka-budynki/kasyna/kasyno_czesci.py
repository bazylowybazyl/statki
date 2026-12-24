# CZĘŚCI WSPÓLNE KASYN: fontanna, podjazd z autami, stoły gry, żyrandol, nabrzeże. To nie jest budynek (brak OPIS).
import math
import numpy as np
import elementy as E
from elementy import N, R, K, plat, czworokaty, skrzynki, pion, los

pi = math.pi
LAKIER = E._k('kasyna lakier koralowy', (.70, .085, .04))        # nasycony koral bez światła: w dzień nie blaknie jak linia
DYWAN = E._k('kasyna dywan', (.40, .032, .028))


def fontanna(x, y, z, r=30.0, strumienie=10, wys=24.0, n=28):
    """Misa z podświetloną wodą, dwie czasze i wieniec strumieni pochylonych do środka."""
    E.basen(E.elipsa(r, r, n, x, y), z, 1.8); N.obrotowa(x, y, [(z + .3, r * .36, E.BIEL), (z + 3.0, r * .44, E.BASEN), (z + 3.0, r * .13, E.BIEL), (z + 7.5, r * .20, E.BASEN), (z + 7.5, 0.0, None)], 14)
    R.toczenie((x, y, z + 7.5), (0, 0, 1), [(0, .9, E.PRZELEW), (wys, .12, E.PRZELEW)], E.PRZELEW, 5)
    for i in range(strumienie):
        a = i * 2 * pi / strumienie; c, s = math.cos(a), math.sin(a); R.toczenie((x + c * r * .80, y + s * r * .80, z + .6), (-c * .55, -s * .55, 1), [(0, .45, E.PRZELEW), (wys * .55, .08, E.PRZELEW)], E.PRZELEW, 4)


def podjazd(x, y, rx, ry, szer=11.0, z=.12, aut=12, ziarno=1, n=40, luk=(0, 360)):
    """Pętla podjazdu z ciemnej kostki z jasnymi krawężnikami i limuzynami (10 trójkątów na auto)."""
    a = E.elipsa(rx, ry, n, x, y, 2.0, 0, *luk); b = E.elipsa(rx - szer, ry - szer, n, x, y, 2.0, 0, *luk); zam = luk == (0, 360)
    plat(np.stack([pion(a, z), pion(b, z)], 1), E.SPOD, (0, 0, 1), 5, zu=zam)
    for q in (a, b): N.tasma(q, z, q, z + .35, E.CICHA, zam, 1.0); N.tasma(q[::-1], z, q[::-1], z + .35, E.CICHA, zam, 1.0)
    g = los(ziarno, aut); t = np.radians(g.uniform(*luk, aut)); r = 1 - szer * g.uniform(.25, .75, aut) / rx; P = np.column_stack([x + rx * r * np.cos(t), y + ry * r * np.sin(t), np.full(aut, z + .3), t + pi / 2 + np.arctan2(0, 1)])
    m = (E.CIEMNE, E.BIEL, E.CIEMNE, E.TKANINA[4])
    for i in range(aut): skrzynki(P[i:i + 1], [(g.uniform(5.5, 8.5), 2.2, 1.0)], m[i % 4]); skrzynki(P[i:i + 1] + (0, 0, 1.0, 0), [(3.2, 1.9, .65)], E.SZKLO_C, .25)


def stoly(P, z, ziarno=1, r=2.4, lampy=True):
    """Stoły gry: zielone sukno w mosiężnej obręczy, nad co drugim niska lampa; ludzie dookoła."""
    P = np.asarray(P, float).reshape(-1, 2); g = los(ziarno, len(P)); L = []
    for i, (x, y) in enumerate(P):
        N.obrotowa(x, y, [(z, r * .35, E.DREWNO), (z + .95, r, E.ZLOTO), (z + 1.1, r, E.TKANINA[2]), (z + 1.1, 0.0, None)], 8)
        if lampy and i % 2 == 0: E.lampion((x, y, z + 5.2), .9, n=5)
        a = g.uniform(0, 2 * pi, 5); L += [(x + (r + .8) * math.cos(q), y + (r + .8) * math.sin(q), z) for q in a]
    E.ludzie(np.array(L), ziarno)


def zyrandol(p, r=8.0, ile=7, h=14.0, pietra=1):
    """Grono lampionów na mosiężnych prętach; `pietra` > 1 — monumentalny, z kolejnymi wieńcami coraz niżej i ciaśniej."""
    p = np.asarray(p, float); E.lampion(p - (0, 0, h), r * .42, n=8)
    for q in range(1, pietra): f = 1 - q / pietra * .55; R.rura([p, p - (0, 0, h * (1 + .5 * q))], .3, E.ZLOTO, 3, (False, False)); zyrandol(p - (0, 0, h * .5 * q), r * f, ile, h, 1)
    for i in range(ile): a = i * 2 * pi / ile; q = p + (r * math.cos(a), r * math.sin(a), -h * (.45 + .3 * (i % 2))); E.lampion(q, r * .22, n=6); R.rura([p, q], .25, E.ZLOTO, 3, (False, False))


def luk(szer, wys, n=16, p=2.0):
    """Półelipsa (u, h): od lewej stopy przez klucz do prawej."""
    t = np.linspace(pi, 0, n + 1); return szer / 2 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / p), wys * np.abs(np.sin(t)) ** (2 / p)


def nabrzeze(y, szer=60.0, jachty=((98, 70, 58, 1.35, 4), (-70, 64, 44, 1.8, 7))):
    """Zejście do wody: schody, pomost i jachty (x, dy, długość, kierunek, ziarno)."""
    E.schody(-szer, szer, y, y + 20, -6, 0, 8); E.pomost([(szer + 18, y + 2), (szer + 34, y + 50), (szer + 22, y + 104)], 5.5); E.pomost([(-szer - 18, y + 2), (-szer - 30, y + 46)], 5.5)
    for x, dy, dl, k, zi in jachty: E.jacht(x, y + dy, dl, k, zi, zagle=zi % 2 == 1)


def pas(plan, z0, h=14.0, szklo=.58, wysun=5.0, zamk=True, swiatlo=E.CICHA, cof=0.0, m=E.BIEL, posadzka=E.POSADZKA, okna=E.SZKLO):
    """Warstwa jak `E.warstwa`, ale bez pokrywy na cały plan: taras jest pasem o głębokości `cof` za licem szkła (plan może być otwartym łukiem)."""
    zs, z1 = z0 + h * szklo, z0 + h; f = z1 - zs
    E.profil(plan, [(0, z0, okna), (0, zs, E.SPOD), (wysun * .55, zs, swiatlo), (wysun * .80, zs, m), (wysun, zs + f * .30, m), (wysun, zs + f * .75, m), (wysun - .5, z1 + 1.2, m), (wysun - 1.1, z1 + 1.2, m), (wysun - 1.1, z1, posadzka), (-cof, z1, None)], zamk)
    return E.odsun(plan, wysun, zamk), z1


def wachlarz_szyb(P, c, m=None, ku=None):
    """Płaska szyba albo denko z trójkątów: środek `c` i łuk punktów P[n, 3]; lico według kolejności P (przeciwnie do zegara patrząc od lica) albo w stronę `ku`."""
    P = np.asarray(P, float); c = np.asarray(c, float); n = len(P)
    if ku is not None and np.cross(P[1] - P[0], c - P[0]) @ np.asarray(ku, float) < 0: P = P[::-1]
    R.dodaj(np.concatenate([P, c[None]]), [(i, i + 1, n, -1) for i in range(n - 1)], K(m or E.w.galeria), None, 1.0)
