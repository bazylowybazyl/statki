// Nowa gra — TARCZE W RDZENIU (`src/okrety-szkielet/tarcze/`, wpięcie w `walka/walka.js`): kształt 3D otulający
// kadłub, blokowanie ostrzału z góry / z dołu / z boków / pod skosem, pocisk z wnętrza własnego pola nie jest łapany,
// stany i odbudowa, wyłączenie i wrak, przebicie (dziura, przelot do kadłuba, zamknięcie), taran bez zmian, migawka
// do lustra, brak alokacji w kroku tarczy i teście odcinka, liczby tarcz z dawnych tabel. Dane okrętów z
// `assets/statki-szkielet/` (bez plików — testy pominięte).
// node --test tests/tarczeRdzen.test.mjs
import test from 'node:test';
import { ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { untilSteady, allocatedBytes } from './helpers/alokacje.mjs';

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
  for (const k of new Set([gracz, ...kukly].filter(Boolean))) modele[k] = await daneModelu(k);
  return new ScenaSzkieletu(modele, { gracz, kukly, ...OPCJE, ...o });
}
/** Pocisk w puli walki (jak `_strzal`): pozycja, prędkość, broń, strzelec. */
async function pocisk(sc, p, v, bronId = 'railgun_mk2', strzelec = -1) {
  const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const W = sc.walka, j = W.n++;
  W.px[j] = p[0]; W.py[j] = p[1]; W.pz[j] = p[2]; W.vx[j] = v[0]; W.vy[j] = v[1]; W.vz[j] = v[2];
  W.wiek[j] = 0; W.zycie[j] = 5; W.bron[j] = indeksBroni(bronId); W.rodzaj[j] = 0; W.strzelec[j] = strzelec; W.mocObj[j] = -1; W.serial[j] = W.nastSerial++; W.rak[j] = -1;
  return j;
}
/** Kroki do końca lotu pocisków (najwyżej n); zwraca zdarzenia: pole (okręt, punkt ramy M), kadłub. */
function lec(sc, n = 60) {
  const W = sc.walka, pole = [], kadlub = [];
  for (let i = 0; i < n && W.n; i++) {
    sc.krok();
    for (let k = 0; k < W.nTarcz; k++) { const o = k * 16; pole.push({ okret: W.tarczeZd[o], p: [W.tarczeZd[o + 1], W.tarczeZd[o + 2], W.tarczeZd[o + 3]], n: [W.tarczeZd[o + 4], W.tarczeZd[o + 5], W.tarczeZd[o + 6]] }); }
    for (let k = 0; k < W.nTrafien; k++) kadlub.push(W.trafienia[k * ZD_TRAF + 10]);
  }
  return { pole, kadlub };
}
/** Bellator sam (kukła działająca) z tarczą włączoną, po rozruchu pola. */
async function bellatorZTarcza() {
  const sc = await scena(null, ['bellator']);
  sc.ustawTarcze(true);
  for (let i = 0; i < 40; i++) sc.krok();
  return sc;
}

test('liczby tarcz z dawnych tabel (Atlas — encja gracza i katalog, pancerniki — szablony, frachtowiec bez tarczy)', async () => {
  const { TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const { SUPPORT_SHIP_TEMPLATES } = await import('../src/data/ships.js');
  const enc = readFileSync('src/game/shipEntity.js', 'utf8');
  const m = /shield:\s*\{\s*max:\s*(\d+),\s*val:\s*\d+,\s*regenRate:\s*(\d+),\s*regenDelay:\s*([\d.]+)/.exec(enc);
  assert.ok(m, 'tarcza encji gracza w shipEntity.js');
  assert.deepEqual([TARCZE_MODELI.atlas.max, TARCZE_MODELI.atlas.odbudowa, TARCZE_MODELI.atlas.opoznienie], [+m[1], +m[2], +m[3]]);
  const kat = readFileSync('src/data/playerHullCatalog.js', 'utf8');
  const atlasKat = kat.slice(kat.indexOf("atlas: {"), kat.indexOf("atlas: {") + 1200);
  assert.ok(/hardness:\s*2\.5/.test(atlasKat), 'twardość Atlasa 2,5 w katalogu');
  assert.equal(TARCZE_MODELI.atlas.twardosc, 2.5);
  for (const [k, t] of [['bellator', 'battleship'], ['iron-skull', 'pirate_battleship'], ['custos', 'frigate_pd'], ['hasta', 'destroyer'],
    ['pancernik-tn', 'battleship'], ['niszczyciel-tn', 'destroyer'], ['fregata-tn', 'frigate_pd']]) {
    const s = SUPPORT_SHIP_TEMPLATES[t].shield;
    assert.deepEqual([TARCZE_MODELI[k].max, TARCZE_MODELI[k].odbudowa, TARCZE_MODELI[k].opoznienie], [s.max, s.regenRate, s.regenDelay], k);
  }
  assert.equal(TARCZE_MODELI.frachtowiec, null);
});

test('gra używa wzmocnionej tarczy w dawnym wyglądzie', async () => {
  const { TARCZE_GRY } = await import('../src/gra/tarcze/przelaczniki.js');
  assert.deepEqual(TARCZE_GRY, { wzmocnione: true, wyglad: 'dawny' });
});

test('wzmocnione tarcze: przełączanie zachowuje stan, obejmuje obie strony i przeżywa reset', BEZ, async () => {
  const sc = await scena('atlas', ['bellator', 'frachtowiec']);
  sc.ustawTarcze(true);
  for (let i = 0; i < 60; i++) sc.krok();
  const T = sc.gracz.tarcza, B = sc.kukly[0].tarcza;
  const p = T.K.srodki;
  T.trafienie(p[0], p[1], p[2], 4500, 2);
  const zegar = T.zegar;
  sc.ustawTarcze(true, true);
  assert.deepEqual([T.max, T.val, T.odbudowa, T.zegar], [36000, 27000, 600, zegar]);
  assert.ok(T.blokuje(), 'bez ponownego rozruchu');
  assert.deepEqual([B.max, B.val, B.odbudowa], [14400, 14400, 640]);
  assert.equal(sc.kukly[1].tarcza, null);
  sc.ustawTarcze(true);
  assert.deepEqual([T.max, T.val, T.odbudowa, T.zegar], [18000, 13500, 150, zegar]);
  sc.ustawTarcze(true, true);
  sc.reset();
  sc.krok();
  assert.equal(sc.gracz.tarcza.max, 36000);
  assert.equal(sc.kukly[0].tarcza.max, 14400);
  const id = sc.dodajOkret('bellator', { x: 9000, y: 0, z: 0, kurs: 0 });
  sc.krok();
  assert.equal(sc.okrety.find(ok => ok.id === id).tarcza.max, 14400);
});

test('wzmocnienie opóźnia przebicie, pozwala przebić pole i nie zamyka dziury po zmianie wariantu', BEZ, async () => {
  const { TarczaOkretu, TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const ok = { d: await daneModelu('atlas') };
  const zwykla = new TarczaOkretu(ok, TARCZE_MODELI.atlas);
  const mocna = new TarczaOkretu(ok, TARCZE_MODELI.atlas, true);
  const p = zwykla.K.srodki;
  for (const T of [zwykla, mocna]) {
    for (let i = 0; i < 60; i++) T.krok(1 / 60, true);
    for (let i = 0; i < 20; i++) T.trafienie(p[0], p[1], p[2], 450, 2);
    for (let i = 0; i < 90; i++) T.krok(1 / 60, true);
  }
  assert.ok(zwykla.nDziur > 0);
  assert.equal(mocna.nDziur, 0);
  for (let i = 0; i < 60; i++) mocna.krok(1 / 60, true);
  assert.ok(mocna.nDziur > 0);
  const dziury = mocna.dziury.slice();
  mocna.ustawWzmocnienie(false);
  assert.deepEqual(mocna.dziury, dziury);
});

test('wzmocniony Atlas po pęknięciu wraca do blokowania po ok. 14,6 s, w postawie V po ok. 6,2 s', BEZ, async () => {
  const { TarczaOkretu, TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const ok = { d: await daneModelu('atlas') };
  for (const hz of [60, 120]) for (const postawa of [false, true]) {
    const T = new TarczaOkretu(ok, TARCZE_MODELI.atlas, true);
    T.postawa = postawa;
    for (let i = 0; i < hz; i++) T.krok(1 / hz, true);
    const p = T.K.srodki;
    T.trafienie(p[0], p[1], p[2], T.max * 2, 2);
    assert.equal(T.val, 0);
    let kroki = 0;
    while (!T.blokuje() && kroki < 20 * hz) { T.krok(1 / hz, true); kroki++; }
    assert.ok(Math.abs(kroki / hz - (postawa ? 6.15 : 14.62)) < 0.06, `${hz} Hz, V=${postawa}, powrót po ${kroki / hz} s`);
  }
});

test('kształt: każdy punkt kadłuba z mapy wysokości wewnątrz pola z zapasem, budowa deterministyczna', BEZ, async () => {
  const { ksztaltTarczy, wewnatrz, polePunktu } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  for (const k of ['atlas', 'bellator', 'iron-skull', 'custos', 'hasta', 'pancernik-tn', 'niszczyciel-tn', 'fregata-tn']) {
    const d = await daneModelu(k), K = ksztaltTarczy(d), m = d.mapa;
    let poza = 0, n = 0;
    for (let y = 0; y < m.H; y += 2) for (let x = 0; x < m.W; x += 2) {
      const c = y * m.W + x;
      if (!Number.isFinite(m.top[c])) continue;
      const px = m.x0 + (x + 0.5) * m.cell, py = m.y0 + (y + 0.5) * m.cell;
      for (const z of [m.top[c], m.bot[c]]) { n++; if (!wewnatrz(K, px, py, z)) poza++; }
    }
    assert.equal(poza, 0, `${k}: ${poza} / ${n} punktów kadłuba poza polem`);
    // ta sama mapa (inny obiekt) → ta sama tablica (worker i lustro liczą z tych samych danych)
    const K2 = ksztaltTarczy({ mapa: { ...d.mapa }, obrys: d.obrys });
    assert.notEqual(K2, K);
    assert.deepEqual(Array.from(K2.r), Array.from(K.r), `${k}: kształt deterministyczny`);
    // pole jest otulające, nie kula: w pionie nad środkiem bliżej niż na dziobie
    assert.ok(K.e[2] < K.e[0] * 0.6, `${k}: spłaszczone w pionie`);
    assert.ok(polePunktu(K, K.c[0], K.c[1], K.c[2] + K.e[2] * 1.5) > 0, 'punkt wysoko nad pokładem — poza polem');
  }
});

test('blokowanie: z góry, z dołu, z obu burt, z dziobu, z rufy i pod skosem — pocisk staje na polu, płyty całe', BEZ, async () => {
  const sc = await bellatorZTarcza();
  const cel = sc.kukly[0], T = cel.tarcza, p = cel.model.bodies[0].pos;
  assert.equal(T.stan, 2, 'pole aktywne po rozruchu'); assert.ok(T.blokuje());
  const { polePunktu } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const kier = { gora: [0, 0, 1], dol: [0, 0, -1], lewa: [0, 1, 0], prawa: [0, -1, 0], dziob: [1, 0, 0], rufa: [-1, 0, 0], skos: [-0.6, -0.6, 0.53], skosDol: [0.5, 0.6, -0.62] };
  for (const [nazwa, k] of Object.entries(kier)) {
    const l = Math.hypot(...k), d = k.map((v) => v / l);
    const hp0 = T.val, oderwane0 = cel.stan.licz.oderwane, zerw0 = cel.zerwLicz;
    await pocisk(sc, [p.x + d[0] * 1200, p.y + d[1] * 1200, p.z + d[2] * 1200], [-d[0] * 3000, -d[1] * 3000, -d[2] * 3000]);
    const r = lec(sc);
    assert.equal(r.pole.length, 1, `${nazwa}: jedno trafienie w pole`);
    assert.equal(r.kadlub.length, 0, `${nazwa}: bez trafienia w kadłub`);
    assert.equal(cel.stan.licz.oderwane, oderwane0, `${nazwa}: płyty całe`); assert.equal(cel.zerwLicz, zerw0, `${nazwa}: belki całe`);
    assert.equal(T.val, hp0 - 10, `${nazwa}: HP tarczy − obrażenia (Tempest 10)`);
    const q = r.pole[0].p;
    assert.ok(Math.abs(polePunktu(T.K, q[0], q[1], q[2])) < 0.01, `${nazwa}: punkt na powierzchni pola`);
    // normalna pola w punkcie patrzy w stronę strzelca
    const nd = r.pole[0].n[0] * d[0] + r.pole[0].n[1] * d[1] + r.pole[0].n[2] * d[2];
    assert.ok(nd > 0.2, `${nazwa}: normalna na zewnątrz (${nd.toFixed(2)})`);
  }
  // rakieta i ciężki pocisk też stają na polu
  for (const id of ['special_yamato_l', 'missile_rack']) {
    await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -2500], id);
    const r = lec(sc);
    assert.equal(r.pole.length, 1, id); assert.equal(r.kadlub.length, 0, id);
  }
});

test('pocisk wystrzelony z wnętrza własnego pola nie jest łapany; wróg w nim trafia kadłub', BEZ, async () => {
  const sc = await bellatorZTarcza();
  const cel = sc.kukly[0], p = cel.model.bodies[0].pos;
  // z wnętrza pola (100 j. nad środkiem, wewnątrz pola, nad pokładem) w górę: wylatuje, pole go nie łapie
  await pocisk(sc, [p.x, p.y, p.z + 100], [0, 0, 3000], 'railgun_mk2', cel.id);
  const r = lec(sc, 20);
  assert.equal(r.pole.length, 0, 'własny pocisk przez własne pole z wnętrza');
  // ten sam punkt startu, w dół (w kadłub): trafia płyty (start wewnątrz pola)
  await pocisk(sc, [p.x, p.y, p.z + 100], [0, 0, -3000]);
  const r2 = lec(sc, 20);
  assert.equal(r2.pole.length, 0); assert.equal(r2.kadlub.length, 1, 'z wnętrza pola — kadłub');
});

test('stany: pęknięcie przy HP 0, odbudowa po przerwie, rozruch przy 20%, gaszenie przełącznikiem i powrót', BEZ, async () => {
  const { STAN_TARCZY: S, TARCZE } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const sc = await bellatorZTarcza();
  const cel = sc.kukly[0], T = cel.tarcza, p = cel.model.bodies[0].pos;
  // salwa Yamato: 16 × 450 = 7200 = całe HP
  for (let i = 0; i < 16; i++) await pocisk(sc, [p.x + (i - 8) * 15, p.y, p.z + 1500], [0, 0, -2500], 'special_yamato_l');
  const r = lec(sc);
  assert.equal(r.pole.length, 16); assert.equal(T.val, 0);
  const tTraf = sc.czas - (T.opoznienie - T.zegar);   // chwila ostatniego trafienia (zegar odbudowy = opóźnienie)
  const stany = [];
  for (let i = 0; i < 30; i++) { sc.krok(); stany.push(T.stan); }
  assert.ok(stany.includes(S.PEKANIE) || T.stan === S.WYL, 'pęknięcie'); assert.equal(T.stan, S.WYL, 'po 0,28 s — wyłączone');
  assert.ok(!T.blokuje());
  // Salwa z góry wyczerpała wspólne HP, więc odsłoniła też spód okrętu.
  await pocisk(sc, [p.x, p.y, p.z - 1500], [0, 0, 3000]);
  assert.equal(lec(sc).kadlub.length, 1, 'po wyczerpaniu tarczy z góry pocisk od dołu trafia kadłub');
  // odbudowa: po opóźnieniu 5,2 s HP rośnie 320/s; rozruch od 20% (1440 HP ≈ 4,5 s ładowania)
  let tRozruch = -1, tAkt = -1, tBlok = -1;
  const t0 = tTraf;
  for (let i = 0; i < 60 * 12 && tAkt < 0; i++) {
    sc.krok();
    if (tRozruch < 0 && T.stan === S.ROZRUCH) tRozruch = sc.czas - t0;
    if (tBlok < 0 && T.blokuje()) tBlok = sc.czas - t0;
    if (T.stan === S.AKTYWNA) tAkt = sc.czas - t0;
  }
  const tOczek = 5.2 + 0.2 * 7200 / 320;
  assert.ok(Math.abs(tRozruch - tOczek) < 0.2, `rozruch po ${tRozruch.toFixed(2)} s (oczekiwane ~${tOczek.toFixed(2)})`);
  assert.ok(tBlok - tRozruch > 0.08 && tBlok - tRozruch < 0.15, 'blokuje od postępu 0,2');
  assert.ok(Math.abs(tAkt - tRozruch - 1 / TARCZE.aktywacja) < 0.05, 'rozruch ~0,55 s');
  // przełącznik: gaszenie (animowane), pocisk przelatuje od razu; powrót — rozruch
  sc.ustawTarcze(false);
  sc.krok();
  assert.equal(T.stan, S.GASZENIE); assert.ok(!T.blokuje(), 'gaszenie nie blokuje');
  for (let i = 0; i < 40; i++) sc.krok();
  assert.equal(T.stan, S.WYL);
  sc.ustawTarcze(true);
  for (let i = 0; i < 50; i++) sc.krok();
  assert.equal(T.stan, S.AKTYWNA);
  // trafienie zeruje zegar odbudowy
  await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -3000]);
  assert.equal(lec(sc).pole.length, 1);
  const v1 = T.val;
  for (let i = 0; i < 60; i++) sc.krok();
  assert.equal(T.val, v1, 'w przerwie < opóźnienia HP nie rośnie');
});

test('wrak nie ma tarczy; rdzeń bez rozkazu — bez pól (przebieg jak przed tarczami)', BEZ, async () => {
  const { STAN_TARCZY: S } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const sc = await bellatorZTarcza();
  const cel = sc.kukly[0], p = cel.model.bodies[0].pos;
  sc.ustawKukly('wraki');
  for (let i = 0; i < 40; i++) sc.krok();
  assert.equal(cel.tarcza.stan, S.WYL);
  await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -3000]);
  const r = lec(sc);
  assert.equal(r.pole.length, 0); assert.equal(r.kadlub.length, 1, 'wrak — trafienie w kadłub');
  // domyślna scena: tarczeWl false — pocisk w kadłub, zero zdarzeń pola
  const sc2 = await scena(null, ['bellator']);
  for (let i = 0; i < 40; i++) sc2.krok();
  const p2 = sc2.kukly[0].model.bodies[0].pos;
  await pocisk(sc2, [p2.x, p2.y, p2.z + 1500], [0, 0, -3000]);
  const r2 = lec(sc2);
  assert.equal(r2.pole.length, 0); assert.equal(r2.kadlub.length, 1);
  assert.equal(sc2.kukly[0].tarcza, undefined, 'bez rozkazu `tarcze` rdzeń nie buduje tarczy ani kształtu');
  // rozkazy automatu i AI (kierowanie ogniem, mózg z odwrotem) też pól nie budują; włączenie tarcz — dopiero wtedy
  const sc3 = await scena('atlas', ['bellator']);
  const atl = sc3.gracz, bel = sc3.kukly[0];
  sc3.ai.rozkaz('wszystkie', true);
  sc3.walka.autoGrup(atl.id, 0b11); sc3.walka.celeWskazane(atl.id, [bel.id]); sc3.walka.salwaRakiet(atl.id);
  for (let i = 0; i < 60; i++) sc3.krok();
  assert.equal(atl.tarcza, undefined); assert.equal(bel.tarcza, undefined);
  assert.equal(sc3.walka.nTarcz, 0);
  sc3.ustawTarcze(true); sc3.krok();
  assert.ok(atl.tarcza && bel.tarcza, 'po rozkazie `tarcze` — tarcze okrętów z tarczą');
});

test('przebicie: skupiony ostrzał robi dziurę, pocisk w dziurze trafia kadłub, dziura zamyka się po ostygnięciu', BEZ, async () => {
  const sc = await bellatorZTarcza();
  const cel = sc.kukly[0], T = cel.tarcza, p = cel.model.bodies[0].pos;
  T.max = T.val = 1e7;                  // HP bez znaczenia — tylko energia binu
  let i = 0;
  while (!T.nDziur && i++ < 200) { await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -2500], 'special_yamato_l'); lec(sc, 40); }
  assert.ok(T.nDziur > 0, `dziura po ${i} ciężkich trafieniach w jeden punkt`);
  assert.ok(i > 1, 'jedno trafienie nie przebija');
  await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -3000]);
  const r = lec(sc);
  assert.equal(r.pole.length, 0, 'dziura — przelot'); assert.equal(r.kadlub.length, 1, 'trafienie w kadłub pod dziurą');
  // obok dziury (dziób) pole dalej trzyma
  const K = T.K;
  await pocisk(sc, [p.x + K.e[0] * 0.6, p.y, p.z + 1500], [0, 0, -3000]);
  assert.equal(lec(sc).pole.length, 1, 'obok dziury — pole');
  for (let k = 0; k < 60 * 12 && T.nDziur; k++) sc.krok();
  assert.equal(T.nDziur, 0, 'dziura zamknięta po ostygnięciu');
});

test('twardość: Atlas (2,5) przebija się trudniej niż Bellator (1)', BEZ, async () => {
  const { TarczaOkretu, TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const ile = async (k) => {
    const d = await daneModelu(k);
    const T = new TarczaOkretu({ d }, TARCZE_MODELI[k]);
    T.max = T.val = 1e9; T.stan = 2; T.postep = 1;
    const c = T.K.c, z = c[2] + T.K.e[2] * 0.9;
    let n = 0;
    while (!T.nDziur && n < 500) { T.trafienie(c[0], c[1], z, 450, 2); T.krok(1 / 60, true); n++; }
    return n;
  };
  const a = await ile('atlas'), b = await ile('bellator');
  assert.ok(a > b, `Atlas ${a} trafień, Bellator ${b}`);
});

test('taran: pole nie zmienia styku okrętów (bit w bit z tarczami i bez)', BEZ, async () => {
  const przebieg = async (wl) => {
    const sc = await scena('atlas', ['bellator']);
    sc.ustawTarcze(wl);
    for (let i = 0; i < 30; i++) sc.krok();
    sc.taranuj(250, 'prawa');
    for (let i = 0; i < 45; i++) sc.krok();
    return sc.okrety.map((ok) => { const b = ok.model.bodies[0]; return [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, ok.zerwLicz]; });
  };
  assert.deepEqual(await przebieg(true), await przebieg(false));
});

test('migawka: stan tarcz, zdarzenia pola i bity dziur trafiają do lustra', BEZ, async () => {
  const { zbierzWalke, zastosujWalke } = await import('../src/okrety-szkielet/walka/migawkaWalki.js');
  const sc = await bellatorZTarcza();
  const lustro = await scena(null, ['bellator'], { lustro: true });
  const cel = sc.kukly[0], T = cel.tarcza, p = cel.model.bodies[0].pos;
  T.max = T.val = 1e7;
  let k = null, zd = 0;
  for (let i = 0; i < 200 && !T.nDziur; i++) {
    await pocisk(sc, [p.x, p.y, p.z + 1500], [0, 0, -2500], 'special_yamato_l');
    for (let s = 0; s < 40 && sc.walka.n; s++) { sc.krok(); k = zbierzWalke(sc); zastosujWalke(lustro, k); zd += lustro.walka.zd.nTarcz; }
  }
  const TL = lustro.kukly[0].tarcza;
  assert.ok(TL, 'tarcza w lustrze');
  assert.equal(lustro.tarczeWl, true);
  assert.deepEqual([TL.val, TL.max, TL.stan, TL.postep, TL.nDziur], [T.val, T.max, T.stan, T.postep, T.nDziur].map((v) => Math.fround(v)));
  assert.deepEqual(Array.from(TL.dziury), Array.from(T.dziury), 'bity dziur');
  assert.ok(zd > 0, 'zdarzenia pola w lustrze');
  // stan kopiowany bez obiektów na tarczę w workerze: kolejny pakiet bez zmiany dziur nie niesie bitów
  sc.krok(); const k2 = zbierzWalke(sc);
  assert.equal(k2.dziury, null);
  assert.ok(k2.tarcze instanceof Float32Array);
});

test('bez alokacji: krok tarczy (stygnięcie, przebicie) i test odcinka pocisku (`wejscieOdcinkaT`)', BEZ, async () => {
  const { TarczaOkretu, TARCZE_MODELI } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const { wejscieOdcinkaT, wejscieOdcinka } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const d = await daneModelu('bellator');
  const T = new TarczaOkretu({ d }, TARCZE_MODELI.bellator);
  T.stan = 2; T.postep = 1; T.max = T.val = 1e9;
  const K = T.K, c = K.c, seg = new Float64Array(7), st = new Int32Array(1);
  // gorące biny (trafienia przed pomiarem — trafienie jest rzadkie, liczy się krok z listą gorących binów)
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; T.trafienie(c[0] + Math.cos(a) * K.e[0] * 0.9, c[1] + Math.sin(a) * K.e[1] * 0.9, c[2], 450, 2); }
  const raz = (i) => {
    const a = (i % 64) / 64 * Math.PI * 2, zz = ((i * 7) % 11 - 5) * 20;
    seg[0] = c[0] + Math.cos(a) * 900; seg[1] = c[1] + Math.sin(a) * 900; seg[2] = c[2] + zz;
    seg[3] = c[0] + Math.cos(a) * 100; seg[4] = c[1] + Math.sin(a) * 100; seg[5] = c[2] + zz * 0.5;
    if (wejscieOdcinkaT(K, seg)) st[0]++;
    if ((i & 63) === 0) T.krok(1 / 60, true);
  };
  for (let i = 0; i < 4000; i++) raz(i);
  const b = await untilSteady(() => allocatedBytes(raz, 2000), (x) => x < 4096, { warm: () => { for (let i = 0; i < 2000; i++) raz(i); } });
  assert.ok(b < 4096, `alokacje ${b} B na 2000 odcinków`);
  assert.ok(st[0] > 0);
  // wariant tablicowy = wygodne API
  seg[0] = c[0]; seg[1] = c[1]; seg[2] = c[2] + 900; seg[3] = c[0]; seg[4] = c[1]; seg[5] = c[2];
  assert.ok(wejscieOdcinkaT(K, seg));
  assert.equal(seg[6], wejscieOdcinka(K, c[0], c[1], c[2] + 900, c[0], c[1], c[2]));
});

test('długi odcinek po skosie nie przechodzi przez pole: marsz w krokach ≤ 0,4 × odstęp długości ŚWIATA (wzorzec gęsty 3 j.)', BEZ, async (t) => {
  const { ksztaltTarczy, wejscieOdcinkaT, wewnatrz, punktPowierzchni, normalnaPola } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const { prng } = await import('../src/okrety-szkielet/stale.js');
  const seg = new Float64Array(7), P = [0, 0, 0], N = [0, 0, 0], wyniki = {};
  for (const k of ['atlas', 'bellator', 'iron-skull']) {
    const K = ksztaltTarczy(await daneModelu(k)), los = prng(77);
    let sprawdzone = 0, zgubione = 0, przesuniete = 0;
    for (let i = 0; i < 20000; i++) {
      // ODCINEK MUSKAJĄCY wzdłuż DŁUGIEJ osi (tam krok w przestrzeni ścieśnionej był najdłuższy): przez punkt tuż pod
      // powierzchnią pola (0–0,25 × odstęp w głąb), długi (1,5–3 tys. j. — krok pocisku ×4 i cięciwa obwiedni Atlasa)
      punktPowierzchni(K, los() * 2 - 1, los() * 2 - 1, los() * 2 - 1, P);
      normalnaPola(K, P[0], P[1], P[2], N);
      const g = los() * 0.25 * K.odstep;
      const px = P[0] - N[0] * g, py = P[1] - N[1] * g, pz = P[2] - N[2] * g;
      const vx = los() < 0.5 ? -1 : 1, vy = (los() * 2 - 1) * 0.4, vz = (los() * 2 - 1) * 0.4;
      const vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const L = 1500 + los() * 1500, f = los();
      const ax = px - vx / vl * L * f, ay = py - vy / vl * L * f, az = pz - vz / vl * L * f;
      const bx = ax + vx / vl * L, by = ay + vy / vl * L, bz = az + vz / vl * L;
      if (wewnatrz(K, ax, ay, az)) continue;
      // wzorzec: krok 3 j. — pierwsze wejście i długość cięciwy w polu od niego (cięciwa ≥ 0,42 × odstęp ≥ 12 j.)
      const n = Math.ceil(L / 3);
      let wej = -1, dl = 0;
      for (let j = 1; j <= n; j++) {
        const u = j / n, w = wewnatrz(K, ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u);
        if (wej < 0) { if (w) wej = u; } else if (w) dl += L / n; else break;
      }
      if (wej < 0 || dl < 0.42 * K.odstep) continue;
      sprawdzone++;
      seg[0] = ax; seg[1] = ay; seg[2] = az; seg[3] = bx; seg[4] = by; seg[5] = bz;
      if (!wejscieOdcinkaT(K, seg)) zgubione++;
      else if ((seg[6] - wej) * L > 3.5) przesuniete++;   // wcześniej niż wzorzec — wzorzec minął drzazgę pola
    }
    wyniki[k] = { odstep: +K.odstep.toFixed(1), sprawdzone, zgubione, przesuniete };
  }
  t.diagnostic(JSON.stringify(wyniki));
  for (const [k, w] of Object.entries(wyniki)) {
    assert.ok(w.sprawdzone > 300, `${k}: za mało odcinków przez pole (${w.sprawdzone})`);
    assert.equal(w.zgubione, 0, `${k}: odcinki przez pole bez wejścia ${JSON.stringify(w)}`);
    assert.equal(w.przesuniete, 0, `${k}: wejście nie w pierwszym przecięciu ${JSON.stringify(w)}`);
  }
});

test('kanał workera: zdarzenia pola po rozkazie z wynikiem idą do strony RAZ (bez powtórki zdarzeń ostatniego kroku)', BEZ, async () => {
  const { ScenaSzkieletu, daneModelu: dm } = await import('../src/okrety-szkielet/scena.js');
  const { FizykaZdalna } = await import('../src/okrety-szkielet/fizykaZdalna.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const surowe = {};
  for (const k of ['atlas', 'bellator']) {
    const p = plikiModelu(k), f = (u) => '.' + u, b = readFileSync(f(p.glb)), js = (u) => JSON.parse(readFileSync(f(u), 'utf8'));
    surowe[k] = { sj: js(p.szkielet), pj: js(p.plyty), ab: b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
      meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, rzadki: { sj: js(p.rzadki.szkielet), pj: js(p.rzadki.plyty) } } };
  }
  const modele = Object.fromEntries(Object.entries(surowe).map(([k, r]) => [k, dm(r.sj, r.pj, parsujGlb(r.ab), r.meta)]));
  // worker w tym samym procesie (wzór: tests/walkaZasiegi.test.mjs) — wiadomości przez structuredClone, asynchronicznie
  const strona = { onmessage: null };
  if (!globalThis.self?.onmessage) { globalThis.self = {}; await import('../src/okrety-szkielet/fizyka.worker.js'); }
  const Wk = globalThis.self;
  Wk.postMessage = (m, tr) => { const c = structuredClone(m, { transfer: tr }); setTimeout(() => strona.onmessage?.({ data: c }), 0); };
  const fw = { postMessage: (m) => { const c = structuredClone(m); setTimeout(() => Wk.onmessage({ data: c }), 0); }, set onmessage(f) { strona.onmessage = f; }, set onerror(f) { } };
  const opc = { gracz: 'atlas', kukly: ['bellator'], trybKukiel: 'dzialajace', masy: 'gra', zgniot: 'wgryzanie', szkielet: 'rzadki' };
  const lustro = new ScenaSzkieletu(modele, { ...opc, lustro: true }), wzor = new ScenaSzkieletu(modele, opc);
  // strona liczy zdarzenia pola z każdego NOWEGO pakietu (jak obraz tarcz: tożsamość `walka.zd`)
  const widziane = new Set();
  let zdarzenia = 0;
  const licz = () => { const zd = lustro.walka.zd; if (zd && !widziane.has(zd)) { widziane.add(zd); zdarzenia += zd.nTarcz; } };
  const bledy = [];
  const z = new FizykaZdalna(fw, lustro, { blad: (t) => bledy.push(t), poKroku: licz, poWyniku: licz,
    przedWynikiem: (n, m) => { if (n === 'reset') lustro.reset(m.args[0]); } });
  z.init(surowe, opc, {});
  const wej = {};
  z.wKrokach('tarcze', true); wzor.ustawTarcze(true);
  await z.krokiTeraz(60, wej); for (let i = 0; i < 60; i++) wzor.krok();
  assert.ok(lustro.kukly[0].tarcza && lustro.kukly[0].tarcza.blokuje(), 'pole Bellatora po rozruchu (lustro)');
  const p = wzor.kukly[0].model.bodies[0].pos;
  // dwa strzały testowe z góry w pole (rozkazy z wynikiem jeden po drugim, bez kroku), rozkaz bez zdarzeń, kroki
  for (let s = 0; s < 2; s++) {
    const w = await z.rozkaz('strzelSwiat', 'lekka', p.x, p.y, p.z + 1500, 0, 0, -1);
    const ww = wzor.strzelSwiat('lekka', p.x, p.y, p.z + 1500, 0, 0, -1);
    assert.equal(w.trafienie, false, 'strzał w workerze staje na polu (nie w kadłubie)'); assert.equal(ww.tarcza, true);
  }
  await z.rozkaz('tryb', 'okret');
  await z.krokiTeraz(5, wej); for (let i = 0; i < 5; i++) wzor.krok();
  assert.deepEqual(bledy, []);
  assert.equal(wzor.walka.licz.trafieniaTarcz, 2);
  assert.equal(zdarzenia, 2, 'strona dostała każde zdarzenie pola raz');
  const hp = lustro.kukly[0].tarcza.val;
  z.wKrokach('tarcze', true, true);
  await z.krokiTeraz(1, wej);
  assert.equal(lustro.tarczeMocne, true);
  assert.equal(lustro.gracz.tarcza.odbudowa, 600);
  assert.equal(lustro.kukly[0].tarcza.val, hp * 2);
  assert.equal(lustro.kukly[0].tarcza.max, 14400);
  assert.deepEqual(bledy, []);
});

test('tryb TARCZE gracza (dawna postawa `SHIP_STANCE_TUNE.shield`): pole twardsze, szybsza odbudowa, mniej obrażeń, wolniejszy lot', BEZ, async () => {
  const { TarczaOkretu, TARCZE_MODELI, POSTAWA_TARCZ } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const { SHIP_STANCE_TUNE } = await import('../src/game/shipModes.js');
  const P = SHIP_STANCE_TUNE.shield;
  assert.deepEqual([POSTAWA_TARCZ.twardosc, POSTAWA_TARCZ.odbudowa, POSTAWA_TARCZ.opoznienie, POSTAWA_TARCZ.przyjmuje, POSTAWA_TARCZ.lot, POSTAWA_TARCZ.ciag, POSTAWA_TARCZ.obrot, POSTAWA_TARCZ.obrotMaks],
    [3, 2.5, 0.5, 0.65, 0.4, 0.5, 0.45, 0.55], 'liczby dawnej postawy');
  assert.equal(POSTAWA_TARCZ.twardosc, P.shieldHardness);
  // przebicie: w postawie potrzeba więcej trafień w jeden punkt
  const d = await daneModelu('bellator');
  const ile = (postawa) => {
    const T = new TarczaOkretu({ d }, TARCZE_MODELI.bellator);
    T.postawa = postawa; T.max = T.val = 1e9; T.stan = 2; T.postep = 1;
    const c = T.K.c, z = c[2] + T.K.e[2] * 0.9;
    let n = 0;
    while (!T.nDziur && n < 2000) { T.trafienie(c[0], c[1], z, 450, 2); T.krok(1 / 60, true); n++; }
    return n;
  };
  const a = ile(false), b = ile(true);
  assert.ok(b > a * 1.5, `postawa ${b} trafień do dziury, bez ${a}`);
  // obrażenia × 0,65, odbudowa × 2,5 po 2 × krótszej przerwie
  const T = new TarczaOkretu({ d }, TARCZE_MODELI.bellator);
  T.stan = 2; T.postep = 1; T.postawa = true;
  T.trafienie(0, 0, 0, 1000, 1);
  assert.equal(T.max - T.val, 650);
  const v0 = T.val;
  for (let i = 0; i < 60 * 3; i++) T.krok(1 / 60, true);   // 3 s: przerwa 2,6 s, potem odbudowa 320 × 2,5 HP/s
  const odb = T.val - v0;
  assert.ok(odb > 320 * 2.5 * 0.3 && odb < 320 * 2.5 * 0.5, `odbudowa ${odb.toFixed(0)} HP w 0,4 s`);
  // scena: rozkaz postawy → tarcza gracza i lot (regulator, ciąg, obrót); przeżywa reset
  const sc = await scena('atlas', ['bellator']);
  sc.ustawTarcze(true);
  sc.ustawPostaweTarcz(true);
  for (let i = 0; i < 3; i++) sc.krok();
  assert.equal(sc.gracz.tarcza.postawa, true);
  assert.equal(sc.lot.naped.stanceLimit, P.speed); assert.equal(sc.lot.naped.stanceThrust, P.thrust);
  assert.equal(sc.lot.obrotPostawa, P.turn); assert.equal(sc.lot.obrotMaksPostawa, P.turnRate);
  // prędkość z pełnym ciągiem po 8 s: w postawie ≤ ~0,4 limitu
  const v = (wl) => {
    sc.reset(); sc.ustawPostaweTarcz(wl);
    sc.wejscie.naprzod = true;
    for (let i = 0; i < 60 * 8; i++) sc.krok();
    sc.wejscie.naprzod = false;
    return sc.lot.predkosc;
  };
  const vP = v(true), vN = v(false);
  assert.ok(vP < vN * 0.5, `prędkość w postawie ${vP.toFixed(0)}, bez ${vN.toFixed(0)}`);
  sc.ustawPostaweTarcz(false); sc.krok();
  assert.equal(sc.lot.naped.stanceLimit, 1); assert.equal(sc.gracz.tarcza.postawa, false);
});

test('migawka: tryb TARCZE gracza trafia do lustra (pole tarczy i flaga sceny)', BEZ, async () => {
  const { zbierzTarcze, zastosujTarcze } = await import('../src/okrety-szkielet/tarcze/migawkaTarcz.js');
  const sc = await scena('atlas', ['bellator']), lu = await scena('atlas', ['bellator'], { lustro: true });
  sc.ustawTarcze(true); sc.ustawPostaweTarcz(true);
  for (let i = 0; i < 3; i++) sc.krok();
  zastosujTarcze(lu, lu.walka, zbierzTarcze(sc, sc.walka));
  assert.equal(lu.postawaTarcz, true);
  assert.equal(lu.gracz.tarcza.postawa, true);
  assert.equal(lu.kukly[0].tarcza.postawa, false);
});

test('tryb TARCZE (rozstrzygnięcia 2026-12-15): bez tarcz nic; przy pękniętym polu tylko szybsza odbudowa; lot i pole pokazane z żywym polem poza hipercruise\'em; autopilot; F9', BEZ, async () => {
  const { STAN_TARCZY, POSTAWA_TARCZ } = await import('../src/okrety-szkielet/tarcze/tarcza.js');
  const { utworzNapedSceny } = await import('../src/okrety-szkielet/naped/wpiecie.js');
  const sc = await scena('atlas', ['bellator']);
  sc.naped = utworzNapedSceny(sc);              // jak worker (`fizyka.worker.js`) — automat napędu gracza
  sc.ustawPostaweTarcz(true);
  for (let i = 0; i < 3; i++) sc.krok();
  assert.equal(sc.lot.naped.stanceLimit, 1, 'tarcze wyłączone — lot bez zmian');
  assert.equal(sc.naped.postawa, null, 'tarcze wyłączone — autopilot bez trybu');
  assert.ok(!sc.gracz.tarcza || (!sc.gracz.tarcza.postawa && !sc.gracz.tarcza.pokaz));
  sc.ustawTarcze(true);
  for (let i = 0; i < 90; i++) sc.krok();
  const T = sc.gracz.tarcza;
  assert.equal(sc.lot.naped.stanceLimit, POSTAWA_TARCZ.lot, 'z polem — lot wolniejszy');
  assert.equal(sc.naped.postawa, POSTAWA_TARCZ, 'autopilot zna tryb');
  assert.ok(T.postawa && T.pokaz, 'z polem — odbudowa i pole pokazane');
  // pole pęknięte: odbudowa × 2,5 zostaje, lot i pokazanie — nie
  T.val = 0; T.zegar = 30;
  for (let i = 0; i < 3; i++) sc.krok();
  assert.ok(T.stan === STAN_TARCZY.PEKANIE || T.stan === STAN_TARCZY.WYL);
  sc.krok();
  assert.equal(sc.lot.naped.stanceLimit, 1, 'pole pęknięte — lot bez zmian');
  assert.equal(T.pokaz, false, 'pole pęknięte — bez pokazania');
  assert.equal(T.postawa, true, 'pole pęknięte — tryb przyspiesza odbudowę');
  assert.equal(sc.naped.postawa, null);
  T.zegar = 0; const v0 = T.val;
  for (let i = 0; i < 60; i++) sc.krok();
  assert.ok(T.val - v0 > 150 * 2.5 * 0.9, `odbudowa w trybie: ${(T.val - v0).toFixed(0)} HP / s`);
  // po odbudowie do 20% — rozruch, tryb wraca (lot, pokazanie)
  T.val = T.max * 0.5;
  for (let i = 0; i < 90; i++) sc.krok();
  assert.ok(T.stan === STAN_TARCZY.ROZRUCH || T.stan === STAN_TARCZY.AKTYWNA);
  assert.ok(T.pokaz && sc.lot.naped.stanceLimit === POSTAWA_TARCZ.lot, 'po odbudowie tryb wraca');
  // hipercruise (prowadzenie kinematyczne): pole się chowa, tryb wraca po wyjściu
  sc.naped.rozkaz('hiper');
  let kin = false;
  for (let i = 0; i < 900 && !kin; i++) { sc.krok(); kin = !!sc.naped.wyj.kinematyka; }
  assert.ok(kin, 'hipercruise rusza');
  sc.krok();
  assert.equal(T.pokaz, false, 'w hipercruise\'ie pole schowane');
  assert.equal(T.postawa, true, 'odbudowa trybu zostaje');
  sc.naped.rozkaz('hiper');                       // wyjście
  for (let i = 0; i < 1800 && sc.naped.wyj.kinematyka; i++) sc.krok();
  sc.krok();
  assert.equal(sc.naped.wyj.kinematyka, false, 'hipercruise skończony');
  assert.equal(T.pokaz, true, 'po wyjściu tryb wraca');
  // F9 (reset sceny): zamiar trybu zostaje
  sc.reset();
  assert.equal(sc.postawaTarcz, true);
  // tarcze wyłączone w biegu — tryb bez skutku
  sc.ustawTarcze(false);
  for (let i = 0; i < 3; i++) sc.krok();
  assert.equal(sc.lot.naped.stanceLimit, 1);
});
