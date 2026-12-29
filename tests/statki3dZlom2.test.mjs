// Generator statków 3D — ZŁOM I BRYŁY, RUNDA 2 (styl 2, domyślny; ?zlom=1 — runda 1 co do bitu): bryły dzielone po
// wysokości i warstwie (górna, dolna, wnętrze przy ścianie krateru), odrzut i rozchylenie, stos o ograniczonej grubości,
// przejścia Hermite'a z ciągłą prędkością, pole wgnieceń obrazu gładkie w prędkości (c1), kopie brył bez wnętrza przy
// ścianie, WGSL gałęzi stylu 2 i maski pomiarowej. Testy w Node, bez GPU i bez czasu ściany; fizyka z ziarnem.
// node --test tests/statki3dZlom2.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three/webgpu';

import { MATERIALY, WARSTWY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, BRYLY_MAX, WIERSZE_BRYLY, WIERSZE_ZLOMU } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz } from '../dema/statki-3d/obraz/okret.js';
import { indeksNajblizszych } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijCzesc, kawalkiCzesci } from '../dema/statki-3d/fizyka/przypiecie.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { HistoriaWgniecen } from '../dema/statki-3d/fizyka/gladko.js';
import { ZlomOkretu, LOS, NASTAWY_ZLOMU, przejscie2, odrzutDroga, T_PRZEJSCIA, KOD_WARSTWY } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

/** `fn()` z Math.random z ziarnem (silnik gry losuje w odłamkach i wrakach) — przebieg powtarzalny. */
function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Odcisk pól RUNDY 1 (los, dwa wiersze złomu, cztery wiersze brył, wiersz 3 stanu) — ten sam wzór co przy zapisie wzorca. */
function odcisk(z, st) {
  const h = createHash('sha256');
  const N = z.N;
  const zl = new Float32Array(N * 8);
  for (let k = 0; k < N; k++) {
    zl[k * 8] = z.podpora[k]; zl[k * 8 + 1] = z.kierX[k]; zl[k * 8 + 2] = z.kierY[k]; zl[k * 8 + 3] = z.tR[k];
    zl[k * 8 + 4] = z.dX[k]; zl[k * 8 + 5] = z.dY[k]; zl[k * 8 + 6] = z.warstwa[k]; zl[k * 8 + 7] = 0;
  }
  const br = new Float32Array(z.M * 16), b = z.b;
  for (let i = 0; i < z.M; i++) {
    const o = i * 16;
    br[o] = b.px[i]; br[o + 1] = b.py[i]; br[o + 2] = b.pz[i]; br[o + 3] = b.t0[i];
    br[o + 4] = b.vx[i]; br[o + 5] = b.vy[i]; br[o + 6] = b.vz[i]; br[o + 7] = b.zywa[i];
    br[o + 8] = b.wx[i]; br[o + 9] = b.wy[i]; br[o + 10] = b.wz[i]; br[o + 11] = 0;
    br[o + 12] = b.pc[i]; br[o + 13] = b.ps[i]; br[o + 14] = b.ptx[i]; br[o + 15] = b.pty[i];
  }
  const w3 = new Float32Array(N * 4), out = new Float32Array(N * 16), tmp = new Float32Array(2 * N);
  zapiszKomorki(st, out, 0, tmp);
  for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) w3[k * 4 + j] = out[k * 16 + 12 + j];
  for (const a of [z.los, zl, br, w3]) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  return h.digest('hex').slice(0, 16);
}

function taran(v, kroki, styk, opc = {}) {
  STYK.ustawStyk(styk);
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = v;
  const za = new ZlomOkretu({ siatka: s, ...opc }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512, ...opc });
  let sa = a.stan(), sb = b.stan(); sa.zlom = za; sb.zlom = zb;
  for (let i = 0; i < kroki; i++) { krokCial([a, b]); sa = a.stan(); sb = b.stan(); za.aktualizuj(sa); zb.aktualizuj(sb); }
  STYK.ustawStyk('gra');
  return { a, b, sa, sb, za, zb, s };
}

function trafienie(opc = {}, x = 100, y = 40) {
  const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 });
  const z = new ZlomOkretu({ siatka: c.siatka, ...opc });
  let st = c.stan(); st.zlom = z;
  c.traf(x, 3000 + y, 'yamato', { sonda: 12 });
  st = c.stan(); z.aktualizuj(st);
  return { c, st, z };
}

test('styl 1 (?zlom=1): losy, bufory złomu, tabela brył i wiersz 3 co do bitu jak w rundzie 1 (odcisk zapisany przed zmianą)', () => {
  // wzorzec: .tmp/statki-3d/zrzuty/zlom2/odcisk-runda1.mjs na kodzie rundy 1 (ten sam przebieg i ziarna)
  const W = { trafienie: '439a7a45eec264f4', taranGra: 'c6231214fbf8fad1/dee96c376d79bd66', taranTaran: '79ed7fd50005957d/72e223e43e250af2', ciecie: 'c930fbb06dee7040' };
  const wyn = {};
  // ciała zwalniane po każdym przebiegu (silnik trzyma rejestr ciał — jak przy zapisie wzorca)
  zZiarnem(11, () => { const { z, st, c } = trafienie({ styl: 1 }); wyn.trafienie = odcisk(z, st); c.zwolnij(); });
  for (const [nazwa, kroki, styk] of [['taranGra', 120, 'gra'], ['taranTaran', 160, 'taran']]) {
    zZiarnem(23, () => { const r = taran(800, kroki, styk, { styl: 1 }); wyn[nazwa] = odcisk(r.za, r.sa) + '/' + odcisk(r.zb, r.sb); r.a.zwolnij(); r.b.zwolnij(); });
  }
  zZiarnem(37, () => {
    const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 }); const z = new ZlomOkretu({ siatka: c.siatka, styl: 1 }); let st = c.stan(); st.zlom = z;
    c.tnij(-80, 3000 - 260, -40, 3000 + 260, {}); st = c.stan(); z.aktualizuj(st);
    for (let i = 0; i < 30; i++) { krokCial([c]); st = c.stan(); z.aktualizuj(st); }
    wyn.ciecie = odcisk(z, st);
  });
  assert.deepEqual(wyn, W);
});

test('styl 2, trafienie: bryła górna i dolna (wiersz 3 .w), odrzut od środka krateru, wnętrze przy ścianie, bez płatków', () => {
  const { st, z, c } = zZiarnem(5, () => trafienie());
  const s = c.siatka;
  let martwe = 0, wnetrze = 0;
  const out = new Float32Array(4096 * 16), tmp = new Float32Array(2 * st.cialo.length);
  zapiszKomorki(st, out, 0, tmp);
  let ex = 0, ey = 0;
  for (let k = 0; k < st.cialo.length; k++) if (st.cialo[k] === -1) { martwe++; ex += z._sx(k); ey += z._sy(k); }
  ex /= martwe; ey /= martwe;
  for (let k = 0; k < st.cialo.length; k++) {
    if (st.cialo[k] !== -1) continue;
    assert.equal(z.los[k], LOS.BRYLA, 'styl 2: bez płatków');
    const g = z.bryla[k], d = z.brylaDol[k];
    assert.ok(g >= 0 && d >= 0 && z.b.para[g] === d && z.b.dolna[d] === 1 && z.b.dolna[g] === 0, 'para górna – dolna');
    assert.equal(out[k * 16 + 15], d + 1, 'wiersz 3 .w = dolna + 1');
    if (z.podpora[k] >= 0) {
      wnetrze++;
      const p = z.podpora[k];
      assert.ok(st.cialo[p] >= 0, 'podpora wnętrza żyje');
      // wnętrze leży w stosie przy ścianie: kierunek ku podporze ~ od środka zdarzenia (albo ku żywej masie)
      assert.ok(z.wStosie(k) && z.odstep[k] > 0 && z.grub[k] > 0);
    }
  }
  assert.ok(martwe > 20 && wnetrze > martwe * 0.6, `wnętrze przy ścianie (${wnetrze} / ${martwe})`);
  const b = z.b;
  for (let i = 0; i < z.M; i++) {
    if (!b.zywa[i]) continue;
    assert.ok(b.k0[i] > 0, 'odrzut gaśnie z tempem k');
    const vz = b.v0z[i];
    if (b.dolna[i]) assert.ok(vz < 0 && b.vz[i] < 0, 'dolna w dół'); else assert.ok(vz > 0 && b.vz[i] > 0, 'górna w górę');
    if (!b.dolna[i]) {
      // odrzut w płaszczyźnie od środka zdarzenia (świat = układ okrętu: okręt stoi z kursem 0)
      const rx = b.px[i] - ex, ry = b.py[i] - ey, rl = Math.hypot(rx, ry);
      if (rl > s.cs * 0.5) assert.ok((b.v0x[i] * rx + b.v0y[i] * ry) / rl > 0, 'odrzut na zewnątrz krateru');
      assert.ok(Math.hypot(b.ox[i], b.oy[i]) > 0.1, 'rozchylenie');
    }
  }
  // pozycja bryły z odrzutem (wzór shadera): w chwili oderwania już mały odskok, potem droga v0 · (1 − e^(−k(t+τ))) / k
  const i = z.bryla.find((v) => v >= 0), P = [0, 0, 0];
  z.pozycjaBryly(i, b.t0[i], P);
  const g0 = odrzutDroga(b.k0[i], 0);
  assert.ok(g0 > 0 && Math.abs(P[2] - (b.pz[i] + b.v0z[i] * g0)) < 1e-3, 'odskok w klatce trafienia');
  const p = z.podsumowanie();
  assert.equal(p.platki, 0);
  assert.equal(p.bryly, p.brylyDolne);
  assert.equal(p.komorkiBryl, martwe, 'komórki tylko w bryłach górnych (dolne bez komórek — budżet bez zmian)');
});

test('styl 2, budżet: dolna bryła znika razem z górną, a sama nie jest wybierana', () => {
  const { z } = zZiarnem(5, () => trafienie());
  z.n.budzetKomorek = 5;
  const usuniete = z.budzet(10, () => false);
  assert.ok(usuniete > 0);
  for (let i = 0; i < z.M; i++) if (z.b.dolna[i] && z.b.zywa[i]) assert.ok(z.b.zywa[z.b.para[i]], 'żywa dolna ma żywą górną');
  for (let k = 0; k < z.N; k++) if (z.los[k] === LOS.BRAK) assert.equal(z.brylaDol[k], -1);
});

test('styl 2, taran: stos ograniczonej grubości, warstwy bez dziur, środek warstwy + Δ przejścia = stare miejsce', () => {
  const r = zZiarnem(23, () => taran(800, 160, 'taran'));
  const cs = r.s.cs, n = NASTAWY_ZLOMU;
  for (const z of [r.za, r.zb]) {
    const stosy = new Map();
    for (let k = 0; k < z.N; k++) {
      if (!z.wStosie(k)) continue;
      if (!stosy.has(z.podpora[k])) stosy.set(z.podpora[k], []);
      stosy.get(z.podpora[k]).push(k);
    }
    assert.ok(stosy.size > 5);
    for (const [p, ks] of stosy) {
      const j = ks.map((k) => z.warstwa[k]).sort((x, y) => x - y);
      j.forEach((v, i) => assert.equal(v, i, 'warstwy 0 … n−1'));
      for (const k of ks) {
        assert.ok(Math.abs(z.stos[k] - z.grub[k] * ks.length) < 1e-3, 'grubość stosu = n × grubość warstwy');
        assert.ok(z.stos[k] <= n.stosMax * cs + 1e-3, `stos ≤ ${n.stosMax} boku (${z.stos[k].toFixed(2)})`);
        assert.ok(z.odstep[k] + z.grub[k] / 2 <= cs * (0.5 - n.wcisk) + n.stosMax * cs + 1e-3, 'warstwa w obrysie stosu');
      }
      assert.ok(p >= 0);
    }
  }
});

test('przejście Hermite: położenie i prędkość ciągłe — start (Δ, V), koniec (0, 0), przed startem Δ + V t', () => {
  const o = [0, 0, 0, 0];
  przejscie2(3, -2, 40, 10, 1, 1, o);
  assert.deepEqual(o.map((v) => +v.toFixed(9)), [3, -2, 40, 10]);
  przejscie2(3, -2, 40, 10, 1, 1 + T_PRZEJSCIA, o);
  assert.ok(o.every((v) => Math.abs(v) < 1e-9));
  przejscie2(3, -2, 40, 10, 1, 1 - 0.01, o);
  assert.ok(Math.abs(o[0] - (3 - 0.4)) < 1e-9 && Math.abs(o[1] - (-2 - 0.1)) < 1e-9);
  // prędkość = pochodna położenia (różnica centralna)
  const a = [0, 0, 0, 0], b = [0, 0, 0, 0], h = 1e-5;
  for (const t of [1.03, 1.1, 1.17]) {
    przejscie2(3, -2, 40, 10, 1, t - h, a); przejscie2(3, -2, 40, 10, 1, t + h, b); przejscie2(3, -2, 40, 10, 1, t, o);
    assert.ok(Math.abs((b[0] - a[0]) / (2 * h) - o[2]) < 1e-3 && Math.abs((b[1] - a[1]) / (2 * h) - o[3]) < 1e-3);
  }
});

test('styl 2, taran: w chwili przeniesienia warstwy jej miejsce się nie zmienia (ten sam zegar i to samo pole wgnieceń)', () => {
  zZiarnem(23, () => {
    STYK.ustawStyk('taran');
    const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
    const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = 800;
    const z = new ZlomOkretu({ siatka: s });
    let st = a.stan(); st.zlom = z;
    const N = s.nx * s.ny, wg = new Float32Array(N * 2), o = [0, 0, 0, 0];
    let sprawdzone = 0, maks = 0;
    for (let i = 0; i < 140; i++) {
      krokCial([a, b]);
      const nowy = a.stan(); nowy.zlom = z;
      for (let k = 0; k < N; k++) { wg[k * 2] = st.przesun[k * 2]; wg[k * 2 + 1] = st.przesun[k * 2 + 1]; }
      let teraz = -1e9;
      for (let q = 0; q < nowy.liczbaNowych; q++) { const k = nowy.noweSmierci[q]; if (nowy.smierc[k * 4] > teraz) teraz = nowy.smierc[k * 4]; }
      const przed = new Map();
      if (nowy.liczbaNowych > 0) for (let k = 0; k < N; k++) if (z.wStosie(k)) { const p = z.podpora[k]; z.miejsceWarstwy2(k, wg[p * 2], wg[p * 2 + 1], teraz, o); przed.set(k, [o[0], o[1]]); }
      z.aktualizuj(nowy, wg);
      for (const [k, p0] of przed) {
        if (!z.wStosie(k)) continue;
        const p = z.podpora[k];
        z.miejsceWarstwy2(k, wg[p * 2], wg[p * 2 + 1], teraz, o);
        maks = Math.max(maks, Math.hypot(o[0] - p0[0], o[1] - p0[1]));
        sprawdzone++;
      }
      st = nowy;
    }
    STYK.ustawStyk('gra');
    assert.ok(sprawdzone > 100, `sprawdzone przeniesienia (${sprawdzone})`);
    assert.ok(maks < 1e-3, `skok położenia ${maks}`);
  });
});

test('pole wgnieceń c1: ciągłe w położeniu i w prędkości na granicy kroków; bez opcji — jak dotąd (FIR3 + liniowo)', () => {
  const N = 1, st = { przesun: new Float32Array(2), cialo: new Int16Array(1) };
  const h = new HistoriaWgniecen(N, 2, { c1: true }), l = new HistoriaWgniecen(N, 2);
  const seria = [0, 1, 4, 2, 8, 5, 11, 3, 9];
  const out = new Float32Array(2), wl = new Float32Array(2);
  const krzywa = [], krzywaL = [];
  for (const d of seria) {
    st.przesun[0] = d; st.przesun[1] = -d;
    h.zapisz(st, true); l.zapisz(st, true);
    for (const a of [0, 0.25, 0.5, 0.75]) { h.mieszaj(a, out, st); l.mieszaj(a, wl, st); krzywa.push(out[0]); krzywaL.push(wl[0]); }
  }
  // od pełnej historii (5 kroków): druga różnica stała w kroku (B-spline kwadratowy), bez załamań na granicy
  const d2 = (k, i) => k[i + 1] - 2 * k[i] + k[i - 1];
  for (let i = 4 * 5 + 1; i < krzywa.length - 1; i++) {
    const krok = Math.floor(i / 4), wKroku = i % 4;
    if (wKroku === 0) assert.ok(Math.abs(d2(krzywa, i)) <= Math.max(Math.abs(d2(krzywa, i - 1)), Math.abs(d2(krzywa, i + 1))) + 1e-5, `bez załamania (krok ${krok})`);
  }
  // tryb dawny: FIR3 i interpolacja liniowa (wartości jak w rundzie 1)
  const d = seria.slice(-4);
  l.mieszaj(0.5, wl, st);
  const sN = (d[3] + 2 * d[2] + d[1]) / 4, sN1 = (d[2] + 2 * d[1] + d[0]) / 4;
  assert.ok(Math.abs(wl[0] - (0.5 * sN + 0.5 * sN1)) < 1e-5);
  assert.equal(l.d.length, 4);
  assert.equal(h.d.length, 5);
});

/** Płyta i kratownica nad całym okrętem (pancerz nad zS, szkielet niżej), przypięte do komórek. */
function czesciProbne(s, ind) {
  const plyta = (z, warstwa, material) => {
    const pos = [], nor = [], dane = [], idx = [], krok = 5;
    const nx = Math.round(590 / krok), ny = Math.round(360 / krok);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { pos.push(-285 + i * krok, -180 + j * krok, z); nor.push(0, 0, 1); dane.push(0, 0.8, 1, 0); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    const cz = { warstwa, material, pos: new Float32Array(pos), nor: new Float32Array(nor), dane: new Float32Array(dane), idx: new Uint32Array(idx) };
    return { ...kawalkiCzesci({ ...cz, ...przypnijCzesc(cz, s, ind) }, s), warstwa, material };
  };
  return [plyta(30, 'pancerz', 'pancerz'), plyta(-10, 'systemy', 'stal')];
}

test('obraz, styl 2: kod warstwy na siatkach, kopia brył siatki wnętrza bez komórek przy ścianie, zakres ciała z wnętrzem', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj({ bounds: { min: [-300, -200, -20], max: [320, 200, 40] }, czesci: czesciProbne(s, ind) }, { siatka: s });
  const pan = okret.siatki.find((m) => m.userData.warstwa === 'pancerz'), sys = okret.siatki.find((m) => m.userData.warstwa === 'systemy');
  assert.equal(pan.userData.s3dWarstwa, KOD_WARSTWY.pancerz);
  assert.equal(sys.userData.s3dWarstwa, KOD_WARSTWY.systemy);
  for (const m of [...okret.kopie, ...okret.odlamki, ...okret.bryly]) assert.equal(m.userData.s3dWarstwa, m.userData.oryginal.userData.s3dWarstwa);
  const N = s.nx * s.ny, trKom = new Float64Array(N);
  const z = new ZlomOkretu({ siatka: s, trojkaty: trKom });
  let st = c.stan(); st.zlom = z;
  okret.ustawStan(st);
  zZiarnem(5, () => c.traf(100, 40, 'yamato', { sonda: 12 }));
  st = c.stan(); z.aktualizuj(st);
  okret.ustawStan(st, null);
  okret.ustawPozy(null, st.czas + 0.1);
  const bPan = okret.bryly.find((b) => b.userData.oryginal === pan), bSys = okret.bryly.find((b) => b.userData.oryginal === sys);
  assert.ok(bPan.userData.trojkaty > 0, 'pancerz brył w kopii');
  let przyScianie = 0;
  for (let k = 0; k < N; k++) if (z.los[k] === LOS.BRYLA && z.podpora[k] >= 0) przyScianie++;
  assert.ok(przyScianie > 0);
  // siatka systemów: tylko komórki brył BEZ ściany (tu — prawie żadne)
  const buf = bSys.geometry.attributes.position.data.array, ib = bSys.geometry.index.array;
  for (let t = 0; t < bSys.userData.trojkaty; t++) {
    const k = Math.round(buf[ib[t * 3] * 19 + 14]);
    assert.ok(!(z.los[k] === LOS.BRYLA && z.podpora[k] >= 0), 'kopia brył systemów bez wnętrza przy ścianie');
  }
  // zakres siatki ciała obejmuje kolumny komórek z wnętrzem przy ścianie
  const kol = sys.userData.kolumny, dr = sys.geometry.drawRange;
  for (let k = 0; k < N; k++) {
    if (!(z.los[k] === LOS.BRYLA && z.podpora[k] >= 0)) continue;
    const ix = k % s.nx;
    assert.ok(dr.start <= kol[ix] * 3 && dr.start + dr.count >= kol[ix + 1] * 3, `kolumna ${ix} w zakresie ciała`);
  }
  // cień: same dolne bryły nie odświeżają mapy cienia
  okret.kulaCienia = { z: 0, r: 1e5 };
  const zw = z.b.zywa.slice();
  for (let i = 0; i < z.M; i++) if (z.b.zywa[i] && !z.b.dolna[i]) z.b.zywa[i] = 0;
  assert.equal(okret._brylyWKuliCienia(z, { c: 1, s: 0, tx: 0, ty: 0 }, st.czas + 1), false);
  z.b.zywa.set(zw);
  assert.equal(okret._brylyWKuliCienia(z, { c: 1, s: 0, tx: 0, ty: 0 }, st.czas + 1), true);
});

test('bufory: złom WIERSZE_ZLOMU × vec4 (wiersze 0–1 jak w rundzie 1, 2–3 stylu 2, 4 — stylu 3, 5–7 — stylu 4, 8–11 — stylu 5), bryły WIERSZE_BRYLY × vec4', () => {
  assert.equal(WIERSZE_ZLOMU, 12);  // runda 5: wiersze 8–11 stylu 5
  assert.equal(WIERSZE_BRYLY, 8);
  const { z } = zZiarnem(5, () => trafienie());
  const tz = new Float32Array(4096 * WIERSZE_ZLOMU * 4), tb = new Float32Array(BRYLY_MAX * WIERSZE_BRYLY * 4);
  z.zapiszZlom(tz, 0); z.zapiszBryly(tb);
  for (let k = 0; k < z.N; k++) {
    const o = k * WIERSZE_ZLOMU * 4;
    assert.equal(tz[o], z.podpora[k]); assert.equal(tz[o + 6], z.warstwa[k]);
    assert.ok(Math.abs(tz[o + 16] - z.zP[k]) < 1e-5 && Math.abs(tz[o + 17] - z.zD[k]) < 1e-5 && tz[o + 19] === 0);
    assert.ok(Math.abs(tz[o + 10] - z.odstep[k]) < 1e-5 && Math.abs(tz[o + 11] - z.grub[k]) < 1e-5);
    assert.ok(Math.abs(tz[o + 12] - z.zS[k]) < 1e-5 && Math.abs(tz[o + 15] - z.zMax[k]) < 1e-5);
  }
  const i = z.bryla.find((v) => v >= 0), o = i * 32;
  assert.equal(tb[o + 7], 1);
  assert.ok(Math.abs(tb[o + 19] - z.b.k0[i]) < 1e-6 && Math.abs(tb[o + 16] - z.b.v0x[i]) < 1e-4);
});

test('WGSL stylu 2: uniform stylu i maski, wiersz 2–3 złomu, wiersze 4–6 brył, kod warstwy, bez NaN; styl 1 to te same węzły', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const materialy = utworzMaterialy(MATERIALY);
  assert.equal(materialy.zlomStyl.value, 2);
  assert.equal(materialy.maska.value, 0);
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
    assert.ok(/\* 4\.0 \) \+ 3\.0 \)/.test(v) || /4\.0\s*\)\s*\+\s*3\.0/.test(v), `${r}: wiersz 3 bufora złomu (4 wiersze na komórkę)`);
    assert.ok(/\* 8\.0 \) \+ 6\.0 \)/.test(v) || /8\.0\s*\)\s*\+\s*6\.0/.test(v), `${r}: wiersz 6 tabeli brył (8 wierszy na bryłę)`);
    assert.ok(/asin\(/.test(v), `${r}: załamanie harmonijki (asin)`);
    assert.ok(/v_s3dZal/.test(v) && /v_s3dZal/.test(f), `${r}: dolina fałdy do fragmentu`);
    assert.ok(/s3dZywe2/.test(f), `${r}: goły metal (s3dZywe2)`);
    assert.ok(!/NaN|undefined|Infinity/.test(v + f), `${r}: bez NaN / undefined`);
  }
  // styl to zwykły uniform: przełączenie nie tworzy nowego materiału ani grafu
  const p = materialy.rodzaje.pancerz.positionNode, c = materialy.rodzaje.pancerz.colorNode;
  materialy.zlomStyl.value = 1; materialy.maska.value = 1;
  assert.equal(materialy.rodzaje.pancerz.positionNode, p);
  assert.equal(materialy.rodzaje.pancerz.colorNode, c);
});

test('styl 2: wnętrze przy ścianie odpina się, gdy ściana przeszła do MAŁEGO wraku (zakres kopii), duży wrak je zabiera', () => {
  const s = { nx: 4, ny: 1, cs: 15, X0: 0, Y0: 0 };
  const z = new ZlomOkretu({ siatka: s });
  // komórka 0 — bryła z wnętrzem przy ścianie (komórka 1), komórka 2 — to samo przy ścianie 3
  z.los[0] = LOS.BRYLA; z.bryla[0] = 0; z.podpora[0] = 1; z.cialoSciany[0] = 0;
  z.los[2] = LOS.BRYLA; z.bryla[2] = 0; z.podpora[2] = 3; z.cialoSciany[2] = 0;
  const st = { cialo: Int16Array.from([-1, 1, -1, 2]), ciala: [{ zywe: 500 }, { zywe: 12 }, { zywe: 300 }], liczbaCial: 3, wersja: 5, liczbaNowych: 0, przesun: new Float32Array(8), przesunOst: new Float32Array(8), czas: 1 };
  const w = z.wersja;
  assert.equal(z.aktualizuj(st, new Float32Array(8), 1), true);
  assert.equal(z.podpora[0], -1, 'mały wrak (12 komórek) — wnętrze leci z górną bryłą');
  assert.equal(z.podpora[2], 3, 'duży wrak (300 komórek) — złom zostaje przy jego ścianie');
  assert.ok(z.wersja > w, 'obraz przelicza zakresy');
  assert.equal(z.aktualizuj(st, new Float32Array(8), 1), false, 'ta sama mapa ciał — bez pracy');
});
