import test from 'node:test';
import assert from 'node:assert/strict';
import { mocowaniaZJson, POZA_FLOAT, PRZYCZYNA } from '../src/okrety-szkielet/plyty/mocowania.js';
import { podzielPlyty } from '../src/okrety-szkielet/obraz/podzialPlyt.js';
import { zawin } from '../src/okrety-szkielet/plyty/luk.js';
import { StanPlyt } from '../src/okrety-szkielet/plyty/plyty.js';
import { promienWObiekty, pudlaObiektow, strzal } from '../src/okrety-szkielet/plyty/bron.js';
import { BrylyOkretow } from '../src/okrety-szkielet/plyty/lotOdlamkow.js';
import { SiatkaTrafien, promienOdcinka } from '../src/okrety-szkielet/walka/trafienia.js';
import { StykOkretow, objetoscZMapy } from '../src/okrety-szkielet/fizyka/stykOkretow.js';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const zero = [0, 0, 0], v = { x: 0, y: 0, z: 0 };
const kopia = (x, y, z, out) => { out[0] = x; out[1] = y; out[2] = z; return out; };
const model = {
  n: 0, ramaM: { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], o: zero, sh: zero, pos: zero },
  bodies: [{ pos: v, vel: v, angVel: v }], zRamy: kopia, doRamy: kopia,
  indeksCiala: () => 0, predkosc: (k, out) => kopia(0, 0, 0, out)
};

// Dwie warstwy w płaszczyznach x=0 i x=-12. Narożnik zewnętrznej płyty po
// trafieniu sięga poza komórki pierwotnego obrysu, za nią jest druga blacha.
function stanowisko() {
  const pos = [], wagi = new Uint8Array(8 * 6);
  const obiekty = [0, -12].map((x, o) => {
    const mocowania = [[0, 0], [80, 0], [80, 40], [0, 40]].map(([y, z], k) => {
      pos.push(x, y, z);
      wagi[(o * 4 + k) * 6 + k] = 253;  // unorm8, suma może różnić się od 255
      return { punkt: [x, y, z], wezel: k };
    });
    return { nazwa: 'plyta' + o, srodek: [x, 40, 20], pudlo: { min: [x, 0, 0], max: [x, 80, 40] }, mocowania };
  });
  const dane = { pos: Float32Array.from(pos), wagi, triStart: [0, 6, 12], tri: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] };
  const M = mocowaniaZJson({ obiekty });
  const partia = {
    pos: dane.pos, obj: Float32Array.of(0, 0, 0, 0, 1, 1, 1, 1), idx: dane.tri,
    nor: new Float32Array(24), col: new Uint8Array(32), skinA: new Uint8Array(32), skinB: new Uint8Array(32),
    wierzcholki: 8, trojkaty: 4
  };
  for (let i = 0; i < 8; i++) partia.skinA.set(wagi.subarray(i * 6, i * 6 + 4), i * 4);
  podzielPlyty(partia, M);
  dane.pos = partia.pos;
  dane.wagi = new Uint8Array(partia.wierzcholki * 6);
  for (let i = 0; i < partia.wierzcholki; i++) dane.wagi.set(partia.skinA.subarray(i * 4, i * 4 + 4), i * 6);
  dane.zagiete = { pos: dane.pos, wagi: dane.wagi, triStart: [0, partia.idx.length / 2, partia.idx.length], tri: partia.idx };
  dane.aabb = pudlaObiektow(dane, 2);
  const st = new StanPlyt(M, { P0: new Float64Array(12), los: () => 0.5, trafienia: dane });
  const ok = { stan: st, d: { glb: { trafienia: dane } }, sz: { n: 0, a: [] }, zerw: [], X: [], model };
  const siatka = new SiatkaTrafien(ok);
  const wglab = (krok = 1) => promienOdcinka(ok, siatka, krok, 120, 75, 37, -1, 0, 0, 150);
  const zboku = (krok = 1) => promienOdcinka(ok, siatka, krok, 38, -30, 10, 0, 1, 0, 120);
  function uderz(traf, udzial, wybuch = 0) {
    const bron = { obrazenia: udzial * st.hpMax[0] / st.pochlanianie[0], promien: 5, wybuch };
    return strzal(model, st, [], traf, bron, ...traf.rd, 1);
  }
  return { st, dane, siatka, wglab, zboku, uderz };
}

test('blacha ugina się lokalnie, przy silnym uderzeniu zawraca za szczytem łuku', () => {
  function profil(y, udzial) {
    const { st, dane, uderz } = stanowisko();
    const t = promienWObiekty(st, dane, 120, y, 20, -1, 0, 0);
    t.rd = [-1, 0, 0];
    uderz(t, udzial);
    const v = (y) => {
      const punkt = [];
      zawin(st.poza, 0, 0, y, 20, punkt, 0);
      return punkt;
    };
    return { v, st, dane };
  }
  const lewy = profil(10, 0.1), prawy = profil(70, 0.1);
  assert.ok(lewy.v(10)[0] < -1 && lewy.v(70)[0] === 0);
  assert.ok(prawy.v(70)[0] < -1 && prawy.v(10)[0] === 0);
  const lekki = profil(70, 0.45), mocny = profil(70, 0.93);
  assert.ok(lekki.v(80)[0] > 0 && mocny.v(80)[0] > lekki.v(80)[0]);
  assert.ok(lekki.v(80)[1] > lekki.v(70)[1]);
  assert.ok(mocny.v(80)[1] < mocny.v(70)[1], 'styczna odwróciła kierunek');
  const [a, b, c] = [20, 50, 80].map(mocny.v);
  const odchylenie = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  assert.ok(odchylenie / Math.hypot(c[0] - a[0], c[1] - a[1]) > 8, 'środek poza cięciwą');
  // Na jednej linii są teraz dwie strony tego samego zawiniętego arkusza.
  const y = (mocny.v(80)[1] + mocny.v(60)[1]) / 2;
  const zPrzodu = promienWObiekty(mocny.st, mocny.dane, 100, y, 20, -1, 0, 0);
  const zTylu = promienWObiekty(mocny.st, mocny.dane, -1, y, 20, 1, 0, 0);
  assert.equal(zPrzodu.o, 0); assert.equal(zTylu.o, 0);
  assert.ok(zPrzodu.x - zTylu.x > 5);
});

test('salwa w jednym kroku trafia w odsłoniętą warstwę i w brzeg poza siatką', () => {
  const { st, siatka, wglab, zboku, uderz } = stanowisko();
  assert.equal(zboku(), null);
  const t = wglab();
  assert.equal(t.o, 0);
  uderz(t, 0.9);
  assert.equal(wglab().o, 1);
  const brzeg = zboku();
  assert.equal(brzeg.o, 0);
  assert.ok(brzeg.ny < -0.5);
  assert.equal(siatka.licz.przebudowy, 1);
  assert.equal(zboku(2).t, brzeg.t);
  uderz(wglab(2), 1.1);
  assert.equal(st.stan[1], 1);
  assert.equal(st.stan[0], 0);
  assert.equal(st.odgiecia.n, 1);
  st.ukryj(1);
  assert.equal(wglab(3), null);
  uderz(brzeg, 0.2);
  assert.equal(st.odgiecia.n, 0);
  assert.equal(st.przyczyna[0], PRZYCZYNA.BRON);
  assert.ok(Math.abs(zboku(4).t - brzeg.t) < 1e-4);
});

test('pocisk mija wygasłą płytę, po powrocie fali znów może ją trafić', () => {
  const { st, wglab } = stanowisko();
  st.zderzeniaDoS = 6;
  assert.ok(st.oderwij(model, 0, PRZYCZYNA.BRON, 0, 0, 0, 0));
  st.wv.fill(0); st.ww.fill(0);
  st._lot(model, null, 6, 0, null);
  assert.equal(wglab(1).o, 0, 'ostatnia aktywna pozycja');
  st._lot(model, null, 1 / 60, 6, null);
  assert.equal(wglab(2).o, 1, 'stara pozycja nie zasłania drugiej warstwy');
  assert.equal(st.wLocie(), 1);
  assert.deepEqual(st.wolne, [0], 'lista dla obrazu zachowuje kolejność');
  st.powrotFali({ x: -20, y: 40, z: 20, R: 100, bit: 1, u: 0 }, 6 + 1 / 60, 1 / 60, 21, 19);
  assert.equal(wglab(3).o, 0, 'nowe zakotwiczenie wznawia zderzenia');
});

test('oderwanie w tym samym kroku po zbudowaniu pustej siatki aktywnych odłamków', () => {
  const { st, wglab } = stanowisko();
  st.zderzeniaDoS = 6;
  st.oderwij(model, 0, PRZYCZYNA.BRON, 0, 0, 0, 0);
  st.wv.fill(0); st.ww.fill(0);
  st._lot(model, null, 7, 0, null);
  assert.equal(wglab(1).o, 1);
  st.oderwij(model, 1, PRZYCZYNA.BRON, 0, 0, 0, 7);
  assert.equal(wglab(1).o, 1);
  st.zderzeniaDoS = Infinity;
  assert.equal(wglab(2).o, 0, 'bez limitu działają wszystkie wolne płyty');
});

test('natychmiastowe zerwanie wgniata blachę, a środek odłamka nie przeskakuje po łuku', () => {
  const { st, wglab, uderz } = stanowisko();
  uderz(wglab(), 2);
  assert.equal(st.stan[0], 1);
  assert.equal(st.odgiecia.n, 0);
  assert.deepEqual([...st.wp.slice(0, 3)], [0, 40, 20]);
  assert.ok(st.zapasPozy[0] > 0);
  assert.equal(wglab(2).o, 1, 'w odsłoniętej szczelinie widać drugą warstwę');
  const koniec = [];
  zawin(st.poza, 0, 0, 80, 40, koniec, 0);
  assert.ok(koniec[0] > 30 && koniec[1] < 60, 'odłamek zachował zawinięty brzeg');
});

test('wgniecenie, odgięcie i drgania składają się z pozą szkieletu i wygasają bez dryfu', () => {
  const { st, wglab, zboku, uderz } = stanowisko();
  st.wezBrud([]);
  uderz(wglab(), 0.12);
  assert.ok(wglab().x < 0);
  assert.deepEqual(st.wezBrud([]), [0, 1]);
  const t = wglab();
  uderz(t, 0.3);
  assert.ok(st.odgiecia.brzeg[0] > 5);
  uderz(t, 0.48);
  const p = st.poza.slice(0, POZA_FLOAT);
  const ruch = I.slice(); ruch[3] = 10;
  st._zapiszPoze(0, ruch, new Float64Array(18));
  assert.ok(Math.abs(st.poza[3] - p[3] - 10) < 1e-5);
  st._zapiszPoze(0, I, null);
  const y = zboku().y;
  st.odgiecia.krok(st, 1 / 60);
  assert.ok(Math.abs(zboku().y - y) > 0.1);
  for (let k = 0; k < 60; k++) st.odgiecia.krok(st, 1 / 60);
  assert.equal(st.odgiecia.nDrga, 0);
  assert.deepEqual(st.poza.slice(0, POZA_FLOAT), p);
});

test('wybuch zgina również sąsiednią blachę, a część wyposażenia pozostaje sztywna', () => {
  for (const typ of [0, 1]) {
    const { st, wglab, uderz } = stanowisko();
    st.M.typ[1] = typ;
    uderz(wglab(), 0.7, 180);
    assert.ok(st.hp[1] < st.hpMax[1]);
    assert.equal(st.odgiecia.n, typ ? 1 : 2);
    assert.equal(st.zapasPozy[1] > 0, !typ);
  }
});

test('Bellator z GLB ma te same wagi w obrazie i w trafieniach, a grupowanie zachowuje najbliższy trójkąt',
  { skip: !saDaneOkretow }, async () => {
    const d = await daneModelu('bellator'), T = d.glb.trafienia;
    const st = new StanPlyt(d.M, { P0: new Float64Array(0), trafienia: T });
    const pelne = { ...T, bloki: null };
    let w = 0;
    for (const p of d.glb.partie) {
      for (let i = 0; i < p.wierzcholki; i++, w++) {
        for (let k = 0; k < 6; k++) {
          const bajt = k < 4 ? p.skinA[i * 4 + k] : p.skinB[i * 4 + k - 4];
          if (T.wagi[w * 6 + k] !== bajt) assert.fail('inne wagi wierzchołka ' + w);
        }
      }
    }
    assert.equal(w * 3, T.pos.length);
    let sprawdzone = 0;
    const lista = new Int32Array(1);
    for (let o = 0; o < st.n && sprawdzone < 24; o++) {
      if (d.M.typ[o] || T.triStart[o + 1] - T.triStart[o] < 96) continue;
      const i = T.tri[T.triStart[o]] * 3;
      st.hp[o] *= 0.18;
      st.odgnij(o, T.pos[i], T.pos[i + 1], T.pos[i + 2], 0, 0, 1);
      lista[0] = o;
      const b = o * POZA_FLOAT, P = st.poza;
      // Środek ostatniego trójkąta po znormalizowaniu sześciu wag jak na karcie.
      const cel = [0, 0, 0];
      const G = T.zagiete, punkt = [];
      for (let t = G.triStart[o + 1] - 3; t < G.triStart[o + 1]; t++) {
        const v = G.tri[t], wagi = T.wagi.subarray(v * 6, v * 6 + 6);
        zawin(P, b, T.pos[v * 3], T.pos[v * 3 + 1], T.pos[v * 3 + 2], punkt, 0);
        const suma = wagi.reduce((a, x) => a + x, 0);
        for (let r = 0; r < 3; r++) {
          cel[r] += P[b + r * 4 + 3] / 3;
          for (let j = 0; j < 3; j++) {
            const dx = wagi.reduce((a, x, k) => a + x * P[b + 12 + k * 4 + j], 0) / suma;
            cel[r] += P[b + r * 4 + j] * (punkt[j] + dx) / 3;
          }
        }
      }
      const strzel = dane => promienWObiekty(st, dane, cel[0] + 8, cel[1] + 4, cel[2] + 16,
        -2 / Math.sqrt(21), -1 / Math.sqrt(21), -4 / Math.sqrt(21), null, 25, lista, 1);
      const traf = strzel(pelne);
      assert.deepEqual(strzel(T), traf);
      if (traf) sprawdzone++;
    }
    assert.equal(sprawdzone, 24);
  });

test('odłamek i drugi kadłub zahaczają o uniesiony brzeg poza bryłą okrętu', () => {
  const { st, dane, wglab, zboku, uderz } = stanowisko();
  uderz(wglab(), 0.9);
  const mapa = { x0: -12, y0: 0, W: 4, H: 21, cell: 4, top: new Float32Array(84).fill(40), bot: new Float32Array(84) };
  const bryly = new BrylyOkretow([{ model, stan: st, trafienia: dane, mapa, obrys: { x0: -12, x1: 0, y0: 0, y1: 80, z0: 0, z1: 40 } }]);
  bryly.poKrokuSilnika();
  const hit = {};
  assert.ok(bryly.zderzenie(38, -30, 10, 38, 90, 10, hit));
  assert.ok(Math.abs(hit.s * 120 - zboku().t) < 1e-5);
  const [x, y, z] = st.odgiecia.brzeg;
  const obcy = { ...mapa, x0: x - 4, y0: y - 4, top: new Float32Array(84).fill(z + 2) };
  const A = { model, plyty: st, pk: { nProbek: 7 } };
  const B = { model, siatkaKroku: () => ({ zapytaj: () => 0 }) };
  const para = new StykOkretow(A, B, objetoscZMapy(mapa), objetoscZMapy(obcy));
  para._zbierz(A, [], B, [], 0, 0, 0, 0, [], 0);
  assert.equal(para.n, 1);
  assert.equal(para.kS[0], 7);
  assert.deepEqual([...para.kX.slice(0, 3)], [x, y, z]);
});

test('wspólny indeks rysuje gęstą płytę tylko przy uszkodzeniu, także po podmianie fazy', async () => {
  const { BufferGeometry, BufferAttribute } = await import('three/webgpu');
  const { IndeksPlyt } = await import('../src/3d/okretySzkielet/indeksPlyt.js');
  const { st, dane, wglab, uderz } = stanowisko();
  function geometria() {
    const g = new BufferGeometry();
    g.setAttribute('obj', new BufferAttribute(Float32Array.of(0, 0, 0, 0, 1, 1, 1, 1), 1));
    g.setIndex(new BufferAttribute(Uint32Array.from(dane.tri), 1));
    return g;
  }
  const I = new IndeksPlyt(dane, 2, 8192);
  const a = new Uint8Array(2), b = new Uint8Array(2);
  I.ustawGeometrie(geometria());
  const indeks = () => [...I.geo.index.array.slice(0, I.geo.drawRange.count)];
  assert.deepEqual(indeks(), dane.tri);
  uderz(wglab(), 0.9);
  I.zmien(a, st.poza, 0, 1);
  const oczekiwany = [...dane.zagiete.tri.slice(0, dane.zagiete.triStart[1]), ...dane.tri.slice(6)];
  assert.deepEqual(indeks(), oczekiwany);
  const wersja = I.geo.index.version;
  I.zmien(b, st.poza, 0, 2);
  I.zmien(a, null, 0, 2);
  assert.equal(I.geo.index.version, wersja, 'drugi okręt korzysta z tego samego podziału');
  I.ustawGeometrie(geometria());
  assert.deepEqual(indeks(), oczekiwany);
  I.zmien(b, null, 0, 2);
  assert.deepEqual(indeks(), dane.tri);
});
