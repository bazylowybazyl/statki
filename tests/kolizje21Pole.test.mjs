// Pole kolizji miasta, toru, dworców i Palma Nova na ringu Terra Novy (src/game/ringStocznia/bryly21): format wypieku, przekrój tarasu, te same decyzje
// i miejsca co obraz na obu planetach, brak śmieci w kroku. Porównanie z prawdziwymi listami obrazu: `kolizje21Obraz.test.mjs`, przeloty: `kolizje21Przeloty`.
import { test } from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { upiecz } from '../scripts/kolizje21/pieczenie.mjs';
import { zlozCegly } from '../scripts/kolizje21/plik.mjs';
import { losowe } from '../scripts/kolizje21/porownaj.mjs';
import { LICZBY, czytajCegly, kodOdleglosci, odczytajCegly } from '../src/game/ringStocznia/bryly21/cegly21.js';
import { odczytajZabudowe21, utworzZabudowe21 } from '../src/game/ringStocznia/bryly21/zabudowa21.js';
import { odczytajPole21, utworzPoleRingu } from '../src/game/ringStocznia/bryly21/pole21.js';
import { utworzMiasto21 } from '../src/game/ringStocznia/bryly21/miasto21.js';
import { TRYB_TORU, miejscaToru21, utworzTor21 } from '../src/game/ringStocznia/bryly21/tor21.js';
import { PLAN_TN, glebiaPlyty21, rozwiniecie21, typWiezy21, wPorcie21, przejscie21, zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { przekrojTarasu21 } from '../src/game/ringStocznia/krawedziePrzerwy21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { bryly21, wezel21 } from '../src/game/dworzec21/bryly21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import DZIALKI from '../src/game/dworzec21/dzialki21.json' with { type: 'json' };
import { ukladRingu } from '../scripts/ring21-bryly/uklady.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { plikPola21 } from './helpers/przeloty21.mjs';

const PLANETY = ['Ziemia', 'Planeta 21'], pliki = {}; for (const n of ['miasto', 'tor', 'lewa', 'dworce', 'rozrywka']) pliki[n] = plikPola21(n + '21.bin'); const dane = odczytajZabudowe21(pliki);
/** Ring ze wszystkim: przerwa na tor, Palma Nova, dworce razem z działkami dworca miejskiego. */
function ring(planeta, opcje = { przerwa: true, miastoB: true, dworce: true }) {
  const U = ukladRingu(planeta, opcje), { orbita: o, montaz } = U.droga; montaz.zarejestrujDzielnice(400000); const L = opcje.dworce ? dworce21(o) : null;
  if (L) for (const d of L) if (d.rodzaj === 'miejski') for (const i of DZIALKI.dzialki) montaz.ustaw(montaz.dzialka(d.okres, i), false); return { U, o, montaz, L };
}
const R = Object.fromEntries(PLANETY.map((p) => [p, ring(p)]));

test('cegły: bajt trzyma metry do 0,4 m przy ścianie i nigdy nie zawyża o więcej niż ćwierć metra', () => {
  let bylo = -Infinity; for (let i = 1; i < 256; i++) { assert.ok(LICZBY[i] > bylo); bylo = LICZBY[i]; }
  for (let m = -400; m <= 400; m += .37) { const v = LICZBY[kodOdleglosci(m) + 128]; assert.ok(v <= m + .2501, `${m} → ${v}`); assert.ok(m - v < 1 + Math.abs(m) * .04, `${m} → ${v}`); }
});

/** Prostopadłościan z licem na zewnątrz; `bezDna` — bez ściany od spodu, jak domy w modelach. */
function pudlo([x0, y0, z0], [x1, y1, z1], bezDna = false) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], s = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], ...(bezDna ? [] : [[3, 2, 1, 0]])];
  return { pos: Float32Array.from(p.flat()), idx: Uint32Array.from(s.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) };
}
const doPudla = (a, b, x, y, z) => { const q = [Math.max(a[0] - x, x - b[0]), Math.max(a[1] - y, y - b[1]), Math.max(a[2] - z, z - b[2])]; return Math.max(...q) > 0 ? Math.hypot(...q.map((v) => Math.max(0, v))) : Math.max(...q); };

test('wypiek: bryła bez dna jest pełna, płyta zostaje zamknięta, a odległość na zewnątrz nie jest zawyżona', () => {
  const los = losowe(7), a = [-90, -60, 0], b = [110, 75, 140], g = pudlo(a, b, true), dom = upiecz({ ...g, oczko: 10, pelnePod: 0 }), plyta = upiecz({ ...pudlo([-200, -150, 50], [200, 150, 51]), oczko: 16 });
  const W = odczytajCegly(new Uint8Array(zlozCegly([{ nazwa: 'dom', pole: dom, dane: { x: 1 } }, { nazwa: 'plyta', pole: plyta }]).bajty)); assert.equal(W.pola.dom.dane.x, 1); assert.equal(dom.raport.gubi, 0); assert.equal(plyta.raport.gubi, 0);
  const G = [0, 0, 0]; for (let i = 0; i < 6000; i++) {
    const p = [los() * 900 - 450, los() * 900 - 450, los() * 700 - 20], d = czytajCegly(W.pola.dom, ...p, G), t = doPudla(a, b, ...p); if (p[2] < 12) continue;
    if (t > 12) { assert.ok(d > 0 && d < t + 5, `na zewnątrz ${p}: ${d} zamiast ${t}`); assert.ok(d > t * .8 - 12, `${p}: ${d} zamiast ${t}`); } else if (t < -12) assert.ok(d < -4, `w środku ${p}: ${d} zamiast ${t}`);
    if (t > 15 && t < 200) { const l = Math.hypot(...G); assert.ok(l > .6 && l < 1.4, `nachylenie ${l}`); }
  }
  for (let i = 0; i < 2000; i++) { const x = los() * 396 - 198, y = los() * 296 - 148; assert.ok(czytajCegly(W.pola.plyta, x, y, 50.5) < 0, 'płyta ma rdzeń'); assert.ok(czytajCegly(W.pola.plyta, x, y, 75) > 8 && czytajCegly(W.pola.plyta, x, y, 26) > 8, 'a obok niej jest wolno'); }
});

// Nad dużą Ziemią zamiast fali są płaskie wyspy: przekrój liczy się tam, gdzie krawędź płyty biegnie wzdłuż ringu, a jej skosy sprawdza następny test.
const bezDomow = { ...dane.miasto, uklad: null, klasa: new Uint8Array(dane.miasto.n).fill(255), dal: new Uint8Array(dane.miasto.dal.length).fill(255) };
/** Łuki na wyspach, przy których krawędź płyty ma lokalnie stałą głębokość, poza portami. */
const proste = (o) => { const g = (s) => glebiaPlyty21(o, s), wy = []; for (let s = -55000; s < 290000; s += 25) if (g(s) > 6000 && !wPorcie21(o, s, 0) && Math.abs(g(s + 60) - g(s - 60)) < 2 && Math.abs(g(s + 30) - g(s - 30)) < 2) { wy.push(s); s += 15000; } return wy; };
test('taras: pole bez zabudowy zgadza się z przekrojem bryły miasta z obrazu, na płaskim, na zawiniętym i na wyspach nad Ziemią', () => {
  const odWielokata = (w, y, z) => { let m = 1e18, c = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const [a, b] = w[j], [p, q] = w[i], u = p - a, v = q - b, l = u * u + v * v, t = l ? Math.max(0, Math.min(1, ((y - a) * u + (z - b) * v) / l)) : 0; m = Math.min(m, (y - a - u * t) ** 2 + (z - b - v * t) ** 2); if ((b > z) !== (q > z) && y < (p - a) * (z - b) / (q - b) + a) c = !c; } return (c ? -1 : 1) * Math.sqrt(m); };
  for (const planeta of PLANETY) {
    const { o, montaz } = R[planeta], golaOrbita = { ...o, przerwa: null }; delete golaOrbita.miastoB; const u = rozwiniecie21(o), pole = utworzMiasto21({ orbita: golaOrbita, montaz: { ...montaz, obecny: () => false }, dane: bezDomow }), los = losowe(3); let ile = 0;
    if (u.plaski) for (const s of proste(o)) {
      const w = przekrojTarasu21(u, s, o)[0], brzeg = w[2][0]; assert.equal(w.length, 4, 'sama płyta, bez stropu i dachu');
      for (let i = 0; i < 4000; i++) {
        const y = brzeg - 700 + los() * (-1700 - brzeg + 700), z = -630 + los() * 900, a = odWielokata(w, y, z), d = pole.odstep(s, y, z, null); if (Math.abs(a) > 380) continue;
        // przy samej krawędzi sąsiednie metry łuku bywają bliżej niż przekrój, a dalej tylko o tyle, ile ucina odcinek między próbkami
        const przy = Math.abs(y - brzeg) < 450, luz = przy ? .1 * Math.abs(a) + 4 : .6; ile++; assert.ok(d < a + (przy ? 2 : .6) && d > a - luz, `${planeta} s ${s} y ${y} z ${z}: ${d} zamiast ${a}`);
      }
    } else for (const [s, f] of [[2 * u.zespol, 1], [5 * u.zespol + 900, null], [3 * u.zespol + 72000, 0]]) { const g = zgiecie21(u, s); if (f !== null) assert.equal(g, f); if (g !== 0 && g !== 1) continue; const w = przekrojTarasu21(u, s)[0]; for (let i = 0; i < 6000; i++) { const y = -22600 + los() * 21000, z = -400 + los() * 9700, a = odWielokata(w, y, z); if (Math.abs(a) > 380 || z < -300 && a < 0) continue; ile++; assert.ok(Math.abs(a - pole.odstep(s, y, z, null)) < .6, `${planeta} s ${s} y ${y} z ${z}: ${pole.odstep(s, y, z, null)} zamiast ${a}`); } }
    assert.ok(ile > 1500, `sprawdzonych ${ile}`);
  }
});

test('wyspy nad Ziemią: ściana płyty stoi na jej krawędzi z obrazu, także na skosach, a między wyspami i nad nimi jest wolno', () => {
  const { o, montaz } = R.Ziemia, u = rozwiniecie21(o), out = { n: [0, 0, 0], rodzaj: 0 }, los = losowe(31), P = PLAN_TN, z = -600, pole = utworzMiasto21({ orbita: o, montaz: { ...montaz, obecny: () => false }, dane: bezDomow });
  let skosow = 0, przerw = 0;
  for (let i = 0; i < 6000; i++) {
    const s = Math.round((-60000 + los() * 360000) / o.krok * 16) * o.krok / 16, g = glebiaPlyty21(o, s), nach = (glebiaPlyty21(o, s + 20) - glebiaPlyty21(o, s - 20)) / 40;
    if (g === 0) { przerw++; assert.ok(pole.odstep(s, P.brzeg - 1500 - los() * 16000, -400 + los() * 600, null) > 60 || glebiaPlyty21(o, s - 500) + glebiaPlyty21(o, s + 500) > 0, `między wyspami przy ${s}`); continue; }
    if (g < 4500) continue; if (Math.abs(nach) > 1) skosow++;
    const d = pole.odstep(s, P.brzeg - g, z, out); assert.ok(Math.abs(d) < .01, `krawędź przy ${s}: ${d}`);
    assert.ok(pole.odstep(s, P.brzeg - g + 120, z, null) < 0 && pole.odstep(s, P.brzeg - g - 120, z, null) > 0, `strony krawędzi przy ${s}`);
    assert.ok(pole.odstep(s, P.brzeg - g / 2 - 2000, P.poziom + 900, null) > 380, 'nad płytą nie ma stropu');
  }
  assert.ok(skosow > 300 && przerw > 300, `${skosow} ${przerw}`); assert.ok(pole.odstep(2 * u.zespol, -13950, 7500, null) === 400, 'fali miasta nie ma');
});

test('miasto: każda działka stoi tam, gdzie stawia ją obraz, a nie stoi w porcie, w przerwie, w Palma Nova, pod pasażem i na placu dworca', () => {
  const D = dane.miasto, K = D.opis.klasy, los = losowe(11), poz = {}, wnetrza = new Map();
  /** Miejsce głęboko w modelu (osie modelu): tam pole ma być ujemne, gdy dom stoi. */
  const wnetrze = (nazwa) => { if (!wnetrza.has(nazwa)) { const P = D.pola[nazwa]; let naj = [0]; for (let i = 0; i < 9000; i++) { const p = [P.x0 + los() * (P.x1 - P.x0), P.y0 + los() * (P.y1 - P.y0), 5 + los() * Math.max(5, P.z1 - 12)], d = czytajCegly(P, ...p); if (d < naj[0]) naj = [d, p]; } wnetrza.set(nazwa, naj); } return wnetrza.get(nazwa); };
  for (const planeta of PLANETY) {
    const { o, montaz } = R[planeta], u = rozwiniecie21(o), pole = utworzMiasto21({ orbita: o, montaz, dane: D }), rama = ramaMiasta21(o, u), ile = { stoi: 0, nie: 0 }, powody = new Set();
    // nad Ziemią domy stoją tylko na siedmiu wyspach (okresy −2…8) i przy dworcu PN-M1 (53)
    const okresy = u.plaski ? [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 44, 51, 53, 700] : [0, 1, 6, 8, 40, 53, 44, 51, 52, 700, -1];
    for (let q = 0; q < 26000; q++) {
      const i = Math.floor(los() * D.n), kl = D.klasa[i]; if (kl === 255) continue; const [typ, dl, gl, , nazwa] = K[kl], k = okresy[Math.floor(los() * okresy.length)], s = k * u.okres + D.s[i] * u.skala, t = D.t[i], kat = D.kat[i];
      // te same pytania co w metropolia21.js, w kolejności obrazu
      const duzy = typ >= 256 && typ < 280 || typ >= 290 && typ < 300, palac = typ >= 270 && typ < 280, skwer = typ >= 290 && typ < 300, obr = Math.abs(Math.cos(kat)) * dl * .5 + Math.abs(Math.sin(kat)) * gl * .5 + .5, r = duzy ? (palac ? 905 : skwer ? 230 : 125) : dl * .55;
      const port = typ === -2 && !u.plaski ? o.miastoB.usuwa(s, t, dl * .55) : wPorcie21(o, s, t, r), pod = typ !== -2 && przejscie21(u, s, t, duzy ? (skwer ? 223 : 138) : dl * .56), przerwa = !duzy && wPrzerwie21(o, s, obr), wyjete = !montaz.obecny(montaz.dzialka(k, i)), stoi = !port && !pod && !przerwa && !wyjete;
      const model = typ >= 256 && typ < 262 ? 'Wieza-' + (typWiezy21(u, k, D.s[i], t, typ) - 256) : nazwa, w = wnetrze(model); if (w[0] > -4) continue;
      rama.poczatek(0, 0); rama.punkt(s, t, duzy ? (palac ? -1 : -2) : typ === -2 ? 33.36 : -.27, poz, kat); const [x, y, z] = w[1], by = [poz.ny * poz.az - poz.nz * poz.ay, poz.nz * poz.ax - poz.nx * poz.az, poz.nx * poz.ay - poz.ny * poz.ax], X = poz.x + poz.ax * x + by[0] * y + poz.nx * z, Y = poz.y + poz.ay * x + by[1] * y + poz.ny * z, Z = poz.z + poz.az * x + by[2] * y + poz.nz * z;
      const a = Math.atan2(Y, X); let luk = (o.kat - a) * o.r; luk += o.obwod * Math.round((s - luk) / o.obwod); const d = pole.odstep(luk, Math.hypot(X, Y) - o.r, Z, null);
      if (stoi) { ile.stoi++; assert.ok(d < w[0] * .5 + 1, `${planeta}: działka ${i} (${nazwa}) w okresie ${k} stoi w obrazie, a pole mówi ${d.toFixed(1)} zamiast ${w[0].toFixed(1)}`); }
      else { ile.nie++; powody.add(pod ? 'pasaż' : wPrzerwie21(o, s, obr) ? 'przerwa' : port ? 'port' : 'dworzec'); }
    }
    assert.ok(ile.stoi > (u.plaski ? 3500 : 5000) && ile.nie > 1500, JSON.stringify(ile)); for (const p of u.plaski ? ['port', 'dworzec'] : ['port', 'pasaż', 'przerwa']) assert.ok(powody.has(p), `${planeta}: nie trafiło się: ${p}`);
    // plac dworca miejskiego: wyjęta działka ustępuje, a po jej odbudowie pole znów ją ma
    const d = R[planeta].L.find((q) => q.id === 'TN-M1'), nr = DZIALKI.dzialki.find((i) => i < D.n && D.klasa[i] !== 255 && K[D.klasa[i]][0] < 256), w = wnetrze(K[D.klasa[nr]][4]); rama.punkt(d.okres * u.okres + D.s[nr] * u.skala, D.t[nr], -.27, poz, D.kat[nr]);
    const [x, y, z] = w[1], X = poz.x + poz.ax * x + (poz.ny * poz.az - poz.nz * poz.ay) * y + poz.nx * z, Y = poz.y + poz.ay * x + (poz.nz * poz.ax - poz.nx * poz.az) * y + poz.ny * z, gdzie = [(o.kat - Math.atan2(Y, X)) * o.r, Math.hypot(X, Y) - o.r, poz.z + z]; assert.ok(pole.odstep(...gdzie, null) > 0, 'na placu dworca nie ma domu');
    montaz.ustaw(montaz.dzialka(d.okres, nr), true); assert.ok(pole.odstep(...gdzie, null) < 0, 'po odbudowie działka znów jest bryłą'); montaz.ustaw(montaz.dzialka(d.okres, nr), false);
  }
});

test('tor: części stoją dokładnie tam, gdzie rozkład obrazu, z rozjazdami i bez, na obu planetach', async () => {
  const { czesciObrazu } = await import('../scripts/kolizje21/obrazToru.mjs');
  for (const planeta of PLANETY) for (const rozjazdy of [true, false]) {
    const { o } = R[planeta], trasa = utworzTrase21(o, { rozjazdy }), pole = miejscaToru21(dane.tor.opis, trasa).filter((e) => !e.nazwa.endsWith(':przejscie') && !(e.nazwa === 'rampa-wylot' && e.s < 160 * o.krok)), obraz = czesciObrazu(trasa), klucz = (n, ...w) => `${n}|${w.map((v) => Math.round(v * 20)).join('|')}`;
    const A = pole.map((e) => (e.tryb === TRYB_TORU.wiraz ? klucz(e.nazwa, e.x, e.y, e.z, e.kurs * 1e4, e.kat * 1e4, e.roll * 1e4, e.skala * 1e3, e.ky * 1e7, e.kz * 1e7, e.skret * 1e7, e.slup ?? 0) : klucz(e.nazwa, e.s, e.z + 3600, e.skala, e.tryb, Math.abs(e.obrot) * 100))).sort();
    const B = obraz.map((e) => (e.tryb >= TRYB_TORU.wiraz ? klucz(e.id, e.m.x, e.m.y, e.m.z, e.m.kurs * 1e4, e.m.kat * 1e4, e.m.roll * 1e4, e.skala * 1e3, e.m.ky * 1e7, e.m.kz * 1e7, e.m.skret * 1e7, e.slup ?? 0) : klucz(e.id, e.s, e.z, e.skala, e.tryb, Math.abs(e.obrot) * 100))).sort();
    assert.equal(A.length, B.length, `${planeta}, rozjazdy ${rozjazdy}: ${A.length} zamiast ${B.length}`); assert.deepEqual(A, B); const bez = [...new Set(pole.map((e) => e.nazwa))].filter((n) => !dane.tor.pola[n]); assert.deepEqual(bez, [], 'każda część ma wypieczone pole'); if (!rozjazdy) assert.ok(pole.every((e) => !dane.tor.opis.obwodowe.includes(e.nazwa)));
  }
  assert.equal(utworzTor21({ orbita: { ...R.Ziemia.o, przerwa: null }, dane: dane.tor }), null, 'bez przerwy nie ma toru');
});

test('tor i dworce: wierzchołki modeli leżą na powierzchni pola, a iglica znika na rozkaz', async () => {
  const { czesciObrazu, trojkatyToru } = await import('../scripts/kolizje21/obrazToru.mjs'), { siatkiGlb } = await import('../scripts/kolizje21-miasto.mjs'), { o, L } = R.Ziemia, K = o.krok, trasa = utworzTrase21(o, { rozjazdy: true }), pole = utworzZabudowe21({ orbita: o, montaz: R.Ziemia.montaz, dane, dworce: L, trasa }), obraz = czesciObrazu(trasa);
  for (const [nazwa, luk, bok, z] of [['Brama', 160 * K + 200, 1500, 300], ['zejście', 175.4 * K, 200, -2300], ['Struna', 532.6 * K, 1400, -3900], ['tunel', 900.4 * K, 900, -3300], ['rampa', trasa.sRampy + 9000, 0, -1700]]) {
    const { t } = await trojkatyToru(trasa, obraz, luk, bok, z, 260); assert.ok(t.length > 900, `${nazwa}: ${t.length / 9} trójkątów`); let zle = 0, n = 0; for (let i = 0; i < t.length; i += 27) { if (Math.hypot(t[i] - luk, t[i + 1] - bok, t[i + 2] - z) > 700) continue; n++; if (pole.odstep(t[i], t[i + 1], t[i + 2], null) > 2) zle++; } assert.ok(zle <= n * .01, `${nazwa}: ${zle} z ${n} wierzchołków poza ścianą`);
  }
  const s = 808.8 * K, tor = pole.kawalki[1], bylo = pole.odstep(s, 297, -3340, null); tor.iglica(true); assert.ok(bylo > 100 && pole.odstep(s, 297, -3340, null) < 0, 'opuszczona iglica zwalnia pas główny'); tor.iglica(false); assert.equal(pole.odstep(s, 297, -3340, null), bylo);
  // most powrotu: iglica przy pasie głównym tylko w drodze z miasta B, stały środek zawsze
  const P = trasa.powrot, w = {}, naMoscie = (x) => { P.poza(P.wMostu + x, 0, -560, w); return [P.naRing(P.wMostu + x), Math.hypot(w.x, w.y) - o.r, w.z]; }, igla = naMoscie(12000), stoi = naMoscie(24000), d0 = pole.odstep(...igla, null); assert.ok(pole.odstep(...stoi, null) < 5); tor.iglicaMostu(true); assert.ok(d0 > 100 && pole.odstep(...igla, null) < 5, `${d0}`); tor.iglicaMostu(false); assert.equal(pole.odstep(...igla, null), d0);
  for (const d of L.filter((q) => q.id !== 'TN-P' && q.id !== 'PN-M1')) for (const m of [...bryly21(d), ...wezel21(d, o)].filter((q, i) => i % 9 === 0 && dane.dworce.pola[q.czesc])) {
    const S = await siatkiGlb(new URL(`../assets/terra-nova/dworzec21/${m.czesc}.glb`, import.meta.url)), g = S.poziom0, miejski = d.rodzaj === 'miejski', r0 = o.r + (miejski ? d.bok : 0), z0 = m.z ?? (miejski ? d.z : 0); let zle = 0, n = 0;
    for (let i = 0; i < g.idx.length; i += 97) { const v = g.idx[i] * 3, x = g.pos[v] * m.brzeg, y = g.pos[v + 1] * m.brzeg, luk = m.s + Math.atan2(x, r0 + y) * o.r, bok = Math.hypot(x, r0 + y) - o.r; n++; if (pole.odstep(luk, bok, g.pos[v + 2] + z0, null) > 9) zle++; } assert.ok(zle <= n * .01, `${d.id} ${m.czesc}: ${zle} z ${n}`);
  }
});

test('Palma Nova: modele zestawu, suchy grunt i dno pod wodą są bryłą, a woda i ujście Zapadliska nie', async () => {
  const { KATALOG, plikiZKatalogu } = await import('../scripts/miastoB-scena.mjs'), { ustawEgzemplarze } = await import('../src/3d/miastoB/zestawListy.js'), { STRIDE } = await import('../src/3d/miastoB/zestawPliki.js'), Z = await plikiZKatalogu(KATALOG), P16 = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2);
  assert.equal(dane.rozrywka.opis.odcisk, Object.entries(Z.opis.czesci).map(([k, c]) => `${k}:${c.odcisk}`).sort().join(' '), 'pole powstało z innego zestawu niż wczytany: node scripts/kolizje21-miasto.mjs rozrywka');
  for (const planeta of PLANETY) {
    const { o, montaz } = R[planeta], U = o.miastoB.uklad, pole = utworzZabudowe21({ orbita: o, montaz, dane: { miasto: dane.miasto, rozrywka: dane.rozrywka } }), E = ustawEgzemplarze(Z.modele, Z.miejsca, U), los = losowe(5), wy = {}; let n = 0, zle = 0;
    for (let q = 0; q < 6000; q++) {
      const i = Math.floor(los() * E.n), m = Z.modele[E.model[i]], D = E.dane, e = i * 16, sk = [D[e + 8], D[e + 9], D[e + 10]]; if (m.ruch || m.czesc === 'lodzie' || m.r * Math.max(...sk) < 20) continue; const b = m.poziomy[0], v = (Z.indeksy[b.od + Math.floor(los() * b.ile)] + b.baza) * (STRIDE / 2), [x, y, c] = [0, 1, 2].map((k) => (P16[v + k] * (b.pudlo[k + 3] - b.pudlo[k]) / 65535 + b.pudlo[k]) * sk[k]), [qx, qy, qz, qw] = [4, 5, 6, 7].map((k) => D[e + k]), tx = 2 * (qy * c - qz * y), ty = 2 * (qz * x - qx * c), tz = 2 * (qx * y - qy * x);
      U.zRamy(x + qw * tx + qy * tz - qz * ty + D[e], y + qw * ty + qz * tx - qx * tz + D[e + 1], c + qw * tz + qx * ty - qy * tx + D[e + 2], wy); n++; if (pole.odstep(U.s0 + wy.x, -2160 - wy.g, wy.h - 419, null) > 11) zle++;      // drobiazgi do 12 m (lampy, maszty) nie są bryłami
    }
    assert.ok(n > 1500 && zle < n * .01, `${planeta}: ${zle} z ${n} wierzchołków poza ścianą`);
    for (const [x, g] of [[1500, 2700], [28400, 3400]]) { const l = U.woda.poziom(x, g); assert.ok(l !== null); assert.ok(pole.odstep(U.s0 + x, -2160 - g, l - 419 + 2, null) > 15, 'nad lustrem jest wolno'); assert.ok(pole.odstep(U.s0 + x, -2160 - g, l - 419 - 45, null) < 0, 'dno jest twarde'); }
    for (const [x, g, h] of [[13000, 9200], [35000, 8000]]) { const H = U.grunt(x, g); assert.ok(pole.odstep(U.s0 + x, -2160 - g, H - 419 - 12, null) < 0 && h === undefined); }
    assert.ok(pole.odstep(U.s0 + 9900, -2160 - 200, -1400 - 419, null) > 60, 'Zapadlisko jest otwarte');
  }
});

test('całość: `wPoblizu` nie pomija żadnej ściany, liczby są skończone, a normalna ma długość 1', () => {
  for (const planeta of PLANETY) {
    const { o, montaz, L } = R[planeta], pole = utworzZabudowe21({ orbita: o, montaz, dane, dworce: L }), los = losowe(21), out = { n: [0, 0, 0], rodzaj: 0 }; let blisko = 0;
    for (let i = 0; i < 60000; i++) {
      const q = los(), s = q < .4 ? los() * o.obwod : q < .7 ? (150 + los() * 900) * o.krok : (-32 + los() * 190) * o.krok, bok = -24000 + los() * 37500, z = q < .85 ? -7000 + los() * 18000 : -1300 + los() * 1800, d = pole.odstep(s, bok, z, out); assert.ok(d >= -400 && d <= 400, `${d}`);
      if (d >= 400) continue; blisko++; assert.ok(pole.wPoblizu(s, bok, z), `${planeta}: ${s} ${bok} ${z} — ${d} m do ściany, a wPoblizu mówi nie`); assert.ok(bok > pole.pas.bokOd - 400 && bok < pole.pas.bokDo + 400 && z > pole.pas.zOd - 400 && z < pole.pas.zDo + 400); assert.ok(out.rodzaj >= 20 && out.rodzaj <= 31); const l = Math.hypot(...out.n); assert.ok(l < 1.01 && (d <= -399 || l > .99 || l === 0), `normalna ${l}`);
    }
    assert.ok(blisko > 3000, `blisko ściany ${blisko}`);
    // droga po ringu może biec dalej niż jedno okrążenie
    for (let i = 0; i < 300; i++) { const s = los() * o.obwod, bok = -20000 + los() * 18000, z = -400 + los() * 9000; assert.ok(Math.abs(pole.odstep(s, bok, z, null) - pole.odstep(s - o.obwod, bok, z, null)) < .5); }
  }
});

test('pole ringu: kanał i zabudowa razem dają bliższą z dwóch ścian, a własny montaż wyjmuje plac dworca miejskiego', DLUGI, () => {
  const pelne = odczytajPole21({ ...pliki, kanal: plikPola21('kanal21.bin') });
  for (const planeta of PLANETY) {
    const { o, montaz, L } = R[planeta], pole = utworzPoleRingu({ orbita: o, dane: pelne, dworce: L }), z = utworzZabudowe21({ orbita: o, montaz, dane, dworce: L }), los = losowe(41), out = { n: [0, 0, 0], rodzaj: 0 }, P = new Float64Array(9000), D = new Float64Array(3000); let obu = [0, 0], wewnatrz = 0;
    for (let i = 0; i < 3000; i++) P.set([(los() < .5 ? los() * 1100 : 990 + los() * 30) * o.krok, -9000 + los() * 13000, -3800 + los() * 4600], 3 * i); pole.odstepy(P, 3000, D);
    for (let i = 0; i < 3000; i++) { const q = P.subarray(3 * i, 3 * i + 3), a = pole.kanal.odstep(...q, null), b = z.odstep(...q, null), d = pole.odstep(...q, out); if (d > Math.min(a, b) + .01) { wewnatrz++; assert.ok(a < 0 && q[2] < -842 && q[0] < 306000 && d <= b, `${planeta} ${q}: kadłub znika tylko tam, gdzie jest puste miejsce na kolej`); continue; } assert.ok(Math.abs(d - Math.min(a, b)) < .01, `${planeta} ${q}: ${d}, kanał ${a}, zabudowa ${b}`); assert.equal(D[i], d); if (d < 399 && d > -399) { obu[a <= b ? 0 : 1]++; assert.equal(out.rodzaj >= 20, b < a, `${q}: rodzaj ${out.rodzaj}`); assert.ok(pole.wPoblizu(...q)); } }
    assert.ok(obu[0] > 300 && obu[1] > 300, `blisko ściany kanału ${obu[0]}, zabudowy ${obu[1]}`); assert.ok(wewnatrz > 8, `w tunelu pod miastem ${wewnatrz}`); assert.equal(pole.blad, 11);
    const bez = utworzPoleRingu({ orbita: { ...o, przerwa: null, miastoB: null }, dane: odczytajPole21({ kanal: null, miasto: pliki.miasto }) }); assert.ok(bez.odstep(75 * o.krok, -6000, -600, null) < 0, 'działa też samo miasto, bez pozostałych plików');
  }
});

test('krok prawie bez śmieci: wersja zbiorcza zostawia na stercie najwyżej kilkadziesiąt bajtów na pytanie', async () => {
  const { o, montaz, L } = R.Ziemia, pole = utworzZabudowe21({ orbita: o, montaz, dane, dworce: L }), los = losowe(9), n = 256, zestawy = [];
  for (const f of [() => [los() * 280000, -2300 - los() * 8000, -380 + los() * 300], () => [(144 + los() * 20) * o.krok, los() * 3000 - 1500, -2500 + los() * 2500], () => [(200 + los() * 800) * o.krok, los() * 3000 - 1500, -4200 + los() * 1500], () => [o.miastoB.uklad.s0 + los() * 20000, -1500 - los() * 8000, -900 + los() * 1200], () => [2 * o.obwod / Math.round(o.obwod / 146000) + los() * 9000, -10200 - los() * 11000, 8500 + los() * 500]]) { const P = new Float64Array(3 * n); for (let i = 0; i < n; i++) P.set(f(), 3 * i); zestawy.push(P); }
  const D = new Float64Array(n), N = new Float64Array(3 * n), krok = (i) => pole.odstepy(zestawy[i % zestawy.length], n, D, N), bieg = () => { for (let i = 0; i < 150; i++) krok(i); }; bieg();
  const b = await untilSteady(() => allocatedBytes(krok, 60), (v) => v < 60 * n * 40, { warm: bieg }); assert.ok(b < 60 * n * 40, `${(b / 60 / n).toFixed(1)} B na pytanie`);
});

test('pole jest czyste: bez three, DOM i okna', () => {
  const byly = new Set(), idz = (u) => { if (byly.has(u.href)) return; byly.add(u.href); const t = readFileSync(u, 'utf8'); assert.ok(!/from ['"]three/.test(t), `${u.pathname} bierze three`); assert.ok(!/\b(window|document)\./.test(t.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')), `${u.pathname} sięga strony`); for (const [, q] of t.matchAll(/from\s+['"](\.[^'"]+\.js)['"]/g)) idz(new URL(q, u)); };
  idz(new URL('../src/game/ringStocznia/bryly21/pole21.js', import.meta.url)); assert.ok(byly.size > 12); assert.ok(![...byly].some((u) => u.includes('/src/3d/')), 'nic z obrazu');
});
