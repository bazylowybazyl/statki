# atrapa mathutils: tyle Vector i Matrix, ile biorą przepisy modeli
import math
class Vector:
    __slots__ = ('x', 'y', 'z')
    def __init__(s, p=(0, 0, 0)): q = list(p) + [0.0] * (3 - len(list(p))); s.x, s.y, s.z = float(q[0]), float(q[1]), float(q[2])
    def __iter__(s): return iter((s.x, s.y, s.z))
    def __getitem__(s, i): return (s.x, s.y, s.z)[i]
    def __len__(s): return 3
    def __add__(s, o): return Vector((s.x + o[0], s.y + o[1], s.z + o[2]))
    def __sub__(s, o): return Vector((s.x - o[0], s.y - o[1], s.z - o[2]))
    def __mul__(s, k): return Vector((s.x * k, s.y * k, s.z * k))
    __rmul__ = __mul__
    def __truediv__(s, k): return s * (1.0 / k)
    def __neg__(s): return s * -1.0
    def dot(s, o): return s.x * o[0] + s.y * o[1] + s.z * o[2]
    def cross(s, o): return Vector((s.y * o[2] - s.z * o[1], s.z * o[0] - s.x * o[2], s.x * o[1] - s.y * o[0]))
    @property
    def length(s): return math.sqrt(s.dot(s))
    def normalized(s): l = s.length; return s / l if l > 1e-12 else Vector(s)
    def normalize(s): v = s.normalized(); s.x, s.y, s.z = v.x, v.y, v.z
    def copy(s): return Vector(s)
    def lerp(s, o, t): return s * (1 - t) + Vector(o) * t
class Matrix:
    __slots__ = ('m',)
    def __init__(s, m): s.m = [list(map(float, r)) for r in m]
    @staticmethod
    def Identity(n): return Matrix([[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)])
    @staticmethod
    def Translation(p): M = Matrix.Identity(4); [M.m[i].__setitem__(3, float(p[i])) for i in range(3)]; return M
    @staticmethod
    def Rotation(k, n, os='Z'):
        c, s = math.cos(k), math.sin(k); M = Matrix.Identity(4); i, j = {'Z': (0, 1), 'X': (1, 2), 'Y': (2, 0)}[os]; M.m[i][i] = M.m[j][j] = c; M.m[i][j] = -s; M.m[j][i] = s; return M
    @staticmethod
    def Scale(k, n, os=None): return Matrix([[k if i == j and i < 3 else float(i == j) for j in range(4)] for i in range(4)])
    def __matmul__(s, o):
        if isinstance(o, Matrix): return Matrix([[sum(s.m[i][k] * o.m[k][j] for k in range(4)) for j in range(4)] for i in range(4)])
        x, y, z = o; m = s.m; return Vector((m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3], m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3], m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3]))
    def to_3x3(s): M = Matrix(s.m); [M.m[i].__setitem__(3, 0.0) for i in range(3)]; return M
    def copy(s): return Matrix(s.m)
