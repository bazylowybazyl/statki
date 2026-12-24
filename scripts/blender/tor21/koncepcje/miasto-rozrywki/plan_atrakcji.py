# MIASTO ROZRYWKI · plan z góry z trasą wielkiej kolejki, profil przejazdu i dane atrakcji dla kodu gry.   python plan_atrakcji.py [plan] [profil] [json]
#   → .tmp/miasto-rozrywki/atrakcje/calosc/plan.png, profil.png;  .tmp/miasto-rozrywki/projekt/kolejka.json
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.dont_write_bytecode = True; sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[2] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
import kolejka as F, mapy, park as PK, swiatla as W, uklad as U               # noqa: E402,E401
WY = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/calosc'; WY.mkdir(parents=True, exist_ok=True)
TLO, JASNY, SZARY, ZLOTY, KORAL, TURKUS, FIOLET = (13, 17, 26), (240, 238, 230), (150, 160, 175), (255, 200, 110), (255, 110, 80), (90, 222, 230), (178, 150, 255)
def C(r, gr=False): return ImageFont.truetype('segoeuib.ttf' if gr else 'segoeui.ttf', r)
def q_(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')


SCENY = [('peron0', 0, 'Dworzec „Muszla”', 'cztery perony na wodzie, zejście wprost z terminalu „Manta”'), ('odjazd', 80, 'Szpilka', 'wspinaczka z silnikiem i pierwszy spadek z 1190 m między „Mantą” a „Łodzikiem”'), ('wyrz0', 0, '„Grzbiet”', 'wyrzut z wody na 1240 m i lot swobodny nad zaporą, wpisany w obręcz Koła'), ('dno2', -900, 'Pod Kołem Fortuny', 'przez dolny łuk obręczy, pod Mostem Złudzeń, w Kurtynę'), ('kurtyna', 0, 'Za wodą', 'tunel pod laguną i „Zaułek Pod Falą”, 230 m/s'), ('lej', -250, 'Z morza w pętlę', 'wylot z leja w lagunie parku, pętla 1010 m'), ('petla1', 0, '„Tęcza”', 'wyrzutnia wzdłuż plaży i łuk nad Mariną Zero, pod nim wlatują jachty'), ('dno3', 0, 'Przez „Wachlarz”', 'między liśćmi kasyna na 1125 m'), ('wyrz4', 0, 'Złoty Brzeg', 'fala przy plażach i pochylona podkowa 1010 m na końcu ośrodka'), ('nawrot1', 0, 'Garby pod wzgórzami', 'pięć wzniesień wzdłuż hoteli, cztery chwile nieważkości'), ('wsp2', 0, 'Nad „Grotem i Fokiem”', 'druga wspinaczka po dżungli, nawrót na 1140 m'), ('naszyjnik0', 0, '„Naszyjnik”', 'fale nad wodą między czubkami liści palmy a falochronem'), ('pien', -900, 'Skok nad pniem, laguna', 'trzy garby i lądowanie na wodzie z pióropuszem')]
def s_sceny(): T = F.tor(); return [F.s_zn(z) + d for z, d, _, _ in SCENY] + [T.L]


def w_skladzie():
    """Przeciążenia w pierwszym, środkowym i ostatnim wagonie: ta sama prędkość składu, inne miejsce na torze."""
    T = F.tor(); R = {}; pol = F.DL_SKLADU / 2 - F.SKLAD['wagon'] / 2
    for n, d in (('pierwszy', pol), ('środkowy', 0.0), ('ostatni', -pol)): i = np.arange(len(T.P)); j = (i + int(round(d / T.krok))) % len(T.P); z = np.array([0, 0, 1.]) - T.T[j][:, 2:] * T.T[j]; f = T.K[j] * T.v[i][:, None] ** 2 / 9.81 + z; R[n] = ((f * T.U[j]).sum(1), (f * T.R[j]).sum(1))
    return R


def niewazkosc(prog=.25): T = F.tor(); m = np.abs(T.pion) < prog; dt = np.diff(np.append(T.t, T.czas)); k = np.nonzero(np.diff(np.concatenate([[0], m.astype(int), [0]])))[0].reshape(-1, 2); return sorted(((float(dt[a:b].sum()), float(T.P[a, 0])) for a, b in k), reverse=True), float(dt[T.pion < prog].sum())


def profil():
    T = F.tor(); WW, H = 3000, 1750; im = Image.new('RGB', (WW, H), TLO); d = ImageDraw.Draw(im); x0, x1 = 170, WW - 60; X = lambda s: x0 + (x1 - x0) * np.asarray(s, float) / T.L; d.text((60, 34), 'GOLFSZTROM · przejazd w liczbach', JASNY, C(62, True)); nw, _ = niewazkosc(); sk = w_skladzie(); pn = [min(q[0].min() for q in sk.values()), max(q[0].max() for q in sk.values())]; bn = max(np.abs(q[1]).max() for q in sk.values())
    d.text((60, 116), f'{q_(T.L / 1000)} km w {int(T.czas // 60)} min {int(T.czas % 60):02d} s, najszybciej {T.v.max():.0f} m/s, od {T.P[:, 2].max():.0f} m nad tarasem do {-T.P[:, 2].min():.0f} m pod nim. W całym składzie od {q_(pn[0])} do +{q_(pn[1])} g w pionie i do {q_(bn)} g w bok. Najdłuższa nieważkość {nw[0][0]:.0f} s.', SZARY, C(32))
    def pole(y0, y1, lo, hi, kroki, tyt, jedn):
        Y = lambda v: y1 - (y1 - y0) * (np.asarray(v, float) - lo) / (hi - lo)
        for k in kroki: d.line((x0, Y(k), x1, Y(k)), (38, 46, 62) if k else (78, 90, 112), 2 if k else 3); d.text((x0 - 14, Y(k)), q_(k, 0) if k == int(k) else q_(k), SZARY, C(26), anchor='rm')
        d.text((x0, y0 - 44), tyt, JASNY, C(32, True)); d.text((x0 + d.textlength(tyt, C(32, True)) + 14, y0 - 40), jedn, SZARY, C(28)); return Y
    S = s_sceny(); s = T.s; k = slice(None, None, 5); gr = mapy.czytaj('H', T.P[k, 0], T.P[k, 1], False); nap = T.naped[k]
    for i, (a, b) in enumerate(zip(S, S[1:])): d.rectangle((X(a), 200, X(b), H - 330), (17, 23, 35) if i % 2 else TLO)
    Y = pole(330, 800, -1500, 1500, (-1000, 0, 1000), 'Wysokość', 'm nad tarasem; barwa: napęd magnetyczny (turkus), hamowanie (koral), jazda bez napędu (złoto)'); d.polygon([(x0, Y(-1500))] + list(zip(X(s[k]), Y(np.maximum(gr, -1500)))) + [(x1, Y(-1500))], (28, 40, 54)); pk = list(zip(X(s[k]), Y(T.P[k, 2])))
    for a, b, n in zip(pk, pk[1:], nap): d.line((*a, *b), TURKUS if n > .3 else KORAL if n < -.3 else ZLOTY, 7)
    Y = pole(910, 1080, 0, 250, (0, 100, 200), 'Prędkość', 'm/s'); d.line(list(zip(X(s[k]), Y(T.v[k]))), JASNY, 5); Y = pole(1190, 1400, -2, 5.5, (-1.2, 0, 1, 5), 'Przeciążenie', 'g, środkowy wagon: złoto w pionie, fiolet w bok; czerwone linie to granice'); d.line(list(zip(X(s[k]), Y(T.pion[k]))), ZLOTY, 4); d.line(list(zip(X(s[k]), Y(T.bok[k]))), FIOLET, 4)
    for q in (-1.2, 5): d.line((x0, Y(q), x1, Y(q)), (150, 60, 50), 2)
    for i, (a, (_, _, n, op)) in enumerate(zip(S, SCENY)):
        m = float(X((a + S[i + 1]) / 2)); d.line((X(a), 200, X(a), H - 330), (60, 72, 94), 1); d.ellipse((m - 19, 205, m + 19, 243), None, ZLOTY, 3); d.text((m, 223), str(i + 1), JASNY, C(24, True), anchor='mm'); kol, wi = i // 5, i % 5; d.text((60 + kol * 985, H - 296 + wi * 54), f'{i + 1}  {n}', ZLOTY, C(26, True)); d.text((60 + kol * 985 + d.textlength(f'{i + 1}  {n}', C(26, True)) + 12, H - 293 + wi * 54), op, SZARY, C(20))
    for q in range(0, int(T.L / 1000) + 1, 10): d.text((float(X(q * 1000)), H - 322), f'{q} km', SZARY, C(22), anchor='ma')
    im.save(WY / 'profil.png'); print('profil.png')


def plan():
    import plan as PL
    CB = PL.barwy_planu(); sk = 2; im = Image.fromarray(CB).resize((CB.shape[1] * sk, CB.shape[0] * sk), Image.BICUBIC); w0, h0 = im.size; gd, pad, oy = 300, 100, 300; WW, H = w0 + 2 * pad, h0 + gd + oy + 900; t = Image.new('RGB', (WW, H), TLO); d = ImageDraw.Draw(t); e = sk / mapy.KR; px = lambda x, g: (pad + (np.asarray(x, float) - mapy.X0) * e, oy + gd + (np.asarray(g, float) - mapy.G0) * e); d.rectangle((pad, oy, pad + w0, oy + gd), (44, 52, 64)); t.paste(im, (pad, oy + gd)); T = F.tor()
    d.text((pad, 44), 'PALMA NOVA · wielka kolejka „Golfsztrom”, park „Wielka Rafa” i podłogi świetlne', JASNY, C(96, True)); d.text((pad, 176), f'{q_(T.L / 1000)} km w {int(T.czas // 60)} min {int(T.czas % 60):02d} s. Numery to kolejne sceny przejazdu. Lot okrętu w prawo, kosmos u góry, planeta u dołu.', SZARY, C(52))
    for n in W.PODLOGI:                                                                     # podłogi: ten sam obraz co w mieście
        K = W.komorki(n); k = (1 - np.exp(-W.barwy(K, 3.0).reshape(-1, 4, 3).mean(1) * 1.4)) ** (1 / 2.2) * 255; A, B = px(K['Q'][..., 0], K['Q'][..., 1])
        for a, b, c in zip(A, B, k.astype(int)): d.polygon(list(zip(a, b)), fill=tuple(c))
    x, g = np.meshgrid(np.arange(U.LEJ['s'][0] - 300, U.LEJ['s'][0] + 300, 6.0), np.arange(U.LEJ['s'][1] - 300, U.LEJ['s'][1] + 300, 6.0)); a_, b_ = px(*U.LEJ['s']); r = U.LEJ['r'] * e; d.ellipse((a_ - r, b_ - r, a_ + r, b_ + r), (8, 40, 60), (190, 245, 245), 5)
    def linia(P, c, gr, przer=None):
        A, B = px(P[:, 0], P[:, 1]); pk = list(zip(A.tolist(), B.tolist()))
        for i in range(len(pk) - 1):
            if przer is None or przer(i): d.line((*pk[i], *pk[i + 1]), c, gr)
    linia(PK.sztorm().P[::6], (232, 150, 70), 6); linia(PK.ryba().P[::6], (170, 110, 255), 6); linia(PK.harpun()['P'][::10], (50, 150, 255), 7); linia(PK.bystrze()['P'][::6], (40, 210, 220), 6)
    for q, r in ((PK.LILIOWIEC, 60), (PK.UKWIAL, 194), (PK.KOLYSKA, 90), (PK.SZNUR, 40)): a_, b_ = px(q['x'], q['g']); r *= e; d.ellipse((a_ - r, b_ - r, a_ + r, b_ + r), None, (255, 255, 255), 4)
    for n, Q, _, _ in U.trasy():                                                             # trasy statków cienkimi kreskami
        A, B = px(Q[:, 0], Q[:, 1]); c = (200, 206, 214) if n.startswith(('prom', 'lin')) else (120, 226, 236)
        for i in range(0, len(A) - 4, 9): d.line((A[i], B[i], A[i + 4], B[i + 4]), c, 3)
    k = T.P[::8]; a0, a1 = F.tunel(); s8 = T.s[::8]; tun = (s8 > a0) & (s8 < a1); nap = T.naped[::8] > .3; linia(k, (20, 24, 34), 26, lambda i: not tun[i]); linia(k, (255, 246, 226), 14, lambda i: not tun[i]); linia(k, (255, 90, 190), 10, lambda i: tun[i] and i % 6 < 4); linia(k, (40, 200, 215), 14, lambda i: nap[i] and not tun[i])
    for s in F.polozenie(100.0, np.arange(F.SKLADOW)): P, _, _, _ = F.ramka(np.linspace(s - 200, s + 200, 5)); A, B = px(P[:, 0], P[:, 1]); d.line(list(zip(A.tolist(), B.tolist())), (240, 62, 36), 20)
    for n, x, g, dx, dg in (('„Manta”', 3350, 160, 0, -190), ('„Łodzik”', 4700, 1500, 330, 480), ('„Perła”', 6100, 3350, 0, 560), ('Koło Fortuny', 10300, 1400, 0, -650), ('„Wir”', 13930, 520, -250, -620), ('„Meduza”', 15180, 700, 260, -500), ('Wielka Rafa', 17650, 1400, 0, -1080), ('„Bukszpryt”', 19980, 330, 0, -330), ('Marina Zero', 22250, 1560, 0, 1130), ('„Wachlarz”', 25050, 1080, 700, -700), ('„Grzywacz”', 27700, 300, 0, -330), ('„Grot i Fok”', 18076, 6645, 120, 430), ('Reda Zachodnia', 1500, 2700, 0, 0), ('Reda Wschodnia', 28400, 3400, 0, 0)): a_, b_ = px(x + dx, g + dg); d.text((float(a_), float(b_)), n, (255, 255, 255), C(40, True), anchor='mm', stroke_width=5, stroke_fill=TLO)
    S = s_sceny(); bok = {0: 1, 1: -1, 7: 1, 8: -1, 9: 1}
    for i, (a, b) in enumerate(zip(S, S[1:])): sr = (a + min(b, a + 9e3)) / 2 if i not in (0, 1) else a + (300 if i == 0 else 1100); P, D, _, _ = F.ramka(sr); n = np.array([-D[1], D[0]]); n /= np.linalg.norm(n) + 1e-9; A, B = px(P[0] + n[0] * 300 * bok.get(i, -1), P[1] + n[1] * 300 * bok.get(i, -1)); d.ellipse((A - 42, B - 42, A + 42, B + 42), TLO, ZLOTY, 6); d.text((float(A), float(B)), str(i + 1), JASNY, C(46, True), anchor='mm')
    y = oy + gd + h0 + 80
    for q in range(0, 38, 2): A, _ = px(q * 1000, 0); d.text((float(A), oy + gd + h0 + 12), f'{q} km', SZARY, C(36), anchor='ma')
    for i, (_, _, n, op) in enumerate(SCENY): kol, wi = i // 5, i % 5; xx = pad + kol * (WW - 2 * pad) / 3; d.ellipse((xx, y + wi * 112, xx + 64, y + 64 + wi * 112), TLO, ZLOTY, 5); d.text((xx + 32, y + 32 + wi * 112), str(i + 1), JASNY, C(36, True), anchor='mm'); d.text((xx + 88, y - 4 + wi * 112), n, JASNY, C(46, True)); d.text((xx + 88, y + 50 + wi * 112), op, SZARY, C(32))
    y += 5 * 112 + 40; xx = pad
    for c, n in (((255, 246, 226), 'Golfsztrom'), ((40, 200, 215), 'napęd magnetyczny'), ((255, 90, 190), 'tunel'), ((240, 62, 36), f'składy ({F.SKLADOW}, co {F.czas_obiegu() / F.SKLADOW:.0f} s)'), ((232, 150, 70), '„Sztorm”'), ((170, 110, 255), '„Latająca Ryba”'), ((50, 150, 255), '„Harpun”'), ((40, 210, 220), '„Bystrze”'), ((200, 206, 214), 'promy i liniowce'), ((120, 226, 236), 'jachty')): d.line((xx, y + 26, xx + 80, y + 26), c, 14); d.text((xx + 98, y), n, SZARY, C(40)); xx += 160 + d.textlength(n, C(40))
    t.save(WY / 'plan_pelny.png'); t.resize((1920 * 2, round(H * 3840 / WW)), Image.LANCZOS).save(WY / 'plan.png'); print('plan.png', t.size)


def zapis():
    """Liczby dla kodu gry: oś co ok. 40 m z ramą i prędkością, napęd, podpory, rozkład, park, podłogi, hologramy."""
    T = F.tor(); i = np.arange(0, len(T.P), 8); r = lambda a, n=1: np.round(np.asarray(a, float), n).tolist(); j = lambda V: dict(dlugosc=round(V.L, 1), czas=round(V.czas, 1), droga=r(V.s[::6]), os=r(V.P[::6]), gora=r(V.U[::6], 3), predkosc=r(V.v[::6])); H = PK.harpun(); B = PK.bystrze(); zw = lambda q: {k: (r(v) if isinstance(v, (np.ndarray, tuple, list)) else v) for k, v in q.items()}
    d = dict(jednostki='m, s; x od Korony zespołu 13 w kierunku lotu, g od krawędzi tarasu przy kanale, h nad płaską częścią tarasu; oś toru = głowa pasażera', nazwa='Golfsztrom', dlugosc=round(T.L, 1), czas=round(T.czas, 1), postoj=F.POSTOJ, skladow=F.SKLADOW, wymiary=F.WYM, sklad=F.SKLAD, droga=r(T.s[i]), os=r(T.P[i]), gora=r(T.U[i], 3), predkosc=r(T.v[i]), pion_g=r(T.pion[i], 2), bok_g=r(T.bok[i], 2), sierp=r(F.sierp(T.s[i])), naped=[[round(F.s_zn(a), 1), round(F.s_zn(b), 1), v, q] for a, b, v, q in F.STREFY], znaczniki={z: round(F.s_zn(z), 1) for z in T.zn}, luki=[[n, round(a, 1), round(c, 1), g] for n, a, c, g in F.luki()], tunel=r(F.tunel()), podpory=[{k: (r(v) if isinstance(v, np.ndarray) else round(v, 1) if isinstance(v, float) else v) for k, v in q.items()} for q in F.podpory()],
             park=dict(srodek=r(U.PARK['s']), promien=U.PARK['r'], pol_szerokosci=U.PARK['pol'], poziom=U.PARK['h'], wyspy=U.WYSPY_PARKU, most=U.MOST_PARKU, mostki=PK.MOSTKI, lej=dict(s=U.LEJ['s'], r=U.LEJ['r']), sztorm=j(PK.sztorm()), ryba=j(PK.ryba()), harpun=dict(os=r(H['P'][::7]), gora=r(H['U'][::7], 3), t=r(H['t'][::10], 2), droga=r(H['droga'][::10])), bystrze=dict(os=r(B['P'][::7]), predkosc=r(B['v'][::7])), liliowiec=zw(PK.LILIOWIEC), ukwial=zw(PK.UKWIAL), kolyska=zw(PK.KOLYSKA), sznur=zw(PK.SZNUR), perly=[r(q) for q in PK.PERLY]),
             podlogi={n: {k: v for k, v in q.items()} for n, q in W.PODLOGI.items()}, takt=W.TAKT, hologramy={n: dict(budynek=q['budynek'], haslo=q['haslo'], opis=q['opis']) for n, q in W.HOLOGRAMY.items()})
    p = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/projekt/kolejka.json'; p.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8'); print(p.name, p.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    co = sys.argv[1:] or ['plan', 'profil', 'json']
    if 'profil' in co: profil()
    if 'plan' in co: plan()
    if 'json' in co: zapis()
    T = F.tor(); print({n: (round(float(a.min()), 2), round(float(a.max()), 2), round(float(np.abs(b).max()), 2)) for n, (a, b) in w_skladzie().items()}); n, r = niewazkosc(); print('nieważkość:', [(round(a, 1), round(b)) for a, b in n[:6]], 'razem poniżej 0,25 g', round(r), 's; bez napędu', round(float(np.mean(np.abs(T.naped) < .05)) * 100), '% drogi; prędkość na „Grzbiecie”', round(float(T.v[T.i('grzbiet')])))
