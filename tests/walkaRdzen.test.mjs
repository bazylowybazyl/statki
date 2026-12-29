// Nowa gra, krok 3 — RDZEŃ WALKI (czyste moduły `src/okrety-szkielet/walka/`, `swiat/`): pociski 3D w ruchu
// względnym, dziedziczenie prędkości, cel wyżej / niżej, linia ognia przez własny kadłub, wieża ginie z płytą, świat
// okrętów w biegu (dodanie i usunięcie nie rusza pozostałych), migawka walki do lustra, koszt kroku (liczby — test
// progu tylko z HULLFALL_TESTY_WYDAJNOSC=1). Dane okrętów z `assets/statki-szkielet/` (bez plików — testy pominięte).
import test from 'node:test';
import { ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';

const saDane = existsSync('assets/statki-szkielet/atlas/rzadki/szkielet-fizyka.json') && existsSync('assets/statki-szkielet/pancernik-tn/rzadki/plyty.json');
const BEZ = saDane ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

const _dane = new Map();
async function daneModelu(k) {
  if (_dane.has(k)) return _dane.get(k);
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu: dm } = await import('../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const p = plikiModelu(k), f = (u) => '.' + u;
  const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const rz = existsSync(f(p.rzadki.szkielet)) ? { sj: JSON.parse(readFileSync(f(p.rzadki.szkielet), 'utf8')), pj: JSON.parse(readFileSync(f(p.rzadki.plyty), 'utf8')) } : null;
  const d = dm(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))),
    { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz });
  _dane.set(k, d);
  return d;
}
const OPCJE = { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' };

async function scena(gracz, kukly, o = {}) {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const modele = {};
  // modele do dodawania w biegu (jak w grze: wszystkie wczytane)
  for (const k of new Set([gracz, ...kukly, 'frachtowiec', 'bellator'].filter(Boolean))) modele[k] = await daneModelu(k);
  return new ScenaSzkieletu(modele, { gracz, kukly, ...OPCJE, ...o });
}

/** Pocisk „ręcznie” w puli walki (jak `_strzal`): pozycja, prędkość, broń, strzelec. */
async function wstawPocisk(sc, p, v, bronId = 'railgun_mk2', strzelec = -1) {
  const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const W = sc.walka, j = W.n++;
  W.px[j] = p[0]; W.py[j] = p[1]; W.pz[j] = p[2]; W.vx[j] = v[0]; W.vy[j] = v[1]; W.vz[j] = v[2];
  W.wiek[j] = 0; W.zycie[j] = 5; W.bron[j] = indeksBroni(bronId); W.rodzaj[j] = 0; W.strzelec[j] = strzelec; W.mocObj[j] = -1; W.serial[j] = W.nastSerial++; W.rak[j] = -1;
  return j;
}

test('geometria wież rdzenia = układ modeli broni 3D (czop, lufy, wylot, pochylenie)', BEZ, async () => {
  const { RODZINY_WIEZ, skalaWiezy } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { buildWeapon3D, weapon3DScale } = await import('../src/3d/ships3d/weapons/weapons3D.js');
  const { MASTER_WEAPONS } = await import('../src/data/weapons.js');
  for (const [fam, R] of Object.entries(RODZINY_WIEZ)) {
    const m = buildWeapon3D(fam, { builder: true });
    const blisko = (a, b, co) => { assert.equal(a.length, b.length, co); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${co}: ${a} ≠ ${b}`)); };
    blisko([...m.trunnion], R.t, `${fam} czop`);
    assert.deepEqual(m.barrels.map((b) => [...b]), R.lufy, `${fam} lufy`);
    assert.equal(m.muzzleX, R.wylot, `${fam} wylot`);
    assert.deepEqual([...m.pitch], R.pion, `${fam} pochylenie`);
    assert.deepEqual(m.barrelShift ? [...m.barrelShift] : null, R.przes, `${fam} przesunięcie luf`);
  }
  for (const id of ['railgun_mk2', 'special_yamato_l', 'special_yamato_cannon', 'laser_pd_mk1', 'ciws_mk1', 'ciws_mk2', 'missile_rack']) {
    for (const t of ['L', 'Capital']) assert.ok(Math.abs(skalaWiezy(id, t) - weapon3DScale(MASTER_WEAPONS[id], t)) < 1e-12, `${id} skala ${t}`);
  }
});

test('gniazda: Atlas 12 Tempest + 8 Yamato Capital + 19 wyrzutni + 19 CIWS, Bellator 20 wież z części GLB (6 CIWS); czop przy obiekcie', BEZ, async () => {
  const { wiezeModelu, liczbyGrup } = await import('../src/okrety-szkielet/walka/gniazda.js');
  const sc = await scena('atlas', ['bellator']);
  const wa = wiezeModelu(sc.dane('atlas')), wb = wiezeModelu(sc.dane('bellator'));
  assert.deepEqual(liczbyGrup(wa), { 1: 12, 2: 8, 3: 19, 4: 19 });
  assert.ok(wa.filter(w => w.grupa === 2).every(w => w.bron === 'special_yamato_cannon' && w.rodzinaObrazu === 'yamato'));
  assert.ok(wa.filter((w) => w.grupa === 4).every((w) => w.bron === 'ciws_mk1' && w.rodzinaObrazu === 'ciws1'), 'Atlas: CIWS Mk I z modelem');
  // jedna lufa na zestaw 4 małych gniazd: każde dwie lufy PD dalej niż 30 j. (zestawy w kratce 25 j.)
  const pd = wa.filter((w) => w.grupa === 4);
  for (let a = 0; a < pd.length; a++) for (let b = a + 1; b < pd.length; b++) assert.ok(Math.hypot(pd[a].p[0] - pd[b].p[0], pd[a].p[1] - pd[b].p[1]) > 30, 'lufa na zestaw');
  // dookólnie: obie burty i oś
  assert.ok(pd.filter((w) => w.p[1] > 60).length >= 6 && pd.filter((w) => w.p[1] < -60).length >= 6, 'lewa i prawa burta');
  assert.equal(wb.length, 20);
  assert.deepEqual(liczbyGrup(wb)[4], 6);
  assert.ok(wb.filter((w) => w.grupa === 4).every((w) => w.bron === 'ciws_mk1'), 'Bellator: Helios PD → CIWS Mk I (piraci)');
  assert.ok(wb.every((w) => w.ukryjCzesc && w.rodzina), 'wieże Bellatora: część GLB zastąpiona modelem');
  // czop leży w pudle swojego obiektu (rama P0) z zapasem
  for (const [d, W] of [[sc.dane('atlas'), wa], [sc.dane('bellator'), wb]]) {
    for (const w of W) {
      const e = d.pj.obiekty[w.o], c = d.com;
      for (let q = 0; q < 2; q++) assert.ok(w.p[q] + c[q] >= e.pudlo.min[q] - 1 && w.p[q] + c[q] <= e.pudlo.max[q] + 1, `${w.nazwa} oś ${q}`);
    }
  }
});

test('pocisk trafia okręt w ruchu (odcinek w ruchu względnym) i NIE trafia okrętu za nim', BEZ, async () => {
  const sc = await scena(null, ['bellator', 'frachtowiec']);
  const [A, B] = sc.kukly;
  // B 1200 j. za A na osi strzału; A leci w poprzek strzału 200 j/s
  A.ustawPoze(0, 0, 0, 0, 0, 200, 0); A.dzialajacy = false;
  B.ustawPoze(0, 1500, 0, 0); B.dzialajacy = false;
  sc.krok();
  const yA = A.model.bodies[0].pos.y, odl0A = A.stan.licz.oderwane, odl0B = B.stan.licz.oderwane, z0B = B.zerwLicz;
  // pocisk z dołu kadru (−3000 w y) wzdłuż +Y, nisko nad pokładem: spotka A w ruchu
  await wstawPocisk(sc, [0, yA - 1600, 30], [0, 8000, 0]);
  let traf = null;
  for (let k = 0; k < 40 && sc.walka.n; k++) { sc.krok(); if (sc.walka.nTrafien) traf = Array.from(sc.walka.trafienia.subarray(0, ZD_TRAF)); }
  assert.ok(traf, 'pocisk trafił');
  assert.equal(traf[10], A.id, 'trafiony pierwszy okręt na drodze');
  assert.ok(Number.isInteger(traf[14]) && traf[14] >= -1 && traf[14] < A.stan.n);
  assert.ok(A.stan.licz.oderwane > odl0A || A.zerwLicz > 0 || A.stan.hp.some((h, o) => h < A.stan.hpMax[o]), 'A uszkodzony');
  assert.equal(B.stan.licz.oderwane, odl0B); assert.equal(B.zerwLicz, z0B);
  assert.ok(B.stan.hp.every((h, o) => h === B.stan.hpMax[o]), 'B nietknięty');
});

for (const strona of [1, -1]) test(`Atlas — Yamato Capital strzela z trzech wylotów do celu ${strona > 0 ? 'nad' : 'pod'} kadłubem`, BEZ, async () => {
  const { ZD_STRZAL, ID_BRONI, ramaWiezy, wylotLufy } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scena('atlas', []), g = sc.gracz, W = sc.walka, p = g.model.bodies[0].pos;
  W.ogien(g.id, 2, true, { punkt: [p.x - 2300, p.y + 250, p.z + strona * 650] });
  const salwy = new Map(), P = [], M = [], L = [], D = [];
  for (let krok = 0; krok < 245; krok++) {
    sc.krok();
    for (let j = 0; j < W.nStrzalow; j++) {
      const s = j * ZD_STRZAL, i = W.strzaly[s + 11], lufa = W.strzaly[s + 14];
      assert.equal(ID_BRONI[W.strzaly[s + 9]], 'special_yamato_cannon');
      const w = g.walka.def[i];
      assert.equal(w.gora, strona);
      ramaWiezy(g, w, P, M);
      wylotLufy(w, g.walka.yaw[i], g.walka.pitch[i], lufa, P, M, L, D);
      for (let a = 0; a < 3; a++) assert.ok(Math.abs(L[a] - W.strzaly[s + a]) < 0.001);
      if (!salwy.has(i)) salwy.set(i, []);
      salwy.get(i).push({ lufa, krok, x: L[0], y: L[1] });
    }
  }
  assert.ok(salwy.size > 0);
  for (const [i, salwa] of salwy) {
    assert.equal(g.walka.bron[i].obrazenia, 850);
    assert.deepEqual(salwa.map(s => s.lufa), [0, 1, 2]);
    assert.ok(salwa.every(s => s.krok === salwa[0].krok));
    assert.ok(Math.hypot(salwa[0].x - salwa[2].x, salwa[0].y - salwa[2].y) > 9);
  }
});

test('Iron Skull — para Kła razem, Rozpruwacz kolejno z trzech wylotów, także po puszczeniu spustu', BEZ, async () => {
  const { ramaWiezy, wylotLufy, ID_BRONI, ZD_STRZAL } = await import('../src/okrety-szkielet/walka/walka.js');
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const sc = await scena('iron-skull', []), g = sc.gracz, W = sc.walka;
  g.ustawPoze(0, 0, 0, 0);
  const cel = { punkt: [-700, 1212, 180] };
  for (const gr of [1, 2]) W.ogien(g.id, gr, true, cel);
  const salwy = new Map(), P = [], M = [], L = [], D = [];
  let pierwsza = -1;
  for (let krok = 0; krok < 270; krok++) {
    sc.krok();
    for (let j = 0; j < W.nStrzalow; j++) {
      const s = j * ZD_STRZAL, i = W.strzaly[s + 11], w = g.walka.def[i];
      assert.equal(ID_BRONI[W.strzaly[s + 9]], w.bron);
      if (!salwy.has(i)) salwy.set(i, []);
      const strzaly = salwy.get(i);
      if (w.bron === 'pirate_ripper' && pierwsza < 0) {
        pierwsza = i;
        W.ogien(g.id, 2, false, cel);
      }
      ramaWiezy(g, w, P, M);
      const lufa = W.strzaly[s + 14];
      assert.equal(lufa, strzaly.length % g.walka.bron[i].lufy);
      wylotLufy(w, g.walka.yaw[i], g.walka.pitch[i], lufa, P, M, L, D);
      for (let a = 0; a < 3; a++) assert.ok(Math.abs(L[a] - W.strzaly[s + a]) < 0.001, w.nazwa);
      strzaly.push(krok);
    }
  }
  assert.ok([...salwy].some(([i, s]) => g.walka.def[i].bron === 'pirate_fang' && s.length >= 2 && s[0] === s[1]));
  const ciezka = salwy.get(pierwsza);
  assert.equal(ciezka?.length, 3);
  for (let i = 1; i < 3; i++) assert.ok(Math.abs((ciezka[i] - ciezka[i - 1]) * DT - 0.12) < DT);
});

test('dziedziczenie prędkości: pocisk = prędkość broni wzdłuż lufy + 100% prędkości wylotu okrętu', BEZ, async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scena('atlas', ['bellator']);
  const g = sc.gracz, b = g.model.bodies[0];
  // gracz leci 300 j/s na wschód, cel daleko na północy
  b.vel.x = 300; b.vel.y = 0;
  sc.walka.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 4000, b.pos.z + 40] });
  let s = null;
  for (let k = 0; k < 240 && !s; k++) { sc.krok(); b.vel.x = 300; b.vel.y = 0; b.vel.z = 0; if (sc.walka.nStrzalow) s = Array.from(sc.walka.strzaly.subarray(0, 15)); }
  assert.ok(s, 'wieża wystrzeliła');
  const B = sc.walka.lot(bronOkretu('railgun_mk2'));   // prędkość po nastawach zasięgu (domyślnie ×2, rośnie z zasięgiem)
  // pocisk z tego strzału: ostatni w puli z tym wylotem
  const W = sc.walka;
  let j = -1;
  for (let i = 0; i < W.n; i++) if (W.px[i] === s[0] && W.py[i] === s[1] && W.pz[i] === s[2]) j = i;
  assert.ok(j >= 0, 'pocisk ze strzału w puli');
  const ex = s[3] * B.predkosc + s[6], ey = s[4] * B.predkosc + s[7], ez = s[5] * B.predkosc + s[8];
  assert.ok(Math.abs(s[6] - 300) < 5, `prędkość wylotu ${s[6]}`);
  assert.ok(Math.abs(W.vx[j] - ex) < 1e-6 && Math.abs(W.vy[j] - ey) < 1e-6 && Math.abs(W.vz[j] - ez) < 1e-6, 'v = kierunek × prędkość broni + prędkość wylotu');
  assert.ok(Math.abs(W.ivx[j] - s[6]) < 1e-3);
});

test('cel 400 j. wyżej i niżej: lufy w górę / w dół w swoim zakresie, pocisk leci w 3D i trafia', BEZ, async () => {
  for (const dz of [400, -150]) {
    const sc = await scena('atlas', ['bellator']);
    const g = sc.gracz, cel = sc.kukly[0], bc = cel.model.bodies[0];
    cel.dzialajacy = false;
    // cel przed dziobem Atlasa, wyżej / niżej o dz
    const bg = g.model.bodies[0];
    cel.ustawPoze(bg.pos.x, bg.pos.y + 2200, bg.pos.z + dz, 0);
    sc.krok();
    sc.walka.ogien(g.id, 1, true, { okret: cel.id, lokalny: [0, 0, 0] });
    let traf = 0, vzMax = 0, vzMin = 0;
    for (let k = 0; k < 360; k++) {
      sc.krok();
      for (let i = 0; i < sc.walka.n; i++) { vzMax = Math.max(vzMax, sc.walka.vz[i]); vzMin = Math.min(vzMin, sc.walka.vz[i]); }
      for (let t = 0; t < sc.walka.nTrafien; t++) if (sc.walka.trafienia[t * ZD_TRAF + 10] === cel.id) traf++;
    }
    const W = g.walka, pit = Array.from(W.pitch).filter((p, i) => W.def[i].grupa === 1);
    if (dz > 0) { assert.ok(vzMax > 300, `pociski w górę (vz ${vzMax})`); assert.ok(Math.max(...pit) > 0.1, 'lufy w górę'); }
    else assert.ok(vzMin < -30, `pociski w dół (vz ${vzMin})`);
    assert.ok(traf > 0, `trafienia w cel ${dz > 0 ? 'wyżej' : 'niżej'}: ${traf}`);
    void bc;
  }
});

test('linia ognia: wieża nie strzela przez własny kadłub; cel pod kadłubem — górne wieże milczą', BEZ, async () => {
  const { liniaPrzezKadlub } = await import('../src/okrety-szkielet/walka/celowanie.js');
  const { ZD_STRZAL } = await import('../src/okrety-szkielet/walka/walka.js');
  const sc = await scena('atlas', ['bellator']);
  const d = sc.dane('atlas'), M = d.mapa;
  // odcinek z prawej burty na lewą na wysokości pokładu — przez kadłub; ten sam 300 j. nad pokładem — wolny
  assert.equal(liniaPrzezKadlub(M, 0, -400, 20, 0, 400, 20), true);
  assert.equal(liniaPrzezKadlub(M, 0, -400, 400, 0, 400, 400), false);
  // cel 800 j. pod środkiem Atlasa: górne wieże (pochylenie ≥ −8°) nie strzelają
  const g = sc.gracz, b = g.model.bodies[0];
  sc.walka.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y, b.pos.z - 800] });
  sc.walka.ogien(g.id, 2, true);
  let n = 0;
  for (let k = 0; k < 240; k++) {
    sc.krok();
    for (let s = 0; s < sc.walka.nStrzalow; s++) {
      const w = g.walka.def[sc.walka.strzaly[s * ZD_STRZAL + 11]];
      assert.equal(w.gora, -1, `strzał przez kadłub z ${w.nazwa}`);
      n++;
    }
  }
  assert.ok(n > 0, 'dolne wieże ostrzeliwują cel pod kadłubem');
  // Cel po lewej na wysokości pokładu. Dolna wieża na dziobie może strzelić pod kadłubem.
  sc.walka.ogien(g.id, 0, false);
  const R = g.model.ramaM.R;
  const lewo = [b.pos.x + R[1] * 3000, b.pos.y + R[4] * 3000, b.pos.z + 20];
  sc.walka.ogien(g.id, 1, true, { punkt: lewo });
  let naLewo = 0;
  for (let k = 0; k < 300; k++) {
    sc.krok();
    for (let s = 0; s < sc.walka.nStrzalow; s++) {
      const j = s * ZD_STRZAL, w = g.walka.def[sc.walka.strzaly[j + 11]];
      const od = g.model.doRamyT(sc.walka.strzaly, j, []), doCelu = g.model.doRamyT(lewo, 0, []);
      assert.equal(liniaPrzezKadlub(M, ...od, ...doCelu), false, `strzał przez kadłub z ${w.nazwa}`);
      if (w.p[1] < -60) assert.equal(w.gora, -1, `górna wieża prawej burty strzeliła przez pokład z ${w.nazwa}`);
      naLewo++;
    }
  }
  assert.ok(naLewo > 0, 'wieże z wolną linią ognia strzelają w lewo');
});

test('wieża ginie z płytą: obiekt mocowania oderwany → wieża martwa, nie strzela; reszta dalej', BEZ, async () => {
  const { PRZYCZYNA } = await import('../src/okrety-szkielet/plyty/mocowania.js');
  const sc = await scena('atlas', ['bellator']);
  const g = sc.gracz, b = g.model.bodies[0];
  sc.walka.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 3000, b.pos.z + 300] });
  sc.krok();
  const W = g.walka, i = W.def.findIndex((w) => w.grupa === 1);
  g.stan.oderwij(g.model, W.def[i].o, PRZYCZYNA.BRON, 0, 0, 30, sc.czas);
  let zWiezy = 0, inne = 0;
  for (let k = 0; k < 240; k++) { sc.krok(); for (let s = 0; s < sc.walka.nStrzalow; s++) { if (sc.walka.strzaly[s * 15 + 11] === i) zWiezy++; else inne++; } }
  assert.equal(W.zyje[i], 0);
  assert.equal(zWiezy, 0);
  assert.ok(inne > 0, 'pozostałe wieże strzelają');
});

test('świat w biegu: dodanie i usunięcie okrętu daleko nie zmienia stanu pozostałych (bit w bit); id i pary', BEZ, async () => {
  const przebieg = async (zDodaniem) => {
    const sc = await scena('atlas', ['bellator']);
    sc.taranuj(250, 'prawa');
    const g = sc.gracz, b = g.model.bodies[0];
    sc.walka.ogien(g.id, 1, true, { okret: sc.kukly[0].id, lokalny: [0, 0, 20] });
    let id = null;
    for (let k = 0; k < 90; k++) {
      if (zDodaniem && k === 10) { id = sc.dodajOkret('frachtowiec', { x: 20000, y: 20000, z: 0, kurs: 1 }); assert.equal(id, 3); }
      if (zDodaniem && k === 50) assert.equal(sc.usunOkret(id), true);
      sc.krok();
    }
    return { g: [b.pos.x, b.pos.y, b.pos.z, ...g.X.slice(0, 60)], c: [...sc.kukly[0].X], hp: [...sc.kukly[0].stan.hp], n: sc.walka.n, okrety: sc.okrety.map((o) => o.id) };
  };
  const a = await przebieg(false), b = await przebieg(true);
  assert.deepEqual(b.okrety, [1, 2]);
  assert.deepEqual(b.g, a.g); assert.deepEqual(b.c, a.c); assert.deepEqual(b.hp, a.hp); assert.equal(b.n, a.n);
});

test('świat w biegu: okręt dodany blisko dostaje parę styku i wieże; gracza nie da się usunąć', BEZ, async () => {
  const sc = await scena('atlas', ['bellator']);
  const id = sc.dodajOkret('bellator', { x: 1500, y: 0, z: 0, kurs: 0 });
  sc.krok();
  const ok = sc.okrety.find((o) => o.id === id);
  assert.ok(ok.walka && ok.walka.n === 20);
  assert.ok(sc.pary.some((p) => p.A === ok || p.B === ok), 'para z nowym okrętem');
  assert.equal(sc.usunOkret(sc.gracz.id), false);
  // okręt 50 tys. j. dalej — bez par (siatka)
  const id2 = sc.dodajOkret('frachtowiec', { x: 50000, y: 50000 });
  sc.krok();
  const ok2 = sc.okrety.find((o) => o.id === id2);
  assert.ok(!sc.pary.some((p) => p.A === ok2 || p.B === ok2));
});

test('migawka walki: lustro dostaje pociski, kąty wież i zdarzenia kroku; dodanie okrętu w lustrze daje to samo id', BEZ, async () => {
  const { zbierzKrok, zbierzPaczke, zastosujKrok, zastosujPaczke } = await import('../src/okrety-szkielet/migawka.js');
  const sc = await scena('atlas', ['bellator']);
  const lu = await scena('atlas', ['bellator'], { lustro: true });
  assert.equal(lu.pary.length, 0, 'lustro bez par styku');
  const znane = {};
  const g = sc.gracz, b = g.model.bodies[0];
  sc.walka.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 3000, b.pos.z + 200] });
  const idW = sc.dodajOkret('frachtowiec', { x: 5000, y: 0 }), idL = lu.dodajOkret('frachtowiec', { x: 5000, y: 0 });
  assert.equal(idW, idL);
  let strzaly = 0;
  for (let k = 0; k < 120; k++) {
    const dt = sc.krok();
    const K = zbierzKrok(sc, dt);
    zastosujKrok(lu, K);
    strzaly += lu.walka.zd.nStrzalow;
    assert.equal(lu.walka.zd.nTrafien, sc.walka.nTrafien);
    for (let j = 14; j < lu.walka.zd.trafienia.length; j += ZD_TRAF)
      assert.equal(lu.walka.zd.trafienia[j], sc.walka.trafienia[j]);
    zastosujPaczke(lu, zbierzPaczke(sc, znane, k === 0).paczka);
  }
  assert.ok(strzaly > 0);
  assert.equal(lu.walka.n, sc.walka.n);
  for (let i = 0; i < sc.walka.n; i++) { assert.equal(lu.walka.serial[i], sc.walka.serial[i]); assert.equal(lu.walka.px[i], sc.walka.px[i]); }
  assert.deepEqual(Array.from(lu.gracz.walka.yaw), Array.from(sc.gracz.walka.yaw));
  assert.deepEqual(lu.okrety.map((o) => o.id), sc.okrety.map((o) => o.id));
});

test('koszt kroku: 30 okrętów w spoczynku + 200 pocisków w locie (liczby)', BEZ, async () => {
  const { koszt } = await kosztKroku();
  console.log(`# koszt kroku: ${JSON.stringify(koszt)}`);
  assert.ok(koszt.krokMs > 0);
});

test('koszt kroku — próg (30 okrętów, 200 pocisków: mediana kroku < 6 ms)', { ...BEZ, ...WYDAJNOSC }, async () => {
  const { koszt } = await kosztKroku();
  assert.ok(koszt.krokMs < 6, JSON.stringify(koszt));
});

let _koszt = null;
async function kosztKroku() {
  if (_koszt) return _koszt;
  const { prng } = await import('../src/okrety-szkielet/stale.js');
  const sc = await scena(null, ['bellator']);
  // 30 okrętów w siatce 6 × 5 co 1500 j. (Bellatory, frachtowce, Iron Skulle), w spoczynku
  const modele = ['bellator', 'frachtowiec', 'iron-skull'];
  for (const k of modele) if (!sc.modele[k]) sc.modele[k] = await daneModelu(k);
  sc.usunOkret(sc.kukly[0].id);
  let n = 0;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) sc.dodajOkret(modele[n++ % 3], { x: i * 1500, y: j * 1500, kurs: 0, dzialajacy: true });
  for (let k = 0; k < 30; k++) sc.krok();
  // 200 pocisków przez rój: wysoko (z 250 — nad pokładami) i nisko (z 30 — przez kadłuby), uzupełniane do 200
  const L = prng(0x77);
  const uzupelnij = async () => {
    while (sc.walka.n < 200) {
      const x = L() * 7500, y = L() * 6000, a = L() * Math.PI * 2, z = L() < 0.85 ? 250 + L() * 200 : 20 + L() * 30;
      await wstawPocisk(sc, [x, y, z], [Math.cos(a) * 3000, Math.sin(a) * 3000, 0]);
      sc.walka.zycie[sc.walka.n - 1] = 2.5;
    }
  };
  const czasy = [];
  for (let k = 0; k < 180; k++) { await uzupelnij(); const t = sc.krok(); if (k >= 30) czasy.push(t); }
  czasy.sort((a, b) => a - b);
  const W = sc.walka;
  _koszt = { koszt: { okrety: sc.okrety.length, pociski: 200, krokMs: +czasy[czasy.length >> 1].toFixed(3), krokP95: +czasy[Math.floor(czasy.length * 0.95)].toFixed(3),
    walkaMs: +sc.stat.walkaMs.toFixed(3), pary: sc.pary.length, trafienia: W.licz.trafienia } };
  return _koszt;
}

test('napęd (krok 2): broń gracza zablokowana w skoku, ładowaniu skoku i hipercruise\'ie; spoczynek — wolna', async () => {
  const { blokadaNapedu } = await import('../src/okrety-szkielet/walka/walka.js');
  assert.equal(blokadaNapedu(null), false);
  assert.equal(blokadaNapedu({ wyj: { duch: false }, warp: { state: 'idle' } }), false);
  assert.equal(blokadaNapedu({ wyj: { duch: true }, warp: { state: 'idle' } }), true, 'duch (skok, rampa, hipercruise)');
  assert.equal(blokadaNapedu({ wyj: { duch: false }, warp: { state: 'charging' } }), true, 'ładowanie skoku');
});

test('przestawienie okrętu (teleport, taran pokazowy): rama początku odcinków pocisków = nowa poza', BEZ, async () => {
  const sc = await scena('atlas', ['bellator']);
  sc.krok();
  const g = sc.gracz;
  g.ustawPoze(50000, 40000, 0, 0);
  const p = g.walka.poprz, r = g.model.ramaM;
  assert.deepEqual([...p.pos], [...r.pos]);
});
