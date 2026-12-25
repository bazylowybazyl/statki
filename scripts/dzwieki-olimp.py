"""Dźwięki superkapitału Marsa „Olimp”: superlaser (`superlaser*`) i czterolufowa wieża Valkyrie (`valkyrie4*`).

blender --background --factory-startup --python-exit-code 1 -P scripts/dzwieki-olimp.py
Synteza z domieszką nagrań, które są już w grze. Narzędzia syntezy pochodzą z `scripts/dzwieki-terra-nova.py`. Losowość z ziarna.
"""
import importlib.util
import sys
from pathlib import Path
import numpy as np

argv, sys.argv = sys.argv, [sys.argv[0], '--', 'narzedzia']      # sam moduł z narzędziami, bez liczenia dźwięków Terra Novy
sp = importlib.util.spec_from_file_location('tn', Path(__file__).resolve().parent / 'dzwieki-terra-nova.py')
Q = importlib.util.module_from_spec(sp)
sp.loader.exec_module(Q)
sys.argv = argv
CEL, AI, T, N, osc, szum, pasmo, tempo, wczytaj, Szyna, zapisz = Q.CEL, Q.AI, Q.T, Q.N, Q.osc, Q.szum, Q.pasmo, Q.tempo, Q.wczytaj, Q.Szyna, Q.zapisz
Q.rng = np.random.default_rng(5321)

# ---- superlaser, ładowanie: dokładnie chargeTime karty (5 s). Osiemnaście cewek zapala się od środka okrętu do dziobu, każda z uderzeniem
d = 5.0; s = Szyna(d); t = T(d); k = t / d; ros = .12 + .88 * k ** 1.7
f = (34 + 40 * k ** 1.4) * (1 + .006 * szum(t, 2, 14))
s.dodaj(np.tanh(1.8 * (osc(f) + .6 * osc(2.01 * f) + .4 * osc(3.02 * f) + .25 * osc(5.04 * f))) * ros, -2, a=.12, b=.02)
f = (88 + 760 * k ** 2.6) * (1 + .008 * szum(t, 4, 25))
s.dodaj((osc(f) + .4 * osc(1.503 * f) + .25 * osc(2.01 * f)) * ros ** 2 * (.7 + .3 * osc(9 + 34 * k)), -9, a=.3, b=.015)
s.dodaj(szum(t, 240, 2600) * ros ** 2.4 * (.5 + .5 * np.abs(szum(t, 6, 40))), -10, a=.4, b=.015)
for i in range(18):
    u = T(.55); w = .35 + .65 * (i / 17) ** 1.2; f0 = 62 + 5.2 * i
    s.dodaj(np.tanh(2 * osc(f0 * (1 + 1.6 * np.exp(-u * 42)))) * np.exp(-u * 8.5) * w, -6 - 6 * (1 - w), at=d * (i + 1) / 22.5, a=.001, b=.1, pan=.3 * (-1) ** i)
    s.dodaj(szum(u, 900, 6400) * np.exp(-u * 24) * w, -13 - 6 * (1 - w), at=d * (i + 1) / 22.5, a=.0006, b=.05, pan=-.3 * (-1) ** i)
b = wczytaj(CEL / 'gungnirLadowanie.flac'); b = tempo(b, len(b) / Q.R / d * .999); s.dodaj(pasmo(b, 60, 4200), -8, a=.1, b=.02)
zapisz('superlaserLadowanie', s.gotowe(-17.2, -4.6, a=.01, b=.006, echo=-12)[:N(d)])

# ---- superlaser, wiązka: uderzenie, 2,6 s ryku i 0,8 s zgasania
d = 3.6; s = Szyna(d); t = T(d); trwa = np.interp(t, [0, .02, .25, 2.5, 2.72, d], [0, 1, .86, .92, .30, 0])
u = T(1.1); s.dodaj(np.tanh(2.4 * osc(31 * (1 + 3.2 * np.exp(-u * 24)))) * np.exp(-u * 3.6), 1, a=.001, b=.3)
s.dodaj(szum(T(.3), 300, 9000) * np.exp(-T(.3) * 17), -2, a=.0005, b=.08)
drg = 1 + .014 * szum(t, 2, 18); f = 47 * drg * (1 + 1.4 * np.exp(-t * 14))
s.dodaj(np.tanh(2.1 * (osc(f) + .7 * osc(2.004 * f) + .5 * osc(3.01 * f) + .34 * osc(5.02 * f) + .22 * osc(7.03 * f))) * trwa, 0, b=.2)
s.dodaj((osc(233 * drg) + .6 * osc(349 * drg) + .3 * osc(466.6 * drg)) * trwa * (.65 + .35 * osc(23 + 0 * t)), -10, b=.25)
s.dodaj(szum(t, 380, 5200) * trwa * (.45 + .55 * np.abs(szum(t, 11, 70))), -6, b=.3, pan=.12)
b = wczytaj(CEL / 'gungnir.flac'); s.dodaj(pasmo(tempo(b, .74), 45, 5200), -4, b=.5, pan=-.12)
b = wczytaj(AI / 'promienStrzal_2.mp3'); s.dodaj(pasmo(tempo(b, .7), 60, 5200)[:N(3.2)], -6, b=.6)
zapisz('superlaser', s.gotowe(-13.2, -2.4, b=.12, echo=-9))

# ---- superlaser, trafienie: metal wrze i pęka, dopóki wiązka się wierci (powtarza się co 0,9 s)
d = 1.5; s = Szyna(d); t = T(d); o = np.interp(t, [0, .04, .7, d], [0, 1, .7, 0])
s.dodaj(np.tanh(2 * osc(41 * (1 + .9 * np.exp(-t * 11)) * (1 + .03 * szum(t, 3, 30)))) * o, -2, b=.3)
s.dodaj(szum(t, 500, 7800) * o * np.abs(szum(t, 14, 90)), -4, b=.3, pan=.2)
b = wczytaj(CEL / 'ciecie.flac'); s.dodaj(pasmo(tempo(b, .8), 80, 7000), -3, b=.3, pan=-.2)
b = wczytaj(CEL / 'rozerwanie1.flac'); s.dodaj(pasmo(tempo(b, .82), 45, 5200), -6, at=.12, b=.2)
zapisz('superlaserTraf', s.gotowe(-14.6, -3.4, b=.12))

# ---- Valkyrie IV: cztery szyny w jednej salwie, ładowanie równo z kartą (0,5 s)
d = .5; s = Szyna(d); t = T(d); k = t / d; ros = .1 + .9 * k ** 1.7
f = (96 + 340 * k ** 1.9) * (1 + .008 * szum(t, 5, 30))
s.dodaj((osc(f) + .5 * osc(2.01 * f) + .3 * osc(3.03 * f)) * ros * (.72 + .28 * osc(16 + 40 * k)), -3, a=.02, b=.01)
b = wczytaj(CEL / 'valkyrieLadowanie.flac'); s.dodaj(pasmo(tempo(b, .56), 90, 7000)[:N(d)] * ros[:len(tempo(b, .56))][:N(d)], -2, a=.01, b=.01)
zapisz('valkyrie4Ladowanie', s.gotowe(-18.6, -6, a=.005, b=.006, echo=-16)[:N(d)])
d = 2.1; s = Szyna(d); t = T(d)
for i, (tm, vol, pan) in enumerate(((.82, 0, -.25), (.79, -2, .25), (.86, -3, -.1), (.76, -3, .1))):
    s.dodaj(pasmo(tempo(wczytaj(CEL / 'valkyrie.flac'), tm), 40, 9500), vol, at=.012 * i, b=.3, pan=pan)
s.dodaj(np.tanh(2.2 * osc(38 * (1 + 2.6 * np.exp(-t * 28)))) * np.exp(-t * 4.6), -1, a=.001, b=.3)
b = wczytaj(CEL / 'deimos1.flac'); s.dodaj(pasmo(tempo(b, 1.06), 45, 7000), -7, b=.3)
zapisz('valkyrie4', s.gotowe(-15.0, -3.2, b=.14, echo=-11))
d = 1.7; s = Szyna(d); t = T(d)
s.dodaj(pasmo(tempo(wczytaj(CEL / 'przebicieValkyrie.flac'), .8), 45, 8000), 0, b=.3)
s.dodaj(pasmo(tempo(wczytaj(CEL / 'przebicieDeimosa.flac'), 1.08), 45, 7000), -5, at=.02, b=.3, pan=.2)
s.dodaj(np.tanh(2 * osc(44 * (1 + 1.8 * np.exp(-t * 26)))) * np.exp(-t * 6), -3, a=.001, b=.3)
zapisz('przebicieValkyrie4', s.gotowe(-15.8, -3.8, b=.12, echo=-12))
