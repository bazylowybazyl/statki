# -*- coding: utf-8 -*-
"""Składa plansze z pasów `sylwetki.py`: python sylwetki_plansza.py <katalog pasów>

plansza-biura-dzien.png i plansza-biura-noc.png — poziomy 1–4 w jednej skali; plansza-biura-z-daleka.png — trzy strefy z kamery gry.
"""
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding='utf-8')
K = os.path.abspath(sys.argv[1])
CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
POZIOMY = {'1': ('Poziom 1: niskie biura i pracownie', 'przy wąskim dojeździe, 10–14 m'), '2': ('Poziom 2: średnie biurowce', 'przy ulicy, 31–41 m'),
           '3': ('Poziom 3: wieżowce na wspólnym cokole', 'przy alei, 113–157 m; cokoły sąsiadów łączą się w jeden pas przy ulicy'), '4': ('Poziom 4: zespół wież', 'przy arterii, 186–246 m; cytadela ma 293 m i zostaje najwyższa. Obok największe mieszkania i handel, w grze na poziomie 3')}
NR = ['pracownie', 'patio', 'pierscien', 'rama', 'atrium', 'ogrod', 'dziedziniec', 'soczewka', 'petla', 'wiazka', 'korona', 'brama']


# wysokość budynku bez drzew na dachu [m]
WYS = {'pracownie': 10, 'patio': 10, 'pierscien': 14, 'rama': 31, 'atrium': 41, 'ogrod': 41, 'dziedziniec': 37, 'soczewka': 140, 'petla': 113, 'wiazka': 157, 'korona': 246, 'brama': 186}
liczba = lambda v: ('%g' % v).replace('.', ',')


def spis():
    """Tabela SPIS z `bryly.py` bez importu Blendera."""
    t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bryly.py'), encoding='utf-8').read(); a = t.index('SPIS = {'); b = t.index('\n}', a) + 2
    z = {}; exec(t[a:b], z); return z['SPIS']


SPIS = spis()


def lam(d, t, f, szer):
    wy, linia = [], ''
    for s in t.split(' '):
        if d.textlength((linia + ' ' + s).strip(), font=f) > szer and linia: wy.append(linia); linia = s
        else: linia = (linia + ' ' + s).strip()
    return wy + [linia]


def poziomy(pora):
    pasy = [(p, json.load(open(os.path.join(K, 'pas-%s.json' % p), encoding='utf-8')), Image.open(os.path.join(K, 'pas-%s-%s.png' % (p, pora))).convert('RGB')) for p in '1234' if os.path.exists(os.path.join(K, 'pas-%s-%s.png' % (p, pora)))]
    noc = pora == 'noc'; TLO = pasy[0][2].getpixel((6, 6)); JAS, SRE, ZL = ((240, 243, 245), (176, 190, 200), (255, 205, 130)) if noc else ((12, 18, 22), (58, 68, 74), (120, 72, 0))
    TN = {'m': (235, 190, 120) if noc else (128, 92, 40), 'h': (245, 130, 215) if noc else (150, 30, 120), 'b': (130, 225, 235) if noc else (0, 98, 112)}
    W = max(i.width for *_, i in pasy) + 80; GORA, NAG, POD = 226, 88, 108; H = GORA + sum(i.height + NAG + POD for *_, i in pasy); P = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(P)
    d.text((44, 24), 'Biura Terra Novy w skali miasta' + (', noc' if noc else ''), font=CZ(58, True), fill=JAS)
    d.text((46, 104), 'Wszystko w jednej skali. To zarysy do wyboru, nie gotowe modele.', font=CZ(31), fill=SRE); x = 46
    for t, k in (('Mieszkania (już w grze)', 'm'), ('Biura (nowe, numery jak na kartach)', 'b'), ('Handel (już w grze)', 'h')): d.rectangle((x, 160, x + 30, 190), fill=TN[k]); d.text((x + 42, 152), t, font=CZ(32, True), fill=TN[k]); x += 42 + d.textlength(t, font=CZ(32, True)) + 60
    y = GORA
    for p, J, im in pasy:
        d.line((44, y + 4, W - 44, y + 4), fill=SRE, width=2); a, b = POZIOMY[p]; d.text((44, y + 16), a, font=CZ(42, True), fill=ZL); d.text((44 + d.textlength(a, font=CZ(42, True)) + 24, y + 28), b, font=CZ(29), fill=SRE); y += NAG
        x0 = (W - im.width) // 2; P.paste(im, (x0, y)); y += im.height; px = J['px']; pop = -99
        def podpis(x, szer, tytul, wys, kol):
            r = 34
            while r > 22 and d.textlength(tytul, font=CZ(r, True)) > szer: r -= 1
            d.text((x, y - 2), tytul, font=CZ(r, True), fill=kol); d.text((x, y + 42), 'wys. %d m' % wys, font=CZ(27), fill=JAS)
        for o in J['budowle']:
            x = x0 + (o['x0'] - J['lewo']) * px; szer = (o['x1'] - o['x0']) * px + 26; k = o['klucz']
            if k == '#trojka':
                for i, n in enumerate(('soczewka', 'petla', 'wiazka')): podpis(x + szer * (0.02 + 0.335 * i), szer * 0.32, '%d. %s' % (NR.index(n) + 1, SPIS[n][1]), WYS[n], TN['b'])
            elif k[0] == '#': podpis(x, szer, '%d. %s' % (NR.index(k[1:]) + 1, SPIS[k[1:]][1]), WYS[k[1:]], TN['b'])
            else: podpis(x, szer, o['nazwa'].capitalize(), round(o['h']), TN[o['strefa']])
        y += POD
    f = os.path.join(K, 'plansza-biura-%s.png' % pora); P.save(f); print(f, P.size)


def daleko():
    J = json.load(open(os.path.join(K, 'pas-miasto.json'), encoding='utf-8')); I = [Image.open(os.path.join(K, 'pas-miasto-%s.png' % p)).convert('RGB') for p in ('dzien', 'noc')]; W, h = I[0].size
    P = Image.new('RGB', (W, 2 * h + 130), (16, 20, 24)); d = ImageDraw.Draw(P); d.text((28, 14), 'Z daleka, z kamery gry: czy biura odróżniają się od mieszkań i handlu?', font=CZ(44, True), fill=(240, 243, 245))
    for s in J['strefy']: d.text((s['x0'] * J['px'] + 8, 76), {'m': 'Mieszkania', 'b': 'Biura (nowe)', 'h': 'Handel'}[s['strefa']], font=CZ(34, True), fill={'m': (235, 190, 120), 'b': (130, 225, 235), 'h': (245, 130, 215)}[s['strefa']])
    P.paste(I[0], (0, 124)); P.paste(I[1], (0, 130 + h)); f = os.path.join(K, 'plansza-biura-z-daleka.png'); P.save(f); print(f, P.size)


def karty():
    """12 biur osobno: duży widok dzienny, obok podpisu mały nocny."""
    w, h, k, op = 760, 640, 4, 340; G = 190; I = {(n, p): Image.open(os.path.join(K, 'karta-%s-%s.png' % (n, p))).convert('RGB') for n in NR for p in ('dzien', 'noc')}; TLO = I[NR[0], 'dzien'].getpixel((4, 4)); P = Image.new('RGB', (w * k, G + 3 * (h + op)), TLO); d = ImageDraw.Draw(P)
    d.text((40, 22), 'Biura Terra Novy: 12 propozycji', font=CZ(62, True), fill=(12, 18, 22)); d.text((42, 108), 'Każdy budynek w osobnym powiększeniu (skale są różne, porównanie wielkości jest na drugiej planszy). Mały obrazek to ten sam budynek nocą.', font=CZ(31), fill=(58, 68, 74))
    for i, n in enumerate(NR):
        x, y = i % k * w, G + i // k * (h + op); s = SPIS[n]; P.paste(I[n, 'dzien'], (x, y)); m = I[n, 'noc'].resize((380, 320), Image.LANCZOS); P.paste(m, (x + w - 380 - 14, y + h)); t = y + h - 2
        d.text((x + 30, t), '%d. %s' % (i + 1, s[1]), font=CZ(42, True), fill=(0, 98, 112)); d.text((x + 30, t + 56), 'poziom %d' % s[0], font=CZ(30, True), fill=(120, 72, 0)); d.text((x + 30, t + 96), '%s × %s m, wys. %d m' % (liczba(s[2][0]), liczba(s[2][1]), WYS[n]), font=CZ(25), fill=(58, 68, 74))
        for q, l in enumerate(lam(d, s[3], CZ(27), 320)[:5]): d.text((x + 30, t + 134 + q * 34), l, font=CZ(27), fill=(12, 18, 22))
    f = os.path.join(K, 'plansza-biura-karty.png'); P.save(f); print(f, P.size)


if all(os.path.exists(os.path.join(K, 'karta-%s-noc.png' % n)) for n in NR): karty()
for pora in ('dzien', 'noc'):
    if os.path.exists(os.path.join(K, 'pas-1-%s.png' % pora)): poziomy(pora)
if os.path.exists(os.path.join(K, 'pas-miasto-noc.png')): daleko()
