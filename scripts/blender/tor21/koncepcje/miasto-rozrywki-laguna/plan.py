# PLAN Z GÓRY „PALMA NOVA” (PNG): kurort w skali 1 px = 14,6 m, pod nim cała Riwiera od Klifu i wzory modułów. Kształty wyłącznie z uklad.py.
#   python scripts/blender/tor21/koncepcje/miasto-rozrywki-laguna/plan.py   → .tmp/miasto-rozrywki/laguna/plan.png
import math
import numpy as np
from PIL import Image, ImageDraw
import uklad as U
from plan_barwy import F, TLO, TEKST, CICHY, B
from przyroda import fbm, gladko

SZER, PX = 3400, 14.6; XA, XB, GA, GB = -6200.0, -6200.0 + SZER * 14.6, -5200.0, 12700.0; H1 = int((GB - GA) / PX)
def mieszaj(a, b, t): t = np.asarray(t)[..., None]; return a * (1 - t) + b * t


def grunt(X, G, m):
    """Barwy planu w punktach: kurort z map, reszta z przekroju ringu."""
    cz = lambda k: U.czytaj(m[k], X, G); E, W, S, M, Z, P = (cz(k) for k in 'EWSMZP'); n = fbm(X / 260, G / 260, 3, 5); siatka = ((np.mod(X + 40 * n, 95) < 16) | (np.mod(G, 120) < 18)); gl = U.glebokosc(X, G, E)
    k = np.broadcast_to(B['stare'], (*X.shape, 3)).copy(); k = k * np.where(siatka, .78, 1.0)[..., None]
    lad = mieszaj(mieszaj(B['zielen'], B['park'], gladko(.35, .75, Z)), B['miasto'], np.clip(M, 0, 1)); lad = mieszaj(lad, B['piasek'], gladko(4, -4, E - S)); lad = np.where(((P > 8) & (M < .3))[..., None], mieszaj(B['park'], B['miasto'], .25), lad)
    woda = mieszaj(B['plytka'], B['laguna'], gladko(1, 14, gl)); woda = mieszaj(woda, B['glebia'], gladko(16, 60, gl)); woda = mieszaj(woda, B['row'], gladko(200, 1500, gl))
    kur = mieszaj(woda, lad, gladko(-.5, .5, E / 6)); k = np.where((W > .5)[..., None] & ((G > 0) & (G < 8800))[..., None], kur, k)
    f = U.zgiecie(X / 1000); k = np.where((G > 8800)[..., None], B['sciana'] * np.where(np.mod(G - 8800 + 60 * n, 150) < 30, .8, 1.1)[..., None], k)
    # Kaskady: pasy tarasów na łuku ściany.
    ks = (X > U.KASKADY[0]) & (X < U.KASKADY[1]) & (G > 8620) & (G < 10900); pas = np.mod(G + 130 * fbm(X / 900, G / 3000, 3, 8), 190); k = np.where(ks[..., None], np.where((pas < 95)[..., None], mieszaj(B['zielen'], B['park'], .5 + n), (226, 220, 206)), k)
    from przyroda import przekroj, SZER_TARASU
    g_sc = przekroj(f, SZER_TARASU)[0]; k = np.where((G > g_sc + 500)[..., None], B['planeta'] * (.9 + .5 * fbm(X / 3000, G / 2200, 4, 3))[..., None], k)
    # Kanał, pokłady, doki po stronie kosmosu (g < 0).
    Y = -2160 - G; k = np.where((G < 0)[..., None], B['poklad'], k); k = np.where((np.abs(Y) < 1540)[..., None], B['kanal'] * np.where(np.mod(X, 473) < 16, 1.35, 1)[..., None], k); k = np.where((Y > 1850)[..., None], B['doki'] * np.where(np.mod(X, 946) < 120, .72, 1)[..., None], k)
    sz = (X > U.SZYBA['x0']) & (X < U.SZYBA['x1']) & (Y < -1640) & (Y > -2160); k = np.where(sz[..., None], B['row'] * 1.25, k); return k


class Rys:
    def __init__(self, im, x0, g0, px): self.im, self.d, self.x0, self.g0, self.px = im, ImageDraw.Draw(im, 'RGBA'), x0, g0, px
    def p(self, x, g): return ((x - self.x0) / self.px, (g - self.g0) / self.px)
    def linia(self, P, kol, s): self.d.line([self.p(*q) for q in P], fill=kol, width=s, joint='curve')
    def bryla(self, x, g, k, dl, sz, kol, obw=None):
        c, s = math.cos(k), math.sin(k); q = [self.p(x + a * c - b * s, g + a * s + b * c) for a, b in ((-sz, -dl), (sz, -dl), (sz, dl), (-sz, dl))]; self.d.polygon(q, fill=kol, outline=obw)
    def kolo(self, x, g, r, kol=None, obw=None, w=2): a, b = self.p(x, g); r /= self.px; self.d.ellipse((a - r, b - r, a + r, b + r), fill=kol, outline=obw, width=w)
    def opis(self, x, g, t, dx=0, dg=0, n=27, kol=TEKST, b=True, kot='lm', linia=True):
        a, c = self.p(x, g); u, v = a + dx, c + dg
        if linia and (dx or dg): self.d.line((a, c, u, v), fill=(255, 255, 255, 190), width=2); self.d.ellipse((a - 4, c - 4, a + 4, c + 4), fill=(255, 255, 255, 230))
        w = self.d.multiline_textbbox((u, v), t, font=F(n, b), anchor=kot, spacing=2); self.d.rounded_rectangle((w[0] - 8, w[1] - 4, w[2] + 8, w[3] + 6), 6, fill=(12, 17, 24, 205)); self.d.multiline_text((u, v), t, font=F(n, b), fill=kol, anchor=kot, spacing=2)


def palma_na_planie(r, b):
    r.linia([U.os_kanalu(0), U.xg(U.R_POLK, 0)], (255, 250, 235, 255), 4)
    for q in U.liscie(): r.linia([U.xg(*p) for p in q], (235, 226, 205, 255), 2)
    for x, g, k in U.wille(): r.bryla(x, g, k, 20, 14, (255, 255, 252, 255))
    wym = dict(pelnia=(620, 75), blizniak=(60, 60), grzebien=(190, 42), fala=(210, 45), korona=(48, 48), dom=(62, 24), zetony=(95, 95), diament=(85, 85), fortuna=(320, 320), piramida=(140, 140), kosci=(110, 95), zagle=(240, 110), zagiel=(70, 90), muszla=(270, 200), terminal=(230, 520), latarnia=(45, 45), kolo=(180, 25))
    for n, x, g, k, s in b:
        a, c = wym[n]; kol = (214, 60, 78, 255) if n in ('zetony', 'diament', 'fortuna', 'piramida', 'kosci') else (246, 176, 62, 255) if n in ('pelnia', 'zagle', 'latarnia', 'muszla', 'korona', 'blizniak', 'kolo') else (120, 92, 190, 255) if n == 'terminal' else (250, 246, 236, 255)
        if n in ('fortuna', 'zetony', 'latarnia', 'blizniak', 'korona', 'muszla'): r.kolo(x, g, a * s, kol, (60, 40, 30, 255), 1)
        else: r.bryla(x, g, k, a * s, c * s, kol, (60, 40, 30, 255))
    q = U.PORT
    for i in range(5):
        x = q['x'] - 640 + 320 * i; r.linia([(x, q['g'] + 780 - 90 * abs(i - 2)), (x, q['g'] - 520)], (236, 230, 214, 255), 3)
        for j in range(3): r.bryla(x + 95, q['g'] - 330 + 420 * j, 0, 215, 44, (252, 252, 255, 255), (90, 100, 120, 255))
    a, g0 = U.WYSPA_FORTUNY[:2]; r.linia([(a, -470), (a, g0 - 400)], (255, 250, 235, 255), 4); r.linia([(U.MOLO[0], U.MOLO[1]), (U.MOLO[0], U.MOLO[1] - U.MOLO[2])], (236, 226, 200, 255), 5)
    for x, g, k in U.bungalowy():
        for i in range(9): r.linia([(x + 60 * (i - 4), g), (x + 60 * (i - 4) + 420 * math.cos(k), g + 420 * math.sin(k))], (222, 205, 165, 255), 2)


def modul_wzor(rodzaj, w, h):
    """Mały plan jednego modułu Riwiery 7,37 × 8,8 km."""
    px = U.MODUL / w; x, g = np.meshgrid((np.arange(w) + .5) * px, (np.arange(h) + .5) * px); n = fbm(x / 1100, g / 1100, 4, ord(rodzaj)); n2 = fbm(x / 260, g / 260, 3, ord(rodzaj) + 1); c = U.MODUL / 2; brzeg = 3000 + 260 * n; E = g - brzeg; pi = 100.0; M = gladko(120, 260, E) * gladko(-.02, .1, n2 + .05); L = np.ones_like(x)
    if rodzaj == 'Z': r = np.hypot(x - c, g - 3300); E = np.minimum(g - 2700 - 150 * n, r - 1250); E = np.where(g < 2700, np.maximum(E, 70 - np.abs(r - 1250)) * np.where(np.abs(x - c) < 260, -1, 1) if False else np.maximum(E, np.where(np.abs(x - c + 300) < 260, -200, 70 - np.abs(r - 1250))), E)
    if rodzaj == 'N': rz = np.abs(np.sin(x / 520 + 3.2 * n) + .8 * np.sin(g / 700 + x / 1500)) * 170 - 46; E = np.minimum(g - 1300 - 300 * n, np.where(g < 5600, rz + 40 * n2, 200)); M = M * 0; pi = 6
    if rodzaj == 'K': E = np.minimum(g - 1500 - 80 * n, np.minimum(np.abs(np.mod(x + 90 * np.sin(g / 500), 420) - 210) - 38, np.abs(np.mod(g, 620) - 310) - 38)); E = np.where(g > 5200, g - 5160, E); pi = 8; M = gladko(0, 20, E - 10) * .8
    if rodzaj == 'W': E = g - 2100 - 330 * np.sin(x / 1150 + 1) - 120 * n; pi = 190; M = M * (g > 5200)
    if rodzaj == 'M':
        for a, d in ((1700, 1500), (3700, 2100), (5700, 1300)): E = np.maximum(E, np.minimum(45 - np.abs(x - a), g - 3000 + d)); E = np.maximum(E, 190 - np.hypot(x - a, g - 3000 + d))
    if rodzaj == 'F': E = np.minimum(g - 2300 - 500 * n, np.where(g < 7600, np.abs(np.mod(x + 380 * np.sin(g / 1300), 2450) - 1225) - np.clip((7600 - g) * .11, 0, 560) - 90 * n2, 300)); pi = 10; M = M * 0
    if rodzaj == 'B': E = 330 * np.exp(-((x - c) / 900) ** 2) * 2 - np.abs(g - 4300 - 500 * np.sin(x / 1400)) * .9 + 120 * n; pi = 90; M = gladko(120, 260, E) * .4
    gl = np.minimum(np.maximum(-E, 0) * .05, 34); k = mieszaj(mieszaj(B['zielen'], B['park'], gladko(-.2, .3, n2)), B['miasto'], M)
    if rodzaj == 'F': k = mieszaj(k, np.array((150, 146, 140.)), gladko(160, 420, E))
    k = mieszaj(k, B['piasek'], gladko(4, -4, E - pi)); wo = mieszaj(B['plytka'], B['laguna'], gladko(1, 14, gl)); wo = mieszaj(wo, B['glebia'], gladko(16, 34, gl)); k = mieszaj(wo, k, gladko(-.5, .5, E / 10))
    st = (g > 6700 + 200 * n) if rodzaj not in 'BF' else g > 9e9; sia = (np.mod(x, 190) < 28) | (np.mod(g, 230) < 32); k = np.where(st[..., None], B['stare'] * np.where(sia, .78, 1)[..., None], k)
    im = Image.fromarray(np.clip(k, 0, 255).astype(np.uint8)); r = Rys(im, 0, 0, px); bi = (250, 246, 236, 255)
    if rodzaj in 'PZWM':
        for i in range(9 if rodzaj != 'W' else 3):
            a = 420 + i * 820 if rodzaj != 'W' else 1200 + i * 2400; e = 3000 + (480 if rodzaj != 'Z' else 60) + (0 if rodzaj != 'W' else -300)
            if rodzaj == 'Z' and abs(a - c) < 1500: e = 3300 + math.sqrt(max(0, 1700 ** 2 - (a - c) ** 2))
            r.bryla(a, e, math.pi / 2, 210, 70, bi, (60, 40, 30, 255))
    if rodzaj == 'Z':
        for i in range(-2, 3): r.linia([(c + 330 * i, 4300 - 120 * abs(i)), (c + 330 * i, 3100)], bi, 2)
    if rodzaj == 'M': r.kolo(3700, 900, 170, (246, 176, 62, 255), (60, 40, 30, 255)); r.kolo(5700, 1700, 120, (214, 60, 78, 255)); r.kolo(1700, 1500, 110, (120, 92, 190, 255))
    if rodzaj == 'B':
        for i in range(7): r.bryla(c - 900 + 300 * i, 4300 + 500 * math.sin((c - 900 + 300 * i) / 1400), math.pi / 2, 90, 50, bi)
        r.linia([(0, 8750), (U.MODUL, 8750)], (255, 255, 255, 235), 5)
    if rodzaj == 'F':
        for a in (1225 + 300, 3675 + 300, 6125 + 300): r.linia([(a, 7600), (a, 8800)], (255, 255, 255, 230), 5)
    return im


def main():
    m = U.mapy(); b = U.budowle(); WYS = H1 + 1290; im = Image.new('RGB', (SZER, WYS), TLO); x = XA + (np.arange(SZER) + .5) * PX; g = GA + (np.arange(H1) + .5) * PX
    a = np.zeros((H1, SZER, 3), np.uint8)
    for j in range(0, H1, 200): X, G = np.meshgrid(x, g[j:j + 200]); a[j:j + 200] = np.clip(grunt(X, G, m), 0, 255)
    pl = Image.fromarray(a); r = Rys(pl, XA, GA, PX); palma_na_planie(r, b)
    # Oko gry i stożek widzenia w chwili wyjazdu, okręt, rampa.
    o = (-3630.0, -2160.0); L = 27000
    for z in (-1, 1): k = math.atan(math.tan(math.radians(25)) * 16 / 9) * z; r.linia([o, (o[0] + L * math.cos(k), o[1] + L * math.sin(k))], (255, 214, 120, 150), 3)
    r.linia([(-13835, -2160), (0, -2160)], (90, 220, 235, 220), 9); r.bryla(0, -2160, 0, 297, 849, (225, 230, 236, 255), (20, 24, 30, 255))
    r.opis(0, -2160, 'Atlas po zjeździe z platformy\n(1,7 km, 500 m/s)', -290, -110, 25); r.opis(-3630, -2160, 'oko kamery gry', 30, 95, 25, (255, 214, 120))
    for q, n in ((1300, 'Kurtyna: przelew 1,9 × 2,2 km,\nza nim grota „Odpływ” (półświatek)'), (10760, 'Śluza jachtowa: jachty schodzą\nprzez przelew na wodę')): r.d.rectangle((*r.p(q, -640), *r.p(q + 1892, 60)), outline=(255, 90, 190, 255) if q < 5000 else (130, 235, 250, 255), width=5)
    r.opis(2250, -400, 'KURTYNA: przelew 1,9 × 2,2 km, za wodą\nport „Odpływ”, półświatek pod morzem', 60, -205, 25, (255, 150, 215)); r.opis(11700, -400, 'ŚLUZA JACHTOWA: jachty i promy\nschodzą z kanału na wodę', 60, -205, 25, (150, 235, 250)); r.opis(6000, -300, 'WIELKA SZYBA: 7 przęseł, 13,2 × 2,2 km', 45, -130, 25, (150, 235, 250))
    ox = lambda t: U.os_kanalu(t); O = lambda n: next((q for q in b if q[0] == n))
    r.opis(*ox(560), 'DWORZEC MORSKI\npromy i liniowce', -330, 60, 25, (200, 180, 255)); r.opis(*ox(3500), 'MUSZLA\nopera i arena', -130, 330, 25); r.opis(*ox(5900), 'ALEJA KORALOWA\noś widokowa 27°', -60, 270, 25); r.opis(*O('fortuna')[1:3], 'FORTUNA\nwyspa kasyn, tarcza 620 m', 60, 100, 27, (255, 140, 150)); r.opis(20350, 6900, 'klin zieleni z rzeką:\nod wodospadu do plaży', 60, 0, 24, (170, 220, 140))
    r.opis(3500, 3000, 'BRZEG ŚWIATEŁ\nkasyna i teatry, 8 km', -330, 90, 27, (255, 140, 150)); r.opis(*U.xg(0, 900), 'PALMA\n17 liści, 742 wille', 250, 190, 27); r.opis(*O('pelnia')[1:3], 'PEŁNIA\nhotel-pierścień 1100 m', 120, -35, 27, (255, 205, 110)); r.opis(*U.xg(-300, -U.R_POLK), 'FALOCHRON\n20 hoteli, 4 przesmyki', 60, -78, 25)
    r.opis(U.PORT['x'], U.PORT['g'], 'PORT JACHTÓW\n15 stanowisk po 437 m', 160, -40, 25); r.opis(*O('latarnia')[1:3], 'LATARNIA 1050 m', 40, -130, 25, (255, 205, 110)); r.opis(17600, 2850, 'ZŁOTY BRZEG\nplaża 100 m, hotele co 560 m', -60, 130, 27); r.opis(U.MOLO[0], U.MOLO[1] - U.MOLO[2], 'MOLO i koło widokowe', 60, -40, 25)
    r.opis(*U.ROZGWIAZDA[:2], 'ROZGWIAZDA\nrezydencje', 110, -30, 25); r.opis(24500, 2850, 'domki na palach', 40, -90, 23); r.opis(9300, 10000, 'KASKADY: hotele-tarasy na łuku ściany do 2,1 km, siedem wodospadów zasila lagunę', 0, 0, 27, linia=False, kot='mm'); r.opis(20650, 9600, 'WELON\nwodospad 2,6 km', 150, 10, 25)
    r.opis(38000, 6300, 'dzisiejsze miasto z gry, zagęszczone w wieże', 0, 0, 25, CICHY, False, linia=False, kot='mm'); r.opis(-3700, 4300, 'dzisiejsze miasto\nz gry', 0, 0, 25, CICHY, False, linia=False, kot='mm'); r.opis(30000, 12100, 'planeta', 0, 0, 25, CICHY, False, linia=False, kot='mm'); r.opis(30000, -4600, 'doki po stronie kosmosu (bez zmian)', 0, 0, 25, CICHY, False, linia=False, kot='mm')
    d = ImageDraw.Draw(im); im.paste(pl, (0, 96)); d.text((40, 20), 'PALMA NOVA — miasto rozrywki na ringu Terra Novy', font=F(48, True), fill=TEKST); d.text((SZER - 40, 34), 'widok z góry, lot w prawo, 1 px = 14,6 m; x = 0 to Korona zespołu 13 (km 1900,1)', font=F(27), fill=CICHY, anchor='ra')
    # Podziałka.
    for i in range(6): d.rectangle((SZER - 120 - (5 - i) * 1000 / PX - (1000 / PX if i < 5 else 0), H1 + 60, SZER - 120 - (5 - i) * 1000 / PX, H1 + 72), fill=TEKST if i % 2 else (120, 130, 140)) if i < 5 else None
    d.text((SZER - 120, H1 + 24), '5 km', font=F(27, True), fill=TEKST, anchor='ra')
    for i in range(0, 50, 5): u = (i * 1000 - XA) / PX; d.line((u, 96, u, 112), fill=TEKST, width=3); d.text((u + 6, 96), f'x {i} km', font=F(22), fill=TEKST) if u < SZER - 100 else None
    # Riwiera: pas 277 km.
    y = 96 + H1 + 30; d.text((40, y), 'RIWIERA — 277 km wybrzeża od Klifu do Palmy: 36 modułów po 7,37 km, osiem rodzajów, odbicia i siedem znaków szczególnych', font=F(34, True), fill=TEKST); y += 62; r_ = U.riwiera(); ax = U.X_KLIFU / 1000; pxk = (SZER - 80) / (48 - ax); xs = lambda k: 40 + (k - ax) * pxk
    BAR = dict(P=(241, 218, 166), Z=(94, 176, 214), N=(74, 128, 66), K=(214, 150, 110), W=(150, 178, 96), M=(214, 60, 78), F=(150, 146, 140), B=(18, 84, 132))
    km = np.linspace(ax, 48, 700); f = U.zgiecie(km); d.polygon([(xs(ax), y + 90)] + [(xs(a), y + 90 - 84 * c) for a, c in zip(km, f)] + [(xs(48), y + 90)], fill=(70, 66, 66)); d.text((46, y + 62), 'zgięcie tarasu (ściana)', font=F(22), fill=CICHY)
    y += 96; d.rectangle((xs(ax), y, xs(48), y + 150), fill=(20, 110, 140))
    for x0, k, odb, gl, _ in r_:
        a, c = xs(x0), xs(min(x0 + U.MODUL / 1000, U.X0 / 1000)); e = y + 150 * min(1, gl / 8800); d.rectangle((a, e, c - 1, y + 150), fill=BAR[k]); d.text(((a + c) / 2, y + 128 if gl < 8000 else y + 75), k + ('′' if odb else ''), font=F(27, True), fill=(15, 18, 22) if k != 'B' else TEKST, anchor='mm')
    d.rectangle((xs(-9), y, xs(48), y + 150), outline=(255, 205, 110), width=4, fill=(38, 160, 182)); d.text((xs(19.5), y + 75), 'PALMA NOVA (plan wyżej)', font=F(30, True), fill=(12, 20, 28), anchor='mm'); d.rectangle((xs(ax) - 8, y - 10, xs(ax) + 8, y + 160), fill=(236, 230, 214)); d.text((xs(ax) + 14, y + 8), 'KLIF', font=F(27, True), fill=TEKST)
    for k, t in U.ZNAKI: u = xs(k); d.ellipse((u - 9, y + 156, u + 9, y + 174), fill=(255, 205, 110)); d.text((u, y + 180), t, font=F(24), fill=(255, 205, 110), anchor='ma')
    y += 232; w = (SZER - 80 - 7 * 22) // 8; h = int(w * 8800 / U.MODUL)
    for i, (k, (n, op)) in enumerate(U.RODZAJE.items()): u = 40 + i * (w + 22); im.paste(modul_wzor(k, w, h), (u, y)); d.rectangle((u, y, u + w, y + h), outline=BAR[k], width=4); d.text((u + 4, y + h + 10), f'{k} · {n}', font=F(29, True), fill=TEKST); d.text((u + 4, y + h + 48), op, font=F(21), fill=CICHY)
    y += h + 92; u = 40
    for t, k in (('płycizna', 'plytka'), ('laguna 5–25 m', 'laguna'), ('głębia', 'glebia'), ('rów przy szybie 2,2 km', 'row'), ('piasek', 'piasek'), ('zieleń', 'zielen'), ('park', 'park'), ('place i promenady', 'miasto'), ('miasto z gry', 'stare'), ('ściana tarasu', 'sciana')):
        d.rectangle((u, y, u + 34, y + 30), fill=tuple(int(q) for q in B[k])); d.text((u + 44, y - 4), t, font=F(25), fill=TEKST); u += 70 + d.textlength(t, font=F(25))
    for t, k in (('kasyno', (214, 60, 78)), ('dominanta', (246, 176, 62)), ('hotel', (250, 246, 236)), ('dworzec', (120, 92, 190))): d.ellipse((u, y, u + 30, y + 30), fill=k); d.text((u + 40, y - 4), t, font=F(25), fill=TEKST); u += 66 + d.textlength(t, font=F(25))
    im = im.crop((0, 0, SZER, min(WYS, y + 60))); im.save(U.WYNIKI / 'plan.png'); print(im.size)


if __name__ == '__main__': main()
