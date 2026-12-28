// Klej szybkiej kolei w mieście A: teksty panelu z celami, odmowy z odległością, znacznik stacji, zwrotnice sieci i iglice, odmowa TRAVEL TO do stacji. Całe przejazdy: `tor21Przejazd`, kadr: `tor21KadrPortu`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { czemuNie, dokadJedzie, gdzieOd, opisKolei } from '../src/gra/tor/opisKolei.js';
import { ZNACZNIK, miejsceZnacznika, naEkranie, utworzZnacznik } from '../src/gra/tor/znacznik.js';
import { PLYTY, krokRozjazdu, opisRozjazdu, utworzStanRozjazdu } from '../src/gra/tor/rozjazd.js';
import { CEL_STACJI } from '../src/gra/tor/modul.js';
import { CELE_KOLEI, wyjsciaJawne } from '../src/game/tor21/siec21.js';
import { MOST_POWROTU } from '../src/game/tor21/trasa21.js';
import { BLOKADA_CELU, blokadaToru } from '../src/okrety-szkielet/naped/tor.js';
import { ringZKoleja } from './helpers/skrajniaRingu21.mjs';

const { T } = ringZKoleja('Ziemia'), siec = T.siec, CELE = [{ id: 'PN', nazwa: 'Palma Nova', czas: 61, wybrany: true }, { id: 'dookola', nazwa: 'Dookoła, do portu', czas: 89.6, wybrany: false }];
const kolejka = (z = {}) => ({ stacja: 'PORT', rodzaj: 'poklad', blisko: true, wStrefie: true, wolno: true, faza: null, przede: 0, czas: 25, droga: true, odleglosc: 0, priorytet: 1, wezwanie: { wolno: true, powod: '', najblizej: { s: -14110, odleglosc: 4890, nazwa: 'Stacja PORT' } }, ...z }), q = { okret: 'Custos', platforma: 'platforma-fregata', wojskowy: true, cele: CELE, zwrot: 1 };

test('panel na stacji: gdzie jestem, dokąd i jak długo, U zamawia; potem W rusza, a U odwołuje', () => {
  const o = opisKolei(kolejka(), q); assert.equal(o.stan, 'Stacja PORT'); assert.deepEqual(o.cele, [{ id: 'PN', nazwa: 'Palma Nova', czas: '1:01', wybrany: true }, { id: 'dookola', nazwa: 'Dookoła, do portu', czas: '1:30', wybrany: false }]);
  assert.deepEqual(o.przyciski.map((p) => [p.klawisz, p.akcja]), [['U', 'zamow']]); assert.equal(o.zmiana, '', 'w wolnym locie E to lot w bok'); assert.ok(!o.wiersze.some((w) => w[0] === 'Jazda' || w[0] === 'Cel'), 'czas stoi przy celu');
  for (const faza of ['kolejka', 'naprowadza', 'opada', 'wpina', 'gotowy']) { const w = opisKolei(kolejka({ faza, droga: false, przede: 2 }), q); assert.equal(w.zmiana, faza === 'kolejka' ? '' : 'E', `${faza}: E zmienia cel dopiero pod prowadzeniem stacji`); assert.deepEqual(w.przyciski.map((p) => p.klawisz), ['U'], faza); assert.equal(w.cele.length, 2); }
  const g = opisKolei(kolejka({ faza: 'gotowy' }), q); assert.equal(g.stan, 'droga wolna'); assert.deepEqual(g.przyciski.map((p) => [p.klawisz, p.tekst]), [['W', 'Ruszaj'], ['U', 'Zrezygnuj']]); assert.match(opisKolei(kolejka({ faza: 'unosi' }), q).wiersze[0][1], /nad kanał/);
  assert.equal(opisKolei(kolejka({ blisko: false }), q), null); assert.equal(opisKolei(null, q), null); assert.match(opisKolei(kolejka({ wolno: false }), q).wskazowka, /odmawia/);
});

test('miejsce, w którym platforma nie podjedzie: jedno zdanie z powodem, a odległość zależy od tego, gdzie patrzy dziób', () => {
  const k = kolejka({ wStrefie: false, wezwanie: { wolno: false, powod: 'stocznia R01', najblizej: { s: -14110, odleglosc: -14110, nazwa: 'Stacja PORT' } } }), o = opisKolei(k, q); assert.deepEqual([o.wiersze, o.cele, o.przyciski], [[], [], []]); assert.equal(o.wskazowka, 'Tu jest stocznia. Najbliższy przystanek: Stacja PORT, 14,1 km za Tobą');
  assert.match(opisKolei(k, { ...q, zwrot: -1 }).wskazowka, /14,1 km przed Tobą$/); assert.equal(gdzieOd(40), 'tuż obok'); assert.equal(gdzieOd(-620), '620 m za Tobą'); assert.equal(czemuNie('', { nazwa: 'Kolej, km 114', odleglosc: 2100 }), 'Najbliższy przystanek 2,1 km przed Tobą');
  // każdy powód, który umie podać układ lewej strony, daje pełne zdanie
  const powody = new Set(), w = {}; for (let s = -30000; s < 310000; s += 400) { const r = siec.lewa.wezwanie(s, 925, w); if (!r.wolno) powody.add(r.powod); } assert.ok(powody.size >= 5, [...powody].join()); for (const p of powody) assert.match(czemuNie(p, null), /^(Tu|To|Jesteś) .+\.$/, p);
});

test('dokąd jedzie platforma: na każdym odcinku zgodnie z wyborem na zwrotnicach', () => {
  const st = (s, wybor, wyjscie) => ({ s, wybor, wyjscie }); assert.equal(dokadJedzie({ s: 4e5, wybor: 'zjazd' }), 'do miasta', 'bez sieci');
  assert.equal(dokadJedzie(st(10e8, 'zjazd', 'port')), 'do Palma Nova'); assert.equal(dokadJedzie(st(3e8, 'prosto', 'port')), 'do portu'); assert.equal(dokadJedzie(st(1e8 + 5, 'zjazd', 'prosto')), 'do Bramy'); assert.equal(dokadJedzie(st(2e8 + 5, 'prosto', 'port')), 'do portu'); assert.equal(dokadJedzie(st(4e8 + 5, 'prosto', 'prosto')), 'do portu');
});

test('znacznik: z daleka na znaku stacji PORT, dalej nad miejscem wsiadania, znika przy szynie, w czasie dokowania i po odmowie', () => {
  const znak = siec.stacje[0].dane.znak, wy = {}, m = (s, bok = 0, z = 0) => ({ s, bok, z }), jest = (k, M) => miejsceZnacznika(k, znak, M, T.o.obwod, wy);
  jest(kolejka(), m(-19000)); assert.ok(wy.jest && wy.s === znak && wy.bok === ZNACZNIK.znak.bok); assert.ok(Math.abs(wy.odl - Math.hypot(4890, 2900)) < 5, 'odległość do miejsca wsiadania, nie do znaku');
  jest(kolejka({ wezwanie: { najblizej: { s: 114000, odleglosc: 3000, nazwa: 'Kolej, km 114' } } }), m(111000)); assert.ok(wy.jest && wy.s === 114000 && wy.bok === ZNACZNIK.miejsce.bok);
  assert.equal(jest(kolejka({ faza: 'naprowadza' }), m(-19000)).jest, false); assert.equal(jest(kolejka({ wolno: false }), m(-19000)).jest, false); assert.equal(jest(null, m(0)).jest, false); assert.equal(jest(kolejka(), m(-14110, 2900, -300)).jest, false); assert.equal(jest(kolejka(), m(90000)).jest, false);
});

test('znacznik na ekranie: w kadrze stoi na punkcie, poza kadrem i za kamerą przy właściwej krawędzi, nigdy pod kokpitem', () => {
  const c = { position: { x: 0, y: 0, z: 0 }, przod: [1, 0, 0], prawo: [0, -1, 0], gora: [0, 0, 1], near: 10, fov: 50, aspect: 16 / 9, viewW: 1920, viewH: 1080 }, e = {}, na = (x, y, z) => naEkranie(c, x, y, z, e);
  na(5000, 0, 300); assert.ok(!e.kraw && Math.abs(e.x - 960) < 1 && e.y < 540); na(5000, 20000, 0); assert.ok(e.kraw && e.x === ZNACZNIK.brzeg, 'po lewej'); na(5000, -20000, 0); assert.ok(e.kraw && e.x === 1920 - ZNACZNIK.brzeg, 'po prawej');
  na(-9000, 800, 0); assert.ok(e.kraw && e.x === ZNACZNIK.brzeg, 'za kamerą, trochę w lewo: w lewo jest bliżej'); for (const p of [[100, 0, -9000], [-50, 5, -900], [3000, 10, -5000], [-9000, 3, -400]]) { na(...p); assert.ok(e.x === ZNACZNIK.brzeg || e.x === 1920 - ZNACZNIK.brzeg, 'przy boku ekranu, nie na okręcie'); assert.ok(e.y <= 1080 * ZNACZNIK.dol + 1e-6 && e.y >= 60, `${p} → ${e.y}`); }
  // DOM: prostokąt strefy idzie z napisem, a schowany znacznik nic nie zajmuje
  const el = () => { const w = { style: {}, hidden: false, className: '', offsetWidth: 180, offsetHeight: 40, textContent: '', setAttribute() {}, querySelector: () => el() }; return w; }, strefa = { x0: 0, y0: 0, x1: 0, y1: 0 }, Z = utworzZnacznik({ createElement: el, body: { appendChild() {} } }, strefa); na(5000, 0, 300); Z.pokaz({ nazwa: 'Stacja PORT' }, e, '3,9 km'); assert.ok(strefa.x0 < e.x && strefa.x1 > e.x && strefa.y1 > strefa.y0); Z.pokaz(null); assert.equal(strefa.x1, 0);
});

test('zwrotnice sieci: tablica Palma Nova / powrót przed miastem B i Brama / port na pasie powrotnym, tylko z jawnymi wyjściami', () => {
  for (const z of siec.zwrotnice) if (PLYTY[z.id]) for (const p of PLYTY[z.id]) assert.ok(wyjsciaJawne(z).some((w) => (w.id ?? w.wybor ?? w) === p.wybor), `${z.id}: ${p.wybor} ${JSON.stringify(wyjsciaJawne(z))}`);
  const Q = utworzStanRozjazdu(), wy = {}, st = (s, v, w = {}) => ({ trzyma: true, s, v, wybor: 'prosto', wyjscie: 'port', ...w }), Z1 = siec.zwrotnice.find((z) => z.id === 'rozjazd'), Z2 = siec.zwrotnice.find((z) => z.id === 'port');
  for (let i = 0; i < 60; i++) krokRozjazdu(Q, st(Z1.s - 250000, 40000), T, 1 / 60, false); opisRozjazdu(Q, wy); assert.equal(wy.id, 'rozjazd'); assert.ok(wy.widac === 1 && !wy.zjazd && /jedź do Palma Nova/.test(wy.uwaga)); assert.equal(krokRozjazdu(Q, st(Z1.s - 250000, 40000), T, 1 / 60, true), 'zjazd'); opisRozjazdu(Q, wy); assert.ok(wy.zjazd);
  const R = utworzStanRozjazdu(); for (let i = 0; i < 60; i++) krokRozjazdu(R, st(Z2.s - 300000, 60000), T, 1 / 60, false); opisRozjazdu(R, wy); assert.equal(wy.id, 'port'); assert.ok(wy.widac === 1 && !wy.zjazd && /Bramę/.test(wy.uwaga), JSON.stringify(wy)); assert.equal(krokRozjazdu(R, st(Z2.s - 300000, 60000), T, 1 / 60, true), 'prosto');
  // ze stacji na pokładzie pierwszą zwrotnicą jest zjazd na ląd, a za nim ta przed Palma Nova
  const P = utworzStanRozjazdu(); krokRozjazdu(P, st(10e8 + 20000, 900), T, 1 / 60, false); assert.equal(P.id, 'lad'); assert.equal(P.widac, 0); assert.ok(P.zostalo > 0);
  const Zl = siec.zwrotnice.find((z) => z.id === 'lad'), P2 = utworzStanRozjazdu(); krokRozjazdu(P2, st(Zl.s + 5000, 30000), T, 1 / 60, false); assert.equal(P2.id, 'rozjazd');
});

test('iglice miasta A ustępują graczowi: zejście spod Bramy leży, gdy jedzie tunelem, a drugi most stoi, dopóki platforma go nie minie', () => {
  const Q = utworzStanRozjazdu(), krok = (s, v, w = {}, n = 400) => { for (let i = 0; i < n; i++) krokRozjazdu(Q, { trzyma: true, s, v, wybor: 'zjazd', wyjscie: 'port', ...w }, T, 1 / 60, false); }; krokRozjazdu(Q, { trzyma: false }, T, 1 / 60, false); assert.deepEqual([Q.zejscie, Q.klapa, Q.mostPortu], [1, 1, 0]);
  krok(10e8 + 9000, 900); assert.deepEqual([Q.zejscie, Q.klapa], [0, 0]); krok(193 * T.o.krok + 2000, 30000); assert.equal(Q.zejscie, 0, 'platforma jeszcze nad iglicą'); krok(330 * T.o.krok, 60000); assert.deepEqual([Q.zejscie, Q.klapa], [1, 1]);
  krok(2e8 + 90000, 20000); assert.equal(Q.mostPortu, 1); krok(siec.powrot.s0 + MOST_POWROTU.koniec, 26000); assert.equal(Q.mostPortu, 1); assert.equal(Q.zejscie, 0, 'powrót jedzie tunelem pod Bramą'); krok(siec.powrot.s0 + 250000, 26000); assert.equal(Q.mostPortu, 0); krok(2e8 + 90000, 20000, { wyjscie: 'prosto' }); assert.equal(Q.mostPortu, 0, 'przed Bramę mostu nie trzeba');
});

test('„Stacja kolei” na liście celów: TRAVEL TO odmawia z powodem, reszta celów bez zmian', () => {
  assert.equal(CEL_STACJI, 'ring:stacja'); assert.equal(blokadaToru({}, 'lec', { x: 1, y: 2, ring: true }), BLOKADA_CELU); assert.equal(blokadaToru({}, 'lec', { x: 1, y: 2 }), ''); assert.equal(blokadaToru({}, 'cel', { ring: true }), ''); assert.equal(blokadaToru({}, 'lec'), ''); assert.ok(blokadaToru({ tor: { trzyma: true } }, 'lec', null));
  const w = readFileSync(new URL('../src/okrety-szkielet/fizyka.worker.js', import.meta.url), 'utf8'); assert.match(w, /blokadaToru\(sc, nazwa, a\[0\]\)/); assert.equal(CELE_KOLEI[0].id, 'PN');
});
