// Piesi miasta w obrazie (`dema/budowa-miasta/piesi3D.js`, `piesiDane.js`): stopa stoi w miejscu, wygląd z ziarna, poziomy szczegółu, wysokość
// chodnika i mostu, skręt po łuku, klik i kod karty bez karty.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { float } from 'three/tsl';
import { BARWY_PIESZYCH, KLATKI, PALETA, klatkaKroku, pozaOsoby, przygotujPostacie, wierzcholek, wygladOsoby } from '../dema/budowa-miasta/piesiDane.js';
import { PROGI_PIESZYCH, utworzPieszych3D } from '../dema/budowa-miasta/piesi3D.js';
import { CZYNNOSC, GDZIE_JEST, nowyStan, utworzBufor, wpisz, zajmij, zwolnij } from '../src/game/cityBuilder/agenciBufor.js';
import { GRUPA, ILE_LUDZI, KLASA, MODEL_LUDZI, MODEL_ROBOTA } from '../src/game/cityBuilder/agenciLiczby.js';

const b = readFileSync('assets/ludzie/postacie.bin'), P = przygotujPostacie(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const kamera = (d, x = 0, y = 0) => { const k = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 9000); k.up.set(0, 0, 1); k.position.set(x, y - d * 0.8, d * 0.6); k.lookAt(x, y, 0); k.updateMatrixWorld(); return k; };
const osoba = (B, { model = MODEL_LUDZI + 3, grupa = GRUPA.ludzie, ziarno = 12345, cel = 0, klasa = KLASA.pieszy } = {}) => zajmij(B, { klasa, grupa, cel, model, ziarno, numer: 7 });
const blisko = (a, c, e = 1e-3) => assert.ok(Math.abs(a - c) < e, `${a} zamiast ${c}`);
/** Ile pikseli wzrostu ma osoba z odległości `d` w kadrze 1080. */
const odleglosc = (px) => 1.78 * 1080 * 0.5 / Math.tan(20 * Math.PI / 180) / px;

test('pakiet: 16 postaci w dwóch poziomach i figurki, numery w granicach, wzrost ludzki', () => {
  assert.equal(P.postaci, ILE_LUDZI); assert.equal(P.narozniki.length, 3); assert.ok(P.narozniki[0] > P.narozniki[1] && P.narozniki[1] > P.narozniki[2]); assert.equal(BARWY_PIESZYCH.length, PALETA.razem);
  const D = P.dane, a = [0, 0, 0];
  for (let w = 0; w < 2 * P.postaci + 2; w++) {
    const [i0, n, v0, m] = D.subarray(w * 4, w * 4 + 4), klatek = w < 2 * P.postaci ? KLATKI.razem : w === 2 * P.postaci ? 2 : 1; assert.ok(n % 3 === 0 && i0 + n <= D.length && v0 + m * klatek * 2 <= D.length, `wpis ${w}`);
    for (let i = 0; i < n; i++) assert.ok((D[i0 + i] & 4095) < m && D[i0 + i] >>> 12 < 6, `wpis ${w}: narożnik ${i}`);
    let zmax = 0, zmin = 9; for (let i = 0; i < m; i++) { wierzcholek(P, w, 0, i, a); zmax = Math.max(zmax, a[2]); zmin = Math.min(zmin, a[2]); } assert.ok(zmax > 1.2 && zmax < 2 && Math.abs(zmin) < 0.05, `wpis ${w}: od ${zmin} do ${zmax} m`);
  }
});

test('krok: noga podporowa stoi w miejscu, a cykl ma ludzką długość', () => {
  const a = [0, 0, 0], q = [0, 0, 0];
  assert.equal(P.tempo[0], 0); assert.equal(P.tempo[12], 1); for (let k = 0; k < 12; k++) assert.ok(P.tempo[k + 1] > P.tempo[k]);
  for (const f of [0, 0.1, 0.37, 0.5, 0.999]) { const k = klatkaKroku(P.tempo, f); assert.ok(k >= 0 && k < 12); blisko(P.tempo[Math.floor(k)] + (k % 1) * (P.tempo[Math.floor(k) + 1] - P.tempo[Math.floor(k)]), f, 1e-9); }
  for (let c = 0; c < P.postaci; c++) {
    assert.ok(P.cykle[c] > 1.1 && P.cykle[c] < 1.8, `postać ${c}: cykl ${P.cykle[c]}`);
    if (c === 9) continue;                                                      // tej postaci nikt nie dostaje (włosy na twarzy)
    let dobrych = 0; const n = P.dane[c * 4 + 3];
    for (let k = 0; k < 12; k++) {
      // o tyle przesuwa się ciało między klatkami; wierzchołek na ziemi ma się w tym czasie cofnąć względem ciała o tyle samo
      const cialo = (P.tempo[k + 1] - P.tempo[k]) * P.cykle[c]; let slizg = 9;
      for (let i = 0; i < n; i++) { wierzcholek(P, c, KLATKI.idzie + k, i, a); if (a[2] > 0.012) continue; wierzcholek(P, c, KLATKI.idzie + (k + 1) % 12, i, q); if (q[2] < 0.012) slizg = Math.min(slizg, Math.abs(cialo + q[0] - a[0])); }
      if (slizg < 0.02) dobrych++;
    }
    assert.ok(dobrych >= 10, `postać ${c}: stopa stoi tylko w ${dobrych} z 12 odcinków kroku`);
  }
});

test('wygląd: zawsze ten sam dla ziarna, dzieci nie chodzą do pracy, grupy mają swoje postacie', () => {
  const w = {}, stroje = new Set(), kto = new Set();
  for (let z = 1; z < 3000; z++) {
    const model = MODEL_LUDZI + (z * 7) % ILE_LUDZI, a = JSON.stringify(wygladOsoby(model, GRUPA.ludzie, 0, z * 7919, w)); assert.equal(JSON.stringify(wygladOsoby(model, GRUPA.ludzie, 0, z * 7919, w)), a);
    assert.ok(![6, 9, 12, 15].includes(w.postac), 'do pracy idzie dorosły'); assert.ok(w.barwy % 32 < PALETA.strojow && w.barwy < 2048 && w.wzrost > 0.95 && w.wzrost < 1.05); stroje.add(w.barwy % 32);
    kto.add(wygladOsoby(model, GRUPA.ludzie, 5, z * 7919, w).postac); assert.notEqual(w.postac, 9);
    assert.ok([0, 3, 7].includes(wygladOsoby(model, GRUPA.patrycjusze, 7, z, w).postac)); assert.ok([13, 14].includes(wygladOsoby(model, GRUPA.sluzby, 4, z, w).postac));
  }
  assert.ok(stroje.size >= 10 && kto.size >= 9 && kto.has(6) && kto.has(12), 'po pracy widać różnych ludzi, także dzieci');
});

test('klatka: miejsce między stanami, chodnik nad gruntem, most z bufora, ukryci i auta pominięci', () => {
  const B = utworzBufor(8), m = utworzPieszych3D({ postacie: P, wysokosc: (x) => 0.1 * x, pojemnosc: 16 }), i = osoba(B);
  wpisz(B, i, GDZIE_JEST.chodnik, 10, 5, NaN, 0, 0, CZYNNOSC.idzie, 0); nowyStan(B, 0.1); wpisz(B, i, GDZIE_JEST.chodnik, 10.4, 5, NaN, 0, 0.4, CZYNNOSC.idzie, 0);
  let s = m.klatka(B, { a: 0.5, kamera: kamera(20, 10, 5) }); assert.equal(s.piesi, 1); assert.equal(s.rysowane, 1);
  const p = m.pozaAgenta(i); blisko(p[0], 10.2); blisko(p[1], 5); blisko(p[2], 0.1 * p[0] + 0.15);
  const h = m.rekord(0); assert.equal(h[5], wygladOsoby(MODEL_LUDZI + 3, 0, 0, 12345, {}).postac); assert.ok(h[4] >= KLATKI.idzie && h[4] < KLATKI.idzie + 12); assert.ok(m.cienie.visible);
  nowyStan(B, 0.2); wpisz(B, i, GDZIE_JEST.chodnik, 11, 5, 7, 0, 1, CZYNNOSC.idzie, 0); nowyStan(B, 0.3); wpisz(B, i, GDZIE_JEST.chodnik, 11.4, 5, 7.2, 0, 1.4, CZYNNOSC.idzie, 0);
  m.klatka(B, { a: 1, kamera: kamera(20, 11, 5) }); blisko(m.pozaAgenta(i)[2], 7.35);
  const auto = osoba(B, { klasa: KLASA.pojazd, model: 1 }), robot = osoba(B, { klasa: KLASA.robot, model: MODEL_ROBOTA }); for (const q of [auto, robot]) wpisz(B, q, GDZIE_JEST.ulica, 11, 6, NaN, 0, 0, 0, 0);
  s = m.klatka(B, { kamera: kamera(20, 11, 5) }); assert.equal(s.rysowane, 1); assert.equal(m.pozaAgenta(auto), null); assert.equal(m.pozaAgenta(robot), null);
  B.ukryty[i] = 1; assert.equal(m.klatka(B, { kamera: kamera(20, 11, 5) }).rysowane, 0); assert.equal(m.siatki.some((q) => q.visible) || m.cienie.visible, false);
  assert.equal(m.klatka(utworzBufor(4), { kamera: kamera(20) }).piesi, 0);
});

test('zakręt i nowy człowiek: obraca się płynnie, bez dziedziczenia po poprzedniku', () => {
  const B = utworzBufor(4), m = utworzPieszych3D({ postacie: P, pojemnosc: 8 }); let i = osoba(B, { ziarno: 99 }), t = 0, d = 0, naj = 0, byl = 0;
  const krok = (x, y, k) => { nowyStan(B, t += 0.1); wpisz(B, i, GDZIE_JEST.chodnik, x, y, NaN, k, d, CZYNNOSC.idzie, 0); for (const a of [0.25, 0.5, 0.75, 1]) { m.klatka(B, { a, kamera: kamera(40, 8, 4) }); const k1 = m.rekord(0)[3]; naj = Math.max(naj, Math.abs(k1 - byl)); byl = k1; } };
  for (let s = 0; s < 90; s++) { d = s * 0.14; krok(Math.min(d, 6), Math.max(0, d - 6), d < 6 ? 0 : Math.PI / 2); }
  assert.ok(naj > 0.02 && naj < 0.25, `największy obrót na ćwierć kroku: ${naj} rad`); blisko(byl, Math.PI / 2, 1e-3);
  zwolnij(B, i); i = osoba(B, { ziarno: 5, model: MODEL_LUDZI + 8 }); wpisz(B, i, GDZIE_JEST.chodnik, 20, 4, NaN, 3, 0, CZYNNOSC.stoi, 0); m.klatka(B, { a: 0, kamera: kamera(40, 8, 4) });
  blisko(m.pozaAgenta(i)[0], 20); blisko(m.rekord(0)[3], 3, 1e-5); assert.ok(m.rekord(0)[5] % 1 > 0.99, 'od razu stoi spokojnie');
});

test('poziomy: pełna, uproszczona i figurka z histerezą, poza kadrem nikogo, pełna pula nie psuje obrazu', () => {
  const B = utworzBufor(4), m = utworzPieszych3D({ postacie: P, pojemnosc: 8 }), i = osoba(B); wpisz(B, i, GDZIE_JEST.chodnik, 0, 0, NaN, 0, 0, CZYNNOSC.idzie, 0);
  const poz = (d) => m.klatka(B, { kamera: kamera(d) }).poziomy.indexOf(1);
  assert.equal(poz(odleglosc(PROGI_PIESZYCH[0]) * 0.9), 0); assert.equal(poz(odleglosc(PROGI_PIESZYCH[0]) * 1.08), 0, 'histereza'); assert.equal(poz(odleglosc(PROGI_PIESZYCH[0]) * 1.3), 1); assert.equal(poz(odleglosc(PROGI_PIESZYCH[1]) * 1.3), 2);
  assert.equal(m.rekord(0)[5], 2 * P.postaci); assert.ok(m.rekord(0)[4] >= 0 && m.rekord(0)[4] <= 1); assert.equal(poz(odleglosc(PROGI_PIESZYCH[2]) * 1.2), -1); assert.equal(m.klatka(B, { kamera: kamera(30, 500, 0) }).rysowane, 0);
  const C = utworzBufor(2048); for (let k = 0; k < 1500; k++) { const q = osoba(C, { ziarno: k * 7919, model: MODEL_LUDZI + k % 16 }); wpisz(C, q, GDZIE_JEST.chodnik, (k % 50) * 6 - 150, Math.floor(k / 50) * 6 - 90, NaN, k, k * 0.31, k % 5 ? CZYNNOSC.idzie : CZYNNOSC.stoi, 0); }
  const s = m.klatka(C, { kamera: kamera(300) }); assert.equal(s.piesi, 1500); assert.equal(s.rysowane, 8); assert.ok(s.nadmiar > 500);
  const duzo = utworzPieszych3D({ postacie: P }), nisko = kamera(1); nisko.position.set(0, -100, 14); nisko.lookAt(0, 0, 0); nisko.updateMatrixWorld();
  const r = duzo.klatka(C, { kamera: nisko }); assert.equal(r.nadmiar, 0); assert.ok(r.rysowane > 300 && r.poziomy.every((q) => q > 0) && r.rysunki === 4);
  let baza = 0; for (const q of duzo.siatki) { assert.equal(q.userData.baza, baza); for (let j = 0; j < q.geometry.instanceCount; j++) { const w = duzo.rekord(baza + j)[5]; assert.equal(w < 16 ? 0 : w < 32 ? 1 : 2, duzo.siatki.indexOf(q)); } baza += q.geometry.instanceCount; } assert.equal(baza, r.rysowane);
});

test('poza: siedzący i stojący mają stałą klatkę, figurka rozstawia nogi w rytm kroku', () => {
  const o = [0, 0]; pozaOsoby(P, 0, 4, CZYNNOSC.siedzi, 3, 1, 0.99, o); assert.deepEqual(o, [4, 18]); pozaOsoby(P, 1, 4, CZYNNOSC.pracuje, 3, 1, 0, o); assert.deepEqual(o, [20, 0]); pozaOsoby(P, 1, 4, CZYNNOSC.stoi, 3, 1, 0, o); assert.ok(o[0] > 20.99 && o[0] < 21 && o[1] >= KLATKI.idzie); pozaOsoby(P, 2, 4, CZYNNOSC.stoi, 0.25 * P.cykle[4], 1, 0, o); assert.deepEqual(o, [32, 0]); pozaOsoby(P, 2, 4, CZYNNOSC.siedzi, 3, 1, 0, o); assert.deepEqual(o, [33, 0]);
  const c = P.cykle[4]; for (const [f, r] of [[0, 0], [0.25, 1], [0.5, 0], [0.75, 1], [0.125, 0.5]]) { pozaOsoby(P, 2, 4, CZYNNOSC.niesie, f * c, 1, 0, o); blisko(o[1], r, 1e-6); }
});

test('spokojne stanie: ręce przy ciele, stopy na ziemi i razem, wzrost jak w marszu', () => {
  const a = [0, 0, 0], miara = (w, k) => { const n = P.dane[w * 4 + 3], m = { dol: 9, gora: 0, rece: 0, stopy: 0 }; for (let i = 0; i < n; i++) { wierzcholek(P, w, k, i, a); m.dol = Math.min(m.dol, a[2]); m.gora = Math.max(m.gora, a[2]); if (a[2] > 0.6) m.rece = Math.max(m.rece, Math.hypot(a[0], a[1])); if (a[2] < 0.08) m.stopy = Math.max(m.stopy, Math.abs(a[0])); } return m; };
  for (let w = 0; w < 2 * P.postaci; w++) {
    const s = miara(w, KLATKI.spokoj), chod = miara(w, KLATKI.idzie + 3), gest = Math.max(...[0, 1, 2, 3].map((g) => miara(w, KLATKI.stoi + g).rece));
    assert.ok(Math.abs(s.dol) < 0.006, `wpis ${w}: stopy ${s.dol} m nad ziemią`); assert.ok(Math.abs(s.gora - chod.gora) < 0.06, `wpis ${w}: wzrost`); assert.ok(s.rece < 0.47 && s.rece < gest - 0.08, `wpis ${w}: ręka ${s.rece} m od osi, w geście ${gest}`); assert.ok(s.stopy < 0.3, `wpis ${w}: rozkrok ${s.stopy}`);
  }
});

test('zatrzymanie: krok przechodzi w stanie w ułamku sekundy, bez skoku', () => {
  const B = utworzBufor(4), m = utworzPieszych3D({ postacie: P, pojemnosc: 8 }), i = osoba(B), k = kamera(20), klatki = []; let t = 0;
  for (let q = 0; q < 60; q++) { t += 1 / 60; const stoi = q >= 20; if (q % 6 === 0) { nowyStan(B, t); wpisz(B, i, GDZIE_JEST.chodnik, Math.min(q, 20) * 0.02, 0, NaN, 0, 5 + Math.min(q, 20) * 0.02, stoi ? CZYNNOSC.stoi : CZYNNOSC.idzie, 0); } m.klatka(B, { a: 1, czas: t, kamera: k }); klatki.push(m.rekord(0)[5] % 1); }
  assert.equal(klatki[10], 0); assert.ok(klatki[59] > 0.99); let naj = 0; for (let q = 1; q < 60; q++) naj = Math.max(naj, klatki[q] - klatki[q - 1]); assert.ok(naj < 0.12 && naj > 0.02, `skok ${naj}`);
});

test('czekający na pasy obraca się w miejscu do nowego kursu, krótszą stroną i bez przeskoku', () => {
  for (const [z, na] of [[0, Math.PI / 2], [3, -3]]) {
    const B = utworzBufor(4), m = utworzPieszych3D({ postacie: P, pojemnosc: 8 }), i = osoba(B), k = kamera(20), L = []; let t = 0; const w = (kurs, czynnosc) => { nowyStan(B, t); wpisz(B, i, GDZIE_JEST.chodnik, 0, 0, NaN, kurs, 5, czynnosc, 0); };
    w(z, CZYNNOSC.stoi); w(z, CZYNNOSC.stoi); for (let q = 0; q < 120; q++) { if (q % 6 === 0) w(q < 30 ? z : na, CZYNNOSC.stoi); t += 1 / 60; m.klatka(B, { a: (q % 6 + 1) / 6, czas: t, kamera: k }); L.push(m.rekord(0)[3]); }
    const zostalo = (v) => Math.abs(Math.atan2(Math.sin(na - v), Math.cos(na - v))), caly = zostalo(z); blisko(L[29], z, 1e-4); assert.ok(zostalo(L[60]) > caly * 0.05 && zostalo(L[60]) < caly * 0.45, `po pół sekundy zostało ${zostalo(L[60])}`); assert.ok(zostalo(L[119]) < 0.06, `na koniec ${L[119]}`);
    let naj = 0; for (let q = 1; q < L.length; q++) naj = Math.max(naj, Math.abs(L[q] - L[q - 1])); assert.ok(naj < 0.09, `największy obrót na klatkę ${naj}`);
  }
});

test('klik: w sylwetkę od stóp do głowy, najbliższa osoba, nikt z daleka', () => {
  const B = utworzBufor(4), m = utworzPieszych3D({ postacie: P, pojemnosc: 8 }), i = osoba(B), j = osoba(B, { ziarno: 77 }); wpisz(B, i, GDZIE_JEST.chodnik, 0, 0, NaN, 0, 0, CZYNNOSC.stoi, 0); wpisz(B, j, GDZIE_JEST.chodnik, 2, 0, NaN, 0, 0, CZYNNOSC.stoi, 0); m.klatka(B, { kamera: kamera(20) });
  const naEkran = (x, y, z) => [x * 40, 500 - z * 40]; assert.equal(m.agentPrzy(B, naEkran, 3, 500 - 1.6 * 40, 5), i, 'głowa'); assert.equal(m.agentPrzy(B, naEkran, 78, 500 - 0.3 * 40, 5), j, 'nogi'); assert.equal(m.agentPrzy(B, naEkran, 40, 460, 5), -1); assert.equal(m.agentPrzy(B, () => null, 0, 0), -1);
});

test('WGSL: postać i cień budują się bez karty, w limitach buforów, bez położenia świata', () => {
  const kanwa = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }, p = utworzPieszych3D({ postacie: P, pojemnosc: 16 }), sc = new THREE.Scene(), slo = new THREE.DirectionalLight(); sc.add(slo, p.grupa); assert.equal(new Set(p.siatki.map((s) => s.material)).size, 1);
  const zeSwiatlem = utworzPieszych3D({ postacie: P, pojemnosc: 16, swiatlo: { niebo: float(0.5), dodaj: (b) => b.mul(0.1) } }); sc.add(zeSwiatlem.grupa);
  for (const s of [...p.siatkiRozgrzewki(), zeSwiatlem.siatki[0]]) {
    const r = new THREE.WebGPURenderer({ canvas: kanwa }); r.hasFeature = () => false; r.highPrecision = true; const k = kamera(20), q = r.backend.createNodeBuilder(s, r); q.scene = sc; q.camera = k; q.material = s.material; q.lightsNode = r.lighting.getNode(sc, k); q.lightsNode.setLights([slo]); q.build();
    assert.match(q.vertexShader, /pieszyOsoby/, s.name); assert.ok((q.vertexShader.match(/var<storage/g) || []).length <= 2, s.name); assert.ok([...(q.vertexShader + q.fragmentShader).matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)].every((x) => +x[1] < +x[2]), `${s.name}: odwrócone krawędzie smoothstep`);
  }
  const kod = readFileSync('dema/budowa-miasta/piesi3D.js', 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''); assert.ok(!/positionWorld|normalWorld|\bwindow\b|\bdocument\b|Math\.random/.test(kod));
});
