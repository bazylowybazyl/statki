// dema/warp-kilwater-gemini/ksztalt.js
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

const KEY_V = 'kilwaterGeminiWir';
const KEY_W = 'kilwaterGeminiSzerokosc';
const KEY_G = 'kilwaterGeminiNarastanie';
const KEY_L = 'kilwaterGeminiLadowanie';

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
const chargeBits = (c) => LADOWANIE.map((e) => (c[e.id] ? '1' : '0')).join('');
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

/** Opcje kilwatera: adres (?szer=, ?narastanie=0, ?ladowanie=01… — harness) przed pamięcią przeglądarki, potem domyślne. */
export function loadKilwaterOpts(params, storage) {
  // wir3d — wir odlotu stojący w 3D (wir3d.js; uwaga użytkownika 2026-12-06), false — płaski wir gry (`?wir=plaski`)
  const o = { width: KSZTALT.width, grow: true, charge: {}, wir3d: true };
  for (const e of LADOWANIE) o.charge[e.id] = e.def;
  let w = Number(params.get('szer'));
  let g = params.get('narastanie');
  let l = params.get('ladowanie');
  let v = params.get('wir');
  try {
    if (!(w > 0)) w = Number(storage.getItem(KEY_W));
    if (g == null) g = storage.getItem(KEY_G);
    if (l == null) l = storage.getItem(KEY_L);
    if (v == null) v = storage.getItem(KEY_V);
  } catch { /* bez pamięci */ }
  if (v != null) o.wir3d = v !== 'plaski';
  if (w > 0 && w <= 1) o.width = w;
  if (g != null) o.grow = g !== '0';
  if (l != null) applyChargeBits(o.charge, l);
  return o;
}

export function saveKilwaterOpts(o, storage) {
  try {
    storage.setItem(KEY_W, String(o.width));
    storage.setItem(KEY_G, o.grow ? '1' : '0');
    storage.setItem(KEY_L, chargeBits(o.charge));
    storage.setItem(KEY_V, o.wir3d === false ? 'plaski' : '3d');
  } catch { /* bez pamięci */ }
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
