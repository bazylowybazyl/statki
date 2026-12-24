# PLANSZA SYLWETEK: wszystkie budynki miasta rozrywki w jednej skali, z opisem. Najpierw obrazy ze studia, potem ten skrypt (zwykły Python z Pillow):
#   "$B" -b --factory-startup --python-exit-code 1 --python wspolne_studio.py -- sylwetki=1 pora=zloty
#   python scripts/blender/tor21/koncepcje/rozrywka-budynki/plansza_sylwetek.py [pora] [plik wynikowy]
import ast
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

TU = Path(__file__).resolve().parent
REPO = next(p for p in TU.parents if (p / '.git').exists())
KAT = REPO / '.tmp/blender/tor21/rozrywka-budynki/sylwetki'
PORA = sys.argv[1] if len(sys.argv) > 1 else 'zloty'
WY = Path(sys.argv[2]) if len(sys.argv) > 2 else REPO / '.tmp/blender/tor21/rozrywka-budynki/plansza-sylwetek.png'
W, M, SK = 3840, 96, .72
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('seguisb.ttf' if b else 'segoeui.ttf'), n)
BARWY = dict(kasyna=(255, 106, 82), hotele=(255, 205, 128), nabrzeze=(86, 214, 222), polswiatek=(226, 92, 196))
NAZWY = dict(kasyna='KASYNA', hotele='HOTELE I WILLE', nabrzeze='NABRZEŻE', polswiatek='PÓŁŚWIATEK')
RZEDY = (('wachlarz', 'lodzik', 'wir', 'zagiel', 'perla', 'kaskada'), ('fala', 'manta', 'oko', 'grzywacz', 'meduza', 'bukszpryt'), ('cien', 'stepka', 'podszewka', 'skrytka', 'siec', 'lisc', 'krople'))


def lista():
    """`LISTA` z bryly_miasta.py bez wczytywania Blendera."""
    for q in ast.parse((TU / 'bryly_miasta.py').read_text(encoding='utf-8')).body:
        if isinstance(q, ast.Assign) and getattr(q.targets[0], 'id', '') == 'LISTA': return {ast.literal_eval(k): [ast.literal_eval(e) for e in v.elts[1:]] for k, v in zip(q.value.keys, q.value.values)}


def znak(d, x, y, jedyny, c):
    """Koło — jedyny w mieście, romb — powtarzalny. Rysowane, bo w kroju pisma tych znaków brakuje."""
    if jedyny: d.ellipse((x - 8, y - 8, x + 8, y + 8), c)
    else: d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], c)


def zawin(d, t, f, szer):
    wyn, w_ = [], ''
    for s in t.split():
        if w_ and d.textlength(w_ + ' ' + s, f) > szer: wyn.append(w_); w_ = s
        else: w_ = (w_ + ' ' + s).strip()
    return wyn + [w_]


def main():
    L, O = lista(), json.loads((KAT / 'opis.json').read_text(encoding='utf-8')); im = {i: Image.open(KAT / f'{i}-{PORA}.png').convert('RGBA') for r in RZEDY for i in r}; im['lisc'] = im['lisc'].crop((0, 0, round(236 * SK * 4), im['lisc'].height))
    gora = [max(im[i].height + O[i]['dol'] * O[i]['px'] for i in r) for r in RZEDY]; dol = [max(-O[i]['dol'] * O[i]['px'] for i in r) for r in RZEDY]; y, poz = 250, []
    for g, d in zip(gora, dol): y += g + 26; poz.append(y); y += max(d, 14) + 236
    H = int(y + 40); t = np.linspace(0, 1, H)[:, None, None]; tlo = np.array((14, 20, 34)) * (1 - t) + np.array((30, 36, 52)) * t; P = Image.fromarray(np.broadcast_to(tlo, (H, W, 3)).astype(np.uint8)).convert('RGBA'); d = ImageDraw.Draw(P)
    d.text((M, 54), 'MIASTO ROZRYWKI · sylwetki budynków w jednej skali', (246, 242, 232), F(58, True)); d.text((M, 134), 'Widok od wody, bryły wstępne; Hotel „Perła” to gotowy budynek wzorcowy. Wymiary: szerokość × głębokość × wysokość w metrach.', (168, 178, 192), F(30))
    x = M
    for k, c in BARWY.items(): d.ellipse((x, 196, x + 22, 218), c); d.text((x + 34, 186), NAZWY[k], (220, 222, 224), F(28, True)); x += 70 + d.textlength(NAZWY[k], F(28, True))
    znak(d, x + 34, 206, True, (168, 178, 192)); d.text((x + 54, 186), 'jedyny w mieście', (168, 178, 192), F(28)); znak(d, x + 306, 206, False, (168, 178, 192)); d.text((x + 328, 186), 'powtarzalny, z odmianami', (168, 178, 192), F(28))
    for n, (r, y0) in enumerate(zip(RZEDY, poz)):
        for h in range(500, int(gora[n] / SK) + 1, 500):                    # linie wysokości
            yy = y0 - h * SK; [d.line((a, yy, a + 10, yy), (70, 80, 100), 2) for a in range(M, W - M, 26)]; d.text((W - M - 4, yy - 36), f'{h} m', (118, 130, 150), F(26), anchor='ra')
        szer = sum(im[i].width for i in r); od = (W - 2 * M - szer) / max(1, len(r) - 1); x = M; d.line((M - 40, y0, W - M + 40, y0), (96, 108, 128), 3)
        if n == 2: d.rectangle((M - 40, y0 + 3, W - M + 40, y0 + dol[n] + 8), (22, 25, 34)); d.text((W - M + 26, y0 + dol[n] - 34), 'pod bulwarem', (118, 130, 150), F(24), anchor='ra')
        for i in r:
            nazwa, zesp, rola, wym, syl = L[i]; q = im[i]; P.alpha_composite(q, (round(x), round(y0 - q.height - O[i]['dol'] * O[i]['px']))); c = BARWY[zesp]; sr = x + q.width / 2; ty = y0 + max(dol[n], 14) + 20; pole = q.width + od * .82; lewo = max(M - 40, min(sr - pole / 2, W - M + 40 - pole)); sr = lewo + pole / 2
            f = F(32, True)
            while d.textlength(nazwa, f) > pole and f.size > 22: f = F(f.size - 1, True)
            d.text((sr, ty), nazwa, (246, 242, 232), f, anchor='ma'); tx = wym + ' m'; f2 = F(24)
            while d.textlength(tx, f2) + 34 > pole and f2.size > 17: f2 = F(f2.size - 1)
            sz = d.textlength(tx, f2); d.text((sr + 14, ty + 46), tx, c, f2, anchor='ma'); znak(d, sr - sz / 2 - 6, ty + 63, rola == 'dominanta', c)
            for k, w_ in enumerate(zawin(d, syl, F(23), max(pole, 210))[:4]): d.text((sr, ty + 82 + k * 29), w_, (168, 178, 192), F(23), anchor='ma')
            if i in ('lisc', 'krople'): d.text((sr, y0 - q.height - O[i]['dol'] * O[i]['px'] - 44), f'powiększone {O[i]["px"] / SK:g} ×'.replace('.', ','), (255, 205, 128), F(26, True), anchor='ma')
            x += q.width + od
    y = H - 62; d.line((M, y, M + 1698 * SK, y), (150, 162, 182), 6); d.text((M + 1698 * SK + 20, y - 20), 'Atlas, okręt gracza: 1698 m', (190, 198, 210), F(28)); [d.line((a, y - 12, a, y + 12), (150, 162, 182), 4) for a in (M, M + 1698 * SK)]
    WY.parent.mkdir(parents=True, exist_ok=True); P.convert('RGB').save(WY); print(WY, P.size)


main()
