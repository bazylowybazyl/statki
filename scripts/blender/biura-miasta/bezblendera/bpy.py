# atrapa: przepisy modeli używają bpy tylko do zamiany siatki na obiekt, czego tu nie robimy
class _Brak:
    def __getattr__(self, n): return _Brak()
    def __call__(self, *a, **k): raise RuntimeError('atrapa bpy: ' + repr(a)[:80])
data = context = ops = types = _Brak()
