// POLE ŚWIATŁA RINGU 21 (lampy, neony i okna ringu na kadłubach): plik wypieku, bloki przęseł, odczyt na karcie i na procesorze.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, float, normalViewGeometry, vec3, vec4 } from 'three/tsl';
import { DLUGI } from './helpers/dlugie.mjs';
import { scenaKadluba } from './helpers/pikselKadluba.mjs';
import { pozycjaWzglOka, cienCialUniforms } from '../src/3d/slonce/cienCial.js';
import { POLE_RINGU, poleRingu, ustawPlanPola, ustawPoleRingu, wczytajPoleRingu } from '../src/3d/ringStocznia/poleSwiatla21.js';
import { ZRODLA } from '../src/3d/swiatloZrodel.js';
import { BLOKOW21, POLE21, PUNKTOW21, blokPola21, jasnoscPola21, metryY, metryZ, natezeniePola21, nieboPola21, numerY, numerZ, probkaPola21, sprawdzPole21, sumaModelu21, wzorceBlokow21 } from '../src/game/ringStocznia/poleSwiatla21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { poleBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { PLAN_TN, rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { sektorWPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const PLIK = 'assets/terra-nova/pole-swiatla-21.bin', bajty = new Uint8Array(gunzipSync(readFileSync(PLIK)));
const uk = ukladStoczni(wejscieStoczni(zbudujDuzyUklad(0), [], 'C')), o = uk.droga.orbita, { dane, modele } = sprawdzPole21(bajty), p = new Float64Array(16);
const pole = (przeslo, bok, z) => { probkaPola21(dane, o, przeslo, bok, z, p); return p; }, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('plik wypieku pasuje do modeli ringu i do układu siatki', () => {
  assert.deepEqual([...modele], ['terra-nova/orbita-21.glb', 'porty-c.glb'].map((n) => sumaModelu21(readFileSync('assets/' + n))), 'model ringu jest nowszy niż wypiek: node scripts/ring21-pole-swiatla.mjs');
  assert.ok(statSync(PLIK).size < 12e6);
  assert.throws(() => sprawdzPole21(bajty.subarray(0, 1000)));
  for (let i = 0; i < POLE21.NY; i++) assert.ok(Math.abs(numerY(metryY(i)) - i) < 1e-9);
  for (let i = 0; i < POLE21.NZ; i++) assert.ok(Math.abs(numerZ(metryZ(i)) - i) < 1e-9);
});

test('każde przęsło obwodu ma blok, porty i bramy własne, odkryty tor żadnego', () => {
  const uzyte = new Set();
  for (let k = 0; k < o.liczba; k++) {
    const b = blokPola21(o, k); assert.equal(b, blokPola21(o, k - o.liczba), 'numer nie zależy od okrążenia');
    if (b < 0) { assert.ok(sektorWPrzerwie21(o, k > o.liczba / 2 ? k - o.liczba : k)); continue; }
    assert.ok(b < BLOKOW21); uzyte.add(b);
    if (poleBramy21(o, k) > 0 && b < 8) assert.equal(b, 6);
  }
  assert.equal(uzyte.size, BLOKOW21); assert.equal(wzorceBlokow21(o).length, BLOKOW21);
});

test('lampy bramy świecą z dwóch stron dwiema barwami, dach zasłania niebo, nad ringiem i w kosmosie jest ciemno', () => {
  const k = -10 + 0.5, wBramie = natezeniePola21(pole(k, 6000, 0), 0, 0, 1);
  assert.ok(lum(wBramie) > 0.08 && lum(wBramie) < 0.5, `góra kadłuba pod dachem bramy ${wBramie}`);
  assert.ok(nieboPola21(p, 0, 0, 1) < 0.5 && nieboPola21(p, 0, 0, -1) < 0.05, 'niebo widać tylko przez patio');
  const cyjan = natezeniePola21(pole(k - 0.63, 6000, -300), 0, 0, -1, [0, 0, 0]), bursztyn = natezeniePola21(pole(k + 0.63, 6000, -300), 0, 0, -1, [0, 0, 0]);
  assert.ok(cyjan[2] > 1.2 * cyjan[0] && bursztyn[0] > 2.5 * bursztyn[2], `${cyjan} / ${bursztyn}`);
  const nad = natezeniePola21(pole(k, 6000, 4500), 0, 0, 1);
  assert.ok(lum(nad) < 0.002, 'lampy nie świecą w niebo'); assert.ok(nieboPola21(p, 0, 0, 1) > 0.98);
  assert.equal(probkaPola21(dane, o, k, 40000, 0, p), false, 'w kosmosie pola nie ma');
});

test('na granicach przęseł nie ma szwu: okręt lecący kanałem i przez port nie widzi skoku światła', () => {
  const L = new Float64Array(3); let najw = 0;
  for (let k = -22; k < 48; k++) {
    if (blokPola21(o, k) < 0 || blokPola21(o, k - 1) < 0) continue;
    for (const [bok, z] of [[0, 0], [800, -300], [4000, 0], [9000, 400]]) for (const n of [[0, 0, 1], [0, 1, 0], [1, 0, 0]]) {
      const a = natezeniePola21(pole(k - 1e-6, bok, z), ...n, [0, 0, 0]), b = natezeniePola21(pole(k + 1e-6, bok, z), ...n, L);
      najw = Math.max(najw, Math.abs(lum(a) - lum(b)));
    }
  }
  assert.ok(najw < 0.02, `skok ${najw}`);
});

test('karta czyta to samo co procesor: natężenie, odbicie i niebo w bramie, kanale i nad portem; „dawne” gasi pole', async (t) => {
  const S = await scenaKadluba(), u = rozwiniecie21(o);
  await wczytajPoleRingu(bajty, { zostaw: true }); ustawPlanPola(null); ZRODLA.nowe.value = 1;
  t.after(() => { ustawPoleRingu(); ZRODLA.nowe.value = 1; });
  const N = () => cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz, material = (graf) => { const m = new THREE.MeshBasicNodeMaterial(); m.fragmentNode = Fn(graf)(); return S.material(m); };
  const nat = material(() => vec4(poleRingu(pozycjaWzglOka()).natezenie(N()), 1)), jas = material(() => vec4(poleRingu(pozycjaWzglOka()).jasnosc(N()), 1)), nieb = material(() => { const q = poleRingu(pozycjaWzglOka()); return vec4(vec3(q.niebo(N()), q.nieboKu(N()), q.jest), 1); });
  const moc = POLE_RINGU.mocOpraw.value, nasycenie = POLE_RINGU.nasycenie.value; POLE_RINGU.nasycenie.value = 1; t.after(() => { POLE_RINGU.nasycenie.value = nasycenie; });      // porównanie z wypiekiem, więc bez zdejmowania nasycenia
  let bladMax = 0;
  for (const [przeslo, bok, z] of [[-9.5, 6000, 0], [-9.1, 3000, 700], [3.2, 0, -300], [3.7, 6060, 500], [70.4, 400, 0], [1.99, 5000, 0]]) for (const [dx, dy, dz] of [[0, 0, -900], [350, -500, -1500]]) {
    // oko stoi tak, że punkt siatki leży w kadrze; osie sceny: na zewnątrz (cos a, sin a), wzdłuż ringu (sin a, −cos a)
    const luk = przeslo * o.krok, a = o.kat - luk / o.r, r = o.r + bok, x = r * Math.cos(a), y = r * Math.sin(a), n = [0.3, -0.5, 0.81];
    ustawPoleRingu(x - dx, y - dy, z - dz, o, u);
    const wzdluz = n[0] * Math.sin(a) - n[1] * Math.cos(a), nazew = n[0] * Math.cos(a) + n[1] * Math.sin(a), l = Math.hypot(...n), w = [wzdluz / l, nazew / l, n[2] / l];
    pole(przeslo, bok, z);
    const cpu = natezeniePola21(p, ...w), gpu = nat([dx, dy, dz], n), odb = jasnoscPola21(p, ...w), gpuOdb = jas([dx, dy, dz], n), [q, , jest] = nieb([dx, dy, dz], n);
    for (let k = 0; k < 3; k++) bladMax = Math.max(bladMax, Math.abs(gpu[k] - moc * cpu[k]), Math.abs(gpuOdb[k] - moc * odb[k]));
    assert.ok(Math.abs(q - nieboPola21(p, ...w)) < 0.01, `niebo ${q} / ${nieboPola21(p, ...w)}`); assert.ok(jest > 0.99);
  }
  assert.ok(bladMax < 0.006, `największa różnica ${bladMax}`);
  // mniejsze nasycenie zmienia barwę lamp, nie jasność
  { const pelna = nat([0, 0, -900], [0, 0, 1]); POLE_RINGU.nasycenie.value = .5; const lzejsza = nat([0, 0, -900], [0, 0, 1]); assert.ok(Math.abs(lum(pelna) - lum(lzejsza)) < 1e-6 && lzejsza[0] / lzejsza[2] < pelna[0] / pelna[2]); }
  ZRODLA.nowe.value = 0; assert.deepEqual(nat([0, 0, -900], [0, 0, 1]), [0, 0, 0]); ZRODLA.nowe.value = 1;
  ustawPoleRingu(); assert.deepEqual(nieb([0, 0, -900], [0, 0, 1]), [1, 1, 0], 'ring schowany: pełne niebo, zero lamp');
});

test('klej strony: plik z sieci po zbudowaniu materiału, bez nowego programu i bez zniszczonych tekstur; błąd zostawia dawne lampy', async (t) => {
  const { klatkaPolaRingu, startPolaRingu } = await import('../src/gra/swiatlo/poleRingu.js'), { zastosujSwiatloKadluba } = await import('../src/3d/okretySzkielet/swiatloKadluba.js'), { stanPola } = await import('../src/3d/ringStocznia/poleSwiatla21.js');
  const S = await scenaKadluba(), f = S.material(zastosujSwiatloKadluba(new THREE.MeshStandardNodeMaterial({ color: 0x808080 }))), B = S.renderer.backend, buduj = B.createNodeBuilder, fetch0 = globalThis.fetch, zgloszone = [];
  t.after(() => { globalThis.fetch = fetch0; klatkaPolaRingu(null); POLE_RINGU.dok.value = 1; });
  f([0, 0, -900], [0, 0, 1]);
  let budowy = 0; B.createNodeBuilder = function (...a) { budowy++; return buduj.apply(this, a); };
  stanPola.jest = false; globalThis.fetch = async () => new Response('', { status: 404 });
  await startPolaRingu({ zglos: (w) => zgloszone.push(w) }, uk, null);
  assert.equal(zgloszone.length, 1); assert.equal(stanPola.jest, false);
  globalThis.fetch = async (u) => { assert.match(String(u), /assets\/terra-nova\/pole-swiatla-21\.bin$/); return new Response(readFileSync(PLIK)); };
  await startPolaRingu({ zglos: (w) => zgloszone.push(w) }, uk, null);
  assert.equal(zgloszone.length, 1); assert.equal(stanPola.jest, true);
  const a = o.kat + 9.5 * o.krok / o.r, r = o.r + 6000, c = uk.srodekRingu, kamera = { matrixWorld: new THREE.Matrix4().makeTranslation(c.x + r * Math.cos(a), c.y + r * Math.sin(a), 0) };
  await wczytajPoleRingu(bajty, { zostaw: true });      // po wysyłce na kartę kopii na stronie nie ma
  // reflektory stanowiska świecą mocniej tylko przy okręcie w uchwytach (tu 300 m od oka), a nie w całym ringu
  const lampy = S.material((() => { const m = new THREE.MeshBasicNodeMaterial(); m.fragmentNode = Fn(() => vec4(poleRingu(pozycjaWzglOka()).natezenie(cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz), 1))(); return m; })());
  const E = kamera.matrixWorld.elements, przy = (mnoznik, z) => { klatkaPolaRingu(kamera, mnoznik, E[12], E[13], E[14] - 300); return lum(lampy([0, 0, z], [0, 0, 1])); };
  assert.ok(Math.abs(przy(1.75, -300) / przy(1, -300) - 1.75) < 1e-3); klatkaPolaRingu(kamera, 1.75, E[12] + 6220, E[13], E[14]); assert.ok(Math.abs(lum(lampy([0, 0, -300], [0, 0, 1])) / przy(1, -300) - 1) < 1e-6, 'sąsiednie stanowisko bez zmian');
  klatkaPolaRingu(kamera, 1.6);
  assert.ok(POLE_RINGU.miejsce.value.w > 0 && Math.abs(POLE_RINGU.miejsce.value.x - 6000) < 0.01); assert.equal(POLE_RINGU.dok.value, 1.6);
  const M = POLE_RINGU.miejsce.value, przeslo = Math.floor(-9.5) + M.z - Math.floor(M.z); assert.ok(Math.abs(przeslo + 9.5) < 1e-3, 'miejsce oka w przęśle');
  budowy = 0; f([0, 0, -900], [0, 0, 1]);
  assert.equal(budowy, 0, 'ten sam program'); assert.deepEqual(S.A.zle, []);
  klatkaPolaRingu(null); assert.equal(POLE_RINGU.miejsce.value.w, 0);
});

test('miasto świeci na spód okrętu z planu ulic, a za skrajem pola przejmuje je bez dziury', async (t) => {
  const S = await scenaKadluba(), u = rozwiniecie21(o), plan = new THREE.DataTexture(new Uint8Array(4 * 16).fill(128), 4, 4, THREE.RGBAFormat, THREE.UnsignedByteType);
  await wczytajPoleRingu(bajty, { zostaw: true }); plan.needsUpdate = true; ustawPlanPola(plan); ZRODLA.nowe.value = 1; cienCialUniforms.barwaSlonca.value.set(2, 1.8, 1.5);
  t.after(() => { ustawPlanPola(null); ustawPoleRingu(); cienCialUniforms.barwaSlonca.value.set(0, 0, 0); });
  const m = new THREE.MeshBasicNodeMaterial(); m.fragmentNode = Fn(() => vec4(poleRingu(pozycjaWzglOka()).natezenie(cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz), 1))(); const f = S.material(m);
  const nad = (bok, h, n, luk = 70.5 * o.krok) => { const a = o.kat - luk / o.r, r = o.r + bok; ustawPoleRingu(r * Math.cos(a), r * Math.sin(a), PLAN_TN.poziom + h + 100, o, u); return f([0, 0, -100], n); };
  const spod = nad(-9000, 1500, [0, 0, -1]), wierzch = nad(-9000, 1500, [0, 0, 1]);
  assert.ok(lum(spod) > 0.1 && lum(wierzch) < 1e-6 && spod[0] > 2 * spod[2], `${spod} / ${wierzch}`);
  assert.ok(lum(nad(-9000, 15900, [0, 0, -1])) < 0.02, 'z orbity miasto kadłuba nie oświetla');
  // koniec miasta od strony planety: za pancerzem i daleko w dole wzdłuż ringu ulic nie widać z żadnej strony kadłuba
  // Na dużej Ziemi przęsło 70,5 ma tu już urwisko. Przy TN-M1 taras nadal sięga ostatnich ulic.
  assert.ok(lum(nad(-18500, 1500, [0, 0, -1], 237200)) > 0.5 * lum(spod), 'nad ostatnimi ulicami miasto jeszcze świeci');
  assert.ok(lum(nad(-18500, 1500, [0, 0, -1])) < 1e-6, 'poza wyspą nie świecą ulice dawnej fali');
  assert.ok(lum(nad(-9000, 1500, [0, 0, -1], 82000)) < 1e-6, 'bez łuny między wyspami');
  for (const bok of [-22600, -30000, -100000, -600000]) for (const n of [[0, 0, -1], [0, 1, 0], [1, 0, 0]]) assert.ok(lum(nad(bok, 1500, n)) < 1e-6, `${-bok / 1000} km od osi kanału`);
  // niebo od spodu: grunt miasta zasłania je w całości, także za skrajem siatki pola, a przejście na skraju liczy się raz
  const mN = new THREE.MeshBasicNodeMaterial(); mN.fragmentNode = Fn(() => { const q = poleRingu(pozycjaWzglOka()), n = cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz; return vec4(q.niebo(n, float(.6)), q.jest, 0, 1); })(); const g = S.material(mN);
  const niebo = (bok, h, n) => { const a = o.kat - 70.5 * o.krok / o.r, r = o.r + bok; ustawPoleRingu(r * Math.cos(a), r * Math.sin(a), PLAN_TN.poziom + h + 100, o, u); return g([0, 0, -100], n); };
  assert.ok(niebo(-9000, 1500, [0, 0, -1])[0] < 0.01 && Math.abs(niebo(-9000, 1500, [0, 0, 1])[0] - 0.6) < 0.01);
  { const z = 4550 - PLAN_TN.poziom, [w, jest] = niebo(4000, z, [0, 0, 1]); assert.ok(jest > 0.2 && jest < 0.8, `skraj pola ${jest}`); assert.ok(Math.abs(w - (0.6 * (1 - jest) + jest)) < 0.02, `nad portem widać całe niebo: ${w} przy wadze ${jest}`); }
  let pop = null; for (let bok = -1000; bok > -6000; bok -= 100) { const v = lum(nad(bok, 1200, [0, 0, -1])); if (pop !== null) assert.ok(Math.abs(v - pop) < 0.045 * lum(spod), `skok przy ${bok}`); pop = v; }
});

test('wypiek powtarza się: punkty bramy policzone od nowa promieniami', DLUGI, async () => {
  const { policzPunkty, trojkatyWokol, wczytajRing } = await import('../scripts/ring21-pole-swiatla.mjs'), fetch0 = globalThis.fetch, R = await wczytajRing(); globalThis.fetch = fetch0;
  const [, k] = wzorceBlokow21(R.o).find(([b]) => b === 6), S = trojkatyWokol(R, (k + 0.5) * R.o.krok).scena, wynik = new Float32Array(17 * PUNKTOW21), { NX, NY } = POLE21;
  let blad = 0, ile = 0;
  for (const [bok, z] of [[6000, 0], [3000, 200], [9000, -200], [0, 0]]) {
    const i = (Math.round(numerZ(z)) * NY + Math.round(numerY(bok))) * NX + 3; policzPunkty(S, wynik, i, i + 1, 1200, 77);
    const q = wynik.subarray(17 * i, 17 * i + 16), s = pole(k + 0.5, metryY(Math.round(numerY(bok))), metryZ(Math.round(numerZ(z)))), a = lum(natezeniePola21(q, 0, 0, 1)), b = lum(natezeniePola21(s, 0, 0, 1));
    blad += Math.abs(a - b) / Math.max(a, 0.02); ile++;
  }
  assert.ok(blad / ile < 0.15, `średni błąd ${blad / ile}`);
});
