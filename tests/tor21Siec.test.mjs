// SIEĆ KOLEI RINGU: droga jako lista odcinków (`trasa21.js`), dane miast, zwrotnice i cele (`siec21.js`), odcinki z pokładu (`zbiorcze21.js`), tor główny pod miastem A i powrót do
// portu (`tunelA21.js`). Duża Ziemia i Planeta 21. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5–7, 11 i 16.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { utworzLewa21 } from '../src/game/ringStocznia/lewa21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { PRZERWA_21, ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { PASMO_DROGI, S_OBWODU, S_POWROTU, Z_TORU, naObwodzie, naPowrocie, nrDrogi, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { CELE_KOLEI, MIASTA_KOLEI, PRZERWY_12, celKolei, nastepnaZwrotnica, orbitaZLiczb, sprawdzWyjscie, utworzTraseSieci21, wyjsciaJawne } from '../src/game/tor21/siec21.js';
import { MOST_A, RUCH_TUNELU_A, WYRZUT_PORT } from '../src/game/tor21/tunelA21.js';
import { utworzZbiorczy } from '../src/game/tor21/zbiorcze21.js';
import { opisKolei } from '../src/gra/tor/opisKolei.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const DEG = 180 / Math.PI, DT = 1 / 60, M = wymiaryStoczni(undefined, 'C'), dl = Math.sqrt, zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const orbita = (R, tor = true) => { const o = planOrbity21({ R, x: 0, y: 0 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M).orbita; if (tor) ustawPrzerwe21(o); return o; };
const RINGI = [['Ziemia', 6371000], ['Planeta 21', 5675000]].map(([nazwa, R]) => { const o = orbita(R); return { nazwa, R, o, T: utworzTraseSieci21(o), dawna: utworzTrase21(o, { rozjazdy: true }) }; });
const poza = (T, s, bok = 0, nad = 0) => T.poza(s, bok, nad, {}), odleglosc = (p, q) => dl((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2);
const kierunek = (p) => [Math.cos(p.kurs) * Math.cos(p.kat), Math.sin(p.kurs) * Math.cos(p.kat), Math.sin(p.kat)];
const kat = (p, q) => { const a = kierunek(p), b = kierunek(q), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return Math.asin(Math.min(1, dl(c[0] ** 2 + c[1] ** 2 + c[2] ** 2))) * DEG; };

// AGENT: obiekt ma od razu wszystkie pola, a liczby są ułamkowe: inaczej silnik pakuje je do osobnych pudełek i pomiar widzi śmieci, których w grze nie ma. Próg zostawia miejsce na
// pojedynczą zapakowaną liczbę, najmniejszy obiekt z trzema polami już się w nim nie mieści. Test stoi pierwszy, zanim inne przyzwyczają silnik do obu planet naraz.
test('krok jazdy na pokładzie, w tunelu i w drodze do portu nie tworzy obiektów', async () => {
  const { T } = RINGI[0];
  for (const [nazwa, s0, s1] of [['pokład i tunel boczny', 1e9 - 14000, 1e9 + 70000], ['tor główny', 3e8 + 1e5, 3e8 + 3e5], ['do portu', 4e8 + 1, 4e8 + 4e5]]) {
    const st = { s: s0 + .5, v: .5, wybor: 'zjazd', wyjscie: 'port', priorytet: true }, krok = () => { T.krok(st, DT); if (st.s > s1 || st.s < s0) { st.s = s0 + .5; st.v = .5; } }, n = 20000;
    for (let i = 0; i < 40000; i++) krok(); const bajty = await untilSteady(() => allocatedBytes(krok, n), (b) => b / n < 24, { warm: () => { for (let i = 0; i < 40000; i++) krok(); } }); assert.ok(bajty / n < 24, `${nazwa}: ${(bajty / n).toFixed(1)} B na krok`);
  }
});

const WZORZEC = JSON.parse(readFileSync(new URL('./helpers/tor21DrogaWzorzec.json', import.meta.url)));
for (const { nazwa, R } of RINGI) test(`${nazwa}: trzy dzisiejsze drogi liczą się dokładnie tak jak przed listą odcinków`, () => {
  const W = WZORZEC.ringi[nazwa], T = utworzTrase21(orbita(R, false), { rozjazdy: true }), w = {}, bity = process.versions.v8.split('.')[0] === WZORZEC.v8.split('.')[0];      // inny silnik może zaokrąglać sinusy o jeden bit inaczej
  const rowne = (a, b, opis) => (bity ? assert.equal(a, b, opis) : assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)), opis));
  W.miejsca.forEach((q, i) => { const s = q[0]; T.poza(s, i0(W.miejsca, i) % 3 * 400 - 400, i0(W.miejsca, i) % 2 * 150, w); [w.x, w.y, w.z, w.kurs, w.kat, w.przechyl, T.limit(s), T.doKonca(s), T.sRingu(s)].forEach((v, k) => rowne(v, q[k + 1], `${s}, pole ${k}`)); });
  for (const [k, s, wybor] of [['zjazd', T.sStart, 'zjazd'], ['prosto', T.sStart, 'prosto'], ['powrot', S_POWROTU, 'prosto']]) { const st = { s, v: 0, wybor }, l = W.jazda[k]; let n = 0; for (let i = 0; i < 90 * 60; i++) { const x = T.krok(st, DT); if (i % 120 === 0 || x) { rowne(st.s, l[n][0], `${k}, próbka ${n}`); rowne(st.v, l[n][1], `${k}, próbka ${n}`); n++; } if (x) break; } assert.equal(n, l.length); }
});
/** Numer próbki w jej drodze: każda z trzech dróg zaczynała liczyć od zera. */
function i0(l, i) { let n = 0; for (let j = 1; j <= i; j++) n = nrDrogi(l[j][0]) === nrDrogi(l[j - 1][0]) ? n + 1 : 0; return n; }

test('numer drogi: każdy odcinek ma swoje pasmo, a nowe nie udają powrotu z Palma Nova ani obwodu', () => {
  for (const [s, nr] of [[-60000, 0], [3.9e7, 0], [S_OBWODU, 1], [S_POWROTU - 20000, 2], [S_POWROTU + 5e5, 2], [3e8 + 1000, 3], [4e8, 4], [1e9 - 14110, 10], [1.5e9 + 2.5e5, 15], [NaN, 0]]) assert.equal(nrDrogi(s), nr, String(s));
  for (const nr of [3, 4, 10, 11, 15, 20, 30]) for (const u of [-15000, 0, 4e5]) { const s = nr * PASMO_DROGI + u; assert.ok(!naPowrocie(s) && !naObwodzie(s), `odcinek ${nr}`); }
  assert.ok(naPowrocie(S_POWROTU - 20000) && naPowrocie(S_POWROTU + 1e6) && naObwodzie(S_OBWODU));
});

for (const { nazwa, o, T, dawna } of RINGI) {
  const S = T.siec, K = o.krok, L = S.lewa;

  test(`${nazwa}: sieć ma PORT, M1…M5, tor główny i powrót, a dzisiejsze drogi zostają bez zmian`, () => {
    assert.deepEqual(S.odcinki.map((q) => q.nr).sort((a, b) => a - b), [3, 4, 10, 11, 12, 13, 14, 15]); assert.deepEqual(S.stacje.map((q) => q.id), ['PORT', 'M1', 'M2', 'M3', 'M4', 'M5']);
    for (const s of [-14000, 200 * K, 300 * K, 900 * K, S_OBWODU + 3e5, S_OBWODU + 1.2e6, S_POWROTU + 2e5]) { assert.deepEqual(poza(T, s, 100, 50), poza(dawna, s, 100, 50)); if (s < S_OBWODU + 1e6 || s > S_POWROTU / 1.3) assert.equal(T.limit(s), dawna.limit(s)); assert.equal(T.limit(s, 'prosto'), dawna.limit(s)); }
    // bez wyboru „prosto” dzisiejszy koniec przed Bramą zostaje drugim wyjściem
    const st = { s: S_POWROTU, v: 0, wybor: 'prosto', wyjscie: 'prosto' }, d = { ...st }; for (let i = 0; i < 60 * 50; i++) { const a = T.krok(st, DT), b = dawna.krok(d, DT); assert.ok(st.s === d.s && st.v === d.v && a === b); if (a) break; }
    assert.equal(utworzTraseSieci21(orbita(6371000, false)).siec, null, 'ring bez przerwy nie ma stacji');
  });

  test(`${nazwa}: worker z samych liczb liczy ten sam układ co strona`, () => {
    const z = orbitaZLiczb(structuredClone({ r: o.r, kat: o.kat, krok: K, obwod: o.obwod, liczba: o.liczba, przerwa: o.przerwa })); assert.deepEqual(utworzLewa21(z).odcinki, L.odcinki);
  });

  test(`${nazwa}: na każdym styku odcinków miejsce zgadza się co do milimetra, a kierunek co do 0,01°`, () => {
    const styk = (a, b, opis) => { const p = poza(T, a), q = poza(T, b); assert.ok(odleglosc(p, q) < 1e-3, `${opis}: ${odleglosc(p, q)} m`); assert.ok(kat(p, q) < .01 && Math.abs(zawin(p.przechyl - q.przechyl)) * DEG < .01, `${opis}: ${kat(p, q)}°`); };
    for (const q of S.stacje) { const s = q.s0 + q.dl; styk(s, 3 * PASMO_DROGI + q.dl, q.id + ' → tor główny'); assert.ok(Math.abs(T.naZwrotnicy(s - 100, s + 50) - 3 * PASMO_DROGI - q.dl - 50) < 1e-6); assert.equal(T.naZwrotnicy(s - 100, s - 50), s - 50); }
    const w = S.glowny.dl; styk(3 * PASMO_DROGI + w, w, 'tor główny → odkryty tor'); assert.ok(Math.abs(T.naZwrotnicy(3 * PASMO_DROGI + w - 9, 3 * PASMO_DROGI + w + 1) - w - 1) < 1e-6); assert.ok(w / K > 191.7 && w / K < 192.3);
    const u = S_OBWODU + S.port.u; assert.ok(Math.abs(T.sRingu(u) - MOST_A.przeslo * K) < 1e-3);
    { const s = T.naZwrotnicy(u - 1, u + 1e-6); assert.equal(nrDrogi(s), 4); styk(u + 1e-6, s, 'pas powrotny → most'); }
    // krok, który mija zwrotnicę w połowie, trafia w to samo miejsce ringu, a most dopiero się od niego odrywa
    for (const d of [200, 550]) { const p = poza(T, u + d), q = poza(T, T.naZwrotnicy(u - 1, u + d)); assert.ok(dl((p.x - q.x) ** 2 + (p.y - q.y) ** 2) < 1e-3 && Math.abs(p.z - q.z) < .3); }
    assert.equal(nrDrogi(T.naZwrotnicy(u - 1, u + 1, 'prosto', 'prosto')), 1);
  });

  test(`${nazwa}: czasy, tempo obrotu i prędkości: PORT → Palma Nova, powrót, dookoła i wszystkie odcinki pokładu`, () => {
    /** Cała jazda co 1/60 s: czas, największe tempo obrotu na nowych odcinkach, prędkość na przęśle 228, największa niezgodność prędkości z drogą i przyspieszenie. */
    const jedz = (s, wybor, wyjscie) => { const st = { s, v: 0, wybor, wyjscie }, w = { t: 0, zjazd: 0, powrot: 0, v228: 0, blad: 0, hamuje: 0, naTor: 0, Brama: 0 }; let p = poza(T, s), v0 = 0;
      for (; w.t < 130; w.t += DT) { const bylo = st.s, koniec = T.krok(st, DT); if (koniec) break; const nr = nrDrogi(st.s), q = poza(T, st.s), tempo = kat(p, q) / DT; if (nr >= 10 || nr === 3) w.zjazd = Math.max(w.zjazd, tempo); if (nr === 4) w.powrot = Math.max(w.powrot, Math.abs(zawin(q.kurs - p.kurs)) / DT * DEG, Math.abs(q.kat - p.kat) / DT * DEG);      // skręt i pochylanie osobno, tak jak liczy je umowa dla obwodu
        if (nr === 4 && nrDrogi(bylo) === 1) w.v228 = st.v; if (nr === 0 && nrDrogi(bylo) === 3) w.naTor = w.t; if (!w.Brama && nr === 3 && T.sRingu(st.s) > T.sA) w.Brama = w.t; if ((nr >= 10 || nr === 3 || nr === 4) && st.v > 50) w.blad = Math.max(w.blad, Math.abs(odleglosc(p, q) / ((v0 + st.v) / 2 * DT) - 1)); w.hamuje = Math.min(w.hamuje, (st.v - v0) / DT); v0 = st.v; p = q; }
      w.s = st.s; w.v = st.v; return w; };
    const A = jedz(10 * PASMO_DROGI + L.odcinki[0].slot0, 'zjazd'); assert.ok(Math.abs(A.t - 69) < 2, `PORT → Palma Nova ${A.t}`); assert.equal(A.s, T.sKorony); assert.ok(A.Brama > 21 && A.Brama < 24 && A.naTor > 23 && A.naTor < 26);
    const B = jedz(S_POWROTU, 'prosto'); assert.ok(Math.abs(B.t - 63) < 2, `powrót ${B.t}`); assert.equal(B.s, S.powrot.koniec); assert.equal(B.v, 500); assert.ok(B.v228 > 20000 && B.v228 <= 34000, `na przęśle 228 ${B.v228}`); assert.ok(B.powrot < 24, `powrót ${B.powrot}°/s`); assert.ok(B.hamuje > -40000);
    const p = poza(T, B.s), r = dl(p.x * p.x + p.y * p.y); assert.ok(Math.abs(T.sRingu(B.s) - WYRZUT_PORT.korona) < 1e-6 && Math.abs(r - o.r) < 1e-6 && Math.abs(p.z) < 1e-6, 'puszczenie na płaszczyźnie gry, na środku kanału');
    const doR01 = poza(T, WYRZUT_PORT.korona - 5000); assert.ok(((doR01.x - p.x) * Math.cos(p.kurs) + (doR01.y - p.y) * Math.sin(p.kurs)) / 5000 > .99, 'dziobem do R01');
    const C = jedz(10 * PASMO_DROGI + L.odcinki[0].slot0, 'prosto'); assert.ok(Math.abs(C.t - 97) < 2, `PORT → dookoła → port ${C.t}`); assert.equal(nrDrogi(C.s), 4);
    for (const q of L.odcinki) for (const slot of new Set([q.slot0, q.slot1])) { const w = jedz(q.nr * PASMO_DROGI + slot, 'zjazd'); assert.ok(w.zjazd < 19, `${q.id}: ${w.zjazd.toFixed(1)}°/s`); assert.ok(w.t > 61 && w.t < 80, `${q.id}: ${w.t.toFixed(1)} s`); assert.ok(w.blad < .003, `${q.id}: prędkość wzdłuż szyny, błąd ${w.blad}`); }
    assert.ok(Math.abs(T.czasPrzejazdu(DT, 'prosto', S_POWROTU) - B.t) < .1 && Math.abs(T.czasPrzejazdu(DT, 'zjazd', 10 * PASMO_DROGI + L.odcinki[0].slot0) - A.t) < .1);
  });

  test(`${nazwa}: droga do końca maleje przez całą jazdę, także na zwrotnicach, a kop przed kotwicą zapowiada się już w tunelu`, () => {
    for (const [s, wybor] of [[1e9 - 14110, 'zjazd'], [S_POWROTU, 'prosto'], [1.2e9 + 115000, 'zjazd']]) { const st = { s, v: 0, wybor }; let z = T.doKonca(s), n = 0; while (!T.krok(st, 1 / 30) && n++ < 4000) { const d = T.doKonca(st.s, st.wyjscie); assert.ok(d < z + 2, `${st.s}: ${d} po ${z}`); z = d; } assert.ok(z < 40); }
    const w = {}; T.nastepnyKop(3e8 + 2e5, w); assert.ok(Math.abs(w.droga - (239 * K - 2e5)) < 1e-6 && w.v === 30000); T.nastepnyKop(4e8 + 1e5, w); assert.equal(w.droga, Infinity);
  });

  test(`${nazwa}: most sprowadza z pasa powrotnego na tor główny, nad małymi pasami, a jego opuszczone iglice leżą w szynach obu pasów`, () => {
    const P = S.powrot, a = {}, bok = (q) => dl(q.x * q.x + q.y * q.y) - o.r;
    for (let u = 0; u <= 53000; u += 250) {
      P.poza(u, 0, 0, a); const y = bok(a), h = a.z - Z_TORU; for (const pas of [-1550, -2200]) if (Math.abs(y - pas) < 700) assert.ok(h > 850, `u ${u}: ${h.toFixed(0)} m nad pasem ${pas}`);
      if (P.iglica(u)) { P.poza(u, 0, 0, a, 0); assert.ok(Math.abs(bok(a) - (u < 26000 ? -3550 : 0)) < 1e-3 && Math.abs(a.z - Z_TORU) < 1e-6 && Math.abs(a.przechyl) < 1e-9, `iglica w ${u}`); }
    }
    assert.ok(P.sMostu - 53000 > 199 * K && RUCH_TUNELU_A.most <= 34000);
    // za Koroną jedzie już tylko pusta platforma: bez skoku pochylenia przy puszczeniu i tylko w dół
    const q = {}, r = {}; T.poza(P.koniec, 0, 0, q); T.pozaPustej(P.koniec, 0, r); assert.ok(odleglosc(q, r) < 1e-6 && kat(q, r) < 1e-6); let z = r.z; for (let u = P.koniec + 50; u < P.pusta.znika; u += 50) { T.pozaPustej(u, 0, r); assert.ok(r.z <= z + 1e-9); z = r.z; } assert.ok(Math.abs(z - Z_TORU) < 1e-6);
  });

  test(`${nazwa}: szyna wsiadania to drugi pas obok osi kanału: rzecz z pasa bocznego liczy bok od kanału, okręt od szyny`, () => {
    const s = 1e9 - 14110, a = poza(T, s), b = T.poza(s, 2900, 0, {}, true); assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.kurs - b.kurs) < 1e-12 && Math.abs(a.z) < 1e-9 && Math.abs(a.kat) < 1e-5); assert.equal(T.sRingu(s), -14110);
  });

  test(`${nazwa}: kierunki: bez wyboru do portu, tajnego zjazdu nie ma na znaku, w panelu ani na liście celów, a rdzeń odmawia go bez klucza`, () => {
    const Z = S.zwrotnice, tajny = MIASTA_KOLEI.find((m) => m.tajny).tajny, stary = Z.find((z) => z.id === tajny.id); assert.ok(stary && tajny.nr === 20 && tajny.jawny === false);
    for (const z of Z) for (const w of wyjsciaJawne(z)) assert.ok(w.id !== tajny.id && !/star|zero|zapad/i.test(w.nazwa));
    assert.ok(CELE_KOLEI.every((c) => c.id !== tajny.id) && celKolei(tajny.id) === null); assert.deepEqual(CELE_KOLEI.map((c) => c.id), ['PN', 'dookola']);
    // odmowa brzmi tak samo jak przy zmyślonej nazwie; z kluczem wiadomo tylko, że zjazd jest zamknięty, bo jeszcze go nie ma
    assert.deepEqual(sprawdzWyjscie(stary, tajny.id), sprawdzWyjscie(stary, 'zmyślony')); assert.deepEqual([sprawdzWyjscie(stary, tajny.id, ['kod']).ok, sprawdzWyjscie(stary, 'prosto').ok], [false, true]); assert.notEqual(sprawdzWyjscie(stary, tajny.id, ['kod']).powod, sprawdzWyjscie(stary, tajny.id).powod);
    assert.equal(T.odcinek(20 * PASMO_DROGI + 100).nr, 2, 'odcinka 20 jeszcze nie ma');
    // zwrotnica, na której jest co wybrać: tajna nigdy nie jest „następna”
    for (const [s, id] of [[1e9 - 14110, 'rozjazd'], [3e8 + 1e5, 'rozjazd'], [T.sStart, 'rozjazd'], [T.sRozjazdu + 1, null], [S_POWROTU, 'port'], [S_OBWODU + 1000, 'port'], [S_OBWODU + S.port.u + 1, null], [4e8 + 1000, null]]) assert.equal(nastepnaZwrotnica(T, s)?.id ?? null, id, String(s));
    const panel = JSON.stringify(opisKolei({ stacja: 'PORT', blisko: true, faza: null, wolno: true, przede: 2, czas: 20, droga: false, wStrefie: true, odleglosc: 0 }, { okret: 'Custos', platforma: 'platforma-fregata', czasJazdy: 69 })); assert.ok(!panel.includes(tajny.id) && !/stary pas/i.test(panel));
  });
}

test('miejsce na dwanaście miast: przerwy się nie stykają, pierwsza to dzisiejsza, a odcinek z numerem następnego miasta działa tak samo', () => {
  const o = RINGI[0].o, K = o.krok, B = RINGI[0].T.siec, q = B.lewa.odcinki[0]; assert.equal(PRZERWY_12.length, 12); assert.deepEqual([...PRZERWY_12[0]], [PRZERWA_21.od, PRZERWA_21.do]);
  PRZERWY_12.forEach(([a, b], i) => { const n = PRZERWY_12[i + 1]?.[0] ?? PRZERWY_12[0][0] + o.liczba; assert.ok(b - a > 690 && b - a < 705 && n - b > 900, `przerwa ${i}: miasto ${n - b} przęseł`); });
  assert.equal(new Set(MIASTA_KOLEI.flatMap((m) => [m.glowny, m.powrot, m.tajny?.nr]).filter(Number.isFinite)).size, 3);
  // ten sam odcinek 1948 przęseł dalej, z numerem 30 i własnym torem głównym
  const d = 1948 * K, r = { ...q, szczyt: q.szczyt + d, stopa: q.stopa + d, wykop: q.wykop.map((x) => x + d), portal: q.portal.map((x) => x + d), komora: q.komora.map((x) => x + 1948), bokDrogi: q.bokDrogi.map(([s, y]) => [s + d, y]) };
  const a = utworzZbiorczy(o, q, { glowny: 3, kres: 2e6, etapy: [], blokuje: [] }), b = utworzZbiorczy(o, r, { nr: 30, glowny: 33, kres: 2e6 + d, etapy: [], blokuje: [] }), p = {}, w = {};
  for (let u = -14110; u < 71800; u += 777) { a.os(u, p); b.os(u + d, w); assert.ok(Math.abs(p.z - w.z) < 1e-5 && Math.abs(p.kat - w.kat) < 1e-9 && Math.abs(a.bok(u) - b.bok(u + d)) < 1e-6 && Math.abs(a.limit(u) - b.limit(u + d)) < 1e-6); } assert.equal(nrDrogi(b.dalej(0, 71900 + d)), 33);
});
