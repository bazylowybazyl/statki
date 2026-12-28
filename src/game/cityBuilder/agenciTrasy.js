// City builder — AGENCI, TRASY: którędy jechać z łuku na łuk, żeby dojechać najszybciej przy obecnym ruchu. Czysty JS, bez three, DOM
// i Math.random.
//
// Dla każdego CELU (łuk, na którym stoi budynek, albo port cytadeli) liczy się jedno drzewo: z każdego łuku sieci wiadomo, w który
// następny skręcić. Auto pyta drzewo na każdym skrzyżowaniu, więc po zatorze albo zmianie dróg samo wybiera inną drogę. Drzewa
// powstają przy pierwszym pytaniu i odświeżają się po kilka na krok, dlatego koszt nie zależy od liczby aut. Czekanie liczy się osobno dla
// każdego skrętu, bo na jednej drodze pas do skrętu w lewo może stać, gdy reszta jedzie.
import { AGENCI, los01 } from './agenciLiczby.js';

const C = AGENCI.trasy;

/** Pamięć tras sieci `S` (`utworzSiecPasow`). Jazda ustawia `koszt[luk]` — obecny czas przejazdu łuku i `czekanie[luk][skręt]` [s]. */
export function utworzTrasy(S) {
  const n = S.luki.length, kopiec = S.nast.reduce((s, l) => s + l.length, n + 16);
  const R = { S, n, port: n, koszt: new Float64Array(n), wolny: new Float64Array(n), poprz: S.luki.map(() => []), drzewa: new Map(), puste: new Map(), kolejka: [], kv: new Int32Array(kopiec), kd: new Float64Array(kopiec) };
  for (const a of S.luki) R.koszt[a.id] = R.wolny[a.id] = a.L / a.v;
  R.przejazd = S.nast.map((l) => l.map((q) => {
    const i = q.lac.find((c) => c >= 0), e = S.nP + i;
    return C.skret[q.ruch] + S.L[e] / S.v[e];
  }));
  R.czekanie = S.nast.map((l) => new Float64Array(l.length)); R.bezCzekania = S.nast.map((l) => new Float64Array(l.length));
  S.nast.forEach((l, a) => l.forEach((q, j) => R.poprz[q.luk].push(a, j)));
  return R;
}

/** Drzewo do celu `cel` (numer łuku albo `R.port`): { T — czas od początku łuku do początku celu, n1, n2 — następny przejazd (numer w `nast`) }. */
function policz(R, cel, D, pusto = false) {
  const { S, wolny, przejazd, poprz, kv, kd } = R, koszt = pusto ? wolny : R.koszt, czekanie = pusto ? R.bezCzekania : R.czekanie, { T, n1, n2 } = D;
  T.fill(Infinity); n1.fill(-1); n2.fill(-1);
  let ile = 0;
  const wstaw = (v, d) => { let i = ile++; while (i > 0) { const p = (i - 1) >> 1; if (kd[p] <= d) break; kv[i] = kv[p]; kd[i] = kd[p]; i = p; } kv[i] = v; kd[i] = d; };
  if (cel === R.port) { for (const a of S.port >= 0 ? S.skrz[S.port].wej : []) { T[a] = koszt[a]; wstaw(a, T[a]); } } else { T[cel] = 0; wstaw(cel, 0); }
  while (ile > 0) {
    const u = kv[0], du = kd[0], v0 = kv[--ile], d0 = kd[ile];
    let i = 0;
    for (;;) { let j = 2 * i + 1; if (j >= ile) break; if (j + 1 < ile && kd[j + 1] < kd[j]) j++; if (kd[j] >= d0) break; kv[i] = kv[j]; kd[i] = kd[j]; i = j; }
    kv[i] = v0; kd[i] = d0;
    if (du > T[u] + 1e-9) continue;
    const P = poprz[u];
    for (let q = 0; q < P.length; q += 2) {
      const a = P[q], j = P[q + 1], d = du + przejazd[a][j] + czekanie[a][j] + wolny[a];
      if (a === cel || d >= T[a] - 1e-9) continue;
      T[a] = d; n1[a] = j; wstaw(a, d);
    }
  }
  // druga droga: prawie tak samo szybka i na pewno bliżej celu, więc nie zrobi pętli; na łuku celu — którędy wrócić na jego początek
  for (let a = 0; a < R.n; a++) {
    const l = S.nast[a];
    let naj = Infinity, j1 = -1;
    for (let j = 0; j < l.length; j++) { const d = T[l[j].luk] + przejazd[a][j] + czekanie[a][j]; if (d < naj) { naj = d; j1 = j; } }
    if (a === cel) { n1[a] = j1; continue; }
    if (n1[a] < 0) continue;
    let drugi = Infinity;
    for (let j = 0; j < l.length; j++) {
      if (j === n1[a] || l[j].ruch === 3) continue;
      const d = T[l[j].luk] + przejazd[a][j] + czekanie[a][j];
      if (d < drugi && T[l[j].luk] < T[a] - 1 && d + wolny[a] <= T[a] * (1 + C.zapas)) { drugi = d; n2[a] = j; }
    }
  }
}

/** Drzewo celu; liczy się, gdy go nie ma. */
export function drzewo(R, cel, teraz) {
  let D = R.drzewa.get(cel);
  if (!D) {
    D = { cel, od: teraz, uzyte: teraz, T: new Float64Array(R.n), n1: new Int8Array(R.n), n2: new Int8Array(R.n) };
    policz(R, cel, D);
    R.drzewa.set(cel, D); R.kolejka.push(D);
  }
  D.uzyte = teraz;
  return D;
}

/** Drzewo celu po pustych ulicach: dla wozów na sygnale, bo ich korek nie zatrzymuje. Ważne do zmiany dróg. */
export function drzewoPuste(R, cel) {
  let D = R.puste.get(cel);
  if (!D) { D = { cel, T: new Float64Array(R.n), n1: new Int8Array(R.n), n2: new Int8Array(R.n) }; policz(R, cel, D, true); if (R.puste.size > 60) R.puste.clear(); R.puste.set(cel, D); }
  return D;
}

/** Odświeża najstarsze drzewa (najwyżej `C.naKrok`), nieużywane od minuty wyrzuca. */
export function odswiezTrasy(R, teraz) {
  for (let i = 0; i < C.naKrok && R.kolejka.length && teraz - R.kolejka[0].od >= C.wazne; i++) {
    const D = R.kolejka.shift();
    if (teraz - D.uzyte > 60) { R.drzewa.delete(D.cel); continue; }
    policz(R, D.cel, D);
    D.od = teraz; R.kolejka.push(D);
  }
}

/** Następny przejazd z łuku `a` w drodze do celu (numer w `S.nast[a]`, −1 — nie ma drogi). Część kierowców woli drugą, prawie równie dobrą. */
export function nastepny(R, D, a, ziarno) {
  const j = D.n1[a];
  return D.n2[a] >= 0 && los01(ziarno, a, 5) < 0.35 ? D.n2[a] : j;
}
