// PROMIENIE WYBUCHU REAKTORA („god rays”) — poziomy, strojenie i CZYSTE rachunki (bez three i strony). Obraz i opis techniki:
// `promienie.tsl.js`; znacznik „przed / za wybuchem” w alfie sceny: `PRZESUNIECIE_WYBUCHU` (`src/3d/slonce/slonceWybory.js`).
// Słowa użytkownika 2026-12-16: „wybuch powinien oświetlać tak jak słońce — robić raysy”.

/** Poziomy przełącznika „Promienie wybuchu”: `jasne` — jasność mgiełki [HDR] w pełni błysku, `ciemne` — ile zalania gasi cień. */
export const POZIOMY_PROMIENI = Object.freeze({
  wylaczone: Object.freeze({ jasne: 0, ciemne: 0 }),
  zwykle: Object.freeze({ jasne: 0.55, ciemne: 0.6 }),
  mocne: Object.freeze({ jasne: 1, ciemne: 0.78 })
});

export const PROMIENIE_TUNE = Object.freeze({
  koniec: 9,                       // zasięg mgiełki, maski i kwadu znacznika [L]
  koniecOd: 0.6,                   // od tego ułamka zasięgu mgiełka domyka się do zera
  rdzen: 0.22, rdzenUdzial: 0.3,   // jaśniejszy rdzeń mgiełki: ułamek zasięgu i udział
  naZaslonie: 0.4,                 // ile cienia bierze zalanie NAD samą zasłoną (ośrodek przed nią też stoi w jej cieniu)
  wZrodle: 0.35,                   // mgiełka nad samym źródłem (przed nim też jest ośrodek)
  // PÓŁCIEŃ z odległości od zasłony [L]: ostro — ±1° — ±6° (źródło jest rozległe, cień rozmywa się w mgiełce)
  polcienOd: 0.08, polcienSrodekDo: 0.5, polcienSzerokiOd: 0.8, polcienSzerokiDo: 3.2,
  przejscie: 0.25,                 // [s] zmiana źródła: dotychczasowe gaśnie tyle, nowe tyle narasta
  kadrOd: 0.2, kadrDo: 1.6,        // [pół wysokości kadru] źródło za krawędzią kadru gaśnie w tych granicach
  duzeOd: 1.4, duzeDo: 3.2         // [pół wysokości kadru] promień źródła zalewającego kadr
});

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Zgłoszenie klatki dla Core3D (`Core3D.promienieWybuchu`): liczby świata sceny w double, długości w L. */
export const zgloszeniePromieni = () => ({
  on: false, x: 0, y: 0, z: 0, L: 1,
  jasne: 0, ciemne: 0,             // po poziomie, czasie i przejściu
  R: 0, zasieg: 1,                 // promień źródła i e-krotny zasięg mgiełki [L]
  barwa: [1, 1, 1], ref: 1,        // barwa mgiełki (szczyt 1), jasność [HDR], od której punkt źródła liczy się w pełni
  zal: [0, 0, 1, 0, 1]             // zalanie w scenie: A, moc rdzenia, promień rdzenia, biel, promień bieli (wiersze slotu 2 i 3)
});

/**
 * WYBÓR ŹRÓDŁA bez skoku: jedno naraz. `S` — { klucz, sila }, `najlepszy` — klucz najmocniejszego wybuchu (−1 — brak),
 * `dt` [s]. Pierwszy wybuch od razu (jego siła i tak rośnie od zera), zmiana: gaśnie i dopiero wtedy następny narasta.
 */
export function przejscieZrodla(S, najlepszy, dt, zyje = true) {
  const k = dt / PROMIENIE_TUNE.przejscie;
  if (najlepszy < 0) { S.klucz = -1; S.sila = 0; return S; }
  if (S.klucz < 0) { S.klucz = najlepszy; S.sila = 1; return S; }
  if (!zyje) { S.klucz = najlepszy; S.sila = 0; }
  if (S.klucz === najlepszy) S.sila = Math.min(1, S.sila + k);
  else { S.sila -= k; if (S.sila <= 0) { S.klucz = najlepszy; S.sila = 0; } }
  return S;
}

/**
 * RZUT ŹRÓDŁA: `px, py, pz` — środek w osiach kamery (prawo, góra, przód), `th` — tg pół FOV, `aspekt`. Zwraca out
 * { x, y — pół wysokości kadru, y w górę; l — długość okrętu L na ekranie; R — promień źródła; kraw — wygaszenie 0–1 }.
 */
export function rzutZrodla(px, py, pz, L, R, th, aspekt, out) {
  out.x = 0; out.y = 0; out.l = 0; out.R = 0; out.kraw = 0;
  if (!(pz > 0.12 * L) || !(th > 0)) return out;
  const T = PROMIENIE_TUNE, k = 1 / (pz * th);
  out.x = px * k; out.y = py * k; out.l = L * k; out.R = Math.max(R * L * k, 2e-4);
  const ox = Math.max(Math.abs(out.x) - aspekt, 0), oy = Math.max(Math.abs(out.y) - 1, 0);
  out.kraw = (1 - smooth(T.kadrOd, T.kadrDo, Math.sqrt(ox * ox + oy * oy))) * (1 - smooth(T.duzeOd, T.duzeDo, out.R));
  return out;
}

/** Profil mgiełki (lustro „uber”): `re` — odległość od brzegu źródła [L], `zasieg` [L], `r` — od środka [L]. */
export function mgielkaWybuchu(re, zasieg, r) {
  const T = PROMIENIE_TUNE, x = Math.max(re, 0) / zasieg;
  return ((1 - T.rdzenUdzial) * Math.exp(-x) + T.rdzenUdzial * Math.exp(-x / T.rdzen)) * (1 - smooth(T.koniecOd * T.koniec, T.koniec, r));
}
