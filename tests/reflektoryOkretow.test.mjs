// Reflektory, reflektor dziobowy i lampy nawigacyjne okrętów nowej gry (src/3d/snopy/, src/gra/reflektory/, 2026-12-24): wybór
// okrętów, gaszenie, poza z wysokością i przechyłem, kąt lampy, miejsca na modelach, prawdziwy WGSL snopu i poświat liczony
// w Node (kamera perspektywy, duże współrzędne, oko w snopie), brak alokacji w klatce.
// node --test tests/reflektoryOkretow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const THREE = await import('three/webgpu');
const obcinanie = THREE.NodeMaterial.prototype.setupHardwareClipping;
const { LightGrid, LIGHT_FLOATS, OMNI, addShipLights } = await import('../src/3d/fx/lightGrid.js');
const { Core3D } = await import('../src/3d/core3d.js');
THREE.NodeMaterial.prototype.setupHardwareClipping = obcinanie;     // hak rulonu: w nowej grze zgaszony, a tłumacz WGSL go nie zna
const { Snopy3D, SNOPY_TUNE, SNOPY_MAX, okoWSnopie, wysokoscSnopow } = await import('../src/3d/snopy/snopy3D.js');
const { Poswiaty3D } = await import('../src/3d/snopy/poswiaty3D.js');
const { ReflektoryOkretow, REFLEKTORY, DZIOBOWY, zasiegStozka } = await import('../src/3d/snopy/reflektoryOkretow.js');
const { ZasilanieObrazu } = await import('../src/3d/okretySzkielet/zasilanie.js');
const { POZA_FLOAT, LOT_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
const { STAN_CIENIA } = await import('../src/3d/slonce/cienCial.js');
const { POWER_OFF, POWER_STARTUP } = await import('../src/game/shipPower.js');
const { navPhaseFromId, NAV_BLINK_PATTERNS } = await import('../src/data/shipNavLights.js');
const { REFLEKTOR, katyDoCelu, krokReflektora, mocWNapedzie } = await import('../src/gra/reflektory/katReflektora.js');

const X = 6e6, Y = -5e6, D = Math.PI / 180;
const { MODEL_LIGHT_OWNER } = await import('../src/3d/fx/lightGrid.js');

// ── atrapy: model w kształcie pudła i świat okrętów jak `SwiatOkretow3D` ──
function model(klucz, dl = 600, szer = 160) {
  const W = dl / 4, H = szer / 4, mapa = { x0: -dl / 2, y0: -szer / 2 + 2, cell: 4, W, H, top: new Float32Array(W * H).fill(20), bot: new Float32Array(W * H).fill(-20) };
  return { klucz, com: [0, 0, 0], mapa, promien: dl / 2, obrys: { x0: -dl / 2, x1: dl / 2, y0: -szer / 2, y1: szer / 2, z0: -20, z1: 20 },
    M: { n: 1, nazwa: ['plyta__kadlub'] }, glb: { partie: [], trafienia: { aabb: new Float32Array([-dl / 2, -szer / 2, -20, dl / 2, szer / 2, 20]) } } };
}
function okret(id, x, y, z = 0, { d = model('pudlo'), kurs = 0, przechyl = 0, stan = null } = {}) {
  const grupa = new THREE.Group();
  grupa.position.set(X + x, Y + y, z); grupa.rotation.set(przechyl, 0, kurs, 'ZXY'); grupa.updateMatrixWorld(true);
  const poza = new Float32Array(POZA_FLOAT); poza[0] = poza[5] = poza[10] = 1;
  const okr = { id, d, dzialajacy: true, zniszczony: false, shipPower: stan };
  const zasilanie = new ZasilanieObrazu(d); zasilanie.ustaw(okr, 0);
  return { d, okret: okr, partie: { poza, lot: new Float32Array(LOT_FLOAT), grupa, zasilanie } };
}
const kamera = new THREE.PerspectiveCamera(40, 16 / 9, 5, 2e5);
let teraz = 0;
function patrz(x, y, z, cx, cy, cz) { kamera.up.set(0, 0, 1); kamera.position.set(X + x, Y + y, z); kamera.lookAt(X + cx, Y + cy, cz); kamera.updateMatrixWorld(true); kamera.updateProjectionMatrix(); }
const kroki = [], wpisy = [];
const siatkaRdzen = new LightGrid({ name: 'fxGrid' });
Core3D.isInitialized = true; Core3D.scene = new THREE.Scene(); Core3D.height = 1080;
Core3D.fx = { grid: siatkaRdzen, addStep: (s) => { kroki.push(s); return s; } };
Core3D.warmup = { add: (e) => wpisy.push(e) };
Core3D.getPassCamera = () => kamera; Core3D.frameNowMs = () => teraz;
const R = new ReflektoryOkretow();

/** Jedna klatka: `obrazy[0]` to gracz → światła siatki jako obiekty. */
function klatka(obrazy, wej = {}, grid = siatkaRdzen) {
  R.start({ obrazy, obrazGracza: () => obrazy[0] });
  Object.assign(R.wej, { wl: true, moc: 1, mocInnych: 1, encja: null, dziobowy: false, az: 0, el: 0 }, wej);
  grid.begin(X, Y); grid.setBounds(-16000, -16000, 16000, 16000);
  if (wej.przed) wej.przed(grid);
  R.klatka({ grid });
  return swiatla(grid);
}
function swiatla(grid) {
  return Array.from({ length: grid.count }, (_, i) => { const L = grid.lights.subarray(i * LIGHT_FLOATS, (i + 1) * LIGHT_FLOATS); return { p: [L[0], L[1], L[2]], zasieg: L[3], b: [L[4], L[5], L[6]], os: [L[8], L[9], L[10]], cos: L[11], wlasciciel: L[15] }; });
}
const stozki = (s) => s.filter((q) => q.cos > OMNI + 0.5);
const pary = (s) => stozki(s).filter((q) => Math.abs(q.cos - Math.cos(REFLEKTORY.pol * D)) < 1e-6);
const blisko = (a, b, e, co) => assert.ok(Math.abs(a - b) <= e, `${co}: ${a} zamiast ${b} (±${e})`);

test('start: krok efektów po pasie i planecie, snopy i poświaty w rozgrzewce pod kurtyną, drugi start nic nie dokłada', () => {
  patrz(0, -4000, 5000, 0, 0, 0);
  klatka([okret(1, 0, 0)]); klatka([okret(1, 0, 0)]);
  assert.deepEqual(kroki.map((k) => k.name).sort(), ['reflektory okrętów', 'snopy 3D']);
  assert.ok(kroki.find((k) => k.name === 'reflektory okrętów').order > 10);
  assert.deepEqual(wpisy.map((w) => [w.name, w.phase]), [['snopy 3D', 'loading'], ['poświaty lamp', 'loading']]);
});

test('para reflektorów: z dziobu, w kursie okrętu, z jego wysokością i przechyłem; własny kadłub poza stożkiem', () => {
  patrz(0, -4000, 5000, 0, 0, 0);
  const s = pary(klatka([okret(1, 300, 200, 750, { kurs: 90 * D })]));
  assert.equal(s.length, 2);
  for (const q of s) {
    assert.equal(q.wlasciciel, MODEL_LIGHT_OWNER);
    blisko(q.p[1], 200 + 300, 8, 'lampa na dziobie (kurs na północ)');
    blisko(q.p[2], 750, 25, 'lampa na wysokości okrętu');
    assert.ok(q.os[1] > 0.99 && q.os[2] < 0, `oś w kursie, lekko w dół: ${q.os}`);
    assert.equal(q.zasieg, zasiegStozka(REFLEKTORY, 600));
    // cały kadłub leży za lampą: żaden jego róg nie wchodzi w stożek
    for (const [x, y] of [[-300, -80], [-300, 80], [296, -80], [296, 80]]) {
      const c = [300 - y - q.p[0], 200 + x - q.p[1], 750 + 20 - q.p[2]], l = Math.hypot(...c);
      assert.ok((c[0] * q.os[0] + c[1] * q.os[1] + c[2] * q.os[2]) / l < q.cos, 'róg kadłuba w snopie');
    }
  }
  assert.ok(s[0].p[0] < 300 && s[1].p[0] > 300, 'po jednej na burtę');
  // przechył 90° (lewa burta w górę): para staje jedna nad drugą
  const p = pary(klatka([okret(1, 0, 0, 0, { przechyl: 90 * D })]));
  assert.ok(Math.abs(p[0].p[2] - p[1].p[2]) > 40 && Math.abs(p[0].p[1] - p[1].p[1]) < 10, JSON.stringify(p.map((q) => q.p)));
});

test('wybór: gracz zawsze, reszta najbliższych oka do limitu; dalsze okręty jednym snopem o tej samej ilości światła', () => {
  patrz(0, -3000, 2600, 0, 0, 0);
  const obrazy = [okret(1, 0, 6000)];     // gracz daleko od oka
  for (let i = 0; i < 24; i++) obrazy.push(okret(10 + i, (i % 6) * 500 - 1250, -1500 + Math.floor(i / 6) * 600));
  const s = pary(klatka(obrazy));
  assert.ok(R.stat.okrety >= 20);
  const okretow = REFLEKTORY.okretow + 1;     // gracz spoza czternastu najbliższych dochodzi
  assert.ok(s.length <= 2 * (REFLEKTORY.parami + 1) + okretow - REFLEKTORY.parami, `${s.length} stożków`);
  assert.ok(s.length + 1 <= SNOPY_MAX);
  const gracza = s.filter((q) => q.p[1] > 5000);
  assert.equal(gracza.length, 2, 'para gracza mimo odległości');
  const najdalszy = Math.max(...s.filter((q) => q.p[1] < 5000).map((q) => q.p[1]));
  assert.ok(najdalszy < 400, 'świecą rzędy najbliżej oka');
  const moce = [...new Set(s.filter((q) => q.p[1] < 5000).map((q) => +q.b[0].toFixed(2)))].sort((a, b) => a - b);
  assert.equal(moce.length, 2);
  blisko(moce[1] / moce[0], Math.SQRT2, 0.02, 'jeden snop niesie światło pary');
  // okręt z daleka mniejszy niż próg nie świeci wcale
  patrz(0, -150000, 60000, 0, 0, 0);
  assert.equal(stozki(klatka([okret(1, 0, 0), okret(2, 900, 0)])).length, 0);
  patrz(0, -4000, 5000, 0, 0, 0);
});

test('gaszenie: zasilanie, rozruch, wrak, śmierć, ukrycie, odpadła i odcięta płyta, skok, przełącznik', () => {
  const ile = (ob, wej) => { const s = klatka([okret(1, -3000, -3000), ob], wej); return pary(s).filter((q) => q.p[0] > -1500).length; };
  assert.equal(ile(okret(2, 0, 0)), 2);
  assert.equal(ile(okret(2, 0, 0, 0, { stan: { state: POWER_OFF, t: 0 } })), 0, 'bez zasilania');
  assert.equal(ile(okret(2, 0, 0, 0, { stan: { state: POWER_STARTUP, t: 0.5 } })), 0, 'początek rozruchu');
  let o = okret(2, 0, 0); o.okret.zniszczony = true; assert.equal(ile(o), 0, 'zniszczony');
  o = okret(2, 0, 0); o.okret.dzialajacy = false; assert.equal(ile(o), 0, 'wrak');
  o = okret(2, 0, 0); o.partie.grupa.visible = false; assert.equal(ile(o), 0, 'niewidoczny');
  o = okret(2, 0, 0); o.partie.lot[7] = 1; assert.equal(ile(o), 0, 'płyta z lampą w locie');
  o = okret(2, 0, 0); o.partie.poza[3] = 200; assert.equal(ile(o), 0, 'dziób odcięty i odsunięty');
  o = okret(2, 0, 0); { const c = Math.cos(50 * D), q = Math.sin(50 * D), T = o.partie.poza; T[0] = c; T[1] = -q; T[4] = q; T[5] = c; } assert.equal(ile(o), 0, 'dziób wygięty o 50°');
  // gracz ma `dzialajacy` = false (pole kukieł), a świeci
  const g = okret(1, 0, 0); g.okret.dzialajacy = false;
  assert.equal(pary(klatka([g])).length, 2);
  // skok gasi tylko gracza
  const w = klatka([okret(1, 0, 0), okret(2, 1500, 0)], { moc: 0, dziobowy: true });
  assert.equal(pary(w).filter((q) => q.p[0] < 900).length, 0);
  assert.equal(stozki(w).length, 2);
  // „dawne”: ani światła, ani poświaty, ani snopy
  assert.equal(klatka([okret(1, 0, 0)], { wl: false }).length, 0);
  assert.equal(Poswiaty3D.mesh.visible, false);
  R.ustawSnopy(false); assert.equal(SNOPY_TUNE.enabled, false); R.ustawSnopy(true);
  // para zapalona już przez pas asteroid albo planetę: bez drugiej, reflektor dziobowy zostaje
  const encja = { x: 0, y: 0 };
  const z = klatka([okret(1, 0, 0)], { encja, dziobowy: true, przed: (grid) => addShipLights(grid, encja, 600, { strength: 0 }) });
  assert.equal(pary(z).length, 0);
  assert.equal(stozki(z).length, 1);
});

test('moc: w cieniu planety pełna, w Słońcu słabsza, w półcieniu pomiędzy', () => {
  const zapas = { ...STAN_CIENIA };
  try {
    const moc = (yCiala) => {
      Object.assign(STAN_CIENIA, { aktywny: true, wlaczony: true, slonce: { x: X + 1e9, y: Y, z: 0, R: 1e7 }, wszystkie: [{ x: X + 1e7, y: Y + yCiala, z: 0, R: 5e6, atm: 0, zasieg: [1e12, 2e12], tint: [1, 1, 1] }], nWszystkich: 1 });
      return pary(klatka([okret(1, 0, 0)]))[0].b[0] * Math.SQRT2 / REFLEKTORY.barwa[0];
    };
    blisko(moc(0), REFLEKTORY.cien, 1e-3, 'cień');
    blisko(moc(2e7), REFLEKTORY.slonce, 1e-3, 'Słońce');
    const pol = moc(5e6);
    assert.ok(pol > REFLEKTORY.slonce + 0.3 && pol < REFLEKTORY.cien - 0.3, `półcień ${pol}`);
  } finally { Object.assign(STAN_CIENIA, zapas); }
});

test('lampy nawigacyjne: sześć, lewa burta czerwona, prawa zielona; światło w siatce tylko w błysku', () => {
  const id = 5, P = NAV_BLINK_PATTERNS[0], chwila = (u) => (((u - navPhaseFromId(id)) % 1) + 1) % 1 * P.period * 1000;
  const lampy = () => klatka([okret(id, 0, 0)]).filter((q) => q.cos <= OMNI + 0.5);
  teraz = chwila(0.5);
  assert.equal(lampy().length, 0, 'między błyskami nie oświetla niczego');
  assert.equal(R.stat.nav, 6, 'sam mały punkt świeci');
  teraz = chwila(P.attack + P.flash / 2);
  const s = lampy();
  assert.equal(s.length, 6);
  for (const q of s) {
    assert.ok(q.p[1] > 0 ? q.b[0] > 4 * q.b[1] : q.b[1] > 1.5 * q.b[0], `burta ${q.p[1]}, barwa ${q.b}`);
    assert.ok(Math.abs(q.p[1]) >= 80, 'światło przed burtą, nie w kadłubie');
  }
  assert.equal(s.filter((q) => q.p[1] > 0).length, 3);
  teraz = 0;
});

test('reflektor dziobowy: cel liczony od lampy, łuk ±60° i ±40°, ograniczony obrót, przechył okrętu', () => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1], lampa = { x: 1000, y: 0, z: 0 }, k = [0, 0];
  katyDoCelu(I, 1414, 414, 0, lampa, k);
  blisko(k[0], 45 * D, 1e-3, 'kąt od lampy, nie od środka okrętu');
  katyDoCelu(I, -5000, 300, 0, lampa, k); blisko(k[0], REFLEKTOR.luk, 1e-9, 'cel za rufą po lewej — kraniec łuku');
  katyDoCelu(I, -5000, -300, 0, lampa, k); blisko(k[0], -REFLEKTOR.luk, 1e-9, 'po prawej');
  katyDoCelu(I, 1100, 0, -3000, lampa, k); blisko(k[1], -REFLEKTOR.lukPionu, 1e-9, 'pod okrętem');
  // okręt przechylony o 90° (lewa burta w górę): cel nad nim jest po lewej
  katyDoCelu([1, 0, 0, 0, 0, -1, 0, 1, 0], 2000, 0, 1000, lampa, k); blisko(k[0], 45 * D, 1e-9, 'przechył'); blisko(k[1], 0, 1e-9, 'przechył — pion');
  const st = { az: 0, el: 0 };
  krokReflektora(st, 1, 0, 0.1); blisko(st.az, REFLEKTOR.obrot * 0.1, 1e-9, 'krok');
  for (let i = 0; i < 20; i++) krokReflektora(st, 1, 0.2, 0.1);
  assert.deepEqual([st.az, st.el], [1, 0.2]);
  krokReflektora(st, 0, 0, 0); assert.equal(st.az, 1, 'dt 0 nie rusza lampy');
  // stożek: węższy i dłuższy od pary, w stronę kąta
  const s = stozki(klatka([okret(1, 0, 0)], { dziobowy: true, az: 0.5, el: 0.1 })).find((q) => q.cos > Math.cos(REFLEKTORY.pol * D) + 1e-4);
  assert.ok(s && s.zasieg > zasiegStozka(REFLEKTORY, 600));
  blisko(Math.atan2(s.os[1], s.os[0]), 0.5, 1e-5, 'kierunek'); blisko(Math.asin(s.os[2]), 0.1, 1e-5, 'pion');
  blisko(s.cos, Math.cos(DZIOBOWY.pol * D), 1e-6, 'pół kąta');
});

test('napęd: w skoku ciemno, w ładowaniu gaśnie z postępem', () => {
  assert.equal(mocWNapedzie(null), 1);
  assert.equal(mocWNapedzie({ warp: { state: 'idle' } }), 1);
  assert.equal(mocWNapedzie({ warp: { state: 'active' } }), 0);
  blisko(mocWNapedzie({ warp: { state: 'charging', charge: 1, chargeTime: 4 } }), 0.75, 1e-9, 'ładowanie');
});

// zostają argumenty `grid.add` stożków i błysków (szesnaście liczb na światło) — przed zmianą na tablice klatka pakowała 43 KB
test('klatka 31 okrętów: najwyżej 16 KB śmieci, nie rosną z liczbą lamp', async () => {
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  const obrazy = [okret(1, 0, 0)];
  for (let i = 0; i < 30; i++) obrazy.push(okret(10 + i, (i % 6) * 500 - 1250, -1500 + Math.floor(i / 6) * 600));
  klatka(obrazy, { dziobowy: true });
  const ctx = { grid: siatkaRdzen }, raz = (i) => { teraz = i * 8.3; siatkaRdzen.begin(X, Y); R.klatka(ctx); };
  const proba = (b) => b < 300 * 16384;
  const b = await untilSteady(() => allocatedBytes(raz, 300), proba, { warm: () => { for (let i = 0; i < 300; i++) raz(i); } });
  teraz = 0;
  assert.ok(proba(b), `${(b / 300).toFixed(0)} B na klatkę`);
});

// ── prawdziwy WGSL ──
test('oko w snopie i wysokość siatki snopów (lustro shadera)', () => {
  const a = [1, 0, 0], c = Math.cos(11 * D);
  assert.equal(okoWSnopie([1000, 0, 0], a, c, 3000), true);
  assert.equal(okoWSnopie([1000, 400, 0], a, c, 3000), false);
  assert.equal(okoWSnopie([-50, 0, 0], a, c, 3000), false);
  assert.equal(okoWSnopie([1000, 210, 0], a, c, 3000), false);
  assert.equal(okoWSnopie([1000, 210, 0], a, c, 3000, 20), true, 'przy ścianie, którą ucięłaby bliska płaszczyzna');
  assert.equal(wysokoscSnopow(700), 0);
  assert.equal(wysokoscSnopow(2.1e6) % 1024, 0);
  assert.ok(Math.abs(wysokoscSnopow(2.1e6) - 2.1e6) <= 512);
});

test('WGSL snopu w kamerze perspektywy: całka zgodna z wzorcem, z zewnątrz, z wnętrza snopu i 2100 km nad płaszczyzną', async () => {
  const { utworzRysownik } = await import('../scripts/miasto-b/rysownik.mjs');
  const rys = await utworzRysownik(), T = SNOPY_TUNE, zapas = { ...T }, W = 64, H = 36;
  Object.assign(T, { noise: 0, enabled: true });
  try {
    const zas = 3000, cosO = Math.cos(11 * D), moc = 3;
    /** Wzorzec: całka z 4000 próbek wzdłuż promienia w podwójnej precyzji (te same wzory co w `snopy3D.js`). */
    const wzorzec = (O, d) => {
      const n = 4000, tk = 9000, dt = tk / n, g = 1.55 * T.phaseG - 0.55 * T.phaseG ** 3; let s = 0;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * dt, x = O[0] + d[0] * t, y = O[1] + d[1] * t, z = O[2] + d[2] * t, l = Math.hypot(x, y, z), q = l / zas, c = x / l;
        if (q >= 1 || c <= cosO) continue;
        const pr = ((c - cosO) / (1 - cosO)) ** T.profile, f = 1 - g * -(x * d[0] + y * d[1] + z * d[2]) / l;
        s += (1 - q * q) ** 2 * pr / (q + T.near) / (1 + T.fade * q) * (1 - T.phaseMix + T.phaseMix * (1 - g * g) / (f * f)) * dt;
      }
      const v = moc * s / zas * T.gain * 1; return v / (1 + v * T.knee);
    };
    const obraz = async (oko, cel, z0) => {
      kamera.aspect = W / H;
      kamera.up.set(0, 0, 1); kamera.position.set(X + oko[0], Y + oko[1], z0 + oko[2]); kamera.lookAt(X + cel[0], Y + cel[1], z0 + cel[2]); kamera.updateMatrixWorld(true); kamera.updateProjectionMatrix();
      siatkaRdzen.begin(X, Y); siatkaRdzen.setBounds(-16000, -16000, 16000, 16000);
      siatkaRdzen.add(0, 0, z0, zas, moc, moc, moc, 0.8, 1, 0, 0, cosO, 0.999);
      siatkaRdzen.build(); Snopy3D.step.update({ grid: siatkaRdzen, time: 0 });
      const o = await rys.rysuj({ siatki: [Snopy3D.mesh], kamera, szer: W, wys: H, watki: 2 });
      assert.equal(o.stat.nieliczby, 0);
      const v = new THREE.Vector3(), blad = []; let najw = 0;
      for (let y = 2; y < H; y += 5) for (let x = 2; x < W; x += 5) {
        v.set((x + 0.5) / W * 2 - 1, 1 - (y + 0.5) / H * 2, 0.5).unproject(kamera);
        const d = [v.x - kamera.position.x, v.y - kamera.position.y, v.z - kamera.position.z], l = Math.hypot(...d), w = wzorzec([oko[0], oko[1], oko[2]], d.map((q) => q / l));
        najw = Math.max(najw, w); blad.push(Math.abs(o.rgb[(y * W + x) * 3] - w));
      }
      return { blad: Math.max(...blad) / najw, najw, rgb: o.rgb };
    };
    const zBoku = await obraz([1200, -2600, 1500], [1200, 0, 0], 0), zeSrodka = await obraz([1800, 60, 40], [0, 0, 0], 0), wzdluz = await obraz([900, 30, 20], [3000, 0, 0], 0);
    assert.ok(zBoku.najw > 0.02 && zBoku.blad < 0.06, `z boku: błąd ${zBoku.blad.toFixed(3)} najjaśniejszego ${zBoku.najw.toFixed(3)}`);
    assert.ok(zeSrodka.najw > 0.1 && zeSrodka.blad < 0.12, `oko w snopie, patrzy na lampę: błąd ${zeSrodka.blad.toFixed(3)} z ${zeSrodka.najw.toFixed(3)}`);
    assert.ok(wzdluz.najw > 0.005 && wzdluz.blad < 0.08, `oko w snopie, patrzy z biegiem światła: błąd ${wzdluz.blad.toFixed(3)} z ${wzdluz.najw.toFixed(3)}`);
    const wysoko = await obraz([1200, -2600, 1500], [1200, 0, 0], 2100000);
    let r = 0; for (let i = 0; i < wysoko.rgb.length; i++) r = Math.max(r, Math.abs(wysoko.rgb[i] - zBoku.rgb[i]));
    assert.ok(r < 0.01 * zBoku.najw + 5e-4, `ten sam obraz na wysokości 2100 km (różnica ${r.toExponential(1)} przy ${zBoku.najw.toFixed(3)})`);
    // poświaty: jasny środek ponad progiem bloomu, obwódka do zera na brzegu kwadratu, poprawny WGSL
    kamera.position.set(X, Y - 200, 0); kamera.lookAt(X, Y, 0); kamera.updateMatrixWorld(true);
    Poswiaty3D.poczatek(X, Y, 0); Poswiaty3D.dodaj([X, Y, 0, 30, 3, 0.1, 0.1, 0.2]); Poswiaty3D.koniec(1483);
    const p = await rys.rysuj({ siatki: [Poswiaty3D.mesh], kamera, szer: 65, wys: 37, watki: 1 }), czerwien = (x, y) => p.rgb[(y * 65 + x) * 3];
    assert.ok(czerwien(32, 18) > 2, `środek ${czerwien(32, 18)}`);
    assert.ok(czerwien(36, 18) > 0.02 && czerwien(36, 18) < 0.9, `obwódka ${czerwien(36, 18)}`);
    assert.equal(czerwien(2, 2), 0);
  } finally { Object.assign(T, zapas); Core3D.scene.add(Snopy3D.mesh, Poswiaty3D.mesh); kamera.aspect = 16 / 9; }
});

test('strażnik: obraz bez okna, DOM i Math.random; moduł gry pod przełącznikiem „Światło tylko ze źródeł”', async () => {
  for (const f of ['snopy3D', 'poswiaty3D', 'reflektoryOkretow', 'gniazdaLamp']) {
    assert.doesNotMatch(readFileSync(new URL(`../src/3d/snopy/${f}.js`, import.meta.url), 'utf8'), /Math\.random|window\.|document\.|performance\.now/, f);
  }
  const { wlaczoneWRejestrze, modulReflektorow } = await import('../src/gra/reflektory/modul.js');
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  const rej = utworzRejestr();
  assert.equal(wlaczoneWRejestrze(null), true);
  assert.equal(wlaczoneWRejestrze(rej), true, 'bez wpisu świecą');
  rej.dodaj({ id: 'swiatloZrodla', nazwa: 'x', opis: 'x', opcje: [{ wartosc: 'nowe', etykieta: 'n' }, { wartosc: 'dawne', etykieta: 'd' }], domyslna: 'nowe', tryb: 'naZywo' });
  assert.equal(wlaczoneWRejestrze(rej), true);
  rej.ustaw('swiatloZrodla', 'dawne');
  assert.equal(wlaczoneWRejestrze(rej), false);
  // klawisz: bez prądu odmowa, z prądem przełącza; utrata prądu wyłącza lampę
  const napisy = [], g = { d: model('pudlo'), zniszczony: false, shipPower: { state: POWER_OFF, t: 0 } };
  const ctx = { fiz: { gracz: g, okrety: [g], napedStan: null }, komunikatWalki: (t) => napisy.push(t), przelaczniki: null, stan: { ship: {} }, okr3d: { obrazGracza: () => null } };
  modulReflektorow.obraz = { wej: {}, ustawSnopy() {}, stat: {} };
  assert.equal(modulReflektorow.akcja('lot.naprzod', ctx), false);
  assert.equal(modulReflektorow.akcja('okret.reflektor', ctx), true);
  assert.equal(modulReflektorow.dziobowy, false);
  g.shipPower = null;
  modulReflektorow.akcja('okret.reflektor', ctx);
  assert.equal(modulReflektorow.dziobowy, true);
  modulReflektorow.przedRenderem(ctx, { dtK: 0.016 });
  assert.equal(modulReflektorow.obraz.wej.dziobowy, true);
  g.shipPower = { state: POWER_OFF, t: 0 };
  modulReflektorow.przedRenderem(ctx, { dtK: 0.016 });
  assert.equal(modulReflektorow.dziobowy, false);
  assert.equal(napisy.length, 2);
});
