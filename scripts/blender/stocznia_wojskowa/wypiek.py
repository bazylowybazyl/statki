# WYPIEK ŚWIATŁA W WIERZCHOŁKACH: lampy projektu i świecące taśmy (z odbiciem), światło planety i odbite Słońce. Słońce wprost liczy gra, z cieniem z mapy, którą robi `scripts/stocznia-w-gry/model.mjs`.
# Jednostka: promienistość białej, matowej powierzchni, więc gra mnoży ją wprost przez barwę tworzywa.
import json
import numpy as np
import bpy
from mathutils import Matrix, Vector
from warsztat import Blokada

def sciagnij(P, N, M, S):
    """Trójkąty → wierzchołki bez powtórzeń (miejsce, normalna, tworzywo, strefa) i indeks. Normalna w kroku, z jakim zapisze ją plik gry."""
    p, n, m, s = P.reshape(-1, 3).astype(float), np.round(N.reshape(-1, 3) * 500).astype(np.int32), np.repeat(M, 3), np.repeat(S, 3); k = np.column_stack([np.round(p * 100).astype(np.int64), n, m, s]); _, od, nr = np.unique(k, axis=0, return_index=True, return_inverse=True); return p[od], N.reshape(-1, 3)[od].astype(float), m[od], s[od], nr.reshape(-1, 3)


def material(sila):
    m = bpy.data.materials.new('wypiek'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); wy = t.nodes.new('ShaderNodeOutputMaterial'); d = t.nodes.new('ShaderNodeBsdfDiffuse'); e = t.nodes.new('ShaderNodeEmission'); s = t.nodes.new('ShaderNodeAddShader'); a, b = (t.nodes.new('ShaderNodeAttribute') for _ in range(2)); a.attribute_name, b.attribute_name = 'barwa', 'em'; e.inputs['Strength'].default_value = sila
    L = t.links.new; L(a.outputs['Color'], d.inputs['Color']); L(b.outputs['Color'], e.inputs['Color']); L(d.outputs[0], s.inputs[0]); L(e.outputs[0], s.inputs[1]); L(s.outputs[0], wy.inputs['Surface']); return m, e


def cycles(probki):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = probki; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 3, 3, 0; c.sample_clamp_indirect = 2.0; c.sample_clamp_direct = 12.0; c.use_light_tree = True; c.caustics_reflective = c.caustics_refractive = False


def lampy(L):
    kol = []
    for q in L:
        l = bpy.data.lights.new('l', q['rodzaj']); l.energy, l.color = q['moc'], q['barwa']
        if q['rodzaj'] == 'AREA': l.shape = 'RECTANGLE'; l.size, l.size_y, l.spread = q['a'], q['b'], q['kat']
        else: l.shadow_soft_size = q['r']
        o = bpy.data.objects.new('l', l); o.matrix_world = Matrix(q['M']); bpy.context.scene.collection.objects.link(o); kol.append(o)
    return kol


def swiat_planety(wl):
    """Planeta wypełnia niebo od strony kanału: tarcza o promieniu kątowym 71,4°. Ściana zwrócona ku niej wprost dostaje 1."""
    w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); bg = t.nodes.new('ShaderNodeBackground'); wy = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(bg.outputs[0], wy.inputs[0]); bg.inputs['Color'].default_value = (0, 0, 0, 1)
    if not wl: return
    tc = t.nodes.new('ShaderNodeTexCoord'); r = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Generated'], r.inputs[0]); mr = t.nodes.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'; mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value, mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = -.36, -.28, 1.0 / .898, 0; t.links.new(r.outputs['Y'], mr.inputs['Value']); t.links.new(mr.outputs[0], bg.inputs['Color'])


def sondy(P, N, posrednie=False, typ='DIFFUSE'):
    """Światło w dowolnych punktach powierzchni: maleńkie trójkąty z wierzchołkiem w punkcie, 4 cm nad ścianą."""
    n = len(P); u = np.cross(N, np.where(np.abs(N[:, 2:]) < .9, [[0, 0, 1.0]], [[1.0, 0, 0]])); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(N, u); Q = P + N * .04; T_ = np.stack([Q, Q + u * .02, Q + v * .02], 1) / 1000
    me = bpy.data.meshes.new('sondy'); me.vertices.add(3 * n); me.vertices.foreach_set('co', T_.astype('f4').ravel()); me.loops.add(3 * n); me.loops.foreach_set('vertex_index', np.arange(3 * n, dtype='i4')); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, 3 * n, 3, 'i4')); me.materials.append(bpy.data.materials['wypiek']); me.update(calc_edges=False); b = me.attributes.new('barwa', 'FLOAT_COLOR', 'POINT'); b.data.foreach_set('color', np.full(12 * n, .8, 'f4')); a = me.attributes.new('wynik', 'FLOAT_COLOR', 'POINT'); me.attributes.active_color = a
    o = bpy.data.objects.new('sondy', me); o.visible_diffuse = o.visible_shadow = o.visible_glossy = False; bpy.context.scene.collection.objects.link(o); [q.select_set(False) for q in bpy.context.selected_objects]; o.select_set(True); bpy.context.view_layer.objects.active = o
    if typ == 'AO': bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    else: bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if posrednie else {'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    w = np.empty(12 * n, 'f4'); a.data.foreach_get('color', w); w = w.reshape(n, 3, 4)[:, 0, :3].copy(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return w


#: najdłuższy bok trójkąta [m] na poziomach, a w gnieździe gracza osobno: światło i widoczność liczą się w punktach, a dno basenu miało po zlaniu ścianek boki po 4 km (i dziury)
NAJDLUZSZY, NAJDLUZSZY_N1 = {0: 1000.0, 1: 1700.0, 2: 2200.0}, 70.0


def rozbij(P, N, M, S, k, swieci, log):
    """Boki dłuższe niż granica dzielą się w połowie. Rozstrzyga sama długość boku, więc sąsiedzi dzielą się w tym samym miejscu."""
    for _ in range(12):
        kres = np.where((S == 0) & (k == 0), NAJDLUZSZY_N1, NAJDLUZSZY[k]) * np.where(swieci[M], 4, 1); d = np.linalg.norm(P - np.roll(P, -1, 1), axis=2) > kres[:, None]; ile = d.sum(1)
        if not ile.any(): break
        r = np.where(ile == 1, d.argmax(1), np.where(ile == 2, (np.argmin(d, 1) + 1) % 3, 0)); ix = (r[:, None] + np.arange(3)) % 3; w = np.arange(len(P))[:, None]; p, n = P[w, ix], N[w, ix]      # bok 0 dzielony zawsze, przy dwóch dzielone są 0 i 1
        ps, ns = (p + np.roll(p, -1, 1)) / 2, n + np.roll(n, -1, 1); ns /= np.maximum(np.linalg.norm(ns, axis=2, keepdims=True), 1e-9); A = {0: [(0, 1, 2)], 1: [(0, 3, 2), (3, 1, 2)], 2: [(3, 1, 4), (0, 3, 4), (0, 4, 2)], 3: [(0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)]}; PP, NN = np.concatenate([p, ps], 1), np.concatenate([n, ns], 1); wy = [[], [], [], []]
        for q, T in A.items():
            z = ile == q
            for t in T: wy[0].append(PP[z][:, t]); wy[1].append(NN[z][:, t]); wy[2].append(M[z]); wy[3].append(S[z])
        P, N, M, S = (np.concatenate(q) for q in wy)
    log('po podziale długich boków', len(P)); return P, N, M, S


def pokrywa():
    """Kadłub ringu pod stocznią, którego projekt nie rysuje: pokład wokół basenu, jego dno i ściany po tamtej stronie, zawsze ZA ścianami modelu (mur nabrzeża stoi na b 4,455). Bez niego spód każdej posadzki byłby „widoczny” z pustki pod nią."""
    x0, x1, b0, b1 = -7.64, 6.32, 4.43, 10.62; X, Y, g, d = (-16, 12), (1.60, 12.6), -.862, -1.512; V, F = [], []
    def p(*q): F.append(tuple(range(len(V), len(V) + 4))); V.extend(q)
    for a, c, e, f in ((X[0], x0, *Y), (x1, X[1], *Y), (x0, x1, Y[0], b0), (x0, x1, b1, Y[1])): p((a, e, g), (c, e, g), (c, f, g), (a, f, g))
    p((x0, b0, d), (x1, b0, d), (x1, b1, d), (x0, b1, d)); p((x0, b0, d), (x0, b1, d), (x0, b1, g), (x0, b0, g)); p((x1, b0, d), (x1, b1, d), (x1, b1, g), (x1, b0, g)); p((x0, b0, d), (x1, b0, d), (x1, b0, g), (x0, b0, g)); p((x0, b1, d), (x1, b1, d), (x1, b1, g), (x0, b1, g))
    me = bpy.data.meshes.new('pokrywa'); me.from_pydata(V, [], F); o = bpy.data.objects.new('pokrywa', me); bpy.context.scene.collection.objects.link(o); return o


def schowane(P, N, M, S, podloga, log):
    """Zostają trójkąty widoczne z zewnątrz: siedem punktów na każdym, z obu stron. Kto ma jasny tylko tył, był odwrócony i się odwraca. Kto ma jasne obie strony, jest cienką płytą i dostaje drugi trójkąt. Pokład i dno basenu zostają zawsze, wierzchem do góry: siedem punktów mogło trafić pod sprzęt, a obok nich zostawała dziura."""
    W = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]]) * .94 + .02; p = np.einsum('kj,njl->nkl', W, P).reshape(-1, 3); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-12); f7 = np.repeat(f, 7, 0); swiatlo = bpy.context.scene.world.light_settings
    swiatlo.distance = .30; przod = sondy(p, f7, typ='AO')[:, 0].reshape(-1, 7).max(1); swiatlo.distance = 2.5; pk = pokrywa(); a, b = (sondy(p, q, typ='AO')[:, 0].reshape(-1, 7).max(1) for q in (f7, -f7)); bpy.data.objects.remove(pk)
    tyl = (b > .06) & (b > .25 * a); front = (przod > .012) & ((a > .02) | ~tyl); wp = podloga[M] & (np.abs(f[:, 2]) > .9) & (P[:, :, 2].max(1) < -800) & (np.linalg.norm(P - np.roll(P, -1, 1), axis=2).max(1) > 60); front = np.where(wp, f[:, 2] > 0, front); tyl = np.where(wp, f[:, 2] < 0, tyl) & (~front | ((b > .16) & (b > .5 * a))); log('trójkątów', len(M), 'schowanych', int((~front & ~tyl).sum()), 'odwróconych', int((tyl & ~front).sum()), 'cienkich płyt', int((tyl & front).sum())); odwr = lambda A, s=1: A[tyl][:, ::-1] * s
    zgodne = np.where(np.einsum('nkl,nl->nk', N, f)[..., None] < 0, -1.0, 1.0); N = N * zgodne      # wygładzona normalna trzyma stronę ściany
    return np.concatenate([P[front], odwr(P)]), np.concatenate([N[front], odwr(N, -1)]), np.concatenate([M[front], M[tyl]]), np.concatenate([S[front], S[tyl]])


#: najkrótszy bok, który wolno jeszcze podzielić [m] i ile różnicy jasności (po krzywej oka) dzieli: w gnieździe gracza drobniej
PODZIAL = {0: (46.0, .075), 1: (200.0, .12), 2: (800.0, .20)}; PODZIAL_N1 = (7.0, .060); NAJWIECEJ = {0: 688000, 1: 150000, 2: 30000}
ton = lambda L: L / (L + .22)


def dziel(P, N, M, S, I, L, k, swieci, log):
    """Boki, na których światło nie zmienia się równo, dostają wierzchołek w środku. O podziale decyduje miejsce boku, więc sąsiednie trójkąty nie rozchodzą się także na ostrej krawędzi."""
    gladkie = set()
    for krok in range(7):
        E = np.sort(np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1); E = np.unique(E, axis=0); dl = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); prog, czulosc = (np.where(S[E[:, 0]] == 0, PODZIAL_N1[i] if k == 0 else PODZIAL[k][i], PODZIAL[k][i]) for i in (0, 1)); w = (dl > 1.5 * prog) & ~swieci[M[E[:, 0]]]; E, cz = E[w], czulosc[w]
        klucz = E[:, 0].astype(np.int64) << 32 | E[:, 1]; nowe = ~np.isin(klucz, np.fromiter(gladkie, np.int64, len(gladkie))); E, cz, klucz = E[nowe], cz[nowe], klucz[nowe]
        if not len(E): break
        a, b = E.T; p = (P[a] + P[b]) / 2; n = N[a] + N[b]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); l = sondy(p, n); blad = np.abs(ton(l) - ton((L[a] + L[b]) / 2)).max(1) / cz; zle = blad > 1; ile = max(0, NAJWIECEJ[k] - len(I)) // 2; zle[np.argsort(-blad * zle * np.linalg.norm(P[a] - P[b], axis=1))[ile:]] = False; gladkie.update(klucz[~zle].tolist())
        _, poz = np.unique(np.round(P * 100).astype(np.int64), axis=0, return_inverse=True); poz = poz.ravel(); para = lambda A: np.sort(poz[A], 1); dziel_ = np.unique(para(E[zle]), axis=0)
        if not len(dziel_): break
        # wszystkie boki w tych samych miejscach
        W = np.sort(np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1); W = np.unique(W, axis=0); q = para(W); m = len(P); jest = np.isin(q[:, 0].astype(np.int64) << 32 | q[:, 1], dziel_[:, 0].astype(np.int64) << 32 | dziel_[:, 1]); W = W[jest]; a, b = W.T; p = (P[a] + P[b]) / 2; n = N[a] + N[b]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); L = np.vstack([L, sondy(p, n)]); P, N, M, S = np.vstack([P, p]), np.vstack([N, n]), np.concatenate([M, M[a]]), np.concatenate([S, S[a]])
        kl = a.astype(np.int64) << 32 | b; por = np.argsort(kl); kl = kl[por]; nr = m + por
        def srodek(i, j):
            x = np.minimum(i, j).astype(np.int64) << 32 | np.maximum(i, j); g = np.clip(np.searchsorted(kl, x), 0, len(kl) - 1); return np.where(kl[g] == x, nr[g], -1)
        A = np.stack([srodek(I[:, 0], I[:, 1]), srodek(I[:, 1], I[:, 2]), srodek(I[:, 2], I[:, 0])], 1); ile = (A >= 0).sum(1); wy = [I[ile == 0]]
        for r in range(3):
            i, j, h = I[:, r], I[:, (r + 1) % 3], I[:, (r + 2) % 3]; x, y, z = A[:, r], A[:, (r + 1) % 3], A[:, (r + 2) % 3]
            w = (ile == 1) & (x >= 0); wy += [np.stack([i[w], x[w], h[w]], 1), np.stack([x[w], j[w], h[w]], 1)]
            w = (ile == 2) & (x < 0); wy += [np.stack([z[w], y[w], h[w]], 1), np.stack([i[w], j[w], y[w]], 1), np.stack([i[w], y[w], z[w]], 1)]
        w = ile == 3; x, y, z = A[w].T; i, j, h = I[w].T; wy += [np.stack(q, 1) for q in ((i, x, z), (x, j, y), (z, y, h), (x, y, z))]; I = np.concatenate(wy); log('podział', krok, 'sprawdzonych boków', len(E), 'podzielonych', len(W), 'trójkątów', len(I))
    return P, N, M, S, I, L


def bez_iskier(L, P, I, log):
    """Punkt tuż przy żarówce dostaje światło, którego sąsiedzi nie mają, i zapala cały trójkąt. Jasność punktu nie wychodzi ponad 2,5 średniej sąsiadów, chyba że siatka jest tu drobna i niesie prawdziwą plamę."""
    a, b = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]).T; a, b = np.concatenate([a, b]), np.concatenate([b, a]); j = L.max(1); ile = np.maximum(np.bincount(a, minlength=len(P)), 1); sr = np.bincount(a, j[b], len(P)) / ile; dl = np.bincount(a, np.linalg.norm(P[a] - P[b], axis=1), len(P)) / ile
    kres = np.where(dl > 6, 2.5 * sr + .12, np.inf); w = j > kres; log('iskier przy lampach', int(w.sum())); return L * np.where(w, kres / np.maximum(j, 1e-9), 1)[:, None]


def wypiek(cel, arg, log):
    Q = json.loads((cel / 'opis.json').read_text(encoding='utf-8')); Z = np.load(cel / 'siatki.npz'); pal = Q['paleta']; barwy = np.array([p['barwa'] for p in pal]); em = np.array([p['em'] or (0, 0, 0) for p in pal]); swieci = em.max(1) > 0; em[swieci & (em.max(1) < 3.6)] *= .25; barwy[swieci] = np.minimum(barwy[swieci], .05); cycles(int(arg.get('probki', 192))); sc = bpy.context.scene; wy = {}
    # taśmy i linie prowadzące (wyżej × 0,25): światło stoi w wierzchołkach, więc pełna moc zostawiała przy nich plamy
    mat, wez = material(1.0); L = lampy(Q['lampy']); sl = bpy.data.lights.new('S', 'SUN'); sl.energy = np.pi; sl.angle = .0093; so = bpy.data.objects.new('S', sl); so.rotation_mode = 'QUATERNION'; kier = Vector(Q['slonce']); so.rotation_quaternion = kier.to_track_quat('Z', 'Y'); sc.collection.objects.link(so); swiat_planety(False)
    probek = int(arg.get('probki', 256))
    for k in (0, 1, 2):
        def bryla(P, N, M):
            n = len(P); me = bpy.data.meshes.new('w'); me.vertices.add(3 * n); me.vertices.foreach_set('co', (P / 1000).astype('f4').ravel()); me.loops.add(3 * n); me.loops.foreach_set('vertex_index', np.arange(3 * n, dtype='i4')); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, 3 * n, 3, 'i4')); me.materials.append(mat); me.update(calc_edges=False)
            for nz, w in (('barwa', barwy[M]), ('em', em[M])): a = me.attributes.new(nz, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.repeat(np.column_stack([w, np.ones(n)]), 3, 0).astype('f4').ravel())
            o = bpy.data.objects.new('w', me); sc.collection.objects.link(o); return o
        P, N, M, S = (Z[f'{q}{k}'] for q in 'PNMS'); P, N, M, S = rozbij(P.astype(float), N.astype(float), M, S, k, swieci, log); o = bryla(P, N, M)
        with Blokada(log=log):
            so.hide_render = True; [setattr(q, 'hide_render', True) for q in L]; sc.cycles.samples = 48; P, N, M, S = schowane(P, N, M, S, np.array([p['rodzaj'] == 3 for p in pal]), log); sc.cycles.samples = probek; bpy.data.objects.remove(o); o = bryla(P, N, M); P, N, M, S, I = sciagnij(P, N, M, S)
            wez.inputs['Strength'].default_value = 1.0; [setattr(q, 'hide_render', False) for q in L]; l = sondy(P, N); log('poziom', k, 'wierzchołków', len(P), 'trójkątów', len(I), 'lampy', l.mean(0), np.percentile(l.max(1), [50, 90, 99, 100])); P, N, M, S, I, l = dziel(P, N, M, S, I, l, k, swieci, log); l = bez_iskier(l, P, I, log)
            [setattr(q, 'hide_render', True) for q in L]; wez.inputs['Strength'].default_value = 0.0; swiat_planety(True); e = sondy(P, N)[:, 0]; swiat_planety(False); log('planeta', np.percentile(e, [10, 50, 90, 100])); so.hide_render = False; s = bez_iskier(sondy(P, N, True), P, I, log); so.hide_render = True; log('odbite Słońce', np.percentile(s.max(1), [50, 90, 99, 100]))
        for n, w in (('P', P.astype('f4')), ('N', N.astype('f4')), ('M', M), ('S', S), ('I', I.astype('u4')), ('L', l), ('E', e), ('O', s)): wy[f'{n}{k}'] = w
        bpy.data.objects.remove(o); log('poziom', k, 'gotowy: wierzchołków', len(P), 'trójkątów', len(I))
    np.savez(cel / 'wypiek.npz', **wy); (cel / 'wypiek.json').write_text(json.dumps(Q, ensure_ascii=False), encoding='utf-8'); log('zapisano')
