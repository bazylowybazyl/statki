// Uderzenie BEZ KRATERU (HullBodies.impact z opts.noCrater, 2026-12-02): płytkie trafienie (pancerz wytrzymał — demo
// statków 3D, stopnie zniszczenia komórki) pcha i wgniata kadłub, ale nie zabija węzłów ani belek, nie rusza HP ani
// Math.random. Bez opcji impact liczy się bit w bit jak dotąd (osobny proces: ta sama seria z `noCrater: false`).
// Testy nie mierzą czasu ściany.
// node --test tests/hullImpactNoCrater.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];
const { HullBodies, HULL_BODY_CONFIG, hullImpactResult } = await import('../src/game/hullBodies.js');

function plate(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = 140; data[i * 4 + 1] = 150; data[i * 4 + 2] = 160; data[i * 4 + 3] = 255; }
  return { width: w, height: h, data };
}
const npcAt = (x, y) => ({ x, y, vx: 0, vy: 0, angle: 0, angVel: 0, mass: 5000, dead: false, isWreck: false });
const brokenBeams = (b) => { let n = 0; for (let i = 0; i < b.beamStore.count; i++) n += b.beamStore.broken[i]; return n; };
const steps = (list, n) => {
  for (let k = 0; k < n; k++) {
    for (const e of list) { e.x += e.vx / 60; e.y += e.vy / 60; e.angle += e.angVel / 60; }
    HullBodies.step(1 / 60, list);
  }
};

test('noCrater: nic nie ginie (węzły, belki, HP), wynik bez krateru, pęd wzdłuż pocisku i obrót od ramienia', () => {
  const e = npcAt(0, 0);
  HullBodies.createHull(e, plate(600, 300));
  try {
    const b = e.beamHull.body, s = b.nodeStore;
    const nodes0 = b.activeNodes, broken0 = brokenBeams(b), hp0 = s.hp.slice(0, s.count), mass0 = b.mass;
    let rnd = 0;
    const orig = Math.random;
    Math.random = () => { rnd++; return orig(); };
    let hit;
    try {
      // Pocisk w dół ekranu (+y gry) w prawą część płyty: pęd w +y, obrót dodatni (jak rzaz z prawej — hullCutPush).
      hit = HullBodies.impact(e, 150, 0, 150, { x: 0, y: 2500 }, { noCrater: true, craterRadius: 24.7 });
    } finally { Math.random = orig; }
    const r = hullImpactResult;
    assert.equal(hit, true);
    assert.equal(r.hit, true);
    assert.equal(r.kind, 'impact');
    assert.equal(r.killed, 0, 'killed 0');
    assert.equal(r.crater, 0, 'krater 0');
    assert.ok(r.node >= 0, 'węzeł trafienia jak zwykle');
    assert.equal(r.x, 150); assert.equal(r.y, 0);
    assert.ok(Math.abs(r.dirY - 1) < 1e-9 && Math.abs(r.dirX) < 1e-9, 'kierunek pocisku');
    assert.equal(rnd, 0, 'bez Math.random');
    assert.equal(b.activeNodes, nodes0, 'żaden węzeł nie zginął');
    assert.equal(brokenBeams(b), broken0, 'żadna belka nie pękła');
    assert.equal(b.mass, mass0);
    for (let i = 0; i < s.count; i++) assert.equal(s.hp[i], hp0[i], 'HP węzłów bez zmian');
    // Pęd: obrażenia × noCraterPushPerDamage / masa zderzeń (poniżej sufitów), wzdłuż pocisku.
    const dv = 150 * HULL_BODY_CONFIG.noCraterPushPerDamage * b.invMass;
    assert.ok(dv < HULL_BODY_CONFIG.cutPushMaxDv);
    assert.ok(e.vy > 0, `prędkość wzdłuż pocisku: ${e.vy}`);
    // Kotwica = środek sprite'a, początek ciała = środek masy: v kotwicy = dv + ω × r (r małe dla płyty symetrycznej).
    assert.ok(Math.abs(e.vy - dv) < 0.05 * dv, `|Δv| ${e.vy} ≈ ${dv}`);
    assert.ok(Math.abs(e.vx) < 0.05 * dv, `bez bocznej: ${e.vx}`);
    assert.ok(e.angVel > 0 && e.angVel <= HULL_BODY_CONFIG.cutPushMaxDw, `obrót od trafienia poza środkiem: ${e.angVel}`);
    // Mnożniki: push 0 — bez pędu, dent 0 — bez wgniecenia.
    const v1 = e.vy, w1 = e.angVel;
    HullBodies.impact(e, 150, 0, 150, { x: 0, y: 2500 }, { noCrater: true, push: 0 });
    assert.equal(e.vy, v1); assert.equal(e.angVel, w1);
    HullBodies.impact(e, 150, 0, 150, { x: 0, y: 2500 }, { noCrater: true, push: 2 });
    assert.ok(Math.abs(e.vy - v1 - 2 * dv) < 0.1 * dv, 'push 2 — podwójny pęd');
  } finally { HullBodies.release(e); }
});

test('noCrater: trwałe wgniecenie przy punkcie trafienia (wzdłuż pocisku), daleko — bez zmian; po krokach nic nie ginie', () => {
  const a = npcAt(0, 0), c = npcAt(0, 2000);
  HullBodies.createHull(a, plate(600, 300));
  HullBodies.createHull(c, plate(600, 300));
  try {
    // Ten sam pęd, wgniecenie tylko w `a` (c: dent 0) — różnica pozycji węzłów w układzie ciała = samo wgniecenie.
    HullBodies.impact(a, 100, 0, 150, { x: 0, y: 2500 }, { noCrater: true });
    HullBodies.impact(c, 100, 2000, 150, { x: 0, y: 2500 }, { noCrater: true, dent: 0 });
    const ba = a.beamHull.body, bc = c.beamHull.body;
    const n0 = ba.activeNodes;
    steps([a, c], 90);
    assert.equal(ba.activeNodes, n0, 'po krokach żaden węzeł nie zginął');
    const sa = ba.nodeStore, sc = bc.nodeStore;
    assert.equal(sa.count, sc.count);
    // punkt trafienia w układzie ciała (kotwica = środek sprite'a, y silnika w górę)
    const hx = ba.latticeMin.x + a.beamHull.anchorDX + 100, hy = ba.latticeMin.y + a.beamHull.anchorDY;
    let near = 0, nearAlong = 0, far = 0;
    for (let i = 0; i < sa.count; i++) {
      if (!sa.active[i]) continue;
      const dx = sa.x[i] - sc.x[i], dy = sa.y[i] - sc.y[i];
      const d = Math.sqrt(dx * dx + dy * dy);
      const r = Math.sqrt((sc.x[i] - hx) ** 2 + (sc.y[i] - hy) ** 2);
      if (r < 20) { if (d > near) { near = d; nearAlong = -dy; } } else if (r > 120) far = Math.max(far, d);
    }
    assert.ok(near > 0.5, `trwałe wgniecenie przy trafieniu po 1,5 s: ${near.toFixed(2)} j.`);
    assert.ok(nearAlong > 0, 'wgniecenie wzdłuż pocisku (+y gry = −y silnika)');
    assert.ok(far < 0.1 * near, `daleko od trafienia bez zmian: ${far.toFixed(3)} j.`);
  } finally { HullBodies.release(a); HullBodies.release(c); }
});

test('noCrater: bez prędkości pocisku — bez wgniecenia i pędu; poza kadłubem — brak trafienia', () => {
  const e = npcAt(0, 0);
  HullBodies.createHull(e, plate(400, 200));
  try {
    const s = e.beamHull.body.nodeStore, x0 = s.x.slice(0, s.count);
    assert.equal(HullBodies.impact(e, 50, 0, 300, null, { noCrater: true }), true);
    for (let i = 0; i < s.count; i++) assert.equal(s.x[i], x0[i]);
    assert.equal(e.vx, 0); assert.equal(e.vy, 0); assert.equal(e.angVel, 0);
    assert.equal(HullBodies.impact(e, 5000, 0, 300, { x: 1, y: 0 }, { noCrater: true }), false);
    assert.equal(hullImpactResult.killed, 0);
  } finally { HullBodies.release(e); }
});

test('noCrater: bez alokacji na węzeł — 300 uderzeń w promieniu ~90 węzłów alokuje tyle co w promieniu 1 węzła', async () => {
  // impact sam w sobie pakuje kilka liczb (wynik, poza) — to było przed opcją; uderzenie bez krateru nie dokłada nic
  // na węzeł ani na pęd (okno siatki bez listy, kotwica i prędkość encji w miejscu). Wgniecenie 0: przesuwane węzły
  // podbijają pola ciała (_maxDisp, promień) w helperach silnika jak każde wgniecenie D.applyImpact.
  const e = npcAt(0, 0);
  HullBodies.createHull(e, plate(400, 200));
  try {
    const vel = { x: 0, y: 1500 };
    const maly = { noCrater: true, dent: 0, push: 0.001, radius: 8 }, duzy = { noCrater: true, dent: 0, push: 0.001, radius: 80 };
    const strzal = (o) => (i) => HullBodies.impact(e, -60 + (i % 7) * 20, 0, 150, vel, o);
    const fm = strzal(maly), fd = strzal(duzy);
    for (let i = 0; i < 400; i++) { fm(i); fd(i); }
    const am = await untilSteady(() => allocatedBytes(fm, 300), (b) => b < 2048, { warm: () => { for (let i = 0; i < 200; i++) fm(i); }, rounds: 10 });
    const ad = await untilSteady(() => allocatedBytes(fd, 300), (b) => b <= am + 2048, { warm: () => { for (let i = 0; i < 200; i++) fd(i); } });
    assert.ok(ad <= am + 2048, `alokacje na 300 uderzeń: promień 80 — ${ad} B, promień 8 — ${am} B`);
  } finally { HullBodies.release(e); }
});

/**
 * Seria ZWYKŁYCH impact (kratery: na miarę rany, z budżetu, z promieniem) i rzazu z krokami w OSOBNYM procesie
 * (stan silnika w procesie zależy od historii) — skrót stanu ciał. `jawnie` — te same wywołania z `noCrater: false`.
 */
function serWProcesie(jawnie) {
  const url = (p) => pathToFileURL(fileURLToPath(new URL(p, import.meta.url))).href;
  const kod = `
    let a = 4242;
    Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    globalThis.window = { wrecks: [] };
    const { HullBodies } = await import('${url('../src/game/hullBodies.js')}');
    const jawnie = ${jawnie ? 'true' : 'false'};
    const w = 520, hh = 260, data = new Uint8ClampedArray(w * hh * 4);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x; const ins = ((x - w / 2) ** 2) / (w * w / 4) + ((y - hh / 2) ** 2) / (hh * hh / 4) <= 1; data[i * 4] = 140; data[i * 4 + 1] = 150; data[i * 4 + 2] = 160; data[i * 4 + 3] = ins ? 255 : 0; }
    const e = { x: 100, y: -50, vx: 3, vy: -2, angle: 0.4, angVel: 0.01, mass: 20000, dead: false, isWreck: false };
    const wraki = [];
    HullBodies.onWreckSpawned = (q) => { wraki.push(q); window.wrecks.push(q); };
    HullBodies.createHull(e, { width: w, height: hh, data });
    const all = () => [e].concat(wraki);
    const krok = (n) => { for (let i = 0; i < n; i++) { for (const q of all()) { q.x += q.vx / 60; q.y += q.vy / 60; q.angle += (q.angVel || 0) / 60; } HullBodies.step(1 / 60, all()); } };
    const strzaly = [[40, 10, 150, { x: 2500, y: 0 }, { craterRadius: 24.7 }], [-90, 30, 850, { x: 0, y: 9000 }, { craterRadius: 60 }],
      [120, -40, 60, { x: -800, y: 300 }, null], [0, 0, 400, { x: 500, y: 500 }, { radius: 30 }], [-150, -20, 1100, { x: 1250, y: 0 }, { craterRadius: 18.9 }]];
    for (const [ox, oy, dmg, vel, opts] of strzaly) {
      const c = Math.cos(e.angle), s = Math.sin(e.angle);
      const o = jawnie ? Object.assign({ noCrater: false }, opts || {}) : opts;
      HullBodies.impact(e, e.x + c * ox - s * oy, e.y + s * ox + c * oy, dmg, vel, o);
      krok(20);
    }
    HullBodies.cutSegment(e, e.x - 300, e.y + 20, e.x + 300, e.y + 40, 30, { push: true });
    krok(40);
    let h = 2166136261 >>> 0;
    const mix = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0; };
    let nodes = 0;
    for (const q of all()) {
      const b = q.beamHull && q.beamHull.body; if (!b) continue;
      const s = b.nodeStore, be = b.beamStore;
      mix(s.x.subarray(0, s.count)); mix(s.y.subarray(0, s.count)); mix(s.hp.subarray(0, s.count)); mix(s.active.subarray(0, s.count));
      mix(be.broken.subarray(0, be.count)); mix(be.rest.subarray(0, be.count));
      mix(new Float64Array([q.x, q.y, q.vx, q.vy, q.angle, q.angVel, q.mass, b.activeNodes]));
      nodes += b.activeNodes;
    }
    process.stdout.write(JSON.stringify({ h, nodes, wraki: wraki.length, rnd: a }));
    process.exit(0);
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '--no-warnings', '-e', kod], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) });
  const wiersze = out.trim().split(/\r?\n/);
  return JSON.parse(wiersze[wiersze.length - 1]);
}

test('bez opcji: zwykłe impact co do bitu (noCrater: false = brak opcji; ta sama seria, ten sam ciąg losowań)', () => {
  const a = serWProcesie(false), b = serWProcesie(true);
  assert.ok(a.nodes > 0 && a.nodes < 400, `seria coś zabiła (${a.nodes} żywych)`);
  assert.deepEqual(b, a);
});
