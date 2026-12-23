# Miara barw widzianych z zewnątrz: udział żółci wśród żółci i grafitu, osobno sam kadłub i całość z ramionami (PASY po połowie).
# blender --background --factory-startup -P scripts/blender/zniwiarz/barwy.py -- [siatka …] ; kierunki: 8 azymutów × wysokości 12° i 40°.
import math
import os
import sys

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '.tmp', 'blender', 'zniwiarz', 'siatki'))
kto = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
kto = kto or ['glowica', 'huta', 'rampa']
for n in kto:
    for lod in range(3):
        p = os.path.join(D, f'{n}_{lod}.npz')
        if not os.path.exists(p):
            continue
        s = np.load(p)
        P, T, r, c = s['poz'].astype(float), s['idx'], s['rodzaj'], s['czesc']
        dr = BVHTree.FromPolygons(P.tolist(), T.tolist(), all_triangles=True)
        a, b = P.min(0), P.max(0)
        a[2] = max(a[2], 0)
        sr, R = (a+b)/2, np.linalg.norm(b-a)/2
        out = {}
        for el in (12, 40):
            for az in range(0, 360, 45):
                e, f = math.radians(el), math.radians(az+.01)
                k = np.array((math.cos(e)*math.cos(f), math.cos(e)*math.sin(f), math.sin(e)))
                u = np.array((-math.sin(f), math.cos(f), 0.))
                v = np.cross(k, u)
                z = g = zr = gr = 0.
                N = 90
                for i in range(N):
                    for j in range(N):
                        o = sr+k*R*1.5+u*R*(2*(i+.5)/N-1)+v*R*(2*(j+.5)/N-1)
                        h = dr.ray_cast(Vector(o), Vector(-k))
                        if h[2] is None or h[0][2] < 0:
                            continue
                        w = T[h[2]][0]
                        m = r[w]
                        dz, dg = (m == 1)+.5*(m == 4), (m == 0)+.5*(m == 4)
                        zr, gr = zr+dz, gr+dg
                        if not c[w]:
                            z, g = z+dz, g+dg
                out[el, az] = 100*z/max(1, z+g), 100*zr/max(1, zr+gr)
        w = np.mean(list(out.values()), 0)
        print(f'{n} LOD{lod}: żółci na kadłubie {w[0]:.0f}%, z ramionami {w[1]:.0f}%;', ' '.join(f'{el}°/{az}: {q[0]:.0f}/{q[1]:.0f}' for (el, az), q in out.items()), flush=True)
