// Obraz gondoli (`src/3d/okretySzkielet/gondola/`): shadery budują się bez karty, bryła mieści się w miejscu dawnego silnika,
// a każda ruchoma część istnieje w niej od początku.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { CZESC, MAT } from '../src/3d/okretySzkielet/gondola/kreator.js';
import { G, IGLICA, SCIANA, brylaGondoli } from '../src/3d/okretySzkielet/gondola/bryly.js';
import { CZESCI, materialGondoli, uniformyGondoli } from '../src/3d/okretySzkielet/gondola/material.js';
import { gazKomory, gazStrugi, gazWsteczny } from '../src/3d/okretySzkielet/gondola/gaz.js';

const d = brylaGondoli({ ao: false });
function wgsl(siatka) {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null }, r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  const b = r.backend.createNodeBuilder(siatka, r);
  b.material = b.context.material = siatka.material; b.camera = new THREE.PerspectiveCamera(); b.scene = new THREE.Scene();
  const ln = r.lighting.getNode(b.scene); ln.setLights([]); b.lightsNode = ln;
  b.build();
  return b;
}

test('bryła: poprawne liczby, wymiary dawnego silnika, wszystkie części ruchome', () => {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], czesci = new Set(), maty = new Set();
  for (let i = 0; i < d.position.length; i++) { assert.ok(Number.isFinite(d.position[i]) && Number.isFinite(d.normal[i])); mn[i % 3] = Math.min(mn[i % 3], d.position[i]); mx[i % 3] = Math.max(mx[i % 3], d.position[i]); }
  for (let i = 0; i < d.wierzcholkow; i++) { czesci.add(d.aCz[i * 4]); maty.add(d.aStan[i * 4] % 32); assert.ok(d.aStan[i * 4 + 2] >= 0 && d.aStan[i * 4 + 2] <= 1); }
  assert.ok(mx[0] < 196 && mx[1] < 63 && mx[2] < 63 && mn[1] > -63, 'gondola wystaje poza miejsce silnika');
  assert.equal(czesci.size, Object.keys(CZESC).length);
  assert.ok(Object.keys(CZESC).length <= CZESCI);
  assert.equal(maty.size, Object.keys(MAT).length);
});

test('przesłony: złożone mieszczą się w płaszczu, zamknięte sięgają do iglicy', () => {
  const D = G.drzwi, konus = D.r - Math.sin(D.kat) * D.dl, xk = D.x + G.skok + Math.cos(D.kat) * D.dl;
  assert.ok(konus > 3 && konus < 8, `otwór w środku ${konus}`);
  assert.ok(D.x + G.skok > G.lopatkiDo, 'zamknięty kanał leży za łopatkami');
  const xi = xk - G.iglicaSkok, i = IGLICA.findIndex((p) => p[0] > xi);
  assert.ok(i > 0 && IGLICA[i - 1][1] < konus + 4, 'iglica dosuwa się do otworu, nie w przesłony');
  assert.ok(SCIANA.at(-1)[1] < D.r);
});

test('shadery gondoli i gazu budują się, bez NaN i z limitem buforów wierzchołków', () => {
  const U = uniformyGondoli(), g = new THREE.BufferGeometry();
  for (const [n, a, k] of [['position', d.position, 3], ['normal', d.normal, 3], ['uv', d.uv, 2], ['aCz', d.aCz, 4], ['aStan', d.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  assert.ok(Object.keys(g.attributes).length <= 8);
  const b = wgsl(new THREE.Mesh(g, materialGondoli(U, null)));
  assert.match(b.vertexShader, /gondolaRuch/); assert.match(b.fragmentShader, /gondolaZar/);
  for (const s of [gazKomory(U), gazStrugi(U), gazWsteczny(U)]) {
    const q = wgsl(s);
    assert.match(q.fragmentShader, /frag_depth/, s.name);
    assert.doesNotMatch(q.vertexShader + q.fragmentShader, /\b(NaN|Infinity|undefined)\b/, s.name);
  }
  assert.doesNotMatch(b.vertexShader + b.fragmentShader, /\b(NaN|Infinity|undefined)\b/);
});

test('na atrapie karty: gondole rysują się z cieniem i gazem, stoją w pozie płyty i znikają razem z nią', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), { Gondole3D } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
  const { krokGondoli, utworzGondole } = await import('../src/okrety-szkielet/gondola/mechanizm.js'), { POZA_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
  const A = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  r.shadowMap.enabled = true;
  await r.init();
  const rysuj = r.backend.draw, nazwy = [];
  r.backend.draw = function (ro, info) { nazwy.push(ro.object.name); return rysuj.call(this, ro, info); };
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(50, 1.6, 1, 5000), slonce = new THREE.DirectionalLight(), grupa = new THREE.Group();
  slonce.castShadow = true; slonce.position.set(100, 200, 500); kamera.position.set(0, 0, 900); scena.add(slonce, grupa);
  const g = new Gondole3D({ grupa, envMap: null, envMapNowy: null, obrotOtoczenia: new THREE.Euler() }, [{ plyta: 0, s: 1, p: [100, -70, 0] }, { plyta: 1, s: 0.76, p: [100, 170, -10] }]);
  const poza = new Float32Array(2 * POZA_FLOAT); for (let i = 0; i < 2; i++) for (const k of [0, 5, 10]) poza[i * POZA_FLOAT + k] = 1;
  const okret = { stan: { poza, stan: new Uint8Array(2) } }, rama = { pos: [5, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, s = utworzGondole(), p = [0, 0, 0];
  s.gaz = 1;
  const klatka = (t) => { for (let i = 0; i < t * 60; i++) krokGondoli(s, 1 / 60); g.ustaw(s); g.poza(okret, rama); nazwy.length = 0; r._nodes.nodeFrame.update(); r.render(scena, kamera); return nazwy.slice(); };
  const ile = (N, w) => N.filter((n) => n.startsWith(w)).length;
  let N = klatka(6);
  assert.ok(ile(N, 'gondola 1') >= 2, 'bryła i jej cień'); assert.equal(ile(N, 'gondola: struga'), 2); assert.equal(ile(N, 'gondola: wsteczny'), 0);
  g.punkt(0, 193, p);
  assert.ok(Math.abs(p[0] - (105 - 193)) < 1e-6 && Math.abs(p[1] + 70) < 1e-6, 'dysza patrzy ku rufie');
  s.hamulec = true; N = klatka(4);
  assert.equal(ile(N, 'gondola: wsteczny'), 2);
  okret.stan.stan[1] = 1; N = klatka(0.1);
  assert.equal(ile(N, 'gondola 2'), 0, 'silnik na oderwanej płycie znika');
  assert.deepEqual(A.zle, []);
});

test('dawny silnik znika ze wszystkich tablic trójkątów obrazu, reszta kadłuba zostaje', async () => {
  const { bezCzesci, miejscaGondoli } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
  const obj = Float32Array.of(0, 0, 0, 1, 1, 1), pos = Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, -200, -62.4, -62.4, -7, 62.4, 62.4, -100, 0, 0), idx = Uint32Array.of(0, 1, 2, 3, 4, 5);
  const d = { glb: { partie: [{ obj, pos, idx, idxP0: idx.slice() }], trafienia: { zagiete: { pos, triStart: Int32Array.of(0, 3, 6), tri: idx.slice() } } } }, [m] = miejscaGondoli(d, [1]);
  assert.ok(Math.abs(m.s - 1) < 1e-6 && Math.abs(m.p[0] + 7) < 1e-4, 'dysza gondoli tam, gdzie kończył się dawny silnik');
  bezCzesci(d, [1]);
  for (const k of ['idx', 'idxP0']) assert.deepEqual([...d.glb.partie[0][k]], [0, 1, 2]);
  assert.deepEqual([...d.glb.trafienia.zagiete.tri], [0, 1, 2]); assert.deepEqual([...d.glb.trafienia.zagiete.triStart], [0, 3, 3]);
});

// ------------------------------------------------------------------------------------------ szeroki silnik Marsa
const { CZESC_M, KANAL, KLIN, S, brylaSzerokiego, silownikSzczeki } = await import('../src/3d/okretySzkielet/gondola/brylySzerokiego.js');
const { WARIANT_GONDOLI_MARSA, WARIANT_MARSA } = await import('../src/3d/okretySzkielet/gondola/material.js');
const { plazmaKanalu, wstegaGazu, zaslonyWsteczne } = await import('../src/3d/okretySzkielet/gondola/gazSzeroki.js');

test('szeroki silnik: poprawne liczby, mieści się między dyszami Olimpu, wszystkie części ruchome', () => {
  const m = brylaSzerokiego({ ao: false }), mx = [0, 0, 0], czesci = new Set();
  for (let i = 0; i < m.position.length; i++) { assert.ok(Number.isFinite(m.position[i]) && Number.isFinite(m.normal[i])); mx[i % 3] = Math.max(mx[i % 3], Math.abs(m.position[i])); }
  for (let i = 0; i < m.wierzcholkow; i++) czesci.add(m.aCz[i * 4]);
  assert.ok(mx[0] < 152 && mx[1] < 80 && mx[2] < 143.5, `${mx}`);
  assert.deepEqual([...czesci].sort(), Object.values(CZESC_M).sort());
  assert.ok(m.trojkatow < 120000);
});

test('szczęki: zamknięte zwierają się za wylotem, zęby wchodzą między zęby, siłownik się nie urywa', () => {
  const zwarcie = S.a0 - S.obrot * 180 / Math.PI;
  assert.ok(zwarcie > 0 && zwarcie < 3.4, `krawędź na ${zwarcie}° i zęby sięgają za środek`);
  assert.ok(S.r0 > Math.hypot(122 - S.piasta, 57), 'szczęka przechodzi obok ramy wylotu');
  const A = S.silownik, l0 = Math.hypot(S.piasta + A.r * Math.cos(A.a * Math.PI / 180) - A.ax, A.r * Math.sin(A.a * Math.PI / 180) - A.ay);
  assert.ok(Math.abs(silownikSzczeki(0).wysuw) < 1e-9);
  let p = 0;
  for (let i = 1; i <= 20; i++) { const q = silownikSzczeki(S.obrot * i / 20); assert.ok(q.wysuw > p && q.wysuw < l0 * 0.8, `tłok ${q.wysuw} z ${l0}`); p = q.wysuw; }
  // klin w każdej pozycji zostawia szczelinę na gaz
  for (let k = 0; k <= S.klinSkok; k++) for (const [x, h] of KLIN) { const xx = x + k, i = KANAL.findIndex((q) => q[0] > xx); if (i > 0) { const [a, b] = [KANAL[i - 1], KANAL[i]], mur = a[1] + (b[1] - a[1]) * (xx - a[0]) / (b[0] - a[0]); assert.ok(mur > h + 3, `klin zatyka kanał przy ${xx}`); } }
});

test('shadery Marsa budują się: szeroki silnik, jego gaz i gondola w barwach Marsa', DLUGI, () => {
  const U = uniformyGondoli(), g = new THREE.BufferGeometry(), m = brylaSzerokiego({ ao: false });
  for (const [n, a, k] of [['position', m.position, 3], ['normal', m.normal, 3], ['uv', m.uv, 2], ['aCz', m.aCz, 4], ['aStan', m.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  for (const s of [new THREE.Mesh(g, materialGondoli(U, null, WARIANT_MARSA)), new THREE.Mesh(g, materialGondoli(U, null, WARIANT_GONDOLI_MARSA)), plazmaKanalu(U), wstegaGazu(U), zaslonyWsteczne(U)]) {
    const q = wgsl(s);
    assert.doesNotMatch(q.vertexShader + q.fragmentShader, /\b(NaN|Infinity|undefined)\b/, s.material.name);
  }
});

test('miejsce szerokiego silnika: cztery szczeliny razem, oś ku rufie, góra zostaje górą', async () => {
  const { RODZAJE, miejsceSzerokiego } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
  const pos = [], obj = [], P = [[-1869, 211, -199, -1639, 413, 147], [-1869, -397, -199, -1639, -195, 147], [-1919, 11, -219, -1639, 229, 195], [-1919, -213, -219, -1639, 5, 195], [-2157, 494, -152, -1824, 754, 108]];
  P.forEach((b, o) => { pos.push(b[0], b[1], b[2], b[3], b[4], b[5]); obj.push(o, o); });
  const m = miejsceSzerokiego({ glb: { partie: [{ pos, obj }] } }, [0, 1, 2, 3, 4]);
  assert.deepEqual(m.szczeliny, [0, 1, 2, 3]); assert.ok(m.plyta === 2 || m.plyta === 3);
  assert.ok(Math.abs(m.s - 3) < 1e-9 && m.p[0] === -1639 && m.p[1] === 8 && m.p[2] === -12);
  const o = RODZAJE.lamele.os;
  assert.deepEqual([o.slice(0, 3), o.slice(3, 6)], [[-1, 0, 0], [0, 0, 1]]);
  assert.equal(o[0] * (o[4] * o[8] - o[5] * o[7]) - o[1] * (o[3] * o[8] - o[5] * o[6]) + o[2] * (o[3] * o[7] - o[4] * o[6]), 1, 'układ bez odbicia lustrzanego');
});

// ------------------------------------------------------------------------------------------ poprzeczny silnik Marsa: lamele
const { CZESC_L, KANAL_L, SL, brylaLamel } = await import('../src/3d/okretySzkielet/gondola/brylyLamel.js'), { WARIANT_LAMELI } = await import('../src/3d/okretySzkielet/gondola/material.js');
const { arkuszeWsteczne, plazmaPierscieni, wstegaLamel } = await import('../src/3d/okretySzkielet/gondola/gazLamel.js');

test('lamele: poprawne liczby, silnik węższy i dwa razy niższy od złomiarskiego, wszystkie części ruchome', () => {
  const l = brylaLamel({ ao: false }), sz = brylaSzerokiego({ ao: false }), mx = [0, 0, 0], ms = [0, 0, 0], czesci = new Set();
  for (let i = 0; i < l.position.length; i++) { assert.ok(Number.isFinite(l.position[i]) && Number.isFinite(l.normal[i])); if (l.position[i - i % 3] > 12) mx[i % 3] = Math.max(mx[i % 3], Math.abs(l.position[i])); }
  for (let i = 0; i < sz.position.length; i++) ms[i % 3] = Math.max(ms[i % 3], Math.abs(sz.position[i]));
  for (let i = 0; i < l.wierzcholkow; i++) czesci.add(l.aCz[i * 4]);
  assert.ok(mx[2] < ms[2] * 0.8 && mx[1] < ms[1] * 0.55, `${mx} wobec ${ms}`);
  assert.deepEqual([...czesci].sort(), Object.values(CZESC_L).sort());
});

test('lamele: zamknięte zachodzą na siebie bez przenikania, otwarte przepuszczają gaz, mieszczą się w wylocie', () => {
  const c = Math.cos(SL.kat), s = Math.sin(SL.kat);
  assert.ok(2 * SL.pol * s > SL.krok + 1, 'ściana bez szpar');
  // krawędź jednej lameli mija sąsiednią o więcej, niż mają grubości przy brzegu
  assert.ok(SL.krok * c > 0.12 + 0.62 * 1.2, `odstęp płaszczyzn ${SL.krok * c}`);
  assert.ok(SL.krok > 2 * 1.75 + 6, 'szeroka szczelina między otwartymi');
  const mur = KANAL_L.find((q) => q[0] >= SL.os)[1]; assert.ok(SL.wysokosc < mur && SL.wysokosc > mur - 1.6);
  assert.ok(SL.lamel / 2 * SL.krok <= KANAL_L[0][2] + 0.1);
});

test('shadery silnika z lamelami budują się; fala w shaderze ma ten sam wzór co rdzeń', DLUGI, async () => {
  const { FALA } = await import('../src/okrety-szkielet/gondola/lamele.js');
  const U = uniformyGondoli(), g = new THREE.BufferGeometry(), m = brylaLamel({ ao: false });
  for (const [n, a, k] of [['position', m.position, 3], ['normal', m.normal, 3], ['uv', m.uv, 2], ['aCz', m.aCz, 4], ['aStan', m.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  for (const s of [new THREE.Mesh(g, materialGondoli(U, null, WARIANT_LAMELI)), plazmaPierscieni(U), wstegaLamel(U), arkuszeWsteczne(U)]) {
    const q = wgsl(s);
    assert.doesNotMatch(q.vertexShader + q.fragmentShader, /\b(NaN|Infinity|undefined)\b/, s.material.name);
    if (s.geometry === g) { assert.match(q.vertexShader, new RegExp(String(1 + FALA).replace('.', '\\.'))); assert.match(q.fragmentShader, /vGondF/); }
  }
});

// ------------------------------------------------------------------------------------------ silnik-skrzydło Marsa (wersja D)
const { CZESC_S, KAT_LAMELI, SK, brylaSkrzydla, dolRufy, goraRufy, obrysWylotu } = await import('../src/3d/okretySzkielet/gondola/brylySkrzydla.js'), { WARIANT_SKRZYDLA } = await import('../src/3d/okretySzkielet/gondola/material.js');
const { arkuszeSkrzydla, komoraPoprzeczna, wstegaSkrzydla } = await import('../src/3d/okretySzkielet/gondola/gazSkrzydla.js');

test('skrzydło: poprawne liczby, mieści się między gondolami i w obrysie rufy, wylot szeroki i płaski', () => {
  const m = brylaSkrzydla({ ao: false }), czesci = new Set();
  let zle = 0, wGondoli = 0, nadRufa = 0;
  for (let i = 0; i < m.position.length; i += 3) {
    const [x, y, z] = [m.position[i], m.position[i + 1], Math.abs(m.position[i + 2])];
    if (![x, y, z, m.normal[i], m.normal[i + 1], m.normal[i + 2]].every(Number.isFinite)) zle++;
    if (z > 146.6 && x < 78.9) wGondoli++;                          // ściany gondoli stoją 440 j. od osi aż do x = 79
    if (x < 21 && (y > goraRufy(z) + 6 || y < dolRufy(z) - 3)) nadRufa++;
  }
  for (let i = 0; i < m.wierzcholkow; i++) czesci.add(m.aCz[i * 4]);
  assert.deepEqual([zle, wGondoli, nadRufa], [0, 0, 0]);
  assert.deepEqual([...czesci].sort(), Object.values(CZESC_S).sort());
  const W = obrysWylotu(0), sz = Math.max(...W.map((p) => p[0])) * 2, wy = Math.max(...W.map((p) => p[1])) - Math.min(...W.map((p) => p[1]));
  assert.ok(sz / wy > 4.5, `wylot ${sz} × ${wy}`); assert.ok(m.trojkatow < 70000);
});

test('skrzydło: ramy schodzą w głąb i do środka, lamele z sufitu i podłogi spotykają się pośrodku', () => {
  for (let i = 1; i < SK.ramy.length; i++) assert.ok(SK.ramy[i][0] < SK.ramy[i - 1][0] - 4 && SK.ramy[i][1] > SK.ramy[i - 1][1] + 2);
  assert.ok(SK.ramy.at(-1)[0] > SK.gardziel.x + 5);
  const m = brylaSkrzydla({ ao: false }), c = Math.cos(KAT_LAMELI), s = Math.sin(KAT_LAMELI);
  let dno = 1e9, sufit = -1e9, xA = 1e9, xB = -1e9, luz = 1e9;
  for (let i = 0; i < m.wierzcholkow; i++) {
    if (m.aCz[i * 4] !== CZESC_S.LAMELA) continue;
    const gora = Math.cos(m.aCz[i * 4 + 1]) > 0, px = m.aCz[i * 4 + 2], pr = m.aCz[i * 4 + 3], x = m.position[i * 3], r = m.position[i * 3 + 1] * (gora ? 1 : -1), dx = x - px, dr = r - pr, x2 = px + dx * c + dr * s, r2 = pr - dx * s + dr * c, y2 = gora ? r2 : -r2;
    if (gora) dno = Math.min(dno, y2); else sufit = Math.max(sufit, y2);
    if (r2 < pr - 2) { xA = Math.min(xA, x2); xB = Math.max(xB, x2); }
    luz = Math.min(luz, r);      // w spoczynku nie wchodzą w strugę
  }
  assert.ok(dno - sufit > 0 && dno - sufit < 1.2, `szpara w środku ${dno - sufit}`); assert.ok(xB - xA < 2.6, `ściana gruba na ${xB - xA}`); assert.ok(luz > 12, `lamela w spoczynku sięga ${luz}`);
});

test('shadery skrzydła budują się: bryła z dwoma rzędami fali, komora w oknie, wstęga i arkusze', () => {
  const U = uniformyGondoli(), g = new THREE.BufferGeometry(), m = brylaSkrzydla({ ao: false });
  for (const [n, a, k] of [['position', m.position, 3], ['normal', m.normal, 3], ['uv', m.uv, 2], ['aCz', m.aCz, 4], ['aStan', m.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  for (const s of [new THREE.Mesh(g, materialGondoli(U, null, WARIANT_SKRZYDLA)), komoraPoprzeczna(U), wstegaSkrzydla(U), arkuszeSkrzydla(U)]) {
    const q = wgsl(s);
    assert.doesNotMatch(q.vertexShader + q.fragmentShader, /\b(NaN|Infinity|undefined)\b/, s.material.name);
  }
});

test('skrzydło: nic nie wystaje przed czoło z oknem (niewidoczna ścianka rzucała na nie cień)', () => {
  const m = brylaSkrzydla({ ao: false }), { x: x0, y: y0, nach } = SK.czolo;
  let zle = 0;
  for (let i = 0; i < m.position.length; i += 3) { const [x, y, z] = [m.position[i], m.position[i + 1], Math.abs(m.position[i + 2])]; if (y > 61 && y < goraRufy(z) - 4 && z < 120 && x > x0 + (y0 - y) * nach + 2.6) zle++; }
  assert.equal(zle, 0);
});

test('skrzydło: pierścienie komory są zwrócone na zewnątrz, nie na lewą stronę', () => {
  const m = brylaSkrzydla({ ao: false }), { x: ox, y: oy, R } = SK.okno;
  let naZewnatrz = 0, doSrodka = 0;
  for (let i = 0; i < m.wierzcholkow; i++) {
    if (m.aCz[i * 4] !== CZESC_S.PIERSCIEN && m.aCz[i * 4] !== CZESC_S.PIERSCIEN_B) continue;
    const dx = m.position[i * 3] - ox, dy = m.position[i * 3 + 1] - oy, r = Math.hypot(dx, dy), n = (m.normal[i * 3] * dx + m.normal[i * 3 + 1] * dy) / r;
    if (r > R - 0.7 && Math.abs(n) > 0.8) { if (n > 0) naZewnatrz++; else doSrodka++; }
  }
  assert.ok(naZewnatrz > 500 && doSrodka === 0, `${naZewnatrz} / ${doSrodka}`);
});

// ------------------------------------------------------------------------------------------ boczne silniki Olimpu i górna szczelina środkowego
const { SB } = await import('../src/3d/okretySzkielet/gondola/brylySkrzydla.js'), { brylaBoczna } = await import('../src/3d/okretySzkielet/gondola/brylaBoczna.js'), { WARIANT_BOCZNY } = await import('../src/3d/okretySzkielet/gondola/material.js');

test('boczny silnik: poprawne liczby, symetryczny w pionie (druga burta to obrót), lżejszy od środkowego, trzon mieści się we wnęce', () => {
  const m = brylaBoczna({ ao: false }), czesci = new Set();
  let zle = 0, pozaWneka = 0, zMin = 1e9, zMax = -1e9;
  for (let i = 0; i < m.position.length; i += 3) {
    const [x, y, z] = [m.position[i], m.position[i + 1], m.position[i + 2]];
    if (![x, y, z, m.normal[i], m.normal[i + 1], m.normal[i + 2]].every(Number.isFinite)) zle++;
    zMin = Math.min(zMin, z); zMax = Math.max(zMax, z);
    if (x < 8 && (Math.abs(z) > 64 || y > 84 || y < -68)) pozaWneka++;      // rama wnęki stoi do x = 9,25
  }
  for (let i = 0; i < m.wierzcholkow; i++) czesci.add(m.aCz[i * 4]);
  assert.deepEqual([zle, pozaWneka], [0, 0]); assert.ok(Math.abs(zMin + zMax) < 0.2, `${zMin} ${zMax}`);
  assert.deepEqual([...czesci].sort(), Object.values(CZESC_S).sort(), 'te same części co środkowy');
  assert.ok(m.trojkatow < brylaSkrzydla({ ao: false }).trojkatow * 0.75);
  const W = obrysWylotu(0, SB), sz = Math.max(...W.map((p) => p[0])) * 2, wy = Math.max(...W.map((p) => p[1])) - Math.min(...W.map((p) => p[1])); assert.ok(sz / wy > 1.7, 'wylot wyraźnie pionowy');
});

test('klapy: każda ma jedno miejsce w fali, a przed mostkiem nic się nie otwiera', () => {
  for (const [m, C] of [[brylaSkrzydla({ ao: false }), SK], [brylaBoczna({ ao: false }), SB]]) {
    const klapy = new Map();
    for (let i = 0; i < m.wierzcholkow; i++) {
      if (m.aCz[i * 4] !== CZESC_S.WARGA) continue;
      const f = m.aCz[i * 4 + 1], y = m.position[i * 3 + 1], z = m.position[i * 3 + 2], t = z * Math.cos(f) - y * Math.sin(f), dol = Math.cos(f) < -0.9;
      if (C === SK && !dol) assert.ok(Math.abs(z) > SK.szczelina.srodek - 0.1, `ruchoma klapa przed mostkiem, z = ${z}`);
      const k = `${f.toFixed(3)} ${m.aCz[i * 4 + 3].toFixed(3)} ${Math.sign(t)} ${Math.floor(Math.abs(t) / C.warga.szer)}`; klapy.set(k, (klapy.get(k) || 0) + 1);
    }
    // klapa przecięta granicą fali rozjechałaby się na dwie części, więc żadna nie może mieć garstki wierzchołków
    const ile = [...klapy.values()]; assert.ok(Math.min(...ile) >= 0.4 * Math.max(...ile), JSON.stringify([...klapy]));
  }
});

test('shadery bocznego silnika budują się i mają własne nazwy programów', () => {
  const U = uniformyGondoli(), g = new THREE.BufferGeometry(), m = brylaBoczna({ ao: false });
  for (const [n, a, k] of [['position', m.position, 3], ['normal', m.normal, 3], ['uv', m.uv, 2], ['aCz', m.aCz, 4], ['aStan', m.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  for (const s of [new THREE.Mesh(g, materialGondoli(U, null, WARIANT_BOCZNY)), komoraPoprzeczna(U, SB), wstegaSkrzydla(U, SB), arkuszeSkrzydla(U, SB)]) { const q = wgsl(s); assert.doesNotMatch(q.vertexShader + q.fragmentShader, /\b(NaN|Infinity|undefined)\b/, s.material.name); }
  assert.notEqual(WARIANT_BOCZNY.tag, WARIANT_SKRZYDLA.tag);
});
