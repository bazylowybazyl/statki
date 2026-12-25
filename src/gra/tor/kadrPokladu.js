// KADR STACJI NA LEWYM POKŁADZIE (moduł czysty): PORT i odcinki M1…M5. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkt 7.4.
//
// Za rufą okrętu na platformie stoi często brama G, więc na postoju kamera patrzy znad kanału: w kadrze jest okręt, za nim hala i parking. Ten kadr jest NAKŁADKĄ na rig ringu.
// Jedna liczba `g` mówi, ile go widać (0 — zwykły kadr za rufą, 1 — kadr stacji), a kąt, pochylenie, odległość i punkt patrzenia mieszają się razem:
//   · stacja prowadzi okręt: `g` idzie za jego odejściem od osi kanału, więc oko zostaje nad kanałem, a okręt odchodzi w bok,
//   · droga wolna: kamera zaczyna schodzić za rufę, o ile za okrętem jest na nią miejsce,
//   · jazda: dochodzi za rufę, zanim oko dojedzie do wykopu,
//   · rezygnacja: ta sama droga wstecz, razem z okrętem.
// `g` goni swój cel z granicą tempa i rozpędu, więc przejęcie ani oddanie sterów nie szarpie kadrem w żadnej chwili.

export const KADR_POKLADU = Object.freeze({
  oko: Object.freeze([-.23, -.83, .51]),      // [ułamek odległości] od okrętu do oka: wzdłuż toru, w bok (kosmos +), w górę
  odleglosc: Object.freeze([Object.freeze([160, 500]), Object.freeze([444, 1400]), Object.freeze([1700, 3700])]),      // [m] długość okrętu → odległość oka
  bok: Object.freeze([450, 2700]),            // [m] odejście okrętu od osi kanału, na którym kadr przechodzi znad rufy w kadr stacji
  tempo: .27, rozped: .36,                    // [1/s, 1/s²] najszybsza zmiana `g`: 75° drogi daje 20°/s
  przejecie: 2.5,                             // [s] tyle po przejęciu okrętu kadr dopiero się rozpędza
  odchylenie: 5,                              // [s] na tylu gaśnie różnica między kadrem kanału a kierunkiem prosto za rufą
  nad: .03,                                   // [ułamek odległości] punkt patrzenia nad okrętem
  kolko: .6,                                  // [ln] tyle najwyżej zmienia odległość kółko
  rog: 1380, zapas: 110,                      // [m] bliżej osi kanału niż `rog` obok okrętu nic nie stoi, dalej jest budowla: promień od oka do okrętu mija jej ścianę z tym zapasem
  trzymaBok: 700                              // [m] okręt dalej od osi kanału: rig ringu nie zna już tego miejsca i kadr za rufą prowadzi stacja
});
const Q = KADR_POKLADU, DEG = Math.PI / 180, W_BOK = Math.atan2(-Q.oko[1], -Q.oko[0]) / DEG, KAT = Math.acos(Q.oko[2]) / DEG;
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Odległość oka na stacji [m] dla okrętu o długości `dl`. */
export function odlegloscStacji(dl) {
  const L = Q.odleglosc; if (dl <= L[0][0]) return L[0][1] * dl / L[0][0];
  for (let i = 1; i < L.length; i++) if (dl <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (dl - L[i - 1][0]) / (L[i][0] - L[i - 1][0]);
  return L[L.length - 1][1] + (dl - L[L.length - 1][0]) * 1.8;
}

/**
 * Stan nakładki. Z migawki (`stanKadru` w kadrToru.js): `prowadzi` — stacja niesie okręt, `naPlatformie` — okręt leży na platformie w miejscu wsiadania, `gotow` — droga jest wolna.
 * `odjazd` — platforma ruszyła z pokładu. Z prowadzenia kamery: `bok` od osi kanału, `s` na ringu, `azToru` — azymut kamery patrzącej wzdłuż toru [°], `sciana` — droga na ringu, przed
 * którą stoi budowla za okrętem.
 */
export function utworzKadrPokladu(dl) {
  return { g: 0, v: 0, prowadzi: false, naPlatformie: false, gotow: false, odjazd: false, czas: 0, bok: 0, s: 0, azToru: 0, sciana: -Infinity, odchyl: 0, a: NaN, az: 0, kat: 0, odl: odlegloscStacji(dl), h: 0, sila: 1, ciasno: 0, strop: 1445 };
}
/** Okręt przestawiony (start, F9): dawny kadr nie może się domieszać do nowego miejsca. */
export function zerujKadrPokladu(P) { P.g = P.v = P.czas = 0; P.prowadzi = P.naPlatformie = P.gotow = P.odjazd = false; P.a = NaN; }

/** `g` goni `cel`: rozpęd, stałe tempo i miękkie siadanie. Gdy stacja właśnie obraca okręt, a kamera za nim (`obrot` [°/s]), idzie cztery razy wolniej, żeby oba ruchy się nie dodały. */
function gon(P, cel, dt, obrot) {
  const d = cel - P.g, m = Math.abs(d), tempo = Q.tempo * (1 - .75 * Math.min(1, obrot / 20)), chce = Math.sign(d) * Math.min(tempo, Math.sqrt(1.6 * Q.rozped * m), 3.2 * m);
  P.v += Math.max(-Q.rozped * dt, Math.min(Q.rozped * dt, chce - P.v)); P.g += P.v * dt;
  if (m < 2e-4 && Math.abs(P.v) < 2e-3) { P.g = cel; P.v = 0; }
}
/** Najmniejsze `g`, przy którym budowla za okrętem nie stoi między nim a okiem: oko mieści się przed jej ścianą albo patrzy znad kanału obok jej rogu. `dRufa` — odległość oka za rufą [m]. */
export function najdalejZaRufa(P, dRufa) {
  const wolne = P.s - P.sciana - Q.zapas, wBok = P.bok - Q.rog, l0 = Math.log(dRufa), l1 = Math.log(P.odl);
  for (let g = 0; g < 1; g += .01) {
    const h = Math.exp(l0 + (l1 - l0) * g) * Math.sin((85 + (KAT - 85) * g) * DEG), a = W_BOK * g * DEG, wzdluz = h * Math.cos(a), bok = h * Math.sin(a);
    if (wzdluz < wolne || bok > wBok && wBok * wzdluz / bok < wolne) return g;
  }
  return 1;
}

/** Krok na klatkę, zaraz po rigu ringu (`stepCameraRigRing`): ile kadru stacji widać. `ln` — logarytm wysokości kadru z rigu, `kolko` — ln(zoom przy przejęciu / zoom teraz). Zwraca nowy logarytm wysokości. */
export function krokKadruPokladu(P, r, ln, kolko, skala, dt) {
  P.czas = P.prowadzi ? P.czas + dt : P.naPlatformie ? 1e3 : 0;
  const cel = P.gotow || P.odjazd && P.g > 0 ? najdalejZaRufa(P, Math.exp(ln) / skala) : P.odjazd ? 0 : P.naPlatformie ? 1 : P.prowadzi ? gladko((P.bok - Q.bok[0]) / (Q.bok[1] - Q.bok[0])) * gladko(P.czas / Q.przejecie) : 0;
  if (cel === 0 && P.g === 0) { P.a = NaN; return ln; }
  // kąt rigu względem toru bez zawijania: okręt przejęty rufą do przodu obraca się o pół koła i najkrótsza droga zmieniłaby stronę w połowie
  const w = r.az - P.azToru, a = w - 360 * Math.round((w - (P.a || 0)) / 360), obrot = Number.isNaN(P.a) || !(dt > 0) ? 0 : Math.abs(a - P.a) / dt; P.a = a;
  gon(P, cel, dt, obrot);
  const g = P.g, k0 = r.kat + r.pochyl, lnS = Math.log(P.odl * skala) + Math.max(-Q.kolko, Math.min(Q.kolko, kolko));
  P.az = r.az + (W_BOK - P.a) * g; P.kat = k0 + (KAT - k0) * g; P.h = Math.exp(ln + (lnS - ln) * g);
  return ln + (lnS - ln) * g;
}
/** Punkt patrzenia: z rigu (nad okrętem, na rampie prostopadle do szyny) przechodzi w punkt stacji tuż nad okrętem. */
export function celKadruPokladu(P, L, skala) { const g = P.g, n = Q.nad * P.h / skala; L[0] *= 1 - g; L[1] *= 1 - g; L[2] += (n - L[2]) * g; }
