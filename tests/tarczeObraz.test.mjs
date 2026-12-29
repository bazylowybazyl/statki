// Nowa gra — OBRAZ TARCZ 3D (`src/3d/shield/shieldPool3D.js`, `plytkiTarczy3D.js`): płytki-heksy na powierzchni pola
// z kształtu rdzenia (ta sama tablica co test trafień), liczba płytek w pojemności slotu, deterministyczność; WGSL
// materiałów płytek i iskier budowany w Node (bez GPU): limity wiązań (storage, uniformy), bez `pow`, stałe nazwy bloków,
// czas budowy; dawna pula (`shieldPool.js`) bez zmian — jej testy (`tests/shieldPool.test.mjs`) zostają osobno.
// node --test tests/tarczeObraz.test.mjs
import './helpers/bezKarty.mjs';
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
  const { POJEMNOSC_3D, MODELE_3D } = await import('../src/3d/shield/shieldPool3D.js');
  const { TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const modele = Object.keys(TARCZE_MODELI).filter((k) => TARCZE_MODELI[k]);
  assert.ok(modele.length <= MODELE_3D, 'wszystkie modele z tarczą mieszczą się w puli');
  for (const k of modele) {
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

// Iskry tarczy nie zawijają się do środka okrętu (zgłoszenie użytkownika 2026-12-26, Bellator). Kernel dociągał je do pola po
// promieniu ze środka: na płaskim polu rój z rufy przelatywał nad kadłubem i zbierał się nad środkiem, tym szybciej, im więcej klatek.
const dl = (a) => Math.hypot(a[0], a[1], a[2]);
async function trafieniaPola(k) {
  const { ksztaltTarczy, punktPowierzchni, normalnaPola } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const K = ksztaltTarczy(await daneModelu(k)), T = [];
  for (let i = 0; i < 60; i++) {
    const az = i * 2.39996, z = ((i * 7) % 60) / 30 - 1, r = Math.sqrt(1 - z * z), P = [0, 0, 0], N = [0, 0, 0];
    punktPowierzchni(K, Math.cos(az) * r * K.e[0], Math.sin(az) * r * K.e[1], z * K.e[2], P); normalnaPola(K, P[0], P[1], P[2], N);
    const u = Math.abs(N[2]) < 0.9 ? [N[1], -N[0], 0] : [0, N[2], -N[1]], l = dl(u); for (let q = 0; q < 3; q++) u[q] /= l;
    T.push({ P, N, u, w: [N[1] * u[2] - N[2] * u[1], N[2] * u[0] - N[0] * u[2], N[0] * u[1] - N[1] * u[0]] });
  }
  return { K, T };
}

test('iskry tarczy (jak w starej grze): suną od trafienia z zadaną prędkością, na polu, tak samo przy 30 i 240 klatkach', BEZ, async () => {
  const { krokIskryPola, polePunktu, ISKRA_POLA } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  for (const k of ['bellator', 'atlas', 'custos']) {
    const { K, T } = await trafieniaPola(k);
    for (const { P, N, u, w } of T) for (const v0 of [0, 90, 260]) {
      const S = [0, 0, 0]; let zadana = 0;
      for (const kl of [30, 240]) for (let a = 0; a < 6; a++) {
        const c = Math.cos(a * Math.PI / 3) * v0, s = Math.sin(a * Math.PI / 3) * v0, p = P.map((x, q) => x + N[q] * 2), v = u.map((x, q) => x * c + w[q] * s);
        zadana = 0;
        for (let i = 0; i < kl * 0.6; i++) { zadana += dl(v) / kl; krokIskryPola(K, p, v, 1 / kl); }
        const d = Math.hypot(p[0] - P[0], p[1] - P[1], p[2] - P[2]);
        assert.ok(d <= 1.1 * zadana + 5, `${k}, ${kl} kl/s: iskra uciekła na ${d.toFixed(0)} j. zamiast ${zadana.toFixed(0)}`);
        assert.ok(Math.abs(polePunktu(K, p[0], p[1], p[2])) * Math.min(...K.e) < 6, `${k}: iskra zeszła z pola`);
        assert.ok(Math.abs(dl(v) - v0 * Math.exp(-0.6 * ISKRA_POLA.opor)) < 0.02 * v0 + 1e-6, `${k}: prędkość iskry`);
        for (let q = 0; q < 3; q++) S[q] += (p[q] - P[q]) / 12;
      }
      assert.ok(dl(S) <= 0.75 * zadana + 5, `${k}: rój iskier odjeżdża w jedną stronę o ${dl(S).toFixed(0)} j. przy drodze ${zadana.toFixed(0)}`);
    }
  }
});

test('iskry tarczy (wygląd uproszczony): tor trzyma się pola, nie wchodzi w kadłub', BEZ, async () => {
  const { ObrazTarcz } = await import('../src/gra/tarcze/obraz.js');
  const { polePunktu, normalnaPola, PLAT_POLA } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const { K, T } = await trafieniaPola('bellator');
  let los = 1;
  const I = [], G = [0, 0, 0], obraz = { czas: 0, dawny: false, stat: { trafienia: 0, iskry: 0 }, los: () => (los = (los * 16807) % 2147483647) / 2147483647,
    _plat: new Float32Array(PLAT_POLA), _luk: new Float64Array(3), _przydziel: () => 0, _swiatlo() {}, pula: { dodajIskre: (...a) => I.push(a) },
    _rekord: () => ({ traf: new Float64Array(96), glowa: 0, ostPunkt: [0, 0, 0], slot: 0, epoka: 1 }) };
  for (const { P, N } of T) for (const kl of [0, 1, 2]) ObrazTarcz.prototype._trafienie.call(obraz, { tarcza: { K } }, [1, ...P, ...N, 850, kl, 0, 0, ...P, 1], 0);
  let wKadlubie = 0;
  for (const [x, y, z, vx, vy, vz, , zycie, , , , , ox, oy, oz, tLuk] of I) for (const t of [zycie / 2, zycie]) {
    const s = Math.min(t, tLuk), m = s * (2 * t - s), p = [x + vx * t + ox * m, y + vy * t + oy * m, z + vz * t + oz * m], f = polePunktu(K, ...p);
    if (f >= 0) continue;
    normalnaPola(K, p[0], p[1], p[2], G);
    if (polePunktu(K, p[0] + G[0] * K.odstep, p[1] + G[1] * K.odstep, p[2] + G[2] * K.odstep) < 0) wKadlubie++;   // głębiej niż odstęp pola od kadłuba
  }
  assert.ok(I.length > 2000 && wKadlubie / (2 * I.length) < 0.02, `${wKadlubie} z ${2 * I.length} położeń iskier w kadłubie`);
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

test('przydział (prawdziwa ścieżka `przydzielSlot`): kandydat bez obudzenia nie wypiera po ustaniu ostrzału; gracz i pole pokazane — pierwszeństwo bezwzględne', async () => {
  const { utworzPuleSlotow, przydzielSlot, zwolnijSlot, dziennikWyparc, PRIORYTET_SLOTOW: PR } = await import('../src/gra/tarcze/sloty.js');
  const rek = (id, o) => ({ ok: { id }, slot: -1, gracz: false, show: 0, naEkranie: true, rPx: 25 + (id % 5), budzonyT: -1e9, slotT: -1e9, pekT: -1, pekKoniec: -1, ...o });
  // 13 tarcz trafianych przez 4 s (co 0,12 s każda), potem 5 s ciszy — pętla budzenia co klatkę jak w obrazie (`obudz` = false)
  const P = utworzPuleSlotow(12), L = [];
  for (let i = 0; i < 13; i++) L.push(rek(i));
  const klatka = (t, trafiane) => {
    for (const r of L) {
      if (trafiane && Math.floor(t / 0.12) !== Math.floor((t - 1 / 60) / 0.12)) przydzielSlot(P, r, t, false, true);   // trafienie: budzi
      if (r.slot < 0 && t - r.budzonyT < 4.5) przydzielSlot(P, r, t, false, false);                                       // pętla budzenia
    }
    P.przydzialyKlatki = 0;
  };
  for (let k = 0; k < 240; k++) klatka(k / 60, true);
  const poOstrzale = P.wyparte;
  for (let k = 240; k < 540; k++) klatka(k / 60, false);
  assert.equal(P.wyparte - poOstrzale, 0, `wyparcia po ustaniu ostrzału: ${P.wyparte - poOstrzale} (${JSON.stringify(dziennikWyparc(P).slice(-2))})`);
  // gracz: wszystkie sloty świeżo trafiane (chronione), limit klatki zużyty — gracz i tak dostaje slot
  const Q = utworzPuleSlotow(4);
  for (let i = 0; i < 4; i++) przydzielSlot(Q, rek(100 + i, { rPx: 400 }), 10, false, true);
  Q.przydzialyKlatki = PR.przydzialyNaKlatke;
  const g = rek(1, { gracz: true, rPx: 20 });
  assert.ok(przydzielSlot(Q, g, 10.1, false, true) >= 0, 'gracz dostaje slot mimo ochrony i limitu');
  const p = rek(2, { show: 1, rPx: 20 });
  assert.ok(przydzielSlot(Q, p, 10.1, false, true) >= 0, 'pole pokazane też');
  assert.ok(Q.slotRek.includes(g), 'gracz nie wyparty przez pole pokazane');
  // pękająca tarcza nie jest wypierana nawet przez gracza
  const R = utworzPuleSlotow(1), pek = rek(3, { pekT: 10, pekKoniec: 12 });
  przydzielSlot(R, pek, 10, true, true);
  assert.equal(przydzielSlot(R, rek(4, { gracz: true }), 10.5, false, true), -1);
  assert.equal(zwolnijSlot(R, pek), 0); assert.equal(R.slotRek[0], null);
  assert.equal(P.dz.length, 24, 'dziennik — stały pierścień rekordów');
});

test('iskry: łuk żywych po zawinięciu pierścienia i przy przepełnieniu rejestru zgłoszeń (bez gubienia żywych iskier)', async () => {
  const { ShieldPool3D } = await import('../src/3d/shield/shieldPool3D.js');
  const { PulaTarczDawnych3D, DAWNA_ISKRY: N } = await import('../src/3d/shield/tarczaDawna3D.js');
  const u = new ShieldPool3D(), d = new PulaTarczDawnych3D(u.tilesB, u.dziuryB);
  const zglos = (n, koniec) => d.iskry(0, 0, 0, 0, 0, 0, 1, n, 1, 2, 0.5, 1, 0.2, 1, 1, 1, koniec);
  zglos(100, 5);
  assert.equal(d.zakresIskier(1), 100);
  assert.equal(d.zakresIskier(6), 0, 'wszystkie zgasły');
  // najstarsze żywe zgłoszenie od indeksu 100, potem ponad N iskier — łuk = cała pula
  zglos(100, 50);
  for (let i = 0; i < 9; i++) zglos(N >> 3, 50);
  assert.equal(d.zakresIskier(10), N, 'po obiegu pierścienia — cała pula');
  // przepełnienie rejestru (512 zgłoszeń): łuk nie krótszy niż liczba żywych iskier
  const e = new PulaTarczDawnych3D(u.tilesB, u.dziuryB);
  for (let i = 0; i < 600; i++) { e.iskry(0, 0, 0, 0, 0, 0, 1, 10, 1, 2, 0.5, 1, 0.2, 1, 1, 1, 50); if (i % 40 === 39) e.zatwierdzIskry(0); }   // ≤ 48 zgłoszeń na klatkę
  assert.equal(e.zakresIskier(10), 6000, 'rejestr pełny — dwa najstarsze łączone');
});

test('WGSL tarcz dawnych: ziarno płytki 0…1 (bez × 6151), DIST tylko z przodu, czasza instancjonowana', async () => {
  const { ShieldPool3D } = await import('../src/3d/shield/shieldPool3D.js');
  const { PulaTarczDawnych3D } = await import('../src/3d/shield/tarczaDawna3D.js');
  const u = new ShieldPool3D(), pula = new PulaTarczDawnych3D(u.tilesB, u.dziuryB);
  const kod = [pula.mesh, pula.distMesh, pula.glowMesh].map((m) => { const r = buildRender(m); return r.vertex + r.fragment; }).join('\n');
  const kernele = pula.kernels.map((k) => { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); return b.computeShader; }).join('\n');
  assert.ok(!/6151/.test(kod + kernele), 'ziarno bez mnożnika');
  assert.ok(/tdPrzod/.test(buildRender(pula.distMesh).vertex), 'DIST: płytki zwrócone do kamery');
  assert.ok(!/tdPrzod/.test(buildRender(pula.mesh).vertex), 'rysunek płytek bez warunku przodu');
  pula.ustawAktywne(new Int32Array([0, 5]), 2, true);
  assert.equal(pula.fieldMesh.geometry.isInstancedBufferGeometry, true);
  assert.equal(pula.fieldMesh.geometry.instanceCount, 2);
  assert.equal(pula.fieldMesh.count, 1, 'Mesh.count = 1 (uuid siatki poza kluczem materiału)');
  assert.equal(pula.fieldDistMesh.geometry, pula.fieldMesh.geometry);
});
