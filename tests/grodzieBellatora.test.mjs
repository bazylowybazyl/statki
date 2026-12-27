import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { daneModelu } from './helpers/aiScena.mjs';
import { plikiModelu } from '../src/okrety-szkielet/modele.js';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { zamontuj } from '../src/okrety-szkielet/dok/odbudowa.js';
import { promienWObiekty } from '../src/okrety-szkielet/plyty/bron.js';
import { PRZYCZYNA } from '../src/okrety-szkielet/plyty/mocowania.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { rozstawDysz } from '../src/okrety-szkielet/obraz/rozstawDysz.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { wnetrznosciModelu } from '../src/okrety-szkielet/wnetrznosci/dane.js';
import { RODZAJE_MODULOW } from '../src/okrety-szkielet/wnetrznosci/moduly.js';
import { mapaWysokosci } from '../src/okrety-szkielet/fizyka/pole.js';
import { zastosujPaczke, zbierzPaczke } from '../src/okrety-szkielet/migawka.js';

const baza = await daneModelu('bellator'), nowy = await daneModelu('bellator', true);
const od = baza.M.n, odModulow = od + 180;
function scena(bellator, opcje = {}) {
  return new ScenaSzkieletu({ bellator }, { gracz: 'bellator', szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', ...opcje });
}

test('Bellator — te same szkielety i pancerz, własne mocowania grodzi i modułów w obu profilach', () => {
  assert.ok(nowy.M.n > odModulow && nowy.M.n - od <= 230);
  // Liczymy siatki GLB przed fazowaniem płyt przez grę i po nim.
  for (const d of [baza, nowy]) {
    const plik = readFileSync('.' + plikiModelu('bellator', d === nowy).glb);
    const glb = JSON.parse(plik.toString('utf8', 20, 20 + plik.readUInt32LE(12)));
    let nt = 0;
    for (const { primitives } of glb.meshes) for (const p of primitives) nt += glb.accessors[p.indices].count / 3;
    assert.equal(nt, d.pj.liczby.razemTrojkaty);
  }
  assert.ok(nowy.pj.liczby.razemTrojkaty <= 1.2 * baza.pj.liczby.razemTrojkaty);
  assert.ok(nowy.glb.trojkaty <= 1.2 * baza.glb.trojkaty);
  for (const [a, b] of [[baza, nowy], [baza.rzadkiZrodlo, nowy.rzadkiZrodlo]]) {
    assert.deepEqual(b.sj, a.sj);
    for (const [i, ob] of a.pj.obiekty.entries()) {
      const nowyOb = b.pj.obiekty[i];
      if (ob.klasa === 'rdzen') assert.match(nowyOb.nazwa, /^czesc__osprzet-grzbiet-00[12]$/);
      else if (['system', 'osprzet'].includes(ob.klasa)) assert.equal(nowyOb.nazwa, ob.nazwa);
      else assert.deepEqual(nowyOb, ob);
    }
    assert.equal(b.pj.obiekty.length, nowy.M.n);
    for (const [i, ob] of b.pj.obiekty.slice(od).entries()) {
      const grodz = od + i < odModulow;
      assert.match(ob.nazwa, grodz ? /^czesc__grodz-\d{3}$/ : /^czesc__modul-[a-z]+-\d{3}$/);
      assert.equal(ob.typ, 'czesc');
      assert.equal(ob.klasa, grodz ? 'grodz' : 'modul');
      assert.deepEqual(ob.stezenia, []);
      const m = ob.mocowania;
      assert.ok(m.length >= 3 && m.length <= 5);
      assert.equal(new Set(m.map(p => p.wezel)).size, m.length);
      for (const p of m) {
        const w = b.sj.wezly[p.wezel];
        const d = Math.hypot(...p.punkt.map((x, i) => x - w[i]));
        assert.ok(d <= b.pj.progMocowania && Math.abs(d - p.odleglosc) < 0.002, ob.nazwa);
      }
    }
  }
});

test('Bellator — moduły, środki P0, gniazda, materiały i podział tunelu', () => {
  assert.equal(baza.moduly, null);
  const lista = nowy.pj.moduly;
  assert.deepEqual(nowy.rzadkiZrodlo.pj.moduly, lista);
  assert.deepEqual(nowy.rzadkiZrodlo.pj.rdzen, nowy.pj.rdzen);
  const d = scena(nowy).gracz.d;
  assert.equal(d.moduly, nowy.moduly);
  const { n, obiekt, rodzaj, srodek, wymiary, gniazdo } = d.moduly;
  assert.equal(n, d.M.n - odModulow);
  assert.equal(n, lista.length);
  assert.ok(obiekt instanceof Int32Array && rodzaj instanceof Uint8Array && gniazdo instanceof Int32Array);
  assert.ok(srodek instanceof Float32Array && wymiary instanceof Float32Array);
  assert.deepEqual(RODZAJE_MODULOW, ['reaktor', 'kondensator', 'paliwo', 'tempest', 'rakiety', 'tunel']);
  const emisje = ['szczelinyReaktora', 'szynyKondensatora', 'wskaznikPaliwa', 'podajnikTempesta', 'kasetaRakiet', 'oknaTunelu'];
  for (const [r, liczba] of [1, 4, 4, 10, 4, 7].entries()) {
    const p = nowy.glb.partie.find(p => p.material.name === emisje[r]);
    assert.ok(p.material.emissiveFactor.some(x => x > 0));
    const grupa = new Set(obiekt.filter((o, i) => rodzaj[i] === r));
    assert.equal(grupa.size, liczba);
    assert.deepEqual(new Set(p.obj), grupa);
  }
  assert.equal(new Set(gniazdo.filter(o => o >= 0)).size, 14);
  for (const [i, m] of lista.entries()) {
    const o = obiekt[i], box = d.pjWariantu.obiekty[o].pudlo;
    assert.equal(d.M.klasa[o], 'modul');
    assert.equal(d.M.nazwa[o], m.obiekt);
    assert.equal(RODZAJE_MODULOW[rodzaj[i]], m.rodzaj);
    const bron = { tempest: 'tempest2', rakiety: 'cruise' }[m.rodzaj];
    if (bron) {
      assert.equal(m.gniazdo, 'czesc__bron-' + bron + m.obiekt.slice(-4));
      assert.equal(d.M.nazwa[gniazdo[i]], m.gniazdo);
    } else assert.equal(gniazdo[i], -1);
    for (let j = 0; j < 3; j++) {
      const k = 3 * i + j;
      assert.ok(Math.abs(srodek[k] - (m.srodek[j] - d.com[j])) < 2e-5);
      assert.ok(Math.abs(wymiary[k] - m.wymiary[j]) < 2e-5);
      assert.ok(box.min[j] >= m.srodek[j] - wymiary[k] / 2 - .001);
      assert.ok(box.max[j] <= m.srodek[j] + wymiary[k] / 2 + .001);
    }
  }
});

test('Bellator — utrata wszystkich modułów nie odbiera nośności, HP rdzenia ani gniazd broni', () => {
  const sc = scena(nowy), ok = sc.gracz;
  sc.wnetrznosci.ustaw(true);
  sc.krok();
  const { obiekt, gniazdo } = ok.d.moduly;
  for (const o of obiekt) {
    assert.notEqual(ok.d.M.typ[o], 0);
    assert.ok(ok.stan.oderwij(ok.model, o, PRZYCZYNA.BRON, 0, 0, 0, sc.czas));
  }
  sc.krok();
  assert.ok(obiekt.every(o => ok.stan.stan[o] === 1));
  assert.equal(ok.stan.licz.oderwane, obiekt.length);
  assert.ok(gniazdo.every(o => o < 0 || ok.stan.stan[o] === 0));
  assert.equal(ok.wn.kadlub, 1);
  assert.equal(ok.wn.hp, 900);
  assert.equal(ok.zniszczony, false);
});

test('Bellator — oprawy obu profili są przypisane do grodzi w układzie P0', () => {
  assert.equal(baza.oprawy, null);
  const lista = nowy.pj.oprawy;
  assert.deepEqual(nowy.rzadkiZrodlo.pj.oprawy, lista);
  const { n, obiekt, punkt, kierunek } = nowy.oprawy;
  assert.equal(n, lista.length);
  assert.ok(n > 0 && n <= 110);
  assert.ok(obiekt instanceof Int32Array && obiekt.length === n);
  assert.ok(punkt instanceof Float32Array && punkt.length === 3 * n);
  assert.ok(kierunek instanceof Float32Array && kierunek.length === 3 * n);
  assert.equal(new Set(obiekt).size, n);
  const d = scena(nowy).gracz.d;
  assert.equal(d.oprawy, nowy.oprawy);
  const s = d.uklad?.s || 1, delta = [d.uklad?.dx || 0, d.uklad?.dy || 0, 0];
  let burta = 0;
  for (const [i, l] of lista.entries()) {
    const o = obiekt[i], box = d.pjWariantu.obiekty[o].pudlo;
    assert.equal(d.M.nazwa[o], l.obiekt);
    assert.equal(d.M.klasa[o], 'grodz');
    assert.ok(Math.abs(Math.hypot(...kierunek.subarray(3 * i, 3 * i + 3)) - 1) < 1e-6);
    for (let j = 0; j < 3; j++) {
      const k = 3 * i + j;
      assert.ok(l.punkt[j] >= box.min[j] - 0.5 && l.punkt[j] <= box.max[j] + 0.5);
      assert.ok(Math.abs(punkt[k] - (l.punkt[j] * s + delta[j] - d.com[j])) < 2e-5);
      assert.ok(Math.abs(kierunek[k] - l.kierunek[j]) < 1e-6);
    }
    const [x, y] = l.punkt;
    if (Math.abs(x + 48) < 60 && y > 150 && l.kierunek[1] > 0) burta++;
  }
  assert.ok(burta >= 1 && burta <= 3, 'oprawy skierowane do wyrwy na lewej burcie');
});

test('Bellator — metaliczne rury i ciemna izolacja kabli należą do grodzi i modułów', () => {
  function material(nazwa) {
    const p = nowy.glb.partie.find(p => p.material.name === nazwa);
    assert.ok(p.trojkaty > 0 && p.obj.every(o => ['grodz', 'modul'].includes(nowy.M.klasa[o])));
    return p.material.pbrMetallicRoughness;
  }
  const miedz = material('miedzRur'), kable = material('izolacjaPrzewodow');
  assert.ok(miedz.metallicFactor > 0.9 && miedz.roughnessFactor < 0.5);
  assert.ok(kable.metallicFactor < 0.1 && Math.max(...kable.baseColorFactor.slice(0, 3)) < 0.03);
});

test('Bellator — inna komora, bez zmian wież, dysz, silników, masy i powierzchni taranowania', () => {
  const taran = wl => readFileSync('.' + plikiModelu('bellator', wl).taran);
  assert.ok(taran(true).equals(taran(false)));
  assert.deepEqual(nowy.mapa, baza.mapa);
  assert.equal(nowy.masa, baza.masa);
  const a = scena(baza).gracz, b = scena(nowy).gracz;
  assert.deepEqual(wiezeModelu(b.d), wiezeModelu(a.d));
  assert.deepEqual(rozstawDysz(b.d), rozstawDysz(a.d));
  const wnetrze = ok => wnetrznosciModelu(ok.d, ok.sz, ok.model.P0);
  assert.deepEqual(wnetrze(b).silniki, wnetrze(a).silniki);
  for (const [ok, c] of [[a, [14, 0, 25]], [b, [22, 0, -13.5]]]) {
    const [x, y, z] = c.map((v, j) => v - ok.d.com[j]);
    assert.deepEqual(wnetrze(ok).rdzen, { x, y, z, r: 26, hp: 900 });
  }
  const reaktor = nowy.pj.moduly.find(m => m.rodzaj === 'reaktor');
  assert.deepEqual(reaktor.srodek, [22, 0, -13.5]);
  assert.deepEqual(reaktor.wymiary, [36, 48, 16]);
  assert.ok(b.stan.hpMax.subarray(od, odModulow).every(hp => hp > 0 && hp < 50));
  for (const pole of [b.stan.hpMax, b.d.M.masa]) {
    assert.ok(Math.min(...pole.subarray(odModulow)) > Math.max(...pole.subarray(od, odModulow)));
  }
});

// Niezależnie od pudeł z JSON i od filtrowania grodzi w mapie taranu. Sprawdzamy
// wierzchołki GLB w trzech rzutach bazowego kadłuba. Sąsiednie komórki domykają szwy płyt.
test('Bellator — grodzie i moduły nie wystają za poszycie w żadnej z trzech osi', () => {
  const a = baza.glb.trafienia, b = nowy.glb.trafienia;
  const wierzcholki = new Set(b.tri.subarray(b.triStart[od]));
  assert.ok(wierzcholki.size > 0);
  for (let x = 0; x < 3; x++) {
    const y = (x + 1) % 3, z = (x + 2) % 3;
    const pos = new Float32Array(a.pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] = a.pos[i + x]; pos[i + 1] = a.pos[i + y]; pos[i + 2] = a.pos[i + z];
    }
    const m = mapaWysokosci(pos, a.tri, 2);
    for (const v of wierzcholki) {
      const i = Math.round((b.pos[3 * v + x] - m.x0) / m.cell);
      const j = Math.round((b.pos[3 * v + y] - m.y0) / m.cell);
      const h = b.pos[3 * v + z];
      let lo = Infinity, hi = -Infinity;
      for (let r = j - 1; r <= j + 1; r++) for (let s = i - 1; s <= i + 1; s++) {
        if (s < 0 || s >= m.W || r < 0 || r >= m.H) continue;
        lo = Math.min(lo, m.bot[r * m.W + s]); hi = Math.max(hi, m.top[r * m.W + s]);
      }
      if (!(lo + 1 < h && h < hi - 1)) assert.fail(`wierzchołek ${v}, oś ${z}, ${h} poza ${lo}…${hi}`);
    }
  }
});

for (const szkielet of ['pelny', 'rzadki']) test(`Bellator — spoczynek i manewr bez zerwań, szkielet ${szkielet}`, () => {
  const sc = scena(nowy, { szkielet });
  for (let i = 0; i < 90; i++) sc.krok();
  assert.equal(sc.gracz.stan.licz.oderwane, 0);
  sc.wejscie.naprzod = sc.wejscie.lewo = true;
  for (let i = 0; i < 120; i++) sc.krok();
  const v = sc.gracz.model.bodies[0].vel;
  assert.ok(Math.hypot(v.x, v.y) > 1);
  assert.equal(sc.gracz.zerwLicz, 0);
  assert.equal(sc.gracz.stan.licz.oderwane, 0);
});

test('Bellator — lustro odsłania grodzie po pierwszej wyrwie, następny strzał odrywa grodź', () => {
  const sc = scena(nowy), lustro = scena(nowy, { lustro: true }), znane = {};
  const synchronizuj = () => zastosujPaczke(lustro, zbierzPaczke(sc, znane).paczka);
  const pozy = s => s.gracz.stan.poza.subarray(od * POZA_FLOAT);
  const tor = [112, 63, 200, 0, 0, -1];
  const strzal = () => sc.strzelM('ciezka', ...tor, sc.gracz);
  const st = sc.gracz.stan;
  const traf = pomin => promienWObiekty(st, nowy.glb.trafienia, ...tor, o => st.stan[o] !== 0 || o === pomin);
  const poklad = traf(), grodz = traf(poklad.o);
  assert.ok(grodz.t - poklad.t >= 12 && grodz.t - poklad.t <= 25);
  synchronizuj();
  assert.ok(pozy(lustro).every(x => x === 0) && pozy(sc).some(x => x !== 0));
  const a = strzal();
  assert.equal(nowy.M.typ[a.o], 0);
  assert.ok(a.oderwane.includes(a.o));
  synchronizuj();
  assert.deepEqual(pozy(lustro), pozy(sc));
  lustro.gracz.stan.wezBrud();
  for (let i = 0; i < 30; i++) sc.krok();
  const b = strzal();
  assert.equal(b.o, grodz.o);
  assert.equal(nowy.M.klasa[b.o], 'grodz');
  assert.ok(b.oderwane.includes(b.o));
  synchronizuj();
  lustro.gracz.stan.wezBrud();
  for (const o of sc.gracz.stan.wolne.slice()) zamontuj(sc.gracz, o);
  synchronizuj();
  assert.ok(pozy(lustro).every(x => x === 0), 'po domknięciu kadłuba znów bez prześwitów');
});
