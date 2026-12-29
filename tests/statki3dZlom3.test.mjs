// Generator statków 3D — ZŁOM I BRYŁY, RUNDA 3 (styl 3, domyślny na stronie; ?zlom=2 — runda 2 co do bitu): sterta
// tarana za ścianą podpory (po stronie ofiary, do `stosMax3` boku), wnętrze brył przy ścianie krateru w układzie stylu 2,
// płaty krawędzi krateru, wiersz 4 bufora złomu (pokład, dno, pokrycie, znacznik maski komórek), komórka bez płyt pokładu
// bez pustej ramy w bryle, dolne bryły bardziej w bok, budżet brył, WGSL gałęzi stylu 3. Testy w Node, bez GPU i bez czasu
// ściany; fizyka z ziarnem.
// node --test tests/statki3dZlom3.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three/webgpu';

import { MATERIALY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy } from '../dema/statki-3d/obraz/materialy.js';
import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { ZlomOkretu, LOS, NASTAWY_ZLOMU, WIERSZE_ZLOMU, WIERSZE_BRYLY } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Odcisk STYLU 2: los, wiersze 0–3 bufora złomu, cała tabela brył, wiersz 3 stanu (wzór jak przy zapisie wzorca). */
function odcisk2(z, st) {
  const h = createHash('sha256'), N = z.N;
  const tz = new Float32Array(N * WIERSZE_ZLOMU * 4); z.zapiszZlom(tz, 0);
  const zl = new Float32Array(N * 16);
  for (let k = 0; k < N; k++) for (let j = 0; j < 16; j++) zl[k * 16 + j] = tz[k * WIERSZE_ZLOMU * 4 + j];
  const tb = new Float32Array(z.M * WIERSZE_BRYLY * 4); z.zapiszBryly(tb);
  const out = new Float32Array(N * 16), tmp = new Float32Array(2 * N), w3 = new Float32Array(N * 4);
  zapiszKomorki(st, out, 0, tmp);
  for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) w3[k * 4 + j] = out[k * 16 + 12 + j];
  for (const a of [z.los, zl, tb, w3]) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  return h.digest('hex').slice(0, 16);
}

function taran(v, kroki, styk, styl) {
  STYK.ustawStyk(styk);
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = v;
  const za = new ZlomOkretu({ siatka: s, styl }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512, styl });
  let sa = a.stan(), sb = b.stan(); sa.zlom = za; sb.zlom = zb;
  for (let i = 0; i < kroki; i++) { krokCial([a, b]); sa = a.stan(); sb = b.stan(); za.aktualizuj(sa); zb.aktualizuj(sb); }
  STYK.ustawStyk('gra');
  return { a, b, sa, sb, za, zb, s };
}

function trafienie(styl, x = 100, y = 40) {
  const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 });
  const z = new ZlomOkretu({ siatka: c.siatka, styl });
  let st = c.stan(); st.zlom = z;
  c.traf(x, 3000 + y, 'yamato', { sonda: 12 });
  st = c.stan(); z.aktualizuj(st);
  return { c, st, z };
}

test('styl 2 (?zlom=2): losy, bufor złomu (wiersze 0–3), tabela brył i wiersz 3 co do bitu jak w rundzie 2 (odcisk zapisany przed zmianą)', () => {
  // wzorzec: .tmp/statki-3d/zrzuty/zlom3/narz/odcisk-runda2.mjs na zlom.js rundy 2 (ten sam przebieg i ziarna)
  const W = { trafienie: 'fed1ff97f8829ec0', taranGra: '44e151a049e3ab6f/276caaf4886c18cd', taranTaran: '8a91292d4077b597/797621c6852248d4', ciecie: '5473d31835172a5d' };
  const wyn = {};
  zZiarnem(11, () => { const { z, st, c } = trafienie(2); wyn.trafienie = odcisk2(z, st); c.zwolnij(); });
  for (const [nazwa, kroki, styk] of [['taranGra', 120, 'gra'], ['taranTaran', 160, 'taran']]) {
    zZiarnem(23, () => { const r = taran(800, kroki, styk, 2); wyn[nazwa] = odcisk2(r.za, r.sa) + '/' + odcisk2(r.zb, r.sb); r.a.zwolnij(); r.b.zwolnij(); });
  }
  zZiarnem(37, () => {
    const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 }); const z = new ZlomOkretu({ siatka: c.siatka, styl: 2 }); let st = c.stan(); st.zlom = z;
    c.tnij(-80, 3000 - 260, -40, 3000 + 260, {}); st = c.stan(); z.aktualizuj(st);
    for (let i = 0; i < 30; i++) { krokCial([c]); st = c.stan(); z.aktualizuj(st); }
    wyn.ciecie = odcisk2(z, st);
  });
  assert.deepEqual(wyn, W);
});

test('styl 3, taran: te same losy i podpory co styl 2; sterta ZA ścianą (czoło ½ − wcisk3, warstwy w głąb), głębokość do stosMax3', () => {
  const r2 = zZiarnem(23, () => taran(800, 160, 'taran', 2));
  const r3 = zZiarnem(23, () => taran(800, 160, 'taran', 3));
  const N = NASTAWY_ZLOMU, cs = r3.s.cs;
  let stosy = 0, glebsze = 0, zlom = 0;
  for (const [z2, z3] of [[r2.za, r3.za], [r2.zb, r3.zb]]) {
    assert.deepEqual(Array.from(z3.los), Array.from(z2.los), 'los komórek jak w stylu 2');
    assert.deepEqual(Array.from(z3.podpora), Array.from(z2.podpora), 'podpory jak w stylu 2');
    const a = cs * (0.5 - N.wcisk3);
    const pod = new Map();
    for (let k = 0; k < z3.N; k++) {
      if (z3.los[k] !== LOS.ZLOM) continue;
      zlom++;
      const s = z3.podpora[k];
      if (!pod.has(s)) pod.set(s, []);
      pod.get(s).push(k);
    }
    for (const [, ks] of pod) {
      const n = ks.length, th = z3.grub[ks[0]], T = th * n;
      stosy++;
      assert.ok(T <= N.stosMax3 * cs + 1e-3, 'głębokość sterty ≤ stosMax3');
      assert.ok(Math.abs(th - Math.min(N.grubosc3 * cs, (N.stosMax3 * cs) / n)) < 1e-3, 'grubość warstwy');
      for (const k of ks) {
        assert.ok(Math.abs(z3.odstep[k] - (a - th * (n - z3.warstwa[k] - 0.5))) < 1e-3, 'odstęp warstwy w stercie');
        assert.ok(z3.odstep[k] + th * 0.5 <= a + 1e-3, 'warstwa nie wychodzi przed czoło (dziób taranującego wolny)');
        assert.ok(Math.abs(z3.stos[k] - T) < 1e-3);
      }
      if (T > NASTAWY_ZLOMU.stosMax * cs + 1e-3) glebsze++;
    }
  }
  assert.ok(zlom > 50 && stosy > 5, `taran zgniata (${zlom} komórek, ${stosy} stert)`);
  assert.ok(glebsze > 0, 'część stert głębsza niż najgrubszy stos stylu 2');
  r2.a.zwolnij(); r2.b.zwolnij(); r3.a.zwolnij(); r3.b.zwolnij();
});

test('styl 3, trafienie: wnętrze przy ścianie krateru w układzie stylu 2 (przed ścianą), dolne bryły bardziej w bok, mniej w dół', () => {
  const t2 = zZiarnem(5, () => trafienie(2)), t3 = zZiarnem(5, () => trafienie(3));
  const z2 = t2.z, z3 = t3.z, cs = z3.cs, N = NASTAWY_ZLOMU;
  assert.deepEqual(Array.from(z3.los), Array.from(z2.los));
  let wnetrze = 0;
  for (let k = 0; k < z3.N; k++) {
    if (z3.los[k] !== LOS.BRYLA || z3.podpora[k] < 0) continue;
    wnetrze++;
    assert.ok(z3.odstep[k] >= cs * (0.5 - N.wcisk) - 1e-4, 'wnętrze przed ścianą (w otworze), jak w stylu 2');
    assert.ok(Math.abs(z3.odstep[k] - z2.odstep[k]) < 1e-4, 'ten sam odstęp co w stylu 2');
  }
  assert.ok(wnetrze > 0, 'jest wnętrze przy ścianie');
  let bok2 = 0, bok3 = 0, dol2 = 0, dol3 = 0;
  for (let i = 0; i < z3.M; i++) {
    if (!z3.b.zywa[i] || !z3.b.dolna[i]) continue;
    // odrzut dolnej bryły: składowa w bok i w pionie (ta sama bryła, to samo zdarzenie)
    bok2 += Math.hypot(z2.b.v0x[i], z2.b.v0y[i]); bok3 += Math.hypot(z3.b.v0x[i], z3.b.v0y[i]);
    dol2 += Math.abs(z2.b.v0z[i]); dol3 += Math.abs(z3.b.v0z[i]);
  }
  assert.ok(bok3 > bok2 * 2, `dolne bryły bardziej w bok (${bok2.toFixed(1)} → ${bok3.toFixed(1)})`);
  assert.ok(dol3 < dol2 * 0.75, `…i mniej w dół (${dol2.toFixed(1)} → ${dol3.toFixed(1)})`);
  t2.c.zwolnij(); t3.c.zwolnij();
});

test('styl 3: wiersz 4 bufora złomu (pokład, dno, pokrycie, znacznik maski komórek), komórka bez płyt pokładu bez pasa kratownicy w bryle', () => {
  const s = { nx: 3, ny: 1, cs: 15, X0: 0, Y0: 0 };
  const opc = { siatka: s, zMin: [-40, -40, -40], zMax: [30, 30, 30], zPokladu: [25, NaN, 25], zDna: [-35, NaN, -35], pokrycie: [0.9, 0, 0.1] };
  const z2 = new ZlomOkretu({ ...opc, styl: 2 }), z3 = new ZlomOkretu({ ...opc, styl: 3 });
  assert.equal(WIERSZE_ZLOMU, 12);  // runda 5: wiersze 8–11 stylu 5
  assert.deepEqual(Array.from(z3.zP), [25, 30, 25], 'pokład (bez pancerza — zMax)');
  assert.deepEqual(Array.from(z3.zD), [-35, -40, -35]);
  assert.ok(z3.zT[0] < 100 && z3.zT[1] === 1e4 && z3.zT[2] === 1e4, 'styl 3: pokrycie < pokladMin — cała kratownica jako wnętrze');
  assert.ok(z2.zT[1] < 100 && z2.zT[2] < 100, 'styl 2: zT bez zmian');
  const tab = new Float32Array(3 * WIERSZE_ZLOMU * 4);
  const w = z3.wersja;
  z3.oznacz([1]);
  assert.ok(z3.wersja > w, 'znacznik — obraz przepisuje bufor');
  z3.zapiszZlom(tab, 0);
  for (let k = 0; k < 3; k++) {
    const o = k * WIERSZE_ZLOMU * 4 + 16;
    assert.equal(tab[o], z3.zP[k]); assert.equal(tab[o + 1], z3.zD[k]);
    assert.ok(Math.abs(tab[o + 2] - opc.pokrycie[k]) < 1e-6);
    assert.equal(tab[o + 3], k === 1 ? 1 : 0, 'znacznik maski komórek');
  }
  z3.oznacz([]);
  z3.zapiszZlom(tab, 0);
  assert.equal(tab[WIERSZE_ZLOMU * 4 + 19], 0);
});

test('styl 3: budżet brył budzetKomorek3 (styl 2 — budzetKomorek), najstarsze poza kadrem', () => {
  const s = { nx: 40, ny: 30, cs: 15, X0: 0, Y0: 0 };
  for (const [styl, limit] of [[2, NASTAWY_ZLOMU.budzetKomorek], [3, NASTAWY_ZLOMU.budzetKomorek3]]) {
    const z = new ZlomOkretu({ siatka: s, styl });
    for (let i = 0; i < 300; i++) { z.b.zywa[i] = 1; z.b.komorek[i] = 5; z.b.nr[i] = i + 1; z.b.pc[i] = 1; z.b.k0[i] = 0; }
    z.budzet(10, () => false);
    let ile = 0;
    for (let i = 0; i < z.M; i++) if (z.b.zywa[i]) ile += z.b.komorek[i];
    assert.ok(ile <= limit && ile > limit - 5, `styl ${styl}: ${ile} komórek (limit ${limit})`);
    assert.equal(z.b.zywa[0], 0, 'najstarsza zniknęła');
    assert.equal(z.b.zywa[299], 1, 'najmłodsza została');
  }
  assert.ok(NASTAWY_ZLOMU.budzetKomorek3 > NASTAWY_ZLOMU.budzetKomorek);
});

test('WGSL stylu 3: sterta, płaty, światło otoczenia (s3dAlb w emisji), maska komórek (wiersz 4), bez NaN; styl to zwykły uniform', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const materialy = utworzMaterialy(MATERIALY);
  for (const r of ['pancerz', 'metal']) {
    const m = materialy.rodzaje[r];
    const g = new THREE.BufferGeometry();
    const ib = new THREE.InterleavedBuffer(new Float32Array(19 * 3), 19);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aDane', new THREE.InterleavedBufferAttribute(ib, 4, 6));
    g.setAttribute('aDane2', new THREE.InterleavedBufferAttribute(ib, 4, 10));
    g.setAttribute('aKomorka', new THREE.InterleavedBufferAttribute(ib, 1, 14));
    g.setAttribute('aKawalek', new THREE.InterleavedBufferAttribute(ib, 4, 15));
    const siatka = new THREE.Mesh(g, m);
    siatka.userData.s3d = materialy.dla(r === 'pancerz' ? 'pancerz' : 'stal').wartosci;
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
    b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
    b.context.material = m;
    b.build();
    const v = b.vertexShader, f = b.fragmentShader;
    // (runda 4: 8 wierszy na komórkę — wiersze 5–7 to parametry płyt stylu 4)
    assert.ok(/12\.0\s*\)\s*\+\s*4\.0/.test(v), `${r}: wiersz 4 bufora złomu w wierzchołkach (WIERSZE_ZLOMU = 12 wierszy na komórkę)`);
    assert.ok(/12\.0\s*\)\s*\+\s*4\.0/.test(f), `${r}: wiersz 4 bufora złomu we fragmencie (maska komórek)`);
    assert.ok((v.match(/asin\(/g) || []).length >= 4, `${r}: załamania fałd stylu 2 i 3 (asin)`);
    assert.ok(/2\.5/.test(v) && /2\.5/.test(f), `${r}: gałąź stylu 3 (uniform stylu ≥ 2,5)`);
    assert.ok(/s3dAlb/.test(f) && /Emissive|emissive/.test(f), `${r}: albedo do światła otoczenia złomu`);
    assert.ok(!/NaN|undefined|Infinity/.test(v + f), `${r}: bez NaN / undefined`);
  }
  const p = materialy.rodzaje.pancerz.positionNode, c = materialy.rodzaje.pancerz.colorNode, e = materialy.rodzaje.pancerz.emissiveNode;
  materialy.zlomStyl.value = 3; materialy.maska.value = 2;
  assert.equal(materialy.rodzaje.pancerz.positionNode, p);
  assert.equal(materialy.rodzaje.pancerz.colorNode, c);
  assert.equal(materialy.rodzaje.pancerz.emissiveNode, e);
  assert.ok(materialy.nastawyZywe.zlom3Wznos && materialy.nastawyZywe.platek && materialy.nastawyZywe.swiatloBryl, 'nastawy stylu 3 jako uniformy');
});
