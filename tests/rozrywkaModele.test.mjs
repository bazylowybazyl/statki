// Modele rozrywki miasta (stadiony, kasyna, hotele; `scripts/blender/miasto-rozrywka/`): umowa tn-1, działka z katalogu gry, budżet
// trójkątów, części wydarzeń i dachu, pola widowni i ekranów.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rozpakujTnm } from '../dema/budowa-miasta/paczkaTn.js';
import { readFileSync, readdirSync } from 'node:fs';
import { BUDOWLE_ROZRYWKI } from '../src/game/cityBuilder/rozrywkaLiczby.js';

const TN2 = new URL('../dema/budynki-miasta/tn2/', import.meta.url), json = (n) => JSON.parse(readFileSync(new URL(n, TN2), 'utf8'));
const MODELE = readdirSync(TN2).map((f) => /^tn-bo-((?:stadion|kasyno|hotel)-.+)\.json$/.exec(f)?.[1]).filter(Boolean);
/** Najwięcej trójkątów [z bliska, z daleka] po konwersji; w hotelach i większych stadionach 8–21 tys. z bliska to krzewy i drzewka z liśćmi. */
const TAFLE = new Set([4, 23, 28]);                          // okno, okno biura, szkło hali
const BUDZET = { 'stadion-maly': [30000, 5400], 'stadion-duzy': [70000, 10000], 'stadion-galaktyczny': [106000, 17500], 'kasyno-male': [56000, 6200], 'kasyno-lodzik': [14000, 2600], 'kasyno-miejskie': [98000, 14800], 'kasyno-luksusowe': [94000, 16800],
  'hotel-tani': [22000, 2600], 'hotel-miejski': [37000, 4300], 'hotel-luksusowy': [60000, 5200] };
/** Poziom z bliska (paczka `tn-bo-<rodzaj>-blisko.tnm`), limit uzgodniony z sesją budowli: kasyno ma za szkłem salę gry z ludźmi. */
const BLISKO = { 'kasyno-male': 175000, 'kasyno-miejskie': 240000, 'kasyno-luksusowe': 240000 };
const RUCHY = ['obrot', 'wahadlo', 'przesuw', 'stoi', 'stan-obrot', 'stan-przesuw'], WYDARZENIA = ['pusty', 'mecz', 'koncert', 'gala', 'tor', 'festyn'], WSZYSTKIE = (1 << WYDARZENIA.length) - 1;
const ROLA = { ekran: 16, szyba: 31 };

function glb(plik) {
  const b = readFileSync(new URL(plik, TN2)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), od = 28 + n, wyn = {};
  const TYP = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }, ILE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const tab = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], [T, dziel] = TYP[a.componentType], k = ILE[a.type], w = T.BYTES_PER_ELEMENT, krok = v.byteStride || k * w, p = od + (v.byteOffset || 0) + (a.byteOffset || 0), o = new Float64Array(a.count * k);
    const dv = new DataView(b.buffer, b.byteOffset), czyt = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let i2 = 0; i2 < a.count; i2++) for (let c = 0; c < k; c++) o[i2 * k + c] = dv[czyt](p + i2 * krok + c * w, true) / (a.normalized ? dziel : 1);
    return { o, k, n: a.count };
  };
  for (const w of j.nodes) if (w.mesh !== undefined) { const p = j.meshes[w.mesh].primitives[0]; wyn[w.name] = { ...Object.fromEntries(Object.entries(p.attributes).map(([a, i]) => [a, tab(i)])), idx: tab(p.indices) }; }
  return wyn;
}

test('są modele do sprawdzenia i każdy ma wpis w spisie oraz w katalogu gry', () => {
  assert.ok(MODELE.length >= 5, MODELE.join()); const spis = json('spis-osobne.json').modele;
  for (const m of MODELE) { assert.ok(spis.includes(`tn-bo-${m}`), `${m}: brak w spis-osobne.json`); assert.ok(BUDOWLE_ROZRYWKI[m], `${m}: brak w rozrywkaLiczby.js`); assert.ok(BUDZET[m], `${m}: brak budżetu`); }
});

for (const m of MODELE) test(`${m}: działka, budżet, części ruchome i dane wierzchołków`, () => {
  const R = json(`tn-bo-${m}.json`), K = BUDOWLE_ROZRYWKI[m]; assert.equal(R.umowa, 'tn-1'); assert.deepEqual([...R.dzialka], [K.dl, K.gl], 'działka jak w katalogu gry'); assert.equal(R.wystaje, 0);
  for (const [o, pol] of [[0, K.dl / 2], [1, K.gl / 2]]) assert.ok(R.zakres.min[o] >= -pol - 0.01 && R.zakres.max[o] <= pol + 0.01, `${m} wystaje poza działkę: ${JSON.stringify(R.zakres)}`);
  assert.ok(R.zakres.min[2] > -0.2, 'nic pod gruntem'); assert.ok(R.punkty.some((p) => p.nazwa.startsWith('M_wejscie')), 'wejście');
  if (m.startsWith('hotel')) { assert.ok(R.pokoje > 0); assert.ok(R.punkty.some((p) => p.nazwa.startsWith('M_ladowisko')), 'lądowisko latających aut'); }
  R.ruch.forEach((r) => { assert.ok(RUCHY.includes(r.typ), `${r.nazwa}: ruch „${r.typ}”`); assert.ok((r.maska || 0) <= WSZYSTKIE); if (r.typ === 'stoi') assert.ok(r.maska > 0, `${r.nazwa}: część bez ruchu ma maskę`); });
  const G = glb(`tn-bo-${m}.glb`);
  for (const [i, lod] of ['lod0', 'lod1'].entries()) {
    const g = G[lod]; assert.ok(g, lod); assert.ok(g.idx.n / 3 <= BUDZET[m][i], `${m} ${lod}: ${g.idx.n / 3} trójkątów, budżet ${BUDZET[m][i]}`);
    for (const a of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0', '_ROLA', '_PAR']) { assert.ok(g[a], `${lod}: ${a}`); assert.ok(g[a].o.every(Number.isFinite), `${lod}: ${a} z nieliczbą`); }
    for (let k = 0; k < g._ROLA.n; k++) { const r = g._ROLA.o[k * g._ROLA.k], c = Math.round(r); assert.ok(c >= 0 && c < 64 && (r === c || (r > c && r - c <= 0.4 && TAFLE.has(c % 32))), `rola ${r}`); }      // ułamek to klucz okna z `klucze_dali.py`
    if (R.ruch.length) { assert.ok(g._RUCH, `${lod}: brak _RUCH`); assert.ok(g._RUCH.o.every((v) => v >= 0 && v <= R.ruch.length)); }
    for (let k = 0; k < g.NORMAL.n; k++) { const [x, y, z] = g.NORMAL.o.subarray(3 * k, 3 * k + 3); assert.ok(Math.abs(Math.sqrt(x * x + y * y + z * z) - 1) < 0.05, `${lod}: normalna ${x}, ${y}, ${z}`); }
  }
});

for (const m of MODELE.filter((q) => q.startsWith('stadion'))) test(`${m}: wydarzenia, dach i widownia`, () => {
  const R = json(`tn-bo-${m}.json`), G = glb(`tn-bo-${m}.glb`); assert.deepEqual(R.wydarzenia, WYDARZENIA);
  assert.ok(R.dach && R.ruch.some((r) => r.typ.startsWith('stan-') && r.cien), 'dach jedzie ze stanu budowli i rzuca cień');
  // murawa: w każdym wydarzeniu najwyżej jedna wersja (dzienna albo w świetle masztów); na koncercie i gali przykrywa ją publiczność
  const murawy = R.ruch.filter((r) => /murawa/.test(r.nazwa)).map((r) => r.maska), razem = murawy.reduce((s, q) => s | q, 0); assert.ok(murawy.length > 1);
  assert.equal(murawy.reduce((s, q) => s + q, 0), razem, 'dwie murawy naraz'); assert.equal(razem | 4 | (R.ruch.some((r) => r.nazwa === 'im_gala') ? 8 : 0), WSZYSTKIE, 'wydarzenie bez murawy');
  for (const lod of ['lod0', 'lod1']) {
    const g = G[lod], rodzaje = new Map();
    for (let k = 0; k < g._ROLA.n; k++) {
      if (g._ROLA.o[k * g._ROLA.k] % 32 !== ROLA.ekran) continue;
      const [w, h, rodzaj] = g._PAR.o.subarray(3 * k, 3 * k + 3); if (rodzaj < 4) continue; const q = rodzaje.get(rodzaj) || { u: [1, 0], v: [1, 0], w, h }; rodzaje.set(rodzaj, q);
      for (const [o, i] of [['u', 0], ['v', 1]]) { const c = g.TEXCOORD_1.o[2 * k + i]; q[o][0] = Math.min(q[o][0], c); q[o][1] = Math.max(q[o][1], c); }
      if (rodzaj === 4) assert.equal(w % 24, 0, 'trybuna dzieli się na całe sektory');
    }
    assert.ok(rodzaje.has(4), `${lod}: trybuna`); for (const [r, q] of rodzaje) for (const o of ['u', 'v']) assert.ok(q[o][0] < 0.05 && q[o][1] > 0.95, `${lod}: pole ${r} pokrywa cały zakres ${o}: ${q[o]}`);
    if (lod === 'lod0') for (const r of [5, 6, 7, 8]) assert.ok(rodzaje.has(r), `pole widowni albo ekranu ${r}`);
  }
});

// ---- dach widziany z góry: zamknięty zakrywa cały otwór, otwarty go odsłania
/** Otwór nad boiskiem: środek, półosie i wykładnik owalu [m]. */
const OTWOR = { 'stadion-maly': [0, 5, 49, 34, 2.6], 'stadion-duzy': [0, 5, 59, 59, 2], 'stadion-galaktyczny': [0, 2, 132, 108, 2.3] };
/** Część jadąca ze stanem budowli w pozie zamkniętej, najpierw sama, potem z rodzicem (jak `ruchTn`). */
function zamknij(p, nr, ruch) {
  for (let r = ruch[nr - 1]; r; r = ruch[r.rodzic - 1]) {
    const o = r.os; if (r.typ === 'stan-przesuw') { for (let c = 0; c < 3; c++) p[c] += o[c] * r.zakres; continue; }
    const t = r.zakres * Math.PI / 180, cs = Math.cos(t), sn = Math.sin(t), [x, y, z] = [0, 1, 2].map((c) => p[c] - r.srodek[c]), d = o[0] * x + o[1] * y + o[2] * z;
    p = [x * cs + (o[1] * z - o[2] * y) * sn, y * cs + (o[2] * x - o[0] * z) * sn, z * cs + (o[0] * y - o[1] * x) * sn].map((v, c) => v + r.srodek[c] + o[c] * d * (1 - cs));
  }
  return p;
}
/** Jaką część otworu zakrywają z góry części dachu (siatka pól co 2 m). */
function zakryte(g, ruch, [cx, cy, a, b, w], zamkniety) {
  const K = 2, nx = Math.ceil(2 * a / K), ny = Math.ceil(2 * b / K), Z = new Uint8Array(nx * ny), dach = ruch.map((r) => r.typ.startsWith('stan-')); let razem = 0, ile = 0;
  for (let t = 0; t < g.idx.n; t += 3) {
    const nr = g._RUCH.o[g.idx.o[t]]; if (!nr || !dach[nr - 1]) continue;
    const V = [0, 1, 2].map((c) => { const i = 3 * g.idx.o[t + c], p = [g.POSITION.o[i], -g.POSITION.o[i + 2], g.POSITION.o[i + 1]]; return zamkniety ? zamknij(p, nr, ruch) : p; });
    const x = V.map((p) => (p[0] - cx + a) / K - 0.5), y = V.map((p) => (p[1] - cy + b) / K - 0.5), D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 1e-9) continue;
    for (let v = Math.max(0, Math.ceil(Math.min(...y))); v <= Math.min(ny - 1, Math.max(...y)); v++) for (let u = Math.max(0, Math.ceil(Math.min(...x))); u <= Math.min(nx - 1, Math.max(...x)); u++) {
      const s = ((x[1] - u) * (y[2] - v) - (x[2] - u) * (y[1] - v)) / D, q = ((x[2] - u) * (y[0] - v) - (x[0] - u) * (y[2] - v)) / D; if (s >= -1e-9 && q >= -1e-9 && s + q <= 1 + 1e-9) Z[v * nx + u] = 1;
    }
  }
  for (let v = 0; v < ny; v++) for (let u = 0; u < nx; u++) if (Math.abs(((u + 0.5) * K - a) / a) ** w + Math.abs(((v + 0.5) * K - b) / b) ** w <= 0.985 ** w) { razem++; ile += Z[v * nx + u]; }
  return ile / razem;
}
for (const [m, otwor] of Object.entries(OTWOR)) if (MODELE.includes(m)) test(`${m}: zamknięty dach nie ma dziury, a otwarty odsłania boisko`, () => {
  const R = json(`tn-bo-${m}.json`), G = glb(`tn-bo-${m}.glb`);
  for (const lod of ['lod0', 'lod1']) { const z = zakryte(G[lod], R.ruch, otwor, true), o = zakryte(G[lod], R.ruch, otwor, false); assert.ok(z > 0.998, `${lod}: zamknięty zakrywa ${(100 * z).toFixed(1)}%`); assert.ok(o < 0.4, `${lod}: otwarty zasłania ${(100 * o).toFixed(1)}%`); }
});

for (const m of MODELE.filter((q) => q.startsWith('kasyno-'))) test(`${m}: żarówki są okrągłe, bo metr listwy to metr wzoru`, () => {      // listwa dookoła budynku liczona ścianami dawała bańki rozciągnięte do siedmiu razy
  const G = glb(`tn-bo-${m}.glb`), wek = (g, i, j) => [0, 1, 2].map((c) => g.POSITION.o[3 * j + c] - g.POSITION.o[3 * i + c]), dl = (v) => Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);
  for (const lod of ['lod0', 'lod1']) {
    const g = G[lod]; let razem = 0, zle = 0;
    for (let t = 0; t < g.idx.n; t += 3) {
      const [i, j, k] = [0, 1, 2].map((c) => g.idx.o[t + c]), W = g._PAR.o[3 * i], H = g._PAR.o[3 * i + 1]; if (Math.round(g._ROLA.o[i * g._ROLA.k]) % 32 !== 16 || Math.round(g._PAR.o[3 * i + 2]) !== 10 || Math.abs(W - 37.2) < 0.01) continue;
      const e1 = wek(g, i, j), e2 = wek(g, i, k), uv = (q, z) => [(g.TEXCOORD_1.o[2 * z] - g.TEXCOORD_1.o[2 * q]) * W, (g.TEXCOORD_1.o[2 * z + 1] - g.TEXCOORD_1.o[2 * q + 1]) * H], [a1, b1] = uv(i, j), [a2, b2] = uv(i, k), D = a1 * b2 - a2 * b1; if (Math.abs(D) < 1e-9) continue;
      const su = dl(e1.map((v, c) => (v * b2 - e2[c] * b1) / D)), sv = dl(e1.map((v, c) => (e2[c] * a1 - v * a2) / D)), pole = Math.abs(D) * su * sv / 2; razem += pole; if (su / sv > 1.35 || su / sv < 0.74) zle += pole;
    }
    assert.ok(zle <= 0.02 * razem, `${lod}: ${zle.toFixed(1)} z ${razem.toFixed(1)} m² listew ma złą skalę`);
  }
});
for (const m of Object.keys(BLISKO).filter((q) => MODELE.includes(q))) test(`${m}: poziom z bliska ma te same role, części ruchome i obrys co bliski`, async () => {
  const R = json(`tn-bo-${m}.json`), A = glb(`tn-bo-${m}.glb`).lod0; assert.equal(R.blisko?.plik, `tn-bo-${m}-blisko.tnm`, 'spakuj go: zbuduj.py <rodzaj> blisko');
  const plik = readFileSync(new URL(`../dema/budynki-miasta/tn2/${R.blisko.plik}`, import.meta.url)), g = await rozpakujTnm(plik.buffer.slice(plik.byteOffset, plik.byteOffset + plik.byteLength), { ruchOd: 0, mnoznik: 64 }), n = g.pos.length / 3;
  const ile = (g.idx.length + (g.para?.length ?? 0)) / 3; assert.equal(R.blisko.trojkaty, g.idx.length / 3); assert.ok(ile <= BLISKO[m], `${ile} trójkątów, limit ${BLISKO[m]}`);
  const zPliku = Array.from({ length: n }, (_, v) => Math.round(g.fl[v * 7 + 2])), role = new Set(zPliku.map((r) => r % 32)), ruchy = new Set(zPliku.map((r) => Math.floor(r / 64)));      // w paczce rola niesie numer ruchu razy 64
  const roleA = new Set(Array.from({ length: A._ROLA.n }, (_, k) => Math.round(A._ROLA.o[k * A._ROLA.k]) % 32)); for (const r of roleA) assert.ok(role.has(r), `rola ${r} znika z bliska`); assert.deepEqual([...ruchy].sort(), [...new Set(A._RUCH.o)].sort(), 'części ruchome');
  const zakres = (ile, f) => { let a = Infinity, b = -Infinity; for (let k = 0; k < ile; k++) { const v = f(k); a = Math.min(a, v); b = Math.max(b, v); } return [a, b]; };
  [[0, 0, 1], [1, 2, -1], [2, 1, 1]].forEach(([c, d, znak]) => { const [a, b] = zakres(A.POSITION.n, (k) => znak * A.POSITION.o[k * 3 + d]), [x, y] = zakres(n, (k) => g.pos[k * 3 + c]); assert.ok(Math.abs(a - x) < 0.3 && Math.abs(b - y) < 0.3, `oś ${c}: ${a}…${b} i ${x}…${y}`); });      // GLB ma Y w górę
  for (const a of ['pos', 'nor', 'fl']) assert.ok(g[a].every(Number.isFinite), `${a} z nieliczbą`);
});

for (const r of ['kasyno-male', 'kasyno-miejskie', 'kasyno-luksusowe']) test(`${r}: z daleka świecą te same okna co z ulicy`, () => {
  const W = glb(`tn-bo-${r}.glb`), okna = (q) => new Set(Array.from({ length: q._ROLA.n }, (_, k) => k * q._ROLA.k).filter((k) => Math.round(q._ROLA.o[k]) === 4).map((k) => q._ROLA.o[k + 1]));
  const blisko = okna(W.lod0), daleko = [...okna(W.lod1)], obce = daleko.filter((n) => !blisko.has(n)); assert.ok(daleko.length > 8, `${daleko.length} okien`); assert.deepEqual(obce, [], 'okna z własnym numerem');
});

test('w kasynie nie ma dzieci: postacie 6 i 12 z biblioteki ludzi nie są gośćmi', () => {
  const s = readFileSync(new URL('../scripts/blender/miasto-rozrywka/postacie.py', import.meta.url), 'utf8'), goscie = /GOSCIE, PROSTE, PORTIER = \(([^)]*)\)/.exec(s)[1].split(',').map(Number); assert.ok(goscie.length > 3 && !goscie.includes(6) && !goscie.includes(12), goscie.join());
});
