# Rysuje planszę osiedli z JSON-a (`plansza-osiedli.mjs`): panele z góry, wygładzanie 3x. Usuwa JSON po sobie.
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

wej, wyj = sys.argv[1], sys.argv[2]
W = json.load(open(wej, encoding='utf-8'))
S = 3
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), n)
TLO = (244, 242, 236)
STREFA = {'mieszkaniowa': (203, 222, 184), 'handlowa': (224, 223, 216), 'biurowa': (224, 223, 216), 'przemyslowa': (214, 208, 196)}
DOM = {'mieszkaniowa': ((226, 219, 205), (150, 128, 96)), 'handlowa': ((198, 215, 238), (84, 114, 160)), 'biurowa': ((221, 208, 234), (124, 94, 156)), 'przemyslowa': ((233, 207, 154), (164, 124, 54))}
GRUNT = {'sciezka': (222, 218, 206), 'plac_zabaw': (96, 176, 170), 'plac_kamien': (212, 200, 180), 'boisko': (206, 138, 96), 'rabata': (222, 160, 176)}
ULICA, CHODNIK, JEZDNIA, OS_CH, OS_J = (232, 230, 223), (205, 202, 194), (96, 99, 107), (236, 233, 224), (134, 138, 148)
kol = W['kolumny']
r0 = W['panele'][0]['ramka']
prop = (r0[3] - r0[1]) / (r0[2] - r0[0])
pw = {1: 2400, 2: 1180, 4: 760}[kol]
ph = int(pw * prop)
lewo, gora, odst = (150 if W['wiersze'] else 24), 96 + (40 if W['naglowki'] else 0), 16
nw = (len(W['panele']) + kol - 1) // kol
szer, wys = lewo + kol * pw + (kol - 1) * odst + 24, gora + nw * (ph + odst + (34 if W['panele'][0]['tytul'] else 0)) + 60
obraz = Image.new('RGB', (szer, wys), TLO)
rys = ImageDraw.Draw(obraz)
rys.text((lewo, 24), W['tytul'], font=F(38, True), fill=(40, 42, 48))
for i, n in enumerate(W['naglowki']):
    rys.text((lewo + i * (pw + odst), 88), n, font=F(25, True), fill=(40, 42, 48) if i % 2 else (120, 90, 70))
for i, p in enumerate(W['panele']):
    k, w = i % kol, i // kol
    x, y = lewo + k * (pw + odst), gora + w * (ph + odst + (34 if p['tytul'] else 0))
    if p['tytul']:
        rys.text((x, y - 2), p['tytul'], font=F(24, True), fill=(40, 42, 48)); y += 34
    img = Image.new('RGB', (pw * S, ph * S), ULICA)
    d = ImageDraw.Draw(img)
    a, b, c, e = p['ramka']
    sk = min(pw / (c - a), ph / (e - b)) * S
    ox, oy = (pw * S - (c - a) * sk) / 2 - a * sk, (ph * S - (e - b) * sk) / 2 + e * sk
    T = lambda q: (q[0] * sk + ox, oy - q[1] * sk)
    def linia(P, szer, barwa):
        Q = [T(q) for q in P]
        g = max(1, round(szer * sk))
        d.line(Q, fill=barwa, width=g, joint='curve')
        if g > 4:
            for q in Q: d.ellipse((q[0] - g / 2, q[1] - g / 2, q[0] + g / 2, q[1] + g / 2), fill=barwa)
    kolo = lambda x0, y0, r, barwa: d.ellipse((x0 * sk + ox - r * sk, oy - y0 * sk - r * sk, x0 * sk + ox + r * sk, oy - y0 * sk + r * sk), fill=barwa)
    for u in p['ulice']: linia(u['p'], u['pas'], CHODNIK)
    for u in p['ulice']: linia(u['p'], u['jezdnia'], JEZDNIA)
    # warstwami przez wszystkie strefy: droga jednej strefy bywa na ziemi drugiej
    for s in p['strefy']:
        for q in s['obrys']: d.polygon([T(v) for v in q], fill=STREFA[s['typ']])
        for q in s['dziury']: d.polygon([T(v) for v in q], fill=ULICA)
        for g in s['grunt']: d.polygon([T(g[1:3]), T(g[3:5]), T(g[5:7])], fill=GRUNT.get(g[0], (222, 218, 206)))
    for s in p['strefy']:
        for r in s['drogi']: linia(r['p'], r['szer'] + 2 * r['chodnik'], OS_CH)
        for q in s['place']: kolo(q[0], q[1], q[2] + 1.5, OS_CH)
        for r in s['dojscia']: linia(r['p'], r['szer'], (190, 188, 184) if r['co'] == 'auto' else OS_CH)
    for s in p['strefy']:
        for r in s['drogi'] + s['wjazdy']: linia(r['p'], r['szer'], OS_J)
        for q in s['place']: kolo(q[0], q[1], q[2], OS_J)
    for s in p['strefy']:
        for q in s['budynki']:
            Q = [T(v) for v in q]
            d.polygon([(v[0] + 1.6 * sk, v[1] + 1.8 * sk) for v in Q], fill=tuple(int(v * 0.72) for v in STREFA[s['typ']]))
    for s in p['strefy']:
        wyp, obr = DOM[s['typ']]
        for q in s['budynki']:
            Q = [T(v) for v in q]
            d.polygon(Q, fill=wyp)
            d.line(Q + [Q[0]], fill=obr, width=max(2, round(0.9 * sk)), joint='curve')
        for t in s['drzewa']: kolo(t[0], t[1], t[2], (104, 150, 92))
    obraz.paste(img.resize((pw, ph), Image.LANCZOS), (x, y))
    # podpisy: kreska od miejsca do napisu na jasnym tle
    for o in p.get('opisy', []):
        a1, b1 = T(o['p']), T(o['o'])
        a1, b1 = (x + a1[0] / S, y + a1[1] / S), (x + b1[0] / S, y + b1[1] / S)
        rys.line((*a1, *b1), fill=(178, 60, 40), width=4)
        rys.ellipse((a1[0] - 9, a1[1] - 9, a1[0] + 9, a1[1] + 9), fill=(178, 60, 40))
        f, t = F(28, True), '\n'.join(o['t'])
        q = rys.multiline_textbbox(b1, t, font=f, anchor='mm', align='center')
        rys.rounded_rectangle((q[0] - 14, q[1] - 9, q[2] + 14, q[3] + 11), 8, fill=(255, 253, 248), outline=(178, 60, 40), width=3)
        rys.multiline_text(b1, t, font=f, fill=(40, 42, 48), anchor='mm', align='center')
    rys.rectangle((x, y, x + pw, y + ph), outline=(190, 186, 176))
for i, n in enumerate(W['wiersze']):
    y = gora + i * (ph + odst) + ph / 2
    rys.text((lewo - 14, y), n, font=F(20, True), fill=(40, 42, 48), anchor='rm')
# podziałka 100 m
m = 100 * min(pw / (r0[2] - r0[0]), ph / (r0[3] - r0[1]))
rys.line((lewo, wys - 34, lewo + m, wys - 34), fill=(40, 42, 48), width=4)
rys.text((lewo + m + 12, wys - 50), '100 m', font=F(20), fill=(40, 42, 48))
obraz.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(wyj, optimize=True)
os.remove(wej)
print(wyj, obraz.size, os.path.getsize(wyj) // 1024, 'kB')
