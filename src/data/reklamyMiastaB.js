// PALMA NOVA: REKLAMY MIASTA — dane hologramów, neonów i ekranów (moduł czysty). Treść reklamuje atrakcje, nie wojsko, i nie ma w niej filmów
// (decyzja użytkownika 2026-12-24). Kształty i miejsca hologramów: `swiatla.py` projektu; ruch i obraz: src/3d/miastoB/hologramy*.js, ekranyMiasta.js.

/** Barwy świateł miasta, liniowe RGB: te same co `B_*` w projekcie. */
export const BARWY = Object.freeze({
  krem: [1, .92, .78], fiolet: [.46, .16, 1], turkus: [.05, .85, .82], koral: [1, .26, .14], zloto: [1, .66, .24], lod: [.55, .82, 1], magenta: [1, .10, .55], absynt: [.42, 1, .22], bursztyn: [1, .45, .10]
});
const mix = (a, b, x, y) => a.map((v, i) => v * x + b[i] * y), B = BARWY;

/**
 * HOLOGRAMY w kolejności z tabeli kontraktu. `haslo` — [tytuł, podpis]; `napis`: środek dolnej krawędzi liter tytułu w planie (x, g, h), wysokość liter
 * [m], barwa lica i boków; `podpis` — jaka część wysokości tytułu. Napis stoi 94% krycia na ciemnej poświacie, więc czyta się na jasnej lagunie.
 * AGENT: względem projektu przesunięte są dwa napisy, które od wjazdu do x 4 km wchodziły na „Łodzik” (uwaga krytyka 25): `rejs` i `golfsztrom`.
 */
export const HOLOGRAMY_MIASTA = Object.freeze({
  rejs: { budynek: 'manta', haslo: ['PALMA NOVA', 'ODLOTY · BRAMA 3'], napis: { dx: 60, dg: 0, h: 800, wys: 86 }, podpis: .44, lico: mix(B.krem, B.turkus, .86, .10), bok: B.turkus },
  golfsztrom: { budynek: null, haslo: ['GOLFSZTROM', '81 KM · TRZYMAJ KAPELUSZ'], napis: { dx: 60, dg: -230, h: 1368, wys: 68 }, podpis: .40, lico: mix(B.krem, B.koral, .80, .16), bok: B.koral },
  fortuna: { budynek: null, haslo: ['KOŁO FORTUNY'], napis: { dx: 0, dg: 0, h: 1262, wys: 108 }, podpis: 0, lico: mix(B.krem, B.zloto, .72, .28), bok: B.zloto },
  zeton: { budynek: 'wir', haslo: ['WIR', 'KRĘCI SIĘ DO RANA'], napis: { dx: 0, dg: 0, h: 1556, wys: 100 }, podpis: .42, lico: mix(B.krem, B.fiolet, .82, .22), bok: B.fiolet },
  meduza: { budynek: 'meduza', haslo: ['MEDUZA', 'ZMOKNIJ Z KLASĄ'], napis: { dx: -40, dg: -170, h: 948, wys: 82 }, podpis: .42, lico: mix(B.krem, B.turkus, .52, .55), bok: B.turkus },
  ryba: { budynek: null, haslo: ['WIELKA RAFA', 'PARK ROZRYWKI'], napis: { dx: -60, dg: -60, h: 1590, wys: 100 }, podpis: .44, lico: mix(B.krem, B.turkus, .74, .26), bok: B.turkus },
  rozdanie: { budynek: 'wachlarz', haslo: ['WACHLARZ', 'DZIŚ GRASZ TY'], napis: { dx: 0, dg: 0, h: 2020, wys: 104 }, podpis: .42, lico: mix(B.krem, B.lod, .60, .42), bok: B.lod },
  dno: { budynek: null, haslo: ['DRUGIE DNO'], napis: { dx: 0, dg: 0, h: -1950, wys: 34 }, podpis: 0, lico: mix(B.krem, B.magenta, .30, .85), bok: B.magenta }
});
/** Pola tarczy loterii, zgodnie z ruchem wskazówek; czyta je gracz zawieszony przy Kole. */
export const POLA_TARCZY = Object.freeze(['50', '5', 'BANK', '10', '20', '5', '100', '10', 'NIC', '5', '50', '20', '10', '5', '500', '10', '20', '5', '100', '10', 'NIC', '5', '50', '20']);
/** Poker królewski w pięciu kartach „Wachlarza”: karo i kier na przemian jak w projekcie. */
export const KARTY = Object.freeze(['10', 'W', 'D', 'K', 'A']);

/**
 * NEONY półświatka (półka Dół i dno): [napis, barwa, pionowo]. Szyld przypada na co któryś moduł muru, więc świeci mniej więcej co piąte światło (STYL § 9).
 * Barwy grupami przy wejściach, nie na przemian: inaczej wychodzi konfetti.
 */
export const NEONY = Object.freeze([
  ['HOTEL', 'magenta', 1], ['BAR', 'magenta', 0], ['KLUB', 'fiolet', 1], ['POKER', 'magenta', 1], ['GRY', 'turkus', 0], ['LOMBARD', 'bursztyn', 1], ['SKUP', 'bursztyn', 0], ['KANTOR', 'absynt', 1],
  ['PIWO', 'bursztyn', 0], ['KARTY', 'magenta', 1], ['TATUAŻ', 'turkus', 1], ['ZUPA', 'koral', 0], ['NALEWKI', 'absynt', 1], ['SAUNA', 'fiolet', 1], ['CZĘŚCI', 'turkus', 1], ['24 H', 'magenta', 0], ['KREDYT', 'absynt', 1], ['TAŃCE', 'magenta', 1]
]);

/** Obrazy na wspólnej planszy `reklamy.webp` (pasy od góry): kadry z miasta, wspólne dla wszystkich ekranów. */
export const PASY_OBRAZOW = Object.freeze(['laguna', 'golfsztrom', 'petla', 'plaza', 'palma', 'wir', 'fotele', 'wachlarz']);
/** Tła bez obrazu: rysunek liczony w shaderze. */
export const TLA = Object.freeze({ gladkie: 0, promienie: 1, szewrony: 2, fale: 3, romby: 4, koncert: 5, obraz: 6 });

/**
 * PLANSZE: [hasło, ikona, tło, barwa tła, barwa akcentu, obraz?]. Szerokość liczy się z napisu i ikony w wysokościach ekranu; plansza z obrazem ma obok
 * hasła kadr miasta. Barwy z palety miasta: `noc` to atrament laguny, `kosc` — porcelana.
 */
export const PLANSZE = Object.freeze({
  witaj: { t: 'WITAJ W PALMA NOVA', i: 'palma', tlo: 'promienie', a: 'noc', b: 'turkus' },
  laguna: { t: 'MORZE BEZ ODPŁYWÓW', i: 'slonce', tlo: 'obraz', a: 'noc', b: 'zloto', o: 'laguna' },
  kolo: { t: 'KOŁO FORTUNY', i: 'kolo', tlo: 'romby', a: 'karmin', b: 'zloto' },
  obrot: { t: 'JEDEN OBRÓT, CAŁE MIASTO', i: 'kolo', tlo: 'obraz', a: 'noc', b: 'zloto', o: 'palma' },
  golf: { t: 'GOLFSZTROM · 81 KM', i: 'petla', tlo: 'obraz', a: 'karmin', b: 'krem', o: 'golfsztrom' },
  kapelusz: { t: 'TRZYMAJ KAPELUSZ', i: 'kapelusz', tlo: 'szewrony', a: 'koral', b: 'krem', o: null },
  fotele: { t: 'RĘCE W GÓRĘ', i: 'petla', tlo: 'obraz', a: 'noc', b: 'koral', o: 'fotele' },
  rafa: { t: 'WIELKA RAFA', i: 'ryba', tlo: 'obraz', a: 'morze', b: 'krem', o: 'petla' },
  wir: { t: 'WIR KRĘCI SIĘ DO RANA', i: 'zeton', tlo: 'obraz', a: 'wrzos', b: 'zloto', o: 'wir' },
  wirKrotko: { t: 'WIR', i: 'zeton', tlo: 'promienie', a: 'wrzos', b: 'zloto' },
  stawka: { t: 'STAW NA FIOLET', i: 'zeton', tlo: 'romby', a: 'wrzos', b: 'zloto' },
  meduza: { t: 'MEDUZA · ZMOKNIJ Z KLASĄ', i: 'meduza', tlo: 'fale', a: 'morze', b: 'krem' },
  wachlarz: { t: 'WACHLARZ · DZIŚ GRASZ TY', i: 'karty', tlo: 'obraz', a: 'karmin', b: 'zloto', o: 'wachlarz' },
  opera: { t: 'GRZYWACZ · CO WIECZÓR O 21', i: 'nuta', tlo: 'fale', a: 'noc', b: 'lod' },
  plaza: { t: 'PLAŻA DLA KAŻDEGO', i: 'parasol', tlo: 'obraz', a: 'zlotoj', b: 'karmin', o: 'plaza' },
  perla: { t: 'PERŁA · ŚNIADANIE NA TARASIE', i: 'muszla', tlo: 'promienie', a: 'kosc', b: 'zloto' },
  rejsy: { t: 'REJSY WOKÓŁ ZIEMI', i: 'statek', tlo: 'fale', a: 'noc', b: 'zloto' },
  odloty: { t: 'ODLOTY · KLIF 21:40 · BRAMA 1', i: 'statek', tlo: 'szewrony', a: 'noc', b: 'turkus' },
  odloty2: { t: 'STELLA NOVA 22:05 · BRAMA 3', i: 'statek', tlo: 'szewrony', a: 'noc', b: 'zloto' },
  dworzec: { t: 'GOLFSZTROM · ODJAZD CO 34 SEKUNDY', i: 'petla', tlo: 'szewrony', a: 'karmin', b: 'krem' },
  promenada: { t: 'PROMENADA CZYNNA CAŁĄ DOBĘ', i: 'slonce', tlo: 'promienie', a: 'kosc', b: 'koral' },
  most: { t: 'MOST ZŁUDZEŃ', i: 'fala', tlo: 'fale', a: 'morze', b: 'krem' },
  szczescie: { t: 'SZCZĘŚCIE MIESZKA TUTAJ', i: 'kolo', tlo: 'romby', a: 'karmin', b: 'zloto' },
  koncert: { t: 'DZIŚ: OCEANY', i: 'nuta', tlo: 'koncert', a: 'noc', b: 'turkus' },
  koncert2: { t: 'ARIA NA CZTERY FALE', i: 'nuta', tlo: 'koncert', a: 'wrzos', b: 'koral' },
  bramaRafa: { t: 'WIELKA RAFA', i: 'ryba', tlo: 'fale', a: 'morze', b: 'krem' },
  bramaSztorm: { t: 'SZTORM', i: 'petla', tlo: 'szewrony', a: 'koral', b: 'krem' },
  bramaHarpun: { t: 'HARPUN', i: 'ryba', tlo: 'promienie', a: 'noc', b: 'lod' }
});

/**
 * PROGRAM ekranu. `tryb` 'bieg': plansze idą taśmą `tempo` [m/s] w stronę czytania; 'strony': cały ekran to jedna plansza, zmiana co `co` [s]. `wzor` — początek
 * nazwy modelu z zestawu; `czesc` — wspólna taśma kilku modeli (korona zapory: ich U to jeden ciąg).
 */
export const PROGRAMY = Object.freeze([
  { wzor: 'kolo', tryb: 'bieg', tempo: 24, plansze: ['witaj', 'golf', 'kolo', 'laguna', 'wir', 'rafa', 'wachlarz', 'obrot', 'meduza', 'fotele', 'szczescie', 'plaza', 'opera'] },
  { wzor: 'siodlo', tryb: 'bieg', tempo: 13, plansze: ['szczescie', 'obrot', 'stawka', 'wir', 'kolo', 'wachlarz', 'witaj'] },
  { wzor: 'most', tryb: 'bieg', tempo: 20, plansze: ['most', 'laguna', 'kapelusz', 'rafa', 'golf', 'meduza', 'plaza', 'wachlarz', 'opera', 'stawka'] },
  { wzor: 'wir', tryb: 'bieg', tempo: 16, plansze: ['wir', 'stawka', 'wirKrotko', 'szczescie', 'wirKrotko'] },
  { wzor: 'zapora', tryb: 'bieg', tempo: 14, plansze: ['promenada', 'kolo', 'witaj', 'golf', 'szczescie', 'meduza', 'opera', 'wachlarz', 'kapelusz'] },
  { wzor: 'manta', tryb: 'bieg', tempo: 9, plansze: ['odloty', 'odloty2', 'rejsy', 'witaj'] },
  { wzor: 'kolejka_dworzec', tryb: 'bieg', tempo: 8, plansze: ['dworzec', 'kapelusz', 'golf'] },
  { wzor: 'perla', tryb: 'bieg', tempo: 5, plansze: ['perla', 'promenada'] },
  { wzor: 'wachlarz', tryb: 'bieg', tempo: 7, plansze: ['wachlarz', 'szczescie'] },
  { wzor: 'grzywacz', tryb: 'strony', co: 14, plansze: ['koncert', 'koncert2'] },
  { wzor: 'brama_fal', tryb: 'strony', co: 10, plansze: ['bramaRafa', 'bramaSztorm', 'bramaHarpun'] }
]);

/** Barwy ekranów, liniowe RGB: tło plansz i farba. Jasne pola zostają pod progiem poświaty. */
export const FARBY = Object.freeze({
  noc: [.006, .040, .085], morze: [.004, .20, .25], karmin: [.36, .012, .030], wrzos: [.085, .012, .30], koral: [.68, .085, .040], zlotoj: [.72, .42, .13], kosc: [.66, .60, .49],
  krem: [1, .86, .62], zloto: [1, .56, .13], turkus: [.05, .78, .76], lod: [.48, .80, 1]
});

/** Wszystkie napisy, które muszą być w atlasie: [tekst, wysokość wersalika w pikselach]. */
export function napisyMiasta() {
  const W = new Map(), d = (t, px) => { if (t) W.set(t, Math.max(px, W.get(t) ?? 0)); };
  for (const h of Object.values(HOLOGRAMY_MIASTA)) { d(h.haslo[0], 64); d(h.haslo[1], 48); }
  for (const t of [...POLA_TARCZY, ...KARTY]) d(t, 48);
  for (const [t] of NEONY) d(t, 40);
  for (const p of Object.values(PLANSZE)) d(p.t, 48);
  return [...W].map(([t, px]) => ({ t, px }));
}
