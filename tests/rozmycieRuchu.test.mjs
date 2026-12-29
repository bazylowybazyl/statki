// ROZMYCIE RUCHU przy ogromnych prędkościach (nowa gra; src/3d/rozmycie/, src/gra/rozmycie/, reguła `rozmycie-ruchu`):
// długość smugi z prędkości i migawki (bez historii klatek), próg i narastanie, sufit, prostokąt pudła na ekranie, wspólna
// lista brył, WGSL kerneli i nakładki zbudowany w Node bez GPU (głębia MSAA, alfa nietknięta), przełącznik F2 z presetem.
// node --test tests/rozmycieRuchu.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
const THREE = await import('three/webgpu');
const { zbudujRozmycie, ODSTEP_MAX, BRYL_MAX, NR_W_KLASIE, grzebien } = await import('../src/3d/rozmycie/rozmycieRuchuTSL.js');
const { ROZMYCIE, RozmycieRuchu, drogaPx, prostokat, udzialPredkosci } = await import('../src/3d/rozmycie/rozmycieRuchu.js');
const { PRZELACZNIK_ROZMYCIA, SILA_ROZMYCIA, domyslneRozmycie, modulRozmycia } = await import('../src/gra/rozmycie/modul.js');
const { GFX_PRESETS, GFX_STORAGE_KEY, loadGfxSettings } = await import('../src/game/graphicsQuality.js');
const { utworzRejestr } = await import('../src/gra/przelaczniki.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;
const cel = (samples) => { const rt = new THREE.RenderTarget(64, 32, { type: THREE.HalfFloatType, samples }); rt.depthTexture = new THREE.DepthTexture(64, 32); return rt; };
const nowe = (samples = 4) => { const rt = cel(samples); return new RozmycieRuchu({ scena: rt.texture, glebia: rt.depthTexture }); };
const kamera = (x = 0, y = 0, z = 0) => {
  const c = new THREE.PerspectiveCamera(50, 32 / 9, 300, 9e7);
  c.position.set(x, y, z); c.lookAt(x + 1000, y, z - 200); c.up.set(0, 0, 1); c.lookAt(x + 1000, y, z - 200);
  c.updateMatrixWorld(true);
  return c;
};

test('próg: zwykła walka i dopalacz bez rozmycia, dalej narasta płynnie i nigdy nie spada', () => {
  assert.equal(udzialPredkosci(0), 0);
  assert.equal(udzialPredkosci(1440), 0, 'dopalacz Atlasa');
  assert.equal(udzialPredkosci(2 * 1440), 0, 'dwa okręty na dopalaczu lecące na siebie');
  assert.equal(udzialPredkosci(ROZMYCIE.od), 0);
  assert.equal(udzialPredkosci(30000), 1);
  let p = 0, skok = 0;
  for (let v = 0; v <= 40000; v += 10) { const u = udzialPredkosci(v); assert.ok(u >= p); skok = Math.max(skok, u - p); p = u; }
  assert.ok(skok < 0.003, 'bez skoku');
  // nisko nad gruntem: zwykły lot (507) bez rozmycia, dopalacz już z nim
  const R = nowe(); R.sila = 1; R.nisko = true;
  R.zacznij(); R.gracz(507, 0, 0); assert.equal(R.czynne(), false);
  R.zacznij(); R.gracz(1137, 0, 0); assert.equal(R.czynne(), true); assert.equal(R.stat.udzial, 1);
});

test('bez ruchu ponad próg klatka jest nieczynna; sama szybka bryła przy stojącym graczu ją budzi, bryła gracza — nie', () => {
  const R = nowe();
  R.sila = 1;
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  R.zacznij(); R.gracz(500, 0, 0); R.bryla(0, 0, 0, I, 1, 1, 1, 900, 0, 0);
  assert.equal(R.czynne(), false);
  R.zacznij(); R.gracz(0, 0, 0); R.bryla(0, 0, 0, I, 1, 1, 1, -28000, 0, 0);
  assert.equal(R.czynne(), true);
  R.zacznij(); R.gracz(0, 0, 0); R.bryla(0, 0, 0, I, 1, 1, 1, -28000, 0, 0, true);
  assert.equal(R.czynne(), false);
  R.zacznij(); R.gracz(30000, 0, 0);
  assert.equal(R.czynne(), true);
  R.zacznij(); R.gracz(30000, 0, 0);
  R.zgaszone = true; assert.equal(R.czynne(), false, 'skok warpa');
  R.zgaszone = false; R.sila = 0; assert.equal(R.czynne(), false, 'wyłączone w F2');
});

test('droga na ekranie: to samo co różnica rzutów punktu na początku i na końcu migawki, ku punktowi zbiegu', () => {
  const H = 1440, tg = Math.tan(25 * Math.PI / 180), px = H / 2 / tg;
  // lot w głąb kadru 30 km/s, migawka 1/120 s — świat jedzie ku kamerze 250 j.
  const D = [0, 0, 250], Z = 5000, t = [0.3, -0.2];
  const d = drogaPx(t[0], t[1], Z, ...D, px, 1e9);
  const rzut = (s) => { const z = Z - D[2] * s; return [t[0] * Z / z * px, -(t[1] * Z / z * px)]; };
  const a = rzut(-0.5), b = rzut(0.5);
  assert.ok(Math.abs(b[0] - a[0] - d[0]) < 0.02 * Math.abs(d[0]) && Math.abs(b[1] - a[1] - d[1]) < 0.02 * Math.abs(d[1]));
  assert.ok(d[0] > 0 && d[1] > 0, 'od środka kadru na zewnątrz (y ekranu w dół)');
  // 350 km dalej (planeta) — poniżej półtora piksela
  assert.ok(Math.hypot(...drogaPx(t[0], t[1], 350000, 250, 0, 0, px, 1e9)) < 1.5);
  // sufit miękki i monotoniczny
  let p = 0;
  for (let v = 1; v < 5e5; v *= 1.3) { const L = Math.hypot(...drogaPx(0, 0, 3000, v, 0, 0, px, 432)); assert.ok(L > p && L < 432); p = L; }
});

test('uniformy: kamera przy 26 mln j. daje małe liczby, droga świata = −prędkość × migawka w osiach widoku', () => {
  const R = nowe(), c = kamera(7.2e6, -26406883, 860);
  R.sila = 1; R.zacznij(); R.gracz(30000, 0, 0);
  R.bryla(7.2e6 + 3000, -26406883, 300, [1, 0, 0, 0, 1, 0, 0, 0, 1], 850, 300, 190, 30000, 0, 0, true);
  R.bryla(7.2e6 + 6000, -26406883 + 1550, 300, [-1, 0, 0, 0, -1, 0, 0, 0, 1], 220, 90, 60, -28000, 0, 0);
  R.bryla(7.2e6 - 50000, -26406883, 0, [1, 0, 0, 0, 1, 0, 0, 0, 1], 200, 200, 200, 0, 0, 0);
  R.ustaw(c, 5120, 1440);
  const U = R.k.U, D = U.droga.value;
  assert.ok(Math.abs(Math.hypot(D.x, D.y, D.z) - 250) < 1e-6);
  assert.ok(D.z > 0, 'lot w głąb kadru — świat jedzie ku kamerze (+Z widoku)');
  assert.equal(U.liczba.value, 2, 'bryła za kamerą odpada');
  const B = R.k.bryly.array;
  assert.equal(B[0].w, 1); assert.equal(Math.hypot(B[4].x, B[4].y, B[4].z), 0, 'okręt gracza stoi');
  assert.ok(Math.abs(Math.hypot(B[9].x, B[9].y, B[9].z) - 58000 / 120) < 1e-6, 'z przeciwka — suma prędkości');
  for (const v of B.slice(0, 10)) for (const s of [v.x, v.y, v.z]) assert.ok(Math.abs(s) < 1e5);
  // statek lecący równo z graczem — droga zero (ostry), choć nie jest „ostry” z klasy
  R.zacznij(); R.gracz(30000, 0, 0); R.bryla(7.2e6 + 6000, -26406883, 300, [1, 0, 0, 0, 1, 0, 0, 0, 1], 1, 1, 1, 30000, 0, 0); R.ustaw(c, 5120, 1440);
  assert.equal(Math.hypot(B[4].x, B[4].y, B[4].z), 0);
});

test('wynik nie zależy od częstotliwości klatek ani od poprzedniej klatki (teleport, przesunięty początek, pauza)', () => {
  const stan = (R) => JSON.stringify([R.k.U.droga.value, R.k.U.par.value, R.k.U.rzut.value]);
  const klatka = (R, x) => { R.zacznij(); R.gracz(30000, 0, 0); R.czynne(); R.ustaw(kamera(x, 0, 500), 1920, 1080); return stan(R); };
  const A = nowe(), B = nowe();
  A.sila = B.sila = 1;
  let a, b;
  for (let i = 0; i < 4; i++) a = klatka(A, i * 500);       // 60 kl./s
  for (let i = 0; i < 16; i++) b = klatka(B, i * 125);      // 240 kl./s
  assert.equal(a, b);
  assert.equal(klatka(A, 5e6), a, 'teleport o 5 mln j. bez śladu');
  const src = read('src/3d/rozmycie/rozmycieRuchu.js') + read('src/gra/rozmycie/modul.js');
  assert.doesNotMatch(src, /\bdtK\b|\bdtGry\b|frameNowMs|performance\.now/, 'żadnego czasu klatki w obliczeniu');
});

test('prostokąt pudła: obejmuje wszystkie narożniki, pudło przy oku bierze cały kadr, za kamerą odpada', () => {
  const out = new THREE.Vector4(), osie = (h) => [h, 0, 0, 0, h, 0, 0, 0, h];
  assert.equal(prostokat({ x: 0, y: 0, z: -1000 }, osie(100), 1, 1, 10, 1000, 1000, out), true);
  assert.ok(out.x < 445 && out.x > 440 && out.z > 555 && out.z < 560);
  assert.equal(prostokat({ x: 0, y: 0, z: -50 }, osie(100), 1, 1, 10, 1000, 1000, out), true);
  assert.deepEqual(out.toArray(), [0, 0, 1000, 1000]);
  assert.equal(prostokat({ x: 0, y: 0, z: 5000 }, osie(100), 1, 1, 10, 1000, 1000, out), false);
  assert.equal(prostokat({ x: 9000, y: 0, z: -1000 }, osie(100), 1, 1, 10, 1000, 1000, out), false);
});

test('grzebień razy nakładka: każdy piksel drogi dokładnie raz, suma wag = długość drogi, odczytów ~1,6√L', () => {
  for (const Lm of [1, 3, 8, 40.5, 120, 311.2, 648]) {
    const { M, K, wagi } = grzebien(Lm), traf = new Map();
    for (let k = -K; k <= K; k++) for (let j = 0; j < M; j++) { const x = k * M + j - M / 2; traf.set(x, (traf.get(x) || 0) + 1); }
    for (const [x, n] of traf) assert.equal(n, 1, `L ${Lm}: piksel ${x} trafiony ${n} razy`);
    assert.equal(traf.size, (2 * K + 1) * M, 'bez dziur');
    assert.ok(Math.abs(wagi.reduce((a, b) => a + b, 0) * M - Lm) < 1e-9 || Lm < M, `L ${Lm}: suma wag`);
    assert.ok(M % 2 === 0 && (wagi.length + M / 2 <= 1.6 * Math.sqrt(Lm) + 4 || M === ODSTEP_MAX));
  }
});

test('WGSL: głębia wielopróbkowa, kernele i nakładka się budują, alfa celu sceny zostaje, bez pow()', () => {
  for (const samples of [4, 0]) {
    const rt = cel(samples), k = zbudujRozmycie({ scena: rt.texture, glebia: rt.depthTexture });
    const kod = k.kernele.map((w) => { const b = renderer.backend.createNodeBuilder(w, renderer); b.build(); return b.computeShader; });
    assert.equal(kod.length, 6);
    assert.match(kod[1], samples ? /texture_depth_multisampled_2d/ : /texture_depth_2d/);
    for (const s of kod) { assert.match(s, /@workgroup_size\( 8, 8, 1 \)/); assert.doesNotMatch(s, /\bpow\s*\(/); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(), k.mat), b = renderer.backend.createNodeBuilder(m, renderer);
    b.material = k.mat; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = k.mat; b.build();
    assert.match(b.fragmentShader, /discard;/);
    assert.equal(k.mat.blending, THREE.NoBlending);
    assert.match(b.fragmentShader, /output\.color = vec4<f32>\([^;]*, nodeVar\d+\.w \);/, 'alfa ze sceny (znaczniki Słońca)');
    assert.equal(k.mat.depthTest, false); assert.equal(k.mat.depthWrite, false);
  }
});

test('Core3D: rozmycie tylko w jednym świecie, kernele i nakładka w rozgrzewce, zwykła klatka idzie dawną ścieżką', () => {
  const s = read('src/3d/core3d.js');
  assert.match(s, /this\.rozmycie = this\.jedenSwiat === true \? new RozmycieRuchu/);
  assert.match(s, /w\.run\('Core3D: rozmycie ruchu \(compute\)'/);
  assert.match(s, /w\.add\(\{ name: 'Core3D: rozmycie ruchu \(nakładka\)'/);
  assert.match(s, /else if \(smugaRuchu && \(pass === this\.renderPassOrtho \|\| pass === this\.renderPassFg\)\)/);
  assert.match(s, /renderer\.setRenderObjectFunction\(null\);\n\s+renderer\.opaque = true;/, 'stan renderera wraca także przy błędzie');
});

test('klej gry: tarcze czterech największych ciał ostre, grunt pod niskim lotem nie; okręty z prędkością, gracz ostry; skok gasi', () => {
  const R = nowe(), M = modulRozmycia, I = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const okret = (vx, x = 0) => ({ d: { obrys: { x0: -800, x1: 900, y0: -300, y1: 300, z0: -120, z1: 250 } }, rama: { pos: [x, 0, 6], R: I }, okret: { model: { bodies: [{ vel: { x: vx, y: 0, z: 0 } }] } } });
  const gracz = okret(30000), obok = okret(-28000, 4000);
  // tarcze klatki: planeta z kul drugi raz (pomijana) i księżyc, którego w kulach nie ma
  const tarcze = new Float32Array([7e6, -26e6 - 6e6, 5.675e6, 1, 7e6 + 2e5, -26e6, 5e4, 1]);
  const ctx = { Core3D: { rozmycie: R, shaftDiscs: tarcze, shaftDiscCount: 2 }, u: { X: 7e6, Y: -26e6 }, rozmycieRuchu: { bryly: new Set() },
    fiz: { napedStan: { tryb: 'bojowy' }, atmosfera: null, gracz: gracz.okret }, okr3d: { obrazy: [obok, gracz], obrazGracza: () => gracz },
    kam: { cam: { position: { x: 7e6, y: -26e6, z: 1500 } } },
    kule: [{ x: 7e6, y: 60e6, R: 9e5 }, { x: 7e6, y: 26e6 + 6e6, R: 5.675e6 }, { x: 7e6 + 9e6, y: 26e6, R: 7e4 }, { x: 7e6 - 5e6, y: 26e6, R: 6e4 }, { x: 0, y: 0, R: 100 }, { x: 7e6, y: 26e6 + 40e6, R: 2e6 }] };
  M.sila = 1; M.podglad = null;
  ctx.rozmycieRuchu.bryly.add((r) => r.bryla(7e6, -26e6, -300, I, 950, 450, 100, 30000, 0, 0, true));
  M.przedRenderem(ctx, {});
  const promienie = [0, 1, 2, 3].map((i) => R.daneCial[i * 4 + 3]);
  assert.equal(R.nCial, 4);
  assert.ok(promienie[0] > 5.67e6 && promienie[0] < 5.71e6, 'największe pierwsze');
  assert.ok(!promienie.some((r) => r < 1000), 'najdrobniejsze odpada');
  assert.equal(promienie.filter((r) => r > 5e6).length, 1, 'planeta raz');
  assert.ok(promienie.some((r) => Math.abs(r - 5e4 * 1.004 - 100) < 1), 'księżyc z tarcz klatki');
  assert.equal(R.n, 3); assert.equal(R.dane[18], 1, 'gracz pierwszy i ostry'); assert.equal(R.dane[19 + 15], -28000); assert.equal(R.dane[2 * 19 + 18], 1, 'platforma zgłoszona z zewnątrz');
  assert.equal(R.czynne(), true); assert.equal(R.nisko, false);
  // 10 km nad gruntem dużej planety: jej tarcza schodzi z listy, progi lotu nad gruntem
  ctx.kule[1].y = 26e6 + 5.675e6 + 1e4; ctx.fiz.atmosfera = { nad: 9000 };
  M.przedRenderem(ctx, {});
  assert.equal(R.nisko, true);
  assert.ok(![0, 1, 2, 3].slice(0, R.nCial).some((i) => R.daneCial[i * 4 + 3] > 5e6));
  ctx.fiz.napedStan.tryb = 'warp'; M.przedRenderem(ctx, {});
  assert.equal(R.czynne(), false); assert.equal(R.n, 0);
});

test('F2: wyłączone / umiarkowane / mocne, domyślnie umiarkowane; najniższy preset startuje wyłączony, wybór gracza wygrywa', () => {
  assert.deepEqual(PRZELACZNIK_ROZMYCIA.opcje.map((o) => o.wartosc), ['wylaczone', 'umiarkowane', 'mocne']);
  assert.equal(PRZELACZNIK_ROZMYCIA.tryb, 'naZywo');
  assert.ok(SILA_ROZMYCIA.wylaczone === 0 && SILA_ROZMYCIA.umiarkowane === 1 && SILA_ROZMYCIA.mocne > 1);
  const mag = (o) => ({ getItem: (k) => o[k] ?? null, setItem(k, v) { o[k] = v; } });
  assert.equal(domyslneRozmycie('', mag({})), 'umiarkowane');
  assert.equal(domyslneRozmycie('?grafika=niska', mag({})), 'wylaczone');
  assert.equal(domyslneRozmycie('', mag({ [GFX_STORAGE_KEY]: JSON.stringify(GFX_PRESETS.low) })), 'wylaczone');
  // zapis Niskiej sprzed rozmycia (bez pola)
  const { motionBlur, ...stara } = GFX_PRESETS.low;
  assert.equal(motionBlur, 'off');
  assert.equal(loadGfxSettings(mag({ [GFX_STORAGE_KEY]: JSON.stringify(stara) })).motionBlur, 'off');
  const R = utworzRejestr({ magazyn: mag({ 'hullfall.gra.przelaczniki': JSON.stringify({ rozmycieRuchu: 'mocne' }) }) });
  assert.equal(R.dodaj({ ...PRZELACZNIK_ROZMYCIA, domyslna: 'wylaczone' }), 'mocne');
});

test('linia równoległa do jazdy: kierunek smugi zależy od miejsca na ekranie, nie od głębi, i biegnie wzdłuż linii', () => {
  // szyna pod okrętem: punkty o tym samym boku i wysokości, coraz dalej; kamera pochylona, więc droga ma wszystkie trzy składowe
  const D = [12, -90, 230], n = Math.hypot(...D), px = 1000, sufit = 1e9;
  for (const [bx, by] of [[-300, -500], [40, -700], [900, -400]]) {
    const P = [0, 1].map((i) => { const Z = -(-2500 + i * 700 * D[2] / n); return [(bx + i * 700 * D[0] / n) / Z, (by + i * 700 * D[1] / n) / Z, Z]; });
    const L = [(P[1][0] - P[0][0]), -(P[1][1] - P[0][1])], l = Math.hypot(...L);
    for (const mnoznikZ of [1, 0.4, 5]) {
      const v = drogaPx(P[0][0], P[0][1], P[0][2] * mnoznikZ, ...D, px, sufit), d = Math.hypot(...v);
      assert.ok(Math.abs(v[0] * L[1] - v[1] * L[0]) / (d * l) < 1e-9, `odchyłka od linii przy głębi × ${mnoznikZ}`);
    }
  }
});

test('kierunek z piksela, nie z kafla: smuga i nakładka czytają drogę ruchu, a numer bryły mieści się w klasie piksela', () => {
  const rt = cel(4), k = zbudujRozmycie({ scena: rt.texture, glebia: rt.depthTexture });
  const b = renderer.backend.createNodeBuilder(k.kernele[5], renderer); b.build();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(), k.mat), f = renderer.backend.createNodeBuilder(m, renderer);
  f.material = k.mat; f.scene = new THREE.Scene(); f.camera = new THREE.PerspectiveCamera(); f.context.material = k.mat; f.build();
  // tablica brył (droga bryły) musi być związana w obu etapach, które smużą
  for (const s of [b.computeShader, f.fragmentShader]) assert.match(s, /array<\s*vec4<f32>,\s*160\s*>/);
  // numer 1–32 przechodzi przez połówkową alfę wektorów w obu klasach brył i nie przeskakuje progów klas 0,2 i 0,5
  const { toHalfFloat, fromHalfFloat } = THREE.DataUtils;
  for (const klasa of [0.1, 0.4]) for (let nr = 1; nr <= BRYL_MAX; nr++) {
    const w = fromHalfFloat(toHalfFloat(klasa + nr / NR_W_KLASIE));
    assert.equal(w > 0.2, klasa > 0.2); assert.ok(w < 0.5);
    assert.equal(Math.floor(Math.max(w - (w > 0.2 ? 0.4 : 0.1), 0) * NR_W_KLASIE + 0.5), nr);
  }
});
