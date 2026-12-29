// Światła okrętów, część OBRAZ (`src/3d/swiatlaOkretow/`): rozkład światła, maska w siatce świateł, mapy cienia, kafle, soczewki i nakładka.
// Liczy PRAWDZIWY WGSL z budowy three w Node (tests/helpers/wgslPiksel.mjs), bez karty. Snop ma osobny plik: swiatlaObrazSnop.test.mjs.
// node --test tests/swiatlaObraz.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.window ??= {};
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const THREE = await import('three/webgpu');
const { Fn, float, instancedArray, uniform, vec4 } = await import('three/tsl');
const { LightGrid, GridLighting } = await import('../src/3d/fx/lightGrid.js');
const { ATLAS_H, ATLAS_W, MASEK, NR_MASKI, MaskiLamp, maskiSiatki, podlaczMapySkal } = await import('../src/3d/swiatlaOkretow/maski.js');
const { CienieBryl, DUZYCH, KAFLE, KAFLI } = await import('../src/3d/swiatlaOkretow/cienieBryl.js');
const { FAZA_Z_BOKU, calkaProfilu, fazaOsrodka, profil } = await import('../src/3d/swiatlaOkretow/profil.js');
const { KAFEL, KafleSnopow } = await import('../src/3d/swiatlaOkretow/kafle.js');
const { Snopy } = await import('../src/3d/swiatlaOkretow/snopy.js');
const { Soczewki } = await import('../src/3d/swiatlaOkretow/soczewki.js');
const { Oprawy3D } = await import('../src/3d/swiatlaOkretow/oprawy3D.js');
const { RekordySwiatel, utworzWejscie } = await import('../src/3d/swiatlaOkretow/styk.js');
const H = await import('./helpers/swiatlaProbne.mjs');
const { CIEN, DEG, KROK_REKORDU, POLE, RODZAJ } = H;
const ile = (s, w) => (s.match(w) || []).length, blisko = (a, b, e, co = '') => assert.ok(Math.abs(a - b) <= e, `${co}: ${a} wobec ${b}`);
const P0 = (ox = 0, oy = 0) => ({ ox, oy, moc: 1 });

// Próby geometrii lamp dotyczą lotu bez skoku. Po imporcie Core3D globalny hak three dopisuje
// również nieaktywną gałąź rulonForward, której interpreter wierzchołków nie obsługuje.
function zbudujBezSkoku(siatka) {
  const m = siatka.material, poprzedni = m.rulonBend;
  m.rulonBend = false;
  try { return H.zbuduj(siatka); }
  finally { if (poprzedni === undefined) delete m.rulonBend; else m.rulonBend = poprzedni; }
}

test('rozkład: gorący środek, zero na brzegu, stałe jak w projekcie', () => {
  const przy = (st) => profil((Math.tan(st * DEG) / Math.tan(9 * DEG)) ** 2);
  for (const [st, w] of [[0, 1], [2, 0.695], [3, 0.45], [5, 0.136], [7, 0.031], [9, 0]]) blisko(przy(st), w, 0.012, `${st}°`);
  blisko(calkaProfilu(), 0.6749, 2e-4, 'całka po średnicy'); blisko(calkaProfilu(0.5, 0.5), calkaProfilu(0.5, 0.5), 0); blisko(FAZA_Z_BOKU, 0.6293, 2e-4, 'faza z boku'); blisko(fazaOsrodka(1, 1), 7.9, 0.1, 'pod światło w dymie'); blisko(fazaOsrodka(1, 0), 1.58, 0.05, 'pod światło w pustce'); assert.ok(fazaOsrodka(-1, 1) < 0.7, 'za światłem mniej niż z boku'); assert.equal(fazaOsrodka(0, 0), 1);
  assert.equal(profil(1.2), 0); assert.equal(profil(NaN), 0);
});

/** Fragment, który oddaje wynik `visibility(numer, P)`. */
function sonda(m) {
  const nr = uniform(0), p = uniform(new THREE.Vector3()), mat = new THREE.NodeMaterial();
  mat.fragmentNode = Fn(() => vec4(m.visibility(nr, p.toVar()), 0, 0, 1))();
  const b = H.zbuduj(new THREE.Mesh(new THREE.PlaneGeometry(), mat)), k = new THREE.PerspectiveCamera(); let mapa = () => 0;
  const f = H.piksele(b, H.srodowisko(b, k, { 'swiatlaOkretow: mapy cienia': (G, x, y) => { G[0] = mapa(x, y); } }));
  return { widac: (n, x, y, z) => { nr.value = n; p.value.set(x, y, z); return f(0, 0)[0]; }, mapa: (g) => { mapa = g; }, wgsl: b.fragmentShader };
}

test('maska: WGSL = lustro CPU, rozkład i brzeg co do kąta także 6 mln j. od zera i 2100 km nad płaszczyzną', () => {
  const m = new MaskiLamp(), S = sonda(m), L = new RekordySwiatel(8);
  for (const [X, Y, Z] of [[0, 0, 0], [6.1e6 + 0.37, -5.3e6 - 0.61, 2.1e6 + 0.13]]) {
    m.zacznij(); L.zacznij();
    const o = H.lampa(L, { x: X, y: Y, z: Z, os: [0.8, -0.35, 0.3] }), D = L.dane, ox = Math.round(X / 4096) * 4096, oy = Math.round(Y / 4096) * 4096, nr = m.zapisz(D, o, P0(ox, oy), KAFLE, -1);
    const a = [3, 4, 5].map((k) => D[o + k]), g = [6, 7, 8].map((k) => D[o + k]), b = H.krzyz(a, g);
    for (const d of [25, 300, 2000, 5000]) for (const st of [0, 1, 3, 5, 7, 8.8, 9.3, 14]) for (const f of [0, 1.1, 2.9, 4.4]) {
      const t = Math.tan(st * DEG), v = a.map((q, i) => q + (b[i] * Math.cos(f) + g[i] * Math.sin(f)) * t), x = [X, Y, Z].map((q, i) => q + v[i] * d);
      const wynik = S.widac(NR_MASKI + nr, x[0] - ox, x[1] - oy, x[2]), cpu = m.widacCpu(nr, Math.fround(x[0] - ox), Math.fround(x[1] - oy), Math.fround(x[2]));
      // wzór wprost z odwróceniem błędu na kąt: rozkład między kątami st ± 0,1°
      const x2 = (d / 5450) ** 2, att = (1 - x2) ** 2 / (1 + 4 * x2), wz = (s) => { const p = profil((Math.tan(Math.max(0, s) * DEG) / Math.tan(9 * DEG)) ** 2); return p / (1 + 18 / 12 * p * att); };
      const zapas = d < 100 && Z ? 0.6 : 0.1;     // przy samej lampie 2100 km wyżej krok liczby f32 to 0,25 j.
      assert.ok(wynik <= wz(st - zapas) + 2e-3 && wynik >= wz(st + zapas) - 2e-3, `${st}° w ${d} j.: ${wynik}, wzór ${wz(st)}`);
      blisko(wynik, cpu, 2e-3, 'lustro CPU');
    }
    const za = a.map((q, i) => [X - ox, Y - oy, Z][i] - q * 300);
    assert.equal(S.widac(NR_MASKI + nr, ...za), 0, 'za lampą ciemno');
  }
});

test('maska: ściana zatrzymuje światło, a sama jest oświetlona; miękki sufit trzyma plamę przy lampie', () => {
  const m = new MaskiLamp(), S = sonda(m), L = new RekordySwiatel(4), o = H.lampa(L, { sciana: [-1, 0, 0, 1000] });
  m.zapisz(L.dane, o, P0(), KAFLE, -1);
  assert.ok(S.widac(NR_MASKI, 999, 0, 0) > 0.3 && S.widac(NR_MASKI, 1004, 0, 0) > 0.3); assert.equal(S.widac(NR_MASKI, 1012, 0, 0), 0);
  // jasność stali o albedo 0,4 przy padaniu wprost: tylko tuż przy lampie dochodzi do progu poświaty 0,9
  m.zacznij(); L.zacznij(); m.zapisz(L.dane, H.lampa(L), P0(), KAFLE, -1);
  for (const [u, w] of [[0.01, 0.917], [0.2, 0.831], [1 / 3, 0.689], [0.5, 0.453], [0.7, 0.178]]) { const x = u * u, att = (1 - x) ** 2 / (1 + 4 * x); blisko(0.4 / Math.PI * 18 * att * S.widac(NR_MASKI, u * 5450, 0, 0), w, 0.02, `d/R ${u}`); }
});

test('maska lampy pokładowej: limit jasności działa tylko dla danej oprawy i zeruje się przy ponownym użyciu', () => {
  const m = new MaskiLamp(), S = sonda(m), L = new RekordySwiatel(1);
  const probka = (sufit) => {
    m.zacznij(); L.zacznij();
    const o = H.lampa(L, { rodzaj: RODZAJ.PODSWIETLENIE, I: 40 });
    if (sufit) L.dane[o + POLE.SUFIT] = sufit;
    const nr = m.zapisz(L.dane, o, P0(), KAFLE, -1);
    const v = S.widac(NR_MASKI + nr, 60, 0, 0);
    blisko(v, m.widacCpu(nr, 60, 0, 0), 1e-5);
    return v;
  };
  const zwykla = probka();
  assert.ok(probka(9) > 2 * zwykla);
  assert.equal(probka(), zwykla);
});

test('półcień: brzeg cienia tuż za bryłą jest ostry, daleko za nią szeroki; w snopie to samo daje przesuwanie prób', () => {
  const m = new MaskiLamp(), S = sonda(m), L = new RekordySwiatel(4), o = H.lampa(L), zb = 600, T = Math.tan(9 * DEG);
  const nr = NR_MASKI + m.zapisz(L.dane, o, P0(), KAFLE, 0, [zb], 0), ostry = NR_MASKI + m.zapisz(L.dane, o, P0(), KAFLE, 0);
  S.mapa((x) => (x < 256 ? 100 / zb : 0));     // bryła zasłania lewą połowę wiązki
  // szerokość przejścia [ułamek połowy wiązki] na przekroju w odległości z: tam, gdzie cień nie jest ani pełny, ani żaden
  const szer = (n, z) => { let ile = 0; for (let k = -60; k <= 60; k++) { const u = k / 400, y = -u * z * T, a = S.widac(n, z, y, 0), b = m.widacCpu(n - NR_MASKI, z, y, 0) || 1; if (a / b > 0.03 && a / b < 0.97) ile++; } return ile / 400; };
  const blisko0 = szer(nr, 640), daleko = szer(nr, 4800), bez = szer(ostry, 4800);
  assert.ok(daleko > 2 * blisko0 && daleko > 4 * bez && daleko < 0.1, `blisko ${blisko0}, daleko ${daleko}, bez półcienia ${bez}`);
  // jasność rośnie przez brzeg stopniowo, bez widocznych schodów
  let byla = 0; for (let k = -40; k <= 40; k++) { const u = k / 800, y = -u * 4800 * T, v = S.widac(nr, 4800, y, 0) / m.widacCpu(nr - NR_MASKI, 4800, y, 0); assert.ok(v >= byla - 0.02 && v - byla < 0.16, `schodek ${byla} → ${v} przy ${u}`); byla = v; }
  blisko(byla, 1, 1e-3, 'poza cieniem pełne światło');
});

test('kafle ekranu: snop obok kamery, cały poza kadrem, niczego nie zapala; okiem w snopie zapala cały kadr', () => {
  const m = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8, { samples: 4 }); rt.depthTexture = new THREE.DepthTexture(8, 8);
  const S = new Snopy(m, rt.depthTexture), wej = utworzWejscie(), W = 2560, Hh = 1440, licz = (lampy, oko, cel) => { const L = new RekordySwiatel(80); for (const l of lampy) H.lampa(L, l); return S.przygotuj(L, { maska: new Int16Array(80).fill(-1), gracz: null, obrazy: null, wej, moc: 1 }, H.kamera(oko, cel, { W, H: Hh, near: 1 }), W, Hh); };
  assert.equal(licz([{ x: -2500, y: 5000 }], [0, 0, 0], [1000, 0, 0]), 0, 'równolegle 5 km w bok'); assert.equal(licz([{ x: -2500, z: -2500 }], [0, 0, 0], [1000, 0, 0]), 0, 'pod kamerą');
  assert.equal(licz([{ x: -900 }], [0, 0, 0], [1000, 0, 0]), 1); assert.equal(S.kafle.ile, S.kafle.tx * S.kafle.ty, 'oko w snopie');
  // trzydzieści lamp za kamerą nie zabiera miejsc tym w kadrze, choć są większe na ekranie
  const za = Array.from({ length: 30 }, (_, i) => ({ x: -9000 - 40 * i, os: [-1, 0, 0], px: 900 })), w = Array.from({ length: 6 }, (_, i) => ({ x: 3000 + 100 * i, y: 200 * i, os: [0, 1, 0], px: 100 }));
  assert.equal(licz([...za, ...w], [0, 0, 0], [3000, 300, 0]), 6);
});

test('numery 1–24 idą dalej do map cienia skał, a maska jest jedna na siatkę', () => {
  const skaly = { visibility: (s, P) => s.mul(0.01).add(P.x.mul(0)) }, grid = new LightGrid({ name: 'fxGrid' });
  const m = podlaczMapySkal(grid, skaly);
  assert.equal(grid.shadows, m); assert.equal(maskiSiatki(grid), m); assert.equal(podlaczMapySkal(grid, skaly), m);
  const S = sonda(m); for (const n of [1, 24]) blisko(S.widac(n, 5, 5, 5), n * 0.01, 1e-6, `mapa ${n}`);
  const inna = new LightGrid(); inna.shadows = skaly; assert.equal(maskiSiatki(inna).skaly, skaly, 'atlas wpięty wcześniej zostaje');
  const bez = maskiSiatki(new LightGrid()); blisko(sonda(bez).widac(5, 1, 1, 1), 1, 0, 'bez pasa zwykłe światło się nie zmienia');
});

test('siatka świateł z lampą: światło o numerze maski daje rozkład, a nie sam stożek', async () => {
  const grid = new LightGrid({ name: 'fxGrid' }), m = maskiSiatki(grid), L = new RekordySwiatel(4), o = H.lampa(L);
  grid.begin(0, 0); grid.setBounds(-8000, -8000, 8000, 8000);
  const nr = NR_MASKI + m.n, t = 9 * DEG;
  assert.ok(grid.add(0, 0, 0, 5450, 18, 17.3, 16.2, 0.8, 1, 0, 0, Math.cos(1.06 * t), Math.cos(t), 1, nr, 4000) >= 0); m.zapisz(L.dane, o, P0(), KAFLE, -1); grid.build();
  const p = uniform(new THREE.Vector3()), mat = new THREE.NodeMaterial(); mat.fragmentNode = Fn(() => { const s = float(0).toVar(); grid.loop(p.toVar(), ({ att, col }) => { s.addAssign(att.mul(col.x)); }); return vec4(s, 0, 0, 1); })();
  const b = H.zbuduj(new THREE.Mesh(new THREE.PlaneGeometry(), mat)), f = H.piksele(b, H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: mapy cienia': (G) => { G[0] = 0; } }));
  const E = (x, y, z = 0) => { p.value.set(x, y, z); return f(0, 0)[0]; }, wz = (d, st) => { const x = d / 5450, a = (1 - x * x) ** 2 / (1 + 4 * x * x), q = profil((Math.tan(st * DEG) / Math.tan(t)) ** 2); return 18 * a * q / (1 + 18 / 12 * a * q); };
  for (const d of [300, 1500, 3500]) for (const st of [0, 3, 5, 8]) blisko(E(d * Math.cos(st * DEG), d * Math.sin(st * DEG)), wz(d, st), 0.03, `${d} j., ${st}°`);
  assert.equal(E(1500, 1500 * Math.tan(9.7 * DEG)), 0);
});

/** Atlas narysowany prawdziwym shaderem na procesorze: tylko ściany odwrócone od lampy, mieszanie MAX. */
function atlasCpu(C) {
  const A = new Float32Array(ATLAS_W * ATLAS_H); let obie = 0, tyl = 0;
  assert.equal(C.material.side, THREE.BackSide); assert.equal(C.material.blendEquation, THREE.MaxEquation);
  for (const M of C.modele) {
    if (!M.siatka.visible) continue;
    const b = zbudujBezSkoku(M.siatka), O = H.srodowisko(b, C.kamera), w = H.wierzcholki(b, O), f = H.piksele(b, O), g = M.siatka.geometry, I = g.index.array, p = g.attributes.position.array;
    const od = Object.keys(O.uniformy).find((k) => k !== 'cameraProjectionMatrix'); if (od) Object.defineProperty(O.uniformy, od, { get: () => M.siatka.userData.od });
    for (let e = 0; e < g.instanceCount; e++) for (let t = 0; t < I.length; t += 3) {
      const V = [0, 1, 2].map((k) => w({ position: Array.from(p.subarray(I[t + k] * 3, I[t + k] * 3 + 3)), obj: 0 }, e));
      if (V.some((q) => q.clip[3] <= 0)) continue;
      const S = V.map(({ clip: c }) => [(c[0] / c[3] + 1) / 2 * ATLAS_W, (1 - c[1] / c[3]) / 2 * ATLAS_H]), pole = (S[1][0] - S[0][0]) * (S[2][1] - S[0][1]) - (S[2][0] - S[0][0]) * (S[1][1] - S[0][1]);
      obie++; if (pole <= 0) continue;     // w px (y w dół) przód three ma pole ujemne
      tyl++;
      const x0 = Math.max(0, Math.floor(Math.min(...S.map((q) => q[0])))), x1 = Math.min(ATLAS_W - 1, Math.ceil(Math.max(...S.map((q) => q[0])))), y0 = Math.max(0, Math.floor(Math.min(...S.map((q) => q[1])))), y1 = Math.min(ATLAS_H - 1, Math.ceil(Math.max(...S.map((q) => q[1]))));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const c = [0, 1, 2].map((k) => { const [q, r] = [S[(k + 1) % 3], S[(k + 2) % 3]]; return ((q[0] - x - 0.5) * (r[1] - y - 0.5) - (r[0] - x - 0.5) * (q[1] - y - 0.5)) / pole; });
        if (c.some((q) => q < 0)) continue;
        const u = c.map((q, k) => q / V[k].clip[3]), s = u[0] + u[1] + u[2], vK = [0, 1, 2].map((i) => u.reduce((z, q, k) => z + q * V[k].v.vCienK[i], 0) / s);
        const r = f(x, y, { vCienK: vK, vCienZapas: V[0].v.vCienZapas[0] })[0]; if (r > A[y * ATLAS_W + x]) A[y * ATLAS_W + x] = r;
      }
    }
  }
  return { A, obie, tyl };
}

test('mapa cienia: okręt w stożku zasłania punkty za sobą, obok i przed nim jest jasno; oświetlona burta bez własnego cienia', () => {
  const m = new MaskiLamp(), C = new CienieBryl(m), L = new RekordySwiatel(8), Z = 2.1e6;
  // gracz (0) świeci z dziobu, pancernik (1) stoi skosem w snopie, trzeci okręt poza stożkiem
  const S = H.atrapaSwiata([{ poz: [6e6, -5e6, Z], pol: [900, 180, 90] }, { poz: [6e6 + 2600, -5e6 + 120, Z + 20], pol: [310, 60, 45], kurs: 65 }, { poz: [6e6 + 2600, -5e6 + 1900, Z], pol: [310, 60, 45] }]);
  C.przygotuj(S.zasoby);
  const o = H.lampa(L, { x: 6e6 + 950, y: -5e6 + 40, z: Z + 7, os: [1, 0.03, -0.01], okret: 0, cien: CIEN.DUZY, id: 77 }), D = L.dane;
  H.lampa(L, { x: 6e6, y: -5e6 + 3000, z: Z, os: [0, 1, 0], okret: 0, cien: CIEN.MALY, id: 78 });     // pusty stożek
  C.przydziel(L, S.obrazy, S.obrazy[0], 2);
  assert.equal(C.nPar, 1); assert.equal(C.nKafli, 1); assert.ok(C.kafel[0] >= 0 && C.kafel[0] < DUZYCH); assert.equal(C.kafel[1], -1, 'lampa z pustym stożkiem nie zajmuje kafla');
  const { A, obie, tyl } = atlasCpu(C); assert.equal(obie, 12); assert.ok(tyl >= 6 && tyl <= 10, `ściany odwrócone ${tyl}`);
  m.zapisz(D, o, P0(6e6, -5e6), KAFLE, C.kafel[0]);
  const s = sonda(m); s.mapa((x, y) => A[y * ATLAS_W + x]);
  const w = (x, y, z) => s.widac(NR_MASKI, x, y, z + Z), m2 = new THREE.Matrix4().makeRotationZ(65 * DEG).setPosition(2600, 120, 20), naOkrecie = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m2);
  const lampaL = new THREE.Vector3(950, 40, 7);
  // za środkiem okrętu ciemno na całej długości, przed nim jasno
  for (const q of [-150, -80, 0, 60, 120]) { const p = naOkrecie(q, 0, 0), kier = p.clone().sub(lampaL), za = lampaL.clone().add(kier.clone().multiplyScalar(1.4)), przed = lampaL.clone().add(kier.clone().multiplyScalar(0.8)); assert.equal(w(za.x, za.y, za.z), 0, `za okrętem przy ${q}`); assert.ok(w(przed.x, przed.y, przed.z) > 0.03, `przed okrętem przy ${q}`); }
  // ściana ku lampie (normalna −x w ramie okrętu obróconego o 65° patrzy ku lampie na krawędzi −y… liczą się obie)
  let sw = 0, n = 0;
  for (const [nx, ny, nz, h] of [[0, 1, 0, 60], [0, -1, 0, 60], [1, 0, 0, 310], [-1, 0, 0, 310], [0, 0, 1, 45]]) for (let q = 0; q < 40; q++) {
    const u = ((q * 0.618) % 1) * 1.9 - 0.95, v = ((q * 0.367) % 1) * 1.9 - 0.95, p = naOkrecie(nx ? nx * h : u * 310, ny ? ny * h : (nx ? u : v) * 60, nz ? nz * h : v * 45), N = new THREE.Vector3(nx, ny, nz).transformDirection(m2);
    if (N.dot(lampaL.clone().sub(p)) < 0.15 * p.distanceTo(lampaL)) continue; n++; const k = p.clone().sub(lampaL), kat = Math.atan2(Math.hypot(k.y - 0.03 * k.x, k.z + 0.01 * k.x), k.x) / DEG; if (kat > 6) { n--; continue; } if (w(p.x, p.y, p.z) > 0.03) sw++; }
  assert.ok(n >= 15 && sw === n, `oświetlone punkty burty: ${sw} z ${n}`);
  // obok okrętu jasno także za nim
  const obok = naOkrecie(0, 0, 150), za = lampaL.clone().add(obok.sub(lampaL).multiplyScalar(1.3)); assert.ok(w(za.x, za.y, za.z) > 0.03);
  // odcięta płyta w locie nie rzuca cienia
  S.obrazy[1].lot[7] = 1; const pusty = atlasCpu(C).A; assert.ok(pusty.every((q) => q === 0));
});

test('mapa cienia: nieruchome pudło (skrzynia, blok doku) zasłania tak samo jak okręt, bez puli póz', () => {
  const m = new MaskiLamp(), C = new CienieBryl(m), L = new RekordySwiatel(8), Z = 40, S = H.atrapaSwiata([{ poz: [6e6, -5e6, Z], pol: [900, 180, 90] }]), c = Math.cos(0.5), s0 = Math.sin(0.5);
  C.przygotuj(S.zasoby);
  const o = H.lampa(L, { x: 6e6 + 950, y: -5e6, z: Z, os: [1, 0, 0], okret: 0, cien: CIEN.DUZY, id: 7 }), pudla = { n: 2, dane: Float64Array.from([6e6 + 2500, -5e6 + 30, Z, 60 * c, 60 * s0, 0, -90 * s0, 90 * c, 0, 0, 0, 50, 6e6 - 4000, -5e6, Z, 50, 0, 0, 0, 50, 0, 0, 0, 50]) };
  C.przydziel(L, S.obrazy, S.obrazy[0], 2); assert.equal(C.nPar, 0); C.przydziel(L, S.obrazy, S.obrazy[0], 2, pudla); assert.equal(C.nPar, 1, 'pudło za lampą nie wchodzi'); assert.ok(C.kafel[0] >= 0);
  const { A } = atlasCpu(C); m.zapisz(L.dane, o, P0(6e6, -5e6), KAFLE, C.kafel[0]);
  const q = sonda(m); q.mapa((x, y) => A[y * ATLAS_W + x]); const w = (x, y, z) => q.widac(NR_MASKI, x, y, z + Z);
  assert.equal(w(3600, 50, 0), 0, 'za pudłem'); assert.ok(w(2300, 25, 0) > 0.03, 'przed pudłem'); assert.ok(w(3600, 250, 0) > 0.03 && w(3600, 50, 160) > 0.03, 'obok i nad pudłem');
});

test('kafle cienia: pierwszeństwo, stały kafel lampy między klatkami, własny kadłub tylko dla reflektora za myszą', () => {
  const C = new CienieBryl(new MaskiLamp()), L = new RekordySwiatel(64), S = H.atrapaSwiata(Array.from({ length: 13 }, (_, i) => ({ klucz: `m${i % 3}`, poz: [i * 900, 0, 0], pol: [300, 60, 40] })));
  C.przygotuj(S.zasoby);
  const lista = (kolej) => { L.zacznij(); for (const i of kolej) H.lampa(L, { x: i * 900 + 320, okret: i, cien: i === 0 ? CIEN.DUZY : CIEN.MALY, id: 100 + i, px: 500 - 10 * i, R: 3000 }); };
  lista([0, 1, 2, 3, 4]); C.przydziel(L, S.obrazy, S.obrazy[0], 2);
  const kto = () => Object.fromEntries(Array.from({ length: L.n }, (_, i) => [L.dane[i * KROK_REKORDU + POLE.ID], C.kafel[i]])), a = kto();
  assert.ok(a[100] < DUZYCH); for (const id of [101, 102, 103, 104]) assert.ok(a[id] >= DUZYCH && a[id] < KAFLI);
  lista([3, 4, 1, 0, 5, 2]); C.przydziel(L, S.obrazy, S.obrazy[0], 2); const b = kto(); for (const id of [100, 101, 102, 103, 104]) assert.equal(b[id], a[id], `lampa ${id} zmieniła kafel`);
  assert.equal(new Set(Object.values(b)).size, 6);
  C.przydziel(L, S.obrazy, S.obrazy[0], 1); assert.equal(C.nKafli, 1, 'średnia jakość: tylko gracz'); C.przydziel(L, S.obrazy, S.obrazy[0], 0); assert.equal(C.nKafli, 0); assert.equal(C.nPar, 0);
  // własny kadłub
  L.zacznij(); H.lampa(L, { x: 0, y: 0, z: 60, os: [1, 0, 0], okret: 0, cien: CIEN.DUZY, id: 1, R: 400 }); H.lampa(L, { x: 0, y: 0, z: 60, os: [1, 0, 0], okret: 0, cien: CIEN.DUZY, id: 2, R: 400, rodzaj: RODZAJ.SZUKACZ });
  C.przydziel(L, S.obrazy, S.obrazy[0], 2); assert.equal(C.kafel[0], -1); assert.ok(C.kafel[1] >= 0);
  // tłok: 24 lampy, 20 kafli, najmniejsze na ekranie zostają bez mapy
  L.zacznij(); for (let i = 0; i < 24; i++) H.lampa(L, { x: -400, y: 0, okret: -1, cien: CIEN.MALY, id: 500 + i, px: 100 + i, R: 9000 }); C.przydziel(L, S.obrazy, null, 2);
  assert.ok(C.nKafli <= KAFLI - DUZYCH); for (let i = 0; i < 8; i++) assert.equal(C.kafel[i], -1); assert.ok(C.kafel[23] >= 0);
});

test('kafle ekranu: każdy piksel z choćby śladem snopu leży w zapalonym kaflu', () => {
  const m = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8); rt.depthTexture = new THREE.DepthTexture(8, 8);
  const S = new Snopy(m, rt.depthTexture), b = H.zbuduj(S.stozki), W = 1280, Hh = 720, wej = utworzWejscie(), kam = { projectionMatrix: null, matrixWorld: null, matrixWorldInverse: null }, O = H.srodowisko(b, kam, { 'swiatlaOkretow: głębia': (G) => { G.fill(0); }, 'swiatlaOkretow: mapy cienia': (G) => { G[0] = 0; } }), f = H.piksele(b, O);
  let z = 7; const los = () => (z = (z * 16807) % 2147483647) / 2147483647; let trafien = 0, czesci = 0, prob = 0;
  for (let s = 0; s < 60; s++) {
    const L = new RekordySwiatel(2); H.lampa(L, { os: [los() - 0.5, los() - 0.5, los() - 0.5], pol: 3 + 9 * los(), R: 800 + 7000 * los() });
    const r = 200 + 8000 * los(), k = H.kamera([(los() - 0.5) * r, (los() - 0.5) * r, (los() - 0.5) * r], [(los() - 0.5) * 2000, (los() - 0.5) * 2000, (los() - 0.5) * 2000], { W, H: Hh }); Object.assign(kam, { projectionMatrix: k.projectionMatrix, matrixWorld: k.matrixWorld, matrixWorldInverse: k.matrixWorldInverse });
    const n = S.przygotuj(L, { maska: new Int16Array(2).fill(-1), gracz: null, obrazy: null, wej, moc: 1 }, k, W, Hh), K = S.kafle; prob++; czesci += n ? K.ile / (K.tx * K.ty) : 0;
    if (!n) S.dane.array.set(new Float32Array(28)); else for (let q = 0; q < 160; q++) { const x = Math.floor(los() * W / 2), y = Math.floor(los() * Hh / 2), w = f(x, y, { vSnopNr: 0 }); assert.ok(w.every(Number.isFinite)); if (w[0] < 1e-5) continue; trafien++; const tx = Math.floor(2 * x / KAFEL), ty = Math.floor(2 * y / KAFEL); assert.ok(K.pelny || K.maska[ty * K.tx + tx], `snop ${s}, piksel ${x}, ${y}: ${w[0]}`); }
  }
  assert.ok(trafien > 300, `trafień ${trafien}`); assert.ok(czesci / prob < 0.75, `średnio ${czesci / prob} kadru`);
  // ciągi pokrywają dokładnie zapalone kafle
  const K = new KafleSnopow(); K.zacznij(1000, 500); K.zapal(2, 1, 6, 2); K.zapal(10, 4, 31, 4); assert.equal(K.zapal(-9, 0, -1, 3), false); K.koniec(); const zap = new Set(); for (let i = 0; i < K.n; i++) { const c = K.ciagi[i]; for (let q = 0; q < c >>> 20; q++) zap.add(`${(c & 1023) + q},${(c >>> 10) & 1023}`); }
  const wz = new Set(); for (let y = 0; y < K.ty; y++) for (let x = 0; x < K.tx; x++) if (K.maska[y * K.tx + x]) wz.add(`${x},${y}`); assert.deepEqual([...zap].sort(), [...wz].sort()); assert.equal(K.ile, zap.size);
});

test('nakładka: ta sama powierzchnia bierze swoje teksele, niebo swoje, suma jest miękko obcięta', () => {
  const m = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8); rt.depthTexture = new THREE.DepthTexture(8, 8);
  const S = new Snopy(m, rt.depthTexture), b = H.zbuduj(S.nakladka); S.U.rozm.value.set(64, 64, 32, 32); S.U.ziarno.value = 0;
  // lewa połowa ekranu: kadłub 500 j. przed okiem z jasnością 0,1 w snopie; prawa: niebo z jasnością 0,5
  const kadlub = (px) => px < 31, g = (px) => (kadlub(px) ? 2 : 0);
  const O = H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: głębia': (G, x) => { G[0] = G[2] = g(2 * x); G[1] = G[3] = g(2 * x + 1); }, 'swiatlaOkretow: snopy': (G, x, y) => { const teksel = (x + y) & 1 ? Math.min(g(2 * x), g(2 * x + 1)) : Math.max(g(2 * x), g(2 * x + 1)); G[0] = G[1] = G[2] = teksel > 0 ? 0.1 : 0.5; G[3] = teksel; } }), f = H.piksele(b, O), mk = (x) => 0.8 * x / (0.8 + x);
  for (const y of [9, 20, 41]) for (let x = 20; x < 44; x++) { const w = f(x, y); blisko(w[0], mk(kadlub(x) ? 0.1 : 0.5), 0.004, `piksel ${x}, ${y}`); assert.equal(w[3], 0, 'alfa sceny niesie znaczniki Słońca'); }
  // krata 4 × 4 o średniej 0,3 i stały spadek w poprzek: ziarno znika co do cyfry, a jasność rośnie równo z piksela na piksel
  const krata = H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: głębia': (G) => { G.fill(0); }, 'swiatlaOkretow: snopy': (G, x, y) => { G[0] = G[1] = G[2] = 0.3 + 0.01 * (x + 0.5) + ((((x & 3) * 5 + (y & 3) * 7) % 16) - 7.5) / 40; G[3] = 0; } }), fk = H.piksele(b, krata), lin = (v) => 0.8 * v / (0.8 - v), rzad = Array.from({ length: 12 }, (_, i) => lin(fk(24 + i, 21)[0]));
  for (let i = 1; i < 12; i++) blisko(rzad[i] - rzad[i - 1], 0.005, 1e-3, `przyrost ${i}`);
  // ziarno rozprasza progi 8 bitów: najwyżej pół stopnia ekranu w każdą stronę, nigdy poniżej zera, stałe w czasie
  S.U.ziarno.value = 1; const zz = Array.from({ length: 200 }, (_, i) => fk(6 + i % 20, 6 + Math.floor(i / 20))[0]); S.U.ziarno.value = 0; const bez = zz.map((_, i) => fk(6 + i % 20, 6 + Math.floor(i / 20))[0]), rozn = zz.map((v, i) => 255 * (v ** (1 / 2.2) - bez[i] ** (1 / 2.2))); assert.ok(Math.max(...rozn) > 0.3 && Math.max(...rozn.map(Math.abs)) < 0.7, `ziarno ${Math.max(...rozn)}`);
  const pelna = H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: głębia': (G) => { G.fill(0); }, 'swiatlaOkretow: snopy': (G) => { G[0] = 900; G[1] = 600; G[2] = 0; G[3] = 0; } }), w = H.piksele(b, pelna)(10, 10); assert.ok(w[0] <= 0.8001 && w[1] < w[0] && Math.abs(w[1] / w[0] - 2 / 3) < 1e-4, 'sufit nie zmienia barwy');
  // dziób dalekiego okrętu: trzy teksele szerokości, lampa w jednym z nich. Reszta dzioba nie dostaje jej światła jako białego klocka
  const dziob = (x, y) => (x >= 14 && x <= 16 && y >= 10 && y <= 20 ? 2 : 0), D3 = H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: głębia': (G, x, y) => { G.fill(dziob(x, y)); }, 'swiatlaOkretow: snopy': (G, x, y) => { G[0] = G[1] = G[2] = x === 15 && y === 20 ? 2 : 0; G[3] = dziob(x, y); } }), fd = H.piksele(b, D3);
  assert.ok(fd(30, 41)[0] > 0.2, 'przy samej lampie jasno'); assert.ok(fd(30, 36)[0] < 0.05 && fd(30, 34)[0] < 0.005, `dwa teksele dalej ${fd(30, 36)[0]}`); assert.ok(fd(37, 36)[0] === 0, 'niebo obok ciemne');
});

test('głębia: 1000 / odległość w czterech pikselach naraz, niebo to zero', () => {
  const m = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8); rt.depthTexture = new THREE.DepthTexture(8, 8); rt.depthTexture.name = 'głębia sceny';
  const S = new Snopy(m, rt.depthTexture), b = H.zbuduj(S.quadGlebi), near = 2, far = 4e6, d = (Z) => Math.fround(far / (far - near) * (1 - near / Z)); S.U.rozm.value.set(10, 6, 5, 3); S.U.bliskoDaleko.value.set(1000 / near, 1000 / far);
  const Z = (x, y) => (y === 5 ? Infinity : 50 + 400 * x + 70 * y), f = H.piksele(b, H.srodowisko(b, new THREE.PerspectiveCamera(), { 'głębia sceny': (G, x, y) => { const q = Z(x, y); G[0] = q === Infinity ? 1 : d(q); } })), w = f(2, 1);
  [[4, 2], [5, 2], [4, 3], [5, 3]].forEach(([x, y], i) => blisko(1000 / w[i], Z(x, y), Z(x, y) * 0.002, `piksel ${x}, ${y}`)); assert.equal(f(2, 2)[2], 0); assert.equal(f(2, 2)[3], 0);
});

test('soczewka: z boku mały punkt, na wprost oślepia; kadłub przygasza ją płynnie, dym też', () => {
  const m = new MaskiLamp(), rt = new THREE.RenderTarget(8, 8); rt.depthTexture = new THREE.DepthTexture(8, 8);
  const S = new Snopy(m, rt.depthTexture), C = new Soczewki(S), W = 2560, Hh = 1440, wej = utworzWejscie(), L = new RekordySwiatel(8), A = C.dane.array; S.U.rozm.value.set(W, Hh, W / 2, Hh / 2);
  const zrob = (oko, o = {}) => { L.zacznij(); H.lampa(L, o); const k = H.kamera(oko, [0, 0, 0], { W, H: Hh }); return C.przygotuj(L, { wej, moc: 1 }, k, W, Hh); };
  assert.equal(zrob([4000, 0, 0]), 1); const wprost = A[4], obw = A[8]; zrob([0, 4000, 0]); const bok = A[4], obwB = A[8]; assert.ok(wprost > 6 * bok && obw > 2 * obwB, `na wprost ${wprost}, z boku ${bok}, obwódka ${obw} i ${obwB}`); assert.ok(obwB <= 26 && obw <= 182 && obw > 26);
  blisko(bok, 1.4 * 0.352, 0.01, 'dokładnie z boku: sam blask szkła, już przygasający ku tyłowi'); assert.equal(zrob([-4000, 0, 0]), 0, 'zza lampy nic');
  zrob([0, 9e4, 0]); assert.ok(A[7] === Math.fround(0.7) && A[4] > 0.1, 'z daleka punkt, który nie znika');
  assert.equal(zrob([0, 300, 0], { rodzaj: RODZAJ.NAWIGACYJNA, bokiem: 2.5, szklo: 1.2, pol: 0 }), 1); blisko(A[4], 2.5, 0.01, 'nawigacyjna świeci w każdą stronę');
  wej.osrodek = { tlo: 0, powietrze: null, n: 1, kule: [{ x: 2000, y: 0, z: 0, r: 500, gestosc: 1 }] }; zrob([4000, 0, 0]); blisko(A[4] / wprost, Math.exp(-1.5), 0.01, 'dym na drodze'); wej.osrodek = { tlo: 0, powietrze: null, kule: [], n: 0 };
  // zasłonięcie w wierzchołku: krawędź kadłuba przez środek krążka
  zrob([0, 300, 0]); const b = zbudujBezSkoku(C.siatka); let gl = () => 0; const O = H.srodowisko(b, new THREE.PerspectiveCamera(), { 'swiatlaOkretow: głębia': (G, x, y) => { for (let q = 0; q < 4; q++) G[q] = gl(2 * x + (q & 1), 2 * y + (q >> 1)); } }), w = H.wierzcholki(b, O), rog = () => w({ position: [1, 1, 0] }, 0);
  const pelna = rog().v.vSoczB[0]; gl = () => 1000 / 100; blisko(rog().v.vSoczB[0], 0, 0, 'cała za kadłubem'); gl = (x) => (x < W / 2 ? 10 : 0); const pol = rog().v.vSoczB[0]; assert.ok(pol > 0.3 * pelna && pol < 0.8 * pelna, `w połowie ${pol / pelna}`); gl = () => 1000 / 300.5; blisko(rog().v.vSoczB[0], pelna, 1e-6, 'własna obudowa nie zasłania');
  assert.ok(C.dane.array.every(Number.isFinite)); const f = H.piksele(b, O), v = (p, o = {}) => f(0, 0, { vSoczP: p, vSoczB: [6, 5, 4, 5], vSoczK: [20, 1, 0, 1], ...o }); assert.ok(v([0, 0])[0] > 6 && v([12, 0])[0] < 0.4 && v([12, 0])[0] > 0); blisko(v([20, 0])[0], 0, 1e-6, 'na brzegu zero'); assert.ok(v([3, 0], { vSoczK: [20, 1, 0, 0.3] })[0] < 1 && v([0, 3], { vSoczK: [20, 1, 0, 0.3] })[0] > 5, 'szkło z ukosa jest elipsą');
});

test('obudowy: noga stoi na blasze, bęben patrzy w osi, przy reflektorze za myszą noga zostaje w pionie okrętu', () => {
  const S = H.atrapaSwiata([{ poz: [1e6, 2e6, 500], pol: [900, 180, 90] }]), O3 = new Oprawy3D(null, new THREE.Scene()), L = new RekordySwiatel(8), W = [1e6 + 800, 2e6 + 30, 620];
  H.lampa(L, { x: W[0], y: W[1], z: W[2], os: [1, 0.2, 0.7], okret: 0, rodzaj: RODZAJ.SZUKACZ, wys: 9, szklo: 3 }); H.lampa(L, { x: W[0], y: W[1] + 20, z: W[2], rodzaj: RODZAJ.PODSWIETLENIE, szklo: 0.7, wys: 1.5 }); H.lampa(L, { bryla: 0 });
  assert.equal(O3.ustaw(L, S.obrazy, 1e6, 2e6, 500), 2); assert.deepEqual(O3.siatki.map((s) => s.geometry.instanceCount), [1, 1]);
  for (const [k, s] of O3.siatki.entries()) {
    const b = zbudujBezSkoku(s), kam = new THREE.PerspectiveCamera(), O = H.srodowisko(b, kam, {}, s.matrixWorld), D = O3.dane.array.subarray(k * 512 * 5 * 4), g = s.geometry.attributes, a = [D[4], D[5], D[6]], srod = [D[0], D[1], D[2]], sz = D[3];
    // pozycja z WGSL: `positionLocal` trafia do wyjścia przez macierze; kamera jednostkowa daje ją wprost
    const P = H.wierzcholki(b, O), poz = (i) => { kam.projectionMatrix.identity(); kam.matrixWorldInverse.identity(); return P({ position: [g.position.getX(i), g.position.getY(i), g.position.getZ(i)], normal: [g.normal.getX(i), g.normal.getY(i), g.normal.getZ(i)], czesc: [g.czesc.getX(i), g.czesc.getY(i)] }, 0).clip.map((q, j) => q - (j < 3 ? s.matrixWorld.elements[12 + j] : 0)); };
    let dno = Infinity, szkla = 0; for (let i = 0; i < g.position.count; i++) { const p = poz(i); assert.ok(p.every(Number.isFinite)); dno = Math.min(dno, p[2]); if (g.czesc.getY(i) > 0) { szkla++; blisko((p[0] - srod[0]) * a[0] + (p[1] - srod[1]) * a[1] + (p[2] - srod[2]) * a[2], 0, 0.05, 'szkło stoi w płaszczyźnie lampy'); } }
    assert.ok(szkla > 0); blisko(dno, srod[2] - [9, 1.5][k], 0.06 * sz + 0.05, `noga ${k} stoi na blasze`);
    // ściany na zewnątrz: normalna geometrii zgodna z nawinięciem
    const I = s.geometry.index.array; for (let t = 0; t < I.length; t += 3) { const v = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(g.position, I[t + q])), n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])); if (n.length() > 1e-6) assert.ok(n.normalize().dot(new THREE.Vector3().fromBufferAttribute(g.normal, I[t])) > 0.9); }
  }
  O3.zgas(); assert.ok(O3.siatki.every((s) => !s.visible));
});

test('czytelnicy siatki budują się z maską i mieszczą w limitach karty', async () => {
  const C = await import('../src/3d/slonce/cienCial.js'); C.ustawTrybCieniCial3D?.(true);
  const { ShadowAtlas } = await import('../src/3d/asteroids/spotShadows.js'), { ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const grid = new LightGrid({ name: 'fxGrid' }); podlaczMapySkal(grid, new ShadowAtlas());
  const r = H.nowyRenderer(); r.lighting = new GridLighting(grid);
  const z = new ZasobyPlyt({ nowyWyglad: true, obiekty: 64, wektoryPbr: 64 }), g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 4], ['skinA', 4], ['skinB', 4], ['obj', 1], ['faza', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * s), s));
  const obud = new Oprawy3D(null, new THREE.Scene()).siatki, licz = (s) => ({ storage: ile(s, /var<storage/g), uniform: ile(s, /var<uniform>/g), tekstury: ile(s, /: texture_/g) });
  for (const [n, s] of [['poszycie', new THREE.Mesh(g, z.material)], ['reflektor', obud[0]], ['skrzynka', obud[1]]]) { const w = H.zbuduj(s, { renderer: r, swiatla: [new THREE.DirectionalLight()] }).fragmentShader, l = licz(w); assert.match(w, /swiatlaOkretowMaski/, n); assert.ok(l.storage <= 8 && l.uniform <= 12 && l.tekstury <= 16, `${n}: ${JSON.stringify(l)}`); }
  const kern = Fn(() => { const a = float(0).toVar(); grid.loop(vec4(1).xyz, ({ att }) => { a.addAssign(att); }); instancedArray(1, 'float').element(0).assign(a); })().compute(1), bk = r.backend.createNodeBuilder(kern, r); bk.build(); assert.match(bk.computeShader, /swiatlaOkretowMaski/); const l = licz(bk.computeShader); assert.ok(l.storage <= 8 && l.tekstury <= 16);
});

test('Core3D: krok po świecie idzie przed FG także przy rozmyciu ruchu, bez zgłoszeń nic nie robi, a stan wraca po błędzie', async () => {
  const { Core3D } = await import('../src/3d/core3d.js'), zr = readFileSync(new URL('../src/3d/core3d.js', import.meta.url), 'utf8');
  const petla = zr.indexOf('for (const pass of this._scenePasses) {'), krok = zr.indexOf('if (pass === this.renderPassFg) this._runPoSwiecie();', petla), sm = zr.indexOf('else if (smugaRuchu', petla), kil = zr.indexOf('if (pass === this.renderPassKilwater)', petla);
  assert.ok(petla > 0 && krok > petla && krok < kil && kil < sm, 'krok stoi przed wyborem ścieżki passa');
  const kam = { layers: { mask: 5 } }, log = [], cel = {}, zapas = ['renderer', 'composerTarget', 'renderPassFg', 'getPassCamera', '_readRenderInfoInto', '_addRenderInfoDelta', '_resolveSkipTarget', '_poSwiecie'].map((k) => [k, Core3D[k]]);
  Object.assign(Core3D, { renderer: { t: cel, getRenderTarget() { return this.t; }, setRenderTarget(t) { this.t = t; } }, composerTarget: cel, renderPassFg: { ortho: false }, getPassCamera: () => kam, _readRenderInfoInto() { log.push('licznik'); }, _addRenderInfoDelta() { log.push('koniec'); }, _resolveSkipTarget: null, _poSwiecie: null });
  try {
    Core3D._runPoSwiecie(); assert.deepEqual(log, []);
    const f = (k) => { log.push('krok'); assert.equal(k, kam); assert.equal(Core3D._resolveSkipTarget, cel); k.layers.mask = 1; Core3D.renderer.setRenderTarget(null); }; Core3D.addPoSwiecie(f); Core3D.addPoSwiecie(f);
    Core3D._runPoSwiecie(); assert.deepEqual(log, ['licznik', 'krok', 'koniec']); assert.equal(kam.layers.mask, 5); assert.equal(Core3D.renderer.t, cel); assert.equal(Core3D._resolveSkipTarget, null);
    Core3D.removePoSwiecie(f); Core3D.addPoSwiecie(() => { kam.layers.mask = 9; throw new Error('x'); }); assert.throws(() => Core3D._runPoSwiecie()); assert.equal(kam.layers.mask, 5); assert.equal(Core3D._resolveSkipTarget, null);
  } finally { for (const [k, v] of zapas) Core3D[k] = v; }
  const pas = readFileSync(new URL('../src/3d/asteroids/asteroidBelt.js', import.meta.url), 'utf8'); assert.equal(ile(pas, /podlaczMapySkal\(this\.grid, this\.atlas\)/g), 2); assert.ok(!/grid\.shadows\s*=/.test(pas));
});

/** `ObrazSwiatel` bez karty: części jak w `start()`, rysunek przechwycony. */
async function obrazBezKarty(okrety) {
  const { ObrazSwiatel } = await import('../src/3d/swiatlaOkretow/obrazSwiatel.js'), { Core3D } = await import('../src/3d/core3d.js');
  const grid = new LightGrid({ name: 'fxGrid' }), swiat = H.atrapaSwiata(okrety), wej = utworzWejscie(), L = new RekordySwiatel(), ob = new ObrazSwiatel(swiat, L, wej), rt = new THREE.RenderTarget(1280, 720); rt.depthTexture = new THREE.DepthTexture(8, 8);
  ob.maski = maskiSiatki(grid); ob.cienie = new CienieBryl(ob.maski); ob.cienie.przygotuj(swiat.zasoby); ob.snopy = new Snopy(ob.maski, rt.depthTexture); ob.soczewki = new Soczewki(ob.snopy); ob.oprawy = new Oprawy3D(null, new THREE.Scene()); ob.nakladki = new THREE.Scene(); ob._gotowe = true;
  const kam = H.kamera([swiat.obrazy[0].partie.grupa.matrixWorld.elements[12] + 900, swiat.obrazy[0].partie.grupa.matrixWorld.elements[13] - 5000, 3500], [swiat.obrazy[0].partie.grupa.matrixWorld.elements[12] + 900, swiat.obrazy[0].partie.grupa.matrixWorld.elements[13], 0], { W: 1280, H: 720 }), log = [], barwa = new THREE.Color(0x123456);
  const renderer = { autoClear: false, autoClearColor: true, autoClearDepth: true, autoClearStencil: true, cel: rt, getRenderTarget() { return this.cel; }, setRenderTarget(c) { this.cel = c; }, initRenderTarget() {}, getClearAlpha: () => 0.25, getClearColor: (c) => c.copy(barwa), setClearColor(c) { if (c?.isColor) barwa.copy(c); else barwa.set(c); }, render(sc) { if (this.zapisuj) log.push([sc.name, this.cel === rt ? 'scena' : this.cel.texture.name, this.autoClear]); }, zapisuj: true };
  const zapas = ['renderer', 'composerTarget', 'getPassCamera'].map((k) => [k, Core3D[k]]); Object.assign(Core3D, { renderer, composerTarget: rt, getPassCamera: () => kam });
  return { ob, grid, swiat, wej, L, kam, log, renderer, barwa, oddaj: () => { for (const [k, v] of zapas) Core3D[k] = v; } };
}
const FLOTA = Array.from({ length: 13 }, (_, i) => ({ klucz: `m${i % 4}`, poz: [6e6 + (i % 5) * 1500, -5e6 + Math.floor(i / 5) * 1300 - 1300, (i % 3) * 60], pol: [300, 60, 40], kurs: i * 27 }));
const lampyFloty = (L, S, faza = 0) => { L.zacznij(); S.obrazy.forEach((ob, i) => { const m = ob.partie.grupa.matrixWorld, p = new THREE.Vector3(), a = new THREE.Vector3(); for (const s of [-1, 1]) { p.set(305, 40 * s, 12).applyMatrix4(m); a.set(1, 0.026 * s, faza).transformDirection(m); H.lampa(L, { x: p.x, y: p.y, z: p.z, os: a.toArray(), okret: i, cien: i ? CIEN.MALY : CIEN.DUZY, id: 10 * i + s, px: 400 - 20 * i, szklo: 1.4, R: 2600 }); }
  for (let k = 0; k < 8; k++) { p.set(-250 + 60 * k, k % 2 ? 58 : -58, 41).applyMatrix4(m); H.lampa(L, { x: p.x, y: p.y, z: p.z, os: [0.2, 0.1, -1], pol: 40, polG: 30, szklo: 0.6, R: 40, J: 0, okret: i, rodzaj: RODZAJ.PODSWIETLENIE, id: 1000 + 10 * i + k, wys: 1.5 }); } }); };

test('klatka: światła siatki, mapy i trzy rysunki po świecie; zgaszenie zeruje wszystko, stan renderera wraca', async () => {
  const T = await obrazBezKarty(FLOTA), { ob, grid, L, log } = T, ctx = { grid, renderer: T.renderer };
  try {
    grid.begin(6e6, -5e6); grid.setBounds(-16000, -16000, 16000, 16000); lampyFloty(L, T.swiat);
    ob.swiatla(ctx); grid.build(); assert.equal(grid.count, 130); assert.equal(ob.stat.plamy, 130); assert.ok(ob.stat.mapy >= 4 && ob.stat.rzucajacy >= ob.stat.mapy, JSON.stringify(ob.stat)); assert.equal(ob.stat.obudowy, 130);
    // światło siatki: właściciel lamp okrętów, numer maski, stożek dla wąskiej wiązki, dookoła dla szerokiej i stromej
    for (let i = 0; i < 130; i++) { const o = i * 16, szer = i % 10 > 1; assert.equal(grid.lights[o + 15], 4000); assert.equal(grid.lights[o + 14], NR_MASKI + i); assert.equal(grid.lights[o + 11] < -1.5, szer); if (!szer) { blisko(grid.lights[o + 12], Math.cos(9 * DEG), 1e-6); assert.ok(grid.lights[o + 11] < grid.lights[o + 12]); } }
    ob.mapy(ctx); ob._rysuj(T.kam); assert.deepEqual(log.map((q) => q.slice(0, 2)), [['światła okrętów: rzucający cień', 'swiatlaOkretow: mapy cienia'], ['światła okrętów: głębia', 'swiatlaOkretow: głębia'], ['światła okrętów: snopy', 'swiatlaOkretow: snopy'], ['', 'scena']]); assert.deepEqual(log.map((q) => q[2]), [true, false, true, false], 'czyszczone są mapy i snopy, nigdy scena');
    assert.equal(T.barwa.getHex(), 0x123456); assert.equal(T.renderer.autoClear, false); assert.ok(ob.stat.snopy >= 20 && ob.stat.snopy <= 24); assert.ok(ob.stat.soczewki > 8, `soczewki ${ob.stat.soczewki}`); assert.ok(ob.pamiec() < 12e6, `pamięć przy 1280 × 720: ${ob.pamiec()}`);
    // pas asteroid świeci graczowi sam: jego para milknie w siatce i w snopie, reszta bez zmian
T.wej.pas = 1; grid.begin(6e6, -5e6); const pasa = grid.count; lampyFloty(L, T.swiat); ob.swiatla(ctx); assert.equal(grid.count - pasa, 128); T.wej.pas = 0.4; grid.begin(6e6, -5e6); lampyFloty(L, T.swiat); ob.swiatla(ctx); assert.equal(grid.count, 130, 'w drodze do pasa obie pary'); T.wej.pas = 0;
    log.length = 0; ob.zgas(); ob.mapy(ctx); ob._rysuj(T.kam); assert.equal(log.length, 0); assert.ok(Object.values(ob.stat).every((q) => q === 0)); assert.ok(ob.oprawy.siatki.every((q) => !q.visible));
    // jakość niska: snopy tylko gracza, bez map
    T.wej.jakosc = 0; grid.begin(6e6, -5e6); lampyFloty(L, T.swiat); ob.swiatla(ctx); ob._rysuj(T.kam); assert.equal(ob.stat.mapy, 0); assert.equal(ob.stat.snopy, 2);
  } finally { T.oddaj(); }
});

test('klatka nie zostawia śmieci w pamięci', async () => {
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs'), T = await obrazBezKarty(FLOTA), { ob, grid, L } = T, ctx = { grid, renderer: T.renderer };
  try {
    T.renderer.zapisuj = false; T.wej.osrodek = { tlo: 0.1, powietrze: { x: 6e6, y: -5e6, z: -40000, R: 37800, h: 900, gestosc: 0.8 }, kule: [{ x: 6e6, y: -5e6, z: 0, r: 900, gestosc: 0.6 }], n: 1 }; lampyFloty(L, T.swiat);
    // bez plam: `grid.add` siatki świateł (nie nasz plik) pakuje swoje ułamki przy każdym świetle, tak samo u wszystkich, którzy ją wołają
    ob.strojenie.plama = 0;
    const klatka = (i) => { grid.begin(6e6, -5e6); L.dane[POLE.AZ] = (i % 7) * 1e-4; ob.swiatla(ctx); ob.mapy(ctx); ob._rysuj(T.kam); };
    for (let i = 0; i < 400; i++) klatka(i);
    const na = await untilSteady(() => allocatedBytes(klatka, 200) / 200, (b) => b < 3000, { warm: () => { for (let i = 0; i < 200; i++) klatka(i); } }); assert.ok(na < 3000, `${na} B na klatkę`);
  } finally { T.oddaj(); }
});

test('bufory mieszczą się w założeniach', () => { assert.ok(MASEK * 6 * 16 < 65536); assert.equal(KAFLE.length, KAFLI * 3); const zaj = new Set(); for (let k = 0; k < KAFLI; k++) for (let y = 0; y < KAFLE[k * 3 + 2]; y += 256) for (let x = 0; x < KAFLE[k * 3 + 2]; x += 256) { const q = `${KAFLE[k * 3] + x},${KAFLE[k * 3 + 1] + y}`; assert.ok(!zaj.has(q)); zaj.add(q); } assert.equal(zaj.size, 32); });
