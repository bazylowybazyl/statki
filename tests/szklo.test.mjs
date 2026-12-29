// Wspólne szkło nowej gry (`src/3d/szklo/`): rozpoznanie szyby w modelu, przepis TSL (WGSL w Node), mieszanie bez ruszania
// znaczników Słońca w alfie, dwa miejsca użycia (okręt na szkielecie i siatka budynku).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const THREE = await import('three/webgpu');
const TSL = await import('three/tsl');
const { RODZAJE_SZKLA, parametrySzkla, rodzajSzkla } = await import('../src/3d/szklo/rodzaje.js');
const { materialSzkla } = await import('../src/3d/szklo/szkloTSL.js');

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
function zbuduj(material, geometry = new THREE.PlaneGeometry()) {
  const r = new THREE.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  const mesh = new THREE.Mesh(geometry, material);
  const b = r.backend.createNodeBuilder(mesh, r);
  b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = material;
  b.lightsNode = r.lighting.getNode(b.scene);
  b.build();
  return { fs: b.fragmentShader, vs: b.vertexShader };
}
const L = () => TSL.uniform(new THREE.Vector3(0.6, 0, 0.8));

test('szyba w modelu: własność szklo albo nazwa „szyba…”, nic poza tym', () => {
  assert.equal(rodzajSzkla(null), null);
  assert.equal(rodzajSzkla({ name: 'Mars • szklo' }), null, 'malowane okna Marsa zostają nieprzezroczyste');
  assert.equal(rodzajSzkla({ name: 'naklejkaOrzel', alphaMode: 'BLEND' }), null);
  assert.equal(rodzajSzkla({ name: 'okno' }), null);
  assert.deepEqual(rodzajSzkla({ name: 'TN • szyba' }), parametrySzkla(RODZAJE_SZKLA.szyba));
  assert.deepEqual(rodzajSzkla({ name: 'TN • szyba_c' }), parametrySzkla(RODZAJE_SZKLA.szyba_c));
  assert.deepEqual(rodzajSzkla({ name: 'dach', extras: { szklo: 'szyba_b' } }), parametrySzkla(RODZAJE_SZKLA.szyba_b));
  assert.equal(rodzajSzkla({ name: 'szyba', extras: { szklo: false } }), null, 'extras wygrywa z nazwą');
  const wlasne = rodzajSzkla({ name: 'x', extras: { szklo: { rodzaj: 'szyba_c', sufit: 9, przydymienie: 0.5 } } });
  assert.equal(wlasne.sufit, 1);
  assert.equal(wlasne.przydymienie, 0.5);
  assert.deepEqual(wlasne.odcien, RODZAJE_SZKLA.szyba_c.odcien);
});

test('żaden dzisiejszy okręt nie dostaje szkła przez przypadek', () => {
  const kat = path.resolve('assets/statki-szkielet');
  let n = 0;
  for (const m of fs.readdirSync(kat)) {
    if (m === 'proba-szkla' || m === 'jacht-tn') continue;        // te mają prawdziwe szyby
    for (const f of fs.readdirSync(path.join(kat, m)).filter(x => x.endsWith('.glb'))) {
      const fd = fs.openSync(path.join(kat, m, f), 'r');
      const h = Buffer.alloc(20); fs.readSync(fd, h, 0, 20, 0);
      const j = Buffer.alloc(h.readUInt32LE(12)); fs.readSync(fd, j, 0, j.length, 20); fs.closeSync(fd);
      for (const mat of JSON.parse(j.toString('utf8')).materials ?? []) { n++; assert.equal(rodzajSzkla(mat), null, `${m}: ${mat.name}`); }
    }
  }
  assert.ok(n > 50, `sprawdzone materiały: ${n}`);
});

test('przepis buduje się w WGSL, a mieszanie nie rusza alfy celu', () => {
  const mat = materialSzkla({ L: L(), ...RODZAJE_SZKLA.szyba });
  const { fs: kod } = zbuduj(mat);
  assert.match(kod, /asin/, 'widoczność Słońca (cień planet) w środku');
  assert.doesNotMatch(kod, /discard/);
  assert.equal(mat.blendSrc, THREE.OneFactor);
  assert.equal(mat.blendDst, THREE.OneMinusSrcAlphaFactor);
  assert.equal(mat.blendSrcAlpha, THREE.ZeroFactor);
  assert.equal(mat.blendDstAlpha, THREE.OneFactor);
  assert.equal(mat.premultipliedAlpha, false);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.forceSinglePass, true);
});

test('ten sam graf = ten sam kod; liczby rodzaju tylko w stałych', () => {
  const l = L();
  const a = materialSzkla({ L: l, ...RODZAJE_SZKLA.szyba }), kopia = a.clone();
  assert.equal(zbuduj(a).fs.length, zbuduj(a).fs.length);
  assert.equal(kopia.fragmentNode, a.fragmentNode);
  assert.equal(kopia.blending, THREE.CustomBlending);
});

// ─── szyby okrętu na szkielecie ─────────────────────────────────────────────────────────────────
const { ZasobyPlyt, PartiePlyt, OBJ_MAT } = await import('../src/3d/okretySzkielet/partia.js');
const { KadrZlomu } = await import('../src/3d/okretySzkielet/zlom.js');
const { wartosciDrgan } = await import('../src/3d/okretySzkielet/drganiaTSL.js');
const { LOT_FLOAT, POZA_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
const { LUK } = await import('../src/okrety-szkielet/plyty/mocowania.js');

/** Trzy obiekty: płyta stalowa (0), sama szyba (1), rama z szybą w środku (2 — dwa materiały na jednym obiekcie). */
function okret(nazwaSzkla = 'TN • szyba_c') {
  const partia = (material, ktore) => {
    const pos = [], nor = [], idx = [], obj = [];
    for (const o of ktore) {
      const g = new THREE.PlaneGeometry(8, 6), v = pos.length / 3;
      for (const i of g.index.array) idx.push(i + v);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      while (obj.length < pos.length / 3) obj.push(o);
    }
    const b = () => new Uint8Array(4 * obj.length).fill(255);
    return { material, pos, nor, col: b(), skinA: b(), skinB: b(), obj, idx };
  };
  const partie = [partia({ name: 'stal' }, [0, 2]), partia({ name: nazwaSzkla }, [1, 2])];
  // dane trafień: kolejność partii; zagięcie = te same trójkąty podwojone (tyle wystarczy, by sprawdzić podział)
  const tri = [], triStart = new Int32Array(4), z = [], zStart = new Int32Array(4);
  for (let o = 0; o < 3; o++) {
    let w0 = 0;
    for (const P of partie) {
      for (let t = 0; t < P.idx.length; t += 3) if (P.obj[P.idx[t]] === o) for (let r = 0; r < 3; r++) {
        if (r === 0) tri.push(P.idx[t] + w0, P.idx[t + 1] + w0, P.idx[t + 2] + w0);
        if (r < 2) z.push(P.idx[t] + w0, P.idx[t + 1] + w0, P.idx[t + 2] + w0);
      }
      w0 += P.pos.length / 3;
    }
    triStart[o + 1] = tri.length; zStart[o + 1] = z.length;
  }
  const trafienia = { tri: Uint32Array.from(tri), triStart, zagiete: { tri: Uint32Array.from(z), triStart: zStart } };
  return { klucz: 'proba', M: { n: 3, rozmiar: [10, 10, 10], srodek: new Float32Array(9) }, glb: { partie, trafienia } };
}
const zasoby = () => new ZasobyPlyt({ obiekty: 8, wektoryPbr: 16, nowyWyglad: true });
const materialyIndeksu = (g, od = 0, ile = g.drawRange.count) => {
  const s = new Set(), idx = g.index.array, obj = g.attributes.obj.array;
  for (let i = od; i < Math.min(ile, idx.length); i++) s.add(Math.floor(obj[idx[i]] / OBJ_MAT));
  return [...s].sort();
};

test('okręt bez szkła: bez siatki szyb, bez materiału szkła i z tym samym indeksem płyt', () => {
  const z = zasoby(), P = new PartiePlyt(z, okret('szklo'), wartosciDrgan(), null, { faza: false, naprawa: false });
  assert.equal(P.szyby, null);
  assert.equal(z._szyby, undefined, 'graf szkła nie powstaje');
  assert.deepEqual(P.grupa.children.map(o => o.name), ['płyty (wszystkie materiały)', 'złom (płyty w locie)', 'płyty (sama głębia)'], 'nic więcej');
  assert.deepEqual(materialyIndeksu(P.G.geo), [0, 1]);
  assert.deepEqual([...z.atrPbr.array.slice(20, 24)], [0, 0, 0, 0], 'pola szkła puste');
});

test('okręt z szybami: szkło w osobnym rysunku, płyty bez szkła, wspólne wartości okrętu', () => {
  const z = zasoby(), P = new PartiePlyt(z, okret(), wartosciDrgan(), null, { faza: false, naprawa: false });
  assert.deepEqual(materialyIndeksu(P.G.geo), [0]);
  assert.deepEqual(materialyIndeksu(P.szyby.siatka.geometry), [1]);
  assert.equal(P.szyby.material.uniforms, P.u);
  assert.equal(P.szyby.siatka.castShadow, false);
  assert.equal(P.szyby.siatka.boundingSphere, P.siatki[0].boundingSphere);
  assert.ok(!P.siatki.includes(P.szyby.siatka), 'przełącznik wyglądu kadłuba nie podmienia szkła');
  const r = RODZAJE_SZKLA.szyba_c, A = z.atrPbr.array, m = 12;
  assert.deepEqual([...A.slice(m, m + 4)].map(v => +v.toFixed(3)), [...r.odcien, r.przydymienie]);
  assert.deepEqual([...A.slice(m + 10, m + 12)].map(v => +v.toFixed(3)), [r.sila, r.sufit]);
  const { vs, fs: kod } = zbuduj(P.szyby.material, P.szyby.siatka.geometry);
  assert.match(vs, /pozyPlyt/); assert.match(vs, /lotPlyt/);
  assert.match(kod, /asin/, 'szyba gaśnie w cieniu planety');
});

test('zagięta szyba bierze gęste trójkąty tylko ze szkła, płyta — tylko ze stali; po zwolnieniu wraca prosty indeks', () => {
  const z = zasoby(), P = new PartiePlyt(z, okret(), wartosciDrgan(), null, { faza: false, naprawa: false });
  const plyty = P.G.geo, szklo = P.szyby.siatka.geometry;
  assert.deepEqual([plyty.drawRange.count, szklo.drawRange.count], [12, 12]);
  P.poza[2 * POZA_FLOAT + LUK + 3] = 0.4;
  P.wyslij(0, 3);
  assert.deepEqual([plyty.drawRange.count, szklo.drawRange.count], [18, 18], 'obiekt 2 ma gęstą ramę i gęstą szybę');
  assert.deepEqual(materialyIndeksu(plyty), [0]);
  assert.deepEqual(materialyIndeksu(szklo), [1]);
  P.zwolnij();
  assert.deepEqual([plyty.drawRange.count, szklo.drawRange.count], [12, 12]);
});

test('odpadła szyba leci we własnym rysunku złomu, a odpadła stal go nie budzi', () => {
  const z = zasoby(), P = new PartiePlyt(z, okret(), wartosciDrgan(), null, { faza: false, naprawa: false });
  const kamera = new THREE.PerspectiveCamera(60, 1, 1, 50000), kadr = new KadrZlomu(), pocz = new THREE.Vector3(), kotw = [0, 0, 0];
  P.ustawRame({ R: [1, 0, 0, 0, 1, 0, 0, 0, 1], pos: [0, 0, -100], sh: [0, 0, 0] });
  P.grupa.updateMatrixWorld(true); kamera.updateMatrixWorld();
  kadr.ustaw(kamera, 1000, null, 0, 30);
  const lec = o => { P.lot.set([0, 0, -100, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10], o * LOT_FLOAT); P.wyslijLot([o], 1, false); };
  P.ustawLot(0, 0, { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], pos: [0, 0, -100] }, kotw);
  lec(0); P.szyby.aktualizuj(kadr, [0], pocz, kotw);
  assert.equal(P.szyby.zlom.siatka.visible, false);
  lec(1); P.szyby.aktualizuj(kadr, [0, 1], pocz, kotw);
  assert.equal(P.szyby.zlom.siatka.visible, true);
  assert.equal(P.szyby.zlom.siatka.castShadow, false);
  assert.deepEqual(materialyIndeksu(P.szyby.zlom.siatka.geometry), [1]);
  assert.equal(P.szyby.zlom.siatka.geometry.drawRange.count, 6);
  // odpadłe szyby rysuje tylko indeks złomu
  assert.ok(P.szyby.siatka.userData.bezOdlamkow && !P.szyby.zlom.siatka.userData.bezOdlamkow);
});

test('LOD: 0,5 z tymi samymi szybami, 2 bez szyb, powrót do pełnych', () => {
  const P = new PartiePlyt(zasoby(), okret(), wartosciDrgan(), null, { faza: false, naprawa: false });
  P.G.lod[0.5] = P.G.geo.clone(); P.G.lod[2] = P.G.geo.clone();
  P.ustawLod(200, 0.5); assert.equal(P.szyby.siatka.visible, true);
  P.ustawLod(20, 2); assert.equal(P.szyby.siatka.visible, false);
  P.ustawLod(900, 0); assert.equal(P.szyby.siatka.visible, true);
});

test('szyby oranżerii ringu: wspólny przepis z konstrukcją, bez ruszania alfy celu', async () => {
  const { szkloOranzerii } = await import('../src/3d/ringStocznia/szkloOranzerii.js');
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(5, 5, 1));
  for (const n of ['miejsceTN', 'osTN', 'pionTN']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 1, 0]), 4));
  const mat = szkloOranzerii(L()), { fs: kod } = zbuduj(mat, g);
  assert.match(kod, /asin/, 'gaśnie w cieniu planety');
  assert.equal(mat.blendSrcAlpha, THREE.ZeroFactor);
  assert.equal(mat.blendDstAlpha, THREE.OneFactor);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.side, THREE.FrontSide, 'zamknięta bryła — jedna warstwa szkła');
});

test('obiekt próbny: tafle osobno, mocowania wystarczające, gra bez przełącznika go nie wczytuje', async () => {
  const { MODELE_SZKIELETU, KUKLY, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const probne = Object.keys(MODELE_SZKIELETU).filter(k => MODELE_SZKIELETU[k].probny);
  assert.deepEqual(probne, ['proba-szkla']);
  assert.ok(!KUKLY.includes('proba-szkla'));
  assert.match(fs.readFileSync('src/gra/okrety.js', 'utf8'), /filter\(\(k\) => \(probne \|\| !MODELE_SZKIELETU\[k\]\.probny\)/);
  const p = plikiModelu('proba-szkla'), pj = JSON.parse(fs.readFileSync('.' + p.plyty, 'utf8')), sj = JSON.parse(fs.readFileSync('.' + p.szkielet, 'utf8'));
  const tafle = pj.obiekty.filter(o => o.klasa === 'szyba');
  assert.ok(tafle.length >= 40, `tafli: ${tafle.length}`);
  for (const o of pj.obiekty) {
    const wezly = new Set(o.mocowania.map(m => m.wezel));
    assert.ok(wezly.size >= 3, `${o.nazwa}: węzły ${wezly.size}`);
    for (const w of wezly) assert.ok(w >= 0 && w < sj.wezly.length);
  }
  const { PRZELACZNIK_PROBY_SZKLA, PRZELACZNIK_SZKLA, WYGLADY_SZKLA } = await import('../src/gra/szklo/przelaczniki.js');
  assert.equal(PRZELACZNIK_PROBY_SZKLA.domyslna, 'wylaczona');
  for (const o of PRZELACZNIK_SZKLA.opcje) assert.ok(WYGLADY_SZKLA[o.wartosc], o.wartosc);
});
