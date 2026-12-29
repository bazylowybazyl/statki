// Generator statków 3D — ZŁOM, RUNDA 4 (styl 4, domyślny na stronie; ?zlom=3 — runda 3 co do bitu): sterta tarana
// z GRUBYCH PŁYT (kolejność płyt z czasu zgniotu, starsze w głąb i pod stertę, parametry płyt w wierszach 5–7 bufora
// złomu), NADMIAR pełnych kolumn jako bryły-płyty wzdłuż czoła styku, lista instancji płyt, punkt płyty dla pomiaru
// płynności (ten sam wzór co shader), WGSL materiałów i siatki płyt. Testy w Node, bez GPU i bez czasu ściany; fizyka
// z ziarnem.
// node --test tests/statki3dZlom4.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three/webgpu';

import { MATERIALY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, NASTAWY_ZYWE } from '../dema/statki-3d/obraz/materialy.js';
import { wzorPlyty } from '../dema/statki-3d/obraz/okret.js';
import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { ZlomOkretu, LOS, NASTAWY_ZLOMU, WIERSZE_ZLOMU, WIERSZE_BRYLY, odrzutDroga } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Odcisk STYLU 3: los, wiersze 0–4 bufora złomu, cała tabela brył, wiersz 3 stanu (wzór jak przy zapisie wzorca). */
function odcisk3(z, st) {
  const h = createHash('sha256'), N = z.N;
  const tz = new Float32Array(N * WIERSZE_ZLOMU * 4); z.zapiszZlom(tz, 0);
  const zl = new Float32Array(N * 20);
  for (let k = 0; k < N; k++) for (let j = 0; j < 20; j++) zl[k * 20 + j] = tz[k * WIERSZE_ZLOMU * 4 + j];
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

test('styl 3 (?zlom=3): losy, bufor złomu (wiersze 0–4), tabela brył i wiersz 3 co do bitu jak w rundzie 3 (odcisk zapisany przed zmianą)', () => {
  // wzorzec: .tmp/statki-3d/zrzuty/zlom4/narz/odcisk-runda3.mjs na zlom.js rundy 3 (ten sam przebieg i ziarna)
  const W = { trafienie: 'f477637faf335785', taranGra: '0af9581fbbc3af78/e424c936ba0a3fb3', taranTaran: 'ff93e6812f63d301/d1543f2bbde3a7c0', ciecie: '7e4ecd39d5cae49c' };
  const wyn = {};
  zZiarnem(11, () => {
    const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 }); const z = new ZlomOkretu({ siatka: c.siatka, styl: 3 });
    let st = c.stan(); st.zlom = z; c.traf(100, 3040, 'yamato', { sonda: 12 }); st = c.stan(); z.aktualizuj(st);
    wyn.trafienie = odcisk3(z, st); c.zwolnij();
  });
  for (const [nazwa, kroki, styk] of [['taranGra', 120, 'gra'], ['taranTaran', 160, 'taran']]) {
    zZiarnem(23, () => { const r = taran(800, kroki, styk, 3); wyn[nazwa] = odcisk3(r.za, r.sa) + '/' + odcisk3(r.zb, r.sb); r.a.zwolnij(); r.b.zwolnij(); });
  }
  zZiarnem(37, () => {
    const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 }); const z = new ZlomOkretu({ siatka: c.siatka, styl: 3 }); let st = c.stan(); st.zlom = z;
    c.tnij(-80, 3000 - 260, -40, 3000 + 260, {}); st = c.stan(); z.aktualizuj(st);
    for (let i = 0; i < 30; i++) { krokCial([c]); st = c.stan(); z.aktualizuj(st); }
    wyn.ciecie = odcisk3(z, st);
  });
  assert.deepEqual(wyn, W);
});

test('styl 4, taran: te same zgniecione komórki co styl 3 (złom + nadmiar); płyty kolumny od najnowszej przy czole, starsze w głąb i za stertą', () => {
  const r3 = zZiarnem(23, () => taran(800, 160, 'taran', 3));
  const r4 = zZiarnem(23, () => taran(800, 160, 'taran', 4));
  const N = NASTAWY_ZLOMU, cs = r4.s.cs;
  for (const [z3, z4] of [[r3.za, r4.za], [r3.zb, r4.zb]]) {
    const zg3 = [], zg4 = [];
    for (let k = 0; k < z3.N; k++) {
      if (z3.los[k] === LOS.ZLOM || z3.los[k] === LOS.BRYLA_ZE_ZLOMU) zg3.push(k);
      if (z4.los[k] === LOS.ZLOM || z4.los[k] === LOS.BRYLA_ZE_ZLOMU || z4.zNadmiaru[k]) zg4.push(k);
    }
    assert.deepEqual(zg4, zg3, 'fizyka i podpory bez zmian — zbiór zgniecionych komórek ten sam');
    // kolumny: kolejność z chwili zgniotu, głębokości δ = (½ − wcisk4) bok − odstęp
    const kol = new Map();
    for (let k = 0; k < z4.N; k++) if (z4.los[k] === LOS.ZLOM) { const s = z4.podpora[k]; if (!kol.has(s)) kol.set(s, []); kol.get(s).push(k); }
    let pelne = 0;
    for (const ks of kol.values()) {
      ks.sort((p, q) => z4.tZg[q] - z4.tZg[p] || (cs * (0.5 - N.wcisk4) - z4.odstep[p]) - (cs * (0.5 - N.wcisk4) - z4.odstep[q]));
      const d = ks.map((k) => cs * (0.5 - N.wcisk4) - z4.odstep[k]);
      for (let i = 1; i < d.length; i++) assert.ok(d[i] > d[i - 1] - 1e-3, 'starsza płyta głębiej');
      const sp = ((N.stos4 - N.delta4) * cs) / N.plytWidac4;
      for (let i = 0; i < d.length; i++) {
        assert.ok(Math.abs(d[i] - (N.delta4 * cs + i * sp)) < 1e-3, `płyta ${i}: δ ${d[i]}`);
        if (i >= N.plytWidac4) { assert.ok(d[i] >= N.stos4 * cs - 1e-3, 'dalsza za stertą (shader chowa ją stopniowo)'); pelne++; }
      }
      // różnica głębokości z przejścia (wiersz 1 .z, .w) gaśnie do zera po przejściu
      for (const k of ks) { assert.ok(z4.grub[k] > 0); assert.ok(Math.abs(z4._zanik(k, z4.tR[k] + 1)[0]) < 1e-6); }
    }
    assert.ok(kol.size > 10, 'kolumny płyt');
    // parametry płyt (wiersze 5–7)
    for (const ks of kol.values()) for (const k of ks) {
      const P = z4.plyta.subarray(k * 12, k * 12 + 12);
      assert.ok(P[0] > 0.45 && P[0] < 0.9 && P[1] > 1.0 && P[1] < 1.4 && P[2] > 0.85 && P[2] < 1.25, 'kąty pochylenia 30–78°');
      assert.ok(Math.abs(P[5]) > 0.34 && Math.abs(P[5]) < 0.7 && P[6] >= 0.35 && P[6] <= 0.65, 'jedno załamanie 20–40°');
      assert.ok(P[8] >= 0.86 && P[8] <= 1 && P[9] >= 0.92 && P[9] <= 1.05 && P[10] >= 0.12 && P[10] <= 0.2, 'naturalna skala i grubość');
      assert.ok(P[11] === 1 || P[11] === -1);
    }
    const tz = new Float32Array(z4.N * WIERSZE_ZLOMU * 4); z4.zapiszZlom(tz, 0);
    const k0 = [...kol.values()][0][0], o = k0 * WIERSZE_ZLOMU * 4;
    for (let j = 0; j < 12; j++) assert.ok(Math.abs(tz[o + 20 + j] - z4.plyta[k0 * 12 + j]) < 1e-6, 'wiersze 5–7 w buforze');
    // lista instancji płyt
    const L = new Float32Array(z4.N);
    const n = z4.listaPlyt(L, LOS.ZLOM);
    assert.equal(n, [...kol.values()].reduce((a, v) => a + v.length, 0));
    for (let i = 0; i < n; i++) assert.equal(z4.los[L[i]], LOS.ZLOM);
  }
  assert.equal(r3.za.listaPlyt(new Float32Array(r3.za.N)), 0, 'styl 3 bez płyt');
  for (const r of [r3, r4]) { r.a.zwolnij(); r.b.zwolnij(); }
});

test('styl 4, nadmiar pełnej kolumny: jedna bryła-płyta (bez dolnej), w bok wzdłuż czoła styku 20–60 j/s ponad prędkość komórki, wolny obrót', () => {
  const r = zZiarnem(23, () => taran(800, 160, 'taran', 4));
  const N = NASTAWY_ZLOMU;
  let ile = 0;
  for (const z of [r.za, r.zb]) {
    for (let k = 0; k < z.N; k++) {
      if (!z.zNadmiaru[k]) continue;
      ile++;
      assert.equal(z.los[k], LOS.BRYLA);
      const i = z.bryla[k];
      assert.ok(i >= 0 && z.b.zywa[i] === 1);
      assert.equal(z.brylaDol[k], -1, 'bez dolnej bryły — cała komórka w jednej płycie');
      assert.equal(z.plyta[k * 12 + 11], 2, 'znacznik nadmiaru dla shadera (wiersz 7 .w)');
      assert.ok(Math.abs(z.b.pz[i] - (z.zP[k] - z.cs * 0.08)) < 1e-3, 'środek obrotu na wysokości pokładu');
      // stały ruch = w poprzek kierunku zgniotu (świat: obrót pozy śmierci); ruch komórki — człon odrzutu (wygasa jak
      // hamowanie okrętów: k = |v| / droga4), przesunięcie startu odjęte w pozie
      const st = r.sa.zlom === z ? r.sa : r.sb;
      const vx = z.b.vx[i], vy = z.b.vy[i], vz = z.b.vz[i];
      const cx = st.smierc[k * 4 + 1], cy = st.smierc[k * 4 + 2], cz = st.smierc[k * 4 + 3];
      assert.ok(Math.abs(z.b.v0x[i] - cx) < 1e-3 && Math.abs(z.b.v0y[i] - cy) < 1e-3 && Math.abs(z.b.v0z[i] - cz) < 1e-3, 'ruch okrętów w miejscu styku');
      const vc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      assert.ok(Math.abs(z.b.k0[i] - Math.min(3, Math.max(0.15, vc / N.droga4))) < 1e-4, 'wygasa jak hamowanie okrętów');
      // start dokładnie z miejsca komórki: pozycja bryły w chwili oderwania = środek bryły w pozie oderwania (bez skoku τ)
      const p0 = [0, 0, 0]; z.pozycjaBryly(i, z.b.t0[i], p0);
      const X0 = z.b.pc[i] * z.b.px[i] - z.b.ps[i] * z.b.py[i] + z.b.ptx[i] + cx * odrzutDroga(z.b.k0[i], 0);
      assert.ok(Math.abs(p0[0] - X0) < 1e-2, 'bez skoku na starcie');
      const p1 = [0, 0, 0]; z.pozycjaBryly(i, z.b.t0[i] + 10, p1);
      const drogaX = p1[0] - p0[0], drogaY = p1[1] - p0[1];
      assert.ok(Math.sqrt(drogaX * drogaX + drogaY * drogaY) < N.droga4 + N.vBok4Max * 10 + 1, 'po 10 s blisko wraków, nie tysiące j. dalej');
      const vb = Math.sqrt(vx * vx + vy * vy);
      assert.ok(vb >= N.vBok4 - 1e-3 && vb <= N.vBok4Max + 1e-3, `prędkość w bok ${vb}`);
      assert.ok(Math.abs(vz) <= vb * N.wznos4 + 1e-3, 'lekko w górę albo w dół');
      const c = st.smiercPoza[k * 4], s = st.smiercPoza[k * 4 + 1], l = Math.sqrt(c * c + s * s);
      const dx = (c * z.kierX[k] - s * z.kierY[k]) / l, dy = (s * z.kierX[k] + c * z.kierY[k]) / l;
      assert.ok(Math.abs(vx * dx + vy * dy) < vb * 1e-3, 'wzdłuż czoła styku (nie przez taranującego)');
      const w = Math.sqrt(z.b.wx[i] ** 2 + z.b.wy[i] ** 2 + z.b.wz[i] ** 2);
      assert.ok(w <= N.obrot4 + 1e-6 && w > 0, 'wolny obrót');
    }
  }
  assert.ok(ile > 0, 'nadmiar w taranie 800');
  r.a.zwolnij(); r.b.zwolnij();
});

test('styl 4: punkt płyty (wzór shadera) — przy zgniocie leży na pokładzie komórki, potem w stercie; ciągły w czasie (240 Hz)', () => {
  const r = zZiarnem(23, () => taran(800, 160, 'taran', 4));
  const z = r.zb, Nz = { plytaWstaje: NASTAWY_ZYWE.plytaWstaje, plytaWznos: NASTAWY_ZYWE.plytaWznos };
  let k = -1;
  for (let q = 0; q < z.N; q++) if (z.los[q] === LOS.ZLOM && (k < 0 || z.tZg[q] > z.tZg[k])) k = q;
  assert.ok(k >= 0);
  const p = [0, 0, 0], s = z.podpora[k], cs = z.cs;
  // tuż po zgniocie (a = 0, przejście jeszcze trwa — miejsce startu): daleka krawędź = środek komórki + σ d · ½ bok
  const t0 = z.tZg[k];
  // bez przejścia warstwy (Δ = 0) — sama geometria płyty
  const dX = z.dX[k], dY = z.dY[k], vX = z.vX[k], vY = z.vY[k];
  z.dX[k] = 0; z.dY[k] = 0; z.vX[k] = 0; z.vY[k] = 0;
  z.punktPlyty4(k, t0, 0, 0, 0, 0, Nz, p);
  const off = z.odstep[k], sig = z.plyta[k * 12 + 11];
  const Bx = z._sx(s) - z.kierX[k] * off, By = z._sy(s) - z.kierY[k] * off;
  assert.ok(Math.abs(p[0] - (Bx + z.kierX[k] * sig * cs * 0.5)) < 1e-3 && Math.abs(p[1] - (By + z.kierY[k] * sig * cs * 0.5)) < 1e-3, 'a = 0: płaska płyta na miejscu warstwy');
  assert.ok(Math.abs(p[2] - z.zP[k]) < 1e-3, 'a = 0: na wysokości pokładu komórki');
  z.punktPlyty4(k, t0 + 2, 0, 0, 0, 0, Nz, p);
  assert.ok(p[2] > z.zP[s] + 0.25 * cs, `a = 1: płyta pochylona w stercie (z ${p[2]})`);
  z.dX[k] = dX; z.dY[k] = dY; z.vX[k] = vX; z.vY[k] = vY;
  // ciągłość: klatki 240 Hz przez wstawanie i przejście warstwy — skok między klatkami ograniczony
  let maks = 0;
  const q = [0, 0, 0];
  z.punktPlyty4(k, t0 - 0.01, 0, 0, 0, 0, Nz, q);
  for (let i = 1; i < 240; i++) {
    z.punktPlyty4(k, t0 - 0.01 + i / 240, 0, 0, 0, 0, Nz, p);
    maks = Math.max(maks, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
  }
  assert.ok(maks < 0.15 * cs, `największy krok między klatkami ${maks.toFixed(3)} j.`);
  r.a.zwolnij(); r.b.zwolnij();
});

test('WGSL stylu 4: pancerz (płyta pokładu, rdzeń, bryła nadmiaru, wiersze 5–7) bez nowych zmiennych między etapami; siatka płyt — instancje, lista s3dPlyty', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const materialy = utworzMaterialy(MATERIALY);
  const buduj = (siatka, m) => {
    const b = renderer.backend.createNodeBuilder(siatka, renderer);
    b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
    b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
    b.context.material = m;
    b.build();
    return { v: b.vertexShader, f: b.fragmentShader };
  };
  {
    const m = materialy.rodzaje.pancerz;
    const g = new THREE.BufferGeometry();
    const ib = new THREE.InterleavedBuffer(new Float32Array(19 * 3), 19);
    for (const [n, s, o] of [['position', 3, 0], ['normal', 3, 3], ['aDane', 4, 6], ['aDane2', 4, 10], ['aKomorka', 1, 14], ['aKawalek', 4, 15]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o));
    const siatka = new THREE.Mesh(g, m); siatka.userData.s3d = materialy.dla('pancerz').wartosci;
    const { v, f } = buduj(siatka, m);
    assert.ok(/3\.5/.test(v) && /3\.5/.test(f), 'gałąź stylu 4 (uniform stylu ≥ 3,5)');
    assert.ok(/12\.0\s*\)\s*\+\s*7\.0/.test(v), 'wiersz 7 bufora złomu (parametry płyty) w wierzchołkach');
    const zm = v.match(/struct VaryingsStruct \{[\s\S]*?\}/);
    assert.ok(zm && zm[0].split('\n').filter((l) => /@location/.test(l)).length <= 11, 'zmiennych między etapami najwyżej tyle co w rundzie 3 (limit pipeline’u)');
    assert.ok(!/NaN|undefined|Infinity/.test(v + f));
  }
  {
    const m = materialy.plyty.material;
    const wz = wzorPlyty();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', wz.position); g.setAttribute('normal', wz.normal); g.setAttribute('aPlyta', wz.aPlyta); g.setIndex(wz.index);
    g.instanceCount = 1;
    const siatka = new THREE.Mesh(g, m); siatka.userData.s3d = materialy.dla('pancerz').wartosci;
    const { v, f } = buduj(siatka, m);
    assert.ok(/instance_index|instanceIndex/.test(v), 'instancje');
    assert.ok(/s3dPlyty/.test(v), 'lista komórek płyt');
    assert.ok(/12\.0\s*\)\s*\+\s*7\.0/.test(v), 'wiersz 7 bufora złomu');
    assert.ok(!/NaN|undefined|Infinity/.test(v + f));
    assert.ok(materialy.plyty.lista.tablica.length >= 4096);
  }
  // wzorzec płyty: dwa odcinki, wierzch / spód / krawędzie, każda krawędź siatki dzielona przez dwa trójkąty (bryła zamknięta
  // po złożeniu — poszarpanie z haszu miejsca wierzchołka jest takie samo w każdej ścianie)
  const wz = wzorPlyty(), P = wz.position.array, I = wz.index.array, A = wz.aPlyta.array;
  const klucz = (i) => `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
  const kr = new Map();
  for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) {
    const a = klucz(I[t + j]), b = klucz(I[t + (j + 1) % 3]);
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    kr.set(k, (kr.get(k) || 0) + 1);
  }
  const otwarte = [...kr.entries()].filter(([k, n]) => n !== 2 && !/^0\.5,|\|0\.5,/.test(k));
  assert.equal(otwarte.length, 0, 'bez otwartych krawędzi poza szwem załamania');
  const role = new Set(); for (let i = 0; i < A.length; i += 4) role.add(A[i]);
  assert.deepEqual([...role].sort(), [0, 1, 2]);
  assert.ok(wz.trojkaty >= 64 && wz.trojkaty <= 160);
});
