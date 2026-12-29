// Roboty miasta (dema/pojazdy-miasta, zestaw `modele/roboty.*`): umowa danych i budżety, ruch bez ślizgania stóp, przejście od czynności agenta
// do rekordu, WGSL bez karty.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { MAKS_CZESCI, MAKS_RUCHOW, MATERIALY, R, REKORD, RUCH, SW, SWIATLA, ruchIFaza } from '../dema/pojazdy-miasta/dane.js';
import { polaczZestawy, rozlozModele, utworzPojazdy } from '../dema/pojazdy-miasta/pojazdy3D.js';
import { czyRobot, modeleRobotow, utworzRuchRobotow } from '../dema/pojazdy-miasta/roboty.js';
import { CZYNNOSC } from '../src/game/cityBuilder/agenciBufor.js';
import { NR_ROBOTA, ROBOTY } from '../src/game/cityBuilder/agenciLiczby.js';

const KAT = 'dema/pojazdy-miasta/modele/', wczytaj = (n) => { const j = JSON.parse(readFileSync(KAT + n + '.json', 'utf8')), b = readFileSync(KAT + n + '.bin'); assert.equal(j.bajty, b.length, `${n}: bajty`); return rozlozModele(j, b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const Z = polaczZestawy(wczytaj('pojazdy'), wczytaj('roboty')), roboty = Z.modele.filter(czyRobot), kamera = (d) => { const k = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 4000); k.up.set(0, 0, 1); k.position.set(0, -d * 0.8, 1 + d * 0.6); k.lookAt(0, 0, 1); k.updateMatrixWorld(); return k; };

/** Kość `nazwa` w klatce `k` (od początku ruchu `ruch`): miejsce, skala, obrót. */
function kosc(m, ruch, k, nazwa) {
  const kosci = m.czesci.filter((c) => c.ruch === RUCH.kosc).map((c) => c.nazwa), i = kosci.indexOf(nazwa), od = m.ruchy.slice(0, ruch).reduce((s, r) => s + r[1], 0), o = ((od + k) * kosci.length + i) * 8, t = m.klatki;
  assert.ok(i >= 0, `${m.nazwa}: ${nazwa}`); return { p: [t[o], t[o + 1], t[o + 2]], s: t[o + 3], q: [t[o + 4], t[o + 5], t[o + 6], t[o + 7]] };
}
const punkt = ({ p, s, q: [x, y, z, w] }, v) => { const a = v.map((c) => c * s), t = [2 * (y * a[2] - z * a[1]), 2 * (z * a[0] - x * a[2]), 2 * (x * a[1] - y * a[0])]; return [p[0] + a[0] + w * t[0] + y * t[2] - z * t[1], p[1] + a[1] + w * t[1] + z * t[0] - x * t[2], p[2] + a[2] + w * t[2] + x * t[1] - y * t[0]]; };

test('zestaw: numery jak u agentów, budżety trójkątów, bajty wierzchołków, części i ruchy w limitach', () => {
  for (const m of roboty) assert.ok(NR_ROBOTA[m.nazwa] >= 14, `${m.nazwa}: nazwa z tabeli agentów`);
  const t = modeleRobotow(Z.nr); for (const [n, r] of Object.entries(ROBOTY)) assert.equal(t[n], Z.nr[r.id] ?? -1, `numer ${n} agentów wskazuje model ${r.id}`);
  assert.ok(roboty.length >= 1 && Z.nr.pierscien !== undefined && Z.nr.miejski === 0, 'pojazdy zachowują swoje numery');
  for (const m of roboty) {
    const [a, b] = m.pudlo, t = m.poziomy.map((p) => p.trojkaty), maks = [160000, 26000, 3200];
    t.forEach((n, l) => assert.ok(n <= maks[l], `${m.nazwa} poziom ${l}: ${n} trójkątów`)); assert.ok(t[0] > 3 * t[1] && t[1] > 3 * t[2]);
    assert.ok(m.czesci.length <= MAKS_CZESCI && m.ruchy.length <= MAKS_RUCHOW && m.ruchy.length >= 4); assert.ok(m.progi.length === 3 && m.progi[0] > m.progi[1]);
    assert.ok(b[2] > 1.6 && b[2] < 2.1, 'wzrost człowieka');
    for (const [l, p] of m.poziomy.entries()) {
      const { poz, norm, dane, idx } = p.tab, swieci = new Set(); let naj = 0; for (const i of idx) naj = Math.max(naj, i); assert.equal(naj, p.wierzcholki - 1);
      for (let i = 0; i < dane.length; i += 4) { assert.ok(dane[i] < MATERIALY.length && dane[i + 1] < SWIATLA.length && dane[i + 2] < m.czesci.length, `${m.nazwa} ${l}: bajty`); swieci.add(SWIATLA[dane[i + 1]]); }
      for (const v of poz) assert.ok(Number.isFinite(v)); for (let i = 0; i < norm.length; i += 4) { const d = Math.sqrt(norm[i] ** 2 + norm[i + 1] ** 2 + norm[i + 2] ** 2); assert.ok(d > 32000 && d < 33500, `normalna ${d}`); }
      assert.ok(swieci.has('znak'), `${m.nazwa} ${l}: światło obręczy na każdym poziomie`);
    }
    const kosci = m.czesci.filter((c) => c.ruch === RUCH.kosc).length, klatek = m.ruchy.reduce((s, r) => s + r[1], 0); assert.equal(m.klatki.length, klatek * kosci * 8);
    for (let i = 0; i < m.klatki.length; i += 8) { const q = m.klatki.subarray(i + 4, i + 8), d = Math.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2 + q[3] ** 2); assert.ok(Math.abs(d - 1) < 1e-4 && m.klatki[i + 3] >= 0 && m.klatki[i + 3] < 1.6); }
    // karta miesza kwaterniony wprost, więc sąsiednie klatki mają ten sam znak
    let od = 0; for (const [, n] of m.ruchy) { for (let k = 1; k < n; k++) for (let i = 0; i < kosci; i++) { const u = ((od + k) * kosci + i) * 8 + 4, v = u - kosci * 8; let s = 0; for (let c = 0; c < 4; c++) s += m.klatki[u + c] * m.klatki[v + c]; assert.ok(s > 0.6, `${m.nazwa}: skok obrotu`); } od += n; }
  }
});

test('chód: stopa na ziemi stoi w miejscu, nie wchodzi pod chodnik, a krok wraca do początku', () => {
  for (const m of roboty.filter((r) => r.rodzaj === 'chodzacy')) for (const nr of [CZYNNOSC.idzie, CZYNNOSC.niesie]) {
    const [nazwa, n, dl, z] = m.ruchy[nr]; assert.equal(z, 1, 'krok idzie z drogi'); let podpor = 0;
    for (const s of ['stopaL', 'stopaP']) for (const v of [[-0.085, 0, -0.1], [0.118, 0, -0.1]]) for (let k = 0; k < n; k++) {
      const a = punkt(kosc(m, nr, k, s), v), b = punkt(kosc(m, nr, (k + 1) % n, s), v); assert.ok(a[2] > -0.006, `${m.nazwa} ${nazwa}: stopa pod ziemią ${a[2]}`);
      // oba końce odcinka przy ziemi: punkt cofa się względem ciała dokładnie o przebytą drogę
      if (a[2] < 0.004 && b[2] < 0.004) { podpor++; assert.ok(Math.abs(b[0] - a[0] + dl / n) < 0.004 && Math.abs(b[1] - a[1]) < 0.004, `${m.nazwa} ${nazwa} klatka ${k}: poślizg ${(b[0] - a[0] + dl / n).toFixed(4)}`); }
    }
    assert.ok(podpor > n * 0.8, `${nazwa}: podparcie ${podpor}`);
    const skrz = kosc(m, nr, 0, 'skrzynka').s; assert.equal(skrz, nr === CZYNNOSC.niesie ? 1 : 0, 'skrzynka tylko przy niesieniu');
  }
});

test('rekord: czynność agenta i płynne przejście', () => {
  assert.equal(Math.floor(ruchIFaza(2, 1)), 2, 'faza nie przeskakuje do następnego ruchu');
  const p = utworzPojazdy({ modele: Z, pojemnosc: 8 }), r = utworzRuchRobotow({ rek: p.rek, modele: Z.modele }), a = p.dodaj('pierscien'), pole = (s, f) => p.rek[s * REKORD + R[f]];
  r.nowy(a, 0.4); assert.equal(r.ustaw(a, CZYNNOSC.idzie, 10), CZYNNOSC.idzie); assert.equal(pole(a, 'ciag'), 1, 'świeży robot od razu idzie');
  r.ustaw(a, CZYNNOSC.pracuje, 11); assert.ok(pole(a, 'ciag') < 0.05 && pole(a, 'skret') === 3 && pole(a, 'wychyl') === 1); r.ustaw(a, CZYNNOSC.pracuje, 11.16); assert.ok(pole(a, 'ciag') > 0.3 && pole(a, 'ciag') < 0.7); r.ustaw(a, CZYNNOSC.pracuje, 12); assert.equal(pole(a, 'ciag'), 1);
  assert.equal(r.ustaw(a, 9, 13), Z.modele[Z.nr.pierscien].ruchy.length - 1, 'nieznana czynność nie wychodzi poza tabelę ruchów');
});

test('kurs: na rogu i przy pasach robot obraca się płynnie krótszą stroną, świeży od razu patrzy, gdzie trzeba', () => {
  const p = utworzPojazdy({ modele: Z, pojemnosc: 8 }), r = utworzRuchRobotow({ rek: p.rek, modele: Z.modele }), a = p.dodaj('pierscien'), o = a * REKORD, krok = (cel, droga, czynnosc, czas) => { p.rek[o + R.kurs] = cel; p.rek[o + R.obrot] = droga; r.ustaw(a, czynnosc, czas); return p.rek[o + R.kurs]; }, blisko = (x, y, e = 1e-3) => assert.ok(Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))) < e, `${x} zamiast ${y}`);
  r.nowy(a, 0); blisko(krok(2, 100, 1, 5), 2);
  // róg: kurs przeskakuje o 90°, a robot kończy zakręt po niecałych dwóch metrach marszu; droga zawija się po drodze
  let k = 2, naj = 0, t = 5, L = 4095.5; blisko(krok(2, L, 1, t), 2); for (let i = 1; i <= 110; i++) { t += 1 / 60; L += 1.4 / 60; const n = krok(2 + Math.PI / 2, L % 4096, 1, t); naj = Math.max(naj, Math.abs(n - k)); k = n; if (i === 12) assert.ok(k > 2.4 && k < 3.2, `po 28 cm ${k}`); } blisko(k, 2 + Math.PI / 2, 0.01); assert.ok(naj < 0.1, `największy obrót na klatkę ${naj}`);
  // stoi: droga się nie zmienia, więc obraca się w czasie, z 3 do −3 przez pół obrotu z tyłu, a nie dookoła
  r.nowy(a, 0); krok(3, 0, 0, 20); t = 20; k = 3; naj = 0; for (let i = 0; i < 100; i++) { t += 1 / 60; const n = krok(-3, 0, 0, t); naj = Math.max(naj, Math.abs(n - k)); k = n; } blisko(k, -3, 0.01); assert.ok(k > 3 && naj < 0.02, `${k}, ${naj}`);
  // mech cofa się przez ten sam róg: droga maleje, także przez zero licznika, a obrót idzie tak samo jak w przód
  r.nowy(a, 0); krok(1, 0.5, 2, 30); t = 30; L = 4096.5; k = 1; for (let i = 0; i < 110; i++) { t += 1 / 60; L -= 1.4 / 60; const n = krok(1 - Math.PI / 2, L % 4096, 2, t); assert.ok(Math.abs(n - k) < 0.1); k = n; } blisko(k, 1 - Math.PI / 2, 0.01); r.nowy(a, 0); krok(-3, 0, 1, 40); t = 40;
  // idzie w miejscu (droga stoi): kurs się nie zmienia; przestawiony daleko patrzy od razu
  blisko(krok(0, 0, 1, t + 0.01), -3, 0.02); blisko(krok(1, 50, 1, t + 0.02), 1); r.nowy(a, 0); blisko(krok(-1, 50, 0, t + 0.03), -1);
});

test('poziomy z manifestu i liczba rysunków: jeden cień na wszystkich chodzących', () => {
  const p = utworzPojazdy({ modele: Z, pojemnosc: 64 }); for (let i = 0; i < 20; i++) p.dodaj('pierscien', { x: i - 10, swiatla: SW.pozycyjne }); p.dodaj('ciezarowka', { y: 4 });
  const st = p.aktualizuj({ kamera: kamera(12), wysokosc: 1080, czas: 1 }); assert.equal(st.wKadrze, 21); assert.ok(p.sladR.visible); assert.ok(st.rysunki <= 9, `${st.rysunki} rysunków`);
  const px = 1.92 * 1080 / (2 * Math.tan(20 * Math.PI / 180)), poz = (d) => { p.aktualizuj({ kamera: kamera(d), wysokosc: 1080 }); return p.poziom[10]; }; assert.equal(poz(px / 600), 0); assert.equal(poz(px / 150), 1); assert.equal(poz(px / 30), 2);
  p.wyczysc(); p.dodaj('rodzinny'); p.aktualizuj({ kamera: kamera(12), wysokosc: 1080 }); assert.equal(p.sladR.visible, false, 'bez robotów cień robotów się nie rysuje');
});

test('WGSL: materiał z kośćmi i cień robotów budują się bez karty, w limitach karty', () => {
  const kanwa = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }, p = utworzPojazdy({ modele: Z, pojemnosc: 16 }), sc = new THREE.Scene(), slo = new THREE.DirectionalLight(); sc.add(slo, p.grupa); assert.equal(p.siatkiRozgrzewki().length, 4);
  for (const s of p.siatkiRozgrzewki()) {
    const r = new THREE.WebGPURenderer({ canvas: kanwa }); r.hasFeature = () => false; r.highPrecision = true; const k = kamera(20), b = r.backend.createNodeBuilder(s, r); b.scene = sc; b.camera = k; b.material = s.material; b.lightsNode = r.lighting.getNode(sc, k); b.lightsNode.setLights([slo]); b.environmentNode = null; b.fogNode = null; b.clippingContext = null; b.build();
    const wyjsc = [...b.vertexShader.matchAll(/@location\(\s*\d+\s*\)[^\n]*:\s*vec\d<f32>|@location\(\s*\d+\s*\)[^\n]*:\s*f32/g)].length; assert.ok(b.vertexShader.length > 500 && wyjsc < 40, `${s.name}: ${wyjsc}`);
    if (s === p.sladR) { assert.match(b.vertexShader, /pojazdyKlatki/); assert.match(b.fragmentShader, /@interpolate\(\s*flat[^)]*\)\s*vRc3/, 'spakowane punkty bez interpolacji'); const v = (b.fragmentShader.match(/@location\(\s*\d+\s*\)/g) || []).length; assert.ok(v <= 12, `${v} wartości między etapami; w mieście dochodzą cień i mgła, limit karty to 16`); }
  }
  for (const f of ['cienRobotow.js', 'roboty.js']) { const k = readFileSync('dema/pojazdy-miasta/' + f, 'utf8').replace(/\/\/.*$/gm, ''); assert.ok(!/positionWorld|normalWorld|\bwindow\b|\bdocument\b|Math\.random/.test(k), f); }
});
