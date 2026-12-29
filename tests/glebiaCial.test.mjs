// Głębia dalekich ciał (`src/3d/glebiaCial.js`): bliższa planeta zasłania dalszą także tam, gdzie 24-bitowa głębia ich nie rozróżnia.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLAD_RZUTU, KROK_GLEBI, ODSUNIECIE_DYSKU, ODSUNIECIE_POWLOK, nowyWpis, ulozGlebie, wpiszGlebie } from '../src/3d/glebiaCial.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';

const los = (z) => () => { z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FAR = 8e9, kroki = (w, near) => near * (1 / w - 1 / FAR) / KROK_GLEBI;
function uklad(seed) {
  const u = zbudujDuzyUklad(seed), L = [];
  const daj = (id, x, y, z, R, k = 1) => { const w = nowyWpis([{ userData: {} }]); Object.assign(w, { id, x, y, z, R, zasieg: R * k }); L.push(w); };
  daj('sun', 0, 0, 0, u.SUN.r, 1.3);
  for (const p of u.planets) {
    daj(p.id, p.x, -p.y, 0, p.ladowanie.R, 1.03);
    for (const k of p.ksiezyce ?? []) if (k.id !== 'luna') daj(k.id, k.x, -k.y, k.z || 0, k.R);
  }
  return L;
}
/** Odległość do przodu kuli wzdłuż promienia albo null. */
function trafienie(c, o, d) {
  const x = c.x - o[0], y = c.y - o[1], z = c.z - o[2], b = x * d[0] + y * d[1] + z * d[2], h = c.R * c.R - (x * x + y * y + z * z - b * b);
  return b > 0 && h > 0 ? b - Math.sqrt(h) : null;
}
const norm = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); };

test('na każdym promieniu przez dwa ciała wygrywa bliższe: oko w dowolnym miejscu układu, zbliżenia od 2 do 500 m', () => {
  const r = los(5);
  let par = 0, stalych = 0, bezPoprawki = 0;
  for (let i = 0; i < 1500; i++) {
    const L = uklad(i % 12), near = [2, 10, 60, 500][i % 4];
    // oko patrzy na jedno ciało tak, żeby inne stało za nim: przedłużenie odcinka między nimi, z lekkim rozrzutem
    const A = L[Math.floor(r() * L.length)], B = L[Math.floor(r() * L.length)];
    if (A === B) continue;
    const ku = norm([A.x - B.x, A.y - B.y, A.z - B.z]), dal = A.R * 1.02 + 10 ** (5 + r() * 4);
    const oko = [A.x + ku[0] * dal + (r() - 0.5) * A.R, A.y + ku[1] * dal + (r() - 0.5) * A.R, A.z + ku[2] * dal + (r() - 0.5) * A.R];
    if (L.some((c) => Math.hypot(c.x - oko[0], c.y - oko[1], c.z - oko[2]) < c.R)) continue;
    const przod = norm([A.x - oko[0], A.y - oko[1], A.z - oko[2]]);
    ulozGlebie(L, L.length, ...oko, przod, near, FAR);
    for (let q = 0; q < 12; q++) {
      const cel = q < 6 ? A : B, d = norm([cel.x - oko[0], cel.y - oko[1], cel.z - oko[2]].map((v, k) => v + (r() - 0.5) * 1.4 * cel.R * (q === 0 ? 0 : 1)));
      const traf = L.map((c) => ({ c, t: trafienie(c, oko, d) })).filter((c) => c.t !== null).sort((a, b) => a.t - b.t);
      if (traf.length < 2) continue;
      const w = d[0] * przod[0] + d[1] * przod[1] + d[2] * przod[2];
      if (w < 0.69) continue;      // poza kadrem 50° w pionie przy 16 : 9
      const glebia = (h) => h.c.q || kroki(h.t * w, near);
      const [a, b] = traf;
      par++;
      // kule tuż przy sobie (księżyc nad planetą) rozdziela prawdziwa głębia z dokładnością do ułamka promienia
      if (!a.c.q && !b.c.q && b.t - a.t < b.c.R / 8) continue;
      // powietrze i pierścienie dalszego ciała leżą kilka kroków przed jego kulą i też nie mogą prześwitywać przez bliższe, nawet gdy
      // rzut we float32 zaokrągli obie siatki w złą stronę
      assert.ok(glebia(a) - glebia(b) >= Math.max(ODSUNIECIE_POWLOK, ODSUNIECIE_DYSKU) + 2 * BLAD_RZUTU, `${a.c.id} przed ${b.c.id}, near ${near}, ${(a.t / 1e6).toFixed(0)} i ${(b.t / 1e6).toFixed(0)} mln m: ${glebia(a)} i ${glebia(b)} kroków`);
      if (a.c.q) stalych++;
      if (Math.round(kroki(a.t * w, near)) <= Math.round(kroki(b.t * w, near))) bezPoprawki++;
    }
  }
  assert.ok(par > 3000 && stalych > 500 && bezPoprawki > 500, `${par} par, ${stalych} ze stałą głębią, ${bezPoprawki} mylonych bez niej`);
});

test('stała głębia zostaje przy dalekich ciałach: nie wchodzi przed ring, okręty ani planetę pod okiem', () => {
  const L = uklad(20261213), Z = L.find((c) => c.id === 'earth'), r = los(9);
  for (let i = 0; i < 400; i++) {
    const a = r() * 6.283, oko = [Z.x + Math.cos(a) * 6.74e6, Z.y + Math.sin(a) * 6.74e6, 3000], b = r() * 6.283, przod = [Math.cos(b), Math.sin(b), 0], near = [10, 60, 500][i % 3];
    ulozGlebie(L, L.length, ...oko, przod, near, FAR);
    assert.equal(Z.q, 0);
    // w kadrze; dalej od osi widzenia kroki gęstnieją tak samo dla ringu i okrętów
    for (const c of L) if (c.w > 0.5 * c.d) assert.ok(c.q < 40 && (!c.q || c.d > 5e7), `${c.id}: ${c.q}`);
  }
  // bez nakładania nic się nie zmienia
  const sam = [L.find((c) => c.id === 'mars'), L.find((c) => c.id === 'venus')];
  ulozGlebie(sam, 2, 0, 0, 5e8, [0, 0, -1], 10, FAR);
  assert.deepEqual(sam.map((c) => c.q), [0, 0]);
});

test('pierścień przed własną planetą: przesunięcie przykrywa błąd rzutu, a okrętu tuż nad dyskiem nie zasłania', () => {
  const f = Math.fround, r = los(3), kat = 26 * Math.PI / 180;
  // głębia punktu `p` (oko w zerze, patrzy wzdłuż −z), policzona we float32 jak na karcie: widok, rzut, dzielenie
  const glebia = (z, near) => { const v = f(z), A = f(-FAR / (FAR - near)), B = f(-FAR * near / (FAR - near)); return f(f(f(A * v) + B) / f(-v)) / KROK_GLEBI; };
  let zle = 0, par = 0;
  for (const [R, od, dokad] of [[13320657, 1.11, 2.27], [10097168, 1.06, 2.01], [9993700, 1.7, 2.54]])      // Saturn, Uran, Neptun
    for (const D of [6e7, 1.13e8, 3e8, 1.3e9]) for (const near of [10, 59, 500]) for (let i = 0; i < 1500; i++) {
      const a = (r() - 0.5) * 2.6, q = R * (od + (dokad - od) * r()), g = Math.cos(a) * q, x = Math.sin(a) * q, y = -g * Math.sin(kat), z = D - g * Math.cos(kat);
      const t = trafienie({ x: 0, y: 0, z: D, R }, [0, 0, 0], norm([x, y, z]));
      if (t === null || t < Math.hypot(x, y, z)) continue;
      const kula = glebia(-t * norm([x, y, z])[2], near), dysk = glebia(-z, near);
      par++;
      if (dysk > kula) zle++;
      assert.ok(dysk - ODSUNIECIE_DYSKU <= kula - 1, `R ${R}, z ${D}, near ${near}: dysk ${dysk}, kula ${kula}`);
    }
  assert.ok(par > 3000 && zle > 0 && ODSUNIECIE_DYSKU >= 2 * BLAD_RZUTU + 1, `${par} punktów, ${zle} przegranych bez przesunięcia`);
  // bliska płaszczyzna to 10% odległości kamery od okrętu: przesunięcie dysku ma tam ułamek metra, przy okręcie dziesięć razy dalej kilka metrów
  for (const d of [100, 1000, 10000]) {
    const przesuniecie = (dal) => ODSUNIECIE_DYSKU * KROK_GLEBI * dal * dal / Math.max(2, 0.1 * d);
    assert.ok(przesuniecie(d) < 0.05 && przesuniecie(10 * d) < 5, `${d}: ${przesuniecie(d)}, ${przesuniecie(10 * d)}`);
  }
});

test('wynik trafia do siatek jako przesunięcie od 1 dokładnie we float32', () => {
  const s = { userData: {} }, w = nowyWpis([s]);
  w.q = 7; wpiszGlebie([w], 1);
  assert.equal(Math.fround(1 - s.userData.glebiaCiala), 1 - 7 * 2 ** -24);
  w.q = 0; wpiszGlebie([w], 1);
  assert.equal(s.userData.glebiaCiala, 0);
});

test('każda siatka ciała dostaje jego głębię, a pozycję punktu w pikselu bierze z wierzchołka, nie z rzutu', async () => {
  const THREE = await import('three/webgpu');
  const { zGlebiaCiala } = await import('../src/3d/glebiaCial.js');
  const P = await import('../src/3d/planet3d.assets.tsl.js'), S = await import('../src/3d/slonce/slonceNowe.tsl.js');
  const { createMoonSurfaceMaterial } = await import('../src/3d/moonSurface.tsl.js');
  const { createAtmosferaPlanetyMaterial, atmosferaPlanetyUniformy } = await import('../src/3d/atmosferaPlanet.tsl.js');
  const { ATMOSFERY_PLANET } = await import('../src/data/atmosferyPlanet.js');
  const { materialDysku, uniformyDysku } = await import('../src/3d/pierscienie/dysk.tsl.js');
  const { teksturyProfilu, szumZiarna } = await import('../src/3d/pierscienie/tekstury.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const tex = () => { const x = new THREE.Texture(); x.image = { width: 1, height: 1 }; return x; };
  const zGlobem = P.createPlanetSurfaceMaterial({}); P.odsunGlebie(zGlobem);
  const dysk = uniformyDysku(), profil = teksturyProfilu('saturn'); dysk.dyProfil.value = profil.profil; dysk.dyPyl.value = profil.pyl;
  const powietrze = atmosferaPlanetyUniformy(ATMOSFERY_PLANET.earth);
  const materialy = { powierzchnia: P.createPlanetSurfaceMaterial({}), chmury: P.createPlanetCloudMaterial({}), 'glob nad terenem': zGlobem,
    'powietrze z zewnątrz': createAtmosferaPlanetyMaterial(powietrze, 'przod'), 'powietrze od środka': createAtmosferaPlanetyMaterial(powietrze, 'wnetrze'),
    'poświata księżyca': P.createPlanetAtmosphereMaterial({}), księżyc: createMoonSurfaceMaterial({ map: tex(), nightMap: tex(), normalMap: tex() }),
    'tarcza Słońca': S.materialTarczySlonca(), 'korona Słońca': S.materialKoronySlonca(), 'dawne Słońce': P.createSunMaterial({}), 'dawna korona': P.createSunCoronaMaterial({}),
    pierścienie: materialDysku(szumZiarna(), dysk) };
  const buduj = (m) => {
    const g = new THREE.SphereGeometry(1, 8, 8);
    g.setAttribute('iPlaster', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    const siatka = new THREE.Mesh(g, m), b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = b.context.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(50, 1.8, 1, 100);
    b.build();
    return b;
  };
  for (const [nazwa, m] of Object.entries(materialy)) {
    const klucz = m.customProgramCacheKey();
    assert.equal(zGlebiaCiala(m), m);
    const rzut = m.setupModelViewProjection;
    assert.notEqual(m.customProgramCacheKey(), klucz, `${nazwa}: osobny program`);
    assert.equal(zGlebiaCiala(m).setupModelViewProjection, rzut, 'raz na materiał');
    const b = buduj(m);
    assert.match(b.vertexShader, /1\.0 - \w+\.\w+/, `${nazwa}: głębia ciała`);
    for (const kod of [b.vertexShader, b.fragmentShader]) assert.doesNotMatch(kod, /\b(NaN|undefined)\b/, nazwa);
    // rzut liczy się po ostatniej zmianie pozycji: inaczej powłoka powietrza gubi swoją skalę i wystaje z gruntu rombami (zgłoszenie 2026-12-24)
    const w = b.vertexShader, widok = w.search(/\bv_positionView = /);
    if (widok >= 0) assert.ok(widok > w.lastIndexOf('positionLocal = '), `${nazwa}: rzut przed ustaleniem pozycji wierzchołka`);
    if (nazwa === 'pierścienie') assert.deepEqual([m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits], [true, 0, -ODSUNIECIE_DYSKU]);
    // własny `vertexNode` ma tylko glob, w który przechodzi teren; pozycję bierze z `WIDOK_CIALA` (test `zaSloncem`)
    if (m !== zGlobem) assert.doesNotMatch(b.fragmentShader, /v_clipSpace/, `${nazwa}: pozycja odtworzona z rzutu`);
  }
  assert.equal(zGlebiaCiala(new THREE.MeshStandardMaterial()).setupModelViewProjection, undefined);
});
