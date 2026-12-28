# -*- coding: utf-8 -*-
"""Podpisy i jedna plansza z pasów `sylwetki.py`: python sylwetki_plansza.py <katalog pasów> [plik wyniku]"""
import json
import os
import sys
from PIL import Image, ImageDraw, ImageFont

K = sys.argv[1]
WY = sys.argv[2] if len(sys.argv) > 2 else os.path.join(K, 'plansza-sylwetek.png')
CZ = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/%s.ttf' % ('seguisb' if g else 'segoeui'), r)
PASY = [
    ('energia', 'Energia', dict(turbina=('Turbina wiatrowa', 'model gotowy: prąd z wiatru, najwięcej na wzgórzu'), mala_elektrownia=('Mała elektrownia', 'tani prąd na początek kolonii'),
        farma_sloneczna=('Farma słoneczna', 'prąd za dnia, bez hałasu, dużo miejsca'), magazyn_energii=('Magazyn energii', 'oddaje w nocy i w ciszy wiatru to, co zebrał'), elektrownia=('Elektrownia', 'już w grze'))),
    ('woda', 'Woda, odpady, żywność', dict(ujecie_wody=('Ujęcie wody', 'woda z rzeki dla dużego miasta'), oczyszczalnia=('Oczyszczalnia ścieków', 'czyści to, co wraca do rzeki'),
        odzysk=('Zakład odzysku', 'zamienia śmieci w surowce'), szklarnie=('Szklarnie', 'moja propozycja: żywność dla kolonii'), stacja_mediow=('Stacja mediów', 'już w grze'))),
    ('uslugi', 'Usługi', dict(przychodnia=('Przychodnia', 'tania wersja szpitala na początek'), posterunek=('Mały posterunek', 'tania wersja komisariatu na początek'), szkola=('Szkoła', 'uczy dzieci z okolicy'),
        uczelnia=('Uczelnia', 'wykształceni ludzie dla biur'), szpital=('Szpital', 'już w grze'))),
    ('wladza', 'Władza, pieniądze, kultura', dict(ratusz=('Ratusz', 'podatki i decyzje miasta'), bank=('Bank', 'odblokowuje pożyczki'), dom_kultury=('Dom kultury', 'moja propozycja: teatr i święta miasta'),
        baza_techniczna=('Baza techniczna', 'moja propozycja: śmieciarki i naprawa dróg'))),
    ('wypoczynek', 'Wypoczynek', dict(park=('Park miejski', 'staw z kładką, muszla koncertowa'), palmiarnia=('Palmiarnia', 'trzy kopuły z prawdziwego szkła'), stadion=('Stadion', 'mecze i koncerty, duma miasta'))),
    ('transport', 'Transport', dict(ladowisko=('Lądowisko kolonistów', 'tu siadają statki z nowymi mieszkańcami'), stacja_aut=('Stacja aut latających', 'węzeł taksówek powietrznych'))),
    ('surowce', 'Surowce', dict(tartak=('Tartak', 'drewno z lasu'), kopalnia=('Kopalnia', 'ruda spod ziemi, stoi też na zboczu'), kamieniolom=('Kamieniołom', 'kruszywo i kamień'))),
]
CIEMNY, SREDNI, ZLOTO = (10, 16, 19), (27, 36, 40), (92, 58, 4)
obrazy = [(k, n, o, json.load(open(os.path.join(K, 'pas-%s.json' % k), encoding='utf-8')), Image.open(os.path.join(K, 'pas-%s.png' % k)).convert('RGB')) for k, n, o in PASY]
TLO = obrazy[0][4].getpixel((4, 4))
W = max(i.width for *_, i in obrazy) + 60
POD, NAG, GORA = 172, 66, 160
H = GORA + sum(i.height + POD + NAG for *_, i in obrazy) + 20
P = Image.new('RGB', (W, H), TLO)
d = ImageDraw.Draw(P)
d.text((44, 26), 'Brakujące budowle miasta: szkice brył', font=CZ(52, True), fill=CIEMNY)
d.text((46, 92), 'Wszystko w jednej skali, działki co 26 m. To zarysy do wyboru i kolejności, nie gotowe modele.', font=CZ(30), fill=SREDNI)


def lam(t, f, szer):
    wy, linia = [], ''
    for s in t.split(' '):
        if d.textlength((linia + ' ' + s).strip(), font=f) > szer and linia:
            wy.append(linia)
            linia = s
        else:
            linia = (linia + ' ' + s).strip()
    return wy + [linia]


y, nr = GORA, 0
for klucz, nazwa, opisy, J, im in obrazy:
    d.line((44, y + 6, W - 44, y + 6), fill=(112, 122, 125), width=2)
    d.text((44, y + 14), nazwa, font=CZ(38, True), fill=ZLOTO)
    y += NAG
    P.paste(im, (30, y))
    y += im.height
    for b in J['budowle']:
        n, r = opisy[b['klucz']]
        x, szer = 30 + (J['marg'] + b['x0']) * J['px'], b['szer'] * J['px']
        if not b['jest']:
            nr += 1
        d.text((x, y - 8), ('%d. ' % nr if not b['jest'] else '') + n, font=CZ(34, True), fill=CIEMNY if not b['jest'] else SREDNI)
        d.text((x, y + 34), '%d × %d m, wys. %d m' % (b['dl'], b['gl'], b['h']), font=CZ(26), fill=SREDNI)
        for k, l in enumerate(lam(r, CZ(26), max(szer, 330))[:3]):
            d.text((x, y + 66 + k * 31), l, font=CZ(26), fill=SREDNI)
    y += POD
P.save(WY)
print('PLANSZA', P.size, WY)
