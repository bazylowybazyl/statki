# RYSUNEK SCENY Z MIARY KADRU: python scripts/ring-kadr/rysunek.py <scena.json> …  → obok <scena>.png
# Woła go scripts/ring-kadr-miara.mjs. Od góry: lot widziany z góry i z boku (okręt, oko, kierunek patrzenia, ściany, miejsca), sześć kadrów gracza
# i przebiegi w czasie. Dwa warianty idą jednym rysunkiem: barwa należy do wariantu, okręt jest zawsze szary.
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

SS = 2                                   # nadpróbkowanie: Pillow nie wygładza linii
SZER, MARG = 2200, 60
LEWA, PRAWA = 250, 130                   # wspólne marginesy wykresów i pasków, żeby ta sama chwila stała w tym samym miejscu
TLO, INK, INK2, SIATKA, SCIANA, MIEJSCE = '#ffffff', '#191919', '#666666', '#e6e6e6', '#d9d9d9', '#a3a3a3'
BARWY = {'wylaczony': '#f47230', 'filmowy': '#257de0', 'spokojny': '#00b894'}
JASNE = {'wylaczony': '#fbd3bf', 'filmowy': '#bcd6f6', 'spokojny': '#b3ebe0'}
NAZWY = {'wylaczony': 'dzisiejsza kamera', 'filmowy': 'reżyser: filmowy', 'spokojny': 'reżyser: spokojny'}
WROG = '#ec4647'


def czcionka(rozmiar, gruba=False):
    for n in (('segoeuib.ttf', 'arialbd.ttf', 'DejaVuSans-Bold.ttf') if gruba else ('segoeui.ttf', 'arial.ttf', 'DejaVuSans.ttf')):
        try:
            return ImageFont.truetype(n, rozmiar * SS)
        except OSError:
            continue
    return ImageFont.load_default()


F = {k: czcionka(*v) for k, v in {'tytul': (30, True), 'opis': (18,), 'nag': (17, True), 'maly': (14,), 'mini': (12,)}.items()}


class Pole:
    """Prostokąt rysunku z osiami: liczby świata → piksele."""

    def __init__(self, d, x, y, w, h, ox=(0, 1), oy=(0, 1)):
        self.d, self.x, self.y, self.w, self.h, self.ox, self.oy = d, x, y, w, h, ox, oy

    def p(self, a, b):
        return ((self.x + (a - self.ox[0]) / (self.ox[1] - self.ox[0]) * self.w) * SS, (self.y + self.h - (b - self.oy[0]) / (self.oy[1] - self.oy[0]) * self.h) * SS)

    def ramka(self, wyp=None):
        self.d.rectangle([self.x * SS, self.y * SS, (self.x + self.w) * SS, (self.y + self.h) * SS], fill=wyp, outline=SIATKA, width=SS)

    def linia(self, punkty, barwa, g=2, przytnij=True):
        w = []
        for a, b in punkty:
            if a is None or b is None:
                self._l(w, barwa, g); w = []; continue
            if przytnij:
                b = max(self.oy[0], min(self.oy[1], b))
            w.append(self.p(a, b))
        self._l(w, barwa, g)

    def _l(self, w, barwa, g):
        if len(w) > 1:
            self.d.line(w, fill=barwa, width=int(g * SS), joint='curve')

    def prostokat(self, a0, a1, b0, b1, wyp=None, obrys=None, g=1):
        a0, a1 = max(min(a0, a1), min(self.ox)), min(max(a0, a1), max(self.ox)); b0, b1 = max(min(b0, b1), min(self.oy)), min(max(b0, b1), max(self.oy))
        if a1 <= a0 or b1 <= b0:
            return False
        (x0, y1), (x1, y0) = self.p(a0, b0), self.p(a1, b1); x0, x1, y0, y1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
        self.d.rectangle([x0, y0, x1, y1], fill=wyp, outline=obrys, width=int(g * SS)); return True

    def kropka(self, a, b, r, barwa):
        x, y = self.p(a, b); r *= SS; self.d.ellipse([x - r - 2 * SS, y - r - 2 * SS, x + r + 2 * SS, y + r + 2 * SS], fill=TLO); self.d.ellipse([x - r, y - r, x + r, y + r], fill=barwa)

    def tekst(self, a, b, t, f='mini', barwa=INK2, dx=0, dy=0, kotw='lm'):
        x, y = self.p(a, b); self.d.text((x + dx * SS, y + dy * SS), t, font=F[f], fill=barwa, anchor=kotw)


def tekst(d, x, y, t, f='maly', barwa=INK2, kotw='la'):
    d.text((x * SS, y * SS), t, font=F[f], fill=barwa, anchor=kotw)


def szer(d, t, f):
    return d.textlength(t, font=F[f]) / SS


def kreskowana(pole, b, barwa, podpis=None):
    x0, y = pole.p(pole.ox[0], b); x1 = pole.p(pole.ox[1], b)[0]
    while x0 < x1:
        pole.d.line([(x0, y), (min(x0 + 6 * SS, x1), y)], fill=barwa, width=int(1.5 * SS)); x0 += 10 * SS
    if podpis:
        pole.d.text((x1 + 6 * SS, y), podpis, font=F['mini'], fill=INK2, anchor='lm')


def okragla(krok):
    r = 10 ** math.floor(math.log10(krok))
    return next(r * m for m in (1, 2, 2.5, 5, 10) if r * m >= krok * .999)


def panel(obraz, x, y, w, h, ox, oy):
    """Osobna kartka panelu: co wychodzi poza ramkę, jest obcięte. Zwraca (Pole, funkcja wklejająca)."""
    kartka = Image.new('RGB', (int(w * SS), int(h * SS)), '#fafafa'); e = ImageDraw.Draw(kartka); G = Pole(e, 0, 0, w, h, ox, oy)

    def wklej():
        e.rectangle([0, 0, w * SS - 1, h * SS - 1], outline=SIATKA, width=SS); obraz.paste(kartka, (int(x * SS), int(y * SS)))
    return G, wklej


def lot_z_gory_i_z_boku(d, obraz, S, y):
    """Dwa rzuty lotu. Wysoki plan staje obok widoku z boku, szeroki nad nim. Zwraca y końca."""
    P = S['przebiegi']; K0 = P[0]['klatki']; w = SZER - 2 * MARG
    if S['rama'] == 'okret':
        return skrajnia_toru(d, S, y)
    poziom = S['os'] == 's'; A = K0['s'] if poziom else K0['bok']; B = K0['bok'] if poziom else K0['s']; ia, ib = (0, 1) if poziom else (1, 0)
    oczy = [o for p in P for o in p['klatki']['oko']]; oczyA, oczyB, oczyZ = [o[ia] for o in oczy], [o[ib] for o in oczy], [o[2] for o in oczy] + K0['z']
    wrog = S.get('wrog') or []; oczyA = oczyA + [q[ia] for q in wrog]; a0, a1 = min(A + oczyA) - 1200, max(A + oczyA) + 1200
    if poziom:
        a0, a1 = (a0 - 2500, a1) if A[-1] < A[0] else (a0, a1 + 2500)
    a0, a1 = (a0, a1) if a1 - a0 > 9000 else ((a0 + a1) / 2 - 4500, (a0 + a1) / 2 + 4500); m = a1 - a0
    miejsca = {}
    for p in P:
        for q in p['miejsca']:
            if q['luk']:
                miejsca.setdefault(q['id'], q)
    b0, b1 = min(B + oczyB + [q[ib] for q in wrog]) - 1200, max(B + oczyB) + 1200
    if poziom:
        b0, b1 = min(b0, -3000), max(b1, 3000); daleko = min(14500, max(6000, .5 * m)); d0, d1 = b0, b1
        for q in miejsca.values():
            if q['luk'][3] > -daleko:
                d0, d1 = min(d0, max(q['luk'][2] - 400, -daleko - 1500)), max(d1, min(q['luk'][3] + 400, 5200))
        b0, b1 = d0, d1
    obok = m / (b1 - b0) < 1.9; skala = max((b1 - b0) / 800, m / (w * .62)) if obok else max(m / w, (b1 - b0) / 760); wp = m / skala if obok else w; h = (b1 - b0) / skala
    if not obok:
        a0, a1 = (a0 + a1) / 2 - w * skala / 2, (a0 + a1) / 2 + w * skala / 2
    tekst(d, MARG, y, 'Z góry', 'nag', INK); tekst(d, MARG + 70, y + 2, f"{S['podpisOsi']} · u góry kosmos, u dołu miasto" if poziom else 'w prawo kosmos, km od osi kanału · w górę łuk ringu', 'maly'); y += 28
    G, wklejG = panel(obraz, MARG, y, wp, h, (a0, a1), (b0, b1)); R = (lambda s0, s1, u0, u1, *r: G.prostokat(s0, s1, u0, u1, *r)) if poziom else (lambda s0, s1, u0, u1, *r: G.prostokat(u0, u1, s0, s1, *r))
    if S.get('miasto'):
        R(a0 if poziom else b0, a1 if poziom else b1, -30000, -2160, '#f0ede6')
    if S['siatka']:
        q = S['siatka']; D = q['D']
        for j in range(q['ny']):
            for i in range(q['nx']):
                hh = q['w'][j * q['nx'] + i]
                if hh:
                    x0 = q['x0'] + i * D; bb = -2160 - (q['g0'] + j * D); c = int(224 - min(120, hh / 14)); R(x0, x0 + D, bb - D, bb, f'#{c:02x}{c:02x}{c:02x}')
    for s0, s1, u0, u1, z0, z1, n in S['pudla']:
        if z1 > -300 and z0 < 2600:
            R(s0, s1, u0, u1, '#e9e9e9' if z0 > 900 else SCIANA)
    if S['elipsa']:
        ex, eg, ea, eb = S['elipsa']; w1 = [(ex + ea * math.cos(t / 40 * math.pi), -2160 - (eg + eb * math.sin(t / 40 * math.pi))) for t in range(41)]; G.linia([(v[ia], v[ib]) for v in w1], INK2, 1.5, False)
    for u in (-1540, 1540):
        G.linia([(a0, u), (a1, u)] if poziom else [(u, b0), (u, b1)], '#8a8a8a', 1.5)
    zajete, podpisy = [], []
    for q in sorted(miejsca.values(), key=lambda q: -q['waga']):
        s0, s1, u0, u1, z0, z1 = q['luk']
        if not R(s0, s1, u0, u1, None, MIEJSCE, 1.5 if q['waga'] == 3 else 1):
            continue
        ca, cb = (s0, u1) if poziom else (u0, s1); ca, cb = max(a0, min(a1 - 130 * skala, ca)), max(b0 + 20 * skala, min(b1, cb)); x, yy = G.p(ca, cb); x += 6 * SS; yy += 10 * SS; sz = szer(d, q['nazwa'], 'mini') * SS; r = [x - 4, yy - 8 * SS, x + sz + 4, yy + 8 * SS]
        for _ in range(7):
            if all(r[2] < v[0] or r[0] > v[2] or r[3] < v[1] or r[1] > v[3] for v in zajete):
                break
            r[1] += 17 * SS; r[3] += 17 * SS; yy += 17 * SS
        else:
            continue
        if r[3] <= h * SS:
            zajete.append(r); podpisy.append((x, yy, q['nazwa'], INK if q['waga'] == 3 else INK2))
    # z boku: ta sama oś pozioma; wysokość powiększona najwyżej dwa razy
    z0, z1 = min(oczyZ + [-700]) - 300, max(oczyZ + [1200]) + 400; xv, wv = (MARG + wp + 60, w - wp - 60) if obok else (MARG, w); yv = y if obok else y + h + 58; sv = m / wv if obok else skala; av = (a0, a1); hmax = h if obok else 420; razy = min(2, hmax * sv / (z1 - z0)); hz = max(120, (z1 - z0) / sv * razy); z1 = z0 + hz * sv / razy
    V, wklejV = panel(obraz, xv, yv, wv, hz, av, (z0, z1))
    for s0, s1, u0, u1, q0, q1, n in S['pudla']:      # stoi tu to, co jest na drodze lotu i oka, a nie to, co mija się bokiem
        if poziom and u0 < 1480 and u1 > -1480 and (n.startswith('wieża') or min(abs(u0), abs(u1)) < 1100 or u0 < 0 < u1):
            V.prostokat(s0, s1, q0, q1, '#dedede')
        if not poziom and any(s0 - 400 < v < s1 + 400 for v in (B[0], B[len(B) // 3])) and (q0 > 900 or q1 < 0):
            V.prostokat(u0, u1, q0, q1, '#dedede')
    if poziom:
        V.linia([(a0, -712), (a1, -712)], '#8a8a8a', 1.5); V.tekst(a1, -712, 'krawędź kanału', dx=-8, dy=-9, kotw='rm')
    for t in range(math.ceil(z0 / 1000), math.floor(z1 / 1000) + 1):
        V.linia([(a0, t * 1000), (a1, t * 1000)], SIATKA, 1)
    n = len(A); chwile = [round((i + .5) / 9 * (n - 1)) for i in range(9)]
    for pole, okr, idx in ((G, B, ib), (V, K0['z'], 2)):
        pole.linia(list(zip(A, okr)), '#7a7a7a', 2.5, False)
        for p in P:
            pole.linia([(o[ia], o[idx]) for o in p['klatki']['oko']], BARWY[p['wariant']], 2, False)
        if wrog:
            pole.linia([(q[ia], q[idx]) for q in wrog], WROG, 2, False)
            for nr, i in enumerate(chwile):
                q = wrog[min(i, len(wrog) - 1)]; pole.kropka(q[ia], q[idx], 5, WROG); pole.tekst(q[ia], q[idx], str(nr + 1), dy=13, barwa=INK, kotw='mm')
        for nr, i in enumerate(chwile):
            for p in P:
                q = p['klatki']; o = q['oko'][i]; barwa = BARWY[p['wariant']]; oa, ob = o[ia], o[idx]; az = math.radians(q['az'][i]); pole.linia([(oa, ob), (A[i], okr[i])], JASNE[p['wariant']], 1.5, False)
                if pole is G:
                    dl = 60 * skala; v = (math.cos(az) * dl, math.sin(az) * dl); pole.linia([(oa, ob), (oa + v[ia], ob + v[ib])], barwa, 3, False)
                else:
                    kat = math.radians(q['kat'][i]); dl = 60 * sv; pole.linia([(oa, ob), (oa + math.cos(kat) * (math.cos(az) if poziom else math.sin(az)) * dl, ob + math.sin(kat) * dl)], barwa, 3, False)
                pole.kropka(oa, ob, 5, barwa)
            k = math.radians(K0['kurs'][i]); v = (math.cos(k), math.sin(k)); ka, kb = v[ia], v[ib]; x, yy = pole.p(A[i], okr[i]); r = 13 * SS
            if pole is G:
                pole.d.polygon([(x + (ka * c - kb * e) * r, yy - (kb * c + ka * e) * r) for c, e in ((1, 0), (-.8, .55), (-.45, 0), (-.8, -.55))], fill=INK)
            else:
                pole.kropka(A[i], okr[i], 4, INK)
            pole.tekst(A[i], okr[i], str(nr + 1), dx=0 if poziom else 16, dy=(-19 if pole is G else -14) if poziom else 0, barwa=INK, kotw='mm')
    for x, yy, t, barwa in podpisy:
        G.d.text((x, yy), t, font=F['mini'], fill=barwa, anchor='lm', stroke_width=2 * SS, stroke_fill='#fafafa')
    wklejG(); wklejV()
    tekst(d, xv, yv - 28, 'Z boku', 'nag', INK); tekst(d, xv + 70, yv - 26, f"{'wysokość bez powiększenia' if abs(razy - 1) < .06 else f'wysokość ×{razy:.1f}'.replace('.', ',')} · linia łączy okręt z okiem w tej samej chwili", 'maly')
    for x0, y0, ww, hh, pion in ((MARG, y, wp, h, False), (xv, yv, wv, hz, True)):
        krok = okragla(m / 9 if not (obok and not pion) else m / 5); G2 = Pole(d, x0, y0, ww, hh, (a0, a1), (z0, z1) if pion else (b0, b1))
        for t in range(math.ceil(a0 / krok), math.floor(a1 / krok) + 1):
            G2.tekst(t * krok, G2.oy[0], f'{t * krok / 1000:g} km', dy=12, kotw='mm')
        if pion:
            for t in range(math.ceil(z0 / 1000), math.floor(z1 / 1000) + 1):
                G2.tekst(a0, t * 1000, f'{t} km' if t else '0', dx=-6, kotw='rm')
    return (max(y + h, yv + hz) if obok else yv + hz) + 26


def skrajnia_toru(d, S, y):
    """Tor: oko w ramie okrętu, z góry i z boku, razem ze skrajnią."""
    w = (SZER - 2 * MARG - 40) / 2; h = 250; P = S['przebiegi']
    for nr, (tyt, idx, zakres, gran) in enumerate((('Z góry: oko względem okrętu', 1, (-1400, 1400), (-1000, 1000)), ('Z boku: wysokość oka nad osią toru', 2, (-700, 1900), (-450, 700)))):
        x = MARG + nr * (w + 40); tekst(d, x, y, tyt, 'nag', INK); G = Pole(d, x, y + 28, w, h, (-4600, 1400), zakres); G.ramka('#fafafa')
        for g in gran:
            kreskowana(G, g, INK2)
            G.tekst(-4600, g, f'skrajnia {g} m', dx=8, dy=-9)
        G.prostokat(-850, 850, -300 if idx == 1 else -110, 300 if idx == 1 else 200, INK)
        for p in P:
            oko = p['klatki']['oko']; G.linia([(o[0], o[idx]) for o in oko], BARWY[p['wariant']], 2.5)
            for i in range(0, len(oko), max(1, len(oko) // 9)):
                G.kropka(oko[i][0], oko[i][idx], 4, BARWY[p['wariant']])
        for t in range(-4, 2):
            G.tekst(t * 1000, zakres[0], f'{t} km', dy=12, kotw='mm')
    return y + 28 + h + 30


def kadry(d, obraz, S, y):
    """Co widzi gracz: linie kanału, obrys okrętu, obrysy ważnych miejsc. Po rzędzie na wariant."""
    asp = S['okno'][0] / S['okno'][1]; n = 6; w = (SZER - 2 * MARG - (n - 1) * 14) / n; h = w / asp
    tekst(d, MARG, y, 'Kadr gracza', 'nag', INK); tekst(d, MARG + 118, y + 2, 'cienkie linie: krawędzie kanału i tarasu · szary kształt: okręt · ramki: ważne miejsca, barwne są pokazane, szare zasłonięte albo ucięte', 'maly'); y += 28
    for p in S['przebiegi']:
        for i, K in enumerate(p['kadry'][:n]):
            x = MARG + i * (w + 14); plotno = Image.new('RGB', (int(w * SS), int(h * SS)), '#fafafa'); e = ImageDraw.Draw(plotno); q = lambda v: (v[0] * w * SS, v[1] * h * SS)
            for L in K['linie']:
                e.line([q(v) for v in L['p']], fill={'kanal': '#8a8a8a', 'tor': '#8a8a8a', 'taras': '#c9b78f'}.get(L['rodzaj'], '#cfcfcf'), width=SS)
            pod = []
            for m in K['miejsca']:
                w1 = [q(v) for v in m['p']]; widac = m['jest']; barwa = BARWY[p['wariant']] if widac else '#c4c4c4'
                if len(w1) > 2:
                    e.line(w1 + [w1[0]], fill=barwa, width=(2 if widac else 1) * SS)
                xs, ys = [v[0] for v in w1], [v[1] for v in w1]
                if widac:
                    pod.append((max(0, min(xs)), max(0, min(ys)), m['nazwa'], m['waga']))
            if len(K['okret']) > 2:
                e.polygon([q(v) for v in K['okret']], fill='#5c5c5c')
            uz = []
            for a, b, t, _ in sorted(pod, key=lambda q: -q[3])[:6]:
                sz = e.textlength(t, font=F['mini']); a = min(a, w * SS - sz - 8); b = max(2, min(b, h * SS - 18 * SS))
                while any(abs(b - v) < 15 * SS and not (a + sz < u or a > u + s2) for u, v, s2 in uz):
                    b += 15 * SS
                if b < h * SS - 14 * SS:
                    uz.append((a, b, sz)); e.rectangle([a, b, a + sz + 4 * SS, b + 15 * SS], fill='#fafafa'); e.text((a + 2 * SS, b), t, font=F['mini'], fill=INK)
            e.rectangle([0, 0, w * SS - 1, h * SS - 1], outline=BARWY[p['wariant']], width=SS); obraz.paste(plotno, (int(x * SS), int(y * SS))); tekst(d, x + 6, y + h - 20, f"{K['t']:.0f} s", 'mini', INK)
        y += h + 14
    return y + 8


def wykres(d, S, y, h, tytul, opis, zakres, serie, progi=(), jedn='', okret=None):
    x = MARG + LEWA; w = SZER - 2 * MARG - LEWA - PRAWA; T = S['przebiegi'][0]['klatki']['t']; tekst(d, MARG, y, tytul, 'nag', INK); tekst(d, MARG + szer(d, tytul, 'nag') + 12, y + 2, opis, 'maly'); y += 26
    G = Pole(d, x, y, w, h, (0, max(T[-1], 1)), zakres); krok = okragla((zakres[1] - zakres[0]) / 5)
    for t in range(math.ceil(zakres[0] / krok), math.floor(zakres[1] / krok) + 1):
        G.linia([(0, t * krok), (T[-1], t * krok)], SIATKA, 1); G.tekst(0, t * krok, f'{t * krok:g}{jedn}', dx=-8, kotw='rm')
    for v, n in progi:
        kreskowana(G, v, INK2, n)
    if okret:
        G.linia(list(zip(T, okret)), '#9a9a9a', 2)
    for p in S['przebiegi']:
        for klucz, g in serie:
            q = p['klatki'][klucz]
            if any(v is not None for v in q):
                G.linia(list(zip(p['klatki']['t'], q)), JASNE[p['wariant']] if klucz == 'przeswitGry' else BARWY[p['wariant']], g)
    return y + h + 16


def pasek_miejsc(d, S, y):
    x = MARG + LEWA; w = SZER - 2 * MARG - LEWA - PRAWA; T = S['przebiegi'][0]['klatki']['t'][-1]; P = S['przebiegi']; nazwy = {}
    for p in P:
        for m in p['miejsca']:
            nazwy.setdefault(m['id'], (m['waga'], m['nazwa'], m['t'][0]))
    rzedy = sorted(nazwy.items(), key=lambda q: (-q[1][0], q[1][2]))[:16]
    if not rzedy:
        return y
    tekst(d, MARG, y, 'Ważne miejsca w czasie', 'nag', INK); lx = MARG + 210
    for p in P:
        for barwa, t in ((BARWY[p['wariant']], 'w kadrze'), (JASNE[p['wariant']], 'wystarczyłby obrót do 25°')):
            d.rectangle([lx * SS, (y + 4) * SS, (lx + 22) * SS, (y + 16) * SS], fill=barwa); podpis = t if len(P) == 1 else f"{NAZWY[p['wariant']]}: {t}"; tekst(d, lx + 28, y + 1, podpis, 'maly'); lx += 44 + szer(d, podpis, 'maly')
    d.rectangle([lx * SS, (y + 4) * SS, (lx + 22) * SS, (y + 16) * SS], fill='#e2e2e2'); tekst(d, lx + 28, y + 1, 'obok, ale poza kadrem', 'maly'); y += 28
    wys = 16 if len(P) == 1 else 20; dt = .2
    for id_, (waga, nazwa, _) in rzedy:
        while szer(d, nazwa, 'maly') > LEWA - 12:
            nazwa = nazwa.rstrip('…')[:-1].rstrip() + '…'
        tekst(d, MARG, y, nazwa, 'maly', INK if waga == 3 else INK2)
        for nr, p in enumerate(P):
            m = next((q for q in p['miejsca'] if q['id'] == id_), None)
            if not m:
                continue
            h = (wys - 2 * (len(P) - 1)) / len(P); y0 = y + 2 + nr * (h + 2)
            for t, v, o in zip(m['t'], m['jest'], m['obrot']):
                barwa = BARWY[p['wariant']] if v else JASNE[p['wariant']] if o else '#e2e2e2'; a = x + t / T * w; d.rectangle([a * SS, y0 * SS, (min(x + w, a + dt / T * w)) * SS + 1, (y0 + h) * SS], fill=barwa)
            ile = len(m['t']) / 5
            if len(P) == 1 or nr == len(P) - 1:
                zb = [next((sum(q['jest']) / 5 for q in r['miejsca'] if q['id'] == id_), 0) for r in P]; tekst(d, x + w + 8, y + 1, f"{' / '.join(f'{z:.0f}' for z in zb)} z {ile:.0f} s", 'maly')
        y += wys + 8
    return y + 8


def rysuj(plik):
    S = json.load(open(plik, encoding='utf-8'))
    if 'przebiegi' not in S:
        return None                          # tabela.json, nie scena
    P = S['przebiegi']; obraz = Image.new('RGB', (SZER * SS, 3200 * SS), TLO); d = ImageDraw.Draw(obraz); y = 34
    tekst(d, MARG, y, S['opis'], 'tytul', INK); y += 44; x = MARG
    d.polygon([((x + 20) * SS, (y + 11) * SS), ((x + 2) * SS, (y + 4) * SS), ((x + 7) * SS, (y + 11) * SS), ((x + 2) * SS, (y + 18) * SS)], fill=INK); tekst(d, x + 28, y, f"{S['okret']} (cyfry 1–9: te same chwile)" if S['rama'] == 'ring' else S['okret'], 'opis'); x += 50 + szer(d, f"{S['okret']} (cyfry 1–9: te same chwile)", 'opis')
    for p in P:
        d.ellipse([x * SS, (y + 6) * SS, (x + 12) * SS, (y + 18) * SS], fill=BARWY[p['wariant']]); t = NAZWY[p['wariant']] + ': oko i kierunek patrzenia'; tekst(d, x + 20, y, t, 'opis'); x += 44 + szer(d, t, 'opis')
    if S.get('wrog'):
        d.ellipse([x * SS, (y + 6) * SS, (x + 12) * SS, (y + 18) * SS], fill=WROG); tekst(d, x + 20, y, 'wróg', 'opis')
    y += 34
    for p in P:
        L = p['liczby']; braki = [o['slowo'] for o in L['ocena']]; t = ('Poza progami: ' + '; '.join(braki)) if braki else 'Mieści się w progach.'; t = (NAZWY[p['wariant']].capitalize() + '. ' if len(P) > 1 else '') + t
        slowa, linia = t.split(' '), ''
        for s in slowa:
            if szer(d, linia + ' ' + s, 'maly') > SZER - 2 * MARG:
                tekst(d, MARG, y, linia, 'maly', INK); y += 20; linia = s
            else:
                linia = (linia + ' ' + s).strip()
        tekst(d, MARG, y, linia, 'maly', INK); y += 24
    y = lot_z_gory_i_z_boku(d, obraz, S, y + 8); y = kadry(d, obraz, S, y + 4)
    K = P[0]['klatki']; pr = S['progi']; naj = max([abs(v) for p in P for v in p['klatki']['w']] + [abs(v) for v in K['wOkretu']] + [14]); z = min(naj * 1.1, 70)
    y = wykres(d, S, y, 120, 'Tempo obrotu [°/s]', 'szara linia: okręt' + (', wykres ucięty na 70°/s' if naj * 1.1 > 70 else ''), (-z, z), [('w', 2)], okret=K['wOkretu'])
    od = max([abs(v) for p in P for v in p['klatki']['odDziobu']] + [30]); od = min(180, od * 1.08)
    y = wykres(d, S, y, 105, 'Kamera od dziobu [°]', 'dodatnie w lewo', (-od, od), [('odDziobu', 2)], [(25, '25° (umowa)'), (-25, '')])
    if S['rama'] == 'ring':
        y = wykres(d, S, y, 95, 'Górna krawędź kadru nad horyzontem [°]', 'co stoi wyżej, tego gracz nie widzi', (-45, 45), [('gora', 2)], [(0, 'horyzont')])
    y = wykres(d, S, y, 105, 'Najmniejszy odstęp oka od ścian [m]', 'z bliską płaszczyzną rzutu; jasna linia: `przeswitOka` z gry (liczy do 800 m)', (-300, 1500), [('przeswitGry', 3), ('przeswit', 2)], [(0, 'ściana')])
    T = K['t'][-1]; x0 = MARG + LEWA; w = SZER - 2 * MARG - LEWA - PRAWA; krok = okragla(T / 10)
    for t in range(0, int(T / krok) + 1):
        tekst(d, x0 + t * krok / T * w, y - 12, f'{t * krok:g} s', 'mini', INK2, 'ma')
    y = pasek_miejsc(d, S, y + 14)
    cel = obraz.crop((0, 0, SZER * SS, int((y + 20) * SS))).resize((SZER, int(y + 20)), Image.LANCZOS); wy = os.path.splitext(plik)[0] + '.png'; cel.save(wy, optimize=True); return wy


if __name__ == '__main__':
    for p in sys.argv[1:]:
        rysuj(p)
