// City builder — AGENCI, PRZESIADKI: spacer na stację, przejazd do drugiej stacji, spacer na miejsce. Czysty JS, bez three, DOM i Math.random.
//
// Rodzaj przejazdu to WIERSZ w `AGENCI.przejazdy`. Dziś jest jeden: powietrzna taksówka. Autobus z zajezdni albo kolej miejska to następny wiersz i budowla
// w gospodarce, bez zmian w tym pliku. Sposób jazdy (`jak`) wybiera, kto prowadzi pojazd:
//  - 'lot'    — z płyty na płytę nad ulicami (`agenciMiasta.js`, rezerwacja płyt na obu końcach);
//  - 'ulica'  — zwykłe auto albo autobus na pasach, więc stoi w tych samych korkach;
//  - 'ukryty' — pod ziemią: nikogo nie widać, liczy się prędkość `v` i odległość stacji.
//
// Kto z czego korzysta, decyduje gospodarka (`gospodarkaLoty.js`: stacja blisko domu i druga blisko pracy). Na stacji ludzie zbierają się do jednego pojazdu (`miejsc`),
// a nikt nie czeka dłużej niż `czeka` s. Pojazd, który dojechał, zabiera czekających dalej, a gdy nikogo nie ma, wraca pusty do swojej stacji i tam znika.
import { AGENCI, NR_POJAZDU } from './agenciLiczby.js';

/** Droga pod ziemią jest dłuższa od linii prostej tyle razy. */
const KRETA = 1.15;

/** `rodzaje` — tabela przejazdów, `kolejki` — { rodzaj, a, b, l — podróże czekających, od najdłużej czekającego }, `podZiemia` — kursy, których nie widać, `nr` — numer kursu. */
export const utworzStacje = (rodzaje = AGENCI.przejazdy) => ({ rodzaje, kolejki: new Map(), podZiemia: [], nr: 0 });

/** Pierwszy kawałek podróży `d`: spacer na stację `a`, skąd pojedzie na `b`, a stamtąd dojdzie tam, dokąd szedł. */
export const spacerNaStacje = (d, rodzaj, a, b) => ({ ...d, dokad: a, pieszo: true, etap: 1, przejazd: rodzaj, stacjaCelu: b, naKoniec: d.dokad, poczatek: d.skad });
/** Ostatni kawałek: spacer ze stacji `z` na miejsce. Gdy stacji już nie ma albo nie działa droga, autem. */
const dalej = (G, d, z, kiedy, pieszo) => ({ ...d, skad: G.B[z] ? z : d.poczatek, dokad: d.naKoniec, kiedy, pieszo, etap: 3, wDrodze: false, slot: -1, numer: 0 });

/** Podróżny `d` doszedł na stację w chwili `s` i czeka na przejazd. */
export function naStacji(S, d, s) {
  const k = `${d.przejazd} ${d.dokad} ${d.stacjaCelu}`;
  let q = S.kolejki.get(k);
  if (!q) S.kolejki.set(k, q = { rodzaj: d.przejazd, a: d.dokad, b: d.stacjaCelu, l: [] });
  d.czekaOd = s; q.l.push(d);
}
/** Kurs rodzaju `rodzaj` ze stacji `a` na `b` z ludźmi `l`: podróż pojazdu, a pod ziemią tylko godzina przyjazdu. `dom` — stacja, do której wraca, `plyta` — skąd startuje. */
function kurs(S, G, s, rodzaj, a, b, l, dom, plyta, out) {
  const R = S.rodzaje[rodzaj], d = { skad: a, dokad: b, kiedy: s, osob: l.length, poCo: l.length ? l[0].poCo : 'dom', grupa: 'ludzie', lot: R.jak === 'lot', pieszo: false, nr: S.nr++ & 63, dom, typ: NR_POJAZDU[R.pojazd], kurs: rodzaj, pasazerowie: l, plyta };
  if (R.jak !== 'ukryty') { out.push(d); return; }
  const A = G.B[a], B = G.B[b], dx = A.x - B.x, dy = A.y - B.y;
  S.podZiemia.push({ d, koniec: s + R.wsiada + (Math.sqrt(dx * dx + dy * dy) * KRETA) / R.v });
}
/** Sekunda `s`: kursy dla czekających i przyjazdy pod ziemią. Dopisuje podróże do `out`. */
export function stacje(S, G, s, out) {
  for (let i = S.podZiemia.length - 1; i >= 0; i--) if (S.podZiemia[i].koniec <= s) { const { d } = S.podZiemia[i]; S.podZiemia.splice(i, 1); dojechal(S, G, d, s, out); }
  for (const [k, q] of S.kolejki) {
    const R = S.rodzaje[q.rodzaj];
    if (!q.l.length) { S.kolejki.delete(k); continue; }
    if (!G.B[q.a] || !G.B[q.b] || !G.kot[q.a] || !G.kot[q.b]) { for (const d of q.l) out.push(dalej(G, d, q.a, s, false)); S.kolejki.delete(k); continue; }
    if (q.l.length >= R.miejsc || s - q.l[0].czekaOd >= R.czeka) kurs(S, G, s, q.rodzaj, q.a, q.b, q.l.splice(0, R.miejsc), q.a, -1, out);
  }
}
/** Kurs `d` dotarł na stację: ludzie wysiadają i idą dalej, a pojazd bierze następnych albo wraca do siebie. Dopisuje podróże do `out`. */
export function dojechal(S, G, d, s, out) {
  d.pasazerowie.forEach((p, i) => out.push(dalej(G, p, d.dokad, s + Math.floor(i * 1.5), true)));
  if (S.rodzaje[d.kurs].jak === 'ukryty') return;
  const plyta = d.plytaCelu ?? -1;
  let naj = null;
  for (const q of S.kolejki.values()) if (q.rodzaj === d.kurs && q.a === d.dokad && q.l.length && G.B[q.b] && (!naj || q.l[0].czekaOd < naj.l[0].czekaOd)) naj = q;
  if (naj) kurs(S, G, s, d.kurs, naj.a, naj.b, naj.l.splice(0, S.rodzaje[d.kurs].miejsc), d.dom, plyta, out); else if (d.dokad !== d.dom && G.B[d.dom] && G.kot[d.dom]) kurs(S, G, s, d.kurs, d.dokad, d.dom, [], d.dom, plyta, out);
}
/** Ilu ludzi czeka teraz na stacjach i jedzie pod ziemią. */
export function naStacjach(S) { let n = 0; for (const q of S.kolejki.values()) n += q.l.length; for (const q of S.podZiemia) n += q.d.osob; return n; }
