// BARWY FRAKCJI — interfejs jest jeden, frakcje różni tylko kolor. Wzorcem jest Mars: kod i style są pisane jego barwami, a zestaw frakcji zamienia
// każdą z nich na swoją, zachowując jasność, więc napisy i pasy są tak samo czytelne. Znaki stron (wróg, swój, neutralny), klasy broni i złote łuki
// namierzonego celu są wspólne dla wszystkich frakcji i przez zamianę nie przechodzą.

// ---- OKLCH: jasność, nasycenie i odcień takie, jak widzi je oko
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
function naOklch([r, g, b]) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255); const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B2 = .0259040371 * l + .7827717662 * m - .808675766 * s; return [L, Math.hypot(A, B2), (Math.atan2(B2, A) * 180 / Math.PI + 360) % 360];
}
function zOklch(L, C, H) {
  const licz = (c) => { const a = c * Math.cos(H * Math.PI / 180), b = c * Math.sin(H * Math.PI / 180), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
  let k = licz(C); for (let i = 0; i < 24 && k.some((v) => v < -.0005 || v > 1.0005); i++) k = licz(C *= .94);   // barwa spoza ekranu traci nasycenie, nie jasność
  return k.map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))));
}

/** Terra Nova: granat munduru, krawędzie w kości słoniowej, złoto tam, gdzie Mars świeci pomarańczem, błękitna tarcza. */
const TERRA_NOVA = {
  dokladnie: {
    // złoto: guziki, broń w ręce, wybrane rzeczy
    'ff952f': 'ffdb85', 'ee5c0c': 'e9a63a', 'ff8f2c': 'ffd980', 'ef5f0e': 'e6a236', 'ffa04a': 'ffe49c', 'f0630f': 'e6a236', 'ff7d1f': 'f6b944', 'ffb55e': 'ffd27a', 'c24a0c': 'b9802a',
    // krawędzie: kość słoniowa zamiast jasnego karmazynu
    'c93a55': 'cdbf9f', 'c2324c': 'd6c9aa', 'a83249': '9d9684', 'a02239': '4f7ba6',
    // gorzej / lepiej w porównaniach
    'ff8a33': 'ff9a6e', 'ffe0b8': 'fff3d6',
    // tarcza
    'ff47a3': '7cc8ff', 'ff7fc0': 'a6dcff', '6b1638': '1e3d63'
  },
  zamien(L, C, H) {
    if (C < .012) return [L, C < .004 ? C : .02, 255];
    if (H > 330 || H < 34) return L > .7 ? [L, C * .5, 245] : [L * 1.04 + .012, Math.min(C * .62, .075), 253];            // karmazyn → granat
    if (H < 100 && C > .1) return [L + (.88 - L) * .4, C * .82, 84];                                                     // żar → złoto
    if (L > .93) return [L, Math.min(C, .022), 88]; return [L + .01, C * .72, 247];                                      // kość zostaje ciepła, pismo pomocnicze chłodne
  }
};
export const ZESTAWY = Object.freeze({ mars: null, tn: TERRA_NOVA });

let zestaw = null; const pamiec = new Map();
const zamiana = (Z, r, g, b) => {
  let P = pamiec.get(Z); if (!P) pamiec.set(Z, P = new Map()); const k = r << 16 | g << 8 | b; let w = P.get(k);
  if (!w) { const h = k.toString(16).padStart(6, '0'), d = Z.dokladnie[h]; P.set(k, w = d ? [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)) : zOklch(...Z.zamien(...naOklch([r, g, b])))); } return w;
};
const hex = (w) => `#${w.map((v) => v.toString(16).padStart(2, '0')).join('')}`, WZOR = /#[0-9a-fA-F]{6}(?![0-9a-fA-F])|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([^)]+))?\)/g;
const wBarwach = (Z, t) => t.replace(WZOR, (c, r, g, b, a) => { if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return hex(zamiana(Z, n >> 16, n >> 8 & 255, n & 255)); } const w = zamiana(Z, +r, +g, +b); return a === undefined ? `rgb(${w})` : `rgba(${w},${a})`; });

/** Zestaw, w którym rysuje się teraz interfejs: woła go ekran przed każdym rysunkiem, bo na stronie może stać kilka frakcji. */
export const ustawBarwy = (id) => { zestaw = ZESTAWY[id] ?? null; scena = SCENA[id] ? id : 'mars'; };
/** Barwa Marsa → barwa bieżącej frakcji (kanwa). Przyjmuje `#rrggbb` i `rgba(…)`. */
export const C = (barwa) => (zestaw ? wBarwach(zestaw, barwa) : barwa);
/** Światło i tło scen 3D: zbrojownia (środek i brzeg tła, światło boczne i od spodu, obręcz wybranego gniazda), ikony broni (cień i światło boczne) i mgławica na mapie. */
const SCENA = {
  mars: { id: 'mars', tlo: [[.021, .0066, .0088], [.0024, .0012, .0016]], bok: [0xff6a4a, 1.15], spod: [0xc4d2ee, 1.7], wybrana: '#ff6a10', ikona: [0x402028, 0xff7a4a, 2.4], mgla: [.016, .011, .014] },
  tn: { id: 'tn', tlo: [[.0088, .0166, .0305], [.0011, .0018, .0031]], bok: [0x86b4ff, 1.35], spod: [0xffe2b4, 1.5], wybrana: '#ffb21a', ikona: [0x1e2c44, 0x8db8ff, 1.9], mgla: [.0085, .0125, .0205] }
};
let scena = 'mars';
export const scena3d = () => SCENA[scena];
/** Cały arkusz stylów w barwach frakcji. */
export const przebarw = (css, id) => (ZESTAWY[id] ? wBarwach(ZESTAWY[id], css) : css);
