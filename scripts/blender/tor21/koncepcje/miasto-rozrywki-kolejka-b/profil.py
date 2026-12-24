# OBRAZY Z LICZB: plan z góry i profil przejazdu (wysokość, prędkość, przeciążenia).   python profil.py [plan] [profil] [json]
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import rysunek as RY, miasto_numpy as M, uklad as U, golfsztrom as F, park as PK
sys.stdout.reconfigure(encoding='utf-8')
TLO, JASNY, SZARY, ZLOTY, KORAL, TURKUS, FIOLET, ZIEL = (13, 17, 26), (240, 238, 230), (150, 160, 175), (255, 200, 110), (255, 110, 80), (90, 222, 230), (178, 150, 255), (130, 205, 120)
def C(r, gr=False): return ImageFont.truetype('segoeuib.ttf' if gr else 'segoeui.ttf', r)
# Sceny przejazdu: (od znacznika + przesunięcie, nazwa, co widać z fotela)
SCENY = [('peron0', 0, 'Dworzec „Muszla”', 'cztery perony pod dachem z płatków, zejście wprost z terminalu „Manta”'), ('odjazd', 80, 'Wspinaczka', '27 s przodem do nieba, 72 m/s, na 1950 m nad laguną'), ('szczyt', 0, 'Pierwszy spadek', '1870 m w dół między „Mantą” a „Łodzikiem”'), ('dno1', 0, 'Kamień po wodzie', 'skok nad laguną i zaporą, zanurzenie w Zapadlisko'), ('siodlo', 300, 'Przez Koło', 'parabola nieważkości przez środek obręczy, w dole neony półświatka'), ('kurtyna', 0, 'Za wodą', 'uderzenie w Kurtynę, tunel, Zaułek Pod Falą'), ('krater', -250, 'Z morza do góry nogami', 'wylot z leja w lagunie prosto w pętlę wysoką na 980 m'), ('petla1', 0, 'Wyścig nad plażą', 'nad bramą parku, skok nad „Bukszprytem”, wyrzutnia wzdłuż mariny'), ('wyrz1', 0, 'Finał: „Wachlarz”', 'szczelina między liśćmi kasyna, 1300 m nad ziemią'), ('brzeg0', 0, 'Złoty Brzeg', 'fale wzdłuż plaż i podkowa 870 m nad atolem'), ('wsp2', 0, 'Dżungla', 'druga wspinaczka po zielonym zboczu na 1135 m'), ('slalom0', 0, 'Slalom palmy', 'jak narciarz przez osiem basenów, 640 m w dół'), ('slalom1', 0, 'Laguna', 'dwa skoki i lądowanie na wodzie z pióropuszem')]
def s_sceny(): T = F.tor(); return [F.s_zn(z) + d for z, d, _, _ in SCENY] + [T.L]


def skrajne():
    """Przeciążenia w pierwszym, środkowym i ostatnim wagonie: ta sama prędkość składu, inne miejsce na torze."""
    T = F.tor(); W = {}
    for n, d in (('pierwszy', 120.0), ('środkowy', 0.0), ('ostatni', -120.0)):
        i = np.arange(len(T.P)); j = (i + int(round(d / T.krok))) % len(T.P); z = np.array([0, 0, 1.]) - T.T[j][:, 2:] * T.T[j]; f = T.K[j] * T.v[i][:, None] ** 2 / 9.81 + z; W[n] = ((f * T.U[j]).sum(1), (f * T.R[j]).sum(1))
    return W


def nieważkosc(prog=.25):
    T = F.tor(); f = np.hypot(T.pion, T.bok); m = np.abs(T.pion) < prog; t = T.t; dt = np.diff(np.append(t, T.czas)); k = np.nonzero(np.diff(np.concatenate([[0], m.astype(int), [0]])))[0].reshape(-1, 2); return sorted([(float(dt[a:b].sum()), float(T.P[a, 0]), float(T.P[b - 1, 0])) for a, b in k], reverse=True), float(dt[T.pion < .25].sum())


def profil():
    T = F.tor(); W, H = 3000, 1750; im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im); x0, x1 = 170, W - 60; X = lambda s: x0 + (x1 - x0) * s / T.L; d.text((60, 34), 'GOLFSZTROM · przejazd w liczbach', JASNY, C(62, True)); nw, sm = nieważkosc(); sk = skrajne(); pn = [min(q[0].min() for q in sk.values()), max(q[0].max() for q in sk.values())]; bn = max(np.abs(q[1]).max() for q in sk.values())
    q = lambda v, n=1: f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
    d.text((60, 116), f'{q(T.L / 1000)} km w {int(T.czas // 60)} min {int(T.czas % 60):02d} s, najszybciej {T.v.max():.0f} m/s, od {T.P[:, 2].max():.0f} m nad tarasem do {-T.P[:, 2].min():.0f} m pod nim. W całym składzie od {q(pn[0])} do +{q(pn[1])} g w pionie i do {q(bn)} g w bok. Najdłuższa nieważkość {nw[0][0]:.0f} s.', SZARY, C(32))
    def pole(y0, y1, lo, hi, kroki, tyt, jedn):
        Y = lambda v: y1 - (y1 - y0) * (np.asarray(v, float) - lo) / (hi - lo)
        for k in kroki: d.line((x0, Y(k), x1, Y(k)), (38, 46, 62) if k else (78, 90, 112), 2 if k else 3); d.text((x0 - 14, Y(k)), f'{k:g}'.replace('.', ','), SZARY, C(26), anchor='rm')
        d.text((x0, y0 - 44), tyt, JASNY, C(32, True)); d.text((x0 + d.textlength(tyt, C(32, True)) + 14, y0 - 40), jedn, SZARY, C(28)); return Y
    S = s_sceny()
    for i, (a, b) in enumerate(zip(S, S[1:])): d.rectangle((X(a), 200, X(b), H - 330), (17, 23, 35) if i % 2 else TLO)
    Y = pole(330, 800, -1500, 2000, (-1000, 0, 1000, 2000), 'Wysokość', 'm nad tarasem, barwa = napęd magnetyczny (turkus), hamowanie (koral), jazda bez napędu (złoto)'); s = T.s; k = slice(None, None, 5); pk = list(zip(X(s[k]), Y(T.P[k, 2]))); nap = T.naped[k]; import mapy
    gr = mapy.czytaj('H', T.P[k, 0], T.P[k, 1], False); d.polygon([(x0, Y(-1500))] + list(zip(X(s[k]), Y(np.maximum(gr, -1500)))) + [(x1, Y(-1500))], (28, 40, 54))
    for a, b, n in zip(pk, pk[1:], nap): d.line((*a, *b), TURKUS if n > .3 else KORAL if n < -.3 else ZLOTY, 7)
    Y = pole(910, 1080, 0, 250, (0, 100, 200), 'Prędkość', 'm/s'); d.line(list(zip(X(s[k]), Y(T.v[k]))), JASNY, 5)
    Y = pole(1190, 1400, -2, 5.5, (-1.2, 0, 1, 5), 'Przeciążenie', 'g, środkowy wagon: złoto w pionie, fiolet w bok'); d.line(list(zip(X(s[k]), Y(T.pion[k]))), ZLOTY, 4); d.line(list(zip(X(s[k]), Y(T.bok[k]))), FIOLET, 4)
    for q in (-1.2, 5): d.line((x0, Y(q), x1, Y(q)), (150, 60, 50), 2)
    for i, (a, (_, _, n, op)) in enumerate(zip(S, SCENY)):
        xx = X(a) + 6; d.line((X(a), 200, X(a), H - 330), (60, 72, 94), 1); d.ellipse((X((a + S[i + 1]) / 2) - 19, 205, X((a + S[i + 1]) / 2) + 19, 243), None, ZLOTY, 3); d.text((X((a + S[i + 1]) / 2), 223), str(i + 1), JASNY, C(24, True), anchor='mm'); kol, wi = i // 5, i % 5; d.text((60 + kol * 985, H - 296 + wi * 54), f'{i + 1}  {n}', ZLOTY, C(27, True)); d.text((60 + kol * 985 + d.textlength(f'{i + 1}  {n}', C(27, True)) + 14, H - 294 + wi * 54), op if d.textlength(op, C(23)) < 640 else op, SZARY, C(21))
    for q in range(0, int(T.L / 1000) + 1, 10): d.text((X(q * 1000), H - 322), f'{q} km', SZARY, C(22), anchor='ma')
    im.save(RY.WY / 'profil.png'); return im


def plan():
    import plan as PL, mapy
    CB = PL.barwy_planu(); im = Image.fromarray(CB); w0, h0 = im.size; gd = 230; pad = 60; W = w0 + 2 * pad; H = h0 + gd + 640; t = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(t); oy = 210; px = lambda x, g: (pad + (np.asarray(x, float) - mapy.X0) / mapy.KR, oy + gd + (np.asarray(g, float) - mapy.G0) / mapy.KR); d.rectangle((pad, oy, pad + w0, oy + gd), (44, 52, 64)); t.paste(im, (pad, oy + gd)); d.text((pad, 34), 'GOLFSZTROM I PARK „RAFA” · plan z góry', JASNY, C(62, True)); T = F.tor(); d.text((pad, 116), f'Wielka kolejka {T.L / 1000:.1f} km przez całą Palma Nova: numery to kolejne sceny przejazdu. Lot w prawo, kosmos u góry, planeta u dołu.'.replace('.', ',', 1), SZARY, C(32))
    # wyspy parku
    x, g = np.arange(16600, 20600, 12.0), np.arange(500, 2700, 12.0); X, G = np.meshgrid(x, g); L = PK.lad(X, G); a = np.zeros((*L.shape, 4), np.uint8); a[L > 0] = (236, 214, 165, 255); a[L > 22] = (96, 150, 70, 255); q = (L < 0) & (L > -110); a[q] = np.column_stack([np.tile((150, 232, 220), (q.sum(), 1)), (200 * (1 + L[q] / 110)).astype(int)]); wi = Image.fromarray(a); o = px(16600, 500); t.paste(wi, (int(o[0]), int(o[1])), wi)
    for p, c, s in PK.MOSTKI: d.line([tuple(map(float, px(*p))), tuple(map(float, px(*c)))], (240, 232, 214), 4)
    def linia(P, c, gr, przer=None):
        A, B = px(P[:, 0], P[:, 1]); pk = list(zip(A.tolist(), B.tolist()))
        for i in range(len(pk) - 1):
            if przer is None or przer(i): d.line((*pk[i], *pk[i + 1]), c, gr)
    linia(PK.fiszbin().P[::6], (214, 120, 50), 4); linia(PK.plaszczka().P[::6], (150, 110, 235), 4); linia(PK.marlin()['P'][::10], (30, 110, 200), 5); linia(PK.bystrze()['P'][::6], (40, 200, 215), 4)
    for x_, g_, r in ((PK.LILIOWIEC['x'], PK.LILIOWIEC['g'], 120), (PK.UKWIAL['x'], PK.UKWIAL['g'], 183), (PK.KOLYSKA['x'], PK.KOLYSKA['g'], 100)): a_, b_ = px(x_, g_); r /= 12; d.ellipse((a_ - r, b_ - r, a_ + r, b_ + r), None, (255, 255, 255), 3)
    k = T.P[::8]; a0, a1 = F.s_zn('kurtyna'), F.s_zn('krater'); tun = (T.s[::8] > a0) & (T.s[::8] < a1); linia(k, (20, 24, 34), 17, lambda i: not tun[i]); linia(k, (255, 246, 226), 9, lambda i: not tun[i]); linia(k, (255, 90, 190), 6, lambda i: tun[i] and i % 6 < 4); nap = T.naped[::8] > .3; linia(k, (40, 200, 215), 9, lambda i: nap[i] and not tun[i])
    for i, s in enumerate(F.polozenie(100.0, np.arange(F.SKLADOW))): P, D, _, _ = F.ramka(np.linspace(s - 260, s + 260, 5)); A, B = px(P[:, 0], P[:, 1]); d.line(list(zip(A.tolist(), B.tolist())), (235, 60, 40), 13)
    S = s_sceny()
    for i, (a, b) in enumerate(zip(S, S[1:])): P, D, R, _ = F.ramka((a + min(b, a + 9e3)) / 2 if i not in (0, 1) else a + (300 if i == 0 else 900)); n = np.array([-D[1], D[0]]); n /= np.linalg.norm(n) + 1e-9; zn = -1 if i not in (0, 1, 8, 9) else 1; A, B = px(P[0] + n[0] * 330 * zn, P[1] + n[1] * 330 * zn); d.ellipse((A - 27, B - 27, A + 27, B + 27), TLO, ZLOTY, 4); d.text((A, B), str(i + 1), JASNY, C(29, True), anchor='mm')
    y = oy + gd + h0 + 40
    for i, (_, _, n, op) in enumerate(SCENY): kol, wi_ = i // 5, i % 5; xx = pad + kol * (W - 2 * pad) / 3; d.ellipse((xx, y + wi_ * 58, xx + 42, y + 42 + wi_ * 58), TLO, ZLOTY, 3); d.text((xx + 21, y + 21 + wi_ * 58), str(i + 1), JASNY, C(24, True), anchor='mm'); d.text((xx + 58, y + 4 + wi_ * 58), n, JASNY, C(28, True))
    for q in range(0, 38, 2): A, B = px(q * 1000, 11500); d.text((A, oy + gd + h0 + 6), f'{q} km', SZARY, C(22), anchor='ma')
    y += 5 * 58 + 18; xx = pad
    for c, n in (((255, 246, 226), 'Golfsztrom'), ((40, 200, 215), 'napęd magnetyczny'), ((255, 90, 190), 'tunel'), ((235, 60, 40), 'składy (24, co 31 s)'), ((214, 120, 50), '„Fiszbin”'), ((150, 110, 235), '„Płaszczka”'), ((30, 110, 200), '„Marlin”')): d.line((xx, y + 18, xx + 54, y + 18), c, 9); d.text((xx + 66, y), n, SZARY, C(27)); xx += 110 + d.textlength(n, C(27))
    t.save(RY.WY / 'plan.png'); return t


def zapis():
    """Liczby dla kodu gry: oś co 40 m z ramą i prędkością, napęd, podpory, dworzec, rozkład składów, atrakcje."""
    T = F.tor(); M.atrapy(); import bryly_kolejki as K; i = np.arange(0, len(T.P), 8); r = lambda a, n=1: np.round(np.asarray(a, float), n).tolist(); M_ = PK.marlin(); B = PK.bystrze(); j = lambda W: dict(dlugosc=round(W.L, 1), czas=round(W.czas, 1), droga=r(W.s[::6]), os=r(W.P[::6]), gora=r(W.U[::6], 3), predkosc=r(W.v[::6])); sk = K.miejsca_kolumn()
    d = dict(nazwa='Golfsztrom', dlugosc=round(T.L, 1), czas=round(T.czas, 1), skladow=F.SKLADOW, postoj=F.POSTOJ, wymiary=F.WYM, sklad=F.SKLAD, droga=r(T.s[i]), os=r(T.P[i]), gora=r(T.U[i], 3), predkosc=r(T.v[i]), pion_g=r(T.pion[i], 2), bok_g=r(T.bok[i], 2), naped=[[round(F.s_zn(a), 1), round(F.s_zn(b), 1), v, q] for a, b, v, q in F.STREFY], znaczniki={z: round(F.s_zn(z), 1) for z in T.zn}, kolumny=r(sk), luki=[r(q) for q in K.luki()], tunel=r(K.tunel()), krater=dict(srodek=r(K.srodek_krateru()[0]), **K.KRATER), tory_dworca=K.TORY,
             park=dict(platy=PK.PLATY, grzbiet=PK.GRZBIET, mostki=PK.MOSTKI, fiszbin=j(PK.fiszbin()), plaszczka=j(PK.plaszczka()), marlin=dict(os=r(M_['P'][::9]), gora=r(M_['U'][::9], 3), t=r(M_['t'][::10], 2), droga=r(M_['droga'][::10])), bystrze=dict(os=r(B['P'][::7]), predkosc=r(B['v'][::7])), liliowiec=PK.LILIOWIEC, ukwial=PK.UKWIAL, kolyska=PK.KOLYSKA, perly=PK.PERLY))
    p = RY.WY / 'kolejka.json'; p.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8'); print(p, p.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    co = sys.argv[1:] or ['plan', 'profil', 'json']
    if 'profil' in co: profil()
    if 'plan' in co: plan()
    if 'json' in co: zapis()
    sk = skrajne(); print({n: (round(float(a.min()), 2), round(float(a.max()), 2), round(float(np.abs(b).max()), 2)) for n, (a, b) in sk.items()}); print('nieważkość:', [(round(a, 1), round(b), round(c)) for a, b, c in nieważkosc()[0][:6]], 'razem poniżej 0,25 g', round(nieważkosc()[1]), 's'); T = F.tor(); print('bez napędu:', round(float(np.mean(np.abs(T.naped) < .05)) * 100), '% drogi; moc szczytowa napędu', round(float((T.naped * T.v).max())), 'W/kg')
