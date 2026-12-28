// CHARAKTER DZIELNIC MIASTA WOJSKOWEGO (czyste). Z 75 km dzielnice ma być widać na pierwszy rzut oka: strona towaru jest ciemna i ciężka, centrum jasne, strona mieszkań zielona.
// ściana i dach — barwa liniowa, towar — ściany maszynowe zamiast okien, zieleń — udział trawy i drzew na dachu, światło — średnie światło dachu z daleka,
// kafel — bok klocka zabudowy widzianej z daleka [komórki 26 m], dom — barwa domów mnożona przez barwę modelu.
const D = (sciana, dach, towar, zielen, swiatlo, kafel, dom) => Object.freeze({ sciana, dach, towar, zielen, swiatlo, kafel, dom });
export const DZIELNICE = Object.freeze({
  centrum: D([.76, .73, .675], [.50, .485, .455], 0, .10, [.115, .105, .085], 3, [1.15, 1.13, 1.10]), dowodztwo: D([.70, .69, .67], [.40, .41, .43], 0, .12, [.085, .095, .110], 4, [1.05, 1.07, 1.10]),
  biura: D([.66, .645, .615], [.375, .375, .372], 0, .16, [.085, .084, .075], 3, [1, 1, 1]), sklepy: D([.66, .60, .50], [.375, .335, .275], 0, .12, [.140, .098, .055], 2, [1.06, .97, .84]),
  mieszkania: D([.60, .565, .475], [.235, .285, .150], 0, .55, [.062, .054, .034], 2, [.98, .93, .82]), szkoly: D([.57, .55, .48], [.180, .235, .115], 0, .62, [.056, .052, .034], 3, [.96, .92, .84]), szpital: D([.70, .72, .72], [.42, .45, .455], 0, .34, [.070, .092, .100], 4, [1.05, 1.10, 1.12]),
  park: D([.40, .39, .35], [.048, .092, .030], 0, .93, [.010, .010, .008], 2, [1, 1, 1]), jezioro: D([.40, .39, .35], [.046, .090, .034], 0, .90, [.010, .012, .012], 2, [1, 1, 1]), pola: D([.30, .27, .20], [.150, .155, .055], 0, 1, [.003, .003, .002], 6, [1, 1, 1]),
  magazyny: D([.120, .128, .145], [.082, .092, .122], 1, .02, [.030, .036, .044], 7, [.72, .76, .86]), rozrzad: D([.115, .115, .115], [.074, .069, .064], 1, 0, [.052, .044, .030], 8, [.95, .90, .82]), koszary: D([.205, .205, .160], [.118, .122, .082], 1, .24, [.030, .030, .024], 5, [.66, .67, .56]), cwiczenia: D([.19, .18, .15], [.165, .135, .085], 1, .06, [.040, .036, .026], 9, [.75, .72, .62]),
  stocznia: D([.110, .118, .130], [.108, .090, .078], 1, 0, [.100, .064, .030], 9, [.95, .90, .84]), zaklady: D([.128, .108, .096], [.098, .072, .058], 1, .01, [.078, .040, .018], 6, [.62, .55, .50]), amunicja: D([.150, .155, .115], [.066, .080, .042], 1, .70, [.010, .010, .007], 6, [.8, .8, .7]), energia: D([.105, .125, .145], [.078, .094, .110], 1, .02, [.026, .058, .070], 7, [.72, .82, .90]),
  uslugi: D([.170, .176, .185], [.130, .134, .142], 1, .03, [.060, .064, .066], 6, [.85, .88, .92]), sortownia: D([.125, .132, .145], [.098, .100, .110], 1, .01, [.056, .052, .044], 8, [.85, .86, .90]), terminal: D([.66, .65, .62], [.36, .365, .36], 0, .20, [.080, .092, .098], 5, [1.05, 1.06, 1.06])
});
/** Liczb na kwartał w tabeli dla karty: [x, y, cos, sin kratki dachu; w parku środek kwartału], [co ile komórek ulica, los, zieleń, kafel], [ściana rgb, towar], [dach rgb, rodzaj], [światło rgb, dach nad gruntem], [dom rgb, podstawa]. */
export const NA_KWARTAL = 24, RODZAJ_NR = Object.freeze({ zwykly: 0, park: 1, jezioro: 2, pola: 3, tory: 4, plac: 5, kopce: 6 });
const NR = { park: 1, jezioro: 2, pola: 3, rozrzad: 4, cwiczenia: 5, amunicja: 6 };
/** Im bliżej placu, tym gęściej palą się okna: z wysoka centrum jest najjaśniejsze. */
export function tabelaKwartalow(kwartaly, uliceKwartalu, szczyt) {
  const t = new Float32Array(NA_KWARTAL * kwartaly.length); for (const k of kwartaly) { const d = DZIELNICE[k.rodzaj], q = .80 + 1.25 * Math.exp(-((k.c[0] ** 2 + (k.c[1] + 75000) ** 2) / 1.7e4 ** 2)), u = uliceKwartalu(k), park = d.zielen >= .9 && k.rodzaj !== 'pola'; t.set([park ? k.c[0] : u.x, park ? k.c[1] : u.z, Math.cos(u.kat), Math.sin(u.kat), u.co, (k.ziarno % 4096) / 4096 * 97, d.zielen, d.kafel, ...d.sciana, d.towar, ...d.dach, NR[k.rodzaj] ?? 0, ...d.swiatlo.map((v) => v * q), szczyt(k.stopnie), ...d.dom, k.baza], NA_KWARTAL * k.id); } return t;
}
