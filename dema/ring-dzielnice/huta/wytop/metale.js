// HUTA — wytop: tabela metali (czyste dane, bez three i DOM).
//
// Metal zmienia BARWĘ żaru (rampa temperatury), żużla, iskier i światła rzucanego na komorę — liczby procesu (masy,
// receptura 3 rudy → 2 metalu, czasy) są wspólne. Budowa pod pięć metali huty; dziś pełne są dwa (`gotowy`), pozostałe
// trzy mają miejsce w tabeli i barwy robocze. (Bateria, etap 1: pełne są trzy — stal, miedź, glin.)
//
// Barwy liniowe [r, g, b]. Rampa żaru jak w `kit/tworzywo3d.js`: kanał ZIELONY trzymany nisko — po ACES wyższy daje
// żółto-białą plamę zamiast pomarańczu; jasność ustala obraz (limit luminancji), tu jest tylko barwa.
//   ramp[0]  ledwie świeci: ciemna wiśnia (stygnąca kra, ziarno na granicy 0 g, strefa wsadu) — temperatura 0,35
//   ramp[1]  czerwony pomarańcz — 0,6 (najchłodniejsza kula w obiegu)
//   ramp[2]  pomarańcz ciekłego metalu — 0,9
//   ramp[3]  żółty: najgorętsze miejsca (środek komórki konwekcji, pas cewek, menisk, błysk wtopienia) — 1,2;
//            z jasnością ponad próg poświaty wychodzi po ACES żółto-biało (wzór użytkownika: jasny rdzeń, czerwone brzegi)
//   limb     domieszka barwy przy brzegu tarczy (miedź: zielonkawy płomyk)
//   slag     żużel zimny (matowy), slagHot — świeża kra
//   light    barwa światła kuli na ścianach i dnie komory
//   ore      indeks rudy w `ruda/rudy.js` (te same bryłki co w demie rudy)
//   split    podział ziarna rudy na [metal, żużel, gaz] w jednostkach 1/1536 t (ziarno 1/128 t = 12 jednostek; metal
//            zawsze 8 = 2/3 — receptura ekonomii 3 rudy → 2 metalu bez zmian). Stal 8 / 2 / 2 (gaz 16,7 %: ruda żelaza
//            ma ~30 % tlenu — połowa wychodzi gazem, resztę wiąże żużel), miedź 8 / 3 / 1 (ruda tlenkowa miedzi ma mniej
//            tlenu: miedź dymi wyraźnie mniej). Gaz to tlen z rudy (produkt: zbiorniki na pokładzie)
//   gasSmoke barwa składnika `dym` gazu (pył i para z rudy: odcień rudy przygaszony), gasFume — `opar` (mgiełka oparów
//            metalu i tlenu)
//   (bateria, etap 1 — wygląd poza barwą; stal i miedź: 1 / 1 / zera, czyli bez zmian)
//   zar      MOC żaru metalu względem stali (paleta linii i kula: × zar) — glin „Realnie, ciemniejszy” (ok. 1 000 K: ciemna
//            wiśnia, o klasę słabsza niż pomarańcz stali przy 1 830 K)
//   lightGain moc światła kuli na komorze (× do mocy z temperatury)
//   look     [przygaszenie żaru kuli 0…1 (= 1 − zar), srebrne lustro 0…1 (ciekły glin odbija komorę: wyświetlacz, lampy,
//            cewki), jasność kożucha tlenku 0…1, (K2-W) odbarwienie światła roboczego komory na RUDZIE kotła 0…1] → uniform
//            kotła `mlook` (stal, miedź — zera: bez zmian)

const freeze = (m) => Object.freeze({
  zar: 1, lightGain: 1, ...m, look: Object.freeze(m.look || [0, 0, 0, 0]),
  ramp: Object.freeze(m.ramp.map((c) => Object.freeze(c))), split: Object.freeze(m.split || [8, 2, 2])
});

export const METALE = Object.freeze([
  freeze({
    index: 0, id: 'stal', name: 'STAL', oreName: 'ruda żelaza', ore: 0, gotowy: true,
    ramp: [[0.4, 0.028, 0.006], [0.95, 0.1, 0.01], [1.0, 0.21, 0.015], [1.0, 0.5, 0.11]],
    limb: [1.0, 0.05, 0.0], limbGain: 0.0,
    slag: [0.15, 0.12, 0.1], slagHot: [0.5, 0.05, 0.01],
    spark: [1.0, 0.5, 0.14], light: [1.0, 0.3, 0.06],
    split: [8, 2, 2], gasSmoke: [0.17, 0.1, 0.06], gasFume: [0.92, 0.94, 1.0]
  }),
  freeze({
    index: 1, id: 'miedz', name: 'MIEDŹ', oreName: 'ruda miedzi', ore: 1, gotowy: true,
    // miedź: jasny pomarańcz-żółty (złocisty), bez różu; brzeg tarczy, poświata i iskry z zielonkawym odcieniem
    // (barwa płomienia miedzi), żużel ciemny, zielonkawy
    ramp: [[0.34, 0.04, 0.012], [0.85, 0.17, 0.016], [0.95, 0.38, 0.03], [0.82, 0.5, 0.14]],
    limb: [0.1, 0.9, 0.3], limbGain: 0.5,
    slag: [0.045, 0.085, 0.07], slagHot: [0.3, 0.09, 0.04],
    spark: [0.4, 1.0, 0.42], light: [0.82, 0.46, 0.1],
    split: [8, 3, 1], gasSmoke: [0.085, 0.11, 0.1], gasFume: [0.75, 1.0, 0.85]
  }),
  freeze({
    // (bateria, etap 1) GLIN — decyzja użytkownika „Realnie, ciemniejszy”: ciekły glin (ok. 1 000 K) to LUSTRO z ciemno-
    // wiśniowym żarem, nie pomarańcz stali. Paleta: ciemna wiśnia (czerwień z odrobiną błękitu, bez żółci) — najgorętsze
    // miejsca najwyżej jasna wiśnia; moc żaru × `zar` 0,16 (bloom prawie jej nie rusza); srebrne lustro komory (`look[1]`);
    // ŻUŻEL glinu to KOŻUCH TLENKU — jasny, szarobiały, matowy (`slag`), świeży kożuch ledwie się żarzy (`slagHot`);
    // iskry glinu — biało-ciepłe (proszek glinu spala się jasno); światło kuli na komorze słabe i wiśniowe (`lightGain`);
    // opar — biała mgiełka tlenku glinu
    index: 2, id: 'glin', name: 'GLIN', oreName: 'ruda glinu', ore: 2, gotowy: true,
    ramp: [[0.3, 0.008, 0.02], [0.72, 0.03, 0.06], [0.9, 0.075, 0.09], [0.95, 0.19, 0.17]],
    limb: [0.75, 0.8, 0.9], limbGain: 0.0,
    slag: [0.5, 0.5, 0.49], slagHot: [0.42, 0.06, 0.06],
    spark: [0.95, 0.82, 0.7], light: [0.7, 0.16, 0.18],
    split: [8, 2, 2], gasSmoke: [0.14, 0.13, 0.13], gasFume: [0.96, 0.96, 1.0],
    // (K2-W, wada W3 krytyka) look[3] = ODBARWIENIE ŚWIATŁA ROBOCZEGO NA RUDZIE: boksyt pod cyjanowym światłem roboczym
    // komory wychodził oliwkowy (jak ruda miedzi), choć kopiec S-A jest ochrowy — ochra × cyjan = zieleń. Światło robocze
    // widziane przez RUDĘ tego kotła jest odbarwione o look[3] (0 — jak dotąd, 1 — szare o tej samej luminancji); kula,
    // wyposażenie, gaz i światła zatoki bez zmian. Rachunek barwy: `.tmp/huta/bateria/k2w/barwa-rudy.mjs` (odcień kupy
    // 82° → 33°; kopiec S-A ok. 30–35°, ruda miedzi 167°). STROJENIE: ta jedna liczba (0,8 — chłodniej, 1,0 — jak kopiec)
    zar: 0.1, lightGain: 0.1, look: [0.95, 1.0, 1.0, 0.9]
  }),
  freeze({
    index: 3, id: 'tytan', name: 'TYTAN', oreName: 'ruda tytanu', ore: 3, gotowy: false,
    ramp: [[0.3, 0.02, 0.06], [0.85, 0.1, 0.12], [1.0, 0.3, 0.22], [1.0, 0.5, 0.42]],
    limb: [0.5, 0.5, 1.0], limbGain: 0.3,
    slag: [0.09, 0.09, 0.13], slagHot: [0.4, 0.08, 0.08],
    spark: [0.8, 0.8, 1.0], light: [1.0, 0.4, 0.3],
    split: [8, 2, 2], gasSmoke: [0.1, 0.1, 0.11], gasFume: [0.92, 0.94, 1.0]
  }),
  freeze({
    index: 4, id: 'ceramika', name: 'CERAMIKA', oreName: 'ruda węglista', ore: 4, gotowy: false,
    ramp: [[0.4, 0.015, 0.0], [0.95, 0.09, 0.0], [1.0, 0.24, 0.02], [1.0, 0.44, 0.1]],
    limb: [1.0, 0.1, 0.0], limbGain: 0.0,
    slag: [0.05, 0.05, 0.055], slagHot: [0.45, 0.06, 0.01],
    spark: [1.0, 0.5, 0.12], light: [1.0, 0.32, 0.07],
    split: [8, 2, 2], gasSmoke: [0.08, 0.08, 0.08], gasFume: [0.92, 0.94, 1.0]
  })
]);

export function metalOf(which) {
  if (typeof which === 'number') return METALE[Math.max(0, Math.min(METALE.length - 1, which | 0))];
  if (typeof which === 'string') { const m = METALE.find((q) => q.id === which); if (m) return m; }
  if (which && typeof which === 'object' && which.id) return which;
  return METALE[0];
}
