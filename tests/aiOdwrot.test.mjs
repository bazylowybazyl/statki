// Nowa gra — OKRĘT BEZ TARCZY (`src/okrety-szkielet/ai/mozg.js`; decyzja użytkownika 2026-12-17: „uciekanie statków, jak nie
// mają tarczy, jest nużące”): zwykły i agresywny walczy dalej; ODWRÓT NA ODBUDOWĘ TARCZY ma tylko ostrożny: okręt z pękniętą / słabą tarczą odchodzi poza zasięg dział
// celu, wraca po odbudowie (cykl przy zasięgach ×4); histereza bez pętli na progu; bez tarcz (przełącznik wył.) i przy
// niskim kadłubie — bez odwrotu (walczy do wraku); wrak nie wraca; kula planety na drodze odwrotu omijana. Liczby cyklu
// wypisuje `t.diagnostic`. Dane okrętów z `assets/statki-szkielet/` (bez plików — testy pominięte).
// node --test tests/aiOdwrot.test.mjs
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi, odleglosc } from './helpers/aiScena.mjs';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };
const NASTAWY_X4 = { zasiegDzial: 4, zasiegRakiet: 2, predkosc: 'zZasiegiem' };

function wrog(sc, odl = 6000, model = 'bellator') {
  const p = sc.gracz.model.ramaM.o;
  const id = sc.dodajOkret(model, { x: p[0] + odl, y: p[1], z: p[2], kurs: Math.PI, strona: 'piraci', ai: true });
  return sc.okrety.find((o) => o.id === id);
}
/** Scena: gracz Atlas bierny, tarcze wł., zasięgi ×4 (nastawy wprost — jak przełączniki gry). */
async function scena(o = {}) {
  const sc = await scenaAi('atlas', []);
  sc.walka.ustawNastawy(NASTAWY_X4);
  sc.ustawTarcze(o.tarcze !== false);
  sc.ai.rozkaz('ustawienia', { agresja: o.agresja || 'niska' });     // odwrót ma tylko „ostrożny”
  return sc;
}
const sekundy = (sc, s, co) => { for (let k = 0, n = Math.round(s * 60); k < n; k++) { sc.krok(); if (co && co(sc, k) === true) return k / 60; } return null; };

test('odwrót i powrót przy zasięgach ×4: tarcza 10% → odchodzi poza zasięg dział gracza, wraca po odbudowie (jeden cykl)', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async (t) => {
  const { TRYB_AI, zasiegDzialCelu } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scena();
  const b = wrog(sc, 9000), g = sc.gracz, M = b.ai.m;
  sekundy(sc, 25);
  const ideal = M.idealny, d0 = odleglosc(b, g).d;
  assert.ok([TRYB_AI.TRZYMA, TRYB_AI.PODEJSCIE].includes(M.tryb), `walczy (tryb ${M.tryb})`);
  const T = b.tarcza;
  assert.ok(T && T.blokuje(), 'tarcza wroga aktywna');
  const zasiegGracza = zasiegDzialCelu(sc.walka, g);
  // tarcza pęknięta do 10% (jak po salwie): zegar odbudowy od nowa
  T.val = 0.1 * T.max; T.zegar = T.opoznienie;
  const t0 = sc.czas;
  let tOdwrot = null, tPoza = null, tPowrot = null, tWalka = null, maks = 0, zmian = 0, ost = M.tryb, minHp = 1;
  sekundy(sc, 70, (s) => {
    const o = odleglosc(b, g).d, tt = s.czas - t0;
    if (M.tryb !== ost) { zmian++; ost = M.tryb; }
    if (tOdwrot === null && M.tryb === TRYB_AI.ODWROT) tOdwrot = tt;
    if (tOdwrot !== null && tPoza === null && o > zasiegGracza + b.d.promien) tPoza = tt;
    if (tOdwrot !== null && tPowrot === null && M.tryb !== TRYB_AI.ODWROT) tPowrot = tt;
    if (tPowrot !== null && tWalka === null && o < ideal * 1.3) tWalka = tt;
    maks = Math.max(maks, o); minHp = Math.min(minHp, T.val / T.max);
    return tWalka !== null;
  });
  t.diagnostic(`wzrok ${M.wzrok.toFixed(0)} j.; dystans bojowy ${ideal.toFixed(0)} j. (przed: ${d0.toFixed(0)}), zasięg dział gracza ${zasiegGracza.toFixed(0)} j., odwrót do ${M.odwrotDystans || '—'}; odwrót po ${tOdwrot?.toFixed(2)} s, poza zasięgiem dział gracza po ${tPoza?.toFixed(1)} s, najdalej ${maks.toFixed(0)} j., powrót od ${tPowrot?.toFixed(1)} s (tarcza ${(T.val / T.max * 100).toFixed(0)}%), znów w walce po ${tWalka?.toFixed(1)} s`);
  assert.ok(tOdwrot !== null && tOdwrot < 0.5, `odwrót od razu (${tOdwrot})`);
  assert.ok(tPoza !== null, `wychodzi poza zasięg dział gracza (najdalej ${maks.toFixed(0)}, zasięg ${zasiegGracza})`);
  assert.ok(maks < (zasiegGracza + b.d.promien + g.d.promien) * 1.3, `nie ucieka dalej niż trzeba (${maks.toFixed(0)} j.)`);
  assert.ok(b.ai.m.celId === g.id, 'trzyma cel w odwrocie');
  assert.ok(tPowrot !== null, 'wraca po odbudowie tarczy');
  assert.ok(T.val / T.max >= 0.84, 'wraca od progu powrotu (85% — ostrożny)');
  assert.ok(tWalka !== null, 'znów w walce');
  assert.equal(M.powrotWzrok, 0, 'po powrocie w zasięg wzroku kończy się podtrzymanie kontaktu');
  assert.ok(zmian <= 4, `bez pętli na progu: zmian trybu ${zmian}`);
});

test('histereza: między progiem odejścia a powrotu tryb się nie zmienia (45% → 85%)', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scena();
  const b = wrog(sc, 9000), M = b.ai.m;
  sekundy(sc, 20);
  const T = b.tarcza;
  T.odbudowa = 0;                         // HP stoi — liczy się tylko próg
  T.val = 0.5 * T.max;
  assert.equal(sekundy(sc, 3, () => M.tryb === TRYB_AI.ODWROT), null, '50% — bez odwrotu');
  T.val = 0.2 * T.max;
  assert.ok(sekundy(sc, 1, () => M.tryb === TRYB_AI.ODWROT) !== null, '20% — odwrót');
  T.val = 0.5 * T.max;
  assert.equal(sekundy(sc, 4, () => M.tryb !== TRYB_AI.ODWROT), null, '50% w odwrocie — dalej odwrót (bez powrotu przed 85%)');
  T.val = 0.9 * T.max;
  assert.ok(sekundy(sc, 1, () => M.tryb !== TRYB_AI.ODWROT) !== null, '90% — powrót');
});

test('bez odwrotu: tarcze wyłączone (przełącznik) i niski kadłub — walczy do wraku jak dotąd', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scena({ tarcze: false });
  const b = wrog(sc, 9000), M = b.ai.m;
  sekundy(sc, 20);
  if (b.tarcza) { b.tarcza.val = 0; }
  // kadłub nisko (kondycja ~0,1 < progu 0,3 osobowości) — odwrót z kadłuba wyłączony (`odwrotKadlub`)
  b.glowneZerwane = Math.floor(b.glowne * 0.45);
  assert.equal(sekundy(sc, 4, () => M.tryb === TRYB_AI.ODWROT), null, 'bez tarcz — bez odwrotu');
  // tarcze wł. w biegu, tarcza pełna, kadłub dalej nisko — bez odwrotu (tylko tarcza decyduje)
  if (b.tarcza) { b.tarcza.val = b.tarcza.max; }
  sc.ustawTarcze(true);
  sekundy(sc, 1);
  assert.equal(sekundy(sc, 3, () => M.tryb === TRYB_AI.ODWROT), null, 'niski kadłub przy pełnej tarczy — bez odwrotu');
  // w odwrocie przełącznik tarcz wył. — okręt wraca do walki (tarcza „nie istnieje”)
  b.tarcza.odbudowa = 0; b.tarcza.val = 0.1 * b.tarcza.max;
  assert.ok(sekundy(sc, 1, () => M.tryb === TRYB_AI.ODWROT) !== null, 'odwrót przy słabej tarczy');
  sc.ustawTarcze(false);
  assert.ok(sekundy(sc, 1, () => M.tryb !== TRYB_AI.ODWROT) !== null, 'tarcze wył. — koniec odwrotu');
});

test('wrak w odwrocie nie wraca: milknie i dryfuje', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const sc = await scena();
  const b = wrog(sc, 9000), M = b.ai.m;
  sekundy(sc, 20);
  const T = b.tarcza;
  T.odbudowa = 0; T.val = 0.05 * T.max;
  sekundy(sc, 2);
  assert.equal(M.tryb, TRYB_AI.ODWROT);
  b.dzialajacy = false; b.wrakPowod = 'test';
  sekundy(sc, 1);
  assert.equal(M.tryb, TRYB_AI.WRAK);
  T.val = T.max;
  sekundy(sc, 3);
  assert.equal(M.tryb, TRYB_AI.WRAK, 'wrak z pełną tarczą nie wraca');
  assert.equal(b.ai.zam.aktywny, false);
});

test('odwrót omija kulę planety na drodze (płyta ringu + zapas)', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const sc = await scena();
  sc.naped = utworzNapedSceny(sc);
  const b = wrog(sc, 9000), g = sc.gracz, M = b.ai.m;
  sekundy(sc, 22);
  const T = b.tarcza;
  // kula za wrogiem na linii gracz → wróg (droga odwrotu): R 1000, płyta ringu do 2200
  const p = g.model.ramaM.o, q = b.model.bodies[0].pos;
  const dx = q.x - p[0], dy = q.y - p[1], l = Math.hypot(dx, dy);
  const kula = { id: 'test', x: q.x + dx / l * 4200, y: q.y + dy / l * 4200, z: 0, R: 1000, atm: 100, ring: 2200, rOmin: 4200 };
  sc.naped.ustawKule([kula]);
  T.odbudowa = 0; T.val = 0.05 * T.max;
  let min = Infinity, odw = false;
  sekundy(sc, 30, () => { const r = b.model.bodies[0].pos; min = Math.min(min, Math.hypot(r.x - kula.x, r.y - kula.y)); if (M.tryb === TRYB_AI.ODWROT) odw = true; });
  assert.ok(odw, 'odwrót');
  assert.ok(min > kula.ring + b.d.promien * 0.5, `nie wchodzi w płytę ringu (najbliżej ${min.toFixed(0)} j., płyta ${kula.ring})`);
});

test('bez tarczy walczy dalej (zwykły i agresywny): trzyma swój dystans i strzela, nie ucieka', BEZ, async () => {
  const { TRYB_AI } = await import('../src/okrety-szkielet/ai/mozg.js');
  for (const agresja of ['srednia', 'wysoka']) {
    const sc = await scena({ agresja });
    const b = wrog(sc, 9000), g = sc.gracz, M = b.ai.m;
    sekundy(sc, 25);
    const d0 = odleglosc(b, g).d, T = b.tarcza;
    T.odbudowa = 0; T.val = 0;
    let odw = 0, ogien = 0, n = 0, maks = 0;
    sekundy(sc, 20, () => { n++; if (M.tryb === TRYB_AI.ODWROT) odw++; if (b.walkaStan?.ogien?.some?.((v) => v) || M.seria) ogien++; maks = Math.max(maks, odleglosc(b, g).d); });
    assert.equal(odw, 0, `${agresja}: bez odwrotu`);
    assert.ok(maks < Math.max(d0, M.idealny) * 1.25, `${agresja}: zostaje na dystansie bojowym (${maks.toFixed(0)} j., przed ${d0.toFixed(0)}, dystans ${M.idealny.toFixed(0)})`);
    assert.ok(ogien > n * 0.4, `${agresja}: strzela dalej (${ogien} z ${n} kroków)`);
  }
  // zmiana agresji w trakcie odwrotu kończy odwrót
  const sc = await scena(), b = wrog(sc, 9000), M = b.ai.m;
  sekundy(sc, 20); b.tarcza.odbudowa = 0; b.tarcza.val = 0; sekundy(sc, 1);
  assert.equal(M.tryb, TRYB_AI.ODWROT);
  sc.ai.rozkaz('ustawienia', { agresja: 'srednia' }); sekundy(sc, 0.5);
  assert.notEqual(M.tryb, TRYB_AI.ODWROT, 'zwykły wraca do walki od razu');
});
