// Układ dużych planet (`src/gra/duzyUklad.js`): nic na siebie nie nachodzi przy żadnym ziarnie, z daleka planety są małe,
// a obraz, trasy, radar i pas czytają te same promienie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CIALA_DUZE, PRZELACZNIK_UKLADU, PRZERWA, SKALA_DUZEGO_UKLADU, ksiezyceDuze, najmniejszaSkala, zasiegCiala, zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { ustawGruboscPasa } from '../src/game/beltVolume.js';
import { zbudujUklad, miejsceStartu, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { kuleSwiata, wlotWCialo } from '../src/gra/cialaNiebieskie.js';
import { celePodrozy, kuleFizyki } from '../src/gra/naped/kule.js';
import { PLANETY_LOTU, strefaBezSkal, ukladZLotem } from '../src/gra/planeta21/planetyLotu.js';
import { CIALA_LOTU, KRES } from '../src/game/planeta21/uklad.js';
import { createBeltWorld } from '../src/game/beltWorld.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { podejsciaOrbity, startPrzyRingu, wejscieStoczni, wyborStoczni, PODEJSCIE_ZIEMI } from '../src/gra/stocznia/stanStoczni.js';
import { osPlanety } from '../src/data/osiePlanet.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';

/** Wszystkie bryły układu ze strefami: Słońce, planety, Luna i pozostałe księżyce. */
const bryly = (u) => [{ id: 'sun', x: u.SUN.x, y: u.SUN.y, r: CIALA_DUZE.sun.strefa },
  ...u.planets.flatMap((p) => [{ id: p.id, x: p.x, y: p.y, r: p.ladowanie.strefa },
    ...(p.ksiezyce ?? []).filter((k) => k.id !== 'luna').map((k) => ({ id: k.id, x: k.x, y: k.y, r: k.strefa }))])];

test('duży układ: żadna para stref nie nachodzi — 400 ziaren, Słońce, planety i wszystkie księżyce', () => {
  for (let i = 0; i < 400; i++) {
    const b = bryly(zbudujDuzyUklad((i * 2654435761) >>> 0));
    assert.equal(b.length, 1 + 8 + 22);
    for (let j = 0; j < b.length; j++) for (let k = j + 1; k < b.length; k++) {
      const d = Math.hypot(b[j].x - b[k].x, b[j].y - b[k].y) - b[j].r - b[k].r;
      assert.ok(d > 0, `ziarno ${i}: ${b[j].id} i ${b[k].id} nachodzą o ${-d} m`);
    }
  }
});

test('duży układ: księżyce Urana krążą za pierścieniami w płaszczyźnie jego równika', () => {
  for (const seed of [0, 7, 424242, ZIARNO_STARTU]) {
    const u = zbudujDuzyUklad(seed), p = u.planets.find((q) => q.id === 'uranus'), os = osPlanety('uranus', u.SUN.x - p.x, p.y - u.SUN.y);
    assert.equal(p.ksiezyce.length, 5);
    for (const k of p.ksiezyce) {
      const d = [k.x - p.x, p.y - k.y, k.z], r = Math.hypot(...d);
      assert.ok(Math.abs(r - k.orbita) < 1 && r - k.R > 2.06 * p.ladowanie.R, k.id);          // pierścień epsilon kończy się na 2,01 R
      assert.ok(Math.abs(d[0] * os[0] + d[1] * os[1] + d[2] * os[2]) < 1, `${k.id} poza równikiem`);
      assert.ok(Math.abs(Math.hypot(d[0], d[1]) - k.rzut) < 1 && Math.abs(k.z) > p.ladowanie.strefa, k.id);
    }
  }
});

test('duży układ: pierścienie zajęte przez ciała z księżycami są rozłączne', () => {
  assert.equal(SKALA_DUZEGO_UKLADU, 600);
  assert.ok(SKALA_DUZEGO_UKLADU >= najmniejszaSkala());
  const u = zbudujDuzyUklad(1), planety = u.planets.filter((p) => p.id !== 'luna');
  assert.equal(u.skalaOrbit, SKALA_DUZEGO_UKLADU);
  let poprzedni = zasiegCiala('sun');
  for (const p of planety) {
    const wolne = p.orbitRadius - zasiegCiala(p.id) - poprzedni;
    assert.ok(wolne >= PRZERWA, `${p.id}: ${wolne}`);
    poprzedni = p.orbitRadius + zasiegCiala(p.id);
  }
});

test('duży układ: z orbity jednej planety inne są małymi tarczami, także Luna z Ziemi i najbliższy sąsiad', () => {
  const u = zbudujDuzyUklad(ZIARNO_STARTU), planety = u.planets.filter((p) => p.id !== 'luna');
  const kat = (R, d) => 2 * Math.asin(R / d) * 180 / Math.PI;
  for (const a of planety) for (const b of planety) if (a !== b) {
    const k = kat(b.ladowanie.R, Math.abs(a.orbitRadius - b.orbitRadius));   // najmniejsza możliwa odległość, każde ziarno
    assert.ok(k < 5, `${b.id} z ${a.id}: ${k.toFixed(1)}°`);
  }
  const Z = u.planets.find((p) => p.id === 'earth'), L = u.planets.find((p) => p.id === 'luna');
  const luna = kat(L.ladowanie.R, Math.hypot(L.x - Z.x, L.y - Z.y));
  assert.ok(luna > 1 && luna < 2, luna.toFixed(2));
});

test('duży układ: księżyce Neptuna krążą za jego pierścieniami', () => {
  const N = CIALA_DUZE.neptune, adams = 62932 / 24764;
  for (const k of ksiezyceDuze('neptune')) assert.ok(k.orbita - k.strefa > adams * N.R, `${k.id}: ${(k.orbita / N.R).toFixed(2)} R`);
});

test('duży układ: prawdziwe promienie ciał skalistych, olbrzymy większe od Ziemi, lądowanie na każdym ciele z terenem', () => {
  const u = zbudujDuzyUklad(ZIARNO_STARTU), c = Object.fromEntries(u.planets.map((p) => [p.id, p.ladowanie]));
  for (const id of ['mercury', 'venus', 'earth', 'mars', 'luna']) assert.equal(c[id].R, CIALA_LOTU[id].R);
  assert.equal(c.venus.R + CIALA_LOTU.venus.poziom, 6051800);   // R sięga najniższego punktu
  for (const id of ['jupiter', 'saturn', 'uranus', 'neptune']) assert.ok(c[id].R > 1.5 * c.earth.R, id);
  assert.ok(u.SUN.r > c.earth.R);
  // bez wyboru w „Lot planetarny” gra zaczyna się przy Ziemi, wybór przenosi start na inne ciało
  assert.equal(u.ladowanie, c.earth);
  assert.equal(u.ladowanie.tryb, 'sol');
  for (const [id, w] of Object.entries(PLANETY_LOTU)) for (const [tryb, start] of Object.entries(w.tryby)) {
    const v = zbudujDuzyUklad(ZIARNO_STARTU, tryb);
    assert.equal(v.ladowanie.id, id);
    assert.equal(v.ladowanie.tryb, start);
    assert.deepEqual(v.planets.filter((p) => p.ladowanie.tryb).map((p) => p.id).sort(), Object.keys(PLANETY_LOTU).sort());
  }
  // Planeta 21 nie należy do Układu Słonecznego
  assert.equal(zbudujDuzyUklad(ZIARNO_STARTU, 'ring').planeta21, undefined);
  // dawny układ (F2) zostaje bez zmian
  assert.equal(zbudujUklad(ZIARNO_STARTU, { orbity: 10 }).planets.some((p) => p.ladowanie || p.ksiezyce), false);
});

test('duży układ jest domyślny, także gdy przeglądarka pamięta wybór sprzed zmiany domyślnej', () => {
  const rejestr = (zapis, adres = '') => {
    const m = { t: zapis && JSON.stringify(zapis), getItem: () => m.t ?? null, setItem: (_k, v) => { m.t = v; } };
    return { m, R: utworzRejestr({ magazyn: m, adres }) };
  };
  assert.equal(rejestr(null).R.dodaj(PRZELACZNIK_UKLADU), 'duzy');
  const { m, R } = rejestr({ ukladPlanet: 'dzisiejszy', orbity: 5 });
  assert.equal(R.dodaj(PRZELACZNIK_UKLADU), 'duzy');
  // nowy wybór dawnego układu w F2 działa po przeładowaniu, a narzędzia wybierają układ adresem
  assert.ok(R.ustaw('ukladPlanet', 'dzisiejszy'));
  assert.equal(utworzRejestr({ magazyn: m }).dodaj(PRZELACZNIK_UKLADU), 'dzisiejszy');
  assert.equal(rejestr(null, '?ukladPlanet=dzisiejszy').R.dodaj(PRZELACZNIK_UKLADU), 'dzisiejszy');
});

test('duży układ: obraz, trasy i cele czytają te same ciała, start leży 400 km nad Ziemią poza wszystkimi strefami', () => {
  for (const seed of [0, 7, 21, 424242, ZIARNO_STARTU]) {
    const u = zbudujDuzyUklad(seed), s = miejsceStartu(u), osie = utworzUklad(s.x, -s.y);
    const kule = kuleSwiata(u), trasy = kuleFizyki(u, osie), cele = celePodrozy(u).map((c) => c.id);
    assert.equal(kule.length, 10);
    for (const p of u.planets) {
      const k = kule.find((q) => q.id === p.id), t = trasy.find((q) => q.id === p.id);
      assert.equal(k.R, p.ladowanie.R); assert.equal(t.R, p.ladowanie.R);
      assert.equal(t.ring, 0);
      assert.ok(t.rOmin > k.R && t.rOmin < p.ladowanie.strefa + 2001, p.id);
      assert.ok(cele.includes(p.id), p.id);
    }
    const ziemia = u.planets.find((p) => p.id === 'earth');
    assert.equal(Math.round(Math.hypot(s.x - ziemia.x, s.y - ziemia.y) - ziemia.ladowanie.R), 400000);
    assert.equal(wlotWCialo(kule, s.x, s.y, 0), null);
    for (const b of bryly(u)) if (b.id !== 'earth') assert.ok(Math.hypot(s.x - b.x, s.y - b.y) > b.r, b.id);
    assert.ok(400000 > KRES);
  }
});

test('duży układ: ring Terra Novy stoi 350 km nad Ziemią, gra zaczyna się przed jego bramą, a kukły stoją dalej', () => {
  for (const seed of [0, 7, 424242, ZIARNO_STARTU]) {
    const u = zbudujDuzyUklad(seed), z = u.planets.find((p) => p.id === 'earth'), o = z.ringTN.plan.orbita, R = z.ladowanie.R;
    assert.equal(o.r, R + 350000);
    // kadłub ringu (od -22,1 do +15,1 km od osi) leży nad strefą lotu Ziemi, a jego miejsce jest zarezerwowane w strefie ciała
    assert.ok(o.r - 22100 > R + KRES && z.ringTN.zew < R + z.ladowanie.strefa);
    assert.equal(wyborStoczni({ dodaj: () => assert.fail('bez przełącznika') }, u), 'C');
    const plan = ukladStoczni(wejscieStoczni(u, [], 'C')), srodek = { x: z.x, y: -z.y };
    assert.deepEqual(plan.srodekRingu, srodek);
    const odOsi = (p) => Math.hypot(p.x - srodek.x, p.y - srodek.y) - o.r;
    assert.equal(podejsciaOrbity(u), PODEJSCIE_ZIEMI);
    for (const { wartosc: id } of PODEJSCIE_ZIEMI.opcje) {
      const p = plan.punkty.podejscia[id];
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.kurs) && Math.abs(odOsi(p)) < 22000, id);
    }
    const start = plan.punkty.podejscia[PODEJSCIE_ZIEMI.domyslna], s = miejsceStartu(u), port = z.ringTN.port;
    // Atlas stoi za nabrzeżami, dziobem do bramy, a miejsce dolotu i kukły leżą na tej samej osi za nim
    assert.ok(odOsi(start) > 15100 && odOsi(start) < 20000);
    assert.ok(Math.abs(odOsi({ x: port.x, y: -port.y }) - 18000) < 1);
    assert.ok(Math.abs(Math.cos(port.kurs - start.kurs) - 1) < 1e-9);
    assert.ok(Math.abs(odOsi({ x: s.x, y: -s.y }) - 50000) < 1);
    const kat = Math.atan2(start.y - srodek.y, start.x - srodek.x);
    assert.ok(Math.abs(Math.cos(start.kurs - kat) + 1) < 1e-9);
    assert.ok(Math.hypot(start.x - s.x, start.y + s.y) < 33000);
    // R01 na dziennej stronie: punkt osi kanału widzi Słońce
    const r01 = punktOrbity21(srodek, o, 0), dx = u.SUN.x - z.x, dy = -(u.SUN.y - z.y);
    assert.ok((r01.x - srodek.x) * dx + (r01.y - srodek.y) * dy > 0);
  }
});

test('duży układ: wybór startu nad gruntem zostawia gracza nad planetą, ring stoi zawsze', () => {
  for (const [tryb, przyRingu] of [['wyl', true], ['ziemia', false], ['mars', false], ['marsSol', true], ['luna', false], ['ring', true]]) {
    const u = zbudujDuzyUklad(ZIARNO_STARTU, tryb);
    assert.equal(startPrzyRingu(u), przyRingu, tryb);
    assert.ok(u.planets.find((p) => p.id === 'earth').ringTN);
  }
  assert.equal(startPrzyRingu(zbudujUklad(ZIARNO_STARTU, { orbity: 10 })), true);
});

test('dzisiejszy układ: skały pasa nie wiszą nad gruntem Marsa i Ziemi w skali lotu ani w nim nie tkwią (audyt m1)', () => {
  ustawGruboscPasa('cienki');
  for (const tryb of ['mars', 'ziemia']) {
    const u = ukladZLotem(ZIARNO_STARTU, 10, tryb), k = u.ladowanie, r = k.R + k.atm;
    const pas = createBeltWorld({ planets: u.planets, sun: u.SUN, auToWorld: u.auInWorldUnits }), pole = pas.field;
    const wStrefie = () => {
      let n = 0;
      pole.bands.forEach((pasmo, b) => pasmo.octaves.forEach(({ cell }, o) => {
        for (let i = 0; i < 96; i++) {
          const a = i / 48 * Math.PI, x = Math.floor((k.x + Math.cos(a) * k.R) / cell), y = Math.floor((k.y + Math.sin(a) * k.R) / cell);
          for (const s of pole.cellRocks(b, o, x, y)) if (Math.hypot(s.x - k.x, s.y - k.y) < r) n++;
        }
      }));
      return n;
    };
    assert.ok(wStrefie() > 0, tryb + ': bez wyłączenia skały są na wysokości gruntu');
    pas.setExtraExclusions('ladowanie', strefaBezSkal(u));
    assert.equal(wStrefie(), 0, tryb);
  }
});

test('duży układ: pas omija planety i księżyce, a pól jest tyle co przy ×10 (czas ładowania)', () => {
  const u = zbudujDuzyUklad(ZIARNO_STARTU);
  const pas = createBeltWorld({ planets: u.planets, sun: u.SUN, auToWorld: u.auInWorldUnits, ...u.pas });
  pas.setExtraExclusions('ladowanie', strefaBezSkal(u));
  for (const b of bryly(u).slice(1)) {
    const r = b.r + 500;
    for (let i = 0; i < 16; i++) {
      const k = i * Math.PI / 8, f = i % 2 ? 0.999 : 0.5;
      assert.ok(pas.field._excluded3D(b.x + Math.cos(k) * b.r * f, b.y + Math.sin(k) * b.r * f, 0, 50), b.id);
    }
    assert.ok(!pas.field._excluded3D(b.x + r * 1.2, b.y, r, 1) || b.id !== 'mars');
  }
  // pas główny leży poza układami Marsa i Jowisza bez wycinania
  const au = u.auInWorldUnits, mars = u.planets.find((p) => p.id === 'mars'), jowisz = u.planets.find((p) => p.id === 'jupiter');
  assert.ok(mars.orbitRadius + zasiegCiala('mars') < 35.5 * au);
  assert.ok(jowisz.orbitRadius - zasiegCiala('jupiter') > 41.5 * au);
  const x10 = zbudujUklad(ZIARNO_STARTU, { orbity: 10 });
  const pas10 = createBeltWorld({ planets: x10.planets, sun: x10.SUN, auToWorld: x10.auInWorldUnits });
  assert.ok(pas.occlusion.rows <= pas10.occlusion.rows * 1.01, `${pas.occlusion.rows} / ${pas10.occlusion.rows}`);
  assert.equal(pas.lightConfig, u.pas.lightConfig);
  const n = pas.field.familyPeaks().length, n10 = pas10.field.familyPeaks().length;
  assert.ok(n < n10 * 1.2, `${n} / ${n10}`);
});
