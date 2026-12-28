# Przekrój profilu toru głównego przez cały ring, w ośmiu rzędach.
import json, sys
from PIL import Image, ImageDraw, ImageFont
P = json.load(open('.tmp/teren-ringu/uklad/profil.json', encoding='utf8')); N = len(P['km']); RZ, S, H, LEWY = 8, 2400, 250, 120
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if b else 'segoeui.ttf'), n)
A = Image.new('RGB', (S + LEWY + 50, 150 + RZ * (H + 62) + 70), (246, 244, 239)); D = ImageDraw.Draw(A); INK, SZ = (32, 36, 42), (96, 100, 108)
D.text((LEWY, 22), 'Wysokość toru głównego dookoła ringu', font=F(46, True), fill=INK)
D.text((LEWY, 84), 'Przekrój wzdłuż szyny, wysokość powiększona ok. 120 razy. Tor idzie nisko nad równiną, wyżej nad wodą, a góry i miasta przechodzi tunelem.', font=F(25), fill=SZ)
KOL = N // RZ; OB = 42229.288; y_ = lambda h, y0: y0 + H - (h + 2600) / 10400 * H
for r in range(RZ):
    y0 = 140 + r * (H + 62); a0, a1 = r * OB / RZ, (r + 1) * OB / RZ; x_ = lambda km: LEWY + (km - a0) / (a1 - a0) * S
    D.rectangle((LEWY, y0, LEWY + S, y0 + H), fill=(226, 234, 242))
    for h in (0, 2000, 4000, 6000): D.line((LEWY, y_(h, y0), LEWY + S, y_(h, y0)), fill=(204, 212, 220)); D.text((LEWY - 10, y_(h, y0)), f'{h // 1000} km' if h else '0', font=F(18), fill=SZ, anchor='rm')
    I = range(r * KOL, (r + 1) * KOL)
    D.polygon([(LEWY, y0 + H)] + [(x_(P['km'][i]), y_(P['grunt'][i], y0)) for i in I] + [(LEWY + S, y0 + H)], fill=(150, 136, 112))
    for i in I:
        if P['woda'][i] is not None: x = x_(P['km'][i]); D.line((x, y_(P['woda'][i], y0), x, y_(P['grunt'][i], y0) + 1), fill=(42, 110, 168), width=2)
    pop = None
    wT = lambda km: next((t for t in P['tunele'] if t[0] <= km * 1000 <= t[1]), None)
    for i in I:
        q = (x_(P['km'][i]), y_(P['tor'][i], y0)); t = wT(P['km'][i])
        if pop: D.line((*pop, *q), fill=(214, 40, 60) if t and t[2] == 'miasto' else (255, 196, 40) if t else (20, 24, 30), width=6 if t else 4)
        pop = q
    for t in P['tunele']:
        for km in t[:2]:
            if a0 <= km / 1000 < a1: x = x_(km / 1000); i = min(N - 1, int(km / 1000 / OB * N)); y = y_(P['tor'][i], y0); D.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, 255, 255), outline=INK, width=2)
    for m in P['miasta']:
        if a0 <= m['s'] < a1: x = x_(m['s']); D.text((x, y0 + 8), 'miasto: ' + m['nazwa'], font=F(21, True), fill=(170, 20, 40), anchor='mt'); D.line((x_(m['s'] - 60), y0 + 36, x_(m['s'] + 60), y0 + 36), fill=(170, 20, 40), width=4)
    if a0 <= 2040 < a1: D.text((x_(2040), y0 + 44), 'rondo, tor przechodzi pod nim', font=F(18), fill=SZ, anchor='mt')
    D.rectangle((LEWY, y0, LEWY + S, y0 + H), outline=(110, 112, 116), width=2)
    for km in range((int(a0) // 500 + 1) * 500, int(a1) + 1, 500): x = x_(km); D.line((x, y0 + H, x, y0 + H + 8), fill=INK, width=2); D.text((x, y0 + H + 10), f'{km:,}'.replace(',', ' ') + (' km' if km % 2500 == 0 else ''), font=F(19), fill=SZ, anchor='mt')
x, y = LEWY, 150 + RZ * (H + 62) + 14
for c, t in (((20, 24, 30), 'tor na otwartym terenie'), ((255, 196, 40), 'tunel pod górami'), ((214, 40, 60), 'tunel pod miastem'), ((150, 136, 112), 'grunt pod szyną'), ((42, 110, 168), 'woda')):
    D.rectangle((x, y + 6, x + 42, y + 22), fill=c); D.text((x + 54, y + 14), t, font=F(23), fill=INK, anchor='lm'); x += 96 + D.textlength(t, font=F(23))
A.save('.tmp/teren-ringu/profil-toru.png'); print(A.size)
