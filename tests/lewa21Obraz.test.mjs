// Obraz lewej strony ringu (src/3d/lewa21) bez karty: pokład bez dziur, listy i budżet w całym mieście A i na reszcie ringu, poziomy bez dziur, przyloty
// i odloty, cień Słońca, WGSL z budowy three i rysunek na atrapie urządzenia. Reguła `lewa-strona-ringu`.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { ELEMENTY_MURU, zestawZPudelek } from './helpers/zestawLewej.mjs';
import { W_PELNY, W_WASKI, brzegOrbity21 } from '../src/game/ringStocznia/brzeg21.js';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../src/game/ringStocznia/wieze21.js';
import { CO_LEWA, MODULY_LEWA, POKLAD_LEWY, PRZESZKODA_LEWA, STATKI_LEWA, lewaOrbity21 } from '../src/game/ringStocznia/lewa21.js';
import { korpusOrbity21, montazOrbity21, planOrbity21, wierszeKorpusu21 } from '../src/game/ringStocznia/orbita21.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { siatkiPortowC } from '../src/3d/ringStocznia/portyC.js';
import { BARWY_STOCZNI } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { blachaTN } from '../src/3d/ringStocznia/mapyStoczni.js';
import { mapaTechnikiTN } from '../src/3d/ringStocznia/technikaTN.js';
import { DOKI_PRZESEL, wczytajLewaStrone, PROGI_LEWEJ } from '../src/3d/lewa21/lewaStrona.js';
import { LAKIERY, PAS } from '../src/3d/lewa21/material.js';
import { POLA_MIEJSCA, KAWALEK } from '../src/3d/lewa21/pula.js';
import { KOLUMNY, ZA_KRAWEDZIA, wierszePokladu } from '../src/3d/lewa21/wiersze.js';
import { PRZESUNIECIE_PARKINGU, ZNAKI_DROGI, mapaPokladu } from '../src/3d/lewa21/mapaPokladu.js';
import { RUCH_PARKINGU, pozaStatku, rozkladParkingu } from '../src/game/ringStocznia/ruchParkingu21.js';
import { widocznoscCpu } from '../src/3d/lewa21/cien.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';
import { oddajNieruchome } from '../src/gra/pamiec.js';

const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 };
const ring = (R, tor) => { const p = planOrbity21({ x: 3e6, y: -2e6, R }, SLONCE, HALA), o = p.orbita; if (tor) ustawPrzerwe21(o); return { o, S: p.srodek, lewa: lewaOrbity21(o), brzeg: brzegOrbity21(o), wiersze: wierszeKorpusu21(o) }; };
const Z = ring(6371000, true), RINGI = [['Ziemia', Z], ['Planeta 21', ring(5675000, true)], ['Ziemia bez toru', ring(6371000, false)]], { o, S, lewa, brzeg } = Z, K = o.krok, montaz = montazOrbity21(o), POCZATEK = { x: S.x + 9e5, y: S.y - 7e5 };
const slonce = uniform(new T.Vector3(.5, .4, .756).normalize()), zestaw = zestawZPudelek(), L = await wczytajLewaStrone({ orbita: o, lewa, montaz, wierszeKadluba: Z.wiersze, uklad: { srodekRingu: S, poczatek: POCZATEK }, slonce, alfa: .117, arkusz: blachaTN(), technika: mapaTechnikiTN(), zestaw });
/** Oko w osiach ringu: droga, bok, wysokość; kierunek patrzenia (wzdłuż lotu, ku kosmosowi, w górę). */
function kadr(s, bok, z, k = [1, 0, -.25], czas = 100, wiersze = 1080) {
  const a = o.kat - s / o.r, R = o.r + bok, ca = Math.cos(a), sa = Math.sin(a), n = k ? Math.hypot(...k) : 1, oko = { x: S.x + R * ca, y: S.y + R * sa, z };
  L.pozycja(oko, czas, true, k && { przod: [(k[0] * sa + k[1] * ca) / n, (-k[0] * ca + k[1] * sa) / n, k[2] / n], fov: 50, aspect: 16 / 9, viewH: wiersze }); return oko;
}

for (const [nazwa, q] of RINGI) test(`Pokład, ${nazwa}: wiersze rosną, sięgają za horyzont i mieszczą się wszędzie; pod halą C biegnie po krawędzi kadłuba`, () => {
  const W = wierszePokladu({ orbita: q.o, lewa: q.lewa, wierszeKadluba: q.wiersze, brzeg: q.brzeg }), N = q.o.liczba, k0 = q.o.krok, C = q.o.hala / k0; let najwiecej = 0;
  for (const sektor of [0, 1, 26, 120, 159, 160, 500, 857, 858, 5000, N / 2 | 0, -(N / 2 | 0), -3]) for (const kolej of [false, true]) for (const caly of [false, true]) {
    const n = W.wiersze(sektor, kolej, caly); najwiecej = Math.max(najwiecej, n); assert.ok(n <= W.MAX, `${n} wierszy`);
    for (let i = 1; i < n; i++) assert.ok(W.S[i] > W.S[i - 1]);
    if (caly) assert.ok(Math.abs(W.S[n - 1] - W.S[0] - q.o.obwod) < .5, 'cały pierścień jest zamknięty'); else { assert.ok(W.S[n - 1] > 2 * Math.acos(1 - q.o.wysokosc / q.o.r) * q.o.r - 24 * k0); for (let i = 1; i < n; i++) if (Math.abs(W.S[i]) < 50 * k0) assert.ok(W.S[i] - W.S[i - 1] < k0 + .1); }
  }
  // każde załamanie brzegu ma swój wiersz przy każdej odległości oka: bez niego daleki pokład wystawałby w kosmos
  const wezly = [...q.brzeg.wezly].filter((_, i) => !(i & 1)); assert.equal(wezly.length > 30, !!q.o.przerwa); for (const [sektor, caly] of [[0, false], [120, false], [700, false], [-1500, false], [0, true]]) { const n = W.wiersze(sektor, true, caly), S2 = [...W.S.subarray(0, n)]; for (const s of wezly) assert.ok(S2.some((x) => Math.abs(((x + sektor * k0 - s) / q.o.obwod + .5) % 1 - .5) * q.o.obwod < .03), `przęsło ${sektor}, cały ${caly}: brak wiersza w ${s}`); }
  // kadłub pod halą C leży 180 m niżej: wysokość pokładu na wierszach kadłuba zgadza się z jego wierzchołkami
  const profil = korpusOrbity21({ poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, 1, q.o, 0), j = profil.profil.findIndex((p) => p[0] === 1950 && p[1] === -842); assert.ok(j >= 0);
  q.wiersze.forEach((s, i) => { if (Math.abs(s - q.o.hala) < 20000) assert.ok(Math.abs(W.z(s) - profil.punkty[3 * (i * profil.profil.length + j) + 2]) < .01, `s ${s}`); }); assert.equal(W.z(q.o.hala), -1022); assert.equal(W.z(-20000), POKLAD_LEWY.z); void C; void najwiecej;
});

test('Pokład: siatka bez dziur poza otworami szyn, bez niczego nad odkrytym torem, licem w górę', () => {
  const g = L.poklad.mesh.geometry, pk = g.attributes.pk.array, poz = g.attributes.position.array, kol = KOLUMNY.length;
  for (const [sektor, kolej] of [[60, false], [60, true], [-7, true], [150, false], [900, true]]) {
    L.kolej(kolej); kadr((sektor + .4) * K, 0, 500); const ile = g.drawRange.count, ix = g.index.array, n = L.poklad.stan.wiersze; let pole = 0;
    for (let i = 0; i < ile; i += 3) {
      const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]], ds = [b, c].map((v) => pk[3 * v] - pk[3 * a]), db = [b, c].map((v) => pk[3 * v + 1] - pk[3 * a + 1]), P = ds[0] * db[1] - ds[1] * db[0], s = (sektor + (pk[3 * a] + pk[3 * b] + pk[3 * c]) / 3 / K), nr = s - o.liczba * Math.floor(s / o.liczba); pole += P / 2;
      if ([a, b, c].every((v) => v % (kol + 1) < kol)) assert.ok(P > 0, 'trójkąt licem w dół'); assert.ok(nr < 160 || nr > 858, `pokład nad torem, przęsło ${nr}`);
    }
    // pole siatki = pas od kei do krawędzi, która zmienia bok, minus przerwa na tor minus odsłonięte otwory
    const s0 = pk[0], s1 = pk[3 * (n * (kol + 1) - 1)], szer = KOLUMNY.at(-1) - KOLUMNY[0]; let brak = 0;
    for (let i = 2; i < brzeg.wezly.length; i += 2) { const a = brzeg.wezly[i - 2], b = brzeg.wezly[i], x = a - sektor * K, dl = b - a; if (x > s0 && x + dl < s1) brak += dl * (W_PELNY - (brzeg.wezly[i - 1] + brzeg.wezly[i + 1]) / 2); }
    for (let v = 0; v < n * (kol + 1); v++) { const s = pk[3 * v] + sektor * K; assert.ok(Math.abs(pk[3 * v + 2] - brzeg.szer(s)) < .2 && pk[3 * v + 1] <= brzeg.szer(s) + ZA_KRAWEDZIA + .2, `wierzchołek ${pk[3 * v + 1]} za krawędzią w ${s}`); }
    const zera = []; for (let i = 0; i < ile; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; if (Math.abs((pk[3 * b] - pk[3 * a]) * (pk[3 * c + 1] - pk[3 * a + 1]) - (pk[3 * b + 1] - pk[3 * a + 1]) * (pk[3 * c] - pk[3 * a])) < 1e-3 && [a, b, c].every((v) => v % (kol + 1) < kol)) zera.push(i); } assert.equal(zera.length, 0, 'trójkąty bez pola na wąskim brzegu'); const znak = (s) => s - o.obwod * Math.floor(s / o.obwod + .5), od = znak(160 * K - sektor * K), po = znak(858 * K - sektor * K); brak += Math.max(0, Math.min(s1, po) - Math.max(s0, od)) * szer;
    let otw = 0; for (const q of lewa.otwory) if ((kolej || q.rodzaj === 'basen') && Math.abs((q.od + q.do) / 2 - sektor * K) < 55 * K) { brak += (q.do - q.od) * (q.b1 - q.b0); otw++; } if (kolej && sektor < 100) assert.ok(otw > 3);
    assert.ok(Math.abs(pole - ((s1 - s0) * szer - brak)) < 1e-5 * pole + 2000, `przęsło ${sektor}, szyny ${kolej}: pole ${pole / 1e6} zamiast ${((s1 - s0) * szer - brak) / 1e6}`);
    for (let i = 0; i < 3 * n * (kol + 1); i++) if (!Number.isFinite(poz[i])) assert.fail('NaN');
  }
  // z daleka widać cały pierścień
  kadr(0, 0, 3e6, null); assert.equal(L.stan.rysunki, 2, 'pokład i linie muru'); assert.equal(L.poklad.stan.caly, true); L.kolej(false);
});

test('Mapa pokładu: opis przęseł z układu, a poziomy są średnimi', () => {
  const M = mapaPokladu(lewa, o.liczba, K, brzeg), w = {}, u = (l, k, q) => M.udzialy[4 * (M.od[l] + k) + q];
  for (let k = 0; k < o.liczba; k += 7) { lewa.przeslo(k, w); assert.equal(M.opis[4 * k], w.co); assert.equal(u(0, k, 2), w.co === CO_LEWA.dok ? 255 : 0); assert.equal(u(0, k, 0), w.kolej ? 255 : 0); if (w.przeszkoda === PRZESZKODA_LEWA.brama || w.co === CO_LEWA.nic) assert.equal(u(0, k, 3), 0, 'droga nie przechodzi przez bramę'); }
  // droga z kosmosu tylko na pełnym brzegu, za dokami jeden pas, przy samych szynach nic; tam, gdzie się kończy, ma znak
  const D = ZNAKI_DROGI, zn = (k) => M.opis[4 * (((k % o.liczba) + o.liczba) % o.liczba) + 2]; assert.equal(zn(57) & 3, 2); assert.equal(zn(47) & 3, 1); assert.equal(zn(65) & 3, 0); assert.equal(zn(5000), 2); assert.ok(zn(50) & D.drogaOd && zn(58) & D.drogaDo && zn(58) & D.pasDo && !(zn(50) & D.pasOd) && zn(47) & D.pasOd);
  for (const l of [3, 6, 9]) for (const k of [0, 4, 11]) for (let q = 0; q < 4; q++) { let sr = 0; const n = 2 ** l; for (let i = 0; i < n; i++) sr += u(0, k * n + i, q) / n; assert.ok(Math.abs(u(l, k, q) - sr) < l + 1, `poziom ${l}: ${u(l, k, q)} zamiast ${sr}`); }
  // łączniki parkingów: rysunek pokładu ma je w środku każdego modułu i nigdzie indziej
  const przes = (k) => (M.opis[4 * k + 1] & 64 ? PRZESUNIECIE_PARKINGU : 0); for (const p of lewa.parkingi) if (p.przyloty) for (let m = 0; m <= p.ile; m++) { const s = p.start + (m + .5) * K / 2, i = Math.floor(s / K), k = ((i % o.liczba) + o.liczba) % o.liczba, x = s - i * K - przes(k), f = (x / K * 2) % 1; if (m < p.ile) { assert.ok(Math.abs(f - .5) < .002, `${p.id} moduł ${m}: ${f}`); assert.ok(x > 0 && !(M.opis[4 * k + 1] & 128 && x > K / 2)); } else if (M.opis[4 * k + 1] & 64) assert.ok(M.opis[4 * k + 1] & 128 && x > K / 2, `${p.id}: łącznik bez modułu`); }
  const razem = M.od.at(-1) + M.dl.at(-1); assert.ok(razem <= M.szer * M.wys && M.wys < 64);
});

const KADRY = [['start', -18000, 19100, 1500, [0, -1, -.13]], ['po skręcie', -21500, 60, 1500, [1, 0, -.27]], ['stacja', -17000, 100, 1550, [1, .22, -.3]], ['M2', 109300, 60, 1500, [1, .06, -.27]], ['parking', 113200, 6300, -480, [.8, .55, -.35]], ['nad pokładem', -13300, 5300, -420, [1, .12, -.18]], ['fregata przy parkingu', 118000, 3000, -500, [.3, 1, -.1]], ['pod prąd', 125000, 0, 900, [-1, .1, -.2]], ['z góry', 113000, 2500, 9500, [.35, .35, -1]], ['zajezdnia', 13000, 500, 1200, [.5, 1, -.4]], ['reszta ringu', 5676000, 60, 1500, [1, .12, -.27]], ['orbita', 60000, 15000, 130000, [.45, 0, -1]]];
test('budżet: list wystarcza w każdym kadrze, a lewa strona mieści się w umowie', () => {
  for (const kolej of [false, true]) { L.kolej(kolej); for (const [n, s, b, z, k] of KADRY) for (const wiersze of [1080, 1600]) { kadr(s, b, z, k, 100, wiersze); assert.equal(L.stan.brak, 0, `${n}: zabrakło ${L.stan.brak}`); assert.ok(L.stan.trojkaty < 900000, `${n}: ${L.stan.trojkaty} trójkątów`); assert.ok(L.stan.rysunki <= 14, `${n}: ${L.stan.rysunki} rysunków`); if (wiersze === 1080 && kolej) console.log(`# ${n}: ${(L.stan.trojkaty / 1e3).toFixed(0)} tys. trójkątów, ${L.stan.rysunki} rysunków, statków ${L.stan.statki}, w ruchu ${L.stan.wRuchu}`); } }
  let naj = 0; for (let k = -40; k < 160; k++) { kadr((k + .5) * K, 0, 600, null); assert.equal(L.stan.brak, 0, `przęsło ${k}: ${L.stan.brak}`); naj = Math.max(naj, L.stan.trojkaty); } console.log(`# bez odsiewu kadrem najwięcej ${(naj / 1e6).toFixed(2)} mln trójkątów`);
  // siatki z miejscami i cieniem do 45 MB na karcie (umowa, punkt 16)
  const cele = L.cien.cele.reduce((q, c) => q + c.w.width * c.w.height * 4 + c.v.width * c.v.height, 0); console.log(`# na karcie: siatki i miejsca ${(L.stan.bajty / 1048576).toFixed(1)} MB, cień ${(cele / 1048576).toFixed(1)} MB`); assert.ok(L.stan.bajty + cele < 45 * 1048576);
});

test('Planeta 21: ten sam mur i pokład mieszczą się w listach w całym mieście, także z orbity', async () => {
  const q = RINGI[1][1], Q = await wczytajLewaStrone({ orbita: q.o, lewa: q.lewa, montaz: montazOrbity21(q.o), wierszeKadluba: q.wiersze, uklad: { srodekRingu: q.S, poczatek: q.S }, slonce, alfa: .003, arkusz: blachaTN(), technika: mapaTechnikiTN(), zestaw }), m = q.brzeg.miasta[0], oko = (s, bok, z) => { const a = q.o.kat - s / q.o.r, R = q.o.r + bok; Q.pozycja({ x: q.S.x + R * Math.cos(a), y: q.S.y + R * Math.sin(a), z }, 100, true, null); };
  let naj = 0; Q.kolej(true); for (let k = m.od - 6; k <= m.do + 3; k += 3) { oko((k + .5) * q.o.krok, 5000, 900); assert.equal(Q.stan.brak, 0, `przęsło ${k}: zabrakło ${Q.stan.brak}`); naj = Math.max(naj, Q.stan.trojkaty); } console.log(`# Planeta 21, nad parkingami bez odsiewu kadrem: ${(naj / 1e3) | 0} tys. trójkątów`); oko(120000, 60000, 334000); assert.equal(Q.stan.rysunki, 2); assert.equal(Q.stan.brak, 0); Q.dispose();
});

test('poziomy: każdy moduł w kadrze ma w każdym miejscu jedną całą postać albo parę w pasie progu', () => {
  L.kolej(true); const d = L.bufory.miejsca, z = L.biblioteka.zakres;
  for (const s of [-16000, -11000, 112000, 120500]) {
    const oko = kadr(s, 200, 700, null), wg = new Map(); let ile = 0;
    for (const r of [L.listy.rBlisko, L.listy.rProg]) for (let i = 0, juz = new Set(); i < r.l.ile; i++) {
      const nr = r.l.d[2 * i + 1], od = r.l.d[2 * i] & 0xffffff, m = nr * POLA_MIEJSCA; if (d[m + 7] === 1 || juz.has(nr + ':' + od)) continue; juz.add(nr + ':' + od);
      const k = [...z].find(([n, [a]]) => a === od && /:z\d$/.test(n)); if (!k) continue; const id = k[0].split(':')[0], miejsce = `${id}@${d[m + 8].toFixed(1)}`; if (!wg.has(miejsce)) wg.set(miejsce, { id, pasy: [], x: d[m], y: d[m + 1], bok: d[m + 9] }); wg.get(miejsce).pasy.push([d[m + 4], d[m + 5], r === L.listy.rProg]); ile++;
    }
    for (const [n, q] of wg) { const pasy = q.pasy.sort((a, b) => a[0] - b[0]); for (let i = 1; i < pasy.length; i++) { assert.equal(pasy[i][0], pasy[i - 1][1], `${n}: postacie nie stykają się: ${JSON.stringify(pasy)}`); assert.ok(pasy[i][2] && pasy[i - 1][2], `${n}: para bez szumu`); } if (pasy.length === 1 && !pasy[0][2]) assert.ok(pasy[0][0] < pasy[0][1]); }
    assert.ok(ile > 25, `modułów ${ile}`); void oko;
  }
  void PAS; void KAWALEK; void PROGI_LEWEJ;
});

test('doki: każdy, którego nie rysują przęsła ringu, ma sylwetę, a żaden nie stoi dwa razy', () => {
  L.kolej(false); const w = {}, z = L.biblioteka.zakres.get('Pochylnia-DAL:z2')[0], d = L.bufory.miejsca, k0 = 96, a = o.kat - (k0 + .3) * K / o.r, oko = { x: S.x + o.r * Math.cos(a), y: S.y + o.r * Math.sin(a), z: 1500 };
  for (const doki of [k0, k0 + 2, k0 - 3, NaN]) {
    L.pozycja(oko, 100, true, null, doki); const ile = new Map(); for (const r of [L.listy.rBlisko, L.listy.rProg, L.listy.rPrzod, L.listy.rTyl]) for (let i = 0; i < r.l.ile; i++) if ((r.l.d[2 * i] & 0xffffff) === z) { const k = k0 + Math.floor(d[r.l.d[2 * i + 1] * POLA_MIEJSCA + 8] / K); ile.set(k, (ile.get(k) ?? 0) + 1); }
    for (let k = k0 - 170; k <= k0 + 170; k++) { const dok = lewa.przeslo(k, w).co === CO_LEWA.dok, przesla = Math.abs(k - doki) <= DOKI_PRZESEL; assert.equal(ile.get(k) ?? 0, dok && !przesla ? 1 : 0, `przęsło ${k}, przęsła wokół ${doki}`); }
  }
});

/** Oko nad przęsłem `k0` bez odsiewu kadrem → Map(model → drogi jego egzemplarzy względem przęsła), dowolny poziom. */
function egzemplarze(k0, wzor) {
  const a = o.kat - (k0 + .3) * K / o.r, d = L.bufory.miejsca, zakresy = new Map([...L.biblioteka.zakres].filter(([n, z]) => z[1] && wzor.test(n)).map(([n, z]) => [z[0], n])), ile = new Map(); L.pozycja({ x: S.x + o.r * Math.cos(a), y: S.y + o.r * Math.sin(a), z: 1500 }, 100, true, null, NaN);
  for (const r of [L.listy.rBlisko, L.listy.rProg, L.listy.rPrzod, L.listy.rTyl, L.listy.rLinie, L.listy.rLinieDal]) for (let i = 0; i < r.l.ile; i++) { const n = zakresy.get(r.l.d[2 * i] & 0xffffff); if (!n) continue; const id = n.replace(/:.*/, ''), s = d[r.l.d[2 * i + 1] * POLA_MIEJSCA + 8]; if (!ile.has(id)) ile.set(id, []); if (!ile.get(id).some((q) => Math.abs(q - s) < 1)) ile.get(id).push(s); }
  return ile;
}
test('mur: każdy element układu stoi na swoim miejscu, przy oku i w dali, a kil i skraj tylko poza nim', () => {
  L.kolej(true); const k0 = 70, jest = egzemplarze(k0, new RegExp('^(' + Object.keys(ELEMENTY_MURU).join('|') + ')(~\\d)?:z')), ma = new Map(); let ile = 0;
  for (let k = k0 - 170; k <= k0 + 170; k++) brzeg.burta(k, (id, s, bok, kat, dl, odmiana) => { ile++; const n = id + (odmiana ? '~' + odmiana : ''); if (!ma.has(n)) ma.set(n, []); ma.get(n).push(s - k0 * K); });
  assert.ok(ile > 600, `elementów ${ile}`); assert.deepEqual([...jest.keys()].sort(), [...ma.keys()].sort()); for (const [n, l] of ma) { const q = jest.get(n); assert.equal(q.length, l.length, n); for (const s of l) assert.ok(q.some((x) => Math.abs(x - s) < 1), `${n} w ${s | 0} m`); }
  // skos: element leży wzdłuż krawędzi, a jego skrajne punkty wypadają na niej (4 m)
  const d = L.bufory.miejsca, z = L.biblioteka.zakres.get('gzyms:z2')[0]; let sprawdzone = 0;
  for (const r of [L.listy.rPrzod, L.listy.rTyl]) for (let i = 0; i < r.l.ile; i++) if ((r.l.d[2 * i] & 0xffffff) === z) { const m = r.l.d[2 * i + 1] * POLA_MIEJSCA, s = d[m + 8] + k0 * K, b = d[m + 9], kat = d[m + 11], pol = 473 * d[m + 6]; for (const zn of [-1, 1]) { const x = s + zn * pol * Math.cos(kat) / (1 + b / o.r), y = b + zn * pol * Math.sin(kat); assert.ok(Math.abs(brzeg.szer(x) - y) < 4, `gzyms w ${s | 0}: ${y | 0} zamiast ${brzeg.szer(x) | 0}`); sprawdzone++; } } assert.ok(sprawdzone > 250);
  // cień wieży: element za nią (Słońce świeci tu zza rufy) zna jej oś, a element daleko od wież nie ma żadnej
  const M65 = wiezeOrbity21(o).wieze.find((w) => w.id === 'M65'), lica = [...L.biblioteka.zakres].filter(([n]) => /^pas-waski.*:z/.test(n)).map(([, q]) => q[0]); slonce.value.set(.5, .4, .756).normalize(); let zCieniem = 0; const katK = o.kat - k0 * K / o.r, zRufy = slonce.value.x * Math.sin(katK) - slonce.value.y * Math.cos(katK) < 0 ? 1 : -1;
  for (const r of [L.listy.rBlisko, L.listy.rProg, L.listy.rPrzod]) for (let i = 0; i < r.l.ile; i++) if (lica.includes(r.l.d[2 * i] & 0xffffff)) { const m = r.l.d[2 * i + 1] * POLA_MIEJSCA, za = (d[m + 8] + k0 * K - M65.s) * zRufy; if (za > 0 && za < 1800) { assert.ok(d[m + 15] === -Math.fround(M65.bok) && Math.abs(d[m + 12] + k0 * K - M65.s) < 1, `element ${za | 0} m za wieżą: ${d[m + 15]} ${d[m + 12]}`); assert.ok(Math.abs(d[m + 7] - .4) < 1e-6); zCieniem++; } } assert.ok(zCieniem >= 2);
});

test('linie światła muru: dolna przez całe miasto, górna z przerwą w portach i bramach, a z orbity zostają same', () => {
  const m = brzeg.miasta[0], w = {}, suma = { 'linia-gorna': 0, 'linia-dolna': 0 }, konce = new Map(); let gora = 0;
  for (let k = m.od - 3; k <= m.do + 3; k++) { const p = lewa.przeslo(k, w).przeszkoda, wolne = k >= m.od && k <= m.do && [PRZESZKODA_LEWA.brak, PRZESZKODA_LEWA.zajezdnia, PRZESZKODA_LEWA.dworzec].includes(p); if (wolne) gora++; let ile = 0; L.linie.przeslo(k, (id, s, bok, kat, dl) => { suma[id] += dl * Math.cos(kat); ile += id === 'linia-gorna'; if (id === 'linia-gorna') assert.ok(Math.abs(bok - brzeg.szer(s) + 4) < .01); const pol = dl / 2 - 3; for (const zn of [-1, 1]) { const q = `${id}:${Math.round((s + zn * pol * Math.cos(kat)) / 20)}`; konce.set(q, [...(konce.get(q) ?? []), bok + zn * pol * Math.sin(kat)]); } }); assert.equal(ile, wolne ? 2 : 0, `przęsło ${k}`); }
  const dl = (m.do - m.od + 1) * K; assert.ok(Math.abs(suma['linia-dolna'] - dl) < .01 * dl, `dolna ${suma['linia-dolna']} zamiast ${dl}`); assert.ok(gora > 100 && Math.abs(suma['linia-gorna'] - gora * K) < .01 * dl);
  for (const [q, b] of konce) if (b.length === 2) assert.ok(Math.abs(b[0] - b[1]) < 3, `${q}: odcinki rozjechane o ${Math.abs(b[0] - b[1])}`);
  kadr(150000, 60000, 334000, null); assert.equal(L.stan.rysunki, 2); assert.equal(L.stan.brak, 0); assert.ok(L.stan.kawalki >= 2 * (m.do - m.od + 1) + 2 * gora - 1, `odcinków ${L.stan.kawalki}`);
});

for (const [nazwa, q] of RINGI.slice(0, 2)) test(`Krawędź pokładu i kadłuba to ta sama linia, ${nazwa}; wąski brzeg oddaje ponad 500 km² pokładu`, () => {
  const korpus = korpusOrbity21({ poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, 1, q.o, 0), k = korpus.profil.length, j = korpus.profil.findIndex((p) => p[0] === W_PELNY), m = q.brzeg.miasta[0], K1 = q.o.krok; let w = 0, wasko = 0;
  q.wiersze.forEach((s0, i) => { const s = s0 - q.o.obwod * Math.floor(s0 / q.o.obwod + .5); if (s < (m.od - 2) * K1 || s > (m.do + 1) * K1) return; const p = 3 * (i * k + j), b = Math.hypot(korpus.punkty[p], korpus.punkty[p + 1] + 1) - q.o.r; assert.ok(Math.abs(b - q.brzeg.szer(s)) < 1.2, `kadłub ${b} zamiast ${q.brzeg.szer(s)} w ${s}`); w++; }); assert.ok(w > 200);
  for (let s = m.od * K1 + 5; s < (m.do + 1) * K1; s += 10) wasko += (W_PELNY - q.brzeg.szer(s)) * 10; assert.ok(wasko > 5e8 && wasko < 5.6e8, `wycięte ${(wasko / 1e6) | 0} km²`); assert.equal(q.brzeg.szer(121000), W_WASKI);
});

test('statki stoją na łożach: miejsce, kurs i lakier z układu, a wolne łoża są puste', () => {
  kadr(-13000, 5000, 300, null); const p = lewa.parkingi.find((q) => q.id === 'PORT'), w = {}, d = L.bufory.miejsca, m = L.listy.mBlisko, sa = o.kat - L.stan.sektor * K / o.r, x0 = Math.round(o.r * Math.cos(sa)), y0 = Math.round(o.r * Math.sin(sa)); let zajetych = 0, trafionych = 0;
  for (let i = 0; i < p.miejsca; i++) {
    lewa.loze('PORT', i, w); const a = o.kat - w.s / o.r, x = (o.r + w.bok) * Math.cos(a) - x0, y = (o.r + w.bok) * Math.sin(a) - y0; let jest = 0;
    for (let k = m.od; k < m.od + m.ile; k++) { const j = k * POLA_MIEJSCA; if (d[j + 7] === 1 && Math.hypot(d[j] - x, d[j + 1] - y) < .2) { jest++; assert.ok(Math.abs(Math.sin(d[j + 3] - (a - Math.PI / 2 + w.kurs))) < 1e-4); assert.equal(d[j + 12], w.lakier); } }
    if (w.zajete) { zajetych++; if (jest) trafionych++; } else assert.equal(jest, 0, `łoże ${i} jest wolne`);
  }
  assert.ok(zajetych > 150 && trafionych === zajetych, `${trafionych} z ${zajetych}`);
});

test('lakiery statków w grze i w Blenderze to ta sama lista', () => {
  const py = readFileSync(new URL('../scripts/blender/lewa21/statki/barwy_statkow.py', import.meta.url), 'utf8'), lista = [...py.slice(py.indexOf('LAKIERY = [')).matchAll(/\('[^']+', \(([^)]+)\), \(([^)]+)\)\)/g)].map((m) => [m[1], m[2]].map((q) => q.split(',').map(Number)));
  assert.deepEqual(LAKIERY.map((q) => q.map((c) => [...c])), lista);
});

test('przyloty i odloty: płynnie, najwyżej dziesięć naraz, z dala od bram, dziobem w stronę lotu', () => {
  const wy = {}, w2 = {}, bramy = []; for (let i = 0; i < 12; i++) bramy.push(lukBramy21(o, i)); let najwiecejNaraz = 0;
  for (const id of ['PORT', 'M2', 'M2-P', 'TN-B']) {
    const p = lewa.parkingi.find((q) => q.id === id), R = rozkladParkingu(lewa, p); assert.ok(R.statki.length > 3, `${id}: ${R.statki.length} żywych łóż`);
    for (let t = 0; t < R.okres; t += 1.7) { let n = 0; for (const q of R.statki) { pozaStatku(R, q, t, wy); n += wy.jest && wy.leci; } najwiecejNaraz = Math.max(najwiecejNaraz, n); assert.ok(n <= 10, `${id}: naraz ${n}`); }
    for (const q of R.statki) { const m = STATKI_LEWA[q.model]; let droga = 0, stal = 0, brak = 0;
      for (let t = 0; t < R.okres; t += .05) {
        pozaStatku(R, q, t, wy); pozaStatku(R, q, t + .05, w2); brak += !wy.jest; stal += wy.jest && !wy.leci; if (!wy.jest || !w2.jest) continue; const ds = w2.s - wy.s, db = w2.bok - wy.bok, dz = w2.z - wy.z, v = Math.hypot(ds, db, dz) / .05; droga += v * .05; assert.ok(v < 560, `${id} ${m.id}: ${v | 0} m/s w ${t}`);
        let dk = Math.abs(w2.kurs - wy.kurs); dk = Math.min(dk, 2 * Math.PI - dk); assert.ok(dk < .06, `skok kursu ${dk}`); if (wy.leci && Math.hypot(ds, db) / .05 > 80) assert.ok(Math.cos(wy.kurs) * ds + Math.sin(wy.kurs) * db > .97 * Math.hypot(ds, db), 'leci bokiem');
        assert.ok(wy.z >= POKLAD_LEWY.loze - .01); if (wy.bok > 9000) for (const b of bramy) assert.ok(Math.abs(wy.s - b) > 1700, `${id}: ${Math.abs(wy.s - b) | 0} m od osi bramy`);
      }
      assert.ok(droga > 12000 && stal > 0 && brak > 0); }
    assert.ok(R.statki.every((q) => { pozaStatku(R, q, 1234.5, wy); pozaStatku(R, q, 1234.5 + 3 * R.okres, w2); return Math.abs(wy.bok - w2.bok) < .01; }), 'to samo po powrocie');
  }
  console.log(`# najwięcej naraz ${najwiecejNaraz}, nalot z ${RUCH_PARKINGU.daleko} m`);
});

for (const [nazwa, q] of RINGI.slice(0, 2)) test(`nalot omija wieże o co najmniej 60 m na każdym parkingu, ${nazwa}`, () => {
  const wieze = wiezeOrbity21(q.o).wieze.filter((w) => w.rodzaj !== 'molo'), wy = {}; let naj = Infinity, gdzie = '', parkingow = 0;
  for (const p of q.lewa.parkingi) if (p.przyloty && p.nalot) {
    parkingow++; const R = rozkladParkingu(q.lewa, p), blisko = wieze.filter((w) => w.s > p.od - 6000 && w.s < p.do + 6000);
    for (const st of R.statki) { const m = STATKI_LEWA[st.model]; for (let t = 0; t < R.okres; t += .1) { pozaStatku(R, st, t, wy); if (!wy.jest || !wy.leci) continue; if (wy.bok > 9800) assert.ok(Math.abs(wy.s - p.nalot.s) + m.szer / 2 < p.nalot.szer / 2 - 59, `${p.id}: ${m.id} poza oknem, ${(wy.s - p.nalot.s) | 0} m od osi`);
      const c = Math.cos(wy.kurs), s = Math.sin(wy.kurs); for (const w of blisko) { const ds = w.s - wy.s, db = w.bok - wy.bok, u = Math.abs(ds * c + db * s), v = Math.abs(db * c - ds * s), T = RODZAJE_WIEZ[w.rodzaj], d = Math.hypot(Math.max(0, u - m.dl / 2), Math.max(0, v - m.szer / 2)) - Math.max(T.rk, KLIN_KULI * T.kula.R); if (d < naj) { naj = d; gdzie = `${p.id}, ${m.id}, wieża ${w.id}`; } } } }
  }
  console.log(`# ${nazwa}: ${parkingow} parkingów z oknem, najbliżej wieży ${naj | 0} m (${gdzie})`); assert.ok(parkingow >= 8 && naj > 60, `${naj | 0} m: ${gdzie}`);
});

test('cień Słońca: po właściwej stronie także przy świetle od dziobu, miękki z wysokością, strop hali nie zasłania wszystkiego pod sobą', () => {
  // ściana wysoka na 300 m, gruba na 20: pole wysokości w rzucie wzdłuż światła
  const sciana = (L) => { const sh = L[0] / L[2]; return (s) => { let h = 0, dol = 1e9; for (let z = 0; z <= 300; z += 4) if (Math.abs(s + sh * z) < 12) { h = z; dol = Math.min(dol, z); } return [h, dol]; }; };
  for (const zwrot of [1, -1]) { const Ls = [zwrot * .6, 0, .8], f = sciana(Ls), widac = (s, a = .03) => widocznoscCpu((x) => f(x), s, 5000, Ls, a), dl = 300 * .6 / .8; assert.ok(widac(-zwrot * dl * .5) < .15, 'cień za ścianą'); assert.ok(widac(zwrot * dl * .5) > .95, 'Słońce przed ścianą'); assert.ok(widac(-zwrot * dl * 1.4) > .95); const szer = (a) => { let n = 0; for (let s = 0; s < 500; s += 4) { const v = widac(-zwrot * s, a); if (v > .1 && v < .9) n += 4; } return n; }; assert.ok(szer(.117) > 1.6 * szer(.03), 'większa tarcza, miększy brzeg'); }
  const strop = (s) => (Math.abs(s) < 28 ? [600, 580] : [0, 1e9]), wieza = (s) => (Math.abs(s) < 28 ? [600, 0] : [0, 1e9]), Lp = [0, 0, 1], pod = widocznoscCpu(strop, 0, 5000, Lp, .117); assert.ok(pod > .25 && pod < .9, `pod łukiem szerokim na 56 m, 600 m nad pokładem, jest półcień: ${pod}`); assert.equal(widocznoscCpu(wieza, 0, 5000, Lp, .117), 0, 'w pełnej bryle nie ma Słońca'); assert.equal(widocznoscCpu(strop, 400, 5000, Lp, .117), 1);
  // lista brył okna zawiera moduły i zaparkowane statki
  // cień wielkiej wieży i niskiej burty nad krawędzią: bryły są w oknie, a elementy wiszące pod pokładem nie zajmują w nim miejsca
  const rog = wiezeOrbity21(o).wieze.find((w) => w.id === 'R59'), wOknie = (wzor) => { let ile = 0; const zak = [...L.biblioteka.zakres].filter(([n]) => wzor.test(n)).map(([, z]) => z[0]); for (let i = 0; i < L.listy.lCien.ile; i++) ile += zak.includes(L.listy.lCien.d[2 * i] & 0xffffff); return ile; };
  L.kolej(true); kadr(rog.s, 500, 600); L.cien.praca.srodek = rog.s; L.zbudujCien(); assert.ok(wOknie(/^cien:wieza-rog$/) >= 1 && wOknie(/^cien:wieza-mur$/) >= 2 && wOknie(/^gzyms/) > 5); assert.equal(wOknie(/^(rama|pas-|spod-|slup)/), 0);
  L.kolej(true); kadr(-13000, 500, 600); L.cien.praca.srodek = -13000; L.zbudujCien(); assert.ok(L.cien.stan.kawalki > 300 && L.listy.lCien.brak === 0, `kawałków ${L.cien.stan.kawalki}, zabrakło ${L.listy.lCien.brak}`);
});

test('kadłub oddaje pokład: poziome pole znika z obu odmian kadłuba, reszta zostaje', () => {
  for (const [nazwa, q] of RINGI.filter((_, i) => i !== 1)) {
    const korpus = () => korpusOrbity21({ poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, 1, q.o, 0), pole = (k) => { const g = siatkiPortowC([], { x: 0, y: 0 }, slonce, k, BARWY_STOCZNI)[0].geometry, P = g.attributes.position.array, ix = g.index.array; let plaskie = 0, trojkaty = ix.length / 3; for (let i = 0; i < ix.length; i += 3) { const b = [0, 1, 2].map((e) => { const v = 3 * ix[i + e]; return [Math.hypot(P[v], P[v + 1] + 1) - q.o.r, P[v + 2], q.brzeg.szer((q.o.kat - Math.atan2(P[v + 1], P[v])) * q.o.r)]; }); const [p, q2, r] = [0, 1, 2].map((e) => 3 * ix[i + e]), gora = (P[q2] - P[p]) * (P[r + 1] - P[p + 1]) - (P[q2 + 1] - P[p + 1]) * (P[r] - P[p]) > 0; if (gora && b.every(([y, z, W]) => y > 1900 && y < W + 3 && z > -1100 && z < -800)) plaskie++; } g.dispose(); return { plaskie, trojkaty }; };
    const przed = pole(korpus()), po = pole(Object.assign(korpus(), { bezPokladu: true })); assert.ok(przed.plaskie > 5000, nazwa); assert.equal(po.plaskie, 0, nazwa); assert.ok(Math.abs(przed.trojkaty - po.trojkaty - przed.plaskie) < 1, `${nazwa}: ${przed.trojkaty - po.trojkaty} zamiast ${przed.plaskie}`);
  }
});

const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
test('materiały: WGSL się buduje i mieści w limitach karty', () => {
  // kadłub z brzegiem dostaje własny materiał z wykończeniem spodu, bez nowych danych w siatce; bez brzegu (dawny mały ring) zostaje przy materiale portów
  const korpus = (x) => siatkiPortowC([], { x: 0, y: 0 }, slonce, Object.assign(korpusOrbity21({ poklad: -842, polKanalu: 1540, dno: -2700, spod: -4350 }, 1, o, 0), { bezPokladu: true }, x), BARWY_STOCZNI)[0], kadlub = korpus({ brzeg }), dawny = korpus({});
  assert.notEqual(kadlub.material.name, dawny.material.name); assert.deepEqual(Object.keys(kadlub.geometry.attributes).sort(), Object.keys(dawny.geometry.attributes).sort()); assert.ok(kadlub.material.polygonOffset, 'kadłub ustępuje płytom muru, inaczej z daleka migoczą');
  const nazwy = []; for (const m of [...new Map(L.siatki.map((q) => [q.material, q])).values(), L.cien.siatka, kadlub]) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); const v = b.vertexShader, f = b.fragmentShader, n = m.material.name; nazwy.push(n);
    assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(v + f), n); for (const kod of [v, f]) { assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, n); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n); assert.ok((kod.match(/: texture_/g) || []).length <= 16, n); }
    for (const [, a, c] of (v + f).matchAll(/smoothstep\( (-?[\d.]+), (-?[\d.]+),/g)) assert.ok(+a < +c || +a === .16 || n.startsWith('Tor TN'), `${n}: smoothstep(${a}, ${c})`);      // .16 → −.22 ma `sterowniaTN`, ten sam kod działa w przęsłach ringu i na torze
     assert.ok(new Set(b.getAttributesArray().map((a) => a.name)).size <= 8, n);
  }
  assert.ok(nazwy.length >= 9, nazwy.join(', '));
});

test('rysunek na atrapie: po rozgrzewce żaden kadr ani okno cienia nie tworzy pipeline’u', async () => {
  const potoki = []; for (const n of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[n]; A.device[n] = (d) => { potoki.push(d.label); return f.call(A.device, d); }; }
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 1, 1e7); grupa.position.set(POCZATEK.x, POCZATEK.y, 0); grupa.add(...L.siatki); scena.add(grupa); kam.up.set(0, 0, 1);
  for (const m of L.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); for (const [n, a] of Object.entries(m.geometry.attributes)) assert.notEqual((a.data ?? a).usage, T.DynamicDrawUsage, m.name + ' ' + n); }
  await L.cien.przygotuj(renderer); kam.position.set(S.x + 6e6, S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.ok(po > 0 && po < 24, 'pipeline’y rozgrzewki ' + po);
  let okna = 0; for (const [, s, b, z, k] of KADRY) for (let klatka = 0; klatka < 7; klatka++) { const oko = kadr(s, b, z, k, 50 + klatka), przed = L.cien.stan.liczone; L.krok.update({ renderer }); if (L.cien.stan.liczone > przed) assert.ok(Math.abs(L.cien.uniformy.okno.value.x - (L.cien.stan.srodek - L.stan.sektor * K)) < .01 && L.cien.uniformy.jest.value === 1, 'nowe okno cienia rysowane jeszcze na starym miejscu'); kam.position.set(oko.x, oko.y, oko.z); kam.lookAt(oko.x, oko.y, oko.z - 1); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); okna = L.cien.stan.liczone; }
  assert.ok(okna >= 6, `okien cienia ${okna}`); assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []); assert.equal(L.stan.odDanych, true, 'kopie siatek zostały na stronie'); assert.equal(L.bufory.a, null);
});

test('mało śmieci pamięci: lot kanałem i postój', async () => {
  const oko = { x: 0, y: 0, z: 700 }, cam = { przod: [0, 0, 0], fov: 50, aspect: 16 / 9, viewH: 1080 }; let nr = 0; const klatka = (s) => { const k = o.kat - s / o.r; oko.x = S.x + o.r * Math.cos(k); oko.y = S.y + o.r * Math.sin(k); cam.przod[0] = Math.sin(k); cam.przod[1] = -Math.cos(k); cam.przod[2] = -.05; L.pozycja(oko, 100 + (nr++ % 600) / 60, true, cam); };
  for (const [nazwa, f, prog] of [['lot', (i) => klatka(112000 + (i % 400) * 8), 14000], ['postój', () => klatka(-13000), 3000]]) { for (let i = 0; i < 500; i++) f(i); const lim = 60 * prog, b = await untilSteady(() => allocatedBytes(f, 60), (v) => v < lim, { warm: () => { for (let i = 0; i < 60; i++) f(i); }, rounds: 25 }); console.log(`# ${nazwa}: ${Math.round(b / 60)} B na klatkę`); assert.ok(b < lim, `${nazwa}: ${Math.round(b / 60)} B na klatkę`); }
});

test('zestaw z gry: każdy model układu jest, leży w swoim miejscu, a całość mieści się w budżecie', async () => {
  const stare = globalThis.fetch; globalThis.self ??= globalThis; globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
  let Q; try { Q = await wczytajLewaStrone({ orbita: o, lewa, montaz, wierszeKadluba: Z.wiersze, uklad: { srodekRingu: S, poczatek: POCZATEK }, slonce, alfa: .117, arkusz: blachaTN(), technika: mapaTechnikiTN() }); } finally { globalThis.fetch = stare; }
  const zle = []; for (const [id, m] of Object.entries(MODULY_LEWA)) if (m.zestaw === 'poklad') { const q = Q.zestaw.moduly.get(id); if (!q) { zle.push(id + ': brak'); continue; } const p = q.poziomy[0].pudlo; if (p[1] < m.bok[0] - 25 || p[4] > m.bok[1] + 65 || p[2] < m.z[0] - 160 || p[5] > m.z[1] + 10) zle.push(`${id}: ${p.map((v) => v | 0)} poza ${m.bok} × ${m.z}`); if (q.poziomy[0].trojkaty < q.poziomy[1].trojkaty) zle.push(id + ': poziomy'); }
  for (const [id, [dl, y0, y1, z0, z1, , , , odmian]] of Object.entries(ELEMENTY_MURU)) { const m = Q.zestaw.moduly.get(id); if (!m) { zle.push(id + ': brak elementu muru'); continue; } for (const q of [m, ...m.odmiany.values()]) { const p = q.poziomy[0].pudlo; if (Math.abs(p[3] - p[0] - dl) > 60 || p[1] < y0 - 90 || p[4] > y1 + 130 || p[2] < z0 - 130 || p[5] > z1 + 180) zle.push(`${q.id}: ${p.map((v) => v | 0)} poza ${[y0, z0, y1, z1]}`); } if (m.odmiany.size !== odmian - 1) zle.push(`${id}: odmian ${m.odmiany.size + 1}`); }
  assert.deepEqual(zle, []); for (const q of STATKI_LEWA) assert.ok(Q.zestaw.statki.get(q.id), 'statek ' + q.id);
  for (const q of [...Q.zestaw.moduly.values()].flatMap((m) => [m, ...m.odmiany.values()])) for (const g of q.poziomy) for (let i = 3; i < g.kol.length; i += 4) if (Math.abs(g.kol[i] / 65535 - .35) < .012) assert.fail(q.id + ': okna mieszkań (.35)');
  const stary = L.pozycja; let naj = 0; for (const kolej of [false, true]) { Q.kolej(kolej); L.pozycja = Q.pozycja; try { for (const [n, s, b, z, k] of KADRY) for (const wiersze of [1080, 1600]) { kadr(s, b, z, k, 100, wiersze); assert.equal(Q.stan.brak, 0, `${n}: zabrakło ${Q.stan.brak}`); naj = Math.max(naj, Q.stan.trojkaty); assert.ok(Q.stan.trojkaty < 6e5 && Q.stan.rysunki <= 13, `${n}: ${Q.stan.trojkaty} trójkątów, ${Q.stan.rysunki} rysunków`); } } finally { L.pozycja = stary; } }
  const cele = Q.cien.cele.reduce((q, c) => q + c.w.width * c.w.height * 4 + c.v.width * c.v.height, 0), MB = (Q.stan.bajty + cele) / 1048576; console.log(`# zestaw gry: najwięcej ${(naj / 1e3) | 0} tys. trójkątów, na karcie ${MB.toFixed(1)} MB`); assert.ok(MB < 33); Q.dispose();
});

test('Pamięć strony (`src/gra/pamiec.js`) nie oddaje tablic, które lewa strona zapisuje w biegu: po oddaniu przebudowa w innym miejscu mieści się w buforach', () => {
  const D = new WeakMap(), get = (q) => { let d = D.get(q); if (!d) D.set(q, d = {}); return d; }, bufor = (a) => (a.isInterleavedBufferAttribute ? a.data : a), renderer = { backend: { get }, _attributes: { update(a) { get(bufor(a)).buffer ??= 1; } } };
  const sc = new T.Scene(); for (const m of [L.poklad.mesh, ...L.siatki]) sc.add(new T.Mesh(m.geometry, m.material)).children.at(-1).name = m.name; L.kolej(true); kadr(60.4 * K, 0, 500); oddajNieruchome(renderer, sc, true);
  for (const m of sc.children) for (const a of [m.geometry.index, ...Object.values(m.geometry.attributes)]) a && bufor(a).onUploadCallback?.();      // karta skończyła wysyłkę
  for (const [s, z] of [[-7.4, 300], [112.2, 0], [150.5, 900]]) { kadr(s * K, 0, z); for (const m of sc.children) for (const [n, a] of [['index', m.geometry.index], ...Object.entries(m.geometry.attributes)]) if (a) { const b = bufor(a); for (const q of b.updateRanges) assert.ok(q.start + q.count <= b.array.length, `${m.name}, ${n}: wysyłka ${q.start} + ${q.count} z tablicy ${b.array.length}`); } }
  assert.ok(L.poklad.mesh.geometry.attributes.position.array.some((v) => v !== 0), 'pokład ma z czego powstać');
});
