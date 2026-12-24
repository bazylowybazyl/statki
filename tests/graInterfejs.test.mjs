// Nowa gra 3D, krok 4 — interfejs i skaner: czyste części (`src/gra/interfejs/`, reguła `interfejs-gry`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja, STRONA_MODELU, ustawMaszyny } from '../src/gra/interfejs/encje.js';
import { utworzWidok, punktCelowaniaSceny } from '../src/gra/interfejs/widok.js';
import { utworzEnvRadaru, odswiezEnv, krokCzujnikow } from '../src/gra/interfejs/radar.js';
import { utworzSkaner, impuls, krokSkanera, kandydaciSkanu, czasOdkrycia } from '../src/gra/interfejs/skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, pilnujCelu, zasiegNamiaru, encjaPodKursorem } from '../src/gra/interfejs/namierzanie.js';
import { daneKokpitu, linieKokpitu, opisCelu, stanNapedu, stanWalki } from '../src/gra/interfejs/kokpitDane.js';
import { AKCJE_INTERFEJSU } from '../src/gra/interfejs/akcje.js';
import { utworzUklad, fizykaNaScene } from '../src/gra/uklad.js';
import { utworzKamere, krokKamery, przelaczTryb, promienEkranu, rzutNaEkran, obroc } from '../src/gra/kamera.js';
import { createRadarFeed } from '../src/ui/radar/radarFeed.js';
import { createRadarTracker, stepRadarTracker, radarTheta } from '../src/ui/radar/radarTracker.js';
import { RADAR_TUNE } from '../src/ui/radar/radarConfig.js';
import { SensorSystem } from '../src/game/sensorSystem.js';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Okręt lustra (pola niesione migawką). */
function okret(klucz, x, y, z, { gracz = false, vel = [0, 0, 0], zerw = 0, oderwane = 0, czesci = 1, dzialajacy = true, tarcza = null } = {}) {
  return {
    tarcza,
    d: { klucz, nazwa: klucz.toUpperCase(), promien: 300, obrys: { x0: -400, x1: 400, y0: -100, y1: 100 } },
    model: { bodies: [{ pos: { x, y, z }, vel: { x: vel[0], y: vel[1], z: vel[2] } }], ramaM: { R: I3, o: [0, 0, 0] } },
    sz: { n: 10, a: new Array(100) }, zerwLicz: zerw, stan: { n: 50, licz: { oderwane } }, zdalne: { czesci },
    dzialajacy, wrakPowod: dzialajacy ? null : 'test', X: null, czescWezla: null, _gracz: gracz
  };
}
function swiatZ(okrety, u = utworzUklad(1e6, -2e6)) {
  const sw = utworzSwiatInterfejsu();
  const dane = okrety.map((o) => daneOkretu(o, null, o._gracz));
  sw._dane = okrety;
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
  assert.equal(b.belki, 75); assert.equal(b.belkiMax, 100); assert.equal(b.plyty, 40); assert.equal(b.plytyMax, 50);
  assert.equal(b.hull.val, 80); assert.equal(b.hull.max, 100);
  assert.equal(b.dlugosc, 800);
  assert.equal(f.isWreck, true); assert.equal(afiliacja(f), 'derelict');
  assert.equal(sw.npcs.length, 2);
  // ten sam obiekt encji w kolejnym odświeżeniu tego samego okrętu (radar i namiar trzymają referencje)
  const przed = sw.npcs[0];
  odswiezSwiat(sw, { u, dane: sw._dane.map((o) => daneOkretu(o, null, o._gracz)), klasy: {} });
  assert.equal(sw.npcs[0], przed);
  assert.equal(przed.dead, false);
});

test('encje: tożsamość po okręcie — usunięcie ostatniego i ze środka, dodanie, reset; namiar spada z okrętem', () => {
  const u = utworzUklad(0, 0);
  const A = okret('atlas', 0, 0, 0, { gracz: true }), B = okret('bellator', 0, 3000, 0), F = okret('frachtowiec', 2000, 0, 0), I = okret('iron-skull', 0, -3000, 0);
  A.id = 1; B.id = 2; F.id = 3; I.id = 4;
  const sw = utworzSwiatInterfejsu();
  const odsw = (L, czesci = true) => odswiezSwiat(sw, { u, dane: L.map((o) => daneOkretu(o, null, o._gracz)), zPlaszczyzny: 0, klasy: {}, czesci });
  odsw([A, B, F, I]);
  const [eB, eF, eI] = sw.npcs;
  assert.deepEqual([eB.klucz, eF.klucz, eI.klucz], ['bellator', 'frachtowiec', 'iron-skull']);
  assert.equal(eB.id, 'okret-2');
  const n = utworzNamiar();
  // usunięcie OSTATNIEGO (namiar na nim) — encja martwa, namiar spada, reszta bez zmian
  assert.ok(namierzT(n, sw.gracz, sw.npcs, eI));
  odsw([A, B, F], false);
  assert.equal(eI.dead, true);
  assert.deepEqual(sw.npcs, [eB, eF]);
  pilnujCelu(n, sw.gracz);
  assert.equal(n.cel, null, 'cel usunięty — namiar spada');
  // usunięcie ZE ŚRODKA (namiar na Iron Skullu… już martwy; teraz na frachtowcu za środkiem) — nie przeskakuje na inny
  odsw([A, B, F, I]);
  const eI2 = sw.npcs[2];
  assert.notEqual(eI2, eI, 'okręt raz usunięty nie wraca w starej encji');
  assert.ok(namierzT(n, sw.gracz, sw.npcs, eI2));
  odsw([A, F, I]);
  assert.equal(eB.dead, true);
  assert.deepEqual(sw.npcs, [eF, eI2]);
  pilnujCelu(n, sw.gracz);
  assert.equal(n.cel, eI2, 'usunięcie ze środka listy nie przenosi namiaru');
  assert.equal(eI2.x, 0); assert.equal(eI2.y, 3000, 'encja celu ma pozę swojego okrętu');
  // dodanie nowego okrętu — nowa encja, stare bez zmian
  const N = okret('bellator', 5000, 0, 0); N.id = 5;
  odsw([A, F, I, N]);
  assert.equal(sw.npcs.length, 3);
  assert.ok(![eB, eF, eI, eI2].includes(sw.npcs[2]));
  assert.equal(sw.npcs[2].id, 'okret-5');
  assert.equal(n.cel, eI2);
  // reset: nowe obiekty okrętów (te same id) — wszystkie stare encje martwe, namiar spada, gracz to nowa encja
  const gPrzed = sw.gracz;
  const A2 = okret('atlas', 0, 0, 0, { gracz: true }), B2 = okret('bellator', 0, 3000, 0);
  A2.id = 1; B2.id = 2;
  odsw([A2, B2]);
  assert.equal(gPrzed.dead, true); assert.notEqual(sw.gracz, gPrzed);
  assert.ok([eF, eI2].every((e) => e.dead));
  pilnujCelu(n, sw.gracz);
  assert.equal(n.cel, null);
  // gracz znika z odczytu — sw.gracz wraca do null
  odsw([B2]);
  assert.equal(sw.gracz, null);
});

test('encje: skupiska węzłów odciętych części → wpisy części (wraki radaru)', () => {
  const ok = okret('bellator', 0, 0, 0, { czesci: 3 });
  ok.sz.n = 8;
  ok.X = new Float64Array([0, 0, 0, 10, 0, 0, 20, 0, 0, 5000, 0, 0, 5010, 0, 0, 5020, 0, 0, 9000, 0, 0, 0, 0, 0]);
  ok.czescWezla = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 0]);
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), ok]);
  assert.equal(sw.czesci.length, 2, 'dwa skupiska po ≥ 3 węzły (pojedynczy węzeł pominięty)');
  assert.ok(sw.czesci.every((c) => c.isWreck && c.czesc));
  // stałe przypisanie: mniejsze skupisko urosło ponad większe — wpisy zostają przy swoich miejscach, klucze różne i stałe
  const [c1, c2] = sw.czesci;
  assert.notEqual(c1.klucz, c2.klucz);
  const k1 = c1.klucz, k2 = c2.klucz, x1 = c1.x, x2 = c2.x;
  ok.sz.n = 10;
  ok.X = new Float64Array([0, 0, 0, 10, 0, 0, 20, 0, 0, 5000, 0, 0, 5010, 0, 0, 5020, 0, 0, 5030, 0, 0, 5040, 0, 0, 5050, 0, 0, 0, 0, 0]);
  ok.czescWezla = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1, 1, 0]);
  odswiezSwiat(sw, { u: utworzUklad(1e6, -2e6), dane: sw._dane.map((o) => daneOkretu(o, null, o._gracz)), zPlaszczyzny: 0, klasy: {} });
  assert.equal(sw.czesci.length, 2);
  const e1 = sw.czesci.find((c) => c.klucz === k1), e2 = sw.czesci.find((c) => c.klucz === k2);
  assert.equal(e1, c1); assert.equal(e2, c2);
  assert.ok(Math.abs(e1.x - x1) < 50 && Math.abs(e2.x - x2) < 50, 'ślad części nie przeskakuje na drugie skupisko');
});

test('widok: stan zablokowany — rzut = `rzutNaEkran` kamery gry, cel wyżej — znacznik wyżej, odwrotność przez promień', () => {
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [100, 200, 300], v: [0, 0] });
  assert.equal(kam.cam.stan, 'zablokowana');
  const v = utworzWidok(kam);
  const p = {};
  const S = fizykaNaScene(u, 400, 700, 250);
  v.project(S[0], -S[1], p, 250);
  const q = rzutNaEkran(kam.cam, S[0], S[1], 250);
  assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9 && p.depth === q.glebia && p.depth > 0);
  const p0 = {};
  v.project(S[0], -S[1], p0, 250 - 400);
  assert.ok(p0.y - p.y > 0.7 * 400 * Math.sin(40 * Math.PI / 180) * kam.cam.zoom, 'cel 400 j. wyżej — znacznik wyżej na ekranie (~400·sin 40°·zoom)');
  // gracz (cel kamery bez wyprzedzenia) w środku kadru na swojej wysokości
  const Sg = fizykaNaScene(u, 100, 200, 300);
  v.project(Sg[0], -Sg[1], p, 300);
  assert.ok(Math.abs(p.x - 800) < 1e-6 && Math.abs(p.y - 450) < 1e-6);
  // odwrotność: piksel → płaszczyzna na wysokości z → ten sam piksel
  const w = v.screenToWorld(321, 654, {}, 300);
  v.project(w.x, w.y, p, 300);
  assert.ok(Math.abs(p.x - 321) < 1e-6 && Math.abs(p.y - 654) < 1e-6);
  assert.equal(v.circle(0, 0, 100), null, 'koło płaszczyzny — łamaną z rzutów, nie elipsą ortho');
});

test('widok: stan wolny — rzut leży na promieniu kamery przez piksel; za kamerą depth ≤ 0, odbicie wskazuje stronę', () => {
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [0, 0, 200], v: [0, 0] });
  przelaczTryb(kam, 'wolna');
  obroc(kam, 120, -60);
  for (let i = 0; i < 60; i++) krokKamery(kam, { dt: 1 / 60, u, poza: [0, 0, 200], v: [0, 0] });
  assert.equal(kam.cam.stan, 'wolna');
  const v = utworzWidok(kam);
  for (const [px, py] of [[800, 450], [100, 800], [1500, 120]]) {
    const r = promienEkranu(kam.cam, px, py);
    const t = 3000;
    const X = r.o[0] + r.d[0] * t, Y = r.o[1] + r.d[1] * t, Z = r.o[2] + r.d[2] * t;
    const p = {};
    v.project(X, -Y, p, Z);
    assert.ok(p.depth > 0);
    assert.ok(Math.abs(p.x - px) < 1e-3 && Math.abs(p.y - py) < 1e-3, `piksel ${px},${py} → ${p.x},${p.y}`);
  }
  // punkt za kamerą, po jej PRAWEJ: depth ≤ 0, surowy rzut odbity (lewa połowa) — znaczniki krawędzi odbijają go
  // z powrotem (W − x) i wskazują prawą stronę
  const c = kam.cam, p = {};
  const X = c.position.x - c.przod[0] * 500 + c.prawo[0] * 300, Y = c.position.y - c.przod[1] * 500 + c.prawo[1] * 300, Z = c.position.z - c.przod[2] * 500 + c.prawo[2] * 300;
  v.project(X, -Y, p, Z);
  assert.ok(p.depth <= 0);
  assert.ok(1600 - p.x > 800, 'po odbiciu — prawa strona kadru');
  // punkt w płaszczyźnie oka: środek kadru, depth 0, bez NaN
  v.project(c.position.x + c.prawo[0] * 10, -(c.position.y + c.prawo[1] * 10), p, c.position.z + c.prawo[2] * 10);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.depth <= 0);
});

test('widok: punkt celowania kroku 3 — scena albo fizyka + początek; bez haka null', () => {
  const u = utworzUklad(1e6, -2e6), o = [0, 0, 0];
  assert.equal(punktCelowaniaSceny(null, u, o), null);
  assert.equal(punktCelowaniaSceny({}, u, o), null);
  assert.deepEqual(punktCelowaniaSceny({ punktCelowania: () => ({ scena: [1, 2, 3] }) }, u, o), [1, 2, 3]);
  assert.deepEqual(punktCelowaniaSceny({ punktCelowania: () => ({ fizyka: [10, 20, 30] }) }, u, o), [1e6 + 10, -2e6 + 20, 30]);
  assert.deepEqual(punktCelowaniaSceny({ punktCelowania: { scena: [4, 5, 6] } }, u, o), [4, 5, 6]);
  assert.equal(punktCelowaniaSceny({ punktCelowania: () => { throw new Error('x'); } }, u, o), null);
  assert.equal(punktCelowaniaSceny({ punktCelowania: () => ({ scena: [NaN, 0, 0] }) }, u, o), null);
});

test('radar: env z encji — kontakty z wysokością (wysokosc3D) względem okrętu', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 100, { gracz: true }), okret('bellator', 0, 3000, 600), okret('frachtowiec', 2000, 0, 100)]);
  const env = utworzEnvRadaru();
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
  assert.equal(tr.tracks.get(sw.npcs[0]).sz - feed.own.z, 500, 'Bellator 500 j. wyżej — ślad niesie wysokość');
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

test('maszyny (myśliwce) poza namiarem: T i Tab biorą okręty, radar widzi oba (osobna lista `sw.maszyny`)', () => {
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('bellator', 4000, 0, 0)]);
  const mysliwiec = (x, y, z, strona) => ({ id: 'mys-' + x, klucz: 'mys-' + x, fighter: true, isCapitalShip: false, type: 'fighter', strona, friendly: false,
    x, y, z, dead: false, dlugosc: 14, szerokosc: 14 });
  // ścieżka modułu interfejsu: maszyny z `ctx.encjeDodatkowe` → `ustawMaszyny` (osobna lista), okręty — `sw.npcs`
  ustawMaszyny(sw, [mysliwiec(300, 0, 0, 'wrog'), mysliwiec(500, 40, 0, 'wrog')]);
  odswiezSwiat(sw, { u: utworzUklad(1e6, -2e6), dane: sw._dane.map((o) => daneOkretu(o, null, o._gracz)), zPlaszczyzny: 0, klasy: { atlas: 'superkapitał', bellator: 'pancernik' } });
  assert.ok(sw.npcs.every((e) => !e.fighter), 'lista okrętów po odświeżeniu bez maszyn');
  const n0 = utworzNamiar();
  namierzT(n0, sw.gracz, sw.npcs, null);
  assert.equal(n0.cel.klucz, 'bellator', 'T modułu (lista okrętów) — okręt');
  namierzNastepny(n0, sw.gracz, sw.npcs);
  assert.equal(n0.cel.klucz, 'bellator', 'Tab modułu — okręt');
  // strażnik: maszyny podane przez pomyłkę razem z okrętami
  const razem = [...sw.maszyny, ...sw.npcs];
  const n = utworzNamiar();
  namierzT(n, sw.gracz, razem, null);
  assert.equal(n.cel.klucz, 'bellator', 'T w kotle bierze okręt, nie maszynę');
  namierzT(n, sw.gracz, razem, sw.maszyny[0]);
  assert.equal(n.cel, null, 'maszyna pod kursorem — jak T bez kursora (najbliższy okręt, ten sam cel — zwolnienie)');
  namierzNastepny(n, sw.gracz, razem);
  assert.equal(n.cel.klucz, 'bellator');
  namierzNastepny(n, sw.gracz, razem);
  assert.equal(n.cel.klucz, 'bellator', 'Tab nie przechodzi na maszyny');
  const env = utworzEnvRadaru();
  odswiezEnv(env, { swiat: sw, skaner: utworzSkaner(), namiar: n, zasieg: 20000 });
  assert.equal(env.npcs.length, 3, 'radar: okręt + 2 maszyny');
  assert.equal(sw.npcs.length, 1, 'lista okrętów bez maszyn');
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
  // punkt płaszczyzny pod okrętem (z = 0) leży niżej na ekranie — tam okrętu nie ma
  const p0 = {};
  v.project(sw.npcs[0].x, sw.npcs[0].y, p0, 0);
  assert.ok(p0.y - p.y > 0.7 * 400 * Math.sin(40 * Math.PI / 180) * kam.cam.zoom);
  assert.equal(encjaPodKursorem(v, sw.npcs, p0.x, p0.y + 60), null, 'pod punktem płaszczyzny (poza obrysem kadłuba w kadrze) — nic');
});

test('kadłub z symulacji na obu paskach, rozpad bez fałszywej informacji o zniszczeniu reaktora', () => {
  const atlas = okret('atlas', 0, 0, 0, { gracz: true });
  const cel = okret('bellator', 1000, 0, 0, { zerw: 10, oderwane: 20 });
  atlas.wnStan = { kadlub: 0.57, rdzen: 1 };
  cel.wnStan = { kadlub: 0.3, rdzen: 0.8 };
  const sw = swiatZ([atlas, cel]);
  const d = daneKokpitu(sw);
  assert.equal(Math.round(d.ship.hull.val), 57); assert.equal(d.ship.hull.max, 100);
  const karta = opisCelu(sw.npcs[0], sw.gracz, null);
  assert.equal(karta.hp, 30); assert.equal(karta.hpMax, 100);
  assert.match(karta.unitClass, /RDZEŃ 80%/);
  cel.wnStan.kadlub = 0.002;
  assert.equal(opisCelu(swiatZ([atlas, cel]).npcs[0]).hp, 1, 'żywy okręt nie pokazuje 0%');
  cel.zniszczony = true; cel.dzialajacy = false;
  const wrak = opisCelu(swiatZ([atlas, cel]).npcs[0]);
  assert.equal(wrak.hp, 0); assert.equal(wrak.unitClass, 'WRAK · ROZPAD KADŁUBA');
  cel.wnStan.rdzenZniszczony = true;
  assert.equal(opisCelu(swiatZ([atlas, cel]).npcs[0]).unitClass, 'WRAK · WYBUCH REAKTORA');
});

test('kokpit (dane): bez wnętrzności kadłub z płyt, tarcza z rdzenia, wysokość i pion, broń w ręku', () => {
  const tarcza = { val: 9000, max: 18000, stan: 2, wl: true, blokuje: () => true };
  const sw = swiatZ([okret('atlas', 0, 0, 340, { gracz: true, vel: [300, 400, -50], zerw: 10, oderwane: 5, czesci: 2, tarcza })]);
  const d = daneKokpitu({ gracz: sw.gracz, bron: 'ciezka', kamera: 'wolna', skaner: { numer: 3 }, namiar: utworzNamiar(), radar: null,
    naped: stanNapedu(null, null), walka: stanWalki(null) });
  assert.equal(Math.hypot(d.ship.vel.x, d.ship.vel.y), 500);
  assert.deepEqual([d.ship.hull.val, d.ship.hull.max, d.ship.shield.val, d.ship.shield.max], [90, 100, 9000, 18000], 'kadłub = procent płyt, tarcza = HP pola');
  assert.equal(sw.gracz.tarczaBlokuje, true);
  // okręt bez tarczy (frachtowiec, wrak): pasek tarczy pusty
  const sw2 = swiatZ([okret('frachtowiec', 0, 0, 0, { gracz: true })]);
  const d2 = daneKokpitu({ gracz: sw2.gracz, naped: stanNapedu(null, null), walka: stanWalki(null) });
  assert.deepEqual([d2.ship.shield.val, d2.ship.shield.max], [0, 1]);
  // pole nie istnieje (przełącznik „Tarcze” wył. albo wrak — `wl` false) albo wyłączone / gaszone — pasek 0, choć HP się ładuje
  for (const t of [{ ...tarcza, wl: false }, { ...tarcza, stan: 0 }, { ...tarcza, stan: 4 }]) {
    const sw3 = swiatZ([okret('atlas', 0, 0, 0, { gracz: true, tarcza: t })]);
    const d3 = daneKokpitu({ gracz: sw3.gracz, naped: stanNapedu(null, null), walka: stanWalki(null) });
    assert.deepEqual([d3.ship.shield.val, d3.ship.shield.max], [0, 18000], `stan ${t.stan}, wl ${t.wl}`);
    assert.equal(sw3.gracz.tarczaBlokuje, false);
  }
  assert.equal(d.env.scanSerial, 3);
  assert.equal(d.env.weaponHud.special.wReku, true); assert.equal(d.env.weaponHud.main.wReku, false);
  assert.equal(d.linia.wys, '+340'); assert.equal(d.linia.pion, 'PION −50 J/S'); assert.equal(d.linia.kamera, 'KAMERA WOLNA');
  assert.equal(d.linia.czesci, 'CZĘŚCI 2');
  assert.equal(d.sys.driveModeMaxSpeed, 700); assert.equal(d.sys.warpState, 'idle'); assert.equal(d.linia.naped, '');
  assert.ok(d.sys.driveRpm > 0 && d.sys.driveRpm < 1);
  // bez zmian — te same napisy (bez nowych łańcuchów w rytmie kokpitu)
  const kurs = d.linia.kurs;
  daneKokpitu({ gracz: sw.gracz, bron: 'ciezka', kamera: 'wolna', naped: stanNapedu(null, null), walka: stanWalki(null) }, d);
  assert.equal(d.linia.kurs, kurs);
  assert.equal(linieKokpitu({ gracz: null }, {}).kurs, 'KURS ---');
});

test('kokpit (adaptery): prawdziwy kształt migawki napędu kroku 2 i grup broni kroku 3', () => {
  const u = utworzUklad(1e6, -2e6);
  // migawka automatu napędu (`automat.js` → migawka()): warp jako obiekt, bez vMax
  const N = stanNapedu(null, u);
  const mig = (o) => ({ tryb: 'bojowy', czas: 1, warp: { state: 'idle', speed: 0, cruise: 90000 }, hiper: { state: 'idle', speed: 0, vmax: 20000, vcap: 20000 },
    cel: null, podroz: null, komunikat: '', ...o });
  stanNapedu(mig(), u, N);
  assert.deepEqual([N.tryb, N.napis, N.warpState, N.vMax, N.zimna, N.cel], ['bojowy', '', 'idle', 700, false, null]);
  stanNapedu(mig({ warp: { state: 'charging', speed: 0, cruise: 90000 } }), u, N);
  assert.equal(N.warpState, 'charging'); assert.equal(N.zimna, true, 'ładowanie skoku — broń zablokowana, celownik zimny');
  stanNapedu(mig({ tryb: 'warp', warp: { state: 'active', speed: 60000, cruise: 90000 } }), u, N);
  assert.deepEqual([N.napis, N.warpState, N.vMax, N.zimna], ['WARP', 'active', 90000, true]);
  stanNapedu(mig({ tryb: 'hiper', hiper: { state: 'cruise', speed: 15000, vmax: 20000, vcap: 18000 } }), u, N);
  assert.deepEqual([N.napis, N.warpState, N.vMax, N.zimna], ['HIPERCRUISE', 'idle', 20000, true]);
  // cel podróży (układ fizyki) → punkt radaru w układzie gry
  stanNapedu(mig({ podroz: { cel: { x: 100, y: 200, z: 0, nazwa: 'Mars', id: 'mars' }, etap: 'obrot' } }), u, N);
  assert.deepEqual([N.cel.x, N.cel.y, N.cel.label], [1e6 + 100, 2e6 - 200, 'Mars']);
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true })]);
  const d = daneKokpitu({ gracz: sw.gracz, naped: N, walka: stanWalki(null) });
  assert.equal(d.sys.driveModeMaxSpeed, 700); assert.equal(typeof d.sys.warpState, 'string');
  // walka: `grupy()` kroku 3 (grupa 1 działa, 2 bateria główna, 3 rakiety, 4 obrona punktowa — bez slotu)
  const W = stanWalki({ grupy: () => [
    { grupa: 1, nazwa: 'działa', bron: 'tempest', wieze: 4, zywe: 4, gotowe: 2, przeladowanieS: 0.4, wRece: false },
    { grupa: 2, nazwa: 'bateria główna', bron: 'yamato', wieze: 3, zywe: 2, gotowe: 2, przeladowanieS: 0, wRece: true },
    { grupa: 3, nazwa: 'rakiety', bron: 'rakieta', wieze: 2, zywe: 0, gotowe: 0, przeladowanieS: 0, wRece: false },
    { grupa: 4, nazwa: 'obrona punktowa', bron: 'pd', wieze: 6, zywe: 6, gotowe: 6, przeladowanieS: 0, wRece: false }] });
  assert.equal(W.jest, true); assert.equal(W.wReku, 'BATERIA GŁÓWNA');
  assert.deepEqual([W.main.nazwa, W.main.gotowosc, W.main.przeladowanie], ['DZIAŁA', 0.5, 0.4]);
  assert.deepEqual([W.special.wReku, W.special.gotowosc], [true, 1]);
  assert.equal(W.missile.gotowosc, 0, 'wszystkie wyrzutnie zniszczone — slot pusty');
  daneKokpitu({ gracz: sw.gracz, bron: 'lekka', naped: N, walka: W }, d);
  assert.equal(d.env.weaponHud.main.weapon.name, 'DZIAŁA'); assert.equal(d.env.weaponHud.main.charge, 0.5);
  assert.equal(d.env.weaponHud.special.wReku, true); assert.equal(d.env.weaponHud.main.wReku, false, 'w ręku według modułu walki, nie broni testowej');
  assert.equal(stanWalki({ grupy: () => { throw new Error('x'); } }).jest, false);
  // zasięg grupy w ręku tylko z haka (pole `zasieg`); bez pola — NaN (interfejs nie liczy go z tabeli)
  assert.ok(Number.isNaN(W.zasieg), 'hak bez zasięgu — NaN');
  const Wz = stanWalki({ grupy: () => [{ grupa: 1, nazwa: 'działa', wieze: 2, zywe: 2, gotowe: 2, wRece: false, zasieg: 3000 },
    { grupa: 2, nazwa: 'bateria główna', wieze: 3, zywe: 3, gotowe: 3, wRece: true, zasieg: 14000 }] });
  assert.equal(Wz.zasieg, 14000, 'zasięg grupy W RĘKU');
  // obrona punktowa (hak `obrona()`): linia kokpitu „PD żywe/wszystkie”, wyłączona — „WYŁ.” na czerwono; bez haka — pusto
  const grupyPd = () => [{ grupa: 1, nazwa: 'działa', wieze: 2, zywe: 2, gotowe: 2, wRece: false }];
  const Wp = stanWalki({ grupy: grupyPd, obrona: () => ({ wieze: 19, zywe: 17, aktywna: true }) });
  const lp = linieKokpitu({ gracz: null, walka: Wp }, {});
  assert.equal(lp.pd, 'PD 17/19'); assert.equal(lp.pdWyl, false);
  stanWalki({ grupy: grupyPd, obrona: () => ({ wieze: 19, zywe: 17, aktywna: false }) }, Wp);
  linieKokpitu({ gracz: null, walka: Wp }, lp);
  assert.equal(lp.pd, 'PD 17/19 WYŁ.'); assert.equal(lp.pdWyl, true);
  assert.equal(linieKokpitu({ gracz: null, walka: stanWalki({ grupy: grupyPd }) }, {}).pd, '', 'bez obrony punktowej — bez napisu');
});

test('nakładka: układ napisów — kursor na celu = jeden wspólny wiersz, obok celu dwa bez nakładania; poza zasięgiem z haka', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const teksty = [];
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (t) => teksty.push(String(t)) : k === 'measureText' ? (t) => ({ width: String(t).length * 6 }) : () => {}),
    set: (o, k, v) => { o[k] = v; return true; }
  });
  const N = utworzNakladke({ width: 0, height: 0, getContext: () => ctx });
  N.rozmiar(1600, 900, 1);
  // widok prosty: gra (x, y) → px (x, y), scena (X, Y) → px (X, −Y); skala 0,2 px / j. — pierścień celu r = 36 px
  const widok = {
    project(x, y, out) { out.x = x; out.y = y; out.depth = 1; return out; },
    projectScene(X, Y, Z, out) { out.x = X; out.y = -Y; out.depth = 1; return out; },
    skalaPrzy: () => 0.2, screenAngle: () => 0, poseOf: () => null, zDomyslne: 0
  };
  const gracz = { x: 200, y: 450, z: 0, vx: 0, vy: 0, angle: 0, dlugosc: 400, strona: 'gracz' };
  const cel = { x: 800, y: 400, z: 0, vx: 0, vy: 0, angle: 0, dlugosc: 300, nazwa: 'Bellator', strona: 'wrog', klucz: 'bellator' };
  const s = (px, py, walka, o = {}) => ({ ...o, widok, swiat: { gracz, npcs: [cel] }, namiar: { cel }, czas: 1, mysz: { x: px, y: py, nad: true },
    bron: 'ciezka', walka, kokpit: o.kokpit || 0, tracks: null, pokazCelownik: true, punkt: [px, -py, 0], bronZimna: false, zFali: NaN, strefy: null, ciala: null });
  const nakladania = () => {
    const n = N.napisy(), out = [];
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
      const a = n[i], b = n[j];
      if (/^[◎▭]/.test(a.txt) && /^[◎▭]/.test(b.txt)) continue;   // pola celownika / kokpitu między sobą
      if (b.txt.startsWith('⟋')) continue;   // pas podpisu skanu — ułożony dokładnie wobec wcześniejszych
      if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1) out.push(`${a.txt} × ${b.txt}`);
    }
    return out;
  };
  const walka = { wReku: 'BATERIA GŁÓWNA', zasieg: NaN };
  // kursor na celu: jeden wiersz „broń · CEL …” pod pierścieniem, bez osobnego podpisu celu i podpisu broni
  teksty.length = 0; N.rysuj(s(800, 400, walka));
  assert.equal(N.stat.wspolnyWiersz, true);
  assert.ok(teksty.some((t) => t.startsWith('BATERIA GŁÓWNA · CEL BELLATOR · ')), teksty.join(' | '));
  assert.ok(!teksty.some((t) => t.startsWith('CEL · ')) && !teksty.includes('BATERIA GŁÓWNA'), teksty.join(' | '));
  assert.deepEqual(nakladania(), []);
  // kursor tuż obok celu (poza pierścieniem): podpis broni nad celownikiem, podpis celu pod pierścieniem — bez nakładania
  teksty.length = 0; N.rysuj(s(840, 430, walka));
  assert.equal(N.stat.wspolnyWiersz, false);
  assert.ok(teksty.includes('BATERIA GŁÓWNA') && teksty.some((t) => t.startsWith('CEL · BELLATOR · ')), teksty.join(' | '));
  assert.deepEqual(nakladania(), []);
  const n = N.napisy(), tag = n.find((q) => q.txt === 'BATERIA GŁÓWNA'), celownik = n.find((q) => q.txt === '◎ celownik');
  assert.ok(tag.y1 <= celownik.y0 + 0.5, 'podpis broni NAD celownikiem');
  // cel przy krawędzi kadru: napis w kadrze
  cel.x = 1530; teksty.length = 0; N.rysuj(s(1530, 400, walka));
  const kraw = N.napisy().find((q) => q.txt.startsWith('BATERIA GŁÓWNA · CEL'));
  assert.ok(kraw && kraw.x1 <= 1600 - 3, JSON.stringify(kraw));
  cel.x = 800;
  // zasięg z haka: cel 602 j. od okrętu, promień 150 — kadłub 452 j.: przy zasięgu 400 dopisek, przy 500 i 2000 nie
  teksty.length = 0; N.rysuj(s(800, 400, { wReku: 'BATERIA GŁÓWNA', zasieg: 500 }));
  assert.equal(N.stat.pozaZasiegiem, false, 'pocisk doleci do kadłuba (odległość − promień celu)');
  teksty.length = 0; N.rysuj(s(800, 400, { wReku: 'BATERIA GŁÓWNA', zasieg: 400 }));
  assert.equal(N.stat.pozaZasiegiem, true); assert.ok(teksty.some((t) => t.endsWith(' · POZA ZASIĘGIEM')), teksty.join(' | '));
  teksty.length = 0; N.rysuj(s(800, 400, { wReku: 'BATERIA GŁÓWNA', zasieg: 2000 }));
  assert.equal(N.stat.pozaZasiegiem, false); assert.ok(!teksty.some((t) => t.includes('POZA ZASIĘGIEM')));
  teksty.length = 0; N.rysuj(s(840, 430, { wReku: 'BATERIA GŁÓWNA', zasieg: 400 }));
  assert.ok(teksty.includes('BATERIA GŁÓWNA · POZA ZASIĘGIEM') && teksty.some((t) => t.startsWith('CEL · BELLATOR') && t.endsWith('POZA ZASIĘGIEM')), teksty.join(' | '));
  assert.deepEqual(nakladania(), []);
  // histereza wspólnego wiersza (r = 36 px): w środku → 40 px od środka nadal wspólny (wyjście przy r + 8); świeżo 40 px — osobno
  N.rysuj(s(800, 400, walka)); N.rysuj(s(840, 400, walka));
  assert.equal(N.stat.wspolnyWiersz, true, 'na brzegu pierścienia wiersz nie miga');
  N.rysuj(s(900, 400, walka)); N.rysuj(s(840, 400, walka));
  assert.equal(N.stat.wspolnyWiersz, false);
  N.rysuj(s(831, 400, walka));
  assert.equal(N.stat.wspolnyWiersz, true, 'wejście przy r');
  // pion: celownik przy górnej krawędzi — podpis broni w kadrze (pod celownikiem), bez nakładania
  N.rysuj(s(300, 12, walka));
  const gora = N.napisy().find((q) => q.txt === 'BATERIA GŁÓWNA');
  assert.ok(gora && gora.y0 >= 4, JSON.stringify(gora)); assert.deepEqual(nakladania(), []);
  // kopuła kokpitu zajęta: cel tuż nad nią — podpis celu nad kopułą (strona przeciwna), nie na niej
  cel.y = 640; N.rysuj(s(200, 200, walka, { kokpit: 220 }));
  const nadKopula = N.napisy().find((q) => q.txt.startsWith('CEL · BELLATOR')), kop = N.napisy().find((q) => q.txt === '▭ kokpit');
  assert.ok(kop && nadKopula && (nadKopula.y1 <= kop.y0 + 0.5 || nadKopula.x1 <= kop.x0 || nadKopula.x0 >= kop.x1), JSON.stringify({ nadKopula, kop }));
  assert.deepEqual(nakladania(), []);
  cel.y = 400;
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

test('czujka (niewpięta — runda perspektywy): obraz czujników na encjach, kierunek struny z promienia kamery', async () => {
  const { adapteryObrazuCzujnikow, kierunekCzujki } = await import('../src/gra/interfejs/czujka.js');
  const { createSensorPicture, updateSensorPicture } = await import('../src/game/sensorPicture.js');
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  krokKamery(kam, { dt: 0, u, poza: [0, 0, 300], v: [0, 0] });
  const v = utworzWidok(kam);
  // obraz czujników: wrogi Bellator w zasięgu — grupa granicy
  const sw = swiatZ([okret('atlas', 0, 0, 300, { gracz: true }), okret('bellator', 0, 6000, 0)], u);
  const P = createSensorPicture(adapteryObrazuCzujnikow());
  updateSensorPicture(P, 0.25, { player: sw.gracz, npcs: sw.npcs, stations: null, extraSources: () => [] }, true);
  assert.ok(P.ready);
  assert.ok(P.borders.n >= 1, 'wróg w zasięgu — granica wykrycia');
  // kursor nad okrętem (stan zablokowany, północ u góry) — struna na północ (gra: −y)
  assert.ok(Math.abs(kierunekCzujki(v, sw.gracz, 800, 100) - (-Math.PI / 2)) < 0.05);
});

// STRAŻNIK CZYSTOŚCI części interfejsu, która ma przejść do rdzenia / workera (reguła `interfejs-gry`, „Pliki i rytm”):
// cały graf importów modułów czystych — bez bibliotek (three), obrazu (`src/3d`, `src/vfx`, `src/ui` poza tabelą radaru),
// dem, DOM i okna; znane wyjątki ze starych modułów z DOKŁADNĄ liczbą wystąpień i powodem (nowe wystąpienie pada).
const CZYSTE_INTERFEJSU = ['encje', 'widok', 'radar', 'skaner', 'namierzanie', 'czujka', 'kokpitDane', 'akcje'].map((n) => `src/gra/interfejs/${n}.js`);
const WYJATKI_CZYSTOSCI = {
  // strojenie na żywo z konsoli starej gry: `if (typeof window !== 'undefined') window.RadarTune = RADAR_TUNE` (w Node nic)
  'src/ui/radar/radarConfig.js': ['window', 2, 'window.RadarTune — strojenie z konsoli, za typeof window'],
  // stara gra: `window.ship` do mgły (mgła w nowej grze wyłączona) i drony zwiadu `window.SpotterDroneSystem` — za typeof window
  'src/game/sensorSystem.js': ['window', 5, 'window.ship (mgła, wyłączona) i SpotterDroneSystem — za typeof window'],
  // opcja mgły w ustawieniach starej gry — za typeof localStorage
  'src/game/fogOfWar.js': ['localStorage', 4, 'opcja mgły wojny w ustawieniach — za typeof localStorage']
};
/** Pliki spoza `src/gra`, `src/game`, `src/data`, `src/config`, `src/okrety-szkielet` dopuszczone w grafie (czyste tabele / funkcje). */
const DOPUSZCZONE_POZA = new Set(['src/ui/radar/radarConfig.js', 'src/render/warpArrivalFrame.js']);
const ZAKAZANE_SLOWA = ['window', 'document', 'Core3D', 'OffscreenCanvas', 'HTMLCanvasElement', 'requestAnimationFrame', 'localStorage', 'navigator'];

test('strażnik: czyste moduły interfejsu (cały graf importów) bez three, obrazu, DOM i okna — poza znanymi wyjątkami', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { resolve, dirname, relative } = await import('node:path');
  const REPO = resolve(import.meta.dirname, '..');
  const rel = (p) => relative(REPO, p).replace(/\\/g, '/');
  const bez = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  const kolejka = CZYSTE_INTERFEJSU.map((p) => resolve(REPO, p)), znane = new Set(kolejka), bledy = [];
  while (kolejka.length) {
    const f = kolejka.pop();
    if (!existsSync(f)) { bledy.push(`${rel(f)}: brak pliku`); continue; }
    const kod = bez(readFileSync(f, 'utf8'));
    if (/\bimport\s*\(/.test(kod)) bledy.push(`${rel(f)}: import() dynamiczny`);
    for (const m of kod.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"`]([^'"`]+)['"`]|\bimport\s*['"`]([^'"`]+)['"`]/g)) {
      const sp = m[1] || m[2];
      if (!sp.startsWith('.')) { bledy.push(`${rel(f)}: import „${sp}”`); continue; }
      const p = resolve(dirname(f), sp), r = rel(p);
      if (!/^src\/(gra|game|data|config|okrety-szkielet)\//.test(r) && !DOPUSZCZONE_POZA.has(r)) bledy.push(`${rel(f)}: import ${r} (obraz / UI / dema)`);
      if (!znane.has(p)) { znane.add(p); kolejka.push(p); }
    }
    const w = WYJATKI_CZYSTOSCI[rel(f)];
    for (const slowo of ZAKAZANE_SLOWA) {
      const ile = (kod.match(new RegExp(`\\b${slowo}\\b`, 'g')) || []).length;
      if (!ile || (w && w[0] === slowo && ile === w[1])) continue;
      bledy.push(`${rel(f)}: „${slowo}” × ${ile}${w && w[0] === slowo ? ` (wyjątek dopuszcza ${w[1]})` : ''}`);
    }
  }
  assert.deepEqual(bledy, []);
  const pliki = [...znane].map(rel);
  for (const plik of Object.keys(WYJATKI_CZYSTOSCI)) assert.ok(pliki.includes(plik), `wyjątek ${plik} poza grafem — usuń go`);
});


// NAMIERZANIE CIAŁ KURSOREM (prośba użytkownika 2026-12-14: przytrzymać celownik na planecie → oznaczenie → PPM — lot)
test('obrys planety w perspektywie: promienie tuż po obu stronach łuku rozdziela brzeg kuli', async () => {
  const { rzutujCiala, promienTrafiaKule, kandydatCiala } = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(2560, 900);
  przelaczTryb(kam, 'wolna');
  kam.az = kam.azCel = -90;
  kam.kat = kam.katCel = 88;
  const cam = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const R = 37800, rzuty = [];
  for (const [x, y, z] of [[85000, 0, 0], [85000, -61000, -18000], [190000, 135000, 22000]]) {
    const [r] = rzutujCiala([{ id: 'earth', x, y, z, R }], u, cam, rzuty);
    assert.ok(r.wKadrze);
    const c = Math.cos(r.kat), s = Math.sin(r.kat);
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      const dx = r.rpDluga * Math.cos(a), dy = r.rp * Math.sin(a);
      for (const k of [0.9999, 1.0001]) {
        const px = r.x + k * (c * dx - s * dy), py = r.y + k * (s * dx + c * dy);
        assert.equal(promienTrafiaKule(cam, px, py, u.X + x, u.Y + y, z, R), k < 1, `brzeg ${x},${y} kąt ${a}`);
        assert.equal(kandydatCiala(rzuty, u, cam, px, py), k < 1 ? 'earth' : null);
      }
    }
  }
});

test('nakładka planety: cztery zewnętrzne łuki, postęp i PPM poza panelem, bez obręczy przy powierzchni', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const { rzutujCiala, utworzNamiarCial } = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(0, 0), kam = utworzKamere(1600, 900);
  const cam = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const luki = [], kola = [];
  const ctx = new Proxy({ ellipse: (...args) => luki.push(args), arc: (...args) => kola.push(args) },
    { get: (o, k) => o[k] ?? (() => {}) });
  const hud = utworzNakladke({ getContext: () => ctx });
  hud.rozmiar(1600, 900);
  const cel = { id: 'earth', nazwa: 'Ziemia', x: 1200, y: 0, z: 0, R: 1400, odleglosc: 21000 };
  const rzuty = rzutujCiala([cel], u, cam);
  const r = rzuty[0], nc = utworzNamiarCial();
  const ciala = { rzuty, nc, wybrany: null, kandydat: cel.id };
  const s = { widok: utworzWidok(kam), swiat: { gracz: { x: 0, y: 0, z: 0 }, npcs: [] }, namiar: {}, czas: 1,
    ciala, strefy: [{ x0: 900, y0: 0, x1: 1600, y1: 250 }] };
  nc.ladunek = 0.5;
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt === '▭ ładowanie' && n.y0 > r.y + r.polWys));
  ciala.wybrany = cel.id;
  luki.length = 0;
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt.includes('PPM — LEĆ') && n.y0 > r.y + r.polWys));
  assert.equal(luki.length, 4);
  for (const [, , a, b, , start, koniec] of luki) {
    assert.ok(a > r.rpDluga && b > r.rp && koniec > start && koniec - start < Math.PI / 4);
  }
  // Ten sam bufor rzutu po wlocie oka w kulę nie zachowuje elipsy sprzed zbliżenia.
  cel.R = cam.odleglosc * 2;
  rzutujCiala([cel], u, cam, rzuty);
  luki.length = 0;
  hud.rysuj(s);
  assert.equal(luki.length, 0);
  assert.equal(kola.length, 0);
  assert.ok(hud.napisy().some(n => n.txt.includes('ZIEMIA')));
  // Środek poza kadrem, widoczny brzeg planety nadal przyjmuje namiar.
  cel.x = 1.5 * cam.odleglosc;
  cel.R = 1.1 * cam.odleglosc;
  rzutujCiala([cel], u, cam, rzuty);
  assert.ok(r.x > cam.viewW && r.wKadrze && !r.naKrawedzi);
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt.includes('ZIEMIA') && n.y0 < r.y && n.y1 > r.y));
});

test('nakładka: na cichej strefie (tablica rozjazdu toru) podpis ciała znika, na zwykłej się przesuwa, a cel broni zostaje', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const { rzutujCiala, utworzNamiarCial } = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(0, 0), kam = utworzKamere(1600, 900), cam = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const hud = utworzNakladke({ getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } }) });
  hud.rozmiar(1600, 900);
  const cele = [{ id: 'mars', nazwa: 'Mars', x: 0, y: 1500, z: 0, R: 5, odleglosc: 21000 }, { id: 'luna', nazwa: 'Luna', x: 0, y: 4e6, z: 0, R: 5, odleglosc: 9000 }];
  const ciala = { rzuty: rzutujCiala(cele, u, cam), nc: utworzNamiarCial(), wybrany: 'mars', kandydat: null }, [m, l] = ciala.rzuty;
  assert.ok(m.wKadrze && !l.wKadrze && l.naKrawedzi, 'Mars w kadrze, Luna poza nim');
  const wrog = { x: cele[0].x, y: -cele[0].y, z: 0, vx: 0, vy: 0, angle: 0, dlugosc: 300, nazwa: 'Bellator', strona: 'wrog', klucz: 'bellator' };
  const rysuj = (strefy, cel = null) => { hud.rysuj({ widok: utworzWidok(kam), swiat: { gracz: { x: 0, y: 0, z: 0 }, npcs: cel ? [cel] : [] }, namiar: { cel }, czas: 1, ciala, strefy }); return hud.napisy().filter((n) => !n.txt.startsWith('▭')); };
  const jest = (L, w) => L.find((n) => n.txt.includes(w)), bez = rysuj([]), napis = jest(bez, 'MARS');
  assert.ok(napis && jest(bez, 'Luna'), JSON.stringify(bez));
  // tablica zasłania miejsce podpisu Marsa i grot Luny przy górnej krawędzi
  const tablica = (cicha) => [{ x0: Math.min(napis.x0, l.kraw.x) - 40, y0: Math.min(napis.y0, l.kraw.y) - 40, x1: Math.max(napis.x1, l.kraw.x) + 40, y1: napis.y1 + 4, cicha }];
  const zwykla = jest(rysuj(tablica(false)), 'MARS'); assert.ok(zwykla && zwykla.y0 >= napis.y1, 'panel: podpis obok niego');
  assert.deepEqual(rysuj(tablica(true)), [], 'tablica: bez podpisów ciał');
  assert.ok(jest(rysuj(tablica(true), wrog), 'BELLATOR'), 'namierzony okręt ma podpis dalej');
  // pusta strefa niczego nie chowa
  assert.ok(jest(rysuj([{ x0: 0, y0: 0, x1: 0, y1: 0, cicha: true }]), 'MARS'));
});

test('namierzanie ciał: rzut, kandydat (kula, kropka w promieniu ekranowym, najbliższy, tolerancja), wykluczenia i okręt', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(1e6, -2e6);
  const kam = utworzKamere(1600, 900);
  kam.zoom = kam.zoomCel = 0.03;          // szeroki kadr (A w kadrze)
  krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const cam = kam.cam;
  // A — duża tarcza na północ (w górę kadru), B — daleka kropka, S — punkt (start, R = 0)
  const cele = [
    { id: 'a', nazwa: 'A', x: 0, y: 9000, z: 0, R: 1500, odleglosc: 0 },
    { id: 'b', nazwa: 'B', x: 4000, y: -2500, z: 0, R: 20, odleglosc: 0 },          // małe ciało w kadrze — kropka
    { id: 's', nazwa: 'Start', x: -1500, y: -600, z: 0, R: 0, odleglosc: 0 }
  ];
  const rz = N.rzutujCiala(cele, u, cam);
  const [ra, rb, rs] = rz;
  assert.ok(ra.przed && ra.rp > 30, 'A — tarcza');
  assert.ok(rb.przed && rb.rp < 3, 'B — kropka');
  // środek A i jego brzeg (ray w kulę), daleko od tarczy — nic
  assert.equal(N.kandydatCiala(rz, u, cam, ra.x, ra.y), 'a');
  assert.equal(N.kandydatCiala(rz, u, cam, ra.x + ra.rp * 0.9, ra.y), 'a');
  assert.equal(N.promienTrafiaKule(cam, ra.x, ra.y, u.X + 0, u.Y + 9000, 0, 1500), true);
  // kropka: kursor 20 px obok (< minPx 28) łapie, 40 px — nie
  assert.equal(N.kandydatCiala(rz, u, cam, rb.x + 20, rb.y), 'b');
  assert.equal(N.kandydatCiala(rz, u, cam, rb.x + 40, rb.y), null);
  // tolerancja trzymanego: 40 px od kropki B — trzymana (ładowana) dalej łapie
  assert.equal(N.kandydatCiala(rz, u, cam, rb.x + 40, rb.y, 'b'), 'b');
  // punkt bez kuli (start) — w promieniu ekranowym
  assert.equal(N.kandydatCiala(rz, u, cam, rs.x + 10, rs.y - 10), 's');
  // dwa kandydaci — najbliższy kursorowi na ekranie (sztuczne rzuty obok siebie)
  const dwa = [{ id: 'p', przed: true, x: 100, y: 100, rp: 0, cel: null }, { id: 'q', przed: true, x: 120, y: 100, rp: 0, cel: null }];
  assert.equal(N.kandydatCiala(dwa, u, cam, 104, 100), 'p');
  assert.equal(N.kandydatCiala(dwa, u, cam, 117, 100), 'q');
  // wykluczenia: kursor poza kanwą (nad kokpitem / panelem), w strefie panelu, nad okrętem — nic
  const strefy = [{ x0: ra.x - 5, y0: ra.y - 5, x1: ra.x + 5, y1: ra.y + 5 }];
  assert.equal(N.kandydatPodKursorem(rz, u, cam, ra.x, ra.y, null, false, null, null), null, 'poza kanwą');
  assert.equal(N.kandydatPodKursorem(rz, u, cam, ra.x, ra.y, null, true, strefy, null), null, 'nad panelem');
  assert.equal(N.kandydatPodKursorem(rz, u, cam, ra.x, ra.y, null, true, null, { klucz: 'bellator' }), null, 'okręt ma pierwszeństwo');
  assert.equal(N.kandydatPodKursorem(rz, u, cam, ra.x, ra.y, null, true, [], null), 'a');
  // ciało POZA KADREM (kamera zablokowana patrzy w dół — dalekie planety poza kadrem): grot przy krawędzi łapie kursor
  const daleko = [{ id: 'z', nazwa: 'Z', x: 0, y: 4e6, z: 0, R: 5000, odleglosc: 0 }];
  const rz2 = N.rzutujCiala(daleko, u, cam, [], 200);
  assert.equal(rz2[0].wKadrze, false); assert.equal(rz2[0].naKrawedzi, true);
  assert.ok(rz2[0].kraw.y > 0 && rz2[0].kraw.y < 100, 'na północ — grot przy górnej krawędzi');
  assert.equal(N.kandydatCiala(rz2, u, cam, rz2[0].kraw.x + 5, rz2[0].kraw.y + 5), 'z');
  assert.equal(N.kandydatCiala(rz2, u, cam, rz2[0].kraw.x + 60, rz2[0].kraw.y + 60), null);
  // grot za kamerą (punkt za okiem) — odbity: wskazuje prawdziwą stronę
  const k = N.punktKrawedzi(1200, 450, -5, 1600, 900, 72, 200);
  assert.ok(k.x < 800, 'punkt za kamerą po prawej w surowym rzucie — grot po lewej (odbity)');
  // okręt pod kursorem na tle planety — encja pod kursorem znaleziona (namiar T zamiast ładowania ciała)
  const sw = swiatZ([okret('atlas', 0, 0, 0, { gracz: true }), okret('bellator', 0, 4000, 0)], u);
  const v = utworzWidok(kam), p = {};
  v.project(sw.npcs[0].x, sw.npcs[0].y, p, 0);
  assert.equal(encjaPodKursorem(v, sw.npcs, p.x, p.y), sw.npcs[0]);
});

test('namierzanie ciał: ładowanie 0,7 s, zejście kasuje płynnie, powrót wznawia, wybrany się nie ładuje', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js');
  const st = N.utworzNamiarCial(), dt = 1 / 60;
  let wynik = null, t = 0;
  for (let i = 0; i < 30; i++) { wynik = N.krokNamiaruCial(st, 'mars', 'earth', dt) || wynik; t += dt; }
  assert.equal(wynik, null); assert.ok(Math.abs(st.ladunek - 0.5 / N.NAMIAR_CIAL.czasLadowania) < 0.02);
  // zejście: ładunek gaśnie (nie od razu zero), powrót przed zgaśnięciem — wznawia od zanikającego
  N.krokNamiaruCial(st, null, 'earth', dt);
  assert.equal(st.zanik, 'mars'); assert.ok(st.zanikLadunek > 0.6);
  for (let i = 0; i < 3; i++) N.krokNamiaruCial(st, null, 'earth', dt);
  const przed = st.zanikLadunek;
  assert.ok(przed > 0.4 && przed < 0.72);
  N.krokNamiaruCial(st, 'mars', 'earth', dt);
  assert.ok(Math.abs(st.ladunek - (przed - dt / N.NAMIAR_CIAL.czasZaniku + dt / N.NAMIAR_CIAL.czasLadowania)) < 1e-9, 'powrót — ładunek z zanikającego (bez skoku do zera)');
  for (let i = 0; i < 60 && !wynik; i++) wynik = N.krokNamiaruCial(st, 'mars', 'earth', dt);
  assert.equal(wynik, 'mars'); assert.equal(st.naladowano, 1);
  // po wybraniu: kursor na wybranym — pełny pierścień, nic się nie ładuje drugi raz
  assert.equal(N.krokNamiaruCial(st, 'mars', 'mars', dt), null); assert.equal(st.ladunek, 1);
  // zejście z wybranego — bez zaniku (pierścień wybranego zostaje)
  N.krokNamiaruCial(st, null, 'mars', dt);
  assert.equal(st.zanik, null);
  // pełny zanik po czasie zaniku
  for (let i = 0; i < 12; i++) N.krokNamiaruCial(st, 'venus', 'mars', dt);
  N.krokNamiaruCial(st, null, 'mars', dt);
  for (let i = 0; i < Math.ceil(N.NAMIAR_CIAL.czasZaniku / dt) + 2; i++) N.krokNamiaruCial(st, null, 'mars', dt);
  assert.equal(st.zanik, null); assert.equal(st.zanikLadunek, 0);
});

test('namierzanie ciał: PPM klik kontra przeciągnięcie (obrót wolnej kamery) i przytrzymanie', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js');
  const st = N.utworzNamiarCial();
  N.ppmWcisniety(st, 500, 400, 1000); N.ppmRuch(st, 503, 402);
  assert.equal(N.ppmPuszczony(st, 503, 401, 1150), true, 'krótko, bez ruchu — klik');
  N.ppmWcisniety(st, 500, 400, 2000); N.ppmRuch(st, 530, 400); N.ppmRuch(st, 501, 400);
  assert.equal(N.ppmPuszczony(st, 501, 400, 2100), false, 'przeciągnięcie (wróciło na miejsce) — nie klik');
  N.ppmWcisniety(st, 500, 400, 3000);
  assert.equal(N.ppmPuszczony(st, 500, 400, 3000 + N.NAMIAR_CIAL.klikMs + 50), false, 'przytrzymanie — nie klik');
  assert.equal(N.ppmPuszczony(st, 500, 400, 4000), false, 'puszczenie bez wciśnięcia');
});

test('namierzanie ciał: ładowanie stoi przy LPM, ŚPM i PPM z przeciągnięciem; PPM bez ruchu — nie', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js');
  const st = N.utworzNamiarCial();
  const mysz = { lewy: false, prawy: false, srodek: false };
  assert.equal(N.ladowanieWstrzymane(mysz, st), false, 'nic wciśnięte');
  mysz.lewy = true;
  assert.equal(N.ladowanieWstrzymane(mysz, st), true, 'LPM — ogień');
  mysz.lewy = false; mysz.srodek = true;
  assert.equal(N.ladowanieWstrzymane(mysz, st), true, 'ŚPM — przesuw kamery');
  mysz.srodek = false; mysz.prawy = true;
  N.ppmWcisniety(st, 500, 400, 1000);
  assert.equal(N.ladowanieWstrzymane(mysz, st), false, 'PPM wciśnięty bez ruchu (początek kliku) — ładowanie idzie');
  N.ppmRuch(st, 500 + N.NAMIAR_CIAL.klikPx + 4, 400);
  assert.equal(N.ladowanieWstrzymane(mysz, st), true, 'PPM przeciągnięty — obrót kamery');
  // w klatce: kandydat null przy wstrzymaniu → ładunek nie rośnie (a ten sprzed — gaśnie)
  const nc = N.utworzNamiarCial();
  N.krokNamiaruCial(nc, 'mars', null, 0.2);
  const przed = nc.ladunek;
  N.krokNamiaruCial(nc, null, null, 0.2);
  assert.equal(nc.ladunek, 0, 'bez kandydata nic się nie ładuje');
  N.krokNamiaruCial(nc, null, null, 0.05);
  assert.ok(nc.zanik === 'mars' && nc.zanikLadunek < przed, 'ładunek sprzed wstrzymania gaśnie');
});

test('namierzanie ciał: przełączniki w grze — rejestr, domyślne jak NAMIAR_CIAL, zmiana na żywo pisze nastawy', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js');
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  const zapis = new Map();
  const R = utworzRejestr({ magazyn: { getItem: (k) => zapis.get(k) ?? null, setItem: (k, v) => zapis.set(k, v) } });
  const kopia = { ...N.NAMIAR_CIAL };
  try {
    const ids = N.PRZELACZNIKI_NAMIARU.map((p) => p.id);
    assert.deepEqual(ids, ['namiarCzas', 'namiarEtykiety', 'namiarGroty']);
    for (const p of N.PRZELACZNIKI_NAMIARU) {
      assert.equal(p.tryb, 'naZywo');
      const zastosuj = (v) => N.ustawNastaweNamiaru(p, v);
      zastosuj(R.dodaj({ ...p, przyZmianie: zastosuj }));
    }
    assert.equal(N.NAMIAR_CIAL.czasLadowania, 0.7, 'domyślny czas jak dziś');
    assert.equal(N.NAMIAR_CIAL.etykiety, 'stale');
    assert.equal(N.NAMIAR_CIAL.krawedz, true);
    assert.deepEqual(N.PRZELACZNIKI_NAMIARU[0].opcje.map((o) => o.wartosc), [0.4, 0.7, 1.2]);
    R.ustaw('namiarCzas', 1.2); R.ustaw('namiarEtykiety', 'przyKursorze'); R.ustaw('namiarGroty', 'wylaczone');
    assert.equal(N.NAMIAR_CIAL.czasLadowania, 1.2);
    assert.equal(N.NAMIAR_CIAL.etykiety, 'przyKursorze');
    assert.equal(N.NAMIAR_CIAL.krawedz, false);
    // ładowanie po zmianie: 0,7 s już nie wystarcza
    const nc = N.utworzNamiarCial();
    assert.equal(N.krokNamiaruCial(nc, 'mars', null, 0.7), null);
    assert.equal(N.krokNamiaruCial(nc, 'mars', null, 0.55), 'mars');
    // drugi rejestr z tego samego magazynu — wybory użytkownika przeżywają przeładowanie
    const R2 = utworzRejestr({ magazyn: { getItem: (k) => zapis.get(k) ?? null, setItem: (k, v) => zapis.set(k, v) } });
    assert.equal(R2.dodaj({ ...N.PRZELACZNIKI_NAMIARU[0] }), 1.2);
  } finally { Object.assign(N.NAMIAR_CIAL, kopia); }
});
