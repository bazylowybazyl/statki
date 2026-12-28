// Pole kolizji wobec tego, co naprawdę rysuje gra: listy miasta z `metropolia21.js` i części toru z rozkładu, w losowych miejscach, w obie strony. Każda widoczna
// powierzchnia zatrzymuje okręt, a przy każdej ścianie pola coś widać. Pełny przegląd z przekrojami: `node scripts/kolizje21-sprawdz.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DLUGI, TESTY_DLUGIE } from './helpers/dlugie.mjs';
import { plikPola21 } from './helpers/przeloty21.mjs';

const wynik = (w) => JSON.stringify(w);
test('miasto na obu planetach: losowe kwartały, bulwar, ściana i dach, a nad Ziemią wyspy z ich krawędzią', DLUGI, async () => {
  if (!TESTY_DLUGIE) return; const { obrazRingu, uklad21 } = await import('../scripts/kolizje21/obraz.mjs'), { losowe, porownaj } = await import('../scripts/kolizje21/porownaj.mjs'), { odczytajMiasto21, utworzMiasto21 } = await import('../src/game/ringStocznia/bryly21/miasto21.js'), { glebiaPlyty21, rozwiniecie21, wPorcie21, zgiecie21 } = await import('../src/game/ringStocznia/dzielnice21.js'), dane = odczytajMiasto21(plikPola21('miasto21.bin'));
  for (const planeta of ['Ziemia', 'Planeta 21']) {
    const U = uklad21(planeta, { przerwa: true, miastoB: true, dworce: true }), o = U.droga.orbita, u = rozwiniecie21(o), O = await obrazRingu(U), pole = utworzMiasto21({ orbita: o, montaz: U.droga.montaz, dane }), los = losowe(planeta.length * 77), K = o.krok;
    // nad Ziemią: kwartały w głębi wysp i na ich brzegu, gdzie część domów jest odrzucona, sama krawędź płyty i dojazd do PN-M1
    const wyspy = () => { const wy = []; while (wy.length < 6) { const s = -55000 + los() * 345000, t = 400 + los() * 15000; if (!wPorcie21(o, s, t, 60)) wy.push([s, -2160 - t, -380 + los() * 200]); } while (wy.length < 10) { const s = -55000 + los() * 345000, g = glebiaPlyty21(o, s); if (g > 4500) wy.push([s, -2160 - g + (wy.length & 1 ? 900 : 150), -500]); } return wy.concat([[1970726 - 900, -2160 - 15292, -380]]); };
    const miejsca = u.plaski ? wyspy() : Array.from({ length: 6 }, () => [(35 + los() * 110) * K, -2600 - los() * 7000, -380 + los() * 200]).concat([[2 * u.zespol + 900, -10900, 8800], [2 * u.zespol + 1500, -13200, 3000 + los() * 4000], [2 * u.zespol + 3500 * los(), -13000 - los() * 7000, 8720], [5 * u.zespol + 200, -11200, 400]]);
    let porownane = 0;
    for (const p of miejsca) {
      const r = 420, { t, nazwy } = O.trojkaty(...p, r); if (t.length < 9 * 50) continue; porownane++; const w = porownaj({ odstep: (a, b, c) => pole.odstep(a, b, c, null), t, nazwy, srodek: p, r, los, probek: 1500, promieni: 900, pomin: (a, b, c) => c < -842 }), gdzie = `${planeta} ${p.map(Math.round)} (zgięcie ${zgiecie21(u, p[0])}): ${wynik(w)}`;
      assert.equal(w.widac.ponad5, 0, 'widać, a nie zatrzymuje — ' + gdzie); assert.ok(w.widac.ponad2 <= 8, gdzie); assert.ok(w.niewidac.ponad20 <= w.niewidac.n * .03, 'zatrzymuje, a nie widać — ' + gdzie); assert.ok(w.niewidac.p50 < 8, gdzie); assert.ok(w.zawyza.p999 < 9, 'pole zawyża odległość — ' + gdzie);
    }
    assert.ok(porownane >= 7, `${planeta}: obraz ma miasto tylko w ${porownane} miejscach`);
  }
});

test('tor na obu planetach: Brama, zejście, Struna, Klif, tunel, rampa i obwód', DLUGI, async () => {
  if (!TESTY_DLUGIE) return; const { ukladRingu } = await import('../scripts/ring21-bryly/uklady.mjs'), { czesciObrazu, trojkatyToru } = await import('../scripts/kolizje21/obrazToru.mjs'), { losowe, porownaj } = await import('../scripts/kolizje21/porownaj.mjs'), { odczytajCegly } = await import('../src/game/ringStocznia/bryly21/cegly21.js'), { utworzTor21 } = await import('../src/game/ringStocznia/bryly21/tor21.js'), { utworzTrase21 } = await import('../src/game/tor21/trasa21.js'), dane = odczytajCegly(plikPola21('tor21.bin'));
  for (const planeta of ['Ziemia', 'Planeta 21']) {
    const o = ukladRingu(planeta, { przerwa: true }).droga.orbita, trasa = utworzTrase21(o, { rozjazdy: true }), pole = utworzTor21({ orbita: o, dane, trasa }), czesci = czesciObrazu(trasa), los = losowe(planeta.length * 31), K = o.krok;
    for (const [nazwa, ...p] of [['Brama', 160 * K, 0, 0], ['zejście', (162 + los() * 25) * K, 700, -2000], ['Grzbiet', (195 + los() * 40) * K, 0, -3500], ['Struna', (245 + los() * 140) * K, 0, -3500], ['fabryka', (400 + los() * 100) * K, 0, -3500], ['Akwedukt', (750 + los() * 100) * K, 0, -3900], ['Klif', 858 * K - 600, 0, -3300], ['tunel', (862 + los() * 100) * K, 0, -3600], ['rampa', trasa.sRampy + 9500, 0, -1100], ['łącznica', 452.5 * K, -9450, -3600]]) {
      const r = 900, { t, nazwy } = await trojkatyToru(trasa, czesci, ...p, r), w = porownaj({ odstep: (a, b, c) => pole.odstep(a, b, c, null), t, nazwy, srodek: p, r, los, probek: 1500, promieni: 900 }), gdzie = `${planeta}, ${nazwa} ${p.map(Math.round)}: ${wynik(w)}`;
      assert.equal(w.widac.ponad2, 0, 'widać, a nie zatrzymuje — ' + gdzie); assert.ok(w.niewidac.ponad20 <= w.niewidac.n * .06, 'zatrzymuje, a nie widać — ' + gdzie); assert.ok(w.zawyza.p999 < 11, 'pole zawyża odległość — ' + gdzie);
    }
  }
});
