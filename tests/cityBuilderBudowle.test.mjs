// City builder — BUDOWLE OSOBNE (usługi i media, `src/game/cityBuilder/budowleBudowy.js`): dosunięcie frontem do drogi,
// kolizje (droga, cokół, inna budowla), polecenie 'budowla', buldożer w działce, cofnij, komórki stref pod budowlą,
// droga przez budowlę odrzucona, zapis i wczytanie, budżet (koszt i utrzymanie).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import {
  BUDOWLE, RODZAJE_BUDOWLI, dopasujBudowle, kolizjaBudowli, dojazdBudowli, rogiBudowli, budowlaPod, wBudowli, ZAPAS_KOMOREK, ODSTEP
} from '../src/game/cityBuilder/budowleBudowy.js';
import { polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { komorkaPod } from '../src/game/cityBuilder/komorkiBudowy.js';
import { wartoscDrog, bazaBilansu, bilansMiesieczny } from '../src/game/cityBuilder/budzetBudowy.js';

const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
const wylot = (m, b) => { const w = m.stan.wezly.find((q) => q.wylot === b); return [w.x, w.y]; };

/** Miasto z aleją 700 m na wschód od bramy E. */
function miasto() {
  const m = utworzMiasto({ ziarno: 417 });
  const E = wylot(m, 'E');
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 700, E[1]]], klasa: 'aleja' });
  return { m, E };
}

test('katalog: działki z całych oczek 26 m, modele tn-bo, ceny dodatnie', () => {
  assert.ok(RODZAJE_BUDOWLI.length >= 6);
  for (const r of RODZAJE_BUDOWLI) {
    const k = BUDOWLE[r];
    assert.equal(k.dl % 26, 0, `${r} dl`); assert.equal(k.gl % 26, 0, `${r} gl`);
    // park nie ma jednego modelu, tylko listę części (`modele`) i własny obraz
    const modele = k.modele || [k.model];
    assert.ok(modele.length > 0, r);
    for (const m of modele) assert.match(m, /^tn-bo-/, r);
    assert.ok(k.koszt > 0 && k.utrzymanie > 0);
  }
});

test('dosunięcie: front na krawędzi chodnika po stronie kursora, boki na liniach siatki, dojazd', () => {
  const { m, E } = miasto();
  const pol = polSzerokosci('aleja');
  for (const [strona, dy] of [['północ', 60], ['południe', -60]]) {
    const b = dopasujBudowle(m.stan, 'szpital', E[0] + 300, E[1] + dy);
    assert.ok(b, strona);
    const gl = BUDOWLE.szpital.gl;
    assert.ok(Math.abs(Math.abs(b.y - E[1]) - (pol + ODSTEP + gl / 2)) < 0.01, `${strona}: środek w głąb od osi`);
    assert.equal(Math.sign(b.y - E[1]), Math.sign(dy), `${strona}: po stronie kursora`);
    // front (−y modelu) w stronę drogi: punkt przed frontem leży bliżej osi drogi niż środek
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
    const fy = b.y + (-gl / 2) * c;           // y punktu (0, −gl/2) w świecie
    assert.ok(Math.abs(fy - E[1]) < Math.abs(b.y - E[1]), `${strona}: front do drogi`);
    void s;
    // boki działki na liniach siatki (siatka w środku cytadeli, oczko 26)
    const x0 = Math.min(...rogiBudowli(b).map((p) => p[0]));
    const q = x0 - m.stan.siatka.x;
    assert.ok(Math.abs(q - Math.round(q / 26) * 26) < 0.01, `${strona}: lewy bok na linii siatki (${x0})`);
    assert.equal(kolizjaBudowli(m.stan, b), null, `${strona}: bez kolizji`);
    assert.ok(dojazdBudowli(m.stan, b), `${strona}: dojazd`);
  }
  assert.equal(dopasujBudowle(m.stan, 'szpital', E[0] + 300, E[1] + 900), null, 'daleko od drogi — brak miejsca');
  assert.equal(dopasujBudowle(m.stan, 'nieznana', E[0] + 300, E[1] + 60), null);
});

test('polecenie: budowla staje, kolizje odrzucone, buldożer i cofnij', () => {
  const { m, E } = miasto();
  const b = dopasujBudowle(m.stan, 'komisariat', E[0] + 200, E[1] + 40);
  const r = ok(m, { typ: 'budowla', ...b });
  assert.equal(r.zmiany.budowle.dodane.length, 1);
  assert.equal(m.stan.budowle.length, 1);
  assert.equal(m.stan.budowle[0].id, 'bo1');
  // ta sama działka drugi raz — kolizja z budowlą
  const r2 = wykonaj(m, { typ: 'budowla', ...b });
  assert.equal(r2.ok, false); assert.match(r2.blad, /Komisariat/);
  // na drodze
  assert.equal(wykonaj(m, { typ: 'budowla', rodzaj: 'magazyn', x: E[0] + 400, y: E[1], obrot: 0 }).ok, false, 'na drodze');
  // bez dojazdu (daleko od drogi)
  const r3 = wykonaj(m, { typ: 'budowla', rodzaj: 'magazyn', x: E[0] + 400, y: E[1] + 600, obrot: 0 });
  assert.equal(r3.ok, false); assert.match(r3.blad, /przy drodze/);
  // na cokole cytadeli
  assert.match(kolizjaBudowli(m.stan, { rodzaj: 'magazyn', x: 0, y: 0, obrot: 0 }), /cokół/);
  // sąsiednia działka obok — staje (styk bokiem to nie kolizja)
  const obok = { ...b, x: b.x + BUDOWLE.komisariat.dl };
  ok(m, { typ: 'budowla', ...obok });
  assert.equal(m.stan.budowle.length, 2);
  // buldożer w działce pierwszej — znika ona, droga zostaje
  const kr = m.stan.krawedzie.length;
  const r4 = ok(m, { typ: 'usun', x: b.x, y: b.y });
  assert.equal(r4.zmiany.budowle.usuniete.length, 1);
  assert.equal(m.stan.budowle.length, 1);
  assert.equal(m.stan.krawedzie.length, kr, 'droga nietknięta');
  assert.equal(budowlaPod(m.stan, b.x, b.y), null);
  // cofnij: wraca
  const r5 = ok(m, { typ: 'cofnij' });
  assert.equal(r5.zmiany.budowle.dodane.length, 1);
  assert.equal(m.stan.budowle.length, 2);
  // cofnij ×2 → bez budowli i bez pola w stanie
  ok(m, { typ: 'cofnij' }); ok(m, { typ: 'cofnij' });
  assert.equal(m.stan.budowle, undefined);
});

test('komórki stref pod budowlą znikają, strefa obok zostaje; droga przez budowlę odrzucona', () => {
  const { m, E } = miasto();
  const b = dopasujBudowle(m.stan, 'szpital', E[0] + 300, E[1] + 60);
  const pod = [b.x, b.y - 30];
  assert.ok(komorkaPod(m.komorki, ...pod), 'przed: komórka w miejscu działki');
  ok(m, { typ: 'budowla', ...b });
  assert.equal(komorkaPod(m.komorki, ...pod), null, 'po: komórki pod działką nie ma');
  for (const S of m.komorki.strony) for (const k of S.geo.kol) for (const P of k.wiel) {
    if (!P) continue;
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    assert.ok(!wBudowli(m.stan.budowle[0], cx, cy, ZAPAS_KOMOREK - 2), `komórka (${cx.toFixed(1)}, ${cy.toFixed(1)}) w działce`);
  }
  // komórki dalej wzdłuż drogi zostają i dają się wylać
  ok(m, { typ: 'wylej', x: b.x + 150, y: E[1] + 40, strefa: 'mieszkaniowa' });
  assert.ok(m.stan.strefy.length >= 1);
  // droga przez działkę — odrzucona z opisem
  const r = wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[b.x, E[1]], [b.x, E[1] + 300]], klasa: 'ulica' });
  assert.equal(r.ok, false); assert.match(r.blad, /Szpital/);
  // zmiana klasy alei na szerszą przy budowli — arteria (35 m) od alei (30 m): front 0,5 m od chodnika → wchodzi
  const r2 = wykonaj(m, { typ: 'klasa', x: b.x, y: E[1], klasa: 'arteria' });
  assert.equal(r2.ok, false, 'szersza droga wchodzi na budowlę');
});

test('zapis i wczytanie: budowle i licznik przeżywają, dalsze polecenie daje ten sam wynik', () => {
  const { m, E } = miasto();
  ok(m, { typ: 'budowla', ...dopasujBudowle(m.stan, 'elektrownia', E[0] + 400, E[1] - 100) });
  const z = zapiszMiasto(m);
  assert.equal(z.budowle.length, 1); assert.equal(z.licznikBudowli, 1);
  const m2 = wczytajMiasto(z);
  const p = { typ: 'budowla', ...dopasujBudowle(m.stan, 'stacja-mediow', E[0] + 120, E[1] + 40) };
  ok(m, p); ok(m2, p);
  assert.deepEqual(zapiszMiasto(m2), zapiszMiasto(m));
  assert.equal(m2.stan.budowle[1].id, 'bo2');
});

test('budżet: wartość rośnie o koszt budowli, utrzymanie w bilansie miesięcznym', () => {
  const { m, E } = miasto();
  const przed = { wezly: m.stan.wezly, krawedzie: m.stan.krawedzie, ronda: m.stan.ronda, budowle: m.stan.budowle };
  ok(m, { typ: 'budowla', ...dopasujBudowle(m.stan, 'szpital', E[0] + 300, E[1] + 60) });
  assert.equal(wartoscDrog(m.stan) - wartoscDrog(przed), BUDOWLE.szpital.koszt);
  const baza = bazaBilansu(m.stan);
  assert.equal(baza.budowle, BUDOWLE.szpital.utrzymanie);
  const bil = bilansMiesieczny(baza);
  assert.deepEqual(bil.koszty.find((k) => k[0] === 'Utrzymanie budowli'), ['Utrzymanie budowli', BUDOWLE.szpital.utrzymanie]);
  // miasto bez budowli — baza bez pola (jak dotąd)
  assert.equal('budowle' in bazaBilansu(miasto().m.stan), false);
});

test('las: maska zabudowy obejmuje działkę budowli (las wycięty), po zburzeniu wraca', async () => {
  const { MaskaZabudowy } = await import('../src/game/cityBuilder/lasBudowy.js');
  const { m, E } = miasto();
  const b = dopasujBudowle(m.stan, 'magazyn', E[0] + 400, E[1] + 60);
  const M = new MaskaZabudowy();
  M.ustaw(m.stan);
  const tyl = naTyl(b);
  assert.equal(M.zajete(...tyl), false, 'przed: tył działki wolny (las)');
  ok(m, { typ: 'budowla', ...b });
  const zm = M.ustaw(m.stan);
  assert.ok(zm.length > 0, 'zmienione komórki lasu');
  assert.equal(M.zajete(...tyl), true, 'po: tył działki zajęty');
  ok(m, { typ: 'usun', x: b.x, y: b.y });
  M.ustaw(m.stan);
  assert.equal(M.zajete(...tyl), false, 'po zburzeniu: las wraca');
});
/** Punkt przy tylnej krawędzi działki (daleko od drogi — poza zapasem korytarza drogi w masce lasu). */
function naTyl(b) {
  const gl = BUDOWLE[b.rodzaj].gl, c = Math.cos(b.obrot), s = Math.sin(b.obrot), ly = gl / 2 - 4;
  return [b.x - ly * s, b.y + ly * c];
}
