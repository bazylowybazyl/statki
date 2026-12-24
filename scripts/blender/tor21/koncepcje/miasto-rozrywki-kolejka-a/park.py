# PARK ROZRYWKI „RAFA” · wyspa-atol przed plażą kanałową, x 15,95–19,05 km. Czysty numpy: obrysy, wysokości i osie atrakcji dla kodu gry.
# Wszystko jest „rzeczą z morza” tego samego architekta co miasto: biała porcelana, mosiężny kant, jedna linia światła, turkus wody. Bez jarmarcznych rekwizytów.
# Skala: z kanału (3–6 km) rzecz cieńsza niż 20 m nie istnieje, więc tory mają belki 14–18 m, a wieże 30–60 m średnicy.
import math
import numpy as np
import kolejka as Q

U = Q.U
SRODEK = np.array([17500.0, 1160.0])
POLOSIE = (1550.0, 590.0)                            # wyspa: elipsa z falującym brzegiem
LAGUNA = dict(s=np.array([17500.0, 1110.0]), a=1020.0, b=290.0)      # woda w środku atolu
PLAC = dict(s=np.array([17500.0, 1110.0]), r=150.0)                  # okrągła wyspa z gejzerem pośrodku laguny
H_LADU = U.H_BULWARU                                 # poziom alei, jak bulwary miasta
BRAMA = dict(x=17500.0, g=575.0, szer=300.0, wys=230.0)
ALEJA = [(17500, 330), (17500, 575), (17500, 960), (17500, 1260), (17500, 1500), (17500, 1750), (17450, 2060)]      # plaża → brama → plac → wieża → stacja „Park” Pasatu
TOR = dict(szer=16.0, wys=6.0)                       # belka toru kolejek parku


def brzeg(x, g):
    """Odległość w głąb lądu parku [m] (dodatnia na lądzie): pierścień atolu, plac na środku i grobla alei."""
    x, g = np.asarray(x, float), np.asarray(g, float); k = np.arctan2((g - SRODEK[1]) / POLOSIE[1], (x - SRODEK[0]) / POLOSIE[0]); fal = 1 + .035 * np.sin(5 * k + .8) + .02 * np.sin(9 * k)
    zew = U.elipsa(x, g, SRODEK, POLOSIE[0] * fal, POLOSIE[1] * fal); wew = U.elipsa(x, g, LAGUNA['s'], LAGUNA['a'], LAGUNA['b']); p = np.minimum(zew, -wew)
    p = np.maximum(p, PLAC['r'] - np.hypot(x - PLAC['s'][0], g - PLAC['s'][1])); return np.maximum(p, np.where((g > 780) & (g < 1460), 24 - np.abs(x - 17500), -1e4))


def _zamknieta(plan, wys, krok=2.0):
    """Zamknięta oś toru: plan (n × 2) i wysokości jako szczyty i doliny (udział długości, h)."""
    P = np.asarray(plan, float); R = Q.splajn(np.vstack([P[-3:], P, P[:4]]), krok=krok); d0 = np.argmin(np.linalg.norm(R[:len(R) // 2] - P[0], axis=1)); d1 = len(R) // 2 + np.argmin(np.linalg.norm(R[len(R) // 2:] - P[0], axis=1)); R = R[d0:d1 + 1]
    c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=1))]); u = c / c[-1]; ku, kh = np.array(wys, float).T; h = np.zeros(len(u))
    for i in range(len(ku) - 1): m = (u >= ku[i]) & (u <= ku[i + 1]); h[m] = kh[i] + (kh[i + 1] - kh[i]) * Q._gladko5((u[m] - ku[i]) / (ku[i + 1] - ku[i]))
    return np.column_stack([R, h])


def _luk(a, b, wys, n=24):
    """Łuk paraboliczny między dwoma punktami (x, g, h)."""
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n)[:, None]; p = a + (b - a) * t; p[:, 2] += wys * 4 * t[:, 0] * (1 - t[:, 0]); return p


def _okrag(s, r, n=40, h=0.0): f = np.linspace(0, 2 * math.pi, n + 1); return np.column_stack([s[0] + r * np.cos(f), s[1] + r * np.sin(f), np.full(n + 1, h)])


# ── Cztery kolejki parku: każda innego rodzaju i z inną sylwetką ──
def sztorm():
    """„Sztorm”: kolejka kratowa (jak drewniana), tam i z powrotem dookoła wschodniego końca atolu. Sylwetka: ząbkowany grzbiet fal nad ażurową ścianą żeber."""
    zew = [(18150, 1650), (18430, 1560), (18680, 1390), (18870, 1190), (18900, 960), (18700, 780), (18400, 680), (18120, 640)]
    wew = [(18060, 715), (18330, 790), (18580, 890), (18700, 1090), (18620, 1310), (18400, 1450), (18130, 1530), (18040, 1600)]
    return _zamknieta(zew + wew, [(0, 26), (.115, 330), (.20, 42), (.275, 255), (.345, 58), (.41, 205), (.47, 70), (.515, 118), (.565, 52), (.635, 172), (.70, 56), (.77, 142), (.84, 50), (.90, 104), (.96, 30), (1, 26)])


def plaszczka():
    """„Płaszczka”: kolejka podwieszana nad wodą zachodniej połowy laguny. Sylwetka: szereg białych łuków, pod którymi wisi tor; składy muskają wodę."""
    pl = [(17330, 800), (17050, 770), (16780, 850), (16620, 1040), (16700, 1260), (16950, 1370), (17230, 1330), (17330, 1160), (17150, 1010), (16900, 1060), (16880, 1210), (17080, 1230), (17290, 1010)]
    return _zamknieta(pl, [(0, 34), (.09, 250), (.20, 22), (.30, 170), (.41, 19), (.52, 135), (.63, 60), (.72, 96), (.82, 20), (.91, 70), (1, 34)])


def harpun():
    """„Harpun”: kolejka z katapultą. Prosta startowa wzdłuż zachodniego ramienia i pionowa szpilka 560 m: w górę jedną nogą, przez ucho i w dół drugą.
    Sylwetka: igła z uchem. Oś otwarta (skład wraca niższym garbem do stacji)."""
    A = np.array([16980.0, 1545.0]); e = np.array([-650.0, -255.0]); e /= np.linalg.norm(e); l = np.array([-e[1], e[0]]); P = []
    def p(a, z, bok=0.0): P.append((A[0] + a * e[0] + bok * l[0], A[1] + a * e[1] + bok * l[1], z))
    for a in np.linspace(0, 560, 8): p(a, 26)
    for f in np.linspace(0, math.pi / 2, 9)[1:]: p(560 + 170 * math.sin(f), 26 + 170 * (1 - math.cos(f)))                       # w górę
    for z in np.linspace(196, 470, 6)[1:]: p(730, z)
    for f in np.linspace(0, math.pi, 11)[1:]: p(650 + 80 * math.cos(f), 470 + 80 * math.sin(f))                                 # ucho
    for z in np.linspace(470, 250, 5)[1:]: p(570, z)
    for f in np.linspace(0, math.pi / 2, 9)[1:]: p(570 - 160 * (1 - math.cos(f)), 250 - 160 * math.sin(f), 40 * f / (math.pi / 2))     # wyjście nad prostą startową, 40 m obok
    for a, z, b in ((300, 120, 44), (160, 205, 46), (10, 110, 46), (-120, 40, 44), (-200, 30, 20), (-200, 26, -10), (-110, 26, -8), (0, 26, 0)): p(a, z, b)
    return Q.splajn(np.array(P), krok=2.0)


def delta():
    """„Delta”: kolejka wodna. Łodzie wjeżdżają na zieloną wydmę z tarasami wody i spadają 185 m do laguny; plusk widać z kanału.
    Sylwetka: łagodna wydma i jedna długa rynna."""
    pl = [(17800, 640), (18080, 655), (18330, 720), (18420, 850), (18250, 930), (17980, 900), (17820, 960), (17940, 1080), (18180, 1100), (18300, 1000), (18160, 860), (17900, 790), (17730, 720)]
    return _zamknieta(pl, [(0, 16), (.16, 190), (.26, 160), (.38, 15), (.50, 14), (.62, 120), (.72, 105), (.86, 15), (1, 16)])


# ── Inne duże atrakcje ──
ATRAKCJE = [
    dict(id='pasat_petla', nazwa='pętla „Pasatu”', rodzaj='wielka kolejka', x=18970, g=1390, wys=930, promien=330, opis='pionowa pętla wielkiej kolejki stoi w wodzie przy wschodnim końcu parku'),
    dict(id='sztorm', nazwa='„Sztorm”', rodzaj='kolejka kratowa', x=18520, g=1150, wys=330, promien=460, dlugosc=None, v_max=None, opis='jak drewniana: tam i z powrotem, ząbkowany grzbiet nad ażurową ścianą'),
    dict(id='plaszczka', nazwa='„Płaszczka”', rodzaj='kolejka podwieszana', x=16980, g=1080, wys=250, promien=400, opis='tor wisi pod białymi łukami nad laguną'),
    dict(id='harpun', nazwa='„Harpun”', rodzaj='kolejka z katapultą', x=16330, g=1290, wys=556, promien=120, opis='katapulta i pionowa szpilka z uchem'),
    dict(id='delta', nazwa='„Delta”', rodzaj='kolejka wodna', x=18080, g=850, wys=190, promien=340, opis='łodzie, wydma z tarasami wody, spadek do laguny'),
    dict(id='latarnia', nazwa='wieża „Latarnia”', rodzaj='swobodny spadek', x=17500, g=1600, wys=640, promien=34, opis='pierścień z siedzeniami spada 520 m po smukłym trzonie; na szczycie latarnia'),
    dict(id='ukwial', nazwa='karuzela „Ukwiał”', rodzaj='karuzela łańcuchowa', x=18020, g=1560, wys=420, promien=150, opis='korona 140 m wjeżdża na 380 m i rozkłada wieniec foteli'),
    dict(id='kotwica', nazwa='kołyska „Kotwica”', rodzaj='wahadło', x=16760, g=760, wys=330, promien=250, opis='ramię 260 m z tarczą na 120 osób, wychyla się do 120°'),
    dict(id='muszla', nazwa='hala „Muszla”', rodzaj='karuzele pod dachem', x=17150, g=690, wys=96, promien=125, opis='dwie skorupy dachu, pod nimi piętrowa karuzela i mniejsze atrakcje'),
    dict(id='gejzer', nazwa='„Gejzer”', rodzaj='fontanna', x=17500, g=1110, wys=260, promien=140, opis='słup wody na placu w środku laguny, co kilka minut'),
    dict(id='bable', nazwa='„Bąble”', rodzaj='szklane kule w wodzie', x=18280, g=1230, wys=150, promien=190, opis='pięć kul z ogrodami i akwarium, połowa pod wodą'),
    dict(id='brama', nazwa='Brama Fal', rodzaj='brama', x=BRAMA['x'], g=BRAMA['g'], wys=BRAMA['wys'], promien=160, opis='dwie skorupy różnej wysokości, między nimi aleja'),
]
BABLE = [((18230, 1180), 100.0), ((18370, 1270), 75.0), ((18180, 1300), 60.0), ((18340, 1130), 50.0), ((18440, 1180), 42.0)]


def osie():
    """Osie torów kolejek parku: id → punkty (n × 3)."""
    return dict(sztorm=sztorm(), plaszczka=plaszczka(), harpun=harpun(), delta=delta())


def liczby():
    """Długość, wysokość i prędkość największa kolejek parku (prędkość z energii, 92% po stratach)."""
    w = {}
    for n, P in osie().items(): d = float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum()); hh = float(P[:, 2].max() - P[:, 2].min()); w[n] = dict(dlugosc=round(d), wys=round(float(P[:, 2].max())), v_max=round(math.sqrt(2 * 9.81 * hh * .92)))
    return w


def szkic():
    """Linie do rysowania parku przez kamerę: lista (punkty n × 3, grubość [m], barwa RGB 0–1, świeci)."""
    L = []; BIEL, ZLOTO, TURKUS, KORAL = (.96, .95, .90), (1.0, .78, .35), (.25, .92, .90), (1.0, .45, .35); O = osie()
    def g(x, y): return H_LADU
    # Sztorm: tor i żebra co 45 m
    P = O['sztorm']; L.append((P, 16, BIEL, False)); L.append((P + (0, 0, 7), 5, ZLOTO, True))
    for q in P[::22]:
        if q[2] > 45: L.append((np.array([(q[0], q[1], H_LADU), q]), 9, (.86, .84, .78), False))
    # Płaszczka: tor i łuki, pod którymi wisi
    P = O['plaszczka']; L.append((P, 14, BIEL, False)); L.append((P - (0, 0, 8), 5, TURKUS, True)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    for i in range(0, len(P) - 1, 85): n = np.array([-T[i, 1], T[i, 0], 0]); n /= np.linalg.norm(n); a, b = P[i] + n * 85, P[i] - n * 85; a[2] = b[2] = U.H_WODY; L.append((_luk(a, b, P[i, 2] + 75 - U.H_WODY), 11, BIEL, False))
    # Harpun
    P = O['harpun']; L.append((P, 16, BIEL, False)); L.append((P[:len(P) // 2] + (0, 0, 6), 5, KORAL, True)); i = int(np.argmax(P[:, 2])); L.append((np.array([(P[i, 0], P[i, 1], H_LADU), (P[i, 0], P[i, 1], P[i, 2] - 60)]), 22, BIEL, False))
    # Delta: rynna i wydma
    P = O['delta']; L.append((P, 15, TURKUS, True))
    for r, h in ((300, 20), (230, 70), (160, 115), (90, 150)): c = _okrag((18080, 800), r, 40, h); c[:, 1] = 800 + (c[:, 1] - 800) * .45; L.append((c, 22, (.35, .62, .30), False))
    # Latarnia
    L.append((np.array([(17500, 1600, H_LADU), (17500, 1600, 600)]), 34, BIEL, False)); L.append((np.array([(17500, 1600, 600), (17500, 1600, 640)]), 50, ZLOTO, True)); L.append((_okrag((17500, 1600), 46, 20, 430), 14, KORAL, True))
    # Ukwiał
    L.append((np.array([(18020, 1560, H_LADU), (18020, 1560, 420)]), 26, BIEL, False)); L.append((_okrag((18020, 1560), 70, 24, 385), 16, ZLOTO, True)); L.append((_okrag((18020, 1560), 150, 32, 330), 7, BIEL, False))
    for f in np.linspace(0, 2 * math.pi, 13)[:-1]: L.append((np.array([(18020 + 70 * math.cos(f), 1560 + 70 * math.sin(f), 385), (18020 + 150 * math.cos(f), 1560 + 150 * math.sin(f), 330)]), 4, BIEL, False))
    # Kotwica: rama A i ramię w wychyleniu
    s = np.array([16760.0, 760.0]); L.append((np.array([(s[0] - 150, s[1], H_LADU), (s[0], s[1], 300), (s[0] + 150, s[1], H_LADU)]), 20, BIEL, False)); k = math.radians(52); kon = np.array([s[0], s[1] + 262 * math.sin(k), 300 - 262 * math.cos(k)]); L.append((np.array([(s[0], s[1], 300), kon]), 14, ZLOTO, False)); L.append((_okrag(kon[:2], 44, 20, kon[2]), 12, KORAL, True))
    # Muszla, brama, gejzer, bąble
    for z, h in ((-1, 96), (1, 70)): L.append((_luk((17150 - 125, 690 + z * 30, H_LADU), (17150 + 125, 690 + z * 30, H_LADU), h), 26, BIEL, False))
    for z, h in ((-1, BRAMA['wys']), (1, BRAMA['wys'] * .72)): L.append((_luk((BRAMA['x'] + z * 150, BRAMA['g'], H_LADU), (BRAMA['x'] + z * 20, BRAMA['g'] + 40, H_LADU), h), 20, BIEL, False))
    L.append((np.array([(17500, 1110, H_LADU), (17500, 1110, 260)]), 14, (.8, .97, 1.0), True))
    for (x, y), r in BABLE: L.append((_okrag((x, y), r, 24, U.H_WODY + r * .35), 10, (.6, .9, .95), True))
    L.append((np.array([(x, y, H_LADU + 2) for x, y in ALEJA]), 26, ZLOTO, True)); return L


if __name__ == '__main__':
    for n, q in liczby().items(): print(n, q)
    for n, P in osie().items(): print(n, 'na lądzie lub nad laguną parku:', float((brzeg(P[:, 0], P[:, 1]) > -1e3).mean()), 'poza wyspą (m):', float(-np.minimum(U.elipsa(P[:, 0], P[:, 1], SRODEK, *POLOSIE), 0).max().round()))
