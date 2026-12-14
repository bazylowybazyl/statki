// Nowa gra, krok 5 — AI OKRĘTÓW W RDZENIU (`src/okrety-szkielet/ai/`): pilot na modelu lotu gracza, mózg z decyzjami
// capitalAI (dystans bojowy, pasmo trzymania, kurs bojowy z wież), wykrywanie, strony, ogień NPC, wrak, determinizm,
// reset i usunięcie celu, gracz w skoku (duch), migawka do lustra, czyste pomocniki strony. Mini-symulacje bez
// przeglądarki; dane okrętów z `assets/statki-szkielet/` (bez plików — testy pominięte).
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi, odleglosc, daneModelu } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const kroki = (sc, s, co = null) => { for (let k = 0, n = Math.round(s * 60); k < n; k++) { sc.krok(); if (co) co(sc, k); } };

/** Strzały i trafienia kroku: strzelec → cel (zdarzenia walki). */
async function licznikOgnia() {
  const { ZD_STRZAL, ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  const L = { strzaly: new Map(), traf: new Map() };
  L.zbierz = (sc) => {
    const W = sc.walka;
    for (let i = 0; i < W.nStrzalow; i++) { const s = W.strzaly[i * ZD_STRZAL + 10]; L.strzaly.set(s, (L.strzaly.get(s) || 0) + 1); }
    for (let i = 0; i < W.nTrafien; i++) { const o = W.trafienia[i * ZD_TRAF + 10], s = W.trafienia[i * ZD_TRAF + 13]; const k = `${s}>${o}`; L.traf.set(k, (L.traf.get(k) || 0) + 1); }
  };
  return L;
}

/** Wrogi Bellator z AI w odległości `odl` na wschód od gracza (z: + dz). */
function wrog(sc, odl = 6000, dz = 0, model = 'bellator', strona = 'piraci', dy = 0) {
  const p = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret(model, { x: p[0] + odl, y: p[1] + dy, z: p[2] + dz, kurs: Math.PI, strona, ai: true });
  return sc.okrety.find((o) => o.id === id);
}

test('pilot: stery z zamiaru (czyste) — cel przed dziobem W, za rufą obrót, prędkość za duża S, pion R / F', async () => {
  const { steryZZamiaru, nowyZamiar } = await import('../src/okrety-szkielet/ai/pilot.js');
  const { wejscieLotu } = await import('../src/okrety-szkielet/lot.js');
  const { createDriveTransmission } = await import('../src/game/flight/driveTransmission.js');
  const sp = createDriveTransmission({ hullClass: 'battleship' }).flightSpec;
  const b = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, angVel: { z: 0 } };
  const Z = nowyZamiar(), w = wejscieLotu();
  Object.assign(Z, { aktywny: true, px: 5000, py: 0, zc: 0 });
  steryZZamiaru(Z, b, 0, sp, w);
  assert.ok(w.naprzod && !w.wstecz && !w.lewo && !w.prawo, 'cel na wprost: ciąg, bez obrotu');
  steryZZamiaru(Z, b, Math.PI, sp, w);
  assert.ok(!w.naprzod && (w.lewo || w.prawo), 'cel za rufą: obrót, bez ciągu');
  b.vel.x = 600; Object.assign(Z, { px: 100 });
  steryZZamiaru(Z, b, 0, sp, w);
  assert.ok(w.wstecz && !w.naprzod, 'za szybko przed punktem: hamulec');
  b.vel.x = 0; Object.assign(Z, { px: 0, zc: 400 });
  steryZZamiaru(Z, b, 0, sp, w);
  assert.ok(w.gora && !w.dol, 'cel wyżej: R');
  Object.assign(Z, { zc: -400 }); steryZZamiaru(Z, b, 0, sp, w);
  assert.ok(w.dol && !w.gora, 'cel niżej: F');
  // kurs bojowy przy postoju: dziób na `face`
  Object.assign(Z, { zc: 0, face: Math.PI / 2 }); steryZZamiaru(Z, b, 0, sp, w);
  assert.ok(w.lewo, 'kurs bojowy na lewo od dziobu: obrót w lewo');
});

test('kurs bojowy z wież (raz na model): Bellator dziobem, Iron Skull burtą — działa z czystą linią ognia', BEZ, async () => {
  const { burtyModelu } = await import('../src/okrety-szkielet/ai/mozg.js');
  const bel = burtyModelu(await daneModelu('bellator')), irs = burtyModelu(await daneModelu('iron-skull'));
  assert.equal(bel.bias, 0); assert.ok(bel.dzialWBurcie > 0);
  assert.ok(Math.abs(irs.bias) > 0.2 && irs.sym && irs.dzialWBurcie > 0, 'Iron Skull burtą, układ symetryczny');
  assert.equal(burtyModelu(await daneModelu('bellator')), bel, 'pamięć na modelu');
});

test('zasięg broni AI z jednego miejsca rdzenia (`B.zasieg` broni wieży): grupy, spust i dystans bojowy idą za zmianą', BEZ, async () => {
  const { decyzja, zasiegBroni } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scenaAi('atlas', []);
  const b = wrog(sc, 3000), A = b.ai, W = sc.walka.wiezeOkretu(b);
  decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K);
  let mx = 0; for (let i = 0; i < W.n; i++) if (W.zyje[i] && W.def[i].grupa === 1) mx = Math.max(mx, zasiegBroni(W.bron[i]));
  assert.equal(A.m.zasieg[1], mx, 'zasięg grupy = największy B.zasieg żywej wieży');
  const ideal0 = A.m.idealny;
  // „mnożnik zasięgu” w rdzeniu: broń wież × 2 — AI widzi to bez innych zmian
  for (let i = 0; i < W.n; i++) W.bron[i] = Object.freeze({ ...W.bron[i], zasieg: W.bron[i].zasieg * 2 });
  decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K);
  assert.equal(A.m.zasieg[1], 2 * mx);
  assert.ok(A.m.idealny > ideal0 * 1.3, `dystans bojowy rośnie z zasięgiem (${ideal0.toFixed(0)} → ${A.m.idealny.toFixed(0)})`);
  // spust: wróg poza starym zasięgiem działa (dystans 4000 > 2250 + promień celu) strzela po zmianie zasięgu × 2
  b.ustawPoze(sc.gracz.model.ramaM.o[0] + 4000, sc.gracz.model.ramaM.o[1], sc.gracz.model.ramaM.o[2], Math.PI);
  for (let i = 0; i < W.n; i++) W.bron[i] = Object.freeze({ ...W.bron[i], zasieg: W.bron[i].zasieg / 2 });
  A.m.seria = false; A.m.seriaT = 0;                             // następna decyzja otwiera serię
  decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K);
  assert.equal(W.ogien[1], 0, 'działa milczą poza zasięgiem');
  for (let i = 0; i < W.n; i++) W.bron[i] = Object.freeze({ ...W.bron[i], zasieg: W.bron[i].zasieg * 2 });
  A.m.seria = true; A.m.seriaT = 5;
  decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K);
  assert.equal(W.ogien[1], 1, 'po zmianie B.zasieg — spust działa');
  // martwe wieże nie liczą się do zasięgu
  for (let i = 0; i < W.n; i++) W.zyje[i] = 0;
  decyzja(sc, b, A, 0.1, sc.ai.ust, sc.ai.K);
  assert.equal(A.m.maksZasieg, 0);
  assert.equal(W.ogien.reduce((s, v) => s + v, 0), 0, 'bez żywych wież — bez spustu');
});

test('NPC dolatuje i trzyma dystans bojowy, wisi nad celem, trafia biernego gracza (płyty i belki gracza odpadają)', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scenaAi('atlas', []);
  const L = await licznikOgnia();
  const b = wrog(sc, 6000), g = sc.gracz;
  kroki(sc, 25, L.zbierz);
  const o = odleglosc(b, g), M = b.ai.m;
  assert.ok(M.idealny > 1000 && M.idealny < 3500, `dystans bojowy ${M.idealny}`);
  assert.ok(o.d > 0.8 * M.idealny && o.d < 1.3 * M.idealny, `odległość ${o.d.toFixed(0)} ≈ ${M.idealny.toFixed(0)}`);
  assert.ok(Math.abs(-o.dz - 60) < 40, `nad celem o ~60 j. (dz ${o.dz.toFixed(0)})`);
  assert.ok([TRYB_AI.TRZYMA, TRYB_AI.PODEJSCIE].includes(M.tryb), `tryb ${M.tryb}`);
  const v = b.model.bodies[0].vel;
  assert.ok(Math.hypot(v.x, v.y) < 200, 'nie przelatuje obok — trzyma się punktu');
  assert.ok((L.traf.get(`${b.id}>${g.id}`) || 0) > 5, `trafienia w gracza: ${L.traf.get(`${b.id}>${g.id}`)}`);
  assert.ok(g.zerwLicz > 0 && g.stan.licz.oderwane > 0, 'gracz traci belki i płyty');
});

test('wróg z F3 (5 km przed dziobem) obchodzi rząd kukieł między sobą a graczem i dochodzi do walki', BEZ, async () => {
  const { miejscePrzedDziobem } = await import('../src/gra/ai/stanAi.js');
  const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
  const L = await licznikOgnia();
  const g = sc.gracz;
  const id = sc.dodajOkret('bellator', { ...miejscePrzedDziobem(g.model.ramaM.R, g.model.ramaM.o, g.d.promien, 5000), strona: 'piraci', ai: true });
  const b = sc.okrety.find((o) => o.id === id);
  kroki(sc, 20, L.zbierz);
  const o = odleglosc(b, g);
  assert.ok(o.d < 1.3 * b.ai.m.idealny, `w walce: ${o.d.toFixed(0)} j. (dystans bojowy ${b.ai.m.idealny.toFixed(0)})`);
  assert.ok((L.traf.get(`${id}>${g.id}`) || 0) > 5, 'trafia gracza');
});

test('NPC trafia cel w ruchu i na innej wysokości (gracz krąży 400 j. wyżej), pion idzie za celem', BEZ, async () => {
  const sc = await scenaAi('atlas', []);
  const L = await licznikOgnia();
  const g = sc.gracz, p = g.model.ramaM.o;
  g.ustawPoze(p[0], p[1], p[2] + 400, Math.PI / 2);
  const b = wrog(sc, 4500, -400);
  sc.wejscie.naprzod = true; sc.wejscie.lewo = true;
  kroki(sc, 30, (s, k) => { L.zbierz(s); if (k === 120) s.wejscie.naprzod = false; });
  const o = odleglosc(b, g), vg = g.model.bodies[0].vel;
  assert.ok(Math.hypot(vg.x, vg.y) > 50, 'gracz w ruchu');
  assert.ok(Math.abs(-o.dz - 60) < 80, `pion za celem (dz ${o.dz.toFixed(0)})`);
  assert.ok((L.traf.get(`${b.id}>${g.id}`) || 0) > 5, `trafienia w ruchu: ${L.traf.get(`${b.id}>${g.id}`)}`);
});

test('wrak (okręt przestał działać) przestaje strzelać i sterować, dryfuje z pędem', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scenaAi('atlas', []);
  const L = await licznikOgnia();
  const b = wrog(sc, 3500);
  kroki(sc, 8, L.zbierz);
  assert.ok((L.strzaly.get(b.id) || 0) > 0, 'strzela przed rozbiciem');
  // rozbicie jak z `ocenRozbicie` (próg wraku) + pęd
  b.dzialajacy = false; b.wrakPowod = 'test';
  const c = b.model.bodies[0]; c.vel.x += 40; c.vel.y += 25;
  const v0 = Math.hypot(c.vel.x, c.vel.y), x0 = c.pos.x, y0 = c.pos.y;
  L.strzaly.clear();
  kroki(sc, 10, L.zbierz);
  assert.equal(L.strzaly.get(b.id) || 0, 0, 'wrak nie strzela');
  assert.equal(b.ai.m.tryb, TRYB_AI.WRAK);
  const v1 = Math.hypot(c.vel.x, c.vel.y);
  // tylko tłumienie liniowe silnika belek (0,02/s → × 0,82 po 10 s, jak każde ciało); wygaszanie poligonu dałoby × 0,007
  assert.ok(v1 > 0.95 * Math.exp(-0.02 * 10) * v0, `dryf z pędem (${v0.toFixed(1)} → ${v1.toFixed(1)} j/s)`);
  assert.ok(Math.hypot(c.pos.x - x0, c.pos.y - y0) > 0.75 * v0 * 10, 'przesunął się');
});

test('determinizm z dodaniem, usunięciem okrętu w biegu i resetem — bit w bit', BEZ, async () => {
  const bieg = async () => {
    const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
    sc.ai.rozkaz('kukly', true);
    const a = wrog(sc, 5000); kroki(sc, 4);
    const b = wrog(sc, 5500, 100, 'iron-skull', 'piraci', 1800); kroki(sc, 3);
    sc.usunOkret(a.id); kroki(sc, 3);
    sc.reset(); wrog(sc, 4500, -100); kroki(sc, 4);
    void b;
    return sc.okrety.map((ok) => { const c = ok.model.bodies[0]; return [ok.id, c.pos.x, c.pos.y, c.pos.z, c.vel.y, ok.zerwLicz, ok.ai ? ok.ai.m.celId : -2, ok.strzalyLicz]; })
      .concat([[sc.walka.licz.strzaly, sc.walka.licz.trafienia, sc.czas]]);
  };
  assert.deepEqual(await bieg(), await bieg());
});

test('determinizm: dwa przebiegi z tym samym ziarnem — ten sam wynik bit w bit (2 wrogów z AI, gracz w ruchu)', BEZ, async () => {
  const bieg = async () => {
    const sc = await scenaAi('atlas', []);
    wrog(sc, 5000, 0, 'bellator'); wrog(sc, 5500, 200, 'iron-skull', 'piraci', 2000);
    sc.wejscie.naprzod = true;
    kroki(sc, 15, (s, k) => { if (k === 200) { s.wejscie.naprzod = false; s.wejscie.prawo = true; } });
    return sc.okrety.map((ok) => { const b = ok.model.bodies[0]; return [b.pos.x, b.pos.y, b.pos.z, b.vel.x, ok.zerwLicz, ok.stan.licz.oderwane || 0, ok.ai ? ok.ai.m.celId : -2]; })
      .concat([[sc.walka.licz.strzaly, sc.walka.licz.trafienia]]);
  };
  const a = await bieg(), b = await bieg();
  assert.deepEqual(a, b);
  assert.ok(a[a.length - 1][0] > 0, 'była walka');
});

test('usunięcie celu w trakcie walki i reset: mózg odpuszcza, strony i AI kukieł wg przełącznika', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
  // gracz daleko (poza wykryciem): TN Bellator ↔ piracki Iron Skull
  const g = sc.gracz, p = g.model.ramaM.o;
  g.ustawPoze(p[0] - 40000, p[1], p[2], 0);
  const tn = wrog(sc, -36000, 0, 'bellator', 'tn');
  const pir = wrog(sc, -33000, 0, 'iron-skull', 'piraci');
  assert.equal(tn.strona, 'tn'); assert.equal(pir.strona, 'piraci');
  kroki(sc, 4);
  assert.equal(pir.ai.m.celId, tn.id, 'pirat bije TN');
  assert.equal(tn.ai.m.celId, pir.id, 'TN bije pirata');
  assert.ok(sc.usunOkret(tn.id));
  kroki(sc, 1);
  assert.equal(pir.ai.m.celId, -1, 'cel usunięty — odpuszcza');
  assert.equal(pir.ai.m.tryb, TRYB_AI.CZUWA);
  assert.equal(pir.walka.ogien.reduce((a, v) => a + v, 0), 0, 'spust zwolniony');
  // reset: kukły bez AI (przełącznik „bierne”), strony z modelu
  sc.reset();
  assert.deepEqual(sc.okrety.map((o) => o.strona), ['gracz', 'piraci', 'neutralny', 'piraci']);
  assert.ok(sc.kukly.every((o) => !o.ai));
  // przełącznik kukieł: tylko wrogie kukły bojowe resetu (frachtowiec bierny)
  const zAi = () => sc.okrety.filter((o) => o.ai && o.ai.wl).map((o) => o.d.klucz);
  assert.equal(sc.ai.rozkaz('kukly', true), true);
  assert.deepEqual(zAi(), ['bellator', 'iron-skull']);
  sc.reset();
  assert.deepEqual(zAi(), ['bellator', 'iron-skull'], 'kukły z AI po resecie');
  sc.ai.rozkaz('wszystkie', false);
  assert.deepEqual(zAi(), [], 'F1: AI wył.');
  sc.ai.rozkaz('wszystkie', true);
  assert.deepEqual(zAi(), ['bellator', 'iron-skull'], 'F1: AI wł. — bez frachtowca (neutralny, bez mózgu bojowego)');
  assert.equal(sc.ai.rozkaz('strona', sc.kukly[1].id, 'tn'), true);
  assert.equal(sc.kukly[1].strona, 'tn');
  assert.equal(sc.ai.rozkaz('strona', sc.gracz.id, 'piraci'), false, 'gracza strona się nie zmienia');
  assert.deepEqual(sc.ai.rozkaz('ustawienia', { celnosc: 'wysoka', agresja: 'zla' }), { celnosc: 'wysoka', agresja: 'srednia' });
});

test('przełącznik „Kukły przy starcie” rusza tylko kukły resetu — wrogów z F3 i kukieł z F6 nie', BEZ, async () => {
  const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
  const f3 = wrog(sc, 6000);                                          // wróg z AI dodany w biegu
  const p = sc.gracz.model.ramaM.o;
  const id6 = sc.dodajOkret('bellator', { x: p[0] - 6000, y: p[1], z: p[2], kurs: 0 });   // kukła F6 (bez AI)
  const f6 = sc.okrety.find((o) => o.id === id6);
  sc.ai.rozkaz('kukly', false);
  assert.ok(f3.ai.wl, 'wróg z F3 walczy dalej po „bierne”');
  sc.ai.rozkaz('kukly', true);
  assert.ok(!f6.ai, 'kukła z F6 nie dostaje AI od przełącznika');
  assert.ok(sc.okrety.filter((o) => o.kuklaResetu).every((o) => (o.d.klucz === 'frachtowiec') === !o.ai), 'kukły resetu: wrogie z AI, frachtowiec bez');
  sc.ai.rozkaz('kukly', false);
  assert.ok(f3.ai.wl && sc.okrety.filter((o) => o.kuklaResetu).every((o) => !o.ai || !o.ai.wl));
});

test('okręt z AI bez celu zasypia (silnik belek go nie liczy); wrak z wyłączonym AI wygasa jak kukła', BEZ, async () => {
  const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
  const g = sc.gracz, p = g.model.ramaM.o;
  g.ustawPoze(p[0] + 60000, p[1], p[2], 0);                      // gracz poza wykryciem — kukły czuwają
  sc.ai.rozkaz('kukly', true);
  kroki(sc, 12);
  const czuwa = sc.kukly.filter((o) => o.ai && o.ai.wl);
  assert.equal(czuwa.length, 2);
  for (const o of czuwa) assert.equal(o.model.aktywne(), 0, `${o.d.klucz}: śpi (aktywne węzły ${o.model.aktywne()})`);
  // wrak z wyłączonym AI: poligon wygasza ruch (wrak z włączonym AI dryfuje — test wyżej)
  const b = czuwa[0], c = b.model.bodies[0];
  sc.ai.rozkaz('wlacz', b.id, false);
  b.dzialajacy = false; c.vel.x = 60; b.ostatniStyk = -1e9;
  kroki(sc, 6);
  assert.ok(Math.abs(c.vel.x) < 10, `wygaszony (${c.vel.x.toFixed(1)} j/s)`);
});

test('kule planet: strefa z płyty ringu kuli napędu — NPC nie wchodzi w płytę, objeżdża kulę', BEZ, async () => {
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const sc = await scenaAi('atlas', []);
  sc.naped = utworzNapedSceny(sc);
  const g = sc.gracz, p = g.model.ramaM.o;
  // kula (planeta z ringiem) na wschodzie: R 1000, płyta ringu do 2200, strefa rOmin = płyta + zapas planet 2000
  // (`ZAPAS_KUL.planeta`, `src/gra/naped/kule.js`) — punkt trzymania (~1880 j. od gracza w stronę wroga) leży w strefie
  const kula = { id: 'test', x: p[0] + 6000, y: p[1], z: 0, R: 1000, atm: 100, ring: 2200, rOmin: 4200 };
  sc.naped.ustawKule([kula]);
  // wróg ZA kulą: droga do gracza przez kulę — ma ją objechać
  const b = wrog(sc, 11000);
  let min = Infinity;
  kroki(sc, 50, () => { const q = b.model.bodies[0].pos; min = Math.min(min, Math.hypot(q.x - kula.x, q.y - kula.y)); });
  const q = b.model.bodies[0].pos;
  assert.ok(min > kula.ring + b.d.promien * 0.5, `nie wchodzi w płytę ringu (najbliżej ${min.toFixed(0)} j. od środka, płyta do ${kula.ring})`);
  assert.ok(Math.hypot(q.x - kula.x, q.y - kula.y) > 0.9 * kula.rOmin, 'kończy poza strefą kuli');
  assert.ok(Math.hypot(q.x - p[0], q.y - p[1]) < 3000 && b.ai.m.celId === g.id, 'objechał i walczy');
});

test('kula wielkości Ziemi z gracza tuż za strefą (start gry: 400 j. za `rOmin`) — wróg z F3 dochodzi do walki', BEZ, async () => {
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const { miejscePrzedDziobem } = await import('../src/gra/ai/stanAi.js');
  const sc = await scenaAi('atlas', ['bellator', 'frachtowiec', 'iron-skull']);
  sc.naped = utworzNapedSceny(sc);
  const g = sc.gracz, p = g.model.ramaM.o;
  // Ziemia na wschód od gracza (jak start gry: gracz na zachód od Ziemi, 2400 j. za płytą ringu, strefa = płyta + 2000)
  const rOmin = 57000;
  sc.naped.ustawKule([{ id: 'earth', x: p[0] + rOmin + 400, y: p[1], z: 0, R: 37800, atm: 2646, ring: rOmin - 2000, rOmin }]);
  const id = sc.dodajOkret('bellator', { ...miejscePrzedDziobem(g.model.ramaM.R, p, g.d.promien, 5000), strona: 'piraci', ai: true });
  const b = sc.okrety.find((o) => o.id === id);
  kroki(sc, 25);
  const o = odleglosc(b, g);
  assert.ok(o.d < 1.3 * b.ai.m.idealny, `w walce: ${o.d.toFixed(0)} j. (dystans bojowy ${b.ai.m.idealny.toFixed(0)})`);
});

test('gracz w skoku (duch): NPC go nie trafia i po pamięci odpuszcza, nie ściga w nieskończoność', BEZ, async () => {
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const { AI_OKRETOW } = await import('../src/data/aiOkretow.js');
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scenaAi('atlas', []);
  sc.naped = utworzNapedSceny(sc);
  let duch = false;
  const krokPrawdziwy = sc.naped.krok.bind(sc.naped);
  sc.naped.krok = (...a) => { const w = krokPrawdziwy(...a); w.duch = duch; return w; };
  const L = await licznikOgnia();
  const b = wrog(sc, 3000), g = sc.gracz;
  kroki(sc, 8, L.zbierz);
  assert.equal(b.ai.m.celId, g.id);
  assert.ok((L.traf.get(`${b.id}>${g.id}`) || 0) > 0, 'trafia przed skokiem');
  duch = true; L.traf.clear();
  kroki(sc, AI_OKRETOW.pamiec + 1.5, L.zbierz);
  assert.equal(L.traf.get(`${b.id}>${g.id}`) || 0, 0, 'duch nie dostaje trafień');
  assert.equal(b.ai.m.celId, -1, 'odpuścił po pamięci');
  assert.equal(b.ai.m.tryb, TRYB_AI.CZUWA);
  duch = false;
  kroki(sc, 2);
  assert.equal(b.ai.m.celId, g.id, 'po wyjściu ze skoku znów cel');
});

test('migawka: strona i stan AI do lustra (także okręt dodany w biegu)', BEZ, async () => {
  const { zbierzKrok, zastosujKrok } = await import('../src/okrety-szkielet/migawka.js');
  const sc = await scenaAi('atlas', ['bellator']);
  const lu = await scenaAi('atlas', ['bellator'], { lustro: true });
  const p = sc.gracz.model.ramaM.o, m = { x: p[0] + 4000, y: p[1], z: p[2], kurs: Math.PI, strona: 'piraci', ai: true };
  sc.dodajOkret('iron-skull', m); lu.dodajOkret('iron-skull', m);
  kroki(sc, 2);
  zastosujKrok(lu, zbierzKrok(sc, 0));
  assert.deepEqual(lu.okrety.map((o) => o.strona), ['gracz', 'piraci', 'piraci']);
  const s = lu.okrety[2].aiStan, A = sc.okrety[2].ai;
  assert.ok(s.wl && s.tryb === A.m.tryb && s.cel === sc.gracz.id && Math.abs(s.odl - A.m.odl) < 1e-6);
  assert.ok(!lu.okrety[1].aiStan.wl, 'kukła bierna');
  assert.equal(lu.okrety[2].strzalyLicz, sc.okrety[2].strzalyLicz, 'wystrzały okrętu w lustrze');
});

test('strona: miejsce przed dziobem, odczyt AI z lustra, linia HUD (czyste)', async () => {
  const { miejscePrzedDziobem, liniaAi, stanOkretowAi, PRZELACZNIK_KUKIEL, PRZELACZNIK_CELNOSCI, PRZELACZNIK_AGRESJI } = await import('../src/gra/ai/stanAi.js');
  const R = [0, -1, 0, 1, 0, 0, 0, 0, 1];      // dziób na +Y
  const m = miejscePrzedDziobem(R, [100, 200, 5], 500, 4000, 0, 50);
  assert.ok(Math.abs(m.x - 100) < 1e-9 && Math.abs(m.y - 4700) < 1e-9 && m.z === 55);
  assert.ok(Math.abs(m.kurs + Math.PI / 2) < 1e-9, 'dziobem do gracza');
  const ok = (id, strona, wl, cel) => ({ id, strona, d: { klucz: 'bellator' }, dzialajacy: true, aiStan: { wl, tryb: 3, cel, odl: 1800 }, model: { bodies: [{ pos: { x: 0, y: 0, z: 0 } }] } });
  const fiz = { okrety: [ok(1, 'gracz', false, -1), ok(2, 'piraci', true, 1), ok(3, 'piraci', true, -1)] };
  fiz.gracz = fiz.okrety[0];
  assert.match(liniaAi(fiz), /wrogów 2 \(w walce 1\)/);
  assert.equal(stanOkretowAi(fiz)[1].tryb, 'trzyma dystans');
  for (const P of [PRZELACZNIK_KUKIEL, PRZELACZNIK_CELNOSCI, PRZELACZNIK_AGRESJI]) assert.ok(P.opcje.some((o) => o.wartosc === P.domyslna), P.id);
});
