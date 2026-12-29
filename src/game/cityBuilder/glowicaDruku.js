// DRUK POD GŁOWICĄ (użytkownik 2026-12-28: „budynek powinien sie zwnoscic tylko tam gdzie jest robocik”, a potem: „jak glowica w
// drukarce buduje cos to robi ruchy tylko tam dgzie faktycznie musi cos wydrukowac a nie po calej szerokosci drukarki”).
// Czysty moduł, bez three i DOM.
//
// JEDNO ŹRÓDŁO PRAWDY: `planDruku` układa tabelę warstw i przejazdów. `chwilaDruku(D, a, l, z)` mówi z niej, przy jakim postępie głowica
// minęła punkt budynku, a `miejsceGlowicy(D, p, slot)` — gdzie drukarka jest przy postępie `p`. Materiał liczy to samo na karcie z tej
// samej tabeli (`zapiszTabele`, `dema/budowa-miasta/drukGlowica.tsl.js`). Dlatego czoło, kurtyna, żar i cień nie mogą się rozjechać,
// także na łuku, przy pauzie, 3× i przewijaniu: nic nie ma własnego zegara.
//
// WARSTWA ma części (`obrysyDruku.js`): prostokąty, w których na tej wysokości coś stoi. Każda część to jeden PRZEJAZD od krawędzi do
// krawędzi (stała prędkość, krótki rozpęd i hamowanie), a między częściami głowica przelatuje z wyłączoną dyszą. Część szersza niż belka idzie pasami.
// Czas warstwy zależy od drogi i szerokości materiału; łączny czas budowy narzuca logika (`T`), tabela tylko go dzieli. Czoło jest pochyłe:
// góra warstwy powstaje `czolo` m za jej dołem. Rozbiórka to ten sam ruch wstecz.
//
// DWIE DRUKARKI: tabela ma drugi podział tych samych warstw na dwa tory. Druga włącza się od początku warstwy `od2`, do tego czasu czeka wyżej.
// Pojedynczą długą część dzielą na pół, części osobne rozdzielają między siebie. Gdy warstwa to jeden mały komin, robi go jedna.
//
// UKŁAD PUNKTU: `a` — wzdłuż jazdy od środka rzutu [m], `l` — w poprzek (lewo jazdy +), `z` — nad podstawą budynku. Dom na łuku liczy się
// przed gięciem: droga po łuku jest wtedy zwykłym `a`.
import { MASKA, odstep, poleCzesci, polaczCzesci, stoi } from './obrysyDruku.js';

export const GLOWICA = Object.freeze({
  pietro: 3.1,            // wysokość piętra [m], zwykła grubość warstwy
  // ile razy szybciej od `spokojna` wolno jechać z jedną i z dwiema drukarkami; nad tym warstwy łączą się w grubsze
  tempo1: 1.5, tempo2: 2.2,
  najgrubsza: 14,         // warstwa nie rośnie ponad tyle [m], dopóki jest co innego do połączenia
  drobiazg: Object.freeze({ bok: 5.5, odstep: 12, duza: 15 }),   // mniejsze niż `bok` m dołącza do części `duza`, gdy jest bliżej niż `odstep`
  cienka: 0.2,            // część o polu poniżej tego ułamka rzutu (komin) dostaje dwa razy grubsze warstwy
  czolo: 0.55,            // długość pochyłego czoła na metr warstwy
  zapas: 0.8,             // głowica wyjeżdża najwyżej tyle za krawędź [m]
  rozped: 0.15,           // ułamek przejazdu na rozpęd i tyle samo na hamowanie
  przelot: 2.2,           // o ile szybszy jest przelot z wyłączoną dyszą
  najkrotszy: 0.8,        // przejazd nad małą częścią trwa tyle [s], także z dwiema drukarkami: szybciej dron tylko drga
  naMale: 0.45,           // ale wszystkie takie przejazdy razem nie więcej niż ten ułamek budowy; gdy brakuje, warstwy kominów się łączą
  spokoj: 0.75,           // tyle z `najkrotszy` musi zostać, zanim układ jest dobry
  najkrotszyPrzelot: 0.3, // przelot co najmniej tyle najkrótszego przejazdu
  spokojna: 20,           // prędkość, przy której liczą się czasy w tabeli [m/s]
  podzial: 24,            // część dłuższa niż tyle [m] dzieli się na dwie drukarki
  gora: 11,               // o tyle wyżej przelatuje drugi tor [m]
  odstep: 12,             // dwie drukarki nie pracują bliżej siebie [m]
  zwrot: 0.10,            // ułamek przejazdu przy końcu, w którym głowica podnosi się o warstwę
  czeka: 13,              // druga drukarka czeka tyle nad pierwszą [m]
  warstw: 48, przejazdow: 240    // pojemność tabeli na karcie
});
/** Tryb: głowica z tabelą albo pozioma linia (bez drukarki, dawny wygląd). */
export const TRYB = Object.freeze({ glowica: 0, linia: 1 });

const G0 = GLOWICA;
const klamra = (x, a, b) => (x < a ? a : x > b ? b : x);
const gladko = (x) => { const t = klamra(x, 0, 1); return t * t * (3 - 2 * t); };
/** Droga (0 … 1) po ułamku czasu przejazdu `q` i odwrotnie: rozpęd, równa jazda, hamowanie. */
export function drogaPrzejazdu(q) {
  const e = GLOWICA.rozped, V = 1 / (1 - e);
  return q <= 0 ? 0 : q >= 1 ? 1 : q < e ? V * q * q / (2 * e) : q > 1 - e ? 1 - V * (1 - q) * (1 - q) / (2 * e) : V * (q - e / 2);
}
export function czasNaDrodze(y) {
  const e = GLOWICA.rozped, V = 1 / (1 - e), k = V * e / 2;
  return y <= 0 ? 0 : y >= 1 ? 1 : y < k ? Math.sqrt(2 * e * y / V) : y > 1 - k ? 1 - Math.sqrt(2 * e * (1 - y) / V) : y / V + e / 2;
}

// ------------------------------------------------------------------------------------------------ układanie tabeli

/** Latarnia, słupek albo skrzynia przy hali: robi się po drodze, razem z dużą częścią obok, a nie osobnym lotem. */
function drobiazgi(r) {
  const bok = (q) => Math.max(q[1] - q[0], q[3] - q[2]), D = GLOWICA.drobiazg;
  if (r.length < 2 || !r.some((q) => bok(q) < D.bok) || !r.some((q) => bok(q) >= D.duza)) return r;
  const c = r.map((q) => q.slice());
  for (const q of c.filter((v) => bok(v) < D.bok)) {
    let naj = D.odstep, best = null;
    for (const v of c) if (v !== q && bok(v) >= D.duza) { const d = odstep(q, v); if (d < naj) { naj = d; best = v; } }
    if (best) { best[0] = Math.min(best[0], q[0]); best[1] = Math.max(best[1], q[1]); best[2] = Math.min(best[2], q[2]); best[3] = Math.max(best[3], q[3]); c.splice(c.indexOf(q), 1); }
  }
  return c.length === r.length ? r : polaczCzesci(c);
}
/** Prostokąty części poziomów od `a` do `b` włącznie (pamiętane: łączenie warstw pyta o te same). */
function zakresPoziomow(poziomy) {
  const m = new Map(), zakres = (a, b) => {
    const k = a * 1000 + b;
    let q = m.get(k);
    if (q) return q;
    const s = (a + b) >> 1, r = drobiazgi(a === b ? poziomy[a].c.map((c) => c.r) : polaczCzesci([...zakres(a, s).r, ...zakres(s + 1, b).r]));
    m.set(k, q = { r, pole: poleCzesci(r.map((v) => ({ r: v }))) });
    return q;
  };
  return zakres;
}
/**
 * Poziomy obrysu → granice warstw. Najpierw po piętrze (komin po dwa), potem warstwy łączą się po jednej, aż `koszt` sumy zmieści się
 * w `ile`. Łączy się para, na której najmniej się traci: jednakowe pełne piętra najpierw, osobne pasy dachu i kominy na końcu.
 */
function graniceWarstw(poziomy, zakres, koszt) {
  const d = GLOWICA.pietro, poleRzutu = Math.max(...poziomy.map((q) => poleCzesci(q.c))), W = [];
  const nowa = (z0, z1) => {
    let a = 0, b = poziomy.length - 1;
    while (a < b && poziomy[a].do <= z0 + 1e-6) a++;
    while (b > a && poziomy[b].od >= z1 - 1e-6) b--;
    const q = zakres(a, b);
    return { z0, z1, a, b, pole: q.pole, koszt: koszt(q.r, z1 - z0), cienka: q.pole < GLOWICA.cienka * poleRzutu };
  };
  const strata = (x, y, m) => ((m.pole - x.pole) * (x.z1 - x.z0) + (m.pole - y.pole) * (y.z1 - y.z0)) / poleRzutu * 2 + 0.15 * ((m.z1 - m.z0) / d) ** 2 * (m.cienka ? 0.25 : 1) + (m.z1 - m.z0 > GLOWICA.najgrubsza ? 100 : 0);
  for (const q of poziomy) W.push(nowa(q.od, q.do));
  // za cienkie poziomy do sąsiada
  /** Połączenie warstwy z następną i jego strata, pamiętane przy warstwie. */
  const para = (i) => { const x = W[i], y = W[i + 1]; if (x.zNast !== y) { x.zNast = y; x.para = nowa(x.z0, y.z1); x.strata = strata(x, y, x.para); } return x; };
  const polacz = (i) => { W.splice(i, 2, para(i).para); };
  const najtansza = (f = () => true) => { let naj = Infinity, best = -1; for (let i = 0; i < W.length - 1; i++) { if (!f(W[i], W[i + 1])) continue; const s = para(i).strata; if (s < naj) { naj = s; best = i; } } return best; };
  for (;;) { const i = najtansza((x, y) => Math.min(x.z1 - x.z0, y.z1 - y.z0) < d / 2 - 1e-9); if (i < 0) break; polacz(i); }
  for (let i = W.length - 1; i >= 0; i--) {
    const q = W[i], k = Math.max(1, Math.round((q.z1 - q.z0) / (q.cienka ? 2 * d : d)));
    if (k > 1) W.splice(i, 1, ...Array.from({ length: k }, (_, n) => nowa(q.z0 + (q.z1 - q.z0) * n / k, q.z0 + (q.z1 - q.z0) * (n + 1) / k)));
  }
  const dalej = (ile, najwiecej) => {
    let suma = W.reduce((s, q) => s + q.koszt, 0);
    while (W.length > 1 && (suma > ile || W.length > najwiecej)) { const i = najtansza(), byl = W[i].koszt + W[i + 1].koszt; polacz(i); suma += W[i].koszt - byl; }
    return W.map((q) => ({ z0: q.z0, z1: q.z1, a: q.a, b: q.b, c: zakres(q.a, q.b).r.map((r) => ({ r, m: null })), cienka: q.cienka }));
  };
  dalej.suma = () => W.reduce((s, q) => s + q.koszt, 0);
  return dalej;
}
/** Maska części `r` z masek poziomów, które się na nią złożyły; null — pełna. */
function maskaZrodel(r, zrodla) {
  if (zrodla.length === 1) { const q = zrodla[0].c.find((c) => c.r[0] === r[0] && c.r[1] === r[1] && c.r[2] === r[2] && c.r[3] === r[3]); if (q) return q.m; }
  const m = new Int32Array(MASKA), kx = MASKA / (r[1] - r[0]), ky = MASKA / (r[3] - r[2]);
  for (const zr of zrodla) for (const q of zr.c) {
    if (q.r[0] >= r[1] || q.r[1] <= r[0] || q.r[2] >= r[3] || q.r[3] <= r[2]) continue;
    const dx = (q.r[1] - q.r[0]) / MASKA, dy = (q.r[3] - q.r[2]) / MASKA, ile = q.m ? MASKA : 1, sx = q.m ? dx : q.r[1] - q.r[0], sy = q.m ? dy : q.r[3] - q.r[2];
    for (let j = 0; j < ile; j++) for (let i = 0; i < ile; i++) {
      if (q.m && !(q.m[j] >> i & 1)) continue;
      const u0 = klamra(Math.floor((q.r[0] + i * sx - r[0]) * kx + 1e-6), 0, MASKA - 1), u1 = klamra(Math.ceil((q.r[0] + (i + 1) * sx - r[0]) * kx - 1e-6) - 1, 0, MASKA - 1);
      const v0 = klamra(Math.floor((q.r[2] + j * sy - r[2]) * ky + 1e-6), 0, MASKA - 1), v1 = klamra(Math.ceil((q.r[2] + (j + 1) * sy - r[2]) * ky - 1e-6) - 1, 0, MASKA - 1);
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) m[v] |= 1 << u;
    }
  }
  return m.every((v) => v === 2 ** MASKA - 1) ? null : m;
}

/** Przejazdy warstwy w układzie jazdy: części pocięte na pasy nie szersze niż belka `rozp`. */
function przejazdyWarstwy(w, { os, cx, cy, rozp }) {
  const out = [];
  for (const q of w.c) {
    const [x0, x1, y0, y1] = q.r, a0 = os ? y0 - cy : x0 - cx, a1 = os ? y1 - cy : x1 - cx, l0 = os ? cx - x1 : y0 - cy, l1 = os ? cx - x0 : y1 - cy, k = Math.max(1, Math.ceil((l1 - l0) / rozp - 1e-6));
    for (let i = 0; i < k; i++) out.push(przejazd(q, a0, a1, l0 + (l1 - l0) * i / k, l0 + (l1 - l0) * (i + 1) / k, w.z1 - w.z0));
  }
  return out;
}
function przejazd(q, a0, a1, l0, l1, grub) {
  const dl = a1 - a0, czolo = Math.min(GLOWICA.czolo * grub, 0.35 * dl);
  // droga: od krawędzi do krawędzi i jeszcze `czolo` dalej, bo góra warstwy powstaje za dołem
  return { q, a0, a1, l0, l1, a: (a0 + a1) / 2, l: (l0 + l1) / 2, pol: (l1 - l0) / 2, grub, czolo, half: (dl + czolo) / 2 + Math.min(GLOWICA.zapas, 0.15 * dl), kier: 1, h0: 0, t0: 0, t1: 1 };
}
/** Miejsce głowicy po ułamku drogi `y` (0 … 1) przejazdu. */
const naPrzejezdzie = (j, y) => j.a + j.kier * (j.czolo / 2 + (2 * y - 1) * j.half);
const start = (j) => ({ a: naPrzejezdzie(j, 0), l: j.l, pol: j.pol });
const koniec = (j) => ({ a: naPrzejezdzie(j, 1), l: j.l, pol: j.pol });
const daleko = (p, q) => Math.hypot(p.a - q.a, p.l - q.l);
/** Kolejność i kierunki: zawsze najbliższy koniec najbliższej części. */
function ustawKolejnosc(lista, p) {
  const reszta = lista.map((j) => ({ ...j })), out = [];
  while (reszta.length) {
    let naj = Infinity, best = 0, kier = 1;
    reszta.forEach((j, i) => { for (const k of [1, -1]) { j.kier = k; const d = p ? daleko(p, start(j)) : j.a0 + Math.abs(j.l) * 1e-3 + (k < 0 ? 1e6 : 0); if (d < naj - 1e-6) { naj = d; best = i; kier = k; } } });
    const j = reszta.splice(best, 1)[0];
    j.kier = kier; out.push(j); p = koniec(j);
  }
  return out;
}
/** `mn` — najkrótszy przejazd w sekundach przy spokojnej prędkości. */
const czasPrzejazdu = (j, szer, mn = 0) => Math.max(mn, (2 * j.half / G0.spokojna) * (0.55 + 0.45 * Math.min(1, 2 * j.pol / szer)));
const czasPrzelotu = (p, q, mn, pion = 0) => Math.max(G0.najkrotszyPrzelot * mn, daleko(p, q) > 1 ? (daleko(p, q) + pion) / (G0.spokojna * G0.przelot) : 0, Math.abs(p.pol - q.pol) / 60);
/** Czasy listy (sekundy przy spokojnej prędkości) od miejsc `skad` (kilka możliwych — liczy się najdalsze); `pion` — ile przelot wznosi się po drodze, `pierwszy` — najkrótszy pierwszy przelot; zwraca sumę. */
function czasyListy(lista, skad, szer, mn, pion = 0, pierwszy = 0) {
  let t = 0;
  lista.forEach((j, i) => {
    j.h0 = t;
    const s = start(j);
    t += i ? czasPrzelotu(koniec(lista[i - 1]), s, mn, pion) : skad.length ? Math.max(pierwszy, ...skad.map((p) => czasPrzelotu(p, s, mn, pion))) : 0;
    j.t0 = t; t += czasPrzejazdu(j, szer, mn); j.t1 = t;
  });
  return t;
}
const przeskaluj = (lista, T) => { for (const j of lista) { j.h0 /= T; j.t0 /= T; j.t1 /= T; } if (lista.length) lista[lista.length - 1].t1 = 1; };

/** Podział przejazdów warstwy na dwa tory; `p` — gdzie tory skończyły (null — na początku). */
function dwaTory(lista, p, szer) {
  if (lista.length === 1) {
    const j = lista[0];
    if (j.a1 - j.a0 < G0.podzial) { const J = ustawKolejnosc([j], p && p[0]); return p && daleko(p[1], start(J[0])) < daleko(p[0], start(J[0])) ? [[], ustawKolejnosc([j], p[1])] : [J, []]; }
    const A = przejazd(j.q, j.a0, j.a, j.l0, j.l1, j.grub), B = przejazd(j.q, j.a, j.a1, j.l0, j.l1, j.grub);
    let best = null, naj = Infinity;
    for (const kier of [1, -1]) for (const zam of [0, 1]) {
      const X = [{ ...(zam ? B : A), kier }], Y = [{ ...(zam ? A : B), kier }], d = p ? daleko(p[0], start(X[0])) + daleko(p[1], start(Y[0])) : (kier < 0 ? 2 : 0) + zam;
      if (d < naj - 1e-6) { naj = d; best = [X, Y]; }
    }
    return best;
  }
  // osobne części: cięcie wzdłuż tego kierunku, w którym bardziej są rozrzucone, tak żeby oba tory miały podobnie dużo pracy
  const rozrzut = (k) => Math.max(...lista.map((j) => j[k])) - Math.min(...lista.map((j) => j[k])), k = rozrzut('a') >= rozrzut('l') ? 'a' : 'l', s = [...lista].sort((x, y) => x[k] - y[k]);
  let ile = 1, naj = Infinity;
  for (let i = 1; i < s.length; i++) { const t = (l) => l.reduce((u, j) => u + czasPrzejazdu(j, szer), 0), m = Math.max(t(s.slice(0, i)), t(s.slice(i))); if (m < naj - 1e-9) { naj = m; ile = i; } }
  const X = s.slice(0, ile), Y = s.slice(ile);
  // blisko siebie robi je jedna, druga czeka w górze
  const osobno = (x, y) => { const da = Math.max(x.a0 - y.a1, y.a0 - x.a1), dl = Math.abs(x.l - y.l); return da >= G0.odstep || (dl >= G0.odstep && dl >= x.pol + y.pol - 0.1); };
  if (!X.every((x) => Y.every((y) => osobno(x, y)))) {
    const A = ustawKolejnosc(lista, p && p[0]);
    if (!p) return [A, []];
    const B = ustawKolejnosc(lista, p[1]);
    return daleko(p[1], start(B[0])) < daleko(p[0], start(A[0])) ? [[], B] : [A, []];
  }
  if (!p) return [ustawKolejnosc(X, null), ustawKolejnosc(Y, null)];
  const P1 = [ustawKolejnosc(X, p[0]), ustawKolejnosc(Y, p[1])], P2 = [ustawKolejnosc(Y, p[0]), ustawKolejnosc(X, p[1])], d = (Q) => daleko(p[0], start(Q[0][0])) + daleko(p[1], start(Q[1][0]));
  return d(P1) <= d(P2) ? P1 : P2;
}

/**
 * Tabela druku. `obrys` — z `czytajObrys` (null — pełny prostokąt `L` × `W`), `H` — wysokość [m], `T` — czas całości jedną drukarką [s],
 * `Tmin` — najkrótszy czas całości (gdy pomagają wszystkie drukarki), `os` — jazda wzdłuż y modelu, `cx`, `cy` — środek rzutu w układzie modelu, `plan` — ile drukarek najwyżej, `rozp` — szerokość belki.
 * Zwraca { n, z (granice warstw), p (granice postępu), jedna (przejazdy warstw), tory (to samo dla dwóch), pietra, pietroOd, … }.
 */
export function planDruku({ obrys = null, L, W, H, T, Tmin = T, os = 0, cx = 0, cy = 0, plan = 1, rozp = 79 }) {
  // wysokość z siatki: podana bywa większa (para nad kominem) i głowica drukowałaby powietrze
  H = Math.max(1, obrys && obrys.p.length ? obrys.h : H);
  const pelny = os ? [cx - W / 2, cx + W / 2, cy - L / 2, cy + L / 2] : [cx - L / 2, cx + L / 2, cy - W / 2, cy + W / 2];
  const poziomy = obrys && obrys.p.length ? obrys.p.map((q) => ({ ...q })) : [{ od: 0, do: H, c: [{ r: pelny, m: null }] }];
  poziomy.forEach((q, i) => { q.od = i ? poziomy[i - 1].do : 0; if (i === poziomy.length - 1) q.do = H; });
  const uklad = { os, cx, cy, rozp }, dwie = plan >= 2, limit = dwie ? G0.tempo2 : G0.tempo1, male = G0.najkrotszy * limit;
  // ile czasu (części budowy przy spokojnej prędkości) zajmie warstwa: tyle, ile trzeba do łączenia warstw, dokładnie liczy się niżej
  const koszt = (r, grub) => {
    let suma = 0, dlugi = 0;
    for (const j of przejazdyWarstwy({ z0: 0, z1: grub, c: r.map((v) => ({ r: v, m: null })) }, uklad)) { suma += czasPrzejazdu(j, W, male) + G0.najkrotszyPrzelot * male; dlugi = Math.max(dlugi, j.a1 - j.a0); }
    return dwie ? Math.max(suma / T, suma * (r.length > 1 || dlugi >= G0.podzial ? 0.6 : 1) / Tmin) : suma / T;
  };
  const warstwy = graniceWarstw(poziomy, zakresPoziomow(poziomy), koszt);
  let P = null;
  for (let proba = 0, ile = limit, warstw = G0.warstw; proba < 40; proba++) {
    const w = warstwy(ile, warstw), jedna = [], kon = [];
    let p = null, razem = 0, przejazdow = 0, mn = 0, czasy = null, udzialy = null;
    for (const q of w) {
      const l = ustawKolejnosc(przejazdyWarstwy(q, uklad), p);
      jedna.push(l); przejazdow += l.length; p = koniec(l[l.length - 1]); kon.push(p);
    }
    const tory = dwie ? ulozTory(w, kon, jedna, uklad, W) : null, udzial2 = [];
    // najkrótszy przejazd w prawdziwych sekundach: im więcej czasu dostają małe części, tym szybciej idą pełne piętra
    for (let k = 0; k < 8; k++) {
      czasy = jedna.map((l, i) => czasyListy(l, i ? [kon[i - 1]] : [], W, mn));
      // udział warstwy w budowie: wolniejszy z dwóch układów, inaczej dwie drukarki nie zdążyłyby z przelotami
      if (tory) for (let i = 0; i < w.length; i++) for (const s of [0, 1]) udzial2[i] = Math.max(s ? udzial2[i] : 0, czasyListy(tory.tory[s][i], i ? [tory.konT[s][i - 1], kon[i - 1]] : [], W, mn, G0.gora, i && !tory.tory[s][i - 1].length ? 1.2 * mn : 0));
      udzialy = czasy.map((t, i) => Math.max(t / T, tory ? udzial2[i] / Tmin : 0));
      razem = udzialy.reduce((a, b) => a + b, 0);
      const male = jedna.flat().filter((j) => czasPrzejazdu(j, W) < mn || !k).length || 1;
      mn = Math.min(G0.najkrotszy, G0.naMale * Tmin / (male * (1 + G0.najkrotszyPrzelot))) * razem;
    }
    P = { w, jedna, czasy, kon, razem, udzialy, tory };
    if ((razem <= limit * 1.03 && (mn / razem >= G0.najkrotszy * G0.spokoj || w.length <= 5) && przejazdow * 3 <= G0.przejazdow) || w.length === 1) break;
    ile = Math.min(ile, warstwy.suma()) * Math.min(0.97, Math.max(0.85, limit / razem)); if (przejazdow * 3 > G0.przejazdow) warstw = Math.min(warstw, w.length - 1);
  }
  // maski dopiero dla gotowego układu; warstwy z tych samych poziomów mają wspólne
  const maski = new Map();
  for (const w of P.w) { const k = w.a + ',' + w.b; let m = maski.get(k); if (!m) maski.set(k, m = w.c.map((q) => maskaZrodel(q.r, poziomy.slice(w.a, w.b + 1)))); w.c.forEach((q, i) => { q.m = m[i]; }); }
  const n = P.w.length, z = new Float64Array(n + 1), pr = new Float64Array(n + 1), pietra = [0], pietroOd = new Int32Array(n + 1);
  let t = 0;
  P.w.forEach((q, i) => {
    z[i + 1] = q.z1; t += P.udzialy[i]; pr[i + 1] = t / P.razem;
    const k = Math.max(1, Math.round((q.z1 - q.z0) / G0.pietro));
    for (let f = 1; f <= k; f++) pietra.push(q.z0 + (q.z1 - q.z0) * f / k);
    pietroOd[i + 1] = pietroOd[i] + k;
    przeskaluj(P.jedna[i], P.czasy[i]);
  });
  z[n] = H; pr[n] = 1;
  // podnoszenie głowicy przy granicy warstw: od końcówki ostatniego przejazdu do początku pierwszego w nowej warstwie
  const wz0 = new Float64Array(n + 1), wz1 = new Float64Array(n + 1);
  for (let i = 1; i < n; i++) {
    const a = P.jedna[i - 1][P.jedna[i - 1].length - 1], b = P.jedna[i][0];
    wz0[i] = pr[i] - (pr[i] - pr[i - 1]) * G0.zwrot * (a.t1 - a.t0); wz1[i] = pr[i] + (pr[i + 1] - pr[i]) * (b.t0 + G0.zwrot * (b.t1 - b.t0));
  }
  const R = { H, n, os, cx, cy, pieter: Math.max(1, ...P.w.filter((q) => !q.cienka).map((q) => Math.round((q.z1 - q.z0) / G0.pietro))), z, p: pr, wz0, wz1, jedna: P.jedna, kon: P.kon, tory: null, konT: null, poczT: null, zam: null, pietra: Float64Array.from(pietra), pietroOd };
  if (P.tory) {
    for (let i = 0; i < n; i++) {
      const [A, B] = [P.tory.tory[0][i], P.tory.tory[1][i]];
      for (const l of [A, B]) if (l.length) przeskaluj(l, l[l.length - 1].t1);
      // dwie połowy jednej części ruszają razem: inaczej pierwsza dogania drugą przy środku
      if (A.length === 1 && B.length === 1 && A[0].q === B[0].q && A[0].l === B[0].l) A[0].t0 = B[0].t0 = Math.max(A[0].t0, B[0].t0);
    }
    Object.assign(R, P.tory);
  }
  return R;
}
/** Drugi podział tych samych warstw: na dwie drukarki. Czasy przelicza `planDruku`. */
function ulozTory(w, kon, jedna, uklad, szer) {
  const tory = [[], []], konT = [[], []], poczT = [[], []], n = w.length;
  let p = null;
  for (let i = 0; i < n; i++) {
    const Q = dwaTory(przejazdyWarstwy(w[i], uklad), p, szer);
    const nowe = [0, 1].map((s) => { const l = Q[s]; return l.length ? koniec(l[l.length - 1]) : p ? p[s] : { ...koniec(Q[1 - s][Q[1 - s].length - 1]) }; });
    for (const s of [0, 1]) { const l = Q[s]; tory[s].push(l); poczT[s].push(l.length ? start(l[0]) : nowe[s]); konT[s].push(nowe[s]); }
    p = nowe;
  }
  // który tor bierze pierwsza drukarka, gdy druga dołącza od warstwy i
  const zam = new Uint8Array(n + 1);
  for (let i = 0; i < n; i++) {
    const s = i ? kon[i - 1] : start(jedna[0][0]);
    zam[i] = !tory[0][i].length ? 1 : !tory[1][i].length ? 0 : daleko(s, poczT[1][i]) < daleko(s, poczT[0][i]) - 1e-6 ? 1 : 0;
  }
  return { tory, konT, poczT, zam };
}

/** Opis druku z tabelą `P`: `t0`, `tempo` (postęp na sekundę, ujemne — rozbiórka) i `od2` (warstwa, od której pracują dwie) ustawia logika. */
export function opisGlowicy(P, D = {}) {
  D.tryb = TRYB.glowica; D.P = P; D.H = P.H; D.n = P.n; D.pieter = P.pieter; D.os = P.os; D.cx = P.cx; D.cy = P.cy; D.t0 = 0; D.tempo = 0; D.od2 = Infinity;
  return D;
}
/** Dawny wygląd i budowle bez drukarki: pozioma linia rośnie równo na całej długości. */
export function drukLinia(H, D = {}) {
  D.tryb = TRYB.linia; D.P = null; D.H = H; D.n = 1; D.pieter = 0; D.os = 0; D.cx = 0; D.cy = 0; D.t0 = 0; D.tempo = 0; D.od2 = Infinity;
  return D;
}

// ------------------------------------------------------------------------------------------------ odczyt

/** Postęp druku w chwili `t` (0 … 1). */
export const postepDruku = (D, t) => klamra((t - D.t0) * D.tempo, 0, 1);
/** Numer przedziału rosnącej tablicy granic, w którym leży `v`. */
function przedzial(T, n, v) { let i = 0; while (i < n - 1 && v >= T[i + 1]) i++; return i; }
/** Warstwa, która powstaje przy postępie `p`. */
export const warstwaDruku = (D, p) => (D.P ? przedzial(D.P.p, D.P.n, p) : 0);
/** Pierwsza warstwa, która zaczyna się nie wcześniej niż przy postępie `p` (`n` — żadna). */
export function warstwaOd(D, p) { const P = D.P; if (!P) return 1; let i = 0; while (i < P.n && P.p[i] < p - 1e-9) i++; return i; }

/** Przejazd warstwy `w`, do którego należy punkt (a, l): ten, w którego prostokącie leży, albo najbliższy. */
function przejazdPunktu(D, w, a, l) {
  const P = D.P;
  let best = null, naj = Infinity;
  const szukaj = (lista) => { for (const j of lista) { const d = Math.max(Math.abs(a - j.a) - (j.a1 - j.a0) / 2, Math.abs(l - j.l) - j.pol, 0); if (d < naj) { naj = d; best = j; } } };
  if (w >= D.od2 && P.tory) { szukaj(P.tory[0][w]); szukaj(P.tory[1][w]); } else szukaj(P.jedna[w]);
  return best;
}
/** Przy jakim postępie (0 … 1) powstaje punkt. Punkt istnieje, gdy `postepDruku(D, t) ≥ chwilaDruku(…)`. */
export function chwilaDruku(D, a, l, z) {
  if (D.tryb === TRYB.linia) return z / D.H;
  const P = D.P, w = przedzial(P.z, P.n, z), j = przejazdPunktu(D, w, a, l), f = klamra((z - P.z[w]) / (P.z[w + 1] - P.z[w]), 0, 1) * j.czolo;
  return P.p[w] + (P.p[w + 1] - P.p[w]) * (j.t0 + (j.t1 - j.t0) * czasNaDrodze((((a - j.a) * j.kier - j.czolo / 2 + f) / j.half + 1) / 2));
}

/** Góra drukowanej warstwy pod głowicą: przy zmianie warstwy głowica łagodnie się podnosi [m nad podstawą]. */
export function goraWarstwy(D, p) {
  if (D.tryb === TRYB.linia) return p * D.H;
  const P = D.P, w = przedzial(P.p, P.n, p);
  if (w > 0 && p < P.wz1[w]) return P.z[w] + (P.z[w + 1] - P.z[w]) * gladko((p - P.wz0[w]) / (P.wz1[w] - P.wz0[w]));
  if (w < P.n - 1 && p > P.wz0[w + 1]) return P.z[w + 1] + (P.z[w + 2] - P.z[w + 1]) * gladko((p - P.wz0[w + 1]) / (P.wz1[w + 1] - P.wz0[w + 1]));
  return P.z[w + 1];
}
/** Najwyższy punkt, jaki może już stać przy postępie `p` [m]. */
export const szczytDruku = (D, p) => (D.tryb === TRYB.linia ? p * D.H : p <= 0 ? 0 : D.P.z[przedzial(D.P.p, D.P.n, p) + 1]);

/** Komórek dyszy na szerokości belki (bity `m0` i `m1` po 16, od ujemnego `l`). */
export const DYSZ = 32;
const PELNE16 = 65535;
/** Które dysze mają pod sobą materiał, gdy głowica jest w miejscu `a` przejazdu `j`. */
function dysze(P, j, a, out) {
  const q = j.q;
  if (!q.m) { out.m0 = out.m1 = PELNE16; out.od = -j.pol; out.do = j.pol; return true; }
  let m0 = 0, m1 = 0, od = -1, dokad = -1;
  for (let k = 0; k < DYSZ; k++) {
    const l = j.l0 + (k + 0.5) / DYSZ * (j.l1 - j.l0), x = P.os ? P.cx - l : P.cx + a, y = P.os ? P.cy + a : P.cy + l;
    if (!stoi(q, x, y)) continue;
    if (k < 16) m0 |= 1 << k; else m1 |= 1 << (k - 16);
    if (od < 0) od = k; dokad = k + 1;
  }
  out.m0 = m0; out.m1 = m1; out.od = -j.pol + od * 2 * j.pol / DYSZ; out.do = -j.pol + dokad * 2 * j.pol / DYSZ;
  return od >= 0;
}

const _czeka = { a: 0, l: 0, pol: 3 };
/**
 * Drukarka `slot` (0 — pierwsza, 1 — druga) przy postępie `p` → out { a, l, z (góra warstwy pod nią), dol (spód warstwy), pol (połowa
 * belki nad materiałem), pracuje (dysza nad materiałem), m0, m1 (dysze, `DYSZ`), od, do (zakres materiału pod belką względem `l`) }.
 */
export function miejsceGlowicy(D, p, slot, out = {}) {
  const P = D.P, G = GLOWICA;
  out.pracuje = false; out.m0 = out.m1 = 0; out.od = out.do = 0;
  if (!P) { out.a = out.l = 0; out.pol = 3; out.z = goraWarstwy(D, p) + (slot ? G.czeka : 0); out.dol = out.z; return out; }
  const w = przedzial(P.p, P.n, p), tau = klamra((p - P.p[w]) / (P.p[w + 1] - P.p[w]), 0, 1), dwie = !!P.tory && w >= D.od2, z = goraWarstwy(D, p);
  out.dol = P.z[w];
  if (slot && !dwie) {
    // druga czeka wyżej nad miejscem, w którym zacznie, i schodzi pod koniec poprzedniej warstwy
    if (!P.tory || !(D.od2 < P.n)) { out.a = _czeka.a; out.l = _czeka.l; out.pol = _czeka.pol; out.z = z + G.czeka; return out; }
    const o = D.od2, tor = 1 - P.zam[o], s = P.poczT[tor][o], f = P.tory[tor][o].length ? gladko((P.p[o] - p) / (0.25 * (P.p[o] - P.p[o - 1]))) : 1;
    out.a = s.a; out.l = s.l; out.pol = s.pol; out.z = z + G.czeka * f;
    return out;
  }
  const tor = dwie ? slot ^ P.zam[D.od2] : 0, lista = dwie ? P.tory[tor][w] : P.jedna[w];
  let s = w === 0 ? (dwie ? P.poczT[tor][0] : start0(P)) : dwie ? (w === D.od2 ? (slot ? P.poczT[tor][w] : P.kon[w - 1]) : P.konT[tor][w - 1]) : P.kon[w - 1];
  out.a = s.a; out.l = s.l; out.pol = s.pol; out.z = z;
  // bez pracy w tej warstwie: w górę i tam zostaje, aż znów ma co drukować
  const zGory = dwie && w > 0 && (w === D.od2 ? slot && !P.tory[tor][w].length : !P.tory[tor][w - 1].length);
  // gdy to druga schodzi z góry, ten tor leci nisko
  const zGora2 = dwie && w > D.od2 && !P.tory[1 - tor][w - 1].length;
  if (!lista.length) {
    const inny = P.tory[1 - tor][w][0];
    out.z += G.czeka * (zGory || (slot && w === D.od2) ? 1 : gladko(tau / Math.max(0.2, inny.t0)));
    return out;
  }
  for (const [nr, j] of lista.entries()) {
    if (tau < j.t0) {
      // najpierw w górę, potem w bok, na końcu w dół; drugi tor leci nad pierwszym, więc drogi drukarek mogą się krzyżować
      const q = (tau - j.h0) / (j.t0 - j.h0), da = naPrzejezdzie(j, 0) - out.a, dl = j.l - out.l, daleki = Math.min(1, Math.sqrt(da * da + dl * dl) / 8), e = gladko(dwie ? (q - 0.1) / 0.8 : q);
      out.a += da * e; out.l += dl * e; out.pol += (j.pol - out.pol) * e;
      const lot = tor && !zGora2 ? G.gora * daleki * gladko(q / 0.4) * gladko((1 - q) / 0.4) : 0;
      out.z += zGory && nr === 0 ? Math.max(lot, G.czeka * gladko((1 - q) / 0.7)) : lot;
      return out;
    }
    out.l = j.l; out.pol = j.pol;
    if (tau < j.t1 || j === lista[lista.length - 1]) {
      out.a = naPrzejezdzie(j, drogaPrzejazdu((tau - j.t0) / (j.t1 - j.t0)));
      if (out.a > j.a0 && out.a < j.a1) out.pracuje = dysze(P, j, out.a, out);
      return out;
    }
    out.a = naPrzejezdzie(j, 1);
  }
  return out;
}
const start0 = (P) => (P.start ??= start(P.jedna[0][0]));

// ------------------------------------------------------------------------------------------------ dane na kartę

/** Liczb opisu w tablicy uniformów: (t0, postęp na sekundę, wysokość, od2), (oś, cx, cy, tryb). */
export const LICZB_OPISU = 8;
export function zapiszOpis(D, d, o = 0) {
  d[o] = D.t0; d[o + 1] = D.tempo; d[o + 2] = D.H; d[o + 3] = Math.min(D.od2, 1e4);
  d[o + 4] = D.os; d[o + 5] = D.cx; d[o + 6] = D.cy; d[o + 7] = D.tryb;
  return d;
}
/**
 * Wiersz tabeli (teksele po 4 liczby): `PLASTROW` numerów warstwy na równych wysokościach, potem warstwy po dwa teksele
 * (z0, z1, p0, p1), (pierwszy przejazd i ile — jedna drukarka, to samo — dwie), potem przejazdy po dwa: (środek a, połowa długości,
 * środek l, połowa szerokości), (t0, t1, czoło ze znakiem kierunku, pół drogi).
 */
export const PLASTROW = 64;
export const TEKSELI = PLASTROW + 2 * GLOWICA.warstw + 2 * GLOWICA.przejazdow;
export function zapiszTabele(P, d, o = 0) {
  const W = o + PLASTROW * 4, J = W + GLOWICA.warstw * 8;
  for (let i = 0; i < PLASTROW; i++) d[o + i * 4] = przedzial(P.z, P.n, (i / PLASTROW) * P.H);
  let nr = 0;
  const pisz = (j) => {
    const q = J + nr * 8;
    d[q] = j.a; d[q + 1] = (j.a1 - j.a0) / 2; d[q + 2] = j.l; d[q + 3] = j.pol;
    d[q + 4] = j.t0; d[q + 5] = j.t1; d[q + 6] = j.kier * Math.max(1e-3, j.czolo); d[q + 7] = j.half;
    nr++;
  };
  for (let i = 0; i < P.n; i++) {
    const q = W + i * 8;
    d[q] = P.z[i]; d[q + 1] = P.z[i + 1]; d[q + 2] = P.p[i]; d[q + 3] = P.p[i + 1];
    d[q + 4] = nr; d[q + 5] = P.jedna[i].length; P.jedna[i].forEach(pisz);
    d[q + 6] = nr; d[q + 7] = P.tory ? P.tory[0][i].length + P.tory[1][i].length : 0;
    if (P.tory) { P.tory[0][i].forEach(pisz); P.tory[1][i].forEach(pisz); }
  }
  if (nr > GLOWICA.przejazdow || P.n > GLOWICA.warstw) throw new Error(`tabela druku: ${P.n} warstw, ${nr} przejazdów`);
  return d;
}
