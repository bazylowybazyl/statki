# TWORZYWA STOCZNI: te same przepisy co na ringu (`ring_tn/tworzywa.py`), z podziałem płyt dobranym do wielkości budowli i z kilkoma farbami roboczymi.
# Trzy skale: D duża (budowle kilometrowe), S średnia (gniazda, brama z bliska), M mała (sprzęt gniazda, metry).
import contextlib
import bpy
import warsztat                                                     # noqa: F401  (ustawia ścieżki)
import tworzywa as R
from tworzywa import *                                              # numery 0–19 i luminancje źródeł

(PANC, PANC_C, PANC_S, PANC_M, GRANAT_D, GRANAT_S, GRANAT_M, GRAFIT_D, GRAFIT_S, GRAFIT_M, STAL_D, STAL_S, STAL_M, ZLOTO_S, POSADZKA, POSADZKA_S, MINIA, ZOLTY, ZOLTY_M, ROBOCZA, LUK, CZERWONA, ZIELONA, STEROWNIA, STEROWNIA_S, GUMA,
 ZLOTA_LINIA, TURKUS_LINIA, SCIANA, MIEDZ_S, SZKLO, BIALA_SLABA, PANC_CS, ZIEMIA_MIASTO) = range(20, 54)
ILE = 54
MIEDZ, TECH, STRUMIEN, IMPULS = range(16, 20)                       # w projekcie ringu te cztery doszły z maszynownią dolnej ściany


@contextlib.contextmanager
def skala(k):
    """Płyty k razy drobniejsze niż na ringu."""
    stare = R._uv; R._uv = lambda g: stare(g) * k
    try: yield
    finally: R._uv = stare


def posadzka(nazwa, barwa, bok, linie=True):
    """Posadzka robocza: duże pola z ciemną fugą, w co którymś polu jaśniejsza blacha i żółty narożnik. UV w km."""
    m, g = R._nowy(nazwa); uv = R._uv(g); u, v = uv.x, uv.y; s1, t1 = R._plyty(g, u, v, bok * 4, bok * 2, bok * .05); s2, t2 = R._plyty(g, u, v, bok, bok * .5, bok * .012, .3); s3, t3 = R._plyty(g, u, v, bok * .2, bok * .1, bok * .003, .7)
    ton = 1 + (t1 - .5) * .55 + (t2 - .5) * .35 + (t3 - .5) * .15; k = g.vec(*barwa) * ton * (1 - g.max(g.max(s1 * .75, s2 * .5), s3 * .3)); szyna = g.pas(v, bok * 2, bok * .035) if linie else 0.0
    if linie: k = g.mix(k, (.42, .30, .12), szyna * .55)
    return R._bsdf(m, g, k, g.mix(.34, .62, t2), .35, .45)


def sterownia(nazwa, pole, pietro):
    """Pas sterowni: jeden ciągły rząd szyb pod okapem, ciepłe światło z wnętrza w większości pól."""
    m, g = R._nowy(nazwa); uv = R._uv(g); u, v = uv.x, uv.y; sz = 1 - g.pas(u, pole, pole * .10); rz = g.pas(v, pietro, pietro * .62); los = g.hash(g.floor(u / pole), g.floor(v / pietro), 3.0); em = g.vec(1.0, .66, .36) * (sz * rz * (.30 + .75 * g.step(.30, los)))
    return R._bsdf(m, g, g.mix((.035, .045, .060), (.10, .12, .15), 1 - rz), .22, .4, .6, em, 1.0)


def sciana(nazwa, k):
    """Ściana techniczna w głębi wnęk: ciemne płyty, pionowe kanały, rzadkie mosiężne obejmy. Bez okien."""
    m, g = R._nowy(nazwa); uv = R._uv(g); u, v = uv.x, uv.y; s1, t1 = R._plyty(g, u, v, .22 * k, .14 * k, .006 * k); s2, t2 = R._plyty(g, u, v, .045 * k, .028 * k, .0014 * k, .3); kan = g.pas(u, .11 * k, .018 * k); ob = g.pas(v, .28 * k, .010 * k) * kan
    c = g.vec(.115, .125, .145) * (1 + (t1 - .5) * .5 + (t2 - .5) * .3) * (1 - g.max(s1 * .7, s2 * .45)); c = g.mix(c, (.06, .065, .075), kan * .8); c = g.mix(c, (.55, .37, .15), ob); return R._bsdf(m, g, c, .45, .5, .45)


def zestaw():
    Z = (R.zestaw() + [None] * ILE)[:ILE]; BIEL, CIEN = (.66, .625, .56), (.44, .415, .37); GR, GF, ST = (.050, .082, .150), (.050, .058, .074), (.20, .215, .235)
    with skala(4.5): Z[PANC], Z[PANC_C], Z[GRANAT_D], Z[GRAFIT_D], Z[STAL_D] = R.porcelana('pancerz', BIEL, kontrast=1.15), R.porcelana('pancerz w cieniu', CIEN), R.granat('granat duży', GR), R.granat('grafit duży', GF, .4), R.granat('stal duża', ST, .75)
    with skala(20.0): Z[PANC_S], Z[PANC_CS], Z[GRANAT_S], Z[GRAFIT_S], Z[STAL_S] = R.porcelana('pancerz średni', BIEL, kontrast=1.15), R.porcelana('pancerz średni w cieniu', CIEN), R.granat('granat średni', GR), R.granat('grafit średni', GF, .4), R.granat('stal średnia', ST, .75)
    with skala(160.0): Z[PANC_M], Z[GRANAT_M], Z[GRAFIT_M], Z[STAL_M] = R.porcelana('pancerz mały', BIEL, kontrast=.9), R.granat('granat mały', GR), R.granat('grafit mały', GF, .4), R.granat('stal mała', (.27, .285, .305), .8)
    m, g = R._nowy('złoto średnie'); Z[ZLOTO_S] = R._bsdf(m, g, (.80, .56, .25), .40, .80, .4)
    Z[MIEDZ], Z[STRUMIEN], Z[IMPULS] = R.granat('miedź', (.62, .29, .145), .85), R.swiecace('strumień', (.10, .62, .80), .55), R.swiecace('impuls', (.16, .80, 1.0), 5.0); Z[TECH] = sciana('maszynownia', 6.0)
    m, g = R._nowy('miedź średnia'); Z[MIEDZ_S] = R._bsdf(m, g, (.62, .29, .145), .36, .85, .5)
    m, g = R._nowy('guma'); Z[GUMA] = R._bsdf(m, g, (.018, .020, .024), .55, 0.0, .4)
    m, g = R._nowy('szkło'); Z[SZKLO] = R._bsdf(m, g, (.010, .018, .028), .08, .2, .8)
    Z[POSADZKA] = posadzka('posadzka basenu', (.16, .165, .175), .30); Z[POSADZKA_S] = posadzka('posadzka gniazda', (.085, .092, .105), .024)
    m, g = R._nowy('grunt'); uv = R._uv(g); s, t = R._plyty(g, uv.x, uv.y, .08, .03, .0); Z[MINIA] = R._bsdf(m, g, g.vec(.33, .125, .062) * (1 + (t - .5) * .35), .55, .15, .35)          # podkład antykorozyjny na świeżej stali
    m, g = R._nowy('żółty roboczy'); uv = R._uv(g); s, t = R._plyty(g, uv.x, uv.y, .16, .05, .002); Z[ZOLTY] = R._bsdf(m, g, g.vec(.78, .40, .045) * (1 + (t - .5) * .22) * (1 - s * .4), .42, .15, .4)
    m, g = R._nowy('żółty mały'); uv = R._uv(g); pas = g.step(.5, g.fract((uv.x + uv.y) / .0012)); Z[ZOLTY_M] = R._bsdf(m, g, g.mix((.78, .42, .05), (.02, .022, .026), pas), .45, .1, .4)
    Z[SCIANA] = sciana('ściana wnęki', 1.0); Z[STEROWNIA] = sterownia('sterownia', .030, .034); Z[STEROWNIA_S] = sterownia('sterownia bliska', .0060, .0052)
    Z[ROBOCZA] = R.swiecace('lampa robocza', (.92, .95, 1.0), 9.0); Z[BIALA_SLABA] = R.swiecace('listwa robocza', (1.0, .90, .74), 2.2); Z[LUK] = R.swiecace('łuk spawalniczy', (.55, .78, 1.0), 260.0); Z[CZERWONA] = R.swiecace('czerwona', (1.0, .035, .012), 7.0); Z[ZIELONA] = R.swiecace('zielona', (.03, 1.0, .20), 5.0)
    Z[ZLOTA_LINIA] = R.swiecace('złota linia', (1.0, .58, .17), 3.0); Z[TURKUS_LINIA] = R.swiecace('turkusowa linia', (.10, .74, .86), 1.8)
    m, g = R._nowy('miasto w głębi'); uv = R._uv(g); s, t = R._plyty(g, uv.x, uv.y, .12, .05, .003); los = g.hash(g.floor(uv.x / .05), g.floor(uv.y / .020), 4.0); rz = g.hash(0.0, g.floor(uv.y / .020), 8.0) * g.pas(uv.y, .020, .008); Z[ZIEMIA_MIASTO] = R._bsdf(m, g, g.vec(.36, .345, .32) * (1 + (t - .5) * .3) * (1 - s * .5), .5, .1, .4, g.vec(1.0, .66, .36) * (g.step(.45, los) * g.step(.90, rz) * .8), 1.0)
    return Z
