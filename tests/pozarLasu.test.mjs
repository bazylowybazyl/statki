// Pożar lasu po lądowaniu cytadeli: zegar, fala ognia, dym i kikuty. Shadery sprawdza `scripts/webgpu/wgsl-planety.mjs --tryby cytadela`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { POZAR, chwilaStrug, dymLasu, pierscienBlasku, silaSlupa, slupyLasu, zaplonFali, zasiegFali, zegarPozaru } from '../dema/ladowanie-cytadeli/pozarLasuLiczby.js';
import { KIKUT, PIEN, kikuty, ruryKory } from '../dema/ladowanie-cytadeli/kikutyLasu.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';

const lot = utworzLot({ R: 6e6, grunt: 400 });

test('strugi dosięgają koron kilka sekund przed przyziemieniem, a ogień idzie od środka na zewnątrz', () => {
  const start = chwilaStrug(lot);
  assert.ok(start < -5 && start > -25, `strugi ${start} s`);
  assert.ok(Math.abs(lot.stan(lot.przyziemienie + start).h - POZAR.dosiega) < 1);
  let przed = -Infinity;
  for (let r = 0; r <= POZAR.front; r += 3) { const t = zaplonFali(r, start); assert.ok(t >= przed, `cofa się w ${r} m`); przed = t; }
  // Pod strugami wszystko płonie, zanim cytadela stanie, a fala dochodzi do końca w kilkanaście sekund.
  assert.ok(zaplonFali(POZAR.strugi - 1, start) < 0 && zaplonFali(POZAR.front, start) > 6 && zaplonFali(POZAR.front, start) < 20);
  for (const r of [250, 300, 380, 440]) assert.ok(Math.abs(zasiegFali(zaplonFali(r, start)) - r) < 0.5);
  assert.equal(zasiegFali(-5), POZAR.strugi);
  assert.equal(zasiegFali(1e4), POZAR.front);
});

test('las sam się dopala: blask i dym zaczynają się z ogniem i gasną', () => {
  const start = chwilaStrug(lot);
  assert.equal(pierscienBlasku(start - 1, start).moc, 0);
  assert.equal(pierscienBlasku(POZAR.koniec + 1, start).moc, 0);
  let najw = 0;
  for (let t = start; t < POZAR.koniec; t += 0.25) { const { r, moc, szer } = pierscienBlasku(t, start); najw = Math.max(najw, moc); assert.ok(moc >= 0 && moc <= 1.01 && szer > 0 && r > 0 && r <= POZAR.front + 1); }
  assert.ok(najw > 0.9);
  for (const r of [150, 285, 372, 455, 560]) {
    assert.equal(dymLasu(r, zaplonFali(Math.min(r, POZAR.front), start) - 0.1, start), 0);
    assert.ok(dymLasu(r, 40, start) > 0.2, `po 40 s dymi w ${r} m`);
    assert.ok(dymLasu(r, 150, start) > 0.02, `po dwóch minutach jeszcze się snuje w ${r} m`);
    assert.equal(dymLasu(r, POZAR.koniec, start), 0);
  }
});

test('zegar pożaru: tor, postój, „Pomiń lot”, pauza i szybki czas miasta', () => {
  const z = zegarPozaru(), poLadowaniu = lot.czas - lot.przyziemienie;
  assert.equal(z.klatka(-60, 0), -1e4, 'bez lotu nic się nie pali');
  z.zacznij(lot);
  assert.equal(z.klatka(-30, -40), -30);
  assert.equal(z.klatka(poLadowaniu, 0), poLadowaniu);
  assert.ok(Math.abs(z.klatka(poLadowaniu, 12) - (poLadowaniu + 12)) < 1e-9, 'na postoju idzie dalej');
  // Budowa: czas miasta dokłada się od miejsca, w którym stał postój.
  const przed = z.klatka(poLadowaniu, 12, 0);
  assert.ok(Math.abs(przed - (poLadowaniu + 12)) < 1e-9);
  assert.equal(z.klatka(poLadowaniu, 99, 0), przed, 'pauza miasta zatrzymuje ogień');
  assert.ok(Math.abs(z.klatka(poLadowaniu, 99, 0.3) - (przed + 0.3)) < 1e-9);
  // Pominięty lot od razu pokazuje las po przejściu fali, z palącym się jeszcze brzegiem.
  z.zacznij(lot); z.klatka(-50, -60); z.pomin();
  const po = z.klatka(poLadowaniu, 0);
  assert.equal(po, POZAR.poPominieciu);
  assert.equal(zasiegFali(po), POZAR.front);
  assert.ok(pierscienBlasku(po, z.start).moc > 0.1, 'brzeg jeszcze się żarzy');
  // Powrót do założonego miasta z mapy.
  z.zacznij(lot); z.dopalony();
  assert.ok(z.klatka(poLadowaniu, 180) > POZAR.koniec);
  z.zacznij(null);
  assert.equal(z.klatka(0, 0), -1e4, 'na mapie las stoi zielony');
});

const drzewa = () => {
  const opis = JSON.parse(readFileSync('assets/las/buk.json', 'utf8')), b = readFileSync('assets/las/buk.bin'), [od, n] = opis.bufory.kora;
  return new Float32Array(b.buffer.slice(b.byteOffset + od, b.byteOffset + od + 4 * n));
};

test('kikuty: numer i grubość w rekordzie kory, konary kończą się tępo, a dziecko nie przeżywa rodzica', { skip: !existsSync('assets/las/buk.bin') }, () => {
  const kora = drzewa(), przed = kora.slice(), D = kikuty(kora), W = 12, ile = kora.length / W;
  assert.equal(D.length, ile * KIKUT); assert.ok(D.every(Number.isFinite));
  let nasada = 0, najc = Infinity;
  for (let v = 0; v < ile; v++) {
    for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) assert.equal(kora[W * v + k], przed[W * v + k]);
    // Jedna liczba niesie numer wierzchołka i promień, więc obie muszą dać się odczytać po zaokrągleniu karty.
    const q = kora[W * v + 10], r = q - Math.floor(q);
    assert.equal(Math.floor(q), v); assert.ok(r < 0.7, `promień ${r}`);
    if (r > 0.001) najc = Math.min(najc, r);
    if (kora[W * v + 2] < 0.1) nasada = Math.max(nasada, r);
  }
  assert.ok(nasada > 0.4 && najc < 0.08, 'pień przy ziemi gruby, gałązki cienkie');
  const rury = ruryKory(kora), pnie = rury.filter((r) => D[r.pierscienie[0].od * KIKUT + 4] === PIEN);
  assert.equal(pnie.length, 6, 'trzy odmiany, każda z pniem w dwóch częściach');
  for (const rura of rury) {
    const p = rura.pierscienie, c0 = p[0].s, d = p[0].od * KIKUT, sila = D[d + 3], konar = D[d + 4];
    if (konar === PIEN) { assert.equal(sila, 9); continue; }
    assert.ok(konar >= 0 && konar < 8 && D[d + 5] > 4, 'konar wyrasta z pnia, nie z ziemi');
    // Zwinięta rura mieści się przy swojej nasadzie: nic nie sterczy na metr.
    for (const q of p) for (let i = q.od; i < q.za; i++) { const o = i * KIKUT, l = Math.hypot(D[o] - c0[0], D[o + 1] - c0[1], D[o + 2] - c0[2]); assert.ok(l < p[0].r * 1.15 + 0.02, `wystaje ${l.toFixed(2)} m z konara o promieniu ${p[0].r.toFixed(2)}`); }
    const rodzic = rury.find((q) => q !== rura && Math.hypot(...q.pierscienie.at(-1).s.map((w, k) => w - c0[k])) < 0.03 && D[q.pierscienie[0].od * KIKUT + 4] === konar);
    if (rodzic) assert.ok(D[rodzic.pierscienie[0].od * KIKUT + 3] > sila, 'gałąź znika przed konarem, z którego wyrasta');
  }
});

test('dym lasu: jeden pióropusz po zawietrznej, a po dwóch i pół minuty nic', () => {
  const start = chwilaStrug(lot);
  for (const wiatr of [{ x: 6, y: 1.9 }, { x: -3, y: 5 }, { x: 0.4, y: -7 }]) {
    const L = slupyLasu(wiatr), W = Math.hypot(wiatr.x, wiatr.y), wzdluz = (q) => (q.x * wiatr.x + q.y * wiatr.y) / W, wysokie = L.filter((q) => q.wzlot > 150);
    assert.ok(L.length <= 30 && wysokie.length >= 6 && wysokie.length <= 10);
    assert.ok(wysokie.every((q) => wzdluz(q) > 0 && q.zbiega), 'wysokie słupy stoją tylko tam, dokąd wieje, i schodzą się w jeden');
    assert.ok(new Set(wysokie.map((q) => Math.round(q.wzlot / 20))).size >= 4, 'każdy innej wysokości');
    const razem = (t) => L.reduce((s, q) => s + silaSlupa(q, t, start) * q.gestosc, 0), wGore = (t) => L.filter((q) => q.rodzaj !== 'smuzka').reduce((s, q) => s + silaSlupa(q, t, start), 0);
    assert.ok(razem(20) > 4, 'w ogniu dymi mocno'); assert.ok(wGore(75) < 0.05, 'po godzinie gry zostają same smużki'); assert.ok(razem(75) < 0.12 * razem(20)); assert.equal(razem(165), 0);
    // Źródło nie zapala się skokiem.
    for (const q of L) for (let t = start, p = 0; t < 170; t += 0.25) { const s = silaSlupa(q, t, start); assert.ok(s >= 0 && s <= 1 && Math.abs(s - p) < 0.12, `${q.rodzaj} skacze w ${t} s`); p = s; }
  }
});
