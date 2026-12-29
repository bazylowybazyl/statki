// Tunel warpa (demo „Tunel”, dema/warp-tunel.html) — czyste funkcje src/3d/warp/tunnelPath.js.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUNNEL_TUNE, tunnelSize, tunnelEnvelope, createTunnelPhases, stepTunnelPhases, tunnelAxisAt, tunnelShipImage,
  tunnelWindowOpen, tunnelWallAlpha, tunnelProfile, tunnelProfileTable, tunnelAroundCells
} from '../src/3d/warp/tunnelPath.js';
import { warpFlybySlowdown, WARP_FLYBY_DEFAULTS, WARP_SLOW_FLOOR } from '../src/game/warpDrive.js';

const T = TUNNEL_TUNE;

test('oś tunelu: ciągła i gładka wzdłuż s i w czasie', () => {
  const st = createTunnelPhases(0);
  const a = {}, b = {};
  for (const pin of [0, 1]) {
    // wzdłuż s: przyrost wartości ≈ pochodna · ds, pochodna ≈ druga pochodna · ds (różnice skończone)
    const ds = 1e-4;
    for (let s = -2; s <= 2; s += 0.037) {
      tunnelAxisAt(s, st, 1, pin, T, a);
      tunnelAxisAt(s + ds, st, 1, pin, T, b);
      assert.ok(Math.abs((b.l - a.l) / ds - a.dl) < 1e-3, `dl przy s=${s}, pin=${pin}`);
      assert.ok(Math.abs((b.dl - a.dl) / ds - a.ddl) < 1e-2, `ddl przy s=${s}, pin=${pin}`);
      assert.ok(Math.abs(a.l) <= T.windAmp + T.windAmp2 + 1e-9);
    }
  }
  // w czasie: krok 1/240 s przy pełnej prędkości przesuwa oś o ułamek amplitudy (bez skoków)
  const st2 = createTunnelPhases(0);
  let prev = tunnelAxisAt(0.3, st2, 1, 0, T, {}).l;
  let maxStep = 0;
  for (let i = 0; i < 2400; i++) {
    stepTunnelPhases(st2, 1 / 240, 1, 0.9, T);
    const l = tunnelAxisAt(0.3, st2, 1, 0, T, a).l;
    maxStep = Math.max(maxStep, Math.abs(l - prev));
    prev = l;
  }
  assert.ok(maxStep < 0.02 * T.windAmp * 4, `krok osi ${maxStep}`);
});

test('zakręt (pół fali osi) mija statek mniej więcej co 1–2 s przy pełnej prędkości', () => {
  const halfWaveSec = T.windLam / (2 * T.flow);
  assert.ok(halfWaveSec >= 1 && halfWaveSec <= 2, `zakręt co ${halfWaveSec} s`);
});

test('obraz statku w zakręcie: odchylenie i przechył umiarkowane (bez przesterowania na granicy)', () => {
  const st = createTunnelPhases(0);
  // kurs w górę, kadr 1920 × 1080 przy zoomie 0,01 i pochyleniu 40° (pół kadru w płaszczyźnie)
  const size = tunnelSize(96000, 54000 / Math.cos(40 * Math.PI / 180), 0, -1);
  let maxYaw = 0, maxBank = 0, clamped = 0, n = 0;
  for (let i = 0; i < 2000; i++) {
    stepTunnelPhases(st, 1 / 60, 1, 0.62, T);
    const im = tunnelShipImage(st, 1, size, T, {});
    maxYaw = Math.max(maxYaw, Math.abs(im.yaw));
    maxBank = Math.max(maxBank, Math.abs(im.bank));
    if (Math.abs(im.bank) >= T.bankMax - 1e-9) clamped++;
    n++;
  }
  assert.ok(maxYaw < 25 * Math.PI / 180, `odchylenie ${maxYaw * 57.3}°`);
  assert.ok(maxBank > 8 * Math.PI / 180 && maxBank < 30 * Math.PI / 180, `przechył ${maxBank * 57.3}°`);
  assert.ok(clamped / n < 0.05, `przechył na ograniczniku w ${((clamped / n) * 100).toFixed(1)}% klatek`);
});

test('odchylenie obrazu statku nie zależy od proporcji kadru (16:9 i 32:9), wychylenie najwyżej ułamek szerokości rury', () => {
  const hh = 54000 / Math.cos(40 * Math.PI / 180);
  const run = (hw, ux, uy) => {
    const size = tunnelSize(hw, hh, ux, uy);
    const st = createTunnelPhases(0);
    let yaw = 0, dl = 0;
    for (let i = 0; i < 1500; i++) {
      stepTunnelPhases(st, 1 / 60, 1, 0.62, T);
      const im = tunnelShipImage(st, 1, size, T, {});
      yaw = Math.max(yaw, Math.abs(im.yaw));
      dl = Math.max(dl, Math.abs(im.dl) / size.W);
    }
    return { yaw, dl };
  };
  const a = run(96000, 0, -1), b = run(192000, 0, -1);
  assert.ok(Math.abs(a.yaw - b.yaw) < 1e-9, `16:9 ${a.yaw} vs 32:9 ${b.yaw}`);
  // jednostka wzoru i zakrętów = pół mniejszego wymiaru kadru: kurs w poziomie kadru ma ten sam skos osi co w pionie
  // (o ile ograniczenie wychylenia do ułamka szerokości rury nie wchodzi — 16:9)
  const c = run(96000, 1, 0);
  assert.ok(Math.abs(a.yaw - c.yaw) < 1e-9, `kurs w górę ${a.yaw} vs w prawo ${c.yaw}`);
  const s169 = tunnelSize(96000, hh, 0, -1), s329r = tunnelSize(192000, hh, 1, 0);
  assert.equal(s169.u, s329r.u, 'jednostka wzoru ta sama w 16:9 i 32:9, w każdym kierunku');
  for (const r of [a, b, run(96000, 1, 0), run(192000, 1, 0)]) assert.ok(r.dl <= T.windCapW + 1e-9, `wychylenie ${r.dl} W`);
});

test('tryb „statek prosto”: oś i nachylenie zero przy statku', () => {
  const st = createTunnelPhases(1);
  const o = tunnelAxisAt(0, st, 1, 1, T, {});
  assert.ok(Math.abs(o.l) < 1e-12 && Math.abs(o.dl) < 1e-12 && Math.abs(o.z) < 1e-12);
  const far = tunnelAxisAt(2.5, st, 1, 1, T, {});
  const free = tunnelAxisAt(2.5, st, 1, 0, T, {});
  assert.ok(Math.abs(far.l - free.l) < 1e-4, 'daleko od statku pełne zakręty');
});

test('wychylenie statku zero przy kopie, przed pęknięciem wyjścia i w oknie', () => {
  const st = createTunnelPhases(0);
  const size = tunnelSize(40000, 30000, 0, -1);
  const env = {};
  const img = {};
  // kop
  tunnelEnvelope({ mode: 'flight', kickAge: 0.1 }, 2, T, env);
  assert.equal(env.wind, 0);
  tunnelShipImage(st, env.wind, size, T, img);
  assert.ok(Math.abs(img.dl) < 1e-9 && Math.abs(img.bank) < 1e-9 && Math.abs(img.yaw) < 1e-9);
  // lot: rośnie
  tunnelEnvelope({ mode: 'flight', kickAge: 3 }, 2, T, env);
  assert.equal(env.wind, 1);
  // wyjście: zero przed chwilą zatrzymania (pęknięciem) i po niej
  const tb = 1.15;
  tunnelEnvelope({ mode: 'exit', exitAge: tb - T.straightenLead, tBrake: tb }, 2, T, env);
  assert.ok(env.wind < 1e-9);
  tunnelEnvelope({ mode: 'exit', exitAge: tb + 0.1, tBrake: tb }, 2, T, env);
  assert.equal(env.wind, 0);
  // wyjście ciągłe od lotu (wiek 0 = pełne)
  tunnelEnvelope({ mode: 'exit', exitAge: 0, tBrake: tb }, 2, T, env);
  assert.ok(env.wind > 0.999);
  // okno: udział zakrętów = obwiednia × (1 − okno) → przy pełnym oknie zero
  const wall = tunnelWallAlpha('okna', 1, T, {});
  tunnelShipImage(st, 1 * (1 - wall.window), size, T, img);
  assert.ok(Math.abs(img.dl) < 1e-9 && Math.abs(img.bank) < 1e-9);
});

test('fazy: kop domyka kadr od dziobu ku rufie, wyjście pęka od dziobu, przylot jednym zdarzeniem', () => {
  const span = 2;
  const e = {};
  tunnelEnvelope({ mode: 'charge', charge01: 0.5 }, span, T, e);
  assert.ok(e.show === 1 && e.sStart > 0, 'wlot przed dziobem');
  let prev = Infinity;
  for (let a = 0; a <= T.kickTime; a += 0.05) {
    tunnelEnvelope({ mode: 'flight', kickAge: a }, span, T, e);
    assert.ok(e.sStart <= prev + 1e-12);
    prev = e.sStart;
  }
  assert.ok(Math.abs(prev - -span) < 0.15);
  const tb = 1;
  tunnelEnvelope({ mode: 'exit', exitAge: tb - 0.01, tBrake: tb }, span, T, e);
  assert.ok(e.flash === 0 && e.wave01 < 0 && e.sEnd === span, 'przed zatrzymaniem pełny');
  tunnelEnvelope({ mode: 'exit', exitAge: tb, tBrake: tb }, span, T, e);
  assert.ok(e.flash > 0.99 && e.wave01 === 0 && e.sEnd < 0.1, 'błysk, fala i pęknięcie w tej samej chwili');
  tunnelEnvelope({ mode: 'exit', exitAge: tb + T.breakTime + 0.01, tBrake: tb }, span, T, e);
  assert.equal(e.show, 0);
});

test('okno z tej samej funkcji zwolnienia co gra, tylko przy ciele w kadrze albo tuż obok', () => {
  const view = { cx: 0, cy: 0, hw: 40000, hh: 25000 };
  const ship = { x: 0, y: 0, ux: 0, uy: -1, v: 26000 };
  const mars = { x: 0, y: -30000, r: 15000 };
  const o = tunnelWindowOpen(view, ship, [mars], 1, warpFlybySlowdown, WARP_FLYBY_DEFAULTS, T, {});
  // Mars na kursie: nad tarczą gra zwalnia do 15% (głębia 0,85), 30 tys. j. przed nią już o 2/3 — okno pełne
  assert.ok(Math.abs(1 - warpFlybySlowdown(0, 0, 15000, WARP_FLYBY_DEFAULTS) - 0.85) < 1e-9);
  assert.ok(1 - warpFlybySlowdown(30000, 0, 15000, WARP_FLYBY_DEFAULTS) > T.winDepthFull);
  assert.ok(o.open > 0.99 && o.inView === 1);
  // podłoga gry: najgłębsze zwolnienie przy ciele = 1 − depth = WARP_SLOW_FLOOR → okno pełne
  assert.ok(Math.abs((1 - WARP_FLYBY_DEFAULTS.depth) - WARP_SLOW_FLOOR) < 1e-9);
  // to samo ciało daleko przed kadrem — zwolnienie gry już działa, okno jeszcze zamknięte
  const far = { x: 0, y: -400000, r: 15000 };
  const o2 = tunnelWindowOpen(view, ship, [far], 1, warpFlybySlowdown, WARP_FLYBY_DEFAULTS, T, {});
  assert.equal(o2.open, 0);
  // podmiana funkcji zwolnienia (bez zwolnienia) — okno zamknięte: okno idzie wyłącznie za zwolnieniem
  const o3 = tunnelWindowOpen(view, ship, [mars], 1, () => 1, WARP_FLYBY_DEFAULTS, T, {});
  assert.equal(o3.open, 0);
});

test('niezależność od kierunku kursu: obrót kursu i świata daje to samo okno i rozmiar', () => {
  const bodiesBase = [{ x: 9000, y: -50000, r: 12000 }, { x: -70000, y: -200000, r: 30000 }];
  const viewBase = { hw: 45000, hh: 45000 };   // kadr kwadratowy — obrót o 90° nie zmienia kadru
  let ref = null;
  for (const ang of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
    const ux = Math.cos(ang), uy = Math.sin(ang);
    // obrót wektora (0, −1) → (ux, uy)
    const rot = (x, y) => { const c = -uy, s = ux; return { x: c * x - s * y, y: s * x + c * y }; };
    const bodies = bodiesBase.map((b) => ({ ...rot(b.x, b.y), r: b.r }));
    const view = { cx: 0, cy: 0, ...viewBase };
    const o = tunnelWindowOpen(view, { x: 0, y: 0, ux, uy, v: 30000 }, bodies, 2, warpFlybySlowdown, WARP_FLYBY_DEFAULTS, T, {});
    const sz = tunnelSize(viewBase.hw, viewBase.hh, ux, uy);
    const cur = [o.open.toFixed(9), o.body, sz.W.toFixed(6), sz.ref.toFixed(6)].join('|');
    if (ref === null) ref = cur; else assert.equal(cur, ref, `kurs ${ang}`);
  }
  // rozmiar: |ux|, |uy| — kurs w dół = kurs w górę, w lewo = w prawo
  const a = tunnelSize(50000, 20000, 0, -1), b = tunnelSize(50000, 20000, 0, 1);
  assert.deepEqual(a, b);
  const c = tunnelSize(50000, 20000, 1, 0), d = tunnelSize(50000, 20000, -1, 0);
  assert.deepEqual(c, d);
  // kurs w górę: wzdłuż = pion kadru, w poprzek = poziom
  assert.equal(a.ref, 20000); assert.equal(a.perp, 50000);
});

test('profil przekroju: dno pod osią, ściany po bokach, ciągły', () => {
  const p = {};
  tunnelProfile(0, T.profileP, p); assert.ok(Math.abs(p.x) < 1e-9 && Math.abs(p.z + 1) < 1e-9);
  tunnelProfile(0.25, T.profileP, p); assert.ok(Math.abs(p.x - 1) < 1e-9 && Math.abs(p.z) < 1e-9);
  tunnelProfile(0.5, T.profileP, p); assert.ok(Math.abs(p.z - 1) < 1e-9);
  let prev = tunnelProfile(0, T.profileP, {});
  for (let a = 0.002; a <= 1; a += 0.002) {
    const q = tunnelProfile(a, T.profileP, {});
    assert.ok(Math.hypot(q.x - prev.x, q.z - prev.z) < 0.08, `skok profilu przy a=${a}`);
    prev = q;
  }
});

test('krycie ściany: pełna bez okien nie rzednie, okno zostawia żyły', () => {
  assert.equal(tunnelWallAlpha('pelna', 1, T, {}).base, 1);
  const w = tunnelWallAlpha('okna', 1, T, {});
  assert.equal(w.base, 0);
  assert.ok(w.veins > 0.1 && w.veins < 0.5);
  assert.ok(tunnelWallAlpha('pol', 0, T, {}).base < 0.6);
});

test('materiały tunelu budują się do WGSL w Node (wnętrze, zewnątrz, tło, błysk) i nie czytają zmiennych przed przypisaniem', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { TunnelFxInternals } = await import('../src/3d/warp/tunnelFx.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const geo = TunnelFxInternals.tubeGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  const mats = [
    [geo, TunnelFxInternals.makeWallMaterial(true)], [geo, TunnelFxInternals.makeWallMaterial(false)],
    [quad, TunnelFxInternals.makeBackMaterial()], [quad, TunnelFxInternals.makeFlashMaterial()]
  ];
  for (const [g, m] of mats) {
    const mesh = new THREE.Mesh(g, m);
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = m;
    b.scene = new THREE.Scene();
    b.camera = new THREE.OrthographicCamera();
    b.context.material = m;
    b.build();
    assert.ok(b.vertexShader.includes('fn main') && b.fragmentShader.includes('fn main'), m.name);
    assert.ok(!/\bpow\s*\(\s*-/.test(b.fragmentShader), `${m.name}: pow z ujemną podstawą`);
  }
  // siatka: wnętrze = strona przednia (przy dnie rury: a → b to krok dookoła = w bok w prawo od kursu, a → c — krok
  // wzdłuż; w prawo × wzdłuż = w górę w scenie dla każdego kursu — normalna dna ku osi, więc FrontSide to wnętrze)
  const pos = geo.getAttribute('position').array, idx = geo.index.array;
  const [ia, ib, ic] = [idx[0], idx[1], idx[2]];
  assert.ok(pos[ib * 3 + 1] > pos[ia * 3 + 1] && pos[ib * 3] === pos[ia * 3], 'a → b: dookoła');
  assert.ok(pos[ic * 3] > pos[ia * 3] && pos[ic * 3 + 1] === pos[ia * 3 + 1], 'a → c: wzdłuż');
});

test('fazy pod pochyleniem: wlot przed dziobem także dnem rury, tło narasta w kopie, front pęknięcia startuje przy dziobie', () => {
  const span = 3, shift = 0.8, bow = 0.12;
  const e = {};
  tunnelEnvelope({ mode: 'charge', charge01: 0.6 }, span, T, e, shift, bow);
  // pierścień wlotu (prawdziwe s) dalej o przesunięcie pochylenia: dno pierścienia w kadrze = sStart − shift ≥ wlot bez pochylenia
  assert.ok(Math.abs(e.sStart - shift - T.mouthAhead) < 1e-12);
  assert.equal(e.back, 0, 'w ładowaniu świat wokół wlotu widać');
  tunnelEnvelope({ mode: 'flight', kickAge: 0 }, span, T, e, shift, bow);
  assert.ok(Math.abs(e.sStart - (T.mouthAhead + shift)) < 1e-12 && e.back === 0, 'kop startuje z miejsca wlotu (ciągłość)');
  tunnelEnvelope({ mode: 'flight', kickAge: T.kickTime }, span, T, e, shift, bow);
  assert.ok(Math.abs(e.sStart - (-span - shift)) < 1e-12 && e.back === 1, 'po kopie pierścień za kadrem także stropem, tło pełne');
  tunnelEnvelope({ mode: 'exit', exitAge: 1, tBrake: 1 }, span, T, e, shift, bow);
  assert.ok(Math.abs(e.sEnd - bow) < 1e-12 && e.back === 1, 'front pęknięcia w chwili zatrzymania przy dziobie');
  let prev = Infinity;
  for (let a = 1; a <= 1 + T.breakTime; a += 0.02) {
    tunnelEnvelope({ mode: 'exit', exitAge: a, tBrake: 1 }, span, T, e, shift, bow);
    assert.ok(e.sEnd <= prev + 1e-12, 'front jedzie tylko ku rufie');
    prev = e.sEnd;
  }
});

test('przekrój po długości łuku: równe odcinki obwodu, dno w a = 0, symetria, liczba komórek wzoru z obwodu', () => {
  const n = 144;
  const t = tunnelProfileTable(n, T.profileP, T.heightK);
  assert.ok(Math.abs(t.x[0]) < 1e-6 && Math.abs(t.z[0] + 1) < 1e-6, 'dno');
  assert.ok(Math.abs(t.x[n] - t.x[0]) < 1e-5 && Math.abs(t.z[n] - t.z[0]) < 1e-5, 'pętla zamknięta');
  const seg = [];
  for (let k = 1; k <= n; k++) seg.push(Math.hypot(t.x[k] - t.x[k - 1], (t.z[k] - t.z[k - 1]) * T.heightK));
  const mean = seg.reduce((a, b) => a + b, 0) / n;
  for (const d of seg) assert.ok(Math.abs(d / mean - 1) < 0.02, `odcinek ${d} wobec ${mean}`);
  // symetria lewo / prawo
  for (let k = 0; k <= n / 2; k++) assert.ok(Math.abs(t.x[k] + t.x[n - k]) < 1e-4 && Math.abs(t.z[k] - t.z[n - k]) < 1e-4);
  // komórki: wielokrotność 4, ≥ 12, rosną z szerokością rury (32:9 więcej linii niż 16:9 przy tym samym odstępie)
  const a = tunnelAroundCells(tunnelSize(96000, 70000, 0, -1), t.perim);
  const b = tunnelAroundCells(tunnelSize(192000, 70000, 0, -1), t.perim);
  for (const c of [a, b]) assert.ok(c % 4 === 0 && c >= 12, `komórki ${c}`);
  assert.ok(b > a * 1.6, `32:9 ${b} wobec 16:9 ${a}`);
});
