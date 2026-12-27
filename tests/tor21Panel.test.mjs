// Wygląd i słowa szybkiej kolei: barwy frakcji, miejsce panelu, nazwy bez numerów budowli, platformy dużych okrętów i odmowa dla za dużego, pole `ring` celu „Stacja kolei”.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { arkuszBarw, barwyOkretu, napis, przebarw, ustawBarwy } from '../src/gra/tor/wyglad.js';
import { utworzPanelKolei } from '../src/gra/tor/panelKolei.js';
import { utworzNapisPrzejazdu } from '../src/gra/tor/napisPrzejazdu.js';
import { utworzZnacznik } from '../src/gra/tor/znacznik.js';
import { utworzZnak } from '../src/gra/tor/rozjazd.js';
import { czemuNie, nazwaMiejsca, opisKolei, tekstOdmowy } from '../src/gra/tor/opisKolei.js';
import { kadlubOkretu, NAJWIEKSZY, wybierzPlatforme } from '../src/gra/tor/platforma.js';
import { nazwaOdcinka, opisJazdy } from '../src/gra/tor/stanToru.js';
import { CEL_STACJI, modulToru } from '../src/gra/tor/modul.js';
import { modulNapedu } from '../src/gra/naped/modul.js';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { S_OBWODU, S_POWROTU } from '../src/game/tor21/trasa21.js';
import { zSiecia21 } from '../src/3d/tor21/zestaw21.js';
import { ringZKoleja } from './helpers/skrajniaRingu21.mjs';
import { modelOkretu } from './helpers/scenaToru.mjs';

const { T } = ringZKoleja('Ziemia'), siec = T.siec;
/** Element na tyle, na ile potrzebuje go panel: arkusz stylów trafia do `czesci.style`. */
const element = () => ({ style: {}, dataset: {}, czesci: {}, hidden: false, classList: { toggle() {}, add() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, append() {}, replaceChildren(...d) { this.dzieci = d; }, querySelector(s) { return (this.czesci[s] ??= element()); }, textContent: '', childElementCount: 0 });
const strona = () => ({ createElement: element, body: element() });
const kolejka = (z = {}) => ({ stacja: 'PORT', rodzaj: 'poklad', blisko: true, wStrefie: true, wolno: true, faza: null, przede: 0, czas: 25, droga: true, odleglosc: 0, priorytet: 1, wezwanie: { wolno: true, powod: '', najblizej: { s: -14110, odleglosc: 4890, nazwa: 'Stacja PORT' } }, ...z });

test('barwy kolei podążają za okrętem gracza z Marsa, Terra Novy i Złomiarzy', () => {
  const NA_TERRA_NOVE = { '#ff9a3c': '#ebbc56', '#ff952f': '#ffdb85', '#ee5c0c': '#e9a63a', '#fff4ec': '#fbf6ea', '#d9b3a7': '#afc3d5', '#4a0b18': '#162e48', '#160408': '#070e17', '#0a0305': '#05080c' };
  const S = strona(), arkusze = {}, W = { dokad: 'Do portu', czas: '1:00', gdzie: '', klawisze: 'x', guziki: [] };
  ustawBarwy(barwyOkretu(MODELE_SZKIELETU['supercapital-mars'])); const P = utworzPanelKolei(S, () => {}); P.ustaw(opisKolei(kolejka(), { okret: 'Mars', cele: [] })); arkusze.panel = P.el.czesci.style.textContent;
  const N = utworzNapisPrzejazdu(S); N.ustaw(W); arkusze.napis = N.el.czesci.style.textContent; arkusze.znak = utworzZnak(S).el.czesci.style.textContent; const Z = utworzZnacznik(S); Z.el.hidden = true; Z.pokaz({ nazwa: 'Stacja PORT' }, { x: 9, y: 9, kraw: false, kat: 0 }, '1 km'); arkusze.znacznik = Z.el.czesci.style.textContent;
  for (const [n, css] of Object.entries(arkusze)) { assert.ok(css.includes('#ff9a3c') && css.includes('Bahnschrift') && css.includes('text-shadow'), n); for (const c of css.match(/#[0-9a-f]{3,8}(?=[;,) }])/g)) assert.ok(NA_TERRA_NOVE[c], `${n}: ${c} nie ma odpowiednika`); assert.doesNotMatch(css, /blur\(|border:[^0]|backdrop/, `${n}: bez rozmytego tła i ramek`); }
  // zmiana okrętu: panel przepisuje arkusz przy następnym pokazaniu
  ustawBarwy(barwyOkretu(MODELE_SZKIELETU.atlas)); P.ustaw(null); P.ustaw(opisKolei(kolejka(), { okret: 'Atlas', cele: [] })); assert.ok(P.el.czesci.style.textContent.includes(NA_TERRA_NOVE['#ff9a3c']) && !P.el.czesci.style.textContent.includes('#ff9a3c'));
  let razy = 0; const st = { set textContent(v) { razy++; } }, a = arkuszBarw(st, 'x'); a(); a(); assert.equal(razy, 1); assert.match(napis('Szybka kolej'), /^<svg.*aria-label="Szybka kolej"/);
  for (const [wzor, tn] of Object.entries(NA_TERRA_NOVE)) assert.equal(przebarw(wzor), tn);
  ustawBarwy(barwyOkretu(MODELE_SZKIELETU.bellator)); P.ustaw(null); P.ustaw(opisKolei(kolejka(), { okret: 'Bellator', cele: [] }));
  assert.ok(P.el.czesci.style.textContent.includes('#ffbf32') && !P.el.czesci.style.textContent.includes('#ff9a3c'));
  ustawBarwy('mars');
});

test('panel zostawia miejsce przyciskom w lewym górnym rogu i ustępuje panelom, które stoją w tej samej kolumnie', () => {
  const P = utworzPanelKolei(strona(), () => {}); P.ustaw(opisKolei(kolejka(), { okret: 'Atlas', cele: [] })); const css = P.el.czesci.style.textContent, gora = +css.match(/#kolej-ringu\{[^}]*top:max\((\d+)px/)[1];
  assert.ok(gora >= 40, 'przyciski F2 i bitwy testowej zajmują 8–34 px'); for (const id of ['przelaczniki-panel', 'floty-panel', 'perf-gry', 'dok-okretu']) assert.ok(css.includes(`>#${id}`), id);
});

test('słowa: na całej drodze i przy każdej odmowie bez numerów budowli, kilometrów ringu i nazw z rdzenia', () => {
  const zargon = /\d|[A-ZĄĆĘŁŃÓŚŹŻ]{2}|sieć|rozrząd|miast[oa] [AB]\b|Koron/, bez = (t) => t.replace('PORT', ''), nazwy = new Set();
  for (const q of siec.stacje) for (let u = 0; u < q.dl; u += 700) nazwy.add(nazwaOdcinka(T, q.s0 + u)); for (const q of [siec.glowny, siec.powrot]) for (let u = 0; u < q.dl; u += 900) nazwy.add(nazwaOdcinka(T, q.s0 + u));
  for (let s = T.sStart; s < T.sKorony; s += 900) nazwy.add(nazwaOdcinka(T, s)); for (const s0 of [S_OBWODU, S_POWROTU]) for (let u = 0; u < 1.2e6; u += 3000) nazwy.add(nazwaOdcinka(T, s0 + u)); assert.ok(nazwy.size >= 18, [...nazwy].join());
  for (const n of nazwy) { assert.doesNotMatch(bez(n), zargon, n); assert.match(n, /^[A-ZŁŚŻ]/); }
  const w = {}; for (let s = -60000; s < 330000; s += 300) { const r = siec.lewa.wezwanie(s, 925, w), t = czemuNie(r.powod, { nazwa: r.najblizej.nazwa, odleglosc: 2000 }); assert.doesNotMatch(bez(t).replace('2,0 km', ''), zargon, t); assert.match(t, /Najbliższy przystanek(: Stacja PORT,)? 2,0 km przed Tobą$/); assert.doesNotMatch(bez(nazwaMiejsca(r.najblizej.nazwa)), zargon); }
  assert.equal(tekstOdmowy('Podleć do stacji przy Koronie'), 'Podleć do stacji w Palma Nova'); assert.equal(tekstOdmowy('Tu platforma nie podjedzie: brama G0002'), 'Tu platforma nie podjedzie: brama'); assert.equal(nazwaMiejsca('Stacja przy Koronie'), 'Stacja Palma Nova');
});

test('w drodze gracz wie dokąd, za ile i co nacisnąć', () => {
  const st = { trzyma: true, stan: 'jedzie', s: siec.glowny.s0 + 60000, v: 30000, uchwyt: 1, zostalo: 41.2, wybor: 'zjazd', wyjscie: 'port' }, w = opisJazdy(st, T, {}, 0, true);
  assert.deepEqual([w.dokad, w.czas, w.gdzie, w.guziki], ['Do Palma Nova', '0:42', 'Tunel pod miastem, 30,0 km/s', [['S', 'hamuj'], ['E', 'zmień cel'], ['Alt', 'wolna kamera']]]);
  assert.deepEqual(opisJazdy({ ...st, wybor: 'prosto' }, T, {}).dokad, 'Do portu'); const h = opisJazdy({ ...st, hamuje: true }, T, {}); assert.deepEqual([h.dokad, h.czas, h.guziki[0]], ['Hamowanie', '', ['W', 'jedź dalej']]);
  assert.deepEqual(opisJazdy({ ...st, stan: 'czeka', v: 0 }, T, {}).guziki[0], ['W', 'ruszaj']); assert.match(opisJazdy(st, T, {}, 1).gdzie, /okręt się włącza$/); assert.deepEqual(opisJazdy(st, T, {}, 1).guziki, []);
});

const OPIS = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))), SIEC = zSiecia21(OPIS);
test('platformy kolei pasują do kadłubów wojskowych TN i dobierają rozmiar dla Złomiarzy', () => {
  for (const nazwa of ['fregata', 'niszczyciel', 'pancernik']) {
    const kadlub = kadlubOkretu(modelOkretu(nazwa + '-tn')), p = wybierzPlatforme(SIEC, kadlub);
    assert.equal(p.id, 'platforma-' + nazwa);
    const { lo, hi, nad_osia } = p.statek;
    assert.ok(Math.abs(kadlub.dl - (hi[0] - lo[0])) <= 8 && Math.abs(kadlub.pol - Math.max(-lo[1], hi[1])) <= 8, nazwa);
    assert.ok(Math.abs(p.nad - p.pod - nad_osia) < .05, nazwa + ' leży na tej samej wysokości co model w ruchu');
  }
  for (const [k, rodzaj] of [['custos', 'niszczyciel'], ['hasta', 'niszczyciel'], ['bellator', 'atlas']]) {
    assert.equal(wybierzPlatforme(SIEC, kadlubOkretu(modelOkretu(k))).id, 'platforma-' + rodzaj, k);
  }
});

test('platformy z koleją w mieście A: Aquila, Mars, jacht i Atlas mają swoje, a Augusta dostaje odmowę', () => {
  const P = (dl, pol, dno) => wybierzPlatforme(SIEC, { dl, pol, dno }), aquila = P(1760, 354.9, -172.2);
  assert.deepEqual([aquila.id, aquila.pod, aquila.polowa, aquila.zaDuzy], ['platforma-aquila', 0, 945, false]); assert.ok(Math.abs(aquila.nad + 32.8) < .1, `Aquila leży ${aquila.nad} m od osi`);
  assert.equal(P(1556, 356.5, -164.5).id, 'platforma-aquila', 'Mars'); assert.deepEqual([P(1704, 303, -116.7).id, P(1704, 303, -116.7).nad], ['platforma-atlas', 0]);
  for (const [dl, pol, dno, id] of [[172, 30.74, -17.5, 'platforma-fregata'], [444, 92.6, -45.6, 'platforma-jacht']]) { const a = P(dl, pol, dno), b = wybierzPlatforme(OPIS, { dl, pol, dno }); assert.deepEqual([a.id, a.nad, a.pod], [id, b.nad, b.pod]); }
  const augusta = P(5280, 1070, -510); assert.equal(augusta.zaDuzy, true); assert.ok(NAJWIEKSZY.dl > 1760 && NAJWIEKSZY.pol > 357.8);
  // każda platforma, którą można dobrać, jest w zestawie
  for (const n of ['aquila', 'pancernik', 'atlas', 'jacht', 'fregata', 'niszczyciel']) assert.ok(existsSync(new URL(`../assets/terra-nova/tor21/${SIEC.czesci['platforma-' + n].poziomy[0].plik}`, import.meta.url)), n);
});

test('okręt za duży na platformę: panel mówi to jednym zdaniem bez U, a żaden rozkaz jazdy nie idzie do rdzenia', async () => {
  const o = opisKolei(kolejka(), { okret: 'Augusta', platforma: 'platforma-atlas', zaDuzy: true, cele: [{ id: 'PN', nazwa: 'Palma Nova', czas: 69, wybrany: true }] }); assert.deepEqual([o.przyciski, o.cele, o.wskazowka], [[], [], 'Augusta nie zmieści się na platformie. Największa wozi okręty do 1,9 km']);
  const poszly = [], napisy = [], M = { __proto__: modulToru, plyta: { zaDuzy: true }, okret: 'Augusta', trasa: T, ctx: { fiz: { torStan: { kolejka: kolejka() } }, komunikatWalki: (t) => napisy.push(t), F: { zdalna: { rozkaz: async (...a) => { poszly.push(a); return { ok: true }; } } } } };
  assert.equal(M.akcja('tor.zamow'), true); assert.match(M.odmowa.opis.wskazowka, /^Augusta nie zmieści się/); assert.equal((await M.stacja('zamow')).ok, false); assert.equal((await M.naStart()).ok, false); assert.deepEqual(poszly, []); assert.ok(napisy.length >= 2);
});

test('„Stacja kolei” niesie do interfejsu pole ring, inne cele nie', () => {
  const N = { __proto__: modulNapedu, kule: [], pas: null, _celeSw: null, ctx: null, cele: [{ id: 'start', nazwa: 'Ring Terra Novy', rodzaj: 'punkt', punkt: { x: 1, y: 2, z: 0 } }, { id: CEL_STACJI, nazwa: 'Stacja kolei', rodzaj: 'punkt', ring: true, punkt: { x: 3, y: 4, z: 0, ring: true } }] };
  assert.deepEqual(N.celeSwiata().map((c) => [c.id, c.ring, c.x]), [['start', false, 1], [CEL_STACJI, true, 3]]); assert.match(readFileSync(new URL('../src/gra/tor/modul.js', import.meta.url), 'utf8'), /id: CEL_STACJI, nazwa: 'Stacja kolei', rodzaj: 'punkt', ring: true/);
});
