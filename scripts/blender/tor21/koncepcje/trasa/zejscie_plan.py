# ZEJŚCIE Z MIASTA A — plan: wysokości osi lotu, kaskada tarasów i kolejność miasta na przęsłach 160–191. Czysty Python bez siatek.
# Wysokości liczymy od osi pasów bocznych (Z = −3600), czyli w układzie przęsła Grzbietu: tak samo stoją kręgosłup, aleja i miasto.
import math
import numpy as np
import baza
from o_grzbiet import odmiana as odmiana_grzbietu

N0, N1 = 160, 192                                    # pierwsze przęsło za krawędzią miasta A i pierwsze, na którym tor jest już płaski
KROK = baza.KROK
POKLAD = 59.5                                        # ulica Grzbietu (o_grzbiet_podstawa.POKLAD)
KOND = 105.0                                         # kondygnacja kaskady: 30 pięter
ZEBRA = (-473.0, 473.0)                              # w przęśle dwa żebra estakady i dwie wręgi, w tych samych miejscach co na płaskim torze
BRZUCH = -846.0                                      # najniższy punkt klingi głównej względem osi lotu

# Kaskada: grupy dwóch–trzech przęseł o wspólnym tarasie, coraz niższe jak klinga nad nimi. (pierwsze przęsło, kondygnacje)
KASKADA = ((160, 22), (162, 19), (165, 16), (168, 13), (171, 10), (174, 7), (177, 4), (180, 2), (183, 0))
# Litery jak w Grzbiecie, do tego L: las z jeziorem pod szklanym liściem. Od przęsła 184 kolejność jest już dokładnie jego.
MIASTO = 'CBACLSBADLACDABLASBCABDL'


def h(x):
    """Wysokość osi lotu nad osią pasów bocznych w punkcie x miejsca „koniec_a” i pochylenie."""
    a, p = baza.trasa.os_tab(baza.KM_A + np.asarray(x, float) / 1000); return a + 3600.0, p


def srodek(n): return (n - N0 + .5) * KROK
def kondygnacje(n): return next((k for a, k in reversed(KASKADA) if n >= a), 0)
def taras(n): return kondygnacje(n) * KOND            # o ile miasto stoi wyżej niż ulica Grzbietu
def koniec_grupy(n): return kondygnacje(n) > 0 and kondygnacje(n + 1) != kondygnacje(n)
def miasto(n): return MIASTO[n - N0] if n - N0 < len(MIASTO) else odmiana_grzbietu(n)


# Sierp mieści się nad pasem zewnętrznym tylko tam, gdzie klinga jest dość wysoko; niżej niosą ją widełki z wręgi.
H_SIERPU = 1430.0
def sierp(x): return float(h(x)[0]) > H_SIERPU


if __name__ == '__main__':
    for n in range(N0, N1): print(n, round(srodek(n)), miasto(n), kondygnacje(n), round(float(h(srodek(n))[0])), 'sierpy' if sierp(srodek(n)) else 'widełki')
