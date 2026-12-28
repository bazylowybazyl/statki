// ============================================================
// NOWA GRA — BARWY FRAKCJI (moduł czysty). Interfejs jest JEDEN, frakcje różni tylko kolor (decyzja użytkownika
// 2026-12-25: „to co bedzie roznilo frakcje to kolor interfejsu a nie caly interfejs”). Zestaw idzie za okrętem gracza.
//
// Wzorcem jest Mars: kod i arkusze stylów są pisane jego barwami, a zestaw frakcji zamienia każdą z nich na swoją,
// zachowując jasność — napisy i pasy są w każdej frakcji tak samo czytelne. Nowa frakcja = nowy wpis w `ZESTAWY` i `SCENY`.
// Przez zamianę NIE przechodzi to, co ma znaczyć to samo na każdym okręcie: znaki stron (wróg czerwony, swój zielony,
// neutralny niebieski), klasy broni, złote łuki namierzonego celu.
//
// Kanwa: `C('#ff7d1f')` albo `B.zar`; tekst barwy musi być STAŁY (wynik jest pamiętany) — zmienną przezroczystość daje
// `globalAlpha`. Arkusz stylów: `przebarw(css)` raz, przy budowie elementu.
// ============================================================

// ---- OKLCH: jasność, nasycenie i odcień takie, jak widzi je oko
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function naOklch(r, g, b) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, D = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.sqrt(A * A + D * D), (Math.atan2(D, A) * 180 / Math.PI + 360) % 360];
}

function zOklch(L, nasycenie, H) {
  const licz = (c) => {
    const a = c * Math.cos(H * Math.PI / 180), b = c * Math.sin(H * Math.PI / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  let c = nasycenie, k = licz(c);
  for (let i = 0; i < 24 && k.some((v) => v < -0.0005 || v > 1.0005); i++) k = licz(c *= 0.94);   // barwa spoza ekranu traci nasycenie, nie jasność
  return k.map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))));
}

/** Terra Nova: granat munduru, krawędzie w kości słoniowej, złoto tam, gdzie Mars świeci pomarańczem, błękitna tarcza (jak pole okrętów w grze). */
const TERRA_NOVA = Object.freeze({
  dokladnie: Object.freeze({
    // złoto: guziki, broń w ręce, wybrane rzeczy
    'ff952f': 'ffdb85', 'ee5c0c': 'e9a63a', 'ff8f2c': 'ffd980', 'ef5f0e': 'e6a236', 'ffa04a': 'ffe49c', 'f0630f': 'e6a236', 'ff7d1f': 'f6b944', 'ffb55e': 'ffd27a', 'c24a0c': 'b9802a',
    // krawędzie: kość słoniowa zamiast jasnego karmazynu
    'c93a55': 'cdbf9f', 'c2324c': 'd6c9aa', 'a83249': '9d9684', 'a02239': '4f7ba6',
    // gorzej / lepiej w porównaniach
    'ff8a33': 'ff9a6e', 'ffe0b8': 'fff3d6',
    // tarcza
    'ff47a3': '7cc8ff', 'ff7fc0': 'a6dcff', '6b1638': '1e3d63'
  }),
  /** Pozostałe barwy Marsa (OKLCH) → barwy frakcji. */
  zamien(L, c, H) {
    if (c < 0.012) return [L, c < 0.004 ? c : 0.02, 255];
    if (H > 330 || H < 34) return L > 0.7 ? [L, c * 0.5, 245] : [L * 1.04 + 0.012, Math.min(c * 0.62, 0.075), 253];   // karmazyn → granat
    if (H < 100 && c > 0.1) return [L + (0.88 - L) * 0.4, c * 0.82, 84];                                                // żar → złoto
    if (L > 0.93) return [L, Math.min(c, 0.022), 88];                                                                    // kość zostaje ciepła
    return [L + 0.01, c * 0.72, 247];                                                                                    // pismo pomocnicze chłodne
  }
});

/** Złomiarze: grafit i stal, żółć ostrzegawcza na klawiszach i aktywnych układach. */
const ZLOMIARZE = Object.freeze({
  dokladnie: Object.freeze({
    'ff952f': 'ffd365', 'ee5c0c': 'e0a31f', 'ff8f2c': 'ffd365', 'ef5f0e': 'e0a31f', 'ff9a3c': 'ffbf32',
    'ff7d1f': 'e0a31f', 'ffb55e': 'ffcf66', 'c24a0c': 'ab7717', 'c93a55': 'a2aab0', 'a02239': '636a70',
    'ff47a3': '65d6d4', 'ff7fc0': '9aeae8', '6b1638': '234c54'
  }),
  zamien(L, c, H) {
    if (H >= 34 && H < 100 && c > 0.1) return [L + (0.82 - L) * 0.25, c, 81];
    return [L, Math.min(c * 0.25, 0.014), 245];
  }
});

/** Frakcja → zamiana barw (null: barwy wzorca). */
export const ZESTAWY = Object.freeze({ mars: null, tn: TERRA_NOVA, zlomiarze: ZLOMIARZE });

/** Światło i tło scen 3D interfejsu: zbrojownia (środek i brzeg tła, światło boczne i od spodu, obręcz wybranego gniazda), ikony broni (cień, światło boczne), mgławica mapy. */
const SCENY = Object.freeze({
  mars: Object.freeze({ id: 'mars', tlo: [[0.021, 0.0066, 0.0088], [0.0024, 0.0012, 0.0016]], bok: [0xff6a4a, 1.15], spod: [0xc4d2ee, 1.7], wybrana: '#ff6a10', ikona: [0x402028, 0xff7a4a, 2.4], mgla: [0.016, 0.011, 0.014] }),
  tn: Object.freeze({ id: 'tn', tlo: [[0.0088, 0.0166, 0.0305], [0.0011, 0.0018, 0.0031]], bok: [0x86b4ff, 1.35], spod: [0xffe2b4, 1.5], wybrana: '#ffb21a', ikona: [0x1e2c44, 0x8db8ff, 1.9], mgla: [0.0085, 0.0125, 0.0205] }),
  zlomiarze: Object.freeze({ id: 'zlomiarze', tlo: [[0.017, 0.019, 0.021], [0.0015, 0.0017, 0.0019]], bok: [0xffc64a, 1.2], spod: [0xd6e3f0, 1.5], wybrana: '#e0a31f', ikona: [0x282b30, 0xffc64a, 2], mgla: [0.015, 0.014, 0.012] })
});

/** Frakcja okrętu gracza wyznacza barwy interfejsu i skład rezerwy pod G. */
export const barwyOkretu = (model) => (model?.mars ? 'mars' : model?.zlomiarze ? 'zlomiarze' : 'tn');

let id = 'mars', zestaw = null, pamiec = new Map();
const PAMIECI = new Map();
const WZOR = /#[0-9a-fA-F]{6}(?![0-9a-fA-F])|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([^)]+))?\)/g;

function zamiana(r, g, b) {
  const h = (r << 16 | g << 8 | b).toString(16).padStart(6, '0'), d = zestaw.dokladnie[h];
  return d ? [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)) : zOklch(...zestaw.zamien(...naOklch(r, g, b)));
}
const wBarwach = (tekst) => tekst.replace(WZOR, (c, r, g, b, a) => {
  if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return `#${zamiana(n >> 16, n >> 8 & 255, n & 255).map((v) => v.toString(16).padStart(2, '0')).join('')}`; }
  const w = zamiana(+r, +g, +b);
  return a === undefined ? `rgb(${w})` : `rgba(${w},${a})`;
});

/** Zestaw frakcji dla całego interfejsu (raz, przy starcie i po zmianie okrętu gracza). Nieznany → wzorzec. */
export function ustawBarwy(nowy) {
  id = nowy in ZESTAWY ? nowy : 'mars'; zestaw = ZESTAWY[id];
  pamiec = PAMIECI.get(id) ?? new Map(); PAMIECI.set(id, pamiec);
  return id;
}
export const biezaceBarwy = () => id;
export const scena3d = () => SCENY[id];
/** Barwa wzorca (`#rrggbb` albo `rgba(…)`, tekst stały) → barwa frakcji. */
export function C(barwa) {
  if (!zestaw) return barwa;
  let w = pamiec.get(barwa);
  if (w === undefined) pamiec.set(barwa, w = wBarwach(barwa));
  return w;
}
/** Arkusz stylów w barwach frakcji. */
export const przebarw = (css) => (zestaw ? wBarwach(css) : css);

/** Barwy interfejsu z nazwy (liczone w chwili użycia, więc zawsze w bieżącej frakcji). */
export const B = Object.freeze({
  get czern() { return C('#0a0305'); }, get masa() { return C('#1b070c'); }, get ciemny() { return C('#3b0812'); }, get karmazyn() { return C('#741023'); }, get rant() { return C('#a02239'); },
  get zar() { return C('#ff7d1f'); }, get plomien() { return C('#ffb55e'); }, get tarcza() { return C('#ff47a3'); },
  get kosc() { return C('#fff0e6'); }, get popiol() { return C('#c9aea4'); }, get cien() { return C('#8d6a63'); }, get drugi() { return C('#e6cbc0'); }, get naZarze() { return C('#160408'); }
});
/** Strony konfliktu — wspólne dla wszystkich frakcji. */
export const STRONA = Object.freeze({ wrog: '#ff5145', swoj: '#4fdc8c', neutralny: '#62b2ff', wrak: '#c9c3b5' });
export const STRONA_N = Object.freeze({ wrog: 'Wróg', swoj: 'Swój', neutralny: 'Neutralny', wrak: 'Wrak' });
export const TARCZA_ZNAKU = '#55bfff';
/** Złote łuki namierzonego celu i klasy broni — wspólne. */
export const ZLOTO = '#ffb84a';
export const BARWA_KLASY = Object.freeze({ main: '#ffb55e', special: '#ff5fae', missile: '#fff0e6', aux: '#8fd0dc' });
/** Ciemna obwódka każdego znaku i napisu nad obrazem gry. */
export const OBW = 'rgba(8,2,4,.9)';
