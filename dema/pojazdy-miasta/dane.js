// dema/pojazdy-miasta/dane.js
//
// POJAZDY MIASTA — umowa danych: rekord egzemplarza, bity świateł, lakiery, tabele materiałów i świateł. Czysty JS (bez
// three i DOM): czyta go moduł obrazu, ruch na ulicach i testy. Kolejność materiałów i świateł = `siatka.py` generatora
// (manifest `modele/pojazdy.json` niesie te same listy; zgodność pilnuje `tests/pojazdyMiasta.test.mjs`).

/** Rekord egzemplarza: 16 liczb float32 (4 × vec4 w buforze storage). Położenia w metrach miasta (x wschód, y północ, z góra). */
export const REKORD = 16;
export const R = Object.freeze({
  x: 0, y: 1, z: 2, kurs: 3,                    // jeżdżące: punkt na jezdni pod środkiem; kurs [rad] od +X przeciwnie do zegara
  pochylenie: 4, przechyl: 5,                   // [rad] nos w górę; lewa strona w górę (skręt w prawo = dodatni przechył w locie)
  obrot: 6,                                     // jeżdżące: przebyta droga [m] (koła), latające: kąt wirników [rad]
  skret: 7,                                     // jeżdżące: skręt kół [rad]; latające: wysokość nad gruntem [m] (cień); roboty: numer ruchu
  lakier: 8, dach: 9,                           // barwy sRGB zapakowane w liczbę 0xRRGGBB
  swiatla: 10,                                  // suma bitów SW
  latarnia: 11,                                 // światło ulicy w tym miejscu nocą 0…1
  ciag: 12, wychyl: 13,                         // latające: moc napędu 0…1, pochylenie gondoli [rad]; straż: `wychyl` to kąt działka [rad] od przodu wozu, przeciwnie do zegara; roboty: ile już nowego ruchu 0…1, poprzedni ruch + faza 0…0,999 (`ruchIFaza`)
  ziarno: 14, model: 15                         // 0…1 (faza migania, brud); numer modelu w manifeście
});

/** Czwarta liczba normalnej (Int16): światło otoczenia w 128 stopniach razy 256 i poświata od własnych pasów światła, pierwiastkiem, do `POSWIATA`. */
export const POSWIATA = 0.5;
export const pakujJasnosc = (ao, swieci = 0) => Math.round(Math.max(0, Math.min(1, ao)) * 127) * 256 + Math.round(Math.sqrt(Math.max(0, Math.min(1, swieci / POSWIATA))) * 255);

/** Pole `wychyl` robota: poprzedni ruch i faza 0…1 ruchu, który prowadzi strona. */
export const ruchIFaza = (poprzedni, faza = 0) => poprzedni + Math.max(0, Math.min(0.999, faza));

/** Bity świateł (pole `swiatla`). Roboty w budowlach: `wBudowli` — cień sylwetki sięga najdalej tyle metrów od stóp, ile mówi pole `pochylenie` (z półki nie pada w powietrze); `laduje` — obręcz powoli przygasa i jaśnieje. */
export const SW = Object.freeze({ pozycyjne: 1, glowne: 2, stop: 4, kierL: 8, kierP: 16, sygnal: 32, wnetrze: 64, tablica: 128, cofania: 256, awaryjne: 24, wBudowli: 512, laduje: 1024 });

export const MATERIALY = Object.freeze(['lakier', 'ceramika', 'grafit', 'guma', 'stal', 'zloto', 'szyba', 'szybaPelna', 'polysk', 'czern',
  'skora', 'tapicerka', 'klosz', 'kloszTyl', 'pas', 'odblask', 'dach', 'ekran', 'lopata', 'ogien', 'smuga', 'cialo', 'wlosy', 'tkanina', 'tkaninaDol',
  'pancerz', 'barwny', 'kompozyt', 'chrom', 'mieszek', 'szczotka', 'farba', 'pancerzSzary', 'zlotoPol']);
export const SWIATLA = Object.freeze(['brak', 'dzienne', 'glowne', 'tylne', 'stop', 'kierL', 'kierP', 'sygA', 'sygB', 'wnetrze', 'naped', 'akcent',
  'tablica', 'cofania', 'pulpit', 'nawL', 'nawP', 'strob', 'znak', 'luk', 'zar']);
/** Rodzaj ruchu części (pole `ruch` listy `czesci` manifestu). */
export const RUCH = Object.freeze({ stala: 0, koloPrzod: 1, koloTyl: 2, gondola: 3, wirnik: 4, skret: 5, kosc: 6 });
/** Najwięcej części ruchomych jednego modelu (tabela osi w buforze) i ruchów robota; w tabeli modelu części idą po dwa wektory, za nimi ruchy. */
export const MAKS_CZESCI = 48, MAKS_RUCHOW = 8, KROK_MODELU = MAKS_CZESCI * 2 + MAKS_RUCHOW;

/**
 * Powierzchnie: barwa liniowo, szorstkość, metal, lakier bezbarwny 0…1, krycie, drobny szczegół z bliska 0…1 (otarcia na krawędziach, kurz, nierówny
 * połysk). `lakier`, `ceramika`, `pancerz` i `barwny` biorą barwy egzemplarza.
 */
export const POWIERZCHNIE = Object.freeze({
  lakier: [[1, 1, 1], 0.55, 0.0, 1, 1], ceramika: [[1, 1, 1], 0.5, 0, 1, 1], grafit: [[0.034, 0.037, 0.042], 0.46, 0.1, 0.25, 1], guma: [[0.024, 0.024, 0.026], 0.78, 0, 0, 1],
  stal: [[0.52, 0.54, 0.57], 0.42, 0.62, 0, 1], zloto: [[0.72, 0.48, 0.19], 0.38, 0.95, 0, 1], szyba: [[0.007, 0.021, 0.036], 0.035, 0, 0, 0.60], szybaPelna: [[0.018, 0.034, 0.050], 0.22, 0, 0.7, 1],
  polysk: [[0.009, 0.010, 0.012], 0.14, 0, 1, 1], czern: [[0.005, 0.005, 0.0055], 0.85, 0, 0, 1], skora: [[0.52, 0.45, 0.36], 0.58, 0, 0, 1], tapicerka: [[0.034, 0.036, 0.040], 0.88, 0, 0, 1],
  klosz: [[0.56, 0.60, 0.64], 0.12, 0, 1, 1], kloszTyl: [[0.30, 0.008, 0.007], 0.14, 0, 1, 1], pas: [[0.012, 0.085, 0.42], 0.36, 0, 1, 1], odblask: [[0.80, 0.74, 0.06], 0.42, 0, 0.4, 1],
  dach: [[0.014, 0.018, 0.026], 0.34, 0.0, 1, 1], ekran: [[0.010, 0.014, 0.019], 0.20, 0, 1, 1], lopata: [[0.13, 0.145, 0.165], 0.52, 0.45, 0, 1], ogien: [[0.44, 0.020, 0.012], 0.34, 0, 1, 1], smuga: [[0.15, 0.165, 0.19], 0.95, 0, 0, 1],
  // ludzie: tkanina bierze barwę `lakier`, dół ubrania barwę `dach`, ciało odcień z ziarna
  cialo: [[0.52, 0.31, 0.21], 0.62, 0, 0, 1], wlosy: [[0.045, 0.030, 0.020], 0.70, 0, 0, 1], tkanina: [[1, 1, 1], 0.88, 0, 0, 1], tkaninaDol: [[1, 1, 1], 0.90, 0, 0, 1],
  // roboty: płyty pancerza (barwa `dach`), płyty w barwie zadania (`lakier`), ciemny kompozyt pod nimi, tłoki, gumowe mieszki, szczotkowana stal, farba napisów
  pancerz: [[1, 1, 1], 0.42, 0, 0.75, 1, 1], barwny: [[1, 1, 1], 0.40, 0, 0.8, 1, 1], kompozyt: [[0.040, 0.043, 0.049], 0.56, 0, 0.10, 1, 0.8], chrom: [[0.66, 0.67, 0.69], 0.14, 1, 0, 1, 0.25],
  mieszek: [[0.017, 0.017, 0.019], 0.62, 0, 0, 1, 0.6], szczotka: [[0.46, 0.47, 0.49], 0.26, 1, 0, 1, 0.8], farba: [[0.055, 0.060, 0.068], 0.50, 0, 0.3, 1, 0.7],
  pancerzSzary: [[1, 1, 1], 0.33, 0.78, 0.15, 1, 1],                         // odsłonięty metal: barwa `pancerz` przyciemniona
  zlotoPol: [[1.0, 0.71, 0.27], 0.24, 1, 0, 1, 0.3]                          // polerowane złoto pierścieni i opasek ciężkich mechów
});

/** Światła: barwa liniowo, moc nocą, moc za dnia, moc zgaszonego klosza, sygnał (klucz obliczany w materiale). */
export const EMISJA = Object.freeze({
  dzienne: [[1.0, 0.95, 0.86], 1.65, 0.95, 0.0, 'pozycyjne'], glowne: [[1.0, 0.95, 0.86], 9.0, 2.0, 0.02, 'glowne'], tylne: [[1.0, 0.035, 0.022], 2.0, 0.42, 0.0, 'pozycyjne'],
  stop: [[1.0, 0.030, 0.016], 8.0, 3.0, 0.02, 'stop'], kierL: [[1.0, 0.36, 0.03], 7.0, 4.5, 0.02, 'kierL'], kierP: [[1.0, 0.36, 0.03], 7.0, 4.5, 0.02, 'kierP'],
  sygA: [[0.05, 0.20, 1.0], 20.0, 12.0, 0.10, 'sygA'], sygB: [[1.0, 0.03, 0.03], 20.0, 12.0, 0.10, 'sygB'], wnetrze: [[1.0, 0.80, 0.55], 1.3, 0.0, 0.0, 'wnetrze'], naped: [[0.12, 0.52, 1.0], 3.2, 2.0, 0.0, 'naped'],
  akcent: [[1.0, 0.80, 0.52], 0.85, 0.10, 0.0, 'pozycyjne'], tablica: [[1.0, 0.70, 0.26], 3.4, 1.5, 0.02, 'tablica'], cofania: [[1.0, 0.97, 0.92], 5.0, 2.6, 0.01, 'cofania'], pulpit: [[0.30, 0.70, 1.0], 0.55, 0.14, 0.0, 'pozycyjne'],
  nawL: [[1.0, 0.035, 0.03], 7.0, 3.2, 0.0, 'pozycyjne'], nawP: [[0.03, 1.0, 0.22], 6.0, 3.0, 0.0, 'pozycyjne'], strob: [[1.0, 1.0, 1.0], 20.0, 10.0, 0.0, 'strob'],
  znak: [[0.10, 0.52, 1.0], 4.4, 2.5, 0.0, 'znak'], luk: [[0.62, 0.82, 1.0], 34.0, 26.0, 0.0, 'luk'],
  zar: [[1.0, 0.36, 0.07], 5.0, 4.0, 0.0, 'zar']                             // płynna stal i wymiennik ciepła: świeci zawsze
});

export const rgb = (hex) => (typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex >>> 0);

/** Lakiery miasta z wagami losowania: biele i kamień jak fasady, grafit, akcenty. */
export const LAKIERY = Object.freeze([
  ['Perłowa biel', '#e9e8e3', 18], ['Kość słoniowa', '#d9cfbb', 10], ['Szampan', '#b99a6b', 10], ['Kamień', '#9b958a', 6], ['Grafit', '#59616b', 8], ['Obsydian', '#2c3139', 4],
  ['Nocny granat', '#274a80', 10], ['Błękit szkła', '#4a94b8', 11], ['Morska zieleń', '#23807c', 7], ['Miedź', '#a4532c', 6], ['Burgund', '#7c1d2e', 5], ['Leśna zieleń', '#33604a', 5], ['Bursztyn', '#cf8a1e', 4]
].map(([nazwa, hex, waga]) => Object.freeze({ nazwa, barwa: rgb(hex), waga })));
export const DACHY = Object.freeze({ bialy: rgb('#e6e4de'), grafit: rgb('#2a2e34'), czarny: rgb('#101215') });

/** Barwy stałe pojazdów służbowych i roboczych: [lakier, dach]. */
export const BARWY_SLUZB = Object.freeze({
  policja: [rgb('#e8eaec'), rgb('#e8eaec')], karetka: [rgb('#eceae4'), rgb('#eceae4')], straz: [rgb('#a81410'), rgb('#e4e2dc')], patrol: [rgb('#e6e9ec'), rgb('#1d3560')],
  aerotaxi: [rgb('#e2a21a'), rgb('#e9e7e0')], autobus: [rgb('#e7e5de'), rgb('#e7e5de')]
});

const SUMA = LAKIERY.reduce((s, l) => s + l.waga, 0);
/** Lakiery ciężarówek: barwy floty TN. */
export const LAKIERY_CIEZKIE = Object.freeze(['#e9e8e3', '#e9e8e3', '#59616b', '#274a80', '#4a94b8', '#b99a6b'].map(rgb));
/** Jasność barwy sRGB 0…1 (liniowo). */
export const jasnosc = (h) => { const l = (v) => (v / 255) ** 2.2; return 0.2126 * l((h >> 16) & 255) + 0.7152 * l((h >> 8) & 255) + 0.0722 * l(h & 255); };
/** Dach w kontraście do lakieru (miejski, furgon): z góry widać głównie dach, na asfalcie ma się odcinać. */
export const dachDla = (lakier) => (jasnosc(lakier) < 0.55 ? DACHY.bialy : DACHY.grafit);
/** Lakier z ziarna 0…1 (powtarzalnie). */
export function lakierZ(los) { let q = (los - Math.floor(los)) * SUMA; for (const l of LAKIERY) { q -= l.waga; if (q < 0) return l.barwa; } return LAKIERY[0].barwa; }

/** Powtarzalny ciąg liczb 0…1 (mulberry32). */
export function losowe(ziarno) { let a = ziarno >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
