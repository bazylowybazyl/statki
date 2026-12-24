# Kadry palmy ponad te z miasto-rozrywki/koncepcja.py.
def kadry(KADRY, gra, z):
    """Kadry do porównania: te same dla dzisiejszej i nowej palmy."""
    import sys, mapy; from pathlib import Path
    if 'ksztalt' not in sys.modules: mapy.KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/palma/mapy-dzis'
    KADRY.update({'12_km_dalej': lambda: gra(12000.0), '12_km_skret': lambda: gra(12000.0, 24.0), 'z_boku': lambda: z((19600, -350, 1700), (15900, 5300, 160), 46), 'prosto_z_gory': lambda: z((15700, 5000, 12500), (15760, 5200, 0), 36), 'plywa': lambda: z((13350, 2950, 330), (16300, 5500, 230), 52), 'schody': lambda: z((12650, 3000, 420), (17400, 6200, 330), 34), 'korona': lambda: z((18600, 3300, 1050), (17000, 5900, 300), 46), 'czubki': lambda: z((14250, 7350, 150), (15900, 6700, 60), 56)})
