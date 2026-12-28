// PARKI — układ z danych gry do JSON-u dla podglądu w Blenderze (`scena.py`). Te same moduły, które stawiają park na stronie.
//   node scripts/blender/miasto-parki/uklad.mjs                 → .tmp/modele-parki/uklad.json; wypisuje czas i liczby każdego układu
//   node scripts/blender/miasto-parki/uklad.mjs --stok 0.11 -0.05   dokłada park na zboczu (nachylenie w x i w y) z wysokością ziemi z `PoleZabudowy`
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PARKI, brylyParku, projektParku, ulozPark } from '../../../src/game/cityBuilder/parkiBudowy.js';
import { PROJEKTY } from '../../../src/game/cityBuilder/parkiUklady.js';
import { PoleZabudowy } from '../../../src/game/cityBuilder/terenBudowy.js';
import { polozNaTerenie } from '../../../src/game/cityBuilder/naTerenie.js';
import { katalogDrzew } from '../../../src/game/cityPlan/lasy.js';

const gatunki = katalogDrzew(JSON.parse(readFileSync('dema/propy-miasta/modele/drzewa-neon.json', 'utf8'))), out = {};
const opis = (U, K) => ({ ...U, dl: K.dl, gl: K.gl, kawalki: U.kawalki.map((k) => ({ ox: k.ox, oy: k.oy, p: [...k.pozycje].map((v) => +v.toFixed(3)), w: [...k.pow].map((v) => +v.toFixed(3)), i: [...k.indeksy] })) });
// numer budowli wybiera projekt i odbicie: pierwsza seria bez odbicia, druga (`bo3`, `bo4`…) w lustrze względem osi y
for (const [rodzaj, K] of Object.entries(PARKI)) for (let i = 0, n = PROJEKTY[K.projekty].length; i < (K.rowny ? n : 2 * n); i++) {
  const id = `bo${i}`, t = performance.now(), U = ulozPark({ id, rodzaj, x: 0, y: 0, obrot: 0 }, { gatunki }), ms = performance.now() - t;
  out[`${rodzaj}-${id}`] = opis(U, K);
  if (i < n) console.log(rodzaj.padEnd(18), U.nazwa.padEnd(18), `${ms.toFixed(1)} ms`, JSON.stringify(U.liczby));
}
const q = process.argv.indexOf('--stok');
if (q > 0) for (const rodzaj of ['park-sredni', 'park-duzy']) {
  const [gx, gy] = [+process.argv[q + 1], +process.argv[q + 2]], K = PARKI[rodzaj], b = { id: 'bo0', rodzaj, x: 0, y: 0, obrot: 0 };
  const T = { baza: (x, y) => gx * x + gy * y + 1.6 * Math.sin(x / 41) * Math.cos(y / 37), punkt: () => ({ z: 0, woda: 500 }) }, pole = new PoleZabudowy({ N: 64 });
  // ulica przed frontem: równa w poprzek, idzie za stokiem
  const y0 = -K.gl / 2 - 0.5, droga = { klucz: 'd', x0: -300, x1: 300, y0: y0 - 13, y1: y0, odl: (x, y) => Math.abs(y - y0 + 6.5) - 6.5, wys: (x) => T.baza(x, y0 - 6.5) };
  pole.ustaw([droga, ...brylyParku(b, T)], T);
  const m = K.dl / 2 + 40, krok = 2, n = Math.round(2 * m / krok) + 1, w = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) w.push(+pole.wysokosc(-m + i * krok, -m + j * krok).toFixed(3));
  // kawałki leżą tak jak w grze: `polozNaTerenie` dzieli je i podnosi na kratkę wysokości
  const U = ulozPark(b, { teren: T, gatunki }); U.kawalki = U.kawalki.map((k) => polozNaTerenie(k, (x, y) => pole.wysokosc(x, y)));
  out[`${rodzaj}-stok`] = { ...opis(U, K), polozone: true, grunt: { m, krok, n, w } };
  const P = projektParku(b, T), h = ([x, y]) => T.baza(x, y); console.log(`${rodzaj} na stoku: ${P.projekt.nazwa}, odbicie ${P.odbicie}, woda ${(h(P.projekt.wysoko) - h(P.projekt.nisko)).toFixed(1)} m niżej niż wzgórze`);
}
mkdirSync('.tmp/modele-parki', { recursive: true });
writeFileSync('.tmp/modele-parki/uklad.json', JSON.stringify(out));
