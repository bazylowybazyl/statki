# WIDOWISKO z kanału: podłogi i hologramy narysowane tą samą kamerą na gotowych kadrach miasta (bez Blendera, kilka sekund).   python kanal.py
# To jest nakładka światła: nie zna zasłaniania przez budynki. Służy do oceny wielkości, miejsca i czytelności z 3–6 km.
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
MOJE = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(MOJE), str(MOJE.parent / 'miasto-rozrywki'), str(MOJE.parents[1] / 'wspolne')]
import uklad as U, przyroda as P, koncepcja as K, podlogi as PD, hologramy as HG
REPO = MOJE.parents[4]; KADRY = REPO / '.tmp/miasto-rozrywki/projekt/kadry'; WY = REPO / '.tmp/miasto-rozrywki/atrakcje/swiatla'; W_, H_ = 1920, 1080
CZC = lambda r: ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', r)


class Kadr:
    def __init__(self, plik, kadr, zmierzch=False):
        a = (np.asarray(Image.open(KADRY / plik).convert('RGB').resize((W_, H_)), float) / 255) ** 2.2
        if zmierzch: a = a * np.array((.20, .25, .36))                           # dzienny kadr przyciemniony: gotowych nocnych jest tylko kilka
        self.im = a; self.o = np.asarray(kadr['oko'], float); f = np.asarray(kadr['przod'], float); g = np.asarray(kadr.get('gora', (0, 0, 1.0)), float); r = np.cross(f, g); r /= np.linalg.norm(r); self.f, self.r, self.u = f, r, np.cross(r, f); self.F = H_ / 2 / math.tan(math.radians(kadr['fov'] / 2)); self.sw = np.zeros((H_, W_, 3))

    def rzut(self, xgh):
        d = P.na_scene(xgh[..., 0], xgh[..., 1], xgh[..., 2]) - self.o; z = d @ self.f; zz = np.maximum(z, 1.0); return W_ / 2 + self.F * (d @ self.r) / zz, H_ / 2 - self.F * (d @ self.u) / zz, z

    def punkty(self, xgh, barwa, waga):
        x, y, z = self.rzut(xgh); ok = (z > 50) & (x >= 0) & (x < W_ - 1) & (y >= 0) & (y < H_ - 1); i, j = y[ok].astype(int), x[ok].astype(int); np.add.at(self.sw, (i, j), np.broadcast_to(np.asarray(barwa) * np.asarray(waga)[..., None] if np.ndim(waga) else np.asarray(barwa) * waga, (len(x), 3))[ok] if np.ndim(waga) else np.asarray(barwa) * waga)

    def linia(self, xgh, r, barwa, moc):
        x, y, z = self.rzut(xgh)
        for a in range(len(x) - 1):
            if z[a] < 50 or z[a + 1] < 50: continue
            n = int(min(max(math.hypot(x[a + 1] - x[a], y[a + 1] - y[a]) / .6, 1), 4000)); t = np.linspace(0, 1, n, endpoint=False); px, py = x[a] + (x[a + 1] - x[a]) * t, y[a] + (y[a + 1] - y[a]) * t; g = float(np.clip(2 * r * self.F / z[a], 1.0, 6)) * .5 * moc
            ok = (px >= 0) & (px < W_ - 1) & (py >= 0) & (py < H_ - 1); np.add.at(self.sw, (py[ok].astype(int), px[ok].astype(int)), np.asarray(barwa) * g)

    def hologram(self, id_, t, **kw):
        B = HG.bryla(id_, t, **kw)
        for Pk, r, barwa, moc in B['linie']: self.linia(HG.w_miescie(id_, Pk), r, barwa, moc)
        w = Image.new('RGB', (W_, H_)); d = ImageDraw.Draw(w)                       # wypełnienia: półprzezroczyste płaty światła
        for Pk, barwa, moc in B.get('tarcze', []):
            px, py, z = self.rzut(HG.w_miescie(id_, np.concatenate([Pk[1:], Pk[1:2]]) if len(Pk) > 8 else HG.w_miescie(id_, Pk)))
            if z.min() > 50: d.polygon(list(zip(px, py)), fill=tuple(int(v) for v in np.clip(np.asarray(barwa) * moc * 2.2, 0, 1) * 255))
        self.sw += np.asarray(w, float) / 255
        if B.get('napis'):
            tekst, c, R, wys, barwa, ob = B['napis']; a, v = HG.znaki_napisu(tekst, wys, R, ob); Q = HG.w_miescie(id_, np.stack([c[0] + R * np.cos(a), c[1] + R * np.sin(a), c[2] + v], 1)); self.punkty(Q, barwa, .55)
        if B.get('obrecz'):                                                     # hasło na ekranie obręczy Koła: po łuku, tylko nad bulwarem
            tekst, c, u, R, wys, barwa = B['obrecz']; a, v = HG.znaki_napisu(tekst, wys, R, 0.6); a = -a; Q = c + (R + v)[:, None] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * HG.Z); self.punkty(Q[Q[:, 2] > 0], barwa, .5)
        if B.get('snop'):
            c0, r0, c1, r1, barwa = B['snop']
            for a in np.linspace(0, HG.TAU, 24, endpoint=False): d = np.array((math.cos(a), math.sin(a), 0)); self.linia(HG.w_miescie(id_, np.stack([np.asarray(c0) + d * r0, np.asarray(c1) + d * r1])), .5, barwa, .10)

    def podloga(self, nazwa, t, tryb='oddech', miejsce=None, h=None, moc=.55, zd=None):
        F = PD.pola(nazwa); k = PD.wzor(F, t, tryb, zd); x, g = PD.na_miasto(nazwa, F['x'], F['y'], miejsce); woda = U.lad(x, g) <= 0
        if not PD.PODLOGI[nazwa].get('woda'): k = k * (~woda)[:, None]             # pola, które wypadłyby w wodzie, znikają (w grze tnie je linia brzegu)
        hh = U.H_BULWARU + 1 if h is None else h; w = Image.new('RGB', (W_, H_)); d = ImageDraw.Draw(w)
        for wl, kk in zip(F['wielokaty'], k):
            if kk.max() < .03: continue
            X, G = PD.na_miasto(nazwa, wl[:, 0], wl[:, 1], miejsce); px, py, z = self.rzut(np.stack([X, G, np.full(len(X), hh)], 1))
            if z.min() < 50 or px.max() < 0 or px.min() > W_ or py.max() < 0 or py.min() > H_: continue
            d.polygon(list(zip(px, py)), fill=tuple(int(v) for v in np.clip(kk / PD.MOC_SZCZYTU, 0, 1) ** (1 / 2.2) * 255))
        self.sw += (np.asarray(w, float) / 255) ** 2.2 * PD.MOC_SZCZYTU * moc

    def zapisz(self, nazwa, podpis):
        s = np.clip(self.sw, 0, 40); b = Image.fromarray((np.clip(s / 4, 0, 1) ** .5 * 255).astype('u1')); bl = sum(((np.asarray(b.filter(ImageFilter.GaussianBlur(r)), float) / 255) ** 2 * 4 * w for r, w in ((1.6, 1.3), (5, .7), (16, .35), (40, .16))))
        k = self.im + s * .9 + bl; k = k * (2.51 * k + .03) / (k * (2.43 * k + .59) + .14) if False else 1 - np.exp(-k * 1.25); im = Image.fromarray((np.clip(k, 0, 1) ** (1 / 2.2) * 255).astype('u1')); d = ImageDraw.Draw(im); d.rectangle((0, H_ - 44, W_, H_), (8, 10, 16)); d.text((16, H_ - 38), podpis, (235, 235, 235), CZC(22)); im.save(WY / f'{nazwa}.png'); print(nazwa)


def main():
    t = 3.0
    k = Kadr('po_rampie-noc.png', K.KADRY['po_rampie']()); k.podloga('lodzik', t, moc=.35, h=U.H_WODY); k.podloga('przystan', t, miejsce=PD.MIEJSCA_WLASNE['przystan'], h=40); k.hologram('rejs', 7.5, x0=96.0, y0=-322.0); k.hologram('fortuna', t); k.hologram('roza', t)
    k.zapisz('kanal-1-po-rampie-noc', 'Z kanału, x = 1,5 km, noc: „Rejs” nad statecznikiem Manty (2 km), tarcza „Fortuna” w osi Koła (9 km), podłoga Łodzika pod wodą')
    k = Kadr('6_km_dalej.png', K.KADRY['6_km_dalej'](), True); [k.podloga(n, t, 'fala') for n in ('wir', 'meduza')]; k.podloga('przystan', t, miejsce=PD.MIEJSCA_WLASNE['przystan'], h=40); [k.podloga('siodlo', t, 'fala', miejsce=m) for m in PD.MIEJSCA_WLASNE['siodlo']]; k.hologram('fortuna', t); k.hologram('zeton', t); k.hologram('meduza', t); k.hologram('roza', t)
    k.zapisz('kanal-2-zapadlisko-zmierzch', 'Z kanału, x = 7,5 km, zmierzch: „Fortuna” w Kole, „Żeton” nad Wirem (6 km), „Meduza” (7,5 km), podłogi Wiru i Meduzy')
    k = Kadr('wybrzeze.png', K.KADRY['wybrzeze'](), True); k.podloga('park', t, 'kolejka', miejsce=(21900.0, 150.0, 0.0), zd=np.array([(a, 30 * math.sin(a / 90)) for a in np.linspace(-500, 300, 30)])); k.podloga('wachlarz', t, 'fala'); k.podloga('grzywacz', t); k.hologram('kolejka', 2.2); k.hologram('karty', 5.0)
    k.zapisz('kanal-3-wybrzeze-zmierzch', 'Z kanału, x = 20,5 km, zmierzch: „Pętla” nad stacją kolejki (5 km), „Rozdanie” w zawiasie Wachlarza (8 km), podłoga parku ze śladem pociągu')
    k = Kadr('zapadlisko-noc.png', K.KADRY['zapadlisko']()); k.hologram('fortuna', t); k.hologram('dno', t); k.zapisz('blisko-fortuna-zapadlisko-noc', 'Z Zapadliska, noc: tarcza „Fortuna” w pustej osi Koła, hasło na ekranie obręczy; na dnie magenta „Zejście”')
    k = Kadr('zapadlisko-noc.png', K.KADRY['zapadlisko']()); k.hologram('fortuna', t, okret=700.0); k.zapisz('blisko-fortuna-rozsunieta', 'To samo, gdy okręt jest 700 m od otworu Koła: tarcza rozsunięta i przygaszona, otwór wolny')
    k = Kadr('laguna-noc.png', K.KADRY['laguna']()); k.podloga('wir', t); k.podloga('meduza', t); k.hologram('zeton', t); k.hologram('meduza', t); k.hologram('fortuna', t); k.zapisz('laguna-noc', 'Znad laguny, noc: widowisko zostaje przy kanale, palma i wzgórza są spokojne')


if __name__ == '__main__': main()
