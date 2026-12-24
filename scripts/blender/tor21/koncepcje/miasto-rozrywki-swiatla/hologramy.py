# WIDOWISKO PALMA NOVA · hologramy z reklamami atrakcji. Czysty numpy, bez bpy.
# Słowa użytkownika (2026-12-23): „bez filmu - jeszcze hologramy z reklamami atrakcji”.
# Sposób jak w propagandzie gry (src/3d/propaganda: bryła światła, snop z projektora, obręcz z napisem), treść cywilna. Różnica: nie ma
# masztu ani projektora. Snop wychodzi z samej budowli: z oczka „Wiru”, z czaszy „Meduzy”, ze statecznika „Manty”, z osi Koła, ze stacji.
#   HOLOGRAMY          lista: skąd wychodzi, wymiary, barwa, hasło, ruch
#   bryla(id, t)       → dict(linie=[(P (n, 3), promień [m], barwa, moc)], tarcze=[(P (n, 3) wachlarz, barwa, moc)], napis=…, snop=…)
#                      w układzie budynku (+Y lico, z nad bulwarem) albo miasta (x, g, h), gdy `miasto` w opisie
import math
import numpy as np

TAU = 2 * math.pi
FIOLET, CIEPLA, TURKUS, KORAL, BIEL, ZLOTO, MAGENTA = (np.array(k) for k in ((.42, .16, 1.0), (1.0, .58, .23), (.06, .85, .80), (1.0, .26, .16), (1.0, .95, .86), (1.0, .70, .28), (1.0, .10, .55)))
Z = np.array((0, 0, 1.0))

HOLOGRAMY = dict(
    zeton=dict(budynek='wir', nazwa='Żeton', zrodlo='oczko „Wiru”: górny pierścień wstęgi, h 910', wymiary='żeton Ø 440 × 52 m, środek 330 m nad pierścieniem; całość 560 m nad oczkiem', barwa='fiolet i ciepłe złoto',
               haslo='WIR · KRĘCI SIĘ DO RANA', ruch='żeton obraca się raz na 20 s i kołysze jak moneta przed upadkiem; kulka ruletki biegnie po rancie w drugą stronę', pokazuje='pałac gier i arenę'),
    meduza=dict(budynek='meduza', nazwa='Meduza', zrodlo='szczyt szklanej czaszy aquaparku, h 345', wymiary='dzwon Ø 360 × 165 m, ramiona 310 m; całość 500 m nad czaszą', barwa='turkus, końce ramion koralowe',
                haslo='MEDUZA · ZMOKNIJ Z KLASĄ', ruch='dzwon kurczy się i rozpręża co 5 s, ramiona falują z opóźnieniem; przy alarmie zwija się do czaszy', pokazuje='aquapark'),
    rejs=dict(budynek='terminal_manta', nazwa='Rejs', zrodlo='statecznik „Manty” (wieża portu), szczyt h 625', wymiary='liniowiec 520 m z samych linii, łuk wznoszenia 420 m', barwa='turkus i biel',
              haslo='REJSY · DALEJ NIŻ WIDAĆ', ruch='co 16 s liniowiec ze światła odrywa się od statecznika, wznosi łukiem ku planecie i rozpływa; obręcz pokazuje numer bramy najbliższego odlotu', pokazuje='rejsy i przewóz pasażerów'),
    fortuna=dict(budynek=None, miasto=True, nazwa='Fortuna', zrodlo='pusta oś Koła Fortuny (obręcz bez piasty), h 480', wymiary='tarcza ruletki Ø 1240 m w płaszczyźnie Koła', barwa='złoto i biel',
                 haslo='KOŁO FORTUNY · JEDEN OBRÓT, CAŁE MIASTO', ruch='szprychy ze światła kręcą się przeciwnie do gondol, kula obiega tarczę; gdy okręt zbliża się do otworu, tarcza rozsuwa się i gaśnie w 3 s', pokazuje='Koło Fortuny'),
    kolejka=dict(budynek=None, nazwa='Pętla', zrodlo='dach stacji wielkiej kolejki (miejsce poda zespół atrakcji)', wymiary='pętla Ø 360 m i ósemka toru, skład sześciu wagonów; całość 460 m', barwa='pomarańcz i biel',
                 haslo='WIELKA KOLEJKA · TRZYMAJ KAPELUSZ', ruch='skład ze światła robi pętlę w 6 s; rusza w chwili, gdy prawdziwy pociąg opuszcza stację, więc hologram zapowiada przejazd', pokazuje='wielką kolejkę'),
    karty=dict(budynek='wachlarz', nazwa='Rozdanie', zrodlo='zawias „Wachlarza”, nad salą główną, h 110', wymiary='pięć kart po 90 × 130 m, wachlarz 420 m', barwa='koral i złoto',
               haslo='WACHLARZ · ROZDAJEMY WIECZÓR', ruch='karty rozkładają się jak liście budynku, odwracają i składają; raz na minutę', pokazuje='kasyno „Wachlarz”'),
    roza=dict(budynek=None, nazwa='Róża wiatrów', zrodlo='zwornik kopuły Przystani Zero, h 330', wymiary='róża Ø 500 m, pięć łuków tras do 900 m', barwa='biel i turkus',
              haslo='PRZYSTAŃ ZERO · STĄD WSZĘDZIE', ruch='po łukach tras biegną punkty: tyle, ile promów jest w drodze', pokazuje='promy'),
    karuzela=dict(budynek=None, nazwa='Karuzela', zrodlo='pawilon wejściowy parku rozrywki', wymiary='stożek Ø 300 × 260 m', barwa='pomarańcz i turkus',
                  haslo='PARK · BILET W JEDNĄ STRONĘ: DO GÓRY', ruch='gondole karuzeli wznoszą się po spirali i wracają', pokazuje='park rozrywki'),
    dno=dict(budynek=None, nazwa='Zejście', zrodlo='wrak „Fortuna” na dnie Zapadliska, h −2150', wymiary='spirala strzałek Ø 260 × 210 m, cała poniżej h −1900, czyli pod szybem okrętów', barwa='magenta (tylko poniżej −1100)',
             haslo='DRUGIE DNO · NIE PYTAJ, ZEJDŹ', ruch='strzałki schodzą w dół; z kanału widać tylko łunę', pokazuje='półświatek'),
)


def okrag(c, r, u, v, n=48, a0=0.0, a1=TAU):
    a = np.linspace(a0, a1, n + 1)[:, None]; return np.asarray(c, float) + r * (np.cos(a) * u + np.sin(a) * v)


def _osie(os_):
    os_ = np.asarray(os_, float); os_ = os_ / np.linalg.norm(os_); u = np.cross(os_, (0, 1.0, 0) if abs(os_[1]) < .9 else (1.0, 0, 0)); u /= np.linalg.norm(u); return os_, u, np.cross(os_, u)


def _obrot(u, v, k): return math.cos(k) * u + math.sin(k) * v, -math.sin(k) * u + math.cos(k) * v


def _zeton(t, z0=910.0):
    k = t * TAU / 20; p = .30 + .10 * math.sin(t * .7); os_, u, v = _osie((math.sin(p) * math.cos(k * .5), math.sin(p) * math.sin(k * .5), math.cos(p))); u, v = _obrot(u, v, k); c = np.array((0, 0, z0 + 330.0)); L, T = [], []; RZ = 220.0
    for s in (-26, 26):
        cs = c + os_ * s; L += [(okrag(cs, RZ, u, v), 3.4, FIOLET, 3.4), (okrag(cs, RZ * .72, u, v), 2.0, CIEPLA, 2.4)]; T.append((np.concatenate([cs[None], okrag(cs, RZ, u, v, 32)]), FIOLET, .16))
        a = np.linspace(0, 2.2 * TAU, 70)[:, None]; L.append((cs + (8 + 13.5 * a) * (np.cos(a) * u + np.sin(a) * v) * .80, 2.4, CIEPLA, 2.8))      # znak „Wiru”: spirala
    for i in range(12):                                                         # karby na rancie
        a = i * TAU / 12; d = math.cos(a) * u + math.sin(a) * v; e = -math.sin(a) * u + math.cos(a) * v; q = c + d * RZ
        L.append((np.array([q - os_ * 26 - e * 20, q + os_ * 26 - e * 20, q + os_ * 26 + e * 20, q - os_ * 26 + e * 20, q - os_ * 26 - e * 20]), 1.8, BIEL if i % 2 else FIOLET, 2.4))
    a = -t * 1.7; q = c + (math.cos(a) * u + math.sin(a) * v) * RZ * .86; L.append((okrag(q, 12, u, v, 10), 5.5, BIEL, 6.0))      # kulka
    return dict(linie=L, tarcze=T, napis=(HOLOGRAMY['zeton']['haslo'] + ' · ', np.array((0, 0, z0 + 22.0)), 205.0, 40.0, FIOLET * .7 + BIEL * .5, t * .045), snop=((0, 0, z0), 150.0, c, RZ, FIOLET))


def _meduza(t, z0=345.0):
    f = .5 + .5 * math.sin(t * TAU / 5); R, H = 180 * (.86 + .22 * f), 165 * (1.10 - .22 * f); c = np.array((0, 0, z0 + 330.0 + 14 * f)); L, T = [], []
    for i in range(12):
        a = i * TAU / 12; d = np.array((math.cos(a), math.sin(a), 0)); b = np.linspace(0, math.pi / 2, 14)[:, None]; L.append((c + R * np.sin(b) * d + H * np.cos(b) * Z, 2.2, TURKUS, 2.8))
    for b, m in ((math.pi / 2, 3.2), (1.05, 1.6), (.55, 1.2)): L.append((okrag(c + H * math.cos(b) * Z, R * math.sin(b), np.array((1., 0, 0)), np.array((0, 1., 0))), 2.4 if b > 1.5 else 1.3, TURKUS, m))
    T.append((np.concatenate([(c + H * Z)[None], okrag(c, R, np.array((1., 0, 0)), np.array((0, 1., 0)), 32)]), TURKUS, .14))
    s = np.linspace(0, 1, 30)[:, None]
    for i in range(8):                                                          # ramiona: fala biegnie w dół z opóźnieniem
        a = i * TAU / 8 + .2; d = np.array((math.cos(a), math.sin(a), 0)); e = np.array((-math.sin(a), math.cos(a), 0)); r = R * (.72 - .30 * s) + 16 * np.sin(s * 7 - t * 1.9 + i); P = c + d * r + e * 12 * np.sin(s * 5 - t * 1.4 + i * 2) - Z * (310 * s)
        L.append((P[:22], 2.2, TURKUS, 2.2)); L.append((P[21:], 2.6, KORAL, 2.8))
    return dict(linie=L, tarcze=T, napis=(HOLOGRAMY['meduza']['haslo'] + ' · ', np.array((0, 0, z0 - 6.0)), 150.0, 26.0, TURKUS * .8 + BIEL * .4, -t * .05), snop=((0, 0, z0 - 20), 60.0, c - Z * 60, R * .9, TURKUS))


def _statek(c, przod, gora, dl, barwa):
    """Liniowiec z samych linii: dwa obrysy burt, pokład, nadbudówka, cztery wręgi."""
    przod = przod / np.linalg.norm(przod); bok = np.cross(gora, przod); bok /= np.linalg.norm(bok); gora = np.cross(przod, bok); L = []
    prof = np.array([(-.50, .00), (-.46, .10), (.30, .10), (.50, .03), (.42, -.04), (-.44, -.06), (-.50, .00)]) * dl; nad = np.array([(-.30, .10), (-.26, .17), (.12, .17), (.18, .10)]) * dl
    for s in (-1, 1):
        L.append((c + prof[:, :1] * przod + prof[:, 1:] * gora + bok * s * dl * .075 * (1 - np.abs(prof[:, :1] / dl) * 1.3), 1.8, barwa, 2.6)); L.append((c + nad[:, :1] * przod + nad[:, 1:] * gora + bok * s * dl * .045, 1.3, BIEL, 2.0))
    for x in (-.36, -.12, .12, .32): w = dl * .075 * (1 - abs(x) * 1.3); L.append((np.array([c + przod * x * dl + bok * s * w + gora * h for s, h in ((-1, .10 * dl), (1, .10 * dl), (.6, -.05 * dl), (-.6, -.05 * dl), (-1, .10 * dl))]), 1.1, barwa, 1.5))
    for s in (-1, 1): L.append((np.array([c - przod * .50 * dl + bok * s * dl * .03, c - przod * (.50 + .22) * dl + bok * s * dl * .03]), 2.2, BIEL, 3.2))      # ślad dysz
    return L


def _rejs(t, z0=625.0, x0=0.0, y0=0.0):
    """Liniowiec wznosi się w głąb lądu (−Y budynku), więc z kanału widać go bokiem."""
    f = (t % 16) / 16; s = f * f * (3 - 2 * f); a = s * 1.15; e = np.array((.10, -1.0, 0)); e /= np.linalg.norm(e); b0 = np.array((x0, y0, z0 + 150.0)); tor = lambda k: b0 + e * (-140 + 560 * np.sin(k)) + Z * (440 * (1 - np.cos(k)) * .9); moc = min(1, f * 6) * min(1, (1 - f) * 3.5)
    L = [(P, r * 1.3, b, m * moc) for P, r, b, m in _statek(tor(a), e * math.cos(a) + Z * math.sin(a) * .9, Z, 520.0, TURKUS)]; k = np.linspace(0, a, 30)[:, None]; L.append((b0 + e * (-140 + 560 * np.sin(k)) + Z * (440 * (1 - np.cos(k)) * .9), 1.2, BIEL, .9 * moc))
    return dict(linie=L, tarcze=[], napis=(HOLOGRAMY['rejs']['haslo'] + ' · BRAMA 3 · ', np.array((x0, y0, z0 + 14.0)), 96.0, 24.0, TURKUS * .7 + BIEL * .5, t * .06), snop=((x0, y0, z0), 30.0, b0 + e * 60, 120.0, TURKUS))


def _fortuna(t, okret=1e9):
    """Układ MIASTA (x, g, h). `okret` — odległość okrętu od płaszczyzny Koła [m]: poniżej 1500 m tarcza rozsuwa się i gaśnie."""
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parents[1] / 'miasto-rozrywki')); import uklad as U
    q = U.KOLO; c = np.array((*q['s'], q['h'])); u = np.array((*U.V, 0.0)); v = Z.copy(); u, v = _obrot(u, v, -t * TAU / 90); otw = float(np.clip((okret - 400) / 1100, 0, 1)); L = []; T = []
    for r, g, m, b in ((620, 6.0, 3.4, ZLOTO), (470, 4.0, 2.4, BIEL), (170 + 300 * (1 - otw), 2.2, 2.2, ZLOTO)): L.append((okrag(c, r, u, v, 96), g, b, m * (.25 + .75 * otw)))
    for i in range(24):
        a = i * TAU / 24; d = math.cos(a) * u + math.sin(a) * v; L.append((np.array([c + d * (170 + 300 * (1 - otw)), c + d * 470]), 1.8, ZLOTO if i % 2 else BIEL, 1.8 * otw)); L.append((np.array([c + d * 470, c + d * 620]), 2.6, BIEL if i % 2 else ZLOTO, 2.4 * (.25 + .75 * otw)))
        if i % 2 == 0: kk = np.linspace(a, a + TAU / 24, 5); wek = lambda r: c + r * (np.cos(kk)[:, None] * u + np.sin(kk)[:, None] * v); T.append((np.concatenate([wek(470)[:1], wek(620), wek(470)[::-1][:-1]]), ZLOTO, .22 * (.3 + .7 * otw)))
    a = t * 1.1; L.append((okrag(c + (math.cos(a) * u + math.sin(a) * v) * 545, 26, u, v, 12), 7.0, BIEL, 6.0 * otw)); return dict(linie=L, tarcze=T, napis=None, snop=None, obrecz=(HOLOGRAMY['fortuna']['haslo'] + ' · ', c, np.array((*U.V, 0.0)), q['r'] - 58, 116.0, ZLOTO * .8 + BIEL * .4))


def _kolejka(t, z0=60.0):
    R = 180.0; c = np.array((0, 0, z0 + 40 + R)); u = np.array((1., 0, 0)); L = []
    def tor(s):                                                                 # s 0…1: wjazd, pętla, ósemka, powrót
        s = np.asarray(s, float) % 1.0; a = s * TAU; x = 300 * np.sin(a); y = 150 * np.sin(2 * a); z = z0 + 60 + 90 * (1 - np.cos(a)) * .5 + 0 * a; p = (s > .30) & (s < .70); b = (s - .30) / .40 * TAU
        x = np.where(p, -R * np.sin(b) * .0 + 300 * math.sin(.30 * TAU) - (s - .30) / .40 * 2 * 300 * math.sin(.30 * TAU) + R * np.sin(b) * .55, x); z = np.where(p, z0 + 60 + 90 * .65 + R * (1 - np.cos(b)), z); return np.stack([x, y, z], -1)
    s = np.linspace(0, 1, 220); P = tor(s); L.append((np.concatenate([P, P[:1]]), 1.5, CIEPLA, 1.6))
    for d in (-9, 9): L.append((np.concatenate([P, P[:1]]) + (0, d, 0), .8, CIEPLA, 1.0))
    s0 = t / 6.0
    for i in range(6): a, b = tor(s0 - i * .022), tor(s0 - i * .022 - .014); L.append((np.stack([a, b]), 6.5, BIEL if i == 0 else CIEPLA, 5.0 if i == 0 else 3.6))
    k = np.linspace(.03, .30, 40); L.append((tor(s0 - .14 - k), 1.6, BIEL, 1.2))      # smuga za składem
    return dict(linie=L, tarcze=[], napis=(HOLOGRAMY['kolejka']['haslo'] + ' · ', np.array((0, 0, z0 + 8.0)), 170.0, 26.0, CIEPLA * .8 + BIEL * .4, t * .05), snop=((0, 0, z0), 120.0, c - Z * 120, 240.0, CIEPLA))


def _karty(t, z0=110.0):
    f = .5 - .5 * math.cos(t * TAU / 12); L = []; c0 = np.array((0, 120.0, z0 + 40))
    for i in range(5):
        a = (i - 2) * .36 * f; g = np.array((math.sin(a), 0, math.cos(a))); b = np.array((math.cos(a), 0, -math.sin(a))); o = c0 + g * 210 + np.array((0, (i - 2) * 6.0, 0)); r = [o + b * x + g * y for x, y in ((-45, -65), (45, -65), (45, 65), (-45, 65), (-45, -65))]; L.append((np.array(r), 2.0, KORAL if i % 2 == 0 else ZLOTO, 2.8)); L.append((np.array([o + b * x + g * y for x, y in ((0, -26), (17, 0), (0, 26), (-17, 0), (0, -26))]), 1.4, ZLOTO if i % 2 == 0 else KORAL, 2.2))
    return dict(linie=L, tarcze=[], napis=(HOLOGRAMY['karty']['haslo'] + ' · ', np.array((0, 120.0, z0 + 10)), 120.0, 24.0, KORAL * .8 + BIEL * .4, t * .05), snop=((0, 120.0, z0), 40.0, c0 + Z * 150, 150.0, KORAL))


def _prosty(id_, barwy, z0, R, H):
    def f(t):
        L = []; n = dict(roza=16, karuzela=10, dno=9)[id_]
        for i in range(n):
            a = i * TAU / n + t * .2
            if id_ == 'roza': d = np.array((math.cos(a), math.sin(a), 0)); L.append((np.array([(0, 0, z0 + 90), d * (R if i % 4 == 0 else R * .55) + (0, 0, z0 + 90)]), 1.8, barwy[i % 2], 2.4))
            elif id_ == 'karuzela': k = np.linspace(0, 1, 20)[:, None]; L.append((np.concatenate([R * (1 - .6 * k) * np.cos(a + k * 2), R * (1 - .6 * k) * np.sin(a + k * 2), z0 + H * k], 1), 1.6, barwy[i % 2], 2.2))
            else: h = z0 + H * (1 - ((i / n + t / 9) % 1)); d = np.array((math.cos(a * 3), math.sin(a * 3), 0)); e = np.array((-d[1], d[0], 0)); L.append((np.array([d * R + e * 30 + (0, 0, h + 24), d * R + (0, 0, h), d * R - e * 30 + (0, 0, h + 24)]), 2.4, barwy[0], 2.6))
        return dict(linie=L, tarcze=[], napis=(HOLOGRAMY[id_]['haslo'] + ' · ', np.array((0, 0, z0 + 10.0)), R * .6, 22.0, barwy[0] * .7 + BIEL * .4, t * .05), snop=None)
    return f


_F = dict(zeton=_zeton, meduza=_meduza, rejs=_rejs, fortuna=_fortuna, kolejka=_kolejka, karty=_karty, roza=_prosty('roza', (BIEL, TURKUS), 330.0, 250.0, 0), karuzela=_prosty('karuzela', (CIEPLA, TURKUS), 40.0, 150.0, 260.0), dno=_prosty('dno', (MAGENTA,), 0.0, 130.0, 210.0))
def bryla(id_, t, **k): return _F[id_](t, **k)


# Miejsca w mieście (x, g, h podstawy układu bryły, obrót °): budynki z uklad.JEDYNE, reszta własna.
MIEJSCA = dict(kolejka=(21900.0, 170.0, 22.0, 0.0), roza=(8002.0, -150.0, 0.0, 0.0), karuzela=(17600.0, 200.0, 22.0, 0.0), dno=(10900.0, 900.0, -2150.0, 0.0))


def w_miescie(id_, P):
    """Punkty bryły (n, 3) → (x, g, h) miasta."""
    q = HOLOGRAMY[id_]; P = np.asarray(P, float)
    if q.get('miasto'): return P
    if q['budynek']:
        import podlogi, uklad as U
        b = dict(terminal_manta='manta').get(q['budynek'], q['budynek']); x0, g0, k = next((x, g, k) for n, x, g, k, s in U.JEDYNE if n == b); h0 = U.H_BULWARU
    else: x0, g0, h0, k = MIEJSCA[id_]
    k = math.radians(k); return np.stack([x0 + P[..., 0] * math.cos(k) + P[..., 1] * math.sin(k), g0 + P[..., 0] * math.sin(k) - P[..., 1] * math.cos(k), h0 + P[..., 2]], -1)


def znaki_napisu(tekst, wys, R, obrot=0.0, px=3.0):
    """Napis na obręczy → (kąt [rad], wysokość [m]) zapalonych punktów; powtarzany, ile razy mieści się w obwodzie. Krój ten sam co w podglądach."""
    import zlib
    from pathlib import Path
    plik = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/swiatla/napisy' / f'{zlib.crc32(tekst.encode()):08x}.npy'      # Blender nie ma PIL: mapy liter zapisuje `python hologramy.py`
    if plik.exists(): a = np.load(plik)
    else:
        from PIL import Image, ImageDraw, ImageFont
        f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 48); w = int(f.getlength(tekst)) + 2; im = Image.new('L', (w, 64), 0); ImageDraw.Draw(im).text((0, 4), tekst, 255, f); a = np.asarray(im) > 120; plik.parent.mkdir(parents=True, exist_ok=True); np.save(plik, a)
    w = a.shape[1]; y, x = np.nonzero(a[::2, ::2]); dl = w / 64 * wys; razy = max(1, int(TAU * R / dl)); u = x * 2 / w * dl; v = (1 - y * 2 / 64) * wys
    return np.concatenate([(u + i * TAU * R / razy) / R + obrot for i in range(razy)]), np.tile(v, razy)


if __name__ == '__main__':
    for n, q in HOLOGRAMY.items():
        b = bryla(n, 3.0)
        for k in ('napis', 'obrecz'):
            if b.get(k): znaki_napisu(b[k][0], 30.0, 200.0)
        P = np.concatenate([l[0] for l in b['linie']]); print(f'{n:9s} linii {len(b["linie"]):3d}  rozpiętość {np.ptp(P, 0).round(0)}  „{q["haslo"]}”')
