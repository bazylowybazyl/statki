// Nowa gra — OBRAZ TARCZ 3D (`src/3d/shield/shieldPool3D.js`, `plytkiTarczy3D.js`): płytki-heksy na powierzchni pola
// z kształtu rdzenia (ta sama tablica co test trafień), liczba płytek w pojemności slotu, deterministyczność; WGSL
// materiałów płytek i iskier budowany w Node (bez GPU): limity wiązań (storage, uniformy), bez `pow`, stałe nazwy bloków,
// czas budowy; dawna pula (`shieldPool.js`) bez zmian — jej testy (`tests/shieldPool.test.mjs`) zostają osobno.
// node --test tests/tarczeObraz.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';

const saDane = existsSync('assets/statki-szkielet/pancernik-tn/rzadki/plyty.json');
const BEZ = saDane ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

async function daneModelu(k) {
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu: dm } = await import('../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const p = plikiModelu(k), f = (u) => '.' + u;
  const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  return dm(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))),
    { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa });
}

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildRender(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
  const t0 = performance.now();
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader, ms: performance.now() - t0 };
}
const count = (s, re) => (s.match(re) || []).length;

test('płytki: na powierzchni pola, w pojemności slotu, heksy o bokach ~odstęp / √3, deterministyczne', BEZ, async () => {
  const { ksztaltTarczy, polePunktu, binPunktu } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const { plytkiTarczy, PLYTKA_FLOAT } = await import('../src/3d/shield/plytkiTarczy3D.js');
  const { POJEMNOSC_3D } = await import('../src/3d/shield/shieldPool3D.js');
  for (const k of ['atlas', 'bellator', 'iron-skull']) {
    const K = ksztaltTarczy(await daneModelu(k));
    const P = plytkiTarczy(K, POJEMNOSC_3D);
    assert.ok(P.n > POJEMNOSC_3D * 0.6 && P.n <= POJEMNOSC_3D, `${k}: płytek ${P.n}`);
    let krawSum = 0, nKraw = 0, osie = new Set();
    for (let i = 0; i < P.n; i++) {
      const o = i * PLYTKA_FLOAT, D = P.dane;
      assert.ok(Math.abs(polePunktu(K, D[o], D[o + 1], D[o + 2])) < 1e-3, `${k}: środek płytki ${i} na powierzchni`);
      assert.equal(D[o + 3], binPunktu(K, D[o], D[o + 1], D[o + 2]), 'bin przebicia płytki');
      assert.ok(Math.abs(Math.hypot(D[o + 4], D[o + 5], D[o + 6]) - 1) < 1e-4, 'normalna jednostkowa');
      assert.ok(D[o + 7] >= 0 && D[o + 7] < 1, 'ziarno');
      let m = 0; for (let q = 1; q < 3; q++) if (Math.abs(D[o + 4 + q]) > Math.abs(D[o + 4 + m])) m = q;
      osie.add(m * 2 + (D[o + 4 + m] < 0 ? 1 : 0));
      for (let c = 0; c < 6; c++) {
        const a = o + 8 + c * 4, b = o + 8 + ((c + 1) % 6) * 4;
        krawSum += Math.hypot(D[a] - D[b], D[a + 1] - D[b + 1], D[a + 2] - D[b + 2]); nKraw++;
      }
    }
    const kr = krawSum / nKraw;
    assert.ok(Math.abs(kr - P.h / Math.sqrt(3)) < P.h * 0.15, `${k}: bok heksa ${kr.toFixed(1)} przy odstępie ${P.h.toFixed(1)}`);
    assert.equal(osie.size, 6, `${k}: płytki z sześciu stron pola (góra, dół, burty, dziób, rufa)`);
    const P2 = plytkiTarczy(K, POJEMNOSC_3D);
    assert.equal(P2.n, P.n); assert.deepEqual(Array.from(P2.dane.subarray(0, 4096)), Array.from(P.dane.subarray(0, 4096)));
  }
});

test('WGSL płytek i iskier: buduje się, limity wiązań, bez pow, stałe nazwy bloków, czas budowy', async () => {
  const { ShieldPool3D, SLOTY_3D, SLOT_3D_VEC4, TRAFIEN_SLOTU } = await import('../src/3d/shield/shieldPool3D.js');
  const pula = new ShieldPool3D();
  const p = buildRender(pula.mesh), s = buildRender(pula.iskryMesh);
  for (const [n, r] of [['płytki', p], ['iskry', s]]) {
    assert.ok(count(r.vertex, /var<storage/g) <= 8, `${n}: storage ≤ 8`);
    assert.ok(count(r.vertex, /var<uniform>/g) <= 12 && count(r.fragment, /var<uniform>/g) <= 12, `${n}: uniformy ≤ 12`);
    assert.ok(!/\bpow\(/.test(r.vertex + r.fragment), `${n}: bez pow (ujemna podstawa = NaN)`);
    assert.ok(r.ms < 2000, `${n}: budowa ${r.ms.toFixed(0)} ms`);
  }
  assert.ok(/tarcze3dSloty/.test(p.vertex) && /tarcze3dTrafienia/.test(p.vertex) && /tarcze3dAktywne/.test(p.vertex), 'stałe nazwy bloków');
  assert.equal(pula.slotData.length, SLOTY_3D * SLOT_3D_VEC4);
  assert.equal(pula.trafData.length, SLOTY_3D * TRAFIEN_SLOTU * 2);
  // te same grafy → ten sam kod (drugi egzemplarz puli — klucz programu)
  const p2 = buildRender(new ShieldPool3D().mesh);
  assert.equal(p2.fragment, p.fragment);
  // wektory uniformów od zer (pułapka 46: w = 1 przeżywa kompilację)
  for (const v of pula.slotData) assert.equal(v.w, 0);
});

test('pula: model raz, aktywne sloty → liczba instancji, iskry w pierścieniu z zakresami wysyłki', BEZ, async () => {
  const { ShieldPool3D, POJEMNOSC_3D, ISKRY_3D, ISKRA_3D_FLOAT } = await import('../src/3d/shield/shieldPool3D.js');
  const { ksztaltTarczy } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const pula = new ShieldPool3D();
  const K = ksztaltTarczy(await daneModelu('bellator'));
  const w = pula.zarejestrujModel(K);
  assert.equal(pula.zarejestrujModel(K), w, 'model raz');
  pula.ustawAktywne(new Int32Array([3, 7]), 2);
  assert.equal(pula.mesh.geometry.instanceCount, 2 * POJEMNOSC_3D);
  assert.equal(pula.aktData[1].x, 7);
  pula.ustawAktywne(new Int32Array(0), 0);
  assert.equal(pula.mesh.visible, false, 'bez aktywnych slotów — bez rysunku');
  for (let i = 0; i < ISKRY_3D + 5; i++) pula.dodajIskre(1, 2, 3, 0, 0, 0, 1, 0.5, 0, 1, 1, 1);
  pula.wyslijIskry(true);
  assert.equal(pula.iskryBufor.updateRanges[0].count, ISKRY_3D * ISKRA_3D_FLOAT, 'pierścień przepełniony — cały');
  pula.dodajIskre(1, 2, 3, 0, 0, 0, 1, 0.5, 0, 1, 1, 1);
  pula.wyslijIskry(true);
  assert.deepEqual([pula.iskryBufor.updateRanges[0].start, pula.iskryBufor.updateRanges[0].count], [5 * ISKRA_3D_FLOAT, ISKRA_3D_FLOAT]);
});

test('sąsiedzi płytek (siatka fali i ciała miękkiego dawnej puli na polu 3D): ~6 w 3D, symetryczni, szew obszarów osi bez podwójnych płytek', BEZ, async () => {
  const { ksztaltTarczy } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const { plytkiTarczy, sasiedziPlytek, PLYTKA_FLOAT } = await import('../src/3d/shield/plytkiTarczy3D.js');
  const { POJEMNOSC_3D } = await import('../src/3d/shield/shieldPool3D.js');
  for (const k of ['atlas', 'bellator']) {
    const K = ksztaltTarczy(await daneModelu(k));
    const P = plytkiTarczy(K, POJEMNOSC_3D), D = P.dane, F = PLYTKA_FLOAT;
    assert.ok(P.usunieteNaSzwie > 0, `${k}: szew obszarów osi przerzedzony`);
    const nb = sasiedziPlytek(D, P.n, P.h, POJEMNOSC_3D);
    let suma = 0, sym = 0, dmin = Infinity;
    for (let i = 0; i < P.n; i++) for (let q = 0; q < 6; q++) {
      const j = nb[i * 6 + q];
      if (j < 0) continue;
      suma++;
      dmin = Math.min(dmin, Math.hypot(D[i * F] - D[j * F], D[i * F + 1] - D[j * F + 1], D[i * F + 2] - D[j * F + 2]));
      for (let r = 0; r < 6; r++) if (nb[j * 6 + r] === i) { sym++; break; }
    }
    assert.ok(suma / P.n > 5.5, `${k}: średnio ${(suma / P.n).toFixed(2)} sąsiadów`);
    assert.ok(sym / suma > 0.98, `${k}: symetria ${(sym / suma).toFixed(3)}`);
    assert.ok(dmin > 0.55 * P.h, `${k}: najbliższe płytki ${(dmin / P.h).toFixed(2)} × odstęp (bez podwójnych na szwie)`);
    for (let i = 0; i < P.n; i++) { const t = D[i * F + 11]; assert.ok(t >= 0 && t <= 1, 'czoło rozruchu t w [0, 1]'); }
    for (let i = P.n * 6; i < POJEMNOSC_3D * 6; i++) assert.equal(nb[i], -1);
  }
});

test('WGSL tarcz dawnych (port `shieldPool.js` na pole 3D): kernele ≤ 8 buforów storage, uniformy ≤ 12, bez pow, stałe nazwy bloków', async () => {
  const { ShieldPool3D } = await import('../src/3d/shield/shieldPool3D.js');
  const { PulaTarczDawnych3D, SLOT_D_VEC4 } = await import('../src/3d/shield/tarczaDawna3D.js');
  const uproszczona = new ShieldPool3D();
  const pula = new PulaTarczDawnych3D(uproszczona.tilesB, uproszczona.dziuryB);
  for (const m of [pula.mesh, pula.distMesh, pula.glowMesh, pula.fieldMesh, pula.fieldDistMesh, pula.sparkMesh]) {
    const r = buildRender(m);
    assert.ok(count(r.vertex, /var<storage/g) <= 8, `${m.name}: storage ≤ 8`);
    assert.ok(count(r.vertex, /var<uniform>/g) <= 12 && count(r.fragment, /var<uniform>/g) <= 12, `${m.name}: uniformy ≤ 12`);
    assert.ok(!/\bpow\(/.test(r.vertex + r.fragment), `${m.name}: bez pow`);
    assert.ok(r.ms < 3000, `${m.name}: budowa ${r.ms.toFixed(0)} ms`);
  }
  assert.ok(/tarczeDawneSloty/.test(buildRender(pula.mesh).vertex), 'stała nazwa bloku slotów');
  for (const k of pula.kernels) {
    const b = renderer.backend.createNodeBuilder(k, renderer);
    b.build();
    assert.ok(count(b.computeShader, /var<storage/g) <= 8, 'kernel: storage ≤ 8');
    assert.ok(!/\bpow\(/.test(b.computeShader), 'kernel bez pow');
  }
  assert.equal(pula.slotData.length, 12 * SLOT_D_VEC4);
  for (const v of pula.slotData) assert.equal(v.w, 0);
  // poświata na pancerzu tylko od strony patrzącego (mnożenie się składa — dwie warstwy pola mnożyły tło)
  assert.equal(pula.glowMaterial.side, THREE.FrontSide);
});

test('przydział slotów (dawne priorytety): wolny slot, gracz i pole pokazane pierwsze, zapas × 1,5, ochrona świeżo obudzonych, bez wypierania w kółko', async () => {
  const { wybierzSlot, wagaSlotu, moznaPrzydzielic, PRIORYTET_SLOTOW: P } = await import('../src/gra/tarcze/sloty.js');
  const rek = (o) => ({ gracz: false, show: 0, naEkranie: true, rPx: 100, budzonyT: 0, slotT: 0, pekT: -1, pekKoniec: -1, ...o });
  const pula = new Array(3).fill(null);
  assert.equal(wybierzSlot(pula, rek(), 10), 0, 'wolny slot');
  assert.equal(moznaPrzydzielic(rek({ rPx: 5 })), false, 'za mała na ekranie');
  assert.equal(moznaPrzydzielic(rek({ naEkranie: false })), false, 'poza kadrem');
  assert.equal(moznaPrzydzielic(rek({ rPx: 5, gracz: true })), true, 'gracz zawsze (w kadrze)');
  // pełna pula: trzy tarcze obudzone 2 s temu
  const A = rek({ rPx: 100, budzonyT: 8 }), B = rek({ rPx: 60, budzonyT: 8 }), C = rek({ rPx: 300, budzonyT: 8 });
  const pelna = [A, B, C];
  assert.equal(wybierzSlot(pelna, rek({ rPx: 25, budzonyT: 10 }), 10), -1, 'kandydat za lekki (B: 60 / (1 + 2 s) × 1,5 = 30)');
  assert.equal(wybierzSlot(pelna, rek({ rPx: 200, budzonyT: 10 }), 10), 1, 'wypiera najlżejszą (B)');
  B.budzonyT = 9.8;
  assert.notEqual(wybierzSlot(pelna, rek({ rPx: 400, budzonyT: 10 }), 10), 1, 'świeżo obudzona chroniona');
  B.budzonyT = 8; B.slotT = 9.7;
  assert.notEqual(wybierzSlot(pelna, rek({ rPx: 400, budzonyT: 10 }), 10), 1, 'świeżo przydzielona chroniona');
  B.slotT = 0; B.pekT = 9; B.pekKoniec = 11;
  assert.notEqual(wybierzSlot(pelna, rek({ rPx: 400, budzonyT: 10 }), 10, true), 1, 'pękająca chroniona nawet przy wymuszeniu');
  B.pekT = -1;
  // gracz i pole pokazane wypierają zwykłe tarcze, zwykła nie wypiera gracza
  assert.ok(wagaSlotu(rek({ gracz: true, rPx: 10 }), 10) > wagaSlotu(rek({ rPx: 1e4 }), 10));
  const zGraczem = [rek({ gracz: true, rPx: 10, budzonyT: 0 }), rek({ show: 1, rPx: 10, budzonyT: 0 }), rek({ rPx: 50, budzonyT: 0 })];
  assert.equal(wybierzSlot(zGraczem, rek({ rPx: 1e4, budzonyT: 10 }), 10), 2, 'gracz i pole pokazane zostają');
  assert.ok(P.przydzialyNaKlatke === 3 && P.minPx === 9 && P.zapas === 1.5, 'dawne liczby (shield3D.js)');
  // 13 tarcz obudzonych na 12 slotów: symulacja klatek — trzynasta nie wypiera w kółko (bez zerowania stanu co klatkę)
  const sloty = new Array(12).fill(null), wszystkie = [];
  for (let i = 0; i < 13; i++) wszystkie.push(rek({ rPx: 80 + i, budzonyT: 0, slot: -1 }));
  let przydzialy = 0;
  for (let kl = 0; kl < 240; kl++) {
    const t = kl / 60;
    let budzet = P.przydzialyNaKlatke;
    for (const r of wszystkie) {
      if (kl % 7 === 0) r.budzonyT = t;          // wszystkie stale trafiane
      if (r.slot >= 0 || budzet <= 0) continue;
      const s = wybierzSlot(sloty, r, t);
      if (s < 0) continue;
      if (sloty[s]) sloty[s].slot = -1;
      sloty[s] = r; r.slot = s; r.slotT = t; budzet--; przydzialy++;
    }
  }
  assert.ok(przydzialy <= 13, `przydziałów w 4 s: ${przydzialy} (dawniej co klatkę)`);
});
