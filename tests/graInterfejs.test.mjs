// Nowa gra 3D, krok 4 — interfejs i skaner: czyste części (`src/gra/interfejs/`, reguła `interfejs-gry`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu, afiliacja, STRONA_MODELU, ustawMaszyny } from '../src/gra/interfejs/encje.js';
import { utworzWidok, punktCelowaniaSceny } from '../src/gra/interfejs/widok.js';
import { utworzEnvRadaru, odswiezEnv, krokCzujnikow } from '../src/gra/interfejs/radar.js';
import { utworzSkaner, impuls, krokSkanera, kandydaciSkanu, czasOdkrycia } from '../src/gra/interfejs/skaner.js';
import { utworzNamiar, namierzT, namierzNastepny, pilnujCelu, zasiegNamiaru, encjaPodKursorem } from '../src/gra/interfejs/namierzanie.js';
import { SYSTEMY_PASA, AKCJA_BRONI, dodajKomunikat, komunikatNapedu, listwaRadaru, stanNapedu, utworzStanPasa, wygasKomunikaty, wypelnijStanPasa } from '../src/gra/interfejs/stanPasa.js';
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

/** Stan pasa z samej encji gracza i podanych pól wejścia. */
const pas = (o, st = utworzStanPasa()) => wypelnijStanPasa(st, { gracz: null, okret: null, naped: stanNapedu(null, null), ...o });

test('pas: kadłub z symulacji (wnętrzności albo płyty), tarcza tylko gdy pole stoi, wysokość, pion, uwagi', () => {
  const tarcza = { val: 9000, max: 18000, stan: 2, wl: true, blokuje: () => true };
  const atlas = okret('atlas', 0, 0, 340, { gracz: true, vel: [300, 400, -50], zerw: 10, oderwane: 5, czesci: 2, tarcza });
  const sw = swiatZ([atlas]), d = pas({ gracz: sw.gracz, kamera: 'wolna' });
  assert.equal(d.kadlubPct, '90%', 'bez wnętrzności: procent płyt'); assert.equal(d.tarczaPct, '50%'); assert.equal(d.tarczaHp.replace(/\s/g, ''), '9000'); assert.equal(sw.gracz.tarczaBlokuje, true);
  assert.equal(d.predkosc, String(Math.round(Math.sqrt(300 * 300 + 400 * 400 + 50 * 50)))); assert.equal(d.jednostka, 'm/s'); assert.equal(d.wys, '340 m'); assert.equal(d.pion, '−50 m/s');
  assert.equal(d.tryb, 'Lot bojowy'); assert.ok(d.uwagi.includes('Okręt w 2 częściach') && d.uwagi.some((t) => t.startsWith('Kamera wolna')), d.uwagi.join(' | '));
  atlas.wnStan = { kadlub: 0.57, rdzen: 0.8 }; assert.equal(pas({ gracz: swiatZ([atlas]).gracz }).kadlubPct, '57%'); assert.ok(pas({ gracz: swiatZ([atlas]).gracz }).uwagi.includes('Rdzeń 80%'));
  // okręt bez tarczy nie ma powłoki; pole wyłączone, gaszone albo zdjęte w F2 pokazuje 0, choć HP się ładuje
  assert.equal(pas({ gracz: swiatZ([okret('frachtowiec', 0, 0, 0, { gracz: true })]).gracz }).tarczaMax, 0);
  for (const t of [{ ...tarcza, wl: false }, { ...tarcza, stan: 0 }, { ...tarcza, stan: 4 }]) { const g = swiatZ([okret('atlas', 0, 0, 0, { gracz: true, tarcza: t })]).gracz; assert.equal(pas({ gracz: g }).tarczaPct, '0%', `stan ${t.stan}, wl ${t.wl}`); assert.equal(g.tarczaBlokuje, false); }
  atlas.zniszczony = true; atlas.dzialajacy = false; const z = pas({ gracz: swiatZ([atlas]).gracz }); assert.equal(z.tryb, 'Okręt zniszczony'); assert.equal(z.kadlubPct, '0%');
  // te same liczby — te same napisy (bez nowych łańcuchów w rytmie pasa)
  const kurs = d.kurs, wys = d.wys; pas({ gracz: sw.gracz, kamera: 'wolna' }, d); assert.ok(Object.is(d.kurs, kurs) && Object.is(d.wys, wys));
  assert.equal(pas({}).predkosc, '0', 'bez okrętu gracza pas stoi');
});

test('pas (adaptery): prawdziwy kształt migawki napędu — tryb, granica prędkości, zimna broń, cel podróży na radarze', () => {
  const u = utworzUklad(1e6, -2e6), N = stanNapedu(null, u);
  const mig = (o) => ({ tryb: 'bojowy', czas: 1, warp: { state: 'idle', speed: 0, cruise: 90000, charge: 0, chargeTime: 0.8 }, hiper: { state: 'idle', speed: 0, vmax: 20000, vcap: 20000 }, cel: null, podroz: null, komunikat: '', ...o });
  const g = swiatZ([okret('atlas', 0, 0, 0, { gracz: true })]).gracz, tryb = (m) => { stanNapedu(m, u, N); return pas({ gracz: g, naped: N, napedStan: m }); };
  assert.equal(tryb(mig()).tryb, 'Lot bojowy'); assert.deepEqual([N.warpState, N.vMax, N.zimna, N.cel], ['idle', 700, false, null]);
  const l = tryb(mig({ warp: { state: 'charging', speed: 0, cruise: 90000, charge: 0.2, chargeTime: 0.8 } })); assert.equal(l.tryb, 'Ładowanie warpa'); assert.equal(N.zimna, true, 'ładowanie skoku — broń zablokowana, celownik zimny'); assert.deepEqual([l.systemy.warp.wl, l.systemy.warp.postep], [true, 0.25]);
  assert.equal(tryb(mig({ tryb: 'warp', warp: { state: 'active', speed: 60000, cruise: 90000 } })).tryb, 'Warp'); assert.deepEqual([N.vMax, N.zimna], [90000, true]);
  const h = tryb(mig({ tryb: 'hiper', hiper: { state: 'cruise', speed: 15000, vmax: 20000, vcap: 18000 } })); assert.equal(h.tryb, 'Hipercruise'); assert.equal(h.systemy.hiper.wl, true); assert.deepEqual([N.vMax, N.zimna], [20000, true]);
  tryb(mig({ podroz: { cel: { x: 100, y: 200, z: 0, nazwa: 'Mars', id: 'mars' }, etap: 'obrot' } })); assert.deepEqual([N.cel.x, N.cel.y, N.cel.label], [1e6 + 100, 2e6 - 200, 'Mars']);
});

test('pas: broń 1–8 z modułów — ręka, automat, salwa, bomby, superbronie; puste miejsca, zasięg broni w ręce', () => {
  const g = swiatZ([okret('atlas', 0, 0, 0, { gracz: true })]).gracz, wzor = { gracz: g, okret: { d: { klucz: 'atlas' } }, bomby: [['Atomowa', 0, 1.2], ['Plazmowa', 0.6, 1.2], ['Supernova', 12, 45]].map(([nazwa, sekundy, cykl]) => ({ nazwa, sekundy, cykl, zasieg: 15000 })) };
  const grupy = [{ grupa: 1, bron: 'mars_phobos', wieze: 5, zywe: 4, gotowe: 2, przeladowanieS: 0.1, wRece: false, auto: true, zasieg: 7000 }, { grupa: 2, bron: 'mars_valkyrie', wieze: 3, zywe: 3, gotowe: 3, przeladowanieS: 0, wRece: true, auto: false, zasieg: 18000 }, { grupa: 3, bron: 'mars_hydra', wieze: 4, zywe: 0, gotowe: 0, przeladowanieS: 0, wRece: false, auto: false, zasieg: 13500 }];
  const d = pas({ ...wzor, grupy, superbron: { czwarta: { nazwa: 'Deimos', sekundy: 12, cykl: 30, zasieg: 18000, wybrana: false }, osma: null } });
  assert.deepEqual(d.bronie.map((b) => b?.k ?? null), ['1', '2', '3', '4', '5', '6', '7', null]); assert.deepEqual(d.bronie.slice(0, 3).map((b) => b.napis), ['AUTO', 'RĘKA', 'BRAK']);
  assert.deepEqual([d.bronie[0].krotko, d.bronie[0].licznik], ['Phobos', '4/5']); assert.equal(d.bronie[3].sekundy, '12'); assert.ok(Math.abs(d.bronie[3].gotowosc - 0.6) < 1e-9); assert.equal(d.bronie[6].sekundy, '12');
  assert.deepEqual(d.wRece.map((b) => b.nazwa), ['Bateria główna']); assert.equal(d.zasiegReki, 18000, 'zasięg podaje moduł walki, pas go nie liczy'); assert.equal(d.uklad, '11111110');
  // superbroń wybrana — jest w ręce; okręt bez superbroni i bomb — puste ogniwa, bez broni w ręce — brak zasięgu
  assert.ok(pas({ ...wzor, superbron: { czwarta: { nazwa: 'Hexlance', sekundy: 0, cykl: 6, zasieg: 15000, wybrana: true }, osma: null } }).wRece[0].nazwa === 'Hexlance');
  const pusty = pas({ gracz: g }); assert.equal(pusty.uklad, '00000000'); assert.ok(Number.isNaN(pusty.zasiegReki)); assert.equal(pusty.pd, '');
  // obrona punktowa: lufy żywe / wszystkie, ubytek i wyłączona na barwę ostrzegawczą
  assert.deepEqual([pas({ gracz: g, obrona: { wieze: 19, zywe: 17, aktywna: true } })].map((q) => [q.pd, q.pdUbytek])[0], ['17/19', true]); assert.equal(pas({ gracz: g, obrona: { wieze: 19, zywe: 19, aktywna: false } }).pd, 'wyłączona');
  assert.equal(AKCJA_BRONI.length, 8); assert.deepEqual(SYSTEMY_PASA.map((s) => s.k), ['X', 'Z', 'V', 'O', '9', 'M', 'G']);
  // grupa bez ani jednej sprawnej lufy i broń zniszczonego okrętu: zgaszony kafel „BRAK”, nic w ręce, a wrak nie ma celownika
  assert.deepEqual(d.bronie.slice(0, 3).map((b) => b.martwa), [false, false, true]);
  const w = pas({ ...wzor, gracz: { ...g, zniszczony: true }, grupy, superbron: { czwarta: { nazwa: 'Deimos', sekundy: 0, cykl: 30, zasieg: 18000, wybrana: true }, osma: null } }), B = w.bronie.filter(Boolean);
  assert.ok(B.length === 7 && B.every((b) => b.martwa && b.napis === 'BRAK' && b.gotowosc === 0 && !b.sekundy)); assert.deepEqual([w.bronie[0].licznik, w.wRece.length, w.zniszczony, d.zniszczony], ['0/5', 0, true, false]);
});

test('pas: energia z reaktora i salwy rakiet — szyna, BRAK MOCY z tym, co już zebrane, PUSTE, liczba pełnych salw; bez liczenia zasobów nic z tego', async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js'), koszt = bronOkretu('tn_orbis').energia; assert.ok(koszt > 0 && bronOkretu('tn_orbis_m').energia > 0, 'lasery Terra Novy biorą energię');
  const g = swiatZ([okret('atlas', 0, 0, 0, { gracz: true })]).gracz, okr = { d: { klucz: 'supercapital-tn' } }, Z = { energia: 0.6 * koszt, maks: 1000, rezerwa: 0 }, grupa = (o) => ({ wieze: 8, zywe: 8, gotowe: 8, przeladowanieS: 0, wRece: false, auto: false, zasieg: 9000, salwy: -1, salwyMaks: -1, brakEnergii: false, ...o });
  const we = { gracz: g, okret: okr, zasoby: Z, grupy: [grupa({ grupa: 1, bron: 'tn_orbis_m', auto: true }), grupa({ grupa: 2, bron: 'tn_orbis', wRece: true, brakEnergii: true }), grupa({ grupa: 3, bron: 'missile_rack', zywe: 6, salwy: 13, salwyMaks: 48 })], superbron: { czwarta: { nazwa: 'Hexlance', sekundy: 0, cykl: 6, zasieg: 15000, wybrana: false, koszt: 5000 }, osma: null } };
  const d = pas(we); assert.deepEqual(d.bronie.slice(0, 4).map((b) => b.napis), ['AUTO', 'BRAK MOCY', 'SALWA', 'BRAK MOCY']); assert.equal(d.bronie[2].licznik, '3 salwy', '13 salw w sześciu wyrzutniach to trzy naciśnięcia'); assert.ok(Math.abs(d.bronie[1].gotowosc - 0.6) < 1e-9, 'kafel pokazuje energię zebraną na strzał');
  assert.equal(d.energiaTxt, `Energia ${Math.round(Z.energia / 10)}%`); assert.equal(d.maloEnergii, true); assert.equal(d.wRece.length, 1, 'broń bez energii zostaje w ręce');
  we.grupy[2].salwy = 0; we.grupy[1].brakEnergii = false; Z.energia = 1000; we.superbron.czwarta.koszt = 200; pas(we, d); assert.deepEqual(d.bronie.slice(1, 4).map((b) => b.napis), ['RĘKA', 'PUSTE', 'GOTOWA']); assert.deepEqual([d.bronie[2].gotowosc, d.bronie[2].licznik], [0, '0 salw']); assert.deepEqual([d.energiaTxt, d.maloEnergii], ['Energia 100%', false]);
  // przełącznik „bez ograniczeń”, okręt bez broni na energię i wrak: szyny nie ma
  assert.ok(Number.isNaN(pas({ ...we, zasoby: null }).energia)); const bez = pas({ ...we, zasoby: null }, d); pas({ ...we, zasoby: null }, d); assert.deepEqual([bez.bronie[2].napis, bez.bronie[2].licznik], ['SALWA', '6/8'], 'przełączone w biegu: wraca liczba wyrzutni');
  assert.ok(Number.isNaN(pas({ gracz: g, okret: okr, zasoby: Z, grupy: [grupa({ grupa: 1, bron: 'railgun_mk2' })] }).energia)); assert.ok(pas({ gracz: g, okret: okr, zasoby: { ...Z, rezerwa: 60 }, grupy: [] }).energia >= 0, 'lasery obrony punktowej też biorą energię');
  assert.ok(Number.isNaN(pas({ ...we, gracz: { ...g, zniszczony: true } }).energia));
});

test('pas: komunikaty (powtórzony odświeża wpis, stare gasną) i listwa radaru', () => {
  const st = utworzStanPasa(); dodajKomunikat(st, 'A'); dodajKomunikat(st, 'B', 'zle', 2); dodajKomunikat(st, 'A', '', 6);
  assert.deepEqual(st.komunikaty.map((q) => q.txt), ['A', 'B']); st.czas = 3; wygasKomunikaty(st); assert.deepEqual(st.komunikaty.map((q) => q.txt), ['A']);
  assert.deepEqual(['TRAVEL TO: Mars', 'WARP: skok kursem 40 tys. j. (przed: Ziemia)', 'HIPERCRUISE: wyjście', 'Przylot: Mars (41,2 s)'].map(komunikatNapedu), ['Podróż: Mars', 'Warp: skok kursem 40 km (przed: Ziemia)', 'Hipercruise: wyjście', 'Przylot: Mars (41,2 s)']);
  listwaRadaru(st, 3, 2, 59, 20000, ''); assert.deepEqual([...st.ile, st.zasiegRadaru], ['3', '2', '59', 'zasięg 20 km']); listwaRadaru(st, 3, 2, 59, 20000, 'dziób w górę'); assert.equal(st.zasiegRadaru, 'dziób w górę, zasięg 20 km');
});

/** Kanwa zastępcza nakładki: zapisuje teksty, liczy szerokość ze znaków. */
globalThis.Path2D ??= class {};
const kanwaZastepcza = (dodatki = {}) => { const teksty = [], o = { getTransform: () => ({ a: 1 }), ...dodatki }; return { teksty, width: 0, height: 0, getContext: () => new Proxy(o, { get: (q, k) => (k in q ? q[k] : k === 'fillText' ? (t) => teksty.push(String(t)) : k === 'measureText' ? (t) => ({ width: String(t).length * 6 }) : () => {}), set: (q, k, v) => { q[k] = v; return true; } }) }; };
const stanRysunku = (o = {}) => ({ wRece: [{ k: '2', nazwa: 'Bateria główna', krotko: 'Valkyrie', gotowosc: 1, laduje: 0 }], zasiegReki: NaN, tarcza: 1, tarczaMax: 100, kadlub: 1, ...o });

test('nakładka: opis celu, celownik i panele nie nachodzą na siebie, opis zostaje w kadrze; „poza zasięgiem” liczy się do kadłuba', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const K = kanwaZastepcza(), N = utworzNakladke(K); N.rozmiar(1600, 900, 1);
  // widok prosty: gra (x, y) → px (x, y), scena (X, Y) → px (X, −Y)
  const widok = { project(x, y, out) { out.x = x; out.y = y; out.depth = 1; return out; }, projectScene(X, Y, Z, out) { out.x = X; out.y = -Y; out.depth = 1; return out; }, skalaPrzy: () => 0.2, zDomyslne: 0 };
  const gracz = { x: 200, y: 450, z: 0, angle: 0, dlugosc: 100, strona: 'gracz' }, cel = { x: 800, y: 400, z: 0, angle: 0, dlugosc: 300, szerokosc: 90, nazwa: 'Bellator', klasa: 'pancernik', strona: 'wrog', hp: 40, maxHp: 100, tarcza: 10, tarczaMax: 100, rdzen: 0.8, _ok: { id: 7 } };
  const rysuj = (px, py, o = {}) => { K.teksty.length = 0; N.rysuj({ widok, swiat: { gracz, npcs: [cel] }, cel, czas: 1, dt: 1, mysz: { x: px, y: py, nad: true }, pas: stanRysunku(o.pas), hud: o.hud || 0, strefy: o.strefy || null, ciala: null, cele: o.cele || null, punkt: [px, -py, 0], zimny: false, auto: false, superbron: null, kamera: null }); return N.napisy(); };
  const rozlaczne = (L) => { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; if (/^▭/.test(a.txt) && /^▭/.test(b.txt)) continue; assert.ok(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) <= 1 || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) <= 1, `${a.txt} × ${b.txt}`); } };
  for (const [x, y] of [[800, 400], [840, 430], [980, 390], [300, 14], [1590, 400]]) { const L = rysuj(x, y); rozlaczne(L); assert.ok(L.some((q) => q.txt === '◆ cel') && L.some((q) => q.txt === '◎ celownik')); assert.equal(N.stat.celownik, true); }
  assert.ok(K.teksty.some((t) => t.includes('pancernik, rdzeń 80%')), K.teksty.join(' | ')); assert.ok(K.teksty.includes('Tarcza') && K.teksty.includes('Kadłub') && K.teksty.includes('40%'));
  cel.x = 1530; const brzeg = rysuj(1200, 300).find((q) => q.txt === '◆ cel'); assert.ok(brzeg.x1 <= 1600 && brzeg.x0 >= 0, JSON.stringify(brzeg)); cel.x = 800;
  const strefa = { x0: 830, y0: 300, x1: 1600, y1: 520 }, obok = rysuj(300, 200, { strefy: [strefa] }).find((q) => q.txt === '◆ cel'); assert.ok(obok.x1 <= strefa.x0 || obok.y1 <= strefa.y0 + 1 || obok.y0 >= strefa.y1 - 1, 'opis celu poza panelem');
  // cel 602 j. od okrętu, promień 150: przy zasięgu 500 pocisk doleci do kadłuba, przy 400 nie
  rysuj(800, 400, { pas: { zasiegReki: 500 } }); assert.equal(N.stat.pozaZasiegiem, false); rysuj(800, 400, { pas: { zasiegReki: 400 } }); assert.equal(N.stat.pozaZasiegiem, true); assert.ok(K.teksty.some((t) => t.endsWith(', poza zasięgiem')), 'odległość celu mówi to samo słowem, przy znaku celu');
  // tryb namierzania: numer kolejności celu na znaku; podpowiedź i komunikat walki stoją nad taśmą broni, przy myszce nie ma napisów
  rysuj(840, 430, { cele: { n: 1, ids: [7], namierzanie: true, komunikat: 'RAKIETY: BRAK CELÓW W ZASIĘGU', komunikatKolor: 'poza' } }); assert.equal(N.stat.wskazane, 1); assert.ok(!K.teksty.some((t) => /^(Rakiety|Lewy przycisk)/.test(t)), K.teksty.join(' | ')); assert.equal(N.stat.komunikat, 'RAKIETY: BRAK CELÓW W ZASIĘGU');
  // poza kadrem: ostrze przy krawędzi z nazwą; za pasem walki okręt też jest „poza kadrem”
  cel.x = 5000; rysuj(300, 200); assert.equal(N.stat.celNaEkranie, false); assert.ok(K.teksty.some((t) => t.startsWith('Bellator ')), K.teksty.join(' | ')); cel.x = 800; cel.y = 860; rysuj(300, 200, { hud: 220 }); assert.equal(N.stat.celNaEkranie, false); cel.y = 400;
  // własne okręty poza kadrem: eskorta tuż obok bez ostrza (widać ją na radarze), dalszy sojusznik i wróg z ostrzem
  const widokT = { ...widok, project(x, y, out) { out.x = x < 1600 ? x : 5000; out.y = y; out.depth = 1; return out; } }, krawedz = (o) => { K.teksty.length = 0; N.rysuj({ widok: widokT, swiat: { gracz, npcs: [{ ...cel, tarcza: 0, _ok: { id: 9 }, ...o }] }, cel: null, czas: 1, dt: 1, mysz: { x: 300, y: 200, nad: true }, pas: stanRysunku(), hud: 0, strefy: null, ciala: null, cele: null, punkt: [300, -200, 0], zimny: false, auto: false, superbron: null, kamera: null }); return K.teksty; };
  assert.ok(!krawedz({ strona: 'sojusznik', x: 4200 }).includes('4,0 km')); assert.ok(krawedz({ strona: 'sojusznik', x: 8200 }).includes('8,0 km')); assert.ok(krawedz({ strona: 'wrog', x: 4200 }).includes('4,0 km'));
});

test('celownik: krzyżyk i pierścień bez żadnego napisu, także poza zasięgiem, w skoku i przy wskazywaniu celów', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js'); const { WIEZA } = await import('../src/gra/interfejs/wiezeWRece.js');
  let luki = 0; const K = kanwaZastepcza({ arc: () => { luki++; } }), N = utworzNakladke(K); N.rozmiar(1600, 900, 1);
  const widok = { project(x, y, out) { out.x = x; out.y = y; out.depth = 1; return out; }, projectScene(X, Y, Z, out) { out.x = X; out.y = -Y; out.depth = 1; return out; }, skalaPrzy: () => 0.2, zDomyslne: 0 }, gracz = { x: 200, y: 450, z: 0, angle: 0, dlugosc: 100, strona: 'gracz' };
  const wieze = { ile: 1, pier: [{ n: 8, szybka: false, stan: new Uint8Array(16).fill(WIEZA.GOTOWA), postep: new Float32Array(16).fill(1) }, { n: 4, szybka: true, stan: new Uint8Array(16), postep: new Float32Array(16) }] };
  const klatka = (o = {}) => { K.teksty.length = 0; luki = 0; N.rysuj({ widok, swiat: { gracz, npcs: [] }, cel: null, czas: 1, dt: 1, mysz: { x: 700, y: 300, nad: true }, pas: stanRysunku(o.pas), hud: 0, strefy: null, ciala: null, cele: o.cele || null, punkt: o.punkt || [700, -300, 0], zimny: !!o.zimny, wieze, naped: o.naped ?? -1, superbron: null, kamera: null }); assert.equal(N.stat.celownik, true); assert.deepEqual(K.teksty, []); return N.napisy().find((q) => q.txt === '◎ celownik'); };
  const P = klatka(); assert.ok(luki >= 8, 'odcinek na wieżę'); assert.ok(P.x1 - P.x0 < 70 && Math.abs((P.x0 + P.x1) / 2 - 700) <= 0.5 && Math.abs((P.y0 + P.y1) / 2 - 300) <= 0.5, 'pole równo wokół kursora');
  klatka({ pas: { zasiegReki: 100 } }); assert.equal(N.stat.pozaZasiegiem, true);
  // w skoku punkt celowania jest gdzie indziej, a krąg stoi przy myszy
  const S = klatka({ zimny: true, naped: 0.4, punkt: [9000, 9000, 0] }); assert.ok(Math.abs((S.x0 + S.x1) / 2 - 700) <= 0.5); assert.equal(N.stat.pozaZasiegiem, false);
  wieze.ile = 2; const D = klatka({ cele: { n: 0, ids: [], namierzanie: true, komunikat: 'CEL ZDJĘTY', komunikatKolor: '' } }); assert.ok(D.x1 - D.x0 > P.x1 - P.x0); assert.equal(N.stat.namierzanie, true);
});

test('wieże w ręce: stan każdej wieży z lustra okrętu, prawa burta po prawej, dużo wież dzieli odcinki', async () => {
  const { NAJWIECEJ, WIEZA: S, utworzWiezeWRece, zbierzWieze } = await import('../src/gra/interfejs/wiezeWRece.js'); const { WALKA } = await import('../src/okrety-szkielet/walka/walka.js');
  // rama okrętu: dziób +X, lewa burta +Y; wieża 4 to działo szybkie (grupa 1)
  const w = (x, y, grupa = 2, bron = 'special_yamato_cannon') => ({ grupa, bron, p: [x, y, 0] }), def = [w(100, 30), w(100, -30), w(-100, 30), w(-100, -30), w(0, 30, 1, 'railgun_mk2')], n = def.length;
  const T = { def, zyje: new Uint8Array(n).fill(1), przel: new Float32Array(n), blad: new Float32Array(n), ladowanie: new Float32Array(n) }, pas = { _bronie: [{ jest: true, wRece: false }, { jest: true, wRece: true }] }, W = utworzWiezeWRece();
  const stany = (Z) => { zbierzWieze(W, { walka: T }, pas, Z); return [...W.pier[0].stan.slice(0, W.pier[0].n)]; };
  assert.deepEqual(stany(), [S.GOTOWA, S.GOTOWA, S.GOTOWA, S.GOTOWA]); assert.equal(W.ile, 1); assert.equal(W.pier[0].szybka, false); assert.deepEqual(W.pier[0]._i, [1, 3, 2, 0], 'prawa burta od dziobu, lewa od rufy');
  T.przel[1] = 2.5; T.zyje[3] = 0; T.blad[2] = 9; T.blad[0] = 0.5; assert.deepEqual(stany(), [S.PRZELADOWANIE, S.ZNISZCZONA, S.POZA_LUKIEM, S.OBROT]); assert.ok(Math.abs(W.pier[0].postep[0] - 0.5) < 1e-6, 'pół przeładowania Yamato (5 s)');
  T.przel[1] = 0; T.blad[1] = Math.fround(WALKA.progCelowania * 1.01); T.blad[0] = 0; T.ladowanie[0] = 0.25; assert.deepEqual(stany(), [S.POZA_LUKIEM, S.ZNISZCZONA, S.POZA_LUKIEM, S.LADUNEK], 'zasłonięta własnym kadłubem nie strzeli'); assert.equal(W.pier[0].postep[3], 0.25);
  T.blad.fill(0); T.ladowanie[0] = 0; T.zyje[3] = 1; const Z = { energia: 5, koszt: new Float32Array(n).fill(20), amunicja: new Int16Array(n).fill(-1), amunicjaMaks: new Int16Array(n).fill(-1) };
  Z.amunicjaMaks[3] = 6; Z.amunicja[3] = 0; Z.koszt[2] = 0; assert.deepEqual(stany(Z), [S.BRAK_MOCY, S.PUSTA, S.GOTOWA, S.BRAK_MOCY]); assert.equal(W.pier[0].postep[0], 0.25);
  // obie grupy w ręce: działa w środku, bateria na zewnątrz; żadna w ręce: pusto; okręt bez broni: pusto
  pas._bronie[0].wRece = true; stany(); assert.equal(W.ile, 2); assert.deepEqual([W.pier[0].grupa, W.pier[0].n, W.pier[0].szybka, W.pier[1].grupa, W.pier[1].n], [1, 1, true, 2, 4]);
  pas._bronie[0].wRece = pas._bronie[1].wRece = false; stany(); assert.equal(W.ile, 0); assert.equal(zbierzWieze(W, null, pas).ile, 0);
  // 54 wieże superkapitału: każda trafia do dokładnie jednego odcinka
  const duzo = Array.from({ length: 54 }, (_, i) => w(i, i & 1 ? 9 : -9)), U = { def: duzo, zyje: new Uint8Array(54).fill(1), przel: new Float32Array(54), blad: new Float32Array(54), ladowanie: new Float32Array(54) }; pas._bronie[1].wRece = true;
  zbierzWieze(W, { walka: U }, pas); assert.equal(W.pier[0].n, NAJWIECEJ); assert.ok(W.pier[0].stan.slice(0, NAJWIECEJ).every((q) => q === S.GOTOWA));
  for (let i = 0; i < 54; i++) { U.przel[i] = 5; zbierzWieze(W, { walka: U }, pas); assert.equal([...W.pier[0].stan.slice(0, NAJWIECEJ)].filter((q) => q === S.PRZELADOWANIE).length, 1, `wieża ${i}`); U.przel[i] = 0; }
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

test('akcje interfejsu: X skan, T cel, Tab następny, Esc zamyka wierzchni ekran', () => {
  const k = Object.fromEntries(AKCJE_INTERFEJSU.map((a) => [a.id, a.klawisze]));
  assert.deepEqual(k['interfejs.skan'], ['KeyX']);
  assert.deepEqual(k['interfejs.namierz'], ['KeyT']);
  assert.deepEqual(k['interfejs.nastepny'], ['Tab']); assert.deepEqual(k['interfejs.zamknij'], ['Escape']);
});

test('ściąga w pauzie: każda akcja istnieje w rejestrze i ma klawisz', async () => {
  const { SCIAGA, klawiszAkcji } = await import('../src/gra/interfejs/pauza.js');
  const id = SCIAGA.flatMap(([, L]) => L.flatMap(([, ...q]) => q)); assert.equal(new Set(id).size, id.length);
  for (const q of id) assert.ok(klawiszAkcji(q), q);
  assert.deepEqual(['lot.naprzod', 'naped.warp', 'lot.dziobGora', 'kamera.wolna', 'naped.zasilanie'].map(klawiszAkcji), ['W', '9', '↓', 'Alt', '−']);
});

test('krój nagłówków: liczby z twardą spacją i nietypowe nazwy nie zatrzymują rysowania', async () => {
  const { sciezkiNapisu } = await import('../src/gra/interfejs/kroj.js'), { naTekst } = await import('../src/gra/interfejs/liczby.js');
  assert.equal(naTekst(4414), '4\u00a0414'); assert.equal(sciezkiNapisu(naTekst(4414), 'waski').d, sciezkiNapisu('4 414', 'waski').d);
  for (const t of ['−12,5', 'M-07 „Grot” (×2) @#', 'Żółw ÆØ', '']) assert.ok(Number.isFinite(sciezkiNapisu(t).szer), t);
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
const CZYSTE_INTERFEJSU = ['encje', 'widok', 'radar', 'skaner', 'skanPlanety', 'namierzanie', 'czujka', 'stanPasa', 'liczby', 'ukladNapisow', 'ukladGracza', 'akcje'].map((n) => `src/gra/interfejs/${n}.js`);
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

test('nakładka planety: cztery zewnętrzne łuki, postęp i podpowiedź lotu poza panelem, bez obręczy przy powierzchni', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const { rzutujCiala, utworzNamiarCial } = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(0, 0), kam = utworzKamere(1600, 900);
  const cam = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const luki = [], kola = [];
  const hud = utworzNakladke(kanwaZastepcza({ ellipse: (...args) => luki.push(args), arc: (...args) => kola.push(args) }));
  hud.rozmiar(1600, 900);
  const cel = { id: 'earth', nazwa: 'Ziemia', x: 1200, y: 0, z: 0, R: 1400, odleglosc: 21000 };
  const rzuty = rzutujCiala([cel], u, cam);
  const r = rzuty[0], nc = utworzNamiarCial();
  const ciala = { rzuty, nc, wybrany: null, kandydat: cel.id };
  const s = { widok: utworzWidok(kam), swiat: { gracz: { x: 0, y: 0, z: 0 }, npcs: [] }, cel: null, czas: 1, dt: 0, mysz: { x: -99, y: -99, nad: false }, pas: stanRysunku(), hud: 0, cele: null,
    ciala, strefy: [{ x0: 900, y0: 0, x1: 1600, y1: 250 }] };
  nc.ladunek = 0.5;
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt === '▭ ładowanie' && n.y0 > r.y + r.polWys));
  ciala.wybrany = cel.id;
  luki.length = 0;
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt.includes('prawy przycisk') && n.y0 > r.y + r.polWys));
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
  assert.ok(hud.napisy().some(n => n.txt.startsWith('Ziemia, ')));
  // Środek poza kadrem, widoczny brzeg planety nadal przyjmuje namiar.
  cel.x = 1.5 * cam.odleglosc;
  cel.R = 1.1 * cam.odleglosc;
  rzutujCiala([cel], u, cam, rzuty);
  assert.ok(r.x > cam.viewW && r.wKadrze && !r.naKrawedzi);
  hud.rysuj(s);
  assert.ok(hud.napisy().some(n => n.txt.startsWith('Ziemia, ') && n.y0 < r.y && n.y1 > r.y));
});

test('nakładka: na cichej strefie (tablica rozjazdu toru) podpis ciała znika, na zwykłej się przesuwa, a cel broni zostaje', async () => {
  const { utworzNakladke } = await import('../src/gra/interfejs/nakladka.js');
  const { rzutujCiala, utworzNamiarCial } = await import('../src/gra/interfejs/namiarCial.js');
  const u = utworzUklad(0, 0), kam = utworzKamere(1600, 900), cam = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const hud = utworzNakladke(kanwaZastepcza());
  hud.rozmiar(1600, 900);
  const cele = [{ id: 'mars', nazwa: 'Mars', x: 0, y: 1500, z: 0, R: 5, odleglosc: 21000 }, { id: 'luna', nazwa: 'Luna', x: 0, y: 4e6, z: 0, R: 5, odleglosc: 9000 }];
  const ciala = { rzuty: rzutujCiala(cele, u, cam), nc: utworzNamiarCial(), wybrany: 'mars', kandydat: null }, [m, l] = ciala.rzuty;
  assert.ok(m.wKadrze && !l.wKadrze && l.naKrawedzi, 'Mars w kadrze, Luna poza nim');
  const wrog = { x: cele[0].x, y: -cele[0].y, z: 0, vx: 0, vy: 0, angle: 0, dlugosc: 300, nazwa: 'Bellator', strona: 'wrog', klucz: 'bellator' };
  const rysuj = (strefy, cel = null) => { hud.rysuj({ widok: utworzWidok(kam), swiat: { gracz: { x: 0, y: 0, z: 0 }, npcs: cel ? [cel] : [] }, cel, czas: 1, dt: 1, mysz: { x: -99, y: -99, nad: false }, pas: stanRysunku(), hud: 0, cele: null, ciala, strefy }); return hud.napisy().filter((n) => !n.txt.startsWith('▭')); };
  const jest = (L, w) => L.find((n) => n.txt.includes(w)), bez = rysuj([]), napis = jest(bez, 'Mars');
  assert.ok(napis && jest(bez, 'Luna'), JSON.stringify(bez));
  // tablica zasłania miejsce podpisu Marsa i grot Luny przy górnej krawędzi
  const tablica = (cicha) => [{ x0: Math.min(napis.x0, l.kraw.x) - 40, y0: Math.min(napis.y0, l.kraw.y) - 40, x1: Math.max(napis.x1, l.kraw.x) + 40, y1: napis.y1 + 4, cicha }];
  const zwykla = jest(rysuj(tablica(false)), 'Mars'); assert.ok(zwykla && zwykla.y0 >= napis.y1, 'panel: podpis obok niego');
  assert.deepEqual(rysuj(tablica(true)), [], 'tablica: bez podpisów ciał');
  assert.ok(jest(rysuj(tablica(true), wrog), '◆ cel'), 'namierzony okręt ma podpis dalej');
  // pusta strefa niczego nie chowa
  assert.ok(jest(rysuj([{ x0: 0, y0: 0, x1: 0, y1: 0, cicha: true }]), 'Mars'));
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

test('znaki: niebieska obwódka mierzy tarczę w kadrze i na krawędzi niezależnie od wypełnienia kadłuba', async () => {
  const { utworzZnaki } = await import('../src/gra/interfejs/znakiSwiata.js'), { utworzUkladNapisow } = await import('../src/gra/interfejs/ukladNapisow.js'), { utworzEkran, ustawEkran } = await import('../src/gra/interfejs/rysik.js');
  const { TARCZA_ZNAKU } = await import('../src/gra/interfejs/barwy.js');
  const Z = utworzZnaki(), U = utworzUkladNapisow(), E = ustawEkran(utworzEkran(), 1366, 768);
  const widok = { project(x, y, out) { out.x = x; out.y = y; out.depth = 1; } }, gracz = { x: 0, y: 0 };
  let kreska, kadlub;
  const obwodki = [], g = kanwaZastepcza({
    setLineDash(v) { kreska = v.slice(); },
    stroke() { if (this.strokeStyle === TARCZA_ZNAKU) obwodki.push(kreska ? kreska[0] / (kreska[0] + kreska[1]) : 1); },
    fillRect(x, y, w, h) { kadlub = h; }
  }).getContext('2d');
  function rysuj(tarcza, opcje = {}) {
    kreska = kadlub = null; obwodki.length = 0;
    const e = { x: 700, y: 300, strona: 'wrog', hp: 40, maxHp: 100, tarcza, tarczaMax: 200, ...opcje };
    U.zacznij(E.W, E.H, null); Z.zbierz(E, widok, gracz, [e], null, 160); Z.rysuj(g, U, null, null);
    return kadlub;
  }
  const h = rysuj(200); assert.ok(h > 0); assert.deepEqual(obwodki, [1]);
  assert.equal(rysuj(100), h); assert.deepEqual(obwodki, [0.5]);
  assert.equal(rysuj(0), h); assert.deepEqual(obwodki, []);
  rysuj(50, { x: 2000 }); assert.equal(Z.stat.poza, 1); assert.deepEqual(obwodki, [0.25]);
  rysuj(100, { tarczaMax: 0 }); assert.deepEqual(obwodki, []);
  rysuj(100, { isWreck: true }); assert.deepEqual(obwodki, []);
});

test('znaki: skan podpisuje mały okręt obok jego znaku, grot celu za kamerą wskazuje właściwą stronę, usunięte okręty nie zostają', async () => {
  const { utworzZnaki } = await import('../src/gra/interfejs/znakiSwiata.js'), { utworzUkladNapisow } = await import('../src/gra/interfejs/ukladNapisow.js'), { utworzEkran, ustawEkran } = await import('../src/gra/interfejs/rysik.js');
  const Z = utworzZnaki(), U = utworzUkladNapisow(), E = ustawEkran(utworzEkran(), 1366, 768, 1), K = kanwaZastepcza(), g = K.getContext('2d'), gracz = { x: 0, y: 0, z: 0 };
  const widok = { project(x, y, out) { out.x = x; out.y = y; out.depth = 1; return out; } }, wrog = (x, y, dlugosc) => ({ x, y, z: 0, angle: 0, dlugosc, szerokosc: dlugosc / 3, nazwa: 'Custos', strona: 'wrog', hp: 100, maxHp: 100 }), skan = { count: 1, podpisany: () => true };
  // kadłub szeroki na 15…170 px: podpis stoi przy znaku, bo nic innego nie ma w kadrze
  for (const dl of [15, 40, 90, 170]) { K.teksty.length = 0; U.zacznij(1366, 768, null); Z.zbierz(E, widok, gracz, [wrog(700, 300, dl)], null, 160); Z.zajmijZnaki(U); Z.rysuj(g, U, null, skan); assert.ok(K.teksty.some((t) => t.startsWith('Custos ')), `podpis przy kadłubie ${dl} px`); }
  // Przy u = 725/1080 zaokrąglenie styku prostokątów mogło schować podpis małego okrętu z tarczą.
  const okno = ustawEkran(utworzEkran(), 1289, 725), okret = { ...wrog(700, 300, 40), tarcza: 50, tarczaMax: 100 };
  K.teksty.length = 0; U.zacznij(okno.W, okno.H, null); Z.zbierz(okno, widok, gracz, [okret], null, 160); Z.zajmijZnaki(U); Z.rysuj(g, U, null, skan);
  assert.ok(K.teksty.some((t) => t.startsWith('Custos ')), 'podpis obok niebieskiej obwódki');
  // za kamerą rzut jest odbity względem środka ekranu: punkt tuż nad środkiem to cel z tyłu, czyli w dole kadru
  const zaKamera = { project(x, y, out) { out.x = 683; out.y = 370; out.depth = -5; return out; } }, cel = wrog(0, 9000, 100); U.zacznij(1366, 768, null); Z.zbierz(E, zaKamera, gracz, [cel], cel, 160); Z.rysuj(g, U, null, null);
  const o = U.lista().find((q) => /poza kadrem/.test(q.txt)); assert.ok(o && (o.y0 + o.y1) / 2 > 384, 'grot w dół'); const p = {}; assert.ok(Z.celNa(p) && p.krawedz);
  Z.zbierz(E, widok, gracz, [], null, 160); assert.equal(Z.celNa(p), false); assert.equal(Z.pod(700, 300), null);
});

test('groty planet: kursor trafia w narysowany grot na każdym ekranie, cel podróży ma go zawsze, zahaczenie o inną planetę nie kasuje ładowania', async () => {
  const N = await import('../src/gra/interfejs/namiarCial.js'), u = utworzUklad(1e6, -2e6), kam = utworzKamere(1600, 900); krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const cele = [{ id: 'z', nazwa: 'Z', x: 0, y: 4e6, z: 0, R: 5000, odleglosc: 0 }], bylo = N.NAMIAR_CIAL.krawedz;
  for (const s of [0.71, 1, 1.333]) { const [r] = N.rzutujCiala(cele, u, kam.cam, [], 200, s); assert.ok(Math.abs(r.kraw.y - 72 * s) < 1, `margines ${r.kraw.y}`); assert.equal(N.kandydatCiala([r], u, kam.cam, r.kraw.x + 6, r.kraw.y), 'z'); }
  try { N.NAMIAR_CIAL.krawedz = false; assert.equal(N.rzutujCiala(cele, u, kam.cam, [], 200)[0].naKrawedzi, false); const [r] = N.rzutujCiala(cele, u, kam.cam, [], 200, 1, 'z'); assert.equal(N.kandydatCiala([r], u, kam.cam, r.kraw.x, r.kraw.y), 'z'); } finally { N.NAMIAR_CIAL.krawedz = bylo; }
  const st = N.utworzNamiarCial(), dt = 1 / 60; for (let i = 0; i < 30; i++) N.krokNamiaruCial(st, 'a', null, dt); const przed = st.ladunek; N.krokNamiaruCial(st, 'b', null, dt); N.krokNamiaruCial(st, 'a', null, dt); assert.ok(przed > 0.6 && st.ladunek > przed - 0.1, `${przed} → ${st.ladunek}`);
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
    assert.deepEqual(ids, ['namiarEtykiety', 'namiarGroty']);
    for (const p of N.PRZELACZNIKI_NAMIARU) {
      assert.equal(p.tryb, 'naZywo');
      const zastosuj = (v) => N.ustawNastaweNamiaru(p, v);
      zastosuj(R.dodaj({ ...p, przyZmianie: zastosuj }));
    }
    assert.equal(N.NAMIAR_CIAL.czasLadowania, 0.7, 'domyślny czas jak dziś');
    assert.equal(N.NAMIAR_CIAL.etykiety, 'stale');
    assert.equal(N.NAMIAR_CIAL.krawedz, true);
    R.ustaw('namiarEtykiety', 'przyKursorze'); R.ustaw('namiarGroty', 'wylaczone');
    assert.equal(N.NAMIAR_CIAL.czasLadowania, 0.7);
    assert.equal(N.NAMIAR_CIAL.etykiety, 'przyKursorze');
    assert.equal(N.NAMIAR_CIAL.krawedz, false);
    // ładowanie po zmianie: 0,7 s już nie wystarcza
    const nc = N.utworzNamiarCial();
    assert.equal(N.krokNamiaruCial(nc, 'mars', null, 0.5), null);
    assert.equal(N.krokNamiaruCial(nc, 'mars', null, 0.21), 'mars');
    // drugi rejestr z tego samego magazynu — wybory użytkownika przeżywają przeładowanie
    const R2 = utworzRejestr({ magazyn: { getItem: (k) => zapis.get(k) ?? null, setItem: (k, v) => zapis.set(k, v) } });
    assert.equal(R2.dodaj({ ...N.PRZELACZNIKI_NAMIARU[0] }), 'przyKursorze');
  } finally { Object.assign(N.NAMIAR_CIAL, kopia); }
});
