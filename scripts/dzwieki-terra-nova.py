"""Dźwięki broni energetycznej Terra Novy: laser w kuli (`dziala/orbis*`) i rakieta energetyczna Fulmen (`rakiety/fulmen*`).

blender --background --factory-startup --python-exit-code 1 -P scripts/dzwieki-terra-nova.py [-- orbis | fulmen]
Synteza z domieszką nagrań, które są już w grze (`public/sounds/ai`). Blender jest tu tylko po to, żeby czytać i zapisywać FLAC (moduł `aud`).
Losowość z ziarna, więc ponowne uruchomienie daje te same pliki. Poziomy (część głośna, szczyt) dobrane do sąsiednich nagrań.
"""
import aud, numpy as np, sys
from pathlib import Path
R = 44100
AI = Path('public/sounds/ai'); CEL = Path('public/sounds/dziala')
rng = np.random.default_rng(1225)
N = lambda t: int(round(t * R)); T = lambda d: np.arange(N(d)) / R
amp = lambda x: 10 ** (x / 20); db = lambda x: 20 * np.log10(x + 1e-10)
def wczytaj(p):
    s = aud.Sound.file(str(p)); r, c = s.specs
    x = np.asarray(s.data(), np.float64).reshape(-1, int(c)).mean(1)
    if abs(r - R) > 1: x = np.interp(np.arange(0, len(x) - 1, r / R), np.arange(len(x)), x)
    return x
def pasmo(x, lo, hi, z=.35):
    """Filtr pasmowy w dziedzinie częstotliwości, zbocza po 1/3 oktawy."""
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / R)[1:]; o = np.log2(f)
    m = 1 / (1 + np.exp(-(o - np.log2(lo)) / z * 4)) / (1 + np.exp((o - np.log2(hi)) / z * 4)); m = np.r_[0, m]
    return np.fft.irfft(F * (m if x.ndim == 1 else m[:, None]), len(x), axis=0)
def tempo(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), pasmo(x, 20, min(18000, 18000 / k)) if k > 1 else x)
def glosnosc(x):
    n = N(.05); y = x[:len(x) // n * n].reshape(len(x) // n, -1); m = np.sort((y ** 2).mean(1)); return np.sqrt(m[-max(1, len(m) // 4):].mean())
osc = lambda f: np.sin(2 * np.pi * np.cumsum(f) / R)
szum = lambda t, lo, hi: (lambda v: v / np.sqrt((v * v).mean()))(pasmo(rng.normal(size=len(t)), lo, hi))
class Szyna:
    def __init__(s, d): s.x = np.zeros((N(d), 2))
    def dodaj(s, x, vol, at=0, a=.002, b=.05, pan=0):
        i = N(at); x = np.array(x[:len(s.x) - i]); na, nb = min(len(x), max(1, N(a))), min(len(x), max(1, N(b)))
        x[:na] *= np.linspace(0, 1, na); x[-nb:] *= np.linspace(1, 0, nb)
        x *= amp(vol) / (glosnosc(x) + 1e-9)
        s.x[i:i + len(x)] += x[:, None] * np.sqrt(1 + np.array([-1, 1]) * pan)
    def gotowe(s, poziom, szczyt, a=.0005, b=.02, echo=-13):
        x = pasmo(s.x, 32, 16500)
        t = T(.5); ir = np.stack([pasmo(rng.normal(size=len(t)), 300, 6000) for _ in 'LP'], 1) * np.exp(-7 * t / .5)[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
        if echo:
            n = len(x) + len(ir); y = np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(ir, n, axis=0), n, axis=0)[:len(x)]
            x = x + y * amp(echo) * np.sqrt((x * x).mean()) / (np.sqrt((y * y).mean()) + 1e-9)
        na, nb = max(1, N(a)), max(1, N(b)); x[:na] *= np.linspace(0, 1, na)[:, None]; x[-nb:] *= np.linspace(1, 0, nb)[:, None]
        x *= amp(poziom) / glosnosc(x); x = np.tanh(1.14 * x) / 1.14
        return x * min(1, amp(szczyt) / np.abs(x).max())
def zapisz(id, x):
    aud.Sound.buffer(np.ascontiguousarray(x, np.float32), R).write(str(CEL / (id + '.flac')), R, 2, aud.FORMAT_S16, aud.CONTAINER_FLAC, aud.CODEC_FLAC)
    y = aud.Sound.file(str(CEL / (id + '.flac'))).data(); w = np.abs(x).max(1); F = np.abs(np.fft.rfft(x.mean(1))) ** 2; f = np.fft.rfftfreq(len(x), 1 / R)
    print(f'DZWIEK {id}: {len(x) / R:.3f} s ({len(x)} pr., w pliku {len(y)}), część głośna {db(glosnosc(x)):.1f} dB, szczyt {db(w.max()):.1f} dB, atak {np.argmax(w > .25 * w.max()) * 1000 / R:.0f} ms, poniżej 150 Hz {100 * F[f < 150].sum() / F.sum():.0f}%, powyżej 2 kHz {100 * F[f > 2000].sum() / F.sum():.0f}%')
co = [q for q in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else ['orbis', 'fulmen']

if 'orbis' in co:
    # ---- wiązka: ostry zapłon, potem równe palenie przez 0,83 s serii i krótkie zgaszenie
    d = 1.18; s = Szyna(d); t = T(d); trwa = np.interp(t, [0, .012, .09, .84, 1.0, d], [0, 1, .82, .86, .16, 0])
    drg = 1 + .012 * szum(t, 3, 22)
    nosna = 96 * drg * (1 + 2.1 * np.exp(-t * 34))
    s.dodaj(np.tanh(1.5 * (osc(nosna) + .55 * osc(2.004 * nosna) + .34 * osc(3.01 * nosna) + .22 * osc(5.03 * nosna))) * trwa, -2, b=.12)
    s.dodaj((osc(412 * drg * (1 + 1.5 * np.exp(-t * 26))) + .5 * osc(618 * drg)) * trwa * (.72 + .28 * osc(27 + 0 * t)), -9, b=.12)
    s.dodaj(szum(t, 900, 5200) * trwa * (.6 + .4 * np.abs(szum(t, 9, 40))), -9, b=.14)
    b = wczytaj(AI / 'wiazka_1.mp3'); b = tempo(b, .86); s.dodaj(pasmo(np.resize(b, len(t)), 180, 7800) * trwa, -4, b=.12, pan=.18)
    b = wczytaj(AI / 'promienStrzal_2.mp3'); s.dodaj(pasmo(tempo(b, 1.32), 110, 7000)[:N(1.05)], -5, b=.3, pan=-.18)
    b = wczytaj(AI / 'wiazkaPuls_1.mp3'); s.dodaj(pasmo(tempo(b, .92), 260, 9000), -2, b=.16)
    u = T(.24); s.dodaj(np.tanh(1.6 * osc(118 * (.6 + 2.4 * np.exp(-u * 60) + .7 * np.exp(-u * 12)))) * np.exp(-11 * u), -3, a=.0008)
    zapisz('orbis', s.gotowe(-15.6, -4.2, b=.09))
    # ---- ładowanie: dokładnie chargeTime karty (0,5 s), narasta do samego strzału
    d = .5; s = Szyna(d); t = T(d); k = t / d; ros = .10 + .90 * k ** 1.8
    f = (150 + 520 * k ** 1.7) * (1 + .01 * szum(t, 5, 30))
    s.dodaj((osc(f) + .45 * osc(2.01 * f) + .3 * osc(3.02 * f)) * ros * (.75 + .25 * osc(18 + 46 * k)), -3, a=.02, b=.012)
    s.dodaj(szum(t, 700, 6200) * ros ** 1.4, -10, a=.03, b=.012)
    b = wczytaj(CEL / 'gungnirLadowanie.flac')[-N(1.0):]; s.dodaj(pasmo(tempo(b, 2.0), 150, 8800) * ros[:len(tempo(b, 2.0))] if len(tempo(b, 2.0)) <= len(ros) else pasmo(tempo(b, 2.0), 150, 8800)[:len(ros)] * ros, -4, a=.02, b=.012)
    zapisz('orbisLadowanie', s.gotowe(-19.2, -6.5, a=.006, b=.007, echo=-16))

if 'fulmen' in co:
    CEL = Path('public/sounds/rakiety'); rng = np.random.default_rng(4077)
    # ---- wyrzut: trzask wyładowania i opadający ton, jakby komora oddawała ładunek
    d = .62; s = Szyna(d); t = T(d)
    s.dodaj(np.tanh(2.2 * osc(170 + 1750 * np.exp(-t * 21))) * np.exp(-t * 9.5), -3, a=.0006, b=.1)
    s.dodaj(np.tanh(1.7 * osc(96 * (1 + 2.2 * np.exp(-t * 30)))) * np.exp(-t * 8), -4, a=.0008, b=.12)
    s.dodaj(szum(t, 1500, 9500) * np.exp(-t * 26), -5, a=.0004, b=.05, pan=.15)
    s.dodaj(szum(t, 400, 3200) * np.exp(-t * 7) * (.4 + .6 * np.abs(szum(t, 18, 60))), -11, a=.003, b=.12, pan=-.15)
    b = wczytaj(AI / 'wiazkaPuls_1.mp3'); s.dodaj(pasmo(tempo(b, 1.18), 240, 9000)[:N(.5)], -6, b=.12)
    zapisz('fulmenWyrzut', s.gotowe(-16.5, -5.2, b=.05))
    # ---- zapłon: grot rozpędza się, ton rośnie i przechodzi w brzęczenie lotu
    d = .74; s = Szyna(d); t = T(d); k = t / d; o = np.interp(t, [0, .05, .3, d], [0, 1, .62, 0])
    f = 120 + 520 * k ** .6
    s.dodaj((osc(f) + .5 * osc(2.01 * f) + .28 * osc(3.02 * f)) * o * (.7 + .3 * osc(44 + 30 * k)), -4, a=.012, b=.16)
    s.dodaj(szum(t, 700, 7000) * o * (.5 + .5 * k), -7, a=.02, b=.16, pan=.12)
    b = wczytaj(AI / 'promienStrzal_2.mp3'); s.dodaj(pasmo(tempo(b, 1.7), 200, 8000)[:N(.7)] , -7, a=.01, b=.2, pan=-.12)
    zapisz('fulmenZaplon', s.gotowe(-18, -6.4, a=.004, b=.08))
    # ---- lot: pętla bez szwu; każdy ton ma całkowitą liczbę okresów, szum zawija się na końcu
    d = 2.4; n = N(d); t = np.arange(n) / R; c = lambda f: np.round(f * d) / d
    sin = lambda f, faza=0.0: np.sin(2 * np.pi * (c(f) * t + faza))
    def szumP(lo, hi):          # szum z widma: okresowy na długości pętli
        F = np.zeros(n // 2 + 1, complex); f = np.fft.rfftfreq(n, 1 / R); m = (f > lo) & (f < hi); F[m] = np.exp(2j * np.pi * rng.random(m.sum())) / np.sqrt(f[m]); x = np.fft.irfft(F, n); return x / np.sqrt((x * x).mean())
    drg = 1 + .22 * sin(5.4) + .14 * sin(11.3, .3)
    baza = np.tanh(1.3 * (sin(118) + .6 * sin(236.4, .2) + .4 * sin(354.9, .5))) * drg
    swiergot = (sin(912) * (.6 + .4 * sin(27.5)) + .7 * sin(1371, .4) * (.6 + .4 * sin(31.2, .6))) * .5
    x = baza * .62 + swiergot * .2 + szumP(500, 6200) * .16 * (.7 + .3 * sin(19.2)) + szumP(70, 260) * .2
    L = np.stack([x, .86 * x + .14 * np.roll(x, N(.011))], 1); L *= amp(-21) / glosnosc(L); L *= min(1, amp(-9) / np.abs(L).max()); zapisz('fulmenLot', L)
    # ---- trafienie: krótki grom, trzaski łuków i syk stygnącego gazu
    for nr, (zi, wys) in enumerate(((11, 1.0), (23, .9)), 1):
        rng = np.random.default_rng(4100 + zi); d = 1.05; s = Szyna(d); t = T(d)
        s.dodaj(np.tanh(2 * osc(74 * wys * (1 + 2.6 * np.exp(-t * 34)))) * np.exp(-t * 7), -1, a=.0006, b=.2)
        s.dodaj(szum(t, 900, 11000) * np.exp(-t * 34), -2, a=.0003, b=.05)
        s.dodaj(np.tanh(1.8 * osc((330 + 1400 * np.exp(-t * 17)) * wys)) * np.exp(-t * 12), -7, a=.0006, b=.1)
        luki = np.zeros(len(t))
        for _ in range(16):
            p = N(.03 + .62 * rng.random() ** 1.4); m = min(len(t) - p, N(.012 + .03 * rng.random())); e = np.exp(-np.linspace(0, 6, m)); luki[p:p + m] += rng.normal(size=m) * e * (.4 + .6 * rng.random())
        s.dodaj(pasmo(luki, 1400, 12000), -9, b=.1, pan=.25 if nr == 1 else -.25)
        s.dodaj(szum(t, 500, 5200) * np.exp(-t * 4.2), -13, a=.02, b=.3)
        b = wczytaj(CEL / f'rozprysk{nr}.flac'); s.dodaj(pasmo(tempo(b, .84), 60, 5200)[:N(1.0)], -6, b=.25)
        zapisz(f'fulmenTraf{nr}', s.gotowe(-14.8, -3.6, b=.14))
