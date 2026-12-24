# WIDOWISKO PALMA NOVA · „disco podłogi”: świecące posadzki wokół kasyn i landmarków. Czysty numpy, bez bpy.
# Słowa użytkownika (2026-12-23): „wokolo kasyna i landmarkow "disco podloga" ogromne ekrany”.
#   PODLOGI            lista podłóg: budynek, obrys, układ pól, paleta
#   pola(nazwa)        pola jednej podłogi w układzie budynku (+Y lico, jak w STYL-miasto-rozrywki)
#   wzor(F, t, tryb)   barwa światła każdego pola: funkcja numeru pola i czasu, bez filmów; ta sama trafi do materiału w grze
#   posadzka(F)        barwa pola w dzień (szkło, porcelana, mosiądz)
#   na_miasto(...)     układ budynku → (x, g) miasta z uklad.JEDYNE
import math
import numpy as np

TAU = 2 * math.pi
TAKT = 2.0                                           # zegar miasta [s]: wszystkie podłogi biją w ten sam takt, inaczej robi się konfetti
POLE = 36.0                                          # głębokość pola [m]: 7 px z 6 km, 14 px z 3 km
FUGA = 0.8                                           # mosiężna listwa między polami [m]
PLYTA = 3.0                                          # szklana płyta w polu [m]: skala człowieka z bliska
UDZIAL_SPOKOJU, UDZIAL_SZCZYTU = .35, .60            # ile pól wolno zapalić naraz: w spoczynku / przez najwyżej 3 s widowiska
MOC_SZCZYTU = 2.4                                    # najjaśniejsze pole (liniowo, HDR); linia gestu budynku ma ok. 5, podłoga zostaje pod nią


def gladko(a, b, x):
    q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


def los(i, ziarno=0.0):
    q = np.sin(np.asarray(i, float) * 127.1 + ziarno * 311.7) * 43758.5453; return q - np.floor(q)


# ── Palety (liniowo): tło pola zgaszonego nocą, barwa główna, druga barwa, iskra, pastel posadzki w dzień ──
# Barwa znaczy funkcję jak w stylu: kasyna koral / fiolet, nabrzeże turkus, hotele ciepła biel. Najwyżej dwie barwy i biel na podłogę.
PALETY = dict(
    wir=dict(tlo=(.030, .012, .085), a=(.34, .10, 1.0), b=(1.0, .50, .16), iskra=(1.0, .86, .62), dzien=(.46, .40, .58)),
    wachlarz=dict(tlo=(.075, .010, .016), a=(1.0, .16, .10), b=(1.0, .56, .17), iskra=(1.0, .88, .66), dzien=(.66, .40, .34)),
    lodzik=dict(tlo=(.004, .040, .060), a=(.04, .74, .70), b=(1.0, .30, .20), iskra=(.80, 1.0, .95), dzien=(.30, .56, .56)),
    manta=dict(tlo=(.006, .034, .050), a=(.05, .70, .82), b=(.95, .92, .84), iskra=(1.0, 1.0, 1.0), dzien=(.42, .58, .60)),
    meduza=dict(tlo=(.004, .036, .052), a=(.04, .78, .74), b=(1.0, .36, .26), iskra=(.86, 1.0, .96), dzien=(.36, .60, .58)),
    perla=dict(tlo=(.050, .034, .028), a=(1.0, .70, .48), b=(.90, .52, .50), iskra=(1.0, .95, .88), dzien=(.64, .56, .52)),
    grzywacz=dict(tlo=(.004, .020, .060), a=(.05, .32, .90), b=(.92, .96, 1.0), iskra=(1.0, 1.0, 1.0), dzien=(.40, .50, .64)),
    kolo=dict(tlo=(.060, .034, .010), a=(1.0, .58, .20), b=(1.0, .86, .60), iskra=(1.0, .95, .82), dzien=(.66, .56, .40)),
    przystan=dict(tlo=(.010, .030, .044), a=(.90, .92, .88), b=(.05, .70, .78), iskra=(1.0, 1.0, 1.0), dzien=(.60, .62, .60)),
    park=dict(tlo=(.030, .020, .030), a=(1.0, .46, .14), b=(.06, .72, .74), iskra=(1.0, .92, .70), dzien=(.62, .54, .46)),
)
PORCELANA = np.array((.60, .565, .50)); MOSIADZ = np.array((.50, .34, .12)); BURSZTYN = np.array((1.0, .42, .06))

# ── Podłogi. Wymiary w układzie budynku: środek podstawy, +Y lico (woda). r0 — elipsa cokołu, r1 — obrys podłogi. ──
# uklad: 'wir' — pierścienie skręcone jak wstęga; 'wachlarz' — klin z zawiasu; 'muszla' — komory spirali; 'pas' — siatka wzdłuż pirsu;
#        'krag' — pierścienie i promienie; 'fala' — pasy równoległe do brzegu.
PODLOGI = dict(
    wir=dict(budynek='wir', uklad='wir', r0=(304, 289), r1=640, falowanie=(.085, 1), pierscienie=9, sektory=48, skret=.82, przod=400.0, przedpole=(135, 420), ramiona=3, opis='plac „Wiru”: od cokołu po plażę i w głąb zabudowy'),
    wachlarz=dict(budynek='wachlarz', uklad='wachlarz', r0=(150, 110), r1=760, kat=(-8, 188), pierscienie=14, sektory=36, srodek=(0, 70), przod=330.0, liscie=9, opis='odbicie wachlarza na ziemi: dziewięć liści światła z zawiasu ku wodzie'),
    lodzik=dict(budynek='lodzik', uklad='muszla', r0=(265, 150), r1=720, pierscienie=14, sektory=40, skret=1.9, woda=True, glebia=3.0, opis='pod lustrem laguny: komory spirali 3 m pod wodą, łodzie płyną nad światłem'),
    manta=dict(budynek='terminal_manta', uklad='pas', pol=(780, 250), dx=40.0, dy=30.0, srodek=(0, 20), r0=(560, 150), bramy=7, opis='pas odlotów: szewrony płyną do bram, numer bramy w posadzce'),
    meduza=dict(budynek='meduza', uklad='krag', r0=(128, 124), r1=470, pierscienie=9, sektory=48, ramiona=12, przod=250.0, opis='kręgi na wodzie i dwanaście ramion ku basenom'),
    perla=dict(budynek='hotel_perla', uklad='krag', r0=(215, 200), r1=350, pierscienie=4, sektory=40, ramiona=2, przod=240.0, cicha=True, opis='cichy perłowy wieniec: tylko oddech, bez reklam'),
    grzywacz=dict(budynek='grzywacz', uklad='fala', pol=(520, 230), dx=30.0, dy=24.0, srodek=(0, 60), r0=(275, 205), przod=250.0, opis='fale biegną na brzeg pod podniebienie opery'),
    siodlo=dict(budynek=None, uklad='pas', pol=(200, 300), dx=28.0, dy=28.0, srodek=(0, 0), r0=(95, 200), bramy=0, opis='stopy Koła Fortuny: światło wbiega z posadzki na obręcz'),
    przystan=dict(budynek=None, uklad='krag', r0=(90, 90), r1=420, pierscienie=8, sektory=40, ramiona=10, opis='tarcza Przystani Zero: dziesięć płatków, płatek zapala się przed promem'),
    park=dict(budynek=None, uklad='pas', pol=(1500, 140), dx=36.0, dy=28.0, srodek=(0, 0), r0=(0, 0), bramy=0, opis='bulwar parku: światło biegnie pod torem kolejki'),
)
# Miejsca w mieście (x, g, obrót °) dla podłóg bez budynku ze stylu; pozostałe bierze się z uklad.JEDYNE.
MIEJSCA_WLASNE = dict(przystan=(8002.0, -150.0, 0.0), park=(17900.0, 150.0, 0.0),
                      siodlo=[(9793.0, 648.0, 124.0), (10807.0, 2152.0, 124.0)])      # dwie stopy Koła na lądzie (bastion i korona zapory); dwie pozostałe wiszą w Zapadlisku


def _siatka_pola(P00, P01, P10, P11):
    """Pole z czterech łamanych rogów → wierzchołki (n, 2), trójkąty, (u, v) w polu."""
    n = len(P00); V = np.concatenate([P00, P01]); t = np.linspace(0, 1, n); uv = np.concatenate([np.stack([t, 0 * t], 1), np.stack([t, 0 * t + 1], 1)]); i = np.arange(n - 1); f = np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]); return V, f, uv


def pola(nazwa, maska=None):
    """Pola podłogi → dict tablic na pole: id, i (pierścień od budynku), j, ni, nj, r [m od cokołu], u (0…1 w głąb), a (0…1 wokół),
    x, y (środek), w, d (wymiary [m]), h (los), rodzaj (0 pole, 1 bulwar / brzeg) oraz siatka: V (n, 2), F (m, 3), pole_v, uv."""
    q = PODLOGI[nazwa]; rek, Vs, Fs, pv, uvs, wl = [], [], [], [], [], []; nv = 0

    def dodaj(i, j, ni, nj, r, u, a, w, d, dol, gora, rodzaj=0):
        nonlocal nv
        c = (dol.mean(0) + gora.mean(0)) / 2
        if maska is not None and not maska(c[0], c[1]): return
        V, f, uv = _siatka_pola(dol, gora, None, None); wl.append(np.concatenate([dol, gora[::-1]])); Vs.append(V); Fs.append(f + nv); pv.append(np.full(len(V), len(rek))); uvs.append(uv); nv += len(V); rek.append((len(rek), i, j, ni, nj, r, u, a, c[0], c[1], w, d, rodzaj))

    if q['uklad'] in ('wir', 'krag', 'muszla', 'wachlarz'):
        cx, cy = q.get('srodek', (0, 0)); a0, a1 = (math.radians(k) for k in q.get('kat', (0, 360))); pelny = abs(a1 - a0 - TAU) < 1e-6; N = q['pierscienie']; e0 = q['r0']; fa, fk = q.get('falowanie', (0, 1))
        def R0(a): return e0[0] * e0[1] / np.hypot(e0[1] * np.cos(a), e0[0] * np.sin(a))
        def R1(a):
            if q['uklad'] == 'muszla': return q['r1'] * (.80 + .20 * np.cos(a - 2.6))                      # obrys przesunięty jak muszla: szerzej po stronie paszczy
            if q['uklad'] == 'wachlarz': return q['r1'] * (.80 + .20 * np.abs(np.cos((a - a0) / (a1 - a0) * math.pi * q['liscie'])) ** .6)      # zęby liści
            return q['r1'] * (1 + fa * np.sin(fk * a + .6) + .03 * np.sin(5 * a))
        def P(u, a, sk=True):
            a = np.asarray(a, float); aa = a + (q.get('skret', 0) * u if sk else 0); r = R0(aa) + u * (R1(a) - R0(aa)); return np.stack([cx + r * np.cos(aa), cy + r * np.sin(aa)], -1)
        for i in range(N + 1):                                                    # ostatni pierścień to bulwar: jasny kamień z palmami
            u0, u1 = i / (N + 1), (i + 1) / (N + 1); nj = q['sektory'] * (2 if i >= N // 2 and q['uklad'] != 'wachlarz' else 1)
            for j in range(nj):
                b0, b1 = a0 + (a1 - a0) * j / nj, a0 + (a1 - a0) * (j + 1) / nj; t = np.linspace(b0, b1, max(2, int(math.degrees(b1 - b0) / 2.5) + 1)); dol, gora = P(u0, t), P(u1, t); am = (b0 + b1) / 2
                w = float(np.linalg.norm(P((u0 + u1) / 2, b1) - P((u0 + u1) / 2, b0))); d = float(np.linalg.norm(P(u1, am) - P(u0, am))); dodaj(i, j, N, nj, d * (i + .5), (u0 + u1) / 2, (j + .5) / nj, w, d, dol, gora, int(i == N and not q.get('woda')))
    else:
        (ax, ay), (cx, cy) = q['pol'], q.get('srodek', (0, 0)); nx, ny = int(2 * ax / q['dx']), int(2 * ay / q['dy']); e0 = q['r0']
        for i in range(ny):
            for j in range(nx):
                x0, y0 = cx - ax + j * q['dx'], cy - ay + i * q['dy']; xm, ym = x0 + q['dx'] / 2, y0 + q['dy'] / 2; brzeg = min(xm - cx + ax, cx + ax - xm, ym - cy + ay, cy + ay - ym)
                if max(abs(xm - cx) - ax, abs(ym - cy) - ay) + min(ax, ay) * .0 > 0: continue
                rr = math.hypot(max(abs(xm - cx) - (ax - 70), 0), max(abs(ym - cy) - (ay - 70), 0))
                if rr > 70: continue                                              # zaokrąglone naroża
                r = max(abs(xm) - e0[0], abs(ym) - e0[1]) if e0[0] else abs(ym - cy)
                if e0[0] and r < 0: continue                                      # pod budynkiem
                t = np.array([0., 1.]); dol = np.stack([x0 + t * q['dx'], 0 * t + y0], 1); gora = dol + (0, q['dy']); dodaj(i, j, ny, nx, max(r, 0), (i + .5) / ny, (j + .5) / nx, q['dx'], q['dy'], dol, gora, int(brzeg < min(q['dx'], q['dy']) * 1.05))
    T = np.array(rek, float); F = dict(zip('id i j ni nj r u a x y w d rodzaj'.split(), T.T)); F['h'] = los(F['id'], 3.0); F['nazwa'] = nazwa; F['V'] = np.concatenate(Vs); F['F'] = np.concatenate(Fs); F['pole_v'] = np.concatenate(pv); F['uv'] = np.concatenate(uvs); F['wielokaty'] = wl; return F


def maska_studia(nazwa, linia, plaza):
    """Wycięcie podłogi w scenie studia: przed brzegiem i plażą, poza przedpolem portalu (podjazd i fontanny zostają)."""
    q = PODLOGI[nazwa]
    def m(x, y):
        if q.get('woda'): return True
        if 'przedpole' in q and abs(x) < q['przedpole'][0] and 0 < y < q['przedpole'][1]: return False
        return y < float(linia(x)) - float(plaza(x)) - 10
    return m


def na_miasto(nazwa, X, Y, miejsce=None):
    """Układ budynku → (x, g) miasta. Obrót jak w wzory.stawiaj: 0° licem do kanału, dodatni od kierunku lotu ku planecie."""
    if miejsce is None:
        import uklad as U
        b = dict(terminal_manta='manta', hotel_perla='perla').get(PODLOGI[nazwa]['budynek'], PODLOGI[nazwa]['budynek']); miejsce = next((x, g, k) for n, x, g, k, s in U.JEDYNE if n == b) if b else MIEJSCA_WLASNE[nazwa]
    x0, g0, k = miejsce; k = math.radians(k); X, Y = np.asarray(X, float), np.asarray(Y, float); return x0 + X * math.cos(k) + Y * math.sin(k), g0 + X * math.sin(k) - Y * math.cos(k)


# ═══ Wzory: barwa pola = f(numer pola, czas). Wszystko z pól F i kilku liczb zdarzenia, do policzenia w jednym materiale. ═══
TRYBY = ('oddech', 'fala', 'zapowiedz', 'kolejka', 'alarm', 'reklama')


def _iskry(F, t, gestosc=.07):
    """Pojedyncze pola błyskają jak cekiny: każde ma własną fazę i tempo."""
    return (F['h'] > 1 - gestosc) * np.maximum(np.sin(t * (1.1 + 2.3 * los(F['id'], 7.0)) + TAU * los(F['id'], 9.0)), 0) ** 6


def _ramiona(F, q): return F['a'] * q.get('ramiona', q.get('liscie', 1))


def wzor(F, t, tryb='oddech', zdarzenie=None):
    """→ (n, 3) światło pól, liniowo, 0 … MOC_SZCZYTU. `zdarzenie`: kolejka — (m, 2) miejsca pociągu z ostatnich sekund w układzie podłogi;
    zapowiedz — numer wygranego sektora; reklama — tablica (wiersze, kolumny) 0/1 z `napis()`."""
    q = PODLOGI[F['nazwa']]; p = {k: np.array(v) for k, v in PALETY[q.get('paleta', F['nazwa'] if F['nazwa'] in PALETY else 'kolo')].items()}; n = len(F['id']); r, u, a = F['r'], F['u'], F['a']; ram = _ramiona(F, q)
    bulwar = F['rodzaj'] == 1; ost = lambda v: v[:, None]
    # spoczynek: wolna fala od budynku, trzy ramiona skręcone jak wstęga; świeci jedna trzecia pól
    faza = r / (POLE * 7) - t / (TAKT * 5) + ram; v = .5 + .5 * np.sin(TAU * faza); spok = gladko(.62, .95, v) * (.55 + .45 * ((F['i'] + F['j']) % 2)); bt = t / TAKT; nr = np.floor(bt); fr = bt - nr      # szachownica: co drugie pole ciemniejsze
    disco = (los(F['id'] + nr * 17.3, 5.0) > .88) * (1 - gladko(.75, 1, fr)) + (los(F['id'] + (nr + 1) * 17.3, 5.0) > .88) * gladko(.75, 1, fr)      # co takt inne pojedyncze pola biorą drugą barwę
    k = p['tlo'] + ost(spok) * (p['a'] * .55 - p['tlo']) + ost(disco * (1 - spok)) * p['b'] * .60 + ost(_iskry(F, t)) * p['iskra'] * 1.5
    if q.get('cicha'): tryb = 'oddech'                                          # podłogi hoteli nie grają widowisk
    if tryb == 'fala':                                                          # takt miasta: pierścień światła wybiega z cokołu co TAKT, co drugi w drugiej barwie
        T = t / TAKT; nr = np.floor(T - u * 1.5); f = (T - u * 1.5) % 1.0; czolo = np.exp(-(f / .20) ** 2) + .35 * np.exp(-((f - .5) / .10) ** 2); bar = np.where(ost(nr % 2 == 0), p['a'], p['b']); k = p['tlo'] * 1.5 + ost(czolo * (.6 + .4 * ((F['i'] + F['j']) % 2))) * bar * MOC_SZCZYTU * .5 + ost(_iskry(F, t, .04)) * p['iskra']
    elif tryb == 'zapowiedz':                                                   # ruletka: kieszenie na przemian, kula zwalnia i staje na sektorze; potem rozbłysk
        ks = q.get('kieszenie', 24); kiesz = np.floor(a * ks); wygrana = 0 if zdarzenie is None else int(zdarzenie); tt = np.clip(t / 10.0, 0, 1); kat = (wygrana + .5) / ks + 3.0 * (1 - tt) ** 2.2      # trzy obroty, hamuje
        da = np.abs((a - kat + .5) % 1.0 - .5); pas = (u > .30) & (u < .62); kula = np.exp(-(da * ks / .8) ** 2) * pas; tor = pas * (.5 + .5 * (kiesz % 2)); k = p['tlo'] + ost(tor * .55) * np.where(ost(kiesz % 2 == 0), p['a'], p['tlo'] * 6) + ost((u > .62) * gladko(.0, 1.0, np.sin(TAU * (a * ks / 2 + t / TAKT)) * .5 + .5) * .30) * p['b']
        k = k + ost(kula) * p['iskra'] * MOC_SZCZYTU
        if t >= 10.0: w = np.exp(-(t - 10.0) / 1.6); wyg = (kiesz == wygrana); k = k + ost(wyg * 1.5) * p['b'] + ost(w * np.exp(-((u - (t - 10.0) / 1.2) / .13) ** 2)) * p['b'] * 1.3      # wygrany sektor świeci równo, od cokołu wybiega jeden wąski pierścień
    elif tryb == 'kolejka':                                                     # kometa pod pociągiem: jasna głowa, ogon gaśnie przez 4 s
        Z = np.asarray(zdarzenie, float).reshape(-1, 2); wiek = np.linspace(1, 0, len(Z)) if len(Z) > 1 else np.ones(1); d2 = (F['x'][:, None] - Z[None, :, 0]) ** 2 + (F['y'][:, None] - Z[None, :, 1]) ** 2; s = (np.exp(-d2 / 62.0 ** 2) * (wiek[None] ** 1.7)).max(1); glowa = np.exp(-d2[:, -1] / 48.0 ** 2)
        k = k * .45 + ost(s) * p['b'] * 1.7 + ost(glowa) * p['iskra'] * MOC_SZCZYTU
    elif tryb == 'alarm':                                                       # spokojny bursztyn, strzałki od budynku do wyjść; nic nie miga szybciej niż raz na takt
        f = (r / (POLE * 4) - t / TAKT) % 1.0; strz = gladko(.0, .12, f) * (1 - gladko(.30, .42, f)); k = BURSZTYN * .10 + ost(strz) * BURSZTYN * 1.6
    elif tryb == 'reklama' and zdarzenie is not None:                           # pola jako piksele napisu (podłogi w siatce); tło gaśnie, żeby litery były czytelne
        M = np.asarray(zdarzenie); wi, ko = M.shape; kol = np.floor(F['j'] - (F['nj'] - ko) / 2 - ((t / .5) % (ko + F['nj'].max()) - F['nj'].max() if ko > F['nj'].max() else 0)).astype(int); wie = (F['i'] - (F['ni'] - wi) // 2).astype(int); ok = (kol >= 0) & (kol < ko) & (wie >= 0) & (wie < wi); lit = np.zeros(n); lit[ok] = M[wi - 1 - wie[ok], kol[ok]]
        k = p['tlo'] * 1.2 + ost(lit) * p['b'] * 2.0
    obw = BURSZTYN[None] * .5 + 0 * k if tryb == 'alarm' else ost(.10 + .05 * np.sin(TAU * (a * 40 - t / TAKT))) * p['b']; k = np.where(ost(bulwar), obw, k)      # bulwar: tylko słaba ciepła obwódka
    return np.clip(k, 0, MOC_SZCZYTU)


def posadzka(F):
    """Dzień: porcelana i barwione szkło. Pola układają ten sam rysunek co światło w spoczynku, tylko w pastelach."""
    q = PODLOGI[F['nazwa']]; p = np.array(PALETY[F['nazwa'] if F['nazwa'] in PALETY else 'kolo']['dzien']); v = .5 + .5 * np.sin(TAU * (F['r'] / (POLE * 7) + _ramiona(F, q))); k = PORCELANA + gladko(.45, .9, v)[:, None] * (p - PORCELANA) * 1.15
    k = k * (.86 + .10 * F['h'] + .10 * ((F['i'] + F['j']) % 2))[:, None]; k[F['rodzaj'] == 1] = PORCELANA * 1.08; return k


def udzial(F, t, tryb='oddech', zdarzenie=None):
    """Jaka część pól świeci jaśniej niż 0,5 (kontrola zasady „nie zalewa kadru”)."""
    k = wzor(F, t, tryb, zdarzenie); return float((k.max(1) > .5).mean())


# Litery 5 × 7 do napisów w polach (wielkie, bez ogonków: napis z pól ma 7 wierszy).
_Z = {'A': '01110 10001 10001 11111 10001 10001 10001', 'B': '11110 10001 11110 10001 10001 10001 11110', 'C': '01111 10000 10000 10000 10000 10000 01111', 'D': '11110 10001 10001 10001 10001 10001 11110', 'E': '11111 10000 11110 10000 10000 10000 11111',
      'G': '01111 10000 10000 10111 10001 10001 01111', 'I': '111 010 010 010 010 010 111', 'J': '00111 00001 00001 00001 10001 10001 01110', 'K': '10001 10010 11100 10010 10001 10001 10001', 'L': '10000 10000 10000 10000 10000 10000 11111',
      'M': '10001 11011 10101 10001 10001 10001 10001', 'N': '10001 11001 10101 10011 10001 10001 10001', 'O': '01110 10001 10001 10001 10001 10001 01110', 'P': '11110 10001 10001 11110 10000 10000 10000', 'R': '11110 10001 10001 11110 10010 10001 10001',
      'S': '01111 10000 01110 00001 00001 00001 11110', 'T': '11111 00100 00100 00100 00100 00100 00100', 'U': '10001 10001 10001 10001 10001 10001 01110', 'W': '10001 10001 10001 10001 10101 11011 10001', 'Y': '10001 01010 00100 00100 00100 00100 00100',
      'Z': '11111 00001 00010 00100 01000 10000 11111', ' ': '000 000 000 000 000 000 000', '1': '010 110 010 010 010 010 111', '2': '01110 10001 00001 00110 01000 10000 11111', '3': '11110 00001 01110 00001 00001 00001 11110',
      '4': '10010 10010 10010 11111 00010 00010 00010', '5': '11111 10000 11110 00001 00001 00001 11110', '6': '01110 10000 11110 10001 10001 10001 01110', '7': '11111 00001 00010 00100 00100 00100 00100', '·': '0 0 0 1 0 0 0', '>': '100 010 001 001 001 010 100'}


def napis(tekst, wierszy=7):
    """Napis → tablica (7, k) 0/1; `wierszy` > 7 rozciąga litery w głąb (napis anamorficzny: z kanału, pod kątem ok. 25°, wygląda na prosty)."""
    kol = []
    for z in tekst.upper():
        g = [list(map(int, w)) for w in _Z.get(z, _Z[' ']).split()]; kol += list(map(list, zip(*g))) + [[0] * 7]
    M = np.array(kol[:-1]).T; return M[np.clip((np.arange(wierszy) * 7 / wierszy).astype(int), 0, 6)]


if __name__ == '__main__':
    for n in PODLOGI:
        F = pola(n); pw = F['w'] * F['d']; print(f'{n:9s} pól {len(F["id"]):5d}  powierzchnia {pw.sum() / 1e4:6.1f} ha  pole śr. {F["w"].mean():4.0f} × {F["d"].mean():4.0f} m  świeci: oddech {udzial(F, 3.0):.0%}, fala {udzial(F, 3.0, "fala"):.0%}, zapowiedź {udzial(F, 6.0, "zapowiedz", 5):.0%}, alarm {udzial(F, 3.0, "alarm"):.0%}')
