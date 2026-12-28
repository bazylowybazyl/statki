// Światło odbite na dużym mieście (`dema/swiatlo-odbite/`): koszt nie rośnie z miastem, a wynik zostaje ten sam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { NC, NS, NV, OC, ODJAZD, OV, POZIOMOW, SONDY, WIDOKI_POZIOMU, WOKSELE, kaskada, obrotKuli, polozenie, poziomDoUlozenia } from '../dema/swiatlo-odbite/siatka.js';

const A = atrapaGpu();
A.device.limits.maxStorageBufferBindingSize = A.device.limits.maxBufferSize = 2 ** 31;
A.device.features = new Set(['core-features-and-limits']);      // jak prawdziwa karta: bez tego three deklaruje głębię w trybie zgodności
const T = await import('three/tsl'), THREE = await import('three/webgpu'), { utworzSwiatlo } = await import('../dema/swiatlo-odbite/swiatlo.js'), { utworzBudynkiKostek, utworzOdswiezanieSzyb } = await import('../dema/swiatlo-odbite/budynkiKostek.js');
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();
const S = utworzSwiatlo({ maksPikseli: 4096 }), { U, B } = S, dane = (b) => b.value.array, gotowe = new Map();
function kernel(k, lustra = new Map()) {
  if (!gotowe.has(k)) { S.licz(renderer, k, 64); const q = srodowisko(renderer, k, lustra); gotowe.set(k, [tlumacz(q.kod), q.O, q.kod]); }
  return gotowe.get(k);
}
const biegnij = (n, od, ile) => { const [f, O] = kernel(S.Q[n]); for (let i = od; i < od + ile; i++) f(i, O); };
/** Światło, które materiał liścia bierze wprost z sond. */
function kernelKorony() {
  const P = T.uniform(new THREE.Vector3()), wyn = T.storage(new THREE.StorageBufferAttribute(new Float32Array(4), 4), 'vec4', 1).setName('probaKorony');
  const k = T.Fn(() => { wyn.element(T.uint(0)).assign(T.vec4(S.zSamychSond(P, T.vec3(0, 0, -1), 'kK'), 1)); })().compute(1, [1]);
  renderer.compute(k); const q = srodowisko(renderer, k, new Map()), f = tlumacz(q.kod); return (p) => { P.value.set(...p); f(0, q.O); return wyn.value.array[1]; };
}
const m16 = (v) => ((v % 16) + 16) % 16;

test('rytm: najdrobniejszy poziom odświeża się często, najgrubszy rzadko, a szybka kamera żadnego nie głodzi', () => {
  const przejazd = (kmh, klatek) => {
    const poziomy = Array(POZIOMOW).fill(null), brudne = Array(POZIOMOW).fill(false), ile = Array(POZIOMOW).fill(0), daleko = Array(POZIOMOW).fill(0);
    let nowa = null, zostalo = 0;
    for (let k = 0; k < klatek; k++) {
      const x = k * kmh / 3.6 / 60;
      if (!nowa) { const lv = poziomDoUlozenia(poziomy, brudne, x, 0, 0.5); if (lv >= 0) { nowa = { lv, x, y: 0, bok: 0.5 }; zostalo = WIDOKI_POZIOMU[lv][1]; } }
      if (nowa) { zostalo -= 2; if (zostalo <= 0) { poziomy[nowa.lv] = nowa; ile[nowa.lv]++; nowa = null; } }
      if (k > 200) poziomy.forEach((p, lv) => { daleko[lv] = Math.max(daleko[lv], (x - p.x) / (0.5 * WOKSELE.SKALA[lv])); });
    }
    return { ile, daleko };
  };
  const wolno = przejazd(108, 7200);      // 30 m/s przez 2 minuty
  assert.ok(wolno.ile[0] > 8 * wolno.ile[2], `${wolno.ile}`);
  const widokow = wolno.ile.reduce((s, n, lv) => s + n * WIDOKI_POZIOMU[lv][1], 0) / (3600 / 20);
  assert.ok(widokow < 40, `${widokow} widoków na 20 m zamiast 59`);
  // 150 m/s: grube poziomy trzymają kamerę blisko środka, a najdrobniejszy spóźnia się mniej niż przy układaniu wszystkich razem (59 widoków po 2 na klatkę)
  const szybko = przejazd(540, 3600), bardzo = przejazd(1440, 3600), razem = 2 * Math.ceil(59 / 2) * 150 / 60 / 0.5;
  assert.ok(szybko.daleko[1] < 80 && szybko.daleko[2] < 60 && szybko.daleko[0] < 0.9 * razem, `${szybko.daleko} wobec ${razem}`);
  assert.ok(bardzo.daleko[2] < 128, `400 m/s: najgrubszy dalej obejmuje kamerę, ${bardzo.daleko}`);
  assert.equal(poziomDoUlozenia([{ x: 0, y: 0, bok: 1 }, { x: 0, y: 0, bok: 1 }, { x: 0, y: 0, bok: 1 }], [false, false, true], 0, 0, 1), 2);
  assert.equal(poziomDoUlozenia([{ x: 0, y: 0, bok: 1 }, { x: 0, y: 0, bok: 1 }, { x: 0, y: 0, bok: 1 }], [false, false, false], 0, 0, 2), 0);
  assert.equal(ODJAZD.length, POZIOMOW);
});

test('siatka: poziom powstaje obok i podmienia się sam, reszta zostaje nietknięta', () => {
  polozenie(0, 0, 1).forEach((p, lv) => { S.ustawPoziom(0, lv, p); S.ustawPoziom(7, lv, p); });
  for (const b of [B.rad, B.cegly]) dane(b).fill(7);
  U.przod.value = 0; U.tyl.value = 0 ^ 1 << 1;      // układa się poziom 1
  const n = S.zakres(1);
  assert.equal(n, OV[2] - OV[1]);
  for (const i of [0, 1000, n - 1]) biegnij('czysc', i, 1);
  biegnij('czysc', n, 3);      // wątki za zakresem nic nie robią
  const r = dane(B.rad), c = dane(B.cegly);
  assert.ok(r[NV + OV[1]] === 0 && r[NV + OV[1] + 1000] === 0 && r[NV + OV[2] - 1] === 0, 'nowy zestaw poziomu 1 jest czysty');
  assert.ok(r[OV[1]] === 7 && r[NV + OV[2]] === 7 && r[NV + OV[1] - 1] === 7 && r[NV] === 7, 'inne poziomy i zestaw w użyciu zostają');
  assert.ok(c[NC + OC[1]] === 0 && c[OC[1]] === 7 && c[NC + OC[2]] === 7);
  S.zakres(null); assert.equal(U.doV.value, NV);
  U.przod.value = 0; U.tyl.value = 7; dane(B.rad).fill(0); dane(B.cegly).fill(0);
});

// — ziemia i dom 12 × 12 × 20 m z normalnymi; siatka i sondy jak w demie
const BOK = 1, POZ = polozenie(0, 0, BOK), okta = (n) => { const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let x = n[0] / s, y = n[1] / s; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return [x, y]; };
const powierzchnie = [];
function postaw(x, y, z, n, barwa = [16, 32, 16]) {
  POZ.forEach((p, lv) => {
    const c = [x, y, z].map((v, a) => Math.floor((v - n[a] * 0.3 * p[3] - p[a]) / p[3]));
    if (Math.min(...c) < 0 || c[0] > 255 || c[1] > 255 || c[2] >= WOKSELE.WYS[lv]) return;
    const i = c[0] + c[1] * 256 + c[2] * 65536 + OV[lv], o = okta(n).map((v) => Math.round((v * 0.5 + 0.5) * 255));
    dane(B.mat)[i] = (o[0] | o[1] << 8 | barwa[0] << 16 | barwa[1] << 21 | barwa[2] << 27) >>> 0; dane(B.rad)[i] = 1;
    dane(B.cegly)[(c[0] >> 3) + (c[1] >> 3) * 32 + (c[2] >> 3) * 1024 + OC[lv]] = 1;
  });
  powierzchnie.push([x, y, z, n]);
}
function scena() {
  POZ.forEach((p, lv) => S.ustawPoziom(0, lv, p));
  for (const [lv, p] of POZ.entries()) for (let k = 0; k < 256; k++) for (let i = 0; i < 256; i++) { const q = i + k * 256 + 65536 + OV[lv]; dane(B.rad)[q] = 1; dane(B.mat)[q] = (128 | 128 << 8 | 16 << 16 | 32 << 21 | 16 << 27) >>> 0; dane(B.cegly)[(i >> 3) + (k >> 3) * 32 + OC[lv]] = 1; assert.equal(Math.round(-p[2] / p[3]), 2); }
  for (let x = -40; x < 40; x += 1.7) for (let y = -40; y < 40; y += 1.7) if (Math.max(Math.abs(x), Math.abs(y)) > 6) powierzchnie.push([x, y, 0, [0, 0, 1]]);
  for (let u = -5.8; u <= 5.8; u += 0.5) { for (let z = 0.3; z < 20; z += 0.5) for (const [n, x, y] of [[[1, 0, 0], 6, u], [[-1, 0, 0], -6, u], [[0, 1, 0], u, 6], [[0, -1, 0], u, -6]]) postaw(x, y, z, n); for (let v = -5.8; v <= 5.8; v += 0.5) postaw(u, v, 20, [0, 0, 1]); }
  for (let k = 0; k < SONDY.KASKAD; k++) U.rog.array[k].set(...kaskada(k, 0, 0, BOK));
}

/** Klucz sondy jak w kernelu (`kluczSondy`) i jej komórka świata. */
const komorka = (s, R) => [s & 15, s >> 4 & 15, s >> 8].map((v, a) => R[a] + ((v - R[a]) & 15)), klucz = (c) => ((c[0] + 512 & 1023) | (c[1] + 512 & 1023) << 10 | (c[2] + 512 & 1023) << 20 | 1 << 30) >>> 0;
/** Wybiera sondy kaskady `k` i zwraca ich zbiór. */
function wybrane(k) { U.kaskada.value = k; biegnij('wybierz', 0, NS); biegnij('rozkaz', 0, 1); const L = dane(B.listaSond), n = L[NS], w = new Set(L.subarray(0, n)); assert.equal(w.size, n); return w; }

test('sondy: nowe liczą się wszystkie, potem w każdym obiegu te przy powierzchniach, a każda powierzchnia ma swoje osiem', () => {
  scena(); U.przod.value = 0; U.swiezosc.value = 0; U.nr.value = 0; dane(B.sondyS).fill(0);
  let razem = 0;
  for (let k = 0; k < SONDY.KASKAD; k++) {
    const R = kaskada(k, 0, 0, BOK), c = R[3];
    assert.equal(wybrane(k).size, NS, 'nowa kaskada liczy się cała');
    for (let s = 0; s < NS; s++) dane(B.sondyS).set([klucz(komorka(s, R)), 65536 | 9], 2 * (k * NS + s));
    const lista = wybrane(k), n = lista.size; razem += n;
    assert.equal(dane(B.ileSond)[0], 0, 'licznik czeka na następną kaskadę');
    assert.deepEqual([...S.rozkazy[0].array.subarray(0, 3)], [n, 1, 1]); assert.equal(S.rozkazy[1].array[0], Math.ceil(n / 64));
    for (const [x, y, z, nn] of powierzchnie) {
      const i0 = [x, y, z].map((v, a) => Math.floor((v + nn[a] * 0.3 * c) / c - 0.5));
      if (i0.some((v, a) => v < R[a] || v > R[a] + 14)) continue;
      for (let r = 0; r < 8; r++) assert.ok(lista.has(m16(i0[0] + (r & 1)) + m16(i0[1] + (r >> 1 & 1)) * 16 + m16(i0[2] + (r >> 2)) * 256), `kaskada ${k}, punkt ${x}, ${y}, ${z}`);
    }
  }
  assert.ok(razem < 0.45 * SONDY.KASKAD * NS, `wybrano ${razem}`);
});

/** Skala siatki tak jak na stronie: położenie kaskad i przesunięcie ich miejsc w buforze. */
const ustawSkale = (bok) => { for (let k = 0; k < SONDY.KASKAD; k++) U.rog.array[k].set(...kaskada(k, 0, 0, bok)); S.ustawBok(bok); };

test('las: korona, której nie ma w kostkach, ma światło z sond i nie gaśnie, gdy kamera się rusza', () => {
  // noc: świeci sama ziemia, nieba nie ma. Korona wisi 13 m nad ziemią, daleko od domu; kostek przy niej nie ma, bo drzewo stało za kadrem.
  for (const u of [U.zenit, U.spod, U.slonce]) u.value.set(0, 0, 0);
  const e5 = (c) => { const m = Math.max(...c, 1e-7), e = Math.min(31, Math.max(0, Math.floor(Math.log2(m)) + 16)), s = 2 ** (24 - e), q = c.map((v) => Math.floor(v * s + 0.5)); return (q[0] | q[1] << 9 | q[2] << 18 | e << 27) >>> 0; };
  const rad = dane(B.rad), zapas = rad.slice(), jasne = e5([0.2, 0.2, 0.2]); for (let i = 0; i < NV; i++) if (rad[i]) rad[i] = jasne;
  const korona = [-20, -18, 13]; dane(B.sondyS).fill(0); U.wybor.value = 1; ustawSkale(1);
  const kernelK = kernelKorony(), obieg = (nr) => { for (let k = 0; k < 3; k++) { U.nr.value = nr * SONDY.KASKAD + k; U.obrot.value.fromArray(obrotKuli((0.13 + nr * 0.37) % 1, (nr * 0.71) % 1, (nr * 0.29) % 1)); const w = [...(wybrane(k))], R = kaskada(k, 0, 0, BOK), c = R[3];
    w.forEach((s, q) => { const g = komorka(s, R); if (g.some((v, a) => Math.abs((v + 0.5) * c - korona[a]) > 1.4 * c)) return; biegnij('promienieSond', q * 64, 64); biegnij('zbiorSond', q * 64, 64); biegnij('stanSond', q, 1); }); } };
  const jasnosci = []; for (let nr = 0; nr < 12; nr++) { obieg(nr); jasnosci.push(kernelK(korona)); }
  assert.ok(jasnosci.every((v) => v > 0.03), `korona gaśnie: ${jasnosci.map((v) => v.toFixed(3))}`);
  assert.ok(Math.max(...jasnosci.slice(4)) < 1.6 * Math.min(...jasnosci.slice(4)), `korona mruga: ${jasnosci.map((v) => v.toFixed(3))}`);
  // Kamera się cofa i kostki robią się dwa razy grubsze: komórki kaskady k mają teraz bok dawnej k + 1, więc jej światło zostaje.
  const przed = jasnosci.at(-1); ustawSkale(2); const po = kernelK(korona); ustawSkale(1);
  assert.ok(Math.abs(po - przed) < 0.35 * przed, `po zmianie skali ${po.toFixed(3)} zamiast ${przed.toFixed(3)}`);
  assert.equal(kernelK(korona), przed, 'powrót skali niczego nie gubi');
  U.epoka.value ^= 1; assert.equal(kernelK(korona), 0, 'unieważnienie wszystkich sond naraz gasi koronę do czerni, więc zmiana skali go nie używa'); U.epoka.value ^= 1; U.przesun.value = 0;
  rad.set(zapas); U.wybor.value = 0; U.nr.value = 0;
});

test('sondy: wynik z listy jest ten sam co przy liczeniu wszystkich, a sonda w bryle nie liczy się w każdej klatce', () => {
  U.zenit.value.set(0.4, 0.5, 0.7); U.spod.value.set(0.2, 0.2, 0.2); U.luna.value.set(0, 0, 0); U.kaskada.value = 0; U.czescCo.value = 1; U.czescOd.value = 0;
  const probne = [m16(2) + m16(0) * 16 + m16(1) * 256, m16(0) + m16(0) * 16 + m16(1) * 256], wynik = {};      // przed ścianą i w środku domu
  for (const wybor of [0, 1]) {
    U.wybor.value = wybor; dane(B.sondyS).fill(0); dane(B.sondyE).fill(0); dane(B.sondyD).fill(0); U.swiezosc.value = 1;
    let miejsca = probne;
    if (wybor) { const L = [...wybrane(0)]; miejsca = probne.map((s) => L.indexOf(s)); assert.ok(miejsca.every((q) => q >= 0)); }
    for (let k = 0; k < 3; k++) { U.obrot.value.fromArray(obrotKuli(0.2 + 0.1 * k, 0.6, 0.3 * k)); for (const q of miejsca) { biegnij('promienieSond', q * 64, 64); biegnij('zbiorSond', q * 64, 64); biegnij('stanSond', q, 1); } }
    wynik[wybor] = probne.map((s) => [...dane(B.sondyE).subarray(s * 64, s * 64 + 64), ...dane(B.sondyD).subarray(s * 64, s * 64 + 64), ...dane(B.sondyS).subarray(2 * s, 2 * s + 2)]);
  }
  assert.deepEqual(wynik[1], wynik[0]);
  assert.equal(dane(B.sondyS)[2 * probne[0] + 1] >>> 16, 1); assert.equal(dane(B.sondyS)[2 * probne[1] + 1] >>> 16, 0);
  // zwykła klatka: ta w bryle wraca co ósmy obieg kaskad
  for (const s of probne) dane(B.sondyS)[2 * s + 1] += 3;      // już zebrane: co najmniej cztery obiegi
  U.swiezosc.value = 0; let razy = 0;
  for (let k = 0; k < 8; k++) { U.nr.value = k * SONDY.KASKAD; const L = wybrane(0); assert.ok(L.has(probne[0])); if (L.has(probne[1])) razy++; }
  assert.equal(razy, 1);
  U.wybor.value = 0; U.nr.value = 0;
});

test('obraz: położenie i normalna z głębi gotowego obrazu z czterema próbkami zgadzają się z powierzchnią', () => {
  // ziemia z = 0 i ściana x = 30 zwrócona ku kamerze; głębia liczona w miejscu pierwszej próbki piksela
  const W = 96, H = 64, kam = new THREE.PerspectiveCamera(45, W / H, 1, 5000); kam.coordinateSystem = THREE.WebGPUCoordinateSystem;
  kam.up.set(0, 0, 1); kam.position.set(-90, 20, 60); kam.lookAt(10, 0, 5); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  const VP = new THREE.Matrix4().multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse), od = VP.clone().invert(), v = new THREE.Vector3(), a = new THREE.Vector3();
  const traf = (x, y) => { v.set((x + 0.375) / W * 2 - 1, 1 - (y + 0.125) / H * 2, 0.5).applyMatrix4(od).sub(a.setFromMatrixPosition(kam.matrixWorld)).normalize(); const tz = v.z < 0 ? -a.z / v.z : 1e9, tx = v.x > 0 ? (30 - a.x) / v.x : 1e9, t = Math.min(tz, tx); return t > 4000 ? null : { p: a.clone().addScaledVector(v, t), n: tz < tx ? [0, 0, 1] : [-1, 0, 0] }; };
  const rt = new THREE.RenderTarget(W, H, { samples: 4 }); rt.depthTexture = new THREE.DepthTexture(W, H);
  const k = S.prowadnicaObrazu(rt.depthTexture, 4), lustra = new Map([[rt.depthTexture, { load: (x, y) => { const q = x < 0 || y < 0 || x >= W || y >= H ? null : traf(x, y); return [q ? Math.fround(q.p.clone().applyMatrix4(VP).z) : 1, 0, 0, 0]; } }]]);
  U.szer.value = W / 2; U.wys.value = H / 2; U.obraz.value.set(W, H); U.odVPkadru.value.copy(od); U.strona.value = 0;
  const [f, O, kod] = kernel(k, lustra), g = dane(B.prow), odl = new Float32Array(g.buffer); let ile = 0, zlych = 0;
  assert.match(kod, /texture_depth_multisampled_2d/);
  for (let y = 1; y < H / 2 - 1; y++) for (let x = 1; x < W / 2 - 1; x++) {
    const i = y * W / 2 + x, q = traf(2 * x + 1, 2 * y + 1); f(i, O);
    if (!q) { assert.equal(g[4 * i + 3], 0); continue; }
    ile++;
    const w = g[4 * i + 3] & ~3, e = [(w & 65535) / 65535 * 2 - 1, (w >>> 16) / 65535 * 2 - 1], nz = 1 - Math.abs(e[0]) - Math.abs(e[1]); if (nz < 0) { const [p0, p1] = e; e[0] = (1 - Math.abs(p1)) * (p0 >= 0 ? 1 : -1); e[1] = (1 - Math.abs(p0)) * (p1 >= 0 ? 1 : -1); }
    const l = Math.hypot(e[0], e[1], nz), kos = (e[0] * q.n[0] + e[1] * q.n[1] + nz * q.n[2]) / l;
    assert.ok(Math.hypot(odl[4 * i] - q.p.x, odl[4 * i + 1] - q.p.y, odl[4 * i + 2] - q.p.z) < 0.02, `punkt ${x}, ${y}`);
    if (kos < 0.999) zlych++;
  }
  assert.ok(ile > 1000 && zlych < ile * 0.01, `normalne: ${zlych} złych z ${ile}`);
});

test('materiał: piksel znajduje swoje światło na obrazie sprzed ruchu kamery, a odsłonięte miejsce bierze je z sond', async () => {
  const W = 32, H = 32, kam = new THREE.PerspectiveCamera(50, 1, 1, 2000); kam.coordinateSystem = THREE.WebGPUCoordinateSystem; kam.up.set(0, 1, 0); kam.position.set(0, 0, 60); kam.lookAt(0, 0, 0); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  U.VP.value.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse); U.wGlab.value.set(0, 0, -1, 60); U.szer.value = W; U.wys.value = H; U.zapas.value = 1;
  // obraz: ziemia z = 0, lewa połowa czerwona, prawa zielona
  const e5 = (c) => { const m = Math.max(...c, 1e-7), e = Math.min(31, Math.max(0, Math.floor(Math.log2(m)) + 16)), s = 2 ** (24 - e), q = c.map((v) => Math.floor(v * s + 0.5)); return (q[0] | q[1] << 9 | q[2] << 18 | e << 27) >>> 0; };
  const fl = new Uint32Array(new Float32Array([60]).buffer)[0], n01 = (32768 | 32768 << 16 | 1) >>> 0;
  for (let i = 0; i < W * H; i++) dane(B.wynik).set([e5(i % W < W / 2 ? [0.8, 0.1, 0.1] : [0.1, 0.8, 0.1]), fl, n01, 0], 4 * i);
  // sondy bez danych: miejsce poza kaskadami daje pół nieba
  dane(B.sondyS).fill(0); U.zenit.value.set(0.6, 0.6, 0.6); U.spod.value.set(0.6, 0.6, 0.6);
  const P = T.uniform(new THREE.Vector3()), wyn = T.storage(new THREE.StorageBufferAttribute(new Float32Array(4), 4), 'vec4', 1).setName('probaWynik');
  const k = T.Fn(() => { wyn.element(T.uint(0)).assign(T.vec4(S.odczyt(P, T.vec3(0, 0, 1)), 1)); })().compute(1, [1]);
  renderer.compute(k); const q = srodowisko(renderer, k, new Map()), f = tlumacz(q.kod), czytaj = (x, y, z) => { P.value.set(x, y, z); f(0, q.O); return [...wyn.value.array].slice(0, 3); };
  const lewa = czytaj(-8, 0, 0), prawa = czytaj(8, 3, 0), dach = czytaj(8, 3, 25);
  assert.ok(lewa[0] > 0.75 && lewa[1] < 0.15, `lewa ${lewa}`); assert.ok(prawa[1] > 0.75 && prawa[0] < 0.15, `prawa ${prawa}`);
  assert.ok(dach.every((v) => Math.abs(v - 0.3) < 0.01), `dach, którego nie było na obrazie: ${dach}`);
  U.zapas.value = 0; assert.ok(czytaj(8, 3, 25)[1] > 0.75, 'bez zapasu zostaje najbliższy piksel');
});

test('budynki do kostek: wchodzą te z siatki, także za kamerą, z własnymi rekordami', () => {
  const REK = 12, geo = new THREE.BoxGeometry(20, 10, 8), material = new THREE.MeshStandardNodeMaterial();
  const partia = (xy) => {
    const ig = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) ig.setAttribute(k, a); ig.setIndex(geo.index); ig.setDrawRange(0, 24);
    const bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(2 * REK), REK, 1); ['iBmA', 'iBmB', 'iBmC'].forEach((n, i) => ig.setAttribute(n, new THREE.InterleavedBufferAttribute(bufor, 4, 4 * i))); ig.instanceCount = 0;
    const zrodlo = new Float32Array(xy.length * REK); xy.forEach(([x, y], i) => zrodlo.set([x, y, 1, 0, 0.1 * i, 0, 1, 0, 0, 0, 0, 3], i * REK));
    const mesh = new THREE.Mesh(ig, material); mesh.receiveShadow = true;
    return { geo, zrodlo, nZr: xy.length, pa: { mesh, ig, rek: REK } };
  };
  const setka = Array.from({ length: 2500 }, (_, i) => [(i % 50) * 60 - 1500, Math.floor(i / 50) * 60 - 1500]), P = partia(setka), pusta = partia([]), D = utworzBudynkiKostek({ partie: new Map([['dom', P], ['pusta', pusta]]) });
  assert.equal(D.grupa.visible, false);
  const ile = polozenie(0, 0, 0.5).map((p, lv) => { D.ustaw(p, lv === 0); return D.stats.budynkow; });
  assert.ok(ile[0] <= 16 && ile[1] <= 144 && ile[2] <= 1300, `${ile}`); assert.equal(D.stats.wszystkich, 2500);
  // każdy budynek, który zahacza o siatkę, jest w środku
  const p = polozenie(37, -80, 0.5)[0]; D.ustaw(p, true);
  const siatka = D.grupa.children.find((m) => m.visible), a = siatka.geometry.getAttribute('iBmA'), mam = new Set(Array.from({ length: siatka.geometry.instanceCount }, (_, i) => `${a.getX(i)},${a.getY(i)}`));
  for (const [x, y] of setka) if (x + 10 > p[0] && x - 10 < p[0] + 128 && y + 5 > p[1] && y - 5 < p[1] + 128) assert.ok(mam.has(`${x},${y}`), `${x}, ${y}`);
  assert.equal(siatka.material, material); assert.equal(siatka.castShadow, false); assert.equal(siatka.receiveShadow, true); assert.equal(siatka.geometry.drawRange.count, 24); assert.equal(siatka.geometry.getAttribute('position'), geo.getAttribute('position'));
  D.ustaw(p, true, true); assert.equal(D.stats.budynkow, 2500, 'poprzedni sposób bierze całe miasto');
});

test('szyby: trzeci budynek tego samego modelu rysuje się z powiększonego bufora, a nie ze starego', () => {
  const REK = 12, baza = new THREE.BoxGeometry(4, 4, 4), scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(), rt = new THREE.RenderTarget(16, 16), poza = [];
  kam.position.z = 20; kam.updateMatrixWorld();
  // karta sprawdza to samo: rysunek nie może wyjść poza bufor egzemplarzy
  const enk = A.device.createCommandEncoder, potok = A.device.createRenderPipeline;
  A.device.createRenderPipeline = (d) => Object.assign(potok(d), { opis: d });
  A.device.createCommandEncoder = (...x) => { const e = enk(...x), pass = e.beginRenderPass; e.beginRenderPass = (d) => { const p = pass.call(e, d), buf = []; let q = null; p.setPipeline = (v) => { q = v; }; p.setVertexBuffer = (i, b) => { buf[i] = b; };
    p.drawIndexed = (n, ile) => { q.opis.vertex.buffers.forEach((u, i) => { if (u.stepMode === 'instance' && ile * u.arrayStride > buf[i].size) poza.push(`${ile} po ${u.arrayStride} B, bufor ${buf[i].size}`); }); }; return p; }; return e; };
  const partia = (cap) => { const bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * REK), REK, 1), ig = new THREE.InstancedBufferGeometry(); for (const [k, a] of Object.entries(baza.attributes)) ig.setAttribute(k, a); ig.setIndex(baza.index); ig.setAttribute('iBmA', new THREE.InterleavedBufferAttribute(bufor, 4, 0)); return { ig, bufor }; };
  const m = new THREE.MeshBasicNodeMaterial(); m.positionNode = T.positionLocal.add(T.attribute('iBmA', 'vec4').xyz);
  const rysuj = () => { poza.length = 0; renderer.setRenderTarget(rt); renderer.render(scena, kam); renderer.setRenderTarget(null); return [...poza]; };
  for (const naprawa of [false, true]) {
    const pa = partia(2), ig = partia(2).ig, mesh = new THREE.Mesh(ig, m); mesh.frustumCulled = false; scena.clear(); scena.add(mesh);
    const S = { mesh, ig, bufor: null }, odswiez = utworzOdswiezanieSzyb({ partie: new Map([['dom', { pa: { szyby: S } }]]) });
    // to samo, co robi miasto (`synchSiatke`)
    const synch = (P, n) => { if (S.bufor !== P.bufor) { S.ig.setAttribute('iBmA', P.ig.getAttribute('iBmA')); S.bufor = P.bufor; } S.ig.instanceCount = n; if (naprawa) odswiez(); };
    synch(pa, 2); assert.deepEqual(rysuj(), []);
    synch(partia(4), 3);
    if (naprawa) assert.deepEqual(rysuj(), [], 'po poprawce'); else assert.deepEqual(rysuj(), ['3 po 48 B, bufor 96'], 'bez poprawki wychodzi dokładnie błąd z karty');
  }
  A.device.createCommandEncoder = enk; A.device.createRenderPipeline = potok;
});

test('bufory: kernele i materiały mieszczą się w ośmiu', () => {
  for (const [k] of gotowe) assert.ok((gotowe.get(k)[2].match(/var<storage/g) || []).length <= 8);
  for (const n of ['wybierz', 'rozkaz', 'promienieSond', 'zbiorSond', 'stanSond']) assert.ok((kernel(S.Q[n])[2].match(/var<storage/g) || []).length <= 8, n);
});
