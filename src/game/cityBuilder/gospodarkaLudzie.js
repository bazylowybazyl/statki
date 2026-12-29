// City builder — MIESZKAŃCY: każdy człowiek osobno, ze stałym domem i stałą pracą (decyzja z rozmowy z użytkownikiem 2026-12-27:
// nie „najbliższy wolny dom co wieczór”). Czysty JS, bez three, DOM i Math.random.
//
// `L` — tablice po jednej pozycji na człowieka: `dom` i `praca` (numery budynków gospodarki; dom 0 — cytadela, praca −1 — brak),
// `flagi` (1 — w wieku pracy, 2 — czeka na statek do domu, 4 — patrycjusz, nie pracuje, 8 — lata do pracy, `gospodarkaLoty.js`), `min` (dojazd do pracy [min]), `od` (od kiedy bez domu [s]).
// Usunięty oddaje miejsce ostatniemu, więc numer człowieka nie jest stały — stałe są jego dom i praca.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { PODATKI } from './podatkiLiczby.js';

export const PRACUJE = 1, WYJEZDZA = 2, PATRYCJUSZ = 4, LATA = 8;
const POLA = { dom: Int32Array, praca: Int32Array, flagi: Uint8Array, min: Float32Array, od: Float64Array };

export function utworzLudzi(miejsc = 1024) {
  const L = { n: 0, nr: 0, latali: false };
  for (const [k, T] of Object.entries(POLA)) L[k] = new T(miejsc);
  return L;
}

/** Nowy człowiek w cytadeli; co który pracuje — z kolejnego numeru (`pracujacy`). */
export function dodajCzlowieka(L, czas, patrycjusz = false) {
  if (L.n >= L.dom.length) for (const [k, T] of Object.entries(POLA)) { const t = new T(L.dom.length * 2); t.set(L[k]); L[k] = t; }
  const i = L.n++, P = GOSPODARKA.pracujacy;
  L.dom[i] = 0; L.praca[i] = -1; L.min[i] = 0; L.od[i] = czas;
  L.flagi[i] = patrycjusz ? PATRYCJUSZ : L.nr++ % P.z < P.pracuje ? PRACUJE : 0;
  return i;
}
function usunCzlowieka(L, i) {
  const j = --L.n;
  if (i !== j) for (const k of Object.keys(POLA)) L[k][i] = L[k][j];
}

/** Liczniki budynków z ludzi (jedno przejście): `mieszka`, `pracownicy`, `zatrudnieni`, `sumaMin`, `pracuje`. Zwraca sumy miasta. */
export function policzLudzi(B, L, out) {
  for (const b of B) if (b) { b.mieszka = b.pracownicy = b.zatrudnieni = b.sumaMin = b.pracuje = 0; }
  out.ludnosc = L.n; out.wCytadeli = out.wPrzebudowie = out.patrycjusze = out.czekaPatrycjuszy = out.czekaja = out.pracownicy = out.zatrudnieni = 0;
  for (let i = 0; i < L.n; i++) {
    const f = L.flagi[i];
    if (f & WYJEZDZA) { out.czekaja++; if (f & PATRYCJUSZ) out.czekaPatrycjuszy++; continue; }
    if (f & PATRYCJUSZ) out.patrycjusze++;
    const d = B[L.dom[i]];
    d.mieszka++;
    if (L.dom[i] === 0) out.wCytadeli++; else if (d.plac) out.wPrzebudowie++;
    if (!(f & PRACUJE)) continue;
    d.pracownicy++; out.pracownicy++;
    if (L.praca[i] < 0) continue;
    d.zatrudnieni++; out.zatrudnieni++; d.sumaMin += L.min[i]; B[L.praca[i]].pracuje++;
  }
  return out;
}

/**
 * Budynki, których już nie ma (jedno przejście po ludziach): z budynku w PRZEBUDOWIE (`b.cele` — numery gotowych budynków jego grupy)
 * mieszkańcy i pracownicy przechodzą do nowego, dopóki jest miejsce; ze znikającego (`b.znika`) reszta wraca do cytadeli i szuka
 * domu od `czas`, pracownicy tracą pracę.
 */
export function wyprowadz(B, L, kot, S, czas) {
  for (let i = 0; i < L.n; i++) {
    const d = L.dom[i], p = L.praca[i], D = B[d], Z = p < 0 ? null : B[p];
    let zmiana = false;
    if (D.cele || D.znika) {
      const c = L.flagi[i] & PATRYCJUSZ ? (D.celRez >= 0 && B[D.celRez].mieszka < B[D.celRez].m ? D.celRez : -1) : wolnyCel(B, D.cele, 'm', 'mieszka');       // patrycjusz tylko do rezydencji
      if (c >= 0) { if (!B[c].mieszka++) B[c].zad = D.zad; L.dom[i] = c; zmiana = true; } else if (D.znika) { L.dom[i] = 0; L.od[i] = czas; zmiana = true; }
    }
    if (Z && (Z.cele || Z.znika)) {
      const c = wolnyCel(B, Z.cele, 'p', 'pracuje');
      if (c >= 0) { B[c].pracuje++; L.praca[i] = c; zmiana = true; } else if (Z.znika) L.praca[i] = -1;
    }
    if (zmiana && L.praca[i] >= 0) { L.min[i] = czasPrzejazdu(S, kot[L.dom[i]], kot[L.praca[i]]); if (L.min[i] === Infinity) L.praca[i] = -1; }
  }
}
function wolnyCel(B, cele, ile, zajete) { if (cele) for (const c of cele) if ((ile === 'p' || B[c].grupa !== 'patrycjusze') && B[c][zajete] < B[c][ile]) return c; return -1; }
/** Zakład `nr` zwalnia wszystkich. */
export function zwolnij(L, nr) { for (let i = 0; i < L.n; i++) if (L.praca[i] === nr) L.praca[i] = -1; }

/** Zakłady z `b.nadmiar` (za wysoki podatek) zwalniają: najwyżej `PODATKI.etaty.naKrok` osób w mieście na krok. */
export function zwolnijNadmiar(B, L) {
  for (let i = L.n - 1, zostalo = PODATKI.etaty.naKrok; i >= 0 && zostalo > 0; i--) {
    const p = L.praca[i];
    if (p >= 0 && B[p].nadmiar > 0) { B[p].nadmiar--; L.praca[i] = -1; zostalo--; }
  }
}

/** Nowe drogi: dojazd każdego pracującego od nowa; praca, do której nie da się dojechać, przepada. */
export function przeliczDojazdy(L, kot, S) {
  for (let i = 0; i < L.n; i++) {
    if (L.praca[i] < 0) continue;
    const t = czasPrzejazdu(S, kot[L.dom[i]], kot[L.praca[i]]);
    if (t === Infinity) L.praca[i] = -1; else L.min[i] = t;
  }
}

/**
 * Dojazdy po zmianie korków, porcja na krok: osoby od `zostalo` w dół, najwyżej `ile` i `tras` nowych szukań trasy. Drogi są te same, więc nikt
 * nie traci pracy. Zwraca, ile osób zostało.
 */
export function odswiezDojazdy(L, kot, S, zostalo, ile, tras) {
  const od = S.liczone;
  let i = Math.min(zostalo, L.n);
  for (let n = 0; i > 0 && n < ile && S.liczone - od < tras; n++) {
    i--;
    if (L.praca[i] < 0) continue;
    const t = czasPrzejazdu(S, kot[L.dom[i]], kot[L.praca[i]]);
    if (t < Infinity) L.min[i] = t;
  }
  return i;
}

/** Próg zadowolenia, poniżej którego dom pustoszeje i nikt się nie wprowadza. */
export const progDomu = (b) => (b.grupa === 'patrycjusze' ? GOSPODARKA.zadowolenie.patrycjusz.prog : GOSPODARKA.odejscie.prog);
/** Dom, do którego można się wprowadzić: ma prąd, wodę, drogę i nie odstrasza. */
export const domOtwarty = (b) => b.m > 0 && b.prad && b.woda && !b.zamkniety && !b.plac && b.zad >= progDomu(b);
/** Wolne mieszkania grupy w otwartych domach. */
export function wolneMieszkania(B, grupa = 'ludzie') {
  let w = 0;
  for (const b of B) if (b && b.grupa === grupa && domOtwarty(b) && b.m > b.mieszka) w += b.m - b.mieszka;
  return w;
}
/** Najlepszy wolny dom: największe przewidywane zadowolenie (`cel`), potem najbliżej początku listy; −1 — brak. */
function najlepszyDom(B, grupa) {
  let best = -1;
  for (let i = 1; i < B.length; i++) { const b = B[i]; if (b && b.grupa === grupa && domOtwarty(b) && b.mieszka < b.m && (best < 0 || b.cel > B[best].cel + 1e-9)) best = i; }
  return best;
}

/** Przeprowadzki z cytadeli do wolnych domów, najwyżej `ile` osób. Zwraca liczbę osób. */
export function wprowadz(B, L, kot, S, ile) {
  let zostalo = ile, dom = -1, rez = -1;                                        // osobno dom dla ludzi i rezydencja (−2 — nie ma)
  for (let i = 0; i < L.n && zostalo > 0; i++) {
    if (L.dom[i] !== 0 || L.flagi[i] & WYJEZDZA) continue;
    const patr = !!(L.flagi[i] & PATRYCJUSZ);
    let cel = patr ? rez : dom;
    if (cel === -2) continue;
    if (cel < 0 || B[cel].mieszka >= B[cel].m) { cel = najlepszyDom(B, patr ? 'patrycjusze' : 'ludzie'); if (cel < 0) cel = -2; if (patr) rez = cel; else dom = cel; }
    if (cel < 0) { if (dom === -2 && rez === -2) break; continue; }
    const b = B[cel], c = B[0], p = L.flagi[i] & PRACUJE ? 1 : 0;
    L.dom[i] = cel; b.mieszka++; c.mieszka--; b.pracownicy += p; c.pracownicy -= p;
    if (L.praca[i] >= 0) {
      c.zatrudnieni--; c.sumaMin -= L.min[i];
      L.min[i] = czasPrzejazdu(S, kot[cel], kot[L.praca[i]]);
      if (L.min[i] === Infinity) { B[L.praca[i]].pracuje--; L.praca[i] = -1; } else { b.zatrudnieni++; b.sumaMin += L.min[i]; }
    }
    zostalo--;
  }
  return ile - zostalo;
}

/** Posady obsadzane najpierw, choćby daleko: technik w bazie robotów, służba w rezydencji (lepiej płatne) i część załogi
 * budowli z `pilne` (bank), bez której ona nie działa. */
const pilna = (b) => {
  if (b.grupa === 'patrycjusze') return true;
  const d = b.typ === 'usluga' ? GOSPODARKA.budowle[b.kl] : null;
  return !!d && (d.roboty > 0 || (d.pilne > 0 && b.pracuje < d.pilne * b.p));
};
const PILNE = 120;
const wolne = [];
let pierwszy = new Int32Array(0), nastepny = new Int32Array(0);
/**
 * Praca: domy z bezrobotnymi po kolei (`G.wskaznik`); dom wysyła ludzi do najbliższego (czasem dojazdu) zakładu z wolnym etatem, a gdy
 * się zapełni — do następnego. `porownan` — limit porównań dom–zakład na krok (co najmniej jedno szukanie zawsze).
 */
export function zatrudnij(G, S, porownan) {
  const { B, kot, L } = G;
  wolne.length = 0;
  for (let j = 0; j < B.length; j++) if (B[j] && kot[j] && B[j].pracuje < B[j].etaty) wolne.push(j);
  if (!wolne.length) return;
  // bezrobotni jako listy domów (jedno przejście po ludziach zamiast jednego na dom)
  if (pierwszy.length < B.length) pierwszy = new Int32Array(B.length * 2);
  if (nastepny.length < L.n) nastepny = new Int32Array(L.dom.length);
  pierwszy.fill(-1, 0, B.length);
  let sa = false;
  for (let i = L.n - 1; i >= 0; i--) if (L.praca[i] < 0 && (L.flagi[i] & (PRACUJE | WYJEZDZA)) === PRACUJE) { nastepny[i] = pierwszy[L.dom[i]]; pierwszy[L.dom[i]] = i; sa = true; }
  if (!sa) return;
  for (let krok = 0, zostalo = porownan; krok < B.length && zostalo > 0; krok++) {
    const nr = G.wskaznik = (G.wskaznik + 1) % B.length, d = B[nr];
    if (!d || !kot[nr]) continue;
    let cel = -1, t = 0, zaPilna = false;
    for (let i = pierwszy[nr]; i >= 0; i = nastepny[i]) {
      if (cel < 0 || B[cel].pracuje >= B[cel].etaty || (zaPilna && !pilna(B[cel]))) {      // pilna część załogi już jest — reszta jak wszyscy
        if (zostalo <= 0) break;
        cel = -1; t = Infinity; zostalo -= wolne.length;
        let waga = Infinity;
        for (const j of wolne) {
          if (B[j].pracuje >= B[j].etaty) continue;
          const c = czasPrzejazdu(S, kot[nr], kot[j]), w = c - (pilna(B[j]) ? PILNE : 0);
          if (w < waga) { waga = w; t = c; cel = j; }
        }
        if (cel < 0) break;                                                     // z tego domu nie ma dokąd dojechać
        zaPilna = pilna(B[cel]);
      }
      L.praca[i] = cel; L.min[i] = t;
      B[cel].pracuje++; d.zatrudnieni++; d.sumaMin += t;
    }
  }
}

/** `ile` osób z domu `nr` rezygnuje i czeka w cytadeli na statek. */
export function odejdz(B, L, nr, ile) {
  let n = 0;
  for (let i = L.n - 1; i >= 0 && n < ile; i--) {
    if (L.dom[i] !== nr || L.flagi[i] & WYJEZDZA) continue;
    const b = B[nr];
    b.mieszka--;
    if (L.flagi[i] & PRACUJE) b.pracownicy--;
    if (L.praca[i] >= 0) { B[L.praca[i]].pracuje--; b.zatrudnieni--; b.sumaMin -= L.min[i]; L.praca[i] = -1; }
    L.dom[i] = 0; L.flagi[i] |= WYJEZDZA; n++;
  }
  return n;
}
/** Ludzie bez domu ponad nocleg cytadeli i `lozka` w hotelach, którzy czekają dłużej niż `bezDomu` s, też rezygnują. */
export function bezdomniOdchodza(B, L, czas, lozka = 0) {
  let ile = B[0].mieszka - GOSPODARKA.cytadela.nocleg - lozka, n = 0;
  for (let i = 0; i < L.n && n < ile; i++) {
    if (L.dom[i] !== 0 || L.flagi[i] & WYJEZDZA || czas - L.od[i] < GOSPODARKA.bezDomu) continue;
    if (L.praca[i] >= 0) { B[L.praca[i]].pracuje--; B[0].zatrudnieni--; B[0].sumaMin -= L.min[i]; L.praca[i] = -1; }
    if (L.flagi[i] & PRACUJE) B[0].pracownicy--;
    B[0].mieszka--; L.flagi[i] |= WYJEZDZA; n++;
  }
  return n;
}
/** Statek zabiera czekających (najwyżej `miejsc`). Zwraca liczbę osób. */
export function odlecieli(L, miejsc) {
  let n = 0;
  for (let i = L.n - 1; i >= 0 && n < miejsc; i--) if (L.flagi[i] & WYJEZDZA) { usunCzlowieka(L, i); n++; }
  return n;
}

/** Zapis: zwykłe tablice (dojazd liczy się z dróg po wczytaniu). */
export function zapiszLudzi(L) {
  const t = (a) => Array.from(a.subarray(0, L.n));
  return { nr: L.nr, dom: t(L.dom), praca: t(L.praca), flagi: t(L.flagi), od: t(L.od).map((v) => Math.round(v)) };
}
export function wczytajLudzi(d) {
  const n = d.dom.length, L = utworzLudzi(Math.max(1024, n));
  L.n = n; L.nr = d.nr;
  for (const k of ['dom', 'praca', 'flagi', 'od']) L[k].set(d[k]);
  L.latali = d.flagi.some((f) => f & LATA);
  return L;
}
