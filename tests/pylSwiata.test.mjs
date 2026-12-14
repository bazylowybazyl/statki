// Pył kosmiczny NOWEJ GRY 3D (src/3d/dust/pylSwiata.js, pylSwiata3D.js, src/gra/pyl/) — reguła `pyl-kosmiczny`,
// § „Nowa gra: pył 3D”: drobiny stoją w świecie (kotwica w double), zawinięcie pudła przy widoczności 0, smuga
// z prędkości OKRĘTU z sufitem, pudło rośnie z prędkością, gęstość stała przy zoomie, w skoku warp pył gaśnie,
// przełączniki w grze, moduł wpięty tylko w nową grę.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDust3DInstances, dust3DUniformCount, DUST_INSTANCE_STRIDE } from '../src/3d/dust/spaceDust.js';
import {
  PYL_SWIATA_TUNE, GESTOSCI_PYLU, ulamekGestosci, odlegloscOdniesienia, zapiszUniformyPylu, konteneryPylu,
  drobinaSwiata, smugaDrobinyPx, drobinyWKadrze
} from '../src/3d/dust/pylSwiata.js';
import { PYL_DOMYSLNIE, PRZELACZNIK_PYLU, PRZELACZNIK_GESTOSCI_PYLU, celWidocznosci, krokWidocznosci } from '../src/gra/pyl/stanPylu.js';

const tune = PYL_SWIATA_TUNE;
const inst = buildDust3DInstances(tune);
const N = inst.count;
const DEG = Math.PI / 180;
// poza zablokowana kamery gry: z południa, 40° od pionu, północ u góry (baza w scenie)
const KAM = { prawo: [1, 0, 0], gora: [0, Math.cos(40 * DEG), Math.sin(40 * DEG)], przod: [0, Math.sin(40 * DEG), -Math.cos(40 * DEG)], fov: 50, aspect: 16 / 9 };
const W = (o = {}) => zapiszUniformyPylu(tune, {
  camX: 6013169.25, camY: -4734110.5, camZ: 3800, odleglosc: 5000, halfW: 800, halfH: 450,
  velX: 0, velY: 0, velZ: 0, gridX: 0, gridY: 0, gridZ: 0, time: 1, vis: 1, gestosc: 1, ...o
}, new Float32Array(dust3DUniformCount() * 4));

test('strojenie: jedno miejsce, trzy poziomy gęstości rosnąco, drobiny pod progiem bloomu', () => {
  assert.deepEqual(GESTOSCI_PYLU, ['rzadki', 'sredni', 'gesty']);
  const g = GESTOSCI_PYLU.map((p) => ulamekGestosci(tune, p));
  assert.ok(g[0] > 0 && g[0] < g[1] && g[1] < g[2] && g[2] <= 1, g.join(' '));
  assert.equal(ulamekGestosci(tune, 'nieznany'), g[1], 'nieznany poziom = średni');
  assert.ok(tune.intensity * tune.free3d.bright[1] < 0.9, 'najjaśniejsza drobina pod progiem bloomu');
  assert.ok(tune.restAlpha <= 0.25, 'w spoczynku prawie niewidoczne');
  assert.ok(tune.free3d.far[1] < 0.5, 'zanik kończy się przed ścianą sześcianu (zawinięcie bez przeskoku)');
  assert.equal(N, 2 * tune.free3d.count);
  assert.equal(inst.data.length, N * DUST_INSTANCE_STRIDE);
});

test('świat: drobina stoi w świecie przy ruchu kamery (okręt miliony j. od startu — kotwica w double, shader dostaje małe liczby)', () => {
  const c0 = { x: 6013169.25, y: -4734110.5, z: 3800 };
  const u0 = W({ camX: c0.x, camY: c0.y, camZ: c0.z });
  const C = konteneryPylu(u0);
  let widoczne = 0, maxBlad = 0, maxRel = 0;
  // ruch kamery w trzech osiach (lot, pion, przesuw wolnej kamery) — bez zmiany odległości odniesienia
  for (const d of [[37.3, -12.1, 5.5], [-410.0, 220.0, -90.0], [0.004, 0.0, 0.0]]) {
    const c1 = { x: c0.x + d[0], y: c0.y + d[1], z: c0.z + d[2] };
    const u1 = W({ camX: c1.x, camY: c1.y, camZ: c1.z });
    for (let i = 0; i < N; i += 7) {
      const a = drobinaSwiata(u0, inst.data, i, c0, tune);
      if (!(a.fade > 0.02)) continue;
      const ax = a.x, ay = a.y, az = a.z;
      maxRel = Math.max(maxRel, Math.abs(a.rx), Math.abs(a.ry), Math.abs(a.rz));
      const b = drobinaSwiata(u1, inst.data, i, c1, tune);
      if (!(b.fade > 0.02)) continue;
      widoczne++;
      maxBlad = Math.max(maxBlad, Math.abs(b.x - ax), Math.abs(b.y - ay), Math.abs(b.z - az));
    }
  }
  assert.ok(widoczne > 300, `za mało drobin w próbie: ${widoczne}`);
  // float32 ułamka kontenera: 2^-24 × C ≈ 0,002 j. przy C = 30 tys. j.
  assert.ok(maxBlad < 0.03, `drobina przesunęła się w świecie o ${maxBlad} j.`);
  assert.ok(maxRel <= 0.5 * Math.max(C[0], C[1]) + 1e-3, 'położenie względem kamery w pół kontenera (małe liczby w shaderze)');
});

test('zawijanie pudła: drobina przeskakuje o cały kontener tylko przy widoczności 0', () => {
  const c = { x: 6013169.25, y: -4734110.5, z: 3800 };
  let u = W({ camX: c.x, camY: c.y, camZ: c.z });
  const C = konteneryPylu(u);
  const krok = 23.7;
  const kroki = Math.ceil((2.2 * Math.max(C[0], C[1])) / krok);
  const idx = [];
  for (let i = 0; i < N && idx.length < 160; i += 61) idx.push(i);
  const poprz = idx.map((i) => { const m = drobinaSwiata(u, inst.data, i, c, tune); return { x: m.x, y: m.y, z: m.z, fade: m.fade }; });
  let skoki = 0;
  for (let k = 1; k <= kroki; k++) {
    c.x += krok; c.y += krok * 0.31;
    u = W({ camX: c.x, camY: c.y, camZ: c.z });
    for (let j = 0; j < idx.length; j++) {
      const m = drobinaSwiata(u, inst.data, idx[j], c, tune), p = poprz[j];
      const Cs = C[inst.data[idx[j] * DUST_INSTANCE_STRIDE + 7]];
      const dx = m.x - p.x, dy = m.y - p.y, dz = m.z - p.z;
      const ruch = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
      if (ruch > 1) {
        skoki++;
        for (const d of [dx, dy, dz]) assert.ok(Math.abs(d) < 0.05 || Math.abs(Math.abs(d) - Cs) < 0.05, `skok ${d} nie jest kontenerem ${Cs}`);
        assert.equal(p.fade, 0, 'przed zawinięciem drobina niewidoczna');
        assert.equal(m.fade, 0, 'po zawinięciu drobina niewidoczna');
      }
      p.x = m.x; p.y = m.y; p.z = m.z; p.fade = m.fade;
    }
  }
  assert.ok(skoki > 100, `próba bez zawinięć (${skoki})`);
});

test('smuga: długość z prędkości okrętu i czasu migawki, w spoczynku zero, sufit w ułamku wysokości kadru', () => {
  const f = 1 / Math.tan(25 * DEG);
  const P = KAM.przod, G = KAM.gora;
  const naOsi = (D, bok = 0) => ({ x: bok, y: P[1] * D, z: P[2] * D });
  // spoczynek — punkt, nie smuga
  const s0 = smugaDrobinyPx(W(), naOsi(4000), KAM);
  assert.ok(s0.widac && s0.Lraw === 0 && s0.L === 0);
  assert.ok(Math.abs(s0.x) < 1e-6 && Math.abs(s0.y) < 1e-6, 'drobina na osi widoku w środku kadru');
  // lot w prawo kadru (wschód): drobina jedzie w lewo, długość = v · migawka · f / głębia · pół wysokości
  for (const [v, D] of [[60, 1500], [643, 4000], [1440, 6000]]) {
    const u = W({ velX: v });
    const s = smugaDrobinyPx(u, naOsi(D), KAM);
    const wzor = v * tune.shutter * f / D * 450;
    assert.ok(Math.abs(s.Lraw - wzor) / wzor < 0.02, `v ${v}, D ${D}: ${s.Lraw} vs ${wzor}`);
    assert.ok(s.dx < -0.99, 'głowa po stronie, w którą drobina jedzie względem okrętu (przeciwnie do lotu)');
    assert.equal(s.L, Math.min(s.Lraw, u[4]));
  }
  // bliższa drobina — dłuższa smuga (prawdziwa paralaksa)
  const uB = W({ velX: 643 });
  assert.ok(smugaDrobinyPx(uB, naOsi(1000), KAM).Lraw > 3.5 * smugaDrobinyPx(uB, naOsi(4000), KAM).Lraw);
  // lot w górę kadru (północ) w pozie 40°: ruch w kadrze skrócony o cos, wzdłuż pionu
  const sN = smugaDrobinyPx(W({ velY: 643 }), naOsi(4000), KAM);
  assert.ok(Math.abs(sN.dx) < 1e-6 && sN.dy < -0.99);
  // pion (R / F): drobina jedzie w kadrze w dół, gdy okręt idzie w górę
  const sZ = smugaDrobinyPx(W({ velZ: 300 }), naOsi(4000), KAM);
  assert.ok(sZ.dy < -0.99 && sZ.Lraw > 0);
  // sufit: bliska drobina przy dużej prędkości — długość = streakMaxScreen × wysokość kadru (900 i 1440 px)
  for (const halfH of [450, 720]) {
    const u = W({ velX: 20000, halfH, halfW: halfH * 16 / 9 });
    const s = smugaDrobinyPx(u, naOsi(3000), KAM);
    assert.ok(s.Lraw > u[4], 'próba ponad sufitem');
    assert.ok(Math.abs(s.L - tune.streakMaxScreen * 2 * halfH) < 1e-3, `sufit ${s.L}`);
    assert.ok(Math.abs(u[6] - tune.speedScreen[0] * 2 * halfH) < 1e-3 && Math.abs(u[7] - tune.speedScreen[1] * 2 * halfH) < 1e-3, 'progi jasności w ułamkach kadru');
  }
  // ogon za bliską płaszczyzną pyłu — przycięty (bez NaN i bez smugi przez cały kadr)
  const sK = smugaDrobinyPx(W({ velY: P[1] * 40000, velZ: P[2] * 40000 }), { x: 5, y: P[1] * 20 + G[1] * 3, z: P[2] * 20 + G[2] * 3 }, KAM);
  assert.ok(Number.isFinite(sK.Lraw) && Number.isFinite(sK.x) && Number.isFinite(sK.y));
});

test('pudło rośnie z prędkością: prędkość w kadrze i ruch na klatkę mają sufit (hipercruise ×1, ×5, ×10 bez migania)', () => {
  assert.equal(odlegloscOdniesienia(tune, 5000, 0), 5000);
  assert.equal(odlegloscOdniesienia(tune, 5000, 643), 5000, 'lot bojowy nie zmienia pudła przy zwykłym zoomie');
  assert.equal(odlegloscOdniesienia(tune, 5000, 1440), 5000, 'dopalacz też nie');
  assert.ok(odlegloscOdniesienia(tune, 320, 1440) > 320, 'z bliska dopalacz już je powiększa');
  assert.ok(Number.isFinite(odlegloscOdniesienia(tune, NaN, Infinity)) || odlegloscOdniesienia(tune, NaN, 1e9) > 0);
  const f = 1 / Math.tan(25 * DEG), H = 900;
  let poprzC = 0;
  for (const v of [20000, 100000, 200000]) {
    const D = odlegloscOdniesienia(tune, 5000, v);
    assert.equal(D, v * tune.boxTime);
    // drobina w odległości odniesienia, ruch w poprzek osi widoku
    const pxNaS = v * f / D * (H / 2);
    assert.ok(Math.abs(pxNaS - f * (H / 2) / tune.boxTime) < 1e-6, 'prędkość w kadrze nie rośnie z prędkością okrętu');
    const u = W({ velX: v });
    const C = konteneryPylu(u);
    assert.ok(Math.max(C[0], C[1]) > poprzC, 'kontener rośnie z prędkością');
    poprzC = Math.max(C[0], C[1]);
    // ruch na klatkę 60 Hz < długość smugi: obraz ciągły, bez migania
    const s = smugaDrobinyPx(u, { x: 0, y: KAM.przod[1] * D, z: KAM.przod[2] * D }, KAM);
    assert.ok(pxNaS / 60 < s.L, `ruch na klatkę ${pxNaS / 60} px ≥ smuga ${s.L} px`);
    // okręt nie wypada z pudła w jednej klatce
    assert.ok(v / 60 < 0.1 * Math.min(C[0], C[1]));
  }
});

test('gęstość: w kadrze prawie stała przy każdym zoomie, rzadki ⊂ średni ⊂ gęsty (1 : 2 : 4)', () => {
  const licz = (odleglosc, gestosc, aspect = 16 / 9) => drobinyWKadrze(W({ odleglosc, gestosc, halfW: 450 * aspect }), inst.data, N, { ...KAM, aspect }, tune);
  const sumy = [];
  // zoom 3 … 0,02 (odległość kamery ~320 … 48 000 j.), także ułamkowe oktawy
  for (let d = 320; d <= 48000; d *= 1.37) sumy.push(licz(d, ulamekGestosci(tune, 'sredni')).suma);
  const lo = Math.min(...sumy), hi = Math.max(...sumy);
  assert.ok(lo > 40, `za rzadko: ${lo.toFixed(0)}`);
  assert.ok(hi < 400, `za gęsto: ${hi.toFixed(0)}`);
  assert.ok(hi / lo < 1.6, `gęstość skacze z zoomem: ${lo.toFixed(0)}…${hi.toFixed(0)}`);
  const r = licz(5000, ulamekGestosci(tune, 'rzadki')), s = licz(5000, ulamekGestosci(tune, 'sredni')), g = licz(5000, ulamekGestosci(tune, 'gesty'));
  assert.ok(r.liczba < s.liczba && s.liczba < g.liczba);
  assert.ok(Math.abs(s.suma / r.suma - 2) < 0.6 && Math.abs(g.suma / s.suma - 2) < 0.6, `${r.suma.toFixed(0)} / ${s.suma.toFixed(0)} / ${g.suma.toFixed(0)}`);
  // rzadki to podzbiór średniego: drobina widoczna w rzadkim jest widoczna w średnim w tym samym miejscu
  const uR = W({ gestosc: ulamekGestosci(tune, 'rzadki') }), uS = W({ gestosc: ulamekGestosci(tune, 'sredni') });
  const c = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < N; i += 3) {
    const a = drobinaSwiata(uR, inst.data, i, c, tune);
    if (!(a.fade > 0.05)) continue;
    const ax = a.x, af = a.fade;
    const b = drobinaSwiata(uS, inst.data, i, c, tune);
    assert.ok(b.fade >= af - 1e-6 && b.x === ax);
  }
  // szeroki ekran 32:9 — więcej drobin (szerszy kadr), nie pustka po bokach
  assert.ok(licz(5000, 0.5, 32 / 9).suma > 1.2 * s.suma);
  // gęstość 0 i widoczność 0 — nic
  assert.equal(licz(5000, 0).liczba, 0);
});

test('uniformy bez NaN przy skrajnych danych', () => {
  for (const v of W({ odleglosc: NaN, camX: NaN, velX: Infinity, gestosc: NaN, vis: NaN })) assert.ok(Number.isFinite(v));
  for (const v of W({ camX: 9.9e6, camY: -9.9e6, camZ: -1000, odleglosc: 2, velZ: -1e7 })) assert.ok(Number.isFinite(v));
});

test('widoczność z napędu: lot, dopalacz i hipercruise — pełna; ładowanie skoku gasi, skok — zero; wyjście oddaje pył', () => {
  const idle = { warp: { state: 'idle', charge: 0, chargeTime: 0.8 } };
  assert.equal(celWidocznosci(tune, null, 0), 1);
  assert.equal(celWidocznosci(tune, idle, 643), 1);
  assert.equal(celWidocznosci(tune, idle, 1440), 1);
  assert.equal(celWidocznosci(tune, idle, 20000), 1, 'hipercruise Mk I');
  assert.equal(celWidocznosci(tune, idle, 200000, 10), 1, 'hipercruise w podglądzie skali ×10');
  assert.equal(celWidocznosci(tune, idle, 200000, 1), 0, 'ta sama prędkość w skali ×1 to już skok');
  assert.equal(celWidocznosci(tune, { warp: { state: 'active', charge: 0.8, chargeTime: 0.8 } }, 500), 0);
  const lad = (c) => celWidocznosci(tune, { warp: { state: 'charging', charge: c, chargeTime: 0.8 } }, 300);
  assert.equal(lad(0), 1);
  assert.ok(lad(0.4) > 0.4 && lad(0.4) < 0.6);
  assert.equal(lad(0.8), 0);
  // rampa wyjścia: stan idle, prędkość spada — pył wraca płynnie
  let p = 0;
  for (const v of [175000, 100000, 80000, 60000, 45000, 2000]) { const k = celWidocznosci(tune, idle, v); assert.ok(k >= p); p = k; }
  assert.equal(p, 1);
  // wygładzenie: bez skoku, dochodzi do celu, pauza klatki (dt = 0) nic nie zmienia
  let vis = 1, maxSkok = 0;
  for (let i = 0; i < 240; i++) { const n = krokWidocznosci(vis, 0, 1 / 60, tune.visTau); maxSkok = Math.max(maxSkok, vis - n); vis = n; }
  assert.equal(vis, 0);
  assert.ok(maxSkok < 0.08, `skok widoczności ${maxSkok}`);
  assert.equal(krokWidocznosci(0.4, 1, 0, tune.visTau), 0.4);
  assert.equal(krokWidocznosci(0.4, 1, 1 / 60, 0), 1);
});

test('przełączniki w grze: wpisy w kształcie rejestru (id, opcje, domyślna z opcji, tryb na żywo)', () => {
  for (const w of [PRZELACZNIK_PYLU, PRZELACZNIK_GESTOSCI_PYLU]) {
    assert.match(w.id, /^[A-Za-z][A-Za-z0-9_.-]*$/);
    assert.ok(w.nazwa && w.opis);
    assert.ok(w.opcje.length >= 2);
    assert.equal(new Set(w.opcje.map((o) => String(o.wartosc))).size, w.opcje.length);
    assert.ok(w.opcje.some((o) => o.wartosc === w.domyslna));
    assert.equal(w.tryb, 'naZywo');
  }
  assert.notEqual(PRZELACZNIK_PYLU.id, PRZELACZNIK_GESTOSCI_PYLU.id);
  assert.deepEqual(PRZELACZNIK_GESTOSCI_PYLU.opcje.map((o) => o.wartosc), GESTOSCI_PYLU);
  assert.equal(PRZELACZNIK_PYLU.domyslna, PYL_DOMYSLNIE.wlaczony ? 'wlaczony' : 'wylaczony');
  assert.equal(PRZELACZNIK_GESTOSCI_PYLU.domyslna, PYL_DOMYSLNIE.gestosc);
});

test('bez nowej gry nic się nie zmienia: obraz pyłu świata importuje tylko moduł gry, moduł — tylko lista modułów', () => {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const pliki = [];
  const idz = (k) => {
    for (const n of readdirSync(k)) {
      const p = join(k, n);
      if (statSync(p).isDirectory()) idz(p);
      else if (/\.(js|mjs|html)$/.test(n)) pliki.push(p);
    }
  };
  for (const k of ['src', 'dema']) idz(join(repo, k));
  for (const n of readdirSync(repo)) if (/\.html$/.test(n)) pliki.push(join(repo, n));
  const kto = (wzor) => pliki.filter((p) => wzor.test(readFileSync(p, 'utf8'))).map((p) => p.slice(repo.length).replace(/\\/g, '/').replace(/^\//, '')).sort();
  assert.deepEqual(kto(/from\s+['"][^'"]*pylSwiata3D\.js['"]/), ['src/gra/pyl/modul.js']);
  assert.deepEqual(kto(/from\s+['"][^'"]*pyl\/modul\.js['"]/), ['src/gra/moduly.js']);
  // logika i obraz pyłu bez losowości gry i bez odczytu okna / stanu gry
  for (const f of ['src/3d/dust/pylSwiata.js', 'src/3d/dust/pylSwiata3D.js', 'src/gra/pyl/stanPylu.js', 'src/gra/pyl/modul.js']) {
    const s = readFileSync(join(repo, f), 'utf8');
    assert.doesNotMatch(s, /Math\.random|performance\.now|localStorage|location\.search/, f);
    if (f.startsWith('src/3d/')) assert.doesNotMatch(s, /\bwindow\.|\bdocument\.|GameState|src\/game|\.\.\/\.\.\/game\//, f);
  }
});

test('obraz i moduł gry: jedna siatka w passie gry, krok efektów, rozgrzewka kamerą perspektywy, smuga z okrętu (nie z kamery), WGSL w Node', async () => {
  globalThis.window = globalThis.window || {};
  globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { PylSwiata3D } = await import('../src/3d/dust/pylSwiata3D.js');
  const { SpaceDust3D, DUST_MESH } = await import('../src/3d/dust/spaceDust3D.js');
  const { LightGrid } = await import('../src/3d/fx/lightGrid.js');
  const { modulPylu } = await import('../src/gra/pyl/modul.js');
  Core3D.isInitialized = true;
  Core3D.scene = new THREE.Scene();
  Core3D.fx = Core3D.fx || { grid: new LightGrid({ name: 'fxGrid' }) };
  if (!Core3D.fx.grid) Core3D.fx.grid = new LightGrid({ name: 'fxGrid' });
  const warm = [], kroki = [], hooks = [];
  let rozgrzane = null;
  Core3D.warmup = { add: (e) => { warm.push(e); return { promise: new Promise((ok) => { rozgrzane = ok; }) }; } };
  Core3D.addFxStep = (s) => { kroki.push(s); return s; };
  Core3D.addPassHook = (name, fn) => hooks.push([name, fn]);
  Core3D.composerTarget = { width: 1600, height: 900 };

  // moduł gry z rejestrem przełączników (atrapa w kształcie `src/gra/przelaczniki.js`)
  const wpisy = new Map();
  const rejestr = {
    dodaj(w) { wpisy.set(w.id, { w, v: w.domyslna }); return w.domyslna; },
    ma: (id) => wpisy.has(id),
    wartosc: (id) => wpisy.get(id).v,
    ustaw(id, v) { const r = wpisy.get(id); if (!r.w.opcje.some((o) => o.wartosc === v)) return false; const p = r.v; r.v = v; if (p !== v) r.w.przyZmianie(v, p); return true; }
  };
  const cialo = { vel: { x: 0, y: 0, z: 0 } };
  const bledy = [];
  const ctx = {
    przelaczniki: rejestr, zglos: (t) => bledy.push(t), uklad: { skalaOrbit: 1 },
    fiz: { gracz: { model: { bodies: [cialo] } }, napedStan: { warp: { state: 'idle', charge: 0, chargeTime: 0.8 } } },
    kam: { cam: null }
  };
  await modulPylu.start(ctx);
  assert.deepEqual(bledy, []);
  assert.deepEqual([...wpisy.keys()], ['pyl', 'pylGestosc'], 'moduł rejestruje oba przełączniki');
  assert.equal(modulPylu.wlaczony, true);
  assert.equal(modulPylu.gestosc, 'sredni');

  const mesh = PylSwiata3D.mesh;
  assert.ok(mesh);
  assert.equal(mesh.layers.mask, 1 << DUST_MESH.free.layer, 'pass gry (warstwa 0)');
  assert.equal(mesh.frustumCulled, false);
  assert.deepEqual([mesh.position.x, mesh.position.y, mesh.position.z], [0, 0, 0], 'siatka w zerze — bez dużych liczb w macierzy');
  const m = mesh.material;
  assert.equal(m.blending, THREE.CustomBlending);
  assert.equal(m.blendSrc, THREE.OneFactor);
  assert.equal(m.blendDst, THREE.OneFactor);
  assert.equal(m.depthWrite, false);
  assert.equal(m.depthTest, true, 'wspólna głębia — okręty i kule zasłaniają pył');
  assert.equal(m.forceSinglePass, true);
  assert.equal(kroki.length, 1);
  assert.equal(kroki[0].name, 'pylSwiata');
  assert.equal(hooks.length, 0, 'bez haka passa — krok efektów');
  assert.equal(warm.length, 1);
  assert.equal(warm[0].objects(), mesh);
  assert.equal(warm[0].ortho, false, 'rozgrzewka kamerą perspektywy');

  // klatka: kamera gry w pozie zablokowanej, okręt stoi
  const cam = { position: { x: 6013169, y: -4734110 - 3214, z: 3830 }, odleglosc: 5000, prawo: KAM.prawo, gora: KAM.gora, przod: KAM.przod, fov: 50, aspect: 16 / 9 };
  ctx.kam.cam = cam;
  const t = { cam, dtK: 1 / 60, dtGry: 1 / 60 };
  const klatka = (n = 1) => { for (let i = 0; i < n; i++) { modulPylu.przedRenderem(ctx, t); kroki[0].update({}); } };
  klatka(90);
  assert.equal(mesh.visible, false, 'przed końcem rozgrzewki siatka się nie rysuje (zero pipeline\'ów w klatce)');
  rozgrzane(true);
  await Promise.resolve(); await Promise.resolve();
  klatka();
  assert.equal(mesh.visible, true);
  assert.equal(PylSwiata3D.stats.rysuje, true);
  const A = PylSwiata3D.uniforms.array;
  assert.ok(A[3].w > 0.99, 'widoczność');
  assert.deepEqual([A[4].x, A[4].y, A[4].z], [0, 0, 0], 'okręt stoi — prędkość smug 0');
  assert.equal(A[5].x, 0, 'bez stożków dysz (okręty szkieletu nie zgłaszają dysz)');
  // OBRÓT I PRZESUW KAMERY przy stojącym okręcie: kamera jedzie 4000 j/s po orbicie — smug nie ma
  for (let i = 0; i < 30; i++) { cam.position.x += 4000 / 60; cam.position.z += 900 / 60; klatka(); }
  assert.deepEqual([A[4].x, A[4].y, A[4].z], [0, 0, 0], 'ruch samej kamery nie robi smug');
  assert.equal(PylSwiata3D.wKadrze(cam).smugaMax, 0);
  // okręt leci 643 j/s na wschód — prędkość smug z okrętu
  cialo.vel.x = 643; cialo.vel.z = 12;
  klatka();
  assert.deepEqual([A[4].x, A[4].y, A[4].z], [643, 0, 12]);
  const k1 = PylSwiata3D.wKadrze(cam);
  assert.ok(k1.liczba > 30 && k1.smugaSrednia > 1, JSON.stringify(k1));
  // gęstość z przełącznika
  const sr = PylSwiata3D.wKadrze(cam).suma;
  rejestr.ustaw('pylGestosc', 'gesty'); klatka();
  assert.equal(modulPylu.gestosc, 'gesty');
  assert.ok(PylSwiata3D.wKadrze(cam).suma > 1.5 * sr);
  rejestr.ustaw('pylGestosc', 'sredni');
  // skok warp: ładowanie gasi płynnie, w skoku siatka się nie rysuje
  const w = ctx.fiz.napedStan.warp;
  w.state = 'charging';
  let poprz = modulPylu.vis;
  for (let i = 0; i < 48; i++) { w.charge = Math.min(0.8, (i + 1) / 60); klatka(); assert.ok(modulPylu.vis <= poprz + 1e-9 && poprz - modulPylu.vis < 0.08); poprz = modulPylu.vis; }
  w.state = 'active'; cialo.vel.x = 175000;
  klatka(180);
  assert.equal(modulPylu.vis, 0);
  assert.equal(mesh.visible, false, 'w skoku pył zgaszony');
  // wyjście ze skoku: pył wraca
  w.state = 'idle'; w.charge = 0; cialo.vel.x = 1900;
  klatka(180);
  assert.equal(modulPylu.vis, 1);
  assert.equal(mesh.visible, true);
  // przełącznik „wyłączony” — płynnie do zera, siatka znika; hak narzędzi `odRazu`
  rejestr.ustaw('pyl', 'wylaczony');
  assert.equal(modulPylu.wlaczony, false);
  klatka(); assert.ok(modulPylu.vis > 0.5 && modulPylu.vis < 1);
  klatka(240);
  assert.equal(mesh.visible, false);
  const hak = modulPylu.hak(ctx);
  assert.equal(hak.ustaw({ wlaczony: true, odRazu: true }).widocznosc, 1);
  assert.equal(wpisy.get('pyl').v, 'wlaczony', 'hak narzędzi zmienia wybór przez rejestr');
  klatka();
  assert.equal(hak.stan().rysuje, true);
  // pauza (dt gry 0): czas migotania stoi
  const czas = PylSwiata3D._czas;
  t.dtGry = 0; klatka(5);
  assert.equal(PylSwiata3D._czas, czas);

  // WGSL: własna nazwa tablicy uniformów, siatka świateł, głębia przycięta (graf starej gry bez zmian)
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const buduj = (siatka) => {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = siatka.material; b.scene = Core3D.scene; b.camera = new THREE.PerspectiveCamera(); b.context.material = siatka.material;
    b.build();
    return b;
  };
  const b = buduj(mesh);
  assert.match(b.vertexShader, /fn main/);
  assert.match(b.fragmentShader, /fn main/);
  assert.match(b.vertexShader, /pylSwiata\b/);
  assert.match(b.vertexShader, /fxGridIndex|fxGridLights/, 'siatka świateł czytana w wierzchołkach');
  const wejscia = ((b.vertexShader.match(/fn main\s*\(([\s\S]*?)\)\s*->/) || ['', ''])[1].match(/@location\( ?\d+ ?\)/g) || []).length;
  assert.ok(wejscia <= 3, `${wejscia} atrybutów wierzchołka`);
  // pył kamer 3D starej gry: ten sam graf bez przycięcia głębi (jedno `clamp(` mniej) — opcja niczego w nim nie zmienia
  assert.equal(SpaceDust3D.init(), true);
  const stary = buduj(SpaceDust3D.meshes.free);
  const ile = (s) => (s.match(/clamp\(/g) || []).length;
  assert.equal(ile(b.vertexShader), ile(stary.vertexShader) + 1, 'przycięcie głębi tylko w pyle nowej gry');
  assert.match(stary.vertexShader, /spaceDust3d\b/);
  SpaceDust3D.dispose();
  PylSwiata3D.dispose();
  assert.equal(PylSwiata3D.mesh, null);
});
