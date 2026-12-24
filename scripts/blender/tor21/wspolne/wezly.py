# Mały zapis wyrażeń na węzłach shadera Blendera: przeniesienie wzorów z TSL gry bez układania węzłów po nazwie.
#   g = Graf(drzewo);  p = g.obiekt();  jasne = smooth(0, 7, p.z) * 0.5 + 0.2
# Wartość `W` ma rodzaj 'f' (liczba) albo 'v' (wektor / barwa); liczby i krotki można mieszać wprost.
import bpy


class W:
    __slots__ = ('g', 's', 'r')

    def __init__(self, g, s, r):
        self.g, self.s, self.r = g, s, r

    def _op(self, inne, op, odwrotnie=False):
        a, b = (inne, self) if odwrotnie else (self, inne)
        return self.g.dwa(op, a, b)

    def __add__(self, b): return self._op(b, 'ADD')
    def __radd__(self, b): return self._op(b, 'ADD', True)
    def __sub__(self, b): return self._op(b, 'SUBTRACT')
    def __rsub__(self, b): return self._op(b, 'SUBTRACT', True)
    def __mul__(self, b): return self._op(b, 'MULTIPLY')
    def __rmul__(self, b): return self._op(b, 'MULTIPLY', True)
    def __truediv__(self, b): return self._op(b, 'DIVIDE')
    def __rtruediv__(self, b): return self._op(b, 'DIVIDE', True)
    def __neg__(self): return self * -1.0

    @property
    def x(self): return self.g.rozdziel(self)[0]
    @property
    def y(self): return self.g.rozdziel(self)[1]
    @property
    def z(self): return self.g.rozdziel(self)[2]


def _rodzaj(a):
    return a.r if isinstance(a, W) else 'v' if isinstance(a, (tuple, list)) else 'f'


class Graf:
    def __init__(self, drzewo):
        self.t = drzewo
        self._rozdz = {}

    def wezel(self, typ, **ust):
        n = self.t.nodes.new(typ)
        for k, v in ust.items():
            setattr(n, k, v)
        return n

    def wloz(self, gniazdo, a):
        if isinstance(a, W):
            self.t.links.new(a.s, gniazdo)
        elif isinstance(a, (tuple, list)):
            gniazdo.default_value = tuple(a) + (1.0,) * (len(gniazdo.default_value) - len(a))
        else:
            try:
                gniazdo.default_value = a
            except (TypeError, ValueError):
                n = len(gniazdo.default_value)
                gniazdo.default_value = (a,) * 3 + (1.0,) * (n - 3)

    def dwa(self, op, a, b):
        if _rodzaj(a) == 'f' and _rodzaj(b) == 'f':
            n = self.wezel('ShaderNodeMath', operation=op)
            self.wloz(n.inputs[0], a); self.wloz(n.inputs[1], b)
            return W(self, n.outputs[0], 'f')
        n = self.wezel('ShaderNodeVectorMath', operation={'POWER': 'POWER'}.get(op, op))
        self.wloz(n.inputs[0], a); self.wloz(n.inputs[1], b)
        return W(self, n.outputs[0], 'v')

    def jeden(self, op, a):
        if _rodzaj(a) == 'v':
            op = {'FRACT': 'FRACTION'}.get(op, op)
            n = self.wezel('ShaderNodeVectorMath', operation=op); self.wloz(n.inputs[0], a)
            return W(self, n.outputs[0], 'v')
        n = self.wezel('ShaderNodeMath', operation=op); self.wloz(n.inputs[0], a)
        return W(self, n.outputs[0], 'f')

    def rozdziel(self, a):
        k = a.s.as_pointer()
        if k not in self._rozdz:
            n = self.wezel('ShaderNodeSeparateXYZ'); self.wloz(n.inputs[0], a)
            self._rozdz[k] = [W(self, q, 'f') for q in n.outputs]
        return self._rozdz[k]

    # ── funkcje ──
    def vec(self, x, y, z=0.0):
        n = self.wezel('ShaderNodeCombineXYZ')
        for i, q in enumerate((x, y, z)): self.wloz(n.inputs[i], q)
        return W(self, n.outputs[0], 'v')

    def abs(self, a): return self.jeden('ABSOLUTE', a)
    def floor(self, a): return self.jeden('FLOOR', a)
    def fract(self, a): return self.jeden('FRACT', a)
    def sin(self, a): return self.jeden('SINE', a)
    def cos(self, a): return self.jeden('COSINE', a)
    def sqrt(self, a): return self.jeden('SQRT', a)
    def exp(self, a): return self.jeden('EXPONENT', a)
    def pow(self, a, b): return self.dwa('POWER', a, b)
    def min(self, a, b): return self.dwa('MINIMUM', a, b)
    def max(self, a, b): return self.dwa('MAXIMUM', a, b)
    def clamp(self, a, lo=0.0, hi=1.0): return self.min(self.max(a, lo), hi)
    def step(self, prog, a):                                    # 1, gdy a > prog
        return self.dwa('GREATER_THAN', a, prog)
    def rowne(self, a, b, eps=0.02):                            # 1, gdy |a − b| < eps
        return self.dwa('LESS_THAN', self.abs(a - b), eps)

    def smooth(self, a, b, x):
        n = self.wezel('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', clamp=True)
        self.wloz(n.inputs[0], x); self.wloz(n.inputs[1], a); self.wloz(n.inputs[2], b)
        return W(self, n.outputs[0], 'f')

    def mix(self, a, b, t):
        v = 'v' in (_rodzaj(a), _rodzaj(b))
        n = self.wezel('ShaderNodeMix', data_type='VECTOR' if v else 'FLOAT', clamp_factor=False)
        if v: n.factor_mode = 'UNIFORM'
        we = [s for s in n.inputs if s.enabled]
        self.wloz(we[0], t); self.wloz(we[1], a); self.wloz(we[2], b)
        return W(self, [s for s in n.outputs if s.enabled][0], 'v' if v else 'f')

    def dot(self, a, b):
        n = self.wezel('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.wloz(n.inputs[0], a); self.wloz(n.inputs[1], b)
        return W(self, n.outputs['Value'], 'f')

    def len(self, a):
        n = self.wezel('ShaderNodeVectorMath', operation='LENGTH'); self.wloz(n.inputs[0], a)
        return W(self, n.outputs['Value'], 'f')

    def norm(self, a): return self.jeden('NORMALIZE', a)

    def hash(self, x, y=0.0, z=0.0):
        n = self.wezel('ShaderNodeTexWhiteNoise', noise_dimensions='3D')
        self.wloz(n.inputs['Vector'], x if _rodzaj(x) == 'v' else self.vec(x, y, z))
        return W(self, n.outputs['Value'], 'f')

    def szum(self, p, skala, detal=3.0, szorst=0.55):
        n = self.wezel('ShaderNodeTexNoise', noise_dimensions='3D')
        self.wloz(n.inputs['Vector'], p); self.wloz(n.inputs['Scale'], skala)
        n.inputs['Detail'].default_value = detal; n.inputs['Roughness'].default_value = szorst
        return W(self, n.outputs[0], 'f')

    def pas(self, x, okres, szer):
        """Pas o szerokości `szer` powtarzany co `okres`, na osi zero (gra: `pasekTN`)."""
        d = self.abs(self.fract(x / okres + 0.5) - 0.5) * okres
        return self.dwa('LESS_THAN', d, szer * 0.5)

    # ── wejścia ──
    def atrybut(self, nazwa, rodzaj='v', egzemplarz=False, alfa=False):
        n = self.wezel('ShaderNodeAttribute', attribute_name=nazwa, attribute_type='INSTANCER' if egzemplarz else 'GEOMETRY')
        if alfa: return W(self, n.outputs['Alpha'], 'f')
        return W(self, n.outputs['Fac'] if rodzaj == 'f' else n.outputs['Vector'], rodzaj)

    def barwa(self, nazwa):
        n = self.wezel('ShaderNodeAttribute', attribute_name=nazwa)
        return W(self, n.outputs['Color'], 'v'), W(self, n.outputs['Alpha'], 'f')

    def _tc(self, co):
        n = self.wezel('ShaderNodeTexCoord'); return W(self, n.outputs[co], 'v')
    def obiekt(self): return self._tc('Object')
    def normalna_lok(self): return self._tc('Normal')
    def swiat(self): return W(self, self.wezel('ShaderNodeNewGeometry').outputs['Position'], 'v')
    def normalna(self): return W(self, self.wezel('ShaderNodeNewGeometry').outputs['Normal'], 'v')
    def ku_oku(self): return W(self, self.wezel('ShaderNodeNewGeometry').outputs['Incoming'], 'v')

    def tekstura(self, obraz, uv, probka='Linear', zawijanie='REPEAT'):
        n = self.wezel('ShaderNodeTexImage', image=obraz, interpolation=probka, extension=zawijanie)
        self.wloz(n.inputs[0], uv)
        return W(self, n.outputs['Color'], 'v'), W(self, n.outputs['Alpha'], 'f')
