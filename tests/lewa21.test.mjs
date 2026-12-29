// Lewa strona ringu Terra Novy (`src/game/ringStocznia/lewa21.js`): co stoi w przęsłach, tabela odcinków kolei, otwory, modele, parkingi i miejsca wezwania.
// Bez karty; duża Ziemia i Planeta 21, z torem szybkiego ruchu i bez. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { lukBramy21, poleBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { CO_LEWA as C, LAKIERY_LEWA, MODULY_LEWA, POKLAD_LEWY, PROFILE_ZJAZDU, PRZESZKODA_LEWA as P, STATKI_LEWA, SZEREGI_LOZ, UKLAD_LEWA, bokZjazdu, nachylenieZjazdu, utworzLewa21, zZjazdu } from '../src/game/ringStocznia/lewa21.js';
import { nocneDoki21, zakladOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const mapa21 = () => { const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); return m; };
const orbita = (mapa, tor) => { const o = wejscieStoczni(mapa, [], 'C').orbita; if (tor) ustawPrzerwe21(o); return o; };
const RINGI = [['Ziemia', () => zbudujDuzyUklad()], ['Planeta 21', mapa21]].map(([nazwa, mapa]) => { const o = orbita(mapa(), true), bez = orbita(mapa(), false); return { nazwa, o, L: utworzLewa21(o), bez, B: utworzLewa21(bez) }; });
const co = (L, k) => L.przeslo(k, {}).co;
/** Zwykły przebieg przęseł: litera na przęsło. */
const ZNAK = { [C.nic]: '#', [C.poklad]: '_', [C.szyna]: '=', [C.zjazd]: 'v', [C.przystanek]: 'P', [C.parking]: 'p', [C.stacja]: 'S', [C.dok]: 'D', [C.zajezdnia]: 'z', [C.dworzec]: 'T' };
const pas = (L, a, b) => { let s = ''; for (let k = a; k <= b; k++) s += ZNAK[co(L, k)]; return s; };
const moduly = (L, a, b, skad = 'moduly') => { const w = []; for (let k = a; k <= b; k++) L[skad](k, (id, s, odmiana, zwrot, bok, dl) => w.push({ k, id, s, odmiana, zwrot, bok, dl })); return w; };
const blisko = (a, b, eps, opis) => assert.ok(Math.abs(a - b) <= eps, `${opis ?? ''}: ${a} ≠ ${b}`);

// AGENT: `l` ma od razu wszystkie pola: dopisywane do pustego obiektu dzielą kształt z obcym kodem i silnik pakuje wtedy liczby do osobnych pudełek.
test('Odczyt przęsła i łoża nie tworzy śmieci', async () => {
  const { L } = RINGI[0], l = { s: .5, bok: .5, z: 0, kurs: .5, rzad: 0, zajete: 0, ruch: 0, model: 0, lakier: 0 }, p = {}; let suma = 0;
  const krok = (i) => { L.przeslo(i * 37 - 4000, p); L.loze('M2-P', i % 392, l); suma += p.co + l.zajete; };
  for (let i = 0; i < 30000; i++) krok(i);
  const n = 20000, bajty = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 1, { warm: () => { for (let i = 0; i < 30000; i++) krok(i); } });
  assert.ok(bajty / n < 1, `${(bajty / n).toFixed(1)} B na odczyt`); assert.ok(suma > 0);
});

/** Tabela 3.1 umowy, przęsła −8…160. */
const MIASTO_A = 'SSS' + '#'.repeat(10) + 'zzzzz' + '#'.repeat(9) + 'DD' + '#'.repeat(13) + 'D' + '#'.repeat(8) + 'vvvvDDD###' + 'PPpppp=========vvvvDDD###' + 'PP=========vvvvDDD###' + 'PP======vvvvDDD###' + 'PPpppp=========vvvvDDD###' + 'DD' + 'TTTTTTTT' + 'pppp_DDD#';

for (const { nazwa, o, L, bez, B } of RINGI) {
  const K = o.krok, wolne = (X, k) => ![C.nic, C.zajezdnia, C.dworzec].includes(co(X, k)) && X.przeslo(k, {}).przeszkoda !== P.stocznia, znak = (k) => k - o.liczba * Math.floor(k / o.liczba + .5);

  test(`${nazwa}: miasto przy starcie ma układ z umowy, taki sam na każdym okrążeniu`, () => {
    assert.equal(MIASTO_A.length, 169);
    assert.equal(pas(L, -8, 160), MIASTO_A);
    if (nazwa === 'Ziemia') assert.equal(pas(L, -31, -9), 'pppDDDDDD#########DD###');
    for (const k of [-31, -8, 0, 7, 60, 145, 159]) assert.deepEqual(L.przeslo(k, {}), L.przeslo(k + 3 * o.liczba, {}));
    const w = {}, stan = (k) => { const q = L.przeslo(k, w); return [q.rzedy, q.kolej, q.przeszkoda]; };
    assert.deepEqual([stan(-7), stan(53), stan(56), stan(153), stan(145), stan(144)], [[7, 1, 0], [6, 1, 0], [7, 1, 0], [7, 0, 0], [4, 0, P.dworzec], [0, 0, P.dworzec]]);
    assert.deepEqual([-10, -17, 0, 14, 25, 39, 7, 160].map((k) => stan(k)[2]), [P.brama, P.H02, P.R01, P.M03, P.halaC, P.P04, P.zajezdnia, P.tor]);
  });

  test(`${nazwa}: doki znikają tylko tam, gdzie leżą szyny, stacja i parkingi miasta przy starcie`, () => {
    let dzis = 0, zostalo = 0, nowe = 0; const ile = {};
    for (let k = 0; k < o.liczba; k++) {
      const c = co(L, k), i = znak(k); ile[c] = (ile[c] ?? 0) + 1; if (!wolne(L, k)) continue;
      const stoi = zakladOrbity21(o, i) > 0, A = i >= -8 && i <= 159;
      if (A) { dzis += stoi; zostalo += c === C.dok; }
      else { if (stoi) assert.equal(c, C.dok, `dok w przęśle ${i} zniknął`); else if (c === C.dok) nowe++; assert.ok([C.dok, C.parking, C.poklad].includes(c), `przęsło ${i}: ${c}`); }
      const d = L.przeslo(k, {}).dok; assert.equal(d > 0, c === C.dok);
      if (c === C.dok && !wolne(L, k + 1)) assert.equal(d, 2, `ostatni dok przed przeszkodą, przęsło ${i}, stoi pusty`);
      else if (c === C.dok && stoi) assert.equal(d, zakladOrbity21(o, i), 'ten sam statek co dziś');
    }
    // przęsła −8…159: 23 doki; do 31 z umowy dochodzą dwie pochylnie przy G0001 i sześć przy hucie H02
    assert.equal(zostalo, 23); assert.ok(dzis > 55 && dzis < 73, `dziś ${dzis}`); assert.ok(nowe > 300);
    if (nazwa === 'Ziemia') { assert.equal(ile[C.dok], 12281); assert.equal(ile[C.parking] + ile[C.przystanek], 1643); assert.equal(ile[C.poklad], 4499); assert.equal(pas(L, -28, -23) + pas(L, -13, -12), 'DDDDDDDD'); }
  });

  test(`${nazwa}: bez toru nie ma stacji ani szyn, a wszystkie dzisiejsze doki stoją`, () => {
    for (let k = 0; k < bez.liczba; k++) {
      const c = co(B, k); assert.ok([C.nic, C.poklad, C.parking, C.dok, C.dworzec].includes(c), `przęsło ${k}: ${c}`);
      assert.equal(B.przeslo(k, {}).kolej, 0); if (wolne(B, k) && !(k >= 5 && k <= 9) && zakladOrbity21(bez, znak(k))) assert.equal(c, C.dok);
    }
    assert.equal(pas(B, -8, -6), 'DDD'); assert.equal(B.odcinki.length + B.zajezdnia.length, 0); assert.deepEqual(B.otwory.map((q) => q.rodzaj), bez.ladRingu ? ['basen'] : []);
    const m = moduly(B, -40, 1000); assert.equal(moduly(B, -40, 200, 'podPokladem').length, 0);
    assert.ok(m.every((q) => ['ring', 'poklad'].includes(MODULY_LEWA[q.id].zestaw) && !/hala|maszt|pawilon|znak|wezwanie/.test(q.id)));
    const w = B.wezwanie(-14110, 925, {}); assert.deepEqual([w.wolno, w.odcinek, w.powod, w.najblizej.odleglosc], [false, '', 'dok', Infinity]);
  });

  test(`${nazwa}: odcinki kolei jak w tabeli 5.2`, () => {
    const T = {   // początek, pierwsze i ostatnie miejsce, windy, szczyt, wykop, stopa, bok, komora, kolejka: winda, czoło, wykop [km dla Ziemi]
      PORT: [10, -15.14, -14.11, -14.11, [-14.11], -13.35, -12.93, -9.71, -2.10, [37, 71], [23, 29], -14.75, -11.55, -11.30, -9.94, 5],
      M1: [11, 81.39, 82.40, 83.76, [82.87], 84.52, 84.94, 88.16, 95.77, [93.82, 107.82], [47, 52], 83, 87.02, 87.27, 88.63, 5],
      M2: [12, 100.28, 101.32, 128.36, [106.02, 122.15], 129.12, 129.87, 135.36, 144.72, [141.12, 155.12], [72, 77], 101.78, 134.32, 134.57, 135.93, 9],
      M3: [13, 147.58, 148.62, 168.10, [152.84, 163.77], 168.86, 169.60, 175.09, 184.46, [180.86, 194.86], [93, 98], 149.08, 174.06, 174.30, 175.67, 8],
      M4: [14, 187.31, 188.35, 202.15, [194.94], 202.91, 203.66, 209.15, 218.51, [214.91, 228.91], [111, 116], 188.81, 208.11, 208.36, 209.72, 7],
      M5: [15, 221.36, 222.41, 249.45, [227.10, 243.23], 250.21, 250.96, 256.45, 265.81, [262.21, 276.21], [136, 141], 222.86, 255.41, 255.66, 257.02, 9]
    };
    assert.deepEqual(L.odcinki.map((q) => q.id), Object.keys(T));
    for (const q of L.odcinki) {
      const [nr, od, s0, s1, windy, szczyt, w0, w1, stopa, bok, komora, winda2, front, k0, k1, stale] = T[q.id], km = (a, b, co) => blisko(a / 1e3, b, .0125, `${q.id} ${co}`);
      assert.deepEqual([q.nr, q.komora, q.stale, q.windy.length], [nr, komora, stale, windy.length]);
      for (const [a, b, co] of [[q.od, od, 'początek'], [q.slot0, s0, 'pierwsze miejsce'], [q.slot1, s1, 'ostatnie miejsce'], [q.szczyt, szczyt, 'szczyt'], [q.wykop[0], w0, 'wykop'], [q.wykop[1], w1, 'portal'], [q.stopa, stopa, 'stopa'], [q.winda2, winda2, 'winda statków'], [q.front, front, 'czoło'], [q.wykopKolejki[0], k0, 'wykop kolejki'], [q.wykopKolejki[1], k1, 'portal kolejki']]) km(a, b, co);
      windy.forEach((w, i) => km(q.windy[i], w, 'winda'));
      const n = q.bokDrogi.length; km(q.bokDrogi[n - 2][0], bok[0], 'zejście z boku'); km(q.bokDrogi[n - 1][0], bok[1], 'oś');
      assert.equal(q.bokDrogi[0][1], POKLAD_LEWY.szyna); assert.equal(q.bokDrogi[n - 1][1], 0); blisko(bokZjazdu(q, q.szczyt - 9e3), 2900, 0); blisko(bokZjazdu(q, q.bokDrogi[n - 1][0] + 9e3), 0, 0);
      // komora: pod trzema dokami i bramą, w PORCIE pod halą C
      const nad = []; for (let k = komora[0]; k <= komora[1]; k++) nad.push(L.przeslo(k, {}).przeszkoda || co(L, k) === C.dok && 'dok');
      assert.deepEqual(nad, q.id === 'PORT' ? Array(7).fill(P.halaC) : ['dok', 'dok', 'dok', P.brama, P.brama, P.brama]);
      // szyna wsiadania od początku odcinka z przerwami na windy, w całych kawałkach K / 4 między nimi
      for (let i = 0; i < q.szyny.length - 1; i++) { const x = (q.szyny[i][1] - q.szyny[i][0]) / (K / 4); blisko(x, Math.round(x), 1e-6, `${q.id}: szyna między windami`); assert.ok(x > .9); }
    }
    assert.equal(new Set(L.odcinki.map((q) => q.nr)).size, 6);
  });

  test(`${nazwa}: otwory w pokładzie nie zachodzą na siebie, na doki, bramy ani porty`, () => {
    for (const q of L.otwory) {
      assert.ok(q.od < q.do && q.b0 >= POKLAD_LEWY.od && q.b1 <= POKLAD_LEWY.do);
      for (let k = Math.floor(q.od / K); k * K < q.do; k++) { const w = L.przeslo(k, {}); assert.ok(q.rodzaj === 'basen' ? w.przeszkoda === P.stocznia : w.kolej || w.co === C.zajezdnia, `${q.rodzaj} w przęśle ${k}`); }
    }
    for (let i = 0; i < L.otwory.length; i++) for (let j = 0; j < i; j++) { const a = L.otwory[i], b = L.otwory[j]; assert.ok(a.od >= b.do || b.od >= a.do || a.b0 >= b.b1 || b.b0 >= a.b1, `${a.rodzaj} ${a.od} i ${b.rodzaj} ${b.od}`); }
    // otwór wykopu sięga pod łuk portalu, żeby w jego świetle nie wisiała płyta pokładu, ale Słońce liczy się tylko do lica
    for (const q of L.odcinki) { const w = L.otwory.find((x) => x.rodzaj === 'wykop' && x.od === q.wykop[0]); assert.ok(w.lico === q.wykop[1] && w.do > w.lico + 190 && w.do < q.portal[1] - 10, q.id); } for (const q of L.otwory) if (q.rodzaj !== 'wykop') assert.equal(q.lico, q.do);
    const ile = {}; for (const q of L.otwory) ile[q.rodzaj] = (ile[q.rodzaj] ?? 0) + 1; assert.deepEqual(ile, { ...(o.ladRingu ? { basen: 1 } : null), winda: 9, windaStatkow: 8, wykop: 6, wykopKolejki: 6 });
    // platformy Aquili (−985…+905) i Atlasa (−945…+905) mają 25 m zapasu w windzie, a na pierwszym i ostatnim miejscu stoją całe na odcinku
    for (const q of L.odcinki) { for (const s of q.windy) { const w = L.otwory.find((x) => x.rodzaj === 'winda' && x.od < s && x.do > s); assert.ok(s - 985 >= w.od + 24.9 && s + 905 <= w.do - 24.9); } assert.ok(q.slot0 - 985 >= q.od && q.slot1 + 905 <= q.wykop[0]); }
    // PORT stoi między bryłą bramy G0001 (do 2829 m od osi) a ścianą R01
    const port = L.odcinki[0]; assert.ok(L.otwory.find((q) => q.rodzaj !== 'basen').od >= lukBramy21(o, 0) + 2829 + 24 && port.portal[1] <= -9460 - 10);
  });

  test(`${nazwa}: każdy model ma opis, stoi w swoim przęśle i nie wchodzi w sąsiada`, () => {
    const sprawdz = (a, b) => {
      const M = moduly(L, a, b).map((q) => { const w = MODULY_LEWA[q.id]; assert.ok(w, q.id); return { ...q, w, b0: w.os ? q.bok + (w.bok[0] + w.bok[1]) / 2 - (/kolejk|lacznica/.test(q.id) ? POKLAD_LEWY.kolejka : POKLAD_LEWY.szyna) - (w.bok[1] - w.bok[0]) / 2 : w.bok[0] + q.bok }; });
      for (const q of M) {
        q.b1 = q.b0 + q.w.bok[1] - q.w.bok[0]; blisko(q.dl / q.w.dl, 1, .001, `${q.id}: rozciągnięty`);
        assert.ok(q.s >= q.k * K - 1 && q.s <= (q.k + 1) * K + 1, `${q.id} w przęśle ${q.k}: ${q.s}`);
        assert.ok(![C.nic].includes(co(L, q.k)) || /^keja/.test(q.id), `${q.id} w przęśle ${q.k} z budowlą`);
        assert.ok(Math.abs(q.zwrot) === 1 && Number.isInteger(q.odmiana));
      }
      // szyny leżą w otworach i pod halą, ściana doku stoi na zewnętrznym brzegu kei (bok 1841…1950), znak stoi na kei, wieża w zakończeniu parkingu, czoło hali na jej końcu
      const grupa = (q) => (/^szyn|^lacz/.test(q.id) ? 'szyna' : /^wykop|^portal/.test(q.id) ? 'wykop' : /^hala/.test(q.id) ? 'hala' : q.id === 'znak-stacji' ? 'znak' : /^keja/.test(q.id) ? 'keja' : q.id === 'wieza-nadzoru' ? 'wieza' : /^winda/.test(q.id) ? 'winda' : q.id === 'parking-koniec' ? 'koniec' : q.id === 'Pochylnia' ? 'dok' : 'inne');
      const wolno = new Set(['szyna wykop', 'hala szyna', 'keja znak', 'dok keja', 'koniec wieza', 'hala hala', 'hala winda', 'hala wykop', 'wykop wykop']);
      // przystanek M2 i M5 dotyka następnego parkingu, więc jego wieża nadzoru stoi w wolnym rogu pierwszego modułu, 80 m za stykiem (nawierzchnia jest tam płaska)
      const wRogu = (p, q) => p.id === 'wieza-nadzoru' && q.id === 'parking-s' && Math.abs(q.s - p.s - 393) < 1.5;
      M.sort((p, q) => p.s - q.s);
      for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length && M[j].s - M[i].s < 6000; j++) {
        const p = M[i], q = M[j]; if (q.s - q.dl / 2 >= p.s + p.dl / 2 - .6 || p.s - p.dl / 2 >= q.s + q.dl / 2 - .6 || p.b0 >= q.b1 || q.b0 >= p.b1) continue;
        assert.ok(wRogu(p, q) || wolno.has([grupa(p), grupa(q)].sort().join(' ')), `${p.id} (${p.s.toFixed(0)}) i ${q.id} (${q.s.toFixed(0)})`);
      }
      return M;
    };
    const M = sprawdz(-31, 160), ile = {}; for (const q of M) ile[q.id] = (ile[q.id] ?? 0) + 1;
    assert.deepEqual([ile.hala, ile['hala-czolo'], ile['znak-stacji'], ile['winda-gracza'], ile['winda-statkow'], ile['portal-zjazdu'], ile['wykop-stromy'], ile['wykop-dlugi'], ile['wykop-kolejki'], ile.Warsztat, ile['pawilon-a'] + ile['pawilon-b']], [7, 10, 1, 9, 8, 6, 2, 4, 6, 1, 5]);
    sprawdz(858, 1200); sprawdz(-8200, -8000); sprawdz(-400, -60);
    // hala nad czołem kolejki, znak przy wykopie, winda gracza 40 m przed środkiem platformy
    const winda = M.find((q) => q.id === 'winda-gracza'), port = L.odcinki[0]; blisko(winda.s, port.slot0 - 40, 1e-6); assert.equal(M.find((q) => q.id === 'znak-stacji').s, -11000);
  });

  test(`${nazwa}: szyny są ciągłe od początku odcinka do osi toru głównego`, () => {
    const W = [...moduly(L, -31, 160), ...moduly(L, -31, 160, 'podPokladem')].filter((q) => /^szyny-/.test(q.id)).sort((p, q) => p.s - q.s), Z = [...moduly(L, -31, 160), ...moduly(L, -31, 160, 'podPokladem')].filter((q) => q.id === 'szyna-kolejki' || q.id === 'lacznica-szyna' && q.bok === POKLAD_LEWY.kolejka).sort((p, q) => p.s - q.s);
    for (const q of L.odcinki) {
      const p = PROFILE_ZJAZDU[q.profil], moje = W.filter((w) => q.szyny.some(([a, b]) => w.s > a && w.s < b + K / 4) && Math.abs(w.bok - bokZjazdu(q, w.s)) < 1e-6);
      for (const [a, b] of q.szyny) { let s = a; for (const w of moje) if (w.s > a && w.s < b + K / 4) { blisko(w.s - w.dl / 2, s, .01, `${q.id}: przerwa w szynie`); s = w.s + w.dl / 2; } assert.ok(s >= b - 1.5, `${q.id}: szyna kończy się na ${s}, a miała na ${b}`); }
      for (const w of moje) {      // spód 840 m tam, gdzie krótszy (690 m) wisiałby nad pokładem
        const x = w.s - q.szczyt, z = zZjazdu(p, x + w.dl / 2); if (z - 690 > POKLAD_LEWY.z) assert.notEqual(w.id, 'szyny-rampa', `${q.id} ${w.s}`);
        if (w.id === 'szyny-zejscie') assert.ok(x + w.dl / 2 <= .02); assert.equal(w.odmiana, bokZjazdu(q, w.s) < 1000 ? 1 : 0);
        if (w.id === 'szyny-rampa-wysoka') assert.ok(q.profil === 'stromy' && x > 0 && x < 2400);
      }
      let s = q.szynaKolejki[0]; for (const w of Z) if (w.s > q.szynaKolejki[0] && w.s < q.szynaKolejki[1] + K / 4) { blisko(w.s - w.dl / 2, s, .01, `${q.id}: przerwa w szynie kolejki`); s = w.s + w.dl / 2; } assert.ok(s >= q.stopaKolejki - 1);
    }
  });

  test(`${nazwa}: rury łączą portal z komorą, a szyb towarowy schodzi tylko z doku`, () => {
    const M = moduly(L, -31, 160, 'podPokladem');
    for (const q of L.odcinki) {
      const R = M.filter((w) => /^rura-(a|b|port|arkada)$/.test(w.id) && w.s > q.portal[1] && w.s < q.komora[0] * K), k0 = q.komora[0] * K;
      let s = q.portal[1]; for (const w of R) { blisko(w.s - w.dl / 2, s, .01, `${q.id}: przerwa w rurze`); s = w.s + w.dl / 2; blisko(w.dl / 946, 1, .001); blisko(w.bok, bokZjazdu(q, w.s), 1e-9); }
      assert.ok(s >= k0 - .01 && s - k0 < 430, `${q.id}: rura kończy się ${s - k0} m za czołem komory`);
      for (let i = 1; i < R.length; i++) assert.notEqual(R[i].id, R[i - 1].id, 'dwa takie same kawałki rury obok siebie');
      if (R.length > 6) for (const id of new Set(R.map((w) => w.id))) { const l = R.filter((w) => w.id === id); if (l.length > 3) assert.ok(new Set(l.map((w) => w.odmiana)).size === 3 && l.every((w, i) => !i || w.odmiana !== l[i - 1].odmiana), `${q.id}, ${id}: ${l.map((w) => w.odmiana)}`); }
      const kom = M.filter((w) => /^komora-(niska|wysoka)/.test(w.id) && w.k >= q.komora[0] && w.k <= q.komora[1]); assert.equal(kom.length, q.komora[1] - q.komora[0] + 1);
      kom.forEach((w, i) => { assert.equal(w.id.startsWith('komora-niska'), q.id === 'PORT'); if (w.id.endsWith('b')) assert.ok(q.id === 'PORT' || co(L, w.k) === C.dok, `szyb bez doku w przęśle ${w.k}`); if (i) assert.ok(kom[i - 1].id !== w.id || kom[i - 1].zwrot !== w.zwrot); });
      assert.ok(M.some((w) => /^komora-czolo/.test(w.id) && Math.abs(w.s - k0) < .01) && M.some((w) => w.id === 'komora-wylot' && Math.abs(w.s - (q.komora[1] + 1) * K) < .01));
    }
    const port = M.filter((w) => w.id === 'rura-port'), arkada = M.filter((w) => w.id === 'rura-arkada'); assert.ok(port.length >= 9 && port.every((w) => Math.abs(w.s) < 9460)); assert.ok(arkada.length >= 7 && arkada.every((w) => w.s > 28000 && w.s < 43000));
  });

  test(`${nazwa}: keja stoi wszędzie tam, gdzie krawędź kanału, i nie ma dwóch takich samych obok siebie`, () => {
    const D = dworce21(o).filter((d) => d.brzegi?.includes(1)), sciana = (t) => t > -9460 && t < 17974, hala = (k, t) => L.przeslo(k, {}).przeszkoda === P.halaC || Math.abs(t - o.hala) < 8500;
    let poprzednia = null;
    for (const [a, b] of [[-200, 165], [850, 1100], [9000, 9100]]) for (let k = a; k <= b; k++) {
      const l = moduly(L, k, k).filter((q) => /^keja/.test(q.id)), w = L.przeslo(k, {});
      for (const x of [.25, .75]) { const t = (k + x) * K, jest = l.find((q) => Math.abs(q.s - t) < 1); assert.equal(!!jest, !(poleBramy21(o, k) || w.przeszkoda === P.tor || sciana(t) || hala(k, t) || D.some((d) => t > d.od - K / 2 && t < d.do + K / 2)), `przęsło ${k}`);
        if (jest) { if (poprzednia && jest.s - poprzednia.s < K * .6) assert.notEqual(jest.id, poprzednia.id, `keja ${jest.s}`); if (jest.id === 'keja-wezwanie') assert.ok(L.wezwanie(t, 925, {}).wolno && w.kolej); poprzednia = jest; } }
    }
    for (const q of L.odcinki) assert.ok(moduly(L, q.przesla[0], q.przesla[1]).some((w) => w.id === 'keja-wezwanie'), q.id);
    // maszty przy szynie wsiadania, co 946 m, z dala od pawilonu i portalu
    for (const q of L.odcinki) { const m = moduly(L, q.przesla[0], q.przesla[1]).filter((w) => w.id === 'maszt'); for (let i = 1; i < m.length; i++) blisko(m[i].s - m[i - 1].s, K / 2, .01); assert.ok(m.every((w) => w.s > q.od && w.s < q.portal[0] - 50 && (q.pawilon === null || Math.abs(w.s - q.pawilon) > 270))); assert.ok(m[0].s - q.slot0 < 500 && q.slot1 - m[m.length - 1].s < 500); }
  });

  test(`${nazwa}: parkingi mają miejsca z umowy i mieszczą się między sąsiadami`, () => {
    const ile = Object.fromEntries(L.parkingi.map((p) => [p.id, p.miejsca])); assert.equal(Object.keys(ile).length, L.parkingi.length, 'powtórzony numer parkingu');
    assert.deepEqual(['PORT', 'M2', 'M3', 'M4', 'M5', 'M2-P', 'M5-P', 'TN-B', 'TN-C1', 'TN-C2'].map((id) => ile[id]), [245, 184, 184, 184, 184, 392, 392, 392, 96, 96]);
    const port = L.parkingi.find((p) => p.id === 'PORT'); blisko(port.od, -15100, 1); blisko(port.do, -10050, 1); assert.ok(moduly(L, -6, -6).some((q) => q.id === 'wieza-nadzoru' && Math.abs(q.s + 10130) < 1));
    const wieze = moduly(L, -31, o.liczba - 32).filter((q) => q.id === 'wieza-nadzoru'); assert.equal(wieze.length, L.parkingi.length, 'jedna wieża na parking');
    for (const p of L.parkingi) {
      const a = Math.floor(p.od / K + 1e-6), b = Math.floor(p.do / K - 1e-6); for (let k = a; k <= b; k++) { const c = co(L, k); assert.ok(![C.nic, C.dok, C.zajezdnia].includes(c), `${p.id} w przęśle ${k}: ${c}`); }
      assert.ok(p.od >= p.przesla[0] * K - 160.1 && p.do <= (p.przesla[1] + 1) * K + 160.1);
    }
  });

  test(`${nazwa}: łoża nie zachodzą na siebie, a statki stoją zawsze te same`, () => {
    const rogi = (w) => { const q = SZEREGI_LOZ.find((r) => r.rzad === w.rzad), c = Math.cos(w.kurs), s = Math.sin(w.kurs); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [w.s + c * a * q.dl / 2 - s * b * q.szer / 2, w.bok + s * a * q.dl / 2 + c * b * q.szer / 2]); };
    const rozdziela = (A, B) => { for (const V of [A, B]) for (let i = 0; i < 4; i++) { const p = V[i], q = V[(i + 1) % 4], nx = q[1] - p[1], ny = p[0] - q[0], r = (W) => W.map((v) => v[0] * nx + v[1] * ny), a = r(A), b = r(B); if (Math.max(...a) <= Math.min(...b) + 1 || Math.max(...b) <= Math.min(...a) + 1) return true; } return false; };
    for (const id of ['PORT', 'M2', 'M5-P', 'TN-C1']) {
      const p = L.parkingi.find((q) => q.id === id), l = Array.from({ length: p.miejsca }, (_, i) => ({ ...L.loze(id, i, {}) })), R = l.map(rogi);
      for (let i = 0; i < l.length; i++) {
        const w = l[i], pasmo = { 1: [5400, 6100], 2: [6100, 7350], 4: p.przyloty ? [7350, 8450] : [7900, 8500] }[w.rzad]; assert.ok(p.rzedy & w.rzad); assert.equal(w.z, -838);
        for (const [s, b] of R[i]) assert.ok(s > p.start - 6 && s < p.start + p.ile * K / 2 + 6 && b >= pasmo[0] - 1 && b <= pasmo[1], `${id} ${i}: ${s} ${b}`);
        for (let j = 0; j < i; j++) if (Math.abs(l[j].s - w.s) < 600) assert.ok(rozdziela(R[i], R[j]), `${id}: łoża ${j} i ${i}`);
        const st = STATKI_LEWA[w.model]; assert.equal(st.rzad, w.rzad); assert.ok(w.lakier >= 0 && w.lakier < LAKIERY_LEWA); assert.ok(!(w.zajete && w.ruch));
        if (i && l[i - 1].rzad === w.rzad && Math.abs(l[i - 1].bok - w.bok) < 130) assert.notEqual(w.lakier, l[i - 1].lakier, 'dwa takie same lakiery obok siebie');
        // przed dziobem wolna aleja: łoże przesunięte o swoją długość nie wchodzi w żadne inne
        const przod = rogi({ ...w, s: w.s + 100 * Math.cos(w.kurs), bok: w.bok + 100 * Math.sin(w.kurs) }); for (let j = 0; j < l.length; j++) if (l[j].rzad === w.rzad && Math.abs(l[j].bok - w.bok) > 200 && Math.abs(l[j].s - w.s) < 600) assert.ok(rozdziela(przod, R[j]), `${id}: ${i} nie ma wyjścia`);
      }
      assert.deepEqual(L.loze(id, 7, {}), { ...utworzLewa21(o).loze(id, 7, {}) }); assert.equal(L.loze(id, p.miejsca, {}), null);
      if (id.startsWith('TN-C')) assert.ok(l.every((w) => !w.ruch), 'przy dworcu nikt nie ląduje między promami');
    }
    const p = L.parkingi.find((q) => q.id === 'PORT'), w = L.loze('PORT', p.oznaczone, {}); assert.deepEqual([w.rzad, w.zajete, w.ruch], [2, 0, 0]); assert.ok(Math.abs(w.s + 13000) < 90 && w.bok < 6300, 'wolne łoże przy pawilonie');
    let n = 0, zajete = 0, ruch = 0; const modele = new Set(); for (const q of L.parkingi) if (q.id === 'PORT' || q.id === 'TN-B' || n < 30000) for (let i = 0; i < q.miejsca; i++) { L.loze(q.id, i, w); n++; zajete += w.zajete; ruch += w.ruch; modele.add(w.model); }
    blisko(zajete / n, .75, .015, 'zajętość'); blisko(ruch / n, .06, .008, 'ruch'); assert.equal(modele.size, STATKI_LEWA.length);
  });

  test(`${nazwa}: wezwanie oddaje najbliższe miejsce, a przy przeszkodzie mówi, co stoi`, () => {
    const w = {}, q = (s, pol = 925) => { const r = L.wezwanie(s, pol, w); return [r.wolno, r.odcinek, r.wolno ? Math.round(r.slot) : r.powod]; }, [port, m1, m2] = L.odcinki;
    assert.deepEqual(q(-17974), [true, 'PORT', -14110]); assert.deepEqual(q(-14110, 153), [true, 'PORT', -14110]); assert.deepEqual(q(-8200), [true, 'PORT', -14110]);
    assert.deepEqual(q(-8000), [false, '', 'stocznia R01']); assert.equal(w.najblizej.nazwa, 'Stacja PORT'); blisko(w.najblizej.odleglosc, -6110, 1e-6);
    assert.deepEqual(q(14000), [false, '', 'zajezdnia platform']); assert.equal(w.najblizej.nazwa, 'Stacja PORT'); assert.deepEqual(q(62000), [false, '', 'brama G0002']); blisko(w.najblizej.s, m1.slot0 - 20, 1e-6); assert.equal(w.najblizej.nazwa, 'Kolej, km 82');
    assert.deepEqual(q(114000), [true, 'M2', 114000]); assert.deepEqual(q(114000 + 2 * o.obwod), [true, 'M2', 114000]); assert.deepEqual(q(280000), [false, '', 'dworzec']); assert.deepEqual(q(500000), [false, '', 'odkryty tor']);
    assert.deepEqual(q(92000), [false, '', 'dok']); assert.deepEqual(q(m2.wykop[1] - 100), [false, '', 'zjazd']);
    // mała platforma staje bliżej początku odcinka, dalej wszystkie w tych samych miejscach
    assert.equal(q(m2.od, 153)[2], Math.round(m2.slot0 - (945 - 153))); assert.equal(q(m2.od, 945)[2], Math.round(m2.slot0)); assert.equal(q(m2.szczyt, 153)[2], q(m2.szczyt, 945)[2]);
    let r = 7; for (let i = 0; i < 300; i++) {
      r = (r * 48271) % 2147483647; const s = -40000 + r / 2147483647 * 360000; L.wezwanie(s, 925, w); assert.ok(w.najblizej.nazwa && Number.isFinite(w.najblizej.s));
      const naj = Math.min(...L.odcinki.map((x) => Math.abs(Math.max(x.slot0 - (x.slot0 === x.slot1 ? 0 : 20), Math.min(x.slot1, s)) - s))); blisko(Math.abs(w.najblizej.odleglosc), naj, 1e-6); assert.equal(w.wolno, naj <= UKLAD_LEWA.zasieg); assert.equal(w.powod === '', w.wolno);
      if (w.wolno) { const x = L.odcinki.find((y) => y.id === w.odcinek); assert.ok(w.slot >= x.slot0 - 20 && w.slot <= x.slot1); }
    }
    assert.equal(port.nazwa, 'Stacja PORT');
  });

  test(`${nazwa}: miejsca startu przy doku pokazują frachtowiec`, () => {
    for (const s of [o.obwod * .25, o.obwod * .5, o.obwod * .7, 150000]) { const k = Math.floor(nocneDoki21(o, s) / K), w = L.przeslo(k, {}); if (w.przeszkoda) continue; assert.deepEqual([w.co, w.dok], [C.dok, 2], `przęsło ${k}`); }
  });
}

test('Zjazdy: otwór w pokładzie zaczyna się tam, gdzie chowa się spód szyny, a portal stoi tam, gdzie mieści się kadr', () => {
  for (const [id, spod, strop, zapas, nachylenie, lico, dl] of [['stromy', 840, 650, 15, 32.6, -1486, 11.25], ['dlugi', 840, 650, 15, 21.8, -1534, 15.6], ['kolejki', 386 + POKLAD_LEWY.lawa, 150, 20, 39.3, -1048, 8.43]]) {
    const p = PROFILE_ZJAZDU[id], gdzie = (f) => { let x = 100; while (!f(x)) x += 5; return x; };
    blisko(p.wykop[0], gdzie((x) => zZjazdu(p, x) - spod < -847) - zapas, 1e-9, id); blisko(p.wykop[1], gdzie((x) => zZjazdu(p, x) + strop * Math.cos(Math.atan(nachylenieZjazdu(p, x))) < -930), 1e-9, id);
    let naj = 0; for (let x = 0; x < p.dl; x += 10) naj = Math.max(naj, -Math.atan(nachylenieZjazdu(p, x)) * 180 / Math.PI); blisko(naj, nachylenie, .06, id);
    blisko(zZjazdu(p, p.wykop[1]), lico, 1, id); blisko(p.dl / 1e3, dl, .0051, id); blisko(zZjazdu(p, p.dl), -3600, 1e-6); blisko(zZjazdu(p, p.dl + 5e3), -3600, 1e-6); blisko(zZjazdu(p, 0), p.z0, 0); blisko(nachylenieZjazdu(p, p.dl), 0, 1e-9);
  }
});

test('Układ jest czystym modułem: bez three, DOM i okna', () => {
  const t = readFileSync(new URL('../src/game/ringStocznia/lewa21.js', import.meta.url), 'utf8');
  assert.ok([...t.matchAll(/from '([^']+)'/g)].every((q) => /^\.\.?\//.test(q[1]) && !q[1].includes('/3d/')), 'tylko moduły gry'); assert.ok(!/\b(window|document|performance)\.|Math\.(random|hypot)\(/.test(t));
});
