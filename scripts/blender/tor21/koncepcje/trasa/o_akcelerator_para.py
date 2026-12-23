# PARA W PRÓŻNI: krótkie stożki przy zaworach. Bez powietrza para nie kłębi się ani nie unosi: rozlatuje się od razu i gaśnie po stu, dwustu metrach.
# Siatka: rozwarty stożek z atrybutem „Color” = (droga 0…1, moc, los, kod 0). W grze to ten sam stożek na materiale addytywnym, bez dymu z cząstek.
# W pędzie (ped=1) 250 m drogi na migawkę zlewa stożek w szarą plamę, więc buduje się od razu jego smuga: przekrój wydłużony wzdłuż toru o drogę
# z migawki, a szum tylko w poprzek. Zostają równoległe włókna, które przy zaworze są gęste, a wyżej rzedną. W grze: to samo rozciągnięcie w shaderze.
import math
import numpy as np
import bpy
import baza
import materialy as M


def _material():
    ped = baza.S.ped; m, g = M.material('TN Para w próżni' + (' · smuga' if ped else ''))
    if g is None: return m
    a, koniec = g.barwa('Color'); t, moc, los = a.x, a.y, a.z; p = g.obiekt()
    nv = g.clamp(g.abs(g.dot(g.normalna(), g.ku_oku())))
    if ped:                                                                  # `koniec`: 0 w połowie smugi, 1 na jej czubkach
        wlokna = g.szum(g.vec(los * 37.0 + p.x * .0012, p.y * .030, p.z * .085), 1.0, 2.0)
        gest = moc * 1.2 * g.pow(g.clamp(1 - t), 1.5) * g.smooth(0.0, .03, t) * g.smooth(0.0, .60, 1 - koniec - (1 - wlokna) * .60) * (g.smooth(.46, .66, wlokna) * .95 + .05)      # gęste włókno sięga dalej, więc końce są postrzępione
        return _swiatlo(m, g, g.mix((.80, .84, .88), (.50, .56, .64), t), gest)
    klab = g.szum(g.vec(p.x * .021 + los * 37.0, p.y * .021, p.z * .010), 1.0, 3.0)
    smugi = g.smooth(.30, .72, klab) * 1.25 + .10
    gest = moc * g.pow(nv, 2.6) * g.pow(g.clamp(1 - t), 1.6) * g.smooth(0.0, .04, t) * g.mix(1.0, smugi, g.smooth(.02, .30, t))
    return _swiatlo(m, g, g.mix((.62, .66, .70), (.42, .47, .54), t), gest)


def _swiatlo(m, g, barwa, gest):
    T = m.node_tree; e = T.nodes.new('ShaderNodeEmission'); g.wloz(e.inputs[0], barwa); e.inputs[1].default_value = .85
    pz = T.nodes.new('ShaderNodeBsdfTransparent'); mx = T.nodes.new('ShaderNodeMixShader'); g.wloz(mx.inputs[0], g.clamp(gest, 0.0, .85))
    T.links.new(pz.outputs[0], mx.inputs[1]); T.links.new(e.outputs[0], mx.inputs[2]); T.links.new(mx.outputs[0], T.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return m


def stozki(nazwa, lista):
    """`lista` = [(x, y, z, (kierunek), długość, promień na końcu, moc), …] → jedna część."""
    v, f, c = [], [], []; n, k = 16, 5; los = np.random.default_rng(4); droga = 125.0 if baza.S.ped else 0.0
    strugi = [(x, y, z, np.array(k_) / np.linalg.norm(k_) + np.array(d), dl * f, r1 * q, moc * e) for x, y, z, k_, dl, r1, moc in lista for d, f, q, e in (((0, 0, 0), 1.0, 1.0, .75), ((.22, -.16, 0), .78, .55, .8), ((-.20, .12, 0), .62, .50, .8))]
    for x, y, z, kier, dl, r1, moc in strugi:
        o = np.array(kier, float); o /= np.linalg.norm(o); u = np.cross(o, (0, 0, 1.0) if abs(o[2]) < .9 else (0, 1.0, 0)); u /= np.linalg.norm(u); s = np.cross(o, u); q = los.random(); b0 = len(v)
        for i in range(k + 1):
            t = i / k; r = 5 + (r1 - 5) * t ** .8
            for j in range(n): a = 2 * math.pi * j / n; v.append(np.array((x, y, z)) + o * dl * t + (u * math.cos(a) + s * math.sin(a)) * r); kr = v[-1][0] - x - o[0] * dl * t; v[-1][0] += kr / r * droga; c.append((t, moc, q, (kr / r) ** 2 if droga else 0.0))
        for i in range(k):
            for j in range(n): a, b_ = b0 + i * n + j, b0 + i * n + (j + 1) % n; f += [(a, b_, b_ + n), (a, b_ + n, a + n)]
    me = baza.siatka(nazwa, np.array(v), np.array(f).ravel(), [('Color', 'FLOAT_COLOR', np.array(c))], _material(), plaskie=False); me.shade_smooth()
    ob = bpy.data.objects.new(nazwa, me); ob['rodzaj'] = 'przeslo'; ob['przenikalne'] = 'para przy zaworach zakładów, sama przezroczystość'
    return ob
