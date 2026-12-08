// src/3d/warp/kilwater/ksztalt.js — kształt, narastanie, efekty ładowania i zakończenia kilwatera (kopia
// `dema/warp-kilwater-gemini/ksztalt.js` bez zmian w liczbach; bez pamięci przeglądarki — nastawy gry niżej:
// KILWATER_LADOWANIE_GRY, kilwaterOptsFromSearch). Wdrożenie 2026-12-08, docs/WARP-KILWATER-wdrozenie.md.
//
// Opis z dema:
//
// KSZTAŁT I NARASTANIE KILWATERA — uwagi użytkownika z 2026-12-05 (nie ze wzoru Gemini i nie z gry):
//   „fala kilwater ogólnie jest za szeroka — zdecydowanie za szeroka”, „nie zero-jedynkowa: nagle pojawia się cały klin”.
//
// SZEROKOŚĆ: współrzędna w poprzek kursu klina i fali doganiającej (z łukiem jej czoła) mnożona przez 1 / szerokość
// (kilwaterTSL.js: uWideK) — ta sama fala, węższa w całości (rozwarcie klina, grubość ramion, łuk dziobowy); fala
// doganiająca przy węższych ustawieniach nie poszerza się z przesunięciem (overSpreadOf — wzór poszerza ją w hamowaniu
// prawie dwukrotnie; „przylot jeszcze robi za szeroką falę”). Pierścień kopu i elipsy ładowania bez zmian. „Wzór” (1,0) =
// kilwater wzoru bit w bit.
//
// NARASTANIE (wł. — domyślnie; wył. = zachowanie sprzed zmiany bit w bit):
//   • klin rośnie od rufy wstecz: koniec klina stoi w ośrodku — tam, gdzie okręt zaczął go ciągnąć (kop skoku, wyjście
//     z tunelu przy przylocie), a okręt od niego odjeżdża. Gracz (statek stoi w kadrze, ośrodek płynie): koniec jedzie
//     wstecz z prędkością żył kilwatera wzoru (veinCoord.x = sBehind · 0,26 − faza · 1,45 → 1,45 / 0,26 j. wzoru na
//     jednostkę fazy fal) — koniec „przyklejony” do rysunku fali, bez ślizgu żył po końcu. Jednostki (kadr stoi): koniec
//     w świecie, w punkcie kopu / pojawienia się; długość = droga okrętu od niego. Koniec miękki (półszerokość rośnie
//     z długością — najstarsza część klina rozmyta, nie ucięta);
//   • fala doganiająca (hamowanie) — ta sama zasada: rośnie od swojego wierzchołka wstecz (długość = openSpeed · czas od
//     hamowania, miękki koniec jak klina). Zastępuje rozchylenie całej fali naraz w 0,4 s (etapy 3–4: uOverSqueeze 10 → 1).
//     Sprawdzone i odrzucone: rozchylanie od wierzchołka z ramionami „za frontem” przy osi — fala wyglądała jak spinka (U).

export const SZEROKOSCI = Object.freeze([
  Object.freeze({ w: 1.0, label: 'wzór' }),
  Object.freeze({ w: 0.7, label: '0,7' }),
  Object.freeze({ w: 0.5, label: '0,5' }),
  Object.freeze({ w: 0.35, label: '0,35' })
]);

export const KSZTALT = Object.freeze({
  width: 0.5,                // szerokość domyślna (ułamek szerokości wzoru)
  stern: 2.0,                // klin od rufy okrętu wzoru (dysze: 2,055 j. za środkiem) [j. wzoru]
  soft0: 1.5,                // półszerokość miękkiego końca klina: soft0 + softK · długość [j. wzoru]
  softK: 0.18,
  veinFlow: 1.45 / 0.26,     // [j. wzoru na jednostkę fazy fal wzoru] — prędkość żył klina względem okrętu
  openSpeed: 35,             // narastanie fali doganiającej od wierzchołka [j. wzoru / s]
  // pierścienie ładowania Gemini (napinanie metryki) — uwaga użytkownika 2026-12-05: „ogromne kółko, zdecydowanie za duże;
  // na razie zdecydowanie pomniejsz”: rozmiar 0,5 wzoru (połowa średnicy; 0,35–0,4 — pierścienie chowały się pod kadłubem,
  // `.tmp/warp-kilwater-gemini/pary-ksztalt/ladowanie-rozmiary.jpg`); do czasu wyboru innego efektu ładowania
  chargeSize: 0.5,
  far: 1e5                   // „bez ograniczenia” (koniec klina, front) — uniform daje wtedy dokładnie 1
});

/**
 * EFEKTY ŁADOWANIA do łączenia (uwaga użytkownika 2026-12-05: „dodaj mi do dema wszystkie 7 propozycji … zrób jako
 * checkboxy, żebym mógł łączyć efekty”): 1–6 — tafla (kilwaterTSL.js: chargeEffects; gracz i jednostki), 7 — wir iskier z gry
 * dla gracza (od 2026-12-06 zawsze, jak u jednostek — bez pola w panelu), „Pierścienie Gemini” — dotychczasowe napinanie metryki
 * (× chargeSize). Domyślnie 3 + 4 (rekomendacja z rozmowy). Kolejność = kolejność bitów w pamięci i w `?ladowanie=`
 * (nowe wpisy tylko na końcu — zapisane ciągi bitów zostają ważne).
 *
 * KOP (grupa „kop” — chwila skoku, koniec ładowania; uwaga użytkownika 2026-12-06: „ten okrąg, który powstaje, kiedy efekt
 * się naładuje, i się powiększa — był w Gemini — średnio mi się podoba; zamiast okręgu może refrakcja, ale nie na zewnątrz,
 * tylko do wewnątrz”): „pierścień Gemini” — dotychczasowy świetlny pierścień uderzeniowy rosnący od punktu kopu (wzór;
 * domyślnie wył.), „refrakcja do wewnątrz” — pierścień ugięcia tła zapada się do statku w ostatnich 0,5 s ładowania i domyka
 * w chwili kopu (sama refrakcja, bez światła).
 */
export const LADOWANIE = Object.freeze([
  Object.freeze({ id: 'wgniecenie', label: '1 · Wgniecenie pod kadłubem', def: false }),
  Object.freeze({ id: 'zasysanie', label: '2 · Zasysanie ośrodka', def: false }),
  Object.freeze({ id: 'dziob', label: '3 · Fala dziobowa w miejscu', def: true }),
  Object.freeze({ id: 'korytarz', label: '4 · Korytarz kursu', def: true }),
  Object.freeze({ id: 'zbiegajace', label: '5 · Pierścienie zbiegające się', def: false }),
  Object.freeze({ id: 'pekniecia', label: '6 · Pęknięcia metryki', def: false }),
  // 7 — wir iskier z gry: od 2026-12-06 gracz ma go zawsze, jak NPC (uwaga użytkownika: „w skoku gracza nie ma wiru iskier”;
  // scena.js: stepGather) — pole zostaje w liście tylko dla kolejności bitów zapisanych wyborów, bez pola w panelu
  Object.freeze({ id: 'iskry', label: '7 · Wir iskier z gry (gracz)', def: false, hidden: true }),
  Object.freeze({ id: 'gemini', label: 'Pierścienie Gemini (dotychczasowe)', def: false }),
  Object.freeze({ id: 'kopImplozja', label: 'Refrakcja do wewnątrz', def: true, group: 'kop' }),
  Object.freeze({ id: 'kopPierscien', label: 'Pierścień Gemini na zewnątrz', def: false, group: 'kop' })
]);
/** Bity wyboru efektów ładowania (kolejność LADOWANIE — jak `?ladowanie=` dema). */
export const chargeBits = (c) => LADOWANIE.map((e) => (c[e.id] ? '1' : '0')).join('');
function applyChargeBits(c, bits) {
  if (typeof bits !== 'string' || !/^[01]+$/.test(bits)) return false;
  LADOWANIE.forEach((e, i) => { if (i < bits.length) c[e.id] = bits[i] === '1'; });
  return true;
}
/** Wagi efektów ładowania dla uniformów: A = (1, 2, 3, 4), B = (5, 6, Gemini, 0). */
export function chargeFxWeights(c, a, b) {
  a.set(c.wgniecenie ? 1 : 0, c.zasysanie ? 1 : 0, c.dziob ? 1 : 0, c.korytarz ? 1 : 0);
  b.set(c.zbiegajace ? 1 : 0, c.pekniecia ? 1 : 0, c.gemini ? 1 : 0, 0);
}
/** Wagi kopu dla uniformu (kilwaterTSL.js: uKickFx): x — pierścień Gemini na zewnątrz, y — refrakcja do wewnątrz. */
export function kickFxWeights(c, v) {
  v.set(c.kopPierscien ? 1 : 0, c.kopImplozja ? 1 : 0);
}
/**
 * Refrakcja do wewnątrz (kilwaterTSL.js: D2): czas trwania [s] — ostatnie `time` s ładowania, domknięcie w chwili kopu — i
 * największy zasięg obrazu od środka statku [j. wzoru]: pierścień startuje z promienia 11 (szerokość 1,25 + 0,07 · R).
 */
export const IMPLOZJA = Object.freeze({ time: 0.5, reach: 20 });

/**
 * NASTAWY KILWATERA W GRZE (wdrożenie 2026-12-08 — docs/WARP-KILWATER-wdrozenie.md § 1–2): szerokość 0,5, narastanie wł.,
 * zakończenie „Osiadanie”, wir odlotu stojący 3D; ładowanie: 1 · wgniecenie + 2 · zasysanie + 4 · korytarz kursu i kop
 * „refrakcja do wewnątrz” (zestaw z ostatnich nagrań przyjętych przez użytkownika — w demie domyślne zostały 3 + 4).
 * Adres strony (A/B harnessu, oba tryby renderu — RenderWorld.pageSearch): `?kwSzer=0.35..1`, `?kwNarastanie=0`,
 * `?kwLadowanie=<bity LADOWANIE>`, `?kwKoniec=osiadanie|lagodna|gemini`, `?kwWir=plaski`.
 */
export const KILWATER_LADOWANIE_GRY = Object.freeze({
  wgniecenie: true, zasysanie: true, dziob: false, korytarz: true, zbiegajace: false, pekniecia: false, iskry: false,
  gemini: false, kopImplozja: true, kopPierscien: false
});
export function kilwaterOptsFromSearch(search) {
  const o = { width: KSZTALT.width, grow: true, charge: { ...KILWATER_LADOWANIE_GRY }, wir3d: true, konc: 'osiadanie', chargeSize: 0 };
  const q = typeof search === 'string' ? search : '';
  const get = (name) => { const m = new RegExp('[?&]' + name + '=([^&]*)').exec(q); return m ? decodeURIComponent(m[1]) : null; };
  const w = Number(get('kwSzer'));
  if (w > 0 && w <= 1) o.width = w;
  const g = get('kwNarastanie');
  if (g != null) o.grow = g !== '0';
  const l = get('kwLadowanie');
  if (l != null) applyChargeBits(o.charge, l);
  const kc = get('kwKoniec');
  if (kc != null) o.konc = ending(kc);
  const v = get('kwWir');
  if (v != null) o.wir3d = v !== 'plaski';
  return o;
}

/** Koniec klina wzdłuż kursu względem środka okrętu [j. wzoru] przy długości D od rufy. */
export const growEndOf = (D) => -(KSZTALT.stern + D);
/** Półszerokość miękkiego końca klina. */
export const growSoftOf = (D) => KSZTALT.soft0 + KSZTALT.softK * D;
/** Długość fali doganiającej za jej wierzchołkiem τ s po hamowaniu (od 0,05 — uniform nigdy nie wraca do zera, pułapka 46). */
export const overFrontOf = (tau) => 0.05 + KSZTALT.openSpeed * Math.max(0, tau);
/** Półszerokość miękkiego końca fali doganiającej przy długości F. */
export const overSoftOf = (F) => growSoftOf(F);
/**
 * Poszerzanie fali doganiającej z przesunięciem (uwaga użytkownika 2026-12-05: „przylot statku jeszcze robi za szeroką
 * falę” — wzór poszerza ją w hamowaniu do ~1,84 × szerokości klina): mnożnik współczynnika wzoru 0,014 przy szerokości
 * `w` — wzór (1,0) poszerza jak wzór, od 0,5 w dół fala nie poszerza się wcale, 0,7 — 0,4 poszerzania wzoru.
 */
export const overSpreadOf = (w) => Math.max(0, Math.min(1, (w - 0.5) / 0.5));
/**
 * Ścieśnienie czoła fali doganiającej (łuk przed wierzchołkiem — jego ramiona szły parabolą ~2 × szerzej niż ramiona klina,
 * zbliżenie hamowania 2026-12-05): mnożnik współrzędnej w poprzek czoła — wzór 1, od 0,5 w dół 1,8 (łuk tuż za ramionami
 * klina), 0,7 — pośrodku.
 */
export const surgeNarrowOf = (w) => 1 + 0.8 * (1 - overSpreadOf(w));


// ---------------------------------------------------------------------------
// ZAKOŃCZENIE KILWATERA PRZY HAMOWANIU (uwaga użytkownika 2026-12-08: „musimy zmienić jeszcze »lecenie« efektu kilwater —
// jak się skończy efekt, to mocno »leci« do przodu; jest to zbyt agresywne — przebudować to jakoś”). Fala doganiająca wzoru
// (kilwaterTSL.js: B) odrywa się przy hamowaniu i leci przed dziób ~60 j. wzoru (12 długości kadłuba). Trzy zakończenia pod
// przyciskami (gracz i jednostki, obie sceny, flota):
//   • OSIADANIE (domyślne): nic nie wystrzeliwuje do przodu. Klin zostaje w ośrodku tam, gdzie leży (wierzchołek zakotwiczony
//     w świecie w chwili hamowania — uWakeShift: statek wysuwa się z niego o swoją drogę hamowania i ślizgu), ramiona lekko się
//     rozluźniają (ścieśnienie smugi 10 → 3 — dalej węższe niż klin w locie), żyłki gasną przed jasnością (uWakeDetail), ślad
//     gaśnie od dalekiego końca ku statkowi (koniec klina — growEnd — wraca do rufy w retreatTime), jasność trzyma się do holdTime
//     i schodzi do zera w fadeTime. Przez kadłub przechodzi jedno łagodne podniesienie z SAMEJ refrakcji (uSettle — bez
//     świecącego czoła) od rufy do najwyżej 0,6 długości kadłuba przed dziobem, w czasie błysku hamowania gry (0,35 s) —
//     przylot dalej jest jednym zdarzeniem;
//   • ŁAGODNA FALA: fala doganiająca wzoru wolniej (× speedK) i najdalej `cap` przesunięcia (czoło ~1,5 długości kadłuba przed
//     dziobem), amplituda i światło maleją z drogą do zera przy `cap`;
//   • FALA GEMINI: stan sprzed zmiany, bit w bit.
// ---------------------------------------------------------------------------
export const KONCE = Object.freeze([
  Object.freeze({ id: 'osiadanie', label: 'Osiadanie' }),
  Object.freeze({ id: 'lagodna', label: 'Łagodna fala' }),
  Object.freeze({ id: 'gemini', label: 'Fala Gemini' })
]);
export const OSIADANIE = Object.freeze({
  relaxSqueeze: 3.0,      // ścieśnienie ramion po rozluźnieniu (smuga przy hamowaniu: 10; klin w locie: 1)
  relaxTime: 1.0,
  detailTime: 0.7,        // żyłki gasną w tym czasie (przed jasnością)
  retreatTime: 1.3,       // daleki koniec śladu wraca do rufy
  holdTime: 1.0,          // jasność pełna do …
  fadeTime: 0.5,          // … i zero po kolejnych 0,5 s (ślad znika w 1,5 s)
  bumpTime: 0.35,         // podniesienie z samej refrakcji: czas błysku hamowania gry (arrivals.js / player.js: 0,35 s)
  bumpFrom: -2.6,         // od rufy (s względem środka okrętu wzoru [j. wzoru]; dziób 2,98) …
  bumpTo: 6.0,            // … do 0,6 długości kadłuba przed dziobem (najwyżej 1 — uwaga użytkownika)
  bumpAmp: 1.3
});
export const LAGODNA = Object.freeze({ speedK: 0.3, cap: 8.3 });   // czoło fali (przesunięcie + 2,2) ≤ dziób + 1,5 długości
export const ending = (id) => (KONCE.some((k) => k.id === id) ? id : 'osiadanie');

/**
 * Stan osiadania τ s po początku hamowania: M — ścieśnienie smugi w chwili hamowania (1 — bez smugi), L0 — długość śladu
 * za rufą w chwili hamowania [j. wzoru] (to, co widać). out: squeeze, strength, detail, growEnd, growSoft, bumpS, bumpA.
 */
export function settleState(tau, M, L0, out) {
  const O = OSIADANIE;
  const sm = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
  out.squeeze = M > O.relaxSqueeze ? M + (O.relaxSqueeze - M) * sm(tau / O.relaxTime) : M;
  out.strength = 1 - sm((tau - O.holdTime) / O.fadeTime);
  out.detail = 1 - sm(tau / O.detailTime);
  const Lr = Math.max(0, L0) * (1 - sm(tau / O.retreatTime));
  out.growEnd = growEndOf(Lr);
  out.growSoft = growSoftOf(Lr);
  const q = tau / O.bumpTime;
  if (q >= 0 && q < 1) {
    out.bumpS = O.bumpFrom + (O.bumpTo - O.bumpFrom) * (1 - (1 - q) * (1 - q));
    out.bumpA = O.bumpAmp * Math.sin(Math.PI * q);
  } else { out.bumpS = 0; out.bumpA = 0; }
  out.active = tau < O.holdTime + O.fadeTime || out.bumpA > 0;
  return out;
}
/** Łagodna fala: mnożnik amplitudy z drogi fali (przesunięcie od −1,5 do cap) — zero przy cap. */
export function gentleFade(overOff) {
  const u = (overOff + 1.5) / (LAGODNA.cap + 1.5);
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  return 1 - t * t * (3 - 2 * t);
}
