# SPIS MODELI WIEŻ I MURU: id → (zestaw, funkcja(szczegółowość 2 z bliska, 1, 0 z daleka, odmiana), ile odmian). Zestaw `wieze` idzie do `wieze21.json`, `burta` do `burta.json`.
import baszta
import kula
import mur

SPIS = {
    'kula-wielka': ('wieze', lambda d, o: kula.kula('wielka', d), 1), 'kula-srednia': ('wieze', lambda d, o: kula.kula('srednia', d), 1), 'kula-mala': ('wieze', lambda d, o: kula.kula('mala', d), 1), 'dzialko': ('wieze', lambda d, o: kula.kula('dzialko', d), 1),
    'jarzmo-wielkie': ('wieze', lambda d, o: kula.jarzmo('wielka', d), 1), 'jarzmo-srednie': ('wieze', lambda d, o: kula.jarzmo('srednia', d), 1),
    **{f'baszta-{r}': ('wieze', lambda d, o, r=r: baszta.baszta(r, d), 1) for r in baszta.RODZAJE}, **{f'konsola-{r}': ('wieze', lambda d, o, r=r: baszta.konsola(r, d), 1) for r in ('mur', 'port', 'c03')},
    **{n: ('burta', lambda d, o, n=n: mur.element(n, d, o), ile) for n, ile in mur.ELEMENTY.items()},
}
