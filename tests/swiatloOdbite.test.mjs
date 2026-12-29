// Światło odbite według idTech 8 (`dema/swiatlo-odbite/`): prawdziwy kod karty liczony w Node na sztucznym placu ze ścianą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { LISTA_WIDOKOW, NC, NS, NV, OC, OV, POZIOMOW, SONDY, WIDOKI, WOKSELE, kaskada, kula, obrotKuli, polozenie } from '../dema/swiatlo-odbite/siatka.js';

const A = atrapaGpu();
A.device.limits.maxStorageBufferBindingSize = A.device.limits.maxBufferSize = 2 ** 31;
const THREE = await import('three/webgpu'), { DataUtils } = THREE;
const { utworzSwiatlo } = await import('../dema/swiatlo-odbite/swiatlo.js');
const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();

const S = utworzSwiatlo({ maksPikseli: 4096 }), { U, B } = S, dane = (b) => b.value.array;
const ekran = new THREE.DataTexture(new Float32Array(4 * 4), 2, 2, THREE.RGBAFormat, THREE.FloatType); ekran.needsUpdate = true;
S.Q.zbierz = S.zbierz(ekran);
// widok miasta: płaska ziemia z paskiem światła, który zajmuje 15% pikseli
const PASEK = [1.5, 0.99, 0.39], swieci = (x) => x % 20 < 3, W = S.rtWidok;
const lustra = new Map([[ekran, { load: () => [0, 0, 0, 1] }], [W.textures[0], { load: () => [0, 0, 1, 1] }], [W.textures[1], { load: () => [0.5, 0.5, 0.5, 1] }],
  [W.textures[2], { load: (x) => swieci(x) ? [...PASEK, 1] : [0, 0, 0, 1] }], [W.depthTexture, { load: () => [0.5, 0, 0, 0] }]]), gotowe = new Map();
/** Kernel z karty jako funkcja JS: biegnij(nazwa, od, ile). */
function biegnij(nazwa, od, ile) {
  if (!gotowe.has(nazwa)) { S.licz(renderer, S.Q[nazwa], 64); const q = srodowisko(renderer, S.Q[nazwa], lustra); gotowe.set(nazwa, [tlumacz(q.kod), q.O]); }
  const [f, O] = gotowe.get(nazwa);
  for (let i = od; i < od + ile; i++) f(i, O);
}

// — scena: ziemia z = 0 na obu poziomach i ściana x = 20 (woksele 20…21), wysoka na 30 m, od y = −40 do 40, zwrócona ku −x
const BOK = 1, POZ = polozenie(0, 0, BOK);
POZ.forEach((p, i) => { U.poz.array[i].set(...p); U.poz.array[POZIOMOW + i].set(...p); });
const okta = (n) => { const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let x = n[0] / s, y = n[1] / s; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return [x, y]; };
const e5 = (c) => { const m = Math.max(...c, 1e-7); let e = Math.min(31, Math.max(0, Math.floor(Math.log2(m)) + 16)); let s = 2 ** (24 - e); if (Math.floor(m * s + 0.5) >= 512) { e++; s /= 2; } const q = c.map((v) => Math.floor(v * s + 0.5)); return (q[0] | q[1] << 9 | q[2] << 18 | e << 27) >>> 0; };
const zE5 = (u) => [u & 511, u >>> 9 & 511, u >>> 18 & 511].map((v) => v * 2 ** ((u >>> 27) - 24));
function postaw(lv, x, y, z, n, barwa, wlasne = [0, 0, 0]) {
  const p = POZ[lv], c = [Math.floor((x - p[0]) / p[3]), Math.floor((y - p[1]) / p[3]), Math.floor((z - p[2]) / p[3])];
  const i = c[0] + c[1] * 256 + c[2] * 65536 + OV[lv], o = okta(n).map((v) => Math.round((v * 0.5 + 0.5) * 255));
  dane(B.mat)[i] = (o[0] | o[1] << 8 | Math.round(barwa[0] * 31) << 16 | Math.round(barwa[1] * 63) << 21 | Math.round(barwa[2] * 31) << 27) >>> 0;
  dane(B.wlasne)[i] = e5(wlasne); dane(B.rad)[i] = (dane(B.wlasne)[i] | 1) >>> 0;
  dane(B.cegly)[(c[0] >> 3) + (c[1] >> 3) * 32 + (c[2] >> 3) * 1024 + OC[lv]] = 1;
  return i;
}
const SZARY = [0.5, 0.5, 0.5], CZERWONY = [0.8, 0.1, 0.1];
for (let y = -128; y < 128; y++) for (let x = -128; x < 128; x++) { postaw(0, x + 0.5, y + 0.5, -0.5, [0, 0, 1], SZARY); postaw(1, 4 * x + 2, 4 * y + 2, -2, [0, 0, 1], SZARY); postaw(2, 16 * x + 8, 16 * y + 8, -8, [0, 0, 1], SZARY); }
const sciana = []; for (let y = -40; y < 40; y++) for (let z = 0; z < 30; z++) sciana.push(postaw(0, 20.5, y + 0.5, z + 0.5, [-1, 0, 0], CZERWONY));
const ziemia = (x, y) => (Math.floor(x) + 128) + (Math.floor(y) + 128) * 256 + 65536;

const NIEBO = 0.5, SLONCE = 1;
U.zenit.value.set(NIEBO, NIEBO, NIEBO); U.spod.value.set(NIEBO, NIEBO, NIEBO); U.luna.value.set(0, 0, 0);
const kier = new THREE.Vector3(-1, 0, 1).normalize(); U.doSlonca.value.copy(kier); U.slonce.value.set(SLONCE, SLONCE, SLONCE);
for (let k = 0; k < SONDY.KASKAD; k++) U.rog.array[k].set(...kaskada(k, 0, 0, BOK));
U.czescCo.value = 1; U.czescOd.value = 0;

test('siatka: adresy mieszczą się w buforach, ziemia leży na granicy wokseli, widoki patrzą z góry', () => {
  assert.equal(NV, 256 * 256 * WOKSELE.WYS.reduce((s, w) => s + w)); assert.ok(LISTA_WIDOKOW.length === 59 && LISTA_WIDOKOW.every(([p]) => p < POZIOMOW));
  for (const bok of [0.5, 1, 2]) assert.ok((WOKSELE.WYS[2] - WOKSELE.ZAPAS) * bok * WOKSELE.SKALA[2] >= 360, 'najgrubszy poziom sięga nad cytadelę'); assert.equal(NC * 512, NV);
  for (const [i, p] of polozenie(1234.5, -987.6, 0.5).entries()) { assert.ok(Number.isInteger(-p[2] / p[3])); const q = kula(p, i); assert.ok(q.r > 128 * p[3]); }
  assert.equal(WIDOKI.length, 25);
  for (const w of WIDOKI) { assert.ok(Math.abs(Math.hypot(...w) - 1) < 1e-9); assert.ok(w[2] > 0.35); }
  const m = obrotKuli(0.3, 0.6, 0.9), dl = (i) => Math.hypot(m[i], m[i + 1], m[i + 2]);
  for (const i of [0, 4, 8]) assert.ok(Math.abs(dl(i) - 1) < 1e-6);
});

test('woksele: Słońce świeci na otwartą ziemię i ścianę, a za ścianą jest cień', () => {
  biegnij('swiec', ziemia(-60, 0), 1); biegnij('swiec', ziemia(27, 0), 1);
  const wSloncu = zE5(dane(B.rad)[ziemia(-60, 0)]), wCieniu = zE5(dane(B.rad)[ziemia(27, 0)]);
  // barwa 5/6-bitowa: szary 0,5 to 16/31 i 32/63; bez sond niebo daje pół radiancji
  assert.ok(Math.abs(wSloncu[1] - 32 / 63 * (Math.SQRT1_2 + NIEBO / 2)) < 0.01, `słońce ${wSloncu}`);
  assert.ok(Math.abs(wCieniu[1] - 32 / 63 * NIEBO / 2) < 0.01, `cień ${wCieniu}`);
});

test('woksele: pasek na 15% kostki świeci jak 15% kostki, a nie jak cała', () => {
  // cały widok 2048 × 2048 mieści się w jednym wokselu ziemi (100…101, 0…1)
  U.poziom.value = 0; U.odVP.value.makeScale(0.45, 0.45, 0).setPosition(100.5, 0.5, 0);
  // raz poza cytadelą, raz w jej promieniu: jej okna oświetlają okolicę 6 razy mocniej, niż świecą na ekranie
  const i = ziemia(100, 0), promien = U.cytadela.value.z;
  for (const [r, razy] of [[50, 1], [promien, 6]]) {
    U.cytadela.value.z = r;
    for (const y of [100, 900, 1900]) biegnij('wpisz', y * 2048 + 1000, 400);
    biegnij('usrednij', i, 1);
    const w = zE5(dane(B.wlasne)[NV + i]);
    PASEK.forEach((v, k) => assert.ok(Math.abs(w[k] - v * 0.15 * razy) < 0.01 * razy, `× ${razy}: kostka ${w}`));
    biegnij('czysc', i, 1);
  }
  assert.equal(dane(B.wlasne)[NV + i] + dane(B.rad)[NV + i] + dane(B.suma)[i], 0);
});

test('sondy: pod gołym niebem dach sondy widzi niebo, spód ziemię, a sonda pod ziemią jest wyłączona', () => {
  for (let y = -60; y < 60; y++) biegnij('swiec', ziemia(-90, y), 118);
  for (const i of sciana) biegnij('swiec', i, 1);
  U.kaskada.value = 0;
  const R = kaskada(0, 0, 0, BOK), nr = (x, y, z) => { const m = (v) => ((v % 16) + 16) % 16; return m(x) + m(y) * 16 + m(z) * 256; };
  const wolna = nr(-6, 0, 2), podZiemia = nr(-6, 0, -1);
  for (let w = 0; w < 6; w++) {
    U.obrot.value.fromArray(obrotKuli(0.13 + w * 0.11, (w * 0.37) % 1, (w * 0.71) % 1));
    for (const s of [wolna, podZiemia]) { biegnij('promienieSond', s * 64, 64); biegnij('zbiorSond', s * 64, 64); biegnij('stanSond', s, 1); }
  }
  assert.equal(R[3], 4);
  const st = (s) => dane(B.sondyS)[2 * s + 1];
  assert.equal(st(wolna) >>> 16 & 1, 1); assert.equal(st(wolna) >>> 8 & 255, 6); assert.equal(st(podZiemia) >>> 16 & 1, 0);
  const E = (s, o) => zE5(dane(B.sondyE)[s * 64 + o]), gora = E(wolna, 3 + 3 * 8), dol = E(wolna, 0);
  assert.ok(Math.abs(gora[1] - NIEBO) < 0.06, `góra ${gora}`);
  assert.ok(dol[1] > 0.3 && dol[1] < 0.6, `dół ${dol}`);        // jasna ziemia w Słońcu: 0,5 · (0,707 + 0,25)
});

/** Ustawia piksel połówkowego obrazu 64 × 64 w punkcie świata. */
function piksel(i, P, n, lisc = false) {
  const f = new Float32Array(P), q = new Uint32Array(f.buffer), o = okta(n).map((v) => Math.round((v * 0.5 + 0.5) * 65535));
  dane(B.prow).set([q[0], q[1], q[2], ((o[0] | o[1] << 16) & ~3 | 1 | (lisc ? 2 : 0)) >>> 0], 4 * i);
}
const srednia = (n, P, N, klatek = 160) => {
  const s = [0, 0, 0];
  piksel(n, P, N);
  for (let k = 0; k < klatek; k++) { U.nr.value = k; biegnij('zbierz', n, 1); const a = dane(B.surowe)[2 * n], b = dane(B.surowe)[2 * n + 1]; [a & 65535, a >>> 16, b & 65535].forEach((h, i) => { s[i] += DataUtils.fromHalfFloat(h) / klatek; }); }
  return s;
};

test('piksel: na placu wychodzi jasność nieba, pod czerwoną ścianą ziemia czerwienieje', () => {
  U.szer.value = 64; U.wys.value = 64; U.pelne.value.set(128, 128); U.ekranem.value = 0; U.wGlab.value.set(0, 0, -1, 100);
  const plac = srednia(5, [-60, 0, 0], [0, 0, 1]), podSciana = srednia(6, [17, 0, 0], [0, 0, 1]);
  assert.ok(plac.every((v) => Math.abs(v - NIEBO) < 0.03), `plac ${plac}`);
  assert.ok(podSciana[0] > podSciana[1] * 1.5, `pod ścianą ${podSciana}`);
  // ściana zasłania blisko połowę nieba i sama świeci odbitym Słońcem
  assert.ok(podSciana[2] < NIEBO * 0.75 && podSciana[2] > NIEBO * 0.4, `pod ścianą ${podSciana}`);
});

test('noc: pasek na krawędzi balkonu świeci na zewnątrz, więc ściana za nim zostaje ciemna, a ulica przed nim jasna', () => {
  // paski co 3 m na krawędzi płyt wysuniętych metr przed ścianę x = 60; bez nieba i Słońca
  const ZLOTO = [1.5, 0.99, 0.39], zapas = [U.zenit, U.spod, U.slonce].map((u) => u.value.clone());
  for (const u of [U.zenit, U.spod, U.slonce]) u.value.set(0, 0, 0);
  for (let y = -40; y < 40; y++) for (let z = 0; z < 30; z++) { postaw(0, 60.5, y + 0.5, z + 0.5, [-1, 0, 0], SZARY); if (z % 3 === 0) postaw(0, 59.5, y + 0.5, z + 0.5, [-1, 0, 0], SZARY, ZLOTO); }
  const jasnosc = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], naScianie = jasnosc(srednia(7, [60, 0, 13.5], [-1, 0, 0])), naprzeciwko = jasnosc(srednia(8, [54, 0, 13.5], [1, 0, 0]));
  assert.ok(naprzeciwko > 0.2, `naprzeciwko ${naprzeciwko}`);
  assert.ok(naScianie < 0.01, `ściana za paskiem ${naScianie}`);
  [U.zenit, U.spod, U.slonce].forEach((u, i) => u.value.copy(zapas[i]));
});

test('prawdziwa noc: liść bierze światło z sond, bez szumu pojedynczych promieni', () => {
  U.liscie.value = 1; piksel(9, [-22, 2, 10], [0, 0, 1], true);      // środek sondy policzonej wyżej
  const z = [0, 7, 33].map((k) => { U.nr.value = k; biegnij('zbierz', 9, 1); return DataUtils.fromHalfFloat(dane(B.surowe)[18] >>> 16); });
  assert.ok(z.every((v) => v === z[0]) && Math.abs(z[0] - NIEBO) < 0.08, `${z}`);
  // zwykły piksel pod czerwoną ścianą: raz trafia w ścianę, raz w niebo
  U.liscie.value = 0; piksel(9, [17, 0, 0], [0, 0, 1]);
  const p = Array.from({ length: 12 }, (_, k) => { U.nr.value = k; biegnij('zbierz', 9, 1); return dane(B.surowe)[18]; });
  assert.ok(p.some((v) => v !== p[0]));
});

test('piksel: odszumianie zachowuje średnią i nie miesza dwóch płaszczyzn', () => {
  U.dawneVP.value.identity(); U.reset.value = 1; U.strona.value = 0; U.krok.value = 1;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const i = y * 64 + x, ziem = x < 4; piksel(i, ziem ? [x * 0.05, y * 0.05, 0] : [0.2, y * 0.05, (x - 4) * 0.05], ziem ? [0, 0, 1] : [-1, 0, 0]);
    const v = ziem ? ((x + y) % 2 ? 1.2 : 0.8) : 5; dane(B.surowe).set([(DataUtils.toHalfFloat(v) | DataUtils.toHalfFloat(v) << 16) >>> 0, (DataUtils.toHalfFloat(v) | DataUtils.toHalfFloat(1) << 16) >>> 0], 2 * i);
  }
  for (let y = 0; y < 8; y++) { biegnij('rozlej', y * 64, 8); biegnij('czasowo', y * 64, 8); }
  for (let y = 0; y < 8; y++) biegnij('wygladzA', y * 64, 8);
  const gl = (x, y) => DataUtils.fromHalfFloat(dane(B.gladkie)[2 * (y * 64 + x)] & 65535);
  assert.ok(Math.abs(gl(2, 3) - 1) < 0.08, `ziemia ${gl(2, 3)}`);
  assert.ok(gl(3, 3) < 1.3, `ziemia przy ścianie ${gl(3, 3)}`); assert.ok(Math.abs(gl(5, 3) - 5) < 0.1, `ściana ${gl(5, 3)}`);
});

test('ustawienia: żaden kernel nie bierze więcej niż ośmiu buforów, a karta dostaje najwyżej 1024 grupy na oś', () => {
  for (const [n, k] of Object.entries(S.Q)) {
    S.licz(renderer, k, NV); assert.ok(k.grupy.every((c) => c >= 1 && c <= 1024), n); assert.ok(k.grupy[0] * k.grupy[1] * 64 >= NV, n);
    const { kod } = srodowisko(renderer, k, new Map([...lustra, ...[S.rtKadr, S.rtWidok].flatMap((r) => [...r.textures, r.depthTexture].map((t) => [t, { load: () => [0, 0, 0, 0] }]))]));
    assert.ok((kod.match(/var<storage/g) || []).length <= 8, n);
  }
  assert.equal(NS * SONDY.PROMIENI, 262144);
});

test('wpięcie: materiał ściany i liści czyta nowe światło, a nocna jasność drzew ma wyłącznik', async () => {
  const T = await import('three/tsl'), { wepnijSwiatlo } = await import('../dema/swiatlo-odbite/model.js'), { NIEBO: N } = await import('../dema/propy-miasta/material.js');
  const przed = [...N.otoczenieGora[1]];
  wepnijSwiatlo(S);
  assert.ok(N.otoczenieGora[1].every((w) => w.isNode) && przed.every(Number.isFinite) && N.otoczenieGora[0].every(Number.isFinite));
  const scena = new THREE.Scene(), slonce = new THREE.DirectionalLight(), kam = new THREE.PerspectiveCamera(); scena.add(slonce);
  for (const m of [new THREE.MeshStandardNodeMaterial(), new THREE.MeshLambertNodeMaterial()]) {
    m.emissiveNode = T.vec3(...N.otoczenieGora[1]);
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.BoxGeometry(), m), renderer);
    b.material = b.context.material = m; b.scene = scena; b.camera = kam; b.lightsNode = renderer.lighting.getNode(scena, kam); b.lightsNode.setLights([slonce]); b.build();
    assert.match(b.fragmentShader, /var<storage, read> goWynik/, m.type); assert.equal((b.fragmentShader.match(/var<storage/g) || []).length, 4);      // wynik i trzy bufory sond dla miejsc, których nie było na obrazie
  }
  delete Object.prototype.widokNieba;
});
