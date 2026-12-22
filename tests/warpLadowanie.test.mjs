// Ładowanie skoku „naciąg” i bryła kilwatera z wolnej kamery (zgłoszenie użytkownika 2026-12-22; reguła `warp-efekty`,
// „Bryła kilwatera”): przebieg ładowania i ciągłość z kopem, oś na dziobie kadłuba (nie na torze poprzedniego ruchu),
// ładowanie ponowione po przerwaniu, komety (etykiety, geometria, WGSL), siatka szumu, obrys wypukły, przełącznik w grze.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { KOP, NACIAG, postepLadowania, stanNaciagu } from '../src/3d/warp/kilwater/naciag.js';
import { LejekKilwatera, LEJEK_TRYB, BRYLA_LADOWANIE } from '../src/3d/warp/kilwater/lejek.js';
import { obrysWypukly } from '../src/3d/warp/kilwater/lejekSlad.js';
import { BRYLA, UB, createBrylaMesh, daneSiatkiSzumu } from '../src/3d/warp/kilwater/brylaTSL.js';
import { NITKI, etykietyNitek, geometriaNitek, createNitkiMesh } from '../src/3d/warp/kilwater/nitkiTSL.js';
import { PHASE } from '../src/3d/warp/kilwater/automat.js';

const L = 1700, DT = 1 / 60, T_LADOWANIA = 0.8;
/** Napięcie automatu przy postępie p (`automat.js`: sin(p·π/2)^1,25). */
const napiecie = (p) => Math.sin(Math.min(1, Math.max(0, p)) * Math.PI / 2) ** 1.25;

/** Sterownik bryły bez GPU: siatki zastępcze i kilwater gracza z ręcznie podawaną fazą. */
function sterownik() {
  const l = new LejekKilwatera();
  l.tryb = LEJEK_TRYB.bryla;
  l.meshBryla = new THREE.Mesh();
  l.meshNitki = new THREE.Mesh();
  l._pierwszaBryla = true;               // bez kompilacji pierwszego skoku
  l.kg = { clock: 0, on: true, visible: true, meshes: { plane: { visible: true } }, L, k: 1, arr: null, shipX: 0, shipY: 0, G: { phase: PHASE.DRIFT, chargeTension: 0 } };
  const s = { l, x: 0, y: 0, z: 0, kurs: { x: 1, y: 0, z: 0 } };
  s.klatka = (faza, p = 0, v = 0) => {
    s.x += s.kurs.x * v * DT; s.y += s.kurs.y * v * DT; s.z += s.kurs.z * v * DT;
    l.kg.clock += DT; l.kg.G.phase = faza; l.kg.G.chargeTension = napiecie(p);
    l.klatka(s, s.kurs, { x: s.x, y: s.y - 5000, z: s.z + 5000 });
    l._fxBryla();
    return l._b;
  };
  /** Ładowanie do postępu `p`; zwraca stan po ostatniej klatce. */
  s.laduj = (p = 1) => { let b = l._b; const n = Math.round(T_LADOWANIA * p / DT); for (let i = 1; i <= n; i++) b = s.klatka(PHASE.CHARGE, i * DT / T_LADOWANIA); return b; };
  return s;
}
/** Oś rysowanej bryły z pierścieni przy kadłubie (s 12 … −6 j. prototypu). */
function osBryly() {
  const A = UB.uSlad.array; let a = null, z = null;
  for (let i = 0; i < BRYLA.pierscienie; i++) { if (A[i].w <= 12 && !a) a = A[i]; if (A[i].w >= -6) z = A[i]; }
  const d = new THREE.Vector3(a.x - z.x, a.y - z.y, a.z - z.z); return d.normalize();
}
const stopnie = (a, b) => Math.acos(Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)) * 180 / Math.PI;

const renderer = new THREE.WebGPURenderer({ canvas: { style: {}, addEventListener() {}, setAttribute() {}, width: 4, height: 4 }, antialias: false });
function buildMesh(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('naciąg: postęp odwraca napięcie automatu, start od zera, koniec w stanie kopu, bez skoków po drodze', () => {
  for (const p of [0, 0.1, 0.33, 0.5, 0.8, 1]) assert.ok(Math.abs(postepLadowania(napiecie(p)) - p) < 1e-6, `postęp ${p}`);
  const a = stanNaciagu(0), z = stanNaciagu(1);
  assert.equal(a.sila, 0); assert.equal(a.wf, 0); assert.equal(a.plaszcz, 0);
  for (const k of ['wf', 'czapaR', 'ogon']) assert.ok(Math.abs(z[k] - KOP[k]) < 1e-9, `${k} na końcu ładowania = stan kopu`);
  assert.ok(Math.abs(z.d2 - NACIAG.blisko) < 1e-9, 'druga fala kończy na burtach');
  // fale jasności tylko się zbliżają, a żadna wielkość nie przeskakuje między klatkami ładowania (0,8 s przy 60 Hz)
  let pop = { ...a };
  for (let i = 1; i <= 48; i++) {
    const n = stanNaciagu(i / 48);
    assert.ok(n.d1 <= pop.d1 + 1e-9 && n.d2 <= pop.d2 + 1e-9, 'fale schodzą na burty');
    for (const k of Object.keys(n)) { assert.ok(Number.isFinite(n[k]), k); }
    for (const [k, prog] of [['sila', 0.16], ['wf', 0.02], ['plaszcz', 0.12], ['zasieg', 0.45], ['ogon', 0.6], ['czapaR', 0.4]]) assert.ok(Math.abs(n[k] - pop[k]) < prog, `${k} bez skoku przy p = ${i / 48}`);
    pop = { ...n };
  }
});

test('ładowanie: oś efektu = dziób kadłuba, choć okręt przyleciał w innym kierunku; w skoku oś = kurs skoku', () => {
  const s = sterownik();
  for (let i = 0; i < 120; i++) s.klatka(PHASE.DRIFT, 0, 9000);      // długi lot na wschód — historia toru
  s.kurs = { x: Math.cos(2.3), y: Math.sin(2.3), z: 0 };             // okręt obrócony w miejscu
  s.laduj(0.5);
  assert.ok(stopnie(osBryly(), s.kurs) < 0.01, 'oś ładowania na dziobie');
  assert.equal(UB.uProsty.value, 1, 'prosta oś — układ z jednej ramki');
  s.kurs = { x: Math.cos(2.3) * Math.cos(0.4), y: Math.sin(2.3) * Math.cos(0.4), z: Math.sin(0.4) };
  s.klatka(PHASE.CHARGE, 0.52);
  assert.ok(stopnie(osBryly(), s.kurs) < 0.01, 'dziób zadarty — efekt za nim');
  for (let i = 0; i < 20; i++) s.klatka(PHASE.CHARGE, 0.55 + i * 0.02);
  // tuż po kopie ślad jest dłuższy od drogi okrętu — jego koniec też leży na kursie skoku, a nie na torze sprzed skoku
  for (let i = 0; i < 3; i++) s.klatka(PHASE.BURST, 1, 12000);
  assert.equal(UB.uProsty.value, 1, 'cały ślad na prostej od miejsca kopu');
  assert.ok(stopnie(osBryly(), s.kurs) < 0.05, 'oś lotu = kurs skoku');
});

test('kop: czapa i ślad ruszają ze stanu, który zostawiło ładowanie; kadłub wchłania komety', () => {
  const s = sterownik();
  const b0 = { ...s.laduj(1) };
  assert.ok(Math.abs(b0.wf - KOP.wf) < 1e-6 && Math.abs(b0.tail - KOP.ogon) < 1e-6, `koniec ładowania: ${b0.wf}, ${b0.tail}`);
  assert.ok(b0.lad > 0.99 && s.l.meshNitki.visible, 'komety świecą do końca ładowania');
  const b1 = { ...s.klatka(PHASE.BURST, 1, 2e5) };
  assert.ok(b1.wf >= b0.wf && b1.wf - b0.wf < 0.12, `moc pola bez skoku: ${b0.wf} → ${b1.wf}`);
  assert.ok(b1.tail >= b0.tail - 1e-6, 'ślad się nie cofa');
  assert.ok(b1.czapaR >= b0.czapaR && b1.czapaR - b0.czapaR < 1.6, 'czapa rozlewa się płynnie');
  let b = b1, pop = b1.lad;
  for (let i = 0; i < 30; i++) { b = s.klatka(PHASE.BURST, 1, 2e5); assert.ok(b.lad <= pop); pop = b.lad; }
  assert.equal(b.lad, 0, 'komety zgasły w pół sekundy');
  assert.equal(s.l.meshNitki.visible, false);
  assert.ok(Math.abs(b.czapaR - NACIAG.czapaLotu) < 0.1);
});

test('ładowanie ponowione zaraz po przerwaniu: czapa i ślad dochodzą do stanu kopu', () => {
  for (const przerwa of [2, 9, 40]) {
    const s = sterownik();
    s.laduj(0.7);
    for (let i = 0; i < przerwa; i++) s.klatka(PHASE.DRIFT);
    const b = s.laduj(1);
    assert.ok(b.on && b.prosto && b.head === 0, `przerwa ${przerwa} klatek: ślad na osi kadłuba`);
    assert.ok(Math.abs(b.wf - KOP.wf) < 1e-6 && Math.abs(b.tail - KOP.ogon) < 1e-6, `przerwa ${przerwa}: wf ${b.wf}, ślad ${b.tail}`);
  }
  // przerwane i nieponowione gaśnie do zera
  const s = sterownik();
  s.laduj(0.8);
  for (let i = 0; i < 300; i++) s.klatka(PHASE.DRIFT);
  assert.equal(s.l.meshBryla.visible, false);
  assert.equal(s.l._b.lad, 0);
});

test('góra przekroju: w ładowaniu idzie za kadłubem, od kopu stoi', () => {
  const s = sterownik();
  s.l.gora = { x: 0, y: Math.sin(0.3), z: Math.cos(0.3) };
  s.laduj(1);
  assert.ok(Math.abs(UB.uGora.value.y - Math.sin(0.3)) < 1e-9);
  s.l.gora = { x: 0, y: 1, z: 0 };
  s.klatka(PHASE.BURST, 1, 2e5);
  assert.ok(Math.abs(UB.uGora.value.y - Math.sin(0.3)) < 1e-9, 'beczka w skoku nie obraca śladu');
});

test('przełącznik „Ładowanie warpa”: nowe (domyślnie) i dawne, na żywo; dawne = wir i wiązka bez komet', async () => {
  const { PRZELACZNIK_LADOWANIA } = await import('../src/gra/naped/obrazSkoku.js');
  assert.deepEqual(PRZELACZNIK_LADOWANIA.opcje.map((o) => o.wartosc), Object.values(BRYLA_LADOWANIE));
  assert.equal(PRZELACZNIK_LADOWANIA.domyslna, BRYLA_LADOWANIE.naciag);
  assert.equal(PRZELACZNIK_LADOWANIA.tryb, 'naZywo');
  const s = sterownik();
  s.l.ladowanieBryly = BRYLA_LADOWANIE.wir;
  const b = s.laduj(0.8);
  assert.ok(b.wir > 0.5 && b.wiazka > 0.5 && b.lad === 0);
  assert.equal(s.l.meshNitki.visible, false);
  s.l.ladowanieBryly = BRYLA_LADOWANIE.naciag;
  const c = s.laduj(1);
  assert.ok(c.lad > 0.99 && c.wir < 0.05, 'zmiana w biegu: wir gaśnie, komety wchodzą');
});

test('komety: etykiety na kuli jednostkowej, powtarzalne; geometria w granicach indeksu', () => {
  const n = NITKI.ile, E = etykietyNitek(n), F = etykietyNitek(n);
  assert.deepEqual(E, F, 'powtarzalne z ziarna');
  let suma = 0;
  for (let i = 0; i < n; i++) {
    const [eta, kat, takt, dl, jas] = E.subarray(i * 5, i * 5 + 5);
    assert.ok(eta >= -1 && eta <= 1 && Math.abs(kat) <= Math.PI + 1e-6 && takt >= 0 && takt < 1 && dl >= 0 && dl < 1);
    assert.ok(jas >= 0.18 - 1e-6 && jas <= 1);
    suma += eta;
  }
  assert.ok(Math.abs(suma / n) < 0.05, 'napływ równo z obu stron środka kadłuba');
  const g = geometriaNitek(), w = g.getAttribute('position').count, idx = g.getIndex().array;
  assert.equal(w, n * (NITKI.odcinki + 1) * 2);
  assert.ok(w <= 65535, 'indeks 16-bitowy');
  assert.equal(idx.length, n * NITKI.odcinki * 6);
  assert.ok(idx.every((i) => i < w));
});

test('WGSL: komety budują się — wstęgi w przestrzeni kamery, światło dodawane, alfa celu i głębia bez zmian', () => {
  const mesh = createNitkiMesh(), m = mesh.material;
  assert.ok(m.transparent && m.depthTest && !m.depthWrite && m.forceSinglePass);
  assert.equal(m.blendSrcAlpha, THREE.ZeroFactor); assert.equal(m.blendDstAlpha, THREE.OneFactor);
  assert.ok(mesh.renderOrder > createBrylaMesh(new THREE.Texture()).renderOrder, 'po bryle — jej kolor zastępuje piksel');
  const s = buildMesh(mesh);
  assert.match(s.vertex, /brylaSlad/, 'oś z tych samych pierścieni co bryła');
  assert.match(s.vertex, /nitka/);
  assert.doesNotMatch(s.fragment, /frag_depth/);
});

test('siatka szumu: powtarzalna, równy rozkład; średnia żyłek = stała kontrastu w shaderze', () => {
  const N = 64, d = daneSiatkiSzumu(N);
  assert.equal(d.length, N ** 3);
  assert.deepEqual(d.subarray(0, 64), daneSiatkiSzumu(N).subarray(0, 64));
  let s = 0; const kub = new Array(8).fill(0);
  for (const v of d) { s += v; kub[v >> 5]++; }
  assert.ok(Math.abs(s / d.length - 127.5) < 0.6, 'średnia');
  for (const k of kub) assert.ok(Math.abs(k / d.length - 0.125) < 0.003, 'równe kubełki');
  // szum wartości → sześcian grzbietu, jak `ridgedVeins3D`
  const at = (i, j, k) => d[((k & 63) * N + (j & 63)) * N + (i & 63)] / 255, mix = (a, b, t) => a + (b - a) * t, gl = (f) => f * f * (3 - 2 * f);
  let r = 1, suma = 0; const los = () => (r = (r * 16807) % 2147483647) / 2147483647, ILE = 120000;
  for (let q = 0; q < ILE; q++) {
    const x = los() * 64, y = los() * 64, z = los() * 64, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = gl(x - i), g = gl(y - j), h = gl(z - k);
    const n = mix(mix(mix(at(i, j, k), at(i + 1, j, k), f), mix(at(i, j + 1, k), at(i + 1, j + 1, k), f), g),
      mix(mix(at(i, j, k + 1), at(i + 1, j, k + 1), f), mix(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), f), g), h);
    const g3 = 1 - Math.abs(2 * n - 1); suma += g3 * g3 * g3;
  }
  assert.ok(Math.abs(suma / ILE * (0.56 + 0.28 + 0.14 + 0.07) - 0.448) < 0.01, `średnia żyłek ${(suma / ILE * 1.05).toFixed(4)}`);
});

test('obrys bryły wypukły: jedna warstwa ścian na promień kamery, nigdzie węższy od treści', () => {
  const n = 40, s = new Float64Array(n), r = new Float64Array(n), r0 = new Float64Array(n);
  for (let i = 0; i < n; i++) { s[i] = 6 - i * i * 0.05; r[i] = r0[i] = i === 0 ? 0 : 2 + 1.5 * Math.sin(i * 0.7) + i * 0.1; }
  obrysWypukly(s, r, n, new Int32Array(n));
  for (let i = 0; i < n; i++) assert.ok(r[i] >= r0[i] - 1e-9, `pierścień ${i} obejmuje treść`);
  for (let i = 1; i < n - 1; i++) {
    const f = (s[i - 1] - s[i]) / (s[i - 1] - s[i + 1]);
    assert.ok(r[i] >= r[i - 1] + (r[i + 1] - r[i - 1]) * f - 1e-9, `pierścień ${i} bez wcięcia`);
  }
});
