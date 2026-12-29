// Piesi i auta w mieście próbnym agentów: czy auto wjeżdża w człowieka, jak długo ludzie czekają przed jezdnią i ile przez nich trwa przejazd. Bez przeglądarki.
//
//   node scripts/agenci-miasta-piesi.mjs [male | srednie | duze | mosty] [od godziny] [do godziny]
//
// Uruchom po zmianie jazdy, świateł albo tras pieszych. Dobrze jest, gdy „jedzie ulicą” to najwyżej kilkanaście próbek na dobę, najdłuższe czekanie do ok. 150 s
// (dłuższe oznacza blokadę wzajemną), a „utknęło” wynosi 0 albo 1.
import { readFileSync } from 'node:fs';
import { wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzAgentow, krokAgentow } from '../src/game/cityBuilder/agenciMiasta.js';
import { STAN } from '../src/game/cityBuilder/agenciJazda.js';
import { POJAZDY, KLASA } from '../src/game/cityBuilder/agenciLiczby.js';
import { F, POLA, GDZIE_JEST } from '../src/game/cityBuilder/agenciBufor.js';
import { stanRuchu } from '../src/game/cityBuilder/agenciOpis.js';
import { zasiedl } from '../dema/agenci-miasta/ludzie.js';
import { sieciOsiedli } from '../dema/agenci-miasta/osiedla.js';

const nazwa = process.argv[2] || 'srednie', [ludzi, rezydencji] = { male: [1000, 0], srednie: [5000, 3], duze: [20000, 8], mosty: [2000, 0] }[nazwa], od = +(process.argv[3] ?? 0), doo = +(process.argv[4] ?? 24), KROK = 0.5, B = 12;
const m = wczytajMiasto(readFileSync(new URL(`../dema/agenci-miasta/miasta/${nazwa}.json`, import.meta.url), 'utf8')), { G, krok } = zasiedl(m, ludzi, { rezydencji }), M = utworzAgentow({ czas: G.czas, siecOsiedla: sieciOsiedli(m) }), bufor = M.bufor;
const klucz = (x, y) => Math.floor(x / B) * 65536 + Math.floor(y / B), gdzie = new Map(), przyklady = [];
let probek = 0, naJezdni = 0, czeka = 0, najdluzej = 0;
for (let i = 0; i < 1800 / KROK; i++) {
  krok(KROK); krokAgentow(M, KROK, G, m);
  const h = stanRuchu(M).doba * 24;
  if (h < od || h >= doo) continue;
  const T = bufor.teraz, auta = new Map(), stan = new Map();
  for (let q = 0; q < M.A.maks; q++) if (M.A.stan[q]) stan.set(M.A.nr[q], M.A.stan[q]);
  for (let q = 0; q < bufor.n; q++) {
    if (!bufor.klasa[q] || bufor.ukryty[q] || bufor.gdzie[q] > GDZIE_JEST.osiedle) continue;
    const o = q * POLA;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = klucz(T[o + F.x] + a * B, T[o + F.y] + b * B); if (auta.has(k)) auta.get(k).push(q); else auta.set(k, [q]); }
  }
  for (const p of M.piesi) {
    const q = p.dane.slot;
    if (M.czas < p.start || bufor.ukryty[q]) continue;
    const x = T[q * POLA + F.x], y = T[q * POLA + F.y];
    probek++; if (p.na) naJezdni++; if (p.czeka > 0) { czeka++; najdluzej = Math.max(najdluzej, p.czeka); }
    for (const c of auta.get(klucz(x, y)) || []) {
      const P = POJAZDY[bufor.model[c]], w = c * POLA, k = T[w + F.kurs], dx = x - T[w + F.x], dy = y - T[w + F.y];
      if (Math.abs(dx * Math.cos(k) + dy * Math.sin(k)) > P.dl / 2 || Math.abs(dy * Math.cos(k) - dx * Math.sin(k)) > P.szer / 2) continue;
      const miejsce = bufor.gdzie[c] === GDZIE_JEST.osiedle ? 'w osiedlu' : stan.get(bufor.numer[c]) === STAN.jazda ? 'jedzie ulicą' : 'w bramie', kto = bufor.klasa[q] === KLASA.robot ? (p.praca && p.praca.zostalo > 0 && p.praca.zostalo < p.praca.czas ? ' (robot przy pracy)' : ' (robot)') : '';
      gdzie.set(miejsce + kto, (gdzie.get(miejsce + kto) || 0) + 1);
      if (miejsce === 'jedzie ulicą' && przyklady.length < 6) przyklady.push(`  godz. ${h.toFixed(2)} (${x.toFixed(0)}, ${y.toFixed(0)}) ${P.model}, ${bufor.klasa[q] === KLASA.robot ? 'robot' : 'człowiek'} ${p.na ? 'na jezdni' : 'na chodniku'}`);
    }
  }
}
const s = M.A.stat;
console.log(`${nazwa}: ${probek} położeń pieszych co ${KROK} s, na jezdni ${(100 * naJezdni / probek).toFixed(1)}%, czeka przed nią ${(100 * czeka / probek).toFixed(1)}%, najdłużej ${najdluzej.toFixed(0)} s`);
console.log(`auto w człowieku (położeń): ${[...gdzie].map(([k, n]) => `${k} ${n}`).join(', ') || 'ani razu'} | przejazd ${(s.sumaS / s.dojechalo).toFixed(0)} s, bez korka ${(s.sumaIdeal / s.dojechalo).toFixed(0)} s, utknęło ${s.utknelo}`);
if (przyklady.length) console.log(przyklady.join('\n'));
