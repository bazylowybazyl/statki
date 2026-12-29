// Światło odbite na dużym mieście (`dema/swiatlo-odbite/`): koszt nie rośnie z miastem, a wynik zostaje ten sam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { NC, NS, NV, OC, ODJAZD, OV, POZIOMOW, SONDY, WIDOKI_POZIOMU, WIDOKOW_ZGRUBNIE, WOKSELE, kaskada, kolejnyObrot, obrotKuli, miejsceProbki, polowa, polozenie, poziomDoUlozenia } from '../dema/swiatlo-odbite/siatka.js';

const A = atrapaGpu();
A.device.limits.maxStorageBufferBindingSize = A.device.limits.maxBufferSize = 2 ** 31;
A.device.features = new Set(['core-features-and-limits']);      // jak prawdziwa karta: bez tego three deklaruje głębię w trybie zgodności
const T = await import('three/tsl'), THREE = await import('three/webgpu'), { utworzSwiatlo } = await import('../dema/swiatlo-odbite/swiatlo.js'), { utworzBudynkiKostek } = await import('../dema/swiatlo-odbite/budynkiKostek.js');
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
/** Normalna w górę i „piksel jest” w kodzie prowadnicy. */
const n01 = () => (32768 | 32768 << 16 | 1) >>> 0;
const m16 = (v) => ((v % 16) + 16) % 16;

test('rytm: każdy poziom ma swój, w ruchu siatka wyprzedza kamerę, a po skoku najpierw stoi całe miasto', () => {
  const stan = (o = {}) => Array.from({ length: POZIOMOW }, () => ({ x: 0, y: 0, bok: 1, zgrubnie: false, ...o })), czyste = [false, false, false];
  /** Przejazd: `kl` klatek na sekundę, po dwa widoki na klatkę. Zwraca, ile razy powstał każdy poziom i jak daleko od środka bywa kamera (część połowy szerokości). */
  const przejazd = (v, sekund, kl = 60, bok = 0.5, wyprzedza = true) => {
    const poziomy = stan({ bok }), ile = [0, 0, 0], daleko = [0, 0, 0]; let nowa = null, zostalo = 0, widokow = 0;
    for (let k = 0; k < sekund * kl; k++) {
      const x = k * v / kl;
      if (!nowa && (nowa = poziomDoUlozenia(poziomy, czyste, { x, y: 0, bok, ...(wyprzedza ? { vx: v, vy: 0, widok: 0.5 / kl } : {}) }))) zostalo = nowa.zgrubnie ? WIDOKOW_ZGRUBNIE : WIDOKI_POZIOMU[nowa.lv][1];
      if (nowa) { zostalo -= 2; widokow += 2; if (zostalo <= 0) { poziomy[nowa.lv] = { ...nowa, bok }; ile[nowa.lv]++; nowa = null; } }
      if (k > 2 * kl) poziomy.forEach((p, lv) => { daleko[lv] = Math.max(daleko[lv], Math.abs(x - p.x) / polowa(lv, bok)); });
    }
    return { ile, daleko, widokow };
  };
  const wolno = przejazd(30, 120);
  assert.ok(wolno.ile[0] > 6 * wolno.ile[2], `${wolno.ile}`); assert.ok(wolno.widokow / (3600 / 20) < 40, `${wolno.widokow / 180} widoków na 20 m zamiast 59`); assert.ok(Math.max(...wolno.daleko) < 0.5);
  // miasto w ruchu ma ok. 25 klatek na sekundę: przy 400 m/s grube poziomy dalej obejmują kamerę, a najdrobniejszy czeka, aż zwolni
  const szybko = przejazd(400, 20, 25, 1), bez = przejazd(400, 20, 25, 1, false);
  assert.ok(szybko.daleko[1] < 1 && szybko.daleko[2] < 0.6, `${szybko.daleko.map((q) => q.toFixed(2))}, bez wyprzedzania ${bez.daleko.map((q) => q.toFixed(2))}`);
  assert.equal(szybko.ile[0], 0); assert.ok(bez.daleko[1] > szybko.daleko[1]);
  // po zatrzymaniu: najdrobniejszy na miejscu, a zgrubne poziomy dostają pełny zestaw widoków
  const po = stan({ zgrubnie: true }), kolej = []; for (let k = 0, q; (q = poziomDoUlozenia(po, czyste, { x: 0, y: 0, bok: 1 })) && k < 9; k++) { kolej.push([q.lv, q.zgrubnie]); po[q.lv] = { ...q, bok: 1 }; }
  assert.deepEqual(kolej, [[0, false], [1, false], [2, false]]);
  // skok 5 km: od najgrubszego
  const skok = stan(), kol = []; for (let q; (q = poziomDoUlozenia(skok, czyste, { x: 5000, y: 0, bok: 1 }));) { kol.push(q.lv); skok[q.lv] = { ...q, bok: 1 }; }
  assert.deepEqual(kol, [2, 1, 0]);
  assert.equal(poziomDoUlozenia(stan(), czyste, { x: 0, y: 0, bok: 1 }), null); assert.equal(poziomDoUlozenia(stan(), [false, false, true], { x: 0, y: 0, bok: 1 }).lv, 2); assert.equal(poziomDoUlozenia(stan(), czyste, { x: 0, y: 0, bok: 2 }).lv, 0);
  assert.equal(poziomDoUlozenia([null, null, null], czyste, { x: 0, y: 0, bok: 1 }).lv, 2); assert.equal(ODJAZD.length, POZIOMOW);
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
    for (let s = 0; s < NS; s++) dane(B.sondyS).set([klucz(komorka(s, R)), 65536 | 60 | 60 << 8], 2 * (k * NS + s));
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
  // kilka promieni w ścianę od środka to za mało, żeby sonda zgasła: przy każdej powierzchni są takie sondy, a drzewa stały się przez to czarne
  const zapasS = dane(B.sondyS).slice(), jasna = kernelK(korona); for (let i = 1; i < dane(B.sondyS).length; i += 2) if (dane(B.sondyS)[i] >>> 16 & 1) dane(B.sondyS)[i] = (dane(B.sondyS)[i] & 0x1ffff | Math.round(0.1 * 16383) << 17) >>> 0;
  assert.ok(Math.abs(kernelK(korona) - jasna) < 0.1 * jasna && jasna > 0.03, `z 10% złych promieni ${kernelK(korona)} zamiast ${jasna}`); dane(B.sondyS).set(zapasS);
  // Kamera się cofa i kostki robią się dwa razy grubsze: komórki kaskady k mają teraz bok dawnej k + 1, więc jej światło zostaje.
  const przed = jasnosci.at(-1); ustawSkale(2); const po = kernelK(korona); ustawSkale(1);
  assert.ok(Math.abs(po - przed) < 0.35 * przed, `po zmianie skali ${po.toFixed(3)} zamiast ${przed.toFixed(3)}`);
  assert.equal(kernelK(korona), przed, 'powrót skali niczego nie gubi');
  U.epoka.value ^= 1; assert.equal(kernelK(korona), 0, 'unieważnienie wszystkich sond naraz gasi koronę do czerni, więc zmiana skali go nie używa'); U.epoka.value ^= 1; U.przesun.value = 0;
  rad.set(zapas); U.wybor.value = 0; U.nr.value = 0;
});

test('drzewa: kopia światła sond dochodzi do nowej wartości płynnie i nie staje w pół drogi', () => {
  const e5 = (v) => { const e = Math.max(0, Math.floor(Math.log2(Math.max(v, 1e-7))) + 16), q = Math.floor(v * 2 ** (24 - e) + 0.5); return (q | q << 9 | q << 18 | e << 27) >>> 0; }, z = (u) => (u & 511) * 2 ** ((u >>> 27) - 24);
  U.gonienie.value = 0.1; const i = 5000; dane(B.sondyE).fill(e5(2), i, i + 32); dane(B.sondyP).fill(e5(1), i, i + 32);
  const sr = () => { let s = 0; for (let k = 0; k < 32; k++) s += z(dane(B.sondyP)[i + k]) / 32; return s; }, kroki = [];
  for (let k = 0; k < 90; k++) { U.nr.value = k; biegnij('pokaz', i, 32); kroki.push(sr()); }
  assert.ok(Math.abs(kroki[0] - 1.1) < 0.01 && kroki.every((v, k) => !k || v - kroki[k - 1] < 0.12), `${kroki.slice(0, 4)}`);
  assert.ok(Math.abs(kroki.at(-1) - 2) < 0.02, `koniec ${kroki.at(-1)}`); U.nr.value = 0;
});

test('sondy: ta tuż przy ścianie nie zmienia zdania co obieg, a zamknięta w bryle gaśnie na dobre', () => {
  // ta sama sonda, a udział promieni trafiających w ścianę od środka skacze wokół progu 20%
  U.kaskada.value = 0; U.wybor.value = 0; dane(B.sondyS).fill(0); const s = 1234, f = new Float32Array(1), q = new Uint32Array(f.buffer), stany = [];
  const obieg = (zlych) => { for (let r = 0; r < 64; r++) { f[0] = r < zlych ? -5 : 5; dane(B.promienie)[2 * (s * 64 + r) + 1] = q[0]; } biegnij('stanSond', s, 1); return dane(B.sondyS)[2 * s + 1] >>> 16 & 1; };
  for (let k = 0; k < 60; k++) stany.push(obieg([8, 17, 11, 15, 9, 16][k % 6]));      // średnio 12,7 z 64
  assert.ok(stany.slice(6).every((v) => v === stany[6]), stany.join(''));
  for (let k = 0; k < 60; k++) stany.push(obieg(40)); assert.equal(stany.at(-1), 0);
  dane(B.sondyS).fill(0);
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
  assert.equal(dane(B.sondyS)[2 * probne[0] + 1] >>> 16 & 1, 1); assert.equal(dane(B.sondyS)[2 * probne[1] + 1] >>> 16 & 1, 0);
  // zwykła klatka: ta w bryle wraca co ósmy obieg kaskad
  for (const s of probne) dane(B.sondyS)[2 * s + 1] += 60 << 8;      // już spokojne: zebrały dość obiegów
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
  // górna połowa obrazu ma prawdziwe kierunki, dolna odwrócone od kamery: tam ma zostać kierunek z głębi
  const kierunki = new THREE.RenderTarget(W, H).texture;
  const k = S.prowadnicaObrazu(rt.depthTexture, rt.texture, kierunki, 4), lustra = new Map([[kierunki, { load: (x, y) => { const q = traf(x, y); if (!q) return [0, 0, 0, 1]; const o = okta(y < 32 ? q.n : [0.577, 0.577, -0.577]); return [o[0] * 0.5 + 0.5, o[1] * 0.5 + 0.5, 0, 1]; } }], [rt.texture, { load: (x) => [0, 0, 0, x < 48 ? 1 : 40] }], [rt.depthTexture, { load: (x, y) => { const q = x < 0 || y < 0 || x >= W || y >= H ? null : traf(x, y); return [q ? Math.fround(q.p.clone().applyMatrix4(VP).z) : 1, 0, 0, 0]; } }]]);
  U.szer.value = W / 2; U.wys.value = H / 2; U.obraz.value.set(W, H); U.odVPkadru.value.copy(od); U.strona.value = 0;
  const [f, O, kod] = kernel(k, lustra), g = dane(B.prow), odl = new Float32Array(g.buffer); let ile = 0, zlych = 0;
  assert.match(kod, /texture_depth_multisampled_2d/);
  for (let y = 1; y < H / 2 - 1; y++) for (let x = 1; x < W / 2 - 1; x++) {
    const i = y * W / 2 + x, q = traf(2 * x + 1, 2 * y + 1); f(i, O);
    if (!q) { assert.equal(g[4 * i + 3], 0); continue; }
    ile++; assert.equal(g[4 * i + 3] >>> 1 & 1, 2 * x + 1 < 48 ? 0 : 1, 'znacznik liścia z alfy obrazu');
    const w = g[4 * i + 3] & ~3, e = [(w & 65535) / 65535 * 2 - 1, (w >>> 16) / 65535 * 2 - 1], nz = 1 - Math.abs(e[0]) - Math.abs(e[1]); if (nz < 0) { const [p0, p1] = e; e[0] = (1 - Math.abs(p1)) * (p0 >= 0 ? 1 : -1); e[1] = (1 - Math.abs(p0)) * (p1 >= 0 ? 1 : -1); }
    const l = Math.hypot(e[0], e[1], nz), kos = (e[0] * q.n[0] + e[1] * q.n[1] + nz * q.n[2]) / l;
    assert.ok(Math.hypot(odl[4 * i] - q.p.x, odl[4 * i + 1] - q.p.y, odl[4 * i + 2] - q.p.z) < 0.02, `punkt ${x}, ${y}`);
    if (kos < 0.999 && 2 * x + 1 < 48) zlych++;
  }
  assert.ok(ile > 1000 && zlych < ile * 0.01, `normalne: ${zlych} złych z ${ile}`);
});

test('obraz: każdy piksel siatki bierze swój wiersz i kolumnę, a numer liczy się na liczbach całkowitych', () => {
  // ułamek razy bok z ucięciem w dół myli się w f32 o jeden w wielu wierszach (1080: 10–114 z 540): taki wiersz co klatkę brał światło z wiersza wyżej i robiły się pionowe kreski
  const f32 = Math.fround, zlych = (W) => { let z = 0; for (let i = 0; i < W >> 1; i++) if (Math.floor(f32(f32(f32(i + 0.5) / f32(W >> 1)) * f32(W))) !== Math.floor((2 * i + 1) * W / (2 * (W >> 1)))) z++; return z; };
  assert.ok(zlych(1080) > 5 && zlych(1440) > 5, 'dawny wzór się myli');
  for (const [W, H] of [[96, 64], [97, 75], [120, 53]]) {
    const w = W >> 1, h = H >> 1, rt = new THREE.RenderTarget(W, H, { samples: 4 }), kierunki = new THREE.RenderTarget(W, H).texture, byly = []; rt.depthTexture = new THREE.DepthTexture(W, H);
    const k = S.prowadnicaObrazu(rt.depthTexture, rt.texture, kierunki, 4), lustra = new Map([[kierunki, { load: () => [0.5, 0.5, 0, 1] }], [rt.texture, { load: () => [0, 0, 0, 1] }], [rt.depthTexture, { load: (x, y) => { byly.push([x, y]); return 0; } }]]);
    U.szer.value = w; U.wys.value = h; U.obraz.value.set(W, H); U.strona.value = 0; const [f, O, kod] = kernel(k, lustra);
    const poczatek = kod.slice(kod.indexOf('fn main'), kod.indexOf('textureLoad', kod.indexOf('fn main')));
    assert.ok(poczatek.length > 50 && !/floor/.test(poczatek), 'numer piksela bez ułamków');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { byly.length = 0; f(y * w + x, O); assert.deepEqual(byly[0].map(Number), [Math.floor((2 * x + 1) * W / (2 * w)), Math.floor((2 * y + 1) * H / (2 * h))]); }
  }
});

test('łączenie klatek: przy stojącej kamerze światło nie ucieka w bok', () => {
  // kamera z góry, metr ziemi na połówkowy piksel; ciemna ziemia z jasną plamą w historii, a nowe promienie nic nie wnoszą
  const w = 48, h = 16, W = 2 * w, H = 2 * h, VP = new THREE.Matrix4().set(2 / w, 0, 0, -1, 0, -2 / h, 0, 1, 0, 0, -0.01, 0.5, 0, 0, 0, 1);
  U.VP.value.copy(VP); U.dawneVP.value.copy(VP); U.wGlab.value.set(0, 0, -1, 100); U.szer.value = w; U.wys.value = h; U.obraz.value.set(W, H); U.reset.value = 0; U.klatek.value = 48;
  const f = new Float32Array(3), q = new Uint32Array(f.buffer), pol = THREE.DataUtils.toHalfFloat, zPol = THREE.DataUtils.fromHalfFloat, NP = S.NP;
  const ucieczka = (pelny, sx, sy) => {
    U.probka.value.fromArray(miejsceProbki(pelny, w, h, 4));
    for (const st of [0, 1]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; f.set([x + sx, y + sy, 0]); dane(B.prow).set([q[0], q[1], q[2], n01()], 4 * (st * NP + i)); const v = pol(x >= 20 && x < 28 && y >= 4 && y < 12 ? 4 : 0); dane(B.historia).set([v | v << 16, v | pol(48) << 16], 2 * (st * NP + i)); }
    dane(B.surowe).fill(0);
    for (let k = 0; k < 40; k++) { U.strona.value = k & 1; dane(B.gladkie).fill(0); biegnij('czasowo', 0, w * h); }
    let s = 0, mx = 0, my = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = zPol(dane(B.historia)[2 * (NP + y * w + x)] & 65535); s += v; mx += v * x; my += v * y; }
    U.strona.value = 0; return [mx / s - 23.5, my / s - 7.5];
  };
  // z gotowego obrazu punkt leży w drugim pikselu pary, w miejscu pierwszej próbki
  const z = ucieczka({ x: W, y: H }, (1 + 0.375) / 2, (1 + 0.125) / 2), o = ucieczka(null, 0.5, 0.5);
  assert.ok(Math.max(...z.map(Math.abs), ...o.map(Math.abs)) < 0.05, `po 40 klatkach: ${z.map((v) => v.toFixed(2))}, osobny rysunek ${o.map((v) => v.toFixed(2))}`);
  U.probka.value.set(1, 1, 0.5, 0.5); const zle = ucieczka(null, (1 + 0.375) / 2, (1 + 0.125) / 2);
  assert.ok(zle[0] < -3, `bez poprawki plama ucieka w lewo: ${zle.map((v) => v.toFixed(2))}`);
});

test('rozlewanie promieni: w ruchu nie ma kresek wzdłuż jazdy, a światła nie ubywa', () => {
  // kamera z góry, metr dachu na połówkowy piksel; ciemny dach, a co setny promień trafia w odległą małą lampę. Kamera jedzie w dół kadru po pół piksela na klatkę
  const w = 64, h = 48, f = new Float32Array(3), q = new Uint32Array(f.buffer), pol = THREE.DataUtils.toHalfFloat, zPol = THREE.DataUtils.fromHalfFloat, NP = S.NP, n01 = (32768 | 32768 << 16 | 1) >>> 0;
  const widok = (M, dy) => M.set(2 / w, 0, 0, -1, 0, -2 / h, 0, 1 + 2 * dy / h, 0, 0, -0.01, 0.5, 0, 0, 0, 1);
  U.szer.value = w; U.wys.value = h; U.obraz.value.set(2 * w, 2 * h); U.wGlab.value.set(0, 0, -1, 100); U.klatek.value = 48; U.rozmycie.value = 1; U.zaczatek.value = 0; U.probka.value.fromArray(miejsceProbki(null, w, h, 1)); dane(B.sondyS).fill(0); U.zenit.value.set(0, 0, 0); U.spod.value.set(0, 0, 0); U.luna.value.set(0, 0, 0);
  const jedz = (kat, droga, krok, klatek, szansa) => {
    let z = 12345; const los = () => { z = Math.imul(z ^ z >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((z ^ z >>> 13) >>> 0) / 4294967296; };
    U.katPiksela.value = kat; U.reset.value = 1; dane(B.gladkie).fill(0); let dane0 = 0, potem = 0;
    for (let k = 0; k < klatek; k++) {
      const st = k & 1, dy = krok * k; U.strona.value = st; U.nr.value = k; widok(U.dawneVP.value, dy - krok); widok(U.VP.value, dy);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, t = los() < szansa, v = pol(t ? 8 : 0.02); f.set([x + 0.5, y + 0.5 + dy, 0]); dane(B.prow).set([q[0], q[1], q[2], n01], 4 * (st * NP + i)); dane(B.surowe).set([v | v << 16, v | pol(t ? droga : 200) << 16], 2 * i); dane0 += t ? 8 : 0.02; }
      biegnij('rozlej', 0, w * h); for (let i = 0; i < w * h; i++) potem += zPol(dane(B.gladkie)[2 * i] & 65535);
      biegnij('czasowo', 0, w * h); U.reset.value = 0;
    }
    U.krok.value = 1; biegnij('wygladzA', 0, w * h);
    const L = Array.from({ length: w * h }, (_, i) => zPol(dane(B.gladkie)[2 * i] & 65535)); let wBok = 0, wzdluz = 0, sr = 0, ile = 0;
    for (let y = 4; y < h - 14; y++) for (let x = 4; x < w - 4; x++) { const v = L[y * w + x]; wBok += (v - L[y * w + x + 1]) ** 2; wzdluz += (v - L[(y + 1) * w + x]) ** 2; sr += v; ile++; }
    U.strona.value = 0; return { ziarno: Math.sqrt(wBok / ile) / (sr / ile), kreski: Math.sqrt(wBok / Math.max(wzdluz, 1e-12)), swiatla: potem / dane0 };
  };
  const dawne = jedz(0, 60, 0.5, 60, 0.01), nowe = jedz(0.01, 60, 0.5, 60, 0.01), bliskie = jedz(0.01, 0.5, 0, 6, 0.3), zmieszane = jedz(0.01, 12, 0, 12, 0.2);
  assert.ok(dawne.kreski > 1.5, `bez rozlewania są kreski: ${JSON.stringify(dawne)}`);
  assert.ok(nowe.ziarno < dawne.ziarno * 0.45, `ziarno ${dawne.ziarno.toFixed(3)} → ${nowe.ziarno.toFixed(3)}`);
  for (const [n, r] of Object.entries({ nowe, bliskie, zmieszane })) assert.ok(Math.abs(r.swiatla - 1) < 0.03, `${n}: po rozlaniu zostaje ${r.swiatla.toFixed(3)} światła`);
  U.katPiksela.value = 0;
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

test('bufory: kernele i materiały mieszczą się w ośmiu', () => {
  for (const [k] of gotowe) assert.ok((gotowe.get(k)[2].match(/var<storage/g) || []).length <= 8);
  for (const n of ['wybierz', 'rozkaz', 'promienieSond', 'zbiorSond', 'stanSond']) assert.ok((kernel(S.Q[n])[2].match(/var<storage/g) || []).length <= 8, n);
});

test('kropki: przypadkowy błysk i samotny piksel nie zostają na ścianie, a ściana zachowuje jasność', () => {
  const w = 32, h = 16, pol = THREE.DataUtils.toHalfFloat, z = THREE.DataUtils.fromHalfFloat, f = new Float32Array(3), q = new Uint32Array(f.buffer);
  U.szer.value = w; U.wys.value = h; U.strona.value = 0; U.krok.value = 1; U.wGlab.value.set(0, 0, -1, 40);
  const ustaw = (x, y, P, n, v) => { const i = y * w + x, o = okta(n).map((t) => Math.round((t * 0.5 + 0.5) * 65535)); f.set(P); dane(B.prow).set([q[0], q[1], q[2], ((o[0] | o[1] << 16) & ~3 | 1) >>> 0], 4 * i); dane(B.historia).set([pol(v) | pol(v) << 16, pol(v) | pol(48) << 16], 2 * i); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) ustaw(x, y, [x * 0.1, y * 0.1, 0], [0, 0, 1], (x + y) % 2 ? 1.1 : 0.9);
  ustaw(8, 8, [0.8, 0.8, 0], [0, 0, 1], 12); ustaw(16, 8, [1.6, 0.8, 0], [0, 0, 1], 0); ustaw(24, 8, [2.4, 0.8, -6], [1, 0, 0], 9);      // błysk, dziura i szczelina, przez którą widać wnętrze
  biegnij('wygladzA', 0, w * h);
  const wyn = (x, y) => z(dane(B.gladkie)[2 * (y * w + x)] & 65535);
  for (const [x, n] of [[8, 'błysk'], [16, 'dziura'], [24, 'szczelina']]) assert.ok(Math.abs(wyn(x, 8) - 1) < 0.15, `${n}: ${wyn(x, 8)}`);
  let s = 0; for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) s += wyn(x, y) / (w - 4) / (h - 4); assert.ok(Math.abs(s - 1) < 0.02, `średnia ${s}`);
});

test('kierunek powierzchni idzie z głównego rysunku: zapis zgadza się z odczytem, a szyba i ogień go nie ruszają', async () => {
  const { wepnijNormalne } = await import('../dema/swiatlo-odbite/normalneObrazu.js'), P = THREE.PassNode.prototype, W = THREE.WebGPURenderer.prototype, M = THREE.NodeMaterial.prototype, dawne = [P.getTextureNode, W.setRenderTarget, M.setupOutput];
  const N = wepnijNormalne(), scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(), pas = T.pass(scena, kam, { samples: 4 });
  try {
    pas.getTextureNode('output'); pas.renderTarget.setSize(16, 16);
    assert.deepEqual(pas.renderTarget.textures.map((t) => t.name), ['output', 'normalna']); assert.equal(N.cel(), pas.renderTarget.textures[1]); assert.equal(N.cel().format, THREE.RGFormat);
    renderer.setRenderTarget(pas.renderTarget); assert.ok(renderer.getMRT()?.has('normalna'), 'rozgrzewka poza passem ma te same wyjścia');
    const kod = (m) => { const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.BoxGeometry(), m), renderer); b.material = b.context.material = m; b.scene = scena; b.camera = kam; b.lightsNode = renderer.lighting.getNode(scena, kam); b.lightsNode.setLights([]); b.build(); return b.fragmentShader; };
    const ogien = new THREE.NodeMaterial(); ogien.fragmentNode = T.vec4(1, 0.5, 0, 1); ogien.transparent = true;
    const szyba = new THREE.MeshStandardNodeMaterial({ transparent: true }), K = [new THREE.MeshStandardNodeMaterial(), szyba, ogien].map(kod);
    for (const k of K) assert.match(k, /@location\( ?1 ?\)/, 'każdy materiał pisze oba cele');
    const drugie = (k) => k.slice(k.lastIndexOf('// result')).match(/output\.\w*1\w* = ([^;]+);|m1 = ([^;]+);/)?.[0] ?? k.slice(-400);
    assert.match(drugie(K[1]), /vec4<f32>\( 0\.0, 0\.0, 0\.0, 0\.0 \)|0\.0/); assert.doesNotMatch(drugie(K[0]), /vec4<f32>\( 0\.0, 0\.0, 0\.0, 0\.0 \)/);
    renderer.setRenderTarget(null); assert.equal(renderer.getMRT(), null, 'inne cele nie dostają drugiego wyjścia');
  } finally { [P.getTextureNode, W.setRenderTarget, M.setupOutput] = dawne; }
});

test('kolory: sonda uśredniana przez wiele obiegów zachowuje barwę małego czerwonego neonu', () => {
  // neon świeci w pół procenta kierunków, reszta jest czarna; zwykłe zaokrąglanie robiło zielony i niebieski 1,4 raza za mocne
  const NEON = [40, 1.2, 0.6], P = SONDY.PROMIENI, s = 777, M = new Float32Array(16), e5 = (c) => { const m = Math.max(...c, 1e-7); let e = Math.min(31, Math.max(0, Math.floor(Math.log2(m)) + 16)); const sk = 2 ** (24 - e), q = c.map((v) => Math.min(511, Math.floor(v * sk + 0.5))); return (q[0] | q[1] << 9 | q[2] << 18 | e << 27) >>> 0; };
  const f = new Float32Array([50]), od = new Uint32Array(f.buffer)[0], suma = [0, 0, 0]; let n = 0;
  U.kaskada.value = 5; U.wybor.value = 0; U.ileNaj.value = 96; U.przesun.value = 0; for (const b of [B.sondyE, B.sondyS]) dane(b).fill(0);
  for (let k = 0; k < 400; k++) {
    kolejnyObrot(k * 6, M); U.obrot.value.fromArray(M); U.nr.value = k;
    for (let r = 0; r < P; r++) { const i = r + 0.5, zz = i * -2 / P + 1, a = (i * 0.6180339887 % 1) * 2 * Math.PI, q = Math.sqrt(1 - zz * zz), v = [Math.cos(a) * q, Math.sin(a) * q, zz], d = [0, 1, 2].map((o) => M[o] * v[0] + M[4 + o] * v[1] + M[8 + o] * v[2]); dane(B.promienie).set([d[0] * 0.6 + d[2] * 0.8 > 0.99 ? e5(NEON) : 0, od], 2 * (s * P + r)); }
    biegnij('zbiorSond', s * 64, 64); biegnij('stanSond', s, 1);
    if (k > 150) { n++; for (let o = 0; o < 64; o++) { const u = dane(B.sondyE)[5 * NS * 64 + s * 64 + o], sk = 2 ** ((u >>> 27) - 24); [u & 511, u >>> 9 & 511, u >>> 18 & 511].forEach((v, a) => { suma[a] += v * sk; }); } }
  }
  const [r, g, b] = suma; assert.ok(Math.abs(g / r / 0.03 - 1) < 0.12 && Math.abs(b / r / 0.015 - 1) < 0.12, `zielony ${(g / r / 0.03).toFixed(2)}, niebieski ${(b / r / 0.015).toFixed(2)} raza`);
  U.kaskada.value = 0; U.nr.value = 0; dane(B.sondyS).fill(0); assert.ok(n > 200);
});
