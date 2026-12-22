// Wybuch reaktora (`src/3d/wybuchReaktora/fable/`, klej `src/gra/wnetrznosci/wybuchReaktora.js`): profil czasu, skalowanie
// z L, pula, reset, cofnięcie czasu = ta sama klatka, WGSL wszystkich materiałów budowany w Node (bez GPU).
// node --test tests/wybuchReaktora.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { wybuchDoTestow, normalnaDysku, promienPierscienia, promienDysku, czasZycia, czasDoBlysku, STROJENIE, NAZWY_PALET } from '../src/3d/wybuchReaktora/fable/index.js';
import { KRZYWE, PALETY, WIERSZY, daneRampy, krzywa, skalaCzasu, swiatloCpu, wartosc, wierszeWybuchu } from '../src/3d/wybuchReaktora/fable/profil.js';
import { szum3D } from '../src/3d/wybuchReaktora/fable/szum.js';
import { acesGryCpu, linearDoSrgbCpu } from '../src/3d/tsl/kolorGry.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
function buduj(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
  const cel = new THREE.RenderTarget(4, 4, { depthBuffer: true });
  renderer.getRenderTarget = () => cel;
  b.build();
  return { v: b.vertexShader, f: b.fragmentShader };
}

test('wybuch reaktora: WGSL wszystkich siatek buduje się w Node, bez stałych odwróconych progów', () => {
  const w = wybuchDoTestow();
  for (const s of w.siatki) {
    const k = buduj(s);
    assert.ok(k.v.length > 100 && k.f.length > 100, s.name);
    if (process.env.ZRZUT_WGSL) console.log(`==== ${s.name}\n${process.env.ZRZUT_WGSL === 'f' ? k.f : k.v}`);
    assert.ok(!/cameraViewMatrix/.test(k.v), `${s.name}: pozycja przez modelViewMatrix`);
    for (const m of (k.v + k.f).matchAll(/smoothstep\( *([\d.-]+), *([\d.-]+),/g)) assert.ok(Number(m[1]) < Number(m[2]), `${s.name}: ${m[0]}`);
  }
});

test('wybuch reaktora: żaden indeks bufora nie powstaje z niezaokrąglonego ani gładko interpolowanego numeru wybuchu', () => {
  // zgłoszenie użytkownika 2026-12-16: pasy i szum na drugim wybuchu — `int` z varyingu 0,9999999 czytał wiersze pierwszego
  const w = wybuchDoTestow();
  for (const s of w.siatki) {
    const k = buduj(s);
    for (const [etap, kod] of [['wierzchołek', k.v], ['fragment', k.f]]) {
      let ile = 0;
      for (const m of kod.matchAll(/wybuchReaktoraWiersze\.value\[([^\]]+)\]/g)) { ile++; assert.match(m[1], /i32\( \( .+ \+ 0\.5 \) \)/, `${s.name}, ${etap}: indeks bez zaokrąglenia — ${m[1]}`); }
      if (ile) for (const m of kod.matchAll(/@location\( \d+ \)([^\n]*Slot : [^\n,)]+)/g)) assert.match(m[1], /@interpolate\( ?flat.*Slot : i32/, `${s.name}, ${etap}: numer wybuchu gładko interpolowany — ${m[1]}`);
    }
    // wybuch ma swój numer we fragmencie wszędzie, gdzie fragment czyta bufor
    if (/wybuchReaktoraWiersze\.value/.test(k.f)) assert.match(k.f, /Slot : i32/, s.name);
    // obcięcie do całkowitej (int / uint / floor) nie dostaje żadnego varyingu wprost
    assert.ok(!/(i32|u32|floor)\( (varyings\.)?vWr\w+(\.\w+)? \)/.test(k.f.replace(/f32\( vWr\w*Slot \)/g, 'f32( numer )')), `${s.name}: obcięty varying`);
  }
});

const ekran = (c) => c.map((v) => Math.round(255 * linearDoSrgbCpu(acesGryCpu(v))));
/** Wiersze w chwili n OD BŁYSKU (od detonacji — `od0`), czas Bellatora. */
const BL = STROJENIE.blyskPo;
const wiersze = (n, o = {}) => wierszeOd0((n + BL) * skalaCzasu(o.L || 600), o);
const wierszeOd0 = (t, o = {}) => { const W = new Float64Array(4 * WIERSZY); W[4] = t; return wierszeWybuchu(W, 0, { L: 600, ziarno: 0.3, paleta: 'pomaranczowy', ...o }) ? W : null; };

test('krzywa: przechodzi przez punkty, między nimi nie wyskakuje poza sąsiadów, poza zakresem stoi', () => {
  const P = [0, 0, 1, 2, 2, 2, 3, 0.5], K = krzywa(P);
  for (let i = 0; i < P.length; i += 2) assert.ok(Math.abs(wartosc(K, P[i]) - P[i + 1]) < 1e-9);
  for (let t = 0; t <= 3; t += 0.01) { const i = Math.min(2, Math.floor(t)), a = P[2 * i + 1], b = P[2 * i + 3], v = wartosc(K, t); assert.ok(v >= Math.min(a, b) - 1e-9 && v <= Math.max(a, b) + 1e-9, `t ${t}`); }
  assert.equal(wartosc(K, -5), 0); assert.equal(wartosc(K, 9), 0.5);
});

test('światło: zalanie trwa ~3 s bez zmiany, barwy blisko tabeli wzoru (bez chmury i bloomu)', () => {
  // mediana sRGB wzoru na okręgach 1,3 / 1,7 / 2,3 L (`docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`)
  const TAB = { 1: ['255 255 255', '254 255 244', '238 244 211'], 2.7: ['255 255 255', '254 255 244', '238 244 211'], 4.7: ['253 244 157', '239 228 137', '212 199 113'],
    6.7: ['236 196 66', '215 174 56', '165 131 42'], 8.7: ['165 117 29', '122 82 25', '77 59 23'] };
  for (const [t, K] of Object.entries(TAB)) {
    const W = wiersze(Number(t));
    [1.3, 1.7, 2.3].forEach((r, i) => {
      const a = ekran(swiatloCpu(W, 0, r)), b = K[i].split(' ').map(Number);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(a[c] - b[c]) <= 28, `t ${t} r ${r}: ${a} wobec ${b}`);
    });
  }
  // plateau: 0,8…3 s — jasność na 2 L stoi (najwyżej ±4 / 255), środek biały
  const W0 = ekran(swiatloCpu(wiersze(0.8), 0, 2));
  for (let t = 0.8; t <= 3.05; t += 0.05) {
    const W = wiersze(t), a = ekran(swiatloCpu(W, 0, 2));
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(a[c] - W0[c]) <= 4, `plateau ${t}: ${a} / ${W0}`);
    assert.ok(Math.min(...ekran(swiatloCpu(W, 0, 0.5))) >= 250);
  }
  // potem gaśnie bez zawracania, na końcu nic
  let p = 1e9;
  for (let t = 3.2; t < 12.4; t += 0.1) { const v = swiatloCpu(wiersze(t), 0, 1.5)[0]; assert.ok(v <= p + 1e-6, `stygnięcie ${t}`); p = v; }
  assert.ok(p < 0.01);
});

test('pierścień: promienie z tabeli wzoru, rośnie bez zawracania, po zalaniu znika', () => {
  for (const [t, r] of [[0.07, 0.6], [0.11, 0.85], [0.18, 1.3], [0.26, 1.7], [0.31, 2.0], [0.36, 2.3]]) assert.ok(Math.abs(promienPierscienia(BL + t, 600) / 600 - r) < 0.04, `${t}`);
  let p = 0; for (let t = 0.01; t < 0.69; t += 0.01) { const r = promienPierscienia(BL + t, 600); assert.ok(r > p); p = r; }
  assert.equal(promienPierscienia(5, 600), 0); assert.equal(promienPierscienia(1, 600), 0, 'przed błyskiem nie ma pierścienia');
  assert.equal(wiersze(0.7)[18], 0);
});

test('skalowanie z L: Atlas większy i dłużej niż Bellator; rozmiary w L, czas z pierwiastka', () => {
  assert.equal(skalaCzasu(600), 1);
  assert.ok(skalaCzasu(1700) > 1.25 && skalaCzasu(1700) < 1.35);
  assert.ok(czasZycia(1700) > czasZycia(600) * 1.25);
  const k = skalaCzasu(1700), a = wiersze(5), b = wiersze(5, { L: 1700 });
  for (const i of [8, 12, 16, 24, 25]) assert.ok(Math.abs(a[i] - b[i]) < 1e-9, `wiersz ${i}`);
  assert.ok(Math.abs(promienPierscienia((BL + 0.18) * k, 1700) / 1700 - promienPierscienia(BL + 0.18, 600) / 600) < 1e-9);
  assert.ok(skalaCzasu(1) >= STROJENIE.czasZakres[0] && skalaCzasu(1e6) <= STROJENIE.czasZakres[1]);
});

test('palety: trzy barwy, rampa stygnięcia gaśnie od bieli, wszystkie wiersze skończone', () => {
  assert.deepEqual([...NAZWY_PALET], ['pomaranczowy', 'zielony', 'blekitny']);
  const N = 64, R = daneRampy(N);
  NAZWY_PALET.forEach((p, w) => {
    const a = ekran([...R.subarray(4 * w * N, 4 * w * N + 3)]); assert.ok(Math.min(...a) > 250, `${p}: ${a}`);
    for (let i = 1; i < N; i++) for (let c = 0; c < 3; c++) assert.ok(R[4 * (w * N + i) + c] <= R[4 * (w * N + i - 1) + c] + 1e-6, `${p} ${i}`);
    for (let t = -BL; t < STROJENIE.koniec; t += 0.037) { const W = wiersze(t, { paleta: p }); for (const v of W) assert.ok(Number.isFinite(v)); assert.ok(W[8] >= 0 && W[16] >= 0 && W[17] > 0 && W[12] > 0 && W[14] > 0); }
    assert.equal(PALETY[p].rampa.length % 4, 0);
  });
  assert.equal(wierszeOd0(-0.01), null); assert.equal(wiersze(STROJENIE.koniec + 0.01), null);
});

test('szum 3D: powtarzalny, zawijany, guzy i wolny szum w pełnym zakresie', () => {
  const a = szum3D(32, 5), b = szum3D(32, 5);
  assert.deepEqual(a, b); assert.notDeepEqual(a, szum3D(32, 6));
  for (let c = 0; c < 4; c++) { let lo = 255, hi = 0; for (let i = c; i < a.length; i += 4) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } assert.ok(lo < 110 && hi > 200, `kanał ${c}: ${lo}…${hi}`); }
});

const kamera = () => { const k = new THREE.PerspectiveCamera(50, 16 / 9, 1, 1e6); k.position.set(5.2e6, -3.1e6 - 3000, 3600); k.lookAt(5.2e6, -3.1e6, 0); k.updateMatrixWorld(true); return k; };
const scena = () => { const rodzic = new THREE.Object3D(); rodzic.position.set(5.2e6, -3.1e6, 0); rodzic.updateMatrixWorld(true); return { w: wybuchDoTestow(rodzic), kamera: kamera(), poczatek: [10, 20, 0] }; };
const start = (w, o = {}) => w.start({ x: 100, y: -40, z: 5, vx: 12, vy: 0, vz: -3, L: 600, t0: 10, ziarno: 0.42, paleta: 'pomaranczowy', ...o });

test('moduł: cofnięcie czasu daje tę samą klatkę, dryf z prędkością okrętu, pozycje względem początku', () => {
  const { w, kamera: k, poczatek } = scena();
  start(w);
  w.klatka({ t: 13, kamera: k, poczatek });
  const a = w.dane.slice(0, 4 * WIERSZY), oko = w.Z.uOko.value.clone();
  assert.ok(Math.abs(a[0] - (100 + 36 - 10)) < 1e-3 && Math.abs(a[1] - (-40 - 20)) < 1e-3 && Math.abs(a[2] - (5 - 9)) < 1e-3);
  assert.ok(Math.abs(oko.x + 10) < 1e-3 && Math.abs(oko.y + 3020) < 1e-3 && Math.abs(oko.z - 3600) < 1e-3, `oko ${oko.toArray()}`);
  w.klatka({ t: 17.3, kamera: k, poczatek });
  assert.notDeepEqual(w.dane.slice(0, 4 * WIERSZY), a);
  w.klatka({ t: 13, kamera: k, poczatek });
  assert.deepEqual(w.dane.slice(0, 4 * WIERSZY), a);
  // sprzed detonacji (cofnięty zegar) — nic, ale wybuch dalej czeka na swoją chwilę
  w.klatka({ t: 9, kamera: k, poczatek }); assert.equal(w.stats().aktywne, 0); assert.equal(w.grupa.visible, false);
  w.klatka({ t: 13, kamera: k, poczatek }); assert.equal(w.stats().aktywne, 1);
});

test('moduł: pula, wypieranie najstarszego, koniec życia, reset, liczniki instancji', () => {
  const { w, kamera: k, poczatek } = scena();
  for (let i = 0; i < STROJENIE.pula + 1; i++) start(w, { t0: 10 + i * 0.1 });
  w.klatka({ t: 11, kamera: k, poczatek });
  assert.equal(w.stats().aktywne, STROJENIE.pula); assert.equal(w.stats().odrzucone, 1);
  assert.ok(!w.pula.some((q) => q.zyje && q.t0 === 10), 'najstarszy ustąpił miejsca');
  for (const s of w.siatki) assert.equal(s.geometry.instanceCount, STROJENIE.pula * s.userData.ile);
  w.klatka({ t: 32, kamera: k, poczatek });
  assert.equal(w.stats().aktywne, 0); assert.ok(!w.grupa.visible && w.siatki.every((s) => s.geometry.instanceCount === 0));
  start(w, { t0: 30 }); w.klatka({ t: 31, kamera: k, poczatek }); assert.equal(w.stats().aktywne, 1);
  w.wyczysc(); w.klatka({ t: 31, kamera: k, poczatek }); assert.equal(w.stats().aktywne, 0);
});

test('moduł: światło na okolicę i bloom — pełne w zalaniu, gasną do zera; bloom słabnie z bliska, nie z daleka', () => {
  assert.ok(wartosc(KRZYWE.luna, 1.5) > 0.9 && wartosc(KRZYWE.luna, 12.2) === 0);
  assert.ok(wartosc(KRZYWE.bloom, 1.5) === 1 && wartosc(KRZYWE.bloom, 11) === 0);
  const { w, kamera: k, poczatek } = scena();
  start(w, { t0: 10 - BL }); w.klatka({ t: 12, kamera: k, poczatek });
  assert.ok(w.stats().bloom < -0.5 && w.nSwiatel === 1);
  k.position.z = 3e5; k.updateMatrixWorld(true); w.klatka({ t: 12, kamera: k, poczatek });
  assert.ok(w.stats().bloom > -0.1);
});

test('moduł: klatka bez alokacji', async () => {
  const { w, kamera: k, poczatek } = scena(), K = { t: 0, kamera: k, poczatek };
  start(w); start(w, { t0: 11, L: 1700 });
  let i = 0;
  const krok = () => { K.t = 11 + (i++ % 900) * 0.01; w.klatka(K); };
  const b = await untilSteady(() => allocatedBytes(krok, 2000), (x) => x < 128000, { warm: () => { for (let q = 0; q < 2000; q++) krok(); } });
  // próg 64 B na klatkę: liczby na wejściu (czas w obiekcie klatki) V8 pakuje na stercie; obiekt albo tablica to więcej
  assert.ok(b < 128000, `klatka alokuje: ${b} B / 2000 klatek`);
});

test('początek: najpierw dysk fali i kula w ciemności, światło dopiero od błysku', () => {
  // dysk: promienie ze zlecenia użytkownika (2026-12-16), rośnie bez zawracania, gaśnie przed błyskiem
  for (const [t, r] of [[0.25, 1.9], [0.5, 2.9], [1, 3.7]]) assert.ok(Math.abs(promienDysku(t, 600) / 600 - r) < 0.05, `dysk ${t}`);
  assert.equal(promienDysku(0.05, 600), 0); assert.equal(promienDysku(1.5, 600), 0);
  assert.equal(czasDoBlysku(600), BL); assert.ok(czasDoBlysku(1700) > BL * 1.25);
  let kula = 0;
  for (let t = 0.01; t < BL - 0.005; t += 0.01) {
    const W = wierszeOd0(t);
    assert.ok(Math.max(...swiatloCpu(W, 0, 1.2)) < 1e-3, `zalanie przed błyskiem ${t}`);
    assert.equal(W[18] + W[20] + W[21] + W[30], 0, `pierścień, jądro, smuga obiektywu i chmura przed błyskiem ${t}`);
    if (t > 0.35 && t < 1.2) { assert.ok(W[56] >= kula && W[57] > 0.9, `kula ${t}`); kula = W[56]; }
  }
  assert.ok(Math.abs(kula - 0.41) < 0.02);
  const W = wierszeOd0(BL + 0.03);
  assert.ok(W[20] > 15 && W[8] > 0.3, 'błysk uderza od razu'); assert.equal(wierszeOd0(BL + 0.1)[57], 0, 'kula znika w błysku');
});

test('dysk fali: stała płaszczyzna podczas lotu, różne nachylenia między wybuchami', () => {
  const D = STROJENIE.dysk, kam = [0, -Math.sin(40 * Math.PI / 180), Math.cos(40 * Math.PI / 180)], il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let pion = 0, plasko = 0; const kierunki = [];
  for (let i = 0; i < 400; i++) {
    const z = (i * 0.618034 + 0.013) % 1, N0 = normalnaDysku(z, 0.1, [0, 0, 0]);
    assert.ok(Math.abs(il(N0, N0) - 1) < 1e-9, 'jednostkowa');
    assert.ok(N0[2] > -0.9, 'baza w shaderze ciągła');
    const nachylenie = Math.abs(il(N0, kam));
    assert.ok(nachylenie >= D.doKamery[0] - 1e-6 && nachylenie <= D.doKamery[1] + 1e-6, 'dysk widoczny pod kątem');
    for (const t of [0.12, 0.5, 1.29]) {
      const Q = wierszeOd0(t, { ziarno: z });
      assert.deepEqual([Q[60], Q[61], Q[62]], N0, 'stała płaszczyzna od początku do zaniku');
    }
    if (Math.abs(N0[2]) < 0.5) pion++; if (Math.abs(N0[2]) > 0.85) plasko++;
    kierunki.push(N0);
  }
  assert.ok(pion > 100 && plasko > 20, `różne kierunki: stojące ${pion}, leżące ${plasko} z 400`);
  let rozne = 0; for (let i = 1; i < kierunki.length; i++) if (Math.abs(il(kierunki[i], kierunki[i - 1])) < Math.cos(20 * Math.PI / 180)) rozne++;
  assert.ok(rozne > 320, `sąsiednie ziarna ${rozne}`);
});

test('dysk fali: dwie fale rosną w swoich płaszczyznach przez cały lot', () => {
  const { w, kamera: k, poczatek } = scena();
  start(w, { ziarno: 0.4 });
  start(w, { ziarno: 0.8, L: 1700 });
  const druga = 4 * WIERSZY;
  const kierunek = (o) => w.dane.slice(o + 60, o + 63);
  w.klatka({ t: 10.16, kamera: k, poczatek });
  const a = kierunek(0), b = kierunek(druga);
  assert.notDeepEqual(a, b);
  for (const t of [0.25, 0.5, 0.8, 1, 1.29]) {
    const r1 = w.dane[53], r2 = w.dane[druga + 53];
    w.klatka({ t: 10 + t, kamera: k, poczatek });
    assert.ok(w.dane[53] > r1 && w.dane[druga + 53] > r2, 'obie fale się rozszerzają');
    assert.deepEqual(kierunek(0), a);
    assert.deepEqual(kierunek(druga), b);
  }
  w.klatka({ t: 10 + 1.29 * skalaCzasu(1700), kamera: k, poczatek });
  assert.deepEqual(kierunek(druga), b, 'większa fala zachowuje kierunek, gdy pierwsza już zgasła');
});

// ── KLEJ STRONY: przełącznik autorów, dryf, reset (autor-atrapa z kontraktu `docs/BRIEF-wybuch-reaktora.md`)
test('klej przy planecie: kula ognia hamuje, nie schodzi pod ziemię, a fala refrakcji wychodzi z jej środka', async () => {
  const { ObrazWybuchuReaktora } = await import('../src/gra/wnetrznosci/wybuchReaktora.js');
  const klatki = [], fale = [], L = [];
  class Atrapa { async przygotuj() {} start(w) { L.push({ ...w }); } klatka(k) { klatki.push(k.grunt && [...k.grunt]); } wyczysc() {} stats() { return { aktywne: 1 }; } }
  // Kula w (8e6, −3e6) sceny, początek fizyki 40 m nad gruntem na jej wschodnim brzegu, Słońce na wschodzie.
  const R = 1e6, teren = 200, u = { X: 8e6 + R + teren + 40, Y: -3e6 }, k = { x: 8e6, y: 3e6, R };
  const ok = { id: 3, model: { zRamy: (x, y, z, o) => { o[0] = x; o[1] = y; o[2] = z; return o; }, bodies: [{ vel: { x: -900, y: 600, z: 0 } }] } };
  const ctx = { u, uklad: { ladowanie: k, SUN: { x: 5e7, y: 3e6 } }, fiz: { gracz: ok, atmosfera: { rozbity: true, nad: 40, h: teren + 40, teren } }, okr3d: { grupa: new THREE.Group() }, impulsReaktora: (p) => fale.push([...p]) };
  const o = new ObrazWybuchuReaktora(ctx, { core: { cameraPersp: 'kamera' }, autorzy: [{ wartosc: 'a', etykieta: 'a', Klasa: Atrapa, pierscien: promienPierscienia, zycie: czasZycia }] });
  o.ustawWariant('a');
  o.detonacja(ok, 0, 0, 0, 1704, 10, 240);
  const w = L[0];
  assert.ok(w.opor > 0 && Math.abs(w.vx) < 1e-6 && w.vy > 200 && w.vy < 600, 'bez ruchu w dół, w poziomie wolniej');
  assert.ok(Math.abs(w.x + 40 - 0.3 * w.L) < 1, `środek 0,3 L nad gruntem: ${w.x + 40} / ${w.L}`);
  assert.deepEqual(fale[0], [w.x, w.y, w.z]);
  o.przedRenderem(10.5, { cel: [u.X, u.Y, 0] });
  const G = klatki.at(-1);
  assert.ok(Math.abs(G[0] - 1) < 1e-9 && Math.abs(G[3] + 40) < 1e-3 && G[6] > 0.99, 'pion, grunt 40 m niżej, pełny dzień');
  ctx.uklad.SUN.x = -5e7; o.przedRenderem(10.6, { cel: [u.X, u.Y, 0] }); assert.equal(klatki.at(-1)[6], 0, 'noc');
  ctx.fiz.atmosfera = null; o.przedRenderem(10.7, { cel: [u.X, u.Y, 0] }); assert.equal(klatki.at(-1), null, 'w próżni jak dawniej');
});

test('klej: zdarzenie idzie do wybranego autora, zmiana autora i barwy przejmuje trwające wybuchy, reset czyści', async () => {
  const { ObrazWybuchuReaktora, PRZELACZNIK_WYBUCHU_REAKTORA, PRZELACZNIK_BARWY_REAKTORA } = await import('../src/gra/wnetrznosci/wybuchReaktora.js');
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  class Atrapa {
    constructor({ rodzic }) { this.rodzic = rodzic; this.L = []; this.klatki = []; }
    async przygotuj() { this.gotowy = true; }
    start(w) { this.L.push({ ...w }); }
    klatka(k) { this.klatki.push({ t: k.t, poczatek: [...k.poczatek] }); }
    wyczysc() { this.L.length = 0; }
    stats() { return { aktywne: this.L.length }; }
  }
  const autor = (wartosc) => ({ wartosc, etykieta: wartosc, Klasa: Atrapa, pierscien: promienPierscienia, zycie: czasZycia });
  const fale = [], ctx = { u: { X: 1000, Y: 2000 }, okr3d: { grupa: new THREE.Group() }, impulsReaktora: (...a) => fale.push(a) };
  const o = new ObrazWybuchuReaktora(ctx, { core: { cameraPersp: 'kamera' }, autorzy: [autor('a'), autor('b')] });
  await o.start();
  assert.equal(o.aktywny, false, 'wariant dawny — nowy obraz nie bierze zdarzeń');
  o.ustawWariant('a');
  const ok = { id: 7, model: { zRamy: (x, y, z) => [x + 500, y, z], bodies: [{ vel: { x: 30, y: 0, z: 0 } }] } };
  o.detonacja(ok, 1, 2, 3, 600, 50, 102);
  const A = o.obrazy.get('a'), B = o.obrazy.get('b'), w = A.L[0];
  assert.deepEqual([w.x, w.y, w.z, w.vx, w.L, w.t0, w.paleta], [501, 2, 3, 30, 600, 50, 'pomaranczowy']);
  assert.ok(w.ziarno >= 0 && w.ziarno < 1);
  assert.equal(fale.length, 1); assert.equal(fale[0][4].L, 600); assert.ok(fale[0][4].pierscien(BL + 0.18, 600) > 700);
  o.przedRenderem(51, { cel: [1100, 2200, 5] });
  assert.equal(A.klatki.at(-1).t, 51); assert.deepEqual(A.klatki.at(-1).poczatek, [100, 200, 5]);
  o.zamroz(0.25); o.przedRenderem(58, { cel: [1100, 2200, 5] }); assert.equal(A.klatki.at(-1).t, 50.25); o.zamroz(null);
  o.ustawBarwe('zielony'); assert.equal(A.L.length, 1); assert.equal(A.L[0].paleta, 'zielony');
  o.ustawWariant('b'); assert.equal(A.L.length, 0); assert.equal(B.L[0].t0, 50); assert.equal(B.L[0].ziarno, w.ziarno); assert.equal(B.L[0].paleta, 'zielony');
  o.poResecie(); assert.equal(o.stan().length + B.L.length, 0);
  ctx.fiz={gracz:ok,atmosfera:{rozbity:true}};
  o.detonacja(ok,1,2,3,1704,60,240);
  assert.ok(B.L[0].L<400 && B.L[0].vx<30);
  assert.equal(fale.at(-1)[2],240,'zasięg fali odłamków pozostaje bez zmian');
  o.detonacja({...ok,id:8},1,2,3,1704,60,240);
  assert.equal(B.L[1].L,1704,'bez skalowania innych okrętów');
  o.poResecie();
  const R = utworzRejestr();
  assert.equal(R.dodaj({ ...PRZELACZNIK_WYBUCHU_REAKTORA }), 'fable'); assert.equal(R.dodaj({ ...PRZELACZNIK_BARWY_REAKTORA }), 'pomaranczowy');
  assert.ok([PRZELACZNIK_WYBUCHU_REAKTORA, PRZELACZNIK_BARWY_REAKTORA].every((p) => p.tryb === 'naZywo'));
  assert.deepEqual(PRZELACZNIK_BARWY_REAKTORA.opcje.map((q) => q.wartosc), [...NAZWY_PALET]);
});
