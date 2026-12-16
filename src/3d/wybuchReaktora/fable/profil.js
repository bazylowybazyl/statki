// WYBUCH REAKTORA (Fable) — PROFIL CZASU I STROJENIE. Moduł czysty: bez three i strony.
//
// Wzór: `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md` — przebieg, rozmiary w długościach okrętu L i barwy po tonowaniu
// (tabela mediany sRGB na okręgach). Liczby tutaj to odwrotność tej tabeli przez krzywą tonów gry (`acesGry` + sRGB):
//  - ŚWIATŁO ma kanał PRIMA (pomarańczowy: czerwień) = A(t) · f(r), f ~ (r² + ε)^−1,3 z f(1,7 L) = 1; pozostałe kanały to
//    potęgi primy: sekunda = gS(t) · P^0,58, tercja = gT(t) · P^0,35 (z sufitem stosunku do primy — bez niego dalekie
//    brzegi zielenieją) — jedna liczba prowadzi barwę od brązu przez bursztyn i żółć do kremu. Druga warstwa, BIEL, wchodzi po 0,4 s, trzyma ~3 s i gaśnie pierwsza.
//  - CHMURA bierze barwę z rampy stygnięcia (0 — biel, 1 — wygasła), ta sama dla iskier i płomyków.
// POCZĄTEK (prośba użytkownika 2026-12-16, wzór: ładunek sejsmiczny Jango Fetta): najpierw ciemno — zapaść do punktu, cienki
// DYSK fali w losowej płaszczyźnie (obraca się w locie) i kula plazmy, w której okręt się rozpada; dopiero po `blyskPo` błysk i cały przebieg
// z Nexusa. Krzywe z `OD_DETONACJI` liczą czas od detonacji, pozostałe od błysku.
// Czas `n` = (t − t0) / skala czasu; skala rośnie z L (Atlas świeci dłużej niż Bellator). Wszystko zależy tylko od
// (t − t0, ziarno, L, paleta).

/** Krzywa przez punkty [t, v, t, v…]: monotoniczny sześcian (Fritsch–Carlson), poza zakresem stała. `log` — w logarytmie. */
export function krzywa(punkty, { log = false } = {}) {
  const n = punkty.length / 2, T = new Float64Array(n), V = new Float64Array(n), M = new Float64Array(n);
  for (let i = 0; i < n; i++) { T[i] = punkty[2 * i]; V[i] = log ? Math.log(Math.max(1e-6, punkty[2 * i + 1])) : punkty[2 * i + 1]; }
  for (let i = 0; i < n; i++) {
    const a = i > 0 ? (V[i] - V[i - 1]) / (T[i] - T[i - 1]) : 0, b = i < n - 1 ? (V[i + 1] - V[i]) / (T[i + 1] - T[i]) : 0;
    M[i] = i === 0 || i === n - 1 || a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  return Object.freeze({ T, V, M, n, log });
}

/** Wartość krzywej w chwili t (bez alokacji). */
export function wartosc(K, t) {
  const { T, V, M, n } = K;
  let w;
  if (!(t > T[0])) w = V[0];
  else if (t >= T[n - 1]) w = V[n - 1];
  else {
    let i = 0;
    while (t >= T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    w = V[i] * (2 * u3 - 3 * u2 + 1) + V[i + 1] * (3 * u2 - 2 * u3) + h * (M[i] * (u3 - 2 * u2 + u) + M[i + 1] * (u3 - u2));
  }
  return K.log ? Math.exp(w) : w;
}

/** STROJENIE — jeden obiekt. Rozmiary w L, czasy w sekundach Bellatora (L = 600 j.). */
export const STROJENIE = {
  pula: 6,                                   // wybuchów naraz
  czasL: 600, czasWyk: 0.25,                 // skala czasu = (L / czasL)^czasWyk, w granicach czasZakres
  czasZakres: [0.85, 1.4],
  blyskPo: 1.3,                              // błysk i światło tyle po detonacji (przedtem fala i kula w ciemności)
  koniec: 12.6,                              // po tym czasie od błysku wybuch znika z puli
  // ── światło
  zasieg: [3.4, 7.0],                        // zalanie wygasza się do zera między tymi promieniami
  zaslona: [0.30, 0.16],                     // ułamek światła w dwóch warstwach PRZED wybuchem (zasłona na bliskich okrętach)
  zaslonaZ: [0.5, 1.25], zaslonaSzer: [0.16, 0.2], tloSzer: 0.1,   // ich wysunięcie ku oku i rozsiew głębi
  // ── dysk fali i kula
  dysk: { obrot: [45, 75], obrotTau: 0.45, doKamery: [0.24, 0.66], ogon: 0.13, krawedz: 0.0055, jasnosc: 16, refrakcja: 24 },     // obrót w locie [°] i jego stała czasu, |cos| kąta normalnej do kamery gry (kant … koło), grubość krawędzi [L], refrakcja [px przy 1440]
  // ── smugi dymu i szczątki
  smug: 11, smugaOd: [3.1, 4.9], smugaDo: [10.2, 12.2],
  odlamkow: 320, iskier: 200,
  // ── otoczenie
  swiatlo: { moc: 120, zasieg: 11 },         // światło na okolicę (Core3D.fx.lights): moc HDR i zasięg w L
  kadluby: { moc: 100, zasieg: 11, blisko: 0.8 },   // światło wprost na kadłubach (`swiatloKadluba.js`): moc [jak barwa światła Słońca], zasięg i odległość połowy mocy [L]
  bloom: -0.85,                              // w trakcie zalania bloom gry słabnie o ten ułamek siły bazowej (inaczej biel zjada sylwetki)
};

const S = {
  // ŚWIATŁO: prima na 1,7 L
  A: krzywa([0, 0.02, 0.025, 0.5, 0.08, 0.42, 0.16, 0.36, 0.26, 0.42, 0.36, 0.55, 0.51, 1.35, 0.72, 2.7, 3.0, 2.6, 3.7, 1.9, 4.7, 1.2, 5.7, 0.82, 6.7, 0.52,
    7.7, 0.28, 8.7, 0.125, 9.7, 0.045, 10.7, 0.015, 11.7, 0.004, 12.4, 0.0002], { log: true }),
  // etap barwy: 1 — ciepło (sekunda i tercja małe), 0 — plateau
  etap: krzywa([0, 1, 0.2, 0.93, 0.36, 0.7, 0.51, 0.35, 0.72, 0, 3.1, 0, 3.7, 0.17, 4.7, 0.4, 5.7, 0.57, 6.7, 0.78, 7.7, 0.97, 8.2, 1]),
  // rdzeń światła: gauss wokół środka (zalanie rośnie od niego)
  rdzenMoc: krzywa([0, 18, 0.1, 22, 0.24, 17, 0.36, 11, 0.5, 8.5, 0.8, 6, 3.2, 5, 4.2, 2, 5.5, 0.8, 8, 0.15, 9.5, 0]),
  rdzenR: krzywa([0, 0.05, 0.05, 0.17, 0.11, 0.27, 0.18, 0.36, 0.26, 0.52, 0.36, 0.76, 0.51, 1.02, 0.8, 1.25, 3.2, 1.2, 4.7, 0.9, 8, 0.6]),
  // biel: moc i promień
  biel: krzywa([0, 0, 0.018, 7, 0.05, 5, 0.12, 0.9, 0.2, 0.25, 0.32, 0.15, 0.42, 0.4, 0.52, 1.6, 0.64, 5, 0.78, 8, 3.15, 8, 3.7, 3.6, 4.3, 1.3, 5.0, 0.4, 6.0, 0.08, 6.8, 0]),
  bielR: krzywa([0, 0.9, 0.05, 0.75, 0.15, 0.5, 0.3, 0.5, 0.52, 0.8, 0.78, 1.55, 3.1, 1.55, 3.7, 1.15, 4.7, 0.9, 6.5, 0.8]),
  // PIERŚCIEŃ (tabela promieni wzoru), moc HDR, barwa (0 — wybuch, 1 — krem), grubość
  pierscienR: krzywa([0, 0.04, 0.03, 0.31, 0.07, 0.6, 0.11, 0.85, 0.14, 1.03, 0.18, 1.3, 0.21, 1.46, 0.26, 1.72, 0.31, 2.0, 0.36, 2.3, 0.5, 3.1, 0.7, 4.2]),
  pierscienMoc: krzywa([0.015, 0, 0.04, 0.12, 0.12, 0.2, 0.2, 0.14, 0.32, 0]),      // przy błysku ledwie ślad: jedyną wielką falą jest dysk
  pierscienBarwa: krzywa([0.05, 0, 0.12, 0.9, 0.15, 1]),
  pierscienGrub: krzywa([0.02, 0.07, 0.11, 0.1, 0.2, 0.16, 0.36, 0.34, 0.56, 0.5]),
  // BŁYSK: jądro z promieniami, smuga obiektywu
  jadro: krzywa([0, 0, 0.012, 22, 0.06, 24, 0.2, 14, 0.4, 7, 0.75, 0]),
  smuga: krzywa([0, 0, 0.015, 2.4, 0.1, 1.9, 0.4, 1.1, 0.8, 0.7, 3.2, 0.55, 5, 0.2, 7, 0.05, 8.5, 0]),
  // CHMURA: promień [L], miejsce na rampie stygnięcia, gęstość, rozpad (0…1), pusty środek, plamy sadzy, krycie
  chmuraR: krzywa([0, 0.03, 0.05, 0.13, 0.11, 0.17, 0.26, 0.22, 0.36, 0.26, 0.7, 0.38, 2, 0.62, 3.6, 0.84, 5, 0.97, 7, 1.08, 9, 1.15, 12.5, 1.22]),
  chmuraU: krzywa([0, 0.1, 0.4, 0.12, 0.7, 0.04, 3.4, 0.04, 4.4, 0.08, 5.7, 0.17, 6.7, 0.28, 7.7, 0.41, 8.7, 0.55, 9.7, 0.695, 10.7, 0.83, 11.7, 0.95, 12.4, 1.05]),
  chmuraGest: krzywa([0, 55, 5.5, 55, 7.5, 34, 9, 16, 10.5, 7, 12, 3]),
  rozpad: krzywa([4.6, 0, 6, 0.08, 7.5, 0.25, 9, 0.5, 10.5, 0.78, 12.4, 1.15]),
  pusto: krzywa([6, 0, 8, 0.12, 9.5, 0.28, 11, 0.45, 12.4, 0.6]),
  sadza: krzywa([4.2, 0, 5.2, 0.14, 6.5, 0.3, 8, 0.42, 9.5, 0.36, 11, 0.24]),
  chmuraA: krzywa([0, 0, 0.03, 1, 10.6, 1, 12.3, 0]),
  // bloom gry (ułamek STROJENIE.bloom), światło na okolicę (ułamek mocy), udział zasłony
  bloom: krzywa([0, 0, 0.03, 0.75, 0.5, 1, 6.8, 1, 8.5, 0.65, 10.5, 0]),
  luna: krzywa([0, 0, 0.02, 0.7, 0.2, 0.8, 0.6, 1, 3.2, 0.95, 4.5, 0.6, 6, 0.36, 7.5, 0.18, 9, 0.07, 11, 0.01, 12, 0]),
  // ── POCZĄTEK (czas od detonacji)
  dyskR: krzywa([0, 0.001, 0.1, 0.02, 0.135, 0.65, 0.18, 1.25, 0.25, 1.9, 0.35, 2.42, 0.5, 2.9, 0.75, 3.38, 1, 3.7, 1.35, 3.98]),
  dyskMoc: krzywa([0.095, 0, 0.12, 1, 0.5, 1, 0.8, 0.78, 1.05, 0.36, 1.3, 0]),
  blona: krzywa([0.1, 0, 0.16, 1, 0.45, 0.7, 0.9, 0.3, 1.2, 0]),
  punkt: krzywa([0, 0, 0.015, 0.7, 0.08, 1.3, 0.11, 1.6, 0.16, 0.7, 0.35, 0.3, 0.55, 0]),
  kulaR: krzywa([0, 0.04, 0.14, 0.06, 0.3, 0.13, 0.6, 0.25, 0.95, 0.35, 1.2, 0.41, 1.235, 0.4, 1.3, 0.26, 1.37, 0.2]),
  kulaA: krzywa([0.16, 0, 0.34, 1, 1.3, 1, 1.37, 0]),
  kulaJ: krzywa([0.2, 0.5, 0.6, 0.8, 1.2, 1, 1.3, 2.4]),
  cienPocz: krzywa([0, 0, 0.05, 0.62, 0.1, 0.84, 0.35, 0.84, 0.7, 0.72, 1.3, 0.74, 1.42, 0.35, 1.6, 0]),
  // rozżarzone krawędzie rozrywanych płyt z pełnym bloomem to biała plama zanim pokaże się kula
  bloomPocz: krzywa([0, 0, 0.04, 0.8, 0.35, 0.75, 0.7, 0.25, 1.2, 0.2, 1.3, 0]),
  zaslona: krzywa([0, 0.6, 0.6, 1, 3.3, 1, 4.2, 0.62, 5.2, 0.3, 6.5, 0.2, 12, 0.2]),
  // PROMIENIE (`../promienie.tsl.js`): moc mgiełki przed błyskiem (od detonacji) i po nim, promień źródła i zasięg mgiełki [L],
  // gaszenie zalania w cieniu, barwa z rampy stygnięcia, jasność [HDR], od której punkt źródła świeci w pełni
  promPocz: krzywa([0.14, 0, 0.35, 0.55, 0.7, 0.85, 1.15, 1.15, 1.3, 1.2, 1.45, 0.7, 1.6, 0]),
  prom: krzywa([0, 0, 0.03, 1, 0.22, 1, 0.6, 0.6, 3, 0.5, 4, 0.55, 5.5, 0.62, 7, 0.5, 8.3, 0.32, 9.6, 0.13, 10.8, 0.02, 11.8, 0]),
  promR: krzywa([0, 0.26, 0.1, 0.35, 0.3, 0.6, 0.6, 0.9, 3.2, 1, 4.5, 0.94, 6, 0.9, 9, 0.95, 12, 1]),
  promZ: krzywa([0, 1.1, 0.08, 2.6, 3.2, 2.4, 5.5, 2, 9, 1.5, 12, 1.2]),
  promC: krzywa([0, 0, 0.06, 1, 3.5, 1, 6, 0.9, 9, 0.6, 11, 0]),
  promU: krzywa([0, 0.36, 0.03, 0.08, 0.1, 0.2, 0.25, 0.3, 0.5, 0.24, 0.9, 0.14, 3, 0.16, 5, 0.32, 7, 0.44, 9, 0.56, 11, 0.64]),
  promRef: krzywa([0, 2, 4.5, 2, 6.5, 1.6, 7.7, 1.1, 8.7, 0.6, 9.7, 0.25, 10.7, 0.08, 12, 0.03]),
  // światło na kadłuby okolicy (ułamek `STROJENIE.kadluby.moc`): przed błyskiem sama kula, potem błysk, zalanie i stygnięcie
  kadlPocz: krzywa([0.16, 0, 0.5, 0.06, 1.2, 0.16, 1.3, 0.8, 1.4, 0]),
  kadl: krzywa([0, 0, 0.02, 1, 0.14, 1, 0.45, 0.62, 3.2, 0.55, 4.5, 0.38, 6, 0.26, 7.5, 0.16, 9, 0.07, 10.5, 0]),
  // przygaszenie wszystkiego, co stoi przed środkiem (sylwetki na jasnym tle)
  cien: krzywa([0.05, 0, 0.35, 0.6, 0.7, 0.8, 5, 0.84, 6.7, 0.74, 8, 0.45, 9.4, 0.12, 10.4, 0]),
};
export const KRZYWE = Object.freeze(S);
// Wartości wszystkich krzywych jednej chwili w jednej tablicy (`V`; chwila na wejściu w `V[N_K]`): liczby double wracające
// z funkcji V8 pakuje na stercie, a klatka ma nie alokować.
const OD_DETONACJI = new Set(['dyskR', 'dyskMoc', 'blona', 'punkt', 'kulaR', 'kulaA', 'kulaJ', 'cienPocz', 'bloomPocz', 'promPocz', 'kadlPocz']);
const NAZWY = Object.keys(S), ZERO = Uint8Array.from(NAZWY, (k) => (OD_DETONACJI.has(k) ? 1 : 0)), LISTA = NAZWY.map((k) => S[k]), N_K = LISTA.length;
const I = Object.freeze(Object.fromEntries(NAZWY.map((k, i) => [k, i])));
export const V = new Float64Array(N_K + 2);
/** Krzywe w chwili `V[N_K]` od błysku i `V[N_K + 1]` od detonacji (czas Bellatora) → V. */
function policz() {
  for (let j = 0; j < N_K; j++) {
    const t = V[N_K + ZERO[j]], K = LISTA[j], T = K.T, W = K.V, M = K.M, n = K.n;
    let w = W[0];
    if (t >= T[n - 1]) w = W[n - 1];
    else if (t > T[0]) {
      let i = 0;
      while (t >= T[i + 1]) i++;
      const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
      w = W[i] * (2 * u3 - 3 * u2 + 1) + W[i + 1] * (3 * u2 - 2 * u3) + h * (M[i] * (u3 - 2 * u2 + u) + M[i + 1] * (u3 - u2));
    }
    V[j] = K.log ? Math.exp(w) : w;
  }
}

const PLATEAU_OD = 0.95, PLATEAU_DO = 3.25;   // chmura biała na białym — nie rysujemy jej

/** Skala czasu wybuchu okrętu długości L (Bellator 1; Atlas ~1,3). */
export function skalaCzasu(L) {
  const [a, b] = STROJENIE.czasZakres;
  return Math.max(a, Math.min(b, Math.pow(Math.max(1, L) / STROJENIE.czasL, STROJENIE.czasWyk)));
}
/** Ile sekund żyje obraz wybuchu okrętu długości L. */
export const czasZycia = (L) => (STROJENIE.blyskPo + STROJENIE.koniec) * skalaCzasu(L);
/** Ile sekund od detonacji do błysku. */
export const czasDoBlysku = (L) => STROJENIE.blyskPo * skalaCzasu(L);
/** Ile sekund trwa zapaść do punktu przed falą. */
export const czasZapasci = (L) => 0.1 * skalaCzasu(L);

/** Kierunek do kamery zablokowanej gry (z południa, 40° od pionu) — fala nie może stać do niej dokładnie kantem. */
const DO_KAMERY = [0, -Math.sin(40 * Math.PI / 180), Math.cos(40 * Math.PI / 180)];
const ulamek = (x) => x - Math.floor(x);
/**
 * Normalna DYSKU fali w chwili nd [s Bellatora] od detonacji → out[o … o + 2]. Każdy wybuch ma własną płaszczyznę w dowolnym
 * kierunku (z ziarna) i obraca się w locie wokół osi leżącej w tej płaszczyźnie, coraz wolniej (użytkownik 2026-12-16: „niech
 * leci w różnych kierunkach (niech obraca się)”). Z kolejnych losów wygrywa pierwszy, przy którym fala przez cały lot nie stoi
 * kantem do kamery gry, a pod koniec nie patrzy w nią wprost (koło przestaje wyglądać jak tarcza w przestrzeni). Bez alokacji; z > −1 przez cały obrót (baza w shaderze ciągła).
 */
export function normalnaDysku(ziarno, nd, out, o = 0) { WE[0] = ziarno; WE[1] = nd; liczNormalna(out, o); return out; }
/** Wejście przez bufor: liczby zmiennoprzecinkowe w argumentach niewklejonej funkcji alokują. */
const WE = new Float64Array(2);
function liczNormalna(out, o) {
  const ziarno = WE[0], nd = WE[1];
  const D = STROJENIE.dysk, pelny = 1 - Math.exp(-1.2 / D.obrotTau), faza = (1 - Math.exp(-Math.max(0, nd - 0.1) / D.obrotTau)) / pelny;
  let nx = 0, ny = 0, nz = 1, ax = 1, ay = 0, az = 0, kat = 0;
  for (let k = 0; k < 64; k++) {
    nz = ulamek(ziarno * 977.13 + k * 0.7548777);                       // półkula z ≥ 0 wystarcza: N i −N to ten sam dysk
    const fi = 2 * Math.PI * ulamek(ziarno * 1597.7 + k * 0.5698403), s = Math.sqrt(1 - nz * nz);
    nx = s * Math.cos(fi); ny = s * Math.sin(fi);
    // oś obrotu w płaszczyźnie dysku: baza (u, v) normalnej i kąt z ziarna
    const a = 1 / (1 + nz), b = -nx * ny * a, psi = 2 * Math.PI * ulamek(ziarno * 313.1 + k * 0.618034), cp = Math.cos(psi), sp = Math.sin(psi);
    ax = cp * (1 - nx * nx * a) + sp * b; ay = cp * b + sp * (1 - ny * ny * a); az = -cp * nx - sp * ny;
    kat = (D.obrot[0] + (D.obrot[1] - D.obrot[0]) * ulamek(ziarno * 71.7 + k * 0.4142)) * Math.PI / 180;
    // N obrócone wokół osi a ⟂ N: N cos + (a × N) sin; do kamery — cały obrót, nie tylko końce (zmiana znaku = kant po drodze)
    const p = nx * DO_KAMERY[0] + ny * DO_KAMERY[1] + nz * DO_KAMERY[2];
    const q = (ay * nz - az * ny) * DO_KAMERY[0] + (az * nx - ax * nz) * DO_KAMERY[1] + (ax * ny - ay * nx) * DO_KAMERY[2];
    const e = p * Math.cos(kat) + q * Math.sin(kat);
    // połowa obrotu wypada ~0,3 s po starcie fali: od tej chwili ma być widać nachyloną tarczę
    const h = p * Math.cos(kat * 0.6) + q * Math.sin(kat * 0.6), zk = nz * Math.cos(kat) + (ax * ny - ay * nx) * Math.sin(kat);
    if (p * e > 0 && zk > -0.85 && Math.abs(p) >= D.doKamery[0] && Math.abs(e) >= D.doKamery[0] && Math.abs(e) <= D.doKamery[1] && Math.abs(h) <= D.doKamery[1] + 0.12) break;
  }
  const c = Math.cos(kat * faza), s = Math.sin(kat * faza);
  out[o] = nx * c + (ay * nz - az * ny) * s; out[o + 1] = ny * c + (az * nx - ax * nz) * s; out[o + 2] = nz * c + (ax * ny - ay * nx) * s;
}

/** Promień krawędzi DYSKU fali [j.] w chwili t [s] od detonacji; 0 — przed falą i po niej. */
export function promienDysku(t, L) {
  const n = t / skalaCzasu(L);
  return n <= 0.1 || n > 1.3 ? 0 : wartosc(S.dyskR, n) * L;
}
/** Promień pierścienia błysku [j.] w chwili t [s] od detonacji; 0 — nie ma go (kulista fala refrakcji biegnie z nim). */
export function promienPierscienia(t, L) {
  const n = t / skalaCzasu(L) - STROJENIE.blyskPo;
  return n <= 0 || n > 0.7 ? 0 : wartosc(S.pierscienR, n) * L;
}

// ── PALETY. P / S / T — barwy (liniowe) primy, sekundy i tercji światła; s / t — ich mnożniki [plateau, stygnięcie];
// pierscien — barwa pierwszej chwili, krem — pełna; obiektyw — pozioma smuga; rampa — stygnięcie chmury: [u, r, g, b]…
export const PALETY = {
  pomaranczowy: {
    moc: 1, P: [1, 0, 0], S: [0, 1, 0], T: [0, 0, 1], s: [1.55, 0.295], t: [0.43, 0.03], sMax: [0.99, 0.84], tMax: 0.55, biel: [1, 1, 1],
    pierscien: [1, 0.66, 0.24], krem: [1, 0.8, 0.52], obiektyw: [0.1, 0.27, 1], dym: [0.03, 0.013, 0.005],
    rampa: [0, 8, 8, 6.5, 0.14, 8, 7.6, 2.6, 0.27, 8, 6.4, 1.0, 0.4, 7.6, 3.4, 0.36, 0.53, 6.4, 1.35, 0.13, 0.66, 3.0, 0.42, 0.042, 0.8, 0.62, 0.15, 0.022, 0.91, 0.13, 0.046, 0.012, 1, 0.012, 0.006, 0.003]
  },
  zielony: {
    moc: 0.72, P: [0, 1, 0], S: [1, 0, 0], T: [0, 0, 1], s: [0.34, 0.46], t: [0.46, 0.06], sMax: [0.5, 0.85], tMax: 0.4, biel: [0.94, 1, 0.97],
    pierscien: [0.2, 1, 0.22], krem: [0.95, 1, 0.9], obiektyw: [0.08, 0.2, 1], dym: [0.012, 0.018, 0.005],
    rampa: [0, 7.4, 8, 7.2, 0.14, 5.4, 8, 3.6, 0.27, 3.2, 8, 1.3, 0.4, 2.0, 7.4, 0.5, 0.53, 1.25, 4.4, 0.17, 0.66, 0.62, 1.4, 0.07, 0.8, 0.2, 0.36, 0.026, 0.91, 0.055, 0.085, 0.01, 1, 0.006, 0.009, 0.003]
  },
  blekitny: {
    moc: 0.95, P: [0.03, 0.13, 1], S: [0.04, 1, 0.1], T: [1, 0.12, 0.05], s: [0.95, 0.2], t: [0.5, 0.03], sMax: [0.9, 0.42], tMax: 0.35, biel: [0.95, 0.98, 1],
    pierscien: [0.12, 0.5, 1], krem: [0.82, 0.94, 1], obiektyw: [0.35, 0.22, 1], dym: [0.008, 0.013, 0.028],
    rampa: [0, 7.2, 8, 8, 0.14, 3.4, 7.6, 8, 0.27, 1.5, 6.0, 8, 0.4, 0.62, 3.4, 8, 0.53, 0.25, 1.6, 7, 0.66, 0.1, 0.62, 3.4, 0.8, 0.035, 0.2, 0.95, 0.91, 0.012, 0.05, 0.2, 1, 0.003, 0.007, 0.02]
  }
};
export const NAZWY_PALET = Object.freeze(Object.keys(PALETY));

/** Rampa stygnięcia wszystkich palet (N × 3 RGBA f32, log-liniowa między punktami). */
export function daneRampy(N = 128) {
  const out = new Float32Array(N * NAZWY_PALET.length * 4);
  NAZWY_PALET.forEach((nazwa, w) => {
    const K = PALETY[nazwa].rampa, n = K.length / 4;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      let k = 0;
      while (k < n - 2 && u > K[4 * (k + 1)]) k++;
      const a = Math.max(0, Math.min(1, (u - K[4 * k]) / (K[4 * k + 4] - K[4 * k])));
      for (let c = 0; c < 3; c++) out[4 * (w * N + i) + c] = Math.exp(Math.log(K[4 * k + 1 + c]) * (1 - a) + Math.log(K[4 * k + 5 + c]) * a);
      out[4 * (w * N + i) + 3] = 1;
    }
  });
  return out;
}

// ── WIERSZE SLOTU (vec4) — jeden bufor storage czytany przez wszystkie materiały
export const WIERSZY = 16;
/**
 * Wiersze wybuchu `w` (pola L, ziarno, paleta, opcjonalnie k — skala czasu) do `out` od `o` (4 · WIERSZY liczb). Chwila od
 * detonacji i położenie względem początku klatki są już w `out[o + 4]` (czas [s]) i `out[o … o + 2]`. Zwraca false, gdy
 * wybuch się nie zaczął albo skończył. Bez alokacji; krzywe chwili zostają w `V` (`I_LUNA`, `I_BLOOM`).
 */
export function wierszeWybuchu(out, o, w) {
  const k = w.k || skalaCzasu(w.L), nd = out[o + 4] / k, n = nd - STROJENIE.blyskPo, po = n > 0 ? 1 : 0;
  if (!(nd >= 0) || n > STROJENIE.koniec) return false;
  const nr = Math.max(0, NAZWY_PALET.indexOf(w.paleta)), p = PALETY[NAZWY_PALET[nr]];
  V[N_K] = n; V[N_K + 1] = nd; policz();
  const e = V[I.etap], od = STROJENIE.smugaOd, ido = STROJENIE.smugaDo;
  out[o + 3] = w.L; out[o + 4] = n; out[o + 5] = w.ziarno; out[o + 6] = k; out[o + 7] = p.tMax;
  out[o + 8] = V[I.A] * p.moc * po; out[o + 9] = V[I.biel];
  out[o + 10] = Math.exp(Math.log(p.s[0]) * (1 - e) + Math.log(p.s[1]) * e); out[o + 11] = Math.exp(Math.log(p.t[0]) * (1 - e) + Math.log(p.t[1]) * e);
  out[o + 12] = V[I.rdzenR]; out[o + 13] = V[I.rdzenMoc] * p.moc * po; out[o + 14] = V[I.bielR]; out[o + 15] = V[I.zaslona];
  out[o + 16] = V[I.pierscienR]; out[o + 17] = V[I.pierscienGrub]; out[o + 18] = V[I.pierscienMoc]; out[o + 19] = V[I.pierscienBarwa];
  let a = Math.max(0, Math.min(1, (n - od[0]) / (od[1] - od[0]))), b = Math.max(0, Math.min(1, (n - ido[0]) / (ido[1] - ido[0])));
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  out[o + 20] = V[I.jadro]; out[o + 21] = V[I.smuga]; out[o + 22] = a * (1 - b); out[o + 23] = (nr + 0.5) / NAZWY_PALET.length;
  out[o + 24] = V[I.chmuraR]; out[o + 25] = V[I.chmuraU]; out[o + 26] = V[I.chmuraGest]; out[o + 27] = V[I.rozpad];
  out[o + 28] = V[I.pusto]; out[o + 29] = V[I.sadza]; out[o + 30] = n < PLATEAU_OD || n > PLATEAU_DO ? V[I.chmuraA] : 0; out[o + 31] = e;
  for (let c = 0; c < 3; c++) {
    out[o + 32 + c] = p.P[c]; out[o + 36 + c] = p.S[c]; out[o + 40 + c] = p.T[c];
    out[o + 35 + 4 * c] = p.dym[c];
    // barwa pierścienia tej chwili (od barwy wybuchu do kremu)
    out[o + 44 + c] = p.pierscien[c] * (1 - V[I.pierscienBarwa]) + p.krem[c] * V[I.pierscienBarwa];
    out[o + 48 + c] = p.obiektyw[c];
  }
  out[o + 47] = p.sMax[0] * (1 - e) + p.sMax[1] * e;      // sufit sekundy względem primy
  // cień: przed błyskiem wąski (kadłub wokół komory), potem szeroki (pod zalaniem)
  out[o + 51] = Math.max(V[I.cien], V[I.cienPocz]);
  const s = Math.max(0, Math.min(1, n / 0.5));
  // wiersze początku: czas od detonacji, dysk (promień, moc krawędzi, błona), kula (promień, krycie, jasność, punkt), normalna dysku
  out[o + 52] = nd; out[o + 53] = V[I.dyskR]; out[o + 54] = V[I.dyskMoc]; out[o + 55] = V[I.blona];
  out[o + 56] = V[I.kulaR]; out[o + 57] = V[I.kulaA]; out[o + 58] = V[I.kulaJ]; out[o + 59] = V[I.punkt];
  out[o + 60] = 0; out[o + 61] = 0; out[o + 62] = 1;
  if (nd < 1.35) { WE[0] = w.ziarno; WE[1] = nd; liczNormalna(out, o + 60); }
  out[o + 63] = 0.8 + 1.9 * s * s * (3 - 2 * s);
  return true;
}
/** Miejsca w `V` (`MIEJSCE` — wszystkie): ułamek mocy światła na okolicę (0…1) i osłabienia bloomu (0…1) ostatnio policzonej chwili. */
export const I_LUNA = I.luna, I_BLOOM = I.bloom, I_BLOOM0 = I.bloomPocz, I_KULA = I.kulaA, MIEJSCE = I;

/** Stosunek kanału do primy z gładkim sufitem. */
const stosunek = (a, b) => (a * b) / Math.sqrt(a * a + b * b);
/**
 * LUSTRO CPU światła (bez pierścienia, jądra, chmury i bloomu): liniowe RGB na promieniu r [L] z wierszy slotu — testy
 * i porównanie z tabelą wzoru. Te same wzory co `swiatloTSL` (materialy.tsl.js).
 */
export function swiatloCpu(W, o, r, out = [0, 0, 0]) {
  const A = W[o + 8], biel = W[o + 9], gS = W[o + 10], gT = W[o + 11], rR = W[o + 12], rM = W[o + 13], bR = W[o + 14];
  const u = Math.max(0, Math.min(1, (r - STROJENIE.zasieg[0]) / (STROJENIE.zasieg[1] - STROJENIE.zasieg[0]))), cien = 1 - u * u * (3 - 2 * u);
  const q = 3.24 / (r * r + 0.35), x = r / rR, y = (r / bR) * (r / bR);
  const sur = A * Math.pow(q, 1.3) + rM * Math.exp(-x * x), P = sur / Math.sqrt(1 + sur * sur / 121) * cien;
  const Q = Math.max(P, 1e-5), Sk = P * stosunek(gS * Math.pow(Q, -0.42), W[o + 47]), Tk = P * stosunek(gT * Math.pow(Q, -0.65), W[o + 7]), B = biel * Math.exp(-y * y);
  for (let c = 0; c < 3; c++) out[c] = P * W[o + 32 + c] + Sk * W[o + 36 + c] + Tk * W[o + 40 + c] + B;
  return out;
}
