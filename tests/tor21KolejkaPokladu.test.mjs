// Kolejka na lewym pokładzie (`src/okrety-szkielet/naped/kolejkaPokladu.js`): statki na swojej szynie, platforma gracza z windy, prawo przejazdu i zapowiedź czekania.
// PORT i M1…M5, losowe przebiegi. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 7, 8 i 16.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { POKLAD_LEWY, utworzLewa21 } from '../src/game/ringStocznia/lewa21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { KOLEJKA_POKLADU as Q, czasJazdy, klapyWindy, pomostWindy, utworzKolejkePokladu } from '../src/okrety-szkielet/naped/kolejkaPokladu.js';
import { POL_STATKU, PRAWO_PRZEJAZDU, prawoPrzejazdu } from '../src/okrety-szkielet/naped/kolejkaToru.js';
import { TESTY_DLUGIE } from './helpers/dlugie.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DT = 1 / 60, M = wymiaryStoczni(undefined, 'C'), o = planOrbity21({ R: 6371000, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita; ustawPrzerwe21(o);
const L = utworzLewa21(o), ODCINKI = L.odcinki, los0 = (r) => () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
const REPUTACJE = [-30, 0, 25, 60], ZESTAW = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url)));

test('krok kolejki nie tworzy obiektów', async () => {
  const K = utworzKolejkePokladu(ODCINKI[2], {}), krok = () => K.krok(DT, 100), n = 20000; for (let i = 0; i < 40000; i++) krok();
  const bajty = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 24, { warm: () => { for (let i = 0; i < 20000; i++) krok(); } }); assert.ok(bajty / n < 24, `${(bajty / n).toFixed(1)} B na krok`);
});

// AGENT: pełne 500 przebiegów na odcinek liczy się ok. 15 s, więc idą z HULLFALL_TESTY_DLUGIE=1; w zwykłym zestawie po 60.
const ILE = TESTY_DLUGIE ? 500 : 60;
for (const q of ODCINKI) test(`${q.id}, ${ILE} losowych przebiegów: nikt nie stoi w miejscu, nikt w nikogo nie wjeżdża, czekanie do minuty, zapowiedź co do 5 s, platforma w 16 s`, () => {
  const los = los0(q.nr * 7919 + 1), s0 = q.nr * 1e8; let najC = 0, najP = 0, blad = 0, bladP = 0, odstep = 1e9, stoi = 0, starty = 0;
  for (let pr = 0; pr < ILE; pr++) {
    const pol = [945, 925, 282, 153][pr % 4], K = utworzKolejkePokladu(q, { s0, pol, ziarno: 1 + Math.floor(los() * 1000) }); let t = 0, start = 0, byl = null;
    const krok = (tyl = Infinity) => {
      K.krok(DT, 3000, tyl); t += DT; const l = K.lista; let przod = null;
      for (let i = 0; i < l.length; i++) { const e = l[i]; if (e.faza === 'jedzie') { if (e.nr !== byl && (byl === null || e.nr > byl)) { byl = e.nr; start = t; starty++; } } if (przod) odstep = Math.min(odstep, przod.s - przod.pol - e.s - e.pol); przod = e; assert.ok(e.s >= s0 + q.winda2 - 1 && e.y === POKLAD_LEWY.kolejka); }
      stoi = Math.max(stoi, t - start);
    };
    const czekaj = (s) => { const kres = t + s; while (t < kres) krok(); };
    /** Zamówienie w losowym miejscu odcinka: zapowiedź przed nim i po nim, potem prawdziwy czas. */
    const zamow = () => {
      const P = prawoPrzejazdu({ wojskowy: los() < .5, reputacja: REPUTACJE[Math.floor(los() * 4)] }), slot = s0 + q.slot0 + (q.slot1 - q.slot0) * los(), n = K.zapowiedz(P), e0 = K.czasDoWolnej(n), p0 = K.czasPlatformy(slot), nowa = !K.pustaPlatforma(); K.zamow(P, slot);
      assert.equal(K.miejsce(), n); assert.ok(n <= P.przed && (P.przed > 0 || n === 0)); assert.ok(Math.abs(K.czasDoWolnej() - e0) < .02); const t0 = t; let w = -1, g = -1, bylo = n;
      while (t - t0 < 120 && (w < 0 || g < 0)) { krok(); assert.ok(K.miejsce() <= bylo); bylo = K.miejsce(); if (w < 0 && K.wolna()) w = t - t0; if (g < 0 && K.gotowa()) g = t - t0; }
      assert.ok(w >= 0 && g >= 0, 'droga się zwalnia, a platforma dojeżdża'); assert.equal(K.gracza().s, slot); assert.equal(K.gracza().y, POKLAD_LEWY.szyna); najC = Math.max(najC, w); blad = Math.max(blad, Math.abs(w - e0)); if (nowa) { najP = Math.max(najP, g); bladP = Math.max(bladP, Math.abs(g - p0)); }
      return slot;
    };
    czekaj(los() * 60); let slot = zamow();
    if (los() < .5) { K.zwolnij(); assert.equal(K.gracza(), null); czekaj(los() * 25); slot = zamow(); }
    czekaj(los() * 40); assert.ok(K.wolna() && K.gotowa(), 'wolna droga gracza nie przepada, choć ruch idzie dalej swoją szyną'); K.ruszyla();
    for (let i = 0, s = slot; i < 1500; i++) { s += 25; krok(s < s0 + q.stopa ? s - pol : Infinity); } czekaj(20 + los() * 20);
    if (los() < .3) zamow();
  }
  assert.ok(odstep > Q.luz - 1, `najmniejszy odstęp ${odstep.toFixed(0)} m`); assert.ok(najC <= PRAWO_PRZEJAZDU.najdluzej, `czekanie ${najC.toFixed(1)} s`); assert.ok(najP <= 16, `platforma po ${najP.toFixed(1)} s`);
  assert.ok(blad < 5 && bladP < 1, `zapowiedź myli się o ${blad.toFixed(1)} s, platforma o ${bladP.toFixed(1)}`); assert.ok(stoi < 60, `nikt nie rusza przez ${stoi.toFixed(0)} s`); assert.ok(starty > ILE * 8);
});

test('czekanie według reputacji: sojusznik i życzliwa krótko, wojskowy od życzliwej od razu, nieprzychylna najwyżej 53 s', () => {
  for (const q of ODCINKI) for (const [rep, wojskowy, maks] of [[60, 0, 13.5], [25, 0, 21.5], [0, 0, 45.5], [0, 1, 45.5], [-30, 0, 53.5], [25, 1, 5.2], [60, 1, 5.2]]) for (let k = 0; k < 6; k++) {
    const K = utworzKolejkePokladu(q, { ziarno: 1 + 5 * k }); for (let i = 0; i < 700 + 433 * k; i++) K.krok(DT, 0); K.zamow(prawoPrzejazdu({ reputacja: rep, wojskowy }), q.slot0); let t = 0; while (!K.wolna() && t < 90) { K.krok(DT, 0); t += DT; } assert.ok(t <= maks, `${q.id}, reputacja ${rep}${wojskowy ? ', wojskowy' : ''}: ${t.toFixed(1)} s`);
  }
});

test('statki stoją na swojej szynie, jadą w dół własnym zjazdem i znikają dopiero za wrotami, a platforma wyjeżdża spod pokładu', () => {
  const szyna = ZESTAW.czesci['lacznica-szyna'].poziomy[0].prostokat, plyta = (n) => ZESTAW.czesci['platforma-' + n].poziomy[0].prostokat, w = { z: 0, kat: 0 };
  for (const [n, p] of Object.entries(POL_STATKU)) { assert.ok(Math.abs(ZESTAW.czesci['platforma-' + n].polowa - p) < 1); assert.ok(plyta(n)[2] - szyna[5] > 5 && plyta(n)[2] - szyna[5] < 25, `${n} płynie tuż nad małą szyną`); }
  for (const q of ODCINKI) {
    const K = utworzKolejkePokladu(q, { ziarno: 3 }); let nizej = 0, znikl = 0; const byly = new Map();
    for (let i = 0; i < 100 * 60; i++) {
      K.krok(DT, 0); const teraz = new Map();
      for (const e of K.lista) { K.poza(e, w); teraz.set(e.nr, [w.z, e.s, e.faza]); if (e.faza === 'dojazd') assert.ok(Math.abs(w.z - POKLAD_LEWY.zKolejki) < 1e-9 && w.kat === 0); if (e.faza === 'winda') assert.ok(w.z <= POKLAD_LEWY.zKolejki + 1e-9 && Math.abs(e.s - q.winda2) < 1e-6); const b = byly.get(e.nr); if (b && e.faza === 'jedzie') { assert.ok(w.z <= b[0] + 1e-9); nizej = Math.min(nizej, w.z); } }
      for (const [nr, b] of byly) if (!teraz.has(nr)) { znikl++; assert.ok(b[2] === 'jedzie' && b[0] < -3580, `statek zniknął na z ${b[0]}`); } byly.clear(); for (const [k, v] of teraz) byly.set(k, v);
    }
    assert.ok(znikl >= 6 && nizej < -3580, `${q.id}: ${znikl}`);
    // na długim odcinku zawsze ktoś jedzie w stronę czoła
    if (q.stale > 5) { let ruch = 0; for (let i = 0; i < 3000; i++) { K.krok(DT, 0); if (K.lista.some((e) => e.faza === 'dojazd' && e.v > 200)) ruch++; } assert.ok(ruch > 2000, `${q.id}: ruch przez ${(ruch / 30).toFixed(0)}% czasu`); }
  }
  assert.deepEqual([klapyWindy(0), pomostWindy(0), klapyWindy(1), pomostWindy(1), pomostWindy(Q.klapa / (Q.klapa + Q.pomost))], [0, 0, 1, 1, 0], 'najpierw klapy, potem pomost');
});

test('winda i platforma: staje co do centymetra, po rezygnacji wraca do windy i chowa się, a zamówiona w drodze zawraca', () => {
  const q = ODCINKI[2], P = prawoPrzejazdu({ reputacja: 60, wojskowy: 1 }), K = utworzKolejkePokladu(q, { pol: 153 }), idz = (s) => { for (let i = 0; i < s * 60; i++) K.krok(DT, 0); }, w = { z: 0, kat: 0 };
  idz(5); const e = K.zamow(P, q.slot1); assert.equal(e.s, q.windy[1], 'wyjeżdża najbliższą windą'); K.poza(e, w); assert.ok(w.z < -1090); let z0 = w.z; for (let i = 0; i < 6.8 * 60; i++) { K.krok(DT, 0); K.poza(e, w); assert.ok(w.z >= z0 - 1e-9 && w.z - z0 < 8); z0 = w.z; if (w.z < -1) assert.ok(e.s === q.windy[1], 'nie rusza, zanim stanie na szynie'); }
  assert.equal(z0, 0); idz(10); assert.ok(K.gotowa() && K.winda.w === 1);
  K.zwolnij(); assert.ok(!K.gracza() && K.pustaPlatforma() === e); idz(4); assert.equal(K.zamow(P, q.slot1), e); assert.ok(K.gracza() === e && !K.pustaPlatforma()); idz(12); assert.ok(K.gotowa());
  K.zwolnij(); idz(25); assert.ok(!K.pustaPlatforma() && K.winda.w === 0); const f = K.zamow(P, q.slot0); assert.equal(f.s, q.windy[0]); idz(20); assert.ok(K.gotowa()); K.ruszyla(); assert.equal(K.gracza(), null); idz(12); assert.equal(K.winda.w, 0, 'pusta winda zamyka się po odjeździe');
  // daleko od odcinka kolejki nie ma, a po powrocie statki stoją od razu
  K.krok(DT, Q.zasieg + 1); assert.ok(!K.czynna && K.lista.length === 0); K.krok(DT, 0); assert.equal(K.lista.length, q.stale); assert.ok(Math.abs(czasJazdy(8000, 0, Q.vPlatformy, Q.aPlatformy, .05) - 8.9) < .6);
  K.naMiejscu(q.slot0); assert.ok(K.gotowa() && K.wolna()); K.krok(DT, 0); assert.ok(K.gotowa() && K.wolna());
});
