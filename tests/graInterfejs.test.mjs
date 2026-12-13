// Nowa gra 3D, krok 4 — interfejs i skaner: czyste części (`src/gra/interfejs/`, reguła `interfejs-gry`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja, STRONA_MODELU } from '../src/gra/interfejs/encje.js';
import { utworzWidok, rzutWolnej } from '../src/gra/interfejs/widok.js';
import { utworzEnvRadaru, odswiezEnv, cechyTerenu, krokCzujnikow } from '../src/gra/interfejs/radar.js';
import { utworzSkaner, impuls, krokSkanera, kandydaciSkanu, czasOdkrycia } from '../src/gra/interfejs/skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, pilnujCelu, zasiegNamiaru, encjaPodKursorem } from '../src/gra/interfejs/namierzanie.js';
import { daneKokpitu, linieKokpitu } from '../src/gra/interfejs/kokpitDane.js';
import { AKCJE_INTERFEJSU } from '../src/gra/interfejs/akcje.js';
import { utworzUklad, fizykaNaScene, scenaNaEkranPochylony } from '../src/gra/uklad.js';
import { utworzKamere, krokKamery, przelaczTryb, promienEkranu, obroc } from '../src/gra/kamera.js';
import { createRadarFeed } from '../src/ui/radar/radarFeed.js';
import { createRadarTracker, stepRadarTracker, radarTheta } from '../src/ui/radar/radarTracker.js';
import { RADAR_TUNE } from '../src/ui/radar/radarConfig.js';
import { SensorSystem } from '../src/game/sensorSystem.js';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Okręt lustra (pola niesione migawką). */
function okret(klucz, x, y, z, { gracz = false, vel = [0, 0, 0], zerw = 0, oderwane = 0, czesci = 1, dzialajacy = true } = {}) {
  return {
    d: { klucz, nazwa: klucz.toUpperCase(), promien: 300, obrys: { x0: -400, x1: 400, y0: -100, y1: 100 } },
    model: { bodies: [{ pos: { x, y, z }, vel: { x: vel[0], y: vel[1], z: vel[2] } }], ramaM: { R: I3, o: [0, 0, 0] } },
    sz: { n: 10, a: new Array(100) }, zerwLicz: zerw, stan: { n: 50, licz: { oderwane } }, zdalne: { czesci },
    dzialajacy, wrakPowod: dzialajacy ? null : 'test', X: null, czescWezla: null, _gracz: gracz
  };
}
function swiatZ(okrety, u = utworzUklad(1e6, -2e6)) {
  const sw = utworzSwiatInterfejsu();
  const dane = okrety.map((o) => daneOkretu(o, null, o._gracz));
  odswiezSwiat(sw, { u, dane, zPlaszczyzny: 0, klasy: { atlas: 'superkapitał', bellator: 'pancernik', frachtowiec: 'frachtowiec', 'iron-skull': 'pancernik' } });
  return sw;
}

test('encje: lustro → układ gry z wysokością, strony, kadłub i płyty', () => {
  const u = utworzUklad(1e6, -2e6);
  const sw = swiatZ([okret('atlas', 0, 0, 120, { gracz: true, vel: [10, 20, 5] }), okret('bellator', 1000, 2000, 400, { zerw: 25, oderwane: 10 }),
    okret('frachtowiec', -500, 0, 0, { dzialajacy: false })], u);
  const g = sw.gracz, b = sw.npcs[0], f = sw.npcs[1];
  assert.equal(g.strona, 'gracz');
  assert.equal(g.x, 1e6); assert.equal(g.y, 2e6, 'gra: y = −(Y)');
  assert.equal(g.z, 120); assert.equal(g.vy, -20, 'prędkość gry y w dół'); assert.equal(g.vz, 5);
  assert.equal(b.x, 1e6 + 1000); assert.equal(b.y, 2e6 - 2000); assert.equal(b.z, 400);
  assert.equal(b.strona, STRONA_MODELU.bellator); assert.equal(afiliacja(b), 'hostile');
  assert.equal(b.hull.val, 75); assert.equal(b.hull.max, 100); assert.equal(b.plyty, 40); assert.equal(b.plytyMax, 50);
  assert.equal(b.dlugosc, 800);
  assert.equal(f.isWreck, true); assert.equal(afiliacja(f), 'derelict');
  assert.equal(sw.npcs.length, 2);
  // ten sam obiekt encji w kolejnym odświeżeniu (radar i namiar trzymają referencje)
  const przed = sw.npcs[0];
  odswiezSwiat(sw, { u, dane: [daneOkretu(okret('atlas', 0, 0, 0, { gracz: true }), null, true), daneOkretu(okret('bellator', 0, 0, 0), null, false)], klasy: {} });
  assert.equal(sw.npcs[0], przed);
});

test('encje: skupiska węzłów odciętych części → wpisy części (wraki radaru)', () => {
  const ok = okret('bellator', 0, 0, 0, { czesci: 3 });
  ok.sz.n = 8;
  ok.X = new Float64Array([0, 0, 0, 10, 0, 0, 20, 0, 0, 5000, 0, 0, 5010, 0, 0, 5020, 0, 0, 9000, 0, 0, 0, 0, 0]);
  ok.czescWezla = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 0]);
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), ok]);
  assert.equal(sw.czesci.length, 2, 'dwa skupiska po ≥ 3 węzły (pojedynczy węzeł pominięty)');
  assert.ok(sw.czesci.every((c) => c.isWreck && c.czesc));
});

test('widok: kamera 40° — rzut = rzut kamery gry (Core3D), wysokość podnosi znacznik o z·sin·zoom', () => {
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [100, 200, 300], v: [0, 0] });
  const v = utworzWidok(kam);
  const p = {}, q = [0, 0];
  const S = fizykaNaScene(u, 400, 700, 250);
  v.project(S[0], -S[1], p, 250);
  scenaNaEkranPochylony(kam.cam, S[0], S[1], 250, 1600, 900, q);
  assert.ok(Math.abs(p.x - q[0]) < 1e-6 && Math.abs(p.y - q[1]) < 1e-6);
  const p0 = {};
  v.project(S[0], -S[1], p0, 250 - 400);
  assert.ok(Math.abs((p0.y - p.y) - 400 * Math.sin(kam.cam.tilt) * kam.cam.zoom) < 1e-6, 'cel 400 j. wyżej — znacznik wyżej o 400·sin·zoom');
  // gracz (punkt środka kadru) leży w środku ekranu na swojej wysokości
  const Sg = fizykaNaScene(u, 100, 200, 300);
  v.project(Sg[0], -Sg[1], p, 300);
  assert.ok(Math.abs(p.x - 800) < 1 && Math.abs(p.y - 450) < 1);
  // odwrotność: piksel → płaszczyzna na wysokości z → ten sam piksel
  const w = v.screenToWorld(321, 654, {}, 300);
  v.project(w.x, w.y, p, 300);
  assert.ok(Math.abs(p.x - 321) < 1e-6 && Math.abs(p.y - 654) < 1e-6);
});

test('widok: wolna kamera — rzut leży na promieniu kamery przez piksel (lustro `promienEkranu`)', () => {
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  przelaczTryb(kam, 'wolna');
  obroc(kam, 120, -60);
  for (let i = 0; i < 60; i++) krokKamery(kam, { dt: 1 / 60, u, poza: [0, 0, 200], v: [0, 0] });
  const v = utworzWidok(kam);
  for (const [px, py] of [[800, 450], [100, 800], [1500, 120]]) {
    const r = promienEkranu(kam, px, py);
    const t = 3000;
    const X = r.o[0] + r.d[0] * t, Y = r.o[1] + r.d[1] * t, Z = r.o[2] + r.d[2] * t;
    const p = {};
    v.project(X, -Y, p, Z);
    assert.ok(p.depth > 0);
    assert.ok(Math.abs(p.x - px) < 1e-3 && Math.abs(p.y - py) < 1e-3, `piksel ${px},${py} → ${p.x},${p.y}`);
  }
  // punkt za kamerą: depth ≤ 0
  const f = kam.free, b = kam.baza, p = {};
  rzutWolnej(kam, f.position.x - b.przod[0] * 100, f.position.y - b.przod[1] * 100, f.position.z - b.przod[2] * 100, p);
  assert.ok(p.depth <= 0);
});

test('radar: env z encji — kontakty z wysokością (wysokosc3D), grot względem okrętu, teren z kul', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 100, { gracz: true }), okret('bellator', 0, 3000, 600), okret('frachtowiec', 2000, 0, 100)]);
  const uklad = { SUN: { x: 0, y: 0, r: 1000 }, planets: [{ id: 'earth', x: 5, y: 6 }] };
  const cechy = cechyTerenu(uklad, [{ id: 'sun', nazwa: 'Słońce', x: 0, y: 0, R: 1000, atm: 0 }, { id: 'earth', nazwa: 'Ziemia', x: 5, y: 6, R: 10, atm: 1 }]);
  assert.equal(cechy.length, 2); assert.equal(cechy[0].type, 'sun'); assert.equal(cechy[1].entity, uklad.planets[0]);
  const env = utworzEnvRadaru({ cechy });
  const sk = utworzSkaner();
  odswiezEnv(env, { swiat: sw, skaner: sk, namiar: utworzNamiar(), zasieg: 20000 });
  const feed = createRadarFeed(RADAR_TUNE).collect(env);
  assert.equal(feed.count, 2);
  assert.equal(feed.counts.hostile, 1, 'Bellator wrogi, frachtowiec neutralny');
  assert.equal(feed.own.z, 100);
  const rb = feed.targets.slice(0, feed.count).find((r) => r.key === sw.npcs[0]);
  assert.equal(rb.z, 600);
  assert.equal(env.pingRange, 90000, 'zasięg aktywny Atlasa z tabeli czujników');
  feed.theta = radarTheta(0, 'head');
  const tr = createRadarTracker(RADAR_TUNE);
  for (let i = 0; i < 200; i++) stepRadarTracker(tr, feed, 1 / 30, RADAR_TUNE);
  assert.ok(tr.tracks.get(sw.npcs[0]).sz - feed.own.z >= RADAR_TUNE.altMarkMin, 'Bellator 500 j. wyżej — grot w górę');
});

test('skan X: impuls wykrywa kukłę w zasięgu, poza zasięgiem nie; odkrycie w chwili dotarcia fali', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('bellator', 3000, 0, 400), okret('iron-skull', 0, 95000, 0)]);
  const sk = utworzSkaner();
  const f = impuls(sk, sw.gracz, sw.npcs, 10);
  assert.equal(f.zasieg, 90000);
  assert.equal(f.kontakty.length, 1, 'Iron Skull 95 km — poza zasięgiem 90 km');
  const odl = Math.sqrt(3000 ** 2 + 400 ** 2);
  const tOdk = czasOdkrycia(odl, f.predkosc);
  const odkryte = [];
  krokSkanera(sk, 10 + tOdk - 0.01, (e) => odkryte.push(e));
  assert.equal(odkryte.length, 0, 'fala jeszcze nie dotarła');
  krokSkanera(sk, 10 + tOdk + 0.001, (e) => odkryte.push(e));
  assert.deepEqual(odkryte.map((e) => e.klucz), ['bellator']);
  assert.equal(sk.wykryte.length, 1);
  for (let t = 11; t < 20; t += 0.5) krokSkanera(sk, t);
  assert.equal(sk.fala, null, 'fala gaśnie po zasięgu');
  assert.equal(sk.numer, 1); assert.equal(sk.pingSerial, 1);
  // mgła wojny: ukryty kontakt nie jest kandydatem
  assert.equal(kandydaciSkanu(sw.gracz, sw.npcs, 90000, 60000, () => true).length, 0);
});

test('namierzanie: T — wróg najbliższy / pod kursorem, ponownie — zwolnij; Tab — po kolei; poza zasięgiem spada', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('frachtowiec', 1000, 0, 0), okret('bellator', 4000, 0, 0), okret('iron-skull', 3000, 0, 0)]);
  const n = utworzNamiar();
  namierzT(n, sw.gracz, sw.npcs, null);
  assert.equal(n.cel.klucz, 'iron-skull', 'najbliższy WRÓG, nie bliższy neutralny frachtowiec');
  namierzT(n, sw.gracz, sw.npcs, null);
  assert.equal(n.cel, null, 'T ponownie — zwolnij');
  namierzT(n, sw.gracz, sw.npcs, sw.npcs[0]);
  assert.equal(n.cel.klucz, 'frachtowiec', 'cel pod kursorem');
  const kol = [];
  for (let i = 0; i < 3; i++) { namierzNastepny(n, sw.gracz, sw.npcs); kol.push(n.cel.klucz); }
  assert.deepEqual(kol, ['iron-skull', 'bellator', 'frachtowiec']);
  n.cel.x += zasiegNamiaru(sw.gracz) * 1.3;
  pilnujCelu(n, sw.gracz);
  assert.equal(n.cel, null, 'cel daleko poza zasięgiem namiaru — namiar spada');
});

test('namierzanie: encja pod kursorem z rzutu z wysokością', () => {
  const u = utworzUklad(0, 0);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const v = utworzWidok(kam);
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('bellator', 300, 300, 400)], u);
  const p = {};
  v.project(sw.npcs[0].x, sw.npcs[0].y, p, 400);
  assert.equal(encjaPodKursorem(v, sw.npcs, p.x + 3, p.y - 2), sw.npcs[0]);
  // punkt płaszczyzny pod okrętem (z = 0) leży 400·sin·zoom niżej — tam okrętu nie ma
  assert.equal(encjaPodKursorem(v, sw.npcs, p.x, p.y + 400 * Math.sin(kam.cam.tilt) * kam.cam.zoom + 60), null);
});

test('kokpit (dane): prędkość, szkielet / płyty, wysokość i pion, broń w ręku, brak modułów napędu i walki', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 340, { gracz: true, vel: [300, 400, -50], zerw: 10, oderwane: 5, czesci: 2 })]);
  const d = daneKokpitu({ gracz: sw.gracz, bron: 'ciezka', kamera: 'wolna', skaner: { numer: 3 }, namiar: utworzNamiar(), radar: null, naped: null, walka: null });
  assert.equal(Math.hypot(d.ship.vel.x, d.ship.vel.y), 500);
  assert.deepEqual([d.ship.hull.val, d.ship.hull.max, d.ship.shield.val, d.ship.shield.max], [90, 100, 45, 50]);
  assert.equal(d.env.scanSerial, 3);
  assert.equal(d.env.weaponHud.special.wReku, true); assert.equal(d.env.weaponHud.main.wReku, false);
  assert.equal(d.linia.wys, '+340'); assert.equal(d.linia.pion, 'PION −50 J/S'); assert.equal(d.linia.kamera, 'KAMERA WOLNA');
  assert.equal(d.linia.czesci, 'CZĘŚCI 2');
  assert.ok(d.sys.driveRpm > 0 && d.sys.driveRpm < 1);
  // moduły kroków 2 / 3 (kształt opcjonalny): warp i grupy broni
  daneKokpitu({ gracz: sw.gracz, bron: 'lekka', naped: { warp: 'charging', tryb: 'przelot' }, walka: { grupy: [{ slot: 'main', nazwa: 'TEST', gotowosc: 0.5, wReku: true }] } }, d);
  assert.equal(d.sys.warpState, 'charging'); assert.equal(d.env.weaponHud.main.weapon.name, 'TEST'); assert.equal(d.env.weaponHud.main.charge, 0.5);
  assert.equal(linieKokpitu({ gracz: null }, {}).kurs, 'KURS ---');
});

test('czujniki: SensorSystem bez mgły — świadomość kontaktów w kole czujników', () => {
  SensorSystem.setFogEnabled(false);
  SensorSystem.init();
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('bellator', 5000, 0, 0), okret('iron-skull', 200000, 0, 0)]);
  krokCzujnikow(SensorSystem, sw, 1 / 60);
  assert.ok(sw.npcs[0]._sensorAwareness >= SensorSystem.AWARENESS.DETECTED);
  assert.equal(sw.npcs[1]._sensorAwareness, SensorSystem.AWARENESS.HIDDEN);
  assert.equal(SensorSystem.hides(sw.npcs[1]), false, 'mgła wyłączona — nic nie jest ukryte');
});

test('akcje interfejsu: X skan, T cel, Tab następny', () => {
  const k = Object.fromEntries(AKCJE_INTERFEJSU.map((a) => [a.id, a.klawisze]));
  assert.deepEqual(k['interfejs.skan'], ['KeyX']);
  assert.deepEqual(k['interfejs.namierz'], ['KeyT']);
  assert.deepEqual(k['interfejs.nastepny'], ['Tab']);
});

test('czujka: punkt na wysokości i jego punkt płaszczyzny — ten sam piksel w kamerze 40°; obraz czujników na encjach', async () => {
  const { naPlaszczyzne, adapteryObrazuCzujnikow, wejscieCzujki, cialaCzujki } = await import('../src/gra/interfejs/czujka.js');
  const { createSensorPicture, updateSensorPicture } = await import('../src/game/sensorPicture.js');
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [0, 0, 300], v: [0, 0] });
  const v = utworzWidok(kam);
  const a = {}, b = {}, q = {};
  v.project(1e6 + 500, 2e6 - 800, a, 420);
  naPlaszczyzne(1e6 + 500, 2e6 - 800, 420, kam.cam.tilt, q);
  v.project(q.x, q.y, b, 0);
  assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6);
  // obraz czujników: wrogi Bellator w zasięgu — grupa granicy
  const sw = swiatZ([okret('atlas', 0, 0, 300, { gracz: true }), okret('bellator', 0, 6000, 0)], u);
  const P = createSensorPicture(adapteryObrazuCzujnikow());
  updateSensorPicture(P, 0.25, { player: sw.gracz, npcs: sw.npcs, stations: null, extraSources: () => [] }, true);
  assert.ok(P.ready);
  assert.ok(P.borders.n >= 1, 'wróg w zasięgu — granica wykrycia');
  // wejście widoku: w wolnej kamerze czujka gaśnie, w 40° PPM ją włącza, okręt przesunięty na płaszczyznę
  const inp = {};
  wejscieCzujki(inp, { gracz: sw.gracz, widok: v, mysz: { x: 800, y: 100 }, ppm: true, tryb: 'gra', tilt: kam.cam.tilt, czas: 1, obraz: P, ciala: cialaCzujki([]) });
  assert.equal(inp.on, true);
  assert.ok(Math.abs(inp.py - (sw.gracz.y - 300 * Math.tan(kam.cam.tilt))) < 1e-6);
  assert.ok(Math.abs(inp.aim - (-Math.PI / 2)) < 0.05, 'kursor nad okrętem — struna na północ (gra: −y)');
  wejscieCzujki(inp, { gracz: sw.gracz, widok: v, mysz: { x: 800, y: 100 }, ppm: true, tryb: 'wolna', tilt: kam.cam.tilt, czas: 1, obraz: P });
  assert.equal(inp.on, false); assert.equal(inp.show, false);
});
