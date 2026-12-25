# SPIS MODELI POKŁADU: id z umowy → funkcja (detal 2 | 1 | 0, odmiana) → `siatka.Bufor` w osiach ringu (x od środka modułu, g = bok, z bezwzględne).
import importlib

# id → (plik, funkcja, ile odmian ma własną siatkę)
SPIS = {
    'Pochylnia-DAL': ('pochylnia_dal', 'bryla', 1),
    'pawilon-a': ('pawilony', 'pawilon_a', 1), 'pawilon-b': ('pawilony', 'pawilon_b', 1), 'wieza-nadzoru': ('wieza_nadzoru', 'wieza', 1), 'skraj': ('skraj', 'skraj', 2),
    'parking-l': ('parking', 'parking_l', 1), 'parking-m': ('parking', 'parking_m', 1), 'parking-s': ('parking', 'parking_s', 1), 'parking-koniec': ('parking', 'parking_koniec', 1), 'parking-dworzec': ('parking', 'parking_dworzec', 1),
    'keja-gladka': ('keja', 'keja_gladka', 1), 'keja-rozdzielnia': ('keja', 'keja_rozdzielnia', 1), 'keja-wezwanie': ('keja', 'keja_wezwanie', 1), 'maszt': ('maszt', 'maszt', 1),
    'hala': ('stacja_hala', 'hala', 1), 'hala-czolo': ('stacja_czolo', 'czolo', 1), 'znak-stacji': ('stacja_znak', 'znak', 1),
}


def _robi(id_):
    plik, f, n = SPIS[id_]
    return lambda detal=2, odmiana=0: getattr(importlib.import_module(plik), f)(detal, odmiana % n)


CZESCI = {k: _robi(k) for k in SPIS}
