// Generator statków 3D (demo `dema/statki-3d.html`) — TRYB PARY: katalog okrętów dema (`dema/statki-3d/okrety.js`),
// para z adresu strony, adres po wyborze przyciskami panelu i okno maski pary bez pancernika (`oknoPudel`,
// `fizyka/maskaModelu.js`). Moduły czyste — test nie potrzebuje plików modeli ani przeglądarki.
// node --test tests/statki3dOkrety.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  OKRETY_DEMA, KOLEJNOSC_OKRETOW, PARA_DOMYSLNA, PARAMETRY_SCEN, paraZAdresu, wyborPoczatkowy, adresPary, lotOkretu,
} from '../dema/statki-3d/okrety.js';
import { oknoPudel, oknoWspolne, zapasTabeli } from '../dema/statki-3d/fizyka/maskaModelu.js';
import { MASKA_PANCERNIKA, KOMORKA_PX } from '../dema/statki-3d/fizyka/siatka.js';
import { KOMOREK_MAX } from '../dema/statki-3d/obraz/materialy.js';
import { HULL_COLLISION_ARMOR } from '../src/data/hullArmor.js';
import { SHIP_FLIGHT_SPECS } from '../src/data/shipFlightSpecs.js';

const P = (s) => new URLSearchParams(s);
const DEG = Math.PI / 180;

test('katalog: każdy wpis ma model, pancerz zderzeń i osiągi lotu z tabel gry; przyciski = wszystkie okręty', () => {
  assert.deepEqual([...KOLEJNOSC_OKRETOW].sort(), Object.keys(OKRETY_DEMA).sort());
  assert.equal(new Set(KOLEJNOSC_OKRETOW).size, KOLEJNOSC_OKRETOW.length);
  for (const id of KOLEJNOSC_OKRETOW) {
    const w = OKRETY_DEMA[id];
    assert.ok(w.nazwa && w.opis, `${id}: napis i podpowiedź przycisku`);
    assert.match(w.glb, /^\/\.tmp\/blender\/.+\.glb$/, `${id}: eksport z Blendera`);
    assert.ok(HULL_COLLISION_ARMOR[w.profil] > 0, `${id}: profil ${w.profil} w tabeli pancerza zderzeń`);
    assert.ok(SHIP_FLIGHT_SPECS[w.lot], `${id}: lot ${w.lot} w tabeli osiągów`);
    assert.ok(w.maska === 'masy' || w.maska === 'rzut', `${id}: rodzaj maski`);
    assert.ok(w.masaGry === null || w.masaGry > 0, `${id}: masa encji gry`);
  }
  // okręty, o które prosił użytkownik: Bellator, niszczyciel, fregata, frachtowiec; potem flagowiec, Citadella i
  // niszczyciel piratów
  for (const id of ['flagowiec', 'citadella', 'pancernik', 'niszczyciel', 'fregata', 'niszczyciel-piraci', 'frachtowiec-m']) assert.ok(OKRETY_DEMA[id], id);
  assert.equal(OKRETY_DEMA.pancernik.nazwa, 'Bellator');
  assert.equal(KOLEJNOSC_OKRETOW[0], 'flagowiec');
  // skala modelu tylko tam, gdzie eksport jest w innej skali niż kadłub w grze (niszczyciel piratów jak w
  // `scripts/statki-glb-gry.mjs`); reszta bez pola — adapter bierze 1
  const gra = readFileSync(new URL('../scripts/statki-glb-gry.mjs', import.meta.url), 'utf8');
  assert.ok(/zrodlo: 'niszczyciel-piraci'.*uklad: [{] skala: 0[.]5287,/.test(gra), 'skala niszczyciela piratów w grze');
  assert.equal(OKRETY_DEMA['niszczyciel-piraci'].skala, 0.5287);
  assert.deepEqual(KOLEJNOSC_OKRETOW.filter((id) => OKRETY_DEMA[id].skala !== undefined), ['niszczyciel-piraci']);
  // tylko pancernik liczy maskę z brył generatora (te same komórki co w dawnych scenach)
  assert.deepEqual(KOLEJNOSC_OKRETOW.filter((id) => OKRETY_DEMA[id].maska === 'masy'), ['pancernik']);
  assert.ok(OKRETY_DEMA[PARA_DOMYSLNA.o1] && OKRETY_DEMA[PARA_DOMYSLNA.o2]);
});

test('osiągi lotu: liczby z tabeli gry, kąty w radianach; pancernik i frachtowce jak dawna scena', () => {
  const p = lotOkretu('pancernik');
  assert.deepEqual(p, { maxSpeed: 643, accel: 325, decel: 400, turnRate: 30 * DEG, turnAccel: 34 * DEG });
  for (const id of ['frachtowiec-s', 'frachtowiec-m', 'frachtowiec-l']) assert.deepEqual(lotOkretu(id), p, id);
  for (const id of ['niszczyciel', 'fregata', 'niszczyciel-piraci', 'flagowiec', 'citadella']) {
    const L = lotOkretu(id), T = SHIP_FLIGHT_SPECS[OKRETY_DEMA[id].lot];
    assert.equal(L.maxSpeed, T.maxSpeed); assert.equal(L.accel, T.accel); assert.equal(L.decel, T.decel);
    assert.ok(Math.abs(L.turnRate - T.turnRate * DEG) < 1e-12 && Math.abs(L.turnAccel - T.turnAccel * DEG) < 1e-12);
    const lzejszy = ['niszczyciel', 'fregata', 'niszczyciel-piraci'].includes(id);
    assert.ok(lzejszy ? (L.maxSpeed > p.maxSpeed && L.turnRate > p.turnRate) : (L.maxSpeed < p.maxSpeed && L.turnRate < p.turnRate),
      `${id} ${lzejszy ? 'zwrotniejszy' : 'cięższy w locie'} od pancernika`);
  }
  // flagowiec lata jak superkapitał NPC (własny wpis), nie jak okręt gracza
  assert.equal(OKRETY_DEMA.flagowiec.lot, 'terran_flagship');
  assert.equal(OKRETY_DEMA.flagowiec.profil, 'terran_flagship');
  assert.deepEqual(lotOkretu('nie-ma'), p, 'nieznany okręt — osiągi okrętu domyślnego');
});

test('para z adresu: brak o1 i o2 → strona jak dotąd; połowa pary albo nieznany okręt → z pary domyślnej', () => {
  assert.equal(paraZAdresu(P('')), null);
  assert.equal(paraZAdresu(P('fizyka=1&scena=frachtowiec')), null);
  assert.deepEqual(paraZAdresu(P('o1=fregata&o2=niszczyciel')), { o1: 'fregata', o2: 'niszczyciel' });
  assert.deepEqual(paraZAdresu(P('o1=fregata')), { o1: 'fregata', o2: PARA_DOMYSLNA.o2 });
  assert.deepEqual(paraZAdresu(P('o2=frachtowiec-l')), { o1: PARA_DOMYSLNA.o1, o2: 'frachtowiec-l' });
  assert.deepEqual(paraZAdresu(P('o1=__proto__&o2=toString')), { ...PARA_DOMYSLNA });
  assert.deepEqual(paraZAdresu(P('o1=fregata&o2=fregata')), { o1: 'fregata', o2: 'fregata' }, 'ten sam okręt dwa razy');
});

test('wybór początkowy panelu: wczytana para albo propozycja (dawna scena frachtowiec → frachtowiec tej klasy)', () => {
  assert.deepEqual(wyborPoczatkowy(P('o1=niszczyciel&o2=fregata')), { o1: 'niszczyciel', o2: 'fregata', wczytana: true });
  assert.deepEqual(wyborPoczatkowy(P('')), { ...PARA_DOMYSLNA, wczytana: false });
  assert.deepEqual(wyborPoczatkowy(P('fizyka=1&scena=frachtowiec&frachtowiec=l')), { o1: 'pancernik', o2: 'frachtowiec-l', wczytana: false });
  assert.deepEqual(wyborPoczatkowy(P('fizyka=1&scena=frachtowiec')), { o1: 'pancernik', o2: 'frachtowiec-m', wczytana: false });
  assert.deepEqual(wyborPoczatkowy(P('fizyka=1&scena=frachtowiec&frachtowiec=x')), { ...PARA_DOMYSLNA, wczytana: false });
});

test('adres pary: o1 i o2 na początku, parametry dawnych scen zdjęte, nastawy obrazu i fizyki zostają', () => {
  assert.equal(adresPary('?fizyka=1&scena=frachtowiec&styk=banan&glb=/x.glb', 'fregata', 'niszczyciel'), '?o1=fregata&o2=niszczyciel&styk=banan');
  assert.equal(adresPary('', 'pancernik', 'fregata'), '?o1=pancernik&o2=fregata');
  assert.equal(adresPary('?o1=fregata&o2=fregata&zlom=5&panel=0', 'niszczyciel', 'pancernik'), '?o1=niszczyciel&o2=pancernik&zlom=5&panel=0');
  assert.equal(adresPary('?fizykaZiarno=7', 'nie-ma', 'tez-nie'), `?o1=${PARA_DOMYSLNA.o1}&o2=${PARA_DOMYSLNA.o2}&fizykaZiarno=7`);
  const po = P(adresPary(`?${PARAMETRY_SCEN.map((k) => `${k}=1`).join('&')}&gladko=0`, 'fregata', 'fregata').slice(1));
  for (const k of PARAMETRY_SCEN) assert.equal(po.has(k), false, k);
  assert.equal(po.get('gladko'), '0');
  // adres z przycisków czyta się z powrotem jako ta sama para
  assert.deepEqual(paraZAdresu(P(adresPary('?scena=masy', 'frachtowiec-s', 'niszczyciel').slice(1))), { o1: 'frachtowiec-s', o2: 'niszczyciel' });
});

test('okno pary bez pancernika: obejmuje pudła z zapasem, całe komórki na liniach siatki pancernika, najmniejsze', () => {
  const cs = KOMORKA_PX, W = MASKA_PANCERNIKA;
  const naLinii = (v, baza) => Math.abs((v - baza) / cs - Math.round((v - baza) / cs)) < 1e-9;
  const pary = [
    [{ min: [-77, -33.5, -20], max: [77, 33.5, 30] }, { min: [-124.5, -69.5, -20], max: [124.5, 69.5, 40] }],   // fregata + niszczyciel
    [{ min: [-457, -52, -30], max: [457, 52, 60] }, { min: [-457, -88, -30], max: [457, 88, 60] }],             // frachtowiec M + L
    [{ min: [-70.2, -10.1, 0], max: [83.9, 55.4, 1] }, { min: [-70.2, -10.1, 0], max: [83.9, 55.4, 1] }],       // pudło niesymetryczne
  ];
  for (const pudla of pary) {
    const o = oknoPudel(pudla, 30);
    const x0 = Math.min(...pudla.map((p) => p.min[0])) - 30, x1 = Math.max(...pudla.map((p) => p.max[0])) + 30;
    const y0 = Math.min(...pudla.map((p) => p.min[1])) - 30, y1 = Math.max(...pudla.map((p) => p.max[1])) + 30;
    assert.ok(naLinii(o.x0, W.x0) && naLinii(o.yGora, W.yGora), 'linie siatki jak w oknie pancernika');
    assert.ok(Number.isInteger(o.szer / cs) && Number.isInteger(o.wys / cs), 'boki z całych komórek');
    assert.ok(o.x0 <= x0 && o.x0 + o.szer >= x1 && o.yGora >= y1 && o.yGora - o.wys <= y0, 'pudła z zapasem w oknie');
    assert.ok(o.x0 + cs > x0 && o.x0 + o.szer - cs < x1 && o.yGora - cs < y1 && o.yGora - o.wys + cs > y0, 'okno najmniejsze — bez pustej kolumny ani wiersza');
    // dwa okręty na wspólnym oknie mieszczą się w buforze stanu shadera, tabela najbliższych komórek też
    const s = { nx: o.szer / cs, ny: o.wys / cs };
    assert.ok(2 * s.nx * s.ny <= KOMOREK_MAX, `2 × ${s.nx}×${s.ny} ≤ ${KOMOREK_MAX}`);
    assert.ok(zapasTabeli(s, KOMOREK_MAX) >= 0);
  }
  assert.ok(Object.isFrozen(oknoPudel(pary[0])));
  // pudło mniejsze niż siatka minimalna → 4 × 2 komórki
  const male = oknoPudel([{ min: [-1, -1, 0], max: [1, 1, 1] }], 0);
  assert.ok(male.szer >= 4 * cs && male.wys >= 2 * cs);
  assert.ok(male.x0 <= -1 && male.x0 + male.szer >= 1 && male.yGora >= 1 && male.yGora - male.wys <= -1);
  // brak pudeł → okno wzorcowe
  assert.equal(oknoPudel([]), W);
  assert.equal(oknoPudel([null, {}]), W);
});

test('duże okręty (flagowiec, Citadella): okno w limicie komórek jednego okrętu, para w buforze 2 × limit (tryb pary)', () => {
  const W = MASKA_PANCERNIKA, cs = KOMORKA_PX;
  // pudła modeli z eksportu (2026-12-03): flagowiec 1550 × 478 j., Citadella 1078 × 375 j.
  const flagowiec = { min: [-799.5, -239.3, -168.6], max: [750.0, 239.0, 345.5] };
  const citadella = { min: [-541.4, -187.2, -73.7], max: [536.3, 187.9, 218.0] };
  const okna = [
    oknoPudel([flagowiec, flagowiec], 30), oknoPudel([flagowiec, citadella], 30), oknoPudel([citadella, citadella], 30),
    oknoWspolne(W, flagowiec, 30), oknoWspolne(W, citadella, 30),
  ];
  for (const o of okna) {
    const s = { nx: o.szer / cs, ny: o.wys / cs };
    assert.ok(s.nx * s.ny <= KOMOREK_MAX, `okno ${s.nx}×${s.ny} ≤ limit jednego okrętu ${KOMOREK_MAX}`);
    assert.ok(2 * s.nx * s.ny > KOMOREK_MAX, 'para nie mieści się w buforze domyślnym…');
    assert.ok(2 * s.nx * s.ny <= 2 * KOMOREK_MAX, '…a mieści się w buforze trybu pary');
    assert.ok(zapasTabeli(s, KOMOREK_MAX) >= 0, 'tabela najbliższych komórek w limicie');
  }
  const js = readFileSync(new URL('../dema/statki-3d.js', import.meta.url), 'utf8');
  assert.ok(js.includes('const KOMOREK_BUFORA = PARA ? 2 * KOMOREK_MAX : KOMOREK_MAX;'), 'pojemność bufora w trybie pary');
  assert.ok(js.includes('komorek: KOMOREK_BUFORA })'), 'materiały strony dostają pojemność');
  assert.ok(js.includes('if (s.nx * s.ny > KOMOREK_MAX) throw') && js.includes('if (2 * s.nx * s.ny > KOMOREK_BUFORA) throw'), 'kontrole limitów po wczytaniu modeli');
});

test('okno pary z pancernikiem: okno pancernika poszerzone o drugi okręt; okręt mieszczący się w nim niczego nie zmienia', () => {
  const W = MASKA_PANCERNIKA, cs = KOMORKA_PX;
  assert.deepEqual({ ...oknoWspolne(W, { min: [-77, -33.5, -20], max: [77, 33.5, 30] }, 30) }, { ...W }, 'fregata w oknie pancernika');
  const o = oknoWspolne(W, { min: [-457, -88, -30], max: [457, 88, 60] }, 30);     // frachtowiec L
  assert.ok(o.x0 <= -487 && o.x0 + o.szer >= 487 && o.yGora === W.yGora && o.wys === W.wys);
  const s = { nx: o.szer / cs, ny: o.wys / cs };
  assert.ok(2 * s.nx * s.ny <= KOMOREK_MAX, `2 × ${s.nx}×${s.ny} ≤ ${KOMOREK_MAX}`);
  assert.ok(zapasTabeli(s, KOMOREK_MAX) >= 0);
});

test('strona: przyciski panelu i ich podpięcie (wybór pary, prędkości tarana, warianty styku, pilot NPC)', () => {
  const html = readFileSync(new URL('../dema/statki-3d.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../dema/statki-3d.js', import.meta.url), 'utf8');
  for (const id of ['w-o1', 'w-o2', 'b-wczytaj', 'b-zamien', 'o-taranuje', 'c-pilot', 'b-reset']) {
    assert.ok(html.includes(`id="${id}"`), `strona ma #${id}`);
    assert.ok(js.includes(`'${id}'`) || js.includes(`#${id}`), `skrypt używa #${id}`);
  }
  const tarany = [...html.matchAll(/data-taran="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(tarany, [150, 300, 500, 800, 1500]);
  assert.ok(js.includes('button[data-taran]') && js.includes('button[data-styk]'));
  // przyciski styku = warianty silnika styku (te same klucze co `WARIANTY_STYKU`)
  const styki = [...html.matchAll(/data-styk="([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(styki, ['gra', 'miekki', 'taran', 'banan', 'bezOdbicia']);
  // tryb pary włącza fizykę sam i nie czyta parametrów dawnych scen
  assert.match(js, /const FIZYKA = params\.get\('fizyka'\) === '1' \|\| !!PARA;/);
  assert.match(js, /const SCENA = FIZYKA && !PARA \?/);
});
