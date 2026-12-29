// City builder — ENERGIA PRZEZ DOBĘ: farma słoneczna daje prąd według wysokości Słońca, zużycie zmienia się z porą dnia, magazyn
// energii zbiera nadwyżkę i oddaje ją w nocy, a prognoza mówi, ile prądu zabraknie, ZANIM zgaśnie światło.
// Czysty JS, bez three, DOM i Math.random.
//
// GODZINĘ (0–24) podaje zegar miasta (`krokGospodarki(…, godzina)`). Bez niej (`null`) obowiązuje średnia z doby: farma daje swoją moc
// średnią, zużycie jest szczytowe.
// SZCZYT ZUŻYCIA TO LICZBY Z `GOSPODARKA.zuzycie`: krzywe nie przekraczają 1, więc miasto na samej elektrowni nigdy nie potrzebuje więcej
// prądu niż bez doby.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { AGENCI } from './agenciLiczby.js';
import { kierunekSlonca } from './dobaMiasta.js';
import { policzPrzeplywy } from './gospodarkaPrzeplywy.js';

const z = Object.freeze;
export const ENERGIA = z({
  /** Moc farmy = (wysokość Słońca) do tej potęgi: panele idą za Słońcem, więc poranek i wieczór dają więcej niż sam sinus. */
  ksztalt: 0.7,
  /** Zużycie w ciągu doby [godzina, część szczytu], między punktami prosto; koniec doby = jej początek. Budowle osobne biorą stale tyle samo. */
  pora: z({
    mieszkaniowa: [[0, 0.8], [2, 0.65], [5, 0.65], [7.5, 0.85], [10, 0.75], [16, 0.8], [18.5, 1], [22, 1], [24, 0.8]],
    biurowa: [[0, 0.4], [6, 0.4], [8.5, 1], [17, 1], [21, 0.5], [24, 0.4]],
    handlowa: [[0, 0.5], [7, 0.5], [9.5, 1], [21, 1], [23, 0.5], [24, 0.5]],
    przemyslowa: [[0, 0.85], [5, 0.85], [7, 1], [20, 1], [23, 0.85], [24, 0.85]]
  }),
  /** Prognoza: krok [h]; braku mniejszego niż tyle kW nie zgłasza. */
  krok: 0.25, prog: 1
});
/** Klasy zużycia (pola `zuzycie` części sieci). */
export const KLASY = z(['mieszkaniowa', 'biurowa', 'handlowa', 'przemyslowa', 'usluga']);
/** Godziny doby na sekundę czasu gry. */
export const GODZIN_NA_S = 24 / AGENCI.doba;

const surowe = (h) => { const w = kierunekSlonca(h)[2]; return w > 0 ? w ** ENERGIA.ksztalt : 0; };
let suma = 0;
for (let i = 0; i < 2400; i++) suma += surowe((i + 0.5) / 100);
const SREDNIA = suma / 2400;
/** Moc farmy o godzinie `h` jako wielokrotność jej średniej z doby: noc 0, południe `SZCZYT_SLONCA`. */
export const slonceFarmy = (h) => surowe(h) / SREDNIA;
export const SZCZYT_SLONCA = surowe(13.75) / SREDNIA;                          // Słońce najwyżej w połowie między wschodem a zachodem (`HORYZONT`)

function krzywa(P, h) {
  let i = 1;
  while (i < P.length - 1 && P[i][0] < h) i++;
  const [a, va] = P[i - 1], [b, vb] = P[i];
  return va + (vb - va) * Math.max(0, Math.min(1, (h - a) / (b - a)));
}
/** Mnożniki chwili: `slonce` farmy i zużycie każdej klasy. `h` null — średnia z doby. */
export function poraDoby(h, out = {}) {
  const jest = Number.isFinite(h);
  out.slonce = jest ? slonceFarmy(h) : 1;
  for (const k of KLASY) out[k] = jest && ENERGIA.pora[k] ? krzywa(ENERGIA.pora[k], h) : 1;
  return out;
}
export const SREDNIO = z(poraDoby(null));

// ------------------------------------------------------------------------------------------------ magazyn

/** Dane magazynu energii budynku: { pojemnosc [kWh], moc [kW] } albo null. */
export const magazynEnergii = (b) => (b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].magazyn) || null;
/** Ile kW magazyn odda przez najbliższe `godzin` h. */
export const oddaNajwyzej = (b, m, godzin) => (godzin > 0 ? Math.min(m.moc, b.energia / godzin) : 0);

/** Stan jednej połączonej części sieci: źródła stałe i farmy (średnia), magazyny, szczytowe zużycie klas, bieżący rozdział. */
export const nowaCzesc = () => ({
  stale: 0, slonce: 0, moc: 0, mag: 0, zostalo: 0, brak: false, magMoc: 0, pojemnosc: 0, energia: 0, miejsce: 0,
  // przepływy z sąsiednich części (`gospodarkaPrzeplywy.js`): potrzeba, ile przyszło, czego nie dowieziono, grupa połączonych części
  popyt: 0, netto: 0, brakuje: 0, grupa: -1, zostaloWGrupie: 0,
  zuzycie: { mieszkaniowa: 0, biurowa: 0, handlowa: 0, przemyslowa: 0, usluga: 0 }
});

/**
 * Po rozdziale prądu: magazyny części oddają to, czego zabrakło źródłom, albo zbierają nadwyżkę (`B[i]`, i z `lista`; `C` — części sieci).
 * Gdy ktoś jest bez prądu, magazyn się nie ładuje: inaczej budynek na końcu sieci zapalałby się i gasł co kilka sekund.
 */
export function rozliczMagazyny(B, kot, lista, C, godzin) {
  let oddane = 0;
  for (const i of lista) {
    const m = magazynEnergii(B[i]), Q = C.get(kot[i].c);
    if (!Q.brak) Q.miejsce += Math.min(m.moc, (m.pojemnosc - B[i].energia) / godzin);
  }
  for (const i of lista) {
    const b = B[i], m = magazynEnergii(b), Q = C.get(kot[i].c), saldo = Q.zostalo - Q.mag;      // nadwyżka samych źródeł
    let p = 0;
    if (saldo < 0) p = Math.max(-1, saldo / Q.mag) * oddaNajwyzej(b, m, godzin);
    else if (!Q.brak && Q.miejsce > 0) p = Math.min(1, saldo / Q.miejsce) * Math.min(m.moc, (m.pojemnosc - b.energia) / godzin);
    b.przeplyw = p;
    if (p < 0) oddane -= p;
  }
  for (const i of lista) B[i].energia = Math.max(0, Math.min(magazynEnergii(B[i]).pojemnosc, B[i].energia + B[i].przeplyw * godzin));
  return oddane;
}

// ------------------------------------------------------------------------------------------------ prognoza

const N = Math.round(24 / ENERGIA.krok), TABELA = Array.from({ length: N }, (_, i) => z(poraDoby((i + 0.5) * ENERGIA.krok)));
/**
 * Doba naprzód jednej części sieci od godziny `h`, przy dzisiejszym zużyciu: { brak [kW] — najwięcej, ile zabraknie naraz, godzina — kiedy,
 * od, do — początek i koniec przerwy }. `pomin` — ile godzin przeliczyć przed oceną (24 — „jak będzie na co dzień”, gdy budowla dopiero staje).
 */
export function prognozaCzesci(Q, h, pomin = 0) {
  const out = { brak: 0, godzina: 0, od: 0, do: 0 }, i0 = Math.floor(h / ENERGIA.krok), p = Math.round(pomin / ENERGIA.krok);
  let E = Q.energia;
  for (let n = 0; n < p + N; n++) {
    const T = TABELA[(i0 + n) % N];
    let s = Q.stale + Q.slonce * T.slonce;
    for (const k of KLASY) s -= Q.zuzycie[k] * T[k];
    if (s >= 0) { E = Math.min(Q.pojemnosc, E + Math.min(s, Q.magMoc) * ENERGIA.krok); continue; }
    const z0 = Math.min(-s, Q.magMoc, E / ENERGIA.krok), brak = -s - z0;
    E -= z0 * ENERGIA.krok;
    if (n < p || brak < ENERGIA.prog) continue;
    const g = ((i0 + n) % N) * ENERGIA.krok;
    if (!out.brak) out.od = g;
    out.do = (g + ENERGIA.krok) % 24;
    if (brak > out.brak) { out.brak = brak; out.godzina = g; }
  }
  return out;
}
/** To samo dla części połączonych liniami: `C` — Map(węzeł → część), `krawedzie` — `krawedzieMedium`. Brak to suma po częściach. */
export function prognozaGrupy(C, krawedzie, h, pomin = 0) {
  const out = { brak: 0, godzina: 0, od: 0, do: 0 }, i0 = Math.floor(h / ENERGIA.krok), p = Math.round(pomin / ENERGIA.krok), kr = ENERGIA.krok;
  const K = krawedzie.map((k) => ({ ...k })), W = new Map([...C].map(([c, Q]) => [c, { Q, E: Q.energia, moc: 0, mag: 0, popyt: 0, miejsce: 0 }]));
  for (let n = 0; n < p + N; n++) {
    const T = TABELA[(i0 + n) % N];
    for (const w of W.values()) {
      w.moc = w.Q.stale + w.Q.slonce * T.slonce; w.popyt = 0;
      for (const k of KLASY) w.popyt += w.Q.zuzycie[k] * T[k];
      w.mag = Math.min(w.Q.magMoc, w.E / kr); w.miejsce = Math.min(w.Q.magMoc, (w.Q.pojemnosc - w.E) / kr);
    }
    policzPrzeplywy(W, K);
    let brak = 0;
    for (const w of W.values()) { const s = w.moc + w.netto - w.popyt; w.E = Math.max(0, Math.min(w.Q.pojemnosc, w.E + Math.max(-w.mag, Math.min(w.miejsce, s)) * kr)); brak += w.brakuje; }
    if (n < p || brak < ENERGIA.prog) continue;
    const g = ((i0 + n) % N) * kr;
    if (!out.brak) out.od = g;
    out.do = (g + kr) % 24;
    if (brak > out.brak) { out.brak = brak; out.godzina = g; }
  }
  return out;
}
/** Najgorsza część sieci (albo grupa połączona liniami `krawedzie`) w ciągu najbliższej doby; null — zegar nie chodzi albo prądu wystarczy. `C` — części z ostatniego rozdziału. */
export function prognozaPradu(C, h, krawedzie = []) {
  if (!Number.isFinite(h)) return null;
  let naj = null;
  if (krawedzie.length) {
    const grupy = new Map();
    for (const [c, Q] of C) { if (!grupy.has(Q.grupa)) grupy.set(Q.grupa, new Map()); grupy.get(Q.grupa).set(c, Q); }
    for (const g of grupy.values()) { const p = prognozaGrupy(g, krawedzie, h); if (p.brak && (!naj || p.brak > naj.brak)) naj = p; }
    return naj;
  }
  for (const Q of C.values()) { const p = prognozaCzesci(Q, h); if (p.brak && (!naj || p.brak > naj.brak)) naj = p; }
  return naj;
}
/** Ta sama część sieci z dostawioną budowlą o danych `d` (`GOSPODARKA.budowle`); `czynnik` — wiatr w tym miejscu. */
export function czescZBudowla(Q, d, czynnik = 1) {
  const P = { ...(Q || nowaCzesc()) }, daje = d.daje.prad * czynnik;
  P.zuzycie = { ...P.zuzycie, usluga: P.zuzycie.usluga + d.bierze.prad };
  if (d.slonce) P.slonce += daje; else P.stale += daje;
  if (d.magazyn) { P.pojemnosc += d.magazyn.pojemnosc; P.magMoc += d.magazyn.moc; }
  return P;
}
export const kiedy = (h) => (h >= 5 && h < 9 ? 'rano' : h >= 9 && h < 17 ? 'w dzień' : h >= 17 && h < 21 ? 'wieczorem' : 'w nocy');
