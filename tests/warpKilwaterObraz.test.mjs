// Demo „Warp — kilwater wg obrazów” (dema/warp-kilwater-obraz.html): czyste funkcje dema i budowa WGSL materiałów.
//   node --test tests/warpKilwaterObraz.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {
  ATLAS, FAZY, KADR, KURSY, NAPEDY, PHASE_PERIOD, SOCZEWKA, TRASY, VEIN_CELL, WarpJump, approach, bodyImage, cameraCenter,
  compressAlong, flightZoom, frameAlong, gnoiseCpu, lensFrameFor, streakLength, veinPhaseCpu, visualSpeed, wakeOffsetCpu,
  wakeTan, worldToScreen, wrapPhase, drawSpeed
} from '../dema/warp-kilwater-obraz/uklad.js';
import { WARP_SLOW_FLOOR } from '../src/game/warpDrive.js';

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} ≠ ${b} (±${eps})`);

// ---------------------------------------------------------------------------
// Obraz świata w skoku
// ---------------------------------------------------------------------------
test('obraz ciała: β = 0 to prawdziwy świat, β = 1 przy statku to wierne pomniejszenie κ', () => {
  const o = {};
  for (const s of [-500000, -30000, 0, 800, 42000, 900000]) {
    bodyImage(s, 7000, 30000, 0, SOCZEWKA, o);
    close(o.s, s, 1e-6, 's przy β=0');
    close(o.l, 7000, 1e-9, 'l przy β=0');
    close(o.r, 30000, 1e-6, 'r przy β=0');
  }
  // w strefie wiernej (przed dziobem przod, za rufą tyl — j. obrazu) obraz = κ · świat, tarcza = κ · promień
  for (const s of [-40000, -5000, 0, 5000, 12000]) {
    bodyImage(s, -9000, 48000, 1, SOCZEWKA, o);
    close(o.s, s * SOCZEWKA.k, 1e-6, `s w strefie wiernej (${s})`);
    close(o.l, -9000 * SOCZEWKA.k, 1e-9, 'l');
    close(o.r, 48000 * SOCZEWKA.k, 1e-6, 'r');
  }
});

test('obraz ciała: monotoniczny wzdłuż kursu dla każdego β, bok niezależny od s (tor prosty, bez punktu zbiegu)', () => {
  const o = {};
  for (const beta of [0, 0.1, 0.35, 0.6, 0.85, 1]) {
    let prev = -Infinity;
    for (let s = -2_000_000; s <= 2_000_000; s += 2500) {
      bodyImage(s, 12000, 30000, beta, SOCZEWKA, o, 1.3, 0.8);
      assert.ok(o.s > prev, `β=${beta}: s'(${s}) = ${o.s} ≤ ${prev}`);
      prev = o.s;
      // bok: stała dla β — prosta równoległa do kursu
      close(o.l, 12000 * Math.pow(SOCZEWKA.k, beta), 1e-6, `β=${beta}: l' zależy od s`);
    }
  }
});

test('obraz ciała: „daleko mała, mijasz ogromna, potem znowu mała”; strefa C¹ na granicy', () => {
  const o = {};
  bodyImage(0, 0, 48000, 1, SOCZEWKA, o);
  const rNear = o.r;
  bodyImage(600000, 0, 48000, 1, SOCZEWKA, o);
  assert.ok(o.r < rNear * 0.1, `daleko przed dziobem mała: ${o.r}`);
  assert.ok(o.s < 6000 && o.s > 1200, `daleko przed dziobem w kadrze: ${o.s}`);
  bodyImage(-600000, 0, 48000, 1, SOCZEWKA, o);
  assert.ok(o.r < rNear * 0.1, `daleko za rufą znowu mała: ${o.r}`);
  // C¹: pochodna po obu stronach granicy strefy przed dziobem i za rufą
  for (const behind of [false, true]) {
    for (const phi of [0.7, 1, 2.2]) {
      const s0 = (behind ? SOCZEWKA.tyl : SOCZEWKA.przod) * phi / SOCZEWKA.k;
      const c = {};
      const h = 0.01;
      const d1 = (compressAlong(s0, behind, SOCZEWKA, c, phi).s - compressAlong(s0 - h, behind, SOCZEWKA, c, phi).s) / h;
      const d2 = (compressAlong(s0 + h, behind, SOCZEWKA, c, phi).s - compressAlong(s0, behind, SOCZEWKA, c, phi).s) / h;
      close(d1, d2, 1e-5, `C¹ (${behind ? 'tył' : 'przód'}, φ=${phi})`);
    }
  }
});

test('kadr obrazu świata: dalsze ciała w kadrze przy każdym kursie (16:9 i 5120 × 1440)', () => {
  for (const [W, H] of [[1920, 1080], [5120, 1440]]) {
    for (const k of Object.values(KURSY)) {
      for (const tilt of [40 * Math.PI / 180, 0]) {
        const lf = lensFrameFor(k.angle, tilt, W, H, 1);
        assert.ok(lf.ahead > 1000 && lf.behind > lf.ahead, `${W}×${H} ${k.id}: ${JSON.stringify(lf)}`);
        // Mars trasy „nad planetą” przy przelocie nad olbrzymem: przed dziobem, w kadrze
        const o = {};
        bodyImage(520000, 0, 30000, 1, SOCZEWKA, o, lf.ahead / SOCZEWKA.refAhead, lf.behind / SOCZEWKA.refBehind);
        assert.ok(o.s > ATLAS.bowX && o.s < lf.ahead, `${W}×${H} ${k.id} tilt ${tilt.toFixed(2)}: Mars ${o.s} poza (${ATLAS.bowX}, ${lf.ahead})`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Automat skoku
// ---------------------------------------------------------------------------
function runCycle(o, dt = 1 / 60, maxT = 60) {
  const j = new WarpJump(o);
  const seq = [j.phase];
  const look = {};
  const rec = { events: 0, minFrac: Infinity, peak: 0, lookAt: [], tKick: NaN, tEvent: NaN };
  let t = 0;
  let prevEv = -1;
  while (t < maxT) {
    j.step(dt);
    t += dt;
    if (j.phase !== seq[seq.length - 1]) seq.push(j.phase);
    if (j.phase === 'lot' && !(rec.tKick >= 0)) rec.tKick = t;
    if (j.phase === 'lot' && j.kickAge > 1.5) rec.minFrac = Math.min(rec.minFrac, j.v / j.vc);
    rec.peak = Math.max(rec.peak, j.v);
    if (prevEv < 0 && j.eventAge >= 0) { rec.events++; rec.tEvent = t; rec.lookAt.push({ before: { ...rec.lastLook }, after: j.look({}) }); }
    prevEv = j.eventAge;
    rec.lastLook = j.look(look) && { ...look };
    if (seq.length > 5 && j.phase === 'rejs') break;
  }
  return { j, seq, rec };
}

test('automat: rejs → ładowanie → lot → wyjście → po → rejs, prędkości z napędów gry, jedno zdarzenie wyjścia', () => {
  for (const drive of Object.keys(NAPEDY)) {
    for (const route of Object.keys(TRASY)) {
      const { seq, rec } = runCycle({ route, drive, course: 0 });
      assert.deepEqual(seq, ['rejs', 'ladowanie', 'lot', 'wyjscie', 'po', 'rejs'], `${drive}/${route}`);
      assert.equal(rec.events, 1, `${drive}/${route}: jedno zdarzenie wyjścia`);
      assert.ok(rec.peak <= NAPEDY[drive].speed * 1.0001 && rec.peak > NAPEDY[drive].speed * 0.9, `${drive}/${route}: szczyt ${rec.peak}`);
      close(rec.tKick, FAZY.rejs + FAZY.ladowanie, 0.02, `${drive}/${route}: kop po rejsie i ładowaniu`);
      if (route === 'nad') {
        // przelot nad olbrzymem: zwolnienie gry do podłogi łącznego zwolnienia (warpSpeedFactor)
        assert.ok(rec.minFrac < 0.25 && rec.minFrac >= WARP_SLOW_FLOOR * 0.98, `${drive}: zwolnienie nad planetą ${rec.minFrac}`);
      } else {
        assert.ok(rec.minFrac > 0.95, `${drive}: w próżni bez zwolnienia ${rec.minFrac}`);
      }
    }
  }
});

test('automat: wszystkie akcenty wyjścia w tej samej chwili (fala, błysk, odpięcie klina, strugi, świat)', () => {
  const { rec } = runCycle({ route: 'nad', drive: 'warp_mk2', course: 1 });
  const { before, after } = rec.lookAt[0];
  assert.equal(before.flash, 0, 'błysk przed zdarzeniem');
  assert.equal(before.bowPush, 0, 'łuk przed zdarzeniem');
  assert.ok(after.flash > 0.85, `błysk w zdarzeniu: ${after.flash}`);
  assert.ok(after.bowPush >= 0 && after.bowPush < 0.2, 'łuk rusza w zdarzeniu');
  assert.ok(after.wake <= 1 && before.wake === 1, 'klin pełny do zdarzenia');
  assert.ok(after.streaks <= before.streaks, 'strugi gasną od zdarzenia');
  // po zdarzeniu: klin odpięty, łuk wypchnięty, świat wraca (β maleje) — narastająco w czasie
  const j = new WarpJump({ route: 'nad', drive: 'warp_mk2', course: 1 });
  while (j.eventAge < 0) j.step(1 / 120);
  const l0 = j.look({});
  for (let i = 0; i < 36; i++) j.step(1 / 120);
  const l1 = j.look({});
  assert.ok(l1.bowPush > l0.bowPush && l1.flash < l0.flash && l1.wake < l0.wake && j.detach > 0, 'zdarzenie rozwija się w jednym ruchu');
  assert.ok(j.beta < j.betaAtEvent, 'świat rozprężony po zdarzeniu');
  // klin odpięty ma pełną długość aż do zgaszenia — także po końcu rampy (faza „po”)
  while (j.phase !== 'po') j.step(1 / 120);
  const l2 = j.look({});
  assert.ok(l2.wake > 0 && l2.grow === 1, `po końcu rampy klin dalej gaśnie w całości: wake ${l2.wake}, grow ${l2.grow}`);
});

test('automat: wynik nie zależy od częstotliwości obrazu (60 / 144 / 240 Hz)', () => {
  const states = [60, 144, 240].map((hz) => {
    const j = new WarpJump({ route: 'nad', drive: 'warp_mk1', course: 0.4 });
    const n = Math.round(9 * hz);
    for (let i = 0; i < n; i++) j.step(1 / hz);
    return j;
  });
  for (const j of states.slice(1)) {
    // podkroki ≤ 1/240 s: przy 144 Hz reszta kroku inna niż przy 60 / 240 — różnica ułamka promila, bez skoków
    close(j.s, states[0].s, 2e-3 * states[0].s + 1, 'droga skoku');
    close(j.v, states[0].v, 2e-3 * states[0].v, 'v');
    close(j.flow, states[0].flow, 2e-3 * states[0].flow, 'faza żyłek');
    close(j.streak[1], states[0].streak[1], 2e-3 * states[0].streak[1], 'faza strug');
  }
});

test('automat: fazy wzoru ciągłe (zawinięcie fazy żyłek nie zmienia wzoru — szum okresowy)', () => {
  // przesunięcie fazy o okres = całkowita liczba okresów szumu w każdej skali żyłek
  for (const [uu, q, side] of [[100, 0.2, 1], [4000, -1.3, -1], [12000, 0.7, 1]]) {
    for (const flow of [0, 1234.5, PHASE_PERIOD * 0.5]) {
      close(veinPhaseCpu(uu, q, side, flow, 3), veinPhaseCpu(uu, q, side, flow + PHASE_PERIOD, 3), 1e-6, 'okres fazy żyłek');
    }
  }
  for (const x of [-3.7, 0.2, 17.25, 255.9]) close(gnoiseCpu(x, 4.4), gnoiseCpu(x + 256, 4.4), 1e-9, 'okres szumu 256');
  close(wrapPhase(PHASE_PERIOD + 5, PHASE_PERIOD), 5, 1e-9, 'zawinięcie');
  close(wrapPhase(-5, PHASE_PERIOD), PHASE_PERIOD - 5, 1e-9, 'zawinięcie ujemne');
  // przyrost fazy w klatce = tempo obrazu × dt (bez skoków)
  const j = new WarpJump({ route: 'proznia', drive: 'warp_mk3' });
  for (let i = 0; i < 600; i++) {
    const f0 = j.flow;
    j.step(1 / 240);
    const d = wrapPhase(j.flow - f0, PHASE_PERIOD);
    assert.ok(d <= visualSpeed(NAPEDY.warp_mk3.speed) / 240 * 1.001, `skok fazy ${d}`);
  }
});

test('wygląd od prędkości: klin 17° w pełnym locie, węższy przy zwolnieniu (wzory), strugi dłuższe przy szybszym napędzie', () => {
  const vc = NAPEDY.warp_mk1.speed;
  assert.ok(wakeTan(vc, vc) > wakeTan(0.2 * vc, vc), 'przy zwolnieniu węższy');
  close(Math.atan(wakeTan(vc, vc)) * 180 / Math.PI, 17, 1e-6, 'kąt przy pełnej');
  close(Math.atan(wakeTan(0, vc)) * 180 / Math.PI, 12, 1e-6, 'najwęższy');
  assert.ok(streakLength(visualSpeed(NAPEDY.warp_mk3.speed)) > streakLength(visualSpeed(vc)));
  // kamera i niebo gry nie dostają prędkości warpa (świat obrazu)
  assert.ok(drawSpeed(250000) < 3000.001 && drawSpeed(400) === 400);
});

// ---------------------------------------------------------------------------
// Refrakcja: gradient ≪ 1 (bez fałd) — lustro CPU fragmentu warstwy DIST
// ---------------------------------------------------------------------------
test('refrakcja kilwateru: |∂o/∂p| ≪ 1 i det(I − J) > 0 w całym klinie i przy łuku (także w zdarzeniu wyjścia)', () => {
  const vc = NAPEDY.warp_mk1.speed;
  const cases = [
    { tan: wakeTan(vc, vc), flow: 12345.6, time: 3.1, len: 22000, wake: 1, detach: 0, bowPush: 0, bowDist: 1, speedFrac: 1 },
    { tan: wakeTan(0.15 * vc, vc), flow: 777, time: 40, len: 22000, wake: 1, detach: 0, bowPush: 0, bowDist: 1, speedFrac: 0.15 },
    { tan: wakeTan(0.2 * vc, vc), flow: 5000, time: 7, len: 22000, wake: 0.6, detach: 2500, bowPush: 0.4, bowDist: 0.7, speedFrac: 0.1 }
  ];
  const o0 = {}, ox = {}, oy = {};
  const h = 0.25;
  let worst = 0;
  let worstDet = Infinity;
  for (const lk of cases) {
    for (let X = ATLAS.bowX + 1200; X >= ATLAS.sternX - 9000; X -= 23) {
      for (let Y = -2600; Y <= 2600; Y += 19) {
        wakeOffsetCpu(X, Y, lk, o0);
        wakeOffsetCpu(X + h, Y, lk, ox);
        wakeOffsetCpu(X, Y + h, lk, oy);
        const a = (ox.x - o0.x) / h, b = (oy.x - o0.x) / h, c = (ox.y - o0.y) / h, d = (oy.y - o0.y) / h;
        worst = Math.max(worst, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
        worstDet = Math.min(worstDet, (1 - a) * (1 - d) - b * c);
      }
    }
  }
  assert.ok(worst < 0.55, `największa pochodna przesunięcia ${worst.toFixed(3)}`);
  assert.ok(worstDet > 0.3, `najmniejszy wyznacznik odwzorowania ${worstDet.toFixed(3)} (fałda przy ≤ 0)`);
});

test('refrakcja kilwateru: zero przed łukiem i daleko poza klinem, mierzalna na ramionach', () => {
  const vc = NAPEDY.warp_mk1.speed;
  const lk = { tan: wakeTan(vc, vc), flow: 100, time: 1, len: 20000, wake: 1, detach: 0, bowPush: 0, bowDist: 1, speedFrac: 1 };
  const o = {};
  wakeOffsetCpu(ATLAS.bowX + 3000, 0, lk, o);
  assert.ok(Math.hypot(o.x, o.y) < 1e-6, 'przed łukiem');
  wakeOffsetCpu(ATLAS.sternX - 4000, 3000, lk, o);
  assert.ok(Math.hypot(o.x, o.y) < 1e-3, 'poza klinem');
  // na ramieniu: przesunięcie rzędu kilkudziesięciu j. (pasy chmur łamią się na krawędzi)
  let maxArm = 0;
  const u = 5000;
  const yArm = u * lk.tan;
  for (let dy = -300; dy <= 300; dy += 3) {
    wakeOffsetCpu(ATLAS.sternX - u, yArm + dy, lk, o);
    maxArm = Math.max(maxArm, Math.hypot(o.x, o.y));
  }
  assert.ok(maxArm > 30 && maxArm < 400, `przesunięcie na ramieniu ${maxArm.toFixed(1)}`);
});

// ---------------------------------------------------------------------------
// Kamera
// ---------------------------------------------------------------------------
test('kamera: statek odsunięty od środka kadru wzdłuż kursu (na ekranie), w rzucie pochylonym i z góry', () => {
  const W = 1920, H = 1080;
  for (const k of Object.values(KURSY)) {
    for (const tilt of [40 * Math.PI / 180, 0]) {
      for (const ahead of [1, -1]) {
        const fa = frameAlong(k.angle, tilt, W, H);
        const zoom = flightZoom(H);
        const off = KADR.offFlight * fa.halfPx;
        const c = cameraCenter(5_000_000, 6_000_000, k.angle, off, zoom, tilt, ahead);
        const cam = { x: c.x, y: c.y, zoom, tilt };
        const p = worldToScreen(5_000_000, 6_000_000, 0, cam, W, H);
        const dx = p.x - W / 2, dy = p.y - H / 2;
        close(Math.hypot(dx, dy), off, 1e-6, `${k.id} odległość od środka`);
        // kierunek odsunięcia = kierunek kursu na ekranie (× ahead)
        const ex = Math.cos(k.angle), ey = Math.sin(k.angle) * Math.cos(tilt);
        const n = Math.hypot(ex, ey);
        close((dx * ex + dy * ey) / n, off * ahead, 1e-6, `${k.id} kierunek`);
      }
    }
  }
  close(approach(0, 10, 1e9), 10, 1e-9, 'wygładzenie dochodzi');
  assert.equal(approach(3, 10, 0), 3, 'dt = 0 bez zmiany');
  // lot: Atlas ~1/5 szerokości kadru 16:9
  close(ATLAS.length * flightZoom(1080) / 1920, 1 / KADR.flightWidthL, 1e-9, 'Atlas w kadrze lotu');
});

// ---------------------------------------------------------------------------
// Materiały TSL: WGSL buduje się w Node, bez pow, mało buforów wierzchołków
// ---------------------------------------------------------------------------
test('materiały kilwateru: WGSL w Node, bez pow, ≤ 8 buforów wierzchołków, strugi to jedna siatka instancji', async () => {
  const T = await import('../dema/warp-kilwater-obraz/kilwaterTSL.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const quad = new THREE.PlaneGeometry(1, 1, 1, 1);
  const meshes = [new THREE.Mesh(quad, T.buildWakeLight()), new THREE.Mesh(quad, T.buildWakeDist()), new THREE.Mesh(quad, T.buildWakeGlass()), T.buildStreaks()];
  for (const mesh of meshes) {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = mesh.material;
    b.scene = new THREE.Scene();
    b.camera = new THREE.OrthographicCamera();
    b.context.material = mesh.material;
    b.build();
    assert.ok(b.vertexShader.length > 100 && b.fragmentShader.length > 100, mesh.material.name);
    assert.doesNotMatch(b.fragmentShader, /\bpow\(/, `${mesh.material.name}: bez pow`);
    assert.doesNotMatch(b.vertexShader, /\bpow\(/, `${mesh.material.name}: bez pow (wierzchołki)`);
    assert.ok(Object.keys(mesh.geometry.attributes).length <= 8, `${mesh.material.name}: bufory`);
  }
  const st = meshes[3];
  assert.ok(st.geometry.isInstancedBufferGeometry && st.geometry.instanceCount > 500, 'strugi: instancje jednej siatki');
  assert.ok(!st.isInstancedMesh, 'Mesh + InstancedBufferGeometry (pułapka 24)');
  // kwad strugi: x rośnie z uv.x jak w kwadzie płaszczyzny (odwrócony rząd wierzchołków = trójkąty tyłem, strugi niewidoczne)
  const v = renderer.backend.createNodeBuilder(st, renderer);
  v.material = st.material; v.scene = new THREE.Scene(); v.camera = new THREE.OrthographicCamera(); v.context.material = st.material;
  v.build();
  assert.match(v.vertexShader, /mix\( \( (\w+) - (\w+) \), \1, uv\.x \)/, 'głowa strugi przy uv.x = 1');
});
