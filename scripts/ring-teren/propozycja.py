# Podpisy i ramka rysunku z propozycją układu lądu. Mapy maluje propozycja.mjs.
import json
from PIL import Image, ImageDraw, ImageFont
K = '.tmp/teren-ringu/uklad/'; M = json.load(open(K + 'miary.json', encoding='utf8')); S, H, R, N = M['SZER'], M['WYS'], M['RZAD'], M['RZEDOW']
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), n)
LEWY, PAS, RZ = 150, 74, H + 74
GLOWA = 178; BLOK = 128 + N * RZ + 20
A = Image.new('RGB', (S + LEWY + 60, GLOWA + 2 * BLOK + 190), (246, 244, 239)); D = ImageDraw.Draw(A); INK = (32, 36, 42); SZ = (96, 100, 108)
D.text((LEWY, 26), 'Ląd ringu Terra Novy: dwie propozycje układu', font=F(52, True), fill=INK)
D.text((LEWY, 96), 'Rozwinięty pas 42 229 × 145 km w sześciu rzędach. W poprzek powiększony 3,4 raza. Kolejne rzędy łączą się końcami. U góry krawędź portu, u dołu krawędź z murem.', font=F(27), fill=SZ)
SWIATLO = [(0, 4374, 'z'), (4374, 6556, 's'), (6556, 23307, 'n'), (23307, 25489, 's'), (25489, 42230, 'z')]
BARWA = {'s': (242, 178, 44), 'n': (38, 46, 74), 'z': (120, 164, 206)}
def xy(s, d, y0):
    k = min(N - 1, int(s // R)); return LEWY + (s - k * R) / R * S, y0 + k * RZ + (1 - d / 145.7) * H, k
def podpis(x, y, t, f, fill=(255, 255, 255), ob=(20, 24, 30), kotwica='mm'):
    # Podpis zostaje w granicach swojego rzędu.
    w = D.textlength(t, font=f); l = {'m': x - w / 2, 'l': x, 'r': x - w}[kotwica[0]]
    x += max(0, LEWY + 10 - l) - max(0, l + w - LEWY - S + 10)
    D.text((x, y), t, font=f, fill=fill, stroke_width=3, stroke_fill=ob, anchor=kotwica)
OPISY = {
 'A': ('A. Jedno pasmo gór wzdłuż dolnej krawędzi, cztery morza', 'Układ jak dziś, tylko większy: góry zawsze z jednej strony toru, niziny i wody z drugiej. Łatwo się zorientować, krajobraz zmienia się łagodnie.',
   [(4735, 24, 'masyw 7,8 km'), (5030, 76, 'morze'), (10100, 82, 'ocean nocny'), (13100, 20, 'góry'), (19750, 24, 'najwyższe góry'), (24750, 72, 'morze w Słońcu'), (28000, 74, 'dolina między górami'), (31200, 26, 'góry'), (35500, 82, 'ocean pod pełnią Ziemi'), (39450, 22, 'góry'),
    (7800, 96, 'pojezierze'), (17200, 96, 'pojezierze'), (22150, 98, 'jeziora'), (40780, 60, 'pojezierze'), (3600, 96, 'rolnictwo'), (26200, 60, 'rolnictwo'), (38200, 98, 'rolnictwo'), (32700, 96, 'lasy'), (21000, 96, 'lasy')]),
 'B': ('B. Osobne krainy przedzielone górami w poprzek, dwa oceany od krawędzi do krawędzi', 'Co kilka tysięcy kilometrów tor wpada w przełęcz i wyjeżdża do innej krainy: nizina, ocean z wyspami, wyżyna, pojezierze. Mocniejsze zmiany w czasie jazdy.',
   [(4735, 24, 'masyw 7,8 km'), (5030, 76, 'morze'), (6900, 34, 'góry w poprzek'), (10350, 84, 'ocean z wyspami'), (13300, 36, 'góry w poprzek'), (15600, 74, 'wyżyna'), (16950, 36, 'góry w poprzek'), (19900, 34, 'góry'), (21500, 54, 'morze przybrzeżne'), (26300, 34, 'góry w poprzek'), (28150, 74, 'dolina między górami'), (30000, 36, 'góry'), (34350, 86, 'wielki ocean z archipelagami'), (38500, 34, 'góry w poprzek'),
    (18500, 98, 'pojezierze'), (24000, 98, 'jeziora'), (40250, 42, 'pojezierze'), (3600, 96, 'rolnictwo'), (25300, 60, 'rolnictwo')])}
for nr, (kod, (tyt, opis, napisy)) in enumerate(OPISY.items()):
    g = GLOWA + nr * BLOK; D.line((LEWY, g - 8, LEWY + S, g - 8), fill=(190, 186, 176), width=2)
    D.text((LEWY, g + 4), tyt, font=F(38, True), fill=INK); D.text((LEWY, g + 56), opis, font=F(25), fill=SZ)
    y0 = g + 118; mapa = Image.open(K + kod + '.png')
    for k in range(N):
        y = y0 + k * RZ; A.paste(mapa.crop((0, k * H, S, (k + 1) * H)), (LEWY, y)); D.rectangle((LEWY, y, LEWY + S, y + H), outline=(60, 62, 66), width=2)
        for a, b, c in SWIATLO:      # pasek światła pod mapą
            u, v = max(a, k * R), min(b, (k + 1) * R)
            if u < v: D.rectangle((LEWY + (u - k * R) / R * S, y + H + 4, LEWY + (v - k * R) / R * S, y + H + 15), fill=BARWA[c])
        for km in range(int(k * R // 1000 + 1) * 1000, int((k + 1) * R) + 1, 1000):
            x = LEWY + (km - k * R) / R * S; D.line((x, y + H + 4, x, y + H + 22), fill=INK, width=2); D.text((x, y + H + 24), f'{km:,}'.replace(',', ' ') + (' km' if km % 5000 == 0 else ''), font=F(20), fill=SZ, anchor='mt')
        x0, yt = LEWY, y + (1 - 75 / 145.7) * H
        for i in range(0, S, 22): D.line((x0 + i, yt, min(x0 + i + 13, LEWY + S), yt), fill=(255, 255, 255), width=3)
        D.text((LEWY - 14, y + 4), 'port', font=F(19), fill=SZ, anchor='rt'); D.text((LEWY - 14, yt), 'kolej', font=F(19), fill=SZ, anchor='rm'); D.text((LEWY - 14, y + H - 4), 'mur', font=F(19), fill=SZ, anchor='rb')
    for s, d, t in napisy: x, y, k = xy(s, d, y0); podpis(x, y, t, F(25, True))
    # stałe miejsca
    x, y, _ = xy(0, 145.7, y0); x2 = LEWY + 1623 / R * S; D.rectangle((x, y - 7, x2, y + 11), fill=(226, 226, 230), outline=INK, width=2); podpis((x + x2) / 2, y + 32, 'port i Palma Nova', F(24, True))
    x, y, _ = xy(2040, 55, y0); r = 20 / R * S; D.ellipse((x - 11, y - 24, x + 11, y + 24), outline=(255, 120, 40), width=5); podpis(x - 20, y - 6, 'rondo', F(22, True), (255, 214, 170), kotwica='rm')
    for s, t in ((2060, 'przełęcz'), (2470, 'powrót')): x, y, _ = xy(s, 0, y0); D.polygon((x - 11, y, x + 11, y, x, y - 24), fill=(255, 120, 40)); podpis(x + (-8 if s < 2100 else 16), y - 16, t, F(22, True), (255, 214, 170), kotwica='rm' if s < 2100 else 'lm')
    for m in M['MIASTA']:      # miasto w skali: cała szerokość obręczy, 120 km wzdłuż obwodu
        x, y, _ = xy(m['s'] - m['pol'], 145.7, y0); x2 = x + 2 * m['pol'] / R * S; napis = 'miasto: ' + m['nazwa'] + (', tu zaczyna się gra' if m['id'] == 'wojsko' else '')
        nakl = Image.new('RGBA', (int(x2 - x), H), (214, 40, 60, 105)); A.paste(nakl, (int(x), int(y)), nakl); D.rectangle((x, y, x2, y + H), outline=(214, 40, 60), width=5)
        w = D.textlength(napis, font=F(27, True)); prawo = x2 + 14 + w < LEWY + S - 10
        podpis(x2 + 14 if prawo else x - 14, y + H * .30, napis, F(27, True), (255, 255, 255), (150, 16, 34), 'lm' if prawo else 'rm')
y = GLOWA + 2 * BLOK + 14; x = LEWY; D.line((LEWY, y - 14, LEWY + S, y - 14), fill=(190, 186, 176), width=2)
for c, t in ((BARWA['s'], 'pasek: Słońce nisko nad lądem'), (BARWA['z'], 'pasek: światło Ziemi, najjaśniej przy km 36 000'), (BARWA['n'], 'pasek: noc, najciemniej przy km 14 900')):
    D.rectangle((x, y + 10, x + 46, y + 30), fill=c); D.text((x + 58, y + 20), t, font=F(25), fill=INK, anchor='lm'); x += 90 + D.textlength(t, font=F(25))
x = LEWY; y += 52
for c, t in (((40, 90, 140), 'woda'), ((148, 128, 106), 'góry'), ((244, 247, 250), 'śnieg'), ((204, 184, 102), 'pola uprawne'), ((64, 98, 58), 'las'), ((134, 148, 88), 'łąki'), ((214, 40, 60), 'miasto 120 × 150 km, w skali')):
    D.rectangle((x, y + 8, x + 40, y + 34), fill=c, outline=(120, 120, 120)); D.text((x + 52, y + 21), t, font=F(25), fill=INK, anchor='lm'); x += 86 + D.textlength(t, font=F(25))
D.text((LEWY, y + 54), 'Biała przerywana linia to główny tor kolei. Miejsca miast można jeszcze przesunąć. Odcinek wzorcowy (km 4600–5150) jest już w grze i wygląda tak samo w obu wariantach.', font=F(25), fill=SZ)
A.save('.tmp/teren-ringu/uklad-ringu.png'); print(A.size)
