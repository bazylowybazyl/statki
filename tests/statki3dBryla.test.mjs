// Generator statków 3D — PIONOWY OKRĘT jako BRYŁA 3D (scena `pion`; dema/statki-3d/fizyka/bryla.js, obraz/bryla.js):
// kratownica 3D z szablonu płaskiej siatki zderzeń, poza model → świat (oś długości w pionie), pas broni (cel nad / pod
// pasem — chybia), rzaz przez przekrój i rozpad na połowy, zawieszenie, taran płaskiego okrętu (krok wspólny), obraz:
// materiały 3D (WGSL, ten sam graf = ten sam kod, płaskie bez zmian), bufor stanu, kopie wraków, macierze = rama × poza,
// sprawdzenie przypięcia (fizyka/sprawdzBryla.js). Testy w Node, bez GPU i bez czasu ściany.
// node --test tests/statki3dBryla.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

import { HullBodies } from '../src/game/hullBodies.js';
import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, utworzMaterialyBryly } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz } from '../dema/statki-3d/obraz/okret.js';
import { BrylaObraz } from '../dema/statki-3d/obraz/bryla.js';
import { utworzScene } from '../dema/statki-3d/obraz/scena.js';
import { indeksNajblizszych } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijCzesc, kawalkiCzesci } from '../dema/statki-3d/fizyka/przypiecie.js';
import {
  strukturaBryly, utworzBryleOkretu, indeksNajblizszych3, kotwica3, kotwicaWierzcholka3, komorka3, trafPromienBryly, PAS_BRONI, ORIENTACJA_PION
} from '../dema/statki-3d/fizyka/bryla.js';
import { sprawdzBryly } from '../dema/statki-3d/fizyka/sprawdzBryla.js';

const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);

/** Węzły ciał bryły: silnik (nodeWorld) kontra poza stanu × środek komórki + wgniecenie. */
function bladPozy(b, st) {
  let max = 0, n = 0;
  const w = { x: 0, y: 0, z: 0 }, o = [0, 0, 0];
  for (let nr = 0; nr < st.liczbaCial; nr++) {
    const e = b.encja(nr), h = e?.beamHull;
    if (!h || h.entity !== e || h.body.dead) continue;
    const s = h.body.nodeStore;
    for (let i = 0; i < s.count; i++) {
      if (!s.active[i]) continue;
      HullBodies.nodeWorld(h, i, w);
      const k = s.ix[i] + s.iy[i] * st.nx + s.iz[i] * st.nx * st.ny;
      assert.equal(st.cialo[k], nr, `komórka ${k} węzła ciała ${nr}`);
      b.naSwiat(nr, st.X0 + (s.ix[i] + 0.5) * st.cs + st.przesun[k * 3], st.Y0 + (s.iy[i] + 0.5) * st.cs + st.przesun[k * 3 + 1],
        st.Z0 + (s.iz[i] + 0.5) * st.cs + st.przesun[k * 3 + 2], o);
      max = Math.max(max, Math.abs(o[0] - w.x), Math.abs(o[1] + w.y), Math.abs(o[2] - w.z));
      n++;
    }
  }
  return { max, n };
}

test('bryła: kratownica 3D z szablonu płaskiej siatki, jedna składowa, spoczynek = latticeMin + (i + ½)·cs, masa = okręt płaski', () => {
  const S = strukturaBryly();
  const s = S.siatka3;
  assert.equal(s.cs, 15);
  assert.equal(s.X0, S.siatka2.X0); assert.equal(s.Y0, S.siatka2.Y0);
  assert.ok(S.wezly > 3000 && S.wezly < 8000, `węzły ${S.wezly}`);
  assert.ok(S.belki > 5 * S.wezly, `belki ${S.belki}`);
  assert.equal(S.mostki, 0, 'kratownica spójna bez mostków');
  // kolumny = szablon płaski (każda kolumna szablonu ma komórkę 3D, poza nim nic)
  const N2 = s.nx * s.ny;
  for (let k = 0; k < N2; k++) {
    let ile = 0;
    for (let iz = 0; iz < s.nz; iz++) ile += S.szablon3[k + iz * N2];
    assert.equal(ile > 0, S.szablon2[k] === 1, `kolumna ${k}`);
  }
  const b = utworzBryleOkretu({ x: 0, y: 0 });
  const body = b.okret.beamHull.body;
  blisko(body.mass, S.masaPlaska, 1e-6 * S.masaPlaska, 'masa zderzeń');
  const ns = body.nodeStore, lm = body.latticeMin;
  for (let i = 0; i < ns.count; i++) {
    blisko(ns.ox[i], lm.x + (ns.ix[i] + 0.5) * s.cs, 1e-9); blisko(ns.oz[i], lm.z + (ns.iz[i] + 0.5) * s.cs, 1e-9);
  }
  b.zwolnij();
});

test('bryła w pionie: dziób (+X modelu) w górę, pokład (+Z) ku +Y świata, płaszczyzna gry w połowie długości; poza = węzły silnika', () => {
  const b = utworzBryleOkretu({ x: 100, y: -50 });
  const st = b.stan();
  const r = st.ciala[0];
  // świat ← model: kolumny macierzy = obrazy osi modelu
  blisko(r.m[2], 0, 1e-12); blisko(r.m[8], 0, 1e-12);
  blisko(r.m[6], 1, 1e-12, '+X modelu → +Z świata');
  blisko(r.m[4] * 0 + r.m[5], 1, 1e-12, '+Z modelu → +Y świata');
  blisko(r.m[0] * 0 + r.m[1], 1, 1e-12, '+Y modelu → +X świata');
  blisko(r.tx, 100, 1e-9); blisko(r.ty, -50, 1e-9); blisko(r.tz, 0, 1e-9);
  blisko(r.pochylenie, 0, 1e-6);
  const p = bladPozy(b, st);
  assert.ok(p.n > 3000 && p.max < 1e-6, `błąd pozy ${p.max} (${p.n} węzłów)`);
  // zasięg w pionie ~±310 j., przekrój w pasie broni ~30% węzłów
  const prz = b.przekrojWPasie();
  assert.ok(prz.wPasie > 0.2 * prz.wezly && prz.wPasie < 0.4 * prz.wezly, `w pasie ${prz.wPasie} / ${prz.wezly}`);
  assert.ok(prz.y1 + 50 > 40 && prz.y0 + 50 < -30 && prz.x1 - 100 > 150 && prz.x0 - 100 < -150, `przekrój ${JSON.stringify(prz)}`);
  assert.deepEqual({ ...ORIENTACJA_PION }, { x: -0.5, y: -0.5, z: -0.5, w: 0.5 });
  b.zwolnij();
});

test('pas broni: cel nad / pod pasem — chybienie bez strat; cel w pasie — krater na wysokości węzła pasa', () => {
  const b = utworzBryleOkretu({ x: 0, y: 0 });
  const przed = b.stan().cialo.filter((c) => c === 0).length;
  // punkt pokładu nad pasem (model x = 200 → z świata 200) — broń leci w płaszczyźnie gry i tam nie sięga
  const p = b.naSwiat(0, 200, 0, 40);
  const nad = b.traf(p[0], p[1], 'yamato', { z: p[2], kierunek: [0, -1] });
  assert.equal(nad.poza, true); assert.equal(nad.zabite, 0);
  const q = b.naSwiat(0, -220, 0, 40);
  assert.equal(b.traf(q[0], q[1], 'armata', { z: q[2], kierunek: [0, -1] }).zabite, 0, 'pod pasem — chybienie');
  assert.equal(b.stan().cialo.filter((c) => c === 0).length, przed, 'nic nie zginęło');
  assert.equal(b.licz.strzalyPozaPasem, 2);
  // w pasie: pocisk z +Y w pokład
  const w = b.naSwiat(0, 20, 0, 40);
  const r = b.traf(w[0], w[1], 'yamato', { z: w[2], kierunek: [0, -1] });
  assert.equal(r.poza, false);
  assert.ok(r.zabite > 10, `zabite ${r.zabite}`);
  assert.ok(Math.abs(r.z) <= PAS_BRONI + 7.5 + 1e-6, `krater w pasie (z ${r.z})`);
  const st = b.stan();
  assert.ok(st.liczbaNowych === r.zabite, 'nowe śmierci = zabite');
  // komórki zabite trafieniem mają pęd broni (vz ≠ 0 — 3D) i pozę śmierci
  let zPedem = 0;
  for (let j = 0; j < st.liczbaNowych; j++) { const k = st.noweSmierci[j]; if (Math.abs(st.smierc[k * 4 + 3]) > 1e-3) zPedem++; blisko(st.smierc[k * 4], st.czas, 1e-9); }
  assert.ok(zPedem > r.zabite / 2, 'kawałki z pędem w 3D');
  b.zwolnij();
});

test('rzaz przez cały przekrój w pasie: bryła rozpada się na górną i dolną połowę (dwa duże ciała, rozłączne zakresy kolumn ix)', () => {
  const b = utworzBryleOkretu({ x: 0, y: 0 });
  const r = b.tnijPrzekroj();
  assert.ok(r.przejscia >= 2 && r.zabite > 200, `przejścia ${r.przejscia}, zabite ${r.zabite}`);
  for (let i = 0; i < 30; i++) b.krok(1 / 60);
  const st = b.stan();
  const duze = [];
  for (let k = 0; k < st.liczbaCial; k++) if (st.ciala[k].zywe > 500) duze.push(k);
  assert.equal(duze.length, 2, `duże ciała: ${duze.map((k) => st.ciala[k].zywe)}`);
  // górna połowa nad pasem, dolna pod: ix (oś długości) rozłączne
  const ix = duze.map((k) => { let a = 99, z = -1; for (let c = 0; c < st.N; c++) if (st.cialo[c] === k) { const x = (c % (st.nx * st.ny)) % st.nx; a = Math.min(a, x); z = Math.max(z, x); } return [a, z]; });
  assert.ok(ix[0][1] < ix[1][0] || ix[1][1] < ix[0][0], `kolumny ${JSON.stringify(ix)}`);
  const zc = duze.map((k) => st.ciala[k].z);
  assert.ok(Math.max(...zc) > 100 && Math.min(...zc) < -100, `środki mas ${zc}`);
  const p = bladPozy(b, st);
  assert.ok(p.max < 1e-6, `poza wraków ${p.max}`);
  b.zwolnij();
});

test('zawieszenie: z, prędkość pionowa i pochylenie trzymane po każdym kroku; bez zawieszenia taran wypycha bryłę z płaszczyzny', () => {
  for (const zaw of [true, false]) {
    const b = utworzBryleOkretu({ x: 0, y: 0 });
    b.zawieszenie = zaw;
    const prz = b.przekrojWPasie();
    const t = utworzCialoOkretu(); const sa = t.siatka; t.zwolnij();
    const p = utworzCialoOkretu({ x: 0, y: prz.y1 + 7.5 + sa.X0 + sa.nx * sa.cs + 20, kat: -Math.PI / 2 });
    p.okret.vy = 300;
    const z0 = b.okret.beamHull.body.pos.z;
    for (let i = 0; i < 90; i++) krokCial([p, b], 1 / 60);
    const st = b.stan(), r = st.ciala[0];
    const sp = p.stan().ciala[0];
    assert.ok(Math.sqrt(r.vx * r.vx + r.vy * r.vy) > 60, `bryła dostała pęd (${r.vy.toFixed(1)})`);
    assert.ok(-sp.vy < 260, `okręt płaski zwolnił (${sp.vy.toFixed(1)})`);
    for (const v of [r.tx, r.ty, r.tz, r.vx, r.vy, r.vz, sp.tx, sp.ty]) assert.ok(Number.isFinite(v));
    if (zaw) {
      blisko(b.okret.beamHull.body.pos.z, z0, 0.5, 'z (rozpad węzłów przesuwa środek masy)');
      blisko(r.vz, 0, 1e-12); blisko(r.pochylenie, 0, 1e-6, 'pochylenie');
    } else {
      assert.ok(Math.abs(r.z - z0) > 5 || r.pochylenie > 1, `swobodna bryła wypchnięta (z ${r.z.toFixed(1)}, pochylenie ${r.pochylenie.toFixed(1)})`);
    }
    b.zwolnij(); p.zwolnij();
  }
});

test('kotwice obrazu: wierzchołek z płaskim przypięciem → komórka szablonu w TEJ SAMEJ kolumnie (zakresy kopii bez zapasu)', () => {
  const S = strukturaBryly(), s = S.siatka3, ind = indeksNajblizszych3(s, S.szablon3);
  const N2 = s.nx * s.ny;
  let n = 0;
  for (let c = 0; c < N2; c++) {
    if (!S.szablon2[c]) continue;
    for (const z of [-200, -60, -40, 0, 33, 80, 140]) {
      const k = kotwicaWierzcholka3(s, ind, c, 0, 0, z);
      assert.ok(k >= 0 && S.szablon3[k] === 1, `kolumna ${c}, z ${z}`);
      assert.equal(k % N2, c, 'ta sama kolumna');
      n++;
    }
  }
  assert.ok(n > 5000);
  // bez przypięcia: kotwica punktu (komórka szablonu pod nim albo najbliższa)
  const k = kotwicaWierzcholka3(s, ind, -1, 0, 0, 0);
  assert.equal(k, kotwica3(s, ind, 0, 0, 0));
  assert.ok(S.szablon3[k] === 1);
});

test('celowanie: promień z ukosa trafia najbliższą żywą komórkę bryły; przez martwą leci dalej', () => {
  const b = utworzBryleOkretu({ x: 0, y: 0 });
  const st = b.stan();
  const out = { k: -1, x: 0, y: 0, z: 0, t: 0 };
  // z +Y (od strony pokładu) poziomo w −Y na wysokości z = 0: pierwsza komórka pokładu
  assert.ok(trafPromienBryly([0, 500, 0], [0, -1, 0], st, out, 1));
  assert.equal(out.k, 0);
  assert.ok(out.z > 0 && out.z < 90, `trafiony pokład (z modelu ${out.z.toFixed(1)})`);
  assert.equal(st.cialo[komorka3(st, out.x, out.y, out.z)], 0);
  // rama przesunięta: ten sam punkt świata
  const r2 = { k: -1 };
  assert.ok(trafPromienBryly([10, 500, 0], [0, -1, 0], st, r2, 1, { c: 1, s: 0, tx: 10, ty: 0 }));
  blisko(r2.z, out.z, 1e-6);
  b.zwolnij();
});

// — obraz —
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scenaTestu = utworzScene();
function zbudujWGSL(siatka) {
  const bld = renderer.backend.createNodeBuilder(siatka, renderer);
  bld.material = siatka.material;
  bld.scene = scenaTestu.scena;
  bld.camera = new THREE.OrthographicCamera();
  const lightsNode = renderer.lighting.getNode(bld.scene, bld.camera);
  lightsNode.setLights([scenaTestu.slonce, scenaTestu.wypelnienie]);
  bld.lightsNode = lightsNode;
  bld.context.material = siatka.material;
  bld.build();
  return { vertex: bld.vertexShader, fragment: bld.fragmentShader };
}

/** Pudło jako Czesc (płaskie normalne). */
function pudlo(warstwa, material, a, b) {
  const sciany = [
    [[0, 0, 1], [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]]],
    [[0, 0, -1], [[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]]]],
    [[1, 0, 0], [[b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]]]],
    [[-1, 0, 0], [[a[0], b[1], a[2]], [a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]]]],
    [[0, 1, 0], [[b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], b[1], b[2]], [b[0], b[1], b[2]]]],
    [[0, -1, 0], [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]]]
  ];
  const pos = [], nor = [], dane = [], idx = [];
  sciany.forEach(([n, rogi], s) => {
    for (const r of rogi) { pos.push(...r); nor.push(...n); dane.push(0, 0.9, 1, 0); }
    idx.push(s * 4, s * 4 + 1, s * 4 + 2, s * 4, s * 4 + 2, s * 4 + 3);
  });
  return { warstwa, material, pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx), dane: new Float32Array(dane) };
}
/** Płyta z siatką kwadratów `krok` j. (wierzchołki wspólne) — żeby kawałki komórek miały co dzielić. */
function plyta(x0, x1, y0, y1, z, krok, material = 'pancerz') {
  const nx = Math.round((x1 - x0) / krok), ny = Math.round((y1 - y0) / krok);
  const pos = [], nor = [], dane = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pos.push(x0 + i * krok, y0 + j * krok, z); nor.push(0, 0, 1); dane.push(0, 0.8, 1, 0); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
  return { warstwa: 'pancerz', material, pos: new Float32Array(pos), nor: new Float32Array(nor), dane: new Float32Array(dane), idx: new Uint32Array(idx) };
}

/** Okręt próbny przypięty jak na stronie (przypnijCzesc + kawalkiCzesci na siatce płaskiej) i bryła z tej geometrii. */
function scenaObrazu() {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  c.zwolnij();
  const czesci = [
    plyta(-300, 300, -150, 150, 32, 6),
    pudlo('szkielet', 'stal', [-280, -60, -38], [280, 60, 20]),
    pudlo('systemy', 'miedz', [-200, 20, 0], [200, 26, 6]),
    pudlo('emisja', 'okno', [-150, -41, 34], [-140, -40, 38]),
  ];
  for (const cz of czesci) {
    let r = przypnijCzesc(cz, s, ind);
    r = kawalkiCzesci({ ...r, komorka: r.komorka }, s);
    Object.assign(cz, { pos: r.pos, nor: r.nor, idx: r.idx, dane: r.dane, komorka: r.komorka, kawalek: r.kawalek });
  }
  const dane = { bounds: { min: [-306, -188, -41], max: [306, 188, 60] }, czesci };
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj(dane, { siatka: s });
  const mb = utworzMaterialyBryly(materialy);
  const S = strukturaBryly();
  const ind3 = indeksNajblizszych3(S.siatka3, S.szablon3);
  assert.equal(mb.ustawSiatke(S.siatka3, ind3), true);
  const obraz = new BrylaObraz({ materialy, materialyBryly: mb, warstwy: WARSTWY });
  obraz.zbudujZ(okret);
  return { okret, obraz, materialy, mb, ind3, S };
}

function sprawdz(obraz, b, st, ind3, rama) {
  const KROK = 19;
  const opis = (m, zrodlo, cialo) => {
    const arr = m.geometry.attributes.position.data.array, dr = m.geometry.drawRange;
    return { zrodlo, cialo, widoczna: m.visible, idx: m.geometry.index.array, start: dr.start, count: dr.count, macierz: Array.from(m.matrix.elements),
      pos: (v) => [arr[v * KROK], arr[v * KROK + 1], arr[v * KROK + 2]], kaw: (v) => [arr[v * KROK + 15], arr[v * KROK + 16], arr[v * KROK + 17]], kom: (v) => arr[v * KROK + 14] };
  };
  const siatki = obraz.siatki.map((m, i) => opis(m, i, 0));
  for (const k of obraz.kopie) siatki.push(opis(k, obraz.siatki.indexOf(k.userData.oryginal), k.userData.s3dCialo));
  const ciala = [];
  for (let nr = 0; nr < st.liczbaCial; nr++) {
    const e = b.encja(nr), h = e && e.beamHull;
    if (!h || h.entity !== e || h.body.dead) continue;
    ciala.push({ nr, wezly(cb) { const s = h.body.nodeStore; for (let i = 0; i < s.count; i++) { if (!s.active[i]) continue; const w = HullBodies.nodeWorld(h, i, {}); cb(s.ix[i], s.iy[i], s.iz[i], w.x, -w.y, w.z); } } });
  }
  return sprawdzBryly({ st, siatki, tablica: obraz.m3.stanKomorek.tablica, ind: ind3, kotwicaWierzcholka3, komorka3, rama, ciala });
}

test('obraz bryły: materiały 3D budują WGSL (ten sam graf = ten sam kod), płaskie materiały bez zmian; geometria wspólna z okrętem', () => {
  const { okret, obraz, materialy } = scenaObrazu();
  for (const s of [...okret.siatki, ...obraz.siatki]) s.receiveShadow = false;
  const plaskiPrzed = zbudujWGSL(okret.siatki.find((s) => s.userData.warstwa === 'pancerz'));
  for (const s of [...okret.siatki, ...obraz.siatki]) s.receiveShadow = false;
  assert.equal(obraz.siatki.length, okret.siatki.length);
  for (let i = 0; i < obraz.siatki.length; i++) {
    assert.equal(obraz.siatki[i].geometry.attributes.position.data, okret.siatki[i].geometry.attributes.position.data, 'atrybuty wspólne');
    assert.equal(obraz.siatki[i].geometry.index, okret.siatki[i].geometry.index, 'indeks wspólny');
    assert.notEqual(obraz.siatki[i].material, okret.siatki[i].material, 'materiał bryły');
    assert.ok(/\(bryła\)/.test(obraz.siatki[i].material.name));
  }
  const wynik = {};
  for (const s of obraz.siatki) {
    const w = zbudujWGSL(s);
    assert.ok(w.vertex.length > 2000 && w.fragment.length > 300, `${s.name}: kod ${w.vertex.length} / ${w.fragment.length}`);
    assert.ok(!/NaN|undefined|Infinity/.test(w.vertex + w.fragment), `${s.name}: bez NaN / undefined`);
    assert.ok(/s3dKomorki3/.test(w.vertex) && /s3dNajblizsze3/.test(w.vertex), `${s.name}: bufor stanu i kotwic bryły w etapie wierzchołków`);
    assert.ok(/aKawalek/.test(w.vertex));
    const r = s.material.name;
    if (wynik[r]) assert.equal(w.fragment, wynik[r], `${r}: ten sam graf — ten sam kod`);
    else wynik[r] = w.fragment;
  }
  assert.equal(Object.keys(wynik).length >= 3, true, 'trzy rodzaje');
  // płaski materiał: ten sam kod po zbudowaniu materiałów bryły (i jej shaderów)
  assert.equal(zbudujWGSL(okret.siatki.find((s) => s.userData.warstwa === 'pancerz')).fragment, plaskiPrzed.fragment);
  materialy.zwolnij();
});

test('obraz bryły: bufor stanu, macierz = rama × poza, wraki po rzazie w kopiach, obrys w pionie; sprawdzenie przypięcia', () => {
  const { obraz, ind3 } = scenaObrazu();
  const b = utworzBryleOkretu({ x: 40, y: -30 });
  const rama = { c: Math.cos(0.3), s: Math.sin(0.3), tx: 12, ty: -7 };
  let st = b.stan();
  obraz.ustawStan(st, rama);
  const T = obraz.m3.stanKomorek.tablica;
  for (let k = 0; k < st.N; k++) assert.equal(T[k * 16], st.cialo[k]);
  // macierz siatki: punkt modelu → rama(świat(punkt))
  const m = obraz.siatki[0].matrix.elements, p = [10, -20, 30], w = b.naSwiat(0, p[0], p[1], p[2]);
  const X = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], Y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], Z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
  blisko(X, rama.c * w[0] - rama.s * w[1] + rama.tx, 1e-6); blisko(Y, rama.s * w[0] + rama.c * w[1] + rama.ty, 1e-6); blisko(Z, w[2], 1e-6);
  const o = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  obraz.obrysCial(o, rama);
  assert.ok(o.max[2] > 290 && o.min[2] < -290, `obrys w pionie ${o.min[2]}…${o.max[2]}`);
  let r = sprawdz(obraz, b, st, ind3, rama);
  assert.equal(r.buforZgodny, true); assert.equal(r.rozjechane, 0); assert.equal(r.ukryteNadZywa, 0);
  assert.equal(r.widoczneNadMartwa, 0); assert.equal(r.nan, 0);
  assert.ok(r.poza.maxBlad < 1e-3, `poza ${r.poza.maxBlad}`);
  // rzaz przez przekrój → dwie połowy; obraz: kopia dla wraku, zakresy rozłączne
  b.tnijPrzekroj();
  for (let i = 0; i < 20; i++) b.krok(1 / 60);
  st = b.stan();
  obraz.ustawStan(st, rama);
  obraz.ustawPozy(rama, st.czas);
  r = sprawdz(obraz, b, st, ind3, rama);
  assert.equal(r.buforZgodny, true); assert.equal(r.ukryteNadZywa, 0, 'żywe komórki wraków rysuje kopia'); assert.equal(r.nan, 0);
  assert.ok(r.poza.maxBlad < 1e-3, `poza wraków ${r.poza.maxBlad}`);
  assert.ok(obraz.statystyki().kopieWidoczne > 0, 'kopie wraków widoczne');
  assert.ok(obraz.odlamki.some((x) => x.visible), 'kopie odłamków widoczne po rzazie');
  b.zwolnij();
});
