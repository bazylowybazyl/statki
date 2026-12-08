// Ruch okrętów flot na mapie strefy (src/render/zoneFleetMotion.js; słowa użytkownika 2026-12-01: „latają jako zbita
// kupa — da się zrobić, żeby były trochę bardziej »fizyczne«?”): obraz, nie rozgrywka — flota zostaje punktem.
// Sprawdza: szyk wg rodzaju floty mieści się w zasięgu ataku, okręty na miejscach przy wejściu / skoku / przerwie,
// determinizm i ten sam wynik przy pomijaniu stron (worker), bezwładność wg klasy (ciężkie zostają z tyłu), zakręt bez
// rozpadu, odpychanie, dryf na postoju, brak alokacji, `?szyk=stary` w obrazie = dawny graf, pierścień próbek.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import {
  FleetMotion, formationLayout, formationMarkRadius, createFormationRadiusCache, zoneFormationFromSearch, hullClassOf,
  MAP_HULL_LEN, MOTION, MOTION_LY_PER_U, SHIP_MOTION, FLEET_MOTION
} from '../src/render/zoneFleetMotion.js';
import { zoneShipScale } from '../src/render/zoneScreen.js';
import { generateSector, createFleets, fleetComposition, FLEET_KINDS, hashU32 } from '../src/game/sector/index.js';
import { ZoneFleets, MAP_HULLS, fleetHullKeys, TRAIL } from '../src/3d/sector/zoneFleets.js';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';

const rowsOf = (list) => list.map((f) => {
  const keys = fleetHullKeys(f);
  const K = FLEET_KINDS[f.kind];
  return { kind: f.kind, keys, seeds: keys.map((_, i) => hashU32('szyk ruch', f.id, i)), speed: K.speed, accel: K.accel, turn: K.turn };
});

/** Jedna flota pod kontrolą testu: wiersz `r` w tablicach widoku, reszta zimna. */
function rig(list, r) {
  const n = list.length;
  const M = new FleetMotion(rowsOf(list));
  const io = { X: new Float64Array(n), Y: new Float64Array(n), HD: new Float64Array(n), SP: new Float64Array(n), act: new Uint8Array(n), alive: new Int32Array(n) };
  io.act[r] = 1;
  for (let i = 0; i < n; i++) io.alive[i] = M.rowStart[i + 1] - M.rowStart[i];
  return { M, io, n };
}

/** Lot floty: `plan(t)` → { v [ly/s], w [rad/s] }; klatki co `dt`, strona co `every` klatek (worker pomija strony). */
function fly(M, io, n, r, T, plan, { dt = 1 / 240, every = 1, t0 = 1, onFrame = null } = {}) {
  let x = io.X[r];
  let y = io.Y[r];
  let h = io.HD[r];
  let t = t0;
  const frames = Math.round(T / dt);
  for (let f = 1; f <= frames; f++) {
    const p = plan(t);
    h += p.w * dt;
    x += Math.cos(h) * p.v * dt;
    y += Math.sin(h) * p.v * dt;
    t += dt;
    if (f % every && f !== frames) continue;
    io.X[r] = x; io.Y[r] = y; io.HD[r] = h; io.SP[r] = p.v;
    M.update(t, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
    if (onFrame) onFrame(t, h);
  }
  return t;
}

const sector = generateSector({ seed: 1 });
const list = createFleets(sector).fleets;
const firstOf = (kind) => list.findIndex((f) => f.kind === kind);

test('szyk wg rodzaju: kolumna konwoju z eskortą na skrzydłach, klin patrolu, wataha piratów; promień w zasięgu ataku', () => {
  // zasięg ataku / kontaktu 0,35 ly przy zoomie lotu = 66 px logicznych; szyk wyraźnie wewnątrz (≤ ~80%)
  const attackPx = 0.35 * 190;
  for (const seed of [1, 7, 42]) {
    for (const f of createFleets(generateSector({ seed })).fleets) {
      const keys = fleetHullKeys(f);
      const { off, radius } = formationLayout(f.kind, keys, keys.map((_, i) => hashU32('szyk ruch', f.id, i)));
      assert.equal(off.length, keys.length * 2);
      assert.ok(radius * zoneShipScale(190) < attackPx * 0.8, `${f.kind} ${keys.length} okrętów: promień ${radius.toFixed(1)} u`);
      // miejsca nie nachodzą na siebie (odstęp ≥ odległość odpychania)
      for (let a = 0; a < keys.length; a++) {
        for (let b = a + 1; b < keys.length; b++) {
          const d = Math.hypot(off[2 * a] - off[2 * b], off[2 * a + 1] - off[2 * b + 1]);
          assert.ok(d >= (MAP_HULL_LEN[keys[a]] + MAP_HULL_LEN[keys[b]]) * 0.5 * MOTION.sepK * 0.99, `${f.kind}: ${a}–${b} ${d.toFixed(1)}`);
        }
      }
    }
  }
  // konwój: eskorta (fregaty) dalej w bok niż frachtowce
  const tr = list.find((f) => f.kind === 'trade' && fleetComposition(f).includes('fregata'));
  const keys = fleetHullKeys(tr);
  const { off } = formationLayout('trade', keys, null);
  let escY = 0;
  let frY = 0;
  keys.forEach((k, i) => {
    const y = Math.abs(off[2 * i + 1]);
    if (hullClassOf(k) === 'fregata') escY = Math.max(escY, y); else if (!['niszczyciel', 'fregata'].includes(hullClassOf(k))) frY = Math.max(frY, y);
  });
  assert.ok(escY > frY + 4, `eskorta na skrzydłach (${escY.toFixed(1)} vs ${frY.toFixed(1)})`);
  // patrol: prowadzący (okręt flagowy) z przodu
  const pk = fleetHullKeys(list[firstOf('patrol')]);
  const po = formationLayout('patrol', pk, null).off;
  for (let i = 1; i < pk.length; i++) assert.ok(po[0] >= po[2 * i] - 1e-9, 'klin: prowadzący na czele');
  // kółko nakładki obejmuje szyk z zapasem; pamięć promieni bez przeliczania przy tym samym składzie
  let calls = 0;
  const cache = createFormationRadiusCache((f) => { calls++; return fleetComposition(f); });
  const f0 = list[0];
  const r0 = cache.get(f0);
  assert.equal(cache.get(f0), r0);
  assert.equal(calls, 1);
  assert.ok(r0 >= formationLayout(f0.kind, fleetHullKeys(f0), null).radius);
  assert.equal(formationMarkRadius(10), 10 * 1.12 + 4);
});

test('tabele stałych: każda klasa sylwetki ma bezwładność, każdy rodzaj floty szyk; długości z jednej tabeli', () => {
  for (const k of Object.keys(MAP_HULLS)) {
    assert.ok(SHIP_MOTION[hullClassOf(k)], `klasa ${k}`);
    assert.equal(MAP_HULLS[k].len, MAP_HULL_LEN[k]);
  }
  for (const k of Object.keys(FLEET_KINDS)) assert.ok(FLEET_MOTION[k], `rodzaj ${k}`);
  assert.ok(Math.abs(MOTION_LY_PER_U - zoneShipScale(190) / 190) < 1e-12);
  assert.equal(zoneFormationFromSearch('?szyk=stary'), 'stary');
  assert.equal(zoneFormationFromSearch('?a=1&szyk=stary&b'), 'stary');
  assert.equal(zoneFormationFromSearch(''), 'nowy');
  assert.equal(zoneFormationFromSearch('?szyk=nowy'), 'nowy');
});

test('okręty na miejscach: pierwsza klatka, skok punktu floty, przerwa zegara, wiersz wchodzący w kadr', () => {
  const r = firstOf('patrol');
  const { M, io, n } = rig(list, r);
  const atSlots = (H) => {
    const c = Math.cos(H);
    const s = Math.sin(H);
    let worst = 0;
    for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) {
      const sx = M.fx[i] * c - M.fy[i] * s;
      const sy = M.fx[i] * s + M.fy[i] * c;
      worst = Math.max(worst, Math.hypot(M.ox[i] - sx, M.oy[i] - sy));
    }
    return worst;
  };
  io.X[r] = 3; io.Y[r] = 4; io.HD[r] = 0.7; io.SP[r] = FLEET_KINDS.patrol.speed;
  M.update(10, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.snapped[r], 1);
  // na miejscach z dokładnością do krążenia w locie (wanderMove) i rozluźnienia postoju
  assert.ok(atSlots(0.7) < MOTION.wanderMove * 1.5 + 0.01, `start ${atSlots(0.7)}`);
  let t = fly(M, io, n, r, 2, () => ({ v: FLEET_KINDS.patrol.speed, w: 0.4 }), { t0: 10 });
  assert.equal(M.snapped[r], 0);
  // skok punktu floty (przewinięcie, teleport) — od razu na miejscach, bez lotu przez mapę
  io.X[r] += 2;
  t += 1 / 240;
  M.update(t, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.snapped[r], 1);
  assert.ok(atSlots(io.HD[r]) < MOTION.wanderMove * 1.5 + 0.01);
  // przerwa zegara (mapa zamknięta, przejście) i cofnięcie czasu
  t = fly(M, io, n, r, 1, () => ({ v: 0.1, w: 0.3 }), { t0: t });
  M.update(t + 0.5, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.snapped[r], 1);
  M.update(t - 3, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.snapped[r], 1);
  // wiersz zimny (poza kadrem) → przy wejściu na miejscach
  io.act[r] = 0;
  M.update(t - 3 + 1 / 240, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.cold[r], 1);
  io.act[r] = 1;
  M.update(t - 3 + 2 / 240, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.equal(M.snapped[r], 1);
});

test('ruszanie z postoju: ciężkie zostają z tyłu bardziej niż fregaty; przy hamowaniu wychodzą do przodu', () => {
  const r = firstOf('patrol');
  const { M, io, n } = rig(list, r);
  const V = FLEET_KINDS.patrol.speed;
  // postój, potem przyspieszenie floty (0,05 ly/s²)
  let v = 0;
  let t = fly(M, io, n, r, 3, () => ({ v: 0, w: 0 }));
  const lag = { heavy: [], light: [] };
  t = fly(M, io, n, r, 2.5, () => { v = Math.min(V, v + FLEET_KINDS.patrol.accel / 240); return { v, w: 0 }; }, {
    t0: t,
    onFrame: () => {}
  });
  for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) {
    const cls = hullClassOf(rowsOf(list)[r].keys[i - M.rowStart[r]]);
    // uchyb wzdłuż kursu (kurs 0 → oś x): miejsce − położenie
    const lx = M.fx[i] * (1 + FLEET_MOTION.patrol.idleLoose * M.idle[r]) - M.ox[i];
    (cls === 'pancernik' || cls === 'lotniskowiec' ? lag.heavy : cls === 'fregata' ? lag.light : []).push(lx);
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(lag.heavy.length && lag.light.length);
  assert.ok(mean(lag.heavy) > mean(lag.light) + 1.5, `ciężkie ${mean(lag.heavy).toFixed(2)} u, fregaty ${mean(lag.light).toFixed(2)} u`);
  assert.ok(mean(lag.light) > 0, 'fregaty też trochę z tyłu');
  // pełna prędkość, potem ostre hamowanie: ciężkie hamują gorzej — wychodzą przed swoje miejsca bardziej niż fregaty
  t = fly(M, io, n, r, 6, () => ({ v: V, w: 0 }), { t0: t });
  v = V;
  t = fly(M, io, n, r, 1.5, () => { v = Math.max(0, v - 0.12 / 240); return { v, w: 0 }; }, { t0: t });
  const over = { heavy: [], light: [] };
  for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) {
    const cls = hullClassOf(rowsOf(list)[r].keys[i - M.rowStart[r]]);
    const lx = M.ox[i] - M.fx[i] * (1 + FLEET_MOTION.patrol.idleLoose * M.idle[r]);
    (cls === 'pancernik' || cls === 'lotniskowiec' ? over.heavy : cls === 'fregata' ? over.light : []).push(lx);
  }
  assert.ok(mean(over.heavy) > mean(over.light) + 1.5, `hamowanie: ciężkie ${mean(over.heavy).toFixed(2)} u, fregaty ${mean(over.light).toFixed(2)} u`);
});

test('ostry zakręt (największy obrót floty przez 220°) bez rozpadu: szyk się rozciąga i składa, w zasięgu ataku', () => {
  const attackU = (0.35 * 190) / zoneShipScale(190);
  for (const kind of ['patrol', 'trade', 'pirate']) {
    const r = firstOf(kind);
    const { M, io, n } = rig(list, r);
    const K = FLEET_KINDS[kind];
    let worst = 0;
    let rest = 0;
    let t = fly(M, io, n, r, 4, () => ({ v: K.speed, w: 0 }));
    for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) rest = Math.max(rest, Math.hypot(M.ox[i], M.oy[i]));
    t = fly(M, io, n, r, 3.84 / K.turn, () => ({ v: K.speed, w: K.turn }), {
      t0: t,
      onFrame: () => {
        for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) {
          assert.ok(Number.isFinite(M.ox[i]) && Number.isFinite(M.oy[i]) && Number.isFinite(M.hd[i]));
          worst = Math.max(worst, Math.hypot(M.ox[i], M.oy[i]));
        }
      }
    });
    assert.ok(worst > rest + 0.5, `${kind}: szyk się rozciąga w zakręcie (${worst.toFixed(1)} vs ${rest.toFixed(1)})`);
    assert.ok(worst < attackU * 0.85, `${kind}: najdalszy okręt ${worst.toFixed(1)} u < ${(attackU * 0.85).toFixed(1)}`);
    // po zakręcie wraca: 8 s prosto
    fly(M, io, n, r, 8, () => ({ v: K.speed, w: 0 }), { t0: t });
    let back = 0;
    for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) back = Math.max(back, Math.hypot(M.ox[i], M.oy[i]));
    assert.ok(back < rest + 4, `${kind}: składa się z powrotem (${back.toFixed(1)} vs ${rest.toFixed(1)})`);
  }
});

test('odpychanie i postój: okręty nie nachodzą na siebie, flota stojąca dryfuje powoli, kurs z prędkości', () => {
  const r = firstOf('pirate');
  const { M, io, n } = rig(list, r);
  let t = fly(M, io, n, r, 6, () => ({ v: 0, w: 0 }));
  const x0 = Float64Array.from(M.ox);
  const y0 = Float64Array.from(M.oy);
  let minD = Infinity;
  let maxV = 0;
  const keys = rowsOf(list)[r].keys;
  const px = Float64Array.from(M.ox);
  const py = Float64Array.from(M.oy);
  t = fly(M, io, n, r, 12, () => ({ v: 0, w: 0 }), {
    t0: t,
    onFrame: () => {
      for (let a = M.rowStart[r]; a < M.rowStart[r + 1]; a++) {
        maxV = Math.max(maxV, Math.hypot(M.ox[a] - px[a], M.oy[a] - py[a]) * 240);
        px[a] = M.ox[a]; py[a] = M.oy[a];
        for (let b = a + 1; b < M.rowStart[r + 1]; b++) {
          const d = Math.hypot(M.ox[a] - M.ox[b], M.oy[a] - M.oy[b]);
          const dmin = (MAP_HULL_LEN[keys[a - M.rowStart[r]]] + MAP_HULL_LEN[keys[b - M.rowStart[r]]]) * 0.5;
          minD = Math.min(minD, d / dmin);
        }
      }
    }
  });
  let moved = 0;
  for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) moved = Math.max(moved, Math.hypot(M.ox[i] - x0[i], M.oy[i] - y0[i]));
  assert.ok(moved > 1.5, `postój: okręty krążą (${moved.toFixed(2)} u w 12 s)`);
  assert.ok(maxV < 8, `postój spokojny: ${maxV.toFixed(2)} u/s`);
  assert.ok(minD > 0.85, `bez nachodzenia: najmniej ${minD.toFixed(2)} × (len_a + len_b) / 2`);
});

test('determinizm i oba tryby renderu: ten sam ciąg widoków = ten sam wynik; worker pomijający strony — ten sam obraz', () => {
  const r = firstOf('patrol');
  const plan = (t) => ({ v: t < 4 ? 0.04 * t : FLEET_KINDS.patrol.speed, w: t > 5 && t < 9 ? 0.45 : 0 });
  const run = (every) => {
    const { M, io, n } = rig(list, r);
    fly(M, io, n, r, 12, plan, { every });
    return M;
  };
  const a = run(1);
  const b = run(1);
  assert.deepEqual(Array.from(a.ox), Array.from(b.ox));
  assert.deepEqual(Array.from(a.hd), Array.from(b.hd));
  // strona co 3 klatki ekranu (worker pomija strony) — krok stały z akumulatora: różnica rzędu ułamka u
  for (const every of [2, 3, 5]) {
    const c = run(every);
    let d = 0;
    for (let i = a.rowStart[r]; i < a.rowStart[r + 1]; i++) d = Math.max(d, Math.hypot(a.ox[i] - c.ox[i], a.oy[i] - c.oy[i]));
    assert.ok(d < 0.6, `strona co ${every}: ${d.toFixed(3)} u`);
  }
});

test('klatka bez alokacji (cały sektor w kadrze)', async () => {
  const n = list.length;
  const M = new FleetMotion(rowsOf(list));
  const X = new Float64Array(n); const Y = new Float64Array(n); const HD = new Float64Array(n); const SP = new Float64Array(n);
  const act = new Uint8Array(n).fill(1);
  const alive = new Int32Array(n);
  for (let i = 0; i < n; i++) { X[i] = list[i].x; Y[i] = list[i].y; HD[i] = i; SP[i] = 0.12; alive[i] = 99; }
  const T = new Float64Array([5]);
  const frame = () => {
    T[0] += 1 / 240;
    for (let i = 0; i < n; i++) { HD[i] += 0.3 / 240; X[i] += Math.cos(HD[i]) * 0.12 / 240; Y[i] += Math.sin(HD[i]) * 0.12 / 240; }
    M.update(T[0], X, Y, HD, SP, act, alive, n);
  };
  for (let i = 0; i < 600; i++) frame();
  // próg: stała na klatkę (argument double `t` wywołania z testu = jedna liczba w pudełku), nie na okręt ani wiersz —
  // przed przekazywaniem parametrów kroku przez `_p` było ~1,4 KB na klatkę
  const best = await untilSteady(() => allocatedBytes(frame, 400), (b) => b < 400 * 48, { warm: () => { for (let i = 0; i < 200; i++) frame(); } });
  assert.ok(best < 400 * 48, `alokacje ${best} B na 400 klatek`);
});

test('obraz: `?szyk=stary` — dawny graf bez bufora okrętów; nowy — bufor (1 + próbki) × okręty, pierścień jak w shaderze', () => {
  const sec = generateSector({ seed: 7 });
  const fl = createFleets(sec);
  const U = { pxPerLy: uniform(190), time: uniform(0) };
  const old = new ZoneFleets(new THREE.Scene(), sec, fl, U, { szyk: 'stary' });
  const neu = new ZoneFleets(new THREE.Scene(), sec, fl, U);
  assert.equal(old.szyk, 'stary');
  assert.equal(neu.szyk, 'nowy');
  assert.equal(old.motion, undefined);
  assert.equal(old.meshes.length, 3);
  assert.deepEqual(neu.meshes.map((m) => m.material.name), old.meshes.map((m) => m.material.name));
  // te same rysunki (instancje), bufor okrętów: (1 + samples) × okręty
  assert.deepEqual(neu.meshes.map((m) => m.geometry.instanceCount), old.meshes.map((m) => m.geometry.instanceCount));
  assert.equal(neu.shipHist.length, (TRAIL.samples + 1) * neu.ships.length * 4);
  assert.equal(neu.motion.count + 1, neu.ships.length);
  // pierścień: próbka j (1 = najnowsza) wskazuje przedział zapisany j − 1 próbek temu (wzór `_shipSample`)
  const K = TRAIL.samples;
  const slotOf = (head, idx) => (((head - idx + 1 + K) % K) + 1) * Math.min(idx, 1);
  const written = [];
  let head = 0;
  for (let s = 0; s < 3 * K; s++) {
    head = (head + 1) % K;
    written.unshift(1 + head);
    for (let j = 1; j <= Math.min(K, written.length); j++) assert.equal(slotOf(head, j), written[j - 1]);
    assert.equal(slotOf(head, 0), 0);
  }
  // kółko floty obejmuje luźniejszy szyk (promień z modelu ruchu)
  for (let r = 0; r < fl.fleets.length; r++) assert.ok(neu.rowRadius[r] >= neu.motion.radius[r]);
});

test('czas strefy stoi (rozmowa z flotą, pauza): okręty stoją w miejscu — nie odpływają ani się nie zbijają', () => {
  const r = firstOf('patrol');
  const { M, io, n } = rig(list, r);
  // flota w ruchu, potem zegar strefy staje (ten sam `t` w kolejnych klatkach), punkt floty też stoi
  const t = fly(M, io, n, r, 5, () => ({ v: FLEET_KINDS.patrol.speed, w: 0.3 }));
  const x0 = Float32Array.from(M.ox);
  const y0 = Float32Array.from(M.oy);
  const h0 = Float32Array.from(M.hd);
  for (let k = 0; k < 600; k++) M.update(t, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  assert.deepEqual(Array.from(M.ox), Array.from(x0));
  assert.deepEqual(Array.from(M.oy), Array.from(y0));
  assert.deepEqual(Array.from(M.hd), Array.from(h0));
  assert.equal(M.snapped[r], 0, 'stojący czas to nie przerwa — bez stawiania na miejscach');
  // zegar rusza dalej po 10 s ściany: krok zwykły, bez skoku
  M.update(t + 1 / 240, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  let d = 0;
  for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) d = Math.max(d, Math.hypot(M.ox[i] - x0[i], M.oy[i] - y0[i]));
  assert.ok(d < 0.5, `po wznowieniu bez skoku (${d.toFixed(3)} u)`);
});

test('spotkanie: dwie floty i Atlas w jednym miejscu — grupy rozsunięte naprzeciw siebie, Atlas wolny, punkty bez zmian', () => {
  const a = firstOf('pirate');
  const b = firstOf('trade');
  const { M, io, n } = rig(list, a);
  io.act[b] = 1;
  // obie floty stoją 0,05 ly od siebie (kontakt ≤ 0,35 ly), Atlas między nimi
  io.X[a] = 10; io.Y[a] = 5; io.X[b] = 10.05; io.Y[b] = 5;
  io.HD[a] = 0; io.HD[b] = Math.PI;
  const ax = 10.025;
  const ay = 5;
  M.setAtlas(ax, ay, 1);
  let t = 50;
  for (let k = 0; k < 240 * 8; k++) {
    t += 1 / 240;
    M.update(t, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n);
  }
  const K = MOTION_LY_PER_U;
  const centroid = (r) => {
    let x = 0; let y = 0; const c = M.rowStart[r + 1] - M.rowStart[r];
    for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) { x += io.X[r] / K + M.ox[i]; y += io.Y[r] / K + M.oy[i]; }
    return [x / c, y / c];
  };
  const [cax, cay] = centroid(a);
  const [cbx, cby] = centroid(b);
  const gap = Math.hypot(cax - cbx, cay - cby);
  assert.ok(gap > (M.radius[a] + M.radius[b]) * 0.8, `grupy naprzeciw siebie: środki ${gap.toFixed(1)} u, promienie ${M.radius[a].toFixed(1)} + ${M.radius[b].toFixed(1)}`);
  // przy Atlasie (punkt gracza) wolne miejsce: żaden okręt nie leży na sylwetce Atlasa
  let near = Infinity;
  for (const r of [a, b]) {
    for (let i = M.rowStart[r]; i < M.rowStart[r + 1]; i++) near = Math.min(near, Math.hypot(io.X[r] / K + M.ox[i] - ax / K, io.Y[r] / K + M.oy[i] - ay / K));
  }
  assert.ok(near > MAP_HULL_LEN.atlas * 0.5, `Atlas wolny (najbliższy okręt ${near.toFixed(1)} u)`);
  // przesunięcie grupy ograniczone (`groupMax`), punkty flot (rozgrywka) nietknięte
  for (const r of [a, b]) assert.ok(Math.hypot(M.gx[r], M.gy[r]) <= M.radius[r] * MOTION.groupMax + 1e-9);
  assert.equal(io.X[a], 10);
  // floty daleko od siebie — bez przesunięcia
  io.X[b] = 14;
  M.setAtlas(0, 0, 0);
  for (let k = 0; k < 240 * 6; k++) { t += 1 / 240; M.update(t, io.X, io.Y, io.HD, io.SP, io.act, io.alive, n); }
  assert.ok(Math.hypot(M.gx[a], M.gy[a]) < 0.5, 'po rozejściu grupa wraca na punkt');
});
