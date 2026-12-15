// ============================================================
// NOWE SŁOŃCE (nowa gra, `Core3D.jedenSwiat`) — wybory, stan i CZYSTE rachunki (bez three, DOM i `window`).
//
// Kod przetłumaczony (z JS wzorca) z projektu Worldsmith (© 2026 Ovidiu Ionescu, licencja MIT — nota i pełny tekst
// licencji: `docs/ZASLUGI.md`):
// `src/render/sky.js` (`starAppearance`: promień rysowanej tarczy nie mniejszy niż ~1,7 px z zachowaniem energii,
// jasność powierzchni maleje z rozmiarem kątowym, barwa dużej tarczy głębsza) i `src/render/post.js` (`project`:
// siła blasku z rozmiaru kątowego, wygaszanie przy krawędzi kadru). Rzut z kątów, welon i granice jasności — nasze.
//
// WYBORY DO OCENY UŻYTKOWNIKA (przełącznik w grze — wpisy rejestru `src/gra/slonce/przelaczniki.js`; rejestr
// `ctx.przelaczniki` jeszcze nie w `main`, narzędzie zrzutów przełącza przez `ustawSlonce` z tego modułu):
//   wariant: 'dawne' | 'nowe'  — dawna kula z pierścieniem korony (gra 2D) albo nowa tarcza + korona + blask;
//   blask:   'slaby' | 'sredni' | 'mocny' — siła blasku w poście (tylko Słońce nowe);
//   barwa:   'dzisiejsza' | 'cieplejsza' | 'pomaranczowa' — barwa tarczy, korony i blasku (tylko Słońce nowe; decyzja
//            użytkownika 2026-12-14: „troszkę mocniej pomarańczowe, bo jest trochę za białe” — domyślnie cieplejsza).
//   smugi:   'wylaczone' | 'subtelne' | 'mocne' — smugi Słońca („god rays”, `smugiSlonca.js`; tylko Słońce nowe).
// Zmiana działa od razu (stan czytają co klatkę `DirectSun` i Core3D).
// ============================================================

export const SLONCE_WARIANTY = Object.freeze(['dawne', 'nowe']);
export const SLONCE_BLASKI = Object.freeze(['slaby', 'sredni', 'mocny']);
export const SLONCE_BARWY = Object.freeze(['dzisiejsza', 'cieplejsza', 'pomaranczowa']);

/**
 * BARWY SŁOŃCA (jedno źródło dla tarczy, korony, blasku i welonu): `baza` — barwa małej tarczy (szczyt 1, liniowa),
 * `glebia` — duża tarcza (z bliska) ma barwę baza^(1 + glebia · duża), `poKrzywej` (0–1) — siła BARWY PO KRZYWEJ TONÓW:
 * piksele wypalone do bieli przy tarczy (ACES gry ścina każdy kanał powyżej ~3 HDR do 1, więc środek jasnej tarczy
 * i najbliższy blask wychodzą białe w każdej barwie) dostają w „uber” po krzywej tę samą barwę (`barwaTarczyPoKrzywej`,
 * `blaskSlonca.js`). Dzisiejsza = wzorzec (gwiazda G, prawie biel), bez barwy po krzywej — obraz jak przed przełącznikiem.
 * Cieplejsze mają mniejszą głębię, żeby z bliska nie zejść w czerwień (bez „czerwonego karła”). Światło sceny ich nie czyta.
 */
export const BARWY_SLONCA = Object.freeze({
  dzisiejsza: Object.freeze({ baza: Object.freeze([1.0, 0.92, 0.85]), glebia: 1.9, poKrzywej: 0 }),
  cieplejsza: Object.freeze({ baza: Object.freeze([1.0, 0.80, 0.58]), glebia: 1.0, poKrzywej: 1 }),
  pomaranczowa: Object.freeze({ baza: Object.freeze([1.0, 0.66, 0.36]), glebia: 0.5, poKrzywej: 1 })
});

export const SLONCE_SMUGI = Object.freeze(['wylaczone', 'subtelne', 'mocne']);

/** Domyślne: nowe Słońce, blask średni, barwa cieplejsza (decyzje użytkownika 2026-12-14), smugi subtelne
 * (2026-12-15: użytkownik o poziomie „mocne” — „coś jest nie tak ze smugami — nie ma ich, ruszę lekko kamerę i jest dużo, ale jakby
 * w 2D, a nie 3D”; „mocne” do przebudowy, do tego czasu domyślnie „subtelne”). */
export const SLONCE_DOMYSLNE = Object.freeze({ wariant: 'nowe', blask: 'sredni', barwa: 'cieplejsza', smugi: 'subtelne' });

/** Stan wyborów (jeden obiekt modułu — strona i narzędzia piszą przez `ustawSlonce`). */
// `bezBlasku` — tylko narzędzia (pomiar „nowe bez blasku”), nie wybór gracza.
// AGENT: SLONCE_STAN (wariant, blask, barwa, smugi) to stan modułu po stronie STRONY — czytają go DirectSun / SlonceNowe i Core3D
// w tym samym wątku. Przy workerze renderu (`src/render/`, reguła `render-worker`) musi iść w migawce (nagłówek strony
// albo rekord strumienia rozkazów przy zmianie), inaczej obraz w workerze zostanie przy wartościach domyślnych.
export const SLONCE_STAN = { wariant: SLONCE_DOMYSLNE.wariant, blask: SLONCE_DOMYSLNE.blask, barwa: SLONCE_DOMYSLNE.barwa, smugi: SLONCE_DOMYSLNE.smugi, bezBlasku: false, wersja: 0 };

/** Zmiana wyborów (pola spoza list — pomijane). Zwraca kopię stanu. */
export function ustawSlonce(o = {}) {
  if (o && SLONCE_WARIANTY.includes(o.wariant) && o.wariant !== SLONCE_STAN.wariant) { SLONCE_STAN.wariant = o.wariant; SLONCE_STAN.wersja++; }
  if (o && SLONCE_BLASKI.includes(o.blask) && o.blask !== SLONCE_STAN.blask) { SLONCE_STAN.blask = o.blask; SLONCE_STAN.wersja++; }
  if (o && SLONCE_BARWY.includes(o.barwa) && o.barwa !== SLONCE_STAN.barwa) { SLONCE_STAN.barwa = o.barwa; SLONCE_STAN.wersja++; }
  if (o && SLONCE_SMUGI.includes(o.smugi) && o.smugi !== SLONCE_STAN.smugi) { SLONCE_STAN.smugi = o.smugi; SLONCE_STAN.wersja++; }
  if (o && typeof o.bezBlasku === 'boolean') SLONCE_STAN.bezBlasku = o.bezBlasku;
  return { wariant: SLONCE_STAN.wariant, blask: SLONCE_STAN.blask, barwa: SLONCE_STAN.barwa, smugi: SLONCE_STAN.smugi };
}

/**
 * ZNACZNIK TARCZY w kanale alfa celu sceny (nowa gra): tarcza nowego Słońca (materiał nieprzezroczysty z własnym
 * `fragmentNode` — three nie wymusza tam alfy 1) pisze w alfę tę liczbę; wszystko nieprzezroczyste przed nią (kadłub,
 * planeta, ring) nadpisuje ją swoją alfą 1 (wspólna głębia), addytywne (korona — alfa 0, dysze, pociski, atmosfera) tylko
 * dokładają kilka jednostek, zwykłe mieszanie (dym) daje widoczność ułamkową, a rozwiązanie MSAA — część piksela.
 * Widoczna część tarczy w pikselu = clamp((1 − a) / (1 − ZNACZNIK)) (`widocznoscZAlfy`). „Uber” przywraca alfę 1 przed
 * wyjściem na kanwę (`zastosujBlaskSlonca`). Liczba duża i ujemna: dodatki emiterów jej nie zjadają, HalfFloat ją mieści.
 */
export const ZNACZNIK_TARCZY = -1024;

/** Lustro CPU: widoczna część tarczy w pikselu z alfy celu sceny. */
export function widocznoscZAlfy(a) {
  const v = (1 - a) / (1 - ZNACZNIK_TARCZY);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * ZNACZNIK PUSTEGO NIEBA w alfie celu sceny (nowa gra, smugi z całej poświaty): sfera nieba kamer 3D (`skySphere.tsl.js`,
 * tylko przy `Core3D.jedenSwiat`) pisze w alfę tę liczbę zamiast 1. Tarcza (−1024) leży jeszcze niżej — też „pusto”
 * (źródło widać). Nieprzezroczyste nadpisuje alfą 1, zwykłe mieszanie daje a = α + znacznik · (1 − α), emitery addytywne
 * dokładają swoją alfę (do 1 na warstwę — iskry, cząstki, dysze `min(1, max(rgb))`). PUSTKA piksela (nic nie zasłania
 * źródła) poza tarczą = clamp((1 − a) / ((1 − ZNACZNIK) · ZAPAS)) — ZAPAS < 1: do ~25 nakładających się warstw
 * addytywnych o alfie 1 na niebie nie udaje zasłony; W RZUCIE TARCZY skala znacznika TARCZY (`widocznoscZAlfy`) —
 * inaczej kadłub na 3 z 4 próbek MSAA albo dym przed tarczą czytały się jako pusto — ale NIE w pasie
 * `PUSTKA_BRZEG_PX` px przy brzegu tarczy (przejście `PUSTKA_PRZEJSCIE_PX` px): tam piksele mieszają tarczę z niebem
 * (MSAA, filtr) i w skali tarczy czytałyby się jako częściowa zasłona — przy tarczy kilku pikseli psuło to czysty widok.
 * Tarcza ≤ ~2,5 px ma więc wszędzie skalę nieba (bez zasłon N = 1 dokładnie).
 * −128: widoczność tarczy z nieba (1 + 128) / 1025 ≈ 0,13 — pod progiem `naDysku` 0,2.
 */
export const ZNACZNIK_PUSTKI = -128;
export const PUSTKA_ZAPAS = 0.8;
/** Skala nieba w pasie [px] przy brzegu tarczy i szerokość przejścia [px] (`pustkaZAlfy`, kernel maski, „uber”). */
export const PUSTKA_BRZEG_PX = 1.5, PUSTKA_PRZEJSCIE_PX = 1.0;

/**
 * Lustro CPU: pustka piksela (1 — tło albo tarcza, 0 — coś nieprzezroczystego) z alfy celu sceny; `rho` — odległość
 * piksela od środka rzutu tarczy [promienie] (domyślnie poza tarczą), `rPx` — promień rzutu tarczy [px].
 */
export function pustkaZAlfy(a, rho = 2, rPx = 1e6) {
  const n = (1 - a) / ((1 - ZNACZNIK_PUSTKI) * PUSTKA_ZAPAS);
  const nieb = n < 0 ? 0 : n > 1 ? 1 : n;
  const r = Math.max(rPx, 1e-3);
  const od = 1 - (PUSTKA_BRZEG_PX + PUSTKA_PRZEJSCIE_PX) / r;
  const t = smooth(od, od + PUSTKA_PRZEJSCIE_PX / r, rho);
  return widocznoscZAlfy(a) * (1 - t) + nieb * t;
}

/** Mnożniki siły blasku poziomów (blask, welon). */
export const POZIOMY_BLASKU = Object.freeze({
  slaby: Object.freeze({ blask: 0.55, welon: 0.5 }),
  sredni: Object.freeze({ blask: 1.0, welon: 1.0 }),
  mocny: Object.freeze({ blask: 1.8, welon: 1.7 })
});

/**
 * Nastawy wyglądu (liczby wzorca, poza tym, co zaznaczone). Promień kątowy Słońca w nowej grze: od ~0,004 rad (Neptun przy
 * skali orbit ×10) do ~0,53 rad (Merkury przy ×1) — wzorzec ma 0,0047 (Słońce z Ziemi), więc duża tarcza to u nas norma.
 */
export const SLONCE_TUNE = Object.freeze({
  promienWzorca: 0.0047,      // [rad] promień tarczy „jak Słońce z Ziemi” (sky.js SUN_REF_RADIUS)
  minPx: 1.7,                 // [px] najmniejszy rysowany promień tarczy (energia zachowana)
  jasnoscWzorca: 110,         // jasność powierzchni tarczy wzorca (HDR) przy promieniu wzorca
  jasnoscWykladnik: 1.75,     // jasność ∝ (wzorzec / promień)^wykładnik
  jasnoscMin: 1.1,            // [HDR] dół jasności dużej tarczy (wzorzec 1,7 przy łagodnym bloomie 0,06 / próg 1,1 — u nas bloom dokłada
                              // ~2,5× energii teksela ponad progiem ~0,9: przy 1,1 jaśnieją komórki, szczeliny zostają pod progiem)
  jasnoscMax: 60,             // wzorzec 220 — nasz bloom (~2,5× energii) robił z punktu 146 HDR plamę, w której znikał okręt
  // barwa — tabela `BARWY_SLONCA` (dzisiejsza = wzorzec: mix(ciało czarne 5800 K, biel, 0,45), głębia 1,9)
  // blask
  blaskKrawedz: 0.35,         // [pół wysokości kadru] blask gaśnie, gdy brzeg tarczy jest dalej za krawędzią kadru
  blaskRozmiarMin: 0.7, blaskRozmiarMax: 2.2,   // (promień / wzorzec)^0,3 w tych granicach (wzorzec: 0,7–1,7)
  blaskSufit: 4.0,            // sufit siły blasku (po mnożniku poziomu)
  welonOd: 0.05, welonDo: 0.5,   // [rad] welon (zalanie kadru) rośnie z promieniem kątowym między tymi wartościami
  welonSila: 0.55,            // [HDR] welon przy pełnej widoczności, poziom średni
  welonSufit: 1.5,
  // sonda zasłonięcia
  sondaTau: 0.08              // [s] wygładzenie widoczności (narasta i gaśnie płynnie, bez mrugania)
});

/** Wagi luminancji Rec. 709 (te same co LUM w grafach Słońca). */
export const LUM709 = Object.freeze([0.2126, 0.7152, 0.0722]);

const nasyc = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = nasyc((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Wygląd tarczy dla widoku (port `starAppearance` wzorca): `promienKatowy` [rad] prawdziwej tarczy, `katPiksela` [rad / px].
 * Zwraca { promienRys [rad] (≥ minPx px), energia (≤ 1 — tarcza powiększona do minimum świeci słabiej, suma światła
 * ta sama), jasnosc (HDR środka, po energii), barwa [3] (szczyt 1), px (promień rysowany w px), duza (0–1) }.
 * `barwa` — klucz `BARWY_SLONCA` (spoza listy — dzisiejsza). LUMINANCJA barwy (Rec. 709) = luminancja barwy dzisiejszej
 * tego samego rozmiaru: cieplejsza barwa przesuwa odcień, nie przyciemnia tarczy (bez tego luminancja spadała o ~11%
 * — cieplejsza — i ~24% — pomarańczowa; bloom, korona i sonda liczą z tej samej radiancji). Najjaśniejszy kanał (czerwień)
 * bywa więc > 1; dzisiejsza — mnożnik dokładnie 1, liczby bez zmian.
 */
export function wygladSlonca(promienKatowy, katPiksela, out = { promienRys: 0, energia: 1, jasnosc: 0, barwa: [1, 1, 1], px: 0, duza: 0 }, barwa = 'dzisiejsza') {
  const T = SLONCE_TUNE;
  const r = Math.max(1e-6, Math.min(1.4, promienKatowy));
  const pa = Math.max(1e-7, katPiksela);
  const rys = Math.max(r, pa * T.minPx);
  const energia = (r / rys) * (r / rys);
  const pow = Math.pow(T.promienWzorca / r, T.jasnoscWykladnik);
  const pow2 = T.jasnoscWzorca * pow;
  const jasnosc = Math.min(T.jasnoscMax, Math.max(T.jasnoscMin, pow2)) * energia;
  const duza = nasyc((r - 0.007) / 0.03);
  const B = BARWY_SLONCA[barwa] || BARWY_SLONCA.dzisiejsza, D = BARWY_SLONCA.dzisiejsza;
  const b = B.baza, k = 1 + B.glebia * duza, kd = 1 + D.glebia * duza;
  const r0 = Math.pow(b[0], k), g0 = Math.pow(b[1], k), b0 = Math.pow(b[2], k);
  const lumD = LUM709[0] * Math.pow(D.baza[0], kd) + LUM709[1] * Math.pow(D.baza[1], kd) + LUM709[2] * Math.pow(D.baza[2], kd);
  const lum = LUM709[0] * r0 + LUM709[1] * g0 + LUM709[2] * b0;
  const norm = B === D ? 1 : lumD / lum;
  out.barwa[0] = r0 * norm; out.barwa[1] = g0 * norm; out.barwa[2] = b0 * norm;
  out.promienRys = rys; out.energia = energia; out.jasnosc = jasnosc; out.px = rys / pa; out.duza = duza;
  return out;
}

/**
 * SIŁA BLASKU — czysta funkcja rozmiaru kątowego i widoczności (test: monotoniczna w obu, z sufitem). `promienKatowy`
 * [rad], `widocznosc` 0–1 (sonda zasłonięcia; Core3D podaje 1, a shader mnoży przez odczyt sondy — wynik jest liniowy
 * w widoczności, więc to ta sama liczba), `poziom` — klucz `POZIOMY_BLASKU`, `krawedz` 0–1 (wygaszenie za kadrem).
 * Zwraca { blask, welon } (out).
 */
export function silaBlasku(promienKatowy, widocznosc = 1, poziom = 'sredni', krawedz = 1, out = { blask: 0, welon: 0 }) {
  const T = SLONCE_TUNE;
  const P = POZIOMY_BLASKU[poziom] || POZIOMY_BLASKU.sredni;
  const r = Math.max(0, Number(promienKatowy) || 0);
  const v = nasyc(Number(widocznosc) || 0) * nasyc(Number(krawedz) || 0);
  const rozmiar = Math.min(T.blaskRozmiarMax, Math.max(T.blaskRozmiarMin, Math.pow(Math.max(r, 1e-9) / T.promienWzorca, 0.3)));
  out.blask = Math.min(T.blaskSufit, rozmiar * P.blask) * v;
  out.welon = Math.min(T.welonSufit, T.welonSila * smooth(T.welonOd, T.welonDo, r) * P.welon) * v;
  return out;
}

/** Wygaszenie blasku za krawędzią kadru: odstęp brzegu tarczy od kadru (pół wysokości kadru) → 1 … 0. */
export function krawedzBlasku(x, y, promien, aspekt) {
  const ox = Math.max(Math.abs(x) - aspekt, 0), oy = Math.max(Math.abs(y) - 1, 0);
  const za = Math.sqrt(ox * ox + oy * oy) - promien;
  return 1 - smooth(0, SLONCE_TUNE.blaskKrawedz, za);
}

/** Pociemnienie brzegowe wzorca (`starlimb`): 1 − (0,50; 0,62; 0,78) · (1 − μ^0,8) — lustro CPU grafu. */
export function pociemnienieBrzegu(mu, out = [0, 0, 0]) {
  const m = 1 - Math.pow(Math.max(mu, 1e-6), 0.8);
  out[0] = 1 - 0.5 * m; out[1] = 1 - 0.62 * m; out[2] = 1 - 0.78 * m;
  return out;
}

/** Najdalej od osi, jak daleko rzutowany jest środek tarczy [rad] — dalej perspektywa rozjeżdża rzut (tg → ∞). */
export const KAT_SRODKA_MAX = 1.48;

/**
 * RZUT TARCZY NA KADR z KĄTÓW (nie z promienia ekranowego na osi): `px, py, pz` — środek Słońca w osiach kamery (prawo,
 * góra, przód; pz > 0 przed kamerą), `kat` — promień kątowy rysowanej tarczy [rad], `th` — tg(pół FOV w pionie),
 * `aspekt` — szer. / wys. Kąt środka od osi θc, najbliższy brzeg θn = θc − kat. Na kadrze (pół wysokości, y w górę):
 * środek w kierunku (px, py) w odległości tg(min(θc, KAT_SRODKA_MAX)) / th, promień = ta odległość − tg(θn) / th
 * (koło styczne do prawdziwego najbliższego brzegu — duża tarcza ze środkiem daleko poza kadrem wchodzi w kadr
 * brzegiem), wygaszenie z odstępu NAJBLIŻSZEGO punktu brzegu od kadru (`krawedzBlasku`). Brzeg za płaszczyzną boczną
 * (θn ≥ KAT_SRODKA_MAX) — poza kadrem. Zwraca out { x, y, R, kraw, katSrodka, katBrzegu }.
 */
export function rzutTarczy(px, py, pz, kat, th, aspekt, out = { x: 0, y: 0, R: 0, kraw: 0, katSrodka: 0, katBrzegu: 0 }) {
  const lat = Math.sqrt(px * px + py * py);
  const katSrodka = Math.atan2(lat, pz);
  const katBrzegu = katSrodka - kat;
  out.katSrodka = katSrodka; out.katBrzegu = katBrzegu;
  out.x = 0; out.y = 0; out.R = 0; out.kraw = 0;
  if (!(katBrzegu < KAT_SRODKA_MAX) || !(th > 0)) return out;
  const ux = lat > 1e-12 ? px / lat : 0, uy = lat > 1e-12 ? py / lat : 0;
  const rc = Math.tan(Math.min(katSrodka, KAT_SRODKA_MAX)) / th;
  const rn = Math.tan(katBrzegu) / th;            // ujemny — oś kadru wewnątrz tarczy
  out.x = ux * rc; out.y = uy * rc;
  out.R = Math.max(rc - rn, 1e-6);
  const l = Math.max(rn, 0);                       // najbliższy punkt brzegu (środek kadru, gdy oś w tarczy)
  out.kraw = krawedzBlasku(ux * l, uy * l, 0, aspekt);
  return out;
}

/**
 * SMUGI SŁOŃCA („god rays”, `smugiSlonca.js`): siła jasnych snopów i ciemnych klinów na poziom przełącznika.
 * `jasne` — [HDR] snop przy brzegu tarczy (× barwa Słońca), `ciemne` — 0–1, ile poświaty blasku gasi zasłonięty promień.
 */
export const POZIOMY_SMUG = Object.freeze({
  wylaczone: Object.freeze({ jasne: 0, ciemne: 0, wylanianie: 0 }),
  subtelne: Object.freeze({ jasne: 0.3, ciemne: 0.65, wylanianie: 0 }),
  // `wylanianie` — [HDR] PROMIENIE WYŁANIANIA (wachlarz smug z widocznej części źródła przy częściowej zasłonie, runda 5;
  // decyzja sesji prowadzącej 2026-12-15: tylko „mocne”, „subtelne” zostaje uczciwe)
  mocne: Object.freeze({ jasne: 0.7, ciemne: 0.92, wylanianie: 0.5 })
});

/** Nastawy smug (liczby dobrane na zrzutach — `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`). */
export const SMUGI_TUNE = Object.freeze({
  rozmiarOd: 0.55, rozmiarDo: 1.3,   // [pół wysokości kadru] promień rzutu tarczy, przy którym smugi gasną (tarcza zalewa kadr)
  mala: 0.04, duza: 0.4,             // [pół wysokości kadru] promień rzutu „małej” (×10 z Ziemi) i „dużej” (×1) tarczy
  jasneMala: 0.65, jasneDuza: 0.4,   // zasięg jasnych snopów od brzegu tarczy (e-krotny zanik, pół wysokości kadru)
  klinyMala: 0.4, klinyDuza: 0.55,   // zasięg kontrastu ciemnych klinów (gasną w poświacie, nie na gwiazdach)
  wylanianie: 1.0,                   // wzmocnienie snopów przy częściowym zasłonięciu (× 4z(1 − z), z — zasłonięta część)
  // ŹRÓDŁO SMUG = tarcza + poświata wokół niej (maska biegunowa poza tarczę): waga poświaty na jednostkę promienia
  // e^(−odl. od brzegu / zasięg), z oknem do zera na `poswiataOkno` zasięgów; `poswiataWaga` — cała poświata wobec
  // całego promienia tarczy (1 = tyle samo)
  poswiataZasieg: 0.12,              // [pół wysokości kadru]
  poswiataWaga: 1.0,
  poswiataOkno: 5,
  // PROMIENIE WYŁANIANIA (`promienWylaniaCpu`): siła kierunku e^(−odl. pierwszej pustki od brzegu tarczy / `wylStart`)
  // — źródło tuż za krawędzią zasłony = mocny promień, głęboko = słaby; po promieniu e^(−s / `wylZanik`) i do zera
  // w [`wylKoniecOd`, `wylKoniecDo`] [pół wysokości kadru]
  wylStart: 0.02,
  wylZanik: 0.22,
  wylKoniecOd: 0.35, wylKoniecDo: 0.7
});

/**
 * Poświata źródła smug dla promienia rzutu tarczy `R` [pół wysokości kadru] — czyste. Zwraca out { zasieg [pół wys.],
 * waga, rhoKoniec — koniec maski biegunowej w promieniach tarczy (dalej poświata ma wagę 0, N stałe) }.
 */
export function poswiataSmug(R, out = { zasieg: 0, waga: 0, rhoKoniec: 0 }) {
  const T = SMUGI_TUNE;
  const r = Math.max(Number(R) || 0, 1e-5);
  out.zasieg = T.poswiataZasieg;
  out.waga = T.poswiataWaga;
  out.rhoKoniec = Math.min(Math.max(1 + T.poswiataOkno * T.poswiataZasieg / r, 1.6), 4000);
  return out;
}

/**
 * Waga źródła na jednostkę promienia [promienie tarczy] w odległości ρ od środka: w tarczy 1, poza nią poświata
 * waga · (R / zasięg) · e^(−re / zasięg) · okno, re = (ρ − 1) · R [pół wysokości kadru] — całka poświaty = waga.
 * Lustro CPU wzoru kernela maski (`smugiSlonca.js`).
 */
export function wagaZrodla(rho, R, zasieg = SMUGI_TUNE.poswiataZasieg, waga = SMUGI_TUNE.poswiataWaga) {
  if (rho <= 1) return 1;
  const re = (rho - 1) * R;
  const o = SMUGI_TUNE.poswiataOkno * zasieg;
  const okno = 1 - smooth(o * 0.6, o, re);
  return waga * (R / zasieg) * Math.exp(-re / zasieg) * okno;
}

/** Kształt smug dla promienia rzutu tarczy `R` [pół wysokości kadru] — czysty. Zwraca out { jasne, kliny, wylanianie }. */
export function ksztaltSmug(R, out = { jasne: 0, kliny: 0, wylanianie: 0 }) {
  const T = SMUGI_TUNE;
  const t = smooth(T.mala, T.duza, Math.max(0, Number(R) || 0));
  out.jasne = T.jasneMala + (T.jasneDuza - T.jasneMala) * t;
  out.kliny = T.klinyMala + (T.klinyDuza - T.klinyMala) * t;
  out.wylanianie = T.wylanianie;
  return out;
}

/**
 * SIŁA SMUG — czysta: poziom przełącznika, promień rzutu tarczy `R` [pół wysokości kadru], wygaszenie za kadrem `kraw`
 * (jak blask). Duża tarcza zalewająca kadr — gaśnie płynnie. Zwraca out { jasne, ciemne }.
 */
export function silaSmug(poziom, R, kraw = 1, out = { jasne: 0, ciemne: 0, wylanianie: 0 }) {
  const P = POZIOMY_SMUG[poziom] || POZIOMY_SMUG.wylaczone;
  const T = SMUGI_TUNE;
  const k = nasyc(Number(kraw) || 0) * (1 - smooth(T.rozmiarOd, T.rozmiarDo, Math.max(0, Number(R) || 0)));
  out.jasne = P.jasne * k;
  out.ciemne = P.ciemne * k;
  out.wylanianie = (P.wylanianie || 0) * k;
  return out;
}

/**
 * PROMIENIE WYŁANIANIA — lustro CPU kierunku (kernel sumy, `smugiSlonca.js`): `rho0` — pierwsza pustka na promieniu
 * [promienie tarczy] (null / < 0 — w zasięgu poświaty z tego kierunku źródła nie widać), `R` — promień rzutu tarczy [pół
 * wysokości kadru]. Siła 0–1: 1, gdy tarcza widoczna wzdłuż kierunku albo pustka tuż za brzegiem, maleje z głębokością.
 */
export function silaKierunkuWylania(rho0, R, start = SMUGI_TUNE.wylStart) {
  if (rho0 == null || !(rho0 >= 0)) return 0;
  return Math.exp(-Math.max(rho0 - 1, 0) * Math.max(R, 0) / Math.max(start, 1e-4));
}

/** Obecność promieni wyłaniania z zasłoniętej części źródła `z` (stan smug): 0 bez zasłon i gdy nic nie widać. */
export function obecnoscWylania(z) {
  const zz = nasyc(z);
  return smooth(0.02, 0.12, zz) * (1 + 4 * zz * (1 - zz)) * smooth(0, 0.2, 1 - zz);
}

/** Profil promienia wyłaniania wzdłuż promienia: `s` — odległość od startu [pół wysokości kadru]. */
export function profilWylania(s) {
  const T = SMUGI_TUNE;
  if (!(s > 0)) return 0;
  return smooth(0, 0.008, s) * Math.exp(-s / T.wylZanik) * (1 - smooth(T.wylKoniecOd, T.wylKoniecDo, s));
}

