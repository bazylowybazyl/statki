# KOLEJKA „PASAT” i PARK „RAFA” · rysunki bez Blendera: trasa i park narysowane kamerą gry na gotowych kadrach przelotu, plan z góry, profil z prędkością i przeciążeniami.
#   python rysunki.py [kadry] [plan] [profil]        wynik: .tmp/miasto-rozrywki/atrakcje/kolejka-a/
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

TU = Path(__file__).resolve().parent; REPO = TU.parents[4]; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]
import kolejka as Q, park as PK                                                # noqa: E402
import trasa                                                                   # noqa: E402
WY = REPO / '.tmp/miasto-rozrywki/atrakcje/kolejka-a'; WY.mkdir(parents=True, exist_ok=True); PROBY = REPO / '.tmp/miasto-rozrywki/projekt/proby'
BIEL, ZLOTO, TURKUS, KORAL = (.97, .96, .92), (1.0, .78, .35), (.25, .92, .90), (1.0, .42, .32)
def F(n, b=False): return ImageFont.truetype('segoeuib.ttf' if b else 'segoeui.ttf', n)


def rzut(k, P, W, H):
    """Punkty (x, g, h) → (px, py, głębia) w kadrze k."""
    P = np.asarray(P, float).reshape(-1, 3); f = np.array(k['przod']); u = np.array([0, 0, 1.]); r = np.cross(f, u); r /= np.linalg.norm(r); u = np.cross(r, f); o = np.array(k['oko']); y = -2160 - P[:, 1] - P[:, 0] ** 2 / (2 * trasa.R_RINGU)
    d = np.stack([P[:, 0] - o[0], y - o[1], P[:, 2] - 419 - o[2]], 1); ogn = H / 2 / math.tan(math.radians(k['fov'] / 2)); z = d @ f; zz = np.maximum(z, 1.0); return W / 2 + ogn * (d @ r) / zz, H / 2 - ogn * (d @ u) / zz, z, ogn


def glebia(k, W=960, HH=540):
    """Bufor głębi z mapy wysokości podglądu (grunt, ściany, Koło, bryły budowli): tym zasłaniam trasę."""
    import podglad as PD
    PP, _ = PD._punkty(); px, py, z_, ogn = rzut(k, PP, W, HH); m = z_ > 300; px, py, z_ = px[m], py[m], z_[m]; n = np.clip(np.ceil(PD.KR * 1.15 * ogn / z_), 1, 14).astype(int); zb = np.full(HH * W, 1e9, np.float32)
    for s in np.unique(n):
        q = n == s; x0, y0, zz = np.floor(px[q] - s / 2 + .5).astype(int), np.floor(py[q] - s / 2 + .5).astype(int), z_[q]
        for i in range(s):
            for j in range(s): X_, Y_ = x0 + i, y0 + j; w_ = (X_ >= 0) & (X_ < W) & (Y_ >= 0) & (Y_ < HH); np.minimum.at(zb, Y_[w_] * W + X_[w_], zz[w_])
    return zb.reshape(HH, W)


def linie_sceny(t):
    """Wszystko, co rysuję: (punkty, grubość [m], barwa, świeci). Belka, linia światła, podpory, składy w chwili t, park."""
    K = Q.kolejka(); b = K['belka']; S = b['os']; L = [(S, Q.BELKA['szer'], BIEL, False), (S - b['gora'] * 6, 9, TURKUS, True)]
    for N in K['nawroty']: L += [(N, 20, BIEL, False), (N - (0, 0, 5), 7, TURKUS, True)]
    for p in Q.podpory():
        for st in p['stopy']: L.append((np.array([st, p['glowa']]), 26 if p['rodzaj'] != 'wspornik' else 20, (.90, .88, .82), False))
        for od, do in p.get('ramiona', ()): L.append((np.array([od, do]), 8, (.90, .88, .82), False))
    for s, P, T, Uu, v in Q.sklady(t):
        W, _, G_ = Q.wagony(s); L.append((W + G_ * 9, 17, KORAL if v > 1 else ZLOTO, True))
        if v > 30: o = K['obieg']; i = (int(s / Q.DS) - np.arange(60, 60 + int(v * 1.4 / Q.DS), 3)) % len(o['s']); L.append((o['os'][i] + o['gora'][i] * 9, 6, (1.0, .8, .7), True))      # smuga pędu
    return L + PK.szkic()


def kadr_gry(x, zb=None, tlo=None, t=None, W=1920, H=1080, ss=2):
    k = trasa.kamera_gry('centrum', float(x), ciasno=0.0, kadr=trasa.KADR_KANALU); t = x / 500.0 if t is None else t
    im = (tlo.convert('RGB').resize((W, H), Image.LANCZOS) if tlo is not None else Image.new('RGB', (W, H), (10, 14, 22)))
    a = Image.new('RGBA', (W * ss, H * ss), (0, 0, 0, 0)); sw = Image.new('RGB', (W * ss, H * ss)); da, ds_ = ImageDraw.Draw(a), ImageDraw.Draw(sw); odc = []
    for P, gr, c, sw_ in linie_sceny(t):
        px, py, z, ogn = rzut(k, P, W * ss, H * ss)
        for i in range(len(P) - 1):
            zs = (z[i] + z[i + 1]) / 2
            if z[i] < 200 or z[i + 1] < 200 or zs > 42000: continue
            mx, my = (px[i] + px[i + 1]) / 2, (py[i] + py[i + 1]) / 2
            if not (-200 < mx < W * ss + 200 and -200 < my < H * ss + 200): continue
            if zb is not None:
                jx, jy = int(mx / ss / W * zb.shape[1]), int(my / ss / H * zb.shape[0])
                if 0 <= jx < zb.shape[1] and 0 <= jy < zb.shape[0] and zs > zb[jy, jx] + 140: continue
            odc.append((zs, px[i], py[i], px[i + 1], py[i + 1], max(1.6 * ss * .5, gr * ogn / zs), c, sw_))
    odc.sort(key=lambda q: -q[0])
    for zs, x0, y0, x1, y1, w, c, sw_ in odc:
        mg = max(.35, 1 - zs / 60000); kol = tuple(int(255 * q * (mg if not sw_ else 1)) for q in c); da.line((x0, y0, x1, y1), kol + (255,), int(round(w))); r = w / 2
        if w > 5: da.ellipse((x1 - r, y1 - r, x1 + r, y1 + r), kol + (255,))
        if sw_: ds_.line((x0, y0, x1, y1), kol, int(round(max(w, 2 * ss))))
    a = a.resize((W, H), Image.LANCZOS); sw = sw.resize((W, H), Image.LANCZOS); im.paste(a, (0, 0), a)
    bl = np.asarray(sw.filter(ImageFilter.GaussianBlur(7)), float) * .9 + np.asarray(sw.filter(ImageFilter.GaussianBlur(2)), float) * .5; return Image.fromarray(np.clip(np.asarray(im, float) + bl, 0, 255).astype('u1'))


def kadry(xs=(0, 3, 6, 9, 12, 16, 21, 27)):
    W = []
    for x in xs:
        k = trasa.kamera_gry('centrum', x * 1000.0, ciasno=0.0, kadr=trasa.KADR_KANALU); p = PROBY / f'przelot_{x:02d}.png'; im = kadr_gry(x * 1000.0, glebia(k), Image.open(p) if p.exists() else None)
        d = ImageDraw.Draw(im); d.text((24, 18), f'x = {x} km, {x * 2} s po wyjściu z rampy · kolejka „Pasat” i park „Rafa” narysowane kamerą gry', (255, 255, 255), F(30, True), stroke_width=3, stroke_fill=(0, 0, 0)); im.save(WY / f'kadr-{x:02d}km.png'); W.append(im); print('kadr', x, flush=True)
    pl = Image.new('RGB', (1920, 540 * 4))
    for i, im in enumerate(W): pl.paste(im.resize((960, 540), Image.LANCZOS), (960 * (i % 2), 540 * (i // 2)))
    pl.save(WY / 'przelot-z-kolejka.png')


def plan():
    import podglad as PD
    x0, x1, g0, g1 = -1200.0, 27300.0, -2700.0, 9000.0; sk = 15.0; C = PD.C[(PD.g >= g0) & (PD.g < g1)][:, (PD.x >= x0) & (PD.x < x1)]; im = Image.fromarray((np.clip(C, 0, 1) ** .6 * 255).astype('u1')).resize((int((x1 - x0) / sk), int((g1 - g0) / sk)), Image.LANCZOS)
    im = Image.fromarray((np.asarray(im, float) * .62).astype('u1')); W, H = im.size; pl = Image.new('RGB', (W, H + 400), (10, 14, 22)); pl.paste(im, (0, 90)); d = ImageDraw.Draw(pl); P = lambda x, g: ((x - x0) / sk, 90 + (g - g0) / sk)
    def linia(pts, c, w): d.line([P(a, b) for a, b in pts], c, w, joint='curve')
    # park: brzeg atolu
    xx, gg = np.meshgrid(np.arange(15800, 19250, sk), np.arange(400, 1900, sk)); m = PK.brzeg(xx, gg); la = Image.fromarray(((m > 0) * 255).astype('u1')); kolor = Image.new('RGB', la.size, (214, 196, 150)); pl.paste(kolor, tuple(int(q) for q in P(15800, 400)), la)
    for n, O in PK.osie().items(): linia(O[::4, :2], dict(sztorm=(255, 255, 255), plaszczka=(120, 235, 230), harpun=(255, 120, 95), delta=(60, 200, 255))[n], 3)
    linia(PK.ALEJA, (255, 200, 90), 3)
    K = Q.kolejka(); b = K['belka']; S = b['os']; o = K['obieg']
    for N in K['nawroty']: linia(N[::3, :2], (255, 255, 255), 3)
    linia(S[::3, :2], (20, 30, 40), 9); linia(S[::3, :2], (255, 255, 255), 5); nap = np.abs(o['naped']) > .25; p = o['pocz']
    for i in np.flatnonzero(nap[p[1]:p[2]])[::2]: a_, c_ = P(*(S[i, :2] + b['bok'][i, :2] * 60)); d.ellipse((a_ - 2, c_ - 2, a_ + 2, c_ + 2), (255, 110, 90))
    for i in np.flatnonzero(nap[p[3]:p[4]])[::2]: j = len(S) - 1 - i; a_, c_ = P(*(S[j, :2] - b['bok'][j, :2] * 60)); d.ellipse((a_ - 2, c_ - 2, a_ + 2, c_ + 2), (90, 220, 255))
    for q in Q.podpory():
        for st in q['stopy']: a_, c_ = P(st[0], st[1]); d.ellipse((a_ - 4, c_ - 4, a_ + 4, c_ + 4), (255, 210, 120) if q['rodzaj'] != 'wspornik' else (255, 120, 200), (0, 0, 0))
    for s, pt, T, Uu, v in Q.sklady(0.0): Wg, _, _ = Q.wagony(s); linia(Wg[:, :2], (255, 90, 70), 7)
    def pod(x, g, t, dx=10, dy=-14, c=(255, 255, 255), f=None): a_, c_ = P(x, g); d.text((a_ + dx, c_ + dy), t, c, f or F(20, True), stroke_width=3, stroke_fill=(0, 0, 0))
    for n, i, pt in K['stacje'][:3]: a_, c_ = P(pt[0], pt[1]); d.ellipse((a_ - 9, c_ - 9, a_ + 9, c_ + 9), (255, 200, 90), (0, 0, 0)); pod(pt[0], pt[1], n.split(' (')[0], 12, 8, (255, 215, 130))
    i0, i1 = b['petla']
    for x, g, t, dx, dy in ((2900, 1050, '1  katapulta 0 → 147 m/s', -40, 26), (6100, 1090, '2  „Grzbiet” 1250 m', -60, -44), (8300, 1500, '3  nurkowanie 1890 m w Zapadlisko', -250, 30), (9909, 1975, '4  przez dolny łuk Koła, pod Mostem Złudzeń', -40, 26), (12400, 1340, '5  przed Kurtyną', 14, -30), (14150, 1230, '6  „Bastion” 620 m', -70, 22),
                            (S[(i0 + i1) // 2, 0], S[(i0 + i1) // 2, 1], '7  pętla 880 m', 30, 8), (22450, 500, '8  „Tęcza” 850 m nad wejściem do mariny', -200, -44), (25100, 1800, '9  nawrót wokół „Wachlarza”', -240, 14)): pod(x, g, t, dx, dy)
    for nr, a_ in enumerate(PK.ATRAKCJE[1:]): pod(a_['x'], a_['g'], 'abcdefghijkl'[nr], -6, -10, (255, 240, 200), F(16, True))
    for n, x, g in (('Manta', 3350, 520), ('Łodzik', 4700, 1500), ('Perła', 6100, 3350), ('Koło Fortuny', 10300, 1400), ('Wir', 13930, 380), ('Meduza', 15180, 700), ('palma', 16020, 4600), ('Marina Zero', 22200, 1500), ('Wachlarz', 25050, 1080), ('Reda Zachodnia', 1500, 2700), ('plaża kanałowa', 16300, 150), ('KANAŁ, lot →', 6000, -1900)): pod(x, g, n, -30, -10, (150, 200, 215), F(17))
    for x in range(0, 27001, 1000): a_, _ = P(x, 0); d.line((a_, 90 + H, a_, 90 + H + (10 if x % 5000 else 18)), (150, 160, 170), 1); (x % 5000 == 0) and d.text((a_ - 16, 90 + H + 22), f'{x // 1000} km', (160, 170, 180), F(18))
    d.text((24, 16), 'KOLEJKA „PASAT” i PARK „RAFA” · plan z góry', (255, 255, 255), F(40, True)); d.text((24, 62), 'Lot w prawo, kanał u góry. Biała linia: belka z dwoma torami. Kropki: napęd magnetyczny (czerwone tor wschodni, niebieskie zachodni). Żółte koła: stopy podpór, różowe: wsporniki ze ścian Zapadliska. Czerwone: składy w chwili 0.', (170, 180, 190), F(18))
    y = 90 + H + 62
    for i, w in enumerate(Q.raport()): d.text((24, y + i * 30), w, (220, 225, 230), F(21))
    li = PK.liczby()
    for i, a_ in enumerate(PK.ATRAKCJE[1:]): q = li.get(a_['id']); d.text((1090 + 440 * (i // 6), y + (i % 6) * 30), f"{'abcdefghijkl'[i]}  {a_['nazwa']} · {a_['rodzaj']}, {a_['wys']} m" + (f", {q['dlugosc'] / 1000:.1f} km, {q['v_max']} m/s" if q else ''), (220, 225, 230), F(19))
    pl.save(WY / 'plan.png'); print('plan', pl.size)


def profil():
    K = Q.kolejka(); b = K['belka']; o = K['obieg']; S = b['os']; n = len(S); p = o['pocz']; s = b['s'] / 1000; W, H = 1920, 1080; im = Image.new('RGB', (W, H), (10, 14, 22)); d = ImageDraw.Draw(im); L, R = 110, W - 40
    gr = Q.U.wysokosc(S[:, 0][None], S[:, 1][None])[0]; ve, vw = o['v'][p[1]:p[1] + n - 1], o['v'][p[3]:p[3] + n - 1][::-1]; ge, gw = o['g_pion'][p[1]:p[1] + n - 1], o['g_pion'][p[3]:p[3] + n - 1][::-1]; be, bw = o['g_bok'][p[1]:p[1] + n - 1], o['g_bok'][p[3]:p[3] + n - 1][::-1]; ne, nw = o['naped'][p[1]:p[1] + n - 1], o['naped'][p[3]:p[3] + n - 1][::-1]
    def panel(y0, y1, lo, hi, tytul, siatka, jedn=''):
        Y = lambda v: y1 - (np.asarray(v, float) - lo) / (hi - lo) * (y1 - y0); X = lambda q: L + np.asarray(q, float) / s[-1] * (R - L); d.rectangle((L, y0, R, y1), (16, 22, 32))
        for v in siatka: d.line((L, float(Y(v)), R, float(Y(v))), (44, 54, 68), 1); d.text((L - 8, float(Y(v))), f'{v:g}{jedn}', (150, 160, 170), F(16), anchor='rm')
        d.text((L + 8, y0 + 6), tytul, (255, 255, 255), F(20, True)); return X, Y
    def krzywa(X, Y, xs, ys, c, w=2): d.line(list(zip(X(xs).tolist(), Y(ys).tolist())), c, w)
    d.text((24, 14), 'KOLEJKA „PASAT” · profil belki od stacji „Manta” do „Wachlarza”: wysokość, prędkość, przeciążenia', (255, 255, 255), F(30, True)); d.text((24, 54), 'czerwone: jazda na wschód · niebieskie: jazda na zachód · pogrubienie na osi: odcinki napędu magnetycznego (start, dopęd, hamowanie)', (170, 180, 190), F(18))
    X, Y = panel(96, 430, -900, 1400, 'wysokość nad tarasem [m] · szare: grunt, woda i półki Zapadliska pod belką', (-500, 0, 500, 1000)); d.polygon(list(zip(X(s).tolist(), Y(np.clip(gr, -900, 1400)).tolist())) + [(R, 430), (L, 430)], (38, 46, 58)); krzywa(X, Y, s, S[:, 2], (255, 255, 255), 3)
    i0, i1 = b['petla']
    for x, t in ((3000, 'katapulta'), (6100, '„Grzbiet” 1250'), (9000, 'dno −640'), (10300, 'Koło'), (14150, '„Bastion” 620'), (17350, 'stacja „Park”'), (22450, '„Tęcza” 850')): j = int(np.searchsorted(S[:i0, 0], x)) if x < S[i0, 0] else i1 + int(np.searchsorted(S[i1:, 0], x)); d.text((float(X(s[j])), float(Y(S[j, 2])) - 26), t, (255, 215, 130), F(17, True), anchor='mm')
    j = (i0 + i1) // 2; d.text((float(X(s[j])), float(Y(934)) - 26), 'pętla 934', (255, 215, 130), F(17, True), anchor='mm')
    X, Y = panel(450, 660, 0, 230, 'prędkość [m/s]', (0, 50, 100, 150, 200)); krzywa(X, Y, s[:-1], ve, (255, 110, 90)); krzywa(X, Y, s[:-1], vw, (90, 200, 255))
    for q, c, yy in ((ne, (255, 110, 90), 654), (nw, (90, 200, 255), 658)):
        for i in np.flatnonzero(np.abs(q) > .25): d.point((float(X(s[i])), yy), c); d.point((float(X(s[i])), yy + 1), c)
    X, Y = panel(680, 900, -2, 6, 'przeciążenie w pionie [g] · granice −1,2 i +5', (-1, 0, 1, 2, 3, 4, 5)); [d.line((L, float(Y(v)), R, float(Y(v))), (200, 60, 60), 1) for v in Q.GRANICE['pion']]; krzywa(X, Y, s[:-1], np.where(ve > 1, ge, 1), (255, 110, 90)); krzywa(X, Y, s[:-1], np.where(vw > 1, gw, 1), (90, 200, 255))
    X, Y = panel(920, 1040, -2, 2, 'przeciążenie w bok [g] · granica ±1,5', (-1, 0, 1)); [d.line((L, float(Y(v)), R, float(Y(v))), (200, 60, 60), 1) for v in (-1.5, 1.5)]; krzywa(X, Y, s[:-1], be, (255, 110, 90)); krzywa(X, Y, s[:-1], bw, (90, 200, 255))
    for q in range(0, int(s[-1]) + 1, 2): d.text((float(X(q)), 1046), f'{q} km', (150, 160, 170), F(16), anchor='ma')
    im.save(WY / 'profil.png'); print('profil')


if __name__ == '__main__':
    co = sys.argv[1:] or ['kadry', 'plan', 'profil']
    if 'profil' in co: profil()
    if 'plan' in co: plan()
    if 'kadry' in co: kadry()
