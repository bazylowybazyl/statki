# ODCINKI TRASY: które otoczenie stoi na którym przęśle ringu. Czysty Python, bez bpy. Tabela z kontraktu („Wybrana trasa”).
# Numer przęsła n: przęsło zajmuje drogę od n · KROK do (n + 1) · KROK licząc od R01, środek w (n + 0,5) · KROK.
# Granica g to początek przęsła g. Szyny, platformy i fala są wspólne na całej długości; tu chodzi tylko o to, co je niesie i otacza.
import sys
from pathlib import Path
_W = str(Path(__file__).resolve().parents[2] / 'wspolne')
if _W not in sys.path: sys.path.insert(0, _W)
from trasa import KROK

# (pierwsze przęsło, przęsło za ostatnim, otoczenie, moduł, w tunelu)
TABELA = (
    (160, 239, 'grzbiet', 'o_grzbiet', False),           # przedmieście miasta A, km 302,7–452,2
    (239, 398, 'struna', 'o_struna', False),             # pustka 1, km 452,2–753,0
    (398, 509, 'akcelerator', 'o_akcelerator', False),   # pas fabryczny, km 753,0–963,0
    (509, 747, 'struna', 'o_struna', False),             # pustka 2, km 963,0–1413,3
    (747, 858, 'akwedukt', 'o_akwedukt', False),         # podejście do miasta B, km 1413,3–1623,3
    (858, 973, 'struna', 't_struna', True),              # tunel przy pełnej prędkości, km 1623,3–1840,9
    (973, 997, 'akwedukt', 't_akwedukt', True),          # tunel, hamowanie, km 1840,9–1886,3
    (997, 1040, 'akwedukt', 't_akwedukt', True),         # rampa (do km 1900,1) i nawy boczne pod miastem
)
GRANICE = tuple(w[0] for w in TABELA[1:-1])              # 239, 398, 509, 747, 858, 973
RAMPA = 997                                              # od tego przęsła pas główny wspina się rampą, boczne biegną prosto
# Przęsła graniczne: kotwica stoi po stronie Struny, sąsiad tylko domyka swój przekrój. przęsło → (moduł, otoczenie przed, otoczenie za).
KOTWICE = {239: ('kotwice', 'grzbiet', 'struna'), 397: ('kotwice', 'struna', 'akcelerator'), 509: ('kotwice', 'akcelerator', 'struna'),
           746: ('kotwice', 'struna', 'akwedukt'), 972: ('t_struna', 'struna', 'akwedukt')}      # 972: przejście muszli w nawę
MODULY = ('o_grzbiet', 'o_akcelerator', 'o_akwedukt', 'o_struna', 'kotwice', 't_struna', 't_akwedukt')


def odcinek(n):
    """Wiersz TABELI, do którego należy przęsło; None poza trasą."""
    return next((w for w in TABELA if w[0] <= n < w[1]), None)


def otoczenie(n):
    """Nazwa otoczenia: grzbiet, struna, akcelerator albo akwedukt (kotwica należy do Struny); None poza trasą."""
    w = odcinek(n); return w and w[2]


def modul(n):
    """Nazwa modułu, który buduje otoczenie tego przęsła; None poza trasą."""
    w = odcinek(n); return KOTWICE[n][0] if n in KOTWICE else w and w[3]


def graniczne(n):
    """Czy na tym przęśle przekrój otoczenia ma prawo się zmienić (kotwica albo przejście w tunelu)."""
    return n in KOTWICE


def sasiad_kotwicy(n):
    """'poczatek' — przęsło otoczenia zaraz za kotwicą (domyka przekrój na X = −946), 'koniec' — ostatnie przed kotwicą
    (na X = +946), 'oba' albo None. Przęsło samej Struny obok kotwicy niczego nie domyka: cięciwa i liny idą dalej w kotwicę."""
    if n in KOTWICE or otoczenie(n) is None: return None
    p = n - 1 in KOTWICE and otoczenie(n - 1) != otoczenie(n); k = n + 1 in KOTWICE and otoczenie(n + 1) != otoczenie(n)
    return 'oba' if p and k else 'poczatek' if p else 'koniec' if k else None


def w_tunelu(n):
    w = odcinek(n); return bool(w and w[4])


def km_srodka(n): return (n + .5) * KROK / 1000
def nr_przesla(km): return int(km * 1000 // KROK)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    for a, b, o, m, t in TABELA: print(f'{a:4}–{b:<4} km {a * KROK / 1000:7.1f}–{b * KROK / 1000:7.1f}  {o:12} {m:14} {"tunel" if t else ""}')
    for n, (m, a, b) in KOTWICE.items(): print(f'kotwica {n}: km {n * KROK / 1000:.1f}–{(n + 1) * KROK / 1000:.1f}, {a} → {b}, moduł {m}')
    assert GRANICE == (239, 398, 509, 747, 858, 973) and all(a[1] == b[0] for a, b in zip(TABELA, TABELA[1:]))
    assert [modul(n) for n in (238, 239, 240, 397, 398, 508, 509, 746, 747, 858, 972, 973, 997)] == ['o_grzbiet', 'kotwice', 'o_struna', 'kotwice', 'o_akcelerator', 'o_akcelerator', 'kotwice', 'kotwice', 'o_akwedukt', 't_struna', 't_struna', 't_akwedukt', 't_akwedukt']
    assert [sasiad_kotwicy(n) for n in (237, 238, 240, 396, 398, 508, 510, 747, 857, 973)] == [None, 'koniec', None, None, 'poczatek', 'koniec', None, 'poczatek', None, 'poczatek']
    print('zgodne z kontraktem')
