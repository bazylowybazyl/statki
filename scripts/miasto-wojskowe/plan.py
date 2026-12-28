# PLAN MIASTA WOJSKOWEGO Z GÓRY, w skali, na prawdziwej mapie terenu (okna barw i wysokości z `scripts/ring-teren/obraz.mjs okna=…`).
#   python scripts/miasto-wojskowe/plan.py [skala px/km] → .tmp/miasto-wojskowe/1-plan.png
# Układ kartki jak na rysunku przyjętym przez użytkownika: w górę górna krawędź ringu, w prawo kierunek szybkiej kolei do Palma Novy.
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

GRA = Path(__file__).resolve().parents[4]; KAT = GRA / '.tmp/miasto-wojskowe'; DANE = KAT / 'dane'; M = json.loads((DANE / 'miasto.json').read_text(encoding='utf-8'))
PK = float(sys.argv[1]) if len(sys.argv) > 1 else 16.0; NAD = 2; S = PK * NAD                      # rysunek liczy się w podwójnej wielkości
X0, X1, Z0, Z1 = -80.0, 80.0, 11.5, -157.0; W, H = int((X1 - X0) * S), int((Z0 - Z1) * S); LEG = int(13.5 * S)
px = lambda x, z: ((x / 1000 - X0) * S, (Z0 - z / 1000) * S)
lin = lambda p: [px(*q) for q in p]
F = lambda r, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), int(r * NAD * PK / 16))

# ── Teren ──
def okno(l):
    q = next(o for o in json.loads((DANE / 'teren.bin.json').read_text()) if o['l'] == l); n = q['nx'] * q['ny']; b = np.fromfile(DANE / 'teren.bin', np.uint8, n * 11, offset=q['od'])
    return q, np.frombuffer(b[:n * 4].tobytes(), 'f4').reshape(q['ny'], q['nx']), b[n * 4:n * 7].reshape(q['ny'], q['nx'], 3), b[n * 7:].reshape(q['ny'], q['nx'], 4)
q, h, c, k = okno(7); o = q['oczko']; h, c = h.copy(), c.copy()
# dzisiejszy wykop kolei jest zasypany aż po portale: tunel pod całym miastem
yy, xx = q['d0'] - 75000 + np.arange(q['ny']) * o, q['x0'] - M['s0'] + np.arange(q['nx']) * o; j0, j1 = np.searchsorted(yy, (-7800, 7800)); ii = np.abs(xx) < M['portal']; tt = ((yy[j0:j1] - yy[j0 - 1]) / (yy[j1] - yy[j0 - 1]))[:, None]; h[j0:j1, ii] = h[j0 - 1, ii] * (1 - tt) + h[j1, ii] * tt; c[j0:j1, ii] = c[j0 - 1, ii] * (1 - tt[..., None]) + c[j1, ii] * tt[..., None]
 gy, gx = np.gradient(h, o); cien = np.clip(1 + (gx * -.8 + gy * .6) * 4.5, .35, 1.7); barwa = (c / 255.0) ** 2 * cien[..., None]; barwa = np.clip(barwa * 1.75, 0, 1) ** (1 / 2.2); barwa = barwa * .80 + .05
T = Image.fromarray((np.clip(barwa, 0, 1)[::-1] * 255).astype(np.uint8)); xl, zt = (q['x0'] - M['s0']) / 1000, (q['d0'] + q['ny'] * o - 150000) / 1000; xr, zb = xl + q['nx'] * o / 1000, (q['d0'] - 150000) / 1000
IM = Image.new('RGB', (W, H + LEG), (10, 14, 22)); a = px(xl * 1000, zt * 1000); b = px(xr * 1000, zb * 1000); IM.paste(T.resize((int(b[0] - a[0]), int(b[1] - a[1])), Image.LANCZOS), (int(a[0]), int(a[1])))
D = ImageDraw.Draw(IM, 'RGBA'); D.rectangle([0, 0, W, px(0, -4330)[1]], fill=(10, 14, 22)); D.rectangle([0, px(0, -146400)[1], W, H + LEG], fill=(10, 14, 22))
# krawędzie ringu: port z kanałem u góry, dolna ściana u dołu
for z0, z1, kol in ((1600, 4330 * -1, (70, 78, 92)), (1540, -1540, (24, 29, 38)), (-146400, -150200, (92, 96, 104)), (-150200, -152400, (62, 67, 78))): D.rectangle([0, px(0, z0)[1], W, px(0, z1)[1]], fill=kol)

BARWY = {'centrum': (126, 112, 226), 'dowodztwo': (178, 166, 255), 'biura': (104, 92, 200), 'sklepy': (140, 104, 206), 'magazyny': (168, 98, 26), 'rozrzad': (120, 72, 28), 'koszary': (196, 132, 44), 'cwiczenia': (150, 138, 74), 'stocznia': (206, 108, 34), 'zaklady': (186, 80, 34), 'amunicja': (112, 88, 46), 'energia': (222, 164, 62),
         'mieszkania': (26, 138, 108), 'szkoly': (60, 170, 132), 'szpital': (150, 214, 190), 'park': (52, 104, 48), 'jezioro': (48, 100, 50), 'uslugi': (128, 134, 146), 'sortownia': (150, 92, 34), 'terminal': (36, 128, 106), 'pola': (98, 108, 52)}
# ── Miasto ──
def obszar(p, kol, sz=0): D.polygon(lin(p), fill=kol)
sk = [(x, z) for x, z in M['osie']['skrajL']] + [(x, z) for x, z in reversed(M['osie']['skrajP'])]; D.polygon(lin(sk), fill=(34, 37, 45, 235))
for d in M['drogi']: D.line(lin(d['p']), fill=(112, 116, 126) if d['klasa'] == 'aleja' else (98, 102, 112), width=int(d['sz'] / 1000 * S), joint='curve')
rng = np.random.default_rng(5)
for kw in M['kwartaly']:
    if kw['rodzaj'] in ('park', 'jezioro', 'pola') and kw['blok'] == 'skraj': D.polygon(lin(kw['p']), fill=(*BARWY[kw['rodzaj']], 70)); continue
    f = .86 + .07 * kw['tarasy'] + rng.uniform(-.06, .06); D.polygon(lin(kw['p']), fill=tuple(int(min(255, v * f)) for v in BARWY[kw['rodzaj']]))
    if kw['rodzaj'] == 'jezioro': cx, cz = kw['c']; D.polygon(lin([(cx + (x - cx) * .58 + 120 * np.sin(z / 300), cz + (z - cz) * .56) for x, z in kw['p']]), fill=(52, 128, 160))
PT = M['portal']
for zn in (-1, 1): D.rectangle([*px(min(zn * PT, zn * (PT + 900)), -73600), *px(max(zn * PT, zn * (PT + 900)), -76400)], fill=(236, 230, 214))
D.ellipse([*px(-2000, -73000), *px(2000, -77000)], fill=(214, 208, 190), outline=(255, 206, 110), width=3 * NAD)
for p in M['pirsy']: x, z = p['x'], p['z']; D.rectangle([*px(x - p['sz'] / 2, z + p['dl'] / 2), *px(x + p['sz'] / 2, z - p['dl'] / 2)], fill={'przeladunek': (196, 118, 40), 'okrety': (176, 182, 194), 'dworzec': (52, 160, 130)}[p['rodzaj']])
for w in M['wieze']:
    r = max(320, w['r'] * .62) / 1000 * S; x, y = px(w['x'], w['z'])
    if w['rodzaj'] == 'brama': D.rectangle([x - 1.96 * S, y - .22 * S, x + 1.96 * S, y + .22 * S], fill=(255, 236, 196)); continue
    D.ellipse([x - r, y - r, x + r, y + r], fill=(240, 236, 255), outline=(60, 50, 120), width=NAD)
al = next(d for d in M['drogi'] if d['id'] == 'glowna')['p']; D.line(lin(al), fill=(255, 196, 84), width=2 * NAD)
def kreskowana(p, kol, szer, a=1.5, b=.8):
    q = np.array(lin(p)); dl = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); t = 0
    while t < dl[-1]: s = np.linspace(t, min(dl[-1], t + a * S), 6); D.line([(np.interp(v, dl, q[:, 0]), np.interp(v, dl, q[:, 1])) for v in s], fill=kol, width=szer); t += (a + b) * S
for kl in M['kolej']:
    if kl['id'] == 'towarowa': kreskowana(kl['p'], (255, 168, 62), 4 * NAD)
    elif kl['id'] == 'cywilna': kreskowana(kl['p'], (72, 232, 178), 4 * NAD)
D.line([px(-80000, -75000), px(-PT, -75000)], fill=(255, 255, 255), width=4 * NAD); D.line([px(PT, -75000), px(78000, -75000)], fill=(255, 255, 255), width=4 * NAD); kreskowana([(-PT, -75000), (PT, -75000)], (255, 255, 255), 4 * NAD)
D.polygon([px(79600, -75000), px(77400, -73900), px(77400, -76100)], fill=(255, 255, 255))
for x, z in ((-55300, -40500),): pass
IM = IM.resize((W // NAD, (H + LEG) // NAD), Image.LANCZOS); NAD_, S = NAD, PK; D = ImageDraw.Draw(IM, 'RGBA'); F1 = lambda r, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), max(9, int(r * PK / 16)))

# ── Podpisy: te same słowa co na rysunku użytkownika ──
def podpis(x, z, tyt, pod=None, r=30, kol=(255, 255, 255)):
    X, Y = px(x, z); f, g = F1(r, True), F1(r * .66); w = D.textlength(tyt, f); w2 = max(D.textlength(t, g) for t in pod.split('\n')) if pod else 0; ile = len(pod.split('\n')) if pod else 0; hh = r * PK / 16 * (1.25 + .86 * ile); ww = max(w, w2) / 2 + 12 * PK / 16
    D.rounded_rectangle([X - ww, Y - hh / 2 - 5, X + ww, Y + hh / 2 + 7], 9, fill=(8, 11, 18, 190)); D.text((X, Y - hh / 2 + r * PK / 16 * .56), tyt, font=f, fill=kol, anchor='mm')
    for i, t in enumerate((pod or '').split('\n') if pod else []): D.text((X, Y - hh / 2 + r * PK / 16 * (1.42 + .86 * i)), t, font=g, fill=(226, 230, 236), anchor='mm')
def zawolanie(x, z, tx, tz, tyt, pod=None, r=20): D.line([px(x, z), px(tx, tz)], fill=(255, 255, 255, 230), width=2); a = px(x, z); D.ellipse([a[0] - 4, a[1] - 4, a[0] + 4, a[1] + 4], fill=(255, 255, 255)); podpis(tx, tz, tyt, pod, r)
PO, SZ, FI, ZI = (255, 190, 104), (222, 226, 234), (206, 198, 255), (120, 240, 196)
for g in (1, -1):
    z = lambda t: -75000 + g * t
    podpis(-41000, z(63800), 'Przeładunek', 'na małe statki', 28, PO); podpis(-3500 if g > 0 else 4000, z(63800), 'Doki, usługi portu', 'naprawa, paliwo, broń', 28, SZ); podpis(41000, z(63800), 'Dworzec portowy', 'promy, kolej', 28, ZI)
    podpis(-41000, z(42800), 'Magazyny', None, 30, PO); podpis(41000, z(42800), 'Szkoły i parki', None, 30, ZI)
    podpis(-9500 if g > 0 else 9500, z(43200), 'Biura', None, 28, FI); podpis(14500 if g > 0 else -14500, z(43200), 'Sklepy', None, 28, FI); podpis(41000, z(19000), 'Mieszkania', None, 32, ZI)
podpis(0, -62600, 'Centrum', 'najwyższe biurowce, życie dzień i noc', 32, FI); podpis(0, -81800, 'Dworzec główny', 'pod placem', 26, FI)
podpis(-41000, -68600, 'Praca miasta', 'stocznia, koszary, fabryki broni', 32, PO)
podpis(-40000, -52800, 'Stocznia', 'części okrętów', 22, PO); podpis(-31000, -77600, 'Koszary', None, 20, PO); podpis(-43500, -79600, 'Plac ćwiczeń', None, 18, PO); podpis(-39000, -97000, 'Fabryki broni', None, 22, PO); podpis(-55600, -99600, 'Składy amunicji', None, 17, PO); podpis(-55600, -70500, 'Elektrownia', None, 17, PO)
D.text(px(-79200, -72600), 'Szybka kolej', font=F1(20, True), fill=(255, 255, 255), anchor='lm'); D.text(px(79200, -72600), 'Palma Nova', font=F1(20, True), fill=(255, 255, 255), anchor='rm')
# stocznia z dokiem startowym stoi po drugiej stronie kanału (gałąź claude/stocznia-wojskowa: x −9,6…7,0 km)
D.rectangle([*px(-9600, 1950), *px(7040, 1600)], fill=(120, 128, 142)); zawolanie(-1300, 1780, -21500, 7600, 'Stocznia z dokiem startowym', 'na górnej krawędzi, za kanałem', 18); zawolanie(12600, -3000, 27500, 7600, 'Wylot alei na kanał', 'droga ze stoczni do miasta', 18); zawolanie(-9600, -148000, 6500, -153900, 'Wylot alei w kosmos', None, 18)
D.text(px(-79200, 0), 'Kanał portu', font=F1(18), fill=(200, 206, 216), anchor='lm'); D.text(px(-79200, -148300), 'Dolna krawędź', font=F1(18), fill=(220, 224, 232), anchor='lm')
for x, t, kol in ((-41000, 'Frachtowce', PO), (1500, 'Okręty', SZ), (41000, 'Promy', ZI)):
    X, Y = px(x, 10800); D.line([X, Y, X, Y + 3.4 * S], fill=kol, width=4); D.polygon([(X, Y + 4.4 * S), (X - 7, Y + 3.2 * S), (X + 7, Y + 3.2 * S)], fill=kol); D.text((X + 14, Y + 1.4 * S), t, font=F1(20, True), fill=kol, anchor='lm')
for x, t, kol in ((-41000, 'Frachtowce', PO), (21500, 'Okręty', SZ), (41000, 'Promy', ZI)):
    X, Y = px(x, -156400); D.line([X, Y, X, Y - 3.4 * S], fill=kol, width=4); D.polygon([(X, Y - 4.4 * S), (X - 7, Y - 3.2 * S), (X + 7, Y - 3.2 * S)], fill=kol); D.text((X + 14, Y - 1.4 * S), t, font=F1(20, True), fill=kol, anchor='lm')
# ── Legenda ──
Y = H / NAD_ + 3.4 * S; x = 2.4 * S
def leg(rys, tekst):
    global x
    rys(x, Y); x += 4.2 * S; D.text((x, Y), tekst, font=F1(20), fill=(230, 234, 240), anchor='lm'); x += D.textlength(tekst, F1(20)) + 2.2 * S
leg(lambda a, b: D.rectangle([a, b - 1.5 * S, a + 3.4 * S, b + 1.5 * S], fill=(112, 116, 126)), 'Aleja 3 km'); leg(lambda a, b: D.rectangle([a, b - .5 * S, a + 3.4 * S, b + .5 * S], fill=(112, 116, 126)), 'Ulica 1 km'); leg(lambda a, b: D.rectangle([a, b - .15 * S, a + 3.4 * S, b + .15 * S], fill=(112, 116, 126)), 'Zaułek 300 m')
for kol, t in (((255, 168, 62), 'Kolej towarowa'), ((72, 232, 178), 'Kolej cywilna'), ((255, 255, 255), 'Tunel pod całym miastem')): leg(lambda a, b, kol=kol: [D.line([a + i * 1.3 * S, b, a + i * 1.3 * S + .85 * S, b], fill=kol, width=5) for i in range(3)], t)
leg(lambda a, b: D.ellipse([a + S, b - .8 * S, a + 2.6 * S, b + .8 * S], fill=(240, 236, 255)), 'Wieże 1–5 km')
Y += 5.2 * S; D.text((2.4 * S, Y), 'Miasto wojskowe Terra Novy', font=F1(38, True), fill=(255, 255, 255), anchor='lm'); D.text((2.4 * S + D.textlength('Miasto wojskowe Terra Novy', F1(38, True)) + 1.4 * S, Y + 2), 'na lądzie ringu, km 41 329 obwodu, widok od strony Ziemi', font=F1(22), fill=(190, 198, 210), anchor='lm')
X = W / NAD_ - 24 * S
for i in range(4): D.rectangle([X + i * 5 * S, Y - 5, X + (i + 1) * 5 * S, Y + 5], fill=(240, 240, 240) if i % 2 == 0 else (90, 98, 112))
for i, t in ((0, '0'), (2, '10'), (4, '20 km')): D.text((X + i * 5 * S, Y - 22), t, font=F1(18), fill=(230, 234, 240), anchor='mm')
IM.save(KAT / '1-plan.png'); print(IM.size)
