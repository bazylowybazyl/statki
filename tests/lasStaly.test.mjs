// Las, który stoi wokół miasta: ruch kamery niczego nie dosiewa, a tam, gdzie płatu jeszcze nie ma, granica rysunku jest bliżej niż brak.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_M, PLACE_T } from '../src/data/formatTerenu.js';
import { probka, przygotujPole } from '../src/game/planeta21/pole.js';
import { DALEKI_LAS, zegarSiania } from '../dema/planeta-seamless/roslinnosc.js';
import { LAS_STALY, ZASIEG_DRZEW, oknoDrzew, oknoZagajnikow, wzoryZagajnikow } from '../dema/planeta-seamless/gestyLas.js';
import { oknoNaStale, zasiegBezDziur } from '../dema/planeta-seamless/oknoNaStale.js';

const R = 5675000, w = 32, h = 16, kod = (v, Z) => Math.round((v - Z.lo) / (Z.hi - Z.lo) * 255);
const p = przygotujPole({ width: w, height: h, data: new Uint8Array(w * h * 4), heightM: new Int16Array(w * h).fill(700),
  temp: new Uint8Array(w * h).fill(kod(0.8, PLACE_T)), moist: new Uint8Array(w * h).fill(kod(0.5, PLACE_M)) }, R, 21);
const LON = 1.2, LAT = 0.21, PLAT = 920 * 4 / 4.48, zegar = zegarSiania(() => 0), zawsze = () => true;
const lonOd = m => LON + m / (R * Math.cos(LAT)), latOd = m => LAT + m / R;
/** Kadr: stożek 60° w stronę `az` [stopnie od wschodu]. */
const kadr = az => (e, n, r) => { const a = az * Math.PI / 180, wzdluz = e * Math.cos(a) + n * Math.sin(a), wBok = Math.abs(-e * Math.sin(a) + n * Math.cos(a)); return wzdluz > -r && wBok < Math.max(0, wzdluz) * 0.577 + r * 1.2; };
const zagajniki = () => { const o = oknoZagajnikow(p, zegar, LAS_STALY.zagajniki); return { o, S: oknoNaStale(p, o, { bok: PLAT, bokOkna: LAS_STALY.zagajniki, zasieg: DALEKI_LAS }) }; };
/** Ile płatów, których środek leży bliżej niż `r` od oka i jest w kadrze, nie ma jeszcze lasu. */
function dziury({ o, S }, lon, lat, r, K, bok = PLAT) {
  const ma = new Set(o.stan.map(q => q.i + ',' + q.j)), py = (lat / Math.PI + 0.5) * o.pasy, ile = Math.ceil(r / bok) + 1;
  let n = 0;
  for (let y = -ile; y <= ile; y++) { const j = Math.floor(py) + y, kol = o.kolumnyPasa(j), px = lon / (2 * Math.PI) * kol, szer = 2 * Math.PI * R * Math.cos(lat) / kol;
    for (let x = -ile; x <= ile; x++) { const i = Math.floor(px) + x, e = (i + 0.5 - px) * szer, m = (j + 0.5 - py) * bok; if (Math.hypot(e, m) < r - bok * 0.71 && K(e, m, 0) && !ma.has(i + ',' + j)) n++; } }
  return n;
}

test('po zasianiu kamera lata nad miastem 5 km w każdą stronę i nic nie jest dosiewane', () => {
  const F = zagajniki(), { o, S } = F;
  assert.ok(S.luz > 5000, `zapas ${S.luz} m`);
  S.zakotwicz(LON, LAT); S.patrz(LON, LAT, 300, kadr(0));
  assert.equal(S.siej(zawsze, false), false);
  assert.equal(S.stan.brakow, 0);
  const wersja = o.wersja;
  for (let k = 0; k < 60; k++) {
    const a = k * 1.7, lon = lonOd(5000 * Math.cos(a)), lat = latOd(5000 * Math.sin(a));
    S.patrz(lon, lat, 300, kadr(k * 37));
    assert.equal(S.stan.brakow, 0);
    assert.equal(dziury(F, lon, lat, DALEKI_LAS, kadr(k * 37)), 0);
    S.siej(zawsze, false);
  }
  assert.equal(o.wersja, wersja);
});

test('najpierw powstają płaty w kadrze, od najbliższego', () => {
  const F = zagajniki(), { S } = F, K = kadr(90);
  S.zakotwicz(LON, LAT); S.patrz(LON, LAT, 200, K);
  const wszystkich = S.stan.brakow, wKadrze = S.stan.wKadrze;
  assert.ok(wKadrze > 20 && wKadrze < wszystkich / 3, `${wKadrze} z ${wszystkich}`);
  let brak = S.stan.najblizszyBrak, krokow = 0;
  while (S.siej(() => krokow++ % 40 !== 39, true)) { assert.ok(S.stan.najblizszyBrak >= brak - 1e-6, 'granica tylko rośnie'); brak = S.stan.najblizszyBrak; }
  assert.equal(S.stan.wKadrze, 0);
  assert.equal(S.stan.najblizszyBrak, Infinity);
  assert.equal(S.stan.brakow, wszystkich - wKadrze, 'reszta czeka na wolny czas');
});

test('w żadnej klatce skoku ani zbliżania nie widać dziury: granica rysunku leży przed nią', () => {
  // Kamera wylatuje poza zapas, więc okno musi się przesuwać, a czasu na siew jest mało.
  const F = zagajniki(), D = { o: oknoDrzew(p, wzoryZagajnikow(), zegar, LAS_STALY.drzewa) };
  D.S = oknoNaStale(p, D.o, { bok: PLAT / 2, bokOkna: LAS_STALY.drzewa, zasieg: ZASIEG_DRZEW });
  for (const Q of [F, D]) { Q.S.zakotwicz(LON, LAT); Q.S.patrz(LON, LAT, 300, kadr(0)); Q.S.siej(zawsze, false); }
  let koniec = DALEKI_LAS, zasieg = 1, najkrocej = DALEKI_LAS, sprawdzone = 0;
  for (let k = 0; k < 240; k++) {
    const x = 16000 * Math.abs(Math.sin(k * 0.05)), h = 200 + 2500 * Math.abs(Math.sin(k * 0.021)), lon = lonOd(x), K = kadr(k * 5);
    for (const Q of [F, D]) { Q.S.patrz(lon, LAT, h, K); let n = 0; Q.S.siej(() => n++ < 30, true); }
    koniec = zasiegBezDziur(koniec, F.S.stan.najblizszyBrak, DALEKI_LAS, 1 / 60);
    zasieg = zasiegBezDziur(zasieg, D.S.stan.najblizszyBrak / 1733, 1, 1 / 60);
    const naZiemi = r => Math.sqrt(Math.max(0, r * r - h * h));
    assert.equal(dziury(F, lon, LAT, naZiemi(koniec), K), 0, `zagajniki, klatka ${k}`);
    assert.equal(dziury(D, lon, LAT, naZiemi(zasieg * 1733), K, PLAT / 2), 0, `drzewa, klatka ${k}`);
    najkrocej = Math.min(najkrocej, koniec); sprawdzone++;
  }
  assert.ok(najkrocej < DALEKI_LAS && sprawdzone === 240, 'trasa naprawdę wychodzi poza zasiany las');
});

test('granica cofa się od razu, a wraca przenikaniem', () => {
  assert.equal(zasiegBezDziur(6900, 1200, 6900, 1 / 60), 1200);
  let r = 0, klatek = 0;
  while (r < 6900) { const n = zasiegBezDziur(r, Infinity, 6900, 1 / 60); assert.ok(n > r && n - r < 6900 * 0.05); r = n; klatek++; }
  assert.ok(klatek > 15 && klatek < 40, `${klatek} klatek`);
});

test('nowe miejsce miasta sieje tylko to, czego brakuje', () => {
  const { o, S } = zagajniki();
  S.zakotwicz(LON, LAT); S.patrz(LON, LAT, 300, kadr(0)); S.siej(zawsze, false);
  S.zakotwicz(lonOd(2 * PLAT), LAT); S.patrz(lonOd(2 * PLAT), LAT, 300, kadr(0));
  assert.ok(S.stan.brakow > 30 && S.stan.brakow < 90, `${S.stan.brakow}`);
  S.siej(zawsze, false);
  assert.equal(S.stan.brakow, 0);
  for (const q of o.stan) assert.ok(q.n <= o.LIMIT);
});

test('las miasta rządzi od pierwszej klatki, a kernele idą tylko po płatach w zasięgu', async () => {
  const { readFileSync } = await import('node:fs'), { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), THREE = await import('three/webgpu'), { uniform, vec3, float } = await import('three/tsl');
  const { CIEN_STALY, gestyLas, rozpakujGestyLas } = await import('../dema/planeta-seamless/gestyLas.js'), { cienPokrycia } = await import('../dema/planeta-seamless/roslinnosc.js'), { parametryLasu } = await import('../dema/planeta-seamless/dalekiLas.js');
  const bin = readFileSync('assets/las/buk.bin'), las = rozpakujGestyLas(JSON.parse(readFileSync('assets/las/buk.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), {});
  const karta = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: karta.kanwa, device: karta.device, context: karta.kontekst });
  await renderer.init();
  const kamera = new THREE.PerspectiveCamera(50, 1.8, 1, 9000); kamera.up.set(0, 0, 1); kamera.position.set(0, 0, 300); kamera.lookAt(1000, 0, 200); kamera.updateMatrixWorld();
  const s = probka(p, LON, LAT, {}), Z = new THREE.Vector3(s.x, s.y, s.z).normalize(), E = new THREE.Vector3(0, 1, 0).cross(Z).normalize(), N = Z.clone().cross(E);
  const u = { E: uniform(E), N: uniform(N), Z: uniform(Z), baza: uniform(s.h), wys: uniform(300), sun: uniform(new THREE.Vector3(0.3, 0, 0.95)), czas: uniform(0), kamera, sianie: zegar, dalekiLas: parametryLasu(true, true) };
  const obraz = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
  const korony = cienPokrycia(u, 920), grupy = cienPokrycia(u, DALEKI_LAS, null, 0.31, CIEN_STALY);
  const L = gestyLas(p, u, { ...las, tekstury: { liscie: obraz(), obrazki: obraz(), obrazkiN: obraz() } }, obraz(), { cien: () => float(1), widok: (lok, barwa) => barwa }, korony, grupy, { odstepSiatki: d => d.mul(0.01), wagaSiatki: () => float(1), atmosfera: () => vec3(0.5) });
  let t = 0;
  L.ustawWariant('gesty'); L.zakotwicz(LON, LAT, () => (t += 0.05));
  const scena = new THREE.Scene(); scena.add(...L.obiekty);
  const klatka = () => { t += 15; const k = L.ustaw(LON, LAT, 300, s); L.krok.update({ renderer }); renderer.render(scena, kamera); return k; };
  assert.equal(klatka(), false);
  assert.equal(L.gotowa, true);
  assert.ok(u.dalekiLas.koniec.value < DALEKI_LAS, 'brak w kadrze przejmują korony w gruncie');
  let klatek = 1;
  while (!klatka()) assert.ok(++klatek < 4000);
  for (let k = 0; k < 40; k++) klatka();
  assert.equal(u.dalekiLas.koniec.value, DALEKI_LAS);
  assert.deepEqual(L.obiekty.map(o => o.visible), [true, true, true]);
  while (L.staly.drzewa.stan.brakow || L.staly.zagajniki.stan.brakow) { klatka(); assert.ok(++klatek < 20000); }
  for (let k = 0; k < 300; k++) klatka();
  assert.equal(korony.aktywne.value, 1); assert.equal(grupy.aktywne.value, 1);
  // Mapa cienia dalekich koron stoi nad miastem: przelot jej nie przestawia.
  const daleko = probka(p, lonOd(4000), LAT, {});
  L.ustaw(lonOd(4000), LAT, 300, daleko);
  assert.ok(Math.abs(grupy.offset.value.length() - 4000) < 30, `${grupy.offset.value.length()}`);
  assert.deepEqual(karta.zle, []);
});

test('daleki las ma ziarno jak obrazki drzew: ta sama średnia, słabsze z odległością, bez migotania', async () => {
  const { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), { srodowisko, tlumacz } = await import('./helpers/wgslNaJs.mjs'), THREE = await import('three/webgpu');
  const { Fn, float, instanceIndex, normalize, textureStore, uniform, uvec2, vec2, vec3, vec4 } = await import('three/tsl'), { ziarnoLasu } = await import('../dema/planeta-seamless/dalekiLas.js');
  const karta = atrapaGpu(), r = new THREE.WebGPURenderer({ canvas: karta.kanwa, device: karta.device, context: karta.kontekst });
  await r.init();
  const W = 160, H = 24, wyn = new Float64Array(W * H), cel = new THREE.StorageTexture(W, H), D = uniform(6000), ruch = uniform(0), ODSTEP = 9.7;
  // Płat gruntu W × H pikseli w odległości D od oka na 900 m: piksel ma D/870 m wszerz i 1/nachylenie razy więcej w głąb.
  const jadro = Fn(() => {
    const px = D.div(870), wz = px.mul(D.div(900)), i = float(instanceIndex.mod(W)), j = float(instanceIndex.div(W));
    const pos = vec3(i.sub(W / 2).mul(px).add(ruch), D.add(j.mul(wz)), 0);
    textureStore(cel, uvec2(instanceIndex.mod(W), instanceIndex.div(W)), vec4(ziarnoLasu(vec2(700, 300), float(ODSTEP), { pos, doOka: normalize(vec3(0, D.negate(), 900)), poprzek: px, wzdluz: wz }), 0, 0, 1));
  })().compute(W * H);
  r.compute(jadro);
  const { kod, O } = srodowisko(r, jadro, new Map([[cel, { store([x, y], v) { wyn[y * W + x] = v[0]; } }]])), biegnij = tlumacz(kod);
  const pole = (d, m = 0) => { D.value = d; ruch.value = m; for (let i = 0; i < W * H; i++) biegnij(i, O); return wyn.slice(); };
  const stat = a => { const s = a.reduce((x, y) => x + y) / a.length; return { s, o: Math.sqrt(a.reduce((x, y) => x + (y - s) ** 2, 0) / a.length), najmniej: Math.min(...a) }; };
  const blisko = stat(pole(6000)), daleko = stat(pole(24000));
  assert.ok(Math.abs(blisko.s - 1) < 0.03 && Math.abs(daleko.s - 1) < 0.03, `${blisko.s} ${daleko.s}`);
  assert.ok(blisko.o > 0.14 && blisko.o < 0.26, `ziarno przy granicy ${blisko.o}`);
  assert.ok(daleko.o < 0.62 * blisko.o && daleko.o > 0.03, `ziarno z daleka ${daleko.o}`);
  assert.ok(blisko.najmniej > 0.2);
  const a = pole(6000), b = pole(6000, 0.5), zmiana = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  assert.ok(zmiana < 0.03, `pół metra ruchu zmienia jasność o ${zmiana}`);
});
