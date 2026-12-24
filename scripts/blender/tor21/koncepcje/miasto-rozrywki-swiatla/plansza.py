# Plansze z góry bez Blendera: wszystkie podłogi w jednej skali, tryby wzoru, trzy klatki ruchu.   python plansza.py
import sys, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).parent))
import podlogi as PD
WY = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/swiatla'; WY.mkdir(parents=True, exist_ok=True)
CZC = lambda r, b=False: ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf' if b else 'C:/Windows/Fonts/segoeui.ttf', r)


def ton(k):
    """Liniowe światło → sRGB z miękkim kolanem (jak ACES z grubsza)."""
    k = np.asarray(k, float); k = k * (2.51 * k + .03) / (k * (2.43 * k + .59) + .14); return tuple(int(v) for v in (np.clip(k, 0, 1) ** (1 / 2.2) * 255))


def rysuj(F, K, px=1.0, rozm=(640, 640), srodek=(0, 0), tlo=(6, 8, 14), fuga=(60, 42, 16), blask=True):
    """Pola F w barwach K (liniowo) z góry; +Y budynku (woda) w dół obrazu, jak widzi je gracz z kanału."""
    im = Image.new('RGB', rozm, tlo); d = ImageDraw.Draw(im); cx, cy = rozm[0] / 2 - srodek[0] * px, rozm[1] / 2 - srodek[1] * px
    for w, k in zip(F['wielokaty'], K): d.polygon([(cx + x * px, cy + y * px) for x, y in w], fill=ton(k), outline=fuga if px > .45 else None)
    if blask: b = im.filter(ImageFilter.GaussianBlur(7)); im = Image.fromarray(np.clip(np.asarray(im, float) + np.asarray(b, float) * .55, 0, 255).astype('u1'))
    return im


def podpis(im, t, m=None):
    d = ImageDraw.Draw(im); d.text((12, 8), t, (255, 255, 255), CZC(20, True))
    if m: d.text((12, 34), m, (170, 190, 200), CZC(14))
    return im


def wszystkie(t=3.0):
    """Dziesięć podłóg w jednej skali (1 px = 2 m), w spoczynku."""
    N = list(PD.PODLOGI); im = Image.new('RGB', (1920, 1080), (6, 8, 14))
    for i, n in enumerate(N):
        F = PD.pola(n); q = PD.PODLOGI[n]; px = .25 if n == 'park' else .34; a = rysuj(F, PD.wzor(F, t), px, (384, 500), q.get('srodek', (0, 0)) if n != 'manta' else (0, 20)); podpis(a, n.upper(), f'{len(F["id"])} pól · {(F["w"] * F["d"]).sum() / 1e4:.0f} ha'); ImageDraw.Draw(a).text((12, 470), q['opis'][:58], (150, 165, 175), CZC(12)); im.paste(a, (384 * (i % 5), 20 + 520 * (i // 5)))
    im.save(WY / 'plansza-podlogi-z-gory.png')


def tryby(n='wir'):
    F = PD.pola(n); im = Image.new('RGB', (1920, 1080), (6, 8, 14)); Z = np.array([(math.cos(a) * 470, math.sin(a) * 470) for a in np.linspace(2.2, 3.4, 30)])
    L = [('dzień: posadzka', PD.posadzka(F) * .9), ('oddech (spoczynek)', PD.wzor(F, 3.0)), ('fala w takt miasta', PD.wzor(F, 3.3, 'fala')), ('zapowiedź: ruletka', PD.wzor(F, 6.0, 'zapowiedz', 5)), ('kolejka przejeżdża', PD.wzor(F, 3.0, 'kolejka', Z)), ('alarm: do wyjść', PD.wzor(F, 3.0, 'alarm'))]
    for i, (t, K) in enumerate(L): a = rysuj(F, K, .46, (640, 540), tlo=(150, 140, 120) if i == 0 else (6, 8, 14), fuga=(120, 90, 40) if i == 0 else (60, 42, 16), blask=i > 0); podpis(a, t); im.paste(a, (640 * (i % 3), 540 * (i // 3)))
    im.save(WY / f'plansza-tryby-{n}.png')


def ruch(n='wir', czasy=(2.0, 7.5, 10.6)):
    F = PD.pola(n); im = Image.new('RGB', (1920, 1080), (6, 8, 14))
    for i, t in enumerate(czasy): a = rysuj(F, PD.wzor(F, t, 'zapowiedz', 5), .46, (640, 1080)); podpis(a, f'zapowiedź widowiska · t = {t:.1f} s', ('kula krąży, trzy obroty', 'kula zwalnia', 'staje: wygrany sektor i rozbłysk od cokołu')[i]); im.paste(a, (640 * i, 0))
    im.save(WY / f'plansza-ruch-{n}.png')


if __name__ == '__main__': wszystkie(); tryby(); ruch()
